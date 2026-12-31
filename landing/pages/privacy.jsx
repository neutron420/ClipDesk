import Head from 'next/head'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { SiteFooter, SiteNav } from '../components/SiteFooter'

export default function PrivacyPage() {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content" />
        <title>Privacy Policy | Clipdesk for Windows</title>
        <meta
          name="description"
          content="How Clipdesk keeps your tasks, notes, bookmarks, notifications, and AI coding agent activity private and local on your Windows PC."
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

          <article className="article-main" style={{ maxWidth: 760 }}>
            <header className="page-header">
              <h1>Privacy Policy</h1>
              <p>Last updated: December 2026. Clipdesk runs locally on your Windows PC with zero accounts, ads, or analytics.</p>
            </header>

            <div className="article-prose">
              <h2>What stays on your PC</h2>
              <p>
                Clipdesk reads the following locally from Windows to power the notch interface. None of this data is
                uploaded to any telemetry server:
              </p>
              <ul>
                <li>
                  <strong>Now playing media:</strong> track title, artist, playback position, and artwork from Windows
                  SMTC.
                </li>
                <li>
                  <strong>Notifications inbox (optional, disabled by default):</strong> captured via the local Windows
                  notification helper only when you enable history. Previews stay off unless explicitly turned on, and
                  excluded apps are never saved.
                </li>
                <li>
                  <strong>Coding agent activity (optional):</strong> reads local session state and hook events from
                  Claude Code, Codex, Grok Build, Devin, and Antigravity on your machine over a local Windows named pipe.
                </li>
                <li>
                  <strong>Microphone and camera indicators:</strong> read from Windows privacy capability records.
                  Clipdesk never records video or captures background telemetry.
                </li>
                <li>
                  <strong>Audio, brightness, battery, and screenshots:</strong> local system controls, device battery
                  levels, and your local Screenshots folder for quick drag-and-drop onto the File shelf.
                </li>
              </ul>

              <h2>What Clipdesk saves locally</h2>
              <p>
                Clipdesk stores your preferences, tasks, reminders, focus log, pinned files, custom dock apps, optional
                notification history, and cached app icons inside your local Windows user-data directory. You can clear
                or remove those files anytime.
              </p>

              <h2>Optional network requests</h2>
              <ul>
                <li>
                  <strong>Synced lyrics:</strong> when active media is playing and lyrics are viewed, Clipdesk queries the
                  public <code>lrclib.net</code> API using track metadata.
                </li>
                <li>
                  <strong>AI usage limits (optional):</strong> when enabled, Clipdesk uses your local credentials to
                  fetch subscription usage percentages directly from your provider.
                </li>
                <li>
                  <strong>Updates:</strong> Microsoft Store builds update through the Microsoft Store.
                </li>
              </ul>
            </div>
          </article>
        </main>

        <SiteFooter />
      </div>
    </>
  )
}
