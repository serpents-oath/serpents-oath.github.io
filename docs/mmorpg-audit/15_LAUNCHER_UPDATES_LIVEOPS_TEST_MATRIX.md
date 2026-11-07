# 15 Launcher, Updates and Live Ops: TEST MATRIX

PASS / FAIL / NOT RUN / BLOCKED. Node v22.22.0, 07.11.2026, worktree `audit-b`, each file run alone.

## Ran
| ID | Command | Result |
|---|---|---|
| T-15-01 | `node --test launcher/test/account.test.mjs` | PASS 26/26 |
| T-15-02 | `node --test launcher/test/hercules.test.mjs` | PASS 10/10 |
| T-15-03 | `node --test launcher/test/install.test.mjs` | PASS 22/22 |
| T-15-04 | `node --test launcher/test/manifest.test.mjs` | PASS 10/10 |
| T-15-05 | `node --test launcher/test/selfupdate.test.mjs` | PASS 17/17 |
| T-15-06 | `node --test launcher/test/stickykeys.test.mjs` | PASS 13/13 |
| T-15-07 | `node --test launcher/test/winshape.test.mjs` | PASS 11/11 |

## Scenario coverage (module's list) vs evidence
| Scenario | Evidence | Status |
|---|---|---|
| Interrupted download | install.test "interrupted download resumes with an HTTP Range request"; "cancelled install ... RESUME" | PASS (T-15-03) |
| Partial patch / failure while installing | "failure while installing files rolls back"; "power cut in the middle of applying" | PASS (T-15-03) |
| Hash mismatch | "corrupted download (SHA-256 mismatch): refused after retries ..." ; hercules "a download that fails its checksum is never installed" | PASS (T-15-02/03) |
| Stale cache | staging objects are keyed by hash and re-verified (`prepare`); no dedicated test | NOT RUN, no test exists |
| Rollback after failed launch | no previous version kept after commit (F-15-01); no test | gap, nothing to run |
| Version mismatch (launcher too old) | manifest.test "launcher too old", selfupdate "launcher below launcher.minimum" | PASS (T-15-04/05) |
| Supabase schema compatibility | no gate (F-15-03); `tests/server_checks.mjs` ran on local Postgres: 34/34 PASS (module 03 matrix T-03-02), which checks migrations, not client/server version pairing | gap |
| Offline Campaign startup | install.test "offline / GitHub unreachable: ... installed game is still ready to play" | PASS (T-15-03) for the launcher half; the game's own offline start NOT RUN (Chromium) |
| Failed Hercules startup | hercules.test "a failed check never shows the splash or opens the game"; "a runtime that does not compile fails" | PASS (T-15-02) |
| Multi-release upgrade (v35 -> v38) | planner diffs by hash ("one changed file: only that file downloaded", "dropped file removed"); no multi-jump scenario | PARTIAL, NOT RUN as a scenario |
| Replayed / older manifest | install.test "downgrade / replayed old manifest" | PASS (T-15-03) |

## Not run
| ID | Check | Steps | Result |
|---|---|---|---|
| T-15-10 | `launcher/test/minsize.test.mjs`, `music.test.mjs` | `node --test` each; Chromium | NOT RUN (one-Chromium rule, load ~70) |
| T-15-11 | Electron e2e: `e2e.mjs`, `e2e-account.mjs`, `e2e-asar.mjs`, `e2e-buttons.mjs`, `e2e-hercules.mjs`, `e2e-selfupdate.mjs`, `ui-sweep.mjs` | need Electron and xvfb | BLOCKED (cannot run here) |
| T-15-12 | Real NSIS silent upgrade and PowerShell/sh hand-over | Windows / macOS machine | BLOCKED |
| T-15-13 | `release.mjs verify-remote` against the live release | needs GitHub fetch + `launcher/keys/release-public.pem`; read-only but not part of this audit's allowed live access | NOT RUN |
| T-15-14 | `make-release.sh` end to end | forbidden (no release builds) | NOT RUN by rule |
| T-15-15 | Serial regression: finalize with a future-dated `--serial`, then a normal one on an installed launcher | local mock server (`config.js testBase`, as install.test does) | NOT RUN; predicted `DOWNGRADE` (F-15-02) |
| T-15-16 | `launcherupd` branch update flow | after merge, re-run T-15-01..07 and e2e on a machine with Electron | NOT RUN (in flight) |
