import 'server-only'
import { createSign } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { siteUrl } from '@/lib/site-url'
import { parseWalletDesign, designVersion, walletColors, type WalletDesign } from '@/lib/wallet/card-art'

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
  uniqueCode: string
  appUrl: string
  /** design_config de la tarjeta, tal cual viene de la base de datos. */
  designConfig?: unknown
  /** loyalty_cards.logo_url (tarjetas creadas desde la app vieja). */
  fallbackLogoUrl?: string | null
}

function isPublicHttps(appUrl: string): boolean {
  return appUrl.startsWith('https://') && !appUrl.includes('localhost') && !appUrl.includes('ngrok')
}

/** URL pública de la imagen de sellos (heroImage); null si Google no podría descargarla. */
export function cardArtUrl(appUrl: string, loyaltyCardId: string, design: WalletDesign, stampsRequired: number, filled: number): string | null {
  if (!isPublicHttps(appUrl)) return null
  const v = designVersion(design, stampsRequired)
  return `${appUrl.replace(/\/$/, '')}/api/wallet/card-art/${loyaltyCardId}?filled=${filled}&v=${v}`
}

function image(uri: string, description: string) {
  return { sourceUri: { uri }, contentDescription: { defaultValue: { language: 'es', value: description } } }
}

/** Campos de la clase que dependen del diseño (se envían al crear y al actualizar). */
function classDesignFields(data: LoyaltyPassData, design: WalletDesign): Record<string, unknown> {
  const colors = walletColors(design)
  const logo = design.logoUrl && design.logoUrl.startsWith('https')
    ? design.logoUrl
    : isPublicHttps(data.appUrl) ? `${data.appUrl.replace(/\/$/, '')}/wallet-icon.png` : 'https://placehold.co/300x300/00C896/000000.png'
  const hero = cardArtUrl(data.appUrl, data.loyaltyCardId, design, data.stampsRequired, 0)
  return {
    issuerName: data.businessName,
    programName: data.cardName,
    programLogo: image(logo, data.businessName),
    hexBackgroundColor: colors.background,
    ...(hero ? { heroImage: image(hero, data.cardName) } : {}),
  }
}

/** Campos del pase de cada cliente: sellos, colores e imagen con sus sellos llenos. */
function objectDesignFields(data: LoyaltyPassData, design: WalletDesign): Record<string, unknown> {
  const colors = walletColors(design)
  const hero = cardArtUrl(data.appUrl, data.loyaltyCardId, design, data.stampsRequired, data.stampsCurrent)
  return {
    hexBackgroundColor: colors.background,
    ...(hero ? { heroImage: image(hero, `${data.stampsCurrent} de ${data.stampsRequired} sellos`) } : {}),
    loyaltyPoints: {
      label: 'Sellos',
      balance: { string: `${data.stampsCurrent} de ${data.stampsRequired}` },
    },
    textModulesData: [
      { header: 'Premio al completar', body: data.benefitDescription, id: 'benefit' },
      { header: 'Sellos requeridos', body: String(data.stampsRequired), id: 'required' },
    ],
  }
}

async function googleFetch(accessToken: string, url: string, init?: { method: string; body: unknown }) {
  return fetch(url, {
    method: init?.method ?? 'GET',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    ...(init ? { body: JSON.stringify(init.body) } : {}),
  })
}

async function upsertLoyaltyClass(accessToken: string, data: LoyaltyPassData, design: WalletDesign): Promise<void> {
  const classId = `${data.issuerId}.lc-${data.loyaltyCardId}`
  const fields = classDesignFields(data, design)

  const getRes = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyClass/${classId}`)
  if (!getRes.ok && getRes.status !== 404) {
    throw new Error(`Google Wallet API error checking resource: ${getRes.status} ${await getRes.text()}`)
  }

  if (getRes.status === 404) {
    const res = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyClass`, {
      method: 'POST',
      body: { id: classId, rewardsTierLabel: 'Sellos', reviewStatus: 'UNDER_REVIEW', countryCode: 'CO', ...fields },
    })
    if (!res.ok) throw new Error(`Google Wallet API error: ${res.status} ${await res.text()}`)
    return
  }

  // La clase ya existe: se actualiza con el diseño actual (antes se dejaba la primera versión para
  // siempre y el pase no reflejaba los cambios del negocio). Google exige reviewStatus al editar.
  const res = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyClass/${classId}`, {
    method: 'PATCH',
    body: { ...fields, reviewStatus: 'UNDER_REVIEW' },
  })
  if (!res.ok) {
    // No impide guardar el pase: el cliente igual lo recibe, solo con el diseño anterior.
    console.error('[google-wallet] class PATCH failed', res.status, await res.text())
  }
}

async function upsertLoyaltyObject(accessToken: string, data: LoyaltyPassData, design: WalletDesign): Promise<void> {
  const classId = `${data.issuerId}.lc-${data.loyaltyCardId}`
  const objectId = `${data.issuerId}.lo-${data.customerCardId}`
  const fields = objectDesignFields(data, design)

  const getRes = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyObject/${objectId}`)
  if (!getRes.ok && getRes.status !== 404) {
    throw new Error(`Google Wallet API error checking resource: ${getRes.status} ${await getRes.text()}`)
  }

  const res = getRes.status === 404
    ? await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyObject`, {
        method: 'POST',
        body: { id: objectId, classId, state: 'ACTIVE', barcode: { type: 'QR_CODE', value: data.uniqueCode }, ...fields },
      })
    : await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyObject/${objectId}`, { method: 'PATCH', body: fields })
  if (!res.ok) throw new Error(`Google Wallet API error: ${res.status} ${await res.text()}`)
}

