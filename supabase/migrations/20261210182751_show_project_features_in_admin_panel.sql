CREATE OR REPLACE FUNCTION public.botblocks_admin_list_users()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
  IF NOT public.botblocks_is_admin() THEN RAISE EXCEPTION 'Brak uprawnień administratora'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at,
    'is_admin', EXISTS(SELECT 1 FROM public.botblocks_admins a WHERE a.user_id = u.id),
    'is_banned', EXISTS(SELECT 1 FROM public.botblocks_bans b WHERE b.user_id = u.id),
    'ban_reason', (SELECT b.reason FROM public.botblocks_bans b WHERE b.user_id = u.id),
    'projects', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'updated_at', p.updated_at,
        'blocks_count', jsonb_array_length(p.blocks),
        'tickets_enabled', coalesce((p.ticket_config->>'enabled')::boolean, false),
        'features', coalesce((
          SELECT jsonb_agg(DISTINCT enabled_features.feature_name)
          FROM (
            SELECT f.key AS feature_name
            FROM jsonb_each(coalesce(p.ticket_config->'readyFeaturesByGuild', '{}'::jsonb)) g
            CROSS JOIN LATERAL jsonb_each(g.value) f
            WHERE f.key <> 'extras' AND f.value->>'enabled' = 'true'
            UNION
            SELECT e.key AS feature_name
            FROM jsonb_each(coalesce(p.ticket_config->'readyFeaturesByGuild', '{}'::jsonb)) g
            CROSS JOIN LATERAL jsonb_each(coalesce(g.value->'extras', '{}'::jsonb)) e
            WHERE e.value->>'enabled' = 'true'
          ) enabled_features
        ), '[]'::jsonb),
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
