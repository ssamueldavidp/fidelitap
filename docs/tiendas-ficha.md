# Publicar en App Store y Google Play: ficha, privacidad y pasos

Todo lo que piden las dos tiendas, listo para copiar. Lo que dice **[completar]** depende de ti.
El estado técnico de la app y la compilación están en `docs/app-movil-publicacion.md`.

## 0. Antes de enviar (bloquea la revisión si falta)

- [ ] `src/lib/legal.ts`: razón social, NIT y dirección (hoy dicen `[Razón social]`, `[NIT]`, `[Dirección]`).
      Las dos tiendas revisan que la política de privacidad identifique al responsable.
- [ ] Revisión legal de /privacy, /terms (incluida la sección del pago anual) y /aviso-privacidad.
- [ ] Una **cuenta de prueba para los revisores** en producción: un negocio con plan Pro activo, una
      tarjeta activa y un cliente con sellos. Apple y Google la usan para entrar; sin ella rechazan.

## 1. Textos de la ficha (iguales en las dos tiendas)

**Nombre:** FideliTap — Tarjetas de sellos

**Subtítulo (Apple, 30):** Tus tarjetas de sellos, sin papel

**Descripción corta (Google, 80):** Junta sellos en tus negocios favoritos y reclama premios. Sin tarjetas de papel.

**Descripción completa:**

> FideliTap reemplaza las tarjetas de sellos de papel. Para clientes y para negocios, en una sola app.
>
> PARA CLIENTES
> • Escanea el código QR del negocio y activa tu tarjeta en segundos.
> • Mira cuántos sellos llevas y cuánto te falta para tu premio, en tiempo real.
> • Guarda tus tarjetas en Apple Wallet o Google Wallet.
> • Descubre tiendas cercanas con tarjeta de fidelización y únete con un toque.
> • Recibe avisos cuando estás cerca de tu premio. Puedes apagarlos por tienda.
>
> PARA NEGOCIOS
> • Crea tu tarjeta con tus colores, tu logo y tu premio.
> • Sella desde el celular escaneando el código del cliente.
> • Imprime tu cartel con QR para el mostrador.
> • Mira tus reportes: visitas, clientes que vuelven y los que están en riesgo.
> • Envía promociones a tus clientes (planes Pro y Premium).
> • Aparece en Tiendas cercanas para atraer clientes nuevos (planes Pro y Premium).
>
> Hecha en Colombia. Tus datos se tratan según la Ley 1581 de 2012.

**Palabras clave (Apple, 100):** fidelización,sellos,tarjeta de sellos,puntos,premios,clientes,cafetería,negocio,wallet,QR

**Categoría:** Apple: Negocios (secundaria: Estilo de vida). Google: Empresa.

**Clasificación de edad:** Apple 4+. Google: Para todos (cuestionario IARC: sin violencia, sin apuestas, sin contenido sexual; sí comparte ubicación con otros usuarios: **No**).

**URLs:**
- Política de privacidad: https://fidelitap.co/privacy
- Soporte: https://fidelitap.co (correo soporte@fidelitap.co)
- Eliminar cuenta (Google la pide aparte): https://fidelitap.co/eliminar-cuenta

## 2. Capturas

Apple: iPhone 6,9" (1320×2868) obligatorias; Google: teléfono 1080×1920 o más, mínimo 2.
Orden propuesto (las genero yo con la cuenta de prueba cuando esté):
1. Cliente — Mis tarjetas con progreso de sellos.
2. Cliente — Tiendas cercanas.
3. Cliente — Tarjeta en Apple/Google Wallet.
4. Negocio — Inicio con resumen del día.
5. Negocio — Editor de tarjeta con vista previa.
6. Negocio — Escáner sellando.
7. Negocio — Reportes.

Google pide además un **gráfico destacado** de 1024×500.

## 3. Privacidad (respuestas para los cuestionarios)

Base: Supabase (datos de la cuenta), Firebase Cloud Messaging (solo envío de push, sin Analytics ni
Crashlytics), MercadoPago (pagos en la web, no en la app). No hay publicidad ni rastreo entre apps.

