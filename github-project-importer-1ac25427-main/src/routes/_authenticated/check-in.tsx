import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { BedDouble, LogIn } from "lucide-react";
import { CheckInDialog } from "@/components/check-in-dialog";

export const Route = createFileRoute("/_authenticated/check-in")({
  head: () => ({ meta: [{ title: "Check-in — Nuvio-VelTaf" }] }),
  component: CheckInPage,
});

interface Hab {
  id: string; sede_id: string; numero: string; tipo: string;
  piso: number; precio_base: number; estado: string;
}
interface Sede { id: string; nombre: string; }

function CheckInPage() {
  const [habs, setHabs] = useState<Hab[]>([]);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [sel, setSel] = useState<Hab | null>(null);

  const load = async () => {
    const [{ data: s }, { data: h }] = await Promise.all([
      supabase.from("sedes").select("id,nombre"),
      supabase.from("habitaciones").select("*").eq("estado", "libre").order("numero"),
    ]);
    setSedes((s ?? []) as Sede[]);
    setHabs((h ?? []) as Hab[]);
  };

  useEffect(() => {
    load();
    const ch = supabase.channel("checkin-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "habitaciones" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Check-in</h1>
        <p className="text-muted-foreground">
          Selecciona una habitación libre para registrar el ingreso del huésped
        </p>
      </div>

      {!habs.length ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          No hay habitaciones libres en este momento.
        </CardContent></Card>
      ) : (
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {habs.map((h) => (
            <Card key={h.id} onClick={() => setSel(h)}
              className={cn("cursor-pointer transition-all hover:scale-[1.02] active:scale-95",
                "border-2 bg-status-libre text-status-libre-fg")}>
              <CardContent className="p-4 text-center">
                <BedDouble className="h-7 w-7 mx-auto mb-2 opacity-90" />
                <div className="text-3xl font-bold">{h.numero}</div>
                <div className="text-xs uppercase mt-1 opacity-90">Piso {h.piso}</div>
                <div className="mt-2 text-[11px] font-bold uppercase flex items-center justify-center gap-1">
                  <LogIn className="h-3 w-3" /> LIBRE
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CheckInDialog
        open={!!sel}
        onOpenChange={(o) => !o && setSel(null)}
        habitacion={sel}
        sedeNombre={sedes.find((s) => s.id === sel?.sede_id)?.nombre}
        onSuccess={load}
      />
    </div>
  );
}
