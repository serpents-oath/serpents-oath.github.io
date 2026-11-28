// BETA ONLINE, select v2 (Roy 27.10 06:08 item 1: "the background is not good enough"): the sanctuary's harbour, drawn
// with depth. The campaign's home screen keeps its own harbour (homescene.js createScene, untouched); this is the
// sanctuary's, on the same 640 x 360 pixel canvas shown at 2x, with the same hour's palette and the same sun and moon
// (homescene.js paletteAt, lightAt), the same 120 s loop, and the same interface (draw(t), setHour(h), palette).
// What makes it deeper than flat bands:
//   * the sky a smooth ramp, ordered-dithered in the game's pixel way, a haze banked at the horizon, the glow on the sun's side;
//   * clouds built of round puffs, lit on the light's side and shaded underneath, nearer ones larger and lower, drifting
//     at speeds by their distance; thin streaks low over the horizon;
//   * three ranges of mountains and isles going back into the haze (each paler and bluer than the one before it), their
//     slopes lit on the light's side, a small temple on the nearest isle; their reflections broken by the swell;
//   * the sea darker and clearer toward us: swells in rows that open out with distance (a lit crest over a shaded trough),
//     the light's road glittering on it, foam where the sea meets the hillside under the temple;
//   * the serpent's coils breaking the water far out, as on the home screen (out on the open side here).
// Every moving thing runs a whole number of turns per LOOP, so it loops without a seam ("still": drawn once at t = 7).
import { paletteAt, LOOP } from '../homescene.js';

const W = 640, H = 360, HOR = 196, TAU = Math.PI * 2;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const rgb = (a, al = 1) => `rgba(${Math.max(0, Math.min(255, a[0])) | 0},${Math.max(0, Math.min(255, a[1])) | 0},${Math.max(0, Math.min(255, a[2])) | 0},${al})`;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise1 = (x, seed = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * u; };
// where a disc stands (homescene.js: the same path, so the sun and the moon are where the harbour and the light put them)
const discAt = (p, top) => { const q = Math.min(1.08, Math.max(-.08, p)); return [610 - q * 320, HOR + 8 - Math.min(1, Math.sin(Math.min(1, Math.max(0, q)) * Math.PI) * 1.8) * top]; };
// the hillside's shore under the temple (temple.js SKY below the horizon), where the foam runs
const SHORE = [[236, HOR], [232, 188 + 8], [198, 210], [168, 236], [146, 258], [126, 280], [112, 300], [100, 330], [94, 362]];

