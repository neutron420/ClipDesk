import Head from 'next/head'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { AgentName } from '../components/AgentName'
import { DOWNLOAD_URL, STORE_URL, SiteFooter, SiteNav, WindowsIcon } from '../components/SiteFooter'

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'Does Clipdesk show Claude Code, Codex, Grok Build, Devin, and Antigravity in the Windows notch?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Clipdesk shows active sessions from Claude Code, Codex, Grok Build, Devin, and Antigravity in a compact status bar at the top edge of Windows 10 and Windows 11, including the current step, lines changed, token count, permission prompts, comments, and replies.',
      },
    },
    {
      '@type': 'Question',
      name: 'How do I get notified when an AI coding agent finishes or needs permission on Windows?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Enable Claude Code, Codex, Grok Build, Devin, or Antigravity under Settings -> AI agents inside Clipdesk. When a turn starts or pauses for approval, the closed notch pill displays an indicator and expands automatically when a question needs your decision.',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I approve Claude Code, Codex, or Grok Build commands directly from the notch?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Turn on Ask me in the notch in Settings -> AI agents to answer Bash, PowerShell, Edit, Write, MultiEdit, apply_patch, and Grok PreToolUse requests with Allow, Always (when supported), or Deny right in the bar.',
      },
    },
    {
      '@type': 'Question',
      name: 'How does Clipdesk connect without an API key or account?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Clipdesk installs a tiny local Windows helper (ClipdeskAgentHook.exe) that connects to the running app over a private Windows named pipe and reads local session metadata on your machine.',
      },
    },
    {
      '@type': 'Question',
      name: 'Do I have to configure JSON hooks manually?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. Flipping an agent switch in Clipdesk Settings automatically inserts only Clipdesk hook entries into Claude Code (~/.claude/settings.json), Codex (~/.codex/hooks.json), Grok Build (~/.grok/hooks/clipdesk.json), or Antigravity (~/.gemini/config/hooks.json), leaving your existing hooks untouched.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does Clipdesk upload my code, diffs, or prompts anywhere?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'No. Everything stays local to your Windows PC over the named pipe and local session files. Clipdesk requires no sign-in and uploads no prompts, diffs, or transcripts.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does it work on multiple monitors or non-notch Windows displays?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Clipdesk draws its Dynamic Island bar cleanly across standard Windows 10 and Windows 11 monitors with no special hardware required, and supports left, center, or right alignment across single or multiple displays.',
      },
    },
  ],
}

function SidebarCta({ mobileEnd = false }) {
  return (
    <div className={mobileEnd ? 'clip-cta clip-cta--end' : 'clip-cta'}>
      <img className="clip-cta-icon" src="/logo.png" alt="" width="52" height="52" />
      <p className="clip-cta-eyebrow">Clipdesk for Windows</p>
      <p className="clip-cta-title">Tasks, files, and AI coding agents in your Windows notch.</p>
      <a className="clip-cta-download" href={DOWNLOAD_URL}>
        <WindowsIcon size={13} />
        <span>Download</span>
      </a>
      <Link className="clip-cta-link" href="/#tour">
        <span>Explore all features</span>
        <ChevronRight size={14} strokeWidth={2.1} aria-hidden="true" />
      </Link>
    </div>
  )
}

