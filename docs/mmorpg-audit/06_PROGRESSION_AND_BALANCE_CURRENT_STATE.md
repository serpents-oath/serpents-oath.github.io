# 06 Progression, jobs, skills, balance - CURRENT STATE

Audited: master a14f652, live DB project `exyixhjorhrzunnrxqjs` through SELECT only (no write, no key or user row printed; the `anticheat` config row holds GM e-mail addresses and was NOT copied here). In flight and not re-audited: playtest2 (dash, attack speed, EXP 1.2 below level 10), isle2, jobtrailers.

## 1. Subsystem map (EXISTS / PARTIAL / PLANNED / UNKNOWN)

| Subsystem | Class | Owner of the authoritative value | Evidence |
|---|---|---|---|
| EXP curve 1..300 | EXISTS | server table `private.exp_curve` (300 rows) and client `expFor` (same numbers) | `js/pacing.js:25-30`; SELECT md5(string_agg(need)) compared with node: all levels 1..299 identical |
| Kill EXP | EXISTS | client formula, server checks plausibility only | `killExp(L) = 10 + 6L` (`pacing.js:26`) x `EXP_RATE .7` (`main.js:471`) x gear bonus x potion x boost |
| Low-level EXP boost x1.5 up to L10 | EXISTS (about to change: playtest2 -> 1.2) | client `expBoost` (`pacing.js:50`) AND server `private.exp_level_boost(p_level)` = `case when level <= 10 then 1.5 else 1` (live SELECT) | see F06-02 |
| Quest EXP | EXISTS | `questExp(L, effort) = effort x (expFor(L) + 40 x killExp(L))` x1.5 online (`quests.js:1054`); quest level = giver's area level (`online/questlevels.js`), takeable up to 3 levels under | `tests/quest_exp.mjs` 19 passed |
| Max level | EXISTS | 300 both sides (`add_exp` live, `balance.js MAX_LEVEL`) | live `add_exp`: `least(300, ...)` |
| Stat points | EXISTS | 8 per level beyond L1: client `pointsTotal`, server `private.stat_points_total` = `8*(L-1)` | live SELECT, `balance.js:131` |
| Stat allocation | EXISTS | `allocate_stats` RPC: keys validated, no decrease (`ALLOC_DECREASE`), sum <= points (`ALLOC_OVER`), each <= 100000, optimistic `rev` | live `pg_get_functiondef` |
| Respec | EXISTS (only via Water of Lethe) | `characters.lethe`, `claim_quest_lethe` | `stats.js:22,69`; live function list; not exercised |
| Stat effects / caps | EXISTS | `balance.js STATS`, `statEffect(key, eff, n)` capped per effect (`statBonus`) | `balance.js:42,141` |
| Gear stat requirements (online) | EXISTS | client only: `primaryNeed = 5 x (n-10)` (legendary x1.25), `weaponNeed = ceil(1.2 n)` (legendary 1.5) | `balance.js:89-107`; PROGRESSION.md; server checks only item level (anticheat `equip_level`) |
| Jobs / tiers | EXISTS | client `TIER_LEVEL = [0,10,40,80,150,200]`, `ADVANCE_PRIMARY = [0,0,120,250,450,600]`, `SECOND_OATH_LEVEL = 30`; server `private.tier_level` = `[10,40,80,150,200]`, `private.tier_primary` = `[0,120,250,450,600]`, `job_advance` requires level + primary stat + quest, max 5 tiers, at most 2 held jobs | `balance.js:65-67`; live SELECTs; MATCH |
| Dual job | EXISTS | second oath from best level >= 30, new job starts at 30 / tier 1 / empty alloc, `JOBS_FULL` at 2 | live `job_advance` |
| Mage path | EXISTS | tier 2 requires `hecate` or `asclepius` | live `job_advance` |
| Skill catalog v2 (226 skills: warrior 49, rogue 49, archer 49, wizard 79 = damage 35 + support 35 + 9 common) | PARTIAL | flag `skillsV2On` OFF by default; tiers unlock 10-40, 40-74, 80-138, 150-191, 200-290; 4 ultimates per class | `Documentation/skills-v2/catalog.json` (node count); `main.js:110`; `Documentation/skills-v2/MIGRATION.md` |
| Skills in play today | EXISTS | `js/online/jobskills.js`, `jobt1data.js` tier curves; standing rules `skillrules.js` (Charge only before L10, non-ult no cooldown with x0.8 damage, ult/buff/heal cooldowns kept) | CLAUDE.md; `skillrules.js:10-44` |
| Story/tutorial skills | EXISTS | Charge and Call Mount / Switch Main kept online (CLAUDE.md rule) | CLAUDE.md |
| Gear grades, set bonuses, wings | EXISTS (not deep-audited) | `progress.js` grades normal/epic/legendary; item levels 1..100 shop cap `SHOP_MAX_LEVEL 100`, above that drops/bosses/quests | `online/pacing.js:36-37` |
| Skill / stat point refund + migration | PARTIAL | stats: Lethe only; skills v2 points: `respec_v2_skills` function exists live; migration doc exists but flag is off | live function list; `MIGRATION.md` |
| Online pacing targets | PLANNED (as numbers) | `online/pacing.js BANDS` = 3,300 h to L300 and server copy `private.online_config` key `pacing` (identical bands, SELECT) - "the online EXP curve that meets the targets is a later phase" | `pacing_sim.txt` section 7 text; `online/pacing.js:1-12` |

