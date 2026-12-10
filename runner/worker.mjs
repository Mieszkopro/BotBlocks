import { createDecipheriv, createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { ActivityType, Client, GatewayIntentBits, Partials, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits, StringSelectMenuBuilder, AttachmentBuilder } from 'discord.js';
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


function ticketText(value, interaction) {
  const user = interaction.user ?? interaction.author;
  return String(value ?? '').replaceAll('{user}', user.toString()).replaceAll('{username}', user.username);
}



function decodeXml(value) {
  return String(value ?? '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

async function syncYouTubeNotifications(entry) {
  if (!entry.client.isReady() || Date.now() < (entry.youtubeNextPollAt || 0)) return;
  entry.youtubeNextPollAt = Date.now() + 5 * 60 * 1000;
  entry.youtubeLastVideoIds ??= new Map();
  const automation = entry.readyFeatures?.youtube ?? {};
  const automations = automation.enabled && automation.guildId && automation.channelId && automation.youtubeChannelId ? [automation] : [];
  for (const block of automations) {
    const channelId = String(block.youtubeChannelId ?? '').trim();
    const discordChannelId = String(block.channelId ?? '').trim();
    if (!/^UC[\w-]{22}$/.test(channelId) || !/^\d{17,20}$/.test(discordChannelId)) continue;
    try {
      const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`, {
        headers: { 'user-agent': 'BotBlocks/1.0 (+https://botblocks-six.vercel.app)' },
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error(`YouTube RSS returned HTTP ${response.status}`);
      const xml = await response.text();
      const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/);
      if (!entryMatch) continue;
      const item = entryMatch[1];
      const videoId = item.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/)?.[1]?.trim();
      const title = decodeXml(item.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim());
      const author = decodeXml(item.match(/<name>([\s\S]*?)<\/name>/)?.[1]?.trim());
      const published = item.match(/<published>([\s\S]*?)<\/published>/)?.[1]?.trim();
      if (!videoId) continue;
      const previous = entry.youtubeLastVideoIds.get('ready-youtube');
      if (!previous || previous.channelId !== channelId) {
        entry.youtubeLastVideoIds.set('ready-youtube', { channelId, videoId });
        continue;
      }
      if (previous.videoId === videoId) continue;
      const channel = await entry.client.channels.fetch(discordChannelId).catch(() => null);
      if (!channel?.isTextBased() || typeof channel.send !== 'function') continue;
      const customMessage = String(block.message || '🎬 Nowy film na YouTube: {title} {url}')
        .replaceAll('{title}', title || 'Nowy film na YouTube')
        .replaceAll('{url}', `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`)
        .replaceAll('{channel}', author || 'YouTube');
      const embed = new EmbedBuilder()
        .setColor(0xff0033)
        .setTitle((title || 'Nowy film na YouTube').slice(0, 256))
        .setURL(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`)
        .setDescription(`Na kanale **${(author || 'YouTube').slice(0, 100)}** pojawił się nowy materiał.\n[Obejrzyj film](https://www.youtube.com/watch?v=${encodeURIComponent(videoId)})`)
        .setFooter({ text: 'Powiadomienie YouTube • BotBlocks' });
      if (published && Number.isFinite(Date.parse(published))) embed.setTimestamp(new Date(published));
      await channel.send({ content: customMessage.slice(0, 2000), embeds: [embed], allowedMentions: { parse: [] } });
      entry.youtubeLastVideoIds.set('ready-youtube', { channelId, videoId });
      console.log('[worker] YouTube upload announced:', block.id, videoId);
    } catch (error) {
      console.error('[worker] YouTube notification failed:', error instanceof Error ? error.message : 'unknown error');
    }
  }
}

async function syncReadyFeatureSettings(entry) {
  if (!entry.client.isReady()) return;
  const config = entry.readyFeatures ?? {};
  const actions = [
    { key: 'slowmode', enabled: config.slowmode?.enabled, guildId: config.slowmode?.guildId, channelId: config.slowmode?.channelId, apply: async (channel) => channel.setRateLimitPerUser(config.slowmode?.enabled ? Math.max(0, Math.min(21600, Number(config.slowmode.seconds) || 0)) : 0, 'BotBlocks ready feature') },
    { key: 'topic', enabled: config.topic?.enabled, guildId: config.topic?.guildId, channelId: config.topic?.channelId, apply: async (channel) => channel.setTopic(config.topic?.enabled ? String(config.topic.topic || '').slice(0, 1024) || null : null, 'BotBlocks ready feature') },
  ];
  for (const action of actions) {
    if (!action.guildId || !action.channelId) continue;
    const fingerprint = createHash('sha256').update(JSON.stringify(config[action.key])).digest('hex');
    if (entry.readyFeatureFingerprints?.[action.key] === fingerprint) continue;
    try {
      const channel = await entry.client.channels.fetch(action.channelId).catch(() => null);
      if (!channel?.isTextBased?.() || channel.guildId !== action.guildId || typeof channel.setRateLimitPerUser !== 'function' && action.key === 'slowmode' || typeof channel.setTopic !== 'function' && action.key === 'topic') continue;
      await action.apply(channel);
      entry.readyFeatureFingerprints ??= {};
      entry.readyFeatureFingerprints[action.key] = fingerprint;
      console.log('[worker] ready feature applied:', action.key, action.channelId);
    } catch (error) {
      console.error('[worker] ready feature failed:', action.key, error instanceof Error ? error.message : 'unknown error');
    }
  }
}


function featureFor(entry, key, guildId) {
  const feature = entry.readyFeatures?.[key];
  return feature?.enabled && feature.guildId === guildId ? feature : null;
}

function renderMemberText(template, member) {
  return String(template ?? '')
    .replaceAll('{user}', member.toString())
    .replaceAll('{username}', member.user?.username ?? 'nowy członek')
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{memberCount}', String(member.guild.memberCount ?? member.guild.members.cache.size));
}

async function sendMemberFeatureMessage(entry, member, feature, fallback) {
  const channel = await entry.client.channels.fetch(feature.channelId).catch(() => null);
  if (!channel?.isTextBased?.() || typeof channel.send !== 'function' || channel.guildId !== member.guild.id) return;
  const content = renderMemberText(feature.message || fallback, member).slice(0, 1900);
  await channel.send({ content, allowedMentions: { users: [member.id], roles: [], parse: [] } });
}

async function updateMemberCounter(entry, guild) {
  const feature = featureFor(entry, 'memberCounter', guild.id);
  if (!feature?.channelId) return;
  const channel = await entry.client.channels.fetch(feature.channelId).catch(() => null);
  if (!channel || channel.guildId !== guild.id || typeof channel.setName !== 'function') return;
  const count = guild.memberCount ?? guild.members.cache.size;
  const name = String(feature.template || '👥 Członkowie: {count}').replaceAll('{count}', String(count)).slice(0, 100);
  if (channel.name !== name) await channel.setName(name, 'BotBlocks member counter');
}

async function applyMemberJoinFeatures(entry, member) {
  const roleFeature = featureFor(entry, 'autorole', member.guild.id);
  if (roleFeature?.roleId) {
    const role = await member.guild.roles.fetch(roleFeature.roleId).catch(() => null);
    if (role && role.guild.id === member.guild.id && role.editable && member.manageable) {
      await member.roles.add(role, 'BotBlocks automatic role').catch((error) => console.error('[worker] autorole failed:', error.message));
    }
  }
  const welcome = featureFor(entry, 'welcome', member.guild.id);
  if (welcome?.channelId) await sendMemberFeatureMessage(entry, member, welcome, 'Witaj {user} na serwerze {server}!');
  const dm = featureFor(entry, 'welcomeDm', member.guild.id);
  if (dm?.message) await member.send({ content: renderMemberText(dm.message, member).slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => null);
  await updateMemberCounter(entry, member.guild).catch((error) => console.error('[worker] member counter failed:', error.message));
  await sendReadyModLog(entry, member.guild, 'Nowy członek', `**Użytkownik:** ${member.user.tag} (${member.id})`, 0x36b98a);
}

async function applyMemberLeaveFeatures(entry, member) {
  const goodbye = featureFor(entry, 'goodbye', member.guild.id);
  if (goodbye?.channelId) await sendMemberFeatureMessage(entry, member, goodbye, '{username} opuścił(a) serwer {server}.');
  await updateMemberCounter(entry, member.guild).catch((error) => console.error('[worker] member counter failed:', error.message));
  await sendReadyModLog(entry, member.guild, 'Członek opuścił serwer', `**Użytkownik:** ${member.user?.tag ?? member.id} (${member.id})`, 0xd58b57);
}

async function sendReadyModLog(entry, guild, title, description, color = 0x64748b) {
  const feature = featureFor(entry, 'modLog', guild.id);
  if (!feature?.channelId) return;
  const channel = await entry.client.channels.fetch(feature.channelId).catch(() => null);
  if (!channel?.isTextBased?.() || channel.guildId !== guild.id || typeof channel.send !== 'function') return;
  const embed = new EmbedBuilder().setColor(color).setTitle(title.slice(0, 256)).setDescription(description.slice(0, 4000)).setTimestamp(new Date()).setFooter({ text: 'Dziennik zdarzeń • BotBlocks' });
  await channel.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => null);
}

async function handleReadyModeration(entry, message) {
  const guildId = message.guild.id;
  const text = String(message.content ?? '');
  const member = message.member;
  const timeout = async (seconds, reason) => {
    const duration = Math.max(0, Math.min(2419200, Number(seconds) || 0));
    if (duration && member?.moderatable) await member.timeout(duration * 1000, reason).catch(() => null);
  };
  const remove = async (reason) => {
    await message.delete().catch(() => null);
    await timeout(reason.seconds, reason.label);
    return true;
  };

  const spam = featureFor(entry, 'antiSpam', guildId);
  if (spam && member && !member.permissions.has(PermissionFlagsBits.ManageMessages)) {
    entry.spamWindows ??= new Map();
    const key = `${guildId}:${message.author.id}`;
    const now = Date.now();
    const windowMs = Math.max(2, Number(spam.windowSeconds) || 5) * 1000;
    const recent = (entry.spamWindows.get(key) ?? []).filter((stamp) => now - stamp <= windowMs);
    recent.push(now);
    entry.spamWindows.set(key, recent);
    if (entry.spamWindows.size > 5000) {
      for (const [storedKey, stamps] of entry.spamWindows) if (!stamps.length || now - stamps[stamps.length - 1] > 60000) entry.spamWindows.delete(storedKey);
    }
    if (recent.length > Math.max(2, Number(spam.maxMessages) || 6)) {
      entry.spamWindows.delete(key);
      await sendReadyModLog(entry, message.guild, 'Anti-spam', `Wykryto spam użytkownika ${message.author.tag} (${message.author.id}).`, 0xe2a14b);
      return remove({ seconds: spam.timeoutSeconds, label: 'BotBlocks anti-spam' });
    }
  }

  const invite = featureFor(entry, 'antiInvite', guildId);
  if (invite && /(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(text)) {
    await sendReadyModLog(entry, message.guild, 'Zablokowano zaproszenie Discord', `Użytkownik: ${message.author.tag} (${message.author.id})`, 0xe05d68);
    return remove({ seconds: invite.timeoutSeconds, label: 'BotBlocks invite filter' });
  }

  const links = featureFor(entry, 'antiLinks', guildId);
  if (links) {
    const found = text.match(/(?:https?:\/\/|www\.)[^\s<>]+/gi) ?? [];
    const allowed = String(links.allowedDomains ?? '').split(/[\n,;]+/).map((value) => value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]).filter(Boolean);
    const blocked = found.some((raw) => {
      try {
        const url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
        const host = url.hostname.toLowerCase().replace(/^www\./, '');
        return !allowed.some((domain) => host === domain || host.endsWith(`.${domain}`));
      } catch { return true; }
    });
    if (blocked) {
      await sendReadyModLog(entry, message.guild, 'Zablokowano link', `Użytkownik: ${message.author.tag} (${message.author.id})`, 0xe05d68);
      return remove({ seconds: links.timeoutSeconds, label: 'BotBlocks link filter' });
    }
  }

  const words = featureFor(entry, 'badWords', guildId);
  if (words) {
    const blockedWords = String(words.words ?? '').split(/[\n,]+/).map((value) => value.trim()).filter(Boolean);
    const normalized = text.toLocaleLowerCase();
    const match = blockedWords.find((word) => normalized.includes(word.toLocaleLowerCase()));
    if (match) {
      await sendReadyModLog(entry, message.guild, 'Filtr słów', `Użytkownik: ${message.author.tag} (${message.author.id}) • wykryto niedozwoloną frazę.`, 0xe05d68);
      return remove({ seconds: words.timeoutSeconds, label: 'BotBlocks word filter' });
    }
  }
  return false;
}

async function syncTicketGuildDirectory(entry, project) {
  if (!entry.client.isReady()) return;
  const guilds = [];
  for (const guild of entry.client.guilds.cache.values()) {
    await guild.channels.fetch().catch(() => null);
    await guild.roles.fetch().catch(() => null);
    const channels = [...guild.channels.cache.values()]
      .filter((channel) => channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement || channel.type === ChannelType.GuildCategory || channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice)
      .map((channel) => ({ id: channel.id, name: channel.name, type: channel.type }));
    const roles = [...guild.roles.cache.values()]
      .filter((role) => role.id !== guild.id && !role.managed)
      .map((role) => ({ id: role.id, name: role.name, position: role.position }))
      .sort((a, b) => b.position - a.position);
    guilds.push({ id: guild.id, name: guild.name, channels, roles });
  }
  guilds.sort((a, b) => a.name.localeCompare(b.name));
  const cache = { guilds, updatedAt: new Date().toISOString() };
  const fingerprint = createHash('sha256').update(JSON.stringify(guilds)).digest('hex');
  if (entry.ticketDirectoryFingerprint === fingerprint) return;
  const { error } = await supabase.from('bot_projects')
    .update({ ticket_discord_cache: cache })
    .eq('id', project.id);
  if (error) {
    console.error('[worker] failed to sync Discord server directory:', error.message);
    return;
  }
  entry.ticketDirectoryFingerprint = fingerprint;
  console.log('[worker] Discord server directory synchronized:', project.id, guilds.length);
}

async function syncTicketPanel(entry, project) {
  const config = project.ticket_config ?? {};
  entry.ticketConfig = config;
  const channelId = String(config.panelChannelId ?? '').trim();
  if (!channelId || !entry.client.isReady()) return;
  const fingerprint = createHash('sha256').update(JSON.stringify(config)).digest('hex');
  if (entry.ticketPanelFingerprint === fingerprint) return;
  const channel = await entry.client.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.messages?.fetch || (config.guildId && channel.guildId !== config.guildId)) {
    console.error('[worker] ticket panel channel unavailable:', channelId);
    return;
  }
  const categories = Array.isArray(config.categories) ? config.categories.slice(0, 10) : [];
  if (!categories.length) return;
  const embed = new EmbedBuilder()
    .setColor(0x35b9a8)
    .setTitle(String(config.panelTitle || 'Centrum pomocy').slice(0, 256))
    .setDescription(String(config.panelDescription || 'Wybierz kategorię, aby otworzyć ticket.').slice(0, 4000))
    .setFooter({ text: 'BotBlocks Ticket Panel' });
  if (!config.enabled) embed.setDescription('System ticketów jest obecnie wyłączony.\n\n' + embed.data.description);
  const menu = new StringSelectMenuBuilder()
    .setCustomId('bb_ticket_category')
    .setPlaceholder(String(config.buttonLabel || 'Wybierz kategorię zgłoszenia').slice(0, 150))
    .setMinValues(1).setMaxValues(1).setDisabled(!config.enabled)
    .addOptions(categories.map((item) => ({
      label: String(item.name || 'Ticket').slice(0, 100),
      value: String(item.id).slice(0, 100),
      description: String(item.description || 'Otwórz zgłoszenie').slice(0, 100),
      ...(item.emoji ? { emoji: item.emoji } : {}),
    })));
  const components = [new ActionRowBuilder().addComponents(menu)];
  const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  const existing = recent?.find((message) => message.author.id === entry.client.user.id && message.embeds.some((item) => item.footer?.text === 'BotBlocks Ticket Panel'));
  if (existing) await existing.edit({ embeds: [embed], components });
  else await channel.send({ embeds: [embed], components });
  entry.ticketPanelFingerprint = fingerprint;
  console.log('[worker] ticket panel synchronized:', project.id);
}

async function handleTicketInteraction(entry, interaction) {
  if (!interaction.isStringSelectMenu() && !interaction.isButton()) return;
  const config = entry.ticketConfig ?? {};
  if (interaction.customId === 'bb_ticket_category') {
    await interaction.deferReply({ ephemeral: true });
    if (!config.enabled) return interaction.editReply('System ticketów jest obecnie wyłączony.');
    if (config.guildId && interaction.guildId !== config.guildId) return interaction.editReply('Ten panel nie jest skonfigurowany dla tego serwera.');
    const category = (config.categories ?? []).find((item) => item.id === interaction.values[0]);
    if (!category || !interaction.guild) return interaction.editReply('Nie znaleziono kategorii ticketu.');
    const prefix = `bb-ticket:${interaction.user.id}:${category.id}`;
    const existing = interaction.guild.channels.cache.find((channel) => channel.topic?.startsWith(prefix));
    if (existing) return interaction.editReply(`Masz już otwarty ticket: ${existing}.`);
    const permissionOverwrites = [
      { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: entry.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] },
    ];
    if (config.supportRoleId) permissionOverwrites.push({ id: config.supportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
    const channel = await interaction.guild.channels.create({
      name: `ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 90),
      type: ChannelType.GuildText,
      ...(config.categoryChannelId ? { parent: config.categoryChannelId } : {}),
      topic: prefix,
      permissionOverwrites,
      reason: `BotBlocks ticket opened by ${interaction.user.tag}`,
    });
    const embed = new EmbedBuilder().setColor(0x35b9a8).setTitle(`${category.emoji || '🎫'} ${category.name}`)
      .setDescription(ticketText(config.welcomeMessage || 'Witaj {user}! Opisz, w czym możemy pomóc.', interaction))
      .addFields({ name: 'Zgłaszający', value: `${interaction.user} (${interaction.user.tag})`, inline: true }, { name: 'Status', value: '🟢 Otwarte', inline: true })
      .setFooter({ text: 'BotBlocks Ticket System' }).setTimestamp();
    const buttons = [];
    if (config.claimEnabled !== false) buttons.push(new ButtonBuilder().setCustomId('bb_ticket_claim').setLabel('Przejmij').setStyle(ButtonStyle.Secondary).setEmoji('🛡️'));
    buttons.push(new ButtonBuilder().setCustomId('bb_ticket_close').setLabel('Zamknij ticket').setStyle(ButtonStyle.Danger).setEmoji('🔒'));
    await channel.send({ content: `${interaction.user}${config.supportRoleId ? ` <@&${config.supportRoleId}>` : ''}`, embeds: [embed], components: [new ActionRowBuilder().addComponents(buttons)], allowedMentions: { users: [interaction.user.id], roles: config.supportRoleId ? [config.supportRoleId] : [] } });
    return interaction.editReply(`Gotowe! Twój prywatny ticket: ${channel}`);
  }
  if (interaction.customId === 'bb_ticket_claim') {
    const channel = interaction.channel;
    if (!channel || !('topic' in channel) || !channel.topic?.startsWith('bb-ticket:')) return interaction.reply({ content: 'To nie jest kanał ticketu.', ephemeral: true });
    const member = await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);
    const isSupport = (config.supportRoleId && member?.roles.cache.has(config.supportRoleId)) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
    if (!isSupport) return interaction.reply({ content: 'Tylko zespół supportu może przejmować tickety.', ephemeral: true });
    await channel.setTopic(`${channel.topic};claimed:${interaction.user.id}`);
    return interaction.reply({ content: `🛡️ Ticket został przejęty przez ${interaction.user}.` });
  }
  if (interaction.customId === 'bb_ticket_close') {
    const channel = interaction.channel;
    if (!channel || !('topic' in channel) || !channel.topic?.startsWith('bb-ticket:')) return interaction.reply({ content: 'To nie jest kanał ticketu.', ephemeral: true });
    const parts = channel.topic.split(':');
    const openerId = parts[1];
    const isOwner = interaction.user.id === openerId;
    const member = await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);
    const isSupport = (config.supportRoleId && member?.roles.cache.has(config.supportRoleId)) || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
    if (!isOwner && !isSupport) return interaction.reply({ content: 'Tylko autor zgłoszenia lub support może zamknąć ticket.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    if (config.transcriptEnabled && config.logChannelId) {
      const logChannel = await interaction.guild?.channels.fetch(config.logChannelId).catch(() => null);
      if (logChannel?.isTextBased() && logChannel.send) {
        const messages = await channel.messages.fetch({ limit: 100 }).catch(() => null);
        const transcript = (messages ? [...messages.values()].reverse() : []).map((item) => `[${item.createdAt.toISOString()}] ${item.author.tag}: ${item.content}${item.attachments.size ? ' [załączniki: ' + [...item.attachments.values()].map(a => a.url).join(', ') + ']' : ''}`).join('\n').slice(0, 180000);
        await logChannel.send({ content: `📁 Transkrypcja zamkniętego ticketu **#${channel.name}** • autor <@${openerId}> • zamknął <@${interaction.user.id}>`, files: [new AttachmentBuilder(Buffer.from(transcript || 'Brak wiadomości.', 'utf8'), { name: `${channel.name}-transcript.txt` })] }).catch(() => null);
      }
    }
    await channel.permissionOverwrites.edit(openerId, { SendMessages: false }).catch(() => null);
    await channel.setName(`closed-${channel.name}`.slice(0, 100)).catch(() => null);
    await channel.send({ content: `🔒 Ticket zamknięty przez ${interaction.user}. Historia została zarchiwizowana.` }).catch(() => null);
    return interaction.editReply('Ticket został zamknięty.');
  }
}

async function startBot(credential, project) {
  const blocks = project.blocks;
  const token = decryptToken(credential);
  const fingerprint = [credential.token_ciphertext, credential.token_iv, credential.token_auth_tag].join('.');
  const current = running.get(credential.id);
  if (current?.fingerprint === fingerprint) {
    current.blocks = blocks;
    current.ticketConfig = project.ticket_config ?? {};
    current.readyFeatures = project.ticket_config?.readyFeatures ?? {};
    const profileMessage = await syncProfile(current, project);
    // Heartbeat: also repairs a stale `starting` status if the ready event was missed.
    if (current.client.isReady()) {
      await setStatus(credential.id, 'online', profileMessage);
      await syncTicketGuildDirectory(current, project);
      await syncTicketPanel(current, project);
      await syncYouTubeNotifications(current);
    } else {
      await setStatus(credential.id, 'starting', 'Łączenie z Discord…');
    }
    return;
  }
  if (current) await stopBot(credential.id);

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildModeration, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel, Partials.Message],
  });
  const entry = { client, fingerprint, blocks, ticketConfig: project.ticket_config ?? {}, readyFeatures: project.ticket_config?.readyFeatures ?? {}, readyFeatureFingerprints: {}, ticketPanelFingerprint: null, ticketDirectoryFingerprint: null, youtubeLastVideoIds: new Map(), youtubeNextPollAt: 0, credentialId: credential.id, profileFingerprint: null, pendingProfileFingerprint: null, profileRetryAt: 0, avatarUrl: '' };
  running.set(credential.id, entry);

  client.once('clientReady', () => {
    if (running.get(credential.id) !== entry) return;
    console.log(`[worker] online: ${client.user?.tag ?? credential.bot_username} / ${credential.project_id}`);
    void setStatus(credential.id, 'online', `Połączono jako ${client.user?.tag ?? credential.bot_username}.`);
    void syncProfile(entry, project).then((message) => setStatus(credential.id, 'online', message));
    void syncTicketGuildDirectory(entry, project).catch((error) => console.error('[worker] directory sync failed:', error instanceof Error ? error.message : 'unknown error'));
    void syncTicketPanel(entry, project).catch((error) => console.error('[worker] ticket panel sync failed:', error instanceof Error ? error.message : 'unknown error'));
    void syncReadyFeatureSettings(entry).catch((error) => console.error('[worker] ready feature sync failed:', error instanceof Error ? error.message : 'unknown error'));
    void syncYouTubeNotifications(entry).catch((error) => console.error('[worker] YouTube sync failed:', error instanceof Error ? error.message : 'unknown error'));
    for (const guild of entry.client.guilds.cache.values()) void updateMemberCounter(entry, guild).catch(() => null);
  });

  client.on('interactionCreate', async (interaction) => {
    try { await handleTicketInteraction(entry, interaction); }
    catch (error) { console.error('[worker] ticket interaction failed:', error instanceof Error ? error.message : 'unknown error'); if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) await interaction.reply({ content: 'Wystąpił błąd podczas obsługi ticketu.', ephemeral: true }).catch(() => null); }
  });

  client.on('messageCreate', async (message) => {
    if (message.author.bot || !message.guild) return;
    try {
      const handled = await handleReadyModeration(entry, message);
      if (handled) return;
      await executeCommand(entry.blocks, message);
    } catch (error) {
      console.error('[worker] message handler failed:', error instanceof Error ? error.message : 'unknown error');
    }
  });

  client.on('guildMemberAdd', async (member) => {
    try { await applyMemberJoinFeatures(entry, member); }
    catch (error) { console.error('[worker] member join automation failed:', error instanceof Error ? error.message : 'unknown error'); }
  });
  client.on('guildMemberRemove', async (member) => {
    try { await applyMemberLeaveFeatures(entry, member); }
    catch (error) { console.error('[worker] member leave automation failed:', error instanceof Error ? error.message : 'unknown error'); }
  });
  client.on('guildBanAdd', async (ban) => {
    try { await sendReadyModLog(entry, ban.guild, 'Użytkownik zbanowany', `**Użytkownik:** ${ban.user.tag} (${ban.user.id})\n**Powód:** ${ban.reason || 'Nie podano'}`, 0xe05d68); }
    catch (error) { console.error('[worker] ban log failed:', error instanceof Error ? error.message : 'unknown error'); }
  });
  client.on('messageDelete', async (message) => {
    try {
      if (!message.guild || message.author?.bot) return;
      const content = message.content || (message.partial ? 'Treść niedostępna (wiadomość nie była w pamięci bota).' : '[pusta wiadomość]');
      await sendReadyModLog(entry, message.guild, 'Wiadomość usunięta', `**Autor:** ${message.author?.tag ?? 'Nieznany'}\n**Kanał:** <#${message.channelId}>\n**Treść:** ${content.slice(0, 3000)}`, 0xe05d68);
    } catch (error) { console.error('[worker] message delete log failed:', error instanceof Error ? error.message : 'unknown error'); }
  });
  client.on('messageUpdate', async (oldMessage, newMessage) => {
    try {
      if (!newMessage.guild || newMessage.author?.bot) return;
      const before = oldMessage.content ?? '';
      const after = newMessage.content ?? '';
      if (!before || before === after) return;
      await sendReadyModLog(entry, newMessage.guild, 'Wiadomość edytowana', `**Autor:** ${newMessage.author?.tag ?? 'Nieznany'}\n**Kanał:** <#${newMessage.channelId}>\n**Przed:** ${before.slice(0, 1400)}\n**Po:** ${after.slice(0, 1400)}`, 0xe2a14b);
    } catch (error) { console.error('[worker] message edit log failed:', error instanceof Error ? error.message : 'unknown error'); }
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
          .select('id,blocks,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type,ticket_config').eq('id', credential.project_id).maybeSingle();
        if (projectError || !project) {
          await setStatus(credential.id, 'error', 'Nie znaleziono projektu bota.');
          continue;
        }
        const active = running.get(credential.id);
        if (active) { active.readyFeatures = project.ticket_config?.readyFeatures ?? {}; void syncReadyFeatureSettings(active); }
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
  await new Promise((resolve) => setTimeout(resolve, 2000));
  await reconcile();
}
