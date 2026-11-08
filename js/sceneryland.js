// Early-area scenery, the LAND half (Roy 08.11: "maybe even add some waterfalls and interesting geography in the first areas
// too, so there is somewhere to look"). Pure numbers, no three.js: terrain.js builds the features inside initTerrain (so the
// chunk worker, which replays 'init', holds the very same land as the page) and asks them for three things:
//   sceneryHeight(x, z, h)  the ground after the feature has shaped it (cliff terraces, plunge pools, a gorge, a ridge, a hill
//                           with olive terraces, a sea stack, knolls) - called from heightAt, so collision, chunk meshes,
//                           the minimap / world map, the far land and every placement see one ground
//   sceneryWater(x, z, h)   the surface level of the water a feature holds there (the streams on the terraces, the plunge
//                           pools, the gorge's brook, the hot spring), or null; terrain.js waterAt / waterLevelAt use it
//   foot discs              {x, z, r}: kept clear of crags (buildClear), claimed from the town planners (poi.js g.claims)
// Everything is a function of the world's constants only (same positions on every client, campaign and online alike).
// The positions (docs/scenery.md) keep every footprint clear of every road and every place's yard (the online spur roads too).
// api: { nat(x, z) the ground before any feature, perlin, hash2 }.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const SW = 2.2; // run of a cliff step (m): a 3.5 m drop over 2.2 m is 1.6 rise per metre, steeper than anyone climbs (World.walkable: 1.35)
const PI4 = Math.PI / 4;

export const SCENERY = [];
export const SCENERY_SW = SW;
export const sceneryCtl = { off: false }; // (tests only: the land as it was before the scenery)

// The features. Every one faces south-east (ry = PI/4 = the way the game's camera looks from), so its face is what she sees.
// falls:  x, z = the first lip; steps = cliff steps down the flow (u grows downstream), each with the plunge pool below it
// gorge:  a slot along u, stream in the floor, a rope bridge across at u = 0
// hill:   a dome with terraces (ramps where the terraces open), summit flattened
// ridge:  a long low ridge along u (the aqueduct runs on its crest)
// stack:  a rock pillar in the shallows;  knoll: a mound, with a cut face on its +u side when `face` is set;  pond: a spring basin
const DEFS = [
  { id: 'templefalls', kind: 'falls', name: ['Temple Falls', 'מפלי המקדש'], x: 885, z: -600, ry: PI4, tilt: .02, hwP: 12, wr: 24, sw: 3, uStart: -40,
    steps: [{ u: 0, drop: 7.5, pool: { R: 10.5, depth: 1.7 } }] },
  { id: 'athenscascade', kind: 'falls', name: ['Attic Cascade', 'המפל האטי'], x: 628, z: -282, ry: PI4, tilt: .02, hwP: 12, wr: 24, sw: 2.6, uStart: -36,
    steps: [{ u: 0, drop: 3.8, pool: { R: 5.5, depth: 1 } }, { u: 26, drop: 3.8, pool: { R: 15, depth: 2.4 } }] },
  { id: 'kallithea', kind: 'gorge', name: ['Kallithea Gorge', 'ערוץ קליתאה'], x: 560, z: -80, ry: PI4 * 2, L: 42, hw: 5, wall: 4.5, depth: 6.6, tilt: .015, bridge: true },
  { id: 'olivehill', kind: 'hill', name: ['Olive Terraces', 'מדרגות הזיתים'], x: 880, z: -86, R: 62, H: 14, step: 2.6, ramps: [PI4 * 1.5, -PI4 * 3.4], lookout: true },
  { id: 'aqueduct', kind: 'ridge', name: ['The Old Aqueduct', 'האמה העתיקה'], x: 748, z: -520, ry: PI4 * 2, L: 58, wv: 26, Hr: 5.2 },
  { id: 'seastack', kind: 'stack', name: ['The Sea Stack and Arch', 'סלע הים והקשת'], x: 404, z: 346, R: 6.5, Hs: 12.5, arch: { x: 409, z: 313 } },
  { id: 'giantplane', kind: 'knoll', name: ['The Lone Giant', 'העץ הבודד'], x: 962, z: -322, R: 17, H: 1.8, face: false },
  { id: 'grotto', kind: 'knoll', name: ['The Glowing Grotto', 'המערה הזוהרת'], x: 412, z: 160, ry: PI4, R: 15, H: 6.2, face: true },
  { id: 'hotspring', kind: 'pond', name: ['The Hot Spring', 'המעיין החם'], x: 905, z: -248, R: 11, depth: .9, rim: .55 },
];

