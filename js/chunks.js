// Streams the world around the player in 64-unit chunks: terrain mesh, ground colours, trees, rocks, grass.
// The look is painted in two layers: baked vertex colours (biome palettes blended across borders, relief shading,
// snow caps) and a per-pixel ground shader (grass, sand, rock strata, crisp roads, painted cliffs over river banks).
// Everything added for looks is purely visual: no colliders, no changes to heights the game reads.
// Trees (Roy 06.11): the species here and the kit in treekit.js; Chunk.plant places the old tables, Chunk.grove (its own
// random stream) the kit and the denser woods, roadsides, village edges and hills, Chunk.tall the giants and landmarks.
import * as THREE from './three.module.min.js';
import { WIND } from './wind.js'; // round 33 (physics): the trees and the grass lean and sway with the world's wind
import * as T from './terrain.js';
import { toonRamp, GFX, onGfx, LOOK } from './render.js';
import { TONE_GLSL, LEAF_GLSL } from './worldpal.js';
import { ChunkPool } from './chunkpool.js';
import { REACH, reachR } from './reach.js'; // perf86: how long a chunk is kept (10 s of her travel)
import { vegMergeAttach } from './vegmerge.js'; // perfmd166 increment 5: the chunks' plants of a kind drawn as one (VEGMERGE)
import { treeKitGeometry, TREE_KIT } from './treekit.js'; // Roy 06.11: more kinds and sizes of trees (treekit.js)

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
const ROAD = col('#b9a072'), ROAD2 = col('#a99064'), STONE = col('#b0a796'), PAVEC = col('#c8bca2'), CLIFF = col('#8c8274'), CLIFF2 = col('#746b60');
const WET = col('#c4ae80'), SHALLOW = col('#86c2ae'), DEEP = col('#3c6f86'), LAKEBED = col('#5f7f62');
const LITTER = col('#6e5a34'), SNOWC = col('#eef3f8'), COOL = col('#728779'), WARM = col('#aea862'), SHORE_ROCK = col('#7d776e');
// round 20 (Roy: the grass a bit more real, 20-30% less toy-like): the greens above are ~28% less saturated than before, and
// meadows and olive land get sun-dried straw-olive patches and deeper green hollows (dryness), their tufts drying with them
const DRY = col('#a49c5c'), LUSH = col('#4d7039');
const dryness = (x, z) => T.perlin(x / 64 - 21, z / 64 + 5) + T.perlin(x / 17 + 3, z / 17 - 11) * .35;
const GRASSY = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FARM, T.B.FOREST, T.B.PINE, T.B.SCRUB, T.B.MARSH, T.B.GARDEN, T.B.HEROES]);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// a colour moved towards its own grey by k (0..1)
const GRASS_DESAT = .11;
function desat(c, k) { const l = c.r * .3 + c.g * .59 + c.b * .11; c.r += (l - c.r) * k; c.g += (l - c.g) * k; c.b += (l - c.b) * k; return c; }

// ------------------------------------------------------------------ vegetation geometry (merged, vertex coloured)
// Round 23 (Roy: "the trees and the other geography objects still don't look good enough", with a chart of detailed
// trees per region): crowns are built from layered clumps (a dark skirt, mid masses, sunlit caps and bright flecks),
// and every part carries a surface kind (attribute aK: 1 leaves, 2 bark, 3 snow, 4 stone) that the vegetation shader
// (VEG_FS below) paints with leaf-sized flecks, bark grooves, snow sparkle or stone grain. The look costs fragment work,
// not triangles: the budgets stay near the old ones because a wood holds dozens of each per chunk.
function part(geo, color, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (o.round) { const p = g.attributes.position.array, nn = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { const L = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; nn[i] = p[i] / L; nn[i + 1] = p[i + 1] / L; nn[i + 2] = p[i + 2] / L; } }
  if (o.lump) { lump(g, o.lump, o.seed ?? (o.x || 0) * 7.3 + (o.y || 0) * 3.1 + (o.z || 0) * 5.7, o.flat); if (!o.round) g.computeVertexNormals(); }
  const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x || 0, o.y || 0, o.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0)), new THREE.Vector3(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
  g.applyMatrix4(m);
  const c = col(color), n = g.attributes.position.count, cs = new Float32Array(n * 3);
  if (o.k === K_LEAF) desat(c, .13); // round 33: the crowns' greens a step quieter (the neon lime tops were harsh)
  for (let i = 0; i < n; i++) { cs[i * 3] = c.r; cs[i * 3 + 1] = c.g; cs[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(cs, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n).fill(o.k || 0), 1));
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'aK') g.deleteAttribute(k);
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
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cl = new Float32Array(n * 3), kk = new Float32Array(n); let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); nor.set(p.attributes.normal.array, o * 3); cl.set(p.attributes.color.array, o * 3); if (p.attributes.aK) kk.set(p.attributes.aK.array, o); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('aK', new THREE.BufferAttribute(kk, 1));
  g.computeBoundingSphere(); return g;
}
// v31 (Roy: "round some of the rocks in the sea there is an unclear white"): the surf round a sea rock was two big flat
// angular discs (squashed icosahedra) spreading well past the rock, a pale slab on the water. Now it is a thin broken
// line of foam hugging the rock's own waterline (the union of its three stones where they cut y = 0), white pieces close
// in (k 0) and a few pale aqua dashes a little further out (k 1), with gaps, laid just over the swell
const SEAROCK_WL = [[0, 0, .88], [.7, .3, .59], [-.62, -.42, .4]]; // x, z, radius of each stone at the waterline
function foamRing(k) {
  const pos = [], N = 30, rnd = (i) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  const edge = (a) => { // how far out the rock reaches along angle a
    const dx = Math.cos(a), dz = Math.sin(a); let R = .3;
    for (const [cx, cz, r] of SEAROCK_WL) { const b = cx * dx + cz * dz, c = cx * cx + cz * cz - r * r, D = b * b - c; if (D >= 0) R = Math.max(R, b + Math.sqrt(D)); }
    return R;
  };
  const y = .05 + k * .005;
  for (let i = 0; i < N; i++) {
    if (rnd(i) < (k ? .55 : .2)) continue; // the gaps
    const a0 = i / N * Math.PI * 2, a1 = (i + .55 + rnd(i + 50) * .4) / N * Math.PI * 2;
    const in0 = edge(a0) + (k ? .2 + rnd(i + 9) * .12 : -.04), in1 = edge(a1) + (k ? .2 + rnd(i + 9) * .12 : -.04);
    const w = k ? .09 : .13 + rnd(i + 20) * .12;
    const P = (a, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
    const A = P(a0, in0), B = P(a1, in1), C = P(a0, in0 + w), D = P(a1, in1 + w);
    pos.push(...A, ...B, ...C, ...C, ...B, ...D);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [0, 1, 0]), 3));
  return g;
}
// flatten whatever lies under y0 onto it (a rock's body under the water)
function sink(g, y0) { const p = g.attributes.position.array; for (let i = 1; i < p.length; i += 3) if (p[i] < y0) p[i] = y0; g.computeBoundingSphere(); return g; }
const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const octa = (r) => new THREE.OctahedronGeometry(r, 0);
const coneG = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);
const S = 1; // canopy shading strength
const K_LEAF = 1, K_BARK = 2, K_SNOW = 3, K_STONE = 4;

const UPV = new THREE.Vector3(0, 1, 0);
// a tapering open tube from a to b: trunks, branches, roots
function limb(a, b, r0, r1, color, seg = 5, k = K_BARK) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return part(g, color, { shade: .55, seed: a[0] * 9 + b[2] * 5 + L, k });
}
// a pointed blade from a (its base) to b (its tip): agave and succulent leaves, frond tips, flower spikes
function spike(a, b, r, color, seg = 4, k = K_LEAF) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length();
  const g = new THREE.ConeGeometry(r, L, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return part(g, color, { shade: .8, seed: a[0] * 5 + b[1] * 3 + L * 7, k });
}
// a bent trunk through pts with radii rs; knuckles (lumpy knots) hide the joints and make it gnarled
function trunk(P, pts, rs, color, seg, knot = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    P.push(limb(pts[i], pts[i + 1], rs[i], rs[i + 1], color, seg));
    if (knot && i < pts.length - 2) P.push(part(ico(rs[i + 1] * knot, 0), color, { x: pts[i + 1][0], y: pts[i + 1][1], z: pts[i + 1][2], lump: .5, shade: .6, k: K_BARK }));
  }
}
// root flares spreading from the foot of the trunk
function roots(P, n, r, len, color, R, seg = 3) {
  color = col(color).multiplyScalar(.75); // in the trunk's shade
  for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R() * .8, L = len * (.75 + R() * .5); P.push(limb([Math.cos(a) * r * .4, r * 1.3, Math.sin(a) * r * .4], [Math.cos(a) * L, -.04, Math.sin(a) * L], r * .75, r * .2, color, seg)); }
}
// a leaf clump: d = 1 for big round masses (smooth light bands), 0 for small faceted tufts
// round 33 (Roy: "rounder shapes"): the big masses are finer spheres and every facet's own tone is half as strong, so a
// crown reads as round painted masses (the toon light bands curve over them) with the leaf clusters painted on by the
// shader (VEG_FS), instead of a mosaic of flat facets
const blob = (r, d) => (d > 0 ? new THREE.SphereGeometry(r, r > .9 ? 12 : 10, 6) : ico(r, r > .5 && d === 0 ? 1 : 0)); // (d -1: always the plain 20-face shape; v31's flat needle pads)
const leaf = (r, d, color, o) => part(blob(r, d), color, { shade: .38, round: true, lump: d > 0 ? .22 : .32, k: K_LEAF, ...o });
const deg = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
// one layered mass of foliage, as in Roy's chart: shadowed lobes peeking out under it, the body, a sunlit cap up top
// (C = [shadow, body, light, fleck]); about 100 triangles
function clump(P, x, y, z, r, C, band, R, o = {}) {
  const sy = o.sy ?? .8;
  { const a = R() * 6.28; P.push(leaf(r * .62, 0, C[0], { x: x + Math.cos(a) * r * .55, y: y - r * .42 * sy, z: z + Math.sin(a) * r * .55, sx: 1.25, sy: .7, band })); }
  P.push(leaf(r, o.d ?? 1, C[1], { x, y, z, sy, band }));
  P.push(leaf(r * .58, 0, C[2], { x: x + (R() - .5) * r * .3, y: y + r * .55 * sy, z: z + (R() - .5) * r * .3, sy: .62, band }));
  if (o.fleck !== false) P.push(leaf(r * .26, 0, C[3], { x: x + (R() - .5) * r * .7, y: y + r * .78 * sy, z: z + (R() - .5) * r * .7, sy: .7, band }));
}
// the deep greens of a broadleaf: shadow, body, sunlit, fleck (the old crowns were one lime green; the chart's are deep
// greens with bright tops)
const OAKC = [['#1f3a20', '#33592b', '#4a7634', '#6c9744'], ['#22401f', '#3a6230', '#517f39', '#76a148'], ['#1d3822', '#2f5530', '#45703a', '#6a9446']];

