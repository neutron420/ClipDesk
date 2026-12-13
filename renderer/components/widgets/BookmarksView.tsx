import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BookmarkSimple,
  Check,
  DotsThree,
  FolderSimple,
  Globe,
  Hash,
  LinkSimple,
  MagnifyingGlass,
  Plus,
  Trash,
  X,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { useBookmarks, type BookmarkItem } from '../../hooks/useBookmarks'

/** Compact two-pane Bookmarks dimensions inside Clipdesk's notch shell. */
export const BOOKMARKS_WIDTH = CHROME_X + 676
export const BOOKMARKS_HEIGHT = CHROME_Y + 272

type FilterMode = { kind: 'all' } | { kind: 'folder'; id: string } | { kind: 'tag'; tag: string }

type DragState = {
  bookmark: BookmarkItem
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  width: number
  x: number
  y: number
  active: boolean
}

const stop = (event: React.SyntheticEvent) => event.stopPropagation()

const cleanedFaviconCache = new Map<string, string>()

const isOpaqueWhiteRgba = (data: Uint8ClampedArray, idx: number) =>
  data[idx + 3] >= 242 && data[idx] >= 234 && data[idx + 1] >= 234 && data[idx + 2] >= 234

const stripWhiteSquareFromFavicon = (src: string, cb: (cleaned: string) => void) => {
  const cached = cleanedFaviconCache.get(src)
  if (cached) {
    cb(cached)
    return
  }
  if (!src.startsWith('data:image/') || src.startsWith('data:image/svg')) {
    cb(src)
    return
  }
  const img = new Image()
  img.onload = () => {
    try {
      const size = 48
      const c = document.createElement('canvas')
      c.width = size
      c.height = size
      const ctx = c.getContext('2d')
      if (!ctx) return cb(src)
      ctx.drawImage(img, 0, 0, size, size)
      const imgData = ctx.getImageData(0, 0, size, size)
      const d = imgData.data

      const corners = [
        0,
        (size - 1) * 4,
        (size - 1) * size * 4,
        (size * size - 1) * 4,
      ]
      if (!corners.every((idx) => isOpaqueWhiteRgba(d, idx))) {
        cleanedFaviconCache.set(src, src)
        return cb(src)
      }

      let edgeWhite = 0
      let edgeTotal = 0
      for (let i = 0; i < size; i += 1) {
        const edges = [i * 4, ((size - 1) * size + i) * 4, i * size * 4, (i * size + size - 1) * 4]
        for (const idx of edges) {
          edgeTotal += 1
          if (isOpaqueWhiteRgba(d, idx)) edgeWhite += 1
        }
      }
      if (edgeWhite / edgeTotal < 0.85) {
        cleanedFaviconCache.set(src, src)
        return cb(src)
      }

      let inkPixels = 0
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 20 && !isOpaqueWhiteRgba(d, i)) inkPixels += 1
      }
      if (inkPixels < 20) {
        cleanedFaviconCache.set(src, src)
        return cb(src)
      }

      const visited = new Uint8Array(size * size)
      const queue = new Int32Array(size * size)
      let head = 0
      let tail = 0
      const enqueue = (x: number, y: number) => {
        if (x < 0 || y < 0 || x >= size || y >= size) return
        const pos = y * size + x
        if (visited[pos]) return
        const idx = pos * 4
        if (d[idx + 3] >= 240 && d[idx] >= 230 && d[idx + 1] >= 230 && d[idx + 2] >= 230) {
          visited[pos] = 1
          queue[tail++] = pos
        }
      }
      for (let i = 0; i < size; i += 1) {
        enqueue(i, 0)
        enqueue(i, size - 1)
        enqueue(0, i)
        enqueue(size - 1, i)
      }
      while (head < tail) {
        const pos = queue[head++]
        const idx = pos * 4
        d[idx] = 0
        d[idx + 1] = 0
        d[idx + 2] = 0
        d[idx + 3] = 0
        const x = pos % size
        const y = (pos - x) / size
        enqueue(x + 1, y)
        enqueue(x - 1, y)
        enqueue(x, y + 1)
        enqueue(x, y - 1)
      }

      ctx.putImageData(imgData, 0, 0)
      const result = c.toDataURL('image/png')
      cleanedFaviconCache.set(src, result)
      cb(result)
    } catch {
      cb(src)
    }
  }
  img.onerror = () => cb(src)
  img.src = src
}

