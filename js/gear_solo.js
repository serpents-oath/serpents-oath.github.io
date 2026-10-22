// Round 33 (Roy's MASTER spec 6, 11, 13.1, 26): the 48 standalone identities' models. Each is its own design (none is a set
// piece recoloured): its silhouette, materials and motif come from its name and story (catalog.js STANDALONE). Weapons are
// authored like weapons.js BUILD (grip at the origin, blade or head along +z, x across, y thickness; a pair is
// {right, left}), shields in SHIELD_BUILD's F space (x up the arm, z across, +y out of the face, radius ~.42), armour and
// wings like gear_armor.js. Rarity (R()): EPIC adds ornament and a controlled glow, LEGENDARY a distinctive finish.
import { KIT } from './weapons.js';
import { R, gem, glowBall, motes } from './gearkit.js';

const { THREE, box, tcyl, ball, cone, pivot, M, flat, rod, band, seg, chain, sym, mirrorX, noOL, px, blade, plate, grip, cyl0, crystal, glowPlate,
  featherPts, petalPts, torusGeo, flower, cap, plume, cheekGuards, cuiR, cuirass, cuiBand, onCui, belt, epomides, pauldrons, pteruges, bootPair,
  bootFoot, shinR, shin, shinBand, featherWing, wingRig, BUILD, SHIELD_BUILD, GEAR_BUILD, PXFAM, PXACC, HP, PI } = KIT;
const glowB = { basic: true, noShadow: true }, nS = { noShadow: true };
const haft = (g, z0, z1, r, c) => px(rod(g, r, r * .92, z0, z1, c, 8), 'rod');
const ring = (p, r, t, color, x, y, z, rx = HP, opts) => { const m = M(p, torusGeo(r, t), color, x, y, z, opts); m.rotation.x = rx; return m; };
const ell = (rx, rz, n = 18, x0 = 0) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.push([x0 + Math.cos(a) * rx, Math.sin(a) * rz]); } return o; };
const crack = (p, pts, color) => { for (let i = 0; i < pts.length - 1; i++) seg(p, pts[i], pts[i + 1], .007, .007, color, 4, glowB); };
const front = (y, d = 0) => cuiR(y) * .74 + d;
const shoulders = (b, fn) => { for (const [sx, nm] of [[-1, 'armL'], [1, 'armR']]) { const pv = pivot(b(nm), sx * .015, .01, 0); pv.rotation.z = -sx * .3; fn(pv, sx); } };
const helmShell = (h, color, th = PI * .56, sz = 1.08) => { const c = cap(h, .262, th, color, .27, -.02); c.scale.set(1, 1.02, sz); return c; };
const brim = (h, y, color, r = .264, sz = 1.08, w = .032) => { const b = px(tcyl(h, r, r, w, color, 0, y, -.02, 16), 'band'); b.scale.z = sz; return b; };
const pair = (fn) => ({ right: (g) => fn(g, 1), left: (g) => fn(g, -1) });
const S = {}; // id -> builder (weapons: (g) or {right,left}; shields: (F); armour: like GEAR_BUILD)

// ======================================================================================== SHIELDS
// Shepherd's Bulwark (8): woven wicker and goat hide in a bronze rim
S.shepherd_bulwark = { shield(F) {
  px(flat(F, ell(.42, .38), .05, '#8a6a3a'), 'wood').castShadow = true;
  for (let i = -4; i <= 4; i++) { px(box(F, .78 * Math.sqrt(1 - (i / 5) ** 2), .02, .03, i % 2 ? '#b08a50' : '#9a7440', 0, .03, i * .075), 'wood'); } // the weave
  for (let i = -4; i <= 4; i++) px(box(F, .025, .024, .7 * Math.sqrt(1 - (i / 5) ** 2), '#6e5230', i * .085, .036, 0, nS), 'wood');
  const hide = px(flat(F, ell(.2, .17, 12, -.04), .02, '#d8ccb0'), 'fur'); hide.position.y = .05; // a goat hide patch
  ring(F, .42, .028, '#c08436', 0, .02, 0, HP).scale.y = .9;
  if (R() >= 1) px(ball(F, .05, '#c08436', 0, .06, 0, 1), 'band').scale.y = .5;
  if (R() >= 2) glowBall(F, .022, '#ffe490', 0, .085, 0);
} };
// Oath of the Exile (65): a battered bronze aspis bearing a broken chain
S.oath_exile = { shield(F) {
  const d = px(ball(F, .43, '#a87a3a', 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .2, 1);
  ring(F, .43, .035, '#d8a850', 0, 0, 0);
  for (const [x, z, r] of [[.2, -.15, .04], [-.12, .25, .03], [-.25, -.2, .035]]) noOL(cyl0(F, r, .02, '#7a5424', x, .085, z, 'y')); // dents
  const ch = pivot(F, 0, .09, 0);
  for (let i = 0; i < 5; i++) { if (i === 2) continue; const l = M(ch, torusGeo(.035, .011), '#4a4852', (i - 2) * .075, 0, (i - 2) * .05); l.rotation.set(i % 2 ? 0 : HP, .6, 0); px(l, 'chain'); } // the broken chain
  for (const s of [-1, 1]) noOL(box(ch, .02, .02, .05, '#4a4852', s * .03, 0, s * .02)).rotation.y = s * .8;
  if (R() >= 1) ring(F, .3, .01, '#e8b840', 0, .07, 0);
  if (R() >= 2) { noOL(box(F, .012, .012, .12, '#ffe490', 0, .1, 0, glowB)).rotation.y = .6; motes(F, 5, .3, -.05, .05, '#ffe490'); }
} };
// Ashen Sentinel (140): a tower shield of grey volcanic stone, embers whispering in its cracks
S.ashen_sentinel = { shield(F) {
  const tw = [[.55, -.26], [.6, 0], [.55, .26], [-.5, .3], [-.62, 0], [-.5, -.3]];
  px(flat(F, tw.map(([x, z]) => [x * 1.04, z * 1.08]), .06, '#3a3836'), 'stone').castShadow = true;
  px(flat(F, tw, .08, '#6e6a66'), 'stone').position.y = .01;
  for (const x of [-.3, 0, .3]) px(box(F, .03, .09, .56, '#4a4644', x, .03, 0), 'stone');
  crack(F, [[.4, .06, -.1], [.2, .06, .05], [.05, .06, -.02], [-.15, .06, .12], [-.38, .06, .04]], '#ff7a2a');
  crack(F, [[.1, .06, .2], [.0, .06, .05]], '#ffb040');
  if (R() >= 1) crack(F, [[-.1, .06, -.24], [-.2, .06, -.08], [-.32, .06, -.14]], '#ff7a2a');
  if (R() >= 2) { glowBall(F, .04, '#ffb040', .05, .1, -.02); motes(F, 6, .35, -.2, .2, '#ff9a3a'); }
} };
// The Unbroken Horizon (235): a round of night, stars circling slowly round its rim
S.unbroken_horizon = { shield(F) {
  const d = px(ball(F, .44, '#1a1e3a', 0, 0, 0, 2), 'shieldface'); d.scale.set(1, .18, 1);
  ring(F, .44, .03, '#cfd6e0', 0, 0, 0);
  const hz = noOL(box(F, .02, .02, .8, '#ffd27a', 0, .08, 0, glowB)); // the horizon line, sunrise gold
  const sun = noOL(cyl0(F, .1, .02, '#ffd27a', -.04, .075, 0, 'y')); sun.scale.x = .5;
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; noOL(ball(F, i % 3 ? .014 : .024, '#f4f8ff', Math.cos(a) * .37, .07, Math.sin(a) * .37, 0, glowB)); }
  if (R() >= 1) ring(F, .3, .006, '#9ab8e8', 0, .075, 0, HP, glowB);
  if (R() >= 2) motes(F, 8, .48, -.1, .1, '#f4f8ff');
} };

