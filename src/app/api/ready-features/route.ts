import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const empty = {
  "youtube": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "youtubeChannelId": "",
    "message": "🎬 Nowy film na YouTube: {title} {url}"
  },
  "slowmode": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "seconds": 5
  },
  "topic": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "topic": ""
  },
  "welcome": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "message": "👋 Witaj {user} na serwerze **{server}**! Jesteś naszym {memberCount} członkiem."
  },
  "goodbye": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "message": "👋 {username} opuścił(a) serwer **{server}**."
  },
  "autorole": {
    "enabled": false,
    "guildId": "",
    "roleId": ""
  },
  "welcomeDm": {
    "enabled": false,
    "guildId": "",
    "message": "Cześć {username}! Miło Cię widzieć na {server}."
  },
  "antiSpam": {
    "enabled": false,
    "guildId": "",
    "maxMessages": 6,
    "windowSeconds": 5,
    "timeoutSeconds": 60
  },
  "antiInvite": {
    "enabled": false,
    "guildId": "",
    "timeoutSeconds": 0
  },
  "antiLinks": {
    "enabled": false,
    "guildId": "",
    "allowedDomains": "",
    "timeoutSeconds": 0
  },
  "badWords": {
    "enabled": false,
    "guildId": "",
    "words": "",
    "timeoutSeconds": 0
  },
  "modLog": {
    "enabled": false,
    "guildId": "",
    "channelId": ""
  },
  "memberCounter": {
    "enabled": false,
    "guildId": "",
    "channelId": "",
    "template": "👥 Członkowie: {count}"
  }
};

function isObject(value: any): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function valid(value: any) {
  if (!isObject(value)) return false;
  const config: Record<string, any> = { ...empty, ...value };
  for (const key of Object.keys(empty)) {
    const item = config[key];
    if (!isObject(item) || typeof item.enabled !== 'boolean' || typeof item.guildId !== 'string' || item.guildId.length > 32) return false;
  }
  const stringFields: Record<string, string[]> = {
    youtube: ['channelId','youtubeChannelId','message'], slowmode: ['channelId'], topic: ['channelId','topic'],
    welcome: ['channelId','message'], goodbye: ['channelId','message'], autorole: ['roleId'],
    welcomeDm: ['message'], antiSpam: [], antiInvite: [], antiLinks: ['allowedDomains'], badWords: ['words'],
    modLog: ['channelId'], memberCounter: ['channelId','template'],
  };
  for (const [feature, fields] of Object.entries(stringFields)) {
    for (const field of fields) if (typeof config[feature][field] !== 'string' || config[feature][field].length > (field === 'message' ? 1800 : field === 'topic' || field === 'words' ? 1024 : 500)) return false;
  }
  const numericFields: Record<string, [string, number, number][]> = {
    slowmode: [['seconds',0,21600]], antiSpam: [['maxMessages',2,30],['windowSeconds',2,60],['timeoutSeconds',0,2419200]],
    antiInvite: [['timeoutSeconds',0,2419200]], antiLinks: [['timeoutSeconds',0,2419200]], badWords: [['timeoutSeconds',0,2419200]],
  };
  for (const [feature, fields] of Object.entries(numericFields)) {
    for (const [field,min,max] of fields) if (!Number.isInteger(Number(config[feature][field])) || Number(config[feature][field]) < min || Number(config[feature][field]) > max) return false;
  }
  return true;
}
function normalized(value: any) {
  const result: Record<string, any> = {};
  for (const key of Object.keys(empty)) result[key] = { ...empty[key as keyof typeof empty], ...(value?.[key] ?? {}) };
  return result;
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'Brak ID projektu.' }, { status: 400 });
  const { data, error } = await supabase.from('bot_projects').select('ticket_config,ticket_discord_cache').eq('id', projectId).eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się pobrać konfiguracji.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: normalized(data.ticket_config?.readyFeatures), directory: data.ticket_discord_cache ?? { guilds: [], updatedAt: null } });
}

export async function PUT(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body.projectId !== 'string' || !valid(body.config)) return NextResponse.json({ error: 'Sprawdź ustawienia gotowych funkcji.' }, { status: 400 });
  const { data: current, error: readError } = await supabase.from('bot_projects').select('ticket_config').eq('id', body.projectId).eq('user_id', user.id).maybeSingle();
  if (readError) return NextResponse.json({ error: 'Nie udało się odczytać projektu.' }, { status: 500 });
  if (!current) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  const ticketConfig = { ...(current.ticket_config ?? {}), readyFeatures: normalized(body.config) };
  const { data, error } = await supabase.from('bot_projects').update({ ticket_config: ticketConfig, updated_at: new Date().toISOString() }).eq('id', body.projectId).eq('user_id', user.id).select('ticket_config').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się zapisać ustawień.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: normalized(data.ticket_config?.readyFeatures) });
}
