# 05 — Optimization roadmap: Plans A, B, C

Only **Plan A** was implemented, and only the part the measurements support. B and C are written here for approval; **nothing
of them is built**. Costs are the Supabase list prices of 07.11 and should be re-checked before buying.

## Plan A — client-side, no server change (this branch)

| # | Change | Evidence | Status | Commit |
|---|---|---|---|---|
| A0 | **PING** next to the FPS (chip, F3 panel, `SO perf:` line); `rt.diag` counters; the off-by-default network diagnostics overlay (F4 / `?netdiag`) | Roy's request; no latency number existed anywhere (02 §6) | done | see 07 |
| A1 | **Position rate falls with the crowd**: `RT.budget` 70 msg/s a zone, floor 2 Hz (`realtime.js`). A viewer-side delay that follows the sender's pace was tried and **dropped** (03 §3.1: it doubled the lag for no gain) | 03 §2.3: fan-out is n(n−1)×5 msg/s; **six moving players in one zone (n(n-1) x 5 = 150) pass the Free plan's 100 msg/s** | done | see 07 |
| — | `report_progress` every 10 s → every 60 s | 02 S4: 4× more often than the design needs | **not done** — it trades up to a minute of EXP on a crash/close for fewer calls; the calls are 4 ms each in the DB and off the frame path. Ask Roy | — |
| — | Presence `track()` on every `world` (re)join bypasses the 1.5 s gate | 02 §4: three `ClientPresenceRateLimitReached` with 2 players | **not done**: the cause is NOT VERIFIED (the client kept no record). The new HEALTH counters will say; fix after seeing a real event | — |
| — | `social_state` poll 20 s → push on change | 02 S5: 3.5 KB every 20 s | **not done**: needs a server notify (that is Plan B) | — |

What A1 does and does not do: it lowers the message count of a crowded zone by 2.5× at 8 others near and by 2× at 5
(03 §2.3; `tests/online_rate.mjs` h.), at the price of coarser movement for the others (2–3.5 updates a second instead of 5;
03 §3.1: the same buffer shows it ~30 ms later and 0.2–0.4 m rougher). It does **not** raise the ceiling for a big crowd — at 12 players even 2 Hz is 264 msg/s. Only
Plans B/C do (the limit is the project's, not the client's).

## Plan B — still Supabase, needs your approval (small server work)

| # | Change | Why | Cost / risk |
|---|---|---|---|
| B1 | **Upgrade to Pro** | Supabase docs (Realtime Limits, read 07.11): Pro = 500 concurrent connections, **500 msg/s**, presence 50/s, channel joins 500/s; "Pro (no spend cap)" = 10 000 connections, 2 500 msg/s, presence 1 000/s. Five times the Free ceiling (about 10 players moving at full rate in one zone (n(n-1)x5 <= 500), not 5) with the cap on; 25× with it off | $25/month base (list price, to re-check) plus usage when the cap is off. Zero code |
| B2 | Position **batching per zone on the client side is not possible** (each client only sees its own messages) — so instead **server-side relay** with an Edge Function or a DB `realtime.send` fan-in is *not* recommended: it adds a hop and counts each message twice | — | — |
| B3 | `report_progress` / `save_character_world` coalescing into one RPC per 30–60 s | −60 % REST calls | small SQL + client; touches the anti-cheat ledger → needs your review |
| B4 | `social_state` as push (`realtime.send` to `player:<id>` on change) instead of the 20 s poll | −0.63 MB/h/player, instant party updates | SQL triggers in the social RPCs; each push is one more Realtime message |
| B5 | Region: keep Frankfurt (players are in Israel/EU); RTT to measure with the new ping before any move | — | — |

## Plan C — a separate game server (large; only if you want to go past ~20 concurrent per zone)

A small authoritative **zone server** (Node + `ws`, or Colyseus) holding positions and monsters for a zone, sending
**one snapshot per zone per tick** (10–20 Hz) instead of n(n−1) relays: for 50 players in a zone that is 50 messages
a tick instead of 2 450 — and the server can interpolate, prioritise and drop. Monsters would be simulated there (no more
"runner" page, no host migration), and hits judged against the server's positions. Supabase stays for accounts, saves,
chat and the economy.

| | |
|---|---|
| Cost | one small VPS in Frankfurt (~€5–20/month for 100–300 players), plus a CI/deploy path and monitoring |
| Work | months, not days: protocol, auth (the existing ECDSA keys can be reused), monster AI moved server-side, anti-cheat |
| Risk | a second system to run; the Electron launcher and the web build both need the new endpoint; every online test in `tests/online_*` changes |
| When | if the beta wants more than ~8 players in one place regularly, or PvP/boss fights where 300 ms matters |

## Recommendation (the numbers are in 07)

1. Keep Supabase for the beta as it is today; ship Plan A (this branch).
2. Read the real pings from your players for a week (the chip, and Shift+F4 exports).
3. If you plan sessions with more than 5 players together: approve **B1 (Pro)** first — a plan change, no code.
4. Decide on **C** only after B1 and real data; do not build it for the beta.
