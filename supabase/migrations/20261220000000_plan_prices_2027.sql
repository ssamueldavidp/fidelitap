-- Precios y límites de clientes de los planes (dic 2026). La tabla es de
-- referencia: el cobro usa src/lib/mercadopago.ts y los límites
-- src/lib/plan-limits.ts. Idempotente.
update public.subscription_plans set price_cop = 29900,  max_customers = 1000 where slug = 'basic';
update public.subscription_plans set price_cop = 59900,  max_customers = 3000 where slug = 'pro';
update public.subscription_plans set price_cop = 119900                       where slug = 'premium';
