// Streams the world around the player in 64-unit chunks: terrain mesh, ground colours, trees, rocks, grass.
// The look is painted in two layers: baked vertex colours (biome palettes blended across borders, relief shading,
// snow caps) and a per-pixel ground shader (grass, sand, rock strata, crisp roads, painted cliffs over river banks).
// Everything added for looks is purely visual: no colliders, no changes to heights the game reads.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { toonRamp } from './render.js';

export const CS = 64, RES = 32, STEP = CS / RES; // 2 units between vertices
const V = RES + 1, G = RES + 3; // vertices per side; sampled grid with a one-vertex ring for normals

const col = (c) => new THREE.Color(c);
const PAL = {
  [T.B.SEA]: ['#d6c495', '#c9b686'], [T.B.BEACH]: ['#e8d6a2', '#dcc890', '#efdfb2'], [T.B.MEADOW]: ['#5c8741', '#6f994d', '#7fa757'],
  [T.B.OLIVE]: ['#828e50', '#929c5c', '#768149'], [T.B.FARM]: ['#b39e5f', '#9b9556', '#c3ad6b'], [T.B.FOREST]: ['#426535', '#4f733e', '#3a5730'],
  [T.B.PINE]: ['#496042', '#556e4c', '#3f553b'], [T.B.SCRUB]: ['#ab9c66', '#9f915e', '#b8a874'], [T.B.ROCK]: ['#9a9282', '#a8a090', '#8a8274'],
  [T.B.SNOW]: ['#eef2f6', '#e2e9f0', '#f7f9fb'], [T.B.MARSH]: ['#5d724c', '#6b8256', '#536945'], [T.B.DARK]: ['#5c5c66', '#51515b', '#67676e'],
  [T.B.GARDEN]: ['#78a757', '#86b662', '#6b9a50'], [T.B.VOLCANIC]: ['#4d3c3a', '#433533', '#5c4743'], [T.B.HEROES]: ['#8a7656', '#816e50', '#958262'],
};
const PALC = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, v.map(col)]));
const ROAD = col('#b9a072'), ROAD2 = col('#a99064'), STONE = col('#b0a796'), PAVEC = col('#c4bcaa'), CLIFF = col('#8c8274'), CLIFF2 = col('#746b60');
const WET = col('#c4ae80'), SHALLOW = col('#86c2ae'), DEEP = col('#3c6f86'), LAKEBED = col('#5f7f62');
const LITTER = col('#6e5a34'), SNOWC = col('#eef3f8'), COOL = col('#728779'), WARM = col('#aea862'), SHORE_ROCK = col('#7d776e');
// round 20 (Roy: the grass a bit more real, 20-30% less toy-like): the greens above are ~28% less saturated than before, and
// meadows and olive land get sun-dried straw-olive patches and deeper green hollows (dryness), their tufts drying with them
const DRY = col('#a49c5c'), LUSH = col('#4d7039');
const dryness = (x, z) => T.perlin(x / 64 - 21, z / 64 + 5) + T.perlin(x / 17 + 3, z / 17 - 11) * .35;
const GRASSY = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FARM, T.B.FOREST, T.B.PINE, T.B.SCRUB, T.B.MARSH, T.B.GARDEN, T.B.HEROES]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ vegetation geometry (merged, vertex coloured)
function part(geo, color, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (o.round) { const p = g.attributes.position.array, nn = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { const L = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; nn[i] = p[i] / L; nn[i + 1] = p[i + 1] / L; nn[i + 2] = p[i + 2] / L; } }
  if (o.lump) { lump(g, o.lump, o.seed ?? (o.x || 0) * 7.3 + (o.y || 0) * 3.1 + (o.z || 0) * 5.7, o.flat); if (!o.round) g.computeVertexNormals(); }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
  g.applyMatrix4(m);
  const c = col(color), n = g.attributes.position.count, cs = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  if (o.shade) shadeFacets(g, o.shade, o.seed || n, o.band);
  return g;
}
// corners pushed in and out by a hash of where they sit: a corner shared by several facets moves once, so no cracks
function lump(g, amt, seed, flat) {
  const p = g.attributes.position.array, q = (v) => Math.round(v * 1e3);
  for (let i = 0; i < p.length; i += 3) {
    const k = 1 + (T.hash2(q(p[i]) * .0173 + seed, q(p[i + 1]) * .0131 + q(p[i + 2]) * .0071) - .5) * amt;
    p[i] *= k; p[i + 2] *= k; if (!flat) p[i + 1] *= k;
  }
}
// leafy canopies: every facet gets its own tone (sunlit tops, dark undersides, a little jitter) so foliage reads as clumps of leaves
// band = [y0, y1]: the crown is also shaded in a few hard steps by height (shadowed skirt, sunlit warm crown)
function shadeFacets(g, amt, seed, band) {
  const p = g.attributes.position.array, c = g.attributes.color.array, R = T.mulberry(seed * 31 + 7);
  for (let t = 0; t < p.length; t += 9) {
    const ax = p[t + 3] - p[t], ay = p[t + 4] - p[t + 1], az = p[t + 5] - p[t + 2], bx = p[t + 6] - p[t], by = p[t + 7] - p[t + 1], bz = p[t + 8] - p[t + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, L = Math.hypot(nx, ny, nz) || 1;
    const up = ny / L * .5 + .5, side = (-nx / L) * .5 + .5;
    let f = .66 + .42 * Math.pow(up, 1.4) + (side - .5) * .1;
    f = 1 + (f - 1) * amt; f *= .92 + R() * .16;
    let cool = up < .35 ? .04 * amt : 0, warm = 0; // undersides lean blue-green
    if (band) {
      const h = Math.min(1, Math.max(0, ((p[t + 1] + p[t + 4] + p[t + 7]) / 3 - band[0]) / (band[1] - band[0]))), s = Math.min(3, Math.floor(h * 4 + R() * .5)) / 3;
      f *= .64 + s * .46; warm = s * .07 * (band[2] ?? 1); cool += (1 - s) * .06;
    }
    for (let v = 0; v < 9; v += 3) { c[t + v] *= f * (1 - cool + warm); c[t + v + 1] *= f * (1 + warm * .4); c[t + v + 2] *= f * (1 + cool * 2 - warm * 1.6); }
  }
}
function merge(parts) {
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3); let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); cl.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  g.computeBoundingSphere(); return g;
}
const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const coneG = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const S = 1; // canopy shading strength

// ------------------------------------------------------------------ trees: limbs and lumpy leaf clumps, crowns shaded in bands.
// Each species has two shapes (v = 0, 1); the chunk picks one per tree by position. Budgets (triangles) stay near the old ones
// times ~1.5, because a wood holds dozens of each per chunk.
const UPV = new THREE.Vector3(0, 1, 0);
// a tapering open tube from a to b: trunks, branches, roots
function limb(a, b, r0, r1, color, seg = 5) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return part(g, color, { shade: .55, seed: a[0] * 9 + b[2] * 5 + L });
}
// a bent trunk through pts with radii rs; knuckles (lumpy knots) hide the joints and make it gnarled
function trunk(P, pts, rs, color, seg, knot = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    P.push(limb(pts[i], pts[i + 1], rs[i], rs[i + 1], color, seg));
    if (knot && i < pts.length - 2) P.push(part(ico(rs[i + 1] * knot, 0), color, { x: pts[i + 1][0], y: pts[i + 1][1], z: pts[i + 1][2], lump: .5, shade: .6 }));
  }
}
// root flares spreading from the foot of the trunk
function roots(P, n, r, len, color, R, seg = 3) {
  color = col(color).multiplyScalar(.75); // in the trunk's shade
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R() * .8, L = len * (.75 + R() * .5); P.push(limb([Math.cos(a) * r * .4, r * 1.3, Math.sin(a) * r * .4], [Math.cos(a) * L, -.04, Math.sin(a) * L], r * .75, r * .2, color, seg)); }
}
// a leaf clump: d = 1 for big round masses (smooth light bands), 0 for small faceted tufts
const leaf = (r, d, color, o) => part(ico(r, d), color, { shade: .75, round: true, lump: d > 0 ? .34 : .45, ...o });
const deg = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

