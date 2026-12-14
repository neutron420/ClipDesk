/**
 * Single main-process manager for Windows notification history capture.
 *
 * Runs one native WinRT UserNotificationListener helper (`ClipdeskNotifications.exe`)
 * for the whole app, maintains a serialized bounded history file in userData,
 * and pushes unread count/status summaries to every open notch window.
 */
import { app, BrowserWindow, powerMonitor, shell } from 'electron'
import { type ChildProcess, spawn } from 'child_process'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'
import { readStore, writeStore } from './store'
import { announceStore } from './ipc/store'

export type NotificationPermission = 'allowed' | 'denied' | 'unspecified' | 'unavailable'

export interface NotificationEntry {
  id: string
  sourceAppId: string
  sourceName: string
  sourceIcon?: string
  windowsId: string
  createdAt: number
  capturedAt: number
  title?: string
  body?: string
  readAt: number | null
  pinned?: boolean
}

export interface KnownNotificationApp {
  sourceAppId: string
  sourceName: string
  sourceIcon?: string
}

export interface NotificationSummary {
  enabled: boolean
  savePreviews: boolean
  permission: NotificationPermission
  supported: boolean
  reason?: string
  unreadCount: number
  latestUnreadApp?: KnownNotificationApp
  excludedApps: string[]
  knownApps: KnownNotificationApp[]
}

export interface RawHelperItem {
  windowsId: string
  createdAtMs: number
  sourceAppId: string
  sourceName: string
  title?: string
  body?: string
}

interface HistoryDisk {
  version: 1
  captureStartedAt: number | null
  clearedAt: number | null
  dismissedBaselineKeys: string[]
  knownApps: KnownNotificationApp[]
  entries: NotificationEntry[]
}

const RETENTION_MS = 7 * 86_400_000
const MAX_ENTRIES = 500
const MAX_BASELINE_KEYS = 2000
const MAX_KNOWN_APPS = 60
const MAX_ICON_CACHE = 120
const MAX_ICON_LEN = 90_000

const historyPath = () => path.join(app.getPath('userData'), 'notifications-history.json')
const iconsPath = () => path.join(app.getPath('userData'), 'notification-icons.json')

const defaultDisk = (): HistoryDisk => ({
  version: 1,
  captureStartedAt: null,
  clearedAt: null,
  dismissedBaselineKeys: [],
  knownApps: [],
  entries: [],
})

export const notifCompositeKey = (sourceAppId: string, windowsId: string, createdAt: number) =>
  `${sourceAppId}::${windowsId}::${createdAt}`

let disk: HistoryDisk = defaultDisk()
let diskLoaded = false
let writeChain: Promise<void> = Promise.resolve()
let iconCache: Record<string, string> = {}
let iconsLoaded = false
let iconWriteChain: Promise<void> = Promise.resolve()

let helper: ChildProcess | null = null
let helperStdoutBuf = ''
let stopping = false
let restartTimer: ReturnType<typeof setTimeout> | null = null
let restartCount = 0
let pendingBaseline = false
let lastObservedRaw: RawHelperItem[] = []

let permission: NotificationPermission = process.platform === 'win32' ? 'unspecified' : 'unavailable'
let permissionReason = process.platform === 'win32' ? '' : 'unsupported_platform'

const pendingResolvers: Array<(ok: NotificationPermission) => void> = []

const readNotifSettings = () => {
  const s = readStore().settings ?? {}
  return {
    enabled: s.notificationsEnabled === true,
    savePreviews: s.notificationPreviews === true,
    excludedApps: Array.isArray(s.excludedNotificationApps)
      ? (s.excludedNotificationApps.filter((x): x is string => typeof x === 'string'))
      : [],
  }
}

const updateNotifSettings = (patch: {
  notificationsEnabled?: boolean
  notificationPreviews?: boolean
  excludedNotificationApps?: string[]
}) => {
  const store = readStore()
  const settings = { ...store.settings, ...patch }
  writeStore({ ...store, settings })
  announceStore('settings', settings)
}

