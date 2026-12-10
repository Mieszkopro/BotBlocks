import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const empty = {
  youtube: { enabled: false, guildId: '', channelId: '', youtubeChannelId: '', message: '🎬 Nowy film na YouTube: {title} {url}' },
  slowmode: { enabled: false, guildId: '', channelId: '', seconds: 5 },
  topic: { enabled: false, guildId: '', channelId: '', topic: '' },
};

function valid(value: any) {
  if (!value || typeof value !== 'object') return false;
  const y = value.youtube, s = value.slowmode, t = value.topic;
  return !!y && typeof y.enabled === 'boolean' && ['guildId','channelId','youtubeChannelId','message'].every(k => typeof y[k] === 'string') &&
    y.youtubeChannelId.length <= 64 && y.message.length <= 1000 &&
    !!s && typeof s.enabled === 'boolean' && ['guildId','channelId'].every(k => typeof s[k] === 'string') && Number.isInteger(Number(s.seconds)) && Number(s.seconds) >= 0 && Number(s.seconds) <= 21600 &&
    !!t && typeof t.enabled === 'boolean' && ['guildId','channelId','topic'].every(k => typeof t[k] === 'string') && t.topic.length <= 1024;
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
  return NextResponse.json({ config: { ...empty, ...(data.ticket_config?.readyFeatures ?? {}) }, directory: data.ticket_discord_cache ?? { guilds: [], updatedAt: null } });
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
  const ticketConfig = { ...(current.ticket_config ?? {}), readyFeatures: body.config };
  const { data, error } = await supabase.from('bot_projects').update({ ticket_config: ticketConfig, updated_at: new Date().toISOString() }).eq('id', body.projectId).eq('user_id', user.id).select('ticket_config').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się zapisać ustawień.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: data.ticket_config.readyFeatures });
}
