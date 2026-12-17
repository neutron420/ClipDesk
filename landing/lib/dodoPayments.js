import crypto from 'node:crypto'
import { SponsorServiceConfigError } from './sponsorDb.js'

const WEBHOOK_TOLERANCE_SECONDS = 300

export class WebhookVerificationError extends Error {
  constructor(message) {
    super(message)
    this.name = 'WebhookVerificationError'
    this.statusCode = 401
  }
}

export function getDodoConfig() {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim()
  const productId = process.env.DODO_SPONSOR_PRODUCT_ID?.trim()

  if (!apiKey || !productId) {
    throw new SponsorServiceConfigError(
      'Dodo Payments is not configured (set DODO_PAYMENTS_API_KEY and DODO_SPONSOR_PRODUCT_ID).',
    )
  }

  const isLive =
    process.env.DODO_PAYMENTS_ENVIRONMENT === 'live' || apiKey.startsWith('dodo_live_')

  return {
    apiKey,
    productId,
    baseUrl: isLive ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com',
  }
}

export async function createDodoCheckoutSession({ sponsorId, brandName, email, returnUrl }) {
  const config = getDodoConfig()

  const response = await fetch(`${config.baseUrl}/checkouts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      product_cart: [{ product_id: config.productId, quantity: 1 }],
      customer: { email, name: brandName },
      return_url: returnUrl,
      metadata: {
        sponsor_id: sponsorId,
      },
    }),
  })

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const err = new Error(payload?.message || payload?.error || 'Failed to create Dodo Payments checkout session.')
    err.statusCode = 502
    throw err
  }

  if (!payload?.checkout_url) {
    const err = new Error('No checkout_url returned from Dodo Payments.')
    err.statusCode = 502
    throw err
  }

  return {
    sessionId: payload.session_id || null,
    checkoutUrl: payload.checkout_url,
  }
}

export function verifyDodoWebhookSignature({
  rawBody,
  headers,
  secret = process.env.DODO_PAYMENTS_WEBHOOK_SECRET,
  nowSeconds = Math.floor(Date.now() / 1000),
}) {
  if (!secret || !secret.trim()) {
    throw new SponsorServiceConfigError('DODO_PAYMENTS_WEBHOOK_SECRET is not configured.')
  }

  const webhookId = headers['webhook-id'] || headers['Webhook-Id']
  const webhookTimestamp = headers['webhook-timestamp'] || headers['Webhook-Timestamp']
  const webhookSignature = headers['webhook-signature'] || headers['Webhook-Signature']

  if (!webhookId || !webhookTimestamp || !webhookSignature) {
    throw new WebhookVerificationError('Missing Standard Webhooks verification headers.')
  }

  const tsNum = Number(webhookTimestamp)
  if (!Number.isFinite(tsNum) || Math.abs(nowSeconds - tsNum) > WEBHOOK_TOLERANCE_SECONDS) {
    throw new WebhookVerificationError('Webhook timestamp is outside the valid tolerance window.')
  }

  const rawSecret = secret.trim().startsWith('whsec_') ? secret.trim().slice(6) : secret.trim()
  const key = Buffer.from(rawSecret, 'base64')
  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`
  const expectedSig = crypto.createHmac('sha256', key).update(signedContent, 'utf8').digest('base64')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')

  const signatures = String(webhookSignature).trim().split(/\s+/)
  let matched = false

  for (const part of signatures) {
    const [version, value] = part.split(',')
    if (version !== 'v1' || !value) continue
    const providedBuf = Buffer.from(value, 'utf8')
    if (providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      matched = true
      break
    }
  }

  if (!matched) {
    throw new WebhookVerificationError('Invalid Dodo webhook signature.')
  }

  try {
    return {
      webhookId: String(webhookId),
      event: JSON.parse(rawBody),
    }
  } catch {
    throw new WebhookVerificationError('Malformed JSON in webhook payload.')
  }
}