export function pruneHistory(data: HistoryDisk, now = Date.now()): HistoryDisk {
  const cutoff = now - RETENTION_MS
  const fresh = data.entries
    .filter((e) => e.pinned || (e.capturedAt || e.createdAt || 0) >= cutoff)
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.createdAt || b.capturedAt) - (a.createdAt || a.capturedAt))
    .slice(0, MAX_ENTRIES)
  const baseline = data.dismissedBaselineKeys.slice(-MAX_BASELINE_KEYS)
  const known = data.knownApps.slice(0, MAX_KNOWN_APPS)
  return {
    version: 1,
    captureStartedAt: data.captureStartedAt,
    clearedAt: data.clearedAt,
    dismissedBaselineKeys: baseline,
    knownApps: known,
    entries: fresh,
  }
}

function loadHistoryOnce(): HistoryDisk {
  if (diskLoaded) return disk
  diskLoaded = true
  try {
    const raw = JSON.parse(fs.readFileSync(historyPath(), 'utf8')) as Partial<HistoryDisk>
    disk = pruneHistory({
      version: 1,
      captureStartedAt: typeof raw.captureStartedAt === 'number' ? raw.captureStartedAt : null,
      clearedAt: typeof raw.clearedAt === 'number' ? raw.clearedAt : null,
      dismissedBaselineKeys: Array.isArray(raw.dismissedBaselineKeys) ? raw.dismissedBaselineKeys.filter((x): x is string => typeof x === 'string') : [],
      knownApps: Array.isArray(raw.knownApps)
        ? raw.knownApps.filter((k): k is KnownNotificationApp => Boolean(k?.sourceAppId && k?.sourceName))
        : [],
      entries: Array.isArray(raw.entries) ? (raw.entries as NotificationEntry[]) : [],
    })
  } catch {
    disk = defaultDisk()
  }
  if (!iconsLoaded) {
    iconsLoaded = true
    try {
      const rawIcons = JSON.parse(fs.readFileSync(iconsPath(), 'utf8')) as Record<string, unknown>
      const cleaned: Record<string, string> = {}
      let count = 0
      for (const [k, v] of Object.entries(rawIcons ?? {})) {
        if (count >= MAX_ICON_CACHE) break
        if (typeof k === 'string' && typeof v === 'string' && v.startsWith('data:image/') && v.length <= MAX_ICON_LEN) {
          cleaned[k.toLowerCase()] = v
          count++
        }
      }
      iconCache = cleaned
    } catch {
      iconCache = {}
    }
  }
  return disk
}

const getCachedIcon = (sourceAppId: string): string | undefined => {
  if (!sourceAppId) return undefined
  return iconCache[sourceAppId.toLowerCase()]
}

function enqueueIconsPersist(): Promise<void> {
  const keys = Object.keys(iconCache)
  if (keys.length > MAX_ICON_CACHE) {
    const trimmed: Record<string, string> = {}
    for (const k of keys.slice(-MAX_ICON_CACHE)) trimmed[k] = iconCache[k]
    iconCache = trimmed
  }
  const snapshot = JSON.stringify(iconCache)
  iconWriteChain = iconWriteChain
    .then(() => atomicWriteFile(iconsPath(), snapshot))
    .catch((err) => {
      console.error('[notifications] icon cache write failed:', err)
    })
  return iconWriteChain
}

async function atomicWriteFile(file: string, content: string) {
  const dir = path.dirname(file)
  await fs.promises.mkdir(dir, { recursive: true })
  const tmp = `${file}.tmp-${process.pid}`
  try {
    await fs.promises.writeFile(tmp, content, 'utf8')
    try {
      await fs.promises.rename(tmp, file)
    } catch {
      // Windows AV/indexer can briefly lock destination rename; fall back cleanly.
      await fs.promises.copyFile(tmp, file)
      await fs.promises.unlink(tmp).catch(() => {})
    }
  } catch (err) {
    await fs.promises.unlink(tmp).catch(() => {})
    throw err
  }
}

function enqueuePersist(): Promise<void> {
  loadHistoryOnce()
  disk = pruneHistory(disk)
  const snapshot = JSON.stringify(disk)
  writeChain = writeChain
    .then(() => atomicWriteFile(historyPath(), snapshot))
    .catch((err) => {
      console.error('[notifications] history write failed:', err)
    })
  return writeChain
}

