/**
 * Files for the desk's strip: details and icons for any path, Windows' own
 * recent-files list, opening and revealing, and dragging a file back out.
 */
import { app, clipboard, ipcMain, nativeImage, screen, shell, type NativeImage } from 'electron'
import { execFile } from 'child_process'
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

export interface FileItem {
  path: string
  name: string
  isDir: boolean
  icon: string | null
  /** A picture of the file itself — the image, a video frame, a PDF's first
   *  page — where Windows has one. */
  thumb: string | null
}

/** Icons by path, kept as images so a drag can use one without waiting. */
const icons = new Map<string, NativeImage>()

const iconFor = async (file: string) => {
  const cached = icons.get(file)
  if (cached) return cached
  try {
    const image = await app.getFileIcon(file, { size: 'normal' })
    icons.set(file, image)
    return image
  } catch {
    return null
  }
}

/** Windows' own thumbnail for a file, as Explorer shows it. Null where there is
 *  none (most documents and folders fall back to their icon). */
const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.gif', '.ico', '.webp'])

const thumbFor = async (file: string) => {
  // Pictures: load and shrink the picture itself — no dependence on the shell.
  if (IMAGES.has(path.extname(file).toLowerCase())) {
    const image = nativeImage.createFromPath(file)
    if (!image.isEmpty()) {
      const { width, height } = image.getSize()
      return width > height ? image.resize({ height: 128 }) : image.resize({ width: 128 })
    }
  }
  // Everything else: Windows' own thumbnail (video frames, PDF pages…).
  try {
    const image = await nativeImage.createThumbnailFromPath(file, { width: 128, height: 128 })
    return image.isEmpty() ? null : image
  } catch {
    // Expected for most files: Windows has no cached thumbnail, so the icon stands in.
    return null
  }
}

/** A path's details, or null if it is gone. */
const describe = async (file: string): Promise<FileItem | null> => {
  try {
    const stat = await fs.promises.stat(file)
    const icon = await iconFor(file)
    const thumb = stat.isDirectory() ? null : await thumbFor(file)
    // Dragging a file out shows its thumbnail under the pointer, when it has one.
    if (thumb) icons.set(file, thumb.resize({ width: 64 }))
    return {
      path: file,
      name: path.basename(file) || file,
      isDir: stat.isDirectory(),
      icon: icon && !icon.isEmpty() ? icon.toDataURL() : null,
      thumb: thumb ? thumb.toDataURL() : null,
    }
  } catch {
    return null
  }
}

const RECENT = path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Recent')

/**
 * What Windows itself lists as recent: the shortcuts in the Recent folder,
 * newest first, resolved to the files they point at. Folders and files that
 * have since moved are left out.
 */
const recent = async (limit = 12): Promise<FileItem[]> => {
  let entries: { lnk: string; at: number }[] = []
  try {
    const names = await fs.promises.readdir(RECENT)
    entries = await Promise.all(
      names
        .filter((name) => name.toLowerCase().endsWith('.lnk'))
        .map(async (name) => {
          const lnk = path.join(RECENT, name)
          return { lnk, at: (await fs.promises.stat(lnk)).mtimeMs }
        }),
    )
  } catch {
    return []
  }
  entries.sort((a, b) => b.at - a.at)

  const items: FileItem[] = []
  for (const { lnk } of entries) {
    if (items.length >= limit) break
    let target = ''
    try {
      target = shell.readShortcutLink(lnk).target
    } catch {
      continue
    }
    if (!target || items.some((item) => item.path === target)) continue
    const item = await describe(target)
    if (item && !item.isDir) items.push(item)
  }
  return items
}

/** A 1×1 transparent image, for a drag whose file has no icon. */
const BLANK = nativeImage.createFromDataURL('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=')

const isPath = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && path.isAbsolute(value)
const isHttpUrl = (text: string) => /^https?:\/\/[^\s]+$/i.test(text.trim())

type ClipboardPayload =
  | { kind: 'files'; items: FileItem[] }
  | { kind: 'file'; item: FileItem }
  | { kind: 'link'; url: string; host: string }
  | { kind: 'text'; text: string }

const parseCfHdropBuffer = (buf: Buffer): string[] => {
  if (!buf || buf.byteLength < 20) return []
  const pFiles = buf.readUInt32LE(0)
  const isWide = buf.readUInt32LE(16) !== 0
  if (pFiles < 20 || pFiles >= buf.byteLength) return []
  const slice = buf.subarray(pFiles)
  const decoded = slice.toString(isWide ? 'utf16le' : 'latin1')
  const parts = decoded.split('\0')
  const paths: string[] = []
  for (const p of parts) {
    if (!p) break
    const trimmed = p.trim()
    if (trimmed && isPath(trimmed)) paths.push(trimmed)
  }
  return paths
}

const parseFileNameWBuffer = (buf: Buffer): string[] => {
  if (!buf || buf.byteLength < 4) return []
  const decoded = buf.toString('utf16le').split('\0')[0]?.trim() ?? ''
  return decoded && isPath(decoded) ? [decoded] : []
}

const parseUriList = (raw: string): string[] => {
  if (!raw) return []
  const out: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || !trimmed.toLowerCase().startsWith('file://')) continue
    try {
      const p = fileURLToPath(trimmed)
      if (isPath(p)) out.push(p)
    } catch {}
  }
  return out
}

const readWindowsClipboardFileDropList = (): Promise<string[]> =>
  new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve([])
      return
    }
    execFile(
      'powershell.exe',
      [
        '-Sta',
        '-NoProfile',
        '-WindowStyle',
        'Hidden',
        '-Command',
        'Add-Type -AssemblyName System.Windows.Forms; if ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) { [System.Windows.Forms.Clipboard]::GetFileDropList() | ForEach-Object { $_ } }',
      ],
      { windowsHide: true, timeout: 2500 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve([])
          return
        }
        const found = stdout
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => isPath(s) && fs.existsSync(s))
        resolve(found)
      },
    )
  })

