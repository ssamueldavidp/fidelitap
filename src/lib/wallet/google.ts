import 'server-only'
import { createSign } from 'crypto'

const GOOGLE_WALLET_BASE_URL = 'https://walletobjects.googleapis.com/walletobjects/v1'

interface ServiceAccount {
  email: string
  privateKey: string
}

function getServiceAccount(): ServiceAccount {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    throw new Error('Missing Google Wallet service account env vars')
  }
  return {
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    privateKey: process.env.GOOGLE_SERVICE_ACCOUNT_KEY.replace(/\\n/g, '\n'),
  }
}

function signRS256JWT(payload: Record<string, unknown>, privateKey: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const data = `${header}.${body}`
  const sign = createSign('RSA-SHA256')
  sign.update(data)
  const signature = sign.sign(privateKey, 'base64url')
  return `${data}.${signature}`
}

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const jwtPayload = {
    iss: sa.email,
    scope: 'https://www.googleapis.com/auth/wallet_object.issuer',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }
  const jwt = signRS256JWT(jwtPayload, sa.privateKey)

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Google OAuth error: ${res.status} ${text}`)
  }

  const data = await res.json() as { access_token: string }
  return data.access_token
}

export interface LoyaltyPassData {
  issuerId: string
  loyaltyCardId: string
  customerCardId: string
  businessName: string
  cardName: string
  benefitDescription: string
  stampsRequired: number
  stampsCurrent: number
  /** Fin de vigencia; desde esa fecha Google muestra el pase como vencido. */
  expiresAt?: string | null
  uniqueCode: string
  appUrl: string
  color?: string | null
  logoUrl?: string | null
  bgImageUrl?: string | null
  /** Cambia cuando cambia el diseño: obliga a Google a bajar de nuevo la imagen de la tarjeta. */
  designVersion?: string
}

function expiryEnd(expiresAt: string | null | undefined): string | null {
  if (!expiresAt) return null
  const d = new Date(expiresAt)
  if (Number.isNaN(d.getTime())) return null
  const midnightUtc = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0
  return midnightUtc ? `${d.toISOString().slice(0, 10)}T23:59:59-05:00` : d.toISOString()
}

function expiryLabel(end: string): string {
  return new Date(end).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Bogota' })
}

function isHexColor(c: string | null | undefined): c is string {
  return !!c && /^#[0-9A-Fa-f]{6}$/.test(c)
}

/**
 * Crea el recurso con POST y, si ya existe (409), lo actualiza con PATCH.
 * Antes se hacía GET → POST: si el cliente tocaba el botón dos veces (o Android abría
 * el enlace dos veces) ambas peticiones veían 404, la segunda recibía 409 y el pase fallaba.
 * Además, el PATCH mantiene el pase al día con el diseño que el negocio cambió después.
 */
async function insertOrPatch(
  accessToken: string,
  resource: 'loyaltyClass' | 'loyaltyObject',
  id: string,
  body: Record<string, unknown>,
): Promise<void> {
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const res = await fetch(`${GOOGLE_WALLET_BASE_URL}/${resource}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  if (res.ok) return
  if (res.status !== 409) {
    const text = await res.text()
    throw new Error(`Google Wallet API error (${resource} insert): ${res.status} ${text}`)
  }
  const patch: Record<string, unknown> = { ...body }
  delete patch.id
  const patchRes = await fetch(`${GOOGLE_WALLET_BASE_URL}/${resource}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  })
  if (!patchRes.ok) {
    const text = await patchRes.text()
    throw new Error(`Google Wallet API error (${resource} patch): ${patchRes.status} ${text}`)
  }
}

/** URL pública de la imagen de la tarjeta con el diseño del negocio (ver src/lib/wallet/hero.tsx). */
export function heroImageUrl(appUrl: string, loyaltyCardId: string, stamps: number, version: string): string | null {
  if (!appUrl.startsWith('https://') || appUrl.includes('localhost')) return null // Google no alcanza localhost
  return `${appUrl}/api/wallet/hero/${loyaltyCardId}?s=${stamps}&v=${encodeURIComponent(version)}`
}

function heroImage(uri: string, cardName: string) {
  return { sourceUri: { uri }, contentDescription: { defaultValue: { language: 'es', value: cardName } } }
}

function buildLoyaltyClass(data: LoyaltyPassData): Record<string, unknown> {
  const classId = `${data.issuerId}.lc-${data.loyaltyCardId}`
  const isLocalUrl = data.appUrl.includes('localhost') || data.appUrl.includes('ngrok')

  // Logo del negocio si existe; si no, el ícono de Fidelitap.
  const resolvedLogoUrl = data.logoUrl && data.logoUrl.startsWith('https')
    ? data.logoUrl
    : (isLocalUrl ? 'https://placehold.co/300x300/087a47/ffffff.png' : `${data.appUrl}/wallet-icon.png`)

  const loyaltyClass: Record<string, unknown> = {
    id: classId,
    issuerName: data.businessName,
    programName: data.cardName,
    programLogo: {
      sourceUri: { uri: resolvedLogoUrl },
      contentDescription: { defaultValue: { language: 'es', value: data.cardName } },
    },
    rewardsTierLabel: 'Sellos',
    // Google exige UNDER_REVIEW también al actualizar una clase ya aprobada.
    reviewStatus: 'UNDER_REVIEW',
    countryCode: 'CO',
  }

  // Color de la tarjeta que eligió el negocio.
  if (isHexColor(data.color)) loyaltyClass.hexBackgroundColor = data.color

  // Imagen de la tarjeta con el diseño del negocio (fondo, ícono de sello); en la clase, sin sellos.
  const hero = heroImageUrl(data.appUrl, data.loyaltyCardId, 0, data.designVersion ?? '1')
  if (hero) loyaltyClass.heroImage = heroImage(hero, data.cardName)
  return loyaltyClass
}

function buildLoyaltyObject(data: LoyaltyPassData): Record<string, unknown> {
  const classId = `${data.issuerId}.lc-${data.loyaltyCardId}`
  const objectId = `${data.issuerId}.lo-${data.customerCardId}`
  const obj: Record<string, unknown> = {
    id: objectId,
    classId,
    state: 'ACTIVE',
    loyaltyPoints: {
      label: 'Sellos',
      balance: { string: `${data.stampsCurrent} de ${data.stampsRequired}` },
    },
    barcode: { type: 'QR_CODE', value: data.uniqueCode },
    textModulesData: [
      { header: 'Premio al completar', body: data.benefitDescription, id: 'benefit' },
      { header: 'Sellos requeridos', body: String(data.stampsRequired), id: 'required' },
    ],
  }
  if (isHexColor(data.color)) obj.hexBackgroundColor = data.color
  const end = expiryEnd(data.expiresAt)
  if (end) {
    obj.validTimeInterval = { end: { date: end } }
    ;(obj.textModulesData as unknown[]).push({ header: 'Vence', body: expiryLabel(end), id: 'expires' })
  }
  // La imagen del cliente muestra sus sellos llenos con el diseño del negocio.
  const hero = heroImageUrl(data.appUrl, data.loyaltyCardId, data.stampsCurrent, data.designVersion ?? '1')
  if (hero) obj.heroImage = heroImage(hero, data.cardName)
  return obj
}

async function upsertLoyaltyClass(accessToken: string, data: LoyaltyPassData): Promise<void> {
  const body = buildLoyaltyClass(data)
  await insertOrPatch(accessToken, 'loyaltyClass', body.id as string, body)
}

async function upsertLoyaltyObject(accessToken: string, data: LoyaltyPassData): Promise<void> {
  const body = buildLoyaltyObject(data)
  await insertOrPatch(accessToken, 'loyaltyObject', body.id as string, body)
}

export async function getGoogleWalletSaveUrl(data: LoyaltyPassData): Promise<string> {
  const sa = getServiceAccount()
  const accessToken = await getAccessToken(sa)

  await upsertLoyaltyClass(accessToken, data)
  await upsertLoyaltyObject(accessToken, data)

  const now = Math.floor(Date.now() / 1000)
  const jwtPayload = {
    iss: sa.email,
    aud: 'google',
    typ: 'savetowallet',
    iat: now,
    origins: [data.appUrl],
    payload: {
      loyaltyObjects: [
        {
          id: `${data.issuerId}.lo-${data.customerCardId}`,
          classId: `${data.issuerId}.lc-${data.loyaltyCardId}`,
        },
      ],
    },
  }

  const jwt = signRS256JWT(jwtPayload, sa.privateKey)
  return `https://pay.google.com/gp/v/save/${jwt}`
}

