
-- Revoke broad PUBLIC execute on all SECURITY DEFINER functions, then grant narrowly.

-- Trigger / internal helpers: not exposed via API
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sedes_set_slug() FROM PUBLIC, anon, authenticated;

-- Role/permission helpers: used in RLS policies. Policies run as the querying role,
-- so authenticated needs EXECUTE. anon does not.
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.user_has_sede(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.user_has_any_sede(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_any_sede(uuid) TO authenticated, service_role;

-- Public portal/landing RPCs: intentionally callable without sign-in.
REVOKE ALL ON FUNCTION public.get_landing_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_landing_stats() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_portal_sede(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_portal_sede(text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.crear_prereserva_publica(text, uuid, uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_prereserva_publica(text, uuid, uuid, text, text, text, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.crear_pedido_publico(text, jsonb, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_pedido_publico(text, jsonb, text, text, text) TO anon, authenticated, service_role;
