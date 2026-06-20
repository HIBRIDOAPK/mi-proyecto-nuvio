import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { Plus, Pencil, Trash2, Save, Building2, Ticket, ListTree, Printer as PrinterIcon, Lock, Clock, Sliders, ShieldAlert } from "lucide-react";
import { ImpresorasTab } from "@/components/impresoras-tab";
import { ModificadoresTab } from "@/components/modificadores-tab";
import { EliminarCuentaTab } from "@/components/eliminar-cuenta-tab";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/_authenticated/configuracion")({
  head: () => ({ meta: [{ title: "Configuración — Nuvio-VelTaf" }] }),
  component: ConfiguracionPage,
});

type Tipo = "simple" | "matrimonial" | "doble_cama" | "suite";
const TIPOS: { v: Tipo; l: string }[] = [
  { v: "simple", l: "Simple" },
  { v: "matrimonial", l: "Matrimonial" },
  { v: "doble_cama", l: "Doble Cama" },
  { v: "suite", l: "Suite (Jacuzzi)" },
];

interface Sede { id: string; nombre: string; }
interface Hab {
  id: string; numero: string; piso: number; tipo: Tipo;
  sede_id: string; precio_base: number;
}
interface Plan { id: string; nombre: string; horas: number; precio: number; }
interface Tarifa { id: string; plan_id: string; tipo: Tipo; precio: number; }
interface Config {
  id: string; sede_id: string | null; nombre_hostal: string;
  razon_social: string | null; ruc: string | null;
  direccion: string | null; telefono: string | null;
  whatsapp_admin: string | null;
  whatsapp_base_url: string | null;
}

