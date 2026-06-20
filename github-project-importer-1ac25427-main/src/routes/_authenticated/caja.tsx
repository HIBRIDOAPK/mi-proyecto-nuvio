import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Wallet, FileSpreadsheet, FileText, Users, MessageCircle,
} from "lucide-react";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import {
  listarHistorialTurnos, listarGastos, huespedesEnRango, registrarAuditoria,
  type Turno,
} from "@/lib/turnos";
import {
  descargarReporte, descargarReporteHuespedes,
  construirMensajeWhatsapp, construirMensajeHuespedes,
  type ReporteData,
} from "@/lib/reportes";
import { PrintService } from "@/lib/qz-print-service";

export const Route = createFileRoute("/_authenticated/caja")({
  head: () => ({ meta: [{ title: "Historial de Caja — Nuvio-VelTaf" }] }),
  component: HistorialPage,
});

interface Destinatario { nombre: string; numero: string; rol?: string }

function HistorialPage() {
  const [sedes, setSedes] = useState<{ id: string; nombre: string }[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [destinatarios, setDestinatarios] = useState<Destinatario[]>([]);

  useEffect(() => {
    // Inicializa QZ Tray al entrar al módulo de caja — silencioso si no está disponible.
    PrintService.init().catch(() => { /* fallback a window.print() */ });
  }, []);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as { id: string; nombre: string }[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!sedeId) return;
    listarHistorialTurnos(sedeId).then(setTurnos).catch(() => setTurnos([]));
    supabase
      .from("configuraciones")
      .select("whatsapp_destinatarios")
      .eq("sede_id", sedeId)
      .maybeSingle()
      .then(({ data }) => {
        const arr = (data?.whatsapp_destinatarios ?? []) as unknown as Destinatario[];
        setDestinatarios(Array.isArray(arr) ? arr : []);
      });
  }, [sedeId]);

  const sedeNombre = sedes.find((s) => s.id === sedeId)?.nombre ?? "";

  const buildData = async (t: Turno): Promise<ReporteData> => {
    const [gastos, huespedes] = await Promise.all([
      listarGastos(t.id),
      huespedesEnRango(t.sede_id, t.fecha_apertura, t.fecha_cierre ?? new Date().toISOString()),
    ]);
    return { sedeNombre, turno: t, gastos, huespedes };
  };

  const fileBase = (t: Turno, tipo: "caja" | "huespedes") =>
    `${tipo}-${sedeNombre.replace(/\s+/g, "-")}-${(t.fecha_cierre ?? t.fecha_apertura).slice(0, 10)}`;

  const descargarCaja = async (t: Turno, formato: "excel" | "pdf") => {
    const data = await buildData(t);
    await descargarReporte(data, formato, fileBase(t, "caja"));
  };

  const descargarHuespedes = async (t: Turno, formato: "excel" | "pdf") => {
    const data = await buildData(t);
    await descargarReporteHuespedes(data, formato, fileBase(t, "huespedes"));
  };

  const enviarWhatsapp = async (
    t: Turno,
    tipo: "caja" | "huespedes",
    dest: Destinatario,
  ) => {
    const data = await buildData(t);
    const msg = tipo === "caja"
      ? construirMensajeWhatsapp(data)
      : construirMensajeHuespedes(data);
    const tel = dest.numero.replace(/[^0-9]/g, "");
    if (!tel) return;
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(msg)}`, "_blank");
    await registrarAuditoria(
      tipo === "caja" ? "reporte_caja_whatsapp" : "reporte_huespedes_whatsapp",
      "caja_turnos",
      t.id,
      { destinatario: dest.nombre || dest.numero },
    );
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2"><Wallet className="h-7 w-7" /> Historial de Caja</h1>
          <p className="text-muted-foreground">Turnos abiertos y cerrados.</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm"><Link to="/caja-apertura">Apertura</Link></Button>
          <Button asChild variant="outline" size="sm"><Link to="/caja-gastos">Gastos</Link></Button>
          <Button asChild size="sm"><Link to="/caja-cierre">Cierre</Link></Button>
        </div>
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

      <Card>
        <CardHeader><CardTitle>Turnos</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Apertura</TableHead><TableHead>Cierre</TableHead><TableHead>Recepcionista</TableHead>
              <TableHead className="text-right">Esperado</TableHead><TableHead className="text-right">Real</TableHead>
              <TableHead className="text-right">Diferencia</TableHead><TableHead>Estado</TableHead><TableHead></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {turnos.length === 0 && (
                <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">Sin turnos registrados</TableCell></TableRow>
              )}
              {turnos.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{new Date(t.fecha_apertura).toLocaleString("es-PE")}</TableCell>
                  <TableCell>{t.fecha_cierre ? new Date(t.fecha_cierre).toLocaleString("es-PE") : "—"}</TableCell>
                  <TableCell>{t.usuario_nombre ?? "—"}</TableCell>
                  <TableCell className="text-right">{t.monto_esperado != null ? `S/ ${Number(t.monto_esperado).toFixed(2)}` : "—"}</TableCell>
                  <TableCell className="text-right">{t.monto_real != null ? `S/ ${Number(t.monto_real).toFixed(2)}` : "—"}</TableCell>
                  <TableCell className="text-right">
                    {t.diferencia != null ? (
                      <span className={Math.abs(Number(t.diferencia)) > 0.01 ? "text-amber-500" : ""}>
                        S/ {Number(t.diferencia).toFixed(2)}
                      </span>
                    ) : "—"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.estado === "abierto" ? "default" : "secondary"}>{t.estado}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {t.estado === "cerrado" && (
                      <div className="flex gap-1 justify-end flex-wrap">
                        <Button size="icon" variant="ghost" onClick={() => descargarCaja(t, "excel")} title="Caja · Excel">
                          <FileSpreadsheet className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => descargarCaja(t, "pdf")} title="Caja · PDF">
                          <FileText className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => descargarHuespedes(t, "excel")} title="Huéspedes · Excel">
                          <Users className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => descargarHuespedes(t, "pdf")} title="Huéspedes · PDF">
                          <FileText className="h-4 w-4 text-emerald-600" />
                        </Button>
                        {destinatarios.length > 0 && (
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button size="icon" variant="ghost" title="Enviar por WhatsApp">
                                <MessageCircle className="h-4 w-4 text-emerald-600" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-72 space-y-3">
                              <div>
                                <div className="text-xs font-semibold mb-1">Reporte de caja</div>
                                <div className="flex flex-wrap gap-1">
                                  {destinatarios.map((d, i) => (
                                    <Button key={i} size="sm" variant="secondary"
                                      onClick={() => enviarWhatsapp(t, "caja", d)}>
                                      {d.nombre || d.numero}
                                    </Button>
                                  ))}
                                </div>
                              </div>
                              <div>
                                <div className="text-xs font-semibold mb-1">Huéspedes del turno</div>
                                <div className="flex flex-wrap gap-1">
                                  {destinatarios.map((d, i) => (
                                    <Button key={i} size="sm" variant="outline"
                                      onClick={() => enviarWhatsapp(t, "huespedes", d)}>
                                      {d.nombre || d.numero}
                                    </Button>
                                  ))}
                                </div>
                              </div>
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
