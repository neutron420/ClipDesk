import Head from 'next/head'
import Link from 'next/link'
import {
  ArrowLeft, Bell, Bookmark, Coffee, Cpu,
  Download, Gauge, Layers, MessageSquare, Sparkles, TerminalSquare,
} from 'lucide-react'
import { DOWNLOAD_URL, SiteFooter, SiteNav, WindowsIcon } from '../components/SiteFooter'

export const CHANGELOG_RELEASES = [
  {
    id: 'v1.0.11',
    version: 'Clipdesk 1.0.11',
    date: 'December 31, 2026',
    dateTime: '2026-12-31',
    latest: true,
    summary: 'Automatic zero-wrapper 2-way terminal sync: just run agy, claude, codex, grok, or devin normally and send commands straight from the notch.',
    groups: [
      {
        id: 'new',
        label: 'New features',
        items: [
          {
            Icon: TerminalSquare,
            title: 'Automatic 2-way CLI terminal detection & live injection',
            body: 'Run agy, claude, codex, grok, or devin as usual in your terminal and Clipdesk automatically detects the live session PID, links it, and lets replies typed in the notch run directly inside that open terminal (plus optional clipdesk CLI wrapper).',
          },
        ],
      },
    ],
  },
  {
    id: 'v1.0.9',
    version: 'Clipdesk 1.0.9',
    date: 'December 31, 2026',
    dateTime: '2026-12-31',
    latest: false,
    summary: 'Reliable Antigravity IDE window focusing on replies, cleanly formatted agent markdown responses, full-width Show more reading mode, and cleaner header controls.',
    groups: [
      {
        id: 'improved',
        label: 'Improvements',
        items: [
          {
            Icon: TerminalSquare,
            title: 'Antigravity IDE window focusing & reply handoff',
            body: 'Updated agent window matching to detect Antigravity IDE directly on Windows, preserve maximized windows, and focus the IDE reliably when replying from the notch.',
          },
          {
            Icon: MessageSquare,
            title: 'Formatted agent answers & full-width Show more view',
            body: 'Rendered clean bold, inline code, links, and headings inside the Agents tab while expanding Show more to a readable full-width layout with tidier header controls.',
          },
        ],
      },
    ],
  },
  {
    id: 'v1.0.8',
    version: 'Clipdesk 1.0.8',
    date: 'December 31, 2026',
    dateTime: '2026-12-31',
    latest: false,
    summary: 'Grok Build and Devin in the notch, inline agent comments and replies, customizable dock apps, smooth view transitions, and Reicon controls.',
    groups: [
      {
        id: 'new',
        label: 'New features',
        items: [
          {
            Icon: TerminalSquare,
            title: 'Grok Build and Devin live in the notch',
            body: 'Track active Grok Build and Devin sessions alongside Claude Code, Codex, and Antigravity with official brand logos, token counts, line diffs, and Grok PreToolUse command approvals directly from the notch.',
          },
          {
            Icon: MessageSquare,
            title: 'Agent comments & always-ready reply composer',
            body: 'Read inline agent commentary, open a collapsible turn comments drawer, and reply or steer any running session directly from the Agents tab without switching windows.',
          },
          {
            Icon: Layers,
            title: 'Customizable dock apps (.exe & .lnk)',
            body: 'Pin your favorite Windows apps or shortcuts directly in the dock strip, remove unused tiles on hover, and reorder apps from the notch picker or Settings.',
          },
        ],
      },
      {
        id: 'improved',
        label: 'Improvements',
        items: [
          {
            Icon: Gauge,
            title: 'Smooth sliders, Reicon controls & fluid panel crossfades',
            body: 'Upgraded system volume and WMI brightness sliders to zero-delay pointer-captured scrubbing, migrated notch navigation to Reicon icons with CalendarDays for Week, and smoothed transitions across views.',
          },
        ],
      },
    ],
  },
  {
    id: 'v1.0.6',
    version: 'Clipdesk 1.0.6',
    date: 'December 14, 2026',
    dateTime: '2026-12-14',
    latest: false,
    summary: 'Production Windows installer, automatic updates, AI coding agents, Keep Awake lid support, and Notification inbox polish.',
    groups: [
      {
        id: 'new',
        label: 'New features',
        items: [
          {
            Icon: Download,
            title: 'Windows NSIS installer & automatic updates',
            body: 'Install Clipdesk with a clean per-user .exe setup that configures Desktop and Start Menu shortcuts, checks GitHub Releases automatically, and preserves tasks, notes, bookmarks, and settings across upgrades.',
          },
          {
            Icon: TerminalSquare,
            title: 'Claude Code, Codex, and Antigravity in the notch',
            body: 'Follow live coding-agent sessions with active spinners, token counts, +added/-removed lines, expandable step logs, and one-click Allow / Deny command approvals.',
          },
          {
            Icon: Coffee,
            title: 'Keep Awake with interactive ruler & closed-lid mode',
            body: 'Drag the duration ruler cleanly from 15 minutes to 12 hours (or forever), link Keep Awake to Focus sessions, stop safely at 15% battery, and keep AC laptops awake with the lid closed.',
          },
        ],
      },
      {
        id: 'improved',
        label: 'Improvements',
        items: [
          {
            Icon: Bell,
            title: 'Refined Notification inbox and quick controls',
            body: 'Unified lavender card styling matching Keep Awake, crisp transparent app icons without background boxes, unread/pinned filtering, Read all, and Clear (keeping pinned alerts intact).',
          },
          {
            Icon: Gauge,
            title: 'Automatic Workspace layout spacing & Notepad copy',
            body: 'Toggle between 1 to 4 Workspace cards and the notch redistributes width evenly without awkward gaps. Notepad now includes one-click clipboard copying.',
          },
        ],
      },
      {
        id: 'fixes',
        label: 'Fixes',
        items: [
          {
            Icon: Bookmark,
            title: 'Crisp original logos across Bookmarks and notifications',
            body: 'Removed opaque containers behind Slack, GitHub, Figma, Linear, and saved web icons so bookmarks and notifications display clean transparent logos.',
          },
          {
            Icon: Layers,
            title: 'Focus pill separation & Microsoft Store AppX pipeline',
            body: 'Separated the running dot-matrix Focus countdown beside the notch so active Keep Awake timers and Focus pills never overlap, and added automated test & Store packaging scripts.',
          },
        ],
      },
    ],
  },
  {
    id: 'v1.0.0',
    version: 'Clipdesk Initial Release',
    date: 'December 12, 2026',
    dateTime: '2026-12-12',
    latest: false,
    summary: 'A desktop productivity workspace built natively for the top edge of Windows 10 and Windows 11.',
    groups: [
      {
        id: 'new',
        label: 'Highlights',
        items: [
          {
            Icon: Sparkles,
            title: 'Hover-to-open notch shell & Week Kanban board',
            body: 'Reach the top edge of any monitor to expand Today’s tasks, Focus timer, Notepad, Calendar reminders, and a full 7-day Week planner.',
          },
          {
            Icon: Cpu,
            title: 'Spotify / SMTC controls, File shelf & multi-monitor sync',
            body: 'Control system audio devices and brightness from the pill, drop files or clipboard items onto the File shelf, save links fast with Alt+B, and align the notch on left, center, or right.',
          },
        ],
      },
    ],
  },
]

