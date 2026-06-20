CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  user_count INTEGER;
  v_tipo TEXT;
  v_sede_id uuid;
  v_nombre text;
  v_empresa text;
BEGIN
  v_nombre  := COALESCE(NEW.raw_user_meta_data->>'nombre', split_part(NEW.email, '@', 1));
  v_tipo    := NULLIF(NEW.raw_user_meta_data->>'tipo_negocio', '');
  v_empresa := NULLIF(trim(NEW.raw_user_meta_data->>'nombre_empresa'), '');

  INSERT INTO public.profiles (id, nombre, correo, tipo_negocio, onboarding_completo)
  VALUES (NEW.id, v_nombre, NEW.email, v_tipo, v_tipo IS NOT NULL);

  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count <= 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  END IF;

  -- Auto-provision: cada nuevo dueño obtiene una sede aislada (su empresa)
  -- y el rol 'admin' restringido a esa sede. Aislamiento multi-tenant.
  IF v_tipo IS NOT NULL THEN
    INSERT INTO public.sedes (nombre, tipo_negocio)
    VALUES (COALESCE(v_empresa, 'Negocio de ' || v_nombre), v_tipo)
    RETURNING id INTO v_sede_id;

    UPDATE public.profiles SET sede_id = v_sede_id WHERE id = NEW.id;

    INSERT INTO public.user_roles (user_id, role, sede_id)
    VALUES (NEW.id, 'admin', v_sede_id)
    ON CONFLICT (user_id, role, sede_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$function$;