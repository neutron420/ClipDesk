import { readRawBody } from '../../../lib/apiHelpers.js'
import { MAX_LOGO_BYTES } from '../../../lib/sponsorConfig.js'
import { uploadSponsorLogo } from '../../../lib/sponsorStorage.js'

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
    const buffer = await readRawBody(req, MAX_LOGO_BYTES)
    const declaredMime = String(req.headers['x-logo-type'] || req.headers['content-type'] || '')
    const result = await uploadSponsorLogo({ buffer, declaredMime })
    return res.status(200).json(result)
  } catch (err) {
    if (err?.statusCode === 400 || err?.statusCode === 413) {
      return res.status(err.statusCode).json({
        error: err.statusCode === 413 ? 'Logo must be 2 MB or smaller.' : err.message,
      })
    }
    const denied = err?.name === 'AccessDenied' || err?.$metadata?.httpStatusCode === 403
    console.error('Sponsor logo upload failed', {
      code: err?.code || err?.name,
      status: err?.$metadata?.httpStatusCode,
      requestId: err?.$metadata?.requestId,
      hint: denied ? 'Check R2 Object Read & Write permission for the configured bucket.' : undefined,
    })
    return res.status(503).json({
      error: 'Logo uploads are temporarily unavailable. Please try again later.',
    })
  }
}
