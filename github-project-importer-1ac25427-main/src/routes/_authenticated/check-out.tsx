import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { LogOut, Trash2, Plus } from "lucide-react";
import { CheckInTicket, type TicketData } from "@/components/check-in-ticket";
import { PaymentSplitInput, metodoDominante, isPagoCuadrado, type PagoLinea } from "@/components/payment-split-input";
import { insertPagos } from "@/lib/pagos";

import { autoPrintReceipt } from "@/lib/printer";

export const Route = createFileRoute("/_authenticated/check-out")({
  head: () => ({ meta: [{ title: "Check-out — Nuvio-VelTaf" }] }),
  component: CheckOutPage,
});

type MetodoPago = "efectivo" | "yape" | "plin" | "tarjeta" | "transferencia";

interface Estadia {
  id: string; sede_id: string; habitacion_id: string; check_in: string;
  check_out_esperado: string; total: number; metodo_pago: string;
  habitaciones: { numero: string } | null;
  sedes: { nombre: string } | null;
  huespedes: { nombre: string; dni: string; direccion: string | null } | null;
  planes: { nombre: string; horas: number; precio: number } | null;
  modificador_opciones: { nombre: string; horas: number | null; precio: number } | null;
}
interface Producto { id: string; nombre: string; precio: number; stock: number; sede_id: string; }
interface ConsumoLine { producto_id: string; nombre: string; precio: number; cantidad: number; pendiente?: boolean; }

