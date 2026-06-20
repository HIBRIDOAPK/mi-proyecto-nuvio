
-- Tighten user_roles UPDATE/DELETE: admins cannot touch super_admin rows
DROP POLICY IF EXISTS user_roles_update ON public.user_roles;
CREATE POLICY user_roles_update ON public.user_roles
FOR UPDATE
USING (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role <> 'super_admin'::app_role
  )
)
WITH CHECK (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role <> 'super_admin'::app_role
  )
);

DROP POLICY IF EXISTS user_roles_delete ON public.user_roles;
CREATE POLICY user_roles_delete ON public.user_roles
FOR DELETE
USING (
  is_super_admin(auth.uid())
  OR (
    is_admin(auth.uid())
    AND sede_id IS NOT NULL
    AND user_has_sede(auth.uid(), sede_id)
    AND role <> 'super_admin'::app_role
  )
);

-- Allow staff to UPDATE voucher files within their sede folder
DROP POLICY IF EXISTS "vouchers_staff_update" ON storage.objects;
CREATE POLICY "vouchers_staff_update" ON storage.objects
FOR UPDATE TO authenticated
USING (
  bucket_id = 'vouchers'
  AND is_staff(auth.uid())
  AND (
    is_super_admin(auth.uid())
    OR user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
)
WITH CHECK (
  bucket_id = 'vouchers'
  AND is_staff(auth.uid())
  AND (
    is_super_admin(auth.uid())
    OR user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
);
