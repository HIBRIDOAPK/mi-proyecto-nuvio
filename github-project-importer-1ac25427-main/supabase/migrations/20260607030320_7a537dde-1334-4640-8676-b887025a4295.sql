
ALTER TABLE public.sedes ALTER COLUMN slug DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.sedes_set_slug()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.slug IS NULL OR length(trim(NEW.slug)) = 0 THEN
    NEW.slug := lower(regexp_replace(translate(NEW.nombre,
      'áéíóúÁÉÍÓÚñÑ ', 'aeiouAEIOUnN-'), '[^a-zA-Z0-9-]+', '-', 'g'))
      || '-' || substr(NEW.id::text, 1, 6);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sedes_slug ON public.sedes;
CREATE TRIGGER trg_sedes_slug
  BEFORE INSERT OR UPDATE ON public.sedes
  FOR EACH ROW EXECUTE FUNCTION public.sedes_set_slug();
