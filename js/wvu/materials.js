// World visual upgrade, the ground material library: terrain sheet 02, concepts 9-40 (#M09-#M40; the water ones, #M01-#M08,
// are shaders in js/wvu/water.js). Roy 06.11 brief, section 6, and Phase 2 (Roy 07.11: "each a real tileable material").
// Every material is painted here in code on a wrapping 128 x 128 canvas (kit.js Pix: all coordinates wrap, so the tile has
// no seam by construction): an 8 x 8 m tile at the kit's 16 texels per metre, in the world's five-step tone ramp
// (worldpal.js TONES), small deliberate clusters (blades, pebbles, setts, cracks) rather than noise.
// Orientation: the ground shader (js/wvu/terrain.js) samples them on the screen's own pixel axes (the game camera's yaw is
// fixed at 45 degrees), so a canvas row runs left-right on screen and row 0 is the far (upper) side: a grass blade painted
// upright stands upright on screen, its lit tip up.
// All 32 go into one texture array (one sampler, one draw path): GROUND_LAYERS gives each id its layer; layerMean() the
// average colour the shader uses to keep the world's own colour drift (vertex colours) on top of the painted pattern.
import * as THREE from '../three.module.min.js';
import { Pix, rng, tones, PAINT } from './kit.js';

export const MAT_PX = 128, MAT_M = 8; // texels per side, metres per side
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const hash2 = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrapD = (a, L) => { a = ((a % L) + L) % L; return a > L / 2 ? a - L : a; };

// periodic value noise on the torus (period = size / cell texels), smooth, 0..1
function pnoise(R, w, h, cell) {
  const nx = Math.max(1, Math.round(w / cell)), ny = Math.max(1, Math.round(h / cell)), g = new Float32Array(nx * ny).map(() => R());
  return (x, y) => {
    const fx = x / w * nx, fy = y / h * ny, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const G = (i, j) => g[((j % ny + ny) % ny) * nx + ((i % nx + nx) % nx)];
    return (G(ix, iy) * (1 - tx) + G(ix + 1, iy) * tx) * (1 - ty) + (G(ix, iy + 1) * (1 - tx) + G(ix + 1, iy + 1) * tx) * ty;
  };
}
// Voronoi cells on the torus: points on a jittered nx x ny grid (some dropped or doubled for mixed sizes); per texel the
// nearest cell id, the gap to the second nearest (0 on a border) and the distance to its own point
function voronoi(P, R, nx, ny, o = {}) {
  const jit = o.jit ?? .8, sy = o.sy ?? 1, pts = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (o.drop && R() < o.drop) continue;
    const n = o.extra && R() < o.extra ? 2 : 1;
    for (let k = 0; k < n; k++) pts.push({ x: (i + .5 + (o.stagger ? (j % 2) * .5 : 0) + (R() - .5) * jit) * P.w / nx, y: (j + .5 + (R() - .5) * jit) * P.h / ny, t: R(), h: R(), s: R() });
  }
  const cw = P.w / nx, ch = P.h / ny, grid = new Map();
  for (let k = 0; k < pts.length; k++) { const p = pts[k], key = (Math.floor(((p.y % P.h) + P.h) % P.h / ch) % ny) * nx + (Math.floor(((p.x % P.w) + P.w) % P.w / cw) % nx); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k); }
  const id = new Int32Array(P.w * P.h), gap = new Float32Array(P.w * P.h), d0 = new Float32Array(P.w * P.h);
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
    const ci = Math.floor(x / cw), cj = Math.floor(y / ch); let d1 = 1e9, d2 = 1e9, best = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const L = grid.get((((cj + dj) % ny + ny) % ny) * nx + (((ci + di) % nx + nx) % nx)); if (!L) continue;
      for (const k of L) { const p = pts[k], dx = wrapD(x + .5 - p.x, P.w), dy = wrapD(y + .5 - p.y, P.h) * sy, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; best = k; } else if (d < d2) d2 = d; }
    }
    const q = y * P.w + x; id[q] = best; gap[q] = Math.sqrt(d2) - Math.sqrt(d1); d0[q] = Math.sqrt(d1);
  }
  return { pts, id, gap, d0, at: (x, y) => { const xx = ((x % P.w) + P.w) % P.w, yy = ((y % P.h) + P.h) % P.h; return yy * P.w + xx; } };
}
// rounded stones from a Voronoi: each lit on its upper-left rim, shaded on the lower-right, joints in J (tones), the
// stone's tone from tone(p) (a 5-tone ramp); moss(p, x, y) may colour a joint texel
function stones(P, V, tone, J, o = {}) {
  const jw = o.joint ?? 1.1;
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
    const q = y * P.w + x, e = V.gap[q], p = V.pts[V.id[q]];
    if (e < jw) { const m = o.moss ? o.moss(p, x, y, e) : null; P.set(x, y, m || J[hash2(x, y) < .3 ? 2 : hash2(x + 7, y) < .15 ? 0 : 1]); continue; }
    const C = tone(p), lo = V.id[V.at(x - 1, y)] !== V.id[q] || V.id[V.at(x, y - 1)] !== V.id[q], up = V.id[V.at(x + 1, y)] !== V.id[q] || V.id[V.at(x, y + 1)] !== V.id[q];
    const lo2 = !lo && (V.id[V.at(x - 1, y - 1)] !== V.id[q]), up2 = !up && (V.id[V.at(x + 1, y + 1)] !== V.id[q] || V.id[V.at(x, y + 2)] !== V.id[q]);
    let c = lo ? C[3] : up ? C[1] : lo2 && e < jw + 2 ? mix3(C[2], C[3], .5) : up2 ? mix3(C[2], C[1], .5) : C[2];
    if (o.flat && !lo && !up && V.d0[q] < (o.flat * (.6 + p.s * .5))) c = mix3(c, C[4], .45); // worn, polished top
    if (!lo && !up && ((x * 5 + y * 3 + V.id[q]) % (o.pit ?? 31)) === 0) c = C[1];
    P.set(x, y, c);
  }
}
// a grass blade: a column of h texels from (x, y) upward (row y is the root), leaning by `lean` over its height
function blade(P, x, y, h, lean, C, lit = 4) {
  for (let k = 0; k < h; k++) { const t = k / Math.max(1, h - 1), xx = x + Math.round(lean * t), c = k === h - 1 ? C[lit] : k === 0 ? C[1] : t > .55 ? C[3] : C[2]; P.set(xx, y - k, c); }
  P.blend(x, y + 1, C[0], .55); // a pixel of shade under its root
}
const flower = (P, x, y, petal, mid) => { P.set(x, y, mid); P.set(x - 1, y, petal); P.set(x + 1, y, petal); P.set(x, y - 1, petal); P.blend(x, y + 1, [40, 50, 30], .3); };

