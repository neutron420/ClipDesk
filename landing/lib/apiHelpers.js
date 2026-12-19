export async function readRawBody(req, maxBytes) {
  const contentLength = Number(req.headers['content-length'] || 0)
  if (contentLength > maxBytes) {
    const err = new Error('Request payload exceeds maximum allowed size.')
    err.statusCode = 413
    throw err
  }

  const chunks = []
  let total = 0

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) {
      const err = new Error('Request payload exceeds maximum allowed size.')
      err.statusCode = 413
      throw err
    }
    chunks.push(buf)
  }

  return Buffer.concat(chunks)
}

export function getRequestSiteUrl(req) {
  const configured = process.env.SITE_URL?.trim()?.replace(/\/+$/, '')
  // Never use a local development URL or caller-controlled Host for Vercel callbacks.
  if (process.env.VERCEL === '1') {
    const deployed = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
    for (const candidate of [configured, deployed && `https://${deployed}`]) {
      if (!candidate || !URL.canParse(candidate)) continue
      const url = new URL(candidate)
      if (url.protocol === 'https:' && !url.username && !url.password &&
          !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(url.hostname)) {
        return url.origin
      }
    }
    throw new Error('Missing public site URL')
  }
  if (configured) return configured
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim()
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3080')
    .split(',')[0]
    .trim()
  return `${proto}://${host}`
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function sendApiError(res, err, fallbackMessage = 'Internal server error') {
  const status = Number.isInteger(err?.statusCode) ? err.statusCode : 500
  const message = status < 500 || err?.name === 'SponsorServiceConfigError'
    ? err.message
    : fallbackMessage
  return res.status(status).json({ error: message })
}
