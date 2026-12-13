import { BrowserWindow, clipboard, globalShortcut, nativeImage, net } from 'electron'
import { randomUUID } from 'crypto'
import { readStore, writeStore } from './store'
import { announceStore } from './ipc/store'

export interface BookmarkFolder {
  id: string
  name: string
}

export interface BookmarkItem {
  id: string
  url: string
  host: string
  title: string
  favicon: string | null
  folderId: string | null
  tags: string[]
  createdAt: number
}

export interface BookmarkToastPayload {
  id: string
  url?: string
  host?: string
  title: string
  favicon?: string | null
  hint?: string
}

export interface AddBookmarkInput {
  url: string
  title?: string | null
  folderId?: string | null
  tags?: string[]
  source?: 'drop' | 'paste' | 'shortcut'
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

const decodeEntities = (raw: string) =>
  raw.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_m, entity: string) => {
    const lower = entity.toLowerCase()
    if (lower in HTML_ENTITIES) return HTML_ENTITIES[lower]
    if (lower.startsWith('#x')) {
      const cp = Number.parseInt(lower.slice(2), 16)
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : ''
    }
    if (lower.startsWith('#')) {
      const cp = Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : ''
    }
    return ''
  })

const cleanText = (raw: string) => decodeEntities(raw).replace(/\s+/g, ' ').trim()

/** Extracts and validates an http/https URL from pasted or dropped text. */
export const normalizeBookmarkUrl = (raw: string): { url: string; host: string } | null => {
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !line.startsWith('#'))
  if (!firstLine) return null

  const unwrapped = firstLine.replace(/^<(.+)>$/, '$1').trim()
  const candidate =
    !/^[a-z][a-z0-9+.-]*:/i.test(unwrapped) && /^[^\s]+\.[^\s]{2,}/i.test(unwrapped)
      ? `https://${unwrapped}`
      : unwrapped

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    const host = parsed.hostname.replace(/^www\./i, '') || parsed.hostname
    return { url: parsed.toString(), host }
  } catch {
    return null
  }
}

const extractAttr = (tag: string, name: string) => {
  const re = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const match = tag.match(re)
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? ''
}

const parseHeadMeta = (html: string, pageUrl: string): { title: string | null; iconUrls: string[] } => {
  let title: string | null = null
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? []
  for (const tag of metaTags) {
    const prop = (extractAttr(tag, 'property') || extractAttr(tag, 'name')).toLowerCase()
    if (prop === 'og:title' || prop === 'twitter:title') {
      const content = cleanText(extractAttr(tag, 'content'))
      if (content) {
        title = content
        break
      }
    }
  }

  if (!title) {
    const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)
    if (titleMatch?.[1]) {
      const cleaned = cleanText(titleMatch[1])
      if (cleaned) title = cleaned
    }
  }

  const candidates: { url: string; score: number }[] = []
  const linkTags = html.match(/<link\b[^>]*>/gi) ?? []
  for (const tag of linkTags) {
    const rel = extractAttr(tag, 'rel').toLowerCase()
    if (!/\b(?:apple-touch-icon|shortcut\s+icon|icon)\b/.test(rel)) continue
    const href = decodeEntities(extractAttr(tag, 'href').trim())
    if (!href) continue
    try {
      const resolved = new URL(href, pageUrl).toString()
      const type = extractAttr(tag, 'type').toLowerCase()
      const sizes = extractAttr(tag, 'sizes').toLowerCase()
      let score = rel.includes('apple-touch') ? 20 : 50
      if (type.includes('svg') || resolved.toLowerCase().includes('.svg')) score = 100
      else if (resolved.toLowerCase().includes('.png') || type.includes('png')) score += 30
      if (sizes.includes('32') || sizes.includes('48') || sizes.includes('64') || sizes.includes('any')) score += 10
      candidates.push({ url: resolved, score })
    } catch {}
  }

  try {
    candidates.push({ url: new URL('/favicon.ico', pageUrl).toString(), score: 10 })
  } catch {}

  const seen = new Set<string>()
  const iconUrls = candidates
    .sort((a, b) => b.score - a.score)
    .map((c) => c.url)
    .filter((u) => {
      if (seen.has(u)) return false
      seen.add(u)
      return true
    })

  return { title, iconUrls }
}

const fetchWithTimeout = async (url: string, ms: number): Promise<Response> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    return await net.fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Clipdesk/1.0',
        Accept: 'text/html,application/xhtml+xml,image/*,*/*;q=0.8',
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

const ICON_SIZE = 48

const isOpaqueWhiteBgra = (buf: Buffer, idx: number) =>
  buf[idx + 3] >= 242 && buf[idx] >= 234 && buf[idx + 1] >= 234 && buf[idx + 2] >= 234

/**
 * Strips solid opaque white padding baked into raster favicons via edge flood-fill,
 * leaving genuine logo pixels and native alpha icons untouched.
 */
