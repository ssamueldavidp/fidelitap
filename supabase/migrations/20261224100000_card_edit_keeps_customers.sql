-- Editar una tarjeta no debe dejar bloqueados a los clientes que ya la tienen:
--   · Si bajan los sellos requeridos, quien ya los alcanzó queda con el premio listo (antes tenía que
--     volver a comprar para que el siguiente sello lo completara).
--   · Si se amplía o se quita el límite de premios por cliente, las tarjetas cerradas por ese límite
--     vuelven a empezar (antes quedaban cerradas para siempre).
-- Va en la base para que valga igual desde la web y desde la app.

create or replace function public.sync_customer_cards_on_edit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.stamps_required < old.stamps_required then
    update customer_cards
       set status = 'ready_to_claim', updated_at = now()
     where loyalty_card_id = new.id
       and status = 'active'
       and current_stamps >= new.stamps_required;
  end if;

  if new.max_uses_per_customer is distinct from old.max_uses_per_customer then
    update customer_cards
       set status = 'active', current_stamps = 0, near_completion_notified_at = null, updated_at = now()
     where loyalty_card_id = new.id
       and status = 'claimed'
       and (new.max_uses_per_customer is null or times_completed < new.max_uses_per_customer);
  end if;
  return new;
end;
$$;

revoke execute on function public.sync_customer_cards_on_edit() from public, anon, authenticated;

drop trigger if exists loyalty_cards_sync_customers on public.loyalty_cards;
create trigger loyalty_cards_sync_customers
  after update of stamps_required, max_uses_per_customer on public.loyalty_cards
  for each row execute function public.sync_customer_cards_on_edit();

-- Clientes que ya quedaron bloqueados por una edición anterior.
update customer_cards cc
   set status = 'ready_to_claim', updated_at = now()
  from loyalty_cards lc
 where lc.id = cc.loyalty_card_id and lc.deleted_at is null
   and cc.status = 'active' and cc.current_stamps >= lc.stamps_required;

update customer_cards cc
   set status = 'active', current_stamps = 0, near_completion_notified_at = null, updated_at = now()
  from loyalty_cards lc
 where lc.id = cc.loyalty_card_id and lc.deleted_at is null
   and cc.status = 'claimed'
   and (lc.max_uses_per_customer is null or cc.times_completed < lc.max_uses_per_customer);
