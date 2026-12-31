# Fidelitap — Contexto del Proyecto para Claude Code

## Qué es este proyecto

Fidelitap es una plataforma SaaS de tarjetas de fidelización digitales para negocios pequeños en Colombia. Los negocios crean tarjetas de sellos digitales; los clientes las activan escaneando un QR, acumulan sellos cada visita, y reclaman premios al completarlos. Las tarjetas se guardan en Apple Wallet y Google Wallet.

**Stack:** Next.js 14 App Router · Supabase (local Docker en 54321) · TypeScript · Tailwind · pnpm · satori + @resvg/resvg-js (poster PNG) · passkit-generator (Apple Wallet) · mercadopago SDK (pagos)

---

## Cómo correr el proyecto

```bash
# 1. Supabase local
pnpm supabase start

# 2. Next.js dev server
pnpm dev

# 3. ngrok (para probar en iPhone / webhooks de MercadoPago)
ngrok http 3000
```

El ngrok URL debe coincidir con `NEXT_PUBLIC_APP_URL` en `.env.local`.

### Smoke test end-to-end

```bash
pnpm test:e2e
```

Recorre con Playwright (Chromium headless) las páginas principales autenticado + público, y falla si hay errores de consola/página o si alguna ruta no carga. Requiere Supabase y `pnpm dev` corriendo, y una cuenta de prueba con plan Pro/Premium (`pagopro@correo.com` por defecto — configurable con `E2E_TEST_EMAIL`/`E2E_TEST_PASSWORD`/`E2E_TEST_CARD_SLUG`/`E2E_BASE_URL`). Capturas en `e2e/screenshots/` (no se commitean).

`pnpm test:plans` (`e2e/plans.mjs`) prueba contra la API que cada plan da y limita lo que promete: tarjetas por plan, campañas push y geofencing solo Pro+, Tiendas cercanas, límite de 20 clientes en Gratis y la baja automática a Gratis del cron. Usa las cuentas del seed y **modifica la base local**: correr después del smoke y con `pnpm supabase db reset` antes.

`pnpm test:limits` (`e2e/limits.mjs`) llena negocios hasta el tope real de cada plan (20, 500, 2.000 y 2.500 en Premium) y lanza peticiones simultáneas: límites, sellos y canjes duplicados, paneles con miles de clientes y bajada de plan. Crea sus propios negocios (no necesita reset), solo corre contra Supabase local y pide `SUPABASE_JWT_SECRET` en `.env.local` (`JWT_SECRET` de `pnpm supabase status -o env`).

`pnpm test:cards` (`e2e/cards.mjs`) recorre la vida de una tarjeta en cada plan (crear, editar, activar, sellar, premio, renovar, pausar, vencer, eliminar), comprueba que editarla no bloquee a los clientes que ya la tienen y crea/edita una desde el editor web. Mismos requisitos que `test:limits`; `E2E_ONLY=texto` repite solo las pruebas cuyo nombre lo contiene y `E2E_CHROMIUM` indica otro navegador.

---

## Variables de entorno requeridas (.env.local)

Todas las credenciales están en `.env.local` y NUNCA se commitean. Variables clave:

