import { sendApiError } from '../../lib/apiHelpers.js'
import {
  getServerSponsorSettings,
  isDatabaseConfigured,
  listApprovedSponsors,
} from '../../lib/sponsorDb.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const settings = getServerSponsorSettings()

  if (!isDatabaseConfigured()) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({
      configured: false,
      totalSlots: settings.totalSlots,
      priceCents: settings.priceCents,
      currency: settings.currency,
      sponsors: [],
    })
  }

  try {
    const sponsors = await listApprovedSponsors(settings.totalSlots)
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
    return res.status(200).json({
      configured: true,
      totalSlots: settings.totalSlots,
      priceCents: settings.priceCents,
      currency: settings.currency,
      sponsors,
    })
  } catch (err) {
    return sendApiError(res, err, 'Unable to load sponsors right now.')
  }
}
