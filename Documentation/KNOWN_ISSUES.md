# Known issues

Unresolved issues with evidence. Priority: P0 critical · P1 high · P2 normal · P3 low. Remove an entry when fixed
(note the fix in `CHANGE_LEDGER.md`).

| # | P | Issue | Evidence / repro | Notes |
|---|---|---|---|---|
| K1 | P2 | `setup.sql` fails on a second paste although its header says re-running is safe | Paste `server/supabase/setup.sql` twice on a DB already at v37 | Cause (from code): `20261027140000_phase_h_realtime.sql` does `create or replace function public.rt_who(...)` with 5 output columns; `20261117120000_who_jobs.sql` later drops and recreates it with 7. On re-run, the older `create or replace` cannot change the return type. Fix: guard/drop in the older migration, regenerate. |
| K2 | P2 | `tests/trade_sql.mjs`: 5 failures | Run the test | Attributed to the jobKit stand-in (test harness), not confirmed as a product bug. |
| K3 | P3 | `launcher/test/e2e-selfupdate.mjs` assumes launcher 1.4.0 | Checks `pkg.version === '1.4.0'` (line ~67); launcher is 1.7.0 | Test is stale; update to read the version. |
| K4 | P3 | `tests/online_authority.mjs` flaky at double monster density | Intermittent | Since v37's 2x monsters. |
| K5 | P3 | `tests/online_progress.mjs` "jump to 300" case needs `realtime.send`, missing in the local stack | Run locally | Environment gap, not a known product bug. |
| K6 | P2 | Drop mix of other jobs' items is uneven | Client/lead observation | Needs measurement (drop sim) before tuning `js/drops.js` / online drops. |
| K7 | P1 | Performance is CPU-bound on main-thread render submission | Client's F3: town ~10-13 ms render CPU, GPU 6-8 ms | Ongoing perf work (`rigbatch.js`, `viewcull.js`, GPU pass: `shadowmerge.js`, `fxbatch.js`, see-through cost). Needs the client's F3 on the `gpu-pass` build. |
| K8 | P2 | Real-GPU behaviour of the texture atlas is unverified | Sandbox uses SwiftShader | Needs a check on the client's PC (F3 + Copy). |
| K9 | P2 | Controller overhaul + side menu untested on a real pad | Only `tests/gamepad.mjs` (emulated) | Unreleased on master. |
| K10 | P3 | Terms/Privacy still mention Facebook sign-in | `js/online/legal.js`, `launcher/app/ui/legal.js` | Client's legal call; do not change without him. Code comments in `js/online/client.js` also mention it. |
