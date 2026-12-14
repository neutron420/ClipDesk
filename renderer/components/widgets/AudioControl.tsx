import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Headphones, Speaker, Sun, Volume1, Volume2, VolumeX } from 'lucide-react'
import { DockSideContext, RailButton, type DockSide } from '../notch/ViewSwitcher'
import type { HudState } from '../../hooks/useHud'

const spring = { type: 'spring' as const, stiffness: 400, damping: 30 }
const POPOVER_WIDTH = 238
const VIEWPORT_PAD = 8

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
    ? VolumeX
    : activeIsHeadphones
      ? Headphones
      : state.volume < 50
        ? Volume1
        : Volume2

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
              {state.muted ? <VolumeX size={10} /> : <Volume2 size={10} />}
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
              {state.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={state.muted ? 0 : state.volume}
              aria-label="System volume"
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onInput={(e) => {
                e.stopPropagation()
                onVolume(Number((e.target as HTMLInputElement).value))
              }}
              onChange={(e) => {
                e.stopPropagation()
                onVolume(Number(e.target.value))
              }}
              className="h-[4px] min-w-0 flex-1 cursor-pointer accent-white"
            />
            <span className="w-[30px] shrink-0 text-right text-[10.5px] font-semibold tabular-nums text-white/70">
              {state.muted ? '0%' : `${state.volume}%`}
            </span>
          </div>

          {/* Brightness slider (when WMI display brightness is supported) */}
          {state.brightness !== null && (
            <div className="mt-1.5 flex items-center gap-2 rounded-[10px] bg-white/[0.05] px-2.5 py-2">
              <Sun size={13} className="shrink-0 text-[#FBBF24]" />
              <input
                type="range"
                min={0}
                max={100}
                value={state.brightness}
                aria-label="Screen brightness"
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onInput={(e) => {
                  e.stopPropagation()
                  onBrightness(Number((e.target as HTMLInputElement).value))
                }}
                onChange={(e) => {
                  e.stopPropagation()
                  onBrightness(Number(e.target.value))
                }}
                className="h-[4px] min-w-0 flex-1 cursor-pointer accent-[#FBBF24]"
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
          <DockIcon size={12.5} strokeWidth={2.2} />
        </button>
      ) : (
        <RailButton
          label={state.muted ? 'Sound · Muted' : `Sound · ${state.volume}%`}
          active={open}
          onClick={toggleOpen}
        >
          <span className={state.muted && !open ? 'text-[#FF453A]' : undefined}>
            <DockIcon size={12} strokeWidth={2.2} />
          </span>
        </RailButton>
      )}

      {typeof document !== 'undefined' ? createPortal(popoverNode, document.body) : null}
    </div>
  )
}
