# 06 — Regression test plan (performance and online sync)

What must keep working after this audit's changes and after any future change to the online layer, and the scripts
that prove it. Every test runs headless, on this machine, against local stand-ins; **none touches the live project**.

## 1. Unit / behaviour tests (pass / fail, run before every merge that touches `js/online/`, `js/fpsmeter.js`, `js/perfhud.js`)

| Test | What it proves | Command |
|---|---|---|
| `tests/netaudit_ping.mjs` (new) | ONLINE: the FPS chip shows `ping N ms`; F3 panel and the `SO perf:` line carry `ping N ms (p95 M)`; one heartbeat frame every 2 s, no channel messages; the diagnostics overlay is off by default, installed only with `?netdiag` / `so_netdiag`, F4 shows five sections, JSON + CSV export; CAMPAIGN: chip unchanged, nothing sent, no overlay | `PORT=9951 node tests/netaudit_ping.mjs` |
| `tests/online_rate.mjs` | the position send rate: full rate near, 1/s far, the beat when still, `?rtnofar`; presence sync verifies only what changed; **A1 (new `h.` cases)**: 8 others near → ~2/s, 5 → ~2.3/s, 3 → full rate, `RT.budget = Infinity` → full rate (the old way). Case `a.` is load-sensitive (one run in two on this box read 2.6/s before settling); rerun once | `PORT=9625 node tests/online_rate.mjs` |
| `tests/online_sync.mjs` | two real pages see each other, act, chat (the stand-in socket) | `PORT=… node tests/online_sync.mjs` |
| `tests/online_authority.mjs` | one runner per monster, the copies follow, hand-over on leave | `node tests/online_authority.mjs` |
| `tests/perfhud.mjs` | F3 overlay: fields, verdict, copy line, online section, no page errors | `PORT=12830 PSHOT=0 node tests/perfhud.mjs` |
| `tests/online_progress.mjs` | EXP reports and the server's answer | `node tests/online_progress.mjs` |
| `tests/sql/*.mjs` (local Postgres) | every RPC the hot path calls, rules and roles | `node tests/sql/<name>.mjs` |

Pass criteria: every `ok(...)` line PASS; zero `PAGEERROR` lines.

## 2. Performance harnesses (measurements with thresholds; not pass/fail by themselves)

| Script | Measures | Threshold to investigate | Command |
|---|---|---|---|
| `tests/perf/netaudit_load.mjs` | one real page + N synthetic players (real sockets, signed messages) on `tests/perf/rt_stub.mjs`: loop ms, online-layer ms, ms per incoming message, msgs/KB per second in and out, project-wide msgs/s, players seen, ping, heap, dup / out-of-order / gaps / late | msg handling > 1.5 ms/msg; project out > 100 msg/s at the party sizes we support (see 03 §2.3); heap growth > 50 MB over a 15 s step | `PORT=9931 N=0,1,5,10,25,50 SECS=15 node tests/perf/netaudit_load.mjs` (`MONS=8` adds a runner with 8 monsters; `SCENE=elaia` the village) |
| `tests/perf/netaudit_latency.mjs` | two real pages, simulated RTT / jitter / loss: how far behind (ms) and how far off (m) B sees A and A's monster; late positions; save record size and build time | player behind p95 > 600 ms at RTT 60; monster behind p95 > 900 ms; pos error p95 > 2 m at RTT ≤ 100 | `PORT=9941 SECS=12 node tests/perf/netaudit_latency.mjs` (`NETS=0,60,150 JIT=0 LOSS=0` to shorten) |
| `tools/rpcbench.mjs` (existing) | DB time per hot-path RPC on local Postgres, record sizes | social_state > 20 ms mean; save > 30 ms mean; record > 25 KB | `PLAYERS=20 N=100 node tools/rpcbench.mjs` |
| `tools/crowdprof.mjs` (existing) | the CPU profile of a crowd of remote players | — | see its header |

