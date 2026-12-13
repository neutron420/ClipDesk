/**
 * Battery IPC Handler
 *
 * Chromium restricts navigator.getBattery() in non-HTTPS Electron apps.
 * This handler uses powerMonitor (for AC/battery power events) and a Win32_Battery
 * PowerShell query to return accurate real-time battery status on Windows.
 */
import { BrowserWindow, ipcMain, powerMonitor } from 'electron'
import { execFile } from 'child_process'
import { updateAwakeBattery } from '../keepAwake'

export interface BatteryState {
  level: number
  charging: boolean
  supported: boolean
}

const POLL_MS = 20_000
const CHARGING_STATUSES = new Set(['2', '3', '6', '7', '8', '9'])

let cachedState: BatteryState = { level: 1, charging: true, supported: false }
let inflight: Promise<BatteryState> | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null

const queryBattery = (): Promise<BatteryState> => {
  if (inflight) return inflight

  inflight = new Promise((resolve) => {
    // Check power monitor status
    const isOnBattery = powerMonitor.isOnBatteryPower()
    const charging = !isOnBattery

    // Query WMI for battery percentage on Windows
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '(Get-WmiObject Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1 | ForEach-Object { "$($_.EstimatedChargeRemaining) $($_.BatteryStatus)" })',
      ],
      { windowsHide: true },
      (_err, stdout) => {
        inflight = null
        const line = stdout.trim()
        if (!line) {
          // No battery (Desktop PC or unsupported)
          cachedState = { level: 1, charging: true, supported: false }
          resolve(cachedState)
          return
        }

        const [levelStr, statusStr] = line.split(/\s+/)
        const rawLevel = Number(levelStr)
        // BatteryStatus: 2 = AC, 3 = Fully Charged, 6-9 = Charging states
        const isCharging = charging || CHARGING_STATUSES.has(statusStr ?? '')
        const level = Number.isFinite(rawLevel) ? Math.min(1, Math.max(0, rawLevel / 100)) : 1

        cachedState = {
          level,
          charging: isCharging,
          supported: true,
        }
        resolve(cachedState)
      },
    )
  })

  return inflight
}

const broadcastIfChanged = async (force = false) => {
  const prev = cachedState
  const next = await queryBattery()
  updateAwakeBattery(next.level, next.supported)
  const changed = prev.level !== next.level || prev.charging !== next.charging || prev.supported !== next.supported
  if (!force && !changed) return
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('battery:state', next)
  }
}

export function registerBatteryIpc() {
  // Query battery initially and poll periodically so level updates even without plug/unplug events
  void broadcastIfChanged(true)
  if (!pollTimer) {
    pollTimer = setInterval(() => void broadcastIfChanged(), POLL_MS)
  }

  ipcMain.handle('battery:get', async () => {
    return await queryBattery()
  })

  // Listen to power state changes
  powerMonitor.on('on-battery', () => void broadcastIfChanged(true))
  powerMonitor.on('on-ac', () => void broadcastIfChanged(true))
}

export function stopBatteryIpc() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}
