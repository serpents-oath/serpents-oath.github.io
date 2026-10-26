// v31b (Roy: "in the wings' slot, capes, for the lower levels"): the three capes' models (catalog.js CAPES). Each hangs
// from a mount across the top of her back (models.js capeRig: a cloth slab laid over hinged columns, moved by physics
// when worn), with a rolled collar, cords over the shoulders to clasps on the chest (models.js capeCords measures them
// on whoever wears it), and its own painted cloth: a pixel-art texture (pxart.js kit: 6-tone ramps, folds, hems, a woven
// key) for the outer face, a darker lining and a hem rim. Rarity (R()): EPIC adds a contrasting border and finer clasps,
// LEGENDARY gold embroidery that glows and a few motes. Registered in weapons.js GEAR_BUILD under the base ids.
import { KIT } from './weapons.js';
import { R, glowBall, motes } from './gearkit.js';
import { capeRig, capeCordPath, placeCord } from './models.js';
import { PXART, ramp, paTex, paFolds, paHem, paBand } from './pxart.js';
import { toonRamp } from './render.js';

const { THREE, tcyl, ball, cone, pivot, noOL, px, GEAR_BUILD, HP, PI } = KIT;
const nS = { noShadow: true };
// the cloth's three materials: the outer face painted by paint(c, Q, g) on the colour's ramp, the lining, the hem rim
function clothMats(key, hex, lining, rim, paint, W = 48, H = 112) {
  const g = R();
  if (!PXART) return [hex, lining, rim].map((c) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp() }));
  const outer = paTex(`cape:${key}:${g}`, W, H, (c) => paint(c, ramp(hex, 6), g));
  const inner = paTex(`capeIn:${key}`, 24, 56, (c) => { const Q = ramp(lining, 6); c.R(0, 0, c.W, c.H, Q[3]); paFolds(c, Q, { n: 4, fan: .5 }); c.R(0, c.H - 2, c.W, 2, Q[1]); });
  const edge = paTex(`capeRim:${key}`, 64, 2, (c) => { const Q = ramp(rim, 6); c.R(0, 0, c.W, 1, Q[3]); c.R(0, 1, c.W, 1, Q[2]); for (let x = 0; x < c.W; x += 4) c.P(x, 0, Q[4]); });
  for (const t of [outer, inner, edge]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return [outer, inner, edge].map((map) => new THREE.MeshToonMaterial({ map, gradientMap: toonRamp() }));
}
// selvages down both sides, a darker shadow under the collar
function selvage(c, Q) { c.R(0, 0, 1, c.H, Q[1]); c.R(c.W - 1, 0, 1, c.H, Q[1]); c.R(1, 0, 1, c.H, Q[2]); c.R(c.W - 2, 0, 1, c.H, Q[2]); c.R(0, 0, c.W, 2, Q[1]); c.R(0, 2, c.W, 1, Q[2]); }
// the cords and the clasps (models.js capeCords lays them on whoever wears it; here, as on her, for an icon)
function cords(t, C, color, clasp) {
  C.cords = [];
  for (const sx of [-1, 1]) {
    const k = { sx, a: px(tcyl(t, .011, .011, 1, color, 0, 0, 0, 6, nS), 'cloth'), b: px(tcyl(t, .011, .011, 1, color, 0, 0, 0, 6, nS), 'cloth') };
    const P = capeCordPath(C, sx); placeCord(k.a, P[0], P[1]); placeCord(k.b, P[1], P[2]);
    if (clasp) { k.clasp = pivot(t, ...P[2]); clasp(k.clasp, sx); }
    C.cords.push(k);
  }
}
// the collar: the cloth's top edge rolled over a cord, across her back
function collar(m, C, color, r = .03) { const c = px(tcyl(m, r, r, C.w0 + .04, color, 0, .006, .008, 8), 'cloth'); c.rotation.z = HP; c.scale.z = .8; return c; }
// a round clasp facing out of her chest: a rim, a boss, and on finer ones a gem
function disc(g, r, color, boss, gem) {
  const d = px(tcyl(g, r, r * .92, .016, color, 0, 0, .006, 10), 'band'); d.rotation.x = HP;
  if (boss) px(ball(g, r * .45, boss, 0, 0, .016, 1), 'band').scale.z = .6;
  if (gem) noOL(ball(g, r * .3, gem, 0, 0, .024, 1, { emissive: '#3a1a00' }));
}

