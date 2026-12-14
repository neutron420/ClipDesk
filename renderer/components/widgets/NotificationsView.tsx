import React, { useMemo, useState } from 'react'
import {
  BellRinging,
  BellSlash,
  Checks,
  MagnifyingGlass,
  PushPin,
  ShieldWarning,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react'
import { CHROME_X, CHROME_Y } from '../notch/NotchChassis'
import { AppBrandIcon } from './AppBrandIcon'
import type { NotificationEntry, NotificationSummary } from '../../hooks/useNotifications'

export const NOTIFICATIONS_WIDTH = CHROME_X + 412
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
  onTogglePin: (id: string) => void
  onDelete: (id: string) => void
  onClear: () => void
  onOpenSettings: () => void
  onOpenPrivacy: () => void
}

/**
 * Single-card light lavender Notifications inbox matching Keep Awake's palette
 * (#bcb4cd -> #ada6c3 -> #bcb6cf) with compact Read all / Clear controls,
 * per-row Pin & Delete buttons, and transparent app icons.
 */
export const NotificationsView: React.FC<NotificationsViewProps> = ({
  summary,
  entries,
  busy,
  onEnable,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  onTogglePin,
  onDelete,
  onClear,
  onOpenPrivacy,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread' | 'pinned'>('all')
  const [query, setQuery] = useState('')
  const showInbox = summary.enabled && summary.permission === 'allowed'

  const pinnedCount = useMemo(() => entries.filter((e) => e.pinned).length, [entries])
  const unpinnedCount = entries.length - pinnedCount

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries
      .filter((e) => {
        if (filter === 'unread' && e.readAt !== null) return false
        if (filter === 'pinned' && !e.pinned) return false
        if (!q) return true
        return (
          e.sourceName.toLowerCase().includes(q) ||
          (e.title ?? '').toLowerCase().includes(q) ||
          (e.body ?? '').toLowerCase().includes(q)
        )
      })
      .sort(
        (a, b) =>
          Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
          (b.createdAt || b.capturedAt) - (a.createdAt || a.capturedAt),
      )
  }, [entries, filter, query])

  return (
    <section
      aria-label="Notifications"
      onClick={halt}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-[14px] border border-black/10 bg-[linear-gradient(118deg,#bcb4cd,#ada6c3_56%,#bcb6cf)] px-3 pb-2.5 pt-2 text-[#211e2b] shadow-[inset_0_1px_1px_#ffffff42]"
    >
      <div className="mx-auto mb-2 h-[2.5px] w-[18px] shrink-0 rounded-full bg-[#211e2b]/20" aria-hidden />

      {showInbox && (
        <div className="mb-2 flex shrink-0 flex-col gap-1.5">
          {/* Compact Search + Action Buttons */}
          <div className="flex items-center gap-1.5">
            <div className="flex h-[27px] min-w-0 flex-1 items-center gap-1.5 rounded-[9px] border border-black/[0.08] bg-white/[0.24] px-2.5 focus-within:border-[#474255]/35 focus-within:bg-white/[0.34]">
              <MagnifyingGlass size={11.5} weight="bold" className="shrink-0 text-[#211e2b]/55" />
              <input
                type="text"
                value={query}
                placeholder="Search notifications"
                onChange={(e) => setQuery(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-[#211e2b] outline-none placeholder:text-[#211e2b]/45"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="grid h-[14px] w-[14px] place-items-center rounded-full text-[#211e2b]/55 hover:bg-black/10 hover:text-[#211e2b]"
                >
                  <X size={9.5} weight="bold" />
                </button>
              )}
            </div>

            <button
              type="button"
              aria-label="Read all notifications"
              title="Mark all as read"
              disabled={busy || summary.unreadCount === 0}
              onClick={(e) => {
                halt(e)
                onMarkAllRead()
              }}
              className="flex h-[27px] shrink-0 items-center gap-1 rounded-[9px] bg-white/[0.28] px-2.5 text-[10.5px] font-semibold text-[#211e2b] transition-colors hover:bg-white/[0.42] disabled:cursor-default disabled:opacity-40"
            >
              <Checks size={11.5} weight="bold" />
              <span>Read all</span>
            </button>

            <button
              type="button"
              aria-label="Clear notifications"
              title={pinnedCount > 0 ? 'Clear unpinned notifications' : 'Clear notifications'}
              disabled={busy || unpinnedCount === 0}
              onClick={(e) => {
                halt(e)
                onClear()
              }}
              className="flex h-[27px] shrink-0 items-center gap-1 rounded-[9px] bg-[#474255]/85 px-2.5 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#363141] disabled:cursor-default disabled:opacity-40"
            >
              <Trash size={11} weight="duotone" />
              <span>Clear</span>
            </button>
          </div>

          {/* Inline Filter Pills */}
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'All', count: entries.length },
                { id: 'unread', label: 'Unread', count: summary.unreadCount },
                ...(pinnedCount > 0 ? [{ id: 'pinned' as const, label: 'Pinned', count: pinnedCount }] : []),
              ] as { id: 'all' | 'unread' | 'pinned'; label: string; count: number }[]
            ).map((tab) => {
              const active = filter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`flex h-[21px] items-center gap-1 rounded-full px-2.5 text-[10px] transition-colors ${
                    active
                      ? 'bg-white/[0.38] font-semibold text-[#181520] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
                      : 'font-medium text-[#211e2b]/70 hover:bg-white/[0.2] hover:text-[#181520]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="tabular-nums opacity-70">{tab.count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {!summary.supported || summary.permission === 'unavailable' ? (
        <div className="my-auto flex flex-col items-center px-4 text-center">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.26] text-[#474255]">
            <WarningCircle size={18} weight="duotone" />
          </div>
          <p className="mt-2 text-[12.5px] font-bold text-[#211e2b]">Notification listener unavailable</p>
          <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#211e2b]/70">
            Windows notification access is unavailable in this configuration
            {summary.reason ? ` (${summary.reason})` : ''}.
          </p>
          <button
            type="button"
            onClick={(e) => {
              halt(e)
              onRefresh()
            }}
            className="mt-2.5 h-[25px] rounded-full bg-[#474255]/85 px-3 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#363141]"
          >
            Check again
          </button>
        </div>
      ) : summary.permission === 'denied' ? (
        <div className="my-auto flex flex-col items-center px-4 text-center">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-[#B91C1C]/15 text-[#881337]">
            <ShieldWarning size={18} weight="duotone" />
          </div>
          <p className="mt-2 text-[12.5px] font-bold text-[#211e2b]">Notification access is blocked</p>
          <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#211e2b]/70">
            Allow notification access for Clipdesk in Windows Privacy settings, then retry.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                onOpenPrivacy()
              }}
              className="h-[25px] rounded-full bg-[#474255]/85 px-3 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#363141]"
            >
              Open settings
            </button>
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                onRefresh()
              }}
              className="h-[25px] rounded-full bg-white/[0.28] px-3 text-[10.5px] font-semibold text-[#211e2b] transition-colors hover:bg-white/[0.42]"
            >
              Retry
            </button>
          </div>
        </div>
      ) : !summary.enabled ? (
        <div className="my-auto flex flex-col items-center px-4 text-center">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.26] text-[#474255]">
            <BellSlash size={18} weight="duotone" />
          </div>
          <p className="mt-2 text-[12.5px] font-bold text-[#211e2b]">Notification history is off</p>
          <p className="mt-1 max-w-[290px] text-[10.5px] leading-relaxed text-[#211e2b]/70">
            Capture Windows notifications locally while Clipdesk runs so dismissed banners stay accessible here.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={(e) => {
              halt(e)
              onEnable()
            }}
            className="mt-2.5 h-[26px] rounded-full bg-[#474255]/85 px-3.5 text-[10.5px] font-semibold text-white transition-colors hover:bg-[#363141] disabled:opacity-50"
          >
            {busy ? 'Requesting access…' : 'Enable notification history'}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="my-auto flex flex-col items-center px-4 text-center">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.26] text-[#474255]">
            <BellRinging size={18} weight="duotone" />
          </div>
          <p className="mt-2 text-[12.5px] font-bold text-[#211e2b]">
            {entries.length === 0 ? 'Inbox is empty' : 'No matching notifications'}
          </p>
          <p className="mt-1 max-w-[270px] text-[10.5px] leading-relaxed text-[#211e2b]/70">
            {entries.length === 0
              ? 'New notifications captured while Clipdesk runs will appear here automatically.'
              : 'Try clearing your filter or search query.'}
          </p>
        </div>
      ) : (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {filtered.map((entry) => {
            const unread = entry.readAt === null
            const pinned = Boolean(entry.pinned)
            const showText = summary.savePreviews && (Boolean(entry.title) || Boolean(entry.body))
            return (
              <div
                key={entry.id}
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  halt(e)
                  if (unread) onMarkRead(entry.id)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    if (unread) onMarkRead(entry.id)
                  }
                }}
                className={`group flex w-full cursor-pointer items-start gap-2 rounded-[10px] border px-2.5 py-[6.5px] text-left transition-colors ${
                  pinned
                    ? 'border-[#474255]/25 bg-white/[0.34] hover:bg-white/[0.42]'
                    : unread
                      ? 'border-black/[0.08] bg-white/[0.26] hover:bg-white/[0.36]'
                      : 'border-black/[0.05] bg-white/[0.14] hover:bg-white/[0.24]'
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-[7.5px] h-[5px] w-[5px] shrink-0 rounded-full ${
                    unread ? 'bg-[#474255]' : 'bg-transparent'
                  }`}
                />
                <AppBrandIcon
                  sourceAppId={entry.sourceAppId}
                  sourceName={entry.sourceName}
                  sourceIcon={entry.sourceIcon}
                  size={20}
                  tone="light"
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`truncate text-[11.5px] font-semibold ${unread ? 'text-[#211e2b]' : 'text-[#211e2b]/75'}`}>
                      {entry.sourceName}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="text-[9.5px] font-medium tabular-nums text-[#211e2b]/55">
                        {formatNotifTime(entry.createdAt || entry.capturedAt)}
                      </span>
                      <button
                        type="button"
                        aria-label={pinned ? 'Unpin notification' : 'Pin notification'}
                        title={pinned ? 'Unpin notification' : 'Pin notification'}
                        onClick={(e) => {
                          halt(e)
                          onTogglePin(entry.id)
                        }}
                        className={`grid h-[18px] w-[18px] place-items-center rounded-[5px] transition-colors ${
                          pinned
                            ? 'bg-[#474255]/85 text-white'
                            : 'text-[#211e2b]/45 opacity-70 hover:bg-black/10 hover:text-[#211e2b] group-hover:opacity-100 group-focus-within:opacity-100'
                        }`}
                      >
                        <PushPin size={10.5} weight={pinned ? 'fill' : 'bold'} />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete notification"
                        title="Delete notification"
                        onClick={(e) => {
                          halt(e)
                          onDelete(entry.id)
                        }}
                        className="grid h-[18px] w-[18px] place-items-center rounded-[5px] text-[#211e2b]/45 opacity-70 transition-colors hover:bg-[#991b1b]/15 hover:text-[#991b1b] group-hover:opacity-100 group-focus-within:opacity-100"
                      >
                        <X size={10.5} weight="bold" />
                      </button>
                    </div>
                  </div>
                  {showText && (
                    <div className="mt-0.5 space-y-0.5">
                      {entry.title && (
                        <p className={`truncate text-[11px] font-semibold ${unread ? 'text-[#211e2b]/90' : 'text-[#211e2b]/65'}`}>
                          {entry.title}
                        </p>
                      )}
                      {entry.body && (
                        <p className="line-clamp-2 text-[10px] font-medium leading-snug text-[#211e2b]/70">{entry.body}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
