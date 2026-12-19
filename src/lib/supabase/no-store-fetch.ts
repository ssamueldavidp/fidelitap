// Next.js 14 guarda en su caché de datos las peticiones GET hechas con fetch en las rutas de
// API que no llaman a cookies()/headers() — como las de la app, que leen el token de
// req.headers. supabase-js usa fetch, así que un select podía devolver datos viejos (p. ej. el
// plan anterior del negocio o métricas desactualizadas). Toda consulta a la base va sin caché.
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' })
