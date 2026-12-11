# Clipdesk Privacy Policy

_Last updated: December 2026_

Clipdesk is an open-source Windows desktop notch utility built by Ritesh Kumar Singh (`@neutron420`). It requires no account, contains no analytics or advertising, and runs locally on your PC.

## What stays on your PC

Clipdesk reads the following locally from Windows to power the notch interface. None of this data is uploaded to any telemetry server:

- **Now playing media**: track title, artist, playback position, and artwork from Windows SMTC.
- **Notifications inbox (optional, disabled by default)**: captured via the local Windows `UserNotificationListener` helper only when you turn notification history on. Previews (title and body) stay off unless explicitly enabled, and excluded apps are never saved.
- **Coding agent activity (optional)**: reads local session state from Claude Code, Codex, and Antigravity on your machine to show thinking/completion status in the closed notch.
- **Microphone and camera indicators**: read from Windows privacy capability records. Clipdesk never records audio or video.
- **Audio, brightness, battery, Wi-Fi, and Bluetooth**: local system state, audio output devices, and device battery percentages where supported.
- **System metrics & most-used apps**: CPU, GPU, and memory usage, plus Windows' local most-used apps list.
- **Screenshots**: watches your local Screenshots folder so recent captures appear in the notch.
- **Screen time (optional)**: if ScreenWise is installed on your PC, Clipdesk reads today's local total read-only from its SQLite database.
- **Glass surface style**: captures the screen strip behind the notch in memory solely to render the real-time blur effect. Nothing is saved or transmitted.

## What Clipdesk saves locally

Clipdesk stores your preferences, tasks, reminders, focus log, pinned files / Shelf paths, companion photo (if set), optional notification history (`notifications-history.json`), and cached app icons (`notification-icons.json`) in your local user-data folder. You can clear notification history or delete these files at any time.

## Optional network requests

- **Synced lyrics**: when active media is playing and lyrics are requested, Clipdesk queries the public `lrclib.net` API using the track's title, artist, album, and duration to retrieve time-synced lyrics.
- **AI usage limits (optional)**: when enabled by you, Clipdesk uses local Claude Code or Codex credentials to request usage percentages directly from Anthropic (`api.anthropic.com`) or OpenAI (`chatgpt.com`).
- **Auto-updates**: standalone GitHub builds check GitHub Releases for newer versions. Microsoft Store builds update through the Microsoft Store.

External links you explicitly click (such as GitHub, Sponsor, or Buy Me a Coffee) open in your default browser.

## Children

Clipdesk does not knowingly collect personal information from anyone, including children.

## Changes

Any updates to this policy will be published in this repository with an updated date.

## Contact

Questions or issues? [Open an issue on GitHub](https://github.com/neutron420/clipdesk/issues).
