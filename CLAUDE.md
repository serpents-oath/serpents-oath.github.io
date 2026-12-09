# The Serpent's Oath — project instructions

**RULE ZERO (Roy, 06.11): change nothing Roy did not ask for.** Never remove, replace, move, rename, restyle, re-time or
"simplify" any existing feature, control, text, rule, skill or name that the request does not name, even if it looks
unused or in the way. If a task seems to need it, leave it and ask Roy. Before merging, read every changed and deleted line
outside the asked-for scope and revert what was not asked for.

Greek-myth 3D pixel-art action RPG in the browser (three.js r180, plain ES modules, no bundler in dev).
Two games in one page: the **campaign** (story, local saves) and **BETA ONLINE** (Supabase backend). Shipped through
an Electron **launcher** that installs signed game content from GitHub Releases. Owner/client: Roy.

Read only what the task needs. Knowledge lives in `Documentation/` (start with `CONTINUATION_HANDOFF.md`).

## Client's standing rules (non-negotiable)
- Talk to the client in **Hebrew**. Code, comments, commits and docs stay in English.
- UI layout is **never mirrored** by language: only text lines go RTL in Hebrew, the layout stays as in English.
- **No Hebrew file names** inside zips or release files.
- **Never write to the live Supabase DB** (project `exyixhjorhrzunnrxqjs`). Read-only checks only when asked. Schema
  changes are delivered as SQL files the client runs himself in the SQL Editor.
- The client **publishes GitHub releases himself**. Do **not** build a release unless he asks for one.
- ADMIN / GM roles exist **only in the DB** (`staff_role`, `profiles.is_admin`); never grant them in client code.
- Release signing **private key is not in the repo**. Never copy, print, move or commit it. Only
  `launcher/keys/release-public.pem` is committed.
- Do not create files the client did not ask for (screenshots, reports, extra docs).
- Facebook sign-in was dropped (launcher v5): Google + email only. Terms/Privacy wording about it is the client's call.

## Workspace
- Client's copy: `C:\Users\roybn\OneDrive\Desktop\רועי\SerpentsOath` (Windows, OneDrive). `core.autocrlf=false`: keep LF.
- The repo has no `package.json`; there is nothing to `npm install` for the game.
- Branch per task, merge to `master`. Commit only when asked or when the task says so.

## Run the game locally
```
python3 -m http.server 8765          # from the repo root, any free port
http://localhost:8765/index.html?play=1&lang=en&nohow=1&nosave=1
```
Useful params: `mode=online` (online dev start: no sign-in, in-page stand-in server `js/online/jobsdev.js`),
`lvl=N`, `god=1`, `x=..&z=..`, `place=<id>`, `hour=..`, `stage=..`, `touch=1`, `perf`. Console: `__g` = game object.
More in `ENGINE.md`.

## Tests (no runner; each file is a script that prints pass/fail)
- Game tests: `PORT=<free port> node tests/<name>.mjs` — most start their own static server (`tests/jobs_testkit.mjs`).
  A few say in their header that they need one: `python3 -m http.server PORT` from the repo root first.
- Browser: headless Chromium via `playwright-core`; override with `PW_CORE=<.../playwright-core/index.mjs>`
  (some files read `PW`) and `CHROMIUM=<chrome path>`. Defaults point at this sandbox's paths.
- `*_sql.mjs` tests run against a local Postgres (`tests/sql/pg.mjs`, `tests/sql/supabase_stub.sql`).
- Server: `node server/supabase/test/db.test.mjs` (docker Supabase stack, ports 54340-54343, run one at a time).
- Launcher unit tests: `node --test launcher/test/<name>.test.mjs`. E2E (`launcher/test/e2e*.mjs`) need Electron + xvfb.
- Read a test's header comment before running it: it states its port, prerequisites and what it checks.
- Which tests for a change: `node tests/pick.mjs [git range]` prints the smallest set (map: `tests/testmap.mjs`); `--run` runs
  them one browser at a time and skips the 3D draw for the tests listed as draw-free (`NODRAW=1`, about 10x the game speed here).
- Always run the tests nearest to what you changed; say exactly what ran and what did not.

## Database changes
- New schema = a new file in `server/supabase/migrations/` (re-runnable: `if not exists`, `create or replace`,
  guarded policies). Then regenerate: `node server/supabase/make-setup.mjs` (`--check` fails if stale).
- New functions: `security definer set search_path = ''`, check `auth.uid()`, revoke from public/anon, grant narrowly;
  admin functions start with `perform private.require_admin();`. Rules: `server/README.md`.
- Online rules are enforced server-side; the client is never the authority for EXP, items, coins, roles.

## Release (only when the client asks)
- Version name (binding, Roy 15.11): `BUILD_VERSION` = `1.` + the date Roy PUBLISHES it, DDMMYY, in Israel time; the tag is `v<BUILD_VERSION>`. Never name a package with a date that is not its publish day. Roy publishes around 17:00 Israel time and plays in the evening. A second package on the same day keeps that day's version (higher `BUILD_ROUND`; Roy replaces the files of that day's release); work finished after that day's upload is named for the next day.
- Bump `BUILD_ROUND` in `js/update.js` (tag = `v<round>`); bump `launcher/app/package.json` version only if the
  launcher changed.
