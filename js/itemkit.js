// Round 33 (GEAR, graphics stage 8): the item models (potions, keepsakes, trophies, materials, keys, coin and scrolls) in
// the look of the new V: rounder shapes (finer spheres and cylinders, no bare boxes), materials painted by weapons.js
// pxArms (4-6 tone ramps, cool violet shadow, warm light; the item roles liquid / pot / parch / coin / leaf), and the
// finishes: corks and wax seals, cords and knots, rivets and bands, stitched seams, glints. The world pickups
// (main.js) and the 48 px inventory icons (iconFor) both draw these. Upright, base at y = 0, 0.4-0.6 m tall
// (exaggerated so they read from above). They register in weapons.js ITEM_MODELS, ahead of the older ITEM_BUILD.
import { KIT, EXTRA_ICONS } from './weapons.js'; // (EXTRA_ICONS: dmg155, the drachma's picture on its coin)
import { GFX } from './render.js';
import { TIERS as POTION_TIERS, LINES as POTION_LINES, lighter, darker } from './potions.js';

const { THREE, box, tcyl, ball, cone, pivot, M, flat, seg, chain: chain0, noOL, plate, cyl0, crystal, torusGeo, cached, HP, PI, ITEM_MODELS, leafAt, inset } = KIT;
const glow = { basic: true, noShadow: true }, nS = { noShadow: true };
const px = (m, role) => { if (m.isMesh) m.userData.px = role; else m.traverse((o) => { if (o.isMesh) o.userData.px = role; }); return m; }; // (a group: every part of it)
const chain = (p, ...a) => { const q = pivot(p, 0, 0, 0); chain0(q, ...a); return q; }; // (a group, so px() can name its material)
const low = () => GFX.tier === 'low'; // (a weak device: the older, coarser spheres and cylinders)
const B = (p, r, c, x, y, z, o) => ball(p, r, c, x, y, z, low() || r < .04 ? 1 : 2, o); // a rounder ball
const C = (p, rt, rb, h, c, x, y, z, o) => tcyl(p, rt, rb, h, c, x, y, z, low() ? 8 : Math.max(rt, rb) < .04 ? 10 : 14, o); // a rounder cylinder
const ring = (p, r, t, c, x, y, z, rx = HP, o) => { const m = M(p, torusGeo(r, t), c, x, y, z, o); m.rotation.x = rx; m.castShadow = !(o && (o.noShadow || o.basic)); return m; };
const leaf = (p, x, y, z, ry, rz, len, c) => px(leafAt(p, x, y, z, ry, rz, len, c), 'leaf');
const GOLD = '#e8b840', GOLDL = '#ffe490', BRONZE = '#c08436', CORK = '#9a6a40', CORD = '#c8a66a', GLASS = '#d8ecee';
// a cork in a glass neck with a gold band and a tied cord
function neck(g, y, r, h, o = {}) {
  px(C(g, r, r * 1.15, h, o.glass || GLASS, 0, y + h / 2, 0), o.glassRole || 'band');
  ring(g, r * 1.12, .014, o.glass || GLASS, 0, y + h, 0); // the rolled lip
  px(C(g, r * .86, r * .78, .07, CORK, 0, y + h + .03, 0), 'wood');
  px(C(g, r * 1.2, r * 1.2, .026, o.band || GOLD, 0, y + h * .3, 0), 'band');
  if (o.cord !== false) { ring(g, r * 1.18, .009, CORD, 0, y + h * .62, 0, HP, nS); px(chain(g, [[r * 1.1, y + h * .62, .02], [r * 1.5, y + h * .4, .05], [r * 1.6, y + h * .1, .06]], .009, .007, CORD, 4, nS), 'cloth'); }
  return y + h + .065;
}
// a seal of wax pressed on: a lit rim, a stamp
function seal(p, x, y, z, r, col, ry = 0) { const q = pivot(p, x, y, z); q.rotation.y = ry; const s = cyl0(q, r, .03, col, 0, 0, 0, 'z'); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; noOL(B(q, r * .28, col, Math.cos(a) * r * .95, Math.sin(a) * r * .95, 0)); } return s; }
// a shape's outline
const ell = (rx, rz, n = 18, x0 = 0, z0 = 0) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.push([x0 + Math.cos(a) * rx, z0 + Math.sin(a) * rz]); } return o; };
const I = ITEM_MODELS;

// ------------------------------------------------------------------ potions
function flask(g, liquid, o = {}) {
  const b = px(B(g, .165, liquid, 0, .175, 0), 'liquid'); if (o.tall) b.scale.set(.82, 1.18, .82);
  px(C(g, .1, .12, .03, '#2a1c14', 0, .016, 0), 'wood'); // a turned foot ring under the round belly
  const top = neck(g, o.tall ? .335 : .3, .055, .1, o);
  noOL(B(g, .035, '#ffffff', -.07, .25, .12, glow)).scale.set(.6, 1.2, .4); // the glass's glint
  const lb = pivot(g, 0, .16, .155); lb.rotation.x = -.15; px(box(lb, .13, .09, .012, '#e8dcb8', 0, 0, 0), 'parch'); // the label
  return top;
}
// Roy 1.11: ten tiers of each (js/potions.js): the same flasks in the tier's own liquid; from tier 6 a gilded ring round the belly
const potionHp = (color, tier) => (g) => {
  const t = flask(g, color);
  const lb = pivot(g, 0, .16, .163); lb.rotation.x = -.15; // Asclepius' rod on the label: a staff and the serpent round it
  noOL(box(lb, .008, .07, .006, '#5a3a20', 0, 0, .006)); for (let i = 0; i < 3; i++) noOL(box(lb, .03, .009, .006, '#2a8a4a', 0, -.025 + i * .022, .009)).rotation.z = (i % 2 ? -.6 : .6);
  px(B(g, .032, tier === 1 ? '#a8141e' : darker(color, .3), 0, t + .005, 0), 'paint').scale.y = .55; // wax over the cork
  if (tier >= 6) px(C(g, .172, .172, .02, GOLD, 0, .09, 0), 'band');
};
const potionMp = (color, tier) => (g) => {
  const t = flask(g, color, { tall: true, band: GOLDL });
  for (const sx of [-1, 1]) { const w = pivot(g, sx * .13, .3, 0); w.scale.x = sx; w.rotation.z = -.25; const f = plate(w, [[0, 0], [.04, .02], [.1, .07], [.13, .14], [.09, .12], [.07, .09], [.04, .09], [0, .05]], .015, GOLDL, GOLD, .008); f.parent === w; for (const c of w.children) c.rotation.x = -HP; } // Hermes' little wings
  const st = crystal(g, [0, t - .01, 0], [0, 1, 0], .07, .03, tier === 1 ? '#9ad8ff' : lighter(color, .55), true); // a star-cut stopper
  if (tier >= 6) px(C(g, .15, .15, .02, GOLD, 0, .09, 0), 'band');
};
for (const T of POTION_TIERS) { I[T.hp.id] = potionHp(T.hp.color, T.tier); I[T.mp.id] = potionMp(T.mp.color, T.tier); }
// potions178: the new draughts (potions.js LINES): a health one Asclepius' flask, a mana or a combined one Hermes' winged one; the percentage line gilded
for (const X of POTION_LINES) I[X.id] = (X.kind === 'hp' ? potionHp : potionMp)(X.color, X.line === 'pct' ? 6 : X.tier);

