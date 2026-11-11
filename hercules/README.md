# HERCULES Anti-Cheat

The protection layer for The Serpent's Oath. It covers the install, the launch and the first seconds in the game. The
brief is `/mnt/project-files/serpents-oath/hercules/HERCULES_ANTICHEAT_LAUNCH_FLOW.md`.

The server stays the authority. Its checks are in `server/supabase/migrations/*anticheat*.sql`. HERCULES does not
replace them and never bans anyone. It makes sure three things are true:

- The game is started only through a verified path.
- The files the player runs are the files that were released.
- The player can see that the game is protected.

HERCULES has no kernel driver, no native module and no fake progress. EAC was assessed and rejected: there is no SDK.

## The package (this folder)

| File | What it is |
| --- | --- |
| `hercules.json` | The package description: product, format, `version`, runtime `protocol`, `requires` (`gameRound`, `launcher`) and every shipped file with its size and SHA-256. |
| `hercules-runtime.js` | The runtime that runs in the game page, as `window.HERCULES`. |
| `hercules-signatures.json` | The third-party program list the launcher checks before and during ONLINE (`launcher/app/lib/scan.js`): ids, names, levels (`block` / `warn`), name / title / version-info / DLL / driver / hash patterns, the everyday programs whose titles are never matched, and the policy (interval, grace). Signed like every other file, so it cannot be edited on disk. Changing it is a new HERCULES version. |
| `hercules-badge.png`, `hercules-badge-2x.png` | The in-game logo (96x64, 192x128 renditions; drawn at 67x45 since 31.10, 70% of its first size). |
| `brand/hercules-logo-source.png` | The source artwork (1536x1024, alpha). It is not shipped. |
| `tools/renditions.py` | Makes the badge renditions and the launcher's copies (`launcher/app/ui/assets/hercules/`). It uses premultiplied downscaling, so the edges stay clean. |
| `tools/package.mjs` | Rewrites `hercules.json`'s file list. `--check` verifies it, and the release build runs `--check`. |

`launcher/build/build-content.mjs` ships the package as `game/hercules/` in every release. It also adds the
runtime's `<script>` to the game's `index.html`. The release's Ed25519-signed `game-manifest.json` lists every file.

### Releasing a new HERCULES version

1. Change the runtime and bump `HERCULES_RUNTIME_VERSION` in `hercules-runtime.js`.
2. Set the same version in `hercules.json`.
3. Run `node hercules/tools/package.mjs`.
4. Build the release as usual.
5. To require the new version for online play, set `min_version` in `private.online_config` `'hercules'`. This needs
   no code change.

## The chain of trust (desktop)

1. **The launcher's trust key.** `trust.json` is inside the launcher's `app.asar`. The asar's hash is embedded in the
   exe (Windows) or in `Info.plist` (macOS), and Electron checks it at start.
2. **The release manifest.** The launcher keeps the signed release manifest it installed from
   (`<install>/.so-release.json` + `.sig`). It re-checks the signature offline before every launch.
3. **The files.** Every `game/hercules/*` file is checked against that manifest's SHA-256.
4. **The package list.** `hercules.json`'s own list must say exactly what the signed manifest says.
5. **Compatibility.** The runtime protocol must match. The launcher must be at least `requires.launcher`. The game must
   be at least `requires.gameRound` and come from the same release serial.
6. **The runtime.** It is hashed again, compiled and initialised (`lib/hercules.js` `bootstrap`). This gives an
   attestation with a one-time token.
7. **The game page.** It confirms the token (`soShell.herculesReady`). The token is used up, and a reload gets a new
   one. Only a confirmed launch is "ready".

## The launcher

| Piece | File |
| --- | --- |
| HerculesInstaller / HerculesIntegrityCheck / HerculesBootstrap | `launcher/app/lib/hercules.js` (`install`, `inspect`, `bootstrap`) |
| LaunchCoordinator (with HerculesLaunchGate as its check step) | `launcher/app/lib/launch.js`, wired in `main.js` (`herculesGate`) |
| HerculesSplash | `launcher/app/lib/splash.js`, `ui/splash.html/.css/.js` |
| Install phase, completion notice, error screens | `ui/index.html` (`#phases`, `#hnotice`, `#hmodal`), `ui/launcher.js` (`renderPhases`, `renderHercules`), `ui/i18n.js` (he / en / es) |

