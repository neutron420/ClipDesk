import React, { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import {
  Disc,
  FastForward,
  MusicNote,
  MusicNotes,
  Pause,
  Play,
  Rewind,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { ScrollingText } from '../notch/ScrollingText'
import { AppBrandIcon } from './AppBrandIcon'
import { playerName } from './GlanceTiles'
import type { NowPlaying } from '../../hooks/useNowPlaying'

export const MUSIC_WIDTH = CHROME_X + 372
export const MUSIC_HEIGHT = CHROME_Y + 186

const spring = { type: 'spring' as const, stiffness: 380, damping: 32 }

const formatDuration = (sec: number): string => {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const whole = Math.floor(sec)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Smoothly advances playback elapsed seconds from the latest SMTC sync timestamp. */
function usePlaybackSec(media: NowPlaying | null): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setNow(Date.now())
    if (!media?.isPlaying) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [media?.isPlaying, media?.position, media?.syncedAt, media?.title])

  if (!media) return 0
  const anchor = media.syncedAt ?? now
  const liveOffset = media.isPlaying ? Math.max(0, (now - anchor) / 1000) : 0
  const raw = (media.position ?? 0) + liveOffset
  return media.duration > 0 ? Math.min(media.duration, raw) : raw
}

/** Derives a muted warm-tinted matte card color from the artwork's dominant RGB string. */
function buildCardTint(tint: string): { bg: string; bgEdge: string } {
  const parts = tint.split(',').map((v) => Number.parseFloat(v.trim()))
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { bg: 'rgb(174, 154, 146)', bgEdge: 'rgb(154, 136, 129)' }
  }

  let [r, g, b] = parts
  // When fallback is neutral pure white, use a warm stone-taupe matte surface.
  if (Math.abs(r - g) < 6 && Math.abs(g - b) < 6 && r > 220) {
    return { bg: 'rgb(174, 156, 149)', bgEdge: 'rgb(155, 138, 132)' }
  }

  // Blend slightly with warm stone so neon or muddy covers stay calm and legible.
  r = r * 0.58 + 178 * 0.42
  g = g * 0.58 + 160 * 0.42
  b = b * 0.58 + 150 * 0.42

  // Keep luminance within [148..174] so dark charcoal ink always reads crisp.
  const luma = 0.299 * r + 0.587 * g + 0.114 * b
  if (luma > 0) {
    const target = Math.min(174, Math.max(148, luma))
    const factor = target / luma
    r = Math.min(220, Math.round(r * factor))
    g = Math.min(215, Math.round(g * factor))
    b = Math.min(210, Math.round(b * factor))
  }

  const edge = (c: number) => Math.max(0, Math.round(c * 0.89))
  return {
    bg: `rgb(${r}, ${g}, ${b})`,
    bgEdge: `rgb(${edge(r)}, ${edge(g)}, ${edge(b)})`,
  }
}

/**
 * Single centered Apple-Music-style card tinted smoothly from the active album art.
 */
