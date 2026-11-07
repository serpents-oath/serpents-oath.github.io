# 03 Combat System: SAFE ROADMAP

Principle: do not rebalance, do not move combat to a server. The combat feel (local, immediate) is the product. Only close the trust holes that
let one player harm another, and make dungeon bookkeeping safe. All proposals need Roy's explicit approval; nothing is started.

| Batch | Scope | Exact files | Compatibility | Rollback | Acceptance (proof) |
|---|---|---|---|---|---|
| B-03-A (recommended first) | Receiver-side validation of peer hits: apply `ms.h` only when the sender is the known runner of that monster and within `AUTH.near`; clamp per-hit damage (and knock/slow fields) to a level-based bound; use the locally known monster level, not `h[10]`. `ms.d` and `mk`: same sender check | `js/online/authority.js` (`onMs`, `takeHits`, `takeDamage`, `onKill`); optional flag `?authstrict=0` to revert at runtime | receiver-only; honest runners satisfy the checks; old clients keep sending the same format | revert one file or flag | T-03-07 flips FAIL -> PASS; `tests/online_authority.mjs` + `online_sync.mjs` pass; two-page manual fight: monsters hit, bosses fall, loot and EXP unchanged; boss 'knights red' (pierce+boss) still lethal when the real runner sends it |
| B-03-B | Doc fix: CLAUDE.md "client is never the authority for EXP" -> "bounded by a server bucket" | `CLAUDE.md` | n/a | git revert | n/a |
| B-03-C | Staged live dungeon smoke (T-03-08) before dungeons are announced | none (Roy + 2 test accounts) | n/a | n/a | one reward row per member; `dungeon_log` shows the full sequence |
| B-03-D (optional) | Idempotent `dungeon_hit`: add `p_seq` default null; ignore `seq <= last_seq` | new migration `server/supabase/migrations/2026…_dungeon_hit_seq.sql`, `js/online/dungeons/instance.js` call, `make-setup.mjs` | additive; null seq = old behaviour | re-run old function body | extend `tests/dungeons_sql.mjs` with a replayed seq -> `took 0` |
| B-03-E (later, with player growth) | Server witness for spoofed hits: victim reports `ac_witness('hit_spoof', {from, amount})`; flags only, never bans (client flags never ban, `ban_policy.sql`) | migration + `js/online/vacwatch.js` sibling | additive | drop function | SQL test + flag appears in `/flags` |

Must NOT change: `js/skillrules.js` numbers (Roy 05.11), the shared cast gate, damage x0.8 rule, cooldown rules, campaign combat, `report_progress` buckets, Hercules.
`playtest2` (attack/dash speed) interacts with the cast gate: re-run `tests/skills_cd.mjs` there before merge.
Not recommended: server-authoritative combat, server-side cooldown enforcement, per-cast RPC (cost, latency, a rewrite with no server loop to put it in).
