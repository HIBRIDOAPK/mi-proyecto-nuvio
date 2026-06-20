import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const slugSchema = z.string().min(1).max(120).regex(/^[a-z0-9-]+$/);
const nombreSchema = z.string().trim().min(2).max(80);
const telSchema = z.string().trim().regex(/^[0-9 +()-]{6,20}$/);
const dniSchema = z.string().trim().regex(/^[A-Za-z0-9-]{4,20}$/).optional().or(z.literal(""));
const notasSchema = z.string().trim().max(300).optional().or(z.literal(""));

export interface PortalSede {
  sede: {
    id: string; nombre: string; slug: string; tipo_negocio: string;
    mensaje: string | null; direccion: string | null; telefono: string | null;
  };
  habitaciones: Array<{
    id: string; numero: string; tipo: string; piso: number; precio_base: number;
    modificadores: Array<{
      id: string; nombre: string;
      opciones: Array<{ id: string; nombre: string; precio: number; horas: number | null }>;
    }>;
  }>;
  productos: Array<{ id: string; nombre: string; categoria: string; precio: number; stock: number }>;
}

const GENERIC_ERROR = "La solicitud no se pudo completar. Intenta de nuevo.";

export const getPortalSede = createServerFn({ method: "GET" })
  .inputValidator((input: { slug: string }) => ({ slug: slugSchema.parse(input.slug) }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.rpc("get_portal_sede", { _slug: data.slug });
    if (error) {
      console.error("[getPortalSede] rpc error", error);
      throw new Error(GENERIC_ERROR);
    }
    const payload = row as PortalSede | { error: string };
    if (!payload || (payload as { error?: string }).error) {
      throw new Error("Sede no encontrada o portal desactivado");
    }
    return payload as PortalSede;
  });

const prereservaInput = z.object({
  slug: slugSchema,
  habitacion_id: z.string().uuid(),
  modificador_opcion_id: z.string().uuid().nullable().optional(),
  cliente_nombre: nombreSchema,
  cliente_dni: dniSchema,
  cliente_telefono: telSchema,
  notas: notasSchema,
});

export const crearPrereservaPublica = createServerFn({ method: "POST" })
  .inputValidator((input: z.input<typeof prereservaInput>) => prereservaInput.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("crear_prereserva_publica", {
      _slug: data.slug,
      _habitacion_id: data.habitacion_id,
      _modificador_opcion_id: (data.modificador_opcion_id ?? null) as unknown as string,
      _cliente_nombre: data.cliente_nombre,
      _cliente_dni: (data.cliente_dni || null) as unknown as string,
      _cliente_telefono: data.cliente_telefono,
      _notas: (data.notas || null) as unknown as string,
    });
    if (error) {
      console.error("[crearPrereservaPublica] rpc error", error);
      throw new Error(GENERIC_ERROR);
    }
    return { id: id as string };
  });


const pedidoInput = z.object({
  slug: slugSchema,
  items: z.array(z.object({ producto_id: z.string().uuid(), cantidad: z.number().int().min(1).max(99) })).min(1).max(50),
  cliente_nombre: nombreSchema,
  cliente_telefono: telSchema,
  notas: notasSchema,
});

export const crearPedidoPublico = createServerFn({ method: "POST" })
  .inputValidator((input: z.input<typeof pedidoInput>) => pedidoInput.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("crear_pedido_publico", {
      _slug: data.slug,
      _items: data.items,
      _cliente_nombre: data.cliente_nombre,
      _cliente_telefono: data.cliente_telefono,
      _notas: (data.notas || null) as unknown as string,
    });
    if (error) {
      console.error("[crearPedidoPublico] rpc error", error);
      throw new Error(GENERIC_ERROR);
    }
    return { id: id as string };
  });

