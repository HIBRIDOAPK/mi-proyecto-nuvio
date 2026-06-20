import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BedDouble, ShoppingBag, Phone, CheckCircle2, XCircle, RefreshCw,
  Link2, Copy, Check, Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/pedidos-web")({
  component: PedidosWeb,
});

type Reserva = {
  id: string; created_at: string; cliente_nombre: string | null;
  cliente_telefono: string | null; cliente_dni: string | null;
  observaciones: string | null; estado: string;
  habitacion_id: string | null;
  habitaciones: { numero: string } | null;
  modificador_opciones: { nombre: string; precio: number; horas: number | null } | null;
};
type Venta = {
  id: string; created_at: string; total: number; estado: string;
  cliente_nombre: string | null; cliente_telefono: string | null; notas: string | null;
  detalle_ventas: Array<{ cantidad: number; subtotal: number; productos: { nombre: string } | null }>;
};
type Sede = { id: string; nombre: string; slug: string | null; portal_activo: boolean | null };

// Subtle electronic ping using Web Audio API
function playPing() {
  try {
    const Ctx = (window.AudioContext || (window as any).webkitAudioContext);
    if (!Ctx) return;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch {}
}

function PedidosWeb() {
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sedeId, setSedeId] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const [openReserva, setOpenReserva] = useState<Reserva | null>(null);
  const [openVenta, setOpenVenta] = useState<Venta | null>(null);

  // Track ids we've already seen to detect inserts via realtime
  const seenR = useRef<Set<string>>(new Set());
  const seenV = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  const load = async () => {
    setLoading(true);
    const [r, v] = await Promise.all([
      supabase.from("reservas")
        .select("id, created_at, cliente_nombre, cliente_telefono, cliente_dni, observaciones, estado, habitacion_id, habitaciones(numero), modificador_opciones(nombre, precio, horas)")
        .eq("origen", "web").order("created_at", { ascending: false }).limit(100),
      supabase.from("ventas")
        .select("id, created_at, total, estado, cliente_nombre, cliente_telefono, notas, detalle_ventas(cantidad, subtotal, productos(nombre))")
        .eq("origen", "web").order("created_at", { ascending: false }).limit(100),
    ]);
    const rData = (r.data as unknown as Reserva[]) ?? [];
    const vData = (v.data as unknown as Venta[]) ?? [];

    if (initialized.current) {
      const newR = rData.some((x) => !seenR.current.has(x.id));
      const newV = vData.some((x) => !seenV.current.has(x.id));
      if (newR || newV) {
        playPing();
        toast.success("Nuevo pedido web recibido", { description: "Revisa la lista de pendientes." });
      }
    }
    seenR.current = new Set(rData.map((x) => x.id));
    seenV.current = new Set(vData.map((x) => x.id));
    initialized.current = true;

    setReservas(rData);
    setVentas(vData);
    setLoading(false);
  };

  const loadSedes = async () => {
    const { data } = await supabase.from("sedes")
      .select("id, nombre, slug, portal_activo")
      .eq("activo", true).order("nombre");
    const list = (data ?? []) as Sede[];
    setSedes(list);
    if (list.length && !sedeId) setSedeId(list[0].id);
  };

  useEffect(() => {
    loadSedes();
    load();
    const ch = supabase
      .channel("pedidos-web-page")
      .on("postgres_changes", { event: "*", schema: "public", table: "reservas", filter: "origen=eq.web" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "ventas", filter: "origen=eq.web" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sedeSel = sedes.find((s) => s.id === sedeId);
  const portalUrl = sedeSel?.slug
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/p/${sedeSel.slug}`
    : "";

  const copyLink = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      toast.success("Enlace copiado");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  const aprobarReserva = async (r: Reserva) => {
    const { error } = await supabase.from("reservas").update({ estado: "confirmada" }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    if (r.habitacion_id) {
      await supabase.from("habitaciones").update({ estado: "ocupada" }).eq("id", r.habitacion_id);
    }
    toast.success("Reserva confirmada y habitación asignada");
    setOpenReserva(null);
    setTimeout(() => window.print(), 200);
  };
  const rechazarReserva = async (id: string) => {
    const { error } = await supabase.from("reservas").update({ estado: "cancelada" }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Reserva rechazada"); setOpenReserva(null); }
  };
  const cambiarEstadoVenta = async (id: string, estado: string) => {
    const { error } = await supabase.from("ventas").update({ estado }).eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success(estado === "pagado" ? "Pedido aprobado" : "Pedido rechazado");
      setOpenVenta(null);
      if (estado === "pagado") setTimeout(() => window.print(), 200);
    }
  };

  const pendientesR = reservas.filter((r) => r.estado === "pendiente");
  const pendientesV = ventas.filter((v) => v.estado === "pendiente");

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Pedidos Web</h1>
          <p className="text-muted-foreground">Pre-reservas y pedidos enviados desde el portal público</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Actualizar
        </Button>
      </div>

      {/* Public Portal Link banner */}
      <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background shadow-sm backdrop-blur">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-primary" />
            Enlace de tu Portal Público
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Comparte este enlace en tu página web, redes sociales o WhatsApp para que tus clientes hagan reservas y pedidos al instante.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            {sedes.length > 1 && (
              <Select value={sedeId} onValueChange={setSedeId}>
                <SelectTrigger className="sm:w-56"><SelectValue placeholder="Sede" /></SelectTrigger>
                <SelectContent>
                  {sedes.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Input readOnly value={portalUrl || "Configura un slug en Sedes para generar el enlace"} className="font-mono text-sm bg-muted/40" />
            <Button onClick={copyLink} disabled={!portalUrl} className="shrink-0">
              {copied ? <Check className="h-4 w-4 mr-2" /> : <Copy className="h-4 w-4 mr-2" />}
              {copied ? "Copiado" : "Copiar Enlace"}
            </Button>
          </div>
          {sedeSel && !sedeSel.portal_activo && (
            <p className="text-xs text-amber-600">El portal de esta sede está desactivado. Actívalo en Configuración → Sedes.</p>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="font-semibold flex items-center gap-2">
          <BedDouble className="h-4 w-4 text-emerald-600" />
          Pre-reservas pendientes <Badge variant="secondary">{pendientesR.length}</Badge>
        </h2>
        {pendientesR.length === 0 && <p className="text-sm text-muted-foreground">Sin pendientes.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {pendientesR.map((r) => (
            <Card key={r.id} onClick={() => setOpenReserva(r)} className="cursor-pointer transition hover:shadow-md hover:border-primary/40">
              <CardHeader className="pb-2">
                <div className="flex justify-between">
                  <CardTitle className="text-base">{r.cliente_nombre} · Hab. {r.habitaciones?.numero ?? "—"}</CardTitle>
                  <Badge>{new Date(r.created_at).toLocaleString()}</Badge>
                </div>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                {r.cliente_telefono && (
                  <div className="flex items-center gap-1 text-primary">
                    <Phone className="h-3 w-3" />{r.cliente_telefono}
                  </div>
                )}
                {r.cliente_dni && <div className="text-muted-foreground">DNI: {r.cliente_dni}</div>}
                {r.modificador_opciones && (
                  <div>Plan: <span className="font-medium">{r.modificador_opciones.nombre}</span> · S/ {Number(r.modificador_opciones.precio).toFixed(2)}</div>
                )}
                {r.observaciones && <div className="text-muted-foreground italic">"{r.observaciones}"</div>}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-amber-600" />
          Pedidos pendientes <Badge variant="secondary">{pendientesV.length}</Badge>
        </h2>
        {pendientesV.length === 0 && <p className="text-sm text-muted-foreground">Sin pendientes.</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {pendientesV.map((v) => (
            <Card key={v.id} onClick={() => setOpenVenta(v)} className="cursor-pointer transition hover:shadow-md hover:border-primary/40">
              <CardHeader className="pb-2">
                <div className="flex justify-between">
                  <CardTitle className="text-base">{v.cliente_nombre} · S/ {Number(v.total).toFixed(2)}</CardTitle>
                  <Badge>{new Date(v.created_at).toLocaleString()}</Badge>
                </div>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                {v.cliente_telefono && (
                  <div className="flex items-center gap-1 text-primary">
                    <Phone className="h-3 w-3" />{v.cliente_telefono}
                  </div>
                )}
                <ul className="text-muted-foreground list-disc pl-4">
                  {v.detalle_ventas.map((d, i) => (
                    <li key={i}>{d.cantidad}× {d.productos?.nombre ?? "—"} · S/ {Number(d.subtotal).toFixed(2)}</li>
                  ))}
                </ul>
                {v.notas && <div className="italic">"{v.notas}"</div>}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        <Link to="/" className="underline">Volver al inicio</Link>
      </p>

      {/* Reserva approval dialog */}
      <Dialog open={!!openReserva} onOpenChange={(o) => !o && setOpenReserva(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pre-reserva web</DialogTitle>
            <DialogDescription>Revisa y decide la acción para este pedido.</DialogDescription>
          </DialogHeader>
          {openReserva && (
            <div className="space-y-2 text-sm">
              <div><span className="text-muted-foreground">Cliente:</span> <span className="font-medium">{openReserva.cliente_nombre}</span></div>
              {openReserva.cliente_telefono && (
                <a href={`tel:${openReserva.cliente_telefono}`} className="flex items-center gap-1 text-primary">
                  <Phone className="h-3 w-3" />{openReserva.cliente_telefono}
                </a>
              )}
              {openReserva.cliente_dni && <div><span className="text-muted-foreground">DNI:</span> {openReserva.cliente_dni}</div>}
              <div><span className="text-muted-foreground">Habitación:</span> <span className="font-medium">{openReserva.habitaciones?.numero ?? "—"}</span></div>
              {openReserva.modificador_opciones && (
                <div><span className="text-muted-foreground">Plan:</span> {openReserva.modificador_opciones.nombre} · S/ {Number(openReserva.modificador_opciones.precio).toFixed(2)}</div>
              )}
              {openReserva.observaciones && <div className="italic">"{openReserva.observaciones}"</div>}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => openReserva && rechazarReserva(openReserva.id)}>
              <XCircle className="h-4 w-4 mr-1" /> Rechazar Pedido
            </Button>
            <Button onClick={() => openReserva && aprobarReserva(openReserva)}>
              <CheckCircle2 className="h-4 w-4 mr-1" /> Aceptar y Asignar Habitación
              <Printer className="h-3 w-3 ml-2 opacity-70" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Venta approval dialog */}
      <Dialog open={!!openVenta} onOpenChange={(o) => !o && setOpenVenta(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pedido web</DialogTitle>
            <DialogDescription>Revisa y decide la acción para este pedido.</DialogDescription>
          </DialogHeader>
          {openVenta && (
            <div className="space-y-2 text-sm">
              <div><span className="text-muted-foreground">Cliente:</span> <span className="font-medium">{openVenta.cliente_nombre}</span></div>
              {openVenta.cliente_telefono && (
                <a href={`tel:${openVenta.cliente_telefono}`} className="flex items-center gap-1 text-primary">
                  <Phone className="h-3 w-3" />{openVenta.cliente_telefono}
                </a>
              )}
              <ul className="text-muted-foreground list-disc pl-4">
                {openVenta.detalle_ventas.map((d, i) => (
                  <li key={i}>{d.cantidad}× {d.productos?.nombre ?? "—"} · S/ {Number(d.subtotal).toFixed(2)}</li>
                ))}
              </ul>
              <div className="font-semibold">Total: S/ {Number(openVenta.total).toFixed(2)}</div>
              {openVenta.notas && <div className="italic">"{openVenta.notas}"</div>}
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => openVenta && cambiarEstadoVenta(openVenta.id, "cancelado")}>
              <XCircle className="h-4 w-4 mr-1" /> Rechazar Pedido
            </Button>
            <Button onClick={() => openVenta && cambiarEstadoVenta(openVenta.id, "pagado")}>
              <CheckCircle2 className="h-4 w-4 mr-1" /> Aprobar e Imprimir
              <Printer className="h-3 w-3 ml-2 opacity-70" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
