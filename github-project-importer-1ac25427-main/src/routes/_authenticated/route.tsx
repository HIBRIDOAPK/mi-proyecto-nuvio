import { createFileRoute, Outlet, redirect, Link, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AuthProvider } from "@/hooks/use-auth";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Toaster } from "@/components/ui/sonner";
import { useWebOrdersRealtime } from "@/hooks/use-web-orders-realtime";
import { SedeActivaProvider, useSedeActiva } from "@/lib/sede-activa";
import { Button } from "@/components/ui/button";
import { Building2 } from "lucide-react";


export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: prof } = await supabase
      .from("profiles")
      .select("onboarding_completo")
      .eq("id", data.user.id)
      .maybeSingle();
    if (prof && prof.onboarding_completo === false) {
      throw redirect({ to: "/onboarding" });
    }
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const segments = pathname.split("/").filter(Boolean);
  const current = segments[segments.length - 1] ?? "dashboard";
  const title = current.charAt(0).toUpperCase() + current.slice(1).replace(/-/g, " ");
  useWebOrdersRealtime();


  return (
    <AuthProvider>
      <SedeActivaProvider>
        <SidebarProvider>
          <div className="min-h-screen flex w-full bg-background">
            <AppSidebar />
            <div className="flex-1 flex flex-col min-w-0">
              <header className="sticky top-0 z-30 h-14 flex items-center gap-3 border-b bg-card/80 backdrop-blur px-4 no-print">
                <SidebarTrigger />
                <div className="flex items-center gap-2 text-sm text-muted-foreground min-w-0">
                  <Link to="/dashboard" className="hover:text-foreground">Nuvio-VelTaf</Link>
                  <span>/</span>
                  <span className="text-foreground font-medium truncate">{title}</span>
                </div>
                <div className="ml-auto"><SedeBadge /></div>
              </header>
              <main className="flex-1 overflow-auto">
                <div key={pathname} className="animate-in fade-in duration-75 min-h-full">
                  <Outlet />
                </div>
              </main>
            </div>
            <Toaster />
          </div>
        </SidebarProvider>
      </SedeActivaProvider>
    </AuthProvider>
  );
}

function SedeBadge() {
  const { sedeActiva, sedes } = useSedeActiva();
  if (!sedeActiva) return null;
  const puedeCambiar = sedes.length > 1;
  return (
    <Button asChild={puedeCambiar} variant="outline" size="sm" className="h-8 gap-2" disabled={!puedeCambiar}>
      {puedeCambiar ? (
        <Link to="/seleccionar-sede">
          <Building2 className="h-4 w-4" />
          <span className="hidden sm:inline">Sede:</span>
          <span className="font-medium max-w-[12rem] truncate">{sedeActiva.nombre}</span>
        </Link>
      ) : (
        <span className="flex items-center gap-2">
          <Building2 className="h-4 w-4" />
          <span className="hidden sm:inline">Sede:</span>
          <span className="font-medium max-w-[12rem] truncate">{sedeActiva.nombre}</span>
        </span>
      )}
    </Button>
  );
}
