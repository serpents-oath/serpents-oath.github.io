// World visual upgrade, the trees (Roy 06.11 brief, section 4; trees sheet 01, concepts 1-50). Every concept is grown
// here from the tree kit's own parts (chunks.js vegParts(): bark tubes with knuckles, root flares, layered leaf masses,
// and the vegetation shader that paints leaf flecks and bark grooves and sways the crown) by one of seven growth plans:
//   broad     a branching skeleton (scaffold limbs -> limbs -> twigs) with leaf masses or small tufts at the twig ends:
//             olives, oaks, planes, figs, laurels, fruit trees, myrtle, blossoms, the mythic gold and silver trees
//   conifer   a straight trunk under tiers of drooping needle pads (fir, dark pine, juniper, snow pine), or flat plates
//             held out on bare limbs (cedar)
//   column    stacked leaf masses on a spindle (cypresses, poplars), one or several stems
//   umbrella  a bending trunk forking into limbs that hold a flat roof of needle pads (stone pine, windswept pine,
//             acacia, the cliff tree on its rock)
//   palm      a ringed curving stem with arching feather fronds and date bunches, or stiff fan leaves
//   weeping   a short trunk, a dome, and long hanging strands round the rim (willows)
//   bare      the skeleton alone (dead, thorn in flower, burnt with embers)
// Each species is a plain table (SPECIES), two shapes each (v 0 and 1). Geometry: merged once per species and shape,
// keeps each vertex's height (aY) so it can bend with either sway material; instanced by the world (one draw a kind).
// Integration (installTrees): the world's own kinds (chunks.js VEG: olive, cypress, oak, ...) take the matching concept,
// scaled to the old shape's height so trunks, colliders and room round each tree stay where they were; some concepts
// are local cousins of a kind (a fruit tree is a lemon, an orange, a pomegranate, ...; a pine on the rocks a juniper;
// a twisted tree in the dark lands a Hades cypress) chosen per instance by biome and a hash of the spot. Nothing moves:
// same positions, same colliders, same kinds. The tall oak the Hamadryad wears (grandoak) and the sapling stay.
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { vegParts, vegKit, chunkHooks, STEP, RES } from '../chunks.js';
import { rng, asset } from './kit.js';
import { oliveGeometry } from './olive.js';

const V3 = THREE.Vector3, K_SNOW = 3, K_STONE = 4, TAU = Math.PI * 2;
let H = null;
const parts = () => (H ||= vegParts());

// ------------------------------------------------------------------ growth helpers
// one limb from p along dir: segs bending by o.up (upward pull) and o.droop; children at the end; tips collect twig ends
function grow(P, R, p, dir, len, r0, depth, tips, bark, o) {
  const { limb, part, ico, K_BARK } = parts();
  const segs = depth > 1 ? 3 : 2, pts = [p];
  let d = dir.clone(), q = new V3(...p);
  for (let s = 0; s < segs; s++) {
    d.add(new V3((R() - .5) * (o.wig ?? .5), (R() - .2) * .25 + (o.up ?? .1) - (o.droop ?? 0) * (s + 1) / segs, (R() - .5) * (o.wig ?? .5))).normalize();
    q = q.clone().addScaledVector(d, len / segs); pts.push([q.x, q.y, q.z]);
  }
  for (let s = 0; s < segs; s++) {
    const a = r0 * (1 - s / segs * .45), b = r0 * (1 - (s + 1) / segs * .45);
    P.push(limb(pts[s], pts[s + 1], a, b, bark, depth > 1 ? 6 : 4));
    if (depth > 1 && s < segs - 1) P.push(part(ico(b * 1.25, 0), bark, { x: pts[s + 1][0], y: pts[s + 1][1], z: pts[s + 1][2], lump: .5, shade: .6, k: K_BARK }));
  }
  const end = pts[segs];
  if (depth <= 0) { tips.push(end); return; }
  const n = o.kids ? o.kids(depth, R) : depth >= 2 ? 2 + (R() < .4 ? 1 : 0) : 2 + (R() < .35 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, side = new V3(Math.cos(a), 0, Math.sin(a));
    const nd = d.clone().multiplyScalar(o.keep ?? .75).addScaledVector(side, (o.splay ?? .7) + R() * .3).normalize();
    grow(P, R, end, nd, len * (.6 + R() * .15), r0 * .55, depth - 1, tips, bark, o);
  }
  if (depth === 1 && (o.tipMid ?? true)) tips.push(end);
}
// a stem through pts (radii taper), knotted
function stem(P, pts, r0, r1, bark, knot = 1.2, seg = 7) { parts().trunk(P, pts, pts.map((_, i) => r0 + (r1 - r0) * i / (pts.length - 1)), bark, seg, knot); }
// a wandering path from p0 upward: n points, height h, lean (x, z per metre), wobble, twist (spiral radius)
function path(R, p0, h, n, lean = [0, 0], wob = .1, twist = 0) {
  const pts = []; let ph = R() * TAU;
  for (let i = 0; i <= n; i++) { const t = i / n, y = p0[1] + h * t; ph += 1.3; pts.push([p0[0] + lean[0] * h * t * t + (i && i < n ? (R() - .5) * wob : 0) + Math.cos(ph) * twist * Math.sin(t * Math.PI), y, p0[2] + lean[1] * h * t * t + (i && i < n ? (R() - .5) * wob : 0) + Math.sin(ph) * twist * Math.sin(t * Math.PI)]); }
  return pts;
}
// palette helpers: C = [shadow, body, light, fleck]
const lerpC = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
// one layered leaf mass, cheap: a lumpy round body (8 x 5 sphere), a shadowed lobe under it, a sunlit cap, a fleck
// (about 130 triangles; the vegetation shader paints the leaves on it)
function mass(P, R, x, y, z, r, C, band, sy = .8, fleck = true) {
  const { part, ico } = parts(), L = { shade: .38, round: true, k: 1, band };
  { const a = R() * TAU; P.push(part(ico(r * .62, 0), C[0], { ...L, lump: .32, x: x + Math.cos(a) * r * .55, y: y - r * .42 * sy, z: z + Math.sin(a) * r * .55, sx: 1.25, sy: .7, sz: 1.25 })); }
  P.push(part(new THREE.SphereGeometry(r, 8, 5), C[1], { ...L, lump: .22, x, y, z, sy }));
  P.push(part(ico(r * .58, 0), C[2], { ...L, lump: .32, x: x + (R() - .5) * r * .3, y: y + r * .55 * sy, z: z + (R() - .5) * r * .3, sy: .62 }));
  if (fleck) P.push(part(ico(r * .26, 0), C[3], { ...L, lump: .32, x: x + (R() - .5) * r * .7, y: y + r * .78 * sy, z: z + (R() - .5) * r * .7, sy: .7 }));
}
// leaf masses at the tips: 'clump' (layered masses: oaks, planes, figs) or 'tuft' (small flat tufts: olives, myrtle)
function foliage(P, R, tips, o) {
  const { leaf } = parts(), C = o.C, band = o.band;
  for (const t of tips) {
    if (o.crown === 'clump') {
      const r = o.r * (.75 + R() * .5);
      mass(P, R, t[0] + (R() - .5) * o.r * .5, t[1] + (R() - .3) * o.r * .4, t[2] + (R() - .5) * o.r * .5, r, R() < .5 || !o.C2 ? C : o.C2, band, o.sy ?? .78, o.fleck ?? true);
      continue;
    }
    for (let k = 0; k < o.n; k++) {
      const r = o.r * (.7 + R() * .6), x = t[0] + (R() - .5) * o.spread, y = t[1] + (R() - .3) * o.spread * .6, z = t[2] + (R() - .5) * o.spread;
      P.push(leaf(r, -1, C[1 + Math.floor(R() * 2)], { x, y, z, sy: o.sy ?? .55, ry: R() * 3, lump: .4, band }));
      if (R() < .3) P.push(leaf(r * .45, -1, C[3], { x: x + (R() - .5) * r, y: y + r * .45, z: z + (R() - .5) * r, sy: .6, band }));
      if (R() < .3) P.push(leaf(r * .6, -1, C[0], { x: x * .97, y: y - r * .5, z: z * .97, sy: .45, band }));
    }
  }
}
// small round things in the crown (fruit, blossom, berries, embers): n of them near the tips, on the outside
function dots(P, R, tips, n, r, colors, o = {}) {
  const { part, ico, octa } = parts();
  for (let i = 0; i < n && tips.length; i++) {
    const t = tips[Math.floor(R() * tips.length)], a = R() * TAU, d = (o.out ?? .45) * (.6 + R() * .6);
    const x = t[0] + Math.cos(a) * d, z = t[2] + Math.sin(a) * d, y = t[1] + (o.dy ?? -.15) + (R() - .5) * (o.jy ?? .5);
    const c = colors[Math.floor(R() * colors.length)], rr = r * (.8 + R() * .4);
    P.push(part(o.oct ? octa(rr) : ico(rr, 0), c, { x, y, z, sy: o.sy ?? 1, k: o.k ?? 0, shade: o.shade ?? .5 }));
    if (o.stalk) P.push(part(new THREE.CylinderGeometry(.01, .01, .1, 3), '#4a3a26', { x, y: y + rr + .04, z }));
  }
}

