import React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { LyricLine } from '../../hooks/useLyrics'

const glideTransition = {
  layout: { type: 'spring' as const, stiffness: 240, damping: 28, mass: 0.8 },
  opacity: { duration: 0.22 },
  y: { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const },
}

/**
 * Vertically sliding Apple-Music-style lyric lines.
 * Each line keeps its own index `key`, so lines physically glide upward smoothly
 * from upcoming -> active -> previous without flashing the container.
 */
export const SyncedLyricList: React.FC<{
  lines: LyricLine[]
  activeIndex: number
  compact?: boolean
}> = ({ lines, activeIndex, compact = false }) => {
  const activeText = activeIndex >= 0 && lines[activeIndex] ? lines[activeIndex].text : ''
  const prevText = activeIndex > 0 && lines[activeIndex - 1] ? lines[activeIndex - 1].text : ''
  const nextText = activeIndex >= 0 && lines[activeIndex + 1] ? lines[activeIndex + 1].text : ''

  let start = compact ? (activeIndex < 0 ? 0 : activeIndex) : activeIndex < 0 ? 0 : Math.max(0, activeIndex - 1)
  let end = compact ? start + 2 : activeIndex < 0 ? 3 : activeIndex + 2

  if (compact && activeIndex >= 0 && activeText.length > 34) {
    // Let a two-line active lyric show completely inside the Glance tile instead of slicing the next line.
    end = start + 1
  } else if (!compact && activeIndex > 0) {
    const combinedLen = prevText.length + activeText.length + nextText.length
    if (activeText.length > 88 || combinedLen > 145) {
      start = activeIndex
      end = activeIndex + 2
    }
  }

  const indices: number[] = []
  for (let i = start; i < Math.min(end, lines.length); i++) indices.push(i)

  const showTopSpacer = !compact && activeIndex === 0

  const maskStyle =
    compact && indices.length <= 1
      ? undefined
      : compact
        ? { maskImage: 'linear-gradient(to bottom, black 0%, black 88%, transparent 100%)' }
        : { maskImage: 'linear-gradient(to bottom, transparent 0%, black 5%, black 95%, transparent 100%)' }

  return (
    <div
      style={maskStyle}
      className={`relative overflow-hidden ${
        compact ? 'flex h-[58px] flex-col justify-center gap-1 py-0.5' : 'flex h-full min-h-0 flex-col justify-center gap-2 py-1'
      }`}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {showTopSpacer && (
          <motion.div
            key="intro-spacer"
            layout="position"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            className="h-[16px] shrink-0"
            aria-hidden
          />
        )}
        {indices.map((idx) => {
          const isCurrent = idx === activeIndex
          const isPrev = activeIndex >= 0 && idx < activeIndex
          const preVocalLead = activeIndex < 0 && idx === 0
          const raw = lines[idx].text
          const display = raw || '♪'

          const tone = isCurrent
            ? raw
              ? 'text-white font-semibold'
              : 'text-white/45 font-medium'
            : isPrev
              ? 'text-white/45 font-medium'
              : preVocalLead
                ? 'text-white/60 font-medium'
                : compact
                  ? 'text-white/35 font-medium'
                  : 'text-white/25 font-medium'

          const sizeClass = compact
            ? isCurrent
              ? indices.length <= 1
                ? 'text-[11.5px] leading-[1.36] break-words line-clamp-3'
                : 'text-[12px] leading-[1.34] break-words line-clamp-2'
              : 'text-[10.5px] leading-[1.3] break-words line-clamp-1'
            : isCurrent
              ? 'text-[14.5px] leading-[1.42] tracking-[-0.01em] break-words line-clamp-4'
              : 'text-[12.5px] leading-[1.38] break-words line-clamp-2'

          return (
            <motion.p
              key={idx}
              layout="position"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18, transition: { duration: 0.16 } }}
              transition={glideTransition}
              className={`shrink-0 transition-colors duration-300 ${tone} ${sizeClass}`}
            >
              {display}
            </motion.p>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