export function getNotificationSummary(): NotificationSummary {
  loadHistoryOnce()
  const { enabled, savePreviews, excludedApps } = readNotifSettings()
  const unreadCount = disk.entries.reduce((n, e) => (e.readAt === null ? n + 1 : n), 0)
  const latestUnread = disk.entries.find((e) => e.readAt === null)
  return {
    enabled,
    savePreviews,
    permission,
    supported: process.platform === 'win32' && permission !== 'unavailable',
    reason: permissionReason || undefined,
    unreadCount,
    ...(latestUnread
      ? {
          latestUnreadApp: {
            sourceAppId: latestUnread.sourceAppId,
            sourceName: latestUnread.sourceName,
            sourceIcon: getCachedIcon(latestUnread.sourceAppId),
          },
        }
      : {}),
    excludedApps,
    knownApps: disk.knownApps.map((k) => ({
      ...k,
      sourceIcon: getCachedIcon(k.sourceAppId),
    })),
  }
}

export function getNotificationList(): NotificationEntry[] {
  loadHistoryOnce()
  const { savePreviews } = readNotifSettings()
  // Enforce preview visibility cleanly on read as well as disk write.
  return disk.entries.map((entry) => {
    const sourceIcon = getCachedIcon(entry.sourceAppId)
    return savePreviews
      ? { ...entry, ...(sourceIcon ? { sourceIcon } : {}) }
      : {
          id: entry.id,
          sourceAppId: entry.sourceAppId,
          sourceName: entry.sourceName,
          ...(sourceIcon ? { sourceIcon } : {}),
          windowsId: entry.windowsId,
          createdAt: entry.createdAt,
          capturedAt: entry.capturedAt,
          readAt: entry.readAt,
          ...(entry.pinned ? { pinned: true } : {}),
        }
  })
}

const broadcast = (channel: string, payload?: unknown) => {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
}

const notifySummary = () => broadcast('notifications:summary', getNotificationSummary())
const notifyChanged = () => {
  notifySummary()
  broadcast('notifications:changed')
}

const isExcluded = (item: { sourceAppId: string; sourceName: string }, excludedApps: string[]): boolean => {
  if (excludedApps.length === 0) return false
  const idLower = item.sourceAppId.toLowerCase()
  const nameLower = item.sourceName.toLowerCase()
  return excludedApps.some((ex) => {
    const clean = ex.trim().toLowerCase()
    return clean.length > 0 && (clean === idLower || clean === nameLower)
  })
}

const recordKnownApp = (sourceAppId: string, sourceName: string): boolean => {
  if (!sourceAppId && !sourceName) return false
  const key = (sourceAppId || sourceName).toLowerCase()
  const idx = disk.knownApps.findIndex((a) => a.sourceAppId.toLowerCase() === key)
  if (idx >= 0) {
    if (sourceName && disk.knownApps[idx].sourceName !== sourceName) {
      disk.knownApps[idx] = { sourceAppId, sourceName }
      return true
    }
    return false
  }
  disk.knownApps = [{ sourceAppId: sourceAppId || sourceName, sourceName: sourceName || sourceAppId }, ...disk.knownApps].slice(
    0,
    MAX_KNOWN_APPS,
  )
  return true
}

/**
 * Process a snapshot of current Windows toast notifications from the native helper.
 * Exported cleanly for deterministic testing of deduplication, baseline & privacy rules.
 */
