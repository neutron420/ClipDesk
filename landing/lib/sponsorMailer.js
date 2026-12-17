import nodemailer from 'nodemailer'
import { escapeHtml } from './apiHelpers.js'
import { formatSponsorPrice, normalizeProductUrl, SUPPORT_EMAIL } from './sponsorConfig.js'

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

export function getGmailConfig() {
  const user = (process.env.GMAIL_USER || '').trim()
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim()
  const notifyEmail = (process.env.SPONSOR_NOTIFY_EMAIL || user || SUPPORT_EMAIL).trim()
  return {
    configured: Boolean(user && pass),
    user,
    pass,
    notifyEmail,
  }
}

export function isGmailConfigured() {
  return getGmailConfig().configured
}

function sanitizeSubject(text) {
  return String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
    return null
  } catch {
    return normalizeProductUrl(trimmed)
  }
}

function renderEmailShell({ title, bodyHtml, footerNote }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;color:#18181b;font-family:${FONT_STACK};-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f4f5;padding:32px 16px;font-family:${FONT_STACK};">
    <tr>
      <td align="center" style="font-family:${FONT_STACK};">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:14px;font-family:${FONT_STACK};">
          <tr>
            <td style="padding:28px 28px 24px 28px;font-family:${FONT_STACK};color:#18181b;">
              ${bodyHtml}
            </td>
          </tr>
        </table>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;font-family:${FONT_STACK};">
          <tr>
            <td style="padding:14px 8px 0 8px;font-family:${FONT_STACK};font-size:12px;line-height:18px;color:#71717a;text-align:center;">
              ${escapeHtml(footerNote)}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function renderDetailRow(label, valueHtml, isLast = false) {
  const borderBottom = isLast ? 'none' : '1px solid #f4f4f5'
  return `<tr>
    <td style="padding:9px 0;width:110px;vertical-align:top;font-family:${FONT_STACK};font-size:13px;line-height:19px;color:#71717a;border-bottom:${borderBottom};">${escapeHtml(label)}</td>
    <td style="padding:9px 0;vertical-align:top;font-family:${FONT_STACK};font-size:13px;line-height:19px;color:#18181b;border-bottom:${borderBottom};word-break:break-word;">${valueHtml}</td>
  </tr>`
}

export function buildSponsorAdminEmail({ sponsor, siteUrl = '', approveUrl = null, rejectUrl = null }) {
  const brandName = String(sponsor?.brandName || 'Sponsor').trim()
  const amountText = formatSponsorPrice(sponsor?.amountCents, sponsor?.currency)
  const productUrl = safeHttpUrl(sponsor?.productUrl)
  const logoUrl = safeHttpUrl(sponsor?.logoUrl)
  const safeSiteUrl = safeHttpUrl(siteUrl)
  const safeApproveUrl = safeHttpUrl(approveUrl)
  const safeRejectUrl = safeHttpUrl(rejectUrl)
  const description = String(sponsor?.description || '').trim()
  const contactEmail = String(sponsor?.email || '').trim()
  const paymentId = typeof sponsor?.dodoPaymentId === 'string' ? sponsor.dodoPaymentId.trim() : ''
  const isLive = sponsor?.status === 'approved'

  const subject = sanitizeSubject(
    isLive
      ? `Clipdesk sponsor published: ${brandName} (${amountText})`
      : `New Clipdesk sponsor: ${brandName} (${amountText})`,
  )

  const logoHtml = logoUrl
    ? `<td width="56" valign="top" style="padding-right:14px;font-family:${FONT_STACK};">
        <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(brandName)}" width="44" height="44" style="display:block;width:44px;height:44px;border-radius:10px;border:1px solid #e4e4e7;background-color:#fafafa;object-fit:contain;" />
      </td>`
    : ''

  const websiteCell = productUrl
    ? `<a href="${escapeHtml(productUrl)}" style="font-family:${FONT_STACK};color:#18181b;text-decoration:underline;">${escapeHtml(productUrl)}</a>`
    : '&mdash;'

  const emailCell = contactEmail
    ? `<a href="mailto:${escapeHtml(contactEmail)}" style="font-family:${FONT_STACK};color:#18181b;text-decoration:underline;">${escapeHtml(contactEmail)}</a>`
    : '&mdash;'

  const rows = [
    renderDetailRow('Product', `<strong style="font-family:${FONT_STACK};font-weight:600;">${escapeHtml(brandName)}</strong>`),
    renderDetailRow('Website', websiteCell),
    renderDetailRow('Description', escapeHtml(description)),
    renderDetailRow('Email', emailCell),
    renderDetailRow('Amount', `${escapeHtml(amountText)} (${escapeHtml(sponsor?.currency || 'INR')})`, !paymentId && isLive),
  ]

  if (paymentId) {
    rows.push(renderDetailRow('Payment ID', `<code style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#3f3f46;">${escapeHtml(paymentId)}</code>`, true))
  } else {
    rows.push(renderDetailRow('Status', isLive ? 'Live on website' : 'Pending review', true))
  }

  const actionsHtml = !isLive && safeApproveUrl && safeRejectUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;font-family:${FONT_STACK};">
        <tr>
          <td style="padding-right:10px;font-family:${FONT_STACK};">
            <a href="${escapeHtml(safeApproveUrl)}" style="display:inline-block;padding:10px 18px;border-radius:9px;background-color:#18181b;color:#ffffff;font-family:${FONT_STACK};font-size:13px;font-weight:600;text-decoration:none;">
              Approve &amp; publish
            </a>
          </td>
          <td style="font-family:${FONT_STACK};">
            <a href="${escapeHtml(safeRejectUrl)}" style="display:inline-block;padding:9px 16px;border-radius:9px;background-color:#ffffff;border:1px solid #d4d4d8;color:#18181b;font-family:${FONT_STACK};font-size:13px;font-weight:500;text-decoration:none;">
              Reject
            </a>
          </td>
        </tr>
      </table>`
    : safeSiteUrl
      ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;font-family:${FONT_STACK};">
          <tr>
            <td style="font-family:${FONT_STACK};">
              <a href="${escapeHtml(`${safeSiteUrl.replace(/\/+$/, '')}/#sponsor`)}" style="display:inline-block;padding:10px 18px;border-radius:9px;background-color:#18181b;color:#ffffff;font-family:${FONT_STACK};font-size:13px;font-weight:600;text-decoration:none;">
                View sponsor section
              </a>
            </td>
          </tr>
        </table>`
      : ''

  const bodyHtml = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:16px;font-family:${FONT_STACK};">
      <tr>
        ${logoHtml}
        <td valign="middle" style="font-family:${FONT_STACK};">
          <div style="font-family:${FONT_STACK};font-size:16px;font-weight:600;line-height:22px;color:#18181b;">${escapeHtml(brandName)}</div>
          <div style="margin-top:2px;font-family:${FONT_STACK};font-size:13px;line-height:18px;color:#71717a;">
            ${isLive ? `Sponsor payment confirmed (${escapeHtml(amountText)}) published` : `Sponsor payment confirmed (${escapeHtml(amountText)}) — awaiting review`}
          </div>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 18px 0;font-family:${FONT_STACK};font-size:14px;line-height:21px;color:#3f3f46;">
      ${isLive
        ? 'A new sponsor payment succeeded via Dodo Payments and was published automatically.'
        : 'A new sponsor paid via Dodo Payments. Review the details below before adding them to Clipdesk.'}
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid #f4f4f5;font-family:${FONT_STACK};">
      ${rows.join('\n')}
    </table>
    ${actionsHtml}
  `

  const html = renderEmailShell({
    title: subject,
    bodyHtml,
    footerNote: 'Clipdesk Sponsor Notification',
  })

  const textLines = [
    subject,
    '',
    `Product: ${brandName}`,
    `Website: ${productUrl || sponsor?.productUrl || ''}`,
    `Description: ${description}`,
    `Email: ${contactEmail}`,
    `Amount: ${amountText} (${sponsor?.currency || 'INR'})`,
    paymentId ? `Payment ID: ${paymentId}` : null,
    safeApproveUrl && !isLive ? '' : null,
    safeApproveUrl && !isLive ? `Approve & publish: ${safeApproveUrl}` : null,
    safeRejectUrl && !isLive ? `Reject: ${safeRejectUrl}` : null,
  ].filter((line) => line !== null)

  return { subject, html, text: textLines.join('\n') }
}

export function buildSponsorApprovedEmail({ sponsor, siteUrl = '' }) {
  const brandName = String(sponsor?.brandName || 'Your product').trim()
  const productUrl = safeHttpUrl(sponsor?.productUrl)
  const logoUrl = safeHttpUrl(sponsor?.logoUrl)
  const safeSiteUrl = safeHttpUrl(siteUrl) || 'https://clip-desk-gamma.vercel.app'
  const sponsorSectionUrl = `${safeSiteUrl.replace(/\/+$/, '')}/#sponsor`
  const description = String(sponsor?.description || '').trim()

  const subject = sanitizeSubject(`${brandName} is now live on Clipdesk`)

  const previewLogoHtml = logoUrl
    ? `<td width="52" valign="top" style="padding-right:14px;font-family:${FONT_STACK};">
        <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(brandName)}" width="40" height="40" style="display:block;width:40px;height:40px;border-radius:10px;border:1px solid #e4e4e7;background-color:#ffffff;object-fit:contain;" />
      </td>`
    : ''

  const bodyHtml = `
    <div style="font-family:${FONT_STACK};font-size:17px;font-weight:600;line-height:24px;color:#18181b;margin-bottom:10px;">
      Your sponsor card is live on Clipdesk
    </div>
    <p style="margin:0 0 18px 0;font-family:${FONT_STACK};font-size:14px;line-height:22px;color:#3f3f46;">
      Thanks for sponsoring Clipdesk. We have reviewed your submission and added <strong style="font-family:${FONT_STACK};font-weight:600;">${escapeHtml(brandName)}</strong> to the Sponsors section on our website.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa;border:1px solid #e4e4e7;border-radius:10px;margin-bottom:20px;font-family:${FONT_STACK};">
      <tr>
        <td style="padding:14px 16px;font-family:${FONT_STACK};">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="font-family:${FONT_STACK};">
            <tr>
              ${previewLogoHtml}
              <td valign="middle" style="font-family:${FONT_STACK};">
                <div style="font-family:${FONT_STACK};font-size:14px;font-weight:600;line-height:20px;color:#18181b;">${escapeHtml(brandName)}</div>
                ${productUrl ? `<div style="font-family:${FONT_STACK};font-size:12px;line-height:18px;color:#52525b;">${escapeHtml(productUrl)}</div>` : ''}
                ${description ? `<div style="margin-top:4px;font-family:${FONT_STACK};font-size:13px;line-height:19px;color:#52525b;">${escapeHtml(description)}</div>` : ''}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;font-family:${FONT_STACK};">
      <tr>
        <td style="font-family:${FONT_STACK};">
          <a href="${escapeHtml(sponsorSectionUrl)}" style="display:inline-block;padding:10px 18px;border-radius:9px;background-color:#18181b;color:#ffffff;font-family:${FONT_STACK};font-size:13px;font-weight:600;text-decoration:none;">
            View on Clipdesk
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:0;font-family:${FONT_STACK};font-size:13px;line-height:20px;color:#71717a;">
      Need to update your logo, link, or tagline later? Simply reply to this email anytime.
    </p>
  `

  const html = renderEmailShell({
    title: subject,
    bodyHtml,
    footerNote: `Clipdesk · ${SUPPORT_EMAIL}`,
  })

  const text = [
    subject,
    '',
    `Thanks for sponsoring Clipdesk. We have added ${brandName} to the Sponsors section on our website.`,
    '',
    `View it here: ${sponsorSectionUrl}`,
    productUrl ? `Linked website: ${productUrl}` : null,
    '',
    'Need to update your logo, link, or tagline later? Reply to this email anytime.',
    `Clipdesk (${SUPPORT_EMAIL})`,
  ]
    .filter((line) => line !== null)
    .join('\n')

  return { subject, html, text }
}

export function createGmailTransport(config = getGmailConfig()) {
  if (!config.configured) return null
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  })
}

