import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, Bot, ChevronDown, ChevronLeft, ChevronRight, FolderOpen, Heart, LayoutGrid, type LucideIcon, PanelsTopLeft, Plus, Settings as Cog, X } from 'lucide-react'
import { useAgentActivity, type AgentKind } from '../../hooks/useAgentActivity'
import { useNotifications } from '../../hooks/useNotifications'
import { pickCustomApp, useAllApps, useAppInfo, useTopApps } from '../../hooks/useTopApps'
import { AppBarIcon } from './AppsRow'
import { AppBrandIcon } from './AppBrandIcon'
import { AgentMark } from './AgentMark'
import type { DockSide } from '../notch/ViewSwitcher'
import type { AppsSide, DeskApps } from './AppsRow'

const spring = { type: 'spring' as const, stiffness: 420, damping: 34 }

/** The page's content height; the notch's Settings size follows it. */
export const SETTINGS_PANE = 276

/** Default, a soft charcoal notch; Glass, a live blur of what is behind. */
export type NotchStyle = 'black' | 'glass'

/** Left, centre or right along the top edge. */
export type NotchAlign = 'left' | 'center' | 'right'

export interface Settings {
  showMusic: boolean
  showTasks: boolean
  showFocus: boolean
  ambientVideo: boolean
  startOnBoot: boolean
  notchStyle: NotchStyle
  notchAlign?: NotchAlign
  dockSide: DockSide
  hiddenViews: string[]
  workspaceCards?: WorkspaceCardId[]
  catchScreenshots: boolean
  showHud?: boolean
  showAgentActivity?: boolean
  askAgents?: boolean
  deskApps: DeskApps
  favoriteApps: string[]
  appsOn: string[]
  appsSide: AppsSide | 'auto'
  focusMinutes: number
  timerSound?: boolean
  selectedDisplayId?: string
  hideOnFullscreen?: boolean
  tuckForBrowsers?: boolean
  shrinkOverApps?: boolean
  shrinkApps?: string[]
  hideInScreenshots?: boolean
  autoCheckUpdates?: boolean
  dockSize?: DockSize
}

export type DockSize = 'default' | 'large' | 'larger'
export const DOCK_SCALE: Record<DockSize, number> = { default: 1, large: 1.25, larger: 1.5 }

export const DEFAULT_SETTINGS: Settings = {
  showMusic: true,
  showTasks: true,
  showFocus: false,
  ambientVideo: true,
  startOnBoot: true,
  notchStyle: 'black',
  notchAlign: 'center',
  dockSide: 'bottom',
  hiddenViews: [],
  workspaceCards: ['tasks', 'focus', 'notepad', 'calendar'],
  catchScreenshots: true,
  showHud: true,
  showAgentActivity: true,
  askAgents: false,
  deskApps: 'most',
  favoriteApps: [],
  appsOn: ['files'],
  appsSide: 'auto',
  focusMinutes: 45,
  timerSound: true,
  selectedDisplayId: 'primary',
  hideOnFullscreen: true,
  tuckForBrowsers: false,
  shrinkOverApps: false,
  shrinkApps: [],
  hideInScreenshots: false,
  autoCheckUpdates: true,
  dockSize: 'default',
}

export type WorkspaceCardId = 'tasks' | 'focus' | 'notepad' | 'calendar'

const WORKSPACE_CARD_OPTIONS: { id: WorkspaceCardId; label: string; detail: string }[] = [
  { id: 'tasks', label: "Today's tasks", detail: 'Task list, priorities, and subtasks' },
  { id: 'focus', label: 'Focus timer', detail: 'Dot-matrix countdown linked to your tasks' },
  { id: 'notepad', label: 'Notepad', detail: 'Quick notes and scratchpad with copy' },
  { id: 'calendar', label: 'Calendar & reminders', detail: '7-day strip, meetings and scheduled reminders' },
]

/** Switchable top-bar tabs by view id. */
const VIEWS = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'desk', label: 'Week' },
  { id: 'insights', label: 'Insights' },
  { id: 'files', label: 'Files' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'music', label: 'Spotify' },
  { id: 'agents', label: 'Agents' },
] as const

const halt = (event: React.SyntheticEvent) => event.stopPropagation()

// ── Building blocks ─────────────────────────────────────────────────────────

/** Apple System Settings-style rounded-square icon tile. */
const IconBadge: React.FC<{ color: string; icon: LucideIcon; size?: 'sm' | 'lg' }> = ({ color, icon: Icon, size = 'sm' }) => (
  <span
    style={{ background: color }}
    className={`grid shrink-0 place-items-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_1px_2px_rgba(0,0,0,0.28)] ${
      size === 'lg' ? 'h-[34px] w-[34px] rounded-[9px]' : 'h-[20px] w-[20px] rounded-[6px]'
    }`}
  >
    <Icon size={size === 'lg' ? 18 : 12} strokeWidth={2.1} />
  </span>
)

