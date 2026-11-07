# Skill VFX audit (07.11, branch skillvfx41)

Request (Roy): "the skills still do not look good; read the skills MD, I sent references; they MUST stay relatively fast".
Inputs: `skillrefs/SerpentsOath_Complete_Skills_Design.md` (a design PROPOSAL of 192 skills; its own policy: do not replace, rename,
delete or rebalance anything, audit first, keep story/tutorial skills) and four reference animations. This branch changes only the
LOOK, through the shared helpers. No skill, number, name, cooldown or timing was touched (`tests/skillvfx.mjs` proves it).

## 1. What the references show
- Palette: warm golden / ember orange, a white-yellow core, a thin dark-orange rim; blue-white only as a secondary accent.
- A crescent slash: thick belly, tapering tips, bright core, two or three thin broken spark arcs trailing outside it.
- A glowing ground ring under the caster that flares at the start: outer rim, a Greek-key (meander) band, an inner ring, a laurel
  wreath, a sun at the heart (ref1, ref2, ref3).
- Impact: a short ray burst, ember shards and rubble flung out, one or two quick rings; then everything is gone in under a second.
- Timing is snap-in, flare, fade: 3-6 frames at 8-12 fps. Silhouettes first, glow second.

## 2. How a skill's VFX is built today
Three families of skills, all started from `castSkill` (js/skills.js) which also calls `g.fx2d.cast(id, caster, target)`:

| family | where | how it looks |
|---|---|---|
| old skills (SKILLS in weapons.js: oath, zeus, bluearc, charge ...) | `CAST[id]` in js/skills.js | `g.skillFx.*` (SkillFx: `ring`, `halo`, `beam`, `smash`, `shock`, `serpents`, `skyBolt`) and `g.fx.spawn` particles |
| catalog skills (skill_001-096, js/skilldata/segNN.js data, js/skillpacks/segNN.js looks) | `castCatalog` (skillpacks/index.js) -> `runStd` (skillstd.js) | the pack's hooks call kit pieces (js/skillkit.js `c.kit.*`: flash 156 uses, shock 94, debris 80, trail 45, wall 39, groundMark 27, runes 18, telegraph 17, afterimage 15, core 8) and voxel models; a skill with no pack plays `genericHooks` |
| online job skills (js/online/jobs/*.js: warrior, mage, rogue, mobility, archer quests) | old ones keep their CAST; the new ones are catalog-format entries with packs in the job file | same kit; other players' casts: js/online/remotefx.js (pooled rings, arcs, orbs, bars; no skill code runs) |

Layers every skill gets automatically:
1. `Fx2D` (js/fx2d.js): the hand-drawn 2D layer, ONE InstancedMesh, fixed pool MAX = 256, atlas of tones + a palette row per skill,
   12 fps beat, ordered-dither last frame. `cast()` is called for every cast (own, remote via remotefx.js, and the job trailers),
   `recipeOf(id)` picks a shape (arc, ring, burst, proj, line, bolt, dash, aura: from tgt / anim / radius) and an element
   (catalog `el`, ELEMENT table, words in the id, hue). `hit()` runs on every skill blow (main.js hitEnemy). Budget per cast: 4 (basic),
   20, 34 (ultimate) sprites, thinned by pool load, halved for remote casts, remote casts beyond 45 m dropped. Setting: Display "2D effects"
   (prefs.fx2d), `?fx2d=0/1`.
2. `hitfx.js`: the pooled contact effect of every blow on a monster (style 5, gold rays on a red rim). Left as it is.
3. `fx.js CombatFx`: weapon trails and slash arcs of basic attacks (not skills). Left as it is.
4. `skillkit.js Kit`: owned, timed pieces (cap MAX_LIVE 260), textures are NearestFilter canvases cached by key.
5. `pxfx.js`: stepped five-tone + Bayer-dithered material (`pxGlow`), `fxCount` / `fxLow` (graphics tier: low = half the particles).
6. Skill icons: `skillicons.js` / pack `icon(d, colour)` 24 px figures; not part of this work.

## 3. Shared helpers that draw slashes, arcs, rings and hit sparks (before)
- slash / arc: `Fx2D` shape `arc` (smear atlas cells: thin broken speed lines, alpha .5), `CUSTOM.bluearc`; pack-local voxel `SLASH`
  crescents (seg01 `billboard`); `remotefx` arc pieces; `CombatFx.slash` for basic attacks.
- rings: `Kit.shock` (flat expanding ring texture `ringTex`), `Kit.wall`, `Kit.telegraph` (ring + growing fill), `SkillFx.ring`,
  `groundMark` decals (`decalTex`: crack, sigil, scorch, shield, venom; the sigil already has a Greek-key band), `Kit.runes`.
- hit sparks: `hitfx.js` (every blow), `Fx2D.hit` (star + 3 element bits, skill blows), `Kit.flash` (`burstTex` pixel starburst), `Kit.impact`.

## 4. Timing: where it is defined
All gameplay timing is DATA and runs on the combat core's clock, never on the VFX:
- `dur` (pose / cast length), `hits[].at` (blow time), `every`/`n` (pulses), `speed` + `range` (projectile: `range / speed` flight,
  stepped in <= .4 m), `move` (dash / leap reach), `cd`, `iframes`, in js/skilldata/segNN.js and `SKILLS` (weapons.js);
  `runStd` ends a cast at `max(e.dur, lastBlow + tail .5)`; `castGap` / `skillGate` (skillrules.js, skills.js) fix how soon the
  next skill may start; online jobs rewrite numbers in `jobt1data.js` / `jobs/*_data.js`.
- The 2D layer's own timing is `REL[anim] * dur` (when the blow bursts, a share of the pose) plus frames x hold on the 12 fps beat.
  It never feeds back into the cast.

## 5. What changed (look only)
js/fx2d.js
- Ground rune ring flare (`Fx2D.flare`): a flat sprite under the caster at the start of every non-basic cast: Greek-key band, laurel,
  inner ring, sun; three beats (.25 s), grows 7% a beat; an ultimate adds a second ring one beat behind. 1-2 sprites. Skipped for remote
  casts when the pool is over half full.
- Crescent slash (`F.cres`) for the `arc` shape: solid belly with a white-yellow core, deep rim, two thin trailing spark arcs; the old
  speed lines stay behind it (dropped on the low tier). Same frame count / hold as the old smear (.33 s).
- Hit: `rays` (eight-spike burst) plus 3 embers (1 on the low tier) on every skill blow, after the existing star.
- Class tints in the palette row (`CLASS_TINT`: warrior bronze-gold, archer green-gold, rogue violet-bronze, wizard blue-violet-gold) from
  `JOB_SKILLS[id].job`, a 18-30% lean on the deep/mid/light/accent tones; the white tone leans warm for every skill.
- Atlas 512x256 -> 512x384; low tier casts 60% of the motifs.
js/skillkit.js
- `burstTex`: white-yellow core, eight fixed ember pixels around the star (every `flash` and `impact`).
- `ringTex(c, ticks)`: `shock` rings get a dashed rune band inside the rim (telegraph rings are unchanged).

## 6. Budgets and safety
Pool never above 256 (checked), no per-frame allocation added (the new sprites come from the same pool and atlas), low tier thinner,
no network traffic added (nothing is sent; remote casts reuse the same cast message), `fx2d` off = nothing drawn.

## 7. Not done / left to Roy
The 192-skill brief's per-skill motifs (eight bronze shields, nine rotating shields ...) are NOT built: that is per-skill art and the
document itself says it is a proposal. Pack-local looks (voxel slashes in the seg packs) keep their own silhouettes, only gaining the
shared ring, the warmer starburst and the class tint.