// Roy 29.10: the EXP potion is yellow and shaped like a test tube: a narrow glass vial, round at the bottom, full of yellow
// light, corked and banded in gold, standing in a small turned-wood foot (a tube cannot stand by itself on the ground)
I.exp_potion = (g) => {
  px(C(g, .085, .1, .05, '#5a3a22', 0, .025, 0), 'wood'); px(C(g, .065, .065, .016, GOLD, 0, .056, 0), 'band'); // the foot and its gold rim
  const r = .052, y0 = .07, h = .34;
  px(B(g, r, '#ffd23a', 0, y0 + r, 0), 'liquid'); // the round bottom
  px(C(g, r, r, h * .78, '#ffd23a', 0, y0 + r + h * .39, 0), 'liquid'); // the yellow inside
  noOL(C(g, r * 1.12, r * 1.12, h * .22, GLASS, 0, y0 + r + h * .78 + h * .11, 0, { noShadow: true })); // the empty glass above it
  ring(g, r * 1.14, .012, GLASS, 0, y0 + r + h, 0); // the rolled lip
  px(C(g, r * .95, r * .85, .06, CORK, 0, y0 + r + h + .02, 0), 'wood');
  px(C(g, r * 1.2, r * 1.2, .022, GOLD, 0, y0 + r + h * .62, 0), 'band'); // a gold band round the tube
  noOL(B(g, .022, '#ffffff', -.03, y0 + r + h * .45, .04, glow)).scale.set(.5, 3.2, .4); // the glass's long glint
  for (const [x, y, z, k] of [[.012, .2, .03, 1], [-.015, .28, .02, .8], [.008, .34, -.02, .7]]) noOL(B(g, .01 * k, '#fff6c0', x, y, z, glow)); // bubbles of light
};

