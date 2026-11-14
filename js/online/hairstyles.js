// Hair (hair141, recovered from the published v1.121126 bundle): a hero's hair built from strands on a shell round the head,
// a cap, braids, a bun, curls and swinging locks (rope.js chains), at the detail the device can afford. heroes.js calls
// buildHair.
import * as THREE from '../three.module.min.js';
import { pivot, ball, hangChain, LOD } from '../models.js';
import { toonRamp, GFX } from '../render.js';
import { bendChain } from '../rope.js';
import { paOnce, paTex, paCurl, PAL } from '../pxart.js';

// ?hair=0: the old hair
export const HAIR_ON = !/[?&]hair=0\b/.test(location.search), PI = Math.PI, DEG = PI / 180, HEAD_Y = 0.19, RX = 0.2, RY = 0.216, RZ = 0.196, dirAt = (t, e) => {
  let a = t * DEG, o = e * DEG;
  return [Math.sin(a) * Math.cos(o), Math.sin(o), Math.cos(a) * Math.cos(o)];
}, shellR = (t) => 1 / Math.sqrt((t[0] / RX) ** 2 + (t[1] / RY) ** 2 + (t[2] / RZ) ** 2), onShell = (t, e) => {
  let a = shellR(t) + e;
  return [t[0] * a, HEAD_Y + t[1] * a, t[2] * a];
}, norm = (t) => {
  let e = Math.hypot(t[0], t[1], t[2]) || 1;
  return [t[0] / e, t[1] / e, t[2] / e];
}, cross = (t, e) => [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]], slerp = (t, e, a) => {
  let o = Math.max(-1, Math.min(1, t[0] * e[0] + t[1] * e[1] + t[2] * e[2])), s = Math.acos(o);
  if (s < 1e-4) return t.slice();
  let n = Math.sin(s), r = Math.sin((1 - a) * s) / n, i = Math.sin(a * s) / n;
  return norm([t[0] * r + e[0] * i, t[1] * r + e[1] * i, t[2] * r + e[2] * i]);
}, rng = (t) => () => {
  t = t + 1831565813 | 0;
  let e = Math.imul(t ^ t >>> 15, 1 | t);
  return e = e + Math.imul(e ^ e >>> 7, 61 | e) ^ e, ((e ^ e >>> 14) >>> 0) / 4294967296;
}, lineFn = (t) => (e) => {
  e = Math.abs(e);
  for (let a = 1; a < t.length; a++) if (e <= t[a][0]) {
    let [o, s] = t[a - 1], [n, r] = t[a];
    return s + (r - s) * (e - o) / (n - o || 1);
  }
  return t[t.length - 1][1];
}, EDGE_F = lineFn([[0, 35], [34, 37], [56, 31], [67, 7], [75, 10], [83, 14], [105, 14], [115, -12], [132, -30], [180, -36]]), EDGE_M = lineFn([[0, 38], [30, 40], [50, 37], [62, 15], [69, 3], [76, 10], [83, 15], [105, 15], [115, -6], [132, -22], [180, -28]]), yawOf = (t) => Math.atan2(t[0], t[2]) / DEG, pitchOf = (t) => Math.asin(Math.max(-1, Math.min(1, t[1]))) / DEG;
const curlMat = (t) => paOnce("mhair141curl:" + t.join(""), () => new THREE.MeshToonMaterial({ gradientMap: toonRamp(), map: paTex("hair141curl:" + t.join(""), 48, 24, (e) => paCurl(e, t)) })), Strips = class {
  constructor() {
    this.p = [], this.u = [];
  }
  tri(e, a, o, s, n, r) {
    this.p.push(e[0], e[1], e[2], a[0], a[1], a[2], o[0], o[1], o[2]), this.u.push(s[0], s[1], n[0], n[1], r[0], r[1]);
  }
  quad(e, a, o, s, n, r, i, l) {
    this.tri(e, a, o, n, r, i), this.tri(e, o, s, n, i, l);
  }
  mesh(e, a) {
    if (!this.p.length) return null;
    let o = new THREE.BufferGeometry();
    o.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3)), o.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(this.u), 2)), o.computeVertexNormals(), o.computeBoundingSphere();
    let s = new THREE.Mesh(o, a);
    return s.castShadow = true, e.add(s), s;
  }
};
let detail = 2; // 0-2: how many strands (quality(), set by each build)
const taper = (t) => Math.min(1, 0.5 + t * 2.6) * (t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5 * 0.94);
const outOf = (t) => norm([t[0], (t[1] - HEAD_Y) * 0.85, t[2]]);
const neckAt = (t) => {
  let e = t > 0.56 ? Math.sqrt(Math.max(0, 1 - ((t - 0.56) / 0.16) ** 2)) : 1;
  if (e <= 0) return null;
  let a = t > 0.09 ? 0.18 + 0.07 * Math.min(1, (t - 0.09) / 0.5) : 0.21 + Math.min(0.12, (0.09 - t) * 0.2);
  return [(a + 0.03) * e, (a * 0.74 + 0.045) * e];
};
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const jit = (t, e) => (t() - 0.5) * 2 * e;
const BANGS_F = [[42, 60, 74, 22, 0.034], [30, 63, 16, 27, 0.04], [16, 66, -8, 26, 0.044], [2, 67, -29, 26, 0.044], [-12, 65, -50, 24, 0.04], [-26, 61, -70, 18, 0.036]], BANGS_M = [[4, 66, 26, 30, 0.04], [10, 62, 50, 26, 0.04], [16, 58, 70, 14, 0.036], [-4, 66, -26, 30, 0.04], [-10, 62, -50, 26, 0.04], [-16, 58, -70, 14, 0.036]];
const quality = () => LOD.cap ? 0 : GFX.tier === "low" ? 1 : 2;

