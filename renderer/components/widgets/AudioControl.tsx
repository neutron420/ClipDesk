import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Check, Speaker } from 'lucide-react'
import { Headphones, Sun, VolumeCross, VolumeHigh, VolumeLow } from 'reicon-react'
import { DockSideContext, RailButton, type DockSide } from '../notch/ViewSwitcher'
import type { HudState } from '../../hooks/useHud'

const spring = { type: 'spring' as const, stiffness: 400, damping: 30 }
const POPOVER_WIDTH = 238
const VIEWPORT_PAD = 8

/**
 * Tactile Apple-style pointer slider with fractional 60fps fill + spring smoothing
 * on jumps/hardware changes and zero native browser range artifacts.
 */
const SmoothSlider: React.FC<{
  value: number
  onChange: (level: number) => void
  fillColor: string
  ariaLabel: string
}> = ({ value, onChange, fillColor, ariaLabel }) => {
  const trackRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const [active, setActive] = useState(false)
  const [hovered, setHovered] = useState(false)
  const pct = useMotionValue(value)
  const widthPct = useTransform(pct, (v) => `${Math.min(100, Math.max(0, v))}%`)
  const lastCommitted = useRef(value)

  useEffect(() => {
    if (draggingRef.current) return
    lastCommitted.current = value
    const controls = animate(pct, value, {
      type: 'spring',
      stiffness: 460,
      damping: 36,
      mass: 0.55,
    })
    return () => controls.stop()
  }, [value, pct])

  const ratioFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return value
    return Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100))
  }

  const commit = (raw: number) => {
    const rounded = Math.round(raw)
    if (rounded !== lastCommitted.current) {
      lastCommitted.current = rounded
      onChange(rounded)
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation()
    e.preventDefault()
    draggingRef.current = true
    setActive(true)
    e.currentTarget.setPointerCapture(e.pointerId)
    const raw = ratioFromClientX(e.clientX)
    animate(pct, raw, { type: 'spring', stiffness: 620, damping: 42, mass: 0.45 })
    commit(raw)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    e.stopPropagation()
    const raw = ratioFromClientX(e.clientX)
    pct.set(raw)
    commit(raw)
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    e.stopPropagation()
    draggingRef.current = false
    setActive(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onWheel={(e) => {
        e.stopPropagation()
        const delta = e.deltaY < 0 ? 3 : -3
        const next = Math.min(100, Math.max(0, Math.round(value) + delta))
        commit(next)
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
          e.preventDefault()
          commit(Math.min(100, value + 2))
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
          e.preventDefault()
          commit(Math.max(0, value - 2))
        } else if (e.key === 'Home') {
          e.preventDefault()
          commit(0)
        } else if (e.key === 'End') {
          e.preventDefault()
          commit(100)
        }
      }}
      className="relative flex h-[20px] min-w-0 flex-1 cursor-pointer touch-none select-none items-center px-[5px] outline-none"
    >
      <div
        className={`relative w-full overflow-hidden rounded-full bg-white/[0.13] transition-[height] duration-150 ${
          active || hovered ? 'h-[7px]' : 'h-[5.5px]'
        }`}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ width: widthPct, backgroundColor: fillColor }}
        />
      </div>
      <div className="pointer-events-none absolute inset-x-[5px] top-1/2 -translate-y-1/2">
        <motion.div
          animate={{ scale: active ? 1.15 : hovered ? 1 : 0.85 }}
          transition={{ type: 'spring', stiffness: 520, damping: 32 }}
          className="h-[12px] w-[12px] -translate-x-1/2 rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.55),0_0_0_1px_rgba(0,0,0,0.18)]"
          style={{ left: widthPct, position: 'relative', backgroundColor: '#ffffff' }}
        />
      </div>
    </div>
  )
}

const isHeadphoneName = (name: string) => /headphone|headset|buds|airpod|wh-/i.test(name)

type AnchorCoords = {
  left: number
  top?: number
  bottom?: number
  maxHeight: number
}

