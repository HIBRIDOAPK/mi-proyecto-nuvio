
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_count INTEGER;
  v_tipo TEXT;
  v_sede_id uuid;
  v_nombre text;
BEGIN
  v_nombre := COALESCE(NEW.raw_user_meta_data->>'nombre', split_part(NEW.email, '@', 1));
  v_tipo := NULLIF(NEW.raw_user_meta_data->>'tipo_negocio', '');

  INSERT INTO public.profiles (id, nombre, correo, tipo_negocio, onboarding_completo)
  VALUES (NEW.id, v_nombre, NEW.email, v_tipo, v_tipo IS NOT NULL);

  SELECT COUNT(*) INTO user_count FROM auth.users;
  IF user_count <= 1 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  END IF;

  -- Auto-provision: every new self-registered user with a tipo_negocio
  -- gets a fresh sede and the 'admin' role scoped to that sede.
  IF v_tipo IS NOT NULL THEN
    INSERT INTO public.sedes (nombre, tipo_negocio)
    VALUES ('Sede de ' || v_nombre, v_tipo)
    RETURNING id INTO v_sede_id;

    UPDATE public.profiles SET sede_id = v_sede_id WHERE id = NEW.id;

    INSERT INTO public.user_roles (user_id, role, sede_id)
    VALUES (NEW.id, 'admin', v_sede_id)
    ON CONFLICT (user_id, role, sede_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
