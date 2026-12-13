import React, { useMemo, useState } from 'react'
import { CalendarBlank, CaretDown, Clock } from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { addDays, toDateKey, type Task } from '../../hooks/useTasks'
import type { useFocusLog } from '../../hooks/useFocusLog'

export const INSIGHTS_WIDTH = CHROME_X + 696
export const INSIGHTS_HEIGHT = CHROME_Y + 272

const fmtFocusDuration = (mins: number) => {
  const m = Math.round(mins)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  const rem = m % 60
  return rem ? `${h}h ${rem}m` : `${h}h`
}

const fmtRange = (start: Date, end: Date) => {
  const f = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${f(start)} – ${f(end)}`
}

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

interface InsightsViewProps {
  tasks: Task[]
  log: ReturnType<typeof useFocusLog>
}

/**
 * Two-pane productivity Insights matching insights.mp4:
 * sage summary card on the left (#879E8D -> #90A796), lavender stacked bar chart (#877D9B -> #9187A5) on the right.
 */
export const InsightsView: React.FC<InsightsViewProps> = ({ tasks, log }) => {
  const [metric, setMetric] = useState<'tasks' | 'focus'>('tasks')
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null)

  const today = useMemo(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), d.getDate())
  }, [])

  const rollingDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6)
      const key = toDateKey(date)
      const plannedTasks = tasks.filter(
        (t) => t.dueDate === key || (i === 6 && !t.dueDate),
      )
      const completedTasks = tasks.filter((t) => {
        if (!t.done) return false
        if (t.completedAt) return toDateKey(new Date(t.completedAt)) === key
        if (t.dueDate) return t.dueDate === key
        return i === 6
      })

      const focusMins = log.sessions
        .filter((s) => toDateKey(new Date(s.at)) === key)
        .reduce((sum, s) => sum + s.minutes, 0)

      const planned = Math.max(plannedTasks.length, completedTasks.length)
      return {
        date,
        key,
        weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: date.getDate(),
        completed: completedTasks.length,
        planned,
        focusMins,
      }
    })
  }, [today, tasks, log.sessions])

  const prevWeekCompleted = useMemo(() => {
    const startMs = addDays(today, -13).getTime()
    const endMs = addDays(today, -6).getTime()
    return tasks.filter((t) => t.done && t.completedAt && t.completedAt >= startMs && t.completedAt < endMs).length
  }, [today, tasks])

  const totalCompleted7d = rollingDays.reduce((s, d) => s + d.completed, 0)
  const totalPlanned7d = rollingDays.reduce((s, d) => s + d.planned, 0)
  const totalFocusMins7d = rollingDays.reduce((s, d) => s + d.focusMins, 0)
  const activeDays = rollingDays.filter((d) => d.completed > 0 || d.focusMins > 0).length

  const maxTaskY = useMemo(() => {
    const raw = Math.max(4, ...rollingDays.map((d) => d.planned), ...rollingDays.map((d) => d.completed))
    return Math.ceil(raw / 2) * 2
  }, [rollingDays])

  const maxFocusY = useMemo(() => {
    const raw = Math.max(60, ...rollingDays.map((d) => d.focusMins))
    return Math.ceil(raw / 30) * 30
  }, [rollingDays])

  const yMax = metric === 'tasks' ? maxTaskY : maxFocusY
  const yTicks = [yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0]

  const headline =
    totalCompleted7d === 0 && totalFocusMins7d === 0
      ? 'Ready to build momentum'
      : totalCompleted7d >= prevWeekCompleted && totalCompleted7d > 0
        ? 'Momentum is building'
        : 'Steady focus week'

  const deltaCopy =
    prevWeekCompleted > 0
      ? totalCompleted7d >= prevWeekCompleted
        ? `up from ${prevWeekCompleted} the week before`
        : `${prevWeekCompleted} done the week before`
      : 'logged across the last week'

  const selectedDay = rollingDays.find((d) => d.key === selectedDayKey) ?? null
  const taskRatio = totalPlanned7d > 0 ? Math.min(1, totalCompleted7d / totalPlanned7d) : totalCompleted7d > 0 ? 1 : 0
  const focusGoal7d = 7 * 45
  const focusRatio = Math.min(1, totalFocusMins7d / focusGoal7d)

  return (
    <div className="flex h-full gap-2" onClick={stop}>
      {/* Left Sage Summary Card */}
      <section className="flex w-[212px] shrink-0 flex-col justify-between rounded-[13px] border border-black/15 bg-gradient-to-b from-[#879E8D] to-[#90A796] px-3 pb-2.5 pt-1.5 text-[#141715] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
        <div>
          <div className="mx-auto mb-2 h-[2.5px] w-[18px] rounded-full bg-black/20" aria-hidden />
          <h2 className="text-[13.5px] font-bold tracking-[-0.015em] text-[#121513]">{headline}</h2>
          <p className="mt-1.5 text-[11px] font-medium leading-[1.4] text-[#141715]/75">
            {totalCompleted7d} {totalCompleted7d === 1 ? 'task' : 'tasks'} done, {deltaCopy}, with{' '}
            {fmtFocusDuration(totalFocusMins7d)} focused.
          </p>

          <div className="mt-4 text-[11.5px] font-semibold text-[#121513]">Last 7 days</div>
          <div className="mt-0.5 text-[34px] font-bold leading-none tracking-[-0.03em] tabular-nums text-[#111412]">
            {metric === 'tasks' ? totalCompleted7d : fmtFocusDuration(totalFocusMins7d)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-[#141715]/78">
            {metric === 'tasks' ? 'Tasks completed' : 'Time focused'}
          </div>

          <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-black/[0.14]">
            <div
              className="h-full rounded-full bg-[#141715] transition-[width] duration-300"
              style={{ width: `${Math.round((metric === 'tasks' ? taskRatio : focusRatio) * 100)}%` }}
            />
          </div>
          <div className="mt-1 text-[10.5px] font-medium tabular-nums text-[#141715]/68">
            {metric === 'tasks' ? `of ${totalPlanned7d} planned` : `${activeDays} active focus days`}
          </div>
        </div>

        <div className="space-y-1.5 border-t border-black/15 pt-2.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#141715]/75">
              <Clock size={12.5} weight="bold" />
              Focus time
            </span>
            <span className="font-semibold tabular-nums text-[#111412]">{fmtFocusDuration(totalFocusMins7d)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#141715]/75">
              <CalendarBlank size={12.5} weight="bold" />
              Active days
            </span>
            <span className="font-semibold tabular-nums text-[#111412]">{activeDays} of 7</span>
          </div>
        </div>
      </section>

      {/* Right Lavender Bar Chart Card */}
      <section className="flex min-w-0 flex-1 flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#877D9B] to-[#9187A5] px-3.5 pb-2.5 pt-1.5 text-[#17151C] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
        <div className="mx-auto mb-1.5 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {/* Header Tabs + Date Range */}
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center rounded-[9px] bg-black/[0.1] p-[2.5px]">
            {(['tasks', 'focus'] as const).map((tab) => {
              const active = metric === tab
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setMetric(tab)}
                  className={`rounded-[7px] px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    active ? 'bg-black/[0.2] text-[#111015]' : 'text-[#17151C]/60 hover:text-[#17151C]'
                  }`}
                >
                  {tab}
                </button>
              )
            })}
          </div>
          <span className="text-[11px] font-medium tabular-nums text-[#17151C]/72">
            {fmtRange(rollingDays[0].date, rollingDays[6].date)}
          </span>
        </div>

        {/* Stacked 7-day Vertical Bar Chart */}
        <div className="mt-2 flex min-h-0 flex-1 items-end gap-2">
          <div className="grid h-[132px] flex-1 grid-cols-7 items-end gap-3 px-1">
            {rollingDays.map((day) => {
              const value = metric === 'tasks' ? day.completed : day.focusMins
              const cap = metric === 'tasks' ? day.planned : Math.max(45, day.focusMins)
              const capPct = cap > 0 ? Math.max(value > 0 || cap > 0 ? 10 : 0, Math.round((cap / yMax) * 100)) : 0
              const valPct = value > 0 ? Math.max(8, Math.round((value / yMax) * 100)) : 0
              const isSelected = selectedDayKey === day.key

              return (
                <button
                  key={day.key}
                  type="button"
                  onClick={() => setSelectedDayKey((cur) => (cur === day.key ? null : day.key))}
                  className="group flex h-full flex-col items-center justify-end gap-1 outline-none"
                >
                  <div className="relative flex h-[96px] w-full max-w-[34px] items-end justify-center">
                    {capPct > 0 && (
                      <div
                        className="absolute inset-x-0 bottom-0 rounded-[5px] bg-black/[0.16] transition-all duration-300"
                        style={{ height: `${capPct}%` }}
                      />
                    )}
                    {valPct > 0 && (
                      <div
                        className={`relative w-full rounded-[5px] transition-all duration-300 ${
                          isSelected ? 'bg-[#0F1115] ring-2 ring-black/25' : 'bg-[#191C22] group-hover:bg-[#101216]'
                        }`}
                        style={{ height: `${valPct}%` }}
                      />
                    )}
                  </div>
                  <div className="flex flex-col items-center leading-tight">
                    <span
                      className={`text-[10px] ${
                        isSelected ? 'font-bold text-[#111015]' : 'font-medium text-[#17151C]/65'
                      }`}
                    >
                      {day.weekday}
                    </span>
                    <span
                      className={`text-[10.5px] tabular-nums ${
                        isSelected ? 'font-bold text-[#111015]' : 'font-medium text-[#17151C]/75'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Right Y-axis ticks */}
          <div className="flex h-[132px] flex-col justify-between pb-[32px] text-right text-[9.5px] font-medium tabular-nums text-[#17151C]/60">
            {yTicks.map((t) => (
              <span key={t}>{metric === 'focus' && t >= 60 ? `${Math.round((t / 60) * 10) / 10}h` : t}</span>
            ))}
          </div>
        </div>

        {/* Chart Footer Legend + Selected Day Readout */}
        <div className="mt-1.5 flex shrink-0 items-center justify-between text-[10.5px] font-medium text-[#17151C]/75">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[8px] w-[8px] rounded-[2px] bg-[#191C22]" />
              {metric === 'tasks' ? 'Completed' : 'Focused'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[8px] w-[8px] rounded-[2px] bg-black/[0.2]" />
              {metric === 'tasks' ? 'Planned' : 'Target'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSelectedDayKey((cur) => (cur ? null : rollingDays[6].key))}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/[0.08]"
          >
            <span>
              {selectedDay
                ? metric === 'tasks'
                  ? `${selectedDay.weekday} ${selectedDay.dayNum}: ${selectedDay.completed}/${selectedDay.planned}`
                  : `${selectedDay.weekday} ${selectedDay.dayNum}: ${fmtFocusDuration(selectedDay.focusMins)}`
                : 'Select a day'}
            </span>
            <CaretDown size={10} weight="bold" />
          </button>
        </div>
      </section>
    </div>
  )
}
