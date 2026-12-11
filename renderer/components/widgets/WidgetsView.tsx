import React, { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import {
  Bluetooth,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Plug,
  Plus,
  Sun,
  X,
  Zap,
} from 'lucide-react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import type { BatteryState } from '../../hooks/useBattery'
import type { PrivacyState } from '../../hooks/usePrivacy'
import { inputTime, nextAt, whenLabel, type Reminder, type ReminderStore } from '../../hooks/useReminders'
import type { Task } from '../../hooks/useTasks'
import { useWeather, type WeatherData, type WidgetCity } from '../../hooks/useWeather'

export const WIDGETS_WIDTH = CHROME_X + 696
export const WIDGETS_HEIGHT = CHROME_Y + 324

const WORLD_CITIES = [
  { name: 'Cupertino', tz: 'America/Los_Angeles' },
  { name: 'New York', tz: 'America/New_York' },
  { name: 'London', tz: 'Europe/London' },
  { name: 'Tokyo', tz: 'Asia/Tokyo' },
] as const

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

const halt = (event: React.SyntheticEvent) => event.stopPropagation()

/** Card surface matching Clipdesk's subtle glass tile style. */
const WidgetCard: React.FC<{
  children: React.ReactNode
  className?: string
  onClick?: () => void
  title?: string
}> = ({ children, className = '', onClick, title }) => (
  <div
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    title={title}
    onClick={(e) => {
      if (!onClick) return
      halt(e)
      onClick()
    }}
    onKeyDown={(e) => {
      if (onClick && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        onClick()
      }
    }}
    className={`relative overflow-hidden rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3 ${
      onClick ? 'cursor-pointer transition-colors hover:bg-white/[0.055]' : ''
    } ${className}`}
  >
    {children}
  </div>
)

/** Live 1-second clock while the Widgets view is open. */
const useSecondsNow = () => {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** Extracts hour/min/sec and relative local offset string (e.g. "-13:30", "+3:30") for an IANA timezone. */
const zoneClock = (now: Date, timeZone: string) => {
  const safeZone = timeZone === 'auto' ? Intl.DateTimeFormat().resolvedOptions().timeZone : timeZone
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: safeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  })
  const parts: Record<string, number> = {}
  for (const p of fmt.formatToParts(now)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  const hour24 = (parts.hour ?? 0) % 24
  const minute = parts.minute ?? 0
  const second = parts.second ?? 0

  // Compute signed minute offset relative to local PC clock
  const targetMs = Date.UTC(parts.year ?? 2026, (parts.month ?? 1) - 1, parts.day ?? 1, hour24, minute)
  const localMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes())
  const diffMin = Math.round((targetMs - localMs) / 60_000)
  const sign = diffMin >= 0 ? '+' : '−'
  const abs = Math.abs(diffMin)
  const oh = Math.floor(abs / 60)
  const om = abs % 60
  const offset = diffMin === 0 ? 'Today' : om === 0 ? `${sign}${oh}h` : `${sign}${oh}:${String(om).padStart(2, '0')}`

  const h12 = hour24 % 12 || 12
  const ampm = hour24 >= 12 ? 'PM' : 'AM'
  const timeText = `${h12}:${String(minute).padStart(2, '0')} ${ampm}`

  return { hour: hour24, minute, second, isDay: hour24 >= 6 && hour24 < 18, offset, timeText }
}

