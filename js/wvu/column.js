// World visual upgrade, kit piece `greek_column_doric` (Roy 06.11 brief, section 5 "Essential modular building kit":
// "when a scene needs just a pillar, instantiate a modular column from the same architectural kit"). Procedural:
//   shaft     20 shallow flutes meeting in sharp arrises (the Doric way), entasis (a slight swell a third of the way up),
//             tapering to ~0.78 of the foot; drums of ~0.875 m painted as fine joints in the marble texture
//   capital   necking grooves (three rings), the cushion of the echinus (a lathe curve), the square abacus slab
//   base      none: a Doric column stands straight on the stylobate (optional `stylobate` step block under it)
// Proportions follow the order: height ~5.6 lower diameters (meta.height / meta.diameter). LOD: a 12-sided plain shaft
// past 45 m (THREE.LOD), the fluted one nearer. Collider: one circle at the foot. Snaps: foot (0, 0, 0), top (abacus
// centre) for a lintel or an architrave block.
import * as THREE from '../three.module.min.js';
import { GeoSet, PAINT, paintedTexture, kitMaterial, tones, asset, xform } from './kit.js';

// marble with drum joints (a dark joint row and a lit row above it every 0.875 m, 14 texels) and weathering (Roy 07.11:
// "too plain"): rain stains running down from each joint, honey-coloured patina, grey-green lichen spots, chipped edges
function drumMarble(P, R) {
  PAINT.marble('#ebe5d8')(P, R); const C = tones('#ebe5d8'), St = tones('#b9ab90'), Li = tones('#9aa184'), Pt = tones('#e2cfa6');
  for (let i = 0; i < 9; i++) { const x = Math.floor(R() * P.w), L = 3 + Math.floor(R() * 9); for (let k = 0; k < L; k++) P.blend(x, 2 + k, St[1 + (k > L - 3 ? 1 : 0)], .55 - k / L * .3); }
  for (let i = 0; i < 5; i++) P.patch(R() * P.w, R() * P.h, 1 + Math.floor(R() * 2), Pt[2], R, .45);
  for (let i = 0; i < 6; i++) { const x = R() * P.w, y = R() * P.h; P.patch(x, y, 1, Li[2], R, .8); P.set(x, y, Li[3]); }
  for (let x = 0; x < P.w; x++) { P.set(x, 0, C[0]); P.set(x, 1, R() < .15 ? C[1] : C[3]); if (R() < .1) P.set(x, 2, C[1]); }
}
export function columnMaterials() {
  return {
    marble: kitMaterial('marble-drums', paintedTexture('marble-drums', 1.25, .875, drumMarble, 31)),
    marbleS: kitMaterial('marble', paintedTexture('marble', 2, 2, PAINT.marble('#e6dfcf'), 33)),
  };
}
// the fluted shaft as one surface: radius r(y) with entasis, cut by n concave flutes
function fluted(D, H, n = 20, sub = 3, rings = 7) {
  const R0 = D / 2, pos = [], uv = [], idx = [], N = n * sub, circ = Math.PI * D;
  const rAt = (t) => R0 * (1 - .22 * t + .05 * Math.sin(Math.PI * Math.min(1, t * 1.5))); // taper + entasis (the swell a third of the way up)
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = t * H, r = rAt(t);
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, f = (i % sub) / sub, depth = Math.sin(f * Math.PI) * .075 * r; // concave flute, arris at f = 0
      const rr = r - depth;
      pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr); uv.push(i / N * circ, y);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g = g.toNonIndexed(); g.computeVertexNormals(); // (flat facets: each flute's two walls take the light and the shade apart)
  return { g, rTop: rAt(1), rAt };
}
// opts: { D: lower diameter (m), H: shaft + capital height, stylobate: step under it (bool), ruined: a broken column
// (the shaft snapped off part way, a jagged break, its fallen drums on the ground beside it), seed }
export function makeDoricColumn(o = {}) {
  const D = o.D ?? .62, H = o.H ?? D * 5.6, capH = D * .42, shaftH = H - capH, M = columnMaterials();
  const near = new GeoSet(), far = new GeoSet();
  const base = o.stylobate ? .28 : 0;
  let seed = (o.seed ?? 7) | 0; const R = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  if (o.stylobate) for (const S of [near, far]) { S.box('marbleS', D * 1.9, base, D * 1.9, 0, base / 2, 0); S.box('marbleS', D * 1.62, .05, D * 1.62, 0, base + .025, 0); }
  const colliders = [{ type: 'circle', x: 0, z: 0, r: D / 2 + (o.stylobate ? .25 : .06) }];
  if (o.ruined) {
    // the stump: fluted to a broken top, every vertex of the top ring at its own height, a few chips knocked out
    const keep = .35 + R() * .35, sh = shaftH * keep, { g } = fluted(D, sh, 20, 3, Math.max(2, Math.round(7 * keep)));
    const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > sh - 1e-3) { const a = Math.atan2(P.getX(i), P.getZ(i)); P.setY(i, sh - .05 - Math.abs(Math.sin(a * 2.5 + seed)) * .22 - (Math.sin(a * 7) > .6 ? .12 : 0)); }
    g.computeVertexNormals(); near.add('marble', g, xform(0, base, 0), 'keep');
    far.add('marble', new THREE.CylinderGeometry(D * .44, D / 2, sh, 12, 1, true), xform(0, base + sh / 2, 0), 'box');
    // two fallen drums and the capital, lying beside it
    const fall = [[D * 1.4, .35, R() * 6], [D * 2.6, .32, R() * 6]];
    for (const [d, rr, a] of fall) { const x = Math.cos(a) * d, z = Math.sin(a) * d, L = .875;
      for (const [S, sg] of [[near, 20], [far, 10]]) S.add('marble', new THREE.CylinderGeometry(D * .45, D * .46, L, sg), xform(x, D * .45 - .04, z, Math.PI / 2, a, 0), 'box');
      colliders.push({ type: 'circle', x, z, r: D * .5 }); }
    const ca = R() * 6, cx = -Math.cos(ca) * D * 1.6, cz = -Math.sin(ca) * D * 1.6, rT = D * .39;
    for (const S of [near, far]) S.box('marbleS', rT * 3.3, capH * .42, rT * 3.3, cx, capH * .21 - .03, cz, ca + .3, { rz: .12 });
    colliders.push({ type: 'circle', x: cx, z: cz, r: rT * 1.6 });
    const lod = new THREE.LOD(); lod.addLevel(near.build(M), 0); lod.addLevel(far.build(M), 45);
    const root = new THREE.Group(); root.add(lod);
    return asset('kit_column_doric_ruined', root, { colliders, snaps: { foot: [0, 0, 0] }, meta: { height: base + sh, diameter: D, footprint: [D * 5, D * 5], lod: [0, 45], sourceConcept: 'kit (ruined temples, buildings sheet 03)' } });
  }
  const { g, rTop } = fluted(D, shaftH); near.add('marble', g, xform(0, base, 0), 'keep');
  far.add('marble', new THREE.CylinderGeometry(rTop, D / 2, shaftH, 12, 1, true), xform(0, base + shaftH / 2, 0), 'box');
  // capital: the hypotrachelion groove and three annulets (necking rings), the echinus cushion, the abacus slab with a
  // chamfered lower edge
  const y0 = base + shaftH;
  near.add('marbleS', new THREE.CylinderGeometry(rTop * .95, rTop * .95, .04, 20, 1, true), xform(0, y0 - .22, 0), 'box');
  for (let k = 0; k < 3; k++) near.add('marbleS', new THREE.TorusGeometry(rTop * 1.03, .016, 4, 24), xform(0, y0 + capH * .1 + k * .035, 0, Math.PI / 2), 'box');
  const prof = [[rTop * .98, 0], [rTop * 1.04, capH * .08], [rTop * 1.1, capH * .2], [rTop * 1.32, capH * .38], [rTop * 1.48, capH * .52], [rTop * 1.54, capH * .58]].map(([r, y]) => new THREE.Vector2(r, y));
  for (const [S, seg] of [[near, 24], [far, 10]]) {
    S.add('marbleS', new THREE.LatheGeometry(prof, seg), xform(0, y0, 0), 'box');
    S.box('marbleS', rTop * 3.3, capH * .36, rTop * 3.3, 0, y0 + capH * .64 + capH * .18, 0);
    S.box('marbleS', rTop * 3.12, capH * .06, rTop * 3.12, 0, y0 + capH * .61, 0);
  }
  const lod = new THREE.LOD(); lod.addLevel(near.build(M), 0); lod.addLevel(far.build(M), 45);
  const root = new THREE.Group(); root.add(lod);
  const top = y0 + capH;
  return asset('kit_column_doric', root, {
    colliders,
    snaps: { foot: [0, 0, 0], top: [0, top, 0], abacus: [rTop * 3.3, rTop * 3.3] },
    meta: { height: top, diameter: D, footprint: [D * (o.stylobate ? 1.9 : 1), D * (o.stylobate ? 1.9 : 1)], lod: [0, 45], sourceConcept: 'kit (temples, buildings sheet 03 #7, #27, #39)' },
  });
}