export default function ChangelogPage() {
  const latest = CHANGELOG_RELEASES[0]
  return (
    <>
      <Head>
        <title>Changelog | Clipdesk for Windows</title>
        <meta
          name="description"
          content="What’s new in Clipdesk for Windows, newest first. View release highlights, improvements, and fixes."
        />
        <link rel="icon" href="/logo.png" />
      </Head>

      <div className="subpage-wrap">
        <SiteNav />

        <main id="main-content" className="page-shell section-shell">
          <Link className="page-back" href="/">
            <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
            <span>Back to home</span>
          </Link>

          <header className="page-header">
            <h1>Changelog</h1>
            <p>What’s new in Clipdesk for Windows, newest first.</p>
          </header>

          <ol className="timeline">
            {CHANGELOG_RELEASES.map((release) => (
              <li key={release.id} id={release.id} className="timeline-release">
                <div className="timeline-head">
                  <h2><a href={'#' + release.id}>{release.version}</a></h2>
                  <time dateTime={release.dateTime}>{release.date}</time>
                  {release.latest && <span className="release-badge">Latest</span>}
                </div>

                <p className="timeline-summary">{release.summary}</p>

                {release.latest && (
                  <div className="release-actions">
                    <a className="changelog-btn" href={DOWNLOAD_URL}>
                      <WindowsIcon size={13} />
                      <span>Download {release.version.replace(/^Clipdesk\s+/, '')}</span>
                    </a>
                  </div>
                )}

                {release.groups.map((group) => (
                  <section key={group.id} className="timeline-group" aria-labelledby={`${release.id}-${group.id}`}>
                    <h3 id={`${release.id}-${group.id}`}>{group.label}</h3>
                    <ul>
                      {group.items.map((item) => {
                        const Icon = item.Icon
                        return (
                          <li key={item.title} className="change-card">
                            <Icon size={22} strokeWidth={1.65} className="change-icon" aria-hidden="true" />
                            <div>
                              <h4>{item.title}</h4>
                              <p>{item.body}</p>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </li>
            ))}
          </ol>
        </main>

        <SiteFooter />
      </div>
    </>
  )
}
