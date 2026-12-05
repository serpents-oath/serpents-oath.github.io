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
export function clothMats(key, hex, lining, rim, paint, W = 48, H = 112) { // (exported: js/campgear/capes.js, the side quests' capes)
  const g = R();
  if (!PXART) return [hex, lining, rim].map((c) => new THREE.MeshToonMaterial({ color: c, gradientMap: toonRamp() }));
  const outer = paTex(`cape:${key}:${g}`, W, H, (c) => paint(c, ramp(hex, 6), g));
  const inner = paTex(`capeIn:${key}`, 24, 56, (c) => { const Q = ramp(lining, 6); c.R(0, 0, c.W, c.H, Q[3]); paFolds(c, Q, { n: 4, fan: .5 }); c.R(0, c.H - 2, c.W, 2, Q[1]); });
  const edge = paTex(`capeRim:${key}`, 64, 2, (c) => { const Q = ramp(rim, 6); c.R(0, 0, c.W, 1, Q[3]); c.R(0, 1, c.W, 1, Q[2]); for (let x = 0; x < c.W; x += 4) c.P(x, 0, Q[4]); });
  for (const t of [outer, inner, edge]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return [outer, inner, edge].map((map) => new THREE.MeshToonMaterial({ map, gradientMap: toonRamp() }));
}
// selvages down both sides, a darker shadow under the collar
export function selvage(c, Q) { c.R(0, 0, 1, c.H, Q[1]); c.R(c.W - 1, 0, 1, c.H, Q[1]); c.R(1, 0, 1, c.H, Q[2]); c.R(c.W - 2, 0, 1, c.H, Q[2]); c.R(0, 0, c.W, 2, Q[1]); c.R(0, 2, c.W, 1, Q[2]); }
// the cords and the clasps (models.js capeCords lays them on whoever wears it; here, as on her, for an icon)
export function cords(t, C, color, clasp) {
  C.cords = [];
  for (const sx of [-1, 1]) {
    const k = { sx, a: px(tcyl(t, .011, .011, 1, color, 0, 0, 0, 6, nS), 'cloth'), b: px(tcyl(t, .011, .011, 1, color, 0, 0, 0, 6, nS), 'cloth') };
    const P = capeCordPath(C, sx); placeCord(k.a, P[0], P[1]); placeCord(k.b, P[1], P[2]);
    if (clasp) { k.clasp = pivot(t, ...P[2]); clasp(k.clasp, sx); }
    C.cords.push(k);
  }
}
// the collar: the cloth's top edge rolled over a cord, across her back
export function collar(m, C, color, r = .03) { const c = px(tcyl(m, r, r, C.w0 + .04, color, 0, .006, .008, 8), 'cloth'); c.rotation.z = HP; c.scale.z = .8; return c; }
// a round clasp facing out of her chest: a rim, a boss, and on finer ones a gem
export function disc(g, r, color, boss, gem) {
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

// ---------------------------------------------------------------------------------------------------- capes2: four more, to level 30
// (Roy: "capes up to level 30"): each a step up in length, width and finery from the three below; the last one glows.
// a tassel hung from a cape's lower corner (on the corner column's last length, so it swings with the cloth)
function tassel(C, sx, color, cap) {
  const col = C.cols[sx < 0 ? 0 : C.nc], p = pivot(col[col.length - 1], 0, -C.seg, 0);
  if (cap) px(ball(p, .016, cap, 0, 0, 0, 1), 'band');
  const t = px(cone(p, .02, .07, color, 0, -.04, 0, 6), 'cloth'); t.rotation.x = PI;
}

// ---------------------------------------------------------------------------------------------------- 4. WOLF-PELT CLOAK (10)
// a grey wolf's pelt: long fur in streaks, a ragged hem of uneven tongues, a heavy shaggy collar over the shoulders, bone toggles
GEAR_BUILD.sa_wolf_cloak = (t) => {
  const g = R(), FUR = '#7a766c', m = pivot(t, 0, .645, -.205);
  const mats = clothMats('wolf', FUR, '#4a4038', '#3a342e', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let x = 0; x < c.W; x++) { // fur in streaks: each column a lock of its own shade, lit along its ridge
      const k = c.rnd(), sh = k < .3 ? Q[2] : k < .8 ? Q[3] : Q[4];
      for (let y = 0; y < c.H; y++) if ((x + (y >> 3)) % 3) c.P(x, y, sh); else c.P(x, y, Q[2]);
      if (k > .75) for (let y = 4 + (k * 20 | 0); y < c.H - 14; y += 9) c.P(x, y, Q[5]);
    }
    if (g >= 1) { for (let x = 0; x < c.W; x++) for (let y = 26; y < 30 + (x % 3); y++) c.P(x, y, Q[1]); } // a dark saddle band across the back
    if (g >= 2) { const F = ramp('#bfe6ff', 6); for (let i = 0; i < 26; i++) { const x = c.rnd() * c.W | 0, y = c.rnd() * (c.H - 20) | 0; c.P(x, y, F[5]); c.P(x, y + 1, F[4]); } } // frost in the fur
    for (let x = 0; x < c.W; x++) { const d = 3 + ((x * 7) % 5) + (x % 4 === 0 ? 4 : 0); c.R(x, c.H - d, 1, d, Q[0]); c.P(x, c.H - d - 1, Q[1]); c.P(x, c.H - d - 2, Q[4]); } // the ragged hem: uneven tongues of fur over the dark underside
    selvage(c, Q);
  });
  const C = capeRig(m, { len: .96, w0: .36, w1: .62, tilt: .15, wrap: .06, th: .026 }, mats);
  // the shaggy collar: big grey tufts over the shoulders and across the top of the back
  const GR = ['#8a867c', '#a6a296', '#5e5a52'];
  for (let i = 0; i < 11; i++) {
    const u = i / 10 - .5, x = u * (C.w0 + .1), y = .025 + Math.abs(u) * .035, z = .025 + .22 * u * u;
    const b = px(ball(m, .055 - Math.abs(u) * .014, GR[i % 2], x, y, z, 1), 'fur'); b.scale.set(1.2, .85, 1);
    const tip = px(cone(m, .024, .08, GR[2], x + u * .03, y - .045, z - .025, 5), 'fur'); tip.rotation.x = PI + .35;
  }
  cords(t, C, '#5a4632', (q, sx) => { const tg = px(tcyl(q, .012, .012, .07, '#e8dcc0', 0, 0, .014, 6), 'bone'); tg.rotation.z = HP; if (g >= 1) for (const k of [-1, 1]) { const cl = px(cone(q, .008, .035, '#f2ead6', k * .03, -.02, .016, 4), 'bone'); cl.rotation.z = PI - k * .3; } }); // bone toggles (wolf claws, finer)
  if (g >= 2) motes(m, 7, .24, -.1, -.8, '#cfeeff');
};

