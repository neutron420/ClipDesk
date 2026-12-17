import { sendApiError } from '../../../lib/apiHelpers.js'
import { moderateSponsorStatus, verifyModerationToken } from '../../../lib/sponsorDb.js'

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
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

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return res.status(200).send(`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Moderate Clipdesk Sponsor</title></head>
<body style="font-family:system-ui,sans-serif;max-width:420px;margin:64px auto;padding:0 16px;color:#111114">
  <h1 style="font-size:20px;margin:0 0 8px">Confirm ${escapeHtml(action)}</h1>
  <p style="color:#6e6e73;font-size:14px;line-height:1.5">Confirm updating sponsor <code>${escapeHtml(sponsorId)}</code> to <strong>${escapeHtml(action === 'approve' ? 'approved' : 'rejected')}</strong>.</p>
  <form method="POST" action="/api/sponsor/moderate">
    <input type="hidden" name="id" value="${escapeHtml(sponsorId)}" />
    <input type="hidden" name="action" value="${escapeHtml(action)}" />
    <input type="hidden" name="token" value="${escapeHtml(token)}" />
    <button type="submit" style="margin-top:12px;padding:10px 18px;border-radius:10px;border:0;background:#111114;color:#fff;font-size:14px;font-weight:600;cursor:pointer">
      Confirm ${escapeHtml(action)}
    </button>
  </form>
</body>
</html>`)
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

    return res.status(200).json({ ok: true, sponsor: updated })
  } catch (err) {
    return sendApiError(res, err, 'Moderation request failed.')
  }
}
