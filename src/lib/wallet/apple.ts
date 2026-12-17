import { isTrustedStorageUrl } from '@/lib/trusted-url'
import 'server-only'
import { PKPass } from 'passkit-generator'
import { readFileSync } from 'fs'
import { join } from 'path'
import { parseWalletDesign, renderCardArt, walletColors, APPLE_STRIP } from '@/lib/wallet/card-art'

interface ApplePassData {
  passTypeIdentifier: string
  teamIdentifier: string
  serialNumber: string
  authenticationToken: string
  organizationName: string
  description: string
  stampsCurrent: number
  stampsRequired: number
  benefitDescription: string
  uniqueCode: string
  appUrl: string
  /** design_config de la tarjeta (color, estilo, modo, fondo, ícono de sello, logo). */
  designConfig?: unknown
  /** loyalty_cards.logo_url (tarjetas creadas desde la app vieja). */
  fallbackLogoUrl?: string | null
  nextRewardLabel?: string | null
}

function rgb(hex: string): string {
  const clean = hex.replace('#', '')
  return `rgb(${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)})`
}

export async function generateApplePass(data: ApplePassData): Promise<Buffer> {
  if (!process.env.APPLE_WWDR_BASE64 || !process.env.APPLE_CERT_BASE64 || !process.env.APPLE_KEY_BASE64) {
    throw new Error('Missing Apple Wallet certificate env vars')
  }

  const wwdr = Buffer.from(process.env.APPLE_WWDR_BASE64, 'base64')
  const signerCert = Buffer.from(process.env.APPLE_CERT_BASE64, 'base64')
  const signerKey = Buffer.from(process.env.APPLE_KEY_BASE64, 'base64')
  const signerKeyPassphrase = process.env.APPLE_CERT_PASSPHRASE ?? ''

  // Iconos del pase en los tamaños que pide Apple (29/58/87 px). Si faltan los archivos,
  // un PNG mínimo evita que la firma falle.
  const fallbackPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIABQAABjE+ibYAAAAASUVORK5CYII=',
    'base64'
  )
  const readPublic = (file: string): Buffer => {
    try {
      return readFileSync(join(process.cwd(), 'public', file))
    } catch {
      return fallbackPng
    }
  }
  const iconBuffer = readPublic('wallet/pass-icon.png')
  const icon2xBuffer = readPublic('wallet/pass-icon@2x.png')
  const icon3xBuffer = readPublic('wallet/pass-icon@3x.png')

  const design = parseWalletDesign(data.designConfig, data.fallbackLogoUrl)
  const colors = walletColors(design)

  // Franja con los sellos y el diseño de la tarjeta (como la vista previa del editor).
  let strip: Buffer | null = null
  let strip2x: Buffer | null = null
  try {
    const opts = { stampsRequired: data.stampsRequired, filled: data.stampsCurrent }
    ;[strip, strip2x] = await Promise.all([
      renderCardArt(design, { ...APPLE_STRIP, ...opts }),
      renderCardArt(design, { width: APPLE_STRIP.width * 2, height: APPLE_STRIP.height * 2, ...opts }),
    ])
  } catch (err) {
    console.error('[apple-wallet] strip render failed', err)
  }

  // Attempt to fetch business logo for the pass
  let logoBuffer: Buffer = icon3xBuffer // fallback to icon
  if (design.logoUrl && isTrustedStorageUrl(design.logoUrl)) {
    try {
      const logoRes = await fetch(design.logoUrl, { signal: AbortSignal.timeout(3000) })
      if (logoRes.ok) {
        const arrayBuf = await logoRes.arrayBuffer()
        logoBuffer = Buffer.from(arrayBuf)
      }
    } catch {
      // Logo fetch failed — use icon fallback silently
    }
  }

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: data.passTypeIdentifier,
    serialNumber: data.serialNumber,
    teamIdentifier: data.teamIdentifier,
    organizationName: data.organizationName,
    description: data.description,
    backgroundColor: rgb(colors.background),
    foregroundColor: rgb(colors.foreground),
    labelColor: rgb(colors.label),
    logoText: data.organizationName,
    webServiceURL: `${data.appUrl}/api/wallet/apple/updates`,
    authenticationToken: data.authenticationToken,
    storeCard: {
      // Sin primaryFields: en storeCard se dibujan encima de la franja y taparían los sellos.
      primaryFields: [],
      headerFields: [
        {
          key: 'stamps',
          label: 'Sellos',
          value: `${data.stampsCurrent} / ${data.stampsRequired}`,
          changeMessage: 'Sellos: %@',
        },
      ],
      secondaryFields: [
        {
          key: 'benefit',
          label: 'Premio',
          value: data.benefitDescription,
        },
      ],
      auxiliaryFields: [
        {
          key: 'next_reward',
          label: 'Próximo premio',
          value: data.nextRewardLabel ?? data.benefitDescription,
        },
      ],
      backFields: [
        {
          key: 'code',
          label: 'Tu código único',
          value: data.uniqueCode,
        },
      ],
    },
    barcodes: [
      {
        message: data.uniqueCode,
        format: 'PKBarcodeFormatQR',
        messageEncoding: 'iso-8859-1',
      },
    ],
    barcode: {
      message: data.uniqueCode,
      format: 'PKBarcodeFormatQR',
      messageEncoding: 'iso-8859-1',
    },
  }

  const pass = new PKPass(
    {
      'pass.json': Buffer.from(JSON.stringify(passJson)),
      'icon.png': iconBuffer,
      'icon@2x.png': icon2xBuffer,
      'icon@3x.png': icon3xBuffer,
      'logo.png': logoBuffer,
      'logo@2x.png': logoBuffer,
      ...(strip && strip2x ? { 'strip.png': strip, 'strip@2x.png': strip2x } : {}),
    },
    {
      wwdr,
      signerCert,
      signerKey,
      signerKeyPassphrase,
    }
  )

  return pass.getAsBuffer()
}
