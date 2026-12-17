import crypto from 'node:crypto'
import { neon } from '@neondatabase/serverless'
import {
  DEFAULT_SPONSOR_CURRENCY,
  DEFAULT_SPONSOR_PRICE_CENTS,
  DEFAULT_TOTAL_SPONSOR_SLOTS,
} from './sponsorConfig.js'

export class SponsorServiceConfigError extends Error {
  constructor(message) {
    super(message)
    this.name = 'SponsorServiceConfigError'
    this.statusCode = 503
  }
}

export function getServerSponsorSettings() {
  const totalSlotsRaw = Number(process.env.SPONSOR_TOTAL_SLOTS)
  const priceCentsRaw = Number(process.env.SPONSOR_PRICE_CENTS)
  const rawCurrency = process.env.SPONSOR_CURRENCY?.trim()?.toUpperCase()
  const currency = rawCurrency === 'USD' || rawCurrency === 'INR' ? rawCurrency : DEFAULT_SPONSOR_CURRENCY
  return {
    totalSlots: Number.isInteger(totalSlotsRaw) && totalSlotsRaw > 0
      ? totalSlotsRaw
      : DEFAULT_TOTAL_SPONSOR_SLOTS,
    priceCents: Number.isInteger(priceCentsRaw) && priceCentsRaw > 0
      ? priceCentsRaw
      : DEFAULT_SPONSOR_PRICE_CENTS,
    currency,
    autoApprove: process.env.SPONSOR_AUTO_APPROVE === 'true',
  }
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim())
}

export function getSql() {
  if (!isDatabaseConfigured()) {
    throw new SponsorServiceConfigError('Neon database is not configured (DATABASE_URL is missing).')
  }
  return neon(process.env.DATABASE_URL)
}

export async function listApprovedSponsors(limit = DEFAULT_TOTAL_SPONSOR_SLOTS) {
  const sql = getSql()
  const rows = await sql`
    SELECT
      id,
      brand_name AS "brandName",
      product_url AS "productUrl",
      description,
      logo_url AS "logoUrl",
      bg_color AS "bgColor"
    FROM sponsors
    WHERE status = 'approved'
    ORDER BY COALESCE(approved_at, paid_at, created_at) ASC
    LIMIT ${limit}
  `
  return rows
}

export async function countOccupiedSlots() {
  const sql = getSql()
  const rows = await sql`
    SELECT COUNT(*)::int AS count
    FROM sponsors
    WHERE status IN ('paid', 'approved')
  `
  return rows[0]?.count ?? 0
}

export async function createPendingSponsor({
  id,
  brandName,
  productUrl,
  description,
  email,
  logoUrl,
  logoKey,
  bgColor,
  amountCents,
  currency = DEFAULT_SPONSOR_CURRENCY,
}) {
  const sql = getSql()
  const rows = await sql`
    INSERT INTO sponsors (
      id,
      brand_name,
      product_url,
      description,
      email,
      logo_url,
      logo_key,
      bg_color,
      status,
      amount_cents,
      currency
    )
    VALUES (
      ${id},
      ${brandName},
      ${productUrl},
      ${description},
      ${email},
      ${logoUrl},
      ${logoKey},
      ${bgColor},
      'pending_payment',
      ${amountCents},
      ${currency}
    )
    RETURNING id
  `
  return rows[0]
}

export async function attachDodoSession(sponsorId, sessionId) {
  const sql = getSql()
  await sql`
    UPDATE sponsors
    SET dodo_session_id = ${sessionId}
    WHERE id = ${sponsorId}
  `
}

export async function markSponsorFailedOrRejected(sponsorId) {
  const sql = getSql()
  await sql`
    UPDATE sponsors
    SET status = 'rejected'
    WHERE id = ${sponsorId} AND status = 'pending_payment'
  `
}

