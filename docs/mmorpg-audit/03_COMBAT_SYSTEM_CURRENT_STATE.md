# 03 Combat System: CURRENT STATE

Audit B, 07.11.2026, branch `audit-b` (master `a14f652`). READ-ONLY. In flight and NOT audited: `playtest2` (changes dash/attack speed),
`netaudit`, `launcherupd`. Numbers below are master's at `a14f652`.

## 1. Headline

Combat is **client-simulated everywhere**. The server never sees a monster, a blow, a cooldown or a hit box. What the server does is
bound the *outcomes* (EXP, drachma, items, boss damage) with rate "buckets" and statistical anticheat checks. The one exception with a
true server-side state machine is the **party dungeon boss** (`dungeon_*` functions). PvP: NOT IMPLEMENTED (no PvP/duel code in `js/`; grep).
Campaign and online share the same combat code (`js/skills.js`, `js/skillrules.js`, `js/entities.js`); online adds job skills on top
(`js/online/jobskills.js`, `js/skillsv2/*`).

## 2. Damage flows

| Flow | Computed where | Evidence | Class |
|---|---|---|---|
| Basic melee/ranged/magic blow vs monster | striker's page: weapon, stats, buffs, level gate (`g.mdb.levelGate`) | `authority.js` `hurt()` l.329-345 | EXISTS, client-authoritative |
| Skill cast: requirements, mana, cooldown, gate, range, target | client: `castSkill` `js/skills.js:113`; `H.mp -= s.mana; H.cds[id] = s.cd` l.133; shared "gcd" gate = one basic blow `skills.js:111,124`; clock = game time (`dt`), not server time | `js/skillrules.js` (rules), `js/skills.js` | EXISTS, client-authoritative |
| Damage numbers of a skill | `js/skillcore.js` events (`strike`, `dotTick`, `hit`), budget in BEU per skill, `ruleDmg` x0.8 for non-ultimate attack skills | `skillrules.js` ATTACK_DMG_MUL | EXISTS |
| AoE target caps, radius, LoS | client (`skillcore.js`); tests assert caps hold (`tests/skills_combat.mjs`) | header of that test | EXISTS (client) |
| Monster blow vs player | monster's *runner* page decides vs a stand-in; victim page applies, with its own block/roll/armour/evasion | `authority.js` `takeHits` l.147-165, `entities.js` `Player.damage` l.574 | EXISTS; trust problem F-03-01 |
| Damage a remote striker did to a monster I run | received in `ms.d`, applied as a blow from that player | `authority.js` `onMs` l.414-420 | EXISTS; no sanity bound beyond array slice |
| Death/respawn of a player | client | `Player.damage`, `g.hero.hp` | EXISTS, client |
| Monster death, loot, EXP of a kill | killer's page; EXP later validated by `report_progress` bucket | `authority.js` `onKill` l.387; `netloot.js` | EXISTS |
| Remote skill visuals | cosmetic only: act `k` (id, direction, pose) on the position message; the receiver draws light, no hit detection | `realtime.js` `queueSkill` l.~340; `js/online/remotefx.js` | EXISTS (cosmetic, separated from combat data) |
| Buff timers | client; v2 buff bar `js/skillsv2/buffbar.js`, `buffs.js` | files exist | EXISTS |

## 3. What the server validates (live and repo agree on object existence)

Live read-only check (`pg_proc`, 07.11): `report_progress`, `ac_report_progress_inner`, `save_character_world`, `dungeon_hit`,
`dungeon_claim`, `dungeon_beat`, `rt_hello`, `hercules_attest`, `ac_witness` all exist, `SECURITY DEFINER`. (Function bodies were hashed, not diffed against the repo; byte-parity with the repo is NOT VERIFIED.)

