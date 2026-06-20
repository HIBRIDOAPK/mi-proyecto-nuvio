// Pantalla intermedia post-login: el usuario elige con qué sede operará la
// jornada. Si solo tiene una asignada, la auto-selecciona y reenvía al
// dashboard sin mostrar nada.

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useSedeActiva } from "@/lib/sede-activa";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Building2, MapPin, Phone, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/seleccionar-sede")({
  ssr: false,
  component: SeleccionarSede,
});

function SeleccionarSede() {
  const navigate = useNavigate();
  const { sedes, loading, sedeActivaId, setSedeActiva } = useSedeActiva();

  // Si ya hay sede activa y existe en la lista, saltar directo.
  useEffect(() => {
    if (!loading && sedeActivaId && sedes.some(s => s.id === sedeActivaId)) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [loading, sedeActivaId, sedes, navigate]);

  // Si tras cargar el usuario solo tiene una sede, el provider la auto-selecciona;
  // el efecto de arriba dispara la navegación.

  const elegir = (id: string) => {
    setSedeActiva(id);
    navigate({ to: "/dashboard", replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (sedes.length === 0) {
    return (
      <div className="min-h-[calc(100dvh-3.5rem)] flex items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Sin sedes asignadas</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>Tu usuario aún no tiene ninguna sede asignada. Solicita al administrador que te asigne una para poder operar.</p>
            <Button variant="outline" onClick={() => navigate({ to: "/dashboard" })}>Ir al dashboard</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] bg-gradient-to-br from-slate-50 via-white to-blue-50/40 p-6 sm:p-10">
      <div className="max-w-5xl mx-auto">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold tracking-tight">Selecciona la sede de tu jornada</h1>
          <p className="text-muted-foreground mt-2">
            Toda la operación (habitaciones, ventas, caja e inventario) quedará amarrada a esta sede hasta que cambies.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sedes.map((s) => (
            <button
              key={s.id}
              onClick={() => elegir(s.id)}
              className="group text-left rounded-2xl border bg-card p-5 shadow-sm hover:shadow-lg hover:border-primary/60 hover:-translate-y-0.5 transition-all"
            >
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Building2 className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{s.nombre}</div>
                  {s.tipo_negocio && (
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">
                      {s.tipo_negocio}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                {s.direccion && (
                  <div className="flex items-start gap-2"><MapPin className="h-4 w-4 mt-0.5 shrink-0" /><span className="line-clamp-2">{s.direccion}</span></div>
                )}
                {s.telefono && (
                  <div className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0" /><span>{s.telefono}</span></div>
                )}
              </div>
              <div className="mt-5">
                <span className="inline-flex items-center text-sm font-medium text-primary group-hover:underline">
                  Operar esta sede →
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