// ======================================================================================== ONE-HANDED SWORDS
// Olive-Grove Kopis (3): a farmer's curved blade, an olive-wood hilt bound with cord
S.grove_kopis = (g) => {
  grip(g, -.12, .13, .03, '#8a6a3a', '#5a3a1a', 3); px(ball(g, .04, '#6e5230', 0, 0, -.14, 1), 'wood').scale.set(1.3, 1, 1);
  for (let i = 0; i < 4; i++) px(band(g, .034, -.06 + i * .05, .01, '#d8c8a0'), 'wrap');
  px(box(g, .12, .05, .04, '#6e5230', 0, 0, .15), 'wood');
  blade(g, [[.04, .17], [.06, .45], [.1, .7], [.06, .9], [-.02, .98], [-.035, .72], [-.04, .4], [-.03, .17]], '#c8ccd0', '#8a9098', { inset: .014 }); // a forward-curved kopis
  if (R() >= 1) { for (const sx of [-1, 1]) px(petalLeaf(g, sx * .07, .15, sx * .9), 'plate'); }
  if (R() >= 2) noOL(box(g, .008, .046, .5, '#e8f8a0', .02, 0, .55, glowB)).rotation.y = -.05;
};
function petalLeaf(g, x, z, rz, col = '#6a8a3a', s = 1) { const q = pivot(g, x, 0, z); q.rotation.y = rz; return flat(q, petalPts(.04 * s, .1 * s), .012, col); }
// The Last Argive (50): the sword of the last Argive at the gate: a notched leaf blade, a broken crest of red at the pommel
S.last_argive = (g) => {
  grip(g, -.12, .14, .031, '#3a2618', '#24170f', 3);
  cyl0(g, .055, .03, '#c08436', 0, 0, -.15, 'z');
  px(box(g, .26, .05, .05, '#8a5a24', 0, 0, .16), 'band'); for (const s of [-1, 1]) ball(g, .028, '#f4cc7c', s * .13, 0, .16, 0);
  blade(g, [[.045, .18], [.04, .4], [.075, .7], [.06, .8], [.068, .84], [0, 1.02], [-.07, .84], [-.08, .66], [-.06, .55], [-.07, .5], [-.04, .3], [-.045, .18]], '#f4cc7c', '#c08436', { fuller: ['#8a5a24', .24, .74, .016] }); // notched in battle
  for (let i = 0; i < 4; i++) px(seg(g, [0, 0, -.17], [(i - 1.5) * .03, -.03, -.32], .012, .02, '#a82a24', 4), 'cloth');
  if (R() >= 1) gem(g, 0, .03, .16, .018, '#e8484a', '#c08436');
  if (R() >= 2) noOL(box(g, .01, .05, .5, '#ffe490', 0, 0, .5, glowB));
};
// Moonlit Pursuer (120): a silver blade thin as a moonbeam, its guard a stag's antlers
S.moonlit_pursuer = (g) => {
  grip(g, -.12, .14, .028, '#2e4a32', '#1e3020', 3);
  const pm = pivot(g, 0, 0, -.16); const m = flat(pm, [[.05, 0], [.02, .04], [-.04, .03], [-.05, -.01], [0, -.05]], .02, '#cfd6e0'); px(m, 'band'); // a crescent pommel
  for (const s of [-1, 1]) { chain(g, [[0, 0, .15], [s * .08, 0, .17], [s * .14, 0, .25], [s * .16, 0, .32]], .014, .006, '#e8e4dc', 4); seg(g, [s * .1, 0, .19], [s * .16, 0, .19], .008, .005, '#e8e4dc', 4); } // antler guard
  blade(g, sym([[.03, .17], [.03, .7], [.026, .9], [0, 1.04]]), '#f4f8ff', '#9ab8e8', { t: .022, inset: .01, edgeEm: '#3a4a6a' });
  if (R() >= 1) noOL(box(g, .006, .03, .7, '#d8ecff', 0, 0, .55, glowB));
  if (R() >= 2) motes(g, 7, .08, .3, 1.0, '#d8ecff');
};
// The Unwritten Edge (220): a blade of vellum and light the Fates never finished writing
S.unwritten_edge = (g) => {
  grip(g, -.12, .14, .03, '#e8dcc0', '#8a7a5a', 4);
  px(cyl0(g, .05, .1, '#c89a4a', 0, 0, -.16, 'x'), 'band'); // a scroll-rod pommel
  px(box(g, .24, .04, .06, '#c89a4a', 0, 0, .16), 'band');
  const pts = sym([[.06, .18], [.065, .6], [.05, .88], [0, 1.0]]);
  plate(g, pts, .02, '#f4ead4', '#c89a4a', .016); // vellum
  for (let i = 0; i < 6; i++) noOL(box(g, .07 - i * .006, .03, .008, '#3a5a9a', 0, 0, .26 + i * .1)); // lines of writing
  noOL(box(g, .012, .034, .2, '#e8f0ff', 0, 0, .9, glowB)); // the unwritten end, light
  if (R() >= 1) for (const s of [-1, 1]) gem(g, s * .1, .025, .16, .014, '#7a9ae0', null);
  if (R() >= 2) motes(g, 8, .1, .7, 1.05, '#e8f0ff');
};

// ======================================================================================== ONE-HANDED AXES
// Woodsman's Bite (5): a broad iron bit on a notched oak haft
S.woodsman_bite = (g) => {
  haft(g, -.14, .78, .032, '#8a6a3a');
  for (let i = 0; i < 6; i++) noOL(box(g, .07, .01, .012, '#5a3a1a', 0, 0, .1 + i * .07)).rotation.z = .5; // notches
  grip(g, -.14, .1, .035, '#3a2618', '#24170f', 2);
  const z = .66; blade(g, [[.03, z - .1], [.2, z - .16], [.25, z - .02], [.22, z + .14], [.03, z + .08]], '#c8ccd0', '#6e7480', { inset: .02 });
  px(box(g, .08, .08, .14, '#4a4852', -.02, 0, z), 'band');
  if (R() >= 1) px(cone(g, .02, .08, '#4a4852', -.08, 0, z, 4), 'band').rotation.z = HP;
  if (R() >= 2) noOL(box(g, .012, .03, .26, '#ffd27a', .235, 0, z, glowB));
};
// Bronze Revenant (75): soot-black bronze dragged from a hoplite's grave, a skull at the socket
S.bronze_revenant = (g) => {
  haft(g, -.14, .8, .03, '#2a1e18');
  grip(g, -.14, .12, .034, '#3a2618', '#140e0a', 3);
  const z = .64; blade(g, [[.035, z - .08], [.2, z - .2], [.3, z - .12], [.28, z + .12], [.2, z + .2], [.035, z + .08]], '#8a6a3a', '#3a2a1e', { inset: .022 });
  const sk = px(ball(g, .055, '#d8ccb0', 0, 0, z + .08, 1), 'bone'); sk.scale.set(1, .9, 1.1);
  for (const s of [-1, 1]) noOL(ball(g, .014, R() >= 1 ? '#7affd0' : '#140e0a', s * .022, .045, z + .1, 0, R() >= 1 ? glowB : undefined));
  for (let i = 0; i < 3; i++) px(seg(g, [0, 0, z - .12], [(i - 1) * .03, -.04, z - .26], .008, .012, '#a8201c', 4), 'cloth');
  if (R() >= 2) motes(g, 6, .2, z - .15, z + .2, '#7affd0');
};
// Gorgon's Kiss (160): a bit shaped like petrified snake hair, an open green eye
S.gorgon_kiss = (g) => {
  haft(g, -.14, .82, .03, '#4a5a3a');
  grip(g, -.14, .12, .034, '#2a3a20', '#141e10', 3);
  const z = .66; blade(g, [[.035, z - .06], [.18, z - .14], [.26, z - .06], [.27, z + .06], [.2, z + .16], [.035, z + .08]], '#a8a89a', '#6e7064', { inset: .02 });
  for (let i = 0; i < 5; i++) { const a = -.7 + i * .35; chain(g, [[.2, 0, z], [.2 + Math.cos(a) * .12, 0, z + Math.sin(a) * .14], [.24 + Math.cos(a) * .18, 0, z + Math.sin(a) * .2]], .016, .008, '#8a8a7c', 4); } // stone serpents off the edge
  noOL(cyl0(g, .035, .05, '#e8e4c8', .12, 0, z, 'y')); noOL(cyl0(g, .018, .056, '#3ac06a', .12, 0, z, 'y', R() >= 1 ? glowB : undefined)); noOL(box(g, .008, .06, .03, '#0a140a', .12, 0, z));
  if (R() >= 2) motes(g, 6, .22, z - .1, z + .2, '#8dff5a');
};
// Heaven-Sunderer (260): a silver axe with a whole thunderbolt caught in it
S.heaven_sunderer = (g) => {
  haft(g, -.14, .86, .03, '#7a8aa8');
  for (let i = 0; i < 3; i++) px(band(g, .036, .2 + i * .2, .02, '#3a8aff'), 'band');
  grip(g, -.14, .12, .034, '#2a3a6a', '#141e3a', 3);
  const z = .68; blade(g, [[.035, z - .1], [.22, z - .2], [.34, z - .04], [.3, z + .14], [.16, z + .2], [.035, z + .1]], '#ffffff', '#c8d4e8', { inset: .02 });
  const bz = pivot(g, .19, .02, z); glowPlate(bz, [[.02, -.16], [-.04, .0], [.01, .0], [-.03, .16], [.06, -.02], [.0, -.02]], .02, '#9fd0ff', '#3a8aff', .006); // the caught bolt
  if (R() >= 1) crack(g, [[.035, .03, z - .05], [.1, .03, z + .02], [.16, .03, z - .03]], '#bfe6ff');
  if (R() >= 2) motes(g, 8, .25, z - .2, z + .25, '#bfe6ff');
};

