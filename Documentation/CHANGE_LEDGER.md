# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-11-05 — Performance and online pass (branch `perf-online`, base 257f21a)
- **Changed:** `rigbatch.js` sync check skips the transform test for bones and live parts (per-node kind array;
  `?norbfast` = old check) and spends at most 3 ms a frame on first merges (`?rbnobudget` = no budget).
  `online/realtime.js`: own position sent at 1/s instead of 5/s when every other player in the nearby zones is known
  to be more than 300 m away (`?rtnofar` = off); presence signatures verified once per (signature, text, key), not
  on every presence sync. New `tests/online_rate.mjs`, new `tools/rpcbench.mjs` (server call cost, local Postgres).
- **Why:** client's `perf-online-brief.md`: frame pacing in fights, spawn hitches, realtime message rates.
- **Verification:** SwiftShader, CPU ms only, load 30-45. In-page A/B, 120 mobs: rigbatch sync 5.0→3.8 ms (-24%).
  30 monsters spawned in view: worst frame 330-590→49-142 ms (merges spread over ~25 frames). Far player: 4.37→1.00
  msg/s; presence verifies per sync with 30 players: 30→1. `online_rate` 6/6 (master: far rate and verify count
  fail). Pass: freeze, see_through, seraph_draws, hitreact, mob_marks,
  map_marks (24/0 on rerun; 23/1 under load, the fixed-wait flake), mouse_aim, perfhud, online_looks, online_mobs_r36,
  remote_vfx, npc_overlap, online_rate. online_sync 27/2 (master 25/4; the same "B sees A skill" and spot d cases
  fail on both). online_authority branch 38/3, 35/6 vs master 40/1, 39/2, 38/3 at the same load: sections a/b/c fail
  on both (K4). No SQL change.

## 2026-11-04 — GPU/CPU pass (branch `gpu-pass`, base 350f126)
- **Changed:** `seethru.js` no longer raycasts the far land or anything with a world radius ≥1000, and its candidate
  rebuild walks the scene without a closure (skips inside rigs). New `fxbatch.js`: particles drawn as one instanced
  mesh (`?nofxinst` = old path). New `shadowmerge.js`: still (frozen) casters of a town/site merged per 48 m cell
  for the shadow pass only (`?noshadowmerge` = off).
- **Why:** client's `gpu-brief.md`. Audit: see-through raycasts against the 80k-triangle far land were 54–66% of the
  busy main thread; particles cost one draw each; static props cost one shadow draw each.
- **Verification:** A/B interleaved on SwiftShader (CPU ms only): loop median quiet 251→17, town 143→49, 120 mobs
  230→53–106, particles 104→44 ms; fx scene draws 701→~275; Elaia shadow merge 303→262 draws. Frame pixel checks
  identical (Elaia: 1 pixel of 518k). Tests freeze, see_through, seraph_draws, mob_marks, mouse_aim, hitfx,
  hitreact, perfhud, online_looks, online_mobs_r36, remote_vfx pass; map_marks 23/1 is a fixed-wait timing flake
  under load (passes with longer waits). GPU ms not measured: needs the client's F3.

## 2026-11-04 — Studio setup: project documentation (branch `studio`, base 777e434)
- **Added:** root `CLAUDE.md`; `Documentation/` PROJECT_OVERVIEW, ARCHITECTURE, ROADMAP, BACKLOG, DECISIONS,
  KNOWN_ISSUES, RELEASE_NOTES, CHANGE_LEDGER, CONTINUATION_HANDOFF.
- **Why:** client's Studio Charter §3.1, §4.2, §8, §20.6 (small always-loaded context, evidence-based system map,
  one source of truth, continuation handoff).
- **Not changed:** no game, server, launcher or test code. Existing docs (`ENGINE.md`, `DESIGN.md`, `PROGRESSION.md`,
  `server/README.md`, `docs/*.md`, `hercules/README.md`) kept and linked. `.claude/` and
  `Documentation/AI_SKILLS_CATALOG.md` are owned by other setup agents.
- **Verification:** docs only; facts checked against the repository and the v37 handoff (`START-HERE.md`). No tests run.
- 2026-11-04 — NPC overlap fix (branch npc-overlap): shopkeepers, temple keepers, crowd figures and wandering townsfolk keep apart; Chiron/Guild Master/Banker reserve separate square spots online; click/[E] picks the person under the cursor. Test: `tests/npc_overlap.mjs` (0 overlaps in 37 campaign + 42 online places).
