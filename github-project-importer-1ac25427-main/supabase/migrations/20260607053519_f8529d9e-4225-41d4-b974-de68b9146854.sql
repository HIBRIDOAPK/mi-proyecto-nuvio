
-- 1. Helper: super_admin global
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_admin')
$$;
REVOKE EXECUTE ON FUNCTION public.is_super_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated;

-- 2. PROFILES — sólo perfiles de la misma sede (o uno mismo, o super_admin)
DROP POLICY IF EXISTS admin_all_profiles ON public.profiles;
DROP POLICY IF EXISTS admin_insert_profile ON public.profiles;
DROP POLICY IF EXISTS users_read_own_profile ON public.profiles;
DROP POLICY IF EXISTS users_update_own_profile ON public.profiles;

CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
WITH CHECK (
  id = auth.uid()
  OR public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
USING (
  id = auth.uid()
  OR public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
)
WITH CHECK (
  id = auth.uid()
  OR public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);
CREATE POLICY profiles_delete ON public.profiles FOR DELETE TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);

-- 3. USER_ROLES — sólo roles cuya sede pertenezca al admin
DROP POLICY IF EXISTS admin_all_user_roles ON public.user_roles;
DROP POLICY IF EXISTS users_read_own_roles ON public.user_roles;

CREATE POLICY user_roles_select ON public.user_roles FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);
CREATE POLICY user_roles_insert ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND public.user_has_sede(auth.uid(), sede_id)
    AND role <> 'super_admin'
  )
);
CREATE POLICY user_roles_update ON public.user_roles FOR UPDATE TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND public.user_has_sede(auth.uid(), sede_id)
    AND role <> 'super_admin'
  )
);
CREATE POLICY user_roles_delete ON public.user_roles FOR DELETE TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id))
);

-- 4. SEDES — admin sólo ve/modifica sus propias sedes
DROP POLICY IF EXISTS admin_all_sedes ON public.sedes;
DROP POLICY IF EXISTS admin_write_sedes ON public.sedes;
DROP POLICY IF EXISTS staff_read_sedes ON public.sedes;

CREATE POLICY sedes_select ON public.sedes FOR SELECT TO authenticated
USING (public.is_super_admin(auth.uid()) OR public.user_has_sede(auth.uid(), id));
CREATE POLICY sedes_insert ON public.sedes FOR INSERT TO authenticated
WITH CHECK (public.is_super_admin(auth.uid()) OR public.is_admin(auth.uid()));
CREATE POLICY sedes_update ON public.sedes FOR UPDATE TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), id)))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), id)));
CREATE POLICY sedes_delete ON public.sedes FOR DELETE TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), id)));

-- 5. Tablas con sede_id directo — reemplazar admin_all_* por scoped
-- helper macro pattern aplicado manualmente:

-- HABITACIONES
DROP POLICY IF EXISTS admin_all_habitaciones ON public.habitaciones;
DROP POLICY IF EXISTS admin_delete_habitaciones ON public.habitaciones;
DROP POLICY IF EXISTS admin_insert_habitaciones ON public.habitaciones;
CREATE POLICY habitaciones_insert ON public.habitaciones FOR INSERT TO authenticated
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));
CREATE POLICY habitaciones_delete ON public.habitaciones FOR DELETE TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));

-- PRODUCTOS
DROP POLICY IF EXISTS admin_all_productos ON public.productos;
DROP POLICY IF EXISTS admin_delete_productos ON public.productos;
DROP POLICY IF EXISTS admin_insert_productos ON public.productos;
CREATE POLICY productos_insert ON public.productos FOR INSERT TO authenticated
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_staff(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));
CREATE POLICY productos_delete ON public.productos FOR DELETE TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND public.user_has_sede(auth.uid(), sede_id)));

-- VENTAS, CAJA, RESERVAS, ESTADIAS: ya hay staff_all_* sede-scoped. Quitar el admin_all_* global.
DROP POLICY IF EXISTS admin_all_ventas ON public.ventas;
DROP POLICY IF EXISTS admin_all_caja ON public.caja;
DROP POLICY IF EXISTS admin_all_reservas ON public.reservas;
DROP POLICY IF EXISTS admin_all_estadias ON public.estadias;

-- CONFIGURACIONES
DROP POLICY IF EXISTS admin_all_configuraciones ON public.configuraciones;
DROP POLICY IF EXISTS admin_write_conf ON public.configuraciones;
CREATE POLICY conf_write ON public.configuraciones FOR ALL TO authenticated
USING (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id)))
WITH CHECK (public.is_super_admin(auth.uid()) OR (public.is_admin(auth.uid()) AND sede_id IS NOT NULL AND public.user_has_sede(auth.uid(), sede_id)));

-- HUESPEDES — el admin sólo ve los huéspedes con estadía en su sede
DROP POLICY IF EXISTS admin_all_huespedes ON public.huespedes;
CREATE POLICY huespedes_admin_manage ON public.huespedes FOR ALL TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (public.is_admin(auth.uid()) AND EXISTS (
    SELECT 1 FROM public.estadias e
    WHERE e.huesped_id = huespedes.id AND public.user_has_sede(auth.uid(), e.sede_id)
  ))
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR public.is_admin(auth.uid())
);
