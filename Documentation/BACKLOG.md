# Backlog

Actionable work, highest priority first within each group. Bugs live in `KNOWN_ISSUES.md` (referenced by K#).
Status: `todo` · `doing` · `done-unreleased` · `blocked`.

## In progress
| P | Task | Status | Notes |
|---|---|---|---|
| P2 | Mouse-aim: skills and blows aim at the cursor (Mouse and keyboard mode) | done-unreleased? | Reported in progress by the lead, but git shows commit e7ffe29 + `tests/mouse_aim.mjs` merged to `master` as 097c017 (after this branch's base 777e434). Confirm with the lead whether more is planned; client play-test pending. |

## Queued client asks (after studio setup)
| P | Task | Status | Notes |
|---|---|---|---|
| P2 | Main character look closer to the reference video | todo | `/mnt/project-files/serpents-oath/look-reference.mp4`. **Preview only** first (behind a flag or viewer page); no default change until the client approves. |
| P2 | GPU optimization pass | todo | Brief: `/mnt/project-files/serpents-oath/gpu-brief.md`. Measure first (F3 numbers, draw calls); note K7: the bottleneck measured so far is CPU submission. |

## Done on master, not yet released (goes into the next release, v38)
- Party frame HP/MP bars
- Wings: hover no longer sinks her into the floor (`tests/wing_floor.mjs`)
- Online: other players' skill/ranged VFX (generic look, visual only); bigger names, no HP bars over players
- Controller overhaul: auto-on, side menu, window focus, glyphs, skills 6-8 (real pad untested: K9)
- Minimap north-up; Shift-run ends on release; quest objectives in any order; attack combo as long as 3 bow shots
  for every weapon
- Launcher minimum window 1020x680
- Perf: town villagers merged by `rigbatch`, off-view culled
- Wiki generator (`tools/site/wiki-gen.mjs`) for the site's data

## Maintenance
| P | Task | Ref |
|---|---|---|
| P2 | Make `setup.sql` truly re-runnable (rt_who return type) | K1 |
| P2 | Fix or re-baseline `trade_sql` failures | K2 |
| P2 | Measure and even out the cross-job drop mix | K6 |
| P3 | Update `e2e-selfupdate.mjs` for the current launcher version | K3 |
| P3 | Stabilise `online_authority` at double density | K4 |
| P3 | Add `realtime.send` to the local stack or skip that case explicitly | K5 |
| P3 | Tests hard-code sandbox paths for Playwright/Chromium; document/env-ify for the Windows workspace | — |
