import { ipcMain, shell } from 'electron'
import { addBookmark, normalizeBookmarkUrl, type AddBookmarkInput } from '../bookmarks'

export function registerBookmarksIpc() {
  ipcMain.handle('bookmarks:add', async (_event, payload: unknown) => {
    const data = payload as Partial<AddBookmarkInput> | null
    if (!data || typeof data.url !== 'string') return null
    return addBookmark({
      url: data.url,
      title: typeof data.title === 'string' ? data.title : undefined,
      folderId: data.folderId === null || typeof data.folderId === 'string' ? data.folderId : undefined,
      tags: Array.isArray(data.tags) ? data.tags.filter((t): t is string => typeof t === 'string') : undefined,
      source: data.source === 'drop' || data.source === 'shortcut' || data.source === 'paste' ? data.source : 'paste',
    })
  })

  ipcMain.handle('bookmarks:open', (_event, rawUrl: unknown) => {
    if (typeof rawUrl !== 'string') return false
    const normalized = normalizeBookmarkUrl(rawUrl)
    if (!normalized) return false
    void shell.openExternal(normalized.url).catch(() => undefined)
    return true
  })
}
