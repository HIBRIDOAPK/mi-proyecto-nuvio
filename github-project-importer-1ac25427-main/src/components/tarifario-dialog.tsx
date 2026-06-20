// Modal de consulta rápida: lee directamente los MODIFICADORES ACTIVOS
// (planes reales por horas) de la sede y los agrupa por tipo de habitación
// donde están asignados. Usa TanStack Query con keepPreviousData para una
// transición fluida sin flashes blancos.

import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Loader2, ArrowRight } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";

interface Opcion { id: string; nombre: string; precio: number; horas: number | null; orden: number; }
interface Modificador {
  id: string;
  nombre: string;
  sede_id: string;
  activo: boolean;
  modificador_opciones: Opcion[];
  habitacion_modificadores: { habitaciones: { tipo: string; sede_id: string } | null }[];
}
interface Sede { id: string; nombre: string; }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sedeId?: string | null;
  sedes?: Sede[];
}

const TIPO_LABEL: Record<string, string> = {
  simple: "Simple",
  doble: "Doble",
  matrimonial: "Matrimonial",
  suite: "Suite",
  jacuzzi: "Jacuzzi",
  familiar: "Familiar",
};

export function TarifarioDialog({ open, onOpenChange, sedeId, sedes }: Props) {
  const navigate = useNavigate();
  const irAHabitaciones = (tipo: string) => {
    if (tipo === "__sin_asignar__") return;
    onOpenChange(false);
    navigate({ to: "/habitaciones", search: { tipo } });
  };
  const { data, isFetching } = useQuery({
    enabled: open,
    queryKey: ["tarifario-modificadores", sedeId ?? "all"],
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    queryFn: async () => {
      let q = supabase
        .from("modificadores")
        .select(
          "id,nombre,sede_id,activo,modificador_opciones(id,nombre,precio,horas,orden),habitacion_modificadores(habitaciones(tipo,sede_id))",
        )
        .eq("activo", true)
        .order("nombre");
      if (sedeId) q = q.eq("sede_id", sedeId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Modificador[];
    },
  });

  // Agrupar por (sede → tipo de habitación → modificador)
  type Grupo = { tipo: string; mods: Modificador[] };
  const porSede: Record<string, Grupo[]> = {};
  (data ?? []).forEach((m) => {
    const tipos = new Set<string>();
    (m.habitacion_modificadores ?? []).forEach((hm) => {
      if (hm.habitaciones?.tipo) tipos.add(hm.habitaciones.tipo);
    });
    if (tipos.size === 0) tipos.add("__sin_asignar__");
    tipos.forEach((tipo) => {
      const arr = (porSede[m.sede_id] ||= []);
      let g = arr.find((x) => x.tipo === tipo);
      if (!g) { g = { tipo, mods: [] }; arr.push(g); }
      g.mods.push(m);
    });
  });

  const isEmpty = !isFetching && (data?.length ?? 0) === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tarifario vigente</DialogTitle>
          <DialogDescription>Planes activos por tipo de habitación.</DialogDescription>
        </DialogHeader>

        <div className="relative min-h-[160px]">
          {isFetching && !data && (
            <div className="py-10 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {isEmpty ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No hay modificadores activos{sedeId ? " para esta sede" : ""}.
            </div>
          ) : (
            <div className="space-y-5 max-h-[60vh] overflow-y-auto">
              {Object.entries(porSede).map(([sid, grupos]) => {
                const sNombre = sedes?.find((s) => s.id === sid)?.nombre;
                return (
                  <div key={sid} className="space-y-4">
                    {sNombre && !sedeId && (
                      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                        {sNombre}
                      </h3>
                    )}
                    {grupos
                      .sort((a, b) => a.tipo.localeCompare(b.tipo))
                      .map((g) => (
                        <div key={g.tipo} className="space-y-2">
                          <button
                            type="button"
                            onClick={() => irAHabitaciones(g.tipo)}
                            disabled={g.tipo === "__sin_asignar__"}
                            className="w-full flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide hover:text-primary transition-colors disabled:opacity-60 disabled:cursor-default disabled:hover:text-current group"
                            title={g.tipo === "__sin_asignar__" ? "" : "Ver habitaciones de este tipo"}
                          >
                            <span>
                              {g.tipo === "__sin_asignar__"
                                ? "Sin asignar a habitación"
                                : TIPO_LABEL[g.tipo] ?? g.tipo}
                            </span>
                            {g.tipo !== "__sin_asignar__" && (
                              <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                            )}
                          </button>
                          {g.mods.map((m) => {
                            const opciones = [...(m.modificador_opciones ?? [])].sort(
                              (a, b) => (a.orden ?? 0) - (b.orden ?? 0),
                            );
                            return (
                              <div key={`${g.tipo}-${m.id}`} className="rounded-md border">
                                <div className="px-3 py-2 text-xs font-medium bg-muted/40">
                                  {m.nombre}
                                </div>
                                <Table>
                                  <TableHeader>
                                    <TableRow>
                                      <TableHead>Plan</TableHead>
                                      <TableHead className="text-center">Duración</TableHead>
                                      <TableHead className="text-right">Precio</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {opciones.length === 0 ? (
                                      <TableRow>
                                        <TableCell colSpan={3} className="text-center text-xs text-muted-foreground">
                                          Sin opciones configuradas
                                        </TableCell>
                                      </TableRow>
                                    ) : opciones.map((o) => (
                                      <TableRow key={o.id}>
                                        <TableCell className="font-medium">{o.nombre}</TableCell>
                                        <TableCell className="text-center">
                                          {o.horas != null ? `${o.horas}h` : "—"}
                                        </TableCell>
                                        <TableCell className="text-right font-mono">
                                          S/ {Number(o.precio ?? 0).toFixed(2)}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
