CREATE OR REPLACE FUNCTION public.botblocks_admin_get_user_preview(target_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE result jsonb; target jsonb;
BEGIN
  IF NOT public.botblocks_is_admin() THEN RAISE EXCEPTION 'Brak uprawnień administratora'; END IF;
  SELECT jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at)
  INTO target FROM auth.users u WHERE u.id = target_user_id;
  IF target IS NULL THEN RAISE EXCEPTION 'Nie znaleziono użytkownika'; END IF;
  SELECT jsonb_build_object(
    'user', target,
    'projects', coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'name', p.name, 'blocks', p.blocks,
      'bot_display_name', p.bot_display_name, 'bot_description', p.bot_description,
      'bot_activity', p.bot_activity, 'bot_avatar_url', p.bot_avatar_url,
      'bot_status_text', p.bot_status_text, 'bot_activity_type', p.bot_activity_type,
      'created_at', p.created_at, 'updated_at', p.updated_at,
      'ticket_config', p.ticket_config, 'ticket_discord_cache', p.ticket_discord_cache,
      'bot_credential', (SELECT jsonb_build_object(
        'project_id', c.project_id, 'bot_username', c.bot_username, 'enabled', c.enabled,
        'runtime_status', c.runtime_status, 'runtime_message', c.runtime_message, 'last_seen_at', c.last_seen_at
      ) FROM public.bot_credentials c WHERE c.project_id = p.id)
    ) ORDER BY p.updated_at DESC), '[]'::jsonb)
  ) INTO result FROM public.bot_projects p WHERE p.user_id = target_user_id;
  RETURN result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.botblocks_admin_get_user_preview(uuid) TO authenticated, service_role;
