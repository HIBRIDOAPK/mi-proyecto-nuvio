
-- habitaciones: restrict SELECT to user's sedes
DROP POLICY IF EXISTS staff_read_habitaciones ON public.habitaciones;
CREATE POLICY staff_read_habitaciones ON public.habitaciones
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

-- productos: restrict SELECT and UPDATE to user's sedes
DROP POLICY IF EXISTS staff_read_productos ON public.productos;
CREATE POLICY staff_read_productos ON public.productos
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

DROP POLICY IF EXISTS staff_update_productos ON public.productos;
CREATE POLICY staff_update_productos ON public.productos
  FOR UPDATE TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id))
  WITH CHECK (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

-- configuraciones: restrict SELECT to user's sedes
DROP POLICY IF EXISTS staff_read_conf ON public.configuraciones;
CREATE POLICY staff_read_conf ON public.configuraciones
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND sede_id IS NOT NULL AND user_has_sede(auth.uid(), sede_id));

-- impresoras: restrict SELECT to user's sedes
DROP POLICY IF EXISTS staff_read_printers ON public.impresoras;
CREATE POLICY staff_read_printers ON public.impresoras
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

-- planes: restrict SELECT to user's sedes
DROP POLICY IF EXISTS staff_read_planes ON public.planes;
CREATE POLICY staff_read_planes ON public.planes
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

-- sedes: restrict SELECT to user's sedes
DROP POLICY IF EXISTS staff_read_sedes ON public.sedes;
CREATE POLICY staff_read_sedes ON public.sedes
  FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), id));

-- tarifas: restrict via planes -> sede
DROP POLICY IF EXISTS staff_read_tarifas ON public.tarifas;
CREATE POLICY staff_read_tarifas ON public.tarifas
  FOR SELECT TO authenticated
  USING (
    is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.planes p
      WHERE p.id = tarifas.plan_id
        AND user_has_sede(auth.uid(), p.sede_id)
    )
  );

-- habitacion_modificadores: restrict via habitaciones -> sede
DROP POLICY IF EXISTS staff_read_hab_mod ON public.habitacion_modificadores;
CREATE POLICY staff_read_hab_mod ON public.habitacion_modificadores
  FOR SELECT TO authenticated
  USING (
    is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.habitaciones h
      WHERE h.id = habitacion_modificadores.habitacion_id
        AND user_has_sede(auth.uid(), h.sede_id)
    )
  );

-- huespedes: remove the OR NOT EXISTS branch that exposed unlinked PII
DROP POLICY IF EXISTS staff_select_huespedes ON public.huespedes;
CREATE POLICY staff_select_huespedes ON public.huespedes
  FOR SELECT TO authenticated
  USING (
    is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.estadias e
      WHERE e.huesped_id = huespedes.id
        AND user_has_sede(auth.uid(), e.sede_id)
    )
  );

-- realtime: restrict staff broadcasts to topics prefixed with their sede uuid
DROP POLICY IF EXISTS nv_staff_can_receive_broadcasts ON realtime.messages;
CREATE POLICY nv_staff_can_receive_broadcasts ON realtime.messages
  FOR SELECT TO authenticated
  USING (
    is_staff(auth.uid())
    AND (realtime.topic() ~ '^sede:[0-9a-f-]{36}:')
    AND user_has_sede(
      auth.uid(),
      (split_part(realtime.topic(), ':', 2))::uuid
    )
  );

DROP POLICY IF EXISTS nv_staff_can_send_broadcasts ON realtime.messages;
CREATE POLICY nv_staff_can_send_broadcasts ON realtime.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    is_staff(auth.uid())
    AND (realtime.topic() ~ '^sede:[0-9a-f-]{36}:')
    AND user_has_sede(
      auth.uid(),
      (split_part(realtime.topic(), ':', 2))::uuid
    )
  );
