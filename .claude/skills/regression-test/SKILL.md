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
- `js/online/jobs*`, `jobt1*`, `jobskills*`, `jobtree*` → the jobs_* tests for the affected job, plus jobs_core and jobs_synergy
- `js/online/` trade, bank, social, craft, bestiary → online_trade/trade2, online_bank + bank_invite_sql, online_social, online_craft, online_bestiary
- `js/online/realtime.js`, `layer.js`, `authority.js`, `mobs.js` → online_sync, online_authority, online_mobs, remote_vfx
- `server/supabase/migrations/*` → the matching *_sql test, server_checks, and `node server/supabase/make-setup.mjs --check`
- `js/skill*`, `js/cast.js`, `js/hitfx.js`, `js/hitreact.js` → skills_combat, skills_catalog, hitfx, hitreact, attack_speed
- `js/satchel.js`, `itemkit.js`, `gear*`, `shops.js`, `potions.js` → items_test, inv_use, inv_drop, gear_ui, shop_sell, potions
- `js/quest*`, `npcs.js`, `story.js` → quest_ui, quest_parallel, questmap, quest_exp
- `js/pacing.js`, `progress.js`, `rpg.js` → pacing_sim, verify_pacing, online_balance, online_stats
- `js/world.js`, `chunks.js`, `chunkworker.js`, `terrain.js` → chunk_worker, v31_world, trees, city_exits, wings_swim
- `js/render.js`, `rigbatch.js`, `animlod.js`, `viewcull.js`, `seethru.js` → perfhud, see_through, crowd and perf probes (`/performance-audit`)
- `js/ui.js`, `style.css`, `hudopts.*`, `i18n.js`, `winmgr.js` → readability, r33_ui, r33_win, hudbar, settings_v2
- `js/input.js`, `controls.js`, `gamepad.js`, `keyboard.js` → gamepad, r33_cursor, r33_camera, shift_run, nopause
- `hercules/` → hercules_badge, hercules_sql, anticheat, and launcher `hercules.test.mjs`
- `launcher/**` → launcher node --test, then e2e only if the UI or install flow changed

## Output
One line per test (name, pass/fail count, time), each failure with its first FAIL line, and whether it is a known flake (online_authority is flaky at double density) or new.
