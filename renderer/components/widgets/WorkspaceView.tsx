import React, { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowsDownUp,
  Bell,
  Briefcase,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  CaretUpDown,
  Check,
  Copy,
  DotsThree,
  Flag,
  GitBranch,
  House,
  List,
  NotePencil,
  Pause,
  PencilSimple,
  Play,
  Plus,
  SlidersHorizontal,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  Trash,
  VideoCamera,
  X,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { DotMatrixClock } from './DotMatrixClock'
import { ambientAudio } from '../../lib/ambientAudio'
import { addDays, toDateKey, type Task, type TaskPriority, type TaskStore } from '../../hooks/useTasks'
import type { Timer } from '../../hooks/useTimer'
import type { useFocusLog } from '../../hooks/useFocusLog'
import { useNotepad } from '../../hooks/useNotepad'
import { nextAt, type ReminderStore } from '../../hooks/useReminders'
import { time12 } from '../../lib/time'
import type { WorkspaceCardId } from './SettingsPanel'

export const DEFAULT_WORKSPACE_CARDS: WorkspaceCardId[] = ['tasks', 'focus', 'notepad', 'calendar']

const CARD_SINGLE_WIDTH: Record<WorkspaceCardId, number> = {
  tasks: 348,
  focus: 316,
  notepad: 316,
  calendar: 316,
}

export const workspaceWidth = (cards?: WorkspaceCardId[]) => {
  const active = cards && cards.length > 0 ? cards : DEFAULT_WORKSPACE_CARDS
  if (active.length >= 4) return CHROME_X + 784
  if (active.length === 3) return CHROME_X + 648
  if (active.length === 2) return CHROME_X + 604
  return CHROME_X + CARD_SINGLE_WIDTH[active[0]]
}

/** Four-card Workspace dimensions fitted inside Clipdesk's notch strip. */
export const WORKSPACE_WIDTH = CHROME_X + 784
export const WORKSPACE_HEIGHT = CHROME_Y + 276

const DURATION_PRESETS = [15, 25, 45, 60]
const PRIORITY_ORDER: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 }

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

const fmtDayPill = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

const fmtFullDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const fmtMmSs = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const joinButtonLabel = (url: string) => {
  const lower = url.toLowerCase()
  if (lower.includes('zoom.us')) return 'Join Zoom'
  if (lower.includes('meet.google')) return 'Join Meet'
  if (lower.includes('teams.')) return 'Join Teams'
  return 'Join'
}

