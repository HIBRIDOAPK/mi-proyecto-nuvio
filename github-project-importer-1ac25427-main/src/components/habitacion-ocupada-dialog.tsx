// Modal informativo para una habitación OCUPADA: muestra al huésped activo,
// rango de estadía con contador, desglose de pagos y acciones rápidas:
//  - Cargar consumo
//  - Cobrar SOBRETIEMPO (extra independiente, registra venta + caja)
//  - CAMBIAR DE HABITACIÓN (arrastra estadía, consumos y datos al nuevo cuarto)
//  - Proceder al check-out
// No se borra historial: el cambio de habitación actualiza la estadía y
// libera la habitación origen según el motivo elegido.

import { useEffect, useMemo, useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import {
  Loader2, User, IdCard, LogOut, Clock, Calendar, CreditCard, Receipt,
  Coffee, AlarmClockPlus, ArrowRightLeft,
} from "lucide-react";
import { toast } from "sonner";
import { PaymentSplitInput, metodoDominante, isPagoCuadrado, type PagoLinea } from "@/components/payment-split-input";
import { insertPagos } from "@/lib/pagos";
import { ensureTurnoAbierto } from "@/lib/turno-guard";
import { registrarAuditoria } from "@/lib/turnos";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  habitacion: { id: string; numero: string; sede_id: string } | null;
}

interface EstadiaActiva {
  id: string;
  check_in: string;
  check_out_esperado: string;
  total: number;
  metodo_pago: string;
  estado: string;
  referencia_pago: string | null;
  huespedes: { nombre: string; dni: string; telefono: string | null } | null;
  planes: { nombre: string; horas: number } | null;
}
interface HabLibre { id: string; numero: string; tipo: string; }

