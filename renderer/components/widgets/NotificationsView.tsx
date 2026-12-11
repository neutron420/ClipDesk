import React from 'react'
import { AlertCircle, Bell, BellOff, CheckCheck, ExternalLink, RefreshCw, Settings as Cog, ShieldAlert } from 'lucide-react'
import { AppBrandIcon } from './AppBrandIcon'
import type { NotificationEntry, NotificationSummary } from '../../hooks/useNotifications'

export const NOTIFICATIONS_WIDTH = 460
export const NOTIFICATIONS_HEIGHT = 342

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
  const showInbox = summary.enabled && summary.permission === 'allowed'

  return (
    <div className="flex h-full flex-col" onClick={halt}>
      {/* Header */}
      <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <span className="grid h-[22px] w-[22px] place-items-center rounded-[7px] bg-[#FF3B30]/20 text-[#FF453A]">
            <Bell size={12} strokeWidth={2.2} />
          </span>
          <h2 className="text-[14px] font-semibold text-white">Notifications</h2>
          {summary.unreadCount > 0 && (
            <span className="rounded-full bg-[#0A84FF]/20 px-2 py-[2px] text-[10px] font-semibold tabular-nums text-[#60A5FA]">
              {summary.unreadCount} unread
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showInbox && entries.length > 0 && (
            <button
              type="button"
              disabled={summary.unreadCount === 0}
              onClick={(e) => {
                halt(e)
                onMarkAllRead()
              }}
              className="inline-flex h-[24px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white disabled:opacity-35"
            >
              <CheckCheck size={11} strokeWidth={2.2} />
              Mark all read
            </button>
          )}
          <button
            type="button"
            aria-label="Notification settings"
            title="Notification history settings"
            onClick={(e) => {
              halt(e)
              onOpenSettings()
            }}
            className="grid h-[24px] w-[24px] place-items-center rounded-full bg-white/[0.07] text-white/60 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            <Cog size={12} strokeWidth={2.1} />
          </button>
        </div>
      </div>

      {/* Body states */}
      {!summary.supported || summary.permission === 'unavailable' ? (
        <div className="my-auto flex flex-col items-center px-6 text-center">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.07] text-white/55">
            <AlertCircle size={18} />
          </div>
          <p className="mt-2.5 text-[13px] font-semibold text-white">Notification listener unavailable</p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Windows notification access is unavailable in this build or system configuration
            {summary.reason ? ` (${summary.reason})` : ''}.
          </p>
          <button
            type="button"
            onClick={(e) => {
              halt(e)
              onRefresh()
            }}
            className="mt-3 inline-flex h-[26px] items-center gap-1.5 rounded-full bg-white/[0.1] px-3 text-[11px] font-medium text-white hover:bg-white/[0.16]"
          >
            <RefreshCw size={11} />
            Check again
          </button>
        </div>
      ) : summary.permission === 'denied' ? (
        <div className="my-auto flex flex-col items-center px-6 text-center">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-[#FF453A]/15 text-[#FF453A]">
            <ShieldAlert size={18} />
          </div>
          <p className="mt-2.5 text-[13px] font-semibold text-white">Notification access is blocked</p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Allow notification access for desktop apps / Clipdesk in Windows Privacy settings, then check again.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                onOpenPrivacy()
              }}
              className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-white px-3 text-[11px] font-semibold text-black hover:bg-white/90"
            >
              Open Windows settings
              <ExternalLink size={10} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                onRefresh()
              }}
              className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-white/[0.1] px-3 text-[11px] font-medium text-white hover:bg-white/[0.16]"
            >
              Retry
            </button>
          </div>
        </div>
      ) : !summary.enabled ? (
        <div className="my-auto flex flex-col items-center px-6 text-center">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.07] text-white/60">
            <BellOff size={18} />
          </div>
          <p className="mt-2.5 text-[13px] font-semibold text-white">Notification history is off</p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Capture alerts locally while Clipdesk runs so dismissed Windows banners stay visible here. Message previews
            remain off by default.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={(e) => {
              halt(e)
              onEnable()
            }}
            className="mt-3 inline-flex h-[28px] items-center gap-1.5 rounded-full bg-white px-3.5 text-[11.5px] font-semibold text-black transition-opacity hover:bg-white/90 disabled:opacity-50"
          >
            {busy ? 'Requesting access…' : 'Enable notification history'}
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="my-auto flex flex-col items-center px-6 text-center">
          <div className="grid h-10 w-10 place-items-center rounded-full bg-[#30D158]/15 text-[#30D158]">
            <Bell size={18} />
          </div>
          <p className="mt-2.5 text-[13px] font-semibold text-white">Inbox is empty</p>
          <p className="mt-1 text-[11px] leading-relaxed text-white/45">
            Permission granted. New alerts captured while Clipdesk runs will stay here even after you dismiss their
            Windows banner.
          </p>
        </div>
      ) : (
        <div
          onWheel={(e) => e.stopPropagation()}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin]"
        >
          {entries.map((entry) => {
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
                className={`flex w-full items-start gap-2.5 rounded-[12px] px-3 py-2.5 text-left transition-colors ${
                  unread
                    ? 'bg-white/[0.08] hover:bg-white/[0.11]'
                    : 'bg-white/[0.035] hover:bg-white/[0.065]'
                }`}
              >
                <span
                  aria-hidden
                  className={`mt-[11px] h-[6px] w-[6px] shrink-0 rounded-full ${
                    unread ? 'bg-[#0A84FF]' : 'bg-transparent'
                  }`}
                />
                <AppBrandIcon
                  sourceAppId={entry.sourceAppId}
                  sourceName={entry.sourceName}
                  sourceIcon={entry.sourceIcon}
                  size={28}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[12px] font-semibold ${unread ? 'text-white' : 'text-white/70'}`}>
                      {entry.sourceName}
                    </span>
                    <span className="shrink-0 text-[10px] tabular-nums text-white/40">
                      {formatNotifTime(entry.createdAt || entry.capturedAt)}
                    </span>
                  </div>
                  {showText && (
                    <div className="mt-0.5 space-y-0.5">
                      {entry.title && (
                        <p className={`truncate text-[11.5px] font-medium ${unread ? 'text-white/90' : 'text-white/60'}`}>
                          {entry.title}
                        </p>
                      )}
                      {entry.body && (
                        <p className="line-clamp-2 text-[11px] leading-snug text-white/45">{entry.body}</p>
                      )}
                    </div>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