export function ingestHelperSnapshot(items: RawHelperItem[], now = Date.now()): { mutated: boolean; added: number } {
  loadHistoryOnce()
  lastObservedRaw = items
  const { enabled, savePreviews, excludedApps } = readNotifSettings()
  if (!enabled || permission !== 'allowed') return { mutated: false, added: 0 }

  let mutated = false
  let added = 0
  const baselineSet = new Set(disk.dismissedBaselineKeys)

  // Baseline mode right after user turns capture ON: ignore pre-existing Windows alerts.
  if (pendingBaseline) {
    pendingBaseline = false
    for (const item of items) {
      const k = notifCompositeKey(item.sourceAppId, item.windowsId, item.createdAtMs)
      if (!baselineSet.has(k)) {
        baselineSet.add(k)
        disk.dismissedBaselineKeys.push(k)
        mutated = true
      }
      if (recordKnownApp(item.sourceAppId, item.sourceName)) mutated = true
    }
    if (mutated) {
      void enqueuePersist()
      notifySummary()
    }
    return { mutated, added: 0 }
  }

  const cutoff = Math.max(disk.clearedAt ?? 0, (disk.captureStartedAt ?? 0) - 5_000)

  for (const item of items) {
    if (!item || !item.windowsId) continue
    const sourceAppId = item.sourceAppId || item.sourceName || 'Windows'
    const sourceName = item.sourceName || sourceAppId
    const createdAt = Number.isFinite(item.createdAtMs) && item.createdAtMs > 0 ? item.createdAtMs : now

    if (recordKnownApp(sourceAppId, sourceName)) mutated = true
    if (isExcluded({ sourceAppId, sourceName }, excludedApps)) continue

    const key = notifCompositeKey(sourceAppId, item.windowsId, createdAt)
    if (baselineSet.has(key)) continue

    // Check existing entry by exact composite key (update active alert in place without double-counting).
    const existingIdx = disk.entries.findIndex(
      (e) => e.sourceAppId === sourceAppId && e.windowsId === item.windowsId && e.createdAt === createdAt,
    )
    if (existingIdx >= 0) {
      const existing = disk.entries[existingIdx]
      const nextTitle = savePreviews && item.title?.trim() ? item.title.trim() : existing.title
      const nextBody = savePreviews && item.body?.trim() ? item.body.trim() : existing.body
      if (existing.sourceName !== sourceName || existing.title !== nextTitle || existing.body !== nextBody) {
        disk.entries[existingIdx] = {
          ...existing,
          sourceName,
          ...(nextTitle !== undefined ? { title: nextTitle } : {}),
          ...(nextBody !== undefined ? { body: nextBody } : {}),
        }
        mutated = true
      }
      continue
    }

    if (cutoff > 0 && createdAt <= cutoff) continue

    const entry: NotificationEntry = {
      id: randomUUID(),
      sourceAppId,
      sourceName,
      windowsId: item.windowsId,
      createdAt,
      capturedAt: now,
      ...(savePreviews && item.title?.trim() ? { title: item.title.trim() } : {}),
      ...(savePreviews && item.body?.trim() ? { body: item.body.trim() } : {}),
      readAt: null,
    }
    disk.entries.unshift(entry)
    mutated = true
    added++
  }

  if (mutated) {
    void enqueuePersist()
    if (added > 0 || disk.entries.length > 0) notifyChanged()
    else notifySummary()
  }
  return { mutated, added }
}

const mapPermission = (raw: string): NotificationPermission => {
  switch (raw) {
    case 'Allowed':
      return 'allowed'
    case 'Denied':
      return 'denied'
    case 'Unspecified':
      return 'unspecified'
    default:
      return 'unavailable'
  }
}

const findHelperExe = (): string | null => {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'notifications', 'ClipdeskNotifications.exe'),
    path.join(app.getAppPath(), 'native', 'notifications', 'ClipdeskNotifications.exe'),
    path.resolve(process.cwd(), 'native', 'notifications', 'ClipdeskNotifications.exe'),
  ]
  return candidates.find((p) => p && fs.existsSync(p)) ?? null
}

