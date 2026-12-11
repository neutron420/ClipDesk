import React from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BatteryCharging, BatteryLow, Bell, Bluetooth, Camera, Check, Headphones, Hourglass, Mic, Sun, Volume1, Volume2, VolumeX, Wifi } from 'lucide-react'
import { time12 } from '../../lib/time'
import type { NowPlaying } from '../../hooks/useNowPlaying'
import type { TaskStore } from '../../hooks/useTasks'
import type { Timer } from '../../hooks/useTimer'
import { botAvatarPalette } from 'bot-avatars'
import type { Avatar } from '../widgets/SettingsPanel'
import type { ProviderLimits } from '../../hooks/useAiLimits'
import type { PrivacyState } from '../../hooks/usePrivacy'
import type { BatteryState } from '../../hooks/useBattery'
import type { HudKind, HudState } from '../../hooks/useHud'
import type { AgentActivity } from '../../hooks/useAgentActivity'
import type { NotificationSummary } from '../../hooks/useNotifications'
import { AppBrandIcon } from '../widgets/AppBrandIcon'
import FluidOrb from '../ui/FluidOrb'
import { useNow } from '../../hooks/useNow'
import { WARNING } from '../widgets/AiOrbs'
import { formatScreenTime } from '../../hooks/useScreenTime'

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

