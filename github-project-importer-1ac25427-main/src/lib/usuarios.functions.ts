import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GENERIC_ERROR = "No se pudo eliminar el usuario. Intenta nuevamente.";

/**
 * Elimina un usuario del sistema (sólo admin/super_admin).
 *
 * Tras la migración que cambió las FKs a `ON DELETE SET NULL`, todos los
 * registros históricos (ventas, cajas, reservas, estadías, limpiezas,
 * mantenimientos, auditoría, gastos, movimientos) se conservan intactos,
 * con su columna de usuario quedando en NULL.
 *
 * profiles y user_roles se borran por CASCADE al eliminar de auth.users.
 */
export const deleteUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { targetUserId: string }) => input)
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;

    if (data.targetUserId === userId) {
      throw new Error("No puedes eliminar tu propia cuenta desde aquí.");
    }

    // Verificar que el solicitante es admin o super_admin
    const { data: roles, error: rolesErr } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (rolesErr) throw new Error(GENERIC_ERROR);

    const allowed = (roles ?? []).some(
      (r) => r.role === "admin" || r.role === "super_admin",
    );
    if (!allowed) throw new Error("No tienes permisos para eliminar usuarios.");

    try {
      const { supabaseAdmin } = await import(
        "@/integrations/supabase/client.server"
      );
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(
        data.targetUserId,
      );
      if (delErr) throw delErr;
      return { ok: true };
    } catch (err) {
      console.error("[deleteUserAccount] error:", err);
      throw new Error(GENERIC_ERROR);
    }
  });

/**
 * Actualiza un usuario: rol asignado, sede asignada y/o contraseña.
 * Solo admin/super_admin pueden ejecutarlo. NUNCA toca registros históricos.
 */
export const updateUserAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      targetUserId: string;
      role?: "super_admin" | "admin" | "supervisor" | "recepcionista";
      sedeId?: string | null;
      newPassword?: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { userId, supabase } = context;

    const { data: roles, error: rolesErr } = await supabase
      .from("user_roles")
      .select("role, sede_id")
      .eq("user_id", userId);
    if (rolesErr) throw new Error("No se pudo verificar permisos.");
    const isSuper = (roles ?? []).some((r) => r.role === "super_admin");
    const isAdmin =
      isSuper || (roles ?? []).some((r) => r.role === "admin");
    if (!isAdmin) throw new Error("No tienes permisos para editar usuarios.");
    if (data.role === "super_admin" && !isSuper) {
      throw new Error("Solo un super administrador puede asignar ese rol.");
    }

    // Verificar que el usuario objetivo pertenece a una sede que el caller administra
    // (los super_admin pueden gestionar a cualquiera).
    if (!isSuper) {
      const { data: targetRoles, error: targetErr } = await supabase
        .from("user_roles")
        .select("sede_id, role")
        .eq("user_id", data.targetUserId);
      if (targetErr) throw new Error("No se pudo verificar el usuario objetivo.");
      if ((targetRoles ?? []).some((r) => r.role === "super_admin")) {
        throw new Error("No puedes modificar a un super administrador.");
      }
      const callerSedes = new Set(
        (roles ?? []).map((r: any) => r.sede_id).filter(Boolean),
      );
      const targetSedes = (targetRoles ?? [])
        .map((r) => r.sede_id)
        .filter((s): s is string => !!s);
      const sharesSede =
        targetSedes.length > 0 && targetSedes.some((s) => callerSedes.has(s));
      if (!sharesSede) {
        throw new Error("El usuario no pertenece a una sede que administras.");
      }
      // Si se está reasignando sede, debe ser a una sede del caller
      if (data.sedeId && !callerSedes.has(data.sedeId)) {
        throw new Error("No puedes asignar a una sede fuera de tu alcance.");
      }
    }

    try {
      // 1) Rol + sede: reemplaza el set de roles del usuario por uno solo
      //    (modelo 1 rol activo por usuario en la UI actual).
      if (data.role !== undefined) {
        const targetSede = data.sedeId ?? null;
        await supabase.from("user_roles").delete().eq("user_id", data.targetUserId);
        const { error: insErr } = await supabase
          .from("user_roles")
          .insert({ user_id: data.targetUserId, role: data.role, sede_id: targetSede });
        if (insErr) throw insErr;
        await supabase
          .from("profiles")
          .update({ sede_id: targetSede })
          .eq("id", data.targetUserId);
      } else if (data.sedeId !== undefined) {
        // Solo cambia sede: actualiza profile y roles existentes
        await supabase
          .from("profiles")
          .update({ sede_id: data.sedeId })
          .eq("id", data.targetUserId);
        await supabase
          .from("user_roles")
          .update({ sede_id: data.sedeId })
          .eq("user_id", data.targetUserId);
      }

      // 2) Password reset vía Admin API
      if (data.newPassword) {
        if (data.newPassword.length < 6) {
          throw new Error("La contraseña debe tener al menos 6 caracteres.");
        }
        const { supabaseAdmin } = await import(
          "@/integrations/supabase/client.server"
        );
        const { error: pwErr } = await supabaseAdmin.auth.admin.updateUserById(
          data.targetUserId,
          { password: data.newPassword },
        );
        if (pwErr) throw pwErr;
      }

      return { ok: true };
    } catch (err: any) {
      console.error("[updateUserAccount] error:", err);
      throw new Error(err?.message ?? "No se pudo actualizar el usuario.");
    }
  });