// ---------------------------------------------------------------------------------------------------- 5. SAFFRON HIMATION (14)
// the krokotos: saffron wool, a blue running-wave border at the hem and a thin one under the collar, tassels at the corners,
// silver round brooches
GEAR_BUILD.sa_saffron_himation = (t) => {
  const g = R(), SAF = '#d89a28', m = pivot(t, 0, .645, -.205);
  const mats = clothMats('saffron', SAF, '#8a5a18', '#2a4a8a', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 16; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .55 ? Q[2] : Q[4]);
    paFolds(c, Q, { n: 6, fan: .6, y0: 6 });
    const B = ramp('#2a4a8a', 6), y0 = c.H - 13;
    c.R(0, y0, c.W, 9, B[2]); c.R(0, y0, c.W, 1, B[4]); c.R(0, y0 + 8, c.W, 1, B[1]);
    for (let x = 0; x < c.W; x++) { const y = y0 + 4 + Math.round(Math.sin(x / 8 * PI * 2) * 2.4); c.P(x, y, Q[4]); c.P(x, y + 1, Q[3]); } // the running wave
    c.R(0, 5, c.W, 2, B[2]); c.R(0, 5, c.W, 1, B[3]);
    if (g >= 1) { const G = ramp('#f0d070', 6); for (let y = 14; y < y0 - 4; y += 10) for (let x = 5 + (y % 20 ? 4 : 0); x < c.W - 4; x += 9) { c.P(x, y, G[5]); c.P(x - 1, y + 1, G[4]); c.P(x + 1, y + 1, G[4]); c.P(x, y + 2, G[3]); } } // gold stars woven in
    if (g >= 2) { const G = ramp('#ffe490', 6); c.R(0, y0 - 2, c.W, 1, G[5]); c.R(0, y0 + 9, c.W, 1, G[5]); }
    selvage(c, Q);
  });
  if (g >= 2) for (const mt of mats) if (mt.map) mt.emissive?.set('#2a1600');
  const C = capeRig(m, { len: 1.02, w0: .36, w1: .64, tilt: .15, wrap: .06, th: .022 }, mats);
  collar(m, C, '#b07a20', .03);
  for (const sx of [-1, 1]) tassel(C, sx, '#2a4a8a', g >= 1 ? '#e8c860' : '#b8bcc4');
  cords(t, C, '#2a4a8a', (q) => disc(q, .036, '#b8bcc4', '#e4e8ee', g >= 1 ? '#5a8ae0' : null)); // silver brooches (a blue stone, finer)
  if (g >= 2) motes(m, 6, .22, -.1, -.8, '#ffe8a0');
};

