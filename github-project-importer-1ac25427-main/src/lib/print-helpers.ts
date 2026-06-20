// Helpers de alto nivel que centralizan: resolver impresora principal de la sede,
// imprimir vía QZ Tray (con corte automático), y abrir la gaveta cuando el método
// de pago es EFECTIVO. Pensados para usarse desde cualquier flujo (check-in,
// ventas, cierre de caja) sin duplicar lógica.
import { supabase } from "@/integrations/supabase/client";
import {
  PrintService,
  type CutCommand,
  type CheckInTicketEsc,
  type CierreCajaTicketData,
  type EmpresaTicketInfo,
  type VentaTicketData,
} from "./qz-print-service";

export interface ImpresoraPrincipal {
  nombre: string;
  comando_corte: CutCommand;
  soporta_gaveta: boolean;
}

export async function getPrincipalImpresora(sedeId: string): Promise<ImpresoraPrincipal | null> {
  const { data } = await supabase
    .from("impresoras" as never)
    .select("nombre,comando_corte,soporta_gaveta")
    .eq("sede_id", sedeId)
    .eq("es_principal", true)
    .maybeSingle();
  if (!data) return null;
  const row = data as { nombre: string; comando_corte: string | null; soporta_gaveta: boolean | null };
  return {
    nombre: row.nombre,
    comando_corte: (row.comando_corte as CutCommand) ?? "GS_V_A_0",
    soporta_gaveta: !!row.soporta_gaveta,
  };
}

export function esEfectivo(metodo: string): boolean {
  return (metodo ?? "").toLowerCase() === "efectivo";
}

/** Abre la gaveta principal de la sede si la impresora la soporta. No bloquea. */
export async function abrirGavetaSede(sedeId: string): Promise<boolean> {
  try {
    const imp = await getPrincipalImpresora(sedeId);
    if (!imp || !imp.soporta_gaveta) return false;
    return await PrintService.openCashDrawer(imp.nombre);
  } catch {
    return false;
  }
}

export async function imprimirCheckIn(
  sedeId: string,
  empresa: EmpresaTicketInfo | null,
  ticket: CheckInTicketEsc,
): Promise<{ ok: boolean; metodo: "qztray" | "fallback"; impresora: string | null }> {
  const imp = await getPrincipalImpresora(sedeId);
  // Si pago en efectivo → abrir gaveta ANTES de imprimir
  if (esEfectivo(ticket.metodoPago) && imp?.soporta_gaveta) {
    try { await PrintService.openCashDrawer(imp.nombre); } catch { /* ignore */ }
  }
  const res = await PrintService.printCheckIn(imp?.nombre ?? null, empresa, ticket, { cut: imp?.comando_corte });
  return { ...res, impresora: imp?.nombre ?? null };
}

export async function imprimirVenta(
  sedeId: string,
  empresa: EmpresaTicketInfo | null,
  venta: VentaTicketData,
): Promise<{ ok: boolean; metodo: "qztray" | "fallback"; impresora: string | null }> {
  const imp = await getPrincipalImpresora(sedeId);
  if (esEfectivo(venta.metodoPago) && imp?.soporta_gaveta) {
    try { await PrintService.openCashDrawer(imp.nombre); } catch { /* ignore */ }
  }
  const res = await PrintService.printVenta(imp?.nombre ?? null, empresa, venta, { cut: imp?.comando_corte });
  return { ...res, impresora: imp?.nombre ?? null };
}

export async function imprimirCierreCaja(
  sedeId: string,
  empresa: EmpresaTicketInfo | null,
  data: CierreCajaTicketData,
): Promise<{ ok: boolean; metodo: "qztray" | "fallback"; impresora: string | null }> {
  const imp = await getPrincipalImpresora(sedeId);
  const res = await PrintService.printCierre(imp?.nombre ?? null, empresa, data, { cut: imp?.comando_corte });
  return { ...res, impresora: imp?.nombre ?? null };
}
