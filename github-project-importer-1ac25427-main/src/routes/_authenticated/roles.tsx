import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Save, Lock, Menu as MenuIcon } from "lucide-react";
import { SIDEBAR_MENU_CATALOG } from "@/components/app-sidebar";

export const Route = createFileRoute("/_authenticated/roles")({
  head: () => ({ meta: [{ title: "Roles y Permisos — Nuvio-VelTaf" }] }),
  component: RolesPage,
});

const ROLES: { v: AppRole; label: string; desc: string }[] = [
  { v: "super_admin", label: "Super Admin", desc: "Acceso total al sistema (no editable)" },
  { v: "admin", label: "Administrador", desc: "Gestión de la sede y sus operaciones" },
  { v: "supervisor", label: "Supervisor", desc: "Supervisa caja, ventas y reportes" },
  { v: "recepcionista", label: "Recepcionista", desc: "Operación diaria, sin anulaciones" },
];

const MODULOS: { modulo: string; label: string; acciones: { v: string; label: string }[] }[] = [
  { modulo: "ventas", label: "Ventas", acciones: [
    { v: "ver", label: "Ver" }, { v: "anular", label: "Anular" }, { v: "exportar", label: "Exportar" },
  ]},
  { modulo: "caja", label: "Caja", acciones: [
    { v: "ver", label: "Ver" }, { v: "crear", label: "Crear movimientos" }, { v: "anular", label: "Anular" },
  ]},
  { modulo: "sedes", label: "Sedes", acciones: [
    { v: "ver", label: "Ver" }, { v: "editar", label: "Editar" }, { v: "eliminar", label: "Eliminar" },
  ]},
  { modulo: "reportes", label: "Reportes", acciones: [
    { v: "ver", label: "Ver" }, { v: "exportar", label: "Exportar" },
  ]},
  { modulo: "usuarios", label: "Usuarios", acciones: [
    { v: "ver", label: "Ver" }, { v: "gestionar", label: "Crear/editar" },
  ]},
  { modulo: "habitaciones", label: "Habitaciones", acciones: [
    { v: "ver", label: "Ver" }, { v: "editar", label: "Editar" },
  ]},
  { modulo: "productos", label: "Productos", acciones: [
    { v: "ver", label: "Ver" },
    { v: "ingresar_stock", label: "Ingresar stock (mercadería entrante)" },
    { v: "editar_precio", label: "Editar precio" },
    { v: "eliminar", label: "Eliminar" },
  ]},
  { modulo: "almacen", label: "Almacén / Insumos", acciones: [
    { v: "ver", label: "Ver" },
    { v: "ingresar_stock", label: "Ingresar stock (mercadería entrante)" },
    { v: "gestionar_catalogo", label: "Crear/editar/eliminar insumos" },
    { v: "configurar_recetas", label: "Configurar recetas de limpieza" },
  ]},
  { modulo: "impresoras", label: "Impresoras", acciones: [
    { v: "ver", label: "Ver" }, { v: "configurar", label: "Configurar" },
  ]},
];

interface Permiso { role: AppRole; modulo: string; accion: string; }

function key(role: AppRole, modulo: string, accion: string) { return `${role}|${modulo}|${accion}`; }

