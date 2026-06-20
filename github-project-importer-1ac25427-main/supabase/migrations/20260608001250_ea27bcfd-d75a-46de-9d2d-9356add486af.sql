
-- Anulación de ventas
ALTER TABLE public.ventas
  ADD COLUMN IF NOT EXISTS motivo_anulacion text,
  ADD COLUMN IF NOT EXISTS anulado_por uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS anulado_en timestamptz;

-- Diagnóstico de impresoras
ALTER TABLE public.impresoras
  ADD COLUMN IF NOT EXISTS ultima_prueba timestamptz,
  ADD COLUMN IF NOT EXISTS ultimo_estado text,
  ADD COLUMN IF NOT EXISTS ultimo_error text;

-- Relajar policy de auditoría: permitir cualquier acción del propio staff
DROP POLICY IF EXISTS "staff_insert_audit" ON public.auditoria;
CREATE POLICY "staff_insert_audit" ON public.auditoria
  FOR INSERT TO authenticated
  WITH CHECK (
    is_staff(auth.uid())
    AND usuario_id = auth.uid()
    AND length(accion) BETWEEN 1 AND 64
  );
