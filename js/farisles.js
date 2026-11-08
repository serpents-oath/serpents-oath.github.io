// Far islands (round 33, LANDSCAPE; Roy: "the islands and mountains you see at sea look like triangles with no logical
// shape, cones. They should look like a real island").
//
// makeFarIsland(seed, o) builds one island as ONE merged mesh (one draw call, a few thousand triangles) out of a polar
// height field laid on an irregular coastline:
// - the coast: a base radius broken by seeded harmonics, one or two bays cut into it and a headland or two pushed out,
//   stretched and turned, so no two islands share a profile;
// - the land: two or three rounded summits (bell-shaped, never a cone), ridged noise that runs ridgelines and saddles
//   between them and cuts gullies down the slopes, limestone terraces on the rocky kinds, a crater on a volcanic one;
// - the rim: on the sheltered arcs a beach (a gentle shelf of sand to the water), on the exposed arcs a cliff (the land
//   holds its height right to the edge and drops sheer into the sea), with sea stacks off the cliffs;
// - the paint: per-vertex material weights (rock, sand, scrub/trees) for a pixel-art shader on the world palette
//   (worldpal.js: five tones per material, violet shade, warm light): stepped strata and cracks on the faces, round
//   clumps of maquis and olive with lit caps on the green slopes, ripples and a wet band on the sand;
// - on the bigger ones, a white village above the bay, a small temple or a watchtower on a summit, a few cypresses.
// shallowRing(island, sea) adds the shallows round it: a band of turquoise water following the coast, a ragged line of
// foam where the water meets the land (washing in and out), narrow under the cliffs and wide off the beaches. It rides
// the swell of the sea it lies on (the same wave function as the ferry's sea).
import * as THREE from './three.module.min.js';
import { toonRamp } from './render.js';
import { TONE_GLSL, WORLD } from './worldpal.js';
import { GLSL_SCREEN } from './view.js';

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
function rng(seed) { let s = (seed | 0) * 7919 + 13; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
function vnoise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function ridged(x, y, s) { let a = .55, f = 1, t = 0; for (let i = 0; i < 3; i++) { const r = 1 - Math.abs(vnoise(x * f, y * f, s + i * 7) * 2 - 1); t += r * r * a; a *= .5; f *= 2.1; } return t / .9; }

// the kinds: palettes on the world's own materials (worldpal.js WORLD), and how cliffy, high and green each runs
const KINDS = {
  green: { grass: WORLD.grass, veg: WORLD.leaf, scrub: '#8e965b', rock: WORLD.rock, top: '#a59a86', sand: WORLD.sand, wet: WORLD.sandWet, cliff: .35, H: [14, 30], vegK: .85, terr: .25 },
  dry: { grass: WORLD.grassDry, veg: WORLD.olive, scrub: '#b4a46a', rock: '#c2b49a', top: '#d6cbb4', sand: '#ead9a8', wet: '#c7b083', cliff: .45, H: [10, 24], vegK: .45, terr: .45 },
  rocky: { grass: '#8e8a5a', veg: '#56683e', scrub: '#9c9264', rock: WORLD.cliff, top: '#a8a092', sand: '#d8c8a0', wet: '#b09c7a', cliff: .75, H: [16, 34], vegK: .35, terr: .8 },
  volcanic: { grass: '#6e6040', veg: '#4e5a34', scrub: '#7a5a3a', rock: '#55443e', top: '#7a4a34', sand: '#4a4240', wet: '#363034', cliff: .6, H: [18, 36], vegK: .3, terr: .35, crater: true },
};
export const ISLE_KINDS = Object.keys(KINDS);

// ------------------------------------------------------------------ the shape
function plan(seed, o) {
  const R = rng(seed), K = KINDS[o.kind] || KINDS[ISLE_KINDS[Math.floor(R() * 3)]];
  const size = o.R ?? 22 + R() * 26, e = o.e ?? 1 + R() * .7, rot = R() * TAU;
  const ph = Array.from({ length: 6 }, () => R() * TAU), am = [.13, .1, .06, .035, .02].map((a) => a * (.6 + R() * .8));
  const bays = Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ a: R() * TAU, w: .22 + R() * .25, d: .18 + R() * .22 }));
  const heads = Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ a: R() * TAU, w: .12 + R() * .14, d: .12 + R() * .2 }));
  const cliffA = R() * TAU, cliffQ = R() * TAU;
  const H = lerp(K.H[0], K.H[1], R()) * (o.H ?? 1) * Math.min(1.25, Math.max(.6, size / 36));
  const peaks = [{ u: (R() - .5) * .5, w: (R() - .5) * .5, r: .62 + R() * .25, h: 1 }];
  for (let i = 0, n = 1 + Math.floor(R() * 2); i < n; i++) peaks.push({ u: (R() - .5) * 1.1, w: (R() - .5) * 1.1, r: .32 + R() * .25, h: .35 + R() * .35 });
  if (o.bayTo != null) bays[0].a = o.bayTo - rot; // (the town's bay turned to face the given bearing, atan2(z, x))
  return { R, K, size, e, rot, ph, am, bays, heads, cliffA, cliffQ, H, peaks, s: seed % 97, terrS: 3 + R() * 2.5, Hc: 3 + R() * 6, kind: o.kind };
}
const angD = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
// the coast's radius at bearing th (in the island's unstretched frame)
function coastR(P, th) {
  let k = 1; for (let i = 0; i < 5; i++) k += P.am[i] * Math.sin(th * [2, 3, 5, 8, 13][i] + P.ph[i]);
  for (const b of P.bays) { const d = angD(th, b.a) / b.w; k *= 1 - b.d * Math.exp(-d * d); }
  for (const h of P.heads) { const d = angD(th, h.a) / h.w; k *= 1 + h.d * Math.exp(-d * d); }
  return P.size * k;
}
// how cliffy the rim is at bearing th (0 beach .. 1 sheer cliff); the bays are always beaches
function cliffAt(P, th) {
  let c = smooth(.15, .7, .5 + .5 * Math.cos(th - P.cliffA) * .9 + .22 * Math.sin(th * 3 + P.cliffQ)) * (.4 + P.K.cliff);
  for (const b of P.bays) { const d = angD(th, b.a) / (b.w * 1.4); c *= 1 - Math.exp(-d * d); }
  for (const h of P.heads) { const d = angD(th, h.a) / (h.w * 1.6); c = Math.max(c, Math.exp(-d * d) * P.K.cliff * 1.1); }
  return clamp01(c);
}
// the land's height inside the rim, at island-normalised (u, w) (about -1..1)
function innerH(P, u, w, t) {
  let h = 0, h2 = 0;
  for (const p of P.peaks) {
    const d = Math.hypot(u - p.u, w - p.w) / p.r; if (d >= 1) continue;
    const f = (1 - d * d); const v = f * f * p.h; // a bell: round top, steep shoulder, long foot (never a cone)
    if (v > h) { h2 = h; h = v; } else h2 = Math.max(h2, v);
  }
  h = h + h2 * .35;
  const rd = ridged(u * 2.1 + P.s, w * 2.1 - P.s, P.s);
  h *= .62 + .55 * rd;                                     // ridgelines and saddles between the summits
  h -= .07 * Math.max(0, vnoise(u * 7 + 3, w * 7, P.s + 5) - .45) * (1 - t); // gullies
  h = Math.max(0, h) * P.H + P.H * .1 * (1 - t * t) + 1.2;  // a low dome under it all: never a bare flat between summits
  if (P.K.crater) { const p = P.peaks[0], d = Math.hypot(u - p.u, w - p.w) / (p.r * .3); if (d < 1) h -= (1 - d * d) * P.H * .38; }
  if (P.K.terr > 0) { // limestone terraces: stepped bands with ramps between them, more on the rocky kinds
    const S = P.terrS, q = h / S, f = q - Math.floor(q), th = (Math.floor(q) + smooth(.35, .65, f)) * S;
    h = lerp(h, th, P.K.terr * smooth(.25, .65, vnoise(u * 2.5, w * 2.5, P.s + 9)) * smooth(2, 5, h));
  }
  return h;
}
// the ground at (t = 0 centre .. 1 the waterline .. 1.1 under the sea, bearing th)
function groundAt(P, t, th, x, z) {
  const u = x / (P.size * P.e), w = z / P.size, cl = cliffAt(P, th);
  if (t > 1) return { h: lerp(.15, -1.2, cl) - (t - 1) * 28, cl, beach: 0 };
  const edge = 1 - t, bw = lerp(.24, .035, cl);
  let hl = innerH(P, u, w, t);
  hl = Math.max(hl, cl * P.Hc * (1 + .4 * vnoise(th * 4, 1, P.s)) * smooth(-.05, .2, edge)); // the cliff top holds its height to the brink
  const s = smooth(0, bw, edge);
  const shelf = lerp(.18, -1.2, cl) + edge / bw * lerp(1.5, P.Hc, cl) * .35;
  return { h: lerp(shelf, hl, s), cl, beach: (1 - s) * (1 - cl) };
}

