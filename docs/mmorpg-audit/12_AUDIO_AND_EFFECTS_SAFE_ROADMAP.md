# 12 Audio and effects - SAFE ROADMAP

No change without Roy's approval. No effect, track or voice is removed or quieted to gain frames (master rule 9).

## Do NOT change
Songs and their selection rules, the director's priorities/timings, bus layout, `fate`, deathvoice sets, crowd recording and attribution, fx2d/hitfx pools.

## Batches
| Batch | Scope | Risk | Rollback | Acceptance |
|---|---|---|---|---|
| A0 | Run C1-C5 and attach to perf3/netaudit numbers | none | n/a | numbers recorded |
| A1 | `Particles`: a very high safety ceiling (e.g. 4,000 live) that only triggers in a runaway case, newest spawns skipped beyond it; swap `splice` for swap-remove | low (never reached in normal play; swap-remove changes only draw order of equal-depth particles, which the batch re-sorts anyway) | one constant / revert hunk | C1 shows no visible change at today's counts; ceiling reached only in the stress case |
| A2 | Voice priority: tag sfx defs `prio` (cues: boss telegraph, hurt, level-up, death, UI > impacts > steps > ambient bits); when full, steal the lowest-priority oldest voice instead of dropping the newest | low-medium (sound only) | flag `AUDIO_OPTS.priority` default off, then on | C2: important cues never dropped; no clicks (steal with a 20 ms fade) |
| A3 | UI sounds on their own bus/slider (the sixth bus `ui`), default 1 and same loudness as now | low | remove bus (UI back on `sfx`) | slider appears in the existing settings, saved values unchanged for old users |
| A4 | Scheduling resilience: increase look-ahead adaptively (0.12 s -> up to 0.3 s) when the last frame time exceeds 60 ms (only the horizon passed to `tick`, notes unchanged) | low | constant | C3 error shrinks; no audible latency change in normal play |
| A5 | If F12-09 is unintended, ignore `_netSpawned` copies in `fighters()` | low | revert | design confirmation from Roy first |

## Needs Roy
Whether another player's nearby fight should raise combat music (F12-09). Whether UI sounds deserve their own slider (F12-04).
