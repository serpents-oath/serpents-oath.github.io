// World visual upgrade, trees #T01 "Young Olive" and #T02 "Ancient Olive" (Roy 06.11 brief, section 4; trees sheet 01,
// concepts 1 and 2). Built from the tree kit's own parts (chunks.js vegParts(): the same bark tubes, knuckles, root flares
// and leaf masses, and the vegetation shader that paints leaf-sized flecks and bark grooves on them, with the wind's
// sway), but grown as a real branching skeleton instead of a fixed set of clumps:
//   trunk     wrung, leaning, knotted; the ancient one a hollow bole of several stems with burls and a swollen foot
//   branches  recursive: scaffold limbs -> secondary limbs -> twigs, each thinner and shorter, turning upward and outward,
//             so the tree reads in 3D from every side (no billboard, no card facing the camera)
//   crown     small flattened tufts of silver-green leaves at the twig ends (the olive's open, broken crown with sky and
//             branches seen through it); undersides cooler and paler (an olive leaf's silver back), sunlit caps on top
// Collision: one trunk circle (no canopy collision). Geometry is merged once per kind and instanced (citykit.js buildTrees'
// way), with the kit's materials: young -> treeMat (the small trees' sway), ancient -> tallMat (bends as a whole by aY).
import * as THREE from '../three.module.min.js';
import { vegParts, vegKit } from '../chunks.js';
import { rng, asset } from './kit.js';