// ------------------------------------------------------------------ helpers
const frame = (f, x, z) => { const dx = x - f.x, dz = z - f.z; return [dx * f.c + dz * f.s, -dx * f.s + dz * f.c]; }; // u along the flow, v across
const world = (f, u, v) => [f.x + u * f.c - v * f.s, f.z + u * f.s + v * f.c];
// normalised distance to a ragged-edged disc (< 1 inside)
function pn(p, x, z) {
  const dx = x - p.x, dz = z - p.z, a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) / (p.R * (1 + .12 * Math.sin(a * 3 + p.ph) + .07 * Math.sin(a * 5 - p.ph * 2)));
}
// a basin: the bed under `lvl`, a low bank round it that the ground never sits under (so no water hangs over a downhill side)
function bowl(h, nd, R, lvl, depth, rim = .25) {
  if (nd < 1) { const b = lvl - depth * (1 - nd * nd); return h > b ? b : lerp(h, b, smooth(.6, .95, nd)); } // (ground lower than the water is dammed up to the bed near the rim)
  const e = 1 - smooth(1.35, 2.0, nd);
  if (e > 0) h = lerp(h, Math.max(h, lvl + rim * smooth(1, 1.25, nd) + Math.max(0, nd - 1) * R * .12), e);
  return h;
}
const angd = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };

// ------------------------------------------------------------------ falls (terraces, streams, plunge pools)
function setupFalls(f, api) {
  f.H0 = api.nat(f.x, f.z); f.top = f.H0 + (f.footUp ?? .4) + f.steps.reduce((a, q) => a + q.drop, 0); // (the lowest pool sits just over the natural ground, the terraces are raised above it)
  let base = f.top, uPrev = f.uStart; f.shelves = []; f.pools = [];
  f.steps.forEach((s, k) => {
    f.shelves.push({ u0: uPrev, u1: s.u, base, k });
    const p = s.pool, pu = s.u + SW + p.R - 1.2, [px, pz] = world(f, pu, 0);
    base -= s.drop; // (the ground below this step)
    const level = base - f.tilt * pu - .12;
    Object.assign(p, { x: px, z: pz, u: pu, level, ph: api.hash2(px, pz) * 6, k, s0: s.u + 1 });
    f.pools.push(p); uPrev = pu + p.R * .35;
    s.base = base + s.drop; s.lvl = s.base - f.tilt * s.u - .28; s.foot = level;
  });
  const last = f.pools[f.pools.length - 1];
  f.dnA = last.u + last.R * 1.4 + 6; f.dnB = f.dnA + 32;
  f.R = Math.hypot(Math.max(Math.abs(f.uStart) + 36, f.dnB), f.hwP + f.wr) + 4;
  f.foot = [];
  for (let u = f.uStart - 4; u <= last.u + last.R + 6; u += 26) { const [x, z] = world(f, u, 0); f.foot.push({ x, z, r: f.hwP + 16 }); }
  f.sound = [{ pts: [world(f, f.uStart, 0), world(f, last.u, 0)], w: 16 }];
  f.profile = (u) => { let p = f.top - f.tilt * u; for (const s of f.steps) p -= s.drop * smooth(s.u, s.u + SW, u); return p; };
}
function editFalls(f, x, z, h) {
  const [u, v] = frame(f, x, z), av = Math.abs(v);
  if (u < f.uStart - 40 || u > f.dnB + 2) return h;
  const w = (1 - smooth(f.hwP, f.hwP + f.wr, av)) * smooth(-75, -42, u) * (1 - smooth(f.dnA, f.dnB, u));
  if (w > 0) h = lerp(h, f.profile(u), w);
  if (av < f.sw + 1.7) for (const sh of f.shelves) {
    if (u < sh.u0 - 6 || u > sh.u1 + SW) continue;
    const lvl = sh.base - f.tilt * u - .28, bed = lvl - .45 - .4 * Math.max(0, 1 - av / f.sw);
    const k = (1 - smooth(f.sw, f.sw + 1.7, av)) * smooth(sh.u0 - 4, sh.u0 + 4, u) * (1 - smooth(sh.u1 + .2, sh.u1 + SW, u));
    if (k > 0 && bed < h) h = lerp(h, bed, k);
  }
  for (const p of f.pools) { if (u < p.s0 || Math.abs(x - p.x) > p.R * 2.1 || Math.abs(z - p.z) > p.R * 2.1) continue; h = bowl(h, pn(p, x, z), p.R, p.level, p.depth); }
  return h;
}
function waterFalls(f, x, z, h) {
  const [u, v] = frame(f, x, z);
  for (const p of f.pools) { if (u < p.s0 || Math.abs(x - p.x) > p.R * 1.4 || Math.abs(z - p.z) > p.R * 1.4) continue; if (pn(p, x, z) < 1.08 && h < p.level) return p.level; }
  if (Math.abs(v) > f.sw + .8) return null;
  for (const sh of f.shelves) {
    if (u < sh.u0 || u > sh.u1 + .8) continue;
    const lvl = sh.base - f.tilt * u - .28; if (h < lvl) return lvl;
  }
  return null;
}

