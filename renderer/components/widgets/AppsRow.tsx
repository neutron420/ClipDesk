import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, FolderOpen, Plus, RotateCcw, Search, X } from 'lucide-react'
import { launchApp, pickCustomApp, useAllApps, useAppInfo, useTopApps, type TopApp } from '../../hooks/useTopApps'

export type DeskApps = 'most' | 'favorites' | 'off'
export type AppsSide = 'left' | 'right' | 'bottom'

/** Where the bar sits, so names and the picker open away from the notch. */
const SideContext = createContext<AppsSide>('bottom')

/** How many apps are in view at once; the rest are a scroll away. Beside the
 *  notch the bar is a column hanging from the screen's edge, so it shows fewer. */
const VISIBLE = 4
const VISIBLE_SIDE = 2
/** One app's button, the gap between two, and the room kept round the edge
 *  for the favourites' remove badge. */
const SLOT = 34
const GAP = 14
const EDGE = 6

const spring = { type: 'spring' as const, stiffness: 420, damping: 26 }

/** Where an app's name shows, relative to its button: away from the notch. */
const labelAt = (side: AppsSide, r: { x: number; y: number; w: number; h: number }): React.CSSProperties =>
  side === 'bottom'
    ? { left: r.x + r.w / 2, top: r.y + r.h + 6, transform: 'translateX(-50%)' }
    : side === 'right'
      ? { left: r.x + r.w + 10, top: r.y + r.h / 2, transform: 'translateY(-50%)' }
      : { right: `calc(100% - ${r.x - 10}px)`, top: r.y + r.h / 2, transform: 'translateY(-50%)' }

const darkMonochromeCache = new Map<string, boolean>()

/** Detects purely neutral/black vector silhouettes (e.g. ChatGPT glyph on Windows) with transparent surround. */
const detectDarkMonochrome = (src: string, cb: (isMonoBlack: boolean) => void) => {
  const cached = darkMonochromeCache.get(src)
  if (cached !== undefined) {
    cb(cached)
    return
  }
  const img = new Image()
  img.onload = () => {
    try {
      const c = document.createElement('canvas')
      c.width = 16
      c.height = 16
      const ctx = c.getContext('2d')
      if (!ctx) return cb(false)
      ctx.drawImage(img, 0, 0, 16, 16)
      const data = ctx.getImageData(0, 0, 16, 16).data
      let sumLuma = 0
      let sumChroma = 0
      let opaque = 0
      let transparent = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 48) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          sumLuma += 0.299 * r + 0.587 * g + 0.114 * b
          sumChroma += Math.max(r, g, b) - Math.min(r, g, b)
          opaque += 1
        } else {
          transparent += 1
        }
      }
      const isMonoBlack =
        opaque > 0 &&
        transparent >= 24 &&
        sumLuma / opaque < 42 &&
        sumChroma / opaque < 14
      darkMonochromeCache.set(src, isMonoBlack)
      cb(isMonoBlack)
    } catch {
      cb(false)
    }
  }
  img.src = src
}

export const AppBarIcon: React.FC<{ app: TopApp; size?: number }> = ({ app, size = 32 }) => {
  const [monoBlack, setMonoBlack] = useState(() => (app.icon ? darkMonochromeCache.get(app.icon) ?? false : false))

  useEffect(() => {
    if (!app.icon) return
    let alive = true
    detectDarkMonochrome(app.icon, (res) => {
      if (alive) setMonoBlack(res)
    })
    return () => {
      alive = false
    }
  }, [app.icon])

  if (!app.icon) {
    return (
      <span className="grid place-items-center rounded-[7px] bg-white/[0.08] text-[11px] font-semibold text-white/75" style={{ width: size, height: size }}>
        {app.name[0]}
      </span>
    )
  }

  return (
    <img
      src={app.icon}
      alt=""
      draggable={false}
      style={{
        width: size,
        height: size,
        filter: monoBlack ? 'brightness(0) invert(1)' : undefined,
      }}
      className="shrink-0 object-contain"
    />
  )
}

