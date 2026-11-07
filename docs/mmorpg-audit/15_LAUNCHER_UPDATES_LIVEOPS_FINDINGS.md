# 15 Launcher, Updates and Live Ops: FINDINGS

`launcherupd` is rewriting the update flow on its own branch; findings apply to master `a14f652`.

## What is fine and must not be touched
- INFO, CONFIRMED: the update path is conservative and tested: Ed25519-signed manifest, per-file SHA-256 (download hash and unpacked hash), resumable downloads, staging + journal + whole-tree verification before commit, rollback on failure and after a power cut, downgrade/replay refusal, host allow-list with redirect re-check, symlink and path-traversal refusal (`launcher/app/lib/manifest.js`, `install.js`, `http.js`; 109 unit tests passed today, module CURRENT_STATE sec.3).
- INFO, CONFIRMED: the release build stops if HERCULES is not complete in the manifest (`make-release.sh` node block), and finalize recomputes hashes from real bytes instead of trusting the packed manifest.
- INFO, CONFIRMED: Campaign and Online both go through `LaunchCoordinator`; Campaign can start offline from an installed, verified game.
- INFO, CONFIRMED: saves are outside the install folder and never touched by update/repair (test).

## F-15-01 MEDIUM, CONFIRMED: no previous version survives a successful install, and no staged rollout
After commit `finishCommit` removes `.so-backup` and the journal (`install.js` `finishCommit`). A release that installs and verifies but misbehaves at runtime cannot be reverted by the launcher; the only remedy is a new, fixed release, which every launcher takes at its next start because "latest" is the newest published release with no staging, percentage or channel (`config.js manifestUrl …/releases/latest/download/…`; `manifest.js` accepts only `channel === 'stable'`). With 5 live characters the blast radius is small today; it grows with players. Deleting or unpublishing the bad release does NOT roll clients back: with the bad release installed (serial S2) and the previous manifest (serial S1 < S2) as "latest", the launcher refuses with `DOWNGRADE` (`install.js:194`) and stays on the bad version. Only a NEW release with a larger serial fixes it. Proposal: keep the previous version's files for one release (`.so-backup-prev`) and add a launcher "Restore previous version" button (needs UI + tests, after `launcherupd` merges); until then the operator rule is "fix forward with a new release" (checklist B-15-A). CONFIRMED by reading.

## F-15-02 MEDIUM, CONFIRMED: manifest serial is the build machine's clock
`release.mjs` pack/finalize use `Math.floor(Date.now() / 1000)` (`release.mjs:92,137`). If a release is ever finalized on a machine whose clock is ahead, every later correct release has a smaller serial and installed launchers refuse it with `DOWNGRADE` ("the installed version is newer than the release", `install.js:194`) until a release with a larger serial is made (`--serial N` exists). Mitigation (small, release tool only): refuse to finalize when the new serial is not greater than the serial of the previously published manifest (`verify-remote` can read it) or print the current published serial and ask for confirmation. Needs approval (release tool).

## F-15-03 MEDIUM, CONFIRMED: no client/server compatibility gate; migration order is manual
The server enforces only HERCULES `min_version` and `protocol` (live `online_config 'hercules'` = `{protocol:1, min_version:"1.0.0", keep_days:30, throttle_s:30}`); `game_round` is stored, not enforced (`20261110200000_hercules.sql`). A new client released before Roy pastes its SQL will call missing functions; the project rule is "client must degrade safely until Roy applies them" (agent-rules). Nothing automated checks that order. Proposal: a fingerprint script (module 14 B-14-C) as a pre-publish step in the release checklist, and an optional `online_config 'client'` row (`min_round`) the client reads at connect to show "please update" (additive migration; needs approval).

## F-15-04 LOW-MEDIUM, CONFIRMED: no OS-level code signing
No Windows certificate, no Apple Developer ID (`docs/launcher-architecture.md`, "Signing"). Content and launcher updates are authenticated by the Ed25519 manifest, but the very first download (the setup .exe from the website) relies on the website's HTTPS. SmartScreen/Gatekeeper warnings are expected. Decision for Roy (cost); no code change.

## F-15-05 LOW, CONFIRMED: real hand-over scripts and installer are only unit-tested with stubs
`selfupdate.test.mjs` stubs `spawn`; the PowerShell/sh scripts and NSIS `/S /RELAUNCH` are exercised by `e2e-selfupdate.mjs` (Electron), which cannot run here (BLOCKED). Treat self-update as NOT VERIFIED on real Windows/macOS from this audit. Re-test after `launcherupd` merges.

## F-15-06 LOW, CONFIRMED: the browser-build notice trusts an unsigned `version.json`
`js/update.js` shows a link from the site's `version.json` (https only, `update.js:~25`). It is a notice, not an updater, so the risk is a misleading link if the site is compromised. Not a launcher path. No change proposed.

## F-15-07 INFO: no in-game maintenance window or remote kill-switch
Operator communication is the site's `updates.js` news only. For a 5-character beta that is fine. Proposal for later: a `maintenance` JSON row in `online_config` read at connect.

## F-15-08 INFO: stale doc line
`docs/launcher-architecture.md` still says "Round 35 will need another tag or the old v35 removed" while the build is round 38 and tags are `v<round>`; harmless, mention to Roy only.
