// Thermal printer (ESC/POS) helpers.
// Builds raw ESC/POS payloads and routes them to the configured printer
// (Ethernet via local bridge, Web Bluetooth, or WebUSB).
import { supabase } from "@/integrations/supabase/client";

export type PrinterInterface = "ethernet" | "bluetooth" | "usb";
export type PaperWidth = "80" | "58";

export interface Impresora {
  id: string;
  sede_id: string | null;
  nombre: string;
  interfaz: PrinterInterface;
  ip: string | null;
  puerto: number;
  ancho_papel: PaperWidth;
  imprimir_recibos: boolean;
  imprimir_pedidos: boolean;
  auto_imprimir: boolean;
  agrupar_articulos: boolean;
  activa: boolean;
}

export interface TicketLine {
  nombre: string;
  cantidad?: number;
  precio?: number;
}

export interface TicketPayload {
  titulo: string;
  encabezado?: string[];      // hostal, dirección, ruc…
  cuerpo?: string[];          // líneas libres
  items?: TicketLine[];       // productos / consumos
  total?: number;
  pieDePagina?: string[];
}

/* ───────────── ESC/POS encoding ───────────── */
const ESC = 0x1b, GS = 0x1d, LF = 0x0a;

function concat(parts: (Uint8Array | number[])[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p instanceof Uint8Array ? p : new Uint8Array(p), off); off += p.length; }
  return out;
}

const enc = (s: string) => new TextEncoder().encode(s);

function pad(left: string, right: string, width: number): string {
  const space = Math.max(1, width - left.length - right.length);
  return left + " ".repeat(space) + right;
}

export function buildEscPos(t: TicketPayload, width: PaperWidth): Uint8Array {
  const cols = width === "58" ? 32 : 48;
  const parts: (Uint8Array | number[])[] = [];

  // init
  parts.push([ESC, 0x40]);
  // center + bold + double-height for title
  parts.push([ESC, 0x61, 0x01]);
  parts.push([ESC, 0x45, 0x01]);
  parts.push([GS, 0x21, 0x10]);
  parts.push(enc(t.titulo + "\n"));
  parts.push([GS, 0x21, 0x00]);
  parts.push([ESC, 0x45, 0x00]);

  // header
  if (t.encabezado?.length) {
    for (const l of t.encabezado) parts.push(enc(l + "\n"));
  }
  parts.push([ESC, 0x61, 0x00]); // left
  parts.push(enc("-".repeat(cols) + "\n"));

  // body
  if (t.cuerpo?.length) {
    for (const l of t.cuerpo) parts.push(enc(l + "\n"));
    parts.push(enc("-".repeat(cols) + "\n"));
  }

  // items
  if (t.items?.length) {
    for (const it of t.items) {
      const cant = it.cantidad ?? 1;
      const importe = (it.precio ?? 0) * cant;
      const left = `${cant}x ${it.nombre}`.slice(0, cols - 10);
      const right = `S/ ${importe.toFixed(2)}`;
      parts.push(enc(pad(left, right, cols) + "\n"));
    }
    parts.push(enc("-".repeat(cols) + "\n"));
  }

  // total
  if (typeof t.total === "number") {
    parts.push([ESC, 0x45, 0x01]);
    parts.push([GS, 0x21, 0x10]);
    parts.push(enc(pad("TOTAL", `S/ ${t.total.toFixed(2)}`, Math.floor(cols / 2)) + "\n"));
    parts.push([GS, 0x21, 0x00]);
    parts.push([ESC, 0x45, 0x00]);
  }

  // footer
  if (t.pieDePagina?.length) {
    parts.push([ESC, 0x61, 0x01]);
    for (const l of t.pieDePagina) parts.push(enc(l + "\n"));
    parts.push([ESC, 0x61, 0x00]);
  }

  // feed + cut
  parts.push([LF, LF, LF, LF]);
  parts.push([GS, 0x56, 0x42, 0x00]);

  return concat(parts);
}

/* ───────────── Transports ───────────── */

/**
 * Local print bridge. Browsers cannot open raw TCP:9100 sockets, so Ethernet
 * printers require a tiny HTTP→TCP relay running on the same LAN
 * (e.g. http://localhost:9110/print). Configure the URL via
 * localStorage["printerBridgeUrl"] — defaults to http://localhost:9110/print.
 */
async function sendEthernet(printer: Impresora, payload: Uint8Array): Promise<void> {
  if (!printer.ip) throw new Error("Falta IP de la impresora");
  const bridge = (typeof window !== "undefined" && localStorage.getItem("printerBridgeUrl"))
    || "http://localhost:9110/print";
  const res = await fetch(bridge, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Printer-IP": printer.ip,
      "X-Printer-Port": String(printer.puerto || 9100),
    },
    body: new Blob([new Uint8Array(payload).buffer as ArrayBuffer], { type: "application/octet-stream" }),
  });
  if (!res.ok) throw new Error(`Bridge respondió ${res.status}`);
}

async function sendBluetooth(payload: Uint8Array): Promise<void> {
  const nav = navigator as any;
  if (!nav.bluetooth) throw new Error("Web Bluetooth no disponible en este navegador");
  const device = await nav.bluetooth.requestDevice({
    filters: [{ services: ["000018f0-0000-1000-8000-00805f9b34fb"] }],
    optionalServices: ["000018f0-0000-1000-8000-00805f9b34fb"],
  });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService("000018f0-0000-1000-8000-00805f9b34fb");
  const char = await service.getCharacteristic("00002af1-0000-1000-8000-00805f9b34fb");
  // BLE MTU es pequeño — partir en chunks
  const CHUNK = 180;
  for (let i = 0; i < payload.length; i += CHUNK) {
    await char.writeValueWithoutResponse(payload.slice(i, i + CHUNK));
  }
  await server.disconnect();
}

async function sendUsb(payload: Uint8Array): Promise<void> {
  const nav = navigator as any;
  if (!nav.usb) throw new Error("WebUSB no disponible en este navegador");
  const device = await nav.usb.requestDevice({ filters: [{ classCode: 7 }] });
  await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);
  await device.claimInterface(0);
  const iface = device.configuration.interfaces[0].alternate;
  const ep = iface.endpoints.find((e: any) => e.direction === "out");
  if (!ep) throw new Error("Impresora USB sin endpoint OUT");
  await device.transferOut(ep.endpointNumber, payload);
  await device.close();
}

/* ───────────── Public API ───────────── */

export async function printTicket(printer: Impresora, ticket: TicketPayload): Promise<void> {
  const payload = buildEscPos(ticket, printer.ancho_papel);
  switch (printer.interfaz) {
    case "ethernet":  return sendEthernet(printer, payload);
    case "bluetooth": return sendBluetooth(payload);
    case "usb":       return sendUsb(payload);
  }
}

/**
 * Convenience: fetch the active receipt printer for a sede and print, but only
 * when auto_imprimir is enabled and the printer is flagged for receipts.
 * Errors are logged and swallowed — never block business flow on print failure.
 */
export async function autoPrintReceipt(sedeId: string, ticket: TicketPayload): Promise<boolean> {
  try {
    const { data } = await supabase
      .from("impresoras")
      .select("*")
      .eq("sede_id", sedeId)
      .eq("activa", true)
      .eq("imprimir_recibos", true)
      .eq("auto_imprimir", true)
      .limit(1)
      .maybeSingle();
    if (!data) return false;
    await printTicket(data as unknown as Impresora, ticket);
    return true;
  } catch (e) {
    console.error("autoPrintReceipt falló:", e);
    return false;
  }
}
