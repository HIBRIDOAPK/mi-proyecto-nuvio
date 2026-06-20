import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Receipt, Plus, Loader2 } from "lucide-react";
import { addGasto, getTurnoAbierto, listarGastos, type Gasto, type Turno } from "@/lib/turnos";

export const Route = createFileRoute("/_authenticated/caja-gastos")({
  head: () => ({ meta: [{ title: "Gastos de Caja — Nuvio-VelTaf" }] }),
  component: GastosPage,
});

const CATEGORIAS = ["Servicios", "Limpieza", "Mantenimiento", "Insumos", "Personal", "Transporte", "Otros"];

function GastosPage() {
  const [sedes, setSedes] = useState<{ id: string; nombre: string }[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [turno, setTurno] = useState<Turno | null>(null);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [categoria, setCategoria] = useState(CATEGORIAS[0]);
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as { id: string; nombre: string }[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!sedeId) { setTurno(null); setGastos([]); return; }
    getTurnoAbierto(sedeId).then(async (t) => {
      setTurno(t);
      if (t) setGastos(await listarGastos(t.id));
      else setGastos([]);
    }).catch(() => setTurno(null));
  }, [sedeId]);

  const onAdd = async () => {
    if (!turno) return;
    const m = parseFloat(monto);
    if (!Number.isFinite(m) || m <= 0) return toast.error("Monto inválido");
    try {
      setLoading(true);
      await addGasto({ turnoId: turno.id, sedeId: turno.sede_id, categoria, descripcion: descripcion || null, monto: m });
      setGastos(await listarGastos(turno.id));
      setDescripcion(""); setMonto("");
      toast.success("Gasto registrado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo registrar el gasto");
    } finally { setLoading(false); }
  };

  const total = gastos.reduce((s, g) => s + Number(g.monto), 0);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><Receipt className="h-7 w-7" /> Gastos de Caja</h1>
        <p className="text-muted-foreground">Egresos registrados durante el turno actual.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Sede</CardTitle></CardHeader>
        <CardContent>
          <Select value={sedeId} onValueChange={setSedeId}>
            <SelectTrigger className="max-w-sm"><SelectValue placeholder="Seleccionar sede" /></SelectTrigger>
            <SelectContent>
              {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {!sedeId ? null : !turno ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground space-y-3">
          No hay un turno abierto en esta sede.
          <div><Button asChild size="sm"><Link to="/caja-apertura">Abrir turno</Link></Button></div>
        </CardContent></Card>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>Nuevo gasto</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-4">
              <div className="space-y-2">
                <Label>Categoría</Label>
                <Select value={categoria} onValueChange={setCategoria}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Descripción</Label>
                <Input value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Monto (S/)</Label>
                <Input type="number" step="0.01" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} />
              </div>
              <div className="md:col-span-4">
                <Button onClick={onAdd} disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Plus className="h-4 w-4 mr-2" />}
                  Agregar gasto
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Gastos del turno · Total: S/ {total.toFixed(2)}</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Categoría</TableHead><TableHead>Descripción</TableHead>
                  <TableHead className="text-right">Monto</TableHead><TableHead>Fecha</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {gastos.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Sin gastos aún</TableCell></TableRow>
                  )}
                  {gastos.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell>{g.categoria}</TableCell>
                      <TableCell>{g.descripcion ?? "—"}</TableCell>
                      <TableCell className="text-right">S/ {Number(g.monto).toFixed(2)}</TableCell>
                      <TableCell>{new Date(g.created_at).toLocaleString("es-PE")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
