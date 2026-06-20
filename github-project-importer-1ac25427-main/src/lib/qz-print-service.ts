// Centralized QZ Tray print service.
// - Lazy-loads qz-tray only when needed (caja / impresión modules).
// - Never blocks UI on connection failure.
// - Falls back to window.print() with the supplied HTML when QZ is unavailable.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QZType = any;

let qzPromise: Promise<QZType | null> | null = null;
let connectPromise: Promise<boolean> | null = null;
let connected = false;
let lastError: string | null = null;

async function loadQz(): Promise<QZType | null> {
  if (qzPromise) return qzPromise;
  qzPromise = (async () => {
    try {
      const mod: unknown = await import("qz-tray");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const qz: QZType = (mod as any)?.default ?? mod;
      if (typeof window !== "undefined") {
        (window as unknown as { qz: QZType }).qz = qz;
      }
      return qz;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      return null;
    }
  })();
  return qzPromise;
}

async function connect(): Promise<boolean> {
  if (connected) return true;
  if (connectPromise) return connectPromise;
  connectPromise = (async () => {
    const qz = await loadQz();
    if (!qz) return false;
    try {
      if (!qz.websocket.isActive()) {
        await qz.websocket.connect({ retries: 1, delay: 1 });
      }
      connected = true;
      lastError = null;
      return true;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      connected = false;
      return false;
    } finally {
      setTimeout(() => { connectPromise = null; }, 0);
    }
  })();
  return connectPromise;
}

async function disconnect(): Promise<void> {
  const qz = await loadQz();
  if (!qz) return;
  try { if (qz.websocket.isActive()) await qz.websocket.disconnect(); } catch { /* ignore */ }
  connected = false;
}

async function listPrinters(): Promise<string[]> {
  const ok = await connect();
  if (!ok) return [];
  const qz = await loadQz();
  if (!qz) return [];
  try {
    const list = await qz.printers.find();
    return Array.isArray(list) ? (list as string[]) : [String(list)];
  } catch (e) {
    lastError = e instanceof Error ? e.message : String(e);
    return [];
  }
}

// ─────────── ESC/POS helpers ───────────
const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function hex(bytes: number[] | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = ""; for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, "0");
  return s;
}

export type CutCommand = "GS_V_A_0" | "ESC_i";

function cutBytes(cmd: CutCommand): number[] {
  // GS V A 0  = corte total con avance (recomendado Epson/XPrinter/Rongta)
  // ESC i     = corte total (compatibilidad antiguos)
  return cmd === "ESC_i" ? [ESC, 0x69] : [GS, 0x56, 0x41, 0x00];
}

// Pulso ESC/POS para abrir gaveta: ESC p 0 25 250
const DRAWER_PULSE: number[] = [ESC, 0x70, 0x00, 0x19, 0xfa];

function encText(s: string): number[] {
  // ESC/POS español/latin-1 (CP858/PC850 aproximado): pasamos como UTF-8 con sustitución básica de tildes.
  const norm = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  return Array.from(new TextEncoder().encode(norm));
}

function feed(n: number): number[] { return new Array(n).fill(LF); }

async function printRawHex(printerName: string, bytesHex: string): Promise<boolean> {
  const ok = await connect(); if (!ok) return false;
  const qz = await loadQz(); if (!qz) return false;
  try {
    const config = qz.configs.create(printerName);
    await qz.print(config, [{ type: "raw", format: "hex", data: bytesHex }]);
    return true;
  } catch (e) {
    lastError = e instanceof Error ? e.message : String(e);
    return false;
  }
}

/** Abre la gaveta conectada a la impresora vía pulso ESC/POS. */
async function openCashDrawer(printerName: string): Promise<boolean> {
  return printRawHex(printerName, hex(DRAWER_PULSE));
}

/** Envia ESC/POS RAW + corte automático al final. Silencioso (sin diálogo). */
async function printEscPos(
  printerName: string,
  bytes: number[],
  opts?: { cut?: CutCommand | false },
): Promise<boolean> {
  const all = [...bytes, ...feed(3)];
  if (opts?.cut !== false) all.push(...cutBytes(opts?.cut ?? "GS_V_A_0"));
  return printRawHex(printerName, hex(all));
}

// ─────────── Plantillas de tickets ───────────

