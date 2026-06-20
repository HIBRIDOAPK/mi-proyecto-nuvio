
-- Estados de turno
DO $$ BEGIN
  CREATE TYPE public.caja_turno_estado AS ENUM ('abierto','cerrado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- caja_turnos
CREATE TABLE IF NOT EXISTS public.caja_turnos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES auth.users(id),
  usuario_nombre text,
  fecha_apertura timestamptz NOT NULL DEFAULT now(),
  monto_inicial numeric(10,2) NOT NULL DEFAULT 0,
  fecha_cierre timestamptz,
  monto_esperado numeric(10,2),
  monto_real numeric(10,2),
  diferencia numeric(10,2),
  total_hospedajes numeric(10,2) NOT NULL DEFAULT 0,
  total_ventas numeric(10,2) NOT NULL DEFAULT 0,
  total_gastos numeric(10,2) NOT NULL DEFAULT 0,
  observaciones text,
  estado public.caja_turno_estado NOT NULL DEFAULT 'abierto',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_caja_turnos_sede_estado ON public.caja_turnos(sede_id, estado);
CREATE INDEX IF NOT EXISTS idx_caja_turnos_sede_fecha ON public.caja_turnos(sede_id, fecha_apertura DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.caja_turnos TO authenticated;
GRANT ALL ON public.caja_turnos TO service_role;

ALTER TABLE public.caja_turnos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_select_turnos" ON public.caja_turnos FOR SELECT TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));
CREATE POLICY "staff_insert_turnos" ON public.caja_turnos FOR INSERT TO authenticated
  WITH CHECK (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id) AND usuario_id = auth.uid());
CREATE POLICY "staff_update_turnos" ON public.caja_turnos FOR UPDATE TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id))
  WITH CHECK (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

CREATE TRIGGER trg_caja_turnos_updated
BEFORE UPDATE ON public.caja_turnos
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- caja_gastos
CREATE TABLE IF NOT EXISTS public.caja_gastos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  turno_id uuid NOT NULL REFERENCES public.caja_turnos(id) ON DELETE CASCADE,
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  categoria text NOT NULL,
  descripcion text,
  monto numeric(10,2) NOT NULL CHECK (monto >= 0),
  comprobante_url text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_caja_gastos_turno ON public.caja_gastos(turno_id);
CREATE INDEX IF NOT EXISTS idx_caja_gastos_sede_fecha ON public.caja_gastos(sede_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.caja_gastos TO authenticated;
GRANT ALL ON public.caja_gastos TO service_role;

ALTER TABLE public.caja_gastos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_all_gastos" ON public.caja_gastos FOR ALL TO authenticated
  USING (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id))
  WITH CHECK (is_staff(auth.uid()) AND user_has_sede(auth.uid(), sede_id));

-- Configuraciones extra
ALTER TABLE public.configuraciones
  ADD COLUMN IF NOT EXISTS whatsapp_destinatarios jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS impresora_default_id uuid REFERENCES public.impresoras(id) ON DELETE SET NULL;
