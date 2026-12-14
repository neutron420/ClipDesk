/**
 * The app's persisted state: one JSON file in userData.
 *
 * Only the reading and writing lives here. Features that happen to persist
 * something import `readStore`/`writeStore` rather than adding themselves to
 * this file.
 */
import { app } from 'electron'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'

export const CURRENT_SCHEMA_VERSION = 1

export interface StoreShape {
  schemaVersion?: number
  lastVersion?: string
  dismissedUpdateVersion?: string | null
  awake?: { screen: boolean; focus: boolean }
  todos: unknown[]
  settings: Record<string, unknown>
  /** The user's chosen photo, held as a data URL so the renderer can show it
   *  without filesystem access and it survives the original file moving. */
  photo: string | null
  /** File paths pinned to the shelf (dropped or saved captures). */
  shelf: string[]
  /** File paths the user has explicitly pinned in the desk. */
  pins: string[]
  /** Completed focus-timer sessions, kept for up to 90 days. */
  focusLog: unknown[]
  /** Reminders set from the companion: { id, at, message }. */
  reminders: unknown[]
  /** Text notes & links clipped to the Files shelf. */
  clips: unknown[]
  /** Saved web bookmarks and folders shown in the Bookmarks notch view. */
  bookmarks: unknown[]
  bookmarkFolders: unknown[]
  /** Freeform Notepad contents from the Workspace card. */
  notepad: string
  /** Whether the user let Clipdesk read Claude Code's and Codex's logins to
   *  fetch plan limits (ipc/limits.ts). null: not asked yet. */
  aiConsent: boolean | null
}

const DEFAULT_BOOKMARK_FOLDERS = [
  { id: 'design', name: 'Design' },
  { id: 'reading', name: 'Reading' },
  { id: 'work', name: 'Work' },
]

const defaults: StoreShape = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  todos: [],
  settings: {},
  photo: null,
  shelf: [],
  pins: [],
  focusLog: [],
  reminders: [],
  clips: [],
  bookmarks: [],
  bookmarkFolders: DEFAULT_BOOKMARK_FOLDERS,
  notepad: '',
  aiConsent: null,
}

/**
 * Safely upgrades persisted userData across Clipdesk releases without dropping
 * tasks, bookmarks, notes, settings, clips, or widget configuration.
 */
export function migrateStore(raw: Partial<StoreShape> | null | undefined): { data: StoreShape; changed: boolean } {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const prevVersion = typeof input.schemaVersion === 'number' ? input.schemaVersion : 0
  const data: StoreShape = {
    ...defaults,
    ...input,
    todos: Array.isArray(input.todos) ? input.todos : defaults.todos,
    settings: input.settings && typeof input.settings === 'object' && !Array.isArray(input.settings) ? { ...input.settings } : {},
    shelf: Array.isArray(input.shelf) ? input.shelf : [],
    pins: Array.isArray(input.pins) ? input.pins : [],
    focusLog: Array.isArray(input.focusLog) ? input.focusLog : [],
    reminders: Array.isArray(input.reminders) ? input.reminders : [],
    clips: Array.isArray(input.clips) ? input.clips : [],
    bookmarks: Array.isArray(input.bookmarks) ? input.bookmarks : [],
    bookmarkFolders:
      Array.isArray(input.bookmarkFolders) && input.bookmarkFolders.length > 0
        ? input.bookmarkFolders
        : DEFAULT_BOOKMARK_FOLDERS,
    notepad: typeof input.notepad === 'string' ? input.notepad : '',
    schemaVersion: CURRENT_SCHEMA_VERSION,
  }

  // Schema 0 -> 1: normalize legacy notch style names cleanly
  if (prevVersion < 1) {
    const style = data.settings.notchStyle
    if (style === 'translucent') data.settings.notchStyle = 'glass'
    else if (style === 'mica') data.settings.notchStyle = 'black'
  }

  return { data, changed: prevVersion < CURRENT_SCHEMA_VERSION }
}

/** A first launch starts with a short list that shows what the card does, instead of an empty one. */
const welcomeTasks = () =>
  ['Tap this circle to tick it off', 'Add your own with +', 'Drop a file on the notch to park it'].map((label) => ({
    id: randomUUID(),
    label,
    done: false,
  }))

let cache: StoreShape | null = null

const file = () => path.join(app.getPath('userData'), 'clipdesk-store.json')

export const readStore = (): StoreShape => {
  if (cache) return cache

  let loaded: StoreShape
  let shouldPersist = false
  try {
    const parsed = JSON.parse(fs.readFileSync(file(), 'utf8')) as Partial<StoreShape>
    const migrated = migrateStore(parsed)
    loaded = migrated.data
    shouldPersist = migrated.changed
  } catch (error) {
    // Missing or corrupt: start clean rather than failing to launch. Only a
    // missing file is a first launch; a corrupt one has no business re-seeding.
    loaded = { ...defaults, ...((error as NodeJS.ErrnoException).code === 'ENOENT' ? { todos: welcomeTasks() } : {}) }
  }

  cache = loaded
  if (shouldPersist) writeStore(loaded)
  return loaded
}

/** Writes are synchronous — the file is tiny, and losing a task to a
 *  half-finished write is worse than the few milliseconds. */
export const writeStore = (data: StoreShape) => {
  cache = data
  try {
    fs.writeFileSync(file(), JSON.stringify(data, null, 2), 'utf8')
  } catch (error) {
    console.error('[store] write failed:', error)
  }
}
