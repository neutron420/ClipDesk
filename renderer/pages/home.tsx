import React, { useEffect, useRef, useState } from 'react'
import Head from 'next/head'
import { motion } from 'motion/react'
import {
  BellRinging,
  BookmarkSimple,
  CaretLeft,
  ChartBar,
  Coffee,
  FrameCorners,
  GearSix,
  Kanban,
  MusicNotes,
  Paperclip,
  SquaresFour,
  TerminalWindow,
  X,
} from '@phosphor-icons/react'
import { NotchChassis, CHROME_X, CHROME_Y } from '../components/notch/NotchChassis'
import { AmbientVideo } from '../components/notch/AmbientVideo'
import { CollapsedStatus, FocusTimerSidePill, type Moment } from '../components/notch/CollapsedStatus'
import { SettingsPanel, DEFAULT_SETTINGS, SETTINGS_PANE, type SectionId, type Settings } from '../components/widgets/SettingsPanel'
import { MusicView, MUSIC_HEIGHT, MUSIC_WIDTH } from '../components/widgets/MusicView'
import { NotificationsView, NOTIFICATIONS_HEIGHT, NOTIFICATIONS_WIDTH } from '../components/widgets/NotificationsView'
import { AudioControl } from '../components/widgets/AudioControl'
import { WorkspaceView, WORKSPACE_HEIGHT, WORKSPACE_WIDTH, workspaceWidth } from '../components/widgets/WorkspaceView'
import { DeskView, DESK_WIDTH, DESK_HEIGHT } from '../components/widgets/DeskView'
import { InsightsView, INSIGHTS_HEIGHT, INSIGHTS_WIDTH } from '../components/widgets/InsightsView'
import { AppsRow } from '../components/widgets/AppsRow'
import { useFocusLog } from '../hooks/useFocusLog'
import { FileStrip, SHELF_HEIGHT, shelfWidth } from '../components/widgets/FileStrip'
import { BookmarksView, BOOKMARKS_HEIGHT, BOOKMARKS_WIDTH } from '../components/widgets/BookmarksView'
import { CaptureView, CAPTURE_HEIGHT, CAPTURE_WIDTH } from '../components/widgets/CaptureView'
import { DoneView, DONE_HEIGHT, DONE_WIDTH } from '../components/widgets/DoneView'
import { ReminderView, REMINDER_HEIGHT, REMINDER_WIDTH } from '../components/widgets/ReminderView'
import { UpdateView, UPDATE_HEIGHT, UPDATE_WIDTH } from '../components/widgets/UpdateView'
import type { UpdateState } from '../../main/updater'
import { useReminders, type Reminder } from '../hooks/useReminders'
import type { FileItem } from '../hooks/useFiles'
import { onStoreChange } from '../lib/store'
import { useNowPlaying } from '../hooks/useNowPlaying'
import { useDominantColor } from '../hooks/useDominantColor'
import { useTimer } from '../hooks/useTimer'
import { useKeepAwake } from '../hooks/useKeepAwake'
import { AwakePill, KeepAwakeView } from '../components/widgets/KeepAwakeView'
import { useTasks } from '../hooks/useTasks'
import { usePrivacy } from '../hooks/usePrivacy'
import { useHeadphones } from '../hooks/useHeadphones'
import { useBattery } from '../hooks/useBattery'
import { useHud } from '../hooks/useHud'
import { useAgentActivity } from '../hooks/useAgentActivity'
import { AgentsView } from '../components/widgets/AgentsView'
import { useNotifications } from '../hooks/useNotifications'
import { useBookmarks, type BookmarkToastPayload } from '../hooks/useBookmarks'

const headerSpring = { type: 'spring' as const, stiffness: 620, damping: 38, mass: 0.7 }

/** Switchable top-bar destinations matching the reference header order and icon set. */
const HEADER_TABS = [
  { id: 'workspace', label: 'Workspace', text: 'Workspace' as string | undefined, icon: <SquaresFour size={13.5} weight="regular" />, hideIconInWide: true },
  { id: 'desk', label: 'Week', text: 'Week' as string | undefined, icon: <Kanban size={13.5} weight="regular" />, hideIconInWide: true },
  { id: 'files', label: 'Files', icon: <Paperclip size={13.5} weight="regular" />, hideIconInWide: false },
  { id: 'bookmarks', label: 'Bookmarks', icon: <BookmarkSimple size={13.5} weight="regular" />, hideIconInWide: false },
  { id: 'music', label: 'Spotify', icon: <MusicNotes size={13.5} weight="regular" />, hideIconInWide: false },
  { id: 'insights', label: 'Insights', icon: <ChartBar size={13.5} weight="regular" />, hideIconInWide: false },
  { id: 'agents', label: 'Agents', text: 'Agents', icon: <TerminalWindow size={15} weight="fill" />, hideIconInWide: false },
]