// ======================================================================================== TWO-HANDED SWORDS
// Thessalian Longblade (10): a long iron cavalry sword, heavy and steady
S.thessalian_longblade = (g) => {
  grip(g, -.36, .14, .034, '#3a2618', '#24170f', 4);
  px(ball(g, .05, '#76808e', 0, 0, -.38, 1), 'band');
  px(box(g, .34, .05, .06, '#4a4852', 0, 0, .17), 'band');
  blade(g, sym([[.06, .2], [.062, 1.1], [.045, 1.38], [0, 1.52]]), '#c8ccd0', '#8a9098', { fuller: ['#5a606a', .26, 1.2, .018] });
  if (R() >= 1) for (const s of [-1, 1]) px(cone(g, .02, .06, '#aab3c0', s * .17, 0, .17, 4), 'band').rotation.z = -s * HP;
  if (R() >= 2) noOL(box(g, .01, .05, .9, '#d8ecff', 0, 0, .7, glowB));
};
// Heracles' Labour (85): a broad blade forged in the fire of twelve labours, the lion's hide bound round its hilt
S.labour_heracles = (g) => {
  grip(g, -.36, .14, .038, '#a8702a', '#8a4a1c', 4);
  for (let i = 0; i < 6; i++) px(cone(g, .02, .06, '#f0c878', (i % 2 ? 1 : -1) * .04, 0, -.3 + i * .08, 4), 'fur').rotation.z = (i % 2 ? -1 : 1) * HP; // lion hide tufts
  px(ball(g, .06, '#d8a048', 0, 0, -.4, 1), 'fur');
  px(box(g, .36, .07, .07, '#8a5a24', 0, 0, .17), 'band');
  blade(g, sym([[.1, .2], [.11, .9], [.09, 1.3], [0, 1.48]]), '#e0b860', '#a87a3a', { t: .04, inset: .02 });
  for (let i = 0; i < 12; i++) noOL(ball(g, .012, '#5a3a20', (i % 2 ? .04 : -.04), .03, .3 + i * .08, 0)); // twelve labours, struck in
  if (R() >= 1) gem(g, 0, .04, .17, .022, '#ffc83a', '#8a5a24');
  if (R() >= 2) motes(g, 8, .14, .3, 1.4, '#ffc83a');
};
// Pyre of Patroclus (175): grief and flame, the pyre still burning along the blade
S.pyre_patroclus = (g) => {
  grip(g, -.36, .14, .034, '#3a2a20', '#1e140e', 4);
  px(cone(g, .05, .1, '#c08436', 0, 0, -.42, 6), 'band').rotation.x = -HP;
  for (const s of [-1, 1]) chain(g, [[0, 0, .16], [s * .12, 0, .2], [s * .2, 0, .14]], .03, .014, '#8a5a24', 4);
  blade(g, sym([[.07, .2], [.08, .8], [.06, 1.25], [0, 1.45]]), '#ffd27a', '#4a3020', { t: .036, inset: .022, coreEm: '#3a1000' });
  for (let i = 0; i < 6; i++) { const q = pivot(g, (i % 2 ? .07 : -.07), 0, .35 + i * .17); q.rotation.y = (i % 2 ? -1 : 1) * .4; glowPlate(q, [[0, 0], [.04, .05], [.01, .14], [-.03, .05]], .012, '#ff9a2a', '#ffd24a', .006); } // flames off the edges
  if (R() >= 1) noOL(box(g, .012, .05, 1.0, '#ff8a1a', 0, 0, .75, glowB));
  if (R() >= 2) motes(g, 10, .14, .3, 1.5, '#ffb040');
};
// Eclipse Warden (245): black as an eclipse, a ring of violet fire round the guard
S.eclipse_warden = (g) => {
  grip(g, -.36, .14, .034, '#1e0c28', '#0a0410', 4);
  px(ball(g, .05, '#140c1a', 0, 0, -.4, 1), 'band');
  const gd = pivot(g, 0, 0, .18); noOL(cyl0(gd, .14, .03, '#05030a', 0, 0, 0, 'z')); ring(gd, .15, .016, '#c84aff', 0, 0, 0, 0, glowB); // the eclipsed sun at the guard
  blade(g, sym([[.075, .24], [.08, 1.0], [.05, 1.36], [0, 1.52]]), '#3a2a4a', '#0a0410', { inset: .018, edgeEm: '#1a0a2a' });
  noOL(box(g, .008, .05, 1.1, '#c84aff', 0, 0, .8, R() >= 1 ? glowB : undefined));
  if (R() >= 2) { ring(gd, .2, .008, '#ffb060', 0, 0, 0, 0, glowB); motes(g, 9, .16, .3, 1.5, '#c84aff'); }
};

// ======================================================================================== TWO-HANDED AXES
// Minotaur's Tithe (20): a heavy double labrys from Knossos with bull's horns at its head
S.minotaur_tithe = (g) => {
  haft(g, -.2, 1.24, .036, '#6e4a2c'); grip(g, -.2, .2, .04, '#3a2618', '#24170f', 3);
  const z = 1.06, lab = [[.04, z - .08], [.2, z - .2], [.32, z - .26], [.36, z], [.32, z + .26], [.2, z + .2], [.04, z + .08]];
  blade(g, lab, '#d8a850', '#a87a3a', { inset: .024 }); blade(g, mirrorX(lab), '#d8a850', '#a87a3a', { inset: .024 });
  for (const s of [-1, 1]) chain(g, [[0, 0, 1.24], [s * .06, 0, 1.3], [s * .14, 0, 1.32], [s * .18, 0, 1.4]], .028, .01, '#e6dfcc', 5); // bull horns
  px(band(g, .05, z, .1, '#8a5a24'), 'band');
  if (R() >= 1) for (const s of [-1, 1]) noOL(box(g, .14, .05, .02, '#a82a24', s * .2, 0, z));
  if (R() >= 2) motes(g, 7, .35, z - .2, z + .2, '#ffe490');
};
// Wrath of the Deep (95): a great shell blade, coral reefs along the haft
S.wrath_deep = (g) => {
  haft(g, -.2, 1.26, .034, '#1d4a6e'); grip(g, -.2, .2, .04, '#1a3a4a', '#0e2030', 3);
  for (const z of [.4, .7, .95]) { chain(g, [[.03, 0, z], [.1, 0, z + .06], [.12, 0, z + .14]], .016, .006, '#ff8a6a', 4); chain(g, [[-.03, 0, z + .05], [-.08, 0, z + .1]], .012, .005, '#ff8a6a', 3); }
  const z = 1.08; const sh = []; for (let i = 0; i <= 10; i++) { const a = -PI * .45 + i / 10 * PI * .9; sh.push([.04 + Math.cos(a) * .36, z + Math.sin(a) * .3]); } sh.push([.04, z]);
  px(flat(g, sh, .04, '#ffc0a8'), 'shell'); for (let i = 0; i < 6; i++) { const q = pivot(g, .04, 0, z); q.rotation.y = -(-PI * .4 + i * PI * .16) + HP; noOL(box(q, .012, .05, .3, '#ff8a6a', 0, 0, .17)); }
  px(cone(g, .03, .16, '#7ad8f0', -.08, 0, z, 5), 'shell').rotation.z = HP;
  if (R() >= 1) gem(g, .06, .03, z, .02, '#8fffe0', '#1d4a6e');
  if (R() >= 2) motes(g, 8, .35, z - .25, z + .25, '#8fffe0');
};
// Bane of Talos (155): a giant bronze axe veined with liquid fire (the bronze giant's ichor)
S.bane_talos = (g) => {
  haft(g, -.2, 1.26, .038, '#8a5a24'); grip(g, -.2, .2, .042, '#3a2618', '#24170f', 3);
  for (let i = 0; i < 4; i++) px(band(g, .045, .3 + i * .22, .03, '#f4cc7c'), 'band');
  const z = 1.04, hd = [[.04, z - .14], [.26, z - .3], [.44, z - .2], [.46, z + .14], [.3, z + .3], [.04, z + .14]];
  blade(g, hd, '#f4cc7c', '#c08436', { t: .05, inset: .026 });
  crack(g, [[.06, .035, z], [.18, .035, z - .08], [.28, .035, z + .02], [.4, .035, z - .06]], '#ff7a1a'); crack(g, [[.18, .035, z - .08], [.22, .035, z - .2]], '#ff7a1a');
  px(box(g, .14, .12, .3, '#a87a3a', -.04, 0, z), 'band');
  if (R() >= 1) crack(g, [[.28, .035, z + .02], [.34, .035, z + .16]], '#ffb040');
  if (R() >= 2) motes(g, 8, .4, z - .25, z + .25, '#ffb040');
};
// Kronos' Harvest (270): a sickle-axe of time itself, sand running through an hourglass in its heart
S.kronos_harvest = (g) => {
  haft(g, -.2, 1.3, .032, '#2a2838'); grip(g, -.2, .2, .038, '#3a3a50', '#14121c', 3);
  const z = 1.12; const sick = []; for (let i = 0; i <= 10; i++) { const a = -.3 + i / 10 * 2.2; sick.push([.05 + Math.sin(a) * .42, z - .1 + Math.cos(a) * .3 - .3]); } for (let i = 10; i >= 0; i--) { const a = -.3 + i / 10 * 2.2; sick.push([.05 + Math.sin(a) * .32, z - .1 + Math.cos(a) * .22 - .26]); }
  blade(g, sick, '#c8fff4', '#5a5a7a', { inset: .016 });
  const hg = pivot(g, 0, 0, z + .08); for (const s of [-1, 1]) px(cone(hg, .05, .08, '#e8e4c8', 0, 0, s * .04, 8), 'band').rotation.x = s > 0 ? HP : -HP; // the hourglass
  noOL(cone(hg, .03, .05, '#ffd27a', 0, 0, -.03, 8, glowB)).rotation.x = -HP;
  for (const s of [-1, 1]) px(box(hg, .012, .012, .18, '#8a7a5a', s * .055, 0, 0), 'band');
  if (R() >= 1) noOL(box(g, .008, .04, .3, '#7af0dc', .32, 0, z - .2, glowB)).rotation.y = .9;
  if (R() >= 2) motes(g, 9, .35, z - .3, z + .2, '#ffd27a');
};

