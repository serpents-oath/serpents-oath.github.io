// WEAPONS 200, batch w4a (registry.js batches(): the warrior's shields, levels 10-120, the first 9 of 17). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"). Each item: its he / es name, its SPEC (plain data: the
// outline's parameters that silKey reads, the material, the accent; the package's look kept beside it) and its RECIPE, built in
// makeShield's F space (x up the arm, z across, +y out of the face) like every SHIELD_BUILD, from the shield kit below.
// The shield kit (SH) and the extra materials (MATX, palx) are this batch's own helpers; w4b imports them (the same kind),
// r1a / r2 import the materials. Low levels plain and worn; 70+ ornate; 160+ mythic; 240+ divine (glow only as the kit's
// glowBall / basic parts).
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { MAT, ACC, grade } from '../kit.js';

const { box, tcyl, ball, cone, pivot, M, flat, seg, chain, noOL, px, inset, torusGeo, crescentPts, glowPlate, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
const GLOW = { basic: true, noShadow: true };
// no emissive on any shield part (the kit's plate edge has one): every distinct emissive is a merge group, a draw, of its own in her
// rig (rigbatch.js tintSig); today's shields have none
const EM = undefined;
const octa = () => KIT.cached('octa', () => new KIT.THREE.OctahedronGeometry(1, 0)); // (the kit's crystal geometry, the same cached one)
const _u = new KIT.THREE.Vector3(0, 1, 0), _d = new KIT.THREE.Vector3();

export const BATCH = 'w4a';

// ------------------------------------------------------------------ the extra materials (the package's primary_material names that kit.js MAT
// has not got), in kit.js's palette form: { edge, core, fuller, guard, guardL, grip, wrap }
const m = (edge, core, fuller, guard, guardL, grip = '#3a2618', wrap = '#24170f') => ({ edge, core, fuller, guard, guardL, grip, wrap });
export const MATX = {
  sapphire: m('#cfe6ff', '#2a5ab8', '#163a80', '#8a9ab8', '#e6f0ff', '#1a2440', '#0e1628'),
  oliveBrass: m('#ffe9a8', '#8a6a3a', '#5a4422', '#c8a048', '#fff0b8', '#4a3420', '#2a1c10'),
  orchidCrystal: m('#e8c8ff', '#2a1638', '#140a1e', '#4a2a5a', '#c89aff', '#1a0e24', '#0c0612'),
  tidepearl: m('#fff8f4', '#f0dcd8', '#c8aab0', '#e8d4c8', '#ffffff', '#5a3a3a', '#3a2222'),
  starshard: m('#f4f0ff', '#5a5a7a', '#34344c', '#8a8aa8', '#e8e8ff', '#22223a', '#14142a'),
  underworldGlass: m('#9affd8', '#14201e', '#0a1412', '#c8a040', '#ffe490', '#141414', '#0a0a0a'),
  celestialDiamond: m('#ffffff', '#c8d4e6', '#8a96aa', '#1a1820', '#e8b840', '#141018', '#08060c'),
  voidAmber: m('#ffd08a', '#3a2214', '#1e120a', '#5a3a1e', '#ffc860', '#24140a', '#120a04'),
  chaosAdamas: m('#f0e8ff', '#3a3448', '#201c2a', '#5a5470', '#e0d8ff', '#1a1624', '#0c0a12'),
  aetherGlass: m('#fff6d8', '#e8c870', '#a88a3a', '#f4e0a0', '#ffffff', '#5a4422', '#3a2a14'),
  moonsteel: m('#d8dce8', '#5a5e6e', '#3a3e4a', '#3a3c48', '#b8c0d0', '#1e2028', '#121318'),
  stormNickel: m('#eaf2f4', '#8a9aa4', '#5a6a74', '#4a5a66', '#c8d8e0', '#24303a', '#141c22'),
  sunTitanium: m('#fff4c8', '#d8b860', '#a8842a', '#e8c050', '#fff0a0', '#5a3a14', '#3a240a'),
  nemesisCrystal: m('#ffc8c8', '#a01a2a', '#600a14', '#3a1418', '#ff6a6a', '#2a0a0e', '#140406'),
  paleGold: m('#fff8dc', '#e8d49a', '#b8a060', '#d8bc6a', '#fff4c0', '#4a3a20', '#2a2010'),
  phoenixBlue: m('#d8f4ff', '#2a7ad8', '#1a4a9a', '#ff8a3a', '#ffd08a', '#1a2a4a', '#0e1830'),
  graniteIron: m('#b8b4ac', '#5e5a54', '#3a3834', '#4a4844', '#8a8680', '#2a2420', '#181412'),
  dawnAdamant: m('#fff0f4', '#e8c8d8', '#b898ac', '#d8a8b8', '#fff4f8', '#4a2a3a', '#2a1822'),
};
export const palx = (base, over = {}) => ({ ...(MATX[base] || MAT[base] || MAT.steel), ...over });

// ------------------------------------------------------------------ the shield kit (F space: [x up, z across] outlines, +y out)
// symZ(half): a closed outline symmetric across z = 0 from its +z half, top (x max) to bottom
export const symZ = (half) => [...half, ...half.slice(1, -1).reverse().map(([x, z]) => [x, -z])];
const ring = (F, r, t, color, y = 0, opts, sx = 1, sz = 1) => { const o = M(F, torusGeo(r, t), color, 0, y, 0, opts); o.rotation.x = HP; o.scale.set(sx, sz, 1); return o; };
export const SH = {
  // the face: an outline plate (a rim colour round an inset face), its thickness t, lifted to y
  face(F, pts, C, t = .05, d = .03, y = 0, role = 'plate') { const e = px(flat(F, pts, t, C.guard, EM), 'rim'); e.position.y = y; e.castShadow = true; const f = px(noOL(flat(F, inset(pts, d), t + .012, C.core)), role); f.position.y = y; return f; },
  // a domed round face (the hoplon's bowl): r across, sy its depth, rz its other radius
  bowl(F, r, color, sy = .2, rz = r) { const d = px(ball(F, r, color, 0, 0, 0, 2), 'shieldface'); d.scale.set(1, sy, rz / r); return d; },
  ring,
  // KIT.plate without its edge's emissive: an edge-coloured outline round an inset plate
  plate(p, pts, t, color, edge, d = .014) { px(flat(p, pts, t, edge), 'pedge'); return px(noOL(flat(p, inset(pts, d), t + .012, color)), 'plate'); },
  boss(F, r, color, y = .03, sy = .55) { const b = noOL(ball(F, r, color, 0, y, 0, 1)); b.scale.set(1, sy, 1); b.userData.boss = true; return b; },
  // a stone set in the face (the gem of the kit, looking out of the face)
  stone(F, x, y, z, r, color) { const g = noOL(ball(F, r, color, x, y, z, 1, EM)); g.scale.set(1, .6, 1); g.userData.boss = true; return g; },
  studs(F, pts, r, color, y = .035) { for (const [x, z] of pts) noOL(ball(F, r, color, x, y, z, 0, { noShadow: true })); },
  // n points round an ellipse
  roundPts: (n, rx, rz = rx, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * PI * 2; return [cos(a) * rx, sin(a) * rz]; }),
  // a painted / raised strip from a to b ([x, z]), w wide, at y
  strip(F, a, b, w, color, y = .034, opts) { const dx = b[0] - a[0], dz = b[1] - a[1], s = noOL(box(F, Math.hypot(dx, dz), .012, w, color, (a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, opts || { noShadow: true })); s.rotation.y = -Math.atan2(dz, dx); return s; },
  // a flat ray (a triangle out from the centre), in the face's plane at angle a, from r0, L long, w wide at its foot
  ray(F, a, r0, L, w, color, y = 0, opts) { const r = flat(F, [[0, -w], [L, 0], [0, w]], .03, color, opts); r.position.set(cos(a) * r0, y, sin(a) * r0); r.rotation.y = -a; return r; },
  // a cone spike in the face's plane pointing out at angle a, from radius r0
  spike(F, a, r0, len, r, color, y = 0, opts) { const c = cone(F, r, len, color, cos(a) * (r0 + len / 2), y, sin(a) * (r0 + len / 2), 4, opts); c.rotation.order = 'YXZ'; c.rotation.y = -a + HP; c.rotation.x = HP; return c; },
  // a crack line of the accent (thin, glowing)
  crack(F, pts, color, y = .036) { for (let i = 0; i < pts.length - 1; i++) seg(F, [pts[i][0], y, pts[i][1]], [pts[i + 1][0], y, pts[i + 1][1]], .007, .006, color, 3, GLOW); },
  // a crystal from base along dir (as KIT.crystal, with the shields' one emissive instead of its own blue); glow: a bright core
  crystal(p, base, dir, len, r, color, glow) {
    _d.set(...dir).normalize(); const c = M(p, octa(), color, base[0] + _d.x * len / 2, base[1] + _d.y * len / 2, base[2] + _d.z * len / 2, EM);
    c.scale.set(r, len / 2, r); c.quaternion.setFromUnitVectors(_u, _d);
    if (glow) { const k = noOL(M(p, octa(), '#f0fbff', c.position.x, c.position.y, c.position.z, GLOW)); k.scale.set(r * .45, len * .42, r * .45); k.quaternion.copy(c.quaternion); }
    return c;
  },
  // the grade (as every kit builder): a stone at the boss (Epic), motes round the face (Legendary). top: the boss's height
  grade(F, acc, top = .1, R = .3) { const g = grade(); if (g >= 1) SH.stone(F, 0, top, 0, .026, acc); if (g >= 2) motes(F, 6, R, -.1, .1, acc); },
};

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0065': { he: 'אספיס הנמל', es: 'Hoplon del Puerto' },
  'WPN-0066': { he: 'מגן הים הבהיר', es: 'Égida del Mar Claro' },
  'WPN-0067': { he: 'חומת הגאות', es: 'Baluarte de la Marea' },
  'WPN-0068': { he: 'משמר השיש', es: 'Guardia de Mármol' },
  'WPN-0069': { he: 'קונכיית הארד', es: 'Concha de Bronce' },
  'WPN-0070': { he: 'מבצר האובסידיאן', es: 'Bastión de Obsidiana' },
  'WPN-0071': { he: 'נוצר הענבר', es: 'Custodio de Ámbar' },
  'WPN-0072': { he: 'סמל חומת הכפור', es: 'Blasón del Muro de Escarcha' },
  'WPN-0073': { he: 'פלנקס הדפנה', es: 'Falange del Laurel' },
};

