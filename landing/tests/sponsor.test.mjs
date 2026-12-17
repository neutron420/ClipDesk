import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import test from 'node:test'
import { getDodoConfig, verifyDodoWebhookSignature } from '../lib/dodoPayments.js'
import { formatSponsorPrice, normalizeProductUrl, validateSponsorInput } from '../lib/sponsorConfig.js'
import { createModerationToken, verifyModerationToken } from '../lib/sponsorDb.js'
import {
  buildSponsorAdminEmail,
  buildSponsorApprovedEmail,
  getGmailConfig,
  sendSponsorAdminEmail,
  sendSponsorApprovedEmail,
} from '../lib/sponsorMailer.js'
import { inspectImageBuffer, isTrustedR2LogoUrl } from '../lib/sponsorStorage.js'

test('normalizeProductUrl accepts valid domains and blocks dangerous schemes', () => {
  assert.equal(normalizeProductUrl('example.com'), 'https://example.com/')
  assert.equal(normalizeProductUrl('https://clipdesk.app/pro?ref=1'), 'https://clipdesk.app/pro?ref=1')
  assert.equal(normalizeProductUrl('javascript:alert(1)'), null)
  assert.equal(normalizeProductUrl('data:text/html,<script>'), null)
  assert.equal(normalizeProductUrl('localhost'), null)
})

test('formatSponsorPrice formats whole INR and USD currencies cleanly', () => {
  assert.equal(formatSponsorPrice(54900, 'INR'), '₹549')
  assert.equal(formatSponsorPrice(120000, 'INR'), '₹1,200')
  assert.equal(formatSponsorPrice(13300, 'USD'), '$133')
  assert.equal(formatSponsorPrice(4999, 'USD'), '$49.99')
})

test('validateSponsorInput enforces required fields and length caps', () => {
  const valid = validateSponsorInput({
    brandName: ' Acme Studio ',
    productUrl: 'acme.studio',
    description: ' Fast desktop widgets. ',
    email: 'founder@acme.studio',
    bgColor: '#ffffff',
  })
  assert.equal(valid.valid, true)
  assert.equal(valid.data.brandName, 'Acme Studio')
  assert.equal(valid.data.productUrl, 'https://acme.studio/')
  assert.equal(valid.data.bgColor, '#ffffff')

  const badEmail = validateSponsorInput({
    brandName: 'Acme',
    productUrl: 'acme.studio',
    description: 'Short',
    email: 'not-an-email',
  })
  assert.equal(badEmail.valid, false)
  assert.ok(badEmail.errors.email)

  const badBg = validateSponsorInput({
    brandName: 'Acme',
    productUrl: 'acme.studio',
    description: 'Short',
    email: 'team@acme.studio',
    bgColor: '#ff00ff',
  })
  assert.equal(badBg.data.bgColor, '#ffffff')
})

test('inspectImageBuffer validates PNG/JPG/WebP magic bytes and blocks XSS SVGs', () => {
  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
  assert.deepEqual(inspectImageBuffer(pngBuf, 'image/png'), {
    valid: true,
    ext: 'png',
    contentType: 'image/png',
  })

  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0])
  assert.deepEqual(inspectImageBuffer(jpgBuf, 'image/jpeg'), {
    valid: true,
    ext: 'jpg',
    contentType: 'image/jpeg',
  })

  const webpBuf = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')])
  assert.deepEqual(inspectImageBuffer(webpBuf, 'image/webp'), {
    valid: true,
    ext: 'webp',
    contentType: 'image/webp',
  })

  const cleanSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10"/></svg>')
  assert.deepEqual(inspectImageBuffer(cleanSvg, 'image/svg+xml'), {
    valid: true,
    ext: 'svg',
    contentType: 'image/svg+xml',
  })

  const xssSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>')
  assert.equal(inspectImageBuffer(xssSvg, 'image/svg+xml').valid, false)

  const fakeExe = Buffer.from('MZfakebinary')
  assert.equal(inspectImageBuffer(fakeExe, 'image/png').valid, false)
})