function oakG(v) {
  const R = T.mulberry(31 + v * 17), P = [], bark = '#5a4330', bark2 = '#463426', top = v ? 2.1 : 1.85, W = v ? 1.15 : 1.0, band = [1.9, v ? 4.6 : 4.3, .45];
  const dg = (a, r) => [Math.cos(a) * r * (v ? 1.2 : 1), Math.sin(a) * r * (v ? .82 : 1)]; // the second shape: a lopsided, spreading crown
  trunk(P, [[0, 0, 0], [.08, top * .55, .02], [v ? -.12 : .1, top, .05]], [.34, .26, .21], bark, 7);
  roots(P, 5, .14, .6, bark2, R);
  const tx = v ? -.12 : .1;
  // main limbs out towards the crown masses (they show between the lobes)
  for (let i = 0; i < 4; i++) { const [x, z] = dg(i * 1.57 + .4, W * .95); P.push(limb([tx, top - .15, .05], [x * .8, top + .8 + (i % 2) * .25, z * .8], .14, .05, bark, 4)); }
  // a broad crown of four layered masses round a high central dome
  for (let i = 0; i < 4; i++) { const [x, z] = dg(i * 1.57 + .4 + R() * .3, W * (1 + R() * .12)); clump(P, x, top + 1.05 + R() * .25, z, .88 + R() * .1, OAKC[i % 3], band, R, { fleck: i % 2 === 0 }); }
  clump(P, v ? -.2 : .1, top + 1.85, -.05, .92, OAKC[1], band, R);
  return merge(P);
}
const OLIVEC = ['#45553e', '#5f7254', '#7a8e6a', '#9cae8a'];
function oliveG(v) {
  const R = T.mulberry(57 + v * 13), P = [], bark = '#5f5040', bark2 = '#7d6a58', band = [1.45, 2.75, .15];
  // gnarled, twisted, often split trunk with knots, and a swollen foot
  if (v) { trunk(P, [[-.05, 0, 0], [-.32, .7, .18], [-.4, 1.45, .05]], [.2, .15, .09], bark, 5, 1.3); trunk(P, [[.08, 0, 0], [.38, .75, -.18], [.45, 1.5, -.1]], [.19, .14, .08], bark2, 5, 1.3); }
  else trunk(P, [[0, 0, 0], [.22, .45, .08], [-.04, .95, .16], [.24, 1.4, .02]], [.27, .21, .17, .11], bark, 5, 1.3);
  P.push(part(ico(.36, 0), bark, { y: .12, sy: .45, lump: .5, shade: .6, k: K_BARK }));
  roots(P, 3, .13, .5, bark2, R);
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .3, .8); P.push(limb([v ? (i % 2 ? .45 : -.4) : .24, 1.4, 0], [x, 1.85 + R() * .2, z], .08, .03, bark2, 3)); }
  // a loose crown of silvery grey-green tufts, open enough for the branches to show, each with a pale sunlit top
  for (let i = 0; i < 2; i++) P.push(leaf(.62, 0, i ? OLIVEC[1] : OLIVEC[0], { x: (v ? -.1 : .15) + (i - .5) * .5, y: 2.0 + i * .12, z: (v ? .1 : -.1) - (i - .5) * .3, sy: .6, band }));
  for (let i = 0; i < 6; i++) {
    const [x, z] = deg(i * 1.05 + (R() - .5) * .9, .55 + R() * .4), r = .4 + R() * .2, y = 1.85 + R() * .5;
    P.push(leaf(r, 0, i % 2 ? OLIVEC[1] : '#566a4c', { x, y, z, sy: .55 + R() * .15, ry: R() * 3, lump: .35, band }));
    if (i % 2 === 0) P.push(leaf(r * .5, 0, OLIVEC[2], { x: x * .9, y: y + r * .35, z: z * .9, sy: .6, band }));
  }
  P.push(leaf(.24, 0, OLIVEC[3], { x: .2, y: 2.45, z: -.15, sy: .6, band }));
  return merge(P);
}
// one cypress spire into P at (x, z), height H
function cypressInto(P, x, z, H, v, R, s = 1) {
  const band = [.4, H];
  P.push(limb([x, 0, z], [x, .8, z], .15 * s, .1 * s, '#5b4632', 5));
  // a dense flame-shaped spire, its surface broken into lumps
  const prof = (v ? [[.04, .3], [.5, .6], [.7, 1.3], [.74, 2.1], [.66, 3.0], [.5, 3.9], [.3, 4.7], [.03, 5.4]] : [[.04, .3], [.44, .6], [.6, 1.3], [.64, 2.2], [.58, 3.2], [.46, 4.1], [.3, 5.0], [.03, 6.1]]).map(([r, y]) => new THREE.Vector2(r * s, y * H / (v ? 5.4 : 6.1)));
  P.push(part(new THREE.LatheGeometry(prof, 7), '#24452c', { x, z, lump: .32, flat: true, seed: 3 + v + x, shade: S, band, k: K_LEAF }));
  // bulges of foliage up the sides, lit on the sun side, and a lighter tip
  const bulge = ['#2c5034', '#36603c', '#447048'];
  for (let i = 0; i < 4; i++) { const y = 1.4 + i * (H - 2.2) / 4, a = i * 2.4 + v + x; P.push(leaf((.4 - i * .05) * s, 0, bulge[i % 3], { x: x + Math.cos(a) * .42 * s, y, z: z + Math.sin(a) * .42 * s, sy: 2.2, band })); }
  P.push(leaf(.17 * s, 0, '#5f8f58', { x, y: H - .55, z, sy: 1.8, band }));
}
function cypressG(v) {
  const R = T.mulberry(73 + v * 11), P = [];
  cypressInto(P, 0, 0, v ? 5.4 : 6.1, v, R);
  roots(P, 3, .1, .35, '#5b4632', R);
  return merge(P);
}
// a cluster of three cypresses of different heights (the chart's "cypress cluster")
function cypressesG(v) {
  const R = T.mulberry(77 + v * 5), P = [];
  cypressInto(P, 0, 0, v ? 6.4 : 6.0, v, R);
  cypressInto(P, .85, .45, v ? 4.6 : 5.0, 1 - v, R, .85);
  cypressInto(P, -.55, .8, v ? 3.8 : 4.2, v, R, .75);
  return merge(P);
}
function stonepineG(v) {
  const R = T.mulberry(91 + v * 19), P = [], bark = '#7a5234', bark2 = '#93664a', top = v ? 4.0 : 3.5, lean = v ? -.45 : .35, band = [top + .1, top + 1.4, .45];
  // a tall bare trunk with a slight lean, forking into a few bare limbs under the umbrella
  trunk(P, [[0, 0, 0], [lean * .3, top * .5, .05], [lean, top - .3, .1]], [.22, .17, .14], bark, 6);
  roots(P, 3, .12, .5, bark2, R);
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .5, 1.2); P.push(limb([lean, top - .4, .1], [lean * .6 + x, top + .3, z], .1, .04, bark2, 4)); }
  // umbrella: a broad flat dome of clumps, dark underneath, sunlit on top
  const W = v ? 1.05 : 1.25, mids = ['#30502c', '#3a5c33', '#355830', '#426638'];
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + R() * .4, W); P.push(leaf(1.0 + R() * .12, 1, mids[i], { x: lean * .6 + x, y: top + .45 + R() * .15, z, sy: .4, band })); }
  P.push(leaf(1.05, 1, '#4b6e3c', { x: lean * .6, y: top + .7, z: 0, sy: .38, band }));
  for (let i = 0; i < 2; i++) { const [x, z] = deg(i * 3.14 + .8, W * .9); P.push(leaf(.6, 0, '#223a20', { x: lean * .6 + x, y: top + .2, z, sy: .4, band })); }
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.6 + R(), .55 + R() * .5); P.push(leaf(.34, 0, i % 2 ? '#5f8448' : '#6a9050', { x: lean * .6 + x, y: top + 1.0, z, sy: .45, band })); }
  return merge(P);
}
// tiers of needles for the pines and firs: drooping open cones with ragged rims, and (snow) a white mantle on each
function tiers(P, n, H, y0, rr, cols, v, R, snow, seg = [7, 1]) {
  const band = [1.1, H];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = y0 + t * (H - y0 - 1.0), r = (rr[0] - t * rr[1]) * (v ? .92 : 1), h = 1.25 - t * .4;
    const g = new THREE.ConeGeometry(r, h, seg[0], seg[1], true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (Math.abs(p.getY(k) + h / 2) < 1e-4) { const a = Math.atan2(p.getZ(k), p.getX(k)), j = 1 + Math.sin(a * 4 + i) * .12; p.setX(k, p.getX(k) * j); p.setZ(k, p.getZ(k) * j); p.setY(k, p.getY(k) - .14); } // ragged, drooping rim
    P.push(part(g, cols[i], { y: y + h / 2, ry: i * .7 + R(), lump: .2, seed: i * 5 + v, shade: S, band, k: K_LEAF }));
    if (snow) { const gs = new THREE.ConeGeometry(r * .93, h * .8, 7, 1, true); P.push(part(gs, i % 2 ? '#eef3f8' : '#e4ecf4', { y: y + h * .6 + .05, ry: i * .7 + .2, lump: .3, seed: i * 3 + 1, shade: .6, k: K_SNOW })); }
  }
}
const PINEC = ['#1d3a28', '#234430', '#2a4d36', '#31573d', '#396046', '#426a4e'];
function pineG(v) {
  const R = T.mulberry(113 + v * 7), P = [], H = v ? 5.2 : 4.6;
  P.push(limb([0, 0, 0], [0, 1.4, 0], .17, .1, '#4e3a2a', 5));
  roots(P, 3, .12, .45, '#4e3a2a', R);
  tiers(P, v ? 6 : 5, H, 1.0, [1.35, 1.0], PINEC, v, R, false, [8, 2]);
  return merge(P);
}
const FIRC = ['#183428', '#1c3a2e', '#214234', '#264a3a', '#2c5240', '#325a46', '#38624c', '#406a52'];
// Greek fir high in the mountains: tall, narrow and dark, its tiers drooping at the tips
function firG(v, snow = false) {
  const R = T.mulberry(191 + v * 13 + (snow ? 3 : 0)), P = [], H = v ? 7.2 : 6.2;
  P.push(limb([0, 0, 0], [0, .9, 0], .2, .14, '#4a3a2c', 6));
  roots(P, 3, .12, .45, '#4a3a2c', R);
  tiers(P, v ? 8 : 7, H, .7, [1.2, .98], FIRC, v, R, snow);
  P.push(part(coneG(.12, .7, 5), snow ? '#eef3f8' : '#4c7a5c', { y: H - .1, k: snow ? K_SNOW : K_LEAF }));
  if (snow) P.push(part(ico(.8, 0), '#e6edf4', { y: .05, sy: .18, sx: 1.4, sz: 1.4, k: K_SNOW })); // a drift at its foot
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
// ------------------------------------------------------------------ v31: the tall trees
// Roy: "add more kinds of trees, tall and very tall, with lots of branches and leaves, so it is impressive". Four new
// species, two shapes each, on their own placement pass (Chunk.tall, below) so every tree that stood before still stands:
//   grandoak  TALL   (~13 m): an old oak, a thick knuckled trunk on buttress roots, a low tier of five long limbs that carry
//                   the wide skirt of the crown, a second tier and a high dome; some of them are the Hamadryad Oak (hamadryad.js)
//   blackpine TALL   (~15 m): a black pine, a straight bare bole with snapped stubs and whorls of flat needle pads
//   titan     VERY TALL (~24 m): a landmark giant, the sacred oak (v0) or the old plane (v1): three leaders out of a
//                   massive trunk, tiers of limbs, dozens of layered leaf masses and roots that crawl over the ground
//   titanfir  VERY TALL (~27 m): a giant fir of the mountain woods, fourteen drooping tiers over a stout trunk
// Every part keeps its height on the standing tree (attribute aY) so the swaying (tallMaterial) bends the tree as a whole,
// and the parts of the oak's lower limbs carry a tag ({arm, seg}) so the Hamadryad's rig can take them apart (tallRig).
const ONE3 = new THREE.Vector3(1, 1, 1);
// the frames of one limb: segment j runs along its own +z from the origin of M[j]; yaw turns it round the trunk, el lifts it
function armMats(base, yaw, el, lens, bends) {
  const M = [new THREE.Matrix4().compose(new THREE.Vector3(base[0], base[1], base[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(-el, yaw, 0, 'YXZ')), ONE3)];
  for (let j = 1; j < lens.length; j++) M.push(M[j - 1].clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, 0, lens[j - 1]), new THREE.Quaternion().setFromEuler(new THREE.Euler(-bends[j - 1], 0, 0)), ONE3)));
  return M;
}
const atM = (M, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray();
// the parts pushed by f() into P are tagged (the rig takes the tagged ones apart)
function tagged(P, tag, f) { const n = P.length; f(); for (let i = n; i < P.length; i++) P[i].userData.tag = tag; }
// merge with each vertex's height on the standing tree (aY): the sway bends by it
function mergeY(parts) {
  const g = merge(parts), p = g.attributes.position.array, y = new Float32Array(p.length / 3);
  let o = 0; for (const q of parts) { const a = q.attributes.aY ? q.attributes.aY.array : null, pp = q.attributes.position.array; for (let i = 0; i < pp.length / 3; i++) y[o + i] = a ? a[i] : pp[i * 3 + 1]; o += pp.length / 3; }
  g.setAttribute('aY', new THREE.BufferAttribute(y, 1)); return g;
}
const GRANDC = [['#1c361d', '#2e5328', '#456f33', '#679341'], ['#1f3b1e', '#355d2c', '#4c7a37', '#6f9c45'], ['#1b3420', '#2c5030', '#426c3a', '#649046'], ['#22401f', '#3a6230', '#517f39', '#76a148']];
// one long limb of a big broadleaf: three segments that curl up into the crown, side twigs with small tufts, a big layered
// mass at the end of the last two segments (the skirt of the crown)
function bigLimb(P, A, i, bark, band, R, leafK = 1) {
  const M = armMats(A.base, A.yaw, A.el, A.lens, A.bends), rr = A.r;
  for (let j = 0; j < 3; j++) tagged(P, { arm: i, seg: j }, () => {
    const L = A.lens[j], r0 = rr[j], r1 = rr[j + 1];
    P.push(limb(atM(M[j], 0, 0, 0), atM(M[j], 0, 0, L + (j < 2 ? r1 * .6 : 0)), r0, r1, bark, j ? 5 : 6));
    if (j < 2) P.push(part(ico(r1 * 1.25, 0), bark, { ...vxyz(atM(M[j], 0, 0, L)), lump: .45, shade: .6, k: K_BARK })); // the knuckle at the bend
    // a side twig either way, each with a tuft
    for (const sd of j === 0 ? [1] : [-1, 1]) {
      const a = atM(M[j], 0, 0, L * .55), b = atM(M[j], sd * (.9 + R() * .4), .55 + R() * .4, L * .55 + .5);
      P.push(limb(a, b, r1 * .55, r1 * .25, bark, 3));
      if (leafK && j) P.push(leaf((.55 + R() * .2) * leafK, -1, A.C[j % 3 === 1 ? 1 : 2], { ...vxyz(b), sy: .7, band }));
    }
    if (leafK && j >= 1) { // the masses: one at the end of the middle segment, a big one (with a lobe) at the tip
      const tip = atM(M[j], (R() - .5) * .3, .35, L + (j === 2 ? .3 : 0));
      clump(P, tip[0], tip[1], tip[2], (j === 2 ? 1.55 : 1.15) * leafK + R() * .15, A.C, band, R, { fleck: j === 2, d: j === 2 ? 1 : 0 });
      if (j === 2) { const lb = atM(M[j], (R() - .5) * 1.6, -.25, L - .9); P.push(leaf(.95 * leafK, 0, A.C[1], { ...vxyz(lb), sy: .75, band })); }
    }
  });
  return M;
}
const vxyz = (a) => ({ x: a[0], y: a[1], z: a[2] });
// the grand oak: returns its parts and the frames of its five lower limbs (A: the limb plans)
function grandoakParts(v, leafK = 1) {
  const R = T.mulberry(611 + v * 37), P = [], bark = v ? '#56412e' : '#4c3a2a', bark2 = v ? '#3f3022' : '#3a2c20', H = v ? 13.4 : 12.6, band = [5.0, H, .45];
  const tp = v ? [[0, 0, 0], [-.16, 2.3, .1], [.12, 4.5, -.08], [-.08, 6.9, .12], [.06, 9.2, -.04]] : [[0, 0, 0], [.18, 2.4, .06], [-.12, 4.6, .14], [.1, 7.0, -.05], [-.05, 9.4, .08]];
  trunk(P, tp, [.95, .74, .6, .44, .27], bark, 10, 1.1);
  // buttress roots: thick flares that run out over the ground, a second smaller ring between them
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + R() * .5, L = 1.7 + R() * 1.2; P.push(limb([Math.cos(a) * .35, 1.4, Math.sin(a) * .35], [Math.cos(a) * L, -.08, Math.sin(a) * L], .52, .13, i % 2 ? bark2 : bark, 4)); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + .6 + R() * .4, L = 1.1 + R() * .6; P.push(limb([Math.cos(a) * .5, .55, Math.sin(a) * .5], [Math.cos(a) * L, -.05, Math.sin(a) * L], .26, .08, bark2, 3)); }
  // burls and an old wound on the bole
  for (let i = 0; i < 4; i++) { const a = i * 1.9 + R(), y = 1.6 + i * 1.5 + R() * .5, rr = .62 - i * .06; P.push(part(ico(.24 + R() * .12, 0), i % 2 ? bark2 : bark, { x: Math.cos(a) * rr, y, z: Math.sin(a) * rr, lump: .55, shade: .6, k: K_BARK, sy: 1.3 })); }
  P.push(part(new THREE.SphereGeometry(.3, 7, 5), '#20160f', { x: -.5, y: 1.25, z: -.52, sx: .5, sy: 1.1, sz: .6, k: K_BARK })); // a dark hollow low on the shaded side
  // the lower tier: five long limbs carrying the skirt of the crown (the Hamadryad's lashes)
  const arms = [];
  for (let i = 0; i < 5; i++) {
    const yaw = i / 5 * 6.283 + v * .45 + (R() - .5) * .45, y = 4.1 + (i % 3) * .5 + R() * .3, el = .4 + R() * .12;
    const A = { base: [Math.sin(yaw) * .42, y, Math.cos(yaw) * .42], yaw, el, lens: [2.6 + R() * .3, 2.4 + R() * .3, 2.1 + R() * .3], bends: [.24 + R() * .08, .3 + R() * .08], r: [.36, .26, .17, .08], C: GRANDC[i % 4] };
    bigLimb(P, A, i, bark, band, R, leafK); arms.push(A);
  }
  // the upper tier: four limbs forking out of the trunk's top into the high masses
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + .8 + v * .3 + R() * .3, [x, z] = deg(a, 2.6 + R() * .5), b = [x, 10.2 + R() * .6, z], f0 = [x * .45, 8.2, z * .45];
    P.push(limb([tp[3][0], 7.0, tp[3][2]], f0, .32, .2, bark, 6)); P.push(limb(f0, b, .2, .09, bark, 5));
    P.push(limb(f0, [x * .7 + z * .25, 9.6, z * .7 - x * .25], .12, .05, bark, 3));
    if (leafK) { clump(P, b[0], b[1] + .4, b[2], (1.5 + R() * .2) * leafK, GRANDC[(i + 1) % 4], band, R, { fleck: i % 2 === 0 }); P.push(leaf(1.0 * leafK, 0, GRANDC[i % 4][1], { x: x * .62 + z * .3, y: 9.4, z: z * .62 - x * .3, sy: .75, band })); }
  }
  // the dome: three high masses round the leader's tip and a crown on top
  if (leafK) {
    for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + v, 1.4); clump(P, x, 11.4 + R() * .4, z, 1.45 + R() * .15, GRANDC[i % 4], band, R, { fleck: i !== 1 }); }
    clump(P, .1, H - 1.1, -.05, 1.35, GRANDC[3], band, R);
    // shade masses deep in the crown, so it never shows the sky through its middle
    for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + .3, 1.7); P.push(leaf(1.25, 1, GRANDC[i % 4][0], { x, y: 7.9 + R() * .5, z, sy: .7, band })); }
  }
  return { P, arms, H, face: { y: 2.9, r: .7 } };
}
function grandoakG(v) { return mergeY(grandoakParts(v).P); }
// the Hamadryad's body: the same tree in pieces (hamadryad.js): the body (all that is not a lower limb), each limb's three
// segments in their own frames, and the leafless, greyed tree it leaves when it dies
const RIGS = {};
export function tallRig(v = 0) {
  if (RIGS[v]) return RIGS[v];
  const { P, arms, H, face } = grandoakParts(v), body = [], seg = arms.map(() => [[], [], []]);
  for (const q of P) { const t = q.userData.tag; if (t) seg[t.arm][t.seg].push(q); else body.push(q); }
  const out = { v, H, face, body: mergeY(body), arms: arms.map((A, i) => {
    const M = armMats(A.base, A.yaw, A.el, A.lens, A.bends);
    // each segment in its own frame, bark and leaves apart (awake, the Hamadryad's lower limbs shed their leaves: bare whips)
    const own = (ps, j) => (ps.length ? mergeY(ps).applyMatrix4(M[j].clone().invert()) : null), isLeaf = (q) => q.attributes.aK?.array[0] === K_LEAF;
    return { base: A.base, yaw: A.yaw, el: A.el, lens: A.lens, bends: A.bends, segs: seg[i].map((ps, j) => own(ps.filter((q) => !isLeaf(q)), j)), leaves: seg[i].map((ps, j) => own(ps.filter(isLeaf), j)) };
  }) };
  // the dead tree: no leaves but a few brown tatters, the bark gone grey
  const D = grandoakParts(v, 0).P, grey = new THREE.Color('#6a625a');
  for (const q of D) { const c = q.attributes.color.array; for (let i = 0; i < c.length; i += 3) { const l = (c[i] * .3 + c[i + 1] * .59 + c[i + 2] * .11); c[i] = l * .55 + grey.r * .5; c[i + 1] = l * .55 + grey.g * .5; c[i + 2] = l * .55 + grey.b * .5; } }
  const R = T.mulberry(77 + v);
  for (const A of arms) { const M = armMats(A.base, A.yaw, A.el, A.lens, A.bends), b = atM(M[2], 0, .1, A.lens[2]); D.push(leaf(.45 + R() * .2, 0, R() < .5 ? '#6e5530' : '#7d6438', { ...vxyz(b), sy: .6 })); }
  out.dead = mergeY(D);
  return (RIGS[v] = out);
}

// the black pine: a straight bare bole with snapped stubs, then whorls of near-flat limbs carrying dark needle pads
const BPC = [['#14281e', '#1d3a2a', '#274a34', '#3a6248'], ['#162c20', '#21402e', '#2c5038', '#41694c']];
function blackpineG(v) {
  const R = T.mulberry(733 + v * 19), P = [], bark = '#5a4636', bark2 = '#3e3026', H = v ? 15.6 : 14.4, band = [6.5, H, .3];
  trunk(P, [[0, 0, 0], [.06, H * .35, -.04], [-.05, H * .7, .05], [.02, H - .6, 0]], [.55, .42, .28, .12], bark, 8);
  roots(P, 5, .26, 1.3, bark2, R, 4);
  for (let i = 0; i < 6; i++) { const a = i * 2.4 + R(), y = 2.2 + i * .7, [x, z] = deg(a, .7); P.push(limb([x * .3, y, z * .3], [x, y + .25, z], .07, .03, bark2, 3)); } // snapped stubs low on the bole
  const n = v ? 7 : 6;
  for (let w = 0; w < n; w++) {
    const t = w / (n - 1), y = 6.4 + t * (H - 7.6), rr = 3.3 - t * 2.1 + (w === 0 ? .4 : 0), k = 3 + (w < n - 2 ? 1 : 0), C = BPC[w % 2];
    for (let i = 0; i < k; i++) {
      const a = i / k * 6.283 + w * 1.1 + R() * .5, L = rr * (.75 + R() * .3), [x, z] = deg(a, L), end = [x, y + .35 + t * .3, z];
      P.push(limb([0, y - .2, 0], end, .14 - t * .07, .04, bark, 4));
      // a flat pad of needles at the end, a second one half way, a pale sunlit top
      P.push(leaf(1.05 - t * .35, 0, C[1], { x: end[0], y: end[1] + .1, z: end[2], sx: 1.35, sy: .42, sz: 1.35, ry: a, band }));
      P.push(leaf(.6 - t * .15, -1, C[2], { x: end[0] * .97, y: end[1] + .38, z: end[2] * .97, sx: 1.2, sy: .4, sz: 1.2, band }));
      if (L > 1.6) P.push(leaf(.7 - t * .2, -1, C[0], { x: x * .55, y: y + .05, z: z * .55, sx: 1.3, sy: .45, sz: 1.3, band }));
    }
  }
  P.push(leaf(.9, 0, BPC[0][1], { y: H - .3, sx: 1.4, sy: .5, sz: 1.4, band })); P.push(leaf(.5, 0, BPC[1][3], { y: H + .05, sx: 1.2, sy: .45, sz: 1.2, band }));
  return mergeY(P);
}

