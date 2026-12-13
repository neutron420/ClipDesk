import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowDown,
  Check,
  ClipboardText,
  File as FileIcon,
  Files as FilesIcon,
  Folder,
  Globe,
  NotePencil,
  Trash,
  X,
} from '@phosphor-icons/react'
import { CHROME_X } from '../notch/NotchChassis'
import {
  copyClipToClipboard,
  dragFile,
  droppedPaths,
  openExternalUrl,
  openFile,
  pasteClipboardClip,
  revealFile,
  useClips,
  useFileList,
  type ClipEntry,
  type FileItem,
} from '../../hooks/useFiles'

const spring = { type: 'spring' as const, stiffness: 480, damping: 32, mass: 0.8 }

export type FilterTab = 'all' | 'text' | 'images' | 'links'

const FILTERS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'text', label: 'Text' },
  { id: 'images', label: 'Images' },
  { id: 'links', label: 'Links' },
]

/** Unified card size matching the reference Clips gallery cleanly inside Clipdesk's notch. */
export const SHELF_WIDTH = CHROME_X + 668
export const SHELF_HEIGHT = 184
export const shelfWidth = (_count: number) => SHELF_WIDTH

const stop = (event: React.SyntheticEvent) => event.stopPropagation()

const isImagePath = (p: string) => /\.(png|jpe?g|webp|gif|bmp|ico)$/i.test(p)
const isScreenshotName = (name: string) => /^(screenshot|clip-\d+|snip|capture)/i.test(name)

const middle = (name: string, max = 18) => {
  if (name.length <= max) return name
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 && name.length - dot <= 6 ? name.slice(dot) : ''
  const stem = name.slice(0, name.length - ext.length)
  const keep = max - ext.length - 1
  return `${stem.slice(0, Math.ceil(keep * 0.6))}…${stem.slice(-Math.floor(keep * 0.4))}${ext}`
}

const fileExt = (name: string) => {
  const match = name.match(/\.([a-z0-9]{1,8})$/i)
  return match ? match[1].toUpperCase() : ''
}

const extBadgeStyle = (ext: string) => {
  if (ext === 'PDF') return 'bg-[#B93832] text-white'
  if (ext === 'PPT' || ext === 'PPTX' || ext === 'PPSX' || ext === 'KEY') return 'bg-[#C45E26] text-white'
  if (ext === 'DOC' || ext === 'DOCX') return 'bg-[#2E62A6] text-white'
  if (ext === 'XLS' || ext === 'XLSX' || ext === 'CSV') return 'bg-[#2C7A58] text-white'
  return 'bg-white/[0.16] text-white/90 ring-1 ring-white/15'
}

type Gather = { x: number; y: number; i: number }

type UnifiedCard =
  | { key: string; kind: 'image' | 'file'; item: FileItem; caption: string }
  | { key: string; kind: 'text'; clip: Extract<ClipEntry, { kind: 'text' }>; caption: string }
  | { key: string; kind: 'link'; clip: Extract<ClipEntry, { kind: 'link' }>; caption: string }

