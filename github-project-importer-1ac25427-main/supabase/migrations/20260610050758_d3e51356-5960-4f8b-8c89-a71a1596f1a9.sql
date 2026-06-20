
DROP POLICY IF EXISTS insumos_select_sede ON public.insumos;
CREATE POLICY insumos_select_sede ON public.insumos
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id) AND public.is_staff(auth.uid()));

DROP POLICY IF EXISTS insmov_select_sede ON public.insumos_movimientos;
CREATE POLICY insmov_select_sede ON public.insumos_movimientos
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id) AND public.is_staff(auth.uid()));

DROP POLICY IF EXISTS receta_select_sede ON public.receta_limpieza_habitacion;
CREATE POLICY receta_select_sede ON public.receta_limpieza_habitacion
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id) AND public.is_staff(auth.uid()));
