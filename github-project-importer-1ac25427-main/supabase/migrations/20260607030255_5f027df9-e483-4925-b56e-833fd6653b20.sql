
-- 1. SEDES: portal config
ALTER TABLE public.sedes
  ADD COLUMN IF NOT EXISTS slug text UNIQUE,
  ADD COLUMN IF NOT EXISTS tipo_negocio text NOT NULL DEFAULT 'mixto',
  ADD COLUMN IF NOT EXISTS portal_activo boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS portal_mensaje text;

-- backfill slugs
UPDATE public.sedes
SET slug = lower(regexp_replace(translate(nombre,
  'áéíóúÁÉÍÓÚñÑ ', 'aeiouAEIOUnN-'), '[^a-zA-Z0-9-]+', '-', 'g')) || '-' || substr(id::text,1,6)
WHERE slug IS NULL;

ALTER TABLE public.sedes ALTER COLUMN slug SET NOT NULL;

-- 2. RESERVAS
ALTER TABLE public.reservas
  ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'interno',
  ADD COLUMN IF NOT EXISTS cliente_nombre text,
  ADD COLUMN IF NOT EXISTS cliente_dni text,
  ADD COLUMN IF NOT EXISTS cliente_telefono text,
  ADD COLUMN IF NOT EXISTS modificador_opcion_id uuid REFERENCES public.modificador_opciones(id);

-- 3. VENTAS
ALTER TABLE public.ventas
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'pagado',
  ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'interno',
  ADD COLUMN IF NOT EXISTS cliente_nombre text,
  ADD COLUMN IF NOT EXISTS cliente_telefono text,
  ADD COLUMN IF NOT EXISTS cliente_dni text,
  ADD COLUMN IF NOT EXISTS notas text;

-- allow web orders without estadia/usuario already (nullable)

-- 4. REALTIME publication (idempotent)
DO $$ BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.reservas; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.ventas; EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- 5. RPC: get_portal_sede(slug) -> sede + habitaciones libres + productos + modificadores
CREATE OR REPLACE FUNCTION public.get_portal_sede(_slug text)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s record;
  result json;
