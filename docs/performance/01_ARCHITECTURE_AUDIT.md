# 01 — Architecture audit: how ONLINE actually works (code evidence)

Audit of 2026-11-07, branch `netaudit` (base master `a14f652`). Everything below was read from the source; file paths and
function names are given so each claim can be checked. Measurements are in `03_LOAD_TEST_RESULTS.md`; conclusions in
`04_BOTTLENECK_REPORT.md`.

## 1. Runtime in one paragraph

A browser game (three.js r180, plain ES modules, no bundler), shipped by an Electron launcher that loads the same files
from `file://`. **There is no game server.** ONLINE mode uses Supabase (project `exyixhjorhrzunnrxqjs`, region
`eu-central-1` = Frankfurt, **Free plan**, verified with the management API on 07.11) for three things only:

| Use | Mechanism | Code |
|---|---|---|
| Accounts, characters, saves, EXP, social, bank, trade, dungeons' bookkeeping | PostgREST **RPC** (`/rest/v1/rpc/<fn>`, plain `fetch`, no library) | `js/online/client.js` `createClient().rpc/select` |
| Presence (who is online, where), positions, monster states, kills, loot, party vitals, chat delivery | **Supabase Realtime** over one websocket: **Broadcast** + **Presence** on private channels | `js/online/realtime.js` (vendored `js/vendor/supabase-js-2.117.3.mjs` RealtimeClient) |
| Chat and whispers | RPC `chat_send` / `whisper` → server-side `realtime.send()` to `chat:global` / `player:<id>` | `js/online/chat.js`, migration `20261027140000_phase_h_realtime.sql` |

Not used anywhere in the client: Postgres Changes, Edge Functions, Socket.IO, HTTP polling of game state, a custom server.
(`grep -rn "postgres_changes\|functions/v1\|socket.io" js/` → nothing.) The only periodic HTTP traffic is listed in §4.

**Authority model:** there is no authoritative simulation anywhere. Each page simulates its own hero. Each *shared
monster* is simulated by exactly one page (its "runner", the lowest character id that has it), which broadcasts its
state a few times a second; every other page shows an interpolated copy (`js/online/authority.js`). The database is
authoritative only for long-term state (level/EXP via `report_progress` checks, items via server RPCs, roles) — the
client is never trusted for those, which is correct and must be preserved (`CLAUDE.md`, `server/README.md`).

## 2. Client architecture

| Concern | Where | Notes relevant to lag |
|---|---|---|
| Game loop | `js/main.js` `loop()` (`requestAnimationFrame`, `dt` capped at 1/20 s) | Everything runs on the main thread: input, simulation, online layer, render submit. No fixed-step simulation; `dt` is the frame's. |
| Workers | `js/chunkworker.js` (terrain chunks), `js/perfhud.js` refresh-rate worker | No networking or simulation in workers. WebCrypto (signatures) runs off-thread in Chromium but resolves on the main thread. |
| Render | `js/render.js` (low-res target + post), `rigbatch.js`, `viewcull.js` | CPU-bound on draw submission (F3 "update / render" split). Audited 04–05.11 (`Documentation/CHANGE_LEDGER.md`). |
| Movement / physics / collision | `js/entities.js` (Player), `js/terrain.js` heightfield | Local, immediate: the hero moves the moment the key is pressed. No prediction needed because nothing is reconciled against a server. |
| Animation | `js/models.js` `animateRig`, LOD in `js/animlod.js`, `js/online/avlod.js` | Remote players beyond ~18/40 m animated every 2nd/3rd frame; far ones as baked instanced figures (`avlod.js`). |
| Online layer per frame | `js/online/layer.js` `g.rtFrame(dt)` → `shared.frame()`, `auth.frame()`, `loot.frame()`, `caves.frame()`, `rt.frame()`, `avatars.update(dt)`, `overhead.update()`, `chat.update()` | Called every drawn frame, menus included (`main.js:1273`). **Sending is frame-driven**: `rt.frame()` → `tick()` decides whether a position is due; at low FPS the send rate falls with it. |
| Remote player interpolation | `js/online/avatars.js` `push()/sample()/update()` | Fixed delay `AV.delay = 260 ms` behind server time; linear interpolation between the last 12 samples; extrapolation up to `AV.extrapolate = 300 ms` while moving; exponential follow (`k = 1-e^(-18dt)`) on top. No adaptive jitter buffer. |
| Remote monster interpolation | `js/online/authority.js` `puppet()/sample()` | Delay = 1.3 × measured state interval, clamped `AUTH.delay = [140, 1100] ms`; buffer of 10 states; a copy more than `AUTH.snap = 10 m` off jumps. |
| Client prediction / reconciliation | none (not applicable: no server to reconcile with) | |
| Snapshot buffering | per-entity ring buffers above (positions: 12, monsters: 10) | |