export async function updateGoogleWalletStamps(
  customerCardId: string,
  loyaltyCardId: string,
  newStampCount: number,
  stampsRequired: number,
  nextRewardLabel?: string
): Promise<void> {
  if (!process.env.GOOGLE_WALLET_ISSUER_ID) return

  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID
  const sa = getServiceAccount()
  const accessToken = await getAccessToken(sa)
  const objectId = `${issuerId}.lo-${customerCardId}`
  // Nueva URL en cada sello para que Google vuelva a bajar la imagen con los sellos llenos.
  const hero = heroImageUrl(process.env.NEXT_PUBLIC_APP_URL ?? '', loyaltyCardId, newStampCount, Date.now().toString(36))

  const res = await fetch(`${GOOGLE_WALLET_BASE_URL}/loyaltyObject/${objectId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      loyaltyPoints: { label: 'Sellos', balance: { string: `${newStampCount} de ${stampsRequired}` } },
      // Avisa al cliente en su celular cuando cambia la tarjeta.
      notifyPreference: 'notifyOnUpdate',
      ...(hero ? { heroImage: heroImage(hero, 'Tarjeta de sellos') } : {}),
      ...(nextRewardLabel ? { secondaryLoyaltyPoints: { label: 'Próximo premio', balance: { string: nextRewardLabel } } } : {}),
    }),
  })

  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Google Wallet PATCH error: ${res.status} ${text}`)
  }
}
