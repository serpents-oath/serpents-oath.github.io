# Architecture (actual system map)

Snapshot of `master` at 777e434 (2026-11-04). Paths are repo-relative. "Inferred" marks conclusions not stated in
code or docs. Deeper references: `ENGINE.md` (the `g` object API), `DESIGN.md` (art + module contracts),
`PROGRESSION.md`, `server/README.md`, `docs/launcher-architecture.md`, `docs/skills-rework.md`, `hercules/README.md`.

## Shape
```
index.html ─ js/main.js ─┬─ campaign: world, RPG, story, quests, save.js (localStorage)
 (ES modules, three r180) └─ online (js/mode.js): js/online/* ── Supabase (Auth, PostgREST RPC, Realtime) ── server/supabase
launcher/ (Electron 43) installs signed content (game-manifest.json + .sig) from GitHub Releases, then opens index.html via file://
hercules/ runtime ships inside the content; website = separate repo serpents-oath.github.io (gh-pages)
```
No bundler in dev; `launcher/build/build-content.mjs` bundles with esbuild for releases. No npm deps for the game;
three.js and `@supabase/supabase-js` 2.117.3 are vendored in `js/`.

## Systems

### Boot, loop, modes
- **Does:** boots the page, home screen, main loop, camera, HUD sync, script API (`g.S`), loads online modules on demand.
- **Files:** `js/main.js` (2.7k lines, hub of everything), `js/mode.js` (campaign vs online: `?mode=online` or launcher's
  `window.soShell.mode`), `js/home.js`/`homescene.js`/`opening.js`, `js/flow.js`, `js/update.js` (`BUILD_ROUND`).
- **Data:** the `g` game object (see `ENGINE.md`); `g.updaters`, `g.flags`, `g.stage`.
- **Risks:** `main.js` is the integration point for nearly every system; merge conflicts concentrate there.

### World and streaming
- **Does:** 19.2 km square world (HALF = 9600 m), biomes, places, chunks with trees/rocks/grass, POIs, sea, sky/weather.
- **Files:** `terrain.js` (`PLACES`, height, biomes), `chunks.js` + `chunkworker.js` + `chunkpool.js` (64 m chunks,
  worker computes geometry), `overworld.js` (`World`: ground, collide, features), `poi.js`, `props.js`, `citykit.js`,
  `interiors.js`, `portals.js`, `sky.js`/`skydome.js`/`weather.js`, `water.js`/`sea.js`, `farland.js`/`vistas.js`.
- **Data:** terrain journal replayed by the worker; features built lazily by distance (`addFeature`).
- **Trees:** shapes in `chunks.js` (v23/v31 species) and `treekit.js` (06.11 kit: sapling, fig, laurel, twisted, holm oak,
  poplar, ancient olive, ancient cypress; `TREE_KIT` catalogue). Placement in `Chunk.plant` (FLORA/EXTRA), `Chunk.grove`
  (06.11: own random stream; woods, roadsides, village edges, hills), `Chunk.tall` (giants and landmarks). Reuse:
  `vegKit()` (every shape, materials, collider radii) + `citykit.js buildTrees(g, [{k, x, z, s}])`.
- **Tests:** `chunk_worker.mjs`, `v31_world.mjs`, `city_exits.mjs`, `see_through.mjs`, `trees.mjs`.

### Rendering and characters
- **Does:** low-res render target + post (depth outline, banded colour, Bayer dither, vignette); procedural toon rigs.
- **Files:** `render.js`, `models.js` (primitives, `mat()`, `humanoid`, `animateRig`), `cast.js`, `pxart.js`/`pxfx.js`,
  `rigbatch.js` (merges rig parts to cut draw calls; first merges capped at 3 ms a frame, `?rbnobudget`), `viewcull.js`, `animlod.js`, `seethru.js` (occluder translucency),
  `shadowmerge.js` (frozen casters merged for the shadow pass only), `fxbatch.js` (particles as one instanced mesh of soft dots, `softfx.js`),
  `wingflex.js`, `posevar.js`, `display.js`/`vsync.js`, `perfhud.js` (F3 overlay).