// ---------------------------------------------------------------------------------------------------- 6. ROYAL PURPLE CHLAMYS (20)
// Tyrian purple, a broad gold border down the sides and round the hem with rosettes, the Macedonian sun between the
// shoulders, a gold fibula with a sunburst; long and wide, the way a king wore it
GEAR_BUILD.sa_royal_chlamys = (t) => {
  const g = R(), PUR = '#5a1f5e', m = pivot(t, 0, .645, -.21);
  const mats = clothMats('royal', PUR, '#2e0f32', '#d8a838', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let i = 0; i < c.W * c.H / 18; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, c.rnd() < .6 ? Q[2] : Q[4]);
    paFolds(c, Q, { n: 7, fan: .6, y0: 6 });
    const G = ramp('#e0b040', 6), y0 = c.H - 12;
    c.R(0, y0, c.W, 9, G[3]); c.R(0, y0, c.W, 1, G[5]); c.R(0, y0 + 8, c.W, 1, G[1]); // the gold hem
    for (const x0 of [1, c.W - 5]) { c.R(x0, 3, 4, y0 - 3, G[3]); c.R(x0, 3, 1, y0 - 3, G[5]); } // and down both sides
    const rose = (x, y, col, mid) => { for (let a = 0; a < 8; a++) c.P(x + Math.round(Math.cos(a * PI / 4) * 2), y + Math.round(Math.sin(a * PI / 4) * 2), col); c.P(x, y, mid); };
    for (let x = 4; x < c.W; x += 8) rose(x, y0 + 4, Q[1], Q[0]);
    const cx = c.W >> 1, cy = 30; // the sun: sixteen rays round a disc
    for (let a = 0; a < 16; a++) { const ang = a / 16 * PI * 2, L = a % 2 ? 7 : 10; for (let r = 4; r < L; r++) c.P(cx + Math.round(Math.cos(ang) * r), cy + Math.round(Math.sin(ang) * r), a % 2 ? G[3] : G[4]); }
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 10) c.P(cx + x, cy + y, x + y < 0 ? G[5] : G[3]);
    if (g >= 1) for (let y = 48; y < y0 - 6; y += 14) for (let x = 12; x < c.W - 8; x += 12) rose(x + (y % 28 ? 6 : 0), y, G[3], G[5]); // more rosettes over the back
    c.R(0, 0, c.W, 2, Q[0]);
  });
  if (g >= 2) for (const mt of mats) if (mt.map) mt.emissive?.set('#1e0820');
  const C = capeRig(m, { len: 1.08, w0: .38, w1: .7, tilt: .15, wrap: .065, th: .024 }, mats);
  collar(m, C, '#3e1442', .034);
  cords(t, C, '#d8a838', (q, sx) => { // the fibula: a gold disc with a sunburst (one on the right shoulder; a pair, finer)
    if (sx < 0 && g < 1) { px(ball(q, .02, '#d8a838', 0, 0, .01, 1), 'band'); return; }
    disc(q, .04, '#d8a838', '#f4d878', g >= 1 ? '#7a2ad0' : null);
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2, r = px(cone(q, .007, .026, '#e8c050', Math.cos(a) * .046, Math.sin(a) * .046, .006, 4), 'band'); r.rotation.z = a - HP; }
  });
  if (g >= 2) { glowBall(m, .016, '#ffe490', 0, -.2, -.04); motes(m, 8, .26, -.1, -.9, '#e8b0ff'); }
};