BEGIN
  SELECT id, nombre, slug, tipo_negocio, portal_activo, portal_mensaje, direccion, telefono
    INTO s FROM public.sedes WHERE slug = _slug AND activo = true;
  IF NOT FOUND OR NOT s.portal_activo THEN
    RETURN json_build_object('error','not_found');
  END IF;

  SELECT json_build_object(
    'sede', json_build_object(
      'id', s.id, 'nombre', s.nombre, 'slug', s.slug, 'tipo_negocio', s.tipo_negocio,
      'mensaje', s.portal_mensaje, 'direccion', s.direccion, 'telefono', s.telefono
    ),
    'habitaciones', COALESCE((
      SELECT json_agg(json_build_object(
        'id', h.id, 'numero', h.numero, 'tipo', h.tipo, 'piso', h.piso,
        'precio_base', h.precio_base,
        'modificadores', COALESCE((
          SELECT json_agg(json_build_object(
            'id', m.id, 'nombre', m.nombre,
            'opciones', COALESCE((
              SELECT json_agg(json_build_object('id', mo.id, 'nombre', mo.nombre, 'precio', mo.precio, 'horas', mo.horas) ORDER BY mo.orden)
              FROM public.modificador_opciones mo WHERE mo.modificador_id = m.id
            ), '[]'::json)
          ))
          FROM public.habitacion_modificadores hm
          JOIN public.modificadores m ON m.id = hm.modificador_id AND m.activo
          WHERE hm.habitacion_id = h.id
        ), '[]'::json)
      ) ORDER BY h.numero)
      FROM public.habitaciones h
      WHERE h.sede_id = s.id AND h.estado = 'libre'
    ), '[]'::json),
    'productos', COALESCE((
      SELECT json_agg(json_build_object(
        'id', p.id, 'nombre', p.nombre, 'categoria', p.categoria, 'precio', p.precio, 'stock', p.stock
      ) ORDER BY p.categoria, p.nombre)
      FROM public.productos p
      WHERE p.sede_id = s.id AND p.activo = true AND p.stock > 0
    ), '[]'::json)
  ) INTO result;

  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.get_portal_sede(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_portal_sede(text) TO anon, authenticated;

-- 6. RPC: crear_prereserva_publica
CREATE OR REPLACE FUNCTION public.crear_prereserva_publica(
  _slug text, _habitacion_id uuid, _modificador_opcion_id uuid,
  _cliente_nombre text, _cliente_dni text, _cliente_telefono text, _notas text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sede uuid;
  v_reserva uuid;
BEGIN
  -- validations
  IF _cliente_nombre IS NULL OR length(trim(_cliente_nombre)) < 2 OR length(_cliente_nombre) > 80
     THEN RAISE EXCEPTION 'Nombre inválido'; END IF;
  IF _cliente_telefono IS NULL OR _cliente_telefono !~ '^[0-9 +()-]{6,20}$'
     THEN RAISE EXCEPTION 'Teléfono inválido'; END IF;
  IF _cliente_dni IS NOT NULL AND _cliente_dni !~ '^[A-Za-z0-9-]{4,20}$'
     THEN RAISE EXCEPTION 'Documento inválido'; END IF;

  SELECT id INTO v_sede FROM public.sedes
    WHERE slug = _slug AND activo = true AND portal_activo = true;
  IF v_sede IS NULL THEN RAISE EXCEPTION 'Sede no disponible'; END IF;

  -- ensure habitacion belongs to sede and is libre
  IF NOT EXISTS (
    SELECT 1 FROM public.habitaciones
    WHERE id = _habitacion_id AND sede_id = v_sede AND estado = 'libre'
  ) THEN RAISE EXCEPTION 'Habitación no disponible'; END IF;

  INSERT INTO public.reservas (
    sede_id, habitacion_id, fecha, hora, estado, origen,
    cliente_nombre, cliente_dni, cliente_telefono, observaciones, modificador_opcion_id
  ) VALUES (
    v_sede, _habitacion_id, CURRENT_DATE, CURRENT_TIME, 'pendiente', 'web',
    trim(_cliente_nombre), NULLIF(trim(_cliente_dni),''), trim(_cliente_telefono),
    NULLIF(trim(_notas),''), _modificador_opcion_id
  ) RETURNING id INTO v_reserva;

  RETURN v_reserva;
END;
$$;
REVOKE ALL ON FUNCTION public.crear_prereserva_publica(text,uuid,uuid,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_prereserva_publica(text,uuid,uuid,text,text,text,text) TO anon, authenticated;

-- 7. RPC: crear_pedido_publico
CREATE OR REPLACE FUNCTION public.crear_pedido_publico(
  _slug text, _items jsonb,
  _cliente_nombre text, _cliente_telefono text, _notas text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sede uuid;
  v_venta uuid;
  v_total numeric(10,2) := 0;
  item jsonb;
  v_producto record;
  v_qty int;
  v_count int;
BEGIN
  IF _cliente_nombre IS NULL OR length(trim(_cliente_nombre)) < 2 OR length(_cliente_nombre) > 80
     THEN RAISE EXCEPTION 'Nombre inválido'; END IF;
  IF _cliente_telefono IS NULL OR _cliente_telefono !~ '^[0-9 +()-]{6,20}$'
     THEN RAISE EXCEPTION 'Teléfono inválido'; END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' THEN
    RAISE EXCEPTION 'Items inválidos'; END IF;

  SELECT jsonb_array_length(_items) INTO v_count;
  IF v_count = 0 OR v_count > 50 THEN RAISE EXCEPTION 'Cantidad de items fuera de rango'; END IF;

  SELECT id INTO v_sede FROM public.sedes
    WHERE slug = _slug AND activo = true AND portal_activo = true;
  IF v_sede IS NULL THEN RAISE EXCEPTION 'Sede no disponible'; END IF;

  INSERT INTO public.ventas (sede_id, metodo_pago, total, estado, origen,
    cliente_nombre, cliente_telefono, notas)
  VALUES (v_sede, 'efectivo', 0, 'pendiente', 'web',
    trim(_cliente_nombre), trim(_cliente_telefono), NULLIF(trim(_notas),''))
  RETURNING id INTO v_venta;

  FOR item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    v_qty := COALESCE((item->>'cantidad')::int, 0);
    IF v_qty <= 0 OR v_qty > 99 THEN RAISE EXCEPTION 'Cantidad inválida'; END IF;
    SELECT id, precio INTO v_producto FROM public.productos
      WHERE id = (item->>'producto_id')::uuid AND sede_id = v_sede AND activo = true;
    IF v_producto.id IS NULL THEN RAISE EXCEPTION 'Producto no disponible'; END IF;
    INSERT INTO public.detalle_ventas (venta_id, producto_id, cantidad, precio_unitario, subtotal)
    VALUES (v_venta, v_producto.id, v_qty, v_producto.precio, v_producto.precio * v_qty);
    v_total := v_total + v_producto.precio * v_qty;
  END LOOP;

  UPDATE public.ventas SET total = v_total WHERE id = v_venta;
  RETURN v_venta;
END;
$$;
REVOKE ALL ON FUNCTION public.crear_pedido_publico(text,jsonb,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crear_pedido_publico(text,jsonb,text,text,text) TO anon, authenticated;
