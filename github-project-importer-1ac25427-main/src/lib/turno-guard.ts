import { getTurnoAbierto } from "@/lib/turnos";
import { toast } from "sonner";

export const TURNO_REQUERIDO_MSG =
  "⚠️ Operación denegada. Debe realizar la Apertura de Caja en el módulo de Caja antes de poder registrar huéspedes, habitaciones o productos.";

/**
 * Verifica que exista un turno de caja abierto para la sede.
 * Si no existe, muestra un toast y devuelve null. El llamador debe abortar.
 */
export async function ensureTurnoAbierto(sedeId: string) {
  try {
    const turno = await getTurnoAbierto(sedeId);
    if (!turno) {
      toast.error(TURNO_REQUERIDO_MSG, { duration: 6000 });
      return null;
    }
    return turno;
  } catch (e) {
    console.error("ensureTurnoAbierto", e);
    toast.error("No se pudo verificar el turno de caja. Intenta nuevamente.");
    return null;
  }
}
