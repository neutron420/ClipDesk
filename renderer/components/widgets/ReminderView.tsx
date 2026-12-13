import React from 'react'
import { motion } from 'motion/react'
import { BellRinging, CalendarBlank, Check, Clock, VideoCamera, X } from '@phosphor-icons/react'
import { time12 } from '../../lib/time'
import { untilLabel, whenLabel, type Reminder } from '../../hooks/useReminders'

export const REMINDER_WIDTH = 244
export const REMINDER_HEIGHT = 82

const joinLabel = (url: string) => {
  const lower = url.toLowerCase()
  if (lower.includes('zoom.us')) return 'Join Zoom'
  if (lower.includes('meet.google')) return 'Join Meet'
  if (lower.includes('teams.')) return 'Join Teams'
  return 'Join Meeting'
}

/** Due reminder or 5-min pre-meeting notification pill matching meetings_(2).mp4 with Clipdesk branding. */
export const ReminderView: React.FC<{
  reminder: Reminder
  accent?: string
  onSnooze: () => void
  onDismiss: () => void
}> = ({ reminder, onSnooze, onDismiss }) => {
  const isMeeting = Boolean(reminder.meetingUrl)
  const { clock, meridiem } = time12(new Date(reminder.at))
  const subtitle = isMeeting
    ? reminder.at > Date.now()
      ? `Starts ${untilLabel(reminder.at)} · ${clock} ${meridiem}`
      : `Started · ${clock} ${meridiem}`
    : `Reminder · ${whenLabel(reminder.at)}`

  return (
    <div className="group relative flex h-full items-center gap-3 px-1 pt-0.5" onClick={(event) => event.stopPropagation()}>
      <div className="relative h-[52px] w-[52px] shrink-0">
        <img
          src="/logo.png"
          alt="Clipdesk"
          className="h-full w-full object-contain"
        />
        <span
          aria-hidden
          className="absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full border border-white/20 bg-[#18181B] text-white/90 shadow-md"
        >
          {isMeeting ? <CalendarBlank size={9.5} weight="bold" /> : <BellRinging size={9.5} weight="bold" />}
        </span>
      </div>

      <motion.div
        className="flex min-w-0 flex-1 flex-col justify-center"
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.08, duration: 0.16 }}
      >
        <p
          className="truncate pr-1 text-[14px] font-bold leading-tight text-white"
          title={reminder.message || undefined}
        >
          {reminder.message || (isMeeting ? 'Upcoming meeting' : "It's time")}
        </p>

        <span className="mt-0.5 truncate text-[10.5px] font-medium text-white/60">{subtitle}</span>

        <div className="mt-1.5 flex items-center gap-1.5">
          {isMeeting ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                if (reminder.meetingUrl) void window.bridge?.invoke('files:open-url', reminder.meetingUrl)
                onDismiss()
              }}
              className="inline-flex h-[24px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#EE9A56] px-3 text-[10.5px] font-semibold text-[#14110E] shadow-xs transition-colors hover:bg-[#F5A868]"
            >
              <VideoCamera size={11} weight="fill" />
              <span>{joinLabel(reminder.meetingUrl!)}</span>
            </motion.button>
          ) : (
            <>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onDismiss}
                className="inline-flex h-[24px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#EE9A56] px-2.5 text-[10.5px] font-semibold text-[#14110E] shadow-xs transition-colors hover:bg-[#F5A868]"
              >
                <Check size={10.5} weight="bold" />
                <span>Got it</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onSnooze}
                className="h-[24px] shrink-0 whitespace-nowrap rounded-full bg-white/[0.1] px-2.5 text-[10.5px] font-medium text-white/75 transition-colors hover:bg-white/[0.16] hover:text-white"
              >
                Snooze 5m
              </motion.button>
            </>
          )}
        </div>
      </motion.div>

      <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          type="button"
          title="Snooze 5 min"
          aria-label="Snooze 5 min"
          onClick={onSnooze}
          className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[#18181B]/90 text-white/55 hover:bg-white/15 hover:text-white"
        >
          <Clock size={10} weight="bold" />
        </button>
        <button
          type="button"
          title="Dismiss"
          aria-label="Dismiss reminder"
          onClick={onDismiss}
          className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[#18181B]/90 text-white/55 hover:bg-white/15 hover:text-white"
        >
          <X size={9.5} weight="bold" />
        </button>
      </div>
    </div>
  )
}
