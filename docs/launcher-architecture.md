# ADR: The Serpent's Oath launcher (round 33)

Status: accepted, implemented in `launcher/`. Not yet live: the first signed release still has to be published (see
"Release steps").

## What the evidence showed

- **The game** is plain ES modules (`js/*.js`, `style.css`). Releases were one self-contained HTML file
  (`~/dev/build_single.py`: an esbuild IIFE bundle with the fonts inlined), wrapped in an Electron 43.7.11 shell
  (`/mnt/project-files/medusa-game/exe-build`). That shell was delivered as `SerpentsOath.zip` (Windows) and
  `SerpentsOath-Mac.zip` on the GitHub release of `serpents-oath/serpents-oath.github.io`. The newest is tag `v35`,
  which holds game round 29. From the launcher on, the release tag is the game round (`v30` for round 30). GitHub
  serves the newest published release as "latest", whatever its number. Round 35 will need another tag or the old
  `v35` removed. The Windows ZIP is a portable
  folder with no installer and no admin rights. The NSIS installer script in `exe-build/src/installer.nsi` is not
  shipped.
- **Saves** are `localStorage` of the `file://` origin in Electron's userData, `%APPDATA%\SerpentsOath` (on a Mac,
  `~/Library/Application Support/SerpentsOath`). I checked that Chromium shares `file://` localStorage across folders
  in the same userData. So a game opened from any install folder, and the launcher's own UI, see the same saves and
  language.
- **Website and news**: the official site is `https://serpents-oath.github.io` (the `gh-pages` branch).
  - Its update log is `updates.js`, a `const UPDATES = [...]` literal with he/en entries, which the site renders.
  - Its `assets/` folder has real gameplay clips (`clip-ride`, `clip-fight`, `clip-story`, `clip-inventory`, as
    `.webm` with `.jpg` posters).
- **Signing**: there is no Apple Developer ID and no Windows code-signing certificate. Official Electron macOS
  binaries carry only a linker ad-hoc signature, which an unmodified rename invalidates.
- **Hosting**: the free tier is GitHub Releases and GitHub Pages. `releases/latest/download/<name>` is a stable
  redirect to the release marked "latest".

## Decision

1. **The launcher is its own Electron app** (`launcher/app`), the same Electron 43.7.11 runtime the game already used.
   - On Windows it ships as `SerpentsOath-Setup.exe` (v31b, Roy: the site download must be an EXE that installs the
     launcher, not a ZIP), plus the portable `SerpentsOath-Launcher.zip` of the same files; on a Mac as `-Mac.zip`
     (Apple silicon) and `-Mac-Intel.zip`.
   - The setup (NSIS, `launcher/build/installer/launcher-setup.nsi`) installs only the launcher, per user and without
     admin rights, into `%LOCALAPPDATA%\Programs\The Serpent's Oath Launcher` (not the game's default folder
     `...\Programs\The Serpent's Oath`, which the launcher fills itself), with Start-menu and desktop shortcuts, an
     Apps & features entry and "Launch now". No wizard (Roy 10.11): a frameless see-through splash, the logotype with a
     gold loading bar and an English status line, then the launcher opens (the `SplashWin` NSIS plugin, prebuilt in
     `installer/plugins/amd64-unicode/`, source and `build-plugin.sh` in `installer/splash/`; silent runs show nothing).
     Running a newer setup upgrades the launcher in place. Uninstall removes the
     launcher's own files only; the game files and the saves go only if the player ticks the optional box (off by
     default).
   - The website offers only the launcher. The launcher installs the game inside its own window: you pick a folder,
     watch real progress, and the files are verified.
   - The launcher window keeps one shape, 16:9 since launcher 1.8.0 (Roy 09.12, "wider rather than squarish"; 3:2
     from 1.6.2 to 1.7.9): `lib/winshape.js` gives the first size (about a quarter of the work area), the smallest
     size (1209x680, the smallest at which every screen fits, `test/minsize.test.mjs`), the live resize ratio, its own
     "maximize" (the largest 16:9 in the work area) and restore, and puts a snapped size back to 16:9.
