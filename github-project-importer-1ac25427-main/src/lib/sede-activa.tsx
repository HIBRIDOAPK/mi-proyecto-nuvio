// Estado global de la "Sede activa": persiste en localStorage la sede
// elegida por el usuario tras el login y la expone a todo el árbol
// autenticado. Recepcionistas quedan amarrados a sus sedes asignadas;
// admin / super_admin pueden saltar entre cualquier sede.

import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, hasRole } from "@/hooks/use-auth";

export interface SedeInfo {
  id: string;
  nombre: string;
  direccion?: string | null;
  tipo_negocio?: string | null;
  telefono?: string | null;
}

interface SedeActivaState {
  sedes: SedeInfo[];          // sedes visibles para el usuario
  sedeActivaId: string | null;
  sedeActiva: SedeInfo | null;
  loading: boolean;
  canSeeAll: boolean;         // admin / super_admin
  setSedeActiva: (id: string | null) => void;
  refresh: () => Promise<void>;
}

const LS_KEY = "sede_activa_id";

const Ctx = createContext<SedeActivaState | undefined>(undefined);

export function SedeActivaProvider({ children }: { children: ReactNode }) {
  const { user, roles, loading: authLoading } = useAuth();
  const canSeeAll = hasRole(roles, "admin", "super_admin");

  const [sedes, setSedes] = useState<SedeInfo[]>([]);
  const [sedeActivaId, setSedeActivaIdState] = useState<string | null>(() => {
    try { return localStorage.getItem(LS_KEY); } catch { return null; }
  });
  const [loading, setLoading] = useState(true);

  const loadSedes = useCallback(async () => {
    if (!user) { setSedes([]); setLoading(false); return; }
    setLoading(true);
    try {
      // Admin / super_admin: todas. Recepcionista/supervisor: solo las asignadas.
      let query = supabase.from("sedes")
        .select("id, nombre, direccion, tipo_negocio, telefono")
        .eq("activo", true)
        .order("nombre");

      if (!canSeeAll) {
        const { data: ur } = await supabase
          .from("user_roles").select("sede_id")
          .eq("user_id", user.id).not("sede_id", "is", null);
        const ids = Array.from(new Set((ur ?? []).map(r => r.sede_id).filter(Boolean) as string[]));
        if (ids.length === 0) { setSedes([]); setLoading(false); return; }
        query = query.in("id", ids);
      }
      const { data } = await query;
      const list = (data ?? []) as SedeInfo[];
      setSedes(list);

      // Si la sede persistida ya no es visible, limpiar.
      setSedeActivaIdState(prev => {
        if (prev && list.some(s => s.id === prev)) return prev;
        // Si solo hay una, autoseleccionar para evitar pantalla intermedia innecesaria.
        if (list.length === 1) {
          try { localStorage.setItem(LS_KEY, list[0].id); } catch {}
          return list[0].id;
        }
        try { localStorage.removeItem(LS_KEY); } catch {}
        return null;
      });
    } finally {
      setLoading(false);
    }
  }, [user, canSeeAll]);

  useEffect(() => {
    if (authLoading) return;
    loadSedes();
  }, [authLoading, loadSedes]);

  const setSedeActiva = useCallback((id: string | null) => {
    setSedeActivaIdState(id);
    try {
      if (id) localStorage.setItem(LS_KEY, id);
      else localStorage.removeItem(LS_KEY);
    } catch {}
  }, []);

  const sedeActiva = useMemo(
    () => sedes.find(s => s.id === sedeActivaId) ?? null,
    [sedes, sedeActivaId],
  );

  return (
    <Ctx.Provider value={{
      sedes, sedeActivaId, sedeActiva, loading,
      canSeeAll, setSedeActiva, refresh: loadSedes,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSedeActiva(): SedeActivaState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSedeActiva must be used within SedeActivaProvider");
  return v;
}

/**
 * Devuelve el sedeId con el que se DEBE filtrar la query actual.
 * Recepcionistas siempre obtienen la sede activa (nunca null/all).
 * Admin/super_admin pueden recibir null si han elegido "Todas".
 */
export function useFiltroSede(): string | null {
  const { sedeActivaId } = useSedeActiva();
  return sedeActivaId;
}