// ======================================================================================== TWO-HANDED SPEARS
// Marathon Dory (35): a hoplite spear, a long leaf head and a bronze sauroter
S.marathon_dory = (g) => {
  haft(g, -.66, 1.5, .026, '#8f6a42');
  grip(g, -.1, .18, .031, '#3a2618', '#24170f', 2);
  px(rod(g, .03, .008, -.66, -.9, '#c08436', 6), 'band'); // the sauroter
  blade(g, sym([[.026, 1.5], [.06, 1.62], [.07, 1.78], [.04, 1.96], [0, 2.08]]), '#f4cc7c', '#c08436', { inset: .015 });
  px(band(g, .032, 1.48, .05, '#8a5a24'), 'band');
  if (R() >= 1) for (let i = 0; i < 3; i++) px(seg(g, [0, 0, 1.44], [(i - 1) * .03, -.03, 1.32], .01, .016, '#a82a24', 4), 'cloth');
  if (R() >= 2) noOL(box(g, .008, .04, .4, '#ffe490', 0, 0, 1.75, glowB));
};
// Hydra's Tongue (100): forked like a serpent's tongue, green venom dripping from both points
S.hydra_tongue = (g) => {
  haft(g, -.62, 1.46, .027, '#1d5a3c');
  for (let i = 0; i < 8; i++) px(band(g, .031, -.4 + i * .22, .02, i % 2 ? '#2f8a5e' : '#d8b04a'), 'band');
  grip(g, -.44, -.16, .032, '#1a4a32', '#0e2a1c', 2);
  for (const s of [-1, 1]) blade(g, [[s * .01, 1.46], [s * .07, 1.6], [s * .1, 1.84], [s * .07, 2.02], [s * .04, 1.86], [s * .02, 1.62]].map(([x, z]) => [x, z]), '#5ac88a', '#2f8a5e', { inset: .012 });
  for (const s of [-1, 1]) noOL(ball(g, .016, '#8dff5a', s * .07, 0, 1.98, 0, glowB)).scale.z = 1.8;
  const hd = px(ball(g, .05, '#2f8a5e', 0, 0, 1.44, 1), 'scale'); hd.scale.set(1.2, .8, 1.3);
  if (R() >= 1) for (const s of [-1, 1]) noOL(ball(g, .012, '#ffe14a', s * .035, .03, 1.48, 0, glowB));
  if (R() >= 2) motes(g, 7, .12, 1.5, 2.0, '#8dff5a');
};
// Starfall Lance (190): star-metal that fell at dawn, a living star at its point
S.starfall_lance = (g) => {
  haft(g, -.62, 1.5, .026, '#e0b040');
  for (let i = 0; i < 4; i++) { const q = pivot(g, 0, 0, -.2 + i * .45); for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + i; noOL(ball(q, .01, '#fff2a8', Math.cos(a) * .032, Math.sin(a) * .032, 0, 0, glowB)); } }
  grip(g, -.44, -.16, .031, '#7a4a1e', '#4a2a10', 2);
  blade(g, sym([[.03, 1.5], [.05, 1.7], [.03, 2.0], [0, 2.14]]), '#fff1c8', '#a8781e', { inset: .012 });
  const st = pivot(g, 0, 0, 1.62); for (let i = 0; i < 8; i++) { const q = pivot(st, 0, 0, 0); q.rotation.z = i / 8 * PI * 2; noOL(flat(q, [[-.012, 0], [0, i % 2 ? .07 : .12], [.012, 0]], .012, '#fff6c8', glowB)).rotation.x = -HP; } // a star at the root of the head
  glowBall(st, .03, '#ffffff', 0, 0, 0);
  if (R() >= 1) glowBall(g, .022, '#fff2a8', 0, 0, 2.14);
  if (R() >= 2) motes(g, 9, .16, 1.5, 2.2, '#ffb22e');
};
// The Final Verdict (280): a spear whose head is a pair of open scales, weighing every heart
S.final_verdict = (g) => {
  haft(g, -.64, 1.52, .028, '#1e1a20');
  for (let i = 0; i < 3; i++) px(band(g, .034, -.3 + i * .5, .03, '#b01a2a'), 'band');
  grip(g, -.44, -.16, .033, '#5a0a14', '#140e10', 2);
  blade(g, sym([[.03, 1.52], [.05, 1.8], [.03, 2.06], [0, 2.18]]), '#4a424c', '#1e1a20', { inset: .012 });
  px(box(g, .5, .03, .03, '#4a424c', 0, 0, 1.62), 'band'); // the beam
  for (const s of [-1, 1]) { seg(g, [s * .24, 0, 1.62], [s * .24, 0, 1.5], .004, .004, '#ff4a5a', 3); const pn = px(tcyl(g, .07, .04, .025, '#b01a2a', s * .24, 0, 1.48, 10), 'band'); pn.rotation.x = HP; }
  if (R() >= 1) gem(g, 0, .03, 1.62, .022, '#ff4a5a', '#4a424c');
  if (R() >= 2) { noOL(box(g, .008, .04, .5, '#ff4a5a', 0, 0, 1.9, glowB)); motes(g, 7, .2, 1.45, 2.1, '#ff4a5a'); }
};