## 3. Networking architecture (verified)

### 3.1 The one websocket and its channels (`js/online/realtime.js`)

Opened on entering the world (`connect()`): `rt_hello` RPC registers the session's ECDSA P-256 public key and returns the
server clock (`offset`); then `new sb.RealtimeClient(url + '/realtime/v1', { heartbeatIntervalMs: 25000, timeout: 30000 })`.
Channels (all `private: true`, `broadcast: { self: false, ack: false }`):

| Topic | Kind | Who writes | What |
|---|---|---|---|
| `world` | Presence (key = character id) | every player, signed `{c, t, z, sl}` | who is online, their zone, slow state (level, weapon, dress, gear ids, job, party/guild ids). Renewed every 60 s (`RT.presenceEvery`) and when it changes; `track()` is gated to one per 1.5 s. |
| `zone:<w.x.z>` / `zone:r.<realm>` | Broadcast | every player in / next to that 1 km cell | event `st`: signed positions `{c,q,t,x,y,z,r,a,h,m,k,b?,e?,zn}` at **5 Hz while moving** (`RT.hz`), 1 Hz when everyone near is >300 m away (`RT.far`), one beat per 3 s while still, 10 s when alone; `ms` monster states, `mk` kills, `mr` released monsters, `ma` away, `ld`/`lg` loot, `sy` synergy statuses, `dg` dungeon words |
| `chat:global` | Broadcast (read-only for clients) | server `realtime.send()` in `chat_send` | chat lines |
| `player:<me>` | Broadcast (read-only) | server | whispers, social nudges (`rt_nudge`) |
| `party:<id>` | Broadcast | party members, signed | vitals `vit` (1 Hz on change / 10 s beat, `social/partyframe.js`), positions `pos` for the party map (1.5 s moving / 8 s still, `social/partymap.js`), kill shares, refresh, dungeon `dgo` |

A player listens to 1–4 zone channels (its cell plus neighbours within 160 m of a border, `zonesNear`). Every message a
client sends is signed (`sign()`), every message received is verified against the key `rt_who` returned for that
character (`verify()`), and names/levels/looks come only from the server (`rt_who`, `rt_guilds`). A message from a sender
whose key is not yet known waits 400 ms for `rt_who` (`deliver()`), or is queued (positions: last 3, `pending`).

Self-healing: `heal()` every 3 s re-creates a channel not joined for 15 s and reconnects a socket down for 15 s; a hidden
tab keeps a 2 s timer so presence and a beat still go out; token refresh every 4 min.

### 3.2 Payload sizes (measured, see 03 § payloads)

A position message is ~330–360 bytes of JSON payload (signed body `d` + 86-char signature `s` + `c`); a monster state entry
~130 bytes, batched (`AUTH.batch` entries per message at most; `online_authority` measured ~9–10 KB/s of JSON from one runner
with ~60 monsters near another player). Presence meta ~250–400 bytes.

### 3.3 Supabase Realtime quotas that apply (Free plan, from the Supabase docs read on 07.11)

