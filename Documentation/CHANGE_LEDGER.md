# Change ledger

Durable record of intentional changes. One entry per piece of work (newest at the top): date, branch/commit,
what changed, why, verification. Keep entries to a few lines; details belong in commits and system docs.

## 2026-11-07 — Multi-hit lines: skills hit in ticks, numbers stacked (branch `multihit`, base eb0df59)
- **Changed:** `js/skilllines.js` (new): `LINES`, how many lines a damage skill's main blow lands in (168 skills: ordinary
  attacks 3-6, fast blades and big finishers 6-8, ultimates 8-15, skills that already rain 7+ blows 1-2); a smaller blow of
  the same skill by its share squared (at least 1); unlisted skills (Charge, Call Mount, the mage's basic spells, buffs,
  heals) and every basic weapon blow stay one hit; `lineGap` 45-70 ms. `js/main.js` `hitLines`: the blow's multiplier split
  evenly over its lines, each line its own crit roll (her chance and crit damage) and ±8% roll, so the expected total is the
  blow's; the items' pre/post, the weapon's specials, FX2D's star, shove/stun/stagger happen once with the first line
  (post and specials on the whole amount), lifesteal per line (same total); the later lines are `tick2` + `mline` on the
  game clock, never dropped by a skill that cuts in. `js/skillcore.js` passes the skill id and the blow's share;
  old skills are read off her cast. `js/entities.js`: a line's number goes into its column (`o.col`); a later line never
  shakes the camera, hops or staggers the foe again; `js/boss.js` its flinch once a blow. `js/ui.js` + `style.css`: one
  column a blow over the foe, lines bottom-up overlapping 6% (Roy: at most 10%), crits styled as crits, the column rises
  and fades as one, never before its last line is in; a second blow on the same foe starts its own column beside it; the dmgNums setting still hides them.
  `js/online/authority.js`: a line on another page's monster carries [k, i, n] after the 8 old fields (older pages read
  the 8), the runner stacks them too and never re-shoves on a later line. No server change (damage is client-side; the
  totals and the dungeon boss reports are unchanged).
- **Why:** Roy 07.11: "some damage attacks do ticks, not one hit, like today's MapleStory; numbers one above the other,
  overlapping at most 10%; each tick crits by the percentages, a high-crit rogue crits most of them."
- **Verification:** `multihit.mjs` (table, lines, totals crit off/natural, per-line crit 0/50/100% and low vs high crit,
  procs once, kill once, column geometry, second column, dmgNums off, two pages online: lines relayed, one column on the
  runner, hit points equal). Regression against master 348660f on a loaded box (load 25-60): attack_looks 150/1 (two mage
  buffs' looks overlap, no damage); skills_combat: the same checks fail on both (001 cast, budgets 018/096/024, 30-casts
  budget, the cut checks: casts refused under load), 085 and every damage count pass; skill_economy: the same sql and
  archer-lesson fails on both; remote_vfx 17/0; skills_cd could not load its base tree page on either (120 s goto timeout).
  Sheet: previews/multihit.png.
## 2026-11-06 — Trees: a tree kit, more kinds and sizes, denser land (branch `trees`, base 74a9b53)
- **Changed:** `js/treekit.js` (new): eight Greek species, two shapes each, from the wild's own parts (layered leaf clumps,
  knuckled bark, root flares, the leaf/bark shader): sapling (young broadleaf / young cypress, walk-through), fig, bay laurel,
  twisted dead tree / lightning-split snag, holm oak (and a wind-sheared one), Lombardy and white poplar (~11 m), and two
  landmarks: the ancient olive (~8 m tall, ~11 m wide, hollow) and the ancient cypress (~21 m, single or twin). `TREE_KIT`
  catalogue (size class, height, collider). `js/chunks.js`: the kit in the vegetation geometry; the old trees come in ages by
  a hash of the spot (young x.62-.78, old x1.18-1.35, colliders scale with them); `Chunk.grove`, a planting pass on its own
  random stream (8 m cells): denser woods, pine woods, meadows, olive land, scrub hills (x1.6 above 28 m), rows of cypress /
  poplar / plane 6.5-10.5 m off the roads, olives/figs/cypresses/laurels in a ring just outside villages and towns; it keeps
  6+ m from road centres, off paving, fields, town ground, water and the sites' reserved yards (2.5 m ring), and off every
  trunk; one shape a chunk for the kit's kinds (one draw each). Landmarks on the tall trees' pass (`TALL_P`, appended).
  The poplar and the landmarks use the tall trees' material (gentle whole-tree sway, see-through window). `vegKit()` now
  also returns `tallMat`, `tall(kind)`, `kinds`; `citykit.js buildTrees` plants any kind (the master-village mockups can
  reuse it); `poi.js` town/village yards also get figs, laurels and poplars (same random draws).