const computeAnchor = (trigger: HTMLElement | null, side: DockSide, flipUp: boolean): AnchorCoords | null => {
  if (!trigger || typeof window === 'undefined') return null
  const r = trigger.getBoundingClientRect()
  const maxW = window.innerWidth
  const maxH = window.innerHeight

  if (side === 'left') {
    return {
      left: Math.min(r.right + 10, maxW - POPOVER_WIDTH - VIEWPORT_PAD),
      bottom: Math.max(VIEWPORT_PAD, maxH - r.bottom),
      maxHeight: Math.max(160, maxH - VIEWPORT_PAD * 2),
    }
  }
  if (side === 'right') {
    return {
      left: Math.max(VIEWPORT_PAD, r.left - POPOVER_WIDTH - 10),
      bottom: Math.max(VIEWPORT_PAD, maxH - r.bottom),
      maxHeight: Math.max(160, maxH - VIEWPORT_PAD * 2),
    }
  }

  const left = Math.min(Math.max(VIEWPORT_PAD, r.right - POPOVER_WIDTH), maxW - POPOVER_WIDTH - VIEWPORT_PAD)
  if (flipUp) {
    return {
      left,
      bottom: Math.max(VIEWPORT_PAD, maxH - r.top + 10),
      maxHeight: Math.max(160, r.top - 10 - VIEWPORT_PAD),
    }
  }
  const top = Math.max(VIEWPORT_PAD, r.bottom + 8)
  return {
    left,
    top,
    maxHeight: Math.max(160, maxH - top - VIEWPORT_PAD),
  }
}