// ------------------------------------------------------------------ the seven growth plans
function broad(s, v, R) {
  const { roots, part, ico } = parts(), P = [], tips = [], bark = s.bark ?? '#5a4a3a', bark2 = s.bark2 ?? bark;
  if (s.roots) roots(P, s.roots, s.r * .9, s.r * 2.6, bark2, R, 4);
  const tops = [], ns = s.stems ?? 1;
  for (let i = 0; i < ns; i++) {
    const a = i / ns * TAU + R() * .5, off = ns > 1 ? s.r * .9 : 0, lean = s.lean ? [s.lean * Math.cos(a + (v ? 1 : 0)), s.lean * Math.sin(a + (v ? 1 : 0))] : [0, 0];
    const h = s.th * (ns > 1 ? .8 + R() * .3 : 1) * (v ? .92 : 1), rr = ns > 1 ? s.r * .62 : s.r;
    const pts = path(R, [Math.cos(a) * off, 0, Math.sin(a) * off], h, 4, ns > 1 ? [Math.cos(a) * .18 + lean[0], Math.sin(a) * .18 + lean[1]] : lean, s.wob ?? .12, s.twist ?? 0);
    stem(P, pts, rr, rr * .6, i % 2 ? bark2 : bark, s.knot ?? 1.25); tops.push([pts[pts.length - 1], a]);
  }
  if (s.hollow) P.push(part(new THREE.SphereGeometry(s.r * .55, 7, 5), '#140e0a', { y: s.th * .3, sx: .8, sy: 1.5, sz: .8, k: 2 }));
  if (s.burls) for (let i = 0; i < s.burls; i++) { const a = i * 2.3 + R(); P.push(part(ico(s.r * (.3 + R() * .2), 0), bark2, { x: Math.cos(a) * s.r * .85, y: .3 + R() * s.th * .7, z: Math.sin(a) * s.r * .85, lump: .6, shade: .6, k: 2 })); }
  const nl = s.limbs ?? 3;
  for (const [p, a0] of tops) for (let i = 0; i < Math.ceil(nl / ns); i++) {
    const a = a0 + i / Math.ceil(nl / ns) * TAU + R() * .6;
    grow(P, R, p, new V3(Math.cos(a) * (s.out ?? .8), 1, Math.sin(a) * (s.out ?? .8)).normalize(), s.len, s.r * .45, s.depth ?? 1, tips, bark2, s.g ?? {});
  }
  foliage(P, R, tips, { ...s.leaf, band: [s.th * .6, s.th + s.len * 2.2, s.leaf.warm ?? .25] });
  return { P, tips };
}
function conifer(s, v, R) {
  const { limb, part, roots, ico } = parts(), P = [], C = s.C, h = s.h * (v ? .9 : 1), bark = s.bark ?? '#4a3a2c', band = [h * .1, h, .15], tips = [];
  const L = { shade: .5, k: 1, band };
  roots(P, 5, s.r * .8, s.r * 2.2, bark, R, 3);
  const lean = s.lean ? [s.lean * (v ? -1 : 1), s.lean * .4] : [0, 0];
  const pts = path(R, [0, 0, 0], h * .96, 5, lean, .05);
  stem(P, pts, s.r, s.r * .25, bark, .9, 6);
  const at = (y) => { const t = Math.min(.999, y / h), i = Math.min(4, Math.floor(t * 5)), f = t * 5 - i, a = pts[i], b = pts[i + 1] || a; return [a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]; };
  const n = s.tiers + (v ? 1 : 0), span = h * .97 - s.base * h, th = span / n;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = s.base * h + span * t, W = s.W * Math.pow(1 - t, s.taper ?? 1) + .3, [cx, cz] = at(y), k = s.pads;
    if (s.plate) { // the cedar: flat shelves held out on bare limbs
      for (let j = 0; j < k; j++) {
        const a = j / k * TAU + i * 1.9 + R() * .6, d = W * (.55 + R() * .25), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, r = W * (.3 + R() * .1);
        P.push(limb([cx, y - .2, cz], [x, y, z], s.r * .3 * (1 - t) + .03, .04, bark, 4));
        P.push(part(new THREE.CylinderGeometry(r, r * 1.12, .26, 8), C[j % 2], { ...L, x, y, z, lump: .3, flat: true, seed: i * 9 + j }));
        P.push(part(new THREE.CylinderGeometry(r * .7, r * .8, .2, 7), C[2], { ...L, x: x + (R() - .5) * .3, y: y + .22, z: z + (R() - .5) * .3, lump: .3, flat: true, seed: i * 7 + j }));
        if (s.snow) P.push(part(new THREE.CylinderGeometry(r * .6, r * .7, .1, 7), '#eef3f8', { x, y: y + .3, z, lump: .3, flat: true, k: K_SNOW }));
        tips.push([x, y, z]);
      }
      continue;
    }
    // a fir's tier: a drooping skirt of needles (an open cone with a ragged rim, dark beneath), a lighter cap over its
    // upper half, a few drooping branch tips beyond the rim; tiers overlap a little so the trunk shows only at the foot
    const ht = th * (s.drop ?? 1.45);
    P.push(part(new THREE.ConeGeometry(W, ht, 10, 2, true), C[0], { ...L, x: cx, y: y + ht * .5, z: cz, lump: .4, seed: i * 13 + v }));
    P.push(part(new THREE.ConeGeometry(W * .72, ht * .62, 9, 1), C[1], { ...L, x: cx, y: y + ht * .62, z: cz, lump: .35, seed: i * 5 + v + 3 }));
    P.push(part(new THREE.ConeGeometry(W * .4, ht * .4, 7, 1), C[2], { ...L, x: cx + (R() - .5) * .2, y: y + ht * .8, z: cz + (R() - .5) * .2, lump: .3, seed: i * 3 + v + 7 }));
    for (let j = 0; j < k; j++) {
      const a = j / k * TAU + i * 1.7 + R() * .5, d = W * .95, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      P.push(part(ico(W * .2 + .06, 0), C[j % 2], { ...L, x, y: y + ht * .02, z, sx: 1.5, sy: .4, sz: .9, ry: -a, lump: .35 }));
      tips.push([x, y, z]);
    }
    if (s.snow) { P.push(part(new THREE.ConeGeometry(W * .8, ht * .5, 10, 1, true), '#e8eef4', { x: cx, y: y + ht * .68, z: cz, lump: .45, k: K_SNOW, shade: .4, seed: i * 17 }));
      for (let j = 0; j < 3; j++) { const a = j * 2.1 + i; P.push(part(ico(W * .22, 0), '#f2f6fa', { x: cx + Math.cos(a) * W * .7, y: y + ht * .22, z: cz + Math.sin(a) * W * .7, sx: 1.4, sy: .3, sz: 1.2, k: K_SNOW, shade: .4 })); } }
  }
  P.push(part(new THREE.ConeGeometry(.3 + s.W * .05, th * 1.6, 7), C[2], { ...L, x: pts[5][0], y: h * .97, z: pts[5][2] }));
  if (s.snow) P.push(part(ico(.22, 0), '#f4f8fb', { x: pts[5][0], y: h * 1.03, z: pts[5][2], sy: 1.4, k: K_SNOW }));
  if (s.berries) dots(P, R, tips, s.berries, .07, ['#3a4a8a', '#5a6aa8', '#2a3466'], { out: .25, dy: .05 });
  if (s.cones) dots(P, R, tips, s.cones, .09, ['#6a4a2a', '#5a3e24'], { out: .2, dy: -.15, sy: 1.4 });
  return { P, tips };
}
function column(s, v, R) {
  const { leaf, part, limb, roots } = parts(), P = [], tips = [], bark = s.bark ?? '#5b4632';
  const stems = s.stems ? s.stems + (v ? 1 : 0) : 1;
  roots(P, stems > 1 ? 6 : 4, s.r * .8, s.r * 2.2, bark, R, 3);
  for (let m = 0; m < stems; m++) {
    const a = m * 2.4 + R(), off = stems > 1 ? s.W * .5 : 0, x0 = Math.cos(a) * off, z0 = Math.sin(a) * off;
    const h = s.h * (m ? .72 + R() * .2 : 1) * (v && !s.stems ? .9 : 1), W = s.W * (m ? .8 : 1), C = s.C[m % s.C.length], band = [h * .05, h, .2];
    const lean = s.lean ? [s.lean * (v ? -.6 : 1), s.lean * .5] : [0, 0];
    P.push(limb([x0, 0, z0], [x0 + lean[0] * h * .4, h * .45, z0 + lean[1] * h * .4], s.r * (m ? .8 : 1), s.r * .55, bark, 6));
    const n = s.n ?? 7;
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, y = s.base * h + (h - s.base * h) * t, f = Math.pow(Math.sin(Math.min(1, t * (s.belly ?? 1.25)) * Math.PI * .5 + .0), .5) * (1 - Math.pow(t, s.tip ?? 2.2)), r = W * Math.max(.18, f);
      const x = x0 + lean[0] * y * t, z = z0 + lean[1] * y * t;
      P.push(leaf(r, r > .9 ? 1 : -1, C[1], { x, y, z, sy: (h - s.base * h) / n / r * .95, sx: 1, sz: 1, band }));
      for (let j = 0; j < (s.lobes ?? 3); j++) { const b = j / 3 * TAU + i * 1.1 + R(), d = r * .55; P.push(leaf(r * .55, -1, j ? C[2] : C[0], { x: x + Math.cos(b) * d, y: y + (R() - .5) * r * .4, z: z + Math.sin(b) * d, sy: 1.3, band })); }
      tips.push([x + r * .6, y, z]); tips.push([x - r * .6, y, z + r * .3]);
      if (s.snow && i % 2 === 0) P.push(part(new THREE.IcosahedronGeometry(r * .7, 0), '#eef3f8', { x, y: y + r * .45, z, sx: 1.1, sy: .3, sz: 1.1, k: K_SNOW, shade: .4 }));
    }
    P.push(leaf(W * .22, 0, C[3], { x: x0 + lean[0] * h, y: h * 1.01, z: z0 + lean[1] * h, sy: 2, band }));
  }
  if (s.glow) dots(P, R, tips, s.glow, .09, s.glowC, { out: .15, dy: 0, oct: true });
  if (s.flecks) dots(P, R, tips, s.flecks, .1, s.fleckC, { out: .1, dy: 0, k: 1 });
  return { P, tips };
}
function umbrella(s, v, R) {
  const { leaf, limb, roots, part, ico } = parts(), P = [], tips = [], bark = s.bark ?? '#6a4a34', C = s.C, h = s.h * (v ? .92 : 1), band = [h * .6, h * 1.08, .2];
  roots(P, 5, s.r * .8, s.r * 2.5, bark, R, 3);
  const side = s.wind ? (v ? -1 : 1) : 0;
  const lean = [s.lean ?? .05 + side * .25, (R() - .5) * .1];
  const pts = path(R, [0, 0, 0], h * .62, 4, lean, .2, s.twist ?? .1);
  stem(P, pts, s.r, s.r * .7, bark, 1.2, 7);
  const top = pts[pts.length - 1], nf = s.forks + (v ? 1 : 0);
  for (let i = 0; i < nf; i++) {
    const a = i / nf * TAU + R() * .7, reach = s.W * (.55 + R() * .45) * (s.wind ? (Math.cos(a) * side > 0 ? 1.25 : .55) : 1);
    const dx = Math.cos(a) * reach + side * s.W * .35, dz = Math.sin(a) * reach, y1 = h * (.86 + R() * .1);
    const mid = [top[0] + dx * .45, (top[1] + y1) / 2 + .2, top[2] + dz * .45], end = [top[0] + dx, y1, top[2] + dz];
    P.push(limb(top, mid, s.r * .55, s.r * .38, bark, 6)); P.push(part(ico(s.r * .45, 0), bark, { x: mid[0], y: mid[1], z: mid[2], lump: .5, shade: .6, k: 2 }));
    P.push(limb(mid, end, s.r * .38, s.r * .18, bark, 5));
    // the roof: flat needle pads round the limb's end, sunlit on top, dark beneath
    const pads = s.pads ?? 4;
    for (let k = 0; k < pads; k++) {
      const b = R() * TAU, d = s.pad * (k ? .6 + R() * .5 : 0), x = end[0] + Math.cos(b) * d, z = end[2] + Math.sin(b) * d, y = end[1] + .15 + (R() - .5) * .25, r = s.pad * (.75 + R() * .4);
      const Lf = { shade: .38, round: true, k: 1, band, lump: .3 };
      P.push(part(new THREE.SphereGeometry(r, 8, 4), C[1], { ...Lf, x, y, z, sx: 1.2, sy: .3, sz: 1.2, ry: b }));
      P.push(part(ico(r * .8, 0), C[0], { ...Lf, x, y: y - r * .2, z, sx: 1.2, sy: .25, sz: 1.2 }));
      P.push(part(ico(r * .55, 0), C[2], { ...Lf, x: x + (R() - .5) * r * .3, y: y + r * .2, z: z + (R() - .5) * r * .3, sx: 1.2, sy: .25, sz: 1.2 }));
      if (R() < .5) P.push(part(ico(r * .25, 0), C[3], { ...Lf, x: x + (R() - .5) * r * .6, y: y + r * .28, z: z + (R() - .5) * r * .6, sy: .4 }));
      tips.push([x, y, z]);
    }
  }
  if (s.rock) { // the cliff tree's own outcrop, its roots gripping it
    P.push(part(ico(1.5, 1), '#8a8276', { y: -.1, sx: 1.3, sy: .55, sz: 1.1, lump: .25, shade: .8, k: K_STONE }));
    P.push(part(ico(.9, 0), '#9c9486', { x: 1.2, y: -.05, z: .5, sy: .6, shade: .8, k: K_STONE })); P.push(part(ico(.7, 0), '#7c756a', { x: -1.1, y: -.1, z: -.6, sy: .6, shade: .8, k: K_STONE }));
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + .3; P.push(limb([0, .55, 0], [Math.cos(a) * 1.5, -.05, Math.sin(a) * 1.4], s.r * .5, s.r * .2, bark, 4)); }
  }
  if (s.cones) dots(P, R, tips, s.cones, .12, ['#6a4a2a', '#7a5a34'], { out: .5, dy: -.25 });
  return { P, tips };
}
function palm(s, v, R) {
  const { leaf, limb, part, roots } = parts(), P = [], tips = [], h = s.h * (v ? .88 : 1), bark = s.bark ?? '#8a7458', C = s.C, band = [h * .7, h * 1.15, .25];
  roots(P, 6, s.r, s.r * 2, bark, R, 3);
  const bend = (v ? -1 : 1) * (s.bend ?? .12), n = s.fan ? 4 : 7, pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([bend * h * t * t, h * t, bend * .3 * h * t * t]); }
  for (let i = 0; i < n; i++) {
    const r0 = s.r * (1 - i / n * .25), r1 = s.r * (1 - (i + 1) / n * .25);
    P.push(limb(pts[i], pts[i + 1], r0, r1, i % 2 ? bark : lerpC(bark, '#000000', .12), 7));
    P.push(part(new THREE.CylinderGeometry(r1 * 1.18, r1 * 1.18, .12, 7), lerpC(bark, '#000000', .25), { x: pts[i + 1][0], y: pts[i + 1][1] - .05, z: pts[i + 1][2], k: 2 })); // the leaf-scar rings
  }
  const top = pts[n];
  if (s.fan) { // stiff fans on short stalks, upright and out; a shaggy skirt of dead fans under them
    P.push(part(new THREE.SphereGeometry(s.r * 1.6, 7, 5), '#7a5a3a', { x: top[0], y: top[1] - .3, z: top[2], sy: 1.4, lump: .4, k: 2 }));
    const nf = 13;
    for (let i = 0; i < nf; i++) {
      const a = i / nf * TAU + R() * .3, el = .2 + (i % 3) * .35, L = s.frond * (.85 + R() * .3), dx = Math.cos(a) * Math.cos(el), dz = Math.sin(a) * Math.cos(el), dy = Math.sin(el);
      const st = [top[0] + dx * L * .45, top[1] + dy * L * .45, top[2] + dz * L * .45];
      P.push(limb(top, st, .05, .035, '#6a7a3a', 3, 1));
      const g = new THREE.CircleGeometry(L * .55, 9, -1.2, 2.4); g.rotateX(-Math.PI / 2); g.rotateY(-a + Math.PI / 2); g.rotateZ(0);
      P.push(part(g, C[i % 3], { x: st[0], y: st[1] + .02, z: st[2], rx: dz * (.6 - el), rz: -dx * (.6 - el), k: 1, shade: .8, seed: i }));
      tips.push([st[0] + dx * L * .4, st[1], st[2] + dz * L * .4]);
    }
  } else { // feather fronds: an arching midrib with leaflet pairs
    const nf = 12;
    for (let i = 0; i < nf; i++) {
      const a = i / nf * TAU + R() * .3, el = i % 2 ? .55 : .15, L = s.frond * (.8 + R() * .35);
      let p = top.slice(), d = new V3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      for (let k = 0; k < 4; k++) {
        const q = [p[0] + d.x * L / 4, p[1] + d.y * L / 4, p[2] + d.z * L / 4], w = L * .17 * (1 - k * .2);
        P.push(limb(p, q, .035, .025, '#7a8a40', 3, 1));
        const sx = new V3(-d.z, 0, d.x).normalize();
        for (const sd of [-1, 1]) P.push(leaf(w, 0, C[(k + i) % 3], { x: (p[0] + q[0]) / 2 + sx.x * sd * w * .55, y: (p[1] + q[1]) / 2 - w * .2, z: (p[2] + q[2]) / 2 + sx.z * sd * w * .55, sx: 1.4, sy: .18, sz: .7, ry: -a, rz: sd * .35, band }));
        d.y -= .34; d.normalize(); p = q;
      }
      tips.push(p);
    }
    if (s.dates) for (let i = 0; i < 4; i++) { const a = i * 1.57 + .4; for (let k = 0; k < 6; k++) P.push(part(new THREE.IcosahedronGeometry(.1, 0), k % 2 ? '#c87a2a' : '#a85a1e', { x: top[0] + Math.cos(a) * (.35 + R() * .15), y: top[1] - .4 - k * .09, z: top[2] + Math.sin(a) * (.35 + R() * .15), sy: 1.3 })); }
  }
  return { P, tips };
}
function weeping(s, v, R) {
  const { leaf, roots } = parts(), P = [], tips = [], bark = s.bark ?? '#5a4a3a', C = s.C;
  roots(P, s.roots ?? 6, s.r * .85, s.r * 2.6, bark, R, 4);
  const pts = path(R, [0, 0, 0], s.th, 3, [.06 * (v ? -1 : 1), .03], .15, .1);
  stem(P, pts, s.r, s.r * .65, bark, 1.3);
  const top = pts[3], band = [s.th * .4, s.th + s.W * .9, .2];
  for (let i = 0; i < 4 + v; i++) { const a = i / (4 + v) * TAU + R(); grow(P, R, top, new V3(Math.cos(a) * 1.1, .8, Math.sin(a) * 1.1).normalize(), s.W * .55, s.r * .5, 1, tips, bark, { up: .05, droop: .1 }); }
  for (const t of tips) mass(P, R, t[0], t[1] + .2, t[2], s.W * .32, C, band, .7, false);
  // the hanging strands, ringing the dome and hanging past it nearly to the ground
  const ns = s.strands;
  for (let i = 0; i < ns; i++) {
    const a = i / ns * TAU + R() * .2, rim = s.W * (.75 + R() * .35), L = (s.th + s.W * .3) * (s.hang ?? .75) * (.65 + R() * .45);
    const x = Math.cos(a) * rim + top[0], z = Math.sin(a) * rim + top[2], y0 = s.th + s.W * .25 - rim * .25;
    P.push(leaf(.26, -1, C[i % 3 === 0 ? 2 : 1], { x, y: y0 - L / 2, z, sx: 1.5, sy: L / .52, sz: .55, ry: -a + Math.PI / 2, band: [y0 - L, y0, .2] }));
    if (i % 2) P.push(leaf(.2, -1, C[0], { x: x * .88, y: y0 - L * .55, z: z * .88, sx: 1.4, sy: L * .6 / .4, sz: .5, ry: -a + Math.PI / 2 }));
  }
  return { P, tips };
}
function bare(s, v, R) {
  const { roots, part } = parts(), P = [], tips = [], bark = s.bark ?? '#8a8070', bark2 = s.bark2 ?? bark;
  roots(P, 6, s.r * .85, s.r * 2.8, bark2, R, 4);
  const pts = path(R, [0, 0, 0], s.th, 4, [.08 * (v ? -1 : 1), .04], .2, s.twist ?? .15);
  stem(P, pts, s.r, s.r * .55, bark, 1.35);
  if (s.char) P.push(part(new THREE.SphereGeometry(s.r * .5, 6, 5), '#120c0a', { x: 0, y: s.th * .35, z: s.r * .6, sx: .7, sy: 1.8, sz: .5, k: 2 }));
  const top = pts[4], nl = s.limbs + v;
  for (let i = 0; i < nl; i++) { const a = i / nl * TAU + R() * .6; grow(P, R, top, new V3(Math.cos(a) * .9, 1, Math.sin(a) * .9).normalize(), s.len, s.r * .5, s.depth ?? 2, tips, bark2, { up: s.up ?? .12, wig: .7, splay: .8 }); }
  if (s.blossom) dots(P, R, tips, s.blossom, .09, s.blossomC, { out: .15, dy: 0, oct: true, k: 1 });
  if (s.embers) { dots(P, R, tips, s.embers, .07, ['#ff7a28', '#ffb040', '#e04a18'], { out: .05, dy: 0, oct: true });
    for (let i = 0; i < 7; i++) { const a = i * 1.9 + R(); P.push(part(new THREE.OctahedronGeometry(.07 + R() * .05), i % 2 ? '#ff6a20' : '#ffa030', { x: Math.cos(a) * s.r * 1.02, y: .15 + R() * s.th * .6, z: Math.sin(a) * s.r * 1.02, sy: 2.4 })); } }
  return { P, tips };
}
const PLAN = { broad, conifer, column, umbrella, palm, weeping, bare };

