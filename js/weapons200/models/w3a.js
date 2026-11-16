// WEAPONS 200, batch w3a (registry.js batches(): the warrior's two-handed swords, levels 10-130, the first 13 of 25). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"), on the warrior family's helpers (models/w1b.js: wsword,
// the 'wx_' outlines, guards and pommels, EXTRAS). The category wins: a package's "hammer-axe" / "double-bit axe" on a greatsword
// becomes a greatsword with that weapon's mass (a square heavy end, crescent guards). Levels 10-60 plain and worn, 100-130 ornate.
import { ACC, MAT } from '../kit.js';
import { mp, wsword } from './w1b.js';

export const BATCH = 'w3a';
const G2 = [-.34, .2, .034]; // (the greatsword's grip, named where a detail reads it)

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0033': { he: 'להב שומר המזח', es: 'Gran Hoja del Guardamuelles' },
  'WPN-0034': { he: 'פטיש הסופה', es: 'Martillo Vendaval' },
  'WPN-0035': { he: 'מחולל ההריסות', es: 'Hacedor de Naufragios' },
  'WPN-0036': { he: 'נפילת הגחלים', es: 'Caída de Ceniza' },
  'WPN-0037': { he: 'שובר השוניות', es: 'Rompearrecifes' },
  'WPN-0038': { he: 'טיטאן האפר', es: 'Titán Ceniciento' },
  'WPN-0039': { he: 'קציר האובסידיאן', es: 'Cosecha de Obsidiana' },
  'WPN-0040': { he: 'הוצאה להורג בענבר', es: 'Ejecución de Ámbar' },
  'WPN-0041': { he: 'ענק כבול הקרח', es: 'Coloso Encadenado al Hielo' },
  'WPN-0042': { he: 'הבהמות חסרת השורשים', es: 'Behemot sin Raíces' },
  'WPN-0046': { he: 'שאגת הטיטאן האדום', es: 'Rugido del Titán Rojo' },
  'WPN-0047': { he: 'שובר הירוק', es: 'Quebrantador Verdeante' },
  'WPN-0049': { he: 'קרע הסחלב', es: 'Ruptura de Orquídea' },
};

