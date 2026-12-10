import { createCipheriv, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function encryptionKey() {
  const encoded = process.env.BOT_TOKEN_ENCRYPTION_KEY;
  if (!encoded) throw new Error('Brakuje BOT_TOKEN_ENCRYPTION_KEY po stronie serwera.');
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== 32) throw new Error('BOT_TOKEN_ENCRYPTION_KEY musi być kluczem base64 o długości 32 bajtów.');
  return key;
}

async function currentUser() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

export async function GET(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'Brakuje ID projektu.' }, { status: 400 });

  const { data, error } = await supabase.from('bot_credentials')
    .select('project_id,bot_username,enabled,runtime_status,runtime_message,last_seen_at')
    .eq('project_id', projectId).eq('user_id', user.id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się pobrać statusu bota.' }, { status: 500 });
  return NextResponse.json({ credential: data });
}

export async function POST(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 });
  const { projectId, token } = body as { projectId?: unknown; token?: unknown };
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId) || typeof token !== 'string' || token.length < 40 || token.length > 200) {
    return NextResponse.json({ error: 'Podaj zapisany projekt i poprawny token bota.' }, { status: 400 });
  }

  const { data: project, error: projectError } = await supabase.from('bot_projects')
    .select('id').eq('id', projectId).eq('user_id', user.id).maybeSingle();
  if (projectError || !project) return NextResponse.json({ error: 'Projekt nie istnieje lub nie należy do Ciebie.' }, { status: 404 });

  const discordResponse = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: `Bot ${token}` },
    cache: 'no-store',
  });
  if (!discordResponse.ok) return NextResponse.json({ error: 'Discord odrzucił token. Sprawdź, czy skopiowano token bota, a nie Client Secret.' }, { status: 400 });
  const bot = await discordResponse.json() as { id?: string; username?: string };
  if (!bot.id || !bot.username) return NextResponse.json({ error: 'Discord nie zwrócił danych bota.' }, { status: 400 });

  try {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
    const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const { error } = await supabase.from('bot_credentials').upsert({
      project_id: projectId,
      user_id: user.id,
      token_ciphertext: ciphertext.toString('base64'),
      token_iv: iv.toString('base64'),
      token_auth_tag: authTag.toString('base64'),
      bot_user_id: bot.id,
      bot_username: bot.username,
      enabled: false,
      runtime_status: 'stopped',
      runtime_message: 'Token zapisany. Bot jest zatrzymany.',
      updated_at: new Date().toISOString(),
    }, { onConflict: 'project_id' });
    if (error) return NextResponse.json({ error: 'Nie udało się bezpiecznie zapisać tokenu.' }, { status: 500 });
    return NextResponse.json({ success: true, bot: { id: bot.id, username: bot.username } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Błąd konfiguracji szyfrowania.';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 });
  const { projectId, action } = body as { projectId?: unknown; action?: unknown };
  if (typeof projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(projectId) || !['start','stop'].includes(String(action))) {
    return NextResponse.json({ error: 'Nieprawidłowa akcja.' }, { status: 400 });
  }
  const enabled = action === 'start';
  const { data, error } = await supabase.from('bot_credentials').update({
    enabled,
    runtime_status: enabled ? 'starting' : 'stopped',
    runtime_message: enabled ? 'Oczekiwanie na worker bota.' : 'Bot zatrzymany.',
    updated_at: new Date().toISOString(),
  }).eq('project_id', projectId).eq('user_id', user.id)
    .select('project_id,enabled,runtime_status,runtime_message').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się zmienić stanu bota.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Najpierw dodaj token Discord.' }, { status: 404 });
  return NextResponse.json({ credential: data });
}

export async function DELETE(request: Request) {
  const { supabase, user } = await currentUser();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'Brakuje ID projektu.' }, { status: 400 });
  const { data, error } = await supabase.from('bot_credentials').delete()
    .eq('project_id', projectId).eq('user_id', user.id).select('project_id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się usunąć tokenu.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono tokenu.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