The coordinator's states are:
`IDLE → AUTHENTICATED → MODE_SELECTED → HERCULES_CHECKING → HERCULES_READY → SPLASH_VISIBLE → GAME_STARTING → GAME_READY`.
CAMPAIGN and ONLINE both go through it. While a launch is in progress, any second launch is refused, and both buttons
are disabled. Any failure returns to `AUTHENTICATED`, or to `IDLE` when the player is signed out. In that case nothing
opens, and the error screen offers only what can really be done.

The checks the gate runs:

- signed in (or offline/skipped, for CAMPAIGN)
- the game installed
- the game's own files re-hashed right before the launch; a mismatch is reported with `ac_client_report('integrity')`
- HERCULES installed, compatible and intact
- the runtime initialised
- for ONLINE, the server told through `hercules_attest`

**Install.** DOWNLOAD, UPDATE and REPAIR are two phases. The game's files come first, then HERCULES with its own
progress: verify, download (real bytes), install, check. The phase is idempotent: files that are already right are
kept. Repair re-downloads only what is wrong. After an install, a mandatory notice asks for "Continue to HERCULES
verification" before play. It uses the brief's Hebrew copy. A notice that was not verified comes back at the next
start.

**Splash.** The logo alone, in a frameless, non-focusable window that the mouse passes through. It is 3:2 and sized to
the screen. The 5 s count from the first frame the logo is on screen. The window is transparent on Windows and macOS.
On Linux a transparent window cannot be shown reliably (no compositor), so the logo sits on a dark backing there
(`SO_SPLASH_OPAQUE` overrides this in development).

**While the game runs.** The game and HERCULES files are hashed again every 5 minutes. A change is reported and shown.
The game is never stopped.

**Hardening.** See `launcher/build/harden.mjs`:

- `app.asar` with per-file SHA-256.
- Fuses: RunAsNode off, NODE_OPTIONS off, `--inspect` off, OnlyLoadAppFromAsar on,
  EnableEmbeddedAsarIntegrityValidation on.
- The game window's developer tools exist only in a development run. The `--devtools` switch is gone.

## Third-party programs (ONLINE only; since HERCULES 1.1.0, launcher 1.7.5)

`launcher/app/lib/scan.js`, wired in `main.js` (`scanPrograms`, `watchPrograms`, `reportScan`). User mode only, in the
launcher's main process. CAMPAIGN is never scanned.

- **What is looked at.** Windows: one PowerShell helper for the session (below normal priority, hidden; started on the
  first check, closed when the game closes or 2 minutes after the last check): `Win32_Process` names and paths, each
  program file's version info (company / product / description, cached per path), visible top-level window titles and
  class names, the DLLs loaded into the launcher's own processes, running kernel drivers, and
  `CheckRemoteDebuggerPresent` on the launcher's own processes. macOS: `ps` names and a traced own process. Linux:
  `/proc` names, the libraries mapped into our processes, `TracerPid`. Always: the launcher's Node inspector,
  `--remote-debugging-port/pipe`, `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` (`--inspect`, `--require`...), open devtools.
- **Matching** happens on the computer, against `hercules-signatures.json` (re-hashed against the verified package
  right before use). Window titles are never matched for everyday programs (browsers, Discord, OBS, editors...), and
  the launcher's own processes are never matched by name or title.
- **When.** Before ONLINE starts (part of the launch gate): a `block` hit stops the launch with `CHEAT_TOOL` (or
  `DEBUGGER`), naming the program in he / en / es; Retry checks again. While ONLINE runs: every `policy.intervalS`
  (45 s). A `block` hit shows a warning over the game; if it still runs `policy.graceS` (60 s) later, the online game
  window closes and the launcher says why (`CHEAT_TOOL_RUN`). `warn` hits (Fiddler, Charles, AutoHotkey, WeMod) are
  only recorded. Debug signals block in a shipped launcher and only warn in a development run (`SO_HERCULES_STRICT=1`
  makes a development run strict).
- **Reported.** `public.hercules_scan_report` (`20261211120000_hercules_scan.sql`): signature id, level, how it matched,
  when, list / launcher / HERCULES versions, platform. Never a process list, path or title. The server keeps it for the
  GMs (`private.hercules_scan_board`) and adds a low `client_tool` flag for a `block` hit, which never bans. A server
  without the function: `ac_client_report('other' | 'debugger')` for `block` hits. A check that could not run is reported as
  `scan-unavailable` (warn) and does not block.
- **The bridge.** The game page's `soShell` refuses the attestation, the handshake and the online session (`main.js`
  `trusted`) when the integrity chain broke under the running game, when devtools opened in ONLINE (strict runs), or
  when HERCULES closed the session.
