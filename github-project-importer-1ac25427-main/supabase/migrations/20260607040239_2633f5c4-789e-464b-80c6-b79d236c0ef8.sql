
-- ============================================================
-- 1. Helper: user_has_sede (NULL sede_id in user_roles = all sedes)
-- ============================================================
CREATE OR REPLACE FUNCTION public.user_has_sede(_user_id uuid, _sede_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (sede_id IS NULL OR sede_id = _sede_id)
  )
$$;

GRANT EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.user_has_sede(uuid, uuid) FROM anon, public;

-- ============================================================
-- 2. Rewrite staff policies with sede scoping
-- ============================================================

-- caja
DROP POLICY IF EXISTS staff_all_caja ON public.caja;
CREATE POLICY staff_all_caja ON public.caja FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- estadias
DROP POLICY IF EXISTS staff_all_estadias ON public.estadias;
CREATE POLICY staff_all_estadias ON public.estadias FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- reservas
DROP POLICY IF EXISTS staff_all_reservas ON public.reservas;
CREATE POLICY staff_all_reservas ON public.reservas FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- ventas
DROP POLICY IF EXISTS staff_all_ventas ON public.ventas;
CREATE POLICY staff_all_ventas ON public.ventas FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- detalle_ventas (scoped via venta)
DROP POLICY IF EXISTS staff_all_detventas ON public.detalle_ventas;
CREATE POLICY staff_all_detventas ON public.detalle_ventas FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.ventas v
    WHERE v.id = detalle_ventas.venta_id
      AND public.user_has_sede(auth.uid(), v.sede_id)))
  WITH CHECK (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.ventas v
    WHERE v.id = detalle_ventas.venta_id
      AND public.user_has_sede(auth.uid(), v.sede_id)));

-- inventario_movimientos (scoped via producto)
DROP POLICY IF EXISTS staff_all_inv ON public.inventario_movimientos;
CREATE POLICY staff_all_inv ON public.inventario_movimientos FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.productos p
    WHERE p.id = inventario_movimientos.producto_id
      AND public.user_has_sede(auth.uid(), p.sede_id)))
  WITH CHECK (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.productos p
    WHERE p.id = inventario_movimientos.producto_id
      AND public.user_has_sede(auth.uid(), p.sede_id)));

-- limpiezas (scoped via habitacion)
DROP POLICY IF EXISTS staff_all_limpiezas ON public.limpiezas;
CREATE POLICY staff_all_limpiezas ON public.limpiezas FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.habitaciones h
    WHERE h.id = limpiezas.habitacion_id
      AND public.user_has_sede(auth.uid(), h.sede_id)))
  WITH CHECK (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.habitaciones h
    WHERE h.id = limpiezas.habitacion_id
      AND public.user_has_sede(auth.uid(), h.sede_id)));

-- huespedes (scoped: staff sees huespedes who have estadias/reservas in their sede)
DROP POLICY IF EXISTS staff_all_huespedes ON public.huespedes;
CREATE POLICY staff_select_huespedes ON public.huespedes FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) AND (
    EXISTS (SELECT 1 FROM public.estadias e
            WHERE e.huesped_id = huespedes.id
              AND public.user_has_sede(auth.uid(), e.sede_id))
    OR NOT EXISTS (SELECT 1 FROM public.estadias e2 WHERE e2.huesped_id = huespedes.id)
  ));
CREATE POLICY staff_insert_huespedes ON public.huespedes FOR INSERT TO authenticated
  WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY staff_update_huespedes ON public.huespedes FOR UPDATE TO authenticated
  USING (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id
      AND public.user_has_sede(auth.uid(), e.sede_id)))
  WITH CHECK (public.is_staff(auth.uid()));

-- acompanantes (scoped via huesped/estadia)
DROP POLICY IF EXISTS staff_all_acompanantes ON public.acompanantes;
CREATE POLICY staff_all_acompanantes ON public.acompanantes FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = acompanantes.huesped_id
      AND public.user_has_sede(auth.uid(), e.sede_id)))
  WITH CHECK (public.is_staff(auth.uid()));

-- ============================================================
-- 3. Audit log: prevent spoofed inserts
-- ============================================================
DROP POLICY IF EXISTS staff_insert_audit ON public.auditoria;
CREATE POLICY staff_insert_audit ON public.auditoria FOR INSERT TO authenticated
  WITH CHECK (
    public.is_staff(auth.uid())
    AND usuario_id = auth.uid()
    AND accion IN ('insert','update','delete','login','logout','print','approve','reject','checkin','checkout')
  );

-- ============================================================
-- 4. Realtime: restrict broadcast/presence subscriptions to staff
-- ============================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
             WHERE n.nspname='realtime' AND c.relname='messages') THEN
    EXECUTE 'ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "nv_staff_can_receive_broadcasts" ON realtime.messages';
    EXECUTE $p$CREATE POLICY "nv_staff_can_receive_broadcasts" ON realtime.messages
      FOR SELECT TO authenticated USING (public.is_staff(auth.uid()))$p$;
    EXECUTE 'DROP POLICY IF EXISTS "nv_staff_can_send_broadcasts" ON realtime.messages';
    EXECUTE $p$CREATE POLICY "nv_staff_can_send_broadcasts" ON realtime.messages
      FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()))$p$;
  END IF;
END $$;

-- ============================================================
-- 5. Storage vouchers: add UPDATE policy (admin only)
-- ============================================================
DROP POLICY IF EXISTS "vouchers_admin_update" ON storage.objects;
CREATE POLICY "vouchers_admin_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'vouchers' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'vouchers' AND public.is_admin(auth.uid()));

-- ============================================================
-- 6. Lock down SECURITY DEFINER functions: revoke from anon where not needed
-- ============================================================
-- Internal helpers — only authenticated (needed by RLS)
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;

-- Portal RPCs are called server-side via service_role (see portal.functions.ts).
-- Revoke from anon/authenticated so they cannot be invoked directly from PostgREST.
REVOKE EXECUTE ON FUNCTION public.get_portal_sede(text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.crear_prereserva_publica(text, uuid, uuid, text, text, text, text) FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.crear_pedido_publico(text, jsonb, text, text, text) FROM anon, authenticated, public;

-- Landing stats: public read OK (aggregate only)
GRANT EXECUTE ON FUNCTION public.get_landing_stats() TO anon, authenticated;