// ------------------------------------------------------------------ the species (trees sheet, concepts 1-50)
// palettes [shadow, body, light, fleck]
const OLIVE = ['#43523d', '#5a6c4e', '#718566', '#9aac8a'], SILVER = ['#6f7a76', '#98a6a0', '#c4d0ca', '#eef4f0'], OAK = ['#1f3a20', '#33592b', '#4a7634', '#6c9744'];
const OAK2 = ['#22401f', '#3a6230', '#517f39', '#76a148'], HOLM = ['#17261a', '#253d28', '#365436', '#567352'], PLANE = ['#2c4a1c', '#466e2a', '#64933a', '#93bd56'];
const LAUREL = ['#172e18', '#264622', '#386030', '#5c8a40'], FIG = ['#2a4a1c', '#447028', '#62933a', '#94c058'], FRUIT = ['#1f3c1e', '#2f5626', '#467536', '#6a9a48'];
const PINE = ['#1a3020', '#25422a', '#335636', '#4d7048'], FIR = ['#132a20', '#1c3a2a', '#2a4e36', '#3e6646'], CYP = [['#17301e', '#22422a', '#2e5434', '#46704a'], ['#1b3420', '#28482e', '#345a38', '#4c744c']];
const AUTUMN = ['#7a3a12', '#b0561a', '#d88a2a', '#f2b84a'], GOLD = ['#8a6418', '#c08e22', '#e6b83a', '#fbe27a'], WILLOW = ['#3e5a22', '#5e7e30', '#84a443', '#b0c866'];
const SWAMPW = ['#2e4222', '#46602c', '#5e7a38', '#8a9a52'], ACACIA = ['#34441e', '#4e6028', '#687a34', '#94a250'], HADES = [['#140e1e', '#22162e', '#33204a', '#5a3a8a'], ['#170f22', '#271a36', '#3a2652', '#6a46a0']];
const FROST = [['#4a6a6a', '#7a9a98', '#a8c4c2', '#e8f2f4'], ['#4e6e6c', '#80a09c', '#b0cac6', '#eef6f8']], POPLAR = [['#26401e', '#3c602a', '#5a843a', '#8fb556'], ['#2a4420', '#42662c', '#62883c', '#98b85a']];
const RPOP = [['#3a4a1a', '#5e7a26', '#86a034', '#c4c858'], ['#3e4e1c', '#64802a', '#8ca83a', '#ccd060']];
const fruit = (name, C, fc, n = 22, r = .1, o = {}) => ({ name, plan: 'broad', h: 4.2, th: 1.25, r: .17, len: .95, limbs: 4, bark: o.bark ?? '#5a4636', leaf: { crown: 'clump', C, r: .66, sy: .78 }, extra: (P, R, tips) => dots(P, R, tips, Math.round(n * 1.3), r * 1.5, fc, { out: .8, dy: -.12, jy: .6, stalk: true, ...o.dot }) });
export const SPECIES = {
  T01: { name: 'Young Olive', geo: (v) => oliveGeometry('young', v), h: 3.2 },
  T02: { name: 'Ancient Olive', geo: (v) => oliveGeometry('ancient', v), h: 6 },
  T03: { name: 'Sacred Olive', geo: (v) => oliveGeometry('ancient', v + 2), h: 6, extra: ribbons },
  T04: { name: 'Twisted Olive', plan: 'broad', h: 4.4, th: 1.9, r: .26, twist: .45, wob: .25, len: 1.05, limbs: 3, bark: '#5f5141', bark2: '#7a6a57', burls: 4, roots: 6, leaf: { crown: 'tuft', C: OLIVE, n: 3, r: .24, spread: .6 } },
  T05: { name: 'Slender Cypress', plan: 'column', h: 9, W: .75, r: .16, base: .12, n: 8, C: CYP, tip: 1.8, belly: 1.6 },
  T06: { name: 'Old Cypress', plan: 'column', h: 12, W: 1.15, r: .4, base: .1, n: 8, stems: 2, C: CYP, tip: 2, belly: 1.5, lobes: 4, bark: '#4a3828' },
  T07: { name: 'Coastal Cypress', plan: 'column', h: 8, W: 1.1, r: .28, base: .12, n: 7, lean: .08, C: CYP, tip: 1.4, belly: 1.4, lobes: 4 },
  T08: { name: 'Stone Pine', plan: 'umbrella', h: 9, W: 2.6, r: .32, forks: 5, pad: 1.3, pads: 4, C: PINE, cones: 6, bark: '#7a4e34' },
  T09: { name: 'Dark Pine', plan: 'conifer', h: 9, W: 2.1, r: .26, tiers: 6, pads: 4, base: .2, taper: 1.0, C: PINE, cones: 6 },
  T10: { name: 'Windswept Pine', plan: 'umbrella', h: 7.5, W: 3, r: .28, forks: 4, pad: 1.05, pads: 3, wind: true, twist: .3, C: PINE, bark: '#6a4632' },
  T11: { name: 'Cedar', plan: 'conifer', h: 14, W: 4.6, r: .5, tiers: 5, pads: 5, base: .3, taper: 1.1, plate: true, C: ['#1c3426', '#2a4a34', '#3c6244', '#5a7e5a'], bark: '#5a3e2c', cones: 5 },
  T12: { name: 'Juniper', plan: 'conifer', h: 4.2, W: 1.5, r: .2, tiers: 5, pads: 4, drop: 1.7, base: .12, taper: 1.2, C: ['#1e3426', '#2c4a34', '#3e6046', '#5a7a5c'], berries: 18, bark: '#6a5040', lean: .06 },
  T13: { name: 'Plane Tree', plan: 'broad', h: 9, th: 3.2, r: .42, len: 1.9, limbs: 4, bark: '#b8ae94', bark2: '#9a9078', burls: 3, roots: 6, leaf: { crown: 'clump', C: PLANE, C2: OAK2, r: 1.05 }, extra: barkPatches('#e2dcc6', '#7a7260') },
  T14: { name: 'Giant Plane Tree', plan: 'broad', h: 15, th: 4.2, r: .95, len: 3, limbs: 5, depth: 2, bark: '#b4aa90', bark2: '#988e76', burls: 7, roots: 9, hollow: true, leaf: { crown: 'clump', C: PLANE, C2: OAK2, r: 1.6 }, extra: barkPatches('#e0dac4', '#706852', 14) },
  T15: { name: 'Laurel Tree', plan: 'broad', h: 4.8, th: 1.3, r: .17, stems: 3, len: 1.0, limbs: 5, bark: '#54463a', leaf: { crown: 'clump', C: LAUREL, r: .78, sy: .95, d: 0 } },
  T16: { name: 'Garden Laurel', plan: 'broad', h: 3.6, th: 1.5, r: .13, len: .55, limbs: 4, depth: 1, bark: '#54463a', leaf: { crown: 'clump', C: ['#1a321a', '#2a4c26', '#3d6634', '#629046'], r: .85, sy: .95, d: 1, fleck: false }, extra: planter('#d8d0c0') },
  T17: { name: 'Fig Tree', plan: 'broad', h: 4.2, th: .9, r: .16, stems: 3, len: 1.25, limbs: 6, out: 1.3, bark: '#948e7e', bark2: '#aba595', leaf: { crown: 'clump', C: FIG, r: .72, sy: .65, d: 0 }, extra: (P, R, t) => dots(P, R, t, 12, .08, ['#5c3352', '#7a8a3e', '#4a2a44'], { out: .5 }) },
  T18: { name: 'Ancient Fig', plan: 'broad', h: 7, th: 1.6, r: .3, stems: 4, len: 2.0, limbs: 7, out: 1.4, bark: '#948e7e', bark2: '#a8a292', burls: 5, roots: 10, leaf: { crown: 'clump', C: FIG, r: 1.1, sy: .65 }, extra: (P, R, t) => dots(P, R, t, 18, .09, ['#5c3352', '#7a8a3e'], { out: .7 }) },
  T19: { name: 'Almond Blossom', plan: 'broad', h: 4.2, th: 1.3, r: .15, len: 1.15, limbs: 4, out: 1.1, bark: '#4e3a30', depth: 2, leaf: { crown: 'clump', C: ['#b88a9a', '#e8c4d0', '#f6dce4', '#ffffff'], r: .5, sy: .7, d: 0 }, extra: (P, R, t) => dots(P, R, t, 26, .08, ['#ffffff', '#f6d0de', '#e8a8c0'], { out: .45, dy: 0, oct: true }) },
  T20: { name: 'Pomegranate', ...fruit('Pomegranate', FRUIT, ['#b8261e', '#d0402a', '#9a1c18'], 16, .13) },
  T21: { name: 'Lemon Tree', ...fruit('Lemon Tree', FRUIT, ['#f0d838', '#e6c82a', '#f8e45a'], 24, .09, { dot: { sy: 1.3 } }) },
  T22: { name: 'Orange Tree', ...fruit('Orange Tree', ['#1c381c', '#2a5224', '#3e6e32', '#5e9244'], ['#ee8a1e', '#f49c2a', '#d8701a'], 24, .1) },
  T23: { name: 'Quince Tree', ...fruit('Quince Tree', ['#2a4a20', '#406a2c', '#5a8a3a', '#86b052'], ['#e8c840', '#d8b030', '#c4a838'], 14, .12, { dot: { sy: 1.15 } }) },
  T24: { name: 'Pear Tree', ...fruit('Pear Tree', ['#24441e', '#3a6428', '#548436', '#7eaa4c'], ['#b8c040', '#a8b438', '#cac850'], 16, .1, { dot: { sy: 1.45 } }) },
  T25: { name: 'Apple Tree', ...fruit('Apple Tree', OAK2, ['#c4281e', '#d84a2a', '#a8201a', '#e8c040'], 22, .1) },
  T26: { name: 'Date Palm', plan: 'palm', h: 7.5, r: .24, frond: 3.1, dates: true, C: ['#3e6a2a', '#5a8a36', '#78a644'], bark: '#8a7458' },
  T27: { name: 'Fan Palm', plan: 'palm', h: 4.2, r: .3, frond: 2.6, fan: true, bend: .05, C: ['#4a7a32', '#5e9040', '#3c6a2a'], bark: '#6e5a42' },
  T28: { name: 'Mountain Fir', plan: 'conifer', h: 10, W: 2.3, r: .26, tiers: 7, pads: 4, base: .14, taper: 1.05, C: FIR, cones: 5, bark: '#4a3a2e' },
  T29: { name: 'Holm Oak', plan: 'broad', h: 6.5, th: 2.1, r: .32, len: 1.55, limbs: 4, bark: '#3e3630', bark2: '#2e2824', roots: 5, leaf: { crown: 'clump', C: HOLM, r: 1.0, sy: .85 } },
  T30: { name: 'Broad Oak', plan: 'broad', h: 7.5, th: 2.2, r: .38, len: 1.9, limbs: 5, out: 1.1, bark: '#4e3e30', bark2: '#5e4c3a', roots: 6, burls: 2, leaf: { crown: 'clump', C: OAK, C2: OAK2, r: 1.05, sy: .8 } },
  T31: { name: 'Autumn Oak', plan: 'broad', h: 7.5, th: 2.2, r: .38, len: 1.9, limbs: 5, out: 1.1, bark: '#4e3e30', bark2: '#5e4c3a', roots: 6, leaf: { crown: 'clump', C: AUTUMN, C2: ['#6a2a10', '#9a3e16', '#c4662a', '#e8a04a'], r: 1.0, sy: .8, warm: .1 } },
  T32: { name: 'Poplar', plan: 'column', h: 11, W: 1.15, r: .22, base: .12, n: 8, C: POPLAR, tip: 1.6, belly: 1.8, lobes: 4, bark: '#7d7466' },
  T33: { name: 'Willow', plan: 'weeping', th: 2.2, W: 3, r: .36, strands: 44, hang: .8, C: WILLOW, bark: '#5a4a38' },
  T34: { name: 'Myrtle Tree', plan: 'broad', h: 3.6, th: .9, r: .13, stems: 3, len: .85, limbs: 6, bark: '#7a6450', leaf: { crown: 'tuft', C: ['#1f3a22', '#2e5230', '#426c40', '#6a9460'], n: 3, r: .3, spread: .6, sy: .7 }, extra: (P, R, t) => dots(P, R, t, 30, .06, ['#ffffff', '#f4f0e0', '#fff6d0'], { out: .25, dy: .05, oct: true, k: 1 }) },
  T35: { name: 'Acacia', plan: 'umbrella', h: 6, W: 3.6, r: .2, forks: 4, pad: 1.15, pads: 4, C: ACACIA, bark: '#5a4632', twist: .2, lean: .02 },
  T36: { name: 'Thorn Tree', plan: 'bare', th: 1.5, r: .2, limbs: 4, len: 1.1, depth: 3, bark: '#5e4e40', bark2: '#6e5e4e', blossom: 34, blossomC: ['#f4ece0', '#ffffff', '#e8d8c0'] },
  T37: { name: 'Dead Tree', plan: 'bare', th: 2.2, r: .3, limbs: 4, len: 1.5, depth: 2, bark: '#9a9182', bark2: '#8a8070', twist: .25 },
  T38: { name: 'Burnt Tree', plan: 'bare', th: 2.1, r: .32, limbs: 4, len: 1.45, depth: 2, bark: '#211a16', bark2: '#2a201a', char: true, embers: 10, up: .2 },
  T39: { name: 'Snow Pine', plan: 'conifer', h: 9, W: 2.2, r: .25, tiers: 6, pads: 4, base: .14, taper: 1.0, C: FIR, snow: true },
  T40: { name: 'Frosted Cypress', plan: 'column', h: 8, W: 1.05, r: .22, base: .1, n: 7, C: FROST, tip: 1.8, belly: 1.5, lobes: 4, snow: true, bark: '#5a4a40' },
  T41: { name: 'Courtyard Planter Tree', plan: 'broad', h: 4.2, th: 1.6, r: .14, len: .9, limbs: 4, bark: '#5a4636', leaf: { crown: 'clump', C: FRUIT, r: .7, sy: .8, d: 0 }, extra: (P, R, t) => { planter('#e0d6c2', true)(P, R, t); dots(P, R, t, 14, .09, ['#f0a020', '#e88a1a'], { out: .5, dy: -.2 }); } },
  T42: { name: 'Temple Garden Tree', plan: 'broad', h: 4.6, th: 1.5, r: .16, len: 1.15, limbs: 4, out: 1.1, bark: '#4e3a30', leaf: { crown: 'clump', C: ['#2a4a22', '#3e6a2e', '#5a8a3c', '#88b058'], r: .55, sy: .75, d: 0 }, extra: (P, R, t) => dots(P, R, t, 30, .085, ['#f0b0c8', '#ffffff', '#e888aa'], { out: .55, dy: .05, oct: true }) },
  T43: { name: 'Ornamental Blossom Tree', plan: 'broad', h: 5, th: 1.5, r: .18, len: 1.35, limbs: 5, out: 1.2, bark: '#4a3430', leaf: { crown: 'clump', C: ['#a04878', '#d070a0', '#ec9cc0', '#ffd8e8'], r: .66, sy: .72, d: 0, warm: 0 }, extra: (P, R, t) => dots(P, R, t, 20, .08, ['#ffffff', '#ffd0e4'], { out: .55, dy: .1, oct: true }) },
  T44: { name: 'Golden Mythic Laurel', plan: 'broad', h: 5, th: 1.4, r: .19, stems: 3, len: 1.1, limbs: 5, bark: '#6a5038', leaf: { crown: 'clump', C: GOLD, r: .8, sy: .95, d: 0, warm: .05 }, extra: (P, R, t) => dots(P, R, t, 24, .07, ['#fff4b0', '#ffe060', '#ffffff'], { out: .6, dy: .1, oct: true }) },
  T45: { name: 'Silver Olive', plan: 'broad', h: 4.4, th: 1.5, r: .22, twist: .2, len: 1.0, limbs: 3, bark: '#7a7268', bark2: '#9a948a', roots: 5, leaf: { crown: 'tuft', C: SILVER, n: 3, r: .26, spread: .62 }, extra: (P, R, t) => dots(P, R, t, 14, .06, ['#ffffff', '#e8f4ff'], { out: .4, dy: .1, oct: true }) },
  T46: { name: 'Swamp Willow', plan: 'weeping', th: 1.8, W: 2.8, r: .42, strands: 48, hang: .95, roots: 10, C: SWAMPW, bark: '#4a4034' },
  T47: { name: 'Riverbank Poplar', plan: 'column', h: 10, W: 1.35, r: .24, base: .14, n: 7, C: RPOP, tip: 1.5, belly: 1.6, lobes: 4, bark: '#c4c0b0' },
  T48: { name: 'Rocky Cliff Tree', plan: 'umbrella', h: 5.2, W: 2.6, r: .22, forks: 3, pad: .95, pads: 3, wind: true, twist: .35, rock: true, C: PINE, bark: '#5e4430' },
  T49: { name: 'Giant Sacred Oak', plan: 'broad', h: 16, th: 4, r: 1.05, len: 3.2, limbs: 6, depth: 2, out: 1.2, bark: '#4e3e30', bark2: '#5e4c3a', burls: 9, roots: 11, leaf: { crown: 'clump', C: OAK, C2: OAK2, r: 1.7, sy: .8 }, extra: (P, R, t) => dots(P, R, t, 10, .12, ['#ffe080', '#fff2c0'], { out: .2, dy: .4, oct: true }) },
  T50: { name: 'Hades Dark Cypress', plan: 'column', h: 9, W: 1.05, r: .24, base: .1, n: 8, stems: 2, C: HADES, tip: 1.6, belly: 1.5, lobes: 4, bark: '#1e1620', glow: 16, glowC: ['#a050ff', '#c080ff', '#7a30e0'] },
};
// extras: the sacred olive's votive ribbons, the plane's peeling bark, a planter
function ribbons(P, R) {
  const { part } = parts();
  for (let i = 0; i < 7; i++) { const a = i * .9 + R() * .4, r = 2 + R() * 1.2, y = 3 + R() * 1.4, c = ['#f4efe2', '#e8dcc0', '#c84a3a', '#f4efe2', '#4a6ab0'][i % 5];
    P.push(part(new THREE.BoxGeometry(.12, .9 + R() * .5, .02), c, { x: Math.cos(a) * r, y: y - .45, z: Math.sin(a) * r, ry: a, rz: (R() - .5) * .2, k: 0, shade: .4 })); }
}
function barkPatches(light, dark, n = 9) {
  return (P, R) => { const { part, ico } = parts(); for (let i = 0; i < n; i++) { const a = R() * TAU, y = .4 + R() * 2.6; P.push(part(ico(.16 + R() * .12, 0), i % 3 ? light : dark, { x: Math.cos(a) * .4 * (n > 9 ? 2.2 : 1), y, z: Math.sin(a) * .4 * (n > 9 ? 2.2 : 1), sx: 1, sy: 1.3, sz: .4, ry: -a, k: 2 })); } };
}
function planter(stone, square) {
  return (P) => { const { part } = parts(), g = square ? new THREE.BoxGeometry(1.5, .7, 1.5) : new THREE.CylinderGeometry(.85, .6, .7, 10);
    P.push(part(g, stone, { y: .35, k: K_STONE, shade: .3 })); P.push(part(square ? new THREE.BoxGeometry(1.62, .1, 1.62) : new THREE.CylinderGeometry(.92, .92, .1, 10), lerpC(stone, '#ffffff', .2), { y: .72, k: K_STONE }));
    P.push(part(square ? new THREE.BoxGeometry(1.4, .04, 1.4) : new THREE.CylinderGeometry(.8, .8, .04, 10), '#4a3a2a', { y: .76 }));
    if (square) for (let i = 0; i < 4; i++) P.push(part(new THREE.BoxGeometry(1.52, .1, .02), '#5a6a9a', { y: .42, ry: i * Math.PI / 2, z: 0, x: 0 }).translate(...[[0, 0, .76], [.76, 0, 0], [0, 0, -.76], [-.76, 0, 0]][i]).rotateY(0)); };
}

