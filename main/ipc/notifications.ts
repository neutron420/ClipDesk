/** IPC handlers exposing notification history capture, reading and preferences. */
import { ipcMain } from 'electron'
import {
  clearNotificationHistory,
  deleteNotification,
  disableNotificationCapture,
  enableNotificationCapture,
  getNotificationList,
  getNotificationSummary,
  markAllNotificationsRead,
  markNotificationRead,
  openWindowsNotificationPrivacy,
  refreshNotificationStatus,
  setExcludedNotificationApps,
  setNotificationPreviews,
  togglePinNotification,
} from '../notifications'

export function registerNotificationsIpc() {
  ipcMain.handle('notifications:summary', () => getNotificationSummary())
  ipcMain.handle('notifications:list', () => getNotificationList())
  ipcMain.handle('notifications:enable', () => enableNotificationCapture())
  ipcMain.handle('notifications:disable', () => disableNotificationCapture())
  ipcMain.handle('notifications:refresh', () => refreshNotificationStatus())
  ipcMain.handle('notifications:set-previews', (_e, enabled: unknown) => setNotificationPreviews(Boolean(enabled)))
  ipcMain.handle('notifications:set-excluded', (_e, apps: unknown) =>
    setExcludedNotificationApps(Array.isArray(apps) ? apps.filter((x): x is string => typeof x === 'string') : []),
  )
  ipcMain.handle('notifications:mark-read', (_e, id: unknown) =>
    typeof id === 'string' ? markNotificationRead(id) : getNotificationSummary(),
  )
  ipcMain.handle('notifications:toggle-pin', (_e, id: unknown) =>
    typeof id === 'string' ? togglePinNotification(id) : getNotificationSummary(),
  )
  ipcMain.handle('notifications:delete', (_e, id: unknown) =>
    typeof id === 'string' ? deleteNotification(id) : getNotificationSummary(),
  )
  ipcMain.handle('notifications:mark-all-read', () => markAllNotificationsRead())
  ipcMain.handle('notifications:clear', () => clearNotificationHistory())
  ipcMain.handle('notifications:open-privacy', () => openWindowsNotificationPrivacy())
}
