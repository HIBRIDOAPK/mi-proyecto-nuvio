import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  BedDouble, Building2, CalendarCheck, Users, Receipt, TrendingUp,
  ArrowRight, ShieldCheck, Globe,
} from "lucide-react";
import { CountUp } from "@/components/count-up";
import { getLandingStats } from "@/lib/landing-stats.functions";

const landingStatsQuery = queryOptions({
  queryKey: ["landing-stats"],
  queryFn: () => getLandingStats(),
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nuvio-VelTaf — PMS Inteligente para Hoteles y Hospedajes" },
      { name: "description", content: "Control total de tu hotel desde un solo lugar. Automatiza habitaciones, reservas, check-in, check-out, caja, inventario y reportes en tiempo real." },
      { property: "og:title", content: "Nuvio-VelTaf — PMS Inteligente para Hoteles y Hospedajes" },
      { property: "og:description", content: "Control total de tu hotel desde un solo lugar. Automatiza habitaciones, reservas, check-in, check-out, caja, inventario y reportes en tiempo real." },
      { property: "og:url", content: "https://nuvio-veltaf.lovable.app/" },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "canonical", href: "https://nuvio-veltaf.lovable.app/" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              name: "Nuvio-VelTaf",
              url: "https://nuvio-veltaf.lovable.app/",
              description: "PMS Inteligente para Hoteles y Hospedajes.",
            },
            {
              "@type": "WebSite",
              name: "Nuvio-VelTaf",
              url: "https://nuvio-veltaf.lovable.app/",
            },
          ],
        }),
      },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(landingStatsQuery),
  errorComponent: ({ error }) => <div role="alert" className="p-8">{error.message}</div>,
  notFoundComponent: () => <div className="p-8">No encontrado</div>,
  component: Landing,
});


