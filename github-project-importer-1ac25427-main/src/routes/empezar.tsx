import { createFileRoute, Navigate } from "@tanstack/react-router";

// El flujo multinegocio quedó suspendido: Nuvio-VelTaf PMS 1.0 es exclusivo
// para hoteles. Redirigimos directo al registro con rubro "hoteleria" preset.
export const Route = createFileRoute("/empezar")({
  ssr: false,
  component: () => {
    try { sessionStorage.setItem("signup_tipo_negocio", "hoteleria"); } catch {}
    return <Navigate to="/auth" search={{ mode: "signup" } as any} replace />;
  },
});
