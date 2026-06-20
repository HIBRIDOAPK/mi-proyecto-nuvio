import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderModule } from "@/components/placeholder-module";
import { BarChart3 } from "lucide-react";
export const Route = createFileRoute("/_authenticated/reportes")({
  component: () => <PlaceholderModule title="Reportes" description="Reportes diarios, semanales y mensuales" icon={BarChart3} />,
});
