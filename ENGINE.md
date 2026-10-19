# Engine contract for the open-world modules

The lead owns js/main.js, js/overworld.js, js/entities.js, js/rpg.js, js/terrain.js, js/chunks.js, js/sky.js, js/water.js,
js/maps.js, js/text.js, js/input.js, js/story.js, js/quests.js, js/portals.js. New engine modules and their owners:
js/poi.js (props agent), js/vehicles.js (cast agent), js/spawner.js (bestiary agent), js/skills.js (arms agent).
Read js/main.js for how each module is called. Never edit a file you don't own; put requests in your final report.

## Running the game
- Local server: port 8765 serves /home/claude/game (start your own on another port if it is down).
- `index.html?play=1&lang=en&nohow=1&nosave=1` skips the title. Extra params: `x=..&z=..` start position,
  `place=<PLACES id>&dx=..&dz=..`, `hour=..`, `stage=..`, `lvl=..` (all weapons/skills), `god=1`, `touch=1`.
- `window.__g` is the game object `g` in the console; `window.__S` the script API.
- The world is big (HALF = 9600 units = 1 m each; V walks 5.4 m/s). Places: `T.PLACES` in js/terrain.js
  (`{id, x, z, r, kind: home|city|town|village|landmark|sea, coast, dock?: {x, z, ang}, name, sub}`), filled by `T.initTerrain()`.

## The game object `g` (from main.js)
- `g.scene`, `g.time` (s), `g.cutscene` (bool: no player control), `g.paused`, `g.state` ('title'|'loading'|'play').
- `g.world` (js/overworld.js `World`):
  - `ground(x, z)`, `waterLevel(x, z)` (null on dry land), `depthAt(x, z)`, `biomeAt(x, z)` (T.B enum), `inBounds(x, z)`,
    `surfaceAt(x, z)` (footstep surface), `walkable(actor, ox, oz, nx, nz)`, `resolve(pos, r)` (push out of colliders).
  - `addSurface(x, z, r, kind)` (footstep surface override: 'marble'|'wood'|'stone'|...).
  - `addFeature(f)` / `removeFeature(f)`: lazily built things. `f = {id, x, z, r, keep?, realm?, build(world) -> {root, colliders, lamps, update(dt, t), dispose()}}`.
    Built when the player comes within `f.r`, dropped beyond `f.r + 60` (unless `keep`). `colliders` are WORLD-space
    (`{type:'circle', x, z, r}` or `{type:'box', x, z, hw, hd, rot}`; use props.js `collidersToWorld`). `lamps`: `[{x, y, z, color, r, i, flicker}]`
    lit at night by the sky's lamp pool. `f.onBuilt(b)` / `f.onUnbuilt()` hooks are optional.
  - `chunks.reserve(x, z, r)`: no random trees/rocks there. `T.addFlat(x, z, r, fall, h?)`: flatten ground for a pad.
    Both MUST be called at registration time (before chunks are built), i.e. inside `registerPOIs(g)`.
  - `sky`: `hour` (0..24, 1 game hour = 60 s), `isNight`, `night` (0..1), `addLamp(l)`, `removeLamp(l)`.
  - `realm`: non-null inside another world (portal realm); `enterRealm`/`leaveRealm` are the portals module's.
- `g.player` (entities.js `Player`): `pos` (Vector3), `facing` (rad, 0 = +z), `rig`, `anim` (state passed to `animateRig`),
  `hero`, `radius`, `dead`, `busy()`, `moveBy(dx, dz)` (collision-aware), `snapGround()`, `update(dt, ctl)`,
  `mounted` (the steed object while riding, else null), `boat` (the boat object while sailing, else null), `inv` (invulnerable s).
- `g.hero` (rpg.js `Hero`): level, hp/maxHp, mp/maxMp, weapon, `W` (weapon data), items, skills, slots, cds.
- `g.enemies` (array of `Enemy`), `g.allies`, `g.critters` (array; each must have `update(dt)` and be removable),
  `g.spawnEnemy(type, x, z, {level?, elite?, night?, story?, aggroBonus?, spawnFx?})` → Enemy (level defaults to the region's).
  Enemy: `pos`, `dead`, `state` ('spawn'|'idle'|'return'|'chase'|'windup'|'attack'|'stagger'|...), `dispose()`, `elite`, `level`, `type`.
- `g.addInteract({pos, label, r, h, onUse, cond, kind, hidden})` → handle; `g.removeInteract(handle)`.
  The nearest one in range shows "[T] label" and T / the USE button calls `onUse(handle)`. `label` is `{he, en}` or a function.
  `kind: 'quest'` paints its floating marker gold, `'quiet'` hides the marker.
- `g.S` script API (async helpers for scenes): `say(who, line)`, `talk([[who, line], ...])`, `choose(who, line, [opts])`,
  `wait(s)`, `until(fn)`, `toast(html, ms)`, `music(name|null)`, `sfx(name)`, `fade(to, dur)`, `give(id, n)`, `exp(n)`.
  `who` is a key of i18n `NAMES` (add new speakers with `Object.assign(NAMES, {key: {he, en}})`); set `g.speakers[key] = rig`
  so the dialogue box shows that rig's portrait.
- `g.ui` (ui.js): `toast(html, ms)`, `discover(title, sub)`, `prompt(text)`, `floatText`, `itemGet(...)`.
- `g.fx.spawn(pos, n, {colors, color, speed, life, gravity, size, spread})` particles; `g.shake(s)`, `g.flash(v, color)`.
- `g.footstep(pos, depth)` plays the surface footstep; `audio` from js/audio.js: `sfxPlay`, `footstep`, `hoof`, `setLoop`.
- `g.discovered` (Set of PLACES ids), `g.flags` (saved object, store your persistent state under your own prefix),
  `g.stage` (story progress 0..), `g.checkpoint` ({x, z} respawn point), `g.autosave()`.
- `g.updaters.push({fn: (dt) => bool})` runs `fn` every unpaused frame until it returns false.
- `g.claims`: array of `{x, z, r}` areas story sites own (registered before POIs); keep POI props out of them.
- Shared registries filled by poi.js: `g.waystones = [{id, place, x, z, name, active, prop}]`, `g.docks = [{place, x, z, ang, moor: {x, z}, name}]`,
  `g.npcs` is the story's; town folk go to `g.villagers` (Map id → npc).

## Coordinates and look
- y up; the camera looks from +x+z towards -x-z (yaw π/4), pitch ≈ 56°. Models face +z. 1 unit = 1 m. V is ≈1.7 tall.
- Render: low-res pixel buffer + outline/dither post. MeshToonMaterial via models.js `mat()`; `finish(rig)` adds outlines.
- Keep per-frame work small: the game also runs on phones.
