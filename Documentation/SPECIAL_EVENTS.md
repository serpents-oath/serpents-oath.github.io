# Special events (BETA ONLINE)

Roy 19.11: "When you run /specialevent it should open a LIST of the possible EVENTS. For now there will be only 2: (1) the
special boss TARTARUS, (2) THE GOLDEN GOOSE. Regardless, these specials should appear once a day at a random hour."

A special event is a one-off happening in the shared world (not a rate multiplier: those are the *rate events*, see
`Documentation/GM_COMMANDS.md` section 6). The server decides everything; a page only shows what the server said.

| Part | Where |
|---|---|
| Server: the state machine, the day's schedule, the command, the Golden Goose | `server/supabase/migrations/20261225100000_special_events.sql` |
| Client registry (`registerSpecialEvent`) | `js/online/events/registry.js` |
| Client: the tick, the banner and tracker, the map mark, the rewards said once | `js/online/events/index.js`, `hud.js`, `style.js`, `strings.js` |
| The admin's window | `js/online/events/panel.js` |
| The Golden Goose (figure, chase) | `js/online/events/goose/model.js`, `goose/index.js` |
| Tartarus' link (the module itself is another branch's) | `js/online/events/tartarus_link.js` |
| The goose's sites, generated from the terrain | `tools/events/make-goose-sites.mjs` |
| Stand-in server for tests and the console | `js/online/events/dev.js` (used by `js/online/gmcmd/dev.js`) |
| Tests | `tests/specialevents_sql.mjs` (Postgres), `tests/specialevents.mjs` (page) |

## 1. The command (admin)

- `/specialevent` opens the **Special Events** window: every registered event with its name, a short description, its
  state (idle / scheduled at HH:MM / starts in m:ss / running, time left), the last run, a **Start now** button (asks for
  the usual confirmation), **Cancel** / **Stop**, and the **Daily** switch. The times are the server's day (Israel time).
- `/specialevent <id>` (or `start <id>`) starts one now. The same event already live: the same answer again, nothing is
  started twice. Another one live: `EVENT_BUSY` (never two at once).
- `/specialevent cancel [id]`, `/specialevent daily <id> on|off`, `/specialevent status` (a line in the chat).
- Ids today: `tartarus`, `golden_goose`.
- Everything goes through `gm_exec` (role checked on the server, confirmation nonce, audit chain, `admin_log`) and the
  events' own `private.special_event_log`.

## 2. The state machine (server)

- `private.special_event_defs`: one row per event: `lead_s` (announcement before the start), `run_s`, `daily`, `cfg`
  (the event's own settings), `hook` (a private function the machine calls at `begin | run | end | cancel`).
- `private.special_events`: **one row per run**: `event_id`, `state` (`announced -> running -> ended | cancelled`),
  `announced_at`, `started_at`, `ends_at`, `ended_at`, `outcome`, `source` (`gm | daily`), `site` (jsonb), `params`
  (jsonb every page may know), `secret` (jsonb only the server knows). A partial unique index allows one live row.
- Every step is told once to every page: the server's `special_event` message on `chat:global`
  `{k: announce | run | upd | end | cancel, e: <the run>}`; only the server can write it.
- An event's own server code changes its run with `private.special_event_patch(instance, jsonb)` (merged into `params`
  and told as `upd`) and ends it with `private.special_event_finish(instance, 'ended', outcome, null)`.
- `public.special_event_tick()` (any signed-in player): makes what is due happen, exactly once (one advisory lock), and
  answers `{now, live, last, mine}`: the live run, the one that ended in the last minute, this account's rewards of the last
  15 minutes. Every page calls it about every 30 s and at a run's own start and end times.

## 3. Once a day at a random hour

- Each event whose **Daily** switch is on runs once per day; the day is the day of `Asia/Jerusalem`.
- On the first tick of a day the server draws each event's time at random in what is left of the day
  (`private.special_event_plan`), at least 2 hours from the other event's time. The time is only shown to an admin (the
  window); it is never in a player's answer.
- **How it fires**: the project has no scheduler (no pg_cron, no scheduled function), so the players' own pages are the
  clock: the first `special_event_tick()` after the planned time starts it, under the lock, once. Two specials never
  overlap, and a daily one waits 2 hours after any special that ran (also one started by hand).
- **Nobody online at that time** (nobody ticked within 10 minutes of it): it did **not** run and the day is **not**
  used up: a new random time is drawn in what is left of the day (at most 8 times). No room left: the day is `missed`.
  A day counts only when the event really started.
- An admin's own start does not use up the day's planned run.
- Settings: `private.online_config` key `special_events`: `tz`, `daily` (master switch), `gap_min` (120), `from_h` / `to_h`
  (0 / 24: the hours of the day a time may be drawn in), `min_online` (1), `late_min` (10).
- Defaults: `golden_goose` daily **on**; `tartarus` daily **off** until its module is in the build (turn it on in the
  window).

## 4. Adding an event (client contract)

```js
import { registerSpecialEvent } from './js/online/events/registry.js';
registerSpecialEvent({ id, name: {en, he, es}, desc: {en, he, es}, start(ctx), cancel(ctx), status(), update?(ctx) });
```

- `start(ctx)` is called on every page when a run of that id is announced (or found live on entering: `ctx.late`);
  `update(ctx)` whenever the server told something new about it; `cancel(ctx)` when it is over on this page
  (`ctx.reason`: `ended | cancelled | dispose`). `status()` answers `{ installed, note? }` for the window.
