import { useEffect, useMemo, useRef, useState } from 'react'
import type { NowPlaying } from './useNowPlaying'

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

/** Find the index of the currently active synced lyric line for `elapsedMs`. */
export const findActiveLine = (lines: LyricLine[], elapsedMs: number): number => {
  if (!lines.length) return -1
  const lead = elapsedMs + 150
  let lo = 0
  let hi = lines.length - 1
  let hit = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].timeMs <= lead) {
      hit = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return hit
}

const computeElapsedMs = (media: NowPlaying | null, fallbackAt: number, now: number): number => {
  if (!media) return 0
  const baseMs = (media.position ?? 0) * 1000
  const anchor = media.syncedAt ?? fallbackAt
  const delta = media.isPlaying ? Math.max(0, now - anchor) : 0
  const maxMs = media.duration > 0 ? media.duration * 1000 : Infinity
  return Math.min(maxMs, baseMs + delta)
}

/**
 * Fetches LRCLIB synced/plain lyrics whenever the track changes and tracks
 * the active line in real time using SMTC playback position + timestamps.
 */
export function useLyrics(media: NowPlaying | null, options?: { alwaysTick?: boolean }) {
  const alwaysTick = Boolean(options?.alwaysTick)
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const receivedAtRef = useRef<number>(Date.now())

  const title = media?.title ?? ''
  const artist = media?.artist ?? ''
  const album = media?.album ?? ''
  const duration = media?.duration ?? 0

  useEffect(() => {
    receivedAtRef.current = Date.now()
    setNow(Date.now())
  }, [title, artist, media?.position, media?.isPlaying, media?.syncedAt])

  useEffect(() => {
    if (!title.trim()) {
      setLyrics(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void window.bridge
      ?.invoke<LyricsResult | null>('lyrics:get', { title, artist, album, duration })
      .then((res) => {
        if (!cancelled) setLyrics(res ?? null)
      })
      .catch(() => {
        if (!cancelled) setLyrics(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [title, artist, album, duration])

  const shouldTick = alwaysTick || Boolean(lyrics?.synced?.length)
  useEffect(() => {
    if (!media?.isPlaying || !shouldTick) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [media?.isPlaying, shouldTick])

  const elapsedMs = useMemo(
    () => computeElapsedMs(media, receivedAtRef.current, now),
    [media, now]
  )

  const activeIndex = useMemo(
    () => (lyrics?.synced ? findActiveLine(lyrics.synced, elapsedMs) : -1),
    [lyrics?.synced, elapsedMs]
  )

  return { lyrics, loading, activeIndex, elapsedMs }
}
