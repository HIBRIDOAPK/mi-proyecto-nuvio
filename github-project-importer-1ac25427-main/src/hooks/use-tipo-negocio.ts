import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export type TipoNegocio = "hoteleria" | "mecanica" | "restaurante" | "hospedaje" | "tienda" | "mixto" | null;

export function useTipoNegocio() {
  const { user } = useAuth();
  const [tipo, setTipo] = useState<TipoNegocio>(null);

  useEffect(() => {
    if (!user) { setTipo(null); return; }
    supabase.from("profiles").select("tipo_negocio").eq("id", user.id).maybeSingle()
      .then(({ data }) => setTipo((data?.tipo_negocio as TipoNegocio) ?? "mixto"));
  }, [user]);

  return tipo;
}

// Define which modules each business type sees
const MODULE_MAP: Record<NonNullable<TipoNegocio>, Set<string>> = {
  hoteleria:   new Set(["dashboard","habitaciones","check-in","check-out","reservas","huespedes","productos","ventas","caja","pedidos-web","limpieza","mantenimiento","reportes","sedes","usuarios","whatsapp","configuracion"]),
  hospedaje:   new Set(["dashboard","habitaciones","check-in","check-out","reservas","huespedes","caja","pedidos-web","limpieza","mantenimiento","reportes","sedes","usuarios","whatsapp","configuracion"]),
  restaurante: new Set(["dashboard","productos","ventas","caja","pedidos-web","limpieza","reportes","sedes","usuarios","whatsapp","configuracion"]),
  tienda:      new Set(["dashboard","productos","ventas","caja","pedidos-web","reportes","sedes","usuarios","whatsapp","configuracion"]),
  mecanica:    new Set(["dashboard","productos","ventas","caja","pedidos-web","mantenimiento","reportes","sedes","usuarios","whatsapp","configuracion"]),
  mixto:       new Set(["dashboard","habitaciones","check-in","check-out","reservas","huespedes","productos","ventas","caja","pedidos-web","limpieza","mantenimiento","reportes","sedes","usuarios","whatsapp","configuracion"]),
};

export function isModuleVisible(tipo: TipoNegocio, slug: string): boolean {
  if (!tipo) return true; // show all while loading
  return MODULE_MAP[tipo].has(slug);
}
