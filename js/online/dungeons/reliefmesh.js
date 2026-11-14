// BETA ONLINE: PARTY DUNGEONS, the relief's meshes and the walking help on it (recovered from v1.121126).
import * as THREE from '../../three.module.min.js';
import { makeRelief } from './relief.js';

export function buildRelief(t, e, a) {
  let o = a.layout, s = a.blocked.bind(a), n = makeRelief(e, o, void 0, (m, g) => s(m, g)), r = [], i = [], l = [], c = e.theme, h = new THREE.Color(c.floor || "#555"), f = new THREE.Color(c.rock || "#666"), d = new THREE.Color(c.marble || c.stone || c.bronze || c.rock || "#888"), u = new THREE.MeshLambertMaterial({ vertexColors: true });
  r.push(u);
  // pq159: the realm's painted floor texture (pqlook.js), when it has one: the relief wears it as well
  let FT = null; for (let m of a.root.children) if (m.userData?.dgFloor && m.material?.map) { FT = m.material.map; break; }
  let FM = !!(FT && FT.repeat.x < 1), u2 = FM ? new THREE.MeshLambertMaterial({ vertexColors: true, map: FT }) : null; u2 && r.push(u2);
  const RT = (c) => [Math.min(2, c.r / Math.max(0.02, h.r)), Math.min(2, c.g / Math.max(0.02, h.g)), Math.min(2, c.b / Math.max(0.02, h.b))], RR = RT(d.clone().lerp(h, 0.45)), RS = RT(f.clone().multiplyScalar(0.7)); // (the raised and the rock tones over the painted floor)
  for (let m of n.rooms) {
    if (!m.has) continue;
    let g = m.R, y = m.neg;
    if (y) for (let S of a.root.children) S.userData?.dgFloor && Math.abs(S.position.x - g.cx) < 0.1 && Math.abs(S.position.z - g.cz) < 0.1 && (S.visible = false);
    let b = g.shape === "c" ? g.cx - g.r : g.x0, w = g.z1, x = Math.ceil((g.shape === "c" ? 2 * g.r : g.w) / CELL), k = Math.ceil((g.z0 - g.z1) / CELL), v = new Float32Array((x + 1) * (k + 1));
    for (let S = 0; S <= k; S++) for (let L = 0; L <= x; L++) v[S * (x + 1) + L] = n.heightIn(m, b + L * CELL, w + S * CELL, true);
    let M = [], E = [], UV = [], T = new THREE.Color();
    for (let S = 0; S < k; S++) for (let L = 0; L < x; L++) {
      let R = b + L * CELL, I = w + S * CELL, F = R + CELL / 2, D = I + CELL / 2;
      if (g.shape === "c" && Math.hypot(F - g.cx, D - g.cz) > g.r + 0.2) continue;
      let H = v[S * (x + 1) + L], P = v[S * (x + 1) + L + 1], C = v[(S + 1) * (x + 1) + L], B = v[(S + 1) * (x + 1) + L + 1], q = Math.min(H, P, C, B), G = Math.max(H, P, C, B);
      if (!y && G < 0.02 && q > -0.02) continue;
      let W = y ? 0 : 0.02, j = G - q > 0.45, N = 0.86 + hash2(Math.floor(F), Math.floor(D)) * 0.2 + hash2(F * 3, D * 3) * 0.08;
      j ? T.copy(f).multiplyScalar(0.7 * N) : G > 0.3 ? T.copy(d).lerp(h, 0.45).multiplyScalar(N) : T.copy(h).multiplyScalar(N * (q < -0.3 ? 0.72 : 1));
      if (FM) { UV.push(R / 4, -I / 4, R / 4, -(I + CELL) / 4, (R + CELL) / 4, -I / 4, (R + CELL) / 4, -I / 4, R / 4, -(I + CELL) / 4, (R + CELL) / 4, -(I + CELL) / 4); } // (pq159: the floor's painted texture on the relief too, tinted by the old colours, no checkerboard)
      M.push(R, H + W, I, R, C + W, I + CELL, R + CELL, P + W, I, R + CELL, P + W, I, R, C + W, I + CELL, R + CELL, B + W, I + CELL);
      // (pqlook165: the tint is worked out per corner, from its own height and a smooth noise: one tone per cell, and the raised
      // tone switching on and off cell by cell, read as squares to Roy; a steep cell keeps the rock tone)
      if (FM) for (const [vx, vh, vz] of [[R, H, I], [R, C, I + CELL], [R + CELL, P, I], [R + CELL, P, I], [R, C, I + CELL], [R + CELL, B, I + CELL]]) { const n = 0.95 + SN(vx, vz) * 0.08, e = j ? 1 : Math.min(1, Math.max(0, (vh - 0.15) / 0.45)), k2 = j ? RS : RR, m2 = e * e * (3 - 2 * e); E.push((1 + (k2[0] - 1) * m2) * n, (1 + (k2[1] - 1) * m2) * n, (1 + (k2[2] - 1) * m2) * n); }
      else for (let V = 0; V < 6; V++) E.push(T.r, T.g, T.b);
    }
    if (!M.length) continue;
    let z = new THREE.BufferGeometry();
    z.setAttribute("position", new THREE.Float32BufferAttribute(M, 3)), z.setAttribute("color", new THREE.Float32BufferAttribute(E, 3)), FM && z.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)), z.computeVertexNormals(), r.push(z);
    let _ = new THREE.Mesh(z, FM ? u2 : u);
    _.receiveShadow = true, _.userData.pqTerrain = g.id, a.root.add(_), i.push(_);
    for (let S of m.feats) {
      if (!S.dyn || S.t !== "r") continue;
      let L = S.sl || 0, R = S.x0 - (S.soft.includes("w") ? L : 0), I = S.x1 + (S.soft.includes("e") ? L : 0), F = S.z0 - (S.soft.includes("n") ? L : 0), D = S.z1 + (S.soft.includes("s") ? L : 0), H = new THREE.BoxGeometry(I - R + 0.6, 0.3, D - F + 0.6), P = new THREE.MeshLambertMaterial({ color: h.clone().multiplyScalar(0.82) });
      r.push(H, P);
      let C = new THREE.Mesh(H, P);
      C.position.set((R + I) / 2, -0.12, (F + D) / 2), a.root.add(C);
      let B = new THREE.EdgesGeometry(new THREE.BoxGeometry(S.x1 - S.x0, 0.32, S.z1 - S.z0)), q = new THREE.LineBasicMaterial({ color: c.rootGlow || "#ff7a2a", transparent: true, opacity: 0.35 });
      r.push(B, q);
      let G = new THREE.LineSegments(B, q);
      G.position.set((S.x0 + S.x1) / 2 - C.position.x, 0.02, (S.z0 + S.z1) / 2 - C.position.z), G.userData.fx = true, C.add(G), l.push({ id: S.dyn, lid: C, em: q, depth: -S.h, x: (S.x0 + S.x1) / 2, z: (S.z0 + S.z1) / 2, hw: (S.x1 - S.x0) / 2, hd: (S.z1 - S.z0) / 2, warn: 0 });
    }
  }
  a.ground = (m, g) => n.ground(m, g);
  let p = { field: n, meshes: i, lids: l, ground: n.ground, set(m, g, y = 0) {
    n.set(m, g);
    for (let b of l) b.id === m && (b.warn = y, b.lid.visible = g < 0.98, b.lid.position.y = -0.12 - g * b.depth + (y > 0 && g <= 0 ? Math.sin(performance.now() / 28) * 0.05 * y : 0), b.em.opacity = 0.35 + 0.65 * y, b.em.color.set(y > 0 ? "#ff3020" : c.rootGlow || "#ff7a2a"));
  }, sectionOf(m) {
    return l.find((g) => g.id === m) || null;
  }, assist(m, g) {
    let y = t.netAuth, b = g.people().filter((w) => !w.dead);
    if (b.length) for (let w of t.enemies) {
      if (w.dead || w.flying || w.dgRun !== g.id || y?.on?.() && !y.owns(w)) continue;
      if (w.state !== "chase" || w.part || w.stunT > 0) {
        w._nvT = 0;
        continue;
      }
      let x = w._nv ||= { x: w.pos.x, z: w.pos.z, t: 0, go: 0, at: null, pt: 0 }, k = null, v = 1e9;
      for (let S of b) {
        let L = Math.hypot(S.x - w.pos.x, S.z - w.pos.z);
        L < v && (v = L, k = S);
      }
      let M = n.roomAt(w.pos.z);
      if (!M?.has || n.roomAt(k.z) !== M || v < (w.T?.range || 2) + (w.radius || 0.5)) {
        x.go = 0, x.t = 0, x.x = w.pos.x, x.z = w.pos.z;
        continue;
      }
      if (x.t += m, x.t >= 0.5) {
        let S = Math.hypot(w.pos.x - x.x, w.pos.z - x.z);
        x.x = w.pos.x, x.z = w.pos.z, x.t = 0, S < 0.35 && Math.abs(n.ground(k.x, k.z) - n.ground(w.pos.x, w.pos.z)) > 0.5 && (x.go = 2.5);
      }
      if (x.go <= 0 || (x.go -= m, x.pt -= m, (x.pt <= 0 || !x.at) && (x.pt = 0.35, x.at = n.path(M.R.i, w.pos, k)), !x.at)) continue;
      let E = x.at.x - w.pos.x, T = x.at.z - w.pos.z, z = Math.hypot(E, T) || 1, _ = (w.B?.speed || w.T?.speed || 3) * (1 - (w.slow || 0)) * m;
      w.moveBy(E / z * _, T / z * _), w.facing = Math.atan2(E, T), w.anim && (w.anim.moving = true), x.x = w.pos.x, x.z = w.pos.z;
    }
  }, dispose() {
    for (let m of i) m.removeFromParent();
    for (let m of l) m.lid.removeFromParent();
    for (let m of r) m.dispose?.();
    a.ground = () => 0;
  } };
  return a.terrain = p, p;
}

const CELL = 0.5;

const hash2 = (t, e) => {
  let a = Math.sin(t * 127.1 + e * 311.7) * 43758.5453;
  return a - Math.floor(a);
};
// smooth value noise over a 3 m lattice, 0..1 (pqlook165)
const SN = (x, z) => { const X = x / 3, Z = z / 3, i = Math.floor(X), k = Math.floor(Z), sm = (q) => q * q * (3 - 2 * q), u = sm(X - i), w = sm(Z - k), a = hash2(i, k), b = hash2(i + 1, k), c = hash2(i, k + 1), d = hash2(i + 1, k + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
