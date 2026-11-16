// WEAPONS 200, batch r1b (registry.js batches(): the rogue's daggers, levels 80-280, the last 11 of 22). The recipe of
// docs/weapons/01_DESIGN.md ("Weapons 200: the model and icon recipe"), built with r1a's dagger kit (the same kind) in weapon space
// (grip at the origin, +z to the tip). 80-140 ornate (their ornament in the dressed palette, shapes repeated so the pixel dressing
// stays within today's map count); 160-220 mythic and 240-280 divine (their ornament in the kit's glow: basic parts, glowBall).
// Each repeats an outline word of r1a's items (the package pairs them) and is told apart from its pair by what rises off it.
import { KIT } from '../../weapons.js';
import { glowBall } from '../../gearkit.js';
import { ACC } from '../kit.js';
import { palx } from './w4a.js';
import { dagger, limb, D_BLADES } from './r1a.js';

const { box, tcyl, ball, cone, pivot, M, flat, seg, chain, noOL, px, blade, torusGeo, featherPts, HP, PI } = KIT;
const sin = Math.sin, cos = Math.cos;
const GLOW = { basic: true, noShadow: true };

export const BATCH = 'r1b';

// the ornaments (r1b's own: each item's `extra`, after the kit's hilt, guard, blade and details). s the spec, zb the blade's base
// one shape placed n times (a fan of facets, rays, flames): the same geometry each time, turned, so the dressing makes one map for all
function fan(g, pts, n, a0, a1, at, color, opts, flip = true) {
  const out = [];
  for (const k of flip ? [-1, 1] : [1]) for (let i = 0; i < n; i++) {
    const p = pivot(g, at[0] * k, at[1], at[2]); p.rotation.y = k * (a0 + (a1 - a0) * (n > 1 ? i / (n - 1) : 0)); if (k < 0) p.rotation.z = PI; // (the left one turned over, not mirrored: the same geometry)
    out.push(noOL(flat(p, pts, .014, color, opts)));
  }
  return out;
}
const ORN = {
  // three negative-space voids: slots of the dark itself down the hookblade, a thin green light at each
  voids: (g, s, zb, C, acc) => { for (let i = 0; i < 3; i++) { const z = zb + s.L * (.22 + i * .2), x = s.w * (.3 + i * .25); noOL(flat(pivot(g, x, 0, z), [[-.012, -.025], [.012, -.02], [.014, .025], [-.01, .02]], .06, '#06030a', GLOW)); glowBall(g, .006, acc, x, .016, z + .024); } },
  // radiant wing-like facets: one gilded facet shape fanned three a side off the katar's top
  facets: (g, s, zb, C) => { fan(g, [[0, 0], [.022, .03], [.012, .16], [-.01, .14]], 3, .35, 1.15, [.06, 0, zb - .01], C.guardL); },
  // the scallop-shell knuckle plate, four fanned claws, pearl pins
  shellClaws: (g, s, zb, C) => {
    fan(g, [[-.014, 0], [.014, 0], [.009, .1], [-.009, .1]], 7, -.9, .9, [0, .03, zb - .03], C.guardL, undefined, false); // (the shell's ribs: one shape, turned)
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .045, b = (i - 1.5) * .045 - .04, L = s.L; const q = limb(g, [[x, 0, zb], [x + b * .2, 0, zb + L * .45], [x + b * .6, 0, zb + L * .8], [x + b, 0, zb + L]], .012, C.edge); const c = cone(g, .012, .05, C.edge, q[3][0] + b * .12, 0, q[3][2] + .022, 4); c.rotation.order = 'YXZ'; c.rotation.x = HP; c.rotation.y = b * 2.5; }
    for (const x of [-.06, -.02, .02, .06]) noOL(ball(g, .012, '#ffffff', x, .03, zb - .04, 0));
  },
  // the hexagonal spiked collar: a hex disc at the guard, six iron spikes round it in the blade's plane
  collar: (g, s, zb, C) => { const d = tcyl(g, .045, .045, .03, C.guard, 0, 0, zb - .01, 6); d.rotation.x = HP; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6, c = cone(g, .012, .06, C.guardL, cos(a) * .07, 0, zb - .01 + sin(a) * .07, 4); c.rotation.order = 'YXZ'; c.rotation.y = -a + HP; c.rotation.x = HP; } },
  // three concentric orbital rings round the leaf's middle (glowing), black-gold beads on them
  orbits: (g, s, zb, C, acc) => { const z = zb + s.L * .45; for (let k = 0; k < 3; k++) { const o = noOL(M(g, torusGeo(.06 + k * .03, .005), k === 1 ? '#fff1b0' : acc, 0, 0, z, GLOW)); o.rotation.set(HP + (k - 1) * .4, (k - 1) * .3, 0); glowBall(g, .01, '#ffe490', cos(k * 2.1) * (.06 + k * .03), 0, z + sin(k * 2.1) * (.06 + k * .03) * .5); } },
  // a serpent's head over the guard, to one side, one glowing teal eye, red crystal fangs
  viper: (g, s, zb, C, acc) => { const h = ball(g, .04, C.core, .05, 0, zb - .005, 1); h.scale.set(1.5, .7, 1); px(h, 'scale'); glowBall(g, .013, acc, .075, .02, zb + .005); for (const x of [.03, .07]) { const c = cone(g, .008, .05, '#ffc8c8', x, 0, zb + .03, 4, GLOW); c.rotation.x = HP; } chain(g, [[-.02, 0, zb - .01], [-.06, 0, zb - .03], [-.07, 0, zb - .08]], .014, .006, C.core, 4); },
  // a broken death mask at the sai's guard, a crest of glass shards over it, broken on one side
  mask: (g, s, zb, C, acc) => { const m = noOL(ball(g, .034, '#e8e0d0', 0, .01, zb + .005, 1)); m.scale.set(1.1, .6, 1); for (const x of [-.012, .012]) noOL(box(g, .01, .01, .008, '#0a0a0a', x, .03, zb + .012)); for (const [x, a, L] of [[-.03, -.5, .07], [0, 0, .09], [.025, .45, .04]]) { const c = cone(g, .01, L, acc, x, .01, zb + .03 + L / 2, 4, GLOW); c.rotation.order = 'YXZ'; c.rotation.x = HP; c.rotation.y = a; } },
  // a sunburst of laurel-fire rays at the guard (glowing), fire etched up the spike
  laurelFire: (g, s, zb, C, acc) => { fan(g, [[-.012, 0], [.012, 0], [0, .15]], 4, .4, 1.45, [.02, 0, zb - .005], '#ffd060', GLOW); for (let i = 0; i < 4; i++) { const z = zb + s.L * (.12 + i * .17), x = s.w * .5 * (1 - i * .2); for (const k of [-1, 1]) seg(g, [k * x * .3, .018, z], [k * x * .8, .018, z + .035], .004, .003, acc, 3, GLOW); } },
  // the eclipse: a glowing ring round the crescent (the moon's corona), mirror facets split across the blade
  eclipse: (g, s, zb, C, acc) => { const R = s.L * .5, z = zb + R; const r = noOL(M(g, torusGeo(R * 1.12, .008), acc, 0, 0, z, GLOW)); r.rotation.x = HP; for (let i = 0; i < 5; i++) { const a = -PI * (.15 + i * .17); noOL(flat(pivot(g, cos(a) * R * .82, .016, z + sin(a) * R * .82), [[0, -.012], [.02, 0], [0, .012], [-.02, 0]], .006, i % 2 ? '#ffffff' : '#9ab8ff', GLOW)); } },
  // phoenix flame wings swept back from the guard, flame vents glowing down the kris
  phoenix: (g, s, zb, C, acc) => { fan(g, [[0, 0], [.045, -.04], [.04, -.14], [.07, -.24], [.012, -.12], [-.014, -.03]], 3, .9, 1.7, [.035, 0, zb], '#ff8a3a', GLOW); for (let i = 0; i < 5; i++) { const z = zb + s.L * (.12 + i * .15); seg(g, [-s.w * .3, .016, z], [s.w * .3, .016, z + .02], .004, .004, acc, 3, GLOW); } },
  // the last shadow: two more blades fanned from the push hilt's hub, gold veins lit in them, a green eye at the hub
  triad: (g, s, zb, C, acc) => { for (const k of [-1, 1]) { const p = pivot(g, k * .03, 0, zb - .01); p.rotation.y = k * .55; blade(p, D_BLADES.push({ L: s.L * .7, w: s.w * .6 }, 0), C.edge, C.core, { t: .018 + s.w * .05, inset: .008 }); } for (let i = 0; i < 3; i++) seg(g, [-s.w * .4 + i * s.w * .3, .02, zb + .02 + i * .03], [-s.w * .1 + i * s.w * .2, .02, zb + s.L * (.5 + i * .12)], .004, .003, '#ffd060', 3, GLOW); glowBall(g, .016, acc, 0, .03, zb - .01); },
};

