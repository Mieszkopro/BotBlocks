import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

type BlockKind = 'trigger' | 'reply' | 'condition' | 'channel' | 'delay' | 'reaction' | 'add_role' | 'remove_role' | 'delete_message' | 'dm' | 'random_reply' | 'timeout_member' | 'kick_member' | 'ban_member' | 'clear_messages' | 'pin_message' | 'unpin_message' | 'set_nickname' | 'mention_user' | 'create_thread' | 'lock_channel' | 'unlock_channel' | 'send_embed' | 'server_info';
type Block = { id: number; kind: BlockKind; value: string; x?: number; y?: number; nextId?: number | null; nextTrueId?: number | null; nextFalseId?: number | null };
type BotProfile = { bot_display_name?: unknown; bot_description?: unknown; bot_activity?: unknown; bot_avatar_url?: unknown; bot_status_text?: unknown; bot_activity_type?: unknown };
function validProfile(value: BotProfile) {
  const fields: [unknown, number][] = [[value.bot_display_name,32],[value.bot_description,500],[value.bot_activity,100],[value.bot_avatar_url,500],[value.bot_status_text,120]];
  if (value.bot_activity_type !== undefined && value.bot_activity_type !== null && !['Playing','Watching','Listening','Competing'].includes(String(value.bot_activity_type))) return false;
  if (!fields.every(([v,max]) => v === undefined || v === null || (typeof v === 'string' && v.length <= max))) return false;
  if (typeof value.bot_display_name === 'string' && value.bot_display_name.trim() && !/^[a-z0-9_.]{2,32}$/.test(value.bot_display_name.trim())) return false;
  if (typeof value.bot_avatar_url === 'string' && value.bot_avatar_url.trim()) { try { const url = new URL(value.bot_avatar_url); if (url.protocol !== 'https:') return false; } catch { return false; } }
  return true;
}

function validBlocks(value: unknown): value is Block[] {
  return Array.isArray(value) && value.length <= 200 && value.every((block) =>
    block && typeof block === 'object' &&
    Number.isInteger(block.id) &&
    (['trigger', 'reply', 'condition', 'channel', 'delay', 'reaction', 'add_role', 'remove_role', 'delete_message', 'dm', 'random_reply', 'timeout_member', 'kick_member', 'ban_member', 'clear_messages', 'pin_message', 'unpin_message', 'set_nickname', 'mention_user', 'create_thread', 'lock_channel', 'unlock_channel', 'send_embed', 'server_info'] as string[]).includes(block.kind) &&
    typeof block.value === 'string' && block.value.length <= 2000 && (block.x === undefined || (typeof block.x === 'number' && Number.isFinite(block.x) && block.x >= 0 && block.x <= 1400)) && (block.y === undefined || (typeof block.y === 'number' && Number.isFinite(block.y) && block.y >= 0 && block.y <= 1100)) && (block.nextId === undefined || block.nextId === null || (Number.isInteger(block.nextId) && value.some((candidate) => candidate && typeof candidate === 'object' && (candidate as {id?: unknown}).id === block.nextId))) && ['nextTrueId','nextFalseId'].every((field) => { const target = (block as Record<string, unknown>)[field]; return target === undefined || target === null || (block.kind === 'condition' && Number.isInteger(target) && value.some((candidate) => candidate && typeof candidate === 'object' && (candidate as {id?: unknown}).id === target)); })
  );
}

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się, aby zobaczyć projekty.' }, { status: 401 });

  const { data, error } = await supabase.from('bot_projects')
    .select('id,name,blocks,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type,created_at,updated_at')
    .order('updated_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Nie udało się pobrać projektów.' }, { status: 500 });

  const projectIds = (data ?? []).map((project) => project.id);
  const { data: credentials } = projectIds.length
    ? await supabase.from('bot_credentials')
        .select('project_id,bot_username,enabled,runtime_status,runtime_message')
        .in('project_id', projectIds)
    : { data: [] as { project_id: string; bot_username: string | null; enabled: boolean; runtime_status: string; runtime_message: string | null }[] };

  const projectsWithBot = (data ?? []).map((project) => ({
    ...project,
    bot_credential: credentials?.find((credential) => credential.project_id === project.id) ?? null,
  }));
  return NextResponse.json({ projects: projectsWithBot });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się, aby zapisać projekt.' }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 });
  const payload = body as { name?: unknown; blocks?: unknown; id?: unknown } & BotProfile;
  if (typeof payload.name !== 'string' || payload.name.trim().length < 1 || payload.name.trim().length > 80 || !validBlocks(payload.blocks)) {
    return NextResponse.json({ error: 'Sprawdź nazwę projektu i bloczki.' }, { status: 400 });
  }

  if (!validProfile(payload)) return NextResponse.json({ error: 'Sprawdź profil: nazwa Discord musi mieć 2–32 znaki (małe litery, cyfry, kropka lub podkreślenie), a zdjęcie poprawny adres HTTPS.' }, { status: 400 });
  const profile = { bot_display_name: typeof payload.bot_display_name === 'string' ? payload.bot_display_name.trim() : '', bot_description: typeof payload.bot_description === 'string' ? payload.bot_description.trim() : '', bot_activity: typeof payload.bot_activity === 'string' ? payload.bot_activity.trim() : '', bot_avatar_url: typeof payload.bot_avatar_url === 'string' ? payload.bot_avatar_url.trim() : '', bot_status_text: typeof payload.bot_status_text === 'string' ? payload.bot_status_text.trim() : '', bot_activity_type: typeof payload.bot_activity_type === 'string' ? payload.bot_activity_type : 'Playing' };

  if (typeof payload.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.id)) {
    const { data, error } = await supabase.from('bot_projects')
      .update({ name: payload.name.trim(), blocks: payload.blocks, ...profile, updated_at: new Date().toISOString() })
      .eq('id', payload.id).eq('user_id', user.id).select('id,name,blocks,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type,updated_at').maybeSingle();
    if (error) return NextResponse.json({ error: 'Nie udało się zaktualizować projektu.' }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu lub nie masz do niego dostępu.' }, { status: 404 });
    return NextResponse.json({ project: data });
  }

  const { data, error } = await supabase.from('bot_projects')
    .insert({ user_id: user.id, name: payload.name.trim(), blocks: payload.blocks, ...profile })
    .select('id,name,blocks,bot_display_name,bot_description,bot_activity,bot_avatar_url,bot_status_text,bot_activity_type,updated_at').single();
  if (error) return NextResponse.json({ error: 'Nie udało się zapisać projektu.' }, { status: 500 });
  return NextResponse.json({ project: data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: 'Zaloguj się.' }, { status: 401 });
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Nieprawidłowe ID.' }, { status: 400 });
  const { data, error } = await supabase.from('bot_projects').delete().eq('id', id).eq('user_id', user.id).select('id').maybeSingle();
  if (error) return NextResponse.json({ error: 'Nie udało się usunąć projektu.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Nie znaleziono projektu.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