| Variable | Descripción |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL local Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon key Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (solo server) |
| `NEXT_PUBLIC_APP_URL` | URL pública (ngrok o producción) |
| `MP_ACCESS_TOKEN` | MercadoPago access token |
| `MP_SANDBOX_PAYER_EMAIL` | Solo pruebas: correo del comprador de prueba para el PreApproval |
| `MP_PUBLIC_KEY` | MercadoPago public key |
| `RESEND_API_KEY` | Resend para emails |
| `APPLE_PASS_*` | Certificados Apple Wallet |
| `GOOGLE_SERVICE_ACCOUNT_*` | Credenciales Google Wallet |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account Firebase Admin para envío FCM (geofencing + push móvil) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web Push (suscripciones, campañas, recordatorios) |
| `TURNSTILE_SECRET_KEY` / `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile (anti-bots en registro y envío de códigos). Sin ellas queda desactivado |
| `CRON_SECRET` | Autoriza los endpoints de cron de push (`/api/push/campaigns/dispatch`, `/api/push/jobs/reengagement`). También va como secreto del repo en GitHub: `.github/workflows/push-dispatch.yml` envía las campañas programadas cada 10 min (Vercel Hobby solo permite crons diarios) |

---

## Estructura del proyecto

```
src/
├── app/
│   ├── (auth)/           # login, register
│   ├── (dashboard)/      # cards, customers, poster, scanner, settings
│   ├── api/              # poster, subscriptions, wallet, webhooks, push
│   ├── c/[slug]/         # página pública de activación de tarjeta
│   └── wallet/           # landing wallet del cliente
├── components/
│   ├── cards/            # card-editor, card-widget, wallet-preview
│   ├── dashboard/        # sidebar, logout-button
│   └── push/             # push-opt-in.tsx — UI de suscripción Web Push
├── lib/
│   ├── supabase/         # server.ts, admin.ts, service.ts (todos server-only)
│   ├── mercadopago.ts    # server-only; createSubscriptionLink(), cancelMpSubscription(), verifyMpSignature()
│   ├── storage-url.ts    # resolveStorageUrl() — reescribe localhost:54321 → ngrok
│   ├── wallet/           # apple.ts, google.ts, apns.ts, hmac.ts
│   ├── email/            # send-business-welcome, send-customer-welcome, send-card-complete
│   ├── poster/           # template.tsx (satori JSX) + fonts/*.woff (Inter)
│   ├── plan-limits.ts    # límites por plan
│   └── push/             # eligibility.ts, send.ts — envío Web Push server-only
└── types/
    └── database.ts       # generado con `pnpm supabase gen types typescript --local`
                          # NUNCA editar a mano — regenerar tras cada migración