function oakG(v) {
  const R = T.mulberry(31 + v * 17), P = [], bark = '#56402e', bark2 = '#4a3828', top = v ? 2.0 : 1.75, W = .78, band = [1.9, v ? 4.3 : 3.9];
  const deg = (a, r) => [Math.cos(a) * r * (v ? 1.2 : 1), Math.sin(a) * r * (v ? .8 : 1)]; // the second shape: a lopsided, spreading crown
  trunk(P, [[0, 0, 0], [.06, top * .55, .02], [v ? -.12 : .1, top, .05]], [.3, .23, .19], bark, 7);
  roots(P, 5, .12, .5, bark2, R);
  const tx = v ? -.12 : .1;
  // main limbs out towards the crown masses
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + .4, W * .95); P.push(limb([tx, top - .1, .05], [x * .75, top + .75 + (i % 2) * .25, z * .75], .13, .05, bark, 4)); }
  // a dark skirt of low clumps, the main masses, a sunlit dome and bright leaf flecks on top
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .9, W * 1.05); P.push(leaf(.7, 0, '#2a4c26', { x, y: top + .55, z, sy: .62, band })); }
  const mids = ['#3d6e32', '#4a7f3a', '#447834', '#53893e'];
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + .4 + R() * .3, W * (1 + R() * .15)); P.push(leaf(.86 + R() * .1, 1, mids[i], { x, y: top + 1.1 + R() * .25, z, sy: .85, band })); }
  P.push(leaf(.9, 1, '#5a9444', { x: v ? -.2 : .1, y: top + 1.75, z: -.05, sy: .8, band }));
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.3 + R(), .45 + R() * .3); P.push(leaf(.34 + R() * .08, 0, i % 2 ? '#7fb256' : '#8cbf5e', { x, y: top + 2.1 + R() * .2, z, sy: .7, band })); }
  return merge(P);
}
function oliveG(v) {
  const R = T.mulberry(57 + v * 13), P = [], bark = '#6b5a48', bark2 = '#857260', band = [1.45, 2.75, .15];
  // gnarled, twisted, often split trunk with knots, and a swollen foot
  if (v) { trunk(P, [[-.05, 0, 0], [-.32, .7, .18], [-.4, 1.45, .05]], [.2, .15, .09], bark, 5, 1.3); trunk(P, [[.08, 0, 0], [.38, .75, -.18], [.45, 1.5, -.1]], [.19, .14, .08], bark2, 5, 1.3); }
  else trunk(P, [[0, 0, 0], [.22, .45, .08], [-.04, .95, .16], [.24, 1.4, .02]], [.27, .21, .17, .11], bark, 5, 1.3);
  P.push(part(ico(.36, 0), bark, { y: .12, sy: .45, lump: .5, shade: .6 }));
  roots(P, 3, .13, .5, bark2, R);
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .3, .8); P.push(limb([v ? (i % 2 ? .45 : -.4) : .24, 1.4, 0], [x, 1.85 + R() * .2, z], .08, .03, bark2, 3)); }
  // a loose crown of silvery grey-green tufts, open enough for the branches to show
  for (let i = 0; i < 2; i++) P.push(leaf(.62, 0, i ? '#8a9c7a' : '#6f8366', { x: (v ? -.1 : .15) + (i - .5) * .5, y: 2.05 + i * .12, z: (v ? .1 : -.1) - (i - .5) * .3, sy: .6, band }));
  const cols = ['#6a7e5a', '#90a27a', '#768a66', '#a5b590', '#869a74', '#627556'];
  for (let i = 0; i < 6; i++) { const [x, z] = deg(i * 1.05 + (R() - .5) * .9, .55 + R() * .4); P.push(leaf(.42 + R() * .2, 0, cols[i], { x, y: 1.85 + R() * .5, z, sy: .55 + R() * .15, ry: R() * 3, lump: .35, band })); }
  P.push(leaf(.24, 0, '#c6cfbc', { x: .2, y: 2.45, z: -.15, sy: .6, band }));
  return merge(P);
}
function cypressG(v) {
  const R = T.mulberry(73 + v * 11), P = [], H = v ? 5.4 : 6.1, band = [.4, H];
  P.push(limb([0, 0, 0], [0, .8, 0], .15, .1, '#5b4632', 5));
  roots(P, 3, .1, .35, '#5b4632', R);
  // a dense flame-shaped spire, its surface broken into lumps
  const prof = (v ? [[.04, .3], [.5, .6], [.7, 1.3], [.74, 2.1], [.66, 3.0], [.5, 3.9], [.3, 4.7], [.03, H]] : [[.04, .3], [.44, .6], [.6, 1.3], [.64, 2.2], [.58, 3.2], [.46, 4.1], [.3, 5.0], [.03, H]]).map(([r, y]) => new THREE.Vector2(r, y));
  P.push(part(new THREE.LatheGeometry(prof, 7), '#2e5436', { lump: .32, flat: true, seed: 3 + v, shade: S, band }));
  // bulges of foliage up the sides and a lighter tip
  const bulge = ['#356040', '#3f6a46', '#49764c'];
  for (let i = 0; i < 4; i++) { const y = 1.4 + i * (H - 2.2) / 4, a = i * 2.4 + v; P.push(leaf(.4 - i * .05, 0, bulge[i % 3], { x: Math.cos(a) * .42, y, z: Math.sin(a) * .42, sy: 2.2, band })); }
  P.push(leaf(.17, 0, '#5f8f58', { y: H - .55, sy: 1.8, band }));
  return merge(P);
}
function stonepineG(v) {
  const R = T.mulberry(91 + v * 19), P = [], bark = '#7a5234', bark2 = '#93664a', top = v ? 4.0 : 3.5, lean = v ? -.45 : .35, band = [top + .1, top + 1.4];
  // a tall bare trunk with a slight lean, forking into a few bare limbs under the umbrella
  trunk(P, [[0, 0, 0], [lean * .3, top * .5, .05], [lean, top - .3, .1]], [.22, .17, .14], bark, 6);
  roots(P, 3, .12, .5, bark2, R);
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .5, 1.2); P.push(limb([lean, top - .4, .1], [lean * .6 + x, top + .3, z], .1, .04, bark2, 4)); }
  // umbrella: a broad flat dome of clumps, dark underneath, sunlit on top
  const W = v ? 1.05 : 1.25, mids = ['#3a5c33', '#45683a', '#3f6236', '#4d7240'];
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + R() * .4, W); P.push(leaf(1.0 + R() * .12, 1, mids[i], { x: lean * .6 + x, y: top + .45 + R() * .15, z, sy: .4, band })); }
  P.push(leaf(1.05, 1, '#557a44', { x: lean * .6, y: top + .7, z: 0, sy: .38, band }));
  for (let i = 0; i < 2; i++) { const [x, z] = deg(i * 3.14 + .8, W * .9); P.push(leaf(.6, 0, '#2c4628', { x: lean * .6 + x, y: top + .2, z, sy: .4, band })); }
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + R(), .7); P.push(leaf(.34, 0, '#6e9654', { x: lean * .6 + x, y: top + 1.0, z, sy: .45, band })); }
  return merge(P);
}
function pineG(v) {
  const R = T.mulberry(113 + v * 7), P = [], H = v ? 5.2 : 4.6, band = [1.1, H];
  P.push(limb([0, 0, 0], [0, 1.4, 0], .17, .1, '#4e3a2a', 5));
  roots(P, 3, .12, .45, '#4e3a2a', R);
  // drooping tiers with ragged rims, darker below
  const n = v ? 6 : 5, cols = ['#22422c', '#294b35', '#30553c', '#375e44', '#3f684b', '#487252'];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y0 = 1.0 + t * (H - 2.0), r = (1.35 - t * 1.0) * (v ? .9 : 1), h = 1.25 - t * .35;
    const g = new THREE.ConeGeometry(r, h, 8, 2, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (Math.abs(p.getY(k)) < 1e-4) { p.setX(k, p.getX(k) * .78); p.setZ(k, p.getZ(k) * .78); } // the skirt flares: needles droop
    P.push(part(g, cols[i], { y: y0 + h / 2, ry: i * .7 + R(), lump: .22, seed: i * 5 + v, shade: S, band }));
  }
  return merge(P);
}
function deadG(v) {
  const R = T.mulberry(131 + v * 23), P = [], bark = '#47403b', bark2 = '#5e5650';
  trunk(P, v ? [[0, 0, 0], [-.15, .9, .1], [.1, 1.7, 0], [-.05, 2.3, -.1]] : [[0, 0, 0], [.12, 1.0, .05], [-.06, 1.9, .12], [.14, 2.7, 0]], [.2, .15, .1, .05], bark, 5, 1.2);
  roots(P, 3, .1, .5, bark2, R);
  // crooked bare branches, some forked, one broken short
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + R(), y = 1.0 + i * .32, L = i === 2 ? .35 : .7 + R() * .4, [x, z] = deg(a, L), e = [x, y + .3 + R() * .5, z];
    P.push(limb([0, y, 0], e, .07 - i * .008, .02, i % 2 ? bark2 : bark, 4));
    if (i !== 2 && i % 2 === 0) { const [x2, z2] = deg(a + .7, .35); P.push(limb(e, [e[0] + x2, e[1] + .35, e[2] + z2], .025, .01, bark, 3)); }
  }
  return merge(P);
}
// date palm for the coasts: a ringed trunk curving away from the sea wind and a crown of arching fronds
function palmG(v) {
  const R = T.mulberry(151 + v * 29), P = [], bark = '#8a6e4c', bark2 = '#6e5638', H = v ? 5.2 : 4.4, lean = v ? .9 : -.6;
  const pt = (t) => [lean * t * t, H * t, lean * .3 * t * t];
  for (let i = 0; i < 6; i++) { const a = pt(i / 6), b = pt((i + 1) / 6); P.push(limb(a, b, .2 - i * .015, .185 - i * .015, i % 2 ? bark : bark2, 6)); P.push(part(cyl(.215 - i * .015, .215 - i * .015, .1, 6), bark2, { x: b[0], y: b[1] - .06, z: b[2] })); }
  const top = pt(1), greens = ['#3e7a34', '#4c8a3c', '#35692e', '#5a9846'];
  for (let i = 0; i < 9; i++) { // each frond: three flat blades bending further down the further out they go
    const a = i / 9 * Math.PI * 2 + R() * .3, ca = Math.cos(a), sa = Math.sin(a); let x = top[0], y = top[1], z = top[2], pitch = .55 + R() * .3 - (i % 3 === 0 ? .4 : 0);
    for (let s = 0; s < 3; s++) {
      const L = .8 - s * .1, nx = x + ca * Math.cos(pitch) * L, ny = y + Math.sin(pitch) * L, nz = z + sa * Math.cos(pitch) * L;
      P.push(part(new THREE.BoxGeometry(L, .03, .52 - s * .13), greens[(i + s) % 4], { x: (x + nx) / 2, y: (y + ny) / 2, z: (z + nz) / 2, rz: pitch, ry: -a, shade: .7, seed: i * 3 + s }));
      x = nx; y = ny; z = nz; pitch -= .5 + R() * .15;
    }
  }
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + v; P.push(part(ico(.15, 0), '#c8822a', { x: top[0] + Math.cos(a) * .3, y: top[1] - .3, z: top[2] + Math.sin(a) * .3, sy: 1.4 })); } // dates
  P.push(part(ico(.28, 0), '#5a7a2e', { x: top[0], y: top[1] + .1, z: top[2] }));
  return merge(P);
}
// oriental plane by water and on village greens: a stout pale trunk with peeling bark under a huge rounded crown
function planeG(v) {
  const R = T.mulberry(171 + v * 31), P = [], bark = '#8c8270', bark2 = '#b8ae96', top = v ? 2.6 : 2.3, W = v ? 1.5 : 1.3, band = [2.4, 5.6];
  trunk(P, [[0, 0, 0], [.1, top * .5, -.05], [-.05, top, .08]], [.42, .32, .26], bark, 8);
  roots(P, 6, .18, .8, bark, R);
  for (let i = 0; i < 7; i++) P.push(part(ico(.15 + R() * .08, 0), bark2, { x: Math.cos(i * 2.3) * .3, y: .4 + i * .28, z: Math.sin(i * 2.3) * .3, sx: .6, sz: .6, sy: 1.3 })); // pale patches
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + .3; P.push(limb([0, top - .2, 0], [Math.cos(a) * W, top + 1 + (i % 2) * .4, Math.sin(a) * W], .16, .07, bark, 5)); }
  const mids = ['#4a8a3a', '#57983f', '#3f7a33', '#62a246', '#4f9040'];
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .7; P.push(leaf(.9, 0, '#2e5a28', { x: Math.cos(a) * W * 1.1, y: top + .7, z: Math.sin(a) * W * 1.1, sy: .6, band })); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + R() * .4; P.push(leaf(1.05 + R() * .15, 1, mids[i], { x: Math.cos(a) * W, y: top + 1.5 + R() * .3, z: Math.sin(a) * W, sy: .82, band })); }
  P.push(leaf(1.15, 1, '#6aac4c', { y: top + 2.3, sy: .8, band }));
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + R(); P.push(leaf(.4, 0, '#8cc460', { x: Math.cos(a) * .7, y: top + 2.9, z: Math.sin(a) * .7, sy: .7, band })); }
  return merge(P);
}
// Greek fir high in the mountains: tall, narrow and dark, its tiers drooping at the tips
function firG(v) {
  const R = T.mulberry(191 + v * 13), P = [], H = v ? 7.2 : 6.2, band = [.6, H];
  P.push(limb([0, 0, 0], [0, .9, 0], .2, .14, '#4a3a2c', 6));
  roots(P, 3, .12, .45, '#4a3a2c', R);
  const n = v ? 8 : 7, cols = ['#1e3a2e', '#224034', '#27483a', '#2c5040', '#325846', '#38604c', '#3e6852', '#467258'];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y0 = .7 + t * (H - 1.6), r = 1.15 - t * .95, h = 1.1 - t * .3;
    const g = new THREE.ConeGeometry(r, h, 7, 1, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (Math.abs(p.getY(k) + h / 2) < 1e-4) p.setY(k, p.getY(k) - .12);
    P.push(part(g, cols[i], { y: y0 + h / 2, ry: i * .9 + R(), lump: .18, seed: i * 7 + v, shade: S, band }));
  }
  P.push(part(coneG(.12, .7, 5), '#4c7a5c', { y: H - .1 }));
  return merge(P);
}
// limestone crags of the rugged country (terrain.js ruggedAt): a stack of strata, or a broad tilted outcrop
const LIME = ['#a39b8c', '#958d7e', '#b3ab9a', '#8a8274'];
function cragG() {
  const R = T.mulberry(211), P = [];
  let y = 0, w = 2.6, d = 2.2;
  for (let i = 0; i < 4; i++) {
    const h = 1.1 + R() * .5;
    P.push(part(new THREE.BoxGeometry(w, h, d, 2, 1, 2), LIME[i % 4], { x: (R() - .5) * .3, y: y + h / 2, z: (R() - .5) * .3, ry: R() * .6, lump: .22, seed: i * 5 + 1, shade: .9 }));
    y += h * .92; w *= .78; d *= .8;
  }
  P.push(part(ico(.5, 0), '#6f8a4a', { y: y + .1, sy: .4, lump: .3 })); // scrub on top
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + R(); P.push(part(ico(.45 + R() * .2, 0), LIME[3], { x: Math.cos(a) * 1.8, y: .2, z: Math.sin(a) * 1.8, sy: .7, lump: .4, shade: .9 })); }
  return merge(P);
}
function outcropG() {
  const R = T.mulberry(227), P = [];
  P.push(part(ico(1.6, 1), LIME[1], { y: .6, sx: 1.5, sy: .95, sz: 1.05, rz: .25, lump: .25, shade: .9 }));
  P.push(part(ico(1.1, 1), LIME[2], { x: -.9, y: 1.1, z: .3, sx: 1.2, sy: 1.05, rz: -.2, lump: .3, shade: .9 }));
  P.push(part(new THREE.BoxGeometry(2.2, .5, 1.6), LIME[0], { x: .5, y: 1.85, z: -.2, ry: .4, rz: .12, lump: .2, shade: .9 }));
  P.push(part(ico(.55, 0), '#7a9050', { x: -.3, y: 2.25, z: .2, sy: .45 }));
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(); P.push(part(ico(.35 + R() * .25, 0), LIME[3], { x: Math.cos(a) * 2.6, y: .15, z: Math.sin(a) * 2, sy: .7, lump: .4, shade: .9 })); }
  return merge(P);
}
let VEG = null;
function vegGeometry() {
  if (VEG) return VEG;
  VEG = {
    cypress: cypressG(0), cypress2: cypressG(1), olive: oliveG(0), olive2: oliveG(1), stonepine: stonepineG(0), stonepine2: stonepineG(1),
    oak: oakG(0), oak2: oakG(1), pine: pineG(0), pine2: pineG(1), dead: deadG(0), dead2: deadG(1),
    palm: palmG(0), palm2: palmG(1), plane: planeG(0), plane2: planeG(1), fir: firG(0), fir2: firG(1), crag: cragG(), outcrop: outcropG(),
    fruit: merge([limb([0, 0, 0], [.08, 1.5, 0], .2, .13, '#6a4c34', 6), limb([.08, 1.3, 0], [.6, 1.9, .2], .08, .04, '#6a4c34', 4), limb([.06, 1.2, 0], [-.5, 1.8, -.2], .08, .04, '#6a4c34', 4),
      leaf(1, 1, '#4a8c38', { y: 2.15, band: [1.4, 3.1] }), leaf(.75, 1, '#5ea044', { x: .7, y: 1.95, z: .3, band: [1.4, 3.1] }), leaf(.7, 1, '#3e7a2e', { x: -.6, y: 2, z: -.3, band: [1.4, 3.1] }),
      ...[[.5, 2.4, .7], [-.5, 2.6, .5], [.9, 1.9, -.3], [-.2, 1.6, .9], [.2, 2.9, -.4], [-.8, 2.1, -.6]].map(([x, y, z]) => part(ico(.13, 0), '#ffb43a', { x, y, z }))]),
    bush: merge([leaf(.52, 0, '#4a7236', { y: .35, sy: .75, band: [0, .9] }), leaf(.42, 0, '#5e8a46', { x: .45, y: .3, z: .1, sy: .75, ry: .7, band: [0, .9] }), leaf(.37, 0, '#40653a', { x: -.35, y: .28, z: -.2, sy: .75, ry: 1.3, band: [0, .9] }),
      leaf(.22, 0, '#7aa858', { x: .1, y: .62, z: .05, band: [0, .9] })]),
    shrub: merge([part(ico(.42, 0), '#6a7342', { y: .28, sy: .7, shade: S }), part(ico(.32, 0), '#757e4a', { x: .35, y: .22, z: .15, sy: .7, shade: S }), part(ico(.3, 0), '#5f6a3c', { x: -.3, y: .22, z: -.1, sy: .7, shade: S })]),
    reeds: merge([...Array.from({ length: 9 }, (_, i) => part(coneG(.05, 1.3 + (i % 3) * .3, 3), i % 2 ? '#8a9a52' : '#7a8c48', { x: Math.cos(i * 2.4) * .3, y: .6, z: Math.sin(i * 2.4) * .3, rz: Math.cos(i) * .15 })), part(cyl(.035, .035, .25, 4), '#6a4a30', { y: 1.5 })]),
    rock: merge([part(ico(.55, 0), '#8e877c', { y: .18, sy: .6, shade: .8 }), part(ico(.35, 0), '#a29a8c', { x: .45, y: .12, z: .2, sy: .6, shade: .8 })]),
    boulder: merge([part(ico(1.3, 1), '#8a8276', { y: .55, sy: .72, shade: .8 }), part(ico(.8, 0), '#9c9486', { x: .95, y: .35, z: .4, sy: .7, shade: .8 }), part(ico(.6, 0), '#7c756a', { x: -.8, y: .3, z: -.5, sy: .7, shade: .8 })]),
    stump: merge([part(cyl(.25, .35, .7, 6), '#2e2624', { y: .35 }), part(cyl(.05, .08, .7, 4), '#2e2624', { x: .2, y: .8, rz: -.6 })]),
    tuft: merge([part(coneG(.06, .34, 3), '#ffffff', { y: .15, rz: .25 }), part(coneG(.06, .3, 3), '#e6e6e6', { x: .08, y: .14, z: .05, rz: -.3 }), part(coneG(.05, .26, 3), '#f2f2f2', { x: -.07, y: .12, z: -.04, rx: .3 })]),
    flower: merge([part(coneG(.025, .3, 3), '#4f7a3a', { y: .14 }), part(ico(.075, 0), '#ffffff', { y: .3 })]),
    driftwood: merge([part(cyl(.08, .1, 1.6, 5), '#9a8a74', { y: .08, rz: Math.PI / 2, ry: .4 })]),
    // decorative only (never solid): wet rocks breaking the water, each with a ring of white foam at the waterline (y = 0)
    searock: merge([part(ico(1, 1), '#6e6862', { y: -.35, sy: .95, shade: 1 }), part(ico(.62, 0), '#857e74', { x: .7, y: -.2, z: .3, sy: .9, shade: 1 }), part(ico(.5, 0), '#5a5550', { x: -.62, y: -.3, z: -.42, shade: 1 }),
      part(ico(1.55, 0), '#f4f8f6', { y: .03, sy: .02 }), part(ico(1.15, 0), '#d4ecea', { x: .3, y: .05, z: -.1, sy: .02, ry: .5 })]),
    // decorative ledge stones for painted cliffs and highland edges
    ledge: merge([part(new THREE.BoxGeometry(1.6, .7, .9), '#7f776c', { y: .2, ry: .1, shade: .9 }), part(new THREE.BoxGeometry(1.0, .5, .8), '#958c7e', { x: .9, y: .1, z: .25, ry: -.3, shade: .9 }),
      part(new THREE.BoxGeometry(.8, .45, .7), '#6c655c', { x: -.85, y: .08, z: -.1, ry: .4, shade: .9 })]),
  };
  return VEG;
}
// collider radius for each kind (0 = walk through)
const SOLID = { cypress: .4, olive: .45, stonepine: .4, oak: .55, pine: .45, dead: .3, fruit: .45, boulder: 1.3, stump: .3, palm: .3, plane: .6, fir: .45, rock: .42, crag: 1.45, outcrop: 2.0, ledge: .75, searock: .85 };
// what grows where: [kind, chance per 4x4 cell]
const FLORA = {
  [T.B.MEADOW]: [['oak', .03], ['olive', .02], ['cypress', .02], ['stonepine', .012], ['plane', .006], ['dead', .002], ['bush', .035], ['rock', .012], ['flower', .16], ['tuft', .5]],
  [T.B.OLIVE]: [['olive', .0], ['cypress', .006], ['bush', .015], ['rock', .01], ['flower', .05], ['tuft', .35]],
  [T.B.FARM]: [['olive', .01], ['cypress', .004], ['plane', .002], ['bush', .01], ['tuft', .6]],
  [T.B.FOREST]: [['oak', .15], ['pine', .035], ['plane', .018], ['stonepine', .01], ['bush', .08], ['rock', .02], ['flower', .04], ['tuft', .38]],
  [T.B.PINE]: [['pine', .13], ['fir', .06], ['stonepine', .022], ['rock', .05], ['boulder', .006], ['bush', .03], ['tuft', .2]],
  [T.B.SCRUB]: [['shrub', .11], ['rock', .05], ['cypress', .016], ['stonepine', .012], ['olive', .008], ['dead', .01], ['boulder', .005], ['tuft', .22]],
  [T.B.ROCK]: [['rock', .1], ['boulder', .022], ['pine', .016], ['fir', .014], ['dead', .008], ['tuft', .06]],
  [T.B.SNOW]: [['rock', .05], ['boulder', .008], ['fir', .006]],
  [T.B.MARSH]: [['reeds', .28], ['plane', .012], ['bush', .05], ['tuft', .35], ['flower', .05]],
  [T.B.BEACH]: [['palm', .016], ['rock', .012], ['driftwood', .004], ['tuft', .05]],
  [T.B.DARK]: [['dead', .05], ['rock', .06], ['boulder', .01], ['tuft', .22]],
  [T.B.GARDEN]: [['fruit', .07], ['palm', .012], ['plane', .008], ['flower', .38], ['bush', .06], ['tuft', .5]],
  [T.B.VOLCANIC]: [['dead', .012], ['stump', .02], ['rock', .09], ['boulder', .012]],
  [T.B.HEROES]: [['dead', .022], ['cypress', .026], ['rock', .04], ['tuft', .28]],
};
const TUFT = { [T.B.MEADOW]: ['#4c6f35', '#82a959', '#5a7d3d', '#93b565', '#8e9a52'], [T.B.OLIVE]: ['#68703e', '#9ea464'], [T.B.FARM]: ['#baa870', '#c7b579'], [T.B.FOREST]: ['#426135', '#5c7749', '#4f703e'],
  [T.B.PINE]: ['#506444', '#5b6e4e'], [T.B.SCRUB]: ['#a39760', '#8f8a54'], [T.B.ROCK]: ['#7f8a5a', '#8a9060'], [T.B.MARSH]: ['#5e7248', '#6b8151'], [T.B.BEACH]: ['#b8b07a', '#a8a070'],
  [T.B.DARK]: ['#6a6a70', '#5a5a62'], [T.B.GARDEN]: ['#6b9e4c', '#7aad57'], [T.B.HEROES]: ['#7a6a48', '#6e5f42'] };
