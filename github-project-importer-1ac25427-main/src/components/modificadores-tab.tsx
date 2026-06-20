import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Pencil, Trash2, Save, GripVertical, Sliders } from "lucide-react";

interface Sede { id: string; nombre: string; }
interface Modificador {
  id: string; nombre: string; sede_id: string | null; activo: boolean;
}
interface Opcion {
  id?: string; modificador_id?: string; nombre: string; precio: number;
  horas: number | null; orden: number;
}

export function ModificadoresTab() {
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [mods, setMods] = useState<(Modificador & { opciones: Opcion[] })[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Modificador | null>(null);
  const [opciones, setOpciones] = useState<Opcion[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [{ data: s }, { data: m }, { data: o }] = await Promise.all([
      supabase.from("sedes").select("id,nombre").order("nombre"),
      supabase.from("modificadores").select("*").order("nombre"),
      supabase.from("modificador_opciones").select("*").order("orden"),
    ]);
    setSedes((s ?? []) as Sede[]);
    const opsByMod: Record<string, Opcion[]> = {};
    (o ?? []).forEach((x: any) => {
      if (x.activo === false) return; // omitir opciones desactivadas (soft delete)
      const list = (opsByMod[x.modificador_id] ||= []);
      // Dedupe defensivo en UI: no mostrar dos opciones con el mismo nombre
      // aunque la BD tenga filas residuales de versiones previas.
      const norm = String(x.nombre ?? "").trim().toUpperCase();
      if (list.some(y => String(y.nombre ?? "").trim().toUpperCase() === norm)) return;
      list.push(x as Opcion);
    });
    setMods(((m ?? []) as Modificador[]).map(md => ({ ...md, opciones: opsByMod[md.id] ?? [] })));
  };
  useEffect(() => { load(); }, []);

  const nuevo = () => {
    setEditing({ id: "", nombre: "", sede_id: null, activo: true });
    setOpciones([{ nombre: "", precio: 0, horas: null, orden: 0 }]);
    setOpen(true);
  };
  const editar = (m: Modificador & { opciones: Opcion[] }) => {
    setEditing({ id: m.id, nombre: m.nombre, sede_id: m.sede_id, activo: m.activo });
    setOpciones(m.opciones.length ? [...m.opciones] : [{ nombre: "", precio: 0, horas: null, orden: 0 }]);
    setOpen(true);
  };

  const addOpcion = () =>
    setOpciones(os => [...os, { nombre: "", precio: 0, horas: null, orden: os.length }]);
  const updOpcion = (i: number, k: keyof Opcion, v: any) =>
    setOpciones(os => os.map((o, idx) => idx === i ? { ...o, [k]: v } : o));
  const rmOpcion = (i: number) =>
    setOpciones(os => os.filter((_, idx) => idx !== i));

  const guardar = async () => {
    if (!editing) return;
    if (!editing.nombre.trim()) { toast.error("El nombre del modificador es obligatorio"); return; }
    // Dedupe en memoria por nombre normalizado ANTES de guardar.
    const seen = new Set<string>();
    const opcs = opciones
      .filter(o => o.nombre.trim())
      .filter(o => {
        const k = o.nombre.trim().toUpperCase();
        if (seen.has(k)) return false;
        seen.add(k); return true;
      });
    if (!opcs.length) { toast.error("Agrega al menos una opción"); return; }
    setSaving(true);
    try {
      const payload = {
        nombre: editing.nombre.trim(),
        sede_id: editing.sede_id,
        activo: editing.activo,
      };
      let modId = editing.id;
      if (modId) {
        const { error } = await supabase.from("modificadores").update(payload).eq("id", modId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("modificadores").insert(payload).select("id").single();
        if (error) throw error;
        modId = data.id;
      }

      // Estrategia robusta (NUNCA borra historial):
      // - UPDATE por id: actualiza nombre/precio/horas preservando referencias en estadías/reservas.
      // - INSERT: agrega las opciones nuevas (sin id).
      // - Quitadas en UI: intenta DELETE; si tiene historial (FK), soft delete (activo=false).
      const { data: existentes } = await supabase
        .from("modificador_opciones").select("id").eq("modificador_id", modId);
      const idsExistentes = new Set((existentes ?? []).map((x: any) => x.id as string));
      const idsConservados = new Set(opcs.filter(o => o.id).map(o => o.id as string));

      for (let i = 0; i < opcs.length; i++) {
        const o = opcs[i];
        const row = {
          modificador_id: modId,
          nombre: o.nombre.trim(),
          precio: Number(o.precio) || 0,
          horas: o.horas ? Number(o.horas) : null,
          orden: i,
          activo: true,
        };
        if (o.id) {
          const { error } = await supabase.from("modificador_opciones").update(row).eq("id", o.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from("modificador_opciones").insert(row);
          if (error) throw error;
        }
      }

      const aQuitar = [...idsExistentes].filter(id => !idsConservados.has(id));
      for (const id of aQuitar) {
        const { error: dErr } = await supabase
          .from("modificador_opciones").delete().eq("id", id);
        if (dErr) {
          // Tiene historial → soft delete para no borrar referencias reales.
          await supabase.from("modificador_opciones").update({ activo: false }).eq("id", id);
        }
      }

      toast.success("Modificador guardado");
      setOpen(false); setEditing(null); load();
    } catch (e: any) {
      toast.error(e.message ?? "Error al guardar");
    } finally { setSaving(false); }
  };

  const eliminar = async (m: Modificador) => {
    if (!confirm(`¿Eliminar modificador "${m.nombre}"? Esto borrará sus opciones y asignaciones.`)) return;
    const { error } = await supabase.from("modificadores").delete().eq("id", m.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Modificador eliminado"); load();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2"><Sliders className="h-5 w-5" /> Modificadores</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Crea grupos de opciones con precio (ej. <strong>HABITACIONES SIMPLE-SMP</strong> → POR 3 HORAS S/30, POR 6 HORAS S/40…).
            Luego asígnalos a una o más habitaciones desde su ficha.
          </p>
        </div>
        <Button onClick={nuevo}><Plus className="h-4 w-4" /> Nuevo Modificador</Button>
      </CardHeader>
      <CardContent>
        {!mods.length ? (
          <div className="text-center py-10 text-muted-foreground text-sm">
            Aún no hay modificadores. Crea el primero con <strong>+ Nuevo Modificador</strong>.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {mods.map(m => (
              <div key={m.id} className="rounded-lg border p-4 space-y-3 bg-card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold uppercase tracking-wide">{m.nombre}</div>
                    <div className="text-xs text-muted-foreground">
                      {m.opciones.length} opciones · {m.activo ? "Activo" : "Inactivo"}
                      {m.sede_id ? ` · ${sedes.find(s => s.id === m.sede_id)?.nombre ?? "—"}` : " · Todas las sedes"}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => editar(m)}><Pencil className="h-3 w-3" /></Button>
                    <Button size="sm" variant="destructive" onClick={() => eliminar(m)}><Trash2 className="h-3 w-3" /></Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {m.opciones.map(o => (
                    <div key={o.id} className="rounded border bg-muted/40 px-2 py-1.5 text-xs flex justify-between">
                      <span className="truncate">{o.nombre}</span>
                      <span className="font-semibold">S/ {Number(o.precio).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar modificador" : "Nuevo modificador"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div>
                <Label>Nombre del modificador *</Label>
                <Input
                  value={editing.nombre}
                  placeholder="ej. HABITACIONES SIMPLE-SMP"
                  onChange={(e) => setEditing({ ...editing, nombre: e.target.value.toUpperCase() })}
                  className="text-base font-semibold uppercase"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Sede</Label>
                  <Select
                    value={editing.sede_id ?? "all"}
                    onValueChange={(v) => setEditing({ ...editing, sede_id: v === "all" ? null : v })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas las sedes</SelectItem>
                      {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end justify-between rounded-md border p-3">
                  <div>
                    <div className="text-sm font-medium">Activo</div>
                    <div className="text-xs text-muted-foreground">Visible al hacer check-in</div>
                  </div>
                  <Switch checked={editing.activo}
                    onCheckedChange={(v) => setEditing({ ...editing, activo: v })} />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Opciones del modificador</Label>
                  <Button type="button" variant="ghost" size="sm" onClick={addOpcion}>
                    <Plus className="h-4 w-4" /> AGREGAR OPCIÓN
                  </Button>
                </div>
                <div className="space-y-2">
                  {opciones.map((o, i) => (
                    <div key={i} className="grid grid-cols-[20px_1fr_120px_100px_36px] gap-2 items-end rounded border p-2 bg-muted/30">
                      <GripVertical className="h-4 w-4 text-muted-foreground mt-3" />
                      <div>
                        <Label className="text-[10px] uppercase">Nombre de la opción</Label>
                        <Input value={o.nombre}
                          placeholder="POR 3 HORAS"
                          onChange={(e) => updOpcion(i, "nombre", e.target.value.toUpperCase())} />
                      </div>
                      <div>
                        <Label className="text-[10px] uppercase">Precio (S/)</Label>
                        <Input type="number" step="0.01" value={o.precio}
                          onChange={(e) => updOpcion(i, "precio", Number(e.target.value))} />
                      </div>
                      <div>
                        <Label className="text-[10px] uppercase">Horas</Label>
                        <Input type="number" step="0.5" value={o.horas ?? ""}
                          placeholder="—"
                          onChange={(e) => updOpcion(i, "horas", e.target.value === "" ? null : Number(e.target.value))} />
                      </div>
                      <Button type="button" variant="ghost" size="icon" onClick={() => rmOpcion(i)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  El campo <strong>Horas</strong> es opcional: si lo defines, el sistema calculará automáticamente la hora de salida esperada y el sobretiempo en el check-out.
                </p>
              </div>

              {editing.id && (
                <Button type="button" variant="outline" className="w-full" onClick={() => eliminar(editing)}>
                  <Trash2 className="h-4 w-4 text-destructive" /> ELIMINAR MODIFICADOR
                </Button>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancelar</Button>
            <Button onClick={guardar} disabled={saving}><Save className="h-4 w-4" /> Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
