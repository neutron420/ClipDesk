import { escapeHtml, getRequestSiteUrl, sendApiError } from '../../../lib/apiHelpers.js'
import { moderateSponsorStatus, verifyModerationToken } from '../../../lib/sponsorDb.js'
import { sendSponsorApprovedEmail } from '../../../lib/sponsorMailer.js'

function renderModerationPage({ title, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:48px 16px;background:#f4f4f5;color:#18181b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <main style="max-width:440px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;padding:28px;">
    ${bodyHtml}
  </main>
</body>
</html>`
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const sponsorId = typeof req.query.id === 'string' ? req.query.id.trim() : ''
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : ''
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : ''

    if (!sponsorId || (action !== 'approve' && action !== 'reject')) {
      return res.status(400).send('Invalid moderation link.')
    }

    let valid = false
    try {
      valid = verifyModerationToken(sponsorId, action, token)
    } catch (err) {
      return sendApiError(res, err, 'Moderation unavailable.')
    }
    if (!valid) {
      return res.status(403).send('Invalid or expired moderation signature.')
    }

    const actionLabel = action === 'approve' ? 'Approve & publish' : 'Reject sponsor'
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).send(renderModerationPage({
      title: 'Moderate Clipdesk Sponsor',
      bodyHtml: `
        <h1 style="font-size:18px;font-weight:600;margin:0 0 8px;">${escapeHtml(actionLabel)}</h1>
        <p style="margin:0 0 18px;color:#52525b;font-size:14px;line-height:1.5;">
          Confirm updating sponsor <code style="font-size:12px;color:#18181b;">${escapeHtml(sponsorId)}</code> to <strong>${escapeHtml(action === 'approve' ? 'approved' : 'rejected')}</strong>.
        </p>
        <form method="POST" action="/api/sponsor/moderate">
          <input type="hidden" name="id" value="${escapeHtml(sponsorId)}" />
          <input type="hidden" name="action" value="${escapeHtml(action)}" />
          <input type="hidden" name="token" value="${escapeHtml(token)}" />
          <button type="submit" style="padding:10px 18px;border-radius:9px;border:0;background:#18181b;color:#ffffff;font-size:13px;font-weight:600;cursor:pointer;">
            ${escapeHtml(actionLabel)}
          </button>
        </form>
      `,
    }))
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {}
    const sponsorId = typeof body.id === 'string' ? body.id.trim() : ''
    const action = typeof body.action === 'string' ? body.action.trim() : ''
    const token = typeof body.token === 'string' ? body.token.trim() : ''

    if (!sponsorId || (action !== 'approve' && action !== 'reject')) {
      return res.status(400).json({ error: 'Missing valid sponsor id or action (approve | reject).' })
    }

    if (!verifyModerationToken(sponsorId, action, token)) {
      return res.status(403).json({ error: 'Invalid or missing moderation signature.' })
    }

    const updated = await moderateSponsorStatus(sponsorId, action)
    if (!updated) {
      return res.status(404).json({ error: 'Sponsor record not found.' })
    }

    let emailSent = false
    if (updated.status === 'approved' && updated.previousStatus !== 'approved') {
      try {
        const delivery = await sendSponsorApprovedEmail({
          sponsor: updated,
          siteUrl: getRequestSiteUrl(req),
        })
        emailSent = delivery.sent
      } catch (mailErr) {
        console.error('Sponsor approval email error:', mailErr?.message || mailErr)
      }
    }

    if (String(req.headers.accept || '').includes('text/html')) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      const statusSummary = updated.status === 'approved'
        ? `${updated.brandName} is now live in the Sponsors section.`
        : `${updated.brandName} has been marked as rejected.`
      const emailNote = updated.status === 'approved'
        ? (emailSent
          ? ` A confirmation email was sent to ${updated.email}.`
          : ' Confirmation email was skipped because Gmail SMTP is not configured.')
        : ''

      return res.status(200).send(renderModerationPage({
        title: `${updated.brandName} — ${updated.status}`,
        bodyHtml: `
          <h1 style="font-size:18px;font-weight:600;margin:0 0 8px;">${escapeHtml(updated.status === 'approved' ? 'Sponsor published' : 'Sponsor rejected')}</h1>
          <p style="margin:0 0 20px;color:#52525b;font-size:14px;line-height:1.5;">
            ${escapeHtml(statusSummary)}${escapeHtml(emailNote)}
          </p>
          <a href="/#sponsor" style="display:inline-block;padding:10px 16px;border-radius:9px;background:#18181b;color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;">
            View Sponsors section
          </a>
        `,
      }))
    }

    return res.status(200).json({ ok: true, sponsor: updated, emailSent })
  } catch (err) {
    return sendApiError(res, err, 'Moderation request failed.')
  }
}