const SILVER = ['#43523d', '#5a6c4e', '#718566', '#8a9d7c', '#a2b293'];
const GEO = {};
// grow one limb from p along direction dir: len, radius r0..r1, depth left; tips collect the twig ends
function grow(H, P, R, p, dir, len, r0, depth, tips, bark, o) {
  const { limb, part, ico, K_BARK } = H;
  const segs = depth > 1 ? 3 : 2, pts = [p];
  let d = dir.clone(), q = new THREE.Vector3(...p);
  for (let s = 0; s < segs; s++) {
    d.add(new THREE.Vector3((R() - .5) * .5, (R() - .2) * .25 + o.up, (R() - .5) * .5)).normalize();
    q = q.clone().addScaledVector(d, len / segs); pts.push([q.x, q.y, q.z]);
  }
  for (let s = 0; s < segs; s++) {
    const a = r0 * (1 - s / segs * .45), b = r0 * (1 - (s + 1) / segs * .45);
    P.push(limb(pts[s], pts[s + 1], a, b, bark, depth > 1 ? 6 : 4));
    if (depth > 1 && s < segs - 1) P.push(part(ico(b * 1.25, 0), bark, { x: pts[s + 1][0], y: pts[s + 1][1], z: pts[s + 1][2], lump: .5, shade: .6, k: K_BARK }));
  }
  const end = pts[segs];
  if (depth <= 0) { tips.push(end); return; }
  const n = depth >= 2 ? 3 : 2 + (R() < .5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const nd = d.clone().multiplyScalar(.75).addScaledVector(side, .7 + R() * .3).normalize();
    grow(H, P, R, end, nd, len * (.6 + R() * .15), r0 * .55, depth - 1, tips, bark, o);
  }
  if (depth === 1) tips.push(end);
}
function crown(H, P, R, tips, o) {
  const { leaf } = H;
  for (const t of tips) {
    const n = o.tufts;
    for (let k = 0; k < n; k++) {
      const r = o.tuft * (.7 + R() * .6), x = t[0] + (R() - .5) * o.spread, y = t[1] + (R() - .3) * o.spread * .6, z = t[2] + (R() - .5) * o.spread;
      const c = y > o.capY ? SILVER[2 + Math.floor(R() * 2)] : SILVER[1 + Math.floor(R() * 2)];
      P.push(leaf(r, 0, c, { x, y, z, sy: .5 + R() * .15, ry: R() * 3, lump: .4, band: o.band }));
      if (R() < .2) P.push(leaf(r * .45, 0, SILVER[3], { x: x + (R() - .5) * r, y: y + r * .45, z: z + (R() - .5) * r, sy: .6, band: o.band })); // a sunlit cap
      if (R() < .4) P.push(leaf(r * .6, 0, SILVER[0], { x: x * .97, y: y - r * .5, z: z * .97, sy: .45, band: o.band })); // the cool, silver-backed underside
    }
  }
}
// kind: 'young' (T01, ~3.4 m) or 'ancient' (T02, ~6 m tall, ~7.5 m across)
export function oliveGeometry(kind = 'young', v = 0) {
  const key = kind + v; if (GEO[key]) return GEO[key];
  const H = vegParts(), { part, ico, trunk, roots, merge, mergeY, K_BARK } = H, R = rng(kind === 'young' ? 2101 + v * 7 : 2201 + v * 11), P = [], tips = [];
  const bark = '#5f5141', bark2 = '#7a6a57', bark3 = '#43382d';
  if (kind === 'young') {
    trunk(P, [[0, 0, 0], [.12, .55, .05], [-.02, 1.05, .12], [.1, 1.35, .04]], [.17, .14, .11, .09], bark, 6, 1.25);
    P.push(part(ico(.26, 0), bark, { y: .1, sy: .45, lump: .5, shade: .6, k: K_BARK }));
    roots(P, 4, .09, .45, bark3, R);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .4; grow(H, P, R, [.1, 1.35, .04], new THREE.Vector3(Math.cos(a) * .8, 1, Math.sin(a) * .8).normalize(), .8, .075, 2, tips, bark2, { up: .12 }); }
    crown(H, P, R, tips, { tufts: 2, tuft: .25, spread: .6, capY: 2.6, band: [1.4, 3.3, .15] }); // (two tufts a tip: 2.3k tris, the world's commonest tree)
    return (GEO[key] = mergeY(P));
  }
  // ancient: a hollow bole of four wrung stems round a dark heart, burls, a swollen foot, wide low scaffold limbs
  roots(P, 8, .32, 1.6, bark3, R, 5);
  P.push(part(ico(.85, 1), bark, { y: .22, sy: .5, lump: .45, shade: .6, k: K_BARK }));
  const tops = [];
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + R() * .4, tw = .9 + R() * .4, pts = [];
    for (let k = 0; k < 5; k++) { const t = k / 4, aa = a + t * tw; pts.push([Math.cos(aa) * (.45 + t * 1.1), t * (2.1 + R() * .4), Math.sin(aa) * (.45 + t * 1.1)]); }
    trunk(P, pts, [.42, .36, .29, .23, .18], i % 2 ? bark : bark2, 7, 1.3); tops.push([pts[4], a]);
  }
  P.push(part(new THREE.SphereGeometry(.5, 8, 6), '#140e0a', { y: .8, sx: .85, sy: 1.5, sz: .85, k: K_BARK }));
  for (let i = 0; i < 7; i++) { const a = i * 2.2 + R(); P.push(part(ico(.18 + R() * .1, 0), i % 2 ? bark3 : bark2, { x: Math.cos(a) * .7, y: .6 + i * .28, z: Math.sin(a) * .7, lump: .6, shade: .6, k: K_BARK, sy: 1.3 })); }
  for (const [p, a] of tops) grow(H, P, R, p, new THREE.Vector3(Math.cos(a), .9, Math.sin(a)).normalize(), 1.45, .17, 2, tips, bark2, { up: .1 });
  crown(H, P, R, tips, { tufts: 4, tuft: .3, spread: .9, capY: 5.2, band: [2.6, 6.6, .15] });
  return (GEO[key] = mergeY(P));
}
// a planted olive (or several): list [{x, y, z, ry, s}] in local space -> asset with an instanced mesh per kind
export function makeOlive(kind = 'young', list = [{ x: 0, y: 0, z: 0 }]) {
  const geo = oliveGeometry(kind), { treeMat, tallMat } = vegKit(), mat = kind === 'young' ? treeMat : tallMat;
  const im = new THREE.InstancedMesh(geo, mat, list.length), M = new THREE.Matrix4(), C = new THREE.Color(1, 1, 1);
  list.forEach((t, i) => { const s = t.s ?? 1; M.compose(new THREE.Vector3(t.x, (t.y ?? 0) - .02, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.ry ?? 0, 0)), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, M); im.setColorAt(i, C); });
  im.customDepthMaterial = mat.userData.depth; im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere();
  const root = new THREE.Group(); root.add(im);
  geo.computeBoundingBox(); const bb = geo.boundingBox, solid = kind === 'young' ? .2 : .95;
  return asset(kind === 'young' ? 'T01_young_olive' : 'T02_ancient_olive', root, {
    colliders: list.map((t) => ({ type: 'circle', x: t.x, z: t.z, r: solid * (t.s ?? 1), kind: 'olive' })),
    meta: { height: +(bb.max.y).toFixed(2), footprint: [+(bb.max.x - bb.min.x).toFixed(2), +(bb.max.z - bb.min.z).toFixed(2)], trunkR: solid, sourceConcept: kind === 'young' ? 'trees #1 Young Olive' : 'trees #2 Ancient Olive' },
  });
}
