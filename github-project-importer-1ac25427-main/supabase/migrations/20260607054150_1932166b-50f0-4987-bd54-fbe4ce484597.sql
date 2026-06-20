
DROP POLICY IF EXISTS admin_all_planes ON public.planes;
DROP POLICY IF EXISTS admin_write_planes ON public.planes;
CREATE POLICY planes_admin_manage ON public.planes FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));

DROP POLICY IF EXISTS admin_all_tarifas ON public.tarifas;
DROP POLICY IF EXISTS admin_write_tarifas ON public.tarifas;
CREATE POLICY tarifas_admin_manage ON public.tarifas FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.planes p WHERE p.id = tarifas.plan_id AND public.user_has_sede(auth.uid(), p.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.planes p WHERE p.id = tarifas.plan_id AND public.user_has_sede(auth.uid(), p.sede_id))));

DROP POLICY IF EXISTS admin_all_modificadores ON public.modificadores;
CREATE POLICY modificadores_admin_manage ON public.modificadores FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));

DROP POLICY IF EXISTS admin_all_mod_opciones ON public.modificador_opciones;
CREATE POLICY mod_opciones_admin_manage ON public.modificador_opciones FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.modificadores m WHERE m.id = modificador_opciones.modificador_id AND public.user_has_sede(auth.uid(), m.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.modificadores m WHERE m.id = modificador_opciones.modificador_id AND public.user_has_sede(auth.uid(), m.sede_id))));

DROP POLICY IF EXISTS admin_all_hab_mod ON public.habitacion_modificadores;
CREATE POLICY hab_mod_admin_manage ON public.habitacion_modificadores FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = habitacion_modificadores.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = habitacion_modificadores.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))));

DROP POLICY IF EXISTS admin_all_inventario_movimientos ON public.inventario_movimientos;
CREATE POLICY inv_mov_admin_manage ON public.inventario_movimientos FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.productos p WHERE p.id = inventario_movimientos.producto_id AND public.user_has_sede(auth.uid(), p.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.productos p WHERE p.id = inventario_movimientos.producto_id AND public.user_has_sede(auth.uid(), p.sede_id))));

DROP POLICY IF EXISTS admin_all_limpiezas ON public.limpiezas;
CREATE POLICY limpiezas_admin_manage ON public.limpiezas FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = limpiezas.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = limpiezas.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))));

DROP POLICY IF EXISTS admin_all_mantenimientos ON public.mantenimientos;
CREATE POLICY mantenimientos_admin_manage ON public.mantenimientos FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = mantenimientos.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.habitaciones h WHERE h.id = mantenimientos.habitacion_id AND public.user_has_sede(auth.uid(), h.sede_id))));

DROP POLICY IF EXISTS admin_all_detalle_ventas ON public.detalle_ventas;
CREATE POLICY detalle_ventas_admin_manage ON public.detalle_ventas FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.ventas v WHERE v.id = detalle_ventas.venta_id AND public.user_has_sede(auth.uid(), v.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.ventas v WHERE v.id = detalle_ventas.venta_id AND public.user_has_sede(auth.uid(), v.sede_id))));

DROP POLICY IF EXISTS admin_all_acompanantes ON public.acompanantes;
CREATE POLICY acompanantes_admin_manage ON public.acompanantes FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.estadias e WHERE e.huesped_id = acompanantes.huesped_id AND public.user_has_sede(auth.uid(), e.sede_id))))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND EXISTS (
  SELECT 1 FROM public.estadias e WHERE e.huesped_id = acompanantes.huesped_id AND public.user_has_sede(auth.uid(), e.sede_id))));

DROP POLICY IF EXISTS admin_all_impresoras ON public.impresoras;
DROP POLICY IF EXISTS admin_write_printers ON public.impresoras;
CREATE POLICY impresoras_admin_manage ON public.impresoras FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));

-- AUDITORIA has no sede_id; scope by the actor user's sede membership.
DROP POLICY IF EXISTS admin_read_audit ON public.auditoria;
CREATE POLICY auditoria_admin_read ON public.auditoria FOR SELECT TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auditoria.usuario_id
      AND ur.sede_id IS NOT NULL
      AND public.user_has_sede(auth.uid(), ur.sede_id)
  ))
);

-- HUESPEDES — admin must have a sede to insert
DROP POLICY IF EXISTS huespedes_admin_manage ON public.huespedes;
CREATE POLICY huespedes_admin_manage ON public.huespedes FOR ALL TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id AND public.user_has_sede(auth.uid(), e.sede_id)
  ))
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND public.user_has_any_sede(auth.uid()))
);
