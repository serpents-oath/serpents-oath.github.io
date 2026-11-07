# 09 Social & Party: SAFE ROADMAP

Do NOT build voice chat, trading extensions or guild banks as part of this; do not alter existing party/guild rules or invitation durations.

## Do NOT change
`social` config numbers (party_max 8, guild_fee 500, invite_min), the one-active-membership indexes, invite RPC signatures, Realtime party policies, chat masking/rates.

## Batch S-A: block/ignore + report (additive)
Scope: table `private.social_block(blocker uuid, blocked uuid, at)`; RPCs `block_player(p_char, p_name)`, `unblock_player`, `report_player(p_char, p_name, reason)` (rows only GMs read); checks in `party_invite`, `friend_add`, `guild_invite`, `whisper` (silently drop) ; client: entry in `playermenu.js`, he/en/es strings. Risk: low (new table, early return in existing functions; keep old bodies in git). Acceptance: new SQL test; `online_social.mjs` unchanged. Rollback: restore functions, leave table. Approval: Roy.

## Batch S-B: GM mute/kick-from-chat command (additive)
Extend `staff_command` kinds with `mute` (uses `private.chat_mutes`, logs to `admin_log`). Rollback: remove kind.

## Batch S-C: configurable leader timeout (default off)
`social.leader_away_min` in config; `party_heal` promotes when the leader has been offline longer. Off by default = no behaviour change. Acceptance T-C4.

## Batch S-D: social_state delta (K12)
Client sends held version; server omits unchanged guild/friend lists. Needs both sides; keep old shape when no version is sent. Measure before and after (T-C8).

## Batch S-E: explicit EXP/loot rules (design decision first)
Roy decides: party EXP share yes/no, ground-loot ownership recorded server-side or not. Do not implement without a rule written down.