// Roy 27.11 (a wide window): pad, scene px drawn on each side of the picture (sanctuary.js .swide, temple.js pad); pad 0 as before
export function createBackdrop(canvas, { hour, pad = 0 } = {}) {
  const x = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
  const base = document.createElement('canvas'); base.width = W; base.height = H; const b = base.getContext('2d');
  let PAD = 0, WW = W;
  const sizePad = (p) => { PAD = Math.max(0, Math.round(p)); WW = W + 2 * PAD; canvas.width = base.width = WW; canvas.height = base.height = H; };
  sizePad(pad);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 170 }, () => [rnd() * W, rnd() * (HOR - 24), rnd(), 1 + Math.floor(rnd() * 3)]);
  // clouds: far ones small, high-ish and slow; near ones big, lower and quicker (sp: whole widths per loop)
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const near = i % 3 === 0, w = near ? 70 + rnd() * 50 : 30 + rnd() * 36, puffs = [];
    const n = Math.round(w / 9);
    for (let k = 0; k < n; k++) { const u = k / (n - 1), r = (near ? 7 : 4) + Math.sin(u * Math.PI) * (near ? 9 : 5) * (.7 + rnd() * .5); puffs.push([u * w, -Math.sin(u * Math.PI) * r * .5 + rnd() * 2, r]); }
    return { x: rnd() * W, y: near ? 70 + rnd() * 50 : 24 + rnd() * 60, w, puffs, sp: near ? 2 : 1, near };
  });
  let sideSeed = 29; const rs = () => (sideSeed = (sideSeed * 16807) % 2147483647) / 2147483647; // (the sides' stars: their own dice)
  const sideStars = Array.from({ length: 120 }, (_, i) => [i % 2 ? W + rs() * 240 : -rs() * 240, rs() * (HOR - 24), rs(), 1 + Math.floor(rs() * 3)]);
  const streaks = Array.from({ length: 5 }, () => ({ x: rnd() * W, y: HOR - 8 - rnd() * 26, w: 50 + rnd() * 90 }));
  let P = paletteAt(hour ?? 22), S = P.S, fromRight = true, sun = [0, 0], moon = [0, 0], lightX = null, lightC = [250, 240, 210];

  function setHour(h) {
    P = paletteAt(h); S = P.S;
    sun = discAt(S.sunP, 130); moon = discAt(S.moonP, 124);
    const sunUp = S.sunK > .08 && sun[1] < HOR + 14, moonUp = S.moonK > .08 && moon[1] < HOR + 12;
    const which = sunUp && (!moonUp || S.sunK >= S.moonK * .9) ? 'sun' : moonUp ? 'moon' : null;
    lightX = which === 'sun' ? sun[0] : which === 'moon' ? moon[0] : null;
    lightC = which === 'sun' ? mix(P.sunC, [255, 255, 255], .3) : [250, 240, 210];
    fromRight = lightX == null ? true : lightX >= 320;
    drawBase();
  }

  // ---- what does not move: the sky, the ranges, the sea's colours, the reflections
  function drawBase() {
    b.setTransform(1, 0, 0, 1, PAD, 0);
    const img = b.createImageData(WW, H), d = img.data;
    const put = (xq, yq, c) => { const o = (yq * WW + xq + PAD) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    // the sky: zenith to horizon in 24 steps, dithered between neighbours; the haze over the last fifth; the glow
    const gx = S.sunP < .5 ? 600 : 40, haze = mix(P.hor, [255, 255, 255], .12 * (1 - P.night));
    const STEPS = 24, ramp = Array.from({ length: STEPS + 1 }, (_, i) => { const v = i / STEPS, k = Math.pow(v, 1.35); let c = mix(P.zen, P.hor, k); if (v > .78) c = mix(c, haze, (v - .78) / .22 * .5); return c; });
    for (let yq = 0; yq < HOR; yq++) for (let xq = -PAD; xq < W + PAD; xq++) {
      let v = yq / HOR * STEPS; const t = BAYER[(yq & 3) * 4 + (xq & 3)];
      let c = ramp[Math.min(STEPS, Math.floor(v) + (v % 1 > t ? 1 : 0))];
      if (P.glowK > .05) { const dd = Math.hypot(xq - gx, (yq - HOR) * 1.6) / 300; if (dd < 1) { const k = (1 - dd) * (1 - dd) * .55 * P.glowK; c = mix(c, P.glow, k > t * .9 ? k : k * .8); } }
      put(xq, yq, c);
    }
    // the sea: lighter at the horizon, deeper and clearer toward us
    const sea = Array.from({ length: 21 }, (_, i) => { const v = i / 20; return mix(mix(P.seaTop, haze, .25 * (1 - v) * (1 - v)), P.seaLow, Math.pow(v, .8)); });
    for (let yq = HOR; yq < H; yq++) for (let xq = -PAD; xq < W + PAD; xq++) {
      const v = (yq - HOR) / (H - HOR) * 20, t = BAYER[(yq & 3) * 4 + (xq & 3)];
      put(xq, yq, sea[Math.min(20, Math.floor(v) + (v % 1 > t ? 1 : 0))]);
    }
    b.putImageData(img, 0, 0);
    // three ranges going back into the haze: (far, mid, near isles), each lit on the light's side
    const range = (x0, x1, top, amp, seedR, col, edge, k) => {
      const hgt = (n) => { const u = Math.min(1, Math.max(0, (n - x0) / (x1 - x0))); return (noise1(n / 34, seedR) * .65 + noise1(n / 11, seedR + 1) * .35) * amp * Math.pow(Math.sin(u * Math.PI), .7) + top * Math.sin(u * Math.PI); };
      for (let xq = Math.max(-PAD, x0); xq < Math.min(W + PAD, x1); xq++) {
        const hh = hgt(xq), slope = hgt(xq + 1) - hgt(xq - 1), litSide = fromRight ? slope < 0 : slope > 0;
        const y0 = Math.round(HOR - hh);
        for (let yq = y0; yq < HOR; yq++) {
          const depth = (yq - y0) / Math.max(1, hh);
          let c = litSide ? mix(col, edge, .35 * (1 - depth)) : mul(col, .92 - .06 * (1 - depth));
          if (yq === y0) c = mix(col, edge, .6);
          b.fillStyle = rgb(c); b.fillRect(xq, yq, 1, 1);
        }
        // its reflection, broken by the swell
        for (let yq = HOR + 1; yq < HOR + Math.min(14, hh * .5) * k; yq++) if (((xq * 3 + yq * 7) % 5) > 1) { b.fillStyle = rgb(mix(col, P.seaTop, .45 + (yq - HOR) / 30), .55); b.fillRect(xq, yq, 1, 1); }
      }
      return hgt;
    };
    const far = mix(P.isleFar, P.hor, .5), mid = mix(P.isleFar, P.hor, .15), near = P.isleNear, edge = mix(P.lip, P.light, .3);
    range(-30, 260, 10, 26, 3, far, mix(far, edge, .3), .4);
    range(380, 690, 8, 22, 5, far, mix(far, edge, .3), .4);
    range(20, 200, 4, 20, 7, mid, mix(mid, edge, .25), .7);
    range(250, 360, 2, 10, 9, mid, mix(mid, edge, .25), .7);
    const nearH = range(-12, 120, 6, 26, 11, near, mix(near, edge, .2), 1);
    // a small temple on the nearest isle, as on the home screen
    const ix = 30, iy = Math.round(HOR - Math.min(nearH(ix + 4), nearH(ix + 26))) - 9; // (standing on the isle's crest)
    b.fillStyle = rgb(mix(near, P.hor, .1)); b.fillRect(ix, iy, 30, 3); for (let i = 0; i < 5; i++) b.fillRect(ix + 2 + i * 6, iy + 3, 2, 9);
    b.beginPath(); b.moveTo(ix - 2, iy); b.lineTo(ix + 15, iy - 7); b.lineTo(ix + 32, iy); b.fill();
    b.fillStyle = rgb(mix(near, edge, .4)); b.fillRect(fromRight ? ix + 29 : ix, iy + 3, 1, 9);
    // the horizon: a thin bright line where the sky meets the far water
    b.fillStyle = rgb(mix(haze, [255, 255, 255], .2), .5); b.fillRect(-PAD, HOR, WW, 1);
  }

  // ---- each frame
  function draw(t) {
    const u = ((t % LOOP) + LOOP) % LOOP / LOOP, w = u * TAU;
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base, 0, 0); x.setTransform(1, 0, 0, 1, PAD, 0);
    // stars
    if (S.stars > .02) for (const [qx, qy, s, k] of PAD ? stars.concat(sideStars) : stars) {
      if (Math.sin(w * k * 7 + s * 40) < .2 - s * .5) continue;
      x.fillStyle = s > .85 ? `rgba(255,246,216,${S.stars})` : `rgba(154,166,232,${S.stars * .9})`; x.fillRect(qx | 0, qy | 0, 1, 1);
      if (s > .96) { x.fillRect((qx | 0) - 1, qy | 0, 3, 1); x.fillRect(qx | 0, (qy | 0) - 1, 1, 3); }
    }
    // the moon, the sun (behind the clouds)
    const [sx, sy] = sun, [mx, my] = moon;
    if (S.moonK > .08 && my < HOR + 12) {
      for (const [r, a] of [[30, .05], [22, .08], [16, .1]]) { x.fillStyle = `rgba(170,180,250,${a * S.moonK})`; x.beginPath(); x.arc(mx, my, r, 0, 7); x.fill(); }
      x.fillStyle = `rgba(244,236,210,${Math.min(1, S.moonK * 1.2)})`; x.beginPath(); x.arc(mx, my, 11, 0, 7); x.fill();
      x.fillStyle = `rgba(200,192,166,${S.moonK})`; x.fillRect(mx - 4, my - 3, 3, 2); x.fillRect(mx + 3, my + 3, 2, 2); x.fillRect(mx - 1, my + 5, 2, 1);
    }
    if (S.sunK > .08 && sy < HOR + 14) {
      for (const [r, a] of [[40, .08], [28, .14], [19, .28]]) { x.fillStyle = rgb(mix(P.sunC, [255, 214, 120], .35), a * S.sunK); x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill(); }
      x.fillStyle = rgb(mix(P.sunC, [255, 236, 170], .3), S.sunK); x.beginPath(); x.arc(sx, sy, 12, 0, 7); x.fill();
    }
    // clouds: round puffs, a shaded underside, a lit side toward the light; far ones fainter
    const day = 1 - P.night, ca = .35 + day * .6;
    const body = P.cloud, under = mix(P.cloud, P.zen, .38), lit = mix(P.cloud, lightX != null ? lightC : [255, 255, 255], .45);
    const disc = (cx, cy, r) => { for (let yy = -r; yy <= r; yy++) { const ww = Math.round(Math.sqrt(r * r - yy * yy)); x.fillRect(Math.round(cx - ww), Math.round(cy + yy), ww * 2 + 1, 1); } };
    for (const c of clouds) {
      const span = WW + c.w + 40, cx = ((c.x - u * span * c.sp) % span + span) % span - c.w - 20 - PAD, al = ca * (c.near ? 1 : .75);
      const lo = fromRight ? 1 : -1;
      x.fillStyle = rgb(under, al); for (const [px, py, r] of c.puffs) disc(cx + px, c.y + py + 2, Math.round(r));
      x.fillStyle = rgb(body, al); for (const [px, py, r] of c.puffs) disc(cx + px + lo * .5, c.y + py, Math.round(r * .9));
      x.fillStyle = rgb(lit, al); for (const [px, py, r] of c.puffs) disc(cx + px + lo * Math.round(r * .3), c.y + py - Math.round(r * .3), Math.round(r * .5));
    }
    for (const st of streaks) {
      const span = WW + st.w, cx = ((st.x - u * span) % span + span) % span - st.w - PAD;
      x.fillStyle = rgb(mix(P.cloud, P.hor, .4), .25 + day * .3); x.fillRect(cx | 0, st.y | 0, st.w | 0, 1); x.fillRect((cx + st.w * .2) | 0, (st.y - 1) | 0, (st.w * .5) | 0, 1);
    }
    // the swell: rows opening out toward us; each wave a lit crest over a shaded trough
    const crest = mix(P.seaTop, [255, 255, 255], .22 + day * .2), trough = mul(P.seaLow, .7);
    for (let i = 0, y = HOR + 2; y < H; i++, y += 1 + Math.floor(i * .12)) {
      const k = (y - HOR) / (H - HOR), len = 2 + k * 22, gap = 12 + k * 40;
      for (let qx = -60 - Math.ceil(PAD / gap) * gap; qx < W + PAD + 60; qx += gap) {
        const ox = qx + Math.sin(w * 15 + y * .31) * 6 * (1 + k) + (y * 37) % gap;
        if (((Math.floor(qx / gap) + i + Math.floor(u * 720)) % 5) >= 3) continue;
        const litW = lightX != null && Math.abs(ox - lightX) < 26 + k * 70;
        x.fillStyle = rgb(trough, .18 + .3 * k); x.fillRect(ox | 0, y + 1, len | 0, 1 + (k > .5 ? 1 : 0));
        x.fillStyle = litW ? rgb(lightC, .3 + .45 * (1 - k)) : rgb(crest, .1 + .22 * k); x.fillRect((ox + 1) | 0, y, (len * .8) | 0, 1);
      }
    }
    // the light's road on the water, glittering
    if (lightX != null) for (let y = HOR + 1; y < H; y += 2) {
      const k = (y - HOR) / (H - HOR), ww = 5 + k * 46, j = Math.sin(w * 38 + y * .7) * (2 + k * 9);
      if (((y + Math.floor(u * 1200)) % 4) === 0) continue;
      x.fillStyle = rgb(lightC, .34 - k * .2); x.fillRect((lightX - ww / 2 + j) | 0, y, (ww * (.4 + .3 * Math.sin(y + w * 19))) | 0, 1);
      if (Math.sin(w * 60 + y * 3.1) > .85) { x.fillStyle = rgb([255, 255, 240], .8); x.fillRect((lightX + Math.sin(y * 9.7) * ww * .5) | 0, y, 1, 1); }
    }
    serpent(w);
    // foam along the hillside's shore, coming and going
    for (let i = 1; i < SHORE.length; i++) {
      const [x0, y0] = SHORE[i - 1], [x1, y1] = SHORE[i], n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
      for (let j = 0; j < n; j++) {
        const v = j / n, fx = x0 + (x1 - x0) * v, fy = y0 + (y1 - y0) * v; if (fy <= HOR) continue;
        const k = (fy - HOR) / (H - HOR), sw = Math.sin(w * 24 + fy * .4) * .5 + .5;
        x.fillStyle = rgb(mix(crest, [255, 255, 255], .5), .25 + .5 * sw * (.4 + k)); x.fillRect(Math.round(fx - 2 - sw * 3 * (1 + k * 3)), Math.round(fy), Math.max(1, Math.round(2 + k * 4)), 1);
      }
    }
  }
  // the serpent's coils (homescene.js serpent), out in the open water on this screen's sea side (the temple and its hill
  // stand where it breaks the water on the home screen)
  function serpent(w) {
    const o = -196, bs = HOR + 20, rise = Math.sin(w * 5) * 1.5, sil = rgb(P.serpent), shine = rgb(mix(P.seaTop, [220, 230, 255], .35), .45);
    for (const [cx, r] of [[318, 10], [348, 13], [380, 9]]) { x.fillStyle = sil; x.beginPath(); x.arc(cx + o, bs + rise, r, Math.PI, 0); x.fill(); x.fillStyle = shine; x.fillRect(cx + o - r + 2, (bs + rise - r + 2) | 0, 3, 1); }
    x.fillStyle = sil; x.beginPath(); x.moveTo(284 + o, bs + rise); x.quadraticCurveTo(276 + o, bs - 44 + rise, 292 + o, bs - 54 + rise); x.lineTo(308 + o, bs - 51 + rise); x.lineTo(297 + o, bs - 44 + rise); x.quadraticCurveTo(292 + o, bs - 14 + rise, 298 + o, bs + rise); x.fill();
    x.fillStyle = shine; x.fillRect(285 + o, (bs - 30 + rise) | 0, 1, 14); x.fillRect(292 + o, (bs - 54 + rise) | 0, 8, 1);
    x.fillStyle = '#34d1bf'; x.fillRect(297 + o, (bs - 51 + rise) | 0, 2, 1);
    x.fillStyle = shine; for (const cx of [290, 318, 348, 380]) { const ww = 18 + Math.sin(w * 30 + cx) * 3; x.fillRect((cx + o - ww / 2) | 0, bs + 1, ww | 0, 1); }
  }

  setHour(hour ?? 22);
  return { draw, setHour, setPad(p) { if (Math.round(p) !== PAD) { sizePad(p); drawBase(); } return PAD; }, get pad() { return PAD; }, get palette() { return P; } };
}
