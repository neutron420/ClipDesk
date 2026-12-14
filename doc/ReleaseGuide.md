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
   # Build and verify local NSIS .exe + latest.yml + SHA-512 without uploading:
   npm run release -- --bump 1.1.0

   # Or build BOTH the NSIS .exe installer AND Microsoft Store .appx together:
   npm run release -- --bump 1.1.0 --store
   ```
2. Check generated artifacts in `dist/`:
   - `dist/Clipdesk-Setup-1.1.0.exe`
   - `dist/Clipdesk-Setup-1.1.0.exe.blockmap`
   - `dist/latest.yml`
   - `dist/Clipdesk-Store-1.1.0.appx` *(when built with `--store` or `npm run release:store`)*
3. Test the new installer locally (including installing over an older version to verify settings/tasks/bookmarks/notes carry over).
4. Commit the version bump, tag the release **without** a `v` prefix (matching `vPrefixedTagName: false` in `electron-builder.yml`):
   ```bash
   git add package.json
   git commit -m "chore: release 1.1.0"
   git tag 1.1.0
   git push origin main --tags
   ```
5. Pushing a semver tag (`1.1.0`) triggers [`.github/workflows/release.yml`](../.github/workflows/release.yml) automatically to run tests, build `.exe` + `.appx` + `latest.yml`, and publish the GitHub Release (or run manually via **GitHub → Actions → workflow_dispatch**).
   - For local upload without Actions (`GH_TOKEN` requires `repo` scope):
     ```powershell
     $env:GH_TOKEN="ghp_your_token_here"
     npm run release -- --publish
     ```

## 4. Eliminating Windows "Unknown publisher" / SmartScreen Warnings

1. **Microsoft Store (`.appx`) — Zero Cert Needed:**
   - Upload `dist/Clipdesk-Store-<version>.appx` to **Microsoft Partner Center**. Microsoft automatically signs your Store package with a trusted certificate (and grants `userNotificationListener` package identity).
   - Before submitting to Partner Center, update `appx.identityName` and `appx.publisher` in `electron-builder.yml` to match the exact **Package/Identity/Name** and **CN=** Publisher ID shown in your Partner Center app identity page.
2. **Direct `.exe` Downloads (GitHub Releases):**
   - For free Open Source signing, apply for **SignPath Foundation**, or for commercial signing use **Azure Trusted Signing** or an OV/EV Code Signing Certificate (`.pfx`).
   - Add two repository secrets in GitHub (**Settings → Secrets and variables → Actions**):
     - `WINDOWS_CSC_LINK` (base64-encoded `.pfx` file)
     - `WINDOWS_CSC_KEY_PASSWORD` (`.pfx` password)
   - [`.github/workflows/release.yml`](../.github/workflows/release.yml) and `electron-builder.yml` (`signExts`, SHA-256 + RFC 3161 timestamping) automatically sign `Clipdesk.exe`, the three `native/*.exe` helpers, uninstaller, and setup installer when those secrets are present.
