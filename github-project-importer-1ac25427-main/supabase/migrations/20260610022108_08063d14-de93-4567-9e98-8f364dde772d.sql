
-- Fix 1: Restrict admin role assignment to super_admin only; admins can only assign non-admin roles within their sede
DROP POLICY IF EXISTS user_roles_insert ON public.user_roles;
CREATE POLICY user_roles_insert ON public.user_roles
FOR INSERT TO authenticated
WITH CHECK (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role NOT IN ('super_admin'::app_role, 'admin'::app_role)
    AND user_id <> auth.uid()
  )
);

DROP POLICY IF EXISTS user_roles_update ON public.user_roles;
CREATE POLICY user_roles_update ON public.user_roles
FOR UPDATE TO authenticated
USING (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role NOT IN ('super_admin'::app_role, 'admin'::app_role)
  )
)
WITH CHECK (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role NOT IN ('super_admin'::app_role, 'admin'::app_role)
    AND user_id <> auth.uid()
  )
);

DROP POLICY IF EXISTS user_roles_delete ON public.user_roles;
CREATE POLICY user_roles_delete ON public.user_roles
FOR DELETE TO authenticated
USING (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role NOT IN ('super_admin'::app_role, 'admin'::app_role)
    AND user_id <> auth.uid()
  )
);

-- Fix 2: Restrict audit inserts to allowed table names and require usuario_id = auth.uid()
DROP POLICY IF EXISTS staff_insert_audit ON public.auditoria;
CREATE POLICY staff_insert_audit ON public.auditoria
FOR INSERT TO authenticated
WITH CHECK (
  is_staff(auth.uid())
  AND usuario_id = auth.uid()
  AND length(accion) BETWEEN 1 AND 64
  AND tabla IN (
    'habitaciones','estadias','reservas','ventas','detalle_ventas','caja','caja_turnos',
    'caja_gastos','huespedes','acompanantes','limpiezas','mantenimientos','productos',
    'insumos','insumos_movimientos','inventario_movimientos','modificadores',
    'modificador_opciones','tarifas','planes','impresoras','configuraciones',
    'receta_limpieza_habitacion','habitacion_modificadores'
  )
);

-- Fix 3: Restrict caja_turnos UPDATE to the shift owner or admin/supervisor
DROP POLICY IF EXISTS staff_update_turnos ON public.caja_turnos;
CREATE POLICY staff_update_turnos ON public.caja_turnos
FOR UPDATE TO authenticated
USING (
  user_has_sede(auth.uid(), sede_id)
  AND (
    usuario_id = auth.uid()
    OR is_admin(auth.uid())
    OR has_role(auth.uid(), 'supervisor'::app_role)
  )
)
WITH CHECK (
  user_has_sede(auth.uid(), sede_id)
  AND (
    usuario_id = auth.uid()
    OR is_admin(auth.uid())
    OR has_role(auth.uid(), 'supervisor'::app_role)
  )
);
