# 03 Combat System: FINDINGS

Status words: CONFIRMED = read in source/DB end to end; NOT exploited or tested live. Fix proposals are in SAFE_ROADMAP and need Roy's approval.

## What works and must stay
- INFO: cosmetic FX separated from hit data (`remotefx.js` draws only; hit data in `skillcore.js`). Keep.
- INFO: Roy's standing combat rules are in one place with tests (`js/skillrules.js`, `tests/skills_cd.mjs`). Do not rebalance without measurement and approval.
- INFO: EXP/level reporting is state-based and idempotent (`js/online/progress.js`, `report_progress`): a retried report cannot double-pay; refusals are answered, not thrown (`refused`).
- INFO: dungeon rewards: claim idempotent (`on conflict do nothing`), ack pays once, minimum fight time and per-member DPS bucket exist (`20261124120000_party_dungeons.sql:313-420`). 74 of 75 local checks pass (see TEST_MATRIX; the one FAIL is a load-timing artefact).

## F-03-01 HIGH, CONFIRMED (source), exploitation NOT TESTED: any signed peer can hit or kill other players
Chain: `onZoneEvent` (`js/online/realtime.js:433`) only verifies the signature of the sender, who may be ANY registered session (RLS lets everyone write any `zone:<id>`, F-01-02). `authority.js` `onMs` (l.414-420) hands `p.h` to `takeHits` (l.147). `takeHits` accepts an entry when its first field equals MY character id, with amount `min(h[2], 1e7)` times `underLevelMul(h[10])` where `h[10]` (the monster level) is taken from the message, and flags `pierce|boss` (`h[5] & 2` and `& 4`) that (a) bypass block and (b) raise the damage to at least `maxHp+40` (l.157-158). It does not check that the sender runs monster `h[1]`, that the monster exists, or that the sender is anywhere near me. `Player.damage` (`js/entities.js:574`) applies `amount` after my own guard/ward/items only; nothing caps damage to a fraction of max HP.
Impact: a modified client can kill any player in the same or neighbouring cell with one message, repeatedly (griefing). Death penalties are client-side so the harm is time/progress loss and trust. There is no PvP feature, so this is purely an exploit surface of the peer-trust design.
Also exposed by the same trust: `p.d` (damage to monsters I run, l.419) and `mk` kill lists (`onKill` l.387; naming `by = me` makes my page treat the kill as mine) from any peer.
Mitigations (smallest first; need approval): (1) receiver-side: apply `h` only if `from` is the current runner of monster `h[1]` as known locally (`byNet` plus the owner this page last heard sending that monster) and within `AUTH.near` of me; clamp per-entry damage to a multiple of a monster-level formula (`killExp`-style table already in `pacing.js`) instead of 1e7; ignore `h[10]` and use the locally known monster level. (2) server-side accountability: log/flag from the victim (`ac_witness` kind `hit_spoof`) - schema change, later.
Backward compatibility: receiver-side only; honest runners always satisfy (1).

## F-03-02 MEDIUM, CONFIRMED: EXP/kill progress is bounded, not verified
The server cannot know a monster died. `report_progress` caps gain per time (bucket) and flags extreme/sustained rates (`exp_blatant`, `exp_rate`, `20261120140000_quest_exp_low_boost.sql`, `20261110180000_anticheat_rules.sql`). A modified client with edited damage/cooldown can progress at up to the bucket rate unflagged (rate is calibrated at `exp_rate_kills = 2400` on-level kills per 30 min). This is a designed trade-off (documented in the migration headers) and is acceptable for a 5-character beta; the risk grows with the player count. CLAUDE.md's "the client is never the authority for EXP" should read "bounded by a server bucket". Documentation fix only; no code.

## F-03-03 MEDIUM, CONFIRMED: cooldowns, mana, cast gate, range, line of sight, skill unlocks per cast are client-only
`castSkill` (`js/skills.js:113-133`) uses game time and local `H.cds`. The server decides only which skills a character *owns* (`learn_job_skill`, `learn_v2_skill`, `job_advance`), never whether a cast is legal. The module's invariant "validate range, target existence, visibility, status, resource costs and cooldown using server time" is NOT MET and cannot be met without a server simulation (the project has none). Recommendation: do not try; keep statistical bounds (F-03-02) and fix F-03-01.

## F-03-04 LOW, CONFIRMED: `dungeon_hit` is additive, not idempotent
A report whose HTTP response is lost (15 s client timeout, `client.js:49`) but which the server committed is added back to `B.mine` and re-sent (`instance.js:363`). The member's credit bucket bounds the damage, so a double count can only consume allowance, never exceed `rate * time`; it can mis-attribute `dmg` between members. Mitigation (optional): client sends a monotonically increasing `p_seq`; server ignores `seq <= last_seq` (additive column, migration). Not needed for safety.

## F-03-05 MEDIUM, NOT VERIFIED LIVE: the only server-validated combat path has never run in production
Live counts 07.11 (read-only SELECT): `dungeon_instances` 0, `dungeon_log` 0, `dungeon_rewards` 0. Everything above about dungeons is proven only by local-Postgres tests and code reading. Risk: first real party may expose timing issues (see the one load-sensitive local test). Mitigation: a staged first run by Roy with two test accounts before announcing dungeons (T-03-08).

## F-03-06 LOW, CONFIRMED: `takeHits` knock-back/slow fields are also message-controlled
`h[6],h[7]` (knock) and `h[8],h[9]` (slow) are applied after a landed hit (l.160-161) with no clamp; a spoofed hit can fling a player. Covered by the same fix as F-03-01 (clamp), listed separately because it also works for non-lethal hits.

## F-03-07 INFO: attack speed / dash speed changes
`playtest2` is changing dash/attack speed. The shared cast gate is derived from attack speed (`skillrules.js` `attackInterval`, `skills.js:111`): any change there moves skill rate for every class. Re-run `tests/skills_cd.mjs` on that branch before merge. Nothing audited here depends on the old values.

## Cross-check: what is NOT a combat problem
- Skill replay on remote screens: counter `n` prevents double play. Cosmetic skill packets cannot cause damage (no hit detection on the receiving side).
- `report_progress` retries: safe.
