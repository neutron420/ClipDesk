const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const root = path.resolve(__dirname, '..')
const src = path.join(root, 'native', 'notifications', 'Program.cs')
const outExe = path.join(root, 'native', 'notifications', 'ClipdeskNotifications.exe')

const csc = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'
const fwDir = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319'
const kitsDir = 'C:\\Program Files (x86)\\Windows Kits\\10\\UnionMetadata'

function findWinmd() {
  if (!fs.existsSync(kitsDir)) return null
  const versions = fs
    .readdirSync(kitsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d/.test(d.name))
    .map((d) => d.name)
    .sort()
    .reverse()
  for (const v of versions) {
    const candidate = path.join(kitsDir, v, 'Windows.winmd')
    if (fs.existsSync(candidate)) return candidate
  }
  const flat = path.join(kitsDir, 'Windows.winmd')
  return fs.existsSync(flat) ? flat : null
}

function build() {
  if (process.platform !== 'win32') return
  const winmd = findWinmd()
  if (!fs.existsSync(csc) || !winmd) {
    if (fs.existsSync(outExe)) {
      console.log('[Clipdesk] Using prebuilt ClipdeskNotifications.exe')
      return
    }
    throw new Error('Windows SDK UnionMetadata or .NET csc.exe not found to compile notification helper.')
  }

  const outMtime = fs.existsSync(outExe) ? fs.statSync(outExe).mtimeMs : 0
  const srcMtime = fs.statSync(src).mtimeMs
  if (outMtime >= srcMtime) {
    return
  }

  if (fs.existsSync(outExe)) {
    try {
      execFileSync('taskkill', ['/F', '/IM', 'ClipdeskNotifications.exe'], {
        stdio: 'ignore',
      })
    } catch {
      // Ignore when no helper process holds the executable lock.
    }
  }

  execFileSync(
    csc,
    [
      '/nologo',
      '/optimize+',
      '/target:exe',
      `/out:${outExe}`,
      `/r:${winmd}`,
      `/r:${path.join(fwDir, 'System.Drawing.dll')}`,
      `/r:${path.join(fwDir, 'System.Runtime.WindowsRuntime.dll')}`,
      `/r:${path.join(fwDir, 'System.Runtime.InteropServices.WindowsRuntime.dll')}`,
      `/r:${path.join(fwDir, 'System.Runtime.dll')}`,
      src,
    ],
    { stdio: 'inherit' },
  )
  console.log('[Clipdesk] Built native notification helper:', path.relative(root, outExe))
}

function buildHelper(directory, name, refs = []) {
  if (process.platform !== 'win32') return
  const folder = path.join(root, 'native', directory)
  const source = path.join(folder, 'Program.cs')
  const output = path.join(folder, name)
  if (fs.existsSync(output) && fs.statSync(output).mtimeMs >= fs.statSync(source).mtimeMs) return
  execFileSync(
    csc,
    ['/nologo', '/optimize+', '/target:exe', `/out:${output}`, ...refs.map((r) => `/r:${path.join(fwDir, r)}`), source],
    { stdio: 'inherit' },
  )
}

buildHelper('awake', 'ClipdeskAwake.exe')
buildHelper('agents', 'ClipdeskAgentHook.exe')
buildHelper('cli', 'ClipdeskCli.exe', ['System.Web.Extensions.dll'])
build()
