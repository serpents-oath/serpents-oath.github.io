// WEAPONS 200, phase 1: the registry design for the 200 models and their icons (no model or icon is made in this phase).
// Pure data and pure functions (no DOM, no three.js), so node and the page read the same tables.
//
// MODELS: every item is a procedural builder in the game's own kit (weapons.js KIT: box / tcyl / blade / plate ..., the shared
// palette materials, the pixel dressing), registered under its catalog base id exactly like today's items (weapons.js BUILD /
// SHIELD_BUILD, models.js OFF_MOUNTS; online/jobmodels.js is the pattern). That keeps the performance contract for free:
//   * a held weapon is one more part of the rig, merged per bone by the rig batch (rigbatch.js batchRig) and drawn with the rig's
//     materials (RBPOOL: rigs sharing materials draw together), so it adds NO draw call per player beyond today's held weapon;
//   * builders only use KIT colours (palette materials are cached per colour), no own textures, no per-item material clones,
//     no lights; a Legendary's glow is KIT glowBall / motes (basic, no shadow), as today;
//   * the geometry is built once per id (makeWeapon on equip) and cached by the KIT's geometry cache; nothing runs per frame.
// A batch file js/weapons200/models/bNN.js exports { 'WPN-NNNN': (g) => {...} } for its ids (BATCHES below) and is merged into
// RECIPES; until an id has its recipe it is drawn with the PLACEHOLDER of its kind (the nearest existing item of the game category
// it plays as), so the switch can show every item in hand from day one.
//
// ICONS: ONE atlas for all 200 (like skills v4, js/skillsv4/icons.js): cell n-1 is WPN-n, ATLAS.cell px, ATLAS.cols a row,
// built OFFLINE by a tool (tools/weapons200_atlas.mjs, in the models phase) that renders each finished recipe through the game's
// own icon renderer (weapons.js renderIcon + the ink of ICON_STYLE c) at 64 px and packs them into one WebP data URL (sheet.js).
// In play an icon is a CSS sprite of that sheet (no PNG encode, no request, no three.js per icon); until the sheet exists the
// game's icon path (weapons.js iconFor: rendered from the model) serves, so the icon always matches the model.
export const ATLAS = { cell: 64, cols: 15, rows: 14, w: 960, h: 896 }; // 210 cells for 200 items (10 spare)
export const cellOf = (id) => { const n = typeof id === 'number' ? id : +String(id).replace(/^WPN-/, ''); return Number.isInteger(n) && n >= 1 && n <= 200 ? n - 1 : -1; };
export const cellXY = (id) => { const c = cellOf(id); return c < 0 ? null : { x: (c % ATLAS.cols) * ATLAS.cell, y: Math.floor(c / ATLAS.cols) * ATLAS.cell }; };

// the game category an item PLAYS AS in phase 1 (rules.js NEW_CATS crossbow / orb / book need their own moves and hand rules,
// Roy's decision first): a crossbow plays as the greatbow, an orb and a book as the wand's focus
export const PLAYS_AS = { crossbow: 'greatbow', orb: 'focus', book: 'focus' };
export const playsAs = (cat) => PLAYS_AS[cat] || cat;

// the batches of the models phase: 16 items or fewer each, one class and one or two kinds, in level order (the agent sees the
// neighbours it must differ from). [name, class, package categories]
export const BATCH_PLAN = [
  ['w1', 'warrior', ['one_hand_sword']], ['w2', 'warrior', ['one_hand_axe', 'two_hand_axe']], ['w3', 'warrior', ['two_hand_sword']],
  ['w4', 'warrior', ['shield']], ['a1', 'archer', ['bow']], ['a2', 'archer', ['crossbow']], ['a3', 'archer', ['arrow_stack']],
  ['r1', 'rogue', ['dagger']], ['r2', 'rogue', ['charm']], ['z1', 'wizard', ['wand']], ['z2', 'wizard', ['energy_orb']],
  ['z3', 'wizard', ['staff']], ['z4', 'wizard', ['levitating_book']],
];
// rows -> { batch: [ids] } with any kind over 16 split in level order (w1: 24 swords -> w1a 12 + w1b 12; w3: 25 -> 13 + 12; r1: 22 -> 11 + 11)
export function batches(rows) {
  const out = {};
  for (const [b, cls, cats] of BATCH_PLAN) {
    const ids = rows.filter((r) => r.cls === cls && cats.includes(r.pcat)).sort((x, y) => x.lvl - y.lvl || x.n - y.n).map((r) => r.id);
    if (ids.length <= 16) { out[b] = ids; continue; }
    const h = Math.ceil(ids.length / 2); out[b + 'a'] = ids.slice(0, h); out[b + 'b'] = ids.slice(h);
  }
  return out;
}
export const RECIPES = {}; // 'WPN-NNNN' -> builder (filled by the models phase's batch files)

// the placeholder look of an item: the existing base of the category it plays as whose level window holds its level (the
// nearest below otherwise). bases: catalog.js BASES; ids: BASE_IDS; has(id): there is a builder for it
export function placeholderBase(row, BASES, ids, has = () => true) {
  const cat = playsAs(row.cat), L = row.lvl;
  const all = ids.map((b) => BASES[b]).filter((d) => d && d.cat === cat && !d.retired && !String(d.id).startsWith('sa_wpn_') && has(d.id));
  const inWin = all.filter((d) => d.lvl <= L && d.max >= L);
  if (inWin.length) return inWin.sort((a, b) => b.lvl - a.lvl)[0].id;
  const below = all.filter((d) => d.lvl <= L).sort((a, b) => b.lvl - a.lvl);
  return (below[0] || all.sort((a, b) => a.lvl - b.lvl)[0])?.id || null;
}
