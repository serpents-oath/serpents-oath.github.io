# 01 Network and Synchronization: CURRENT STATE

Audit B, 07.11.2026, branch `audit-b` (base master `a14f652`). READ-ONLY: nothing outside `docs/mmorpg-audit/` was changed.
Labels: EXISTS / PARTIAL / PLANNED / UNKNOWN for features; CONFIRMED / LIKELY / NOT VERIFIED / BLOCKED for claims.

In-flight branches (not audited, master only): `netaudit` (measures online lag, adds a ping display, writes `docs/performance/*`; its
`js/online/realtime.js` is already modified and uncommitted in `/home/claude/wt/netaudit`), `launcherupd`, `playtest2`.
This module does NOT repeat netaudit's measurements. Its write-up `/home/claude/wt/netaudit/docs/performance/01_ARCHITECTURE_AUDIT.md`
(uncommitted when read; sections 1-6) agrees with everything below that I re-derived from source, and is the reference for message
paths, payload sizes (330-360 B per position), REST cadence and Supabase Free-plan Realtime quotas. Its `03_LOAD_TEST_RESULTS.md` and
`04_BOTTLENECK_REPORT.md` did not exist when I read the folder (only `01_ARCHITECTURE_AUDIT.md`), so no latency numbers are quoted here.

## 1. Transport inventory (what is used, with evidence)

| Mechanism | Used? | Evidence |
|---|---|---|
| Supabase Realtime **Broadcast** (private channels) | EXISTS, the main bus | `js/online/realtime.js` `channel()` ~l.187: `socket.channel(topic,{config:{private:true,broadcast:{self,ack:false}}})` |
| Supabase Realtime **Presence** | EXISTS, channel `world` only | `realtime.js` `track()` l.221, `readPresence()` l.232 |
| Postgres Changes | NOT USED | no `postgres_changes` in `js/` (grep) |
| Custom WebSocket / Socket.IO / edge-function relay | NOT USED | only edge functions: `server/supabase/functions/ac-notify`, `chat-translate` |
| PostgREST **RPC** (plain `fetch`) | EXISTS: saves, EXP, social, bank, trade, dungeons | `js/online/client.js:69 call()`, timeout 15 s (`client.js:49`) |
| Server-side `realtime.send()` | EXISTS: chat, whisper, nudges | `20261027140000_phase_h_realtime.sql` `chat_send`, `whisper` |
| Dedicated game server / tick loop | **DOES NOT EXIST** | one page runs each shared monster (`authority.js` header l.1-45); Postgres only keeps long-term state |

## 2. Authority map (who owns what)

| Data | Owner / authority | Evidence | Class |
|---|---|---|---|
| Own position, velocity, facing, animation | the player's own page (no server check) | `realtime.js` `readMe()` -> signed `st` broadcast in `tick()` l.380; DB not involved | EXISTS (client-authoritative, by design) |
| Remote player render | receiver: 260 ms behind, 12-sample ring, <=300 ms extrapolation | `avatars.js` (per netaudit 01 sec.2; not re-measured) | EXISTS |
| Monster state (position, HP, AI, animation) | the **runner page** = lowest character id that has it; others show interpolated copies | `authority.js` header; `AUTH` consts l.50-70 | EXISTS |
| Monster hits on a player | the runner computes the blow vs a stand-in; the **victim page applies it** | `authority.js` `takeHits` l.147 | EXISTS (see module 03 F-03-01) |
| Damage to a monster | striker page (own numbers), runner applies, next state carries HP | `authority.js` `hurt` l.329 | EXISTS |
| Monster deaths / loot | killer page; boss death settled by runner; loot by `netloot.js` | `authority.js` `onKill` l.387 | EXISTS |
| Identity of a sender | ECDSA P-256 per session, public key registered with `rt_hello`, checked against `rt_who` | `realtime.js` sign/verify l.131-136; `rt_hello` in `20261027140000_phase_h_realtime.sql` | EXISTS |
| Name, level, look, guild, job2 over a head | database (`rt_who`, `rt_guilds`), never from a message | `realtime.js` `mergeInto` l.287 | EXISTS |
| Level, EXP, drachma | client reports, server bucket-validates | `report_progress` (module 03) | PARTIAL |
| World save (items, quests, position) | client JSON, optimistic lock `p_rev` | `save_character_world` `20261114120000_staff.sql:279`, `STALE_REV` `20261026120000_phase_b.sql:426` | EXISTS |
| Zone / world membership | self-declared in the signed message (`zn`) and presence; RLS lets any signed-in user read **and write** any `zone:<id>` | `phase_h_realtime.sql` policies `so_rt_zone_read/write` ~l.203 | PARTIAL |
| Session ownership | **last `rt_hello` wins** (`rt_active` one row per account, `rt_keys` one row per character) | `phase_h_realtime.sql` `rt_hello` | PARTIAL (see module 13) |
| Cross-zone handoff | client leaves/joins channels as cells change; presence re-tracked | `realtime.js` `zoneSubs()` l.322, `zonesNear()` l.99 | EXISTS |
| Server tick / tick overruns | not applicable (no tick) | - | N/A |

