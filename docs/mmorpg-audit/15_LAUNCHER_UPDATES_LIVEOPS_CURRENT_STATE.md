# 15 Launcher, Updates and Live Ops: CURRENT STATE

Audit B, 07.11.2026, branch `audit-b`, master `a14f652`. READ-ONLY. **In flight, not audited:** branch `launcherupd` is changing the update flow into one combined update (game + launcher + anti-cheat). Everything below describes master as it is; re-check the update-flow rows after that branch merges. `playtest2` is unrelated to this module.
Not done: no release was built, signed or published; the release private key is not in the repo and was not looked for.

## 1. Release pipeline (as built)

1. `js/update.js` `BUILD_ROUND = 38` (round = tag number, `v38`). Launcher version in `launcher/app/package.json`.
2. `launcher/build/make-release.sh OUT_DIR` (85 lines): `build-content.mjs` (esbuild bundle + fonts -> content folder, prints `ROUND=`) -> `launcher/tools/release.mjs pack` (gzip every file to `content-*.gz`, unsigned `game-manifest.json`) -> a check that every file listed in `hercules/hercules.json` is in the manifest with the same SHA-256 (the build STOPS otherwise) -> `build-launcher-win.sh` (setup .exe via NSIS + portable ZIP), macOS ZIPs if `rcodesign` exists -> `release.mjs finalize` (recomputes every size/SHA-256 from the actual asset bytes, checks each gz unpacks to the exact file, sets `serial = Date.now()/1000`, adds the launcher packages with size+SHA-256, signs with Ed25519) -> `release.mjs verify` (signature + all assets) and `launcher-key` (checks the public key baked into each launcher ZIP). Without the private key the manifest is left UNSIGNED and verified with a throwaway key.
3. Roy attaches the files to a draft GitHub release `v<round>` and publishes by hand (`docs/launcher-architecture.md` "Release steps"). GitHub's "latest" = newest published release = the "stable" channel.
4. Optional `release.mjs verify-remote --url … --pub …` re-downloads and checks everything over HTTPS.
The site repo has the same `release.mjs` as a byte-for-byte copy used by an optional "Publish game release" workflow (a test checks equality when `SITE_REPO` is set; skipped here).

## 2. What the launcher does (modules in `launcher/app/lib/`)

| Concern | Code | Behaviour (evidence) | Class |
|---|---|---|---|
| Update source | `config.js` | only HTTPS to `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `serpents-oath.github.io`; redirects re-checked (`http.js:35`) | EXISTS |
| Manifest authenticity | `manifest.js` | Ed25519 over the exact bytes, public key `launcher/keys/release-public.pem` baked in; fail closed on unsigned, wrong product/channel/platform, newer schema, bad paths (traversal, absolute, reserved names), size/total limits (512 MB/file, 2 GB total, 500 files), duplicate or case-colliding paths, `launcher.minimum > latest` | EXISTS |
| Download | `http.js downloadFile` | `.part` resumable by HTTP Range, size and SHA-256 checked, idle timeout 30 s, 20 s connect; `withRetry` 4 tries per file (`install.js prepare`) | EXISTS |
| Staging and apply | `install.js` | verified objects staged by hash; apply moves old files to `.so-backup` under a journal `.so-journal.json`; verify the WHOLE tree after the move; only then write the marker and commit | EXISTS |
| Rollback | `install.js rollback/recover` | any failure while applying rolls back from the journal; a crash/power cut is rolled back (or a finished commit cleaned up) at the next start (`recover()` l.353 runs inside `inspect` and `run`) | EXISTS |
| Downgrade protection | `install.js:194` | `marker.serial > manifest.serial` -> `DOWNGRADE`; serial is the finalize time so an old signed manifest replayed later cannot win | EXISTS |
| Locks | `install.js lock()` | one updater per installation, stale after 2 h or a dead PID | EXISTS |
| Game running during update | `run({mayApply,waitApply})` | download first, apply only when the game window has closed | EXISTS |
| Saves | `install.js` header | live in userData (`%APPDATA%\SerpentsOath`), never touched by install/update/repair (test) | EXISTS |
| Launcher self-update | `selfupdate.js` | picks setup/zip/mac asset from the signed `launcher.assets`, downloads + verifies size and SHA-256, hands over to the NSIS setup (`/S /RELAUNCH`) or a PowerShell/sh script that backs up the old, swaps, rolls back on failure, relaunches | EXISTS (hand-over scripts: unit-tested with spawn stubbed; real Windows/macOS execution NOT RUN here) |
| Forced launcher upgrade | `manifest.js` `LAUNCHER_TOO_OLD` carries the signed launcher block so an old launcher can still update itself | EXISTS |
| HERCULES | `hercules.js` | separate phase after the game files: install/verify/repair its files, signed-manifest re-check offline each launch, `bootstrap()` compiles the runtime in a `vm` and mints a one-time launch token the game window confirms | EXISTS |
| Launch order | `launch.js LaunchCoordinator` | IDLE -> AUTHENTICATED -> MODE_SELECTED -> HERCULES_CHECKING -> HERCULES_READY -> SPLASH_VISIBLE -> GAME_STARTING -> GAME_READY; failure returns to AUTHENTICATED with the error; the game is never opened before HERCULES_READY; double press refused; **CAMPAIGN and ONLINE both go through it** (`MODES`) | EXISTS |
| Campaign offline start | `launch.js`/`account.js` "offline / skipped for CAMPAIGN" | auth step may be skipped for CAMPAIGN; an installed, verified game starts offline (`install.test.mjs`: offline/GitHub unreachable -> installed game still ready) | EXISTS |
| Browser (non-launcher) build | `js/update.js` | reads `https://serpents-oath.github.io/version.json`; if `round > BUILD_ROUND` shows a "Version N is out" notice with a link; the launcher run skips it (`soShell.launcher`) | EXISTS |
| In-game maintenance/notice from the operator | none besides the site's news (`updates.js`, shown in the launcher) | no remote kill-switch or maintenance flag | MISSING |
| Release channels | manifest `channel` must equal `stable` | no beta/canary channel | MISSING |
| Server/client compatibility handshake | `hercules_attest` records `game_round`; server enforces only HERCULES `min_version`/`protocol` (live config `{protocol:1,min_version:"1.0.0"}`) | partial; no game-round or schema gate | PARTIAL |
| Backend migration tracking | repo `server/supabase/migrations/*.sql` (49 files) pasted by Roy in the SQL editor; `make-setup.mjs --check` keeps `setup.sql` in step | no recorded history live (9 entries) | PARTIAL |
| Code signing | none (no Windows certificate, no Apple Developer ID; `docs/launcher-architecture.md` "Signing") | SmartScreen/Gatekeeper warnings expected; content authenticity is by the Ed25519 manifest, not OS signing | known limitation |