// ------------------------------------------------------------------ keepsakes and quest things
I.moly_herb = (g) => {
  px(B(g, .085, '#2a1e26', 0, .075, 0), 'wood').scale.set(1.05, 1.15, 1); // the black root
  for (let i = 0; i < 6; i++) { const a = i * 1.05; px(chain(g, [[Math.cos(a) * .05, .04, Math.sin(a) * .05], [Math.cos(a) * .1, .0, Math.sin(a) * .1], [Math.cos(a + .4) * .13, -.03, Math.sin(a + .4) * .13]], .014, .005, '#2a1e26', 4), 'wood'); }
  ring(g, .07, .012, '#b8322a', 0, .13, 0, HP, nS); // a red thread tied round it
  seg(g, [0, .14, 0], [0, .44, 0], .014, .01, '#4f7a34');
  for (let i = 0; i < 6; i++) leaf(g, 0, .16 + i * .045, 0, i * 2.4, 1.0, .13, i % 2 ? '#7aa84a' : '#5a8a3a');
  for (const [x, y, z, s] of [[0, .48, 0, 1], [.08, .42, .03, .8], [-.07, .43, -.04, .85]]) {
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; px(B(g, .03 * s, '#f6f4ee', x + Math.cos(a) * .03 * s, y, z + Math.sin(a) * .03 * s), 'linen').scale.y = .5; }
    noOL(B(g, .018 * s, '#ffd84a', x, y + .012, z, glow));
  }
};
I.lost_amphora = (g) => {
  px(B(g, .17, '#c46a34', 0, .27, 0), 'pot').scale.set(1, 1.3, 1);
  px(C(g, .03, .085, .09, '#c46a34', 0, .05, 0), 'pot'); px(C(g, .1, .1, .025, '#a85428', 0, .012, 0), 'band');
  px(C(g, .06, .08, .15, '#c46a34', 0, .5, 0), 'pot'); ring(g, .072, .02, '#a85428', 0, .585, 0);
  for (const sx of [-1, 1]) px(chain(g, [[sx * .05, .55, 0], [sx * .15, .55, 0], [sx * .17, .46, 0], [sx * .12, .38, 0]], .02, .018, '#a85428', 6), 'pot');
  px(C(g, .052, .05, .04, CORK, 0, .6, 0), 'wood');
  ring(g, .066, .009, CORD, 0, .47, 0, HP, nS); // a rope sling round the neck
};
I.bronze_key = (g) => {
  const k = pivot(g, 0, .04, 0); k.rotation.z = .28;
  ring(k, .09, .026, BRONZE, 0, .46, 0, 0); ring(k, .055, .012, '#f4cc7c', 0, .46, .02, 0, nS); // the bow, a lit inner rim
  noOL(B(k, .032, '#3ab89a', 0, .46, 0, { emissive: '#0a3a2a' }));
  px(seg(k, [0, .37, 0], [0, .04, 0], .024, .024, BRONZE, 10), 'band');
  for (const y of [.33, .3]) px(C(k, .034, .034, .02, '#f4cc7c', 0, y, 0), 'band');
  const bit = pivot(k, 0, .1, 0); const bp = plate(bit, [[0, -.07], [.13, -.07], [.13, -.03], [.09, -.03], [.09, .0], [.13, .0], [.13, .05], [0, .05]], .04, BRONZE, '#8a5a24', .012); for (const c of bit.children) c.rotation.x = -HP;
  for (const y of [.42, .36]) px(seg(k, [.0, y + .06, .03], [.04, y - .06, .06], .009, .007, '#b8322a', 4), 'cloth'); // a red ribbon through the bow
  for (let i = 0; i < 5; i++) noOL(B(k, .008, '#5aa08a', .014 * (i % 2 ? 1 : -1), .12 + i * .05, .02, nS)); // green verdigris
};
I.wolf_pelt = (g) => { // the pelt rolled and strapped, the head at one end, the brush at the other
  const r = pivot(g, 0, .12, 0); r.rotation.y = .35;
  const roll = px(C(r, .115, .115, .42, '#8a8a92', 0, 0, 0), 'fur'); roll.rotation.z = HP;
  for (const sx of [-1, 1]) { const e = px(cyl0(r, .1, .02, '#6a6a72', sx * .21, 0, 0, 'x'), 'fur'); }
  for (const x of [-.1, .1]) { const st = ring(r, .122, .016, '#4a3020', x, 0, 0, 0); st.rotation.y = HP; px(box(r, .03, .04, .03, BRONZE, x, .08, .09), 'band'); }
  const h = pivot(r, -.26, .04, .02);
  px(B(h, .1, '#8a8a92', 0, 0, 0), 'fur').scale.set(1, .85, 1.05);
  px(C(h, .035, .055, .1, '#9a9aa2', -.07, -.02, .03), 'fur').rotation.z = HP; noOL(B(h, .02, '#1a1418', -.125, -.01, .03));
  for (const sz of [-1, 1]) { px(cone(h, .035, .08, '#6a6a72', .02, .09, sz * .05, 5), 'fur'); noOL(box(h, .016, .016, .01, '#ffd84a', -.06, .03, .04 + sz * .03, glow)); }
  const tail = px(cone(r, .06, .2, '#9a9aa2', .3, -.02, .02, 7), 'fur'); tail.rotation.z = -HP - .3;
};
I.harpy_feather = (g) => {
  const f = pivot(g, 0, 0, 0); f.rotation.z = -.35;
  const vane = [[0, .06], [.07, .14], [.1, .3], [.08, .46], [.03, .58], [0, .62], [-.05, .5], [-.08, .34], [-.07, .18]];
  const vp = pivot(f, 0, 0, 0); const v = plate(vp, vane, .02, '#6a4aa0', '#3fc6c0', .02); px(v, 'feather'); vp.rotation.x = -HP;
  for (const [y, s] of [[.22, 1], [.32, -1], [.42, 1]]) { const n = box(f, .012, .006, .08, '#2a1a44', s * .03, y, .012, nS); n.rotation.z = s * .8; }
  px(seg(f, [0, 0, 0], [0, .6, 0], .014, .006, '#e8dcc0', 6), 'bone');
  px(cone(f, .03, .08, BRONZE, 0, .64, 0, 6), 'band');
  for (const y of [.03, .06]) px(C(f, .02, .02, .014, '#b8322a', 0, y, 0), 'cloth'); // a red quill binding
};
I.olive_branch = (g) => {
  const b = pivot(g, 0, .04, 0); b.rotation.z = .5;
  px(chain(b, [[0, 0, 0], [.02, .2, 0], [0, .4, .02], [.03, .55, 0]], .02, .009, '#6a4a2c', 6), 'wood');
  for (let i = 0; i < 9; i++) leaf(b, .01, .1 + i * .05, 0, i * 2.2, .9, .13, i % 2 ? '#93ad62' : '#6f8a3a');
  for (const [x, y, z, c] of [[.06, .26, .03, '#3a2a40'], [-.05, .38, .02, '#4a6a2a'], [.05, .46, -.02, '#3a2a40']]) { const o = px(B(b, .033, c, x, y, z), 'gem'); o.scale.y = 1.25; }
  for (const s of [-1, 1]) px(seg(b, [0, .04, 0], [s * .05, -.06, .03], .01, .008, '#e8dcb8', 4), 'cloth'); ring(b, .024, .009, '#e8dcb8', .004, .05, 0, HP, nS); // a white suppliant's fillet
};
I.sealed_letter = (g) => {
  const s = pivot(g, 0, .1, 0); s.rotation.y = .4;
  const r = px(C(s, .08, .08, .42, '#e8dcb8', 0, 0, 0), 'parch'); r.rotation.z = HP;
  for (const sx of [-1, 1]) { const e = px(cyl0(s, .083, .012, '#c8b890', sx * .21, 0, 0, 'x'), 'parch'); }
  const band = ring(s, .086, .014, '#7a1a20', 0, 0, 0, 0); band.rotation.y = HP;
  seal(s, 0, 0, .09, .05, '#c81e28');
  for (const sx of [-1, 1]) { const t = pivot(s, sx * .02, -.04, .085); t.rotation.z = sx * .35; px(box(t, .03, .12, .008, '#7a1a20', 0, -.06, 0), 'cloth'); }
};
I.fishing_net = (g) => {
  const d = px(B(g, .24, '#a08a5a', 0, .02, 0), 'linen'); d.scale.set(1, .55, 1);
  for (let i = 0; i < 6; i++) { const r = M(g, torusGeo(.238, .007, PI), '#5a4a30', 0, .02, 0, nS); r.rotation.set(0, i * PI / 6, 0); r.scale.y = .58; }
  for (const y of [.06, .12]) ring(g, .22 - y * .6, .007, '#5a4a30', 0, y, 0, HP, nS);
  for (let i = 0; i < 6; i++) { const a = i * 1.05; px(C(g, .035, .035, .05, '#e8823a', Math.cos(a) * .22, .05, Math.sin(a) * .22), 'wood').rotation.z = HP; } // cork floats
  ring(g, .08, .02, CORD, .2, .06, .14); ring(g, .06, .018, CORD, .2, .09, .14);
  for (const [x, z] of [[-.04, .12], [.07, -.08]]) { const t = pivot(g, x, .14, z); t.rotation.y = x * 9; noOL(box(t, .006, .07, .05, '#2a1e14', 0, 0, 0)); } // the torn holes' frayed ends
};
I.honey_jar = (g) => {
  px(C(g, .13, .11, .24, '#b8723a', 0, .13, 0), 'pot'); px(B(g, .13, '#b8723a', 0, .25, 0), 'pot').scale.y = .4;
  px(C(g, .085, .1, .05, '#b8723a', 0, .31, 0), 'pot');
  const cl = px(B(g, .115, '#e8dcb8', 0, .345, 0), 'linen'); cl.scale.y = .42; // a cloth tied over the mouth
  ring(g, .09, .012, '#8a3a20', 0, .325, 0, HP); for (const s of [-1, 1]) px(seg(g, [.08, .32, .03 * s], [.12, .24, .05 * s], .008, .006, '#8a3a20', 4), 'cloth');
  for (const [x, y, h] of [[.1, .3, .12], [-.04, .3, .16]]) { const d = noOL(C(g, .016, .02, h, '#ffb52e', x, y - h / 2, .1, { emissive: '#7a4a00' })); noOL(B(g, .024, '#ffc84a', x, y - h, .1, { emissive: '#7a4a00' })); }
  const bee = pivot(g, .19, .4, .06); px(B(bee, .03, '#ffd030', 0, 0, 0), 'paint').scale.x = 1.3; for (const x of [-.01, .012]) noOL(C(bee, .031, .031, .008, '#1a1410', x, 0, 0)).rotation.z = HP;
  for (const s of [-1, 1]) { const w = noOL(B(bee, .022, '#e8f4ff', 0, .025, s * .015, glow)); w.scale.set(.6, .3, 1); }
};
I.lyre_string = (g) => {
  const s = px(B(g, .14, '#7a4a28', 0, .14, 0), 'shell'); s.scale.set(1, .9, .55); // a tortoiseshell sound box
  for (const sx of [-1, 1]) px(chain(g, [[sx * .08, .2, 0], [sx * .16, .36, 0], [sx * .13, .5, 0], [sx * .17, .58, 0]], .024, .014, '#efe4c8', 6), 'bone'); // horn arms
  px(seg(g, [-.18, .52, 0], [.18, .52, 0], .017, .017, '#6a3a20', 8), 'wood');
  for (const sx of [-1, 1]) px(B(g, .022, GOLD, sx * .19, .52, 0), 'band');
  px(box(g, .14, .02, .03, '#5a3a20', 0, .17, .07), 'wood'); // the bridge
  for (let i = 0; i < 5; i++) { const x = -.06 + i * .03; seg(g, [x, .17, .085], [x, .52, .02], .004, .004, i === 2 ? '#ffe066' : '#e8e0d0', 3, i === 2 ? glow : nS); }
  noOL(B(g, .028, '#ffe066', 0, .52, .03, glow));
};
I.broken_statuette = (g) => {
  px(C(g, .15, .16, .07, '#d8d0c2', 0, .035, 0), 'stone'); px(C(g, .155, .155, .015, '#c8bfb0', 0, .075, 0), 'band'); // a round plinth
  for (const sx of [-1, 1]) px(seg(g, [sx * .05, .08, 0], [sx * .055, .3, 0], .04, .036, '#ece6da', 8), 'stone');
  const t = px(C(g, .1, .08, .24, '#ece6da', 0, .42, 0), 'stone'); t.scale.z = .7;
  for (let i = 0; i < 5; i++) { const f = px(C(g, .016, .02, .2, '#e2dacd', -.06 + i * .03, .2, .07), 'stone'); } // the chiton's folds
  px(C(g, .11, .1, .1, '#e2dacd', 0, .3, 0), 'stone');
  for (const sx of [-1, 1]) px(B(g, .05, '#ece6da', sx * .1, .52, 0), 'stone');
  px(seg(g, [-.12, .52, 0], [-.15, .38, .03], .032, .028, '#ece6da', 8), 'stone');
  px(C(g, .04, .05, .05, '#ece6da', 0, .56, 0), 'stone'); px(cyl0(g, .04, .01, '#a8a090', 0, .585, 0, 'y'), 'stone'); // the broken neck
  px(B(g, .07, '#ece6da', -.2, .045, .1), 'stone').scale.set(1, .6, 1); // a broken-off piece at its foot
};
I.sacred_lamp = (g) => {
  const L = pivot(g, 0, 0, 0); L.rotation.y = -HP;
  px(C(L, .1, .12, .04, '#9a4420', 0, .02, 0), 'band');
  px(B(L, .2, '#c4622e', 0, .12, 0), 'pot').scale.set(1, .45, .85);
  ring(L, .17, .014, '#1e1410', 0, .16, 0, HP, nS); noOL(cyl0(L, .075, .02, '#1e1410', 0, .2, 0, 'y'));
  const n = px(C(L, .05, .075, .22, '#c4622e', 0, .13, .2), 'pot'); n.rotation.x = HP;
  noOL(cyl0(L, .035, .02, '#120a08', 0, .17, .3, 'y'));
  ring(L, .06, .022, '#c4622e', 0, .17, -.19, 0).rotation.y = HP;
  for (const [r, hh, c, y] of [[.055, .22, '#ff6a1a', .28], [.036, .15, '#ffb03a', .26], [.02, .09, '#fff0a0', .235]]) cone(L, r, hh, c, 0, y, .3, 8, glow);
};
I.fleece_thread = (g) => {
  const y0 = .17;
  const b = px(M(g, cached('yarn2', () => new THREE.IcosahedronGeometry(.16, 2)), '#f2b830', 0, y0, 0, { emissive: '#4a3000' }), 'fur'); b.castShadow = true;
  for (const [rx, ry] of [[.3, 0], [1.2, .6], [.6, 1.7], [1.9, 2.4], [0, 1.1]]) { const t = noOL(M(g, torusGeo(.158, .012), '#ffe680', 0, y0, 0, { emissive: '#6a5000' })); t.rotation.set(rx, ry, 0); }
  chain(g, [[.12, y0 - .08, .08], [.22, .04, .12], [.32, .03, .06], [.4, .04, .14]], .014, .01, '#ffe680', 4, glow);
};
I.shepherd_flute = (g) => {
  const p = pivot(g, 0, .02, 0); p.rotation.set(0, .35, -.1);
  for (let i = 0; i < 7; i++) { const h = .5 - i * .05, x = -.18 + i * .06; px(cyl0(p, .025, h, i % 2 ? '#e2c47a' : '#c8a456', x, h / 2, 0, 'y'), 'wood'); noOL(cyl0(p, .014, .012, '#2a1a0c', x, h + .001, 0, 'y')); }
  for (const [y, w, x] of [[.1, .44, 0], [.24, .32, -.06]]) { const b = px(C(p, .032, .032, w, '#7a2a1a', x, y, 0), 'cloth'); b.rotation.z = HP; b.scale.z = 1.25; }
  px(seg(p, [.2, .1, 0], [.26, -.02, .02], .008, .008, CORD, 4), 'cloth'); px(B(p, .02, BRONZE, .26, -.03, .02), 'band'); // a cord with a bell
};
I.charon_obol = (g) => {
  const c = pivot(g, 0, .2, 0); c.rotation.set(-.1, .55, 0);
  cyl0(c, .2, .045, '#cfd2c6', 0, 0, 0, 'z').castShadow = true;
  noOL(cyl0(c, .165, .052, '#80857c', 0, 0, 0, 'z'));
  const sk = noOL(B(c, .085, '#ecebe0', 0, .025, .03)); sk.scale.z = .35;
  noOL(C(c, .045, .035, .05, '#ecebe0', 0, -.05, .028)).rotation.x = HP;
  for (const sx of [-1, 1]) noOL(B(c, .022, '#5affc8', sx * .033, .03, .058, glow));
  for (let i = 0; i < 3; i++) noOL(box(c, .01, .03, .02, '#5a5e56', -.02 + i * .02, -.06, .052, nS));
  for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; noOL(B(c, .008, '#5a5e56', Math.cos(a) * .182, Math.sin(a) * .182, .026, nS)); } // a ring of dots round the face
};
I.fate_thread = (g) => {
  px(seg(g, [0, 0, 0], [0, .58, 0], .02, .014, '#8a6640', 8), 'wood');
  px(cyl0(g, .12, .035, '#6a4a2c', 0, .07, 0, 'y'), 'stone'); // the whorl
  const sp = B(g, .13, '#e8f0ff', 0, .3, 0, glow); sp.scale.y = 1.25;
  for (let i = 0; i < 4; i++) noOL(C(g, .12 - Math.abs(i - 1.5) * .025, .12 - Math.abs(i - 1.5) * .025, .014, '#8fa8e0', 0, .21 + i * .06, 0));
  chain(g, [[.12, .34, 0], [.2, .3, .05], [.25, .18, .12], [.2, .08, .2]], .01, .01, '#ffffff', 4, glow);
  px(B(g, .022, GOLD, 0, .59, 0), 'band');
};
I.gaze_stone = (g) => {
  ring(g, .14, .028, BRONZE, 0, .16, 0);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + .4; px(seg(g, [Math.cos(a) * .13, .16, Math.sin(a) * .13], [Math.cos(a) * .08, .3, Math.sin(a) * .08], .014, .01, BRONZE, 5), 'band'); } // the claws that hold it
  px(cone(g, .03, .08, BRONZE, .16, .16, 0, 6), 'band').rotation.z = -HP;
  for (const sx of [-1, 1]) noOL(box(g, .014, .014, .014, '#ffe14a', .18, .18, sx * .015, glow));
  const gem = M(g, cached('octa2', () => new THREE.OctahedronGeometry(1, 1)), '#2a9a5a', 0, .27, 0, { emissive: '#0a3a1a' }); gem.scale.set(.13, .17, .13); gem.castShadow = true;
  noOL(B(g, .07, '#7affa8', 0, .29, .04, glow)).scale.set(.8, 1.2, .5);
};
I.rain_ring = (g) => {
  const r = ring(g, .13, .03, GOLD, 0, .16, 0, 0, { emissive: '#3a2a00' }); r.rotation.y = .5; px(r, 'band');
  const r2 = ring(g, .13, .012, GOLDL, 0, .16, 0, 0, nS); r2.rotation.y = .5; r2.scale.setScalar(1.02);
  px(cyl0(g, .07, .035, '#a8781e', 0, .29, 0, 'y'), 'band');
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; px(cone(g, .012, .04, GOLD, Math.cos(a) * .06, .32, Math.sin(a) * .06, 4), 'band'); } // the bezel's claws
  const s = M(g, cached('octa2', () => new THREE.OctahedronGeometry(1, 1)), '#34d1bf', 0, .32, 0, { emissive: '#0a4a40' }); s.scale.set(.058, .045, .058);
};
I.golden_apple = (g) => {
  const a = px(B(g, .17, '#f2c040', 0, .18, 0, { emissive: '#4a3000' }), 'paint'); a.scale.set(1.04, .9, 1.04); a.castShadow = true;
  noOL(B(g, .05, '#c8901e', 0, .325, 0)).scale.y = .3; // the dimple round the stalk
  noOL(B(g, .04, '#fff6c0', -.08, .25, .12, glow)).scale.set(.7, 1, .4);
  px(seg(g, [0, .31, 0], [.02, .4, 0], .014, .01, '#5a3a20', 5), 'wood');
  leaf(g, .03, .38, 0, .4, .9, .14, '#5aa03a');
};
I.boar_tusk = (g) => {
  for (const sx of [-1, 1]) px(chain(g, [[sx * .05, .06, 0], [sx * .12, .14, .03], [sx * .15, .28, .04], [sx * .1, .42, .02], [sx * .04, .48, 0]], .045, .008, '#efe6cc', 8), 'bone');
  px(seg(g, [-.07, .06, 0], [.07, .06, 0], .024, .024, '#5a3a20', 8), 'leather');
  for (const x of [-.04, .04]) ring(g, .03, .008, CORD, x, .06, 0, 0).rotation.y = HP;
  px(B(g, .03, BRONZE, 0, .06, .025), 'band');
};
I.serpent_scale = (g) => {
  const s = pivot(g, 0, .02, 0); s.rotation.y = .3;
  const pts = [[0, -.02], [.14, .1], [.17, .26], [.1, .42], [0, .48], [-.1, .42], [-.17, .26], [-.14, .1]];
  const q = pivot(s, 0, 0, 0); q.rotation.x = -HP + .25;
  px(plate(q, pts, .03, '#2f9a6a', '#bff0a0', .025), 'shell');
  noOL(flat(q, inset(pts, .07), .05, '#5adaa0', glow)).scale.set(.6, 1, .6);
};
I.minotaur_horn = (g) => {
  px(chain(g, [[-.14, .06, 0], [-.04, .12, 0], [.06, .22, .02], [.1, .36, .04], [.06, .5, .04]], .07, .012, '#e8dcc0', 10), 'bone');
  for (let i = 0; i < 4; i++) { const t = .2 + i * .18; noOL(ring(g, .066 - i * .012, .006, '#b8a888', -.14 + t * .26, .06 + t * .22, .01, 0)).rotation.y = HP - .6; } // growth ridges
  px(chain(g, [[.08, .42, .04], [.06, .5, .04]], .03, .012, '#3a2a20', 6), 'bone');
  const cap = px(cyl0(g, .08, .07, BRONZE, -.13, .065, 0, 'x'), 'band');
  px(seg(g, [-.17, .065, 0], [-.22, -.02, .03], .008, .008, CORD, 4), 'cloth');
};

