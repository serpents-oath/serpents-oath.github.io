# Party dungeons: the boss's HP by the party's size

Branch `bosshp52` (from master `7c471e0`). Server: `server/supabase/migrations/20261201120000_dungeon_party_hp.sql` (standalone copy for Roy:
`upload-v41-sql/1-v41-setup.sql`). Page: `js/online/dungeons/rules.js` (`hpFactor`, `bossHpFor`), `data.js` (`hpSolo`), `instance.js`, `server.js`
(the stand-in). Numbers: `node tools/dungeon_scale.mjs [--md]`.

## The problem (from `rootbound_audit.md`)

A dungeon's boss HP is calibrated for a reference party of six at the TOP of the level range (HP = 6 x sustained DPS x 420 s). The same HP was
handed to one player at the BOTTOM of the range: Rootmaw alone at level 20 is about 2 hours of perfect uptime, and the server closes an instance
2 hours after it opened (`max_life_s` 7200). The Rootbound Delve (and the other four) could not be finished by a lone low-level player, though
"Enter alone" exists.

## The rule

`boss_hp = round(hp x factor(n))`, `n` = the roster's size when the instance OPENS (1 .. 6, the dungeon cap), and

    factor(n) = hpSolo ^ (1 - (n - 1) / (cap - 1))            factor(1) = hpSolo,  factor(6) = 1.0 (the calibrated boss)

`hpSolo` is each dungeon's own number (data.js `hpSolo`; SQL config `list.<id>.hp_solo`). The Overseer / Forge Warden / Gale Herald / Strategos /
Shade (the mini-boss) is scaled by the same ratio on the page (`miniHp x boss_hp / hp`), because a lone player at the floor needs 15+ minutes for
the unscaled one too (85,900 HP at 112 DPS). Adds and the waves are not HP-scaled (their HP is small and per-monster).

### How `hpSolo` was calculated

1. Sustained DPS of ONE player at the FLOOR of the range, `D1(L_min)`: the mean of warrior, archer, rogue and mage (the same four jobs, the
   same jobsim x rotation-engine pipeline, 1 BEU in hit points at `L_min` = weapon blow x StatPower, "on-level" gear x1.0, and the boss's own
   uptime for ONE player: telegraphs, burrows, transitions) = `tools/dungeon_calib.mjs` machinery, called from `tools/dungeon_scale.mjs soloDps()`.
2. Target: a lone player at the dungeon's lower level kills the keeper in about 14 minutes of real fighting (12-18 is the brief; 14 leaves the
   "ordinary gear" margin: with gear 20% weaker it is 17-18 min, still inside 18).
3. `hpSolo = 14 min x 60 x D1(L_min) / hp`, rounded: rootbound .12, kabeiroi .06, anemoi .065, helike .16, starfall .14. These are smaller than
   the .35 first imagined because the level ranges are wide: DPS grows with level (a level-60 player does 5.8x a level-40 one), so a
   floor-level lone player has much less than a sixth of a top-level party's damage.
4. The curve between solo and six is GEOMETRIC (each added member multiplies the HP by the same step), because each added member adds
   about the same share of damage; two to four players at the floor then take 9-19 minutes (the table), not more than one player alone.

### The table

