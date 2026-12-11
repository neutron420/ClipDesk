
import { BrowserWindow, ipcMain, nativeImage } from 'electron'
import path from 'path'
import { Worker } from 'worker_threads'

export interface NowPlaying {
  sourceAppId: string
  title: string
  artist: string
  album: string
  isPlaying: boolean
  position: number
  duration: number
  /** Epoch ms when `position` was recorded (used to interpolate live playback). */
  syncedAt?: number
  /** Album art as a data URL, or null when the player publishes none. */
  thumbnailUrl: string | null
}

type WorkerMessage = {
  type: string
  requestId?: number
  result?: unknown
  error?: string
  sourceAppId?: string
  [key: string]: unknown
}

let worker: Worker | null = null
let current: NowPlaying | null = null
let lastRawUpdatedTime = 0
let nextRequestId = 1
const pending = new Map<number, (message: WorkerMessage) => void>()

const PLAYBACK_STATUS_PLAYING = 4

/** Album art is never shown larger than this, so bigger art is shrunk to it,
 *  once per track: players can hand over a 4K cover, which took ~140ms to
 *  decode every time a card holding it appeared, stalling the notch's spring. */
const ART = 256
let art: { from: string; to: string } | null = null
const smallArt = (url: string | null) => {
  if (!url) return null
  if (art?.from === url) return art.to
  const image = nativeImage.createFromDataURL(url)
  const { width, height } = image.getSize()
  const to =
    Math.min(width, height) <= ART
      ? url
      : `data:image/jpeg;base64,${(width > height ? image.resize({ height: ART }) : image.resize({ width: ART })).toJPEG(88).toString('base64')}`
  art = { from: url, to }
  return to
}

const toNowPlaying = (session: any, prev: NowPlaying | null): { next: NowPlaying | null; rawUpdated: number } => {
  if (!session) return { next: null, rawUpdated: 0 }
  const nextTitle = session.media?.title ?? ''
  const isPlaying = session.playback?.playbackStatus === PLAYBACK_STATUS_PLAYING
  const position = session.timeline?.position ?? 0
  const rawUpdated = typeof session.lastUpdatedTime === 'number' ? session.lastUpdatedTime : 0
  const sameTrack =
    Boolean(prev) &&
    prev!.sourceAppId === session.sourceAppId &&
    prev!.title === nextTitle
  const samePos = sameTrack && Math.abs(position - prev!.position) <= 0.05
  const now = Date.now()
  const validRaw = rawUpdated > 1_000_000_000_000 ? Math.min(rawUpdated, now) : now

  let syncedAt = now
  if (isPlaying) {
    if (sameTrack && prev!.isPlaying && samePos && prev!.syncedAt) {
      // Never rewind the live clock if SMTC re-emits the same timeline position.
      syncedAt = prev!.syncedAt
    } else if (sameTrack && !prev!.isPlaying) {
      // Resumed from pause: trust fresh timestamp only if position/rawUpdated actually moved.
      syncedAt = !samePos && rawUpdated !== lastRawUpdatedTime ? validRaw : now
    } else {
      syncedAt = validRaw
    }
  }

  return {
    next: {
      sourceAppId: session.sourceAppId,
      title: nextTitle,
      artist: session.media?.artist ?? '',
      album: session.media?.albumTitle ?? '',
      isPlaying,
      position,
      duration: session.timeline?.duration ?? 0,
      syncedAt,
      thumbnailUrl: smallArt(session.media?.thumbnailUrl ?? null),
    },
    rawUpdated,
  }
}

const request = (type: string, args?: unknown[]): Promise<unknown> => {
  if (!worker) return Promise.resolve(null)
  const requestId = nextRequestId++
  return new Promise((resolve, reject) => {
    pending.set(requestId, (message) => {
      if (message.error) reject(new Error(message.error))
      else resolve(message.result)
    })
    worker!.postMessage({ type, requestId, args })
  })
}

export function startSmtc() {
  // Resolves to app/ at runtime, where the worker is copied alongside main.js.
  // import.meta.dirname rather than __dirname: the bundle is an ES module.
  worker = new Worker(path.join(import.meta.dirname, 'smtc-worker.js'))

  const push = () => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send('smtc:now-playing', current)
  }

  const refresh = async () => {
    try {
      const { next, rawUpdated } = toNowPlaying(await request('getCurrentMediaSession'), current)
      current = next
      lastRawUpdatedTime = rawUpdated
      push()
    } catch (error) {
      console.error('[smtc] refresh failed:', error)
    }
  }

  worker.on('message', (message: WorkerMessage) => {
    if (message.type === 'response' && message.requestId !== undefined) {
      const resolver = pending.get(message.requestId)
      if (resolver) {
        pending.delete(message.requestId)
        resolver(message)
      }
      return
    }

    // Anything else is a change event from SMTC.
    void refresh()
  })

  worker.on('error', (error) => {
    console.error('[smtc] worker error:', error)
  })

  worker.on('exit', (code) => {
    if (code !== 0) console.error(`[smtc] worker exited with code ${code}`)
    worker = null
  })

  // The renderer asks once on mount; after that it listens.
  ipcMain.handle('smtc:get', () => current)

  void refresh()
}

export function stopSmtc() {
  void worker?.terminate()
  worker = null
  pending.clear()
}
