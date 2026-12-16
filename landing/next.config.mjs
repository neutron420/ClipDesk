import { fileURLToPath } from 'node:url'

export default {
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  output: 'export',
  devIndicators: false,
  trailingSlash: true,
  images: { unoptimized: true }
}
