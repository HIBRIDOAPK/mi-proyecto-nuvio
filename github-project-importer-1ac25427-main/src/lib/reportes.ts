import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { saveAs } from "file-saver";
import type { Turno, Gasto, HuespedDelDia } from "./turnos";
import { registrarAuditoria } from "./turnos";

const fmt = (v: number) => `S/ ${Number(v ?? 0).toFixed(2)}`;
const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleString("es-PE") : "—");

export interface ProductoVendidoFila {
  nombre: string;
  cantidad: number;
  total: number;
}
export interface InsumoConsumidoFila {
  nombre: string;
  cantidad: number;
  unidad?: string | null;
}

export interface ReporteData {
  sedeNombre: string;
  turno: Turno;
  gastos: Gasto[];
  huespedes: HuespedDelDia[];
  productos?: ProductoVendidoFila[];
  insumos?: InsumoConsumidoFila[];
}

function totalesHuespedes(h: HuespedDelDia[]) {
  const habs = new Set(h.map((x) => x.habitacion));
  const total = h.reduce((acc, x) => acc + Number(x.monto || 0), 0);
  return { cantidad: h.length, habitaciones: habs.size, total };
}
function totalesProductos(p?: ProductoVendidoFila[]) {
  if (!p?.length) return { unidades: 0, total: 0 };
  return {
    unidades: p.reduce((s, x) => s + Number(x.cantidad || 0), 0),
    total: p.reduce((s, x) => s + Number(x.total || 0), 0),
  };
}

export function buildResumenRows(d: ReporteData) {
  const totalFinal =
    Number(d.turno.total_hospedajes ?? 0) +
    Number(d.turno.total_ventas ?? 0) -
    Number(d.turno.total_gastos ?? 0);
  return [
    ["Sede", d.sedeNombre],
    ["Recepcionista", d.turno.usuario_nombre ?? "—"],
    ["Apertura", fmtDate(d.turno.fecha_apertura)],
    ["Cierre", fmtDate(d.turno.fecha_cierre)],
    ["Monto inicial", fmt(d.turno.monto_inicial)],
    ["Hospedajes", fmt(d.turno.total_hospedajes)],
    ["Ventas", fmt(d.turno.total_ventas)],
    ["Gastos", fmt(d.turno.total_gastos)],
    ["Caja esperada", fmt(d.turno.monto_esperado ?? 0)],
    ["Caja real", fmt(d.turno.monto_real ?? 0)],
    ["Diferencia", fmt(d.turno.diferencia ?? 0)],
    ["Total final del turno", fmt(totalFinal)],
    ["Observaciones", d.turno.observaciones ?? ""],
  ];
}

