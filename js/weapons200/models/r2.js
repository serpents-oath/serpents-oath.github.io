// WEAPONS 200, batch r2 (registry.js batches(): the rogue's charms, levels 10-260, 10 items). The recipe of docs/weapons/01_DESIGN.md
// ("Weapons 200: the model and icon recipe"). A charm hangs at her belt on the right hip (online/jobmodels.js MOUNT.charm: torso
// space; online.js gives each item its placeholder charm's mount): the recipe builds into makeShield's F, undoes its pivots as the
// kit's off hands do, and hangs the charm from its cord in a face frame like a shield's (x up, z across, +y out of the face: the face
// toward her side and toward the icon's camera). Each its own outline from the package's look; 10-60 plain, 80-140 ornate, 180+
// mythic (glow as the kit's glowBall and basic parts). Shapes repeated are one geometry turned, so the pixel dressing stays small.
import { KIT } from '../../weapons.js';
import { glowBall, motes } from '../../gearkit.js';
import { ACC, grade } from '../kit.js';
import { palx, SH } from './w4a.js';

const { THREE, box, tcyl, ball, cone, pivot, M, flat, seg, chain, noOL, px, torusGeo, crescentPts, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
const GLOW = { basic: true, noShadow: true };

export const BATCH = 'r2';

// ------------------------------------------------------------------ the charm kit
// the charm's frame: makeShield's S and F undone (the torso space of the mount), then a cord from the belt and the face frame under it
function unshield(F) {
  const root = F.parent?.parent; root?.updateMatrixWorld(true);
  const p = new THREE.Group(); F.add(p);
  if (root) { const inv = new THREE.Matrix4().copy(F.matrixWorld).invert().multiply(root.matrixWorld); p.applyMatrix4(inv); }
  return p;
}
// cord: its length from the belt (m); returns the face frame, its origin where the cord ends
export function charmFrame(F, cord = .06, color = '#5a3a22') {
  const g = unshield(F);
  px(tcyl(g, .005, .005, cord, color, 0, .06 - cord / 2, 0, 4), 'leather');
  const c = pivot(g, 0, .06 - cord, 0); c.rotation.z = HP; // (x up, z across, +y out: the face looks out of her side)
  return c;
}
// a bail (the loop the cord goes through) at the top of the charm, x its height in the face frame
const bail = (c, x, color, r = .012) => { const t = M(c, torusGeo(r, r * .3), color, x, 0, 0); t.rotation.y = HP; t.castShadow = true; return t; };
// a shape repeated round a centre (the same geometry, turned): n copies from angle a0 to a1 at radius r, in the face's plane
function ringOf(c, pts, n, a0, a1, r, color, y = 0, opts, t = .01) { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (n > 1 ? i / (n - 1) : 0), p = pivot(c, cos(a) * r, y, sin(a) * r); p.rotation.y = -a + HP; noOL(flat(p, pts, t, color, opts)); } }
const gradeOf = (c, acc, x = 0, R = .06) => { const g = grade(); if (g >= 1) glowBall(c, .01, acc, x, .02, 0); if (g >= 2) motes(c, 4, R, -.03, .03, acc); };

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0144': { he: 'לחישת הארד', es: 'Susurro de Bronce' },
  'WPN-0145': { he: 'קמע הנמל', es: 'Talismán del Puerto' },
  'WPN-0146': { he: 'קמע שובל הירח', es: 'Amuleto de la Estela Lunar' },
  'WPN-0147': { he: 'החוט הקטוע', es: 'El Hilo Cortado' },
  'WPN-0148': { he: 'מטבע הצפע', es: 'Moneda de la Víbora' },
  'WPN-0149': { he: 'שעון החול של הנמלט', es: 'Reloj de Arena del Fugitivo' },
  'WPN-0150': { he: 'אות הסטיקס', es: 'Augurio del Estigia' },
  'WPN-0151': { he: 'חותם לב הרפאים', es: 'Sello del Corazón Fantasma' },
  'WPN-0152': { he: 'נדר ניקס', es: 'Voto de Nix' },
  'WPN-0153': { he: 'קמע האל הנסתר', es: 'Amuleto del Dios Oculto' },
};

