import { useCallback, useEffect, useRef, useState } from 'react'
import { onStoreChange } from '../lib/store'

/** Mirrors BookmarkFolder & BookmarkItem in main/bookmarks.ts. */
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

const DEFAULT_FOLDERS: BookmarkFolder[] = [
  { id: 'design', name: 'Design' },
  { id: 'reading', name: 'Reading' },
  { id: 'work', name: 'Work' },
]

const normalizeTag = (raw: string) => raw.trim().replace(/^#/, '').toLowerCase()

/**
 * Shared persisted bookmarks & collections store synchronized across every notch display.
 */
export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([])
  const [folders, setFolders] = useState<BookmarkFolder[]>(DEFAULT_FOLDERS)
  const loadedBookmarks = useRef(false)
  const loadedFolders = useRef(false)
  // Avoid echoing main-process broadcasts (bookmarks:add + async favicon updates) back via store:set.
  const skipBookmarkSync = useRef(false)
  const skipFolderSync = useRef(false)

  useEffect(() => {
    window.bridge
      ?.invoke<BookmarkItem[]>('store:get', 'bookmarks')
      .then((list) => {
        skipBookmarkSync.current = true
        setBookmarks(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        skipBookmarkSync.current = true
        setBookmarks([])
      })
      .finally(() => {
        loadedBookmarks.current = true
      })

    window.bridge
      ?.invoke<BookmarkFolder[]>('store:get', 'bookmarkFolders')
      .then((list) => {
        skipFolderSync.current = true
        setFolders(Array.isArray(list) ? list : DEFAULT_FOLDERS)
      })
      .catch(() => {
        skipFolderSync.current = true
        setFolders(DEFAULT_FOLDERS)
      })
      .finally(() => {
        loadedFolders.current = true
      })
  }, [])

  useEffect(
    () =>
      onStoreChange<BookmarkItem[]>('bookmarks', (list) => {
        skipBookmarkSync.current = true
        setBookmarks(Array.isArray(list) ? list : [])
      }),
    [],
  )
  useEffect(
    () =>
      onStoreChange<BookmarkFolder[]>('bookmarkFolders', (list) => {
        skipFolderSync.current = true
        setFolders(Array.isArray(list) ? list : DEFAULT_FOLDERS)
      }),
    [],
  )

  useEffect(() => {
    if (!loadedBookmarks.current) return
    if (skipBookmarkSync.current) {
      skipBookmarkSync.current = false
      return
    }
    void window.bridge?.invoke('store:set', 'bookmarks', bookmarks)
  }, [bookmarks])

  useEffect(() => {
    if (!loadedFolders.current) return
    if (skipFolderSync.current) {
      skipFolderSync.current = false
      return
    }
    void window.bridge?.invoke('store:set', 'bookmarkFolders', folders)
  }, [folders])

  const addBookmark = useCallback(
    async (
      url: string,
      options?: { folderId?: string | null; tags?: string[]; source?: 'drop' | 'paste' | 'shortcut' },
    ) => {
      const added = await window.bridge?.invoke<BookmarkItem | null>('bookmarks:add', {
        url,
        folderId: options?.folderId ?? null,
        tags: options?.tags ?? [],
        source: options?.source ?? 'paste',
      })
      if (added) {
        skipBookmarkSync.current = true
        setBookmarks((prev) => [added, ...prev.filter((b) => b.id !== added.id && b.url !== added.url)])
      }
      return added ?? null
    },
    [],
  )

  const openBookmark = useCallback((url: string) => {
    void window.bridge?.invoke('bookmarks:open', url)
  }, [])

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id))
  }, [])

  const moveToFolder = useCallback((id: string, folderId: string | null) => {
    setBookmarks((prev) => prev.map((b) => (b.id === id ? { ...b, folderId } : b)))
  }, [])

  const toggleTag = useCallback((id: string, rawTag: string) => {
    const tag = normalizeTag(rawTag)
    if (!tag) return
    setBookmarks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b
        const has = b.tags.includes(tag)
        return { ...b, tags: has ? b.tags.filter((t) => t !== tag) : [...b.tags, tag] }
      }),
    )
  }, [])

  const addTag = useCallback((id: string, rawTag: string) => {
    const tag = normalizeTag(rawTag)
    if (!tag) return
    setBookmarks((prev) =>
      prev.map((b) => (b.id === id && !b.tags.includes(tag) ? { ...b, tags: [...b.tags, tag] } : b)),
    )
  }, [])

  const addFolder = useCallback((name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return null
    const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'folder'}-${crypto.randomUUID().slice(0, 4)}`
    const folder: BookmarkFolder = { id, name: trimmed }
    setFolders((prev) => {
      if (prev.some((f) => f.name.toLowerCase() === trimmed.toLowerCase())) return prev
      return [...prev, folder]
    })
    return folder
  }, [])

  const removeFolder = useCallback((folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId))
    setBookmarks((prev) => prev.map((b) => (b.folderId === folderId ? { ...b, folderId: null } : b)))
  }, [])

  const clearAll = useCallback(() => {
    setBookmarks([])
  }, [])

  return {
    bookmarks,
    folders,
    addBookmark,
    openBookmark,
    removeBookmark,
    moveToFolder,
    toggleTag,
    addTag,
    addFolder,
    removeFolder,
    clearAll,
  }
}