const FaviconTile: React.FC<{ bookmark: BookmarkItem }> = ({ bookmark }) => {
  const [imgFailed, setImgFailed] = useState(false)
  const [src, setSrc] = useState<string | null>(() =>
    bookmark.favicon ? (cleanedFaviconCache.get(bookmark.favicon) ?? bookmark.favicon) : null,
  )

  useEffect(() => {
    setImgFailed(false)
    if (!bookmark.favicon) {
      setSrc(null)
      return
    }
    let alive = true
    setSrc(cleanedFaviconCache.get(bookmark.favicon) ?? bookmark.favicon)
    stripWhiteSquareFromFavicon(bookmark.favicon, (cleaned) => {
      if (alive) setSrc(cleaned)
    })
    return () => {
      alive = false
    }
  }, [bookmark.favicon])

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        onError={() => setImgFailed(true)}
        className="h-[22px] w-[22px] shrink-0 object-contain"
      />
    )
  }

  return (
    <Globe
      size={18}
      weight="regular"
      className="shrink-0 text-[#12161A]/65"
      aria-hidden
    />
  )
}

/**
 * Two-pane Bookmarks manager inside Clipdesk's notch:
 * warm matte olive collections sidebar (#9D9A62) + frosted slate-blue search & list pane (#7F96A7).
 */