// ---------------------------------------------------------------------------------------------------- 7. GOLDEN FLEECE MANTLE (25)
// the fleece of the flying ram: curled golden wool all over, a hem of hanging locks, a ram's-head clasp with curled horns,
// a soft glow of its own (brighter, finer; embers drifting off it, legendary)
GEAR_BUILD.sa_fleece_mantle = (t) => {
  const g = R(), GOLD = '#d8a838', m = pivot(t, 0, .645, -.215);
  const mats = clothMats('fleece', GOLD, '#8a5a18', '#b07a20', (c, Q, g) => {
    c.R(0, 0, c.W, c.H, Q[3]);
    for (let y = 2; y < c.H - 6; y += 5) for (let x = (y % 10 ? 2 : 5); x < c.W; x += 6) { // the curls: a dark crease round a lit swell
      for (let a = 0; a < 10; a++) c.P(x + Math.round(Math.cos(a * .63) * 2), y + Math.round(Math.sin(a * .63) * 1.6), Q[2]);
      c.P(x, y - 1, Q[5]); c.P(x - 1, y, Q[4]); c.P(x + 1, y - 1, Q[4]);
    }
    for (let x = 0; x < c.W; x++) { const d = 3 + ((x * 5) % 4); c.R(x, c.H - d, 1, d, (x % 4) < 2 ? Q[2] : Q[3]); c.P(x, c.H - 1, Q[1]); } // the hem of locks
    if (g >= 1) { const H = ramp('#fff0b0', 6); for (let i = 0; i < 40; i++) c.P(c.rnd() * c.W | 0, c.rnd() * c.H | 0, H[5]); } // glints
  });
  for (const mt of mats) if (mt.map) mt.emissive?.set(g >= 2 ? '#4a2a00' : g >= 1 ? '#352000' : '#251600');
  const C = capeRig(m, { len: 1.12, w0: .4, w1: .74, tilt: .15, wrap: .07, th: .03 }, mats);
  // a thick roll of fleece across the top
  for (let i = 0; i < 9; i++) { const u = i / 8 - .5; px(ball(m, .045, i % 2 ? '#e8b848' : '#c8962e', u * (C.w0 + .06), .02 + Math.abs(u) * .03, .02 + .2 * u * u, 1), 'fur').scale.set(1.2, .85, 1); }
  cords(t, C, '#b07a20', (q, sx) => { // the ram's head: a gold boss, a muzzle, and a horn curling back on each side
    px(ball(q, .03, '#e0b040', 0, 0, .012, 1), 'band').scale.set(.9, 1.1, .7);
    px(cone(q, .016, .03, '#e0b040', 0, -.03, .02, 6), 'band').rotation.x = PI;
    for (const k of [-1, 1]) for (let s = 0; s < 4; s++) { const a = s * .9, hr = px(ball(q, .011 - s * .0015, '#c08436', k * (.03 + Math.cos(a) * .018), .012 - Math.sin(a) * .02, .02, 1), 'band'); hr.scale.z = .8; }
    if (g >= 1) noOL(ball(q, .008, '#ff5a1e', 0, .006, .036, 1, { emissive: '#5a1000' }));
  });
  glowBall(m, .012, '#ffe490', 0, -.3, -.05);
  if (g >= 1) for (const sx of [-1, 1]) glowBall(m, .012, '#ffd27a', sx * (C.w0 / 2 - .03), .02, .0);
  if (g >= 2) motes(m, 10, .3, -.1, -1, '#ffb040');
};
