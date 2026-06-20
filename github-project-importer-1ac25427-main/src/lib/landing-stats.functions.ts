import { createServerFn } from "@tanstack/react-start";

export const getLandingStats = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("get_landing_stats");
  if (error || !data) {
    return { sedes: 0, transacciones: 0 };
  }
  const row = data as { sedes: number; transacciones: number };
  return {
    sedes: Number(row.sedes ?? 0),
    transacciones: Number(row.transacciones ?? 0),
  };
});