test('verifyDodoWebhookSignature validates HMAC signatures and blocks replay/tampering', () => {
  const rawSecret = crypto.randomBytes(24).toString('base64')
  const whsec = `whsec_${rawSecret}`
  const now = 1797500000
  const id = 'msg_test_123'
  const rawBody = JSON.stringify({
    type: 'payment.succeeded',
    data: { metadata: { sponsor_id: '00000000-0000-0000-0000-000000000001' } },
  })
  const sig = crypto
    .createHmac('sha256', Buffer.from(rawSecret, 'base64'))
    .update(`${id}.${now}.${rawBody}`, 'utf8')
    .digest('base64')

  const verified = verifyDodoWebhookSignature({
    rawBody,
    headers: {
      'webhook-id': id,
      'webhook-timestamp': String(now),
      'webhook-signature': `v1,${sig}`,
    },
    secret: whsec,
    nowSeconds: now + 30,
  })
  assert.equal(verified.webhookId, id)
  assert.equal(verified.event.type, 'payment.succeeded')

  assert.throws(
    () =>
      verifyDodoWebhookSignature({
        rawBody: rawBody + ' ',
        headers: {
          'webhook-id': id,
          'webhook-timestamp': String(now),
          'webhook-signature': `v1,${sig}`,
        },
        secret: whsec,
        nowSeconds: now + 30,
      }),
    /Invalid Dodo webhook signature/,
  )

  assert.throws(
    () =>
      verifyDodoWebhookSignature({
        rawBody,
        headers: {
          'webhook-id': id,
          'webhook-timestamp': String(now - 1000),
          'webhook-signature': `v1,${sig}`,
        },
        secret: whsec,
        nowSeconds: now,
      }),
    /outside the valid tolerance/,
  )
})

test('moderation tokens verify strictly and R2 logo URL trust prevents injection', () => {
  process.env.SPONSOR_ADMIN_SECRET = 'test-admin-secret-at-least-16-chars'
  const id = '123e4567-e89b-12d3-a456-426614174000'
  const token = createModerationToken(id, 'approve')
  assert.equal(verifyModerationToken(id, 'approve', token), true)
  assert.equal(verifyModerationToken(id, 'reject', token), false)
  assert.equal(verifyModerationToken(id, 'approve', 'wrong-token'), false)

  process.env.R2_ACCOUNT_ID = 'acc123'
  process.env.R2_ACCESS_KEY_ID = 'key123'
  process.env.R2_SECRET_ACCESS_KEY = 'sec123'
  process.env.R2_BUCKET_NAME = 'sponsors'
  process.env.R2_PUBLIC_BASE_URL = 'https://cdn.clipdesk.example'

  const goodKey = `pending/${id}.png`
  assert.equal(isTrustedR2LogoUrl(`https://cdn.clipdesk.example/${goodKey}`, goodKey), true)
  assert.equal(isTrustedR2LogoUrl('https://evil.com/evil.png', goodKey), false)
  assert.equal(isTrustedR2LogoUrl('https://cdn.clipdesk.example/../other.png', '../other.png'), false)
})

test('getDodoConfig selects live endpoint cleanly for dodo_live_ keys', () => {
  process.env.DODO_PAYMENTS_API_KEY = 'dodo_live_example_key'
  process.env.DODO_SPONSOR_PRODUCT_ID = 'pdt_example_123'
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test'
  assert.equal(getDodoConfig().baseUrl, 'https://live.dodopayments.com')

  process.env.DODO_PAYMENTS_API_KEY = 'dodo_test_example_key'
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test'
  assert.equal(getDodoConfig().baseUrl, 'https://test.dodopayments.com')
})

test('getGmailConfig normalizes spaced app passwords and reports configured state', () => {
  process.env.GMAIL_USER = ' fnaticritesh2004@gmail.com '
  process.env.GMAIL_APP_PASSWORD = ' abcd efgh ijkl mnop '
  process.env.SPONSOR_NOTIFY_EMAIL = ''
  const cfg = getGmailConfig()
  assert.equal(cfg.configured, true)
  assert.equal(cfg.user, 'fnaticritesh2004@gmail.com')
  assert.equal(cfg.pass, 'abcdefghijklmnop')
  assert.equal(cfg.notifyEmail, 'fnaticritesh2004@gmail.com')

  process.env.GMAIL_APP_PASSWORD = ''
  assert.equal(getGmailConfig().configured, false)
})