## 3. What the existing unit tests cover (run now)

`node --test launcher/test/<file>.test.mjs`, node v22.22.0, 07.11, each file separately:
`account` 26/26, `hercules` 10/10, `install` 22/22, `manifest` 10/10, `selfupdate` 17/17, `stickykeys` 13/13, `winshape` 11/11 = **109 passed, 0 failed**.
Not run: `minsize.test.mjs`, `music.test.mjs` (need Chromium; one-Chromium rule, load average ~70), and every `e2e*.mjs` and `ui-sweep.mjs` (Electron + xvfb: BLOCKED, not installed/usable here).

Behaviours with a test behind them (names from `install.test.mjs`, `manifest.test.mjs`, `selfupdate.test.mjs`, `hercules.test.mjs`):
- interrupted download resumes with HTTP Range; failed download (500 twice) retried; cancelled install leaves a resumable partial install
- corrupted download (SHA-256 mismatch) refused after retries, installed game intact and launchable
- failure while installing rolls back to the previous version exactly; power cut mid-apply rolled back by the journal at next start
- invalid / unsigned / wrong-key / wrong-platform / unsupported-schema manifest, launcher too old: refused; `../`, absolute, drive-letter, reserved-name paths refused before anything is written
- downgrade / replayed old manifest never replaces a newer install; redirect to a disallowed host refused; planted symlink not written through
- offline: installed game still ready; saves/preferences/unrelated files never touched; two updaters: second BUSY; game running: apply waits
- self-update: verification failure refuses and removes the package; mac swap failure restores the old app and relaunches; PowerShell script quoting and reverse-order rollback
- HERCULES: idempotent second run, damaged vs missing vs incompatible told apart, bad checksum never installed, runtime that does not compile fails, coordinator order / double press / failure never opens the game

## 4. Not covered by any test I could find
- Rollback after a launch that succeeded in install but fails at game start: **no previous version is kept after commit** (`finishCommit` deletes `.so-backup`, l.~345), so there is nothing to roll back to except a new release.
- Stale local cache beyond the staging folder; multi-release jumps (v35 -> v38) are covered only by the generic "changed files" planner (it diffs by hash, so a jump works); not tested as a scenario.
- Real Windows/macOS hand-over, NSIS installer, Electron e2e (BLOCKED).
- The `launcherupd` flow (in flight).

## 5. Unknowns
- UNKNOWN: contents of the live GitHub release and `version.json` on the site (not fetched; GitHub not part of this audit's allowed live access).
- NOT VERIFIED: the signing key location/permissions (deliberately not looked at).