// ======================================================================================== DUAL SWORDS (pairs: a right and a left blade)
// Sisters of the Strait (40): two short sailors' blades, waved like the strait between Scylla and Charybdis
S.sisters_strait = pair((g, s) => {
  grip(g, -.1, .12, .027, '#1d5a7a', '#0e3040', 3);
  px(ball(g, .034, '#7ad8f0', 0, 0, -.12, 1), 'band');
  const gd = pivot(g, 0, 0, .14); for (const k of [-1, 1]) chain(gd, [[0, 0, 0], [k * .06, 0, .02], [k * .09, 0, -.02]], .016, .008, '#2f7fae', 4);
  const w = []; for (let i = 0; i <= 8; i++) w.push([.035 + Math.sin(i * 1.4) * .012, .15 + i * .075]); w.push([0, .15 + .7]);
  blade(g, sym(w), '#c8faff', '#2f7fae', { inset: .012 });
  if (R() >= 1) gem(g, 0, .025, .14, .014, s > 0 ? '#ff8a6a' : '#8fffe0', '#2f7fae');
  if (R() >= 2) motes(g, 5, .06, .3, .8, '#8fffe0');
});
// Castor and Pollux (115): twins, one blade of silver (the mortal) and one of gold (the immortal)
S.castor_pollux = pair((g, s) => {
  const M1 = s > 0 ? '#cfd6e0' : '#e8b840', M2 = s > 0 ? '#8a94a8' : '#a8781e', C = s > 0 ? '#2a3a6a' : '#7a1a14';
  grip(g, -.1, .12, .027, C, '#140e0a', 3);
  const st = pivot(g, 0, 0, -.13); for (let i = 0; i < 6; i++) { const q = pivot(st, 0, 0, 0); q.rotation.z = i / 6 * PI * 2; noOL(flat(q, [[-.01, 0], [0, .045], [.01, 0]], .012, M1)).rotation.x = -HP; } // a Dioscuri star pommel
  px(box(g, .18, .04, .04, M2, 0, 0, .14), 'band');
  blade(g, sym([[.038, .16], [.042, .55], [.03, .72], [0, .82]]), M1, M2, { fuller: [M2, .2, .6, .012] });
  if (R() >= 1) glowBall(st, .016, s > 0 ? '#d8ecff' : '#fff1b0', 0, 0, 0);
  if (R() >= 2) noOL(box(g, .008, .04, .5, s > 0 ? '#d8ecff' : '#fff1b0', 0, 0, .45, glowB));
});
// Whispers of Hypnos (205): blades of mist and poppies
S.whispers_hypnos = pair((g, s) => {
  grip(g, -.1, .12, .026, '#3a3a50', '#14121c', 3);
  flower(g, 0, 0, -.12, .05, 5, '#c8203a', '#e04a5a', '#1a0a10');
  flower(g, 0, 0, .14, .07, 6, '#c8203a', '#e04a5a', '#1a0a10');
  blade(g, [[.03, .16], [.05, .4], [.035, .66], [0, .8], [-.03, .62], [-.04, .36], [-.03, .16]], '#c8fff4', '#5a5a7a', { t: .022, inset: .012, edgeEm: '#1a2a2a' });
  for (let i = 0; i < 3; i++) noOL(ball(g, .03, '#9fffe8', (i % 2 ? .05 : -.05), 0, .3 + i * .18, 0, { basic: true, opacity: .35 }));
  if (R() >= 1) noOL(box(g, .006, .03, .5, '#9fffe8', 0, 0, .45, glowB));
  if (R() >= 2) motes(g, 6, .07, .2, .8, '#9fffe8');
});
// Shears of Atropos (285): the two halves of the shears that cut the thread of life
S.shears_atropos = pair((g, s) => {
  const lp = ring(g, .06, .016, '#4a424c', 0, 0, -.05, 0); lp.scale.set(1, 1.3, 1); px(lp, 'band'); // the finger-loop of a shear's half
  grip(g, -.0, .12, .026, '#1e1a20', '#0e0c10', 2);
  noOL(cyl0(g, .03, .05, '#b01a2a', 0, 0, .14, 'y'));
  blade(g, [[.0, .14], [.07, .2], [.06, .5], [.02, .84], [-.01, .2]], '#e8e4ec', '#4a424c', { inset: .012 }); // one straight edge, one swelling back
  for (let i = 0; i < 4; i++) noOL(ball(g, .006, '#ff4a5a', .02 + i * .006, .016, .3 + i * .12, 0, glowB)); // the thread
  if (R() >= 1) gem(g, 0, .025, .14, .014, '#ff4a5a', null);
  if (R() >= 2) { noOL(box(g, .006, .036, .6, '#ff4a5a', .035, 0, .5, glowB)); motes(g, 6, .08, .2, .85, '#ff4a5a'); }
});

// ======================================================================================== DUAL AXES
// Thracian Cleavers (50): forged iron and fur straps
S.thracian_cleavers = pair((g, s) => {
  haft(g, -.12, .6, .026, '#4a3020'); grip(g, -.12, .08, .03, '#3a2618', '#1e140e', 2);
  for (let i = 0; i < 3; i++) px(cone(g, .018, .05, '#e8dcc0', 0, (i - 1) * .03, .1, 4), 'fur').rotation.x = PI;
  const z = .5; blade(g, [[.03, z - .12], [.22, z - .1], [.24, z + .04], [.16, z + .1], [.03, z + .06]], '#aab3c0', '#4a4852', { inset: .018 }); // a square cleaver bit
  px(box(g, .06, .07, .18, '#2e2c34', 0, 0, z - .02), 'band');
  if (R() >= 1) noOL(box(g, .14, .012, .012, '#a8201c', .13, .03, z - .02));
  if (R() >= 2) motes(g, 5, .18, z - .1, z + .1, '#ff6a4a');
});
// Maenad's Frenzy (125): ivy and vine, Dionysus' revel
S.maenad_frenzy = pair((g, s) => {
  haft(g, -.12, .62, .026, '#6e4a2c'); grip(g, -.12, .08, .03, '#4a2a3a', '#2a141e', 2);
  for (let i = 0; i < 6; i++) { const a = i * 1.1, z = .0 + i * .09; seg(g, [Math.cos(a) * .03, Math.sin(a) * .03, z], [Math.cos(a + 1.1) * .03, Math.sin(a + 1.1) * .03, z + .09], .006, .006, '#3a7a3a', 3); px(petalLeaf(g, Math.cos(a) * .04, z + .04, a, '#4a9a4a', .7), 'plate'); }
  const z = .52; blade(g, [[.03, z - .08], [.18, z - .16], [.26, z - .04], [.2, z + .1], [.03, z + .06]], '#d8c8e8', '#8a5a8a', { inset: .016 });
  for (const [x, zz] of [[-.05, z + .02], [-.07, z - .04], [-.04, z - .08]]) noOL(ball(g, .022, '#6a2a7a', x, 0, zz, 0)); // grapes
  if (R() >= 1) flower(g, .12, .03, z, .04, 5, '#e8b8ff', '#ffffff', '#ffe14a', true);
  if (R() >= 2) motes(g, 6, .2, z - .1, z + .1, '#e8b8ff');
});
// Ares' Twin Ruin (215): Phobos and Deimos, Fear and Terror, two red axes
S.ares_ruin = pair((g, s) => {
  haft(g, -.12, .64, .028, '#2a1a14'); grip(g, -.12, .08, .032, '#5a0a14', '#2a0a0a', 2);
  const z = .52; blade(g, [[.035, z - .1], [.2, z - .24], [.3, z - .12], [.28, z + .1], [.18, z + .2], [.035, z + .08]], '#e04a3a', '#7a1414', { t: .036, inset: .02 });
  px(cone(g, .03, .14, '#2a1a14', -.06, 0, z, 4), 'band').rotation.z = HP;
  const fc = pivot(g, .13, .03, z); noOL(ball(fc, .04, '#2a1a14', 0, 0, 0, 1)).scale.y = .5; for (const k of [-1, 1]) noOL(box(fc, .02, .01, .008, s > 0 ? '#ffb040' : '#ff3a1e', k * .015, .02, .01, glowB)); // Fear's face, Terror's face
  if (R() >= 1) crack(g, [[.06, .03, z], [.16, .03, z - .1], [.24, .03, z - .04]], '#ff6a1a');
  if (R() >= 2) motes(g, 6, .22, z - .15, z + .15, '#ff6a1a');
});
// Typhon's Maw (290): two bits like the jaws of the father of monsters, abyssal fire in the throat
S.typhon_maw = pair((g, s) => {
  haft(g, -.12, .66, .028, '#1e0c28'); grip(g, -.12, .08, .032, '#2a0a3a', '#0e0414', 2);
  const z = .52; plate(g, [[.035, z - .14], [.2, z - .2], [.32, z - .1], [.3, z + .12], [.16, z + .2], [.035, z + .12]], .04, '#3a1a4a', '#7a4a9a', .016);
  for (let i = 0; i < 6; i++) { const a = -.8 + i * .32; px(cone(g, .016, .07, '#e8dcc0', .2 + Math.cos(a) * .1, 0, z + Math.sin(a) * .14, 4), 'bone').rotation.z = -HP - a * .2; } // the jaw's teeth
  noOL(ball(g, .045, '#ff6a1a', .12, .02, z, 0, R() >= 1 ? glowB : undefined)).scale.set(1, .4, 1.5); // the fire in the throat
  if (R() >= 2) motes(g, 7, .22, z - .15, z + .2, '#c84aff');
});

