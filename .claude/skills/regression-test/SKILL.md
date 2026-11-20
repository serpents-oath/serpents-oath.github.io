---
name: regression-test
description: Pick and run the smallest meaningful Serpent's Oath regression suite for a change - maps touched files to tests/*.mjs, launcher node --test, and SQL tests, and knows which tests start their own server vs need a static server, and which need Postgres. Use after any code change and before reporting done.
argument-hint: "[changed files or system]"
---

# Regression test: $ARGUMENTS

## How tests run
- Each test is a plain script. It prints `PASS`/`FAIL` lines and a tally, and exits non-zero on failure. Run it as `PORT=<free port> node tests/<name>.mjs`. Give every parallel run its own port and never reuse a busy one.
- Browser: `playwright-core` from `$PW_CORE` (default: scratchpad `npm/node_modules/playwright-core/index.mjs`) and Chromium from `$CHROMIUM` (default `/opt/pw-browsers/chromium`, SwiftShader GL). Most tests take minutes, so run them in the background.
- **Screenshots:** many tests default `SHOTS`, `PSHOT` or `OUT` to `/mnt/project-files/...`. Set them to a scratchpad folder, or `PSHOT=0`, unless the client asked for the pictures.
- **Live server:** no test touches the live Supabase project. Keep it that way.

## Server needs (as of round 37; check a test's header comment when unsure)
| Kind | How to run | Tests |
|---|---|---|
| **Starts its own server** (`serve()` in `tests/jobs_testkit.mjs` or its own `http.createServer`) | `PORT=N node tests/x.mjs` | attack_*, bugreport, creator_*, guard_pose, hands, hercules_badge, hudbar, inv_drop, jobs_archer/mobility/rogue/switchskill/synergy/tour/warrior/weapons, launcher_session, map_marks, minimap_north, motion, nopause, online_authority/b/balance/bank/bestiary/cd/h/looks/mobs/mobs_r36/progress/social/stats/sync/trade/trade2, partymap, perfhud, potions, quest_parallel, quest_ui, questmap, remote_vfx, runpose, select_*, settings_v2, shift_run, shop_sell, statue, wing_floor |
| **Needs a static server** on PORT from the repo root (`python3 -m http.server N &`) | start the server, then `PORT=N node tests/x.mjs` | audio33b, carry*_shots, cave_rope, chunk_worker, city_exits, dual_shots, freeze, gamepad, gear_sheet/shots/ui, hitfx, hitreact, hover_shots, inv_use, items_test, mob_marks, online_bosscaves/caves/craft/tutorial, partyframe_snap, r33_*, readability, see_through, seraph_draws, shop_fixes, skills_combat, skills_shots, start_fixes, trees, v31_world, v31b_*, verify_pacing, wings_swim |
| **Local Postgres** (`tests/sql/pg.mjs`: every migration on a fresh cluster; needs root and `/usr/lib/postgresql/16/bin`; skips when Postgres is missing). Some also open the game. | `node tests/x.mjs` (plus `PORT` if it uses a browser) | *_sql, admin_drop, anticheat, chat_filter, jobs_beta/core/mage/places/stats/t1, online_skilltree, quest_exp, server_checks, skill_economy, staff |
| **Plain node** | `node tests/x.mjs` / `node --test tests/x.test.mjs` | pacing_sim, skills_catalog, weapon_sounds, ac_notify_edge.test, translate_edge.test (edge functions) |
| **Docker stack** (`server/supabase/test/stack.mjs`, ports 54340-54343; run one after another) | see `server/README.md` | server/supabase/test/db.test.mjs (online_b and online_cd also work against it) |
| **Launcher** | `cd launcher && node --test test/*.test.mjs` (unit). The e2e tests need Electron and xvfb (headers in `launcher/test/e2e*.mjs`) | account, hercules, install, manifest, minsize, selfupdate, stickykeys, winshape |

## Map changed files to tests (run the row, not the whole suite)
The map is data now: `tests/testmap.mjs` (one row per system: a path pattern and its tests). Do not keep a second list here.
- `node tests/pick.mjs [git range]` prints the smallest set for what changed (default: against `master`, committed or not);
  `--files a,b` takes file names instead. It also picks a changed test itself, the tests named after a changed file, and for a
  migration the `*_sql` tests its file name names plus `make-setup --check`. Files nothing maps are listed as "not covered".
- `node tests/pick.mjs [range] --run` runs them one after another: a free port each, a static server for the tests that need
  one, pictures off, and before every browser test it waits until no other Chromium runs (one browser in the container).
  `--only a,b` runs named tests under the same rules.
- New system or new test: add a row to `tests/testmap.mjs`.

## Faster browser runs (Roy 20.11)
- On the sandbox's software GL a drawn frame takes about 0.5 s, so the game runs at ~2 frames a second and that, not the fixed
  sleeps, is where a browser test's time goes (boot is ~12 s a page). `NODRAW=1` (read by `openGame` in
  `tests/jobs_testkit.mjs`) skips the 3D draw on the test's pages: the game then runs in real time.
- Only for tests that never look at the picture (pixels, draw calls, screenshots). The verified ones are `NODRAW_OK` in
  `tests/testmap.mjs`; `pick.mjs --run` uses it for those by itself (`--draw` runs them as written). Before adding a test to the
  list, run it both ways and compare the PASS/FAIL lines.
- Writing or fixing a test: use the kit's `until(page, fn)`, `frames(page, n)` and `gameWait(page, seconds)` in place of fixed
  sleeps, and `openGame(..., { draw: false })` or `noDraw(page)` when the test is about rules and DOM, not the picture.
  `KIT_TIMING=1` prints where a test's time went (boot, fixed sleeps, screenshots).

## Output
One line per test (name, pass/fail count, time), each failure with its first FAIL line, and whether it is a known flake (online_authority is flaky at double density) or new.
