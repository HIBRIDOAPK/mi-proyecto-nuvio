
-- 1) habitaciones: scope staff UPDATE by sede
DROP POLICY IF EXISTS staff_update_habitaciones ON public.habitaciones;
CREATE POLICY staff_update_habitaciones ON public.habitaciones
  FOR UPDATE TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- 2) acompanantes: WITH CHECK must mirror sede scope via estadias
DROP POLICY IF EXISTS staff_all_acompanantes ON public.acompanantes;
CREATE POLICY staff_all_acompanantes ON public.acompanantes
  FOR ALL TO authenticated
  USING (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.estadias e
      WHERE e.huesped_id = acompanantes.huesped_id
        AND public.user_has_sede(auth.uid(), e.sede_id)
    )
  )
  WITH CHECK (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.estadias e
      WHERE e.huesped_id = acompanantes.huesped_id
        AND public.user_has_sede(auth.uid(), e.sede_id)
    )
  );

-- 3) huespedes: WITH CHECK must mirror USING (sede via estadias)
DROP POLICY IF EXISTS staff_update_huespedes ON public.huespedes;
CREATE POLICY staff_update_huespedes ON public.huespedes
  FOR UPDATE TO authenticated
  USING (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.estadias e
      WHERE e.huesped_id = huespedes.id
        AND public.user_has_sede(auth.uid(), e.sede_id)
    )
  )
  WITH CHECK (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.estadias e
      WHERE e.huesped_id = huespedes.id
        AND public.user_has_sede(auth.uid(), e.sede_id)
    )
  );

-- 4) mantenimientos: scope by habitacion.sede_id
DROP POLICY IF EXISTS staff_all_mantenimientos ON public.mantenimientos;
CREATE POLICY staff_all_mantenimientos ON public.mantenimientos
  FOR ALL TO authenticated
  USING (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.habitaciones h
      WHERE h.id = mantenimientos.habitacion_id
        AND public.user_has_sede(auth.uid(), h.sede_id)
    )
  )
  WITH CHECK (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.habitaciones h
      WHERE h.id = mantenimientos.habitacion_id
        AND public.user_has_sede(auth.uid(), h.sede_id)
    )
  );

-- 5) modificadores: filter by sede
DROP POLICY IF EXISTS staff_read_modificadores ON public.modificadores;
CREATE POLICY staff_read_modificadores ON public.modificadores
  FOR SELECT TO authenticated
  USING (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

-- 6) modificador_opciones: filter by parent modificador's sede
DROP POLICY IF EXISTS staff_read_mod_opciones ON public.modificador_opciones;
CREATE POLICY staff_read_mod_opciones ON public.modificador_opciones
  FOR SELECT TO authenticated
  USING (
    public.is_staff(auth.uid()) AND EXISTS (
      SELECT 1 FROM public.modificadores m
      WHERE m.id = modificador_opciones.modificador_id
        AND public.user_has_sede(auth.uid(), m.sede_id)
    )
  );
