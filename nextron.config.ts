import path from 'path'
import type { Configuration } from 'webpack'

const config = {
  webpack: (defaultConfig: Configuration, env: 'development' | 'production') => {
    // Compile the SMTC worker alongside main.js without shipping source maps in prod builds.
    const entry = defaultConfig.entry as Record<string, string>
    entry['smtc-worker'] = path.join(process.cwd(), 'main', 'smtc-worker.ts')
    if (env === 'production') {
      defaultConfig.devtool = false
    }
    return defaultConfig
  },
}

export default config
