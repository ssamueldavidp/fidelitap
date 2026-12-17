-- Región del negocio (departamento y ciudad de Colombia). Antes el directorio de tiendas
-- filtraba por ciudad buscando el texto dentro de la dirección, lo que fallaba con
-- direcciones sin ciudad o escritas distinto. Se valida en la app contra la lista oficial
-- de departamentos (src/lib/colombia.ts), igual que business category.
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS city       TEXT;

ALTER TABLE public.businesses
  ADD CONSTRAINT businesses_city_length CHECK (city IS NULL OR char_length(city) <= 80),
  ADD CONSTRAINT businesses_department_length CHECK (department IS NULL OR char_length(department) <= 60);

CREATE INDEX IF NOT EXISTS businesses_department_city_idx
  ON public.businesses (department, lower(city));