// ------------------------------------------------------------------ the painters, one per concept (#M09-#M40)
const grassField = (base, o = {}) => (P, R) => {
  const C = tones(base), N = pnoise(R, P.w, P.h, 16), N2 = pnoise(R, P.w, P.h, 6);
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .7 + N2(x, y) * .3; P.set(x, y, n < .33 ? C[1] : n > .68 ? C[3] : C[2]); }
  if (o.soil) { const S = tones(o.soil), M = pnoise(R, P.w, P.h, 24); for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) if (M(x, y) > (o.soilAt ?? .7)) P.set(x, y, S[(x * 7 + y * 3) % 5 === 0 ? 1 : 2]); }
  const n = P.w * P.h * (o.dens ?? .16);
  for (let i = 0; i < n; i++) { const x = Math.floor(R() * P.w), y = Math.floor(R() * P.h), cool = o.cool && R() < .14; blade(P, x, y, 2 + Math.floor(R() * (o.h ?? 4)), (R() - .5) * 2.4, cool ? tones(o.cool) : C, R() < .5 ? 4 : 3); }
  if (o.flowers) for (let i = 0; i < P.w * P.h * o.flowers[0]; i++) { const f = o.flowers[1][Math.floor(R() * o.flowers[1].length)]; flower(P, R() * P.w, R() * P.h, tones(f)[3], tones(f)[4]); }
};
export const MATERIALS = {
  // grasses
  M09: { name: 'Bright Meadow Grass', paint: grassField('#6f9a45', { dens: .2, h: 4, cool: '#5e8f5e', flowers: [.0035, ['#f2f0e6', '#f0d25a', '#b9a3e3']] }) },
  M10: { name: 'Dry Sun Grass', paint: (P, R) => {
    const S = tones('#9a8a5c'), C = tones('#b0a052'), G = tones('#8e9552'), N = pnoise(R, P.w, P.h, 12); // (round 2b: straw with green in it, not mustard)
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) P.set(x, y, N(x, y) < .4 ? S[1] : S[2]);
    for (let i = 0; i < P.w * P.h / 26; i++) { const x = Math.floor(R() * P.w), y = Math.floor(R() * P.h), n = 3 + Math.floor(R() * 3), h = 3 + Math.floor(R() * 4); P.patch(x, y + 1, 1, C[0], R, .5); const Cb = R() < .35 ? G : C; for (let k = 0; k < n; k++) blade(P, x + k - (n >> 1), y, h - Math.abs(k - (n >> 1)), (k - (n - 1) / 2) * 1.6, Cb, R() < .6 ? 4 : 3); }
    for (let i = 0; i < P.w * P.h / 900; i++) { const x = R() * P.w, y = R() * P.h; P.patch(x, y, 1, tones('#b5ad9c')[2], R); P.set(x - 1, y - 1, tones('#b5ad9c')[4]); }
  } },
  M11: { name: 'Dark Forest Grass', paint: (P, R) => {
    grassField('#3f6a37', { dens: .14, h: 3, soil: '#4a4632', soilAt: .8 })(P, R); // (round 2b: olive-brown soil; the red-brown read as blood under the world's tint)
    const F = tones('#4f7d3a');
    for (let i = 0; i < P.w * P.h / 420; i++) { const x = R() * P.w, y = R() * P.h, L = 5 + Math.floor(R() * 4); for (let k = 0; k < L; k++) { P.set(x, y - k, F[k > L - 2 ? 4 : 2]); if (k % 2 === 0 && k > 0) { P.set(x - 1 - (k >> 2), y - k + 1, F[3]); P.set(x + 1 + (k >> 2), y - k + 1, F[1]); } } } // fern fronds
    const Lf = ['#7a6a3e', '#8f7a46', '#6a5a38'].map(tones);
    for (let i = 0; i < P.w * P.h / 260; i++) { const c = Lf[Math.floor(R() * 3)]; const x = R() * P.w, y = R() * P.h; P.set(x, y, c[3]); P.set(x + 1, y, c[2]); P.blend(x, y + 1, c[0], .6); } // fallen leaves
  } },
  M12: { name: 'Mossy Ground', paint: (P, R) => {
    // moss cushions over dark soil, a few grey stones half sunk in it, each cushion lit on its upper-left
    const M = tones('#5f8a3a'), S = tones('#9d978a'), D = tones('#4a4532'), N = pnoise(R, P.w, P.h, 12), N2 = pnoise(R, P.w, P.h, 4);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .7 + N2(x, y) * .3, up = N(x - 1, y - 1) * .7 + N2(x - 1, y - 1) * .3; P.set(x, y, n < .36 ? D[(x * 3 + y) % 7 ? 2 : 1] : n < .42 ? M[0] : up < .42 ? M[4] : n > .7 ? M[3] : M[2]); }
    for (let i = 0; i < 12; i++) { const x = R() * P.w, y = R() * P.h, w = 3 + Math.floor(R() * 4), h = 2 + Math.floor(R() * 3); for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) P.set(x + xx, y + yy, yy === 0 ? S[4] : yy === h - 1 ? S[1] : xx === w - 1 ? S[1] : S[2]); P.set(x + 1, y, M[3]); }
    for (let i = 0; i < P.w * P.h / 300; i++) blade(P, R() * P.w, R() * P.h, 2 + Math.floor(R() * 2), (R() - .5) * 2, M);
  } },
  M13: { name: 'Clover Meadow', paint: (P, R) => {
    grassField('#5f9a45', { dens: .12, h: 3 })(P, R);
    const C = tones('#6fae4e');
    for (let i = 0; i < P.w * P.h / 30; i++) { const x = Math.floor(R() * P.w), y = Math.floor(R() * P.h); P.set(x, y - 1, C[4]); P.set(x - 1, y, C[3]); P.set(x + 1, y, C[2]); P.set(x, y, C[3]); P.blend(x, y + 1, C[0], .6); }
    for (let i = 0; i < P.w * P.h / 260; i++) { const x = R() * P.w, y = R() * P.h, w = tones('#f1eee6'), p = tones('#e7b9c9'); P.set(x, y, w[4]); P.set(x + 1, y, w[3]); P.set(x, y - 1, R() < .3 ? p[3] : w[4]); P.set(x + 1, y - 1, w[3]); }
  } },
  M14: { name: 'Ancient Garden Grass', paint: (P, R) => {
    grassField('#6a9a48', { dens: .18, h: 5, cool: '#5c8d62', flowers: [.0025, ['#e9a7c6', '#f2f0e6', '#d86f9a']] })(P, R);
    const Lv = tones('#8f74c9');
    for (let i = 0; i < P.w * P.h / 700; i++) { const x = Math.floor(R() * P.w), y = Math.floor(R() * P.h); for (let s = 0; s < 3; s++) { const xx = x + s * 2 - 2, h = 4 + Math.floor(R() * 3); blade(P, xx, y + 2, 3, 0, tones('#5b7f45')); for (let k = 0; k < h; k++) P.set(xx, y - k, Lv[k === h - 1 ? 4 : k % 2 ? 3 : 1]); } } // lavender
    const Mb = tones('#e4ddcf');
    for (let i = 0; i < 2; i++) { const x = R() * P.w, y = R() * P.h, w = 6 + R() * 6; for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < w; xx++) P.set(x + xx, y + yy, yy === 0 ? Mb[4] : yy === 2 ? Mb[1] : Mb[2]); } // a fallen marble fragment
  } },
  // earths
  M15: { name: 'Dirt Path', paint: (P, R) => {
    const C = tones('#b49470'), N = pnoise(R, P.w, P.h, 14), N2 = pnoise(R, P.w, P.h, 5);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .65 + N2(x, y) * .35; P.set(x, y, n < .3 ? C[1] : n > .7 ? C[3] : C[2]); }
    const S = ['#a39a8c', '#8c8273', '#c2b6a2'].map(tones);
    for (let i = 0; i < P.w * P.h / 70; i++) { const s = S[Math.floor(R() * 3)], x = Math.floor(R() * P.w), y = Math.floor(R() * P.h), w = 1 + Math.floor(R() * 2); for (let k = 0; k < w; k++) { P.set(x + k, y, s[3]); P.set(x + k, y + 1, s[1]); } P.blend(x + w, y + 1, C[0], .5); P.blend(x, y + 2, C[0], .5); }
    for (let i = 0; i < P.w * P.h / 4000; i++) { const x = R() * P.w, y = R() * P.h; for (let k = 0; k < 4; k++) blade(P, x + k * 2 - 3, y, 2 + Math.floor(R() * 2), (k - 1.5), tones('#7a944a')); }
  } },
  M16: { name: 'Packed Earth', paint: (P, R) => {
    const C = tones('#a5835c'), N = pnoise(R, P.w, P.h, 20), N2 = pnoise(R, P.w, P.h, 4);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .7 + N2(x, y) * .3; P.set(x, y, n < .32 ? C[1] : n > .66 ? C[3] : C[2]); }
    for (let i = 0; i < 18; i++) { let x = R() * P.w, y = R() * P.h, a = R() * 6.28; for (let k = 0; k < 8 + R() * 10; k++) { P.set(x, y, C[0]); P.set(x + 1, y + 1, C[3]); a += (R() - .5) * 1.2; x += Math.cos(a); y += Math.sin(a); } } // hairline cracks
    for (let i = 0; i < P.w * P.h / 160; i++) { const x = R() * P.w, y = R() * P.h, s = tones('#9b8f7c'); P.set(x, y, s[4]); P.set(x, y + 1, s[1]); }
  } },
  M17: { name: 'Muddy Ground', paint: (P, R) => {
    const C = tones('#6b5034'), N = pnoise(R, P.w, P.h, 12), W = tones('#5d6b66'), Pd = pnoise(R, P.w, P.h, 14);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const n = N(x, y), pd = Pd(x, y);
      if (pd > .76) P.set(x, y, pd > .8 ? (((x + 2 * y) % 9) === 0 ? W[4] : W[2]) : W[1]); // puddles, a rim of wet mud, glints
      else if (pd > .73) P.set(x, y, C[0]);
      else P.set(x, y, n < .35 ? C[1] : n > .7 ? C[3] : C[2]);
    }
    for (let i = 0; i < 12; i++) { const x = R() * P.w, y = R() * P.h; for (const [dx, dy] of [[0, 0], [3, -6]]) { P.patch(x + dx, y + dy, 1, C[0], R); P.set(x + dx, y + dy - 2, C[0]); } } // hoof prints
    for (let i = 0; i < P.w * P.h / 600; i++) blade(P, R() * P.w, R() * P.h, 3 + Math.floor(R() * 3), (R() - .5) * 2, tones('#6f8740'));
  } },
  M18: { name: 'Cracked Dry Soil', paint: (P, R) => {
    const V = voronoi(P, R, 9, 9, { jit: .9, sy: 1.2 }), C = tones('#c9a77a');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const q = y * P.w + x, e = V.gap[q], p = V.pts[V.id[q]]; P.set(x, y, e < 1 ? C[0] : e < 2 ? (V.id[V.at(x, y - 2)] !== V.id[q] ? C[4] : C[1]) : (p.t < .3 ? C[1] : p.t > .8 ? C[3] : C[2])); }
    for (let i = 0; i < 6; i++) { const x = R() * P.w, y = R() * P.h; for (let k = 0; k < 3; k++) blade(P, x + k * 2 - 2, y, 3, (k - 1) * 1.2, tones('#7fa046')); }
  } },
  M19: { name: 'Farmland Soil', paint: (P, R) => {
    const C = tones('#7a5634'), G = tones('#6aa04a'), row = 10;
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const k = y % row; P.set(x, y, k < 2 ? C[3] : k < 7 ? C[2] : k === 9 ? C[1] : C[2]); if (((x * 7 + y * 13) % 37) === 0) P.set(x, y, C[4]); }
    for (let y = 1; y < P.h; y += row) for (let x = 2 + Math.floor(R() * 3); x < P.w; x += 6 + Math.floor(R() * 3)) { if (R() < .15) continue; blade(P, x, y + 1, 3, -1.5, G); blade(P, x + 1, y + 1, 4, 0, G); blade(P, x + 2, y + 1, 3, 1.5, G); }
  } },
  M20: { name: 'Ash Ground', paint: (P, R) => {
    const C = tones('#5d5a5e'), N = pnoise(R, P.w, P.h, 10), N2 = pnoise(R, P.w, P.h, 3), E = tones('#e0702a');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .6 + N2(x, y) * .4; P.set(x, y, n < .3 ? C[0] : n < .45 ? C[1] : n > .72 ? C[3] : C[2]); }
    for (let i = 0; i < P.w * P.h / 120; i++) { const x = R() * P.w, y = R() * P.h, s = tones('#3d3a40'); P.set(x, y, s[3]); P.set(x, y + 1, s[0]); P.set(x + 1, y + 1, s[0]); } // cinders
    for (let i = 0; i < P.w * P.h / 1400; i++) P.set(R() * P.w, R() * P.h, E[3]); // a few embers still alight
  } },
  // sands
  M21: { name: 'Beige Sand', paint: (P, R) => sandRipples(P, R, '#dcc79a', 9, 0) },
  M22: { name: 'Golden Beach Sand', paint: (P, R) => { sandRipples(P, R, '#e3c27a', 11, 1);
    for (let i = 0; i < 9; i++) { const x = R() * P.w, y = R() * P.h, s = tones(R() < .5 ? '#f3e6d8' : '#e8b7a0'); P.set(x, y, s[4]); P.set(x + 1, y, s[3]); P.set(x, y + 1, s[2]); P.set(x + 1, y + 1, s[1]); } } }, // shells
  M23: { name: 'Red Desert Sand', paint: (P, R) => sandRipples(P, R, '#cf6f3c', 13, 2) },
  M24: { name: 'Pebble Shore', paint: (P, R) => { const V = voronoi(P, R, 15, 15, { jit: .9, drop: .15, extra: .3 }), Pal = ['#b9b4aa', '#d8d3c9', '#9b958c', '#c9b79a', '#a3a2a6'].map(tones); stones(P, V, (p) => Pal[Math.floor(p.t * 5)], tones('#d2bd8f'), { joint: 1.5, pit: 41 }); } },
  M25: { name: 'Gravel Ground', paint: (P, R) => {
    const V = voronoi(P, R, 30, 30, { jit: 1, drop: .45 }), Pal = ['#a29d93', '#8c877e', '#bdb6aa'].map(tones);
    stones(P, V, (p) => Pal[Math.floor(p.t * 3)], tones('#9a8467'), { joint: 1.9, pit: 53 });
    for (let i = 0; i < 10; i++) { const x = R() * P.w, y = R() * P.h; for (let k = 0; k < 4; k++) blade(P, x + k * 2 - 3, y, 2 + Math.floor(R() * 3), (k - 1.5) * 1.1, tones('#7d9a4a')); }
  } },
  M26: { name: 'Rocky Ground', paint: (P, R) => {
    // broken rock and boulders bedded in gritty soil, tufts between them (not a paving: half the cells are soil)
    const V = voronoi(P, R, 9, 9, { jit: 1, drop: .1, extra: .25 }), Pal = ['#a7a196', '#b5ad9e', '#8f8a80', '#a39886'].map(tones), Sd = tones('#8a7a62'), G = tones('#7a9a48');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const q = y * P.w + x, p = V.pts[V.id[q]], e = V.gap[q], rr = 2.5 + p.s * 5;
      if (p.t < .45 || V.d0[q] > rr) { P.set(x, y, hash2(x, y) < .12 ? Sd[3] : hash2(x + 1, y) < .1 ? Sd[1] : Sd[2]); continue; }
      const C = Pal[Math.floor(p.h * 4)], up = V.d0[V.at(x + 1, y + 1)] > rr || V.id[V.at(x + 1, y + 1)] !== V.id[q], lo = V.d0[V.at(x - 1, y - 1)] > rr || V.id[V.at(x - 1, y - 1)] !== V.id[q];
      P.set(x, y, e < 1 ? C[0] : lo ? C[4] : up ? C[0] : (((x - p.x) % P.w + P.w * 1.5) % P.w - P.w / 2) + (((y - p.y) % P.h + P.h * 1.5) % P.h - P.h / 2) > rr * .4 ? C[1] : C[2]); // (deltas on the torus)
    }
    for (let i = 0; i < 26; i++) { const x = R() * P.w, y = R() * P.h; for (let k = 0; k < 3; k++) blade(P, x + k * 2 - 2, y, 3 + Math.floor(R() * 2), (k - 1) * 1.3, G); }
  } },
  M27: { name: 'Mountain Stone', paint: (P, R) => {
    const C = tones('#9d988f'), N = pnoise(R, P.w, P.h, 16);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const s = (y + x * .5 + N(x, y) * 10) % 16, f = (x - y * .25 + N(x, y) * 14 + 256) % 32; // (periods that divide the tile)
      P.set(x, y, s < 1 ? C[0] : s < 2.2 ? C[4] : f < 1.4 ? C[1] : s > 12 ? C[1] : f < 11 ? C[3] : C[2]);
    }
    for (let i = 0; i < 20; i++) { let x = R() * P.w, y = R() * P.h; for (let k = 0; k < 10; k++) { P.set(x, y, C[0]); x += R() < .5 ? 1 : 0; y += 1; } }
  } },
  // paving
  M28: { name: 'Cobblestone Road', paint: (P, R) => cobble2(P, R) },
  M29: { name: 'Marble Tile', paint: (P, R) => {
    const C = tones('#ece6da'), V = tones('#a3a6ad'), G = tones('#c9a65a'), s = 32;
    PAINT.marble('#ece6da')(P, R);
    for (let v = 0; v < 6; v++) { let x = R() * P.w, y = R() * P.h; for (let k = 0; k < 60; k++) { P.blend(x, y, V[1], .6); x += R() < .5 ? 1 : (R() < .3 ? -1 : 0); y += R() < .7 ? 1 : 0; } }
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const a = x % s, b = y % s; if (a === 0 || b === 0) P.set(x, y, G[2]); else if (a === 1 || b === 1) P.set(x, y, C[4]); else if (a === s - 1 || b === s - 1) P.set(x, y, C[1]); }
  } },
  M30: { name: 'Greek Mosaic Tile', paint: (P, R) => mosaic(P, R, '#2e5f9e', '#efe6d1', '#c79a3e') },
  M31: { name: 'Temple Ceramic Tile', paint: (P, R) => mosaic(P, R, '#a8432c', '#ead9bd', '#7a2e20', true) },
  M32: { name: 'Clay Courtyard', paint: (P, R) => {
    // hexagonal clay tiles: the Voronoi of a staggered lattice (8 across, 10 rows), moss in some joints
    const V = voronoi(P, R, 8, 10, { jit: 0, stagger: true }), Pal = ['#b86c45', '#c27a50', '#a9623f'].map(tones), G = tones('#7f9a4a');
    stones(P, V, (p) => Pal[Math.floor(p.t * 3)], tones('#8f7d63'), { joint: 1.3, pit: 23, moss: (p, x, y) => (p.h < .3 && hash2(x, y) < .5 ? G[2 + (y % 2)] : null) });
  } },
  // snow and ice
  M33: { name: 'Snow Ground', paint: (P, R) => {
    const C = tones('#e9eef4'), B = tones('#b8c8dc'), N = pnoise(R, P.w, P.h, 18), N2 = pnoise(R, P.w, P.h, 5);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const n = N(x, y) * .7 + N2(x, y) * .3; P.set(x, y, n < .28 ? B[2] : n < .4 ? B[3] : n > .7 ? C[3] : C[2]); }
    for (let i = 0; i < P.w * P.h / 200; i++) P.set(R() * P.w, R() * P.h, [255, 255, 255]);
    for (let i = 0; i < 5; i++) { const x = R() * P.w, y = R() * P.h; for (let k = 0; k < 3; k++) blade(P, x + k * 2 - 2, y, 3 + Math.floor(R() * 2), (k - 1) * 1.4, tones('#a49a6c')); }
  } },
  M34: { name: 'Trampled Snow', paint: (P, R) => {
    MATERIALS.M33.paint(P, R); const B = tones('#a9bad0');
    for (let i = 0; i < 22; i++) { let x = R() * P.w, y = R() * P.h; const dx = R() < .5 ? 3 : -3; for (let k = 0; k < 5; k++) { const sx = x + (k % 2) * dx; for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 2; xx++) P.set(sx + xx, y + yy, yy === 0 ? B[1] : B[2]); P.set(sx, y + 4, tones('#ffffff')[2]); y -= 7; } }
  } },
  M35: { name: 'Blue Ice', paint: (P, R) => {
    const V = voronoi(P, R, 5, 5, { jit: .9 }), C = tones('#7fb6dc');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const q = y * P.w + x, e = V.gap[q], p = V.pts[V.id[q]], f = (x * .6 - y + p.t * 40 + 400) % 26; P.set(x, y, e < .9 ? C[4] : e < 2 ? C[3] : f < 2 ? C[3] : p.t < .4 ? C[1] : C[2]); }
    for (let i = 0; i < 14; i++) { let x = R() * P.w, y = R() * P.h, a = R() * 6.28; for (let k = 0; k < 14; k++) { P.set(x, y, [235, 248, 255]); a += (R() - .5) * .8; x += Math.cos(a); y += Math.sin(a); } }
  } },
  M36: { name: 'Cracked Ice', paint: (P, R) => {
    const V = voronoi(P, R, 6, 6, { jit: .9, drop: .1 }), C = tones('#9cc6e2'), W = tones('#2d5a7a');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const q = y * P.w + x, e = V.gap[q], p = V.pts[V.id[q]]; P.set(x, y, e < 1.6 ? W[1] : e < 2.6 ? (V.id[V.at(x, y + 3)] !== V.id[q] ? C[0] : C[4]) : V.d0[q] < 6 ? C[4] : p.t < .5 ? C[2] : C[3]); }
  } },
  // fire and the deep earth (generated; used only where a region calls for them)
  M37: { name: 'Lava Surface', emissive: true, paint: (P, R) => {
    const V = voronoi(P, R, 7, 7, { jit: .8 }), C = tones('#3a3236'), L = tones('#f08a2a');
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const q = y * P.w + x, e = V.gap[q]; P.set(x, y, e < 1.5 ? L[4] : e < 3 ? L[2] : e < 4 ? tones('#a33a1c')[2] : V.id[V.at(x - 1, y - 1)] !== V.id[q] ? C[3] : C[2]); }
  } },
  M38: { name: 'Ember Fire Ground', emissive: true, paint: (P, R) => {
    MATERIALS.M20.paint(P, R); const L = tones('#f0762a');
    for (let i = 0; i < 40; i++) { const x = R() * P.w, y = R() * P.h; P.patch(x, y, 1 + Math.floor(R() * 2), L[2], R); P.set(x, y, L[4]); }
  } },
  M39: { name: 'Obsidian Rock', paint: (P, R) => {
    const V = voronoi(P, R, 6, 6, { jit: 1, sy: .7 }), C = tones('#2e2a30'), H = tones('#5e5466'); // (round 2b: a dull glint, not violet neon; shading deltas on the torus, so no seam at the wrap)
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { const q = y * P.w + x, e = V.gap[q], p = V.pts[V.id[q]], wd = (d, n) => ((d % n) + n * 1.5) % n - n / 2, f = (wd(x - p.x, P.w) * (p.t - .5) + wd(y - p.y, P.h) * .8); P.set(x, y, e < 1 ? C[0] : e < 2 && V.id[V.at(x, y + 2)] !== V.id[q] ? H[3] : f > 4 ? C[3] : f < -6 ? C[1] : C[2]); }
  } },
  M40: { name: 'Wooden Dock Planks', paint: (P, R) => {
    const C = tones('#8f6a45'), ph = 8;
    for (let y = 0; y < P.h; y++) { const r = Math.floor(y / ph), off = (r * 37) % 64, t = ((r * 2654435761) >>> 0) / 4294967296; for (let x = 0; x < P.w; x++) {
      const k = y % ph, end = (x + off) % 64; let c = k === 0 ? C[0] : k === 1 ? C[3] : k === ph - 1 ? C[1] : t < .3 ? mix3(C[2], C[1], .5) : C[2];
      if (k > 1 && k < ph - 1 && ((x * 3 + r * 11) % 19) === 0) c = C[1];
      if (end === 0) c = C[0]; if ((end === 2 || end === 61) && (k === 3 || k === 5)) c = tones('#606a70')[3];
      P.set(x, y, c); } }
  } },
};
function sandRipples(P, R, base, period, seed) {
  const C = tones(base), N = pnoise(R, P.w, P.h, 32), N2 = pnoise(R, P.w, P.h, 8), Mk = pnoise(R, P.w, P.h, 16);
  // (round 2b: the ripples come in patches, crests and troughs a half-step off the sand, not ruled lines)
  const lit = mix3(C[2], C[3], .55), hi = mix3(C[2], C[4], .45), lo = mix3(C[2], C[1], .55), mid = mix3(C[2], C[1], .3);
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
    const w = (y + Math.sin((x / P.w) * Math.PI * 2 * 2 + seed) * 3 + N(x, y) * 10) % period, n = N2(x, y), on = Mk(x, y) > .42;
    P.set(x, y, on && w < 1 ? lit : on && w < 2 ? hi : on && w > period - 2 ? lo : n < .3 ? mid : C[2]);
  }
  for (let i = 0; i < P.w * P.h / 50; i++) P.set(R() * P.w, R() * P.h, R() < .5 ? C[3] : C[1]); // grains
}
// the cobbles, round two (Roy 07.11 on Phase 1: "too uniform"): mixed stone sizes, six stone colours, worn polished tops
// along a periodic wheel track, moss in the joints where the street is damp
function cobble2(P, R) {
  const V = voronoi(P, R, 19, 22, { jit: .7, stagger: true, drop: .1, extra: .22, sy: 1.1 });
  const Pal = ['#bdb19a', '#c8bca4', '#a89f92', '#c4a983', '#9fa1a0', '#b6a48a'].map(tones), J = tones('#7d705c'), M = tones('#6f8f45');
  const W = pnoise(R, P.w, P.h, 32);
  stones(P, V, (p) => Pal[Math.floor(p.t * Pal.length)], J, {
    joint: 1.2, pit: 27, flat: 0,
    moss: (p, x, y, e) => { const w = W(x, y); return w > .8 && e < .9 && hash2(x, y) < .6 ? M[1 + (hash2(x + 3, y) < .3 ? 2 : 0)] : null; },
  });
  for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) { // the worn track: tops polished one tone lighter in two bands
    const q = y * P.w + x; if (V.gap[q] < 2.2) continue; const band = Math.abs(wrapD(y - 40, 64)); if (band < 9 && V.d0[q] < 3.2) { const c = P.get(x, y); P.set(x, y, mix3(c, [255, 250, 238], .18)); }
  }
}
// a pavement of square tesserae (2 texels) with a meander border band and a rosette or palmette in the field
function mosaic(P, R, ink, ground, accent, ceramic = false) {
  const I = tones(ink), G = tones(ground), A = tones(accent), N = P.w;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const tx = Math.floor(x / 2), ty = Math.floor(y / 2), grout = (x % 2 === 1 && y % 2 === 1) ? .82 : 1;
    let c = G[2 + ((tx * 7 + ty * 3) % 5 === 0 ? 1 : 0)];
    const bx = Math.min(tx, 63 - tx), by = Math.min(ty, 63 - ty), b = Math.min(bx, by);
    if (b < 2) c = I[2];
    else if (b >= 3 && b < 9) { // the meander (Greek key) band, period 8 tesserae
      const along = bx < by ? ty : tx, across = b - 3, u = ((along % 8) + 8) % 8, v = across;
      const key = (v === 0) || (v === 5 && u < 6) || (u === 0 && v < 5) || (v === 2 && u > 1 && u < 6) || (u === 5 && v > 1 && v < 6) || (u === 2 && v > 1 && v < 4);
      c = key ? I[2] : G[3];
    } else if (b === 10) c = A[2];
    else if (b > 12) { // the field: an eight-petal rosette (mosaic) or a palmette fan (ceramic)
      const cx = tx - 31.5, cy = ty - 31.5, r = Math.hypot(cx, cy), a = Math.atan2(cy, cx);
      if (!ceramic) { const pet = Math.abs(Math.cos(a * 4)) * 14 + 4; c = r < 3 ? A[3] : r < pet ? (r < pet - 2 ? I[3] : I[1]) : r < 19 && r > 17 ? A[2] : c; }
      else { const fan = cy < 4 && Math.abs(Math.cos(a * 7)) > .5 && r < 15 && r > 4; c = fan ? (r > 12 ? A[1] : I[3]) : (r < 4 && cy > -2 ? A[2] : (cy > 4 && cy < 12 && Math.abs(cx) < 2 + (cy - 4) * .4 ? I[2] : c)); }
    }
    P.set(x, y, c.map((v) => v * grout));
  }
}

