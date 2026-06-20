-- 1. Replace handle_new_user: only seed super_admin for the first ever user.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  user_count INTEGER;
BEGIN
  INSERT INTO public.profiles (id, nombre, correo)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'nombre', split_part(NEW.email, '@', 1)),
    NEW.email
  );

  SELECT COUNT(*) INTO user_count FROM auth.users;

  -- Only the very first registered user gets an automatic super_admin role.
  -- All subsequent users must have a role explicitly granted by an admin
  -- (with a specific sede_id when applicable). This prevents self-registered
  -- accounts from gaining unscoped staff access.
  IF user_count <= 1 THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'super_admin');
  END IF;

  RETURN NEW;
END;
$function$;

-- handle_new_user is invoked by an auth trigger; not callable via the API.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 2. Revoke the unscoped recepcionista grants that the old trigger handed out.
--    Keep admin / super_admin roles intact.
DELETE FROM public.user_roles
WHERE role = 'recepcionista'
  AND sede_id IS NULL;
