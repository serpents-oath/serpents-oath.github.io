# 07 Items & Economy: SAFE ROADMAP

All items need Roy's approval; none is applied. Principle: do not change drop rates, rarity, or shop prices (design) as part of security fixes. Feature flags in `private.online_config`. Everything additive, backward compatible with current clients.

## Do NOT change
Drop rates and rarity tables (`js/drops.js`), the x1.5 online coin multiplier, trade UI/flow, bank slot rules (10), Companion economy, existing item ids. No marketplace/auction/mail without approval.

## Batch E1: observe before enforcing (no behaviour change)
Scope: new migration adds `private.econ_audit` (character, kind, delta, reason, at) and writes one row from `report_progress` (drachma delta applied and held), `bank_*`, `trade_confirm`; plus a weekly SELECT view for inflation indicators. Acceptance: row counts equal operations in T-I3/T-I10; `report_progress` latency unchanged (compare `tools/rpcbench.mjs`). Rollback: re-create the three functions from git, drop the table. Risk: low. This also yields the real honest-play maxima needed to size E2.

## Batch E2: persistent per-character item bucket instead of per-save burst (flagged rollout)
Scope: change `ac_check_save` so allowance = bucket credit that accumulates (like `character_progress`), default shadow mode (flag only, log would-be rejections) for two weeks, then enforce for unknown ids and over-allowance gains (cut to allowance, keep flag). Add a server minimum gap between saves (e.g. 5 s, soft: ignore, don't error). Risk: false positives for honest bursts (boss loot, dungeon rewards are covered by `admin_grants` claims). Acceptance: T-I8 shows cut; honest sim of 10 minutes of play (tests/online_progress.mjs style) triggers none. Rollback: set config key `item_enforce` false (default), or restore previous function body. Approval: Roy.

## Batch E3: right-size the EXP/drachma buckets using telemetry from E1
Scope: config-only change to `private.progress_rate/cap` and `drachma_rate/cap` multipliers once honest maxima are known; keep `exp_boosted` behaviour. Risk: gameplay feel (windfalls delayed = `drachma_held` already exists). Acceptance: replay of recorded honest sessions never held. Rollback: restore functions (2 lines). Approval: Roy.

## Batch E4: server-verified dungeon gear
Scope: `dungeon_ack` derives the gear id from stored `seed/grade/lv` or checks the client id against it. Rollback: previous function. Risk: medium (id format knowledge in SQL, see `ac_item_level`).

## Batch E5 (design, later): server-owned deliveries
Drops from raids/bosses and shop sales as RPCs that write the world under the row lock (as `trade_give` does). Large; only after E1-E3 and only with Roy's go-ahead. Unique item instance ids are a v2 migration with dual-write and a dry run on a sanitized copy.
