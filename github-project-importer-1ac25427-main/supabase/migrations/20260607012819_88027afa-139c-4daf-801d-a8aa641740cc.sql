
CREATE TYPE public.app_role AS ENUM ('super_admin', 'admin', 'supervisor', 'recepcionista');
CREATE TYPE public.habitacion_tipo AS ENUM ('simple', 'matrimonial', 'doble_cama', 'suite');
CREATE TYPE public.habitacion_estado AS ENUM ('libre', 'ocupada', 'reservada', 'limpieza', 'mantenimiento');
CREATE TYPE public.reserva_estado AS ENUM ('pendiente', 'confirmada', 'cancelada', 'completada');
CREATE TYPE public.estadia_estado AS ENUM ('activa', 'finalizada', 'cancelada');
CREATE TYPE public.metodo_pago AS ENUM ('efectivo', 'yape', 'plin', 'tarjeta', 'transferencia');
CREATE TYPE public.producto_categoria AS ENUM ('bebidas', 'snacks', 'aseo', 'extras');
CREATE TYPE public.movimiento_tipo AS ENUM ('entrada', 'salida', 'ajuste');
CREATE TYPE public.limpieza_estado AS ENUM ('pendiente', 'en_proceso', 'finalizada');
CREATE TYPE public.caja_tipo AS ENUM ('apertura', 'cierre', 'ingreso', 'egreso');
CREATE TYPE public.mantenimiento_estado AS ENUM ('pendiente', 'en_proceso', 'finalizado');

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.sedes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL, direccion TEXT, telefono TEXT, ruc TEXT,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sedes TO authenticated;
GRANT ALL ON public.sedes TO service_role;
ALTER TABLE public.sedes ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_sedes_updated BEFORE UPDATE ON public.sedes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL DEFAULT '', correo TEXT, telefono TEXT,
  sede_id UUID REFERENCES public.sedes(id) ON DELETE SET NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  sede_id UUID REFERENCES public.sedes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role, sede_id)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','super_admin'))
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id)
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE user_count INTEGER; assigned_role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, nombre, correo)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nombre', split_part(NEW.email,'@',1)), NEW.email);
  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count <= 1 THEN assigned_role := 'super_admin'; ELSE assigned_role := 'recepcionista'; END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role);
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "staff_read_sedes" ON public.sedes FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_write_sedes" ON public.sedes FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "users_read_own_profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "users_update_own_profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "admin_insert_profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()) OR id = auth.uid());
CREATE POLICY "users_read_own_roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE public.habitaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  numero TEXT NOT NULL, tipo public.habitacion_tipo NOT NULL,
  piso INTEGER NOT NULL DEFAULT 1,
  precio_base NUMERIC(10,2) NOT NULL DEFAULT 0,
  estado public.habitacion_estado NOT NULL DEFAULT 'libre',
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (sede_id, numero)
);
CREATE INDEX idx_habitaciones_sede ON public.habitaciones(sede_id);
CREATE INDEX idx_habitaciones_estado ON public.habitaciones(estado);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habitaciones TO authenticated;
GRANT ALL ON public.habitaciones TO service_role;
ALTER TABLE public.habitaciones ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_habitaciones_updated BEFORE UPDATE ON public.habitaciones FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_read_habitaciones" ON public.habitaciones FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "staff_update_habitaciones" ON public.habitaciones FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "admin_insert_habitaciones" ON public.habitaciones FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "admin_delete_habitaciones" ON public.habitaciones FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.planes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL, horas INTEGER NOT NULL, precio NUMERIC(10,2) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.planes TO authenticated;
GRANT ALL ON public.planes TO service_role;
ALTER TABLE public.planes ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_planes_updated BEFORE UPDATE ON public.planes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_read_planes" ON public.planes FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_write_planes" ON public.planes FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.huespedes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dni TEXT NOT NULL, nombre TEXT NOT NULL,
  telefono TEXT, correo TEXT, direccion TEXT,
  nacionalidad TEXT DEFAULT 'Peruana',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_huespedes_dni ON public.huespedes(dni);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.huespedes TO authenticated;