- **Risks:** performance is CPU-bound on render submission (F3 on the client's PC: town ~10-13 ms render CPU, GPU 6-8 ms).
  Real-GPU behaviour of the atlas is unverified (sandbox renders with SwiftShader).
- **Tests:** `perfhud.mjs`, `readability.mjs`, `wing_floor.mjs`, tools `tools/perf.mjs`, `frameprof.mjs`, `cpuprof.mjs`.

### Player, combat, skills
- **Does:** movement, collision, weapons and styles, combos, skills (Path of Ascent), hit reactions, projectiles.
- **Files:** `entities.js` (Player, Enemy), `rpg.js` (Hero, stats, loot), `weapons.js` (weapons + campaign `SKILLS`),
  `skills.js`/`skillcore.js`/`skillstd.js`/`skillkit.js`/`skilltree.js`/`skillui.js`, `skilldata/`, `skillpacks/`,
  `hitfx.js`, `hitreact.js`, `projectiles.js`, `collide.js`, `mounts.js`, `vehicles.js`, `ferry.js`.
- **Tests:** `skills_combat.mjs`, `skills_catalog.mjs`, `attack_speed.mjs`, `hitfx.mjs`, `hitreact.mjs`, `motion.mjs`.
- **Docs:** `docs/skills-rework.md`.

### Monsters and AI
- **Files:** `bestiary.js`, `monsterdb.js`, `species/` (ai, abilities, leader), `spawner.js`, `boss.js`, `giants.js`,
  `knights.js`, `horde.js`, `roamers.js`, `encounters.js`, `mlevels.js`, `foestyle.js`/`pxfoes.js`.
- **Monster drops (ETC):** tables in `monsterdb.js` (`dropsFor`: each species' materials, its signature trophy `sig_<id>`,
  a leader's `lt_<family>`); the items' names and icon families in `etc.js` (Roy 19.11: the "monster drops v1" files put
  on the existing ids), the drawn icons in `species/kit.js` `matIcon`. Online, every id must be on `private.ac_items`.
- **Tests:** `tests/monsters/mlevels.mjs`, `online_mobs*.mjs`, `mob_marks.mjs`, `etc_names.mjs` (drops, names, icons).

### Progression, items, economy (campaign)
- **Files:** `progress.js` (levels, grades, `CHAPTER_LEVEL`), `pacing.js` (`killExp`, `questExp`), `drops.js` (one drop
  table), `shops.js`, `fusion.js`, `potions.js` (+ `potionlook.js` names / `potionart.js` + generated `potionart_data.js` icon atlas, potions v1: `tools/potionicons_build.py`), `itemkit.js`/`gearkit.js`/`gear_*.js`, `satchel.js`, `sellwin.js`.
- **Docs:** `PROGRESSION.md`. **Tests:** `pacing_sim.mjs`, `verify_pacing.mjs`, `items_test.mjs`, `shop_*.mjs`, `potions.mjs`, `potions178.mjs`, `potions_v1.mjs`.

### Story, quests, NPCs
- **Files:** `story.js` (chapter beats, resumable), `quests.js` (side quests, tracker), `questlog.js`, `questitems.js`,
  `npcs.js`, `folk.js` (town crowds), `text.js`, `i18n.js` (`t({he,en})`), `waypoint.js`, `marks.js`/`mobmarks.js`.
- **Tests:** `quest_*.mjs`, `questmap.mjs`, `map_marks.mjs`.

### UI and input
- **Files:** `ui.js` (3.7k lines: HUD, windows, inventory, dialogs), `style.css`, `hudopts.*`, `winmgr.js` (draggable
  windows, snapping), `skillui.js`, `prefs.js`, `input.js`, `keys.js`/`keyboard.js` (bindings), `gamepad.js`, `padui.js`, `padosk.js` (pad keyboard), `aimassist.js`,
  `paddiagram.js`, `hover.js`.
- **Rule:** layout never mirrors for Hebrew; only text lines are RTL.
- **Risks:** controller overhaul is untested on a real pad. **Tests:** `gamepad.mjs`, `settings_v2.mjs`, `r33_ui.mjs`, `hudbar.mjs`.

### Audio
- **Files:** `audio.js` (WebAudio synthesis, no sample files), `music.js` (8-bit arrangements), `audiodata.js`, `sound.js`.
- **Tests:** `audio33b.mjs`, `weapon_sounds.mjs`, `tools/audio-check.mjs`.

### Saves (campaign)
- **Files:** `save.js` (3 slots in localStorage `serpents-oath-save-<n>`; claude.ai cloud storage when hosted there).
- **Data owner:** the browser / Electron userData (`%APPDATA%\SerpentsOath`). Online mode never writes these (`online/guard.js`).

### BETA ONLINE client (`js/online/`)
- **Does:** accounts, character select/creation, shared world, monsters, loot, jobs, stats, social, trade, bank, crafting, chat.
- **Entry:** `client.js` (Auth + PostgREST via fetch), `play.js` (enter/leave world), `layer.js` (installs online
  features, `g.rtFrame`), `realtime.js` (one Supabase Realtime socket, signed position messages; 5/s near others, 1/s when all are >300 m, `?rtnofar`), `authority.js`
  (one runner per shared monster), `shared.js`/`worldclock.js` (same weather/time for all), `netloot.js`, `mobs.js`.
- **Features:** `jobs*.js` + `jobs/` (4 jobs, tiers, lessons; `jobs/masterboss.js`: the job-4 duel with the path's master,
  gating the tier-4 quests' last 'back' step, a solo instance, `g.masterBoss`, arena hook `g.masterBossArena`; `mastervil.js`: the four
  masters' villages on the halls' sites (`mastertowns.js`: the rebuilt towns' plans, dressing and atmosphere, village175b; `villagelevels.js`: their walkable terraces and stairs as terrain decks; `hallwares.js`: each village's four sellers, the clothier's and potion seller's shelves, the halls' two extra armour sets, the sellers' map pins), `masterarea.js`: each master's own map entered from the village, where the duel is fought), `stats.js`/`balance.js`, `progress.js` (reports to server),
  `social/` (friends, party, guild, party frame), `trade.js`, `bank.js`, `craft/`, `chat.js`/`translate.js`,
  `remotefx.js` (others' skill VFX), `overhead.js` (names), `staffrole.js` (role from server), anti-cheat `acnotice.js`/`vacwatch.js`.
- **Dev:** `jobsdev.js` is an in-page stand-in of server RPCs for `?mode=online&play=1` and tests.
- **Data owner:** server rows; client caches. **Risks:** client-side stand-ins can drift from SQL (see KNOWN_ISSUES).
- **Tests:** `online_*.mjs`, `jobs_*.mjs`, `*_sql.mjs`, `online_rt_testkit.js`.

### Server (`server/supabase/`)
- **Does:** all online rules in Postgres: RLS + `SECURITY DEFINER` RPCs; Realtime channels; 2 edge functions
  (`ac-notify`, `chat-translate`).
- **Files:** `migrations/*.sql` (44, re-runnable, applied in order), `setup.sql` (generated by `make-setup.mjs`),
  `test/stack.mjs` (docker local stack), `test/db.test.mjs`.
- **Data owner:** accounts, characters, inventory, jobs, bank, trade, anti-cheat flags, roles (`staff_role`).
- **Risks:** live project `exyixhjorhrzunnrxqjs` is client-run only. Migration filenames carry timestamps up to
  2026-11-22, ahead of the calendar (inferred: used as an ordering sequence, not real dates).

### Launcher (`launcher/`)
- **Does:** Electron app: account sign-in (one "Sign in / Register": the email first, `public.email_registered` decides password
  step or registration; Google), install/verify/repair/update content from signed manifest,
  self-update (1.4.0+), news (site `updates.js`), launches CAMPAIGN/ONLINE through one `LaunchCoordinator`.
- **Files:** `app/main.js`, `app/lib/` (`install.js`, `manifest.js`, `launch.js`, `selfupdate.js`, `hercules.js`, `auth.js`,
  `account.js`, `winshape.js`, `stickykeys.js`), `app/ui/`, `build/` (`make-release.sh`, `build-content.mjs`, NSIS
  installer, mac builds), `tools/release.mjs` (pack/finalize/verify; copied byte-for-byte in the site repo workflow).
- **Trust:** `keys/release-public.pem`; the private key lives outside the repo.
- **Tests:** `launcher/test/*.test.mjs` (`node --test`), `e2e*.mjs` (Electron + xvfb). **Docs:** `docs/launcher-architecture.md`.

### HERCULES anti-cheat (`hercules/`, `js/hercules.js`, `launcher/app/lib/hercules.js`)
- Launch-path and file-integrity check + in-game badge; server checks in `*anticheat*.sql`/`hercules.sql` remain the
  authority. **Tests:** `hercules_badge.mjs`, `hercules_sql.mjs`, `launcher/test/hercules.test.mjs`. **Docs:** `hercules/README.md`.

### Tools (`tools/`)
- Viewer pages (`*-view.html`), sims (`jobsim_*.mjs`, `pacing`), perf probes (`perf.mjs`, `frameprof.mjs`), generators
  (`jobskills_gen.mjs` → `js/online/jobskills.js`), site tools (`tools/site/`: cinematic recorder, wiki generator
  `wiki-gen.mjs` → site `data.json`).
