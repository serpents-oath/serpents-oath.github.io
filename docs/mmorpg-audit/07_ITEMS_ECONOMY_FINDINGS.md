# 07 Items & Economy: FINDINGS

Nothing was changed or exploited. "Safe repro" = disposable local Postgres only.

## Works well, keep as is
Trade/bank/skill purchases are transactional and rev-protected; untradeable list is server side; online drop rate is already cut to 1/15 of the campaign (Roy 27.10); admin items cannot be saved by normal players (`staff_strip` + `staff_item` flag); Companion economy is server-authoritative with a ledger and idempotent keys.

## I-01 (P0/High, CONFIRMED by arithmetic on live functions) EXP and drachma are client-reported and bounded only by generous token buckets
Live values (`private.progress_rate/cap`, `private.drachma_rate/cap`, SELECT):
| Level | EXP/s allowed | EXP burst cap | Drachma/s allowed | Drachma burst cap |
|---|---|---|---|---|
| 1 | 680 | 68,219 | 171.4 | 5,588 |
| 10 | 950 | 159,054 | 239.4 | 8,813 |
| 30 | 1,550 | 599,450 | 390.6 | 17,963 |
| 60 | 2,450 | 2,226,420 | 617.4 | 36,750 |
| 100 | 3,650 | 5,073,642 | 919.8 | 71,250 |
Summing `need/progress_rate` per level over `private.exp_curve`: a client that reports the maximum the server accepts reaches level 78 in 1 hour, 115 in 3 hours, level 60 in 0.4 h and level 300 in 15.3 h, against the design target `pacing.target_hours` = 3,300 h to 300 (online_config 'pacing'). This is a ceiling for a modified client, not an observed event; live shows no such flags (1 low flag in total). Reports within the bucket raise NO flag (flags fire only on `exp_rate` over ~2400*(10+6L) per 30 min = "alert", or `exp_blatant` > 10x cap = ban). Same for drachma: a purse delta within `dcredit` is applied silently. Because trade moves drachma between characters (`trade_confirm`), minted coins are transferable. Fix direction: tighten bucket to observed honest maximum x safety factor using real play telemetry (NOT MEASURED), or move EXP/drachma grants to server events (kills validated by the shared-monster owner). Approval: Roy (changes progression feel).

### I-02 (P0/High, CONFIRMED in code) Item inventory is client-authored; the per-save allowance renews on every save
`private.ac_check_save` (setup.sql:6864, 20261110180000_anticheat_rules.sql): gains per save are compared with `item_burst` (3,000) + `item_rate` (10/s) x seconds since the previous save (capped at 900 s). The allowance is not a bucket that stays used up: a save that arrives quickly gets the 3,000 burst again. The server has no limit on how often `save_character_world` may be called (the client's 15 s gap is only in `js/online/play.js`). Excess is only flagged: `item_rate` default "alert", ban only above 20x the allowance (live `online_config` 'anticheat' rules). Items of unknown id: `item_unknown` alert only. So a modified client can add on the order of thousands of units per save, sustained, without a ban; units can then go to the bank or to other accounts by trade. Weapons/gear: `kit_burst` 60 + 0.5/s; equip over level+5 is banned (`equip_level`). Live exploitation: NOT VERIFIED (not attempted). Safe repro: local Postgres, loop `save_character_world` with +3,000 of a potion each call and read flags. Fix direction: server-side save rate limit and a persistent per-character bucket (accumulates, does not refill per call), reject (not just flag) unknown ids; longer term server-owned item grants.

### I-03 (P1, CONFIRMED) No item instance identity or audit trail
Duplicates are indistinguishable; no history of who held what. Only partial trails: `private.trades` (state done kept 90 days, others 1 day), `companion.ledger`, `private.dungeon_log`, `admin_grants`. Game-side bank moves leave no row (doc 02 P-08). Requirement "unique item IDs, monotonic ownership, audit logs" is not met by design; it is a large change, so propose only the cheap part first (bank/trade audit log).

### I-04 (P1, CONFIRMED) Shop prices and sales are client logic
`js/shops.js` computes sell prices (`SELL`, `drachmaPrice`) and adds the coins locally. The server cannot compare a purse jump with a legitimate sale, so I-01's bucket is the only limit. A repeated-sale loop of a minted item (I-02) is the practical way to convert it to drachma at up to the bucket rate. Fix direction: same as I-01; optionally a server `shop_sell` RPC for the few high-value items.

### I-05 (P2, CONFIRMED) Dungeon gear id is chosen by the client at ack time
`dungeon_ack` (setup.sql:11269) checks only item level window, length and that gear was rolled; grade, slot and base are the client's choice. Item level is bounded (want-8..want+2) so impact is limited to picking the best slot/base of that level. Fix direction: store the rolled seed and make the server derive/verify the id (`gear.seed` is already returned by `dg_roll_loot`).

### I-06 (P2, CONFIRMED) Ground loot is claimed peer-to-peer
`netloot.js`: pickup claims resolved between pages (hold 0.45 s, earliest claim wins). A modified client can claim all loot in range instantly or ignore the 15 s owner window; consequence is item stealing between players and nothing the server can see. Reference: audit-b netaudit docs for the transport; fix direction belongs to the combat/loot-authority design.

### I-07 (P3, CONFIRMED) `trade_confirm` housekeeping runs a DELETE on every call
`delete from private.trades where (state <> 'done' and created_at < now() - interval '1 day') or created_at < now() - interval '90 days'` (setup.sql:3328). Fine at today's size (0 rows), moves to a scheduled job if trades grow.

### I-08 (P3, NOT VERIFIED) Loot rarity output
Constants are in `js/drops.js:19-46`. A simulation harness for rarity needs the whole browser module graph (importing `js/drops.js` in Node fails on `location`/`document`), so rarity output was NOT MEASURED. Steps: T-I7.

## Currency inflation indicators
Cannot be measured: live economy has 5 characters and no trades. Proposed indicators: total drachma in `characters` + vault, p95 purse per level band, drachma/hour from `private.character_progress` deltas, count of `drachma_held` flags.
