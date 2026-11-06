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

// marble with drum joints: a dark joint row and a lit row above it every 0.875 m (14 texels)
function drumMarble(P, R) { PAINT.marble('#ebe5d8')(P, R); const C = tones('#ebe5d8'); for (let x = 0; x < P.w; x++) { P.set(x, 0, C[0]); P.set(x, 1, C[3]); if ((x * 7) % 11 === 0) P.set(x, 2, C[1]); } }
export function columnMaterials() {
  return {
    marble: kitMaterial('marble-drums', paintedTexture('marble-drums', 1.25, .875, drumMarble, 31)),
    marbleS: kitMaterial('marble', paintedTexture('marble', 2, 2, PAINT.marble('#e6dfcf'), 33)),
  };
}
// the fluted shaft as one surface: radius r(y) with entasis, cut by n concave flutes
function fluted(D, H, n = 20, sub = 3, rings = 7) {
  const R0 = D / 2, pos = [], uv = [], idx = [], N = n * sub, circ = Math.PI * D;
  const rAt = (t) => R0 * (1 - .22 * t + .035 * Math.sin(Math.PI * Math.min(1, t * 1.5))); // taper + entasis
  for (let j = 0; j <= rings; j++) {
    const t = j / rings, y = t * H, r = rAt(t);
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2, f = (i % sub) / sub, depth = Math.sin(f * Math.PI) * .045 * r / R0 * R0; // concave flute, arris at f = 0
      const rr = r - depth;
      pos.push(Math.sin(a) * rr, y, Math.cos(a) * rr); uv.push(i / N * circ, y);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { g, rTop: rAt(1) };
}
// opts: { D: lower diameter (m), H: shaft + capital height, stylobate: step under it (bool), seed }
export function makeDoricColumn(o = {}) {
  const D = o.D ?? .62, H = o.H ?? D * 5.6, capH = D * .42, shaftH = H - capH, M = columnMaterials();
  const near = new GeoSet(), far = new GeoSet();
  const base = o.stylobate ? .28 : 0;
  if (o.stylobate) for (const S of [near, far]) S.box('marbleS', D * 1.9, base, D * 1.9, 0, base / 2, 0);
  const { g, rTop } = fluted(D, shaftH); near.add('marble', g, xform(0, base, 0), 'keep');
  far.add('marble', new THREE.CylinderGeometry(rTop, D / 2, shaftH, 12, 1, true), xform(0, base + shaftH / 2, 0), 'box');
  // capital: necking rings, echinus, abacus
  const y0 = base + shaftH;
  for (let k = 0; k < 3; k++) near.add('marbleS', new THREE.CylinderGeometry(rTop * 1.02, rTop * 1.02, .025, 20, 1, true), xform(0, y0 - .06 - k * .05, 0), 'box');
  const prof = [[rTop * .98, 0], [rTop * 1.08, capH * .12], [rTop * 1.32, capH * .38], [rTop * 1.5, capH * .55], [rTop * 1.52, capH * .58]].map(([r, y]) => new THREE.Vector2(r, y));
  for (const [S, seg] of [[near, 20], [far, 10]]) {
    S.add('marbleS', new THREE.LatheGeometry(prof, seg), xform(0, y0, 0), 'box');
    S.box('marbleS', rTop * 3.3, capH * .42, rTop * 3.3, 0, y0 + capH * .58 + capH * .21, 0);
  }
  const lod = new THREE.LOD(); lod.addLevel(near.build(M), 0); lod.addLevel(far.build(M), 45);
  const root = new THREE.Group(); root.add(lod);
  const top = y0 + capH;
  return asset('kit_column_doric', root, {
    colliders: [{ type: 'circle', x: 0, z: 0, r: D / 2 + (o.stylobate ? .25 : .06) }],
    snaps: { foot: [0, 0, 0], top: [0, top, 0], abacus: [rTop * 3.3, rTop * 3.3] },
    meta: { height: top, diameter: D, footprint: [D * (o.stylobate ? 1.9 : 1), D * (o.stylobate ? 1.9 : 1)], lod: [0, 45], sourceConcept: 'kit (temples, buildings sheet 03 #7, #27, #39)' },
  });
}
