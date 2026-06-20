-- Revoke EXECUTE on trigger-only SECURITY DEFINER functions; they are invoked
-- by Postgres triggers, never by API callers.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sedes_set_slug() FROM PUBLIC, anon, authenticated;

-- RLS helper functions: only need to be callable by authenticated users
-- (RLS policies on user-scoped tables evaluate them as the querying role).
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) TO authenticated;

-- Public RPCs used by the unauthenticated portal: keep EXECUTE for anon + authenticated.
-- (No change needed; they intentionally must be callable by the public.)
