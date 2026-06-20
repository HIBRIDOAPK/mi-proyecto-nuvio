import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderModule } from "@/components/placeholder-module";
import { Sparkles } from "lucide-react";
export const Route = createFileRoute("/_authenticated/ayuda-funcion")({
  component: () => <PlaceholderModule title="Solicitar función" description="Pide una nueva funcionalidad para tu negocio" icon={Sparkles} />,
});