- **Cost.** Matching a busy PC (400 processes, 150 windows) takes ~9 ms of JavaScript. On Windows the helper's
  first answer includes compiling its small C# part (an estimated 1-3 s, once per session); later checks are one WMI
  query plus a window walk (estimated 100-300 ms of a background process every 45 s). Not measured on Windows.
- **Bypasses (honestly).** A tool renamed with its title and version info changed (unless its DLL lands in our
  processes or its driver runs); a tool started between checks and closed before the next (up to 45 s); a tool run as
  another user or elevated (its path and version info are hidden; its name is not); a kernel-mode cheat; a
  hypervisor or second machine; a modified launcher or blocked PowerShell (the check then reports `scan-unavailable`
  and lets ONLINE start, so a missing PowerShell never locks out an honest player). The server's checks stay what
  counts.

## The runtime in the game (`hercules-runtime.js`)

The runtime is loaded before the game code. The game calls `HERCULES.gameUiReady({ round, mode, place })` once, when
its world and HUD are up (`js/main.js` `startGame`, via `js/hercules.js`).

**Desktop.** The state is `ready` only with the launcher's attestation and a confirmed handshake. Without them the
state is `unprotected` (a page the gate did not open) or `failed`. The badge shows only when the state is `ready`.

**Badge.** The small logo next to `מוגן על ידי הרקולס ANTICHEAT`. It shows once per launch, for 10 s from its first
visible frame. It has `pointer-events: none`, so it never takes a click. It is never shown before the UI is ready.
Under reduced motion it has no fade.

Placement (`js/hercules.js` `badgePlace`):

- bottom-right in every language, beside the dock
- stacked (logo over text), and scaled if needed, when the row would reach the dock
- lifted above the item feed, the online chat and the notes when they are in that corner
- z-index 24: under the overlays (50), over the item feed (22)

## The browser edition

The website edition has no launcher, so there is no attestation, and no native part exists or is claimed. The runtime
runs a browser bootstrap only:

- a secure context with WebCrypto
- `hercules.json` at this runtime's version
- the runtime and badge files hashed against `hercules.json`

Passing means "this deployment is intact" and nothing more.

**Decision:** in the browser, the badge shows only in ONLINE (`?mode=online`), where the server's anti-cheat checks
are authoritative. It also needs the deployment check to pass. The offline browser campaign never shows the badge,
because nothing protects it. The runtime records the reason as `badge.reason = 'BROWSER_CAMPAIGN'`.

## The server

`server/supabase/migrations/20261110200000_hercules.sql` adds `public.hercules_attest(p_info)`.

- It keeps a short record per account (`private.hercules_attestations`, one row per `throttle_s`, pruned after
  `keep_days`).
- It answers `{ ok, min_version, protocol, server_time, reason }`. An older HERCULES or another protocol gets
  `ok: false`, and the launcher shows the version-mismatch screen.
- GMs see `private.hercules_board`.
- A server without the function yet still lets ONLINE start: the launcher notes it as "unavailable".

Changed files are reported with `ac_client_report('integrity', …)`. A client report never bans.

## Tests

| Test | What it covers |
| --- | --- |
| `launcher/test/scan.test.mjs` | The third-party program check: the signed list, renamed Cheat Engine (title, version info, DLL, driver), every listed tool, false-positive guards (Chrome, Discord, OBS, editors with cheat-tool titles), debug signals, the PowerShell answer and helper, `/proc`, cost. |
| `tests/hercules_scan_sql.mjs` | `hercules_scan_report` on a local Postgres. |
| `launcher/test/hercules.test.mjs` | Unit tests: install, idempotence, repair, inspect (missing / damaged / mismatch / signature), bootstrap, the coordinator. |
| `launcher/test/e2e-hercules.mjs` | The real launcher: install phases, notice, gate for both modes, splash, badge, missing / damaged / mismatch with repair, server calls, no duplicate launch. |
| `tests/hercules_sql.mjs` | `hercules_attest` on a local Postgres. |
| `tests/hercules_badge.mjs` | The badge in the real game, in Hebrew and English, with every HUD layout (`?hud=1..8`) at 1280x720 and 1920x1080 in both page directions, checked against the HUD's own rectangles. |
| `launcher/test/e2e-asar.mjs` | The launcher packed as `app.asar` the way the builds pack it: it runs from the archive, and the account page's videos and posters load and play from it under the page's CSP. |

## What it cannot do

It cannot stop a player from editing JavaScript on their own computer, from replacing the whole launcher, or from
calling the API without the game. The launcher makes those harder and visible. The server's checks are what count
online.