/** Crisp Apple-style analog clock SVG (supports large numbered dial, compact day/night dial, or empty placeholder). */
const AnalogDial: React.FC<{
  size: number
  hour: number
  minute: number
  second?: number
  isDay?: boolean
  numbered?: boolean
  empty?: boolean
}> = ({ size, hour, minute, second = 0, isDay = true, numbered = false, empty = false }) => {
  const c = size / 2
  const r = c - 1
  const hourAngle = ((hour % 12) + minute / 60) * 30
  const minAngle = (minute + second / 60) * 6
  const secAngle = second * 6

  if (empty) {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
        <circle cx={c} cy={c} r={r} fill="rgba(255,255,255,0.06)" />
        {Array.from({ length: 12 }, (_, i) => {
          const rad = (i * 30 * Math.PI) / 180
          const x1 = c + Math.sin(rad) * (r - 3)
          const y1 = c - Math.cos(rad) * (r - 3)
          const x2 = c + Math.sin(rad) * (r - 1.2)
          const y2 = c - Math.cos(rad) * (r - 1.2)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
        })}
      </svg>
    )
  }

  const face = isDay ? '#F4F4F6' : '#242428'
  const hand = isDay ? '#111113' : '#F4F4F6'
  const tick = isDay ? 'rgba(17,17,19,0.35)' : 'rgba(255,255,255,0.32)'

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0">
      <circle cx={c} cy={c} r={r} fill={face} />
      {numbered
        ? Array.from({ length: 12 }, (_, idx) => {
            const num = idx + 1
            const rad = (num * 30 * Math.PI) / 180
            const nr = r * 0.74
            const x = c + Math.sin(rad) * nr
            const y = c - Math.cos(rad) * nr
            return (
              <text
                key={num}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fill="#111113"
                fontSize={size * 0.115}
                fontWeight="600"
                style={{ fontFamily: 'inherit' }}
              >
                {num}
              </text>
            )
          })
        : Array.from({ length: 12 }, (_, i) => {
            const rad = (i * 30 * Math.PI) / 180
            const x1 = c + Math.sin(rad) * (r - 4)
            const y1 = c - Math.cos(rad) * (r - 4)
            const x2 = c + Math.sin(rad) * (r - 1.5)
            const y2 = c - Math.cos(rad) * (r - 1.5)
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={tick} strokeWidth={1} strokeLinecap="round" />
          })}

      {/* Hour hand */}
      <line
        x1={c}
        y1={c}
        x2={c + Math.sin((hourAngle * Math.PI) / 180) * (r * (numbered ? 0.5 : 0.48))}
        y2={c - Math.cos((hourAngle * Math.PI) / 180) * (r * (numbered ? 0.5 : 0.48))}
        stroke={hand}
        strokeWidth={numbered ? 2.8 : 1.8}
        strokeLinecap="round"
      />

      {/* Minute hand */}
      <line
        x1={c}
        y1={c}
        x2={c + Math.sin((minAngle * Math.PI) / 180) * (r * (numbered ? 0.76 : 0.74))}
        y2={c - Math.cos((minAngle * Math.PI) / 180) * (r * (numbered ? 0.76 : 0.74))}
        stroke={hand}
        strokeWidth={numbered ? 2.2 : 1.4}
        strokeLinecap="round"
      />

      {/* Second hand on the large clock */}
      {numbered && (
        <line
          x1={c - Math.sin((secAngle * Math.PI) / 180) * (r * 0.16)}
          y1={c + Math.cos((secAngle * Math.PI) / 180) * (r * 0.16)}
          x2={c + Math.sin((secAngle * Math.PI) / 180) * (r * 0.85)}
          y2={c - Math.cos((secAngle * Math.PI) / 180) * (r * 0.85)}
          stroke="#FF9F0A"
          strokeWidth={1.3}
          strokeLinecap="round"
        />
      )}

      <circle cx={c} cy={c} r={numbered ? 2.8 : 1.6} fill={numbered ? '#FF9F0A' : hand} />
    </svg>
  )
}

const weatherMeta = (code: number, isDay: boolean) => {
  if (code === 0) return { label: 'Clear', Icon: Sun, color: '#FBBF24' }
  if (code <= 3) return { label: code === 1 ? 'Mostly clear' : 'Partly cloudy', Icon: isDay ? CloudSun : Cloud, color: '#93C5FD' }
  if (code === 45 || code === 48) return { label: 'Fog', Icon: CloudFog, color: '#9CA3AF' }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: 'Rain', Icon: CloudRain, color: '#38BDF8' }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Snow', Icon: CloudSnow, color: '#E0F2FE' }
  if (code >= 95) return { label: 'Storm', Icon: CloudLightning, color: '#FBBF24' }
  return { label: 'Cloudy', Icon: Cloud, color: '#94A3B8' }
}

