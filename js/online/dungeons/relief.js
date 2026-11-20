// BETA ONLINE: PARTY DUNGEONS, the rooms' relief: raised and sunken floor shapes per dungeon room, and the height they give (recovered from v1.121126).

function featsOf(t, e) {
  let a = [], o = t.shape === "c" ? t.r : t.w / 2, s = t.shape === "c" ? t.r : t.len / 2;
  for (let n of e || []) if (n.r) {
    let [r, i, l, c] = n.r;
    a.push({ t: "r", x0: t.cx + Math.min(r, l) * o, x1: t.cx + Math.max(r, l) * o, z0: t.cz - Math.max(i, c) * s, z1: t.cz - Math.min(i, c) * s, h: n.h, sl: n.sl || 0, soft: n.soft ?? "nsew", dyn: n.dyn || null });
  } else n.d ? a.push({ t: "d", x: t.cx + n.d[0] * o, z: t.cz - n.d[1] * s, r: n.d[2], h: n.h, sl: n.sl || 0, dyn: n.dyn || null }) : n.g && a.push({ t: "g", x: t.cx, z: t.cz, r0: n.g[0] * t.r, r1: n.g[1] * t.r + 2, a0: n.g[2] * DEG, a1: n.g[3] * DEG, h: n.h, sl: n.sl || 0, sa: n.sa || 0, dyn: n.dyn || null });
  return a;
}

function featAt(t, e, a) {
  if (t.t === "r") {
    let c = e < t.x0 ? t.x0 - e : 0, h = e > t.x1 ? e - t.x1 : 0, f = a < t.z0 ? t.z0 - a : 0, d = a > t.z1 ? a - t.z1 : 0;
    // (pq1melody: a corner between two soft sides is rounded, the slope running out by the distance from the corner; a corner
    // with a hard side stays sheer, as before; only the grove's shapes have two soft sides that meet)
    if ((c || h) && (f || d) && t.sl && t.soft.includes(c ? "w" : "e") && t.soft.includes(f ? "n" : "s")) return clamp01(1 - Math.hypot(c + h, f + d) / t.sl);
    return c || h || f || d ? !t.sl || c && !t.soft.includes("w") || h && !t.soft.includes("e") || f && !t.soft.includes("n") || d && !t.soft.includes("s") || (c || h) && (f || d) ? 0 : clamp01(1 - (c + h + f + d) / t.sl) : 1;
  }
  if (t.t === "d") {
    let c = Math.hypot(e - t.x, a - t.z) - t.r;
    return c <= 0 ? 1 : t.sl ? clamp01(1 - c / t.sl) : 0;
  }
  let o = e - t.x, s = a - t.z, n = Math.hypot(o, s);
  if (n < t.r0 - t.sl || n > t.r1) return 0;
  let r = Math.atan2(o, s);
  r < 0 && (r += Math.PI * 2);
  let i = n >= t.r0 ? 1 : t.sl ? clamp01(1 - (t.r0 - n) / t.sl) : 0;
  if (!i) return 0;
  if (r >= t.a0 && r <= t.a1) return i;
  if (!t.sa || i < 1) return 0;
  let l = (r < t.a0 ? t.a0 - r : r - t.a1) * n;
  return clamp01(1 - l / t.sa);
}

