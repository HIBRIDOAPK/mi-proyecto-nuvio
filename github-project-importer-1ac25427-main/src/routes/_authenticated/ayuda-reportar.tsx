import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderModule } from "@/components/placeholder-module";
import { Bug } from "lucide-react";
export const Route = createFileRoute("/_authenticated/ayuda-reportar")({
  component: () => <PlaceholderModule title="Reportar problema" description="Notificar errores o incidencias al equipo Nuvio-VelTaf" icon={Bug} />,
});
