import { randomUUID } from 'node:crypto'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { createLogoClient, getR2Config } from '../lib/sponsorStorage.js'

// Probe the same permission as checkout. A fresh key cannot match this ETag,
// so an authorized request stops at the precondition without creating a file.
let client
try {
  const config = getR2Config()
  client = createLogoClient(config)
  await client.send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: `pending/${randomUUID()}.png`,
    IfMatch: `"nonexistent-${randomUUID()}"`,
    Body: Buffer.alloc(0),
    ContentType: 'image/png',
  }), { abortSignal: AbortSignal.timeout(10000) })
  throw new Error('Unexpected conditional upload success')
} catch (err) {
  if (err.name === 'PreconditionFailed' && err.$metadata?.httpStatusCode === 412) {
    console.log('R2 accepted the write credentials and rejected the test condition as expected.')
  } else {
    console.error('Logo storage check failed.', err.code || err.name, err.$metadata?.httpStatusCode || '')
    if (err.name === 'AccessDenied') {
      console.error('Grant the R2 token Object Read & Write on the sponsor bucket.')
    } else if (err.name === 'SponsorServiceConfigError') {
      console.error(err.message)
    }
    process.exitCode = 1
  }
} finally {
  client?.destroy()
}
