REVOKE EXECUTE ON FUNCTION public.botblocks_admin_get_user_preview(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_admin_get_user_projects(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_admin_list_users() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_admin_set_ban(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_admin_set_role(uuid, boolean) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_is_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.botblocks_is_banned() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.botblocks_admin_get_user_preview(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_get_user_projects(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_list_users() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_set_ban(uuid, boolean, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_admin_set_role(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.botblocks_is_banned() TO authenticated, service_role;