```

---

## Planes y límites

| Plan | Mensual COP | Anual COP (paga 11, usa 12) | maxCustomers | maxCards |
|---|---|---|---|---|
| free | 0 | — | 20 | 1 |
| basic | 49.900 | 549.000 | 500 | 3 |
| pro | 99.900 | 1.099.000 | 2.000 | 10 |
| premium | 179.900 | 1.979.000 | ilimitado | ilimitado |

Fuente de verdad: `src/lib/plan-limits.ts` (límites), `src/lib/plan-features.ts` (qué incluye cada plan — lo usan el registro web, la pestaña de suscripción y `/api/mobile/settings`) y `src/lib/plan-pricing.ts` (precios mensual y anual; sin `server-only`, lo usan la landing, el registro, Ajustes y `src/lib/mercadopago.ts`). El plan se activa vía webhook de MercadoPago cuando la suscripción queda autorizada y se renueva con cada cobro mensual aprobado. `external_reference` format: `${businessId}:${planSlug}` (mensual) o `${businessId}:${planSlug}:annual` (anual: PreApproval con `frequency: 12`, fecha de corte a 365 días). La periodicidad vigente no se guarda en la base: Ajustes la deduce del monto del último cobro (`billingFromAmount`) y `POST /api/subscriptions/create` la lee de MercadoPago para permitir pasar de mensual a anual en el mismo plan.

**Los límites también se aplican en la base** (migración `20261224000000_enforce_plan_limits.sql`): triggers en `loyalty_cards` y `customer_cards` leen `subscription_plans` y rechazan con `plan_card_limit` / `plan_customer_limit`. Si cambia un límite hay que cambiarlo en `plan-limits.ts` **y** en `subscription_plans` (lo comprueba `pnpm test:limits`). Los clientes se cuentan con `countBusinessCustomers()` (`src/lib/customer-limit.ts`): personas distintas con tarjetas no eliminadas. Quien cancela (`pending_cancel`) conserva sus funciones Pro hasta la fecha de corte (`isPushEligible`).

**Bajada a Gratis:** no se borra nada. Si el negocio tiene más clientes que el tope del plan, solo sellan los más antiguos (orden de su primera tarjeta, `isCustomerPaused()` en `src/lib/customer-limit.ts`); el resto queda en pausa hasta que vuelva a pagar. **Prueba del anual:** 5 días sin cobro (`free_trial` del PreApproval), una vez por negocio (`annual_trial_started` en `payment_events`). **Avisos por correo** (`src/lib/subscriptions/notices.ts`, plantilla `billing-notice`): cobro fallido (webhook), "mañana pasas a Gratis" y "tu plan termina en 3 días" (cron diario de downgrade) y "pasaste a Gratis"; cada uno se registra como `notice_<tipo>` y no se repite en 5 días.

**Funciones exclusivas Pro/Premium:** notificaciones Web Push (campañas, recordatorio de re-engagement a 14 días, aviso de progreso de sellos); geofencing de proximidad (app móvil); aparecer en el directorio "Tiendas cercanas" (app móvil y página pública `/tiendas` en la web; misma consulta en `src/lib/directory.ts`).

---

## Flujo de pagos (MercadoPago)

- SDK: `mercadopago` npm package
- API usada: **Suscripciones (PreApproval)**: cobro mensual **automático** hasta que el cliente cancele. Ya NO se usa Checkout Pro (pago único): el cobro único obligaba a pagar a mano cada mes.
- Crear: `createSubscriptionLink()` en `src/lib/mercadopago.ts` crea el PreApproval en estado `pending` y devuelve el `init_point` donde el negocio autoriza el cobro. Lo usan el registro web y `POST /api/subscriptions/create`.
- Webhook (`/api/webhooks/mercadopago`): `subscription_preapproval` (autorizada → activa plan; cancelada → `pending_cancel`; pausada → `past_due`), `subscription_authorized_payment` (cada cobro mensual: aprobado extiende `subscription_end_date` = fecha de corte; rechazado → `past_due`) y `payment` (pagos sueltos / respaldo). La lógica de estados vive en `src/lib/subscriptions/apply.ts` y se prueba con `pnpm test:subscriptions`.
- En el panel de MercadoPago → Webhooks hay que marcar **Pagos** y **Planes y suscripciones**.
- Cancelar (`POST /api/subscriptions/cancel`): primero cancela el PreApproval en MercadoPago (deja de cobrar), luego marca `pending_cancel`; el plan sigue hasta `subscription_end_date` y el cron `/api/subscriptions/jobs/downgrade-expired` (header `x-cron-secret` o `Authorization: Bearer`, que es lo que envía Vercel Cron; los crons están en `vercel.json`) lo pasa a Free. Si no se cancela antes de la fecha de corte, se renueva. Cobros fallidos (`past_due`): 3 días de gracia antes de bajar a Free.
- Cambio de plan = nueva suscripción; al autorizarse, la anterior se cancela sola.
- Política visible al usuario: `/terms#suscripciones` (borrador, requiere revisión legal) y avisos en el registro y en Ajustes → Suscripción.
- Sandbox: las credenciales `APP_USR-` de esta app pertenecen a un **usuario de prueba** (vendedor); MercadoPago exige que el pagador también lo sea. Usa `MP_SANDBOX_PAYER_EMAIL` (correo `test_user_...@testuser.com` del comprador de prueba) para sobrescribir el correo del pagador solo en pruebas. En el checkout hay que entrar con el **comprador** de prueba, no con el vendedor ni con tu cuenta real. Tarjetas de prueba: panel → Tarjetas de prueba.
- Credenciales: app **Fidelitap** (no "Nuestra misión").

---

## Patrones críticos — leer antes de tocar código

### `resolveStorageUrl(url)`
Todas las imágenes de Supabase Storage se pasan por `resolveStorageUrl()` antes de renderizar. Esto reescribe `http://127.0.0.1:54321` → `NEXT_PUBLIC_APP_URL` para que funcionen en iPhone vía ngrok.

```ts
import { resolveStorageUrl } from '@/lib/storage-url'
const src = resolveStorageUrl(design.logo_url)
```

### `server-only` en libs sensibles
Los siguientes archivos tienen `import 'server-only'` — NUNCA importarlos en Client Components:
- `src/lib/mercadopago.ts`
- `src/lib/supabase/admin.ts`
- `src/lib/supabase/service.ts`
- `src/lib/supabase/server.ts`
- `src/lib/wallet/google.ts`
- `src/lib/wallet/apple.ts`

### Soft-delete en loyalty_cards
Toda query a `loyalty_cards` debe incluir `.is('deleted_at', null)`. El proyecto usa soft-delete.

### `customer_cards` — anti-fraude
Un email = una tarjeta por negocio. Si el cliente ya tiene tarjeta, `activateCardAction` devuelve la existente (`alreadyHadCard: true`). Activar y recuperar tarjeta exigen un código de 6 dígitos enviado al correo (`src/lib/email-otp.ts`, OTP de Supabase Auth), tanto en la web como en la app — antes la recuperación entregaba el token del Wallet a cualquiera que supiera el email.

