
CREATE TYPE public.printer_interface AS ENUM ('ethernet', 'bluetooth', 'usb');
CREATE TYPE public.printer_paper_width AS ENUM ('80', '58');

CREATE TABLE public.impresoras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  interfaz public.printer_interface NOT NULL DEFAULT 'ethernet',
  ip text,
  puerto integer NOT NULL DEFAULT 9100,
  ancho_papel public.printer_paper_width NOT NULL DEFAULT '80',
  imprimir_recibos boolean NOT NULL DEFAULT true,
  imprimir_pedidos boolean NOT NULL DEFAULT false,
  auto_imprimir boolean NOT NULL DEFAULT true,
  agrupar_articulos boolean NOT NULL DEFAULT true,
  activa boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.impresoras TO authenticated;
GRANT ALL ON public.impresoras TO service_role;

ALTER TABLE public.impresoras ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff_read_printers" ON public.impresoras
  FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE POLICY "admin_write_printers" ON public.impresoras
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TRIGGER trg_impresoras_updated BEFORE UPDATE ON public.impresoras
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