export const SPECS = {
  // long execution kopis; shell-laminated steel; scalloped reef-cut edges; green (plain, worn)
  'WPN-0033': { kind: 'sword2', blade: 'kopis', edge: 'scallop', L: 1.1, w: .07, curve: .06, guard: 'cross', gw: .15, pommel: 'disc', fuller: false,
    pal: { ...MAT.shellSteel, wrap: '#2a4a30' }, acc: ACC.green },
  // broad wave-greatblade; red-sand bronze; twin tapering horn quillons; red
  'WPN-0034': { kind: 'sword2', blade: 'wx_wave', L: 1.04, w: .072, guard: 'horns', gw: .17, pommel: 'ball',
    pal: MAT.redBronze, acc: ACC.red },
  // "heavy hammer-axe" -> a greatsword with a hammer's square heavy end; obsidian-veined iron; jagged basalt fractures; violet
  'WPN-0035': { kind: 'sword2', blade: 'wx_execution', tip: 'blunt', edge: 'jagged', L: .86, w: .094, guard: 'bar', gw: .15, pommel: 'wx_mace', fuller: false,
    pal: { ...MAT.obsidianIron, guardL: '#6a5a80' }, acc: ACC.violet, det: ['fractures'] },
  // blade-wing claymore; amber-caged electrum; suspended resin inclusions; gold
  'WPN-0036': { kind: 'sword2', blade: 'wx_claymore', L: 1.14, w: .062, guard: 'wing', gw: .19, pommel: 'gem',
    pal: MAT.electrum, acc: ACC.amber, det: ['inclusions'] },
  // colossal leaf sword; frost quartz alloy; forked crystalline teeth; black-gold
  'WPN-0037': { kind: 'sword2', blade: 'leaf', tip: 'split', edge: 'teeth', L: 1.08, w: .08, guard: 'fang', gw: .15, pommel: 'shard', fuller: false,
    pal: { ...MAT.frostQuartz, guard: '#2a2420', guardL: '#e8b840' }, acc: ACC['black-gold'] },
  // "crescent double-bit axe" -> a greatsword with a crescent guard both ways; rootbound verdigris; twisted vine-wire binding; teal
  'WPN-0038': { kind: 'sword2', blade: 'broad', L: .98, w: .066, guard: 'wx_crescentGuard', gw: .2, pommel: 'crescent', grip: G2,
    pal: { ...MAT.verdigris, guard: '#7a5a2a', guardL: '#c8e8a0' }, acc: ACC.teal, det: ['vine', 'knot'] },
  // two-tone stepped longsword; marble-inlaid silver; Olympian column flute accents; prismatic
  'WPN-0039': { kind: 'sword2', blade: 'wx_stepped', L: 1.18, w: .058, guard: 'scroll', gw: .15, pommel: 'column', grip: G2, fuller: false,
    pal: MAT.marbleSilver, acc: ACC.prismatic, det: ['flutes'] },
  // greatsword with hollow center; smoked moonsteel; off-axis crescent cutouts; amber
  'WPN-0040': { kind: 'sword2', blade: 'wx_hollow', L: 1.1, w: .074, guard: 'disc', gw: .13, pommel: 'ring', fuller: false,
    pal: mp('#d8dce6', '#5a5e6e', '#34364a', '#3a3c4a', '#b8bccc', '#22202a', '#121016'), acc: ACC.amber, x: [['hollow'], ['crescents']] },
  // split-blade cleaver; sapphire-fused alloy; a floating triangular inset; blue
  'WPN-0041': { kind: 'sword2', blade: 'cleaver', tip: 'split', L: .96, w: .066, guard: 'claw', gw: .14, pommel: 'disc', fuller: false,
    pal: mp('#e0ecff', '#2a4a9a', '#1a2a6a', '#2a3a6a', '#9ab8f0', '#14183a', '#0a0e24'), acc: ACC.blue, x: [['inset']] },
  // curved pole cleaver; bloodglass steel; a red translucent channel; cyan
  'WPN-0042': { kind: 'sword2', blade: 'wx_pole', L: 1.16, w: .095, guard: 'thorn', gw: .13, pommel: 'spike', fuller: false,
    pal: { ...MAT.bloodglass, wrap: '#1a4a50' }, acc: ACC.cyan, det: ['channel'] },
  // broad wave-greatblade; sun gilded titanium; radiant wing-like facets; gold (ornate: a sunburst guard)
  'WPN-0046': { kind: 'sword2', blade: 'wx_wave', L: 1.2, w: .08, guard: 'wx_sun', gw: .17, pommel: 'gem', fuller: false,
    pal: mp('#fff6d0', '#e8c060', '#b88a2a', '#c89a3a', '#fff0b0', '#5a2a14', '#2a1408'), acc: ACC.gold, x: [['wingfacets'], ['runes', 3]] },
  // "heavy hammer-axe" -> a heavy square-ended greatsword; tidepearl; a shell spiral and pearl pins; black-gold (ornate: a shell cup)
  'WPN-0047': { kind: 'sword2', blade: 'wx_execution', tip: 'blunt', L: 1.16, w: .066, guard: 'shell', gw: .16, pommel: 'wx_pearl', fuller: false,
    pal: mp('#fff8f0', '#d8cce0', '#a898b8', '#2a2420', '#e8b840', '#2a2030', '#e8b840'), acc: ACC['black-gold'], x: [['pearls'], ['spiral']] },
  // colossal leaf sword; starshard iridium; three concentric orbital rings; prismatic (ornate: a crown guard, a lit core)
  'WPN-0049': { kind: 'sword2', blade: 'leaf', L: 1.24, w: .09, guard: 'wx_crown', gw: .15, pommel: 'wx_prism', fuller: false, coreGlow: true,
    pal: mp('#ffffff', '#c8b8f0', '#8878c8', '#4a4a6a', '#e8e8ff', '#1a1a3a', '#e8f4ff'), acc: ACC.prismatic, x: [['halo', .5, .2, 0], ['halo', .5, .25, 1], ['halo', .5, .3, 0]] },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => wsword(g, s)]));
