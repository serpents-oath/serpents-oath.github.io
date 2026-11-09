# Master villages: performance (branch perf48)

Roy: "in the WARRIORS' village the FPS also drops sharply, we need to understand why." The rogue village had the same complaint
(`lean`, far hiding, `tests/rogue_village_perf.mjs`) and its real cause was never proven. This note says what was measured, what was
changed in the shared village builder (`js/online/mastervil.js` `kit()`, used by all four villages: warrior B, archer C, rogue B,
mage A), and what is still unproven.

## What can and cannot be measured here

Headless Chromium runs on SwiftShader (software GL). **Measured (exact, comparable):** draw calls and triangles from
`renderer.info`, a census of every object three actually draws in the view pass (`onBeforeRender`) and in the sun's shadow pass
(`onBeforeShadow`), lights, shadow casters, geometries, textures, sprites, points. **Measured only relatively (same machine, same
page):** CPU milliseconds of the village updater and of `R.render` (submit). **Not measurable:** the GPU time, fill rate and
overdraw of a real card. Nothing below is a GPU timing; the GPU claims are inferences from counts.

`node tests/village_perf.mjs` (PORT=...) prints the table below for Elaia and the four villages (player 3 m from the hall, 640x360,
same camera) and asserts budgets.

## Findings (master c723fb9)

| spot | draw calls | of them shadow pass | triangles | village draws (view / shadow) | village tris (view / shadow) | village casters | village update ms |
|---|---|---|---|---|---|---|---|
| Elaia (plain town) | 266 | 132 | 364k | - | - | - | - |
| warrior | **340** | 69 | 675k | **199** / 49 | 211k / **113k** | **603** | 2.0-3.5 |
| archer | 288 | 66 | 1.62M | 126 / 26 | 125k / 72k | 420 | 1.1 |
| rogue (after its own fix) | 266 | 44 | 1.44M | 145 / 23 | 136k / 49k | 87 | 1.1-1.9 |
| mage | 228 | 44 | 1.10M | 95 / 21 | 75k / 40k | 211 | 0.44 |

1. **The warrior village is the heaviest of the four in everything the village itself owns**: most draws (199 in view), most
   shadow casters (603; the rogue's `lean` fix had never been given to the others), most shadow-pass triangles (113k), the dearest
   updater. It has 28 posed people / animals in view (9 phalanx guards, trainees, yard animals, statues): per person the
   engine draws a skinned body, its outline hull, its shadow copy and 1-2 face-decal meshes, so people are about 60% of the
   village's view draws.
2. **The per-frame CPU of a village is its people.** Timing the parts of `update()` in the running game: banners 0.01 ms, fires
   and motes 0.03 ms, smoke 0.02 ms, **`animateRig` for the people 5.0 ms (warrior) and 3.2 ms (rogue) per frame** on this
   (loaded, software-GL) machine. Everything else in the updater is noise.
3. **Forests, not the village, are most of the triangles in archer / rogue / mage**: the instanced tree chunks round the hall
   (2.7k triangles a tree) put 0.4-0.65M triangles into the shadow pass and 0.35-0.48M into the view of those three; the warrior
   village sits in thinner country (76k / 133k). That is world code (chunks.js), the same in any forest, not changed here.
4. Lights are not the cause: one sun shadow light and the fixed pool of 6 point lights everywhere (Elaia too); the village
   `lamps` only feed that pool at night.
5. Unbaked leftovers: the four decorative training dummies of the warrior gymnasium were put `dyn: true`, so ~50 loose meshes
   (21 cylinders, 16 boxes...) escaped the bake and drew one by one.

## What was changed (all four villages share `kit()`)

- **Small props cast no shadow in every village** (`LEAN = .25` m bounding radius; before only rogue B, and applied after the bake, so
  it could not un-cast anything already merged). Now decided *before* the bake, so the small parts merge into the non-casting bucket.
  Village casters: warrior 603 -> 239, archer 420 -> 84, mage 211 -> 63, rogue 87 -> 87; village shadow-pass triangles: warrior
  113k -> 60k, archer 72k -> 37k, mage 40k -> 24k, rogue 49k -> 43k.
- **People animate by distance** (`RIG_RING`): within 16 m of the camera focus every 2nd frame, 30 m every 4th, 46 m every 8th, beyond
  not at all (they hold their last pose, the time they missed is added to the next turn, so the motion is not slowed). The
  village updater of the warriors dropped from 2.0-3.5 ms to 1.4-1.6 ms here (it is ~half the calls in the near ring and
  fewer in the rest).
- **Far hiding for all villages** (before rogue only): beyond 62 m from the hall the glow sprites and mote points are hidden and
  the updater does nothing (0.001 ms, was the whole cost).
- People and animals carry `rbCull` (rigbatch.js: out of the camera's and the sun box's reach they are left out of the frame).
- The warriors' four decorative dummies are static now (baked). Warrior draw calls: 340 -> 301-316 (the crowd of the town and the
  view change the count by +-15 between runs); village view draws 199 -> 160-174.

Look: the small props still draw, they only stop casting a shadow (the rogue village was accepted this way); the people breathe
at 30 / 15 / 8 Hz instead of 60 (the slow sway cannot show it); everything else is as before. Layout, NPCs, quests, entrances,
colliders and lamps are untouched.

## After (this branch, same method)

| spot | draw calls | shadow pass | triangles | village draws (view / shadow) | village tris (view / shadow) | casters | update ms |
|---|---|---|---|---|---|---|---|
| warrior | 301-316 | 69-71 | 622-653k | 160-174 / 49 | 211k / 60k | 239 | 1.4-1.6 |
| archer | 294 | 63 | 1.59M | 135 / 23 | 124k / 37k | 84 | 1.1-1.4 |
| rogue | 263-265 | 42-44 | 1.32-1.43M | 145 / 23 | 136k / 43k | 87 | 1.0-1.8 |
| mage | 229 | 42 | 1.08M | 100 / 19 | 75k / 24k | 63 | 0.45 |

(Variation between runs: the town's crowd and what the camera sees; the budgets in the test leave room for it.)

## Still unproven / not done

- **The real GPU cost was never measured.** Whether Roy's FPS drop is CPU (rig animation, ~3-5 ms here), the shadow pass (triangles
  of the village and of the forest in the sun box), or fill rate / overdraw (face decals and additive glow sprites are
  transparent) cannot be told from software GL. The changes cut every one of the first two; the third is untouched.
- The per-person draw count (body + hull + shadow + face decals, ~5 draws a person) is the biggest remaining village cost. Merging
  the transparent face decals into the batched skinned mesh belongs in `rigbatch.js` / `cast.js` and was not attempted (it touches
  every character in the game).
- The instanced forests round the hall (shadow pass up to 0.65M triangles in the archer village) are world code and unchanged;
  a distance cut of instanced trees in the shadow pass is the next candidate.
- 19 loose animated cloth cylinders (banners) and the fountain are not merged (they animate).
- `?perf=1` overlay: not added (`tools/perf.mjs` and `F3` already show frame times; a per-village overlay would not add a number
  this test does not give).
