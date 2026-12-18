import { isTrustedStorageUrl } from '@/lib/trusted-url'
import 'server-only'
import { PKPass } from 'passkit-generator'
import { readFileSync } from 'fs'
import { join } from 'path'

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
  /** Fin de vigencia de la tarjeta; el pase se muestra vencido desde esa fecha. */
  expiresAt?: string | null
  uniqueCode: string
  appUrl: string
  color?: string | null
  logoUrl?: string | null
  nextRewardLabel?: string | null
}

/** expires_at → fin del día en Colombia (UTC-5), en ISO 8601 con zona, como pide Wallet. */
function passExpiry(expiresAt: string | null | undefined): { value: string } | null {
  if (!expiresAt) return null
  const d = new Date(expiresAt)
  if (Number.isNaN(d.getTime())) return null
  const midnightUtc = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0
  return { value: midnightUtc ? `${d.toISOString().slice(0, 10)}T23:59:59-05:00` : d.toISOString() }
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgb(${r}, ${g}, ${b})`
}

function isLightColor(hex: string): boolean {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  // Perceived luminance
  return (r * 299 + g * 587 + b * 114) / 1000 > 140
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

  // Attempt to fetch business logo for the pass
  let logoBuffer: Buffer = icon3xBuffer // fallback to icon
  if (data.logoUrl && isTrustedStorageUrl(data.logoUrl)) {
    try {
      const logoRes = await fetch(data.logoUrl, { signal: AbortSignal.timeout(3000) })
      if (logoRes.ok) {
        const arrayBuf = await logoRes.arrayBuffer()
        logoBuffer = Buffer.from(arrayBuf)
      }
    } catch {
      // Logo fetch failed — use icon fallback silently
    }
  }

  const expiry = passExpiry(data.expiresAt)
  const passJson = {
    formatVersion: 1,
    ...(expiry ? { expirationDate: expiry.value } : {}),
    passTypeIdentifier: data.passTypeIdentifier,
    serialNumber: data.serialNumber,
    teamIdentifier: data.teamIdentifier,
    organizationName: data.organizationName,
    description: data.description,
    backgroundColor: data.color && /^#[0-9A-Fa-f]{6}$/.test(data.color)
      ? hexToRgb(data.color)
      : 'rgb(15, 23, 42)',
    foregroundColor: data.color && /^#[0-9A-Fa-f]{6}$/.test(data.color) && isLightColor(data.color)
      ? 'rgb(15, 23, 42)'
      : 'rgb(255, 255, 255)',
    labelColor: data.color && /^#[0-9A-Fa-f]{6}$/.test(data.color) && isLightColor(data.color)
      ? 'rgb(80, 80, 80)'
      : 'rgb(200, 210, 220)',
    webServiceURL: `${data.appUrl}/api/wallet/apple/updates`,
    authenticationToken: data.authenticationToken,
    storeCard: {
      primaryFields: [
        {
          key: 'stamps',
          label: 'Sellos',
          value: `${data.stampsCurrent} / ${data.stampsRequired}`,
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
        ...(expiry ? [{ key: 'expires', label: 'Vence', value: expiry.value, dateStyle: 'PKDateStyleMedium', textAlignment: 'PKTextAlignmentRight' }] : []),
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
