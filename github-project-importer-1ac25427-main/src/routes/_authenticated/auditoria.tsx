import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderModule } from "@/components/placeholder-module";
import { FileSearch } from "lucide-react";
export const Route = createFileRoute("/_authenticated/auditoria")({
  component: () => <PlaceholderModule title="Auditoría" description="Registro de actividad y eventos del sistema" icon={FileSearch} />,
});
