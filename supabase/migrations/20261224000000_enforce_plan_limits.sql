-- Los límites de cada plan se hacen cumplir en la base, no solo en la app.
--
-- Antes el servidor contaba y luego insertaba en dos pasos: con peticiones simultáneas entraban más
-- tarjetas o clientes de los permitidos, y un dueño podía insertar tarjetas directo con su sesión.
-- También add_stamp comprobaba el tiempo de espera fuera de la transacción: varios escaneos a la vez
-- sumaban varios sellos.
--
-- Compatible en ambos sentidos: el código anterior funciona con esta migración y el nuevo sin ella.
-- Es idempotente.

-- ============================================================
-- 1. Límites por plan (mismos valores que src/lib/plan-limits.ts; lo comprueba e2e/limits.mjs)
-- ============================================================
-- 'basic' había quedado en 1 tarjeta por una migración vieja; el plan ofrece 3.
update public.subscription_plans p
   set max_loyalty_cards = v.cards, max_customers = v.customers
  from (values ('free', 1, 20), ('basic', 3, 500), ('pro', 10, 2000), ('premium', null::int, null::int))
       as v(slug, cards, customers)
 where p.slug = v.slug;

-- ============================================================
-- 2. Tarjetas por negocio
-- ============================================================
create or replace function public.enforce_card_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_max int;
begin
  if new.deleted_at is not null then return new; end if;
  -- En UPDATE solo importa si la tarjeta vuelve a contar (se restaura o cambia de negocio).
  if tg_op = 'UPDATE' and old.deleted_at is null and old.business_id = new.business_id then
    return new;
  end if;

  select p.max_loyalty_cards into v_max
    from businesses b join subscription_plans p on p.slug = b.plan
   where b.id = new.business_id;
  if v_max is null then return new; end if;

  -- Una alta a la vez por negocio: el conteo siguiente ya ve las anteriores.
  perform pg_advisory_xact_lock(hashtextextended('plan_cards:' || new.business_id::text, 0));

  if (select count(*) from loyalty_cards
       where business_id = new.business_id and deleted_at is null and id <> new.id) >= v_max then
    raise exception 'plan_card_limit' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists loyalty_cards_plan_limit on public.loyalty_cards;
create trigger loyalty_cards_plan_limit
  before insert or update of deleted_at, business_id on public.loyalty_cards
  for each row execute function public.enforce_card_limit();

-- ============================================================
-- 3. Clientes por negocio (personas distintas con alguna tarjeta no borrada)
-- ============================================================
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

drop trigger if exists customer_cards_plan_limit on public.customer_cards;
create trigger customer_cards_plan_limit
  before insert on public.customer_cards
  for each row execute function public.enforce_customer_limit();

revoke execute on function public.enforce_card_limit()     from public, anon, authenticated;
revoke execute on function public.enforce_customer_limit() from public, anon, authenticated;

-- ============================================================
-- 4. add_stamp: tiempo de espera dentro del bloqueo de la fila
-- ============================================================
-- Devuelve además 'added' (si de verdad sumó un sello) y 'cooldown_left' (segundos que faltan).
create or replace function public.add_stamp(p_card_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stamps_required int;
  v_cooldown        int;
  v_new_stamps      int;
  v_times_completed int;
  v_status          text;
  v_last            timestamptz;
  v_left            int := 0;
begin
  select lc.stamps_required, coalesce(b.stamp_cooldown_seconds, 0) into v_stamps_required, v_cooldown
    from customer_cards cc
    join loyalty_cards lc on cc.loyalty_card_id = lc.id
    join businesses b on b.id = lc.business_id
   where cc.id = p_card_id;

  if v_stamps_required is null then
    raise exception 'loyalty_card not found for customer_card: %', p_card_id;
  end if;

  -- Bloquea la fila: los escaneos simultáneos de la misma tarjeta pasan de uno en uno.
  select status, current_stamps, times_completed, last_stamp_at
    into v_status, v_new_stamps, v_times_completed, v_last
    from customer_cards where id = p_card_id for update;

  if v_last is not null and v_cooldown > 0 then
    v_left := greatest(0, ceil(v_cooldown - extract(epoch from (clock_timestamp() - v_last))))::int;
  end if;

  -- Premio pendiente, tarjeta cerrada o dentro del tiempo de espera: no suma sellos.
  if v_status in ('ready_to_claim', 'claimed') or v_left > 0 then
    return jsonb_build_object(
      'current_stamps',  v_new_stamps,
      'is_complete',     v_status = 'ready_to_claim',
      'times_completed', v_times_completed,
      'status',          v_status,
      'added',           false,
      'cooldown_left',   case when v_status = 'active' then v_left else 0 end
    );
  end if;

  update customer_cards
     set current_stamps = current_stamps + 1,
         status         = case when current_stamps + 1 >= v_stamps_required
                               then 'ready_to_claim' else status end,
         last_stamp_at  = clock_timestamp(),
         updated_at     = now()
   where id = p_card_id
  returning current_stamps, times_completed, status
    into v_new_stamps, v_times_completed, v_status;

  return jsonb_build_object(
    'current_stamps',  v_new_stamps,
    'is_complete',     v_status = 'ready_to_claim',
    'times_completed', v_times_completed,
    'status',          v_status,
    'added',           true,
    'cooldown_left',   0
  );
end;
$$;

revoke execute on function public.add_stamp(uuid) from public, anon, authenticated;