## 3. Event path: input to remote render (move)

1. `main.js` loop -> `g.rtFrame(dt)` (`layer.js:115`) -> `rt.frame()` -> `tick()` (`realtime.js:380`).
2. `due` when >=200 ms since last (5 Hz moving, `RT.hz`), 1 Hz when everyone near is >300 m away (`RT.far/farEvery`), beat 3 s still,
   10 s when nobody is near (`RT.lonely`). Interest management therefore EXISTS (zone cells of 1 km plus the 160 m border rule, `RT.cell/edge`).
3. `sign()` (WebCrypto) -> `c.ch.send({type:'broadcast',event:'st'})`; sequence `q = ++mySeq` per session.
4. Receiver `deliver()` -> `onState()` -> `verify()` -> `applyState()` (`:274`) drops `d.q <= f.q` (`:277`: old or duplicate), then `avatars.push`.
5. DB involvement per movement tick: **none** (CONFIRMED: `tick()` only calls `ch.send`; REST traffic is the 10-60 s autosave/EXP/social poll set in netaudit 01 sec.4).

Duplicated / out-of-order: handled for positions by `q`. Acts (`a`,`r`,`s`,`d`,`c`,`k`) carry a counter `n` and play once (`avatars.js:175,248`).
Monster messages carry their own time `t` and are buffered (10 states). Dropped messages: no retransmit, the next state supersedes.

## 4. Connection lifetime

`layer.js up()` -> `rt.connect()` -> `rt_hello` (key + server clock) -> `RealtimeClient(heartbeatIntervalMs 25000, timeout 30000)` ->
join `world` + `player:<me>` + zone channels. `heal()` every 3 s rejoins channels not joined for 15 s and calls `socket.connect()` when
down for 15 s (`realtime.js:406`). Token re-auth every 4 min (`:493`). Details in module 13.

## 5. Clock

`offset = meInfo.now - Date.now()` once, at connect (`realtime.js:478`); no re-sync, no RTT subtraction. The game's `now()` therefore
carries a constant error of about the `rt_hello` response latency plus any later local clock drift/adjustment. One-way latency is not
inferred anywhere; the clock is used only for ordering and render delay.

## 6. Region

`get_project` (live, read-only, 07.11): `region: eu-central-1`, `status: ACTIVE_HEALTHY`, Postgres 17.11. Frankfurt is CONFIRMED by the API, not a label.
Plan tier is not returned by `get_project`; netaudit's doc states Free (verified there with the management API). I did not re-verify.
Israel to Frankfurt RTT: NOT MEASURED here (netaudit owns it).

## 7. Existing tests (found, not run)

`tests/online_rate.mjs`, `online_sync.mjs`, `online_authority.mjs`, `online_h.mjs`, `online_looks.mjs`, `tools/crowdprof.mjs` (stand-in sockets, no live project).
Not run (Chromium; machine load average 55-70 during this audit). Listed in the TEST_MATRIX as NOT RUN.

## 8. Unknowns

- UNKNOWN: Realtime server-side behaviour at the project's rate limit (netaudit cites docs; not observed).
- UNKNOWN: whether Dashboard "Allow public access" is OFF (the migration header demands it; the Dashboard is not readable here). Procedure in TEST_MATRIX T-01-09.
- NOT MEASURED: RTT p50/p95/p99, jitter, bytes/s, correction distance, reconnect time, 1/5/25/50 players (netaudit measures a subset).
