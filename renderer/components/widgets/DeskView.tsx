import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import {
  ArrowsClockwise,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Check,
  Pause,
  Play,
  Plus,
  Tray,
  X,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { lengthSeconds } from '../../lib/focus'
import {
  addDays,
  toDateKey,
  type Task,
  type TaskStore,
} from '../../hooks/useTasks'
import type { Timer } from '../../hooks/useTimer'

/** Kanban Desk dimensions inside Clipdesk's compact notch strip. */
export const DESK_WIDTH = CHROME_X + 696
export const DESK_HEIGHT = CHROME_Y + 276

const stop = (event: React.SyntheticEvent) => event.stopPropagation()

const fmtShortDate = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

const fmtCountdown = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const dayHeading = (date: Date, todayKey: string, tomorrowKey: string, yesterdayKey: string) => {
  const key = toDateKey(date)
  if (key === todayKey) return 'Today'
  if (key === tomorrowKey) return 'Tomorrow'
  if (key === yesterdayKey) return 'Yesterday'
  return date.toLocaleDateString('en-US', { weekday: 'long' })
}

type ColumnDef = {
  id: string
  dueDate: string | null
  title: string
  dateLabel?: string
  isInbox?: boolean
  isToday?: boolean
}

type DragState = {
  task: Task
  sourceIsToday: boolean
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  width: number
  x: number
  y: number
  active: boolean
}

const DashedCircle: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" className={`shrink-0 ${className}`} aria-hidden>
    <circle
      cx="8"
      cy="8"
      r="6.1"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeDasharray="2.2 2.2"
    />
  </svg>
)

interface TaskRowProps {
  task: Task
  isTodayCard: boolean
  isDragging: boolean
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onPointerStart: (event: React.PointerEvent<HTMLDivElement>, task: Task, isTodayCard: boolean) => void
  wasDragged: () => boolean
}

const TaskRow: React.FC<TaskRowProps> = ({
  task,
  isTodayCard,
  isDragging,
  onToggle,
  onRemove,
  onPointerStart,
  wasDragged,
}) => {
  const ink = isTodayCard ? 'text-[#111312]' : 'text-white/90'
  const doneInk = isTodayCard ? 'text-[#111312]/40 line-through' : 'text-white/30 line-through'
  const rowBorder = isTodayCard ? 'border-[#111312]/20' : 'border-white/[0.1]'

  return (
    <div
      data-task-id={task.id}
      onPointerDown={(event) => onPointerStart(event, task, isTodayCard)}
      onClick={(event) => {
        event.stopPropagation()
        if (!wasDragged()) onToggle(task.id)
      }}
      className={`group relative cursor-grab active:cursor-grabbing border-b border-dashed py-[7px] last:border-b-0 transition-opacity ${rowBorder} ${
        isDragging ? 'opacity-25' : 'opacity-100'
      }`}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={task.done}
          aria-label={task.done ? 'Mark as not done' : 'Mark as done'}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onToggle(task.id)
          }}
          className="mt-[1.5px] shrink-0"
        >
          {task.done ? (
            <span
              className={`grid h-[14px] w-[14px] place-items-center rounded-full ${
                isTodayCard ? 'bg-[#111312] text-[#8FA894]' : 'bg-white text-black'
              }`}
            >
              <Check size={8.5} weight="bold" />
            </span>
          ) : isTodayCard ? (
            <span className="block h-[14px] w-[14px] rounded-full border-[1.45px] border-[#111312]/75 transition-colors group-hover:border-[#111312] group-hover:bg-[#111312]/10" />
          ) : task.repeat === 'daily' ? (
            <ArrowsClockwise size={13} weight="duotone" className="text-white/45 transition-colors group-hover:text-white/80" />
          ) : (
            <DashedCircle className="text-white/40 transition-colors group-hover:text-white/80" />
          )}
        </button>

        <span className={`min-w-0 flex-1 break-words text-[12px] font-medium leading-[1.35] ${task.done ? doneInk : ink}`}>
          {task.label}
        </span>

        <button
          type="button"
          aria-label="Delete task"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onRemove(task.id)
          }}
          className={`mt-[1px] grid h-[16px] w-[16px] shrink-0 place-items-center rounded opacity-0 transition-all group-hover:opacity-100 ${
            isTodayCard ? 'text-[#111312]/55 hover:bg-black/10 hover:text-[#111312]' : 'text-white/35 hover:bg-white/10 hover:text-white'
          }`}
        >
          <X size={10.5} weight="bold" />
        </button>
      </div>
    </div>
  )
}