- **Why:** Roy 06.11: "more trees, in more sizes, more kinds, more impressive, more detailed".
- **Perf (headless swiftshader, quality high, master vs trees):** old wood (-718,-3218): trees 992 -> 1464, draws 60 -> 68,
  tris 2.24M -> 2.38M, render submit 4.0 -> 4.1 ms; olive country (-2094,952): trees 727 -> 905, draws 68 -> 69; Elaia
  219 -> 264 trees, draws 153 -> 152; online start 385 -> 448 trees, draws 101 -> 101.
- **Verification:** `trees.mjs` 26/26, `chunk_worker.mjs` 45/0 (worker = page, bit for bit), `city_exits.mjs`
  28/0, `startisle_flow.mjs` 45/0; `npc_overlap.mjs` 11/1: online Rhodos' priest of Aeolus inside a prop, the same
  failure on master (pre-existing, not trees). Sheet: previews/trees.png.
## 2026-11-06 — FX2D for every skill, on by default (branch `fx2d`)
- **Changed:** `js/fx2d.js` became a data-driven kit: the atlas holds tones, a palette row per skill (its `color`/`bg` +
  an element accent) colours them; `recipeOf(id)` picks the shape (arc/ring/burst/proj/line/bolt/dash/aura, as
  `online/remotefx.js`) and the element (catalog `el`; `ELEMENT` for the book/first skills; id/name words; hue) whose
  motifs it lays out (flames+embers, bolts+sparks, shards, drops, bubbles, leaves, rocks+dust, streaks, runes, twinkles,
  ink smoke), sized by reach, ultimates x1.3 and more. `skills.js castSkill` calls `g.fx2d.cast` on all three cast paths
  (a cut cast drops what had not shown), `main.js hitEnemy` gives a skill's blow an impact star (throttled), other
  players' casts too (`remotefx.js`, half, near the camera). Prometheus' Arc toned down (3 flames, 10 sparks, half-dissolved
  speed lines). One pool of 256 sprites, one draw call; a cast's budget shrinks as the pool fills. Mage basic spells and
  plain swings get no 2D (noise on every blow; hitfx.js marks swings). Pref `fx2d` (default on), Settings > Display
  button (he/en/es); `?fx2d=0/1` overrides for one page.
- **Why:** Roy 06.11 on the bluearc attempt: "looks great, a bit more subtle, run this concept on all our skills".
- **Verification:** `attack_looks.mjs` (all jobs) 151/0, `skills_cd` 26/0, `settings_v2` 58/0 (new button), `remote_vfx`
  17/0; `skill_economy` 114/21 = master's same 21 (lesson-walk + setup.sql checks); `skills_combat` 209/9: 8 are master's
  own (budget / cut, slow headless frames), `037` (Focus vs 18% buff) not reached by the master run (crashed earlier).
  Every skill cast once with the layer on: 154 campaign + 91 job skills, all show it except heal_breath_of_asclepius
  (not cast on the Hecate path the capture used). Sheets: previews/fx2d-all-1..7.png; clip: previews/fx2d-bluearc.gif.
## 2026-11-06 — FX2D: a hand-drawn 2D effect layer, first attempt on Prometheus' Arc (branch `fx2d`)
- **Changed:** `js/fx2d.js` (new): camera-facing flat sprites drawn pixel by pixel on one canvas atlas (hard alpha, a
  limited palette per skill, thin ink outline), moved and switched on a 12 fps beat, one pooled InstancedMesh (160
  sprites, one draw call). First skill: Prometheus' Arc (`skillbook.js bluearc`: `g.fx2d?.bluearc`, `g.fx2d?.impact` per
  foe struck): speed lines outside the 3D arc, flame licks, spark streaks + amber embers, ink smoke, impact stars.
  `main.js`: installs it only when `fx2dOn()` and updates it after `skillFx`. Off by default; `?fx2d=1` turns it on
  (remembered as localStorage `so.fx2d`), `?fx2d=0` off.
