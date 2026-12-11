<div align="center">

<img src="resources/icon.png" alt="Clipdesk Logo" width="128" />

# Clipdesk

**Dynamic Island & MacBook Notch, Reimagined for Windows**

Turn the top edge of your Windows 10/11 screen into an always-ready productivity hub — with live AI agent activity, notification history, synced music & lyrics, volume/brightness HUD, focus timer, and drag-and-drop file shelf.

<p>
  <img src="https://img.shields.io/badge/Electron-47848F?style=flat&logo=electron&logoColor=white" alt="Electron" />
  <img src="https://img.shields.io/badge/Next.js-000000?style=flat&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/C%23_%2F_WinRT-512BD4?style=flat&logo=dotnet&logoColor=white" alt="C# / WinRT" />
  <img src="https://img.shields.io/badge/Windows_10_%2F_11-0078D6?style=flat&logo=windows&logoColor=white" alt="Windows 10 / 11" />
  <img src="https://img.shields.io/badge/MIT_License-C026D3?style=flat" alt="MIT License" />
</p>

<p>
  <a href="https://github.com/sponsors/neutron420">
    <img src="https://img.shields.io/badge/Sponsor-GitHub_Sponsors-ea4aaa?style=flat&logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" />
  </a>
  &nbsp;
  <a href="https://buymeacoffee.com/neutron420">
    <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-Support-FFDD00?style=flat&logo=buymeacoffee&logoColor=000000" alt="Buy Me a Coffee" />
  </a>
</p>

</div>

---

## Overview

**Clipdesk** lives quietly at the top centre of your display as a slim pill bar. When closed, it surfaces live status at a glance; hover to smoothly expand into full widgets, music with live synced lyrics, a notification inbox, a focus desk, and a persistent drag-and-drop shelf.

## Features

### Closed Notch (Always at a Glance)
- **Live AI Agent Activity**: Displays an animated multicolor WebGL **FluidOrb** while **Claude Code**, **Codex**, or **Antigravity** is thinking, followed by an Apple-green checkmark badge when completed.
- **Notification Bell & App Icons**: Shows a compact bell with an unread badge and the latest app logo when alerts arrive.
- **Volume & Brightness Pill HUD**: Expands smoothly during volume or brightness changes with mute state and headphone detection.
- **Battery & Privacy Indicators**: Dynamic battery pill (charging/low warnings), mic/camera usage dots, and temporary air-drop-style device connection alerts.
- **Now Playing, Clock & Status**: Album art + animated pulse bars, active focus countdown ring, 12-hour clock, AI usage rings, or today's ScreenWise total.

### Expanded Notch Views
- **Home (Glance)**: Modular cards for your interactive companion, now playing mini-player, upcoming tasks, AI quota rings (Claude / Codex), calendar, and CPU/GPU/memory dials.
- **Spotify & Media**: Dual-pane player with album art, transport controls, live volume & audio output device switcher, and smooth scrolling time-synced lyrics.
- **Notifications Inbox (Beta)**: Powered by a native C# WinRT `UserNotificationListener` helper with real app logos, unread tracking, mark-all-read, per-app exclusions, and optional preview privacy controls.
- **Widgets & Quick Apps**: Customizable desktop widgets plus a fast launcher for Windows' most-used apps or your pinned favorites.
- **Focus Desk & Tasks**: Pomodoro-style focus timer with reminders and a synced task checklist.
- **File Shelf & Screenshot Catcher**: Drag any file onto the notch to park it for quick drag-out access, or capture newly saved Snipping Tool screenshots right from the notch.
- **Appearance & Multi-Monitor**: Switch between matte **Default** and live-blurred **Glass** styles, choose Left / Center / Right notch placement, customize UI scale, and sync state across displays.

---

## Installation

1. Download the latest `Clipdesk Setup.exe` from [**Releases**](https://github.com/neutron420/clipdesk/releases).
2. Run the installer on **Windows 10 or 11**. *(If SmartScreen prompts for an unsigned beta build, click **More info** -> **Run anyway**.)*
3. Hover the bar at the top centre of your screen to expand Clipdesk, or open **Settings** from the dock.

---

## Build from Source

Requires **Windows 10/11**, **Node.js 20+**, and the .NET Framework C# compiler (`csc.exe`, built into Windows).

```bash
git clone https://github.com/neutron420/clipdesk.git
cd clipdesk
npm install
```

### Development & Production Scripts

```bash
npm run dev       # Build native helper, launch Electron + Next.js with hot reload
npm run build     # Build native helper, Next.js static export, and Windows installers in dist/
```

For architectural and Windows API internals, see [`doc/HowItWorks.md`](doc/HowItWorks.md) and [`doc/clipdesk.md`](doc/clipdesk.md).

---

## Privacy & Permissions

Clipdesk runs locally with zero telemetry or user accounts. Optional features such as Windows notification history (off by default, with message previews separately opt-in), local coding-agent state detection, AI quota checks, and `lrclib.net` lyrics lookup are documented in [`PRIVACY.md`](PRIVACY.md).

---

## Support

Clipdesk is free and open source. If it earns a spot on your desktop, consider supporting development:

<p>
  <a href="https://github.com/sponsors/neutron420">
    <img src="https://img.shields.io/badge/Sponsor_on_GitHub-%E2%9D%A4-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="GitHub Sponsors" />
  </a>
  &nbsp;
  <a href="https://buymeacoffee.com/neutron420">
    <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=000000" alt="Buy Me a Coffee" />
  </a>
</p>

<p align="center">
  <iframe src="https://github.com/sponsors/neutron420/button" title="Sponsor neutron420" height="32" width="114" style="border: 0; border-radius: 6px;"></iframe>
</p>

<p align="center">
  <iframe src="https://github.com/sponsors/neutron420/card" title="Sponsor neutron420" height="225" width="600" style="border: 0;"></iframe>
</p>

---

<div align="center">

Built by **Ritesh Kumar Singh** ([@neutron420](https://github.com/neutron420)) · Licensed under the [MIT License](LICENSE) · App ID `com.neutron420.clipdesk`

</div>