test('sponsor email builders escape HTML/XSS, neutralize unsafe URLs, and format cleanly', () => {
  const adminMail = buildSponsorAdminEmail({
    sponsor: {
      brandName: '<script>Acme</script>\r\nStudio',
      productUrl: 'javascript:alert(1)',
      description: 'Desc with "quotes" & <tags>',
      email: 'founder@acme.studio',
      logoUrl: 'https://pub.example.r2.dev/pending/123.png',
      amountCents: 54900,
      currency: 'INR',
      dodoPaymentId: 'pay_123',
      status: 'paid',
    },
    siteUrl: 'https://clip-desk-gamma.vercel.app',
    approveUrl: 'https://clip-desk-gamma.vercel.app/api/sponsor/moderate?id=1&action=approve&token=abc',
    rejectUrl: 'https://clip-desk-gamma.vercel.app/api/sponsor/moderate?id=1&action=reject&token=def',
  })

  assert.equal(adminMail.subject.includes('\r'), false)
  assert.equal(adminMail.subject.includes('\n'), false)
  assert.match(adminMail.subject, /₹549/)
  assert.equal(adminMail.html.includes('<script>'), false)
  assert.equal(adminMail.html.includes('javascript:alert(1)'), false)
  assert.equal(adminMail.html.includes('"Segoe UI"'), false)
  assert.match(adminMail.html, /&lt;script&gt;Acme&lt;\/script&gt;/)
  assert.match(adminMail.html, /Approve &amp; publish/)
  assert.match(adminMail.text, /Approve & publish:/)

  const approvedMail = buildSponsorApprovedEmail({
    sponsor: {
      brandName: 'Acme Studio',
      productUrl: 'https://acme.studio/',
      description: 'Desktop utility.',
      email: 'founder@acme.studio',
      logoUrl: 'https://pub.example.r2.dev/pending/123.png',
    },
    siteUrl: 'https://clip-desk-gamma.vercel.app',
  })
  assert.equal(approvedMail.subject, 'Acme Studio is now live on Clipdesk')
  assert.match(approvedMail.html, /https:\/\/clip-desk-gamma\.vercel\.app\/#sponsor/)
  assert.match(approvedMail.text, /View it here: https:\/\/clip-desk-gamma\.vercel\.app\/#sponsor/)
})

test('sponsor mailers skip safely when unconfigured and dispatch cleanly via transport', async () => {
  process.env.GMAIL_USER = 'fnaticritesh2004@gmail.com'
  process.env.GMAIL_APP_PASSWORD = ''
  const skipped = await sendSponsorAdminEmail({
    sponsor: { brandName: 'Acme', amountCents: 54900, currency: 'INR' },
  })
  assert.deepEqual(skipped, { sent: false, reason: 'not_configured' })

  const sentPayloads = []
  const fakeTransport = {
    async sendMail(payload) {
      sentPayloads.push(payload)
      return { messageId: 'msg-mock-1' }
    },
  }
  const config = {
    configured: true,
    user: 'fnaticritesh2004@gmail.com',
    pass: 'abcdefghijklmnop',
    notifyEmail: 'fnaticritesh2004@gmail.com',
  }

  const adminRes = await sendSponsorAdminEmail(
    {
      sponsor: {
        brandName: 'Acme',
        productUrl: 'https://acme.studio/',
        description: 'Windows utility',
        email: 'team@acme.studio',
        amountCents: 54900,
        currency: 'INR',
        status: 'paid',
      },
      siteUrl: 'https://clip-desk-gamma.vercel.app',
      approveUrl: 'https://clip-desk-gamma.vercel.app/api/sponsor/moderate?id=1&action=approve&token=t',
      rejectUrl: 'https://clip-desk-gamma.vercel.app/api/sponsor/moderate?id=1&action=reject&token=t2',
    },
    { transport: fakeTransport, config },
  )
  assert.deepEqual(adminRes, { sent: true, messageId: 'msg-mock-1' })

  const sponsorRes = await sendSponsorApprovedEmail(
    {
      sponsor: {
        brandName: 'Acme',
        productUrl: 'https://acme.studio/',
        description: 'Windows utility',
        email: 'team@acme.studio',
      },
      siteUrl: 'https://clip-desk-gamma.vercel.app',
    },
    { transport: fakeTransport, config },
  )
  assert.deepEqual(sponsorRes, { sent: true, messageId: 'msg-mock-1' })
  assert.equal(sentPayloads.length, 2)
  assert.equal(sentPayloads[0].to, 'fnaticritesh2004@gmail.com')
  assert.equal(sentPayloads[0].replyTo, 'team@acme.studio')
  assert.equal(sentPayloads[1].to, 'team@acme.studio')
  assert.equal(sentPayloads[1].replyTo, 'fnaticritesh2004@gmail.com')
})
