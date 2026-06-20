import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  BedDouble, Wrench, UtensilsCrossed, Home, Store, Hotel, Loader2, Check,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Personaliza tu cuenta — Nuvio-VelTaf" },
      { name: "description", content: "Elige el tipo de negocio (hotel, restaurante, taller o tienda) y configura tu espacio Nuvio-VelTaf en segundos." },
      { property: "og:title", content: "Configura tu negocio — Nuvio-VelTaf" },
      { property: "og:description", content: "Personaliza los módulos del sistema según tu tipo de negocio y empieza a operar al instante." },
      { property: "og:url", content: "https://nuvio-veltaf.lovable.app/onboarding" },
    ],
    links: [{ rel: "canonical", href: "https://nuvio-veltaf.lovable.app/onboarding" }],
  }),
  component: OnboardingPage,
});

type Tipo = "hoteleria" | "mecanica" | "restaurante" | "hospedaje" | "tienda" | "mixto";

const OPCIONES: { v: Tipo; label: string; icon: any; color: string }[] = [
  { v: "hoteleria",   label: "Hotelería",   icon: Hotel,            color: "text-blue-500" },
  { v: "mecanica",    label: "Mecánica",    icon: Wrench,           color: "text-orange-500" },
  { v: "restaurante", label: "Restaurante", icon: UtensilsCrossed,  color: "text-rose-500" },
  { v: "hospedaje",   label: "Hospedaje",   icon: BedDouble,        color: "text-emerald-500" },
  { v: "tienda",      label: "Tienda",      icon: Store,            color: "text-violet-500" },
  { v: "mixto",       label: "Mixto",       icon: Home,             color: "text-cyan-500" },
];

function OnboardingPage() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null>(null);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [tipo, setTipo] = useState<Tipo | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) { navigate({ to: "/auth" }); return; }
      setUserId(data.user.id);
      const { data: p } = await supabase.from("profiles")
        .select("nombre, onboarding_completo").eq("id", data.user.id).maybeSingle();
      if (p?.onboarding_completo) { navigate({ to: "/dashboard" }); return; }
      setNombreUsuario(p?.nombre ?? "");
    });
  }, [navigate]);

  const continuar = async () => {
    if (!tipo || !userId) return;
    setSaving(true);
    try {
      // 1) Save profile tipo + flag
      const { error: pe } = await supabase.from("profiles")
        .update({ tipo_negocio: tipo, onboarding_completo: true })
        .eq("id", userId);
      if (pe) throw pe;

      // 2) Create default sede if user has none
      const { data: existing } = await supabase.from("sedes").select("id").limit(1);
      let sedeId = existing?.[0]?.id as string | undefined;
      if (!sedeId) {
        const nombreSede = nombreUsuario ? `Sede de ${nombreUsuario}` : "Mi Sede";
        const { data: s, error: se } = await supabase.from("sedes")
          .insert({ nombre: nombreSede, tipo_negocio: tipo })
          .select("id").single();
        if (se) throw se;
        sedeId = s.id;
      } else {
        await supabase.from("sedes").update({ tipo_negocio: tipo }).eq("id", sedeId);
      }

      // 3) Link profile to sede
      await supabase.from("profiles").update({ sede_id: sedeId }).eq("id", userId);

      toast.success("¡Listo! Tu espacio está configurado.");
      navigate({ to: "/dashboard" });
    } catch (e: any) {
      toast.error(e.message ?? "No se pudo guardar");
    } finally { setSaving(false); }
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-3xl bg-card rounded-3xl shadow-2xl border border-border/40 p-7 sm:p-10">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Paso 1 de 2</span>
          <div className="flex gap-1.5">
            <span className="h-1.5 w-10 rounded-full bg-primary" />
            <span className="h-1.5 w-10 rounded-full bg-muted" />
          </div>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold mt-3">¿Qué tipo de negocio tienes?</h1>
        <p className="text-muted-foreground mt-1.5">
          Personalizaremos los módulos del sistema según tu elección.
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 mt-8">
          {OPCIONES.map((o) => {
            const active = tipo === o.v;
            return (
              <button
                type="button"
                key={o.v}
                onClick={() => setTipo(o.v)}
                className={cn(
                  "relative aspect-[5/4] rounded-2xl border-2 p-4 flex flex-col items-center justify-center gap-3 transition-all bg-card hover:bg-accent/40 hover:-translate-y-0.5",
                  active
                    ? "border-primary shadow-lg shadow-primary/15 ring-4 ring-primary/10"
                    : "border-border"
                )}
              >
                {active && (
                  <span className="absolute top-2 right-2 h-6 w-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
                <o.icon className={cn("h-9 w-9", o.color)} strokeWidth={1.75} />
                <span className="font-semibold text-sm sm:text-base">{o.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-10 flex justify-end">
          <Button
            onClick={continuar}
            disabled={!tipo || saving}
            className="h-11 px-8 text-base font-semibold"
          >
            {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Guardando…</> : "Continuar"}
          </Button>
        </div>
      </div>
    </div>
  );
}
