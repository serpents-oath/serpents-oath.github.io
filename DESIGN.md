# The Serpent's Oath: open-world rebuild (shared design contract)

Every agent working on this repo reads this file first. It fixes the art direction, the file
ownership and the APIs between modules, so parallel work fits together without merge pain.

## The game today
- Browser game, three.js r180 vendored as ES modules (`js/three.module.min.js`), no bundler at dev time.
  Serve `/home/claude/game` with `python3 -m http.server <port>` and open `index.html`.
- Hebrew + English (`js/i18n.js`, `t({he,en})`), PC (WASD + mouse) and phone (touch).
- Heroine V (teal braids, black leather gladiator outfit, round sun-moon shield). Husband Rain was taken.
  Full story: `/mnt/project-files/medusa-game/ref/story-full.md` (Hebrew, 7 acts). READ-ONLY.
- Rendering (`js/render.js`): scene drawn into a low-res target (2–3 screen px per game px), then a post
  shader adds depth outlines, colour banding with light Bayer dither and a vignette. Characters get an
  inverted-hull outline via `addOutline` / `finish(r)`.
- Materials: `mat(color, opts)` from `js/models.js` (MeshToonMaterial with a 4-step ramp, cached by colour).
  `{basic:true}` for glowing/emissive bits, `{noShadow:true}` for tiny details, `{opacity}` for translucent.
- Primitives in `js/models.js`: `box(parent,w,h,d,color,x,y,z,opts)`, `cyl`, `tcyl(parent,rTop,rBot,h,...)`,
  `ball(parent,r,...)`, `cone`, `pivot(parent,x,y,z)`. WARNING: `box()` sizes the mesh through
  `mesh.scale`; never overwrite a box mesh's scale later (multiply instead) or it becomes 1×1×1.
- Units: 1 unit ≈ 1 m. Humanoids ≈ 1.85 tall, face +z, root at the feet. x = east, z = south, y = up.
- Camera: fixed high three-quarter MMO view (yaw π/4, pitch 0.98 rad, fov 30, ~30–40 units away). Things must
  read from above at small size: strong silhouettes, contrasting colour blocks, exaggerated heads/weapons.

