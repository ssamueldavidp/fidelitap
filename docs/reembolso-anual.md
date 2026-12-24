# Reembolso del pago anual (excepciones, por soporte)

**La regla vigente ya no es un reembolso:** el plan anual empieza con **5 días de prueba gratis**
(Términos, sección 3, "Pago anual"; `src/lib/subscriptions/trial.ts`). MercadoPago cobra el año
al quinto día y, si el negocio cancela antes desde Ajustes → Suscripción, no se le cobra nada.
Después del cobro no hay reembolso.

Esta guía queda para **excepciones** que decidas atender (un cobro por error, un reclamo).
El script revisa si el último cobro anual está dentro de 5 días hábiles; si quieres
reembolsar fuera de ese plazo, hazlo desde los paneles (abajo). El botón automático sigue hecho
pero apagado (`SELF_SERVICE_REFUND` en `src/lib/subscriptions/refund.ts`).

## Cuando llega un correo pidiendo el reembolso

1. **Verifica quién escribe.** El correo debe venir del correo de la cuenta del negocio. Si no,
   responde pidiendo que escriba desde ese correo.

2. **Revisa si aplica** (no cambia nada):

   ```bash
   node --env-file=.env.production.local --import tsx scripts/refund-annual.ts correo@negocio.com --escribio=AAAA-MM-DD
   ```

   `--escribio` es la fecha en que llegó el correo. Dice si aplica, el monto y hasta cuándo
   era el plazo.

3. **Hazlo**: el mismo comando con `--confirmar`. Cancela la renovación en MercadoPago,
   devuelve el último cobro anual completo, pasa la cuenta a Gratis y lo deja en el historial
   de pagos como "Reembolso". Si MercadoPago falla, el negocio conserva su plan y puedes
   repetir el comando: MercadoPago nunca devuelve dos veces el mismo cobro.

4. **Responde al negocio**: "Listo, cancelamos tu plan anual y Mercado Pago te devolverá
   $X al mismo medio de pago. Puede tardar unos días en verse, según tu banco."

`.env.production.local` (no se sube a git) necesita `NEXT_PUBLIC_SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` y `MP_ACCESS_TOKEN` de producción. El script imprime al
comienzo a qué base y a qué MercadoPago (PRUEBA o REAL) se conecta.

## Si prefieres hacerlo desde los paneles (sin el script)

1. MercadoPago → Suscripciones: cancela la suscripción del negocio.
2. MercadoPago → Actividad: busca el cobro anual → **Devolver dinero** → total.
3. Supabase (producción) → tabla `businesses`: en el negocio pon `plan = free`,
   `subscription_status = canceled`.

Si no se hace el paso 3, el negocio sigue con su plan pago hasta fin de año aunque se le
haya devuelto la plata.

## Para encender el botón automático

Cambia `SELF_SERVICE_REFUND` a `true` en `src/lib/subscriptions/refund.ts`. La lógica, la
ruta (`POST /api/subscriptions/refund`) y las pruebas (`pnpm test:refund`) ya están.