/** Calendar widget: current weekday/date on the left + full monthly grid on the right. */
const CalendarWidget: React.FC<{ now: Date }> = ({ now }) => {
  const year = now.getFullYear()
  const month = now.getMonth()
  const today = now.getDate()
  const firstDow = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]

  return (
    <WidgetCard className="h-[164px]">
      <div className="flex h-full gap-2.5">
        <div className="flex w-[80px] shrink-0 flex-col justify-between">
          <div>
            <div className="text-[11px] font-semibold leading-tight text-[#FF453A]">
              {now.toLocaleDateString(undefined, { weekday: 'long' })}
            </div>
            <div className="mt-0.5 text-[32px] font-semibold leading-none tracking-[-0.04em] text-white tabular-nums">
              {today}
            </div>
          </div>
          <div className="text-[10.5px] font-medium text-white/45">
            {now.toLocaleDateString(undefined, { month: 'long' })}
          </div>
        </div>

        <div className="grid flex-1 grid-cols-7 content-start gap-y-[2px] text-center">
          {WEEKDAYS.map((d, i) => (
            <span key={i} className="pb-0.5 text-[9.5px] font-semibold text-white/40">
              {d}
            </span>
          ))}
          {cells.map((day, i) => {
            const isToday = day === today
            return (
              <span
                key={i}
                className={`mx-auto grid h-[17px] w-[17px] place-items-center rounded-full text-[9.5px] font-medium tabular-nums ${
                  isToday ? 'bg-[#FF453A] font-semibold text-white' : day ? 'text-white/85' : ''
                }`}
              >
                {day ?? ''}
              </span>
            )
          })}
        </div>
      </div>
    </WidgetCard>
  )
}