// ------------------------------------------------------------------ the mesh
class Tris {
  constructor() { this.p = []; this.c = []; this.m = []; }
  add(a, b, c, ca, cb, cc, ma, mb, mc) { this.p.push(...a, ...b, ...c); this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]); this.m.push(...ma, ...mb, ...mc); }
  // every triangle of a THREE geometry, moved by matrix M, in one colour and material
  geo(G, M, col, m = [0, 0, 0]) {
    const g = G.index ? G.toNonIndexed() : G, P = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); this.m.push(...m); }
    if (g !== G) g.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
// a unit gable roof: x -.5..5 along the ridge, z -.5..5 across, eaves at y 0, ridge at y 1
function gableGeo() {
  const P = [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.5, 1, 0], [.5, 1, 0]], F = [[0, 4, 5], [0, 5, 1], [3, 2, 5], [3, 5, 4], [0, 3, 4], [1, 5, 2]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.flat().flatMap((i) => P[i]), 3)); return g;
}
const TS = [0, .06, .13, .2, .27, .34, .41, .48, .55, .62, .68, .74, .79, .835, .875, .91, .94, .962, .978, .99, 1, 1.03, 1.1];
const C = (hex) => new THREE.Color(hex);

export function makeFarIsland(seed, o = {}) {
  const P = plan(seed, o), K = P.K, NS = o.seg ?? (P.size > 40 ? 72 : 56), NT = TS.length;
  const cos = Math.cos(P.rot), sin = Math.sin(P.rot);
  // the field: positions, heights and the facts the paint needs, ring by ring
  const V = [];
  for (let j = 0; j < NT; j++) for (let i = 0; i < NS; i++) {
    const th = i / NS * TAU + (j % 2) * (Math.PI / NS) * (j > 0 ? 1 : 0), t = TS[j], rc = coastR(P, th);
    const lx = Math.cos(th) * rc * t * P.e, lz = Math.sin(th) * rc * t;
    const G = groundAt(P, t, th, lx, lz);
    V.push({ x: lx * cos - lz * sin, z: lx * sin + lz * cos, h: G.h, t, th, cl: G.cl, beach: G.beach });
  }
  const at = (j, i) => V[j * NS + ((i % NS) + NS) % NS];
  // slope at each vertex from its ring neighbours
  for (let j = 0; j < NT; j++) for (let i = 0; i < NS; i++) {
    const v = at(j, i), a = at(Math.max(0, j - 1), i), b = at(Math.min(NT - 1, j + 1), i), c = at(j, i - 1), d = at(j, i + 1);
    const g1 = (b.h - a.h) / (Math.hypot(b.x - a.x, b.z - a.z) || 1), g2 = (d.h - c.h) / (Math.hypot(d.x - c.x, d.z - c.z) || 1);
    v.slope = Math.hypot(g1, g2);
  }
  const cs = { grass: C(K.grass), veg: C(K.veg), scrub: C(K.scrub), rock: C(K.rock), top: C(K.top), sand: C(K.sand), wet: C(K.wet), dark: C(K.rock).multiplyScalar(.62) };
  const tmp = new THREE.Color();
  // colour and material weights (rock, sand, plants) of a vertex
  const paint = (v) => {
    const hf = v.h / P.H, n = vnoise(v.x * .09, v.z * .09, P.s + 3), n2 = vnoise(v.x * .25, v.z * .25, P.s + 4);
    const steep = smooth(.55, 1.2, v.slope + (n2 - .5) * .3);
    let m;
    if (v.h < .45 + n2 * .3 && v.t > .9) { if (v.cl > .45 || steep > .5) { tmp.copy(cs.dark); m = [1, 0, 0]; } else { tmp.copy(cs.wet); m = [0, 1, 0]; } }
    else if (v.beach > .45 - n * .15 && steep < .6) { tmp.copy(cs.sand).lerp(cs.wet, smooth(.9, .2, v.h) * .3); m = [0, 1, 0]; }
    else if (steep > .5) { tmp.copy(cs.rock).lerp(cs.top, smooth(.5, .9, hf) * .5); m = [1, 0, 0]; }
    else {
      const lo = smooth(.62, .3, hf + (n - .5) * .3), hi = smooth(.72, .95, hf + (n - .5) * .25);
      tmp.copy(cs.scrub).lerp(cs.grass, lo).lerp(cs.top, hi * .85);
      const veg = clamp01((lo * .95 + (1 - hi) * .25) * K.vegK * (.55 + n2 * .7) - steep * .5);
      m = [hi * .7 + steep * .4, 0, veg];
    }
    return [tmp.r, tmp.g, tmp.b, m];
  };
  const T = new Tris(), pv = (v) => [v.x, v.h, v.z];
  const tri = (a, b, c) => { const A = paint(a), B = paint(b), Cc = paint(c); T.add(pv(a), pv(b), pv(c), A, B, Cc, A[3], B[3], Cc[3]); };
  // (paint returns [r, g, b, m]: the colour slots read the first three)
  const ctr = { x: 0, z: 0, h: innerH(P, 0, 0, 0), t: 0, th: 0, cl: 0, beach: 0, slope: 0 };
  for (let i = 0; i < NS; i++) tri(ctr, at(0, i + 1), at(0, i)); // (ring 0 sits at t = 0: a fan of degenerate slivers, harmless)
  for (let j = 0; j < NT - 1; j++) for (let i = 0; i < NS; i++) {
    const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i), d = at(j + 1, i + 1);
    if (j % 2) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
  }
  // --- the finishes: a village above the best bay, a temple or tower on the top, cypresses, sea stacks
  const R = P.R, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), P3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const local = (th, t) => { const rc = coastR(P, th), lx = Math.cos(th) * rc * t * P.e, lz = Math.sin(th) * rc * t; return { x: lx * cos - lz * sin, z: lx * sin + lz * cos, lx, lz }; };
  const hAt = (th, t) => { const q = local(th, t); return groundAt(P, t, th, q.lx, q.lz).h; };
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(.5, .5, 1, 6), cone = new THREE.ConeGeometry(.5, 1, 5), gable = gableGeo();
  const put = (G, x, y, z, sx, sy, sz, ry, col, m) => { Q.setFromAxisAngle(UP, ry); M.compose(P3.set(x, y, z), Q, S3.set(sx, sy, sz)); T.geo(G, M, typeof col === 'string' ? C(col) : col, m); };
  const big = P.size > 30 || o.town;
  if (big && R() < (o.town ? 1 : .75) && (P.kind !== 'volcanic' || o.town)) {
    const b = P.bays[0], white = P.kind === 'dry' || R() < .5;
    let n = o.town ? 26 : 8 + Math.floor(R() * 6);
    for (let k = 0; k < n * 3 && n > 0; k++) {
      const th = b.a + (R() - .5) * b.w * 2.2, t = .6 + R() * .3, q = local(th, t), h = hAt(th, t);
      if (h < .8 || h > P.H * .6) continue;
      const w = 1.6 + R() * 1.4, d = 1.5 + R() * 1.2, hh = 1.4 + R() * 1.2, ry = Math.atan2(q.x, q.z) + (R() - .5) * .5;
      const wall = white ? (R() < .8 ? '#f3efe6' : '#e8dcc4') : ['#e6d6b4', '#d8c4a0', '#efe4cc'][Math.floor(R() * 3)];
      put(box, q.x, h - .4 + hh / 2, q.z, w, hh + .8, d, ry, wall, [0, 0, 0]);
      if (white && R() < .2) put(new THREE.SphereGeometry(.5, 6, 3, 0, TAU, 0, Math.PI / 2), q.x, h + hh + .35, q.z, w * .6, w * .45, w * .6, 0, '#4a78b0', [0, 0, 0]); // a blue dome
      else if (!white) put(gable, q.x, h + hh + .4, q.z, w * 1.15, .55 + d * .18, d * 1.15, ry, R() < .8 ? '#bc5a33' : '#a84a2c', [0, 0, 0]);
      n--;
    }
  }
  // the summit: a small temple (stylobate, columns, roof and pediment) or a round watchtower
  if (big && R() < .7) {
    const p = P.peaks[0], ux = p.u * P.size * P.e, uz = p.w * P.size, x = ux * cos - uz * sin, z = ux * sin + uz * cos;
    let h = Infinity; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; h = Math.min(h, innerH(P, p.u + Math.cos(a) * .05, p.w + Math.sin(a) * .05, .2)); }
    if (P.K.crater) h = innerH(P, p.u + .32 * p.r, p.w, .3);
    const ry = R() * TAU, mk = '#eee8d8';
    if (R() < .65 && !P.K.crater) {
      const L = 7, W = 4.2;
      put(box, x, h + .1, z, L + 1, .9, W + 1, ry, '#d8ccb0', [0, 0, 0]);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const a = -L / 2 + .5 + i * (L - 1) / 4; const cx = x + Math.cos(ry) * a + Math.sin(ry) * s * (W / 2 - .4), cz = z - Math.sin(ry) * a + Math.cos(ry) * s * (W / 2 - .4); if (i === 3 && s > 0 && R() < .6) continue; put(cyl, cx, h + .55 + 1.6, cz, .55, 3.2, .55, 0, mk, [0, 0, 0]); }
      put(box, x, h + .55 + 3.4, z, L + .2, .5, W + .2, ry, mk, [0, 0, 0]);
      put(gable, x, h + .55 + 3.65, z, L + .4, 1.3, W + .5, ry, '#e2d6bc', [0, 0, 0]);
    } else {
      put(cyl, x, h + 2.4, z, 2.2, 5.2, 2.2, 0, '#cfc2a4', [0, 0, 0]);
      put(cyl, x, h + 5.2, z, 2.6, .5, 2.6, 0, '#b8aa8c', [0, 0, 0]);
    }
  }
  // cypresses and pines: dark spires in small groups on the green slopes (real silhouettes against the sky)
  if (K.vegK > .4) for (let g = 0, ng = 2 + Math.floor(R() * 4); g < ng; g++) {
    const th = R() * TAU, t = .3 + R() * .5;
    for (let k = 0, nk = 2 + Math.floor(R() * 4); k < nk; k++) {
      const th2 = th + (R() - .5) * .25, t2 = t + (R() - .5) * .1, q = local(th2, t2), h = hAt(th2, t2), hh = 4 + R() * 3.5;
      put(cone, q.x, h + hh / 2 - .3, q.z, 1.3, hh, 1.3, R() * 3, R() < .5 ? WORLD.pine : WORLD.leafDark, [0, 0, .25]);
    }
  }
  // sea stacks off the cliffs
  let stacks = 0;
  for (let k = 0; k < 24 && stacks < 3; k++) {
    const th = R() * TAU; if (cliffAt(P, th) < .6) continue;
    const t = 1.05 + R() * .1, q = local(th, t), hh = 2.5 + R() * P.Hc * .7, r = 1.8 + R() * 1.8;
    const G = new THREE.CylinderGeometry(.62, 1, 1, 7, 2).toNonIndexed(), pa = G.attributes.position; // (a chunky stack: tapered, its top and sides knocked about)
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), f = .8 + hash(Math.round(x * 50), Math.round(z * 50) + Math.round(y * 9), seed + k) * .4; pa.setXYZ(i, x * f, y > .4 ? y + (hash(Math.round(x * 40), Math.round(z * 40), k) - .5) * .5 : y, z * f); }
    put(G, q.x, hh * .4 - 1.2, q.z, r, hh * .5 + 1.2, r * .85, R() * TAU, cs.rock.clone().multiplyScalar(.85), [.25, 0, 0]); G.dispose(); stacks++;
  }
  box.dispose(); cyl.dispose(); cone.dispose(); gable.dispose();
  const mesh = new THREE.Mesh(T.build(), islandMaterial());
  mesh.castShadow = false; mesh.receiveShadow = false;
  const g = new THREE.Group(); g.add(mesh); g.name = 'farIsland';
  g.userData.isle = { P, NS, coast: (th) => coastR(P, th - 0) };
  g.userData.ringSpec = { P, cos, sin };
  return g;
}

