import { getRequestSiteUrl, readRawBody, sendApiError } from '../../../lib/apiHelpers.js'
import { verifyDodoWebhookSignature } from '../../../lib/dodoPayments.js'
import {
  createModerationToken,
  getServerSponsorSettings,
  recordPaymentWebhook,
} from '../../../lib/sponsorDb.js'
import {
  sendSponsorAdminEmail,
  sendSponsorApprovedEmail,
} from '../../../lib/sponsorMailer.js'

const MAX_WEBHOOK_BYTES = 512 * 1024

export const config = {
  api: {
    bodyParser: false,
  },
}

function buildModerationLinks(siteUrl, sponsorId) {
  if (!process.env.SPONSOR_ADMIN_SECRET || process.env.SPONSOR_ADMIN_SECRET.length < 16) {
    return { approveUrl: null, rejectUrl: null }
  }
  const encodedId = encodeURIComponent(sponsorId)
  const approveToken = createModerationToken(sponsorId, 'approve')
  const rejectToken = createModerationToken(sponsorId, 'reject')
  return {
    approveUrl: `${siteUrl}/api/sponsor/moderate?id=${encodedId}&action=approve&token=${approveToken}`,
    rejectUrl: `${siteUrl}/api/sponsor/moderate?id=${encodedId}&action=reject&token=${rejectToken}`,
  }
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

    let adminEmailSent = false
    let sponsorEmailSent = false

    if (!result.duplicate && result.sponsor) {
      const siteUrl = getRequestSiteUrl(req)
      const { approveUrl, rejectUrl } = buildModerationLinks(siteUrl, result.sponsor.id)

      try {
        const adminDelivery = await sendSponsorAdminEmail({
          sponsor: result.sponsor,
          siteUrl,
          approveUrl,
          rejectUrl,
        })
        adminEmailSent = adminDelivery.sent
      } catch (mailErr) {
        console.error('Sponsor admin email error:', mailErr?.message || mailErr)
      }

      if (result.sponsor.status === 'approved') {
        try {
          const sponsorDelivery = await sendSponsorApprovedEmail({
            sponsor: result.sponsor,
            siteUrl,
          })
          sponsorEmailSent = sponsorDelivery.sent
        } catch (mailErr) {
          console.error('Sponsor live email error:', mailErr?.message || mailErr)
        }
      } else if (!adminEmailSent && approveUrl) {
        console.info(
          `[Clipdesk Sponsor] Paid awaiting approval: ${result.sponsor.brandName} -> ${approveUrl}`,
        )
      }
    }

    return res.status(200).json({
      received: true,
      duplicate: result.duplicate,
      status: result.sponsor?.status || null,
      adminEmailSent,
      sponsorEmailSent,
    })
  } catch (err) {
    console.error('Sponsor webhook error:', err?.message || err)
    return sendApiError(res, err, 'Webhook processing failed.')
  }
}