// ======================================================================================== HELMETS
// Boar-Tusk Cap (6): a leather cap sewn with rows of wild boar tusks, Homer's heroes' helm
S.boar_cap = { helmet(h) {
  helmShell(h, '#5a3a22', PI * .55, 1.06);
  brim(h, .285, '#3a2416', .268, 1.06, .04);
  [[16, .05], [14, .12], [10, .185]].forEach(([n, hh], row) => {
    const rr = Math.sqrt(.262 * .262 - hh * hh) + .012, lean = Math.asin(hh / .262);
    for (let i = 0; i < n; i++) { const a = (i + row * .5) / n * PI * 2; const tk = px(box(h, .072, .036, .022, i % 2 ? '#e6dfcc' : '#d2c8ae', Math.sin(a) * rr, .27 + hh * 1.02, -.02 + Math.cos(a) * rr * 1.06), 'bone'); tk.rotation.order = 'YXZ'; tk.rotation.set(-lean, a, (row % 2 ? 1 : -1) * .45); }
  });
  for (const sx of [-1, 1]) px(box(h, .04, .15, .13, '#5a3a22', sx * .215, .17, .03), 'leather').rotation.y = sx * .3;
  px(ball(h, .036, '#e6dfcc', 0, .6, -.02, 0), 'bone');
  if (R() >= 1) gem(h, 0, .3, .27, .018, '#ffe490', '#c08436');
  if (R() >= 2) glowBall(h, .02, '#ffe490', 0, .64, -.02);
} };
// Crest of the Myrmidons (55): a solid bronze helm, a tall black horsehair crest, Achilles' men
S.myrmidon_crest = { helmet(h) {
  helmShell(h, '#a87a3a', PI * .6, 1.08);
  brim(h, .27, '#d8a850');
  cheekGuards(h, '#8a5a24');
  px(box(h, .036, .13, .03, '#8a5a24', 0, .2, .262), 'helm');
  const ng = px(box(h, .36, .18, .05, '#8a5a24', 0, .14, -.22), 'helm'); ng.rotation.x = .25;
  for (const sx of [-1, 1]) { const a = pivot(h, sx * .1, .44, .2); a.rotation.z = sx * .4; px(box(a, .14, .04, .02, '#d8a850'), 'band'); } // ant-like brow ridges (the Myrmidons, the ant-men)
  px(box(h, .06, .12, .3, '#2a1e18', 0, .54, -.06), 'leather');
  const pl = pivot(h, 0, .6, -.06); pl.rotation.set(0, 0, HP); plate(pl, [[0, .22], [.14, .26], [.28, .14], [.32, -.06], [.26, -.3], [.12, -.48], [-.02, -.52], [0, -.2]], .06, '#1a1418', '#3a2e34', .02); px(pl, 'plume');
  if (R() >= 1) for (const sx of [-1, 1]) gem(h, sx * .2, .3, .14, .016, '#a82a24', '#d8a850');
  if (R() >= 2) noOL(box(h, .3, .012, .012, '#ffe490', 0, .29, .27, glowB));
} };
// Visage of Hyperion (145): a golden mask of the Titan of light, rays streaming from it like the sun
S.visage_hyperion = { helmet(h) {
  helmShell(h, '#e8b840', PI * .5, 1.06);
  const mk = px(ball(h, .2, '#ffe490', 0, .22, .1, 1), 'helm'); mk.scale.set(1.15, 1.2, .7); // the mask
  for (const sx of [-1, 1]) noOL(box(h, .07, .016, .02, '#3a2400', sx * .07, .25, .245));
  noOL(box(h, .05, .012, .02, '#a8781e', 0, .15, .245));
  const cr = pivot(h, 0, .26, .05);
  for (let i = 0; i < 15; i++) { const a = -PI * .45 + i / 14 * PI * .9 + PI * .5, q = pivot(cr, 0, 0, 0); q.rotation.z = a - HP; const L = i % 2 ? .18 : .3; noOL(flat(q, [[-.02, .22], [0, .22 + L], [.02, .22]], .018, i % 2 ? '#fff4b0' : '#f0c040', { emissive: '#4a2a00' })).rotation.x = -HP; }
  if (R() >= 1) for (const sx of [-1, 1]) glowBall(h, .016, '#fff6c8', sx * .07, .25, .25);
  if (R() >= 2) motes(cr, 9, .45, -.05, .05, '#fff2a8');
} };
// Crown of the Erinyes (225): a black crown of bat wings and living snakes
S.crown_erinyes = { helmet(h) {
  helmShell(h, '#1e1a20', PI * .5, 1.06);
  const cr = ring(h, .26, .03, '#3a2e3e', 0, .33, -.02); cr.scale.y = 1.06;
  for (let i = 0; i < 7; i++) { const a = (i - 3) * .45; px(cone(h, .026, .12 + (i % 2) * .06, '#2a2430', Math.sin(a) * .26, .42, Math.cos(a) * .27 - .02, 4), 'helm'); }
  for (const sx of [-1, 1]) { const w = pivot(h, sx * .24, .4, -.06); w.rotation.set(0, sx * .5, -sx * .6); plate(w, [[0, 0], [sx * .16, .1], [sx * .3, .06], [sx * .24, -.02], [sx * .28, -.12], [sx * .16, -.06], [sx * .08, -.12]].map(([x, y]) => [x, y]), .014, '#2a1c2c', '#120e14', .01).rotation.x = -HP; } // bat wings
  for (let i = 0; i < 6; i++) { const a = PI * .6 + i / 5 * PI * .8, x = Math.sin(a) * .24, z = Math.cos(a) * .25; chain(h, [[x, .3, z], [x * 1.3, .22, z * 1.2], [x * 1.25, .12, z * 1.35]], .018, .009, '#3a6a3a', 4); noOL(ball(h, .02, '#3a6a3a', x * 1.25, .1, z * 1.38, 0)); } // living snakes for hair
  if (R() >= 1) gem(h, 0, .34, .27, .022, '#b01a2a', '#3a2e3e');
  if (R() >= 2) for (const sx of [-1, 1]) noOL(box(h, .07, .014, .016, '#ff4a5a', sx * .07, .22, .27, glowB));
} };

