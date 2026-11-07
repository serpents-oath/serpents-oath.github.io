# STATUS_C - audit pack, modules 04 / 05 / 06 / 11 / 12

Base: master a14f652, branch `audit-c`. Read-only audit; the running game was not changed. Live Supabase touched by SELECT only. Machine load 60-75 during the audit, so runtime profiling was not done (stated per card).

## 04 Monster AI - ISSUES FOUND
- Evidence: counted from code by node import; `tests/monsters/mlevels.mjs` PASS; `tests/pacing_sim.mjs` sections 1-6 ok. Docs: `04_MONSTER_AI_*.md`.
- Top findings: F04-01 online monsters are simulated by an elected client (design, S2); F04-02 `WILD_CAP=180` does not bound copies, boss-cave, dungeon, quest monsters, so 216-447 mobs in F3 is possible (S3); F04-04 one HP-plate texture per mob (S3); F04-05 no stuck detection (S3); F04-08 level-band rule is MET by data (good).
- Must NOT change: `mlevels.js` (night x1.3, leader 45% at +4, once, never stacked), AI leash values, authority election, `MOB_RULES`, the seeded `mobspots.js` identical spots.

## 05 World streaming - WORKING
- Evidence: code reading only (chunks, chunkpool, chunkworker, farland, render, rigbatch). No runtime profile (NOT MEASURED, steps in `05_..._TEST_MATRIX.md`).
- Top findings: F05-01 streaming design sound (good); F05-02 CPU cost most likely follows scene nodes and mob objects, not draw calls (106-126 draws is low) (LIKELY, defer to perf3); F05-03 HP-plate textures dominate `tex 919`; F05-05 leak over time UNKNOWN.
- Must NOT change: CS/RES, loadR/keepR, worker protocol, low-res render target and look `f`, worldvis assets.

## 06 Progression and balance - ISSUES FOUND
- Evidence: live SELECT of `exp_curve`, `online_config`, job functions vs client; md5 of the `need` list identical (299 levels); `tests/jobs_stats.mjs math` 31/0; `tests/quest_exp.mjs formula levels` 19/0; throwaway time-to-level simulation. Docs: `06_PROGRESSION_AND_BALANCE_*.md`.
- Top findings: F06-01 online runs the campaign curve, faster than the 3,300 h plan (design gap, S3); F06-02 low-level boost lives in client and server and must stay in step with playtest2 (S3); F06-04 legendary gear needs 83-95% of all stat points (S3); F06-05 stat requirement for gear is client-only (S3); F06-03 job gates identical client and server (good).
- Must NOT change: `exp_curve`, `job_advance`, `TIER_LEVEL`, `ADVANCE_PRIMARY`, stat-point totals, `private.exp_level_boost` (until playtest2 lands, then change together).

## 11 UI/UX/accessibility - ISSUES FOUND (no urgent)
- Evidence: static inventory (`keys.js`, `winmgr.js`, `style.css`, `prefs.js`); readability kit at 1280x720 en campaign: 23 PASS / 0 FAIL, then the browser was killed by memory pressure at the map screen (rest NOT RUN). 1080p/1440p/3440x1440 sweeps NOT MEASURED.
- Top findings: F11-01 no UI scale, CSS breakpoints only for small screens (S3); F11-02 no colour-blind or high-contrast option (S3); F11-04 two focus-ring gaps (S4); F11-05 `P` means pause in campaign and party online (S4); F11-07/08 window manager and rebindable keys are good.
- Must NOT change: HUD option 8, temple slot design, window manager, key defaults, tooltip +20%, layout direction (never mirrored).

## 12 Audio and effects - ISSUES FOUND
- Evidence: static review of `audio.js`, `sound.js`, `fxbatch.js`, `entities.js Particles`; no runtime recording (NOT MEASURED). Docs: `12_AUDIO_AND_EFFECTS_*.md`.
- Top findings: F12-01 general `Particles` has no ceiling (S3); F12-02 music scheduling shares the main thread, 0.12 s look-ahead (LIKELY, S3); F12-03 voice cap drops newest, no priority (S4); F12-04 no UI-sound slider (PARTIAL); F12-05 no permanent-loop path found (good).
- Must NOT change: single AudioContext, `MUSIC_RULES` timings, the `main.js:1481-1520` fallback selector, public-domain crowd recording.

## Nothing urgent
No data-loss, security-exposure or crash risk was found in these five modules.
