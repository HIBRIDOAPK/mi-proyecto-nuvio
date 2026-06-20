import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sparkles, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/limpieza")({
  head: () => ({ meta: [{ title: "Limpieza — Nuvio-VelTaf" }] }),
  component: LimpiezaPage,
});

interface Hab {
  id: string; numero: string; piso: number;
  sedes: { nombre: string } | null;
}

async function fetchLimpieza(): Promise<Hab[]> {
  const { data } = await supabase.from("habitaciones")
    .select("id,numero,piso,sedes(nombre)")
    .eq("estado", "limpieza").order("numero");
  return (data ?? []) as unknown as Hab[];
}

function LimpiezaPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const habsQuery = useQuery({
    queryKey: ["limpieza"],
    queryFn: fetchLimpieza,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
  const habs = habsQuery.data ?? [];

  useEffect(() => {
    const ch = supabase.channel("limp-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "habitaciones" },
        () => qc.invalidateQueries({ queryKey: ["limpieza"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const finalizar = async (h: Hab) => {
    const { error } = await supabase.from("habitaciones").update({ estado: "libre" }).eq("id", h.id);
    if (error) { toast.error(error.message); return; }
    // marcar limpieza pendiente como finalizada
    await supabase.from("limpiezas").update({
      estado: "finalizada", hora_fin: new Date().toISOString(),
      responsable_id: user?.id ?? null,
    }).eq("habitacion_id", h.id).eq("estado", "pendiente");
    // Descuento automático de insumos según la receta de este tipo de habitación.
    const { data, error: rpcErr } = await supabase.rpc("descontar_insumos_limpieza", {
      _habitacion_id: h.id,
    });
    if (rpcErr) toast.warning(`Habitación liberada, pero el descuento falló: ${rpcErr.message}`);
    else {
      const movs = (data as any)?.movimientos ?? [];
      if (movs.length) {
        toast.success(`Habitación ${h.numero} libre. Descontados: ${movs.map((m: any) => `${m.insumo} (-${m.descontado})`).join(", ")}`);
      } else {
        toast.success(`Habitación ${h.numero} disponible`);
      }
    }
    qc.invalidateQueries({ queryKey: ["limpieza"] });
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Limpieza</h1>
        <p className="text-muted-foreground">Habitaciones que requieren limpieza</p>
      </div>

      {!habs.length ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          ✨ No hay habitaciones pendientes de limpieza.
        </CardContent></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {habs.map(h => (
            <Card key={h.id} className="border-2 bg-status-limpieza text-status-limpieza-fg">
              <CardContent className="p-5 text-center space-y-3">
                <Sparkles className="h-7 w-7 mx-auto opacity-90" />
                <div className="text-3xl font-bold">{h.numero ?? "—"}</div>
                <div className="text-xs opacity-90">Piso {h.piso ?? "—"} • {h.sedes?.nombre ?? "—"}</div>
                <Button onClick={() => finalizar(h)} variant="secondary" className="w-full">
                  <CheckCircle2 className="h-4 w-4" /> Marcar como Libre
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
