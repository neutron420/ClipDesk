import { getRequestSiteUrl, readRawBody, sendApiError } from '../../../lib/apiHelpers.js'
import { verifyDodoWebhookSignature } from '../../../lib/dodoPayments.js'
import {
  createModerationToken,
  getServerSponsorSettings,
  recordPaymentWebhook,
} from '../../../lib/sponsorDb.js'

const MAX_WEBHOOK_BYTES = 512 * 1024

export const config = {
  api: {
    bodyParser: false,
  },
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const rawBuffer = await readRawBody(req, MAX_WEBHOOK_BYTES)
    const rawBody = rawBuffer.toString('utf8')
    const { webhookId, event } = verifyDodoWebhookSignature({
      rawBody,
      headers: req.headers,
    })

    if (event?.type !== 'payment.succeeded') {
      return res.status(200).json({ received: true, ignored: event?.type || 'unknown' })
    }

    const data = event?.data || {}
    const sponsorId = typeof data?.metadata?.sponsor_id === 'string'
      ? data.metadata.sponsor_id
      : null
    const sessionId = data?.checkout_session_id || data?.session_id || null
    const paymentId = data?.payment_id || null

    if (!sponsorId && !sessionId) {
      return res.status(200).json({ received: true, unmatched: true })
    }

    const settings = getServerSponsorSettings()
    const result = await recordPaymentWebhook({
      webhookId,
      eventType: event.type,
      sponsorId,
      sessionId,
      paymentId,
      autoApprove: settings.autoApprove,
    })

    if (!result.duplicate && result.sponsor && result.sponsor.status === 'paid' && process.env.SPONSOR_ADMIN_SECRET) {
      const siteUrl = getRequestSiteUrl(req)
      const approveToken = createModerationToken(result.sponsor.id, 'approve')
      console.info(
        `[Clipdesk Sponsor] Paid awaiting approval: ${result.sponsor.brandName} -> ${siteUrl}/api/sponsor/moderate?id=${encodeURIComponent(result.sponsor.id)}&action=approve&token=${approveToken}`,
      )
    }

    return res.status(200).json({
      received: true,
      duplicate: result.duplicate,
      status: result.sponsor?.status || null,
    })
  } catch (err) {
    console.error('Sponsor webhook error:', err?.message || err)
    return sendApiError(res, err, 'Webhook processing failed.')
  }
}