const toTransparentFaviconDataUrl = (image: Electron.NativeImage): { dataUrl: string; hadOpaqueBox: boolean } => {
  const resized = image.resize({ width: ICON_SIZE, height: ICON_SIZE })
  const bitmap = resized.toBitmap()
  const expected = ICON_SIZE * ICON_SIZE * 4
  if (bitmap.length !== expected) {
    return { dataUrl: resized.toDataURL(), hadOpaqueBox: false }
  }

  const cornerCoords = [
    [0, 0],
    [ICON_SIZE - 1, 0],
    [0, ICON_SIZE - 1],
    [ICON_SIZE - 1, ICON_SIZE - 1],
  ]
  const allCornersWhite = cornerCoords.every(([x, y]) => isOpaqueWhiteBgra(bitmap, (y * ICON_SIZE + x) * 4))
  if (!allCornersWhite) {
    return { dataUrl: resized.toDataURL(), hadOpaqueBox: false }
  }

  // Confirm perimeter is overwhelmingly white square padding and center contains real logo ink.
  let perimeterWhite = 0
  let perimeterTotal = 0
  for (let i = 0; i < ICON_SIZE; i += 1) {
    const edges = [
      (0 * ICON_SIZE + i) * 4,
      ((ICON_SIZE - 1) * ICON_SIZE + i) * 4,
      (i * ICON_SIZE + 0) * 4,
      (i * ICON_SIZE + (ICON_SIZE - 1)) * 4,
    ]
    for (const idx of edges) {
      perimeterTotal += 1
      if (isOpaqueWhiteBgra(bitmap, idx)) perimeterWhite += 1
    }
  }
  if (perimeterWhite / perimeterTotal < 0.85) {
    return { dataUrl: resized.toDataURL(), hadOpaqueBox: false }
  }

  let coloredOrDark = 0
  for (let idx = 0; idx < expected; idx += 4) {
    if (bitmap[idx + 3] > 20 && !isOpaqueWhiteBgra(bitmap, idx)) coloredOrDark += 1
  }
  if (coloredOrDark < 20) {
    return { dataUrl: resized.toDataURL(), hadOpaqueBox: false }
  }

  const out = Buffer.from(bitmap)
  const visited = new Uint8Array(ICON_SIZE * ICON_SIZE)
  const queue = new Int32Array(ICON_SIZE * ICON_SIZE)
  let head = 0
  let tail = 0

  const enqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= ICON_SIZE || y >= ICON_SIZE) return
    const pos = y * ICON_SIZE + x
    if (visited[pos]) return
    const idx = pos * 4
    if (out[idx + 3] >= 240 && out[idx] >= 230 && out[idx + 1] >= 230 && out[idx + 2] >= 230) {
      visited[pos] = 1
      queue[tail++] = pos
    }
  }

  for (let i = 0; i < ICON_SIZE; i += 1) {
    enqueue(i, 0)
    enqueue(i, ICON_SIZE - 1)
    enqueue(0, i)
    enqueue(ICON_SIZE - 1, i)
  }

  while (head < tail) {
    const pos = queue[head++]
    const idx = pos * 4
    out[idx] = 0
    out[idx + 1] = 0
    out[idx + 2] = 0
    out[idx + 3] = 0

    const x = pos % ICON_SIZE
    const y = (pos - x) / ICON_SIZE
    enqueue(x + 1, y)
    enqueue(x - 1, y)
    enqueue(x, y + 1)
    enqueue(x, y - 1)
  }

  const cleaned = nativeImage.createFromBitmap(out, { width: ICON_SIZE, height: ICON_SIZE })
  return {
    dataUrl: cleaned.isEmpty() ? resized.toDataURL() : cleaned.toDataURL(),
    hadOpaqueBox: true,
  }
}

const fetchFaviconDataUrl = async (iconUrl: string): Promise<{ dataUrl: string; clean: boolean } | null> => {
  try {
    const res = await fetchWithTimeout(iconUrl, 3000)
    if (!res.ok) return null
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase()
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length === 0 || buf.length > 128 * 1024) return null

    if (contentType.includes('svg') || iconUrl.toLowerCase().endsWith('.svg')) {
      const text = buf.toString('utf8')
      if (text.includes('<svg')) {
        return { dataUrl: `data:image/svg+xml;base64,${buf.toString('base64')}`, clean: true }
      }
    }

    const image = nativeImage.createFromBuffer(buf)
    if (image.isEmpty()) return null
    const processed = toTransparentFaviconDataUrl(image)
    return { dataUrl: processed.dataUrl, clean: !processed.hadOpaqueBox }
  } catch {
    return null
  }
}

