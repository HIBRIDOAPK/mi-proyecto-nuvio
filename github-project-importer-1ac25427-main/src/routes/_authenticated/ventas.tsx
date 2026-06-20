import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Printer, Ban, Eye } from "lucide-react";
import { toast } from "sonner";
import { CheckInTicket, type TicketData } from "@/components/check-in-ticket";
import { registrarAuditoria } from "@/lib/turnos";
import { PrintService } from "@/lib/qz-print-service";
import { abrirGavetaSede, esEfectivo, getPrincipalImpresora } from "@/lib/print-helpers";
import { useEmpresa } from "@/lib/empresa";
import { useAuth, hasRole } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/ventas")({
  head: () => ({ meta: [{ title: "Ventas — Nuvio-VelTaf" }] }),
  component: VentasPage,
});

interface Estadia {
  id: string; sede_id: string; check_in: string; check_out_real: string | null;
  check_out_esperado: string; total: number; metodo_pago: string;
  estado: string; observaciones: string | null;
  habitaciones: { numero: string } | null;
  sedes: { nombre: string } | null;
  huespedes: { nombre: string; dni: string; direccion: string | null } | null;
  planes: { nombre: string } | null;
}

interface Venta {
  id: string;
  fecha: string;
  total: number;
  metodo_pago: string;
  estado: string;
  origen: string;
  cliente_nombre: string | null;
  cliente_dni: string | null;
  motivo_anulacion: string | null;
  anulado_en: string | null;
  sedes: { nombre: string } | null;
}