const TUFT_DRY = ['#a8a062', '#b6ad72', '#948d55', '#8f9a58']; // tufts in a sun-dried patch
const FLOWERS = ['#e04848', '#f2e6c4', '#e8a33a', '#b06ad8', '#ffffff', '#f07ab0'];
// leaf tints per tree so a wood is many greens, not one
const LEAF_TINTS = ['#ffffff', '#f0ffe0', '#fff4d6', '#e2f4e6', '#ffffff', '#f6ffd0', '#e8f0d8'];
const TREES = new Set(['oak', 'pine', 'cypress', 'olive', 'stonepine', 'fruit', 'bush', 'palm', 'plane', 'fir']);
const SWAY = new Set(['oak', 'pine', 'cypress', 'olive', 'stonepine', 'fruit', 'dead', 'palm', 'plane', 'fir']);
// trees sway in the wind: the crown (above ~1.2 units) leans with slow gusts and its leaves flutter; the shadow follows
const vegU = { uTime: { value: 0 } };
const SWAY_VS = `#include <begin_vertex>
#ifdef USE_INSTANCING
{ float hh = max(0., position.y - 1.2); float ph = instanceMatrix[3][0] * .31 + instanceMatrix[3][2] * .23;
  float w = sin(uTime * 1.1 + ph) * .7 + sin(uTime * 2.3 + ph * 1.7) * .3;
  transformed.xz += vec2(w, w * .6) * hh * hh * .006 + sin(uTime * 3.1 + dot(position, vec3(2.1, 1.3, 1.7))) * .02 * min(hh, 1.); }
#endif`;
let treeMat = null;
function treeMaterial() {
  if (treeMat) return treeMat;
  const sway = (sh) => { sh.uniforms.uTime = vegU.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', SWAY_VS); };
  treeMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), shadowSide: THREE.DoubleSide }); treeMat.onBeforeCompile = sway; // open tubes and tiers cast whole shadows
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = sway; treeMat.userData.depth = d;
  return treeMat;
}

