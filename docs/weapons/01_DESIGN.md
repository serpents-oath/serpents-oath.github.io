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
