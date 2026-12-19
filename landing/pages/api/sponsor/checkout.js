import crypto from 'node:crypto'
import { getRequestSiteUrl, sendApiError } from '../../../lib/apiHelpers.js'
import { createDodoCheckoutSession, getDodoConfig } from '../../../lib/dodoPayments.js'
import { validateSponsorInput } from '../../../lib/sponsorConfig.js'
import {
  attachDodoSession,
  countOccupiedSlots,
  createPendingSponsor,
  getServerSponsorSettings,
  markSponsorFailedOrRejected,
} from '../../../lib/sponsorDb.js'
import { isTrustedR2LogoUrl } from '../../../lib/sponsorStorage.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  let stage = 'validation'
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const check = validateSponsorInput(body)
    if (!check.valid) {
      const firstError = Object.values(check.errors)[0]
      return res.status(400).json({ error: firstError, fields: check.errors })
    }

    const logoUrl = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : ''
    const logoKey = typeof body.logoKey === 'string' ? body.logoKey.trim() : ''
    if (!isTrustedR2LogoUrl(logoUrl, logoKey)) {
      return res.status(400).json({ error: 'Please upload a valid brand logo before continuing.' })
    }

    stage = 'configuration'
    const siteUrl = getRequestSiteUrl(req)
    getDodoConfig()
    stage = 'capacity'
    const settings = getServerSponsorSettings()
    const occupied = await countOccupiedSlots()
    if (occupied >= settings.totalSlots) {
      return res.status(409).json({ error: 'All sponsor slots are currently filled.' })
    }

    stage = 'insert'
    const sponsorId = crypto.randomUUID()
    await createPendingSponsor({
      id: sponsorId,
      brandName: check.data.brandName,
      productUrl: check.data.productUrl,
      description: check.data.description,
      email: check.data.email,
      logoUrl,
      logoKey,
      bgColor: check.data.bgColor,
      amountCents: settings.priceCents,
      currency: settings.currency,
    })

    try {
      stage = 'checkout'
      const session = await createDodoCheckoutSession({
        sponsorId,
        brandName: check.data.brandName,
        email: check.data.email,
        returnUrl: `${siteUrl}/?sponsor_success=true`,
      })

      if (session.sessionId) {
        stage = 'save_session'
        await attachDodoSession(sponsorId, session.sessionId)
      }

      return res.status(200).json({ checkoutUrl: session.checkoutUrl })
    } catch (checkoutErr) {
      await markSponsorFailedOrRejected(sponsorId).catch(() => {})
      throw checkoutErr
    }
  } catch (err) {
    console.error('Sponsor checkout error:', {
      stage, code: err?.code || err?.name, status: err?.providerStatus, requestId: err?.requestId,
    })
    if (err?.code === 'LIVE_PAYMENTS_DISABLED') {
      return res.status(503).json({ code: err.code, error: 'Sponsor payments are not available yet.' })
    }
    if (err?.name === 'SponsorServiceConfigError') {
      return res.status(503).json({ error: 'Checkout is temporarily unavailable.' })
    }
    return sendApiError(res, err, 'Failed to create checkout session.')
  }
}