function Landing() {
  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-50 via-background to-slate-100 relative overflow-hidden">
      {/* Subtle ambient glows */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <header className="container mx-auto flex items-center justify-between px-6 py-5 relative z-10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-glow text-primary-foreground font-bold text-lg shadow-lg shadow-primary/20">
            N
          </div>
          <div className="leading-tight">
            <div className="font-bold text-foreground tracking-tight text-lg">Nuvio-VelTaf</div>
            <div className="text-[11px] text-muted-foreground font-medium tracking-wide uppercase">PMS Inteligente para Hoteles y Hospedajes</div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button asChild variant="ghost" className="rounded-full px-5">
            <Link to="/auth">Iniciar sesión</Link>
          </Button>
          <Button asChild className="rounded-full px-5 bg-gradient-to-r from-primary to-primary-glow shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-shadow">
            <Link to="/empezar">Empezar gratis</Link>
          </Button>
        </div>
      </header>

      {/* Hero */}
      <main className="container mx-auto px-6 py-16 relative z-10">
        <div className="mx-auto max-w-4xl text-center">
          {/* Badge */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/60 bg-white/60 backdrop-blur-md px-4 py-1.5 text-sm text-muted-foreground shadow-sm">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Sistema multi-sede en tiempo real
            <span className="mx-1 text-border">|</span>
            <Globe className="h-3.5 w-3.5 text-primary" />
            99.9% Uptime
          </div>

          {/* Main Title */}
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight text-foreground leading-[1.1]">
            Control total de tu{" "}
            <span className="bg-gradient-to-r from-primary via-primary-glow to-primary bg-clip-text text-transparent">
              hotel
            </span>
            <br className="hidden md:block" />
            <span className="bg-gradient-to-r from-primary-glow to-primary bg-clip-text text-transparent">
              desde un solo lugar
            </span>
          </h1>

          <p className="mt-6 text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Automatiza habitaciones, reservas, check-in, check-out, caja, inventario y reportes en tiempo real.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="rounded-full px-8 bg-gradient-to-r from-primary to-primary-glow shadow-xl shadow-primary/25 hover:shadow-primary/40 hover:scale-[1.02] transition-all">
              <Link to="/empezar">Empezar gratis <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-full px-8 border-border/60 hover:bg-white/50 backdrop-blur-sm">
              <Link to="/dashboard">Ir al panel</Link>
            </Button>
          </div>

          {/* Stats row */}
          <StatsRow />

        </div>

        {/* Feature Cards */}
        <div className="mx-auto mt-20 grid max-w-6xl gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              i: BedDouble,
              t: "Control de Habitaciones",
              d: "Gestión visual en tiempo real con estados codificados por color: libre, ocupada, reservada, limpieza y mantenimiento.",
              gradient: "from-emerald-500/10 to-teal-500/10",
              iconBg: "bg-emerald-500/10 text-emerald-600",
            },
            {
              i: CalendarCheck,
              t: "Reservas y Check-in/out",
              d: "Agenda integrada con reservas online, check-in digital y check-out express con facturación automática.",
              gradient: "from-amber-500/10 to-orange-500/10",
              iconBg: "bg-amber-500/10 text-amber-600",
            },
            {
              i: Building2,
              t: "Multi-sede en Tiempo Real",
              d: "Centraliza la operación de todas tus ubicaciones bajo un solo panel con sincronización instantánea.",
              gradient: "from-blue-500/10 to-indigo-500/10",
              iconBg: "bg-blue-500/10 text-blue-600",
            },
            {
              i: Users,
              t: "Huéspedes y CRM",
              d: "Ficha completa de huéspedes, historial de estancias, preferencias y comunicación integrada.",
              gradient: "from-slate-500/10 to-gray-500/10",
              iconBg: "bg-slate-500/10 text-slate-600",
            },
            {
              i: Receipt,
              t: "Caja y Facturación",
              d: "Control de caja, gastos, aperturas, cierres diarios y reportes financieros detallados.",
              gradient: "from-violet-500/10 to-purple-500/10",
              iconBg: "bg-violet-500/10 text-violet-600",
            },
            {
              i: TrendingUp,
              t: "Reportes y Analítica Avanzada",
              d: "Dashboard ejecutivo con métricas de ocupación, ventas, caja y desempeño por sede en tiempo real.",
              gradient: "from-rose-500/10 to-pink-500/10",
              iconBg: "bg-rose-500/10 text-rose-600",
            },
          ].map((f) => (
            <div
              key={f.t}
              className="group relative rounded-2xl border border-border/50 bg-white/40 backdrop-blur-xl p-6 shadow-sm hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1 overflow-hidden"
            >
              <div className={`absolute inset-0 bg-gradient-to-br ${f.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />
              <div className="relative z-10">
                <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${f.iconBg} transition-transform group-hover:scale-110 duration-300`}>
                  <f.i className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-foreground text-base">{f.t}</h2>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.d}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom CTA */}
        <div className="mx-auto mt-20 max-w-3xl text-center">
          <div className="rounded-3xl border border-border/50 bg-white/50 backdrop-blur-xl p-8 md:p-12 shadow-lg">
            <h2 className="text-2xl md:text-3xl font-bold text-foreground">
              Transforma la gestión de tu hotel hoy
            </h2>
            <p className="mt-3 text-muted-foreground">
              Únete a cientos de hoteleros que ya automatizaron su operación con Nuvio-VelTaf.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button asChild size="lg" className="rounded-full px-8 bg-gradient-to-r from-primary to-primary-glow shadow-lg shadow-primary/25">
                <Link to="/empezar">Crear cuenta gratis</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="rounded-full px-8">
                <Link to="/auth">Iniciar sesión</Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-16 text-center text-sm text-muted-foreground pb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary font-bold text-xs">N</div>
            <span className="font-semibold text-foreground">Nuvio-VelTaf</span>
          </div>
          <p>© {new Date().getFullYear()} Nuvio-VelTaf. Todos los derechos reservados.</p>
        </footer>
      </main>
    </div>
  );
}

function StatsRow() {
  const { data } = useSuspenseQuery(landingStatsQuery);
  const negocios = 500 + (data?.sedes ?? 0);
  const transacciones = 2_000_000 + (data?.transacciones ?? 0);
  const items = [
    { value: negocios, label: "Negocios activos", suffix: "+" },
    { value: transacciones, label: "Transacciones en vivo", suffix: "+" },
  ];
  return (
    <div className="mt-12 flex flex-wrap justify-center gap-8 md:gap-12 text-center">
      {items.map((s) => (
        <div key={s.label} className="space-y-1">
          <CountUp
            end={s.value}
            suffix={s.suffix}
            className="text-2xl md:text-3xl font-bold text-foreground tabular-nums"
          />
          <div className="text-xs text-muted-foreground uppercase tracking-wider">{s.label}</div>
        </div>
      ))}
      <div className="space-y-1">
        <div className="text-2xl md:text-3xl font-bold text-foreground">24/7</div>
        <div className="text-xs text-muted-foreground uppercase tracking-wider">Soporte técnico</div>
      </div>
      <div className="space-y-1">
        <div className="text-2xl md:text-3xl font-bold text-foreground">&lt;1s</div>
        <div className="text-xs text-muted-foreground uppercase tracking-wider">Respuesta en vivo</div>
      </div>
    </div>
  );
}

