import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const profileFields = [
  'bot_display_name',
  'bot_description',
  'bot_activity',
  'bot_avatar_url',
  'bot_status_text',
  'bot_activity_type',
] as const;

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się, aby zapisać ustawienia profilu.' }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane profilu.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Nieprawidłowe dane profilu.' }, { status: 400 });

  const payload = body as { projectId?: unknown } & Record<(typeof profileFields)[number], unknown>;
  if (typeof payload.projectId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.projectId)) {
    return NextResponse.json({ error: 'Najpierw zapisz projekt.' }, { status: 400 });
  }

  const limits: Record<(typeof profileFields)[number], number> = {
    bot_display_name: 32,
    bot_description: 500,
    bot_activity: 100,
    bot_avatar_url: 500,
    bot_status_text: 120,
    bot_activity_type: 20,
  };
  const profile: Record<string, string> = {};
  for (const field of profileFields) {
    const value = payload[field];
    if (typeof value !== 'string' || value.length > limits[field]) {
      return NextResponse.json({ error: 'Sprawdź długość pól profilu.' }, { status: 400 });
    }
    profile[field] = value.trim();
  }

  if (profile.bot_display_name && !/^[a-z0-9_.]{2,32}$/.test(profile.bot_display_name)) {
    return NextResponse.json({ error: 'Nazwa bota musi mieć 2–32 znaki: małe litery, cyfry, kropka lub podkreślenie.' }, { status: 400 });
  }
  if (!['Playing', 'Watching', 'Listening', 'Competing'].includes(profile.bot_activity_type)) {
    return NextResponse.json({ error: 'Wybierz prawidłowy typ aktywności.' }, { status: 400 });
  }
  if (profile.bot_avatar_url) {
    try {
      const avatar = new URL(profile.bot_avatar_url);
      if (avatar.protocol !== 'https:') throw new Error('invalid protocol');
    } catch {
      return NextResponse.json({ error: 'Zdjęcie profilowe musi być pełnym adresem HTTPS do obrazka.' }, { status: 400 });
    }
  }

  const { data, error } = await supabase.from('bot_projects')
    .update({ ...profile, updated_at: new Date().toISOString() })
    .eq('id', payload.projectId)
    .eq('user_id', user.id)
    .select('id,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type,updated_at')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Nie udało się zapisać profilu bota.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu lub nie masz do niego dostępu.' }, { status: 404 });

  return NextResponse.json({ profile: data });
}
