-- Región del negocio: departamento y ciudad (municipio) de Colombia, elegidos de una lista.
-- Antes solo había dirección libre y el filtro por ciudad de "Tiendas cercanas" buscaba texto
-- dentro de la dirección. El dueño los edita en Ajustes (web y app).
alter table public.businesses
  add column if not exists department text,
  add column if not exists city text;

alter table public.businesses
  drop constraint if exists businesses_department_len,
  add constraint businesses_department_len check (department is null or char_length(department) <= 60),
  drop constraint if exists businesses_city_len,
  add constraint businesses_city_len check (city is null or char_length(city) <= 80);

create index if not exists businesses_city_idx on public.businesses (lower(city));

-- Permisos por columna (ver 20261106000000_security_hardening.sql): toda columna nueva se concede.
grant select (department, city) on public.businesses to anon, authenticated;
grant update (department, city) on public.businesses to authenticated;

comment on column public.businesses.department is 'Departamento de Colombia donde está el negocio';
comment on column public.businesses.city is 'Ciudad o municipio donde está el negocio';