let terrainMat = null, vegMat = null, idxBuf = null;
// shared with the sky: cloud shadow drift (x, z offset) and strength
export const groundU = { uCloud: { value: new THREE.Vector3(0, 0, 0) } };
// The ground shader. aMat = (rock, sand, snow, cliff bank), aEdge = (distance from river/lake edge, coast distance, road distance).
const GROUND_FS_HEAD = `
varying vec3 vWp; varying vec3 vWn; varying vec4 vMat; varying vec3 vEdge; varying float vPave; uniform vec3 uCloud;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`;
const GROUND_FS_BODY = `
{ vec2 r = vec2(vWp.x - vWp.z, vWp.x + vWp.z) * .7071;            // axes of the screen's pixel grid
  float g = gh(floor(r * vec2(5., 6.4))), g2 = gh(floor(r * vec2(2.2, 2.8)) + 17.);
  float n1 = vn(vWp.xz * .5), n2 = vn(vWp.xz * 1.6 + 3.1), n3 = vn(vWp.xz * .11 - 5.);
  float rock = vMat.x, sand = vMat.y, snow = vMat.z, grass = clamp(1. - rock - sand - snow, 0., 1.);
  float k = 0.;
  // grass: darker clumps, sunny patches, single bright blade tips and dark gaps
  if (grass > .01) {
    float kg = (n1 - .5) * .18 + (n3 - .5) * .16 - step(.62, n1) * .08 + step(.7, n2) * .07;
    kg += g > .9 ? .15 : (g < .07 ? -.14 : 0.);
    kg += step(.93, gh(floor(r * vec2(9., 4.)) + 3.)) * .1;
    k += kg * grass;
  }
  // sand: wind ripples and grains
  if (sand > .01) k += sand * ((n2 - .5) * .1 + step(.82, fract(dot(vWp.xz, vec2(.42, .27)) + n1 * 1.6)) * .07 + (g > .95 ? .1 : (g < .05 ? -.12 : 0.)));
  // rock: layered strata and cracks on faces, broken slabs on flats
  float steep = clamp((1. - vWn.y) * 2.4, 0., 1.);
  if (rock > .01) {
    float sb = fract(vWp.y * 1.1 + n1 * 1.4 + n3 * 2.);
    float strata = sb < .15 ? -.3 : (sb < .3 ? .13 : (sb > .82 ? -.07 : 0.));
    float crack = steep > .05 ? step(.88, vn(vec2((vWp.x + vWp.z) * 1.8, vWp.y * .4 + 2.))) : 0.;
    vec2 sl = floor(vWp.xz * vec2(.9, 1.2) + vec2(floor(vWp.z * 1.2) * .5, 0.));
    float slab = gh(sl) - .5, seam = step(.86, fract(vWp.x * .9 + floor(vWp.z * 1.2) * .5)) + step(.84, fract(vWp.z * 1.2));
    k += rock * (mix(slab * .2 - min(seam, 1.) * .14 + (g2 > .85 ? .1 : 0.), strata - crack * .22, steep) + (n2 - .5) * .14 + (g < .08 ? -.1 : 0.));
  }
  // snow: soft drifts, sparkles and cool blue shade in the drifts and on slopes
  if (snow > .01) k += snow * ((n1 - .5) * .08 + (g > .97 ? .07 : 0.) - step(.72, n3) * .05);
  diffuseColor.rgb *= 1. + k;
  if (snow > .01) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.84, .9, 1.), snow * clamp(step(.66, n2) * .35 + steep * .7, 0., 1.));
  // roads: crisp packed earth (stone up in the mountains) with wheel ruts, pebbles and a worn rim
  float rd = vEdge.z + (n2 - .5) * .8 + (g - .5) * .3;
  if (rd < 3.3 && vEdge.x > .3 && vEdge.y > 1.) {
    vec3 rc = mix(vec3(.73, .62, .44), vec3(.70, .66, .58), clamp(rock + snow, 0., 1.));
    rc *= abs(vEdge.z - 1.45) < .36 ? .91 : 1.;
    rc *= 1. + (g - .5) * .1 + (n1 - .5) * .14;
    rc *= g2 > .9 ? 1.13 : (g2 < .07 ? .84 : 1.);
    rc *= rd > 2.85 ? .84 : 1.;
    diffuseColor.rgb = rc;
  }
  // town paving: squares and streets of limestone setts in staggered rows, dark joints, a kerb of long slabs
  float pv = vPave + (n2 - .5) * .7 + (g - .5) * .25;
  if (pv > 0. && vEdge.x > .2) {
    vec2 q = vWp.xz * vec2(1.7, 2.3); q.x += floor(q.y) * .5;
    vec2 cell = floor(q), f = fract(q);
    float h1 = gh(cell + 31.), h2 = gh(cell * 1.7 + 5.);
    vec3 sc = mix(vec3(.74, .70, .62), vec3(.64, .61, .56), h1);
    sc = h2 > .86 ? vec3(.80, .74, .62) : (h2 < .08 ? vec3(.58, .56, .53) : sc);
    float joint = step(f.x, .09) + step(f.y, .11);
    sc *= 1. - min(joint, 1.) * .3;
    sc *= f.y > .78 ? .93 : 1.;
    sc *= 1. + (n1 - .5) * .12 - step(.8, n3) * .06;
    if (pv < .45) { vec2 kq = vWp.xz * .8; sc = mix(vec3(.62, .58, .52), vec3(.70, .66, .58), gh(floor(kq + vec2(floor(kq.y) * .5, 0.)))) * (fract(dot(vWp.xz, vec2(.8))) < .08 ? .75 : 1.); }
    diffuseColor.rgb = mix(diffuseColor.rgb, sc, smoothstep(0., .12, pv));
  }
  // painted cliffs: where a river or lake runs below rock, its bank becomes a layered rock face with a grassy lip
  float e = vEdge.x + (n2 - .5) * .5 + (g - .5) * .2;
  float fh = 2.7 + (n1 - .5) * 1.2;
  if (vMat.w > .03 && e > -.6 && e < fh) {
    float t = clamp(e / fh, 0., 1.);
    vec3 rk = vec3(.50, .46, .40) * (.5 + .62 * t);
    float b = fract(e * 1.5 + n3 * 3. + n1);
    rk *= b < .2 ? .76 : (b < .34 ? 1.15 : 1.);
    rk *= 1. + (g - .5) * .16 - step(.9, vn(vec2(dot(vWp.xz, vec2(.7)) * 2.6, e * .5))) * .22;
    rk = e > fh - .3 ? diffuseColor.rgb * .55 : rk;             // the shadow under the overhanging turf
    diffuseColor.rgb = mix(diffuseColor.rgb, rk, smoothstep(.03, .25, vMat.w));
  }
  // coast: a darker band of wet sand along the waterline
  float sd = vEdge.y + (n2 - .5) * 1.2;
  if (sand > .3 && sd > -.5 && sd < 3.) diffuseColor.rgb *= sd < 1.2 ? .82 : .9;
  float cl = vn((vWp.xz + uCloud.xy) * .011) * .65 + vn((vWp.xz + uCloud.xy * 1.3) * .03) * .35;
  diffuseColor.rgb *= 1. - uCloud.z * smoothstep(.56, .64, cl); }`;
