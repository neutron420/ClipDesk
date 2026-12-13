import React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BatteryCharging, BatteryLow, Bluetooth, Bookmark, Camera, Check, Headphones, Mic, Sun, Volume1, Volume2, VolumeX, Wifi } from 'lucide-react'
import { BellRinging } from '@phosphor-icons/react'
import { time12 } from '../../lib/time'
import type { NowPlaying } from '../../hooks/useNowPlaying'
import type { TaskStore } from '../../hooks/useTasks'
import type { Timer } from '../../hooks/useTimer'
import type { PrivacyState } from '../../hooks/usePrivacy'
import type { BatteryState } from '../../hooks/useBattery'
import type { HudKind, HudState } from '../../hooks/useHud'
import type { AgentActivity } from '../../hooks/useAgentActivity'
import type { BookmarkToastPayload } from '../../hooks/useBookmarks'
import type { NotificationSummary } from '../../hooks/useNotifications'
import { AppBrandIcon } from '../widgets/AppBrandIcon'
import { DotMatrixClock } from '../widgets/DotMatrixClock'
import FluidOrb from '../ui/FluidOrb'
import { useNow } from '../../hooks/useNow'

/** Crisp Apple-green completion checkmark badge shown when an agent task completes. */
const AgentCheckBadge: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <motion.span
    initial={{ scale: 0.45, opacity: 0 }}
    animate={{ scale: 1, opacity: 1 }}
    transition={{ type: 'spring', stiffness: 520, damping: 20 }}
    className="grid shrink-0 place-items-center rounded-full bg-[#30D158] text-black"
    style={{ width: size, height: size }}
  >
    <Check size={Math.round(size * 0.68)} strokeWidth={3.1} />
  </motion.span>
)

const spring = { type: 'spring' as const, stiffness: 380, damping: 32 }

/** Three GPU-animated equalizer bars that dance smoothly while audio plays. */
const EQ_BARS = [
  { duration: '0.78s', delay: '0s' },
  { duration: '0.62s', delay: '-0.24s' },
  { duration: '0.71s', delay: '-0.47s' },
]

const Pulse: React.FC<{ color?: string }> = ({ color = 'rgba(255,255,255,0.7)' }) => (
  <div className="flex h-[13px] items-center gap-[2.5px]" aria-hidden>
    {EQ_BARS.map(({ duration, delay }, index) => (
      <span
        key={index}
        className="notch-eq-bar block h-[12px] w-[2.4px] rounded-full"
        style={{
          backgroundColor: color,
          animationDuration: duration,
          animationDelay: delay,
        }}
      />
    ))}
  </div>
)

/**
 * Something that just happened, for the bar to show for a beat: a device
 * connecting, an app taking the microphone or camera, the battery changing.
 * `detail` is the word at the right edge; without one it says Connected.
 */
export type Moment = {
  kind: 'headphones' | 'wifi' | 'bluetooth' | 'mic' | 'camera' | 'battery' | 'charging'
  name: string
  detail?: string
}

const MOMENT_ICON = {
  headphones: Headphones,
  wifi: Wifi,
  bluetooth: Bluetooth,
  mic: Mic,
  camera: Camera,
  battery: BatteryLow,
  charging: BatteryCharging,
}

interface CollapsedStatusProps {
  awake?: React.ReactNode
  nowPlaying: NowPlaying | null
  tasks: TaskStore
  timer: Timer
  privacy: PrivacyState
  battery?: BatteryState
  moment?: Moment | null
  hud?: { kind: HudKind; state: HudState } | null
  agent?: AgentActivity | null
  notifications?: NotificationSummary
  onOpenNotifications?: () => void
  bookmarkToast?: BookmarkToastPayload | null
  linkDrop?: boolean
  onOpenBookmarks?: () => void
}

export const MIC = '#FF9F0A'
export const CAMERA = '#30D158'
/** The phone's low-battery red. */
export const LOW = '#FF453A'
/** At or under this, the bar keeps the charge in view. */
export const LOW_LEVEL = 0.2

