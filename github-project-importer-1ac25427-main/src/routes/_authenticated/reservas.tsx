import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, CheckCircle2, X, Save } from "lucide-react";
import { TableSkeleton } from "@/components/page-skeleton";

export const Route = createFileRoute("/_authenticated/reservas")({
  head: () => ({ meta: [{ title: "Reservas — Nuvio-VelTaf" }] }),
  component: ReservasPage,
});

type Estado = "pendiente" | "confirmada" | "cancelada" | "completada";

interface Sede { id: string; nombre: string; }
interface Hab { id: string; numero: string; sede_id: string; }
interface Reserva {
  id: string; sede_id: string; habitacion_id: string | null; huesped_id: string | null;
  fecha: string; hora: string; estado: Estado; observaciones: string | null;
  habitaciones: { numero: string } | null;
  huespedes: { nombre: string; dni: string } | null;
}

async function fetchReservasData() {
  const [{ data: s }, { data: h }, { data: r }] = await Promise.all([
    supabase.from("sedes").select("id,nombre").order("nombre"),
    supabase.from("habitaciones").select("id,numero,sede_id").order("numero"),
    supabase.from("reservas")
      .select("*, habitaciones(numero), huespedes(nombre,dni)")
      .order("fecha", { ascending: false })
      .limit(200),
  ]);
  return {
    sedes: (s ?? []) as Sede[],
    habs: (h ?? []) as Hab[],
    items: (r ?? []) as unknown as Reserva[],
  };
}

function ReservasPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["reservas-page"], queryFn: fetchReservasData });
  const sedes = query.data?.sedes ?? [];
  const habs = query.data?.habs ?? [];
  const items = query.data?.items ?? [];
  const reload = () => qc.invalidateQueries({ queryKey: ["reservas-page"] });

  const [open, setOpen] = useState(false);
  const [sedeId, setSedeId] = useState("");
  const [habId, setHabId] = useState("");
  const [dni, setDni] = useState("");
  const [nombre, setNombre] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("14:00");
  const [adelanto, setAdelanto] = useState("");
  const [obs, setObs] = useState("");

  const nueva = () => {
    setSedeId(sedes[0]?.id ?? ""); setHabId(""); setDni(""); setNombre("");
    setFecha(new Date().toISOString().slice(0, 10)); setHora("14:00");
    setAdelanto(""); setObs(""); setOpen(true);
  };

  const crear = async () => {
    if (!sedeId || !dni.trim() || !nombre.trim() || !fecha) {
      toast.error("Sede, DNI, nombre y fecha son obligatorios"); return;
    }
    // Upsert huésped
    let huespedId: string;
    const { data: existing } = await supabase.from("huespedes").select("id").eq("dni", dni.trim()).maybeSingle();
    if (existing) huespedId = existing.id;
    else {
      const { data, error } = await supabase.from("huespedes")
        .insert({ dni: dni.trim(), nombre: nombre.trim() }).select("id").single();
      if (error) { toast.error(error.message); return; }
      huespedId = data.id;
    }
    const adelantoNum = Number(adelanto) || 0;
    const observ = `${obs ? obs + " | " : ""}${adelantoNum > 0 ? `Adelanto: S/ ${adelantoNum.toFixed(2)}` : ""}`.trim() || null;

    const { error: rErr } = await supabase.from("reservas").insert({
      sede_id: sedeId, habitacion_id: habId || null, huesped_id: huespedId,
      fecha, hora, estado: "pendiente", observaciones: observ,
      usuario_id: user?.id ?? null,
    });
    if (rErr) { toast.error(rErr.message); return; }

    if (adelantoNum > 0) {
      await supabase.from("caja").insert({
        sede_id: sedeId, usuario_id: user?.id ?? null, tipo: "ingreso",
        monto: adelantoNum, observaciones: `Adelanto reserva — ${nombre} (DNI ${dni})`,
      });
    }
    toast.success("Reserva creada"); setOpen(false); reload();
  };

  const cambiarEstado = async (r: Reserva, nuevo: Estado) => {
    const { error } = await supabase.from("reservas").update({ estado: nuevo }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Reserva actualizada"); reload();
  };

  const habsSede = habs.filter(h => !sedeId || h.sede_id === sedeId);
  const estadoColor = (e: Estado) => e === "confirmada" ? "text-emerald-600"
    : e === "cancelada" ? "text-destructive" : e === "completada" ? "text-muted-foreground" : "text-amber-600";

  if (query.isLoading && !query.data) return <TableSkeleton rows={8} />;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Reservas</h1>
          <p className="text-muted-foreground">Agenda de reservas futuras</p>
        </div>
        <Button onClick={nueva}><Plus className="h-4 w-4" /> Nueva Reserva</Button>
      </div>

      <Card>
        <CardHeader><CardTitle>{items.length} reservas</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha / Hora</TableHead>
                <TableHead>Huésped</TableHead>
                <TableHead>Habitación</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Notas</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map(r => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-semibold">{new Date(r.fecha + "T00:00").toLocaleDateString("es-PE")}</div>
                    <div className="text-xs text-muted-foreground">{r.hora?.slice(0, 5)}</div>
                  </TableCell>
                  <TableCell>
                    <div className="font-semibold">{r.huespedes?.nombre ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">DNI {r.huespedes?.dni}</div>
                  </TableCell>
                  <TableCell>{r.habitaciones?.numero ?? "Sin asignar"}</TableCell>
                  <TableCell><span className={`font-semibold capitalize ${estadoColor(r.estado)}`}>{r.estado}</span></TableCell>
                  <TableCell className="text-xs max-w-[200px] truncate">{r.observaciones ?? "—"}</TableCell>
                  <TableCell className="text-right space-x-1">
                    {r.estado === "pendiente" && (
                      <Button size="sm" variant="outline" onClick={() => cambiarEstado(r, "confirmada")}>
                        <CheckCircle2 className="h-3 w-3" /> Confirmar
                      </Button>
                    )}
                    {r.estado !== "cancelada" && r.estado !== "completada" && (
                      <Button size="sm" variant="ghost" onClick={() => cambiarEstado(r, "cancelada")}>
                        <X className="h-3 w-3" /> Cancelar
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!items.length && (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Sin reservas.
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Nueva reserva</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Sede *</Label>
              <Select value={sedeId} onValueChange={setSedeId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Habitación</Label>
              <Select value={habId} onValueChange={setHabId}>
                <SelectTrigger><SelectValue placeholder="Sin asignar" /></SelectTrigger>
                <SelectContent>
                  {habsSede.map(h => <SelectItem key={h.id} value={h.id}>Hab {h.numero}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>DNI *</Label><Input value={dni} onChange={(e) => setDni(e.target.value)} /></div>
            <div><Label>Nombre *</Label><Input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
            <div><Label>Fecha *</Label><Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
            <div><Label>Hora ingreso</Label><Input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></div>
            <div><Label>Adelanto (S/)</Label>
              <Input type="number" step="0.01" value={adelanto} onChange={(e) => setAdelanto(e.target.value)} /></div>
            <div className="sm:col-span-2">
              <Label>Observaciones</Label>
              <Input value={obs} onChange={(e) => setObs(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={crear}><Save className="h-4 w-4" /> Crear reserva</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
