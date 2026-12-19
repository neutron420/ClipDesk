import assert from 'node:assert/strict'
import test from 'node:test'
import { getRequestSiteUrl } from '../lib/apiHelpers.js'
import { createDodoCheckoutSession } from '../lib/dodoPayments.js'

Object.assign(process.env, {
  VERCEL: '1',
  VERCEL_PROJECT_PRODUCTION_URL: 'clipdesk.example.com',
  SITE_URL: 'http://localhost:3080',
  DODO_PAYMENTS_ENVIRONMENT: 'test',
  DODO_PAYMENTS_API_KEY: 'mock',
  DODO_SPONSOR_PRODUCT_ID: 'mock',
})

test('Vercel checkout uses a public return URL even when SITE_URL points to localhost', async t => {
  const origin = getRequestSiteUrl({ headers: { host: 'untrusted.example' } })
  assert.equal(origin, 'https://clipdesk.example.com')
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://test.dodopayments.com/checkouts')
    assert.equal(JSON.parse(options.body).return_url, 'https://clipdesk.example.com/?sponsor_success=true')
    return Response.json({ checkout_url: 'https://pay.example.com/session', session_id: 'example' })
  })
  const result = await createDodoCheckoutSession({ returnUrl: origin + '/?sponsor_success=true' })
  assert.equal(result.sessionId, 'example')
  assert.equal(result.checkoutUrl, 'https://pay.example.com/session')
})

test('merchant activation failure is distinct from a retryable checkout failure', async t => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ message: 'Live payments not enabled for merchant' }, { status: 403 }))
  await assert.rejects(createDodoCheckoutSession({}), { code: 'LIVE_PAYMENTS_DISABLED' })
})

test('checkout failures retain the provider code without exposing customer data', async t => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'INVALID_REQUEST', message: 'Private details' }, { status: 422 }))
  await assert.rejects(createDodoCheckoutSession({}), error => {
    assert.equal(error.providerStatus, 422)
    assert.equal(error.code, 'INVALID_REQUEST')
    assert.doesNotMatch(error.message, /Private details/)
    return true
  })
})