// ------------------------------------------------------------------ building, normalised
const GEO = new Map();
// the merged geometry of species id, shape v (0, 1, 2...), its own size (metres, the concept's height)
export function treeGeometry(id, v = 0) {
  const key = id + ':' + v; if (GEO.has(key)) return GEO.get(key);
  const s = SPECIES[id]; let g;
  if (s.geo) {
    g = s.geo(v);
    if (s.extra) { const P = []; s.extra(P, rng(9100 + v)); g = parts().mergeY([g, ...P]); }
  } else {
    const R = rng(7000 + Number(id.slice(1)) * 131 + v * 17), { P, tips } = PLAN[s.plan](s, v, R);
    if (s.extra) s.extra(P, R, tips);
    g = parts().mergeY(P);
  }
  g.computeBoundingBox(); g.computeBoundingSphere(); g.name = 'wvu:' + id + (v ? '.' + v : '');
  GEO.set(key, g); return g;
}
// the same, scaled so its height is h (the shape it stands in for): aY scales with it
const NORM = new Map();
export function treeGeometryAt(id, v, h) {
  const key = id + ':' + v + '@' + h.toFixed(2); if (NORM.has(key)) return NORM.get(key);
  const g0 = treeGeometry(id, v), k = h / Math.max(.5, g0.boundingBox.max.y), g = g0.clone();
  g.scale(k, k, k); const y = g.attributes.aY; if (y) { for (let i = 0; i < y.count; i++) y.array[i] *= k; }
  g.computeBoundingBox(); g.computeBoundingSphere(); g.name = g0.name; g.userData.wvu = id;
  NORM.set(key, g); return g;
}
export function treeStats(id, v = 0) {
  const g = treeGeometry(id, v), bb = g.boundingBox;
  return { tris: g.attributes.position.count / 3, height: +bb.max.y.toFixed(2), footprint: [+(bb.max.x - bb.min.x).toFixed(2), +(bb.max.z - bb.min.z).toFixed(2)] };
}