export function makeRelief(t, e, a = RELIEF[t?.id], o = null) {
  let s = e.rooms.map((x) => ({ R: x, feats: featsOf(x, a?.[x.id]) })), n = {}, r = 0;
  for (let x of s) {
    x.neg = x.feats.some((k) => k.h < 0), x.has = x.feats.length > 0;
    for (let k of x.feats) k.dyn && (n[k.dyn] = 0);
  }
  let i = (x) => {
    for (let k of s) if (x <= k.R.z0 + 0.01 && x >= k.R.z1 - 0.01) return k;
    return null;
  }, l = (x, k, v, M = false) => {
    let E = 0;
    for (let T of x.feats) {
      let z = T.dyn ? M ? 1 : n[T.dyn] || 0 : 1;
      if (!z) continue;
      let _ = featAt(T, k, v);
      _ > 0 && (E += (T.h * z - E) * _);
    }
    return E;
  }, c = (x, k) => {
    let v = i(k);
    return v && v.has ? l(v, x, k) : 0;
  }, h = 1, f = 1.2, d = /* @__PURE__ */ new Map(), u = (x) => {
    let k = s[x], v = d.get(x);
    if (v && v.ver === r) return v;
    let M = k.R, E = M.shape === "c" ? M.cx - M.r : M.x0, T = M.z1, z = Math.ceil((M.shape === "c" ? 2 * M.r : M.w) / h), _ = Math.ceil((M.z0 - M.z1) / h), S = new Float32Array(z * _), L = new Uint8Array(z * _);
    for (let R = 0; R < _; R++) for (let I = 0; I < z; I++) {
      let F = E + (I + 0.5) * h, D = T + (R + 0.5) * h;
      L[R * z + I] = (M.shape === "c" ? Math.hypot(F - M.cx, D - M.cz) < M.r - 0.9 : F > M.x0 + 0.9 && F < M.x1 - 0.9 && D > M.z1 + 0.9 && D < M.z0 - 0.9) && !o?.(F, D) ? 1 : 0, S[R * z + I] = l(k, F, D);
    }
    return v = { ver: r, i: x, x0: E, z0: T, nx: z, nz: _, H: S, ok: L, CELL: h, rm: k, E: new Uint8Array(z * _ * 9), cell: (R, I) => {
      let F = Math.floor((R - E) / h), D = Math.floor((I - T) / h);
      return F < 0 || D < 0 || F >= z || D >= _ ? -1 : D * z + F;
    }, at: (R) => ({ x: E + (R % z + 0.5) * h, z: T + (Math.floor(R / z) + 0.5) * h }) }, d.set(x, v), v;
  }, p = (x, k, v) => {
    if (!x.ok[v]) return false;
    let M = k * 9 + ((Math.floor(v / x.nx) - Math.floor(k / x.nx) + 1) * 3 + (v % x.nx - k % x.nx + 1)), E = x.E[M];
    if (!E) {
      let T = x.at(k), z = x.at(v), _ = Math.hypot(z.x - T.x, z.z - T.z) / 4, S = x.H[k];
      E = 1;
      for (let L = 1; L <= 4; L++) {
        let R = l(x.rm, T.x + (z.x - T.x) * L / 4, T.z + (z.z - T.z) * L / 4);
        if ((R - S) / _ > f) {
          E = 2;
          break;
        }
        S = R;
      }
      x.E[M] = E;
    }
    return E === 1;
  }, m = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]], g = (x, k, v = false) => {
    let M = new Int32Array(x.nx * x.nz).fill(-1), E = [k];
    M[k] = k;
    for (let T = 0; T < E.length; T++) {
      let z = E[T], _ = z % x.nx, S = Math.floor(z / x.nx);
      for (let [L, R, I] of m) {
        let F = _ + L, D = S + R;
        if (F < 0 || D < 0 || F >= x.nx || D >= x.nz) continue;
        let H = D * x.nx + F;
        if (!(M[H] >= 0 || !x.ok[H]) && !(L && R && (!x.ok[S * x.nx + F] || !x.ok[D * x.nx + _]))) {
          if (L && R) {
            let P = S * x.nx + F, C = D * x.nx + _;
            if (v ? !(p(x, P, z) && p(x, C, z) && p(x, H, P) && p(x, H, C)) : !(p(x, z, P) && p(x, z, C) && p(x, P, H) && p(x, C, H))) continue;
          }
          (v ? !p(x, H, z) : !p(x, z, H)) || (M[H] = z, E.push(H));
        }
      }
    }
    return M;
  }, y = (x, k, v) => {
    let M = x.cell(v.x, v.z);
    if (M < 0) return M;
    let E = l(k, v.x, v.z);
    if (x.ok[M] && Math.abs(x.H[M] - E) <= 0.2) return M;
    let T = M, z = 1e9, _ = M % x.nx, S = Math.floor(M / x.nx);
    for (let L = -1; L <= 1; L++) for (let R = -1; R <= 1; R++) {
      let I = _ + R, F = S + L;
      if (I < 0 || F < 0 || I >= x.nx || F >= x.nz) continue;
      let D = F * x.nx + I;
      if (!x.ok[D] || Math.abs(x.H[D] - E) > 0.7) continue;
      let H = x.at(D), C = Math.hypot(H.x - v.x, H.z - v.z) + Math.abs(x.H[D] - E) * 2;
      C < z && (z = C, T = D);
    }
    return T;
  };
  return { rooms: s, dyn: n, ground: c, roomAt: i, heightIn: l, grid: u, path: (x, k, v) => {
    let M = u(x), E = y(M, s[x], k), T = y(M, s[x], v);
    if (E < 0 || T < 0 || E === T || !M.ok[E] || !M.ok[T]) return null;
    let z = g(M, T, true);
    if (z[E] < 0) return null;
    let _ = z[E], S = z[_];
    return S >= 0 && S !== _ && S - _ === _ - E && (_ = S), M.at(_);
  }, reach: (x) => {
    let k = u(x), v = s[x].R, M = k.cell(v.cx, v.z0 - 1.5), E = g(k, M), T = g(k, M, true), z = 0, _ = 0, S = 0, L = [];
    for (let F = 0; F < k.ok.length; F++) k.ok[F] && (z++, E[F] < 0 ? (_++, L.length < 4 && L.push({ ...k.at(F), why: "unreachable" })) : T[F] < 0 && (S++, L.length < 4 && L.push({ ...k.at(F), why: "no way out" })));
    let R = 0, I = 0;
    for (let F = 0; F < k.H.length; F++) k.ok[F] && (R = Math.min(R, k.H[F]), I = Math.max(I, k.H[F]));
    return { cells: z, lost: _, trapped: S, bad: L, lo: R, hi: I };
  }, set(x, k) {
    k = clamp01(k), n[x] !== k && (n[x] = k, r++);
  }, get ver() {
    return r;
  } };
}

