CREATE TABLE IF NOT EXISTS public.botblocks_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.botblocks_bans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  banned_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.botblocks_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.botblocks_bans ENABLE ROW LEVEL SECURITY;

INSERT INTO public.botblocks_admins(user_id)
SELECT id FROM auth.users WHERE lower(email) = lower('mieszkogajda@gmail.com')
ON CONFLICT (user_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.botblocks_is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.botblocks_admins
    WHERE user_id = (SELECT auth.uid())
  );
$function$;

CREATE OR REPLACE FUNCTION public.botblocks_is_banned()
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT coalesce(
    (SELECT jsonb_build_object('banned', true, 'reason', reason)
     FROM public.botblocks_bans WHERE user_id = (SELECT auth.uid())),
    jsonb_build_object('banned', false)
  );
$function$;

CREATE OR REPLACE FUNCTION public.botblocks_admin_set_role(target_user_id uuid, make_admin boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.botblocks_is_admin() THEN RAISE EXCEPTION 'Brak uprawnień administratora'; END IF;
  IF target_user_id = (SELECT auth.uid()) AND NOT make_admin THEN
    RAISE EXCEPTION 'Nie możesz odebrać sobie uprawnień';
  END IF;
  IF make_admin THEN
    INSERT INTO public.botblocks_admins(user_id) VALUES(target_user_id) ON CONFLICT DO NOTHING;
  ELSE
    IF (SELECT count(*) FROM public.botblocks_admins) <= 1 THEN
      RAISE EXCEPTION 'Musi pozostać co najmniej jeden administrator';
    END IF;
    DELETE FROM public.botblocks_admins WHERE user_id = target_user_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.botblocks_admin_set_ban(target_user_id uuid, should_ban boolean, ban_reason text DEFAULT '')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.botblocks_is_admin() THEN RAISE EXCEPTION 'Brak uprawnień administratora'; END IF;
  IF target_user_id = (SELECT auth.uid()) THEN RAISE EXCEPTION 'Nie możesz zbanować własnego konta'; END IF;
  IF should_ban THEN
    INSERT INTO public.botblocks_bans(user_id, reason, banned_by)
    VALUES(target_user_id, left(coalesce(ban_reason, ''), 500), (SELECT auth.uid()))
    ON CONFLICT(user_id) DO UPDATE
      SET reason = excluded.reason, banned_by = excluded.banned_by, created_at = now();
  ELSE
    DELETE FROM public.botblocks_bans WHERE user_id = target_user_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.botblocks_admin_list_users()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
  IF NOT public.botblocks_is_admin() THEN RAISE EXCEPTION 'Brak uprawnień administratora'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'created_at', u.created_at,
    'is_admin', EXISTS(SELECT 1 FROM public.botblocks_admins a WHERE a.user_id = u.id),
    'is_banned', EXISTS(SELECT 1 FROM public.botblocks_bans b WHERE b.user_id = u.id),
    'ban_reason', (SELECT b.reason FROM public.botblocks_bans b WHERE b.user_id = u.id),
    'projects', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'updated_at', p.updated_at,
        'blocks_count', jsonb_array_length(p.blocks),
        'tickets_enabled', coalesce((p.ticket_config->>'enabled')::boolean, false),
        'bot', (SELECT jsonb_build_object('username', c.bot_username, 'enabled', c.enabled, 'status', c.runtime_status)
                FROM public.bot_credentials c WHERE c.project_id = p.id)
      ) ORDER BY p.updated_at DESC)
      FROM public.bot_projects p WHERE p.user_id = u.id
    ), '[]'::jsonb)
  ) ORDER BY u.created_at DESC), '[]'::jsonb)
  INTO result FROM auth.users u;
  RETURN result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.botblocks_is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_is_banned() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_set_role(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_set_ban(uuid, boolean, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_list_users() TO authenticated, service_role;
