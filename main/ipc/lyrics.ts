import { ipcMain } from 'electron'

export interface LyricLine {
  timeMs: number
  text: string
}

export interface LyricsResult {
  trackKey: string
  instrumental: boolean
  synced: LyricLine[] | null
  plain: string[] | null
}

interface LrcLibRecord {
  id?: number
  trackName?: string
  artistName?: string
  duration?: number
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

export interface LyricsQuery {
  title: string
  artist: string
  album?: string
  duration?: number
}

const LRCLIB_BASE = 'https://lrclib.net/api'
const HEADERS = { 'User-Agent': 'Clipdesk/1.0 (+https://github.com/neutron420/clipdesk)' }
const MAX_CACHE = 80
const TAG_RE = /\[(\d+):(\d{2})(?:\.(\d{1,3}))?\]/g

const cache = new Map<string, LyricsResult>()
const inflight = new Map<string, Promise<LyricsResult | null>>()

/** Build a stable cache key from artist + title. */
export const buildTrackKey = (artist: string, title: string): string =>
  `${artist.trim().toLowerCase()}::${title.trim().toLowerCase()}`

const cleanTitle = (raw: string): string =>
  raw
    .replace(/\s*\((?:feat\.|ft\.|with|remaster(?:ed)?|deluxe|bonus|live|explicit|clean)[^)]*\)/gi, '')
    .replace(/\s*\[(?:feat\.|ft\.|remaster(?:ed)?|deluxe|explicit|clean)[^\]]*\]/gi, '')
    .replace(/\s*-\s*(?:remaster(?:ed)?|single|radio edit|from\s+["'“].*|feat\..*).*$/gi, '')
    .trim()

const primaryArtist = (raw: string): string => raw.split(/[,;&/•]|feat\.|ft\./i)[0]?.trim() || raw.trim()

/** Parse LRC `[mm:ss.xx]` lines (including multi-timestamp lines) sorted chronologically. */
export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = []
  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = []
    TAG_RE.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = TAG_RE.exec(rawLine)) !== null) {
      const minutes = Number(match[1])
      const seconds = Number(match[2])
      const ms = match[3] ? Number(match[3].padEnd(3, '0')) : 0
      timestamps.push(minutes * 60_000 + seconds * 1_000 + ms)
    }
    if (timestamps.length === 0) continue
    const text = rawLine.replace(TAG_RE, '').trim()
    for (const timeMs of timestamps) out.push({ timeMs, text })
  }
  out.sort((a, b) => a.timeMs - b.timeMs)
  const deduped: LyricLine[] = []
  for (const line of out) {
    const clean = line.text === '♪' ? '' : line.text
    const prev = deduped[deduped.length - 1]
    if (!clean && prev && !prev.text) continue
    deduped.push({ timeMs: line.timeMs, text: clean })
  }
  while (deduped.length > 0 && !deduped[deduped.length - 1].text) deduped.pop()
  return deduped
}

const fetchJson = async <T>(url: string): Promise<T | null> => {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(7000) })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

const pickBest = (records: LrcLibRecord[], durationSec: number): LrcLibRecord | null => {
  const usable = records.filter((r) => r.syncedLyrics || r.plainLyrics || r.instrumental)
  if (usable.length === 0) return null
  return [...usable].sort((a, b) => {
    const syncDiff = Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics))
    if (syncDiff !== 0) return syncDiff
    if (durationSec > 0) {
      const da = Math.abs((a.duration ?? durationSec) - durationSec)
      const db = Math.abs((b.duration ?? durationSec) - durationSec)
      return da - db
    }
    return 0
  })[0]
}

const toResult = (trackKey: string, rec: LrcLibRecord): LyricsResult => {
  const synced = rec.syncedLyrics ? parseLrc(rec.syncedLyrics) : null
  const plain = rec.plainLyrics
    ? rec.plainLyrics
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line, idx, arr) => line.length > 0 || (idx > 0 && arr[idx - 1].length > 0))
    : null
  return {
    trackKey,
    instrumental: Boolean(rec.instrumental && !synced?.length && !plain?.length),
    synced: synced?.length ? synced : null,
    plain: plain?.length ? plain : null,
  }
}

async function lookupLyrics(query: LyricsQuery, trackKey: string): Promise<LyricsResult | null> {
  const title = query.title.trim()
  const artist = query.artist.trim()
  const durationSec = Math.round(query.duration ?? 0)
  if (!title) return null

  const exactParams = new URLSearchParams({ track_name: title, artist_name: artist })
  if (query.album?.trim()) exactParams.set('album_name', query.album.trim())
  if (durationSec > 0) exactParams.set('duration', String(durationSec))

  const exact = await fetchJson<LrcLibRecord>(`${LRCLIB_BASE}/get?${exactParams}`)
  if (exact && (exact.syncedLyrics || exact.plainLyrics || exact.instrumental)) {
    return toResult(trackKey, exact)
  }

  const strippedTitle = cleanTitle(title) || title
  const firstArtist = primaryArtist(artist)
  const searchAttempts = [
    new URLSearchParams({ track_name: strippedTitle, ...(firstArtist ? { artist_name: firstArtist } : {}) }),
    new URLSearchParams({ q: [strippedTitle, firstArtist].filter(Boolean).join(' ') }),
  ]

  for (const params of searchAttempts) {
    const list = await fetchJson<LrcLibRecord[]>(`${LRCLIB_BASE}/search?${params}`)
    if (Array.isArray(list) && list.length > 0) {
      const best = pickBest(list, durationSec)
      if (best) return toResult(trackKey, best)
    }
  }

  return { trackKey, instrumental: false, synced: null, plain: null }
}

const remember = (key: string, result: LyricsResult) => {
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, result)
}

export function registerLyricsIpc() {
  ipcMain.handle('lyrics:get', async (_event, query: LyricsQuery): Promise<LyricsResult | null> => {
    if (!query?.title?.trim()) return null
    const trackKey = buildTrackKey(query.artist ?? '', query.title)
    const cached = cache.get(trackKey)
    if (cached) return cached

    let pending = inflight.get(trackKey)
    if (!pending) {
      pending = lookupLyrics(query, trackKey)
        .then((res) => {
          if (res) remember(trackKey, res)
          return res
        })
        .finally(() => inflight.delete(trackKey))
      inflight.set(trackKey, pending)
    }
    return pending
  })
}
