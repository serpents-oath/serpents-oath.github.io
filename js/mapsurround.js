// Roy 10.11 (bug C): "at MAXIMUM ZOOM OUT it looks like there is more map around (sea or land, whichever you connect properly) even
// though in practice there will be an invisible boundary."
// surroundCanvas(img) -> ONE cached pre-rendered canvas that the big map (ui.js openMap) lays behind the map picture, in the picture's
// own frame, so it turns with the same VIEW_YAW and zooms with the same scale: the area outside the real world, 1.5 map-widths on every
// side, at an eighth of the map's resolution (one canvas pixel = SURR.cell map pixels: the chunky pixel look of the map itself).
// What is painted, per edge, from the map's own border pixels (nothing is fetched, one pass of ~260 k cells, time-sliced: 8 ms a turn, so the map opens at once and the surround fades in when ready):
//   * a border that is SEA (bluish pixels) goes on as sea: from the colour the map ends with, a soft gradient into deep blue, a few
//     engraved wave lines and pixel noise like the map's, far islands (dark teal, a light shore ring) and faint clouds further out;
//   * a border that is LAND goes on as land (its own colours, a little hill shading and noise), for a ragged stretch of 25-130
//     map pixels, then an ink coast line, a shallow band and the same sea;
//   * where a land edge meets a sea edge (and at the corners) the two are blended by distance, so no seam shows;
//   * everything fades to the dark frame colour towards the canvas edge.
// The invisible boundary is untouched: markers, her dot and the pan clamps all stay on the real map; only the zoom-out limit is
// lowered (SURR.zoomOut of the fit scale) so the surround can be seen.
export const SURR = { pad: 1.5, cell: 8, zoomOut: 0.55 };

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const SEA_SH = hex('#86bdb4'), SEA_DP = hex('#3d6f88'), DEEP = hex('#173a56'), FRAME = hex('#0d1a26'), COAST = hex('#4e3e2a'), ISL = hex('#34595a'), ISL_LT = hex('#8fb7a8'), CLOUD = [236, 242, 240];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sstep = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a || 1))); return k * k * (3 - 2 * k); };
const hash = (x, y, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// smooth value noise
const vn = (x, y, s = 0) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y, s) => vn(x, y, s) * .55 + vn(x * 2.1, y * 2.1, s + 7) * .3 + vn(x * 4.3, y * 4.3, s + 13) * .15;

// the map's border, per side and per cell along it: average colour and how much of it is land
function borders(src, N, cell) {
  const n = Math.max(1, Math.round(N / cell)), D = Math.max(2, cell), out = {};
  const t = document.createElement('canvas'); t.width = N; t.height = N;
  const x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, N, N);
  const strip = (sx, sy, w, h) => { try { return x.getImageData(sx, sy, w, h).data; } catch { return null; } };
  const side = (name, horiz, far) => {
    const d = horiz ? strip(0, far ? N - D : 0, N, D) : strip(far ? N - D : 0, 0, D, N), col = [], land = [];
    for (let i = 0; i < n; i++) {
      let r = 0, g = 0, b = 0, c = 0;
      if (d) for (let a = i * cell; a < Math.min(N, (i + 1) * cell); a++) for (let e = 0; e < D; e++) {
        const k = (horiz ? e * N + a : a * D + e) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; c++;
      }
      c = c || 1; r /= c; g /= c; b /= c;
      col.push([r, g, b]); land.push(b - r > 12 ? 0 : 1); // (sea and lakes are bluish; land, beach, ink and parchment are warm)
    }
    // soften the land / sea edge along the side (a box blur), so the coast the surround makes is not a staircase of single cells
    const sm = land.map((_, i) => { let s = 0, w = 0; for (let k = -6; k <= 6; k++) { const j = i + k; if (j >= 0 && j < n) { s += land[j]; w++; } } return s / w; });
    out[name] = { col, land: sm, n };
  };
  side('top', true, false); side('bottom', true, true); side('left', false, false); side('right', false, true);
  return out;
}

