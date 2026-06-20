// Hook de sincronización Realtime por sede. Suscribe los cambios de tablas
// críticas y devuelve un canal único. Cuando algún módulo (Admin) modifica
// precios, estados o turnos, los recepcionistas conectados ven el cambio
// sin recargar el navegador.
//
// Recibe el queryClient para invalidar queries específicas en vez de hacer
// window.location.reload() — esto preserva el estado local de cada pantalla.

import { useEffect } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface RealtimeSedeOptions {
  sedeId: string | null;
  queryClient: QueryClient;
  /** Queries a invalidar cuando llega un cambio. */
  invalidateKeys?: string[][];
}

const TABLAS = [
  "habitaciones",
  "tarifas",
  "planes",
  "estadias",
  "caja_turnos",
  "reservas",
  "ventas",
] as const;

export function useRealtimeSede({ sedeId, queryClient, invalidateKeys }: RealtimeSedeOptions) {
  useEffect(() => {
    if (!sedeId) return;
    const channelName = `sede-rt-${sedeId}`;
    const ch = supabase.channel(channelName);

    const handler = (payload: { table?: string }) => {
      // Invalidación dirigida cuando el caller la especifica…
      if (invalidateKeys?.length) {
        invalidateKeys.forEach((k) => queryClient.invalidateQueries({ queryKey: k }));
      } else if (payload.table) {
        // …o por tabla afectada (clave por convención == nombre de tabla).
        queryClient.invalidateQueries({ queryKey: [payload.table] });
      }
    };

    TABLAS.forEach((tabla) => {
      ch.on(
        "postgres_changes",
        // Algunos eventos (caja_turnos, ventas) llegan con/sin sede_id; el
        // filtro server-side reduce ruido cross-sede.
        { event: "*", schema: "public", table: tabla, filter: `sede_id=eq.${sedeId}` },
        handler,
      );
    });

    ch.subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [sedeId, queryClient, invalidateKeys]);
}
