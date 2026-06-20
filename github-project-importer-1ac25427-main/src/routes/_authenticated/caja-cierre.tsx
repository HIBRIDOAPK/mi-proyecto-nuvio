import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DoorClosed, FileSpreadsheet, FileText, MessageCircle, Loader2, Package, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  calcularTotales, cerrarTurno, getTurnoAbierto, huespedesEnRango, listarGastos,
  type Totales, type Turno,
} from "@/lib/turnos";
import {
  construirMensajeWhatsapp, descargarReporte, cargarDetalleInventarioTurno, type ReporteData,
} from "@/lib/reportes";
import { imprimirCierreCaja } from "@/lib/print-helpers";
import { useEmpresa } from "@/lib/empresa";

export const Route = createFileRoute("/_authenticated/caja-cierre")({
  head: () => ({ meta: [{ title: "Cierre de Caja — Nuvio-VelTaf" }] }),
  component: CierrePage,
});

interface SedeRow { id: string; nombre: string; }
interface Destinatario { nombre: string; numero: string; rol?: string; }
interface InventarioFila { producto_id: string; nombre: string; vendido: number; stock_actual: number; }
const STOCK_BAJO_PRODUCTOS = 5;

function CierrePage() {
  const { empresa } = useEmpresa();
  const [sedes, setSedes] = useState<SedeRow[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [sedeNombre, setSedeNombre] = useState("");
  const [turno, setTurno] = useState<Turno | null>(null);
  const [totales, setTotales] = useState<Totales | null>(null);
  const [montoReal, setMontoReal] = useState("");
  const [obs, setObs] = useState("");
  const [loading, setLoading] = useState(false);
  const [closedData, setClosedData] = useState<ReporteData | null>(null);
  const [inventario, setInventario] = useState<InventarioFila[]>([]);
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([]);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as SedeRow[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!sedeId) return;
    setSedeNombre(sedes.find((s) => s.id === sedeId)?.nombre ?? "");
    (async () => {
      const t = await getTurnoAbierto(sedeId);
      setTurno(t);
      setTotales(t ? await calcularTotales(t) : null);
      const { data: conf } = await supabase
        .from("configuraciones").select("whatsapp_destinatarios")
        .eq("sede_id", sedeId).maybeSingle();
      const arr = (conf?.whatsapp_destinatarios ?? []) as unknown as Destinatario[];
      setDestinatarios(Array.isArray(arr) ? arr : []);
    })();
  }, [sedeId, sedes]);

  const diferencia = (() => {
    const m = parseFloat(montoReal);
    if (!Number.isFinite(m) || !totales) return null;
    // Arqueo físico: solo efectivo. Positivo = falta dinero en el cajón.
    return totales.efectivoNeto - m;
  })();

  const onCerrar = async () => {
    if (!turno) return;
    const m = parseFloat(montoReal);
    if (!Number.isFinite(m) || m < 0) return toast.error("Monto real inválido");
    try {
      setLoading(true);
      const cerrado = await cerrarTurno({ turno, montoReal: m, observaciones: obs || null });
      const [gastos, huespedes, anulRes] = await Promise.all([
        listarGastos(cerrado.id),
        huespedesEnRango(cerrado.sede_id, cerrado.fecha_apertura, cerrado.fecha_cierre ?? new Date().toISOString()),
        supabase
          .from("ventas")
          .select("id,total,motivo_anulacion,fecha")
          .eq("sede_id", cerrado.sede_id)
          .eq("estado", "anulada")
          .gte("fecha", cerrado.fecha_apertura)
          .lte("fecha", cerrado.fecha_cierre ?? new Date().toISOString()),
      ]);
      const anulaciones = (anulRes.data ?? []).map((a) => ({
        numero: (a.id as string).slice(0, 8),
        motivo: (a.motivo_anulacion as string | null) ?? null,
        monto: Number(a.total ?? 0),
      }));
      const anulacionesTotal = anulaciones.reduce((s, a) => s + a.monto, 0);
      const { productos: prodVendidos, insumos: insumosUsados } = await cargarDetalleInventarioTurno(
        supabase, cerrado.sede_id, cerrado.fecha_apertura, cerrado.fecha_cierre ?? new Date().toISOString(),
      ).catch(() => ({ productos: [], insumos: [] }));
      const data: ReporteData = {
        sedeNombre, turno: cerrado, gastos, huespedes,
        productos: prodVendidos, insumos: insumosUsados,
      };
      setClosedData(data);

      // Auditoría de inventario del turno: productos vendidos vs stock restante
      try {
        const { data: detalles } = await supabase
          .from("detalle_ventas")
          .select("producto_id,cantidad,ventas!inner(sede_id,fecha,estado)")
          .eq("ventas.sede_id", cerrado.sede_id)
          .eq("ventas.estado", "pagado")
          .gte("ventas.fecha", cerrado.fecha_apertura)
          .lte("ventas.fecha", cerrado.fecha_cierre ?? new Date().toISOString());
        const vendidos = new Map<string, number>();
        ((detalles ?? []) as Array<{ producto_id: string; cantidad: number }>).forEach((d) => {
          vendidos.set(d.producto_id, (vendidos.get(d.producto_id) ?? 0) + Number(d.cantidad ?? 0));
        });
        const { data: prods } = await supabase
          .from("productos")
          .select("id,nombre,stock")
          .eq("sede_id", cerrado.sede_id)
          .eq("activo", true);
        const filas: InventarioFila[] = ((prods ?? []) as Array<{ id: string; nombre: string; stock: number }>)
          .map((p) => ({
            producto_id: p.id,
            nombre: p.nombre,
            vendido: vendidos.get(p.id) ?? 0,
            stock_actual: Number(p.stock ?? 0),
          }))
          .filter((f) => f.vendido > 0 || f.stock_actual < STOCK_BAJO_PRODUCTOS)
          .sort((a, b) => b.vendido - a.vendido || a.nombre.localeCompare(b.nombre));
        setInventario(filas);
      } catch (e) {
        console.warn("Auditoría de inventario falló:", e);
        setInventario([]);
      }


      // Desglose por método de pago: usa el cálculo unificado (hospedaje + productos activos).
      const totalesCerrado = await calcularTotales(cerrado);
      const desglose = totalesCerrado.desglose;
      const totalIngresos =
        Number(cerrado.total_hospedajes ?? 0) + Number(cerrado.total_ventas ?? 0);
      const totalEgresos = Number(cerrado.total_gastos ?? 0);

      // Auto-descarga reportes Excel/PDF
      const base = `caja-${sedeNombre.replace(/\s+/g, "-")}-${cerrado.fecha_cierre?.slice(0, 10)}`;
      await descargarReporte(data, "excel", base);
      await descargarReporte(data, "pdf", base);

      // Impresión silenciosa del Z-report (80mm) con corte automático
      imprimirCierreCaja(cerrado.sede_id, empresa ?? null, {
        empresaSede: sedeNombre,
        fechaApertura: new Date(cerrado.fecha_apertura),
        fechaCierre: new Date(cerrado.fecha_cierre ?? new Date().toISOString()),
        recepcionista: cerrado.usuario_nombre ?? "—",
        montoInicial: Number(cerrado.monto_inicial ?? 0),
        desglose,
        totalIngresos,
        totalEgresos,
        gastos: gastos.map((g) => ({
          categoria: g.categoria, descripcion: g.descripcion, monto: Number(g.monto),
        })),
        anulaciones,
        anulacionesTotal,
        montoEsperado: Number(cerrado.monto_esperado ?? 0),
        montoReal: Number(cerrado.monto_real ?? 0),
        diferencia: Number(cerrado.diferencia ?? 0),
        observaciones: cerrado.observaciones,
      }).then((r) => {
        if (!r.ok && r.impresora === null) {
          toast.info("Cierre impreso solo digital: configura una impresora principal en /impresoras.");
        } else if (!r.ok) {
          toast.warning("QZ Tray no disponible — el reporte físico no se imprimió.");
        } else {
          toast.success("Reporte de cierre enviado a " + r.impresora);
        }
      }).catch((e) => console.warn("Impresión cierre falló:", e));

      toast.success("Turno cerrado. Reportes generados.");
      setTurno(null);
      setTotales(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo cerrar el turno");
    } finally { setLoading(false); }
  };

  const enviarWhatsapp = (dest: Destinatario) => {
    if (!closedData) return;
    const msg = encodeURIComponent(construirMensajeWhatsapp(closedData));
    const tel = dest.numero.replace(/[^0-9]/g, "");
    window.open(`https://wa.me/${tel}?text=${msg}`, "_blank");
  };

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><DoorClosed className="h-7 w-7" /> Cierre de Caja</h1>
        <p className="text-muted-foreground">Arqueo y cierre del turno actual.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Sede</CardTitle></CardHeader>
        <CardContent>
          <Select value={sedeId} onValueChange={setSedeId}>
            <SelectTrigger className="max-w-sm"><SelectValue placeholder="Seleccionar sede" /></SelectTrigger>
            <SelectContent>{sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}</SelectContent>
          </Select>
        </CardContent>
      </Card>

      {sedeId && !turno && !closedData && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground space-y-3">
          No hay un turno abierto en esta sede.
          <div><Button asChild size="sm"><Link to="/caja-apertura">Abrir turno</Link></Button></div>
        </CardContent></Card>
      )}

      {turno && totales && (
        <>
          <Card>
            <CardHeader><CardTitle>Caja física (entrega en efectivo)</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
              <Row k="Apertura" v={new Date(turno.fecha_apertura).toLocaleString("es-PE")} />
              <Row k="Recepcionista" v={turno.usuario_nombre ?? "—"} />
              <Row
                k="Monto inicial (informativo)"
                v={<span className="text-muted-foreground">S/ {Number(turno.monto_inicial).toFixed(2)}</span>}
              />
              <Row k="Ingresos en efectivo (activos)" v={`S/ ${totales.desglose.efectivo.toFixed(2)}`} />
              <Row k="Gastos en efectivo" v={`- S/ ${totales.gastos.toFixed(2)}`} />
              <Row
                k="Efectivo neto del turno"
                v={<span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  S/ {totales.efectivoNeto.toFixed(2)}
                </span>}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Desglose por método de pago</CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Solo ventas activas. Las anuladas suman S/ 0.00 en cada método.
              </p>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
              <Row k="Total Efectivo" v={`S/ ${totales.desglose.efectivo.toFixed(2)}`} />
              <Row k="Total Yape" v={`S/ ${totales.desglose.yape.toFixed(2)}`} />
              <Row k="Total Plin" v={`S/ ${totales.desglose.plin.toFixed(2)}`} />
              <Row k="Total Transferencias" v={`S/ ${totales.desglose.transferencia.toFixed(2)}`} />
              {totales.desglose.tarjeta > 0 && (
                <Row k="Total Tarjeta" v={`S/ ${totales.desglose.tarjeta.toFixed(2)}`} />
              )}
              {totales.desglose.otros > 0 && (
                <Row k="Otros métodos" v={`S/ ${totales.desglose.otros.toFixed(2)}`} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Resumen del turno (auditoría global)</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
              <Row k="Ingresos hospedaje" v={`S/ ${totales.hospedajes.toFixed(2)}`} />
              <Row k="Ingresos productos" v={`S/ ${totales.ventas.toFixed(2)}`} />
              <Row k="Gastos" v={`S/ ${totales.gastos.toFixed(2)}`} />
              <Row
                k="Total Ventas Anuladas (auditoría)"
                v={
                  <span className={totales.anuladasMonto > 0 ? "text-destructive" : "text-muted-foreground"}>
                    S/ {totales.anuladasMonto.toFixed(2)}
                    {totales.anuladasCount > 0 && (
                      <span className="text-xs ml-1">({totales.anuladasCount} anuladas)</span>
                    )}
                  </span>
                }
              />
              <Row
                k="Ventas Brutas (incluye anuladas)"
                v={`S/ ${(totales.hospedajes + totales.ventas + totales.anuladasMonto).toFixed(2)}`}
              />
              <Row
                k="Ventas Netas (sin anuladas)"
                v={<span className="font-semibold">S/ {(totales.hospedajes + totales.ventas).toFixed(2)}</span>}
              />
            </CardContent>
          </Card>

          {totales.anuladasMonto > 0 && (
            <Card className="border-destructive/40">
              <CardHeader>
                <CardTitle className="text-destructive">Anulaciones por método de pago</CardTitle>
                <p className="text-xs text-muted-foreground mt-1">
                  Estos montos NO suman en el desglose activo: ya fueron descontados de su método original.
                </p>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
                <Row k="Anulado Efectivo" v={`- S/ ${totales.anuladasDesglose.efectivo.toFixed(2)}`} />
                <Row k="Anulado Yape" v={`- S/ ${totales.anuladasDesglose.yape.toFixed(2)}`} />
                <Row k="Anulado Plin" v={`- S/ ${totales.anuladasDesglose.plin.toFixed(2)}`} />
                <Row k="Anulado Transferencia" v={`- S/ ${totales.anuladasDesglose.transferencia.toFixed(2)}`} />
                {totales.anuladasDesglose.tarjeta > 0 && (
                  <Row k="Anulado Tarjeta" v={`- S/ ${totales.anuladasDesglose.tarjeta.toFixed(2)}`} />
                )}
                {totales.anuladasDesglose.otros > 0 && (
                  <Row k="Anulado otros métodos" v={`- S/ ${totales.anuladasDesglose.otros.toFixed(2)}`} />
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Arqueo físico (solo efectivo)</CardTitle>
              <p className="text-xs text-muted-foreground mt-1">
                Yape, Plin, transferencias y tarjetas NO afectan este cuadre — se controlan aparte contra el banco.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <Row
                k="Efectivo neto esperado"
                v={<span className="font-semibold">S/ {totales.efectivoNeto.toFixed(2)}</span>}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Caja real contada (S/)</Label>
                  <Input type="number" step="0.01" min="0" value={montoReal} onChange={(e) => setMontoReal(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>
                    Diferencia{" "}
                    {diferencia !== null && Math.abs(diferencia) > 0.01 && (
                      <span className="text-xs text-muted-foreground">
                        ({diferencia > 0 ? "falta" : "sobra"})
                      </span>
                    )}
                  </Label>
                  <Input
                    value={diferencia === null ? "—" : `S/ ${diferencia.toFixed(2)}`}
                    readOnly
                    className={
                      diferencia !== null && Math.abs(diferencia) > 0.01
                        ? diferencia > 0
                          ? "border-destructive text-destructive"
                          : "border-amber-500"
                        : ""
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>


          <Card>
            <CardHeader><CardTitle>Cerrar turno</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Observaciones</Label>
                <Textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={3} />
              </div>
              <Button onClick={onCerrar} disabled={loading} size="lg">
                {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Cerrar turno y generar reportes
              </Button>
            </CardContent>
          </Card>
        </>
      )}

      {closedData && (
        <Card className="border-green-500/40">
          <CardHeader><CardTitle className="text-green-700 dark:text-green-400">Turno cerrado</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Los reportes se descargaron automáticamente. Puedes volver a descargarlos o enviarlos por WhatsApp.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => descargarReporte(closedData, "excel", `caja-${closedData.turno.id.slice(0, 8)}`)}>
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Excel
              </Button>
              <Button variant="outline" onClick={() => descargarReporte(closedData, "pdf", `caja-${closedData.turno.id.slice(0, 8)}`)}>
                <FileText className="h-4 w-4 mr-2" /> PDF
              </Button>
            </div>
            {destinatarios.length > 0 ? (
              <div className="space-y-2">
                <Label>Enviar a WhatsApp</Label>
                <div className="flex flex-wrap gap-2">
                  {destinatarios.map((d, i) => (
                    <Button key={i} variant="secondary" size="sm" onClick={() => enviarWhatsapp(d)}>
                      <MessageCircle className="h-4 w-4 mr-2" /> {d.nombre || d.numero}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Configura destinatarios en <Link to="/whatsapp" className="underline">WhatsApp</Link>.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {closedData && inventario.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="h-5 w-5" /> Auditoría de inventario del turno
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-right">Vendido en el turno</TableHead>
                  <TableHead className="text-right">Stock restante</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventario.map((f) => {
                  const bajo = f.stock_actual < STOCK_BAJO_PRODUCTOS;
                  return (
                    <TableRow key={f.producto_id}>
                      <TableCell className="font-medium">{f.nombre}</TableCell>
                      <TableCell className="text-right">{f.vendido}</TableCell>
                      <TableCell className={`text-right font-semibold ${bajo ? "text-destructive" : ""}`}>
                        {f.stock_actual}
                      </TableCell>
                      <TableCell>
                        {bajo ? (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="h-3 w-3" /> Stock bajo
                          </Badge>
                        ) : (
                          <Badge variant="secondary">OK</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b border-border/40 py-1">
      <span className="text-muted-foreground">{k}</span><span>{v}</span>
    </div>
  );
}
