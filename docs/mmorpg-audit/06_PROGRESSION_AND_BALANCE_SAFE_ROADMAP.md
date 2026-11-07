# 06 Progression - SAFE ROADMAP

Nothing is applied without Roy's approval. Balance changes are explicit config deltas with simulation evidence; no character is reset; no skill is rewritten implicitly.

## Do NOT change
`private.exp_curve` / `expFor` pair (they agree today; change both or neither), tier tables, `allocate_stats` no-decrease rule, `job_advance` checks, the level-difference damage rules, the campaign's `pacing.js` behaviour (online reuses the file).

## Batches
| Batch | Scope | Risk | Rollback | Acceptance |
|---|---|---|---|---|
| P0 | Measure real kills/hour and hours per band (steps in TEST_MATRIX B), 1 evening of play by Roy or a test account | none | n/a | numbers to replace the 300/h assumption |
| P1 | Add the invariant tests of TEST_MATRIX C (tests only; exp_curve md5, boost parity, tier parity, gate feasibility; fix stale island check) | none to game | delete test files | tests green on master |
| P2 | Decide F06-01: either keep the current (faster than the 3,300 h plan) curve, or add an ONLINE-ONLY multiplier layer (`isOnline()` branch in a new `online/` module, e.g. an `ONLINE_EXP_MUL` applied in `giveExp` next to `EXP_RATE`) with a matching change of `private.exp_curve` in a NEW additive migration written for Roy to run; the delta table comes from the P0 data | medium-high: touches EXP of every online character, server plausibility checks | multiplier back to 1; migration is a re-runnable `create or replace`/`update` of the curve rows; keep a copy of the old 300 numbers | for any chosen target, the simulation hits the target hours +-10% at 150/300/450 kills/h; existing characters keep level and EXP (only future need changes), `report_progress` accepts all existing rows |
| P3 | F06-04: show in the stats window how many free points remain after meeting a chosen item's needs (UI text only) OR cap legendary multiplier at x1.1 | text: none; cap: gameplay | revert | owner approval for the cap; text only needs review |
| P4 | F06-02: when playtest2 lands, ship the matching migration that sets `private.exp_level_boost` to 1.2 (additive `create or replace function`), written as a file for Roy to run | low | re-run old function body | client LOW_BOOST == server value, static test from P1 |
| P5 | F06-05: optional server check of gear stat requirements (needs server to know item stat needs; larger work) | high | feature flag server side | not recommended now; item-level rule already bans blatant cases |

## Needs Roy's decision
1. Is the current online leveling speed (about 45% of the 3,300 h plan on paper) intended for the beta? If yes, change the documented target instead of the game.
2. Legendary requirement ceiling (F06-04): keep the "all points into two stats" feeling, or relax.
3. Whether skills v2 (226 skills) should replace the current job skills (MIGRATION.md exists, flag off): a permanent design change, not part of this audit.