// ---------------------------------------------------------------------------------------------------- 1. SHEPHERD'S CHLAMYS (1)
// undyed wool, short (to mid thigh), a brown stripe above a rolled hem, a plain bronze pin at each shoulder
GEAR_BUILD.sa_shepherd_chlamys = (t) => {
  const g = R(), WOOL = '#b4a07c', m = pivot(t, 0, .645, -.2);
  const mats = clothMats('chlamys', WOOL, '#8a7656', '#6e5a3c', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 10; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .5 ? Q[2] : Q[4]); // the nap of the wool
    paFolds(c, Q, { n: 5, fan: .7, y0: 6 });
    const S = ramp('#6e4a2c', 6); c.R(0, c.H - 14, c.W, 3, S[3]); c.R(0, c.H - 14, c.W, 1, S[4]); c.R(0, c.H - 12, c.W, 1, S[1]); // a woven brown stripe
    if (g >= 1) { const B = ramp('#2f6a8a', 6); c.R(0, c.H - 19, c.W, 2, B[3]); c.R(0, c.H - 19, c.W, 1, B[4]); for (let y = 6; y < c.H - 20; y += 1) { c.P(3, y, B[3]); c.P(c.W - 4, y, B[3]); } } // a sea-blue border
    if (g >= 2) { const G = ramp('#e8b840', 6); for (let x = 2; x < c.W; x += 6) { c.P(x, c.H - 17, G[5]); c.P(x + 1, c.H - 16, G[4]); c.P(x - 1, c.H - 16, G[4]); } }
    paHem(c, Q, c.H - 4); selvage(c, Q);
  });
  const C = capeRig(m, { len: .78, w0: .32, w1: .52, tilt: .15, wrap: .05, th: .02 }, mats);
  collar(m, C, '#a08c68');
  cords(t, C, '#6e5236', (q, sx) => { if (sx > 0 || g >= 1) disc(q, .036, '#c08436', '#e0a858', g >= 2 ? '#ffe490' : null); else px(ball(q, .02, '#6e5236', 0, 0, .01, 1), 'cloth'); }); // a pin at the right shoulder, a knot at the left (a finer one: two pins)
  if (g >= 2) { for (const sx of [-1, 1]) glowBall(m, .012, '#ffe490', sx * (C.w0 / 2 - .02), .01, -.03); motes(m, 5, .2, -.1, -.6, '#fff1b0'); }
};

// ---------------------------------------------------------------------------------------------------- 2. HUNTER'S CLOAK (3)
// olive wool dyed with oak leaves, a fox-fur collar over the shoulders, a leaf-cut (dagged) border at the hem, leather ties
GEAR_BUILD.sa_hunter_cloak = (t) => {
  const g = R(), OLIVE = '#56602e', m = pivot(t, 0, .645, -.205);
  const mats = clothMats('hunter', OLIVE, '#3a3a22', '#2e2a18', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 14; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .6 ? Q[2] : Q[4]);
    paFolds(c, Q, { n: 6, fan: .65, y0: 8 });
    // the hem cut in leaves: a darker band with pointed tongues, each with a lit vein
    const y0 = c.H - 12;
    for (let x = 0; x < c.W; x++) { const k = x % 8, d = Math.min(k, 8 - k); for (let y = y0 + d; y < c.H; y++) c.P(x, y, Q[1]); }
    for (let x = 4; x < c.W; x += 8) for (let y = y0 + 1; y < c.H - 1; y++) c.P(x, y, Q[2]);
    c.R(0, y0 - 2, c.W, 1, Q[4]); c.R(0, y0 - 1, c.W, 1, Q[2]);
    if (g >= 1) { const L = ramp('#8a5a30', 6); c.R(0, y0 - 6, c.W, 2, L[3]); c.R(0, y0 - 6, c.W, 1, L[4]); for (let x = 1; x < c.W; x += 4) c.P(x, y0 - 5, L[1]); } // a tooled leather band
    if (g >= 2) { const G = ramp('#d8e8a0', 6); for (let k = 0; k < 7; k++) { const x = 4 + k * 6, y = 20 + (k % 2) * 30; c.P(x, y, G[5]); c.P(x - 1, y + 1, G[4]); c.P(x + 1, y + 1, G[4]); c.P(x, y + 2, G[3]); } } // silver oak leaves stitched on
    selvage(c, Q);
  });
  const C = capeRig(m, { len: .92, w0: .34, w1: .58, tilt: .15, wrap: .055, th: .022 }, mats);
  // the fox-fur collar: tufts across the top of the back, a little higher at the shoulders
  const FUR = ['#b45a24', '#d07a36', '#e8a464'];
  for (let i = 0; i < 9; i++) {
    const u = i / 8 - .5, x = u * (C.w0 + .06), y = .02 + Math.abs(u) * .03, z = .02 + .2 * u * u;
    const b = px(ball(m, .045 - Math.abs(u) * .012, FUR[i % 2], x, y, z, 1), 'fur'); b.scale.set(1.25, .8, 1);
    const tip = px(cone(m, .02, .06, FUR[2], x + u * .02, y - .035, z - .02, 5), 'fur'); tip.rotation.x = PI + .3;
  }
  cords(t, C, '#4a3220', (q, sx) => { px(ball(q, .018, '#4a3220', 0, 0, .01, 1), 'leather'); const tg = px(cone(q, .012, .07, '#4a3220', 0, -.045, .014, 5), 'leather'); tg.rotation.x = PI; if (g >= 1) px(cone(q, .014, .05, '#e8dcc0', 0, -.09, .016, 5), 'bone').rotation.x = PI; }); // leather ties (a boar's tooth on each, finer)
  if (g >= 2) motes(m, 6, .22, -.1, -.7, '#d8f8a0');
};

