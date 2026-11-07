# 02 — Supabase audit (project `exyixhjorhrzunnrxqjs`, read-only, 07.11.2026)

Everything here was read with the Supabase management API (`get_project`, `get_advisors`, `query_logs`, read-only
`SELECT`s) and from `server/supabase/migrations/` (50 files). **Nothing was written to the live project; no load test
touched it** (the brief's rule). Where a number is a projection and not a measurement it says so.

## 1. The project

| | |
|---|---|
| Region | `eu-central-1` (Frankfurt) |
| Plan | **Free** (verified: `get_organization` → plan `free`) |
| Status | `ACTIVE_HEALTHY` on 07.11 |
| Postgres | managed (Nano compute on the Free plan: shared CPU, 0.5 GB RAM) |
| Realtime | one tenant; **shuts down when idle** (`"Tenant has no connected users"` in the logs) and cold-starts on the next connect |
| Data | 5 characters, 4 profiles; 2 active in the last day, 4 in the last 7 days (`SELECT count(*) …` on `public.characters`, `last_seen_at`) |
| Database size | 12 MB total; `public.characters` 608 kB; `social_presence` 32 kB (local copy of the schema, `tools/rpcbench.mjs`) |

### Free-plan limits that matter here (Supabase docs, verified 07.11)

| Limit | Free | What the game does with it |
|---|---|---|
| Concurrent Realtime connections | 200 | one per playing client |
| **Realtime messages / second, whole project** | **100** | positions (5 Hz × N players × (N−1) receivers), monster states, acts, chat, presence — see 03 §2.3 |
| **Presence messages / second** | **20** | `track()` on `world` on join, renew every 60 s, on zone change; **this limit was hit three times on 07.11 with two players** (§4) |
| Channel joins / second | 100 | each client joins `world`, `player:<id>`, `chat:global`, up to 4 `zone:*` |
| Message payload | 256 KB | the largest message is a monster batch of ~3 KB |
| Database size | 500 MB | 12 MB used |
| Edge / REST egress | 5 GB/month | social_state alone is ~0.63 MB/hour/player (§3) |
| Pausing | project pauses after 7 days without activity | a cold restart of the whole stack, minutes |

For comparison (same page of the docs): Pro 500 connections / 500 msg/s / presence 50 per s; Pro without spend cap 10 000 / 2 500 / 1 000.

## 2. Schema and access (from the migrations)

* Tables the hot path touches: `public.characters` (world record as `jsonb`, level, exp, `last_seen_at`),
  `public.social_presence`, `party_members`, `guild_members`, `friends`, `public.profiles`, `private.*` (anti-cheat
  ledger, dungeons, bank). Indexes exist on `characters(account_id)`, `characters(level desc, exp desc, …)`,
  `party_members(party_id) where left_at is null`, `guild_members(guild_id) where left_at is null`, `characters(role)`.
* **Every client write goes through `security definer` RPCs**; the client never updates a table directly. RLS is
  enabled on the public tables; `private.*` has no API exposure. (Correct; must stay.)
* Realtime: private channels, **RLS on `realtime.messages`** decides who may join/broadcast (migration
  `20261027140000_phase_h_realtime.sql`); 27 server-side `realtime.send()` calls in the migrations (chat, whispers,
  party/guild/trade notifications, dungeon events). Server-side sends count against the same 100 msg/s.
* No Postgres Changes subscriptions, no Edge Functions, no cron on the hot path.

### Advisors (`get_advisors`, 07.11)

| Kind | Result |
|---|---|
| Security | no ERROR; WARNs are the known ones (function search_path, leaked-password protection off) — none touch latency |
| Performance | **no WARN or ERROR.** INFO only: 3 unindexed foreign keys (`companion_*`, `forum_*` — not on the hot path), 15 unused indexes (tiny tables) |

There is no missing index on the hot path. The database is not where the lag is. (**CONFIRMED**.)

## 3. What the client asks the database, per playing player (code + edge logs)

Edge logs of 07.11, 14:47–15:20 UTC (2 players, `query_logs` on `edge_logs`, `iso_timestamp_*`):

| Call | Calls / 24 h | Mean ms (edge, incl. TLS) | p95 ms | Cadence per player (code) | Observed per player |
|---|---|---|---|---|---|
| `report_progress` | 321 | 80 | 112 | `progress.js` MIN_GAP 10 s / EVERY 60 s, plus every save | **~ every 10 s** |
| `save_character_world` | 237 | 88 | 133 | `play.js` MIN_GAP 15 s, on events | ~ every 15–30 s |
| `social_state` | 167 | 81 | 111 | `social/index.js` POLL_MS 20 s | every 20 s |
| `staff_role` | 62 | ~80 | — | `staffrole.js` TTL 60 s | every 60 s |
| `rt_who` / `rt_guilds` | batched | <1 (DB) | — | on new keys only | rare |
| `leaderboard_top` | few | **795** | **1215** | on opening the board | rare |
| `auth/v1/token` | few | 462 | — | session refresh | rare |
| websocket connect | 3 | — | — | once per session | 14:47:49, 14:47:59, 14:48:10 |

So one playing client makes **~0.25 REST calls a second** (one every ~4 s), ~15 a minute, each a full HTTPS round
trip to Frankfurt (80–130 ms from Israel-ish latitudes; the container cannot measure it, §6). None of them is on the
frame path — they are `fetch` promises — but each one costs a JSON body, a JWT check and a Postgres transaction.

### Cost per call on the database itself (local Postgres 17, same schema, `tools/rpcbench.mjs`, 20 players × 100 calls)

| RPC | mean | p95 | max | DB time at 20 players |
|---|---|---|---|---|
| `social_state` | 8.5 ms | 24.7 | 116 | 8.5 ms / s (3/min each) |
| `save_character_world` (18.7 KB record) | 15.5 ms | 26.9 | 191 | 20.7 ms / s (up to 4/min each) |
| `report_progress` | 3.6 ms | 2.8 | 207 | 1.2 ms / s |
| `rt_who` (64 ids) | 0.29 ms | 0.2 | 15 | — |
| `rt_guilds` (64 ids) | 0.12 ms | 0.1 | 6 | — |

`social_state`'s reply is **3.5 KB** (guild of 20, party of 4, 1 friend) → 0.63 MB an hour per player of egress for a
poll that changes a few times an hour. The world record is **18.7 KB** per save (measured again in the page: 03 §4).

Verdict on the database: at 20 simultaneous players the hot path costs ~30 ms of Postgres time a second (3 % of one
core). The Free plan's shared instance (Nano, 0.5 GB) takes it. **The database is not a bottleneck below ~100
concurrent players** (**LIKELY**: measured locally, projected to the shared instance; its noisy-neighbour variance is
the unknown — the live p95 of 112–133 ms is mostly network + PostgREST, not the query).

## 4. Realtime: what the live logs say (the finding that matters)

`query_logs` on `realtime_logs`, 07.11 (2 players online 14:47–15:20):

| Time (UTC) | Event |
|---|---|
| 14:47:4x | tenant cold start: `CheckConnection` 341 ms, partitions created for `realtime.messages` |
| **14:55:37** | **`ClientPresenceRateLimitReached: :client_rate_limit_exceeded`** |
| **15:12:04** | **`ClientPresenceRateLimitReached`** |
| **15:12:48** | **`ClientPresenceRateLimitReached`** |
| later | `Tenant has no connected users` → shutdown |

No such event on 05.11 or 06.11. With **two** players the project hit the Free plan's **20 presence messages/s**
limit three times in 25 minutes. When Realtime rate-limits a client it drops that client's messages (and may
disconnect it: `tenant_events`), which is seen in the game as the other player freezing, jumping, or "going offline"
for a moment — i.e. **lag**. (**CONFIRMED** that the limit was hit; **LIKELY** that it is what the players felt — the
client did not record it at the time; the new diagnostics (`rt.diag.reconnects`, `late`, overlay HEALTH) will.)