// ======================================================================================== BODY ARMOUR
// Linothorax of the Ford (12): glued linen layers, bronze scales at the waist
S.ford_linothorax = { body(t, b) {
  const L = '#e8dcc0', LD = '#cdbf9c';
  px(cuirass(t, L), 'linen');
  for (let row = 0; row < 3; row++) for (let i = 0; i < 14; i++) { const s = px(box(onCui(t, .24 - row * .045, (i + (row % 2) * .5) / 14 * PI * 2, .004), .05, .05, .012, (i + row) % 2 ? '#c08436' : '#d8a050', 0, 0, 0, nS), 'scale'); s.rotation.z = PI / 4; } // bronze scales round the waist
  cuiBand(t, .45, .02, LD); cuiBand(t, .3, .015, '#2f7f9a');
  belt(t, LD); epomides(t, L, '#2f7f9a');
  for (const sx of [-1, 1]) px(ball(t, .024, '#2f7f9a', sx * .13, .55, front(.55, .012), 0, nS), 'band');
  pteruges(t, 12, L, LD, '#2f7f9a');
  if (R() >= 1) { const e = onCui(t, .42, 0, .02); for (let i = 0; i < 8; i++) noOL(box(e, .01, .05, .006, '#2f7f9a', 0, 0, 0)).rotation.z = i / 8 * PI; }
  if (R() >= 2) cuiBand(t, .3, .008, '#8fffe0');
} };
// Scales of Ladon (80): the Hesperides' dragon's scales, green and gold
S.scales_ladon = { body(t, b) {
  cuirass(t, '#1d5a3c');
  for (let row = 0; row < 8; row++) for (let i = 0; i < 12; i++) { const q = onCui(t, .56 - row * .055, (i + (row % 2) * .5) / 12 * PI * 2, .004); const s = flat(q, [[-.04, .01], [-.035, -.03], [0, -.05], [.035, -.03], [.04, .01]], .016, (i + row) % 4 ? '#2f8a5e' : '#e8b840'); s.rotation.x = -HP; px(s, 'scale'); }
  for (let i = 0; i < 4; i++) px(cone(onCui(t, .5 - i * .1, PI, .01), .03, .08, '#e8b840', 0, 0, .02, 4), 'scale').rotation.x = HP + .5; // a dorsal ridge
  cuiBand(t, .145, .036, '#e8b840'); belt(t, '#1d5a3c');
  shoulders(b, (pv, sx) => { px(cap(pv, .12, PI * .5, '#2f8a5e', 0, 0), 'scale'); for (let i = 0; i < 3; i++) px(cone(pv, .02, .08, '#e8b840', sx * .02, .1, (i - 1) * .05, 4), 'scale').rotation.z = -sx * .4; });
  const ap = pivot(t, .14, .12, .2); noOL(ball(ap, .035, '#ffc83a', 0, 0, 0, 1, { emissive: '#4a3000' })); // a golden apple at the hip
  pteruges(t, 12, '#2f8a5e', '#1d5a3c', '#e8b840', { h: .3 });
  if (R() >= 1) gem(onCui(t, .44, 0, .03), 0, 0, 0, .022, '#ffc83a', '#e8b840');
  if (R() >= 2) glowBall(ap, .02, '#fff1b0', 0, .02, .03);
} };
// Mantle of Nyx (170): armour of night, tiny stars shining in its folds
S.mantle_nyx = { body(t, b) {
  cuirass(t, '#141830');
  cuiBand(t, .148, .03, '#2a2e5a'); cuiBand(t, .585, .024, '#cfd6e0');
  for (let i = 0; i < 22; i++) { const a = i * 2.39996, y = .18 + (i * .618 % 1) * .38; noOL(ball(onCui(t, y, a, .006), i % 4 ? .008 : .014, '#f4f8ff', 0, 0, 0, 0, glowB)); }
  const cp = pivot(t, 0, .6, -.19); cp.rotation.x = .14; cp.userData.flap = { a: PI, len: .9, tilt: .14, hw: .25, sgn: 1 };
  px(box(cp, .5, .9, .03, '#1a1e3a', 0, -.45, -.01), 'cloth'); for (let i = 0; i < 10; i++) noOL(ball(cp, .01, '#f4f8ff', ((i * .37) % 1 - .5) * .44, -.1 - (i * .618 % 1) * .7, -.03, 0, glowB)); // a cloak of night
  const mn = pivot(t, 0, .58, .14); for (let i = 0; i < 8; i++) { const a = i / 8 * PI; noOL(box(mn, .03, .012, .012, '#cfd6e0', Math.cos(a) * .1, -Math.sin(a) * .04, 0)); } // a crescent clasp
  belt(t, '#2a2e5a');
  shoulders(b, (pv) => { px(cap(pv, .12, PI * .5, '#1a1e3a', 0, 0), 'cloth'); px(tcyl(pv, .118, .124, .02, '#cfd6e0', 0, -.03, 0, 10), 'band'); });
  pteruges(t, 12, '#141830', '#2a2e5a', '#cfd6e0', { h: .38 });
  if (R() >= 1) ring(onCui(t, .42, 0, .03), .05, .006, '#9ab8e8', 0, 0, 0, 0, glowB);
  if (R() >= 2) motes(pivot(t, 0, .4, 0), 8, .32, -.15, .2, '#f4f8ff');
} };
// Atlas' Burden (240): heavy stone armour, the sphere of the heavens carved on the back
S.atlas_burden = { body(t, b) {
  const c = cuirass(t, '#6e6a62'); c.scale.x = 1.06; px(c, 'stone');
  for (let i = 0; i < 4; i++) cuiBand(t, .2 + i * .12, .03, '#4e4a44');
  const sp = pivot(t, 0, .44, -.24); const gl = px(ball(sp, .17, '#5a6a8a', 0, 0, -.06, 2), 'stone'); gl.scale.z = .55; // the sphere of the heavens on her back
  for (const r of [0, .6, -.6]) { const m = ring(sp, .17, .008, '#e8b840', 0, 0, -.06, HP + r); m.scale.z = .6; }
  ring(sp, .17, .01, '#e8b840', 0, 0, -.06, 0);
  shoulders(b, (pv) => { px(box(pv, .22, .1, .24, '#6e6a62', 0, .02, 0), 'stone'); px(box(pv, .18, .06, .2, '#8a867c', 0, .09, 0), 'stone'); });
  belt(t, '#4e4a44');
  pteruges(t, 8, '#6e6a62', '#4e4a44', '#e8b840', { h: .3, w: .15 });
  if (R() >= 1) for (let i = 0; i < 6; i++) noOL(ball(sp, .01, '#fff1b0', Math.cos(i) * .12, Math.sin(i * 1.7) * .12, .04, 0, glowB));
  if (R() >= 2) ring(sp, .22, .008, '#fff1b0', 0, 0, -.06, .3, glowB);
} };

// ======================================================================================== BOOTS
S.goatherd_sandals = { boots(t, b) { // leather sandals laced to the knee
  bootPair(b, (k, sx) => {
    px(box(k, .158, .03, .27, '#5a3a20', 0, -.392, .045), 'leather');
    for (const z of [-.04, .06, .14]) px(box(k, .162, .03, .022, '#8a5a34', 0, -.36, z, nS), 'leather');
    for (let i = 0; i < 6; i++) { const y = -.3 + i * .05; for (const s of [-1, 1]) noOL(box(k, .07, .01, .01, '#8a5a34', 0, y, shinR(y) + .004)).rotation.z = s * .6; }
    px(tcyl(k, .1, .096, .03, '#8a5a34', 0, -.02, 0, 8), 'leather');
    if (R() >= 1) px(cone(k, .02, .05, '#e8dcc0', sx * .09, -.03, 0, 4), 'fur').rotation.z = -sx * HP;
    if (R() >= 2) glowBall(k, .012, '#ffe490', sx * .09, -.05, .04);
  });
} };
S.courier_greaves = { boots(t, b) { // light bronze greaves of the king's runners, a small wing chased on each
  bootPair(b, (k, sx) => {
    bootFoot(k, '#8a5a34', '#4a3020');
    const g = px(tcyl(k, .096, .086, .26, '#d8a050', 0, -.15, .01, 9), 'greave'); g.scale.z = 1.06;
    shinBand(k, -.02, .02, '#f4cc7c');
    const w = pivot(k, 0, -.14, shinR(-.14) + .015); for (let i = 0; i < 3; i++) { const q = pivot(w, sx * .01, 0, 0); q.rotation.z = sx * (.8 + i * .35); noOL(flat(q, featherPts(.025, .07 - i * .012), .006, '#f4cc7c')).rotation.x = -HP; }
    if (R() >= 1) gem(k, 0, -.03, .1, .012, '#2f7f9a', null);
    if (R() >= 2) noOL(box(k, .01, .2, .01, '#ffe490', 0, -.16, .1, glowB));
  });
} };
S.strides_atalanta = { boots(t, b) { // white deerskin and little golden apples
  bootPair(b, (k, sx) => {
    bootFoot(k, '#f0e8dc', '#c8b8a0');
    px(shin(k, '#f0e8dc'), 'leather');
    for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * PI * 2; px(cone(k, .02, .05, '#ffffff', Math.sin(a) * .1, -.07, Math.cos(a) * .1, 4), 'fur').rotation.x = PI; }
    px(tcyl(k, .108, .1, .06, '#ffffff', 0, -.03, 0, 9), 'fur');
    for (const [y, a] of [[-.12, 1.2], [-.2, -1.0], [-.26, 2.4]]) noOL(ball(k, .02, '#ffc83a', Math.sin(a * sx) * .095, y, Math.cos(a) * .095, 0, { emissive: '#4a3000' }));
    for (const y of [-.16, -.24]) shinBand(k, y, .012, '#c8a060');
    if (R() >= 1) for (const s of [-1, 1]) px(cone(k, .012, .07, '#c8b8a0', s * .04, .02, -.06, 4), 'bone').rotation.x = -.4; // little antler tines at the heel
    if (R() >= 2) glowBall(k, .016, '#fff1b0', sx * .095, -.12, .03);
  });
} };
S.soulguide_treads = { boots(t, b) { // sandals of shadow, ghostly wings at the heel
  bootPair(b, (k, sx) => {
    bootFoot(k, '#2a2838', '#14121c');
    px(tcyl(k, .09, .084, .2, '#3a3a50', 0, -.2, 0, 8), 'cloth');
    for (let i = 0; i < 3; i++) shinBand(k, -.1 - i * .07, .012, '#7af0dc');
    const w = pivot(k, sx * .07, -.3, -.08); w.rotation.y = sx * (HP + .5); for (let i = 0; i < 3; i++) { const q = pivot(w, 0, 0, 0); q.rotation.x = -.3 - i * .35; const q2 = pivot(q, 0, 0, 0); q2.rotation.z = HP; noOL(flat(q2, featherPts(.05, .16 - i * .03), .008, '#9fffe8', { basic: true, opacity: .7 })); }
    if (R() >= 1) noOL(ball(k, .02, '#7af0dc', 0, -.38, .2, 0, glowB));
    if (R() >= 2) noOL(ball(k, .05, '#9fffe8', 0, -.42, .05, 0, { basic: true, opacity: .35 }));
  });
} };