// he: gender-neutral toward the player, mythic register; es: as a Spanish speaker would name it
export const NAMES = {
  'WPN-0133': { he: 'ניב הזעפרן', es: 'Colmillo de Azafrán' },
  'WPN-0134': { he: 'תחרת הירח', es: 'Encaje de Luna' },
  'WPN-0135': { he: 'טופר הגחלת', es: 'Garra de Brasa' },
  'WPN-0136': { he: 'נוקטורן הצפע', es: 'Nocturno de la Víbora' },
  'WPN-0137': { he: 'טופר הסטיקס', es: 'Garra del Estigia' },
  'WPN-0138': { he: 'מבשר חצות', es: 'Heraldo de la Medianoche' },
  'WPN-0139': { he: 'מפלת העורב', es: 'Perdición del Cuervo' },
  'WPN-0140': { he: 'חידת ניקס', es: 'Acertijo de Nix' },
  'WPN-0141': { he: 'ניב הליקוי', es: 'Colmillo del Eclipse' },
  'WPN-0142': { he: 'צלקת השכחה', es: 'Cicatriz del Olvido' },
  'WPN-0143': { he: 'הצל האחרון', es: 'La Sombra Final' },
};

const X = (k) => ORN[k];
export const SPECS = {
  // asymmetric hookblade; orchid-black crystal; three negative-space blade voids; green: a broad hookblade, three voids of the dark down it
  'WPN-0133': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .06, blade: 'hook', L: .32, w: .05, pommel: 'spike', pal: palx('orchidCrystal'), acc: ACC.green, extra: X('voids') },
  // fang-shaped punching dagger (as WPN-0122) -> told apart: a broad gilded fang, radiant wing facets fanned off the katar
  'WPN-0134': { kind: 'dagger', hilt: 'katar', guard: 'bar', gw: .06, blade: 'fang', L: .3, w: .064, pommel: 'wings', pal: palx('sunTitanium'), acc: ACC.red, extra: X('facets') },
  // claw gauntlet dagger (as WPN-0123) -> told apart: four claws fanned wide under a scallop-shell knuckle plate, pearl pins
  'WPN-0135': { kind: 'dagger', hilt: 'gauntlet', guard: 'none', blade: 'claws', L: .26, w: .03, pommel: 'shell', pal: palx('tidepearl', { edge: '#f4ecff', grip: '#4a3a5a' }), acc: ACC.violet, extra: X('shellClaws') },
  // twin-tooth crescent dirk (as WPN-0124) -> told apart: a deeper crescent, a hexagonal spiked collar for a guard
  'WPN-0136': { kind: 'dagger', hilt: 'wrap', guard: 'none', blade: 'twinTooth', L: .34, w: .048, curve: .45, pommel: 'knob', pal: palx('graniteIron', { guardL: '#d8b850' }), acc: ACC.gold, extra: X('collar') },
  // flat leaf-bladed dagger (as WPN-0125) -> told apart: a long iridium leaf in three glowing orbits
  'WPN-0137': { kind: 'dagger', hilt: 'wrap', guard: 'wing', gw: .06, blade: 'leaf', L: .32, w: .058, pommel: 'gem', pal: palx('starshard'), acc: ACC['black-gold'], extra: X('orbits') },
  // split-serpent double-edge (as WPN-0126) -> told apart: a long red crystal serpent blade, a viper's head at the guard with one teal eye
  'WPN-0138': { kind: 'dagger', hilt: 'wrap', guard: 'none', blade: 'serpent', L: .38, w: .046, pommel: 'spike', edgeGlow: true, pal: palx('nemesisCrystal'), acc: ACC.teal, extra: X('viper') },
  // forked sai blade (as WPN-0127) -> told apart: its prongs spread wide like a raven's wings, a broken death mask and glass crest at the guard
  'WPN-0139': { kind: 'dagger', hilt: 'sai', guard: 'sai', gw: .1, prong: .2, blade: 'sai', L: .4, w: .014, pommel: 'gem', pal: palx('underworldGlass', { edge: '#c8fff0' }), acc: ACC.prismatic, det: ['saiRod'], extra: X('mask') },
  // triangular shadow spike (as WPN-0128) -> told apart: a broad pale-gold spike, a sunburst of laurel fire at its foot, fire etched up it
  'WPN-0140': { kind: 'dagger', hilt: 'wrap', guard: 'none', blade: 'spike', L: .4, w: .068, pommel: 'gem', pal: palx('paleGold'), acc: ACC.amber, extra: X('laurelFire') },
  // eclipsed crescent cutter (as WPN-0129) -> told apart: a great crescent in a ring of light (the corona), mirror facets
  'WPN-0141': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .035, blade: 'eclipse', L: .34, w: .05, pommel: 'gem', edgeGlow: true, pal: palx('celestialDiamond'), acc: ACC.blue, extra: X('eclipse') },
  // kris-wave stiletto (as WPN-0130) -> told apart: a longer kris, phoenix flame wings swept back off the guard, flame vents down it
  'WPN-0142': { kind: 'dagger', hilt: 'wrap', guard: 'bar', gw: .04, blade: 'kris', L: .42, w: .036, pommel: 'gem', edgeGlow: true, pal: palx('phoenixBlue'), acc: ACC.cyan, extra: X('phoenix') },
  // bone grip push dagger (as WPN-0131) -> told apart: three blades fanned from the bone T, gold veins lit in the void-dark wood, a green eye
  'WPN-0143': { kind: 'dagger', hilt: 'push', boneGrip: true, guard: 'none', blade: 'push', L: .26, w: .05, pommel: 'eye', pal: palx('voidAmber'), acc: ACC.green, extra: X('triad') },
};

export const RECIPES = Object.fromEntries(Object.entries(SPECS).map(([id, s]) => [id, (g) => dagger(g, s)]));