What the client can send as presence (code, `js/online/realtime.js`) — the cause of the three events is **NOT VERIFIED**
(the client kept no record at the time); these are the candidates, in the order of likelihood:
* `track()` is gated to one every 1.5 s in `tick()` (line 395: `t - lastTrack > 1500`) **except** in the `world`
  channel's join callback (`worldOpts().onJoin`, line 433), which calls it straight away — every (re)join of `world`,
  including the rejoins `heal()` makes after a hiccup, is an ungated track;
* a zone change marks `presDirty` and tracks again (gated); crossing a border back and forth is a track every 1.5 s;
* the renewal every `RT.presenceEvery` (60 s) is 0.02/s per client — harmless;
* on the server one track becomes a `presence_diff` to every member of `world` and a `presence_state` to every joiner;
  Realtime counts those against the presence budget, so one track costs N messages, and a join costs a full state.
With 2 players none of this reaches 20/s unless `world` is being rejoined in a loop (a flapping socket: `heal()`
rejoins, `onJoin` tracks, the server syncs state to both, and so on). The new `rt.diag.reconnects / joins / tracks`
counters and the overlay's HEALTH section exist to settle this the next time it happens.

The 100 msg/s project limit was **not** reached with 2 players (2 × 5 Hz × 1 receiver = 10/s). The load harness
shows where it is reached: 03 §2.3.