function hairMat(t, e = 0) {
  let a = "hair141:" + e + ":" + t.join("");
  return paOnce("m" + a, () => new THREE.MeshToonMaterial({ gradientMap: toonRamp(), map: paTex(a, 16, 32, (o) => {
    let { R: s, W: n, H: r } = o, i = (l) => t[Math.max(0, Math.min(5, l - e))];
    if (s(0, 0, n, r, i(3)), s(0, 0, 1, r, i(1)), s(1, 0, 1, r, i(2)), s(3, 0, 3, r, i(4)), s(8, 0, 1, r, i(2)), s(12, 0, 2, r, i(2)), s(14, 0, 2, r, i(1)), e) {
      s(0, 0, 2, r, i(2)), s(14, 0, 2, r, i(2));
      return;
    }
    s(3, 7, 2, 4, i(5)), s(5, 9, 1, 3, i(5)), s(4, 19, 1, 3, i(5)), s(10, 13, 1, 3, i(4)), s(1, 0, n - 2, 2, i(2)), s(2, r - 4, 5, 4, i(3)), s(9, r - 3, 3, 3, i(2));
  }) }));
}
function ribbon(t, e, { w: a = 0.035, t: o = 0.014, nf: s, wp: n = taper, v0: r = 0, v1: i = 1, under: l = 0.5, s0: c = 0, s1: h = 1 }) {
  let f = e.length, d = null;
  for (let u = 0; u < f; u++) {
    let p = c + (h - c) * u / (f - 1), m = e[u], g = e[Math.max(0, u - 1)], y = e[Math.min(f - 1, u + 1)], b = norm([y[0] - g[0], y[1] - g[1], y[2] - g[2]]), w = s(m, u), x = norm(cross(b, w));
    w = cross(x, b);
    let k = n(p), v = a * k, M = o * Math.min(1, k * 1.5), E = r + (i - r) * p, T = { L: [m[0] - x[0] * v, m[1] - x[1] * v, m[2] - x[2] * v], T: [m[0] + w[0] * M, m[1] + w[1] * M, m[2] + w[2] * M], R: [m[0] + x[0] * v, m[1] + x[1] * v, m[2] + x[2] * v], B: [m[0] - w[0] * M * l, m[1] - w[1] * M * l, m[2] - w[2] * M * l], v: E };
    if (u === 1) {
      let z = d;
      t.tri(z.L, z.R, z.T, [0, z.v], [1, z.v], [0.45, z.v]), t.tri(z.L, z.B, z.R, [0, z.v], [0.82, z.v], [1, z.v]);
    }
    if (d) {
      let z = d, _ = T;
      t.quad(z.L, z.T, _.T, _.L, [0, z.v], [0.42, z.v], [0.42, _.v], [0, _.v]), t.quad(z.T, z.R, _.R, _.T, [0.45, z.v], [1, z.v], [1, _.v], [0.45, _.v]), t.quad(z.R, z.B, _.B, _.R, [1, z.v], [0.82, z.v], [0.82, _.v], [1, _.v]), t.quad(z.B, z.L, _.L, _.B, [0.82, z.v], [1, z.v], [1, _.v], [0.82, _.v]);
    }
    d = T;
  }
}
function strand(t, e, a, o = {}) {
  let s = Math.max(2, (o.n ?? 4) - (detail ? 0 : 2)), n = [], r = o.l0 ?? 0.03, i = o.l1 ?? 0.012, l = o.to ?? 1, c = (h) => o.from ? h < 0.34 ? slerp(o.from, e, h / 0.34) : slerp(e, a, (h - 0.34) / 0.66 * l) : slerp(e, a, h * l);
  for (let h = 0; h <= s; h++) {
    let f = h / s;
    n.push(onShell(c(f), r + (i - r) * f + (o.swell ?? 6e-3) * Math.sin(PI * f)));
  }
  if (o.drop) {
    let h = n[s], f = n[s - 1], d = norm([h[0] - f[0], h[1] - f[1], h[2] - f[2]]), u = outOf(h), p = o.out ?? 0.25, m = norm([d[0] * 0.5 + u[0] * p, d[1] * 0.5 - 0.6 + u[1] * p, d[2] * 0.5 + u[2] * p]);
    n.push([h[0] + m[0] * o.drop, h[1] + m[1] * o.drop, h[2] + m[2] * o.drop]);
  }
  ribbon(t, n, { nf: outOf, ...o });
}
function cap(t, e, a, o, s = {}) {
  let n = norm(o), r = norm(cross(n, Math.abs(n[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0])), i = cross(n, r), l = (y, b) => {
    let w = Math.cos(b), x = Math.sin(b), k = Math.cos(y), v = Math.sin(y);
    return norm([n[0] * w + (r[0] * k + i[0] * v) * x, n[1] * w + (r[1] * k + i[1] * v) * x, n[2] * w + (r[2] * k + i[2] * v) * x]);
  }, c = (y) => pitchOf(y) > a(yawOf(y)), h = (y) => {
    let b = 0, w = 0;
    for (let x = 0.04; x < PI * 0.97; x += 0.04) {
      if (!c(l(y, x))) {
        w = x;
        break;
      }
      b = x;
    }
    if (!w) return b;
    for (let x = 0; x < 10; x++) {
      let k = (b + w) / 2;
      c(l(y, k)) ? b = k : w = k;
    }
    return b;
  }, f = s.na ?? (detail === 2 ? 28 : detail ? 20 : 14), d = s.nt ?? (detail ? 6 : 3), u = s.lift ?? 0.03, p = s.edge ?? 4e-3, m = s.rep ?? 10, g = { dir: (y, b) => l(y, b * h(y)), lift: (y) => p + u * (1 - Math.min(1, y) ** 4) };
  if (t) {
    let y = [], b = [], w = [];
    for (let v = 0; v <= f; v++) {
      let M = v / f * 2 * PI, E = h(M);
      for (let T = 0; T <= d; T++) {
        let z = T / d, _ = onShell(l(M, z * E), g.lift(z));
        y.push(_[0], _[1], _[2]), b.push(v / f * m, 1 - z * 0.9);
      }
    }
    for (let v = 0; v < f; v++) for (let M = 0; M < d; M++) {
      let E = v * (d + 1) + M, T = E + d + 1;
      M ? w.push(E, T + 1, T, E, E + 1, T + 1) : w.push(E, E + 1, T + 1);
    }
    let x = new THREE.BufferGeometry();
    x.setAttribute("position", new THREE.BufferAttribute(new Float32Array(y), 3)), x.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(b), 2)), x.setIndex(w), x = x.toNonIndexed(), x.computeVertexNormals(), x.computeBoundingSphere();
    let k = new THREE.Mesh(x, e);
    k.castShadow = true, t.add(k), g.mesh = k;
  }
  return g;
}
function pushOut(t, e, a, o) {
  let s = t.y > -0.5 && t.y < 0.72 && neckAt(t.y);
  if (s) {
    let h = s[0] * o + e, f = s[1] * o + e, d = (t.x / h) ** 2 + (t.z / f) ** 2;
    if (d < 1) {
      let u = 1 / Math.sqrt(d || 1e-6);
      t.x *= u, t.z *= u;
    }
  }
  let n = t.x - a.x, r = t.y - a.y, i = t.z - a.z, l = Math.hypot(n, r, i), c = 0.2 + e;
  if (l < c) {
    let h = c / (l || 1e-6);
    t.set(a.x + n * h, a.y + r * h, a.z + i * h);
  }
  return t;
}
function lock(t, e, a, o, s) {
  let n = t.torso, r = t.head, i = s.n ?? 3, l = s.rad ?? 0.034, c = s.sec ?? 0.9, h = s.gap ?? 0.01;
  t.root.updateMatrixWorld(true);
  let f = (W) => n.worldToLocal(r.localToWorld(new THREE.Vector3(W[0], W[1], W[2]))), d = f([0, HEAD_Y, 0]), u = s.pts.map(f), p = () => {
    let W = [0];
    for (let $ = 1; $ < u.length; $++) W.push(W[$ - 1] + u[$].distanceTo(u[$ - 1]));
    let j = [u[0].clone()], N = W[W.length - 1] / i, V = 1;
    for (let $ = 1; $ <= i; $++) {
      let Q = $ * N;
      for (; V < u.length - 1 && W[V] < Q; ) V++;
      j.push(u[V - 1].clone().lerp(u[V], (Q - W[V - 1]) / (W[V] - W[V - 1] || 1)));
    }
    return u = j, N;
  }, m = p();
  for (let W = 0; W < 3; W++) {
    for (let j = 1; j < u.length; j++) pushOut(u[j], l + h + 4e-3, d, c);
    m = p();
  }
  for (let W = 1; W < u.length; W++) pushOut(u[W], l + h, d, c);
  let g = [pivot(e, s.pts[0][0], s.pts[0][1], s.pts[0][2])];
  for (let W = 1; W < i; W++) g.push(pivot(g[W - 1], 0, -m, 0));
  t.root.updateMatrixWorld(true);
  let y = u.map((W) => n.localToWorld(W.clone()));
  y[0] = g[0].getWorldPosition(new THREE.Vector3()), bendChain(g, { p: y }, { lo: -1.5, hi: 1.5, side: 1.3 });
  let b = s.m ?? 3, w = s.w0 ?? 0.08, x = s.w1 ?? 0.05, k = Array.from({ length: b }, () => 1 - o() * (s.rag ?? 0.16)), v = Array.from({ length: b }, () => (o() - 0.5) * 0.3), M = (W) => w + (x - w) * W, E = () => [0, 0, 1], T = s.sub ?? (detail ? 2 : 1), z = s.th ?? 0.016;
  for (let W = 0; W < i; W++) {
    let j = new Strips();
    for (let $ = 0; $ < b; $++) {
      let Q = k[$], X = W / i, Z = Math.min(Q, (W + 1) / i + 0.012 / (m * i));
      if (Z <= X) continue;
      let J = [];
      for (let oe = 0; oe <= T; oe++) {
        let ce = X + (Z - X) * oe / T;
        J.push([(($ + 0.5 + v[$]) / b - 0.5) * 2 * M(ce) + Math.sin(ce * 5 + $ * 2.1) * 6e-3, -(ce - X) * m * i, ($ % 2 ? 7e-3 : -4e-3) + (s.bow ?? 0) * Math.sin(PI * Math.min(1, ce * 1.2))]);
      }
      ribbon(j, J, { w: M(X) / b * 1.45, t: z, nf: E, under: 1, s0: X / Q, s1: Z / Q, v0: 0.1, v1: 1, wp: (oe) => Math.min(1, 0.75 + oe * 2) * (oe < 0.8 ? 1 : 1 - (oe - 0.8) / 0.2 * 0.85) });
    }
    let N = j.mesh(g[W], a), V = s.yaw ?? PI;
    N && (N.rotation.y = V + ((s.yaw1 ?? V) - V) * (i > 1 ? W / (i - 1) : 0));
  }
  let _ = g.map((W) => [W.rotation.x, W.rotation.z]), S = new THREE.Vector3();
  {
    let W = g[i - 1];
    W.updateWorldMatrix(true, false), S.set(0, -m, 0).applyMatrix4(W.matrixWorld).sub(g[0].getWorldPosition(new THREE.Vector3())).transformDirection(new THREE.Matrix4().copy(r.matrixWorld).invert());
  }
  let L = !!s.front, R = s.sx || 0, I = (W) => W ? 0.2 : 0.1, F = s.cone ?? 0.5, D = s.coneF ?? 0.2, H = (W) => Math.min(s.air ?? 0.22, (3.5 + 0.25 * W) / (W * W + 0.01)), P = F + 0.07, C = Math.cos(P), B = (W) => {
    let j = Math.max(-1, Math.min(1, _v2.dot(W))), N = _v3.copy(_v2).addScaledVector(W, -j).normalize().dot(_v4);
    return Math.acos(j) - (P - (F - D) * Math.max(0, N));
  }, q = (W) => {
    let j = W.R, N = j.p[0], V = j.r;
    if (V) {
      j.vs > 10 && (j.vs = 10), _v4.setFromMatrixColumn(n.matrixWorld, 2).normalize();
      for (let $ = 1; $ < j.n; $++) {
        _v2.subVectors(j.p[$], N), _v3.subVectors(V[$], N);
        let Q = _v2.length(), X = _v3.length();
        if (Q < 1e-5 || X < 1e-5) continue;
        _v2.divideScalar(Q), _v3.divideScalar(X);
        let Z = _v2.dot(_v3);
        _v1.copy(_v2).addScaledVector(_v3, -Z);
        let J = _v1.length();
        if (J < 1e-5) continue;
        _v1.divideScalar(J);
        let oe = F - (F - D) * Math.max(0, _v1.dot(_v4));
        Z >= Math.cos(oe) || (j.p[$].copy(N).addScaledVector(_v3, Q * Math.cos(oe)).addScaledVector(_v1, Q * Math.sin(oe)), j._va && j.v[$].sub(j._va).multiplyScalar(0.3).add(j._va));
      }
    }
  }, G = hangChain(t, g, { frame: n, end: [0, -m, 0], k: s.k ?? 150, damp: s.damp ?? 9, air: s.air ?? 0.22, rad: l, sec: c, lo: -1.4, hi: 1.5, side: 1.2, reach: (W) => 0.1 + W * (s.reach ?? 0.16), sub: 0.011, wake: true, drag: H, after: (W) => {
    if (t._rw || q(W), W.calm = W.R.still === true && !t._rw && W.R._va && W.R._va.lengthSq() < 0.25 ? (W.calm || 0) + 1 : 0, W.calm > 12) {
      W.thaw = 1;
      return;
    }
    let j = W.thaw > 0 ? W.pivots.map((V) => [V.rotation.x, V.rotation.z]) : null;
    bendChain(W.pivots, W.R, W.o);
    let N = W.w = L && !s.rollBuilt ? 0 : Math.max(0, Math.min(1, (W.w || 0) + (t._rw ? 0.2 : -0.2)));
    if (W.pivots.forEach((V, $) => {
      let [Q, X] = _[$], Z = V.rotation;
      L ? Z.x = Math.min(Z.x, Q + I($)) : Z.x = Math.max(Z.x, Q - I($)), Z.z = Math.max(X - (R > 0 ? I($) : 0.5), Math.min(X + (R < 0 ? I($) : 0.5), Z.z)), N > 0 && (Z.x += (Q - Z.x) * N, Z.z += (X - Z.z) * N), j && (Z.x += (j[$][0] - Z.x) * W.thaw, Z.z += (j[$][1] - Z.z) * W.thaw);
      for (let J = 0; J < 7; J++) {
        V.updateMatrix(), V.matrixWorld.multiplyMatrices(V.parent.matrixWorld, V.matrix), n.worldToLocal(_v1.set(0, -m, 0).applyMatrix4(V.matrixWorld));
        let oe = _v1.y > -0.5 && _v1.y < 0.72 && neckAt(_v1.y);
        if (!oe) break;
        let ce = _v1.x / (oe[0] * c + 0.014), re = _v1.z / (oe[1] * c + 0.014);
        if (ce * ce + re * re >= 1) break;
        R && Math.abs(ce) > Math.abs(re) ? Z.z += R * 0.07 : Z.x += L ? -0.07 : 0.07;
      }
    }), W.R.r) for (let V = 0; V < 4; V++) {
      for (let J of W.pivots) J.updateMatrix(), J.matrixWorld.multiplyMatrices(J.parent.matrixWorld, J.matrix);
      _v3.setFromMatrixPosition(W.pivots[0].matrixWorld), _v2.set(0, -m, 0).applyMatrix4(W.pivots[i - 1].matrixWorld).sub(_v3).normalize(), _v4.setFromMatrixColumn(n.matrixWorld, 2).normalize();
      let $ = B(_v1.copy(S).transformDirection(r.matrixWorld)), Q = Math.acos(Math.max(-1, Math.min(1, _v2.dot(_v1)))), X = Math.min($, B(_v1.subVectors(W.R.r[W.R.n - 1], _v1.setFromMatrixPosition(W.pivots[0].matrixWorld)).normalize()));
      if (X <= 0 || V === 3) break;
      let Z = V === 2 ? 1 : Math.min(1, X / (Q || 1) + 0.01);
      W.pivots.forEach((J, oe) => {
        J.rotation.x += (_[oe][0] - J.rotation.x) * Z, J.rotation.z += (_[oe][1] - J.rotation.z) * Z;
      });
    }
    j && (W.thaw = Math.max(0, W.thaw - 0.2));
  } });
  return G && (G.R.stillAt = 0.1), g;
}
function sideStrands(t, e, a, o, s, n, r, i = {}) {
  let [l, c] = o;
  for (let h = 0; h < (i.layers ?? 2); h++) for (let f = 0; f < r; f++) {
    let d = s + (n - s) * (f + (h ? 0.5 : 0) + jit(e, 0.15)) / (r - (h ? 0 : 1) || 1), u = Math.min(1, Math.max(0, (Math.abs(d) - 35) / 130)), p = slerp(l, c, u), m = norm([p[0] + Math.sin(d * DEG) * 0.16, p[1], p[2] + Math.cos(d * DEG) * 0.16]), g = i.gather?.(d), y = g || dirAt(d, a(d) - (i.over ?? 5) - e() * (i.rag ?? 5)), b = (i.w ?? 0.036) * (0.85 + e() * 0.3);
    h ? strand(t, m, y, { to: 0.55 + e() * 0.12, w: b * 0.95, t: 0.015, l0: (i.l0 ?? 0.03) + 4e-3, l1: (i.lm ?? 0.024) + 4e-3, swell: 7e-3 }) : strand(t, m, y, { n: 5, w: b, t: 0.014, l0: i.l0 ?? 0.03, l1: g ? 0.02 : i.l1 ?? 8e-3, swell: 6e-3, drop: g ? 0 : i.drop ?? 0, wp: g ? (w) => Math.min(1, 0.5 + w * 2.6) * (w < 0.8 ? 1 : 1 - (w - 0.8) / 0.2 * 0.5) : taper });
  }
}
function bangs(t, e, a = {}) {
  for (let [o, s, n, r, i] of e) strand(t, dirAt(o, s), dirAt(n, r), { from: slerp(dirAt(o, s), a.back || dirAt(150, 70), 0.42), n: 7, w: i * 1.12, t: 0.016, l0: 0.034, l1: 0.014, swell: 8e-3, drop: a.drop ?? 0.022, out: 0.3, wp: (l) => Math.min(1, 0.7 + l * 2) * (l < 0.66 ? 1 : 1 - (l - 0.66) / 0.34 * 0.94) });
}
// the hair `style` (f_braids, f_bun, f_loose, m_crop, m_curls, else the default) on rig r's head, in colours `shades` (PAL.hair
// by default): a pivot "hair141" with the cap, the strands and the swinging locks; returns the pivot
export function buildHair(t, e, a) {
  let o = a || PAL.hair, s = quality(), n = hairMat(o), r = hairMat(o, 1), i = rng(e.length * 977 + e.charCodeAt(2) * 131 + e.charCodeAt(4));
  detail = s;
  let l = pivot(t.head, 0, 0, 0);
  l.name = "hair141", l.userData.hair141 = e;
  let c = new Strips(), h = e[0] === "f", f = h ? EDGE_F : EDGE_M, d = (p) => Math.max(3, Math.round(p * (s === 2 ? 1 : s === 1 ? 0.7 : 0.5))), u = (p) => s === 2 ? p : Math.max(2, p - 1);
  if (e === "f_braids") {
    cap(l, r, f, dirAt(180, 62), { lift: 0.028 });
    let p = [dirAt(34, 66), dirAt(160, 66)], m = (g) => dirAt(g > 0 ? 148 : -148, -22);
    sideStrands(c, i, f, p, 80, 180, d(7), { gather: (g) => slerp(m(g), dirAt(g, f(g)), 0.12 + i() * 0.1), w: 0.04 }), sideStrands(c, i, f, p, -80, -180, d(7), { gather: (g) => slerp(m(g), dirAt(g, f(g)), 0.12 + i() * 0.1), w: 0.04 });
    for (let g of [-1, 1]) strand(c, dirAt(g * 172, -34), dirAt(g * 168, -42), { n: 2, w: 0.022, t: 0.01, l0: 8e-3, l1: 4e-3, drop: 0.03 }), strand(c, dirAt(g * 66, 30), dirAt(g * 68, 2), { n: 3, w: 0.02, t: 0.01, l0: 0.014, l1: 5e-3, drop: 0.025 });
    for (let g of [-1, 1]) for (let [y, b] of [[176, 24], [177, 4], [178, -14], [170, -30]]) strand(c, dirAt(g * y, b), m(g), { n: 4, to: 0.92, w: 0.04, t: 0.013, l0: 0.024, l1: 0.02, wp: (w) => Math.min(1, 0.5 + w * 2.6) * (w < 0.8 ? 1 : 1 - (w - 0.8) / 0.2 * 0.5) });
    bangs(c, BANGS_F);
  } else if (e === "f_bun") {
    let p = [0, 0.36, -0.25], m = norm([p[0], p[1] - HEAD_Y, p[2]]);
    cap(l, r, f, m, { lift: 0.022 });
    let g = d(20);
    for (let x = 0; x < g; x++) {
      let k = -180 + 360 * (x + 0.5) / g + jit(i, 4);
      Math.abs(k) < 62 || strand(c, dirAt(k, f(k) - 1), m, { n: 5, to: 0.9, w: 0.038 * (0.85 + i() * 0.3), t: 0.014, l0: 7e-3, l1: 0.03, swell: 0.012, wp: (v) => v < 0.75 ? 1 : 1 - (v - 0.75) / 0.25 * 0.6 });
    }
    for (let x of [44, 20, -6, -30, -52]) strand(c, dirAt(x, 58), m, { n: 4, to: 0.9, w: 0.04, t: 0.014, l0: 0.03, l1: 0.03, wp: (k) => k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25 * 0.6 });
    bangs(c, BANGS_F);
    for (let x of [-1, 1]) strand(c, dirAt(x * 160, -30), dirAt(x * 156, -44), { n: 2, w: 0.02, t: 9e-3, l0: 8e-3, l1: 4e-3, drop: 0.028 }), strand(c, dirAt(x * 66, 30), dirAt(x * 68, 0), { n: 3, w: 0.02, t: 0.01, l0: 0.014, l1: 5e-3, drop: 0.03 });
    let y = new Strips();
    ball(l, 0.1, null, p[0], p[1], p[2], 1, { material: r }).scale.set(1, 0.9, 0.88);
    let w = s ? 5 : 3;
    for (let x = 0; x < w; x++) {
      let k = -0.75 + x * (1.5 / (w - 1)), v = norm([Math.sin(k), Math.cos(k) * 0.55, -0.8]), M = norm(cross(v, [0, 0, 1])), E = cross(v, M), T = [], z = 0.112, _ = x * 0.9;
      for (let S = 0; S <= 8; S++) {
        let L = _ + S / 8 * PI * 1.25, R = Math.cos(L) * z, I = Math.sin(L) * z;
        T.push([p[0] + (M[0] * R + E[0] * I), p[1] + (M[1] * R + E[1] * I) * 0.9, p[2] + (M[2] * R + E[2] * I) * 0.88]);
      }
      ribbon(y, T, { w: 0.034, t: 0.016, nf: (S) => norm([S[0] - p[0], S[1] - p[1], S[2] - p[2]]), under: 0.3, wp: (S) => Math.min(1, 0.35 + S * 3) * (S < 0.7 ? 1 : 1 - (S - 0.7) / 0.3 * 0.8) });
    }
    y.mesh(l, n);
  } else if (e === "f_loose") {
    cap(l, r, f, dirAt(180, 62), { lift: 0.028 });
    let p = [dirAt(34, 66), dirAt(160, 66)];
    sideStrands(c, i, f, p, 78, 180, d(8), { over: 20, rag: 8, w: 0.04, l1: 0.018, drop: 0.06 }), sideStrands(c, i, f, p, -78, -180, d(8), { over: 20, rag: 8, w: 0.04, l1: 0.018, drop: 0.06 }), bangs(c, BANGS_F);
    let m = { k: 150, damp: 20, air: 0.24 };
    lock(t, l, n, i, { pts: [[0, 0.17, -0.2], [0, 0.06, -0.205], [0, -0.03, -0.21], [0, -0.14, -0.235], [0, -0.3, -0.24], [0, -0.44, -0.23]], n: u(4), m: s ? 4 : 2, w0: 0.1, w1: 0.075, yaw: PI, ...m });
    for (let g of [-1, 1]) lock(t, l, n, i, { pts: [[g * 0.15, 0.17, -0.14], [g * 0.17, 0.06, -0.15], [g * 0.18, -0.03, -0.165], [g * 0.2, -0.14, -0.19], [g * 0.2, -0.3, -0.2], [g * 0.185, -0.44, -0.2]], n: u(4), m: s ? 3 : 2, w0: 0.07, w1: 0.05, yaw: PI - g * 0.75, sx: g, ...m });
    for (let g of [-1, 1]) lock(t, l, n, i, { pts: [[g * 0.2, 0.2, 0.045], [g * 0.215, 0.08, 0.08], [g * 0.17, -0.05, 0.15], [g * 0.13, -0.2, 0.2], [g * 0.12, -0.32, 0.2]], n: u(4), m: 3, w0: 0.05, w1: 0.034, yaw: g * 1.25, yaw1: g * 0.45, rag: 0.1, sx: g, front: true, rad: 0.03, gap: 6e-3, ...m, k: 190, reach: 0.12 });
  } else if (e === "m_crop") {
    let p = cap(l, r, f, dirAt(180, 66), { lift: 0.02, edge: 5e-3 });
    [[0, 0.36, 6], [0.24, 0.58, 10], [0.46, 0.8, 13], [0.68, 1, 17]].forEach(([g, y, b], w) => {
      b = d(b);
      for (let x = 0; x < b; x++) {
        let k = (x + w % 2 * 0.5 + jit(i, 0.18)) / b * 2 * PI, v = p.dir(k, g + 0.02), M = p.dir(k + jit(i, 0.1), y + jit(i, 0.04)), E = Math.abs(yawOf(M)) < 60 && w === 3;
        strand(c, v, M, { n: 3, w: (0.03 + w * 4e-3) * (0.85 + i() * 0.3), t: 0.013, l0: p.lift(g) + 4e-3, l1: w === 3 ? 7e-3 : p.lift(y) + 0.01, swell: 5e-3, drop: E ? 0.018 : 0, out: 0.35 });
      }
    });
  } else if (e === "m_curls") {
    let p = cap(l, r, f, dirAt(180, 70), { lift: 0.018, edge: 6e-3 });
    (s === 2 ? [[0.1, 4], [0.36, 8], [0.6, 10], [0.82, 11], [1, 12]] : s === 1 ? [[0.15, 4], [0.5, 8], [0.8, 10], [1, 12]] : [[0.3, 5], [0.72, 8], [1, 9]]).forEach(([g, y], b) => {
      for (let w = 0; w < y; w++) {
        let x = (w + b % 2 * 0.5 + jit(i, 0.12)) / y * 2 * PI, k = p.dir(x, g - (g === 1 ? 0.06 : 0)), v = Math.abs(yawOf(k)) < 75, M = (g === 1 ? v ? 0.058 : 0.046 : 0.052) * (0.9 + i() * 0.22), E = onShell(k, M * (g === 1 ? 0.42 : 0.3));
        ball(l, +M.toFixed(3), null, E[0], E[1], E[2], s ? 1 : 0, { material: curlMat(o), noShadow: true }).rotation.set(i() * 3, i() * 3, 0);
      }
    });
  } else {
    cap(l, r, f, dirAt(180, 64), { lift: 0.026 });
    let p = [dirAt(0, 64), dirAt(180, 66)];
    sideStrands(c, i, f, p, 74, 180, d(8), { over: 18, rag: 8, w: 0.038, l1: 0.018, drop: 0.055 }), sideStrands(c, i, f, p, -74, -180, d(8), { over: 18, rag: 8, w: 0.038, l1: 0.018, drop: 0.055 }), bangs(c, BANGS_M, { drop: 0.03, back: dirAt(180, 76) });
    let m = { k: 170, damp: 22, air: 0.2 };
    lock(t, l, n, i, { pts: [[0, 0.17, -0.2], [0, 0.06, -0.205], [0, -0.03, -0.21], [0, -0.13, -0.235], [0, -0.25, -0.24]], n: u(3), m: s ? 4 : 2, w0: 0.1, w1: 0.078, yaw: PI, rag: 0.22, ...m });
    for (let g of [-1, 1]) lock(t, l, n, i, { pts: [[g * 0.15, 0.17, -0.14], [g * 0.17, 0.06, -0.15], [g * 0.18, -0.03, -0.165], [g * 0.2, -0.13, -0.19], [g * 0.2, -0.25, -0.2]], n: u(3), m: s ? 3 : 2, w0: 0.068, w1: 0.05, yaw: PI - g * 0.75, rag: 0.22, sx: g, ...m });
    for (let g of [-1, 1]) lock(t, l, n, i, { pts: [[g * 0.2, 0.19, 0], [g * 0.22, 0.07, -0.01], [g * 0.224, -0.045, -0.03]], n: 2, m: 2, w0: 0.036, w1: 0.028, yaw: g * 1.6, yaw1: g * 1.8, rag: 0.14, sx: g, sec: 1, ...m, k: 200, reach: 0.12, cone: 0.33, coneF: 0.2 });
  }
  return c.mesh(l, n), l;
}