// the titans: very tall landmark trees. v0 the sacred oak (gnarled, spreading, deep greens), v1 the old plane (pale mottled
// bark, a taller, rounder crown)
const PLANEC = [['#22451f', '#36662c', '#4f8338', '#86b555'], ['#20421e', '#33602a', '#4a7d35', '#7cab4e'], ['#244820', '#3a6a2f', '#548a3c', '#8ebc5a']];
function titanG(v) {
  const R = T.mulberry(811 + v * 53), P = [], bark = v ? '#857a66' : '#4a3828', bark2 = v ? '#a89e86' : '#36291d', CC = v ? PLANEC : GRANDC, H = v ? 25.5 : 23.5, band = [9, H, .45];
  // the bole: wide and short-forked; the plane's goes higher before it splits
  const fy = v ? 10.5 : 8.5;
  trunk(P, [[0, 0, 0], [.25, fy * .35, -.1], [-.2, fy * .7, .15], [.05, fy, 0]], [1.75, 1.35, 1.1, .92], bark, 12, 1.08);
  // roots that crawl out over the ground, some of them looping back down
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * 6.28 + R() * .4, L = 3.2 + R() * 2.4, m = [Math.cos(a) * L * .55, .55 + R() * .3, Math.sin(a) * L * .55];
    P.push(limb([Math.cos(a) * .7, 2.4, Math.sin(a) * .7], m, .85, .42, i % 2 ? bark2 : bark, 5));
    P.push(limb(m, [Math.cos(a + .15) * L, -.12, Math.sin(a + .15) * L], .42, .14, bark, 4));
  }
  if (v) for (let i = 0; i < 9; i++) P.push(part(ico(.35 + R() * .25, 0), bark2, { x: Math.cos(i * 2.3) * 1.25, y: 1 + i * 1.0, z: Math.sin(i * 2.3) * 1.25, sx: .55, sz: .55, sy: 1.5, k: K_BARK })); // the plane's pale patches
  else for (let i = 0; i < 6; i++) { const a = i * 2.2 + R(); P.push(part(ico(.5 + R() * .25, 0), bark2, { x: Math.cos(a) * 1.25, y: 1.5 + i * 1.2, z: Math.sin(a) * 1.25, lump: .55, shade: .6, k: K_BARK, sy: 1.3 })); } // the oak's burls
  P.push(part(new THREE.SphereGeometry(.7, 8, 6), '#1c130d', { x: .95, y: 2.2, z: -1.05, sx: .55, sy: 1.25, sz: .6, k: K_BARK })); // a hollow you could stand in
  // three leaders out of the fork, each with three tiers of limbs, every limb ending in a big layered mass with a lobe or two
  const lead = [];
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + R() * .4 + v, [x, z] = deg(a, v ? 2.4 : 3.4), top = [x, H - 4.5 - R() * 2, z], mid = [x * .45, fy + (top[1] - fy) * .45, z * .45];
    trunk(P, [[0, fy - .3, 0], mid, top], [.85, .62, .3], bark, 9, 1.08); lead.push(top);
    for (let k = 0; k < 3; k++) { // tiers up the leader
      const t = k / 2, o = [mid[0] + (top[0] - mid[0]) * t * .8, mid[1] + (top[1] - mid[1]) * t * .8 - 1.2, mid[2] + (top[2] - mid[2]) * t * .8];
      for (let s = 0; s < 3 - (k === 2 ? 1 : 0); s++) {
        const b = a + (s - 1) * (1.0 - t * .3) + (R() - .5) * .4, L = (v ? 4.6 : 6.4) - t * 2.0 + R() * .8, e = [o[0] + Math.cos(b) * L, o[1] + 1.6 + R() * 1.2 - (v ? 0 : (1 - t) * .8), o[2] + Math.sin(b) * L];
        const kn = [o[0] + Math.cos(b) * L * .5, o[1] + .9, o[2] + Math.sin(b) * L * .5];
        P.push(limb(o, kn, .38 - t * .12, .24 - t * .08, bark, 6)); P.push(limb(kn, e, .24 - t * .08, .1, bark, 5));
        P.push(limb(kn, [kn[0] - Math.sin(b) * 1.2, kn[1] + 1, kn[2] + Math.cos(b) * 1.2], .12, .05, bark, 3)); // a side branch
        const C = CC[(i + k + s) % CC.length];
        clump(P, e[0], e[1] + .5, e[2], 2.0 - t * .3 + R() * .3, C, band, R, { fleck: s !== 1 });
        P.push(leaf(1.35 - t * .2, -1, C[1], { x: kn[0] - Math.sin(b) * 1.3, y: kn[1] + 1.3, z: kn[2] + Math.cos(b) * 1.3, sy: .72, band }));
        if (k < 2) P.push(leaf(1.2, -1, C[0], { x: (o[0] + e[0]) / 2, y: (o[1] + e[1]) / 2 - .5, z: (o[2] + e[2]) / 2, sy: .6, band })); // a hanging shadowed lobe
      }
    }
    clump(P, top[0], top[1] + 1.4, top[2], 2.2, CC[i % CC.length], band, R);
  }
  // the crown's heart and its top: big shadowed masses inside, a sunlit dome over the leaders
  for (let i = 0; i < 5; i++) { const [x, z] = deg(i * 1.257 + .4, 3.6); P.push(leaf(2.2, 1, CC[i % CC.length][0], { x, y: fy + 4.5 + R() * 2, z, sy: .72, band })); }
  clump(P, 0, H - 2.2, 0, 2.5, CC[0], band, R);
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .9, 2.6); clump(P, x, H - 3.8 + R(), z, 2.0, CC[(i + 1) % CC.length], band, R, { fleck: false }); }
  return mergeY(P);
}
// the giant fir of the mountain woods
const TFIRC = ['#152f24', '#183428', '#1c3a2e', '#1f402f', '#214234', '#244638', '#264a3a', '#294e3d', '#2c5240', '#2f5643', '#325a46', '#355e49', '#38624c', '#3c664f', '#406a52'];
function titanfirG(v) {
  const R = T.mulberry(911 + v * 29), P = [], H = v ? 28 : 26;
  trunk(P, [[0, 0, 0], [.08, 6, -.05], [-.04, 12, .04], [0, H - 2, 0]], [1.1, .8, .55, .15], '#4a3a2c', 9);
  roots(P, 7, .5, 2.4, '#3e3024', R, 4);
  const n = v ? 15 : 14, band = [3, H];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), y = 3.2 + t * (H - 4.6), r = (5.2 - t * 4.4) * (v ? .92 : 1) * (1 + Math.sin(i * 2.7) * .06), h = 2.4 - t * 1.1;
    const g = new THREE.ConeGeometry(r, h, 10, 2, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) if (Math.abs(p.getY(k) + h / 2) < 1e-4) { const a = Math.atan2(p.getZ(k), p.getX(k)), j = 1 + Math.sin(a * 5 + i) * .14; p.setX(k, p.getX(k) * j); p.setZ(k, p.getZ(k) * j); p.setY(k, p.getY(k) - .35); }
    P.push(part(g, TFIRC[i], { y: y + h / 2, ry: i * .7 + R(), lump: .18, seed: i * 5 + v, shade: S, band, k: K_LEAF }));
    if (i < n - 3 && i % 2 === 0) for (let s = 0; s < 3; s++) { const a = s * 2.1 + i, [x, z] = deg(a, r * .8); P.push(leaf(.55 + (1 - t) * .4, 0, TFIRC[Math.min(14, i + 2)], { x, y: y + .1, z, sx: 1.4, sy: .5, sz: 1.4, band })); } // drooping tips
  }
  P.push(part(coneG(.2, 1.4, 6), '#4c7a5c', { y: H - .2, k: K_LEAF }));
  return mergeY(P);
}
// a feathered frond: a flat strip along the points `pts` (each [x, y, z, halfWidth]) across the horizontal `side`
// direction, its two edges zig-zagging (leaflets) and drooping a little either side of the midrib; faces turned up
function frond(pts, side, color, o = {}) {
  const P = [], dr = o.droop ?? .7, E = (i, sgn) => { const [x, y, z, w] = pts[i], k = i % 2 ? 1 : .55; return [x + side[0] * w * k * sgn, y - w * k * dr, z + side[1] * w * k * sgn]; };
  const tri = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; if (uz * vx - ux * vz < 0) P.push(...a, ...c, ...b); else P.push(...a, ...b, ...c); };
  for (let i = 0; i < pts.length - 1; i++) for (const sg of [-1, 1]) { const c0 = pts[i].slice(0, 3), c1 = pts[i + 1].slice(0, 3), e0 = E(i, sg), e1 = E(i + 1, sg); tri(c0, c1, e1); tri(c0, e1, e0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
  return part(g, color, { shade: .7, seed: pts[0][0] * 7 + pts[1][2] * 3, k: K_LEAF, band: o.band });
}
// date palm for the coasts: a ringed trunk curving away from the sea wind and a crown of arching feathered fronds
function palmG(v) {
  const R = T.mulberry(151 + v * 29), P = [], bark = '#7e6446', bark2 = '#5e4a32', H = v ? 5.2 : 4.4, lean = v ? .9 : -.6;
  const pt = (t) => [lean * t * t, H * t, lean * .3 * t * t];
  for (let i = 0; i < 6; i++) { const a = pt(i / 6), b = pt((i + 1) / 6); P.push(limb(a, b, .2 - i * .015, .185 - i * .015, i % 2 ? bark : bark2, 6)); P.push(part(cyl(.225 - i * .015, .2 - i * .015, .12, 6), bark2, { x: b[0], y: b[1] - .06, z: b[2], k: K_BARK })); }
  const top = pt(1), greens = ['#2a5a2c', '#33652f', '#244e28', '#3f7236', '#4a7e3a'], band = [top[1] - 1.6, top[1] + .6];
  P.push(part(ico(.36, 0), '#5c4a30', { x: top[0], y: top[1] - .15, z: top[2], sy: .8, k: K_BARK })); // the shaggy boss under the crown
  for (let i = 0; i < 11; i++) { // each frond arches up and out, then droops, its leaflets zig-zagging along both edges
    const a = i / 11 * Math.PI * 2 + R() * .3, ca = Math.cos(a), sa = Math.sin(a), L = 2.3 + R() * .5 - (i % 3 === 0 ? .4 : 0); let x = top[0], y = top[1], z = top[2], pitch = .7 + R() * .3 - (i % 3 === 0 ? .5 : 0);
    const pts = [[x, y, z, .02]];
    for (let s = 1; s <= 8; s++) { const d = L / 8; x += ca * Math.cos(pitch) * d; y += Math.sin(pitch) * d; z += sa * Math.cos(pitch) * d; pitch -= .2 + R() * .05; pts.push([x, y, z, .3 * Math.pow(Math.sin(Math.PI * Math.min(1, s / 8.5)), .6) + .02]); }
    P.push(frond(pts, [-sa, ca], greens[i % 5], { band }));
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + v; P.push(part(octa(.16), i % 2 ? '#c8822a' : '#a8601e', { x: top[0] + Math.cos(a) * .3, y: top[1] - .32, z: top[2] + Math.sin(a) * .3, sy: 1.5 })); } // dates
  P.push(part(ico(.28, 0), '#5a7a2e', { x: top[0], y: top[1] + .12, z: top[2], k: K_LEAF }));
  return merge(P);
}
// oriental plane by water and on village greens: a stout pale trunk with peeling bark under a huge rounded crown
function planeG(v) {
  const R = T.mulberry(171 + v * 31), P = [], bark = '#8c8270', bark2 = '#b8ae96', top = v ? 2.6 : 2.3, W = v ? 1.5 : 1.3, band = [2.4, 5.6, .45];
  trunk(P, [[0, 0, 0], [.1, top * .5, -.05], [-.05, top, .08]], [.42, .32, .26], bark, 8);
  roots(P, 6, .18, .8, bark, R);
  for (let i = 0; i < 4; i++) P.push(part(ico(.17 + R() * .08, 0), bark2, { x: Math.cos(i * 2.3) * .3, y: .4 + i * .45, z: Math.sin(i * 2.3) * .3, sx: .6, sz: .6, sy: 1.3 })); // pale patches
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + .3; P.push(limb([0, top - .2, 0], [Math.cos(a) * W, top + 1 + (i % 2) * .4, Math.sin(a) * W], .16, .07, bark, 5)); }
  const PC = [['#24481f', '#3a6a2e', '#52863a', '#8ab858'], ['#22441f', '#35632b', '#4c7f36', '#7fae50']];
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + R() * .4; clump(P, Math.cos(a) * W, top + 1.45 + R() * .3, Math.sin(a) * W, 1.02 + R() * .12, PC[i % 2], band, R, { fleck: i % 2 === 1 }); }
  clump(P, 0, top + 2.3, 0, 1.1, PC[0], band, R);
  return merge(P);
}
// weeping willow by rivers and lakes: a short stout trunk, a domed crown and long hanging curtains of leaves
function willowG(v) {
  const R = T.mulberry(181 + v * 37), P = [], bark = '#5a4a38', top = v ? 2.4 : 2.1, W = v ? 1.45 : 1.25, band = [.6, top + 2.6];
  trunk(P, [[0, 0, 0], [.12, top * .55, .05], [-.05, top, 0]], [.32, .25, .2], bark, 7, 1.1);
  roots(P, 4, .15, .6, bark, R);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .5; P.push(limb([0, top - .1, 0], [Math.cos(a) * W * .8, top + 1.0, Math.sin(a) * W * .8], .12, .05, bark, 4)); }
  const C = ['#3a5628', '#4a6830', '#5e7e3a', '#82a04e'];
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .3, W * .55); P.push(leaf(1.0, 1, i % 2 ? C[1] : C[0], { x, y: top + 1.25, z, sy: .62, band })); }
  P.push(leaf(.75, 0, C[2], { y: top + 1.75, sy: .6, band })); P.push(leaf(.3, 0, C[3], { x: .2, y: top + 2.05, z: -.1, sy: .7, band }));
  // the curtains: long narrow hanging blades from the rim of the crown down to near the ground
  const n = v ? 20 : 17;
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.28 + R() * .3, rr = W * (.9 + R() * .25), y1 = top + 1.15 + R() * .3, y0 = .3 + R() * .7, [x, z] = deg(a, rr);
    P.push(limb([x, y1, z], [x * 1.08, y0, z * 1.08], .27 + R() * .06, .06, C[i % 3], 4, K_LEAF));
  }
  return merge(P);
}
// orange tree for farms and gardens: a short forked trunk, a dense glossy dark crown studded with oranges
function fruitG(v) {
  const R = T.mulberry(201 + v * 41), P = [], bark = '#6a4c34', band = [1.3, 3.3];
  P.push(limb([0, 0, 0], [.08, 1.25, 0], .19, .13, bark, 6));
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + .4; P.push(limb([.06, 1.1, 0], [Math.cos(a) * .55, 1.85, Math.sin(a) * .55], .08, .04, bark, 4)); }
  const C = [['#1c3a1e', '#2f5a2a', '#477a34', '#6f9f44'], ['#1e3c20', '#33602c', '#4c8036', '#78a84a']];
  for (let i = 0; i < 3; i++) { const [x, z] = deg(i * 2.1 + .4, .55); clump(P, x, 2.0, z, .72, C[i % 2], band, R, { fleck: false }); }
  clump(P, 0, 2.55, 0, .75, C[1], band, R);
  const OR = v ? ['#f0b02a', '#e8a020'] : ['#f08a1e', '#e8781a'];
  for (let i = 0; i < 10; i++) { const a = i * 2.4 + R() * .5, r = .75 + R() * .35, y = 1.75 + R() * 1.2; P.push(part(octa(.12), OR[i % 2], { x: Math.cos(a) * r, y, z: Math.sin(a) * r * .9 })); }
  return merge(P);
}
// a slender young tree (the chart's "thin tree"): a bare whip of a trunk and three small layered tufts
function thinG(v) {
  const R = T.mulberry(221 + v * 7), P = [], bark = '#5e4a38', H = v ? 3.4 : 3.0, band = [1.6, H + .7];
  trunk(P, [[0, 0, 0], [.08, H * .5, 0], [v ? -.1 : .12, H, .05]], [.11, .08, .05], bark, 5);
  const C = v ? ['#3e5a2a', '#58763a', '#7b9a4a', '#a4bd62'] : ['#2a4a26', '#3f6630', '#5a863e', '#8ab250'];
  const pts = [[.45, H - .55, .2], [-.4, H - .3, -.15], [.05, H + .25, 0]];
  for (const [x, y, z] of pts) { P.push(limb([x * .2, y - .6, z * .2], [x * .8, y, z * .8], .04, .02, bark, 3)); clump(P, x, y, z, .48, C, band, R, { d: 0, fleck: false }); }
  return merge(P);
}
// acacia-like umbrella tree of the dry country: a thin forked trunk, splayed limbs and a flat layered canopy
function acaciaG(v) {
  const R = T.mulberry(241 + v * 11), P = [], bark = '#5a4636', top = v ? 3.2 : 2.8, band = [top + .2, top + 1.3];
  trunk(P, [[0, 0, 0], [.1, top * .45, 0]], [.17, .13], bark, 5);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + .6 + R() * .3, [x, z] = deg(a, 1.1 + R() * .4); P.push(limb([.1, top * .45, 0], [x, top + .2, z], .1, .04, bark, 4)); }
  const W = v ? 1.5 : 1.3;
  // a flat canopy of separate lobes at slightly different heights, gaps between them where the limbs show
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + R() * .3, [x, z] = deg(a, W * (.8 + R() * .25)), y = top + .35 + R() * .3;
    P.push(leaf(.75, 0, '#2e4024', { x, y: y - .1, z, sx: 1.2, sy: .2, sz: 1.2, band }));
    P.push(leaf(.68, 1, i % 2 ? '#4a5e2e' : '#55693a', { x, y: y + .04, z, sx: 1.15, sy: .22, sz: 1.15, band }));
    P.push(leaf(.32, 0, '#6e8444', { x: x + (R() - .5) * .3, y: y + .14, z: z + (R() - .5) * .3, sy: .35, band }));
  }
  P.push(leaf(.7, 0, '#4f6434', { y: top + .7, sx: 1.2, sy: .22, sz: 1.2, band }));
  return merge(P);
}
// dragon tree (the chart's desert tree) for the hottest coasts: a stout trunk forking again and again into a dense
// umbrella, every branch tip a tuft of stiff sword leaves
function dragonG(v) {
  const R = T.mulberry(261 + v * 3), P = [], bark = '#8a7a66', bark2 = '#6e604e', top = v ? 1.9 : 1.6;
  trunk(P, [[0, 0, 0], [0, top, 0]], [.38, .3], bark, 7);
  roots(P, 4, .16, .5, bark2, R);
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + R() * .3, [x, z] = deg(a, .8), m = [x, top + .9, z];
    P.push(limb([0, top - .1, 0], m, .17, .11, bark, 5));
    for (let j = 0; j < 2; j++) { const [x2, z2] = deg(a + (j - .5) * .9, .7), e = [m[0] + x2, m[1] + .8 + R() * .2, m[2] + z2]; P.push(limb(m, e, .1, .07, bark2, 4)); tips.push(e); }
  }
  P.push(leaf(1.45, 1, '#1e3622', { y: top + 1.55, sx: 1.05, sy: .22, sz: 1.05 })); // the shade under the tufts
  for (const [x, y, z] of tips) {
    P.push(leaf(.42, 0, '#2c5230', { x, y: y + .05, z, sy: .55 }));
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + x * 3, [dx, dz] = deg(a, .62), up = k % 2 ? .45 : .2; P.push(spike([x, y + .1, z], [x + dx, y + up, z + dz], .12, k % 2 ? '#4a7a40' : '#3a6636', 3)); }
  }
  return merge(P);
}
// agave on the hot coasts and in the scrub: a rosette of thick blue-green blades (v 1: with its tall flower spike)
function agaveG(v) {
  const R = T.mulberry(281 + v * 13), P = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, out = i < 7 ? 1.05 : .55, up = i < 7 ? .5 : 1.0, L = (i < 7 ? 1.25 : 1.0) + R() * .2, [x, z] = deg(a, out * L);
    P.push(spike([0, .1, 0], [x, up * L, z], .2, i < 7 ? '#587e68' : '#71967c', 4));
  }
  P.push(part(ico(.3, 0), '#4a7462', { y: .18, sy: .6, k: K_LEAF }));
  if (v) {
    P.push(limb([0, .2, 0], [.1, 3.0, 0], .06, .035, '#7a6a3a', 4));
    for (let i = 0; i < 5; i++) { const y = 2.0 + i * .22, a = i * 2.2; P.push(limb([.07, y, 0], [.07 + Math.cos(a) * .4, y + .15, Math.sin(a) * .4], .02, .015, '#7a6a3a', 3)); P.push(part(ico(.13, 0), i % 2 ? '#e8c43a' : '#d8b030', { x: .07 + Math.cos(a) * .42, y: y + .2, z: Math.sin(a) * .42, sy: .7 })); }
  }
  return merge(P);
}
// prickly pear, the cactus of Greek coasts and stone walls: flat oval pads stacked on pads, red fruit on their rims
function pricklypearG(v) {
  const R = T.mulberry(301 + v * 17), P = [], C = ['#4f7a38', '#5f8a42', '#6e9a4c'];
  const pad = (x, y, z, ry, rz, s, c) => { P.push(part(ico(.36 * s, 0), c, { x, y, z, sx: .9, sy: 1.15, sz: .3, ry, rz, lump: .15, shade: .9, k: K_LEAF })); return [x - Math.sin(rz) * .38 * s, y + Math.cos(rz) * .38 * s, z]; };
  const base = [[0, .38, 0, 0, 0, 1.1], [.4, .35, .2, 1.2, -.3, .95], [-.35, .32, -.15, 2.2, .3, .9]];
  base.forEach(([x, y, z, ry, rz, s], i) => {
    const t = pad(x, y, z, ry, rz, s, C[i % 3]);
    for (let j = 0; j < (i === 0 ? 2 : 1); j++) { const rz2 = (j ? .5 : -.4) + (R() - .5) * .3, t2 = pad(t[0] + (j ? -.1 : .12), t[1] + .32, t[2], ry + (R() - .5) * .6, rz2, s * .85, C[(i + j + 1) % 3]); if (v || i === 0) P.push(part(octa(.07), '#c8324a', { x: t2[0], y: t2[1] + .02, z: t2[2] })); }
  });
  const g = merge(P); g.scale(1.5, 1.5, 1.5); g.computeBoundingSphere(); return g;
}
// oleander, the flowering shrub of dry river beds and coasts: dark slender-leaved mounds starred with pink (v 1: white and red)
function oleanderG(v) {
  const R = T.mulberry(321 + v * 19), P = [], band = [0, 1.6];
  const C = ['#1f3a22', '#2f5530', '#45703c', '#6a9450'];
  clump(P, 0, .75, 0, .62, C, band, R, { d: 0 }); clump(P, .55, .55, .25, .48, C, band, R, { d: 0, fleck: false }); clump(P, -.45, .5, -.25, .45, C, band, R, { d: 0, fleck: false });
  const F = v ? ['#f6f0e6', '#d83a4a', '#f6f0e6'] : ['#f07ab0', '#e85a98', '#f8a8cc'];
  for (let i = 0; i < 14; i++) { const a = i * 2.4 + R(), r = .3 + R() * .5, y = .7 + R() * .6; P.push(part(octa(.08), F[i % 3], { x: Math.cos(a) * r, y, z: Math.sin(a) * r * .8 })); }
  return merge(P);
}
// a flower bed in the meadows and gardens: low leafy mats thick with flowers of many colours
function flowerbedG(v) {
  const R = T.mulberry(341 + v * 23), P = [];
  for (let i = 0; i < 4; i++) { const [x, z] = deg(i * 1.57 + R() * .5, .55); P.push(leaf(.55, 0, i % 2 ? '#3e6a30' : '#4f7a38', { x, y: .12, z, sy: .32, band: [0, .4] })); }
  const F = v ? ['#f2e6c4', '#e8a33a', '#ffffff', '#f6d64a'] : ['#e04848', '#b06ad8', '#f07ab0', '#f2e6c4', '#e8a33a'];
  for (let i = 0; i < 18; i++) { const a = i * 2.4 + R(), r = Math.sqrt(R()) * 1.0; P.push(part(octa(.075), F[i % F.length], { x: Math.cos(a) * r, y: .26 + R() * .14, z: Math.sin(a) * r })); }
  return merge(P);
}
// twiggy dry brush of the scrub (and, frosted, of the snow): a fan of thin forking stems
function brushG(snow) {
  const R = T.mulberry(361 + (snow ? 9 : 0)), P = [], C = snow ? ['#dce6ec', '#c4d0d8'] : ['#8a7a62', '#6e604e'], tw = snow ? 1.6 : 1;
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + R() * .4, L = 1.0 + R() * .7, [x, z] = deg(a, L * .6), e = [x, L, z];
    P.push(limb([0, 0, 0], e, .035 * tw, .015 * tw, C[i % 2], 3, snow ? K_SNOW : K_BARK));
    if (i % 2 === 0) { const [x2, z2] = deg(a + .8, .25); P.push(limb([x * .6, L * .6, z * .6], [x * .6 + x2, L * .6 + .3, z * .6 + z2], .02, .01, C[1], 3, snow ? K_SNOW : K_BARK)); }
  }
  if (snow) P.push(part(ico(.45, 0), '#e8eef4', { y: .04, sy: .2, k: K_SNOW }));
  else P.push(part(ico(.3, 0), '#8a8050', { y: .06, sy: .3, k: K_LEAF }));
  return merge(P);
}
// succulents among the rocks of the dry country: a few small rosettes of fat pointed leaves
function succulentG() {
  const R = T.mulberry(381), P = [];
  [[0, 0, .5], [.6, .3, .38], [-.45, .5, .32]].forEach(([x, z, s], j) => {
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + j, [dx, dz] = deg(a, s * 1.2); P.push(spike([x, .02, z], [x + dx, s * (.7 + (i % 2) * .5), z + dz], s * .38, j === 1 ? '#8a9a62' : i % 2 ? '#5f7a5c' : '#6f8a62', 4)); }
    if (j === 0) P.push(part(octa(.07), '#e8a05a', { x, y: s * 1.1, z }));
  });
  return merge(P);
}
// snowy birch: slender white trunks with dark marks, twiggy branches, sparse wintry crowns with snow lying on them
function birchG(v) {
  const R = T.mulberry(401 + v * 3), P = [], bark = '#ebe7dd', H = v ? 5.6 : 5.0, band = [2.2, H + 1];
  const stems = v ? [[0, 0, .1, .1], [.35, .25, .2, -.1]] : [[0, 0, .05, .12], [.3, -.2, .25, -.05], [-.25, .2, -.15, -.12]];
  for (const [x, z, lx, lz] of stems) {
    const mid = [x + lx * .5, H * .5, z + lz * .5], tip = [x + lx * 1.4, H * (.9 + Math.abs(x) * .2), z + lz * 1.4];
    P.push(limb([x, 0, z], mid, .13, .1, bark, 5)); P.push(limb(mid, tip, .1, .045, bark, 5));
    for (let i = 0; i < 2; i++) { const t = .18 + i * .25; P.push(part(new THREE.BoxGeometry(.24, .06, .24), '#2a2622', { x: x + lx * t, y: H * t, z: z + lz * t, ry: R() * 3 })); } // the dark marks
    for (let i = 0; i < 2; i++) {
      const a = R() * 6.28 + i * 3.1, y = H * (.58 + i * .16), [dx, dz] = deg(a, .7 + R() * .3), o = [x + lx * y / H + dx, y + .5, z + lz * y / H + dz];
      P.push(limb([x + lx * y / H, y, z + lz * y / H], o, .04, .015, '#8a7a68', 3));
      P.push(leaf(.42, 0, i % 2 ? '#8a9a52' : '#a0a85c', { x: o[0], y: o[1], z: o[2], sx: 1.2, sy: .55, sz: 1.2, band }));
      P.push(part(ico(.34, 0), '#f2f6fa', { x: o[0], y: o[1] + .16, z: o[2], sx: 1.2, sy: .3, sz: 1.2, lump: .3, k: K_SNOW }));
    }
    P.push(leaf(.36, 0, '#94a058', { x: tip[0], y: tip[1], z: tip[2], sy: .7, band })); P.push(part(ico(.3, 0), '#f2f6fa', { x: tip[0], y: tip[1] + .17, z: tip[2], sy: .35, k: K_SNOW }));
  }
  P.push(part(ico(.9, 0), '#e6edf4', { y: .04, sy: .15, sx: 1.3, sz: 1.3, k: K_SNOW }));
  return merge(P);
}
// snowy bush: low evergreen mounds under a thick cap of snow
function snowbushG() {
  const R = T.mulberry(421), P = [];
  [[0, 0, .55], [.5, .2, .42], [-.45, -.15, .4]].forEach(([x, z, r], i) => {
    P.push(leaf(r, 0, i % 2 ? '#2a4a34' : '#22402e', { x, y: r * .55, z, sy: .75, band: [0, .9] }));
    P.push(part(ico(r * .92, 0), i % 2 ? '#eef3f8' : '#e2eaf2', { x: x + (R() - .5) * .1, y: r * .85, z, sy: .42, lump: .3, shade: .6, k: K_SNOW }));
  });
  return merge(P);
}
// limestone crags of the rugged country (terrain.js ruggedAt): a stack of strata, or a broad tilted outcrop
const LIME = ['#a39b8c', '#958d7e', '#b3ab9a', '#8a8274'];
function cragG() {
  const R = T.mulberry(211), P = [];
  let y = 0, w = 2.6, d = 2.2;
  for (let i = 0; i < 4; i++) {
    const h = 1.1 + R() * .5;
    P.push(part(new THREE.BoxGeometry(w, h, d, 2, 1, 2), LIME[i % 4], { x: (R() - .5) * .3, y: y + h / 2, z: (R() - .5) * .3, ry: R() * .6, lump: .22, seed: i * 5 + 1, shade: .9, k: K_STONE }));
    y += h * .92; w *= .78; d *= .8;
  }
  P.push(leaf(.5, 0, '#5a7a3e', { y: y + .1, sy: .4, lump: .3 })); P.push(leaf(.3, 0, '#7a9a4c', { x: .15, y: y + .3, sy: .4 })); // scrub on top
  for (let i = 0; i < 3; i++) { const a = i * 2.2 + R(); P.push(part(ico(.45 + R() * .2, 0), LIME[3], { x: Math.cos(a) * 1.8, y: .2, z: Math.sin(a) * 1.8, sy: .7, lump: .4, shade: .9, k: K_STONE })); }
  for (let i = 0; i < 2; i++) { const a = i * 3 + 1; P.push(leaf(.32, 0, '#4f6e36', { x: Math.cos(a) * 1.4, y: .25, z: Math.sin(a) * 1.4, sy: .6 })); } // tufts in the cracks at its foot
  return merge(P);
}
function outcropG() {
  const R = T.mulberry(227), P = [];
  P.push(part(ico(1.6, 1), LIME[1], { y: .6, sx: 1.5, sy: .95, sz: 1.05, rz: .25, lump: .25, shade: .9, k: K_STONE }));
  P.push(part(ico(1.1, 1), LIME[2], { x: -.9, y: 1.1, z: .3, sx: 1.2, sy: 1.05, rz: -.2, lump: .3, shade: .9, k: K_STONE }));
  P.push(part(new THREE.BoxGeometry(2.2, .5, 1.6), LIME[0], { x: .5, y: 1.85, z: -.2, ry: .4, rz: .12, lump: .2, shade: .9, k: K_STONE }));
  P.push(leaf(.55, 0, '#5f7a40', { x: -.3, y: 2.25, z: .2, sy: .45 })); P.push(leaf(.3, 0, '#86a052', { x: -.15, y: 2.45, z: .1, sy: .45 }));
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + R(); P.push(part(ico(.35 + R() * .25, 0), LIME[3], { x: Math.cos(a) * 2.6, y: .15, z: Math.sin(a) * 2, sy: .7, lump: .4, shade: .9, k: K_STONE })); }
  return merge(P);
}
// grass tuft: a fan of blades in two greens (the instance colour tints it per biome), darker at the heart
function tuftG() {
  const P = [], B = [[0, 0, .36, .2, 0, '#ffffff'], [.08, .05, .32, -.35, .2, '#dcdcdc'], [-.07, -.04, .28, .35, -.3, '#f4f4f4'], [.02, -.08, .3, -.15, -.45, '#c4c4c4'], [-.05, .08, .24, .45, .4, '#e8e8e8']];
  for (const [x, z, h, rz, rx, c] of B) P.push(part(coneG(.055, h, 3), c, { x, y: h / 2 - .02, z, rz, rx }));
  return merge(P);
}
function rockG() {
  return merge([part(ico(.55, 1), '#8e877c', { y: .18, sy: .6, shade: .55, lump: .18, seed: 3, k: K_STONE }), part(ico(.35, 0), '#a29a8c', { x: .45, y: .12, z: .2, sy: .6, shade: .8, k: K_STONE }), part(ico(.18, 0), '#7a7368', { x: -.4, y: .06, z: .3, sy: .6, k: K_STONE })]);
}
function boulderG() {
  return merge([part(ico(1.3, 1), '#8a8276', { y: .55, sy: .72, shade: .8, k: K_STONE }), part(ico(.8, 0), '#9c9486', { x: .95, y: .35, z: .4, sy: .7, shade: .8, k: K_STONE }), part(ico(.6, 0), '#7c756a', { x: -.8, y: .3, z: -.5, sy: .7, shade: .8, k: K_STONE }),
    part(ico(.32, 0), '#6a645a', { x: .3, y: .1, z: -1.0, sy: .6, k: K_STONE })]);
}
let VEG = null;
function vegGeometry() {
  if (VEG) return VEG;
  VEG = {
    cypress: cypressG(0), cypress2: cypressG(1), cypresses: cypressesG(0), cypresses2: cypressesG(1), olive: oliveG(0), olive2: oliveG(1), stonepine: stonepineG(0), stonepine2: stonepineG(1),
    oak: oakG(0), oak2: oakG(1), pine: pineG(0), pine2: pineG(1), dead: deadG(0), dead2: deadG(1),
    palm: palmG(0), palm2: palmG(1), plane: planeG(0), plane2: planeG(1), fir: firG(0), fir2: firG(1), snowfir: firG(0, true), snowfir2: firG(1, true),
    willow: willowG(0), willow2: willowG(1), fruit: fruitG(0), fruit2: fruitG(1), thin: thinG(0), thin2: thinG(1), acacia: acaciaG(0), acacia2: acaciaG(1),
    dragon: dragonG(0), agave: agaveG(0), agave2: agaveG(1), pricklypear: pricklypearG(0), pricklypear2: pricklypearG(1), oleander: oleanderG(0), oleander2: oleanderG(1),
    flowerbed: flowerbedG(0), flowerbed2: flowerbedG(1), drybrush: brushG(false), frostshrub: brushG(true), succulent: succulentG(), snowbirch: birchG(0), snowbirch2: birchG(1), snowbush: snowbushG(),
    crag: cragG(), outcrop: outcropG(),
    grandoak: grandoakG(0), grandoak2: grandoakG(1), blackpine: blackpineG(0), blackpine2: blackpineG(1), titan: titanG(0), titan2: titanG(1), titanfir: titanfirG(0), titanfir2: titanfirG(1), // v31
    ...treeKitGeometry({ T, part, limb, leaf, clump, trunk, roots, merge, mergeY, ico, octa, deg, K_LEAF, K_BARK }), // Roy 06.11 (treekit.js)
    bush: (() => { const R = T.mulberry(17), P = [], C = ['#203c20', '#335a2c', '#4a7636', '#7aa64e'], band = [0, 1.0]; clump(P, 0, .45, 0, .52, C, band, R, { d: 0 }); P.push(leaf(.4, 0, C[1], { x: .45, y: .3, z: .12, sy: .75, band })); P.push(leaf(.32, 0, C[0], { x: -.35, y: .24, z: -.2, sy: .75, ry: 1.3, band })); return merge(P); })(),
    // maquis of the scrub: grey-olive mounds, a dusty sunlit top
    shrub: (() => { const R = T.mulberry(19), P = [], C = ['#3e4628', '#5a6338', '#737c48', '#959c62'], band = [0, .8]; clump(P, 0, .32, 0, .42, C, band, R, { d: 0, sy: .7 }); P.push(leaf(.32, 0, C[1], { x: .35, y: .22, z: .15, sy: .7, band })); P.push(leaf(.3, 0, C[0], { x: -.3, y: .2, z: -.1, sy: .7, band })); return merge(P); })(),
    reeds: merge([...Array.from({ length: 9 }, (_, i) => part(coneG(.05, 1.3 + (i % 3) * .3, 3), i % 2 ? '#8a9a52' : '#7a8c48', { x: Math.cos(i * 2.4) * .3, y: .6, z: Math.sin(i * 2.4) * .3, rz: Math.cos(i) * .15, k: K_LEAF })), part(cyl(.035, .035, .25, 4), '#6a4a30', { y: 1.5 }), part(cyl(.035, .035, .22, 4), '#6a4a30', { x: .2, y: 1.3, z: .1 })]),
    rock: rockG(),
    boulder: boulderG(),
    stump: merge([part(cyl(.25, .35, .7, 6), '#2e2624', { y: .35, k: K_BARK }), part(cyl(.05, .08, .7, 4), '#2e2624', { x: .2, y: .8, rz: -.6, k: K_BARK })]),
    tuft: tuftG(),
    flower: merge([part(coneG(.025, .3, 3), '#4f7a3a', { y: .14 }), part(coneG(.06, .16, 3), '#3e6a30', { x: .05, y: .06, rz: -.6 }), part(octa(.08), '#ffffff', { y: .3 })]),
    driftwood: merge([part(cyl(.08, .1, 1.6, 5), '#9a8a74', { y: .08, rz: Math.PI / 2, ry: .4, k: K_BARK })]),
    // decorative only (never solid): wet rocks breaking the water, each with a ring of white foam at the waterline (y = 0)
    // (round 33, SKY: the rocks' bodies are cut off a little under the waterline. The water over them is see-through and
    // writes no depth, so a whole rock under it showed as a pale bulb with the outline pass drawn round it: from a low
    // camera a row of glass bubbles along the sea. Now only the wet cap shows, breaking the surface, in its foam)
    searock: sink(merge([part(ico(1, 1), '#6e6862', { y: -.35, sy: .95, shade: 1, k: K_STONE }), part(ico(.62, 0), '#857e74', { x: .7, y: -.2, z: .3, sy: .9, shade: 1, k: K_STONE }), part(ico(.5, 0), '#5a5550', { x: -.62, y: -.3, z: -.42, shade: 1, k: K_STONE }),
      part(foamRing(0), '#f4f8f6'), part(foamRing(1), '#cfe9ea')]), -.1),
    // decorative ledge stones for painted cliffs and highland edges
    ledge: merge([part(new THREE.BoxGeometry(1.6, .7, .9), '#7f776c', { y: .2, ry: .1, shade: .9, k: K_STONE }), part(new THREE.BoxGeometry(1.0, .5, .8), '#958c7e', { x: .9, y: .1, z: .25, ry: -.3, shade: .9, k: K_STONE }),
      part(new THREE.BoxGeometry(.8, .45, .7), '#6c655c', { x: -.85, y: .08, z: -.1, ry: .4, shade: .9, k: K_STONE })]),
  };
  return VEG;
}
// collider radius for each kind (0 = walk through)
const SOLID = { cypress: .4, cypresses: .75, olive: .45, stonepine: .4, oak: .6, pine: .45, dead: .3, fruit: .45, boulder: 1.3, stump: .3, palm: .3, plane: .6, fir: .45, snowfir: .45,
  willow: .5, thin: .18, acacia: .3, dragon: .5, agave: .4, pricklypear: .45, snowbirch: .25, rock: .42, crag: 1.45, outcrop: 2.0, ledge: .75, searock: .85,
  grandoak: .85, blackpine: .5, titan: 1.75, titanfir: 1.05, // v31: the tall trees' trunks
  ...Object.fromEntries(Object.entries(TREE_KIT).filter(([, q]) => q.solid).map(([k, q]) => [k, q.solid])) }; // Roy 06.11: the kit's trunks (the saplings are walked through)