/** Fetches the page title and compact transparent web favicon for a saved bookmark. */
export const fetchBookmarkMeta = async (url: string): Promise<{ title: string | null; favicon: string | null }> => {
  let title: string | null = null
  let iconUrls: string[] = []

  try {
    const res = await fetchWithTimeout(url, 3500)
    if (res.ok && (res.headers.get('content-type') ?? '').toLowerCase().includes('html')) {
      const reader = res.body?.getReader()
      if (reader) {
        const chunks: Buffer[] = []
        let total = 0
        while (total < 48 * 1024) {
          const { done, value } = await reader.read()
          if (done || !value) break
          chunks.push(Buffer.from(value))
          total += value.byteLength
        }
        void reader.cancel().catch(() => undefined)
        const html = Buffer.concat(chunks).toString('utf8')
        const parsed = parseHeadMeta(html, res.url || url)
        title = parsed.title
        iconUrls = parsed.iconUrls
      }
    }
  } catch {}

  if (iconUrls.length === 0) {
    try {
      iconUrls = [new URL('/favicon.ico', url).toString()]
    } catch {}
  }

  let fallbackFavicon: string | null = null
  for (const candidate of iconUrls.slice(0, 3)) {
    const result = await fetchFaviconDataUrl(candidate)
    if (!result) continue
    if (result.clean) return { title, favicon: result.dataUrl }
    if (!fallbackFavicon) fallbackFavicon = result.dataUrl
  }
  return { title, favicon: fallbackFavicon }
}

const broadcast = (channel: string, payload: unknown) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

const sanitizeTags = (tags: string[] | undefined) =>
  Array.from(
    new Set(
      (tags ?? [])
        .map((t) => t.trim().replace(/^#/, '').toLowerCase())
        .filter((t) => t.length > 0 && t.length <= 24),
    ),
  )

/** Saves or updates a bookmark immediately, then enriches its title/favicon in background. */
export const addBookmark = async (input: AddBookmarkInput): Promise<BookmarkItem | null> => {
  const normalized = normalizeBookmarkUrl(input.url)
  if (!normalized) return null

  const store = readStore()
  const list = Array.isArray(store.bookmarks) ? ([...store.bookmarks] as BookmarkItem[]) : []
  const existingIdx = list.findIndex((b) => b.url === normalized.url)
  const cleanCustomTitle = input.title?.trim() || ''
  const nextTags = sanitizeTags(input.tags)

  let entry: BookmarkItem
  if (existingIdx >= 0) {
    const prev = list[existingIdx]
    entry = {
      ...prev,
      title: cleanCustomTitle || prev.title,
      folderId: input.folderId !== undefined ? input.folderId : prev.folderId,
      tags: nextTags.length > 0 ? Array.from(new Set([...prev.tags, ...nextTags])) : prev.tags,
      createdAt: Date.now(),
    }
    list.splice(existingIdx, 1)
    list.unshift(entry)
  } else {
    entry = {
      id: randomUUID(),
      url: normalized.url,
      host: normalized.host,
      title: cleanCustomTitle || normalized.host,
      favicon: null,
      folderId: input.folderId ?? null,
      tags: nextTags,
      createdAt: Date.now(),
    }
    list.unshift(entry)
  }

  writeStore({ ...store, bookmarks: list })
  announceStore('bookmarks', list)

  if (input.source === 'drop' || input.source === 'shortcut') {
    broadcast('bookmarks:saved-toast', {
      id: entry.id,
      url: entry.url,
      host: entry.host,
      title: entry.title,
      favicon: entry.favicon,
    } satisfies BookmarkToastPayload)
  }

  if (!cleanCustomTitle || !entry.favicon) {
    void fetchBookmarkMeta(normalized.url).then((meta) => {
      if (!meta.title && !meta.favicon) return
      const latestStore = readStore()
      const currentList = Array.isArray(latestStore.bookmarks)
        ? ([...latestStore.bookmarks] as BookmarkItem[])
        : []
      const idx = currentList.findIndex((b) => b.id === entry.id)
      if (idx < 0) return

      const current = currentList[idx]
      const updated: BookmarkItem = {
        ...current,
        title: current.title === current.host && meta.title ? meta.title : current.title,
        favicon: current.favicon ?? meta.favicon,
      }
      currentList[idx] = updated
      writeStore({ ...latestStore, bookmarks: currentList })
      announceStore('bookmarks', currentList)

      if (input.source === 'drop' || input.source === 'shortcut') {
        broadcast('bookmarks:toast-meta', {
          id: updated.id,
          url: updated.url,
          host: updated.host,
          title: updated.title,
          favicon: updated.favicon,
        } satisfies BookmarkToastPayload)
      }
    })
  }

  return entry
}

const BOOKMARK_SHORTCUT = 'Alt+B'

export const startBookmarksShortcut = () => {
  try {
    globalShortcut.register(BOOKMARK_SHORTCUT, () => {
      const clip = clipboard.readText().trim()
      const normalized = normalizeBookmarkUrl(clip)
      if (!normalized) {
        broadcast('bookmarks:saved-toast', {
          id: `hint-${Date.now()}`,
          title: 'Copy a link first (Ctrl+C), then press Alt+B',
          hint: 'Clipboard has no URL',
        } satisfies BookmarkToastPayload)
        return
      }
      void addBookmark({ url: normalized.url, source: 'shortcut' })
    })
  } catch (error) {
    console.warn('[bookmarks] shortcut registration failed:', error)
  }
}

export const stopBookmarksShortcut = () => {
  try {
    if (globalShortcut.isRegistered(BOOKMARK_SHORTCUT)) {
      globalShortcut.unregister(BOOKMARK_SHORTCUT)
    }
  } catch {}
}