// SPEC keys (a shield): blade the outline, edge its rim's outline, guard the boss, pommel what rises off the outline (a crest,
// spikes, a branch), L the height (m), w the half-width (m), gw the face's depth; pal (palx), acc the accent
export const SPECS = {
  // round hoplon; river-forged bronze; terraced hammer marks; violet: a plain bronze bowl, a broad flat rim, three hammered terraces, a violet painted band
  'WPN-0065': { kind: 'shield', blade: 'hoplon', edge: 'plain', guard: 'knob', pommel: 'none', L: .76, w: .38, gw: .2, pal: palx('bronze'), acc: ACC.violet },
  // kite shield; blackened wrought iron; scarred chipped crossguard; gold: a narrow iron kite, a bite out of its edge, a chipped cross-bar riveted over it, a gold stripe
  'WPN-0066': { kind: 'shield', blade: 'kite', edge: 'bite', guard: 'bar', pommel: 'none', L: 1.0, w: .27, gw: .05, pal: palx('wroughtIron'), acc: ACC.gold },
  // folded tower aegis; shell-laminated steel; scalloped reef-cut edges; black-gold: a tall folded tower, its long edges cut in scallops, laminated bands, a black-gold spine
  'WPN-0067': { kind: 'shield', blade: 'tower', edge: 'scallop', guard: 'spine', pommel: 'none', L: 1.1, w: .27, gw: .05, pal: palx('shellSteel'), acc: ACC['black-gold'] },
  // triple-rim circular buckler; obsidian-veined iron; jagged basalt fractures; teal: a small round of three stepped rims, two chunks broken out, teal cracks
  'WPN-0068': { kind: 'shield', blade: 'buckler3', edge: 'broken', guard: 'cone', pommel: 'none', L: .64, w: .32, gw: .05, pal: palx('obsidianIron'), acc: ACC.teal },
  // crescent cavalry shield; frost quartz alloy; forked crystalline teeth; prismatic: a pelta, horns up, forked quartz teeth along its bite
  'WPN-0069': { kind: 'shield', blade: 'crescent', edge: 'teeth', guard: 'crystal', pommel: 'horns', L: .8, w: .4, gw: .04, pal: palx('frostQuartz'), acc: ACC.prismatic },
  // beetle-shell dome; marble-inlaid silver; Olympian column flute accents; amber: a long silver beetle, its head plate on top, the wing-cases split at the foot, fluted
  'WPN-0070': { kind: 'shield', blade: 'beetle', edge: 'split', guard: 'seam', pommel: 'head', L: 1.04, w: .34, gw: .14, pal: palx('marbleSilver'), acc: ACC.amber },
  // spiked cyclopean slab; sapphire-fused alloy; floating triangular inset; blue: a squat slab of fitted blocks, iron spikes round it, a sapphire triangle standing off the face
  'WPN-0071': { kind: 'shield', blade: 'slab', edge: 'spikes', guard: 'triangle', pommel: 'spikes', L: .84, w: .36, gw: .09, pal: palx('sapphire'), acc: ACC.blue },
  // sail-shaped buckler; olivewood and celestial brass; an asymmetrical laurel thorn; cyan: an olivewood sail, brass-bound, a laurel branch along its belly ending in a thorn
  'WPN-0072': { kind: 'shield', blade: 'sail', edge: 'plain', guard: 'brass', pommel: 'laurel', L: .96, w: .3, gw: .05, pal: palx('oliveBrass'), acc: ACC.cyan },
  // round hoplon (the same words as WPN-0065) -> told apart: orchid-black crystal, three curved blade-shaped voids cut in from the rim (a triskelion), green-lit studs
  'WPN-0073': { kind: 'shield', blade: 'hoplonVoid', edge: 'voids', guard: 'crystal', pommel: 'studs', L: .86, w: .43, gw: .05, pal: palx('orchidCrystal'), acc: ACC.green },
};