### 3.1 `report_progress` (latest definition `20261120140000_quest_exp_low_boost.sql:41`, wraps `ac_report_progress_inner`)
- Client sends absolute `p_level`, `p_exp`, `p_play_seconds`, `p_drachma`, `p_drachma_base`, `p_session` (`js/online/progress.js` `snapshot()` l.~27). It is a **state report, not an event**: retrying it is idempotent by construction.
- Server: level never goes down; gain per report limited by a bucket `progress_rate(L) = 5*(10+6*min(300,L+20))` per second and a cap `progress_cap(L) = 5*need(L+20)` (x2 while an EXP potion is active, `exp_boosted()`); beyond that `PROGRESS_TOO_FAST`; beyond `exp_blatant_x` (10) x cap the report is refused and flagged `exp_blatant` (high, bans per default table). A 30-minute window flags `exp_rate`. Evidence: lines 30-100 of the migration above.
- Meaning: the client is authoritative for *what was killed*; the server only bounds *how much EXP per unit of time*. A modified client can farm at the bucket rate without detection by this function alone. The doc statement "client is never the authority for EXP" (CLAUDE.md, Database section) is therefore accurate only in the sense "bounded", see F-03-02.

### 3.2 `save_character_world` + `ac_check_save`
Items and quest state arrive as the whole saved world; `private.ac_check_save` (`20261110180000_anticheat_rules.sql:459`) flags item gains per window, unknown items, quest-item excess, over-level worn gear (ban), position jumps. Statistical. Not a combat check.

### 3.3 Party dungeon boss (the only server-side combat state)
`dungeon_open/enter/beat/boss/hit/leave/claim/ack/pending` (`20261124120000_party_dungeons.sql`). `dungeon_hit(p_char,p_inst,p_dmg)` (l.313): member check, `p_dmg` 0..1e8, **per-member credit bucket** at `rate = boss_hp/(ref_party*target_s)*cap_mul` per second with burst `burst_s`, a flag `dungeon_dps` when the over-claim exceeds a burst, and a **minimum fight time** (`min_s`) that holds the boss at `hp-1`. `dungeon_claim` is idempotent (`insert ... on conflict do nothing`, l.374) and `dungeon_ack` pays once (`acked_at`). Client side: `js/online/dungeons/instance.js:363` reports `B.mine` every `DG.hitS`; on error it adds it back (`.catch(() => { B.mine += n; })`).

## 4. Skills inventory (mapped)

Rules: `js/skillrules.js` (Roy 05.11: only Charge before L10; non-ultimate attack skills no cooldown, damage x0.8; buff/heal/summon/ult keep cooldown; castGap; one-basic-blow shared gate). Catalog and packs: `js/skillcat.js`, `js/skillpacks/*`, `js/skilldata/*`. Online jobs (Warrior STR/DEX, Archer DEX/STR, Rogue STR/DEX, Mage/Wizard INT/LUK per the migrations `jobs_core`, `jobs_archer`, `jobs_mage`, tiers 1-5 via `job_advance`): `js/online/jobskills.js`, `jobt1.js`, `js/skillsv2/*` (tree, runtime, net, buffs). Server side of the tree: `learn_job_skill`, `learn_v2_skill`, `respec_v2_skills`, `job_advance` (QUEST_NEEDED check) -> the server decides which skills are *owned*, not whether a cast is legal.
Cosmetic vs authoritative: FX and poses are `remotefx.js` / `skillsv2/buffvfx.js` (visual only); hit data lives in `skillcore.js` events.
I did not re-derive per-class skill tables (module 06 territory).

## 5. Idempotency, cooldown, time

- Skill requests: there is no request id and no server round trip per cast, so no idempotency problem exists on the cast itself. Remote replays are prevented by the act counter `n` (`avatars.js:175,248`).
- Cooldowns/mana: client game-time `dt` (capped 1/20 s in `main.js`); no server time. A tab throttled or a modified client can shorten them; effect bounded only by the EXP bucket.
- Report-type RPCs are state-based (`report_progress`, `save_character_world` with `p_rev`) or idempotent by key (`dungeon_claim`). `dungeon_hit` is NOT idempotent (additive), see F-03-04.

## 6. Existing tests found

`tests/skills_combat.mjs`, `skills_cd.mjs`, `skills_catalog.mjs`, `skills_shots.mjs`, `skillsv2_*.mjs`, `online_authority.mjs`, `dungeons*_sql.mjs`, `server_checks.mjs`, `online_progress.mjs`. What ran: see TEST_MATRIX.

## 7. Unknowns
- NOT MEASURED: input-to-feedback mean/p95, combat tick cost, authoritative confirmation latency (there is no confirmation round trip for normal combat).
- UNKNOWN: any live dungeon run: `private.dungeon_instances`, `dungeon_log`, `dungeon_rewards` all have 0 rows (live count 07.11), so the dungeon server path has no production traffic yet.
