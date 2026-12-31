import React, { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { Lock, LockOpen, Power } from 'lucide-react'
import { DockSideContext, RailButton, railLabel, type DockSide } from './ViewSwitcher'

/** The top bar: the notch itself when closed. Open, the controls live on the
 *  rail beside the notch, so the bar shrinks to a sliver of top margin. */
export const BAR_CLOSED = 30
export const BAR_OPEN = 38
/** Closed and minimized/tucked on fullscreen or maximized apps: a slim hairline at the top edge. */
const BAR_TUCKED = 5
const WIDTH_TUCKED = 132
export const PAD = 10
const PAD_TOP = 9
export const CHROME_X = PAD * 2
export const CHROME_Y = BAR_OPEN + PAD_TOP + PAD

/** How far past its edge the pointer may drift before the notch lets go. */
const LEAVE_MARGIN = 48
/** Past the margin but not moving (a quick flick away, then stillness): how
 *  long before the notch lets go anyway. */
const AWAY_STILL_MS = 260

/** The notch's spring: silky smooth, crisp, barely overshoots. */
const spring = { type: 'spring' as const, stiffness: 500, damping: 38, mass: 0.76 }

/**
 * Motion animates numbers, not custom properties, so the notch radius cannot
 * be a class the way the cards' is. Reading the token at runtime keeps
 * globals.css the single place these values are defined.
 */
const radiusToken = (name: string, fallback: number) => {
  if (typeof window === 'undefined') return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name)
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

import type { NotchStyle } from '../widgets/SettingsPanel'
import { Backdrop } from './Backdrop'

interface NotchChassisProps {
  /** The collapsed bar's content. */
  children?: React.ReactNode | ((isOpen: boolean) => React.ReactNode)
  /** Integrated top header bar rendered inside the notch shell when open. */
  header?: (controls: { isPinned: boolean; togglePin: () => void; close: () => void }) => React.ReactNode
  /** Rendered only while expanded, below the top bar. */
  expandedContent?: React.ReactNode
  /** Key identifying the active expanded view so content cross-fades cleanly between panels. */
  viewKey?: string
  /** Must stay under STRIP_HEIGHT in main.ts, or the window clips it. */
  expandedWidth?: number
  expandedHeight?: number
  /** Rendered behind everything, inside the shell's rounded clip. */
  ambient?: (isOpen: boolean) => React.ReactNode
  /** Optional legacy rail slot (kept optional so AppsRow/modals work seamlessly). */
  rail?: React.ReactNode
  /** Where any rail sits. */
  dockSide?: DockSide
  /** A bar floating under the notch while open (the apps). */
  below?: React.ReactNode
  /** Where that bar sits: under the notch, or hanging beside it. */
  belowSide?: 'left' | 'right' | 'bottom'
  /** Holds the notch open regardless of hover — for a running timer, say. */
  keepOpen?: boolean
  /** Told whenever the notch opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Bumped to fold the notch away now, even under the pointer. */
  closeKey?: number
  /** A browser is in front: closed, the notch shrinks to a sliver out of its tabs' way. */
  tucked?: boolean
  /** Closed-notch pill HUD is active (volume / brightness change): temporarily expands the closed pill. */
  hudActive?: boolean
  /** Closed-notch pill widens slightly while a coding agent is active or completed. */
  agentActive?: boolean
  /** Briefly pop out of tucked browser sliver on important agent completion/work. */
  forceClosedPill?: boolean
  /** Closed-notch pill widens slightly to fit the Bell + unread badge. */
  bellActive?: boolean
  /** Closed-notch expands briefly to confirm a saved bookmark. */
  bookmarkToastActive?: boolean
  /** Closed-notch widens slightly while a browser link is dragged over it. */
  linkDropActive?: boolean
  /** Increment to open the notch programmatically (e.g. clicking closed-notch Bell). */
  openKey?: number
  /** How big the dock's buttons and icons are, 1 = default. Its labels keep their size. */
  dockScale?: number
  className?: string
  /** Material / theme appearance of the notch shell. */
  notchStyle?: NotchStyle
  /** Optional minimal pill rendered beside the closed notch (e.g., running Focus timer). */
  sideWidget?: React.ReactNode
  /** Which side of the closed notch hosts `sideWidget`. Defaults to right. */
  sideWidgetAlign?: 'left' | 'right'
}

/** The little inverted corners where the notch meets the screen's edge, and
 *  the dock and apps tray: the surface's own colour, solid. */
const CORNER_FILLS: Record<NotchStyle, string> = {
  black: '#0b0b0d',
  glass: 'rgb(20, 20, 24)',
}

/** How far the curves at the notch's top corners reach out along the screen's edge. */
const EAR = 8

/**
 * One of the two small curves where the notch meets the top of the screen,
 * flaring outward so the notch reads as part of the edge, like a MacBook's.
 * It shows the notch's own surface: the Default colour, or the same Glass
 * backdrop, lined up with it.
 */
const Ear: React.FC<{ side: 'left' | 'right'; notchStyle: NotchStyle }> = ({ side, notchStyle }) => {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute top-0 isolate"
      style={{
        width: EAR,
        height: EAR,
        [side]: -EAR,
        background: notchStyle === 'black' ? CORNER_FILLS.black : CORNER_FILLS[notchStyle],
        // Everything but a quarter circle at the corner away from the notch:
        // a concave curve from the screen's edge down into the notch's side.
        maskImage: `radial-gradient(circle at ${side === 'left' ? '0' : '100%'} 100%, transparent ${EAR}px, black ${EAR + 0.5}px)`,
      }}
    >
      {notchStyle !== 'black' && <Backdrop kind={notchStyle} host={ref} />}
    </div>
  )
}

