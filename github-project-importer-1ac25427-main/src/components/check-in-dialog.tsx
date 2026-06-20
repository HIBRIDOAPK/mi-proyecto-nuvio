import { useEffect, useMemo, useState } from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, Search, CheckCircle2, Loader2, Upload, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { CheckInTicket, type TicketData } from "./check-in-ticket";
import { imprimirCheckIn, abrirGavetaSede, esEfectivo } from "@/lib/print-helpers";
import { useEmpresa } from "@/lib/empresa";
import { withRetry, newIdempotencyId } from "@/lib/retry";

type MetodoPago = "" | "efectivo" | "yape" | "plin" | "tarjeta" | "transferencia";
type Tipo = "simple" | "matrimonial" | "doble_cama" | "suite";

interface Plan { id: string; nombre: string; horas: number; precio: number; }
interface Acompanante { dni: string; nombre: string; edad: string; }
interface Habitacion {
  id: string; numero: string; sede_id: string; precio_base: number; tipo?: string;
}
interface ModOpcion {
  id: string; modificador_id: string; nombre: string; precio: number;
  horas: number | null; orden: number;
}
interface ModGroup {
  id: string; nombre: string; opciones: ModOpcion[];
}

export interface CheckInDialogProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  habitacion: Habitacion | null;
  sedeNombre?: string;
  onSuccess?: () => void;
}

const metodos: { value: Exclude<MetodoPago, "">; label: string }[] = [
  { value: "efectivo", label: "Efectivo" },
  { value: "yape", label: "Yape" },
  { value: "plin", label: "Plin" },
  { value: "tarjeta", label: "Tarjeta" },
  { value: "transferencia", label: "Transferencia" },
];

const requiereVoucher = (m: MetodoPago) =>
  m === "yape" || m === "plin" || m === "transferencia";

interface ConsumoLinea {
  producto_id: string;
  nombre: string;
  precio: number;
  stock: number;
  cantidad: number;
}
interface ProductoStock { id: string; nombre: string; precio: number; stock: number; }

