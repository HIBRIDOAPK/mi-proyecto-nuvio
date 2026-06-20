import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, Monitor, Lock, Sparkles } from "lucide-react";

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { mode?: "signup" } =>
    s.mode === "signup" ? { mode: "signup" } : {},
  head: () => ({
    meta: [
      { title: "Acceso — Nuvio-VelTaf" },
      { name: "description", content: "Inicia sesión o crea tu cuenta en Nuvio-VelTaf para administrar tu negocio desde cualquier dispositivo." },
      { property: "og:title", content: "Acceso a tu cuenta — Nuvio-VelTaf" },
      { property: "og:description", content: "Entra a tu panel Nuvio-VelTaf y gestiona ventas, reservas e inventario en tiempo real." },
      { property: "og:url", content: "https://nuvio-veltaf.lovable.app/auth" },
    ],
    links: [{ rel: "canonical", href: "https://nuvio-veltaf.lovable.app/auth" }],
  }),
  component: AuthPage,
});

function mapAuthError(message: string): string {
  const m = (message || "").toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid_credentials") || m.includes("invalid credentials"))
    return "Correo o contraseña incorrecta";
  if (m.includes("email not confirmed")) return "Correo o contraseña incorrecta";
  if (m.includes("user already registered") || m.includes("already registered"))
    return "Este correo ya está registrado. Inicia sesión.";
  if (m.includes("password")) return "La contraseña no cumple los requisitos (mínimo 8 caracteres).";
  if (m.includes("rate limit")) return "Demasiados intentos. Espera unos segundos.";
  return "Correo o contraseña incorrecta";
}

async function postLoginRedirect(navigate: ReturnType<typeof useNavigate>, _userId: string) {
  // Tras login: pasar siempre por el selector de sede. Si el usuario tiene una
  // sola sede asignada el provider la auto-selecciona y la pantalla reenvía
  // automáticamente al dashboard, así que es transparente.
  navigate({ to: "/seleccionar-sede" });
}

function mapErrorForSignup(message: string): string {
  return mapAuthError(message);
}

function AuthPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"login" | "signup">(search.mode === "signup" ? "signup" : "login");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // shared
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // signup
  const [nombre, setNombre] = useState("");
  const [nombreEmpresa, setNombreEmpresa] = useState("");
  const [password2, setPassword2] = useState("");
  // login
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) postLoginRedirect(navigate, data.session.user.id);
    });
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) { toast.error(mapAuthError(error.message)); return; }
      toast.success("Sesión iniciada");
      if (data.user) await postLoginRedirect(navigate, data.user.id);
    } finally { setLoading(false); }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    console.log("[signup] submit fired");
    if (loading) return;
    if (password.length < 8) { toast.error("La contraseña debe tener mínimo 8 caracteres"); return; }
    if (password !== password2) { toast.error("Las contraseñas no coinciden"); return; }
    if (nombre.trim().length < 2) { toast.error("Ingresa tu nombre completo"); return; }
    if (nombreEmpresa.trim().length < 2) { toast.error("Ingresa el nombre de tu negocio"); return; }
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
          data: {
            nombre: nombre.trim(),
            nombre_empresa: nombreEmpresa.trim(),
            tipo_negocio: "hoteleria",
          },
        },
      });

      if (error) {
        toast.error(error.message || "No se pudo crear la cuenta. Intenta nuevamente.");
        return;
      }

      try { sessionStorage.removeItem("signup_tipo_negocio"); } catch {}

      // Auto-confirmación activa: signUp devuelve sesión inmediata.
      if (data?.session) {
        toast.success("¡Bienvenido a Nuvio-VelTaf!");
        navigate({ to: "/seleccionar-sede" });
        return;
      }

      // Fallback: si por algún motivo no hubo sesión, iniciar manualmente.
      const { data: signIn, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) {
        toast.error(signInErr.message || "Cuenta creada, pero no se pudo iniciar sesión.");
        return;
      }
      if (signIn?.user) {
        toast.success("¡Bienvenido a Nuvio-VelTaf!");
        navigate({ to: "/seleccionar-sede" });
      }
    } catch (err: any) {
      console.error("[signup] exception:", err);
      toast.error(err?.message ?? "Error inesperado al crear la cuenta.");
      navigate({ to: "/verificar-correo" });
    } finally {
      setLoading(false);
    }
  };

  const isSignup = mode === "signup";

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-slate-50 via-white to-blue-50/40 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl grid md:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl border border-border/40 bg-card">
        {/* Left panel */}
        <div className="relative hidden md:flex flex-col justify-between p-10 bg-gradient-to-br from-primary via-primary to-blue-700 text-primary-foreground overflow-hidden">
          <div className="absolute -top-20 -right-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2 text-white/90 font-semibold tracking-wide">
              <Sparkles className="h-5 w-5" /> Nuvio-VelTaf
            </div>
          </div>
          <div className="relative space-y-6">
            <h2 className="text-4xl font-bold leading-tight">
              {isSignup ? "Crea tu cuenta" : "Bienvenido de regreso"}
            </h2>
            <p className="text-white/80 text-lg leading-relaxed">
              {isSignup
                ? "Únete y administra tu negocio de manera fácil, elegante y desde cualquier dispositivo."
                : "Inicia sesión para continuar administrando tu negocio."}
            </p>
            <div className="mt-10 flex items-center justify-center">
              {isSignup ? (
                <div className="grid grid-cols-3 gap-3 w-full max-w-xs">
                  {[...Array(9)].map((_, i) => (
                    <div key={i} className="aspect-square rounded-xl bg-white/10 border border-white/20 backdrop-blur-sm" />
                  ))}
                </div>
              ) : (
                <div className="relative w-56 h-44">
                  <div className="absolute inset-0 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm flex items-center justify-center">
                    <Monitor className="h-20 w-20 text-white/90" strokeWidth={1.25} />
                  </div>
                  <div className="absolute -bottom-3 -right-3 h-14 w-14 rounded-full bg-white text-primary flex items-center justify-center shadow-xl">
                    <Lock className="h-7 w-7" />
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="relative text-xs text-white/60">ERP Multinegocio Inteligente</p>
        </div>

        {/* Right panel */}
        <div className="p-7 sm:p-10 flex flex-col justify-center">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {isSignup ? "Registrarse" : "Iniciar sesión"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isSignup ? "Completa tus datos para empezar." : "Ingresa tus credenciales."}
          </p>

          {isSignup ? (
            <form onSubmit={handleSignup} className="space-y-4 pt-6" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="su-empresa">Nombre del hotel</Label>
                <Input id="su-empresa" autoComplete="organization" className="h-11"
                  placeholder="Ej. Hotel Plaza Inn"
                  value={nombreEmpresa} onChange={(e) => setNombreEmpresa(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-nombre">Nombre del propietario</Label>
                <Input id="su-nombre" autoComplete="name" className="h-11"
                  value={nombre} onChange={(e) => setNombre(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-email">Correo electrónico</Label>
                <Input id="su-email" type="email" inputMode="email" autoComplete="email"
                  autoCapitalize="none" spellCheck={false} className="h-11"
                  value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-pass">Contraseña</Label>
                <div className="relative">
                  <Input id="su-pass" type={showPass ? "text" : "password"} autoComplete="new-password"
                    minLength={8} className="h-11 pr-11"
                    value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center text-muted-foreground hover:text-foreground">
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="su-pass2">Confirmar contraseña</Label>
                <Input id="su-pass2" type={showPass ? "text" : "password"} autoComplete="new-password"
                  minLength={8} className="h-11"
                  value={password2} onChange={(e) => setPassword2(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full h-11 text-base font-semibold mt-2" disabled={loading}>
                {loading ? <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Creando…</> : "Crear cuenta"}
              </Button>
              <p className="text-sm text-center text-muted-foreground pt-2">
                ¿Ya tienes cuenta?{" "}
                <button type="button" className="text-primary font-semibold hover:underline"
                  onClick={() => setMode("login")}>Inicia sesión</button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4 pt-6" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="li-email">Correo electrónico</Label>
                <Input id="li-email" type="email" inputMode="email" autoComplete="email"
                  autoCapitalize="none" spellCheck={false} className="h-11"
                  value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="li-pass">Contraseña</Label>
                <div className="relative">
                  <Input id="li-pass" type={showPass ? "text" : "password"} autoComplete="current-password"
                    className="h-11 pr-11"
                    value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <button type="button" onClick={() => setShowPass((s) => !s)}
                    aria-label={showPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center text-muted-foreground hover:text-foreground">
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2 cursor-pointer">
                  <Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} />
                  <span className="text-muted-foreground">Recordarme</span>
                </label>
                <button type="button" className="text-primary hover:underline"
                  onClick={() => toast.info("Próximamente: recuperación de contraseña")}>
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <Button type="submit" className="w-full h-11 text-base font-semibold mt-2" disabled={loading}>
                {loading ? <><Loader2 className="h-5 w-5 mr-2 animate-spin" /> Ingresando…</> : "Iniciar sesión"}
              </Button>
              <p className="text-sm text-center text-muted-foreground pt-2">
                ¿No tienes cuenta?{" "}
                <button type="button" className="text-primary font-semibold hover:underline"
                  onClick={() => navigate({ to: "/empezar" })}>Regístrate</button>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
