// Datos legales que aparecen en /legal, /privacy, /terms, /cookies, /aviso-privacidad,
// /encargo-datos y /eliminar-cuenta. Se editan solo aquí.
// Completa los valores entre corchetes (y haz revisar los textos con un abogado) antes de publicar:
// Apple App Store y Google Play exigen una política de privacidad pública y un canal de contacto real,
// y la Ley 1581 de 2012 exige identificar al responsable del tratamiento.
export const LEGAL = {
  /** Razón social o nombre de la persona natural responsable del tratamiento. */
  razonSocial: '[Razón social]',
  /** NIT o cédula del responsable. */
  nit: '[NIT]',
  /** Dirección física de notificaciones (exigida por el Decreto 1377 de 2013). */
  direccion: '[Dirección]',
  /** Ciudad del domicilio. */
  ciudad: 'Colombia',
  /** Teléfono de contacto (opcional; deja '' si no se publica). */
  telefono: '',
  /** Correo donde se atienden solicitudes de datos personales y soporte. */
  contactEmail: 'soporte@fidelitap.co',
  /** Área o persona que atiende consultas y reclamos sobre datos personales. */
  areaDatos: 'Equipo de Protección de Datos de FideliTap',
  /** Fecha de la última actualización de los textos legales. */
  lastUpdated: '19 de diciembre de 2026',
} as const

/** Documentos legales publicados, en el orden en que se listan en /legal y en el pie de página. */
export const LEGAL_DOCS = [
  {
    href: '/privacy',
    title: 'Política de tratamiento de datos personales',
    summary: 'Qué datos tratamos, para qué, tus derechos y cómo ejercerlos (Ley 1581 de 2012).',
  },
  {
    href: '/aviso-privacidad',
    title: 'Aviso de privacidad',
    summary: 'Resumen corto de la política que se muestra al pedir tu autorización.',
  },
  {
    href: '/terms',
    title: 'Términos y condiciones',
    summary: 'Reglas de uso de FideliTap para negocios y clientes, planes y suscripciones.',
  },
  {
    href: '/encargo-datos',
    title: 'Acuerdo de tratamiento de datos para negocios',
    summary: 'Cómo tratamos, por cuenta de cada negocio, los datos de sus clientes.',
  },
  {
    href: '/cookies',
    title: 'Política de cookies',
    summary: 'Qué cookies y almacenamiento local usamos y por qué.',
  },
  {
    href: '/eliminar-cuenta',
    title: 'Eliminar tu cuenta',
    summary: 'Cómo borrar tu cuenta y tus datos desde la app o la web.',
  },
] as const