// what grows where: [kind, chance per 4x4 cell]. (These tables drive the original placement stream: leave them be, add
// new growth to EXTRA below, which runs on its own stream in the cells these leave empty.)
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
// round 23: the chart's missing species, by region: agave, prickly pear, oleander and the odd dragon tree on the hot
// coasts; dry brush, succulents, umbrella trees and saplings in the scrub; snow-laden firs, birches, snowy bushes and
// frosted brush in the snow; weeping willows in the marshes; orange trees on the farms; flower beds in the meadows
const EXTRA = {
  [T.B.BEACH]: [['agave', .014], ['pricklypear', .009], ['oleander', .006], ['dragon', .0012]],
  [T.B.SCRUB]: [['drybrush', .08], ['succulent', .03], ['acacia', .01], ['thin', .007], ['agave', .01], ['pricklypear', .008], ['oleander', .005]],
  [T.B.SNOW]: [['snowfir', .05], ['snowbirch', .02], ['snowbush', .035], ['frostshrub', .025]],
  [T.B.ROCK]: [['drybrush', .014], ['succulent', .014]],
  [T.B.PINE]: [['bush', .012]],
  [T.B.MEADOW]: [['flowerbed', .008], ['thin', .003]],
  [T.B.FOREST]: [['flowerbed', .003]],
  [T.B.GARDEN]: [['flowerbed', .03]],
  [T.B.MARSH]: [['willow', .014], ['flowerbed', .008]],
  [T.B.FARM]: [['fruit', .008]],
  [T.B.OLIVE]: [['fruit', .004], ['flowerbed', .003]],
  [T.B.HEROES]: [['drybrush', .02]], [T.B.DARK]: [['drybrush', .025]], [T.B.VOLCANIC]: [['drybrush', .01]],
};
// v31: the tall trees (Chunk.tall): chance per 16 m cell (times the grove noise, but for the lone meadow oaks), the room each
// needs round it, how far the small growth gives way to its trunk, its size range
const TALL_KIND = { grandoak: { room: 4, clear: 2.6, s: [.85, 1.18] }, blackpine: { room: 3, clear: 1.8, s: [.85, 1.15] }, titan: { room: 7, clear: 4.6, s: [.88, 1.12] }, titanfir: { room: 5.5, clear: 3.2, s: [.88, 1.12] },
  ancientolive: { room: 6.5, clear: 4.2, s: [.85, 1.15] }, ancientcypress: { room: 4.5, clear: 2.8, s: [.85, 1.12] } }; // (Roy 06.11: the kit's landmarks)
const TALL_P = { [T.B.FOREST]: [['titan', .04], ['grandoak', .17]], [T.B.PINE]: [['titanfir', .035], ['blackpine', .2], ['grandoak', .02]], [T.B.MEADOW]: [['titan', .004], ['grandoak', .018]],
  [T.B.GARDEN]: [['titan', .02], ['grandoak', .06]], [T.B.ROCK]: [['blackpine', .03]], [T.B.MARSH]: [['grandoak', .012]], [T.B.OLIVE]: [['grandoak', .006]] };
// Roy 06.11: the kit's landmarks, after the v31 kinds in each draw (so a cell that held a v31 giant still does): the ancient
// olives of the olive country and the gardens, giant cypresses on the dry hills and by the heroes' graves
for (const [b, add] of [[T.B.OLIVE, [['ancientolive', .035], ['ancientcypress', .006]]], [T.B.MEADOW, [['ancientolive', .004], ['ancientcypress', .005]]], [T.B.SCRUB, [['ancientolive', .008], ['ancientcypress', .014]]],
  [T.B.GARDEN, [['ancientolive', .012]]], [T.B.HEROES, [['ancientcypress', .03]]], [T.B.FARM, [['ancientolive', .006]]]]) TALL_P[b] = [...(TALL_P[b] || []), ...add];
const SETTLE_KINDS = new Set(['city', 'town', 'village', 'home']);
// Roy 06.11: the old trees come in ages by a hash of the spot: a seventh young (x .62-.78), a few old (x 1.18-1.35)
const AGED = new Set(['oak', 'pine', 'cypress', 'cypresses', 'olive', 'stonepine', 'plane', 'fir', 'snowfir', 'palm', 'fruit', 'willow']);
function ageK(x, z) { const q = T.hash2(x * .71 + 3.3, z * .67 - 1.9); return q < .14 ? .62 + q / .14 * .16 : q > .88 ? 1.18 + (q - .88) / .12 * .17 : 1; }
// the grove pass (Chunk.grove): chance per 8 m cell (k, times the grove noise) and the species' shares, by biome
const gp = (k, list) => ({ k, list, sum: list.reduce((a, q) => a + q[1], 0) });
const GROVE_P = {
  [T.B.FOREST]: gp(.45, [['holmoak', 3], ['oak', 3], ['laurel', 2], ['sapling', 2.5], ['plane', .8], ['poplar', .6]]),
  [T.B.PINE]: gp(.28, [['pine', 3], ['fir', 1.5], ['holmoak', 1], ['sapling', 1.2], ['twisted', .4]]),
  [T.B.MEADOW]: gp(.14, [['oak', 2], ['holmoak', 1.5], ['fig', 1], ['poplar', 1.2], ['sapling', 2], ['laurel', .8], ['stonepine', .6]]),
  [T.B.OLIVE]: gp(.2, [['olive', 3], ['fig', 1.5], ['sapling', 1.2], ['cypress', 1], ['twisted', .3]]),
  [T.B.FARM]: gp(.05, [['fig', 2], ['poplar', 1.5], ['olive', 1], ['cypress', 1]]),
  [T.B.SCRUB]: gp(.14, [['holmoak', 2.5], ['laurel', 1.5], ['twisted', 1.2], ['sapling', 1], ['cypress', 1], ['stonepine', .7]]),
  [T.B.ROCK]: gp(.045, [['twisted', 2], ['holmoak', 1.5], ['pine', 1]]),
  [T.B.MARSH]: gp(.09, [['poplar', 3], ['laurel', 1], ['plane', 1], ['sapling', 1]]),
  [T.B.GARDEN]: gp(.12, [['fig', 2], ['laurel', 2], ['poplar', 1], ['fruit', 1], ['cypress', 1]]),
  [T.B.HEROES]: gp(.06, [['twisted', 2], ['cypress', 2], ['laurel', 1]]),
  [T.B.DARK]: gp(.06, [['twisted', 3], ['dead', 1]]),
  [T.B.VOLCANIC]: gp(.02, [['twisted', 1]]),
};
const ROAD_DRY = gp(1, [['cypress', 4], ['poplar', 1], ['olive', 1], ['stonepine', 1]]), ROAD_WET = gp(1, [['poplar', 4], ['plane', 1.5], ['cypress', 1]]);
const EDGE_P = gp(1, [['olive', 3], ['fig', 2], ['cypress', 2], ['laurel', 1.2], ['sapling', 1], ['fruit', .8], ['poplar', .6]]);
const GROVE_ROAD = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FARM, T.B.SCRUB, T.B.GARDEN, T.B.HEROES, T.B.MARSH, T.B.FOREST]);
const GROVE_EDGE = new Set([T.B.MEADOW, T.B.OLIVE, T.B.FARM, T.B.SCRUB, T.B.GARDEN, T.B.FOREST, T.B.MARSH, T.B.HEROES]);
const GROVE_HILL = new Set([T.B.SCRUB, T.B.ROCK, T.B.MEADOW, T.B.OLIVE]);
// the kit's kinds that take one shape a chunk (grove: one draw a kind), the landmarks split by position as the giants do
const PER_CHUNK = new Set(['fig', 'laurel', 'twisted', 'holmoak', 'poplar']);
// a species swapped for its local cousin by a hash of the spot (the placement stream is untouched)
function swapKind(kind, b, x, z, h, e) {
  const q = T.hash2(x * .23 + 7, z * .29 - 3);
  if ((kind === 'pine' || kind === 'fir') && (b === T.B.SNOW || q < smooth(80, 104, h))) return 'snowfir';
  if (kind === 'cypress' && b !== T.B.FARM && q < .3) return 'cypresses';
  if (kind === 'plane' && e < 12 && q < .55) return 'willow';
  if (kind === 'stonepine' && b === T.B.SCRUB && q < .35) return 'acacia';
  if (kind === 'oak' && b === T.B.MEADOW && q < .12) return 'thin';
  if (kind === 'olive' && b === T.B.FARM && q < .4) return 'fruit';
  if (kind === 'shrub' && q < .18) return q < .06 ? 'oleander' : 'drybrush';
  return kind;
}
const TUFT = { [T.B.MEADOW]: ['#4c6f35', '#82a959', '#5a7d3d', '#93b565', '#8e9a52'], [T.B.OLIVE]: ['#68703e', '#9ea464'], [T.B.FARM]: ['#baa870', '#c7b579'], [T.B.FOREST]: ['#426135', '#5c7749', '#4f703e'],
  [T.B.PINE]: ['#506444', '#5b6e4e'], [T.B.SCRUB]: ['#a39760', '#8f8a54'], [T.B.ROCK]: ['#7f8a5a', '#8a9060'], [T.B.MARSH]: ['#5e7248', '#6b8151'], [T.B.BEACH]: ['#b8b07a', '#a8a070'],
  [T.B.DARK]: ['#6a6a70', '#5a5a62'], [T.B.GARDEN]: ['#6b9e4c', '#7aad57'], [T.B.HEROES]: ['#7a6a48', '#6e5f42'] };