### `addStampAction` (scanner/actions.ts)
Punto de entrada cuando el negocio sella una tarjeta. Al terminar dispara en paralelo:
1. APNS push (actualización Apple Wallet pass)
2. Google Wallet stamp update
3. Email de completado (si `isComplete`)
4. Web Push notification al cliente si está cerca de su premio (umbral configurable por tarjeta, Pro/Premium)

El tiempo de espera entre sellos se comprueba dentro de `add_stamp` con la fila bloqueada; si devuelve `added: false` no se registra el sello ni se avisa al cliente. Una tarjeta eliminada no suma sellos, pero sí deja entregar un premio ya completo.

### Tipos de base de datos
**NUNCA** escribir `src/types/database.ts` a mano. Regenerar siempre con:
```bash
pnpm supabase gen types typescript --local > src/types/database.ts
```
Luego restaurar los tipos custom al final del archivo: `CardDesignConfig`, `LoyaltyCard`, `PlanSlug`, etc.

---

## Funcionalidades implementadas

- [x] Auth (registro + login + logout)
- [x] Selección de plan en registro + redirect a MercadoPago
- [x] Webhook MercadoPago → activa plan en DB
- [x] Dashboard: crear/editar tarjetas con logo e imagen de fondo
- [x] Card editor con preview en vivo
- [x] Página pública `/c/[slug]` — activación de tarjeta
  - Campos: nombre, email, teléfono (opcional)
  - Consentimiento datos (Ley 1581 de 2012) — obligatorio
  - Consentimiento marketing — opcional
  - Aviso anti-fraude
  - Recuperación de tarjeta por email
- [x] Apple Wallet (PKPass) y Google Wallet integration
- [x] Scanner QR — agrega sellos, cooldown configurable
- [x] Emails transaccionales (bienvenida negocio, bienvenida cliente, premio completado)
- [x] Poster/plantilla editable — PNG y PDF descargable con satori
- [x] Sección de suscripción en settings
- [x] Web Push Notifications (Pro/Premium): opt-in en success-screen de activación, aviso de progreso de sellos, recordatorio de re-engagement a 14 días (cron), panel de campañas manuales en dashboard (envío inmediato/programado/cancelable)
- [x] Documentos legales (borrador — requieren revisión legal antes de producción): `/legal` (índice), `/privacy` (política de tratamiento de datos, Ley 1581 + Decreto 1377), `/aviso-privacidad`, `/terms`, `/encargo-datos` (acuerdo con negocios: el negocio es responsable y FideliTap encargado de los datos de sus clientes), `/cookies`, `/eliminar-cuenta`. Marco común en `src/components/legal/legal-page.tsx`. Razón social, NIT, dirección, correo y fecha se editan en un solo lugar: `src/lib/legal.ts` (`LEGAL_DOCS` lista los documentos)
- [x] Eliminar cuenta (exigido por App Store 5.1.1(v), Google Play y Ley 1581): web en Ajustes → Cuenta → Zona de peligro, app en Perfil/Ajustes, `DELETE /api/mobile/account` (`{confirm:"ELIMINAR"}`), página pública `/eliminar-cuenta` (URL que pide Play Console). Lógica en `src/lib/account-deletion.ts`: cancela el PreApproval de MercadoPago (si falla y sigue cobrando, aborta), borra imágenes, `stamp_events` (sin cascade), el negocio/cliente y el usuario de Auth
- [x] La app NO enlaza a pagar/gestionar plan (Apple 3.1.1 / Google Play Payments): el plan se gestiona solo en la web
- [x] **App móvil Flutter** — dueño y cliente en una sola app
  - Auth Supabase anónimo (cliente) + email/password (dueño). Dueño solo puede iniciar sesión desde la app (el registro es web-only); un cliente puede registrarse en la app con o sin tener ya un código de tarjeta (`/auth/customer` → escanear QR o crear cuenta y agregar una tarjeta después)
  - Validación de correos temporales/desechables en todo registro (web negocio, activación pública, y ambos flujos de registro de cliente en la app) — ver `src/lib/validations/disposable-email-domains.ts`
  - Dueño: dashboard, crear/editar tarjetas con logo upload, multi-nivel de premios, scanner QR, categoría del negocio
  - Dueño Pro+: campañas push desde la app (`/api/mobile/campaigns`, misma lógica que la web en `src/lib/push/campaigns.ts`); fijar ubicación GPS del negocio desde Ajustes
  - Cliente: el registro (con o sin tarjeta) verifica el correo con un código (`ensureVerifiedEmail`); `/api/mobile/customer/register` y `/api/mobile/activate` exigen que el correo de la sesión esté confirmado y coincida con el del formulario
  - Cliente: recuperar cuenta en dispositivo nuevo con código OTP por correo (`/auth/customer` → recuperar; `POST /api/mobile/customer/claim` exige correo verificado — a diferencia de la recuperación web, que solo pide el email)
  - Cliente: lista de tarjetas con progreso de sellos (multi-nivel), botón Agregar a Wallet, pestaña **Tiendas cercanas** (directorio Pro+, filtro por categoría, ubicación actual o búsqueda por ciudad)
  - Tarjetas avanzadas: `card_rewards` (multi-nivel), `logo_url`, `expires_at`, `max_uses_per_customer`, preview en vivo
  - **Multinivel APAGADO por ahora** (24 dic 2026): `MULTI_LEVEL_ENABLED` en `src/lib/card-levels.ts` y `multiLevelRewardsEnabled` en `mobile/lib/core/features.dart` (deben coincidir). Los `card_rewards` guardados no se borran; no se muestran ni se editan, y Wallet usa solo `benefit_description`.
  - Push FCM (Firebase): registro de token, notificaciones locales
  - Geofencing (Pro+): notificación FCM cuando el cliente entra al radio del negocio; dueño configura radio, mensaje y horario silencioso desde la app
  - Wallet live updates (Basic+): APNs push silencioso + Google Wallet PATCH en cada sello; gate de plan (free no recibe updates)
  - APK debug disponible: `mobile/build/app/outputs/flutter-apk/app-debug.apk`