## 2. Core formulas (client, read from code)

- `heroStats(L)`: maxHp 100 + 18 (L-1), maxMp 50 + 8 (L-1), power 1 + .06 (L-1), guard min(.45, .016 (L-1)) (`pacing.js:15`).
- Monster HP `base.hp x monsterHpMul(L) x 1.15 x 1.1 x WILD_HP 1.1 (x elite 1.65)`, damage tracks hero effective health; online x1.5 HP (`online/mobs.js HP_MUL`). Hits to kill a regular with an on-level Normal weapon stay 5.1 at every level 1..300; blows to fall 6.0 (`pacing_sim` output, ok).
- `expFor(L)` = `60 L^1.55 (1 + (L/22)^1.5)` up to `LVL_KNEE` (100), then proportional to `(10+6L)`; from level 100 a level costs about 1,455 on-level kills (without EXP_RATE) (`pacing.js:25-29`, sim section 2).
- Level difference rules (`mlevels.js`): damage multiplier `1 + .05 (P - M)`, forced MISS when player is 20+ levels under the monster.
- Under-level monsters hit harder: `underLevelMul = 1 + .06 (M - P)` (`pacing.js`).

## 3. Throwaway simulation (script kept in /tmp, deleted; formulas imported from the real modules)

Hours to reach level, ON-LEVEL NORMAL KILLS ONLY (no quests, elites, night, party, EXP potion), with `EXP_RATE .7` and boost x1.5 to L10. Kill rates are ASSUMPTIONS (the repo's own sim uses 300/h; real rate is NOT MEASURED, see TEST_MATRIX):

| Level | Online target `online/pacing.js` | 150 kills/h | 300 kills/h | 450 kills/h | 300/h with boost x1.2 |
|---|---|---|---|---|---|
| 10 | 3.0 h | 1.2 | 0.6 | 0.4 | 0.7 |
| 30 | 33 h | 18.2 | 9.1 | 6.1 | 9.3 |
| 60 | 153 h | 107.0 | 53.5 | 35.7 | 53.7 |
| 100 | 503 h | 439.5 | 219.7 | 146.5 | 219.9 |
| 150 | 1,103 h | 1,070 | 535 | 357 | 535 |
| 200 | 1,803 h | 1,701 | 850 | 567 | 851 |
| 250 | 2,553 h | 2,331 | 1,166 | 777 | 1,166 |
| 300 | 3,300 h | 2,962 | 1,481 | 987 | 1,481 |

Kills needed per level (boost 1.5): L1 4, L2 8, L5 20, L10 38, L11 64, L20 128, L50 527, L100 and above 1,892. With boost 1.2: L1 5, L5 24, L10 48. Quest EXP at default effort, online x1.5: L1 473, L10 3,767, L50 85,442, L100 561,564. The repo's own sim (`tests/pacing_sim.mjs`, 300 kills/h, no EXP_RATE in its hours) prints 169 h to L100 and 1,139 h to L300.

Stat gates (computed from `balance.js`): tier promotion primary-stat need is 38-40% of all points at the tier's level (120 of 312 at L40, 250 of 632 at L80, 450 of 1192 at L150, 600 of 1592 at L200). To WEAR an item of item level equal to the character's level: normal needs primary+secondary = 62-76% of all points at the worst level; a legendary needs 61% at L20, 83% at L50, 90% at L100, 95% at L300 (worst 94.6% at L299).

## 4. Live DB facts used (SELECT only)
`private.tier_level`, `private.tier_primary`, `private.job_primary`, `private.exp_level_boost`, `private.stat_points_total`, `public.job_advance`, `public.allocate_stats`, `private.add_exp`, table `private.exp_curve` (300 rows, level 1..300), `private.online_config` keys `pacing`, `start`, `start_isle` (min_level 8), `dungeons`. `public.characters` holds 5 rows with a maximum level of 300 (COUNT and MAX only; no row, owner or name was read).

## 5. Risks to other systems
Campaign: formulas shared (`pacing.js` is campaign code; online reuses). Do not edit `expFor`/`killExp` for online tuning without a branch on `isOnline()`, otherwise the campaign changes. Launcher: none. Hercules: server anticheat `exp_rate*` thresholds are computed from client-reported kill EXP. Character saves: stat allocation is monotone (no decrease), so any "refund" needs a new function.
