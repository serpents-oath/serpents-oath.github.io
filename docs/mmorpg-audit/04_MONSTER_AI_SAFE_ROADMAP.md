# 04 Monster AI - SAFE ROADMAP

Rule: nothing below is applied without Roy's explicit approval. Smallest reversible step first. No monster is removed, weakened or re-levelled; no AI downgrade.

## Do NOT change
`species/ai.js` profiles and leash radii; the under-level-30 no-sight rule; seeded identical spots; leader/night layers; `validate()` table guards; boss-cave levels; anything under `online/authority.js` protocol (netaudit's area).

## Batches
| Batch | Scope | Why | Risk | Rollback | Acceptance |
|---|---|---|---|---|---|
| M0 (no code in game) | Measure C1 + C2, attach to perf3's report | know what the 447 are before touching anything | none | n/a | numbers recorded |
| M1 | Debug-only count of `g.enemies` classes in the F3 panel (flag-gated, off by default) | makes F04-02 observable in Roy's own F3 line | very low (UI text only) | revert one file | F3 shows copy/spot/other counts; no change when F3 off |
| M2 | Sleep far idle monsters: for `state==='idle'` (and `lurk`) beyond 75 m use an 8th-frame update instead of the 4th; keep `chase/return/windup/attack` at today's rate; wake instantly when a player enters aggro distance (distance test stays every update tick) | gameplay-neutral CPU cut; coordinate with perf3 so the two do not both edit `main.js:1354` | low-medium: a monster could be 1-2 frames late to notice a fast player | single constant; `?nosleep` | `tests/online_mobs_r36.mjs` frame-time section better, no extra FAIL; aggro distance unchanged in `tests/monsters`, `online_mobs` |
| M3 | Lazy HP plate: create the plate canvas/texture/sprite on first damage or first `chase`/elite, not in the constructor (dispose already handles it) | fewer textures/scene nodes at 400+ mobs (F04-04) | low: first hit shows plate a frame later | revert constructor change | `tex` in F3 drops by about the number of unhurt mobs; plate identical when shown |
| M4 | Composition-aware cap: count `_netSpawned` copies and non-spot monsters toward a SECOND, higher ceiling (e.g. 260) used only for new spot fills, never for removing existing monsters | closes F04-02 without deleting authored population | medium (gameplay density near other players) | constant back to `Infinity` | with 3 pages in one area the total stays under the ceiling; spots still fill for each page |
| M5 | Stuck detector (observe-only first, log), later optional nudge: if a chasing mob moves < 0.4 m in 6 s, jitter the heading once; if still stuck 12 s, `return` | F04-05 | low if observe-only | remove | no false positives in C4 run |
| M6 | Test fix: make the island check in `pacing_sim.mjs` skip the starting island | F04-09 | none | revert | section 7 all ok |

## Needs Roy's decision (not technical)
- Do you want an authoritative server for monsters at all (F04-01)? Today the elected-client model is a conscious choice for the free Realtime tier; a server tick would be a large new service (new cost). Recommendation: keep, and rely on the anticheat aggregates; revisit only if cheating appears in `admin_log`.
- Leash reset/aggro griefing rules (F04-06): design call (e.g. tag ownership), not implemented.
