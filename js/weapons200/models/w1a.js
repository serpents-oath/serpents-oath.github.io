// WEAPONS 200, batch w1a (registry.js batches(): the warrior's one-handed swords, levels 10-100, the first 12 of 24). The recipe's
// proof batch (docs/weapons/01_DESIGN.md, "Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC (kit.js;
// derived from the package's visual_identity, the category winning where the package's silhouette names another kind), built by
// kit.js sword(). The package's words are kept beside each spec so a reviewer can check the reading.
import { sword, pal, ACC } from '../kit.js';

export const BATCH = 'w1a';
// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0001': { he: 'קסיפוס הנמל', es: 'Xifos del Puerto' },
  'WPN-0002': { he: 'שפל הנחושת', es: 'Reflujo de Cobre' },
  'WPN-0003': { he: 'דין הספנים', es: 'Veredicto del Marinero' },
  'WPN-0004': { he: 'הקוץ הדלפי', es: 'Espina Délfica' },
  'WPN-0005': { he: 'חוצב השוניות', es: 'Tallador de Arrecifes' },
  'WPN-0006': { he: 'דרור האפר', es: 'Gorrión Ceniciento' },
  'WPN-0007': { he: 'אנקול המעבורתן', es: 'Garfio del Barquero' },
  'WPN-0008': { he: 'בוקע שובל הזהב', es: 'Hendedor de la Estela Dorada' },
  'WPN-0009': { he: 'גלדיוס ניב הכפור', es: 'Gladius Colmillo de Escarcha' },
  'WPN-0010': { he: 'קוץ הירק', es: 'Espina Verdeante' },
  'WPN-0011': { he: 'שבועת השיש', es: 'Juramento de Mármol' },
  'WPN-0014': { he: 'סהר הארגמן', es: 'Creciente Carmesí' },
};

export const SPECS = {
  // straight needle gladius; river-forged bronze; terraced hammer marks; blue
  'WPN-0001': { kind: 'sword1', blade: 'needle', L: .7, w: .06, guard: 'disc', gw: .085, pommel: 'ball', pal: pal('bronze', { wrap: '#1e3a6a' }), acc: ACC.blue, det: ['hammer'] },
  // long rapier with shell guard; blue-patina copper; woven copper knotwork; cyan
  'WPN-0002': { kind: 'sword1', blade: 'rapier', L: .98, w: .05, guard: 'shell', gw: .09, pommel: 'knot', fuller: false, pal: pal('copperPatina'), acc: ACC.cyan, det: ['knot'] },
  // broad cleaver with crescent bevel; blackened wrought iron; scarred chipped crossguard; green
  'WPN-0003': { kind: 'sword1', blade: 'cleaver', tip: 'clip', L: .62, w: .045, guard: 'chipped', gw: .11, pommel: 'disc', fl: .5, pal: pal('wroughtIron', { wrap: '#2a5a2a' }), acc: ACC.green, det: ['hammer'] },
  // "hooked crescent axe" -> a sword: the khopesh, a straight blade hooked back like a crescent; ivory-wrapped meteoric iron; carved tusk pommel; red
  'WPN-0004': { kind: 'sword1', blade: 'khopesh', tip: 'blunt', L: .78, w: .05, guard: 'bar', gw: .07, pommel: 'tusk', fuller: false, pal: pal('meteoric', { wrap: '#8a2a20' }), acc: ACC.red },
  // bird-wing parrying sword; shell-laminated steel; scalloped reef-cut edges; violet
  'WPN-0005': { kind: 'sword1', blade: 'straight', edge: 'scallop', L: .8, w: .052, guard: 'wing', gw: .12, pommel: 'fish', pal: pal('shellSteel'), acc: ACC.violet },
  // reverse-curved falcata; red-sand bronze; twin tapering horn quillons; gold
  'WPN-0006': { kind: 'sword1', blade: 'falcata', L: .74, w: .05, guard: 'horns', gw: .1, pommel: 'crescent', fuller: false, pal: pal('redBronze'), acc: ACC.gold },
  // "triangular bearded axe" -> a sword: the ferryman's hook, a broad straight blade with a back-hook at the tip; obsidian-veined iron;
  // jagged basalt fractures; black-gold
  'WPN-0007': { kind: 'sword1', blade: 'broad', tip: 'hook', edge: 'jagged', L: .64, w: .062, guard: 'hornsBack', gw: .09, pommel: 'spike', fuller: false, pal: pal('obsidianIron'), acc: ACC['black-gold'], det: ['fractures'] },
  // forward-kukri sickle sword; amber-caged electrum; suspended resin inclusions; teal
  'WPN-0008': { kind: 'sword1', blade: 'sickle', L: .72, w: .05, guard: 'claw', gw: .08, pommel: 'ring', fuller: false, pal: pal('electrum', { wrap: '#1e5a50' }), acc: ACC.amber, det: ['inclusions'] },
  // "three-pronged war-axe" -> a sword: a gladius whose point forks in three; frost quartz alloy; forked crystalline teeth; prismatic
  'WPN-0009': { kind: 'sword1', blade: 'gladius', tip: 'trident', L: .66, w: .052, guard: 'fang', gw: .09, pommel: 'shard', pal: pal('frostQuartz'), acc: ACC.prismatic, edgeGlow: true },
  // leaf-blade xiphos; rootbound verdigris; twisted vine-wire binding; amber
  'WPN-0010': { kind: 'sword1', blade: 'leaf', L: .8, w: .044, guard: 'thorn', gw: .1, pommel: 'gem', ricasso: .08, pal: pal('verdigris'), acc: ACC.amber, det: ['vine'] },
  // split-tip kopis; marble-inlaid silver; Olympian column flute accents; blue
  'WPN-0011': { kind: 'sword1', blade: 'kopis', tip: 'split', L: .82, w: .05, guard: 'scroll', gw: .11, pommel: 'column', fuller: false, pal: pal('marbleSilver'), acc: ACC.blue, det: ['flutes'] },
  // "long rapier with shell guard" (the same words as WPN-0002) -> told apart: a long crescent sabre with a full cup and knuckle bow;
  // bloodglass steel; red translucent channel; red
  'WPN-0014': { kind: 'sword1', blade: 'crescent', L: .96, w: .04, guard: 'cup', gw: .085, pommel: 'gem', fuller: false, pal: pal('bloodglass'), acc: ACC.red, det: ['channel'] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => sword(g, s)]));
