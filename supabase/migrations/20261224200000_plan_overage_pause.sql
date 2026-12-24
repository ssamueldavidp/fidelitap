-- Al bajar de plan (canceló o no pagó → Gratis) el negocio queda dentro de los límites del
-- plan nuevo: solo sus primeras tarjetas y sus primeros clientes siguen funcionando. Lo demás
-- queda EN PAUSA, no se borra: si vuelve a un plan pago, todo vuelve a funcionar igual.
--   · Tarjetas permitidas: las max_cards más antiguas (no borradas).
--   · Clientes permitidos: los max_customers primeros en unirse al negocio (por su primera
--     tarjeta), en tarjetas no borradas.
-- Antes, un negocio que pasaba a Gratis con 300 clientes y 5 tarjetas seguía sellándolos a
-- todos: los límites solo frenaban altas nuevas.

-- Tarjetas activas del negocio que caben en su plan (todas si es ilimitado).
create or replace function public.plan_allowed_cards(p_business uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select lc.id
    from loyalty_cards lc
    join businesses b on b.id = lc.business_id
    join subscription_plans p on p.slug = b.plan
   where lc.business_id = p_business and lc.deleted_at is null
   order by lc.created_at, lc.id
   limit (select p2.max_loyalty_cards from businesses b2 join subscription_plans p2 on p2.slug = b2.plan where b2.id = p_business)
$$;

-- Clientes (personas) del negocio que caben en su plan, por orden de llegada.
create or replace function public.plan_allowed_customers(p_business uuid)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select customer_id from (
    select cc.customer_id, min(cc.created_at) as first_at
      from customer_cards cc join loyalty_cards lc on lc.id = cc.loyalty_card_id
     where lc.business_id = p_business and lc.deleted_at is null
     group by cc.customer_id
  ) c
   order by first_at, customer_id
   limit (select p2.max_customers from businesses b2 join subscription_plans p2 on p2.slug = b2.plan where b2.id = p_business)
$$;

-- ¿Se puede sellar esta tarjeta de cliente con el plan actual? null = sí; 'card' = la tarjeta
-- está en pausa; 'customer' = el cliente está por encima del límite de clientes.
create or replace function public.plan_stamp_block(p_customer_card uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_card     uuid;
  v_customer uuid;
begin
  select lc.business_id, lc.id, cc.customer_id into v_business, v_card, v_customer
    from customer_cards cc join loyalty_cards lc on lc.id = cc.loyalty_card_id
   where cc.id = p_customer_card;
  if v_business is null then return null; end if;
  if not exists (select 1 from plan_allowed_cards(v_business) a where a = v_card) then
    return 'card';
  end if;
  if not exists (select 1 from plan_allowed_customers(v_business) a where a = v_customer) then
    return 'customer';
  end if;
  return null;
end;
$$;

-- Resumen para el dashboard: cuántas tarjetas y clientes quedaron en pausa.
create or replace function public.plan_overage(p_business uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'paused_cards',
      (select count(*) from loyalty_cards where business_id = p_business and deleted_at is null)
      - (select count(*) from plan_allowed_cards(p_business)),
    'paused_customers',
      (select count(distinct cc.customer_id) from customer_cards cc join loyalty_cards lc on lc.id = cc.loyalty_card_id
        where lc.business_id = p_business and lc.deleted_at is null)
      - (select count(*) from plan_allowed_customers(p_business))
  )
$$;

-- Altas: una tarjeta en pausa no recibe clientes nuevos (aunque queden cupos de clientes).
create or replace function public.enforce_customer_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_max      int;
begin
  select b.id, p.max_customers into v_business, v_max
    from loyalty_cards lc
    join businesses b on b.id = lc.business_id
    join subscription_plans p on p.slug = b.plan
   where lc.id = new.loyalty_card_id;

  if not exists (select 1 from plan_allowed_cards(v_business) a where a = new.loyalty_card_id) then
    raise exception 'plan_card_paused' using errcode = 'P0001';
  end if;

  if v_max is null then return new; end if;

  perform pg_advisory_xact_lock(hashtextextended('plan_customers:' || v_business::text, 0));

  -- Quien ya es cliente del negocio no ocupa otro cupo al activar una segunda tarjeta.
  if exists (
    select 1 from customer_cards cc join loyalty_cards lc on lc.id = cc.loyalty_card_id
     where cc.customer_id = new.customer_id and lc.business_id = v_business and lc.deleted_at is null
  ) then
    return new;
  end if;

  if (select count(distinct cc.customer_id)
        from customer_cards cc join loyalty_cards lc on lc.id = cc.loyalty_card_id
       where lc.business_id = v_business and lc.deleted_at is null) >= v_max then
    raise exception 'plan_customer_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.plan_allowed_cards(uuid)     from public, anon, authenticated;
revoke execute on function public.plan_allowed_customers(uuid) from public, anon, authenticated;
revoke execute on function public.plan_stamp_block(uuid)       from public, anon, authenticated;
revoke execute on function public.plan_overage(uuid)           from public, anon, authenticated;
revoke execute on function public.enforce_customer_limit()     from public, anon, authenticated;