export interface EmpresaTicketInfo {
  razon_social?: string | null;
  nombre_comercial?: string | null;
  ruc?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  logo_url?: string | null;
  moneda?: string | null;
}

function centerLine(s: string, width = 42): string {
  const pad = Math.max(0, Math.floor((width - s.length) / 2));
  return " ".repeat(pad) + s;
}
function lineRow(left: string, right: string, width = 42): string {
  const space = Math.max(1, width - left.length - right.length);
  return left + " ".repeat(space) + right;
}

export interface VentaTicketData {
  numero?: string;
  fecha: Date;
  cliente?: { nombre?: string | null; dni?: string | null };
  metodoPago: string;
  total: number;
  items?: { nombre: string; cantidad: number; precio: number }[];
  titulo?: string;
  observaciones?: string | null;
}

function buildVentaEscPos(empresa: EmpresaTicketInfo | null, v: VentaTicketData): number[] {
  const moneda = empresa?.moneda ?? "PEN";
  const sym = moneda === "PEN" ? "S/" : moneda;
  const out: number[] = [];
  // init
  out.push(ESC, 0x40);
  // center + double
  out.push(ESC, 0x61, 0x01);
  out.push(GS, 0x21, 0x11);
  out.push(...encText((empresa?.nombre_comercial || empresa?.razon_social || "MI EMPRESA").toUpperCase()), LF);
  out.push(GS, 0x21, 0x00);
  if (empresa?.razon_social && empresa?.nombre_comercial && empresa.razon_social !== empresa.nombre_comercial)
    out.push(...encText(empresa.razon_social), LF);
  if (empresa?.ruc) out.push(...encText(`RUC: ${empresa.ruc}`), LF);
  if (empresa?.direccion) out.push(...encText(empresa.direccion), LF);
  if (empresa?.telefono) out.push(...encText(`Tel: ${empresa.telefono}`), LF);
  out.push(ESC, 0x61, 0x00); // left
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x61, 0x01);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(v.titulo ?? "COMPROBANTE DE VENTA"), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(v.fecha.toLocaleString("es-PE")), LF);
  if (v.numero) out.push(...encText(`N° ${v.numero}`), LF);
  out.push(ESC, 0x61, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  if (v.cliente?.nombre) out.push(...encText(`Cliente: ${v.cliente.nombre}`), LF);
  if (v.cliente?.dni) out.push(...encText(`DNI: ${v.cliente.dni}`), LF);
  out.push(...encText("-".repeat(42)), LF);
  if (v.items?.length) {
    for (const it of v.items) {
      out.push(...encText(it.nombre.slice(0, 42)), LF);
      out.push(...encText(lineRow(`  ${it.cantidad} x ${sym} ${it.precio.toFixed(2)}`,
        `${sym} ${(it.cantidad * it.precio).toFixed(2)}`)), LF);
    }
    out.push(...encText("-".repeat(42)), LF);
  }
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(lineRow("TOTAL", `${sym} ${v.total.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(`Pago: ${v.metodoPago.toUpperCase()}`), LF);
  if (v.observaciones) {
    out.push(...encText("-".repeat(42)), LF);
    out.push(...encText(`Obs: ${v.observaciones}`), LF);
  }
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x61, 0x01);
  out.push(...encText("¡Gracias por su preferencia!"), LF);
  return out;
}

function buildTestEscPos(empresa: EmpresaTicketInfo | null, printerName: string): number[] {
  const out: number[] = [];
  out.push(ESC, 0x40);
  out.push(ESC, 0x61, 0x01);
  out.push(GS, 0x21, 0x11);
  out.push(...encText((empresa?.razon_social || "NUVIO VELTAF").toUpperCase()), LF);
  out.push(GS, 0x21, 0x00);
  if (empresa?.ruc) out.push(...encText(`RUC: ${empresa.ruc}`), LF);
  if (empresa?.direccion) out.push(...encText(empresa.direccion), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText("TICKET DE PRUEBA"), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(new Date().toLocaleString("es-PE")), LF);
  out.push(...encText(`Impresora: ${printerName}`), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(...encText("Conexion QZ Tray OK"), LF);
  out.push(...encText("Corte automatico activo"), LF);
  return out;
}

// ─────────── Plantillas adicionales: Check-in & Cierre ───────────
export interface CheckInTicketEsc {
  fecha: Date;
  huesped: { nombre: string; dni: string; direccion?: string | null };
  habitacion: string;
  plan: string;
  checkIn: Date;
  checkOut: Date;
  total: number;
  metodoPago: string;
  observaciones?: string | null;
  acompanantes?: { nombre: string; dni?: string | null }[];
  titulo?: string;
  sedeNombre?: string | null;
  referencia?: string | null;
}

function buildCheckInEscPos(empresa: EmpresaTicketInfo | null, t: CheckInTicketEsc): number[] {
  const sym = (empresa?.moneda ?? "PEN") === "PEN" ? "S/" : (empresa?.moneda ?? "PEN");
  const out: number[] = [];
  out.push(ESC, 0x40);
  out.push(ESC, 0x61, 0x01);
  out.push(GS, 0x21, 0x11);
  out.push(...encText((empresa?.nombre_comercial || empresa?.razon_social || "MI EMPRESA").toUpperCase()), LF);
  out.push(GS, 0x21, 0x00);
  if (empresa?.razon_social && empresa?.nombre_comercial && empresa.razon_social !== empresa.nombre_comercial)
    out.push(...encText(empresa.razon_social), LF);
  if (empresa?.ruc) out.push(...encText(`RUC: ${empresa.ruc}`), LF);
  if (empresa?.direccion) out.push(...encText(empresa.direccion), LF);
  if (t.sedeNombre) out.push(...encText(t.sedeNombre), LF);
  out.push(ESC, 0x61, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x61, 0x01);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(t.titulo ?? "COMPROBANTE DE INGRESO"), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(t.fecha.toLocaleString("es-PE")), LF);
  out.push(ESC, 0x61, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01); out.push(...encText("HUESPED"), LF); out.push(ESC, 0x45, 0x00);
  out.push(...encText(t.huesped.nombre), LF);
  out.push(...encText(`DNI: ${t.huesped.dni}`), LF);
  if (t.huesped.direccion) out.push(...encText(`Dir: ${t.huesped.direccion}`), LF);
  if (t.acompanantes?.length) {
    out.push(...encText("-".repeat(42)), LF);
    out.push(...encText("ACOMPANANTES"), LF);
    t.acompanantes.forEach((a, i) =>
      out.push(...encText(`${i + 1}. ${a.nombre}${a.dni ? ` - DNI ${a.dni}` : ""}`), LF));
  }
  out.push(...encText("-".repeat(42)), LF);
  out.push(...encText(lineRow("Habitacion:", t.habitacion)), LF);
  out.push(...encText(lineRow("Plan:", t.plan)), LF);
  out.push(...encText(lineRow("Ingreso:", t.checkIn.toLocaleString("es-PE"))), LF);
  out.push(...encText(lineRow("Salida:", t.checkOut.toLocaleString("es-PE"))), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(lineRow("TOTAL", `${sym} ${t.total.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(lineRow("Pago:", t.metodoPago.toUpperCase())), LF);
  if (t.referencia) out.push(...encText(lineRow("Ref:", t.referencia)), LF);
  if (t.observaciones) {
    out.push(...encText("-".repeat(42)), LF);
    out.push(...encText(`Obs: ${t.observaciones}`), LF);
  }
  out.push(...encText("-".repeat(42)), LF);
  out.push(LF, LF);
  out.push(ESC, 0x61, 0x01);
  out.push(...encText("............................................"), LF);
  out.push(...encText("Firma del Huesped"), LF);
  out.push(LF);
  out.push(...encText("Bienvenido!"), LF);
  return out;
}

export interface CierreCajaTicketData {
  empresaSede?: string | null;
  fechaApertura: Date;
  fechaCierre: Date;
  recepcionista: string;
  montoInicial: number;
  desglose: { efectivo: number; yape: number; plin: number; tarjeta: number; transferencia: number; otros: number };
  totalIngresos: number;
  totalEgresos: number;
  gastos: { categoria: string; descripcion?: string | null; monto: number }[];
  anulaciones?: { numero?: string | null; motivo?: string | null; monto: number }[];
  anulacionesTotal?: number;
  montoEsperado: number;
  montoReal: number;
  diferencia: number;
  observaciones?: string | null;
}

function buildCierreEscPos(empresa: EmpresaTicketInfo | null, d: CierreCajaTicketData): number[] {
  const sym = (empresa?.moneda ?? "PEN") === "PEN" ? "S/" : (empresa?.moneda ?? "PEN");
  const out: number[] = [];
  out.push(ESC, 0x40);
  out.push(ESC, 0x61, 0x01);
  out.push(GS, 0x21, 0x11);
  out.push(...encText((empresa?.nombre_comercial || empresa?.razon_social || "MI EMPRESA").toUpperCase()), LF);
  out.push(GS, 0x21, 0x00);
  if (empresa?.ruc) out.push(...encText(`RUC: ${empresa.ruc}`), LF);
  if (empresa?.direccion) out.push(...encText(empresa.direccion), LF);
  if (d.empresaSede) out.push(...encText(d.empresaSede), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText("REPORTE DE CIERRE DE CAJA"), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText(d.fechaCierre.toLocaleString("es-PE")), LF);
  out.push(ESC, 0x61, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  out.push(...encText(lineRow("Recepcionista:", d.recepcionista.slice(0, 26))), LF);
  out.push(...encText(lineRow("Apertura:", d.fechaApertura.toLocaleString("es-PE").slice(0, 26))), LF);
  out.push(...encText(lineRow("Cierre:", d.fechaCierre.toLocaleString("es-PE").slice(0, 26))), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(...encText(lineRow("Monto apertura", `${sym} ${d.montoInicial.toFixed(2)}`)), LF);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01); out.push(...encText("INGRESOS POR METODO"), LF); out.push(ESC, 0x45, 0x00);
  out.push(...encText(lineRow("  Efectivo", `${sym} ${d.desglose.efectivo.toFixed(2)}`)), LF);
  out.push(...encText(lineRow("  Yape", `${sym} ${d.desglose.yape.toFixed(2)}`)), LF);
  out.push(...encText(lineRow("  Plin", `${sym} ${d.desglose.plin.toFixed(2)}`)), LF);
  out.push(...encText(lineRow("  Tarjeta", `${sym} ${d.desglose.tarjeta.toFixed(2)}`)), LF);
  out.push(...encText(lineRow("  Transferencia", `${sym} ${d.desglose.transferencia.toFixed(2)}`)), LF);
  if (d.desglose.otros > 0)
    out.push(...encText(lineRow("  Otros", `${sym} ${d.desglose.otros.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(lineRow("Total ingresos", `${sym} ${d.totalIngresos.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  out.push(ESC, 0x45, 0x01); out.push(...encText("EGRESOS / GASTOS"), LF); out.push(ESC, 0x45, 0x00);
  if (d.gastos.length) {
    for (const g of d.gastos) {
      out.push(...encText(lineRow((g.categoria || "—").slice(0, 18), `${sym} ${Number(g.monto).toFixed(2)}`)), LF);
      if (g.descripcion) out.push(...encText(`  ${g.descripcion.slice(0, 40)}`), LF);
    }
  } else {
    out.push(...encText("  (sin gastos)"), LF);
  }
  out.push(ESC, 0x45, 0x01);
  out.push(...encText(lineRow("Total egresos", `${sym} ${d.totalEgresos.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x00);
  out.push(...encText("-".repeat(42)), LF);
  // Anulaciones del turno
  if ((d.anulaciones && d.anulaciones.length) || (d.anulacionesTotal && d.anulacionesTotal > 0)) {
    out.push(ESC, 0x45, 0x01); out.push(...encText("ANULACIONES DEL TURNO"), LF); out.push(ESC, 0x45, 0x00);
    if (d.anulaciones?.length) {
      for (const a of d.anulaciones) {
        const label = (a.numero ?? "—").toString().slice(0, 18);
        out.push(...encText(lineRow(label, `${sym} ${Number(a.monto).toFixed(2)}`)), LF);
        if (a.motivo) out.push(...encText(`  ${a.motivo.slice(0, 40)}`), LF);
      }
    }
    const totAnul = d.anulacionesTotal ?? (d.anulaciones ?? []).reduce((s, a) => s + Number(a.monto || 0), 0);
    out.push(ESC, 0x45, 0x01);
    out.push(...encText(lineRow(`Total anuladas (${d.anulaciones?.length ?? 0})`, `${sym} ${totAnul.toFixed(2)}`)), LF);
    out.push(ESC, 0x45, 0x00);
    out.push(...encText("  (no incluidas en caja esperada)"), LF);
    out.push(...encText("-".repeat(42)), LF);
  }
  out.push(...encText(lineRow("Caja esperada", `${sym} ${d.montoEsperado.toFixed(2)}`)), LF);
  out.push(...encText(lineRow("Caja real", `${sym} ${d.montoReal.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x01);
  const dif = d.diferencia;
  const lbl = dif < -0.005 ? "FALTANTE" : dif > 0.005 ? "SOBRANTE" : "CUADRADO";
  out.push(...encText(lineRow(lbl, `${sym} ${dif.toFixed(2)}`)), LF);
  out.push(ESC, 0x45, 0x00);
  if (d.observaciones) {
    out.push(...encText("-".repeat(42)), LF);
    out.push(...encText(`Obs: ${d.observaciones.slice(0, 200)}`), LF);
  }
  out.push(...encText("-".repeat(42)), LF);
  out.push(LF, LF);
  out.push(ESC, 0x61, 0x01);
  out.push(...encText("________________________"), LF);
  out.push(...encText("Firma recepcionista"), LF);
  return out;
}

/** Imprime una venta vía QZ. Si QZ no responde → fallback HTML window.print(). */
async function printVenta(
  printerName: string | null | undefined,
  empresa: EmpresaTicketInfo | null,
  venta: VentaTicketData,
  opts?: { cut?: CutCommand },
): Promise<{ ok: boolean; metodo: "qztray" | "fallback" }> {
  if (printerName) {
    const okConn = await connect();
    if (okConn) {
      const ok = await printEscPos(printerName, buildVentaEscPos(empresa, venta), { cut: opts?.cut ?? "GS_V_A_0" });
      if (ok) return { ok: true, metodo: "qztray" };
    }
  }
  await printHtmlIframe(renderVentaHtml(empresa, venta));
  return { ok: true, metodo: "fallback" };
}

async function printCheckIn(
  printerName: string | null | undefined,
  empresa: EmpresaTicketInfo | null,
  t: CheckInTicketEsc,
  opts?: { cut?: CutCommand },
): Promise<{ ok: boolean; metodo: "qztray" | "fallback" }> {
  if (printerName) {
    const okConn = await connect();
    if (okConn) {
      const ok = await printEscPos(printerName, buildCheckInEscPos(empresa, t), { cut: opts?.cut ?? "GS_V_A_0" });
      if (ok) return { ok: true, metodo: "qztray" };
    }
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ticket</title>
<style>@page{size:80mm auto;margin:3mm}body{font-family:monospace;font-size:12px;width:72mm;margin:0}h1{font-size:14px;text-align:center;margin:4px 0}.c{text-align:center}hr{border:0;border-top:1px dashed #000}</style></head><body>
<h1>${(empresa?.nombre_comercial || empresa?.razon_social || "MI EMPRESA").toUpperCase()}</h1>
${empresa?.ruc ? `<div class="c">RUC: ${empresa.ruc}</div>` : ""}
${empresa?.direccion ? `<div class="c">${empresa.direccion}</div>` : ""}
<hr><div class="c"><b>${t.titulo ?? "COMPROBANTE DE INGRESO"}</b></div>
<div class="c">${t.fecha.toLocaleString("es-PE")}</div><hr>
<div><b>${t.huesped.nombre}</b></div><div>DNI: ${t.huesped.dni}</div><hr>
<div>Habitación: <b>${t.habitacion}</b></div><div>Plan: ${t.plan}</div>
<div>Ingreso: ${t.checkIn.toLocaleString("es-PE")}</div>
<div>Salida: ${t.checkOut.toLocaleString("es-PE")}</div><hr>
<div style="display:flex;justify-content:space-between;font-weight:bold"><span>TOTAL</span><span>S/ ${t.total.toFixed(2)}</span></div>
<div>Pago: ${t.metodoPago.toUpperCase()}</div>
<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300);}</script>
</body></html>`;
  await printHtmlIframe(html);
  return { ok: true, metodo: "fallback" };
}

async function printCierre(
  printerName: string | null | undefined,
  empresa: EmpresaTicketInfo | null,
  d: CierreCajaTicketData,
  opts?: { cut?: CutCommand },
): Promise<{ ok: boolean; metodo: "qztray" | "fallback" }> {
  if (printerName) {
    const okConn = await connect();
    if (okConn) {
      const ok = await printEscPos(printerName, buildCierreEscPos(empresa, d), { cut: opts?.cut ?? "GS_V_A_0" });
      if (ok) return { ok: true, metodo: "qztray" };
    }
  }
  return { ok: false, metodo: "fallback" };
}

async function printTest(
  printerName: string,
  empresa: EmpresaTicketInfo | null,
  opts?: { cut?: CutCommand },
): Promise<{ ok: boolean; metodo: "qztray" | "fallback"; error?: string }> {
  const okConn = await connect();
  if (okConn) {
    const ok = await printEscPos(printerName, buildTestEscPos(empresa, printerName), { cut: opts?.cut ?? "GS_V_A_0" });
    if (ok) return { ok, metodo: "qztray" };
    return { ok: false, metodo: "qztray", error: lastError ?? "QZ falló" };
  }
  return { ok: false, metodo: "fallback", error: lastError ?? "QZ Tray no disponible" };
}

function renderVentaHtml(empresa: EmpresaTicketInfo | null, v: VentaTicketData): string {
  const moneda = empresa?.moneda ?? "PEN";
  const sym = moneda === "PEN" ? "S/" : moneda;
  const itemsHtml = (v.items ?? []).map((it) =>
    `<div>${it.nombre}</div>
     <div style="display:flex;justify-content:space-between"><span>  ${it.cantidad} x ${sym} ${it.precio.toFixed(2)}</span><span>${sym} ${(it.cantidad * it.precio).toFixed(2)}</span></div>`,
  ).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Ticket</title>
<style>@page{size:80mm auto;margin:3mm}body{font-family:monospace;font-size:12px;width:72mm;margin:0}
h1{font-size:14px;text-align:center;margin:4px 0}.c{text-align:center}hr{border:0;border-top:1px dashed #000}</style>
</head><body>
${empresa?.logo_url ? `<div class="c"><img src="${empresa.logo_url}" style="max-width:60mm;max-height:20mm" /></div>` : ""}
<h1>${empresa?.nombre_comercial || empresa?.razon_social || "MI EMPRESA"}</h1>
${empresa?.ruc ? `<div class="c">RUC: ${empresa.ruc}</div>` : ""}
${empresa?.direccion ? `<div class="c">${empresa.direccion}</div>` : ""}
<hr><div class="c"><b>${v.titulo ?? "COMPROBANTE DE VENTA"}</b></div>
<div class="c">${v.fecha.toLocaleString("es-PE")}</div>
${v.numero ? `<div class="c">N° ${v.numero}</div>` : ""}<hr>
${v.cliente?.nombre ? `<div>Cliente: ${v.cliente.nombre}</div>` : ""}
${v.cliente?.dni ? `<div>DNI: ${v.cliente.dni}</div>` : ""}<hr>
${itemsHtml}${v.items?.length ? "<hr>" : ""}
<div style="display:flex;justify-content:space-between;font-weight:bold"><span>TOTAL</span><span>${sym} ${v.total.toFixed(2)}</span></div>
<div>Pago: ${v.metodoPago.toUpperCase()}</div>
${v.observaciones ? `<hr><div>Obs: ${v.observaciones}</div>` : ""}
<hr><div class="c">¡Gracias por su preferencia!</div>
<script>window.onload=()=>{window.print();setTimeout(()=>window.close(),300);}</script>
</body></html>`;
}

async function printHtmlIframe(html: string): Promise<void> {
  try {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument!;
    doc.open(); doc.write(html); doc.close();
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 1500);
  } catch {
    window.print();
  }
}

async function printHtml(html: string, opts?: { printerName?: string }): Promise<boolean> {
  if (opts?.printerName) {
    const ok = await connect();
    if (ok) {
      const qz = await loadQz();
      if (qz) {
        try {
          const config = qz.configs.create(opts.printerName);
          await qz.print(config, [{ type: "pixel", format: "html", flavor: "plain", data: html }]);
          return true;
        } catch (e) {
          lastError = e instanceof Error ? e.message : String(e);
        }
      }
    }
  }
  await printHtmlIframe(html);
  return true;
}

export const PrintService = {
  init: connect,
  isReady: () => connected,
  lastError: () => lastError,
  listPrinters,
  printRaw: printRawHex,
  printHtml,
  printEscPos,
  printVenta,
  printCheckIn,
  printCierre,
  printTest,
  openCashDrawer,
  disconnect,
};

export type { QZType };