function materials() {
  if (terrainMat) return;
  terrainMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCloud = groundU.uCloud;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute vec3 aEdge; attribute float aPave; varying vec3 vWp; varying vec3 vWn; varying vec4 vMat; varying vec3 vEdge; varying float vPave;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = objectNormal; vMat = aMat; vEdge = aEdge; vPave = aPave;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GROUND_FS_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + GROUND_FS_BODY);
  };
  vegMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
  const idx = [];
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
    if ((i + j) % 2) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
  }
  idxBuf = new THREE.Uint16BufferAttribute(idx, 1);
}

// ------------------------------------------------------------------ banks: distance from river and lake edges (visual only)
function nearWater(x0, z0) {
  const cx = x0 + CS / 2, cz = z0 + CS / 2, rv = [], lk = [];
  for (const r of T.RIVERS_LIST) for (let i = 0; i < r.pts.length - 1; i++) {
    const a = r.pts[i], b = r.pts[i + 1], pad = CS * .5 + r.w + 30;
    if (Math.min(a[0], b[0]) - pad > cx || Math.max(a[0], b[0]) + pad < cx || Math.min(a[1], b[1]) - pad > cz || Math.max(a[1], b[1]) + pad < cz) continue;
    rv.push(a[0], a[1], b[0], b[1], r.w * .5);
  }
  for (const L of T.LAKES_LIST) if (Math.abs(L.x - cx) < L.r * 1.5 + CS && Math.abs(L.z - cz) < L.r * 1.5 + CS) lk.push(L);
  return { rv, lk, any: rv.length > 0 || lk.length > 0 };
}
function bankDist(nw, x, z) {
  let e = 99; const rv = nw.rv;
  for (let i = 0; i < rv.length; i += 5) {
    const ax = rv[i], az = rv[i + 1], dx = rv[i + 2] - ax, dz = rv[i + 3] - az, L = dx * dx + dz * dz;
    let t = L ? ((x - ax) * dx + (z - az) * dz) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + dx * t - x, qz = az + dz * t - z, d = Math.sqrt(qx * qx + qz * qz) - rv[i + 4];
    if (d < e) e = d;
  }
  for (const L of nw.lk) {
    const dx = x - L.x, dz = z - L.z, ang = Math.atan2(dz, dx);
    const d = Math.hypot(dx, dz) - L.r * (1 + .18 * Math.sin(ang * 3 + L.ph) + .1 * Math.sin(ang * 5 - L.ph * 2));
    if (d < e) e = d;
  }
  return e;
}
// which stretches of bank are rock faces (gorges) rather than grassy shores
const cliffAt = (x, z) => smooth(-.06, .16, T.perlin(x / 170 + 9.3, z / 170 - 2.1));
// rocky stretches of sea shore
const rockyShore = (x, z) => smooth(.06, .2, T.perlin(x / 120 + 3.7, z / 120 - 5.2));

// ------------------------------------------------------------------ road stairs
// Roy (round 19): "half-built stairs here and there, or ones you just walk through". The old steps were thin slabs laid
// on the slope one by one wherever the road happened to be steep: the dirt showed between the treads, a lone step stood
// where a road only touched the threshold, and the ground under her feet never rose with them, so she waded through.
// Now each road's flights are worked out once, whole: a flight runs only where the road climbs for at least a few
// metres (short dips merged, stray bits dropped), its treads are spread evenly over it, each tread sits on the highest
// ground under it (nothing pokes through) with its riser running down below the tread before it, and every tread is a
// walkable deck (terrain.js addDeck, step: true) so she climbs them one by one (overworld.js lets her step up onto them).
const CURB = .1, SW = 2.2; // the curbs stand a hand above the treads; half the flight's width, curbs included
const _vh = new Map();
function vertH(i, j) { const k = i * 65536 + j; let h = _vh.get(k); if (h === undefined) { h = T.heightAt(i * STEP, j * STEP); _vh.set(k, h); } return h; }
// the ground of the chunk mesh (Chunk.ground) at any point, built or not, from terrain.js alone: the same triangles
function meshGround(x, z) {
  const fx = x / STEP, fz = z / STEP, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const a = vertH(i, j), b = vertH(i + 1, j), c = vertH(i, j + 1), d = vertH(i + 1, j + 1);
  if ((i + j) & 1) return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
}
export function roadFlights(road) {
  if (road._fl) return road._fl;
  const D = .5, S = [], P = road.pts;
  // samples every half metre along the whole road: where, which way, how steep (signed, along the road)
  let carry = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let s = carry; s < L; s += D) {
      const x = ax + tx * s, z = az + tz * s, g = (meshGround(x + tx, z + tz) - meshGround(x - tx, z - tz)) / 2;
      const lat = Math.abs(meshGround(x - tz * SW, z + tx * SW) - meshGround(x + tz * SW, z - tx * SW)) / (2 * SW); // (no flight where the road cuts across a hillside)
      S.push({ x, z, tx, tz, g, ok: lat < .2 && !(T.waterLevelAt(x, z) > .01) && T.coastDist(x, z) > 8 && T.deckAt(x, z, true) == null && T.inWorld(x, z) });
      carry = s + D - L;
    }
  }
  const n = S.length, A = new Float32Array(n), G = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, gg = 0, k = 0; for (let j = Math.max(0, i - 3); j <= Math.min(n - 1, i + 3); j++) { a += Math.abs(S[j].g); gg += S[j].g; k++; } A[i] = a / k; G[i] = gg / k; }
  // runs of steep road, with a dip of two metres or less inside one (same way up) bridged, and anything under 3 m dropped
  let runs = [];
  for (let i = 0; i < n;) {
    if (!(S[i].ok && A[i] > .16 && A[i] < .9)) { i++; continue; }
    let j = i; while (j + 1 < n && S[j + 1].ok && A[j + 1] > .16 && A[j + 1] < .9) j++;
    let sg = 0; for (let k = i; k <= j; k++) sg += G[k];
    runs.push({ a: i, b: j, sg: Math.sign(sg) || 1 }); i = j + 1;
  }
  for (let k = runs.length - 1; k > 0; k--) {
    const r0 = runs[k - 1], r1 = runs[k];
    if (r1.a - r0.b <= 5 && r0.sg === r1.sg && S.slice(r0.b, r1.a + 1).every((q) => q.ok)) { r0.b = r1.b; runs.splice(k, 1); }
  }
  runs = runs.filter((r) => r.b - r.a >= 6);
  const out = [];
  for (const r of runs) {
    // a new step wherever the road has risen about 20 cm since the last one began (30 cm to 1.15 m long), so the risers
    // stay even where the slope changes; no sliver of a step left over at the top
    const at = (q) => { const i = Math.min(n - 2, Math.floor(q)), f = q - i, p = S[i], p2 = S[i + 1]; return [p.x + (p2.x - p.x) * f, p.z + (p2.z - p.z) * f]; };
    const hAt = (q) => meshGround(...at(q)), steps = [];
    for (let q = r.a; q < r.b - .2;) {
      const h0 = hAt(q); let e = q + .6;
      while (e < r.b && (e - q) * D < 1.15 && Math.abs(hAt(e) - h0) < .2) e += .2;
      e = Math.min(e, r.b); if ((r.b - e) * D < .4) e = r.b;
      const len = (e - q) * D, [x, z] = at((q + e) / 2), [xa, za] = at(q), [xb, zb] = at(e), L = Math.hypot(xb - xa, zb - za) || 1;
      const tx = (xb - xa) / L, tz = (zb - za) / L, nx = -tz, nz = tx;
      let hi = -Infinity, lo = Infinity;
      for (const u of [-.5, -.25, 0, .25, .5]) for (const w of [-1, -.5, 0, .5, 1]) { const h = meshGround(x + tx * u * len + nx * w * SW, z + tz * u * len + nz * w * SW); hi = Math.max(hi, h); lo = Math.min(lo, h); }
      steps.push({ x, z, tx, tz, len, top: hi + .05 + Math.min(.06, A[Math.round(q)] * .12), bot: lo - .4, up: r.sg });
      q = e;
    }
    // uphill, every tread stands at least a little above the one before it
    const ord = r.sg > 0 ? steps : [...steps].reverse();
    for (let k = 1; k < ord.length; k++) ord[k].top = Math.max(ord[k].top, ord[k - 1].top + .03);
    // the walkable decks: flat on the tread, eased over each riser (half its rise either side), from the ground at the
    // foot of the flight; the curbs a hand higher
    ord.forEach((st, k) => {
      const lower = k ? ord[k - 1].top : null, upper = k < ord.length - 1 ? ord[k + 1].top : st.top, hl = st.len / 2, w = Math.min(k ? .2 : .4, st.len * (k ? .4 : .6));
      const e0x = st.x - st.tx * st.up * hl, e0z = st.z - st.tz * st.up * hl, foot = lower ?? Math.min(st.top, meshGround(e0x, e0z));
      const dn = lower != null ? (lower + st.top) / 2 : foot, upv = (st.top + upper) / 2, top = st.top, up = st.up;
      st.deck = T.addDeck({ x: st.x, z: st.z, hw: SW + .25, hd: hl + .06, rot: Math.atan2(-st.tx, st.tz), step: true,
        y: (lz, lx) => {
          const e = Math.max(-hl, Math.min(hl, lz * up)), c = lx != null && Math.abs(lx) > 1.72 ? CURB : 0;
          if (e > hl - w) return top + (upv - top) * (e - hl + w) / w + c;
          if (e < -hl + w) return dn + (top - dn) * (e + hl) / w + c;
          return top + c;
        } });
      out.push(st);
    });
  }
  _vh.clear();
  return (road._fl = out);
}