const CardFrame: React.FC<{
  caption: string
  copied: boolean
  gather?: Gather
  draggableFile?: FileItem
  onDraggedOut?: () => void
  onClick: () => void
  onDoubleClick?: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  onRemove: () => void
  title: string
  children: React.ReactNode
}> = ({
  caption,
  copied,
  gather,
  draggableFile,
  onDraggedOut,
  onClick,
  onDoubleClick,
  onContextMenu,
  onRemove,
  title,
  children,
}) => (
  <motion.div
    layout="position"
    data-chip={draggableFile?.path}
    initial={{ opacity: 0, scale: 0.92, y: 6 }}
    animate={
      gather
        ? { x: gather.x, y: gather.y, scale: 0.48, rotate: ((gather.i % 3) - 1) * 6, opacity: 0.92 }
        : { x: 0, y: 0, opacity: 1, scale: 1, rotate: 0 }
    }
    exit={{ opacity: 0, scale: 0.9, y: -4, transition: { duration: 0.14 } }}
    transition={{ ...spring, delay: gather ? gather.i * 0.02 : 0 }}
    style={{ zIndex: gather ? 10 + gather.i : undefined }}
    draggable={Boolean(draggableFile)}
    onDragStart={(event) => {
      if (!draggableFile) return
      event.preventDefault()
      const home = (event.target as HTMLElement).closest('main')
      void dragFile(draggableFile.path, home).then((out) => out && onDraggedOut?.())
    }}
    onClick={(event) => {
      stop(event)
      onClick()
    }}
    onDoubleClick={(event) => {
      stop(event)
      onDoubleClick?.()
    }}
    onContextMenu={onContextMenu}
    title={title}
    className="group relative flex w-[162px] shrink-0 cursor-pointer select-none flex-col items-center gap-1.5"
  >
    <div className="relative h-[106px] w-[162px] overflow-hidden rounded-[14px] border border-white/[0.1] bg-[#151517] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.7)] transition-transform duration-150 group-hover:-translate-y-[1px] group-hover:border-white/[0.22]">
      {children}

      {/* Copied flash indicator */}
      <AnimatePresence>
        {copied && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center"
          >
            <span className="flex items-center gap-1 rounded-full bg-black/80 px-2.5 py-[3px] text-[10px] font-semibold text-white ring-1 ring-white/15 backdrop-blur-xs">
              <Check size={10} weight="bold" />
              Copied
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hover remove button */}
      <button
        type="button"
        aria-label={`Remove ${caption}`}
        onClick={(event) => {
          stop(event)
          onRemove()
        }}
        onDoubleClick={stop}
        className="absolute right-1.5 top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-black/65 text-white/80 opacity-0 ring-1 ring-white/15 transition-opacity hover:bg-black/85 hover:text-white group-hover:opacity-100"
      >
        <X size={9.5} weight="bold" />
      </button>
    </div>

    <span className="w-full truncate text-center text-[11px] font-medium leading-tight text-white/75">
      {caption}
    </span>
  </motion.div>
)

/**
 * Upgraded Clips & Files gallery inside Clipdesk's existing notch frame:
 * horizontal preview cards (images, yellow sticky notes, dark link cards, files),
 * filter tabs (All | Text | Images | Links), click-to-copy, double-click open,
 * Ctrl+V clipboard paste, and native OS drag-out.
 */