function CheckOutPage() {
  const { user } = useAuth();
  const [estadias, setEstadias] = useState<Estadia[]>([]);
  const [sel, setSel] = useState<Estadia | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [consumos, setConsumos] = useState<ConsumoLine[]>([]);
  const [ventasPendientes, setVentasPendientes] = useState<string[]>([]);

  const [addProdId, setAddProdId] = useState("");
  const [metodo, setMetodo] = useState<MetodoPago>("efectivo");
  const [pagos, setPagos] = useState<PagoLinea[]>([]);
  const [descuento, setDescuento] = useState<number>(0);
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [omitirExtra, setOmitirExtra] = useState(false);


  const load = async () => {
    const { data } = await supabase.from("estadias")
      .select(`id,sede_id,habitacion_id,check_in,check_out_esperado,total,metodo_pago,
        habitaciones(numero), sedes(nombre), huespedes(nombre,dni,direccion),
        planes(nombre,horas,precio), modificador_opciones(nombre,horas,precio)`)
      .eq("estado", "activa").order("check_in", { ascending: false });
    setEstadias((data ?? []) as any);
  };
  useEffect(() => { load(); }, []);

  const abrir = async (e: Estadia) => {
    setSel(e); setConsumos([]); setVentasPendientes([]); setMetodo("efectivo");
    setPagos([]); setDescuento(0); setTicket(null); setOmitirExtra(false);

    const { data } = await supabase.from("productos").select("id,nombre,precio,stock,sede_id")
      .eq("sede_id", e.sede_id).eq("activo", true).gt("stock", 0).order("nombre");
    setProductos((data ?? []) as Producto[]);

    // Cargar consumos pendientes previos (cargados desde "Consumos Habitación")
    const { data: vp } = await supabase.from("ventas")
      .select("id,detalle_ventas(producto_id,cantidad,precio_unitario,productos(nombre))")
      .eq("estadia_id", e.id).eq("estado", "pendiente");
    const lineas: ConsumoLine[] = [];
    const ids: string[] = [];
    for (const v of (vp ?? []) as any[]) {
      ids.push(v.id);
      for (const d of v.detalle_ventas ?? []) {
        lineas.push({
          producto_id: d.producto_id,
          nombre: d.productos?.nombre ?? "Producto",
          precio: Number(d.precio_unitario),
          cantidad: Number(d.cantidad),
          pendiente: true,
        });

      }
    }
    setConsumos(lineas);
    setVentasPendientes(ids);
  };


  const agregarProducto = () => {
    const p = productos.find(x => x.id === addProdId);
    if (!p) return;
    setConsumos(cs => {
      const ex = cs.find(c => c.producto_id === p.id);
      if (ex) return cs.map(c => c.producto_id === p.id ? { ...c, cantidad: c.cantidad + 1 } : c);
      return [...cs, { producto_id: p.id, nombre: p.nombre, precio: Number(p.precio), cantidad: 1 }];
    });
    setAddProdId("");
  };

  const totalConsumos = useMemo(() => consumos.reduce((s, c) => s + c.precio * c.cantidad, 0), [consumos]);
  const totalEstadia = useMemo(() => sel ? Number(sel.total) : 0, [sel]);

  const horasReales = useMemo(() => {
    if (!sel) return 0;
    return Math.max(1, Math.ceil((Date.now() - new Date(sel.check_in).getTime()) / 3600000));
  }, [sel]);

  // Sobretiempo: horas excedidas vs check_out_esperado
  const horasExtra = useMemo(() => {
    if (!sel) return 0;
    const diffMs = Date.now() - new Date(sel.check_out_esperado).getTime();
    return diffMs > 0 ? Math.ceil(diffMs / 3600000) : 0;
  }, [sel]);

  // Tarifa horaria del plan/modificador contratado
  const tarifaHora = useMemo(() => {
    if (sel?.modificador_opciones?.horas) {
      const base = Number(sel.modificador_opciones.precio) || totalEstadia;
      return base / Number(sel.modificador_opciones.horas);
    }
    if (sel?.planes?.horas) {
      const base = Number(sel.planes.precio) || totalEstadia;
      return base / sel.planes.horas;
    }
    return 0;
  }, [sel, totalEstadia]);

  const recargoSobretiempo = useMemo(
    () => omitirExtra ? 0 : Math.round(horasExtra * tarifaHora * 100) / 100,
    [horasExtra, tarifaHora, omitirExtra],
  );

  // Hospedaje ya fue cobrado en el Check-in. Aquí solo se cobran extras.
  const totalBrutoExtras = totalConsumos + recargoSobretiempo;
  const totalFinal = Math.max(0, totalBrutoExtras - Number(descuento || 0));

  const procesar = async () => {
    if (!sel) return;
    const { ensureTurnoAbierto } = await import("@/lib/turno-guard");
    if (!(await ensureTurnoAbierto(sel.sede_id))) return;
    if (totalFinal > 0 && !isPagoCuadrado(pagos, totalFinal)) {
      toast.error("El pago dividido no cuadra con el total a cobrar.");
      return;
    }
    setSubmitting(true);
    try {
      const metodoFinal = totalFinal > 0 ? metodoDominante(pagos) : metodo;
      const ahora = new Date();

      // Separar consumos NUEVOS (registrar venta + stock) de PENDIENTES (ya tienen venta y stock descontado)
      const nuevos = consumos.filter(c => !c.pendiente);
      const totalNuevos = nuevos.reduce((s, c) => s + c.precio * c.cantidad, 0);

      // 1. Venta + detalles para los consumos nuevos cargados aquí
      let ventaNuevaId: string | null = null;
      if (nuevos.length) {
        const { data: venta, error: vErr } = await supabase.from("ventas").insert({
          sede_id: sel.sede_id, estadia_id: sel.id, total: totalNuevos,
          metodo_pago: metodoFinal, usuario_id: user?.id ?? null,
        }).select("id").single();
        if (vErr) throw vErr;
        ventaNuevaId = venta.id;
        await supabase.from("detalle_ventas").insert(
          nuevos.map(c => ({
            venta_id: venta.id, producto_id: c.producto_id,
            cantidad: c.cantidad, precio_unitario: c.precio,
            subtotal: c.precio * c.cantidad,
          }))
        );
        for (const c of nuevos) {
          const p = productos.find(x => x.id === c.producto_id);
          if (p) {
            await supabase.from("productos").update({ stock: p.stock - c.cantidad }).eq("id", p.id);
            await supabase.from("inventario_movimientos").insert({
              producto_id: p.id, tipo: "salida", cantidad: c.cantidad,
              observaciones: `Consumo Hab ${sel.habitaciones?.numero}`, usuario_id: user?.id ?? null,
            });
          }
        }
      }

      // 1.a Completar ventas pendientes previas con el método de pago elegido
      if (ventasPendientes.length) {
        await supabase.from("ventas")
          .update({ estado: "completada", metodo_pago: metodoFinal })
          .in("id", ventasPendientes);
      }

      // 1.b Registrar pagos divididos en la tabla `pagos` (suma exacta al total cobrado).
      //    Si solo hay 1 método, igual queda como una fila — totalmente retrocompatible.
      if (totalFinal > 0 && pagos.length) {
        // Aplica a la estadía (cobro de salida agrupado)
        await insertPagos({ sedeId: sel.sede_id, estadiaId: sel.id, pagos });
        // Y también a la venta nueva si se generó
        if (ventaNuevaId) {
          await insertPagos({ sedeId: sel.sede_id, ventaId: ventaNuevaId, pagos });
        }
      }

      // 1.c Ingreso de caja consolidado por TODOS los consumos (nuevos + pendientes)
      if (totalConsumos > 0) {
        await supabase.from("caja").insert({
          sede_id: sel.sede_id, usuario_id: user?.id ?? null, tipo: "ingreso",
          monto: totalConsumos,
          observaciones: `Consumos Hab ${sel.habitaciones?.numero} — ${metodoFinal.toUpperCase()}`,
        });
      }

      // 1.d Ingreso de caja por sobretiempo (independiente de consumos)
      if (recargoSobretiempo > 0) {
        await supabase.from("caja").insert({
          sede_id: sel.sede_id, usuario_id: user?.id ?? null, tipo: "ingreso",
          monto: recargoSobretiempo,
          observaciones: `Sobretiempo Hab ${sel.habitaciones?.numero} (+${horasExtra}h) — ${metodoFinal.toUpperCase()}`,
        });
      }

      // 2. Cerrar estadia (total acumulado: hospedaje + extras − descuento)
      const { error: eErr } = await supabase.from("estadias").update({
        estado: "finalizada", check_out_real: ahora.toISOString(),
        total: totalEstadia + totalConsumos + recargoSobretiempo - Number(descuento || 0),
        descuento: (Number(sel.total) || 0) > 0 ? Number(descuento || 0) : Number(descuento || 0),
      } as never).eq("id", sel.id);

      if (eErr) throw eErr;

      // 3. Liberar habitación → limpieza
      const { error: hErr } = await supabase.from("habitaciones")
        .update({ estado: "limpieza" }).eq("id", sel.habitacion_id);
      if (hErr) throw hErr;

      // 4. Crear orden de limpieza pendiente
      await supabase.from("limpiezas").insert({
        habitacion_id: sel.habitacion_id, estado: "pendiente",
      });

      // 5. Alerta WhatsApp de cierre al dueño (no bloquea)
      try {
        const { data: conf } = await supabase.from("configuraciones")
          .select("whatsapp_admin,whatsapp_base_url").eq("sede_id", sel.sede_id).maybeSingle();
        const numero = (conf as any)?.whatsapp_admin?.replace(/\D/g, "");
        const baseUrl = ((conf as any)?.whatsapp_base_url || "https://wa.me/").trim();
        if (numero) {
          const msg = `✅ CIERRE DE HABITACIÓN - NUVIO-VELTAF
Sede: ${sel.sedes?.nombre ?? "—"}
Habitación: ${sel.habitaciones?.numero ?? "—"}
Huésped: ${sel.huespedes?.nombre ?? "—"}
Hospedaje (ya pagado en check-in): S/ ${totalEstadia.toFixed(2)}
Consumos: S/ ${totalConsumos.toFixed(2)}${recargoSobretiempo > 0 ? `
Sobretiempo (${horasExtra}h extra): S/ ${recargoSobretiempo.toFixed(2)}` : ""}
TOTAL COBRADO EN SALIDA: S/ ${totalFinal.toFixed(2)}
Método de Pago: ${metodoFinal.toUpperCase()}
Recepcionista: ${user?.email ?? "Sistema"}`;
          const sep = baseUrl.includes("?") ? "&text=" : "?text=";
          window.open(`${baseUrl}${numero}${sep}${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
        }
      } catch (e) { console.error("WhatsApp cierre falló:", e); }

      toast.success("🎉 ¡Operación finalizada con éxito! Habitación liberada e inventario actualizado.");

      setTicket({
        sede: sel.sedes?.nombre ?? "—",
        habitacion: sel.habitaciones?.numero ?? "—",
        huesped: {
          nombre: sel.huespedes?.nombre ?? "—",
          dni: sel.huespedes?.dni ?? "—",
          direccion: sel.huespedes?.direccion ?? null,
        },
        plan: sel.modificador_opciones?.nombre ?? sel.planes?.nombre ?? "—",
        checkIn: new Date(sel.check_in),
        checkOut: ahora,
        total: totalFinal,
        metodoPago: metodoFinal,
        titulo: "COMPROBANTE DE SALIDA",
        lineasExtra: [
          { label: "Hospedaje (ya pagado)", value: `S/ 0.00` },

          ...(totalConsumos > 0
            ? [{ label: `Consumos (${consumos.length})`, value: `S/ ${totalConsumos.toFixed(2)}` }]
            : []),
          ...(recargoSobretiempo > 0
            ? [{ label: `Sobretiempo (+${horasExtra}h)`, value: `S/ ${recargoSobretiempo.toFixed(2)}` }]
            : []),
          { label: `Estadía (${horasReales}h)`, value: "" },
        ],
      });

      // Auto-impresión ESC/POS si hay impresora configurada para la sede
      autoPrintReceipt(sel.sede_id, {
        titulo: "COMPROBANTE DE SALIDA",
        encabezado: [
          sel.sedes?.nombre ?? "Nuvio-VelTaf",
          `Hab ${sel.habitaciones?.numero ?? "—"}`,
          new Date().toLocaleString("es-PE"),
        ],
        cuerpo: [
          `Huésped: ${sel.huespedes?.nombre ?? "—"}`,
          `DNI    : ${sel.huespedes?.dni ?? "—"}`,
          `Plan   : ${sel.modificador_opciones?.nombre ?? sel.planes?.nombre ?? "—"}`,
          `Pago   : ${metodoFinal.toUpperCase()}`,
        ],
        items: consumos.map(c => ({ nombre: c.nombre, cantidad: c.cantidad, precio: c.precio })),
        total: totalFinal,
        pieDePagina: ["¡Gracias por su preferencia!"],
      });

      load();
    } catch (e: any) {
      toast.error(e.message ?? "Error al procesar check-out");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Check-out</h1>
        <p className="text-muted-foreground">Estadías activas — selecciona una para liquidar</p>
      </div>

      {!estadias.length ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          No hay estadías activas.
        </CardContent></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {estadias.map(e => (
            <Card key={e.id} className="cursor-pointer hover:border-primary transition-colors"
              onClick={() => abrir(e)}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="text-2xl font-bold">Hab {e.habitaciones?.numero}</div>
                  <span className="text-xs text-muted-foreground">{e.sedes?.nombre}</span>
                </div>
                <div className="mt-2 font-semibold">{e.huespedes?.nombre}</div>
                <div className="text-xs text-muted-foreground">DNI {e.huespedes?.dni}</div>
                <div className="text-xs mt-2">
                  Ingreso: {new Date(e.check_in).toLocaleString("es-PE")}
                </div>
                <div className="mt-2 text-primary font-semibold text-sm">
                  Plan: {(e.modificador_opciones?.nombre ?? e.planes?.nombre ?? "—")} • S/ {Number(e.total).toFixed(2)}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {ticket ? "✅ Check-out completado" : `Liquidación — Hab ${sel?.habitaciones?.numero}`}
            </DialogTitle>
          </DialogHeader>

          {ticket ? (
            <div className="space-y-4">
              <CheckInTicket data={ticket} />
              <Button variant="outline" className="w-full no-print" onClick={() => setSel(null)}>
                Cerrar
              </Button>
            </div>
          ) : sel && (
            <div className="space-y-4">
              <Card><CardContent className="p-4 space-y-1 text-sm">
                <div><strong>{sel.huespedes?.nombre}</strong> — DNI {sel.huespedes?.dni}</div>
                <div>Ingreso: {new Date(sel.check_in).toLocaleString("es-PE")}</div>
                <div>Salida prevista: {new Date(sel.check_out_esperado).toLocaleString("es-PE")}</div>
                <div>Tiempo real: <strong>{horasReales} horas</strong></div>
                <div>Plan: {sel.modificador_opciones?.nombre ?? sel.planes?.nombre ?? "—"} ({sel.modificador_opciones?.horas ?? sel.planes?.horas ?? 0}h) — S/ {totalEstadia.toFixed(2)}</div>
                {horasExtra > 0 && (
                  <div className={omitirExtra ? "text-muted-foreground line-through" : "text-destructive font-semibold"}>
                    ⚠ Sobretiempo: {horasExtra}h extra → recargo {omitirExtra ? "OMITIDO (cortesía)" : `S/ ${recargoSobretiempo.toFixed(2)}`}
                  </div>
                )}
                {horasExtra > 0 && (
                  <div className="flex items-center gap-3 pt-2 border-t mt-2">
                    <Switch id="omitir-extra" checked={omitirExtra} onCheckedChange={setOmitirExtra} />
                    <Label htmlFor="omitir-extra" className="cursor-pointer">
                      No cobrar tiempo extra (cortesía)
                    </Label>
                  </div>
                )}
              </CardContent></Card>



              <div>
                <Label>Agregar consumo de la habitación</Label>
                <div className="flex gap-2 mt-1">
                  <Select value={addProdId} onValueChange={setAddProdId}>
                    <SelectTrigger><SelectValue placeholder="Producto..." /></SelectTrigger>
                    <SelectContent>
                      {productos.map(p => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nombre} — S/ {Number(p.precio).toFixed(2)} (stock {p.stock})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button onClick={agregarProducto} disabled={!addProdId}>
                    <Plus className="h-4 w-4" /> Agregar
                  </Button>
                </div>
              </div>

              {consumos.length > 0 && (
                <Card><CardContent className="p-3 space-y-2">
                  {consumos.map((c, i) => (
                    <div key={c.producto_id + i} className="flex items-center gap-2 text-sm">
                      <Input type="number" min={1} value={c.cantidad} disabled={c.pendiente}
                        onChange={(e) => setConsumos(cs => cs.map((x, idx) =>
                          idx === i ? { ...x, cantidad: Math.max(1, Number(e.target.value)) } : x))}
                        className="w-20 h-9" />
                      <span className="flex-1">
                        {c.nombre}
                        {c.pendiente && <span className="ml-2 text-xs text-muted-foreground">(cargado previamente)</span>}
                      </span>
                      <span className="font-semibold">S/ {(c.precio * c.cantidad).toFixed(2)}</span>
                      {!c.pendiente && (
                        <Button size="icon" variant="ghost"
                          onClick={() => setConsumos(cs => cs.filter((_, idx) => idx !== i))}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  ))}

                </CardContent></Card>
              )}

              <Card className="bg-primary/5 border-primary/30">
                <CardContent className="p-4 space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Hospedaje (ya pagado en check-in)</span>
                    <span className="line-through">S/ {totalEstadia.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between"><span>Consumos</span><span>S/ {totalConsumos.toFixed(2)}</span></div>
                  {recargoSobretiempo > 0 && (
                    <div className="flex justify-between text-destructive">
                      <span>Sobretiempo (+{horasExtra}h)</span><span>S/ {recargoSobretiempo.toFixed(2)}</span>
                    </div>
                  )}
                  {Number(descuento) > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>Descuento</span><span>− S/ {Number(descuento).toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-xl font-bold pt-2 border-t">
                    <span>TOTAL A COBRAR</span><span>S/ {totalFinal.toFixed(2)}</span>
                  </div>
                </CardContent>
              </Card>

              {totalBrutoExtras > 0 && (
                <PaymentSplitInput
                  totalBruto={totalBrutoExtras}
                  pagos={pagos}
                  onPagosChange={setPagos}
                  descuento={descuento}
                  onDescuentoChange={setDescuento}
                />
              )}

              <Button size="lg" className="w-full" onClick={procesar}
                disabled={submitting || (totalFinal > 0 && !isPagoCuadrado(pagos, totalFinal))}>
                <LogOut className="h-5 w-5" />
                {submitting
                  ? "Procesando..."
                  : totalFinal === 0
                    ? "Liberar habitación y finalizar estadía (Saldo: S/. 0.00)"
                    : `Cobrar S/ ${totalFinal.toFixed(2)} y liberar habitación`}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
