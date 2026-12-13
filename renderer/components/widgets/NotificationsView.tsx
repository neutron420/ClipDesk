import React, { useMemo, useState } from 'react'
import {
  BellRinging,
  BellSlash,
  Checks,
  GearSix,
  MagnifyingGlass,
  ShieldWarning,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { AppBrandIcon } from './AppBrandIcon'
import type { NotificationEntry, NotificationSummary } from '../../hooks/useNotifications'

export const NOTIFICATIONS_WIDTH = CHROME_X + 676
export const NOTIFICATIONS_HEIGHT = CHROME_Y + 272

const halt = (e: React.SyntheticEvent) => e.stopPropagation()

const formatNotifTime = (ts: number): string => {
  if (!ts) return ''
  const now = new Date()
  const d = new Date(ts)
  const diffMin = Math.floor((now.getTime() - ts) / 60_000)
  if (diffMin >= 0 && diffMin < 1) return 'Just now'
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m ago`

  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  }
  const y = new Date(now)
  y.setDate(now.getDate() - 1)
  if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) {
    return 'Yesterday'
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

interface NotificationsViewProps {
  summary: NotificationSummary
  entries: NotificationEntry[]
  busy: boolean
  onEnable: () => void
  onRefresh: () => void
  onMarkRead: (id: string) => void
  onMarkAllRead: () => void
  onOpenSettings: () => void
  onOpenPrivacy: () => void
}

/**
 * Compact two-pane matte paper Notifications inbox matching Clipdesk's project palette:
 * Slate-Blue filter sidebar (#7E8F9E -> #899AA9) + Warm Sandstone inbox pane (#BCB4A8 -> #C6BEB2)
 * with crisp dark ink and genuinely transparent app icons.
 */
export const NotificationsView: React.FC<NotificationsViewProps> = ({
  summary,
  entries,
  busy,
  onEnable,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  onOpenSettings,
  onOpenPrivacy,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | string>('all')
  const [query, setQuery] = useState('')
  const showInbox = summary.enabled && summary.permission === 'allowed'

  const appCounts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon?: string; count: number }>()
    for (const e of entries) {
      const key = e.sourceAppId || e.sourceName
      const existing = map.get(key)
      if (existing) existing.count += 1
      else map.set(key, { id: e.sourceAppId, name: e.sourceName, icon: e.sourceIcon, count: 1 })
    }
    return Array.from(map.entries()).map(([key, v]) => ({ key, ...v }))
  }, [entries])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries.filter((e) => {
      if (filter === 'unread' && e.readAt !== null) return false
      if (filter !== 'all' && filter !== 'unread' && (e.sourceAppId || e.sourceName) !== filter) return false
      if (!q) return true
      return (
        e.sourceName.toLowerCase().includes(q) ||
        (e.title ?? '').toLowerCase().includes(q) ||
        (e.body ?? '').toLowerCase().includes(q)
      )
    })
  }, [entries, filter, query])

  return (
    <div className="flex h-full gap-2.5" onClick={halt}>
      {/* Left Filter Sidebar — Muted Sea-Glass Teal Paper (#7B9A96 -> #85A4A0) */}
      <aside className="relative flex w-[188px] shrink-0 flex-col overflow-hidden rounded-[13px] border border-black/15 bg-gradient-to-b from-[#7B9A96] to-[#85A4A0] px-3 pb-2.5 pt-1.5 text-[#111817] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
        <div className="mx-auto mb-1.5 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />
        <div className="mb-1.5 flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-1.5">
            <BellRinging size={13} weight="bold" className="text-[#111817]/80" />
            <span className="text-[12.5px] font-bold tracking-[-0.015em] text-[#111817]">Alerts</span>
          </div>
          <button
            type="button"
            aria-label="Notification settings"
            title="Notification history settings"
            onClick={(e) => {
              halt(e)
              onOpenSettings()
            }}
            className="grid h-[19px] w-[19px] place-items-center rounded-[5px] text-[#111817]/65 transition-colors hover:bg-black/[0.09] hover:text-[#111817]"
          >
            <GearSix size={12} weight="bold" />
          </button>
        </div>

        {/* Filter List (subtle translucent paper selection matching Bookmarks) */}
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`flex w-full items-center justify-between rounded-[7px] px-2 py-[4.5px] text-left text-[11px] transition-colors ${
              filter === 'all'
                ? 'bg-black/[0.14] font-semibold text-[#0F1514]'
                : 'font-medium text-[#111817]/75 hover:bg-black/[0.08] hover:text-[#0F1514]'
            }`}
          >
            <span>All</span>
            <span className={`text-[10.5px] tabular-nums ${filter === 'all' ? 'text-[#0F1514]/75' : 'text-[#111817]/55'}`}>
              {entries.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`flex w-full items-center justify-between rounded-[7px] px-2 py-[4.5px] text-left text-[11px] transition-colors ${
              filter === 'unread'
                ? 'bg-black/[0.14] font-semibold text-[#0F1514]'
                : 'font-medium text-[#111817]/75 hover:bg-black/[0.08] hover:text-[#0F1514]'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <span>Unread</span>
              {summary.unreadCount > 0 && (
                <span className="h-[5px] w-[5px] rounded-full bg-[#0F1514]/75" />
              )}
            </span>
            <span className={`text-[10.5px] tabular-nums ${filter === 'unread' ? 'text-[#0F1514]/75' : 'text-[#111817]/55'}`}>
              {summary.unreadCount}
            </span>
          </button>

          {appCounts.length > 0 && (
            <div className="mt-2 space-y-0.5 border-t border-black/15 pt-1.5">
              {appCounts.map((app) => {
                const active = filter === app.key
                return (
                  <button
                    key={app.key}
                    type="button"
                    onClick={() => setFilter(app.key)}
                    className={`flex w-full items-center justify-between gap-1.5 rounded-[7px] px-2 py-[3.5px] text-left text-[10.5px] transition-colors ${
                      active
                        ? 'bg-black/[0.14] font-semibold text-[#0F1514]'
                        : 'font-medium text-[#111817]/75 hover:bg-black/[0.08] hover:text-[#0F1514]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <AppBrandIcon
                        sourceAppId={app.id}
                        sourceName={app.name}
                        sourceIcon={app.icon}
                        size={13}
                        tone="light"
                      />
                      <span className="truncate">{app.name}</span>
                    </span>
                    <span className={`shrink-0 text-[10px] tabular-nums ${active ? 'text-[#0F1514]/75' : 'text-[#111817]/55'}`}>
                      {app.count}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Bottom Actions */}
        {showInbox && entries.length > 0 && (
          <button
            type="button"
            disabled={summary.unreadCount === 0}
            onClick={(e) => {
              halt(e)
              onMarkAllRead()
            }}
            className="mt-1.5 flex h-[24px] shrink-0 items-center justify-center gap-1 rounded-full bg-black/[0.14] px-2 text-[10px] font-semibold text-[#0F1514] transition-colors hover:bg-black/[0.22] disabled:opacity-35"
          >
            <Checks size={11.5} weight="bold" />
            <span>Mark all read</span>
          </button>
        )}
      </aside>

      {/* Right Main Pane — Soft Dusty Lavender Paper (#8E86A3 -> #9890AD) */}
      <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] border border-black/15 bg-gradient-to-b from-[#8E86A3] to-[#9890AD] px-2.5 pb-2 pt-1.5 text-[#141219] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.05] mix-blend-multiply"
          style={{
            backgroundImage: 'radial-gradient(rgba(0,0,0,0.45) 0.65px, transparent 0.65px)',
            backgroundSize: '3px 3px',
          }}
        />
        <div className="relative mx-auto mb-1.5 h-[2.5px] w-[18px] shrink-0 rounded-full bg-black/20" aria-hidden />

        {showInbox && (
          <div className="relative mb-1.5 flex shrink-0 items-center gap-1.5 rounded-[8px] border border-black/12 bg-black/[0.08] px-2.5 py-[4.5px] focus-within:border-black/25">
            <MagnifyingGlass size={11.5} weight="bold" className="shrink-0 text-[#141219]/55" />
            <input
              type="text"
              value={query}
              placeholder="Search notifications"
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#141219] outline-none placeholder:text-[#141219]/48"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="grid h-[14px] w-[14px] place-items-center rounded-full text-[#141219]/55 hover:bg-black/10 hover:text-[#141219]"
              >
                <X size={9.5} weight="bold" />
              </button>
            )}
          </div>
        )}

        {!summary.supported || summary.permission === 'unavailable' ? (
          <div className="relative my-auto flex flex-col items-center px-4 text-center">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.1] text-[#141219]/75">
              <WarningCircle size={18} weight="duotone" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold text-[#141219]">Notification listener unavailable</p>
            <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#141219]/70">
              Windows notification access is unavailable in this configuration
              {summary.reason ? ` (${summary.reason})` : ''}.
            </p>
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                onRefresh()
              }}
              className="mt-2.5 h-[25px] rounded-full bg-black/[0.16] px-3 text-[10.5px] font-semibold text-[#141219] hover:bg-black/[0.24]"
            >
              Check again
            </button>
          </div>
        ) : summary.permission === 'denied' ? (
          <div className="relative my-auto flex flex-col items-center px-4 text-center">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-[#B91C1C]/15 text-[#991B1B]">
              <ShieldWarning size={18} weight="duotone" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold text-[#141219]">Notification access is blocked</p>
            <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#141219]/70">
              Allow notification access for Clipdesk in Windows Privacy settings, then retry.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  halt(e)
                  onOpenPrivacy()
                }}
                className="h-[25px] rounded-full bg-black/[0.16] px-3 text-[10.5px] font-semibold text-[#141219] hover:bg-black/[0.24]"
              >
                Open settings
              </button>
              <button
                type="button"
                onClick={(e) => {
                  halt(e)
                  onRefresh()
                }}
                className="h-[25px] rounded-full bg-black/[0.1] px-3 text-[10.5px] font-semibold text-[#141219] hover:bg-black/[0.16]"
              >
                Retry
              </button>
            </div>
          </div>
        ) : !summary.enabled ? (
          <div className="relative my-auto flex flex-col items-center px-4 text-center">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.1] text-[#141219]/75">
              <BellSlash size={18} weight="duotone" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold text-[#141219]">Notification history is off</p>
            <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#141219]/70">
              Capture Windows alerts locally while Clipdesk runs so dismissed banners remain here.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                halt(e)
                onEnable()
              }}
              className="mt-2.5 h-[26px] rounded-full bg-black/[0.16] px-3.5 text-[10.5px] font-semibold text-[#141219] transition-colors hover:bg-black/[0.24] disabled:opacity-50"
            >
              {busy ? 'Requesting access…' : 'Enable notification history'}
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="relative my-auto flex flex-col items-center px-4 text-center">
            <div className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.1] text-[#141219]/75">
              <BellRinging size={18} weight="duotone" />
            </div>
            <p className="mt-2 text-[12.5px] font-bold text-[#141219]">
              {entries.length === 0 ? 'Inbox is empty' : 'No matching notifications'}
            </p>
            <p className="mt-1 max-w-[270px] text-[10.5px] leading-relaxed text-[#141219]/70">
              {entries.length === 0
                ? 'New alerts captured while Clipdesk runs will appear here automatically.'
                : 'Try clearing your filter or search query.'}
            </p>
          </div>
        ) : (
          <div
            onWheel={(e) => e.stopPropagation()}
            className="relative min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filtered.map((entry) => {
              const unread = entry.readAt === null
              const showText = summary.savePreviews && (Boolean(entry.title) || Boolean(entry.body))
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={(e) => {
                    halt(e)
                    if (unread) onMarkRead(entry.id)
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-[9px] border px-2.5 py-[7px] text-left transition-colors ${
                    unread
                      ? 'border-black/[0.1] bg-black/[0.095] hover:bg-black/[0.14]'
                      : 'border-black/[0.05] bg-black/[0.045] hover:bg-black/[0.08]'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`mt-[8px] h-[5.5px] w-[5.5px] shrink-0 rounded-full ${
                      unread ? 'bg-[#141219]/75' : 'bg-transparent'
                    }`}
                  />
                  <AppBrandIcon
                    sourceAppId={entry.sourceAppId}
                    sourceName={entry.sourceName}
                    sourceIcon={entry.sourceIcon}
                    size={22}
                    tone="light"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-[11.5px] font-semibold ${unread ? 'text-[#141219]' : 'text-[#141219]/72'}`}>
                        {entry.sourceName}
                      </span>
                      <span className="shrink-0 text-[9.5px] font-medium tabular-nums text-[#141219]/55">
                        {formatNotifTime(entry.createdAt || entry.capturedAt)}
                      </span>
                    </div>
                    {showText && (
                      <div className="mt-0.5 space-y-0.5">
                        {entry.title && (
                          <p className={`truncate text-[11px] font-semibold ${unread ? 'text-[#141219]/90' : 'text-[#141219]/62'}`}>
                            {entry.title}
                          </p>
                        )}
                        {entry.body && (
                          <p className="line-clamp-2 text-[10px] font-medium leading-snug text-[#141219]/68">{entry.body}</p>
                        )}
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
