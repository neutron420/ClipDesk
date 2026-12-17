import crypto from 'node:crypto'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { MAX_LOGO_BYTES } from './sponsorConfig.js'
import { SponsorServiceConfigError } from './sponsorDb.js'

const DANGEROUS_SVG_RE =
  /<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|\bon[a-z]+\s*=|javascript:|data:text\/html/i

export function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim()
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim()
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.R2_BUCKET_NAME?.trim()
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim()?.replace(/\/+$/, '')

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) {
    throw new SponsorServiceConfigError(
      'Cloudflare R2 storage is not configured (set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_PUBLIC_BASE_URL).',
    )
  }
  if (!/^[a-z0-9]+$/i.test(accountId) || !/^[a-z0-9-]{3,63}$/.test(bucket) ||
      !URL.canParse(publicBaseUrl) || !publicBaseUrl.startsWith('https://')) {
    throw new SponsorServiceConfigError('Invalid R2 account, bucket or public URL.')
  }

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl,
  }
}

export function createLogoClient(r2) {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${r2.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: r2.accessKeyId,
      secretAccessKey: r2.secretAccessKey,
    },
    maxAttempts: 2,
  })
}

export function inspectImageBuffer(buffer, declaredMime = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { valid: false, reason: 'Logo file is empty.' }
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    return { valid: false, reason: 'Logo must be 2 MB or smaller.' }
  }

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { valid: true, ext: 'png', contentType: 'image/png' }
  }

  // JPEG magic: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: 'jpg', contentType: 'image/jpeg' }
  }

  // WebP magic: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, ext: 'webp', contentType: 'image/webp' }
  }

  // Strict SVG check (only if declared as SVG or clean XML/SVG header and contains no active content)
  const headText = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('utf8').trimStart()
  const looksLikeSvg =
    (declaredMime.toLowerCase().includes('svg') || headText.startsWith('<svg') || headText.startsWith('<?xml')) &&
    /<svg[\s>]/i.test(headText)

  if (looksLikeSvg) {
    const fullText = buffer.toString('utf8')
    if (DANGEROUS_SVG_RE.test(fullText)) {
      return { valid: false, reason: 'SVG contains unsupported scripting or embedded elements.' }
    }
    return { valid: true, ext: 'svg', contentType: 'image/svg+xml' }
  }

  return { valid: false, reason: 'Unsupported logo format. Please upload a PNG, JPG, WebP, or SVG image.' }
}

export async function uploadSponsorLogo({ buffer, declaredMime }) {
  const inspection = inspectImageBuffer(buffer, declaredMime)
  if (!inspection.valid) {
    const err = new Error(inspection.reason)
    err.statusCode = 400
    throw err
  }

  const r2 = getR2Config()
  const client = createLogoClient(r2)
  const key = `pending/${crypto.randomUUID()}.${inspection.ext}`
  try {
    await client.send(new PutObjectCommand({
      Bucket: r2.bucket,
      Key: key,
      Body: buffer,
      ContentLength: buffer.length,
      ContentType: inspection.contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }), { abortSignal: AbortSignal.timeout(15000) })
  } finally {
    client.destroy()
  }

  return {
    logoKey: key,
    logoUrl: `${r2.publicBaseUrl}/${key}`,
    contentType: inspection.contentType,
  }
}

export function isTrustedR2LogoUrl(logoUrl, logoKey) {
  if (typeof logoUrl !== 'string' || typeof logoKey !== 'string') return false
  if (!/^(pending|approved)\/[a-f0-9-]{36}\.(png|jpg|webp|svg)$/i.test(logoKey)) return false

  try {
    const r2 = getR2Config()
    return logoUrl === `${r2.publicBaseUrl}/${logoKey}`
  } catch {
    return false
  }
}