// ------------------------------------------------------------------ chunk
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpE = new THREE.Euler(), tmpC = new THREE.Color();
class Chunk {
  constructor(ci, cj) { this.ci = ci; this.cj = cj; this.x0 = ci * CS; this.z0 = cj * CS; this.group = new THREE.Group(); this.colliders = []; }
  build(mgr) {
    materials();
    const { x0, z0 } = this;
    // heights with a ring, for normals
    const H = new Float32Array(G * G), SD = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = x0 + (i - 1) * STEP, z = z0 + (j - 1) * STEP; H[j * G + i] = T.heightAt(x, z); SD[j * G + i] = T.lastCoast; }
    // biome palette colour on the ringed grid, so it can be blended across biome borders and chunk edges alike
    const BC = new Float32Array(G * G * 3), BMG = new Uint8Array(G * G), c = new THREE.Color();
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const gi = j * G + i, x = x0 + (i - 1) * STEP, z = z0 + (j - 1) * STEP;
      const il = Math.max(0, i - 1), ir = Math.min(G - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(G - 1, j + 1);
      const nx = H[j * G + il] - H[j * G + ir], nz = H[jd * G + i] - H[ju * G + i];
      const slope = Math.hypot(nx / (ir - il), nz / (ju - jd)) / STEP;
      const b = T.biomeAt(x, z, H[gi], slope, SD[gi]); BMG[gi] = b;
      paletteColor(c, x, z, b, H[gi]);
      BC[gi * 3] = c.r; BC[gi * 3 + 1] = c.g; BC[gi * 3 + 2] = c.b;
    }
    const nw = nearWater(x0, z0);
    this.H = new Float32Array(V * V); this.W = new Float32Array(V * V); this.Bm = new Uint8Array(V * V);
    this.E = new Float32Array(V * V); this.CF = new Float32Array(V * V); this.SDv = new Float32Array(V * V);
    const pos = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3), cl = new Float32Array(V * V * 3), mapc = new Float32Array(V * V * 3);
    const mat = new Uint8Array(V * V * 4), edge = new Float32Array(V * V * 3), pave = new Float32Array(V * V), m4 = [0, 0, 0, 0];
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const gi = (j + 1) * G + (i + 1), h = H[gi], sd = SD[gi];
      const x = x0 + i * STEP, z = z0 + j * STEP;
      const nx = H[gi - 1] - H[gi + 1], nz = H[gi - G] - H[gi + G], ny = 2 * STEP; const nl = Math.hypot(nx, ny, nz);
      const slope = Math.hypot(nx, nz) / (2 * STEP);
      const k = j * V + i;
      // tiny deterministic jitter keeps the grid from reading as a grid (edges stay shared with neighbours)
      const jx = (i > 0 && i < RES) ? (T.hash2(x, z) - .5) * .5 : 0, jz = (j > 0 && j < RES) ? (T.hash2(z, x) - .5) * .5 : 0;
      pos[k * 3] = x + jx; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z + jz;
      nor[k * 3] = nx / nl; nor[k * 3 + 1] = ny / nl; nor[k * 3 + 2] = nz / nl;
      this.H[k] = h;
      const wl = T.waterAt(x, z, h, sd); this.W[k] = wl === null ? -999 : wl;
      const b = BMG[gi]; this.Bm[k] = b;
      // blend the palette over the 3x3 neighbourhood (1-2-1) so biome borders melt into each other
      let r = 0, gg = 0, bb = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const w = (di ? 1 : 2) * (dj ? 1 : 2), q = (gi + dj * G + di) * 3; r += BC[q] * w; gg += BC[q + 1] * w; bb += BC[q + 2] * w; }
      c.setRGB(r / 16, gg / 16, bb / 16);
      // relief: hollows and the feet of cliffs darker, ridges and lips lighter
      const lap = (H[gi - 1] + H[gi + 1] + H[gi - G] + H[gi + G]) * .25 - h;
      const e = nw.any ? bankDist(nw, x, z) : 99, cf = e < 6 ? cliffAt(x, z) : 0;
      this.E[k] = e; this.CF[k] = cf; this.SDv[k] = sd;
      const rd = T.roadAt(x, z), pv = T.paveAt(x, z);
      pave[k] = Math.max(-3, Math.min(4, pv));
      let tg = 0;
      if (wl === null && b !== T.B.BEACH && b !== T.B.ROCK) { const fd = T.fieldAt(x, z); if (fd) fieldColor(c, fd, T.fieldAt.lx, T.fieldAt.lz, x, z); else if ((tg = T.townGroundAt(x, z)) > 0) townColor(c, tg, x, z); }
      groundColor(c, m4, x, z, h, sd, b, slope, nor[k * 3 + 1], wl, lap, e, cf);
      if (tg > 0) { m4[0] = Math.max(m4[0], tg * .55); const s0 = m4[0] + m4[1] + m4[2]; if (s0 > 1) { m4[0] /= s0; m4[1] /= s0; m4[2] /= s0; } } // flags and trodden earth, not grass
      cl[k * 3] = c.r; cl[k * 3 + 1] = c.g; cl[k * 3 + 2] = c.b;
      mat[k * 4] = m4[0] * 255; mat[k * 4 + 1] = m4[1] * 255; mat[k * 4 + 2] = m4[2] * 255; mat[k * 4 + 3] = m4[3] * 255;
      edge[k * 3] = Math.max(-8, Math.min(30, e)); edge[k * 3 + 1] = Math.max(-30, Math.min(60, sd)); edge[k * 3 + 2] = Math.min(30, rd);
      // the minimap keeps painted roads
      if (rd < 4.2 && wl === null) { const kk = rd < 3 ? 1 : (4.2 - rd) / 1.2; c.lerp(b === T.B.ROCK || b === T.B.SNOW ? STONE : ROAD, kk * .92); }
      if (pv > 0 && wl === null) c.lerp(PAVEC, Math.min(1, pv * 2) * .9);
      mapc[k * 3] = c.r; mapc[k * 3 + 1] = c.g; mapc[k * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    geo.setAttribute('aMat', new THREE.BufferAttribute(mat, 4, true)); geo.setAttribute('aEdge', new THREE.BufferAttribute(edge, 3)); geo.setAttribute('aPave', new THREE.BufferAttribute(pave, 1));
    geo.setIndex(idxBuf); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, terrainMat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.userData.terrain = true;
    this.group.add(mesh); this.mesh = mesh;
    this.colors = mapc;
    this.plant(mgr);
    this.stairs();
    this.E = this.CF = this.SDv = null;
  }
  plant(mgr) {
    const veg = vegGeometry(), R = T.mulberry(this.ci * 7919 + this.cj * 104729 + 13), lists = {};
    const add0 = (kind, x, z, y, s, rot, color) => { (lists[kind] ||= []).push([x, y, z, s, rot, color]); };
    const CELLV = 4, n = CS / CELLV;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + (i + R()) * CELLV, z = this.z0 + (j + R()) * CELLV;
      const lx = (x - this.x0) / STEP, lz = (z - this.z0) / STEP;
      const vi = Math.min(RES, Math.round(lx)), vj = Math.min(RES, Math.round(lz)), k = vj * V + vi;
      const b = this.Bm[k], h = this.ground(x, z);
      if (this.W[k] > -999 && h < this.W[k] + .1) { if (b === T.B.MARSH && R() < .25 && h > this.W[k] - .5) add0('reeds', x, z, h, .8 + R() * .5, R() * 6); continue; }
      if (mgr.reserved(x, z)) continue;
      const rd = T.roadAt(x, z);
      if (rd < 4.5 || T.paveAt(x, z) > -1.5) continue;
      // farmland (poi.js): nothing wild grows in a field, but the random stream runs on as before so the wild stays put
      const fd = T.fieldAt(x, z) || (T.townGroundAt(x, z) > .3 ? TOWN_F : null), add = fd ? (fd.grass ? (kd, ...r) => { if (kd === 'tuft') add0(kd, ...r); } : () => {}) : add0;
      const flora = FLORA[b]; if (!flora) continue;
      // olive groves in tidy rows
      if (b === T.B.OLIVE && i % 2 === 0 && j % 2 === 0 && R() < .7) { const ox = this.x0 + (i + .5) * CELLV + (R() - .5) * .6, oz = this.z0 + (j + .5) * CELLV + (R() - .5) * .6, oh = this.ground(ox, oz), s = .85 + R() * .3; add('olive', ox, oz, oh, s, R() * 6); if (!fd) this.colliders.push({ type: 'circle', x: ox, z: oz, r: SOLID.olive * s, kind: 'olive' }); continue; }
      const dens = .75 + .5 * (T.perlin(x / 90, z / 90) + .5);
      let roll = R();
      for (const [kind0, p0] of flora) {
        const p = p0 * (kind0 === 'tuft' || kind0 === 'flower' ? 1 : dens);
        if (roll < p) {
          // date palms along the coasts, plane trees on river and lake banks (hashed, so the random stream is untouched)
          const kind = !SWAY.has(kind0) || kind0 === 'dead' ? kind0 : this.SDv[k] < 55 && T.hash2(x * .13, z * .17) < .55 * smooth(55, 22, this.SDv[k]) ? 'palm' : this.E[k] < 24 && T.hash2(x * .19, z * .11) < .5 ? 'plane' : kind0;
          const s = kind === 'boulder' ? .7 + R() * .8 : kind === 'tuft' ? 1.3 + R() * .9 : kind === 'flower' ? 1.2 + R() * .5 : .8 + R() * .45;
          let color = null;
          if (kind === 'tuft') { const tc = (b === T.B.MEADOW || b === T.B.OLIVE) && dryness(x, z) > .3 ? TUFT_DRY : TUFT[b] || TUFT[T.B.MEADOW]; color = tc[Math.floor(R() * tc.length)]; }
          else if (kind === 'flower') color = FLOWERS[Math.floor(R() * FLOWERS.length)];
          if (b === T.B.SNOW && (kind === 'rock' || kind === 'boulder')) color = '#e8eef2';
          if (b === T.B.VOLCANIC && (kind === 'rock' || kind === 'boulder')) color = '#5a4442';
          add(kind, x, z, h, s, R() * 6.28, color);
          if (kind === 'tuft') for (let e = 0; e < 2; e++) add(kind, x + (R() - .5) * 1.6, z + (R() - .5) * 1.6, h, s * (.7 + R() * .4), R() * 6, color);
          if (SOLID[kind] && !fd) this.colliders.push({ type: 'circle', x, z, r: SOLID[kind] * s, kind });
          break;
        }
        roll -= p;
      }
    }
    this.decorate(mgr, (kind, x, z, ...r) => { if (T.fieldAt(x, z) || T.townGroundAt(x, z) >= .3) return false; add0(kind, x, z, ...r); return true; });
    const R2 = T.mulberry(this.ci * 3571 + this.cj * 6131 + 5);
    // each species grows in two shapes, picked by position (the placement streams stay as they were)
    for (const k of Object.keys(lists)) if (veg[k + '2']) { const b = []; lists[k] = lists[k].filter((e) => T.hash2(e[0] * .37, e[2] * .53) < .5 || !b.push(e)); if (b.length) lists[k + '2'] = b; if (!lists[k].length) delete lists[k]; }
    for (const [kind, arr] of Object.entries(lists)) {
      const base = kind.replace(/2$/, ''), tree = TREES.has(base), sway = SWAY.has(base);
      const im = new THREE.InstancedMesh(veg[kind], sway ? treeMaterial() : vegMat, arr.length);
      im.userData.kind = kind;
      if (sway) im.customDepthMaterial = treeMaterial().userData.depth;
      arr.forEach(([x, y, z, s, rot, color], i) => {
        tmpQ.setFromEuler(tmpE.set(kind === 'boulder' || kind === 'rock' || kind === 'ledge' ? (R() - .5) * .3 : 0, rot, 0));
        // trees: a little wider or taller each, so no two in a grove match
        const w = sway ? .88 + R() * .24 : 1, hh = base === 'cypress' ? .85 + R() * .4 : sway ? .9 + R() * .22 : 1;
        tmpM.compose(tmpP.set(x, y - (kind === 'boulder' ? .25 * s : kind === 'ledge' ? .1 * s : .02), z), tmpQ, tmpS.set(s * w, s * hh, s * w));
        im.setMatrixAt(i, tmpM);
        if (color) tmpC.set(color); else if (tree) tmpC.set(LEAF_TINTS[Math.floor(R2() * LEAF_TINTS.length)]); else tmpC.setRGB(1, 1, 1);
        if (kind !== 'flower') tmpC.multiplyScalar(.86 + R() * .24);
        im.setColorAt(i, tmpC);
      });
      im.castShadow = kind !== 'tuft' && kind !== 'flower' && kind !== 'reeds';
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.group.add(im);
    }
  }
  // purely decorative extras on their own random stream (the original placement stream above stays untouched, so
  // trees and their colliders land exactly where they always did): rocks in the surf, stones under painted cliffs,
  // undergrowth along forest edges
  decorate(mgr, add) {
    const R = T.mulberry(this.ci * 2287 + this.cj * 9973 + 101), CELLV = 4, n = CS / CELLV;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + (i + R()) * CELLV, z = this.z0 + (j + R()) * CELLV, roll = R(), rot = R() * 6.28, s0 = R();
      const vi = Math.min(RES, Math.round((x - this.x0) / STEP)), vj = Math.min(RES, Math.round((z - this.z0) / STEP)), k = vj * V + vi;
      const w = this.W[k], h = this.ground(x, z), e = this.E[k], cf = this.CF[k], sd = this.SDv[k], b = this.Bm[k];
      const rd = T.roadAt(x, z);
      if (rd < 6 || mgr.reserved(x, z)) continue;
      // every stone she could bump into is solid
      const put = (kind, y, s, color) => { if (add(kind, x, z, y, s, rot, color)) this.colliders.push({ type: 'circle', x, z, r: SOLID[kind] * s, kind }); };
      if (w > -999 && h < w) {
        const depth = w - h;
        // sea: rocky shores throw up wet rocks ringed with surf
        if (w === 0 && sd > -40 && depth > .25 && depth < 2.6 && roll < .16 * rockyShore(x, z)) put('searock', 0, .55 + s0 * .8);
        // rivers and lakes: stones breaking the current under the cliffs
        else if (w > 0 && cf > .3 && e > -2.4 && e < 0 && roll < .3 * cf) put('searock', w, .35 + s0 * .35);
        continue;
      }
      // rugged country (terrain.js ruggedAt): limestone crags and outcrops between the cliff bands, loose stones round them
      const rug = b === T.B.SNOW || b === T.B.BEACH || b === T.B.MARSH ? 0 : T.ruggedAt(x, z, sd);
      if (rug > .2) {
        if (roll < .024 * rug && rd > 9) {
          const kd = s0 < .5 ? 'crag' : 'outcrop', s = .7 + s0 * .7, q = 1.6 * s, gx = (u, v) => this.ground(Math.min(this.x0 + CS, Math.max(this.x0, u)), Math.min(this.z0 + CS, Math.max(this.z0, v)));
          put(kd, Math.min(h, gx(x + q, z), gx(x - q, z), gx(x, z + q), gx(x, z - q)) - .2 * s, s); // sunk to its lowest edge on a slope
          continue;
        }
        if (roll < .07 * rug) { put('rock', h, .8 + s0 * .6, b === T.B.VOLCANIC ? '#5a4442' : null); continue; }
      }
      // fallen ledges at the foot of painted cliffs and along rocky shores
      if (cf > .3 && e > .2 && e < 2.2 && roll < .12 * cf) { put('ledge', h, .5 + s0 * .5); continue; }
      if (b === T.B.BEACH && sd < 14 && roll < .05 * rockyShore(x, z)) { put('ledge', h, .6 + s0 * .6, '#9a9286'); continue; }
      // forest edges: a fringe of bushes where meadow turns to wood, so the wood does not start on a hard line
      if (b === T.B.MEADOW || b === T.B.FOREST) {
        const m = T.moistureAt(x, z) + T.perlin(x / 260, z / 260) * .08;
        const fringe = smooth(.5, .57, m) * smooth(.66, .6, m);
        if (roll < fringe * .1 + (b === T.B.FOREST ? .07 : 0)) add('bush', x, z, h, .8 + s0 * .6, rot);
      }
    }
  }
  // stone stairs where roads climb steeply (roadFlights below): the treads of the flights whose middles fall in this chunk
  stairs() {
    const x0 = this.x0, z0 = this.z0, x1 = x0 + CS, z1 = z0 + CS, P = [], C = [];
    const box = (cx, cz, tx, tz, len, wid, top, bot, cTop, cSide) => {
      // oriented box: tx,tz = unit direction along the road
      const nx = -tz, nz = tx, hl = len / 2, hw = wid / 2;
      const q = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([a, b]) => [cx + tx * a + nx * b, cz + tz * a + nz * b]);
      const quad = (a, b, c2, d, col) => { for (const v of [a, b, c2, a, c2, d]) { P.push(v[0], v[1], v[2]); C.push(col.r, col.g, col.b); } };
      const T0 = q.map(([x, z]) => [x, top, z]), B0 = q.map(([x, z]) => [x, bot, z]);
      quad(T0[0], T0[3], T0[2], T0[1], cTop);
      for (let s = 0; s < 4; s++) { const a = s, b = (s + 1) % 4; quad(B0[a], B0[b], T0[b], T0[a], cSide); }
    };
    const tread = new THREE.Color(), riser = new THREE.Color(), curb = new THREE.Color();
    for (const road of T.roads) {
      if (!road._bb) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of road.pts) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } road._bb = [a, b, c, d]; }
      const bb = road._bb; if (bb[0] > x1 + 20 || bb[2] < x0 - 20 || bb[1] > z1 + 20 || bb[3] < z0 - 20) continue;
      for (const st of roadFlights(road)) {
        if (st.x < x0 || st.x >= x1 || st.z < z0 || st.z >= z1) continue;
        const hsh = T.hash2(st.x * 3.1, st.z * 1.7);
        tread.setRGB(.76, .72, .64).multiplyScalar(.92 + hsh * .14); riser.setRGB(.47, .43, .38).multiplyScalar(.9 + hsh * .15); curb.setRGB(.58, .54, .48).multiplyScalar(.9 + hsh * .12);
        box(st.x, st.z, st.tx, st.tz, st.len + .01, 3.4, st.top, st.bot, tread, riser);
        for (const side of [-1, 1]) box(st.x - st.tz * side * 1.95, st.z + st.tx * side * 1.95, st.tx, st.tz, st.len + .02, .5, st.top + CURB, st.bot, curb, riser);
      }
    }
    if (!P.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, vegMat); m.receiveShadow = true; m.userData.terrain = true;
    this.group.add(m);
  }
  // ground height inside this chunk, matching the rendered triangles
  ground(x, z) {
    const fx = (x - this.x0) / STEP, fz = (z - this.z0) / STEP;
    const i = Math.max(0, Math.min(RES - 1, Math.floor(fx))), j = Math.max(0, Math.min(RES - 1, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
    const a = this.H[j * V + i], b = this.H[j * V + i + 1], c = this.H[(j + 1) * V + i], d = this.H[(j + 1) * V + i + 1];
    if ((i + j) % 2) { return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); }
    return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
  }
  info(x, z) {
    const i = Math.max(0, Math.min(RES, Math.round((x - this.x0) / STEP))), j = Math.max(0, Math.min(RES, Math.round((z - this.z0) / STEP))), k = j * V + i;
    return { biome: this.Bm[k], water: this.W[k] > -999 ? this.W[k] : null };
  }
  dispose() {
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.userData.terrain) o.geometry.dispose(); });
    this.group.removeFromParent();
  }
}