const SIZES: Record<string, { width: number; height: number }> = {
  awake: { width: CHROME_X + 364, height: CHROME_Y + 284 },
  workspace: { width: WORKSPACE_WIDTH, height: WORKSPACE_HEIGHT },
  desk: { width: DESK_WIDTH, height: DESK_HEIGHT },
  insights: { width: INSIGHTS_WIDTH, height: INSIGHTS_HEIGHT },
  bookmarks: { width: BOOKMARKS_WIDTH, height: BOOKMARKS_HEIGHT },
  notifications: { width: NOTIFICATIONS_WIDTH, height: NOTIFICATIONS_HEIGHT },
  music: { width: MUSIC_WIDTH, height: MUSIC_HEIGHT },
  settings: { width: CHROME_X + 604, height: CHROME_Y + SETTINGS_PANE },
}

const EDGE_MARGIN = 20
const LOW_STEPS = [0.1, 0.2]

function useArrivals(names: string[], announce: (name: string) => void) {
  const key = names.join(';')
  const last = useRef<string[]>([])
  useEffect(() => {
    const arrived = names.find((name) => !last.current.includes(name))
    if (arrived) announce(arrived)
    last.current = names
  }, [key])
}

export default function HomePage() {
  const nowPlaying = useNowPlaying()
  const albumTint = useDominantColor(nowPlaying?.thumbnailUrl)
  const timer = useTimer()
  const tasks = useTasks()
  const reminders = useReminders()
  const focusLog = useFocusLog(timer)
  const bookmarks = useBookmarks()

  const [view, setView] = useState('workspace')
  const [settingsSection, setSettingsSection] = useState<SectionId>('notch')
  const [openKey, setOpenKey] = useState(0)
  const awake = useKeepAwake(timer.deadline)
  const keepAwake = awake.state.active
  const beforeAwake = useRef('workspace')
  const openAwake = () => {
    if (view !== 'awake') beforeAwake.current = view
    setView('awake')
    setOpenKey((key) => key + 1)
  }

  // Dragging files opens Files; dragging browser URLs drops directly into Bookmarks.
  const [dragging, setDragging] = useState(false)
  const [draggingLink, setDraggingLink] = useState(false)
  const [shelfCount, setShelfCount] = useState(0)

  useEffect(() => {
    let fileDepth = 0
    let linkDepth = 0
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files')
    const hasLink = (event: DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? [])
      return !types.includes('Files') && (types.includes('text/uri-list') || types.includes('URL') || types.includes('text/x-moz-url'))
    }
    const enter = (event: DragEvent) => {
      if (hasFiles(event)) {
        fileDepth += 1
        setDragging(true)
        setView('files')
      } else if (hasLink(event) && !notchOpen.current) {
        linkDepth += 1
        setDraggingLink(true)
      }
    }
    const leave = (event: DragEvent) => {
      if (hasFiles(event)) {
        fileDepth = Math.max(0, fileDepth - 1)
        if (fileDepth === 0) setDragging(false)
      } else if (hasLink(event)) {
        linkDepth = Math.max(0, linkDepth - 1)
        if (linkDepth === 0) setDraggingLink(false)
      }
    }
    const end = () => {
      fileDepth = 0
      linkDepth = 0
      setDragging(false)
      setDraggingLink(false)
    }
    const drop = (event: DragEvent) => {
      end()
      if (event.defaultPrevented) return
      if (hasFiles(event)) {
        event.preventDefault()
        const paths = Array.from(event.dataTransfer?.files ?? [])
          .map((file) => window.bridge?.pathOf(file) ?? '')
          .filter(Boolean)
        if (!paths.length) return
        setView('files')
        const taken = !window.dispatchEvent(new CustomEvent('shelf:add', { detail: paths, cancelable: true }))
        if (!taken)
          void window.bridge
            ?.invoke<string[]>('store:get', 'shelf')
            .then((list) => window.bridge?.invoke('store:set', 'shelf', [...(list ?? []).filter((p) => !paths.includes(p)), ...paths]))
        return
      }
      if (hasLink(event)) {
        const droppedUrl = (event.dataTransfer?.getData('text/uri-list') || event.dataTransfer?.getData('text/plain') || '').trim()
        if (!droppedUrl) return
        event.preventDefault()
        void window.bridge?.invoke('bookmarks:add', { url: droppedUrl, source: 'drop' })
      }
    }
    const over = (event: DragEvent) => (hasFiles(event) || hasLink(event)) && event.preventDefault()
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    window.addEventListener('dragend', end)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragend', end)
    }
  }, [])

  const [capture, setCapture] = useState<FileItem | null>(null)
  const [holdOpen, setHoldOpen] = useState(false)
  const [closeKey, setCloseKey] = useState(0)
  const notchOpen = useRef(false)
  const wasManual = useRef(false)
  useEffect(() => {
    const started = awake.state.manual && !wasManual.current
    wasManual.current = awake.state.manual
    if (!started || view !== 'awake') return
    const timeout = setTimeout(() => setCloseKey((key) => key + 1), 500)
    return () => clearTimeout(timeout)
  }, [awake.state.manual, view])
  const catchScreenshots = useRef(true)
  const beforePeek = useRef<string | null>(null)
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const peek = (target: string, ms: number) => {
    setView((current) => {
      if (beforePeek.current === null) beforePeek.current = current
      return target
    })
    setHoldOpen(true)
    clearTimeout(release.current)
    release.current = setTimeout(() => setHoldOpen(false), ms)
  }
  useEffect(() => () => clearTimeout(release.current), [])

  useEffect(
    () =>
      window.bridge?.on<string>('screenshot:new', async (file) => {
        if (!catchScreenshots.current || notchOpen.current) return
        const [item] = (await window.bridge?.invoke<FileItem[]>('files:describe', [file])) ?? []
        if (!item) return
        setCapture(item)
        peek('capture', 4500)
      }),
    [],
  )

  const openChanged = (open: boolean) => {
    notchOpen.current = open
    if (open && agentActivity && !holdOpen && !capture && view !== 'awake' && view !== 'notifications' &&
        view !== 'agents' && beforePeek.current === null) {
      beforePeek.current = view
      setView('agents')
    }
    if (!open) {
      if (beforePeek.current !== null) setView(beforePeek.current)
      beforePeek.current = null
      setCapture(null)
    }
  }

  const privacy = usePrivacy()
  const headphones = useHeadphones()
  const [moment, setMoment] = useState<Moment | null>(null)
  const momentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastHeadphones = useRef(0)
  const warm = useRef(false)
  useEffect(() => {
    const t = setTimeout(() => (warm.current = true), 12000)
    return () => {
      clearTimeout(t)
      clearTimeout(momentTimer.current)
    }
  }, [])
  const show = (next: Moment) => {
    setMoment(next)
    clearTimeout(momentTimer.current)
    momentTimer.current = setTimeout(() => setMoment(null), 1600)
  }
  useEffect(() => {
    if (!headphones) return
    lastHeadphones.current = Date.now()
    show({ kind: 'headphones', name: headphones })
  }, [headphones])
  const wifiName = privacy.wifi?.name ?? null
  const lastWifi = useRef<string | null>(null)
  useEffect(() => {
    if (warm.current && wifiName && wifiName !== lastWifi.current) show({ kind: 'wifi', name: wifiName })
    lastWifi.current = wifiName
  }, [wifiName])
  useArrivals(
    privacy.bluetooth.map((device) => device.name),
    (name) => {
      const charge = privacy.bluetooth.find((device) => device.name === name)?.battery
      const said = Date.now() - lastHeadphones.current < 30000
      if (!warm.current || (said && charge == null)) return
      show({ kind: 'bluetooth', name, detail: charge == null ? undefined : `Connected · ${charge}%` })
    },
  )
  useArrivals(privacy.micApps, (name) => warm.current && show({ kind: 'mic', name, detail: 'Microphone' }))
  useArrivals(privacy.cameraApps, (name) => warm.current && show({ kind: 'camera', name, detail: 'Camera' }))

  const battery = useBattery()
  const lastCharging = useRef<boolean | null>(null)
  useEffect(() => {
    if (!battery.supported) return
    const charge = `${Math.round(battery.level * 100)}%`
    if (lastCharging.current !== null && battery.charging !== lastCharging.current)
      show(battery.charging ? { kind: 'charging', name: 'Charging', detail: charge } : { kind: 'battery', name: 'On battery', detail: charge })
    lastCharging.current = battery.charging
  }, [battery.supported, battery.charging])

  const warnedAt = useRef(1)
  useEffect(() => {
    if (!battery.supported) return
    if (battery.charging) {
      warnedAt.current = 1
      return
    }
    const step = LOW_STEPS.find((level) => battery.level <= level && warnedAt.current > level)
    if (step === undefined) return
    warnedAt.current = step
    show({ kind: 'battery', name: 'Battery low', detail: `${Math.round(battery.level * 100)}%` })
  }, [battery.supported, battery.charging, battery.level])

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const settingsLoaded = useRef(false)

  useEffect(() => {
    window.bridge
      ?.invoke<Partial<Settings>>('store:get', 'settings')
      .then(async (stored) => {
        const loadedSettings: Settings = {
          ...DEFAULT_SETTINGS,
          ...stored,
          notchStyle:
            (stored?.notchStyle as string) === 'translucent'
              ? 'glass'
              : (stored?.notchStyle as string) === 'mica'
                ? 'black'
                : (stored?.notchStyle ?? DEFAULT_SETTINGS.notchStyle),
          showFocus: false,
        }

        try {
          const actualStartOnBoot = await window.bridge?.invoke<boolean>(
            'settings:start-on-boot',
            stored?.startOnBoot ?? DEFAULT_SETTINGS.startOnBoot,
          )
          if (typeof actualStartOnBoot === 'boolean') {
            loadedSettings.startOnBoot = actualStartOnBoot
          }
        } catch {}

        setSettings(loadedSettings)
      })
      .catch(() => setSettings(DEFAULT_SETTINGS))
      .finally(() => {
        settingsLoaded.current = true
      })
  }, [])

  useEffect(() => onStoreChange<Settings>('settings', setSettings), [])

  const [tucked, setTucked] = useState(false)
  useEffect(() => {
    void window.bridge?.invoke<boolean>('notch:tucked').then((t) => setTucked(Boolean(t)))
    return window.bridge?.on<boolean>('notch:tucked', setTucked)
  }, [])

  useEffect(() => {
    if (!settingsLoaded.current) return
    void window.bridge?.invoke('store:set', 'settings', settings)
    void window.bridge?.invoke('settings:start-on-boot', settings.startOnBoot)
  }, [settings])

  catchScreenshots.current = settings.catchScreenshots ?? true

  const shownHeaderTabs = HEADER_TABS.filter((t) => !(settings.hiddenViews ?? []).includes(t.id) &&
    (t.id !== 'agents' || settings.showAgentActivity !== false))
  useEffect(() => {
    if (HEADER_TABS.some((v) => v.id === view) && !shownHeaderTabs.some((v) => v.id === view)) {
      setView(shownHeaderTabs[0]?.id ?? 'workspace')
    }
  }, [settings.hiddenViews, settings.showAgentActivity, view])

  const align = settings.notchAlign ?? 'center'
  const isPlayingAudio = Boolean(nowPlaying?.isPlaying)
  const audioHud = useHud(settings.showHud ?? true)
  const agents = useAgentActivity()
  const [agentHeight, setAgentHeight] = useState(82)
  const agentActivity = shownHeaderTabs.some(t => t.id === 'agents') ? agents.active : null
  const questionId = agentActivity?.question?.id
  useEffect(() => {
    if (questionId && !notchOpen.current) peek('agents', 5500)
  }, [questionId])
  const agentSettings = () => { setSettingsSection('agents'); setView('settings') }
  const notif = useNotifications(view === 'notifications')
  const bellActive = Boolean(notif.summary.enabled || notif.summary.unreadCount > 0 || notif.summary.permission === 'denied')

  const [updateState, setUpdateState] = useState<UpdateState | null>(null)
  useEffect(() => {
    void window.bridge?.invoke<UpdateState>('update:get').then((u) => {
      if (u) setUpdateState(u)
    })
    return window.bridge?.on<UpdateState>('update:state', setUpdateState)
  }, [])

  const peekedUpdateVer = useRef<string | null>(null)
  const peekedReadyVer = useRef<string | null>(null)
  const peekedUpdatedBanner = useRef(false)
  useEffect(() => {
    if (!updateState || notchOpen.current) return
    if (updateState.justUpdatedFrom && !peekedUpdatedBanner.current) {
      peekedUpdatedBanner.current = true
      peek('update', 8000)
      return
    }
    if (
      updateState.status === 'available' &&
      updateState.next &&
      updateState.next !== updateState.dismissedVersion &&
      peekedUpdateVer.current !== updateState.next
    ) {
      peekedUpdateVer.current = updateState.next
      peek('update', 12_000)
      return
    }
    if (updateState.status === 'ready' && updateState.next && peekedReadyVer.current !== updateState.next) {
      peekedReadyVer.current = updateState.next
      peek('update', 12_000)
    }
  }, [updateState?.status, updateState?.next, updateState?.dismissedVersion, updateState?.justUpdatedFrom])

  const [bookmarkToast, setBookmarkToast] = useState<BookmarkToastPayload | null>(null)
  const bookmarkToastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const offSaved = window.bridge?.on<BookmarkToastPayload>('bookmarks:saved-toast', (payload) => {
      if (notchOpen.current && view === 'bookmarks') return
      setBookmarkToast(payload)
      clearTimeout(bookmarkToastTimer.current)
      bookmarkToastTimer.current = setTimeout(() => setBookmarkToast(null), 2600)
    })
    const offMeta = window.bridge?.on<BookmarkToastPayload>('bookmarks:toast-meta', (payload) => {
      setBookmarkToast((current) => (current && current.id === payload.id ? payload : current))
    })
    return () => {
      offSaved?.()
      offMeta?.()
      clearTimeout(bookmarkToastTimer.current)
    }
  }, [view])

  const accent = '#86EFAC'

  // Due reminder or 5-min pre-meeting alert pops automatically
  const [ringing, setRinging] = useState<Reminder | null>(null)
  const rung = useRef(new Set<string>())
  useEffect(() => {
    const due = reminders.due
    if (!due || rung.current.has(`${due.id}@${due.at}`)) return
    rung.current.add(`${due.id}@${due.at}`)
    setRinging(due)
    peek('reminder', 60_000)
  }, [reminders.due?.id, reminders.due?.at])

  const endRing = () => {
    setHoldOpen(false)
    setCloseKey((k) => k + 1)
  }

  const wasFinished = useRef(timer.finished)
  useEffect(() => {
    const showsTimer = view === 'workspace' || view === 'desk'
    if (timer.finished && !wasFinished.current && !(notchOpen.current && showsTimer)) peek('done', 6000)
    wasFinished.current = timer.finished
  }, [timer.finished])

  const size =
    view === 'agents' ? { width: 840, height: CHROME_Y + agentHeight } : view === 'workspace'
      ? { width: workspaceWidth(settings.workspaceCards), height: WORKSPACE_HEIGHT }
      : view === 'files'
        ? { width: Math.max(shelfWidth(shelfCount), 660), height: CHROME_Y + SHELF_HEIGHT }
        : view === 'capture'
          ? { width: CAPTURE_WIDTH, height: CAPTURE_HEIGHT + 16 }
          : view === 'done'
            ? { width: DONE_WIDTH, height: DONE_HEIGHT + 16 }
            : view === 'reminder'
              ? { width: REMINDER_WIDTH, height: REMINDER_HEIGHT + 16 }
              : view === 'update'
                ? { width: UPDATE_WIDTH, height: UPDATE_HEIGHT + 16 }
                : (SIZES[view] ?? SIZES.workspace)

  const isTransientView = view === 'capture' || view === 'done' || view === 'reminder' || view === 'update'
  const isCompactSubHeader = view === 'music' || view === 'notifications' || view === 'awake'
  const timerPaused = !timer.isRunning && timer.remainingMs > 0 && !timer.finished
  const showTimerSide =
    (timer.isRunning || timerPaused) &&
    !audioHud.hud &&
    !bookmarkToast &&
    !draggingLink

  return (
    <React.Fragment>
      <Head>
        <title>Clipdesk</title>
      </Head>
      <div
        className={`w-full h-full flex items-start pointer-events-none ${align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center'}`}
        style={{ padding: align === 'center' ? 0 : `0 ${EDGE_MARGIN}px` }}
      >
        <div className="pointer-events-auto">
          <NotchChassis
            notchStyle={settings.notchStyle}
            ambient={(isOpen) => (
              <AmbientVideo
                active={settings.ambientVideo && settings.showMusic && isOpen && isPlayingAudio && view === 'music'}
                accent={accent}
              />
            )}
            expandedWidth={size.width}
            expandedHeight={size.height}
            keepOpen={holdOpen}
            belowSide="bottom"
            below={
              (settings.deskApps ?? 'most') !== 'off' && (settings.appsOn ?? ['files']).includes(view) ? (
                <AppsRow
                  side="bottom"
                  mode={settings.deskApps ?? 'most'}
                  favorites={settings.favoriteApps ?? []}
                  onFavorites={(ids) => setSettings((s) => ({ ...s, favoriteApps: ids }))}
                />
              ) : undefined
            }
            onOpenChange={openChanged}
            closeKey={closeKey}
            openKey={openKey}
            tucked={tucked}
            hudActive={Boolean(audioHud.hud)}
            agentActive={Boolean(agentActivity)}
            forceClosedPill={Boolean(agentActivity) || keepAwake}
            bellActive={bellActive}
            bookmarkToastActive={Boolean(bookmarkToast)}
            linkDropActive={draggingLink}
            sideWidget={
              showTimerSide ? (
                <FocusTimerSidePill timer={timer} notchStyle={settings.notchStyle} />
              ) : undefined
            }
            sideWidgetAlign={align === 'right' ? 'left' : 'right'}
            header={
              isTransientView
                ? undefined
                : isCompactSubHeader
                  ? ({ isPinned, togglePin, close }) => (
                      <div className="flex w-full items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label="Back"
                            title="Back"
                            onClick={() => setView(view === 'awake' ? beforeAwake.current : 'workspace')}
                            className="grid h-[24px] w-[24px] place-items-center rounded-full bg-white/[0.1] text-white/80 transition-colors hover:bg-white/[0.18] hover:text-white"
                          >
                            <CaretLeft size={12} weight="bold" />
                          </button>
                          {view !== 'awake' && <button
                            type="button"
                            aria-label={isPinned ? 'Unlock notch auto-hide' : 'Keep notch open'}
                            aria-pressed={isPinned}
                            title={isPinned ? 'Pinned open' : 'Pin open'}
                            onClick={togglePin}
                            className={`grid h-[24px] w-[24px] place-items-center rounded-full transition-colors ${
                              isPinned ? 'bg-white text-black' : 'bg-white/[0.08] text-white/65 hover:text-white'
                            }`}
                          >
                            <FrameCorners size={12} weight={isPinned ? 'fill' : 'regular'} />
                          </button>}
                        </div>

                        {view === 'awake' ? (
                          <span aria-hidden className="size-[9px] rounded-full bg-white/[0.07]" />
                        ) : view === 'music' ? (
                          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white/75">
                            <MusicNotes size={12.5} weight="bold" className={isPlayingAudio ? 'text-white' : 'text-white/55'} />
                            <span>Spotify</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white/80">
                            <BellRinging
                              size={12.5}
                              weight={notif.summary.unreadCount > 0 ? 'fill' : 'bold'}
                              className={notif.summary.unreadCount > 0 ? 'text-amber-300' : 'text-white/65'}
                            />
                            <span>Notifications</span>
                            {notif.summary.unreadCount > 0 && (
                              <span className="rounded-full bg-white/[0.14] px-1.5 py-[1px] text-[9.5px] font-semibold tabular-nums text-white/85">
                                {notif.summary.unreadCount} unread
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5">
                          {view === 'notifications' && (
                            <button
                              type="button"
                              aria-label="Notification settings"
                              title="Notification settings"
                              onClick={() => {
                                setSettingsSection('notifications')
                                setView('settings')
                              }}
                              className="grid h-[24px] w-[24px] place-items-center rounded-full bg-white/[0.08] text-white/70 transition-colors hover:bg-white/[0.16] hover:text-white"
                            >
                              <GearSix size={12.5} weight="regular" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Close notch"
                            title="Close notch"
                            onClick={close}
                            className="grid h-[24px] w-[24px] place-items-center rounded-full bg-white/[0.1] text-white/80 transition-colors hover:bg-white/[0.18] hover:text-white"
                          >
                            <X size={11.5} weight="bold" />
                          </button>
                        </div>
                      </div>
                    )
                  : ({ isPinned, togglePin, close }) => {
                    const compactBar = size.width < 665
                    return (
                    <div
                      className={`flex w-full items-center justify-between ${compactBar ? 'gap-1' : 'gap-2'}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Left: Clipdesk Brand Logo + Sleek Icon Utility Capsule */}
                      <div className={`flex min-w-0 shrink-0 items-center ${compactBar ? 'gap-1' : 'gap-2'}`}>
                        <button
                          type="button"
                          onClick={() => setView('workspace')}
                          className="flex shrink-0 items-center gap-1.5 rounded-[8px] py-0.5 pr-0.5 text-left transition-opacity hover:opacity-90"
                        >
                          <img
                            src="/logo.png"
                            alt="Clipdesk"
                            draggable={false}
                            className="h-[19px] w-[19px] shrink-0 rounded-[5px] object-cover"
                          />
                          {!compactBar && (
                            <span className="text-[13px] font-semibold tracking-[-0.015em] text-white">
                              Clipdesk
                            </span>
                          )}
                        </button>

                        <div className="flex shrink-0 items-center gap-0.5 rounded-[10px] border border-white/[0.08] bg-[#141416] p-[2px]">
                          <button
                            type="button"
                            aria-label={isPinned ? 'Unlock notch auto-hide' : 'Keep notch open'}
                            aria-pressed={isPinned}
                            title={isPinned ? 'Pinned open · Click to auto-hide' : 'Keep notch pinned open'}
                            onClick={togglePin}
                            className={`grid h-[21px] w-[21px] shrink-0 place-items-center rounded-[7px] transition-colors ${
                              isPinned
                                ? 'bg-white text-black'
                                : 'text-white/60 hover:bg-white/[0.08] hover:text-white'
                            }`}
                          >
                            <FrameCorners size={12.5} weight={isPinned ? 'fill' : 'regular'} />
                          </button>

                          <button
                            type="button"
                            aria-label="Keep Awake"
                            title={keepAwake ? 'Keep Awake is active' : 'Keep Awake'}
                            onClick={openAwake}
                            className={`grid h-[21px] w-[22px] shrink-0 place-items-center rounded-[7px] transition-colors ${
                              keepAwake
                                ? 'bg-white text-[#141416]'
                                : 'text-white/60 hover:bg-white/[0.08] hover:text-white'
                            }`}
                          >
                            <Coffee size={13} weight={keepAwake ? 'fill' : 'regular'} />
                          </button>
                        </div>
                      </div>

                      {/* Right: Integrated Navigation Switcher Pill + Close */}
                      <div className={`flex shrink-0 items-center ${compactBar ? 'gap-1' : 'gap-1.5'}`}>
                        <div className={`flex items-center rounded-[10px] border border-white/[0.08] bg-[#141416] ${compactBar ? 'gap-0 p-[2px]' : 'gap-0.5 p-[2.5px]'}`}>
                          {shownHeaderTabs.map((tab) => {
                            const active = view === tab.id
                            const showText = Boolean(tab.text) && !compactBar && (view !== 'agents' || active)
                            const showIcon = !tab.hideIconInWide || compactBar || view === 'agents'
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                aria-label={tab.label}
                                aria-pressed={active}
                                title={tab.label}
                                onClick={() => setView(tab.id)}
                                className={`relative flex h-[23px] items-center justify-center rounded-[7px] text-[11px] font-medium transition-colors ${
                                  showText ? 'px-2.5' : compactBar ? 'w-[21px]' : 'w-[24px]'
                                } ${
                                  active
                                    ? 'text-white'
                                    : tab.id === 'music' && isPlayingAudio
                                      ? 'text-white/90 hover:bg-white/[0.07]'
                                      : 'text-white/55 hover:bg-white/[0.07] hover:text-white/95'
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="header-active-pill"
                                    transition={headerSpring}
                                    className="absolute inset-0 rounded-[7px] bg-white/[0.14]"
                                  />
                                )}
                                <span className="relative z-10 flex items-center gap-1">
                                  {showIcon && tab.icon}
                                  {showText && tab.text}
                                </span>
                              </button>
                            )
                          })}

                          {/* Audio HUD Popover inside header pill */}
                          {!compactBar && (
                            <AudioControl
                              compact
                              state={audioHud.state}
                              flipUp={false}
                              onVolume={audioHud.setVolume}
                              onToggleMute={() => audioHud.toggleMute()}
                              onSelectOutput={audioHud.setOutput}
                              onBrightness={audioHud.setBrightness}
                              onOpenRefresh={audioHud.refresh}
                            />
                          )}

                          {/* Upgraded Notifications Bell */}
                          <button
                            type="button"
                            aria-label={notif.summary.unreadCount > 0 ? `Notifications · ${notif.summary.unreadCount}` : 'Notifications'}
                            title="Notifications"
                            aria-pressed={view === 'notifications'}
                            onClick={() => setView((cur) => (cur === 'notifications' ? 'workspace' : 'notifications'))}
                            className={`relative grid h-[23px] ${compactBar ? 'w-[21px]' : 'w-[25px]'} place-items-center rounded-[7px] transition-colors ${
                              view === 'notifications'
                                ? 'bg-white/[0.16] text-white'
                                : notif.summary.unreadCount > 0
                                  ? 'text-amber-300 hover:bg-white/[0.08]'
                                  : 'text-white/75 hover:bg-white/[0.07] hover:text-white'
                            }`}
                          >
                            <BellRinging
                              size={13}
                              weight={view === 'notifications' || notif.summary.unreadCount > 0 ? 'fill' : 'duotone'}
                            />
                            {notif.summary.unreadCount > 0 && (
                              <span
                                aria-hidden
                                className="absolute right-[2px] top-[3px] h-[5.5px] w-[5.5px] rounded-full bg-[#FF453A] ring-1 ring-[#141416]"
                              />
                            )}
                          </button>

                          {/* Settings */}
                          <button
                            type="button"
                            aria-label="Settings"
                            title="Settings"
                            aria-pressed={view === 'settings'}
                            onClick={() => {
                              setSettingsSection(view === 'agents' ? 'agents' : 'notch')
                              setView((cur) => (cur === 'settings' ? 'workspace' : 'settings'))
                            }}
                            className={`relative grid h-[23px] ${compactBar ? 'w-[21px]' : 'w-[24px]'} place-items-center rounded-[7px] transition-colors ${
                              view === 'settings'
                                ? 'bg-white/[0.14] text-white'
                                : 'text-white/55 hover:bg-white/[0.07] hover:text-white/95'
                            }`}
                          >
                            <GearSix size={13} weight="regular" />
                          </button>
                        </div>

                        {/* Circular Close Button (×) */}
                        <button
                          type="button"
                          aria-label="Close notch"
                          title="Close notch"
                          onClick={() => { setHoldOpen(false); close() }}
                          className={`grid shrink-0 place-items-center rounded-full border border-white/[0.08] bg-white/[0.07] text-white/75 transition-colors hover:bg-white/[0.16] hover:text-white ${
                            compactBar ? 'h-[23px] w-[23px]' : 'h-[26px] w-[26px]'
                          }`}
                        >
                          <X size={11} weight="bold" />
                        </button>
                      </div>
                    </div>
                  )
                }
            }
            expandedContent={
              <motion.div
                key={view}
                initial={{ opacity: 0.65, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.08, ease: 'easeOut' }}
                className="h-full"
              >
                  {view === 'agents' ? (
                    <AgentsView sessions={agents.sessions} installed={agents.installed} onSize={setAgentHeight} settings={agentSettings} />
                  ) : view === 'awake' ? (
                    <KeepAwakeView awake={awake} pluggedIn={!battery.supported || battery.charging} />
                  ) : view === 'workspace' ? (
                    <WorkspaceView
                      tasks={tasks}
                      timer={timer}
                      minutes={settings.focusMinutes ?? 45}
                      onMinutes={(m) => setSettings((s) => ({ ...s, focusMinutes: m }))}
                      timerSound={settings.timerSound ?? true}
                      onTimerSound={(on) => setSettings((s) => ({ ...s, timerSound: on }))}
                      log={focusLog}
                      reminders={reminders}
                      visibleCards={settings.workspaceCards}
                    />
                  ) : view === 'insights' ? (
                    <InsightsView tasks={tasks.tasks} log={focusLog} />
                  ) : view === 'reminder' && ringing ? (
                    <ReminderView
                      reminder={ringing}
                      accent={accent}
                      onSnooze={() => {
                        reminders.snooze(ringing.id, 5)
                        endRing()
                      }}
                      onDismiss={() => {
                        reminders.remove(ringing.id)
                        endRing()
                      }}
                    />
                  ) : view === 'update' && updateState ? (
                    <UpdateView
                      update={updateState}
                      onDownload={() => {
                        setHoldOpen(true)
                        clearTimeout(release.current)
                        void window.bridge?.invoke('update:download')
                      }}
                      onInstall={() => void window.bridge?.invoke('update:install')}
                      onDismiss={() => {
                        void window.bridge?.invoke('update:dismiss')
                        setHoldOpen(false)
                        setCloseKey((k) => k + 1)
                      }}
                      onCheck={() => void window.bridge?.invoke('update:check')}
                      onOpenNotes={() => void window.bridge?.invoke('update:open-notes')}
                    />
                  ) : view === 'done' ? (
                    <DoneView
                      timer={timer}
                      minutes={settings.focusMinutes ?? 45}
                      accent={accent}
                      onDone={() => {
                        setHoldOpen(false)
                        setCloseKey((k) => k + 1)
                      }}
                    />
                  ) : view === 'capture' && capture ? (
                    <CaptureView
                      item={capture}
                      accent={accent}
                      onDone={() => {
                        setHoldOpen(false)
                        setCloseKey((k) => k + 1)
                      }}
                    />
                  ) : view === 'files' ? (
                    <FileStrip accent={accent} dragging={dragging} onCount={setShelfCount} />
                  ) : view === 'bookmarks' ? (
                    <BookmarksView store={bookmarks} />
                  ) : view === 'notifications' ? (
                    <NotificationsView
                      summary={notif.summary}
                      entries={notif.entries}
                      busy={notif.busy}
                      onEnable={() => void notif.enable()}
                      onRefresh={() => void notif.refresh()}
                      onMarkRead={(id) => void notif.markRead(id)}
                      onMarkAllRead={() => void notif.markAllRead()}
                      onTogglePin={(id) => void notif.togglePin(id)}
                      onDelete={(id) => void notif.deleteEntry(id)}
                      onClear={() => void notif.clearHistory()}
                      onOpenSettings={() => {
                        setSettingsSection('notifications')
                        setView('settings')
                      }}
                      onOpenPrivacy={notif.openPrivacy}
                    />
                  ) : view === 'music' ? (
                    <MusicView
                      media={nowPlaying?.title ? nowPlaying : null}
                      tint={albumTint}
                    />
                  ) : view === 'settings' ? (
                    <SettingsPanel
                      settings={settings}
                      onChange={setSettings}
                      initialSection={settingsSection}
                      onOpenUpdate={() => setView('update')}
                    />
                  ) : (
                    <DeskView
                      tasks={tasks}
                      timer={timer}
                      minutes={settings.focusMinutes ?? 45}
                    />
                  )}
              </motion.div>
            }
          >
            {(isOpen) =>
              !isOpen && (
                <CollapsedStatus
                  awake={keepAwake ? <AwakePill state={awake.state} onOpen={openAwake} /> : undefined}
                  nowPlaying={nowPlaying}
                  tasks={tasks}
                  timer={timer}
                  privacy={privacy}
                  battery={battery}
                  moment={moment}
                  hud={audioHud.hud}
                  agent={agentActivity}
                  notifications={notif.summary}
                  onOpenNotifications={() => {
                    setOpenKey((k) => k + 1)
                    setView('notifications')
                  }}
                  bookmarkToast={bookmarkToast}
                  linkDrop={draggingLink}
                  onOpenBookmarks={() => {
                    setBookmarkToast(null)
                    setOpenKey((k) => k + 1)
                    setView('bookmarks')
                  }}
                />
              )
            }
          </NotchChassis>
        </div>
      </div>
    </React.Fragment>
  )
}
