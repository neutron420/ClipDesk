import { useCallback, useEffect, useState } from 'react'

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

const DEFAULT_SUMMARY: NotificationSummary = {
  enabled: false,
  savePreviews: false,
  permission: 'unspecified',
  supported: true,
  unreadCount: 0,
  excludedApps: [],
  knownApps: [],
}

/** Subscribes to live unread count/status across all notches, fetching full inbox only when `loadList` is true. */
export function useNotifications(loadList = false) {
  const [summary, setSummary] = useState<NotificationSummary>(DEFAULT_SUMMARY)
  const [entries, setEntries] = useState<NotificationEntry[]>([])
  const [busy, setBusy] = useState(false)

  const fetchList = useCallback(() => {
    void window.bridge
      ?.invoke<NotificationEntry[]>('notifications:list')
      .then((res) => setEntries(Array.isArray(res) ? res : []))
      .catch(() => {})
  }, [])

  useEffect(() => {
    void window.bridge
      ?.invoke<NotificationSummary>('notifications:summary')
      .then((res) => {
        if (res) setSummary(res)
      })
      .catch(() => {})

    if (loadList) fetchList()

    const unsubSummary = window.bridge?.on<NotificationSummary>('notifications:summary', (next) => {
      if (next) setSummary(next)
    })
    const unsubChanged = window.bridge?.on('notifications:changed', () => {
      if (loadList) fetchList()
    })
    return () => {
      unsubSummary?.()
      unsubChanged?.()
    }
  }, [loadList, fetchList])

  const enable = useCallback(async () => {
    setBusy(true)
    try {
      const next = await window.bridge?.invoke<NotificationSummary>('notifications:enable')
      if (next) setSummary(next)
      if (loadList) fetchList()
      return next
    } finally {
      setBusy(false)
    }
  }, [loadList, fetchList])

  const disable = useCallback(async () => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:disable')
    if (next) setSummary(next)
  }, [])

  const refresh = useCallback(async () => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:refresh')
    if (next) setSummary(next)
    if (loadList) fetchList()
  }, [loadList, fetchList])

  const setPreviews = useCallback(
    async (on: boolean) => {
      const next = await window.bridge?.invoke<NotificationSummary>('notifications:set-previews', on)
      if (next) setSummary(next)
      if (loadList) fetchList()
    },
    [loadList, fetchList],
  )

  const setExcluded = useCallback(async (apps: string[]) => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:set-excluded', apps)
    if (next) setSummary(next)
  }, [])

  const markRead = useCallback(async (id: string) => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:mark-read', id)
    if (next) setSummary(next)
    setEntries((prev) => prev.map((e) => (e.id === id && e.readAt === null ? { ...e, readAt: Date.now() } : e)))
  }, [])

  const markAllRead = useCallback(async () => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:mark-all-read')
    if (next) setSummary(next)
    const now = Date.now()
    setEntries((prev) => prev.map((e) => (e.readAt === null ? { ...e, readAt: now } : e)))
  }, [])

  const togglePin = useCallback(async (id: string) => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:toggle-pin', id)
    if (next) setSummary(next)
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, pinned: !e.pinned } : e)))
  }, [])

  const deleteEntry = useCallback(async (id: string) => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:delete', id)
    if (next) setSummary(next)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }, [])

  const clearHistory = useCallback(async () => {
    const next = await window.bridge?.invoke<NotificationSummary>('notifications:clear')
    if (next) setSummary(next)
    setEntries((prev) => prev.filter((e) => Boolean(e.pinned)))
  }, [])

  const openPrivacy = useCallback(() => {
    void window.bridge?.invoke('notifications:open-privacy')
  }, [])

  return {
    summary,
    entries,
    busy,
    enable,
    disable,
    refresh,
    setPreviews,
    setExcluded,
    markRead,
    markAllRead,
    togglePin,
    deleteEntry,
    clearHistory,
    openPrivacy,
  }
}