/** Apple-style battery fill colour for the current level and charge state. */
export const batteryColor = (battery: BatteryState) => {
  if (battery.charging) return '#30D158'
  if (battery.level <= LOW_LEVEL) return LOW
  if (battery.level <= 0.35) return '#FF9F0A'
  return '#FFFFFF'
}

/** Crisp Apple Dynamic Island / macOS-style filled battery icon + percentage. */
const BatteryPill: React.FC<{ battery: BatteryState }> = ({ battery }) => {
  const pct = Math.round(battery.level * 100)
  const fill = batteryColor(battery)
  const fillWidth = 14.8 * Math.min(1, Math.max(0.08, battery.level))
  const low = !battery.charging && battery.level <= LOW_LEVEL
  const label = battery.charging ? `${pct}% · Charging` : low ? `${pct}% · Low battery` : `${pct}% · Battery`

  return (
    <motion.span
      key="battery"
      aria-label={label}
      initial={{ opacity: 0, width: 0 }}
      animate={{ opacity: 1, width: 'auto' }}
      exit={{ opacity: 0, width: 0 }}
      transition={spring}
      className="flex items-center gap-[5px] overflow-hidden whitespace-nowrap"
    >
      <span
        className="text-[10px] font-semibold leading-none tabular-nums"
        style={{ color: battery.charging ? '#30D158' : low ? LOW : 'rgba(255,255,255,0.82)' }}
      >
        {pct}%
      </span>
      <svg viewBox="0 0 22 11" width="21" height="10.5" className="shrink-0 overflow-visible" aria-hidden>
        {/* Outer battery casing */}
        <rect
          x="0.6"
          y="0.6"
          width="18.2"
          height="9.8"
          rx="2.9"
          fill="rgba(255,255,255,0.08)"
          stroke="rgba(255,255,255,0.38)"
          strokeWidth="1.1"
        />
        {/* Positive terminal nub */}
        <rect x="19.6" y="3.3" width="1.7" height="4.4" rx="0.85" fill="rgba(255,255,255,0.42)" />
        {/* Dynamic charge fill bar */}
        <motion.rect
          x="2.3"
          y="2.3"
          height="6.4"
          rx="1.5"
          initial={false}
          animate={{ width: fillWidth, fill }}
          transition={spring}
        />
        {/* Crisp charging bolt centered over the battery */}
        {battery.charging && (
          <path
            d="M10.9 1.6L7.4 6h2.7l-.7 3.4L13 5h-2.7l.6-3.4z"
            fill="#FFFFFF"
            stroke="rgba(11,11,13,0.65)"
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
        )}
      </svg>
    </motion.span>
  )
}

/** Moments with a colour of their own; the rest are white. */
const MOMENT_COLOR: Partial<Record<Moment['kind'], string>> = { mic: MIC, camera: CAMERA, battery: LOW }

/** The clock, 12-hour, with a small AM/PM. */
const Clock: React.FC = () => {
  const { clock, meridiem } = time12(useNow())
  return (
    <span className="flex items-baseline gap-[3px] whitespace-nowrap font-semibold tabular-nums text-white/75">
      <span className="text-[10.5px]">{clock}</span>
      <span className="text-[8px] text-white/45">{meridiem}</span>
    </span>
  )
}

/**
 * The right of the bar: the chosen reading (the time, unless the left already
 * shows it, or the AI rings), a low battery when there is one, then any
 * privacy dots at the very edge.
 */
