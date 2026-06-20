import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { DashboardSkeleton } from "@/components/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BedDouble, CheckCircle2, XCircle, Calendar, Sparkles, Wrench, AlertTriangle, TrendingUp,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Nuvio-VelTaf" }] }),
  component: Dashboard,
});

async function fetchHabitacionesEstado() {
  const { data, error } = await supabase.from("habitaciones").select("estado");
  if (error) throw error;
  const counts = (data ?? []).reduce(
    (acc, h) => { acc[h.estado] = (acc[h.estado] ?? 0) + 1; return acc; },
    {} as Record<string, number>,
  );
  return {
    total: data?.length ?? 0,
    libre: counts.libre ?? 0,
    ocupada: counts.ocupada ?? 0,
    reservada: counts.reservada ?? 0,
    limpieza: counts.limpieza ?? 0,
    mantenimiento: counts.mantenimiento ?? 0,
  };
}

async function fetchVentasYReservas() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const firstMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const [vh, vm, rh] = await Promise.all([
    supabase.from("ventas").select("total").gte("fecha", today.toISOString()),
    supabase.from("ventas").select("total").gte("fecha", firstMonth.toISOString()),
    supabase.from("reservas").select("*", { count: "exact", head: true }).eq("fecha", today.toISOString().slice(0, 10)),
  ]);
  return {
    ventasHoy: (vh.data ?? []).reduce((s, v) => s + Number(v.total), 0),
    ventasMes: (vm.data ?? []).reduce((s, v) => s + Number(v.total), 0),
    reservasHoy: rh.count ?? 0,
  };
}

function Dashboard() {
  const qc = useQueryClient();

  const habQuery = useQuery({
    queryKey: ["dashboard", "habitaciones-estado"],
    queryFn: fetchHabitacionesEstado,
  });

  // Segundo plano: no bloquea el primer pintado
  const ventasQuery = useQuery({
    queryKey: ["dashboard", "ventas-reservas"],
    queryFn: fetchVentasYReservas,
  });

  useEffect(() => {
    const ch = supabase
      .channel("dashboard-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "habitaciones" },
        () => qc.invalidateQueries({ queryKey: ["dashboard", "habitaciones-estado"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "ventas" },
        () => qc.invalidateQueries({ queryKey: ["dashboard", "ventas-reservas"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  if (habQuery.isLoading && !habQuery.data) return <DashboardSkeleton />;

  const stats = habQuery.data ?? { total: 0, libre: 0, ocupada: 0, reservada: 0, limpieza: 0, mantenimiento: 0 };
  const ventas = ventasQuery.data;
  const ocupacion = stats.total ? Math.round((stats.ocupada / stats.total) * 100) : 0;

  const tiles = [
    { label: "Habitaciones totales", value: stats.total, icon: BedDouble, color: "text-primary" },
    { label: "Libres", value: stats.libre, icon: CheckCircle2, color: "text-status-libre" },
    { label: "Ocupadas", value: stats.ocupada, icon: XCircle, color: "text-status-ocupada" },
    { label: "Reservadas", value: stats.reservada, icon: Calendar, color: "text-status-reservada" },
    { label: "En limpieza", value: stats.limpieza, icon: Sparkles, color: "text-status-limpieza" },
    { label: "Mantenimiento", value: stats.mantenimiento, icon: Wrench, color: "text-status-mantenimiento" },
  ];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Resumen operativo en tiempo real</p>
      </div>

      <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {tiles.map((t) => (
          <Card key={t.label}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">{t.label}</p>
                  <p className="text-3xl font-bold mt-1">{t.value}</p>
                </div>
                <t.icon className={`h-6 w-6 ${t.color}`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Ventas del día</CardTitle></CardHeader>
          <CardContent>
            {ventas ? (
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-status-libre" />
                <span className="text-3xl font-bold">S/ {ventas.ventasHoy.toFixed(2)}</span>
              </div>
            ) : <Skeleton className="h-9 w-32" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Ventas del mes</CardTitle></CardHeader>
          <CardContent>
            {ventas ? (
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                <span className="text-3xl font-bold">S/ {ventas.ventasMes.toFixed(2)}</span>
              </div>
            ) : <Skeleton className="h-9 w-32" />}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Ocupación actual</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <span className="text-3xl font-bold">{ocupacion}%</span>
              <span className="text-xs text-muted-foreground">
                {ventas ? `${ventas.reservasHoy} reservas hoy` : "—"}
              </span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-secondary">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${ocupacion}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-status-vencer" />
            Alertas
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No hay alertas activas. Las habitaciones próximas a vencer aparecerán aquí automáticamente.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
