import { fileURLToPath } from 'node:url'

const isStaticExport = process.env.STATIC_EXPORT === '1'

export default {
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  ...(isStaticExport ? { output: 'export', trailingSlash: true } : {}),
  devIndicators: false,
  images: { unoptimized: true }
}
