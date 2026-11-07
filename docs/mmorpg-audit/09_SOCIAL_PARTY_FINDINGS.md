# 09 Social & Party: FINDINGS

No change made. Severity as in other docs.

## Works well, keep
Server-validated invitations with expiry, capacity and race handling (advisory locks, unique partial indexes); one active party/guild per character enforced by the database; leader checks on kick/promote; deterministic healing; invites cannot be forged or answered by a non-recipient; chat is server-published with the speaker's own name, masking, rate limit and mutes; party/dungeon topics need membership.

## C-01 (Medium, CONFIRMED) No ignore/block and no way to report a player in game
Anyone can whisper, friend-request, party-invite or guild-invite any character by name (`private.char_named`), limited only by `chat_take` (5/8 s, 20/min) and 20 pending invites per sender. A harassed player cannot stop it, and GMs have no in-game mute command (`staff_command` has tp/summon/goto/kill only; mutes are set by anticheat or SQL). For a beta of 4 accounts this is acceptable; before an open launch it is the first social gap. Additive fix: `private.social_block(blocker_char, blocked_char)` + checks inside the 4 invite functions and `whisper`/`chat_send` delivery, plus `report_player` writing a row for GMs.

## C-02 (Medium, CONFIRMED) EXP and loot split are not explicit rules
No code distributes EXP among party members; each player earns from what they themselves hit (`authority.js`: "A boss's EXP goes to everyone who hurt it"). Ground loot window of 15 s for killer plus the killer's party is decided and claimed on the pages (`netloot.js`), with no server record. Consequence: no AFK-abuse protection is needed for a split that does not exist, but there is also no reward for grouping other than the window and dungeons; "resistant to duplicate claims" cannot be shown for ground loot. Dungeon rewards are the exception: server rolled, once per eligible member, with a heartbeat requirement (`dungeon_beat`, `last_beat`, `grace_s` 120).

## C-03 (Low, CONFIRMED) A disconnected party leader keeps leadership
`party_heal` only reacts to deleted characters. A leader who is offline for hours blocks invites/kicks; members must leave and rebuild. Safe fix: if the leader's `is_online` is false for more than N minutes, `party_heal` promotes the next member (config key, default off). Test T-C4.

## C-04 (Low, CONFIRMED) Stale party zone/HP shown for offline members
`social_state` returns a member's last `zone` from `social_presence` and `characters.hp` (HP is not saved from play, so it is the creation value) even when offline. Cosmetic; the client uses Realtime for live HP. No fix needed now.

## C-05 (Low, CONFIRMED) Social rows have no foreign keys; orphans remain after deleting a character
Documented design (migration header). Live: 1 orphan `party_members`, 1 `social_presence`. Healing is lazy and fine for gameplay; `friends` rows referencing deleted characters are filtered by joins. Add a periodic cleanup only if the table grows.

## C-06 (Low, CONFIRMED) Name enumeration through social calls
`NO_SUCH_NAME` vs success tells whether a character name exists (names are public in the world anyway: leaderboard, chat). No account data is leaked (character names only, not usernames).

## C-07 (Low, NOT MEASURED) Presence/social egress
`social_state` also writes presence on each call and returns the full guild list; known K12 (proposal exists, needs a migration). Measure with `tools/rpcbench.mjs` at 50/200 simulated users on a disposable project.

## C-08 (Info) Chat translation sends chat text to a third-party service
Opt-in per speaker/reader (`private.tr_wanted`), monthly budget in `tr_cfg`, text taken from the server copy, never from the request. Privacy notice wording is Roy's call (`js/online/legal.js`; I did not touch it).

## Not verified
Message ordering under load (Realtime does not guarantee global order; chat messages carry `at` server ms); spam flood behaviour with many accounts; keyboard/gamepad navigation of party UI (audit-c UI doc); behaviour when a party member is in a dungeon instance (covered by `tests/dungeons*_flow.mjs`, not run).
