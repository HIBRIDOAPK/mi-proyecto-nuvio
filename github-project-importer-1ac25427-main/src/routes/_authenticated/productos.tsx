import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, hasRole } from "@/hooks/use-auth";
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
import { Plus, Pencil, PackagePlus, Save, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const STOCK_BAJO_PRODUCTOS = 5;

export const Route = createFileRoute("/_authenticated/productos")({
  head: () => ({ meta: [{ title: "Productos — Nuvio-VelTaf" }] }),
  component: ProductosPage,
});

type Categoria = "bebidas" | "snacks" | "aseo" | "extras";
const CATS: { v: Categoria; l: string }[] = [
  { v: "bebidas", l: "Bebidas" },
  { v: "snacks", l: "Snacks" },
  { v: "aseo", l: "Aseo" },
  { v: "extras", l: "Extras" },
];

interface Sede { id: string; nombre: string; }
interface Producto {
  id: string; sede_id: string; nombre: string;
  categoria: Categoria; precio: number; stock: number; activo: boolean;
}

function ProductosPage() {
  const { user, roles } = useAuth();
  const isAdmin = hasRole(roles, "admin", "super_admin");
  // Recepcionista solo puede ver e ingresar stock (mercadería entrante).
  // No puede editar precios, crear/eliminar productos ni restar stock.
  const soloIngresos = !isAdmin;
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sedeId, setSedeId] = useState<string>("all");
  const [items, setItems] = useState<Producto[]>([]);
  const [edit, setEdit] = useState<Producto | null>(null);
  const [openEdit, setOpenEdit] = useState(false);
  const [stockItem, setStockItem] = useState<Producto | null>(null);
  const [stockDelta, setStockDelta] = useState<string>("");

  const load = async () => {
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("sedes").select("id,nombre").order("nombre"),
      supabase.from("productos").select("*").order("nombre"),
    ]);
    setSedes((s ?? []) as Sede[]);
    setItems((p ?? []) as Producto[]);
  };
  useEffect(() => { load(); }, []);

  const filtered = sedeId === "all" ? items : items.filter(i => i.sede_id === sedeId);

  const nuevo = () => {
    setEdit({
      id: "", sede_id: sedes[0]?.id ?? "", nombre: "",
      categoria: "bebidas", precio: 0, stock: 0, activo: true,
    });
    setOpenEdit(true);
  };

  const guardar = async () => {
    if (!edit) return;
    if (!edit.nombre.trim() || !edit.sede_id) { toast.error("Nombre y sede son obligatorios"); return; }
    const payload = {
      sede_id: edit.sede_id, nombre: edit.nombre.trim(),
      categoria: edit.categoria, precio: edit.precio, stock: edit.stock, activo: edit.activo,
    };
    const { error } = edit.id
      ? await supabase.from("productos").update(payload).eq("id", edit.id)
      : await supabase.from("productos").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success("Producto guardado");
    setOpenEdit(false); setEdit(null); load();
  };

  const ajustarStock = async () => {
    if (!stockItem) return;
    const delta = parseInt(stockDelta, 10);
    if (!Number.isFinite(delta) || delta === 0) { toast.error("Ingresa una cantidad válida"); return; }
    if (soloIngresos && delta < 0) { toast.error("Recepción solo puede sumar mercadería entrante"); return; }
    const nuevoStock = stockItem.stock + delta;
    if (nuevoStock < 0) { toast.error("El stock no puede ser negativo"); return; }
    const { error } = await supabase.from("productos").update({ stock: nuevoStock }).eq("id", stockItem.id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("inventario_movimientos").insert({
      producto_id: stockItem.id, tipo: delta > 0 ? "entrada" : "salida",
      cantidad: Math.abs(delta), observaciones: soloIngresos ? "Ingreso de mercadería" : "Ajuste manual", usuario_id: user?.id ?? null,
    });
    toast.success(`Stock actualizado: ${stockItem.stock} → ${nuevoStock}`);
    setStockItem(null); setStockDelta(""); load();
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Productos e Inventario</h1>
          <p className="text-muted-foreground">Catálogo de bebidas, snacks y extras</p>
        </div>
        <div className="flex gap-2">
          <Select value={sedeId} onValueChange={setSedeId}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas las sedes</SelectItem>
              {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
          {!soloIngresos && (
            <Button onClick={nuevo} disabled={!sedes.length}>
              <Plus className="h-4 w-4" /> Agregar Producto
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>{filtered.length} productos</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Sede</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="text-right">Stock</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(p => (
                <TableRow key={p.id}>
                  <TableCell className="font-semibold">{p.nombre}</TableCell>
                  <TableCell>{CATS.find(c => c.v === p.categoria)?.l}</TableCell>
                  <TableCell>{sedes.find(s => s.id === p.sede_id)?.nombre ?? "—"}</TableCell>
                  <TableCell className="text-right">S/ {Number(p.precio).toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    {(() => {
                      const bajo = p.stock < STOCK_BAJO_PRODUCTOS;
                      return (
                        <span className="inline-flex items-center gap-2 justify-end">
                          <span className={bajo ? "text-destructive font-bold" : "font-semibold"}>{p.stock}</span>
                          {bajo && (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3 w-3" /> Stock bajo
                            </Badge>
                          )}
                        </span>
                      );
                    })()}
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    {!soloIngresos && (
                      <Button size="sm" variant="outline" onClick={() => { setEdit(p); setOpenEdit(true); }}>
                        <Pencil className="h-3 w-3" /> Editar
                      </Button>
                    )}
                    <Button size="sm" onClick={() => { setStockItem(p); setStockDelta(""); }}>
                      <PackagePlus className="h-3 w-3" /> {soloIngresos ? "Ingresar Stock" : "Ajustar Stock"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!filtered.length && (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Sin productos. Agrega el primero.
                </TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={openEdit} onOpenChange={setOpenEdit}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Editar producto" : "Nuevo producto"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Nombre *</Label>
                <Input value={edit.nombre} onChange={(e) => setEdit({ ...edit, nombre: e.target.value })} />
              </div>
              <div>
                <Label>Categoría</Label>
                <Select value={edit.categoria} onValueChange={(v) => setEdit({ ...edit, categoria: v as Categoria })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATS.map(c => <SelectItem key={c.v} value={c.v}>{c.l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Sede</Label>
                <Select value={edit.sede_id} onValueChange={(v) => setEdit({ ...edit, sede_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Precio venta (S/)</Label>
                <Input type="number" step="0.01" value={edit.precio}
                  onChange={(e) => setEdit({ ...edit, precio: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Stock inicial</Label>
                <Input type="number" value={edit.stock}
                  onChange={(e) => setEdit({ ...edit, stock: Number(e.target.value) })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenEdit(false)}>Cancelar</Button>
            <Button onClick={guardar}><Save className="h-4 w-4" /> Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!stockItem} onOpenChange={(o) => !o && setStockItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{soloIngresos ? "Ingresar Stock" : "Ajustar Stock"} — {stockItem?.nombre}</DialogTitle>
          </DialogHeader>
          {stockItem && (
            <div className="space-y-3">
              <div className="text-sm">Stock actual: <strong>{stockItem.stock}</strong></div>
              <div>
                <Label>{soloIngresos ? "Cantidad a ingresar (mercadería entrante)" : "Cantidad (+ para sumar, − para restar)"}</Label>
                <Input type="number" inputMode="numeric" value={stockDelta}
                  onChange={(e) => setStockDelta(e.target.value)}
                  placeholder={soloIngresos ? "Ej. 24" : "Ej. 12 o -3"} className="h-12 text-lg" />
              </div>
              <p className="text-xs text-muted-foreground">
                Se registrará un movimiento de inventario automáticamente.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setStockItem(null)}>Cancelar</Button>
            <Button onClick={ajustarStock}>Aplicar ajuste</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