2. **The game content is split into four separately addressable files**, built by
   `launcher/build/build-content.mjs`:
   - `index.html`, a tiny page shell;
   - `game.js`, the bundled code (changes most rounds);
   - `style.css`;
   - `fonts.css`, the fonts inlined, because Chromium refuses `@font-face` files over `file://` (rarely changes).

   Each file is uploaded to the release gzipped, as `content-<path>.gz`. The launcher opens the installed
   `game/index.html` in a game window. That window gets the same display API (`window.soShell`) the old shell gave it,
   so F11, Alt+Enter and saved fullscreen work as before.
3. **Updates use a manifest**, `game-manifest.json`, published on the release.
   - Per file it lists size, SHA-256, gzip size, gzip SHA-256 and URL.
   - It also carries a monotonic `serial`, the game round/version/tag, the platforms, and the launcher's
     `latest`/`minimum` version.
   - The detached **Ed25519** signature is `game-manifest.json.sig`, made with `node:crypto`. The public key is built
     into the launcher (`trust.json`).
   - The launcher refuses:
     - unsigned or tampered manifests, and older serials (no downgrade);
     - wrong product, channel or platform, and unknown schemas;
     - unsafe paths (`..`, absolute, drive letters, backslashes, reserved names, links);
     - URLs outside the GitHub/site allowlist.
4. **Changed files are detected by SHA-256 against the manifest.**
   - Only files whose hash differs (or that are missing) are downloaded.
   - Downloads resume with HTTP Range, and each one is checked twice: the gzip bytes, then the unpacked bytes.
   - Downloaded files are staged in `.so-staging`, keyed by content.
   - Applying an update is journalled (`.so-journal.json`): old files move to `.so-backup`, new files move in,
     everything is re-verified, then the marker is written and the backup deleted.
   - A crash at any point rolls back, or finishes the commit on the next start.
   - The update is applied only while the game window is closed. If the game is running, it downloads and then waits.
   - An update starts only when the player presses UPDATE, or by itself if they ticked "Update automatically"
     (off by default; launcher 1.2.0). Before 1.2.0 every newer release was downloaded as soon as the launcher opened.
