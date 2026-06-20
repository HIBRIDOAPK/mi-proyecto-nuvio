
-- 1) Tabla pagos: soporta pago dividido (multi-método) por estadía o venta.
CREATE TABLE IF NOT EXISTS public.pagos (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  turno_id uuid REFERENCES public.caja_turnos(id) ON DELETE SET NULL,
  estadia_id uuid REFERENCES public.estadias(id) ON DELETE CASCADE,
  venta_id uuid REFERENCES public.ventas(id) ON DELETE CASCADE,
  metodo_pago text NOT NULL CHECK (metodo_pago IN ('efectivo','yape','plin','transferencia','tarjeta','otro')),
  monto numeric(10,2) NOT NULL CHECK (monto >= 0),
  referencia text,
  anulado boolean NOT NULL DEFAULT false,
  usuario_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ( (estadia_id IS NOT NULL) OR (venta_id IS NOT NULL) )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pagos TO authenticated;
GRANT ALL ON public.pagos TO service_role;
ALTER TABLE public.pagos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff puede ver pagos de su sede" ON public.pagos FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.user_has_sede(auth.uid(), sede_id));
CREATE POLICY "Staff puede registrar pagos en su sede" ON public.pagos FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.user_has_sede(auth.uid(), sede_id));
CREATE POLICY "Staff puede actualizar pagos de su sede" ON public.pagos FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.user_has_sede(auth.uid(), sede_id));
CREATE INDEX IF NOT EXISTS pagos_estadia_idx ON public.pagos(estadia_id);
CREATE INDEX IF NOT EXISTS pagos_venta_idx ON public.pagos(venta_id);
CREATE INDEX IF NOT EXISTS pagos_turno_idx ON public.pagos(turno_id);

-- 2) Columnas nuevas para descuento (transparente para auditoría)
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS descuento numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.ventas    ADD COLUMN IF NOT EXISTS descuento numeric(10,2) NOT NULL DEFAULT 0;

-- 3) Soporte para activo en opciones de modificadores (soft delete cuando hay
--    referencias históricas en estadías/reservas).
ALTER TABLE public.modificador_opciones
  ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

-- 4) Corregir FKs que impedían reemplazar opciones: ON DELETE SET NULL
--    Esto preserva el historial (la estadía conserva su referencia mientras la opción exista,
--    y si se borra, queda como NULL en lugar de bloquear la operación).
ALTER TABLE public.estadias DROP CONSTRAINT IF EXISTS estadias_modificador_opcion_id_fkey;
ALTER TABLE public.estadias
  ADD CONSTRAINT estadias_modificador_opcion_id_fkey
  FOREIGN KEY (modificador_opcion_id) REFERENCES public.modificador_opciones(id) ON DELETE SET NULL;

ALTER TABLE public.reservas DROP CONSTRAINT IF EXISTS reservas_modificador_opcion_id_fkey;
ALTER TABLE public.reservas
  ADD CONSTRAINT reservas_modificador_opcion_id_fkey
  FOREIGN KEY (modificador_opcion_id) REFERENCES public.modificador_opciones(id) ON DELETE SET NULL;
