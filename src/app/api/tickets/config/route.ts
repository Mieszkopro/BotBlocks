import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const defaults = {
  enabled: false, guildId: '', panelChannelId: '', categoryChannelId: '', supportRoleId: '', logChannelId: '',
  panelTitle: 'Centrum pomocy', panelDescription: 'Wybierz kategorię, aby otworzyć prywatny ticket.',
  buttonLabel: 'Utwórz ticket',
  welcomeMessage: 'Witaj {user}! Opisz dokładnie, w czym możemy pomóc. Zespół wsparcia wkrótce odpowie.',
  transcriptEnabled: true, claimEnabled: true,
  categories: [
    { id: 'support', name: 'Pomoc ogólna', emoji: '🎫', description: 'Pytania i pomoc' },
    { id: 'report', name: 'Zgłoszenie', emoji: '🚩', description: 'Zgłoś problem lub użytkownika' },
    { id: 'partnership', name: 'Współpraca', emoji: '🤝', description: 'Propozycje współpracy' },
  ],
};

function validConfig(value: unknown) {
  if (!value || typeof value !== 'object') return false;
  const config = value as Record<string, unknown>;
  const strings = ['guildId','panelChannelId','categoryChannelId','supportRoleId','logChannelId','panelTitle','panelDescription','buttonLabel','welcomeMessage'];
  if (typeof config.enabled !== 'boolean' || !strings.every(key => typeof config[key] === 'string')) return false;
  if (['panelTitle','panelDescription','buttonLabel','welcomeMessage'].some(key => String(config[key]).length > 1000)) return false;
  if (typeof config.transcriptEnabled !== 'boolean' || typeof config.claimEnabled !== 'boolean') return false;
  if (!Array.isArray(config.categories) || config.categories.length < 1 || config.categories.length > 10) return false;
  const ids = new Set<string>();
  return config.categories.every((item: any) => {
    if (!item || typeof item.id !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(item.id) || ids.has(item.id)) return false;
    ids.add(item.id);
    return typeof item.name === 'string' && item.name.trim().length > 0 && item.name.length <= 80 &&
      typeof item.emoji === 'string' && item.emoji.length <= 16 &&
      typeof item.description === 'string' && item.description.length <= 100;
  });
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'Brak ID projektu.' }, { status: 400 });
  const { data, error } = await supabase.from('bot_projects').select('ticket_config,ticket_discord_cache').eq('id', projectId).eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się pobrać konfiguracji ticketów.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: { ...defaults, ...(data.ticket_config ?? {}) }, directory: data.ticket_discord_cache ?? { guilds: [], updatedAt: null } });
}

export async function PUT(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body.projectId !== 'string' || !validConfig(body.config)) return NextResponse.json({ error: 'Sprawdź ustawienia systemu ticketów.' }, { status: 400 });
  const { data: current, error: readError } = await supabase.from('bot_projects').select('ticket_config').eq('id', body.projectId).eq('user_id', user.id).maybeSingle();
  if (readError) return NextResponse.json({ error: 'Nie udało się odczytać projektu.' }, { status: 500 });
  if (!current) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  const config = { ...defaults, ...body.config, ...(current.ticket_config?.readyFeatures ? { readyFeatures: current.ticket_config.readyFeatures } : {}) };
  const { data, error } = await supabase.from('bot_projects').update({ ticket_config: config, updated_at: new Date().toISOString() })
    .eq('id', body.projectId).eq('user_id', user.id).select('ticket_config').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się zapisać ustawień ticketów.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ config: data.ticket_config });
}
