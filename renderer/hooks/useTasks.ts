import { useEffect, useRef, useState } from 'react'
import { onStoreChange } from '../lib/store'

export type Subtask = {
  id: string
  label: string
  done: boolean
}

export type TaskPriority = 'high' | 'medium' | 'low'

export type Task = {
  id: string
  label: string
  done: boolean
  /** Local calendar date key ('YYYY-MM-DD') when scheduled; null/undefined belongs to Inbox. */
  dueDate?: string | null
  /** Optional daily recurrence marker. */
  repeat?: 'daily' | null
  priority?: TaskPriority
  category?: string
  estimateMin?: number
  focusedMin?: number
  reminderTime?: string
  completedAt?: number | null
  subtasks?: Subtask[]
}

/** Local 'YYYY-MM-DD' key without UTC timezone drift. */
export const toDateKey = (date: Date): string => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Returns a local midnight Date shifted by `delta` calendar days. */
export const addDays = (date: Date, delta: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta)

/**
 * The one copy of the task list.
 *
 * Both views read and write through this, so ticking something in the Workspace
 * and moving tasks on the Week Kanban desk stay in sync across displays.
 */
export interface TaskStore {
  tasks: Task[]
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>
  add: (label: string, opts?: Partial<Omit<Task, 'id' | 'label' | 'done'>>) => void
  update: (id: string, patch: Partial<Omit<Task, 'id'>>) => void
  toggle: (id: string) => void
  move: (id: string, dueDate: string | null) => void
  remove: (id: string) => void
}

export function useTasks(): TaskStore {
  const [tasks, setTasks] = useState<Task[]>([])

  // Guards the save effect: without it the empty initial state would overwrite
  // the stored list before the load has come back.
  const loaded = useRef(false)

  useEffect(() => {
    window.bridge
      ?.invoke<Task[]>('store:get', 'todos')
      .then((stored) => setTasks(stored ?? []))
      .catch(() => setTasks([]))
      .finally(() => {
        loaded.current = true
      })
  }, [])

  useEffect(() => onStoreChange<Task[]>('todos', setTasks), [])

  useEffect(() => {
    if (!loaded.current) return
    void window.bridge?.invoke('store:set', 'todos', tasks)
  }, [tasks])

  const add: TaskStore['add'] = (label, opts) => {
    const trimmed = label.trim()
    if (!trimmed) return
    const next: Task = {
      id: crypto.randomUUID(),
      label: trimmed,
      done: false,
      ...(opts ?? {}),
    }
    setTasks((prev) => [...prev, next])
  }

  const update: TaskStore['update'] = (id, patch) =>
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task
        const nextDone = patch.done ?? task.done
        const completedAt =
          patch.done !== undefined
            ? patch.done
              ? (patch.completedAt ?? Date.now())
              : null
            : task.completedAt
        return { ...task, ...patch, done: nextDone, completedAt }
      }),
    )

  const toggle = (id: string) =>
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? { ...task, done: !task.done, completedAt: !task.done ? Date.now() : null }
          : task,
      ),
    )

  const move = (id: string, dueDate: string | null) =>
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task
        if (!dueDate) {
          const { dueDate: _drop, ...rest } = task
          return rest
        }
        return { ...task, dueDate }
      })
    )

  const remove = (id: string) => setTasks((prev) => prev.filter((task) => task.id !== id))

  return { tasks, setTasks, add, update, toggle, move, remove }
}