- **Why:** Roy 06.11 (a frame from Arcane): try 2D elements around one of V's skills; if it looks good, all skills.
- **Verification:** `tests/attack_looks.mjs warrior` 29/29 (one earlier run had a pose-drift fail on `war_heracles_club`,
  not touched here; the next run passed, and master's tree passed). Preview: previews/fx2d-bluearc.gif + .png (before/after).
## 2026-11-06 — Quest marks: gold '!', gold '?', grey '?', and the arrow for things (branch `questmarks`)
- **Changed:** `js/marks.js` HeadMarks: one mark a person, three kinds: '!' (gold, pulsing: a new quest at her level),
  '?' (gold, pulsing: done, the reward / the step ends with her), 'wait' (grey, still '?': under way); the dim '!' + level
  ('lock') is gone; new kind 'arrow' for a thing to use. GoalMark ("go here"): the quest arrow over the ground plate instead
  of the voxel '!'. `js/questarrow.js` (new): the one arrow art, shared by `mobmarks.js` (monsters), marks.js and the maps
  (`ui.js` `pi-qarrow`: map kind 'quest' = the followed goal; 'tutshop' now the '?'). `quests.js markNpc`: priority
  '?' > '!' > 'wait', '!' only when `available()` (level >= needOf(q)), nothing for a quest above her. `main.js`: a story
  spot at a person wears the gold '?' (Charon's markWho too), any other story / quest spot the arrow; explicit `sign` on
  the giants, the wounded man (offers: '!'), the online tutorial's elder and the campaign's priestess / old man ('?');
  `interiors.js` priest shows her real sign. Starting island (online) up to level 3: `markBoost(g)` / `MARKBOOST` (x1.5,
  higher, faster bob, brighter glow, a pulsing gold ring on the ground; the monster arrows grow too). Island guide:
  masters and boatman '?' (a step under way), the signs / quest / kill tips name the grey '?' and the red arrow (he/en/es).
- **Why:** Roy 06.11, MapleStory's model: grey '?' under way, gold '!' a new quest at her level, gold '?' complete; objects,
  places and monsters get our arrow, never '!'; the starting island marks stronger up to level 3.
- **Verification:** `tests/questmarks.mjs` (new, 41/41: each state, priorities, the arrow, the map sprites, the island boost
  at 1/3/4 and off the island, campaign + online dev start, no page errors); `startisle_guide.mjs` 16/16 (updated for the
  masters' / boatman's '?'), `map_marks.mjs` 24/24, `mob_marks.mjs` 25/25. Sheet: previews/quest-marks.png.
## 2026-11-06 — Map icons: hover labels and decluttering (branch `mapicons`, base dfc5169)
- **Changed:** `js/ui.js`: every world-map icon shows a small label (#maptip, the skill tooltip's look) on mouse hover or
  keyboard/controller focus ("Weaponsmith · Elaia", "Priest: skills", "Quest: <title>", "Waystone: <name>", "Dungeon: <name>",
  party members' names); a tap opens the card, which now has the same heading. The minimap's pins show it too
  (`ui.minimapTipAt`). `mapArrange` replaces `mapSpread`: icons laid out on screen by priority (V, goal, followed quest,
  quests, places fixed, travel pins, docks/ferries, caves last); quests and travel pins step aside with a thin leader line
  (`.mapleads`), shops and decorations fold into the icon they would cover ("+N"; a click on it zooms in; its label/card
  lists what is folded in); a town's trades fold into its sign until zoomed in. Icons scale with zoom (0.75 / 0.875 / 1,
  `--mks`); names keep off quests and places (go above their own icon, or wait for a hover); cave names show only up close.
  `js/maps.js`: trade pins carry `town`, online dungeon / boss cave pins `tip`. `js/i18n.js`: `UI.mk` in es, new
  cave/dungeon/bosscave/halls/chiron, `UI.mkTip`. `partymap.js`: members give `data-tip` instead of a native title.
- **Why:** Roy 06.11: hover over icons in town on the map; the map is too crowded.
- **Verification:** `tests/mapicons.mjs` (new) 51/51 (campaign en + he, online dev start en: hover / focus / minimap labels, no two icons on one another at three zooms, trades fold until zoomed in, leader lines, +N zoom, no page errors); `map_marks` 24/24, `questmap` 10/10, `minimap_north` 10/10, `pad2 campaign` 61/61. Sheet: `previews/map-icons.png`.
## 2026-11-06 — Basic blows on the move; mouse buttons bindable (branch `walkatk`, base dfc5169)
- **Changed:** `entities.js` Player: a basic blow (every style) and a held press before its charge no longer root her: she
  walks through it at `catalog.js ATK_WALK_MELEE` (1) with a melee weapon, `ATK_WALK_RANGED` (.65) while a bow draws, a wand's
  orb is cast, or a basic spell replaces the blow (`g.basicIsSpell`, set by `online/jobt1.js` (the spark) and `online/jobs/mage.js`
  (the tier spells); v2 wizard uses the same). No sprint mid-blow; walking, the step-in is skipped; she keeps facing the blow.
  The charged strike's wind-up stays planted. `models.js`: walking, a blow poses the upper body only (legs keep the walk, no
  footwork); `online/avatars.js` keeps remote legs walking under a blow. `keys.js`: `Mouse0..Mouse4` binding codes (defaults:
  left strikes, right shields; `withMouse` migrates older tables, saved flag `mb`), he/en/es names (`MOUSE_NAMES`).
  `input.js`: mouse buttons go through the table, only on the canvas (HUD clicks fire nothing); left still advances dialogue and
  a left click on someone in town still talks (`main.js`, edge `lmb`). `keyboard.js`: the mouse drawn beside the number pad
  (click a button, or press the real right/middle/side button with an action lifted). `main.js` mouse help names the binding.
- **Why:** Roy 06.11: "basic attacks can be done while walking; only an archer, or a wizard's basic spell, slows a little";
  "attacks must also be bindable to the left mouse button".
- **Verification:** `tests/walkatk.mjs` (new). See the branch report for the related suites.
## 2026-11-06 — Monster sounds, phase 2: each foe's own hit / knock / kill (branch `deathsfx`)
- **Changed:** Roy's picks wired in. `js/deathvoice.js`: `DV_PICK` (the one per-family table of the kill sound, B for all),
  `dieDef` (+10%, bosses / giants x1.9 more, a fade-away: releases x1.7 and +.14 reverb), `DV_HURT` / `hurtDef` (hit and knock
  cries in each family's B voice, measured levels), `DV_SFX`. `sound.js` registers them: `enemyDie` plays the kill groan
  (every Enemy death: campaign, online, kills by other players), `monHit` the cry, `deathAt` the Kraken. `hitreact.js` plays
  hit, or knock when the blow throws the foe back (`entities.js` passes heavy / staggering / strong-knock blows on a foe that is
  not heavy; a big hit's flinch counts too); per-foe gaps and the 'mon' group limit as before; `mon_hurt` only as fallback and
  for the Kraken's arms. Gone: `kill_blow` on the killing hit (its weapon impact stays, so a kill is not silent), its kithara
  string, `SFX.die`, `mon_voice` 'die'. Kampe / Echo (`boss.js`, `isle_foes.js`) and the Kraken and its arms (`ferry.js`) play
  their kill groan in place of `kill_blow`; `boss_roar` stays.
- **Why:** Roy 06.11: "B for all", "bosses / giants a bit stronger", "the kill about 10% stronger with a fadeaway", and the
  MapleStory model: every monster has a hit, a knocked-back hit and a kill sound, nothing generic over a death.
- **Verification:** `tests/deathvoice.mjs` (new, 62/62: kills and hits campaign + online + remote kill, no pluck, every sound
  rendered under the old death sound), `tests/hitreact.mjs` types/sound/time/online 31/31 (updated for the new cries),
  `tests/audio33b.mjs` basics/elaia 13/13, `tests/weapon_sounds.mjs` 38/38, `tests/playtest1.mjs` 46/46. Loudest kill (a boss)
  peak -13.2 dBFS vs the old death sound's -2.4.
## 2026-11-06 — Monster death groans, phase 1: options only (branch `deathsfx`, base 5bdbbe8)
- **Changed:** `js/deathvoice.js` (new, not imported by the game yet): 19 death-sound families (canines, big cats, boars, hoofed
  beasts, bears, small critters, birds, serpents, bugs/crabs, sea creatures, oozes, plants, fire, undead, spirits, humanoids,
  stone, giants, bosses), each with three soft groans A / B / C as pure `f(A, t, o)` on the audio.js engine (synthesized, no
  samples), sized by `o.k` / `o.w` (audiodata.js MONSTER_SIZES), a measured `vol` per candidate (`DV_TARGET`), and
  `deathFamilyOf` (+ `DV_OVERRIDE`) mapping audiodata.js `familyOf` onto them.
- **Why:** Roy 06.11: drop the string sound on every monster death (the kithara pluck in `audio.js SFX.kill_blow`, played from
  `entities.js Enemy.hit` and the bosses' `die`); give each monster a very soft groan of its own; he picks from the options.
- **Verification:** every candidate rendered offline through the game's audio.js (OfflineAudioContext, headless Chromium, raw
  master): peaks -18 to -31 dBFS (the string alone -13.8, today's full kill -2.4), loudest 50 ms RMS -28 to -39 (today -11),
  none clips. Audition page built outside the repo. Next: wire Roy's picks (sound.js enemyDie, kill_blow without the pluck).
## 2026-11-05 — No square of light round the artificer by Elaia's weaponsmith (branch `npclight`, base ff06cf4)
- **Changed:** `js/cast.js goldFlicker` flickers a flame part relative to the scale it was built at. The artificer's glowing
  ingot (`makeCrafter`, a `box()` part: unit geometry, its size in its scale) had its scale set outright to ~1 every frame, so
  a .1 m ingot became a ~1.6 m cube of unlit pale-gold light round her tongs. Cones and pivots (the other flames) were unaffected.
- **Why:** Roy 05.11 playtest: "an NPC next to the weapons NPC stands inside a square of light". The artificer (`crafter`) is in
  every town only online (`poi.js planFolk`), so it showed on the online dev start / test page that plays the prologue morning,
  not in a plain campaign save.
- **Verification:** `tests/playtest1.mjs` item 6: every flame on Elaia's people keeps its built size (campaign and online dev
  start), and what the artificer adds to a still frame is her own silhouette.
## 2026-11-05 — Controller pass 2: the whole game playable on a pad (branch `pad2`, base 552550d)
- **Changed:**
  - `js/gamepad.js`: two button layouts (Standard; Triggers: RT strike, A roll, B / LB skills, RB ultimate), stick deadzones with a
    rescaled edge and a sensitivity curve, invert Y, rumble on heavy blows (`rumble`, from `g.shake`), LB / RB = tabs and LT / RT =
    windows (console convention), D-pad wraps at a list's end, the focus comes back by itself when its button is disabled or
    redrawn, A on a text field opens the on-screen keyboard, the chat line opens it by itself, the world map pans with the right
    stick and zooms with LT / RT (a place chosen out of sight is centred), B in the sale window goes back to the wares.
  - `js/padosk.js` (new): on-screen keyboard (Hebrew / English / Spanish letters, Shift, Space, Delete, Done / Send) with quick chat
    messages; left to right in every language.
  - `js/aimassist.js` (new): aim assist for the controller and Keyboard only, never the mouse: a narrow cone (Low 12°, Standard 20°)
    around the right stick / walk / facing, a partial bend (50% / 70%), the foe handed on as the target only when the bent aim
    meets it; no foe outside the cone, to the side or behind. Used by `main.js aimPoint`, `skills.js castSkill`,
    `online/jobarms.js` (ranged blow), `online/jobt1.js` (spark); the aim mark shows the soft target (`mouseaim.js`). Client-side
    only: the server's rules are unchanged.
  - `js/prefs.js` + Settings > Controls > Controller (`main.js padSetHtml`): sensitivity, invert Y, vibration, button layout, aim
    assist (Off / Low / Standard, Standard default); he / en / es.
  - `js/padui.js`: Xbox pads were read as PlayStation ("Xbox Wireless Controller" matched "wireless controller"); keyboard keys drawn
    in hints (`<kbd>Enter</kbd>`, Esc, Space, the arrows) show the pad's own button while the pad is used (`swapKbd`); hint bars
    per window (map, keyboard). `ui.js`: the dialogue says "A to continue" (the pad's glyph). `sellwin.js`: selling the last piece
    no longer drops the focus. `controls.js` / `paddiagram.js`: the HUD labels and the controller picture follow the layout.
- **Why:** Roy 05.11: "it didn't work and it wasn't realistic to use it"; aim assist rule (assist, not an aimbot).
- **Verification:** `tests/pad2.mjs` (new: every flow by the pad alone, the assist cone, layouts, glyphs, mouse / keyboard after
  the pad), `tests/gamepad.mjs` (updated for LB / RB tabs, LT / RT windows).
## 2026-11-05 — Party dungeons 4 and 5: The Drowned Reliquary of Helike, The Starfall Abyss (branch `dungeon45`, base 9e1ba0e)
- **Changed:**
  - Dungeon 4 (levels 120-150, by Kastoria, boss Keteios) and dungeon 5 (150-200, by Chios, boss Ouranos Unmade, the endgame) built: their own lobby, NPC, realm, music, combat room, mechanic room (tide locks `Valves` / `Orrery`, both solo-safe), mini-boss (the Drowned Strategos / Asteria's Shade), boss gate, arena and reward room.
  - Bosses (`deepboss.js`, `keteios.js`, `ouranos.js`): 8 / 6 dangerous parts, 3 / 4 phases, enraged last phase with chained parts, soft enrage, breakable weak points (stagger + damage window or armour), arena-changing blows (flood, wave, undertow; falling plates, wells, beam), every blow telegraphed >= 0.8 s; a short look at the boss at its rise, each phase and its death (camera only, ~2 s).
  - HP (`tools/dungeon_calib.mjs`, a reference party of 6 and a weak party's 15-min ceiling): Keteios 1,334,563,500; Ouranos 2,284,871,700 (DESIGN.md §7.1). Loot tables in Roy's roller shape (existing items only).
  - Server: `20261127120000_dungeons_helike_starfall.sql` (their config rows with loot only, after 20261126120000; no function redefined); setup.sql regenerated.
  - Framework, small and backward compatible (merged onto dungeons 2-3's): `instance.js` (hook points `this.X = EXT[d.id]`, the boss's offset `d.bossOff`, the reward room's own name on the tracker), `lobby.js` (lobby / npc / lobbyTick hooks, before `LOOKS` / `NPC_RIGS`), `bosscore.js` (new DANGER kinds, `off` set, `wind2` lint), `texts.js` (room names, `MECH_TX.valves` / `orrery`), `tools/dungeon_calib.mjs` (new kinds, weak points, `weakCapS`); test fixes in dungeon 1's tests for every dungeon being built.
- **Why:** Roy 05.11, `party-dungeons-brief.md` §5-8; party cap 6 and loot shape (Roy's decisions via the coordinator).
- **Verification:** `tests/dungeons_deep.mjs` (node), `tests/dungeons_deep_flow.mjs` (browser, both dungeons solo), `tests/dungeons_deep_sql.mjs` (local Postgres); dungeon 1's three tests re-run (counts in the report).
## 2026-11-05 — Skills v2: buff stats in combat, buff looks settings, mobility cooldown (branch `sv2-set`; package U)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/stats.js` (one line in `install.js`): maxhp, evade, lifesteal, tenacity, reflect, Momentum and Wrath from v2 buffs are real numbers. The engine is wrapped from outside on instances (Hero.stats, Player.damage / slowBy, skillCore.strike / dot, items.post); no core file changed.
  - `js/skillsv2/settings.js` (one line in `install.js`): buff looks quality for self / party / enemy (full, reduced, off). It is a box in Settings > Display through `ui.volumePanel`, kept in `g.flags.sv2q` and in the browser.
  - `js/skillsv2/runtime.js`: a mobility skill's cooldown is its own move (`moveTime`, Roy 05.11), not 6-12 s; its gate closes no longer than the move.
  - RUNTIME_API.md §5, §8, §9.
- **Why:** IMPLEMENTATION_PLAN.md row U, and RUNTIME_API.md "Stats the engine lacks". Roy 05.11: the mobility cooldown rule; mobility levels 40/60/110/170/240 confirmed.
- **Verification:** `tests/skillsv2_stats.mjs`, `tests/skillsv2_settings.mjs` (new), `tests/skillsv2_runtime.mjs` (new `mob` section), skillsv2_catalog, skillsv2_buffs, skills_cd.
## 2026-11-05 — Shop: selling fast, a notice on pieces not for her, drops checked (branch `shop-fast`, base 965ea31)
- **Changed:**
  - `js/sellwin.js`: no question while selling. One click on Sell sells one piece at once (Shift: the whole stack; a
    double click or Enter on a row: one). Rows never move while the window is open; a sold-out row stays, greyed, its
    button "Sold" and dead. A "+N" floats up, coin sound, the top line says what sold. The Epic / Legendary guard (r37's
    question) is now in place: the first click arms the button ("Confirm?"), the second sells; Escape lets it go.
  - `js/shops.js`: `sellItems(…, { soon })` sends the sale window's save (online: the same `save_character_world` +
    `report_progress` as every trade) once the clicks stop (1.2 s) and on close (`flushSales`). No SQL, no server change.
  - Online (`js/online/jobs.js` `fitNote`, `jobshops.js` decorate, `ui.js` openShop, `shops.js` buy): another job's weapon or
    off hand, or her own job's piece over her stats, shows a red line on the offer (he/en/es) and, when bought, a message
    over the shop. The purchase still goes through.
  - Drops: checked, no filter by job (`drops.js` / `catalog.js rollItem`); nothing changed.
- **Why:** Roy 05.11 (shop-fast brief).
- **Verification:** `tests/shop_fast.mjs` (new), `tests/shop_sell.mjs` (its sell part rewritten for the new behavior),
  `tests/shop_fixes.mjs`, `tests/inv_drop.mjs`, `tests/inv_use.mjs`, `tests/items_test.mjs`.
## 2026-11-05 — Party dungeons 2 and 3, cap 6, loot for everyone (branch `dungeon23`, base 9e1ba0e)
- **Changed:**
  - Dungeon 2, *The Kabeiroi Furnace* (40-60, by Pylos): forge theme, levers + fire jets, the Forge Warden, Akmon (9.6 m, 7 parts, 4 phases, lava channels in the overheat).
  - Dungeon 3, *The Vault of the Anemoi* (80-100, by Rhodos): open-sky storm theme, ordered pylons + gusts, the Gale Herald, Thyella (8.4 m, 8 parts, 5 phases, the rim falls, the eye with four lightning rods).
  - Framework (additive): `bossparts.js` PartsBoss (10 new part kinds), realm `THEMES` / lobby `LOOKS` / `NPC_RIGS` hooks, `Pylons` + `makeMech`, shockwave rings / drags / moving and lane patches in `instance.js`, per-dungeon `obj` / `dx` lines, `DG.hitMax` per report.
  - Roy 05.11: dungeon cap 6 (social party stays 8); HP = 6 x reference x 420 for dungeons 1-3 (Rootmaw 519000 -> 801500); a `loot` table per dungeon (ETC + potions guaranteed, a gear roll of the band, any class), rolled and validated on the server; shown in the reward window (he/en/es). Shape: DESIGN.md §4.1.
  - Server: `20261126120000_dungeons_kabeiroi_anemoi.sql` (config update, `dg_roll_loot`, `dungeon_claim` / `dungeon_ack` replaced); setup.sql regenerated.
- **Why:** WP2 + WP3 of `Documentation/dungeons/IMPLEMENTATION_PLAN.md`; Roy's three decisions of 05.11.
- **Verification:** dungeons23_rules 104/0, dungeons23_flow kabeiroi 37/0 and anemoi 40/0, dungeons23_sql 30/0 (local Postgres 16); dungeon 1: dungeons_rules 112/0, dungeons_sql 75/0, dungeons_flow 46/1 under heavy machine load (SLOW=6). The one failure was the after-5-runs count, which counted world NPCs ('quiet' interactables, crowd meshes) that streamed in near the lobby, not dungeon objects. The check now leaves those out (it passes on the logged numbers).
## 2026-11-05 — Roy's playtest fixes: dress, fresh-start weapon, Charge, FPS options (branch `playtest1`, base 965ea31)
- **Changed:**
  - The black battle dress bought in the morning is hers at once. It goes into the satchel and is worn in the body slot.
    (`main.js ownDresses` runs every frame now. The online dev start keeps that dress as its one outfit.)
    Before, it was only drawn on her, and came into the satchel up to 60 frames later, unworn.
  - A new journey's V owns no weapon (`rpg.js Hero.bare`, from `main.js startGame`; also the online dev start's
    prologue). The hand slot and the satchel are empty, and she cannot fight until the morning's sword, her first weapon.
    `Hero.arm()` gives the spear if a town has no weaponsmith. Dev starts in a later chapter keep the spear.
  - Charge is learnt and on the bar from the start (`skillrules.js`: "the CHARGE you get at the start"). The morning's
    list is now sword, shield and dress (340 drachmas). The temple is off the list.
  - Settings > Display: the FPS limit is "Unlimited" or a number the player sets (30-360, slider + number field;
    `js/fpsopts.js`, `prefs.js` fpsCap / fpsCustom). A note says when V-Sync holds the rate.
- **Why:** Roy's playtest 05.11 (a fresh campaign).
- **Docs vs Roy:** DESIGN.md still names a starter weapon (`village_blade`). Roy's word wins: no weapon at the start.
- **Verification:** `tests/playtest1.mjs` (new; all five), `skills_cd` 26/0, shop / inventory / start-isle / perf tests (see the commit).

## 2026-11-05 — Party dungeons: framework + dungeon 1 (branch `dungeons`, base fbd0d53)
- **Changed:** BETA ONLINE party dungeons (`js/online/dungeons/`, off with `?nodungeons`, never in the campaign).
  - Five dungeons in the table. Dungeon 1, *The Rootbound Delve* (levels 20-30), is built end to end:
    - the lobby by Stymphalos: NPC Deiokos, his window, a gathering circle, a map mark;
    - party entry rules on the server, naming the member who blocks it;
    - an instanced realm with its own realtime zone, and a route of 7 rooms: waves, a solo-safe twin winch, a mini-boss, a ready check, the arena, the cache;
    - the boss Rootmaw: 5 parts, 3 phases, every blow telegraphed >= 0.8 s, an emergence, a stagger, a stuck/exposed core, an enrage, a death;
    - an HP bar with a phase strip; personal loot once per member; cleanup.
  - Server: `20261124120000_party_dungeons.sql`. It adds instance, member, reward and log tables and the `dungeon_*` RPCs. Boss HP is the server's tally of capped damage reports, and completion and reward are idempotent. A RESTRICTIVE realtime policy limits `zone:r.dg-*` to the roster.
  - `main.js`: install + update hooks; on rise, a realm with `keepFoes` keeps its monsters.
  - Calibration tool `tools/dungeon_calib.mjs`: Rootmaw HP 519000 = 4 x 308.9 x 420.
- **Why:** Roy 05.11, `party-dungeons-brief.md`.
- **Verification:**
  - `tests/dungeons_rules.mjs` 107/0 (node);
  - `tests/dungeons_flow.mjs` 47/0 (browser: solo run, phases, server hold, reward once, wipe, 5 runs without leaks, switch, campaign);
  - `tests/dungeons_sql.mjs` 74/0 (local Postgres).
  - Docs: `Documentation/dungeons/` (AUDIT, DESIGN, IMPLEMENTATION_PLAN).

## 2026-11-05 — Skills v2: the skill tree and its points (branch `sv2-tree`, base f26c431; packages T + S)
- **Changed (behind `?skillsv2=1`, off by default):**
  - `js/skillsv2/tree.js`: nodes from the catalog, points per TREE.md 3 (earned by level inside the tier, veteran
    points on the next advancement), learn rules, respec (free once per advancement, then 200 + 10/level drachmas),
    the wizard's major path (oath / pick; a changed oath gives her points back), carry-over of the old kit, the server's
    word (`adopt`), the gate (`validateTree`: no dead ends). `PRICE_MODE = 'points'` is Roy's one switch (TREE.md 5).
  - `js/skillsv2/treeview.js` (one line in `install.js`): the K window shows the five tiers as tabs (the wizard's in a
    Damage and a Support group, the move and ultimate shared in both), rows by prerequisite depth, connectors, category
    colours, costs, locks with their reason, a preview (jobtour.js reel), Learn / Reset / major path in the window.
  - `server/supabase/migrations/20261125120000_skills_v2_points.sql` (+ setup.sql): cost table generated from the
    catalog, `learn_v2_skill`, `respec_v2_skills`, `v2_tree_state`, backfill from `job_skill_learnt`. NOT applied.
- **Why:** skills-redesign brief 9; Documentation/skills-v2/TREE.md, IMPLEMENTATION_PLAN.md rows T and S.
- **Client before the migration:** learns stay on the device (world save `flags.sv2t`), queued, sent once the RPC exists.
- **Verification:** `tests/skillsv2_tree.mjs` (new), `tests/skillsv2_sql.mjs` (new, local Postgres), skillsv2_catalog,
  skillsv2_buffs, online_skilltree.

## 2026-11-05 — Soft particles, no flying cubes (branch `soft-fx`, base eef0dd3)
- **Changed:** every spark, chip, ember, mote and dust puff is a small soft round dot instead of a pixel-shaded cube:
  - `js/softfx.js`: one shared radial-gradient texture, `softSprite` / `softDot` helpers.
  - `entities.js` Particles + `fxbatch.js`: still one instanced mesh and one draw call, now camera-facing quads
    (4 vertices instead of 24) with one ShaderMaterial. Counts x0.6, life x0.85, colour tinted (no violet-grey
    shade), smooth fade. `?nofxinst` uses sprites.
  - The skill kit's `debris`, `trail`, `core`, seg10 `cube()`, seg01 `SK.box` motes, seg05/06 bead tethers,
    Nyx's dome stars, the blizzard flakes and the level-up motes (`fx.js`) follow.
  - The bow/weapon charge throws fewer motes and its rings are fainter.
  - Shaped boxes (beams, bars, props) are unchanged.
- **Why:** Roy 05.11 on `bow-preview.png`: "all the squares around the character ... take this out, make it into
  something much more subtle", game-wide.
- **Verification:** new `tests/soft_fx.mjs`; bow_draw, remote_vfx, attack_looks, hitfx, hitreact re-run.
  Preview: `fx-preview.png`.

## 2026-11-05 — Starting island (branch `start-island`, base 257f21a)
- **Changed:** online, new characters start on Prote, a hidden island in the north-east sea (`js/startisle.js`,
  `js/online/startisle/`). It has:
  - the old start village (same plan, statue, Kleon's tutorial);
  - Skala, a harbour hamlet;
  - the Circle of the five masters, each with a live demo using the game's own rig, animations and skill effects;
  - monsters of levels 1–6 only;
  - 7 quests (he/en/es) from level 1 to the level-9 letter for Chiron near Elaia;
  - a one-way boat to Elaia's quay with a fade.
  - The guide (`guide.js`) explains every step through `ui.tip`, gives advice toasts by her level, and puts the
    townsfolk's `!` / `?` head marks over the island's people.
  - Quest helper (whole game): only the current step can be followed; the giver only on the way back (`quests.js` `atGiver`).
  - The mainland's level curve stays anchored at the old start by Elaia.
  - SQL: `20261123120000_starting_island.sql` (Roy applies it; the boat works before it).
  - Rollback: `START_ISLE_ON` / `?oldstart=1`.
- **Why:** Roy's `starting-island-brief.md` and his 05.11 follow-up (very guided, marked quest monsters, the boat
  explained, the quest-helper rule).
- **Verification:** SwiftShader, local only.
  - New tests:
    - startisle_flow 45/0
    - startisle_spawns 9/0
    - startisle_existing 12/0
    - startisle_sql 16/0 (local Postgres)
    - startisle_guide 16/0
    - quest_helper_steps 13/0
  - Regressions passing:
    - chunk_worker 45/0, mob_marks 25/0, statue 22/0, minimap_north 10/0, potions 75/0
    - quest_exp 45/0, quest_parallel 26/0, quest_ui 67/0
    - start_fixes 15/0 (now with `?oldstart=1`), map_marks 24/0 (giver button only on the way back)
    - v31_world 14/14, jobs_tour 29/0
  - online_tutorial 31/1: now runs on the island. The one failure is the mouse-aim check, which base 257f21a also fails
    at this load (30/2).
  - Pre-existing failure, same on base 257f21a: online_bestiary 40/1 (two pages at the stream edge).
  - Load timeouts (the machine was at load ~40): npc_overlap ran out of time with 79 places checked, 0 overlaps.
    online_mobs 61/2: the `spots` ring check passes after the level-anchor fix, and rings 0–3 match base. The `scale`
    check failed while running at fps 0.4; it was not compared against base.
  - Not verified: real multi-client play against the live server, and a real GPU browser.

## 2026-11-05 — Skill rules: one skill under 10, no attack cooldowns (branch `skills-cd`, base 04db653)
- **Changed:** new `js/skillrules.js` (classes, rules); weapons.js / skillcat.js raise every pre-10 skill but Charge to 10
  (owned ones locked until then); attack skills cooldown 0 and damage x0.8, moves cooldown 0, buffs/heals/summons/ultimates
  unchanged; one shared gate of one basic blow per cast (scales with attack speed) plus a skill's own animation; skill blows
  give no mana back; online: Piercing Arrow -> Ricochet Arrow, no shared (non-job) skills (locked 'general', not sold).
- **Why:** Roy 05.11 (four requests and two clarifications). PROGRESSION.md "Skill rules".
- **Verification:** `tests/skills_cd.mjs` (new) and the related job / tree / quest tests against master (see the commit).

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