export function CheckInDialog({ open, onOpenChange, habitacion, sedeNombre, onSuccess }: CheckInDialogProps) {
  const { user } = useAuth();
  const { empresa } = useEmpresa();
  const [planes, setPlanes] = useState<Plan[]>([]);
  const [tarifas, setTarifas] = useState<Record<string, number>>({});
  const [planId, setPlanId] = useState<string>("");

  // NUEVO: Modificadores asignados a la habitación
  const [grupos, setGrupos] = useState<ModGroup[]>([]);
  const [opcionId, setOpcionId] = useState<string>("");

  const [metodoPago, setMetodoPago] = useState<MetodoPago>("");
  const [descuento, setDescuento] = useState<number>(0);
  const [productosDisponibles, setProductosDisponibles] = useState<ProductoStock[]>([]);
  const [consumoProductoId, setConsumoProductoId] = useState<string>("");
  const [consumoCantidad, setConsumoCantidad] = useState<number>(1);
  const [consumosIniciales, setConsumosIniciales] = useState<ConsumoLinea[]>([]);
  const [observaciones, setObservaciones] = useState("");
  const [referenciaPago, setReferenciaPago] = useState("");
  const [voucherFile, setVoucherFile] = useState<File | null>(null);
  const [omitirVoucher, setOmitirVoucher] = useState(false);

  const [dni, setDni] = useState("");
  const [nombre, setNombre] = useState("");
  const [direccion, setDireccion] = useState("");
  const [telefono, setTelefono] = useState("");
  const [correo, setCorreo] = useState("");
  const [nacionalidad, setNacionalidad] = useState("Peruana");
  const [huespedId, setHuespedId] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [acompanantes, setAcompanantes] = useState<Acompanante[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [now, setNow] = useState(new Date());
  // Idempotency: id pre-generado para la estadia. Si la red parpadea y se
  // reintenta el INSERT, el PK conflict evita duplicar el hospedaje.
  const [estadiaId, setEstadiaId] = useState<string>(() => newIdempotencyId());

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, [open]);

  useEffect(() => {
    if (!open || !habitacion) return;
    setTicket(null);
    setDni(""); setNombre(""); setDireccion(""); setTelefono("");
    setCorreo(""); setNacionalidad("Peruana"); setHuespedId(null);
    setAcompanantes([]); setObservaciones(""); setMetodoPago(""); setDescuento(0);
    setReferenciaPago(""); setVoucherFile(null); setOmitirVoucher(false);
    setOpcionId(""); setGrupos([]);
    setConsumosIniciales([]); setConsumoProductoId(""); setConsumoCantidad(1);
    setEstadiaId(newIdempotencyId());

    (async () => {
      // Productos disponibles de la sede para consumos al momento del check-in
      supabase.from("productos")
        .select("id,nombre,precio,stock").eq("sede_id", habitacion.sede_id)
        .eq("activo", true).gt("stock", 0).order("nombre")
        .then(({ data }) => setProductosDisponibles((data ?? []) as ProductoStock[]));
      // Legacy planes (fallback si la habitación no tiene modificadores)
      const { data: ps } = await supabase.from("planes")
        .select("id,nombre,horas,precio").eq("activo", true).order("horas");
      const planesList = (ps ?? []) as Plan[];
      setPlanes(planesList);
      if (planesList.length) setPlanId(planesList[0].id);

      if (habitacion.tipo) {
        const { data: ts } = await supabase.from("tarifas")
          .select("plan_id,precio").eq("tipo", habitacion.tipo as Tipo);
        const map: Record<string, number> = {};
        (ts ?? []).forEach((r: any) => { map[r.plan_id] = Number(r.precio); });
        setTarifas(map);
      } else {
        setTarifas({});
      }

      // Modificadores asignados a esta habitación
      const { data: links } = await supabase.from("habitacion_modificadores")
        .select("modificador_id").eq("habitacion_id", habitacion.id);
      const modIds = (links ?? []).map((r: any) => r.modificador_id);
      if (modIds.length) {
        const [{ data: ms }, { data: os }] = await Promise.all([
          supabase.from("modificadores").select("id,nombre,activo").in("id", modIds).eq("activo", true),
          supabase.from("modificador_opciones").select("*").in("modificador_id", modIds).order("orden"),
        ]);
        const opsByMod: Record<string, ModOpcion[]> = {};
        (os ?? []).forEach((o: any) => { (opsByMod[o.modificador_id] ||= []).push(o as ModOpcion); });
        const groups: ModGroup[] = (ms ?? []).map((m: any) => ({
          id: m.id, nombre: m.nombre, opciones: opsByMod[m.id] ?? [],
        }));
        setGrupos(groups);
      }
    })();
  }, [open, habitacion]);

  // Opción elegida (modificador) tiene PRIORIDAD sobre plan legacy
  const opcionSel = useMemo(() => {
    for (const g of grupos) {
      const o = g.opciones.find(o => o.id === opcionId);
      if (o) return o;
    }
    return null;
  }, [grupos, opcionId]);

  const plan = useMemo(() => planes.find((p) => p.id === planId), [planes, planId]);
  const usandoModificador = !!opcionSel;

  const precio = useMemo(() => {
    const base = opcionSel
      ? Number(opcionSel.precio)
      : plan ? (tarifas[plan.id] ?? plan.precio) : 0;
    return Math.max(0, base - Number(descuento || 0));
  }, [opcionSel, plan, tarifas, descuento]);

  const horasEstadia = useMemo(() => {
    if (opcionSel?.horas) return Number(opcionSel.horas);
    if (plan) return plan.horas;
    return 0;
  }, [opcionSel, plan]);

  const checkOut = useMemo(() => {
    if (!horasEstadia) return now;
    return new Date(now.getTime() + horasEstadia * 60 * 60 * 1000);
  }, [horasEstadia, now]);

  const buscarDni = async () => {
    if (!dni.trim()) return;
    setLookingUp(true);
    const { data } = await supabase.from("huespedes")
      .select("*").eq("dni", dni.trim()).maybeSingle();
    setLookingUp(false);
    if (data) {
      setHuespedId(data.id);
      setNombre(data.nombre ?? "");
      setDireccion(data.direccion ?? "");
      setTelefono(data.telefono ?? "");
      setCorreo(data.correo ?? "");
      setNacionalidad(data.nacionalidad ?? "Peruana");
      toast.success("Huésped encontrado, datos auto-completados");
    } else {
      setHuespedId(null);
      toast.info("DNI nuevo — completa los datos");
    }
  };

  const addAcomp = () => setAcompanantes((a) => [...a, { dni: "", nombre: "", edad: "" }]);
  const updAcomp = (i: number, k: keyof Acompanante, v: string) =>
    setAcompanantes((a) => a.map((x, idx) => idx === i ? { ...x, [k]: v } : x));
  const rmAcomp = (i: number) => setAcompanantes((a) => a.filter((_, idx) => idx !== i));

  const enviarAlertaWhatsApp = async (params: {
    sedeId: string; habNumero: string; planNombre: string;
    precio: number; metodo: MetodoPago; referencia: string;
    voucherPath?: string | null; huespedNombre: string; huespedDni: string;
  }) => {
    const recepcionista = user?.email ?? "Sistema";
    const fechaTxt = new Date().toLocaleString("es-PE");

    // 1) Auditoría local (siempre — aunque WhatsApp falle o no esté configurado)
    try {
      await supabase.from("auditoria").insert({
        usuario_id: user?.id ?? null,
        accion: "checkin_alerta",
        tabla: "estadias",
        datos: {
          sede: sedeNombre ?? null,
          sede_id: params.sedeId,
          habitacion: params.habNumero,
          plan: params.planNombre,
          monto: params.precio,
          moneda: "PEN",
          metodo_pago: params.metodo,
          referencia: params.referencia || null,
          huesped: { nombre: params.huespedNombre, dni: params.huespedDni },
          recepcionista,
          fecha: fechaTxt,
        },
      });
    } catch (e) {
      console.warn("Auditoría check-in:", e);
    }

    // 2) WhatsApp con la configuración existente por sede
    try {
      const { data: conf } = await supabase.from("configuraciones")
        .select("whatsapp_admin,whatsapp_base_url").eq("sede_id", params.sedeId).maybeSingle();
      const numero = (conf as { whatsapp_admin?: string } | null)?.whatsapp_admin?.replace(/\D/g, "");
      const baseUrl = ((conf as { whatsapp_base_url?: string } | null)?.whatsapp_base_url || "https://wa.me/").trim();
      if (!numero) {
        toast.info("Alerta WhatsApp omitida — configura el número en Configuración → WhatsApp");
        return;
      }

      let voucherLine = "";
      if (params.voucherPath) {
        try {
          const { data: signed } = await supabase.storage
            .from("vouchers")
            .createSignedUrl(params.voucherPath, 60 * 60 * 24 * 7);
          if (signed?.signedUrl) voucherLine = `\n📎 Voucher: ${signed.signedUrl}`;
        } catch (e) {
          console.warn("No se pudo generar enlace del voucher:", e);
        }
      }

      const refLine = params.referencia ? `\nRef. operación: ${params.referencia}` : "";
      const msg =
`🏨 *NUEVO CHECK-IN — NUVIO-VELTAF*
🏢 Sede: ${sedeNombre ?? "—"}
🛏️ Habitación: *${params.habNumero}*
📋 Plan: ${params.planNombre}
💵 Monto: *S/ ${params.precio.toFixed(2)}*
💳 Método de Pago: *${params.metodo.toUpperCase()}*${refLine}
👤 Huésped: ${params.huespedNombre} (DNI ${params.huespedDni})
🧑‍💼 Recepcionista: ${recepcionista}
🕒 ${fechaTxt}${voucherLine}`;

      const sep = baseUrl.includes("?") ? "&text=" : "?text=";
      const url = `${baseUrl}${numero}${sep}${encodeURIComponent(msg)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      console.error("Alerta WhatsApp falló:", e);
    }
  };

  const submit = async () => {
    if (!habitacion) return;
    if (!dni.trim() || !nombre.trim()) {
      toast.error("DNI y nombre del huésped son obligatorios");
      return;
    }
    if (grupos.length > 0) {
      if (!opcionSel) { toast.error("Selecciona una opción del modificador"); return; }
    } else {
      if (!plan) { toast.error("Selecciona un plan"); return; }
    }
    if (!metodoPago) { toast.error("Elige un método de pago antes de continuar"); return; }
    if (requiereVoucher(metodoPago) && !referenciaPago.trim() && !voucherFile && !omitirVoucher) {
      toast.error("Ingresa una referencia, adjunta el voucher, o marca 'No subir captura por el momento'");
      return;
    }
    const { ensureTurnoAbierto } = await import("@/lib/turno-guard");
    const turnoOk = await ensureTurnoAbierto(habitacion.sede_id);
    if (!turnoOk) return;
    setSubmitting(true);
    try {
      // 1. Upsert huesped
      let hid = huespedId;
      if (!hid) {
        const { data: existing } = await supabase.from("huespedes")
          .select("id").eq("dni", dni.trim()).maybeSingle();
        if (existing) {
          hid = existing.id;
          await supabase.from("huespedes").update({
            nombre, direccion, telefono, correo, nacionalidad,
          }).eq("id", hid);
        } else {
          const { data: created, error } = await supabase.from("huespedes")
            .insert({ dni: dni.trim(), nombre, direccion, telefono, correo, nacionalidad })
            .select("id").single();
          if (error) throw error;
          hid = created.id;
        }
      } else {
        await supabase.from("huespedes").update({
          nombre, direccion, telefono, correo, nacionalidad,
        }).eq("id", hid);
      }

      // 2. Acompanantes
      const acompValid = acompanantes.filter((a) => a.nombre.trim());
      if (acompValid.length) {
        await supabase.from("acompanantes").insert(
          acompValid.map((a) => ({
            huesped_id: hid!,
            dni: a.dni.trim() || null,
            nombre: a.nombre.trim(),
            edad: a.edad ? Number(a.edad) : null,
          })),
        );
      }

      // 3. Voucher upload (si corresponde)
      let voucherUrl: string | null = null;
      if (voucherFile && requiereVoucher(metodoPago)) {
        const ext = voucherFile.name.split(".").pop() ?? "jpg";
        const path = `${habitacion.sede_id}/${Date.now()}-${habitacion.numero}.${ext}`;
        const { error: upErr } = await supabase.storage.from("vouchers")
          .upload(path, voucherFile, { upsert: false });
        if (upErr) throw upErr;
        voucherUrl = path;
      }

      // 4. Estadia
      const checkInISO = now.toISOString();
      const checkOutISO = checkOut.toISOString();
      const planNombre = opcionSel
        ? `${grupos.find(g => g.id === opcionSel.modificador_id)?.nombre ?? ""} · ${opcionSel.nombre}`.trim()
        : (plan?.nombre ?? "—");

      // Blindaje anti-WiFi lento: usamos id pre-generado (idempotency key) y
      // reintentos exponenciales. Si el primer INSERT llegó a medias y se reintenta,
      // el PK conflict (23505) lo trataremos como éxito → no se duplica.
      const estadiaPayload = {
        id: estadiaId,
        sede_id: habitacion.sede_id,
        habitacion_id: habitacion.id,
        huesped_id: hid!,
        plan_id: opcionSel ? null : (plan?.id ?? null),
        modificador_opcion_id: opcionSel?.id ?? null,
        check_in: checkInISO,
        check_out_esperado: checkOutISO,
        metodo_pago: metodoPago,
        total: precio,
        descuento: Number(descuento) || 0,
        estado: "activa",
        observaciones: observaciones || null,
        usuario_id: user?.id ?? null,
        referencia_pago: requiereVoucher(metodoPago) ? (referenciaPago || null) : null,
        voucher_url: voucherUrl,
      };
      try {
        await withRetry(async () => {
          const { error } = await supabase.from("estadias").insert(estadiaPayload as any);
          if (error) throw error;
        }, { label: "estadias.insert" });
      } catch (err: any) {
        const code = String(err?.code ?? "");
        const msg = String(err?.message ?? "").toLowerCase();
        if (!(code === "23505" || msg.includes("duplicate key"))) throw err;
        // Idempotente: la estadia ya quedó registrada en un intento previo.
        console.info("[check-in] estadia ya existía (idempotency hit), continuando");
      }

      // 5. Update habitacion (idempotente: setear 'ocupada' varias veces no daña)
      await withRetry(async () => {
        const { error } = await supabase.from("habitaciones")
          .update({ estado: "ocupada" }).eq("id", habitacion.id);
        if (error) throw error;
      }, { label: "habitaciones.update" });

      // 6. Caja ingreso (id pre-generado para evitar duplicar si reintenta)
      const cajaId = newIdempotencyId();
      try {
        await withRetry(async () => {
          const { error } = await supabase.from("caja").insert({
            id: cajaId,
            sede_id: habitacion.sede_id,
            usuario_id: user?.id ?? null,
            tipo: "ingreso",
            monto: precio,
            observaciones: `Check-in Hab ${habitacion.numero} — ${metodoPago.toUpperCase()}${referenciaPago ? ` (Ref: ${referenciaPago})` : ""}`,
          } as any);
          if (error) throw error;
        }, { label: "caja.insert" });
      } catch (err: any) {
        const code = String(err?.code ?? "");
        const msg = String(err?.message ?? "").toLowerCase();
        if (!(code === "23505" || msg.includes("duplicate key"))) throw err;
      }

      // 6.b. Consumos iniciales cargados durante el check-in (cuenta pendiente, se liquida en check-out)
      if (consumosIniciales.length > 0) {
        try {
          const totalConsumos = consumosIniciales.reduce((s, c) => s + c.precio * c.cantidad, 0);
          const { data: venta, error: vErr } = await supabase.from("ventas").insert({
            sede_id: habitacion.sede_id,
            estadia_id: estadiaId,
            total: totalConsumos,
            metodo_pago: "efectivo",
            estado: "pendiente",
            usuario_id: user?.id ?? null,
            notas: `Consumos iniciales Hab ${habitacion.numero}`,
          }).select("id").single();
          if (vErr) throw vErr;
          await supabase.from("detalle_ventas").insert(consumosIniciales.map(c => ({
            venta_id: venta.id, producto_id: c.producto_id, cantidad: c.cantidad,
            precio_unitario: c.precio, subtotal: c.precio * c.cantidad,
          })));
          for (const c of consumosIniciales) {
            await supabase.from("productos").update({ stock: c.stock - c.cantidad }).eq("id", c.producto_id);
            await supabase.from("inventario_movimientos").insert({
              producto_id: c.producto_id, tipo: "salida", cantidad: c.cantidad,
              observaciones: `Consumo inicial Hab ${habitacion.numero}`,
              usuario_id: user?.id ?? null,
            });
          }
        } catch (e) {
          console.warn("Consumos iniciales fallaron:", e);
          toast.warning("La habitación se ocupó, pero algunos consumos iniciales no se cargaron. Recárgalos en /consumos.");
        }
      }



      // 7. Alerta WhatsApp (en paralelo, no bloquea)
      enviarAlertaWhatsApp({
        sedeId: habitacion.sede_id,
        habNumero: habitacion.numero,
        planNombre,
        precio,
        metodo: metodoPago,
        referencia: referenciaPago,
        voucherPath: voucherUrl,
        huespedNombre: nombre,
        huespedDni: dni.trim(),
      });

      // 8. Impresión directa silenciosa vía QZ Tray + apertura de gaveta si EFECTIVO
      const acompForTicket = acompValid.map((a) => ({ nombre: a.nombre, dni: a.dni || null }));
      imprimirCheckIn(habitacion.sede_id, empresa ?? null, {
        fecha: new Date(),
        huesped: { nombre, dni: dni.trim(), direccion: direccion || null },
        habitacion: habitacion.numero,
        plan: planNombre,
        checkIn: now,
        checkOut,
        total: precio,
        metodoPago,
        observaciones: observaciones || null,
        acompanantes: acompForTicket,
        sedeNombre: sedeNombre ?? null,
        referencia: referenciaPago || null,
        titulo: "COMPROBANTE DE INGRESO",
      }).then((r) => {
        if (r.metodo === "fallback" && r.impresora === null) {
          toast.info("Imprimiendo desde el navegador (sin impresora principal configurada).");
        } else if (r.metodo === "fallback") {
          toast.warning("QZ Tray no disponible — se usó la ventana del navegador.");
        }
      }).catch((e) => {
        console.warn("Impresión check-in falló:", e);
      });

      toast.success("Check-in registrado");
      setTicket({
        sede: sedeNombre ?? "—",
        habitacion: habitacion.numero,
        huesped: { nombre, dni: dni.trim(), direccion },
        plan: planNombre,
        checkIn: now,
        checkOut,
        total: precio,
        metodoPago,
        observaciones,
        acompanantes: acompValid.map((a) => ({ nombre: a.nombre, dni: a.dni || null })),
        empresa: empresa ?? null,
      });
      onSuccess?.();
    } catch (e: any) {
      toast.error(e.message ?? "Error al registrar check-in");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !submitting && onOpenChange(o)}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            {ticket ? "✅ Check-in completado" : `Check-in — Habitación ${habitacion?.numero ?? ""}`}
          </DialogTitle>
          <DialogDescription>
            {ticket
              ? "Imprime el ticket para el huésped o cierra esta ventana."
              : "Registra al huésped, plan y pago en un solo paso."}
          </DialogDescription>
        </DialogHeader>

        {ticket ? (
          <div className="space-y-4">
            <CheckInTicket
              data={ticket}
              onPrint={async () => {
                if (!habitacion) return;
                if (esEfectivo(ticket.metodoPago)) await abrirGavetaSede(habitacion.sede_id);
                await imprimirCheckIn(habitacion.sede_id, empresa ?? null, {
                  fecha: new Date(),
                  huesped: ticket.huesped,
                  habitacion: ticket.habitacion,
                  plan: ticket.plan,
                  checkIn: ticket.checkIn,
                  checkOut: ticket.checkOut,
                  total: ticket.total,
                  metodoPago: ticket.metodoPago,
                  observaciones: ticket.observaciones ?? null,
                  acompanantes: ticket.acompanantes,
                  sedeNombre: ticket.sede,
                  titulo: ticket.titulo ?? "COMPROBANTE DE INGRESO",
                });
              }}
            />
            <Button variant="outline" className="w-full no-print" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Huésped */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Datos del huésped
              </h3>
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <div>
                  <Label>DNI *</Label>
                  <Input
                    inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value)}
                    placeholder="Número de documento" className="h-12 text-lg"
                  />
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="outline" size="lg" onClick={buscarDni} disabled={lookingUp || !dni.trim()}>
                    {lookingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                    Buscar
                  </Button>
                </div>
              </div>
              {huespedId && (
                <div className="flex items-center gap-2 text-sm text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" /> Huésped existente — datos cargados
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Nombre completo *</Label>
                  <Input value={nombre} onChange={(e) => setNombre(e.target.value)} className="h-12 text-lg" />
                </div>
                <div className="sm:col-span-2">
                  <Label>Dirección</Label>
                  <Input value={direccion} onChange={(e) => setDireccion(e.target.value)} className="h-11" />
                </div>
                <div>
                  <Label>Teléfono</Label>
                  <Input value={telefono} onChange={(e) => setTelefono(e.target.value)} className="h-11" />
                </div>
                <div>
                  <Label>Correo</Label>
                  <Input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} className="h-11" />
                </div>
                <div>
                  <Label>Nacionalidad</Label>
                  <Input value={nacionalidad} onChange={(e) => setNacionalidad(e.target.value)} className="h-11" />
                </div>
              </div>
            </section>

            {/* Acompañantes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                  Acompañantes ({acompanantes.length})
                </h3>
                <Button type="button" variant="outline" size="sm" onClick={addAcomp}>
                  <Plus className="h-4 w-4" /> Agregar Acompañante
                </Button>
              </div>
              {acompanantes.map((a, i) => (
                <Card key={i}>
                  <CardContent className="p-3 grid gap-2 sm:grid-cols-[1fr_2fr_80px_auto]">
                    <Input placeholder="DNI" value={a.dni} onChange={(e) => updAcomp(i, "dni", e.target.value)} />
                    <Input placeholder="Nombre" value={a.nombre} onChange={(e) => updAcomp(i, "nombre", e.target.value)} />
                    <Input placeholder="Edad" inputMode="numeric" value={a.edad} onChange={(e) => updAcomp(i, "edad", e.target.value)} />
                    <Button type="button" variant="ghost" size="icon" onClick={() => rmAcomp(i)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </section>

            {/* Estadía */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">
                Detalles de la estadía
              </h3>

              {/* Modificadores asignados → grilla de opciones idéntica al POS */}
              {grupos.length > 0 ? (
                <div className="space-y-4">
                  {grupos.map(g => (
                    <div key={g.id} className="space-y-2">
                      <div className="text-sm font-bold uppercase tracking-wide text-primary">
                        {g.nombre}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {g.opciones.map(o => {
                          const selected = opcionId === o.id;
                          return (
                            <button
                              key={o.id}
                              type="button"
                              onClick={() => setOpcionId(o.id)}
                              className={
                                "flex items-center justify-between rounded-lg border-2 px-4 py-3 text-left transition-all active:scale-[0.98] " +
                                (selected
                                  ? "border-primary bg-primary/10 ring-2 ring-primary/40"
                                  : "border-border bg-card hover:border-primary/50")
                              }
                            >
                              <span className="font-semibold uppercase text-sm">{o.nombre}</span>
                              <span className="font-bold text-base">S/ {Number(o.precio).toFixed(2)}</span>
                            </button>
                          );
                        })}
                        {g.opciones.length === 0 && (
                          <div className="col-span-2 text-xs text-muted-foreground italic">
                            Sin opciones configuradas. Pide al administrador que agregue opciones a este modificador.
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Lock className="h-3 w-3" /> El monto se aplica automáticamente desde el modificador. El recepcionista no puede modificar precios.
                  </p>
                </div>
              ) : (
                <div className="rounded-md border border-dashed bg-muted/30 p-3 text-xs text-muted-foreground">
                  Esta habitación no tiene <strong>modificadores</strong> asignados. Usando plan legacy:
                  <div className="mt-2">
                    <Label>Plan *</Label>
                    <Select value={planId} onValueChange={setPlanId}>
                      <SelectTrigger className="h-12"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {planes.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.nombre} — S/ {Number(tarifas[p.id] ?? p.precio).toFixed(2)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div>
                <Label>Método de pago *</Label>
                <Select value={metodoPago} onValueChange={(v) => setMetodoPago(v as MetodoPago)}>
                  <SelectTrigger className={"h-12 " + (!metodoPago ? "border-amber-500 ring-1 ring-amber-500/40" : "")}>
                    <SelectValue placeholder="Elija una opción de pago..." />
                  </SelectTrigger>
                  <SelectContent>
                    {metodos.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {!metodoPago && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    Selecciona un método de pago para habilitar el botón de check-in.
                  </p>
                )}
              </div>

              {/* Consumos iniciales — se cargan a la cuenta del huésped, se cobran en check-out */}
              <Card className="border-dashed">
                <CardContent className="p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold uppercase text-muted-foreground">
                      Consumos iniciales (opcional)
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Se cobran al hacer check-out
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[1fr_90px_auto]">
                    <Select value={consumoProductoId} onValueChange={setConsumoProductoId}>
                      <SelectTrigger className="h-10">
                        <SelectValue placeholder="Seleccionar producto..." />
                      </SelectTrigger>
                      <SelectContent>
                        {productosDisponibles.length === 0 && (
                          <div className="p-3 text-sm text-muted-foreground">Sin productos con stock</div>
                        )}
                        {productosDisponibles.map(p => {
                          const yaCargado = consumosIniciales.find(c => c.producto_id === p.id)?.cantidad ?? 0;
                          const disp = p.stock - yaCargado;
                          return (
                            <SelectItem key={p.id} value={p.id} disabled={disp <= 0}>
                              {p.nombre} — S/ {Number(p.precio).toFixed(2)} (stock {disp})
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                    <Input type="number" min={1} value={consumoCantidad}
                      onChange={(e) => setConsumoCantidad(Math.max(1, Number(e.target.value)))} className="h-10" />
                    <Button type="button" variant="outline" size="sm" disabled={!consumoProductoId}
                      onClick={() => {
                        const p = productosDisponibles.find(x => x.id === consumoProductoId);
                        if (!p) return;
                        const yaCargado = consumosIniciales.find(c => c.producto_id === p.id)?.cantidad ?? 0;
                        const disp = p.stock - yaCargado;
                        if (consumoCantidad > disp) { toast.error(`Stock insuficiente (disponible: ${disp})`); return; }
                        setConsumosIniciales(prev => {
                          const ex = prev.find(c => c.producto_id === p.id);
                          if (ex) return prev.map(c => c.producto_id === p.id ? { ...c, cantidad: c.cantidad + consumoCantidad } : c);
                          return [...prev, { producto_id: p.id, nombre: p.nombre, precio: Number(p.precio), stock: p.stock, cantidad: consumoCantidad }];
                        });
                        setConsumoProductoId(""); setConsumoCantidad(1);
                      }}
                    >
                      <Plus className="h-4 w-4" /> Agregar
                    </Button>
                  </div>
                  {consumosIniciales.length > 0 && (
                    <div className="space-y-1 pt-2 border-t">
                      {consumosIniciales.map(c => (
                        <div key={c.producto_id} className="flex items-center justify-between text-sm">
                          <span>{c.cantidad}× {c.nombre}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold">S/ {(c.precio * c.cantidad).toFixed(2)}</span>
                            <Button type="button" variant="ghost" size="icon"
                              onClick={() => setConsumosIniciales(prev => prev.filter(x => x.producto_id !== c.producto_id))}>
                              <Trash2 className="h-3 w-3 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-between text-sm pt-1 border-t">
                        <span className="text-muted-foreground">Subtotal consumos pendientes</span>
                        <span className="font-bold">
                          S/ {consumosIniciales.reduce((s, c) => s + c.precio * c.cantidad, 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>


              {requiereVoucher(metodoPago) && (
                <Card className="border-primary/30 bg-primary/5">
                  <CardContent className="p-3 space-y-3">
                    <div className="text-xs font-bold uppercase text-primary">
                      Comprobante de pago ({metodoPago.toUpperCase()})
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <Label>Referencia / N° operación</Label>
                        <Input value={referenciaPago}
                          onChange={(e) => setReferenciaPago(e.target.value)}
                          placeholder="Código de la operación"
                          disabled={omitirVoucher && !referenciaPago} />
                      </div>
                      <div>
                        <Label>Captura del voucher (opcional)</Label>
                        <label className={`flex items-center gap-2 h-9 px-3 rounded-md border border-input bg-background text-sm ${omitirVoucher ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-accent"}`}>
                          <Upload className="h-4 w-4" />
                          <span className="truncate">
                            {voucherFile?.name ?? (omitirVoucher ? "Captura omitida" : "Seleccionar imagen…")}
                          </span>
                          <input type="file" accept="image/*" className="hidden"
                            disabled={omitirVoucher}
                            onChange={(e) => setVoucherFile(e.target.files?.[0] ?? null)} />
                        </label>
                      </div>
                    </div>
                    <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                      <Checkbox
                        checked={omitirVoucher}
                        onCheckedChange={(v) => {
                          const on = v === true;
                          setOmitirVoucher(on);
                          if (on) setVoucherFile(null);
                        }}
                        className="mt-0.5"
                      />
                      <span>
                        <b>No subir captura por el momento.</b> El recepcionista podrá adjuntarla más tarde
                        en la carpeta del huésped. La referencia de operación queda como respaldo.
                      </span>
                    </label>
                  </CardContent>
                </Card>
              )}

              <Card className="bg-accent/40">
                <CardContent className="p-4 grid gap-2 sm:grid-cols-3 text-sm">
                  <div><div className="text-muted-foreground text-xs">Ingreso</div><div className="font-semibold">{now.toLocaleString("es-PE", { hour12: false })}</div></div>
                  <div><div className="text-muted-foreground text-xs">Salida programada</div><div className="font-semibold">{checkOut.toLocaleString("es-PE", { hour12: false })}</div></div>
                  <div><div className="text-muted-foreground text-xs">Total a cobrar</div><div className="text-2xl font-bold text-primary">S/ {precio.toFixed(2)}</div></div>
                </CardContent>
              </Card>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">Descuento opcional (S/)</Label>
                  <Input type="number" min={0} step="0.10"
                    value={descuento || ""} placeholder="0.00"
                    onChange={(e) => setDescuento(Math.max(0, Number(e.target.value) || 0))} />
                  {Number(descuento) > 0 && (
                    <p className="text-[11px] text-emerald-600 mt-1">
                      Descuento aplicado: S/ {Number(descuento).toFixed(2)} (queda registrado en auditoría).
                    </p>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground self-end pb-2">
                  💡 Para <strong>pagos divididos</strong> (efectivo + Yape, etc.) usa el flujo de
                  Check-out o el botón Sobretiempo en la habitación.
                </div>
              </div>
              <div>
                <Label>Observaciones</Label>
                <Textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} rows={2} />
              </div>
            </section>

            <div className="flex gap-3 sticky bottom-0 bg-background pt-3 border-t">
              <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)} disabled={submitting}>
                Cancelar
              </Button>
              <Button className="flex-[2] h-12 text-base" onClick={submit} disabled={submitting || !metodoPago}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : (!metodoPago ? <Lock className="h-4 w-4" /> : null)}
                {!metodoPago ? "Elige un método de pago para continuar" : "Confirmar Ingreso y Ocupar Habitación"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