Both new harnesses write a JSON (`OUT=`) so two runs can be diffed; keep the machine's load average with the
numbers (a shared box at load 40–70 inflates every frame time; message counts and sizes are unaffected — 03 §1).

## 3. Scenarios (the brief's list) and how each is covered

| Scenario | Covered by | Status |
|---|---|---|
| 1 player baseline | `netaudit_load.mjs` N=0 / N=1 | run (03) |
| 5 players, small party | N=5 | run |
| 10 / 25 / 50 players in one zone | N=10 / 25 / 50 | run (synthetic senders; the receiving page is real) |
| 100 / 250 players | N=100 / 250 | **unexecuted on purpose**: the project cap is passed at 6 (03 §2.3); the script runs them (`N=100`), but a box at load 60 gives no honest frame numbers for them |
| high-latency players (150–200 ms) | `netaudit_latency.mjs` rtt 150 / 200 | run |
| jitter 20 / 50 ms, loss 1 / 3 % | `netaudit_latency.mjs` | run |
| rapid zone changes | not scripted; `rt.diag.tracks` + overlay HEALTH count tracks live | **unexecuted** (manual: cross a cell border back and forth with the overlay open) |
| mass combat (one runner, many monsters) | `netaudit_load.mjs MONS=8` | see 03 |
| chat spam | `tests/online_h.mjs` (functional) | rate not measured (chat is an RPC + server send; one per message) |
| reconnection storm | not scripted safely (needs the live tenant's behaviour) | **unexecuted**; the stub cannot imitate Supabase's rate limiter |

## 4. Numbers to watch on a real player's machine (no script needed)

* The FPS chip: `ping N ms`; F3 line `ping N ms (p95 M)`. Green < 90, amber < 180, red above.
* `?netdiag` + F4: HEALTH → RECONNECTIONS, JOINS / FAILED, PRESENCE TRACKS, PINGS LOST, MAIN BOTTLENECK; NETWORK →
  LATE POSITIONS /s (positions older than the interpolation delay + 200 ms when they arrive: the figure had to jump).
  Shift+F4 saves the last 60 s as JSON to attach to a bug report.

## 5. Before merging a change to `js/online/`

1. `node tests/online_rate.mjs`, `node tests/netaudit_ping.mjs`, `node tests/online_sync.mjs`, `node tests/online_authority.mjs` — all PASS.
2. `netaudit_latency.mjs` with `NETS=0,60,150`: player behind median at RTT 60 within +20 % of the value in 03 §3.
3. `netaudit_load.mjs N=1,5` : ms/msg and project out/s within +20 % of 03 §2.
4. `git diff master --stat` read against the task; `Documentation/CHANGE_LEDGER.md` entry.

## 6. Results of the runs for this branch (07.11, shared box at load 50–70) and the comparison with master

| Test | master `a14f652` | branch `netaudit` |
|---|---|---|
| `tests/netaudit_ping.mjs` | n/a (new) | 17 / 0 |
| `tests/online_rate.mjs` | — | 10 / 0 on the second run; the first run read case `a.` at 2.6/s while the page was still settling (load) |
| `tests/perfhud.mjs` | 40 / 0 (earlier baseline) | 40 / 0 |
| `tests/online_sync.mjs` | 24 / 4 fail (b walk, b run, b skill, d) | 23 / 5 and 25 / 3 fail — the same families (b walk / run, d; b attack and skill vary between runs) |
| `tests/online_authority.mjs` | 35 / 6 and 34 / 7 fail (a, b, c×2, e; k and the b "same place" vary) | 33 / 8 and 35 / 6 fail — the same families |

`online_sync` and `online_authority` need two real pages drawing at a decent frame rate; at 0.2–3 FPS (software GL at load 50–70)
the timing-based cases fail on **master as well**, and different cases fail from run to run. The failures are therefore **not
caused by this branch** (the same cases fail on an untouched export of master run on the same box one after the other), but
they also **prove nothing here**: they must be re-run on a quiet machine before merging.