function VentasPage() {
  const { empresa } = useEmpresa();
  const { roles } = useAuth();
  const puedeAnularFinalizada = hasRole(roles, "admin", "super_admin", "supervisor");
  const [items, setItems] = useState<Estadia[]>([]);
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [ticketSource, setTicketSource] = useState<Estadia | null>(null);
  const [anular, setAnular] = useState<Venta | null>(null);
  const [anularEstadia, setAnularEstadia] = useState<Estadia | null>(null);
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [estadiasRes, ventasRes] = await Promise.all([
      supabase.from("estadias")
        .select(`id,sede_id,check_in,check_out_real,check_out_esperado,total,metodo_pago,estado,observaciones,
          habitaciones(numero), sedes(nombre), huespedes(nombre,dni,direccion), planes(nombre)`)
        .order("check_in", { ascending: false }).limit(200),
      supabase.from("ventas")
        .select(`id,fecha,total,metodo_pago,estado,origen,cliente_nombre,cliente_dni,
          motivo_anulacion,anulado_en,sedes(nombre)`)
        .order("fecha", { ascending: false }).limit(200),
    ]);
    setItems((estadiasRes.data ?? []) as never);
    setVentas((ventasRes.data ?? []) as never);
  };
  useEffect(() => { load(); }, []);

  // QZ Tray: se inicializa silenciosamente al entrar a Ventas
  useEffect(() => { PrintService.init().catch(() => {}); }, []);

  const reimprimir = (e: Estadia) => {
    setTicketSource(e);
    setTicket({
      sede: e.sedes?.nombre ?? "—",
      habitacion: e.habitaciones?.numero ?? "—",
      huesped: {
        nombre: e.huespedes?.nombre ?? "—",
        dni: e.huespedes?.dni ?? "—",
        direccion: e.huespedes?.direccion ?? null,
      },
      plan: e.planes?.nombre ?? "—",
      checkIn: new Date(e.check_in),
      checkOut: new Date(e.check_out_real ?? e.check_out_esperado),
      total: Number(e.total),
      metodoPago: e.metodo_pago,
      titulo: e.estado === "finalizada" ? "COMPROBANTE DE SALIDA" : "COMPROBANTE DE INGRESO",
      empresa: empresa ?? null,
    });
  };

  // Impresión directa silenciosa vía QZ Tray (impresora principal de la sede)
  // + apertura automática de gaveta si el pago fue en efectivo.
  const imprimirDirecto = async (e: Estadia) => {
    const imp = await getPrincipalImpresora(e.sede_id);
    if (esEfectivo(e.metodo_pago)) await abrirGavetaSede(e.sede_id);

    const res = await PrintService.printCheckIn(
      imp?.nombre ?? null,
      empresa ?? null,
      {
        fecha: new Date(),
        huesped: {
          nombre: e.huespedes?.nombre ?? "—",
          dni: e.huespedes?.dni ?? "—",
          direccion: e.huespedes?.direccion ?? null,
        },
        habitacion: e.habitaciones?.numero ?? "—",
        plan: e.planes?.nombre ?? "—",
        checkIn: new Date(e.check_in),
        checkOut: new Date(e.check_out_real ?? e.check_out_esperado),
        total: Number(e.total),
        metodoPago: e.metodo_pago,
        observaciones: e.observaciones,
        sedeNombre: e.sedes?.nombre ?? null,
        titulo: e.estado === "finalizada" ? "COMPROBANTE DE SALIDA" : "COMPROBANTE DE INGRESO",
      },
      { cut: imp?.comando_corte },
    );

    if (!imp) toast.warning("Sin impresora principal: usando ventana del navegador. Configura una en /impresoras.");
    else if (res.metodo === "fallback") toast.warning("QZ Tray no disponible. Se imprimió desde el navegador.");
    else toast.success("Ticket enviado a " + imp.nombre);

    await registrarAuditoria("venta_imprimir", "estadias", e.id, {
      impresora: imp?.nombre ?? null, metodo: res.metodo, cut: imp?.comando_corte ?? "GS_V_A_0",
    });
  };



  const confirmarAnulacion = async () => {
    if (!anular) return;
    const m = motivo.trim();
    if (m.length < 5) return toast.error("El motivo debe tener al menos 5 caracteres.");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();

      // 1. Marcar venta como anulada
      const { error } = await supabase
        .from("ventas")
        .update({
          estado: "anulada",
          motivo_anulacion: m,
          anulado_por: u.user?.id ?? null,
          anulado_en: new Date().toISOString(),
        })
        .eq("id", anular.id);
      if (error) throw error;

      // 2. Revertir impacto en caja (movimiento compensatorio)
      const ventaSedeRes = await supabase.from("ventas")
        .select("sede_id,total").eq("id", anular.id).single();
      if (ventaSedeRes.data) {
        await supabase.from("caja").insert({
          sede_id: ventaSedeRes.data.sede_id,
          usuario_id: u.user?.id ?? null,
          tipo: "egreso",
          monto: Number(ventaSedeRes.data.total),
          observaciones: `Anulación venta ${anular.id.slice(0, 8)} — ${m}`,
        });
      }

      // 3. Revertir inventario (devolver stock de cada producto)
      const { data: detalles } = await supabase
        .from("detalle_ventas")
        .select("producto_id,cantidad")
        .eq("venta_id", anular.id);
      for (const d of (detalles ?? []) as { producto_id: string; cantidad: number }[]) {
        const { data: prod } = await supabase.from("productos")
          .select("stock").eq("id", d.producto_id).maybeSingle();
        if (prod) {
          await supabase.from("productos")
            .update({ stock: Number(prod.stock) + Number(d.cantidad) })
            .eq("id", d.producto_id);
          await supabase.from("inventario_movimientos").insert({
            producto_id: d.producto_id,
            tipo: "entrada",
            cantidad: d.cantidad,
            observaciones: `Reverso anulación venta ${anular.id.slice(0, 8)}`,
            usuario_id: u.user?.id ?? null,
          });
        }
      }

      // 4. Auditoría
      await registrarAuditoria("venta_anular", "ventas", anular.id, {
        motivo: m,
        total: anular.total,
        productos_revertidos: detalles?.length ?? 0,
      });

      toast.success("Venta anulada, caja e inventario revertidos");
      setAnular(null);
      setMotivo("");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo anular");
    } finally {
      setSaving(false);
    }
  };

  const confirmarAnulacionEstadia = async () => {
    if (!anularEstadia) return;
    const m = motivo.trim();
    if (m.length < 5) return toast.error("El motivo debe tener al menos 5 caracteres.");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const obsPrev = anularEstadia.observaciones ?? "";
      const { error } = await supabase
        .from("estadias")
        .update({
          estado: "cancelada",
          observaciones: `${obsPrev}\n[ANULADA ${new Date().toISOString()}] ${m}`.trim(),
        })
        .eq("id", anularEstadia.id);
      if (error) throw error;

      // Reverso en caja
      if (Number(anularEstadia.total) > 0) {
        await supabase.from("caja").insert({
          sede_id: anularEstadia.sede_id,
          usuario_id: u.user?.id ?? null,
          tipo: "egreso",
          monto: Number(anularEstadia.total),
          observaciones: `Anulación estadía ${anularEstadia.id.slice(0, 8)} — ${m}`,
        });
      }

      await registrarAuditoria("estadia_anular", "estadias", anularEstadia.id, {
        motivo: m,
        total: anularEstadia.total,
      });

      toast.success("Estadía anulada y caja revertida");
      setAnularEstadia(null);
      setMotivo("");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo anular");
    } finally {
      setSaving(false);
    }
  };

  const estadoBadge = (estado: string) => {
    if (estado === "anulada" || estado === "cancelada") return <Badge variant="destructive">ANULADA</Badge>;
    if (estado === "pagado" || estado === "finalizada")
      return <Badge variant="default" className="capitalize text-xs">{estado}</Badge>;
    return <Badge variant="secondary" className="capitalize text-xs">{estado}</Badge>;
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Ventas</h1>
        <p className="text-muted-foreground">Historial de boletas y comprobantes</p>
      </div>

      {ventas.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Ventas de productos ({ventas.length})</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Pago</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Motivo anulación</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Acción</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ventas.map((v) => (
                  <TableRow key={v.id} className={v.estado === "anulada" ? "opacity-60 line-through bg-destructive/5" : ""}>
                    <TableCell className="text-xs">{new Date(v.fecha).toLocaleString("es-PE")}</TableCell>
                    <TableCell>
                      <div className="font-semibold">{v.cliente_nombre ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">{v.cliente_dni ?? ""}</div>
                    </TableCell>
                    <TableCell className="uppercase text-xs">{v.metodo_pago}</TableCell>
                    <TableCell>{estadoBadge(v.estado)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground max-w-[200px] truncate">
                      {v.motivo_anulacion ?? ""}
                    </TableCell>
                    <TableCell className="text-right font-semibold">S/ {Number(v.total).toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {v.estado !== "anulada" && (
                        <Button size="sm" variant="destructive" onClick={() => setAnular(v)}>
                          <Ban className="h-3 w-3 mr-1" /> Anular
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Tickets de estadía ({items.length})</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Huésped</TableHead>
                <TableHead>Hab</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Pago</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Acción</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map(e => {
                const anulada = e.estado === "cancelada" || e.estado === "anulada";
                return (
                <TableRow key={e.id} className={anulada ? "opacity-60 line-through bg-destructive/5" : ""}>
                  <TableCell className="text-xs">{new Date(e.check_in).toLocaleString("es-PE")}</TableCell>
                  <TableCell>
                    <div className="font-semibold">{e.huespedes?.nombre}</div>
                    <div className="text-xs text-muted-foreground">DNI {e.huespedes?.dni}</div>
                  </TableCell>
                  <TableCell className="font-semibold">{e.habitaciones?.numero}</TableCell>
                  <TableCell>{e.planes?.nombre ?? "—"}</TableCell>
                  <TableCell className="uppercase text-xs">{e.metodo_pago}</TableCell>
                  <TableCell>{estadoBadge(e.estado)}</TableCell>
                  <TableCell className="text-right font-semibold">S/ {Number(e.total).toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-1 justify-end">
                      <Button size="sm" variant="ghost" onClick={() => reimprimir(e)} title="Ver ticket">
                        <Eye className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => imprimirDirecto(e)} title="Imprimir directo (QZ Tray)">
                        <Printer className="h-3 w-3" /> Imprimir
                      </Button>
                      {(e.estado === "activa" ||
                        (e.estado === "finalizada" && puedeAnularFinalizada)) && (
                        <Button size="sm" variant="destructive" onClick={() => setAnularEstadia(e)}
                          title={e.estado === "finalizada" ? "Anular estadía finalizada (admin)" : "Anular ticket"}>
                          <Ban className="h-3 w-3 mr-1" /> Anular
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );})}
              {!items.length && (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  Sin estadías registradas.
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!ticket} onOpenChange={(o) => { if (!o) { setTicket(null); setTicketSource(null); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Reimpresión de ticket</DialogTitle></DialogHeader>
          {ticket && (
            <CheckInTicket
              data={ticket}
              onPrint={async () => {
                if (ticketSource) await imprimirDirecto(ticketSource);
              }}
            />
          )}
        </DialogContent>
      </Dialog>


      <Dialog open={!!anular} onOpenChange={(o) => { if (!o) { setAnular(null); setMotivo(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Anular venta</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Esta acción no elimina la venta. Quedará marcada como <b>ANULADA</b> con registro en auditoría.
            </p>
            <div className="space-y-2">
              <Label>Motivo (obligatorio)</Label>
              <Textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value.slice(0, 300))}
                rows={3}
                placeholder="Ej. Error en el cobro, cliente desistió, duplicado…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setAnular(null); setMotivo(""); }}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmarAnulacion} disabled={saving}>
              Anular venta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!anularEstadia} onOpenChange={(o) => { if (!o) { setAnularEstadia(null); setMotivo(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Anular ticket de estadía</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              El ticket quedará marcado como <b>ANULADA</b>. Se generará un egreso compensatorio en caja por
              <b> S/ {anularEstadia ? Number(anularEstadia.total).toFixed(2) : "0.00"}</b> y se registrará en auditoría.
            </p>
            <div className="space-y-2">
              <Label>Motivo (obligatorio)</Label>
              <Textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value.slice(0, 300))}
                rows={3}
                placeholder="Ej. Cliente desistió, error de cobro, duplicado…"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setAnularEstadia(null); setMotivo(""); }}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmarAnulacionEstadia} disabled={saving}>
              <Ban className="h-3 w-3 mr-1" /> Anular ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
