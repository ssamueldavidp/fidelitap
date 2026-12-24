-- Perfil corto de la tienda, visible para los clientes en "Tiendas cercanas" (app y web):
-- una descripción breve y cómo contactarla. Todo opcional; lo llena el dueño en Ajustes.
alter table public.businesses
  add column if not exists description text,
  add column if not exists whatsapp text,
  add column if not exists instagram text;

alter table public.businesses
  add constraint businesses_description_len check (description is null or char_length(description) <= 160),
  add constraint businesses_whatsapp_fmt check (whatsapp is null or whatsapp ~ '^\+?[0-9]{7,15}$'),
  add constraint businesses_instagram_fmt check (instagram is null or instagram ~ '^[A-Za-z0-9._]{1,30}$');

-- Mismo trato que ciudad y departamento: datos públicos del negocio.
grant select (description, whatsapp, instagram) on public.businesses to anon, authenticated;
grant update (description, whatsapp, instagram) on public.businesses to authenticated;

comment on column public.businesses.description is 'Descripción corta de la tienda (máx. 160), visible en Tiendas cercanas';
comment on column public.businesses.whatsapp is 'WhatsApp de la tienda, solo dígitos con indicativo (ej. 573001234567)';
comment on column public.businesses.instagram is 'Usuario de Instagram sin @';