## Art direction (applies to everything)
Follow the two reference images (view them with the Read tool):
- `/mnt/project-files/medusa-game/ref/characters-sheet.jpg`: the cast and the UI language.
- `/mnt/project-files/medusa-game/ref/V-reference.jpeg`: V herself.
Greek mythology in rich 16-bit painterly pixel art: bold dark outlines, saturated but earthy palette,
marble whites, bronze and gold trims, deep shadows; UI on aged parchment (#e7ddc4 family) with dark-brown
ink, Greek meander (key) borders, framed HP bars (red #bd2b2b / green #56c051 fills, dark frames),
skull-and-bat emblems as ornaments. Characters are detailed with accessories (belts, bracers, skulls, gold).

## File ownership (only edit files you own; read anything)
| Owner | Files |
|---|---|
| Engine (lead) | `js/main.js`, `js/entities.js`, `js/render.js`, `js/input.js`, `js/save.js`, `js/fx.js`, `js/levels.js`, `js/world*.js`, `js/terrain.js`, `js/chunks.js`, `js/water.js`, `js/sky.js`, `js/sites.js`, `js/poi.js`, `js/vehicles.js`, `js/portals.js`, `js/quests.js`, `js/rpg.js`, `js/text.js`, `index.html` |
| Audio agent | `js/audio.js` |
| Cast agent | `js/models.js`, `js/cast.js` |
| Props agent | `js/props.js` |
| UI agent | `js/ui.js`, `style.css`, `js/i18n.js` (UI strings only) |
| Arms agent | `js/weapons.js` |
| Bestiary agent | `js/bestiary.js` |
Viewer/test pages go in `tools/<agent>-*.html|js` (create the folder if missing). Never modify another
owner's file; if you need a change there, describe it in your final report.

## Module contracts

### js/models.js + js/cast.js (Cast agent)
Keep every existing export working (makeV, makeRain, makePhilon, makePriestess, makeRider, makeShade,
makeMimic, makeHound, makeRaven, makeHorse, makeStatue, makeHeart, animateRig, humanoid, box…, finish, pivot, sword).
- `equipWeapon(rig, {right, left}, style)`: attach weapon groups (from weapons.js) to `rig.handR`/`rig.handL`,
  remove the previous ones and the old `rig.sword`, show the shield only for style `'blade'`, set `rig.style`.
- `animateRig(r, dt, st)` additions (all optional fields):
  - `st.style`: `'blade'` (1-hand + shield, default) | `'twohand'` | `'polearm'` | `'dual'`. Attack poses per style,
    driven by `st.attackT` (0→1) and `st.combo` (blade 0..2, twohand 0..2 heavy, polearm 0..2 thrust/thrust/sweep, dual 0..3 fast alternating).
    Block pose per style (shield up / weapon guard / crossed blades).
  - `st.skill = {id, t}` (t 0→1): poses for `aegis` (shield thrust), `whirl` (full spin of the torso/body),
    `dash` (low lunge), `cast` (hand raised, for fate/heal/thunder), `slam` (jump + smash, for quake), `gaze` (palm forward).
  - `st.ride` (seated astride a horse, hands on reins, `st.rideBob` 0..1 gait phase), `st.sit` (seated on a bench),
    `st.drink` (t 0→1 potion to mouth), `st.cheer` (t 0→1 weapon raised, level up).
- Story cast (`js/cast.js`), all humanoids compatible with `animateRig` and `finish`:
  `makeMedusa`, `makeNamelessKing`, `makeHades`, `makeCerberus` (quadruped, three heads), `makeCharon`, `makePoseidon`,
  `makeTiresias`, `makeMinotaur`, `makeHesperid(i)` (i = 0,1,2 hair/dress variants), `makeZeus`, `makeAthena`,
  `makeLostSoul`, `makeSealGuardian(kind)` (`'stone'|'fire'|'water'`), `makeVillager(seed)` (wide variety),
  `makeBlacksmith`, `makeFisherman`, `makeShepherd`, `makeElder`.
- Horse: `makeSteed(coat)` (`'bay'|'black'|'white'|'chestnut'|'grey'|'dapple'`) returns
  `{root, body, neck, head, legs, tail, seat}` where `seat` is an Object3D at the saddle: putting V's root at
  `seat`'s world transform with `st.ride=true` must look right. `animateSteed(h, dt, {speed, turn, rear, graze})`,
  `speed` 0 idle, .35 walk, .65 trot, 1 gallop (proper leg sequencing, head bob, tail, mane).

### js/bestiary.js (Bestiary agent)
Enemies used by `Enemy` in entities.js. Each `make*()` returns a rig with at least `{root}`; humanoid ones
come from `humanoid()` and animate through `animateRig`; others export their own animate function.
`export const MONSTERS = { id: { make, animate, height, radius, flying?, quad? } }` with ids
`wolf, boar, harpy, skeleton, satyr, cyclops, crab, serpent, scorpion` (+ any extra you like).
Animation state the engine passes every frame: `{moving, speed, windup (≥0 while winding up), attackT (0→1),
flinch (0..0.35), stagger, fly}`. Also non-hostile critters: `export const CRITTERS = { sheep, goat, deer,
gull, fish, dog, chicken }` with `animateCritter(c, dt, {moving, speed, graze, fly})`.

### js/weapons.js (Arms agent)
- `export const WEAPONS`: the starter `'village_blade'` plus exactly 20 new weapons. Fields:
  `{ id, name:{he,en}, desc:{he,en}, style:'blade'|'twohand'|'polearm'|'dual', tier:1..5,
  rarity:'common'|'rare'|'epic'|'legendary', dmg, speed, reach, element:null|'fire'|'frost'|'lightning'|'poison'|'shadow'|'holy',
  trail:[mainColor, edgeColor], crit, special, minLevel }`. Starter: dmg 12, speed 1, reach 2.3.
- `makeWeapon(id)` → `{ right: Group, left: Group|null }`, grip at the origin, blade along +z (like `sword()` in models.js).
- `export const ITEMS` (potions `potion_hp`, `potion_mp`, plus ~20 quest items and trophies) with
  `{id, name, desc, kind:'potion'|'quest'|'trophy'|'key', color}`; `makeItemModel(id)` for world pickups.
- `export const SKILLS` (ids below) with `{id, name, desc, mana, cd, color}` and
  `iconFor(id)` → Promise<dataURL> for any weapon, item or skill (pixel-art 48×48, same post look, cached).
- Rarity colours: common #c8c2b0, rare #4aa3ff, epic #b46cff, legendary #ffb22e.

Skill ids: `aegis` (shield bash, stuns; needs style blade), `fate` (Thread of Fate: slows enemies around you),
`whirl` (Cyclone of Ares: spin attack), `dash` (Hermes' Stride: dash strike), `heal` (Prayer of Asclepius),
`quake` (Poseidon's Earthshaker: shockwave), `thunder` (Wrath of Zeus: lightning on nearby enemies),
`gaze` (Serpent's Gaze: petrify a cone). Keys: Q E R F (four slots), potions on 1 and 2.

### js/props.js (Props agent)
Every builder returns `{ root, colliders }`; colliders are local-space `{type:'circle',x,z,r}` or
`{type:'box',x,z,hw,hd,rot}`. Static props must survive `bake(group)` (merge meshes by material into few
meshes, keep vertex colours if used). Builders: `makeBoat()` (+ `animateBoat(b, dt, {speed, turn})`, `b.seat`),
`makeDock(len)` (+ `moor` local point), `makePortal(kind)` (`'underworld'|'sea'|'origin'|'olympus'|'realm'`, animated
swirl, `setPortalState(p,'sealed'|'open')`, `updatePortal(p, dt, t)`), `makeWaystone()` (+ `setWaystoneActive`),
`makeChest(rarity)` (+ `openChest(c)` animation), landmarks `makeOlympusTemple`, `makeUnderworldGate`,
`makeLibrary`, `makeLabyrinthEntrance`, `makeGoldenTree`, `makeWhirlpool`, `makeOmphalos`, and village/world props
(Cycladic house, stone farmhouse with terracotta roof, windmill, well, market stall, fence, cart, campfire, tent,
ruined columns, broken arch, standing stones, watchtower, roadside shrine, stable, bridge(len), quest board, signpost).

### js/audio.js (Audio agent)
Keep `audio.init/play/setMusic/setSfx/sfxPlay` and all existing sfx and songs. Add:
- `audio.footstep(surface)` (`grass|dirt|stone|sand|wood|water|snow|marble`), `audio.hoof(surface, gait)`.
- `audio.setLoop(name, gain)` continuous layers with internal smoothing: `sea, surf, wind, forest, birds,
  night, river, fire, portal, boat, sail, underworld, crowd`.
- New sfx names: `levelup, skill_aegis, skill_fate, skill_whirl, skill_dash, skill_heal, skill_quake,
  skill_thunder, skill_gaze, potion, item, chest, equip, quest_accept, quest_done, discover, map_open, map_close,
  inv_open, inv_close, portal_enter, portal_exit, fast_travel, whistle, neigh, snort, mount, dismount, board,
  splash, crit, heavy_swing, dual_swing, spear_thrust, fire, frost, poison, lightning, petrify, gull, bell, door`.
- New songs: `overworld_day, overworld_night, sea, mountain, town, danger, underworld, boss, olympus`.

### js/ui.js + style.css (UI agent)
Restyle everything in the sheet's language and keep the existing API (say, choose, narrate, card, toast,
prompt, objective, overlay/closeOverlay, setHp, setAlly, showHud, showPortrait, portraitCanvas, pauseBtn, objArrow).
Add: `setStats({hp,maxHp,mp,maxMp,exp,expNext,level})`, `setSkills(slots)` (4 entries
`{key,id,name,icon,color,cd(0..1 remaining),ready,mana}` or null), `setPotions({hp,mp})`, `levelUp(level)`,
`itemGet({name,icon,rarity,count})`, `discover(title, subtitle)`, `floatText(x,y,text,kind)` (screen px;
kinds `dmg|crit|exp|heal|lvl|miss`), `minimapCanvas` + `showMinimap(on)` + `setClock(hour 0..24)`,
`openMap({image, fog, markers, player, onPick})`/`closeMap()`/`mapOpen`, `openInventory({tab, data, onEquip,
onUse, onAssignSkill})`/`closeInventory()`/`invOpen`, `questOffer({giver,title,text,reward})` → Promise<boolean>,
`setTracker(list)`, `mapBtn`, `invBtn`. Touch controls markup is produced by `buildTouch` in input.js
(classes `.tb.atk .tb.dodge .tb.block .tb.use .tb.s1..s4 .tb.p1 .tb.whistle`); style them in style.css.
