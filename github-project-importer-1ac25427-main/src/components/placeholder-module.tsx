import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Construction } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface Props {
  title: string;
  description: string;
  icon: LucideIcon;
}

export function PlaceholderModule({ title, description, icon: Icon }: Props) {
  return (
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <Card>
        <CardContent className="p-12 text-center space-y-3">
          <div className="mx-auto h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Icon className="h-8 w-8 text-primary" />
          </div>
          <h2 className="text-xl font-semibold">Próximamente</h2>
          <p className="text-muted-foreground max-w-md mx-auto text-sm">
            Este módulo está listo en la base de datos. La interfaz se construirá en la siguiente iteración —
            todas las tablas, permisos y relaciones ya están operativas.
          </p>
          <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground pt-2">
            <Construction className="h-4 w-4" /> En desarrollo
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Re-export createFileRoute for placeholder modules
export { createFileRoute };
