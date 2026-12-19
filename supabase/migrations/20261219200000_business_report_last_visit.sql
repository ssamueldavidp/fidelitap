-- get_business_report v2:
-- - La "última visita" (activos / en riesgo / inactivos) se calcula con los sellos reales
--   (stamp_events) en vez de customer_cards.last_stamp_at, que estaba vacío para la mayoría
--   de tarjetas y dejaba a casi todos como inactivos.
-- - El periodo son días calendario de Colombia contando hoy: "7 días" son 7 días, no 8.
-- Mismos permisos: solo service_role.

create or replace function public.get_business_report(p_business_id uuid, p_days int)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days      int := greatest(1, least(coalesce(p_days, 30), 365));
  v_tz        text := 'America/Bogota';
  v_now       timestamptz := now();
  -- El periodo son v_days días calendario en hora de Colombia, contando hoy (7 días = 7 barras).
  v_today     date := (now() at time zone 'America/Bogota')::date;
  v_from      timestamptz := ((v_today - (v_days - 1))::timestamp at time zone 'America/Bogota');
  v_prev_from timestamptz := ((v_today - (v_days * 2 - 1))::timestamp at time zone 'America/Bogota');
  v_result    jsonb;
begin
  with cards as (
    select lc.id, lc.name, lc.stamps_required, lc.is_active
    from loyalty_cards lc
    where lc.business_id = p_business_id and lc.deleted_at is null
  ),
  cc as (
    select c.* from customer_cards c join cards on cards.id = c.loyalty_card_id
  ),
  ev as (
    select se.type, se.created_at, cc.customer_id, cc.loyalty_card_id
    from stamp_events se
    join cc on cc.id = se.customer_card_id
    where se.business_id = p_business_id and se.created_at >= v_prev_from
  ),
  -- Primer registro de cada cliente en el negocio (para "clientes nuevos").
  first_seen as (
    select customer_id, min(created_at) as first_at from cc group by customer_id
  ),
  cur as (select * from ev where created_at >= v_from),
  prev as (select * from ev where created_at < v_from),
  -- Clientes que volvieron: sellaron en 2 días distintos o más dentro del periodo.
  visits as (
    select customer_id, count(distinct (created_at at time zone v_tz)::date) as visit_days
    from cur where type = 'stamp' group by customer_id
  ),
  prev_visits as (
    select customer_id, count(distinct (created_at at time zone v_tz)::date) as visit_days
    from prev where type = 'stamp' group by customer_id
  ),
  -- Última visita de cada cliente (cualquier tarjeta del negocio), según los sellos reales.
  -- customer_cards.last_stamp_at no sirve: solo existe desde hace poco y no todos los caminos
  -- de sellado lo llenan. Si nunca selló, cuenta desde que activó la tarjeta.
  last_visit as (
    select cc.customer_id,
           greatest(max(cc.created_at), coalesce(max(se.created_at), '-infinity'::timestamptz)) as last_at
    from cc
    left join stamp_events se on se.customer_card_id = cc.id and se.type = 'stamp'
    group by cc.customer_id
  )
  select jsonb_build_object(
    'days', v_days,
    'generated_at', v_now,
    'summary', jsonb_build_object(
      'stamps',          (select count(*) from cur where type = 'stamp'),
      'rewards',         (select count(*) from cur where type = 'reward_claimed'),
      'new_customers',   (select count(*) from first_seen where first_at >= v_from),
      'active_customers',(select count(*) from visits),
      'returning_customers', (select count(*) from visits where visit_days >= 2),
      'total_customers', (select count(*) from first_seen),
      'avg_visits',      coalesce((select round(avg(visit_days)::numeric, 1) from visits), 0)
    ),
    'previous', jsonb_build_object(
      'stamps',          (select count(*) from prev where type = 'stamp'),
      'rewards',         (select count(*) from prev where type = 'reward_claimed'),
      'new_customers',   (select count(*) from first_seen where first_at >= v_prev_from and first_at < v_from),
      'active_customers',(select count(*) from prev_visits),
      'returning_customers', (select count(*) from prev_visits where visit_days >= 2)
    ),
    -- Segmentos por última visita: activos ≤30 días, en riesgo 31–60, inactivos >60.
    'segments', jsonb_build_object(
      'active',   (select count(*) from last_visit where last_at >= v_now - interval '30 days'),
      'at_risk',  (select count(*) from last_visit where last_at < v_now - interval '30 days' and last_at >= v_now - interval '60 days'),
      'inactive', (select count(*) from last_visit where last_at < v_now - interval '60 days')
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('date', d::date, 'stamps', coalesce(s.n, 0), 'rewards', coalesce(r.n, 0), 'new_customers', coalesce(nc.n, 0)) order by d)
      from generate_series((v_today - (v_days - 1))::timestamp, v_today::timestamp, interval '1 day') d
      left join (select (created_at at time zone v_tz)::date k, count(*) n from cur where type = 'stamp' group by 1) s on s.k = d::date
      left join (select (created_at at time zone v_tz)::date k, count(*) n from cur where type = 'reward_claimed' group by 1) r on r.k = d::date
      left join (select (first_at at time zone v_tz)::date k, count(*) n from first_seen where first_at >= v_from group by 1) nc on nc.k = d::date
    ), '[]'::jsonb),
    -- 0 = domingo … 6 = sábado
    'by_weekday', coalesce((
      select jsonb_agg(jsonb_build_object('dow', g, 'stamps', coalesce(x.n, 0)) order by g)
      from generate_series(0, 6) g
      left join (select extract(dow from created_at at time zone v_tz)::int k, count(*) n from cur where type = 'stamp' group by 1) x on x.k = g
    ), '[]'::jsonb),
    'by_hour', coalesce((
      select jsonb_agg(jsonb_build_object('hour', g, 'stamps', coalesce(x.n, 0)) order by g)
      from generate_series(0, 23) g
      left join (select extract(hour from created_at at time zone v_tz)::int k, count(*) n from cur where type = 'stamp' group by 1) x on x.k = g
    ), '[]'::jsonb),
    'by_card', coalesce((
      select jsonb_agg(row_to_json(t)::jsonb order by t.stamps desc, t.name)
      from (
        select
          cards.id, cards.name, cards.stamps_required, cards.is_active,
          (select count(*) from cc where cc.loyalty_card_id = cards.id) as customers,
          (select count(*) from cur where cur.loyalty_card_id = cards.id and cur.type = 'stamp') as stamps,
          (select count(*) from cur where cur.loyalty_card_id = cards.id and cur.type = 'reward_claimed') as rewards,
          (select count(*) from cc where cc.loyalty_card_id = cards.id and cc.status = 'ready_to_claim') as ready_to_claim,
          (select count(*) from cc where cc.loyalty_card_id = cards.id and cc.status = 'active'
             and cards.stamps_required - cc.current_stamps between 1 and 2) as near_reward,
          coalesce((select round(avg(least(cc.current_stamps, cards.stamps_required)::numeric * 100 / cards.stamps_required))
             from cc where cc.loyalty_card_id = cards.id and cc.status = 'active'), 0) as avg_progress_pct
        from cards
      ) t
    ), '[]'::jsonb),
    -- Progreso de las tarjetas activas hacia el premio.
    'progress', jsonb_build_object(
      'p0_25',   (select count(*) from cc join cards on cards.id = cc.loyalty_card_id where cc.status = 'active' and cc.current_stamps * 4 <  cards.stamps_required),
      'p25_50',  (select count(*) from cc join cards on cards.id = cc.loyalty_card_id where cc.status = 'active' and cc.current_stamps * 4 >= cards.stamps_required and cc.current_stamps * 2 < cards.stamps_required),
      'p50_75',  (select count(*) from cc join cards on cards.id = cc.loyalty_card_id where cc.status = 'active' and cc.current_stamps * 2 >= cards.stamps_required and cc.current_stamps * 4 < cards.stamps_required * 3),
      'p75_100', (select count(*) from cc join cards on cards.id = cc.loyalty_card_id where cc.status = 'active' and cc.current_stamps * 4 >= cards.stamps_required * 3),
      'ready',   (select count(*) from cc where cc.status = 'ready_to_claim'),
      'closed',  (select count(*) from cc where cc.status = 'claimed')
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_business_report(uuid, int) from public, anon, authenticated;
grant execute on function public.get_business_report(uuid, int) to service_role;
