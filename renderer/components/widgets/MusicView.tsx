import React from 'react'
import { motion } from 'motion/react'
import { Disc3, Maximize2, Music2 } from 'lucide-react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { MediaControls } from '../notch/MediaControls'
import { ScrollingText } from '../notch/ScrollingText'
import { Bars, playerName } from './GlanceTiles'
import { SyncedLyricList } from './SyncedLyricList'
import { useLyrics } from '../../hooks/useLyrics'
import type { NowPlaying } from '../../hooks/useNowPlaying'

export const MUSIC_WIDTH = CHROME_X + 716
export const MUSIC_HEIGHT = CHROME_Y + 208

const spring = { type: 'spring' as const, stiffness: 380, damping: 32 }
const SPOTIFY_GREEN = '#1DB954'

const formatDuration = (sec: number): string => {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00'
  const whole = Math.floor(sec)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

/**
 * Dedicated two-card Spotify / Music view:
 * Left card holds album art, source + animated sound bars, title, artist, live progress bar and controls.
 * Right card renders synced multi-line Apple-Music-style lyrics (or clean plain/empty fallback).
 */
export const MusicView: React.FC<{ media: NowPlaying | null; tint: string }> = ({ media, tint }) => {
  const { lyrics, loading, activeIndex, elapsedMs } = useLyrics(media, { alwaysTick: true })

  const isSpotify = Boolean(media?.sourceAppId?.toLowerCase().includes('spotify'))
  const sourceColor = isSpotify ? SPOTIFY_GREEN : `rgb(${tint})`
  const durationSec = media?.duration ?? 0
  const elapsedSec = durationSec > 0 ? Math.min(durationSec, elapsedMs / 1000) : elapsedMs / 1000
  const progress = durationSec > 0 ? Math.min(1, Math.max(0, elapsedSec / durationSec)) : 0

  return (
    <div
      className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] gap-2.5"
      onClick={(event) => event.stopPropagation()}
    >
      {/* Left: Now Playing + Sound Bars + Progress + Controls */}
      <div className="relative flex h-full min-w-0 items-center gap-3.5 overflow-hidden rounded-[20px] bg-[#161618] p-3.5 ring-1 ring-white/[0.07]">

        {media ? (
          <>
            <motion.button
              type="button"
              aria-label="Open player window"
              title="Open player"
              onClick={(event) => {
                event.stopPropagation()
                void window.bridge?.invoke('media:focus', media.sourceAppId)
              }}
              whileTap={{ scale: 0.96 }}
              animate={{ scale: media.isPlaying ? 1 : 0.95, opacity: media.isPlaying ? 1 : 0.75 }}
              transition={spring}
              className="group relative my-auto h-[134px] w-[134px] shrink-0 overflow-hidden rounded-[14px] bg-gradient-to-br from-white/[0.12] to-white/[0.03]"
            >
              {media.thumbnailUrl ? (
                <img src={media.thumbnailUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div className="grid h-full w-full place-items-center text-white/25">
                  <Disc3 size={34} strokeWidth={1.6} />
                </div>
              )}
              <div className="absolute inset-0 rounded-[14px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]" />
              <div className="absolute inset-0 grid place-items-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize2 size={16} strokeWidth={2} className="text-white" />
              </div>
            </motion.button>

            <div className="relative flex h-full max-h-[152px] min-w-0 flex-1 flex-col justify-between py-0.5">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-1.5">
                  <span
                    className="truncate text-[10px] font-bold uppercase leading-none tracking-[0.12em]"
                    style={{ color: sourceColor }}
                  >
                    {playerName(media.sourceAppId)}
                  </span>
                  <Bars playing={media.isPlaying} color={sourceColor} />
                </div>
                <ScrollingText className="text-[16px] font-semibold leading-tight tracking-[-0.01em] text-white">
                  {media.title}
                </ScrollingText>
                <span className="mt-0.5 block truncate text-[12px] leading-tight text-white/50">
                  {media.artist || 'Unknown artist'}
                </span>
              </div>

              {/* Live progress / sound bar */}
              <div className="flex items-center gap-2 py-0.5">
                <span className="w-[26px] shrink-0 text-[9.5px] font-medium text-white/40 tabular-nums">
                  {formatDuration(elapsedSec)}
                </span>
                <div className="relative h-[4px] min-w-0 flex-1 rounded-full bg-white/[0.14]">
                  <div
                    className="h-full rounded-full bg-white transition-[width] duration-200"
                    style={{ width: `${progress * 100}%` }}
                  />
                  {durationSec > 0 && (
                    <span
                      aria-hidden
                      className="absolute top-1/2 h-[8px] w-[8px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-sm transition-[left] duration-200"
                      style={{ left: `${progress * 100}%` }}
                    />
                  )}
                </div>
                <span className="w-[26px] shrink-0 text-right text-[9.5px] font-medium text-white/40 tabular-nums">
                  {formatDuration(durationSec)}
                </span>
              </div>

              <div className="flex justify-center">
                <MediaControls
                  isPlaying={media.isPlaying}
                  onPrevious={() => void window.bridge?.invoke('media:key', 'previous')}
                  onPlayPause={() => void window.bridge?.invoke('media:key', 'play-pause')}
                  onNext={() => void window.bridge?.invoke('media:key', 'next')}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="flex w-full flex-col items-center justify-center text-center">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.06] text-white/40">
              <Music2 size={18} strokeWidth={1.8} />
            </div>
            <p className="mt-2.5 text-[13px] font-medium text-white/75">Nothing playing</p>
            <p className="mt-0.5 text-[11px] text-white/40">Play a song on Spotify to see controls and progress</p>
          </div>
        )}
      </div>

      {/* Right: Synced Lyrics Card */}
      <div className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-[20px] bg-[#161618] px-4 py-3.5 ring-1 ring-white/[0.07]">
        <div className="mb-1 shrink-0">
          <span className="text-[11px] font-medium text-white/45">
            {lyrics?.plain && !lyrics.synced ? 'Lyrics' : 'Synced lyrics'}
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          {!media ? (
            <div className="flex h-full items-center">
              <p className="text-[12px] text-white/35">Play a track on Spotify or any media app to follow lyrics in real time.</p>
            </div>
          ) : loading && !lyrics ? (
            <div className="flex h-full items-center">
              <p className="text-[12.5px] text-white/40">Finding lyrics…</p>
            </div>
          ) : lyrics?.synced?.length ? (
            <SyncedLyricList lines={lyrics.synced} activeIndex={activeIndex} />
          ) : lyrics?.plain?.length ? (
            <div
              onWheel={(e) => e.stopPropagation()}
              className="h-full space-y-1.5 overflow-y-auto pr-1 text-[12px] leading-[1.42] text-white/75 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin]"
            >
              {lyrics.plain.map((line, i) => (
                <p key={i} className={line ? 'break-words' : 'h-2'}>
                  {line}
                </p>
              ))}
            </div>
          ) : (
            <div className="flex h-full items-center">
              <p className="text-[12px] text-white/35">
                {lyrics?.instrumental ? 'Instrumental track' : 'No lyrics found for this song'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
