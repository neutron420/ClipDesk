# Contributing to Clipdesk

Thank you for checking out **Clipdesk**! Contributions — bug fixes, UI refinements, native Windows integrations, and new notch capabilities — are very welcome.

Whether you want to tackle an open feature from [**GitHub Issues**](https://github.com/neutron420/ClipDesk/issues) (such as **Drop Notch** mobile-to-laptop transfer or **Laptop System Capabilities**) or polish existing views, this guide gets you started fast.

---

## Development Setup

### Prerequisites
- **Windows 10 or 11** (`x64`)
- **Node.js 22+** and `npm`
- **.NET Framework 4 C# Compiler (`csc.exe`)** (built into Windows under `C:\Windows\Microsoft.NET\Framework64\v4.0.30319`)
- **Windows 10 SDK (`Windows.winmd`)** when rebuilding the native WinRT notification listener (`ClipdeskNotifications.exe`)

### Run Locally
```bash
git clone https://github.com/neutron420/ClipDesk.git
cd ClipDesk
npm install
npm run dev
```

`npm run dev` compiles the native Windows helpers (`native/`), starts Next.js for the renderer, and launches Electron with hot reload.

---

## Architecture Overview

```text
main/       # Electron main process, persistent store, Keep Awake, Agents bridge/CLI sync, Bookmarks, Notifications, IPC
native/     # C# Windows helpers (ClipdeskAgentHook, ClipdeskCli, ClipdeskAwake, ClipdeskNotifications)
renderer/   # Next.js / React / Tailwind notch UI, hooks, and modular view components
resources/  # App icons, license, and Microsoft Store packaging manifest
docs/       # Documentation assets and showcase media
landing/    # Next.js product website and changelog
scripts/    # Native helper compiler, agent integration tests, and release automation
tests/      # Automated unit, integration, and live Electron CDP E2E tests
```

---

## UI & Product Guidelines

When designing or modifying notch components, please follow these rules so Clipdesk stays cohesive and native to Windows:

1. **Keep the closed notch quiet:** Show glanceable state only (active timer, agent pill/spinner, media pulse, unread count) without leaking noisy text.
2. **Fit inside the Dynamic Island footprint:** Expanded panels should feel fast, balanced, and readable without sprawling multi-window dashboards or bloated cards.
3. **Avoid generic SaaS clutter:** Skip heavy drop shadows, neon gradients, and unmotivated borders. Match Clipdesk's calm obsidian notch shell (`Default` & `Glass` styles), crisp tabular typography, and tactile pill controls.
4. **Stay privacy-first & local-only:** Never add analytics, telemetry, external cloud relays, or mandatory sign-in. Permissions (such as notification history or AI agent hooks) must remain explicit opt-in toggles.
5. **Respect Windows ergonomics:** Test left/center/right alignment, multi-monitor switching, `Hide in fullscreen`, `Hide in screenshots`, and `prefers-reduced-motion`.

---

## Submitting a Pull Request

1. Fork the repository and create a descriptive branch from `main` (e.g. `feat/drop-notch` or `fix/system-caps`).
2. Keep changes focused and well-tested.
3. Run the verification checks before opening your PR:

```bash
npx tsc --noEmit
npx tsc -p renderer/tsconfig.json --noEmit
npm test
npm run test:agents
```

4. Include a brief description of the change, before/after screenshots (or a short clip) for UI updates, and link any related GitHub Issue (`Closes #...`).

---

## Looking for Something to Build?

Check the [**Issues**](https://github.com/neutron420/ClipDesk/issues) tab for open `enhancement` and `help wanted` proposals — especially **Drop Notch (Phone <-> Laptop file transfer)** and **Laptop System Capabilities in the Notch**.
