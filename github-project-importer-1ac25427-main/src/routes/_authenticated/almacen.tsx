// Almacén / Insumos — vista exclusiva de administración.
// Gestiona el catálogo de insumos (papel, jabón, champú…) por sede,
// registra ingresos / ajustes manuales y configura las recetas de limpieza
// que descuentan stock automáticamente al pasar una habitación de
// 'Limpieza' (azul) → 'Libre' (verde).
//
// Aditivo: no modifica ningún registro histórico de huéspedes, ventas
// ni habitaciones; sólo escribe sobre las tablas nuevas insumos /
// insumos_movimientos / receta_limpieza_habitacion.

import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, hasRole } from "@/hooks/use-auth";
import { useSedeActiva } from "@/lib/sede-activa";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Package, ArrowUpCircle, History } from "lucide-react";

export const Route = createFileRoute("/_authenticated/almacen")({
  head: () => ({ meta: [{ title: "Almacén — Nuvio-VelTaf" }] }),
  component: AlmacenPage,
});

interface Insumo {
  id: string;
  sede_id: string;
  nombre: string;
  unidad_medida: string;
  stock_actual: number;
  stock_minimo: number;
  activo: boolean;
}
interface Receta {
  id: string;
  sede_id: string;
  tipo_habitacion: string;
  insumo_id: string;
  cantidad_a_descontar: number;
}
interface Movimiento {
  id: string;
  insumo_id: string;
  tipo: string;
  cantidad: number;
  stock_resultante: number;
  motivo: string | null;
  created_at: string;
}

const TIPOS_HABITACION = ["simple", "matrimonial", "doble_cama", "suite"];
const STOCK_BAJO_INSUMOS = 10;