Full HP is data.js `hp`; the reference DPS per player is `hp / (6 x 420)`. Times are fight-minutes at ordinary on-level gear, each member
of the party at the stated level (`@floor` = the dungeon's lower recommended level, `@top` = its upper).

starfall hp 2284871700 solo dps @150 389831.3 @200 1129615.8 factor for 15 min: 0.154 times at 13:41 9:30 9:08 10:01 11:46 14:28 solo@max 4:43
| dungeon (levels) | full HP | solo dps @floor | hpSolo | factor 1 / 2 / 3 / 4 / 5 / 6 | boss HP solo / duo / trio / quad / 5 / full |
|---|---|---|---|---|---|
| rootbound (20-30) | 801500 | 112 | 0.12 | 0.120 / 0.183 / 0.280 / 0.428 / 0.654 / 1.000 | 96180 / 146977 / 224601 / 343223 / 524493 / 801500 |
| kabeiroi (40-60) | 13885500 | 961 | 0.06 | 0.060 / 0.105 / 0.185 / 0.325 / 0.570 / 1.000 | 833130 / 1462455 / 2567156 / 4506320 / 7910278 / 13885500 |
| anemoi (80-100) | 269531600 | 20927 | 0.065 | 0.065 / 0.112 / 0.194 / 0.335 / 0.579 / 1.000 | 17519554 / 30264979 / 52282663 / 90318150 / 156024342 / 269531600 |
| helike (120-150) | 1334563500 | 260013 | 0.16 | 0.160 / 0.231 / 0.333 / 0.480 / 0.693 / 1.000 | 213530160 / 308059942 / 444438049 / 641190731 / 925045808 / 1334563500 |
| starfall (150-200) | 2284871700 | 389831 | 0.14 | 0.140 / 0.207 / 0.307 / 0.455 / 0.675 / 1.000 | 319882038 / 473984617 / 702325828 / 1040669995 / 1542010837 / 2284871700 |

| dungeon | solo @floor (min) | solo @floor, gear x.8 | solo @top | duo @floor | trio @floor | 4 @floor | 6 @floor | 6 @top (reference) | solo min_s (s) | full min_s (s) |
|---|---|---|---|---|---|---|---|---|---|---|
| rootbound | 14.3 | 17.9 | 5.2 | 10.9 | 10.8 | 12.4 | 18.7 | 6.8 | 76 | 105 |
| kabeiroi | 14.4 | 18.1 | 2.5 | 12.6 | 14.6 | 19.1 | 38.9 | 6.7 | 38 | 105 |
| anemoi | 14.0 | 17.4 | 2.7 | 12.1 | 13.7 | 17.7 | 34.9 | 6.7 | 41 | 105 |
| helike | 13.7 | 17.1 | 6.7 | 9.9 | 9.4 | 10.1 | 13.8 | 6.8 | 101 | 105 |
| starfall | 13.7 | 17.1 | 4.7 | 9.5 | 9.1 | 10.0 | 14.5 | 5.0 | 88 | 105 |


(`solo min_s` / `full min_s`: the server's shortest honest kill, `boss_hp / (n x rate)` with `rate = cap_mul x hp / (6 x 420)` of the FULL boss:
63-101 s for one, 105 s for six; the instance lives 7200 s.)

Reading it: solo at the floor 14 min in every dungeon (gear x.8: 17-18 min); a lone TOP-level player kills in 2.5-6.7 min (fast, but it is
one person's whole uptime against every telegraph, and the reward is the same); a full party at the top is the calibrated 5-7 min. A full
party at the FLOOR of dungeons 2 and 3 (39 and 35 min) is the weak-party result that the calibration already had (documented there, not tuned);
the scaling does not change it because factor(6) = 1.

## Compatibility and what is unchanged

* The page reads the boss's HP from the server's row (`view.boss_hp`, on every open / enter), not from data.js. On a server that has not run
  the migration the row is the full `hp`, so the page's Rootmaw has the full HP and the mini-boss the full `miniHp` (scale 1): nothing breaks.
* The page's stand-in server (`devDungeonServer`, dev start / tests / no connection) implements the same factor (`bossHpFor(d, roster)`).
* An instance already open when the SQL is run keeps its `boss_hp` (full): its plausibility numbers are identical to before. Only instances
  opened afterwards are scaled.
* The anti-cheat's plausibility rate (`dungeon_hit`: `rate = cap_mul x hp / (ref_party x target_s)`) is computed from the dungeon's FULL hp
  (config), NOT the instance's scaled `boss_hp`, otherwise a lone player's allowance would shrink with the HP. The `min_s` formula is
  `boss_hp / (n x rate)`, so it falls with the HP (solo: 63-101 s).
* Rewards (EXP, drachmas, loot, gear) are unchanged and do not depend on the party's size. A solo clear paying in full is intentional: it is
  harder in uptime (no one to share telegraphs with, every blow and every telegraph is hers).
* Not changed: the stages, the monsters' HP in the halls, the mechanic windows (they have their own solo rules), the arena, the bosses' scripts.

## Tests

`tests/dungeons_sql.mjs` (factor in SQL = JS for all dungeons and n, boss_hp of every opened instance, an old full-HP instance, min_s),
`dungeons23_sql.mjs`, `dungeons_deep_sql.mjs` (solo HP per dungeon, six = full), `dungeons_rules.mjs` (the stand-in by n for all 5 x 6, a
solo run at the floor with the reference DPS finishes in 12-18 game-minutes in every dungeon, gear x.8 under 25 min, plausibility rate),
`dungeons_flow.mjs` / `dungeons23_flow.mjs` / `dungeons_deep_flow.mjs` (the page's boss and mini-boss have the scaled HP; the solo run completes
at the honest solo floor).
