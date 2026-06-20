import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BedDouble, RefreshCw, LogIn, Search, Tags } from "lucide-react";
import { cn } from "@/lib/utils";
import { CheckInDialog } from "@/components/check-in-dialog";
import { RoomGridSkeleton } from "@/components/page-skeleton";
import { HabitacionOcupadaDialog } from "@/components/habitacion-ocupada-dialog";
import { TarifarioDialog } from "@/components/tarifario-dialog";
import { useSedeActiva } from "@/lib/sede-activa";
import { useRealtimeSede } from "@/hooks/use-realtime-sede";

export const Route = createFileRoute("/_authenticated/habitaciones")({
  head: () => ({ meta: [{ title: "Habitaciones — Nuvio-VelTaf" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    tipo: typeof search.tipo === "string" ? search.tipo : undefined,
  }),
  component: HabitacionesPage,
});

type Estado = "libre" | "ocupada" | "reservada" | "limpieza" | "mantenimiento";
interface Hab {
  id: string; sede_id: string; numero: string; tipo: string;
  piso: number; precio_base: number; estado: Estado; observaciones: string | null;
}

interface EstadiaActivaRow {
  habitacion_id: string;
  huesped_nombre: string | null;
}

const estados: { value: Estado; label: string; cls: string }[] = [
  { value: "libre", label: "Libre", cls: "bg-status-libre text-status-libre-fg" },
  { value: "ocupada", label: "Ocupada", cls: "bg-status-ocupada text-status-ocupada-fg" },
  { value: "reservada", label: "Reservada", cls: "bg-status-reservada text-status-reservada-fg" },
  { value: "limpieza", label: "Limpieza", cls: "bg-status-limpieza text-status-limpieza-fg" },
  { value: "mantenimiento", label: "Mantenimiento", cls: "bg-status-mantenimiento text-status-mantenimiento-fg" },
];

const tipoLabel: Record<string, string> = {
  simple: "Simple", matrimonial: "Matrimonial", doble_cama: "Doble Cama", suite: "Suite",
};

async function fetchHabs(sedeId: string | null): Promise<Hab[]> {
  let q = supabase.from("habitaciones").select("*").order("piso").order("numero");
  if (sedeId) q = q.eq("sede_id", sedeId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Hab[];
}

async function fetchOcupantes(sedeId: string | null): Promise<EstadiaActivaRow[]> {
  let q = supabase.from("estadias")
    .select("habitacion_id,huespedes(nombre)")
    .eq("estado", "activa");
  if (sedeId) q = q.eq("sede_id", sedeId);
  const { data } = await q;
  return (data ?? []).map((r: { habitacion_id: string; huespedes: { nombre: string } | null }) => ({
    habitacion_id: r.habitacion_id,
    huesped_nombre: r.huespedes?.nombre ?? null,
  }));
}

function HabitacionesPage() {
  const qc = useQueryClient();
  const { sedes, sedeActivaId, canSeeAll, setSedeActiva } = useSedeActiva();
  const { tipo: tipoFiltro } = Route.useSearch();
  const navigate = Route.useNavigate();
  // Admin puede ver "Todas las sedes"; recepcionista queda amarrado a su sede activa.
  const [filtroSede, setFiltroSede] = useState<string>(sedeActivaId ?? "all");
  const sedeFiltro = canSeeAll
    ? (filtroSede === "all" ? null : filtroSede)
    : sedeActivaId;

  const [filtroEstado, setFiltroEstado] = useState<Estado | "all">("all");
  const [busqueda, setBusqueda] = useState("");
  const [sel, setSel] = useState<Hab | null>(null);
  const [checkInHab, setCheckInHab] = useState<Hab | null>(null);
  const [ocupadaHab, setOcupadaHab] = useState<Hab | null>(null);
  const [tarifarioOpen, setTarifarioOpen] = useState(false);

  const habsQuery = useQuery({
    queryKey: ["habitaciones", sedeFiltro ?? "all"],
    queryFn: () => fetchHabs(sedeFiltro),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
  const ocupantesQuery = useQuery({
    queryKey: ["estadias-activas", sedeFiltro ?? "all"],
    queryFn: () => fetchOcupantes(sedeFiltro),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const habs = habsQuery.data ?? [];
  const ocupantes = ocupantesQuery.data ?? [];
  const ocupanteMap = useMemo(() => {
    const m = new Map<string, string>();
    ocupantes.forEach((o) => { if (o.huesped_nombre) m.set(o.habitacion_id, o.huesped_nombre); });
    return m;
  }, [ocupantes]);

  const loading = habsQuery.isLoading && !habsQuery.data;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["habitaciones"] });
    qc.invalidateQueries({ queryKey: ["estadias-activas"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  // Realtime: una sola suscripción por sede (cubre habitaciones, tarifas,
  // planes, estadías, turnos, reservas, ventas).
  useRealtimeSede({
    sedeId: sedeFiltro,
    queryClient: qc,
    invalidateKeys: [["habitaciones"], ["estadias-activas"], ["planes"], ["tarifas"], ["dashboard"]],
  });

  const filtered = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return habs.filter((h) => {
      if (filtroEstado !== "all" && h.estado !== filtroEstado) return false;
      if (tipoFiltro && h.tipo !== tipoFiltro) return false;
      if (!q) return true;
      if (h.numero.toLowerCase().includes(q)) return true;
      const ocup = ocupanteMap.get(h.id);
      if (ocup && ocup.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [habs, filtroEstado, tipoFiltro, busqueda, ocupanteMap]);

  const groupedByPiso = useMemo(() => {
    const g: Record<number, Hab[]> = {};
    filtered.forEach((h) => { (g[h.piso] ||= []).push(h); });
    return Object.entries(g).sort(([a], [b]) => Number(a) - Number(b));
  }, [filtered]);

  const cambiarEstado = async (hab: Hab, nuevo: Estado) => {
    const estadoPrevio = hab.estado;
    const { error } = await supabase.from("habitaciones").update({ estado: nuevo }).eq("id", hab.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Habitación ${hab.numero} → ${nuevo}`);
    // Descuento automático SOLO en la transición Limpieza → Libre.
    if (estadoPrevio === "limpieza" && nuevo === "libre") {
      const { data, error: rpcErr } = await supabase.rpc("descontar_insumos_limpieza", {
        _habitacion_id: hab.id,
      });
      if (rpcErr) toast.warning(`Habitación liberada, pero no se descontaron insumos: ${rpcErr.message}`);
      else {
        const movs = (data as any)?.movimientos ?? [];
        if (movs.length) toast.info(`Insumos descontados: ${movs.map((m: any) => `${m.insumo} (-${m.descontado})`).join(", ")}`);
      }
    }
    setSel(null);
  };

  // Click handler con flujo condicional:
  //   libre     → check-in dialog
  //   ocupada   → modal informativo de huésped (no permite cambiar estado a mano)
  //   resto     → cambio manual de estado
  const onCardClick = (h: Hab) => {
    if (h.estado === "libre") setCheckInHab(h);
    else if (h.estado === "ocupada") setOcupadaHab(h);
    else setSel(h);
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Habitaciones</h1>
          <p className="text-muted-foreground">Verde: check-in · Roja: info del huésped · Otros estados: cambiar</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSeeAll && (
            <Select value={filtroSede} onValueChange={(v) => { setFiltroSede(v); if (v !== "all") setSedeActiva(v); }}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Sede" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las sedes</SelectItem>
                {sedes.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={filtroEstado} onValueChange={(v) => setFiltroEstado(v as Estado | "all")}>
            <SelectTrigger className="w-44"><SelectValue placeholder="Estado" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los estados</SelectItem>
              {estados.map((e) => <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={invalidate}><RefreshCw className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* Buscador + Tarifario */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por número de habitación o nombre de huésped…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="pl-9 h-10"
          />
        </div>
        <Button variant="outline" className="gap-2" onClick={() => setTarifarioOpen(true)}>
          <Tags className="h-4 w-4" /> Tarifario
        </Button>
        {tipoFiltro && (
          <Button
            variant="secondary"
            size="sm"
            className="gap-2"
            onClick={() => navigate({ search: (prev: { tipo?: string }) => ({ ...prev, tipo: undefined }) })}
          >
            Tipo: {tipoLabel[tipoFiltro] ?? tipoFiltro} ✕
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {estados.map((e) => (
          <div key={e.value} className="flex items-center gap-2 text-sm">
            <span className={cn("h-3 w-3 rounded", e.cls)} />
            <span className="text-muted-foreground">{e.label} ({habs.filter((h) => h.estado === e.value).length})</span>
          </div>
        ))}
      </div>

      {loading ? (
        <RoomGridSkeleton />
      ) : groupedByPiso.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">No hay habitaciones para mostrar</div>
      ) : (
        groupedByPiso.map(([piso, items]) => (
          <div key={piso}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Piso {piso}</h2>
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {items.map((h) => {
                const est = estados.find((e) => e.value === h.estado)!;
                const ocup = ocupanteMap.get(h.id);
                return (
                  <Card
                    key={h.id}
                    onClick={() => onCardClick(h)}
                    className={cn(
                      "cursor-pointer transition-all hover:scale-[1.02] active:scale-95 border-2 overflow-hidden relative",
                      est.cls,
                    )}
                  >
                    <CardContent className="p-4 text-center">
                      <BedDouble className="h-7 w-7 mx-auto mb-2 opacity-90" />
                      <div className="text-3xl font-bold">{h.numero ?? "—"}</div>
                      <div className="text-xs uppercase tracking-wide mt-1 opacity-90">{tipoLabel[h.tipo] ?? h.tipo ?? "—"}</div>
                      <div className="text-sm font-semibold mt-2">S/ {Number(h.precio_base ?? 0).toFixed(2)}</div>
                      <div className="mt-2 text-[11px] font-bold uppercase flex items-center justify-center gap-1">
                        {h.estado === "libre" && <LogIn className="h-3 w-3" />}
                        {est.label}
                      </div>
                      {ocup && h.estado === "ocupada" && (
                        <div className="mt-1 text-[10px] font-medium opacity-90 truncate" title={ocup}>
                          {ocup}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Cambio manual de estado: deshabilitado para "ocupada" (usar checkout) */}
      <Dialog open={!!sel} onOpenChange={(o) => !o && setSel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Habitación {sel?.numero}</DialogTitle>
            <DialogDescription>
              {sel && `${tipoLabel[sel.tipo]} • Piso ${sel.piso} • S/ ${Number(sel.precio_base).toFixed(2)}`}
            </DialogDescription>
          </DialogHeader>
          {sel && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">Cambiar estado:</p>
              <div className="grid grid-cols-2 gap-2">
                {estados.filter((e) => e.value !== "ocupada").map((e) => (
                  <Button
                    key={e.value}
                    variant={sel.estado === e.value ? "default" : "outline"}
                    onClick={() => cambiarEstado(sel, e.value)}
                    className="justify-start"
                  >
                    <span className={cn("h-3 w-3 rounded mr-2", e.cls)} />
                    {e.label}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Para marcar como "Ocupada" usa el flujo de check-in. Para liberar una habitación ocupada, completa el check-out.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSel(null)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CheckInDialog
        open={!!checkInHab}
        onOpenChange={(o) => !o && setCheckInHab(null)}
        habitacion={checkInHab}
        sedeNombre={sedes.find((s) => s.id === checkInHab?.sede_id)?.nombre}
        onSuccess={invalidate}
      />

      <HabitacionOcupadaDialog
        open={!!ocupadaHab}
        onOpenChange={(o) => !o && setOcupadaHab(null)}
        habitacion={ocupadaHab}
      />

      <TarifarioDialog
        open={tarifarioOpen}
        onOpenChange={setTarifarioOpen}
        sedeId={sedeFiltro}
        sedes={sedes}
      />
    </div>
  );
}