export const MusicView: React.FC<{
  media: NowPlaying | null
  tint: string
}> = ({ media, tint }) => {
  const elapsedSec = usePlaybackSec(media)
  const durationSec = media?.duration ?? 0
  const progress = durationSec > 0 ? Math.min(1, Math.max(0, elapsedSec / durationSec)) : 0
  const remainingSec = durationSec > 0 ? Math.max(0, durationSec - elapsedSec) : 0

  const isBrandedPlayer = /(spotify|youtube|chrome|msedge|edge|firefox|brave|opera|vivaldi)/i.test(media?.sourceAppId ?? '')
  const surface = useMemo(() => buildCardTint(tint), [tint])

  return (
    <div className="flex h-full w-full flex-col" onClick={(event) => event.stopPropagation()}>

      {media ? (
        <div
          className="relative flex min-h-0 w-full flex-1 flex-col justify-between overflow-hidden rounded-[20px] px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] ring-1 ring-black/15"
          style={{
            background: `linear-gradient(155deg, ${surface.bg} 0%, ${surface.bgEdge} 100%)`,
          }}
        >
          {/* Subtle tactile matte grain texture */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-multiply"
            style={{
              backgroundImage:
                'radial-gradient(rgba(0,0,0,0.45) 0.65px, transparent 0.65px)',
              backgroundSize: '3px 3px',
            }}
          />

          {/* Top Row: Album Art + Track Info + Source Badge */}
          <div className="relative flex min-w-0 items-center gap-3">
            <motion.button
              type="button"
              aria-label="Open player window"
              title="Open player"
              onClick={(event) => {
                event.stopPropagation()
                void window.bridge?.invoke('media:focus', media.sourceAppId)
              }}
              whileTap={{ scale: 0.96 }}
              animate={{ scale: media.isPlaying ? 1 : 0.95 }}
              transition={spring}
              className="group relative h-[54px] w-[54px] shrink-0 overflow-hidden rounded-[10px] bg-black/15 shadow-[0_3px_10px_rgba(0,0,0,0.18)]"
            >
              {media.thumbnailUrl ? (
                <img src={media.thumbnailUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center text-[#141312]/45">
                  <Disc size={26} weight="duotone" />
                </div>
              )}
              <div className="absolute inset-0 rounded-[10px] ring-1 ring-inset ring-black/10" />
            </motion.button>

            <div className="min-w-0 flex-1">
              <ScrollingText className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em] text-[#141312]">
                {media.title}
              </ScrollingText>
              <span className="mt-0.5 block truncate text-[12px] font-medium leading-tight text-[#141312]/60">
                {media.artist || 'Unknown artist'}
              </span>
              <div className="mt-1 flex items-center gap-1.5">
                {isBrandedPlayer ? (
                  <AppBrandIcon
                    sourceAppId={media.sourceAppId}
                    sourceName={playerName(media.sourceAppId)}
                    size={15}
                    tone="light"
                  />
                ) : (
                  <MusicNote size={14} weight="fill" className="shrink-0 text-[#141312]/80" />
                )}
                <span className="truncate text-[11px] font-medium leading-none text-[#141312]/70">
                  {playerName(media.sourceAppId)}
                </span>
              </div>
            </div>
          </div>

          {/* Progress Bar + Timestamps (0:05 ... -3:01) */}
          <div className="relative mt-2">
            <div className="relative h-[4px] w-full rounded-full bg-[#141312]/[0.16]">
              <div
                className="h-full rounded-full bg-[#141312]/55 transition-[width] duration-200"
                style={{ width: `${progress * 100}%` }}
              />
              {durationSec > 0 && (
                <span
                  aria-hidden
                  className="absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#141312]/80 transition-[left] duration-200"
                  style={{ left: `${progress * 100}%` }}
                />
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-medium leading-none tabular-nums text-[#141312]/60">
              <span>{formatDuration(elapsedSec)}</span>
              <span>{durationSec > 0 ? `-${formatDuration(remainingSec)}` : '0:00'}</span>
            </div>
          </div>

          {/* Bottom Centered Transport Controls */}
          <div className="relative flex items-center justify-center gap-3">
            <motion.button
              type="button"
              aria-label="Previous track"
              whileTap={{ scale: 0.9 }}
              onClick={() => void window.bridge?.invoke('media:key', 'previous')}
              className="grid h-[34px] w-[34px] place-items-center rounded-full bg-[#141312]/[0.11] text-[#141312]/85 transition-colors hover:bg-[#141312]/[0.18]"
            >
              <Rewind size={15} weight="fill" />
            </motion.button>

            <motion.button
              type="button"
              aria-label={media.isPlaying ? 'Pause' : 'Play'}
              whileTap={{ scale: 0.9 }}
              onClick={() => void window.bridge?.invoke('media:key', 'play-pause')}
              className="grid h-[40px] w-[40px] place-items-center rounded-full bg-[#141312]/[0.48] text-white shadow-sm transition-colors hover:bg-[#141312]/[0.62]"
            >
              {media.isPlaying ? <Pause size={17} weight="fill" /> : <Play size={17} weight="fill" className="translate-x-[0.5px]" />}
            </motion.button>

            <motion.button
              type="button"
              aria-label="Next track"
              whileTap={{ scale: 0.9 }}
              onClick={() => void window.bridge?.invoke('media:key', 'next')}
              className="grid h-[34px] w-[34px] place-items-center rounded-full bg-[#141312]/[0.11] text-[#141312]/85 transition-colors hover:bg-[#141312]/[0.18]"
            >
              <FastForward size={15} weight="fill" />
            </motion.button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center rounded-[18px] bg-[#161618] px-4 text-center ring-1 ring-white/[0.08]">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.06] text-white/45">
            <MusicNotes size={17} weight="duotone" />
          </div>
          <p className="mt-2 text-[12.5px] font-medium text-white/85">Nothing playing</p>
          <p className="mt-0.5 text-[10.5px] text-white/40">Play music in Spotify or any player to control it here</p>
        </div>
      )}
    </div>
  )
}
