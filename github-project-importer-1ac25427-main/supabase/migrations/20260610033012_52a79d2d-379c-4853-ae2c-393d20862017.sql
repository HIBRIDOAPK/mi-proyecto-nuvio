-- Harden user_roles UPDATE: prevent admins from updating their own role row, and add a super_admin fallback read on auditoria for orphan entries.

DROP POLICY IF EXISTS user_roles_update ON public.user_roles;

CREATE POLICY user_roles_update ON public.user_roles
FOR UPDATE
TO authenticated
USING (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND user_id <> auth.uid()
    AND sede_id IS NOT NULL
    AND public.user_has_sede(auth.uid(), sede_id)
    AND role <> ALL (ARRAY['super_admin'::public.app_role, 'admin'::public.app_role])
  )
)
WITH CHECK (
  public.is_super_admin(auth.uid())
  OR (
    public.is_admin(auth.uid())
    AND user_id <> auth.uid()
    AND sede_id IS NOT NULL
    AND public.user_has_sede(auth.uid(), sede_id)
    AND role <> ALL (ARRAY['super_admin'::public.app_role, 'admin'::public.app_role])
  )
);

-- Add a complementary read policy so super_admin can always see orphan audit rows
-- (usuario_id NULL or no matching user_roles). Existing admin-scoped policy is preserved.
DROP POLICY IF EXISTS auditoria_super_admin_read_orphans ON public.auditoria;

CREATE POLICY auditoria_super_admin_read_orphans ON public.auditoria
FOR SELECT
TO authenticated
USING (
  public.is_super_admin(auth.uid())
  AND (
    usuario_id IS NULL
    OR NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auditoria.usuario_id)
  )
);
