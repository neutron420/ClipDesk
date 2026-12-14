<div align="center">

<img src="resources/icon.png" alt="Clipdesk Logo" width="128" />

# Clipdesk

**Dynamic Island & MacBook Notch, Reimagined for Windows**

Turn the top edge of your Windows 10/11 screen into an always-ready productivity hub — with live AI coding-agent activity, Keep Awake power control, notification history, Spotify & SMTC media controls, Volume/Brightness HUD, Focus timer & Week Kanban, Bookmarks, and a drag-and-drop File Shelf.

<p>
  <img src="https://img.shields.io/badge/Electron-47848F?style=plastic&logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/Next.js-000000?style=plastic&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-20232A?style=plastic&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=plastic&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=plastic&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/C%23_%2F_WinRT-512BD4?style=plastic&logo=dotnet&logoColor=white" alt="C# / WinRT" />
  <img src="https://img.shields.io/badge/Windows_10_%2F_11-0078D6?style=plastic&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPjxwYXRoIGQ9Ik0wIDMuNDQ5TDkuNzUgMi4xdjkuNDUxSDBtMTAuOTQ5LTkuNjAyTDI0IDB2MTEuNEgxMC45NDlNMCAxMi42aDkuNzV2OS40NTFMMCAyMC42OTlNMTAuOTQ5IDEyLjZIMjRWMjRsLTEyLjktMS44MDEiLz48L3N2Zz4%3D" alt="Windows 10 / 11" />
  <img src="https://img.shields.io/badge/MIT_License-C026D3?style=plastic&logo=opensourceinitiative&logoColor=white" alt="MIT License" />
</p>

<p>
  <a href="https://github.com/sponsors/neutron420"><img src="https://img.shields.io/badge/Sponsor_on_GitHub-ea4aaa?style=plastic&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" /></a>
  <a href="https://www.buymeacoffee.com/RiteshSingh"><img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=plastic&logo=buymeacoffee&logoColor=000000" alt="Buy Me a Coffee" /></a>
</p>

</div>

---

## Overview

**Clipdesk** lives quietly at the top centre (or left/right) of your Windows display as a compact notch bar. When closed, it surfaces real-time activity at a glance; hover to smoothly expand into modular workspaces, live coding-agent controls, media playback, power management, notifications, bookmarks, and a file drop shelf.

## Features

### Closed Notch (Always at a Glance)
- **Live AI Agent Pill**: Shows the active **Claude Code**, **Codex**, or **Antigravity** brand mark alongside a live spinner while working, an approval indicator (`?`) when waiting, and a green check badge on completion — keeping the closed pill clean without leaking prompt text.
- **Keep Awake & Focus Side Pill**: Displays active Keep Awake countdowns right in the bar and floats a dot-matrix Focus countdown beside the notch while sessions run or pause.
- **Volume & Brightness Pill HUD**: Briefly expands on volume or brightness changes with mute state, headphone detection, and output device status.
- **Notification Bell & Toast**: Shows an unread counter dot/badge and opens the inbox cleanly on click; supports dragging browser links directly onto the notch to save bookmarks (`Alt+B` also saves the copied URL).
- **Now Playing, Battery & Hardware Alerts**: Shows album art + equalizer pulse while music plays, charging/low-battery indicators, camera/mic privacy awareness, and device arrival banners.

### Expanded Notch Views
- **Workspace**: Dynamic 1–4 card layout with **Today's Tasks** (priorities, subtasks, daily repeat), **Focus Timer** (presets + optional ambient audio), **Notepad** (auto-saved scratchpad + one-click copy), and **Calendar & Reminders** (events, meeting links, 5-minute join alerts).
- **Week**: 7-day + Inbox Kanban task board with drag-and-drop scheduling.
- **Files**: Drag-and-drop File Shelf, recent Windows files, clipped text/links, and automatic Snipping Tool screenshot capture.
- **Bookmarks**: Two-pane bookmark manager with folders, `#tags`, instant search, transparent favicon cleanup, drag-drop saving, and global `Alt+B` quick-save.
- **Spotify / Media**: Album-artwork-tinted SMTC player with transport controls (previous, play/pause, next), seek timeline, branded source detection, and top-bar Audio HUD with output device switching.
- **Insights**: 7-day productivity summary for completed tasks and logged focus minutes.
- **Agents**: Unified monitor for **Claude Code**, **Codex**, and **Antigravity** — multi-session switcher, session history, clean prompt headers, token & line-diff counters, expandable action log, local hook replies, and `Deny / Always / Allow` permission approvals (optional via **Settings -> AI agents**).
- **Keep Awake**: Interactive duration ruler (`15m`–`12h` or `∞`), display-sleep vs app-only wake mode, Focus-linked auto-wake, 15% battery safety cutoff, and AC-only closed-lid support via [`ClipdeskAwake.exe`](native/awake/Program.cs).
- **Notifications Inbox**: Opt-in Windows notification history captured by [`ClipdeskNotifications.exe`](native/notifications/Program.cs) with app icons, unread filters, mark-read, per-app exclusions, clear-history cutoff, and preview privacy (off by default).
- **Settings**: Customize active Workspace cards, notch alignment (`Left` / `Center` / `Right`), **Default** or **Glass** live-blur style, fullscreen/browser tucking, screenshot privacy (`Hide in screenshots`), multi-monitor sync, startup, notifications, and AI agent hooks.

