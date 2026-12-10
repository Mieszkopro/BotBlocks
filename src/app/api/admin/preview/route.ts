import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const { data: isAdmin, error: roleError } = await supabase.rpc('botblocks_is_admin');
  if (roleError || isAdmin !== true) return NextResponse.json({ error: 'Brak uprawnień administratora.' }, { status: 403 });
  const targetUserId = new URL(request.url).searchParams.get('userId');
  if (!targetUserId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetUserId)) return NextResponse.json({ error: 'Nieprawidłowy użytkownik.' }, { status: 400 });
  const { data, error } = await supabase.rpc('botblocks_admin_get_user_preview', { target_user_id: targetUserId });
  if (error || !data) return NextResponse.json({ error: 'Nie udało się pobrać pełnego widoku konta.' }, { status: 404 });
  return NextResponse.json(data);
}
