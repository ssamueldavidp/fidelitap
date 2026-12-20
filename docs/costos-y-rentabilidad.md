# Fidelitap: costos, competencia y precios de los planes

> Actualizado el 2026-12-20. TRM usada: **1 USD = $3.445,69 COP** (TRM vigente 21-dic-2026). Precios de proveedores y competidores tomados de sus páginas públicas en diciembre de 2026. No incluye renta, ICA, retenciones ni el valor de tu tiempo: confírmalo con un contador.

## 1. Lo que cuesta la app hoy

### Costos fijos mensuales para vender en serio

| Servicio | Para qué | USD/mes | COP/mes | Nota |
|---|---|---:|---:|---|
| Vercel Pro | Web y API | 20,00 | $68.914 | Hobby es gratis pero solo para uso **no comercial** y solo permite crons diarios |
| Supabase Pro | Base de datos, login, archivos, tiempo real | 25,00 | $86.142 | Free: 500 MB de base, 1 GB de archivos y **sin copias de seguridad**; se pausa tras 1 semana sin uso |
| Apple Developer (99/año) | App iOS y Apple Wallet | 8,25 | $28.427 | Necesario para que Apple Wallet funcione |
| Dominio fidelitap.co (~30/año) | Web y correos | 2,50 | $8.614 | Estimado |
| Resend | Correos (códigos, bienvenidas) | 0 | $0 | Gratis hasta 3.000/mes y 100/día |
| Upstash Redis | Límite de intentos | 0 | $0 | Gratis hasta 500.000 comandos/mes |
| Firebase FCM, Google Wallet | Push y tarjeta Android | 0 | $0 | Sin costo |
| **Total** |  | **55,75** | **$192.097** |  |

Si hoy sigues en los planes gratis de Vercel y Supabase, pagas casi solo el dominio (~$9.000/mes), pero no es una base segura para cobrar: sin copias de seguridad y fuera de los términos de Vercel Hobby.

**Cuándo sube:** con ~30 negocios activos Resend gratis se queda corto (cada activación manda ~2 correos). Resend Pro: USD 20 = $68.914/mes. Total: **$261.011/mes**. Supabase Pro alcanza hasta ~100.000 usuarios activos al mes, o sea miles de negocios.

**Costos únicos:** Google Play USD 25 (~$86.000), revisión legal de documentos (a cotizar).

### Costo por negocio (variable)

El costo de infraestructura por negocio adicional es prácticamente **$0**: correos, push, Wallet y base de datos caben en los planes fijos. El único costo real por negocio es la **comisión de MercadoPago: 3,29% + $800 + IVA (19%) sobre la comisión**, por cada cobro mensual (dinero disponible al instante; a 14 días baja a 2,79%).

## 2. La competencia en Colombia (diciembre 2026)

| Producto | Gratis | Plan de entrada | Plan medio | Plan alto |
|---|---|---|---|---|
| **Mi Tarjetica** (CO) | 20 clientes | **$29.900/mes**: 2.000 clientes, aviso de cercanía | ~$49.900/mes ($499.000/año): ilimitados, 3 tarjetas | ~$149.900/mes ($1.499.000/año): 3 sedes, 10 tarjetas |
| **Sellame** (CO) | 10 clientes | **$45.000/mes**: clientes ilimitados, 3 tarjetas | — | — |
| **FidelyStamp** (Medellín) | Plan de lanzamiento | $149.000/mes: 1.500 clientes | $299.000–399.000/mes | Desde $999.000/mes |
| Retentia (LatAm, USD) | — | USD 30 ≈ $103.000 | USD 67 ≈ $231.000 | USD 87 ≈ $300.000 |
| Loopy Loyalty (global) | — | USD 25 ≈ $86.000 | USD 69 ≈ $238.000 | USD 95 ≈ $327.000 |
| Boomerangme (global) | — | USD 139 ≈ $479.000 | USD 199 | USD 259 |
| **Fidelitap (antes)** | 20 clientes | $49.900: 500 clientes | $99.900: 2.000 clientes + push | $179.900: ilimitado |

Lectura: los productos globales son caros, pero los **competidores colombianos directos para negocios pequeños están entre $29.900 y $49.900**, y dan más clientes que nuestro Básico anterior (500). Con $49.900 por 500 clientes y sin push, el Básico era el plan menos atractivo del mercado local.

## 3. Precios nuevos

| Plan | Antes | **Ahora** | Clientes | Tarjetas | Incluye |
|---|---:|---:|---:|---:|---|
| Gratis | $0 | **$0** | 20 | 1 | Wallet, scanner, cartel |
| Básico | $49.900 | **$29.900** | 1.000 (antes 500) | 3 | + Wallet en vivo, reportes 30 días |
| Pro | $99.900 | **$59.900** | 3.000 (antes 2.000) | 10 | + push, alertas de cercanía, Tiendas cercanas, reportes 90 días y CSV |
| Premium | $179.900 | **$119.900** | Ilimitados | Ilimitadas | + reportes 365 días, soporte por WhatsApp |

