import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MailCheck, Loader2 } from "lucide-react";

export const Route = createFileRoute("/verificar-correo")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Verifica tu correo — Nuvio-VelTaf" },
      { name: "description", content: "Te enviamos un enlace de verificación. Revisa tu correo para activar tu cuenta Nuvio-VelTaf." },
    ],
  }),
  component: VerificarCorreoPage,
});

function VerificarCorreoPage() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  const verificar = async () => {
    setChecking(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (data.user?.email_confirmed_at) {
        toast.success("¡Cuenta verificada!");
        navigate({ to: "/dashboard" });
      } else {
        toast.info("Aún no detectamos la verificación. Revisa tu correo y vuelve a intentar.");
        navigate({ to: "/auth" });
      }
    } finally { setChecking(false); }
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-card rounded-3xl shadow-2xl border border-border/40 p-8 sm:p-10 text-center">
        <div className="mx-auto h-16 w-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-5">
          <MailCheck className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-bold">¡Casi listo!</h1>
        <p className="text-muted-foreground mt-2">
          Hemos enviado un enlace de verificación a tu correo. Por favor, revísalo
          para activar tu cuenta e ingresar.
        </p>
        <Button onClick={verificar} disabled={checking} className="w-full h-11 text-base font-semibold mt-6">
          {checking ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Comprobando…</> : "Ya verifiqué mi correo, ingresar"}
        </Button>
        <p className="text-sm text-muted-foreground mt-4">
          ¿No recibiste el correo? Revisa tu carpeta de spam o{" "}
          <Link to="/auth" className="text-primary font-semibold hover:underline">vuelve al inicio</Link>.
        </p>
      </div>
    </div>
  );
}
