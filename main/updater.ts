
import { app, BrowserWindow, ipcMain, shell } from 'electron'
import * as electronUpdater from 'electron-updater'
import { readStore, writeStore } from './store'
import { announceStore } from './ipc/store'

type Updater = typeof import('electron-updater')
const { autoUpdater } = ((electronUpdater as unknown as { default?: Updater }).default ?? electronUpdater) as Updater

export type UpdateStatus =
  | 'dev'
  | 'store'
  | 'idle'
  | 'checking'
  | 'none'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'error'

export interface UpdateState {
  status: UpdateStatus
  version: string
  next?: string
  releaseNotes?: string[]
  releaseUrl?: string
  percent?: number
  transferredMb?: number
  totalMb?: number
  bytesPerSec?: number
  lastCheckedAt?: number
  error?: string
  justUpdatedFrom?: string | null
  autoCheck: boolean
  dismissedVersion?: string | null
}

const RELEASES_BASE = 'https://github.com/neutron420/clipdesk/releases'
const EVERY = 6 * 60 * 60 * 1000
const INITIAL_DELAY = 45_000
const store = process.windowsStore === true

/** Compare dotted semver strings cleanly (`> 0` when `next > prev`). */
export function compareSemver(prev: string, next: string): number {
  const parse = (raw: string) =>
    String(raw)
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .slice(0, 3)
      .map((n) => Number.parseInt(n, 10) || 0)
  const [a1 = 0, a2 = 0, a3 = 0] = parse(prev)
  const [b1 = 0, b2 = 0, b3 = 0] = parse(next)
  if (b1 !== a1) return b1 - a1
  if (b2 !== a2) return b2 - a2
  return b3 - a3
}

