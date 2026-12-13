import { app, BrowserWindow, ipcMain, powerMonitor, powerSaveBlocker } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import fs from 'fs'
import path from 'path'
import { readStore, writeStore } from './store'

export interface AwakeState {
  active: boolean
  manual: boolean
  until: number | null
  lid: boolean
  screen: boolean
  focus: boolean
  busy: boolean
  error: string
}

export type AwakeAction =
  | { type: 'start'; minutes: number; lid: boolean }
  | { type: 'stop' }
  | { type: 'screen' | 'focus'; enabled: boolean }
  | { type: 'timer'; until: number | null }

const state: AwakeState = {
  active: false, manual: false, until: null, lid: false, screen: true, focus: false, busy: false, error: '',
}

let manualEnd = 0
const focusEnds = new Map<number, number>()
let blocker: number | undefined
let displayBlocked = false
let expiry: ReturnType<typeof setTimeout> | undefined
let helper: ChildProcessWithoutNullStreams | undefined
let closing = false
let batteryLow = false

const journal = () => path.join(app.getPath('userData'), 'awake-lid.restore')
export const isKeepingAwake = () => state.active || state.busy

function publish() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('awake:changed', state)
  }
}

function releaseBlocker() {
  if (blocker !== undefined && powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker)
  blocker = undefined
}

function stopLid() {
  state.lid = false
  if (helper && !helper.stdin.writableEnded) {
    state.busy = true
    helper.stdin.end()
  }
}

// Each display has its own focus timer. Only the main process owns the
// blocker, so stopping one timer cannot release another display's session.
function reconcile() {
  clearTimeout(expiry)
  const now = Date.now()
  if (manualEnd && manualEnd <= now) {
    manualEnd = 0
    stopLid()
  }
  for (const [id, end] of focusEnds) if (end <= now) focusEnds.delete(id)
  const ends = [...focusEnds.values()]
  if (manualEnd) ends.push(manualEnd)
  state.manual = manualEnd > 0
  state.active = ends.length > 0
  const shownEnd = manualEnd || Math.max(0, ...ends)
  state.until = shownEnd && Number.isFinite(shownEnd) ? shownEnd : null

  if (!state.active) releaseBlocker()
  else if (blocker === undefined || state.screen !== displayBlocked) {
    const next = powerSaveBlocker.start(state.screen ? 'prevent-display-sleep' : 'prevent-app-suspension')
    releaseBlocker()
    blocker = next
    displayBlocked = state.screen
  }
  const earliest = Math.min(...ends)
  if (Number.isFinite(earliest)) expiry = setTimeout(reconcile, Math.min(earliest - now, 2_147_483_647))
  publish()
}

function endAll(reason = '') {
  manualEnd = 0
  focusEnds.clear()
  state.error = reason
  stopLid()
  reconcile()
}

const lidErrors: Record<number, string> = {
  2: 'Windows could not detect a laptop lid.',
  3: 'Plug in your charger for closed-lid mode.',
  4: 'Power settings changed. Closed-lid mode stopped.',
  5: 'Another Clipdesk session controls the lid.',
}