// biome palette with broad colour drift (warm sunny grass vs cool lush grass) and height (higher = cooler, greyer)
function paletteColor(c, x, z, b, h) {
  const pal = PALC[b] || PALC[T.B.MEADOW];
  const n = T.perlin(x / 23, z / 23) * .5 + .5, n2 = T.perlin(x / 7 + 40, z / 7) * .5 + .5;
  const t = n * .75 + n2 * .25;
  if (t < .5) c.copy(pal[0]).lerp(pal[1], t * 2); else c.copy(pal[1]).lerp(pal[2] || pal[0], (t - .5) * 2);
  if (GRASSY.has(b)) {
    const drift = T.perlin(x / 310 + 7, z / 310 - 3);
    if (drift > 0) c.lerp(WARM, Math.min(.22, drift * .45)); else c.lerp(COOL, Math.min(.2, -drift * .4));
    c.lerp(COOL, smooth(18, 60, h) * .22);
    if (b === T.B.MEADOW || b === T.B.OLIVE) { const d = dryness(x, z); if (d > .18) c.lerp(DRY, Math.min(.42, (d - .18) * 1.1)); else if (d < -.3) c.lerp(LUSH, Math.min(.28, (-.3 - d) * .9)); }
    // dirt patches worn through the grass
    const dp = T.perlin(x / 41 - 13, z / 41 + 8);
    if (dp > .3 && b !== T.B.FOREST && b !== T.B.PINE) c.lerp(ROAD2, Math.min(.5, (dp - .3) * 2.2));
  }
  // forest floor: deep shade under the canopy, moss and patches of fallen leaves
  if (b === T.B.FOREST || b === T.B.PINE) {
    const sh = T.perlin(x / 9 + 2, z / 9 - 6), lf = T.perlin(x / 17 - 9, z / 17 + 4);
    c.multiplyScalar(.8 + (sh > .12 ? -.1 : sh < -.2 ? .08 : 0));
    if (lf > .25) c.lerp(LITTER, Math.min(.45, (lf - .25) * 2));
  }
  if (b === T.B.FARM) { const stripe = (Math.floor((x * .7 + z * .3 + 9600) / 6) % 3); c.multiplyScalar(stripe === 0 ? .88 : stripe === 1 ? 1.05 : .96); }
}