/** Extract readable release bullet lines from HTML or Markdown release notes. */
export function parseReleaseSummary(rawNotes: unknown): string[] {
  if (!rawNotes) return []
  const chunks: string[] = []
  if (typeof rawNotes === 'string') {
    chunks.push(rawNotes)
  } else if (Array.isArray(rawNotes)) {
    for (const item of rawNotes) {
      if (item && typeof item === 'object' && typeof (item as { note?: unknown }).note === 'string') {
        chunks.push((item as { note: string }).note)
      }
    }
  }
  const plain = chunks
    .join('\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/?(?:p|div|br|ul|ol|h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")

  return plain
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*•#]+\s*/, '').trim())
    .filter((line) => line.length > 0 && !/^what'?s new:?$/i.test(line))
    .slice(0, 5)
}

/** Builds a strictly scoped HTTPS GitHub Releases link. */
export function buildReleaseUrl(tag?: string): string {
  const clean = typeof tag === 'string' ? tag.trim().replace(/^v/i, '') : ''
  if (/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(clean)) {
    return `${RELEASES_BASE}/tag/${clean}`
  }
  return RELEASES_BASE
}

let state: UpdateState = {
  status: store ? 'store' : app.isPackaged ? 'idle' : 'dev',
  version: app.getVersion(),
  autoCheck: true,
}

let checkPromise: Promise<UpdateState> | null = null
let downloadPromise: Promise<UpdateState> | null = null
let bgTimer: ReturnType<typeof setInterval> | undefined

const publish = (patch: Partial<UpdateState>) => {
  state = { ...state, ...patch }
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('update:state', state)
  }
}

const isAutoCheckEnabled = () => readStore().settings?.autoCheckUpdates !== false

const friendlyError = (err: unknown): string => {
  const msg = String((err as { message?: string })?.message ?? err ?? '')
  if (/net::|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout|5\d\d/i.test(msg)) {
    return 'Could not reach GitHub Releases. Check your connection and try again.'
  }
  if (/sha512|checksum|signature|integrity/i.test(msg)) {
    return 'Update verification failed. Download aborted safely.'
  }
  if (/404|Cannot find latest\.yml/i.test(msg)) {
    return 'No published update feed found yet.'
  }
  return 'Update check failed. Your current version and data are untouched.'
}

async function runCheck(manual: boolean): Promise<UpdateState> {
  if (!app.isPackaged || store) return state
  if (state.status === 'downloading' || state.status === 'installing' || state.status === 'ready') return state
  if (checkPromise) return checkPromise

  if (manual) {
    // Manual checks intentionally clear prior snooze so user sees any pending release.
    const persisted = readStore()
    if (persisted.dismissedUpdateVersion) {
      writeStore({ ...persisted, dismissedUpdateVersion: null })
      publish({ dismissedVersion: null })
    }
  }

  publish({ status: 'checking', error: undefined })
  checkPromise = (async () => {
    try {
      await autoUpdater.checkForUpdates()
      return state
    } catch (err) {
      publish({ status: 'error', error: friendlyError(err), lastCheckedAt: Date.now() })
      return state
    } finally {
      checkPromise = null
    }
  })()
  return checkPromise
}

async function runDownload(): Promise<UpdateState> {
  if (!app.isPackaged || store) return state
  if (state.status === 'ready') return state
  if (downloadPromise) return downloadPromise

  if (state.status !== 'available' && state.status !== 'downloading') {
    const checked = await runCheck(true)
    if (checked.status !== 'available') return checked
  }

  publish({ status: 'downloading', percent: 0, error: undefined })
  downloadPromise = (async () => {
    try {
      await autoUpdater.downloadUpdate()
      return state
    } catch (err) {
      publish({ status: 'error', error: friendlyError(err) })
      return state
    } finally {
      downloadPromise = null
    }
  })()
  return downloadPromise
}

export function startUpdater() {
  const version = app.getVersion()
  const persisted = readStore()
  const autoCheck = persisted.settings?.autoCheckUpdates !== false
  let justUpdatedFrom: string | null = null

  if (app.isPackaged && !store) {
    if (typeof persisted.lastVersion === 'string' && compareSemver(persisted.lastVersion, version) > 0) {
      justUpdatedFrom = persisted.lastVersion
    }
    if (persisted.lastVersion !== version) {
      writeStore({ ...persisted, lastVersion: version, dismissedUpdateVersion: null })
    }
  }

  state = {
    status: store ? 'store' : app.isPackaged ? 'idle' : 'dev',
    version,
    autoCheck,
    justUpdatedFrom,
    dismissedVersion: persisted.dismissedUpdateVersion ?? null,
  }

  ipcMain.handle('update:get', () => state)
  ipcMain.handle('update:check', () => runCheck(true))
  ipcMain.handle('update:download', () => runDownload())
  ipcMain.handle('update:install', () => {
    if (!app.isPackaged || store || state.status !== 'ready') return false
    publish({ status: 'installing', error: undefined })
    setImmediate(() => autoUpdater.quitAndInstall(false, true))
    return true
  })
  ipcMain.handle('update:dismiss', () => {
    const latest = readStore()
    const dismissedVersion = state.next ?? latest.dismissedUpdateVersion ?? null
    writeStore({ ...latest, dismissedUpdateVersion: dismissedVersion })
    publish({ dismissedVersion, justUpdatedFrom: null })
    return state
  })
  ipcMain.handle('update:set-auto', (_event, enabled: unknown) => {
    const nextAuto = Boolean(enabled)
    const latest = readStore()
    const nextSettings = { ...latest.settings, autoCheckUpdates: nextAuto }
    writeStore({ ...latest, settings: nextSettings })
    announceStore('settings', nextSettings)
    publish({ autoCheck: nextAuto })
    return state
  })
  ipcMain.handle('update:open-notes', () => {
    const url = buildReleaseUrl(state.next ?? state.version)
    return shell.openExternal(url)
  })

  if (!app.isPackaged || store) return

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('checking-for-update', () => publish({ status: 'checking', error: undefined }))
  autoUpdater.on('update-not-available', () =>
    publish({ status: 'none', lastCheckedAt: Date.now(), error: undefined }),
  )
  autoUpdater.on('update-available', (info) => {
    const notes = parseReleaseSummary(info.releaseNotes)
    publish({
      status: 'available',
      next: info.version,
      releaseNotes: notes,
      releaseUrl: buildReleaseUrl(info.version),
      lastCheckedAt: Date.now(),
      error: undefined,
      dismissedVersion: readStore().dismissedUpdateVersion ?? null,
    })
  })
  autoUpdater.on('download-progress', (p) =>
    publish({
      status: 'downloading',
      percent: Math.min(100, Math.max(0, Math.round(p.percent))),
      transferredMb: Math.round((p.transferred / 1_048_576) * 10) / 10,
      totalMb: Math.round((p.total / 1_048_576) * 10) / 10,
      bytesPerSec: p.bytesPerSecond,
    }),
  )
  autoUpdater.on('update-downloaded', (info) =>
    publish({
      status: 'ready',
      next: info.version,
      releaseNotes: state.releaseNotes ?? parseReleaseSummary(info.releaseNotes),
      releaseUrl: buildReleaseUrl(info.version),
      percent: 100,
      error: undefined,
    }),
  )
  autoUpdater.on('error', (err) => {
    publish({ status: 'error', error: friendlyError(err), lastCheckedAt: Date.now() })
  })

  // Delay startup check so notch paint and native helpers settle first.
  setTimeout(() => {
    if (isAutoCheckEnabled()) void runCheck(false)
  }, INITIAL_DELAY)

  clearInterval(bgTimer)
  bgTimer = setInterval(() => {
    if (isAutoCheckEnabled()) void runCheck(false)
  }, EVERY)
}