- `ctx = { id, run, late, reason, g, rt, chat, now(), rpc(fn, args), say(text), toast(text, ms), sfx(name), pin(o | null),
  track(words | null), sync(e) }`. `ctx.run` is the server's run (`id, event, state, announced, starts, ends, outcome, site,
  params`), kept up to date in place; `ctx.now()` is the server's clock.
- The shared parts need nothing from the event: the **SPECIAL EVENT** banner (top centre, 6.5 s, then a small tracker; 3 s
  on a late join), the chat line, the mark on the world map and the minimap at `run.site`.
- Server side: a row in `private.special_event_defs` (and a hook function if the event has rules of its own).
- **Tartarus**: the entry `tartarus` is registered here and calls `startTartarus(ctx)` / `cancelTartarus(ctx)` of
  `js/online/events/tartarus/index.js`. Until that folder exists the card says "not in this build" and Start is disabled.
  When it is merged, change `tartarus_link.js` to the literal `import('./tartarus/index.js')` so the release bundle
  carries it (the link is a computed path today so the bundle builds without the folder).

## 5. The Golden Goose

Design brief: `refs/golden_goose/SerpentsOath_Golden_Goose_Special_Event_Master_v2.md` and `..._v2.json`.

Timeline (server clock): announced 60 s (banner, map mark, nothing in the world) -> reveal 2 s (it struts in and snatches
one coin: a picture, nobody's purse is touched) -> chase 30 s -> **caught** (1.5 s) or **egg** (squat 1.6 s, warning
1.8 s, burst 2.3 s) -> results (7 s in all) -> gone.

- **Site**: one of 12 stretches (90 m, a point every 5 m) of the world's own roads just outside a town
  (`private.goose_sites`, generated from `terrain.js` roads by `tools/events/make-goose-sites.mjs`, every point checked to
  be road above water). Never one of the two sites used last. No site: nothing is announced.
- **The run**: drawn once by the server (`private.goose_path`): up and down the stretch in runs of 15 to 40 m, mostly
  turning back, sometimes a short stop; points with their times. It is secret until the goose appears, then part of
  `params`; every page shows the goose at the same place by the server's clock. Speed 5.4 m/s (the player runs 6.2:
  0.87 of it).
- **Panic**: someone within 4 m: honk, the rest of the run is re-timed x1.12 (at most 3 times, 4.5 s apart, at most
  x1.38) and told to every page.
- **Catch**: the game's interact key next to the goose (`g.addInteract`). The page asks `goose_ping(..., p_catch)`; the
  server accepts the first one within 2 m (+1.5 m for lag) before the 30 s end, under the row's lock. After the end a
  grab changes nothing.
- **Taking part**: a page within 22 m tells the server about every 1.5 s where the player stands (`goose_ping`); the
  server counts the time within 16 m. 4 s or more = took part. One ping, or standing far away, is not taking part.
- **Rewards** (server only, once per account and run: `private.special_event_rewards`, primary key instance + account +
  bundle): drachmas through `characters.drachma` and the reward ledger (`dr_srv`, source `goose`), told to the player on
  `player:<id>` and in the tick's `mine` (so a reconnect still hears it; the page says it once per run).
  Taking part: the coins of about 8 kills at the character's level (`1.5 x (2 + 1.2 x level)` each: 312 at level 20);
  the catcher: the same again on top. A cancelled run pays nothing. **The amounts are a first proposal for Roy to set**
  (`private.special_event_defs.cfg`: `kills_part`, `kills_catch`).
- **Cost** (PERFORMANCE_RULES): nothing is built or run per frame unless the player is within 140 m of the site. Then:
  one rig drawn through the rig batch (merged, culled out of view), one coin prop, one egg prop, the game's pooled
  instanced particles; no light, no extra shadow pass, no allocation in the frame; the map mark moves twice a second;
  no database write per frame (one ping per 1.5 s per nearby player).

### Where this differs from the brief (the project's rules and Roy's request win)

| Brief | Built | Why |
|---|---|---|
| `/specialevent` stays reserved for Tartarus; the goose starts another way | `/specialevent` lists and starts both | Roy's request of 19.11 |
| "No new automatic scheduling" | Once a day at a random hour | Roy's request of 19.11 |
| Server-side navigation / goose transform simulated live | The whole run is drawn once on a validated road stretch and replayed by time | There is no game server process (Postgres functions only); a timed path is authoritative, identical on every page and needs no per-frame writes |
| The server checks the player's position and line of sight | The position is the page's own word, bounded by the player's zone, her speed between pings and a rate limit; no line-of-sight test | The server holds no positions or geometry in this game; a road stretch has nothing to hide behind |
| Headline reads exactly "SPECIAL EVENT" | "SPECIAL EVENT" in English, translated in Hebrew and Spanish | Standing rule: every text in he / en / es |
| Catcher's title `Goose Hunter`, cosmetics (feather, emote, companion, badge) | Not built | No title / achievement system or approved catalog exists; the brief makes them optional and subject to approval |
| Reward amounts left open | Drachmas only, the proposal above | Needs Roy's figure |
| Random site in plazas / fields | Road stretches outside 12 towns | Roads are the only ground the terrain data guarantees to be open and walkable |
| Profiling at 1080p / 4K, p50 / p1 FPS | Not measured here | Headless software renderer only; needs Roy's PC (F3) |
| Reduced motion | The banner's sweep and scale-in are skipped with the game's "reduce" option | as asked |