export async function recordPaymentWebhook({
  webhookId,
  eventType,
  sponsorId,
  sessionId,
  paymentId,
  autoApprove = false,
}) {
  const sql = getSql()

  const inserted = await sql`
    INSERT INTO sponsor_webhook_events (webhook_id, event_type, sponsor_id)
    VALUES (${webhookId}, ${eventType}, ${sponsorId || null})
    ON CONFLICT (webhook_id) DO NOTHING
    RETURNING webhook_id
  `
  if (inserted.length === 0) {
    return { duplicate: true, sponsor: null }
  }

  const nextStatus = autoApprove ? 'approved' : 'paid'
  const approvedAt = autoApprove ? new Date().toISOString() : null

  const updated = sponsorId
    ? await sql`
        UPDATE sponsors
        SET
          status = CASE WHEN status = 'approved' THEN 'approved' ELSE ${nextStatus} END,
          dodo_payment_id = COALESCE(${paymentId || null}, dodo_payment_id),
          dodo_session_id = COALESCE(${sessionId || null}, dodo_session_id),
          paid_at = COALESCE(paid_at, now()),
          approved_at = COALESCE(approved_at, ${approvedAt}::timestamptz)
        WHERE id = ${sponsorId}
        RETURNING
          id,
          brand_name AS "brandName",
          product_url AS "productUrl",
          description,
          email,
          logo_url AS "logoUrl",
          amount_cents AS "amountCents",
          currency,
          dodo_payment_id AS "dodoPaymentId",
          status
      `
    : await sql`
        UPDATE sponsors
        SET
          status = CASE WHEN status = 'approved' THEN 'approved' ELSE ${nextStatus} END,
          dodo_payment_id = COALESCE(${paymentId || null}, dodo_payment_id),
          paid_at = COALESCE(paid_at, now()),
          approved_at = COALESCE(approved_at, ${approvedAt}::timestamptz)
        WHERE dodo_session_id = ${sessionId}
        RETURNING
          id,
          brand_name AS "brandName",
          product_url AS "productUrl",
          description,
          email,
          logo_url AS "logoUrl",
          amount_cents AS "amountCents",
          currency,
          dodo_payment_id AS "dodoPaymentId",
          status
      `

  return { duplicate: false, sponsor: updated[0] || null }
}

export async function moderateSponsorStatus(sponsorId, action) {
  if (action !== 'approve' && action !== 'reject') {
    throw new Error('Invalid moderation action')
  }
  const sql = getSql()
  const nextStatus = action === 'approve' ? 'approved' : 'rejected'
  const approvedAt = action === 'approve' ? new Date().toISOString() : null
  const rows = await sql`
    WITH prev AS (
      SELECT status FROM sponsors WHERE id = ${sponsorId}
    )
    UPDATE sponsors
    SET
      status = ${nextStatus},
      approved_at = COALESCE(approved_at, ${approvedAt}::timestamptz)
    FROM prev
    WHERE sponsors.id = ${sponsorId}
    RETURNING
      sponsors.id,
      sponsors.brand_name AS "brandName",
      sponsors.product_url AS "productUrl",
      sponsors.description,
      sponsors.email,
      sponsors.logo_url AS "logoUrl",
      sponsors.status,
      prev.status AS "previousStatus"
  `
  return rows[0] || null
}

function getAdminSecret() {
  const secret = process.env.SPONSOR_ADMIN_SECRET
  if (!secret || secret.length < 16) {
    throw new SponsorServiceConfigError('SPONSOR_ADMIN_SECRET is missing or too short.')
  }
  return secret
}

export function createModerationToken(sponsorId, action) {
  return crypto
    .createHmac('sha256', getAdminSecret())
    .update(`${sponsorId}:${action}`)
    .digest('hex')
}

export function verifyModerationToken(sponsorId, action, token) {
  if (typeof token !== 'string' || !sponsorId || !action) return false
  try {
    const expected = Buffer.from(createModerationToken(sponsorId, action), 'utf8')
    const provided = Buffer.from(token, 'utf8')
    if (expected.length !== provided.length) return false
    return crypto.timingSafeEqual(expected, provided)
  } catch {
    return false
  }
}
