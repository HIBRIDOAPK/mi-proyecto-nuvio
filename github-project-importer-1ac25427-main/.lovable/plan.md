# Plan de Implementación — 7 Módulos Avanzados

**Regla de oro**: cero scripts destructivos sobre tablas existentes (huespedes, habitaciones, estadias, ventas). Todo aditivo (nuevas tablas / columnas / lógica UI).

Dada la magnitud, propongo entregar en **3 tandas** para mantener la calidad y permitirte validar cada bloque antes de avanzar. Confírmame y arranco con la Tanda 1.

---

## Tanda 1 — Fundamentos multi-sede (bloqueantes del resto)

### A. Aislamiento absoluto por sede activa (#2)
- Crear `src/lib/sede-activa.tsx`: Context + provider + hook `useSedeActiva()` con persistencia en `localStorage` (`sede_activa_id`).
- Hidratar al montar el layout `_authenticated/route.tsx` desde localStorage + lista de sedes del usuario (vía `user_roles.sede_id`).
- Auditar y agregar `.eq('sede_id', sedeActivaId)` en queries de: `habitaciones.tsx`, `productos.tsx`, `ventas.tsx`, `caja.tsx`, `caja-gastos.tsx`, `caja-apertura.tsx`, `caja-cierre.tsx`, `reservas.tsx`, `pos.tsx`, `consumos.tsx`, `huespedes.tsx`.
- Ocultar selector "Todas las sedes" cuando el rol no sea `admin`/`super_admin` (usar `is_admin`).

### B. Pantalla de selección de sede post-login (#3)
- Nueva ruta `src/routes/_authenticated/seleccionar-sede.tsx`.
- Tras login en `auth.tsx`: si `!sedeActivaId` o el usuario tiene >1 sede asignada, redirigir a `/seleccionar-sede`.
- Renderiza cards (Shadcn `Card`) con nombre/dirección/tipo de cada sede del usuario; al clic guarda en estado global + localStorage y navega a `/dashboard`.
- Botón "Cambiar sede" en el sidebar para admins.

---

## Tanda 2 — Operación de recepción

### C. Buscador + Tarifario en mapa de habitaciones (#4)
- En `habitaciones.tsx`: `Input` con ícono `Search` (Lucide); filtra localmente por número/nombre de habitación o nombre del huésped en estadía activa.
- Botón "Tarifario" al lado abre `Dialog` con tabla agrupada por tipo de habitación × duración (3h/6h/12h/24h) leída de `tarifas` y `planes`.

### D. Modal de info para habitación Ocupada (#7)
- En la card de habitación: si `estado === 'ocupada'`, el onClick abre `Dialog` que hace fetch a `estadias` activa + `huespedes` + pagos (`ventas`/`detalle_ventas` asociados).
- Renderiza: huésped principal (nombre, DNI), entrada, salida programada, contador de tiempo restante, desglose de pagos, botón "Ir a Checkout" → navega a `/check-out?habitacion=…`.
- Oculta cambios manuales de estado para habitaciones ocupadas.

### E. Sincronización en tiempo real (#5)
- Hook `src/hooks/use-realtime-sede.ts`: subscribe a `supabase.channel('sede-${sedeId}')` con `postgres_changes` (`*`) sobre `habitaciones`, `tarifas`, `planes`, `estadias`, `caja_turnos`, filtrando por `sede_id` cuando aplique.
- En el handler, invalidar queries de TanStack Query relevantes (sin `window.location.reload`).
- Migración: `ALTER PUBLICATION supabase_realtime ADD TABLE …` para las tablas no incluidas.

### F. Alerta automática de check-in con variables dinámicas (#6)
- En `check-in-dialog.tsx`, tras éxito del check-in, construir payload `{sede, habitacion, plan, monto, metodoPago, huesped, fecha}` y dispararlo a:
  - Toast en pantalla (Sonner) con resumen.
  - Tabla `auditoria` con `accion='checkin'` y `detalle` JSON (auditable).
  - Hook opcional para webhook posterior (estructura lista, sin endpoint externo aún).

---

## Tanda 3 — Almacén central e insumos (#1)

### G. Esquema de base de datos (migración aditiva)
```sql
CREATE TABLE public.insumos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  stock_actual numeric(12,2) NOT NULL DEFAULT 0,
  unidad_medida text NOT NULL DEFAULT 'unidad',
  stock_minimo numeric(12,2) DEFAULT 0,
  activo boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE public.insumos_movimientos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  sede_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('ingreso','ajuste','consumo_limpieza')),
  cantidad numeric(12,2) NOT NULL,
  stock_resultante numeric(12,2) NOT NULL,
  habitacion_id uuid REFERENCES public.habitaciones(id),
  usuario_id uuid REFERENCES auth.users(id),
  observacion text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE public.receta_limpieza_habitacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES public.sedes(id) ON DELETE CASCADE,
  tipo_habitacion text NOT NULL,
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  cantidad_a_descontar numeric(12,2) NOT NULL,
  UNIQUE (sede_id, tipo_habitacion, insumo_id)
);
```
+ GRANT a `authenticated`/`service_role`, RLS con `user_has_sede(auth.uid(), sede_id)`, trigger `updated_at`.

### H. RPC de descuento automático
`public.descontar_insumos_limpieza(_habitacion_id uuid, _usuario uuid)`:
- Resuelve `tipo_habitacion` y `sede_id` desde `habitaciones`.
- `FOR` sobre `receta_limpieza_habitacion`: UPDATE `insumos.stock_actual` y INSERT en `insumos_movimientos` con `tipo='consumo_limpieza'`. Sin error si no hay receta (no-op).

### I. UI Admin: `src/routes/_authenticated/almacen.tsx`
- Tabla de insumos por sede activa.
- Modal (solo admin vía `is_admin`) para ingreso/ajuste manual → llama RPC `registrar_movimiento_insumo`.
- Tab "Recetas por tipo de habitación": grid editable (tipo × insumo × cantidad).
- Agregar al sidebar bajo "Inventario".

### J. Disparador de consumo (frontend)
- En `habitaciones.tsx` / `limpieza.tsx`: al detectar cambio de estado `limpieza → libre`, invocar `supabase.rpc('descontar_insumos_limpieza', …)`. **Solo** en esa transición — nunca en check-in ni checkout.
- Toast con resumen ("Stock descontado: 2 papel, 1 jabón") + invalidar query de insumos.

---

## Notas técnicas globales
- Todo el código nuevo respeta `useSedeActiva()` y RLS existente.
- Sin tocar `auth/storage/realtime` schemas ni archivos auto-generados de Supabase.
- Cada migración es aditiva: `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`.
- Realtime: agrega tablas a la publicación sólo si faltan.

## Pregunta antes de codear
1. ¿Apruebas dividir en 3 tandas (1→2→3) o prefieres todo en una sola entrega más larga y con mayor riesgo de errores?
2. Para la alerta de check-in (#6): ¿solo toast+auditoría por ahora, o ya quieres integrar webhook a WhatsApp/Telegram (requiere URL+secret)?
