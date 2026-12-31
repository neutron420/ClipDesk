/**
 * The apps used most, for the desk: what Windows itself counts. Explorer keeps
 * a tally per app under UserAssist (the Start menu's "most used" comes from
 * it): launches and time in focus. The top few by focus time, with the name
 * and icon Windows shows for each, extracted via a persistent PowerShell STA
 * shell icon worker and cached in memory.
 */
import { dialog, ipcMain, shell } from 'electron'
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import fs from 'fs'
import path from 'path'
import { readStore } from '../store'

export interface TopApp {
  id: string
  name: string
  icon: string | null
}

const USER_ASSIST = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\UserAssist\\{CEBFF5CD-ACE2-4F4F-9178-9926F41749EA}\\Count'

/** Not apps anyone would open from here: the shell, the lock screen, ourselves. */
const SKIP = /^(UEME_|\{)|com\.neutron420\.clipdesk|Microsoft\.LockApp|Microsoft\.Windows\.(Explorer|Shell|StartMenu)|DevToolsApp|explorer\.exe$/i

const rot13 = (s: string) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c <= 'Z' ? 65 : 97) + ((c.charCodeAt(0) - (c <= 'Z' ? 65 : 97) + 13) % 26))))

/** Every app in the tally, by time in focus, most first. */
const usage = () =>
  new Promise<string[]>((resolve) => {
    execFile('reg', ['query', USER_ASSIST], { windowsHide: true, maxBuffer: 8 << 20 }, (error, stdout) => {
      if (error) return resolve([])
      const rows: { id: string; focus: number }[] = []
      for (const line of stdout.split(/\r?\n/)) {
        const match = line.match(/^\s{4}(.+?)\s{4}REG_BINARY\s{4}([0-9A-F]+)$/)
        if (!match) continue
        const data = Buffer.from(match[2], 'hex')
        if (data.length < 16) continue
        const id = rot13(match[1])
        const focus = data.readUInt32LE(12)
        if (focus > 60_000 && !SKIP.test(id)) rows.push({ id, focus })
      }
      resolve(rows.sort((a, b) => b.focus - a.focus).map((row) => row.id))
    })
  })

/** Persistent PowerShell STA worker: compiles C# icon extractor once and caches shell:AppsFolder names. */
const WORKER_SCRIPT = `$ErrorActionPreference = 'SilentlyContinue'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class AppIcon {
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm); }
  [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx; public int cy; }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr h, int c, ref DIBSECTION ds);
  [StructLayout(LayoutKind.Sequential)] struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public short bmPlanes, bmBitsPixel; public IntPtr bmBits; }
  [StructLayout(LayoutKind.Sequential)] struct DIBSECTION { public BITMAP dsBm; public int biSize, biWidth, biHeight; public short biPlanes, biBitCount; public int biCompression, biSizeImage, biXPelsPerMeter, biYPelsPerMeter, biClrUsed, biClrImportant; public int f0, f1, f2; public IntPtr dshSection; public int dsOffset; }
  public static string Png(string parsing, int size) {
    IShellItemImageFactory f;
    try { SHCreateItemFromParsingName(parsing, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out f); } catch { return null; }
    IntPtr h;
    SIZE s; s.cx = size; s.cy = size;
    if (f.GetImage(s, 0x4, out h) != 0 && f.GetImage(s, 0x0, out h) != 0) return null;
    try {
      DIBSECTION ds = new DIBSECTION();
      GetObject(h, Marshal.SizeOf(ds), ref ds);
      using (Bitmap bmp = new Bitmap(ds.dsBm.bmWidth, ds.dsBm.bmHeight, ds.dsBm.bmWidthBytes, PixelFormat.Format32bppPArgb, ds.dsBm.bmBits))
      using (Bitmap copy = new Bitmap(bmp)) {
        if (ds.biHeight > 0) copy.RotateFlip(RotateFlipType.RotateNoneFlipY);
        using (MemoryStream ms = new MemoryStream()) { copy.Save(ms, ImageFormat.Png); return Convert.ToBase64String(ms.ToArray()); }
      }
    } catch { return null; } finally { DeleteObject(h); }
  }
}
'@
$names = $null
function Ensure-Names {
  if ($script:names -eq $null) {
    $script:names = @{}
    (New-Object -ComObject Shell.Application).NameSpace('shell:AppsFolder').Items() | ForEach-Object { $script:names[$_.Path] = $_.Name }
  }
}
[Console]::Out.WriteLine('__READY__')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if (-not $line.Trim()) { continue }
  Ensure-Names
  try {
    $ids = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
    $out = foreach ($id in @($ids)) {
      $isPath = Test-Path -LiteralPath $id
      $name = if ($script:names.ContainsKey($id)) { $script:names[$id] } elseif ($isPath) { $d = (Get-Item -LiteralPath $id).VersionInfo.FileDescription; if ($d) { $d } else { [IO.Path]::GetFileNameWithoutExtension($id) } } else { $null }
      $parsing = if ($isPath) { $id } else { "shell:AppsFolder\\$id" }
      [pscustomobject]@{ id = $id; name = $name; icon = [AppIcon]::Png($parsing, 48) }
    }
    [Console]::Out.WriteLine((@($out) | ConvertTo-Json -Compress))
  } catch {
    [Console]::Out.WriteLine('[]')
  }
  [Console]::Out.Flush()
}
`

