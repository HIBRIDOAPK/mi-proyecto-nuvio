
-- Modificadores maestros
CREATE TABLE public.modificadores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  sede_id uuid REFERENCES public.sedes(id) ON DELETE CASCADE,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.modificadores TO authenticated;
GRANT ALL ON public.modificadores TO service_role;
ALTER TABLE public.modificadores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_read_modificadores" ON public.modificadores FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_all_modificadores" ON public.modificadores FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE TRIGGER trg_modificadores_updated BEFORE UPDATE ON public.modificadores FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Opciones del modificador
CREATE TABLE public.modificador_opciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  modificador_id uuid NOT NULL REFERENCES public.modificadores(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  precio numeric(10,2) NOT NULL DEFAULT 0,
  horas numeric(5,2),
  orden int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.modificador_opciones TO authenticated;
GRANT ALL ON public.modificador_opciones TO service_role;
ALTER TABLE public.modificador_opciones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_read_mod_opciones" ON public.modificador_opciones FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_all_mod_opciones" ON public.modificador_opciones FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Asignación habitación <-> modificador
CREATE TABLE public.habitacion_modificadores (
  habitacion_id uuid NOT NULL REFERENCES public.habitaciones(id) ON DELETE CASCADE,
  modificador_id uuid NOT NULL REFERENCES public.modificadores(id) ON DELETE CASCADE,
  PRIMARY KEY (habitacion_id, modificador_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habitacion_modificadores TO authenticated;
GRANT ALL ON public.habitacion_modificadores TO service_role;
ALTER TABLE public.habitacion_modificadores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff_read_hab_mod" ON public.habitacion_modificadores FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "admin_all_hab_mod" ON public.habitacion_modificadores FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Estadias: referencia a la opción elegida
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS modificador_opcion_id uuid REFERENCES public.modificador_opciones(id);
