// WEAPONS 200, batch w4b (registry.js batches(): the warrior's shields, levels 140-280, the last 8 of 17). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"), built with w4a's shield kit (SH, palx: the same kind) in
// makeShield's F space (x up the arm, z across, +y out of the face). 140 ornate; 160-220 mythic (glowing parts as the kit's
// glowBall / basic plates); 240-280 divine (the richest outlines). Each repeats an outline word of w4a's items (the package pairs
// them) and is told apart from its pair by its own outline: what rises off it, its proportions, its cut.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC } from '../kit.js';
import { SH, palx, symZ } from './w4a.js';

const { box, ball, pivot, M, flat, chain, noOL, px, torusGeo, crescentPts, glowPlate, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
const GLOW = { basic: true, noShadow: true };

export const BATCH = 'w4b';

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0074': { he: 'שער הירח', es: 'Puerta de la Luna' },
  'WPN-0075': { he: 'מצודת הספיר', es: 'Ciudadela de Zafiro' },
  'WPN-0076': { he: 'משמר זכוכית הדם', es: 'Guardia de Vidrio Sangriento' },
  'WPN-0077': { he: 'אגיס כבולת השמש', es: 'Égida Atada al Sol' },
  'WPN-0078': { he: 'סוללת הסטיקס', es: 'Baluarte del Estigia' },
  'WPN-0079': { he: 'ראי מפל הכוכבים', es: 'Espejo de la Lluvia Estelar' },
  'WPN-0080': { he: 'מקדש האתר', es: 'Santuario del Éter' },
  'WPN-0081': { he: 'העמידה האחרונה של האולימפוס', es: 'Última Resistencia del Olimpo' },
};

// SPEC keys as w4a's (blade the outline, edge its rim, guard the boss, pommel what rises off it, L height, w half-width, gw depth)
export const SPECS = {
  // kite shield; tidepearl mother-of-pearl; shell spiral and pearl pins; red: a broad heater, its top a scallop shell's five lobes, ribs fanning from the point, pearl pins, a red spiral
  'WPN-0074': { kind: 'shield', blade: 'heater', edge: 'lobes', guard: 'spiral', pommel: 'pearls', L: 1.06, w: .38, gw: .05, pal: palx('tidepearl'), acc: ACC.red },
  // folded tower aegis; starshard iridium; three concentric orbital rings; violet: a folded tower with an arched top, three glowing orbits round its boss reaching past its sides, star shards at the shoulders
  'WPN-0075': { kind: 'shield', blade: 'towerArch', edge: 'plain', guard: 'orbits', pommel: 'shards', L: 1.24, w: .26, gw: .05, pal: palx('starshard'), acc: ACC.violet },
  // triple-rim circular buckler; underworld glass; a broken death-mask crest; gold: a dark glass round of three gold rims, a pale death mask cracked across it, a broken crest of shards rising off the top
  'WPN-0076': { kind: 'shield', blade: 'buckler3', edge: 'crest', guard: 'mask', pommel: 'brokenCrest', L: .92, w: .4, gw: .05, pal: palx('underworldGlass'), acc: ACC.gold },
  // crescent cavalry shield; diamond-edged celestial steel; split mirror facets; black-gold: a deep crescent, long swept horns, a diamond keel spike below, faceted like a split mirror
  'WPN-0077': { kind: 'shield', blade: 'crescentDeep', edge: 'diamond', guard: 'facets', pommel: 'keel', L: 1.14, w: .46, gw: .04, pal: palx('celestialDiamond'), acc: ACC['black-gold'] },
  // beetle-shell dome; void amberwood; suspended gold veins; teal: a horned scarab, its wing-cases parted and its glassy wings spread, gold veins lit in the dark wood
  'WPN-0078': { kind: 'shield', blade: 'scarab', edge: 'wings', guard: 'veins', pommel: 'horn', L: 1.1, w: .62, gw: .14, pal: palx('voidAmber'), acc: ACC.teal },
  // spiked cyclopean slab; chaos-veined adamas; a serpentine helix spine; prismatic: a great slab crowned with three spikes, a serpent coiled up its spine rearing over the top
  'WPN-0079': { kind: 'shield', blade: 'slabCrown', edge: 'spikes', guard: 'helix', pommel: 'serpent', L: 1.3, w: .4, gw: .09, pal: palx('chaosAdamas'), acc: ACC.prismatic },
  // sail-shaped buckler; Aetherion star-forged glass; concentric god-runes; amber: a sail of glass (its belly the other way to w4a's), behind it two rings of god-runes, a star at the boss
  'WPN-0080': { kind: 'shield', blade: 'sailHalo', edge: 'runes', guard: 'star', pommel: 'halo', L: 1.12, w: .5, gw: .05, pal: palx('aetherGlass'), acc: ACC.amber },
  // round hoplon (the third with these words: WPN-0065, WPN-0073) -> told apart: the last stand of Olympus: a bronze aspis in a blaze of rays, eagle wings at its sides, a crest over it
  'WPN-0081': { kind: 'shield', blade: 'hoplonSun', edge: 'rays', guard: 'lambda', pommel: 'wingsCrest', L: 1.24, w: .7, gw: .2, pal: palx('bronze'), acc: ACC.blue },
};

