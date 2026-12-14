import React from 'react'
import { motion } from 'motion/react'
import { ArrowClockwise, ArrowSquareOut, CheckCircle, DownloadSimple, WarningCircle } from '@phosphor-icons/react'
import type { UpdateState } from '../../../main/updater'

export const UPDATE_WIDTH = 388
export const UPDATE_HEIGHT = 188

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

interface UpdateViewProps {
  update: UpdateState
  onDownload: () => void
  onInstall: () => void
  onDismiss: () => void
  onCheck: () => void
  onOpenNotes: () => void
}

/**
 * In-notch Update card: shows available release summary, live download progress,
 * post-update confirmation, and Update Now / Later / View Release Notes / Restart controls.
 */
export const UpdateView: React.FC<UpdateViewProps> = ({
  update,
  onDownload,
  onInstall,
  onDismiss,
  onCheck,
  onOpenNotes,
}) => {
  const updatedBanner = Boolean(update.justUpdatedFrom) && update.status !== 'available' && update.status !== 'downloading' && update.status !== 'ready'
  const notes = update.releaseNotes && update.releaseNotes.length > 0
    ? update.releaseNotes
    : ['Performance, stability, and reliability improvements.']

  const title = updatedBanner
    ? 'Update successful'
    : update.status === 'downloading'
      ? 'Downloading update…'
      : update.status === 'ready'
        ? 'Ready to install'
        : update.status === 'installing'
          ? 'Installing update…'
          : update.status === 'error'
            ? 'Update failed'
            : 'Clipdesk Update Available'

  const subtitle = updatedBanner
    ? `Updated cleanly from v${update.justUpdatedFrom} to v${update.version}`
    : update.status === 'downloading'
      ? `Version ${update.next ?? ''} · ${update.percent ?? 0}%${update.totalMb ? ` (${update.transferredMb ?? 0} / ${update.totalMb} MB)` : ''}`
      : update.status === 'ready'
        ? `Version ${update.next ?? ''} is downloaded and verified.`
        : update.status === 'installing'
          ? 'Clipdesk will restart automatically. Your data stays safe.'
          : update.status === 'error'
            ? (update.error ?? 'Could not complete update.')
            : `Version ${update.next ?? ''} is ready to install.`

  return (
    <div
      className="flex h-full flex-col justify-between rounded-[14px] bg-[#141416] px-3.5 py-2.5 text-white ring-1 ring-white/[0.08]"
      onClick={stop}
    >
      <div className="flex items-start gap-2.5">
        <div
          className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] ${
            updatedBanner || update.status === 'ready'
              ? 'bg-[#30D158]/18 text-[#30D158]'
              : update.status === 'error'
                ? 'bg-[#FF453A]/18 text-[#FF6961]'
                : 'bg-[#0A84FF]/18 text-[#64D2FF]'
          }`}
        >
          {updatedBanner || update.status === 'ready' ? (
            <CheckCircle size={18} weight="duotone" />
          ) : update.status === 'error' ? (
            <WarningCircle size={18} weight="duotone" />
          ) : update.status === 'installing' ? (
            <ArrowClockwise size={17} weight="bold" className="animate-spin" />
          ) : (
            <DownloadSimple size={17} weight="bold" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-[13px] font-semibold leading-tight text-white">{title}</h3>
            {update.next && !updatedBanner && (
              <span className="shrink-0 rounded-full bg-white/[0.09] px-2 py-[1px] text-[10px] font-medium tabular-nums text-white/75">
                v{update.version} → v{update.next}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-[11px] font-medium text-white/55">{subtitle}</p>
        </div>
      </div>

      {update.status === 'downloading' ? (
        <div className="my-1.5">
          <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/[0.12]">
            <motion.div
              className="h-full rounded-full bg-[#64D2FF]"
              initial={false}
              animate={{ width: `${Math.min(100, Math.max(4, update.percent ?? 0))}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 30 }}
            />
          </div>
          <p className="mt-1 text-[10px] text-white/40">
            Downloading over HTTPS · Tasks, notes & settings remain untouched.
          </p>
        </div>
      ) : updatedBanner ? (
        <p className="my-1 text-[11px] leading-snug text-white/65">
          All tasks, bookmarks, settings, notes, and schedules were preserved.
        </p>
      ) : update.status === 'error' ? (
        <p className="my-1 text-[11px] leading-snug text-white/55">
          No files were altered and your data remains safe.
        </p>
      ) : (
        <div className="my-1 min-h-0 flex-1 overflow-y-auto pr-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-white/40">What’s new</p>
          <ul className="mt-0.5 space-y-0.5 text-[11px] leading-snug text-white/75">
            {notes.slice(0, 3).map((line, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-[5px] h-[3.5px] w-[3.5px] shrink-0 rounded-full bg-[#64D2FF]" />
                <span className="line-clamp-1">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={onOpenNotes}
          className="inline-flex h-[24px] items-center gap-1 rounded-full px-2 text-[10.5px] font-medium text-white/60 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <span>View Release Notes</span>
          <ArrowSquareOut size={11} weight="bold" />
        </button>

        <div className="flex items-center gap-1.5">
          {updatedBanner ? (
            <button
              type="button"
              onClick={onDismiss}
              className="h-[25px] rounded-full bg-[#30D158] px-3.5 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
            >
              Got it
            </button>
          ) : update.status === 'ready' ? (
            <>
              <button
                type="button"
                onClick={onDismiss}
                className="h-[25px] rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.15] hover:text-white"
              >
                Later
              </button>
              <button
                type="button"
                onClick={onInstall}
                className="h-[25px] rounded-full bg-[#30D158] px-3.5 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
              >
                Restart to Update
              </button>
            </>
          ) : update.status === 'downloading' || update.status === 'installing' ? (
            <button
              type="button"
              onClick={onDismiss}
              className="h-[25px] rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/75 transition-colors hover:bg-white/[0.15] hover:text-white"
            >
              Hide
            </button>
          ) : update.status === 'error' ? (
            <>
              <button
                type="button"
                onClick={onDismiss}
                className="h-[25px] rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.15] hover:text-white"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={onCheck}
                className="h-[25px] rounded-full bg-white px-3.5 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
              >
                Retry
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onDismiss}
                className="h-[25px] rounded-full bg-white/[0.08] px-3 text-[11px] font-medium text-white/70 transition-colors hover:bg-white/[0.15] hover:text-white"
              >
                Later
              </button>
              <button
                type="button"
                onClick={onDownload}
                className="h-[25px] rounded-full bg-white px-3.5 text-[11px] font-semibold text-black transition-opacity hover:opacity-90"
              >
                Update Now
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
