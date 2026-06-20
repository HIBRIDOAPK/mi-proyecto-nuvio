import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, hasRole } from "@/hooks/use-auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { MessageCircle, Save, Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/whatsapp")({
  component: WhatsAppConfigPage,
});


type Sede = { id: string; nombre: string };
type Destinatario = { nombre: string; numero: string; rol?: string };
type Conf = {
  id: string;
  sede_id: string;
  whatsapp_admin: string | null;
  whatsapp_base_url: string | null;
  whatsapp_destinatarios: Destinatario[];
};

function WhatsAppConfigPage() {
  const { roles, loading } = useAuth();
  const isAdmin = hasRole(roles, "admin", "super_admin");

  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sedeId, setSedeId] = useState<string>("");
  const [conf, setConf] = useState<Conf | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    supabase.from("sedes").select("id,nombre").order("nombre").then(({ data }) => {
      const ss = (data ?? []) as Sede[];
      setSedes(ss);
      if (ss.length) setSedeId((prev) => prev || ss[0].id);
    });
  }, [isAdmin]);

  useEffect(() => {
    if (!sedeId) return;
    supabase.from("configuraciones").select("id,sede_id,whatsapp_admin,whatsapp_base_url,whatsapp_destinatarios")
      .eq("sede_id", sedeId).maybeSingle()
      .then(({ data }) => {
        const d = data as (Conf & { whatsapp_destinatarios: unknown }) | null;
        const dest = Array.isArray(d?.whatsapp_destinatarios) ? (d!.whatsapp_destinatarios as Destinatario[]) : [];
        setConf(d
          ? { ...(d as Conf), whatsapp_destinatarios: dest }
          : { id: "", sede_id: sedeId, whatsapp_admin: "", whatsapp_base_url: "https://wa.me/", whatsapp_destinatarios: [] });
      });
  }, [sedeId]);

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Cargando…</div>;
  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card>
          <CardHeader><CardTitle>Acceso restringido</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Solo administradores pueden configurar WhatsApp.
          </CardContent>
        </Card>
      </div>
    );
  }

  const guardar = async () => {
    if (!conf || !sedeId) return;
    setSaving(true);
    const payload = {
      sede_id: sedeId,
      whatsapp_admin: (conf.whatsapp_admin ?? "").replace(/\D/g, ""),
      whatsapp_base_url: (conf.whatsapp_base_url || "https://wa.me/").trim(),
      whatsapp_destinatarios: conf.whatsapp_destinatarios as never,
    };
    const { error } = conf.id
      ? await supabase.from("configuraciones").update(payload).eq("id", conf.id)
      : await supabase.from("configuraciones").insert(payload);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("WhatsApp configurado");
  };

  const addDestinatario = () => {
    if (!conf) return;
    setConf({ ...conf, whatsapp_destinatarios: [...conf.whatsapp_destinatarios, { nombre: "", numero: "", rol: "" }] });
  };
  const updateDest = (i: number, patch: Partial<Destinatario>) => {
    if (!conf) return;
    const next = [...conf.whatsapp_destinatarios];
    next[i] = { ...next[i], ...patch };
    setConf({ ...conf, whatsapp_destinatarios: next });
  };
  const removeDest = (i: number) => {
    if (!conf) return;
    setConf({ ...conf, whatsapp_destinatarios: conf.whatsapp_destinatarios.filter((_, idx) => idx !== i) });
  };

  const numero = (conf?.whatsapp_admin ?? "").replace(/\D/g, "");
  const base = (conf?.whatsapp_base_url || "https://wa.me/").trim();
  const previewUrl = numero ? `${base}${numero}` : "";

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
          <MessageCircle className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Configurar WhatsApp</h1>
          <p className="text-sm text-muted-foreground">
            Número y enlace base para alertas automáticas de Check-in, Check-out y Ventas.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Destino de reportes</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Sede</Label>
            <Select value={sedeId} onValueChange={setSedeId}>
              <SelectTrigger className="max-w-sm"><SelectValue placeholder="Selecciona sede" /></SelectTrigger>
              <SelectContent>
                {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {conf && (
            <>
              <div>
                <Label>Número de WhatsApp de reportes (con código de país)</Label>
                <Input
                  value={conf.whatsapp_admin ?? ""}
                  inputMode="numeric"
                  placeholder="51987654321"
                  onChange={(e) => setConf({ ...conf, whatsapp_admin: e.target.value.replace(/\D/g, "") })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Ej. Perú: <code>51</code> + número (sin el +). 
                </p>
              </div>

              <div>
                <Label>Enlace base de la API</Label>
                <Input
                  value={conf.whatsapp_base_url ?? ""}
                  placeholder="https://wa.me/"
                  onChange={(e) => setConf({ ...conf, whatsapp_base_url: e.target.value })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Por defecto <code>https://wa.me/</code>. También válido: <code>https://api.whatsapp.com/send?phone=</code>.
                </p>
              </div>

              {previewUrl && (
                <div className="rounded-md border bg-muted/40 p-3 text-xs">
                  <div className="font-medium mb-1">Vista previa del enlace</div>
                  <code className="break-all">{previewUrl}</code>
                </div>
              )}
            </>
          )}

          <Button onClick={guardar} disabled={saving || !sedeId || !conf}>
            <Save className="h-4 w-4 mr-2" /> Guardar configuración
          </Button>
        </CardContent>
      </Card>

      {conf && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              Destinatarios de reportes de cierre
              <Button size="sm" variant="outline" onClick={addDestinatario}><Plus className="h-4 w-4 mr-1" /> Agregar</Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Nombre</TableHead><TableHead>Rol</TableHead><TableHead>Número</TableHead><TableHead></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {conf.whatsapp_destinatarios.length === 0 && (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Sin destinatarios</TableCell></TableRow>
                )}
                {conf.whatsapp_destinatarios.map((d, i) => (
                  <TableRow key={i}>
                    <TableCell><Input value={d.nombre} onChange={(e) => updateDest(i, { nombre: e.target.value })} /></TableCell>
                    <TableCell><Input value={d.rol ?? ""} placeholder="Propietario / Admin" onChange={(e) => updateDest(i, { rol: e.target.value })} /></TableCell>
                    <TableCell><Input value={d.numero} placeholder="51987654321" onChange={(e) => updateDest(i, { numero: e.target.value.replace(/\D/g, "") })} /></TableCell>
                    <TableCell><Button size="icon" variant="ghost" onClick={() => removeDest(i)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground mt-3">
              Al cerrar un turno se abrirá un chat de WhatsApp por cada destinatario con el resumen del cierre.
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">¿Dónde se usa?</CardTitle></CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-1">
          <p>• Alertas automáticas al confirmar un <b>Check-in</b>.</p>
          <p>• Tickets de liquidación al hacer <b>Check-out</b>.</p>
          <p>• Reportes de <b>Cierre de caja</b> a los destinatarios configurados.</p>
        </CardContent>
      </Card>
    </div>
  );
}
