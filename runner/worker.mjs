import { createDecipheriv, createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { ActivityType, Client, GatewayIntentBits, Partials } from 'discord.js';
import { executeCommand } from './blocks.mjs';

const supabaseUrl = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const encodedKey = process.env.BOT_TOKEN_ENCRYPTION_KEY;
if (!supabaseUrl || !serviceKey || !encodedKey) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) and BOT_TOKEN_ENCRYPTION_KEY.');
}
const encryptionKey = Buffer.from(encodedKey, 'base64');
if (encryptionKey.length !== 32) throw new Error('BOT_TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.');

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const running = new Map();
const activityTypes = { Playing: ActivityType.Playing, Watching: ActivityType.Watching, Listening: ActivityType.Listening, Competing: ActivityType.Competing };
let polling = false;
let stopping = false;

function decryptToken(row) {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey,
    Buffer.from(row.token_iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(row.token_auth_tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(row.token_ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

async function setStatus(id, status, message = null) {
  const update = {
    runtime_status: status,
    last_seen_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  if (typeof message === 'string') update.runtime_message = message;
  const { data, error } = await supabase.from('bot_credentials').update(update)
    .eq('id', id).select('id').maybeSingle();
  if (error) { console.error('[worker] status update failed:', error.message); return; }
  if (!data) console.error('[worker] status update matched no credential:', id);
}


async function stopBot(id) {
  const entry = running.get(id);
  if (!entry) return;
  running.delete(id);
  try { entry.client.destroy(); } catch {}
  await setStatus(id, 'stopped', 'Bot zatrzymany.');
}


function isPrivateAddress(address) {
  if (address.toLowerCase().startsWith('::ffff:')) return isPrivateAddress(address.slice(7));
  if (address.includes(':')) { const value = address.toLowerCase(); return !(value.startsWith('2') || value.startsWith('3')); }
  const parts = address.split('.').map(Number);
  return parts.length !== 4 || parts[0] === 10 || parts[0] === 127 || parts[0] === 0 ||
    (parts[0] === 169 && parts[1] === 254) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) || parts[0] >= 224;
}
async function downloadAvatar(urlValue) {
  const url = new URL(urlValue);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) throw new Error('Awatar wymaga publicznego adresu HTTPS.');
  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) throw new Error('Niedozwolony host awatara.');
  if (isIP(hostname) && isPrivateAddress(hostname)) throw new Error('Niedozwolony adres awatara.');
  const resolved = await lookup(hostname, { all: true, verbatim: true });
  if (!resolved.length || resolved.some((item) => isPrivateAddress(item.address))) throw new Error('Adres awatara musi wskazywać publiczny serwer.');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000), headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif' } });
  if (!response.ok) throw new Error('Nie udało się pobrać zdjęcia profilowego.');
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!['image/png','image/jpeg','image/webp','image/gif'].includes(type)) throw new Error('Zdjęcie musi być plikiem PNG, JPG, WEBP lub GIF.');
  const maxBytes = 8 * 1024 * 1024;
  if (Number(response.headers.get('content-length') || 0) > maxBytes || !response.body) throw new Error('Zdjęcie jest za duże lub nie można go odczytać.');
  const reader = response.body.getReader(), chunks = []; let total = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > maxBytes) { await reader.cancel(); throw new Error('Zdjęcie profilowe może mieć maksymalnie 8 MB.'); } chunks.push(Buffer.from(value)); }
  if (!total) throw new Error('Zdjęcie profilowe jest puste.');
  return Buffer.concat(chunks, total);
}
async function syncProfile(entry, project) {
  const profile = {
    name: String(project.bot_display_name || '').trim().slice(0, 32),
    avatar: String(project.bot_avatar_url || '').trim(),
    activity: String(project.bot_activity || '').trim().slice(0, 100),
    activityType: activityTypes[project.bot_activity_type] ?? ActivityType.Playing,
    statusText: String(project.bot_status_text || '').trim().slice(0, 120),
  };
  const fingerprint = createHash('sha256').update(JSON.stringify(profile)).digest('hex');
  if (entry.profileFingerprint === fingerprint || !entry.client.isReady()) return null;
  if (entry.pendingProfileFingerprint === fingerprint && Date.now() < (entry.profileRetryAt || 0)) return null;

  entry.pendingProfileFingerprint = fingerprint;
  const outcomes = [];
  let failed = false;
  const user = entry.client.user;

  if (profile.name && profile.name !== user.username) {
    try {
      await user.setUsername(profile.name);
      outcomes.push('Nazwa Discord zmieniona');
      console.log('[worker] Discord username updated:', user.id);
    } catch (error) {
      failed = true;
      outcomes.push('Nie udało się zmienić nazwy Discord');
      console.error('[worker] username sync failed:', error instanceof Error ? error.message : 'unknown error');
    }
  }

  if (profile.avatar && profile.avatar !== entry.avatarUrl) {
    try {
      await user.setAvatar(await downloadAvatar(profile.avatar));
      entry.avatarUrl = profile.avatar;
      outcomes.push('Zdjęcie profilowe zmienione');
      console.log('[worker] Discord avatar updated:', user.id);
    } catch (error) {
      failed = true;
      outcomes.push('Nie udało się zmienić zdjęcia profilowego');
      console.error('[worker] avatar sync failed:', error instanceof Error ? error.message : 'unknown error');
    }
  } else if (!profile.avatar && entry.avatarUrl) {
    try {
      await user.setAvatar(null);
      entry.avatarUrl = '';
      outcomes.push('Zdjęcie profilowe przywrócone');
    } catch (error) {
      failed = true;
      outcomes.push('Nie udało się przywrócić zdjęcia profilowego');
      console.error('[worker] avatar reset failed:', error instanceof Error ? error.message : 'unknown error');
    }
  }

  try {
    const activities = [];
    if (profile.activity) {
      activities.push({ name: profile.activity, type: profile.activityType });
      outcomes.push('Aktywność ustawiona');
    }
    if (profile.statusText) {
      activities.push({ name: 'Custom Status', type: ActivityType.Custom, state: profile.statusText });
      outcomes.push('Dodatkowy status ustawiony');
    }
    user.setPresence({ activities, status: 'online' });
    if (!profile.activity && !profile.statusText) outcomes.push('Aktywność i status wyczyszczone');
  } catch (error) {
    failed = true;
    outcomes.push('Nie udało się ustawić aktywności');
    console.error('[worker] presence sync failed:', error instanceof Error ? error.message : 'unknown error');
  }

  if (failed) {
    entry.profileRetryAt = Date.now() + 60000;
    return outcomes.join('. ') + '. Ponowię próbę za minutę.';
  }

  entry.profileFingerprint = fingerprint;
  entry.pendingProfileFingerprint = null;
  entry.profileRetryAt = 0;
  console.log('[worker] profile sync checked:', project.id);
  return outcomes.length ? outcomes.join('. ') + '.' : 'Profil Discord zsynchronizowany.';
}

