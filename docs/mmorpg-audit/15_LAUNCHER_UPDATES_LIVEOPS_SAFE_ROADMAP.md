# 15 Launcher, Updates and Live Ops: SAFE ROADMAP

Principle: the update engine is the best-tested part of the project; leave it alone. Add guard rails around the release procedure first. Nothing approved or started. `launcherupd` changes the update flow: schedule anything touching `install.js`/`selfupdate.js`/launcher UI after its merge.

| Batch | Scope | Exact files | Compatibility | Rollback | Acceptance |
|---|---|---|---|---|---|
| B-15-A (docs/checklist) | Release checklist for Roy: (1) run fingerprint script (module 14 B-14-C) after pasting SQL, (2) `verify-remote` after publishing, (3) how to roll back = publish a NEW release with a larger serial (never delete the bad one: clients would hit `DOWNGRADE`) | `Documentation/` (only if approved) | none | delete | Roy can follow it unaided |
| B-15-B | Serial guard in the release tool: refuse/ask when the new serial is not greater than the published one, warn when the clock is odd | `launcher/tools/release.mjs` (and its byte-identical copy in the site repo: both must change together; the test `SITE_REPO` checks equality) | transparent to launchers | revert both copies | T-15-15 on a mock server: future serial blocked at build time; `node --test launcher/test/*.test.mjs` unchanged |
| B-15-C | "Restore previous version": keep the last version's files one release back + launcher button | `launcher/app/lib/install.js`, `launcher/app/ui/*`, tests | new marker field optional | revert | new test: bad release then restore; disk cost documented; after `launcherupd` merge only |
| B-15-D | Client/server `min_round` gate + "please update" notice (additive `online_config 'client'`, read at connect) | new migration, `js/online/layer.js`, `js/online/messages.js` | missing row = no gate | drop row | local Postgres test + two-page stand-in test; module 01 B-01-C shares the notice |
| B-15-E | Maintenance flag in `online_config` shown in the launcher/game | migration + `launcher/app/lib/news.js` or game layer | additive | drop row | manual |
| B-15-F | Real-OS verification of self-update on a Windows and a macOS machine with Roy | none (manual) | n/a | n/a | T-15-12 PASS recorded |

Needs Roy's approval: all; B-15-C/D/E are product decisions. B-15-F needs hardware.
Must NOT change: manifest signature verification, hash checks, journal/rollback, allow-listed hosts, the Campaign-offline path, the HERCULES gate and its splash flow, the key policy (private key stays outside the repo).
Deployment/human approval gate (existing, keep): Roy builds, attaches, publishes by hand; no automated publish from this audit.
