import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { registerHooks } from 'node:module'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Loads TypeScript modules from `main/` inside an isolated temporary `userData`
 * environment with mocked Electron primitives and per-test isolation.
 */
export function createMainHarness(opts = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'clipdesk-test-'))
  const ipcHandlers = new Map()
  const broadcastLog = []
  const windows = []
  const powerBlockers = new Map()
  let nextBlockerId = 1
  const mockState = {
    onBattery: opts.onBattery ?? false,
    platform: opts.platform,
    clipboardText: '',
    lastExternalUrl: '',
    registeredShortcuts: new Set(),
    windows,
    broadcastLog,
    ipcHandlers,
    userData,
    powerBlockers,
  }

  const fakeWin = (id = 1) => ({
    id,
    isDestroyed: () => false,
    webContents: {
      id,
      onceHandlers: new Map(),
      send: (channel, ...args) => broadcastLog.push({ windowId: id, channel, args }),
      on: () => {},
    },
  })
  windows.push(fakeWin(1))

  const powerMonitorListeners = new Map()
  const appListeners = new Map()

  const electronMock = {
    app: {
      isPackaged: opts.isPackaged ?? false,
      getVersion: () => opts.version ?? '1.0.6',
      getPath: (name) => (name === 'userData' ? userData : userData),
      getAppPath: () => REPO_ROOT,
      on: (ev, fn) => appListeners.set(ev, fn),
      getLoginItemSettings: () => ({ openAtLogin: false }),
      setLoginItemSettings: () => {},
    },
    BrowserWindow: {
      getAllWindows: () => windows,
    },
    ipcMain: {
      handle: (channel, fn) => ipcHandlers.set(channel, fn),
      on: (channel, fn) => ipcHandlers.set(channel, fn),
    },
    powerMonitor: {
      isOnBatteryPower: () => mockState.onBattery,
      on: (ev, fn) => powerMonitorListeners.set(ev, fn),
    },
    powerSaveBlocker: {
      start: (type) => {
        const id = nextBlockerId++
        powerBlockers.set(id, type)
        return id
      },
      isStarted: (id) => powerBlockers.has(id),
      stop: (id) => {
        powerBlockers.delete(id)
      },
    },
    shell: {
      openExternal: async (url) => {
        mockState.lastExternalUrl = String(url)
      },
      openPath: async () => '',
      showItemInFolder: () => {},
    },
    dialog: {
      showMessageBox: async () => ({ response: 1 }),
    },
    clipboard: {
      readText: () => mockState.clipboardText,
      writeText: (t) => {
        mockState.clipboardText = t
      },
    },
    globalShortcut: {
      register: (accel) => {
        mockState.registeredShortcuts.add(accel)
        return true
      },
      unregister: (accel) => mockState.registeredShortcuts.delete(accel),
    },
    nativeImage: {
      createEmpty: () => ({ isEmpty: () => true, toDataURL: () => '', toBitmap: () => Buffer.alloc(0), resize: () => electronMock.nativeImage.createEmpty() }),
      createFromBuffer: () => electronMock.nativeImage.createEmpty(),
      createFromBitmap: () => electronMock.nativeImage.createEmpty(),
      createFromDataURL: () => electronMock.nativeImage.createEmpty(),
    },
    net: {
      fetch: async () => new Response('', { status: 404 }),
    },
    screen: {
      getAllDisplays: () => [],
      getPrimaryDisplay: () => ({ id: 1, bounds: { x: 0, y: 0, width: 1536, height: 864 }, workArea: { x: 0, y: 0, width: 1536, height: 824 } }),
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
      on: () => {},
    },
    systemPreferences: {
      getMediaAccessStatus: () => 'granted',
    },
    desktopCapturer: {
      getSources: async () => [],
    },
    Display: {},
    __autoUpdaterListeners: new Map(),
    __autoUpdater: {
      autoDownload: false,
      autoInstallOnAppQuit: true,
      on(ev, fn) {
        const list = electronMock.__autoUpdaterListeners.get(ev) ?? []
        list.push(fn)
        electronMock.__autoUpdaterListeners.set(ev, list)
      },
      emit(ev, ...args) {
        for (const fn of electronMock.__autoUpdaterListeners.get(ev) ?? []) fn(...args)
      },
      checkForUpdates: async () => null,
      downloadUpdate: async () => null,
      quitAndInstall: () => {},
    },
    __triggerPower: (ev, ...args) => powerMonitorListeners.get(ev)?.(...args),
    __triggerApp: (ev, ...args) => appListeners.get(ev)?.(...args),
  }

  const key = `clipdeskTestMock_${Date.now()}_${Math.random().toString(36).slice(2)}`
  globalThis[key] = electronMock

  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'electron') {
        const ref = `globalThis[${JSON.stringify(key)}]`
        const code = [
          `const m = ${ref};`,
          `export const { app, BrowserWindow, ipcMain, powerMonitor, powerSaveBlocker, shell, dialog, clipboard, globalShortcut, nativeImage, net, screen, systemPreferences, desktopCapturer, Display } = m;`,
          `export default m;`,
        ].join('\n')
        return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(code)}` }
      }
      if (specifier === 'electron-updater') {
        const ref = `globalThis[${JSON.stringify(key)}]`
        const code = `const u = ${ref}.__autoUpdater; export const autoUpdater = u; export default { autoUpdater: u };`
        return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(code)}` }
      }
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        const parentPath = context.parentURL?.startsWith('file:')
          ? path.dirname(fileURLToPath(context.parentURL))
          : REPO_ROOT
        const rawTarget = path.resolve(parentPath, specifier)
        const tsFile = rawTarget.endsWith('.ts')
          ? rawTarget
          : fs.existsSync(rawTarget + '.ts')
            ? rawTarget + '.ts'
            : null
        if (tsFile && tsFile.startsWith(REPO_ROOT)) {
          return { shortCircuit: true, url: `${pathToFileURL(tsFile).href}?bust=${encodeURIComponent(key)}` }
        }
      }
      return nextResolve(specifier, context)
    },
  })

  return {
    REPO_ROOT,
    mock: electronMock,
    state: mockState,
    async load(relPath) {
      const full = path.resolve(REPO_ROOT, relPath)
      return import(`${pathToFileURL(full).href}?bust=${encodeURIComponent(key)}`)
    },
    invoke: (channel, senderId = 1, ...args) => {
      const fn = ipcHandlers.get(channel)
      if (!fn) throw new Error(`Missing IPC handler: ${channel}`)
      const sender = windows.find((w) => w.id === senderId)?.webContents ?? windows[0].webContents
      return fn({ sender }, ...args)
    },
    addWindow: (id) => {
      const w = fakeWin(id)
      windows.push(w)
      return w
    },
    cleanup() {
      hook.deregister()
      delete globalThis[key]
      fs.rmSync(userData, { recursive: true, force: true })
    },
  }
}