/** One app on the row: lifts on hover, opens on tap. Hovering also offers quick removal. */
const AppButton: React.FC<{ app: TopApp; index: number; onRemove?: () => void; onHover: (el: HTMLElement | null, name?: string) => void }> = ({
  app,
  index,
  onRemove,
  onHover,
}) => (
  <motion.div
    layout
    initial={{ opacity: 0, y: 6, scale: 0.8 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, scale: 0.6 }}
    transition={{ ...spring, delay: index * 0.03 }}
    className="group/app relative shrink-0"
    onMouseEnter={(event) => onHover(event.currentTarget, app.name)}
    onMouseLeave={() => onHover(null)}
  >
    <motion.button
      type="button"
      aria-label={`Open ${app.name}`}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.88 }}
      onClick={(event) => {
        event.stopPropagation()
        launchApp(app.id)
      }}
      className="grid h-[34px] w-[34px] place-items-center"
    >
      <AppBarIcon app={app} />
    </motion.button>
    {onRemove && (
      <button
        type="button"
        aria-label={`Remove ${app.name}`}
        onClick={(event) => {
          event.stopPropagation()
          onRemove()
        }}
        className="absolute -right-1.5 -top-1.5 grid h-[14px] w-[14px] place-items-center rounded-full bg-[#2a2a2e] text-white/80 opacity-0 shadow-[0_0_0_1px_rgba(255,255,255,0.12)] transition-opacity hover:text-white group-hover/app:opacity-100"
      >
        <X size={8} strokeWidth={3} />
      </button>
    )}
  </motion.div>
)

/** Where the picker opens: below a bar under the notch, beside a bar beside it. */
const PICKER_AT: Record<AppsSide, string> = {
  bottom: 'top-[calc(100%+8px)] left-1/2 -translate-x-1/2',
  right: 'left-[calc(100%+10px)] top-0',
  left: 'right-[calc(100%+10px)] top-0',
}

interface PickerProps {
  mode: DeskApps
  pinnedApps: TopApp[]
  taken: string[]
  onPick: (id: string) => void
  onMove: (id: string, dir: -1 | 1) => void
  onRemove: (id: string) => void
  onBrowse: () => void
  onResetAuto?: () => void
  onClose: () => void
}

const Picker: React.FC<PickerProps> = ({
  mode,
  pinnedApps,
  taken,
  onPick,
  onMove,
  onRemove,
  onBrowse,
  onResetAuto,
  onClose,
}) => {
  const side = useContext(SideContext)
  const all = useAllApps()
  const [query, setQuery] = useState('')
  const box = useRef<HTMLDivElement>(null)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (all ?? [])
      .filter((app) => !taken.includes(app.id) && (!q || app.name.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)))
      .slice(0, 24)
  }, [all, query, taken])
  const described = useAppInfo(matches.map((app) => app.id))
  const iconOf = (id: string) => described.find((app) => app.id === id)

  useEffect(() => {
    const away = (event: MouseEvent) => !box.current?.contains(event.target as Node) && onClose()
    document.addEventListener('mousedown', away)
    const t = setTimeout(() => window.dispatchEvent(new Event('notch:bounds-dirty')), 180)
    return () => {
      document.removeEventListener('mousedown', away)
      clearTimeout(t)
    }
  }, [onClose])

  return (
    <motion.div
      ref={box}
      data-notch-part
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.97, transition: { duration: 0.12 } }}
      transition={spring}
      onClick={(event) => event.stopPropagation()}
      className={`absolute ${PICKER_AT[side]} z-30 flex max-h-[308px] w-[268px] flex-col overflow-hidden rounded-[14px] bg-[#1c1c1f] p-1.5 shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_18px_40px_-12px_rgba(0,0,0,0.9)]`}
    >
      {pinnedApps.length > 0 && (
        <div className="mb-1.5 shrink-0 border-b border-white/[0.08] px-1 pb-1.5">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-white/40">
              {mode === 'favorites' ? 'Your apps bar' : 'Most used (auto)'}
            </span>
            {mode === 'favorites' && onResetAuto && (
              <button
                type="button"
                onClick={onResetAuto}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-white/50 hover:text-white"
              >
                <RotateCcw size={9.5} />
                Auto
              </button>
            )}
          </div>
          <div className="flex max-h-[76px] flex-col gap-0.5 overflow-y-auto pr-0.5">
            {pinnedApps.map((app, idx) => (
              <div key={app.id} className="flex h-[26px] items-center gap-1.5 rounded-[7px] px-1.5 hover:bg-white/[0.06]">
                <AppBarIcon app={app} size={15} />
                <span className="min-w-0 flex-1 truncate text-[11.5px] text-white/85">{app.name}</span>
                <button
                  type="button"
                  aria-label={`Move ${app.name} left`}
                  disabled={idx === 0}
                  onClick={() => onMove(app.id, -1)}
                  className="grid size-[18px] place-items-center rounded text-white/45 hover:bg-white/[0.1] hover:text-white disabled:opacity-20"
                >
                  <ChevronLeft size={11} />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${app.name} right`}
                  disabled={idx === pinnedApps.length - 1}
                  onClick={() => onMove(app.id, 1)}
                  className="grid size-[18px] place-items-center rounded text-white/45 hover:bg-white/[0.1] hover:text-white disabled:opacity-20"
                >
                  <ChevronRight size={11} />
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${app.name}`}
                  onClick={() => onRemove(app.id)}
                  className="grid size-[18px] place-items-center rounded text-white/45 hover:bg-red-500/20 hover:text-red-300"
                >
                  <X size={10.5} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 px-2 pb-1.5 pt-0.5">
        <Search size={12} strokeWidth={2.2} className="shrink-0 text-white/40" />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose()
            if (event.key === 'Enter' && matches[0]) onPick(matches[0].id)
          }}
          placeholder="Search installed apps…"
          className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none placeholder:text-white/35"
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5">
        {all === null ? (
          <span className="px-2 py-2 text-[11px] text-white/35">Loading apps…</span>
        ) : matches.length === 0 ? (
          <span className="px-2 py-2 text-[11px] text-white/35">No app called that</span>
        ) : (
          matches.map((app) => {
            const info = iconOf(app.id)
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onPick(app.id)}
                className="flex h-[26px] shrink-0 items-center gap-2.5 rounded-[8px] px-2 text-left transition-colors hover:bg-white/[0.08]"
              >
                {info ? <AppBarIcon app={info} size={16} /> : <span className="h-[16px] w-[16px] rounded-[5px] bg-white/[0.06]" />}
                <span className="min-w-0 truncate text-[12px] text-white/85">{app.name}</span>
              </button>
            )
          })
        )}
      </div>
      <div className="mt-1 shrink-0 border-t border-white/[0.08] pt-1">
        <button
          type="button"
          onClick={onBrowse}
          className="flex h-[28px] w-full items-center gap-2 rounded-[8px] px-2 text-left text-[11.5px] font-medium text-white/75 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <FolderOpen size={13} className="shrink-0 text-white/55" />
          <span>Browse .exe or shortcut…</span>
        </button>
      </div>
    </motion.div>
  )
}