const Right: React.FC<{
  timeOnLeft: boolean
  isPlaying?: boolean
  battery?: BatteryState
  notifications?: NotificationSummary
  onOpenNotifications?: () => void
}> = ({ timeOnLeft, isPlaying, battery, notifications, onOpenNotifications }) => {
  const unread = notifications?.unreadCount ?? 0
  const showBell = Boolean(
    isPlaying
      ? unread > 0 || notifications?.permission === 'denied'
      : notifications?.enabled || unread > 0 || notifications?.permission === 'denied',
  )

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      {!timeOnLeft && !isPlaying && <Clock />}
      {showBell && (
        <button
          type="button"
          aria-label={
            unread > 0 && notifications?.latestUnreadApp
              ? `Notifications, ${unread} unread, latest from ${notifications.latestUnreadApp.sourceName}`
              : unread > 0
                ? `Notifications, ${unread} unread`
                : 'Notifications'
          }
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            onOpenNotifications?.()
          }}
          className="relative flex h-[18px] shrink-0 items-center gap-1 rounded-full px-0.5 text-white/75 transition-colors hover:text-white"
        >
          {unread > 0 && notifications?.latestUnreadApp && (
            <AppBrandIcon
              sourceAppId={notifications.latestUnreadApp.sourceAppId}
              sourceName={notifications.latestUnreadApp.sourceName}
              sourceIcon={notifications.latestUnreadApp.sourceIcon}
              size={13}
            />
          )}
          <span className="relative grid h-[15px] w-[15px] place-items-center text-white/85">
            <BellRinging size={12.5} weight={unread > 0 ? 'fill' : 'duotone'} />
            {unread > 0 && (
              <span className="absolute -right-[5px] -top-[4px] min-w-[12px] rounded-full bg-[#FF453A] px-[3px] text-center text-[8px] font-bold leading-[12px] text-white tabular-nums">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </span>
        </button>
      )}
      <AnimatePresence>
        {battery?.supported && <BatteryPill battery={battery} />}
      </AnimatePresence>
      {isPlaying && <Pulse color="#FFFFFF" />}
    </div>
  )
}

const clock = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/**
 * What the notch says when it is closed.
 *
 * One thing at a time, most urgent first: a focus session running, then
 * music (just the art and a pulse — the title was a status line nobody read),
 * then what is left to do.
 */
