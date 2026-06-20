DROP POLICY IF EXISTS user_roles_update ON public.user_roles;
DROP POLICY IF EXISTS user_roles_delete ON public.user_roles;

CREATE POLICY user_roles_update ON public.user_roles
  FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND sede_id IS NOT NULL
      AND public.user_has_sede(auth.uid(), sede_id)
      AND role <> 'super_admin'::public.app_role
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND sede_id IS NOT NULL
      AND public.user_has_sede(auth.uid(), sede_id)
      AND role <> 'super_admin'::public.app_role
    )
  );

CREATE POLICY user_roles_delete ON public.user_roles
  FOR DELETE
  TO authenticated
  USING (
    public.is_super_admin(auth.uid())
    OR (
      public.is_admin(auth.uid())
      AND sede_id IS NOT NULL
      AND public.user_has_sede(auth.uid(), sede_id)
      AND role <> 'super_admin'::public.app_role
    )
  );