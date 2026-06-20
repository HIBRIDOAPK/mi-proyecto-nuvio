// Hook + helpers para el módulo Empresa (datos fiscales/branding del tenant).
// Lee la fila única (o la primera) de public.empresa. Si no existe, retorna null.
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Empresa {
  id: string;
  razon_social: string;
  nombre_comercial: string | null;
  ruc: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  sitio_web: string | null;
  logo_url: string | null;
  moneda: string;
  zona_horaria: string;
}

let cache: Empresa | null | undefined;

export async function fetchEmpresa(): Promise<Empresa | null> {
  if (cache !== undefined) return cache;
  const { data } = await supabase
    .from("empresa" as never)
    .select("*")
    .limit(1)
    .maybeSingle();
  cache = (data as Empresa | null) ?? null;
  return cache;
}

export function invalidateEmpresaCache() {
  cache = undefined;
}

export function useEmpresa() {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    invalidateEmpresaCache();
    setLoading(true);
    const e = await fetchEmpresa();
    setEmpresa(e);
    setLoading(false);
  }, []);
  useEffect(() => {
    let alive = true;
    fetchEmpresa().then((e) => {
      if (alive) { setEmpresa(e); setLoading(false); }
    });
    return () => { alive = false; };
  }, []);
  return { empresa, loading, refresh };
}