export function generarExcelTurno(d: ReporteData): Blob {
  const wb = XLSX.utils.book_new();
  const wsResumen = XLSX.utils.aoa_to_sheet([
    ["RESUMEN DE CAJA"],
    [],
    ...buildResumenRows(d),
  ]);
  XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");

  const t = totalesHuespedes(d.huespedes);
  const wsHuespedes = XLSX.utils.aoa_to_sheet([
    ["Habitación", "Huésped", "DNI", "Ingreso", "Salida", "Plan", "Método", "Monto"],
    ...d.huespedes.map((h) => [
      h.habitacion,
      h.nombre,
      h.documento ?? "",
      fmtDate(h.hora_ingreso),
      fmtDate(h.hora_salida),
      h.plan ?? "—",
      h.metodo_pago ?? "—",
      Number(h.monto),
    ]),
    [],
    ["", "", "", "", "", "Huéspedes", t.cantidad, ""],
    ["", "", "", "", "", "Habitaciones", t.habitaciones, ""],
    ["", "", "", "", "", "Total", "", t.total],
  ]);
  XLSX.utils.book_append_sheet(wb, wsHuespedes, "Huéspedes");

  const wsGastos = XLSX.utils.aoa_to_sheet([
    ["Categoría", "Descripción", "Monto", "Fecha"],
    ...d.gastos.map((g) => [
      g.categoria,
      g.descripcion ?? "",
      Number(g.monto),
      fmtDate(g.created_at),
    ]),
  ]);
  XLSX.utils.book_append_sheet(wb, wsGastos, "Gastos");

  // NUEVO: Productos vendidos durante el turno
  if (d.productos?.length) {
    const tp = totalesProductos(d.productos);
    const wsProd = XLSX.utils.aoa_to_sheet([
      ["PRODUCTOS VENDIDOS EN EL TURNO"],
      [],
      ["Producto", "Cantidad", "Total (S/)"],
      ...d.productos.map((p) => [p.nombre, Number(p.cantidad), Number(p.total)]),
      [],
      ["TOTAL", tp.unidades, tp.total],
    ]);
    XLSX.utils.book_append_sheet(wb, wsProd, "Productos");
  }

  // NUEVO: Insumos consumidos durante el turno (limpieza, etc.)
  if (d.insumos?.length) {
    const wsIns = XLSX.utils.aoa_to_sheet([
      ["INSUMOS CONSUMIDOS EN EL TURNO"],
      [],
      ["Insumo", "Cantidad", "Unidad"],
      ...d.insumos.map((p) => [p.nombre, Number(p.cantidad), p.unidad ?? ""]),
    ]);
    XLSX.utils.book_append_sheet(wb, wsIns, "Insumos");
  }

  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function generarPdfTurno(d: ReporteData): Blob {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Reporte de Caja", 14, 18);
  doc.setFontSize(10);
  doc.text(`${d.sedeNombre}`, 14, 25);

  autoTable(doc, {
    startY: 30,
    head: [["Concepto", "Valor"]],
    body: buildResumenRows(d) as unknown as string[][],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [33, 37, 41] },
  });

  let cursor = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  const t = totalesHuespedes(d.huespedes);
  doc.setFontSize(12);
  doc.text(
    `Huéspedes — ${t.cantidad} personas en ${t.habitaciones} habitaciones — Total ${fmt(t.total)}`,
    14,
    cursor,
  );
  autoTable(doc, {
    startY: cursor + 2,
    head: [["Hab", "Huésped", "DNI", "Ingreso", "Salida", "Plan", "Pago", "Monto"]],
    body: d.huespedes.map((h) => [
      h.habitacion, h.nombre, h.documento ?? "",
      fmtDate(h.hora_ingreso), fmtDate(h.hora_salida),
      h.plan ?? "—", h.metodo_pago ?? "—", fmt(h.monto),
    ]),
    styles: { fontSize: 8 }, headStyles: { fillColor: [33, 37, 41] },
  });

  cursor = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  doc.setFontSize(12); doc.text("Gastos", 14, cursor);
  autoTable(doc, {
    startY: cursor + 2,
    head: [["Categoría", "Descripción", "Monto", "Fecha"]],
    body: d.gastos.map((g) => [g.categoria, g.descripcion ?? "", fmt(g.monto), fmtDate(g.created_at)]),
    styles: { fontSize: 8 }, headStyles: { fillColor: [33, 37, 41] },
  });

  // NUEVO: Productos vendidos
  if (d.productos?.length) {
    cursor = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    if (cursor > 250) { doc.addPage(); cursor = 18; }
    const tp = totalesProductos(d.productos);
    doc.setFontSize(12);
    doc.text(`Productos vendidos — ${tp.unidades} u. · ${fmt(tp.total)}`, 14, cursor);
    autoTable(doc, {
      startY: cursor + 2,
      head: [["Producto", "Cantidad", "Total"]],
      body: d.productos.map((p) => [p.nombre, String(p.cantidad), fmt(p.total)]),
      foot: [["TOTAL", String(tp.unidades), fmt(tp.total)]],
      styles: { fontSize: 8 }, headStyles: { fillColor: [33, 37, 41] },
      footStyles: { fillColor: [220, 220, 220], textColor: 20, fontStyle: "bold" },
    });
  }

  // NUEVO: Insumos consumidos
  if (d.insumos?.length) {
    cursor = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    if (cursor > 250) { doc.addPage(); cursor = 18; }
    doc.setFontSize(12);
    doc.text("Insumos consumidos en el turno", 14, cursor);
    autoTable(doc, {
      startY: cursor + 2,
      head: [["Insumo", "Cantidad", "Unidad"]],
      body: d.insumos.map((p) => [p.nombre, String(p.cantidad), p.unidad ?? ""]),
      styles: { fontSize: 8 }, headStyles: { fillColor: [33, 37, 41] },
    });
  }

  return doc.output("blob");
}

