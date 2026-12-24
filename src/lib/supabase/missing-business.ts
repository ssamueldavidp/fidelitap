import 'server-only'
import { redirect } from 'next/navigation'

/**
 * Qué hacer cuando la consulta del negocio del dueño no trajo fila. Solo se manda a crear negocio
 * (/onboarding) si de verdad no existe (PGRST116 = cero filas); si la consulta falló, se muestra la
 * página de error con "Reintentar". Antes, un corte de un instante mandaba a un dueño con negocio a
 * la pantalla de "¿Cómo se llama tu negocio?".
 */
export function handleMissingBusiness(error: { code?: string; message?: string } | null): never {
  if (error && error.code !== 'PGRST116') {
    throw new Error(`No se pudo cargar el negocio: ${error.code ?? ''} ${error.message ?? ''}`.trim())
  }
  redirect('/onboarding')
}