const readFastClipboardFilePaths = (): string[] => {
  const seen = new Set<string>()
  const addAll = (candidates: string[]) => {
    for (const c of candidates) {
      if (isPath(c) && fs.existsSync(c)) seen.add(c)
    }
  }

  try {
    addAll(parseCfHdropBuffer(clipboard.readBuffer('CF_HDROP')))
  } catch {}
  if (seen.size > 0) return Array.from(seen)

  try {
    addAll(parseFileNameWBuffer(clipboard.readBuffer('FileNameW')))
  } catch {}
  if (seen.size > 0) return Array.from(seen)

  try {
    addAll(parseUriList(clipboard.read('text/uri-list')))
  } catch {}
  return Array.from(seen)
}

/** Reads copied files (Explorer Ctrl+C), images, paths, URLs, or text snippets from clipboard. */
const readClipboardClip = async (): Promise<ClipboardPayload | null> => {
  const fastPaths = readFastClipboardFilePaths()
  if (fastPaths.length > 0) {
    // Explorer sets FileNameW to only the 1st selected file; query Windows FileDropList to collect all selected files.
    const allPaths = new Set<string>(fastPaths)
    const psPaths = await readWindowsClipboardFileDropList()
    for (const p of psPaths) {
      if (isPath(p) && fs.existsSync(p)) allPaths.add(p)
    }
    const described = (await Promise.all(Array.from(allPaths).map(describe))).filter((d): d is FileItem => Boolean(d))
    if (described.length > 0) return { kind: 'files', items: described }
  }

  const image = clipboard.readImage()
  if (!image.isEmpty()) {
    const dir = path.join(app.getPath('userData'), 'clips')
    fs.mkdirSync(dir, { recursive: true })
    const outPath = path.join(dir, `clip-${Date.now()}-${crypto.randomUUID().slice(0, 6)}.png`)
    fs.writeFileSync(outPath, image.toPNG())
    const item = await describe(outPath)
    if (item) return { kind: 'file', item }
  }

  const rawText = clipboard.readText().trim()
  if (rawText) {
    const unquoted = rawText.replace(/^["'](.*)["']$/, '$1').trim()
    if (unquoted && isPath(unquoted) && fs.existsSync(unquoted)) {
      const item = await describe(unquoted)
      if (item) return { kind: 'files', items: [item] }
    }

    if (isHttpUrl(rawText)) {
      try {
        const host = new URL(rawText).hostname.replace(/^www\./i, '')
        return { kind: 'link', url: rawText, host: host || rawText }
      } catch {
        return { kind: 'text', text: rawText }
      }
    }

    return { kind: 'text', text: rawText }
  }

  // Fallback for Windows Explorer shell file-drop lists when Chromium exposes only shell formats.
  const psPaths = await readWindowsClipboardFileDropList()
  if (psPaths.length > 0) {
    const described = (await Promise.all(psPaths.map(describe))).filter((d): d is FileItem => Boolean(d))
    if (described.length > 0) return { kind: 'files', items: described }
  }

  return null
}

export function registerFilesIpc() {
  ipcMain.handle('files:describe', async (_event, paths: unknown) =>
    (await Promise.all((Array.isArray(paths) ? paths : []).filter(isPath).map(describe))).filter(Boolean),
  )
  ipcMain.handle('files:recent', () => recent())
  ipcMain.handle('files:open', (_event, file: unknown) => (isPath(file) ? shell.openPath(file) : 'not a path'))
  ipcMain.handle('files:open-url', (_event, url: unknown) => {
    if (typeof url === 'string' && isHttpUrl(url)) return shell.openExternal(url.trim())
    return false
  })
  ipcMain.handle('files:reveal', (_event, file: unknown) => {
    if (isPath(file)) shell.showItemInFolder(file)
  })
  ipcMain.handle('files:copy', (_event, payload: unknown) => {
    const data = payload as { kind?: string; path?: string; text?: string } | null
    if (!data) return false
    if (data.kind === 'image' && isPath(data.path)) {
      const img = nativeImage.createFromPath(data.path)
      if (!img.isEmpty()) {
        clipboard.writeImage(img)
        return true
      }
    }
    if (data.kind === 'text' && typeof data.text === 'string' && data.text.length > 0) {
      clipboard.writeText(data.text)
      return true
    }
    if (typeof data.text === 'string' && data.text.length > 0) {
      clipboard.writeText(data.text)
      return true
    }
    if (isPath(data.path)) {
      clipboard.writeText(data.path)
      return true
    }
    return false
  })
  ipcMain.handle('files:paste-clipboard', () => readClipboardClip())
  // Dragging out: the renderer starts the gesture, the OS carries the real file.
  // On Windows startDrag runs the system's drag loop and returns when the drag
  // ends, so the reply says where the pointer let go — the renderer uses it to
  // tell a drop elsewhere (take the file off the shelf) from a drop back home.
  // One path, or several: "drag all" carries the whole shelf as one drag,
  // which Explorer, chat apps and mail take as a multi-file drop.
  ipcMain.handle('files:drag', (event, which: unknown) => {
    const files = (Array.isArray(which) ? which : [which]).filter((f): f is string => isPath(f) && fs.existsSync(f))
    if (!files.length) return null
    const file = files[0]
    const began = Date.now()
    event.sender.startDrag({ file, files, icon: icons.get(file) ?? BLANK })
    return { at: screen.getCursorScreenPoint(), blocked: Date.now() - began > 120 }
  })
}
