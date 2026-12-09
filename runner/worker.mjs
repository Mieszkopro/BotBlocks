import { createDecipheriv } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { Client, GatewayIntentBits, Partials } from 'discord.js';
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

async function setStatus(id, status, message) {
  const { data, error } = await supabase.from('bot_credentials').update({
    runtime_status: status,
    runtime_message: message,
    last_seen_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq('id', id).select('id').maybeSingle();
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

async function startBot(credential, blocks) {
  const token = decryptToken(credential);
  const fingerprint = [credential.token_ciphertext, credential.token_iv, credential.token_auth_tag].join('.');
  const current = running.get(credential.id);
  if (current?.fingerprint === fingerprint) {
    current.blocks = blocks;
    // Heartbeat: also repairs a stale `starting` status if the ready event was missed.
    if (current.client.isReady()) {
      await setStatus(credential.id, 'online', `Połączono jako ${current.client.user?.tag ?? credential.bot_username}.`);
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
  const entry = { client, fingerprint, blocks };
  running.set(credential.id, entry);

  client.once('clientReady', () => {
    if (running.get(credential.id) !== entry) return;
    console.log(`[worker] online: ${client.user?.tag ?? credential.bot_username} / ${credential.project_id}`);
    void setStatus(credential.id, 'online', `Połączono jako ${client.user?.tag ?? credential.bot_username}.`);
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
          .select('blocks').eq('id', credential.project_id).maybeSingle();
        if (projectError || !project) {
          await setStatus(credential.id, 'error', 'Nie znaleziono projektu bota.');
          continue;
        }
        await startBot(credential, project.blocks);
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
