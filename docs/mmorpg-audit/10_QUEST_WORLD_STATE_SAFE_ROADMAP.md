# 10 Quest & World State: SAFE ROADMAP

Do NOT reset, rewrite or re-order story flags, dialogue, or authored branches; do not touch `js/story.js`, quest definitions or the tutorial. Any change must be additive and behind a config key.

## Batch Q-A: server record of quest completion (shadow first)
Scope: table `private.quest_done_log(character_id, quest_id, at, level)`; RPC `quest_note(p_char, p_quest)` called by the page when `Quests.complete` runs (best effort, errors ignored); the server only records and checks that the quest id exists in a config list and the level is plausible. Nothing reads it yet. Acceptance: row per completion in a play test (`tests/quest_ui.mjs` style); no change to save format. Rollback: stop calling from the page; drop table. Risk: low.

## Batch Q-B: gates read the log, world is fallback
After Q-A has data for two weeks: `job_quest_passed` and `quest_done` accept the log OR the world (OR keeps today's behaviour). Later, Roy may choose log-only for new characters. Rollback: restore the two functions. Approval: Roy.

## Batch Q-C: require quest for lethe claim
`claim_quest_lethe` calls `quest_done` (world or log). Rollback: previous body. Tiny.

## Batch Q-D: cave kill report limits
Per-account rate cap in `cave_kills_add`; optional zone check. Rollback: previous body. Risk: low; test with two pages in a cave (`tests/online_caves.mjs`).

## Batch Q-E: written party credit rule (no code)
Roy decides contribution/presence rule for party kills, then a test pair is written before any implementation.
