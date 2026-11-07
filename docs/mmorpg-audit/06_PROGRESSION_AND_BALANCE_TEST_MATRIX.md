# 06 Progression - TEST MATRIX

## A. Executed
| # | Check | Command / method | Result |
|---|---|---|---|
| A1 | Repo pacing sim (per-level table, exp curve, bosses, story pace, wall, past-100 ladder, online area levels) | `node tests/pacing_sim.mjs` | sections 1-6 print; section 7 "ONLINE LEVELS: 1 check(s) failed" - the single FAIL is the stale starting-island sample (see 04 F04-09); every shop-band check `ok` |
| A2 | Job stats math | `node tests/jobs_stats.mjs math` | PASS 31 / FAIL 0 |
| A3 | Quest EXP formulas and online levels | `node tests/quest_exp.mjs formula levels` | PASS 19 / FAIL 0 (sections `game` and `sql` NOT RUN: browser / Postgres) |
| A4 | Client `expFor` vs live `private.exp_curve` | SELECT `string_agg(need)` + node compare | PASS: md5 of `need` for levels 1..299 is identical on both sides (`a5539114d8bf42429aeb3486edf68c8f`, 299 rows) |
| A5 | Client job tiers vs live `tier_level`/`tier_primary`/`job_advance` | SELECT `pg_get_functiondef` | MATCH (FINDINGS F06-03) |
| A6 | Time-to-level simulation | throwaway node script importing `js/pacing.js`, `js/online/pacing.js`, `js/online/balance.js` | table in CURRENT_STATE section 3; assumptions stated; kill rate NOT MEASURED |
| A7 | Gear-requirement share of points | throwaway node | worst legendary 94.6% at L299 |

## B. Not run / blocked
| Check | Why | Steps |
|---|---|---|
| Stat/EXP/skill-point stability across disconnect and job promotion | needs docker Supabase or local Postgres: `node tests/online_progress.mjs`, `node tests/online_stats.mjs`, `node server/supabase/test/db.test.mjs` | BLOCKED (infrastructure; ports 54480+, one run at a time) |
| DPS / TTK by rarity on the real game | needs a browser run of `tests/online_balance.mjs hp` | NOT RUN |
| v2 skill tree prerequisite validity | `node tests/skillsv2_tree.mjs`, `skillsv2_stats.mjs` (flag off in prod) | NOT RUN |
| Real kills/hour per band | needs play data | steps: with F3 open, count `onEnemyKilled` events per 10 min on an on-level spot (add a temporary console counter in the browser console, not in the repo): `__g.onKill` is not exposed; use `let n=0; const o=__g.giveExp; __g.giveExp=(a,b)=>{n++; return o(a,b)}` then read `n` after 10 min |
| Real hours to level 10/30/100 | aggregate only, from `public.characters_level_time` (a function; not called - may expose per-character times) | ask Roy to run a SUM/percentile query himself or approve an anonymous aggregate |

## C. Proposed automated invariants (not added; need approval)
1. Test that compares `private.exp_curve` (via a SQL fixture) to `expFor` for 1..300 (the server test already compares `pacing` copy; extend).
2. Test that `LOW_BOOST` equals the value in `private.exp_level_boost` (static parse of the migration file).
3. Test that for all L: `primaryNeed(L,true)+weaponNeed(L,true) <= pointsTotal(L)` (feasibility) - holds today (max 94.6%).
4. Test that the set of tier levels in `balance.js` equals `private.tier_level` array parsed from `20261101120000_jobs_core.sql`.
5. Fix `pacing_sim.mjs` section 7 to skip `onIsle` samples.