5. **The launcher updates itself in place (launcher 1.4.0+).** The manifest's `launcher.latest` and `launcher.minimum`
   drive a banner. `release.mjs finalize` also writes `launcher.assets`: the launcher packages found in the release
   folder (`SerpentsOath-Setup.exe`, `SerpentsOath-Launcher.zip`, `SerpentsOath-Launcher-Mac.zip`,
   `SerpentsOath-Launcher-Mac-Intel.zip`), per platform and kind, each with its size, SHA-256 and URL inside this release,
   all covered by the manifest signature. Older launchers read only `latest`/`minimum` and ignore the block.
   - **One update flow (Roy 07.11, `lib/updateflow.js`).** Nothing asks the player to update the launcher. Every job
     the launcher runs (DOWNLOAD / UPDATE / REPAIR / Repair HERCULES, or "Update automatically") is one run behind one
     progress line: the game's files, then HERCULES Anti-Cheat (installed, verified, and its runtime checked, which the
     old "installation complete" notice asked the player to do by hand; the notice now appears only when that check
     FAILS, and the gate stays shut), then, when the release's signed launcher block names a newer launcher this one
     can become here, the launcher itself: downloaded and verified, the job waits for an open game window to close,
     hands over and shows "Restarting to finish the update…"; the launcher quits and the new one comes up. A release
     with nothing new for the game but a newer launcher shows UPDATE for the launcher alone ("Launcher x is ready"),
     and so does a launcher below `launcher.minimum` (the launcher alone, from the signed block that came with the
     refusal; the installed game stays playable meanwhile through "Play version N"). The banner only informs ("the
     update brings launcher x; the launcher restarts by itself"); its one remaining button is the website's download
     where the launcher cannot update itself, and "Try again" after a failed launcher step. A self-update that did not
     take at the last start is never retried by itself.
   - `lib/selfupdate.js` picks the package for this platform and this kind of installation, downloads it into
     `userData/launcher/update/` with the launcher's normal progress line (resumable, cancellable), checks size + SHA-256
     against the signed manifest, gets it ready, hands over to something that outlives the launcher, and quits:
     - **Windows, installed by the setup** (`Uninstall.exe` next to the exe): the new setup runs silently,
       `/S /RELAUNCH /D=<the running launcher's folder>`. It waits up to 2 minutes for the launcher's exe to be free,
       upgrades in place, refreshes only the shortcuts the player still has, and starts the new launcher. Still
       per-user (`RequestExecutionLevel user`, HKCU), so no UAC prompt. The download has no Mark-of-the-Web, so no
       SmartScreen prompt either.
     - **Windows, portable** (the unpacked ZIP): the ZIP is unpacked (`lib/unzip.js`: names, sizes and CRC-32 checked)
       into `.so-update-new` inside the launcher folder. A PowerShell script then waits for the exit, moves each
       top-level item of the new launcher in (the old one into `.so-update-old` first), restores everything if any
       move fails, starts the launcher, and cleans up. Files the player put in that folder stay. If the game is
       installed inside the launcher folder the update refuses and offers the website.
     - **macOS**: the Mac ZIP for this CPU is unpacked with `ditto` next to the `.app`, and a `sh` script swaps the
       bundle after the exit (with rollback), clears `com.apple.quarantine`, and `open`s it. Run from the DMG,
       `/Volumes` or App Translocation, or from a folder the player cannot write to: the website download instead.
   - Any failure leaves the old launcher as it was. The banner shows why, offers "Try again" where that can help, and
     always the website's download. The next start reads the record written before the hand-over: "The launcher was
     updated to x", or "the last update did not finish" if the version did not change.
   - If `minimum` is above the running launcher, the new game is not installed, the installed version stays playable,
     and the banner is marked as required. UPDATE (or "Update automatically") runs the launcher's update from the signed
     launcher block that comes with the refusal; after the restart the new launcher updates the game.
   - Launchers 1.3.0 and older do not have this code. Their players get the new launcher from the website once; from
     1.4.0 on it updates itself.
6. **Install detection**: a marker file, `.serpents-oath-install.json`, in the install root, plus the location saved in
   userData (`launcher/state.json`).
   - The launcher adopts a folder only if it holds the marker. It never claims an arbitrary folder.
   - "I already have it installed" lets the player point at a moved install.
   - The old portable ZIP needs no migration: saves already live in the shared userData.
7. **Publishing goes through a workflow on the site repository.** In `.github/workflows/publish-game-release.yml`,
   Roy uploads files to a DRAFT release and runs "Publish game release". The workflow:
   - checks that the launcher ZIPs trust the secret's key;
   - recomputes the manifest from the uploaded files, signs it with the `GAME_MANIFEST_SIGNING_KEY` secret and uploads
     it;
   - publishes the release as latest;
   - downloads everything again from the public URLs and verifies it, setting the release back to draft if anything
     fails.

   `launcher/tools/release.mjs` is the single tool for pack, sign and verify. The site repo keeps an identical copy;
   a test checks that the two match when `SITE_REPO` is set.

## Alternatives considered

- **electron-updater / Squirrel (Electron autoUpdater)** for the launcher.
  - On Windows it needs an installer-based package (NSIS or Squirrel), not a portable ZIP.
  - On macOS it needs a Developer ID-signed app; Squirrel.Mac validates the code signature.
  - There is no signing identity (the v31b NSIS setup is unsigned and not a Squirrel/electron-updater package). So the
    launcher updates itself with its own small updater (point 5): the package is trusted through the signed release
    manifest's SHA-256, not a code signature. If a signing identity is obtained later, electron-updater is an option.
- **Keep shipping the whole game as one HTML/ZIP and have the launcher swap it.** Simpler, but every update would be the
  full package (4.8 MB of game plus the whole Electron runtime). Splitting the content costs nothing at runtime and
  makes updates file-level.
- **Finer granularity: per module, per asset.** The game imports about 93 ES modules. Shipping them unbundled over
  `file://` needs module loading that Chromium blocks from `file://`, or a custom protocol and a rewrite of the
  loading. Four files is the honest granularity today. In practice `game.js` changes every round, so an update
  is about 1.5 MB gzip instead of the whole game.
- **Binary deltas (bsdiff, zstd patch).** Smaller downloads, but more moving parts and more failure modes for a free
  hobby release. Gzip of whole files is enough at this size.
- **Signing with the GitHub token or relying on HTTPS alone.** HTTPS protects the transport, not a compromised
  release. A detached Ed25519 signature, whose private key exists only as an Actions secret, means a tampered asset
  or manifest is refused.

## Risks and limitations

- **Unsigned binaries.**
  - Windows SmartScreen may warn on first run ("More info > Run anyway").
  - macOS is ad-hoc signed and not notarized. The first open needs System Settings > Privacy & Security > Open
    Anyway. The README in each ZIP says so in English and Hebrew.
- **Key handling (decided with Roy, round 33).** The release key was generated in this project with Roy's explicit
  approval and is stored in the owner's private project storage, `/mnt/project-files/.keys/serpents-oath/private.pem`
  (never in a repository, the release folder or a log). `make-release.sh` signs the manifest locally with it, so a
  release needs no GitHub secret or workflow run: Roy attaches the folder's files to the release and publishes it.
  - Trade-off: anyone with access to that private project could sign a release; an Actions secret would confine the
    key to GitHub. Moving later: paste the same `private.pem` into the site repo's secret `GAME_MANIFEST_SIGNING_KEY`,
    put the `release-workflow` branch on `main`, and build with `SIGN_KEY=/nonexistent` so the workflow signs.
  - If the key leaks, anyone who can upload to the release can ship a manifest the launcher accepts. If it is lost,
    the next launchers need a new key, and players must download the new launcher once (the `launcher.minimum`
    banner handles the message). Keep an offline copy.
  - The project mount ignores `chmod`, so the file is not mode 600 there; access is the project's own access.
- **GitHub availability.** If GitHub is unreachable, the launcher says so, keeps the installed version playable, and
  shows the cached news.
- **Not run on real Windows or macOS here.**
  - The updater, the UI and the game launch were tested end-to-end on Linux, with the real Electron binary and a mock
    GitHub server.
  - The Windows and Mac packages are built and their contents checked, but not run on those operating systems.
- **Linux** has no launcher package. Linux is only the development and test platform.

## HERCULES Anti-Cheat (round 34)

Every release carries the HERCULES package as `game/hercules/`, from the repo's `hercules/` folder. The full design is
in `hercules/README.md`. Its parts in the launcher:

- **The install.** The game's files come first, then HERCULES as its own phase with real progress. The installer keeps
  the signed release manifest as `<install>/.so-release.json`.
- **The completion notice.** It is mandatory after an install.
- **One launch gate for CAMPAIGN and ONLINE.** `lib/launch.js` and `herculesGate` in `main.js` run the checks:
  - the game files hashed again
  - HERCULES intact and compatible
  - the runtime initialised
  - for ONLINE, the server told through `hercules_attest`
- **The splash.** 5 s, logo only (`lib/splash.js`). Since 31.10 at 70% of its first size (about 29% of the screen's
  shorter fit, at most 537x358), still 3:2 and centred.
- **The handshake.** The game confirms a one-time token (`game-preload.js` `soShell.hercules` / `herculesReady`).
- **Hardening.** The shipped launchers are hardened by `build/harden.mjs`:
  - The app is packed as `resources/app.asar` with per-file SHA-256. Its header hash is embedded in the exe (Windows)
    or `Info.plist` (macOS).
  - Fuses: RunAsNode, NODE_OPTIONS and `--inspect` off; OnlyLoadAppFromAsar and asar integrity on.
  - `resources/app/` keeps only a copy of `trust.json`, for `release.mjs launcher-key`. The build checks that the copy
    matches the one inside the asar.
  - These builds were checked on Linux (the same fuses and asar loading), not on Windows or macOS.
- **Developer tools.** The game window's developer tools exist only in a development run.

## Sticky Keys and the other accessibility hotkeys (Windows, 31.10)

Shift is sprint. On Windows, five Shift presses open the "Turn on Sticky Keys?" prompt over the game (holding
Right-Shift 8 s does the same for Filter Keys; Num Lock 5 s for Toggle Keys). `lib/stickykeys.js` turns those
**hotkeys** off while the game window is open:

- **Only the hotkeys.** `SKF/FKF/TKF_HOTKEYACTIVE` and `_CONFIRMHOTKEY` are cleared in the `STICKYKEYS`,
  `FILTERKEYS` and `TOGGLEKEYS` flags. A feature that is switched **on** (the player uses it) is left exactly as it is.
- **Never persisted.** `SystemParametersInfoW(SPI_SET..., fWinIni = 0)`: nothing is written to the registry or the
  Settings app, and the change cannot outlive the Windows session.
- **Put back exactly.** The original flags return when the game window closes, and synchronously when the launcher
  quits (`will-quit`, process `exit`). They are kept in `state.json` (`accessKeys`: original and applied flags per
  feature), so a launcher that was killed or crashed puts them back at its next start. A restore writes only if the
  flags are still exactly what the launcher applied; if the player (or a Windows restart) changed them meanwhile,
  their value wins.
- **No native module.** One hidden `powershell.exe` (from `%SystemRoot%\System32`, `-NoProfile -NonInteractive
  -WindowStyle Hidden -EncodedCommand`) with a small `Add-Type` P/Invoke. If PowerShell is missing, blocked by
  policy or in Constrained Language mode, it fails silently: logged with `--verbose`, the game unaffected.
- **macOS and Linux:** nothing to do. The browser game cannot change system settings; it uses Shift only as a held
  key (sprint) and never relies on repeated Shift presses.
- Tests: `launcher/test/stickykeys.test.mjs` (the flag rule, the generated command and script, the life cycle
  against a fake Windows). **Not run on real Windows here.**

## Release steps (summary; the full beginner steps are in the round report)

1. Done once (round 33): the key pair exists; `launcher/keys/release-public.pem` is committed and the private key is
   in the owner's project storage.
2. Each release: `launcher/build/make-release.sh OUT` (the tag is `v<round>`, e.g. `v30`). It writes
   `OUT/release-v30/` with `SerpentsOath-Setup.exe`, the launcher ZIPs, `content-*.gz`, and `game-manifest.json` + `.sig`, signed and verified.
3. GitHub > Releases > Draft a new release > tag `v30` > attach every file in that folder > keep "Set as the latest
   release" > Publish.
4. Optional check: `node launcher/tools/release.mjs verify-remote --tag v30 --pub launcher/keys/release-public.pem
   --url https://github.com/serpents-oath/serpents-oath.github.io/releases/latest/download/game-manifest.json`.

## Players

- **First time**: website > download `SerpentsOath-Setup.exe` > it installs only the launcher > open it > the main
  button reads **DOWNLOAD** > press it > choose a folder (or keep the default) > progress in the launcher > CAMPAIGN.
  Nothing is downloaded before DOWNLOAD is pressed (launcher 1.2.0, Roy 28.10).
- **Afterwards**: the launcher checks on start. When a newer release is out, the main button reads **UPDATE** (the
  status line also offers "Play version N" to play the installed one); pressing it downloads only the changed files,
  verifies and applies them, then shows CAMPAIGN. Up to date: CAMPAIGN (and ONLINE as before). The footer box
  "Update automatically" (off by default, kept in `launcher/state.json` as `autoUpdate`) makes updates start on their
  own, as launchers before 1.2.0 always did. Saves are never touched; they live in userData, outside the install folder.
