import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, type AppRole } from "@/hooks/use-auth";
import { deleteUserAccount, updateUserAccount } from "@/lib/usuarios.functions";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { UserPlus, Trash2, Shield, UserX, Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () => ({ meta: [{ title: "Usuarios — Nuvio-VelTaf" }] }),
  component: UsuariosPage,
});

interface Profile { id: string; nombre: string; correo: string | null; activo: boolean; sede_id: string | null; }
interface UserRole { id: string; user_id: string; role: AppRole; sede_id: string | null; }
interface Sede { id: string; nombre: string; }

const ROLES: { v: AppRole; l: string }[] = [
  { v: "super_admin", l: "Super Admin" },
  { v: "admin", l: "Administrador" },
  { v: "supervisor", l: "Supervisor" },
  { v: "recepcionista", l: "Recepcionista" },
];

function UsuariosPage() {
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("admin") || roles.includes("super_admin");
  const isSuperAdmin = roles.includes("super_admin");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [userRoles, setUserRoles] = useState<UserRole[]>([]);
  const [sedes, setSedes] = useState<Sede[]>([]);
  const [mySedeId, setMySedeId] = useState<string>("");
  const [open, setOpen] = useState(false);

  // Nuevo usuario
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState<AppRole>("recepcionista");
  const [sedeId, setSedeId] = useState<string>("");
  const [creating, setCreating] = useState(false);

  // Edición de usuario
  const [editOpen, setEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editRol, setEditRol] = useState<AppRole>("recepcionista");
  const [editSedeId, setEditSedeId] = useState<string>("");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const updateUserFn = useServerFn(updateUserAccount);

  const abrirEdicion = (p: Profile) => {
    const currentRole = userRoles.find((r) => r.user_id === p.id);
    setEditTarget(p);
    setEditRol((currentRole?.role as AppRole) ?? "recepcionista");
    setEditSedeId(currentRole?.sede_id ?? p.sede_id ?? (isSuperAdmin ? "" : mySedeId));
    setEditPassword("");
    setEditOpen(true);
  };

  const guardarEdicion = async () => {
    if (!editTarget) return;
    const targetSede = isSuperAdmin ? editSedeId : mySedeId;
    if (!targetSede) { toast.error("Selecciona una sede."); return; }
    if (editPassword && editPassword.length < 6) {
      toast.error("La contraseña debe tener mínimo 6 caracteres."); return;
    }
    if (editRol === "super_admin" && !isSuperAdmin) {
      toast.error("Solo un super administrador puede asignar ese rol."); return;
    }
    setSavingEdit(true);
    try {
      await updateUserFn({
        data: {
          targetUserId: editTarget.id,
          role: editRol,
          sedeId: targetSede,
          newPassword: editPassword || undefined,
        },
      });
      toast.success("Usuario actualizado.");
      setEditOpen(false);
      load();
    } catch (e: any) {
      toast.error(e?.message ?? "No se pudo actualizar el usuario.");
    } finally { setSavingEdit(false); }
  };

  const load = async () => {
    const [{ data: p }, { data: r }, { data: s }] = await Promise.all([
      supabase.from("profiles").select("*").order("nombre"),
      supabase.from("user_roles").select("*"),
      supabase.from("sedes").select("id,nombre").order("nombre"),
    ]);
    const profs = (p ?? []) as Profile[];
    const ur = (r ?? []) as UserRole[];
    setProfiles(profs);
    setUserRoles(ur);
    setSedes((s ?? []) as Sede[]);
    if (user) {
      const myRole = ur.find((x) => x.user_id === user.id && x.sede_id);
      const myProf = profs.find((x) => x.id === user.id);
      const sede = (myRole?.sede_id ?? myProf?.sede_id ?? "") as string;
      setMySedeId(sede);
      if (sede && !sedeId) setSedeId(sede);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [user?.id]);

  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card><CardContent className="p-10 text-center text-muted-foreground">
          Solo los administradores pueden gestionar usuarios.
        </CardContent></Card>
      </div>
    );
  }

  const deleteUserFn = useServerFn(deleteUserAccount);

  const crearUsuario = async () => {
    if (!email.trim() || !password.trim() || !nombre.trim()) {
      toast.error("Email, contraseña y nombre son obligatorios"); return;
    }
    if (password.length < 6) { toast.error("La contraseña debe tener mínimo 6 caracteres"); return; }
    // Aislamiento multi-sede: la sede es OBLIGATORIA. Para no-super-admin se
    // fuerza a la sede del propio admin (no puede crear en otra empresa).
    const targetSede = isSuperAdmin ? sedeId : mySedeId;
    if (!targetSede) {
      toast.error("Debes seleccionar una sede para el usuario."); return;
    }
    if (rol === "super_admin" && !isSuperAdmin) {
      toast.error("Solo un super administrador puede crear super administradores"); return;
    }
    setCreating(true);
    try {
      // OJO: NO enviar tipo_negocio en metadata, o el trigger crearía
      // una nueva sede y haría al trabajador admin de su propia empresa.
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(), password,
        options: { data: { nombre: nombre.trim() } },
      });
      if (error) throw error;
      const newId = data.user?.id;
      if (!newId) throw new Error("No se pudo crear el usuario");

      await supabase.from("user_roles").insert({
        user_id: newId, role: rol, sede_id: targetSede,
      });
      await supabase.from("profiles").update({ sede_id: targetSede }).eq("id", newId);

      toast.success("Usuario creado. Revisa el correo para confirmar.");
      setOpen(false); setEmail(""); setPassword(""); setNombre("");
      setRol("recepcionista");
      load();
    } catch (e: any) {
      toast.error(e.message ?? "Error al crear usuario");
    } finally { setCreating(false); }
  };

  const eliminarRol = async (urId: string) => {
    if (!confirm("¿Quitar este rol?")) return;
    const { error } = await supabase.from("user_roles").delete().eq("id", urId);
    if (error) { toast.error(error.message); return; }
    toast.success("Rol eliminado"); load();
  };

  const eliminarUsuario = async (p: Profile) => {
    if (p.id === user?.id) {
      toast.error("No puedes eliminar tu propia cuenta desde aquí."); return;
    }
    const label = p.correo ?? p.nombre;
    if (!confirm(
      `¿Eliminar al usuario "${label}"?\n\n` +
      `Se borrará su cuenta y perfil, pero TODOS sus registros históricos ` +
      `(ventas, cajas, reservas, estadías, limpiezas, etc.) se conservarán intactos.`
    )) return;
    try {
      await deleteUserFn({ data: { targetUserId: p.id } });
      toast.success("Usuario eliminado. Historial preservado.");
      load();
    } catch (e: any) {
      toast.error(e?.message ?? "No se pudo eliminar el usuario");
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Usuarios</h1>
          <p className="text-muted-foreground">Empleados y roles del sistema</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <UserPlus className="h-4 w-4" /> Nuevo Usuario
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle>{profiles.length} usuarios</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Correo</TableHead>
                <TableHead>Sede</TableHead>
                <TableHead>Roles</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {profiles.map(p => {
                const rs = userRoles.filter(r => r.user_id === p.id);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-semibold">{p.nombre}</TableCell>
                    <TableCell>{p.correo}</TableCell>
                    <TableCell>{sedes.find(s => s.id === p.sede_id)?.nombre ?? "—"}</TableCell>
                    <TableCell className="space-y-1">
                      {rs.map(r => (
                        <div key={r.id} className="flex items-center gap-2 text-xs">
                          <Shield className="h-3 w-3 text-primary" />
                          <span className="capitalize">{ROLES.find(x => x.v === r.role)?.l ?? r.role}</span>
                          <Button size="icon" variant="ghost" className="h-5 w-5"
                            onClick={() => eliminarRol(r.id)}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                        </div>
                      ))}
                      {!rs.length && <span className="text-xs text-muted-foreground">Sin roles</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className={`text-xs px-2 py-1 rounded ${p.activo ? "bg-emerald-100 text-emerald-700" : "bg-muted"}`}>
                          {p.activo ? "Activo" : "Inactivo"}
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          title="Editar usuario (rol, sede, contraseña)"
                          onClick={() => abrirEdicion(p)}
                        >
                          <Pencil className="h-4 w-4 text-primary" />
                        </Button>
                        {p.id !== user?.id && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            title="Eliminar usuario (preserva su historial)"
                            onClick={() => eliminarUsuario(p)}
                          >
                            <UserX className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Crear nuevo usuario</DialogTitle>
            <DialogDescription>
              El usuario recibirá un correo de confirmación.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Nombre completo *</Label>
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Juan Pérez" />
            </div>
            <div>
              <Label>Correo *</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@dominio.com" />
            </div>
            <div>
              <Label>Contraseña inicial * (mín. 6)</Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mín. 6 caracteres"
                minLength={6}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Corta y fácil de digitar para recepción.
              </p>
            </div>
            <div>
              <Label>Rol *</Label>
              <Select value={rol} onValueChange={(v) => setRol(v as AppRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.filter(r => isSuperAdmin || r.v !== "super_admin").map(r => (
                    <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Sede asignada *</Label>
              {isSuperAdmin ? (
                <Select value={sedeId} onValueChange={setSedeId}>
                  <SelectTrigger><SelectValue placeholder="Selecciona una sede" /></SelectTrigger>
                  <SelectContent>
                    {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={sedes.find(s => s.id === mySedeId)?.nombre ?? "Sin sede asignada"}
                  readOnly
                  className="bg-muted"
                />
              )}
              <p className="text-[11px] text-muted-foreground mt-1">
                El usuario quedará amarrado a esta sede y no verá datos de otras.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={crearUsuario} disabled={creating}>
              <UserPlus className="h-4 w-4" /> {creating ? "Creando..." : "Crear usuario"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar usuario</DialogTitle>
            <DialogDescription>
              {editTarget?.nombre} — reasigna rol, sede o restablece su contraseña.
              El historial del usuario no se modifica.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Rol</Label>
              <Select value={editRol} onValueChange={(v) => setEditRol(v as AppRole)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLES.filter(r => isSuperAdmin || r.v !== "super_admin").map(r => (
                    <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Sede asignada</Label>
              {isSuperAdmin ? (
                <Select value={editSedeId} onValueChange={setEditSedeId}>
                  <SelectTrigger><SelectValue placeholder="Selecciona una sede" /></SelectTrigger>
                  <SelectContent>
                    {sedes.map(s => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={sedes.find(s => s.id === mySedeId)?.nombre ?? "Sin sede"}
                  readOnly
                  className="bg-muted"
                />
              )}
            </div>
            <div className="sm:col-span-2">
              <Label>Nueva contraseña (opcional, mín. 6)</Label>
              <Input
                type="password"
                autoComplete="new-password"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Déjalo vacío para no cambiar"
                minLength={6}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Para recuperación rápida en recepción.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancelar</Button>
            <Button onClick={guardarEdicion} disabled={savingEdit}>
              {savingEdit ? "Guardando..." : "Guardar cambios"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
