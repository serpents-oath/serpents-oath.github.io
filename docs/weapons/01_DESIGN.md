# Weapon looks: design (Roy 09.11, SUPER CRITICAL)

Goal: every weapon, even of one type and one level, has its own silhouette (MapleStory / MU Online), the same in the icon, in the hand and on the ground.

## Files
- `js/weaponlooks_data.js` (no imports, node-readable): the parts and the pick. `lookOf(cat, level, grade, key, setId)`.
- `js/weaponlooks.js`: the meshes, built from the modelling kit (`weapons.js` KIT). Hooks in with `LOOKS.pick` (makeWeapon asks it first) and `LOOKS.eligible` (iconFor keeps the item level for these ids).
- `js/weaponcard.js`: the card's words (type line + job, style title, flavour, off-hand rule), he / en / es.
- `js/ui.js` `itemTipHtml` + `style.css` (`.tt-head.big`, `.tt-sty`, `.tt-grp`, `.tt-off`, `.tt-flav`): the one card the satchel, the shops and the sale list share.

## What a look is
type (sword, axe, spear, dagger, bow, staff, wand) + style (the blade / head / limb shape: 12-14 per type, 84 in all, each with a level band) + guard (9) + pommel (7) + ornament (7) + haft (4) + a size jitter + a material (11: bronze, bone, iron, steel, gold, ice, fire, obsidian, shadow, crystal, celestial; by level band, or the set's own list).
The **silhouette signature** is type|style|guard|pommel|ornament|haft|size band; the material only recolours. Key = `base@level` (the id without its grade suffix), hashed (FNV-1a with salts), so the same id always gives the same look and no random call is made at draw time.
Grade changes only the finish: epic adds a gem, legendary a glow strip and motes (existing `glowTree` still adds the rarity emissive). Level 150+ is "ornate", 200+ always glows.

## Where each item's look comes from
- Set weapons (every level): procedural.
- Named / standalone items (and the rogue / archer / mage named weapons): the hand-made model **at the item's own level** (the one the shelf shows); at any other level of its window: procedural. Chaos signature weapons, the story keepsakes and forged `f~` ids keep their models.
- Shields, charms, arrows, foci: unchanged (not part of this round).

## Cost
Same primitives as before, geometry cached by outline key (`flatGeo`, `cached`), built once per `makeWeapon` call, no per-frame work. Budget per weapon in `tests/weapon_looks.mjs`.

## Weapons 200: the model and icon recipe (phase 2, batch agents read this)
The 200-item catalog (`js/weapons200/`, behind `?weapons200=1`) gets its models in 17 batches (`registry.js batches()`), each done by one agent in **its own two files only**: `js/weapons200/models/<batch>.js` and `js/weapons200/icons/<batch>.js`. Both exist already as stubs and are imported by the generated `models/index.js` / `icons/index.js`; never edit any other file (no index, no kit, no test, no shared doc). Batch `w1a` is the worked example.

**The batch file** (`models/<batch>.js`) exports:
- `BATCH = '<batch>'`; only this batch's ids (`WPN-NNNN`) as keys.
- `NAMES = { 'WPN-NNNN': { he, es } }`: Hebrew gender-neutral toward the player, a mythic register, a real name not a transliteration (a Greek word that Hebrew already has, like קסיפוס, is fine); Spanish as a Spanish speaker would name it. The English name is the package's (`data.js`).
- `SPECS = { 'WPN-NNNN': {...} }`: plain data, one per item, read from the package's `look` (`data.js`: sil, mat, det, acc). **The category wins**: when the package's silhouette names another kind (an "axe" on a sword), make the item's own kind and keep the package's words in a comment beside the spec. `kind` must equal the item's category.
- `RECIPES = { 'WPN-NNNN': (g) => ... }`: builds the model. A weapon builds in weapon space (grip at the origin, +z to the tip, x across, y thickness) into `g`; an off hand (shield, charm, arrows, orb, book) builds into the shield frame `F` like `SHIELD_BUILD` (see `kit.js` `orbOff` / `bookOff` for the hand-space pattern).

**The kit** (`js/weapons200/kit.js`, read it, do not change it; add your own helpers inside your batch file): `sword(g, spec)` with `PROFILES` (12 blade outlines), `GUARDS` (13), `POMMELS` (11), `DETAILS`, the edges and tips, `pal(material, over)` palettes and `ACC` accents, `grade()` (0 Normal, 1 Epic adds a gem, 2 Legendary adds motes), `silKey(spec)` (the outline signature), `orbOff` / `bookOff` (the off-hand placeholders; named nodes `w200orb` / `w200page` move in play). Only the game's KIT primitives (`weapons.js` KIT, `gearkit.js`): cached palette materials, `px()` dressing, `glowBall` for glow. No textures of your own, no lights, no per-item material clones, no per-frame code.

**Bake and look** (one browser at a time):
- `node tools/weapons200_icons.mjs --batch <b> --write` writes `icons/<b>.js` from the game's own icon path (the model rendered, Normal grade) and prints each model's triangles.
- `--sheet out.png` the contact sheet (model at the game camera's pitch, icon at 48 and 32 px, the names); `--hand out.png` each item in her hand in the game. Look at both before handing back.

**Acceptance** (`BATCH=<b> node tests/weapons200_models.mjs`, all must pass):
- the batch file holds only its ids; every id has a spec, a recipe and he / es names (no Latin in he, no Hebrew in es); the spec's kind is the category;
- every silhouette key differs from every other made item's (all batches);
- triangles within 1.25x the most of today's catalog items of the kind (an orb / book against the foci, a crossbow against the greatbows; floor 600); no light; no more texture maps than today's items of the kind;
- the baked icon is exactly the fresh icon (re-bake after any model change);
- at 32 px every item's mask differs from every other made item of the same kind by at least 12% of the pixels either covers (w1a: least 0.172).
- held in the game her rig stays 6-7 draws, every part merged (`tests/weapons200_wiring.mjs`, `tests/weapons200_hands.mjs` for the orb / book).

**The batches** (class, kinds, count, ids WPN-):
`w1a` warrior sword1 12: 0001-0011, 0014 (done) · `w1b` warrior sword1 12: 0016 0017 0019 0021 0023 0025 0027-0032 · `w2` warrior axe2+axe1 15: 0012 0013 0015 0018 0020 0022 0024 0026 0043 0044 0045 0048 0051 0054 0058 · `w3a` warrior sword2 13: 0033-0042 0046 0047 0049 · `w3b` warrior sword2 12: 0050 0052 0053 0055-0057 0059-0064 · `w4a` warrior shield 9: 0065-0073 · `w4b` warrior shield 8: 0074-0081 · `a1` archer bow 16: odd 0083-0113 · `a2` archer crossbow 16: even 0082-0112 · `a3` archer arrows 8: 0114-0121 · `r1a` rogue dagger 11: 0122-0132 · `r1b` rogue dagger 11: 0133-0143 · `r2` rogue charm 10: 0144-0153 · `z1` wizard wand 13: 0154 0156-0167 · `z2` wizard orb 11: 0168-0178 · `z3` wizard staff 12: 0155 0179-0189 · `z4` wizard book 11: 0190-0200.
`sword(g, spec)` covers swords; the other kinds need their own builder in the batch file (an axe head, a bow's limbs and `bowString`, a crossbow's stock and prod, a quiver, a charm, a staff head, a wand), built the same way and held to the same checks. A crossbow keeps the greatbow's mount and plays the `crossbow` moves (`play.js`).
