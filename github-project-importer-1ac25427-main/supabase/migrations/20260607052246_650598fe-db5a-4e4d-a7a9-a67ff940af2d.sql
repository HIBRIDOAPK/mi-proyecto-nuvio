
-- 1. Fix user_has_sede: NULL sede_id no longer means "all sedes" except for super_admin
CREATE OR REPLACE FUNCTION public.user_has_sede(_user_id uuid, _sede_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (sede_id = _sede_id OR role = 'super_admin')
  )
$function$;

-- Helper: does the user have any concrete sede assignment (or is super_admin)?
CREATE OR REPLACE FUNCTION public.user_has_any_sede(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id
      AND (sede_id IS NOT NULL OR role = 'super_admin')
  )
$function$;

REVOKE EXECUTE ON FUNCTION public.user_has_any_sede(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_any_sede(uuid) TO authenticated;

-- 2. Tighten huespedes INSERT: require user to be staff with a real sede assignment
DROP POLICY IF EXISTS staff_insert_huespedes ON public.huespedes;
CREATE POLICY staff_insert_huespedes ON public.huespedes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_staff(auth.uid())
    AND public.user_has_any_sede(auth.uid())
  );

-- 3. Tighten storage voucher INSERT: path must start with a sede_id the user belongs to
-- Convention: vouchers/<sede_id>/<filename>
DROP POLICY IF EXISTS staff_insert_vouchers ON storage.objects;
CREATE POLICY staff_insert_vouchers ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'vouchers'
    AND public.is_staff(auth.uid())
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

-- Also scope SELECT/UPDATE/DELETE on vouchers to the matching sede
DROP POLICY IF EXISTS staff_read_vouchers ON storage.objects;
CREATE POLICY staff_read_vouchers ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'vouchers'
    AND public.is_staff(auth.uid())
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS vouchers_admin_update ON storage.objects;
CREATE POLICY vouchers_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'vouchers'
    AND public.is_admin(auth.uid())
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'vouchers'
    AND public.is_admin(auth.uid())
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS admin_delete_vouchers ON storage.objects;
CREATE POLICY admin_delete_vouchers ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'vouchers'
    AND public.is_admin(auth.uid())
    AND (storage.foldername(name))[1] IS NOT NULL
    AND public.user_has_sede(auth.uid(), ((storage.foldername(name))[1])::uuid)
  );
