export const DEFAULT_TOTAL_SPONSOR_SLOTS = 7
export const DEFAULT_SPONSOR_PRICE_CENTS = 120000
export const DEFAULT_SPONSOR_CURRENCY = 'INR'
export const MAX_LOGO_BYTES = 2 * 1024 * 1024

export const ALLOWED_BG_COLORS = ['#ffffff']

export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'fnaticritesh2004@gmail.com'

export const SUPPORT_X_URL = process.env.NEXT_PUBLIC_X_URL || 'https://x.com'

export function getApiUrl(path) {
  const base = (process.env.NEXT_PUBLIC_SPONSOR_API_BASE || '').replace(/\/+$/, '')
  return base ? `${base}${path}` : path
}

export function formatSponsorPrice(
  cents = DEFAULT_SPONSOR_PRICE_CENTS,
  currency = DEFAULT_SPONSOR_CURRENCY,
) {
  const numeric = Number.isFinite(Number(cents)) ? Number(cents) : DEFAULT_SPONSOR_PRICE_CENTS
  const activeCurrency = typeof currency === 'string' && currency.trim() ? currency.trim().toUpperCase() : DEFAULT_SPONSOR_CURRENCY
  const amount = numeric / 100
  const isWhole = Number.isInteger(amount)
  const locale = activeCurrency === 'INR' ? 'en-IN' : 'en-US'
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: activeCurrency,
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function normalizeProductUrl(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 300) return null
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function validateSponsorInput(input = {}) {
  const brandName = typeof input.brandName === 'string' ? input.brandName.trim() : ''
  const rawUrl = typeof input.productUrl === 'string' ? input.productUrl.trim() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim() : ''
  const bgColor = typeof input.bgColor === 'string' && ALLOWED_BG_COLORS.includes(input.bgColor)
    ? input.bgColor
    : '#ffffff'

  const errors = {}

  if (!brandName) {
    errors.brandName = 'Please enter your product name.'
  } else if (brandName.length > 60) {
    errors.brandName = 'Product name must be 60 characters or fewer.'
  }

  const normalizedUrl = normalizeProductUrl(rawUrl)
  if (!normalizedUrl) {
    errors.productUrl = 'Please enter a valid website link (for example, acme.app).'
  }

  if (!description) {
    errors.description = 'Please enter a short description.'
  } else if (description.length > 200) {
    errors.description = 'Description must be 200 characters or fewer.'
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    errors.email = 'Please enter a valid email address.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data: {
      brandName,
      productUrl: normalizedUrl || rawUrl,
      description,
      email,
      bgColor,
    },
  }
}
