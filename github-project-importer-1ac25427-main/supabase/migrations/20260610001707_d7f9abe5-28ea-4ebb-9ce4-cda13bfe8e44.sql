
-- ============= INSUMOS =============
CREATE TABLE public.insumos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  unidad_medida text NOT NULL DEFAULT 'unidad',
  stock_actual numeric(12,2) NOT NULL DEFAULT 0,
  stock_minimo numeric(12,2) NOT NULL DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(sede_id, nombre)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.insumos TO authenticated;
GRANT ALL ON public.insumos TO service_role;
ALTER TABLE public.insumos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "insumos_select_sede" ON public.insumos
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id));
CREATE POLICY "insumos_admin_all" ON public.insumos
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

CREATE TRIGGER trg_insumos_updated BEFORE UPDATE ON public.insumos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_insumos_sede ON public.insumos(sede_id);

-- ============= MOVIMIENTOS =============
CREATE TABLE public.insumos_movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('ingreso','ajuste','consumo_limpieza','merma')),
  cantidad numeric(12,2) NOT NULL,
  stock_resultante numeric(12,2) NOT NULL,
  habitacion_id uuid REFERENCES public.habitaciones(id) ON DELETE SET NULL,
  usuario_id uuid,
  motivo text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.insumos_movimientos TO authenticated;
GRANT ALL ON public.insumos_movimientos TO service_role;
ALTER TABLE public.insumos_movimientos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "insmov_select_sede" ON public.insumos_movimientos
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id));
CREATE POLICY "insmov_insert_sede" ON public.insumos_movimientos
  FOR INSERT TO authenticated
  WITH CHECK (public.user_has_sede(auth.uid(), sede_id));

CREATE INDEX idx_insmov_insumo ON public.insumos_movimientos(insumo_id, created_at DESC);
CREATE INDEX idx_insmov_sede ON public.insumos_movimientos(sede_id, created_at DESC);

-- ============= RECETAS =============
CREATE TABLE public.receta_limpieza_habitacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  tipo_habitacion text NOT NULL,
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  cantidad_a_descontar numeric(12,2) NOT NULL CHECK (cantidad_a_descontar > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(sede_id, tipo_habitacion, insumo_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.receta_limpieza_habitacion TO authenticated;
GRANT ALL ON public.receta_limpieza_habitacion TO service_role;
ALTER TABLE public.receta_limpieza_habitacion ENABLE ROW LEVEL SECURITY;

CREATE POLICY "receta_select_sede" ON public.receta_limpieza_habitacion
  FOR SELECT TO authenticated
  USING (public.user_has_sede(auth.uid(), sede_id));
CREATE POLICY "receta_admin_all" ON public.receta_limpieza_habitacion
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id))
  WITH CHECK (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id));

CREATE TRIGGER trg_receta_updated BEFORE UPDATE ON public.receta_limpieza_habitacion
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE INDEX idx_receta_sede_tipo ON public.receta_limpieza_habitacion(sede_id, tipo_habitacion);

-- ============= RPC: DESCONTAR INSUMOS =============
CREATE OR REPLACE FUNCTION public.descontar_insumos_limpieza(_habitacion_id uuid, _usuario_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sede uuid;
  v_tipo text;
  v_resultado jsonb := '[]'::jsonb;
  r record;
  v_nuevo numeric;
BEGIN
  SELECT sede_id, tipo INTO v_sede, v_tipo
  FROM public.habitaciones WHERE id = _habitacion_id;

  IF v_sede IS NULL THEN
    RAISE EXCEPTION 'Habitación no encontrada';
  END IF;

  -- Validar permiso del usuario sobre la sede (si es authenticated)
  IF auth.uid() IS NOT NULL AND NOT public.user_has_sede(auth.uid(), v_sede) THEN
    RAISE EXCEPTION 'Sin permisos sobre la sede';
  END IF;

  FOR r IN
    SELECT rlh.insumo_id, rlh.cantidad_a_descontar, i.nombre, i.stock_actual
    FROM public.receta_limpieza_habitacion rlh
    JOIN public.insumos i ON i.id = rlh.insumo_id
    WHERE rlh.sede_id = v_sede AND rlh.tipo_habitacion = v_tipo AND i.activo
  LOOP
    v_nuevo := r.stock_actual - r.cantidad_a_descontar;
    UPDATE public.insumos SET stock_actual = v_nuevo, updated_at = now()
      WHERE id = r.insumo_id;
    INSERT INTO public.insumos_movimientos
      (insumo_id, sede_id, tipo, cantidad, stock_resultante, habitacion_id, usuario_id, motivo)
    VALUES (r.insumo_id, v_sede, 'consumo_limpieza', -r.cantidad_a_descontar, v_nuevo,
            _habitacion_id, COALESCE(_usuario_id, auth.uid()), 'Limpieza → Libre');
    v_resultado := v_resultado || jsonb_build_object(
      'insumo', r.nombre, 'descontado', r.cantidad_a_descontar, 'stock', v_nuevo
    );
  END LOOP;

  RETURN jsonb_build_object('sede_id', v_sede, 'tipo_habitacion', v_tipo, 'movimientos', v_resultado);
END;
$$;

GRANT EXECUTE ON FUNCTION public.descontar_insumos_limpieza(uuid, uuid) TO authenticated;