/** The row's height; the desk sizes itself around it. */
export const APPS_ROW = 36

/**
 * The apps you live in: starts cleanly with Windows' most-used list or your
 * custom pinned apps, with inline add/remove/reorder and custom .exe/.lnk pick.
 */
export const AppsRow: React.FC<{
  mode: DeskApps
  favorites: string[]
  onFavorites: (ids: string[]) => void
  onModeChange?: (mode: DeskApps, seedFavorites?: string[]) => void
  side?: AppsSide
}> = ({
  mode,
  favorites,
  onFavorites,
  onModeChange,
  side = 'bottom',
}) => {
  const top = useTopApps(mode === 'most')
  const favs = useAppInfo(mode === 'favorites' ? favorites : [])
  const [picking, setPicking] = useState(false)
  const [hover, setHover] = useState<{ name: string; x: number; y: number; w: number; h: number } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const across = side === 'bottom'
  const visible = across ? VISIBLE : VISIBLE_SIDE
  // Keep the chosen order, not the order the lookup came back in.
  const ordered = favorites.flatMap((id) => favs.filter((app) => app.id === id))
  const apps = mode === 'most' ? (top ?? []) : ordered
  const scrolls = apps.length > visible
  const viewport = visible * SLOT + (visible - 1) * GAP + EDGE * 2

  useEffect(() => {
    window.dispatchEvent(new Event('notch:bounds-dirty'))
  }, [picking, apps.length, mode])

  const seedFromCurrent = () => {
    if (mode === 'favorites') return favorites
    if (favorites.length) return favorites
    return (top ?? []).slice(0, 4).map((app) => app.id)
  }

  const updateCustom = (nextIds: string[]) => {
    if (mode === 'favorites') onFavorites(nextIds)
    else onModeChange?.('favorites', nextIds)
  }

  const pickId = (id: string) => {
    const base = seedFromCurrent()
    const next = base.includes(id) ? base : [...base, id]
    updateCustom(next)
    setPicking(false)
    requestAnimationFrame(() =>
      scroller.current?.scrollTo({ left: scroller.current.scrollWidth, top: scroller.current.scrollHeight, behavior: 'smooth' }),
    )
  }

  const removeId = (id: string) => {
    const base = seedFromCurrent()
    updateCustom(base.filter((x) => x !== id))
  }

  const moveId = (id: string, dir: -1 | 1) => {
    const base = [...seedFromCurrent()]
    const idx = base.indexOf(id)
    const nextIdx = idx + dir
    if (idx < 0 || nextIdx < 0 || nextIdx >= base.length) return
    ;[base[idx], base[nextIdx]] = [base[nextIdx], base[idx]]
    updateCustom(base)
  }

  const handleBrowse = async () => {
    const custom = await pickCustomApp()
    if (custom?.id) pickId(custom.id)
  }

  const onHover = (el: HTMLElement | null, name?: string) => {
    const box = root.current?.getBoundingClientRect()
    if (!el || !name || !box) return setHover(null)
    const r = el.getBoundingClientRect()
    setHover({ name, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height })
  }

  const shownForEdit = mode === 'favorites' ? ordered : (top ?? []).slice(0, 4)

  return (
    <SideContext.Provider value={side}>
      <div ref={root} className={`relative flex items-center justify-center gap-2 ${across ? '' : 'flex-col'}`} style={across ? { height: APPS_ROW } : { width: APPS_ROW }}>
        <div
          ref={scroller}
          onScroll={() => setHover(null)}
          onWheel={(event) => {
            if (across && scroller.current && Math.abs(event.deltaY) > Math.abs(event.deltaX)) scroller.current.scrollLeft += event.deltaY
          }}
          className={`flex shrink-0 items-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${across ? 'overflow-x-auto overflow-y-hidden' : 'flex-col overflow-y-auto overflow-x-hidden'}`}
          style={{
            gap: GAP,
            padding: EDGE,
            margin: -EDGE,
            ...(across ? { maxWidth: viewport } : { maxHeight: viewport }),
            maskImage: scrolls
              ? `linear-gradient(to ${across ? 'right' : 'bottom'}, transparent, black ${EDGE + 4}px, black calc(100% - ${EDGE + 4}px), transparent)`
              : undefined,
          }}
        >
          {mode === 'most' && top === null
            ? Array.from({ length: visible }, (_, i) => <span key={i} className="h-[32px] w-[32px] shrink-0 rounded-[9px] bg-white/[0.05]" />)
            : (
              <AnimatePresence initial={false}>
                {apps.map((app, i) => (
                  <AppButton
                    key={app.id}
                    app={app}
                    index={i}
                    onHover={onHover}
                    onRemove={() => removeId(app.id)}
                  />
                ))}
              </AnimatePresence>
            )}
        </div>

        <div className="relative shrink-0">
          <motion.button
            type="button"
            aria-label="Customize apps bar"
            title="Add or customize apps"
            whileTap={{ scale: 0.9 }}
            onClick={(event) => {
              event.stopPropagation()
              setPicking((p) => !p)
            }}
            className={`flex h-[30px] items-center gap-1 rounded-full text-[11px] font-medium transition-colors ${
              apps.length ? 'w-[30px] justify-center' : 'px-3'
            } ${picking ? 'bg-white/[0.16] text-white' : 'bg-white/[0.07] text-white/55 hover:bg-white/[0.12] hover:text-white'}`}
          >
            <Plus size={12} strokeWidth={2.4} />
            {!apps.length && across && 'Add your apps'}
          </motion.button>
          <AnimatePresence>
            {picking && (
              <Picker
                mode={mode}
                pinnedApps={shownForEdit}
                taken={seedFromCurrent()}
                onPick={pickId}
                onMove={moveId}
                onRemove={removeId}
                onBrowse={() => void handleBrowse()}
                onResetAuto={mode === 'favorites' && onModeChange ? () => { onModeChange('most'); setPicking(false) } : undefined}
                onClose={() => setPicking(false)}
              />
            )}
          </AnimatePresence>
        </div>

        {/* The hovered app's name, outside the scrolling list so it is never clipped. */}
        <AnimatePresence>
          {hover && (
            <motion.span
              key={hover.name}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              transition={{ duration: 0.12, delay: 0.15 }}
              className="pointer-events-none absolute z-20 whitespace-nowrap rounded-full bg-[#1c1c1f] px-2 py-[3px] text-[10.5px] font-medium text-white/85 shadow-[0_0_0_1px_rgba(255,255,255,0.08)]"
              style={labelAt(side, hover)}
            >
              {hover.name}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </SideContext.Provider>
  )
}
