import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import test from 'node:test'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import handleUpload from '../pages/api/sponsor/upload.js'
import { MAX_LOGO_BYTES } from '../lib/sponsorConfig.js'
import { isTrustedR2LogoUrl } from '../lib/sponsorStorage.js'

Object.assign(process.env, {
  R2_ACCOUNT_ID: 'a'.repeat(32),
  R2_ACCESS_KEY_ID: 'example',
  R2_SECRET_ACCESS_KEY: 'example',
  R2_BUCKET_NAME: 'sponsors',
  R2_PUBLIC_BASE_URL: 'https://cdn.example.com/',
})

async function upload(buffer) {
  const req = Readable.from([buffer.subarray(0, 12), buffer.subarray(12)])
  req.method = 'POST'
  req.headers = { 'content-type': 'image/png' }
  return handleUpload(req, {
    status(status) { return { json: (body) => ({ status, body }) } },
  })
}

const png = Buffer.alloc(802 * 1024)
png.write('89504e470d0a1a0a', 'hex')

test('an 802 KB PNG reaches storage intact and produces a checkout-compatible URL', async (t) => {
  const send = t.mock.method(S3Client.prototype, 'send', async () => ({}))
  const { status, body } = await upload(png)
  assert.equal(status, 200)
  assert.equal(send.mock.callCount(), 1)
  const [command] = send.mock.calls[0].arguments
  assert.ok(command instanceof PutObjectCommand)
  assert.deepEqual(command.input.Body, png)
  assert.equal(command.input.ContentLength, png.length)
  assert.equal(command.input.ContentType, 'image/png')
  assert.equal(command.input.Key, body.logoKey)
  assert.equal(isTrustedR2LogoUrl(body.logoUrl, body.logoKey), true)
})

test('access denial is diagnosable on the server without leaking provider details', async (t) => {
  const logs = t.mock.method(console, 'error', () => {})
  t.mock.method(S3Client.prototype, 'send', async () => {
    throw Object.assign(new Error('private provider details'), {
      name: 'AccessDenied', $metadata: { httpStatusCode: 403, requestId: 'req-1' },
    })
  })
  const { status, body } = await upload(png)
  assert.equal(status, 503)
  assert.match(body.error, /try again later/i)
  assert.doesNotMatch(body.error, /R2|AccessDenied|private|req-1/i)
  const [, details] = logs.mock.calls[0].arguments
  assert.equal(details.status, 403)
  assert.equal(details.code, 'AccessDenied')
  assert.match(details.hint, /Object Read & Write/)
})

test('invalid or oversized logos fail before sending anything to storage', async (t) => {
  const send = t.mock.method(S3Client.prototype, 'send', async () => ({}))
  assert.equal((await upload(Buffer.from('invalid'))).status, 400)
  assert.equal((await upload(Buffer.alloc(MAX_LOGO_BYTES + 1))).status, 413)
  assert.equal(send.mock.callCount(), 0)
})