const Status: React.FC<CollapsedStatusProps> = ({ nowPlaying, battery, agent, notifications, onOpenNotifications }) => {
  const showAgent = Boolean(agent)
  const isPlaying = !showAgent && Boolean(nowPlaying?.isPlaying)
  const idle = !showAgent && !isPlaying

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {/* Nothing agent-active and nothing playing: the time takes the left. */}
      <AnimatePresence mode="popLayout">
        {idle && (
          <motion.div
            key="time"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={spring}
            className="overflow-hidden"
          >
            <Clock />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        {showAgent && agent && (
          <motion.div
            key={`agent-${agent.agent}-${agent.status}`}
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={spring}
            className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap"
          >
            {agent.status === 'completed' ? (
              <>
                <AgentCheckBadge size={13} />
                <span className="truncate text-[10.5px] font-semibold text-[#30D158]">{agent.shortLabel}</span>
                <span className="truncate text-[10px] font-medium text-white/75">Done</span>
              </>
            ) : (
              <>
                <FluidOrb size={16} multicolor aria-hidden />
                <span className="truncate text-[10.5px] font-medium text-white/85">
                  {agent.shortLabel} <span className="text-white/50">is thinking</span>
                </span>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        {isPlaying && (
          <motion.div
            key="playing"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={spring}
            className="flex items-center gap-2 min-w-0 overflow-hidden"
          >
            {nowPlaying?.thumbnailUrl && (
              <img
                src={nowPlaying.thumbnailUrl}
                alt=""
                className="h-[17px] w-[17px] shrink-0 rounded-[4px] object-cover"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <Right
        timeOnLeft={idle}
        isPlaying={isPlaying}
        battery={battery}
        notifications={notifications}
        onOpenNotifications={onOpenNotifications}
      />
    </div>
  )
}

/**
 * Something happening, the AirPods way: its icon swings in from the left,
 * the name follows, and after a beat the whole thing slides back out and
 * the usual bar returns.
 */
const ConnectedMoment: React.FC<{ moment: Moment }> = ({ moment }) => {
  const Icon = MOMENT_ICON[moment.kind]
  return (
  <motion.div
    className="flex min-w-0 flex-1 items-center gap-2.5"
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0, x: -8, transition: { duration: 0.18 } }}
  >
    <motion.span
      className="grid shrink-0"
      style={{ color: MOMENT_COLOR[moment.kind] ?? 'white' }}
      initial={{ x: -18, rotate: -25, scale: 0.6 }}
      animate={{ x: 0, rotate: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 18 }}
    >
      <Icon size={14} strokeWidth={2.2} />
    </motion.span>
    <motion.span
      className="min-w-0 truncate text-[10.5px] font-semibold text-white/90"
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.08, duration: 0.2 }}
    >
      {moment.name}
    </motion.span>
    <motion.span
      className="ml-auto shrink-0 text-[10px] font-medium text-white/45"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.14, duration: 0.2 }}
    >
      {moment.detail ?? 'Connected'}
    </motion.span>
  </motion.div>
  )
}

/**
 * Apple Dynamic Island style Pill HUD for Volume & Brightness changes.
 */
const HudPill: React.FC<{ hud: { kind: HudKind; state: HudState } }> = ({ hud }) => {
  const isVol = hud.kind === 'volume'
  const muted = isVol && hud.state.muted
  const value = isVol ? (muted ? 0 : hud.state.volume) : (hud.state.brightness ?? 0)
  const isHeadphones = Boolean(hud.state.activeDevice && /headphone|headset|buds|airpod|wh-/i.test(hud.state.activeDevice.name))
  const Icon = !isVol ? Sun : muted ? VolumeX : value < 50 ? Volume1 : Volume2
  const iconColor = !isVol ? '#FBBF24' : muted ? LOW : 'rgba(255,255,255,0.9)'
  const barColor = !isVol ? '#FBBF24' : muted ? LOW : '#FFFFFF'

  return (
    <motion.div
      className="flex min-w-0 flex-1 items-center gap-2.5"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
      transition={spring}
    >
      <span className="flex shrink-0 items-center gap-1" style={{ color: iconColor }}>
        <Icon size={14} strokeWidth={2.2} />
        {isVol && isHeadphones && <Headphones size={10} strokeWidth={2.2} className="text-white/55" />}
      </span>

      <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/[0.14]">
        <motion.div
          className="h-full rounded-full"
          initial={false}
          animate={{ width: `${Math.min(100, Math.max(0, value))}%`, backgroundColor: barColor }}
          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
        />
      </div>

      <span
        className="w-[34px] shrink-0 text-right text-[10.5px] font-semibold leading-none tabular-nums"
        style={{ color: muted ? LOW : 'rgba(255,255,255,0.88)' }}
      >
        {muted ? 'Muted' : `${value}%`}
      </span>
    </motion.div>
  )
}

const BookmarkSavedPill: React.FC<{ toast: BookmarkToastPayload; onOpen?: () => void }> = ({ toast, onOpen }) => (
  <motion.button
    type="button"
    onMouseDown={(e) => e.stopPropagation()}
    onClick={(e) => {
      e.stopPropagation()
      onOpen?.()
    }}
    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
    initial={{ opacity: 0, scale: 0.96, y: -2 }}
    animate={{ opacity: 1, scale: 1, y: 0 }}
    exit={{ opacity: 0, scale: 0.96, y: -2, transition: { duration: 0.14 } }}
    transition={spring}
  >
    <span className="grid h-[24px] w-[24px] shrink-0 place-items-center rounded-[7px] bg-white/[0.08] text-white">
      <Bookmark size={13} strokeWidth={2.2} className="fill-white" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[10px] font-medium leading-tight text-white/50">
        {toast.hint ?? 'Saved to Bookmarks'}
      </span>
      <span className="block truncate text-[11.5px] font-semibold leading-tight text-white">
        {toast.title}
      </span>
    </span>
    <svg viewBox="0 0 16 16" className="h-[14px] w-[14px] shrink-0 -rotate-90" aria-hidden>
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.8" />
      <motion.circle
        cx="8"
        cy="8"
        r="5.5"
        fill="none"
        stroke="#30D158"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeDasharray={2 * Math.PI * 5.5}
        initial={{ strokeDashoffset: 0 }}
        animate={{ strokeDashoffset: 2 * Math.PI * 5.5 }}
        transition={{ duration: 2.5, ease: 'linear' }}
      />
    </svg>
  </motion.button>
)

const LinkDropPill: React.FC = () => (
  <motion.div
    className="flex min-w-0 flex-1 items-center gap-2.5"
    initial={{ opacity: 0, scale: 0.96 }}
    animate={{ opacity: 1, scale: 1 }}
    exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.12 } }}
    transition={spring}
  >
    <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[6px] bg-white text-black">
      <Bookmark size={12} strokeWidth={2.4} className="fill-black" />
    </span>
    <div className="min-w-0 flex-1">
      <div className="truncate text-[11px] font-semibold leading-tight text-white">Drop link to Bookmarks</div>
      <div className="truncate text-[9.5px] font-medium text-white/50">Release to save</div>
    </div>
  </motion.div>
)