function ConfiguracionPage() {
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");

  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          Solo los administradores pueden acceder a Configuración.
        </CardContent></Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-3xl font-bold">Configuración</h1>
        <p className="text-muted-foreground">Habitaciones, tarifas y datos del ticket</p>
      </div>
      <Tabs defaultValue="habitaciones" className="w-full">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="habitaciones" className="gap-2"><Building2 className="h-4 w-4" />Habitaciones</TabsTrigger>
          <TabsTrigger value="modificadores" className="gap-2"><Sliders className="h-4 w-4" />Modificadores</TabsTrigger>
          <TabsTrigger value="tarifas" className="gap-2"><ListTree className="h-4 w-4" />Tarifas (legacy)</TabsTrigger>
          <TabsTrigger value="ticket" className="gap-2"><Ticket className="h-4 w-4" />Datos del Ticket</TabsTrigger>
          <TabsTrigger value="impresoras" className="gap-2"><PrinterIcon className="h-4 w-4" />Impresoras</TabsTrigger>
          <TabsTrigger value="cuenta" className="gap-2 text-destructive data-[state=active]:text-destructive"><ShieldAlert className="h-4 w-4" />Cuenta</TabsTrigger>
        </TabsList>
        <TabsContent value="habitaciones"><HabitacionesTab /></TabsContent>
        <TabsContent value="modificadores"><ModificadoresTab /></TabsContent>
        <TabsContent value="tarifas"><TarifasTab /></TabsContent>
        <TabsContent value="ticket"><TicketTab /></TabsContent>
        <TabsContent value="impresoras"><ImpresorasTab /></TabsContent>
        <TabsContent value="cuenta"><EliminarCuentaTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ───────────────── Habitaciones Tab ───────────────── */
function HabitacionesTab() {
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [habs, setHabs] = useState<Hab[]>([]);
  const [editing, setEditing] = useState<Hab | null>(null);
  const [open, setOpen] = useState(false);
  const [modificadores, setModificadores] = useState<{ id: string; nombre: string; sede_id: string | null; activo: boolean }[]>([]);
  const [assignedMods, setAssignedMods] = useState<string[]>([]);

  const load = async () => {
    const [{ data: s }, { data: h }, { data: m }] = await Promise.all([
      supabase.from("sedes").select("id,nombre").order("nombre"),
      supabase.from("habitaciones").select("id,numero,piso,tipo,sede_id,precio_base")
        .order("piso").order("numero"),
      supabase.from("modificadores").select("id,nombre,sede_id,activo").eq("activo", true).order("nombre"),
    ]);
    setSedes((s ?? []) as Sede[]);
    setHabs((h ?? []) as Hab[]);
    setModificadores((m ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const nuevo = () => {
    setEditing({
      id: "", numero: "", piso: 1, tipo: "simple",
      sede_id: sedes[0]?.id ?? "", precio_base: 0,
    });
    setAssignedMods([]);
    setOpen(true);
  };

  const abrirEditar = async (h: Hab) => {
    setEditing(h);
    const { data } = await supabase.from("habitacion_modificadores")
      .select("modificador_id").eq("habitacion_id", h.id);
    setAssignedMods((data ?? []).map((r: any) => r.modificador_id));
    setOpen(true);
  };

  const guardar = async () => {
    if (!editing) return;
    if (!editing.numero.trim() || !editing.sede_id) {
      toast.error("Número y sede son obligatorios"); return;
    }
    const payload = {
      numero: editing.numero.trim(),
      piso: editing.piso,
      tipo: editing.tipo,
      sede_id: editing.sede_id,
      precio_base: editing.precio_base,
    };
    let habId = editing.id;
    if (habId) {
      const { error } = await supabase.from("habitaciones").update(payload).eq("id", habId);
      if (error) { toast.error(error.message); return; }
    } else {
      const { data, error } = await supabase.from("habitaciones").insert(payload).select("id").single();
      if (error) { toast.error(error.message); return; }
      habId = data.id;
    }
    // Sync assignments
    await supabase.from("habitacion_modificadores").delete().eq("habitacion_id", habId);
    if (assignedMods.length) {
      await supabase.from("habitacion_modificadores").insert(
        assignedMods.map(mid => ({ habitacion_id: habId, modificador_id: mid }))
      );
    }
    toast.success("Habitación guardada");
    setOpen(false); setEditing(null); load();
  };

  const eliminar = async (h: Hab) => {
    if (!confirm(`¿Eliminar habitación ${h.numero}?`)) return;
    const { error } = await supabase.from("habitaciones").delete().eq("id", h.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Habitación eliminada"); load();
  };

  const toggleMod = (id: string) => {
    setAssignedMods(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id]);
  };

  const modsParaSede = modificadores.filter(m =>
    !m.sede_id || !editing?.sede_id || m.sede_id === editing.sede_id
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Habitaciones ({habs.length})</CardTitle>
        <Button onClick={nuevo} disabled={!sedes.length}>
          <Plus className="h-4 w-4" /> Agregar Habitación
        </Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Piso</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>Precio base</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {habs.map((h) => (
              <TableRow key={h.id}>
                <TableCell className="font-semibold">{h.numero}</TableCell>
                <TableCell>{h.piso}</TableCell>
                <TableCell>{TIPOS.find((t) => t.v === h.tipo)?.l ?? h.tipo}</TableCell>
                <TableCell>{sedes.find((s) => s.id === h.sede_id)?.nombre ?? "—"}</TableCell>
                <TableCell>S/ {Number(h.precio_base).toFixed(2)}</TableCell>
                <TableCell className="text-right space-x-2">
                  <Button size="sm" variant="outline" onClick={() => abrirEditar(h)}>
                    <Pencil className="h-3 w-3" /> Editar
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => eliminar(h)}>
                    <Trash2 className="h-3 w-3" /> Eliminar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!habs.length && (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                Sin habitaciones. Agrega la primera.
              </TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar habitación" : "Nueva habitación"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Número *</Label>
                <Input value={editing.numero}
                  onChange={(e) => setEditing({ ...editing, numero: e.target.value })} />
              </div>
              <div>
                <Label>Piso</Label>
                <Select value={String(editing.piso)}
                  onValueChange={(v) => setEditing({ ...editing, piso: Number(v) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((p) => (
                      <SelectItem key={p} value={String(p)}>Piso {p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Tipo</Label>
                <Select value={editing.tipo}
                  onValueChange={(v) => setEditing({ ...editing, tipo: v as Tipo })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS.map((t) => <SelectItem key={t.v} value={t.v}>{t.l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label>Sede</Label>
                <Select value={editing.sede_id}
                  onValueChange={(v) => setEditing({ ...editing, sede_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecciona sede" /></SelectTrigger>
                  <SelectContent>
                    {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-2 space-y-2">
                <Label className="flex items-center gap-2">
                  <Sliders className="h-4 w-4" /> Modificadores asignados
                </Label>
                <div className="rounded-md border p-3 max-h-56 overflow-y-auto space-y-2 bg-muted/20">
                  {modsParaSede.length === 0 && (
                    <div className="text-xs text-muted-foreground">
                      No hay modificadores creados. Ve a la pestaña <strong>Modificadores</strong> para crearlos.
                    </div>
                  )}
                  {modsParaSede.map(m => (
                    <label key={m.id} className="flex items-center gap-2 cursor-pointer text-sm">
                      <Checkbox checked={assignedMods.includes(m.id)} onCheckedChange={() => toggleMod(m.id)} />
                      <span className="font-medium">{m.nombre}</span>
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Las opciones de los modificadores marcados aparecerán al recepcionista al hacer check-in en esta habitación.
                </p>
              </div>

              <div className="sm:col-span-2 rounded-lg border border-dashed bg-muted/40 p-3 text-xs text-muted-foreground flex items-start gap-2">
                <Lock className="h-4 w-4 mt-0.5 shrink-0" />
                <span>
                  El <strong>precio</strong> ya no se fija aquí. Se aplica automáticamente desde la opción del
                  <strong> modificador</strong> que elija el cliente en check-in. El recepcionista no puede editar montos.
                </span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={guardar}><Save className="h-4 w-4" />Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

/* ───────── Gestor Dinámico de Tarifas por Tiempo ───────── */
function TarifasTab() {
  const [planes, setPlanes] = useState<(Plan & { activo: boolean })[]>([]);
  const [tarifas, setTarifas] = useState<Record<string, Record<Tipo, number>>>({});
  const [saving, setSaving] = useState(false);
  const [planDialog, setPlanDialog] = useState(false);
  const [editingPlan, setEditingPlan] = useState<{ id: string; nombre: string; horas: number; precio: number; activo: boolean } | null>(null);

  const load = async () => {
    const [{ data: p }, { data: t }] = await Promise.all([
      supabase.from("planes").select("id,nombre,horas,precio,activo").order("horas"),
      supabase.from("tarifas").select("id,plan_id,tipo,precio"),
    ]);
    setPlanes((p ?? []) as any);
    const map: Record<string, Record<Tipo, number>> = {};
    (t ?? []).forEach((row: any) => {
      map[row.plan_id] = map[row.plan_id] ?? ({} as Record<Tipo, number>);
      map[row.plan_id][row.tipo as Tipo] = Number(row.precio);
    });
    setTarifas(map);
  };
  useEffect(() => { load(); }, []);

  const nuevoPlan = () => {
    setEditingPlan({ id: "", nombre: "", horas: 3, precio: 0, activo: true });
    setPlanDialog(true);
  };

  const guardarPlan = async () => {
    if (!editingPlan) return;
    if (!editingPlan.nombre.trim() || editingPlan.horas <= 0) {
      toast.error("Nombre y horas (>0) son obligatorios"); return;
    }
    const payload = {
      nombre: editingPlan.nombre.trim(),
      horas: editingPlan.horas,
      precio: editingPlan.precio,
      activo: editingPlan.activo,
    };
    const { error } = editingPlan.id
      ? await supabase.from("planes").update(payload).eq("id", editingPlan.id)
      : await supabase.from("planes").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success("Plan guardado");
    setPlanDialog(false); setEditingPlan(null); load();
  };

  const eliminarPlan = async (p: { id: string; nombre: string }) => {
    if (!confirm(`¿Eliminar el plan "${p.nombre}"? Se borrarán sus tarifas.`)) return;
    const { error } = await supabase.from("planes").delete().eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Plan eliminado"); load();
  };

  const setPrecio = (planId: string, tipo: Tipo, v: string) => {
    setTarifas((m) => ({
      ...m,
      [planId]: { ...(m[planId] ?? ({} as Record<Tipo, number>)), [tipo]: Number(v) || 0 },
    }));
  };

  const guardarTarifas = async () => {
    setSaving(true);
    try {
      const rows: { plan_id: string; tipo: Tipo; precio: number }[] = [];
      for (const p of planes) {
        for (const t of TIPOS) {
          rows.push({ plan_id: p.id, tipo: t.v, precio: tarifas[p.id]?.[t.v] ?? 0 });
        }
      }
      const { error } = await supabase.from("tarifas")
        .upsert(rows, { onConflict: "plan_id,tipo" });
      if (error) throw error;
      toast.success("Tarifas guardadas");
    } catch (e: any) {
      toast.error(e.message ?? "Error al guardar");
    } finally { setSaving(false); }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" /> Planes de Tiempo
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Define los rangos de estadía que el recepcionista podrá elegir (3h, 6h, 12h, noche, día completo…).
            </p>
          </div>
          <Button onClick={nuevoPlan}>
            <Plus className="h-4 w-4" /> Añadir Plan de Tiempo
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Horas</TableHead>
                <TableHead>Precio referencial (S/)</TableHead>
                <TableHead>Activo</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {planes.map((p) => (
                <TableRow key={p.id} className={!p.activo ? "opacity-50" : ""}>
                  <TableCell className="font-semibold">{p.nombre}</TableCell>
                  <TableCell>{p.horas} h</TableCell>
                  <TableCell>S/ {Number(p.precio).toFixed(2)}</TableCell>
                  <TableCell>{p.activo ? "Sí" : "No"}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Button size="sm" variant="outline"
                      onClick={() => { setEditingPlan({ ...p }); setPlanDialog(true); }}>
                      <Pencil className="h-3 w-3" /> Editar
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => eliminarPlan(p)}>
                      <Trash2 className="h-3 w-3" /> Eliminar
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!planes.length && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                  Sin planes. Añade el primero con "+ Añadir Plan de Tiempo".
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Tarifa por Plan × Tipo de Habitación (S/)</CardTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Estos son los montos finales que el sistema aplicará automáticamente al hacer check-in.
            </p>
          </div>
          <Button onClick={guardarTarifas} disabled={saving || !planes.length}>
            <Save className="h-4 w-4" /> Guardar tarifas
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Plan</TableHead>
                  {TIPOS.map((t) => <TableHead key={t.v}>{t.l}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {planes.filter(p => p.activo).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-semibold">
                      {p.nombre}
                      <div className="text-xs text-muted-foreground">{p.horas} h</div>
                    </TableCell>
                    {TIPOS.map((t) => (
                      <TableCell key={t.v}>
                        <Input type="number" step="0.01" className="w-28"
                          value={tarifas[p.id]?.[t.v] ?? 0}
                          onChange={(e) => setPrecio(p.id, t.v, e.target.value)} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
                {!planes.filter(p => p.activo).length && (
                  <TableRow><TableCell colSpan={TIPOS.length + 1} className="text-center text-muted-foreground py-6">
                    Activa al menos un plan para definir tarifas.
                  </TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={planDialog} onOpenChange={setPlanDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPlan?.id ? "Editar plan de tiempo" : "Nuevo plan de tiempo"}</DialogTitle>
          </DialogHeader>
          {editingPlan && (
            <div className="grid gap-3">
              <div>
                <Label>Nombre del plan *</Label>
                <Input value={editingPlan.nombre}
                  placeholder="ej. 3 horas, Noche, Día completo"
                  onChange={(e) => setEditingPlan({ ...editingPlan, nombre: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Duración (horas) *</Label>
                  <Input type="number" min={1} value={editingPlan.horas}
                    onChange={(e) => setEditingPlan({ ...editingPlan, horas: Math.max(1, Number(e.target.value)) })} />
                </div>
                <div>
                  <Label>Monto referencial (S/)</Label>
                  <Input type="number" step="0.01" value={editingPlan.precio}
                    onChange={(e) => setEditingPlan({ ...editingPlan, precio: Number(e.target.value) })} />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <div>
                  <div className="text-sm font-medium">Plan activo</div>
                  <div className="text-xs text-muted-foreground">Solo los planes activos aparecen al hacer check-in.</div>
                </div>
                <Switch checked={editingPlan.activo}
                  onCheckedChange={(v) => setEditingPlan({ ...editingPlan, activo: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanDialog(false)}>Cancelar</Button>
            <Button onClick={guardarPlan}><Save className="h-4 w-4" />Guardar plan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ───────────────── Ticket / Datos del negocio Tab ───────────────── */
function TicketTab() {
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sedeId, setSedeId] = useState<string>("");
  const [conf, setConf] = useState<Config | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const ss = (data ?? []) as Sede[];
      setSedes(ss);
      if (ss.length && !sedeId) setSedeId(ss[0].id);
    });
  }, []);

  useEffect(() => {
    if (!sedeId) return;
    supabase.from("configuraciones").select("*").eq("sede_id", sedeId).maybeSingle()
      .then(({ data }) => setConf((data as Config) ?? {
        id: "", sede_id: sedeId, nombre_hostal: "Nuvio-VelTaf",
        razon_social: "", ruc: "", direccion: "", telefono: "",
        whatsapp_admin: "", whatsapp_base_url: "https://wa.me/",
      }));
  }, [sedeId]);

  const guardar = async () => {
    if (!conf || !sedeId) return;
    setSaving(true);
    const payload = {
      sede_id: sedeId,
      nombre_hostal: conf.nombre_hostal || "Nuvio-VelTaf",
      razon_social: conf.razon_social,
      ruc: conf.ruc,
      direccion: conf.direccion,
      telefono: conf.telefono,
      whatsapp_admin: conf.whatsapp_admin,
      whatsapp_base_url: conf.whatsapp_base_url || "https://wa.me/",
    };
    const { error } = conf.id
      ? await supabase.from("configuraciones").update(payload).eq("id", conf.id)
      : await supabase.from("configuraciones").insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Configuración guardada");
    supabase.from("configuraciones").select("*").eq("sede_id", sedeId).maybeSingle()
      .then(({ data }) => data && setConf(data as Config));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos del ticket y alerta WhatsApp</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label>Sede</Label>
          <Select value={sedeId} onValueChange={setSedeId}>
            <SelectTrigger className="max-w-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {conf && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Nombre del hostal</Label>
              <Input value={conf.nombre_hostal ?? ""}
                onChange={(e) => setConf({ ...conf, nombre_hostal: e.target.value })} />
            </div>
            <div>
              <Label>Razón social</Label>
              <Input value={conf.razon_social ?? ""}
                onChange={(e) => setConf({ ...conf, razon_social: e.target.value })} />
            </div>
            <div>
              <Label>RUC</Label>
              <Input value={conf.ruc ?? ""} maxLength={11}
                onChange={(e) => setConf({ ...conf, ruc: e.target.value })} />
            </div>
            <div>
              <Label>Teléfono</Label>
              <Input value={conf.telefono ?? ""}
                onChange={(e) => setConf({ ...conf, telefono: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <Label>Dirección</Label>
              <Input value={conf.direccion ?? ""}
                onChange={(e) => setConf({ ...conf, direccion: e.target.value })} />
            </div>
            <div className="sm:col-span-2 rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-3">
              <div>
                <h3 className="font-semibold text-base">Administrador — Alertas de Ventas por WhatsApp</h3>
                <p className="text-xs text-muted-foreground">
                  Define el número y el link base. Cada venta nueva se enviará automáticamente a este destino.
                </p>
              </div>
              <div>
                <Label>Número de WhatsApp del administrador (con código país, ej. 51987654321)</Label>
                <Input value={conf.whatsapp_admin ?? ""} inputMode="numeric"
                  placeholder="51999999999"
                  onChange={(e) => setConf({ ...conf, whatsapp_admin: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div>
                <Label>Link base de WhatsApp</Label>
                <Input value={conf.whatsapp_base_url ?? ""}
                  placeholder="https://wa.me/"
                  onChange={(e) => setConf({ ...conf, whatsapp_base_url: e.target.value })} />
                <p className="text-xs text-muted-foreground mt-1">
                  Ejemplos: <code>https://wa.me/</code> o <code>https://api.whatsapp.com/send?phone=</code>. El número se concatena al final.
                </p>
              </div>
            </div>
          </div>
        )}
        <Button onClick={guardar} disabled={saving || !sedeId}>
          <Save className="h-4 w-4" /> Guardar configuración
        </Button>
      </CardContent>
    </Card>
  );
}