## 5. Transport facts a game server would change (for 05 / 07)

| | Supabase Realtime (now) | What it means for feel |
|---|---|---|
| Fan-out | server relays each broadcast to every member of the topic (minus sender) | N players in a zone = N·(N−1)·5 messages/s of positions |
| Ordering | per connection, in order (TCP + Phoenix) | one lost packet stalls everything behind it (head-of-line) |
| Server logic | none; RLS check per message (`realtime.messages` policy, cached per channel) | the server cannot interpolate, merge, drop or prioritise |
| Server tick | there is none; "tick" = the runner page's frame rate | a runner at 20 FPS sends monster states at 20 FPS pacing |
| Clock | `rt.serverNow()` = local clock + offset estimated from the first messages | drift corrected only by re-estimation |

## 6. What could not be measured from here (N/A, and why)

* **RTT from a player's machine to Frankfurt**: the audit container's outbound proxy refuses `*.supabase.co`
  (`CONNECT … 403`), and no repo test opens a real socket to the live project with a test account (the brief allows
  only that). The new PING chip measures exactly this on every player's machine; the first real values will come from
  Roy's own screen (F3 line, `ping N ms (p95 M)`). Reported as **N/A** in 07.
* Realtime server CPU / per-message latency inside Supabase: not exposed on the Free plan.
* `pg_stat_statements` of the live DB: not queried (would need a `SELECT` on `extensions.pg_stat_statements`;
  allowed but the local rpcbench answers the same question with less risk).

## 7. Findings (classified)

| # | Finding | Class |
|---|---|---|
| S1 | The project is on the **Free plan** with a 100 msg/s project-wide Realtime cap and 20 presence msg/s | CONFIRMED |
| S2 | The presence cap was **hit three times with 2 players** on 07.11 | CONFIRMED |
| S3 | No performance advisor warnings; hot-path RPCs cost 4–16 ms of DB time each | CONFIRMED (local) |
| S4 | `report_progress` runs about every 10 s per player (coupled to the autosave cadence) — 4× the minimum the design calls for | CONFIRMED (edge logs + code) |
| S5 | `social_state` polls 3.5 KB every 20 s regardless of change | CONFIRMED |
| S6 | Realtime tenant cold-start adds ~0.3–1 s to the first player's connect after idle | CONFIRMED (logs) |
| S7 | `leaderboard_top` 0.8–1.2 s (one call, not on the hot path) | CONFIRMED, out of scope |
| S8 | The DB would stay fine to ~100 players | LIKELY |