---

## Learnings críticos (no romper)

- Supabase devuelve **máximo 1.000 filas** por consulta sin avisar, y un `.in(...)` con cientos de ids falla por URL demasiado larga. Para contar usar `count: 'exact', head: true`; para listar, `fetchAll()`; para listas de ids, `chunk()` (`src/lib/supabase/fetch-all.ts`). Por no hacerlo, el tope de Pro no se aplicaba y las campañas a más de unos cientos de clientes salían "enviadas" a 0.

- Una consulta que falla devuelve `data: null` igual que una sin filas: revisar `error` antes de redirigir. Las páginas del panel usan `handleMissingBusiness(error)` (`src/lib/supabase/missing-business.ts`); por no hacerlo, un corte de un instante mandaba a dueños con negocio a `/onboarding`. Los clientes de Supabase repiten una vez las lecturas con 502/503/504 (`supabaseFetch`), nunca las escrituras.
- `@resvg/resvg-js` requiere `experimental.serverComponentsExternalPackages: ['@resvg/resvg-js']` en `next.config.mjs`. Sin esto webpack no puede bundlear el binario nativo y falla en producción silenciosamente.
- Todas las queries de `loyalty_cards` deben incluir `.is('deleted_at', null)`. El proyecto usa soft-delete.
- `wallet-preview.tsx` es Client Component (`'use client'`) — CRÍTICO. Si se quita, los `onError` de imágenes fallan con "Event handlers cannot be passed to Client Component props".
- `publicaciones` / fotos en DB son `TEXT[]`, no `foto_url` string.
- `documentos.categoria` usa title-case exacto: `'Reglamento'`, `'Actas'`, `'Finanzas'`.
- Flutter `FileOptions` requiere import explícito — no se resuelve transitivamente.
- MercadoPago: el PreApproval exige `payer_email`; en sandbox debe ser el de un usuario de prueba (si no: "Both payer and collector must be real or test users"). Ver `MP_SANDBOX_PAYER_EMAIL`.
- MercadoPago sandbox: hay que pagar logueado como el comprador de prueba; con el vendedor de prueba o tu cuenta real sale "Una de las partes con la que intentas hacer el pago es de prueba".
- `satori` (poster) exige `display: 'flex' | 'contents' | 'none'` explícito en cualquier `<div>` con más de un nodo hijo — incluido texto mixto con interpolación tipo `ACUMULA {n} SELLOS` (son 3 nodos de texto, no uno). Si falta, lanza "Expected `<div>` to have explicit display..." sin indicar cuál div. Usar un solo string interpolado (`` {`ACUMULA ${n} SELLOS`} ``) o declarar `display` explícito.
- Formularios con `FormData`: un campo que no se envió llega como `null` (no `undefined`) y `z.string().optional()` lo rechaza con "Invalid input"; usar `.nullish()`. `z.coerce.boolean()` convierte el texto `'false'` en `true`. Por esto no se podían crear tarjetas sin vencimiento desde la web.
- Editar `stamps_required` o `max_uses_per_customer` actualiza las tarjetas de los clientes con el trigger `loyalty_cards_sync_customers` (migración `20261224100000`).
- Correos: enviar siempre con `sendEmail()` (`src/lib/email/client.ts`): agrega versión en texto, `Reply-To` soporte@fidelitap.co y, si se pasa `unsubscribeUrl`, `List-Unsubscribe` en un clic. El aviso "te falta 1 sello" lleva baja firmada (`/api/email/unsubscribe`, apaga `customers.notify_reminders`). Sin esto Gmail/Outlook los mandan a spam. DMARC de fidelitap.co se edita en Hostinger.
- `<img>` con `onLoad`/`onError` en un componente SSR puede quedarse en estado "cargando" para siempre: el navegador puede terminar de cargar la imagen (parseando el HTML inicial) antes de que React hidrate y adjunte el listener, y el evento `load` no se reemite. Mitigación: usar `ref={(el) => el?.complete && setLoading(false)}` además de `onLoad`/`onError` (ver `poster-editor.tsx`).