/** Three bars that only move while audio is playing. */
const Pulse: React.FC = () => (
  <div className="flex items-end gap-[2px] h-[9px]">
    {[0.85, 1.15, 0.95].map((duration, index) => (
      <motion.span
        key={index}
        className="w-[2px] rounded-full bg-white/70"
        animate={{ height: ['30%', '100%', '45%', '30%'] }}
        transition={{ duration, repeat: Infinity, ease: 'easeInOut', delay: index * 0.1 }}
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
  nowPlaying: NowPlaying | null
  tasks: TaskStore
  timer: Timer
  /** The companion, for its colour (the focus ring); not drawn in the bar. */
  avatar?: Avatar | null
  photo?: string | null
  /** The right side: the time, the AI limits as rings, or ScreenWise's screen time. */
  right: 'time' | 'ai' | 'screen'
  /** Today's screen time from ScreenWise, for right = 'screen'. */
  screenMs?: number | null
  limits: ProviderLimits[]
  privacy: PrivacyState
  /** The laptop's charge: shown only while it is low and not charging. */
  battery?: BatteryState
  /** Something that just happened: the bar gives itself to it for a moment. */
  moment?: Moment | null
  /** Live volume/brightness HUD pill when adjusting system levels. */
  hud?: { kind: HudKind; state: HudState } | null
  /** Live coding-agent activity (Codex / Claude / Antigravity). */
  agent?: AgentActivity | null
  /** Live notification unread summary + open action. */
  notifications?: NotificationSummary
  onOpenNotifications?: () => void
}

/** The tool with a session window (Claude), else the first with any reading:
 *  its session and its longer window, for the two rings. */
const windows = (providers: ProviderLimits[]) => {
  const read = providers.flatMap((p) => ('limits' in p ? [p.limits] : []))
  const limits = read.find((l) => l.some((x) => x.label === 'SESSION')) ?? read[0]
  if (!limits) return null
  const session = limits.find((l) => l.label === 'SESSION')
  const long = limits.find((l) => l.label !== 'SESSION')
  return { session: session?.used ?? null, long: long?.used ?? null }
}

const colour = (used: number) => (used >= 80 ? WARNING : 'rgba(255,255,255,0.85)')

/** One ring of the pair: a faint track and the used part over it. */
const Ring: React.FC<{ r: number; used: number }> = ({ r, used }) => (
  <>
    <circle cx="8" cy="8" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="2" />
    <circle
      cx="8"
      cy="8"
      r={r}
      fill="none"
      stroke={colour(used)}
      strokeWidth="2"
      strokeLinecap="round"
      strokeDasharray={2 * Math.PI * r}
      strokeDashoffset={2 * Math.PI * r * (1 - Math.min(100, used) / 100)}
    />
  </>
)

/** The Island's privacy colours: orange for the microphone, green for the camera. */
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
  right: 'time' | 'ai' | 'screen'
  screenMs?: number | null
  timeOnLeft: boolean
  limits: ProviderLimits[]
  battery?: BatteryState
  notifications?: NotificationSummary
  onOpenNotifications?: () => void
}> = ({ right, screenMs, timeOnLeft, limits, battery, notifications, onOpenNotifications }) => {
  const ai = right === 'ai' ? windows(limits) : null
  const unread = notifications?.unreadCount ?? 0
  const showBell = Boolean(notifications?.enabled || unread > 0 || notifications?.permission === 'denied')

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      {right === 'time' ? (
        !timeOnLeft && <Clock />
      ) : right === 'screen' ? (
        screenMs != null && (
          <span aria-label="Screen time today" className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-semibold leading-none tabular-nums text-white/75">
            <Hourglass size={10} strokeWidth={2.2} className="block shrink-0 text-white/45" />
            <span className="block">{formatScreenTime(screenMs)}</span>
          </span>
        )
      ) : (
        ai && (
          // The Watch's rings: the weekly window outside, the session inside,
          // then both numbers in the same order as their labels, 5h / 7d.
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 16 16" className="h-[13px] w-[13px] -rotate-90">
              {ai.long !== null && <Ring r={7} used={ai.long} />}
              {ai.session !== null && <Ring r={3.6} used={ai.session} />}
            </svg>
            <span className="text-[10.5px] font-semibold tabular-nums">
              {ai.session !== null && <span style={{ color: colour(ai.session) }}>{Math.round(ai.session)}%</span>}
              {ai.session !== null && ai.long !== null && <span className="text-white/30"> / </span>}
              {ai.long !== null && <span style={{ color: colour(ai.long) }}>{Math.round(ai.long)}%</span>}
            </span>
          </span>
        )
      )}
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
          <span className="relative grid h-[14px] w-[14px] place-items-center">
            <Bell size={11} strokeWidth={2.2} />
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
    </div>
  )
}

const clock = (ms: number) => {
  const total = Math.ceil(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/**
 * What the notch says when it is closed.
 *
 * One thing at a time, most urgent first: a focus session running, then
 * music (just the art and a pulse — the title was a status line nobody read),
 * then what is left to do.
 */
const Status: React.FC<CollapsedStatusProps> = ({ nowPlaying, tasks, timer, avatar, right, screenMs, limits, battery, agent, notifications, onOpenNotifications }) => {
  const focusing = timer.isRunning
  const showAgent = !focusing && Boolean(agent)
  const isPlaying = !focusing && !showAgent && Boolean(nowPlaying?.isPlaying)
  const idle = !focusing && !showAgent && !isPlaying

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {/* Nothing running, no agent active and nothing playing: the time takes the left. */}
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
        {focusing && (
          <motion.div
            key="focus"
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 'auto' }}
            exit={{ opacity: 0, width: 0 }}
            transition={spring}
            className="flex items-center gap-1.5 overflow-hidden"
          >
            {/* The session as a ring, the same shape as the card it came from. */}
            <svg viewBox="0 0 12 12" className="h-[11px] w-[11px] shrink-0 -rotate-90">
              <circle cx="6" cy="6" r="4.5" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
              <motion.circle
                cx="6"
                cy="6"
                r="4.5"
                fill="none"
                stroke={avatar && avatar !== 'photo' ? botAvatarPalette[avatar] : 'white'}
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 4.5}
                animate={{ strokeDashoffset: 2 * Math.PI * 4.5 * (timer.durationMs ? timer.remainingMs / timer.durationMs : 1) }}
                transition={{ ease: 'linear', duration: 0.3 }}
              />
            </svg>
            <span className="text-[10px] font-semibold tabular-nums text-white/80 whitespace-nowrap">
              {clock(timer.remainingMs)}
            </span>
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
            {/* The art, then the title, then the pulse: what, which, and that it
                is still going — the Island's own order. */}
            {nowPlaying?.thumbnailUrl && (
              <img
                src={nowPlaying.thumbnailUrl}
                alt=""
                className="h-[16px] w-[16px] shrink-0 rounded-[4px] object-cover"
              />
            )}
            <Pulse />
          </motion.div>
        )}
      </AnimatePresence>

      <Right
        right={right}
        screenMs={screenMs}
        timeOnLeft={idle}
        limits={limits}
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

/**
 * What the notch says when it is closed: the HUD pill, a connected moment, or the usual status.
 */
export const CollapsedStatus: React.FC<CollapsedStatusProps> = (props) => (
  <AnimatePresence mode="wait" initial={false}>
    {props.hud ? (
      <HudPill key={`hud-${props.hud.kind}`} hud={props.hud} />
    ) : props.moment ? (
      <ConnectedMoment key={`${props.moment.kind}:${props.moment.name}`} moment={props.moment} />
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