const fmtEventDuration = (minutes: number) => {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} hr`
  if (minutes > 60) return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
  return `${minutes} min`
}

const mondayOfWeek = (base: Date): Date => {
  const day = base.getDay() // 0 = Sun, 1 = Mon...
  const diff = day === 0 ? -6 : 1 - day
  return addDays(base, diff)
}

const parseReminderTimestamp = (baseDate: Date, label: string): number => {
  const match = label.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i)
  if (!match) return Number.MAX_SAFE_INTEGER - 1
  let h = Number(match[1])
  const m = Number(match[2] ?? '0')
  const mer = match[3]?.toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), h, m, 0, 0).getTime()
}

interface WorkspaceViewProps {
  tasks: TaskStore
  timer: Timer
  minutes: number
  onMinutes: (m: number) => void
  timerSound: boolean
  onTimerSound: (on: boolean) => void
  log: ReturnType<typeof useFocusLog>
  reminders: ReminderStore
  visibleCards?: WorkspaceCardId[]
}

export const WorkspaceView: React.FC<WorkspaceViewProps> = ({
  tasks,
  timer,
  minutes,
  onMinutes,
  timerSound,
  onTimerSound,
  log,
  reminders,
  visibleCards,
}) => {
  const activeCards = visibleCards && visibleCards.length > 0 ? visibleCards : DEFAULT_WORKSPACE_CARDS
  const showTasks = activeCards.includes('tasks')
  const showFocus = activeCards.includes('focus')
  const showNotepad = activeCards.includes('notepad')
  const showCalendar = activeCards.includes('calendar')
  const count = [showTasks, showFocus, showNotepad, showCalendar].filter(Boolean).length

  const containerClass =
    count === 3
      ? 'grid h-full grid-cols-3 grid-rows-[minmax(0,1fr)] gap-2'
      : count === 2
        ? 'grid h-full grid-cols-2 grid-rows-[minmax(0,1fr)] gap-2'
        : count === 1
          ? 'flex h-full justify-center'
          : 'flex h-full gap-2'

  const equalOrFixed = (fixedWidthClass: string) =>
    count === 3 || count === 2 || count === 1 ? 'min-w-0 min-h-0 h-full w-full' : fixedWidthClass
  const today = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }, [])

  const [dayOffset, setDayOffset] = useState(0)
  const selectedDate = useMemo(() => addDays(today, dayOffset), [today, dayOffset])
  const selectedKey = toDateKey(selectedDate)
  const todayKey = toDateKey(today)

  // Card 1: Tasks state
  const [taskTab, setTaskTab] = useState<'todo' | 'done'>('todo')
  const [sortMode, setSortMode] = useState<'default' | 'priority' | 'alpha'>('default')
  const [newTaskDraft, setNewTaskDraft] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [menuTaskId, setMenuTaskId] = useState<string | null>(null)

  // Card 2: Focus Timer state
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null)
  const [taskPickerOpen, setTaskPickerOpen] = useState(false)
  const [timePickerOpen, setTimePickerOpen] = useState(false)
  const wasFinishedRef = useRef(timer.finished)

  // Card 3: Notepad state
  const notepad = useNotepad()
  const [copiedNote, setCopiedNote] = useState(false)
  const copiedNoteTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(copiedNoteTimerRef.current), [])

  // Card 4: Reminders & events composer state
  const [addingReminder, setAddingReminder] = useState(false)
  const [remTitle, setRemTitle] = useState('')
  const [remMeetingUrl, setRemMeetingUrl] = useState('')
  const [remDurationMin, setRemDurationMin] = useState<number | null>(null)
  const [calMenuOpen, setCalMenuOpen] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [remTime, setRemTime] = useState(() => {
    const d = new Date(Date.now() + 30 * 60_000)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  })

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 20_000)
    return () => clearInterval(id)
  }, [])

  // Play optional gentle chime when timer finishes
  useEffect(() => {
    if (timer.finished && !wasFinishedRef.current && timerSound) {
      ambientAudio.playChime()
    }
    wasFinishedRef.current = timer.finished
  }, [timer.finished, timerSound])

  // Visible tasks for chosen day (show today + Inbox unscheduled items on Today so nothing is lost)
  const dayTasks = useMemo(
    () =>
      tasks.tasks.filter((t) =>
        selectedKey === todayKey ? !t.dueDate || t.dueDate === todayKey : t.dueDate === selectedKey,
      ),
    [tasks.tasks, selectedKey, todayKey],
  )

  const openDayTasks = useMemo(() => {
    const open = dayTasks.filter((t) => !t.done)
    if (sortMode === 'priority') {
      return [...open].sort(
        (a, b) => (PRIORITY_ORDER[a.priority ?? 'low'] ?? 3) - (PRIORITY_ORDER[b.priority ?? 'low'] ?? 3),
      )
    }
    if (sortMode === 'alpha') {
      return [...open].sort((a, b) => a.label.localeCompare(b.label))
    }
    return open
  }, [dayTasks, sortMode])

  const doneDayTasks = useMemo(() => dayTasks.filter((t) => t.done), [dayTasks])
  const visibleTasks = taskTab === 'todo' ? openDayTasks : doneDayTasks

  const activeFocusTask = useMemo(
    () => (focusedTaskId ? tasks.tasks.find((t) => t.id === focusedTaskId && !t.done) ?? null : null),
    [tasks.tasks, focusedTaskId],
  )

  const focusMenuTasks = useMemo(() => {
    const rest = tasks.tasks.filter((t) => !t.done && !openDayTasks.some((d) => d.id === t.id))
    return [...openDayTasks, ...rest]
  }, [tasks.tasks, openDayTasks])

  const startFocusOn = (task: Task | null) => {
    if (task) setFocusedTaskId(task.id)
    const secs = (task?.estimateMin ?? minutes) * 60
    timer.reset()
    timer.start(secs)
  }

  const submitNewTask = () => {
    const trimmed = newTaskDraft.trim()
    if (!trimmed) return
    tasks.add(trimmed, { dueDate: selectedKey })
    setNewTaskDraft('')
  }

  // Notepad word counter
  const wordCount = useMemo(() => {
    const trimmed = notepad.text.trim()
    return trimmed ? trimmed.split(/\s+/).length : 0
  }, [notepad.text])

  // Week calendar strip (Mon..Sun containing selectedDate)
  const weekDays = useMemo(() => {
    const start = mondayOfWeek(selectedDate)
    return Array.from({ length: 7 }, (_, i) => addDays(start, i))
  }, [selectedDate])

  // Reminders, calendar events & time-tagged tasks for selectedDate
  const dayAgenda = useMemo(() => {
    const remItems = reminders.reminders
      .filter((r) => toDateKey(new Date(r.at)) === selectedKey)
      .map((r) => {
        const diffMin = Math.max(0, Math.ceil((r.at - nowMs) / 60_000))
        const rawDiff = Math.round((r.at - nowMs) / 60_000)
        const soonLabel =
          r.meetingUrl && rawDiff >= -5 && rawDiff <= 180
            ? rawDiff <= 0
              ? 'Starting now'
              : diffMin < 60
                ? `In ${diffMin} min`
                : `In ${Math.floor(diffMin / 60)}h ${diffMin % 60}m`
            : null
        const isEvent = r.kind === 'event' || Boolean(r.durationMin) || Boolean(r.meetingUrl)
        const { clock, meridiem } = time12(new Date(r.at))
        const durationText = r.durationMin ? fmtEventDuration(r.durationMin) : null
        const cat = r.category || (isEvent ? 'Work' : null)
        const baseSubtitle = [cat, durationText].filter(Boolean).join(' · ') || 'Reminder'
        return {
          id: `rem:${r.id}`,
          remId: r.id,
          clock,
          meridiem,
          at: r.at,
          title: r.message || 'Reminder',
          subtitle: soonLabel ? `${soonLabel}${r.category ? ` · ${r.category}` : ' · Work'}` : baseSubtitle,
          meetingUrl: r.meetingUrl,
          featured: Boolean(r.meetingUrl && rawDiff >= -10 && rawDiff <= 360),
          isEvent,
          kind: 'reminder' as const,
        }
      })

    const taskRemItems = dayTasks
      .filter((t) => !t.done && Boolean(t.reminderTime))
      .map((t) => {
        const ts = parseReminderTimestamp(selectedDate, t.reminderTime!)
        const { clock, meridiem } = time12(new Date(ts))
        return {
          id: `task:${t.id}`,
          taskId: t.id,
          clock,
          meridiem,
          at: ts,
          title: t.label,
          subtitle: t.category || 'Reminder',
          meetingUrl: undefined as string | undefined,
          featured: false,
          isEvent: false,
          kind: 'task' as const,
        }
      })

    return [...remItems, ...taskRemItems].sort((a, b) => a.at - b.at)
  }, [reminders.reminders, dayTasks, selectedKey, selectedDate, nowMs])

  const submitReminder = () => {
    const trimmed = remTitle.trim()
    if (!trimmed) return
    const targetDate = new Date(selectedDate)
    const [hh, mm] = remTime.split(':').map(Number)
    if (Number.isFinite(hh) && Number.isFinite(mm)) {
      targetDate.setHours(hh, mm, 0, 0)
    }
    const at = targetDate.getTime() <= Date.now() && selectedKey === todayKey ? nextAt(remTime) : targetDate.getTime()
    const cleanUrl = remMeetingUrl.trim()
    const normalizedUrl = cleanUrl
      ? (/^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`)
      : undefined
    const isEvent = Boolean(normalizedUrl || remDurationMin)
    reminders.add(at, trimmed, {
      ...(normalizedUrl ? { meetingUrl: normalizedUrl } : {}),
      ...(isEvent ? { category: 'Work', kind: 'event' } : { kind: 'reminder' }),
      ...(remDurationMin ? { durationMin: remDurationMin } : {}),
    })
    setRemTitle('')
    setRemMeetingUrl('')
    setRemDurationMin(null)
    setAddingReminder(false)
  }

  const paused = !timer.isRunning && timer.remainingMs > 0 && !timer.finished
  const clockStr = timer.isRunning || paused ? fmtMmSs(timer.remainingMs) : `${String(minutes).padStart(2, '0')}:00`
  const progress = timer.durationMs > 0 ? Math.min(1, Math.max(0, 1 - timer.remainingMs / timer.durationMs)) : 0
  const todayFocusedMin = log.today.minutes

  return (
    <div
      className={containerClass}
      onClick={(e) => {
        stop(e)
        setMenuTaskId(null)
        setTaskPickerOpen(false)
        setTimePickerOpen(false)
        setCalMenuOpen(false)
      }}
    >
      {/* CARD 1: Today's Tasks (Sage Paper #889F8E) */}
      {showTasks && (
      <section className={`flex min-h-0 min-w-0 h-full flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#879E8D] to-[#90A796] px-3 pb-2.5 pt-1.5 text-[#141715] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${count === 4 ? 'flex-[1.55]' : 'w-full'}`}>
        <div className="mx-auto mb-1 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {/* Header */}
        <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1">
          <h2 className="whitespace-nowrap text-[12px] font-semibold tracking-[-0.015em] text-[#121513]">
            {dayOffset === 0 ? "Today's tasks" : dayOffset === 1 ? "Tomorrow's tasks" : `${fmtDayPill(selectedDate)} tasks`}
          </h2>
          <div className="flex shrink-0 items-center gap-0.5 text-[#141715]/75">
            <Sun size={12} weight="duotone" className="mr-0.5 text-[#141715]/60" />
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setDayOffset((d) => d - 1)}
              className="grid h-[18px] w-[14px] place-items-center rounded hover:bg-black/10"
            >
              <CaretLeft size={10} weight="bold" />
            </button>
            <button
              type="button"
              aria-label="Jump to today"
              onClick={() => setDayOffset(0)}
              className="flex items-center gap-1 rounded-[6px] border border-black/10 bg-black/[0.06] px-1.5 py-[2px] text-[10px] font-medium hover:bg-black/[0.11]"
            >
              <CalendarBlank size={10} weight="bold" />
              <span>{fmtDayPill(selectedDate)}</span>
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setDayOffset((d) => d + 1)}
              className="grid h-[18px] w-[14px] place-items-center rounded hover:bg-black/10"
            >
              <CaretRight size={10} weight="bold" />
            </button>
          </div>
        </div>

        {/* To do / Completed segmented filter */}
        <div className="mb-1.5 flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTaskTab('todo')}
            className={`rounded-[7px] px-2 py-[3px] text-[10.5px] font-semibold transition-colors ${
              taskTab === 'todo' ? 'bg-black/[0.12] text-[#111412]' : 'text-[#141715]/55 hover:text-[#141715]'
            }`}
          >
            To do <span className="ml-0.5 opacity-65 tabular-nums">{openDayTasks.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setTaskTab('done')}
            className={`rounded-[7px] px-2 py-[3px] text-[10.5px] font-semibold transition-colors ${
              taskTab === 'done' ? 'bg-black/[0.12] text-[#111412]' : 'text-[#141715]/55 hover:text-[#141715]'
            }`}
          >
            Completed <span className="ml-0.5 opacity-65 tabular-nums">{doneDayTasks.length}</span>
          </button>
        </div>

        {/* Scrollable Task List */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleTasks.map((task) => {
            const isEditing = editingTaskId === task.id
            const subtasks = task.subtasks ?? []
            const subDone = subtasks.filter((s) => s.done).length
            const hasMeta =
              Boolean(task.focusedMin) ||
              Boolean(task.priority) ||
              Boolean(task.category) ||
              Boolean(task.reminderTime) ||
              subtasks.length > 0

            return (
              <div
                key={task.id}
                className="group relative border-b border-dashed border-black/[0.16] py-[7px] last:border-b-0"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <button
                      type="button"
                      aria-label={task.done ? 'Mark incomplete' : 'Complete task'}
                      onClick={() => tasks.toggle(task.id)}
                      className={`mt-[1.5px] grid h-[14px] w-[14px] shrink-0 place-items-center rounded-full border transition-colors ${
                        task.done
                          ? 'border-[#141715] bg-[#141715] text-[#90A796]'
                          : 'border-[#141715]/60 hover:border-[#141715]'
                      }`}
                    >
                      {task.done && <Check size={8.5} weight="bold" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          onBlur={() => {
                            if (editLabel.trim()) tasks.update(task.id, { label: editLabel.trim() })
                            setEditingTaskId(null)
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editLabel.trim()) tasks.update(task.id, { label: editLabel.trim() })
                              setEditingTaskId(null)
                            } else if (e.key === 'Escape') {
                              setEditingTaskId(null)
                            }
                          }}
                          className="w-full rounded bg-black/[0.08] px-1.5 py-0.5 text-[11.5px] font-medium text-[#121513] outline-none"
                        />
                      ) : (
                        <div
                          onClick={() => tasks.toggle(task.id)}
                          className={`cursor-pointer truncate text-[12px] font-medium leading-snug ${
                            task.done ? 'line-through text-[#141715]/45' : 'text-[#121513]'
                          }`}
                        >
                          {task.label}
                        </div>
                      )}

                      {hasMeta && (
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[9.5px] font-medium text-[#141715]/65">
                          {task.focusedMin ? <span>Focused · {task.focusedMin} min</span> : null}
                          {task.priority && (
                            <span className="inline-flex items-center gap-0.5 capitalize">
                              <Flag size={9} weight="fill" />
                              {task.priority}
                            </span>
                          )}
                          {task.category && (
                            <span className="inline-flex items-center gap-0.5">
                              {task.category.toLowerCase() === 'home' ? (
                                <House size={9.5} weight="duotone" />
                              ) : (
                                <Briefcase size={9.5} weight="duotone" />
                              )}
                              {task.category}
                            </span>
                          )}
                          {task.reminderTime && (
                            <span className="inline-flex items-center gap-0.5">
                              <Bell size={9.5} weight="duotone" />
                              {task.reminderTime}
                            </span>
                          )}
                          {subtasks.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 tabular-nums">
                              <GitBranch size={9.5} />
                              {subDone}/{subtasks.length}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Row Actions (Focus Play, Edit, More menu) */}
                  <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                    {!task.done && (
                      <button
                        type="button"
                        aria-label={`Focus on ${task.label}`}
                        title="Start focus timer on this task"
                        onClick={() => startFocusOn(task)}
                        className="grid h-[18px] w-[18px] place-items-center rounded hover:bg-black/10"
                      >
                        <Play size={10} weight="fill" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Edit ${task.label}`}
                      title="Edit task"
                      onClick={() => {
                        setEditingTaskId(task.id)
                        setEditLabel(task.label)
                      }}
                      className="grid h-[18px] w-[18px] place-items-center rounded hover:bg-black/10"
                    >
                      <PencilSimple size={10.5} weight="bold" />
                    </button>
                    <button
                      type="button"
                      aria-label={`More options for ${task.label}`}
                      onClick={(e) => {
                        stop(e)
                        setMenuTaskId((cur) => (cur === task.id ? null : task.id))
                      }}
                      className="grid h-[18px] w-[18px] place-items-center rounded hover:bg-black/10"
                    >
                      <DotsThree size={12} weight="bold" />
                    </button>
                  </div>
                </div>

                {menuTaskId === task.id && (
                  <div
                    data-notch-part
                    onClick={stop}
                    className="absolute right-0 top-[26px] z-30 w-[142px] rounded-[9px] border border-white/12 bg-[#161618] p-1 text-white shadow-xl"
                  >
                    {(['high', 'medium', 'low'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          tasks.update(task.id, { priority: task.priority === p ? undefined : p })
                          setMenuTaskId(null)
                        }}
                        className="flex w-full items-center justify-between rounded-[6px] px-2 py-1 text-left text-[10.5px] capitalize text-white/85 hover:bg-white/[0.1]"
                      >
                        <span>Priority: {p}</span>
                        {task.priority === p && <Check size={10} weight="bold" />}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        tasks.update(task.id, {
                          category: task.category === 'Work' ? 'Home' : task.category === 'Home' ? undefined : 'Work',
                        })
                        setMenuTaskId(null)
                      }}
                      className="flex w-full items-center justify-between rounded-[6px] px-2 py-1 text-left text-[10.5px] text-white/85 hover:bg-white/[0.1]"
                    >
                      <span>Tag: {task.category ?? 'None'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        tasks.remove(task.id)
                        setMenuTaskId(null)
                      }}
                      className="mt-0.5 flex w-full items-center gap-1.5 rounded-[6px] border-t border-white/[0.08] px-2 py-1 text-left text-[10.5px] text-[#FF6961] hover:bg-[#FF453A]/15"
                    >
                      <Trash size={10.5} />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            )
          })}

          {visibleTasks.length === 0 && (
            <div className="flex h-full min-h-[110px] items-center justify-center text-center text-[11px] font-medium text-[#141715]/48">
              {taskTab === 'todo' ? 'No tasks for this day add one below' : 'No completed tasks yet'}
            </div>
          )}
        </div>

        {/* Bottom Add Task + Sort */}
        <div className="mt-2 flex shrink-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-[8px] border border-black/[0.06] bg-black/[0.08] px-2.5 py-[5px] transition-colors focus-within:border-black/20 focus-within:bg-black/[0.11]">
            <Plus size={11.5} weight="bold" className="shrink-0 text-[#141715]/55" />
            <input
              type="text"
              value={newTaskDraft}
              maxLength={200}
              placeholder="Add a task..."
              onChange={(e) => setNewTaskDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submitNewTask()
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#121513] outline-none placeholder:text-[#141715]/50"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              setSortMode((m) => (m === 'default' ? 'priority' : m === 'priority' ? 'alpha' : 'default'))
            }
            title={`Sort: ${sortMode}`}
            className={`flex h-[26px] shrink-0 items-center gap-1 rounded-[8px] px-2 text-[10.5px] font-medium transition-colors ${
              sortMode === 'default'
                ? 'text-[#141715]/70 hover:bg-black/[0.08]'
                : 'bg-black/[0.12] font-semibold text-[#111412]'
            }`}
          >
            <ArrowsDownUp size={11} weight="bold" />
            <span>{sortMode === 'default' ? 'Sort' : sortMode === 'priority' ? 'Priority' : 'A-Z'}</span>
          </button>
        </div>
      </section>
      )}

      {/* CARD 2: Dot-Matrix Focus Timer (Lavender Paper #897F9C) */}
      {showFocus && (
      <section className={`relative flex flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#877D9B] to-[#9187A5] px-2.5 pb-2 pt-1.5 text-[#17151C] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${equalOrFixed('w-[158px] shrink-0')}`}>
        <div className="mx-auto mb-1.5 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {/* Linked Task Dropdown */}
        <div className="relative shrink-0">
          <button
            type="button"
            aria-expanded={taskPickerOpen}
            aria-haspopup="listbox"
            onClick={(e) => {
              stop(e)
              setTimePickerOpen(false)
              setTaskPickerOpen((o) => !o)
            }}
            className="flex w-full items-center justify-between gap-1.5 rounded-[8px] border border-black/[0.07] bg-black/[0.09] px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#17151C] transition-colors hover:bg-black/[0.13]"
          >
            <span className="truncate">{activeFocusTask?.label ?? 'Focus session'}</span>
            <CaretUpDown size={11} weight="bold" className="shrink-0 opacity-65" />
          </button>

          <AnimatePresence>
            {taskPickerOpen && (
              <motion.div
                data-notch-part
                role="listbox"
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -3, scale: 0.97 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                onClick={stop}
                className="absolute inset-x-0 top-[32px] z-30 max-h-[156px] overflow-y-auto rounded-[10px] border border-white/12 bg-[#161618] p-1 text-white shadow-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={!activeFocusTask}
                  onClick={() => {
                    setFocusedTaskId(null)
                    setTaskPickerOpen(false)
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[10.5px] font-medium text-white/90 transition-colors hover:bg-white/[0.1]"
                >
                  <span className="truncate">Focus session</span>
                  {!activeFocusTask && <Check size={10} weight="bold" className="shrink-0 text-[#86EFAC]" />}
                </button>

                {focusMenuTasks.length > 0 ? (
                  <div className="mt-0.5 border-t border-white/[0.08] pt-0.5">
                    {focusMenuTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="option"
                        aria-selected={activeFocusTask?.id === t.id}
                        onClick={() => {
                          setFocusedTaskId(t.id)
                          setTaskPickerOpen(false)
                        }}
                        className="flex w-full items-center justify-between gap-1.5 rounded-[6px] px-2 py-1 text-left text-[10.5px] text-white/85 transition-colors hover:bg-white/[0.1]"
                      >
                        <span className="truncate">{t.label}</span>
                        {activeFocusTask?.id === t.id && (
                          <Check size={10} weight="bold" className="shrink-0 text-[#86EFAC]" />
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mt-0.5 border-t border-white/[0.08] px-2 py-1.5 text-[10px] text-white/45">
                    Add a task on the left to link it
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Center Dot Matrix Countdown */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2">
          <DotMatrixClock value={clockStr} />
          <div className="text-center">
            <div className="text-[10.5px] font-medium text-[#17151C]/65">
              {timer.isRunning
                ? 'Focusing'
                : paused
                  ? 'Paused'
                  : todayFocusedMin > 0
                    ? `${todayFocusedMin}m today`
                    : 'Ready'}
            </div>
          </div>
          <div className="h-[2.5px] w-[108px] overflow-hidden rounded-full bg-black/[0.12]">
            <div
              className="h-full rounded-full bg-[#17151C]/65 transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        {/* Primary Timer Controls */}
        <div className="shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (timer.isRunning) timer.stop()
                else if (paused) timer.start(timer.remainingMs / 1000)
                else timer.start(minutes * 60)
              }}
              className="flex h-[32px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-black/[0.34] px-3 text-[11.5px] font-semibold text-white shadow-xs transition-colors hover:bg-black/[0.46]"
            >
              {timer.isRunning ? <Pause size={11} weight="fill" /> : <Play size={11} weight="fill" />}
              <span>{timer.isRunning ? 'Pause' : paused ? 'Resume' : 'Start'}</span>
            </button>

            <button
              type="button"
              aria-label="Complete focus session"
              title={activeFocusTask ? `Complete "${activeFocusTask.label}"` : 'Reset timer'}
              onClick={() => {
                if (activeFocusTask && (timer.isRunning || paused)) {
                  const spentMin = Math.max(1, Math.round((timer.durationMs - timer.remainingMs) / 60_000))
                  tasks.update(activeFocusTask.id, {
                    done: true,
                    focusedMin: (activeFocusTask.focusedMin ?? 0) + spentMin,
                  })
                } else if (activeFocusTask) {
                  tasks.toggle(activeFocusTask.id)
                }
                timer.reset()
              }}
              className="grid h-[32px] w-[32px] shrink-0 place-items-center rounded-full bg-black/[0.22] text-white transition-colors hover:bg-black/[0.35]"
            >
              <Check size={13} weight="bold" />
            </button>
          </div>

          <div className="relative mt-2 flex items-center justify-center gap-3 text-[10.5px] font-medium text-[#17151C]/72">
            <button
              type="button"
              onClick={(e) => {
                stop(e)
                setTaskPickerOpen(false)
                setTimePickerOpen((o) => !o)
              }}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-black/[0.08]"
            >
              <SlidersHorizontal size={11} weight="bold" />
              <span>Set time</span>
            </button>
            <button
              type="button"
              aria-label={timerSound ? 'Mute completion chime' : 'Unmute completion chime'}
              onClick={() => onTimerSound(!timerSound)}
              className="grid h-[20px] w-[20px] place-items-center rounded hover:bg-black/[0.08]"
            >
              {timerSound ? <SpeakerHigh size={11.5} weight="bold" /> : <SpeakerSlash size={11.5} weight="bold" />}
            </button>

            <AnimatePresence>
              {timePickerOpen && (
                <motion.div
                  data-notch-part
                  initial={{ opacity: 0, y: 4, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 3, scale: 0.96 }}
                  transition={{ duration: 0.12, ease: 'easeOut' }}
                  onClick={stop}
                  className="absolute bottom-[26px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-[9px] border border-white/12 bg-[#161618] p-1 text-white shadow-xl"
                >
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onMinutes(preset)
                        if (!timer.isRunning) timer.reset()
                        setTimePickerOpen(false)
                      }}
                      className={`rounded-[6px] px-2 py-1 text-[10.5px] font-semibold tabular-nums transition-colors ${
                        minutes === preset ? 'bg-white text-black' : 'text-white/80 hover:bg-white/10'
                      }`}
                    >
                      {preset}m
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>
      )}

      {/* CARD 3: Notepad (Warm Olive-Yellow Paper #969666) */}
      {showNotepad && (
      <section className={`flex flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#949463] to-[#9E9E6B] px-2.5 pb-2 pt-1.5 text-[#171712] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${equalOrFixed('w-[136px] shrink-0')}`}>
        <div className="mx-auto mb-1 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        <div className="mb-1 flex shrink-0 items-center gap-1.5">
          <NotePencil size={13} weight="duotone" className="shrink-0 text-[#171712]/80" />
          <h2 className="truncate text-[12.5px] font-semibold tracking-[-0.01em]">Notepad</h2>
        </div>

        <div className="mb-1.5 shrink-0 text-[10px] font-medium text-[#171712]/58">{fmtFullDate(selectedDate)}</div>

        <textarea
          value={notepad.text}
          onChange={(e) => notepad.setText(e.target.value)}
          placeholder="Write quick thoughts, meeting notes, or ideas…"
          className="min-h-0 flex-1 resize-none bg-transparent text-[11px] font-medium leading-[1.45] text-[#171712] outline-none placeholder:text-[#171712]/40 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        />

        <div className="mt-1.5 flex shrink-0 items-center justify-between gap-1.5 text-[10px] font-medium text-[#171712]/65">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <List size={11} weight="bold" />
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
          </span>

          <button
            type="button"
            aria-label="Copy notes"
            title={notepad.text.trim() ? 'Copy notepad text' : 'Write a note to copy'}
            disabled={!notepad.text.trim()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              stop(e)
              const text = notepad.text
              if (!text.trim()) return
              try {
                void navigator.clipboard?.writeText(text).catch(() => undefined)
              } catch {}
              void window.bridge?.invoke<boolean>('files:copy', { kind: 'text', text }).catch(() => false)
              setCopiedNote(true)
              clearTimeout(copiedNoteTimerRef.current)
              copiedNoteTimerRef.current = setTimeout(() => setCopiedNote(false), 1400)
            }}
            className={`inline-flex h-[20px] items-center justify-center rounded px-1 transition-colors ${
              copiedNote
                ? 'bg-[#171712] text-[#EFE7AD]'
                : notepad.text.trim()
                  ? 'hover:bg-black/12 text-[#171712]/80 hover:text-[#171712]'
                  : 'opacity-35 cursor-default'
            }`}
          >
            {copiedNote ? (
              <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold">
                <Check size={10} weight="bold" />
                Copied
              </span>
            ) : (
              <Copy size={11.5} weight="bold" />
            )}
          </button>
        </div>
      </section>
      )}

      {/* CARD 4: Calendar Strip & Schedule / Reminders (Dusty Slate-Blue Paper #8191A0) */}
      {showCalendar && (
      <section className={`relative flex flex-col rounded-[14px] border border-black/15 bg-gradient-to-b from-[#7E8F9E] to-[#899AA9] px-2.5 pb-2 pt-1.5 text-[#13171B] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] ${equalOrFixed('w-[218px] shrink-0')}`}>
        <div className="mx-auto mb-1 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {/* Interactive M..S 7-day strip */}
        <div className="mb-1.5 grid shrink-0 grid-cols-7 gap-0.5 text-center">
          {weekDays.map((day) => {
            const key = toDateKey(day)
            const active = key === selectedKey
            const letter = day.toLocaleDateString('en-US', { weekday: 'narrow' })
            const hasActivity =
              reminders.reminders.some((r) => toDateKey(new Date(r.at)) === key) ||
              tasks.tasks.some((t) => !t.done && t.dueDate === key)

            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  const diff = Math.round((day.getTime() - today.getTime()) / 86_400_000)
                  setDayOffset(diff)
                }}
                className="flex flex-col items-center gap-0.5"
              >
                <span className="text-[9px] font-semibold text-[#13171B]/52">{letter}</span>
                <span
                  className={`grid h-[20px] w-[20px] place-items-center rounded-full text-[10.5px] font-bold tabular-nums transition-colors ${
                    active ? 'bg-[#14171B] text-white' : 'text-[#13171B]/82 hover:bg-black/10'
                  }`}
                >
                  {day.getDate()}
                </span>
                <span
                  className={`h-[3px] w-[3px] rounded-full ${hasActivity ? 'bg-[#14171B]/68' : 'bg-transparent'}`}
                />
              </button>
            )
          })}
        </div>

        {/* Reminders & Scheduled Agenda List */}
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {dayAgenda.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <div className="mt-1 flex w-[30px] shrink-0 flex-col items-end leading-[1.15] tabular-nums">
                <span className="text-[10px] font-semibold text-[#13171B]/68">{item.clock}</span>
                <span className="text-[7.5px] font-semibold uppercase text-[#13171B]/45">{item.meridiem}</span>
              </div>
              {item.kind === 'reminder' && item.featured && item.meetingUrl ? (
                <div className="group relative min-w-0 flex-1 rounded-[10px] bg-[#14171B] px-2.5 py-1.5 text-white shadow-[0_6px_14px_-6px_rgba(0,0,0,0.45)]">
                  <button
                    type="button"
                    aria-label={`Dismiss ${item.title}`}
                    onClick={() => reminders.remove(item.remId)}
                    className="absolute right-2 top-1.5 grid h-[14px] w-[14px] place-items-center rounded-full text-white/40 opacity-0 transition-opacity hover:bg-white/10 hover:text-white group-hover:opacity-100"
                  >
                    <X size={9} weight="bold" />
                  </button>
                  <div className="truncate pr-4 text-[11px] font-semibold leading-tight text-white">
                    {item.title}
                  </div>
                  <div className="mt-0.5 truncate text-[9px] font-medium text-white/55">{item.subtitle}</div>
                  <button
                    type="button"
                    onClick={() => void window.bridge?.invoke('files:open-url', item.meetingUrl)}
                    className="mt-1.5 inline-flex h-[20px] max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-white/[0.1] bg-white/[0.14] px-2.5 text-[9.5px] font-semibold text-white transition-colors hover:bg-white/[0.22]"
                  >
                    <VideoCamera size={9.5} weight="fill" className="shrink-0 text-white/90" />
                    <span>{joinButtonLabel(item.meetingUrl)}</span>
                  </button>
                </div>
              ) : (
                <div className="group flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-[10px] border border-black/[0.04] bg-black/[0.085] px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold leading-tight text-[#13171B]">
                      {item.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9px] font-medium text-[#13171B]/58">
                      <span>{item.subtitle}</span>
                      {item.meetingUrl && (
                        <button
                          type="button"
                          onClick={() => void window.bridge?.invoke('files:open-url', item.meetingUrl)}
                          className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-[#111418] underline decoration-black/30 hover:decoration-black"
                        >
                          <VideoCamera size={8.5} weight="fill" />
                          <span>{joinButtonLabel(item.meetingUrl)}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {item.kind === 'reminder' && item.isEvent ? (
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() => reminders.remove(item.remId)}
                      className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full text-[#13171B]/45 opacity-0 transition-opacity hover:bg-black/15 hover:text-[#13171B] group-hover:opacity-100"
                    >
                      <X size={9} weight="bold" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Dismiss ${item.title}`}
                      onClick={() => {
                        if (item.kind === 'reminder') reminders.remove(item.remId)
                        else tasks.toggle(item.taskId)
                      }}
                      className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full border-[1.35px] border-[#13171B]/45 transition-colors hover:bg-black/15"
                    />
                  )}
                </div>
              )}
            </div>
          ))}

          {dayAgenda.length === 0 && !addingReminder && (
            <div className="flex h-full min-h-[100px] items-center justify-center text-center text-[10.5px] font-medium text-[#13171B]/48">
              Nothing scheduled
            </div>
          )}
        </div>

        {/* Bottom Add Reminder / Event Pill */}
        {addingReminder ? (
          <div className="mt-1.5 flex shrink-0 flex-col gap-1 rounded-[9px] border border-black/15 bg-black/[0.1] p-1.5">
            <input
              type="text"
              autoFocus
              value={remTitle}
              placeholder="Title or meeting…"
              onChange={(e) => setRemTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submitReminder()
                } else if (e.key === 'Escape') {
                  setAddingReminder(false)
                }
              }}
              className="w-full bg-transparent text-[10.5px] font-medium text-[#13171B] outline-none placeholder:text-[#13171B]/45"
            />
            <input
              type="text"
              value={remMeetingUrl}
              placeholder="Meeting link (optional)"
              onChange={(e) => setRemMeetingUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submitReminder()
                } else if (e.key === 'Escape') {
                  setAddingReminder(false)
                }
              }}
              className="w-full rounded bg-black/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium text-[#13171B] outline-none placeholder:text-[#13171B]/42"
            />
            <div className="flex items-center gap-1">
              {[null, 15, 30, 60].map((d) => {
                const active = remDurationMin === d
                return (
                  <button
                    key={d ?? 'rem'}
                    type="button"
                    onClick={() => setRemDurationMin(d)}
                    className={`rounded px-1.5 py-0.5 text-[9px] font-semibold transition-colors ${
                      active ? 'bg-[#13171B] text-white' : 'bg-black/[0.08] text-[#13171B]/70 hover:bg-black/[0.14]'
                    }`}
                  >
                    {d === null ? 'Reminder' : d === 60 ? '1h' : `${d}m`}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center justify-between gap-1">
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="min-w-0 flex-1 rounded bg-black/[0.08] px-1 py-0.5 text-[10px] font-semibold text-[#13171B] outline-none"
              />
              <button
                type="button"
                onClick={submitReminder}
                className="rounded-[6px] bg-[#13171B] px-2 py-0.5 text-[10px] font-semibold text-white"
              >
                Add
              </button>
              <button
                type="button"
                aria-label="Cancel reminder"
                onClick={() => setAddingReminder(false)}
                className="grid h-[18px] w-[18px] place-items-center rounded hover:bg-black/10"
              >
                <X size={10} weight="bold" />
              </button>
            </div>
          </div>
        ) : (
          <div className="relative mt-1.5 flex shrink-0 items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCalMenuOpen(false)
                setAddingReminder(true)
              }}
              className="flex h-[26px] flex-1 items-center justify-center gap-1 rounded-full bg-black/[0.14] px-2.5 text-[10.5px] font-semibold text-[#13171B]/85 transition-colors hover:bg-black/[0.22]"
            >
              <Plus size={10.5} weight="bold" />
              <span>Add reminder</span>
            </button>
            <button
              type="button"
              aria-label="Calendar options"
              onClick={(e) => {
                stop(e)
                setCalMenuOpen((o) => !o)
              }}
              className="grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full text-[#13171B]/65 hover:bg-black/10"
            >
              <DotsThree size={13} weight="bold" />
            </button>

            {calMenuOpen && (
              <div
                data-notch-part
                onClick={stop}
                className="absolute bottom-[30px] right-0 z-30 w-[142px] rounded-[9px] border border-white/12 bg-[#161618] p-1 text-white shadow-xl"
              >
                <button
                  type="button"
                  onClick={() => {
                    setCalMenuOpen(false)
                    setRemDurationMin(30)
                    setAddingReminder(true)
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[6px] px-2 py-1 text-left text-[10.5px] text-white/85 hover:bg-white/[0.1]"
                >
                  <VideoCamera size={11} weight="bold" />
                  <span>Add meeting</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalMenuOpen(false)
                    setRemDurationMin(null)
                    setAddingReminder(true)
                  }}
                  className="flex w-full items-center gap-1.5 rounded-[6px] px-2 py-1 text-left text-[10.5px] text-white/85 hover:bg-white/[0.1]"
                >
                  <Bell size={11} weight="bold" />
                  <span>Add reminder</span>
                </button>
                {reminders.reminders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      reminders.reminders.forEach((r) => reminders.remove(r.id))
                      setCalMenuOpen(false)
                    }}
                    className="mt-0.5 flex w-full items-center gap-1.5 rounded-[6px] border-t border-white/[0.08] px-2 py-1 text-left text-[10.5px] text-[#FF6961] hover:bg-[#FF453A]/15"
                  >
                    <Trash size={10.5} />
                    <span>Clear all</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>
      )}
    </div>
  )
}