// ------------------------------------------------------------------ side-quest errands (these had no model of their own)
I.garum_jar = (g) => { // a small amphoriskos of fish sauce, a fish painted on it, corked and roped
  px(B(g, .14, '#b8532e', 0, .2, 0), 'pot').scale.set(1, 1.2, 1);
  px(cone(g, .07, .1, '#b8532e', 0, .05, 0, 14), 'pot').rotation.x = PI;
  px(C(g, .05, .07, .12, '#b8532e', 0, .37, 0), 'pot'); ring(g, .058, .016, '#8a3a20', 0, .43, 0);
  px(C(g, .046, .042, .05, CORK, 0, .45, 0), 'wood');
  for (const sx of [-1, 1]) px(chain(g, [[sx * .045, .4, 0], [sx * .11, .39, 0], [sx * .12, .3, 0]], .016, .014, '#8a3a20', 5), 'pot');
  const f = pivot(g, 0, .21, .145); px(flat(f, [[-.07, 0], [-.02, .03], [.04, .02], [.07, .045], [.065, 0], [.07, -.045], [.04, -.02], [-.02, -.03]], .01, '#1e1418'), 'paint').rotation.x = -HP; // the fish
  ring(g, .06, .008, CORD, 0, .36, 0, HP, nS);
};
I.rose_oil = (g) => { // an alabastron of rose perfume: a slim pink bottle, a gold stopper, a rosebud tied on
  px(C(g, .065, .075, .26, '#e86a9a', 0, .17, 0), 'liquid'); px(B(g, .075, '#e86a9a', 0, .04, 0), 'liquid').scale.y = .6;
  const t = neck(g, .3, .036, .06, { glass: '#f4c8d8', band: GOLD, cord: false });
  px(B(g, .04, GOLD, 0, t - .01, 0), 'band').scale.y = .8; px(cone(g, .015, .04, GOLDL, 0, t + .03, 0, 6), 'band');
  ring(g, .045, .008, '#c8204a', 0, .34, 0, HP, nS);
  const bud = pivot(g, .06, .3, .05); bud.rotation.z = -.5;
  px(seg(bud, [0, 0, 0], [.04, -.12, .02], .006, .005, '#4a7a34', 4), 'wood'); px(B(bud, .028, '#d81e5a', .045, -.14, .02), 'cloth').scale.y = 1.3; leaf(bud, .02, -.07, .02, 1.2, .8, .05, '#5a8a3a');
  noOL(B(g, .02, '#ffffff', -.04, .22, .06, glow)).scale.set(.6, 1.6, .4);
};
I.spring_water = (g) => { // a clear flask of sacred spring water, a laurel sprig tied at the neck, a drop on its side
  const t = flask(g, '#7fd0ff');
  px(B(g, .03, '#e8dcb8', 0, t - .01, 0), 'linen').scale.y = .5;
  for (let i = 0; i < 3; i++) leaf(g, .05, .36 + i * .02, .02, .6 + i * .9, .9, .08, '#5a8a3a');
  noOL(B(g, .022, '#bff0ff', .15, .12, .07, glow)).scale.y = 1.4; noOL(cone(g, .015, .03, '#bff0ff', .15, .155, .07, 6, glow));
};
I.mastic_resin = (g) => { // a linen pouch of mastic tears from Chios, open at the top, a few tears spilled on a leaf
  const p = px(B(g, .15, '#d8cfb0', 0, .14, 0), 'linen'); p.scale.set(1.08, .95, 1);
  px(C(g, .07, .1, .08, '#d8cfb0', 0, .3, 0), 'linen'); ring(g, .075, .011, '#8a5a34', 0, .28, 0, HP);
  for (let i = 0; i < 8; i++) { const a = i * .785; const f = px(cone(g, .02, .045, '#c8bf9c', Math.cos(a) * .075, .35, Math.sin(a) * .075, 5), 'linen'); f.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); } // the gathered mouth, its frill turned out
  for (const [x, y, z, s] of [[0, .34, 0, 1], [.03, .33, .03, .8], [-.03, .335, -.02, .9], [.2, .03, .12, 1], [.25, .025, .06, .8], [.16, .02, .18, .7]]) {
    const t = M(g, cached('octa1', () => new THREE.OctahedronGeometry(1, 0)), '#ece49a', x, y, z, { emissive: '#4a4010' }); t.scale.set(.026 * s, .036 * s, .026 * s); t.castShadow = true; px(t, 'gem');
  }
  leaf(g, .2, .01, .12, .8, -HP + .05, .2, '#6f8a3a');
};
I.wine_skin = (g) => { // a goatskin of Dionysus' wine: the bulging bag, the tied neck, a wooden stopper, a purple drop
  const b = px(B(g, .18, '#6a3a2a', 0, .17, 0), 'leather'); b.scale.set(1.15, .9, .85);
  for (const [x, z] of [[-.17, .06], [.17, .06]]) { const l = px(cone(g, .045, .1, '#6a3a2a', x, .1, z, 7), 'leather'); l.rotation.z = x > 0 ? -1.9 : 1.9; ring(g, .03, .007, CORD, x * 1.18, .06, z, 0).rotation.y = HP; } // the tied legs
  const n = px(C(g, .05, .07, .14, '#6a3a2a', .02, .34, 0), 'leather'); n.rotation.z = -.25;
  ring(g, .058, .012, CORD, .035, .37, 0, HP - .25); px(C(g, .04, .036, .06, CORK, .05, .42, 0), 'wood');
  px(seg(g, [-.16, .2, -.04], [.0, .32, -.08], .009, .009, '#3a2418', 4), 'leather'); // the strap
  noOL(B(g, .022, '#8a2a6a', .1, .05, .14, { emissive: '#2a0820' })).scale.y = 1.3;
  for (let i = 0; i < 6; i++) noOL(B(g, .008, '#b88a6a', -.12 + i * .045, .17 + Math.sin(i) * .01, .155, nS)); // the stitched seam
};

