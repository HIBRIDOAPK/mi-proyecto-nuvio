import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";

async function registrarErrorTecnico(error: Error) {
  try {
    const { data: u } = await supabase.auth.getUser();
    await supabase.from("auditoria").insert({
      usuario_id: u.user?.id ?? null,
      accion: "error_render",
      tabla: "ui",
      registro_id: null,
      datos: {
        mensaje: String(error?.message ?? error).slice(0, 500),
        stack: (error?.stack ?? "").toString().slice(0, 1500),
        ruta: typeof window !== "undefined" ? window.location.pathname : null,
      } as never,
    });
  } catch {
    // Silencioso: no podemos romper el boundary
  }
}

export function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    console.error("[AppErrorBoundary]", error);
    reportLovableError(error, { boundary: "app_error_boundary" });
    void registrarErrorTecnico(error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <Card className="max-w-md w-full">
        <CardContent className="p-6 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Algo salió mal</h2>
            <p className="text-sm text-muted-foreground">
              No pudimos cargar esta pantalla. Tu información está a salvo.
            </p>
          </div>
          <div className="flex gap-2 justify-center pt-2">
            <Button
              onClick={() => {
                router.invalidate();
                reset();
              }}
              size="sm"
            >
              <RefreshCw className="h-4 w-4 mr-1" /> Reintentar
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.navigate({ to: "/dashboard" })}
            >
              <Home className="h-4 w-4 mr-1" /> Ir al inicio
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