export async function descargarReporte(
  d: ReporteData,
  formato: "excel" | "pdf",
  filenameBase: string,
) {
  const blob =
    formato === "excel" ? generarExcelTurno(d) : generarPdfTurno(d);
  const ext = formato === "excel" ? "xlsx" : "pdf";
  saveAs(blob, `${filenameBase}.${ext}`);
  await registrarAuditoria("reporte_descargar", "caja_turnos", d.turno.id, {
    formato,
    filename: `${filenameBase}.${ext}`,
  });
}

export function construirMensajeWhatsapp(d: ReporteData): string {
  const totalFinal =
    Number(d.turno.total_hospedajes ?? 0) +
    Number(d.turno.total_ventas ?? 0) -
    Number(d.turno.total_gastos ?? 0);
  const lines = [
    `*Cierre de Caja — ${d.sedeNombre}*`,
    `Recepcionista: ${d.turno.usuario_nombre ?? "—"}`,
    `Apertura: ${fmtDate(d.turno.fecha_apertura)}`,
    `Cierre: ${fmtDate(d.turno.fecha_cierre)}`,
    ``,
    `Inicial: ${fmt(d.turno.monto_inicial)}`,
    `Hospedajes: ${fmt(d.turno.total_hospedajes)}`,
    `Ventas: ${fmt(d.turno.total_ventas)}`,
    `Gastos: ${fmt(d.turno.total_gastos)}`,
    `Esperado: ${fmt(d.turno.monto_esperado ?? 0)}`,
    `Real: ${fmt(d.turno.monto_real ?? 0)}`,
    `Diferencia: ${fmt(d.turno.diferencia ?? 0)}`,
    `*Total final: ${fmt(totalFinal)}*`,
  ];
  if (d.productos?.length) {
    const tp = totalesProductos(d.productos);
    lines.push("", `*Productos vendidos:* ${tp.unidades} u. — ${fmt(tp.total)}`);
  }
  return lines.join("\n");
}

// Helper para cargar productos vendidos e insumos consumidos en el turno.
// Se usa desde caja-cierre para enriquecer el reporte sin tocar BD.
export async function cargarDetalleInventarioTurno(
  supabase: any,
  sedeId: string,
  desde: string,
  hasta: string,
): Promise<{ productos: ProductoVendidoFila[]; insumos: InsumoConsumidoFila[] }> {
  const [ventasRes, insumosRes] = await Promise.all([
    supabase
      .from("detalle_ventas")
      .select("cantidad,subtotal,productos!inner(nombre),ventas!inner(sede_id,fecha,estado)")
      .eq("ventas.sede_id", sedeId)
      .eq("ventas.estado", "pagado")
      .gte("ventas.fecha", desde)
      .lte("ventas.fecha", hasta),
    supabase
      .from("insumos_movimientos")
      .select("cantidad,tipo,insumos!inner(nombre,unidad_medida)")
      .eq("sede_id", sedeId)
      .in("tipo", ["consumo_limpieza", "salida"])
      .gte("created_at", desde)
      .lte("created_at", hasta),
  ]);

  const mapProd = new Map<string, ProductoVendidoFila>();
  ((ventasRes.data ?? []) as any[]).forEach((r) => {
    const nom = r.productos?.nombre ?? "—";
    const e = mapProd.get(nom) ?? { nombre: nom, cantidad: 0, total: 0 };
    e.cantidad += Number(r.cantidad ?? 0);
    e.total += Number(r.subtotal ?? 0);
    mapProd.set(nom, e);
  });
  const productos = [...mapProd.values()].sort((a, b) => b.cantidad - a.cantidad);

  const mapIns = new Map<string, InsumoConsumidoFila>();
  ((insumosRes.data ?? []) as any[]).forEach((r) => {
    const nom = r.insumos?.nombre ?? "—";
    const e = mapIns.get(nom) ?? { nombre: nom, cantidad: 0, unidad: r.insumos?.unidad_medida ?? null };
    e.cantidad += Math.abs(Number(r.cantidad ?? 0));
    mapIns.set(nom, e);
  });
  const insumos = [...mapIns.values()].sort((a, b) => b.cantidad - a.cantidad);

  return { productos, insumos };
}

