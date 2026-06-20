// Helpers para persistir pagos divididos en la tabla `pagos` y descuentos.
// 100% retrocompatible: si una venta/estadía no tiene filas en `pagos`, se
// asume el flujo legacy (metodo_pago + total en la propia fila).
import { supabase } from "@/integrations/supabase/client";
import { getTurnoAbierto } from "@/lib/turnos";
import type { PagoLinea } from "@/components/payment-split-input";

export interface InsertPagosOpts {
  sedeId: string;
  pagos: PagoLinea[];
  estadiaId?: string | null;
  ventaId?: string | null;
}

export async function insertPagos(opts: InsertPagosOpts): Promise<void> {
  const validos = opts.pagos.filter(p => p.metodo && Number(p.monto) > 0);
  if (!validos.length) return;
  const turno = await getTurnoAbierto(opts.sedeId).catch(() => null);
  const { data: u } = await supabase.auth.getUser();
  const rows = validos.map(p => ({
    sede_id: opts.sedeId,
    turno_id: turno?.id ?? null,
    estadia_id: opts.estadiaId ?? null,
    venta_id: opts.ventaId ?? null,
    metodo_pago: p.metodo,
    monto: Number(p.monto),
    referencia: p.referencia ?? null,
    usuario_id: u.user?.id ?? null,
  }));
  const { error } = await supabase.from("pagos").insert(rows as never);
  if (error) throw error;
}

/** Marca como anulados todos los pagos asociados (estadía o venta). */
export async function anularPagosDe(opts: { estadiaId?: string; ventaId?: string }) {
  const q = supabase.from("pagos").update({ anulado: true });
  if (opts.estadiaId) await q.eq("estadia_id", opts.estadiaId);
  if (opts.ventaId) await q.eq("venta_id", opts.ventaId);
}
