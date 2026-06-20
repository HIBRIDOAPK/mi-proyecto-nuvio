import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderModule } from "@/components/placeholder-module";
import { Lightbulb } from "lucide-react";
export const Route = createFileRoute("/_authenticated/ayuda-sugerencia")({
  component: () => <PlaceholderModule title="Enviar sugerencia" description="Comparte ideas para mejorar el sistema" icon={Lightbulb} />,
});