/** Closes Clipdesk until it is opened again from the Start menu. */
const QuitButton: React.FC = () => (
  <RailButton label="Close Clipdesk" onClick={() => window.bridge?.send('app:quit')}>
    <Power size={11} strokeWidth={2.2} />
  </RailButton>
)

/**
 * Holds each view's own target box while cross-fading so outgoing large panels
 * fade smoothly instead of snapping or squeezing as the notch resizes.
 */
const PanelStage: React.FC<{
  width: number
  height: number
  top: number
  padTop: number
  onTypingChange: (typing: boolean) => void
  children: React.ReactNode
}> = ({ width, height, top, padTop, onTypingChange, children }) => {
  const isPresent = useIsPresent()
  const reduced = useReducedMotion()
  const frozenSize = useRef({ width, height })
  if (isPresent) {
    frozenSize.current = { width, height }
  }
  const box = frozenSize.current

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
      animate={
        reduced
          ? { opacity: 1, transition: { duration: 0.12 } }
          : {
              opacity: 1,
              y: 0,
              transition: {
                opacity: { duration: 0.14, ease: [0.22, 1, 0.36, 1], delay: 0.05 },
                y: { duration: 0.16, ease: [0.22, 1, 0.36, 1], delay: 0.05 },
              },
            }
      }
      exit={
        reduced
          ? { opacity: 0, transition: { duration: 0.06 } }
          : {
              opacity: 0,
              transition: { duration: 0.065, ease: [0.4, 0, 1, 1] },
            }
      }
      className={`absolute ${isPresent ? '' : 'pointer-events-none'}`}
      onFocusCapture={(e) => { if (e.target.hasAttribute('data-agent-input')) onTypingChange(true) }}
      onBlurCapture={() => onTypingChange(false)}
      style={{
        top,
        left: '50%',
        marginLeft: -box.width / 2,
        width: box.width,
        height: box.height,
        padding: `${padTop}px ${PAD}px ${PAD}px`,
        willChange: 'opacity, transform',
      }}
    >
      {children}
    </motion.div>
  )
}

