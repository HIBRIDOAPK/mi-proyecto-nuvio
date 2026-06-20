import { supabase } from "@/integrations/supabase/client";

export interface Turno {
  id: string;
  sede_id: string;
  usuario_id: string;
  usuario_nombre: string | null;
  fecha_apertura: string;
  monto_inicial: number;
  fecha_cierre: string | null;
  monto_esperado: number | null;
  monto_real: number | null;
  diferencia: number | null;
  total_hospedajes: number;
  total_ventas: number;
  total_gastos: number;
  observaciones: string | null;
  estado: "abierto" | "cerrado";
}

export interface Gasto {
  id: string;
  turno_id: string;
  sede_id: string;
  categoria: string;
  descripcion: string | null;
  monto: number;
  comprobante_url: string | null;
  created_at: string;
}

export async function getTurnoAbierto(sedeId: string): Promise<Turno | null> {
  const { data, error } = await supabase
    .from("caja_turnos")
    .select("*")
    .eq("sede_id", sedeId)
    .eq("estado", "abierto")
    .order("fecha_apertura", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as Turno) ?? null;
}

export async function abrirTurno(params: {
  sedeId: string;
  usuarioId: string;
  usuarioNombre: string | null;
  montoInicial: number;
}): Promise<Turno> {
  const existente = await getTurnoAbierto(params.sedeId);
  if (existente) throw new Error("Ya existe un turno abierto en esta sede.");
  const { data, error } = await supabase
    .from("caja_turnos")
    .insert({
      sede_id: params.sedeId,
      usuario_id: params.usuarioId,
      usuario_nombre: params.usuarioNombre,
      monto_inicial: params.montoInicial,
      estado: "abierto",
    })
    .select()
    .single();
  if (error) throw error;
  await registrarAuditoria("caja_abrir", "caja_turnos", data.id, {
    monto_inicial: params.montoInicial,
  });
  return data as Turno;
}