function RolesPage() {
  const { roles } = useAuth();
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const [activos, setActivos] = useState<Set<string>>(new Set());
  const [original, setOriginal] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data, error } = await (supabase as any).from("role_permisos").select("role,modulo,accion");
    if (error) { toast.error(error.message); return; }
    const s = new Set<string>();
    for (const p of (data ?? []) as Permiso[]) s.add(key(p.role, p.modulo, p.accion));
    setActivos(new Set(s)); setOriginal(new Set(s));
  };
  useEffect(() => { load(); }, []);

  const toggle = (role: AppRole, modulo: string, accion: string) => {
    if (role === "super_admin") return;
    setActivos(prev => {
      const next = new Set(prev);
      const k = key(role, modulo, accion);
      next.has(k) ? next.delete(k) : next.add(k);
      return next;
    });
  };

  const dirty = useMemo(() => {
    if (activos.size !== original.size) return true;
    for (const k of activos) if (!original.has(k)) return true;
    return false;
  }, [activos, original]);

  const guardar = async () => {
    if (!isAdmin) { toast.error("Solo administradores pueden cambiar permisos"); return; }
    setSaving(true);
    try {
      const toAdd: Permiso[] = [];
      const toDel: Permiso[] = [];
      for (const k of activos) if (!original.has(k)) {
        const [role, modulo, accion] = k.split("|"); toAdd.push({ role: role as AppRole, modulo, accion });
      }
      for (const k of original) if (!activos.has(k)) {
        const [role, modulo, accion] = k.split("|"); toDel.push({ role: role as AppRole, modulo, accion });
      }
      if (toAdd.length) {
        const { error } = await (supabase as any).from("role_permisos").insert(toAdd);
        if (error) throw error;
      }
      for (const d of toDel) {
        const { error } = await (supabase as any).from("role_permisos").delete()
          .eq("role", d.role).eq("modulo", d.modulo).eq("accion", d.accion);
        if (error) throw error;
      }
      await (supabase as any).from("auditoria").insert({
        accion: "roles_actualizar", tabla: "role_permisos",
        datos: { agregados: toAdd.length, removidos: toDel.length },
      });
      toast.success("Permisos guardados");
      setOriginal(new Set(activos));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error al guardar");
    } finally { setSaving(false); }
  };

  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          Solo los administradores pueden gestionar roles y permisos.
        </CardContent></Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <ShieldCheck className="h-7 w-7 text-primary" /> Roles y Permisos
          </h1>
          <p className="text-muted-foreground">
            Define qué puede hacer cada rol en cada módulo del sistema.
          </p>
        </div>
        <Button onClick={guardar} disabled={!dirty || saving} size="lg">
          <Save className="h-4 w-4" /> {saving ? "Guardando..." : "Guardar cambios"}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLES.map(r => (
          <Card key={r.v}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                {r.label}
                {r.v === "super_admin" && <Lock className="h-3 w-3 text-muted-foreground" />}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{r.desc}</CardContent>
          </Card>
        ))}
      </div>

      {MODULOS.map(m => (
        <Card key={m.modulo}>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              {m.label}
              <Badge variant="secondary" className="text-[10px]">{m.modulo}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 font-semibold">Acción</th>
                    {ROLES.map(r => (
                      <th key={r.v} className="text-center py-2 font-semibold w-28">{r.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {m.acciones.map(a => (
                    <tr key={a.v} className="border-b last:border-0">
                      <td className="py-2">{a.label}</td>
                      {ROLES.map(r => {
                        const k = key(r.v, m.modulo, a.v);
                        const checked = r.v === "super_admin" ? true : activos.has(k);
                        return (
                          <td key={r.v} className="text-center py-2">
                            <Checkbox
                              checked={checked}
                              disabled={r.v === "super_admin"}
                              onCheckedChange={() => toggle(r.v, m.modulo, a.v)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}

      {/* ── Visibilidad del menú lateral por rol ───────────────────────── */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <MenuIcon className="h-5 w-5" /> Visibilidad del menú lateral
            <Badge variant="secondary" className="text-[10px]">menu_oculto</Badge>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Si <strong>desmarcas</strong> el check, ese módulo se ocultará por completo del Sidebar para ese rol.
            Super Admin siempre ve todo.
          </p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 font-semibold">Módulo</th>
                  {ROLES.map(r => (
                    <th key={r.v} className="text-center py-2 font-semibold w-28">{r.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SIDEBAR_MENU_CATALOG.map(item => (
                  <tr key={item.slug} className="border-b last:border-0">
                    <td className="py-2">
                      <span className="text-muted-foreground text-xs">{item.grupo} · </span>
                      {item.title}
                    </td>
                    {ROLES.map(r => {
                      const k = key(r.v, "menu_oculto", item.slug);
                      // Checkbox marcado = VISIBLE. Marcado equivale a "no está en menu_oculto".
                      const visible = r.v === "super_admin" ? true : !activos.has(k);
                      return (
                        <td key={r.v} className="text-center py-2">
                          <Checkbox
                            checked={visible}
                            disabled={r.v === "super_admin"}
                            onCheckedChange={() => toggle(r.v, "menu_oculto", item.slug)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Los permisos se almacenan en la tabla <code>role_permisos</code>. Para validar en backend usa la función <code>user_can(user_id, modulo, accion)</code>.
        La visibilidad del menú lateral usa filas con <code>modulo = 'menu_oculto'</code>.
      </p>
    </div>
  );
}
