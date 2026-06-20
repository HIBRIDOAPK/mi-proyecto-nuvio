// Carga los slugs de módulos del Sidebar ocultos para los roles del
// usuario actual. Convención: la presencia de una fila en
// `role_permisos` con `modulo = 'menu_oculto'` y `accion = <slug>`
// para el `role` indica que ese rol NO debe ver el módulo.
// Default (sin filas): todos los módulos visibles → 100% retrocompatible.

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";

export function useMenuPermissions(): { hidden: Set<string>; loading: boolean } {
  const { roles, user } = useAuth();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!user || roles.length === 0) {
        if (active) { setHidden(new Set()); setLoading(false); }
        return;
      }
      // super_admin nunca tiene restricciones
      if (roles.includes("super_admin")) {
        if (active) { setHidden(new Set()); setLoading(false); }
        return;
      }
      const { data } = await (supabase as any)
        .from("role_permisos")
        .select("role,accion")
        .eq("modulo", "menu_oculto")
        .in("role", roles as AppRole[]);

      // Un módulo solo se oculta si TODOS los roles del usuario lo tienen oculto.
      // Si cualquiera de sus roles lo permite, sigue visible.
      const counts: Record<string, number> = {};
      for (const row of (data ?? []) as { role: AppRole; accion: string }[]) {
        counts[row.accion] = (counts[row.accion] ?? 0) + 1;
      }
      const set = new Set<string>();
      for (const [slug, n] of Object.entries(counts)) {
        if (n >= roles.length) set.add(slug);
      }
      if (active) { setHidden(set); setLoading(false); }
    })();
    return () => { active = false; };
  }, [user, roles.join(",")]);

  return { hidden, loading };
}