let worker: ChildProcessWithoutNullStreams | null = null
let workerReady = false
let workerQueue: Promise<void> = Promise.resolve()
let pendingLine: ((line: string | null) => void) | null = null
let workerBuf = ''

const resetWorker = () => {
  if (worker) {
    try { worker.kill() } catch {}
    worker = null
  }
  workerReady = false
  workerBuf = ''
  if (pendingLine) {
    const finish = pendingLine
    pendingLine = null
    finish(null)
  }
}

const ensureWorker = (): Promise<ChildProcessWithoutNullStreams | null> =>
  new Promise((resolve) => {
    if (worker && !worker.killed && workerReady) return resolve(worker)
    if (worker && !worker.killed) {
      const wait = setInterval(() => {
        if (workerReady) { clearInterval(wait); resolve(worker) }
        else if (!worker) { clearInterval(wait); resolve(null) }
      }, 20)
      return
    }
    const encoded = Buffer.from(WORKER_SCRIPT, 'utf16le').toString('base64')
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-EncodedCommand', encoded], {
      windowsHide: true,
    })
    worker = ps
    workerReady = false
    workerBuf = ''
    let settled = false
    const onBootTimeout = setTimeout(() => {
      if (!settled) { settled = true; resetWorker(); resolve(null) }
    }, 15_000)

    ps.stdout.on('data', (chunk: Buffer) => {
      workerBuf += chunk.toString('utf8')
      let nl: number
      while ((nl = workerBuf.indexOf('\n')) !== -1) {
        const line = workerBuf.slice(0, nl).trim()
        workerBuf = workerBuf.slice(nl + 1)
        if (!workerReady && line === '__READY__') {
          workerReady = true
          if (!settled) { settled = true; clearTimeout(onBootTimeout); resolve(ps) }
        } else if (pendingLine) {
          const finish = pendingLine
          pendingLine = null
          finish(line)
        }
      }
    })
    ps.on('exit', () => {
      clearTimeout(onBootTimeout)
      if (!settled) { settled = true; resolve(null) }
      if (worker === ps) resetWorker()
    })
    ps.on('error', () => {
      clearTimeout(onBootTimeout)
      if (!settled) { settled = true; resolve(null) }
      if (worker === ps) resetWorker()
    })
  })

const describe = (ids: string[]): Promise<TopApp[]> => {
  if (!ids.length) return Promise.resolve([])
  const run = async (): Promise<TopApp[]> => {
    const ps = await ensureWorker()
    if (!ps) return []
    const payload = Buffer.from(JSON.stringify(ids)).toString('base64')
    const raw = await new Promise<string | null>((resolve) => {
      const timer = setTimeout(() => {
        if (pendingLine) {
          pendingLine = null
          resolve(null)
        }
      }, 15_000)
      pendingLine = (line) => {
        clearTimeout(timer)
        resolve(line)
      }
      try {
        ps.stdin.write(payload + '\n')
      } catch {
        clearTimeout(timer)
        pendingLine = null
        resetWorker()
        resolve(null)
      }
    })
    if (!raw || !raw.trim()) return []
    try {
      const rows = JSON.parse(raw)
      return (Array.isArray(rows) ? rows : [rows])
        .filter((row) => row && row.name)
        .map((row) => ({ id: row.id, name: row.name, icon: row.icon ? `data:image/png;base64,${row.icon}` : null }))
    } catch {
      return []
    }
  }
  const job = workerQueue.then(run, run)
  workerQueue = job.then(() => {}, () => {})
  return job
}

/** Apps with a window open right now, by process name, with their real name
 *  and icon: the picker for which apps the notch shrinks over. */
const RUNNING = `Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path } | Select-Object ProcessName, Path -Unique | ConvertTo-Json -Compress`
// Windows' own processes (Explorer, Settings, input hosts) and overlays are not apps to pick.
const HIDDEN = new Set(['electron', 'clipdesk', 'nvidia overlay'])
const isWindowsPart = (p: string) => /^[a-z]:\\windows\\/i.test(p)
const runningApps = () =>
  new Promise<{ exe: string; name: string; icon: string | null }[]>((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', RUNNING], { windowsHide: true }, async (error, stdout) => {
      if (error || !stdout.trim()) return resolve([])
      try {
        const rows = [JSON.parse(stdout)].flat() as { ProcessName: string; Path: string }[]
        const apps = rows.filter((row) => !HIDDEN.has(row.ProcessName.toLowerCase()) && !isWindowsPart(row.Path))
        const named = await describeCached(apps.map((row) => row.Path))
        resolve(
          apps
            .map((row) => {
              const found = named.find((app) => app.id === row.Path)
              return { exe: row.ProcessName, name: found?.name ?? row.ProcessName, icon: found?.icon ?? null }
            })
            .sort((a, b) => a.name.localeCompare(b.name)),
        )
      } catch {
        resolve([])
      }
    })
  })