// ------------------------------------------------------------------ gorge
function setupGorge(f, api) {
  f.H0 = api.nat(f.x, f.z); f.top = f.H0 + 1; f.R = f.L + 60;
  f.foot = [];
  for (let u = -f.L - 6; u <= f.L + 6; u += 26) { const [x, z] = world(f, u, 0); f.foot.push({ x, z, r: f.hw + f.wall + 12 }); }
  f.sound = [{ pts: [world(f, -f.L + 14, 0), world(f, f.L - 14, 0)], w: 10 }];
  f.rim = (u) => f.top - f.tilt * u;
  f.depthAt = (u) => f.depth * (1 - smooth(f.L - 26, f.L, Math.abs(u)));
}
function editGorge(f, x, z, h) {
  const [u, v] = frame(f, x, z), au = Math.abs(u), av = Math.abs(v), W = f.hw + f.wall;
  if (au > f.L + 28 || av > W + 32) return h;
  const e = (1 - smooth(W + 6, W + 30, av)) * (1 - smooth(f.L, f.L + 18, au));
  if (e > 0) h = lerp(h, f.rim(u), e);
  const rag = Math.sin(u * .19 + f.ph) * .9 + Math.sin(u * .53) * .4, p = 1 - smooth(f.hw + rag, W + rag, av);
  if (p > 0) h -= f.depthAt(u) * p;
  return h;
}
function waterGorge(f, x, z, h) {
  const [u, v] = frame(f, x, z); if (Math.abs(v) > f.hw + 1 || Math.abs(u) > f.L) return null;
  const d = f.depthAt(u), lvl = f.rim(u) - d + .38 * smooth(0, 3, d);
  return h < lvl ? lvl : null;
}

