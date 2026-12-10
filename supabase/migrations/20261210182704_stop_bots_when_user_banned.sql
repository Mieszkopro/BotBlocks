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
    UPDATE public.bot_credentials c
    SET enabled = false, runtime_status = 'stopped',
        runtime_message = 'Konto właściciela zostało zbanowane.', updated_at = now()
    FROM public.bot_projects p
    WHERE c.project_id = p.id AND p.user_id = target_user_id;
  ELSE
    DELETE FROM public.botblocks_bans WHERE user_id = target_user_id;
  END IF;
END;
$function$;