/** A switch, iOS-style: Apple green when on with a crisp white thumb. */
const Switch: React.FC<{ on: boolean; disabled?: boolean; onChange: (on: boolean) => void; label: string }> = ({ on, disabled, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={(event) => {
      halt(event)
      onChange(!on)
    }}
    className={`relative h-[20px] w-[36px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-35 ${on ? 'bg-[#30D158]' : 'bg-white/[0.14]'}`}
  >
    <motion.span
      layout
      transition={spring}
      className={`absolute top-[2px] h-[16px] w-[16px] rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.35)] ${on ? 'right-[2px] bg-white' : 'left-[2px] bg-white/75'}`}
    />
  </button>
)

/** One choice out of a few, as a segmented control with a sliding highlight. */
function Segmented<T extends string>({
  options,
  value,
  onChange,
  id,
  disabled = [],
  disabledTitle,
}: {
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
  id: string
  /** Options that cannot be picked right now (taken by something else). */
  disabled?: readonly string[]
  disabledTitle?: string
}) {
  return (
    <div className="flex shrink-0 rounded-[9px] bg-white/[0.07] p-[2px]">
      {options.map((option) => {
        const on = option.id === value
        const off = disabled.includes(option.id)
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            disabled={off}
            title={off ? disabledTitle : undefined}
            onClick={(event) => {
              halt(event)
              onChange(option.id)
            }}
            className="relative h-[22px] whitespace-nowrap px-2.5 text-[11px] font-medium disabled:cursor-default disabled:opacity-25"
          >
            {on && <motion.span layoutId={`seg-${id}`} transition={spring} className="absolute inset-0 rounded-[7px] bg-white/[0.16]" />}
            <span className={`relative transition-colors ${on ? 'text-white' : 'text-white/45 hover:text-white/75'}`}>{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Several of a few, as chips. */
const Chips: React.FC<{
  options: { id: string; label: string; icon?: React.ReactNode; disabled?: boolean; title?: string }[]
  value: string[]
  onToggle: (id: string) => void
}> = ({
  options,
  value,
  onToggle,
}) => (
  <div className="flex flex-wrap gap-1">
    {options.map((option) => {
      const on = value.includes(option.id)
      return (
        <button
          key={option.id}
          type="button"
          aria-pressed={on}
          disabled={option.disabled}
          title={option.title}
          onClick={(event) => {
            halt(event)
            onToggle(option.id)
          }}
          className={`inline-flex h-[22px] items-center gap-1.5 rounded-full px-2.5 text-[10.5px] font-medium transition-colors disabled:opacity-30 ${
            on ? 'bg-white text-black' : 'bg-white/[0.07] text-white/55 hover:text-white'
          }`}
        >
          {option.icon}
          {option.label}
        </button>
      )
    })}
  </div>
)

/** One setting: what it is, a line on what it does, and its control. */
const Row: React.FC<{ title: string; detail?: string; icon?: React.ReactNode; children?: React.ReactNode; below?: React.ReactNode }> = ({ title, detail, icon, children, below }) => (
  <div className="px-3 py-2.5">
    <div className="flex min-h-[22px] items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="grid shrink-0 place-items-center">{icon}</span>}
        <div className="min-w-0">
          <div className="text-[12.5px] text-white/90">{title}</div>
          {detail && <div className="mt-0.5 text-[10.5px] leading-snug text-white/40">{detail}</div>}
        </div>
      </div>
      {children}
    </div>
    {below && <div className="mt-2">{below}</div>}
  </div>
)

/** The apps to shrink over, picked from the ones open right now: tap one to
 *  add it, tap a picked one to remove it. Stored by process name. */
type RunningApp = { exe: string; name: string; icon: string | null }
const AppPicker: React.FC<{ apps: string[]; onChange: (apps: string[]) => void }> = ({ apps, onChange }) => {
  const [running, setRunning] = useState<RunningApp[] | null>(null)
  useEffect(() => {
    void window.bridge?.invoke<RunningApp[]>('apps:running').then((list) => setRunning(list ?? []))
  }, [])
  const picked = (exe: string) => apps.some((app) => app.toLowerCase() === exe.toLowerCase())
  const info = (exe: string) => running?.find((app) => app.exe.toLowerCase() === exe.toLowerCase())
  const others = (running ?? []).filter((app, i, all) => !picked(app.exe) && all.findIndex((a) => a.exe === app.exe) === i)

  const chip = (exe: string, on: boolean) => {
    const app = info(exe)
    return (
      <button
        key={exe}
        type="button"
        aria-pressed={on}
        title={on ? `Stop shrinking over ${app?.name ?? exe}` : `Shrink over ${app?.name ?? exe}`}
        onClick={(event) => {
          halt(event)
          onChange(on ? apps.filter((a) => a.toLowerCase() !== exe.toLowerCase()) : [...apps, exe])
        }}
        className={`flex h-[24px] items-center gap-1.5 rounded-full px-2 text-[11px] transition-colors ${
          on ? 'bg-white/[0.16] text-white hover:bg-white/[0.22]' : 'border border-dashed border-white/15 text-white/55 hover:text-white'
        }`}
      >
        {app?.icon && <img src={app.icon} alt="" className="h-3.5 w-3.5" />}
        {app?.name ?? exe}
        <span className="text-white/40">{on ? '×' : '+'}</span>
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {apps.length > 0 && <div className="flex flex-wrap gap-1.5">{apps.map((exe) => chip(exe, true))}</div>}
      <div className="flex flex-wrap gap-1.5">
        {running === null ? (
          <span className="text-[10.5px] text-white/35">Looking for open apps…</span>
        ) : others.length ? (
          others.map((app) => chip(app.exe, false))
        ) : (
          <span className="text-[10.5px] text-white/35">Open an app, then come back to add it.</span>
        )}
      </div>
    </div>
  )
}

/** Rows grouped on one card, hairlines between them, the way iOS groups settings. */
const Group: React.FC<{ children: React.ReactNode; note?: string }> = ({ children, note }) => (
  <div className="mb-3">
    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-[12px] bg-white/[0.045]">{children}</div>
    {note && <p className="mt-1.5 px-3 text-[10px] leading-snug text-white/35">{note}</p>}
  </div>
)

/** The rarely-needed settings, folded away until asked for. */
const More: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="mb-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={(event) => {
          halt(event)
          setOpen((o) => !o)
        }}
        className="flex h-[28px] w-full items-center justify-between rounded-[12px] bg-white/[0.045] px-3 text-[12px] text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white"
      >
        {label}
        <ChevronDown size={14} strokeWidth={2} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  )
}

// ── Sections ────────────────────────────────────────────────────────────────

/** The blocks of settings; a sidebar section shows one or more of them. */
type PartId = 'agents' | 'workspaceCards' | 'closed' | 'notifications' | 'apps' | 'tabs' | 'look' | 'general'
export type SectionId = 'agents' | 'notch' | 'notifications' | 'layout' | 'general'

function AgentConnections() {
  const { installed } = useAgentActivity()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const configure = async (kind: AgentKind) => {
    setBusy(true)
    setError('')
    try {
      await window.bridge.invoke('agent:configure', kind, !installed.includes(kind))
    } catch (e) {
      setError(String(e).split('Error: ').pop() || 'Could not update hooks.')
    } finally { setBusy(false) }
  }
  const hookAgents = ['claude', 'codex', 'grok', 'antigravity'] as const
  const details: Record<(typeof hookAgents)[number], string> = {
    claude: 'Messages after a tool call or at turn end',
    codex: 'Queue the next prompt',
    grok: 'Pre-tool approvals, post-tool replies & live steps',
    antigravity: 'Queue at turn end · Approve in app',
  }
  const titles: Record<(typeof hookAgents)[number], string> = {
    claude: 'Claude Code',
    codex: 'Codex',
    grok: 'Grok Build',
    antigravity: 'Antigravity',
  }
  return <Group note="Connect adds local hooks so running agents (agy, claude, codex, grok, devin) sync automatically with your open terminal. Optional wrapper: clipdesk <agent>.">
    {hookAgents.map(kind => (
      <Row
        key={kind}
        icon={<AgentMark kind={kind} size={17} />}
        title={titles[kind]}
        detail={details[kind]}>
        <button disabled={busy} className="rounded-full bg-white/10 px-3 py-1 text-[11px] hover:bg-white/20 disabled:opacity-50" onClick={() => void configure(kind)}>
          {installed.includes(kind) ? 'Disconnect' : 'Connect'}
        </button>
      </Row>
    ))}
    <Row
      icon={<AgentMark kind="devin" size={17} />}
      title="Devin"
      detail="Auto-detected from ~/.devin/cli/sessions · Reply with devin --resume">
      <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-medium text-white/60">Auto</span>
    </Row>
    {error && <p role="alert" className="p-2 text-[11px] text-red-300">{error}</p>}
  </Group>
}

function PinnedAppsManager({
  favorites,
  onChange,
}: {
  favorites: string[]
  onChange: (next: string[]) => void
}) {
  const apps = useAppInfo(favorites)
  const all = useAllApps()
  const top = useTopApps(favorites.length === 0)
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const ordered = favorites.flatMap((id) => apps.filter((a) => a.id === id))
  const matches = (all ?? [])
    .filter((a) => !favorites.includes(a.id) && (!query.trim() || a.name.toLowerCase().includes(query.trim().toLowerCase())))
    .slice(0, 8)
  const matchIcons = useAppInfo(adding ? matches.map((a) => a.id) : [])

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...favorites]
    const target = idx + dir
    if (target < 0 || target >= next.length) return
    ;[next[idx], next[target]] = [next[target], next[idx]]
    onChange(next)
  }

  return (
    <div className="space-y-1.5">
      {ordered.length === 0 ? (
        <div className="flex items-center justify-between gap-2 text-[11px] text-white/45">
          <span>No custom apps pinned yet.</span>
          {top && top.length > 0 && (
            <button
              type="button"
              onClick={() => onChange(top.slice(0, 4).map((a) => a.id))}
              className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-[10.5px] font-medium text-white/75 hover:bg-white/[0.15] hover:text-white"
            >
              Import top 4
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {ordered.map((app, i) => (
            <div
              key={app.id}
              className="inline-flex h-[26px] items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-white/[0.06] pl-1.5 pr-1 text-[11px] text-white/85"
            >
              <AppBarIcon app={app} size={14} />
              <span className="max-w-[96px] truncate">{app.name}</span>
              <button
                type="button"
                disabled={i === 0}
                aria-label={`Move ${app.name} left`}
                onClick={() => move(i, -1)}
                className="grid size-[15px] place-items-center rounded text-white/45 hover:bg-white/[0.1] hover:text-white disabled:opacity-20"
              >
                <ChevronLeft size={10} />
              </button>
              <button
                type="button"
                disabled={i === ordered.length - 1}
                aria-label={`Move ${app.name} right`}
                onClick={() => move(i, 1)}
                className="grid size-[15px] place-items-center rounded text-white/45 hover:bg-white/[0.1] hover:text-white disabled:opacity-20"
              >
                <ChevronRight size={10} />
              </button>
              <button
                type="button"
                aria-label={`Remove ${app.name}`}
                onClick={() => onChange(favorites.filter((id) => id !== app.id))}
                className="grid size-[15px] place-items-center rounded text-white/45 hover:bg-red-500/25 hover:text-red-300"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/75 hover:bg-white/[0.14] hover:text-white"
        >
          <Plus size={10.5} />
          {adding ? 'Close search' : 'Add from Start'}
        </button>
        <button
          type="button"
          onClick={() => void pickCustomApp().then((app) => app && !favorites.includes(app.id) && onChange([...favorites, app.id]))}
          className="inline-flex h-[22px] items-center gap-1 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/75 hover:bg-white/[0.14] hover:text-white"
        >
          <FolderOpen size={10.5} />
          Browse .exe…
        </button>
      </div>
      {adding && (
        <div className="mt-1 space-y-1 rounded-[9px] border border-white/[0.08] bg-black/30 p-1.5">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type app name…"
            className="w-full rounded-[6px] bg-white/[0.06] px-2 py-1 text-[11px] text-white outline-none placeholder:text-white/35"
          />
          <div className="flex max-h-[96px] flex-wrap gap-1 overflow-y-auto">
            {matches.map((m) => {
              const info = matchIcons.find((x) => x.id === m.id)
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChange([...favorites, m.id])
                    setAdding(false)
                    setQuery('')
                  }}
                  className="inline-flex h-[23px] items-center gap-1.5 rounded-[7px] bg-white/[0.07] px-2 text-[11px] text-white/80 hover:bg-white/[0.16] hover:text-white"
                >
                  {info && <AppBarIcon app={info} size={13} />}
                  <span className="max-w-[110px] truncate">{m.name}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const SECTIONS: {
  id: SectionId
  label: string
  subtitle: string
  color: string
  icon: LucideIcon
  parts: { id: PartId; title: string; more?: boolean }[]
}[] = [
  {
    id: 'notch',
    label: 'Workspace',
    subtitle: 'Choose workspace cards, closed-notch alerts and controls',
    color: 'linear-gradient(180deg, #1E96FF 0%, #007AFF 100%)',
    icon: LayoutGrid,
    parts: [
      { id: 'workspaceCards', title: 'Workspace cards' },
      { id: 'closed', title: 'Closed notch' },
    ],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Capture Windows alerts locally while Clipdesk runs',
    color: 'linear-gradient(180deg, #FF5147 0%, #FF3B30 100%)',
    icon: Bell,
    parts: [{ id: 'notifications', title: '' }],
  },
  {
    id: 'agents',
    label: 'AI agents',
    subtitle: 'Monitor local sessions and connect optional controls',
    color: 'linear-gradient(180deg, #f19974, #bf5935)',
    icon: Bot,
    parts: [{ id: 'agents', title: '' }],
  },
  {
    id: 'layout',
    label: 'Look',
    subtitle: 'How the notch looks, and where it sits.',
    color: 'linear-gradient(180deg, #FF426A 0%, #FF2D55 100%)',
    icon: PanelsTopLeft,
    parts: [{ id: 'look', title: '' }, { id: 'tabs', title: 'Tabs', more: true }, { id: 'apps', title: 'Apps bar', more: true }],
  },
  {
    id: 'general',
    label: 'General',
    subtitle: 'Startup, display, screenshot privacy and updates',
    color: 'linear-gradient(180deg, #8E8E93 0%, #636366 100%)',
    icon: Cog,
    parts: [{ id: 'general', title: '' }],
  },
]

interface SettingsPanelProps {
  settings: Settings
  onChange: React.Dispatch<React.SetStateAction<Settings>>
  /** Optional section to jump to when opened from another view. */
  initialSection?: SectionId
  /** Open the in-notch Update notification card directly. */
  onOpenUpdate?: () => void
}

/** The updater's state, matching main/updater.ts. */
type UpdateState = {
  status: 'dev' | 'store' | 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'installing' | 'error'
  version: string
  next?: string
  releaseNotes?: string[]
  percent?: number
  error?: string
  autoCheck: boolean
  justUpdatedFrom?: string | null
}

/** About Clipdesk card: authoritative version, update status, release actions, and auto-check preference. */
const UpdateRow: React.FC<{ onOpenUpdate?: () => void }> = ({ onOpenUpdate }) => {
  const [update, setUpdate] = useState<UpdateState | null>(null)
  React.useEffect(() => {
    void window.bridge?.invoke<UpdateState>('update:get').then(setUpdate)
    return window.bridge?.on<UpdateState>('update:state', setUpdate)
  }, [])
  if (!update) return null

  const channelLabel =
    update.status === 'store'
      ? 'Microsoft Store edition'
      : update.status === 'dev'
        ? 'Development build'
        : 'GitHub Releases (HTTPS + SHA-512)'

  const statusText = {
    dev: 'Updates run in the installed Windows app',
    store: 'Managed automatically by Microsoft Store',
    idle: 'Up to date · Automatic checking active',
    checking: 'Checking GitHub Releases…',
    none: 'Up to date — latest version installed',
    error: update.error ?? "Couldn't check for updates",
    available: `Version ${update.next ?? ''} available`,
    downloading: `Downloading v${update.next ?? ''} · ${update.percent ?? 0}%`,
    ready: `Version ${update.next ?? ''} ready to install`,
    installing: `Installing v${update.next ?? ''}…`,
  }[update.status]

  const busy = update.status === 'checking' || update.status === 'downloading' || update.status === 'installing' || update.status === 'dev'
  const showAutoToggle = update.status !== 'store'

  return (
    <>
      <Row
        icon={<img src="/logo.png" alt="Clipdesk" className="h-[22px] w-[22px] rounded-[6px] object-cover" />}
        title={`About Clipdesk · Version ${update.version}`}
        detail={`${channelLabel} · ${statusText}`}
        below={
          (update.status === 'available' || update.status === 'downloading' || update.status === 'ready') &&
          update.releaseNotes &&
          update.releaseNotes.length > 0 ? (
            <div className="space-y-1">
              <div className="text-[10.5px] font-medium text-white/75">
                {update.releaseNotes.slice(0, 2).map((line, i) => (
                  <p key={i} className="truncate">• {line}</p>
                ))}
              </div>
              {onOpenUpdate && (
                <button
                  type="button"
                  onClick={(event) => {
                    halt(event)
                    onOpenUpdate()
                  }}
                  className="text-[10.5px] font-medium text-[#64D2FF] hover:underline"
                >
                  Open update details
                </button>
              )}
            </div>
          ) : undefined
        }
      >
        <div className="flex shrink-0 items-center gap-1.5">
          {update.status === 'available' && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  halt(event)
                  void window.bridge?.invoke('update:open-notes')
                }}
                className="h-[24px] shrink-0 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white"
              >
                Notes
              </button>
              <button
                type="button"
                onClick={(event) => {
                  halt(event)
                  void window.bridge?.invoke('update:download')
                }}
                className="h-[24px] shrink-0 rounded-full bg-white px-3 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
              >
                Update Now
              </button>
            </>
          )}
          {update.status === 'ready' && (
            <button
              type="button"
              onClick={(event) => {
                halt(event)
                void window.bridge?.invoke('update:install')
              }}
              className="h-[24px] shrink-0 rounded-full bg-[#30D158] px-3 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
            >
              Restart to Update
            </button>
          )}
          {update.status !== 'store' && update.status !== 'available' && update.status !== 'ready' && (
            <button
              type="button"
              disabled={busy}
              onClick={(event) => {
                halt(event)
                void window.bridge?.invoke('update:check')
              }}
              className="h-[24px] shrink-0 rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white disabled:opacity-35"
            >
              Check for updates
            </button>
          )}
        </div>
      </Row>
      {showAutoToggle && (
        <Row title="Automatic updates" detail="Notify when a new release is available">
          <Switch
            label="Automatic updates"
            on={update.autoCheck}
            onChange={(v) => void window.bridge?.invoke('update:set-auto', v)}
          />
        </Row>
      )}
    </>
  )
}

/** GitHub's mark (Octicons mark-github), for the link to the repo. */
const GitHubMark: React.FC = () => (
  <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden fill="currentColor">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
)

export interface DisplayInfo {
  id: string
  label: string
  bounds: { x: number; y: number; width: number; height: number }
  workArea: { x: number; y: number; width: number; height: number }
  scaleFactor: number
  isPrimary: boolean
}

/**
 * Settings, the way System Settings does it: a short list of sections on the
 * left, one section at a time on the right as grouped rows, and every row
 * saying in plain words what it changes.
 */
export const SettingsPanel: React.FC<SettingsPanelProps> = ({ settings, onChange, initialSection, onOpenUpdate }) => {
  const notif = useNotifications(false)
  const [excludeInput, setExcludeInput] = useState('')
  const [clearedNote, setClearedNote] = useState(false)
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange((prev) => ({ ...prev, [key]: value }))
  const [section, setSection] = useState<SectionId>(initialSection ?? 'notch')
  useEffect(() => {
    if (initialSection) setSection(initialSection)
  }, [initialSection])
  const [displays, setDisplays] = React.useState<DisplayInfo[]>([])
  // The Store build starts with Windows through Windows' own Startup page.
  const [store, setStore] = useState(false)
  React.useEffect(() => {
    void window.bridge?.invoke<boolean>('app:is-store').then((s) => setStore(Boolean(s)))
  }, [])

  React.useEffect(() => {
    window.bridge?.invoke<DisplayInfo[]>('display:get-all').then((list) => {
      if (Array.isArray(list)) setDisplays(list)
    })
    const unsub = window.bridge?.on<DisplayInfo[]>('display:changed', (list) => {
      if (Array.isArray(list)) setDisplays(list)
    })
    return () => unsub?.()
  }, [])

  // One per display connected, numbered, the primary starred, then All.
  const displayOptions = [
    ...displays.map((d, i) => ({ id: d.id, label: d.isPrimary ? `${i + 1} (main)` : `${i + 1}` })),
    { id: 'all', label: 'All' },
  ]
  // Unset, or a display since unplugged, means the primary.
  const displayValue = displayOptions.some((o) => o.id === settings.selectedDisplayId)
    ? settings.selectedDisplayId!
    : (displays.find((d) => d.isPrimary)?.id ?? 'all')

  const hiddenViews = settings.hiddenViews ?? []
  // Against a screen edge (notch left or right) that side has no room for the dock or apps bar.
  const edge = settings.notchAlign ?? 'center'
  const dockNow = (settings.dockSide ?? 'bottom') === edge ? 'bottom' : (settings.dockSide ?? 'bottom')
  const appsPicked = settings.appsSide ?? 'auto'
  const appsShown = appsPicked === dockNow || appsPicked === edge ? 'auto' : appsPicked

  const activeWorkspaceCards: WorkspaceCardId[] =
    settings.workspaceCards && settings.workspaceCards.length > 0
      ? settings.workspaceCards
      : ['tasks', 'focus', 'notepad', 'calendar']

  const content: Record<PartId, React.ReactNode> = {
    agents: (
      <div className="space-y-3">
        <Group note="Unanswered requests return to the agent after five minutes. Multiple-choice questions stay in the agent.">
          <Row title="Show agent activity" detail="Read recent prompts, tools and replies from local logs">
            <Switch label="Show agent activity" on={settings.showAgentActivity !== false} onChange={v => set('showAgentActivity', v)} />
          </Row>
          <Row title="Ask me in the notch" detail="For supported Claude Code and Codex requests">
            <Switch label="Ask me in the notch" on={settings.askAgents === true} disabled={settings.showAgentActivity === false} onChange={v => set('askAgents', v)} />
          </Row>
        </Group>
        <AgentConnections />
      </div>
    ),
    workspaceCards: (
      <Group note="Hide workspace cards you do not need; keep at least one visible.">
        {WORKSPACE_CARD_OPTIONS.map((card) => {
          const on = activeWorkspaceCards.includes(card.id)
          const isLast = on && activeWorkspaceCards.length === 1
          return (
            <Row key={card.id} title={card.label} detail={card.detail}>
              <Switch
                label={card.label}
                on={on}
                disabled={isLast}
                onChange={(nextOn) => {
                  onChange((prev) => {
                    const current: WorkspaceCardId[] =
                      prev.workspaceCards && prev.workspaceCards.length > 0
                        ? prev.workspaceCards
                        : ['tasks', 'focus', 'notepad', 'calendar']
                    const next = nextOn
                      ? WORKSPACE_CARD_OPTIONS.map((c) => c.id).filter((id) => id === card.id || current.includes(id))
                      : current.filter((id) => id !== card.id)
                    return next.length > 0 ? { ...prev, workspaceCards: next } : prev
                  })
                }}
              />
            </Row>
          )
        })}
      </Group>
    ),
    closed: (
      <>
        <Group>
          <Row title="Open on screenshot">
            <Switch label="Catch screenshots" on={settings.catchScreenshots ?? true} onChange={(v) => set('catchScreenshots', v)} />
          </Row>
          <Row title="Volume & brightness HUD" detail="Briefly expands closed notch on change">
            <Switch label="Volume and brightness HUD" on={settings.showHud ?? true} onChange={(v) => set('showHud', v)} />
          </Row>
        </Group>
      </>
    ),
    apps: (
      <>
        <Group>
          <Row title="Show">
            <Segmented
              id="apps"
              options={[
                { id: 'most', label: 'Most used' },
                { id: 'favorites', label: 'Favourites' },
                { id: 'off', label: 'Off' },
              ] as const}
              value={settings.deskApps ?? 'most'}
              onChange={(v) => set('deskApps', v)}
            />
          </Row>
          {(settings.deskApps ?? 'most') !== 'off' && (
            <Row title="Position">
              <Segmented
                id="apps-side"
                options={[
                  { id: 'auto', label: 'Auto' },
                  { id: 'left', label: 'Left' },
                  { id: 'bottom', label: 'Bottom' },
                  { id: 'right', label: 'Right' },
                ] as const}
                // A side the dock has (older settings) is really auto: show that.
                value={appsShown}
                onChange={(v) => set('appsSide', v)}
                // One side, one thing: the tabs dock's side, or the screen's edge, is taken.
                disabled={[dockNow, edge]}
                disabledTitle="Not available here"
              />
            </Row>
          )}
          {(settings.deskApps ?? 'most') !== 'off' && (
            <Row
              title="Show on"
              below={
                <Chips
                  options={VIEWS.map((v) => ({ id: v.id, label: v.label }))}
                  value={settings.appsOn ?? ['files']}
                  onToggle={(id) => {
                    const list = settings.appsOn ?? ['files']
                    const next = list.includes(id) ? list.filter((v) => v !== id) : [...list, id]
                    if (next.length) set('appsOn', next)
                  }}
                />
              }
            />
          )}
          {(settings.deskApps ?? 'most') === 'favorites' && (
            <Row
              title="Pinned apps"
              detail="Add, remove, reorder or pick an .exe / shortcut"
              below={
                <PinnedAppsManager
                  favorites={settings.favoriteApps ?? []}
                  onChange={(ids) => set('favoriteApps', ids)}
                />
              }
            />
          )}
        </Group>
        {(settings.deskApps ?? 'most') === 'most' && (
          <p className="px-3 text-[10px] leading-snug text-white/35">Click + right on the apps bar anytime to customize or add .exe apps.</p>
        )}
      </>
    ),
    tabs: (
      <>
        <Group>
          {VIEWS.map((v) => (
            <Row key={v.id} title={v.label}>
              <Switch
                label={`${v.label} tab`}
                on={!hiddenViews.includes(v.id)}
                onChange={(on) => set('hiddenViews', on ? hiddenViews.filter((x) => x !== v.id) : [...hiddenViews, v.id])}
              />
            </Row>
          ))}
        </Group>
        <Group>
          <Row title="Size">
            <Segmented
              id="dock-size"
              options={[
                { id: 'default', label: 'Default' },
                { id: 'large', label: 'Large' },
                { id: 'larger', label: 'Larger' },
              ] as const}
              value={settings.dockSize ?? 'default'}
              onChange={(v) => set('dockSize', v)}
            />
          </Row>
          <Row title="Position">
            <Segmented
              id="dock"
              options={[
                { id: 'left', label: 'Left' },
                { id: 'bottom', label: 'Bottom' },
                { id: 'right', label: 'Right' },
              ] as const}
              value={dockNow}
              onChange={(v) => set('dockSide', v)}
              // One side, one thing: a side the apps bar was put on, or the screen's edge, is taken.
              disabled={[...((settings.appsSide ?? 'auto') !== 'auto' && (settings.deskApps ?? 'most') !== 'off' ? [settings.appsSide] : []), edge]}
              disabledTitle="Not available here"
            />
          </Row>
        </Group>
      </>
    ),
    notifications: (
      <>
        <Group note="Windows lets Clipdesk read alerts only while running. Alerts dismissed while Clipdesk is closed cannot be recovered.">
          <Row
            title={notif.summary.enabled ? 'Capture is on' : 'Capture Windows alerts'}
            detail={
              notif.summary.permission === 'unavailable'
                ? `Unavailable${notif.summary.reason ? ` (${notif.summary.reason})` : ''}`
                : notif.summary.permission === 'denied'
                  ? 'Access denied in Windows Privacy settings'
                  : notif.summary.enabled
                    ? 'Listening for new alerts (Stop capture turns it off)'
                    : 'Off by default · Opt-in when ready'
            }
          >
            <Switch
              label="Notification history"
              disabled={notif.busy || notif.summary.permission === 'unavailable'}
              on={notif.summary.enabled}
              onChange={(on) => {
                if (on) void notif.enable()
                else void notif.disable()
              }}
            />
          </Row>
          {notif.summary.permission === 'denied' && (
            <Row title="Windows permission" detail="Allow notification access, then check again">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    halt(e)
                    notif.openPrivacy()
                  }}
                  className="h-[22px] rounded-full bg-white px-2.5 text-[10.5px] font-semibold text-black"
                >
                  Open Windows settings
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    halt(e)
                    void notif.refresh()
                  }}
                  className="h-[22px] rounded-full bg-white/[0.1] px-2.5 text-[10.5px] font-medium text-white hover:bg-white/[0.16]"
                >
                  Retry
                </button>
              </div>
            </Row>
          )}
          <Row
            title="Save message previews"
            detail="Off by default · stores title & message body locally; never logged"
          >
            <Switch
              label="Save message previews"
              on={notif.summary.savePreviews}
              onChange={(on) => void notif.setPreviews(on)}
            />
          </Row>
        </Group>

        <Group note="Keeps Clipdesk active from sign-in so alerts are captured automatically.">
          {store ? (
            <Row title="Start with Windows" detail="Managed in Windows Startup Apps">
              <button
                type="button"
                onClick={(event) => {
                  halt(event)
                  void window.bridge?.invoke('settings:open-startup')
                }}
                className="h-[22px] shrink-0 rounded-full bg-white/[0.08] px-2.5 text-[10.5px] font-medium text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white"
              >
                Open
              </button>
            </Row>
          ) : (
            <Row title="Start with Windows" detail="Launch automatically at sign-in">
              <Switch label="Start with Windows" on={settings.startOnBoot} onChange={(v) => set('startOnBoot', v)} />
            </Row>
          )}
        </Group>

        <Group note="Excluded apps are skipped before saving to disk.">
          <Row
            title="Exclude apps"
            detail={notif.summary.knownApps.length ? 'Tap an app to toggle exclusion, or type one below' : 'Add an app name or ID to skip'}
            below={
              <div className="flex flex-col gap-2">
                {(notif.summary.knownApps.length > 0 || notif.summary.excludedApps.length > 0) && (
                  <Chips
                    options={[
                      ...notif.summary.knownApps.map((a) => ({
                        id: a.sourceAppId,
                        label: a.sourceName,
                        icon: <AppBrandIcon sourceAppId={a.sourceAppId} sourceName={a.sourceName} sourceIcon={a.sourceIcon} size={13} />,
                      })),
                      ...notif.summary.excludedApps
                        .filter((ex) => !notif.summary.knownApps.some((k) => k.sourceAppId === ex))
                        .map((ex) => ({
                          id: ex,
                          label: ex,
                          icon: <AppBrandIcon sourceAppId={ex} sourceName={ex} size={13} />,
                        })),
                    ]}
                    value={notif.summary.excludedApps}
                    onToggle={(id) => {
                      const next = notif.summary.excludedApps.includes(id)
                        ? notif.summary.excludedApps.filter((x) => x !== id)
                        : [...notif.summary.excludedApps, id]
                      void notif.setExcluded(next)
                    }}
                  />
                )}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={excludeInput}
                    placeholder="App name or ID (e.g. WhatsApp)"
                    onClick={halt}
                    onMouseDown={halt}
                    onKeyDown={(e) => {
                      halt(e)
                      if (e.key === 'Enter' && excludeInput.trim()) {
                        void notif.setExcluded([...notif.summary.excludedApps, excludeInput.trim()])
                        setExcludeInput('')
                      }
                    }}
                    onChange={(e) => setExcludeInput(e.target.value)}
                    className="h-[26px] min-w-0 flex-1 rounded-[8px] bg-white/[0.07] px-2.5 text-[11px] text-white outline-none placeholder:text-white/30"
                  />
                  <button
                    type="button"
                    disabled={!excludeInput.trim()}
                    onClick={(e) => {
                      halt(e)
                      if (!excludeInput.trim()) return
                      void notif.setExcluded([...notif.summary.excludedApps, excludeInput.trim()])
                      setExcludeInput('')
                    }}
                    className="h-[26px] shrink-0 rounded-[8px] bg-white/[0.1] px-2.5 text-[10.5px] font-medium text-white hover:bg-white/[0.16] disabled:opacity-35"
                  >
                    Exclude
                  </button>
                </div>
              </div>
            }
          />
        </Group>

        <Group note="Retains latest 500 entries for up to 7 days in userData.">
          <Row
            title="Clear saved history"
            detail={clearedNote ? 'History and unread badge cleared' : 'Clears inbox & badge without re-importing open Windows alerts'}
          >
            <button
              type="button"
              onClick={(e) => {
                halt(e)
                void notif.clearHistory().then(() => {
                  setClearedNote(true)
                  setTimeout(() => setClearedNote(false), 2500)
                })
              }}
              className="h-[24px] shrink-0 rounded-full bg-[#FF453A]/18 px-3 text-[11px] font-medium text-[#FF6961] transition-colors hover:bg-[#FF453A]/28"
            >
              {clearedNote ? 'Cleared' : 'Clear'}
            </button>
          </Row>
        </Group>
      </>
    ),
    look: (
      <>
        <Group>
          <Row title="Notch position" detail="Where it sits along the top">
            <Segmented
              id="align"
              options={[
                { id: 'left', label: 'Left' },
                { id: 'center', label: 'Center' },
                { id: 'right', label: 'Right' },
              ] as const}
              value={edge}
              onChange={(v) => set('notchAlign', v)}
            />
          </Row>
          <Row title="Style">
            <Segmented
              id="style"
              options={[
                { id: 'black', label: 'Default' },
                { id: 'glass', label: 'Glass' },
              ] as const}
              value={settings.notchStyle}
              onChange={(v) => set('notchStyle', v)}
            />
          </Row>
          <Row title="Music glow">
            <Switch label="Ambient glow" on={settings.ambientVideo} onChange={(v) => set('ambientVideo', v)} />
          </Row>
        </Group>
      </>
    ),
    general: (
      <>
        <Group>
          <UpdateRow onOpenUpdate={onOpenUpdate} />
          <Row title="Clipdesk" detail="Close Clipdesk from your desktop">
            <button
              type="button"
              onClick={(event) => {
                halt(event)
                window.bridge?.send('app:quit')
              }}
              className="h-[24px] shrink-0 rounded-full bg-[#FF453A]/18 px-3 text-[11px] font-medium text-[#FF6961] transition-colors hover:bg-[#FF453A]/28"
            >
              Quit
            </button>
          </Row>
        </Group>
        <Group>
          {store ? (
            <Row title="Start with Windows" detail="Managed in Windows Settings">
              <button
                type="button"
                onClick={(event) => {
                  halt(event)
                  void window.bridge?.invoke('settings:open-startup')
                }}
                className="h-[24px] shrink-0 rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white"
              >
                Open
              </button>
            </Row>
          ) : (
            <Row title="Start with Windows">
              <Switch label="Start with Windows" on={settings.startOnBoot} onChange={(v) => set('startOnBoot', v)} />
            </Row>
          )}
        </Group>
        {displays.length > 1 && (
          <Group>
            <Row title="Display">
              {displays.length <= 3 ? (
                <Segmented
                  id="display"
                  options={displayOptions}
                  value={displayValue}
                  onChange={(v) => set('selectedDisplayId', v)}
                />
              ) : (
                <select
                  value={displayValue}
                  onChange={(e) => set('selectedDisplayId', e.target.value)}
                  className="h-[24px] max-w-[190px] rounded-[7px] bg-white/[0.1] px-2 text-[11px] font-medium text-white outline-none border border-white/10"
                >
                  {displayOptions.map((option) => (
                    <option key={option.id} value={option.id} className="bg-[#141418] text-white">
                      {option.label}
                    </option>
                  ))}
                </select>
              )}
            </Row>
          </Group>
        )}
        <More label="More options">
        <Group>
          <Row title="Hide in fullscreen" detail="Videos, games and F11">
            <Switch label="Hide on Fullscreen" on={settings.hideOnFullscreen ?? true} onChange={(v) => set('hideOnFullscreen', v)} />
          </Row>
          {/* Glass needs the notch out of every capture to see what is behind it,
              so under Glass this is on and cannot be turned off. */}
          <Row
            title="Hide in screenshots"
            detail={settings.notchStyle === 'glass' ? 'Always on with Glass' : 'Also screen recordings and sharing'}
          >
            <Switch
              label="Hide in screenshots"
              on={settings.notchStyle === 'glass' || (settings.hideInScreenshots ?? false)}
              disabled={settings.notchStyle === 'glass'}
              onChange={(v) => set('hideInScreenshots', v)}
            />
          </Row>
          <Row title="Shrink over browsers" detail="Keeps browser tabs visible">
            <Switch label="Tuck behind browsers" on={settings.tuckForBrowsers ?? false} onChange={(v) => set('tuckForBrowsers', v)} />
          </Row>
          <Row title="Shrink over all apps" detail="Keeps maximized apps' title bars visible">
            <Switch label="Shrink over all apps" on={settings.shrinkOverApps ?? false} onChange={(v) => set('shrinkOverApps', v)} />
          </Row>
          {!settings.shrinkOverApps && (
            <Row
              title="Shrink over these apps"
              detail="Pick from the apps open now"
              below={<AppPicker apps={settings.shrinkApps ?? []} onChange={(v) => set('shrinkApps', v)} />}
            />
          )}
        </Group>
        </More>
      </>
    ),
  }

  const activeSection = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]

  return (
    <div className="flex h-full gap-4" onClick={halt}>
      {/* The sections. */}
      <nav className="flex w-[132px] shrink-0 flex-col gap-0.5">
        {SECTIONS.map((s) => {
          const on = s.id === section
          return (
            <button
              key={s.id}
              type="button"
              aria-current={on}
              onClick={(event) => {
                halt(event)
                setSection(s.id)
              }}
              className="group relative flex h-[32px] items-center gap-2.5 rounded-[9px] px-2 text-left"
            >
              {on && <motion.span layoutId="settings-section" transition={spring} className="absolute inset-0 rounded-[9px] bg-white/[0.1]" />}
              <span className={`relative transition-opacity ${on ? 'opacity-100' : 'opacity-90 group-hover:opacity-100'}`}>
                <IconBadge color={s.color} icon={s.icon} />
              </span>
              <span className={`relative text-[12px] font-medium transition-colors ${on ? 'text-white' : 'text-white/60 group-hover:text-white/90'}`}>{s.label}</span>
            </button>
          )
        })}
        {/* Sponsoring: a link out to GitHub Sponsors that unlocks nothing in the
            app, which the Store allows as a voluntary donation. */}
        <button
          type="button"
          onClick={(event) => {
            halt(event)
            void window.bridge?.invoke('app:open-support')
          }}
          className="mt-auto flex h-[28px] items-center gap-2.5 rounded-[9px] px-2.5 text-[12px] font-medium text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <Heart size={13} strokeWidth={2} className="shrink-0" />
          Support
        </button>
        {/* The project's GitHub, at the foot of the sidebar whatever the section. */}
        <button
          type="button"
          onClick={(event) => {
            halt(event)
            void window.bridge?.invoke('app:open-repo')
          }}
          className="flex h-[28px] items-center gap-2.5 rounded-[9px] px-2.5 text-[12px] font-medium text-white/45 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <GitHubMark />
          GitHub
        </button>
      </nav>

      {/* One section at a time. */}
      <div className="min-w-0 flex-1 overflow-y-auto pr-1 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            <div className="mb-3 flex items-center gap-3 px-0.5">
              <IconBadge color={activeSection.color} icon={activeSection.icon} size="lg" />
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold leading-tight text-white">{activeSection.label}</h2>
                <p className="mt-0.5 truncate text-[11px] leading-snug text-white/45">{activeSection.subtitle}</p>
              </div>
            </div>
            {activeSection.parts.map((part) => (
              <React.Fragment key={part.id}>
                {part.more ? (
                  <More label={part.title}>{content[part.id]}</More>
                ) : (
                  <>
                    {part.title && <h3 className="mb-1.5 mt-1 px-1 text-[11.5px] font-medium text-white/45">{part.title}</h3>}
                    {content[part.id]}
                  </>
                )}
              </React.Fragment>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
