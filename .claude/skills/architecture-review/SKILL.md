---
name: architecture-review
description: Analyze the cross-system impact of a planned change in Serpent's Oath and propose the safest evolutionary design. Use before changes that touch 3+ systems, change save/DB/network data shapes, move work between main thread/worker/server, or affect the release build.
argument-hint: "<planned change>"
---

# Architecture review: $ARGUMENTS

Read only what the change touches. The output is a recommendation, not code.

## Map the blast radius
List every system the change reaches, with file paths:
- **Game loop and state:** `js/main.js` (`loop()`, the global `__g`), `js/mode.js`, `js/flow.js`
- **World and streaming:** `js/world.js`, `js/chunks.js`, `js/chunkpool.js`, `js/chunkworker.js` (Worker; `js/workerenv.js`)
- **Rendering:** `js/render.js` (WebGLRenderer), `js/rigbatch.js`, `js/animlod.js`, `js/viewcull.js`, `js/models.js`
- **Gameplay:** `js/rpg.js`, `js/pacing.js`, `js/progress.js`, `js/skills*.js`, `js/cast.js`, `js/drops.js`, `js/quests.js`
- **Persistence:** `js/save.js` (campaign), `server/supabase/migrations/` (online; RLS + `SECURITY DEFINER` functions)
- **Online client:** `js/online/client.js`, `js/online/realtime.js`, `js/online/layer.js`, `js/online/authority.js`
- **Anti-cheat:** `hercules/` (signed into the release manifest)
- **Release build:** `launcher/build/build-content.mjs` (esbuild IIFE: no `import.meta.url`, CSS sheets folded into style.css), `launcher/tools/release.mjs`

## Check
1. **Data shapes.** Old saves, old DB rows and older launchers must keep working. Migrations are additive and re-runnable.
2. **Authority.** Anything that affects rewards, currency, items or stats in online play is decided or validated on the server.
3. **Coupling.** No new imports from gameplay into rendering internals, or the reverse. Reuse existing kits before adding a layer.
4. **Both delivery modes.** The dev server (plain ES modules) and the launcher build (IIFE, `file://`) both work.
5. **Performance.** The cost on the main thread per frame. The game is CPU-bound on render submission.
6. **Tests.** Which existing tests cover it (`/regression-test`), and what new test is needed.

## Output
The current design in 3 lines · 1 or 2 options with trade-offs · the recommended option with step order · risks and rollback · tests to add. Prefer incremental steps over rewrites. Record accepted decisions in the decision log under `Documentation/`, if one exists.