const S = SPECS;
export const RECIPES = {
  'WPN-0065': (F) => { const C = S['WPN-0065'].pal, R = .38;
    SH.bowl(F, R, C.core, .2);
    ring(F, R, .04, C.guard);
    for (const [r, c] of [[.3, C.fuller], [.22, C.guard], [.14, C.fuller]]) ring(F, r, .012, c, .066 - r * .1, { noShadow: true }); // the hammered terraces
    ring(F, .345, .014, '#6a3a9a', .05, { noShadow: true }); // the violet band painted inside the rim
    for (let i = 0; i < 9; i++) { const a = i * 2.1 + .3, r = .08 + (i % 4) * .055; noOL(box(F, .03, .008, .02, C.fuller, cos(a) * r, .074 - r * .08, sin(a) * r, { noShadow: true })).rotation.y = a; } // hammer marks
    SH.boss(F, .055, C.guardL, .07); SH.grade(F, S['WPN-0065'].acc, .095, .32);
  },
  'WPN-0066': (F) => { const C = S['WPN-0066'].pal;
    const k = symZ([[.48, 0], [.45, .15], [.36, .25], [.18, .27], [-.1, .2], [-.34, .1], [-.52, 0]]);
    k.splice(3, 0, [.3, .2], [.25, .27]); // the bite out of the right shoulder (a scar of the wars)
    SH.face(F, k, C, .05, .028);
    const bar = [[.2, -.27], [.24, -.2], [.25, .05], [.23, .1], [.25, .16], [.21, .2], [.16, .16], [.15, -.22]]; // the chipped cross-bar, its arms uneven
    px(flat(F, bar, .03, C.fuller), 'plate').position.y = .036;
    SH.studs(F, [[.2, -.2], [.2, -.08], [.2, .04], [.2, .14]], .014, C.guardL, .05);
    SH.strip(F, [.12, 0], [-.42, 0], .045, '#c89a30'); // the gold stripe down the face
    SH.boss(F, .045, C.guardL, .045); SH.grade(F, S['WPN-0066'].acc, .07, .3);
  },
  'WPN-0067': (F) => { const C = S['WPN-0067'].pal, H = .55, W = .27;
    for (const s of [-1, 1]) { // two leaves folded along the spine: each its own plate, its long edge cut in reef scallops
      const p = pivot(F, 0, 0, 0); p.rotation.x = s * .1;
      const half = [[H, 0]]; for (let i = 0; i <= 8; i++) { const x = H - i * (2 * H / 8); half.push([x, W * (i % 2 ? .86 : 1)]); } half.push([-H, 0]);
      const pts = s > 0 ? half : half.map(([x, z]) => [x, -z]).reverse();
      SH.face(p, pts, C, .045, .024);
      for (let i = 0; i < 6; i++) noOL(box(p, .012, .008, W * .8, i % 2 ? C.fuller : C.edge, H - .12 - i * .17, .03, s * W * .48, { noShadow: true })); // the laminations
    }
    px(box(F, 2 * H * .98, .05, .026, '#2a2630', 0, .035, 0), 'band'); for (const x of [.4, 0, -.4]) noOL(box(F, .05, .06, .07, '#e8b840', x, .05, 0)); // the black spine and its gold collars
    SH.grade(F, S['WPN-0067'].acc, .085, .3);
  },
  'WPN-0068': (F) => { const C = S['WPN-0068'].pal, R = .32;
    const bite = (a) => { let d = 0; for (const [c, w, k] of [[.9, .42, .19], [3.6, .5, .21], [5.55, .32, .13]]) { const t = Math.abs(((a - c + PI * 3) % (PI * 2)) - PI); if (t < w) d = Math.max(d, k * (1 - t / w) ** .6); } return d; };
    const o = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * PI * 2, r = R - bite(a) * (i % 2 ? .75 : 1); return [cos(a) * r, sin(a) * r]; }); // three chunks broken out, jagged
    SH.face(F, o, C, .05, .026);
    for (const [r, y] of [[.22, .045], [.14, .06]]) ring(F, r, .02, C.guardL, y); // the inner two rims (the outline is the third)
    SH.crack(F, [[.12, -.24], [.05, -.12], [.07, -.03]], ACC.teal); SH.crack(F, [[-.24, .1], [-.12, .05], [-.04, .1]], ACC.teal); SH.crack(F, [[.2, .12], [.1, .08]], ACC.teal);
    const c = noOL(cone(F, .06, .08, C.guard, 0, .09, 0, 6)); c.userData.boss = true; // a cone boss
    SH.grade(F, S['WPN-0068'].acc, .13, .26);
  },
  'WPN-0069': (F) => { const C = S['WPN-0069'].pal;
    const o = crescentPts(.4, .22, .34, 24); SH.face(F, o, C, .045, .026);
    const R0 = .22, d = .34; // the bite's circle: forked teeth stand up into it
    for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * .42, bx = d + cos(a) * R0, bz = sin(a) * R0;
      for (const f of [-1, 1]) SH.crystal(F, [bx, .02, bz], [-cos(a) + f * .5 * sin(a), 0, -sin(a) - f * .5 * cos(a)], .14, .024, i % 2 ? '#e8f4ff' : C.edge, false); }
    for (const s of [-1, 1]) SH.crystal(F, [.3, .02, s * .3], [1, 0, s * .5], .14, .028, '#f0fbff', false); // the horns' points
    SH.boss(F, .05, C.guardL, .04); SH.grade(F, S['WPN-0069'].acc, .065, .28);
  },
  'WPN-0070': (F) => { const C = S['WPN-0070'].pal, H = .44, W = .34;
    const o = []; for (let i = 0; i <= 12; i++) { const a = PI * i / 12; o.push([-.02 + cos(a) * H, sin(a) * W]); } // the wing-cases: an oval from top round the +z side to the foot
    const half = o.slice(0, 12); half.push([-H - .04, .06], [-H + .06, 0]); // the split at the foot
    const pts = symZ([...half]);
    SH.face(F, pts, C, .05, .026);
    const d = SH.bowl(F, .4, C.core, .14, .3); d.position.x = -.04; // the domed shell
    SH.plate(F, symZ([[.6, 0], [.58, .1], [.5, .16], [.4, .17], [.42, 0]]), .05, C.guard, C.guardL, .014); // the head plate (pronotum) on top
    noOL(box(F, .8, .05, .016, C.fuller, -.06, .06, 0)); // the seam between the cases
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) noOL(box(F, .5 - i * .1, .012, .014, C.edge, -.06, .055 - i * .006, s * (.08 + i * .07), { noShadow: true })); // the flutes
    SH.stone(F, .3, .06, 0, .03, '#ffb23a');
    SH.grade(F, S['WPN-0070'].acc, .1, .3);
  },
  'WPN-0071': (F) => { const C = S['WPN-0071'].pal, H = .42, W = .36;
    SH.face(F, [[H, -W], [H, W], [-H, W], [-H, -W]], palx('graniteIron'), .09, .03);
    const blocks = [[[.38, -.32], [.38, .02], [.1, .06], [.08, -.32]], [[.38, .06], [.38, .32], [.14, .32], [.14, .1]], [[.04, -.32], [.06, -.06], [-.18, -.04], [-.38, -.12], [-.38, -.32]], [[.1, .1], [.1, .32], [-.38, .32], [-.38, .02], [-.14, 0]]];
    for (const [i, b] of blocks.entries()) px(flat(F, b, .03, i % 2 ? '#6a6660' : '#7a766e'), 'plate').position.y = .05; // the cyclopean blocks, fitted
    for (const [a, r0, L] of [[0, H, .2], [.65, .52, .16], [-.65, .52, .16], [HP, W, .18], [-HP, W, .18], [HP + .9, .52, .14], [-HP - .9, .52, .14], [PI, H, .14]]) SH.spike(F, a, r0 - .03, L, .05, '#9aa0aa');
    const t = pivot(F, .02, .12, 0); glowPlate(t, [[.16, 0], [-.1, .15], [-.1, -.15]], .02, C.core, C.edge); // the floating triangle, off the face
    for (const [x, z] of [[.06, .08], [.06, -.08], [-.08, 0]]) seg(F, [x, .06, z], [x, .11, z], .006, .006, C.guardL, 3);
    glowBall(t, .03, ACC.blue, -.01, .02, 0);
    SH.grade(F, S['WPN-0071'].acc, .15, .3);
  },
  'WPN-0072': (F) => { const C = S['WPN-0072'].pal;
    const o = [[.5, -.1]]; for (let i = 1; i <= 8; i++) { const u = i / 8; o.push([.5 - u * .86, -.1 + sin(u * PI * .5) * .42 + sin(u * PI) * .06]); } o.push([-.36, -.2]); // the sail: a straight luff, a bellied leech
    SH.face(F, o, { ...C, core: '#7a5a32' }, .045, .03, 0, 'wood');
    for (let i = 0; i < 4; i++) noOL(box(F, .72 - i * .1, .008, .01, '#5a4024', .06 - i * .04, .032, -.08 + i * .1, { noShadow: true })); // the planks' seams
    const br = [[.4, -.06], [.1, .2], [-.1, .28], [-.3, .3]]; // the laurel branch along the belly, out past the edge on one side only, ending in a thorn
    chain(F, br.map(([x, z]) => [x, .04, z + .06]), .012, .008, '#5a7a3a', 4);
    for (let i = 0; i < 7; i++) { const u = i / 6, x = .38 - u * .66, z = .0 + u * .32 + .12 + (i % 2 ? .05 : -.02), lf = noOL(flat(F, [[0, 0], [.03, .02], [.08, 0], [.03, -.02]], .012, i % 2 ? '#6a9a44' : '#4a7a34')); lf.position.set(x, .045, z); lf.rotation.y = (i % 2 ? .7 : -.5) + PI; }
    const th = cone(F, .02, .12, C.guard, -.36, .04, .38, 4); th.rotation.order = 'YXZ'; th.rotation.y = -HP + 1.2; th.rotation.x = HP; // the thorn
    SH.boss(F, .06, C.guard, .05); SH.stone(F, 0, .085, 0, .02, ACC.cyan);
    SH.grade(F, S['WPN-0072'].acc, .1, .3);
  },
  'WPN-0073': (F) => { const C = S['WPN-0073'].pal, r0 = .09, r1 = .4, n = 6;
    const tw = (r) => .7 * (r - r0), gap = (r) => { const u = (r - r0) / (r1 - r0); return .06 + .38 * u ** .9; };
    for (let k = 0; k < 3; k++) { // three plates; between them three curved blade-shaped voids, cut clean through
      const a0 = k / 3 * PI * 2, a1 = (k + 1) / 3 * PI * 2, pts = [];
      for (let i = 0; i <= n; i++) { const r = r0 + (r1 - r0) * i / n, a = a0 + tw(r) + gap(r); pts.push([cos(a) * r, sin(a) * r]); }
      for (let i = 1; i < 6; i++) { const a = a0 + tw(r1) + (a1 - a0) * i / 6; pts.push([cos(a) * r1, sin(a) * r1]); }
      for (let i = n; i >= 0; i--) { const r = r0 + (r1 - r0) * i / n, a = a1 + tw(r) - gap(r); pts.push([cos(a) * r, sin(a) * r]); }
      SH.face(F, pts, C, .05, .018);
    }
    for (const [x, z] of SH.roundPts(9, .36, .36, 1.3)) glowBall(F, .016, ACC.green, x, .04, z); // green-lit studs round the face
    const b = noOL(tcyl(F, .1, .11, .05, C.guard, 0, .03, 0, 6)); b.userData.boss = true; SH.crystal(F, [0, .05, 0], [0, 1, 0], .1, .04, '#3a1a4a', false);
    glowBall(F, .022, ACC.green, 0, .12, 0);
    SH.grade(F, S['WPN-0073'].acc, .14, .32);
  },
};
