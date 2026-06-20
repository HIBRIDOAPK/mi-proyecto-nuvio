
-- 1) Tighten huespedes SELECT/UPDATE to require relation via estadias/reservas in user's sede
DROP POLICY IF EXISTS staff_select_huespedes ON public.huespedes;
DROP POLICY IF EXISTS staff_update_huespedes ON public.huespedes;

CREATE POLICY staff_select_huespedes ON public.huespedes
FOR SELECT TO authenticated
USING (
  is_super_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id
      AND user_has_sede(auth.uid(), e.sede_id)
  )
  OR EXISTS (
    SELECT 1 FROM public.reservas r
    WHERE r.huesped_id = huespedes.id
      AND user_has_sede(auth.uid(), r.sede_id)
  )
);

CREATE POLICY staff_update_huespedes ON public.huespedes
FOR UPDATE TO authenticated
USING (
  is_super_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id
      AND user_has_sede(auth.uid(), e.sede_id)
  )
)
WITH CHECK (
  is_super_admin(auth.uid())
  OR EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id
      AND user_has_sede(auth.uid(), e.sede_id)
  )
);

-- 2) Restrict insumos_movimientos insert policy from public to authenticated
DROP POLICY IF EXISTS insmov_insert_sede ON public.insumos_movimientos;
CREATE POLICY insmov_insert_sede ON public.insumos_movimientos
FOR INSERT TO authenticated
WITH CHECK (user_has_sede(auth.uid(), sede_id) AND is_staff(auth.uid()));

-- 3) Revoke EXECUTE on internal SECURITY DEFINER helpers from anon (and PUBLIC).
--    Keep public RPCs (portal/landing/prereserva/pedido) callable by anon.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_has_any_sede(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_can(uuid, text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.descontar_insumos_limpieza(uuid) FROM PUBLIC, anon;
