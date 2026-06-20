-- Reset de datos de prueba: borra usuario específico y vacía tablas operativas

-- 1) Borrar usuario megamarket (cascade limpia sedes/profiles vinculados vía triggers/FKs)
DO $$
DECLARE
  v_uid uuid;
  v_sede_ids uuid[];
BEGIN
  SELECT id INTO v_uid FROM auth.users WHERE email = 'megamarket.official@gmail.com';
  IF v_uid IS NOT NULL THEN
    SELECT array_agg(sede_id) INTO v_sede_ids
      FROM public.user_roles WHERE user_id = v_uid AND sede_id IS NOT NULL;
    IF v_sede_ids IS NOT NULL THEN
      DELETE FROM public.sedes WHERE id = ANY(v_sede_ids);
    END IF;
    DELETE FROM auth.users WHERE id = v_uid;
  END IF;
  -- También por nombre por si quedó huérfana
  DELETE FROM public.sedes WHERE nombre ILIKE '%Mega Market%';
END $$;

-- 2) Vaciar tablas operativas de prueba (orden seguro por FKs)
TRUNCATE TABLE
  public.detalle_ventas,
  public.inventario_movimientos,
  public.acompanantes,
  public.estadias,
  public.reservas,
  public.ventas,
  public.caja,
  public.limpiezas,
  public.mantenimientos,
  public.huespedes,
  public.habitacion_modificadores,
  public.habitaciones,
  public.auditoria
RESTART IDENTITY CASCADE;

-- 3) Borrar todos los usuarios de prueba restantes (esto vacía profiles, user_roles y sedes en cascada)
DELETE FROM auth.users;
DELETE FROM public.sedes;