export const BookmarksView: React.FC<{ store: ReturnType<typeof useBookmarks> }> = ({ store }) => {
  const {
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
  } = store

  const [filter, setFilter] = useState<FilterMode>({ kind: 'all' })
  const [linkDraft, setLinkDraft] = useState('')
  const [linkInvalid, setLinkInvalid] = useState(false)
  const [query, setQuery] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [addingFolder, setAddingFolder] = useState(false)
  const [folderDraft, setFolderDraft] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [editingTagFor, setEditingTagFor] = useState<string | null>(null)
  const [tagDraft, setTagDraft] = useState('')
  const [drag, setDrag] = useState<DragState | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)

  const dropTargetsRef = useRef<Record<string, HTMLElement | null>>({})
  const dragRef = useRef<DragState | null>(null)
  const dropTargetRef = useRef<string | null>(null)
  const suppressedClickRef = useRef(false)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const moveToFolderRef = useRef(moveToFolder)
  moveToFolderRef.current = moveToFolder
  const addTagRef = useRef(addTag)
  addTagRef.current = addTag

  useEffect(() => () => clearTimeout(copiedTimerRef.current), [])

  // Pointer-based drag-and-drop so bookmark rows drop cleanly onto folders or #tags without triggering native URL drag.
  useEffect(() => {
    const hitTestTarget = (x: number, y: number): string | null => {
      for (const [key, el] of Object.entries(dropTargetsRef.current)) {
        if (!el) continue
        const r = el.getBoundingClientRect()
        if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 4 && y <= r.bottom + 4) {
          return key
        }
      }
      return null
    }

    const onPointerMove = (event: PointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      const dx = event.clientX - cur.startX
      const dy = event.clientY - cur.startY
      if (!cur.active && Math.hypot(dx, dy) < 9) return

      const next: DragState = {
        ...cur,
        active: true,
        x: event.clientX - cur.offsetX,
        y: event.clientY - cur.offsetY,
      }
      dragRef.current = next
      setDrag(next)

      const hit = hitTestTarget(event.clientX, event.clientY)
      dropTargetRef.current = hit
      setDropTarget(hit)
    }

    const onPointerUp = () => {
      const cur = dragRef.current
      const target = dropTargetRef.current
      if (!cur) return

      if (cur.active) {
        suppressedClickRef.current = true
        requestAnimationFrame(() => {
          suppressedClickRef.current = false
        })
        if (target?.startsWith('folder:')) {
          moveToFolderRef.current(cur.bookmark.id, target.slice('folder:'.length))
        } else if (target === 'all') {
          moveToFolderRef.current(cur.bookmark.id, null)
        } else if (target?.startsWith('tag:')) {
          addTagRef.current(cur.bookmark.id, target.slice('tag:'.length))
        }
      }

      dragRef.current = null
      dropTargetRef.current = null
      setDrag(null)
      setDropTarget(null)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [])

  const startRowPointer = (event: React.PointerEvent<HTMLDivElement>, bookmark: BookmarkItem) => {
    if (event.button !== 0) return
    const target = event.target as HTMLElement
    if (target.closest('button') || target.closest('input')) return

    const rect = event.currentTarget.getBoundingClientRect()
    dragRef.current = {
      bookmark,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: Math.min(rect.width, 230),
      x: rect.left,
      y: rect.top,
      active: false,
    }
  }

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of bookmarks) {
      for (const t of item.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
  }, [bookmarks])

  const folderCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const item of bookmarks) {
      if (item.folderId) counts.set(item.folderId, (counts.get(item.folderId) ?? 0) + 1)
    }
    return counts
  }, [bookmarks])

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return bookmarks.filter((item) => {
      if (filter.kind === 'folder' && item.folderId !== filter.id) return false
      if (filter.kind === 'tag' && !item.tags.includes(filter.tag)) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.host.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q) ||
        item.tags.some((t) => `#${t}`.includes(q) || t.includes(q))
      )
    })
  }, [bookmarks, filter, query])

  const submitLink = async (raw: string) => {
    const targetFolder = filter.kind === 'folder' ? filter.id : null
    const targetTags = filter.kind === 'tag' ? [filter.tag] : []
    const added = await addBookmark(raw, { folderId: targetFolder, tags: targetTags, source: 'paste' })
    if (added) {
      setLinkDraft('')
      setLinkInvalid(false)
    } else {
      setLinkInvalid(true)
      setTimeout(() => setLinkInvalid(false), 1200)
    }
  }

  const submitFolder = () => {
    const created = addFolder(folderDraft)
    setFolderDraft('')
    setAddingFolder(false)
    if (created) setFilter({ kind: 'folder', id: created.id })
  }

  const submitTagForRow = (bookmarkId: string) => {
    const cleaned = tagDraft.trim().replace(/^#/, '')
    if (cleaned) addTag(bookmarkId, cleaned)
    setTagDraft('')
    setEditingTagFor(null)
  }

  const copyUrl = (bookmark: BookmarkItem) => {
    void window.bridge?.invoke<boolean>('files:copy', { kind: 'link', text: bookmark.url }).then((ok) => {
      if (!ok) return
      setCopiedId(bookmark.id)
      clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopiedId(null), 1100)
    })
  }

  return (
    <div
      className="flex h-full gap-2.5"
      onClick={(event) => {
        stop(event)
        setMenuOpen(false)
      }}
      onDragOver={(event) => {
        const types = Array.from(event.dataTransfer?.types ?? [])
        if (types.includes('text/uri-list') || types.includes('URL') || types.includes('text/x-moz-url')) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'copy'
        }
      }}
      onDrop={(event) => {
        const dropped = (event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain')).trim()
        if (!dropped) return
        event.preventDefault()
        event.stopPropagation()
        void submitLink(dropped)
      }}
    >
      {/* Left Sidebar Card — Warm Olive Surface (#9D9A62) */}
      <aside className="relative flex w-[186px] shrink-0 flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#9E9B63] via-[#9B9860] to-[#A4A169] px-3 py-2.5 text-[#161712] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
        {/* Sidebar Header */}
        <div className="mb-2 flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-1.5">
            <BookmarkSimple size={13.5} weight="duotone" className="shrink-0 text-[#161712]/80" />
            <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#161712]">Bookmarks</span>
          </div>

          <div className="relative flex items-center gap-1">
            <span className="text-[11px] font-semibold tabular-nums text-[#161712]/55">{bookmarks.length}</span>
            <button
              type="button"
              aria-label="Bookmark options"
              onClick={(event) => {
                stop(event)
                setMenuOpen((o) => !o)
              }}
              className="grid h-[18px] w-[18px] place-items-center rounded-[5px] text-[#161712]/60 transition-colors hover:bg-black/[0.08] hover:text-[#161712]"
            >
              <DotsThree size={13} weight="bold" />
            </button>

            {menuOpen && (
              <div
                data-notch-part
                onClick={stop}
                className="absolute right-0 top-[22px] z-30 w-[144px] rounded-[10px] border border-white/12 bg-[#161618] p-1 text-white shadow-[0_12px_28px_-6px_rgba(0,0,0,0.75)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setAddingFolder(true)
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[7px] px-2 py-1.5 text-left text-[11px] font-medium text-white/85 transition-colors hover:bg-white/[0.1]"
                >
                  <Plus size={11} weight="bold" />
                  <span>New folder</span>
                </button>
                {bookmarks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      clearAll()
                    }}
                    className="flex w-full items-center gap-1.5 rounded-[7px] px-2 py-1.5 text-left text-[11px] font-medium text-[#FF6961] transition-colors hover:bg-[#FF453A]/15"
                  >
                    <Trash size={11} weight="duotone" />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Paste a link Input */}
        <div
          className={`mb-2 flex shrink-0 items-center rounded-[8px] border px-2.5 py-[5px] transition-colors ${
            linkInvalid
              ? 'border-[#FF453A]/60 bg-[#FF453A]/15'
              : 'border-black/[0.07] bg-black/[0.08] focus-within:border-black/20 focus-within:bg-black/[0.11]'
          }`}
        >
          <input
            type="text"
            value={linkDraft}
            placeholder="Paste a link"
            onChange={(event) => {
              setLinkDraft(event.target.value)
              if (linkInvalid) setLinkInvalid(false)
            }}
            onPaste={(event) => {
              const pasted = event.clipboardData.getData('text/plain').trim()
              if (/^https?:\/\/[^\s]+$/i.test(pasted)) {
                event.preventDefault()
                void submitLink(pasted)
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && linkDraft.trim()) {
                event.preventDefault()
                void submitLink(linkDraft)
              } else if (event.key === 'Escape') {
                setLinkDraft('')
              }
            }}
            className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#161712] outline-none placeholder:text-[#161712]/42"
          />
          {linkDraft.trim().length > 0 && (
            <button
              type="button"
              aria-label="Save link"
              onClick={() => void submitLink(linkDraft)}
              className="ml-1 grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] bg-[#161712] text-[#A4A169]"
            >
              <Plus size={10} weight="bold" />
            </button>
          )}
        </div>

        {/* Filters: All, Folders, Tags */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            ref={(el) => {
              dropTargetsRef.current.all = el
            }}
            type="button"
            onClick={() => setFilter({ kind: 'all' })}
            className={`flex w-full items-center justify-between rounded-[7px] px-2 py-[4.5px] text-left text-[11.5px] transition-colors ${
              dropTarget === 'all' && drag?.active
                ? 'bg-black/[0.2] ring-1 ring-black/30 font-semibold text-[#131410]'
                : filter.kind === 'all'
                  ? 'bg-black/[0.11] font-semibold text-[#131410]'
                  : 'font-medium text-[#161712]/78 hover:bg-black/[0.06]'
            }`}
          >
            <span>All</span>
            <span className="text-[11px] tabular-nums text-[#161712]/55">{bookmarks.length}</span>
          </button>

          {/* Collections / Folders */}
          <div className="mt-0.5 flex flex-col gap-[1px]">
            {folders.map((folder) => {
              const active = filter.kind === 'folder' && filter.id === folder.id
              const dropKey = `folder:${folder.id}`
              const isDrop = dropTarget === dropKey && drag?.active
              const count = folderCounts.get(folder.id) ?? 0
              return (
                <div
                  key={folder.id}
                  ref={(el) => {
                    dropTargetsRef.current[dropKey] = el
                  }}
                  className={`group flex items-center justify-between rounded-[7px] px-2 py-[4.5px] transition-all ${
                    isDrop
                      ? 'bg-black/[0.2] ring-1 ring-black/30 font-semibold text-[#131410]'
                      : active
                        ? 'bg-black/[0.13] font-semibold text-[#131410]'
                        : 'font-medium text-[#161712]/78 hover:bg-black/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setFilter({ kind: 'folder', id: folder.id })}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11.5px]"
                  >
                    <FolderSimple
                      size={12.5}
                      weight={active ? 'fill' : 'regular'}
                      className="shrink-0 text-[#161712]/70"
                    />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    {folder.id !== 'design' && folder.id !== 'reading' && folder.id !== 'work' && (
                      <button
                        type="button"
                        aria-label={`Remove ${folder.name}`}
                        onClick={() => {
                          if (active) setFilter({ kind: 'all' })
                          removeFolder(folder.id)
                        }}
                        className="hidden h-[14px] w-[14px] place-items-center rounded text-[#161712]/45 hover:text-[#161712] group-hover:grid"
                      >
                        <X size={9.5} weight="bold" />
                      </button>
                    )}
                    <span className="text-[11px] tabular-nums text-[#161712]/55">{count}</span>
                  </div>
                </div>
              )
            })}

            {addingFolder && (
              <div className="mt-1 flex items-center gap-1 rounded-[7px] border border-black/15 bg-black/[0.08] px-2 py-1">
                <input
                  type="text"
                  autoFocus
                  value={folderDraft}
                  maxLength={24}
                  placeholder="Folder name"
                  onChange={(e) => setFolderDraft(e.target.value)}
                  onBlur={() => {
                    if (folderDraft.trim()) submitFolder()
                    else setAddingFolder(false)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      submitFolder()
                    } else if (e.key === 'Escape') {
                      setFolderDraft('')
                      setAddingFolder(false)
                    }
                  }}
                  className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#161712] outline-none placeholder:text-[#161712]/40"
                />
              </div>
            )}
          </div>

          {/* Tags Section */}
          {tagCounts.length > 0 && (
            <div className="mt-2.5 flex flex-col gap-[1px]">
              {tagCounts.map(({ tag, count }) => {
                const active = filter.kind === 'tag' && filter.tag === tag
                const dropKey = `tag:${tag}`
                const isDrop = dropTarget === dropKey && drag?.active
                return (
                  <button
                    key={tag}
                    ref={(el) => {
                      dropTargetsRef.current[dropKey] = el
                    }}
                    type="button"
                    onClick={() => setFilter({ kind: 'tag', tag })}
                    className={`flex w-full items-center justify-between rounded-[7px] px-2 py-[4px] text-left text-[11px] transition-all ${
                      isDrop
                        ? 'bg-black/[0.2] ring-1 ring-black/30 font-semibold text-[#131410]'
                        : active
                          ? 'bg-black/[0.13] font-semibold text-[#131410]'
                          : 'font-medium text-[#161712]/72 hover:bg-black/[0.06]'
                    }`}
                  >
                    <span className="truncate">#{tag}</span>
                    <span className="text-[10.5px] tabular-nums text-[#161712]/52">{count}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Right Main Pane — Frosted Blue-Slate Panel (#7B91A2 -> #879FB1) */}
      <section className="flex min-w-0 flex-1 flex-col rounded-[14px] border border-white/20 bg-gradient-to-b from-[#7B91A2] via-[#8198AA] to-[#879FB1] px-3 pb-2.5 pt-2 text-[#13171B] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
        {/* Subtle centered top grip line matching bookmarks.mp4 */}
        <div className="mx-auto mb-1.5 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {/* Search Input */}
        <div className="mb-2 flex shrink-0 items-center gap-2 rounded-[8px] border border-black/[0.06] bg-black/[0.08] px-2.5 py-[5.5px] focus-within:border-black/15 focus-within:bg-black/[0.1]">
          <MagnifyingGlass size={12.5} weight="bold" className="shrink-0 text-[#13171B]/52" />
          <input
            type="text"
            value={query}
            placeholder="Search bookmarks"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('')
            }}
            className="min-w-0 flex-1 bg-transparent text-[11.5px] font-medium text-[#13171B] outline-none placeholder:text-[#13171B]/45"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="grid h-[15px] w-[15px] place-items-center rounded-full text-[#13171B]/50 hover:bg-black/10 hover:text-[#13171B]"
            >
              <X size={10} weight="bold" />
            </button>
          )}
        </div>

        {/* Scrollable Bookmarks List */}
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {filteredBookmarks.map((bookmark) => {
            const isDragging = drag?.active && drag.bookmark.id === bookmark.id
            const isCopied = copiedId === bookmark.id
            const isEditingTag = editingTagFor === bookmark.id

            return (
              <div
                key={bookmark.id}
                onPointerDown={(event) => startRowPointer(event, bookmark)}
                onClick={(event) => {
                  event.stopPropagation()
                  if (suppressedClickRef.current) return
                  openBookmark(bookmark.url)
                }}
                title={`${bookmark.url}\nClick to open · Drag to a folder or #tag on the left`}
                className={`group relative flex cursor-pointer items-center gap-2.5 rounded-[9px] border border-black/[0.04] bg-black/[0.08] px-2.5 py-[7px] transition-colors hover:bg-black/[0.13] ${
                  isDragging ? 'opacity-30' : 'opacity-100'
                }`}
              >
                <FaviconTile bookmark={bookmark} />

                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold leading-tight text-[#12161A]">
                    {bookmark.title}
                  </div>
                  <div className="mt-[2px] flex items-center gap-1.5 truncate text-[10.5px] font-medium text-[#12161A]/62">
                    <span className="truncate">{bookmark.host}</span>
                    {bookmark.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        title={`Remove #${t}`}
                        onClick={(e) => {
                          stop(e)
                          toggleTag(bookmark.id, t)
                        }}
                        className="shrink-0 rounded px-0.5 transition-colors hover:bg-black/10 hover:text-[#12161A]"
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                </div>

                {isEditingTag ? (
                  <div
                    onClick={stop}
                    className="flex shrink-0 items-center gap-1 rounded-[6px] border border-black/15 bg-black/[0.1] px-1.5 py-[2px]"
                  >
                    <span className="text-[10px] font-bold text-[#12161A]/55">#</span>
                    <input
                      type="text"
                      autoFocus
                      value={tagDraft}
                      maxLength={20}
                      placeholder="tag"
                      onChange={(e) => setTagDraft(e.target.value)}
                      onBlur={() => submitTagForRow(bookmark.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          submitTagForRow(bookmark.id)
                        } else if (e.key === 'Escape') {
                          setTagDraft('')
                          setEditingTagFor(null)
                        }
                      }}
                      className="w-[58px] bg-transparent text-[10.5px] font-medium text-[#12161A] outline-none placeholder:text-[#12161A]/40"
                    />
                  </div>
                ) : (
                  <div
                    onClick={stop}
                    className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                  >
                    <button
                      type="button"
                      aria-label="Add tag"
                      title="Add #tag"
                      onClick={() => {
                        setEditingTagFor(bookmark.id)
                        setTagDraft('')
                      }}
                      className="grid h-[20px] w-[20px] place-items-center rounded-[5px] text-[#12161A]/55 transition-colors hover:bg-black/10 hover:text-[#12161A]"
                    >
                      <Hash size={11.5} weight="bold" />
                    </button>
                    <button
                      type="button"
                      aria-label="Copy link"
                      title="Copy URL"
                      onClick={() => copyUrl(bookmark)}
                      className="grid h-[20px] w-[20px] place-items-center rounded-[5px] text-[#12161A]/55 transition-colors hover:bg-black/10 hover:text-[#12161A]"
                    >
                      {isCopied ? <Check size={11.5} weight="bold" className="text-[#166534]" /> : <LinkSimple size={11.5} weight="bold" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${bookmark.title}`}
                      title="Remove bookmark"
                      onClick={() => removeBookmark(bookmark.id)}
                      className="grid h-[20px] w-[20px] place-items-center rounded-[5px] text-[#12161A]/50 transition-colors hover:bg-black/10 hover:text-[#991B1B]"
                    >
                      <X size={11.5} weight="bold" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {filteredBookmarks.length === 0 && (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-black/15 px-4 text-center">
              <BookmarkSimple size={20} weight="duotone" className="text-[#12161A]/45" />
              <span className="text-[11.5px] font-semibold text-[#12161A]/75">
                {query.trim()
                  ? `No bookmarks matching "${query.trim()}"`
                  : filter.kind === 'folder'
                    ? 'Drag a bookmark onto this folder or paste a link'
                    : filter.kind === 'tag'
                      ? `No #${filter.tag} bookmarks yet`
                      : 'No bookmarks saved yet'}
              </span>
              {!query.trim() && filter.kind === 'all' && (
                <span className="text-[10.5px] font-medium text-[#12161A]/52">
                  Drag any browser link onto the notch, press Alt+B, or paste a URL on the left
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Floating Portal Row while Dragging Bookmark to a Folder or #tag */}
      {drag?.active &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[9999] flex items-center gap-2 rounded-[9px] border border-white/25 bg-[#1B1D21]/95 px-2.5 py-1.5 text-white shadow-[0_14px_30px_-8px_rgba(0,0,0,0.85)]"
            style={{
              left: drag.x,
              top: drag.y,
              width: drag.width,
              transform: 'scale(1.02)',
            }}
          >
            <FaviconTile bookmark={drag.bookmark} />
            <span className="min-w-0 truncate text-[11.5px] font-semibold">{drag.bookmark.title}</span>
          </div>,
          document.body,
        )}
    </div>
  )
}
