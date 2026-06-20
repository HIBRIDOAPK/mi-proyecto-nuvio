import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Building2, Plus, Pencil, Save, Globe, Copy, Trash2, AlertTriangle } from "lucide-react";



export const Route = createFileRoute("/_authenticated/sedes")({
  head: () => ({ meta: [{ title: "Sedes — Nuvio-VelTaf" }] }),
  component: SedesPage,
});

interface Sede {
  id: string; nombre: string; direccion: string | null; telefono: string | null;
  ruc: string | null; activo: boolean;
  slug: string | null; tipo_negocio: string; portal_activo: boolean; portal_mensaje: string | null;
}

function SedesPage() {
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [edit, setEdit] = useState<Sede | null>(null);
  const [open, setOpen] = useState(false);

  const [delTarget, setDelTarget] = useState<Sede | null>(null);
  const [delConfirm, setDelConfirm] = useState("");
  const [delChecking, setDelChecking] = useState(false);

  const load = async () => {
    const { data } = await supabase.from("sedes").select("*").order("nombre");
    setSedes((data ?? []) as Sede[]);
  };
  useEffect(() => { load(); }, []);

  const nueva = () => {
    setEdit({ id: "", nombre: "", direccion: "", telefono: "", ruc: "", activo: true,
      slug: null, tipo_negocio: "mixto", portal_activo: true, portal_mensaje: null });
    setOpen(true);
  };

  const guardar = async () => {
    if (!edit) return;
    if (!edit.nombre.trim()) { toast.error("El nombre es obligatorio"); return; }
    const payload = {
      nombre: edit.nombre.trim(), direccion: edit.direccion, telefono: edit.telefono,
      ruc: edit.ruc, activo: edit.activo,
      slug: edit.slug?.trim() || null,
      tipo_negocio: edit.tipo_negocio,
      portal_activo: edit.portal_activo,
      portal_mensaje: edit.portal_mensaje,
    };
    const { error } = edit.id
      ? await supabase.from("sedes").update(payload).eq("id", edit.id)
      : await supabase.from("sedes").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success("Sede guardada"); setOpen(false); setEdit(null); load();
  };

  const copyLink = (slug: string | null) => {
    if (!slug) return;
    const url = `${window.location.origin}/p/${slug}`;
    navigator.clipboard.writeText(url);
    toast.success("Enlace público copiado");
  };

  const pedirEliminar = async (s: Sede) => {
    if (s.activo) { toast.error("Desactiva la sede antes de eliminarla."); return; }
    setDelChecking(true);
    try {
      const [v, c, e, r, h] = await Promise.all([
        supabase.from("ventas").select("id", { count: "exact", head: true }).eq("sede_id", s.id),
        supabase.from("caja").select("id", { count: "exact", head: true }).eq("sede_id", s.id),
        supabase.from("estadias").select("id", { count: "exact", head: true }).eq("sede_id", s.id),
        supabase.from("reservas").select("id", { count: "exact", head: true }).eq("sede_id", s.id),
        supabase.from("habitaciones").select("id", { count: "exact", head: true }).eq("sede_id", s.id),
      ]);
      const total = (v.count ?? 0) + (c.count ?? 0) + (e.count ?? 0) + (r.count ?? 0) + (h.count ?? 0);
      if (total > 0) {
        toast.error(`No se puede eliminar: la sede tiene ${total} registros asociados (ventas, caja, estadías, reservas o habitaciones).`);
        return;
      }
      setDelTarget(s); setDelConfirm("");
    } finally { setDelChecking(false); }
  };

  const confirmarEliminar = async () => {
    if (!delTarget) return;
    if (delConfirm.trim().toUpperCase() !== "ELIMINAR") {
      toast.error("Debes escribir ELIMINAR para confirmar."); return;
    }
    const { error } = await supabase.from("sedes").delete().eq("id", delTarget.id);
    if (error) { toast.error(error.message); return; }
    await (supabase as any).from("auditoria").insert({
      accion: "sede_eliminar", tabla: "sedes", registro_id: delTarget.id,
      datos: { nombre: delTarget.nombre },
    });
    toast.success("Sede eliminada");
    setDelTarget(null); setDelConfirm(""); load();
  };



  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Sedes</h1>
          <p className="text-muted-foreground">Hostales registrados en el sistema</p>
        </div>
        {isAdmin && (
          <Button onClick={nueva}><Plus className="h-4 w-4" /> Nueva Sede</Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sedes.map((s) => (
          <Card key={s.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Building2 className="h-5 w-5 text-primary" />
                  </div>
                  <CardTitle className="text-lg">{s.nombre}</CardTitle>
                </div>
                <span className={`text-xs px-2 py-1 rounded ${s.activo ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                  {s.activo ? "Activa" : "Inactiva"}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {s.direccion && <p className="text-sm text-muted-foreground">{s.direccion}</p>}
              {s.telefono && <p className="text-sm">📞 {s.telefono}</p>}
              {s.ruc && <p className="text-xs text-muted-foreground">RUC: {s.ruc}</p>}
              {s.slug && (
                <div className="flex items-center gap-2 text-xs bg-muted/40 rounded-md px-2 py-1.5">
                  <Globe className="h-3 w-3 text-primary shrink-0" />
                  <code className="truncate flex-1">/p/{s.slug}</code>
                  <Button size="sm" variant="ghost" className="h-6 px-2" onClick={() => copyLink(s.slug)}>
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
              )}
              {isAdmin && (
                <div className="flex gap-2 flex-wrap">
                  <Button size="sm" variant="outline" onClick={() => { setEdit({ ...s }); setOpen(true); }}>
                    <Pencil className="h-3 w-3" /> Editar
                  </Button>
                  {!s.activo && (
                    <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive"
                      onClick={() => pedirEliminar(s)} disabled={delChecking}>
                      <Trash2 className="h-3 w-3" /> Eliminar
                    </Button>
                  )}
                </div>
              )}

            </CardContent>

          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Editar sede" : "Nueva sede"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Nombre *</Label>
                <Input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} />
              </div>
              <div className="sm:col-span-2">
                <Label>Dirección</Label>
                <Input value={edit.direccion ?? ""} onChange={(e) => setEdit({ ...edit, direccion: e.target.value })} />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input value={edit.telefono ?? ""} onChange={(e) => setEdit({ ...edit, telefono: e.target.value })} />
              </div>
              <div>
                <Label>RUC</Label>
                <Input value={edit.ruc ?? ""} maxLength={11} onChange={(e) => setEdit({ ...edit, ruc: e.target.value })} />
              </div>
              <div className="sm:col-span-2 flex items-center gap-3">
                <Switch checked={edit.activo} onCheckedChange={(v) => setEdit({ ...edit, activo: v })} />
                <Label>Sede activa</Label>
              </div>

              <div className="sm:col-span-2 pt-2 border-t">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-2">
                  <Globe className="h-3 w-3" /> Portal público de clientes
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Identificador URL (slug)</Label>
                    <Input
                      value={edit.slug ?? ""}
                      placeholder="se genera automáticamente"
                      onChange={(e) => setEdit({ ...edit, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">URL: /p/{edit.slug || "..."}</p>
                  </div>
                  <div>
                    <Label>Tipo de negocio</Label>
                    <Select value={edit.tipo_negocio} onValueChange={(v) => setEdit({ ...edit, tipo_negocio: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hotel">Hotel (habitaciones)</SelectItem>
                        <SelectItem value="catalogo">Catálogo / Restaurante</SelectItem>
                        <SelectItem value="mixto">Mixto</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Mensaje de bienvenida</Label>
                    <Textarea
                      value={edit.portal_mensaje ?? ""}
                      maxLength={300}
                      rows={2}
                      onChange={(e) => setEdit({ ...edit, portal_mensaje: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-3">
                    <Switch checked={edit.portal_activo} onCheckedChange={(v) => setEdit({ ...edit, portal_activo: v })} />
                    <Label>Portal público activo</Label>
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>

            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={guardar}><Save className="h-4 w-4" /> Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!delTarget} onOpenChange={(o) => { if (!o) { setDelTarget(null); setDelConfirm(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Eliminar sede
            </DialogTitle>
            <DialogDescription>
              Vas a eliminar permanentemente <b>{delTarget?.nombre}</b>. Esta acción es irreversible.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Escribe <b>ELIMINAR</b> para confirmar:</Label>
            <Input value={delConfirm} onChange={(e) => setDelConfirm(e.target.value)} placeholder="ELIMINAR" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDelTarget(null); setDelConfirm(""); }}>Cancelar</Button>
            <Button variant="destructive" onClick={confirmarEliminar}
              disabled={delConfirm.trim().toUpperCase() !== "ELIMINAR"}>
              <Trash2 className="h-4 w-4" /> Eliminar definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