// ------------------------------------------------------------------ olive hill
function setupHill(f, api) { f.H0 = api.nat(f.x, f.z); f.RR = f.R0; f.foot = [{ x: f.x, z: f.z, r: f.R0 + 8 }]; f.R = f.R0 * 1.3 + 4; }
function editHill(f, x, z, h) {
  const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), R = f.RR; if (d > R * 1.2) return h;
  const a = Math.atan2(dz, dx), nd = d / (R * (1 + .06 * Math.sin(a * 3 + f.ph)));
  const w = 1 - smooth(.88, 1.15, nd); if (w <= 0) return h;
  let t = f.H * (1 - smooth(.2, 1, nd));
  const mix = smooth(.2, .45, Math.min(angd(a, f.ramps[0]), angd(a, f.ramps[1]))) * smooth(.12, .3, nd);
  if (mix > 0 && t > .3) { const q = t / f.step, fl = Math.floor(q); t = lerp(t, (fl + smooth(.6, .78, q - fl)) * f.step, mix); }
  return lerp(h, f.H0 + t + Math.sin(x * .21) * Math.sin(z * .17) * .12, w);
}

// ------------------------------------------------------------------ ridge (the aqueduct's)
function setupRidge(f, api) { f.H0 = api.nat(f.x, f.z); f.R = Math.hypot(f.L + 8, f.wv + 16) + 4; f.foot = []; for (let u = -f.L; u <= f.L; u += 34) { const [x, z] = world(f, u, 0); f.foot.push({ x, z, r: 30 }); } }
function editRidge(f, x, z, h) {
  const [u, v] = frame(f, x, z), au = Math.abs(u), av = Math.abs(v);
  if (au > f.L + 12 || av > f.wv + 16) return h;
  const a = 1 - smooth(f.L - 30, f.L + 8, au), b = 1 - smooth(5, f.wv, av), w = 1 - smooth(f.wv - 4, f.wv + 14, av);
  if (w <= 0 && a <= 0) return h;
  const crest = f.H0 + 1 + f.Hr * a * b + Math.sin(u * .09 + 1) * .25 * a;
  return lerp(h, crest, w * (1 - smooth(f.L - 10, f.L + 10, au)));
}

// ------------------------------------------------------------------ sea stack (a pillar in the shallows, two rubble rocks)
function setupStack(f) {
  f.ph = 1.7; f.R = f.R0 * 4.2 + 24; f.foot = [{ x: f.x, z: f.z, r: f.R0 * 2 + 10 }];
  if (f.arch) { f.arch.r = 16; f.foot.push({ x: f.arch.x, z: f.arch.z, r: 20 }); }
  f.rocks = [{ x: f.x + 11, z: f.z - 4, R: 2.6, H: 3.2 }, { x: f.x - 9, z: f.z + 7, R: 2.2, H: 2.4 }, { x: f.x + 4, z: f.z + 12, R: 1.7, H: 1.6 }];
}
function editStack(f, x, z, h) {
  const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
  if (d < f.R0 * 1.5) {
    const a = Math.atan2(dz, dx), nd = d / (f.R0 * (1 + .16 * Math.sin(a * 3 + f.ph) + .09 * Math.sin(a * 5 + 1))), t = Math.max(0, 1 - nd);
    const top = f.Hs * smooth(0, .42, t) * (1 + .12 * Math.sin(a * 4 + f.ph));
    if (nd < 1.25) h = Math.max(h, -.7 + top + (1 - smooth(.9, 1.25, nd)) * .6);
  }
  for (const q of f.rocks) {
    const e = Math.hypot(x - q.x, z - q.z) / q.R;
    if (e < 1.3) h = Math.max(h, -.6 + q.H * smooth(0, .5, 1 - e) + (1 - smooth(.9, 1.3, e)) * .4);
  }
  return h;
}

// ------------------------------------------------------------------ knolls (the giant tree's, the grotto's rock face)
function setupKnoll(f, api) {
  f.H0 = api.nat(f.x, f.z); f.RK = f.R0; f.R = f.R0 * 2.6 + 10;
  f.foot = [{ x: f.x, z: f.z, r: f.face ? 22 : 20 }];
}
function editKnoll(f, x, z, h) {
  const [u, v] = frame(f, x, z), r0 = f.RK, uu = f.face ? u + r0 * .55 : u;
  const nq = Math.hypot(uu / r0, v / r0) * (1 + .1 * Math.sin(Math.atan2(v, uu) * 3 + f.ph));
  if (nq > 1.25) return h;
  let k = 1 - smooth(f.face ? .3 : 0, 1, nq);
  if (f.face) k *= smooth(1.4, -.3, u); // the cut: a rock face on the +u side, her side
  return lerp(h, f.H0 + f.H * k + (f.face ? Math.sin(x * .8) * Math.sin(z * .7) * .25 * k : 0), 1 - smooth(.85, 1.25, nq));
}