/**
 * The notch itself, drawn inside the full-width invisible strip window.
 *
 * Geometry lives here rather than in the BrowserWindow, so sizes and motion
 * hot-reload. The only hard limit is STRIP_HEIGHT in main.ts: the expanded
 * height must stay under it or the window clips the element.
 */
export const NotchChassis: React.FC<NotchChassisProps> = ({
  children,
  header,
  expandedContent,
  viewKey,
  expandedWidth = 340,
  expandedHeight = 132,
  ambient,
  rail,
  dockSide = 'bottom',
  below,
  belowSide = 'bottom',
  keepOpen = false,
  onOpenChange,
  closeKey = 0,
  tucked = false,
  hudActive = false,
  agentActive = false,
  forceClosedPill = false,
  bellActive = false,
  bookmarkToastActive = false,
  linkDropActive = false,
  openKey = 0,
  dockScale = 1,
  className = '',
  notchStyle = 'black',
  sideWidget,
  sideWidgetAlign = 'right',
}) => {
  const [isHovered, setIsHovered] = useState(false)


  const [isPinned, setIsPinned] = useState(false)

  const [typing, setTyping] = useState(false)
  useEffect(() => {
    if (typing && !document.activeElement?.hasAttribute('data-agent-input')) setTyping(false)
  })
  const isOpen = isHovered || isPinned || keepOpen || typing
  const sliver = tucked && !isOpen && !hudActive && !forceClosedPill && !bookmarkToastActive && !linkDropActive
  // Locked open, the dock and apps bar step away until the pointer is back on
  // the notch, so a pinned notch is just its content. Hovering brings them
  // back, and with them the lock to unpin.
  const showChrome = isOpen && (!isPinned || isHovered)
  useEffect(() => {
    onOpenChange?.(isOpen)
    window.bridge?.send('notch:open', isOpen)
  }, [isOpen])

  // Main process sends `notch:enter` when the cursor enters the closed notch
  // rect, guaranteeing hover-to-open even on the 5px minimized slim line.
  useEffect(() => {
    return window.bridge?.on('notch:enter', () => setIsHovered(true))
  }, [])

  // Resolved after mount so server-rendered markup and the client agree.
  const [radius, setRadius] = useState({ closed: 11, open: 26 })
  useEffect(() => {
    setRadius({
      closed: radiusToken('--radius-notch-closed', 11),
      open: radiusToken('--radius-notch-open', 26),
    })
  }, [])


  const setHover = (over: boolean) => setIsHovered(over)

  /** Everything that belongs to the notch: itself, the dock, the apps tray, and
   *  any popover marked `data-notch-part` (the favourites picker). */
  const parts = () =>
    [
      shellRef.current,
      railBottomRef.current,
      railLeftRef.current,
      railRightRef.current,
      belowBottomRef.current,
      belowLeftRef.current,
      belowRightRef.current,
      ...Array.from(document.querySelectorAll<HTMLElement>('[data-notch-part]')),
    ].filter((el): el is HTMLElement => Boolean(el))
  const distance = (x: number, y: number) =>
    Math.min(
      ...parts()
        .map((el) => {
          const r = el.getBoundingClientRect()
          return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
        }),
    )
  // Asked to fold away: let go of the hover. The pointer has to leave and
  // come back to open it again, so it does not spring straight back open.
  useEffect(() => {
    if (!closeKey) return
    setHover(false)
    setIsPinned(false)
  }, [closeKey])

  useEffect(() => {
    if (!openKey) return
    setHover(true)
  }, [openKey])

  // Leaving is judged from the real pointer, not from the DOM's mouseleave.
  // The window turns click-through the moment the pointer is off the notch,
  // and a quick exit could beat the mouseleave: it never came, and the notch
  // stayed open. So while hovered, the pointer's position from the main
  // process (sent whenever it moves) decides, by intent rather than the edge:
  // - within LEAVE_MARGIN of the notch, the dock or the tray: stay;
  // - past it and still heading away: close;
  // - past it and then still (a flick away): close after AWAY_STILL_MS;
  // - heading back: stay. The notch also changes size under a still pointer
  //   (a smaller view), which is why the edge alone never closes it.
  useEffect(() => {
    if (!isHovered) return
    let last = 0
    let away: ReturnType<typeof setTimeout> | undefined
    const close = () => setHover(false)
    const unsubscribe = window.bridge?.on<{ x: number; y: number }>('notch:cursor', ({ x, y }) => {
      const d = distance(x, y)
      if (d <= LEAVE_MARGIN) {
        clearTimeout(away)
        away = undefined
      } else if (away && d > last) {
        // Out past the margin before, and further now: going.
        close()
      } else if (!away) {
        away = setTimeout(close, AWAY_STILL_MS)
      } else if (d < last) {
        // Coming back: give it a fresh beat.
        clearTimeout(away)
        away = setTimeout(close, AWAY_STILL_MS)
      }
      last = d
    })
    return () => {
      unsubscribe?.()
      clearTimeout(away)
    }
  }, [isHovered])

  const onEnter = () => setHover(true)

  // The window is a full-width strip, so the main process cannot simply stop
  // ignoring mouse events — that would hand the whole strip clicks meant for
  // whatever is underneath. It gets the notch's rectangle instead and tests
  // the cursor against it.
  const shellRef = useRef<HTMLDivElement>(null)
  const railBottomRef = useRef<HTMLDivElement>(null)
  const railLeftRef = useRef<HTMLDivElement>(null)
  const railRightRef = useRef<HTMLDivElement>(null)
  const belowBottomRef = useRef<HTMLDivElement>(null)
  const belowLeftRef = useRef<HTMLDivElement>(null)
  const belowRightRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let lastSent = 0

    const report = () => {
      const element = shellRef.current
      if (!element) return
      lastSent = performance.now()
      const rects = parts()
        .map((el) => el.getBoundingClientRect())
        .map((rect) => ({ x: rect.left, y: rect.top, width: rect.width, height: rect.height }))
      window.bridge?.send('notch:bounds', rects)
    }

    const scheduleReport = () => {
      const elapsed = performance.now() - lastSent
      if (elapsed >= 48) {
        if (timer) {
          clearTimeout(timer)
          timer = undefined
        }
        requestAnimationFrame(report)
        return
      }
      if (!timer) {
        timer = setTimeout(() => {
          timer = undefined
          report()
        }, 48 - elapsed)
      }
    }

    report()

    const observer = new ResizeObserver(scheduleReport)
    const bodyMut = new MutationObserver(scheduleReport)
    if (shellRef.current) observer.observe(shellRef.current)
    bodyMut.observe(document.body, { childList: true, subtree: false })
    const late = setTimeout(report, 360)
    const rootEl = shellRef.current
    rootEl?.addEventListener('click', scheduleReport)
    window.addEventListener('notch:bounds-dirty', scheduleReport)
    const tick = isOpen ? setInterval(report, 300) : undefined

    return () => {
      observer.disconnect()
      bodyMut.disconnect()
      rootEl?.removeEventListener('click', scheduleReport)
      window.removeEventListener('notch:bounds-dirty', scheduleReport)
      clearTimeout(late)
      if (timer) clearTimeout(timer)
      clearInterval(tick)
    }
  }, [isOpen, expandedWidth, expandedHeight, dockSide, belowSide, sliver, hudActive, agentActive, bellActive, bookmarkToastActive, linkDropActive])

  useEffect(() => {
    window.bridge?.send('notch:pinned', isPinned || typing)
  }, [isPinned, typing])

  /** The apps tray, in the notch's own surface so the two read as one object:
   *  a short row under the notch, or a column hanging beside it. */
  const tray = (side: 'left' | 'right' | 'bottom') => {
    const ref = side === 'left' ? belowLeftRef : side === 'right' ? belowRightRef : belowBottomRef;
    return (
      <motion.div
        key={`tray-${side}`}
        ref={ref}
        initial={{ opacity: 0, scale: 0.94, ...(side === 'bottom' ? { y: -10 } : { x: side === 'right' ? -10 : 10 }) }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
        transition={{ ...spring, delay: 0.06 }}
        className={`pointer-events-auto relative isolate border ${side === 'bottom' ? 'rounded-[12px] px-3 py-1' : 'rounded-b-[12px] border-t-0 px-1 pb-1.5 pt-2'} ${
          notchStyle === 'black' ? 'bg-[#0b0b0d] border-white/[0.07]' : 'border-white/[0.1]'
        }`}
        style={notchStyle === 'black' ? undefined : { background: CORNER_FILLS[notchStyle] }}
      >
        {notchStyle !== 'black' && <Backdrop kind={notchStyle} host={ref} />}
        {below}
      </motion.div>
    )
  }

  return (
    <div className="relative">
      <motion.div
        ref={shellRef}
        onMouseEnter={onEnter}
      // A drag opens it like a hover, without locking it. Leaving is left to the
      // pointer watch below, which follows a drag too: dragleave fires on every
      // child the drag crosses, so closing on it made the notch flicker.
      onDragEnter={(event) => {
        const types = Array.from(event.dataTransfer?.types ?? [])
        const isUrlDrag =
          !types.includes('Files') &&
          (types.includes('text/uri-list') || types.includes('URL') || types.includes('text/x-moz-url'))
        if (isUrlDrag && !isOpen) return
        onEnter()
      }}
      initial={false}
      animate={{
        width: isOpen
          ? expandedWidth
          : bookmarkToastActive
            ? 258
            : linkDropActive
              ? 248
              : hudActive
                ? 304
                : sliver
                  ? WIDTH_TUCKED
                  : agentActive
                    ? 240
                    : bellActive
                      ? 284
                      : 240,
        height: isOpen
          ? expandedHeight
          : bookmarkToastActive
            ? 56
            : linkDropActive
              ? 46
              : hudActive
                ? 38
                : sliver
                  ? BAR_TUCKED
                  : BAR_CLOSED,
      }}
      transition={spring}
      // The dock reads these: its buttons and icons grow, its label text does not.
      style={{ willChange: 'width, height', '--dock-btn': `${24 * dockScale}px`, '--dock-icon': dockScale } as React.CSSProperties}
      className={`relative select-none cursor-default ${className}`}
    >


      {!sliver && <Ear side="left" notchStyle={notchStyle} />}
      {!sliver && <Ear side="right" notchStyle={notchStyle} />}

      <motion.main
        ref={mainRef}
        initial={false}
        animate={{
          borderBottomLeftRadius: isOpen ? radius.open : bookmarkToastActive || linkDropActive || hudActive ? 16 : sliver ? 6 : radius.closed,
          borderBottomRightRadius: isOpen ? radius.open : bookmarkToastActive || linkDropActive || hudActive ? 16 : sliver ? 6 : radius.closed,
        }}
        transition={spring}
        className={`relative isolate w-full h-full text-white overflow-hidden flex flex-col
                   transition-colors duration-300 ${notchStyle === 'black' ? 'bg-[#0b0b0d]' : ''}`}
        style={{
          borderTopLeftRadius: 0,
          borderTopRightRadius: 0,
          willChange: 'border-radius',
          ...(notchStyle === 'black' ? {} : { background: CORNER_FILLS[notchStyle] }),
        }}
      >
        {/* Glass: what the surface shows through, open or closed. */}
        {notchStyle !== 'black' && <Backdrop kind={notchStyle} host={mainRef} />}

        {ambient?.(isOpen)}

        {/* The top bar: collapsed status when closed, or integrated Clipdesk header when open. */}
        <motion.div
          initial={false}
          animate={{
            height: isOpen
              ? (header ? BAR_OPEN : 6)
              : bookmarkToastActive
                ? 52
                : linkDropActive
                  ? 44
                  : hudActive
                    ? 36
                    : sliver
                      ? BAR_TUCKED
                      : BAR_CLOSED,
          }}
          transition={spring}
          className={`relative z-30 shrink-0 flex items-center ${
            isOpen ? 'justify-between px-2.5 pt-1' : sliver ? 'justify-center px-0' : bookmarkToastActive ? 'justify-between px-4' : 'justify-between px-5'
          }`}
        >
          {isOpen && header ? (
            header({
              isPinned,
              togglePin: () => setIsPinned((p) => !p),
              close: () => {
                setTyping(false)
                setIsHovered(false)
                setIsPinned(false)
              },
            })
          ) : sliver ? (
            <span className="h-[2px] w-9 rounded-full bg-white/30" />
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {typeof children === 'function' ? children(isOpen) : children}
            </div>
          )}
        </motion.div>

        <AnimatePresence initial={false}>
          {isOpen && expandedContent && (
            <PanelStage
              key={viewKey ?? 'expanded'}
              width={expandedWidth}
              height={expandedHeight - (header ? BAR_OPEN : 6)}
              top={header ? BAR_OPEN : 6}
              padTop={header ? PAD_TOP : 2}
              onTypingChange={setTyping}
            >
              {expandedContent}
            </PanelStage>
          )}
        </AnimatePresence>
      </motion.main>

      {/* Around the notch while it is open: the dock of tabs and the apps tray.
          Under the notch they stack in one column (tray first, against the
          notch); beside it they hang from the screen's edge, the dock nearest
          the notch and the tray just outside it. The notch grows about its
          centre, so nothing under it slides sideways between views. */}
      <DockSideContext.Provider value={dockSide}>
        <div className="pointer-events-none absolute inset-x-0 top-full flex flex-col items-center gap-1.5 pt-1">
          <AnimatePresence>{showChrome && below && belowSide === 'bottom' && tray('bottom')}</AnimatePresence>
          <AnimatePresence>
            {showChrome && rail && dockSide === 'bottom' && (
              <motion.div
                  key="rail-bottom"
                  ref={railBottomRef}
                  initial={{ opacity: 0, scale: 0.92, y: -10 }}
                  animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.12 } }}
                  transition={{ ...spring, delay: 0.04 }}
                  style={{
                    transformOrigin: 'top center',
                    ...(notchStyle === 'black' ? {} : { background: CORNER_FILLS[notchStyle] }),
                  }}
                  className={`pointer-events-auto relative isolate flex items-center gap-[3px] border h-[calc(var(--dock-btn,24px)_+_8px)] rounded-full px-1 ${
                    notchStyle === 'black' ? 'bg-[#0b0b0d] border-white/[0.08]' : 'border-white/[0.1]'
                  }`}
                >
                  {notchStyle !== 'black' && <Backdrop kind={notchStyle} host={railBottomRef} />}
                  <DockSideContext.Provider value="bottom">
                    {rail}
                  </DockSideContext.Provider>
                  <div className="mx-0.5 h-3.5 w-px bg-white/[0.1]" />
                  {/* The lock: pinning is something you can see and do. */}
                  <motion.button
                    type="button"
                    aria-label={isPinned ? 'Unpin' : 'Pin open'}
                    aria-pressed={isPinned}
                    whileTap={{ scale: 0.88 }}
                    transition={spring}
                    onClick={(event) => {
                      event.stopPropagation()
                      setIsPinned((pinned) => !pinned)
                    }}
                    className={`group/rail relative grid h-[var(--dock-btn,24px)] w-[var(--dock-btn,24px)] shrink-0 place-items-center rounded-full outline-none transition-colors duration-200 ${
                      isPinned ? 'bg-white text-black' : 'text-white/45 hover:bg-white/[0.1] hover:text-white'
                    }`}
                  >
                    <span className="[transform:scale(var(--dock-icon,1))]">{isPinned ? <Lock size={11} strokeWidth={2.2} /> : <LockOpen size={11} strokeWidth={2} />}</span>
                    <span className={railLabel('bottom')}>{isPinned ? 'Unlock' : 'Keep open'}</span>
                  </motion.button>
                  <QuitButton />
                </motion.div>
            )}
          </AnimatePresence>
        </div>
        {(['left', 'right'] as const).map((side) => (
          <div
            key={side}
            className={`pointer-events-none absolute top-0 flex items-start gap-1.5 ${side === 'right' ? 'left-full pl-1.5' : 'right-full flex-row-reverse pr-1.5'}`}
          >
            <AnimatePresence>
              {showChrome && rail && dockSide === side && (
                <motion.div
                key={`rail-${side}`}
                ref={side === 'left' ? railLeftRef : railRightRef}
                initial={{ opacity: 0, scale: 0.92, x: side === 'right' ? -10 : 10 }}
                animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.12 } }}
                transition={{ ...spring, delay: 0.04 }}
                style={{
                  transformOrigin: side === 'right' ? 'top left' : 'top right',
                  ...(notchStyle === 'black' ? {} : { background: CORNER_FILLS[notchStyle] }),
                }}
                className={`pointer-events-auto relative isolate flex flex-col items-center gap-[3px] border w-[calc(var(--dock-btn,24px)_+_8px)] rounded-b-[16px] border-t-0 px-1 pb-1 pt-1.5 ${
                  notchStyle === 'black' ? 'bg-[#0b0b0d] border-white/[0.08]' : 'border-white/[0.1]'
                }`}
              >
                {notchStyle !== 'black' && <Backdrop kind={notchStyle} host={side === 'left' ? railLeftRef : railRightRef} />}
                <DockSideContext.Provider value={side}>
                  {rail}
                </DockSideContext.Provider>
                <div className="my-0.5 h-px w-3.5 bg-white/[0.1]" />
                {/* The lock: pinning is something you can see and do. */}
                <motion.button
                  type="button"
                  aria-label={isPinned ? 'Unpin' : 'Pin open'}
                  aria-pressed={isPinned}
                  whileTap={{ scale: 0.88 }}
                  transition={spring}
                  onClick={(event) => {
                    event.stopPropagation()
                    setIsPinned((pinned) => !pinned)
                  }}
                  className={`group/rail relative grid h-[var(--dock-btn,24px)] w-[var(--dock-btn,24px)] shrink-0 place-items-center rounded-full outline-none transition-colors duration-200 ${
                    isPinned ? 'bg-white text-black' : 'text-white/45 hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  <span className="[transform:scale(var(--dock-icon,1))]">{isPinned ? <Lock size={11} strokeWidth={2.2} /> : <LockOpen size={11} strokeWidth={2} />}</span>
                  <span className={railLabel(side)}>{isPinned ? 'Unlock' : 'Keep open'}</span>
                </motion.button>
                <QuitButton />
              </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>{showChrome && below && belowSide === side && tray(side)}</AnimatePresence>
          </div>
        ))}
      </DockSideContext.Provider>
      </motion.div>

      <AnimatePresence>
        {!isOpen && !sliver && sideWidget && (
          <motion.div
            key="side-widget"
            initial={{ opacity: 0, scale: 0.9, x: sideWidgetAlign === 'right' ? -8 : 8 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.9, x: sideWidgetAlign === 'right' ? -8 : 8, transition: { duration: 0.14 } }}
            transition={spring}
            className={`pointer-events-none absolute top-[2px] z-20 ${
              sideWidgetAlign === 'right' ? 'left-full ml-[10px]' : 'right-full mr-[10px]'
            }`}
          >
            {sideWidget}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