// ------------------------------------------------------------------ what the hunt brings home
I.wool = (g) => {
  for (const [x, y, z, r] of [[0, .12, 0, .14], [.1, .1, .05, .1], [-.09, .1, -.03, .11], [.02, .22, .01, .1], [-.05, .2, .06, .07]]) px(B(g, r, '#f2eee4', x, y, z), 'fur');
  ring(g, .135, .011, '#b8945a', 0, .13, 0, HP + .2); // a twine round the bundle
};
I.goat_horn = (g) => {
  const pts = []; for (let i = 0; i <= 8; i++) { const a = i * .42; pts.push([Math.sin(a) * .11, .05 + i * .055, Math.cos(a) * .07 - .07]); }
  px(chain(g, pts, .07, .014, '#d8c8a8', 10), 'bone');
  for (let i = 1; i < 7; i++) { const p = pts[i], r = .07 - (.056 * i / 8); noOL(ring(g, r + .004, .006, '#a8987a', p[0], p[1], p[2], HP - .3)); } // ridges
  px(chain(g, pts.slice(6), .03, .014, '#4a3a2a', 8), 'bone');
};
I.deer_hide = (g) => { // a folded hide, its dappled back up, tied with thongs
  const h = pivot(g, 0, .02, 0); h.rotation.y = .4;
  const sh = [[-.22, -.12], [-.16, -.17], [.0, -.15], [.16, -.17], [.23, -.1], [.2, .05], [.24, .15], [.1, .17], [-.06, .15], [-.22, .17], [-.2, .03]];
  for (let i = 0; i < 2; i++) { const q = pivot(h, 0, .015 + i * .04, 0); const f = px(flat(q, i ? inset(sh, .02) : sh, .04, i ? '#b8864e' : '#a8763e'), 'leather'); f.castShadow = true; }
  for (const [x, z] of [[-.1, -.06], [.06, .08], [.12, -.06], [-.05, .09], [0, -.01]]) noOL(B(h, .022, '#f0e0c0', x, .08, z)).scale.y = .25;
  for (const x of [-.09, .09]) { const t = ring(h, .07, .008, '#5a3a20', x, .06, 0, 0); t.rotation.y = HP; t.scale.set(1, .5, 2.6); }
};
I.raw_meat = (g) => {
  const m = px(B(g, .13, '#c0484a', 0, .1, 0), 'stone'); m.scale.set(1.3, .7, 1);
  const f = noOL(B(g, .133, '#f2e6d8', -.01, .1, 0)); f.scale.set(1.32, .5, 1.02); // the fat rind
  px(B(g, .065, '#f2e6d8', .16, .1, 0), 'bone').scale.set(1, .9, .8); px(C(g, .024, .024, .14, '#f2e6d8', .22, .1, 0), 'bone').rotation.z = HP;
  for (const z of [-.025, .025]) px(B(g, .03, '#f2e6d8', .29, .1, z), 'bone');
};
I.canned_meat = (g) => {
  px(C(g, .085, .085, .17, '#b8b0a0', 0, .085, 0), 'band'); px(C(g, .088, .088, .07, '#c0484a', 0, .085, 0), 'paint');
  for (const y of [.003, .168]) ring(g, .085, .008, '#d8d2c4', 0, y, 0);
  for (const y of [.055, .115]) ring(g, .088, .004, '#e8b840', 0, y, 0, HP, nS);
  const k = pivot(g, .03, .175, .02); k.rotation.y = .6; px(box(k, .1, .008, .018, '#d8d2c4', .04, 0, 0), 'band'); ring(k, .015, .004, '#d8d2c4', .1, 0, 0); // the key to open it
};