GRANT ALL ON public.huespedes TO service_role;
ALTER TABLE public.huespedes ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_huespedes_updated BEFORE UPDATE ON public.huespedes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_all_huespedes" ON public.huespedes FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.acompanantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  huesped_id UUID NOT NULL REFERENCES public.huespedes(id) ON DELETE CASCADE,
  dni TEXT, nombre TEXT NOT NULL, edad INTEGER, observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_acompanantes_huesped ON public.acompanantes(huesped_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.acompanantes TO authenticated;
GRANT ALL ON public.acompanantes TO service_role;
ALTER TABLE public.acompanantes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all_acompanantes" ON public.acompanantes FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.reservas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  habitacion_id UUID REFERENCES public.habitaciones(id) ON DELETE SET NULL,
  huesped_id UUID REFERENCES public.huespedes(id) ON DELETE SET NULL,
  fecha DATE NOT NULL, hora TIME NOT NULL,
  estado public.reserva_estado NOT NULL DEFAULT 'pendiente',
  observaciones TEXT,
  usuario_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reservas_sede_fecha ON public.reservas(sede_id, fecha);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservas TO authenticated;
GRANT ALL ON public.reservas TO service_role;
ALTER TABLE public.reservas ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_reservas_updated BEFORE UPDATE ON public.reservas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_all_reservas" ON public.reservas FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.estadias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  habitacion_id UUID NOT NULL REFERENCES public.habitaciones(id) ON DELETE RESTRICT,
  huesped_id UUID NOT NULL REFERENCES public.huespedes(id) ON DELETE RESTRICT,
  plan_id UUID REFERENCES public.planes(id) ON DELETE SET NULL,
  check_in TIMESTAMPTZ NOT NULL DEFAULT now(),
  check_out_esperado TIMESTAMPTZ NOT NULL,
  check_out_real TIMESTAMPTZ,
  metodo_pago public.metodo_pago NOT NULL DEFAULT 'efectivo',
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  estado public.estadia_estado NOT NULL DEFAULT 'activa',
  observaciones TEXT,
  voucher_url TEXT, referencia_pago TEXT,
  usuario_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_estadias_sede ON public.estadias(sede_id);
CREATE INDEX idx_estadias_habitacion ON public.estadias(habitacion_id);
CREATE INDEX idx_estadias_estado ON public.estadias(estado);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.estadias TO authenticated;
GRANT ALL ON public.estadias TO service_role;
ALTER TABLE public.estadias ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_estadias_updated BEFORE UPDATE ON public.estadias FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_all_estadias" ON public.estadias FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.productos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  categoria public.producto_categoria NOT NULL DEFAULT 'extras',
  precio NUMERIC(10,2) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_productos_sede ON public.productos(sede_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.productos TO authenticated;
GRANT ALL ON public.productos TO service_role;
ALTER TABLE public.productos ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_productos_updated BEFORE UPDATE ON public.productos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_read_productos" ON public.productos FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "staff_update_productos" ON public.productos FOR UPDATE TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));
CREATE POLICY "admin_insert_productos" ON public.productos FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "admin_delete_productos" ON public.productos FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.inventario_movimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id UUID NOT NULL REFERENCES public.productos(id) ON DELETE CASCADE,
  tipo public.movimiento_tipo NOT NULL,
  cantidad INTEGER NOT NULL,
  usuario_id UUID REFERENCES auth.users(id),
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_inv_producto ON public.inventario_movimientos(producto_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventario_movimientos TO authenticated;
GRANT ALL ON public.inventario_movimientos TO service_role;
ALTER TABLE public.inventario_movimientos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all_inv" ON public.inventario_movimientos FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.ventas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  estadia_id UUID REFERENCES public.estadias(id) ON DELETE SET NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT now(),
  metodo_pago public.metodo_pago NOT NULL DEFAULT 'efectivo',
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  usuario_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ventas_sede_fecha ON public.ventas(sede_id, fecha);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ventas TO authenticated;
GRANT ALL ON public.ventas TO service_role;
ALTER TABLE public.ventas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all_ventas" ON public.ventas FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.detalle_ventas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id UUID NOT NULL REFERENCES public.ventas(id) ON DELETE CASCADE,
  producto_id UUID NOT NULL REFERENCES public.productos(id) ON DELETE RESTRICT,
  cantidad INTEGER NOT NULL,
  precio_unitario NUMERIC(10,2) NOT NULL,
  subtotal NUMERIC(10,2) NOT NULL
);
CREATE INDEX idx_detalle_venta ON public.detalle_ventas(venta_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.detalle_ventas TO authenticated;
GRANT ALL ON public.detalle_ventas TO service_role;
ALTER TABLE public.detalle_ventas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all_detventas" ON public.detalle_ventas FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.caja (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  usuario_id UUID REFERENCES auth.users(id),
  tipo public.caja_tipo NOT NULL,
  monto NUMERIC(10,2) NOT NULL DEFAULT 0,
  observaciones TEXT,
  fecha TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_caja_sede_fecha ON public.caja(sede_id, fecha);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.caja TO authenticated;
GRANT ALL ON public.caja TO service_role;
ALTER TABLE public.caja ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_all_caja" ON public.caja FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.limpiezas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habitacion_id UUID NOT NULL REFERENCES public.habitaciones(id) ON DELETE CASCADE,
  responsable_id UUID REFERENCES auth.users(id),
  estado public.limpieza_estado NOT NULL DEFAULT 'pendiente',
  hora_inicio TIMESTAMPTZ, hora_fin TIMESTAMPTZ, observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.limpiezas TO authenticated;
GRANT ALL ON public.limpiezas TO service_role;
ALTER TABLE public.limpiezas ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_limpiezas_updated BEFORE UPDATE ON public.limpiezas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_all_limpiezas" ON public.limpiezas FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.mantenimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  habitacion_id UUID NOT NULL REFERENCES public.habitaciones(id) ON DELETE CASCADE,
  descripcion TEXT NOT NULL,
  estado public.mantenimiento_estado NOT NULL DEFAULT 'pendiente',
  fecha_inicio TIMESTAMPTZ, fecha_fin TIMESTAMPTZ,
  responsable_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.mantenimientos TO authenticated;
GRANT ALL ON public.mantenimientos TO service_role;
ALTER TABLE public.mantenimientos ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_mant_updated BEFORE UPDATE ON public.mantenimientos FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_all_mantenimientos" ON public.mantenimientos FOR ALL TO authenticated USING (public.is_staff(auth.uid())) WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.auditoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID REFERENCES auth.users(id),
  accion TEXT NOT NULL, tabla TEXT NOT NULL, registro_id UUID, datos JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_fecha ON public.auditoria(created_at DESC);
GRANT SELECT, INSERT ON public.auditoria TO authenticated;
GRANT ALL ON public.auditoria TO service_role;
ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin_read_audit" ON public.auditoria FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "staff_insert_audit" ON public.auditoria FOR INSERT TO authenticated WITH CHECK (public.is_staff(auth.uid()));

CREATE TABLE public.configuraciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id UUID REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre_hostal TEXT NOT NULL DEFAULT 'Plaza Inn',
  logo_url TEXT, ruc TEXT, direccion TEXT, telefono TEXT,
  razon_social TEXT, whatsapp_admin TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.configuraciones TO authenticated;
GRANT ALL ON public.configuraciones TO service_role;
ALTER TABLE public.configuraciones ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_conf_updated BEFORE UPDATE ON public.configuraciones FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_read_conf" ON public.configuraciones FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_write_conf" ON public.configuraciones FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.tarifas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES public.planes(id) ON DELETE CASCADE,
  tipo public.habitacion_tipo NOT NULL,
  precio NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(plan_id, tipo)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tarifas TO authenticated;
GRANT ALL ON public.tarifas TO service_role;
ALTER TABLE public.tarifas ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER trg_tarifas_updated BEFORE UPDATE ON public.tarifas FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE POLICY "staff_read_tarifas" ON public.tarifas FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_write_tarifas" ON public.tarifas FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.habitaciones;
ALTER PUBLICATION supabase_realtime ADD TABLE public.estadias;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reservas;

CREATE POLICY "staff_read_vouchers" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'vouchers' AND public.is_staff(auth.uid()));
CREATE POLICY "staff_insert_vouchers" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'vouchers' AND public.is_staff(auth.uid()));
CREATE POLICY "admin_delete_vouchers" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'vouchers' AND public.is_admin(auth.uid()));
