import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DoorOpen, Loader2 } from "lucide-react";
import { abrirTurno, getTurnoAbierto, type Turno } from "@/lib/turnos";

export const Route = createFileRoute("/_authenticated/caja-apertura")({
  head: () => ({ meta: [{ title: "Apertura de Caja — Nuvio-VelTaf" }] }),
  component: AperturaPage,
});

function AperturaPage() {
  const { user } = useAuth();
  const [sedes, setSedes] = useState<{ id: string; nombre: string }[]>([]);
  const [sedeId, setSedeId] = useState("");
  const [monto, setMonto] = useState("");
  const [turnoActivo, setTurnoActivo] = useState<Turno | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const list = (data ?? []) as { id: string; nombre: string }[];
      setSedes(list);
      if (list.length === 1) setSedeId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!sedeId) { setTurnoActivo(null); return; }
    getTurnoAbierto(sedeId).then(setTurnoActivo).catch(() => setTurnoActivo(null));
  }, [sedeId]);

  const onAbrir = async () => {
    if (!sedeId || !user) return toast.error("Selecciona una sede");
    const m = parseFloat(monto);
    if (!Number.isFinite(m) || m < 0) return toast.error("Monto inicial inválido");
    try {
      setLoading(true);
      const nombre = user.user_metadata?.nombre ?? user.email ?? null;
      const t = await abrirTurno({ sedeId, usuarioId: user.id, usuarioNombre: nombre, montoInicial: m });
      setTurnoActivo(t);
      setMonto("");
      toast.success("Turno abierto correctamente");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo abrir el turno");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><DoorOpen className="h-7 w-7" /> Apertura de Caja</h1>
        <p className="text-muted-foreground">Iniciar un nuevo turno con el monto base de caja.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Nuevo turno</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Sede</Label>
            <Select value={sedeId} onValueChange={setSedeId}>
              <SelectTrigger><SelectValue placeholder="Seleccionar sede" /></SelectTrigger>
              <SelectContent>
                {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {turnoActivo ? (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-4 space-y-2 text-sm">
              <p className="font-semibold text-amber-700 dark:text-amber-300">
                Ya hay un turno abierto en esta sede
              </p>
              <p className="text-muted-foreground">
                Abierto el {new Date(turnoActivo.fecha_apertura).toLocaleString("es-PE")} por {turnoActivo.usuario_nombre ?? "—"}.
              </p>
              <div className="flex gap-2">
                <Button asChild variant="outline" size="sm"><Link to="/caja-gastos">Registrar gastos</Link></Button>
                <Button asChild size="sm"><Link to="/caja-cierre">Cerrar turno</Link></Button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Monto inicial (S/)</Label>
                <Input type="number" step="0.01" min="0" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" />
              </div>
              <Button onClick={onAbrir} disabled={loading || !sedeId}>
                {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Abrir turno
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
