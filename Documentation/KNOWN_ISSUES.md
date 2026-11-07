# Known issues

Unresolved issues with evidence. Priority: P0 critical · P1 high · P2 normal · P3 low. Remove an entry when fixed
(note the fix in `CHANGE_LEDGER.md`).

| # | P | Issue | Evidence / repro | Notes |
|---|---|---|---|---|
| K1 | P2 | `setup.sql` fails on a second paste although its header says re-running is safe | Paste `server/supabase/setup.sql` twice on a DB already at v37 | Cause (from code): `20261027140000_phase_h_realtime.sql` does `create or replace function public.rt_who(...)` with 5 output columns; `20261117120000_who_jobs.sql` later drops and recreates it with 7. On re-run, the older `create or replace` cannot change the return type. Fix: guard/drop in the older migration, regenerate. |
| K2 | P2 | `tests/trade_sql.mjs`: 5 failures | Run the test | Attributed to the jobKit stand-in (test harness), not confirmed as a product bug. |
| K3 | P3 | `launcher/test/e2e-selfupdate.mjs` assumes launcher 1.4.0 | Checks `pkg.version === '1.4.0'` (line ~67); launcher is 1.7.0 | Test is stale; update to read the version. |
| K4 | P3 | `tests/online_authority.mjs` flaky at double monster density | Intermittent; on a loaded sandbox (0.5-2 fps) master itself gives 35/6 to 40/1 (sections a, b, c, sometimes e, f, k) | Since v37's 2x monsters. The test's fixed waits are counted in seconds, not frames; needs a quiet machine or waits by frame. |
| K5 | P3 | `tests/online_progress.mjs` "jump to 300" case needs `realtime.send`, missing in the local stack | Run locally | Environment gap, not a known product bug. |
| K6 | P2 | Drop mix of other jobs' items is uneven | Client/lead observation | Needs measurement (drop sim) before tuning `js/drops.js` / online drops. |
| K7 | P1 | Performance is CPU-bound on main-thread render submission | Client's F3: town ~10-13 ms render CPU, GPU 6-8 ms | Ongoing perf work (`rigbatch.js`, `viewcull.js`, GPU pass: `shadowmerge.js`, `fxbatch.js`, see-through cost). Needs the client's F3 on the `gpu-pass` build. |
| K8 | P2 | Real-GPU behaviour of the texture atlas is unverified | Sandbox uses SwiftShader | Needs a check on the client's PC (F3 + Copy). |
| K9 | P2 | Controller (pass 2: layouts, on-screen keyboard, aim assist, map pan) untested on a real pad | `tests/gamepad.mjs` + `tests/pad2.mjs` (emulated pad: every flow without the mouse); rumble only checked against a stand-in `vibrationActuator` | Needs Roy on an Xbox and a PlayStation pad, in the browser and in the launcher. |
| K10 | P3 | Terms/Privacy still mention Facebook sign-in | `js/online/legal.js`, `launcher/app/ui/legal.js` | Client's legal call; do not change without him. Code comments in `js/online/client.js` also mention it. |
| K11 | P1 | Realtime message quota at crowded spots | Model, not measured live: every broadcast counts once per listener, so zone traffic grows with the square of the players there (10 players in one zone, half moving at 5/s ≈ 330 msg/s) | Check the plan's Realtime limits in the Supabase dashboard (Usage → Realtime) during a busy hour. `perf-online` cut far players to 1/s; further cuts (interest per listener, lower still rate) would need a design call. |
| K12 | P2 | `social_state` reply grows with the guild | `tools/rpcbench.mjs`: ~8 KB per call with a 60-member guild, every 20 s per player (~1.4 MB/h/player egress); it also writes presence on every call | Proposal: client sends the version it holds, server omits unchanged guild/friends lists. Needs a migration; not done. DB time is small (~6-10 ms per call on a loaded sandbox). |
| K13 | P3 | Minimap redraw cost unknown on real GPUs | Redrawn 25/s (`main.js`); 3-8 ms per draw on software canvas | Client's F3 (frame ms with the minimap on/off). Lower the rate only if F3 shows it. |
| K14 | P3 | The job-4 master duel is client-side only | `server/supabase/migrations/20261106120000_server_checks.sql` `private.job_quest_passed`: passes on the quest done or its last step | Same as the rest of the quest steps (the server cannot prove a step was played); the duel sits inside the last step, so the server stays valid. Balance (`masterboss.js TUNE`) is from numbers, not a real playtest: needs Roy's tries. |