const TUFT_DRY = ['#a8a062', '#b6ad72', '#948d55', '#8f9a58']; // tufts in a sun-dried patch
const FLOWERS = ['#e04848', '#f2e6c4', '#e8a33a', '#b06ad8', '#ffffff', '#f07ab0'];
// leaf tints per tree so a wood is many greens, not one
const LEAF_TINTS = ['#ffffff', '#f0ffe0', '#fff4d6', '#e2f4e6', '#ffffff', '#f6ffd0', '#e8f0d8'];
const TREES = new Set(['oak', 'pine', 'cypress', 'cypresses', 'olive', 'stonepine', 'fruit', 'bush', 'palm', 'plane', 'fir', 'willow', 'thin', 'acacia', 'dragon', 'oleander', 'sapling', 'fig', 'laurel', 'holmoak', 'poplar']);
const SWAY = new Set(['oak', 'pine', 'cypress', 'olive', 'stonepine', 'fruit', 'dead', 'palm', 'plane', 'fir', 'cypresses', 'willow', 'thin', 'acacia', 'dragon', 'snowfir', 'snowbirch', ...Object.keys(TREE_KIT)]);
// the kinds drawn with the tall trees' material (built with each vertex's height, aY: they bend as a whole, gently)
const AYK = new Set([...Object.keys(TALL_KIND), ...Object.keys(TREE_KIT).filter((k) => TREE_KIT[k].ay)]);
const NO_SHADOW = new Set(['tuft', 'flower', 'reeds', 'flowerbed', 'succulent', 'frostshrub']);
// small things that cast shadows only when the quality tier affords it (render.js GFX.castSmall; the low tier drops them)
const SMALL = new Set(['sapling', 'bush', 'shrub', 'rock', 'stump', 'driftwood', 'agave', 'agave2', 'pricklypear', 'oleander', 'drybrush', 'snowbush', 'searock', 'ledge']);
const casts = (kind) => { const base = kind.replace(/2$/, ''); return !NO_SHADOW.has(base) && (GFX.castSmall || !SMALL.has(base)); };
// trees sway in the wind: the crown (above ~1.2 units) leans with slow gusts and its leaves flutter; the shadow follows
const vegU = { uTime: { value: 0 }, uWind: WIND.shader }; // (uWind: the world's wind, wind.js: dir x, dir z, strength, base strength)
WIND.shader.value ||= new THREE.Vector4(.26, .97, .3, .3);
const SWAY_VS = `#include <begin_vertex>
#ifdef USE_INSTANCING
{ float hh = max(0., position.y - 1.2); float ph = instanceMatrix[3][0] * .31 + instanceMatrix[3][2] * .23;
  float w = sin(uTime * 1.1 + ph) * .7 + sin(uTime * 2.3 + ph * 1.7) * .3, wk = clamp(uWind.z / .3, .45, 2.4);
  vec3 wl = vec3(uWind.x, 0., uWind.y) * mat3(instanceMatrix) / max(.01, dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz)); // (the wind's way in the tree's own frame)
  transformed.xz += (vec2(w, w * .6) * wk + wl.xz * uWind.w * 1.2) * hh * hh * .006 + sin(uTime * 3.1 + dot(position, vec3(2.1, 1.3, 1.7))) * .02 * min(hh, 1.) * (.6 + .4 * wk); }
#endif`;
// the surfaces (attribute aK, in the model's own space so the pattern rides along with the sway):
// leaves: leaf-sized cells, some lit bright where they face the sky, some dark gaps, each leaf's lower lip shaded;
// bark: vertical grooves and knots; snow: soft blue shade and sparkles; stone: grain, cracks and pale lichen
const VEG_VS = `vK = aK; vLp = position; vLn = normal;
#ifdef USE_INSTANCING
vWq = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
#else
vWq = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif`;
const VEG_FS_HEAD = `varying float vK; varying vec3 vLp; varying vec3 vLn; varying vec3 vWq;
${LEAF_GLSL}
float vh3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
${TONE_GLSL}
vec3 pxTone(vec3 base, float f){ // five painted tones (as the ground's): cool violet darks, warm lights
  float s = floor(clamp(f, 0., .999) * 5.);
  return base * (s < .5 ? vec3(.64, .6, .68) : s < 1.5 ? vec3(.83, .8, .87) : s < 2.5 ? vec3(1.) : s < 3.5 ? vec3(1.08, 1.06, .98) : vec3(1.17, 1.13, 1.02));
}`;
// (cheap on purpose: one or two arithmetic hashes per pixel whatever the surface, no sines, no smooth noise)
const VEG_FS = `
if (vK > .5) { float k = 0.;
  if (vK < 1.5) {
    // round 33: leaf clusters in the five painted tones (cool violet-green shade, warm sunlit tops): each cell a little
    // cluster with a lit crescent along its upper rim and a shaded lip under it, a few bright sprigs and dark gaps
    float fw = max(length(dFdx(vWq)), length(dFdy(vWq))) + 1e-5;
#ifdef WP_LOW
    float lh = vh3(floor(vWq * 3.)); // (the low tier: lit tops, shaded sides and a cheap speckle instead of the clumps)
    diffuseColor.rgb = wpTone(diffuseColor.rgb, clamp(.42 + vLn.y * .2 + (lh > .8 ? .14 : (lh < .15 ? -.14 : 0.)), 0., 1.));
#else
    // worldlook3 (Roy: the trees as painted as the character): the crown's sunlit top a step up, its underside a step down,
    // and the lit steps of a dark crown (pines, firs) lifted toward a warm yellow-green so its clumps read
    float lf = mix(.5, wpLeaf(vWq, vLn.y, 1.), clamp(.1 / fw - 1., 0., 1.)) + (vLn.y > .55 ? .1 : (vLn.y < -.25 ? -.1 : 0.));
    float lv = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
    diffuseColor.rgb = wpTone(diffuseColor.rgb, lf) + max(lf - .55, 0.) * vec3(.34, .4, .12) * (1. - lv) * (1. - lv);
#endif
  } else if (vK < 2.5) {
    float h = vh3(floor(vec3((vLp.x * .8 + vLp.z) * 12., vLp.y * 2.2, vLp.z * 3.)));
    k = h > .68 ? -.26 : (h < .06 ? .12 : (h - .4) * .1);
    diffuseColor.rgb = pxTone(diffuseColor.rgb, .5 + k * 1.6); k = 0.; // bark in painted tones (round 33)
  } else if (vK < 3.5) {
    // snow: lit drifts on top, a cool violet-blue shade down the sides, sparkles (round 33: in painted tones)
    float h = vh3(floor(vLp * 9.));
    float f = .62 + (h - .5) * .1 + (h > .96 ? .3 : 0.) - (1. - clamp(vLn.y * 1.6, 0., 1.)) * .32;
    diffuseColor.rgb = wpTone(diffuseColor.rgb * vec3(.97, .98, 1.02), f);
  } else {
    float h = vh3(floor(vLp * vec3(3., 4.5, 3.))), cr = vh3(floor(vec3((vLp.x - vLp.z) * 2.5, vLp.y * 8., 1.)));
    k = (h - .5) * .08 - step(.86, cr) * .2 + step(.8, h) * step(.3, vLn.y) * .08; // (worldlook3: broader, softer grain: no checkerboard on a boulder)
    // worldlook2 (Roy 19.11: rocks painted as the character is): each facet a step of the ramp by how it faces, the tops
    // in the warm light with a pale chip here and there, the flanks banded by strata with a dark seam, the undersides cool
    float st = fract(vLp.y * 4.2 + h * .25);
    k += vLn.y > .72 ? .07 + step(.93, h) * .07 : (vLn.y < -.15 ? -.1 : (st < .1 ? -.1 : (st < .17 ? .05 : 0.)));
    diffuseColor.rgb = pxTone(diffuseColor.rgb, .5 + k * 2.2); k = 0.; // stone in painted tones (round 33)
  }
  diffuseColor.rgb *= 1. + k; }`;
const vegShader = (sway) => (sh) => {
  if (sway) { sh.uniforms.uTime = vegU.uTime; sh.uniforms.uWind = vegU.uWind; }
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${sway ? 'uniform float uTime; uniform vec4 uWind;' : ''}\nattribute float aK; varying float vK; varying vec3 vLp; varying vec3 vLn; varying vec3 vWq;`)
    .replace('#include <begin_vertex>', (sway ? SWAY_VS : '#include <begin_vertex>') + '\n' + VEG_VS);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + VEG_FS_HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + VEG_FS);
};
let treeMat = null, natMat = null;
// the low quality tier takes the cheap leaves (render.js GFX); a change of tier recompiles them
const vegLow = (m) => { const low = GFX.tier === 'low'; if (low === !!m.defines?.WP_LOW) return; m.defines = { ...(m.defines || {}) }; if (low) m.defines.WP_LOW = 1; else delete m.defines.WP_LOW; m.needsUpdate = true; };
onGfx(() => { if (treeMat) vegLow(treeMat); if (natMat) vegLow(natMat); });
function treeMaterial() {
  if (treeMat) return treeMat;
  const sway = (sh) => { sh.uniforms.uTime = vegU.uTime; sh.uniforms.uWind = vegU.uWind; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind;').replace('#include <begin_vertex>', SWAY_VS); };
  treeMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), shadowSide: THREE.DoubleSide }); treeMat.onBeforeCompile = vegShader(true); // open tubes and tiers cast whole shadows
  treeMat.customProgramCacheKey = () => 'veg-sway' + (GFX.tier === 'low' ? 'L' : ''); vegLow(treeMat);
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = sway; treeMat.userData.depth = d;
  return treeMat;
}
// the still things of the wild (bushes, rocks, tufts, crags): the same surfaces, no sway
function natMaterial() {
  if (natMat) return natMat;
  natMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }); natMat.onBeforeCompile = vegShader(false); natMat.customProgramCacheKey = () => 'veg-still' + (GFX.tier === 'low' ? 'L' : ''); vegLow(natMat);
  return natMat;
}

// v31: the tall trees' material. The same surfaces as the other trees (VEG_FS), and the same wind, but the bend is gentler
// up high (a 25 m tree must not whip about like a sapling: the old curve, hh² x .006, would throw its top 3 m), and it
// bends by each vertex's height on the standing tree (aY), so the Hamadryad's limbs (in their own frames: TALL_RIG, with
// uTree the tree's frame) sway exactly as the same tree standing in the wood does.
// A 15-25 m crown between the camera and V would hide her: (fade77, Roy 10.11, "a circle you see her through, instead of making
// the tree transparent like the other things") the tree as a whole turns translucent (seethru.js, as every other occluder);
// here only a crown within 11 m of the lens is clipped (the camera can be up inside a titan's crown; uSee: her chest, w = 1
// while the follow camera is on her).
export const tallU = { uSee: { value: new THREE.Vector4(0, -999, 0, 0) } };
const TALL_VS = `#include <begin_vertex>
#if defined(USE_INSTANCING) || defined(TALL_RIG)
{
#ifdef TALL_RIG
  mat4 TM = uTree;
#else
  mat4 TM = modelMatrix * instanceMatrix;
#endif
  float hh = max(0., aY - 1.2); float ph = TM[3][0] * .31 + TM[3][2] * .23;
  float w = sin(uTime * 1.1 + ph) * .7 + sin(uTime * 2.3 + ph * 1.7) * .3, wk = clamp(uWind.z / .3, .45, 2.4);
  vec3 wl = vec3(uWind.x, 0., uWind.y) * mat3(TM) / max(.01, dot(TM[0].xyz, TM[0].xyz));
  vec3 dd = vec3(0.);
  dd.xz = (vec2(w, w * .6) * wk + wl.xz * uWind.w * 1.2) * hh * min(hh, 5.) * .0045 + sin(uTime * 3.1 + dot(vec3(position.x, aY, position.z), vec3(2.1, 1.3, 1.7))) * .025 * min(hh, 1.) * (.6 + .4 * wk);
#ifdef TALL_RIG
  transformed += inverse(mat3(modelMatrix)) * (mat3(TM) * dd);
#else
  transformed += dd;
#endif
}
#endif`;
const TALL_SEE = `
#ifndef TALL_DEPTH
if (uSee.w > .5) {
  vec3 Cc = cameraPosition, Dd = uSee.xyz - Cc, Ff = vWq - Cc; float Ld = length(Dd), Lf = length(Ff);
  // nothing of a giant's crown within 11 m of the lens (the camera can be up inside a titan's crown); the tree in the way
  // fades as a whole (seethru.js), no round window (fade77)
  if (vWq.y > uSee.y - 1. && Lf < 11.) discard;
}
#endif`;
const tallShader = (rig, depth) => (sh) => {
  sh.uniforms.uTime = vegU.uTime; sh.uniforms.uWind = vegU.uWind; sh.uniforms.uSee = tallU.uSee;
  if (rig) sh.uniforms.uTree = rig;
  const head = `uniform float uTime; uniform vec4 uWind;${rig ? ' uniform mat4 uTree;' : ''}\nattribute float aY;`;
  if (depth) { sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${head}`).replace('#include <begin_vertex>', TALL_VS); return; }
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${head}\nattribute float aK; varying float vK; varying vec3 vLp; varying vec3 vLn; varying vec3 vWq;`)
    .replace('#include <begin_vertex>', TALL_VS + '\n' + VEG_VS.replace('#ifdef USE_INSTANCING', '#if defined(USE_INSTANCING) && !defined(TALL_RIG)'));
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uSee;\n' + VEG_FS_HEAD).replace('#include <color_fragment>', TALL_SEE + '\n#include <color_fragment>\n' + VEG_FS);
};
let tallMat = null;
export function tallMaterial(rig = null) {
  if (!rig && tallMat) return tallMat;
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), shadowSide: THREE.DoubleSide });
  m.defines = { TALL: 1, ...(rig ? { TALL_RIG: 1 } : {}) }; m.onBeforeCompile = tallShader(rig, false);
  m.customProgramCacheKey = () => 'veg-tall' + (rig ? 'R' : '') + (GFX.tier === 'low' ? 'L' : ''); vegLow(m);
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.defines = { TALL_DEPTH: 1, ...(rig ? { TALL_RIG: 1 } : {}) }; d.onBeforeCompile = tallShader(rig, true);
  d.customProgramCacheKey = () => 'veg-tall-d' + (rig ? 'R' : '');
  m.userData.depth = d; m.pxv = true; // (pxv: a rig's pixel-shading pass, render.js pxRig, leaves it as the wood's trees are)
  if (!rig) { tallMat = m; onGfx(() => vegLow(tallMat)); } else { const off = onGfx(() => vegLow(m)); m.userData.off = off; }
  return m;
}