async function startBot(credential, project) {
  const blocks = project.blocks;
  const token = decryptToken(credential);
  const fingerprint = [credential.token_ciphertext, credential.token_iv, credential.token_auth_tag].join('.');
  const current = running.get(credential.id);
  if (current?.fingerprint === fingerprint) {
    current.blocks = blocks;
    const profileMessage = await syncProfile(current, project);
    // Heartbeat: also repairs a stale `starting` status if the ready event was missed.
    if (current.client.isReady()) {
      await setStatus(credential.id, 'online', profileMessage);
    } else {
      await setStatus(credential.id, 'starting', 'Łączenie z Discord…');
    }
    return;
  }
  if (current) await stopBot(credential.id);

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel],
  });
  const entry = { client, fingerprint, blocks, credentialId: credential.id, profileFingerprint: null, pendingProfileFingerprint: null, profileRetryAt: 0, avatarUrl: '' };
  running.set(credential.id, entry);

  client.once('clientReady', () => {
    if (running.get(credential.id) !== entry) return;
    console.log(`[worker] online: ${client.user?.tag ?? credential.bot_username} / ${credential.project_id}`);
    void setStatus(credential.id, 'online', `Połączono jako ${client.user?.tag ?? credential.bot_username}.`);
    void syncProfile(entry, project).then((message) => setStatus(credential.id, 'online', message));
  });

  client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;
    try {
      await executeCommand(entry.blocks, message);
    } catch (error) {
      console.error('[worker] command execution failed:', error instanceof Error ? error.message : 'unknown error');
    }
  });

  client.on('shardDisconnect', () => {
    if (running.get(credential.id) === entry) void setStatus(credential.id, 'starting', 'Utracono połączenie z Discord. Ponawiam łączenie…');
  });
  client.on('shardReconnecting', () => {
    if (running.get(credential.id) === entry) void setStatus(credential.id, 'starting', 'Ponowne łączenie z Discord…');
  });
  client.on('shardResume', () => {
    if (running.get(credential.id) === entry && client.isReady()) void setStatus(credential.id, 'online', `Połączono jako ${client.user?.tag ?? credential.bot_username}.`);
  });
  client.on('error', (error) => console.error('[worker] Discord client error:', error.message));
  try {
    await client.login(token);
  } catch (error) {
    if (running.get(credential.id) === entry) running.delete(credential.id);
    client.destroy();
    await setStatus(credential.id, 'error', 'Nie udało się połączyć z Discord. Sprawdź token i uprawnienia bota.');
    console.error('[worker] login failed:', error instanceof Error ? error.message : 'unknown error');
  }
}

async function reconcile() {
  if (polling || stopping) return;
  polling = true;
  try {
    const { data: credentials, error } = await supabase.from('bot_credentials')
      .select('id,project_id,token_ciphertext,token_iv,token_auth_tag,bot_username')
      .eq('enabled', true);
    if (error) throw error;
    const enabled = new Set((credentials ?? []).map((item) => item.id));
    for (const id of running.keys()) {
      if (!enabled.has(id)) await stopBot(id);
    }
    for (const credential of credentials ?? []) {
      try {
        const { data: project, error: projectError } = await supabase.from('bot_projects')
          .select('id,blocks,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type').eq('id', credential.project_id).maybeSingle();
        if (projectError || !project) {
          await setStatus(credential.id, 'error', 'Nie znaleziono projektu bota.');
          continue;
        }
        await startBot(credential, project);
      } catch {
        await setStatus(credential.id, 'error', 'Nie udało się odszyfrować tokenu. Sprawdź BOT_TOKEN_ENCRYPTION_KEY w runnerze.');
        console.error('[worker] failed to prepare bot:', credential.project_id);
      }
    }
  } catch (error) {
    console.error('[worker] reconcile failed:', error instanceof Error ? error.message : 'unknown error');
  } finally {
    polling = false;
  }
}

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[worker] received ${signal}, shutting down`);
  for (const [id, entry] of running) {
    running.delete(id);
    try { entry.client.destroy(); } catch {}
    await setStatus(id, 'stopped', 'Worker został zatrzymany.');
  }
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

console.log('[worker] BotBlocks runner starting');
await reconcile();
while (!stopping) {
  await new Promise((resolve) => setTimeout(resolve, 15000));
  await reconcile();
}