// ------------------------------------------------------------------ the world's kinds -> concepts
// kind (chunks.js VEG key) -> [concept, shape]; the height is the old shape's (x hk where the concept is a size class up)
export const KIND_MAP = {
  olive: ['T01', 0], olive2: ['T01', 1], ancientolive: ['T02', 0], ancientolive2: ['T03', 0], twisted: ['T04', 0], twisted2: ['T48', 0],
  cypress: ['T05', 0], cypress2: ['T05', 1], cypresses: ['T06', 0], cypresses2: ['T07', 0], ancientcypress: ['T06', 1], ancientcypress2: ['T06', 2],
  stonepine: ['T08', 0], stonepine2: ['T10', 0], pine: ['T09', 0], pine2: ['T09', 1], blackpine: ['T11', 0], blackpine2: ['T11', 1],
  plane: ['T13', 0], plane2: ['T13', 1], titan: ['T49', 0], titan2: ['T14', 0], laurel: ['T15', 0], laurel2: ['T15', 1], fig: ['T17', 0], fig2: ['T18', 0],
  fruit: ['T21', 0], fruit2: ['T22', 0], palm: ['T26', 0], palm2: ['T27', 0], fir: ['T28', 0], fir2: ['T28', 1], titanfir: ['T28', 2], titanfir2: ['T28', 3],
  holmoak: ['T29', 0], holmoak2: ['T29', 1], oak: ['T30', 0], oak2: ['T30', 1], poplar: ['T32', 0], poplar2: ['T32', 1], willow: ['T33', 0], willow2: ['T46', 0],
  thin: ['T34', 0], thin2: ['T34', 1], acacia: ['T35', 0], acacia2: ['T35', 1], dead: ['T37', 0], dead2: ['T36', 0], snowfir: ['T39', 0], snowfir2: ['T40', 0],
};
// local cousins: (base kind, biome, hash 0..1, chunk hash 0..1) -> concept or null (keep the kind's own)
const B = T.B;
const FRUITS = ['T19', 'T20', 'T21', 'T22', 'T23', 'T24', 'T25'];
export function cousin(base, b, q, cq) {
  switch (base) {
    case 'fruit': { if (b === B.GARDEN && q < .25) return 'T43'; const a = FRUITS[Math.floor(cq * 7)], c = FRUITS[(Math.floor(cq * 7) + 3) % 7]; return q < .4 ? a : q < .7 ? c : null; } // (two cousins a chunk: few draws)
    case 'oak': return b === B.FOREST && q < .1 ? 'T31' : null;
    case 'pine': return b === B.ROCK || b === B.SCRUB ? 'T12' : null;
    case 'laurel': return b === B.GARDEN ? 'T16' : b === B.HEROES ? 'T44' : null;
    case 'olive': return b === B.GARDEN && q < .5 ? 'T45' : null;
    case 'poplar': return b === B.MARSH ? 'T47' : null;
    case 'dead': return b === B.VOLCANIC ? 'T38' : b === B.DARK && q < .35 ? 'T50' : null;
    case 'twisted': return b === B.VOLCANIC ? 'T38' : b === B.DARK ? 'T50' : null;
    default: return null;
  }
}
// in the towns' green planting (poi.js 'green_' features): the fruit trees by the houses become courtyard trees
export function townCousin(base, q) { return base === 'fruit' ? (q < .3 ? 'T41' : q < .55 ? 'T42' : q < .75 ? 'T43' : null) : base === 'olive' && q < .2 ? 'T45' : null; }

