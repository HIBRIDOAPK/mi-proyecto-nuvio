import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Database, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { huespedesEnRango, listarHistorialTurnos, listarGastos, type Turno } from "@/lib/turnos";
import { generarExcelTurno, generarPdfTurno } from "@/lib/reportes";
import { saveAs } from "file-saver";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { registrarAuditoria } from "@/lib/turnos";

export const Route = createFileRoute("/_authenticated/configuracion-respaldos")({
  head: () => ({ meta: [{ title: "Respaldos — Nuvio-VelTaf" }] }),
  component: RespaldosPage,
});

function RespaldosPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [sedes, setSedes] = useState<{ id: string; nombre: string }[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [fecha, setFecha] = useState(today);
  const [mes, setMes] = useState(today.slice(0, 7));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as { id: string; nombre: string }[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  const sedeNombre = sedes.find((s) => s.id === sedeId)?.nombre ?? "Sede";

  const turnosEnRango = async (desde: string, hasta: string): Promise<Turno[]> => {
    const todos = await listarHistorialTurnos(sedeId, 500);
    return todos.filter((t) => t.fecha_apertura >= desde && t.fecha_apertura <= hasta);
  };

  const generarDiario = async (formato: "excel" | "pdf") => {
    if (!sedeId) return toast.error("Selecciona una sede");
    setLoading(true);
    try {
      const desde = new Date(fecha + "T00:00:00").toISOString();
      const hasta = new Date(fecha + "T23:59:59").toISOString();
      const turnos = await turnosEnRango(desde, hasta);
      const huespedes = await huespedesEnRango(sedeId, desde, hasta);
      const turno = turnos[0];
      if (turno) {
        const gastos = await listarGastos(turno.id);
        const blob = formato === "excel"
          ? generarExcelTurno({ sedeNombre, turno, gastos, huespedes })
          : generarPdfTurno({ sedeNombre, turno, gastos, huespedes });
        saveAs(blob, `respaldo-diario-${fecha}.${formato === "excel" ? "xlsx" : "pdf"}`);
      } else {
        // Sin turno: exportar solo huéspedes
        if (formato === "excel") {
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.aoa_to_sheet([
            ["Habitación", "Huésped", "Documento", "Ingreso", "Salida", "Monto"],
            ...huespedes.map((h) => [h.habitacion, h.nombre, h.documento ?? "", h.hora_ingreso, h.hora_salida ?? "", h.monto]),
          ]);
          XLSX.utils.book_append_sheet(wb, ws, "Huéspedes");
          const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
          saveAs(new Blob([buf]), `respaldo-diario-${fecha}.xlsx`);
        } else {
          const doc = new jsPDF();
          doc.text(`Reporte diario ${fecha} — ${sedeNombre}`, 14, 18);
          autoTable(doc, {
            startY: 24,
            head: [["Habitación", "Huésped", "Documento", "Ingreso", "Salida", "Monto"]],
            body: huespedes.map((h) => [h.habitacion, h.nombre, h.documento ?? "", h.hora_ingreso, h.hora_salida ?? "", `S/ ${h.monto.toFixed(2)}`]),
          });
          saveAs(doc.output("blob"), `respaldo-diario-${fecha}.pdf`);
        }
      }
      await registrarAuditoria("respaldo_diario", "caja_turnos", null, { fecha, formato });
      toast.success("Respaldo descargado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error generando respaldo");
    } finally { setLoading(false); }
  };

  const generarMensual = async (formato: "excel" | "pdf") => {
    if (!sedeId) return toast.error("Selecciona una sede");
    setLoading(true);
    try {
      const desde = new Date(mes + "-01T00:00:00").toISOString();
      const dEnd = new Date(mes + "-01");
      dEnd.setMonth(dEnd.getMonth() + 1);
      const hasta = dEnd.toISOString();
      const turnos = await turnosEnRango(desde, hasta);
      const huespedes = await huespedesEnRango(sedeId, desde, hasta);

      if (formato === "excel") {
        const wb = XLSX.utils.book_new();
        const wsTurnos = XLSX.utils.aoa_to_sheet([
          ["Apertura", "Cierre", "Recepcionista", "Inicial", "Hospedajes", "Ventas", "Gastos", "Esperado", "Real", "Diferencia"],
          ...turnos.map((t) => [
            t.fecha_apertura, t.fecha_cierre ?? "", t.usuario_nombre ?? "",
            Number(t.monto_inicial), Number(t.total_hospedajes), Number(t.total_ventas),
            Number(t.total_gastos), Number(t.monto_esperado ?? 0), Number(t.monto_real ?? 0), Number(t.diferencia ?? 0),
          ]),
        ]);
        XLSX.utils.book_append_sheet(wb, wsTurnos, "Turnos");
        const wsH = XLSX.utils.aoa_to_sheet([
          ["Habitación", "Huésped", "Documento", "Ingreso", "Salida", "Monto"],
          ...huespedes.map((h) => [h.habitacion, h.nombre, h.documento ?? "", h.hora_ingreso, h.hora_salida ?? "", h.monto]),
        ]);
        XLSX.utils.book_append_sheet(wb, wsH, "Huéspedes");
        const buf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        saveAs(new Blob([buf]), `respaldo-mensual-${mes}.xlsx`);
      } else {
        const doc = new jsPDF();
        doc.text(`Reporte mensual ${mes} — ${sedeNombre}`, 14, 18);
        autoTable(doc, {
          startY: 24,
          head: [["Apertura", "Cierre", "Inicial", "Hosp.", "Vtas.", "Gastos", "Esp.", "Real", "Dif."]],
          body: turnos.map((t) => [
            t.fecha_apertura.slice(0, 16), (t.fecha_cierre ?? "").slice(0, 16),
            Number(t.monto_inicial).toFixed(2), Number(t.total_hospedajes).toFixed(2),
            Number(t.total_ventas).toFixed(2), Number(t.total_gastos).toFixed(2),
            Number(t.monto_esperado ?? 0).toFixed(2), Number(t.monto_real ?? 0).toFixed(2),
            Number(t.diferencia ?? 0).toFixed(2),
          ]),
          styles: { fontSize: 7 },
        });
        saveAs(doc.output("blob"), `respaldo-mensual-${mes}.pdf`);
      }
      await registrarAuditoria("respaldo_mensual", "caja_turnos", null, { mes, formato });
      toast.success("Respaldo descargado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error generando respaldo");
    } finally { setLoading(false); }
  };

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><Database className="h-7 w-7" /> Respaldos</h1>
        <p className="text-muted-foreground">Descarga reportes diarios y mensuales en Excel o PDF.</p>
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
        <CardHeader><CardTitle>Respaldo diario</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 max-w-xs"><Label>Fecha</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => generarDiario("excel")} disabled={loading || !sedeId}>
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 mr-2" />} Descargar Excel
            </Button>
            <Button variant="outline" onClick={() => generarDiario("pdf")} disabled={loading || !sedeId}>
              <FileText className="h-4 w-4 mr-2" /> Descargar PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Respaldo mensual</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2 max-w-xs"><Label>Mes</Label><Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => generarMensual("excel")} disabled={loading || !sedeId}>
              <FileSpreadsheet className="h-4 w-4 mr-2" /> Descargar Excel
            </Button>
            <Button variant="outline" onClick={() => generarMensual("pdf")} disabled={loading || !sedeId}>
              <FileText className="h-4 w-4 mr-2" /> Descargar PDF
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
