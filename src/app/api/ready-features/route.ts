import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const empty = {
  youtube: { enabled: false, guildId: '', channelId: '', youtubeChannelId: '', message: '🎬 Nowy film na YouTube: {title} {url}' },
  slowmode: { enabled: false, guildId: '', channelId: '', seconds: 5 },
  topic: { enabled: false, guildId: '', channelId: '', topic: '' },
  extras: {
    welcome:{enabled:false,guildId:'',channelId:'',message:'Witaj {user} na {server}!'},
    goodbye:{enabled:false,guildId:'',channelId:'',message:'{username} opuścił(a) serwer.'},
    autorole:{enabled:false,guildId:'',roleId:''},
    antiLink:{enabled:false,guildId:'',channelId:'',mode:'delete'},
    antiSpam:{enabled:false,guildId:'',channelId:'',maxMessages:5,windowSeconds:5,timeoutMinutes:5},
    autoReply:{enabled:false,guildId:'',channelId:'',trigger:'pomoc',response:'Czego potrzebujesz?'},
    modLog:{enabled:false,guildId:'',channelId:''},
    memberCounter:{enabled:false,guildId:'',channelId:'',template:'Członkowie: {member_count}'},
    boostMessage:{enabled:false,guildId:'',channelId:'',message:'Dziękujemy {user} za boost!'},
    scheduled:{enabled:false,guildId:'',channelId:'',message:'Przypomnienie!',hour:18,minute:0}
  },
};

function valid(value: any) {
  if (!value || typeof value !== 'object') return false;
  const y = value.youtube, s = value.slowmode, t = value.topic;
  const extras = value.extras;
  const extraKeys = ['welcome','goodbye','autorole','antiLink','antiSpam','autoReply','modLog','memberCounter','boostMessage','scheduled'];
  if (!extras || typeof extras !== 'object' || extraKeys.some(k => !extras[k] || typeof extras[k].enabled !== 'boolean')) return false;
  if (extraKeys.some(k => Object.values(extras[k]).some(v => typeof v === 'string' && v.length > 2000))) return false;
  if (extras.antiSpam && (!Number.isInteger(Number(extras.antiSpam.maxMessages)) || Number(extras.antiSpam.maxMessages)<3 || Number(extras.antiSpam.maxMessages)>15 || Number(extras.antiSpam.windowSeconds)<2 || Number(extras.antiSpam.windowSeconds)>30 || Number(extras.antiSpam.timeoutMinutes)<1 || Number(extras.antiSpam.timeoutMinutes)>1440)) return false;
  if (extras.scheduled && (Number(extras.scheduled.hour)<0 || Number(extras.scheduled.hour)>23 || Number(extras.scheduled.minute)<0 || Number(extras.scheduled.minute)>59)) return false;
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
  return NextResponse.json({ config: { ...empty, ...(data.ticket_config?.readyFeatures ?? {}) }, configsByGuild: data.ticket_config?.readyFeaturesByGuild ?? {}, directory: data.ticket_discord_cache ?? { guilds: [], updatedAt: null } });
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
  const guildId = typeof body.guildId === 'string' ? body.guildId : '';
  if (!/^\\d{17,20}$/.test(guildId)) return NextResponse.json({ error: 'Wybierz prawidłowy serwer Discord.' }, { status: 400 });
  const configsByGuild = { ...((current.ticket_config?.readyFeaturesByGuild && typeof current.ticket_config.readyFeaturesByGuild === 'object') ? current.ticket_config.readyFeaturesByGuild : {}), [guildId]: body.config };
  const ticketConfig = { ...(current.ticket_config ?? {}), readyFeatures: body.config, readyFeaturesByGuild: configsByGuild };
  const { data, error } = await supabase.from('bot_projects').update({ ticket_config: ticketConfig, updated_at: new Date().toISOString() }).eq('id', body.projectId).eq('user_id', user.id).select('ticket_config').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się zapisać ustawień.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: data.ticket_config.readyFeatures, configsByGuild: data.ticket_config.readyFeaturesByGuild ?? {} });
}