/** Weather widget: live city weather or prompt linking to Settings -> Widgets. */
const WeatherWidget: React.FC<{
  city: WidgetCity | null | undefined
  weather: WeatherData | null
  loading: boolean
  onOpenSettings: () => void
}> = ({ city, weather, loading, onOpenSettings }) => {
  const meta = weather ? weatherMeta(weather.code, weather.isDay) : null

  return (
    <WidgetCard
      className="flex flex-1 flex-col justify-between"
      onClick={onOpenSettings}
      title={city ? 'Change city in Settings → Widgets' : 'Choose a city in Settings → Widgets'}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-[#38BDF8]">
          {city ? city.name : 'Weather'}
        </span>
        {city && meta && <meta.Icon size={15} style={{ color: meta.color }} />}
      </div>

      {!city ? (
        <p className="text-[11px] leading-snug text-white/55">
          Choose a city in <span className="text-white/85">Settings</span>, under{' '}
          <span className="text-white/85">Widgets</span>.
        </p>
      ) : weather && meta ? (
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[30px] font-semibold leading-none tracking-[-0.04em] text-white tabular-nums">
              {weather.temp}°
            </div>
            <div className="mt-1 text-[10.5px] font-medium text-white/65">{meta.label}</div>
          </div>
          <div className="text-right text-[10px] leading-snug text-white/45 tabular-nums">
            {weather.high != null && weather.low != null && (
              <div>
                H:{weather.high}° · L:{weather.low}°
              </div>
            )}
            <div>Feels {weather.feelsLike}°</div>
          </div>
        </div>
      ) : (
        <div className="text-[11px] text-white/45">{loading ? 'Loading weather…' : 'Weather unavailable'}</div>
      )}
    </WidgetCard>
  )
}

/** Today's reminders & open tasks widget, with inline quick-add for timed events. */
const EventsWidget: React.FC<{
  now: Date
  reminders: ReminderStore
  tasks: Task[]
  onOpenDesk: () => void
}> = ({ now, reminders, tasks, onOpenDesk }) => {
  const [adding, setAdding] = useState(false)
  const [time, setTime] = useState(() => inputTime(30 * 60_000))
  const [title, setTitle] = useState('')

  const upcomingReminders = [...reminders.reminders].sort((a, b) => a.at - b.at)
  const openTasks = tasks.filter((t) => !t.done)

  const submit = () => {
    const clean = title.trim()
    if (!clean || !time) return
    reminders.add(nextAt(time), clean)
    setTitle('')
    setTime(inputTime(30 * 60_000))
    setAdding(false)
  }

  return (
    <WidgetCard className="h-[72px]">
      <div className="flex h-full items-center gap-3">
        <div
          role="button"
          tabIndex={0}
          title="Open Focus & tasks"
          onClick={(e) => {
            halt(e)
            onOpenDesk()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onOpenDesk()
            }
          }}
          className="flex h-[40px] w-[40px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-[10px] bg-white/[0.08] transition-colors hover:bg-white/[0.14]"
        >
          <span className="text-[13px] font-semibold leading-none text-white tabular-nums">{now.getDate()}</span>
          <span className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-wider text-white/45">
            {now.toLocaleDateString(undefined, { month: 'short' })}
          </span>
        </div>

        {adding ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5" onClick={halt}>
            <input
              type="time"
              value={time}
              aria-label="Event time"
              onClick={halt}
              onMouseDown={halt}
              onChange={(e) => setTime(e.target.value)}
              className="h-[26px] w-[78px] shrink-0 rounded-[7px] bg-white/[0.08] px-1.5 text-[11px] text-white outline-none [color-scheme:dark]"
            />
            <input
              type="text"
              autoFocus
              value={title}
              maxLength={80}
              placeholder="Event name…"
              onClick={halt}
              onMouseDown={halt}
              onKeyDown={(e) => {
                halt(e)
                if (e.key === 'Enter') submit()
                if (e.key === 'Escape') setAdding(false)
              }}
              onChange={(e) => setTitle(e.target.value)}
              className="h-[26px] min-w-0 flex-1 rounded-[7px] bg-white/[0.08] px-2 text-[11.5px] text-white outline-none placeholder:text-white/30"
            />
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                submit()
              }}
              disabled={!title.trim()}
              className="h-[26px] shrink-0 rounded-full bg-[#FF453A] px-2.5 text-[10.5px] font-semibold text-white disabled:opacity-35"
            >
              Add
            </button>
            <button
              type="button"
              aria-label="Cancel"
              onClick={(e) => {
                halt(e)
                setAdding(false)
              }}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-white/45 hover:bg-white/[0.08] hover:text-white"
            >
              <X size={11} />
            </button>
          </div>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              {upcomingReminders.length === 0 && openTasks.length === 0 ? (
                <div className="text-[12px] font-medium text-white/55">No events today</div>
              ) : (
                <div className="space-y-1">
                  {upcomingReminders.slice(0, 2).map((ev: Reminder) => (
                    <div key={ev.id} className="group flex items-center gap-2 text-[11.5px]">
                      <span className="h-2.5 w-0.5 shrink-0 rounded-full bg-[#FF453A]" />
                      <span className="shrink-0 text-[10px] tabular-nums text-white/45">{whenLabel(ev.at)}</span>
                      <span className="min-w-0 flex-1 truncate font-medium text-white/90">
                        {ev.message || 'Reminder'}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove event"
                        onClick={(e) => {
                          halt(e)
                          reminders.remove(ev.id)
                        }}
                        className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-white/30 opacity-0 transition-opacity hover:bg-white/[0.1] hover:text-white group-hover:opacity-100"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                  {upcomingReminders.length < 2 &&
                    openTasks.slice(0, 2 - upcomingReminders.length).map((task) => (
                      <div
                        key={task.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          halt(e)
                          onOpenDesk()
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onOpenDesk()
                          }
                        }}
                        className="flex cursor-pointer items-center gap-2 text-[11.5px] hover:opacity-85"
                      >
                        <span className="h-2.5 w-0.5 shrink-0 rounded-full bg-sky-400" />
                        <span className="shrink-0 text-[10px] text-white/45">Task</span>
                        <span className="min-w-0 flex-1 truncate font-medium text-white/90">{task.label}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label="Add event"
              title="Add event"
              onClick={(e) => {
                halt(e)
                setTime(inputTime(30 * 60_000))
                setAdding(true)
              }}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/55 transition-colors hover:bg-white/[0.14] hover:text-white"
            >
              <Plus size={12} strokeWidth={2.2} />
            </button>
          </>
        )}
      </div>
    </WidgetCard>
  )
}

/** 4-city analog World Clock widget (Cupertino, New York, London, Tokyo). */
const WorldClockWidget: React.FC<{ now: Date }> = ({ now }) => (
  <WidgetCard className="h-[154px]">
    <div className="grid h-full grid-cols-4 items-center gap-2">
      {WORLD_CITIES.map((city) => {
        const z = zoneClock(now, city.tz)
        return (
          <div key={city.name} className="flex flex-col items-center text-center">
            <AnalogDial size={46} hour={z.hour} minute={z.minute} second={z.second} isDay={z.isDay} />
            <div className="mt-2 w-full truncate text-[10.5px] font-medium leading-tight text-white/90">
              {city.name}
            </div>
            <div className="mt-0.5 text-[9.5px] leading-tight text-white/40 tabular-nums">{z.offset}</div>
          </div>
        )
      })}
    </div>
  </WidgetCard>
)

/** Secondary chosen-city time + temperature widget (bottom center). */
const CityWidget: React.FC<{
  now: Date
  city: WidgetCity | null | undefined
  weather: WeatherData | null
  onOpenSettings: () => void
}> = ({ now, city, weather, onOpenSettings }) => {
  const z = city ? zoneClock(now, city.timezone) : null
  const meta = weather ? weatherMeta(weather.code, weather.isDay) : null

  return (
    <WidgetCard
      className="flex-1"
      onClick={onOpenSettings}
      title={city ? 'Change city in Settings → Widgets' : 'Choose a city in Settings → Widgets'}
    >
      <div className="flex h-full items-center gap-3">
        {z ? (
          <AnalogDial size={38} hour={z.hour} minute={z.minute} second={z.second} isDay={z.isDay} />
        ) : (
          <AnalogDial size={38} hour={0} minute={0} empty />
        )}

        {!city || !z ? (
          <div className="text-[11px] leading-snug text-white/55">
            Choose a city in <span className="text-white/85">Settings</span>, under{' '}
            <span className="text-white/85">Widgets</span>.
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-[12px] font-semibold text-white/90">{city.name}</div>
              <div className="text-[10px] text-white/45 tabular-nums">
                {z.timeText} · {z.offset}
              </div>
            </div>
            {weather && meta && (
              <div className="shrink-0 text-right">
                <div className="text-[15px] font-semibold leading-none text-white tabular-nums">{weather.temp}°</div>
                <div className="mt-0.5 text-[9.5px] text-white/45">{meta.label}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </WidgetCard>
  )
}

/** Circular Apple macOS Batteries ring with centered percentage matching iOS/macOS style. */
const BatteryRing: React.FC<{
  percent: number
  charging?: boolean
  bluetooth?: boolean
  label: string
  compact?: boolean
}> = ({ percent, charging, bluetooth, label, compact = false }) => {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)))
  const size = compact ? 46 : 64
  const stroke = compact ? 5 : 6.5
  const r = size / 2 - stroke / 2 - 0.5
  const len = 2 * Math.PI * r
  const color = charging ? '#30D158' : clamped <= 20 ? '#FF453A' : clamped <= 35 ? '#FF9F0A' : '#30D158'

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative grid place-items-center" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="absolute inset-0 -rotate-90 overflow-visible">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={stroke}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={len}
            initial={false}
            animate={{ strokeDashoffset: len * (1 - clamped / 100) }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
          />
        </svg>
        <span
          className={`relative font-bold leading-none tracking-[-0.03em] text-white tabular-nums ${
            compact ? 'text-[12.5px]' : 'text-[17px]'
          }`}
        >
          {clamped}%
        </span>
      </div>
      <div className="mt-2 flex max-w-[92px] items-center justify-center gap-1 text-[10.5px] font-medium leading-none text-white/45">
        {bluetooth && <Bluetooth size={9} strokeWidth={2.2} className="shrink-0 text-white/45" />}
        <span className="truncate">{label}</span>
        {charging && <Zap size={9} fill="#30D158" strokeWidth={0} className="shrink-0 text-[#30D158]" />}
      </div>
    </div>
  )
}

/** Batteries widget: laptop charge + Bluetooth devices reporting battery, or Plugged in empty state. */
const BatteriesWidget: React.FC<{ battery: BatteryState; privacy: PrivacyState }> = ({ battery, privacy }) => {
  const btWithBattery = privacy.bluetooth.filter((d): d is { name: string; battery: number } => d.battery != null)
  const hasAny = battery.supported || btWithBattery.length > 0
  const count = (battery.supported ? 1 : 0) + btWithBattery.length

  return (
    <WidgetCard className="flex flex-1 flex-col justify-between">
      <div className="text-[11.5px] font-semibold text-[#30D158]">Batteries</div>
      {hasAny ? (
        <div className="my-auto flex items-center justify-center gap-2.5">
          {battery.supported && (
            <BatteryRing
              percent={battery.level * 100}
              charging={battery.charging}
              label="This PC"
              compact={count > 1}
            />
          )}
          {btWithBattery.slice(0, battery.supported ? 1 : 2).map((dev) => (
            <BatteryRing key={dev.name} percent={dev.battery} bluetooth label={dev.name} compact={count > 1} />
          ))}
        </div>
      ) : (
        <div className="my-auto flex flex-col items-center text-center">
          <Plug size={17} strokeWidth={1.8} className="text-white/55" />
          <div className="mt-1.5 text-[10px] leading-snug text-white/45">
            Plugged in. No battery to show.
          </div>
        </div>
      )}
    </WidgetCard>
  )
}

export const WidgetsView: React.FC<{
  battery: BatteryState
  privacy: PrivacyState
  reminders: ReminderStore
  tasks: Task[]
  city: WidgetCity | null | undefined
  tempUnit: 'C' | 'F'
  onOpenSettings: () => void
  onOpenDesk: () => void
}> = ({ battery, privacy, reminders, tasks, city, tempUnit, onOpenSettings, onOpenDesk }) => {
  const now = useSecondsNow()
  const { weather, loading } = useWeather(city, tempUnit)

  return (
    <div className="grid h-full grid-cols-[248px_1fr_144px] gap-2.5" onClick={halt}>
      {/* Left column: Calendar + Weather */}
      <div className="flex min-w-0 flex-col gap-2.5">
        <CalendarWidget now={now} />
        <WeatherWidget city={city} weather={weather} loading={loading} onOpenSettings={onOpenSettings} />
      </div>

      {/* Middle column: Events + 4-city World Clock + Chosen City Clock */}
      <div className="flex min-w-0 flex-col gap-2.5">
        <EventsWidget now={now} reminders={reminders} tasks={tasks} onOpenDesk={onOpenDesk} />
        <WorldClockWidget now={now} />
        <CityWidget now={now} city={city} weather={weather} onOpenSettings={onOpenSettings} />
      </div>

      {/* Right column: Analog Clock + Batteries */}
      <div className="flex min-w-0 flex-col gap-2.5">
        <WidgetCard className="grid h-[164px] place-items-center">
          <AnalogDial
            size={122}
            hour={now.getHours()}
            minute={now.getMinutes()}
            second={now.getSeconds()}
            isDay
            numbered
          />
        </WidgetCard>
        <BatteriesWidget battery={battery} privacy={privacy} />
      </div>
    </div>
  )
}