Por qué así:
- **Básico $29.900** iguala el precio de entrada más bajo del mercado colombiano ("menos de $1.000 al día").
- **Pro $59.900** queda cerca del plan medio de Mi Tarjetica (~$49.900) pero con lo que ellos no tienen: campañas push, directorio Tiendas cercanas y reportes exportables. Es el plan que conviene empujar: deja ~$56.600 netos por negocio.
- **Premium $119.900** sigue por debajo de cualquier alternativa con clientes ilimitados y multi-tarjeta (Mi Tarjetica Empresa ~$149.900, FidelyStamp $149.000+).
- El salto de 2x entre planes es simple de entender y empuja al Pro.

### Lo que deja cada plan

| Plan | Precio | Comisión MP con IVA | Neto (precio sin IVA)* | Neto (precio con IVA)* |
|---|---:|---:|---:|---:|
| Básico | $29.900 | $2.123 (7,1%) | $27.777 | $23.003 |
| Pro | $59.900 | $3.297 (5,5%) | $56.603 | $47.039 |
| Premium | $119.900 | $5.646 (4,7%) | $114.254 | $95.110 |

\* Escenario A: el precio no lleva IVA. Escenario B: el precio publicado ya incluye IVA del 19%. Cuál aplica depende de tu régimen tributario.

## 4. Rentabilidad con los precios nuevos

Mezcla base (50% Básico, 35% Pro, 15% Premium): ingreso promedio **$53.900** por negocio, neto $50.838 (A) / $42.232 (B).

| Negocios de pago | Ganancia/mes A | Ganancia/mes B |
|---:|---:|---:|
| 5 | $62.092 | $19.062 |
| 10 | $316.280 | $230.222 |
| 20 | $824.658 | $652.540 |
| 30 | $1.264.122 | $1.005.945 |
| 50 | $2.280.877 | $1.850.583 |
| 100 | $4.822.765 | $3.962.177 |

| Meta | Negocios (A) | Negocios (B) | Con precios anteriores (A / B) |
|---|---:|---:|---:|
| Punto de equilibrio | 4 | 5 | 3 / 3 |
| $1.000.000/mes | 24 | 29 | 15 / 18 |
| $2.000.000/mes | 45 | 54 | 27 / 33 |
| $5.000.000/mes | 104 | 125 | 64 / 77 |

Mezcla pesimista (80% Básico, 15% Pro, 5% Premium): equilibrio con 6–7 negocios; $2.000.000/mes con 63–75.

**Conclusión:** la app sigue siendo rentable con muy pocos negocios porque el costo fijo es bajo (~$192.000/mes). Bajar precios exige ~65% más negocios para la misma ganancia, así que solo compensa si sube la conversión; frente a competidores locales a $29.900–$49.900, con los precios anteriores la conversión probablemente sería mucho menor.

## 5. Siguientes pasos recomendados

1. **Plan anual con 2 meses gratis** (Básico $299.000, Pro $599.000, Premium $1.199.000): Mi Tarjetica ya lo ofrece, reduce cancelaciones y baja el peso de la comisión fija de $800. MercadoPago PreApproval admite cobro cada 12 meses.
2. **Prueba gratis de 14 días del plan Pro** al registrarse: la competencia da 7 a 30 días.
3. Confirmar con un contador si cobras IVA (escenario A o B).
4. Medir conversión Gratis → pago y cancelaciones mensuales desde el primer mes.

## 6. Suscripciones ya creadas

Un PreApproval de MercadoPago guarda el monto con el que se creó. Los negocios que ya pagan siguen con su precio anterior hasta que cambien de plan o hasta que se actualice el monto de su suscripción en MercadoPago. Los límites nuevos de clientes (1.000 y 3.000) aplican a todos de inmediato.

Fuentes: [Mi Tarjetica](https://www.mitarjetica.com/), [Sellame](https://www.sellame.co/), [FidelyStamp](https://fidelystamp.com/pricing), [Retentia](https://retentia.co/), [Loopy Loyalty](https://docs.loopyloyalty.com/en/articles/803301-what-are-your-pricing-plans), [Boomerangme](https://www.spotsaas.com/product/boomerangme/pricing), [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/pricing), [comisión MercadoPago](https://www.kytcode.lat/blog/wompi-vs-mercado-pago-vs-payu-colombia), [TRM](https://www.dolar-colombia.com/2026-12-21).
