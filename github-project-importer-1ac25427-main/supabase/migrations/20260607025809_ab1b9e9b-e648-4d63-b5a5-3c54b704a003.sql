
CREATE OR REPLACE FUNCTION public.get_landing_stats()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  sedes_count bigint;
  ventas_est bigint;
  estadias_est bigint;
  reservas_est bigint;
BEGIN
  SELECT count(*) INTO sedes_count FROM public.sedes;

  SELECT GREATEST(reltuples::bigint, 0) INTO ventas_est
    FROM pg_class WHERE oid = 'public.ventas'::regclass;
  SELECT GREATEST(reltuples::bigint, 0) INTO estadias_est
    FROM pg_class WHERE oid = 'public.estadias'::regclass;
  SELECT GREATEST(reltuples::bigint, 0) INTO reservas_est
    FROM pg_class WHERE oid = 'public.reservas'::regclass;

  RETURN json_build_object(
    'sedes', sedes_count,
    'transacciones', ventas_est + estadias_est + reservas_est
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_landing_stats() TO anon, authenticated, service_role;