function handleHelperLine(line: string) {
  let msg: any
  try {
    msg = JSON.parse(line)
  } catch {
    return
  }
  if (msg?.event === 'status') {
    const nextPerm = mapPermission(String(msg.access ?? ''))
    const nextReason = String(msg.reason ?? '')
    const changed = nextPerm !== permission || nextReason !== permissionReason
    permission = nextPerm
    permissionReason = nextReason
    if (nextPerm === 'allowed') {
      restartCount = 0
    }

    if (nextPerm === 'denied' || nextPerm === 'unavailable') {
      const { enabled } = readNotifSettings()
      if (enabled && nextPerm === 'unavailable' && nextReason.includes('package')) {
        // Keep disabled cleanly only on revoke if user had enabled it; keep enabled false/status updated.
      }
      if (enabled && nextPerm === 'denied') {
        sendHelperCmd('STOP')
      }
    }

    while (pendingResolvers.length > 0) {
      pendingResolvers.shift()?.(nextPerm)
    }
    if (changed) notifySummary()
    return
  }
  if (msg?.event === 'icon' && typeof msg.sourceAppId === 'string' && typeof msg.sourceIcon === 'string') {
    const appId = msg.sourceAppId.trim().toLowerCase()
    const icon = msg.sourceIcon
    if (appId && icon.startsWith('data:image/') && icon.length <= MAX_ICON_LEN && iconCache[appId] !== icon) {
      loadHistoryOnce()
      iconCache[appId] = icon
      void enqueueIconsPersist()
      notifyChanged()
    }
    return
  }
  if (msg?.event === 'sync' && Array.isArray(msg.items)) {
    restartCount = 0
    ingestHelperSnapshot(msg.items as RawHelperItem[])
  }
}

function sendHelperCmd(cmd: string) {
  if (!helper || helper.killed) return
  try {
    helper.stdin?.write(`${cmd}\n`)
  } catch {}
}

function ensureHelper(): boolean {
  if (process.platform !== 'win32') {
    permission = 'unavailable'
    permissionReason = 'unsupported_platform'
    return false
  }
  if (helper && !helper.killed) return true

  const exe = findHelperExe()
  if (!exe) {
    permission = 'unavailable'
    permissionReason = 'helper_missing'
    return false
  }

  helperStdoutBuf = ''
  const proc = spawn(exe, [String(process.pid)], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
  helper = proc

  proc.stdout?.on('data', (chunk: Buffer) => {
    helperStdoutBuf += chunk.toString('utf8')
    const lines = helperStdoutBuf.split(/\r?\n/)
    helperStdoutBuf = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (trimmed) handleHelperLine(trimmed)
    }
  })

  proc.on('exit', () => {
    if (helper === proc) helper = null
    while (pendingResolvers.length > 0) {
      pendingResolvers.shift()?.(permission)
    }
    if (stopping) return
    const { enabled } = readNotifSettings()
    if (enabled && restartCount < 5) {
      restartCount++
      clearTimeout(restartTimer!)
      restartTimer = setTimeout(() => {
        if (!stopping && readNotifSettings().enabled && ensureHelper()) {
          sendHelperCmd('WATCH')
        }
      }, 2000 * restartCount)
    }
  })

  return true
}

export async function enableNotificationCapture(): Promise<NotificationSummary> {
  loadHistoryOnce()
  updateNotifSettings({ notificationsEnabled: true })

  if (!ensureHelper()) {
    notifySummary()
    return getNotificationSummary()
  }

  pendingBaseline = true
  disk.captureStartedAt = Date.now()
  await enqueuePersist()

  const statusPromise = new Promise<NotificationPermission>((resolve) => {
    const t = setTimeout(() => resolve(permission), 5000)
    pendingResolvers.push((p) => {
      clearTimeout(t)
      resolve(p)
    })
  })
  sendHelperCmd('REQUEST')
  await statusPromise
  notifySummary()
  return getNotificationSummary()
}

export async function disableNotificationCapture(): Promise<NotificationSummary> {
  pendingBaseline = false
  updateNotifSettings({ notificationsEnabled: false })
  sendHelperCmd('STOP')
  notifySummary()
  return getNotificationSummary()
}

export async function refreshNotificationStatus(): Promise<NotificationSummary> {
  if (ensureHelper()) {
    const { enabled } = readNotifSettings()
    sendHelperCmd(enabled ? 'WATCH' : 'STATUS')
    await new Promise((r) => setTimeout(r, 150))
  }
  return getNotificationSummary()
}

export function setNotificationPreviews(savePreviews: boolean): NotificationSummary {
  updateNotifSettings({ notificationPreviews: savePreviews })
  notifyChanged()
  return getNotificationSummary()
}

