
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'habitaciones','productos','caja','sedes','planes','tarifas',
    'configuraciones','impresoras','huespedes','acompanantes','estadias',
    'reservas','ventas','detalle_ventas','inventario_movimientos',
    'limpiezas','mantenimientos','profiles','user_roles'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS admin_all_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY admin_all_%I ON public.%I FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()))',
      t, t
    );
  END LOOP;
END $$;