// ------------------------------------------------------------------ coin, maps, scrolls, relics
// dmg155 (Roy 13.11: "DRACHMAS - the LOOT that drops does not look like our icon"): ONE coin with the icon's own picture
// (weapons.js EXTRA_ICONS.drachma) on both faces and a dark-gold rim, stood on its edge and leaning back a little so its face
// reads from above while the drop turns (entities.js Loot). Unlit (the icon's own colours, as in the satchel); one geometry and
// one set of materials for every coin on the ground. (Was: a little heap of six flat silver coins.)
const COIN_R = .2, COIN_T = .04, COIN_RIM = '#8a5a12';
let COIN = null;
function coinParts() {
  if (COIN) return COIN;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const x = cv.getContext('2d'); x.fillStyle = COIN_RIM; x.beginPath(); x.arc(32, 32, 32, 0, PI * 2); x.fill(); // (under the picture: no hole where the icon is clear)
  const img = new Image(); img.onload = () => { x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 64, 64); tex.needsUpdate = true; }; img.src = EXTRA_ICONS.drachma();
  const face = new THREE.MeshBasicMaterial({ map: tex }), // (no colour space: render.js runs with colour management off, so the icon's pixels show as they are)
    rim = new THREE.MeshBasicMaterial({ color: COIN_RIM });
  return (COIN = { geo: new THREE.CylinderGeometry(COIN_R, COIN_R, COIN_T, 24), mats: [rim, face, face] }); // (the cylinder's groups: side, top, bottom)
}
I.drachma = (g) => {
  const P = coinParts(), c = new THREE.Mesh(P.geo, P.mats);
  c.position.y = COIN_R + .01; c.rotation.x = PI / 2 - .35; // (stood up, face to +z, its top leaning back 20 degrees)
  c.castShadow = true; c.userData.shared = true; g.add(c);
};
I.treasure_map = (g) => {
  const r = pivot(g, 0, .07, 0); r.rotation.set(0, .5, PI / 2);
  px(cyl0(r, .07, .4, '#d8b878', 0, .02, 0, 'y'), 'parch').castShadow = true;
  const sh = pivot(r, 0, -.08, .05); sh.rotation.x = .1; const fl = px(box(sh, .02, .26, .2, '#e0c488', -.06, 0, .08), 'parch'); // the unrolled flap
  for (const s of [-1, 1]) noOL(box(sh, .006, .07, .014, '#b8322a', -.05, .02, .1)).rotation.x = s * .8; // the X
  for (let i = 0; i < 5; i++) noOL(box(sh, .006, .012, .012, '#5a3a20', -.05, -.08 + i * .03, .04 + (i % 2) * .03)); // the dotted way
  ring(r, .074, .01, '#8a3a2a', 0, .1, 0, HP); ring(r, .074, .01, '#8a3a2a', 0, -.06, 0, HP);
  seal(g, .03, .145, .03, .035, '#b8322a', .5);
};
I.lore_scroll = (g) => {
  const r = pivot(g, 0, .08, 0); r.rotation.set(0, -.4, PI / 2);
  px(cyl0(r, .06, .34, '#efe4c8', 0, 0, 0, 'y'), 'parch').castShadow = true;
  for (const sy of [-1, 1]) { px(cyl0(r, .022, .1, '#6a4428', 0, sy * .21, 0, 'y'), 'wood'); px(B(r, .034, GOLD, 0, sy * .27, 0), 'band'); }
  ring(r, .063, .01, '#2f5a8a', 0, 0, 0, HP); seal(r, 0, 0, .065, .028, '#c81e28');
  for (const s of [-1, 1]) px(seg(r, [0, 0, .06], [.08, s * .03, .1], .008, .006, '#2f5a8a', 4), 'cloth');
};
I.relic = (g) => { // a little golden idol on a glowing gem, in a claw of gold
  const gem = M(g, cached('octa2', () => new THREE.OctahedronGeometry(1, 1)), '#3ad0c0', 0, .15, 0, { emissive: '#0a5a50' }); gem.scale.set(.12, .14, .12); gem.castShadow = true;
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + .3; px(seg(g, [Math.cos(a) * .05, .02, Math.sin(a) * .05], [Math.cos(a) * .1, .17, Math.sin(a) * .1], .016, .01, GOLD, 5), 'band'); }
  px(C(g, .08, .1, .03, '#a8781e', 0, .015, 0), 'band');
  const f = pivot(g, 0, .28, 0); // the idol: robed, arms raised
  px(C(f, .05, .08, .14, GOLD, 0, 0, 0), 'band'); px(B(f, .05, '#e8c050', 0, .1, 0), 'band'); px(B(f, .052, '#c8901e', 0, .12, -.01), 'band').scale.set(1, .6, 1);
  for (const sx of [-1, 1]) px(seg(f, [sx * .04, .04, 0], [sx * .1, .14, 0], .016, .012, GOLD, 5), 'band');
  noOL(B(g, .03, '#bffff4', .04, .2, .08, glow));
};

