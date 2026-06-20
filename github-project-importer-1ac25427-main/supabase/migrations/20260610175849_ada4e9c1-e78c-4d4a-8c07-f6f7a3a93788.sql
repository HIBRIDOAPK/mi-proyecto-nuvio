
-- Reemplaza la versión anterior para evitar spoofing del usuario auditor.
DROP FUNCTION IF EXISTS public.descontar_insumos_limpieza(uuid, uuid);

CREATE OR REPLACE FUNCTION public.descontar_insumos_limpieza(_habitacion_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_sede uuid;
  v_tipo text;
  v_resultado jsonb := '[]'::jsonb;
  v_uid uuid := auth.uid();
  r record;
  v_nuevo numeric;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autenticación requerida';
  END IF;

  SELECT sede_id, tipo INTO v_sede, v_tipo
  FROM public.habitaciones WHERE id = _habitacion_id;

  IF v_sede IS NULL THEN
    RAISE EXCEPTION 'Habitación no encontrada';
  END IF;

  IF NOT public.user_has_sede(v_uid, v_sede) THEN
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
            _habitacion_id, v_uid, 'Limpieza → Libre');
    v_resultado := v_resultado || jsonb_build_object(
      'insumo', r.nombre, 'descontado', r.cantidad_a_descontar, 'stock', v_nuevo
    );
  END LOOP;

  RETURN jsonb_build_object('sede_id', v_sede, 'tipo_habitacion', v_tipo, 'movimientos', v_resultado);
END;
$function$;

REVOKE ALL ON FUNCTION public.descontar_insumos_limpieza(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.descontar_insumos_limpieza(uuid) TO authenticated;