function runLidHelper(end: number | null) {
  const developmentExe = path.join(app.getAppPath(), 'native', 'awake', 'ClipdeskAwake.exe')
  const exe = app.isPackaged
    ? path.join(process.resourcesPath, 'awake', 'ClipdeskAwake.exe')
    : fs.existsSync(developmentExe) ? developmentExe : path.resolve('native', 'awake', 'ClipdeskAwake.exe')
  const mode = end === null ? 'recover' : Number.isFinite(end) ? String(end) : 'forever'
  const child = spawn(exe, [journal(), mode], { windowsHide: true })
  helper = child
  state.busy = true
  publish()
  let ready = false
  const timeout = setTimeout(() => {
    if (!ready && end !== null) {
      state.error = 'Windows took too long to apply the lid setting.'
      child.stdin.end()
    }
  }, 8000)
  child.stdin.on('error', () => {}) // A simultaneous native exit can close the pipe first.
  child.on('error', (error) => console.error('[awake]', error.message))
  child.stderr.on('data', (data) => console.error('[awake]', String(data).trim()))
  child.stdout.once('data', () => {
    if (closing || end === null || child.stdin.writableEnded) return
    if (powerMonitor.isOnBatteryPower()) {
      state.error = lidErrors[3]
      child.stdin.end()
      return
    }
    clearTimeout(timeout)
    ready = true
    state.busy = false
    state.lid = true
    manualEnd = end
    reconcile()
  })
  child.once('close', (code) => {
    clearTimeout(timeout)
    helper = undefined
    if (closing) return
    state.busy = false
    state.lid = false
    manualEnd = 0
    if (fs.existsSync(journal()) && code !== 5) {
      if (end !== null) {
        state.error = 'Closed-lid mode was interrupted. Check your power settings.'
        runLidHelper(null)
      } else {
        state.error = 'Check the lid action in Windows Power Options. Recovery failed.'
      }
    } else if (code !== 0 || (!ready && end !== null && !state.error)) {
      state.error = lidErrors[code ?? 1] ?? 'Could not apply the Windows lid setting.'
    }
    reconcile()
  })
}

function handleAction(action: AwakeAction, sender: Electron.WebContents) {
  if (closing || !action) return
  if (action.type === 'timer') {
    const end = action.until
    if (end === null) focusEnds.delete(sender.id)
    else if (state.focus && !batteryLow && Number.isFinite(end) && end > Date.now()) {
      focusEnds.set(sender.id, end)
    }
    reconcile()
    return
  }
  if (state.busy) return
  state.error = ''
  switch (action.type) {
    case 'start': {
      if (state.manual || typeof action.lid !== 'boolean') return
      const minutes = action.minutes
      if (!Number.isInteger(minutes) || (minutes !== 0 && (minutes < 15 || minutes > 720))) return
      const end = minutes ? Date.now() + minutes * 60000 : Infinity
      if (batteryLow) state.error = 'Battery at 15% or less. Plug in to start.'
      else if (action.lid && powerMonitor.isOnBatteryPower()) state.error = lidErrors[3]
      else if (action.lid) return runLidHelper(end)
      else manualEnd = end
      break
    }
    case 'stop':
      return endAll()
    case 'focus':
    case 'screen': {
      if (typeof action.enabled !== 'boolean') return
      state[action.type] = action.enabled
      if (!state.focus) focusEnds.clear()
      writeStore({ ...readStore(), awake: { screen: state.screen, focus: state.focus } })
      break
    }
  }
  reconcile()
}

export function updateAwakeBattery(level: number, supported: boolean) {
  batteryLow = supported && powerMonitor.isOnBatteryPower() && level <= 0.15
  if (batteryLow && state.active) endAll('Keep Awake stopped at 15% battery.')
}

export function registerAwake() {
  const preferences = readStore().awake
  state.screen = preferences?.screen !== false
  state.focus = preferences?.focus === true
  if (fs.existsSync(journal())) runLidHelper(null)
  ipcMain.handle('awake:get', () => state)
  ipcMain.handle('awake:action', (event, action: AwakeAction) => {
    handleAction(action, event.sender)
    return state
  })
  app.on('web-contents-created', (_event, contents) => {
    const id = contents.id
    const cleanup = () => {
      if (focusEnds.delete(id) && !closing) reconcile()
    }
    contents.on('destroyed', cleanup)
    contents.on('did-start-loading', cleanup)
    contents.on('render-process-gone', cleanup)
  })
  powerMonitor.on('resume', reconcile)
  powerMonitor.on('on-ac', () => { batteryLow = false })
  powerMonitor.on('on-battery', () => {
    if (state.lid) endAll(lidErrors[3])
  })
}

export function stopAwake() {
  closing = true
  clearTimeout(expiry)
  stopLid()
  releaseBlocker()
}