- `launcher/build/make-release.sh OUT_DIR` builds content + launcher packages + signed manifest.
- Deliver: release files + SQL + a short Hebrew `START-HERE.md`. He runs the SQL, then publishes. Steps:
  `docs/launcher-architecture.md` § Release steps.
- Where a package goes (Roy 09.12): every new package is also saved straight into his game folder on his PC, in its
  own folder `C:\Users\roybn\OneDrive\Desktop\רועי\SerpentsOath\GITHUB UPLOAD\v<BUILD_VERSION>\` (zip + SQL +
  START-HERE.md), through the remote-device file tools. Files over 25 MB go across in parts and are joined there,
  then checked by sha256. If his PC is not connected, keep the package in `/mnt/project-files/serpents-oath/` and
  copy it there as soon as it is. Nothing else in that folder is touched.

## Architecture in one screen
- `index.html` → `js/main.js` (boot, main loop, camera, HUD, script API `g.S`). `js/mode.js` picks campaign/online.
- World: `terrain.js` (heightfield, `PLACES`), `chunks.js` + `chunkworker.js` (streamed 64 m chunks), `overworld.js`,
  `poi.js`/`props.js`, `sky.js`, `water.js`, `sea.js`. Render: `render.js` (low-res target + outline/dither post),
  `models.js`/`cast.js` (procedural rigs), `rigbatch.js`, `viewcull.js` (draw-call/CPU savings).
- RPG: `rpg.js`, `entities.js`, `weapons.js`, `skills*.js`, `progress.js`, `pacing.js`, `quests.js`, `story.js`,
  `ui.js` (HUD/windows), `input.js`/`keys.js`/`gamepad.js`/`padui.js`, `save.js` (localStorage slots), `i18n.js`.
- Online: `js/online/*` (loaded only in online mode; `guard.js` blocks campaign saves). `client.js` (REST),
  `realtime.js` + `layer.js` (one websocket), `authority.js` (shared monsters), `jobs*.js`, `social/`, `trade.js`,
  `bank.js`, `craft/`. Server: `server/supabase/` (migrations, edge functions, tests).
- Launcher: `launcher/app` (Electron main, `lib/`, `ui/`), `launcher/build`, `launcher/tools/release.mjs`.
- Anti-cheat client package: `hercules/` (manifest-checked at release). Website repo is separate (`gh-pages`).

## Code conventions (observed)
- Plain JS ES modules, 2-space indent, long lines (~120-140), English comments that cite the client's request
  ("Roy 03.11: ...") at the top of a module. Keep that header up to date when behavior changes.
- Campaign tables are never changed by online code; online layers sit on top (`js/online/jobskills.js` etc.).
- Per-frame work stays small (also runs on phones). Performance is CPU-bound on render submission: count draw calls.
- `box()` in `models.js` sizes via `mesh.scale`; never overwrite a box mesh's scale (multiply).

## Safety
- Work only inside the repo/worktree. Never `rm -rf` with globs or variables. Disk is tight; keep large outputs in
  the scratchpad and delete them.
- Never put secrets (service_role key, DB password, private key) in code, logs or chat. The anon/publishable key in
  `js/online/config.js` is public by design.

## Documentation
- `Documentation/PROJECT_OVERVIEW.md` — what exists · `ARCHITECTURE.md` — system map · `ROADMAP.md`, `BACKLOG.md`
- `KNOWN_ISSUES.md`, `DECISIONS.md`, `RELEASE_NOTES.md`, `CHANGE_LEDGER.md`, `CONTINUATION_HANDOFF.md`
- Older focused docs: `ENGINE.md` (game object API), `DESIGN.md` (art direction, module contracts),
  `PROGRESSION.md` (levels/EXP math), `server/README.md`, `docs/launcher-architecture.md`, `docs/skills-rework.md`,
  `hercules/README.md`. Update the relevant one when you change that system; record changes in `CHANGE_LEDGER.md`.

## Studio tools
- Skills (`.claude/skills/`): `/studio-start`, `/feature`, `/bugfix`, `/architecture-review`, `/performance-audit`,
  `/visual-review`, `/gameplay-review`, `/regression-test`, `/release-check` (only when the client asks for a build),
  `/documentation-update`; vetted external: `threejs-performance`, `threejs-shaders`, `supabase-postgres-best-practices`.
  Catalog and provenance: `Documentation/AI_SKILLS_CATALOG.md`.
- Agents (`.claude/agents/`): technical-architect, gameplay-engineer, rendering-performance-engineer,
  online-backend-engineer, ui-ux-techart, qa-release-engineer. Use the fewest that help; the lead integrates and verifies.
- Live dashboard: opens on session start (http://127.0.0.1, see `Documentation/STUDIO_DASHBOARD.md`). Set milestones
  with `node .claude/studio-dashboard/update-state.js milestone "<task>" <phase> [pct]`; percentages are estimates.

## Performance (binding, Roy 14.11)
Target 160 FPS on Roy's PC (6.2 ms per frame on the main thread; the game is CPU-bound, not GPU-bound). Before building
anything that draws or runs every frame, read and follow `Documentation/PERFORMANCE_RULES.md` (budgets: <= 100 draw calls
per view, no per-frame allocations, nothing static in the per-frame graph, measure before/after and write the numbers in
the ledger).
