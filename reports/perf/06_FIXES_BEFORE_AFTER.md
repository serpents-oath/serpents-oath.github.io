# 06 — Fixes, before / after

The kept fixes sit behind `?opt166=0` (switch off = the old code path), are behaviour-identical (fixes 1-2 also
pixel-identical; fix 3 to the rig batch's standard, below), and are checked by `tests/perf166.mjs` (`PART=fixes` runs only these). Each was measured on its own, interleaved A/B, on the
shared SwiftShader machine (01): CPU noise between runs is ±2-4 ms/frame, so only effects larger than that, or
counted quantities (objects, bytes), are claimed.

## Fix 1 — master-village DPS sign freed with the village (leak) — KEPT

| | |
|---|---|
| Found by | soak (`tools/perf158.mjs` LEAK, online, 4 master villages x 2 rounds, `opt166=0`): one `CanvasTexture` 256x64 from `online/jobplaces.js:645 < online/mastervil.js:700` (the training dummy's DPS sign) **left alive per village visit**: 8 after 8 visits, never freed. Its material and sprite stay with it. |
| Cause | the village's free path (`freeVillage`) disposes geometries only; the sign's canvas texture and sprite material, made for this village alone, were never disposed |
| Change | `mastervil.js`: the dummy group is remembered (`DUMMY_GRP`, WeakMap) and on dispose its sprite textures and materials are disposed when `OPT166.on` |
| Before / after | before: +1 texture, +1 material and its 64 KB canvas (plus GPU texture) per visit, forever. After: the test shows the sign's texture disposed when the village unloads, and not disposed with `opt166=0`. The 40-min soak was not re-run after the fix (shared-CPU budget). |
| Frame time | none expected; a slow leak of GPU memory and three.js object counts over long sessions in the online world |

Other soak growth (`geo 568→650`, `tex 581→610` over 40 min): `pxart.js` textures from `weapons.js:3283` are a cache
filled on first sight of each weapon (warms up, then stops); bone textures of attached groups are counted twice by the
probe (not leaks). Not changed.

## Fix 2 — fitRobes pose key built only when a rotation changed — KEPT (allocation only)

| | |
|---|---|
| Found by | heap profile, Athens (`PROF=heap`): `models.js fitRobes` the **top allocator, 135 KB/frame**: every robed person built a string key of its leg/hip rotations every frame to decide whether the robe needs refitting |
| Change | the key is memoised: 18 rotation floats kept in a `Float64Array` per rig, the string is rebuilt only when one of them changed (`fitKey`); the legs loop no longer builds temporary arrays. The key text is the same, so the refit decisions are identical (`FIT_CHECK` in the test compares old and new keys on every call over a run) |
| A/B (Athens, REP=3, interleaved, opt166 on vs off) | allocation **1808 vs 1936 KB/frame (−128 KB, −6.6 %)**; main-thread CPU 26.1 vs 25.9 ms/frame: **no CPU change measurable** (inside noise) |
| Expected effect for Roy | fewer minor GCs in towns; no FPS claim |

## Fix 3 — the field's animals through the rig batch, culled out of view — KEPT

| | |
|---|---|
| Found by | Roy's calm-field run (273 draws, CPU rising 20 → 25-26 ms while he stood still) reproduced online at (714,-427): scene nodes 7,081 → 7,703 in 90 s; a trace of `scene.add` named `Spawner.tickAnimals` → `new Animal` as the growing groups: ~80 nodes / ~60 meshes each, `userData.rb` unset. They animate through `animateCritter`, not `animateRig`, so the rig batch never saw them: every part was its own draw (and its own shadow draw), checked and matrix-updated every frame whether seen or not. The spawner fills the field up to ~38 of them |
| Change | `spawner.js` Animal: `batchRig(rig)` and `rbCull` (height x 1.3 + 2 m, +7 m for a gull's flight) when `OPT166.on`. The same as `mastervil.js` critters and every monster / person already do |
| Draws | 8 animals (test, campaign): **391 → 103** per frame. 12 animals in view at Roy's spot (`perf158 herd`, A/B REP 3 interleaved): **96 vs 724** (view 75 + shadow 41 vs view 521-587 + shadow 353) |
| CPU here | herd: 19.2 vs 21.0 ms/frame median (15.8/19.2/19.2 vs 20.5/21/25); field with the animals off-screen: 17.5 vs 19.2 ms. SwiftShader does most of a draw's work in its GPU process, so the main-thread saving here understates his: his runs cost ~35-45 µs of render submit per draw (13.6 ms / 341, 11.7 ms / 273); estimate ~3-4 ms per 100 draws removed |
| Picture | merged vs part by part, the same frame: 7-16 pixels of 129,600 differ at triangle edges (float rounding of pre-transformed vertices); the hero's own merge, the standard every rig has had since perf86, differs in 21 the same way. Behind `?opt166=0` |
| Behaviour | none: culling hides the root only for the draw (rbCull); the animals' update and animation run as before |

## Items 2 + 3 — still top-level groups: not walked for matrices, hidden for the draw when unseen — KEPT (`stillgroups.js`)

| | |
|---|---|
| Found by | potential probe (`perf158` EVAL, nodes by kind; the walk timed with each part left out): a fight by Elaia had 10,257 nodes, 2,101 of them in 129 static top-level groups (town parts, planted fields, scenery), 77 of those groups seen by neither the camera nor the sun's shadow box; Athens 1,745 static nodes in 165 groups, 109 unseen |
| Change | a top-level group that has been in the scene 90 frames and held still ~2.5 s: its still nodes keep their matrices and its own `updateMatrixWorld` stops at itself (moving parts such as flames and flags walked on their own); hidden for the draw (view + shadow pass) when its bounds (+3 m) are outside both frustums (viewcull.js, as monsters). Walked again at once on a child added/removed, freeze.js thawing a node, or `stillDirty(o)`; an unannounced hand move is found by a round-robin check within a few frames (freeze.js's own standard). Never: rigs, groups with lights, instanced/skinned/point or `frustumCulled = false` meshes (not hidden). Switch `?nostill`, `?opt166=0`; benchmark row **XS** turns it off on his PC |
| Work removed (deterministic counts, one frame, HIGH) | matrix walk node visits on / off: **Athens 2,889 / 4,071 (−29 %)**, fight 6,935 / 7,931 (−13 %), field and herd 6,531 / 6,854 (−5 %). Nodes hidden from both the view walk and the shadow walk: Athens 660 (49 groups), fight 887 (34 groups), field 63 |
| CPU here | not measurable: interleaved A/B (REP 3, fight15) gave −3.0 ms in one run and +0.8 ms in the next; this machine is shared with other streams' browsers and single runs swing 36-46 ms. Expected on his PC from the counts and his split (matrices ~0.27 µs, walk ~0.34 µs a node): Athens ~0.6-0.8 ms, fight ~0.5 ms, field ~0.1 ms; its own bookkeeping 0.3 ms here per frame (~0.1 on his CPU). His XS row measures it |
| Picture | the same frame pixel for pixel on / off; every node's world matrix identical to three's full walk (test 7) |

## Item 7 — a town's features pooled for the shadow pass — KEPT (`shadowmerge.js` POOL)

| | |
|---|---|
| Found by | shadow draws by owner: a town is many small features (Elaia 85, Athens ~90), each merged on its own (one depth mesh or more per feature, plus its lone casters) |
| Change | the features that stand valid for this shadow pass are pooled by the 96 m world cell their casters' middle lies in: one depth-only mesh per facing and layer mask for the whole cell, built once the cell's members held 90 frames; while a pool is not built (a feature came, went or changed) its features draw as before. Switch `?noshadowpool`, `?opt166=0`; benchmark row **XW** |
| Draws | Athens: shadow **117 vs 142** (−25 a shadow frame), Elaia town 64 vs 69 (test), field 29 vs 28 (no town: nothing pooled). At ~35-45 µs a draw on his PC: ~1 ms a shadow frame in Athens, ~0.5 ms a frame with the sun drawn every 2nd frame |
| Picture | the same frame (0 pixels differ, test 9) |

## Item 8 — the see-through rebuild spread over frames — KEPT (`seethru.js`)

| | |
|---|---|
| Found by | 03: every 500 ms the candidate rebuild walked the whole scene in one frame (40-60 ms frames here, ~2 ms spike on his PC) |
| Change | the rebuild walks the scene's top-level children ~1,200 nodes a frame and the new candidates take over when it is complete; the last ones serve meanwhile (as for the 500 ms before). Forced, new scene or the hero 5 m on: all at once as before. `?opt166=0`: all at once always |
| Result | no frame walks more than its slice plus the largest single group (Athens test: at most 1,303 nodes in a frame, where one frame walked all 2,001 before; a fight's scene is ~10,000); the same candidates in the same props as a whole rebuild (test 8) |

## Increment 3, item 1 — the crowd: patched cloth, fuller merges, baked looks in one draw — KEPT

| | |
|---|---|
| Found by | `perf158 crowd` (N=100, `REBBY=1`): 'part changed' rebuilds from deforming capes (14 in the window), 2 draws per baked look (`avlod.js`), a full rig 35-70 draws (cloth, parts with children, gear DataTextures left out of the merge) |
| Change | 1a `rigbatch.js PATCH`: a merged part whose vertices changed is patched in place in the merged geometry (only its range uploaded), gear pivots learnt per gear piece. 1c `CLOTH`/`KIDS`/`DATAT`: cloth, parts with children (the children drawn as they are) and gear DataTextures merged. 1b `avlod.js AVBATCH`: every baked look of a level in one `BatchedMesh` (multi-draw), its outline a second sharing the geometry. Switches `?rbpatch=0 ?rbcloth=0 ?rbkids=0 ?rbdatatex=0 ?avbatch=0`, all `?opt166=0` |
| Result | same page, all on vs off, N=100, REP 3: near **0.98 vs 4.91 draws a player**, 0.253 vs 0.375 ms CPU a player, 349 vs 745 calls a frame, build 0.04 vs 3.03 ms a frame; 90 m ring 1.02 vs 4.45 draws, 0.217 vs 0.245 ms. A full rig ~15 draws (7-10 merged, ~5 face decals, hull, shadow) |
| Picture | patched vertices equal to a rebuild's (order-free vertex hash, test `PART=patch`); 1c 8 edge pixels of 129,600 (rig batch standard), back 0; 1b pixel for pixel (0) |

## Increment 3, item 2 — monsters of a kind pooled into shared draws — KEPT (`rigbatch.js` RBPOOL)

| | |
|---|---|
| Found by | PQ Lost Grove, all 5 waves (`perf158 pq`, `PQWAVES=1`, `CENSUS2=1`): each of the 29 monsters drew its merged meshes, its hull and its shadow on its own (76 draws) |
| Change | rigs of the same textures share one atlas and its materials; the merged meshes of every rig that wears the same material are one skinned mesh over one shared skeleton (each rig a slot: its bones, its vertex ranges, joined once, at most ~90k vertices copied a frame). A rig that blinks, was merged again, or is not drawn this frame draws its own as before. Switch `?rbpool=0`, `?opt166=0` |
| Result | grove, one frame, same page on/off/on (`CENSUSAB=RBPOOL`): monsters **76 → 21-25 draws**, frame 182 → 136-155; perf158 mean calls 128-149 (pool) vs 165. 18 monsters of 3 kinds (test): frame 235 → 190. Joins ~0.3-0.5 ms a frame in the grove (monsters re-merging in the fight), CPU 25.6 vs 26 ms (noise) |
| Not reached | **< 100 in the grove.** What is left: the hero's hit sparks and rings (`fx.js` impact, ~20-24 sprites a frame while she cleaves 29), telegraphs (~15), the grove itself (~45 view, ~20 shadow), the hero (~10). Next: batch the impact sparks/rings (same idea as item 4) |
| Picture | scattered single edge pixels where monsters overlap (81 of 129,600 with 18 in a heap; a pooled vertex goes bone → world → view, a rig's own through its root: rounded differently); pooled again: identical |

## Increment 3 (i) — pooled rigs culled again: a monster out of view costs the view nothing — KEPT (`rigbatch.js` RBPOOL)

| | |
|---|---|
| Found by | review of item 2: a pool drew every member's vertices in the view, in view or not (a rig's own meshes were frustum-culled by three) |
| Change | each pool has two index lists over its vertices: the members whose part passes three's own frustum test (its bounds through its rig's root) for the view, every member drawn this frame for the shadow pass; rebuilt only when the set changes; a pool with nothing in view is not drawn |
| Result | 18 monsters, six moved behind the camera: the view's pooled vertices drop by exactly the six's (64,368), the rest unchanged |
| Picture | as item 2 (< 0.1% scattered edge pixels vs each rig drawn alone), behind-camera case the same |

## Increment 3 (ii) — effect draws next to each other drawn as one — KEPT (`fxrun.js`, `?fxrun=0`)

| | |
|---|---|
| Found by | the grove with all five waves (`perf158 pq`, `PQWAVES=1`): hit sparks and rings (`fx.js` impact), telegraphs (`projectiles.js`), skill effects (`skills.js` SkillFx) and the monsters' HP plates were each one draw: ~40 of the fight's draws |
| Change | in the main view, a transparent MeshBasicMaterial (plain or pxify'd) or SpriteMaterial draw is held instead of made; consecutive held draws with the same settings are made together as one draw when something else comes (three's order kept: the same overlaps and blending). Per draw: matrices, colour, opacity, pxfx steps, face, map transform and which of up to 8 textures (uniforms); vertices in a float atlas written when a geometry is first seen or changed, uploaded **before** the frame (WebGL2 row upload) |
| Result | grove, the same fight, fxrun on/off interleaved 5 pairs (`FLAGAB=FXRUN`): **GL draws 98.7 vs 138.8 a frame** (median, view + shadow + post); R.render 13.2 vs 12.2 ms on SwiftShader (its draws are cheap here; Roy's PC pays ~35-45 µs a draw). One held frame: 102 asked → 53 made in the view (59 held in 8 runs). perf158's mean over its window: 100 |
| Picture | pixel for pixel (test: sparks, rings, telegraphs, Hera's Blessing, 12 HP plates; on, off, on again: 0 pixels) |
| Lessons | three's ranged texture upload reads the GL's unpack state back (`getParameter`): in Chrome that waits for the GPU process to finish all work sent before, 0.4-0.8 s a frame in the grove. Upload rows straight with WebGL2's source offset, never in the middle of the frame. A full atlas is compacted (what the last frames drew kept), not cleared (clearing every frame rewrote 24k vertices a frame) |
| Not reached | a margin under 100: the grove's own props cast ~21 shadow draws every 2nd frame (PQ rooms are not watched by `freeze.js`, so `shadowmerge.js` POOL does not take them) — next step if wanted |

## Increment 4, item 2 — a realm's still casters merged for the shadow pass — KEPT (`shadowmerge.js` REALMSH, `?realmshadow=0`)

| | |
|---|---|
| Found by | the grove's census (`perf158 pq`, `CENSUS2=1`): its own props cast 22 shadow draws a shadow frame; a realm (cave, temple, dungeon, party quest) is not watched by `freeze.js`, so `shadowmerge.js` never merged it |
| Change | `overworld.js` enterRealm / leaveRealm tell shadowmerge the realm's root. A caster is merged once its world matrix and geometry held the same over WAIT frames; before every shadow pass each merged caster's world matrix is compared with the one it was merged at (besides the town checks): one that moved, by a hair, sends the realm's casters back to their own draws in that very pass, and the merge is made again once all holds still. Nothing is frozen: the view is not touched. The realm's sets go into the cell pools (item 7) |
| Result | grove, five waves, the steady fight: shadow pass **26 → 10 draws** (its props 22 → 5 + 1 pool); perf158 mean calls 93 → 90 (fight-dependent); in the test, the same held moments 24 → 19 and 64 → 49 |
| Picture | pixel for pixel (merged, not, merged again; a caster moved 1 mm: that pass's frame as with no merge) |

## Increment 5 (c) — casters with material arrays merged for the shadow pass — KEPT (`shadowmerge.js` MULTISH, `?multishadow=0`)

| | |
|---|---|
| Found by | the warrior town's census (`perf158 vil_warrior`, `CENSUS2=1`): 15 shadow draws from 4 meshes of the god statue (Box 6 groups, Cylinders 3 groups): a mesh with a material array is drawn group by group, and `sideOf` refused arrays |
| Change | such a caster is merged with the rest of its feature: only the groups three's shadow pass draws (material present and visible), when they all share one facing and none is cut-out / displaced / clipped / wireframe; `valid()` re-reads the groups and facings every pass. Nothing else changes |
| Result | warrior town: shadow pass **−15 draws** a shadow frame (34 → 19); the other towns and Athens have no such caster (0 change) |
| Picture | pixel for pixel (0 pixels differ) in all four towns, the rogue's den at night and Athens, at two held moments (perf166 PART=towns) |

## Increment 5 (a) — townsfolk on shared atlas pages; the kit's tiles in one texture array — KEPT (`rigbatch.js` RBPAGE `?rbpage=0`, `props.js` TEXARR `?texarr=0`)

| | |
|---|---|
| Found by | the towns' view census (`matprobe`): the warrior town's 21 `rbpool` draws were 21 materials, each a look's copy with its own shared atlas (one per set of textures); its 13 textured baked draws were one `cmat` material per tile kind |
| Change | rigs put their textures on shared pages (texelFetch by integer rectangle: placement-independent); the kit's tiles are layers of one sRGB array texture with the tiles' own sampling, the layer per vertex |
| Result (perf158 mean calls, on / off) | warrior **97** / 134, archer 138 / 152, rogue 118-127 / 147-155, mage **91** / 101, Athens 280 / 300 (all three increment 5 levers) |
| Picture | 0 pixels differ in all four towns, the den at night and Athens (perf166 PART=towns; rig levers rebuilt live, Athens' clock-animated corner, 1.3-1.5% of the frame, left out and reported) |

## Increment 5 (1) — the chunks' plants of a kind drawn as one — KEPT (`vegmerge.js` VEGMERGE, `?vegmerge=0`)

| | |
|---|---|
| Found by | the archer village's census and an instanced-draw listing: the 3-4 chunks in view drew the same oak, bush and tuft 2-4 times each (view ~21 chunk draws of 10 kinds, shadow ~13) |
| Change | for the frame, the chunk meshes three would draw (its own frustum test, view and the sun's pass each) merge per kind into one instanced mesh; instances copied as they are |
| Result (perf166, off → on) | archer **158 → 141** / 161 → 143, warrior 109 → 102 / 107 → 100, rogue 129 → 124, den at night 130 → 125, mage 107 → 101 / 111 → 103, Athens unchanged |
| Picture | 0 pixels differ in all six scenes, both held moments |

## Hit sparks in one blend — KEPT (`fxrun.js` FXBLEND, `?fxblend=0`)

| | |
|---|---|
| Found by | the v4 busy-fight sample: an ultimate's hit sparks (`hitfx.js`, one sprite per part, pool 128) added 13-26 draws at its peak; the main view's draw list showed runs of plain sparks broken by each blow's additive flash |
| Tried, not kept | FXSORT: a sprite joins an earlier open run when its screen rectangle meets none of the draws held after it. Pixel-exact, but in the fight a blow's flash sits on its own sparks: 0-2 draws saved, more CPU per sprite |
| Change | plain and additive sprites under one key; the run blends ONE, ONE_MINUS_SRC_ALPHA, the shader clamps, premultiplies, and gives an additive draw alpha 0 |
| Result (busy fight, warrior 250, 8 foes, SKL-016 / SKL-039, 2 casts each, on vs off) | hit sparks at the peak **+4 vs +18..23 draws**; frame peak 115-130 vs 129-159 calls; mean calls -1..-2 (sparks are short) |
| Picture | 0 pixels differ, alpha included (perf166 PART=fxblend: a crowd, a tight cluster, early and late in the sparks' life; and vs fxrun off) |

## Increment 5, Athens — the crowd drawn as one batch a level — KEPT (`folk.js` FOLKBATCH, `?folkbatch=0`)

| | |
|---|---|
| Found by | Athens' steady state: the crowd drew each look in view as an instanced mesh, its outline hull and its shadow (13-ish looks, full and middle figures) |
| Change | a town's crowd: one BatchedMesh a level (multi-draw), its outline one more drawn from the same buffers; per-figure walk and per-look joints from a float texture by the figure's id |
| Result (perf166, Athens, two held moments) | **139 → 91** and 144 → 98 draws a frame, of which shadow 41 → 29; the four master towns unchanged (no crowd of this kind) |
| Picture | 0 pixels differ in Athens (nothing left out) and in all four towns |

## Increment 5 (b) — face decals merged — DROPPED

| | |
|---|---|
| Tried | a face's decals (eyes, brows, catch-lights, lips) merged per rig and render order through the atlas pages, pooled across rigs |
| Would have saved | rogue 129 → 103, warrior 108 → 84, archer 157 → 139, mage 104 → 95, Athens 137 → 131 draws |
| Why dropped | 1-5 single pixels a frame differ by up to 74/255 (4 of 6 scenes): a merged eye decal loses the depth test against the skin at grazing pixels (traced by hiding each decal in turn). The coordinator's rule: drop on any visible change |

## Item 4 — what the fight's ~90 unnamed transparent draws are (confirmed, not changed)

A `scene.add` stack trace over 240 frames of `perf158 fight15`: they are **skill effects of the hero's mage kit**,
`SkillFx.add (skills.js:757) < peacock / crown (skillbook.js:532 / 543) < online/jobs/mage.js:322` (33 and 32 draws: 11-
and 8-mesh groups) and `aura (skillbook.js:363) < bless` (8). Telegraph lanes (`projectiles.js`) were only 5. The probe
casts a skill every 0.45 s with cooldowns zeroed, so effects pile up far beyond real play; batching telegraph strips would
save ~4 draws a telegraph. Batching the skill effects means `skillbook.js` / `skills.js` SkillFx (not in this stream's files).

## Tried / considered and not kept

| Idea | Why not |
|---|---|
| `heightAt` + `Math.hypot` (133 + 61 KB/frame) | replacing `Math.hypot` with `sqrt(x*x+y*y)` is not bit-identical (rounding), and terrain heights feed gameplay; not worth a behaviour risk for an allocation |
| Skip frozen subtrees in three's `updateMatrixWorld` | first judged not worth the risk; done since as items 2+3 above, with the guards (add/remove, thaw, `stillDirty`, round-robin check) and an exact-matrix test |
| Shadow every 3rd/4th frame (`?shev`) | visible trailing shadows on moving actors (04, V1A); flag only |
| Render scale / pixel snap (`?rscale`, `?v2b`) | change the look; Roy's call after his benchmark (05) |
