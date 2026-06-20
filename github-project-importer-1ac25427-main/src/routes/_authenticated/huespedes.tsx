import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Pencil, History, Search, Save } from "lucide-react";

export const Route = createFileRoute("/_authenticated/huespedes")({
  head: () => ({ meta: [{ title: "Huéspedes — Nuvio-VelTaf" }] }),
  component: HuespedesPage,
});

interface Huesped {
  id: string; dni: string; nombre: string; telefono: string | null;
  correo: string | null; direccion: string | null; nacionalidad: string | null;
}
interface Estadia {
  id: string; check_in: string; check_out_real: string | null;
  total: number; metodo_pago: string;
  habitaciones: { numero: string } | null;
  sedes: { nombre: string } | null;
}

function HuespedesPage() {
  const [items, setItems] = useState<Huesped[]>([]);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Huesped | null>(null);
  const [hist, setHist] = useState<Huesped | null>(null);
  const [estadias, setEstadias] = useState<Estadia[]>([]);

  const load = async () => {
    const { data } = await supabase.from("huespedes").select("*").order("nombre");
    setItems((data ?? []) as Huesped[]);
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter(h =>
      h.dni.toLowerCase().includes(t) ||
      h.nombre.toLowerCase().includes(t) ||
      (h.telefono ?? "").toLowerCase().includes(t)
    );
  }, [items, q]);

  const guardar = async () => {
    if (!edit) return;
    const { error } = await supabase.from("huespedes").update({
      nombre: edit.nombre, telefono: edit.telefono, correo: edit.correo,
      direccion: edit.direccion, nacionalidad: edit.nacionalidad,
    }).eq("id", edit.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Huésped actualizado"); setEdit(null); load();
  };

  const verHistorial = async (h: Huesped) => {
    setHist(h);
    const { data } = await supabase.from("estadias")
      .select("id,check_in,check_out_real,total,metodo_pago,habitaciones(numero),sedes(nombre)")
      .eq("huesped_id", h.id).order("check_in", { ascending: false });
    setEstadias((data ?? []) as any);
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Huéspedes</h1>
        <p className="text-muted-foreground">Base histórica de clientes</p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>{filtered.length} registros</CardTitle>
          <div className="relative max-w-sm w-full">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar por DNI, nombre o teléfono" value={q}
              onChange={(e) => setQ(e.target.value)} />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>DNI</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Nacionalidad</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(h => (
                <TableRow key={h.id}>
                  <TableCell className="font-mono">{h.dni}</TableCell>
                  <TableCell className="font-semibold">{h.nombre}</TableCell>
                  <TableCell>{h.telefono ?? "—"}</TableCell>
                  <TableCell>{h.nacionalidad ?? "—"}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="sm" variant="outline" onClick={() => verHistorial(h)}>
                      <History className="h-3 w-3" /> Historial
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEdit({ ...h })}>
                      <Pencil className="h-3 w-3" /> Editar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!filtered.length && (
                <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  Sin resultados.
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar huésped</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>DNI</Label><Input value={edit.dni} disabled /></div>
              <div><Label>Nacionalidad</Label>
                <Input value={edit.nacionalidad ?? ""} onChange={(e) => setEdit({ ...edit, nacionalidad: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Nombre</Label>
                <Input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} /></div>
              <div><Label>Teléfono</Label>
                <Input value={edit.telefono ?? ""} onChange={(e) => setEdit({ ...edit, telefono: e.target.value })} /></div>
              <div><Label>Correo</Label>
                <Input value={edit.correo ?? ""} onChange={(e) => setEdit({ ...edit, correo: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Dirección</Label>
                <Input value={edit.direccion ?? ""} onChange={(e) => setEdit({ ...edit, direccion: e.target.value })} /></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancelar</Button>
            <Button onClick={guardar}><Save className="h-4 w-4" /> Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!hist} onOpenChange={(o) => !o && setHist(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Historial — {hist?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Sede</TableHead>
                  <TableHead>Hab</TableHead>
                  <TableHead>Pago</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {estadias.map(e => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs">{new Date(e.check_in).toLocaleDateString("es-PE")}</TableCell>
                    <TableCell>{e.sedes?.nombre ?? "—"}</TableCell>
                    <TableCell>{e.habitaciones?.numero ?? "—"}</TableCell>
                    <TableCell className="uppercase text-xs">{e.metodo_pago}</TableCell>
                    <TableCell className="text-right">S/ {Number(e.total).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
                {!estadias.length && (
                  <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                    Sin estadías registradas.
                  </TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