let terrainMat = null, vegMat = null, idxBuf = null;
// shared with the sky: cloud shadow drift (x, z offset) and strength
export const groundU = { uCloud: { value: new THREE.Vector3(0, 0, 0) } };
// worldlook7: ?wl=0 shows the ground as it was (the shader gates it; the worker, whose location has no query, always encodes)
const WL_GROUND = !(typeof location !== 'undefined' && /[?&]wl=0\b/.test(location.search));
// The ground shader. aMat = (rock, sand, snow, cliff bank), aEdge = (distance from river/lake edge, coast distance, road distance).
const GROUND_FS_HEAD = `
varying vec3 vWp; varying vec3 vWn; varying vec4 vMat; varying vec3 vEdge; varying float vPave; uniform vec3 uCloud;
float gh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
// round 33, the new V's language for paths and paving: five painted tones round a base colour, f = 0 darkest .. 1
// lightest (.5 = the base); the dark steps lean cool violet, the light ones warm, like a hand-shaded sprite's ramp
vec3 pxTone(vec3 base, float f){
  float s = floor(clamp(f, 0., .999) * 5.);
  return base * (s < .5 ? vec3(.64, .6, .68) : s < 1.5 ? vec3(.83, .8, .87) : s < 2.5 ? vec3(1.) : s < 3.5 ? vec3(1.08, 1.06, .98) : vec3(1.17, 1.13, 1.02));
}
${TONE_GLSL}`;
const GROUND_FS_BODY = `
{ vec2 r = vec2(vWp.x - vWp.z, vWp.x + vWp.z) * .7071;            // axes of the screen's pixel grid
  float g = gh(floor(r * vec2(5., 6.4))), g2 = gh(floor(r * vec2(2.2, 2.8)) + 17.);
  float n1 = vn(vWp.xz * .5), n2 = vn(vWp.xz * 1.6 + 3.1), n3 = vn(vWp.xz * .11 - 5.);
  float rock = vMat.x, sand = vMat.y, snow = vMat.z, grass = clamp(1. - rock - sand - snow, 0., 1.);
  float k = 0., blade = 0.;
  // grass: darker clumps and sunny patches, and over them (round 23, Roy's grass reference) a sward of upright blades
  // on the screen's pixel grid: two staggered layers of tapering blades, each lit at the tip and dark at the root, a few
  // cooler blue-green ones among them, dark gaps of shade between
  if (grass > .01) {
    float kg = (n1 - .5) * .18 + (n3 - .5) * .16 - step(.62, n1) * .08 + step(.7, n2) * .07;
    float tone = -.1;
    for (int L = 0; L < 2; L++) {
      vec2 bq = r * vec2(5.2, 2.1) + vec2(float(L) * .5, float(L) * .43); bq.x += floor(bq.y) * .37;
      vec2 bc = floor(bq), bf = fract(bq); float bh = gh(bc + 41. + float(L) * 9.), bh2 = gh(bc * 1.3 + 7.);
      float lean = (bh - .5) * .6 * (1. - bf.y), w = .07 + .36 * bf.y;   // tip at the top of the cell (screen up)
      if (abs(bf.x - .5 - lean) < w) { blade = 1.; tone = (bh2 - .5) * .16 + (1. - bf.y) * .13 - bf.y * .05 + (bh2 > .86 ? .07 : 0.); }
    }
    kg += tone + (g > .94 ? .08 : 0.);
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
    // (round 33: the slabs on the screen's grid in staggered, broken courses; world-aligned rows read as a diamond
    // lattice from the 45-degree camera, worst on the trodden earth round the towns)
    vec2 sq = r * vec2(.85, 1.15); sq.x += floor(sq.y) * .5 + gh(vec2(floor(sq.y), 3.)) * .4;
    vec2 sl = floor(sq), sf = fract(sq);
    float slab = gh(sl) - .5, seam = (sf.y < .08 && gh(sl + 11.) > .4 ? .75 : 0.) + (sf.x < .06 && gh(sl + 23.) > .5 ? .75 : 0.) - (sf.y > .08 && sf.y < .16 ? .4 : 0.);
    k += rock * (mix(slab * .2 - min(seam, 1.) * .14 + (g2 > .85 ? .1 : 0.), strata - crack * .22, steep) + (n2 - .5) * .14 + (g < .08 ? -.1 : 0.));
  }
  // snow: soft drifts, sparkles and cool blue shade in the drifts and on slopes
  if (snow > .01) k += snow * ((n1 - .5) * .08 + (g > .97 ? .07 : 0.) - step(.72, n3) * .05);
  diffuseColor.rgb *= 1. + k;
  if (grass > .01 && blade > 0. && gh(floor(r * vec2(5.2, 2.1)) + 3.) > .72) diffuseColor.rgb *= mix(vec3(1.), vec3(.9, 1., 1.1), grass); // cooler blades
  if (snow > .01) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.84, .9, 1.), snow * clamp(step(.66, n2) * .35 + steep * .7, 0., 1.));
  // roads: crisp packed earth (stone up in the mountains) with wheel ruts, pebbles and a worn rim
  float rd = vEdge.z + (n2 - .5) * .8 + (g - .5) * .3;
  // the turf's edge along a road: a lip of dark soil with pale roots under the overhanging blades, a sunlit fringe above it
  if (rd >= 3.3 && rd < 3.75 && vEdge.x > .3 && vEdge.y > 1. && grass > .3) {
    vec3 soil = vec3(.36, .27, .17) * (.85 + g * .25) * (step(.9, vn(vec2((vWp.x - vWp.z) * 7., rd * 9.))) * .45 + 1.);
    diffuseColor.rgb = blade > 0. && rd > 3.42 ? diffuseColor.rgb * 1.12 : mix(diffuseColor.rgb, soil, .85 * grass);
  }
  if (rd < 3.3 && vEdge.x > .3 && vEdge.y > 1.) {
    // round 33: the packed earth in painted tones: broad soft patches, ruts and a worn rim one step darker, and pebbles
    // on a fine screen-aligned grid, each lit on top, shaded below, with a pixel of shadow under it
    vec3 base = mix(vec3(.73, .62, .44), vec3(.70, .66, .58), clamp(rock + snow, 0., 1.));
    float f = .5 + (n1 - .5) * .42 + (g - .5) * .14 + (g2 > .9 ? .16 : (g2 < .07 ? -.16 : 0.));
    f -= abs(vEdge.z - 1.45) < .36 ? .17 : 0.;
    f -= rd > 2.85 ? .22 : 0.;
    vec2 pq = r * vec2(6.5, 8.), pf = fract(pq); float ph = gh(floor(pq) + 13.);
    if (ph > .84) { vec2 e = (pf - vec2(.5, .42)) * vec2(2.1, 2.5); float o = dot(e, e); float tone = gh(floor(pq) + 5.);
      if (o < 1.) f = pf.y < .32 ? .8 + tone * .19 : (pf.y > .58 ? .25 : .5 + tone * .25);
      else if (o < 1.8 && pf.y > .5) f -= .22; }
    diffuseColor.rgb = wpToneW(base, f); // (round 33: warm umber darks, not lavender, like the paving)
  }
  // town paving: squares and streets of limestone setts in staggered rows. Round 33: painted like pixel-art stones,
  // a dark joint along each stone's far sides, a lit bevel inside it, a shaded lip along the near sides, grain and wear
  float pv = vPave + (n2 - .5) * .7 + (g - .5) * .25;
  if (pv > 0. && vEdge.x > .2) {
    vec2 q = vWp.xz * vec2(1.7, 2.3); q.x += floor(q.y) * .5;
    vec2 cell = floor(q), f2 = fract(q);
    float h1 = gh(cell + 31.), h2 = gh(cell * 1.7 + 5.);
    // (round 33, stages 5-6: Roy found the stage-1 paving lavender-grey next to the old warm sand; the stones are warm
    // limestone again and their dark steps umber, wpToneW, instead of violet)
    vec3 base = mix(vec3(.79, .71, .58), vec3(.71, .64, .54), h1);
    base = h2 > .86 ? vec3(.85, .76, .6) : (h2 < .08 ? vec3(.65, .6, .53) : base);
    float f = .5 + (n1 - .5) * .16 - step(.8, n3) * .1 + (gh(floor(vWp.xz * 16.)) > .965 ? -.14 : 0.);
    if (f2.x < .06 || f2.y < .08) f = .04;
    else if (f2.x < .12 || f2.y < .16) f = .84;
    else if (f2.x > .93 || f2.y > .89) f = .3;
    else if (gh(cell + 77.) > .8 && abs(f2.x - f2.y * .7 - .2) < .03) f = .25; // a hairline crack
    vec3 sc = wpToneW(base, f);
    if (pv < .45) { vec2 kq = vWp.xz * .8; vec2 kf = fract(kq + vec2(floor(kq.y) * .5, 0.)); vec3 kb = mix(vec3(.68, .60, .49), vec3(.76, .67, .54), gh(floor(kq + vec2(floor(kq.y) * .5, 0.))));
      sc = wpToneW(kb, kf.x < .05 || kf.y < .06 ? .05 : (kf.x < .1 || kf.y < .12 ? .82 : (kf.y > .9 ? .3 : .5 + (n1 - .5) * .2))); }
    diffuseColor.rgb = mix(diffuseColor.rgb, sc, smoothstep(0., .12, pv));
  }
  // worldlook7 (Roy 19.11, the ground): crop fields in painted rows (chunks.js FIELD_GRP): tilled soil in ridges and trenches
  // with clods, grain as close-set stalks lit at the ear between dark row gaps, green crops as round leafy clumps along the
  // ridges over dark soil; the rows run along the field's own direction
  if (${WL_GROUND ? 'true' : 'false'} && vEdge.x > 39.5) {
    float fc = vEdge.x - 40., grp = floor(fc / 20. + .001), ra = clamp(fc - grp * 20., 0., 19.9) / 19.9 * 3.14159265;
    vec2 fdr = vec2(cos(ra), sin(ra)), fdp = vec2(-fdr.y, fdr.x);
    float u = dot(vWp.xz, fdr), v = dot(vWp.xz, fdp);
    // the rows fade out a few metres inside the outline (aEdge.z = 40 + the distance in from it, see compute)
    float fz = smoothstep(1.2, 2.8, vEdge.z - 40. + (n2 - .5) * .7 + (n1 - .5) * .4);
    vec3 base = diffuseColor.rgb, col = base; float L = dot(base, vec3(.3, .59, .11)), wgt = fz;
    if (grp < .5) {
      // tilled ridges: soft trenches and lit crowns, a clod here and there
      float rq = u * 1.6 + (vn(vec2(v * .5, 9.)) - .5) * .3, fu = fract(rq);
      float m = 1. + .2 * smoothstep(.3, .5, fu) * smoothstep(.75, .55, fu) - .3 * smoothstep(.26, .05, abs(fu - .1)) + (n2 - .5) * .1;
      vec2 cq = vec2(rq, v * 3.2); float ch = gh(floor(cq) + 7.); vec2 cf2 = fract(cq);
      if (ch > .84 && fu > .3 && fu < .8) m += cf2.y > .5 ? .1 : -.08;
      col = base * m;
    } else if (grp < 1.5) {
      // grain: close-set stalks on the screen's grid, pale at the ear, darker gaps between; the rows only a tone band,
      // thinner and broken here and there; only where the ground below is the crop's gold
      wgt *= smoothstep(.0, .08, base.r - base.g);
      vec2 bq = r * vec2(9., 3.4); bq.x += floor(bq.y) * .37; vec2 bc = floor(bq), bf = fract(bq); float bh = gh(bc + 5.), bh2 = gh(bc * 1.7 + 2.);
      float lean = (bh - .5) * .5 * (1. - bf.y), w = .1 + .26 * bf.y, thin = step(.82, vn(vWp.xz * .6 + 4.)) * .5 + step(.2, bh2) * .5;
      float m = abs(bf.x - .5 - lean) < w && thin > .4 ? (bf.y < .3 ? 1.17 : (bf.y < .6 ? 1.04 : .95)) : .84;
      m += sin(u * 6.2832 * .8) * .035 + (n1 - .5) * .12 + (bh2 > .93 ? .06 : 0.);
      col = base * m * mix(vec3(1.), vec3(1.04, 1., .9), step(.7, bh));
    } else {
      // a planted bed: wavy soil furrows, and along each ridge leafy clumps of every size and shade, set unevenly, each lit
      // on its top and shading the soil just under it
      float rq = u * 1.1 + (vn(vec2(v * .45, 3.)) - .5) * .4, fr = fract(rq) - .5, ri = floor(rq);
      vec3 soil = L * vec3(1.2, .92, .68) * (.88 + n1 * .16);
      col = mix(base * (.96 + (n3 - .5) * .16), mix(base, soil, .85) * .92, smoothstep(.18, .36, abs(fr) + (n2 - .5) * .16));
      float cq = v * 2.4 + gh(vec2(ri, 5.)) * 7.; float ci = floor(cq);
      vec3 hh = vec3(gh(vec2(ri, ci)), gh(vec2(ci, ri) + 13.), gh(vec2(ri + 3., ci) * 1.3));
      if (hh.x > .16 && vn(vec2(ri * .7, ci * .3)) > .18) {
        vec2 dq = vec2((fr - (hh.y - .5) * .24) / 1.1, (fract(cq) - .3 - hh.z * .4) / 2.4);
        float rad = .15 + hh.x * .17, dd = length(dq) + (gh(floor(vWp.xz * 14.)) - .5) * .045;
        float sy = dot(fdr * dq.x + fdp * dq.y, vec2(.7071));
        vec3 leaf = L * mix(vec3(.82, 1.3, .5), vec3(1.05, 1.28, .42), hh.y) * (hh.z > .8 ? vec3(.88, 1., 1.15) : vec3(1.)) * (.95 + hh.z * .15);
        if (dd < rad) col = leaf * (sy < -rad * .3 ? 1.24 : (sy > rad * .45 ? .78 : 1.));
        else if (dd < rad + .08 && sy > 0.) col *= .8;
      }
    }
    diffuseColor.rgb = mix(base, col, wgt);
  }
  // worldlook7: relief over the painted ground (the wvu materials and the older shader alike): the sward in clumps a
  // hand wide and more, each lit along its top and shaded under its foot with a gap of shade below it, and loose stones on
  // bare rock flats, lit on top with a pixel of shadow under each; never on roads, paving or the fields
  if (${WL_GROUND ? 'true' : 'false'} && vEdge.x < 39.5 && rd > 3.8 && pv < 0.) {
    float stp = clamp((1. - vWn.y) * 2.4, 0., 1.), kr = 0.; vec3 tint = vec3(1.);
    if (grass > .5) {
      // tufts standing up from the sward: three blades fanning out from a foot, pale at the tips, a soft shadow under the
      // foot; some yellower, some cooler; broad darker and sunnier patches that even out
      float gw = smoothstep(.5, .72, grass);
      vec2 tq = r * vec2(1.05, .8); tq.x += floor(tq.y) * .5; vec2 tc = floor(tq), tf = fract(tq);
      float th = gh(tc + 61.), tj = gh(tc + 19.), x0 = tf.x - .5 - (tj - .5) * .4, top = .12 + th * .14, yb = .72;
      if (th > .3) {
        float t = clamp((tf.y - top) / (yb - top), 0., 1.), hit = 0.;
        for (int j = -1; j <= 1; j++) { float xj = float(j) * (.17 + tj * .07) * (1. - t) + (th - .6) * .06 * (1. - t); hit = max(hit, step(abs(x0 - xj), .045 + .06 * t)); }
        if (tf.y > top && tf.y < yb && hit > 0.) { kr += t < .32 ? .46 : (.2 - t * .14); tint = (t < .32 ? vec3(1.06, 1.05, .85) : vec3(1.)) * (th > .82 ? vec3(1.08, 1.04, .82) : (tj > .78 ? vec3(.9, 1., 1.1) : vec3(1.))); }
        else if (tf.y >= yb - .03 && tf.y < yb + .14 && abs(x0) < .22) kr -= .26 * smoothstep(yb + .14, yb + .02, tf.y) * smoothstep(.22, .1, abs(x0));
      }
      float pn = vn(vWp.xz * .22 + 7.);
      kr += pn > .66 ? -.09 : (pn < .3 ? .06 : 0.);
      kr *= gw; tint = mix(vec3(1.), tint, gw); }
    if (rock > .4 && stp < .5) { vec2 pq = r * vec2(2.6, 3.2); pq.x += floor(pq.y) * .5; vec2 pf = fract(pq) - vec2(.5, .45); float ph = gh(floor(pq) + 91.);
      if (ph > .72) { float o = length(pf * vec2(1., 1.3)), pr = .18 + (ph - .72) * .8;
        kr += (1. - stp * 2.) * smoothstep(.4, .7, rock) * (o < pr ? (pf.y < -.05 ? .24 : -.03) : (o < pr + .1 && pf.y > .03 ? -.24 : 0.)); } }
    diffuseColor.rgb *= (1. + kr) * tint;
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
    rk *= e > fh - 1. && step(.9, vn(vec2(dot(vWp.xz, vec2(.7, -.7)) * 5., e * 3.))) > 0. ? 1.25 : 1.; // pale roots in the soil under the turf
    rk = e > fh - .3 ? (blade > 0. && e > fh - .42 ? diffuseColor.rgb * 1.08 : diffuseColor.rgb * .55) : rk; // the shadow under the overhanging turf, blades hanging over its lip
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
  // cores (Roy 29.10: "can we split the work across the CPU cores?"): a chunk is made in two halves. compute() works out
  // everything in it as plain numbers (heights, colours, what grows where and each one's frame and tint, the colliders):
  // pure terrain.js sums, so the chunk worker (chunkworker.js, chunkpool.js) does it off the main thread, bit for bit the
  // same. make() turns those numbers into the meshes, here. build() is both at once, as it always was (the fallback).
  build(mgr) { this.make(this.compute(mgr)); }
  compute(mgr) {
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
    const GW = this.GW = new Float32Array(V * V); this.GC = cl;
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
      let tg = 0, fd = null;
      if (wl === null && b !== T.B.BEACH && b !== T.B.ROCK) { fd = T.fieldAt(x, z); if (fd) fieldColor(c, fd, T.fieldAt.lx, T.fieldAt.lz, x, z); else if ((tg = T.townGroundAt(x, z)) > 0) townColor(c, tg, x, z); }
      groundColor(c, m4, x, z, h, sd, b, slope, nor[k * 3 + 1], wl, lap, e, cf);
      if (tg > 0) { m4[0] = Math.max(m4[0], tg * .55); const s0 = m4[0] + m4[1] + m4[2]; if (s0 > 1) { m4[0] /= s0; m4[1] /= s0; m4[2] /= s0; } } // flags and trodden earth, not grass
      // round 33 (Roy, on stage 1: "lower the grass saturation very very slightly, it is a bit harsh on the eye"): the
      // grass a tenth greyer; the meadow round her takes its colour from here, so it follows
      if (GRASSY.has(b)) desat(c, GRASS_DESAT * Math.max(0, 1 - m4[0] - m4[1] - m4[2]));
      cl[k * 3] = c.r; cl[k * 3 + 1] = c.g; cl[k * 3 + 2] = c.b;
      // where the meadow round her may grow (round 33): the ground shader's grass, off roads, paving, town ground, crop
      // fields, banks and water
      GW[k] = wl !== null || !M_MIX[b] ? 0 : Math.max(0, 1 - m4[0] - m4[1] - m4[2]) * (1 - m4[3]) * smooth(3.5, 4.9, rd) * smooth(-.3, -1.4, pv) * (fd ? (fd.grass ? .7 : 0) : 1) * Math.max(0, 1 - tg * 3);
      mat[k * 4] = m4[0] * 255; mat[k * 4 + 1] = m4[1] * 255; mat[k * 4 + 2] = m4[2] * 255; mat[k * 4 + 3] = m4[3] * 255;
      edge[k * 3] = Math.max(-8, Math.min(30, e)); edge[k * 3 + 1] = Math.max(-30, Math.min(60, sd)); edge[k * 3 + 2] = Math.min(30, rd);
      // worldlook7 (Roy 19.11, the ground): a crop field tells the ground shader its rows: aEdge.x (bank distance, clamped to
      // 30 elsewhere) carries 40 + 20 * kind (0 tilled soil, 1 grain, 2 green rows) + the rows' direction (0..19.9 for 0..pi)
      // aEdge.z (road distance, clamped to 30 elsewhere) carries 40 + how far in from the field's outline (and from a road or
      // bank) the point is, so the rows fade out softly before the edge and never on a triangle that reaches outside
      if (fd && FIELD_GRP[fd.kind] !== undefined && e > 4 && rd > 4.5) {
        const ra = ((fd.rot % Math.PI) + Math.PI) % Math.PI, ins = Math.min(fd.hw - Math.abs(T.fieldAt.lx), fd.hd - Math.abs(T.fieldAt.lz), rd - 4.5, e - 4);
        edge[k * 3] = 40 + FIELD_GRP[fd.kind] * 20 + ra / Math.PI * 19.9; edge[k * 3 + 2] = 40 + Math.max(0, Math.min(12, ins));
      }
      // the minimap keeps painted roads
      if (rd < 4.2 && wl === null) { const kk = rd < 3 ? 1 : (4.2 - rd) / 1.2; c.lerp(b === T.B.ROCK || b === T.B.SNOW ? STONE : ROAD, kk * .92); }
      if (pv > 0 && wl === null) c.lerp(PAVEC, Math.min(1, pv * 2) * .9);
      mapc[k * 3] = c.r; mapc[k * 3 + 1] = c.g; mapc[k * 3 + 2] = c.b;
    }
    const { inst, oaks } = this.plant(mgr);
    this.E = this.CF = this.SDv = null;
    return { H: this.H, W: this.W, Bm: this.Bm, GW, GC: cl, pos, nor, mat, edge, pave, mapc, colliders: this.colliders, inst, oaks };
  }
  make(D) {
    materials();
    this.H = D.H; this.W = D.W; this.Bm = D.Bm; this.GW = D.GW; this.GC = D.GC; this.colliders = D.colliders;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(D.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(D.nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(D.GC, 3));
    geo.setAttribute('aMat', new THREE.BufferAttribute(D.mat, 4, true)); geo.setAttribute('aEdge', new THREE.BufferAttribute(D.edge, 3)); geo.setAttribute('aPave', new THREE.BufferAttribute(D.pave, 1));
    geo.setIndex(idxBuf); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, terrainMat); mesh.receiveShadow = true; mesh.castShadow = true; mesh.userData.terrain = true;
    this.group.add(mesh); this.mesh = mesh;
    chunkHooks.made?.(this); // Roy 07.11 world upgrade (js/wvu/terrain.js): unset unless the flag is on
    this.colors = D.mapc;
    const veg = vegGeometry(), ims = [];
    for (const { kind, mats, cols } of D.inst) {
      const base = kind.replace(/2$/, ''), tall = AYK.has(base), sway = SWAY.has(base) || tall;
      const mat = tall ? tallMaterial() : sway ? treeMaterial() : natMaterial();
      const im = new THREE.InstancedMesh(veg[kind], mat, mats.length / 16);
      im.instanceMatrix = new THREE.InstancedBufferAttribute(mats, 16); im.instanceColor = new THREE.InstancedBufferAttribute(cols, 3);
      im.userData.kind = kind;
      if (sway) im.customDepthMaterial = mat.userData.depth;
      im.castShadow = casts(kind);
      im.receiveShadow = true;
      im.computeBoundingSphere();
      this.group.add(im); ims.push(im);
    }
    // the grand oaks, for the Hamadryad (hamadryad.js): where each stands, in which mesh, its frame and tint
    this.oaks = D.oaks.map(([m, i, x, z, y, s, rot, w, hh, v, r, g, b]) => ({ im: ims[m], i, x, z, y, s, rot, w, hh, v, color: new THREE.Color(r, g, b), ch: this }));
    chunkHooks.planted?.(this, ims); // Roy 07.11 world upgrade (js/wvu/trees.js): unset unless the flag is on
    this.stairs();
    this.E = this.CF = this.SDv = null;
  }
  // what grows where (compute): each kind's instances as frames and tints (the numbers InstancedMesh.setMatrixAt and
  // setColorAt would write), and the grand oaks
  plant(mgr) {
    const veg = vegGeometry(), R = T.mulberry(this.ci * 7919 + this.cj * 104729 + 13), lists = {};
    const R3 = T.mulberry(this.ci * 5153 + this.cj * 30011 + 29); // the round-23 extras' own stream (three draws per cell, always)
    const add0 = (kind, x, z, y, s, rot, color) => { (lists[kind] ||= []).push([x, y, z, s, rot, color]); };
    const CELLV = 4, n = CS / CELLV;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + (i + R()) * CELLV, z = this.z0 + (j + R()) * CELLV, e1 = R3(), e2 = R3(), e3 = R3();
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
      if (b === T.B.OLIVE && i % 2 === 0 && j % 2 === 0 && R() < .7) { const ox = this.x0 + (i + .5) * CELLV + (R() - .5) * .6, oz = this.z0 + (j + .5) * CELLV + (R() - .5) * .6, oh = this.ground(ox, oz), s = (.85 + R() * .3) * ageK(ox, oz); add('olive', ox, oz, oh, s, R() * 6); if (!fd) this.colliders.push({ type: 'circle', x: ox, z: oz, r: SOLID.olive * s, kind: 'olive' }); continue; }
      const dens = .75 + .5 * (T.perlin(x / 90, z / 90) + .5);
      let roll = R(), placed = false;
      for (const [kind0, p0] of flora) {
        const p = p0 * (kind0 === 'tuft' || kind0 === 'flower' ? 1 : dens);
        if (roll < p) {
          // date palms along the coasts, plane trees on river and lake banks (hashed, so the random stream is untouched)
          let kind = !SWAY.has(kind0) || kind0 === 'dead' ? kind0 : this.SDv[k] < 55 && T.hash2(x * .13, z * .17) < .55 * smooth(55, 22, this.SDv[k]) ? 'palm' : this.E[k] < 24 && T.hash2(x * .19, z * .11) < .5 ? 'plane' : kind0;
          kind = swapKind(kind, b, x, z, h, this.E[k]);
          const s = (kind === 'boulder' ? .7 + R() * .8 : kind === 'tuft' ? 1.3 + R() * .9 : kind === 'flower' ? 1.2 + R() * .5 : .8 + R() * .45) * (AGED.has(kind) ? ageK(x, z) : 1);
          let color = null;
          if (kind === 'tuft') { const tc = (b === T.B.MEADOW || b === T.B.OLIVE) && dryness(x, z) > .3 ? TUFT_DRY : TUFT[b] || TUFT[T.B.MEADOW]; color = tc[Math.floor(R() * tc.length)]; }
          else if (kind === 'flower') color = FLOWERS[Math.floor(R() * FLOWERS.length)];
          if (b === T.B.SNOW && (kind === 'rock' || kind === 'boulder')) color = '#e8eef2';
          if (b === T.B.VOLCANIC && (kind === 'rock' || kind === 'boulder')) color = '#5a4442';
          add(kind, x, z, h, s, R() * 6.28, color);
          if (kind === 'tuft') for (let e = 0; e < 2; e++) add(kind, x + (R() - .5) * 1.6, z + (R() - .5) * 1.6, h, s * (.7 + R() * .4), R() * 6, color);
          if (SOLID[kind] && !fd) this.colliders.push({ type: 'circle', x, z, r: SOLID[kind] * s, kind });
          placed = true;
          break;
        }
        roll -= p;
      }
      // round 23: the extra species, in the cells the tables above left empty (high rock and pine country takes the snow's)
      const ex = h > 96 && (b === T.B.ROCK || b === T.B.PINE) ? EXTRA[T.B.SNOW] : EXTRA[b];
      if (!placed && ex && !(b === T.B.BEACH && this.SDv[k] < 7)) {
        let r3 = e1 * (h > 96 && b !== T.B.SNOW ? 1.6 : 1) / dens;
        for (const [kind, p] of ex) {
          if (r3 < p) {
            const s = kind === 'flowerbed' || kind === 'succulent' ? .8 + e2 * .5 : .8 + e2 * .45;
            add(kind, x, z, h, s, e3 * 6.28, null);
            if (SOLID[kind] && !fd) this.colliders.push({ type: 'circle', x, z, r: SOLID[kind] * s, kind });
            break;
          }
          r3 -= p;
        }
      }
    }
    this.grove(mgr, lists); // Roy 06.11: the kit's species and the denser woods, roadsides, village edges and hills
    this.tall(mgr, lists); // v31
    this.decorate(mgr, (kind, x, z, ...r) => { if (T.fieldAt(x, z) || T.townGroundAt(x, z) >= .3) return false; add0(kind, x, z, ...r); return true; });
    const R2 = T.mulberry(this.ci * 3571 + this.cj * 6131 + 5);
    // each species grows in two shapes, picked by position (the placement streams stay as they were)
    for (const k of Object.keys(lists)) if (veg[k + '2'] && !PER_CHUNK.has(k)) { const b = []; lists[k] = lists[k].filter((e) => T.hash2(e[0] * .37, e[2] * .53) < .5 || !b.push(e)); if (b.length) lists[k + '2'] = b; if (!lists[k].length) delete lists[k]; }
    const R5 = T.mulberry(this.ci * 9001 + this.cj * 4271 + 3); // (v31: the tall trees' own jitter, so the others' stays as it was)
    const inst = [], oaks = [];
    for (const [kind, arr] of Object.entries(lists)) {
      const base = kind.replace(/2$/, ''), tall = !!TALL_KIND[base], tree = TREES.has(base) || tall, sway = SWAY.has(base) || tall, Rk = tall ? R5 : R;
      const mats = new Float32Array(arr.length * 16), cols = new Float32Array(arr.length * 3);
      arr.forEach(([x, y, z, s, rot, color], i) => {
        tmpQ.setFromEuler(tmpE.set(kind === 'boulder' || kind === 'rock' || kind === 'ledge' ? (Rk() - .5) * .3 : 0, rot, 0));
        // trees: a little wider or taller each, so no two in a grove match
        const w = sway ? .88 + Rk() * .24 : 1, hh = base === 'cypress' || base === 'cypresses' ? .85 + Rk() * .4 : sway ? .9 + Rk() * .22 : 1;
        tmpM.compose(tmpP.set(x, y - (kind === 'boulder' ? .25 * s : kind === 'ledge' ? .1 * s : .02), z), tmpQ, tmpS.set(s * w, s * hh, s * w));
        tmpM.toArray(mats, i * 16);
        if (color) tmpC.set(color); else if (tree) tmpC.set(LEAF_TINTS[Math.floor((tall ? R5 : R2)() * LEAF_TINTS.length)]); else tmpC.setRGB(1, 1, 1);
        if (kind !== 'flower') tmpC.multiplyScalar(.86 + Rk() * .24);
        if (kind === 'tuft') desat(tmpC, GRASS_DESAT);
        tmpC.toArray(cols, i * 3);
        if (base === 'grandoak') oaks.push([inst.length, i, x, z, tmpP.y, s, rot, w, hh, kind === base ? 0 : 1, tmpC.r, tmpC.g, tmpC.b]);
      });
      inst.push({ kind, mats, cols });
    }
    return { inst, oaks };
  }
  // Roy 06.11 ("more trees, in more sizes, more kinds"): a planting pass of its own random stream (six draws per 8 m cell,
  // always, so nothing else moves): the kit's species (treekit.js) and more of the old ones, thicker in the old-growth
  // groves (a slow noise), along the roads (rows of cypress and poplar a few metres off the verge), round the villages
  // (olives, figs, laurels and cypresses in a ring just outside their ground) and up the dry hills (holm oaks, laurels,
  // twisted dead trees). A tree here keeps well off roads, paving, fields, town ground, water and the sites' reserved
  // yards (2.5 m more than the old trees do, so no door, NPC or quest spot is crowded), and off every trunk already
  // standing; trunks are solid as the old trees' are (SOLID), saplings are walked through like bushes.
  grove(mgr, lists) {
    const R = T.mulberry(this.ci * 4049 + this.cj * 8111 + 211), CELL = 8, n = CS / CELL, x0 = this.x0, z0 = this.z0;
    const near = []; // the settlements whose edge ring reaches this chunk
    for (const p of Object.values(T.PLACES)) if (p.x != null && SETTLE_KINDS.has(p.kind) && Math.abs(p.x - x0 - CS / 2) < (p.r || 60) + 80 && Math.abs(p.z - z0 - CS / 2) < (p.r || 60) + 80) near.push(p);
    const shape = (k) => (T.hash2(this.ci * 1.7 + k.length, this.cj * 2.3 - k.charCodeAt(1)) < .5 ? k : k + '2'); // one shape a chunk (one draw)
    const cols = this.colliders;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + (i + .1 + R() * .8) * CELL, z = z0 + (j + .1 + R() * .8) * CELL, roll = R(), pick = R(), sz = R(), rot = R() * 6.283;
      const vi = Math.min(RES, Math.round((x - x0) / STEP)), vj = Math.min(RES, Math.round((z - z0) / STEP)), k = vj * V + vi, b = this.Bm[k];
      if (this.W[k] > -999 || this.CF[k] > .2) continue;
      const rd = T.roadAt(x, z); if (rd < 6.5) continue;
      // where it stands: by a road, at a village's edge, or in the open country
      let ctx = 'wild', dv = 1e9;
      for (const p of near) { const d = Math.hypot(x - p.x, z - p.z) - (p.r || 60); if (d < dv) dv = d; }
      if (dv < 5) continue;
      if (dv < 42 && GROVE_EDGE.has(b)) ctx = 'edge'; else if (rd < 10.5 && GROVE_ROAD.has(b)) ctx = 'road';
      const dens = .55 + .9 * smooth(-.1, .3, T.perlin(x / 300 - 4, z / 300 + 9)), h = this.ground(x, z);
      let P = null, chance = 0;
      if (ctx === 'road') { P = this.E[k] < 30 || b === T.B.MARSH || b === T.B.FARM ? ROAD_WET : ROAD_DRY; chance = .5 * (.7 + .3 * dens); }
      else if (ctx === 'edge') { P = EDGE_P; chance = .5 * smooth(42, 18, dv) + .08; }
      else { P = GROVE_P[b]; if (!P) continue; chance = P.k * dens * (h > 28 && GROVE_HILL.has(b) ? 1.6 : 1); }
      if (roll >= chance) continue;
      let kind = P.list[P.list.length - 1][0];
      { let acc = 0; for (const [kd, p] of P.list) { acc += p; if (pick * P.sum < acc) { kind = kd; break; } } }
      if (kind === 'plane' && this.E[k] > 40 && ctx !== 'road') kind = 'holmoak';
      if (kind === 'sapling') kind = b === T.B.SCRUB || b === T.B.HEROES || b === T.B.OLIVE || ctx === 'edge' ? 'sapling2' : 'sapling';
      else if (PER_CHUNK.has(kind)) kind = shape(kind);
      const base = kind.replace(/2$/, ''), aged = base === 'sapling' ? 1 : .62 + sz * .3 + (sz > .82 ? (sz - .82) * 2.6 : 0); // saplings to old trees: .62-1.39
      const s = (ctx === 'road' ? .85 + sz * .3 : aged) * (base === 'sapling' ? .8 + sz * .5 : 1), rr = (SOLID[base] || .2) * s;
      // firm open ground, well off everything that must stay clear
      if (T.paveAt(x, z) > -3 || T.fieldAt(x, z) || T.townGroundAt(x, z) > 0 || mgr.reserved(x, z)) continue;
      let ok = true;
      for (let a = 0; a < 4 && ok; a++) { const px = x + Math.sin(a * 1.571 + .4) * 2.5, pz = z + Math.cos(a * 1.571 + .4) * 2.5; if (mgr.reserved(px, pz) || T.townGroundAt(px, pz) > 0 || T.fieldAt(px, pz) || Math.abs(this.ground(Math.min(x0 + CS, Math.max(x0, px)), Math.min(z0 + CS, Math.max(z0, pz))) - h) > 1.8) ok = false; }
      if (!ok || rd < 6 + rr * 2) continue;
      for (const c of cols) if (Math.abs(c.x - x) < 6 && Math.abs(c.z - z) < 6 && Math.hypot(c.x - x, c.z - z) < c.r + rr + (base === 'sapling' ? .3 : .8)) { ok = false; break; }
      if (!ok) continue;
      (lists[kind] ||= []).push([x, h, z, s, rot, null]);
      if (SOLID[base]) cols.push({ type: 'circle', x, z, r: rr, kind: base });
    }
  }
  // v31: the tall trees, on a placement pass of their own (one cell of 16 m holds at most one, three draws per cell always,
  // so the rest of the wild is untouched). Old-growth groves come and go with a slow noise; a giant needs firm, dry, open
  // ground round it (no road, paving, town ground, field, reserved site or water within its reach, no cliff under it), and
  // the small trees and stones its trunk would stand in give way to it (and their colliders with them)
  tall(mgr, lists) {
    const R = T.mulberry(this.ci * 6007 + this.cj * 7121 + 77), CELL = 16, n = CS / CELL, put = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = this.x0 + (i + .2 + R() * .6) * CELL, z = this.z0 + (j + .2 + R() * .6) * CELL, roll = R(), sz = R();
      const vi = Math.min(RES, Math.round((x - this.x0) / STEP)), vj = Math.min(RES, Math.round((z - this.z0) / STEP)), k = vj * V + vi, b = this.Bm[k], h = this.ground(x, z);
      const P = TALL_P[b]; if (!P || this.W[k] > -999) continue;
      const grove = .45 + 1.1 * smooth(-.05, .3, T.perlin(x / 420 + 13, z / 420 - 7));
      let kind = null, acc = 0;
      for (const [kd, p] of P) { acc += p * (kd === 'grandoak' && b === T.B.MEADOW ? 1 : grove); if (roll < acc) { kind = kd; break; } }
      if (!kind || (kind === 'blackpine' && h > 100)) continue;
      const S = TALL_KIND[kind], rad = S.room;
      if (T.roadAt(x, z) < rad + 6 || T.paveAt(x, z) > -4 || put.some((q) => Math.hypot(q[0] - x, q[1] - z) < (q[2] + rad) * .8)) continue;
      let ok = !mgr.reserved(x, z) && !T.fieldAt(x, z) && T.townGroundAt(x, z) <= 0, lo = h, hi = h;
      for (let a = 0; a < 8 && ok; a++) {
        const px = x + Math.sin(a * .785) * rad, pz = z + Math.cos(a * .785) * rad, ph = T.heightAt(px, pz), wl = T.waterAt(px, pz, ph, T.lastCoast);
        if (wl !== null && ph < wl + .3) ok = false;
        else if (mgr.reserved(px, pz) || T.townGroundAt(px, pz) > 0 || T.fieldAt(px, pz) || T.paveAt(px, pz) > -2) ok = false;
        lo = Math.min(lo, ph); hi = Math.max(hi, ph);
      }
      if (!ok || hi - lo > rad * .55) continue;
      for (const p of Object.values(T.PLACES)) if (p.x != null && SETTLE_KINDS.has(p.kind) && Math.hypot(x - p.x, z - p.z) < (p.r || 60) + 30 + rad) { ok = false; break; }
      if (!ok) continue;
      const s = S.s[0] + sz * (S.s[1] - S.s[0]);
      put.push([x, z, rad]);
      (lists[kind] ||= []).push([x, Math.min(h, lo + .4) - .1, z, s, roll * 977 % 6.283, null]);
      this.colliders.push({ type: 'circle', x, z, r: SOLID[kind] * s, kind });
      // what it stands in gives way: small trees, bushes and stones within its trunk's reach
      const clear = S.clear * s;
      for (const [kd, arr] of Object.entries(lists)) { if (TALL_KIND[kd]) continue; lists[kd] = arr.filter((e) => Math.hypot(e[0] - x, e[2] - z) > clear + (SOLID[kd] || .3)); }
      this.colliders = this.colliders.filter((c) => c.kind === kind && c.x === x && c.z === z || TALL_KIND[c.kind] || Math.hypot(c.x - x, c.z - z) > clear + (c.r || 0));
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
  // the meadow's questions (round 33): how well grass grows here (GW, bilinear) and the biome; the ground's colour (bilinear)
  sample(x, z) {
    const fx = (x - this.x0) / STEP, fz = (z - this.z0) / STEP, i = Math.max(0, Math.min(RES - 1, Math.floor(fx))), j = Math.max(0, Math.min(RES - 1, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), G = this.GW, k = j * V + i;
    const gw = (G[k] * (1 - u) + G[k + 1] * u) * (1 - v) + (G[k + V] * (1 - u) + G[k + V + 1] * u) * v;
    return gw > .02 ? [gw, this.Bm[Math.round(fz) * V + Math.round(fx)]] : null;
  }
  groundCol(x, z, c) {
    const fx = (x - this.x0) / STEP, fz = (z - this.z0) / STEP, i = Math.max(0, Math.min(RES - 1, Math.floor(fx))), j = Math.max(0, Math.min(RES - 1, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), C = this.GC, a = (j * V + i) * 3, b = a + V * 3;
    const f = (o) => (C[a + o] * (1 - u) + C[a + 3 + o] * u) * (1 - v) + (C[b + o] * (1 - u) + C[b + 3 + o] * u) * v;
    return c.setRGB(f(0), f(1), f(2));
  }
  info(x, z) {
    const i = Math.max(0, Math.min(RES, Math.round((x - this.x0) / STEP))), j = Math.max(0, Math.min(RES, Math.round((z - this.z0) / STEP))), k = j * V + i;
    return { biome: this.Bm[k], water: this.W[k] > -999 ? this.W[k] : null };
  }
  waterAt(x, z) { // info(x, z).water without the object (not "water": that is its water mesh, water.js) (cores: asked twice a frame for every townsperson walking)
    const i = Math.max(0, Math.min(RES, Math.round((x - this.x0) / STEP))), j = Math.max(0, Math.min(RES, Math.round((z - this.z0) / STEP))), w = this.W[j * V + i];
    return w > -999 ? w : null;
  }
  dispose() {
    this.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.userData.terrain) o.geometry.dispose(); });
    this.group.removeFromParent(); this.GW = this.GC = null;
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
const FIELD_GRP = { ploughed: 0, vine: 0, olive: 0, wheat: 1, barley: 1, green: 2, garden: 2, flax: 2 };
const FIELDC = Object.fromEntries(Object.entries(FIELD_C).map(([k, v]) => [k, v.map(col)])), FEDGE = col('#7d6a44');
function fieldColor(c, f, lx, lz, x, z) {
  const P = FIELDC[f.kind] || FIELDC.fallow, row = Math.floor((lx + f.hw + .5) / (f.row || 4)) % 2, n = T.hash2(x * .21, z * .37);
  c.copy(P[row]).multiplyScalar(.95 + n * .1);
  if (f.kind === 'wheat' || f.kind === 'barley') c.lerp(P[1], T.perlin(x / 13, z / 13) * .4 + .2);
  const e = Math.min(f.hw - Math.abs(lx), f.hd - Math.abs(lz));
  if (e < .5) c.lerp(FEDGE, .45);
}
// town ground (terrain.js addTownGround): trodden earth, darker where it is worn, with patches of courtyard flags
const TEARTH = col('#b89e76'), TEARTH2 = col('#9c8260'), TFLAG = col('#c4b498'), TOWN_F = { grass: false }, _tc = new THREE.Color();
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

// ------------------------------------------------------------------ the meadow round her (round 33)
// Roy: "much more vegetation near the player: grass, plants, flowers (instanced)". A dense layer of small growth that
// lives only round the camera's focus: clumps of blades, tall seeding grass, low leafy weeds and ferns, and flowers,
// rebuilt from 4 m cells as she moves. Every candidate is fixed by a hash of its cell (so the same spot always grows the
// same tuft) and carries a rank: it shows when its rank is under the density wanted at its distance, so the growth is
// thick at her feet and thins out towards the edge, where each tuft also shrinks into the ground (no popping). How far
// it reaches and how thick it grows follow the quality tier (render.js GFX). It grows only where the ground shader paints
// grass (the chunk's GW), never on roads, paving, town ground, crop fields, water or the sites' reserved yards, and takes
// the colour of the ground under it, a step lighter at the tips. It bends in the wind and away from her as she walks
// through; it receives shadows and casts none. Purely visual: no colliders.
const MCELL = 4, MAXD = 7; // cell size (m); candidates per m² at full density
const mUni = { uTime: vegU.uTime, uWind: vegU.uWind, uFocus: { value: new THREE.Vector4(0, 0, 0, 30) }, uPush: { value: new THREE.Vector3(0, -999, 0) } };
const MEADOW_VS = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
mvPosition = instanceMatrix * mvPosition;
vec3 root = instanceMatrix[3].xyz;
#else
vec3 root = vec3(0.);
#endif
{ float hh = max(transformed.y, 0.);
  float ph = root.x * .37 + root.z * .29;
  float w = sin(uTime * 1.7 + ph) * .6 + sin(uTime * 3.1 + ph * 1.9) * .4;
  mvPosition.xz += (vec2(w, w * .55) * clamp(uWind.z / .3, .45, 2.4) + uWind.xy * uWind.w * .9) * hh * hh * .55; // (the world's wind, wind.js)
  vec2 dp = root.xz - uPush.xz; float dl = length(dp);
  if (dl < 1.3 && dl > .001) mvPosition.xz += dp / dl * (1.3 - dl) * hh * .33; // (Roy 12.11: "the plants' movement as you pass through is exaggerated: 70% gentler"; was 1.1)
  float d = length(root.xz - uFocus.xz), k = smoothstep(uFocus.w, uFocus.w * .78, d);
  mvPosition.xyz = mix(root - vec3(0., .04, 0.), mvPosition.xyz, k); }
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;
let meadowMat = null;
function meadowMaterial() {
  if (meadowMat) return meadowMat;
  meadowMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide });
  meadowMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, mUni);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind; uniform vec4 uFocus; uniform vec3 uPush;')
      .replace('#include <project_vertex>', MEADOW_VS)
      // stems, seed heads and flower hearts keep their own colours (anything clearly not grey); the rest takes the instance's
      .replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nif (abs(color.g - color.r) > .15 || color.r - color.b > .15) vColor.xyz = color.xyz;\n#endif');
    // Roy 27.10 (the field was peppered with near-black blades): a double-sided material turns the normal round on a
    // face's back side, so every blade that showed the camera its back was lit as if facing the ground: dark. A blade is
    // lit like the ground under it (normals straight up), from either side
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif');
  };
  meadowMat.customProgramCacheKey = () => 'meadow';
  return meadowMat;
}
// one blade: a thin bent ribbon (two quads tapering to a tip), normals straight up so it is lit like the ground under
// it; vertex colour runs dark at the root to a light tip (the instance colour, the ground's, multiplies it)
function bladeInto(P, N, C, x, z, h, lean, ry, w, cols) {
  const s = Math.sin(ry), c = Math.cos(ry), seg = [[0, w, cols[0]], [.55, w * .7, cols[1]], [1, 0, cols[2]]];
  const pt = (t, side, wd) => { const bend = lean * t * t, lx = side * wd; return [x + lx * c + bend * s, h * t, z - lx * s + bend * c]; };
  for (let i = 0; i < 2; i++) {
    const [t0, w0, c0] = seg[i], [t1, w1, c1] = seg[i + 1];
    const a = pt(t0, -1, w0), b = pt(t0, 1, w0), d = pt(t1, -1, w1), e = pt(t1, 1, w1);
    for (const [v, cc] of [[a, c0], [b, c0], [e, c1], [a, c0], [e, c1], [d, c1]]) { P.push(...v); N.push(0, 1, 0); C.push(cc, cc, cc); }
  }
}
function meadowGeo(kind) {
  const P = [], N = [], C = [], R = T.mulberry(kind.length * 97 + kind.charCodeAt(0));
  const put = (geo, col, o = {}) => { const g = part(geo, col, o); const p = g.attributes.position.array, n = g.attributes.normal.array, c = g.attributes.color.array; for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(o.up ? (i % 3 === 1 ? 1 : 0) : n[i]); C.push(c[i]); } };
  if (kind === 'blades') { // a clump of short blades
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = R() * .09; bladeInto(P, N, C, Math.cos(a) * r, Math.sin(a) * r, .16 + R() * .2, (R() - .5) * .2 + Math.cos(a) * .06, R() * 3.14, .022 + R() * .012, [LOOK.bladeRoot ?? .62, .9, 1.16 + R() * .1]); }
  } else if (kind === 'tall') { // tall seeding grass: long blades and a few seed heads
    for (let i = 0; i < 7; i++) { const a = R() * 6.28, r = R() * .07; bladeInto(P, N, C, Math.cos(a) * r, Math.sin(a) * r, .34 + R() * .3, (R() - .5) * .3, R() * 3.14, .02 + R() * .01, [LOOK.bladeRoot ?? .6, .92, 1.2]); }
    for (let i = 0; i < 3; i++) { const a = R() * 6.28, h = .5 + R() * .25; put(new THREE.OctahedronGeometry(.035, 0), '#f4ecc8', { x: Math.cos(a) * .06, y: h, z: Math.sin(a) * .06, sy: 2.2, up: true }); put(coneG(.008, h, 3), '#d8d0a0', { x: Math.cos(a) * .06, y: h / 2, z: Math.sin(a) * .06, up: true }); }
  } else if (kind === 'leafy') { // a low broad-leaved weed (plantain, clover): a rosette of flat leaves
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R() * .4; put(new THREE.IcosahedronGeometry(.07, 0), i % 2 ? '#d8d8d8' : '#f6f6f6', { x: Math.cos(a) * .09, y: .035 + R() * .03, z: Math.sin(a) * .09, sx: 1.4, sy: .3, sz: .75, ry: -a, up: true }); }
    put(new THREE.IcosahedronGeometry(.045, 0), '#b8b8b8', { y: .03, sy: .5, up: true });
  } else if (kind === 'fern') { // a fern: arching fronds of little leaflets
    for (let f = 0; f < 5; f++) { const a = f / 5 * 6.28 + R() * .5; for (let i = 0; i < 6; i++) { const t = (i + 1) / 6, r = t * .34; put(new THREE.IcosahedronGeometry(.045 * (1.2 - t * .6), 0), i % 2 ? '#e0e0e0' : '#ffffff', { x: Math.cos(a) * r, y: .05 + Math.sin(t * 2.6) * .16, z: Math.sin(a) * r, sx: 1.5, sy: .35, sz: .8, ry: -a, up: true }); } }
  } else if (kind === 'flower') { // a stem, two leaves and a five-petal head (the instance colour paints the petals)
    put(coneG(.01, .3, 3), '#72b552', { y: .15, up: true }); // stem and leaves keep their own green (see meadowMaterial; round 33: a touch greyer)
    for (const s of [-1, 1]) put(new THREE.IcosahedronGeometry(.035, 0), '#6ca150', { x: s * .04, y: .08, sx: 1.6, sy: .35, sz: .7, rz: s * .5, up: true });
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; put(new THREE.IcosahedronGeometry(.032, 0), '#ffffff', { x: Math.cos(a) * .04, y: .3, z: Math.sin(a) * .04, sx: 1.3, sy: .4, ry: -a, up: true }); }
    put(new THREE.IcosahedronGeometry(.026, 0), '#ffe060', { y: .315, sy: .6, up: true });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.computeBoundingSphere(); return g;
}
const M_KINDS = ['blades', 'tall', 'leafy', 'fern', 'flower'];
// what grows where: [blades, tall, leafy, fern, flower] shares, and the biome's density (0..1)
const M_MIX = {
  [T.B.MEADOW]: [[.66, .1, .1, 0, .14], 1], [T.B.GARDEN]: [[.56, .06, .12, 0, .26], 1], [T.B.OLIVE]: [[.66, .14, .1, 0, .1], .8],
  [T.B.FARM]: [[.7, .14, .08, 0, .08], .65], [T.B.FOREST]: [[.42, .06, .18, .3, .04], .8], [T.B.PINE]: [[.46, .1, .1, .3, .04], .6],
  [T.B.MARSH]: [[.3, .6, .1, 0, .0], .85], [T.B.SCRUB]: [[.3, .56, .1, 0, .04], .42], [T.B.HEROES]: [[.3, .6, .1, 0, 0], .35],
  [T.B.ROCK]: [[.5, .4, .1, 0, 0], .12], [T.B.BEACH]: [[.2, .8, 0, 0, 0], .08], [T.B.DARK]: [[.4, .6, 0, 0, 0], .18],
};
const M_FLOWERS = ['#e8443e', '#f6f0dc', '#f2c43a', '#9a6ad8', '#ffffff', '#ef78ae', '#5a8ee8'];
const _mq = new THREE.Quaternion(), _mm = new THREE.Matrix4(), _ms = new THREE.Vector3(), _mp = new THREE.Vector3(), _me = new THREE.Euler(), _mc = new THREE.Color();
class Meadow {
  constructor(scene, mgr) {
    this.mgr = mgr; this.cells = new Map(); this.at = null; this.R = 0; this.dirty = true;
    this.group = new THREE.Group(); this.group.name = 'meadow'; this.group.matrixAutoUpdate = false; scene.add(this.group); // (never moves: cores)
    this.meshes = {}; this.cap = 0; this.resVer = -1; MEADOWS.add(this);
  }
  ensure(cap) { // (re)allocate the instanced meshes for cap instances per kind
    if (cap <= this.cap) return;
    this.cap = cap;
    for (const k of M_KINDS) {
      this.meshes[k]?.removeFromParent(); this.meshes[k]?.dispose();
      const share = k === 'blades' ? 1 : k === 'tall' ? .7 : k === 'flower' ? .35 : .35;
      const im = new THREE.InstancedMesh(VEG_M[k] ||= meadowGeo(k), meadowMaterial(), Math.ceil(cap * share));
      im.setColorAt(0, _mc.set(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = false; im.receiveShadow = true; im.userData.kind = 'meadow-' + k;
      this.meshes[k] = im; this.group.add(im);
    }
  }
  // candidates of one cell: [x, y, z, rank, kindIndex, scale, rot, r, g, b] * n, or null while its chunk isn't built
  cell(ci, cj) {
    const key = ci * 100000 + cj; let c = this.cells.get(key);
    if (c !== undefined) return c;
    const x0 = ci * MCELL, z0 = cj * MCELL, ch = this.mgr.chunkAt(x0 + MCELL / 2, z0 + MCELL / 2);
    if (!ch || !ch.GW) return null;
    const R = T.mulberry((ci * 73856093) ^ (cj * 19349663)), n = MCELL * MCELL * MAXD, out = [];
    const near = this.mgr.reservations.some((q) => Math.abs(x0 + 2 - q.x) < q.r + 4 && Math.abs(z0 + 2 - q.z) < q.r + 4);
    for (let i = 0; i < n; i++) {
      const x = x0 + R() * MCELL, z = z0 + R() * MCELL, rank = R(), r1 = R(), r2 = R(), r3 = R();
      const s = ch.sample(x, z); if (!s) continue;
      const [gw, b] = s; const mx = M_MIX[b]; if (!mx || rank > gw * mx[1]) continue;
      if (near && this.mgr.reserved(x, z)) continue;
      let ki = 0, acc = r1; for (; ki < 4; ki++) { acc -= mx[0][ki]; if (acc < 0) break; }
      const y = ch.ground(x, z), gc = ch.groundCol(x, z, _mc);
      let r = gc.r, g = gc.g, bb = gc.b;
      if (ki === 4) { _mc.set(M_FLOWERS[Math.floor(r2 * M_FLOWERS.length)]); r = _mc.r; g = _mc.g; bb = _mc.b; }
      else { const k = .92 + r2 * .3, cool = r3 > .78; r *= k * (cool ? .9 : 1.02); g *= k; bb *= k * (cool ? 1.12 : .96); }
      out.push(x, y, z, rank / (gw * mx[1]), ki, ki === 4 ? .8 + r3 * .5 : ki === 3 ? .8 + r3 * .6 : .75 + r3 * .7, r1 * 40, r, g, bb);
    }
    c = new Float32Array(out); this.cells.set(key, c); return c;
  }
  clear() { this.cells.clear(); this.at = null; for (const im of Object.values(this.meshes)) { im.count = 0; if (MEADOW0.on) im.visible = false; } }
  update(px, pz, push) {
    if (push) mUni.uPush.value.copy(push);
    const R = GFX.grassR * (.7 + .3 * GFX.load), D = GFX.grassD * (.6 + .4 * GFX.load);
    if (this.mgr.resVer !== this.resVer) { this.resVer = this.mgr.resVer; this.cells.clear(); this.dirty = true; }
    if (!this.dirty && this.at && Math.hypot(px - this.at[0], pz - this.at[1]) < 1.5 && Math.abs(R - this.R) < .5) return;
    this.at = [px, pz]; this.R = R; this.dirty = false;
    mUni.uFocus.value.set(px, 0, pz, R);
    this.ensure(Math.ceil(Math.PI * R * R * MAXD * .3 * Math.max(.5, D)));
    const cnt = [0, 0, 0, 0, 0], ims = M_KINDS.map((k) => this.meshes[k]), r0 = R * .38;
    const c0 = Math.floor((px - R) / MCELL), c1 = Math.floor((px + R) / MCELL), d0 = Math.floor((pz - R) / MCELL), d1 = Math.floor((pz + R) / MCELL);
    let missing = false;
    for (let cj = d0; cj <= d1; cj++) for (let ci = c0; ci <= c1; ci++) {
      const cx = (ci + .5) * MCELL - px, cz = (cj + .5) * MCELL - pz; if (cx * cx + cz * cz > (R + 3) * (R + 3)) continue;
      const c = this.cell(ci, cj); if (!c) { missing = true; continue; }
      for (let i = 0; i < c.length; i += 10) {
        const dx = c[i] - px, dz = c[i + 2] - pz, d = Math.sqrt(dx * dx + dz * dz); if (d > R) continue;
        const want = D * (d < r0 ? 1 : Math.max(.16, 1 - (d - r0) / (R - r0) * .9)); // full at her feet, a sixth at the edge
        if (c[i + 3] > want) continue;
        const ki = c[i + 4], im = ims[ki]; if (cnt[ki] >= im.instanceMatrix.count) continue;
        const s = c[i + 5];
        _mq.setFromEuler(_me.set(0, c[i + 6], 0)); _mm.compose(_mp.set(c[i], c[i + 1] - .02, c[i + 2]), _mq, _ms.set(s, s * (ki < 2 ? .85 + (c[i + 3] % .1) * 4 : 1), s));
        im.setMatrixAt(cnt[ki], _mm); im.setColorAt(cnt[ki], _mc.setRGB(c[i + 7], c[i + 8], c[i + 9])); cnt[ki]++;
      }
    }
    ims.forEach((im, k) => { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; if (MEADOW0.on) im.visible = cnt[k] > 0; });
    if (missing) this.dirty = true; // chunks still streaming in: try again next frame
    // forget cells far behind her
    if (this.cells.size > 4000) for (const [k, c] of this.cells) { const ci = Math.floor(k / 100000 + .5), cj = k - ci * 100000; if (Math.abs((ci + .5) * MCELL - px) > R * 2 + 40 || Math.abs((cj + .5) * MCELL - pz) > R * 2 + 40) this.cells.delete(k); }
  }
}
const VEG_M = {};
// MEADOW0 (towns2, Roy 26.11: FPS drops in the masters' towns): three sends an instanced mesh's draw even with no instance in
// it, so on a paved square (no grass reserved there) the meadow's five empty kinds were five draws of nothing every frame.
// A kind with no instance this time is hidden, shown again as soon as it has one. ?meadow0=0: drawn empty, as before
export const MEADOW0 = { on: !(typeof location !== 'undefined' && /[?&]meadow0=0\b/.test(location.search)) };
const MEADOWS = new Set(); // (the meadows made: meadow0Set)
// for the tests (the same frame both ways): the switch set live
export function meadow0Set(on) { MEADOW0.on = !!on; for (const M of MEADOWS) for (const im of Object.values(M.meshes)) im.visible = !MEADOW0.on || im.count > 0; }

// ------------------------------------------------------------------ manager
// The chunks standing right now, for the far land (farland.js), which must never draw over them: live.ver changes
// whenever a chunk is built or dropped, so it re-reads the set only then (round 23, Roy: "the map on the path is green")
export const live = { mgr: null, ver: 0 };
const _push = new THREE.Vector3(), KEEP_HYST = 16; // (perf86: metres past the radius before a chunk goes: no build-and-drop for a step back and forth)
export class ChunkManager {
  constructor(scene, collide) {
    this.scene = scene; this.collide = collide; this.chunks = new Map(); this.reservations = []; this.onBuilt = null; this.onDispose = null;
    live.mgr = this;
    this.loadR = 112; this.keepR = 170; this.resVer = 0;
    this.meadow = new Meadow(scene, this); // the dense grass and flowers round her (round 33)
    if (typeof document !== 'undefined') vegMergeAttach(this, scene);
    this.pool = typeof document === 'undefined' ? null : new ChunkPool(this); // cores (Roy 29.10): chunks worked out in a worker (chunkpool.js)
    onGfx(() => { this.meadow.dirty = true; for (const ch of this.chunks.values()) ch.group.traverse((o) => { if (o.isInstancedMesh && o.userData.kind) o.castShadow = casts(o.userData.kind); }); });
  }
  key(i, j) { return i * 100000 + j; }
  // areas where sites/towns place their own things (no random trees)
  reserve(x, z, r) { this.reservations.push({ x, z, r }); this.resVer++; }
  reserved(x, z) { for (const q of this.reservations) if (Math.abs(x - q.x) < q.r && Math.abs(z - q.z) < q.r && Math.hypot(x - q.x, z - q.z) < q.r) return true; return false; }
  chunkAt(x, z) { return this.chunks.get(this.key(Math.floor(x / CS), Math.floor(z / CS))); }
  ground(x, z) { const c = this.chunkAt(x, z); return c && c.H ? c.ground(x, z) : T.heightAt(x, z); }
  waterAt(x, z) { const c = this.chunkAt(x, z); return c && c.H ? c.waterAt(x, z) : this.info(x, z).water; }
  info(x, z) { const c = this.chunkAt(x, z); if (c && c.H) return c.info(x, z); const h = T.heightAt(x, z), sd = T.lastCoast; return { biome: T.biomeAt(x, z, h, 0, sd), water: T.waterAt(x, z, h, sd) }; }
  // build missing chunks nearest first, within a time budget; drop far ones
  update(px, pz, budgetMs = 6, force = false) {
    const t0 = performance.now();
    vegU.uTime.value = t0 / 1000;
    // draw distance by the quality tier, pulled in a little by the load governor in auto (render.js GFX)
    // perf86 (Roy 11.11, reach.js): a chunk stays while it is within the draw distance, what the camera can still see through the
    // haze (seeR: fog.far + the camera's distance from her, overworld.js) or 10 s of her travel, plus a short margin (it was the
    // draw distance + 58 m whatever she did: on foot ~12 chunks more, all past the fog); ?noreach keeps the old margin
    this.loadR = Math.round(112 * GFX.drawR * (.88 + .12 * GFX.load)); this.keepR = REACH.on ? Math.max(this.loadR + KEEP_HYST, this.seeR || 0, reachR() + KEEP_HYST) : this.loadR + 58;
    const ci = Math.floor(px / CS), cj = Math.floor(pz / CS), rr = Math.ceil(this.loadR / CS) + 1;
    const want = [];
    for (let j = cj - rr; j <= cj + rr; j++) for (let i = ci - rr; i <= ci + rr; i++) {
      const cx = (i + .5) * CS, cz = (j + .5) * CS, d = Math.max(0, Math.hypot(cx - px, cz - pz) - CS * .71);
      if (d < this.loadR && !this.chunks.has(this.key(i, j))) want.push([d, i, j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    let built = 0;
    // cores (Roy 29.10): with the worker (chunkpool.js) a chunk is asked for before it is needed (the ring just past the
    // draw distance, below) and here only made into meshes once its numbers are back; one right under the focus that is
    // not back yet, or one the worker is slow with (still making the land at the start), is built here as before, and so is
    // everything a preload (force) wants at once
    const P = this.pool?.ok && this.pool.sync() ? this.pool : null;
    for (const [d, i, j] of want) {
      const D = P ? P.take(i, j) : null;
      if (!D && P && !force && d > 8) { const age = P.ask(i, j); if (age < 0 || age < 2500) continue; }
      if (!force && built > 0 && performance.now() - t0 > budgetMs) break;
      const ch = new Chunk(i, j); if (D) ch.make(D); else { ch.build(this); if (P) P.stats.sync++; } this.chunks.set(this.key(i, j), ch);
      const wp = this.scene.userData.warm?.(ch.group); // new materials link in the background first (main.js), then the chunk shows
      if (wp) wp.then(() => { if (this.chunks.get(this.key(i, j)) === ch) this.scene.add(ch.group); }); else this.scene.add(ch.group);
      this.collide.addAll(ch.colliders); built++; live.ver++;
      this.onBuilt?.(ch);
      // cores (Roy 29.10): a chunk never moves (everything in it stands at the origin, the plants in their instance frames):
      // its matrices are worked out once, not every frame (with the scene's own frozen, overworld.js, three skips them)
      ch.group.updateMatrixWorld(true); ch.group.traverse((o) => { o.matrixAutoUpdate = false; });
    }
    for (const [k, ch] of this.chunks) {
      const cx = ch.x0 + CS / 2, cz = ch.z0 + CS / 2;
      if (Math.hypot(cx - px, cz - pz) - CS * .71 > this.keepR) { this.collide.removeAll(ch.colliders); ch.dispose(); this.chunks.delete(k); this.onDispose?.(ch); live.ver++; }
    }
    if (P) { // the ring ahead, asked for while there is time: the worker has them ready when she gets there
      const far = this.loadR + CS, rf = Math.ceil(far / CS) + 1, ahead = [];
      for (let j = cj - rf; j <= cj + rf; j++) for (let i = ci - rf; i <= ci + rf; i++) {
        if (this.chunks.has(this.key(i, j))) continue;
        const d = Math.max(0, Math.hypot((i + .5) * CS - px, (j + .5) * CS - pz) - CS * .71); if (d >= this.loadR && d < far) ahead.push([d, i, j]);
      }
      ahead.sort((a, b) => a[0] - b[0]); for (const [, i, j] of ahead) if (P.ask(i, j) < 0) break;
      P.prune((i, j) => !this.chunks.has(this.key(i, j)) && Math.max(0, Math.hypot((i + .5) * CS - px, (j + .5) * CS - pz) - CS * .71) < far + CS);
    }
    _push.set(px, 0, pz); this.meadow.update(px, pz, _push);
    return want.length - built;
  }
  clear() { for (const ch of this.chunks.values()) { this.collide.removeAll(ch.colliders); ch.dispose(); } this.chunks.clear(); this.meadow.clear(); live.ver++; }
}
// cores (Roy 29.10): one chunk's numbers, for the chunk worker (chunkworker.js; mgr: the sites' reserved yards)
export function chunkData(ci, cj, mgr) { return new Chunk(ci, cj).compute(mgr); }
// the wild's tree and bush shapes and their swaying material, for the planted trees in towns and farms (citykit.js).
// Roy 06.11: every species of the tree kit (treekit.js TREE_KIT) is in veg too; tall(kind) says which take tallMat (the
// poplar and the landmarks bend as a whole), kinds lists every tree kind with its two shapes (kind, kind + '2').
// The master-village mockups and anything else can plant them through citykit.js buildTrees.
export function vegKit() {
  return { veg: vegGeometry(), treeMat: treeMaterial(), natMat: natMaterial(), tallMat: tallMaterial(), solid: SOLID, tall: (k) => AYK.has(k.replace(/2$/, '')),
    kinds: [...new Set([...TREES, ...SWAY, ...Object.keys(TALL_KIND)])].filter((k) => VEG[k]) };
}
export { TREE_KIT };
// Roy 06.11 world upgrade (js/wvu/olive.js): the vegetation part makers, so new trees are built from the same parts and surfaces
// Roy 07.11 world upgrade: hooks js/wvu/ sets when its flag is on (made(chunk): after a chunk's terrain mesh is made)
export const chunkHooks = { made: null, planted: null };
export const vegParts = () => ({ T, part, limb, leaf, clump, trunk, roots, merge, mergeY, ico, octa, deg, K_LEAF, K_BARK });