// ------------------------------------------------------------------ the island's paint
let isleMat = null;
export function islandMaterial() {
  if (isleMat) return isleMat;
  isleMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), flatShading: true });
  isleMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aM; varying vec3 vIM; varying vec3 vIW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvIM = aM; vIW = (modelMatrix * vec4(transformed, 1.)).xyz - (modelMatrix * vec4(0., 0., 0., 1.)).xyz + vec3(0., modelMatrix[3].y, 0.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vIM; varying vec3 vIW;
float ih(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ivn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ih(i), ih(i + vec2(1, 0)), f.x), mix(ih(i + vec2(0, 1)), ih(i + vec2(1, 1)), f.x), f.y); }
${TONE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 w = vIW; vec3 fn = normalize(cross(dFdx(w), dFdy(w))); if (fn.y < 0.) fn = -fn;
  float steep = clamp((1. - fn.y) * 1.8, 0., 1.);
  vec2 hz = vec2(w.x + w.z * .37, w.z - w.x * .21);             // (a grid that never lines up with the coast's rings)
  float g = ih(floor(hz * 2.2)), n1 = ivn(hz * .18), n2 = ivn(hz * .55 + 4.);
  float f = .5 + (n1 - .5) * .3 + (g - .5) * .07;
  float rock = vIM.x, sand = vIM.y, veg = vIM.z;
  if (rock > .05) { // strata: dark seams and lit ledges stepped up the faces, a crack now and then
    float sb = fract(w.y * .42 + n1 * 1.1 + n2 * .4);
    float st = sb < .13 ? -.32 : (sb < .26 ? .16 : (sb > .84 ? -.1 : 0.));
    float crack = step(.9, ivn(vec2((w.x - w.z) * .9, w.y * .25 + 3.))) * steep;
    f += rock * (mix((g - .5) * .2, st, steep) - crack * .25);
  }
  if (sand > .05) f += sand * (step(.84, fract(dot(w.xz, vec2(.31, .19)) + n1 * 1.7)) * .12 + (g > .93 ? .12 : 0.));
  if (veg > .05) { // round clumps of maquis, olive and pine: each lit across its cap, dark under it, a shadow below
    vec2 q = ${GLSL_SCREEN('w.x', 'w.z')} * 1.41421 * vec2(.62, .78); q.x += floor(q.y) * .5;
    vec2 c = floor(q); float hc = ih(c + 7.);
    vec2 fr = fract(q) - .5 - (vec2(ih(c + 3.), ih(c + 5.)) - .5) * .4;   // each clump off the cell's centre: no rows
    float rad = .2 + hc * .22 * (.6 + veg * .6), d = length(fr * vec2(1., 1.2));
    if (hc < veg * 1.05 && d < rad) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22, .36, .2) * (.9 + n2 * .3), .78); f = fr.y > rad * .2 ? .82 + hc * .1 : (fr.y < -rad * .45 ? .12 : .5); }
    else if (hc < veg * 1.05 && d < rad + .12 && fr.y < 0.) f = .1;
  }
  diffuseColor.rgb = wpTone(diffuseColor.rgb, f); }`);
  };
  isleMat.customProgramCacheKey = () => 'farIsle';
  return isleMat;
}

// ------------------------------------------------------------------ the shallows and the surf round an island
// sea: the uniforms of the sea it lies on ({uT, uSpeed, uStorm}): the ring rides the same swell (ferry.js seaMaterial)
const RING_T = [.94, .975, 1, 1.025, 1.06, 1.12, 1.2, 1.32];
export function shallowRing(isl, sea) {
  const { P, cos, sin } = isl.userData.ringSpec, NS = 72;
  const pos = [], at = [], idx = [];
  for (let j = 0; j < RING_T.length; j++) for (let i = 0; i < NS; i++) {
    const th = i / NS * TAU, rc = coastR(P, th), cl = cliffAt(P, th);
    // under a cliff the shallows are a narrow band; off a beach they run wide
    const t = RING_T[j] <= 1 ? RING_T[j] : 1 + (RING_T[j] - 1) * lerp(1.15, .35, cl);
    const lx = Math.cos(th) * rc * t * P.e, lz = Math.sin(th) * rc * t;
    pos.push(lx * cos - lz * sin, 0, lx * sin + lz * cos);
    at.push((RING_T[j] - 1) / .32, cl, th);
  }
  for (let j = 0; j < RING_T.length - 1; j++) for (let i = 0; i < NS; i++) { const a = j * NS + i, b = j * NS + (i + 1) % NS, c = a + NS, d = b + NS; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx);
  const u = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLight: { value: new THREE.Color(1, 1, 1) } }]);
  u.uT = sea.uT; u.uSpeed = sea.uSpeed; u.uStorm = sea.uStorm; if (sea.uLight) u.uLight = sea.uLight;
  const m = new THREE.ShaderMaterial({
    uniforms: u, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform float uT; uniform float uSpeed; uniform float uStorm; attribute vec3 aR; varying vec3 vR; varying vec2 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.); float z = wp.z + uT * uSpeed;
        float h = sin(wp.x * .17 + z * .11 + uT * .9) * .32 + sin(wp.x * -.07 + z * .21 + uT * 1.3) * .24 + sin((wp.x + z) * .43 + uT * 2.1) * .1;
        h *= (1. + uStorm * 1.3) * (1. - .45 * smoothstep(.3, -.1, aR.x));    // calmer in the lee of the land
        wp.y = h + .3; vR = aR; vW = wp.xz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform vec3 uLight; varying vec3 vR; varying vec2 vW;
      #include <fog_pars_fragment>
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float bay(vec2 a){ a = floor(a); return fract(dot(a, vec2(.5, a.y * .75))); }
      void main(){
        vec2 px = floor(vW * 1.5); float g = h1(px), b = bay(px) * .25 + bay(px * .5);
        float s = vR.x, th = vR.z;
        // the swash: the surf line washes up and back; broken into runs along the shore
        float sw = .03 * sin(uT * 1.1 + th * 3.) + .02 * sin(uT * 1.7 - th * 7.);
        float run = step(.35, h1(vec2(floor(th * 22. + uT * .4), 3.)));
        float foam = step(s, .02 + sw + g * .03) * step(-.12, s);                              // the white edge on the sand
        float foam2 = step(abs(s - .1 - sw * 2. - (g - .5) * .03), .022) * run;               // a broken second line
        float roll = step(.88, fract(s * 3. - uT * .35 + h1(vec2(floor(th * 9.), 1.)) * 2.)) * step(s, .55) * step(.45, g);
        vec3 shallow = vec3(.47, .76, .70), mid = vec3(.25, .6, .66);
        vec3 c = mix(shallow, mid, step(.28 + (b - .5) * .1, s));
        float a = (1. - smoothstep(.25, 1., s + (b - .5) * .18)) * .85;
        a = floor(a * 4. + b * .9) / 4.;                                                     // stepped, dithered alpha (pixel water)
        float f = clamp(foam + foam2 * .85 + roll * .55, 0., 1.);
        c = mix(c, vec3(.95, .98, .96), f); a = max(a, f * .95);
        gl_FragColor = vec4(c * uLight, a);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; mesh.frustumCulled = false;
  isl.add(mesh); isl.userData.ring = mesh;
  return mesh;
}
