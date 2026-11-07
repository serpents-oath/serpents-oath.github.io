# 01 Network and Synchronization: FINDINGS

Severity: HIGH / MEDIUM / LOW / INFO. Status: CONFIRMED (read in source/DB) / LIKELY / NOT VERIFIED / BLOCKED.
Nothing here was exploited or load-tested; "CONFIRMED" means the code path was read end to end.

## What is fine (keep as is)
- INFO, CONFIRMED: signed messages. Every position/presence/zone event is ECDSA-signed and checked against the key `rt_who` returns (`js/online/realtime.js:131-136`), so a player cannot speak as another character; names/levels/looks come from the DB (`mergeInto`, l.287). Do not weaken.
- INFO, CONFIRMED: no DB write per movement tick (`tick()` l.380 only `ch.send`). Interest management exists (cells + border + far throttling, `RT` consts l.45-67).
- INFO, CONFIRMED: duplicate/old position messages are dropped by `q` (`applyState` l.277); act replay protected by counter `n` (`avatars.js:175,248`).
- INFO, CONFIRMED: self-healing exists (`heal()` l.406: rejoin after 15 s, socket reconnect, hidden-tab timer `onVis` l.428, token refresh l.493).

## Issues

### F-01-01 MEDIUM, CONFIRMED (documented by netaudit, not re-measured): Free-plan Realtime ceiling vs. the fan-out design
Every position is delivered to every listener of the cell; netaudit 01 sec.3.3 computes 5 sent + 5(N-1)*N delivered per second against a 100 msg/s project quota (Free). I did not measure it. Evidence for the design: `RT.hz=5` (`realtime.js:46`), zone channels per 1 km cell. Risk: a handful of players together saturate the project quota, and Realtime then disconnects clients. Decision belongs to netaudit's `04_BOTTLENECK_REPORT.md` (not yet written when read). Do not change the send rate before that measurement.

### F-01-02 MEDIUM, CONFIRMED: zone channels have no membership check
RLS lets any signed-in player read and write ANY `zone:<id>` (`20261027140000_phase_h_realtime.sql`, policies `so_rt_zone_read/write` ~l.203; only dungeon channels are restricted by a RESTRICTIVE policy, `rt_in_dungeon`, `20261124120000_party_dungeons.sql`). Consequences: (a) positions of everyone in any cell can be observed from anywhere (positions are public by design, but "zones only broadcast to relevant recipients" is enforced by the honest client only); (b) any registered session can inject `ms`/`mk`/`sy` events into a cell it is not in. Root of module 03 F-03-01. Mitigation idea (needs approval): receivers drop events from senders whose last known zone is not that cell or a neighbour (client-side, no schema change).

### F-01-03 MEDIUM, CONFIRMED: no protocol/version gate between client and server or between clients
There is no field for protocol version in position, presence or `ms` messages, and no server-side minimum client round: `private.online_config 'hercules'` (read live) is `{protocol:1, min_version:"1.0.0", keep_days:30, throttle_s:30}` and gates only the HERCULES package version; `game_round` is recorded in `private.hercules_attestations` (`20261110200000_hercules.sql`) but not enforced. `BUILD_ROUND = 38` (`js/update.js:7`) is used only for the "new version" toast. A client of an older round can join and exchange differently shaped messages; the receiver code silently ignores unknown fields (`actOf`, `recvEntry` guards). Risk grows with every protocol change. Mitigation idea: add `v` to presence `sl` and show a "please update" notice on mismatch; server min-round via `online_config` (needs migration, approval).

### F-01-04 LOW-MEDIUM, CONFIRMED in code, impact LIKELY small: `rt_who` stops returning a key after 24 h
`rt_who` returns only keys with `k.at > now() - interval '1 day'` (`20261027140000_phase_h_realtime.sql:146`). `rt_keys.at` is written only by `rt_hello` at connect. A session that stays connected for more than 24 h becomes unverifiable to any player who joins later (invisible to them, messages dropped). Needs a >24 h session; sessions this long are rare but a hidden tab keeps the connection alive (`onVis`). Mitigation: a client re-`rt_hello` (same key) every few hours, or the server refreshing `at` on `ac`/`hello` activity.

### F-01-05 MEDIUM, CONFIRMED: second window/device silently displaces the first in the realtime layer
`rt_hello` overwrites the character's key (one row per character) and the account's active character (`rt_active`, `on conflict do update`). The first session keeps sending `st` messages signed with the old key; others reject them and ask `rt_who` again (`need(cid,true)`), so session 1 becomes invisible while still playing and attacking monsters. The only notice session 1 gets is `STALE_REV` on its next world save (`play.js:114`), which also stops its saves. Presence key is the character id on `world`, so both sessions' metas coexist until one leaves (`readPresence` takes the newest). Not data-corrupting (the rev lock protects the save), but confusing. See module 13 F-13-02.

### F-01-06 LOW, CONFIRMED: server clock offset measured once, without RTT correction
`offset = meInfo.now - Date.now()` at connect (`realtime.js:478`). The error is about the `rt_hello` response time (tens to ~150 ms from Israel, NOT MEASURED) plus any later drift/NTP jump of the local clock. It shifts the "sample time" of interpolation (render 260 ms behind) but is the same for all of one player's samples only if the sender and receiver errors cancel, which they do not. Effect: slightly uneven remote motion at most. No fix recommended before netaudit's jitter data.

### F-01-07 INFO, UNKNOWN: Dashboard setting "Allow public access" for Realtime
Migration header says it must be OFF or a public channel of the same name bypasses RLS (`20261027140000_phase_h_realtime.sql` header). Not readable via the tools allowed here. Manual check in TEST_MATRIX T-01-09.

### F-01-08 INFO, PARTIAL: no snapshot/resync message
A joining client learns the world from presence + the next position beats (<=3 s still, `RT.beat`) and the monsters from the next `ms`. There is no versioned snapshot; late joiners may see monsters pop in until the next idle beat (1 s, `AUTH.idle`). Acceptable at current scale; "snapshot versioning" in the module checklist is PLANNED/absent, not required today.

## Not an issue (checked)
- DB involvement per tick: none. Region: Frankfurt confirmed. Duplicate action replay: handled. Cross-zone handoff: client-driven, covered by `zoneSubs()` and `presDirty`.
