# 05 World streaming - SAFE ROADMAP

Module verdict: WORKING. The streaming design needs no change. Every batch below is a PROPOSAL needing Roy's approval; nothing was applied. Coordinate with perf3 (CPU profile) before starting any of them.

| Batch | Scope | Rollback | Acceptance |
|---|---|---|---|
| W0 Measure first | Run S2-S6 from the TEST_MATRIX on an idle machine and publish p50/p95, geo/tex/prog drift, memory high-water. No code change. | none needed | Numbers recorded in docs; leak yes/no decided |
| W1 Lazy HP plate | Create the monster HP-plate texture on first damage, or share one atlas (also module 04 F04). Only `Enemy` HP plate code. | revert one commit | `tex` drops by roughly the idle-mob count in F3; HP bar looks identical; `tests/online_mobs_r36.mjs` still passes |
| W2 Node-count reduction | Only after perf3 names the hot spots: fewer scene nodes per rig, skip animation of far mobs further. | revert per commit | update ms p95 lower by an agreed margin at 300+ mobs; no visual diff in screenshot compare |
| W3 Terrain LOD (optional, last) | Only if S3 shows fill/vertex cost is real at 3440x1440. | revert | frame time better at 3440x1440, no seams at chunk borders |

Not proposed: changing loadR/keepR, chunk size, worker protocol.