// ======================================================================================== WINGS (standalone)
S.stymphalian_pinions = { wings(t) { // sharp bronze feathers of the lake birds: straight, blade-like, riveted to a dark frame
  wingRig(t, (f) => {
    const J = [[0, 0, 0], [.28, 0, .24], [.54, 0, .42]]; chain(f, J, .03, .022, '#3a2618', 5);
    for (let i = 0; i < 10; i++) { const u = i / 9, q = pivot(f, .05 + u * .5, -.003 * (i % 2), .05 + u * .38); q.rotation.y = .45 - u * .9; plate(q, [[-.03, 0], [.03, 0], [.025, -.3 - .2 * u], [0, -.38 - .22 * u]], .014, i % 2 ? '#c08436' : '#d8a050', '#8a5a24', .006); }
    if (R() >= 1) for (let i = 0; i < 4; i++) noOL(ball(f, .012, '#f4cc7c', .1 + i * .13, .01, .1 + i * .1, 0));
    if (R() >= 2) motes(f, 6, .25, .0, .5, '#ffe490');
  }, { scale: .95, hc: '#3a2618' });
} };
S.icarus_folly = { wings(t) { // feathers and wax on a wooden frame, drips of wax at the edge
  wingRig(t, (f) => {
    const J = [[0, 0, 0], [.32, 0, .22], [.62, 0, .4]]; chain(f, J, .022, .018, '#8f6a42', 5);
    for (const [a, b2] of [[[.1, 0, .06], [.3, 0, -.3]], [[.3, 0, .2], [.5, 0, -.22]], [[.5, 0, .34], [.7, 0, -.08]]]) seg(f, a, b2, .012, .01, '#8f6a42', 4); // the struts
    featherWing(f, { n1: 7, n2: 6, rows: 1, len: .6, w: 1.0, c: { arm: '#8f6a42', a: '#f4f0e0', b: '#e8e2d0', edge: '#c8b890', cov: '#f2ece2' } });
    for (const [x, z] of [[.3, .12], [.5, .28], [.2, -.02]]) { noOL(ball(f, .025, '#f4d890', x, .015, z, 0)); noOL(cone(f, .012, .05, '#f4d890', x, .015, z - .04, 4)).rotation.x = -HP; } // wax
    if (R() >= 1) noOL(ball(f, .02, '#ffb040', .62, .02, .42, 0));
    if (R() >= 2) motes(f, 6, .25, .1, .6, '#ffd27a');
  }, { scale: 1.0, hc: '#8f6a42' });
} };
PXFAM.sa_icarus_folly = { 'plate#f4f0e0': 'feather', 'plate#e8e2d0': 'feather', 'plate#f2ece2': 'feather' };
S.harpy_mantle = { wings(t) { // ragged dark feathers, talons at the tips
  wingRig(t, (f) => {
    featherWing(f, { n1: 8, n2: 7, rows: 1, len: .66, w: 1.1, c: { arm: '#2a2024', a: '#4a3a3e', b: '#3a2e30', edge: '#1a1214', cov: '#5a4448' } });
    for (const [x, z] of [[.6, .5], [.52, -.2], [.66, .1]]) for (let k = 0; k < 3; k++) { const c = px(cone(f, .012, .07, '#e8dcc0', x + k * .03, 0, z + .3 - k * .02, 4), 'bone'); c.rotation.x = HP; c.rotation.z = .3; }
    for (let i = 0; i < 4; i++) noOL(box(f, .03, .02, .06, '#1a1214', .2 + i * .12, .01, -.15 - i * .05)).rotation.y = .5; // tears
    if (R() >= 1) noOL(ball(f, .016, '#ffe14a', .58, .02, .42, 0, glowB));
    if (R() >= 2) motes(f, 6, .25, .0, .6, '#ff6a6a');
  }, { scale: 1.05, hc: '#2a2024' });
} };
PXFAM.sa_harpy_mantle = { 'plate#4a3a3e': 'feather', 'plate#3a2e30': 'feather', 'plate#5a4448': 'feather' };
S.nike_triumph = { wings(t) { // Victory's wings: marble-white and gilded, spread and swept back like the statue on the prow
  wingRig(t, (f) => {
    featherWing(f, { n1: 10, n2: 9, rows: 2, len: .72, w: 1.1, c: { arm: '#d8d6cc', a: '#f4f2ea', b: '#ecebe4', edge: '#c8c4b4', cov: '#ffffff', tip: '#e8b840' } });
    for (let i = 0; i < 5; i++) noOL(box(f, .2, .012, .012, '#e8b840', .3, .02, .05 + i * .07)).rotation.y = -.6;
    if (R() >= 1) gem(f, .58, .02, .42, .02, '#ffe490', '#e8b840');
    if (R() >= 2) motes(f, 8, .3, .1, .9, '#fff1b0');
  }, { scale: 1, harness: (m) => { px(box(m, .17, .3, .05, '#e8b840', 0, -.02, 0), 'band'); flower(m, 0, .04, -.05, .05, 8, '#e8b840', '#ffe490', '#ffffff'); } });
} };
PXFAM.sa_nike_triumph = { 'plate#f4f2ea': 'feather', 'plate#ecebe4': 'feather', 'plate#ffffff': 'feather' };

// ---------------------------------------------------------------------------------------------------------- registration
const ACC = { grove_kopis: '#6a8a3a', last_argive: '#a82a24', moonlit_pursuer: '#9ab8e8', unwritten_edge: '#3a5a9a', woodsman_bite: '#8f6a42', bronze_revenant: '#7affd0', gorgon_kiss: '#3ac06a',
  heaven_sunderer: '#3a8aff', thessalian_longblade: '#5a606a', labour_heracles: '#ffc83a', pyre_patroclus: '#ff8a1a', eclipse_warden: '#c84aff', minotaur_tithe: '#a82a24', wrath_deep: '#ff8a6a',
  bane_talos: '#ff7a1a', kronos_harvest: '#ffd27a', marathon_dory: '#a82a24', hydra_tongue: '#8dff5a', starfall_lance: '#fff2a8', final_verdict: '#b01a2a', sisters_strait: '#2fb8d8',
  castor_pollux: '#e8b840', whispers_hypnos: '#c8203a', shears_atropos: '#ff4a5a', thracian_cleavers: '#a8201c', maenad_frenzy: '#6a2a7a', ares_ruin: '#ff3a1e', typhon_maw: '#c84aff',
  shepherd_bulwark: '#c08436', oath_exile: '#e8b840', ashen_sentinel: '#ff7a2a', unbroken_horizon: '#ffd27a', boar_cap: '#c08436', myrmidon_crest: '#a82a24', visage_hyperion: '#fff2a8',
  crown_erinyes: '#b01a2a', ford_linothorax: '#2f7f9a', scales_ladon: '#e8b840', mantle_nyx: '#9ab8e8', atlas_burden: '#e8b840', goatherd_sandals: '#8a5a34', courier_greaves: '#2f7f9a',
  strides_atalanta: '#ffc83a', soulguide_treads: '#7af0dc', stymphalian_pinions: '#f4cc7c', icarus_folly: '#f4d890', harpy_mantle: '#ffe14a', nike_triumph: '#e8b840' };
for (const [key, b] of Object.entries(S)) {
  const id = 'sa_' + key; PXACC[id] = ACC[key] || '#e8b840';
  if (typeof b === 'function' || b.right) BUILD[id] = b;
  else if (b.shield) SHIELD_BUILD[id] = b.shield;
  else GEAR_BUILD[id] = b.helmet ? (h) => b.helmet(h) : b.body ? (t, bb) => b.body(t, bb) : b.boots ? (t, bb) => b.boots(t, bb) : (t) => b.wings(t);
}
export const SOLO_IDS = Object.keys(S).map((k) => 'sa_' + k);