export const GROUND_IDS = Object.keys(MATERIALS);
export const GROUND_LAYERS = Object.fromEntries(GROUND_IDS.map((id, i) => [id, i]));
const PIX = new Map();
// the painted pixels of one material (cached), a Pix of MAT_PX x MAT_PX
export function materialPix(id) {
  if (!PIX.has(id)) { const P = new Pix(MAT_PX, MAT_PX); MATERIALS[id].paint(P, rng(1000 + GROUND_LAYERS[id] * 77)); PIX.set(id, P); }
  return PIX.get(id);
}
export function layerMean(id) { const P = materialPix(id), m = [0, 0, 0]; for (let i = 0; i < P.d.length; i += 3) { m[0] += P.d[i]; m[1] += P.d[i + 1]; m[2] += P.d[i + 2]; } const n = P.d.length / 3; return m.map((v) => v / n / 255); }
let ARR = null;
// every ground material in one texture array (layer = GROUND_LAYERS[id]); nearest when magnified, trilinear mipmaps
// when minified (no shimmer far off), raw colours like the vertex-coloured world (NoColorSpace)
export function groundArray() {
  if (ARR) return ARR;
  const L = GROUND_IDS.length, data = new Uint8Array(MAT_PX * MAT_PX * 4 * L);
  GROUND_IDS.forEach((id, l) => { const P = materialPix(id), o = l * MAT_PX * MAT_PX * 4; for (let p = 0, q = o; p < P.d.length; p += 3, q += 4) { data[q] = Math.min(255, P.d[p]); data[q + 1] = Math.min(255, P.d[p + 1]); data[q + 2] = Math.min(255, P.d[p + 2]); data[q + 3] = 255; } });
  const t = new THREE.DataArrayTexture(data, MAT_PX, MAT_PX, L);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.needsUpdate = true; t.name = 'wvu:ground-array';
  ARR = t; return t;
}
// a plain repeating texture of one material (the gallery, kit pieces such as floors)
export function materialTexture(id) {
  const P = materialPix(id), cv = P.canvas(), t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false;
  t.name = 'wvu:' + id; t.userData.pix = P; t.userData.metres = [MAT_M, MAT_M]; return t;
}