// SPEC keys (a charm): blade the body's outline, edge its rim, guard what sits on it, pommel what hangs or rises off it, L its height
// (m), w its half-width (m), gw the cord's length; pal (palx), acc the accent. (The silhouette key reads these.)
export const SPECS = {
  // wrist-wound bronze talisman; blackened wrought iron; scarred chipped crossguard; red: an iron tube wound with bronze wire, a chipped cross-bar, a red bead
  'WPN-0144': { kind: 'charm', blade: 'tube', edge: 'wound', guard: 'chippedBar', pommel: 'bead', L: .14, w: .03, gw: .06, pal: palx('wroughtIron'), acc: ACC.red },
  // floating serpent coin; red-sand bronze; twin tapering horn quillons; violet: a bronze coin in a serpent's coil, two horns rising off it
  'WPN-0145': { kind: 'charm', blade: 'coin', edge: 'serpent', guard: 'horns', pommel: 'none', L: .12, w: .055, gw: .05, pal: palx('redBronze'), acc: ACC.violet },
  // crescent amulet; frost quartz alloy; forked crystalline teeth; gold: a quartz crescent, horns up, forked teeth in its bite, a gold bail
  'WPN-0146': { kind: 'charm', blade: 'crescent', edge: 'teeth', guard: 'bail', pommel: 'none', L: .12, w: .06, gw: .05, pal: palx('frostQuartz'), acc: ACC.gold },
  // tiny hanging gold cage; smoked moonsteel; off-axis crescent cutouts; black-gold: a lantern cage of moonsteel bars, a gold moon in it, its thread cut short
  'WPN-0147': { kind: 'charm', blade: 'cage', edge: 'bars', guard: 'cap', pommel: 'thread', L: .15, w: .04, gw: .04, pal: palx('moonsteel'), acc: ACC['black-gold'] },
  // enchanted woven thread; olivewood and celestial brass; an asymmetrical laurel thorn; teal: a knot of woven loops on a brass bead, a laurel thorn to one side
  'WPN-0148': { kind: 'charm', blade: 'knot', edge: 'loops', guard: 'bead', pommel: 'laurel', L: .13, w: .06, gw: .05, pal: palx('oliveBrass'), acc: ACC.teal },
  // cracked obsidian bead; sun-gilded titanium; radiant wing-like facets; prismatic: a black bead cracked with light, gilded wings spread from it
  'WPN-0149': { kind: 'charm', blade: 'bead', edge: 'cracked', guard: 'wings', pommel: 'none', L: .1, w: .1, gw: .06, pal: palx('sunTitanium'), acc: ACC.prismatic },
  // miniature hourglass; starshard iridium; three concentric orbital rings; amber: an hourglass of iridium, amber sand lit in it, three orbits round it
  'WPN-0150': { kind: 'charm', blade: 'hourglass', edge: 'plain', guard: 'orbits', pommel: 'none', L: .14, w: .06, gw: .05, pal: palx('starshard'), acc: ACC.amber },
  // rune-carved dragon fang; mythic pale-gold alloy; laurel fire micro-engraving; blue: a long curved fang, runes of blue fire down it, a gold cap
  'WPN-0151': { kind: 'charm', blade: 'fang', edge: 'runes', guard: 'cap', pommel: 'flame', L: .18, w: .03, gw: .05, pal: palx('paleGold'), acc: ACC.blue },
  // wrist-wound bronze talisman (as WPN-0144) -> told apart: void amberwood wound in glowing cyan thread whose ends stream out, gold veins in it
  'WPN-0152': { kind: 'charm', blade: 'tube', edge: 'streamers', guard: 'veins', pommel: 'tails', L: .15, w: .028, gw: .05, pal: palx('voidAmber'), acc: ACC.cyan },
  // floating serpent coin (as WPN-0145) -> told apart: two stepped coins floating in a serpent's ring of light, a crown of small blades round it, a green eye
  'WPN-0153': { kind: 'charm', blade: 'coin2', edge: 'blades', guard: 'eye', pommel: 'ring', L: .16, w: .08, gw: .05, pal: palx('dawnAdamant'), acc: ACC.green },
};