async function deliverEmail({ to, replyTo, subject, html, text, transport, config }) {
  const activeConfig = config || getGmailConfig()
  if (!transport && !activeConfig.configured) {
    return { sent: false, reason: 'not_configured' }
  }
  if (!to || typeof to !== 'string' || !to.includes('@')) {
    return { sent: false, reason: 'missing_recipient' }
  }

  const activeTransport = transport || createGmailTransport(activeConfig)
  const fromAddress = activeConfig.user || SUPPORT_EMAIL
  const info = await activeTransport.sendMail({
    from: `"Clipdesk" <${fromAddress}>`,
    to,
    ...(replyTo ? { replyTo } : {}),
    subject,
    text,
    html,
  })

  return { sent: true, messageId: info?.messageId || null }
}

export async function sendSponsorAdminEmail(
  { sponsor, siteUrl, approveUrl, rejectUrl },
  options = {},
) {
  const config = options.config || getGmailConfig()
  const message = buildSponsorAdminEmail({ sponsor, siteUrl, approveUrl, rejectUrl })
  return deliverEmail({
    to: config.notifyEmail,
    replyTo: sponsor?.email || undefined,
    ...message,
    transport: options.transport,
    config,
  })
}

export async function sendSponsorApprovedEmail(
  { sponsor, siteUrl },
  options = {},
) {
  const config = options.config || getGmailConfig()
  const message = buildSponsorApprovedEmail({ sponsor, siteUrl })
  return deliverEmail({
    to: sponsor?.email,
    replyTo: config.user || SUPPORT_EMAIL,
    ...message,
    transport: options.transport,
    config,
  })
}
