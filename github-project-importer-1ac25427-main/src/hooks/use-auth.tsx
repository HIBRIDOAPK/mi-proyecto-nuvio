import { useEffect, useState, useCallback, createContext, useContext, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

export type AppRole = "super_admin" | "admin" | "supervisor" | "recepcionista";

interface AuthState {
  session: Session | null;
  user: User | null;
  roles: AppRole[];
  loading: boolean;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<void>;
}

const AuthCtx = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const loadRoles = useCallback(async (userId: string) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", userId);
    setRoles((data ?? []).map((r) => r.role as AppRole));
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s?.user) {
        setTimeout(() => loadRoles(s.user.id), 0);
      } else {
        setRoles([]);
      }
    });

    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session?.user) await loadRoles(data.session.user.id);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, [loadRoles]);

  const signOut = async () => {
    // Tenant hygiene: cancelar fetches en vuelo, vaciar el cache de React Query
    // y limpiar storage para que el siguiente usuario en este equipo NO arrastre
    // datos del negocio anterior (habitaciones, ventas, formularios, etc.).
    try { await queryClient.cancelQueries(); } catch {}
    try { queryClient.clear(); } catch {}
    await supabase.auth.signOut();
    try {
      sessionStorage.clear();
      // Limpiar claves no-Supabase del localStorage; conservar la sesión de Supabase
      // es innecesario porque acabamos de cerrarla.
      Object.keys(localStorage).forEach((k) => {
        if (!k.startsWith("sb-")) localStorage.removeItem(k);
      });
    } catch {}
    navigate({ to: "/auth", replace: true });
  };

  const refreshRoles = async () => {
    if (session?.user) await loadRoles(session.user.id);
  };

  return (
    <AuthCtx.Provider value={{ session, user: session?.user ?? null, roles, loading, signOut, refreshRoles }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function hasRole(roles: AppRole[], ...allowed: AppRole[]) {
  return roles.some((r) => allowed.includes(r));
}
