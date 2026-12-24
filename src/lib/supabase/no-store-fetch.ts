// Next.js 14 guarda en su caché de datos las peticiones GET hechas con fetch en las rutas de
// API que no llaman a cookies()/headers() — como las de la app, que leen el token de
// req.headers. supabase-js usa fetch, así que un select podía devolver datos viejos (p. ej. el
// plan anterior del negocio o métricas desactualizadas). Toda consulta a la base va sin caché.
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' })

const RETRY_STATUS = [502, 503, 504]

/**
 * noStoreFetch que repite UNA vez las lecturas (GET/HEAD) si la conexión se corta o la puerta de
 * enlace de Supabase responde 502/503/504. Las escrituras nunca se repiten: podrían duplicarse.
 */
export const supabaseFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') return noStoreFetch(input, init)
  try {
    const res = await noStoreFetch(input, init)
    if (!RETRY_STATUS.includes(res.status)) return res
  } catch (err) {
    if (init?.signal?.aborted) throw err
  }
  await new Promise((resolve) => setTimeout(resolve, 200))
  // Con `signal`, React no reutiliza la respuesta memorizada del primer intento en el mismo render.
  return noStoreFetch(input, { ...init, signal: init?.signal ?? new AbortController().signal })
}