function AlmacenPage() {
  const { roles } = useAuth();
  const isAdmin = hasRole(roles, "admin", "super_admin");
  const { sedeActivaId, sedes, canSeeAll } = useSedeActiva();

  const [sedeId, setSedeId] = useState<string | null>(sedeActivaId);
  useEffect(() => { setSedeId(sedeActivaId); }, [sedeActivaId]);

  const [insumos, setInsumos] = useState<Insumo[]>([]);
  const [recetas, setRecetas] = useState<Receta[]>([]);
  const [movs, setMovs] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(false);

  // Modales
  const [editInsumo, setEditInsumo] = useState<Partial<Insumo> | null>(null);
  const [ajusteFor, setAjusteFor] = useState<Insumo | null>(null);
  const [ajusteTipo, setAjusteTipo] = useState<"ingreso" | "ajuste" | "merma">("ingreso");
  const [ajusteCantidad, setAjusteCantidad] = useState("");
  const [ajusteMotivo, setAjusteMotivo] = useState("");

  const [editReceta, setEditReceta] = useState<Partial<Receta> | null>(null);

  const load = async () => {
    if (!sedeId) { setInsumos([]); setRecetas([]); setMovs([]); return; }
    setLoading(true);
    const [{ data: ins }, { data: rec }, { data: mv }] = await Promise.all([
      supabase.from("insumos").select("*").eq("sede_id", sedeId).order("nombre"),
      supabase.from("receta_limpieza_habitacion").select("*").eq("sede_id", sedeId),
      supabase.from("insumos_movimientos").select("*")
        .eq("sede_id", sedeId).order("created_at", { ascending: false }).limit(100),
    ]);
    setInsumos((ins ?? []) as Insumo[]);
    setRecetas((rec ?? []) as Receta[]);
    setMovs((mv ?? []) as Movimiento[]);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [sedeId]);

  // Realtime: cualquier movimiento (incluido el descuento automático tras la limpieza)
  // refresca el listado al instante sin recargar la página.
  useEffect(() => {
    if (!sedeId) return;
    const ch = supabase.channel(`almacen-${sedeId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "insumos", filter: `sede_id=eq.${sedeId}` }, load)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "insumos_movimientos", filter: `sede_id=eq.${sedeId}` }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line
  }, [sedeId]);

  const insumoMap = useMemo(
    () => Object.fromEntries(insumos.map(i => [i.id, i])),
    [insumos],
  );

  const isRecepcionista = hasRole(roles, "recepcionista", "supervisor");
  if (!isAdmin && !isRecepcionista) {
    return <Navigate to="/dashboard" />;
  }
  // Recepcionista solo puede VER y registrar INGRESOS de stock (mercadería entrante).
  // No puede crear insumos, editar catálogo, eliminar, editar recetas, ni ajustar/mermar.
  const soloIngresos = !isAdmin;

  // ---------- Insumo (catálogo) ----------
  const guardarInsumo = async () => {
    if (!sedeId || !editInsumo?.nombre?.trim()) {
      toast.error("Nombre requerido"); return;
    }
    const payload = {
      sede_id: sedeId,
      nombre: editInsumo.nombre.trim(),
      unidad_medida: editInsumo.unidad_medida?.trim() || "unidad",
      stock_minimo: Number(editInsumo.stock_minimo ?? 0),
      activo: editInsumo.activo ?? true,
    };
    if (editInsumo.id) {
      const { error } = await supabase.from("insumos").update(payload).eq("id", editInsumo.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("insumos")
        .insert({ ...payload, stock_actual: Number(editInsumo.stock_actual ?? 0) });
      if (error) return toast.error(error.message);
    }
    toast.success("Insumo guardado");
    setEditInsumo(null); load();
  };

  const eliminarInsumo = async (id: string) => {
    if (!confirm("¿Eliminar este insumo? También se borran sus movimientos y recetas.")) return;
    const { error } = await supabase.from("insumos").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Insumo eliminado"); load();
  };

  // ---------- Movimiento manual ----------
  const registrarMovimiento = async () => {
    if (!ajusteFor) return;
    const cant = Number(ajusteCantidad);
    if (!Number.isFinite(cant) || cant <= 0) return toast.error("Cantidad inválida");

    // ingreso suma stock; ajuste = SET absoluto al valor introducido; merma = resta
    let delta = 0;
    let nuevoStock = ajusteFor.stock_actual;
    if (ajusteTipo === "ingreso") { delta = cant; nuevoStock += cant; }
    else if (ajusteTipo === "merma") { delta = -cant; nuevoStock -= cant; }
    else { delta = cant - ajusteFor.stock_actual; nuevoStock = cant; }

    const { data: { user } } = await supabase.auth.getUser();

    const { error: e1 } = await supabase.from("insumos")
      .update({ stock_actual: nuevoStock }).eq("id", ajusteFor.id);
    if (e1) return toast.error(e1.message);

    const { error: e2 } = await supabase.from("insumos_movimientos").insert({
      insumo_id: ajusteFor.id, sede_id: ajusteFor.sede_id,
      tipo: ajusteTipo, cantidad: delta, stock_resultante: nuevoStock,
      usuario_id: user?.id ?? null, motivo: ajusteMotivo.trim() || null,
    });
    if (e2) return toast.error(e2.message);

    toast.success(`Stock actualizado: ${nuevoStock}`);
    setAjusteFor(null); setAjusteCantidad(""); setAjusteMotivo(""); setAjusteTipo("ingreso");
    load();
  };

  // ---------- Recetas ----------
  const guardarReceta = async () => {
    if (!sedeId || !editReceta?.tipo_habitacion || !editReceta.insumo_id
        || !editReceta.cantidad_a_descontar) {
      toast.error("Completa todos los campos"); return;
    }
    const payload = {
      sede_id: sedeId,
      tipo_habitacion: editReceta.tipo_habitacion,
      insumo_id: editReceta.insumo_id,
      cantidad_a_descontar: Number(editReceta.cantidad_a_descontar),
    };
    if (editReceta.id) {
      const { error } = await supabase.from("receta_limpieza_habitacion")
        .update(payload).eq("id", editReceta.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("receta_limpieza_habitacion").insert(payload);
      if (error) return toast.error(error.message);
    }
    toast.success("Receta guardada");
    setEditReceta(null); load();
  };

  const eliminarReceta = async (id: string) => {
    if (!confirm("¿Eliminar esta línea de la receta?")) return;
    const { error } = await supabase.from("receta_limpieza_habitacion").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Eliminada"); load();
  };

  // ---------- Render ----------
  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Package className="h-7 w-7" /> Almacén de insumos
          </h1>
          <p className="text-muted-foreground">
            Stock de papel, jabón, champú, etc. El descuento ocurre automáticamente al pasar la
            habitación de <span className="text-blue-500 font-medium">Limpieza</span> →{" "}
            <span className="text-green-500 font-medium">Libre</span>.
          </p>
        </div>
        {canSeeAll && (
          <Select value={sedeId ?? ""} onValueChange={(v) => setSedeId(v || null)}>
            <SelectTrigger className="w-56"><SelectValue placeholder="Sede" /></SelectTrigger>
            <SelectContent>
              {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      {!sedeId ? (
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          Selecciona una sede para gestionar su almacén.
        </CardContent></Card>
      ) : (
        <Tabs defaultValue="insumos">
          <TabsList>
            <TabsTrigger value="insumos">Insumos</TabsTrigger>
            {!soloIngresos && <TabsTrigger value="recetas">Recetas por tipo</TabsTrigger>}
            <TabsTrigger value="movs">Movimientos</TabsTrigger>
          </TabsList>

          {/* ---------- INSUMOS ---------- */}
          <TabsContent value="insumos" className="space-y-3">
            {!soloIngresos && (
              <div className="flex justify-end">
                <Button onClick={() => setEditInsumo({ activo: true, stock_actual: 0, stock_minimo: 0 })}>
                  <Plus className="h-4 w-4" /> Nuevo insumo
                </Button>
              </div>
            )}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Insumo</TableHead>
                      <TableHead>Unidad</TableHead>
                      <TableHead className="text-right">Stock actual</TableHead>
                      <TableHead className="text-right">Mínimo</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">Cargando…</TableCell></TableRow>}
                    {!loading && insumos.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                        Aún no hay insumos. Crea el primero con "Nuevo insumo".
                      </TableCell></TableRow>
                    )}
                    {insumos.map((i) => {
                      const bajo = i.stock_actual < STOCK_BAJO_INSUMOS || i.stock_actual <= i.stock_minimo;
                      return (
                        <TableRow key={i.id}>
                          <TableCell className="font-medium">{i.nombre}</TableCell>
                          <TableCell className="text-muted-foreground">{i.unidad_medida}</TableCell>
                          <TableCell className={`text-right font-semibold ${bajo ? "text-destructive" : ""}`}>
                            {i.stock_actual}
                          </TableCell>
                          <TableCell className="text-right">{i.stock_minimo}</TableCell>
                          <TableCell>
                            {!i.activo ? <Badge variant="outline">Inactivo</Badge>
                              : bajo ? <Badge variant="destructive">Stock bajo</Badge>
                              : <Badge variant="secondary">OK</Badge>}
                          </TableCell>
                          <TableCell className="text-right space-x-1">
                            <Button size="sm" variant="outline" onClick={() => {
                              setAjusteFor(i); setAjusteTipo("ingreso");
                              setAjusteCantidad(""); setAjusteMotivo("");
                            }}>
                              <ArrowUpCircle className="h-4 w-4" /> Stock
                            </Button>
                            {!soloIngresos && (
                              <>
                                <Button size="sm" variant="ghost" onClick={() => setEditInsumo(i)}>
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => eliminarInsumo(i.id)}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------- RECETAS (solo admin) ---------- */}
          {!soloIngresos && (
          <TabsContent value="recetas" className="space-y-3">
            <div className="flex justify-end">
              <Button onClick={() => setEditReceta({})}>
                <Plus className="h-4 w-4" /> Añadir línea
              </Button>
            </div>
            {TIPOS_HABITACION.map((tipo) => {
              const lineas = recetas.filter(r => r.tipo_habitacion === tipo);
              return (
                <Card key={tipo}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base capitalize">
                      Habitación {tipo.replace("_", " ")}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Insumo</TableHead>
                          <TableHead className="text-right">Cantidad por limpieza</TableHead>
                          <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {lineas.length === 0 && (
                          <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-4">
                            Sin receta configurada para este tipo.
                          </TableCell></TableRow>
                        )}
                        {lineas.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell>{insumoMap[r.insumo_id]?.nombre ?? "—"}</TableCell>
                            <TableCell className="text-right">
                              {r.cantidad_a_descontar} {insumoMap[r.insumo_id]?.unidad_medida}
                            </TableCell>
                            <TableCell className="text-right space-x-1">
                              <Button size="sm" variant="ghost" onClick={() => setEditReceta(r)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => eliminarReceta(r.id)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>
          )}



          {/* ---------- MOVIMIENTOS ---------- */}
          <TabsContent value="movs">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4" /> Últimos 100 movimientos
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Insumo</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead className="text-right">Cantidad</TableHead>
                      <TableHead className="text-right">Stock resultante</TableHead>
                      <TableHead>Motivo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movs.length === 0 && (
                      <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                        Sin movimientos.
                      </TableCell></TableRow>
                    )}
                    {movs.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="text-xs">{new Date(m.created_at).toLocaleString()}</TableCell>
                        <TableCell>{insumoMap[m.insumo_id]?.nombre ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant={m.tipo === "consumo_limpieza" ? "secondary" : "outline"}>
                            {m.tipo}
                          </Badge>
                        </TableCell>
                        <TableCell className={`text-right font-semibold ${m.cantidad < 0 ? "text-destructive" : "text-green-600"}`}>
                          {m.cantidad > 0 ? "+" : ""}{m.cantidad}
                        </TableCell>
                        <TableCell className="text-right">{m.stock_resultante}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{m.motivo ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      {/* ===== Dialog: nuevo / editar insumo ===== */}
      <Dialog open={!!editInsumo} onOpenChange={(o) => !o && setEditInsumo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editInsumo?.id ? "Editar insumo" : "Nuevo insumo"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nombre</Label>
              <Input value={editInsumo?.nombre ?? ""}
                onChange={(e) => setEditInsumo({ ...editInsumo, nombre: e.target.value })}
                placeholder="Ej. Papel higiénico" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Unidad</Label>
                <Input value={editInsumo?.unidad_medida ?? ""}
                  onChange={(e) => setEditInsumo({ ...editInsumo, unidad_medida: e.target.value })}
                  placeholder="unidad, rollo, ml…" />
              </div>
              <div>
                <Label>Stock mínimo</Label>
                <Input type="number" value={editInsumo?.stock_minimo ?? 0}
                  onChange={(e) => setEditInsumo({ ...editInsumo, stock_minimo: Number(e.target.value) })} />
              </div>
            </div>
            {!editInsumo?.id && (
              <div>
                <Label>Stock inicial</Label>
                <Input type="number" value={editInsumo?.stock_actual ?? 0}
                  onChange={(e) => setEditInsumo({ ...editInsumo, stock_actual: Number(e.target.value) })} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditInsumo(null)}>Cancelar</Button>
            <Button onClick={guardarInsumo}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== Dialog: ajuste / ingreso de stock ===== */}
      <Dialog open={!!ajusteFor} onOpenChange={(o) => !o && setAjusteFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Movimiento de stock — {ajusteFor?.nombre}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-sm text-muted-foreground">
              Stock actual: <span className="font-semibold text-foreground">{ajusteFor?.stock_actual}</span>
            </div>
            {soloIngresos ? (
              <div className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                Recepción: solo puedes registrar <strong>ingresos</strong> de mercadería.
              </div>
            ) : (
              <div>
                <Label>Tipo de movimiento</Label>
                <Select value={ajusteTipo} onValueChange={(v) => setAjusteTipo(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ingreso">Ingreso (compra)</SelectItem>
                    <SelectItem value="ajuste">Ajuste (set absoluto)</SelectItem>
                    <SelectItem value="merma">Merma / pérdida</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>{ajusteTipo === "ajuste" ? "Nuevo stock total" : "Cantidad"}</Label>
              <Input type="number" value={ajusteCantidad}
                onChange={(e) => setAjusteCantidad(e.target.value)} />
            </div>
            <div>
              <Label>Motivo (opcional)</Label>
              <Input value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)}
                placeholder="Factura #123, conteo físico, etc." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAjusteFor(null)}>Cancelar</Button>
            <Button onClick={registrarMovimiento}>Registrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ===== Dialog: receta ===== */}
      <Dialog open={!!editReceta} onOpenChange={(o) => !o && setEditReceta(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editReceta?.id ? "Editar línea" : "Añadir línea a la receta"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Tipo de habitación</Label>
              <Select value={editReceta?.tipo_habitacion ?? ""}
                onValueChange={(v) => setEditReceta({ ...editReceta, tipo_habitacion: v })}>
                <SelectTrigger><SelectValue placeholder="Selecciona…" /></SelectTrigger>
                <SelectContent>
                  {TIPOS_HABITACION.map(t => (
                    <SelectItem key={t} value={t} className="capitalize">
                      {t.replace("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Insumo</Label>
              <Select value={editReceta?.insumo_id ?? ""}
                onValueChange={(v) => setEditReceta({ ...editReceta, insumo_id: v })}>
                <SelectTrigger><SelectValue placeholder="Selecciona insumo" /></SelectTrigger>
                <SelectContent>
                  {insumos.filter(i => i.activo).map(i => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.nombre} ({i.unidad_medida})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Cantidad a descontar por limpieza</Label>
              <Input type="number" step="0.01"
                value={editReceta?.cantidad_a_descontar ?? ""}
                onChange={(e) => setEditReceta({ ...editReceta, cantidad_a_descontar: Number(e.target.value) })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditReceta(null)}>Cancelar</Button>
            <Button onClick={guardarReceta}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
