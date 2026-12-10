import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

async function adminClient() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null, isAdmin: false };
  const { data, error: roleError } = await supabase.rpc('botblocks_is_admin');
  return { supabase, user, isAdmin: !roleError && data === true };
}

export async function GET() {
  const { supabase, user, isAdmin } = await adminClient();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ error: 'Brak uprawnień administratora.' }, { status: 403 });
  const { data, error } = await supabase.rpc('botblocks_admin_list_users');
  if (error) return NextResponse.json({ error: 'Nie udało się pobrać użytkowników.' }, { status: 500 });
  return NextResponse.json({ users: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, user, isAdmin } = await adminClient();
  if (!user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  if (!isAdmin) return NextResponse.json({ error: 'Brak uprawnień administratora.' }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 });
  const value = body as { action?: string; userId?: string; enabled?: boolean; reason?: string };
  if (!value.userId || !/^[0-9a-f-]{36}$/i.test(value.userId)) return NextResponse.json({ error: 'Nieprawidłowy użytkownik.' }, { status: 400 });
  let error;
  if (value.action === 'role' && typeof value.enabled === 'boolean') {
    ({ error } = await supabase.rpc('botblocks_admin_set_role', { target_user_id: value.userId, make_admin: value.enabled }));
  } else if (value.action === 'ban' && typeof value.enabled === 'boolean') {
    ({ error } = await supabase.rpc('botblocks_admin_set_ban', { target_user_id: value.userId, should_ban: value.enabled, ban_reason: (value.reason ?? '').slice(0, 500) }));
  } else {
    return NextResponse.json({ error: 'Nieprawidłowa akcja.' }, { status: 400 });
  }
  if (error) return NextResponse.json({ error: error.message || 'Nie udało się wykonać akcji.' }, { status: 400 });
  return NextResponse.json({ success: true });
}
