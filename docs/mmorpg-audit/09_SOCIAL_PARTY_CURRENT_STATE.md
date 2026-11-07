# 09 Parties, Friends, Chat & Guilds: CURRENT STATE

Master a14f652; live SELECTs. Social is largely BUILT (not just planned). Tags: EXISTS / PARTIAL / PLANNED.

## 1. Inventory
| Feature | Status | Where (authority) |
|---|---|---|
| Friends (mutual, via request) | EXISTS, max 100 (`social` config), request valid 7 days | `friend_add`, `invite_answer`, `friend_remove`; table `public.friends` (two rows per pair, soft `removed_at`) |
| Online presence | EXISTS | `social_presence` written by `social_state` every ~20 s per player; online = seen < 90 s (`online_s`); Realtime `world` presence separately (signed) |
| Party | EXISTS, up to 8, leader, invites expire 5 min | `party_invite`, `invite_answer`, `party_leave/kick/promote/disband`, `private.party_heal`; one active party per character by unique partial index `party_members_one_active` |
| Guild | EXISTS (fee 500 drachma, max 100, ranks leader/officer/member, emblem PNG <= 41,000 bytes) | `guild_create/invite/kick/leave/set_rank/promote_leader/disband`, `set_guild_emblem`, `guild_faces`, `rt_guilds`; invites valid 7 days |
| Global/zone chat | EXISTS | `chat_send` (channels `global`, `zone:<id>`), server masks profanity (en/es/he), rate 5 per 8 s and 20/min, optional translation (`chat-translate` edge function) |
| Private chat (whisper) | EXISTS | `whisper(p_to_name, text, tag)` to `player:<id>`; trade tag |
| Party chat/frame/map | EXISTS client | `js/online/social/partyframe.js`, `partymap.js`, Realtime topic `party:<uuid>` (policy `rt_in_party`) |
| Ignore / block | PLANNED/absent (no function, table or UI string found) | grep of js/online/chat.js, social/*.js, playermenu.js; function inventory |
| Report player / moderation tools | PARTIAL: only bug reports (`submit_bug_report`), anticheat mutes and word list; no in-game report or GM mute command (`staff_command` kinds: tp, summon, goto, kill) | live function list |
| Party EXP split | ABSENT as a rule: no server or client function shares EXP among party members (grep "split|share" in js/online and SQL found only stat-split). Boss EXP goes to everyone who hurt it (authority.js header). Normal-monster EXP rule for party members: NOT VERIFIED | `js/online/authority.js` |
| Party loot | PARTIAL: killer's loot with a 15 s owner window for killer + killer's party, then free for all (`LOOT.own`); dungeon rewards per eligible member (server) | `js/online/netloot.js`, `dungeon_claim` |
| Dungeon party membership | EXISTS server-side (`dungeon_enter/open/leave/beat/hit/boss/claim`, `private.dungeon_members`) | doc 10/07 |
| Guild expansion points | the tables/ranks/log exist; no guild bank, quests, chat channel | `private.social_log` |

## 2. Authority and state transitions
* All social state is server-side in `public.*` tables with RLS "no api access"; clients use SECURITY DEFINER RPCs that start with `private.my_char(p_char)` (must be the caller's own character). Other players are addressed by character NAME (`private.char_named`).
* Invitations are server rows (`social_invites`: kind, from_id, to_id, ref_id, `expires_at`, answer). `invite_answer` requires `to_id = my character` and `answered_at is null`, locks the row, re-checks the inviter still exists, party/guild still valid and capacity, and uses advisory locks so two accepts make one party. Forgery: an invite id cannot be created by a client; accepting someone else's invite returns INVITE_GONE. Expiry is applied lazily (`private.invites_expire()` called by the RPCs).
* Party: leader fixed until leave/kick/promote/disband or the leader's character is deleted (`party_heal` hands leadership to the longest-standing member; ends the party if fewer than 2). Offline does NOT transfer leadership (no timeout). Members listed with `online` flag and last zone.
* Presence privacy: friends see a friend's zone only while online; party/guild see members' level and online; any signed-in account sees every online player's character id, zone and slow state on the `world` presence channel (needed for the open world).

## 3. Baseline (real, live)
characters 5; friends 0 rows; parties 2 (4 member rows; 1 member row is an orphan of a deleted character); guilds 1; invites 3 rows; social_log 1; chat_recent 0 (messages are not kept unless translation is wanted); social_presence 6 rows (1 orphan). Documented, not measured by this audit: `social_state` reply ~8 KB with a 60-member guild every 20 s (~1.4 MB/h/player, KNOWN_ISSUES K12); Realtime msg growth model K11. Presence fan-out at 50 and 200 users: NOT MEASURED (steps in TEST_MATRIX T-C8).
