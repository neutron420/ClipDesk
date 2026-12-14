/**
 * Clipdesk Release Automation (`npm run release`)
 *
 * Usage:
 *   npm run release                  Build & verify installer + latest.yml locally
 *   npm run release -- --store       Build NSIS .exe + Microsoft Store .appx together
 *   npm run release -- --store-only  Build Microsoft Store .appx only
 *   npm run release -- --bump patch  Increment version cleanly before building
 *   npm run release -- --bump 1.1.0  Set explicit semantic version before building
 *   npm run release -- --publish     Upload release artifacts (requires GH_TOKEN env var)
 *   npm run release -- --skip-tests  Skip unit tests when already verified cleanly
 */
const crypto = require('crypto')
const { execFileSync, execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const PKG_PATH = path.join(ROOT, 'package.json')
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-[\w.-]+)?$/

function parseArgs(argv) {
  let bump = null
  let publish = false
  let skipTests = false
  let store = false
  let storeOnly = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--publish') publish = true
    else if (arg === '--skip-tests') skipTests = true
    else if (arg === '--store') store = true
    else if (arg === '--store-only') storeOnly = true
    else if (arg === '--bump' && argv[i + 1]) bump = argv[++i]
    else if (arg.startsWith('--bump=')) bump = arg.slice(7)
  }
  return { bump, publish, skipTests, store, storeOnly }
}

function nextVersion(current, spec) {
  const match = current.match(SEMVER_RE)
  if (!match) throw new Error(`Invalid package.json version: ${current}`)
  if (!spec) return current
  const [, maj, min, pat] = match.map((n) => Number.parseInt(n, 10))
  if (spec === 'patch') return `${maj}.${min}.${pat + 1}`
  if (spec === 'minor') return `${maj}.${min + 1}.0`
  if (spec === 'major') return `${maj + 1}.0.0`
  if (SEMVER_RE.test(spec)) return spec
  throw new Error(`Unsupported version bump target "${spec}". Use patch|minor|major|X.Y.Z`)
}

function run(cmd, label) {
  console.log(`\n[release] -> ${label}: ${cmd}`)
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' })
}

function verifyArtifacts(version, { checkNsis, checkStore }) {
  const distDir = path.join(ROOT, 'dist')

  if (checkNsis) {
    const exeName = `Clipdesk-Setup-${version}.exe`
    const exePath = path.join(distDir, exeName)
    const blockmapPath = path.join(distDir, `${exeName}.blockmap`)
    const ymlPath = path.join(distDir, 'latest.yml')

    for (const required of [exePath, blockmapPath, ymlPath]) {
      if (!fs.existsSync(required)) {
        throw new Error(`Missing expected release artifact: ${path.relative(ROOT, required)}`)
      }
    }

    const exeBuf = fs.readFileSync(exePath)
    const expectedSha512 = crypto.createHash('sha512').update(exeBuf).digest('base64')
    const ymlText = fs.readFileSync(ymlPath, 'utf8')

    if (!ymlText.includes(`version: ${version}`)) {
      throw new Error(`latest.yml version mismatch; expected ${version}`)
    }
    if (!ymlText.includes(expectedSha512)) {
      throw new Error('latest.yml sha512 checksum does not match generated .exe installer')
    }

    const sizeMb = (exeBuf.length / 1_048_576).toFixed(1)
    console.log(`\n[release] Verified ${exeName} (${sizeMb} MB)`)
    console.log(`[release] SHA-512 verified in dist/latest.yml: ${expectedSha512.slice(0, 24)}...`)
  }

  if (checkStore) {
    const appxName = `Clipdesk-Store-${version}.appx`
    const appxPath = path.join(distDir, appxName)
    if (!fs.existsSync(appxPath)) {
      throw new Error(`Missing expected Store artifact: ${path.relative(ROOT, appxPath)}`)
    }
    const appxMb = (fs.statSync(appxPath).size / 1_048_576).toFixed(1)
    console.log(`[release] Verified ${appxName} (${appxMb} MB)`)
  }

  // Ensure no source maps or raw TS workers leaked into unpacked resources
  const resourcesDir = path.join(distDir, 'win-unpacked', 'resources')
  if (fs.existsSync(resourcesDir)) {
    const asarUnpacked = path.join(resourcesDir, 'app.asar.unpacked')
    if (fs.existsSync(path.join(asarUnpacked, 'app', 'main.js.map'))) {
      throw new Error('Unexpected source map bundled in app.asar.unpacked')
    }
  }
}

function runBin(bin, args, label) {
  console.log(`\n[release] -> ${label}: ${bin} ${args.join(' ')}`)
  try {
    execFileSync(bin, args, {
      cwd: ROOT,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
  } catch (err) {
    console.error(`\n[release] Failed during ${label}. If "npm run dev" is open, stop it so renderer/.next is unlocked and retry.`)
    throw err
  }
}

function main() {
  const { bump, publish, skipTests, store, storeOnly } = parseArgs(process.argv.slice(2))
  if (publish && !process.env.GH_TOKEN) {
    throw new Error('Refusing --publish without GH_TOKEN environment variable configured.')
  }
  if (storeOnly && publish) {
    throw new Error('Microsoft Store .appx packages are uploaded manually to Partner Center; omit --publish with --store-only.')
  }

  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'))
  const targetVersion = nextVersion(pkg.version, bump)
  if (targetVersion !== pkg.version) {
    pkg.version = targetVersion
    fs.writeFileSync(PKG_PATH, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
    console.log(`[release] Bumped authoritative version in package.json -> ${targetVersion}`)
  } else {
    console.log(`[release] Building version ${targetVersion}`)
  }

  run('npx tsc --noEmit', 'Main process type check')
  run('npx tsc -p renderer/tsconfig.json --noEmit', 'Renderer type check')
  if (!skipTests) {
    run('npm test', 'Unit & integration suite')
    run('npm run test:agents', 'Agents hook suite')
  }

  run('node scripts/build-notif-helper.cjs', 'Compile native Windows helpers')
  for (const key of ['CSC_LINK', 'CSC_KEY_PASSWORD', 'WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD']) {
    if (typeof process.env[key] === 'string' && process.env[key].trim() === '') {
      delete process.env[key]
    }
  }
  const pubFlag = publish ? 'always' : 'never'
  const signedEnv = Boolean(process.env.CSC_LINK || process.env.WIN_CSC_LINK)
  console.log(`[release] Windows Authenticode signing: ${signedEnv ? 'enabled (certificate env detected)' : 'not configured (unsigned dev/beta build)'}`)

  if (storeOnly) {
    runBin('npx', ['nextron', 'build', '--no-pack'], 'Compile Next.js + main process bundle')
    runBin('npx', ['electron-builder', '--win', 'appx', '--x64', '--publish', 'never'], 'Package Microsoft Store .appx')
  } else {
    runBin('npx', ['nextron', 'build', '--win', '--x64', '--publish', pubFlag], 'Build NSIS Windows installer')
    if (store) {
      runBin('npx', ['electron-builder', '--win', 'appx', '--x64', '--publish', 'never'], 'Package Microsoft Store .appx alongside NSIS')
    }
  }

  verifyArtifacts(targetVersion, { checkNsis: !storeOnly, checkStore: store || storeOnly })
  console.log(`\n[release] Complete (${publish ? 'published to GitHub Releases' : 'local build only — pass --publish with GH_TOKEN to upload'}).`)
}

main()