const DEG = Math.PI / 180;

// pq1melody (Roy 19.11, "the first PQ's geography is a bit broken, stuck places like a wall you must walk around, e.g. at the
// melody"): the grove's raised and sunken floors had sheer sides (1.4-2.2 m cliffs) toward the places the tasks send the party:
// the flute stones' stands faced the pit and the way in with a cliff, the pit (the echo stone, the middle listening stone) could
// be left only to the south, the glade's two terraces showed a wall to the middle walk (the goat kid to the altar ran ~43 m round
// for 14 m straight), the hollow (the song reed) opened only east, the stream's two channel beds ended in a step at the bridge
// and the spring's knoll faced the room with a cliff. The same shapes and heights, each now sloped (soft) on those sides too,
// the corner between two soft sides rounded (featAt), so no ramp ends in a sheer side where two slopes meet.

export const RELIEF = { rootbound: { gr_glade: [{ r: [-1, 0.2, -0.32, 1], h: 2.2, sl: 4.5, soft: "se" }, { r: [0.32, 0.05, 1, 1], h: 2.2, sl: 4.5, soft: "sw" }, { r: [-1, -0.75, -0.45, -0.25], h: -1.8, sl: 3.6, soft: "ens" }], gr_stones: [{ r: [-0.5, -0.35, 0.5, 0.3], h: -1.6, sl: 4, soft: "nsew" }, { r: [-1, 0.45, -0.5, 1], h: 1.4, sl: 3, soft: "se" }, { r: [0.5, 0.45, 1, 1], h: 1.4, sl: 3, soft: "sw" }], gr_stream: [{ r: [-1, -0.12, -0.3, 0.2], h: -0.9, sl: 1.8, soft: "nse" }, { r: [0.3, -0.12, 1, 0.2], h: -0.9, sl: 1.8, soft: "nsw" }, { r: [0.4, 0.5, 1, 1], h: 1.8, sl: 3.6, soft: "sw" }], gr_heart: [{ d: [0, 0.1, 5.5], h: -1.5, sl: 3.4 }, { g: [0.72, 1, 60, 125], h: 1.8, sl: 0, sa: 4 }, { g: [0.72, 1, 235, 300], h: 1.8, sl: 0, sa: 4 }] }, kabeiroi: { fg_pressure: [{ r: [-1, 0.3, -0.3, 1], h: 2, sl: 4, soft: "s" }, { r: [0.3, 0.3, 1, 1], h: 2, sl: 4, soft: "s" }, { r: [-0.4, -0.5, 0.4, 0.05], h: -1.6, sl: 3.2, soft: "s" }], fg_galleries: [{ r: [-1, -0.2, -0.4, 0.65], h: 2.4, sl: 4.8, soft: "s" }, { r: [0.4, -0.2, 1, 0.45], h: -2, sl: 4, soft: "n" }, { r: [-0.3, 0.35, 0.3, 0.7], h: 1.2, sl: 2.4, soft: "s" }], fg_casting: [{ r: [-0.6, -0.45, 0.6, 0.25], h: -1.8, sl: 3.6, soft: "s" }, { r: [-1, -0.6, -0.72, 0.4], h: 1.6, sl: 3.2, soft: "n" }, { r: [0.72, -0.6, 1, 0.4], h: 1.6, sl: 3.2, soft: "n" }], fg_hall: [{ g: [0.74, 1, 55, 125], h: 2, sl: 0, sa: 4.5 }, { g: [0.74, 1, 235, 305], h: 2, sl: 0, sa: 4.5 }, { r: [-0.5, -0.52, -0.22, -0.24], h: -3, sl: 4, soft: "e", dyn: "c0" }, { r: [0.22, -0.52, 0.5, -0.24], h: -3, sl: 4, soft: "w", dyn: "c1" }, { r: [-0.14, 0.3, 0.14, 0.58], h: -3, sl: 4, soft: "s", dyn: "c2" }] }, anemoi: { sc_atria: [{ r: [-1, -0.05, -0.38, 0.55], h: -1.4, sl: 2.8, soft: "e" }, { r: [0.38, -0.05, 1, 0.55], h: -1.4, sl: 2.8, soft: "w" }, { r: [-0.3, 0.62, 0.3, 0.86], h: 1.5, sl: 3, soft: "s" }], sc_mosaics: [{ r: [-1, 0.5, -0.3, 1], h: 1.6, sl: 3.2, soft: "s" }, { r: [0.3, 0.5, 1, 1], h: 1.6, sl: 3.2, soft: "s" }, { r: [-0.45, -0.4, 0.45, 0.1], h: -1.2, sl: 2.4, soft: "ns" }], sc_channels: [{ r: [-1, -0.2, 0.1, 0.05], h: -1.3, sl: 2.6, soft: "ns" }, { r: [-0.1, 0.4, 1, 0.62], h: -1.3, sl: 2.6, soft: "ns" }, { r: [-1, 0.6, -0.62, 1], h: 1.6, sl: 3.2, soft: "e" }], sc_court: [{ g: [0.76, 1, 50, 130], h: 1.7, sl: 0, sa: 4 }, { g: [0.76, 1, 230, 310], h: 1.7, sl: 0, sa: 4 }, { d: [0, 0.62, 3.2], h: 1.7, sl: 3.4 }] }, helike: { lb_courts: [{ r: [-1, -0.95, -0.3, -0.5], h: -1.8, sl: 3.6, soft: "e" }, { r: [0.35, -0.2, 1, 0.12], h: 1.8, sl: 3.6, soft: "w" }, { r: [-0.2, 0.62, 0.2, 0.9], h: 1.2, sl: 2.4, soft: "ew" }], lb_mural: [{ r: [-0.55, -0.45, 0.55, 0.05], h: -1.6, sl: 3.2, soft: "n" }, { r: [-1, 0.4, -0.3, 1], h: 1.5, sl: 3, soft: "s" }, { r: [0.3, 0.4, 1, 1], h: 1.5, sl: 3, soft: "s" }], lb_oaths: [{ r: [-1, 0.05, -0.2, 0.6], h: 1.6, sl: 3.2, soft: "s" }, { r: [0.15, 0.4, 1, 0.95], h: -1.7, sl: 3.4, soft: "w" }], lb_heart: [{ g: [0.78, 1, 62, 118], h: 1.8, sl: 0, sa: 4 }, { g: [0.78, 1, 242, 298], h: 1.8, sl: 0, sa: 4 }, { r: [-0.62, -0.3, -0.34, -0.02], h: -3, sl: 4, soft: "e", dyn: "c0" }, { r: [0.34, -0.3, 0.62, -0.02], h: -3, sl: 4, soft: "w", dyn: "c1" }, { r: [-0.14, -0.74, 0.14, -0.46], h: -3, sl: 4, soft: "n", dyn: "c2" }] }, starfall: { lm_threads: [{ r: [-1, 0.1, -0.4, 0.75], h: 2.4, sl: 4.8, soft: "s" }, { r: [0.4, 0.1, 1, 0.75], h: 1.2, sl: 2.4, soft: "w" }, { r: [-0.3, 0.68, 0.3, 0.9], h: 1.2, sl: 2.4, soft: "ew" }], lm_timeline: [{ r: [-1, 0.5, -0.35, 1], h: 1.6, sl: 3.2, soft: "s" }, { r: [0.35, 0.5, 1, 1], h: 1.6, sl: 3.2, soft: "s" }, { r: [-0.5, -0.5, 0.5, -0.05], h: 1, sl: 2, soft: "ew" }], lm_anchors: [{ r: [-1, 0, -0.3, 0.55], h: 2, sl: 4, soft: "s" }, { r: [0.3, 0.2, 1, 0.75], h: 1.2, sl: 2.4, soft: "w" }], lm_loom: [{ d: [0, 0.05, 5], h: 1.6, sl: 3.2 }, { g: [0.8, 1, 60, 120], h: 1.6, sl: 0, sa: 4 }, { g: [0.8, 1, 240, 300], h: 1.6, sl: 0, sa: 4 }] } };

const clamp01 = (t) => t < 0 ? 0 : t > 1 ? 1 : t;