interface ColumnComposerProps {
  isTodayCard: boolean
  onAdd: (label: string) => void
}

const ColumnComposer: React.FC<ColumnComposerProps> = ({ isTodayCard, onAdd }) => {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')

  const close = () => {
    setDraft('')
    setOpen(false)
  }

  const submit = () => {
    const trimmed = draft.trim()
    if (!trimmed) {
      close()
      return
    }
    onAdd(trimmed)
    setDraft('')
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        className={`mt-1.5 flex w-full items-center gap-1.5 rounded-[8px] py-1 text-left text-[11.5px] font-medium transition-colors ${
          isTodayCard
            ? 'text-[#111312]/65 hover:text-[#111312]'
            : 'text-white/40 hover:text-white/85'
        }`}
      >
        <Plus size={12} weight="bold" />
        <span>Add task</span>
      </button>
    )
  }

  return (
    <div
      onClick={stop}
      className={`mt-1.5 flex items-center gap-1.5 rounded-[8px] border px-2 py-1.5 ${
        isTodayCard ? 'border-[#111312]/25 bg-black/[0.08]' : 'border-white/[0.12] bg-white/[0.04]'
      }`}
    >
      <input
        type="text"
        autoFocus
        value={draft}
        maxLength={200}
        placeholder="Add task"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft.trim()) submit()
          else close()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            submit()
          } else if (event.key === 'Escape') {
            close()
          }
        }}
        className={`min-w-0 flex-1 bg-transparent text-[11.5px] font-medium outline-none ${
          isTodayCard ? 'text-[#111312] placeholder:text-[#111312]/45' : 'text-white placeholder:text-white/30'
        }`}
      />
    </div>
  )
}

interface DeskViewProps {
  tasks: TaskStore
  timer: Timer
  minutes: number
}

/**
 * Kanban Tasks Board integrated inside Clipdesk's existing notch frame:
 * Inbox, Today (muted sage card), Tomorrow, and the upcoming day.
 */
