import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, BedDouble, LogIn, LogOut, CalendarCheck, Users, ShoppingBag,
  Receipt, Wallet, Sparkles, Wrench, BarChart3, Settings, UserCog, Building2,
  MessageCircle, ShoppingCart, Coffee, DoorOpen, DoorClosed, ShieldCheck,
  FileSearch, Printer, Bug, Lightbulb, HelpCircle, Database, Package,
} from "lucide-react";

import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarHeader, SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth, hasRole } from "@/hooks/use-auth";
import { useMenuPermissions } from "@/hooks/use-menu-permissions";
import { Button } from "@/components/ui/button";

// `slug` se usa para ocultar el item desde Roles → "Visibilidad del menú".
const operacion = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard, slug: "dashboard" },
  { title: "Habitaciones", url: "/habitaciones", icon: BedDouble, slug: "habitaciones" },
  { title: "Reservas", url: "/reservas", icon: CalendarCheck, slug: "reservas" },
  { title: "Check-in", url: "/check-in", icon: LogIn, slug: "check-in" },
  { title: "Check-out", url: "/check-out", icon: LogOut, slug: "check-out" },
  { title: "Huéspedes", url: "/huespedes", icon: Users, slug: "huespedes" },
];

const ventas = [
  { title: "Productos", url: "/productos", icon: ShoppingBag, slug: "productos" },
  { title: "POS Mostrador", url: "/pos", icon: ShoppingCart, slug: "pos" },
  { title: "Consumos Habitación", url: "/consumos", icon: Coffee, slug: "consumos" },
  { title: "Ventas", url: "/ventas", icon: Receipt, slug: "ventas" },
];

const caja = [
  { title: "Apertura", url: "/caja-apertura", icon: DoorOpen, slug: "caja-apertura" },
  { title: "Gastos", url: "/caja-gastos", icon: Receipt, slug: "caja-gastos" },
  { title: "Cierre", url: "/caja-cierre", icon: DoorClosed, slug: "caja-cierre" },
  { title: "Historial", url: "/caja", icon: Wallet, slug: "caja" },
];

const servicios = [
  { title: "Limpieza", url: "/limpieza", icon: Sparkles, slug: "limpieza" },
  { title: "Mantenimiento", url: "/mantenimiento", icon: Wrench, slug: "mantenimiento" },
];

const inventarioItems = [
  { title: "Almacén / Insumos", url: "/almacen", icon: Package, slug: "almacen" },
];

const herramientas = [
  { title: "Impresoras", url: "/impresoras", icon: Printer, slug: "impresoras" },
];

const adminItems = [
  { title: "Usuarios", url: "/usuarios", icon: UserCog, slug: "usuarios" },
  { title: "Roles", url: "/roles", icon: ShieldCheck, slug: "roles" },
  { title: "Auditoría", url: "/auditoria", icon: FileSearch, slug: "auditoria" },
  { title: "Reportes", url: "/reportes", icon: BarChart3, slug: "reportes" },
  { title: "Empresa", url: "/empresa", icon: Building2, slug: "empresa" },
  { title: "Sedes", url: "/sedes", icon: Building2, slug: "sedes" },
  { title: "WhatsApp", url: "/whatsapp", icon: MessageCircle, slug: "whatsapp" },
  { title: "Respaldos", url: "/configuracion-respaldos", icon: Database, slug: "configuracion-respaldos" },
  { title: "Configuración", url: "/configuracion", icon: Settings, slug: "configuracion" },
];

const ayuda = [
  { title: "Reportar problema", url: "/ayuda-reportar", icon: Bug, slug: "ayuda-reportar" },
  { title: "Enviar sugerencia", url: "/ayuda-sugerencia", icon: Lightbulb, slug: "ayuda-sugerencia" },
  { title: "Solicitar función", url: "/ayuda-funcion", icon: HelpCircle, slug: "ayuda-funcion" },
];

// Catálogo plano usado por la pantalla de Roles para los checkboxes.
export const SIDEBAR_MENU_CATALOG: { slug: string; title: string; grupo: string }[] = [
  ...operacion.map(i => ({ slug: i.slug, title: i.title, grupo: "Operación" })),
  ...ventas.map(i => ({ slug: i.slug, title: i.title, grupo: "Ventas" })),
  ...caja.map(i => ({ slug: i.slug, title: i.title, grupo: "Caja" })),
  ...servicios.map(i => ({ slug: i.slug, title: i.title, grupo: "Servicios" })),
  ...inventarioItems.map(i => ({ slug: i.slug, title: i.title, grupo: "Inventario" })),
  ...herramientas.map(i => ({ slug: i.slug, title: i.title, grupo: "Herramientas" })),
  ...adminItems.map(i => ({ slug: i.slug, title: i.title, grupo: "Administración" })),
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { user, roles, signOut } = useAuth();
  const { hidden } = useMenuPermissions();
  const isAdmin = hasRole(roles, "admin", "super_admin");
  const isRecepcionista = hasRole(roles, "recepcionista");
  const isSupervisor = hasRole(roles, "supervisor");
  const puedeVerHerramientas = isAdmin || isRecepcionista || isSupervisor;

  const isActive = (url: string) => pathname === url || pathname.startsWith(url + "/");

  type Item = { title: string; url: string; icon: any; slug?: string };
  const filtrar = (items: Item[]) =>
    items.filter(i => !i.slug || !hidden.has(i.slug));

  const renderGroup = (label: string, items: Item[]) => {
    const visibles = filtrar(items);
    if (!visibles.length) return null;
    return (
      <SidebarGroup>
        {!collapsed && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
        <SidebarGroupContent>
          <SidebarMenu>
            {visibles.map((item) => (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                  <Link to={item.url} className="flex items-center gap-3">
                    <item.icon className="h-5 w-5 shrink-0" />
                    {!collapsed && <span>{item.title}</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground font-bold">
            N
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight">
              <span className="font-semibold text-sidebar-foreground">Nuvio-VelTaf PMS</span>
              <span className="text-xs text-sidebar-foreground/60">Hoteles & Hospedajes</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        {renderGroup("Operación", operacion)}
        {renderGroup("Ventas", ventas)}
        {renderGroup("Caja", caja)}
        {renderGroup("Servicios", servicios)}
        {(isAdmin || isRecepcionista || isSupervisor) && renderGroup("Inventario", inventarioItems)}
        {puedeVerHerramientas && renderGroup("Herramientas", herramientas)}
        {isAdmin && renderGroup("Administración", adminItems)}
        {renderGroup("Ayuda", ayuda)}
      </SidebarContent>


      <SidebarFooter>
        <div className="px-2 pb-2">
          {!collapsed && user && (
            <div className="mb-2 text-xs text-sidebar-foreground/70 truncate">{user.email}</div>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={signOut}
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent"
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && <span className="ml-2">Cerrar sesión</span>}
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
