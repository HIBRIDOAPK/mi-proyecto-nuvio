import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useSedeActiva } from "@/lib/sede-activa";
import { ensureTurnoAbierto } from "@/lib/turno-guard";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ShoppingCart, Plus, Minus, Trash2, Search, Receipt } from "lucide-react";
import { PaymentSplitInput, metodoDominante, isPagoCuadrado, type PagoLinea } from "@/components/payment-split-input";
import { insertPagos } from "@/lib/pagos";

export const Route = createFileRoute("/_authenticated/pos")({
  head: () => ({ meta: [{ title: "POS Mostrador — Nuvio-VelTaf" }] }),
  component: PosPage,
});

interface Producto {
  id: string; nombre: string; categoria: string;
  precio: number; stock: number; sede_id: string;
}
interface Linea {
  producto_id: string;
  nombre: string;
  precio: number;
  cantidad: number;
  stock: number;
}



function PosPage() {
  const { user } = useAuth();
  const { sedeActivaId, sedeActiva } = useSedeActiva();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [pagos, setPagos] = useState<PagoLinea[]>([]);
  const [descuento, setDescuento] = useState<number>(0);
  const [cliente, setCliente] = useState("");
  const [notas, setNotas] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cargar = async (sedeId: string) => {
    const { data, error } = await supabase
      .from("productos")
      .select("id,nombre,categoria,precio,stock,sede_id")
      .eq("sede_id", sedeId)
      .eq("activo", true)
      .order("categoria")
      .order("nombre");
    if (error) { toast.error(error.message); return; }
    setProductos((data ?? []) as Producto[]);
  };

  useEffect(() => {
    if (sedeActivaId) cargar(sedeActivaId);
    else setProductos([]);
    setCarrito([]);
  }, [sedeActivaId]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(p =>
      p.nombre.toLowerCase().includes(q) || p.categoria.toLowerCase().includes(q),
    );
  }, [productos, busqueda]);

  const agregar = (p: Producto) => {
    setCarrito(prev => {
      const ix = prev.findIndex(l => l.producto_id === p.id);
      if (ix >= 0) {
        const next = [...prev];
        if (next[ix].cantidad + 1 > p.stock) {
          toast.error(`Stock insuficiente para ${p.nombre}`);
          return prev;
        }
        next[ix] = { ...next[ix], cantidad: next[ix].cantidad + 1 };
        return next;
      }
      if (p.stock <= 0) {
        toast.error(`Sin stock: ${p.nombre}`);
        return prev;
      }
      return [...prev, { producto_id: p.id, nombre: p.nombre, precio: Number(p.precio), cantidad: 1, stock: p.stock }];
    });
  };

  const cambiar = (id: string, delta: number) => {
    setCarrito(prev => prev.flatMap(l => {
      if (l.producto_id !== id) return [l];
      const next = l.cantidad + delta;
      if (next <= 0) return [];
      if (next > l.stock) { toast.error(`Stock insuficiente (${l.stock})`); return [l]; }
      return [{ ...l, cantidad: next }];
    }));
  };
  const quitar = (id: string) =>
    setCarrito(prev => prev.filter(l => l.producto_id !== id));

  const totalBruto = useMemo(
    () => carrito.reduce((s, l) => s + l.precio * l.cantidad, 0),
    [carrito],
  );
  const total = Math.max(0, totalBruto - Number(descuento || 0));

  const cobrar = async () => {
    if (!sedeActivaId) { toast.error("Selecciona una sede activa"); return; }
    if (!carrito.length) { toast.error("Agrega productos al carrito"); return; }
    if (!isPagoCuadrado(pagos, total)) { toast.error("El pago no cuadra con el total"); return; }
    const turno = await ensureTurnoAbierto(sedeActivaId);
    if (!turno) return;

    setEnviando(true);
    try {
      const metodo = metodoDominante(pagos);
      const { data: venta, error: vErr } = await supabase
        .from("ventas")
        .insert({
          sede_id: sedeActivaId,
          metodo_pago: metodo,
          total,
          descuento: Number(descuento) || 0,
          estado: "pagado",
          origen: "pos",
          usuario_id: user?.id ?? null,
          cliente_nombre: cliente.trim() || "Cliente mostrador",
          notas: notas.trim() || null,
        } as never)
        .select("id")
        .single();
      if (vErr) throw vErr;

      const detalles = carrito.map(l => ({
        venta_id: venta.id,
        producto_id: l.producto_id,
        cantidad: l.cantidad,
        precio_unitario: l.precio,
        subtotal: l.precio * l.cantidad,
      }));
      const { error: dErr } = await supabase.from("detalle_ventas").insert(detalles);
      if (dErr) throw dErr;

      // Pagos divididos: una fila por método (suma exacta al total cobrado).
      await insertPagos({ sedeId: sedeActivaId, ventaId: venta.id, pagos });

      // Descontar stock + movimientos (no se BORRA nada, solo se actualiza)
      for (const l of carrito) {
        const nuevoStock = Math.max(0, l.stock - l.cantidad);
        await supabase.from("productos").update({ stock: nuevoStock }).eq("id", l.producto_id);
        await supabase.from("inventario_movimientos").insert({
          producto_id: l.producto_id,
          sede_id: sedeActivaId,
          tipo: "salida",
          cantidad: -l.cantidad,
          stock_resultante: nuevoStock,
          usuario_id: user?.id ?? null,
        } as any);
      }

      toast.success(`Venta registrada · S/ ${total.toFixed(2)}`);
      setCarrito([]); setPagos([]); setDescuento(0); setCliente(""); setNotas("");
      cargar(sedeActivaId);
    } catch (e: any) {
      toast.error(e.message ?? "Error al registrar la venta");
    } finally {
      setEnviando(false);
    }
  };

  if (!sedeActivaId) {
    return (
      <div className="p-6">
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          Selecciona una sede activa para usar el POS Mostrador.
        </CardContent></Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <ShoppingCart className="h-7 w-7 text-primary" /> POS Mostrador
        </h1>
        <p className="text-muted-foreground text-sm">
          Venta rápida a clientes de la calle. {sedeActiva ? `· ${sedeActiva.nombre}` : ""}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Productos</CardTitle>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar producto o categoría..."
                className="pl-9"
              />
            </div>
          </CardHeader>
          <CardContent>
            {!filtrados.length ? (
              <div className="text-center py-10 text-muted-foreground text-sm">
                No hay productos disponibles.
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {filtrados.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => agregar(p)}
                    disabled={p.stock <= 0}
                    className="text-left rounded-lg border p-3 bg-card hover:bg-accent transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="text-xs uppercase text-muted-foreground">{p.categoria}</div>
                    <div className="font-semibold truncate">{p.nombre}</div>
                    <div className="flex justify-between items-center mt-1">
                      <span className="font-bold text-primary">S/ {Number(p.precio).toFixed(2)}</span>
                      <Badge variant={p.stock > 0 ? "secondary" : "destructive"} className="text-[10px]">
                        Stock: {p.stock}
                      </Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="h-5 w-5" /> Carrito
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!carrito.length ? (
              <div className="text-sm text-muted-foreground text-center py-6">
                Toca un producto para agregarlo.
              </div>
            ) : (
              <div className="space-y-2">
                {carrito.map(l => (
                  <div key={l.producto_id} className="flex items-center gap-2 rounded border p-2 bg-muted/30">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{l.nombre}</div>
                      <div className="text-xs text-muted-foreground">
                        S/ {l.precio.toFixed(2)} c/u · Subtotal S/ {(l.precio * l.cantidad).toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        onClick={() => cambiar(l.producto_id, -1)}>
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold">{l.cantidad}</span>
                      <Button size="icon" variant="outline" className="h-7 w-7"
                        onClick={() => cambiar(l.producto_id, +1)}>
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7"
                        onClick={() => quitar(l.producto_id)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t pt-3 space-y-3">
              <div>
                <Label className="text-xs">Cliente (opcional)</Label>
                <Input value={cliente} onChange={(e) => setCliente(e.target.value)}
                  placeholder="Cliente mostrador" />
              </div>
              <div>
                <Label className="text-xs">Notas (opcional)</Label>
                <Input value={notas} onChange={(e) => setNotas(e.target.value)} />
              </div>
              {carrito.length > 0 && (
                <PaymentSplitInput
                  totalBruto={totalBruto}
                  pagos={pagos}
                  onPagosChange={setPagos}
                  descuento={descuento}
                  onDescuentoChange={setDescuento}
                />
              )}
              <div className="flex justify-between items-center text-lg font-bold">
                <span>TOTAL</span>
                <span className="text-primary">S/ {total.toFixed(2)}</span>
              </div>
              <Button
                className="w-full"
                size="lg"
                disabled={enviando || !carrito.length || !isPagoCuadrado(pagos, total)}
                onClick={cobrar}
              >
                {enviando ? "Procesando..." : "Cobrar y registrar"}
              </Button>
              <p className="text-[11px] text-muted-foreground text-center">
                El monto se sumará al turno de caja activo según los métodos seleccionados.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
