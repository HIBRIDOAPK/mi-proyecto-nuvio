import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GENERIC_ERROR = "No se pudo eliminar la cuenta. Intenta nuevamente.";

/**
 * Permanently deletes the signed-in user's account:
 * - Deletes sedes the user has any role on (cascades to habitaciones, productos,
 *   ventas, reservas, configuraciones, etc.).
 * - Deletes the auth.users row (cascades to profiles and user_roles).
 */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { userId, supabase } = context;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

      // Obtener roles del usuario
      const { data: myRoles, error: rolesErr } = await supabaseAdmin
        .from("user_roles")
        .select("sede_id, role")
        .eq("user_id", userId);
      if (rolesErr) throw rolesErr;

      // Solo eliminar sedes donde el usuario sea admin/super_admin Y sea el único
      // administrador. Esto evita que un recepcionista destruya datos históricos
      // y que un admin borre una sede compartida con otros administradores.
      const adminSedeIds = Array.from(
        new Set(
          (myRoles ?? [])
            .filter(
              (r) =>
                (r.role === "admin" || r.role === "super_admin") && r.sede_id,
            )
            .map((r) => r.sede_id as string),
        ),
      );

      const sedesToDelete: string[] = [];
      for (const sedeId of adminSedeIds) {
        const { data: otherAdmins, error: oaErr } = await supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .eq("sede_id", sedeId)
          .in("role", ["admin", "super_admin"])
          .neq("user_id", userId);
        if (oaErr) throw oaErr;
        if (!otherAdmins || otherAdmins.length === 0) {
          sedesToDelete.push(sedeId);
        }
      }

      if (sedesToDelete.length > 0) {
        const { error: delSedesErr } = await supabaseAdmin
          .from("sedes")
          .delete()
          .in("id", sedesToDelete);
        if (delSedesErr) throw delSedesErr;
      }

      const { error: delUserErr } = await supabaseAdmin.auth.admin.deleteUser(userId);
      if (delUserErr) throw delUserErr;

      return { ok: true, sedesEliminadas: sedesToDelete.length };
    } catch (err) {
      console.error("[deleteMyAccount] error:", err);
      throw new Error(GENERIC_ERROR);
    }
  });
