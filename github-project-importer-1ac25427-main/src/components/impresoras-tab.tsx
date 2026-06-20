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
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Pencil, Trash2, Save, Printer as PrinterIcon, Zap } from "lucide-react";
import { printTicket, type Impresora, type PrinterInterface, type PaperWidth } from "@/lib/printer";

interface Sede { id: string; nombre: string; }

const EMPTY: Impresora = {
  id: "", sede_id: null, nombre: "", interfaz: "ethernet",
  ip: "", puerto: 9100, ancho_papel: "80",
  imprimir_recibos: true, imprimir_pedidos: false,
  auto_imprimir: true, agrupar_articulos: true, activa: true,
};

export function ImpresorasTab() {
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [items, setItems] = useState<Impresora[]>([]);
  const [editing, setEditing] = useState<Impresora | null>(null);
  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);

  const load = async () => {
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("sedes").select("id,nombre").order("nombre"),
      supabase.from("impresoras").select("*").order("nombre"),
    ]);
    setSedes((s ?? []) as Sede[]);
    setItems((p ?? []) as unknown as Impresora[]);
  };
  useEffect(() => { load(); }, []);

  const nuevo = () => {
    setEditing({ ...EMPTY, sede_id: sedes[0]?.id ?? null });
    setOpen(true);
  };

  const guardar = async () => {
    if (!editing) return;
    if (!editing.nombre.trim()) { toast.error("El nombre es obligatorio"); return; }
    if (editing.interfaz === "ethernet" && !editing.ip?.trim()) {
      toast.error("La dirección IP es obligatoria para impresoras Ethernet"); return;
    }
    const payload = {
      sede_id: editing.sede_id,
      nombre: editing.nombre.trim(),
      interfaz: editing.interfaz,
      ip: editing.interfaz === "ethernet" ? editing.ip?.trim() : null,
      puerto: editing.puerto || 9100,
      ancho_papel: editing.ancho_papel,
      imprimir_recibos: editing.imprimir_recibos,
      imprimir_pedidos: editing.imprimir_pedidos,
      auto_imprimir: editing.auto_imprimir,
      agrupar_articulos: editing.agrupar_articulos,
      activa: editing.activa,
    };
    const { error } = editing.id
      ? await supabase.from("impresoras").update(payload).eq("id", editing.id)
      : await supabase.from("impresoras").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success("Impresora guardada");
    setOpen(false); setEditing(null); load();
  };

  const eliminar = async (p: Impresora) => {
    if (!confirm(`¿Eliminar impresora "${p.nombre}"?`)) return;
    const { error } = await supabase.from("impresoras").delete().eq("id", p.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Impresora eliminada"); load();
  };

  const probar = async (p: Impresora) => {
    setTesting(p.id);
    try {
      await printTicket(p, {
        titulo: "IMPRESIÓN DE PRUEBA",
        encabezado: ["Nuvio-VelTaf", new Date().toLocaleString("es-PE")],
        cuerpo: [
          `Impresora: ${p.nombre}`,
          `Interfaz : ${p.interfaz.toUpperCase()}`,
          p.interfaz === "ethernet" ? `Destino  : ${p.ip}:${p.puerto}` : "",
          `Ancho    : ${p.ancho_papel} mm`,
        ].filter(Boolean),
        pieDePagina: ["✓ Conexión OK", "Gracias"],
      });
      toast.success("Ticket de prueba enviado");
    } catch (e: any) {
      toast.error(`Falló la prueba: ${e.message ?? e}`);
    } finally {
      setTesting(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <PrinterIcon className="h-5 w-5" /> Impresoras térmicas ({items.length})
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Las impresoras Ethernet requieren un pequeño puente HTTP en la red local
            (por defecto <code>http://localhost:9110/print</code>). Bluetooth y USB
            usan los APIs nativos del navegador.
          </p>
        </div>
        <Button onClick={nuevo}><Plus className="h-4 w-4" /> Añadir impresora</Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Interfaz</TableHead>
              <TableHead>Destino</TableHead>
              <TableHead>Ancho</TableHead>
              <TableHead>Sede</TableHead>
              <TableHead>Reglas</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => (
              <TableRow key={p.id} className={!p.activa ? "opacity-50" : ""}>
                <TableCell className="font-semibold">{p.nombre}</TableCell>
                <TableCell className="uppercase text-xs">{p.interfaz}</TableCell>
                <TableCell className="text-xs">
                  {p.interfaz === "ethernet" ? `${p.ip ?? "—"}:${p.puerto}` : "—"}
                </TableCell>
                <TableCell>{p.ancho_papel} mm</TableCell>
                <TableCell>{sedes.find(s => s.id === p.sede_id)?.nombre ?? "—"}</TableCell>
                <TableCell className="text-xs space-x-1">
                  {p.imprimir_recibos && <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary">Recibos</span>}
                  {p.imprimir_pedidos && <span className="px-1.5 py-0.5 rounded bg-accent/40">Pedidos</span>}
                  {p.auto_imprimir && <span className="px-1.5 py-0.5 rounded bg-secondary">Auto</span>}
                </TableCell>
                <TableCell className="text-right space-x-2">
                  <Button size="sm" variant="outline" disabled={testing === p.id}
                    onClick={() => probar(p)}>
                    <Zap className="h-3 w-3" /> {testing === p.id ? "Enviando…" : "Prueba"}
                  </Button>
                  <Button size="sm" variant="outline"
                    onClick={() => { setEditing(p); setOpen(true); }}>
                    <Pencil className="h-3 w-3" /> Editar
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => eliminar(p)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!items.length && (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                Sin impresoras configuradas.
              </TableCell></TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar impresora" : "Nueva impresora"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Nombre *</Label>
                <Input value={editing.nombre} placeholder="CAJA, COCINA…"
                  onChange={(e) => setEditing({ ...editing, nombre: e.target.value })} />
              </div>

              <div>
                <Label>Interfaz</Label>
                <Select value={editing.interfaz}
                  onValueChange={(v) => setEditing({ ...editing, interfaz: v as PrinterInterface })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ethernet">Ethernet (IP)</SelectItem>
                    <SelectItem value="bluetooth">Bluetooth</SelectItem>
                    <SelectItem value="usb">USB</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Ancho de papel</Label>
                <Select value={editing.ancho_papel}
                  onValueChange={(v) => setEditing({ ...editing, ancho_papel: v as PaperWidth })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="80">80 mm</SelectItem>
                    <SelectItem value="58">58 mm</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {editing.interfaz === "ethernet" && (
                <>
                  <div>
                    <Label>Dirección IP *</Label>
                    <Input value={editing.ip ?? ""} placeholder="192.168.1.222"
                      onChange={(e) => setEditing({ ...editing, ip: e.target.value })} />
                  </div>
                  <div>
                    <Label>Puerto</Label>
                    <Input type="number" value={editing.puerto}
                      onChange={(e) => setEditing({ ...editing, puerto: Number(e.target.value) || 9100 })} />
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <Label>Sede</Label>
                <Select value={editing.sede_id ?? ""}
                  onValueChange={(v) => setEditing({ ...editing, sede_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecciona sede" /></SelectTrigger>
                  <SelectContent>
                    {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-2 space-y-3 rounded-lg border p-3">
                <div className="text-sm font-semibold">Reglas de automatización</div>

                <SwitchRow
                  label="Imprimir recibos y cuentas"
                  hint="Caja / Check-out / Ventas de mostrador"
                  checked={editing.imprimir_recibos}
                  onChange={(v) => setEditing({ ...editing, imprimir_recibos: v })} />

                <SwitchRow
                  label="Imprimir pedidos"
                  hint="Comandas para cocina / barra"
                  checked={editing.imprimir_pedidos}
                  onChange={(v) => setEditing({ ...editing, imprimir_pedidos: v })} />

                <SwitchRow
                  label="Imprimir automáticamente"
                  hint="Dispara la impresión al liquidar — sin diálogo previo"
                  checked={editing.auto_imprimir}
                  onChange={(v) => setEditing({ ...editing, auto_imprimir: v })} />

                <SwitchRow
                  label="Agrupar artículos idénticos"
                  hint="Suma cantidades en una sola línea del ticket"
                  checked={editing.agrupar_articulos}
                  onChange={(v) => setEditing({ ...editing, agrupar_articulos: v })} />

                <SwitchRow
                  label="Impresora activa"
                  checked={editing.activa}
                  onChange={(v) => setEditing({ ...editing, activa: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={guardar}><Save className="h-4 w-4" /> Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SwitchRow({
  label, hint, checked, onChange,
}: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