function diffParts(targetMs: number, nowMs: number) {
  const diff = targetMs - nowMs;
  const sign = diff < 0 ? "-" : "";
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 3_600_000);
  const m = Math.floor((abs % 3_600_000) / 60_000);
  const s = Math.floor((abs % 60_000) / 1000);
  return `${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function HabitacionOcupadaDialog({ open, onOpenChange, habitacion }: Props) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [forcing, setForcing] = useState(false);
  const [estadia, setEstadia] = useState<EstadiaActiva | null>(null);
  const [now, setNow] = useState(Date.now());

  // Diálogos secundarios
  const [openSobre, setOpenSobre] = useState(false);
  const [openCambio, setOpenCambio] = useState(false);

  useEffect(() => {
    if (!open || !habitacion) return;
    let cancelled = false;
    setLoading(true);
    setEstadia(null);
    (async () => {
      const { data } = await supabase
        .from("estadias")
        .select(`id,check_in,check_out_esperado,total,metodo_pago,estado,referencia_pago,
                 huespedes(nombre,dni,telefono),
                 planes(nombre,horas)`)
        .eq("habitacion_id", habitacion.id)
        .eq("estado", "activa")
        .order("check_in", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) {
        setEstadia(data as unknown as EstadiaActiva | null);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, habitacion]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open]);

  const restante = useMemo(() => {
    if (!estadia) return "—";
    return diffParts(new Date(estadia.check_out_esperado).getTime(), now);
  }, [estadia, now]);

  const vencido = estadia ? new Date(estadia.check_out_esperado).getTime() < now : false;

  const irACheckout = () => {
    onOpenChange(false);
    navigate({ to: "/check-out" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between gap-3">
            <span>Habitación {habitacion?.numero}</span>
            <Badge variant={vencido ? "destructive" : "secondary"}>OCUPADA</Badge>
          </DialogTitle>
          <DialogDescription>
            Estadía activa — para liberar la habitación debes completar el check-out.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : !estadia ? (
          <div className="py-6 text-center space-y-4">
            <div className="text-sm text-muted-foreground">
              No se encontró una estadía activa para esta habitación.
            </div>
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-left">
              La habitación quedó marcada como <b>ocupada</b> pero sin estadía vinculada.
              Puedes liberarla manualmente para destrabarla. No se modifica ningún historial.
            </div>
            <Button
              variant="destructive"
              className="w-full gap-2"
              disabled={forcing}
              onClick={async () => {
                if (!habitacion) return;
                setForcing(true);
                const { error } = await supabase.from("habitaciones")
                  .update({ estado: "limpieza" }).eq("id", habitacion.id);
                setForcing(false);
                if (error) { toast.error(error.message); return; }
                toast.success(`Habitación ${habitacion.numero} liberada → Limpieza`);
                onOpenChange(false);
              }}
            >
              {forcing ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
              Liberar Habitación (Forzar Limpieza)
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <User className="h-4 w-4 text-primary" />
                {estadia.huespedes?.nombre ?? "—"}
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <IdCard className="h-4 w-4" /> DNI/CE: {estadia.huespedes?.dni ?? "—"}
                {estadia.huespedes?.telefono && <span className="ml-2">• {estadia.huespedes.telefono}</span>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Calendar className="h-3.5 w-3.5" /> Ingreso</div>
                <div className="font-medium mt-1">{new Date(estadia.check_in).toLocaleString("es-PE")}</div>
              </div>
              <div className="rounded-lg border p-3">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Calendar className="h-3.5 w-3.5" /> Salida prog.</div>
                <div className="font-medium mt-1">{new Date(estadia.check_out_esperado).toLocaleString("es-PE")}</div>
              </div>
            </div>

            <div className={`rounded-lg border p-3 flex items-center justify-between ${vencido ? "border-destructive bg-destructive/5" : ""}`}>
              <div className="flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4" />
                <span className="text-muted-foreground">{vencido ? "Tiempo excedido" : "Tiempo restante"}</span>
              </div>
              <div className={`font-mono text-lg font-bold tabular-nums ${vencido ? "text-destructive" : ""}`}>
                {restante}
              </div>
            </div>

            <div className="rounded-lg border p-3 space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground"><Receipt className="h-3.5 w-3.5" /> Plan</span>
                <span className="font-medium">{estadia.planes?.nombre ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground"><CreditCard className="h-3.5 w-3.5" /> Método de pago</span>
                <span className="font-medium uppercase">{estadia.metodo_pago}</span>
              </div>
              {estadia.referencia_pago && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Referencia</span>
                  <span className="font-mono text-xs">{estadia.referencia_pago}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2 border-t mt-2">
                <span className="font-semibold">Total cobrado</span>
                <span className="font-bold text-lg">S/ {Number(estadia.total).toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="gap-2"
                onClick={() => setOpenSobre(true)}>
                <AlarmClockPlus className="h-4 w-4" /> Sobretiempo
              </Button>
              <Button variant="outline" size="sm" className="gap-2"
                onClick={() => setOpenCambio(true)}>
                <ArrowRightLeft className="h-4 w-4" /> Cambiar Habitación
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2 flex-wrap">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cerrar</Button>
          <Button variant="secondary" onClick={() => { onOpenChange(false); navigate({ to: "/consumos" }); }}
            disabled={!estadia} className="gap-2">
            <Coffee className="h-4 w-4" /> Cargar Consumo
          </Button>
          <Button onClick={irACheckout} disabled={!estadia} className="gap-2">
            <LogOut className="h-4 w-4" /> Proceder al Check-out
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Sobretiempo express */}
      {estadia && habitacion && (
        <SobretiempoDialog
          open={openSobre}
          onOpenChange={setOpenSobre}
          sedeId={habitacion.sede_id}
          estadiaId={estadia.id}
          habitacionNumero={habitacion.numero}
          totalActual={Number(estadia.total)}
          onDone={() => {
            setOpenSobre(false);
            onOpenChange(false);
          }}
        />
      )}

      {/* Cambio de habitación */}
      {estadia && habitacion && (
        <CambioHabitacionDialog
          open={openCambio}
          onOpenChange={setOpenCambio}
          sedeId={habitacion.sede_id}
          estadiaId={estadia.id}
          habitacionOrigen={habitacion}
          onDone={() => {
            setOpenCambio(false);
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

// ─────────────────────── Sobretiempo ───────────────────────
function SobretiempoDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void;
  sedeId: string; estadiaId: string; habitacionNumero: string;
  totalActual: number; onDone: () => void;
}) {
  const [monto, setMonto] = useState<number>(0);
  const [pagos, setPagos] = useState<PagoLinea[]>([]);
  const [descuento, setDescuento] = useState<number>(0);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (props.open) { setMonto(0); setPagos([]); setDescuento(0); setMotivo(""); }
  }, [props.open]);

  const neto = Math.max(0, monto - descuento);

  const procesar = async () => {
    if (monto <= 0) { toast.error("Ingresa un monto mayor a 0"); return; }
    if (!isPagoCuadrado(pagos, neto)) { toast.error("El pago no cuadra con el neto"); return; }
    if (!(await ensureTurnoAbierto(props.sedeId))) return;

    setEnviando(true);
    try {
      const metodo = metodoDominante(pagos);
      // Crear "venta" tipo sobretiempo vinculada a la estadía (no toca el total original).
      const { data: venta, error: vErr } = await supabase.from("ventas").insert({
        sede_id: props.sedeId, estadia_id: props.estadiaId,
        total: neto, descuento, metodo_pago: metodo, estado: "pagado",
        origen: "sobretiempo",
        notas: `Sobretiempo Hab ${props.habitacionNumero}${motivo ? ` — ${motivo}` : ""}`,
      } as never).select("id").single();
      if (vErr) throw vErr;

      await insertPagos({ sedeId: props.sedeId, ventaId: venta.id, pagos });

      await supabase.from("caja").insert({
        sede_id: props.sedeId, tipo: "ingreso", monto: neto,
        observaciones: `Sobretiempo Hab ${props.habitacionNumero} — ${metodo.toUpperCase()}`,
      } as never);

      await registrarAuditoria("estadia_sobretiempo", "estadias", props.estadiaId, {
        monto, descuento, neto, motivo, venta_id: venta.id,
      });

      toast.success(`✅ Sobretiempo cobrado · S/ ${neto.toFixed(2)}`);
      props.onDone();
    } catch (e: any) {
      toast.error(e.message ?? "Error al cobrar sobretiempo");
    } finally { setEnviando(false); }
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlarmClockPlus className="h-5 w-5" /> Sobretiempo Hab {props.habitacionNumero}
          </DialogTitle>
          <DialogDescription>
            Registra un cargo extra por tiempo adicional. Se suma al turno actual sin
            modificar el cobro original del check-in.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Monto extra (S/) *</Label>
            <Input type="number" step="0.50" min={0} value={monto || ""}
              onChange={(e) => setMonto(Math.max(0, Number(e.target.value) || 0))}
              autoFocus className="text-lg" />
          </div>
          <div>
            <Label>Motivo (opcional)</Label>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)}
              placeholder="ej. 2 horas extra" />
          </div>
          {monto > 0 && (
            <PaymentSplitInput totalBruto={monto} pagos={pagos} onPagosChange={setPagos}
              descuento={descuento} onDescuentoChange={setDescuento} />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={enviando}>Cancelar</Button>
          <Button onClick={procesar} disabled={enviando || monto <= 0}>
            {enviando ? "Procesando..." : `Cobrar S/ ${neto.toFixed(2)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────── Cambio de Habitación ───────────────────────
function CambioHabitacionDialog(props: {
  open: boolean; onOpenChange: (o: boolean) => void;
  sedeId: string; estadiaId: string;
  habitacionOrigen: { id: string; numero: string; sede_id: string };
  onDone: () => void;
}) {
  const [libres, setLibres] = useState<HabLibre[]>([]);
  const [destino, setDestino] = useState<string>("");
  const [motivo, setMotivo] = useState<string>("");
  const [estadoOrigen, setEstadoOrigen] = useState<"limpieza" | "mantenimiento">("limpieza");
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!props.open) return;
    setDestino(""); setMotivo(""); setEstadoOrigen("limpieza");
    setCargando(true);
    (async () => {
      const { data } = await supabase.from("habitaciones")
        .select("id,numero,tipo")
        .eq("sede_id", props.sedeId)
        .eq("estado", "libre")
        .neq("id", props.habitacionOrigen.id)
        .order("numero");
      setLibres((data ?? []) as HabLibre[]);
      setCargando(false);
    })();
  }, [props.open, props.sedeId, props.habitacionOrigen.id]);

  const procesar = async () => {
    if (!destino) { toast.error("Selecciona la habitación destino"); return; }
    setEnviando(true);
    try {
      const destinoHab = libres.find(h => h.id === destino);
      // 1) Estadía pasa a la nueva habitación (consumos/ventas/pagos quedan
      //    vinculados por estadia_id, así que se mueven automáticamente).
      const { error: eErr } = await supabase.from("estadias")
        .update({ habitacion_id: destino })
        .eq("id", props.estadiaId);
      if (eErr) throw eErr;
      // 2) Habitación destino → ocupada
      const { error: dErr } = await supabase.from("habitaciones")
        .update({ estado: "ocupada" }).eq("id", destino);
      if (dErr) throw dErr;
      // 3) Habitación origen → según motivo
      const { error: oErr } = await supabase.from("habitaciones")
        .update({ estado: estadoOrigen }).eq("id", props.habitacionOrigen.id);
      if (oErr) throw oErr;
      // 4) Si pasa a limpieza, crear orden pendiente
      if (estadoOrigen === "limpieza") {
        await supabase.from("limpiezas").insert({
          habitacion_id: props.habitacionOrigen.id, estado: "pendiente",
        } as never);
      }
      // 5) Auditoría (no se borra historial)
      await registrarAuditoria("estadia_cambio_habitacion", "estadias", props.estadiaId, {
        origen_id: props.habitacionOrigen.id,
        origen_numero: props.habitacionOrigen.numero,
        destino_id: destino,
        destino_numero: destinoHab?.numero ?? null,
        motivo, estado_origen: estadoOrigen,
      });
      toast.success(`✅ Estadía movida a Hab ${destinoHab?.numero} — consumos y datos preservados`);
      props.onDone();
    } catch (e: any) {
      toast.error(e.message ?? "Error al cambiar de habitación");
    } finally { setEnviando(false); }
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5" /> Cambiar Habitación
          </DialogTitle>
          <DialogDescription>
            Mueve al huésped a otra habitación libre. Toda su cuenta, consumos y
            datos de registro se trasladan al nuevo cuarto.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border p-3 text-sm bg-muted/30">
            <span className="text-muted-foreground">Desde</span>{" "}
            <strong>Hab {props.habitacionOrigen.numero}</strong>
          </div>
          <div>
            <Label>Habitación destino *</Label>
            {cargando ? (
              <div className="h-10 flex items-center text-sm text-muted-foreground">Cargando libres…</div>
            ) : !libres.length ? (
              <div className="text-sm text-destructive py-2">No hay habitaciones libres en esta sede.</div>
            ) : (
              <Select value={destino} onValueChange={setDestino}>
                <SelectTrigger><SelectValue placeholder="Selecciona habitación libre..." /></SelectTrigger>
                <SelectContent>
                  {libres.map(h => (
                    <SelectItem key={h.id} value={h.id}>Hab {h.numero} — {h.tipo}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div>
            <Label>Motivo del cambio (opcional)</Label>
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)}
              placeholder="ej. avería del aire acondicionado" />
          </div>
          <div>
            <Label>Estado de la habitación origen *</Label>
            <Select value={estadoOrigen} onValueChange={(v) => setEstadoOrigen(v as "limpieza" | "mantenimiento")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="limpieza">Pasa a Limpieza</SelectItem>
                <SelectItem value="mantenimiento">Bloquear en Mantenimiento (avería)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)} disabled={enviando}>Cancelar</Button>
          <Button onClick={procesar} disabled={enviando || !destino}>
            {enviando ? "Moviendo..." : "Confirmar cambio"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
