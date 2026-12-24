# Microsoft Store package (MSIX)

Timewizer is listed on the Microsoft Store under the publisher **QuietByteHQ** (Store ID 9N37STP84JLT).
Tauri has no MSIX target, so the Store package wraps the same `Timewizer.exe` that the MSI and NSIS
installers contain.

## How it is built

- `packaging/msix/AppxManifest.template.xml`: the package manifest. Identity from Partner Center:
  `QuietByteHQ.Timewizer`, publisher `CN=68A22DCF-856A-47F9-BCC7-AE6402326712`, display name
  `QuietByteHQ`. Do not change these.
- `packaging/msix/build-msix.ps1`: on Windows, after `npm run release`, it copies the exe into a
  package folder, fills in the version, draws the tile images from `src-tauri/icons/icon.png`,
  builds `resources.pri` with `makepri` and packs `Timewizer_<version>_x64.msix` with `makeappx`.
- CI: the `windows` job in `.github/workflows/release.yml` runs the script after the normal Windows
  build and uploads the package as the artifact **store-msix-timewizer**. It runs for manual runs
  (Actions > Release > Run workflow) and for tags. It is never attached to a GitHub release.

**Why a script with makeappx** (and not a Visual Studio packaging project or the MSIX Packaging Tool):
it reuses the exe the existing build already makes, needs no Visual Studio solution or interactive
tool, runs on GitHub's `windows-latest` runner with the SDK that is already installed, and leaves the
MSI, NSIS and Linux builds untouched.

## Version

The package version is the app version plus `.0` (0.2.2 -> 0.2.2.0), as the Store requires. The
version shown in the app does not change.

## Capabilities

Only `runFullTrust` (a normal desktop app). No network capability: Timewizer makes no network calls.

## Images

From `icon.png`, at scale 100 and 200: StoreLogo (50x50), Square44x44Logo (plus target sizes 16, 24,
32, 48, 256, plated and unplated), Square71x71Logo, Square150x150Logo, Square310x310Logo and
Wide310x150Logo. Transparent background, logo centred.

## Where data goes in the Store version

- Timewizer's own settings (`app_config_dir`, normally `%APPDATA%\io.github.quietbytehq.timewizer`) and
  the WebView2 data folder are redirected by Windows into the package's private folder
  (`%LOCALAPPDATA%\Packages\QuietByteHQ.Timewizer_...\LocalCache`). They work normally but are
  **deleted when the app is uninstalled**.
- School files (.twz), PDF/Excel/CSV exports and backups go wherever the user chooses in the save/open
  dialogs (Documents, a USB stick, a network share). A full-trust MSIX app reads and writes those
  locations normally; they are not redirected and survive uninstalling. Users should keep their school
  files and backups there, as the user guide already says.
- Nothing in the app writes next to the exe (the install folder under `WindowsApps` is read-only).
- The CSV import samples in `samples/` are not part of any installer; they are on GitHub.

## Updates

There is no update check in Timewizer (no updater plugin, no network calls), so nothing needs to be
switched off for the Store version. The Store updates the app.

## WebView2

The NSIS installer can download WebView2 if it is missing; an MSIX cannot. Windows 11 and Windows 10
21H2 or newer include WebView2, so this matters only on old, unpatched Windows 10. Mention
"Requires Microsoft Edge WebView2 (included in Windows 11 and up-to-date Windows 10)" in the Store
listing if certification asks.

## Testing on a Windows PC (before submitting)

1. Download the **store-msix-timewizer** artifact from the Actions run.
2. In an elevated PowerShell, run `packaging/msix/test-sideload.ps1 -Msix <path to .msix>`. It signs a
   copy with a temporary test certificate that has the same publisher name and installs it.
3. Test checklist:
   - Timewizer starts from the Start menu; the tile and taskbar icons look right.
   - Double-clicking a `.twz` file in Explorer opens it in Timewizer.
   - Import the sample CSVs from `samples/`, build a timetable, save it as a `.twz` in Documents.
   - Export a PDF, an Excel file and a CSV; open each one.
   - Back up to a folder, then restore it.
   - Close and reopen: settings are kept.
4. Remove the test install and certificate (the script prints the commands).

Do not upload the test-signed copy to the Store: upload the unsigned `.msix` from the artifact.