export async function getGoogleWalletSaveUrl(data: LoyaltyPassData): Promise<string> {
  const sa = getServiceAccount()
  const accessToken = await getAccessToken(sa)
  const design = parseWalletDesign(data.designConfig, data.fallbackLogoUrl)

  await upsertLoyaltyClass(accessToken, data, design)
  await upsertLoyaltyObject(accessToken, data, design)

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

async function loadCardDesign(loyaltyCardId: string) {
  const { data } = await createServiceClient()
    .from('loyalty_cards')
    .select('design_config, logo_url, stamps_required')
    .eq('id', loyaltyCardId)
    .maybeSingle()
  return data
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

  // La imagen del pase muestra los sellos llenos: se cambia en cada sello.
  const card = await loadCardDesign(loyaltyCardId).catch(() => null)
  const design = parseWalletDesign(card?.design_config, card?.logo_url)
  const hero = cardArtUrl(siteUrl(), loyaltyCardId, design, stampsRequired, newStampCount)

  const res = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyObject/${objectId}`, {
    method: 'PATCH',
    body: {
      loyaltyPoints: { label: 'Sellos', balance: { string: `${newStampCount} de ${stampsRequired}` } },
      hexBackgroundColor: walletColors(design).background,
      ...(hero ? { heroImage: image(hero, `${newStampCount} de ${stampsRequired} sellos`) } : {}),
      // Avisa al cliente en su celular cuando cambia la tarjeta.
      notifyPreference: 'notifyOnUpdate',
      ...(nextRewardLabel ? { secondaryLoyaltyPoints: { label: 'Próximo premio', balance: { string: nextRewardLabel } } } : {}),
    },
  })

  if (!res.ok) {
    throw new Error(`Google Wallet PATCH error: ${res.status} ${await res.text()}`)
  }
}

/**
 * El negocio editó la tarjeta: lleva el diseño nuevo a la clase de Google Wallet y a los pases ya
 * guardados por sus clientes. Nunca lanza error (la edición de la tarjeta ya quedó guardada).
 */
export async function syncGoogleWalletCardDesign(loyaltyCardId: string): Promise<void> {
  if (!process.env.GOOGLE_WALLET_ISSUER_ID) return
  try {
    const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID
    const supabase = createServiceClient()
    const { data: card } = await supabase
      .from('loyalty_cards')
      .select('id, name, benefit_description, stamps_required, design_config, logo_url, businesses(name)')
      .eq('id', loyaltyCardId)
      .is('deleted_at', null)
      .maybeSingle()
    if (!card) return

    const sa = getServiceAccount()
    const accessToken = await getAccessToken(sa)
    const appUrl = siteUrl()
    const design = parseWalletDesign(card.design_config, card.logo_url)
    const business = card.businesses as unknown as { name: string } | null
    const base: LoyaltyPassData = {
      issuerId,
      loyaltyCardId,
      customerCardId: '',
      businessName: business?.name ?? 'FideliTap',
      cardName: card.name,
      benefitDescription: card.benefit_description,
      stampsRequired: card.stamps_required,
      stampsCurrent: 0,
      uniqueCode: '',
      appUrl,
    }

    const classId = `${issuerId}.lc-${loyaltyCardId}`
    const classRes = await googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyClass/${classId}`, {
      method: 'PATCH',
      body: { ...classDesignFields(base, design), reviewStatus: 'UNDER_REVIEW' },
    })
    if (classRes.status === 404) return // nadie ha guardado esta tarjeta en Google Wallet todavía
    if (!classRes.ok) console.error('[google-wallet] class sync failed', classRes.status, await classRes.text())

    // Solo los clientes que pidieron el pase (tienen token de wallet).
    const { data: customers } = await supabase
      .from('customer_cards')
      .select('id, current_stamps')
      .eq('loyalty_card_id', loyaltyCardId)
      .not('wallet_auth_token', 'is', null)
      .limit(500)

    const list = customers ?? []
    for (let i = 0; i < list.length; i += 10) {
      await Promise.allSettled(
        list.slice(i, i + 10).map((cc) =>
          googleFetch(accessToken, `${GOOGLE_WALLET_BASE_URL}/loyaltyObject/${issuerId}.lo-${cc.id}`, {
            method: 'PATCH',
            body: objectDesignFields({ ...base, customerCardId: cc.id, stampsCurrent: cc.current_stamps }, design),
          }),
        ),
      )
    }
  } catch (err) {
    console.error('[google-wallet] design sync error', err)
  }
}
