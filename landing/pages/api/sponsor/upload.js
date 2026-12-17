import { readRawBody, sendApiError } from '../../../lib/apiHelpers.js'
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
    console.error('Sponsor logo upload error:', err?.message || err)
    return sendApiError(res, err, 'Failed to upload logo.')
  }
}