// ============== Reporte de huéspedes (separado) ==============

export function generarExcelHuespedes(d: ReporteData): Blob {
  const wb = XLSX.utils.book_new();
  const t = totalesHuespedes(d.huespedes);
  const ws = XLSX.utils.aoa_to_sheet([
    [`REPORTE DE HUÉSPEDES — ${d.sedeNombre}`],
    [`Turno: ${fmtDate(d.turno.fecha_apertura)} → ${fmtDate(d.turno.fecha_cierre)}`],
    [],
    ["Habitación", "Huésped", "DNI", "Ingreso", "Salida", "Plan", "Método", "Monto"],
    ...d.huespedes.map((h) => [
      h.habitacion, h.nombre, h.documento ?? "",
      fmtDate(h.hora_ingreso), fmtDate(h.hora_salida),
      h.plan ?? "—", h.metodo_pago ?? "—", Number(h.monto),
    ]),
    [],
    ["Cantidad de huéspedes", t.cantidad],
    ["Habitaciones utilizadas", t.habitaciones],
    ["Total hospedajes", t.total],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "Huéspedes");
  const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function generarPdfHuespedes(d: ReporteData): Blob {
  const doc = new jsPDF();
  const t = totalesHuespedes(d.huespedes);
  doc.setFontSize(16);
  doc.text("Reporte de Huéspedes", 14, 18);
  doc.setFontSize(10);
  doc.text(`${d.sedeNombre}`, 14, 25);
  doc.text(
    `Turno: ${fmtDate(d.turno.fecha_apertura)} → ${fmtDate(d.turno.fecha_cierre)}`,
    14,
    31,
  );

  autoTable(doc, {
    startY: 36,
    head: [["Hab", "Huésped", "DNI", "Ingreso", "Salida", "Plan", "Pago", "Monto"]],
    body: d.huespedes.map((h) => [
      h.habitacion, h.nombre, h.documento ?? "",
      fmtDate(h.hora_ingreso), fmtDate(h.hora_salida),
      h.plan ?? "—", h.metodo_pago ?? "—", fmt(h.monto),
    ]),
    styles: { fontSize: 8 }, headStyles: { fillColor: [33, 37, 41] },
  });

  const after = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  autoTable(doc, {
    startY: after,
    body: [
      ["Cantidad de huéspedes", String(t.cantidad)],
      ["Habitaciones utilizadas", String(t.habitaciones)],
      ["Total hospedajes", fmt(t.total)],
    ],
    styles: { fontSize: 9 },
    columnStyles: { 0: { fontStyle: "bold" } },
  });

  return doc.output("blob");
}

export async function descargarReporteHuespedes(
  d: ReporteData,
  formato: "excel" | "pdf",
  filenameBase: string,
) {
  const blob =
    formato === "excel" ? generarExcelHuespedes(d) : generarPdfHuespedes(d);
  const ext = formato === "excel" ? "xlsx" : "pdf";
  saveAs(blob, `${filenameBase}.${ext}`);
  await registrarAuditoria("reporte_huespedes_descargar", "caja_turnos", d.turno.id, {
    formato,
    filename: `${filenameBase}.${ext}`,
  });
}

export function construirMensajeHuespedes(d: ReporteData): string {
  const t = totalesHuespedes(d.huespedes);
  const lines = [
    `*Huéspedes del turno — ${d.sedeNombre}*`,
    `Turno: ${fmtDate(d.turno.fecha_apertura)} → ${fmtDate(d.turno.fecha_cierre)}`,
    ``,
    `Huéspedes: ${t.cantidad}`,
    `Habitaciones utilizadas: ${t.habitaciones}`,
    `Total hospedajes: ${fmt(t.total)}`,
  ];
  return lines.join("\n");
}
