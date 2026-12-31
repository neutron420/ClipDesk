import { useEffect, useMemo, useState } from 'react'

/** Mirrors TopApp in main/ipc/apps.ts. */
export interface TopApp {
  id: string
  name: string
  icon: string | null
}

const clientAppCache = new Map<string, TopApp>()

/** The apps used most, by Windows' own count; asked for once per mount, while enabled. */
export function useTopApps(enabled = true) {
  const [apps, setApps] = useState<TopApp[] | null>(null)
  useEffect(() => {
    if (!enabled) return
    window.bridge
      ?.invoke<TopApp[]>('apps:top')
      .then((list) => {
        for (const item of list) clientAppCache.set(item.id, item)
        setApps(list)
      })
      .catch(() => setApps([]))
  }, [enabled])
  return apps
}

/** Every installed app, by name, for picking favourites. */
export function useAllApps() {
  const [apps, setApps] = useState<{ id: string; name: string }[] | null>(null)
  useEffect(() => {
    window.bridge
      ?.invoke<{ id: string; name: string }[]>('apps:all')
      .then(setApps)
      .catch(() => setApps([]))
  }, [])
  return apps
}

/** Names and icons for these app ids, looked up (and cached) by the main process. */
export function useAppInfo(ids: string[]) {
  const key = ids.join('|')
  const cached = useMemo(
    () => ids.flatMap((id) => (clientAppCache.has(id) ? [clientAppCache.get(id)!] : [])),
    [key],
  )
  const [fetched, setFetched] = useState<TopApp[]>(cached)

  useEffect(() => {
    setFetched(cached)
    const missing = ids.filter((id) => !clientAppCache.has(id))
    if (!missing.length) return
    let cancelled = false
    const timer = setTimeout(() => {
      window.bridge
        ?.invoke<TopApp[]>('apps:describe', missing)
        .then((list) => {
          if (cancelled) return
          for (const item of list) clientAppCache.set(item.id, item)
          setFetched(ids.flatMap((id) => (clientAppCache.has(id) ? [clientAppCache.get(id)!] : [])))
        })
        .catch(() => {})
    }, 50)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [key])

  return fetched.length ? fetched : cached
}

export const launchApp = (id: string) => void window.bridge?.invoke('apps:launch', id)
export const pickCustomApp = () => window.bridge?.invoke<TopApp | null>('apps:pick-file')
