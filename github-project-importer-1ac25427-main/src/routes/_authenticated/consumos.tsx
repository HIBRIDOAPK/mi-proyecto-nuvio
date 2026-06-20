import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Coffee, Plus, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/consumos")({
  head: () => ({ meta: [{ title: "Consumos Habitación — Nuvio-VelTaf" }] }),
  component: ConsumosPage,
});

interface Estadia {
  id: string;
  sede_id: string;
  habitacion_id: string;
  habitaciones: { numero: string } | null;
  huespedes: { nombre: string; dni: string } | null;
}
interface Producto {
  id: string; nombre: string; precio: number; stock: number; sede_id: string;
}
interface ConsumoRow {
  id: string;
  producto: string;
  cantidad: number;
  subtotal: number;
  created_at: string;
}

function ConsumosPage() {
  const { user } = useAuth();
  const [estadias, setEstadias] = useState<Estadia[]>([]);
  const [estadiaId, setEstadiaId] = useState<string>("");
  const [productos, setProductos] = useState<Producto[]>([]);
  const [productoId, setProductoId] = useState<string>("");
  const [cantidad, setCantidad] = useState<number>(1);
  const [descuento, setDescuento] = useState<number>(0);
  const [busqueda, setBusqueda] = useState("");
  const [recientes, setRecientes] = useState<ConsumoRow[]>([]);
  const [enviando, setEnviando] = useState(false);

  const estadia = useMemo(() => estadias.find(e => e.id === estadiaId) ?? null, [estadias, estadiaId]);

  const cargarEstadias = async () => {
    const { data } = await supabase.from("estadias")
      .select("id,sede_id,habitacion_id,habitaciones(numero),huespedes(nombre,dni)")
      .eq("estado", "activa")
      .order("check_in", { ascending: false });
    setEstadias((data ?? []) as any);
  };

  const cargarProductos = async (sedeId: string) => {
    const { data } = await supabase.from("productos")
      .select("id,nombre,precio,stock,sede_id")
      .eq("sede_id", sedeId).eq("activo", true).gt("stock", 0)
      .order("nombre");
    setProductos((data ?? []) as Producto[]);
  };

  const cargarRecientes = async (eid: string) => {
    const { data } = await supabase.from("ventas")
      .select("id,created_at,detalle_ventas(cantidad,subtotal,productos(nombre))")
      .eq("estadia_id", eid).eq("estado", "pendiente")
      .order("created_at", { ascending: false }).limit(20);
    const rows: ConsumoRow[] = [];
    for (const v of (data ?? []) as any[]) {
      for (const d of v.detalle_ventas ?? []) {
        rows.push({
          id: v.id + (d.productos?.nombre ?? ""),
          producto: d.productos?.nombre ?? "—",
          cantidad: Number(d.cantidad),
          subtotal: Number(d.subtotal),
          created_at: v.created_at,
        });
      }
    }
    setRecientes(rows);
  };

  useEffect(() => { cargarEstadias(); }, []);
  useEffect(() => {
    if (estadia) {
      cargarProductos(estadia.sede_id);
      cargarRecientes(estadia.id);
      setProductoId(""); setCantidad(1); setBusqueda("");
    } else {
      setProductos([]); setRecientes([]);
    }
  }, [estadia?.id]);

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(p => p.nombre.toLowerCase().includes(q));
  }, [productos, busqueda]);

  const producto = productos.find(p => p.id === productoId) ?? null;

  const cargarConsumo = async () => {
    if (!estadia || !producto) return;
    if (cantidad < 1) return toast.error("Cantidad inválida");
    if (cantidad > producto.stock) return toast.error(`Stock insuficiente (disponible: ${producto.stock})`);

    const { ensureTurnoAbierto } = await import("@/lib/turno-guard");
    if (!(await ensureTurnoAbierto(estadia.sede_id))) return;

    setEnviando(true);
    try {
      const subtotalBruto = Number(producto.precio) * cantidad;
      const desc = Math.max(0, Math.min(subtotalBruto, Number(descuento) || 0));
      const subtotal = subtotalBruto - desc;
      // Venta pendiente vinculada a la estadía (se liquida en check-out)
      const { data: venta, error: vErr } = await supabase.from("ventas").insert({
        sede_id: estadia.sede_id, estadia_id: estadia.id, total: subtotal,
        metodo_pago: "efectivo", estado: "pendiente",
        descuento: desc,
        usuario_id: user?.id ?? null,
        notas: `Consumo Hab ${estadia.habitaciones?.numero}${desc > 0 ? ` — Desc S/ ${desc.toFixed(2)}` : ""}`,
      } as never).select("id").single();
      if (vErr) throw vErr;

      const { error: dErr } = await supabase.from("detalle_ventas").insert({
        venta_id: venta.id, producto_id: producto.id,
        cantidad, precio_unitario: producto.precio, subtotal,
      });
      if (dErr) throw dErr;

      const nuevoStock = producto.stock - cantidad;
      await supabase.from("productos").update({ stock: nuevoStock }).eq("id", producto.id);
      await supabase.from("inventario_movimientos").insert({
        producto_id: producto.id, tipo: "salida", cantidad,
        observaciones: `Consumo Hab ${estadia.habitaciones?.numero}`,
        usuario_id: user?.id ?? null,
      });

      toast.success(`✅ ${cantidad}× ${producto.nombre} cargado a Hab ${estadia.habitaciones?.numero}`);
      setProductoId(""); setCantidad(1); setDescuento(0); setBusqueda("");
      await Promise.all([cargarProductos(estadia.sede_id), cargarRecientes(estadia.id)]);
    } catch (e: any) {
      toast.error(e.message ?? "Error al cargar consumo");
    } finally {
      setEnviando(false);
    }
  };

  const totalPendiente = recientes.reduce((s, r) => s + r.subtotal, 0);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Coffee className="h-7 w-7" /> Consumos Habitación
        </h1>
        <p className="text-muted-foreground">Carga productos a la cuenta de huéspedes ocupados</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Cargar consumo</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Habitación ocupada</Label>
            <Select value={estadiaId} onValueChange={setEstadiaId}>
              <SelectTrigger className="h-12">
                <SelectValue placeholder="Selecciona habitación..." />
              </SelectTrigger>
              <SelectContent>
                {estadias.length === 0 && (
                  <div className="p-3 text-sm text-muted-foreground">No hay habitaciones ocupadas</div>
                )}
                {estadias.map(e => (
                  <SelectItem key={e.id} value={e.id}>
                    Hab {e.habitaciones?.numero} — {e.huespedes?.nombre ?? "—"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {estadia && (
            <>
              <div>
                <Label>Buscar producto</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input className="pl-9 h-11" placeholder="Nombre del producto..."
                    value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                </div>
              </div>

              <div>
                <Label>Producto</Label>
                <Select value={productoId} onValueChange={setProductoId}>
                  <SelectTrigger className="h-12">
                    <SelectValue placeholder="Selecciona producto..." />
                  </SelectTrigger>
                  <SelectContent>
                    {productosFiltrados.length === 0 && (
                      <div className="p-3 text-sm text-muted-foreground">Sin productos con stock</div>
                    )}
                    {productosFiltrados.map(p => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nombre} — S/ {Number(p.precio).toFixed(2)} (stock {p.stock})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Cantidad</Label>
                  <Input type="number" min={1} max={producto?.stock ?? 999}
                    value={cantidad} className="h-12 text-lg"
                    onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))} />
                </div>
                <div>
                  <Label>Descuento (S/)</Label>
                  <Input type="number" min={0} step="0.10"
                    value={descuento || ""} placeholder="0.00"
                    className="h-12 text-lg"
                    onChange={(e) => setDescuento(Math.max(0, Number(e.target.value) || 0))} />
                </div>
                <div>
                  <Label>Subtotal</Label>
                  <div className="h-12 flex items-center px-3 rounded-md border bg-muted/30 font-bold text-lg">
                    S/ {Math.max(0, (producto?.precio ?? 0) * cantidad - Number(descuento || 0)).toFixed(2)}
                  </div>
                </div>
              </div>

              <Button size="lg" className="w-full" onClick={cargarConsumo}
                disabled={!producto || enviando}>
                <Plus className="h-5 w-5" />
                {enviando ? "Cargando..." : "Cargar Consumo"}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {estadia && recientes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Consumos pendientes — Hab {estadia.habitaciones?.numero}</span>
              <span className="text-primary">S/ {totalPendiente.toFixed(2)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {recientes.map((r, i) => (
              <div key={r.id + i} className="flex justify-between text-sm py-1 border-b last:border-0">
                <span>{r.cantidad}× {r.producto}</span>
                <span className="font-semibold">S/ {r.subtotal.toFixed(2)}</span>
              </div>
            ))}
            <p className="text-xs text-muted-foreground pt-2">
              Estos consumos se liquidarán en el Check-out.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
