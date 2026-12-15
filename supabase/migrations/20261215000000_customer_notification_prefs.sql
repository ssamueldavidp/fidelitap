-- Preferencias de avisos del cliente (Ley 1581 / buenas prácticas: el cliente decide qué recibe).
-- Por defecto todo activo; el cliente las cambia desde la app (Perfil → Notificaciones).
--   notify_promotions: campañas push que envía el negocio.
--   notify_reminders:  avisos de progreso de sellos, premio listo y recordatorio de 14 días.
--   notify_proximity:  aviso al acercarse a un negocio (geofencing).
alter table public.customers
  add column if not exists notify_promotions boolean not null default true,
  add column if not exists notify_reminders  boolean not null default true,
  add column if not exists notify_proximity  boolean not null default true;

comment on column public.customers.notify_promotions is 'El cliente acepta recibir campañas push de los negocios';
comment on column public.customers.notify_reminders  is 'El cliente acepta avisos de sellos, premios y recordatorios';
comment on column public.customers.notify_proximity  is 'El cliente acepta avisos al acercarse a un negocio';
