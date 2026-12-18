-- Tiempo real para la app del cliente: cuando el negocio sella una tarjeta, la app recibe el
-- cambio al instante (Supabase Realtime respeta las políticas RLS de customer_cards, así que
-- cada cliente solo recibe sus propias tarjetas).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'customer_cards'
  ) then
    alter publication supabase_realtime add table public.customer_cards;
  end if;
end $$;
