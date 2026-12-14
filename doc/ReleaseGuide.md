# Clipdesk Installation, Packaging & Release Guide

## 1. Installing Clipdesk on Windows 10 / 11

1. Download **`Clipdesk-Setup-<version>.exe`** from [GitHub Releases](https://github.com/neutron420/clipdesk/releases).
2. Double-click the installer (`oneClick: false` lets you pick **Current user** without Admin elevation or **Anyone using this computer** plus a custom install path).
3. Review the license terms, choose **Desktop** / **Start Menu** shortcuts, and leave **Run Clipdesk** checked on finish.
4. *(Unsigned beta SmartScreen note: click **More info -> Run anyway** if Windows Defender SmartScreen prompts on a freshly published build.)*

## 2. How Automatic Updates Work

- Clipdesk checks **`https://github.com/neutron420/clipdesk/releases`** (`latest.yml`) automatically ~45 seconds after startup and every 6 hours (can be toggled under **Settings -> General -> Automatic updates**).
- When a newer semantic version is found:
  1. An **Update Available** notification card appears in the notch with the new version number and **"What's new"** summary.
  2. Click **Update Now** to download with live progress (`MB` / `%`), **View Release Notes** to inspect the full GitHub release page, or **Later** to snooze notifications for that version until you check manually.
  3. Once verified (`electron-updater` SHA-512 blockmap verification), click **Restart to Update** (or quit normally — downloaded updates also finish cleanly on exit).
  4. On first launch after updating, Clipdesk confirms **Update successful**.

### User Data Safety Across Updates
All user data lives in `%AppData%\clipdesk\` (outside `%LocalAppData%\Programs\Clipdesk`), with explicit `schemaVersion` migrations in `main/store.ts` and `deleteAppDataOnUninstall: false` in `electron-builder.yml`:
- `clipdesk-store.json` (tasks, bookmarks, notes, reminders, clips, focus logs, settings, shelf/pinned paths)
- `notifications-history.json` & `notification-icons.json`

## 3. Publishing Future Releases

1. Bump the single authoritative version in `package.json` (`patch`, `minor`, `major`, or explicit semver) and commit:
   ```bash
   # Build and verify local EXE + latest.yml + SHA-512 without uploading:
   npm run release -- --bump 1.1.0
   ```
2. Check generated artifacts in `dist/`:
   - `dist/Clipdesk-Setup-1.1.0.exe`
   - `dist/Clipdesk-Setup-1.1.0.exe.blockmap`
   - `dist/latest.yml`
3. Test the new installer locally (including installing over an older version to verify settings/tasks/bookmarks/notes carry over).
4. Commit the version bump, tag the release **without** a `v` prefix (matching `vPrefixedTagName: false` in `electron-builder.yml`):
   ```bash
   git add package.json
   git commit -m "chore: release 1.1.0"
   git tag 1.1.0
   git push origin main --tags
   ```
5. Upload the release artifacts (`GH_TOKEN` requires `repo` scope):
   ```powershell
   $env:GH_TOKEN="ghp_your_token_here"
   npm run release -- --publish
   ```
   *(Or draft a GitHub Release tagged `1.1.0`, add your release notes, and upload the 3 files from `dist/`: `.exe`, `.exe.blockmap`, and `latest.yml`.)*