const S = SPECS;
export const RECIPES = {
  'WPN-0074': (F) => { const C = S['WPN-0074'].pal;
    const top = []; for (let i = 0; i <= 15; i++) { const z = .38 - i * (.76 / 15), lobe = Math.abs(sin((i / 15) * PI * 5)); top.push([.36 + lobe * .08, z]); } // five shell lobes across the top
    const pts = [...top, [.1, -.37], [-.2, -.28], [-.46, -.1], [-.58, 0], [-.46, .1], [-.2, .28], [.1, .37]];
    SH.face(F, pts, C, .05, .028);
    for (let i = 0; i < 9; i++) { const a = -.62 + i * .155; SH.strip(F, [-.5, 0], [-.5 + cos(a) * .9, sin(a) * .9 * .5], .016, i % 2 ? C.fuller : C.edge, .033); } // the shell's ribs fanning from the point
    for (const [x, z] of [[.3, .3], [.3, -.3], [.02, .33], [.02, -.33], [-.26, .24], [-.26, -.24], [-.46, .06], [-.46, -.06], [.38, 0]]) noOL(ball(F, .02, '#ffffff', x, .04, z, 1)); // the pearl pins
    for (let k = 0; k < 3; k++) { const t = noOL(M(F, torusGeo(.05 + k * .035, .011, PI * 1.5), '#c83a3a', 0, .045, 0)); t.rotation.set(HP, 0, k * 1.9); } // the red shell spiral at the boss
    SH.boss(F, .035, '#ff8a8a', .05); SH.grade(F, S['WPN-0074'].acc, .07, .34);
  },
  'WPN-0075': (F) => { const C = S['WPN-0075'].pal, H = .5, W = .26;
    for (const s of [-1, 1]) { // two leaves folded along the spine, the top drawn up to a pointed arch
      const p = pivot(F, 0, 0, 0); p.rotation.x = s * .12;
      const half = [[H + .12, 0], [H + .06, W * .45], [H - .04, W * .85], [H - .12, W], [-H, W], [-H - .06, 0]];
      SH.face(p, s > 0 ? half : half.map(([x, z]) => [x, -z]).reverse(), C, .045, .026);
      for (let i = 0; i < 5; i++) glowBall(p, .01, '#e8e8ff', .3 - i * .17, .03, s * (.1 + (i % 2) * .08)); // star-flecks in the iridium
    }
    px(box(F, 2 * H, .05, .03, C.guardL, -.03, .035, 0), 'band');
    for (let k = 0; k < 3; k++) { const o = noOL(M(F, torusGeo(.2 + k * .1, .012), k === 1 ? '#d8b8ff' : ACC.violet, 0, .07, 0, GLOW)); o.rotation.set(HP + (k - 1) * .35, 0, k * .9); o.scale.set(1, 1.35, 1); } // the three orbits, out past the sides
    for (const s of [-1, 1]) SH.crystal(F, [H - .1, .03, s * W * .9], [1, 0, s * .9], .2, .03, '#f4f0ff', true); // star shards at the shoulders
    const b = noOL(ball(F, .07, '#2a2a40', 0, .06, 0, 1)); b.scale.set(1, .6, 1); glowBall(F, .035, ACC.violet, 0, .1, 0);
    SH.grade(F, S['WPN-0075'].acc, .14, .34);
  },
  'WPN-0076': (F) => { const C = S['WPN-0076'].pal, R = .38;
    SH.face(F, SH.roundPts(26, R), C, .05, .02);
    for (const [r, y] of [[R, .03], [.29, .045], [.2, .06]]) SH.ring(F, r, .02, C.guard, y); // the three gold rims
    const crest = [[R - .06, -.24], [R + .16, -.22], [R + .08, -.12], [R + .3, -.06], [R + .14, .02], [R + .24, .12], [R + .04, .12], [R - .02, .2]]; // a broken crest of shards over the top
    SH.plate(F, crest, .04, '#2a3a36', C.guardL, .014);
    const mk = noOL(ball(F, .13, '#e8e0d0', 0, .06, 0, 1)); mk.scale.set(1.2, .35, .95); mk.userData.boss = true; // the death mask
    for (const s of [-1, 1]) noOL(box(F, .03, .02, .05, '#0a0a0a', .04, .1, s * .05)); noOL(box(F, .02, .02, .06, '#0a0a0a', -.07, .1, 0));
    SH.crack(F, [[.16, .1], [.06, .02], [-.02, .07], [-.14, -.04]], ACC.gold, .11); // the crack across it
    for (const [x, z] of [[.22, .22], [-.24, .18], [-.2, -.24], [.1, -.3]]) glowBall(F, .016, '#9affd8', x, .04, z); // the souls in the glass
    SH.grade(F, S['WPN-0076'].acc, .13, .34);
  },
  'WPN-0077': (F) => { const C = S['WPN-0077'].pal;
    const o = crescentPts(.44, .32, .3, 26); o.splice(13, 0, [-.6, 0]); // a deep crescent, and a keel spike below
    SH.face(F, o, C, .045, .024);
    for (let i = 0; i < 8; i++) { const a = PI * (.25 + i * .19), r = .3, t = noOL(flat(F, [[0, 0], [cos(a - .12) * r, sin(a - .12) * r], [cos(a + .12) * r, sin(a + .12) * r]], .012, i % 2 ? '#f4f8ff' : '#2a2834')); t.position.set(-.04, .032, 0); } // the split mirror facets
    for (const s of [-1, 1]) { SH.crystal(F, [.3, .03, s * .3], [1, 0, s * .45], .26, .03, '#ffffff', true); }
    SH.crystal(F, [-.44, .03, 0], [-1, 0, 0], .2, .03, '#ffffff', true);
    const b = noOL(ball(F, .06, '#e8b840', -.06, .05, 0, 1)); b.scale.set(1, .6, 1); glowBall(F, .024, '#fff1b0', -.06, .09, 0);
    SH.grade(F, S['WPN-0077'].acc, .12, .36);
  },
  'WPN-0078': (F) => { const C = S['WPN-0078'].pal, H = .42, W = .24;
    for (const s of [-1, 1]) { // the wing-cases, parted, and the glassy wings spread under them
      const w = pivot(F, .16, -.01, s * .12); w.rotation.y = s * 1.25;
      glowPlate(w, featherPts(.3, .66).map(([x, z]) => [-z * .9, s * x]), .012, '#2a6a64', ACC.teal, .012);
      const p = pivot(F, 0, 0, s * .02); p.rotation.y = -s * .12;
      const cs = []; for (let i = 0; i <= 10; i++) { const a = PI * i / 10; cs.push([-.02 + cos(a) * H, s * (.01 + sin(a) * W)]); }
      SH.face(p, s > 0 ? cs : cs.reverse(), C, .05, .026);
      const veins = [[.3, .06], [.1, .14], [-.1, .1], [-.3, .16]].map(([x, z]) => [x, s * z]); SH.crack(p, veins, '#ffd060', .04); // the gold veins
    }
    SH.plate(F, symZ([[.58, 0], [.54, .1], [.46, .15], [.38, .14], [.4, 0]]), .05, C.guard, C.guardL, .014); // the head
    chain(F, [[.52, .04, 0], [.68, .06, 0], [.78, .08, -.04], [.8, .06, -.1]], .04, .012, C.guardL, 5); // the horn
    glowBall(F, .03, ACC.teal, .46, .07, 0);
    SH.grade(F, S['WPN-0078'].acc, .1, .34);
  },
  'WPN-0079': (F) => { const C = S['WPN-0079'].pal, H = .46, W = .4;
    SH.face(F, [[H, -W], [H, W], [-H, W * .8], [-H - .08, 0], [-H, -W * .8]], C, .09, .03);
    for (const [a, r0, L, r] of [[0, H, .3, .07], [.42, .58, .24, .055], [-.42, .58, .24, .055], [HP - .3, .5, .14, .04], [-HP + .3, .5, .14, .04], [HP + .4, .48, .14, .04], [-HP - .4, .48, .14, .04]]) SH.spike(F, a, r0 - .05, L, r, '#e0d8ff');
    for (const v of [[[.3, -.3], [.12, -.16], [.16, -.02]], [[-.1, .3], [-.2, .12], [-.36, .16]], [[.36, .22], [.2, .3]]]) SH.crack(F, v, '#ff6ad8', .05); // the chaos veins
    const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, a = u * PI * 4; pts.push([-.44 + u * .98, .07 + (cos(a) + 1) * .025, sin(a) * .09]); } // the serpent coiled up the spine, rearing over the top
    chain(F, pts, .028, .02, '#d8e8ff', 5);
    const hd = noOL(ball(F, .05, '#d8e8ff', .58, .1, 0, 1)); hd.scale.set(1.5, .7, 1); for (const s of [-1, 1]) glowBall(F, .012, ACC.prismatic, .62, .14, s * .025);
    glowBall(F, .04, '#f4f0ff', 0, .14, 0);
    SH.grade(F, S['WPN-0079'].acc, .17, .38);
  },
  'WPN-0080': (F) => { const C = S['WPN-0080'].pal;
    for (const [r, t] of [[.5, .016], [.42, .01]]) { const h = noOL(M(F, torusGeo(r, t), '#ffc860', 0, -.02, 0, GLOW)); h.rotation.x = HP; } // the rings of god-runes behind the sail
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2, r = .46, rn = noOL(box(F, .05, .01, i % 3 ? .018 : .03, '#fff1b0', cos(a) * r, -.02, sin(a) * r, GLOW)); rn.rotation.y = -a + (i % 2 ? .5 : 0); } // the runes
    const o = [[.48, .1]]; for (let i = 1; i <= 8; i++) { const u = i / 8; o.push([.48 - u * .82, .1 - sin(u * PI * .5) * .4 - sin(u * PI) * .07]); } o.push([-.34, .2]); // the sail, its belly to -z
    glowPlate(F, o, .04, C.core, '#fff6d8', .016);
    for (let k = 0; k < 3; k++) { const t = noOL(M(F, torusGeo(.06 + k * .04, .006), '#fff6d8', .02, .04, -.04, GLOW)); t.rotation.x = HP; } // the concentric runes on the glass
    for (let i = 0; i < 4; i++) SH.ray(F, i * HP + .4, .02, .12, .025, '#ffffff', .05, GLOW).position.add({ x: .02, y: 0, z: -.04 });
    glowBall(F, .035, ACC.amber, .02, .07, -.04);
    SH.grade(F, S['WPN-0080'].acc, .11, .4);
  },
  'WPN-0081': (F) => { const C = S['WPN-0081'].pal, R = .42;
    for (let i = 0; i < 16; i++) SH.ray(F, i / 16 * PI * 2 + PI / 16, R - .04, i % 2 ? .12 : .2, .05, i % 2 ? '#9fd0ff' : '#4aa8ff', -.01, GLOW); // the blaze behind it
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = pivot(F, .06 - i * .06, -.01, s * (R + .02)); w.rotation.y = s * (HP - .25 - i * .28); SH.plate(w, featherPts(.09, .34 - i * .04), .02, '#f4f0e6', C.guardL, .008); } // eagle wings at the sides
    SH.bowl(F, R, C.core, .2);
    SH.ring(F, R, .04, C.guardL, 0);
    for (const [r, c] of [[.32, C.fuller], [.24, C.guard], [.16, C.fuller]]) SH.ring(F, r, .012, c, .066 - r * .1, { noShadow: true }); // the hammered terraces (as the first hoplon's)
    for (const s of [-1, 1]) { const l = noOL(box(F, .3, .022, .05, '#2a5ab8', 0, .084, s * .06)); l.rotation.y = s * .42; } // the lambda, in blue enamel
    const cr = []; for (let i = 0; i <= 10; i++) { const a = PI * (.15 + .7 * i / 10); cr.push([R - .06 + sin(a) * .26, cos(a) * .3]); } // the crest over the top
    SH.plate(F, [...cr, [R - .02, -.2], [R - .02, .2]].reverse(), .05, '#c83a2a', C.guardL, .014);
    SH.boss(F, .05, C.guardL, .08); glowBall(F, .02, ACC.blue, 0, .11, 0);
    SH.grade(F, S['WPN-0081'].acc, .12, .4);
  },
};