| Quota | Free | Pro |
|---|---|---|
| Concurrent connections | 200 | 500 |
| **Messages per second (project-wide, every message sent to or from any client counts)** | **100** | 500 |
| **Presence messages per second** | **20** | 50 |
| Channel joins per second | 100 | 500 |
| Channels per connection | 100 | 100 |
| Broadcast payload | 256 KB | 3 MB |

When the project exceeds messages/s, Realtime **disconnects clients** (`tenant_events`), and supabase-js reconnects when the
rate drops. This matters for the bottleneck analysis: with N players in one zone each sending 5 positions/s, the project
generates 5·N sent + 5·N·(N−1) delivered ≈ 5·N² messages/s before monsters (N=4 → 80/s, N=5 → 125/s).

## 4. Periodic HTTP (REST) traffic per playing client (code + live edge logs of 07.11 14:47–15:20, 2 players)

| Call | Trigger / interval (code) | Observed interval per player (edge logs) | Server origin time (edge logs, 24 h) |
|---|---|---|---|
| `save_character_world` | every autosave, ≥15 s apart (`play.js MIN_GAP`) | ~15–30 s | avg 88 ms, p95 133 ms (237 calls / 24 h) |
| `report_progress` | with every autosave ≥10 s apart (`progress.js MIN_GAP`), else every 60 s | **~10 s** | avg 80 ms, p95 112 ms (321 calls / 24 h, the most frequent call) |
| `social_state` | every 20 s (`social/rules.js POLL_MS`) + after actions | 20 s | avg 81 ms, p95 111 ms (167 calls) |
| `staff_role` | `staleRefresh()` TTL 60 s (`staffrole.js`) | ~60 s | avg 87 ms, p95 96 ms (62 calls) |
| `rt_who` / `rt_guilds` | when a new character is seen (batched 120 ms, ≤64 ids) | at joins only | ~70 ms |
| `world_clock` | at start | once | 78 ms |
| `rt_hello` | at connect / character switch | at connect | ~100 ms |

None of these is awaited by the game loop (all fire-and-forget promises), so they are not on the frame's critical path;
their cost is (a) the JSON of the world record (`main.js saveRecord()`, measured in 03), (b) DB writes every 10–15 s per
player. Autosave is called from ~25 places (`grep -n "autosave()" js/*.js`: discoveries, quest steps, kills…), hence the
10–15 s cadence while playing.

## 5. Communication paths, one per event (who owns, where computed, what is sent, DB?)

Legend: **RT** = Realtime broadcast on the zone channel, **P** = presence, **RPC** = PostgREST call → Postgres function.
"Late / lost" = what the code does when a message is late, duplicated or never arrives.

