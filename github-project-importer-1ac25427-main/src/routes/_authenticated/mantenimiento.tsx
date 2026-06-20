import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Wrench, CheckCircle2, Plus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/mantenimiento")({
  head: () => ({ meta: [{ title: "Mantenimiento — Nuvio-VelTaf" }] }),
  component: MantenimientoPage,
});

interface Hab {
  id: string; numero: string; piso: number;
  sedes: { nombre: string } | null;
}
interface AllHab { id: string; numero: string; }
interface Mant { id: string; habitacion_id: string; descripcion: string; estado: string; created_at: string;
  habitaciones: { numero: string } | null; }

function MantenimientoPage() {
  const { user } = useAuth();
  const [habs, setHabs] = useState<Hab[]>([]);
  const [allHabs, setAllHabs] = useState<AllHab[]>([]);
  const [ordenes, setOrdenes] = useState<Mant[]>([]);
  const [open, setOpen] = useState(false);
  const [habId, setHabId] = useState("");
  const [desc, setDesc] = useState("");

  const load = async () => {
    const [{ data: h }, { data: all }, { data: m }] = await Promise.all([
      supabase.from("habitaciones").select("id,numero,piso,sedes(nombre)")
        .eq("estado", "mantenimiento").order("numero"),
      supabase.from("habitaciones").select("id,numero").order("numero"),
      supabase.from("mantenimientos").select("*,habitaciones(numero)")
        .neq("estado", "finalizado").order("created_at", { ascending: false }),
    ]);
    setHabs((h ?? []) as any);
    setAllHabs((all ?? []) as any);
    setOrdenes((m ?? []) as any);
  };

  useEffect(() => {
    load();
    const ch = supabase.channel("mant-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "habitaciones" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "mantenimientos" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const liberar = async (h: Hab) => {
    const { error } = await supabase.from("habitaciones").update({ estado: "libre" }).eq("id", h.id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("mantenimientos").update({
      estado: "finalizado", fecha_fin: new Date().toISOString(),
      responsable_id: user?.id ?? null,
    }).eq("habitacion_id", h.id).neq("estado", "finalizado");
    toast.success(`Habitación ${h.numero} disponible`);
    load();
  };

  const crearOrden = async () => {
    if (!habId || !desc.trim()) { toast.error("Habitación y descripción son obligatorias"); return; }
    const { error } = await supabase.from("mantenimientos").insert({
      habitacion_id: habId, descripcion: desc.trim(), estado: "pendiente",
      fecha_inicio: new Date().toISOString(),
    });
    if (error) { toast.error(error.message); return; }
    await supabase.from("habitaciones").update({ estado: "mantenimiento" }).eq("id", habId);
    toast.success("Orden de mantenimiento creada");
    setOpen(false); setHabId(""); setDesc(""); load();
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Mantenimiento</h1>
          <p className="text-muted-foreground">Órdenes activas y habitaciones bloqueadas</p>
        </div>
        <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Nueva Orden</Button>
      </div>

      <div>
        <h2 className="font-semibold mb-3">Habitaciones en mantenimiento ({habs.length})</h2>
        {!habs.length ? (
          <Card><CardContent className="p-8 text-center text-muted-foreground">
            ✅ Sin habitaciones bloqueadas.
          </CardContent></Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {habs.map(h => (
              <Card key={h.id} className="border-2 bg-status-mantenimiento text-status-mantenimiento-fg">
                <CardContent className="p-5 text-center space-y-3">
                  <Wrench className="h-7 w-7 mx-auto opacity-90" />
                  <div className="text-3xl font-bold">{h.numero}</div>
                  <div className="text-xs opacity-90">Piso {h.piso} • {h.sedes?.nombre}</div>
                  <Button onClick={() => liberar(h)} variant="secondary" className="w-full">
                    <CheckCircle2 className="h-4 w-4" /> Marcar como Libre
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="font-semibold mb-3">Órdenes abiertas ({ordenes.length})</h2>
        <Card><CardContent className="p-4">
          {!ordenes.length ? (
            <div className="text-center text-muted-foreground py-4">Sin órdenes pendientes.</div>
          ) : ordenes.map(o => (
            <div key={o.id} className="flex items-start justify-between py-2 border-b last:border-0">
              <div>
                <div className="font-semibold">Hab {o.habitaciones?.numero}</div>
                <div className="text-sm text-muted-foreground">{o.descripcion}</div>
                <div className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString("es-PE")}</div>
              </div>
              <span className="text-xs uppercase font-semibold">{o.estado}</span>
            </div>
          ))}
        </CardContent></Card>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nueva orden de mantenimiento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Habitación *</Label>
              <Select value={habId} onValueChange={setHabId}>
                <SelectTrigger><SelectValue placeholder="Selecciona..." /></SelectTrigger>
                <SelectContent>
                  {allHabs.map(h => <SelectItem key={h.id} value={h.id}>Hab {h.numero}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Descripción del problema *</Label>
              <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={crearOrden}>Crear orden</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