// ------------------------------------------------------------------ the island's three keys (isle.js; its own altar copy keeps its builder)
I.key_wind = (g) => { // a goatskin bag knotted shut, the north wind still whispering inside
  const b = px(B(g, .19, '#b89a70', 0, .2, 0), 'leather'); b.scale.set(1, 1.12, .88);
  px(C(g, .05, .085, .12, '#b89a70', 0, .42, 0), 'leather');
  for (const [r, rx, ry] of [[.07, 0, .6], [.06, 1.2, 0]]) { const t = ring(g, r, .022, '#d8c8a0', 0, .5, 0, rx); t.rotation.y = ry; px(t, 'cloth'); }
  noOL(B(g, .045, '#eafcff', 0, .5, .03, glow));
  for (const [x, y] of [[.2, .45], [.26, .38], [.23, .3]]) { const w = noOL(ring(g, .03, .004, '#eafcff', x, y, .05, 0, glow)); w.scale.y = .5; } // wisps of wind
  for (let i = 0; i < 7; i++) noOL(B(g, .008, '#7a5a3a', -.15 + i * .05, .2 + Math.sin(i) * .02, .16, nS)); // stitches
};
I.key_tide = (g) => {
  const k = pivot(g, 0, .05, 0); k.rotation.z = .5;
  px(C(k, .03, .03, .5, '#4f8a76', 0, .3, 0), 'band'); ring(k, .1, .03, '#4f8a76', 0, .6, 0, 0); ring(k, .06, .012, '#7fc8b0', 0, .6, .02, 0, nS);
  const bit = pivot(k, 0, .14, 0); plate(bit, [[0, -.07], [.12, -.07], [.12, -.02], [.08, -.02], [.08, .02], [.12, .02], [.12, .06], [0, .06]], .04, '#4f8a76', '#2f6a56', .012); for (const c of bit.children) c.rotation.x = -HP;
  for (const sx of [-1, 0, 1]) cone(k, .025, .1, '#7fffe0', sx * .06, .72, 0, 6, glow);
  for (let i = 0; i < 4; i++) noOL(B(k, .014, '#bff0ff', .03 * (i % 2 ? 1 : -1), .2 + i * .1, .03, glow)); // it is always a little wet
};
I.key_memory = (g) => {
  const e = pivot(g, 0, .25, 0); e.rotation.y = .5;
  const o = M(e, torusGeo(.14, .055, Math.PI * 1.4), '#c6cdc8', 0, 0, 0); o.rotation.z = -.9; o.castShadow = true; px(o, 'stone');
  px(B(e, .07, '#c6cdc8', .02, -.04, 0), 'stone'); px(C(e, .03, .04, .2, '#c6cdc8', -.02, -.2, 0), 'stone');
  noOL(B(e, .04, '#7ff7e8', .03, -.02, .05, glow));
  px(C(e, .06, .07, .03, '#8a9a94', -.02, -.31, 0), 'stone');
};
