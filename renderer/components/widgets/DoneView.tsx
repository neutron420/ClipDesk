import React from 'react'
import { motion } from 'motion/react'
import { Check } from 'lucide-react'
import { lengthSeconds } from '../../lib/focus'
import type { Timer } from '../../hooks/useTimer'

export const DONE_WIDTH = 276
export const DONE_HEIGHT = 104

const spring = { type: 'spring' as const, stiffness: 420, damping: 22 }
const CHEERS = ['Done!', 'Nailed it!', 'All done!', 'Nice work!']

/** Focus completion view shown when a timer finishes. */
export const DoneView: React.FC<{
  timer: Timer
  minutes: number
  accent: string
  onDone: () => void
}> = ({ timer, minutes, accent, onDone }) => {
  const secs = Math.round(timer.durationMs / 1000)
  const went = secs < 60 ? `${secs} sec` : `${Math.round(secs / 60)} min`
  const [cheer] = React.useState(() => CHEERS[Math.floor(Math.random() * CHEERS.length)])

  return (
    <div className="flex h-full flex-col items-center justify-center" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center gap-3">
        <motion.div
          className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full bg-[#30D158]/20 text-[#30D158] ring-1 ring-[#30D158]/40"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={spring}
        >
          <Check size={22} strokeWidth={2.8} />
        </motion.div>
        <div>
          <span className="block text-[14px] font-bold leading-tight text-white">{cheer}</span>
          <span className="block text-[11px] font-medium text-white/55">Focus session complete</span>
        </div>
      </div>

      <motion.div
        className="mt-3 flex items-center gap-3"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.2 }}
      >
        <span className="text-[11px] font-medium text-white/50">
          <span className="font-semibold tabular-nums" style={{ color: accent }}>
            {went}
          </span>{' '}
          of focus
        </span>
        <div className="flex gap-1.5">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => {
              timer.reset()
              timer.start(lengthSeconds(minutes))
              onDone()
            }}
            className="h-[26px] shrink-0 whitespace-nowrap rounded-full px-4 text-[11px] font-semibold text-black"
            style={{ background: accent }}
          >
            Again
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => {
              timer.reset()
              onDone()
            }}
            className="h-[26px] shrink-0 whitespace-nowrap rounded-full bg-white/[0.08] px-4 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            Done
          </motion.button>
        </div>
      </motion.div>
    </div>
  )
}
