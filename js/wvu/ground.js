// World visual upgrade, terrain material #M28 "Cobblestone Road" (Roy 06.11 brief, section 6; terrain sheet 02, concept 28).
// A tiling material, not a cut-out of the concept sheet: kit.js PAINT.cobble lays rounded setts on a jittered grid and
// measures every distance on a torus, so the 4 x 4 m tile repeats with no seam (tools/wvu-lineup.html shows it as a 5 x 5
// repeat; tests/wvu_poc.mjs compares its opposite edges). 16 texels per metre like every kit texture: a sett is ~6-7 texels.
// Laid in the world as a paved patch: a grid mesh draped on the ground (4 cm over it, polygon offset against the terrain),
// world-space UVs (so patches next to each other continue the same stones), and a ragged rim whose outer ring dips
// under the turf so the edge breaks up instead of ending in a straight line. Purely a look: the ground the game reads is
// untouched (no terrain journal entry, no collider).
import * as THREE from '../three.module.min.js';
import { kitMaterial } from './kit.js';
import { materialTexture, MAT_M } from './materials.js';

export const COBBLE_TILE_M = MAT_M; // (Phase 2: the library's M28, js/wvu/materials.js, an 8 m tile with mixed stones, wear and moss)
let COB = null;
export function cobbleTexture() { return (COB ||= materialTexture('M28')); }
export function cobbleMaterial() {
  const m = kitMaterial('cobble-M28', cobbleTexture());
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  return m;
}
// a patch round (cx, cz) of radius r (ragged by `rag`), ground(x, z) the world's ground height; returns a Mesh in world space
export function makeCobblePatch(ground, cx, cz, r, o = {}) {
  const step = o.step ?? .5, rag = o.rag ?? .18, seed = o.seed ?? 3, n = Math.ceil(r * 1.25 / step), pos = [], uv = [], idx = [], map = new Map();
  const edge = (a) => r * (1 - rag * (.5 + .5 * Math.sin(a * 3 + seed) * Math.sin(a * 7 + seed * 2.3)));
  const sx = o.sx ?? 1, sz = o.sz ?? 1;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = i * step, z = j * step, a = Math.atan2(z / sz, x / sx), d = Math.hypot(x / sx, z / sz), e = edge(a);
    if (d > e + step * 1.2) continue;
    const wx = cx + x, wz = cz + z, rim = d > e;
    map.set(i + ',' + j, pos.length / 3);
    pos.push(wx, ground(wx, wz) + (rim ? -.06 : .04), wz); uv.push(wx / COBBLE_TILE_M, -wz / COBBLE_TILE_M);
  }
  for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
    const a = map.get(i + ',' + j), b = map.get(i + 1 + ',' + j), c = map.get(i + ',' + (j + 1)), d = map.get(i + 1 + ',' + (j + 1));
    if (a == null || b == null || c == null || d == null) continue;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, cobbleMaterial()); m.receiveShadow = true; m.name = 'wvu:M28_cobblestone_road';
  return m;
}
