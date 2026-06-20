CREATE TABLE IF NOT EXISTS public.role_permisos (
  role public.app_role NOT NULL,
  modulo text NOT NULL,
  accion text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, modulo, accion)
);

GRANT SELECT ON public.role_permisos TO authenticated;
GRANT ALL ON public.role_permisos TO service_role;

ALTER TABLE public.role_permisos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "auth_read_permisos" ON public.role_permisos
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "admin_manage_permisos" ON public.role_permisos
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.user_can(_user_id uuid, _modulo text, _accion text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_super_admin(_user_id) OR EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.role_permisos rp ON rp.role = ur.role
    WHERE ur.user_id = _user_id
      AND rp.modulo = _modulo
      AND rp.accion = _accion
  );
$$;

REVOKE EXECUTE ON FUNCTION public.user_can(uuid,text,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.user_can(uuid,text,text) FROM anon;
GRANT EXECUTE ON FUNCTION public.user_can(uuid,text,text) TO authenticated, service_role;

INSERT INTO public.role_permisos(role, modulo, accion) VALUES
  ('admin','ventas','ver'),('admin','ventas','anular'),('admin','ventas','exportar'),
  ('admin','caja','ver'),('admin','caja','crear'),('admin','caja','anular'),
  ('admin','sedes','ver'),('admin','sedes','editar'),('admin','sedes','eliminar'),
  ('admin','reportes','ver'),('admin','reportes','exportar'),
  ('admin','usuarios','ver'),('admin','usuarios','gestionar'),
  ('admin','habitaciones','ver'),('admin','habitaciones','editar'),
  ('admin','productos','ver'),('admin','productos','editar'),
  ('supervisor','ventas','ver'),('supervisor','ventas','anular'),('supervisor','ventas','exportar'),
  ('supervisor','caja','ver'),('supervisor','caja','crear'),
  ('supervisor','reportes','ver'),('supervisor','reportes','exportar'),
  ('supervisor','habitaciones','ver'),('supervisor','habitaciones','editar'),
  ('supervisor','productos','ver'),
  ('recepcionista','ventas','ver'),
  ('recepcionista','caja','ver'),('recepcionista','caja','crear'),
  ('recepcionista','habitaciones','ver'),
  ('recepcionista','productos','ver')
ON CONFLICT DO NOTHING;