const OLDH = new Map(); // kind -> the old shape's height
const oldH = (veg, k) => { if (!OLDH.has(k)) { const g = veg[k]; g.computeBoundingBox(); OLDH.set(k, g.boundingBox.max.y); } return OLDH.get(k); };
let state = null;
// move the instances of im whose spot picks another concept into their own instanced meshes (same material, frames,
// tints, kind), compacting the rest in place; pick(x, z) -> concept id or null
function splitIM(im, pick, h) {
  const n = im.count, M = im.instanceMatrix.array, Cc = im.instanceColor?.array, groups = new Map(), keep = [];
  for (let i = 0; i < n; i++) { const id = pick(M[i * 16 + 12], M[i * 16 + 14]); if (id) { if (!groups.has(id)) groups.set(id, []); groups.get(id).push(i); } else keep.push(i); }
  if (!groups.size) return 0;
  const copy = (list, dst) => { const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3); list.forEach((i, j) => { m.set(M.subarray(i * 16, i * 16 + 16), j * 16); if (Cc) c.set(Cc.subarray(i * 3, i * 3 + 3), j * 3); }); dst.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16); dst.instanceColor = new THREE.InstancedBufferAttribute(c, 3); dst.count = list.length; };
  for (const [id, list] of groups) {
    const g = treeGeometryAt(id, 0, h), nm = new THREE.InstancedMesh(g, im.material, list.length);
    copy(list, nm); nm.userData.kind = im.userData.kind; nm.userData.wvu = id; nm.customDepthMaterial = im.customDepthMaterial; nm.castShadow = im.castShadow; nm.receiveShadow = im.receiveShadow;
    nm.computeBoundingSphere(); im.parent.add(nm); state.split++; state.used.add(id);
  }
  copy(keep, im); im.computeBoundingSphere(); if (!keep.length) im.visible = false;
  return groups.size;
}
const SPLIT_KINDS = new Set(['fruit', 'oak', 'pine', 'laurel', 'olive', 'poplar', 'dead', 'twisted']);
function splitChunk(ch, ims) {
  const P = ch.mesh?.geometry?.attributes.position, V = RES + 1; if (!P || !ch.Bm) return;
  const x0 = P.getX(0), z0 = P.getZ(0), cq = T.hash2(ch.ci * 3.1 + .7, ch.cj * 1.7 - .3), veg = vegKit().veg;
  const biome = (x, z) => ch.Bm[Math.max(0, Math.min(RES, Math.round((z - z0) / STEP))) * V + Math.max(0, Math.min(RES, Math.round((x - x0) / STEP)))];
  for (const im of ims) {
    const kind = im.userData.kind, base = kind?.replace(/2$/, ''); if (!SPLIT_KINDS.has(base) || im.userData.wvuDone) continue;
    im.userData.wvuDone = true;
    splitIM(im, (x, z) => cousin(base, biome(x, z), T.hash2(x * .37 + 1.3, z * .41 - 2.1), cq), OLDH.get(kind) ?? oldH(veg, kind));
  }
}
// install: every kind of KIND_MAP takes its concept (the shape object VEG holds is swapped, so chunks and towns made from
// now on build with it), the meshes already standing are swapped in place, cousins split out per chunk / town planting
export function installTrees(g) {
  const world = g.world;
  if (state) return state;
  state = { kinds: 0, swapped: 0, split: 0, used: new Set() };
  const veg = vegKit().veg, swap = new Map();
  for (const [kind, [id, v]] of Object.entries(KIND_MAP)) {
    const old = veg[kind]; if (!old) continue;
    const g = treeGeometryAt(id, v, oldH(veg, kind)); swap.set(old, g); veg[kind] = g; state.kinds++; state.used.add(id);
  }
  // (the old shapes stay with whoever else holds them: the Hamadryad's rig builds its own oak)
  const scene = g.scene || world.scene; const roots = new Set();
  for (const ch of world.chunks?.chunks?.values?.() || []) roots.add(ch.group);
  for (const f of world.features || []) if (f.built?.root) roots.add(f.built.root);
  if (scene) roots.add(scene);
  const seen = new Set();
  for (const r of roots) r.traverse((o) => { if (o.isInstancedMesh && swap.has(o.geometry) && !seen.has(o)) { seen.add(o); o.geometry = swap.get(o.geometry); o.computeBoundingSphere(); state.swapped++; } });
  // cousins: the chunks standing now and every chunk made from now on
  for (const ch of world.chunks?.chunks?.values?.() || []) splitChunk(ch, ch.group.children.filter((o) => o.isInstancedMesh));
  const prev = chunkHooks.planted; chunkHooks.planted = (ch, ims) => { prev?.(ch, ims); splitChunk(ch, ims); };
  // the towns' green planting: its trees split when the feature is built
  for (const f of world.features || []) {
    if (!/^green_/.test(f.id || '') || f.wvuTrees) continue; f.wvuTrees = true;
    const b = f.build; f.build = (...a) => { const r = b(...a); try { townSplit(r?.root); } catch (e) { console.warn('wvu: town trees', e); } return r; };
    if (f.built?.root) townSplit(f.built.root);
  }
  return state;
}
function townSplit(root) {
  if (!root) return; const veg = vegKit().veg;
  for (const im of root.children.filter((o) => o.isInstancedMesh)) {
    const kind = Object.keys(KIND_MAP).find((k) => veg[k] === im.geometry); if (!kind || im.userData.wvuDone) continue;
    im.userData.kind ||= kind; im.userData.wvuDone = true;
    const base = kind.replace(/2$/, '');
    splitIM(im, (x, z) => townCousin(base, T.hash2(x * .53 - .9, z * .47 + 1.7)), OLDH.get(kind) ?? 4);
  }
}
export const TREE_IDS = Object.keys(SPECIES);
// one tree as a kit asset (the gallery, the tests): an instanced mesh with the kind's material, a trunk collider
export function makeTree(id, v = 0) {
  const kind = Object.entries(KIND_MAP).find(([, q]) => q[0] === id)?.[0] || 'olive', K = vegKit(), mat = K.tall(kind) ? K.tallMat : K.treeMat;
  const g = treeGeometry(id, v), im = new THREE.InstancedMesh(g, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color(1, 1, 1));
  im.customDepthMaterial = mat.userData.depth; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere();
  const root = new THREE.Group(); root.add(im); const st = treeStats(id, v), r = (K.solid[kind.replace(/2$/, '')] || .3) * st.height / Math.max(1, OLDH.get(kind) || st.height);
  return asset(id, root, { colliders: [{ type: 'circle', x: 0, z: 0, r: +r.toFixed(2), kind: kind.replace(/2$/, '') }], meta: { height: st.height, footprint: st.footprint, sourceConcept: 'trees #' + Number(id.slice(1)) + ' ' + SPECIES[id].name, kind } });
}
// where each concept stands in the world (status.js, the manifest): the kinds it replaces and the cousins' rules
export function treePlacement(id) {
  const kinds = Object.entries(KIND_MAP).filter(([, q]) => q[0] === id).map(([k]) => k), out = [];
  if (kinds.length) out.push('replaces ' + kinds.join(', '));
  const C = { T12: 'pines on ROCK / SCRUB', T16: 'laurels in GARDEN', T19: 'fruit trees (by chunk)', T20: 'fruit trees (by chunk)', T23: 'fruit trees (by chunk)', T24: 'fruit trees (by chunk)', T25: 'fruit trees (by chunk)', T21: 'fruit trees (by chunk)', T22: 'fruit trees (by chunk)',
    T31: 'a tenth of the FOREST oaks', T38: 'dead and twisted trees in VOLCANIC', T41: 'town fruit trees (green planting)', T42: 'town fruit trees', T43: 'town and GARDEN fruit trees', T44: 'laurels in HEROES', T45: 'olives in GARDEN and towns', T47: 'poplars in MARSH', T50: 'twisted (and some dead) trees in DARK' };
  if (C[id]) out.push(C[id]);
  return out.join('; ');
}