export const FileStrip: React.FC<{ accent: string; dragging: boolean; onCount?: (count: number) => void }> = ({
  accent,
  dragging,
  onCount,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all')
  const [over, setOver] = useState(false)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [addingNote, setAddingNote] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [gathered, setGathered] = useState<Record<string, Gather> | null>(null)

  const shelf = useFileList('shelf')
  const clipsStore = useClips()
  const rowRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLDivElement>(null)
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flashCopied = (key: string) => {
    setCopiedKey(key)
    clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = setTimeout(() => setCopiedKey(null), 1100)
  }

  useEffect(() => () => clearTimeout(copiedTimerRef.current), [])

  const items = shelf.items
  const totalCount = items.length + clipsStore.clips.length
  useEffect(() => onCount?.(totalCount), [totalCount, onCount])

  const handlePaste = async () => {
    const pasted = await pasteClipboardClip()
    if (!pasted) return
    if (pasted.kind === 'files') {
      const paths = pasted.items.map((i) => i.path)
      await shelf.add(paths)
      if (filter !== 'all' && !(filter === 'images' && pasted.items.every((i) => isImagePath(i.path)))) {
        setFilter('all')
      }
    } else if (pasted.kind === 'file') {
      await shelf.add([pasted.item.path])
      if (filter !== 'all' && !(filter === 'images' && isImagePath(pasted.item.path))) {
        setFilter('all')
      }
    } else if (pasted.kind === 'link') {
      clipsStore.addLink(pasted.url, pasted.host)
      if (filter !== 'all' && filter !== 'links') setFilter('all')
    } else if (pasted.kind === 'text') {
      clipsStore.addText(pasted.text)
      if (filter !== 'all' && filter !== 'text') setFilter('all')
    }
  }

  // Listen for Ctrl+V while the Files view is mounted (outside text inputs)
  const handlePasteRef = useRef(handlePaste)
  handlePasteRef.current = handlePaste
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'v') return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      void handlePasteRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const allCards: UnifiedCard[] = useMemo(() => {
    const clipCards: UnifiedCard[] = clipsStore.clips.map((clip) =>
      clip.kind === 'text'
        ? { key: clip.id, kind: 'text', clip, caption: 'Note' }
        : { key: clip.id, kind: 'link', clip, caption: clip.host },
    )
    const fileCards: UnifiedCard[] = items.map((item) => {
      const img = isImagePath(item.path)
      const caption = img && isScreenshotName(item.name) ? 'Screenshot' : middle(item.name, 22)
      return { key: `file:${item.path}`, kind: img ? 'image' : 'file', item, caption }
    })
    return [...clipCards, ...fileCards]
  }, [clipsStore.clips, items])

  const filteredCards = useMemo(() => {
    if (filter === 'all') return allCards
    if (filter === 'text') return allCards.filter((c) => c.kind === 'text')
    if (filter === 'images') return allCards.filter((c) => c.kind === 'image')
    return allCards.filter((c) => c.kind === 'link')
  }, [allCards, filter])

  const dragAll = (event: React.DragEvent) => {
    event.preventDefault()
    const target = handleRef.current?.getBoundingClientRect()
    if (!target || !rowRef.current || items.length === 0) return
    const tx = target.left + target.width / 2
    const ty = target.top + target.height / 2
    const next: Record<string, Gather> = {}
    rowRef.current.querySelectorAll<HTMLElement>('[data-chip]').forEach((el, i) => {
      const r = el.getBoundingClientRect()
      next[el.dataset.chip!] = { x: tx - (r.left + r.width / 2), y: ty - (r.top + 54), i }
    })
    setGathered(next)
    const paths = items.map((item) => item.path)
    void dragFile(paths, (event.target as HTMLElement).closest('main')).then((out) => {
      if (out) shelf.clear()
      setGathered(null)
    })
  }

  const submitNote = () => {
    const trimmed = noteDraft.trim()
    if (trimmed) clipsStore.addText(trimmed)
    setNoteDraft('')
    setAddingNote(false)
  }

  const lit = over || dragging

  return (
    <div
      className="flex h-full w-full flex-col justify-between"
      onClick={stop}
      onDragOver={(event) => {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        if (!over) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        setOver(false)
        const paths = droppedPaths(event)
        if (paths.length) {
          void shelf.add(paths)
          return
        }
        const droppedText = (event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain')).trim()
        if (!droppedText) return
        if (/^https?:\/\/[^\s]+$/i.test(droppedText)) clipsStore.addLink(droppedText)
        else clipsStore.addText(droppedText)
      }}
    >
      {/* Top Horizontal Cards Strip */}
      <div
        ref={rowRef}
        onWheel={(event) => {
          if (rowRef.current && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            rowRef.current.scrollLeft += event.deltaY
          }
        }}
        className={`relative flex min-h-0 flex-1 items-center gap-3 overflow-x-auto overflow-y-hidden rounded-[16px] px-2 py-2 transition-colors [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          lit ? 'bg-white/[0.04] ring-1 ring-inset ring-white/25' : ''
        }`}
        style={{
          maskImage:
            filteredCards.length > 4
              ? 'linear-gradient(to right, transparent, black 12px, black calc(100% - 22px), transparent)'
              : undefined,
        }}
      >
        {/* Optional inline sticky-note composer matching the yellow Note card */}
        {addingNote && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex w-[162px] shrink-0 flex-col items-center gap-1.5"
          >
            <div className="flex h-[106px] w-[162px] flex-col rounded-[14px] border border-black/10 bg-[#EFE7AD] p-2.5 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.65)]">
              <textarea
                autoFocus
                value={noteDraft}
                maxLength={500}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    submitNote()
                  } else if (e.key === 'Escape') {
                    setNoteDraft('')
                    setAddingNote(false)
                  }
                }}
                placeholder="Type a quick note…"
                className="min-h-0 flex-1 resize-none bg-transparent text-[11px] font-medium leading-[1.38] text-[#141312] outline-none placeholder:text-[#141312]/45"
              />
              <div className="mt-1 flex items-center justify-end gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setNoteDraft('')
                    setAddingNote(false)
                  }}
                  className="rounded px-1.5 py-[2px] text-[10px] font-medium text-[#141312]/60 hover:text-[#141312]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitNote}
                  className="rounded bg-[#141312] px-2 py-[2px] text-[10px] font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </div>
            <span className="text-[11px] font-medium text-white/75">New Note</span>
          </motion.div>
        )}

        <AnimatePresence initial={false} mode="popLayout">
          {filteredCards.map((card) => {
            if (card.kind === 'text') {
              return (
                <CardFrame
                  key={card.key}
                  caption={card.caption}
                  copied={copiedKey === card.key}
                  onClick={() => {
                    void copyClipToClipboard({ kind: 'text', text: card.clip.text }).then(
                      (ok) => ok && flashCopied(card.key),
                    )
                  }}
                  onRemove={() => clipsStore.remove(card.clip.id)}
                  title={`${card.clip.text}\nClick to copy`}
                >
                  <div className="h-full w-full overflow-hidden bg-gradient-to-b from-[#F4ECAF] to-[#E8DE9B] px-3 py-2.5 text-left text-[11px] font-medium leading-[1.38] text-[#141312]">
                    <p className="line-clamp-5 whitespace-pre-wrap break-words">{card.clip.text}</p>
                  </div>
                </CardFrame>
              )
            }

            if (card.kind === 'link') {
              return (
                <CardFrame
                  key={card.key}
                  caption={card.caption}
                  copied={copiedKey === card.key}
                  onClick={() => {
                    void copyClipToClipboard({ kind: 'link', text: card.clip.url }).then(
                      (ok) => ok && flashCopied(card.key),
                    )
                  }}
                  onDoubleClick={() => void openExternalUrl(card.clip.url)}
                  onRemove={() => clipsStore.remove(card.clip.id)}
                  title={`${card.clip.url}\nClick to copy · Double-click to open`}
                >
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[#161618] px-3">
                    <Globe size={42} weight="thin" className="text-white/25" />
                    <span className="max-w-full truncate text-[9.5px] font-medium text-white/35">
                      {card.clip.url.replace(/^https?:\/\//i, '')}
                    </span>
                  </div>
                </CardFrame>
              )
            }

            const item = card.item
            const isImg = card.kind === 'image'
            const ext = !isImg && !item.isDir ? fileExt(item.name) : ''
            return (
              <CardFrame
                key={card.key}
                caption={card.caption}
                copied={copiedKey === card.key}
                gather={gathered?.[item.path]}
                draggableFile={item}
                onDraggedOut={() => shelf.remove(item.path)}
                onClick={() => {
                  void copyClipToClipboard({
                    kind: isImg ? 'image' : 'file',
                    path: item.path,
                  }).then((ok) => ok && flashCopied(card.key))
                }}
                onDoubleClick={() => openFile(item.path)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  revealFile(item.path)
                }}
                onRemove={() => shelf.remove(item.path)}
                title={`${item.name}\nClick to copy · Double-click to open · Drag out to move · Right-click to show in folder`}
              >
                {item.thumb ? (
                  <div className="relative h-full w-full">
                    <img
                      src={item.thumb}
                      alt=""
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                    {ext && (
                      <span
                        className={`pointer-events-none absolute left-2 top-2 rounded-[5px] px-1.5 py-[1.5px] text-[9.5px] font-bold tracking-wider shadow-sm ${extBadgeStyle(ext)}`}
                      >
                        {ext}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[#161618] px-2">
                    {item.icon ? (
                      <img src={item.icon} alt="" draggable={false} className="h-[38px] w-[38px]" />
                    ) : item.isDir ? (
                      <Folder size={34} weight="duotone" className="text-white/60" />
                    ) : (
                      <FileIcon size={34} weight="duotone" className="text-white/60" />
                    )}
                    {ext && (
                      <span
                        className={`rounded-[5px] px-2 py-[2px] text-[9.5px] font-bold tracking-wider ${extBadgeStyle(ext)}`}
                      >
                        {ext}
                      </span>
                    )}
                  </div>
                )}
              </CardFrame>
            )
          })}
        </AnimatePresence>

        {/* Empty drop & paste state */}
        {filteredCards.length === 0 && !addingNote && (
          <div className="pointer-events-none flex h-[126px] w-full flex-col items-center justify-center gap-1.5 rounded-[14px] border border-dashed border-white/[0.14]">
            <ArrowDown
              size={16}
              weight="bold"
              style={{ color: lit ? accent : 'rgba(255,255,255,0.4)' }}
            />
            <span className="text-[11.5px] font-medium text-white/50">
              {lit
                ? 'Drop here to save to Files'
                : filter === 'all'
                  ? 'Drop files (PDF, PPT, images), links or press Ctrl+V to paste'
                  : `No ${filter} items yet`}
            </span>
          </div>
        )}
      </div>

      {/* Bottom Filter Pill Bar + Hints & Quick Actions */}
      <div className="mt-2 flex h-[28px] shrink-0 items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter files"
          className="flex items-center rounded-full border border-white/[0.08] bg-[#161618] p-[2.5px]"
        >
          {FILTERS.map((tab) => {
            const active = filter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`relative rounded-full px-2.5 py-[2.5px] text-[10.5px] font-medium transition-colors ${
                  active ? 'text-[#111214]' : 'text-white/55 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="files-filter-pill"
                    transition={spring}
                    className="absolute inset-0 rounded-full bg-white"
                  />
                )}
                <span className="relative z-10 font-semibold">{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden truncate text-[10px] font-medium text-white/35 sm:block">
            Click to copy · Double-click to open · Drag to move · Ctrl+V to paste
          </span>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Add text note"
              title="New sticky note"
              onClick={() => setAddingNote((v) => !v)}
              className={`grid h-[24px] w-[24px] place-items-center rounded-full border transition-colors ${
                addingNote
                  ? 'border-white/25 bg-white text-black'
                  : 'border-white/[0.08] bg-[#161618] text-white/60 hover:text-white'
              }`}
            >
              <NotePencil size={12.5} weight="duotone" />
            </button>

            <button
              type="button"
              aria-label="Paste from clipboard"
              title="Paste from clipboard (Ctrl+V)"
              onClick={() => void handlePaste()}
              className="grid h-[24px] w-[24px] place-items-center rounded-full border border-white/[0.08] bg-[#161618] text-white/60 transition-colors hover:text-white"
            >
              <ClipboardText size={12.5} weight="duotone" />
            </button>

            {items.length > 1 && (
              <div
                ref={handleRef}
                draggable
                onDragStart={dragAll}
                title={`Drag all ${items.length} files`}
                aria-label={`Drag all ${items.length} files`}
                className="relative grid h-[24px] w-[24px] cursor-grab place-items-center rounded-full text-black shadow-xs transition-transform hover:scale-105 active:cursor-grabbing"
                style={{ background: accent }}
              >
                <FilesIcon size={12} weight="bold" />
                <span className="absolute -right-1 -top-1 grid h-[13px] min-w-[13px] place-items-center rounded-full bg-white px-[2px] text-[8px] font-bold tabular-nums text-black">
                  {items.length}
                </span>
              </div>
            )}

            {totalCount > 0 && (
              <button
                type="button"
                aria-label="Clear all files and clips"
                title="Clear all"
                onClick={() => {
                  shelf.clear()
                  clipsStore.clear()
                }}
                className="grid h-[24px] w-[24px] place-items-center rounded-full border border-white/[0.08] bg-[#161618] text-white/45 transition-colors hover:text-white"
              >
                <Trash size={12} weight="duotone" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