/**
 * What the notch says when it is closed: the HUD pill, bookmark toast, connected moment, or usual status.
 */
export const CollapsedStatus: React.FC<CollapsedStatusProps> = (props) => (
  <AnimatePresence mode="wait" initial={false}>
    {props.linkDrop ? (
      <LinkDropPill key="link-drop" />
    ) : props.bookmarkToast ? (
      <BookmarkSavedPill
        key={`bookmark-toast-${props.bookmarkToast.id}`}
        toast={props.bookmarkToast}
        onOpen={props.onOpenBookmarks}
      />
    ) : props.hud ? (
      <HudPill key={`hud-${props.hud.kind}`} hud={props.hud} />
    ) : props.moment ? (
      <ConnectedMoment key={`${props.moment.kind}:${props.moment.name}`} moment={props.moment} />
    ) : props.awake ? (
      <motion.div key="awake" className="flex min-w-0 flex-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {props.awake}
      </motion.div>
    ) : (
      <motion.div
        key="status"
        className="flex min-w-0 flex-1"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.12 } }}
      >
        <Status {...props} />
      </motion.div>
    )}
  </AnimatePresence>
)

/**
 * Floating dark capsule pill sitting beside the closed notch while a Focus
 * session is running or paused (matching focus.mp4 without crowding inside the notch).
 */
export const FocusTimerSidePill: React.FC<{
  timer: Timer
  notchStyle?: 'black' | 'glass'
}> = ({ timer, notchStyle = 'black' }) => (
  <div
    className={`flex h-[26px] items-center gap-2 rounded-full border px-3 shadow-[0_6px_18px_-6px_rgba(0,0,0,0.7)] ${
      notchStyle === 'glass'
        ? 'border-white/[0.1] bg-[rgba(20,20,24,0.88)] backdrop-blur-md'
        : 'border-white/[0.08] bg-[#0b0b0d]'
    }`}
    aria-label={timer.isRunning ? `Focus timer running, ${clock(timer.remainingMs)} remaining` : `Focus timer paused, ${clock(timer.remainingMs)} remaining`}
  >
    <DotMatrixClock
      value={clock(timer.remainingMs)}
      className="h-[11.5px]"
      color="#FFFFFF"
      offColor="rgba(255,255,255,0.16)"
    />
    {timer.isRunning ? (
      <Pulse color="#4ADE80" />
    ) : (
      <div className="flex h-[13px] items-center gap-[2.5px]" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="block h-[4px] w-[2.4px] rounded-full bg-white/40" />
        ))}
      </div>
    )}
  </div>
)