// farmland (terrain.js addField): wheat gold, green crops, ploughed brown furrows, fallow and the soil under vines and
// orchards, in rows across each field (lx) with a darker worn margin round it
const FIELD_C = { wheat: ['#d6b44c', '#c49e3c'], barley: ['#c8b45a', '#b4a04c'], green: ['#6a8e46', '#597b3b'], flax: ['#7f9a5a', '#9aa0c0'],
  garden: ['#587f3f', '#7a5c3c'], ploughed: ['#8c6440', '#6e4c2e'], fallow: ['#8f9c5d', '#829054'], vine: ['#a48a58', '#8e7448'], orchard: ['#738f4b', '#678244'], olive: ['#b09c66', '#a08c58'], pasture: ['#759a52', '#698f4b'] };
const FIELDC = Object.fromEntries(Object.entries(FIELD_C).map(([k, v]) => [k, v.map(col)])), FEDGE = col('#7d6a44');
function fieldColor(c, f, lx, lz, x, z) {
  const P = FIELDC[f.kind] || FIELDC.fallow, row = Math.floor((lx + f.hw + .5) / (f.row || 4)) % 2, n = T.hash2(x * .21, z * .37);
  c.copy(P[row]).multiplyScalar(.95 + n * .1);
  if (f.kind === 'wheat' || f.kind === 'barley') c.lerp(P[1], T.perlin(x / 13, z / 13) * .4 + .2);
  const e = Math.min(f.hw - Math.abs(lx), f.hd - Math.abs(lz));
  if (e < .5) c.lerp(FEDGE, .45);
}
// town ground (terrain.js addTownGround): trodden earth, darker where it is worn, with patches of courtyard flags
const TEARTH = col('#b89e76'), TEARTH2 = col('#9c8260'), TFLAG = col('#bdb5a4'), TOWN_F = { grass: false }, _tc = new THREE.Color();
function townColor(c, k, x, z) {
  const n = T.perlin(x / 6.5, z / 6.5), m = T.perlin(x / 21 + 40, z / 21);
  _tc.copy(TEARTH).lerp(TEARTH2, Math.max(0, Math.min(1, m * 1.2 + .35)));
  if (n > .25) _tc.lerp(TFLAG, Math.min(1, (n - .25) * 3));
  c.lerp(_tc, k * .94);
}
function groundColor(c, m4, x, z, h, sd, b, slope, ny, wl, lap, e, cf) {
  let rock = 0, sand = 0, snow = 0;
  // cliffs and terrace risers show bare rock
  if (b !== T.B.SNOW) { const k = smooth(.6, 1.1, slope); if (k > 0) { c.lerp(slope > 1.3 ? CLIFF2 : CLIFF, Math.min(1, (slope - .6) * 1.6)); rock = k; } }
  if (b === T.B.ROCK) rock = Math.max(rock, .8);
  if (b === T.B.DARK) rock = Math.max(rock, .45);
  if (b === T.B.VOLCANIC) rock = Math.max(rock, .75);
  if (b === T.B.SNOW) { snow = 1 - smooth(1, 1.4, slope); rock = 1 - snow; if (slope > 1.1) c.lerp(CLIFF, .6); }
  // snow caps on the high flats of the great mountains
  const sc = smooth(60, 72, h + T.perlin(x / 37, z / 37) * 12) * smooth(.7, .4, slope);
  if (sc > 0 && b !== T.B.SNOW) { c.lerp(SNOWC, sc); snow = Math.max(snow, sc); rock *= 1 - sc; }
  if (b === T.B.BEACH || b === T.B.SEA) {
    sand = 1;
    const rs = sd < 26 ? rockyShore(x, z) * smooth(26, 10, sd) : 0;
    if (rs > 0) { c.lerp(SHORE_ROCK, rs * .85); rock = rs; sand = 1 - rs; }
  }
  // relief shading: concave feet of slopes darker, convex lips lighter
  c.multiplyScalar(1 - Math.max(-.12, Math.min(.24, lap * .09)));
  // the waterline: wet sand, then shallow turquoise shelf, then deep blue
  if (wl !== null) {
    const d = wl - h;
    if (d > 0) { const lake = wl > .01; if (lake) c.lerp(LAKEBED, Math.min(1, d / 1.5)); else { c.copy(SHALLOW).lerp(DEEP, Math.min(1, (d - .3) / 9)); } }
    else if (d > -.5) c.lerp(WET, .6);
    // gorges: the water below a rock face lies in its shadow
    if (cf > 0 && e < 0) c.multiplyScalar(1 - cf * .4 * smooth(-7, -1, e));
  } else if (sd < 50 && h < .9 && h > -.5) c.lerp(WET, .45);
  c.multiplyScalar(.94 + T.hash2(x * .5, z * .5) * .1);
  m4[0] = Math.min(1, rock); m4[1] = Math.min(1, sand); m4[2] = Math.min(1, snow); m4[3] = e < 6 && wl === null ? cf : 0;
  if (m4[0] + m4[1] + m4[2] > 1) { const s = 1 / (m4[0] + m4[1] + m4[2]); m4[0] *= s; m4[1] *= s; m4[2] *= s; }
}

// ------------------------------------------------------------------ manager
// The chunks standing right now, for the far land (farland.js), which must never draw over them: live.ver changes
// whenever a chunk is built or dropped, so it re-reads the set only then (round 23, Roy: "the map on the path is green")
export const live = { mgr: null, ver: 0 };
export class ChunkManager {
  constructor(scene, collide) {
    this.scene = scene; this.collide = collide; this.chunks = new Map(); this.reservations = []; this.onBuilt = null; this.onDispose = null;
    live.mgr = this;
    this.loadR = 112; this.keepR = 170;
  }
  key(i, j) { return i * 100000 + j; }
  // areas where sites/towns place their own things (no random trees)
  reserve(x, z, r) { this.reservations.push({ x, z, r }); }
  reserved(x, z) { for (const q of this.reservations) if (Math.abs(x - q.x) < q.r && Math.abs(z - q.z) < q.r && Math.hypot(x - q.x, z - q.z) < q.r) return true; return false; }
  chunkAt(x, z) { return this.chunks.get(this.key(Math.floor(x / CS), Math.floor(z / CS))); }
  ground(x, z) { const c = this.chunkAt(x, z); return c && c.H ? c.ground(x, z) : T.heightAt(x, z); }
  info(x, z) { const c = this.chunkAt(x, z); if (c && c.H) return c.info(x, z); const h = T.heightAt(x, z), sd = T.lastCoast; return { biome: T.biomeAt(x, z, h, 0, sd), water: T.waterAt(x, z, h, sd) }; }
  // build missing chunks nearest first, within a time budget; drop far ones
  update(px, pz, budgetMs = 6, force = false) {
    const t0 = performance.now();
    vegU.uTime.value = t0 / 1000;
    const ci = Math.floor(px / CS), cj = Math.floor(pz / CS), rr = Math.ceil(this.loadR / CS) + 1;
    const want = [];
    for (let j = cj - rr; j <= cj + rr; j++) for (let i = ci - rr; i <= ci + rr; i++) {
      const cx = (i + .5) * CS, cz = (j + .5) * CS, d = Math.max(0, Math.hypot(cx - px, cz - pz) - CS * .71);
      if (d < this.loadR && !this.chunks.has(this.key(i, j))) want.push([d, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    let built = 0;
    for (const [, i, j] of want) {
      if (!force && built > 0 && performance.now() - t0 > budgetMs) break;
      const ch = new Chunk(i, j); ch.build(this); this.chunks.set(this.key(i, j), ch);
      this.scene.add(ch.group); this.collide.addAll(ch.colliders); built++; live.ver++;
      this.onBuilt?.(ch);
    }
    for (const [k, ch] of this.chunks) {
      const cx = ch.x0 + CS / 2, cz = ch.z0 + CS / 2;
      if (Math.hypot(cx - px, cz - pz) - CS * .71 > this.keepR) { this.collide.removeAll(ch.colliders); ch.dispose(); this.chunks.delete(k); this.onDispose?.(ch); live.ver++; }
    }
    return want.length - built;
  }
  clear() { for (const ch of this.chunks.values()) { this.collide.removeAll(ch.colliders); ch.dispose(); } this.chunks.clear(); live.ver++; }
}
// the wild's tree and bush shapes and their swaying material, for the planted trees in towns and farms (citykit.js)
export function vegKit() { return { veg: vegGeometry(), treeMat: treeMaterial(), solid: SOLID }; }