| # | Event | Authority / computed on | Transport | Network ops | DB write | DB read | Replication to others | Late / out-of-order / lost |
|---|---|---|---|---|---|---|---|---|
| 1 | **Join world** | server (character row, key) | `rt_hello` RPC → socket connect → join `world` (P) + `player:<me>` + zone channels → `track()` presence; `rt_who`/`rt_guilds` for everyone seen | 1 RPC + 1 WS + 3–6 joins + 1 track + 1–2 RPC | `private.rt_keys`, `private.rt_active` (upsert) | characters | Presence sync to all `world` members; they ask `rt_who` for the newcomer (120 ms batch) | A failed `rt_who` is retried after 10 s (`need()`); positions arriving before the key are queued (3) |
| 2 | **Move** | own page (immediate) | `st` broadcast at 5 Hz / 1 Hz far / beat 3 s (`tick()`) | 1 msg per 200 ms | none | none | Realtime fan-out to zone members; receivers buffer and draw 260 ms behind server time (`avatars.js`) | `q` sequence: older/duplicate dropped (`applyState`); no sample for >300 ms → extrapolation then freeze; >75 s → figure removed (`RT.stale`) |
| 3 | **Attack (basic)** | own page: damage computed locally on own copy of the monster | act `a` rides the next `st` (≤60 ms, `RT.actGap`); damage to a monster run elsewhere → `ms` `d` entry within 50 ms (`AUTH.gapNow`) | +1 msg | none | none | others play the swing (`avatars.js startAct`) and see the monster's HP from its runner | an act older than 1.5 s when the figure comes into view is not played; damage `d` applied by runner whenever it arrives |
| 4 | **Skill** | own page (`skills.js castSkill` → `g.onSkillCast` → `queueSkill`) | act `k` on the next `st`; visual only on others (`remotefx.js`) | +1 msg | none (skill rules are client-side; EXP later) | none | pose + generic light; monsters' HP via runner | as #3; `RFX` rate caps drop excess |
| 5 | **Take damage** (monster → me) | the **monster's runner** computes the blow against a stand-in of me at *its* view of my position (`proxyOf`, ≥260 ms + network old); **my page applies it** (`takeHits` → my `P.damage`: my block/roll/armour) | `ms` `h` entry from runner, within 50 ms | 1 msg | none | none | n/a (my HP goes out in my next `st`) | lost → no damage (favours the victim); late → damage lands after the swing was seen |
| 6 | **Monster spawn** | deterministic from the shared clock for wild spots (`mobspots.js`, `shared.js`); page-named for solo spawns (`spawned()` with `sp` descriptor sent 1 in 5 states) | `ms` (with `sp`) | part of states | none | none | other pages within 130 m create the same monster (`spawnFrom`) | a page that misses the `sp` makes it on the next one (≤5 states later) |
| 7 | **Monster AI & movement** | runner's page runs the normal `Enemy.update` (others see a puppet) | `ms` batch: busy & close 6 Hz, busy 3 Hz, idle 1 Hz, one message per 140 ms at most, only monsters within 150 m of another player | ≤7 msg/s per runner | none | none | copies interpolate 1.3× interval behind (140–1100 ms) | runner silent 2.6–8 s → next lowest id takes over from the last state (`seed`) |
| 8 | **Monster death** | killer's page for the kill reward; runner settles boss deaths and names the killer | `mk {k, by}` (batched 24, ≤10/s) | 1 msg | **none** (EXP goes with `report_progress` later; drops are client-side) | none | everyone near removes it; `dead` map 600 s | duplicate death ignored (`dead`); a monster still running elsewhere is told to fall again |
| 9 | **EXP** | client computes (`giveExp`), server **validates** in `report_progress` (rate vs time, level never down) | RPC, ≤1 per 10 s | 1 RPC | characters row | characters | not replicated (level reaches others via presence `sl.level`) | refused → logged, game continues; next report retries |
| 10 | **Inventory** | client-side satchel; server moves items only for trades/bank/dungeon rewards | `save_character_world` carries the whole hero (items, gear) as JSON ≥15 s | 1 RPC | characters.world (jsonb) | — | gear ids via presence | `STALE_REV` → page stops saving (second window) |
| 11 | **Disconnect / reconnect** | library reconnects; `heal()` every 3 s | rejoin channels, `track()` again on `world` join (`onJoin`) | burst of joins + presence | none | none | others keep a silent player 12 s from positions, 150 s from presence age | positions resume with the same `q` counter in a session; a new session (new key) resets it |
| 12 | **Save / load** | server (`save_character_world` with `rev`; load = `select characters…` + `character_skills`) | RPC | 1–2 | characters | characters, character_skills | — | keepalive save on `pagehide` |

Also on the wire: loot (`ld` repeat every `LOOT.again`, `lg`), cave kills (`cave_kills_add` RPC batches), synergy statuses
(`sy`, ≤8/s), vac-watch / speed witness reports (`ac_witness` RPC, rate-limited to once per 5 min per target), dungeon host words
(`dg`: room state every 3 s, hazards every ~4 s), party vitals/positions (§3.1).