export function setExcludedNotificationApps(apps: string[]): NotificationSummary {
  const unique = Array.from(new Set(apps.map((a) => a.trim()).filter(Boolean)))
  updateNotifSettings({ excludedNotificationApps: unique })
  notifySummary()
  return getNotificationSummary()
}

export async function markNotificationRead(id: string): Promise<NotificationSummary> {
  loadHistoryOnce()
  const idx = disk.entries.findIndex((e) => e.id === id)
  if (idx >= 0 && disk.entries[idx].readAt === null) {
    disk.entries[idx] = { ...disk.entries[idx], readAt: Date.now() }
    await enqueuePersist()
    notifyChanged()
  }
  return getNotificationSummary()
}

export async function markAllNotificationsRead(): Promise<NotificationSummary> {
  loadHistoryOnce()
  const now = Date.now()
  let changed = false
  disk.entries = disk.entries.map((e) => {
    if (e.readAt === null) {
      changed = true
      return { ...e, readAt: now }
    }
    return e
  })
  if (changed) {
    await enqueuePersist()
    notifyChanged()
  }
  return getNotificationSummary()
}

export async function togglePinNotification(id: string): Promise<NotificationSummary> {
  loadHistoryOnce()
  const idx = disk.entries.findIndex((e) => e.id === id)
  if (idx >= 0) {
    const nextPinned = !disk.entries[idx].pinned
    const copy: NotificationEntry = { ...disk.entries[idx] }
    if (nextPinned) copy.pinned = true
    else delete copy.pinned
    disk.entries[idx] = copy
    await enqueuePersist()
    notifyChanged()
  }
  return getNotificationSummary()
}

export async function deleteNotification(id: string): Promise<NotificationSummary> {
  loadHistoryOnce()
  const target = disk.entries.find((e) => e.id === id)
  if (target) {
    const seenKeys = new Set(disk.dismissedBaselineKeys)
    const k = notifCompositeKey(target.sourceAppId, target.windowsId, target.createdAt)
    if (!seenKeys.has(k)) disk.dismissedBaselineKeys.push(k)
    disk.entries = disk.entries.filter((e) => e.id !== id)
    await enqueuePersist()
    notifyChanged()
  }
  return getNotificationSummary()
}

export async function clearNotificationHistory(): Promise<NotificationSummary> {
  loadHistoryOnce()
  const now = Date.now()
  const seenKeys = new Set(disk.dismissedBaselineKeys)
  const keptPinned: NotificationEntry[] = []
  for (const entry of disk.entries) {
    if (entry.pinned) {
      keptPinned.push(entry)
      continue
    }
    const k = notifCompositeKey(entry.sourceAppId, entry.windowsId, entry.createdAt)
    if (!seenKeys.has(k)) {
      seenKeys.add(k)
      disk.dismissedBaselineKeys.push(k)
    }
  }
  for (const item of lastObservedRaw) {
    const k = notifCompositeKey(item.sourceAppId, item.windowsId, item.createdAtMs)
    if (!seenKeys.has(k)) {
      seenKeys.add(k)
      disk.dismissedBaselineKeys.push(k)
    }
  }
  disk.entries = keptPinned
  disk.clearedAt = now
  await enqueuePersist()
  notifyChanged()
  return getNotificationSummary()
}

export function openWindowsNotificationPrivacy() {
  if (process.platform === 'win32') {
    void shell.openExternal('ms-settings:privacy-notifications')
  }
}

const onResume = () => {
  if (stopping) return
  if (readNotifSettings().enabled && ensureHelper()) {
    sendHelperCmd('WATCH')
  }
}

export function startNotifications() {
  stopping = false
  restartCount = 0
  loadHistoryOnce()
  void enqueuePersist()
  powerMonitor.on('resume', onResume)

  if (!ensureHelper()) return
  const { enabled } = readNotifSettings()
  // Never prompt on launch: WATCH checks already-granted access without UI dialog.
  sendHelperCmd(enabled ? 'WATCH' : 'STATUS')
}

export function stopNotifications() {
  stopping = true
  powerMonitor.removeListener('resume', onResume)
  if (restartTimer) {
    clearTimeout(restartTimer)
    restartTimer = null
  }
  sendHelperCmd('QUIT')
  helper?.kill()
  helper = null
}