export const AudioControl: React.FC<{
  state: HudState
  flipUp?: boolean
  compact?: boolean
  onVolume: (level: number) => void
  onToggleMute: () => void
  onSelectOutput: (id: string) => void
  onBrightness: (level: number) => void
  onOpenRefresh: () => void
}> = ({ state, flipUp = false, compact = false, onVolume, onToggleMute, onSelectOutput, onBrightness, onOpenRefresh }) => {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<AnchorCoords | null>(null)
  const side = useContext(DockSideContext)
  const rootRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const syncAnchor = useCallback(() => {
    const next = computeAnchor(rootRef.current, side, flipUp)
    if (!next) return
    setAnchor((prev) =>
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.bottom === next.bottom &&
      prev.maxHeight === next.maxHeight
        ? prev
        : next,
    )
  }, [side, flipUp])

  useLayoutEffect(() => {
    if (!open) return
    syncAnchor()
  }, [open, syncAnchor])

  useEffect(() => {
    window.dispatchEvent(new Event('notch:bounds-dirty'))
    const late = setTimeout(() => window.dispatchEvent(new Event('notch:bounds-dirty')), 180)
    if (!open) {
      return () => clearTimeout(late)
    }
    onOpenRefresh()
    const away = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncAnchor) : null
    if (ro && rootRef.current) {
      ro.observe(rootRef.current)
      const mainHost = rootRef.current.closest('main')
      if (mainHost) ro.observe(mainHost)
    }
    window.addEventListener('resize', syncAnchor)
    document.addEventListener('mousedown', away, true)
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(late)
      ro?.disconnect()
      window.removeEventListener('resize', syncAnchor)
      document.removeEventListener('mousedown', away, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, state.devices.length, state.brightness, onOpenRefresh, syncAnchor])

  const toggleOpen = () => {
    setOpen((prev) => {
      if (!prev) {
        const next = computeAnchor(rootRef.current, side, flipUp)
        if (next) setAnchor(next)
      }
      return !prev
    })
  }

  const activeIsHeadphones = Boolean(state.activeDevice && isHeadphoneName(state.activeDevice.name))
  const DockIcon = state.muted
    ? VolumeCross
    : activeIsHeadphones
      ? Headphones
      : state.volume < 50
        ? VolumeLow
        : VolumeHigh

  const popoverNode = (
    <AnimatePresence>
      {open && anchor && (
        <motion.div
          ref={popoverRef}
          data-notch-part
          initial={{ opacity: 0, scale: 0.95, y: flipUp ? 6 : -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: flipUp ? 4 : -4, transition: { duration: 0.12 } }}
          transition={spring}
          onAnimationComplete={() => window.dispatchEvent(new Event('notch:bounds-dirty'))}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            left: anchor.left,
            ...(anchor.top !== undefined ? { top: anchor.top } : {}),
            ...(anchor.bottom !== undefined ? { bottom: anchor.bottom } : {}),
            maxHeight: anchor.maxHeight,
            width: POPOVER_WIDTH,
          }}
          className="pointer-events-auto z-[9999] overflow-x-hidden overflow-y-auto rounded-[14px] bg-[#1c1c1f] p-2.5 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_18px_40px_-12px_rgba(0,0,0,0.9)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Header + quick Mute pill */}
          <div className="mb-2 flex items-center justify-between px-0.5">
            <span className="text-[11px] font-semibold text-white/85">Sound</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onToggleMute()
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[10px] font-semibold transition-colors ${
                state.muted
                  ? 'bg-[#FF453A]/20 text-[#FF453A]'
                  : 'bg-white/[0.08] text-white/70 hover:bg-white/[0.14] hover:text-white'
              }`}
            >
              {state.muted ? <VolumeCross size={10.5} weight="Outline" /> : <VolumeHigh size={10.5} weight="Outline" />}
              {state.muted ? 'Muted' : 'Mute'}
            </button>
          </div>

          {/* Volume slider */}
          <div className="flex items-center gap-2 rounded-[10px] bg-white/[0.05] px-2.5 py-2">
            <button
              type="button"
              aria-label={state.muted ? 'Unmute' : 'Mute'}
              onClick={(e) => {
                e.stopPropagation()
                onToggleMute()
              }}
              className={`shrink-0 transition-colors ${state.muted ? 'text-[#FF453A]' : 'text-white/75 hover:text-white'}`}
            >
              {state.muted ? <VolumeCross size={13.5} weight="Outline" /> : <VolumeHigh size={13.5} weight="Outline" />}
            </button>
            <SmoothSlider
              value={state.muted ? 0 : state.volume}
              onChange={onVolume}
              fillColor="#ffffff"
              ariaLabel="System volume"
            />
            <span className="w-[30px] shrink-0 text-right text-[10.5px] font-semibold tabular-nums text-white/70">
              {state.muted ? '0%' : `${state.volume}%`}
            </span>
          </div>

          {/* Brightness slider (when WMI display brightness is supported) */}
          {state.brightness !== null && (
            <div className="mt-1.5 flex items-center gap-2 rounded-[10px] bg-white/[0.05] px-2.5 py-2">
              <Sun size={13.5} weight="Outline" className="shrink-0 text-[#FBBF24]" />
              <SmoothSlider
                value={state.brightness}
                onChange={onBrightness}
                fillColor="#FBBF24"
                ariaLabel="Screen brightness"
              />
              <span className="w-[30px] shrink-0 text-right text-[10.5px] font-semibold tabular-nums text-white/70">
                {state.brightness}%
              </span>
            </div>
          )}

          {/* Output device selector */}
          {state.devices.length > 0 && (
            <div className="mt-2 border-t border-white/[0.07] pt-2">
              <div className="mb-1 px-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/35">
                Output
              </div>
              <div className="flex max-h-[112px] flex-col gap-0.5 overflow-y-auto [scrollbar-width:none]">
                {state.devices.map((dev) => {
                  const DevIcon = isHeadphoneName(dev.name) ? Headphones : Speaker
                  return (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectOutput(dev.id)
                      }}
                      className={`flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition-colors ${
                        dev.isDefault ? 'bg-white/[0.1] text-white' : 'text-white/65 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <DevIcon size={12} className="shrink-0 text-white/70" />
                      <span className="min-w-0 flex-1 truncate text-[11px] font-medium">{dev.name}</span>
                      {dev.isDefault && <Check size={12} strokeWidth={2.5} className="shrink-0 text-[#30D158]" />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div ref={rootRef} className="relative">
      {compact ? (
        <button
          type="button"
          aria-label={state.muted ? 'Sound · Muted' : `Sound · ${state.volume}%`}
          title={state.muted ? 'Sound · Muted' : `Sound · ${state.volume}%`}
          aria-pressed={open}
          onClick={(e) => {
            e.stopPropagation()
            toggleOpen()
          }}
          className={`grid h-[24px] w-[24px] shrink-0 place-items-center rounded-[7px] transition-colors ${
            open
              ? 'bg-white/[0.16] text-white'
              : state.muted
                ? 'text-[#FF453A] hover:bg-white/[0.08]'
                : 'text-white/50 hover:bg-white/[0.08] hover:text-white'
          }`}
        >
          <DockIcon size={13.5} weight="Outline" />
        </button>
      ) : (
        <RailButton
          label={state.muted ? 'Sound · Muted' : `Sound · ${state.volume}%`}
          active={open}
          onClick={toggleOpen}
        >
          <span className={state.muted && !open ? 'text-[#FF453A]' : undefined}>
            <DockIcon size={12.5} weight="Outline" />
          </span>
        </RailButton>
      )}

      {typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : null}
    </div>
  )
}
