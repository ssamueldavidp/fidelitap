-- Premios con límite por cliente y notificaciones silenciables por tienda.
--
-- 1. loyalty_cards.max_uses_per_customer (ya existía, no se aplicaba) = cuántos premios puede
--    canjear un cliente con esa tarjeta. null = la tarjeta se renueva siempre; 1 = una sola vez.
--    Al canjear el último premio permitido la tarjeta queda en 'claimed' (no se reinicia) y ya no
--    acepta sellos.
-- 2. customer_cards.notify_push: el cliente puede dejar de recibir notificaciones de esa tienda.

alter table public.customer_cards
  add column if not exists notify_push boolean not null default true;

create or replace function public.claim_reward(p_card_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_times_completed int;
  v_status          text;
  v_max_uses        int;
  v_new_status      text;
begin
  select cc.status, lc.max_uses_per_customer
    into v_status, v_max_uses
    from customer_cards cc
    join loyalty_cards lc on lc.id = cc.loyalty_card_id
   where cc.id = p_card_id
     for update of cc;

  if v_status is null then
    raise exception 'customer_card not found: %', p_card_id;
  end if;

  if v_status != 'ready_to_claim' then
    raise exception 'Card is not ready to claim. Current status: %', v_status;
  end if;

  update customer_cards
     set times_completed = times_completed + 1,
         -- Si ya canjeó todos los premios permitidos, la tarjeta se cierra llena (no se renueva).
         status = case
                    when v_max_uses is not null and times_completed + 1 >= v_max_uses then 'claimed'
                    else 'active'
                  end,
         current_stamps = case
                            when v_max_uses is not null and times_completed + 1 >= v_max_uses then current_stamps
                            else 0
                          end,
         updated_at = now()
   where id = p_card_id
  returning times_completed, status into v_times_completed, v_new_status;

  return jsonb_build_object(
    'times_completed', v_times_completed,
    'status',          v_new_status,
    'renewed',         v_new_status = 'active'
  );
end;
$$;

create or replace function public.add_stamp(p_card_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stamps_required int;
  v_new_stamps      int;
  v_times_completed int;
  v_is_complete     boolean := false;
  v_status          text;
begin
  select lc.stamps_required into v_stamps_required
    from customer_cards cc
    join loyalty_cards lc on cc.loyalty_card_id = lc.id
   where cc.id = p_card_id;

  if v_stamps_required is null then
    raise exception 'loyalty_card not found for customer_card: %', p_card_id;
  end if;

  -- Lock row to prevent concurrent double-completion
  perform id from customer_cards where id = p_card_id for update;

  select status, current_stamps, times_completed
    into v_status, v_new_stamps, v_times_completed
    from customer_cards where id = p_card_id;

  -- Premio pendiente, o tarjeta cerrada porque ya usó todos sus premios: no suma sellos.
  if v_status in ('ready_to_claim', 'claimed') then
    return jsonb_build_object(
      'current_stamps',  v_new_stamps,
      'is_complete',     v_status = 'ready_to_claim',
      'times_completed', v_times_completed,
      'status',          v_status
    );
  end if;

  update customer_cards
     set current_stamps = current_stamps + 1,
         status         = case when current_stamps + 1 >= v_stamps_required
                               then 'ready_to_claim' else status end,
         updated_at     = now()
   where id = p_card_id
  returning current_stamps, times_completed, status
    into v_new_stamps, v_times_completed, v_status;

  if not found then
    raise exception 'customer_card not found: %', p_card_id;
  end if;

  v_is_complete := (v_status = 'ready_to_claim');

  return jsonb_build_object(
    'current_stamps',  v_new_stamps,
    'is_complete',     v_is_complete,
    'times_completed', v_times_completed,
    'status',          v_status
  );
end;
$$;

-- create or replace conserva los permisos; se repiten por si la función se creó de nuevo.
revoke execute on function public.add_stamp(uuid)    from public, anon, authenticated;
revoke execute on function public.claim_reward(uuid) from public, anon, authenticated;

-- 3. La lista de clientes del negocio trae la tarjeta del cliente (para marcar el premio como
--    entregado desde Clientes), su estado y el límite de premios. Cambia las columnas que
--    devuelve, así que hay que borrarla y crearla de nuevo.
drop function if exists public.get_customers_list(uuid, text, uuid);

create function public.get_customers_list(
  p_business_id uuid,
  p_q text default null,
  p_card_id uuid default null
)
returns table(
  customer_id uuid,
  customer_name text,
  card_name text,
  loyalty_card_id uuid,
  current_stamps integer,
  stamps_required integer,
  times_completed integer,
  last_visit timestamp with time zone,
  customer_card_id uuid,
  status text,
  max_uses_per_customer integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  select
    c.id,
    c.name,
    lc.name,
    lc.id,
    cc.current_stamps,
    lc.stamps_required,
    cc.times_completed,
    max(se.created_at),
    cc.id,
    cc.status,
    lc.max_uses_per_customer
  from customers c
  join customer_cards cc on cc.customer_id = c.id
  join loyalty_cards lc  on cc.loyalty_card_id = lc.id
  left join stamp_events se on se.customer_card_id = cc.id
  where lc.business_id = p_business_id
    and lc.deleted_at is null
    and (p_q is null or c.name ilike '%' || p_q || '%')
    and (p_card_id is null or lc.id = p_card_id)
  group by c.id, c.name, lc.name, lc.id, cc.id, cc.current_stamps, lc.stamps_required,
           cc.times_completed, cc.status, lc.max_uses_per_customer
  -- Primero los que tienen el premio listo para entregar.
  order by (cc.status = 'ready_to_claim') desc, max(se.created_at) desc nulls last;
end;
$$;

revoke execute on function public.get_customers_list(uuid, text, uuid) from public, anon, authenticated;
grant  execute on function public.get_customers_list(uuid, text, uuid) to service_role;