// ------------------------------------------------------------------ spring pond (hot spring)
function setupPond(f, api) {
  f.H0 = api.nat(f.x, f.z); f.level = f.H0 - .55; f.R = f.R0 * 2.4 + 6;
  f.foot = [{ x: f.x, z: f.z, r: f.R0 * 2 + 4 }]; f.sound = [{ pts: [[f.x, f.z], [f.x + 1, f.z + 1]], w: 8 }];
}
function pondN(f, x, z) { return pn({ x: f.x, z: f.z, R: f.R0, ph: f.ph }, x, z); }
function editPond(f, x, z, h) {
  const nd = pondN(f, x, z); if (nd > 2.1) return h;
  // a level terrace round the spring (the ground eased to its level), then the basin and a raised lip of pale stone
  const flat = 1 - smooth(1.3, 2.1, nd);
  h = lerp(h, f.level + .35 + Math.max(0, nd - 1) * .1, flat);
  return bowl(h, nd, f.R0, f.level, f.depth, f.rim);
}
function waterPond(f, x, z, h) { return pondN(f, x, z) < 1.06 && h < f.level ? f.level : null; }

// ------------------------------------------------------------------ the registry
const KINDS = {
  falls: [setupFalls, editFalls, waterFalls], gorge: [setupGorge, editGorge, waterGorge], hill: [setupHill, editHill, null], ridge: [setupRidge, editRidge, null],
  stack: [setupStack, editStack, null], knoll: [setupKnoll, editKnoll, null], pond: [setupPond, editPond, waterPond],
};
let built = false;
// Build every feature (called once, by initTerrain, after the roads are laid and before the rugged country is). api: { nat, perlin, hash2 }
export function defineScenery(api) {
  if (built) return SCENERY; built = true;
  for (const d of DEFS) {
    const f = { ...d, steps: d.steps?.map((s) => ({ ...s, pool: { ...s.pool } })), ramps: d.ramps && [...d.ramps] };
    f.ry ??= 0; f.c = Math.cos(f.ry); f.s = Math.sin(f.ry); f.ph = api.hash2(f.x, f.z) * 6; f.R0 = d.R;
    const [setup] = KINDS[f.kind]; setup(f, api);
    f.edit = KINDS[f.kind][1]; f.wet = KINDS[f.kind][2];
    SCENERY.push(f);
  }
  return SCENERY;
}
export function sceneryHeight(x, z, h) {
  if (sceneryCtl.off) return h;
  for (const f of SCENERY) {
    const dx = x - f.x, dz = z - f.z;
    if (dx * dx + dz * dz > f.R * f.R) continue;
    h = f.edit(f, x, z, h);
  }
  return h;
}
export function sceneryWater(x, z, h) {
  if (sceneryCtl.off) return null;
  for (const f of SCENERY) {
    if (!f.wet) continue;
    const dx = x - f.x, dz = z - f.z;
    if (dx * dx + dz * dz > f.R * f.R) continue;
    const w = f.wet(f, x, z, h); if (w != null) return w;
  }
  return null;
}
// is (x, z) within reach of any feature (a cheap test for callers that would have to work out the height first)
export function sceneryIn(x, z) { for (const f of SCENERY) { const dx = x - f.x, dz = z - f.z; if (dx * dx + dz * dz <= f.R * f.R) return true; } return false; }
// the feature (if any) whose foot covers a point, with a margin (tools, tests)
export function sceneryNear(x, z, m = 0) { for (const f of SCENERY) for (const q of f.foot) if (Math.hypot(x - q.x, z - q.z) < q.r + m) return f; return null; }
export { world as sceneryWorld, frame as sceneryFrame };