| Dato | ¿Se recoge? | Para qué | ¿Ligado a la persona? |
|---|---|---|---|
| Nombre | Sí | Funcionalidad de la app (tarjeta del cliente / cuenta del negocio) | Sí |
| Correo | Sí | Funcionalidad y cuenta (código de verificación, recuperar tarjeta) | Sí |
| Teléfono | Opcional (cliente) | Funcionalidad | Sí |
| Ubicación precisa | Se usa en el celular para ordenar tiendas y avisos de cercanía; se manda al servidor solo para calcular distancias y **no se guarda** | Funcionalidad | No (procesada en el momento) |
| Fotos | Solo el negocio (logo, fondo, cartel) | Funcionalidad | Sí |
| Historial de uso (sellos, premios) | Sí | Funcionalidad y reportes del negocio | Sí |
| Identificador de dispositivo | Token de push | Funcionalidad (notificaciones) | Sí |

- Apple "Tracking": **No**. Google "Datos compartidos con terceros": **No** (los proveedores actúan como encargados).
- Datos cifrados en tránsito: **Sí**. El usuario puede pedir borrarlos: **Sí** (en la app y en /eliminar-cuenta).

## 4. Notas para el revisor

> FideliTap es una app de tarjetas de sellos para negocios en Colombia. La misma app tiene dos
> modos: cliente y negocio (Ajustes → cambiar de modo).
>
> Cuenta de negocio de prueba: [correo] / [contraseña] (plan Pro activo).
> Para probar como cliente: abra la app como cliente, pestaña Tiendas, elija "[nombre de la tienda
> de prueba]" y toque Unirme. El código de verificación llega al correo; para revisión use
> [correo de cliente de prueba], cuyo código es [código fijo] **[completar o quitar]**.
>
> Los planes del negocio se contratan en la web (fidelitap.co). La app no vende ni enlaza a compras:
> solo muestra el plan actual.

## 5. Ubicación en segundo plano (avisos de cercanía): incluida en la v1.0

Samuel decidió publicar con los avisos de cercanía (PR 37). La app muestra un aviso propio antes de
pedir la ubicación y pide el permiso en dos pasos ("mientras se usa" y luego "siempre").

**Google Play → Contenido de la app → Permisos de ubicación (declaración):**
> FideliTap avisa al cliente cuando pasa cerca de un negocio donde tiene una tarjeta de sellos, para
> recordarle su premio. Para detectar la entrada al radio del negocio con la app cerrada usa la
> ubicación en segundo plano. La ubicación no se guarda ni se comparte con los negocios; el cliente
> puede apagar los avisos en Perfil o por tienda.

Además pide un **video de 30 a 60 s**: abrir la app como cliente con una tarjeta de un negocio Pro,
ver el aviso, aceptar los dos permisos y mostrar la notificación al acercarse al negocio.

**Apple (notas para el revisor):** agregar el mismo párrafo y cómo probarlo con la cuenta de prueba.

## 6. Crear las cuentas (lo haces tú)

Decisión (26 dic 2026): cuentas como **persona natural**. Si llega el D-U-N-S con la matrícula
mercantil, Google puede abrirse como organización y se evita la prueba de 14 días.

**Apple Developer — USD 99/año**
1. developer.apple.com/programs/enroll con tu Apple ID (con verificación en dos pasos).
2. Como **persona** sale más rápido (1–2 días). Como **empresa** necesita número D-U-N-S
   (gratis, tarda 1–2 semanas) y el nombre de la empresa aparece como vendedor.
3. Al aprobarse, avísame: creo la app en App Store Connect con el ID `co.fidelitap.fidelitapMobile`,
   subo la primera versión y la dejamos en TestFlight para probar.

**Google Play Console — USD 25 una vez**
1. play.google.com/console/signup.
2. Cuenta **personal** nueva: Google exige una **prueba cerrada con 12 personas durante 14 días**
   antes de publicar. Cuenta de **organización**: no tiene ese requisito, pero pide D-U-N-S.
3. Verificación de identidad con documento (1–3 días).
4. La llave de firma de Android ya existe en el Mac (`mobile/android/key.properties`, fuera de git).
   **Guárdala con copia de seguridad**: si se pierde, no se puede actualizar la app.
