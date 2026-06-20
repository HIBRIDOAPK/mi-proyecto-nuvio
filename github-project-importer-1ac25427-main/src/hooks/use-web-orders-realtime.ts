import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

function beep() {
  try {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    const ctx = new AC();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.type = "sine"; o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4);
    o.start(); o.stop(ctx.currentTime + 0.45);
  } catch { /* ignore */ }
}

/** Subscribes once to web-origin INSERTs on reservas + ventas and toasts. */
export function useWebOrdersRealtime() {
  const navigate = useNavigate();
  const subscribed = useRef(false);

  useEffect(() => {
    if (subscribed.current) return;
    subscribed.current = true;

    const channel = supabase
      .channel("portal-web-orders")
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "reservas", filter: "origen=eq.web" },
        (payload) => {
          const r = payload.new as { cliente_nombre?: string };
          beep();
          toast.info(`Nueva pre-reserva web: ${r.cliente_nombre ?? "cliente"}`, {
            action: { label: "Ver", onClick: () => navigate({ to: "/pedidos-web" }) },
            duration: 8000,
          });
        })
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "ventas", filter: "origen=eq.web" },
        (payload) => {
          const v = payload.new as { cliente_nombre?: string; total?: number };
          beep();
          toast.info(`Nuevo pedido web: ${v.cliente_nombre ?? "cliente"} • S/ ${Number(v.total ?? 0).toFixed(2)}`, {
            action: { label: "Ver", onClick: () => navigate({ to: "/pedidos-web" }) },
            duration: 8000,
          });
        })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [navigate]);
}