---

## Seguridad

Reglas que salen de la auditoría (migraciones `20261106…security_hardening.sql` y `20261107…grants_storage.sql`; no revertir):

- **`businesses` tiene permisos por columna.** `anon`/`authenticated` NO pueden leer `email`, `mp_payer_email`, `mp_preapproval_id`, `wompi_customer_id` y solo pueden ESCRIBIR perfil/configuración (no `plan`, `subscription_*`, `owner_id`, `poster_bg_*`, `avatar_url`). Esos datos se leen/escriben con `createServiceClient()` tras validar al dueño. **Toda columna nueva de `businesses` necesita su `GRANT SELECT (col)`** (y `UPDATE` si el dueño puede editarla) o la consulta con sesión de usuario falla con "permission denied".
- `add_stamp`, `claim_reward`, `get_business_metrics`, `get_customers_list` solo se ejecutan con service role (`revoke execute … from anon, authenticated`). `claim_customer_card` solo `authenticated`.
- `customers`, `customer_cards` y `stamp_events` no tienen política de INSERT para clientes de Supabase: las altas van por el servidor. `anon` solo tiene SELECT en `loyalty_cards`, `subscription_plans` y columnas seguras de `businesses`.
- Storage: los dueños solo escriben en la carpeta `<business_id>/` y los buckets limitan tipo/tamaño. Toda imagen subida pasa por `src/lib/uploads.ts` (firma binaria, extensión derivada del contenido). Las URLs de logo/fondo guardadas por un negocio deben ser de nuestro Storage (`src/lib/trusted-url.ts`): evita SSRF al generar el pase de Apple Wallet.
- Web Push: `push/subscribe` solo acepta endpoints https de FCM/Mozilla/Windows/Apple (SSRF).
- Rate limiting (Upstash) en login, registro, códigos por correo, sellos, canjes, subidas, campañas, suscripciones y endpoints públicos (`src/lib/rate-limit.ts`, helper `rateLimited`).
- Cookies de sesión `HttpOnly` + `Secure` (prod) + `SameSite=Lax` (`src/lib/supabase/server.ts`, `middleware.ts`). No hay cliente Supabase en el navegador: no añadir uno sin revisar esto.
- CSP/cabeceras en `next.config.mjs` (sin `unsafe-eval` ni orígenes de desarrollo en producción).
- Contraseñas: Supabase Auth (bcrypt), mínimo 8 con mayúscula, minúscula y número (`supabase/config.toml`).

- **Ninguna API key, token o credencial puede quedar expuesta en el frontend.**
- `server-only` en todas las libs con credenciales.
- CSP configurado en `next.config.mjs`.
- `.env.local` en `.gitignore` — nunca commitear.
- Credenciales de MercadoPago: solo en variables de entorno, nunca hardcodeadas.