const COUNT = 12
const FRESH = 30 * 60_000
let cache: { at: number; apps: TopApp[] } | null = null

/** Names and icons already looked up, by id: favourites ask again each time the desk opens. */
const known = new Map<string, TopApp>()

const describeCached = async (ids: string[]) => {
  const missing = ids.filter((id) => !known.has(id))
  if (missing.length) for (const app of await describe(missing)) known.set(app.id, app)
  return ids.flatMap((id) => (known.has(id) ? [known.get(id)!] : []))
}

const topApps = async () => {
  if (cache && Date.now() - cache.at < FRESH) return cache.apps
  const apps = (await describeCached((await usage()).slice(0, COUNT + 5))).slice(0, COUNT)
  cache = { at: Date.now(), apps }
  return apps
}

/** Every app in the Start menu's list, by name: what favourites are picked from. */
const LIST_ALL = `(New-Object -ComObject Shell.Application).NameSpace('shell:AppsFolder').Items() |
  ForEach-Object { [pscustomobject]@{ id = $_.Path; name = $_.Name } } | ConvertTo-Json -Compress`

let installed: { at: number; apps: { id: string; name: string }[] } | null = null

const allApps = () =>
  installed && Date.now() - installed.at < FRESH
    ? Promise.resolve(installed.apps)
    : new Promise<{ id: string; name: string }[]>((resolve) => {
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', LIST_ALL], { windowsHide: true, maxBuffer: 8 << 20 }, (error, stdout) => {
          try {
            const rows = error ? [] : JSON.parse(stdout)
            const apps = (Array.isArray(rows) ? rows : [rows])
              .filter((row) => row.id && row.name && !/uninstall|readme|help|website|documentation/i.test(row.name) && !/^https?:/i.test(row.id))
              .sort((a, b) => a.name.localeCompare(b.name))
            installed = { at: Date.now(), apps }
            resolve(apps)
          } catch {
            resolve([])
          }
        })
      })

/**
 * The Start menu's name for an app, given what ConsentStore calls it.
 */
export const nameOf = async (key: string) => {
  const apps = await allApps()
  const exe = key.replace(/#/g, '\\').toLowerCase()
  const bare = exe.split('\\').pop()?.replace(/\.exe$/, '') ?? ''
  return (
    apps.find((app) => app.id.startsWith(`${key}!`) || app.id.toLowerCase() === exe)?.name ??
    apps.find((app) => bare && app.name.toLowerCase() === bare)?.name ??
    null
  )
}

/** Fetches the list ahead of the first lookup, so a name is never waited for. */
export const warmNames = () => void allApps()

export function stopAppsIpc() {
  resetWorker()
}

export function registerAppsIpc() {
  setTimeout(() => {
    void allApps().then((list) => describeCached(list.slice(0, 24).map((app) => app.id)))
    void topApps()
  }, 6500)

  ipcMain.handle('apps:top', () => topApps())
  ipcMain.handle('apps:all', () => allApps())
  ipcMain.handle('apps:running', () => runningApps())
  ipcMain.handle('apps:describe', (_event, ids: unknown) =>
    describeCached((Array.isArray(ids) ? ids : []).filter((id): id is string => typeof id === 'string').slice(0, 32)),
  )
  ipcMain.handle('apps:pick-file', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose an app or shortcut',
      properties: ['openFile'],
      filters: [{ name: 'Apps & Shortcuts', extensions: ['exe', 'lnk', 'bat', 'cmd'] }],
    })
    if (result.canceled || !result.filePaths[0]) return null
    const picked = result.filePaths[0]
    const described = await describeCached([picked])
    if (described[0]) return described[0]
    const fallback: TopApp = {
      id: picked,
      name: path.basename(picked, path.extname(picked)) || 'App',
      icon: null,
    }
    known.set(picked, fallback)
    return fallback
  })
  ipcMain.handle('apps:launch', async (_event, id: unknown) => {
    if (typeof id !== 'string') return
    const savedFavs = Array.isArray(readStore().settings?.favoriteApps) ? (readStore().settings.favoriteApps as string[]) : []
    const pinnedPath = savedFavs.includes(id) && fs.existsSync(id)
    const listed = pinnedPath || cache?.apps.some((app) => app.id === id) || (await allApps()).some((app) => app.id === id)
    if (!listed) return
    if (fs.existsSync(id)) void shell.openPath(id)
    else spawn('explorer.exe', [`shell:AppsFolder\\${id}`], { detached: true, stdio: 'ignore' }).unref()
  })
}
