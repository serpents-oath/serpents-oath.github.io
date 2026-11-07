# 09 Social & Party: TEST MATRIX

Local-Postgres tests were not run by this audit (shared cluster; see doc 02 matrix). Browser tests need Chromium (one at a time on this machine).

| ID | Scenario | Method | Expected | Result |
|---|---|---|---|---|
| T-C1 | Existing social suite | `PORT=<p> node tests/online_social.mjs` | passes per its header | NOT RUN |
| T-C2 | Simultaneous party invitations to one target from A and B | SQL, two sessions, both `invite_answer(accept)` | one party join; other INVITE_GONE/ALREADY_IN_PARTY/superseded | NOT RUN |
| T-C3 | Party full (8) | 9th `invite_answer` | PARTY_FULL | NOT RUN |
| T-C4 | Leader disconnect/reconnect | set leader's `social_presence.seen_at` old; call `party_invite` by member | currently NOT_LEADER (documents C-03) | NOT RUN |
| T-C5 | Duplicate join | accept same invite twice | INVITE_GONE | NOT RUN |
| T-C6 | Members in separate zones | `social_state` for each | zone shown per member | NOT RUN |
| T-C7 | Forged invite | call `invite_answer` with an id addressed to another character, and with an id for a deleted inviter | INVITE_GONE | NOT RUN |
| T-C8 | Presence fan-out at 50 / 200 users | disposable project; 50 then 200 scripted accounts calling `social_state` every 20 s for 5 min; record DB CPU, p95 RPC time (`tools/rpcbench.mjs`), egress bytes; Realtime messages/s from the dashboard | numbers recorded | NOT MEASURED (needs disposable project + test accounts) |
| T-C9 | Blocked-user messages | n/a: no block feature | n/a | BLOCKED (feature absent) |
| T-C10 | Spam flood | 30 `chat_send` in 10 s | CHAT_RATE after 5 per 8 s | NOT RUN |
| T-C11 | Chat filter | `node tests/chat_filter.mjs` (masker part pure JS, server part needs PG) | passes | NOT RUN |
| T-C12 | Message ordering | two senders, 100 messages, compare `at` and arrival order | ordering by `at` | NOT RUN |
| T-C13 | Boss loot contribution | two pages hurt a boss in a disposable online session (`tests/online_authority.mjs` flaky per K4) | loot once, owner window 15 s | NOT RUN |
| T-C14 | Live shape check | SELECT counts (friends, parties, guilds, invites) | recorded in CURRENT_STATE | PASS (measured: friends 0, parties 2, party_members 4, guilds 1, invites 3) |
| T-C15 | Keyboard navigation of party UI | audit-c UI doc | | NOT RUN |
