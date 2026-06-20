
-- 1. Empresa table (multi-tenant: scoped by owner via RLS — admins of any sede see/edit empresa of their tenant; for now: single global row per project, write-restricted to admins)
CREATE TABLE IF NOT EXISTS public.empresa (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  razon_social text NOT NULL DEFAULT '',
  nombre_comercial text,
  ruc text,
  direccion text,
  telefono text,
  correo text,
  sitio_web text,
  logo_url text,
  moneda text NOT NULL DEFAULT 'PEN',
  zona_horaria text NOT NULL DEFAULT 'America/Lima',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.empresa TO authenticated;
GRANT ALL ON public.empresa TO service_role;

ALTER TABLE public.empresa ENABLE ROW LEVEL SECURITY;

CREATE POLICY "empresa_read_authenticated" ON public.empresa
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "empresa_insert_admin" ON public.empresa
  FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "empresa_update_admin" ON public.empresa
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "empresa_delete_super_admin" ON public.empresa
  FOR DELETE TO authenticated USING (public.is_super_admin(auth.uid()));

CREATE TRIGGER empresa_set_updated_at
  BEFORE UPDATE ON public.empresa
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Extender impresoras
ALTER TABLE public.impresoras
  ADD COLUMN IF NOT EXISTS es_principal boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS comando_corte text NOT NULL DEFAULT 'GS_V_A_0',
  ADD COLUMN IF NOT EXISTS soporta_gaveta boolean NOT NULL DEFAULT true;

-- garantizar UNA principal por sede
CREATE UNIQUE INDEX IF NOT EXISTS impresoras_una_principal_por_sede
  ON public.impresoras(sede_id) WHERE es_principal = true;