export default function ClaudeCodeNotificationsPage() {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
        <title>Claude Code, Codex, Grok Build, Devin &amp; Antigravity in your Windows notch | Clipdesk</title>
        <meta
          name="description"
          content="Follow live Claude Code, Codex, Grok Build, Devin, and Antigravity sessions, approve commands, view lines changed and tokens, read comments, and reply from the Clipdesk Windows notch."
        />
        <link rel="icon" href="/logo.png" />
        <link rel="preload" as="image" href="/shots/agents-spotlight.jpg" fetchPriority="high" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      </Head>

      <div className="subpage-wrap">
        <SiteNav />

        <main id="main-content" className="article-shell">
          <nav aria-label="Breadcrumb" className="article-breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/#ai-agents">Features</Link>
          </nav>

          <div className="article-layout">
            <article className="article-main">
              <header>
                <h1>
                  <AgentName agent="claude" suffix="," /> <AgentName agent="codex" suffix="," />{' '}
                  <AgentName agent="grok" suffix="," /> <AgentName agent="devin" /> &amp;{' '}
                  <AgentName agent="antigravity" /> in your Windows notch
                </h1>
              </header>

              <div className="article-prose">
                <p>
                  Clipdesk keeps a one-line readout of every coding agent running on your Windows PC at the top edge
                  of your screen: what you asked, the tool step it is on, lines changed, comments, and tokens used. When
                  Claude Code, Codex, or Grok Build asks before running a command or editing a file, you can approve it
                  or send a follow-up without leaving your editor or browser.
                </p>

                <p>
                  <strong>In short:</strong> Flip the switches in Clipdesk and your hooks are configured locally over a
                  private Windows named pipe. No account, no API key, and nothing uploaded. Clipdesk is free for
                  Windows 10 and Windows 11.
                </p>

                <img
                  className="article-shot"
                  src="/shots/agents-spotlight.jpg"
                  alt="Clipdesk showing Claude Code, Codex, and Antigravity live in the Windows notch above Windows Terminal over desktop wallpaper"
                  width={1920}
                  height={1080}
                  fetchPriority="high"
                />

                <h2>What the notch shows</h2>
                <p>
                  Open the <strong>Agents</strong> tab inside the expanded notch while a session runs to see:
                </p>
                <ul>
                  <li>
                    <strong>Who and what</strong>: the active agent badge (<strong>Claude</strong>,{' '}
                    <strong>Codex</strong>, <strong>Grok Build</strong>, <strong>Devin</strong>, or{' '}
                    <strong>Antigravity</strong>) beside the prompt you gave it and live elapsed timer.
                  </li>
                  <li>
                    <strong>Lines changed</strong>: added and removed line count for the current turn, shown right in
                    the bar (such as <code>+32 −8</code>).
                  </li>
                  <li>
                    <strong>Tokens</strong>: session usage counter, with a hover tooltip showing percentage of context
                    window used when available.
                  </li>
                  <li>
                    <strong>The step it’s on</strong>: live action label and progress bar (for instance{' '}
                    <code>Run npm test</code> or <code>Edit BookmarksView.tsx</code>), plus active plan progress like{' '}
                    <code>Plan 2/3</code>.
                  </li>
                  <li>
                    <strong>Its steps</strong>: a collapsible step counter pill (collapsed by default) so you can
                    expand past actions without crowding the bar.
                  </li>
                  <li>
                    <strong>Several sessions</strong>: multiple runs across Claude Code, Codex, Grok Build, Devin, and
                    Antigravity each get a switchable chip at the top of the bar, with a quick toggle between live
                    sessions and recent history.
                  </li>
                </ul>

                <p>
                  When the notch closes, the agent’s icon stays on the left. On the right, a spinner shows work in
                  progress. An orange badge means the agent needs permission, and a green checkmark means it’s done.
                </p>

                <div className="article-shot notch-preview" role="img" aria-label="Claude is working in the closed Clipdesk notch">
                  <div className="notch-preview-bar" aria-hidden="true">
                    <img src="/claude-mascot.svg" alt="" width="30" height="30" />
                    Claude
                    <span className="notch-preview-spinner" />
                  </div>
                </div>

                <h2>Answer its questions from the notch</h2>
                <p>
                  When an agent pauses to ask permission for a shell command or file edit, Clipdesk expands and surfaces
                  the exact command or patch detail along with three actions:
                </p>
                <ul>
                  <li>
                    <strong>Allow</strong> approves the command or file change this once.
                  </li>
                  <li>
                    <strong>Always</strong> appears when Claude Code offers a matching project rule, allowing that
                    command pattern in the current repository.
                  </li>
                  <li>
                    <strong>Deny</strong> rejects the request cleanly so the agent stops or tries another path.
                  </li>
                </ul>

                <p>
                  Notch approvals support <code>Bash</code>, <code>PowerShell</code>, <code>Edit</code>,{' '}
                  <code>Write</code>, <code>MultiEdit</code>, and <code>apply_patch</code>. They are off by default so
                  you stay in control. Enable <strong>Ask me in the notch</strong> in{' '}
                  <strong>Settings › AI agents</strong>. If a request is not answered within 5 minutes (or for
                  multi-choice questions), click <strong>In app</strong> or answer directly in the terminal window.
                </p>

                <img
                  className="article-shot"
                  src="/shots/agents-question.jpg"
                  alt="Expanded Clipdesk Windows notch displaying a Run this command permission prompt with Deny, Always, and Allow actions"
                  width={1712}
                  height={338}
                  loading="lazy"
                />

                <h2>Message it while it works</h2>
                <p>
                  Beside the active step sits an inline message box so you can steer a run without hunting for the right
                  terminal tab. If you hit send while a task is still running, Clipdesk queues your message until the
                  next hook checkpoint (or next turn) and lets you cancel a queued message with one click before it is
                  delivered.
                </p>
                <p>
                  Once a turn finishes, Clipdesk streams the final summary directly into the bar (with{' '}
                  <strong>Show more</strong> for longer answers). Type a follow-up in <strong>Reply to …</strong> to
                  start the next turn right from the notch, or click the terminal icon (<strong>Open</strong>) to jump
                  straight back to your editor or CLI window.
                </p>

                <img
                  className="article-shot"
                  src="/shots/agents-reply.jpg"
                  alt="Expanded Clipdesk notch showing a finished Claude Code summary alongside the inline Reply to Claude input field"
                  width={1712}
                  height={338}
                  loading="lazy"
                />

                <h2 id="grok-build">Grok Build in the notch</h2>
                <p>
                  Turn on <strong>Grok Build</strong> in <strong>Settings › AI agents</strong> and Clipdesk writes its
                  local hook config to <code>~/.grok/hooks/clipdesk.json</code> alongside reading your{' '}
                  <code>~/.grok</code> session transcripts. Active tool calls, <code>PreToolUse</code> permission
                  prompts, comments, and replies stream live in the bar just like Claude Code.
                </p>

                <h2 id="devin">Devin session monitoring</h2>
                <p>
                  Enable <strong>Devin</strong> in <strong>Settings › AI agents</strong> to follow local Devin CLI and
                  autonomous task runs right from the top edge of your screen, complete with live plan step indicators,
                  commentary drawer, line diff counters, and an inline <strong>Reply to Devin</strong> prompt box.
                </p>

                <h2>Set it up</h2>
                <p>Clipdesk wires up the local hooks for you in four quick steps:</p>
                <ol>
                  <li>
                    <a href={DOWNLOAD_URL}>Download Clipdesk</a> for Windows 10 or Windows 11 from the{' '}
                    <a href={STORE_URL} target="_blank" rel="noopener noreferrer">
                      Microsoft Store
                    </a>
                    .
                  </li>
                  <li>
                    Open the notch, go to <strong>Settings › AI agents</strong>, and turn on{' '}
                    <strong>Claude Code</strong>, <strong>Codex</strong>, <strong>Grok Build</strong>,{' '}
                    <strong>Devin</strong>, or <strong>Antigravity</strong>.
                  </li>
                  <li>
                    Clipdesk writes only its own hook entries into <code>~/.claude/settings.json</code> (Claude Code),{' '}
                    <code>~/.codex/hooks.json</code> (Codex), <code>~/.grok/hooks/clipdesk.json</code> (Grok Build), or{' '}
                    <code>~/.gemini/config/hooks.json</code> (Antigravity), leaving all existing settings intact.
                  </li>
                  <li>
                    Optional: turn on <strong>Ask me in the notch</strong> if you want shell and file-edit approvals to
                    appear at the top of your screen. Start a session as usual and it appears automatically.
                  </li>
                </ol>
                <p>
                  To stop tracking an agent at any time, toggle it off in <strong>Settings › AI agents</strong> and
                  Clipdesk removes only the entries it added.
                </p>

                <h2>How it compares with CLI terminal alerts</h2>
                <p>
                  Terminal bells and Windows toast popups disappear in seconds and only tell you <em>that</em> an agent
                  stopped, forcing you to Alt-Tab across Windows Terminal, VS Code, and Cursor to find which session
                  asked for input. Clipdesk keeps active sessions pinned quietly at the top edge of your screen so you
                  can see <em>what</em> changed, inspect the exact command, click <strong>Allow</strong> or{' '}
                  <strong>Deny</strong>, and keep working.
                </p>

                <h2>Private by design</h2>
                <ul>
                  <li>
                    Hooks run locally via a lightweight Windows helper (<code>ClipdeskAgentHook.exe</code>) talking over
                    a private per-install Windows named pipe (<code>\\.\pipe\clipdesk-agents-…</code>).
                  </li>
                  <li>
                    Clipdesk reads only the tail of local session logs on your PC to display steps, answers, and token
                    counts.
                  </li>
                  <li>Nothing is sent to any cloud server, and no account or API key is required.</li>
                </ul>

                <h2>Questions</h2>

                <h3>Does Clipdesk show Claude Code, Codex, Grok Build, Devin, and Antigravity in the Windows notch?</h3>
                <p>
                  Yes. Clipdesk supports live multi-session monitoring across all five agents at the top of Windows 10
                  and Windows 11, complete with separate agent icons, diffs, comments, and token counts.
                </p>

                <h3>How do I get notified when an AI coding agent finishes or needs permission on Windows?</h3>
                <p>
                  Once hooks are enabled in <strong>Settings › AI agents</strong>, the compact notch pill shows a subtle
                  spinner while running, switches to an orange prompt indicator when waiting on permission, and flashes a
                  green checkmark when a turn completes.
                </p>

                <h3>Can I approve Claude Code or Codex commands directly from the notch?</h3>
                <p>
                  Yes. Enable <strong>Ask me in the notch</strong> in settings to handle <code>Bash</code>,{' '}
                  <code>PowerShell</code>, <code>Edit</code>, <code>Write</code>, <code>MultiEdit</code>, and{' '}
                  <code>apply_patch</code> requests with <strong>Allow</strong>, <strong>Always</strong>, or{' '}
                  <strong>Deny</strong> right in the notch.
                </p>

                <h3>How does Clipdesk connect without an API key or account?</h3>
                <p>
                  It uses native local hook scripts provided by Claude Code, Codex, and Antigravity, communicating strictly
                  inside your Windows machine over a local named pipe.
                </p>

                <h3>Do I have to configure JSON hooks manually?</h3>
                <p>
                  No. Clipdesk edits the hook config atomically when you toggle each agent in settings and preserves any
                  custom hooks or matchers you already use.
                </p>

                <h3>Does Clipdesk upload my code, diffs, or prompts anywhere?</h3>
                <p>
                  Never. All agent tracking, diff counters, and session history remain strictly on your local disk. Read
                  the <Link href="/privacy/">privacy policy</Link> for complete details.
                </p>

                <h3>Does it work on multiple monitors or standard Windows screens?</h3>
                <p>
                  Yes. Clipdesk draws its Dynamic Island bar in software at the top edge of any Windows 10 or 11
                  monitor (aligned left, center, or right) with zero special hardware needed.
                </p>

                <h2>Get Clipdesk</h2>
                <p>
                  <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">Download Clipdesk free</a> for Windows 10
                  and 11 from the{' '}
                  <a href={STORE_URL} target="_blank" rel="noopener noreferrer">
                    Microsoft Store
                  </a>
                  , or <Link href="/#tour">tour the rest of the workspace</Link> including Focus sessions, Keep Awake,
                  File shelf, and Bookmarks.
                </p>
                <p className="article-updated">Last updated December 31, 2026.</p>
              </div>

              <SidebarCta mobileEnd />
            </article>

            <aside className="article-aside" aria-label="Download Clipdesk">
              <div className="article-aside-inner">
                <SidebarCta />
              </div>
            </aside>
          </div>
        </main>

        <SiteFooter />
      </div>
    </>
  )
}