## 6. Diagrams

### 6.1 Topology

```
   Player A's browser                       Supabase (Frankfurt, eu-central-1)                 Player B's browser
 ┌──────────────────────┐        ┌──────────────────────────────────────────────┐        ┌──────────────────────┐
 │ main.js loop (rAF)   │        │  PostgREST ──► Postgres (RPC functions, RLS) │        │ main.js loop (rAF)   │
 │  ├ hero sim (local)  │  HTTPS │     ▲ report_progress / save_character_world │ HTTPS  │  ├ hero sim (local)  │
 │  ├ monsters I RUN    │◄──────►│     │ social_state / rt_hello / rt_who …     │◄──────►│  ├ monsters I RUN    │
 │  ├ copies I SHOW     │        │                                              │        │  ├ copies I SHOW     │
 │  └ online layer      │   WSS  │  Realtime (Phoenix): private channels        │  WSS   │  └ online layer      │
 │     realtime.js ─────┼───────►│    world (presence)   zone:w.x.z (broadcast) │◄───────┼───── realtime.js     │
 │     avatars/authority│◄───────┤    party:<id>   chat:global   player:<id>    ├───────►│  avatars/authority   │
 └──────────────────────┘        └──────────────────────────────────────────────┘        └──────────────────────┘
          no game server: Realtime relays signed messages peer-to-peer (fan-out), Postgres keeps long-term state
```

### 6.2 A step of player A as seen by B (times are the code's constants; network RTT added on top)

```
 A's frame ─► tick(): due? (≥200 ms since last) ─► sign (WebCrypto) ─► ws send `st`
                                                          │  one-way network (RTT/2) + Realtime fan-out
 B's socket ◄─────────────────────────────────────────────┘
 B: deliver() ─► verify (WebCrypto) ─► applyState ─► avatars.push (ring buffer)
 B's frame: sample(T = serverNow − 260 ms) ─► lerp/extrapolate ─► exp. follow ─► figure placed
 ==> B sees A at least 260 ms + up to 200 ms (send interval) + RTT/2 in the past  (measured in 03: ~450–600 ms)
```

### 6.3 A monster A runs attacking B

```
 A (runner): Enemy.update with B's STAND-IN at B's last position A knows (itself ≥260 ms + RTT/2 old)
   ├─ `ms` m[] states (6 Hz close) ──────────────► B: puppet() draws it 1.3×interval (≥217 ms) behind
   └─ blow lands on the stand-in → `ms` h[] (≤50 ms) ─► B: takeHits → B.player.damage (B's block/roll/armour)
 ==> the hit reaches B ~50 ms + RTT/2 after A's game decided it, judged against where B was ~400+ ms earlier;
     B sees the swing itself ~217–1100 ms + RTT/2 later than A — the hit can arrive BEFORE the swing is seen.
```

## 7. Existing tests and tooling found

Game tests `tests/online_*.mjs` (stand-in sockets, no live project), `tests/online_rate.mjs` (send rates),
`tests/online_authority.mjs` (two pages, monster authority), `tests/online_sync.mjs`, `tools/crowdprof.mjs` (crowd CPU),
`tools/rpcbench.mjs` (RPC cost on local Postgres), SQL tests on local Postgres (`tests/sql/pg.mjs`). None signs into the
live project. New in this audit: `tests/perf/rt_stub.mjs` (Phoenix-protocol Realtime stand-in with network simulation),
`tests/perf/synth_players.mjs`, `tests/perf/netaudit_load.mjs`, `tests/perf/netaudit_latency.mjs`, `tests/netaudit_ping.mjs`.

## 8. Phase 0 record

Branch `netaudit` created from master `a14f652` in its own worktree; no uncommitted user changes existed in it. No deploy,
no schema change, no write to the live database (only `select count(*)` reads through the management API, plus log and
advisor reads). Keys never printed (the publishable key in `js/online/config.js` is public by design).