// ---------------------------------------------------------------------------------------------------- 3. HOPLITE'S CRIMSON CLOAK (6)
// the phoinikis: deep crimson, a gilded Greek-key hem, gold piping down the edges, bronze lion-head clasps, to mid calf
GEAR_BUILD.sa_hoplite_cloak = (t) => {
  const g = R(), CRIM = '#8e1c22', m = pivot(t, 0, .645, -.205);
  const mats = clothMats('hoplite', CRIM, '#4a1016', '#c08436', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 18; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .6 ? Q[2] : Q[4]);
    paFolds(c, Q, { n: 6, fan: .6, y0: 6 });
    const G = ramp(g >= 2 ? '#f0c850' : '#c89a3a', 6), kw = 11, y0 = c.H - kw - 3;
    // the key band: a gold ground, the meander in the cloth's darkest red (bold enough to read at her size)
    const M = ['XXXXXXX.', 'X.....X.', 'X.XXX.X.', 'X.X.X.X.', 'X.X...X.', 'X.XXXXX.', 'X.......'];
    c.R(0, y0, c.W, kw, G[3]); c.R(0, y0, c.W, 1, G[5]); c.R(0, y0 + kw - 1, c.W, 1, G[1]);
    for (let x = 0; x < c.W; x++) M.forEach((row, j) => { if (row[x % 8] === 'X') c.P(x, y0 + 2 + j, Q[0]); });
    c.R(0, c.H - 3, c.W, 3, Q[1]); c.R(0, c.H - 3, c.W, 1, Q[4]);
    for (let y = 2; y < y0; y++) { c.P(1, y, G[2]); c.P(c.W - 2, y, G[2]); } // gold piping down the edges
    if (g >= 1) for (let y = 10; y < y0 - 4; y += 12) for (const x of [4, c.W - 5]) { c.P(x, y, G[4]); c.P(x, y + 1, G[3]); } // studs along the piping
    if (g >= 2) { const cx = c.W >> 1, cy = 40; for (let a = 0; a < 12; a++) { const ang = a / 12 * PI * 2; for (let rr = 3; rr < 8; rr++) c.P(cx + Math.round(Math.cos(ang) * rr), cy + Math.round(Math.sin(ang) * rr), a % 2 ? G[3] : G[5]); } c.R(cx - 2, cy - 2, 4, 4, G[4]); } // a gold sun embroidered between the shoulders
    c.R(0, 0, c.W, 2, Q[0]);
  });
  if (g >= 2) for (const mt of mats) if (mt.map) mt.emissive?.set('#2a0a00');
  const C = capeRig(m, { len: 1.02, w0: .36, w1: .62, tilt: .15, wrap: .06, th: .024 }, mats);
  collar(m, C, '#6a1418', .034);
  for (const sx of [-1, 1]) { const b = px(ball(m, .03, '#c08436', sx * (C.w0 / 2 - .005), .012, .02, 1), 'band'); b.scale.z = .6; } // bronze studs at the collar's ends
  cords(t, C, '#c08436', (q, sx) => { // a bronze lion's head: a maned disc, the face a boss, two dark eyes
    disc(q, .044, '#c08436', '#e8b84a', g >= 1 ? '#c8202a' : null);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, c = px(cone(q, .009, .022, '#a86a24', Math.cos(a) * .044, Math.sin(a) * .044, .006, 4), 'band'); c.rotation.z = a - HP; }
    for (const ex of [-1, 1]) noOL(ball(q, .005, '#2a1608', ex * .01, .006, .026, 0, nS));
  });
  if (g >= 2) { glowBall(m, .014, '#ffe490', 0, -.25, -.04); motes(m, 8, .25, -.1, -.9, '#ffd27a'); }
};