export const DeskView: React.FC<DeskViewProps> = ({ tasks, timer, minutes }) => {
  const [dayOffset, setDayOffset] = useState(0)
  const [showDone, setShowDone] = useState(false)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [dropCol, setDropCol] = useState<string | null>(null)

  const colRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const dragRef = useRef<DragState | null>(null)
  const dropColRef = useRef<string | null>(null)
  const suppressedClickRef = useRef(false)
  const moveRef = useRef(tasks.move)
  moveRef.current = tasks.move

  const today = useMemo(() => {
    const now = new Date()
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }, [])

  const todayKey = toDateKey(today)
  const tomorrowKey = toDateKey(addDays(today, 1))
  const yesterdayKey = toDateKey(addDays(today, -1))

  const columns: ColumnDef[] = useMemo(() => {
    const days = [0, 1, 2].map((i) => addDays(today, dayOffset + i))
    return [
      { id: 'inbox', dueDate: null, title: 'Inbox', isInbox: true },
      ...days.map((d) => {
        const key = toDateKey(d)
        return {
          id: key,
          dueDate: key,
          title: dayHeading(d, todayKey, tomorrowKey, yesterdayKey),
          dateLabel: fmtShortDate(d),
          isToday: key === todayKey,
        }
      }),
    ]
  }, [today, dayOffset, todayKey, tomorrowKey, yesterdayKey])

  const columnsRef = useRef(columns)
  columnsRef.current = columns

  const hitTestColumn = (clientX: number, clientY: number): string | null => {
    for (const col of columnsRef.current) {
      const el = colRefs.current[col.id]
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return col.id
      }
    }
    return null
  }

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      const dx = event.clientX - cur.startX
      const dy = event.clientY - cur.startY
      const active = cur.active || Math.hypot(dx, dy) >= 6
      if (!active) return
      const next: DragState = {
        ...cur,
        active: true,
        x: event.clientX - cur.offsetX,
        y: event.clientY - cur.offsetY,
      }
      dragRef.current = next
      setDrag(next)

      const hit = hitTestColumn(event.clientX, event.clientY)
      if (dropColRef.current !== hit) {
        dropColRef.current = hit
        setDropCol(hit)
      }
    }

    const onUp = (event: PointerEvent) => {
      const cur = dragRef.current
      if (!cur) return
      if (cur.active) {
        suppressedClickRef.current = true
        setTimeout(() => {
          suppressedClickRef.current = false
        }, 120)
        const targetId = dropColRef.current ?? hitTestColumn(event.clientX, event.clientY)
        const target = columnsRef.current.find((c) => c.id === targetId)
        if (target) moveRef.current(cur.task.id, target.dueDate)
      }
      dragRef.current = null
      dropColRef.current = null
      setDrag(null)
      setDropCol(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  const onPointerStart = (event: React.PointerEvent<HTMLDivElement>, task: Task, sourceIsToday: boolean) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const rect = event.currentTarget.getBoundingClientRect()
    const next: DragState = {
      task,
      sourceIsToday,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      x: rect.left,
      y: rect.top,
      active: false,
    }
    dragRef.current = next
  }

  const rangeStart = addDays(today, dayOffset)
  const rangeEnd = addDays(today, dayOffset + 2)
  const rangeLabel = `${fmtShortDate(rangeStart)} – ${fmtShortDate(rangeEnd)}`

  const doneCount = tasks.tasks.filter((t) => t.done).length
  const visibleTasks = showDone ? tasks.tasks : tasks.tasks.filter((t) => !t.done)

  const tasksFor = (col: ColumnDef) => {
    if (col.isInbox) {
      return visibleTasks.filter((t) => !t.dueDate)
    }
    return visibleTasks.filter((t) => t.dueDate === col.dueDate)
  }

  const paused = !timer.isRunning && timer.remainingMs > 0 && !timer.finished
  const timerActive = timer.isRunning || paused

  return (
    <div className="flex h-full flex-col gap-2.5" onClick={stop}>
      {/* Compact Upcoming Header + Focus pill + Day Navigation */}
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-[13.5px] font-semibold tracking-[-0.015em] text-white">Upcoming</h2>
          <span className="text-[11.5px] font-medium text-white/40">{rangeLabel}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              timer.isRunning
                ? timer.stop()
                : paused
                  ? timer.start(timer.remainingMs / 1000)
                  : timer.start(lengthSeconds(minutes))
            }
            aria-label={timer.isRunning ? 'Pause focus timer' : 'Start focus timer'}
            className={`flex h-[24px] items-center gap-1.5 rounded-[8px] border px-2 text-[11px] font-medium transition-colors ${
              timer.isRunning
                ? 'border-white/25 bg-white/[0.15] text-white'
                : paused
                  ? 'border-white/16 bg-white/[0.08] text-white/85 hover:border-white/25 hover:text-white'
                  : 'border-white/[0.08] bg-[#161618] text-white/65 hover:border-white/20 hover:text-white'
            }`}
          >
            {timer.isRunning ? <Pause size={10} weight="fill" /> : <Play size={10} weight="fill" />}
            <span className="tabular-nums">
              {timerActive ? fmtCountdown(timer.remainingMs) : `${minutes}m`}
            </span>
          </button>

          {doneCount > 0 && (
            <div className="flex h-[24px] items-center rounded-[8px] border border-white/[0.08] bg-[#161618] text-[11px]">
              <button
                type="button"
                onClick={() => setShowDone((v) => !v)}
                className={`flex h-full items-center gap-1 px-2 transition-colors ${
                  showDone ? 'text-white' : 'text-white/45 hover:text-white/80'
                }`}
              >
                <Check size={10} weight="bold" />
                <span>{doneCount} done</span>
              </button>
              {showDone && (
                <button
                  type="button"
                  onClick={() => tasks.setTasks((prev) => prev.filter((t) => !t.done))}
                  className="border-l border-white/[0.08] px-2 text-[10.5px] text-white/40 transition-colors hover:text-white"
                >
                  clear
                </button>
              )}
            </div>
          )}

          <div className="flex h-[24px] items-center rounded-[8px] border border-white/[0.08] bg-[#161618]">
            <button
              type="button"
              aria-label="Jump to Today"
              onClick={() => setDayOffset(0)}
              className={`grid h-full place-items-center px-2 transition-colors ${
                dayOffset === 0 ? 'text-white/40' : 'text-white hover:bg-white/[0.06]'
              }`}
            >
              <CalendarBlank size={12.5} weight="duotone" />
            </button>
            <span className="h-3 w-[1px] bg-white/[0.08]" />
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setDayOffset((d) => d - 1)}
              className="grid h-full place-items-center px-1.5 text-white/55 transition-colors hover:text-white"
            >
              <CaretLeft size={11.5} weight="bold" />
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setDayOffset((d) => d + 1)}
              className="grid h-full place-items-center px-1.5 text-white/55 transition-colors hover:text-white"
            >
              <CaretRight size={11.5} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      {/* 4-Column Kanban Grid */}
      <div className="grid min-h-0 flex-1 grid-cols-4 gap-2.5">
        {columns.map((col) => {
          const items = tasksFor(col)
          const openCount = items.filter((t) => !t.done).length
          const isDrop = dropCol === col.id && drag?.active
          const isToday = Boolean(col.isToday)

          return (
            <motion.div
              key={col.id}
              ref={(el) => {
                colRefs.current[col.id] = el
              }}
              data-col-id={col.id}
              initial={false}
              animate={{ scale: isDrop ? 1.01 : 1 }}
              transition={{ duration: 0.12 }}
              className={`flex min-h-0 flex-col rounded-[14px] px-3 py-2.5 transition-colors ${
                isToday
                  ? `border border-black/15 bg-[#90A895] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] ${
                      isDrop ? 'ring-2 ring-white/65' : ''
                    }`
                  : `border ${
                      isDrop ? 'border-white/35 bg-[#1B1C20]' : 'border-white/[0.08] bg-[#151517]'
                    }`
              }`}
            >
              {/* Column Header */}
              <div className="mb-1.5 flex shrink-0 items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {col.isInbox && <Tray size={13.5} weight="duotone" className="shrink-0 text-white/80" />}
                  {isToday ? (
                    <span className="rounded-full bg-[#111312] px-2 py-[2px] text-[10.5px] font-semibold leading-tight text-white">
                      {col.title}
                    </span>
                  ) : (
                    <span className="truncate text-[12px] font-semibold text-white/95">{col.title}</span>
                  )}
                  {col.dateLabel && (
                    <span
                      className={`truncate text-[10.5px] font-medium ${
                        isToday ? 'text-[#111312]/65' : 'text-white/40'
                      }`}
                    >
                      {col.dateLabel}
                    </span>
                  )}
                </div>
                {openCount > 0 && (
                  <span
                    className={`shrink-0 text-[11px] font-semibold tabular-nums ${
                      isToday ? 'text-[#111312]/65' : 'text-white/35'
                    }`}
                  >
                    {openCount}
                  </span>
                )}
              </div>

              {/* Scrollable Task Rows */}
              <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 [scrollbar-width:none]">
                {items.map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    isTodayCard={isToday}
                    isDragging={Boolean(drag?.active && drag.task.id === task.id)}
                    onToggle={tasks.toggle}
                    onRemove={tasks.remove}
                    onPointerStart={onPointerStart}
                    wasDragged={() => suppressedClickRef.current}
                  />
                ))}
              </div>

              {/* Inline Add Task at Column Bottom */}
              <div className="shrink-0">
                <ColumnComposer
                  isTodayCard={isToday}
                  onAdd={(label) => tasks.add(label, { dueDate: col.dueDate })}
                />
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* Crisp floating pill preview while dragging a task across columns */}
      {drag?.active && typeof document !== 'undefined' &&
        createPortal(
          <div
            data-slot="task-drag-ghost"
            className="pointer-events-none fixed left-0 top-0 z-50 flex items-start gap-2 rounded-[10px] border border-white/[0.16] bg-[#28292D] px-2.5 py-[7px] text-white shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
            style={{
              width: drag.width + 10,
              transform: `translate3d(${drag.x - 5}px, ${drag.y}px, 0) scale(1.02)`,
            }}
          >
            <span className="mt-[1.5px] shrink-0">
              {drag.task.done ? (
                <span className="grid h-[14px] w-[14px] place-items-center rounded-full bg-white text-black">
                  <Check size={8.5} weight="bold" />
                </span>
              ) : (
                <DashedCircle className="text-white/60" />
              )}
            </span>
            <span className="min-w-0 flex-1 break-words text-[12px] font-medium leading-[1.35] text-white">
              {drag.task.label}
            </span>
          </div>,
          document.body,
        )}
    </div>
  )
}