export async function surroundCanvas(src, N = src?.width || 1024) {
  const { pad, cell } = SURR, P = Math.round(pad * N), full = N + 2 * P, W = Math.round(full / cell);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = W;
  const x = cv.getContext('2d'), img = x.createImageData(W, W), D = img.data;
  const B = src ? borders(src, N, cell) : null;
  const n = B ? B.top.n : 1;
  const prof = (side, at) => { // colour and landness of a side at map pixel `at` (0..N)
    if (!B) return { c: SEA_DP, l: 0 };
    const s = B[side], f = Math.max(0, Math.min(n - 1, at / cell - .5)), i0 = Math.floor(f), i1 = Math.min(n - 1, i0 + 1), k = f - i0;
    return { c: mix(s.col[i0], s.col[i1], k), l: s.land[i0] + (s.land[i1] - s.land[i0]) * k };
  };
  // the sea's own colour all round the map (a streak of the border's colour must not run out into the surround): the average of its sea pixels
  let gs = [0, 0, 0], gn = 0;
  if (B) for (const side of ['top', 'bottom', 'left', 'right']) B[side].col.forEach((c, i) => { if (!B[side].land[i]) { gs[0] += c[0]; gs[1] += c[1]; gs[2] += c[2]; gn++; } });
  const gSea = gn ? [gs[0] / gn, gs[1] / gn, gs[2] / gn] : SEA_DP;
  const seaEdge = (c, d) => mix(c[2] - c[0] > 12 ? c : gSea, gSea, sstep(0, 90, d)); // (the border's own colour at the edge itself, the sea's average a little further out)
  let t0 = performance.now();
  for (let j = 0; j < W; j++) {
    if (performance.now() - t0 > 8) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
    for (let i = 0; i < W; i++) {
    const mx = (i + .5) * cell - P, my = (j + .5) * cell - P; // map pixels (0..N is the map)
    const ox = mx < 0 ? -mx : mx > N ? mx - N : 0, oy = my < 0 ? -my : my > N ? my - N : 0;
    let c;
    const k4 = (j * W + i) * 4;
    if (!ox && !oy) { D[k4] = 90; D[k4 + 1] = 120; D[k4 + 2] = 130; D[k4 + 3] = 255; continue; } // (under the map: never seen, but no hairline at the seams)
    const d = Math.hypot(ox, oy);
    // the nearest sides: x-side (left / right) and y-side (top / bottom), blended where both are outside (the corners)
    const px = prof(mx < 0 ? 'left' : 'right', Math.max(0, Math.min(N, my))), py = prof(my < 0 ? 'top' : 'bottom', Math.max(0, Math.min(N, mx)));
    const wx = ox + oy ? ox / (ox + oy) : .5, wy = 1 - wx;
    const ox_ = ox ? wx : 0, oy_ = oy ? wy : 0, tw = ox_ + oy_ || 1;
    const landness = (px.l * ox_ + py.l * oy_) / tw;
    const base = mix(py.c, px.c, ox_ / tw);
    // where the land stops: a ragged reach along the edge
    const along = ox >= oy ? my : mx;
    const reach = 25 + 105 * fbm(along / 70, d / 90 + (ox >= oy ? 3 : 9), 5);
    const isLand = landness > .5 && d < reach * (landness * 2 - 1 + .15) + 6 * vn(mx / 17, my / 17, 3);
    if (isLand) {
      // land continuing: the border's own colours, hills of noise, a little darker with distance
      const n1 = fbm(mx / 38, my / 38, 21), shade = (n1 - .5) * .5;
      c = shade > 0 ? mix(base, [255, 248, 225], shade * .5) : mix(base, [60, 48, 40], -shade * .6);
      c = mix(c, [120, 140, 90], .1 * vn(mx / 90, my / 90, 4));
      const edge = reach * (landness * 2 - 1 + .15) - d; // distance to the coast, inwards
      if (edge < 7) c = mix(c, COAST, 1 - Math.max(0, edge) / 7);
    } else {
      // sea: from the colour the map ends with into deep blue, shallow band along a made coast
      const coastD = landness > .5 ? Math.max(0, d - reach * (landness * 2 - 1 + .15)) : d; // (distance past the land, or past the map)
      let sea = landness > .5 ? SEA_SH : seaEdge(base, d);
      sea = mix(sea, SEA_DP, sstep(0, 60, landness > .5 ? coastD : 0));
      sea = mix(sea, DEEP, sstep(20, 1.2 * N, d));
      // the map's own engraved wave lines, and pixel noise
      const wave = ((j + (i >> 3)) % 9 === 0) ? .13 * (1 - sstep(10, 0.9 * N, d)) : 0;
      c = mix(sea, [225, 238, 236], wave + (hash(i, j, 1) > .93 ? .05 : 0));
      const w2 = vn(mx / 26 + 11, my / 9 + 5, 8); if (w2 > .72) c = mix(c, [200, 225, 230], .1 * (w2 - .72) / .28);
      // far islands (dark teal, a light shore ring) from half a map away; faint clouds further out
      if (d > .35 * N) {
        const is = fbm(mx / 140 + 40, my / 140 + 40, 31), a = sstep(.35 * N, .6 * N, d);
        if (is > .64 && a > 0) { const q = Math.min(1, (is - .64) / .06); c = is > .685 ? mix(ISL, [70, 105, 80], .5 * vn(mx / 30, my / 30, 2)) : mix(c, ISL_LT, .55 * q); c = mix(sea, c, a); }
        const cl = fbm(mx / 120 + 80, my / 90 + 20, 41);
        if (cl > .64) c = mix(c, CLOUD, Math.min(.14, (cl - .64) * 1.4) * sstep(.5 * N, .85 * N, d));
      }
    }
    // towards the dark frame at the canvas edge
    const cd = Math.max(ox, oy) / P; // 0 at the map's edge, 1 at the canvas edge
    c = mix(c, FRAME, sstep(.5, 1, cd) * .95 + (isLand ? sstep(.1, .9, cd) * .25 : 0));
    D[k4] = c[0]; D[k4 + 1] = c[1]; D[k4 + 2] = c[2]; D[k4 + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  return cv;
}
