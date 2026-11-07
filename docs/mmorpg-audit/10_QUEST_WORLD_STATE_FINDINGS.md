# 10 Quest & World State: FINDINGS

Nothing changed. Story content and flags untouched.

## Works well, keep
Character-local ownership of quest state; dungeon reward idempotency (PK on instance+character); start-island boat is atomic and idempotent; job oath/tier/lesson gates exist on the server at all (a better position than most beta games); quest EXP goes through the same bucket as kills; quest items are untradeable and personal.

## Q-01 (Medium, CONFIRMED) Server-side quest gates trust the client-saved world
`job_advance` and `learn_job_skill` ask `job_quest_passed` / `quest_done` about `characters.world.quests`, which `save_character_world` stores as sent (it only strips a list of other keys). A modified client can write `quests.done` containing the gate quest, then request the job promotion or skill (still needs level, stat points, drachma, tier, rev). This turns "quest needed" into advice. Impact: progression shortcut, not currency. Fix direction (additive): record the pass server-side when the quest is completed through an RPC (`quest_complete(p_char, p_quest, p_rev)` with sanity checks on level/time) and let the gates read that table; keep the world read as a fallback during a transition. Approval needed (gameplay and schema).

## Q-02 (Low/Medium, CONFIRMED) `claim_quest_lethe` does not check the quest was done
Only checks: signed-in, own character, rev, has an active job, not already claimed for that quest id (only `q_four_paths` accepted). Any such character can take the lethe water once without the quest (+1 lethe, cap 1000). Safe repro: local Postgres. Small fix: require `private.quest_done(cur.world, p_quest)` (weak while Q-01 stands) or a server-recorded pass.

## Q-03 (Low, CONFIRMED) Any signed-in client can declare any cave monster dead for everyone for a cycle
`cave_kills_add` checks cycle window, indices 0..399 and <= 64 per call, nothing about who or where, no per-account rate limit. Effect: the cave looks emptied for all players of that 15-minute cycle (griefing, no reward). Source comment says "a false report only empties a cave for one cycle". Fix direction: per-account call cap (e.g. 12 per minute) and require the account to be in the `world` presence in the cave's zone (zone known from `social_presence`).

## Q-04 (Medium, CONFIRMED by design) No server record of quest completion, so rewards cannot be proven idempotent
Reward idempotency online is: the quest id enters `quests.done` once in the page, the reward is applied then. Duplicate protection across two windows is by `rev` (STALE_REV stops the second). A modified client can re-run a quest reward by editing its world (items bounded by doc 07 I-02, EXP/coins by the bucket). There is no ledger of "quest X completed by character Y at T". Consequence is consistent with doc 07: bounded, not impossible. Fix direction: `private.quest_log` written by the gate RPC from Q-01.

## Q-05 (Low, CONFIRMED) Up to ~15 s of quest progress can be lost on a crash
Because saves are throttled to 15 s. The `pagehide` keepalive covers normal closes. No fix proposed (trade-off with write volume); audit-b's reconnect doc covers resilience.

## Q-06 (Info, CONFIRMED) No party-shared quest objectives or shared quest rewards
A party kill counts for the striker's quests only; parties do not share objectives. Roy's rule "If a party kills a target, reward eligibility must follow explicit contribution/presence rules" is explicit only for dungeons (heartbeat + eligible flag) and boss EXP (everyone who hurt it). Normal-monster party credit: NOT VERIFIED (client rule in `js/online/authority.js` `mk`), decide a written rule before changing anything.

## Q-07 (Info) Spoilers in player-facing debug UI
Not audited in depth. `__g` console object and URL params (`stage=`, `place=`) exist for developers (CLAUDE.md); whether they are reachable in the packaged launcher build is audit-b's launcher scope. NOT VERIFIED.

## Not verified
Authored branches, dialogue sequences and Val/Roye/Prometheus/Deucalion story integrity were not traversed (no play session); character migration (`v2_legacy_map`, `v2_backfill_skipped` tables exist for the skills-v2 migration, not reviewed for quests); NPC dialogue interrupted by disconnect (client scene, no server state).