---

## Installation

1. Download the latest **`Clipdesk-Setup-<version>.exe`** from [**Releases**](https://github.com/neutron420/clipdesk/releases) (or build from source below).
2. Run the installer on **Windows 10 or 11** (`oneClick: false` lets you install per-user without Admin elevation, choose a custom directory, and add Desktop / Start Menu shortcuts). *(If SmartScreen prompts for an unsigned build, click **More info** -> **Run anyway**.)*
3. Leave **Run Clipdesk** checked at finish, then hover the notch bar at the top edge of your screen or open **Settings -> General -> About Clipdesk** to check/manage automatic updates.

See [`doc/ReleaseGuide.md`](doc/ReleaseGuide.md) for the complete installation, auto-update, and release publishing guide.

---

## Build from Source

Requires **Windows 10/11**, **Node.js 22+**, and the .NET Framework C# compiler (`csc.exe`, built into Windows) plus Windows SDK `Windows.winmd` when rebuilding native helpers.

```bash
git clone https://github.com/neutron420/clipdesk.git
cd clipdesk
npm install
```

### Development, Build & Tests

```bash
npm run dev          # Compile native helpers and launch Electron + Next.js with hot reload
npm run build        # Compile native helpers, Next.js static export, and Windows NSIS installer in dist/
npm run build:store  # Build Microsoft Store AppX package cleanly
npm run release      # Type-check, test, build installer + latest.yml, and verify SHA-512 artifacts
npm test             # Run main-process unit & integration tests (tests/*.test.mjs)
npm run test:agents  # Run simultaneous Codex/Claude/Antigravity & hook pipe tests
npm run test:e2e     # Run live Electron CDP UI verification across all views (tests/e2e-notch.mjs)
```

### Project Layout

```text
main/       # Electron main process, store, Keep Awake, Agents bridge/parser, Bookmarks, Notifications, IPC
native/     # C# Windows helpers (ClipdeskAgentHook, ClipdeskAwake, ClipdeskNotifications)
renderer/   # Next.js / React / Tailwind notch UI, hooks, and widgets
resources/  # App icon, license, and Microsoft Store appxmanifest.xml
scripts/    # Helper compiler scripts and agent integration test runner
tests/      # Automated unit, integration, and live Electron CDP E2E test suites
```

---

## Privacy & Permissions

Clipdesk runs locally with zero telemetry or user accounts. Optional capabilities — such as Windows notification history (off by default, with previews separately opt-in) and local coding-agent hooks (`Claude Code`, `Codex`, `Antigravity`) — stay strictly under your control. See [`PRIVACY.md`](PRIVACY.md) for full details.

---

## Support

Clipdesk is free and open source. If it earns a spot on your desktop, consider supporting development:

<p>
  <a href="https://github.com/sponsors/neutron420"><img src="https://img.shields.io/badge/Sponsor_on_GitHub-ea4aaa?style=plastic&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" /></a>
  <a href="https://www.buymeacoffee.com/RiteshSingh"><img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=plastic&logo=buymeacoffee&logoColor=000000" alt="Buy Me a Coffee" /></a>
</p>

---

<div align="center">

Built by **Ritesh Kumar Singh** ([@neutron420](https://github.com/neutron420)) · Licensed under the [MIT License](LICENSE) · App ID `com.neutron420.clipdesk`

</div>
