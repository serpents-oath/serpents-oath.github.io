# Continuation handoff

Read this first in a new session. Update it at the end of significant work (replace, don't append history).
**Last updated:** 2026-11-04, studio setup. Facts are from the repository unless marked *(lead)* = told by the lead
session, or *(inferred)*.

## Where things are
- **Campaign difficulty (Roy 03.12):** four permanent tiers per save; catalog `js/campdiff.js`, memory record `Documentation/CAMPAIGN_DIFFICULTY_MEMORY.md`, tests `tests/difficulty.mjs`.
- **Active workspace (client):** `C:\Users\roybn\OneDrive\Desktop\רועי\SerpentsOath` (Windows, OneDrive),
  `core.autocrlf=false` *(lead)*.
- **Sandbox (provenance):** main checkout `/home/claude/game` on `master`; task worktrees under `/home/claude/wt/<branch>`.
- **Git:** `master` HEAD 097c017 (merge of `mouse-aim`). This docs work: branch `studio` from 777e434.
  The main checkout has untracked files: `.claude/` (being set up by another agent) and loose screenshots
  (`*.png` at the repo root, e.g. `shot_00.png`); `.gitignore` covers only `0/` and `0*.png`. Not touched.
- **Remote:** releases go to `serpents-oath/serpents-oath.github.io` (GitHub Releases + `gh-pages` site).

## What the game is
See `PROJECT_OVERVIEW.md` (campaign + BETA ONLINE on Supabase, Electron launcher, HERCULES, website) and
`ARCHITECTURE.md` (system map).

## Release state
- **Published:** v37 = build round 37 (`js/update.js BUILD_ROUND = 37`), launcher 1.7.0 *(lead; matches repo)*.
  v37 required `1-v37-setup.sql` run first (`/mnt/project-files/serpents-oath/upload-v37/START-HERE.md`).
- **On master, unreleased:** listed in `BACKLOG.md` "Done on master" and `RELEASE_NOTES.md` "Unreleased".

## Recent work (git, 2026-11-03..04)
Map/quest marks, mob marks, shop selling, Temple of the Four Paths, see-through v1→v2, perf (off-view monsters,
villager batching), remote VFX, no HP bars over players, wing-sink fix, controller + side menu, small fixes (minimap,
Shift-run, parallel quests, combo length), launcher min size, wiki generator, mouse-aim (merged 097c017).
*(lead)* said mouse-aim was in progress; the merge suggests the main part is done — confirm.

## Incomplete / broken / blocked
`KNOWN_ISSUES.md` K1-K10. Most important: K1 (`setup.sql` second paste fails on `rt_who` return type), K7
(CPU-bound render submission), K9 (controller untested on real hardware).

## Tested
Docs-only round; no tests run. Per the lead and test headers: game tests are node scripts in `tests/` (headless
Chromium + SwiftShader, so no real-GPU numbers); known failures K2-K5. Real FPS comes only from the client's F3 Copy.

## Decisions to respect
`DECISIONS.md` and the client rules in `CLAUDE.md` (Hebrew to the client, no DB writes, client publishes releases,
no release unless asked, roles DB-only, private key never touched, no unrequested files).

## Recommended next tasks
1. **Main character look preview** (P2). Input: `/mnt/project-files/serpents-oath/look-reference.mp4`. Systems:
   `js/models.js`, `js/cast.js`, `js/pxart.js`, `js/render.js`. Accept: a preview the client can open (flag or
   `tools/` viewer) next to the current look; default look unchanged until he approves; no perf regression in
   draw calls (`rigbatch` still merges her).
2. **GPU optimization** (P2). Brief: `/mnt/project-files/serpents-oath/gpu-brief.md`. Systems: `render.js`,
   `rigbatch.js`, `viewcull.js`, `chunks.js`, `perfhud.js`. Accept: measured before/after (draw calls, render CPU ms
   via `tools/perf.mjs`/F3) in town and in a busy online zone; no visual change unless agreed.
3. **K1 fix** (P2): make `setup.sql` paste twice cleanly; verify on the local stack at v37 state, twice in a row.
4. **v38 prep** only when the client asks: run the tests near every unreleased change, write SQL + Hebrew START-HERE.

## Unknowns (do not treat as facts)
- Whether the Windows workspace has Node, Python, Playwright/Chromium or docker; test defaults point at sandbox paths.
- Whether the live DB is exactly at the v37 migrations (client said he would run `1-v37-setup.sql`; not verified here).
- Cause of K2 (`trade_sql`) beyond "jobKit stand-in" *(lead)*.