export async function addGasto(params: {
  turnoId: string;
  sedeId: string;
  categoria: string;
  descripcion: string | null;
  monto: number;
  comprobanteUrl?: string | null;
}): Promise<Gasto> {
  const { data: u } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("caja_gastos")
    .insert({
      turno_id: params.turnoId,
      sede_id: params.sedeId,
      categoria: params.categoria,
      descripcion: params.descripcion,
      monto: params.monto,
      comprobante_url: params.comprobanteUrl ?? null,
      created_by: u.user?.id ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  await registrarAuditoria("caja_gasto", "caja_gastos", data.id, {
    monto: params.monto,
    categoria: params.categoria,
  });
  return data as Gasto;
}

export async function listarGastos(turnoId: string): Promise<Gasto[]> {
  const { data, error } = await supabase
    .from("caja_gastos")
    .select("*")
    .eq("turno_id", turnoId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Gasto[];
}

export interface DesglosePagos {
  efectivo: number;
  yape: number;
  plin: number;
  tarjeta: number;
  transferencia: number;
  otros: number;
}

export interface Totales {
  hospedajes: number;
  ventas: number;
  gastos: number;
  esperado: number;
  anuladasMonto: number;
  anuladasCount: number;
  desglose: DesglosePagos;
  anuladasDesglose: DesglosePagos;
  efectivoNeto: number;
}

export async function calcularTotales(turno: Turno): Promise<Totales> {
  const desde = turno.fecha_apertura;
  const hasta = new Date().toISOString();

  const [estadiasRes, ventasRes, gastosRes, anuladasRes, pagosRes] = await Promise.all([
    supabase
      .from("estadias")
      .select("id, total, metodo_pago")
      .eq("sede_id", turno.sede_id)
      .gte("check_in", desde)
      .lte("check_in", hasta),
    supabase
      .from("ventas")
      .select("id, total, metodo_pago")
      .eq("sede_id", turno.sede_id)
      .eq("estado", "pagado")
      .gte("fecha", desde)
      .lte("fecha", hasta),
    supabase
      .from("caja_gastos")
      .select("monto")
      .eq("turno_id", turno.id),
    supabase
      .from("ventas")
      .select("id, total, metodo_pago")
      .eq("sede_id", turno.sede_id)
      .eq("estado", "anulada")
      .gte("fecha", desde)
      .lte("fecha", hasta),
    // Pagos divididos del turno (no anulados)
    supabase
      .from("pagos")
      .select("estadia_id, venta_id, metodo_pago, monto")
      .eq("sede_id", turno.sede_id)
      .eq("anulado", false)
      .gte("created_at", desde)
      .lte("created_at", hasta),
  ]);

  const estadiasRows = (estadiasRes.data ?? []) as Array<{ id: string; total: number; metodo_pago: string | null }>;
  const ventasRows = (ventasRes.data ?? []) as Array<{ id: string; total: number; metodo_pago: string | null }>;
  const hospedajes = estadiasRows.reduce((s, r) => s + Number(r.total ?? 0), 0);
  const ventas = ventasRows.reduce((s, r) => s + Number(r.total ?? 0), 0);
  const gastos = (gastosRes.data ?? []).reduce(
    (s, r) => s + Number((r as { monto: number }).monto ?? 0), 0,
  );
  const anuladasRows = (anuladasRes.data ?? []) as Array<{ id: string; total: number; metodo_pago: string | null }>;
  const anuladasMonto = anuladasRows.reduce((s, r) => s + Number(r.total ?? 0), 0);
  const anuladasCount = anuladasRows.length;

  const pagosRows = (pagosRes.data ?? []) as Array<{
    estadia_id: string | null; venta_id: string | null;
    metodo_pago: string; monto: number;
  }>;
  const estadiasConPago = new Set(pagosRows.map(p => p.estadia_id).filter(Boolean) as string[]);
  const ventasConPago = new Set(pagosRows.map(p => p.venta_id).filter(Boolean) as string[]);

  const emptyDesglose = (): DesglosePagos => ({
    efectivo: 0, yape: 0, plin: 0, tarjeta: 0, transferencia: 0, otros: 0,
  });
  const desglose = emptyDesglose();
  const anuladasDesglose = emptyDesglose();
  const sumMetodo = (target: DesglosePagos, mp: string | null, monto: number) => {
    const m = (mp ?? "").toLowerCase().trim();
    if (m === "efectivo") target.efectivo += monto;
    else if (m === "yape") target.yape += monto;
    else if (m === "plin") target.plin += monto;
    else if (m === "tarjeta") target.tarjeta += monto;
    else if (m === "transferencia") target.transferencia += monto;
    else target.otros += monto;
  };

  // 1) Para estadías/ventas SIN pago dividido: usa el método legacy.
  for (const r of estadiasRows) {
    if (!estadiasConPago.has(r.id)) sumMetodo(desglose, r.metodo_pago, Number(r.total ?? 0));
  }
  for (const r of ventasRows) {
    if (!ventasConPago.has(r.id)) sumMetodo(desglose, r.metodo_pago, Number(r.total ?? 0));
  }
  // 2) Para las que tienen pagos divididos: suma exacta desde tabla `pagos`.
  for (const p of pagosRows) {
    sumMetodo(desglose, p.metodo_pago, Number(p.monto ?? 0));
  }
  // 3) Anuladas (legacy)
  for (const r of anuladasRows) {
    sumMetodo(anuladasDesglose, r.metodo_pago, Number(r.total ?? 0));
  }

  // Caja esperada = ingresos totales activos - gastos (sin sumar monto inicial).
  const esperado = hospedajes + ventas - gastos;
  // Efectivo neto del turno = solo efectivo activo - gastos (sin monto inicial).
  const efectivoNeto = desglose.efectivo - gastos;

  return { hospedajes, ventas, gastos, esperado, anuladasMonto, anuladasCount, desglose, anuladasDesglose, efectivoNeto };
}

export async function cerrarTurno(params: {
  turno: Turno;
  montoReal: number;
  observaciones: string | null;
}): Promise<Turno> {
  const totales = await calcularTotales(params.turno);
  // Arqueo físico: solo efectivo. Positivo = falta dinero en cajón.
  const diferencia = totales.efectivoNeto - Number(params.montoReal);
  const { data, error } = await supabase
    .from("caja_turnos")
    .update({
      estado: "cerrado",
      fecha_cierre: new Date().toISOString(),
      total_hospedajes: totales.hospedajes,
      total_ventas: totales.ventas,
      total_gastos: totales.gastos,
      monto_esperado: totales.efectivoNeto,
      monto_real: params.montoReal,
      diferencia,
      observaciones: params.observaciones,
    })
    .eq("id", params.turno.id)
    .select()
    .single();
  if (error) throw error;
  await registrarAuditoria("caja_cerrar", "caja_turnos", params.turno.id, {
    efectivo_esperado: totales.efectivoNeto,
    real: params.montoReal,
    diferencia,
    ventas_brutas: totales.hospedajes + totales.ventas + totales.anuladasMonto,
    ventas_netas: totales.hospedajes + totales.ventas,
  });
  return data as Turno;
}

export async function registrarAuditoria(
  accion: string,
  tabla: string,
  registroId: string | null,
  datos: Record<string, unknown> | null,
) {
  try {
    const { data: u } = await supabase.auth.getUser();
    await supabase.from("auditoria").insert({
      usuario_id: u.user?.id ?? null,
      accion,
      tabla,
      registro_id: registroId,
      datos: datos as never,
    });
  } catch (e) {
    console.warn("auditoria failed", e);
  }
}

export async function listarHistorialTurnos(sedeId: string, limit = 100): Promise<Turno[]> {
  const { data, error } = await supabase
    .from("caja_turnos")
    .select("*")
    .eq("sede_id", sedeId)
    .order("fecha_apertura", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as Turno[];
}

export interface HuespedDelDia {
  habitacion: string;
  nombre: string;
  documento: string | null;
  hora_ingreso: string;
  hora_salida: string | null;
  monto: number;
  plan: string | null;
  metodo_pago: string | null;
}

export async function huespedesEnRango(
  sedeId: string,
  desde: string,
  hasta: string,
): Promise<HuespedDelDia[]> {
  const { data, error } = await supabase
    .from("estadias")
    .select(
      "check_in, check_out_real, total, metodo_pago, habitaciones(numero), huespedes(nombre, dni), planes(nombre)",
    )
    .eq("sede_id", sedeId)
    .gte("check_in", desde)
    .lte("check_in", hasta)
    .order("check_in", { ascending: false });
  if (error) throw error;
  type Row = {
    check_in: string;
    check_out_real: string | null;
    total: number;
    metodo_pago: string | null;
    habitaciones: { numero: string } | null;
    huespedes: { nombre: string; dni: string | null } | null;
    planes: { nombre: string } | null;
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    habitacion: r.habitaciones?.numero ?? "—",
    nombre: r.huespedes?.nombre ?? "—",
    documento: r.huespedes?.dni ?? null,
    hora_ingreso: r.check_in,
    hora_salida: r.check_out_real,
    monto: Number(r.total ?? 0),
    plan: r.planes?.nombre ?? null,
    metodo_pago: r.metodo_pago ?? null,
  }));
}