const S = SPECS;
export const RECIPES = {
  'WPN-0144': (F) => { const s = S['WPN-0144'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, C.guard);
    const t = px(tcyl(c, .018, .018, .1, C.core, -.065, 0, 0, 7), 'plate'); t.rotation.z = HP; // (the tube along the face's x: up and down)
    for (let i = 0; i < 4; i++) px(tcyl(c, .0195, .0195, .008, '#b87a34', -.03 - i * .022, 0, 0, 7), 'band').rotation.z = HP; // the bronze wire wound round it
    noOL(flat(c, [[-.05, -.045], [-.046, .03], [-.054, .04], [-.06, .03], [-.062, -.045]], .016, C.guardL)).position.y = .022; // the chipped cross-bar
    noOL(ball(c, .007, '#a82a24', -.122, 0, 0, 0)); gradeOf(c, s.acc, -.065);
  },
  'WPN-0145': (F) => { const s = S['WPN-0145'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, C.guard);
    const d = px(tcyl(c, .045, .045, .012, C.core, -.06, 0, 0, 12), 'plate'); void d; // the coin (its face out)
    const r = M(c, torusGeo(.05, .009, PI * 1.75), '#3a7a4a', -.06, .006, 0); r.rotation.x = HP; r.castShadow = true; // the serpent's coil round it
    for (const k of [-1, 1]) { const h = cone(c, .008, .045, C.guardL, -.03, 0, k * .04, 4); h.rotation.set(0, -k * .5, -HP); } // the two horns up off its shoulders
    noOL(ball(c, .007, '#7a4ab0', -.06, .012, 0, 0)); gradeOf(c, s.acc, -.06);
  },
  'WPN-0146': (F) => { const s = S['WPN-0146'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, '#e8b840');
    const p = pivot(c, -.07, 0, 0); SH.face(p, crescentPts(.055, .035, .04, 16), C, .012, .008);
    for (let i = 0; i < 3; i++) { const a = PI + (i - 1) * .55, bx = .04 + cos(a) * .035, bz = sin(a) * .035; for (const f of [-1, 1]) SH.crystal(p, [bx, .004, bz], [-cos(a) + f * .5 * sin(a), 0, -sin(a) - f * .5 * cos(a)], .028, .006, '#f0fbff', false); }
    gradeOf(c, s.acc, -.07);
  },
  'WPN-0147': (F) => { const s = S['WPN-0147'], C = s.pal, c = charmFrame(F, s.gw, '#c8a040');
    noOL(seg(c, [.005, 0, 0], [-.012, 0, .006], .003, .003, '#c8a040', 3)); // the thread, cut short over the cage
    const cap = px(cone(c, .04, .03, '#e8b840', -.025, 0, 0, 6), 'band'); cap.rotation.z = -HP; // the gold cap
    for (let i = 0; i < 5; i++) { const z = (i - 2) * .018; seg(c, [-.035, 0, z * .8], [-.12, 0, z], .003, .003, C.edge, 3); } // the bars
    px(tcyl(c, .042, .042, .01, '#e8b840', -.125, 0, 0, 6), 'band').rotation.z = HP; // the foot ring
    const moon = noOL(flat(c, crescentPts(.022, .016, .012, 10), .01, '#ffd860', GLOW)); moon.position.set(-.075, .01, .006); moon.rotation.y = .6; // a gold moon caught in it, off its axis
    gradeOf(c, s.acc, -.075);
  },
  'WPN-0148': (F) => { const s = S['WPN-0148'], C = s.pal, c = charmFrame(F, s.gw);
    for (const [x, z, a, r] of [[-.05, -.02, .3, .024], [-.05, .02, -.3, .024], [-.088, 0, 0, .026]]) { const t = M(c, torusGeo(r, .005), '#3ab8a0', x, 0, z); t.rotation.set(HP, 0, a); t.castShadow = true; } // the woven loops
    noOL(ball(c, .014, C.guard, -.055, .008, 0, 0)); // the brass bead at the knot
    chain(c, [[-.06, .004, .02], [-.08, .004, .05], [-.1, .004, .07]], .004, .003, '#5a7a3a', 3);
    for (const [x, z, a] of [[-.072, .045, .9], [-.09, .058, .5]]) { const l = noOL(flat(pivot(c, x, .004, z), [[0, 0], [.008, .012], [0, .026], [-.008, .012]], .006, '#6a9a44')); l.parent.rotation.y = a; }
    const th = cone(c, .006, .03, C.guard, -.11, .004, .08, 4); th.rotation.set(0, 0, HP + .6); // the thorn
    gradeOf(c, s.acc, -.055);
  },
  'WPN-0149': (F) => { const s = S['WPN-0149'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, C.guard);
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const p = pivot(c, -.045, -.004, k * .02); p.rotation.y = k * (HP - .2 - i * .35); if (k < 0) p.rotation.z = PI; noOL(flat(p, featherPts(.022, .055), .008, C.guardL)); } // the gilded wing facets (one shape, turned)
    const b = px(ball(c, .024, '#141018', -.045, 0, 0, 1), 'stone'); b.scale.set(1, .9, 1);
    SH.crack(c, [[-.03, .01], [-.045, -.002], [-.06, .008]], '#e8f4ff', .02);
    gradeOf(c, s.acc, -.045);
  },
  'WPN-0150': (F) => { const s = S['WPN-0150'], C = s.pal, c = charmFrame(F, s.gw);
    for (const k of [-1, 1]) { px(tcyl(c, .03, .03, .008, C.guard, -.07 + k * .055, 0, 0, 8), 'band').rotation.z = HP; const g = noOL(cone(c, .024, .045, '#e8e8ff', -.07 + k * .028, 0, 0, 8, GLOW)); g.rotation.z = k > 0 ? HP : -HP; } // the glass bulbs between two plates
    for (const z of [-.026, .026]) seg(c, [-.015, 0, z], [-.125, 0, z], .003, .003, C.guard, 3); // the posts
    glowBall(c, .012, ACC.amber, -.09, 0, 0); glowBall(c, .006, ACC.amber, -.07, 0, 0); // the sand, lit
    for (let k = 0; k < 3; k++) { const o = noOL(M(c, torusGeo(.05 + k * .014, .003), k === 1 ? '#ffe490' : ACC.amber, -.07, 0, 0, GLOW)); o.rotation.set(HP + (k - 1) * .5, (k - 1) * .5, k * .9); }
    gradeOf(c, s.acc, -.07, .07);
  },
  'WPN-0151': (F) => { const s = S['WPN-0151'], C = s.pal, c = charmFrame(F, s.gw);
    const cap = px(tcyl(c, .018, .016, .022, C.guard, -.012, 0, 0, 6), 'band'); cap.rotation.z = HP; bail(c, .002, C.guard);
    const fang = []; for (let i = 0; i <= 8; i++) { const u = i / 8; fang.push([-.022 - u * .17, .025 * u * u + .004 * sin(u * PI)]); } // the curved fang
    const pts = [...fang.map(([x, z], i) => [x, z + .016 * (1 - i / 8) + .002]), ...fang.slice().reverse().map(([x, z], i) => [x, z - .014 * (i / 8) - .002])];
    px(flat(c, pts, .018, '#f4ecd8'), 'bone');
    for (let i = 0; i < 4; i++) { const x = -.04 - i * .03; seg(c, [x, .012, -.006 + i * .002], [x - .012, .012, .006 + i * .003], .002, .002, ACC.blue, 3, GLOW); } // the runes of blue fire
    const fl = cone(c, .012, .04, '#9fd0ff', -.012, .02, .024, 5, GLOW); fl.rotation.set(0, 0, -HP + .3); // a blue flame off the cap
    gradeOf(c, s.acc, -.08, .05);
  },
  'WPN-0152': (F) => { const s = S['WPN-0152'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, C.guardL);
    const t = px(tcyl(c, .02, .02, .11, C.core, -.07, 0, 0, 7), 'plate'); t.rotation.z = HP; // the void-dark wood
    for (let i = 0; i < 5; i++) noOL(tcyl(c, .023, .023, .006, ACC.cyan, -.025 - i * .022, 0, 0, 7, GLOW)).rotation.z = HP; // wound in glowing thread
    for (const k of [-1, 1]) chain(c, [[-.12, 0, 0], [-.14, 0, k * .02], [-.15, 0, k * .055], [-.17, 0, k * .07]], .004, .003, ACC.cyan, 3, GLOW); // its ends streaming out
    for (const k of [-1, 1]) chain(c, [[-.03, 0, k * .02], [-.04, 0, k * .05], [-.06, 0, k * .065]], .003, .003, ACC.cyan, 3, GLOW);
    SH.crack(c, [[-.035, .004], [-.07, -.006], [-.105, .004]], '#ffd060', .022); // the gold veins
    gradeOf(c, s.acc, -.07);
  },
  'WPN-0153': (F) => { const s = S['WPN-0153'], C = s.pal, c = charmFrame(F, s.gw);
    bail(c, -.005, C.guardL);
    for (const [x, y, r] of [[-.08, 0, .042], [-.074, .01, .03]]) px(tcyl(c, r, r, .008, y ? C.edge : C.core, x, y, 0, 12), 'plate'); // the two stepped coins
    const ring = noOL(M(c, torusGeo(.06, .006, PI * 1.85), '#9affb0', -.08, .012, 0, GLOW)); ring.rotation.x = HP; // the serpent's ring of light
    ringOf(c, [[-.005, 0], [.005, 0], [0, .025]], 9, -HP + .5, PI * 1.5 - .5, .062, '#fff4f8', 0, GLOW); // the crown of small blades
    glowBall(c, .01, ACC.green, -.074, .018, 0); // the eye
    gradeOf(c, s.acc, -.08, .08);
  },
};
