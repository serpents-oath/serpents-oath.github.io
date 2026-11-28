// BETA ONLINE: the temple on the cliff (Roy 26.10 18:08: the characters stand in a temple placed where Val stands on the
// home screen, without Val; 18:50: much bigger, the five characters standing in it with room between them). It is drawn
// on a transparent canvas of the harbour's size (640 x 360 pixels, shown at 2x) laid over the harbour (backdrop.js), in
// the same hour's light (homescene.js paletteAt and lightAt).
// Round 2 (Roy 27.10 06:08: "improve the 3D of everything; the temple does not look good enough"; "each character on a
// stand of its own inside the temple"): a Doric portico seen from the front with real depth: the floor of the porch and
// its coffered ceiling run back to the cella wall (one-point perspective toward the harbour's horizon), the side walls
// show, the columns are fluted and swell a little (entasis) under an echinus and abacus, the cornice overhangs with its
// mutules and throws a shadow, the pediment has a raking cornice, a serpent relief and gold palmettes, three steps show
// their treads. The light comes from the side the sun or moon is on (lightAt): lit flank, shaded flank, the columns'
// shadows across the floor; at night the braziers and the open door light it warm. In each of the five bays a marble
// plinth, each hero on its own; the chosen one's plinth holds a ring of light (draw: sel), a hovered one a faint one.
// Its size and place: geo { tx, sy, k, hill } (the middle, the top of the steps, the scale: k = 1 is a bay of 40 pixels
// and columns of 110; hill: set into a hillside, Roy 26.10: "as if part of the mountain").
import { paletteAt, lightAt } from '../homescene.js';
import { EMBLEM_DATA } from './emblemdata.js';

export const W = 640, H = 360;
// where Val stands on the home screen, in these pixels: the middle of her figure and the soles of her boots
export const V_FEET = [464, 286];
export const GEO = { tx: V_FEET[0], sy: V_FEET[1], k: 1 };
export const TX = GEO.tx, SY = GEO.sy, BAY = 40;
export const bayX = (i, g = GEO) => g.tx + (i - 2) * BAY * g.k; // the middle of bay i (0..4, left to right as drawn)
// pose170 (Roy 14.11: "make the temple on the select screen 30% bigger, keep the characters the same size, so they stand more
// between the columns"): geo.tk draws the temple tk times bigger than geo.k (its columns, bays, plinths, steps and roof),
// standing at (tx + tdx, sy + tdy); the heroes are drawn at their own size (sanctuary.js hk) on its bigger plinths, in its
// wider bays. The annex beside it (the buttons' panel) keeps the size and the place geo gives it (k, tx, sy), so the
// buttons stay where they were. tgeo(geo): the temple's own geo (made once per geo); templeBox and bayX take either.
const TG = new WeakMap();
export const tgeo = (g) => { if (!g || !g.tk || g._g0) return g; let t = TG.get(g); if (!t) TG.set(g, t = { ...g, k: g.k * g.tk, tx: g.tx + (g.tdx || 0), sy: g.sy + (g.tdy || 0), _g0: g }); return t; };
const HOR = 196, VPX = 320, DEPTH = .9; // the harbour's horizon; the porch's back wall is DEPTH times as far from it as the front
const TAU = Math.PI * 2;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const rgb = (a, al = 1) => `rgba(${Math.max(0, Math.min(255, a[0])) | 0},${Math.max(0, Math.min(255, a[1])) | 0},${Math.max(0, Math.min(255, a[2])) | 0},${al})`;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// smooth value noise (0..1), the same everywhere and every time
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), t = hash(i + 1, j + 1);
  return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16); // 4x4 ordered dither
const MARBLE = hex('#ece3cf'), GOLD = hex('#e0b048'), BRONZE = hex('#b07a3c'), FIRE = [hex('#fff3b0'), hex('#ffc24a'), hex('#f07a22'), hex('#b8361c')];

// the temple's measurements at scale k (every length of the drawing is k times the small temple's).
// stand: the y the heroes' soles stand at (the top of their plinths); plinth: its width and height
export function templeBox(g = GEO) {
  g = tgeo(g); const A = g._g0 || g, sa = (v) => Math.round(v * A.k); // (pose170: the annex at its own size and place, A)
  const s = (v) => Math.round(v * g.k), half = s(118);
  // (Roy 2.11: "the heroes must look as if they really stand on the plinths": a wider plinth with a deeper top, the soles a
  // little in front of the middle of that top, and a contact shadow under them, draw occ)
  const plinth = g.land ? { w: s(31), h: s(10), top: s(6), back: s(2) } : { w: s(26), h: s(9), top: s(2.5), back: s(2) };
  const stand = g.sy - plinth.back - plinth.h - Math.round(plinth.top * (g.land ? .42 : .5));
  // the annex (Roy 2.11: "the buttons as an integral part of the temple, on its right, a small part of the same stone"):
  // a little shrine of the same marble standing beside the steps; face: the sunk panel the buttons sit in
  const ax0 = A.tx + sa(118) + sa(14), ax1 = ax0 + sa(52);
  const annex = g.annex ? { k: A.k, sy: A.sy, x0: ax0, x1: ax1, top: A.sy - sa(84), base: A.sy + sa(12), face: { x0: ax0 + sa(6), x1: ax1 - sa(6), y0: A.sy - sa(68), y1: A.sy - sa(4) } } : null;
  return { left: g.tx - half, right: g.tx + half, colTop: g.sy - s(110), archTop: g.sy - s(120), entTop: g.sy - s(136), apex: g.sy - s(169), bay: BAY * g.k,
    brazier: half + s(14), plinth, stand, annex };
}

// THE EMBLEM ON THE FRIEZE (Roy 2.11: "no title on top; engrave the game's logo on the temple wall, nicely, repeated in
// place of the golden dots"): with geo.emblem, every metope of the frieze holds the Medusa (img/medusa-emblem.png, the
// launcher's art) carved in relief in the temple's own marble: the art read as a height map, lit from the side the sun or
// moon is on and from above, its raised parts catching the light, its far edges in shadow, a soft shadow cast into the
// sunk panel. The frieze is too fine for the temple's 640 x 360 pixels, so the carvings are drawn on a canvas of their own
// laid over the frieze at four times that (frieze: the canvas; sanctuary.js), in the same hour's light.
export const EMBLEM_SRC = EMBLEM_DATA; // (inlined: the launcher's build has no import.meta.url, and new URL() on it threw at load)
const FQ = 4; // the frieze canvas's pixels per temple pixel
let emblemImg = null, emblemP = null; // (the art, once loaded; the promise of it)
const emblemLoad = () => emblemP ||= new Promise((res) => { const im = new Image(); im.onload = () => res(emblemImg = im); im.onerror = () => res(null); im.src = EMBLEM_SRC; });

// Roy 27.11 (online select, a wide window: "the characters stand too close to the edge"): pad, scene px drawn on each side of
// the 640 x 360 picture (sanctuary.js .swide): the temple's left end, the court, the land and the trees carried on. Every
// pixel of the picture at x 0..640 is as it was; pad 0 (16:9 and narrower) draws exactly what it drew.
export function createTemple(canvas, { hour = 21, geo = GEO, frieze = null, pad = 0 } = {}) {
  const x = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
  const cache = document.createElement('canvas'); cache.width = W; cache.height = H; const a = cache.getContext('2d');
  let PAD = 0, WW = W; // (the canvas' width WW = W + 2 PAD; drawn with the picture's x 0 at PAD)
  const sizePad = (p) => { PAD = Math.max(0, Math.round(p)); WW = W + 2 * PAD; canvas.width = cache.width = WW; canvas.height = cache.height = H; };
  sizePad(pad);
  let P = null, warm = 0, day = 1, fromRight = true, sunUp = 0, g = tgeo(geo);
  const s = (v) => Math.round(v * g.k);
  // a point of the porch at its back wall (one-point perspective toward the horizon)
  const bx = (px) => VPX + (px - VPX) * DEPTH, by = (py) => HOR + (py - HOR) * DEPTH;

  function setHour(h) {
    P = paletteAt(h); warm = .2 + P.night * .8; day = 1 - P.night;
    const L = lightAt(P); fromRight = !L || L.x >= g.tx; sunUp = L ? (L.which === 'sun' ? 1 : .45) : .25;
    drawStone();
  }
  // a stone colour in the hour's light (k: how much of the light reaches it), warmed by the fire at night
  const lit = (c, k = 1) => { const base = mul(mix(c, mix(c, P.light, .3), .7), (.34 + day * .66) * k); return mix(base, mul(mix(c, FIRE[2], .35), .45 * k), P.night * .35); };
  const poly = (c, pts, fill) => { c.fillStyle = fill; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fill(); };
  const hline = (c, x0, x1, y, fill) => { c.fillStyle = fill; c.fillRect(Math.round(x0), Math.round(y), Math.round(x1 - x0), 1); };
  // a side's light: +1 the lit side of a thing, -1 its shaded side (u: 0 left .. 1 right)
  const sideK = (u) => (fromRight ? u : 1 - u);

  let slots = [], band = null;
  function drawStone() {
    a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, WW, H); a.setTransform(1, 0, 0, 1, PAD, 0);
    const T0 = g.tx, S0 = g.sy, B = templeBox(g), L = B.left, R = B.right;
    const stone = lit(MARBLE), shade = lit(MARBLE, .72), deep = lit(MARBLE, .5), dark = lit(MARBLE, .3);
    const cols = [-100, -60, -20, 20, 60, 100].map((d) => T0 + s(d)), cr = s(5);
    if (g.hill) hillside();
    if (g.land) landscape();
    foundation(L, R, S0);
    if (B.annex && !g._g0) annexOf(B.annex, S0, stone, shade, deep, dark);
    steps(L, R, S0, stone, shade, deep);
    porch(cols, S0, B, stone, shade, deep, dark);
    for (let i = 0; i < 5; i++) plinth(bayX(i, g), S0, B.plinth, stone, shade, deep);
    for (const cx of cols) column(cx, B.colTop, S0, cr, stone, shade, deep);
    entablature(L, R, S0, stone, shade, deep, dark);
    pediment(L, R, T0, S0, stone, shade, deep);
    if (B.annex && g._g0) annexOf(B.annex, S0, stone, shade, deep, dark); // (pose170: the bigger temple reaches behind the annex, which stands before it)
    drawFrieze(lit(MARBLE, .5), lit(MARBLE, .72), lit(MARBLE, .95));
  }
  // the carvings (see EMBLEM_SRC): one relief made for the hour, set into every metope
  let relief = null; // { w, h, hm: Float32Array, al: Float32Array }
  function drawFrieze(deep, shade, hi) {
    if (!frieze || !g.emblem || !band) return;
    const [bx0, by0, bx1, by1] = band, fc = frieze, c = fc.getContext('2d');
    if (fc.width !== (bx1 - bx0) * FQ || fc.height !== (by1 - by0) * FQ) { fc.width = (bx1 - bx0) * FQ; fc.height = (by1 - by0) * FQ; }
    Object.assign(fc.style, { left: bx0 * 2 + 'px', top: by0 * 2 + 'px', width: (bx1 - bx0) * 2 + 'px', height: (by1 - by0) * 2 + 'px', transformOrigin: `${-bx0 * 2}px ${-by0 * 2}px` });
    c.clearRect(0, 0, fc.width, fc.height);
    if (!slots.length) return;
    const im = emblemImg; if (!im) { emblemLoad().then((i) => { if (i) drawFrieze(deep, shade, hi); }); return; }
    // the relief's size: the metope less a margin, the art's own proportions
    const [, , sw, sh] = slots[0], fit = Math.min((sw - 2) * FQ / im.width, (sh - 2) * FQ / im.height), w = Math.max(8, Math.round(im.width * fit)), h = Math.max(8, Math.round(im.height * fit));
    if (!relief || relief.w !== w || relief.h !== h) {
      const t = document.createElement('canvas'); t.width = w; t.height = h; const tc = t.getContext('2d', { willReadFrequently: true });
      tc.imageSmoothingQuality = 'high'; tc.drawImage(im, 0, 0, w, h); const d = tc.getImageData(0, 0, w, h).data;
      const raw = new Float32Array(w * h), al = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) { const A = d[i * 4 + 3] / 255, lum = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) / 255; al[i] = A; raw[i] = A * (.2 + .8 * Math.min(1, lum * 1.5)); }
      const hm = new Float32Array(w * h); // softened a little: a chisel, not a photograph
      for (let y = 0; y < h; y++) for (let x0 = 0; x0 < w; x0++) { let v = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x0 + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; v += raw[yy * w + xx]; n++; } hm[y * w + x0] = v / n; }
      relief = { w, h, hm, al };
    }
    const { hm, al } = relief, L = fromRight ? 1 : -1;
    const out = document.createElement('canvas'); out.width = w; out.height = h; const oc = out.getContext('2d'); const img = oc.createImageData(w, h), o = img.data;
    const panel = mix(deep, shade, .35), top = mix(shade, hi, .55), H_ = (x0, y) => hm[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x0))];
    for (let y = 0; y < h; y++) for (let x0 = 0; x0 < w; x0++) {
      const i = y * w + x0, A = al[i]; if (A < .04) continue;
      const v = hm[i], dx = H_(x0 + 1, y) - H_(x0 - 1, y), dy = H_(x0, y + 1) - H_(x0, y - 1);
      const lite = Math.max(-.6, Math.min(.6, (-dx * L * .9 + dy * 1.1) * 3.2)); // (a slope facing the light catches it)
      let col = mix(panel, top, Math.min(1, .25 + v * 1.1));
      col = lite > 0 ? mix(col, [255, 250, 236], lite * .55 * (.5 + .5 * day)) : mul(col, 1 + lite * .75);
      o[i * 4] = col[0]; o[i * 4 + 1] = col[1]; o[i * 4 + 2] = col[2]; o[i * 4 + 3] = Math.min(1, A * 1.4) * 255;
    }
    oc.putImageData(img, 0, 0);
    // its shadow: the silhouette, dark, a little away from the light and down
    const sh_ = document.createElement('canvas'); sh_.width = w; sh_.height = h; const sc = sh_.getContext('2d');
    sc.drawImage(out, 0, 0); sc.globalCompositeOperation = 'source-in'; sc.fillStyle = `rgba(16, 8, 22, ${.4 + .2 * day})`; sc.fillRect(0, 0, w, h);
    for (const [x0, y0, ww, hh] of slots) {
      const px0 = (x0 - bx0) * FQ + Math.round((ww * FQ - w) / 2), py0 = (y0 - by0) * FQ + Math.round((hh * FQ - h) / 2);
      c.drawImage(sh_, px0 - L * 2, py0 + 2); c.drawImage(out, px0, py0);
    }
  }

  // ---- the rock the temple is built on: a course of foundation blocks, then the cliff (only its top shows)
  function foundation(L, R, S0) {
    const top = S0 + s(13), rock = mix(lit(hex('#857a68'), .62), P.cliff, .35);
    if (g.land) { // (the select's new look) a paved court before the temple, flagstones running toward the viewer, as in Roy's reference
      const pave = lit(hex('#b9ab90'), .78), paveD = mul(pave, .82), paveL = mix(pave, P.light, .12 * day);
      for (let yy = top; yy < H; yy++) { const v = (yy - top) / (H - top); a.fillStyle = rgb(mix(paveL, pave, v)); a.fillRect(-PAD, yy, WW, 1); }
      for (let row = 0, yy = top, hh = 4; yy < H; row++, yy += hh, hh = Math.round(hh * 1.35) + 1) { // courses, deeper toward the viewer
        hline(a, -PAD, W + PAD, yy, rgb(paveD)); const sw = 18 + hh * 3;
        for (let jx = (row % 2) * sw / 2 - Math.ceil(PAD / sw) * sw; jx < W + PAD; jx += sw) { a.fillStyle = rgb(paveD); a.fillRect(Math.round(jx), yy, 1, hh); const v = hash(row, Math.round(jx)); if (v > .72) { a.fillStyle = rgb(v > .86 ? mul(pave, 1.05) : mul(pave, .93), .55); a.fillRect(Math.round(jx) + 1, yy + 1, Math.round(sw) - 1, hh - 1); } }
      }
      return;
    }
    poly(a, [[L - s(16), top], [R + s(16), top], [R + s(34), H], [L - s(46), H], [L - s(30), top + s(20)]], rgb(rock));
    // the dressed course right under the steps: big blocks, their joints
    const fy = S0 + s(12), fb = mix(lit(MARBLE, .6), rock, .4);
    a.fillStyle = rgb(fb); a.fillRect(L - s(16), fy - s(2), R - L + s(32), s(7));
    a.fillStyle = rgb(mix(fb, P.lip, .35)); a.fillRect(L - s(16), fy - s(2), R - L + s(32), 1);
    for (let jx = L - s(16) + s(14); jx < R + s(16); jx += s(22)) { a.fillStyle = rgb(mul(fb, .7)); a.fillRect(jx, fy - s(2) + 1, 1, s(7) - 1); }
    a.fillStyle = rgb(mul(fb, .6)); a.fillRect(L - s(16), fy + s(5) - 1, R - L + s(32), 1);
  }
  // ---- three steps: each a lit tread (seen from a little above) and a shaded riser, wider toward the bottom
  function steps(L, R, S0, stone, shade, deep) {
    for (let i = 2; i >= 0; i--) {
      const e = s(4 + i * 5), y = S0 + s(i * 4), tread = Math.max(2, s(1.4)), rise = s(4) - tread;
      const x0 = L - e, x1 = R + e;
      a.fillStyle = rgb(mix(stone, P.light, .12 * day)); a.fillRect(x0, y, x1 - x0, tread); // the tread
      a.fillStyle = rgb(mix(stone, [255, 250, 235], .25 * day)); a.fillRect(x0, y, x1 - x0, 1); // its nosing catches the light
      a.fillStyle = rgb(shade); a.fillRect(x0, y + tread, x1 - x0, rise); // the riser
      a.fillStyle = rgb(deep); a.fillRect(x0, y + tread, x1 - x0, 1); // the shadow under the nosing
      // block joints on the riser, offset course by course
      for (let jx = x0 + s(9 + i * 6); jx < x1 - 2; jx += s(26)) { a.fillStyle = rgb(mul(shade, .86)); a.fillRect(jx, y + tread + 1, 1, rise - 1); }
      // the end of the step on the shaded flank
      a.fillStyle = rgb(deep); a.fillRect(fromRight ? x0 : x1 - 2, y, 2, s(4));
    }
  }
  // ---- the porch: floor, ceiling, side walls and the cella wall with its door, in perspective
  function porch(cols, S0, B, stone, shade, deep, dark) {
    const c0 = cols[0], c5 = cols[5], top = B.colTop, fy = S0, bl = bx(c0), br = bx(c5), bt = by(top), bf = by(fy);
    // the cella wall: dressed blocks in courses, darker up under the ceiling (the porch's shade), lit low by the door
    const wall = lit(MARBLE, .56), wallD = lit(MARBLE, .4);
    if (g.land) { openBack(bl, br, bt, bf, cols, wall, wallD, dark); }
    else for (let yy = Math.floor(bt); yy < Math.ceil(bf); yy++) {
      const v = (yy - bt) / (bf - bt), k = .55 + .45 * Math.min(1, v * 1.4);
      a.fillStyle = rgb(mix(wallD, wall, k)); a.fillRect(Math.floor(bl), yy, Math.ceil(br - bl), 1);
    }
    const course = Math.max(5, s(7));
    if (!g.land) for (let yy = bt + course, row = 0; yy < bf - 1; yy += course, row++) {
      hline(a, bl, br, yy, rgb(mul(wallD, .8), .32));
      for (let jx = bl + (row % 2 ? s(13) : 0) + s(5); jx < br; jx += s(26)) { a.fillStyle = rgb(mul(wallD, .8), .26); a.fillRect(Math.round(jx), Math.round(yy - course + 1), 1, course - 1); }
      // a block a shade lighter or darker here and there
      for (let jx = bl + (row % 2 ? s(13) : 0) + s(5), n = 0; jx < br; jx += s(26), n++) { const v = hash(n, row); if (v > .7) { a.fillStyle = rgb(v > .85 ? mul(wall, 1.05) : mul(wallD, .94), .4); a.fillRect(Math.round(jx) + 1, Math.round(yy - course + 1), s(26) - 1, course - 1); } }
    }
    // the door: a tall opening with a bronze frame, the inner light warm (stronger at night)
    const dw = s(13), dt = by(S0 - s(78)), dX = g.tx;
    if (!g.land) {
    a.fillStyle = rgb(mul(dark, .7)); a.fillRect(dX - dw - s(3), dt - s(3), (dw + s(3)) * 2, bf - dt + s(3));
    a.fillStyle = rgb(mix(BRONZE, dark, .45)); a.fillRect(dX - dw - s(2), dt - s(2), (dw + s(2)) * 2, bf - dt + s(2));
    const inner = a.createLinearGradient(0, dt, 0, bf); inner.addColorStop(0, rgb(mix(FIRE[2], dark, .6), .9)); inner.addColorStop(1, rgb(mix(FIRE[1], dark, .25), 1));
    a.fillStyle = rgb(mul(dark, .35)); a.fillRect(dX - dw, dt, dw * 2, bf - dt);
    a.fillStyle = inner; a.globalAlpha = .14 + P.night * .76; a.fillRect(dX - dw, dt, dw * 2, bf - dt); a.globalAlpha = 1;
    // the two door leaves, swung in: bronze, studded
    for (const sd of [-1, 1]) {
      const lx = sd < 0 ? dX - dw : dX + dw - s(4);
      a.fillStyle = rgb(mix(BRONZE, dark, .55)); a.fillRect(lx, dt, s(4), bf - dt);
      a.fillStyle = rgb(mix(GOLD, BRONZE, .4)); for (let yy = dt + s(5); yy < bf - s(3); yy += s(8)) a.fillRect(lx + s(2) - 1, yy, 2, 1);
    }
    }
    // the floor of the porch: marble slabs running back (lines toward the horizon), lit by the day
    const floor = mix(lit(MARBLE, .82), P.light, .05 * day);
    poly(a, [[c0, fy], [c5, fy], [br, bf], [bl, bf]], rgb(floor));
    for (let i = 1; i < 12; i++) { const fx = c0 + (c5 - c0) * i / 12; a.strokeStyle = rgb(mul(floor, .9), .7); a.lineWidth = 1; a.beginPath(); a.moveTo(fx, fy); a.lineTo(bx(fx), bf); a.stroke(); }
    hline(a, bl, br, Math.round((fy + bf) / 2), rgb(mul(floor, .9), .6));
    hline(a, bl, br, Math.round(bf), rgb(mul(wallD, .7))); // where the wall meets the floor
    // the ceiling: deep beams over coffers, the darkest stone of the porch
    const ceil = lit(MARBLE, .34);
    poly(a, [[c0, top], [c5, top], [br, bt], [bl, bt]], rgb(ceil));
    for (let i = 1; i < 9; i++) { const fx = c0 + (c5 - c0) * i / 9; a.strokeStyle = rgb(mul(ceil, .7)); a.beginPath(); a.moveTo(fx, top); a.lineTo(bx(fx), bt); a.stroke(); }
    // the side walls (the antae's inner faces), the one facing the light lit
    const sideL = fromRight ? lit(MARBLE, .66) : lit(MARBLE, .42), sideR = fromRight ? lit(MARBLE, .42) : lit(MARBLE, .66);
    poly(a, [[c0, top], [bl, bt], [bl, bf], [c0, fy]], rgb(sideL));
    poly(a, [[c5, top], [br, bt], [br, bf], [c5, fy]], rgb(sideR));
    // the light coming in from the side: the columns' shadows lying across the floor and up the wall, toward the shaded
    // side; between them, the floor bright. Soft at night (the moon), none on a dark night.
    const sh = .16 + .3 * day * sunUp, dir = fromRight ? -1 : 1, cw = s(5) * 2;
    a.save(); a.beginPath(); a.moveTo(c0, fy); a.lineTo(c5, fy); a.lineTo(br, bf); a.lineTo(br, bt); a.lineTo(bl, bt); a.lineTo(bl, bf); a.closePath(); a.clip();
    a.fillStyle = `rgba(20, 10, 30, ${sh})`;
    for (const cx of cols) {
      const f0 = cx - cw / 2, f1 = cx + cw / 2, run = s(26) * dir;
      a.beginPath(); a.moveTo(f0, fy); a.lineTo(f1, fy); a.lineTo(bx(f1 + run), bf); a.lineTo(bx(f0 + run), bf); a.closePath(); a.fill();
      // and up the back wall, fading
      const wx0 = bx(f0 + run), wx1 = bx(f1 + run), gr = a.createLinearGradient(0, bf, 0, bt);
      gr.addColorStop(0, `rgba(20, 10, 30, ${sh * .9})`); gr.addColorStop(1, 'rgba(20, 10, 30, 0)');
      a.fillStyle = gr; a.fillRect(Math.min(wx0, wx1), bt, Math.abs(wx1 - wx0), bf - bt); a.fillStyle = `rgba(20, 10, 30, ${sh})`;
    }
    a.restore();
    // the shade under the ceiling, on the wall's top
    const ao = a.createLinearGradient(0, bt, 0, bt + s(26)); ao.addColorStop(0, 'rgba(14, 6, 22, .55)'); ao.addColorStop(1, 'rgba(14, 6, 22, 0)');
    a.fillStyle = ao; a.fillRect(bl, bt, br - bl, s(26));
  }
  // ---- a plinth: a stepped foot, a die with a sunk panel and a small gold serpent ring, a stepped crown, its top seen from
  // a little above; lit on the light's side, its shadow on the floor
  function plinth(cx, S0, pl, stone, shade, deep) {
    const w = pl.w, y1 = S0 - pl.back, top = y1 - pl.h, tp = pl.top, l = Math.round(cx - w / 2);
    const shK = .2 + .25 * day * sunUp, d = (fromRight ? -1 : 1) * s(7);
    a.fillStyle = `rgba(20, 10, 30, ${shK})`; poly(a, [[l - 2, y1], [l + w + 2, y1], [l + w + 2 + d, y1 - 2], [l - 2 + d, y1 - 2]], a.fillStyle);
    const band = (y, h, inset, lift) => { // a full-width moulding band: lit top line, its body, a dark line under
      const x0 = l + inset, ww = w - inset * 2;
      for (let i = 0; i < ww; i++) { const sd = sideK(i / (ww - 1)); a.fillStyle = rgb(sd > .7 ? stone : sd > .3 ? mix(shade, stone, (sd - .3) / .4) : mix(deep, shade, sd / .3)); a.fillRect(x0 + i, y, 1, h); }
      if (lift) { a.fillStyle = rgb(mix(stone, [255, 252, 240], .3 * day + .1)); a.fillRect(x0, y, ww, 1); }
      a.fillStyle = rgb(deep); a.fillRect(x0, y + h - 1, ww, 1);
    };
    const fh = Math.max(2, s(1.2)), ch = Math.max(2, s(1.2)), die = pl.h - fh * 2 - ch * 2;
    band(y1 - fh, fh, -2, true); band(y1 - fh * 2, fh, 0, true); // the foot, in two steps
    band(top + ch * 2, die, 2, false); // the die
    // its sunk panel and gold ring
    const px0 = l + s(4.5), pw = w - s(9), py0 = top + ch * 2 + 2, ph = die - 4;
    a.fillStyle = rgb(mul(shade, .86)); a.fillRect(px0, py0, pw, ph);
    a.fillStyle = rgb(deep); a.fillRect(px0, py0, pw, 1); a.fillRect(fromRight ? px0 : px0 + pw - 1, py0, 1, ph);
    a.fillStyle = rgb(mix(stone, shade, .3)); a.fillRect(px0, py0 + ph - 1, pw, 1);
    const rcx = Math.round(cx), rcy = py0 + Math.floor(ph / 2);
    a.fillStyle = rgb(mix(GOLD, deep, .25));
    a.fillRect(rcx - 2, rcy - 2, 4, 1); a.fillRect(rcx - 2, rcy + 2, 4, 1); a.fillRect(rcx - 3, rcy - 1, 1, 3); a.fillRect(rcx + 2, rcy - 1, 1, 3);
    a.fillStyle = rgb(mix(GOLD, [255, 248, 210], .4)); a.fillRect(rcx - 1, rcy - 2, 2, 1);
    band(top + ch, ch, 0, true); band(top, ch, -2, true); // the crown, in two steps
    // the top, seen from a little above
    poly(a, [[l - 2, top], [l + w + 2, top], [l + w + 1, top - tp], [l - 1, top - tp]], rgb(mix(stone, [255, 252, 240], .12 + .1 * day)));
    a.fillStyle = rgb(mix(stone, [255, 255, 255], .35)); a.fillRect(l - 2, top, w + 4, 1);
  }
  // ---- (Roy 2.11, the select's new look: "invest more in the landscape") the land seen round the temple and through its
  // open back: far mountains with snow on their peaks, a nearer green range, rolling ground with olives and cypresses, all in
  // the hour's light and haze (farther = more of the sky's air), the lit flank of each slope toward the light
  function landscape() {
    const img = a.createImageData(WW, H), d = img.data;
    const put = (xq, yq, c) => { const o = (yq * WW + xq + PAD) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    const air = mix(P.hor, P.isleFar, .4), sgn = fromRight ? 1 : -1;
    const farY = (xq) => HOR - 26 - (noise(xq / 64, 1) * .62 + noise(xq / 21, 2) * .28 + noise(xq / 7, 3) * .1) * 104;
    const midY = (xq) => HOR - 4 - (noise(xq / 46, 5) * .7 + noise(xq / 15, 6) * .3) * 52;
    const grdY = (xq) => HOR + 16 - noise(xq / 90, 9) * 26 - noise(xq / 30, 10) * 8;
    const rockF = hex('#8d8a96'), rockM = hex('#6f7a58'), grass = hex('#7f8a4c'), dry = hex('#a09658');
    const snow = mix([238, 240, 248], P.light, .25);
    for (let xq = -PAD; xq < W + PAD; xq++) {
      const f = Math.ceil(farY(xq)), m = Math.ceil(midY(xq)), gq = Math.ceil(grdY(xq));
      const fs = (farY(xq + 1) - farY(xq - 1)) * sgn, ms = (midY(xq + 1) - midY(xq - 1)) * sgn; // a slope that falls toward the light is lit
      for (let yq = Math.max(0, f); yq < H; yq++) {
        const dth = BAYER[(yq & 3) * 4 + (xq & 3)] - .5;
        if (yq < m) { // the far range: blue-grey rock, snow on the heights, the most air
          const lk = Math.max(0, Math.min(1, .5 - fs * .9 + dth * .3 + (noise(xq / 9, yq / 6) - .5) * .5));
          let c = mix(lit(mul(rockF, .7 + lk * .5)), air, .55);
          const snowLine = HOR - 92 + noise(xq / 17, 4) * 22;
          if (yq < snowLine && noise(xq / 6, yq / 4) > .28 - (snowLine - yq) * .012) c = mix(lit(mul(snow, .78 + lk * .3)), air, .3);
          if (yq - f < 1) c = mix(c, P.lip, .5);
          put(xq, yq, c); continue;
        }
        if (yq < gq) { // the nearer range: green and rock, less air
          const lk = Math.max(0, Math.min(1, .5 - ms * 1.1 + dth * .35 + (noise(xq / 11, yq / 7) - .5) * .6));
          let c = mix(lit(mul(mix(rockM, grass, noise(xq / 25, yq / 12)), .62 + lk * .55)), air, .38);
          if (yq - m < 1) c = mix(c, P.lip, .45);
          put(xq, yq, c); continue;
        }
        // the ground: grass in folds, dry patches, a little air far off
        const h = noise(xq / 40, yq / 14), sh = Math.max(0, Math.min(.999, .55 + (noise(xq / 18 + 3, yq / 9) - .5) * .9 + dth * .25));
        const base = h > .62 ? mix(grass, dry, (h - .62) * 2.2) : grass, hz = Math.max(0, .3 - (yq - HOR) / 260);
        let c = mix(lit(mul(base, .58 + sh * .6)), air, hz);
        if (yq - gq < 1) c = mix(c, P.lip, .4);
        put(xq, yq, c);
      }
    }
    a.putImageData(img, 0, 0);
    // the trees on the ground, the nearer (lower) the larger; dark cypresses and silver olives, each with its shadow
    const tree = (tx, kind, sc, lift = 0) => {
      const by = Math.round(grdY(tx) + 4 + (sc - 1) * 26) + lift, hz = Math.max(0, .3 - (by - HOR) / 220);
      const tint = (c) => mix(lit(c), air, hz);
      a.fillStyle = 'rgba(16, 20, 12, .3)'; a.beginPath(); a.ellipse(tx + (fromRight ? -1 : 1) * 5 * sc, by + 1, 6 * sc, 1.6 * sc, 0, 0, TAU); a.fill();
      if (kind === 'cypress') {
        const h = Math.round(30 * sc), w = Math.round(4.2 * sc), dk = tint(hex('#2e4a2c')), md = tint(hex('#3f6038')), li = tint(hex('#5c7c48'));
        a.fillStyle = rgb(tint(hex('#4a3a2c'))); a.fillRect(tx, by - 2, 1, 3);
        for (let j = 0; j < h; j++) {
          const v = j / h, ww = Math.max(1, Math.round(w * Math.sin(Math.min(1, (1 - v) * 1.1) * Math.PI * .5 + .25) * (v < .15 ? v / .15 * .6 + .4 : 1))), y = by - 2 - j;
          a.fillStyle = rgb(dk); a.fillRect(tx - ww, y, ww * 2 + 1, 1);
          a.fillStyle = rgb(md); a.fillRect(fromRight ? tx : tx - ww + 1, y, ww, 1);
          if ((j + tx) % 4 === 0) { a.fillStyle = rgb(li); a.fillRect(fromRight ? tx + ww - 1 : tx - ww + 1, y, 1, 1); }
        }
        return;
      }
      const h = Math.round(6 * sc), r = Math.max(3, Math.round(4.5 * sc)), cy = by - h - r + 1;
      const leaf = tint(hex('#93a274')), leafD = tint(hex('#5c6a46')), bark = tint(hex('#4a3a2c'));
      const disc = (cx, cyy, rr, c) => { a.fillStyle = rgb(c); for (let yy = -rr; yy <= rr; yy++) { const w = Math.round(Math.sqrt(rr * rr - yy * yy)); a.fillRect(cx - w, cyy + yy, w * 2 + 1, 1); } };
      a.fillStyle = rgb(bark); a.fillRect(tx, by - h, 2, h); a.fillRect(tx - 2, by - h - 1, 2, 2); a.fillRect(tx + 2, by - h - 2, 2, 2);
      for (const [dx, dy, k] of [[-r, 1, .9], [r, 0, 1], [0, -2, 1.1]]) disc(tx + dx, cy + dy + 1, Math.round(r * k), leafD);
      const lo = fromRight ? 1 : -1;
      for (const [dx, dy, k] of [[-r, 0, .8], [r, -1, .9], [0, -3, 1]]) disc(tx + dx + lo, cy + dy, Math.round(r * k * .85), leaf);
      a.fillStyle = rgb(mix(leaf, P.lip, .35)); for (const [dx, dy] of [[-r, -2], [0, -5], [r, -3]]) a.fillRect(tx + dx - 1 + lo, cy + dy - Math.round(r * .5), 3, 1);
    };
    for (const [tx, kind, sc] of [[150, 'cypress', .6], [178, 'olive', .55], [236, 'cypress', .55], [262, 'cypress', .7], [300, 'olive', .6], [352, 'cypress', .62], [386, 'olive', .55],
      [418, 'cypress', .7], [462, 'olive', .6], [498, 'cypress', .6], [14, 'cypress', 1.2], [34, 'olive', 1.1], [52, 'cypress', .95], [618, 'olive', .9], [600, 'cypress', 1.05]]) tree(tx, kind, sc);
    if (PAD) for (const [tx, kind, sc] of [[-150, 'olive', .6], [-112, 'cypress', .7], [-60, 'olive', .9], [-34, 'cypress', 1.1], [664, 'cypress', .7], [700, 'olive', .6], [742, 'cypress', 1], [780, 'olive', .85]]) if (tx > -PAD - 20 && tx < W + PAD + 20) tree(tx, kind, sc); // (the sides')
    // bushes and rocks in the near corners, the darkest and largest things in the picture
    for (const [bx0, by0, r, c] of [[6, 352, 14, '#3c5230'], [26, 358, 11, '#4a6238'], [-4, 330, 12, '#34482a'], [634, 356, 12, '#3c5230'], [618, 360, 9, '#4a6238']]) {
      const col = lit(hex(c)), hi = mix(col, P.lip, .3);
      for (let yy = -r; yy <= r; yy++) { const w = Math.round(Math.sqrt(r * r - yy * yy) * (1 + noise(bx0 + yy, 3) * .2)); a.fillStyle = rgb(yy < -r / 2 ? hi : col); a.fillRect(bx0 - w, by0 + yy, w * 2 + 1, 1); }
    }
  }
  // the porch open at the back (the select's new look): a low parapet, slim columns of the back row, a frieze under the
  // ceiling, and between them the land (landscape), so the heroes stand against the view
  function openBack(bl, br, bt, bf, cols, wall, wallD, dark) {
    const ph = Math.round(s(22) * DEPTH), fz = Math.round(s(7) * DEPTH);
    for (let yy = Math.round(bf - ph); yy < Math.ceil(bf); yy++) { const v = (yy - (bf - ph)) / ph; a.fillStyle = rgb(mix(wall, wallD, v * .6)); a.fillRect(Math.floor(bl), yy, Math.ceil(br - bl), 1); }
    hline(a, bl, br, Math.round(bf - ph), rgb(mix(wall, [255, 252, 240], .3 * day + .1))); // the parapet's lit coping
    hline(a, bl, br, Math.round(bf - ph) + 1, rgb(wallD));
    for (let jx = bl + s(9); jx < br; jx += s(18)) { a.fillStyle = rgb(mul(wallD, .85), .45); a.fillRect(Math.round(jx), Math.round(bf - ph) + 2, 1, ph - 2); }
    a.fillStyle = rgb(wallD); a.fillRect(Math.floor(bl), Math.floor(bt), Math.ceil(br - bl), fz);
    hline(a, bl, br, Math.floor(bt) + fz, rgb(mul(wallD, .7)));
    for (const c of cols) { // the back row: thinner, in the porch's shade
      const cx = Math.round(bx(c)), r = Math.max(2, Math.round(s(4.2) * DEPTH));
      for (let i = -r; i <= r; i++) { const u = (i + r) / (2 * r), sd = sideK(u); a.fillStyle = rgb(mix(mul(wallD, .8), wall, sd)); a.fillRect(cx + i, Math.floor(bt) + fz, 1, Math.ceil(bf - ph - bt - fz)); }
    }
  }
  // the annex: a small shrine of the temple's marble beside its steps, on three steps of its own; pilasters at its corners,
  // a cornice and a low gable with a bronze fire bowl, and on its face a sunk panel the buttons are set into (sanctuary.js)
  function annexOf(A, S0, stone, shade, deep, dark) {
    const s = (v) => Math.round(v * A.k); S0 = A.sy; // (pose170: at its own size and place, whatever the temple's: templeBox)
    const { x0, x1, top, base, face } = A, w = x1 - x0;
    for (let i = 2; i >= 0; i--) { // its steps
      const e = s(2 + i * 3), y = S0 + s(i * 4), y2 = S0 + s(i * 4 + 4);
      a.fillStyle = rgb(mix(stone, P.light, .1 * day)); a.fillRect(x0 - e, y, w + e * 2, Math.max(2, s(1.4)));
      a.fillStyle = rgb(shade); a.fillRect(x0 - e, y + Math.max(2, s(1.4)), w + e * 2, y2 - y - Math.max(2, s(1.4)));
      a.fillStyle = rgb(mix(stone, [255, 250, 235], .25 * day)); a.fillRect(x0 - e, y, w + e * 2, 1);
    }
    const bodyTop = top + s(12);
    for (let i = 0; i < w; i++) { const sd = sideK(i / (w - 1)); a.fillStyle = rgb(sd > .7 ? stone : sd > .3 ? mix(shade, stone, (sd - .3) / .4) : mix(deep, shade, sd / .3)); a.fillRect(x0 + i, bodyTop, 1, S0 - bodyTop); }
    // courses of the wall
    for (let yy = bodyTop + s(7), row = 0; yy < S0; yy += s(7), row++) { hline(a, x0, x1, yy, rgb(mul(deep, .9), .35)); for (let jx = x0 + (row % 2 ? s(8) : s(2)); jx < x1; jx += s(16)) { a.fillStyle = rgb(mul(deep, .9), .3); a.fillRect(Math.round(jx), yy - s(7) + 1, 1, s(7) - 1); } }
    // the pilasters
    const pw = s(5);
    for (const [px0, lt] of [[x0, !fromRight], [x1 - pw, fromRight]]) { a.fillStyle = rgb(lt ? mix(stone, [255, 252, 240], .15 * day) : shade); a.fillRect(px0, bodyTop, pw, S0 - bodyTop); a.fillStyle = rgb(deep); a.fillRect(lt ? px0 + pw - 1 : px0, bodyTop, 1, S0 - bodyTop); }
    // the sunk panel: shaded inside, its upper and inner edges dark, its sill lit
    a.fillStyle = rgb(mul(shade, .78)); a.fillRect(face.x0, face.y0, face.x1 - face.x0, face.y1 - face.y0);
    a.fillStyle = rgb(mul(deep, .8)); a.fillRect(face.x0, face.y0, face.x1 - face.x0, 2); a.fillRect(fromRight ? face.x0 : face.x1 - 2, face.y0, 2, face.y1 - face.y0);
    a.fillStyle = rgb(mix(stone, [255, 252, 240], .25 * day + .1)); a.fillRect(face.x0 - 1, face.y1, face.x1 - face.x0 + 2, 1);
    // the cornice: an overhanging band, lit on top, its shadow on the wall, dentils under it
    const cy0 = top + s(6);
    a.fillStyle = rgb(stone); a.fillRect(x0 - s(3), cy0, w + s(6), s(5));
    a.fillStyle = rgb(mix(stone, [255, 252, 240], .3 * day + .1)); a.fillRect(x0 - s(3), cy0, w + s(6), 1);
    a.fillStyle = rgb(deep); a.fillRect(x0 - s(3), cy0 + s(5) - 1, w + s(6), 1);
    a.fillStyle = `rgba(20, 10, 30, ${.18 + .2 * day})`; a.fillRect(x0, cy0 + s(5), w, s(2));
    for (let jx = x0 + 1; jx < x1 - 1; jx += 4) { a.fillStyle = rgb(shade); a.fillRect(jx, cy0 + s(5), 2, 2); }
    // the low gable
    const mx = Math.round((x0 + x1) / 2), gh = s(7);
    poly(a, [[x0 - s(3), cy0], [x1 + s(3), cy0], [mx, cy0 - gh]], rgb(shade));
    poly(a, [[x0, cy0 - 1], [x1, cy0 - 1], [mx, cy0 - gh + 2]], rgb(mix(stone, shade, .4)));
    for (let i = 0; i <= gh; i++) { const xx = Math.round((x0 - s(3)) + (mx - (x0 - s(3))) * i / gh), yy = cy0 - i; a.fillStyle = rgb(mix(stone, [255, 252, 240], .3 * day + .1)); a.fillRect(xx, yy, 2, 1); a.fillRect(Math.round(x1 + s(3) - (x1 + s(3) - mx) * i / gh) - 1, yy, 2, 1); }
    // the gold serpent ring over the panel
    const rcx = mx, rcy = Math.round((cy0 + s(5) + face.y0) / 2) + 1;
    a.fillStyle = rgb(mix(GOLD, deep, .2)); a.fillRect(rcx - 3, rcy - 3, 6, 1); a.fillRect(rcx - 3, rcy + 3, 6, 1); a.fillRect(rcx - 4, rcy - 2, 1, 5); a.fillRect(rcx + 3, rcy - 2, 1, 5);
    a.fillStyle = rgb(mix(GOLD, [255, 248, 210], .4)); a.fillRect(rcx - 1, rcy - 3, 2, 1);
    // its shadow on the ground, away from the light
    a.fillStyle = `rgba(20, 10, 30, ${.12 + .18 * day * sunUp})`; poly(a, [[fromRight ? x0 : x1, S0 + s(12)], [fromRight ? x0 - s(18) : x1 + s(18), S0 + s(12)], [fromRight ? x0 - s(10) : x1 + s(10), S0 - s(30)], [fromRight ? x0 : x1, S0 - s(40)]], a.fillStyle);
  }
  // ---- a fluted Doric column: a little thinner at the top (entasis), shaded as a cylinder lit from one side, its flutes
  // in alternating light and shadow, an echinus and an abacus on top, its foot darkened where it meets the floor
  function column(cx, y0, y1, r, stone, shade, deep) {
    const capH = s(7), shaftTop = y0 + capH, hgt = y1 - shaftTop;
    for (let yy = shaftTop; yy < y1; yy++) {
      const v = (yy - shaftTop) / hgt, rr = r * (.86 + .14 * Math.sin(Math.min(1, v * 1.15) * Math.PI / 2)), w = Math.round(rr * 2);
      const x0 = Math.round(cx - rr);
      for (let i = 0; i < w; i++) {
        const u = (i + .5) / w, n = Math.cos((u - .5) * Math.PI), sd = sideK(u); // n: facing us
        let k = .42 + .58 * Math.max(0, Math.min(1, sd * 1.25 - .1)) * (.6 + .4 * n);
        const flute = ((i + (fromRight ? 0 : 1)) % 3); if (flute === 0) k *= .82; else if (flute === 1 && sd > .45) k = Math.min(1.08, k * 1.08);
        if (v < .07) k *= .78 + v * 3; // the shade under the capital
        if (v > .94) k *= .9;
        a.fillStyle = rgb(k > .98 ? mix(stone, [255, 252, 240], (k - .98) * 3) : k > .7 ? mix(shade, stone, (k - .7) / .28) : mix(deep, shade, Math.max(0, (k - .3) / .4)));
        a.fillRect(x0 + i, yy, 1, 1);
      }
    }
    // echinus: a cushion swelling out, lit on top; necking lines under it
    const er = r + s(2.5);
    for (let j = 0; j < s(3); j++) { const w = Math.round(r + (er - r) * (j / s(3))); a.fillStyle = rgb(j === s(3) - 1 ? stone : mix(shade, stone, j / s(3))); a.fillRect(Math.round(cx - w), shaftTop - s(3) + j - 1, w * 2, 1); }
    a.fillStyle = rgb(deep); a.fillRect(Math.round(cx - r), shaftTop + s(1), Math.round(r * 2), 1);
    // abacus: a square slab
    const ab = r + s(3.5);
    a.fillStyle = rgb(stone); a.fillRect(Math.round(cx - ab), y0, Math.round(ab * 2), s(3));
    a.fillStyle = rgb(shade); a.fillRect(Math.round(cx - ab), y0 + s(3) - 1, Math.round(ab * 2), 1);
    a.fillStyle = rgb(deep); a.fillRect(fromRight ? Math.round(cx - ab) : Math.round(cx + ab) - 1, y0, 1, s(3));
    // where it stands
    a.fillStyle = 'rgba(20, 10, 30, .25)'; a.fillRect(Math.round(cx - r - 1), y1 - 1, Math.round(r * 2 + 2), 1);
  }
  // ---- the entablature: the architrave (a plain band: the name is carved there, sanctuary.js), the frieze of triglyphs and
  // metopes with gold shields, the cornice overhanging on mutules and throwing its shadow down the frieze
  function entablature(L, R, S0, stone, shade, deep, dark) {
    slots = []; band = [Math.max(0, L - s(4)), S0 - s(132), Math.min(W, R + s(4)), S0 - s(120)];
    const ar0 = S0 - s(120), ar1 = S0 - s(110);
    a.fillStyle = rgb(shade); a.fillRect(L - s(4), ar0, R - L + s(8), ar1 - ar0);
    a.fillStyle = rgb(stone); a.fillRect(L - s(4), ar0, R - L + s(8), s(1.5));
    a.fillStyle = rgb(deep); a.fillRect(L - s(4), ar1 - 1, R - L + s(8), 1);
    // regulae and guttae: small drops under the taenia, over each triglyph
    const fr0 = S0 - s(132), fr1 = S0 - s(120);
    a.fillStyle = rgb(mix(stone, shade, .3)); a.fillRect(L - s(4), fr1 - 1, R - L + s(8), s(1.5));
    a.fillStyle = rgb(dark); a.fillRect(L - s(4), fr0, R - L + s(8), fr1 - fr0 - 1);
    const tw = s(6), step = s(20);
    for (let fx = L - s(2), n = 0; fx < R; fx += step, n++) {
      // triglyph: three bars, two grooves
      a.fillStyle = rgb(shade); a.fillRect(fx, fr0, tw, fr1 - fr0 - 1);
      a.fillStyle = rgb(mul(deep, .8)); a.fillRect(fx + Math.round(tw / 3), fr0 + 1, 1, fr1 - fr0 - 3); a.fillRect(fx + Math.round(tw * 2 / 3), fr0 + 1, 1, fr1 - fr0 - 3);
      a.fillStyle = rgb(stone); a.fillRect(fromRight ? fx + tw - 1 : fx, fr0, 1, fr1 - fr0 - 1);
      for (let gx = 0; gx < tw; gx += 2) { a.fillStyle = rgb(shade); a.fillRect(fx + gx, fr1 + 1, 1, 1); }
      // metope: a sunk panel, a gold shield on it
      const mx = fx + tw, mw = step - tw;
      if (mx + mw > R + s(4)) break;
      a.fillStyle = rgb(mix(deep, shade, .35)); a.fillRect(mx + 1, fr0 + 1, mw - 2, fr1 - fr0 - 3);
      if (g.emblem) { slots.push([mx + 1, fr0 + 1, mw - 2, fr1 - fr0 - 3]); continue; } // (the carved emblem goes here: drawFrieze)
      a.fillStyle = rgb(mix(GOLD, deep, .25)); a.beginPath(); a.arc(mx + mw / 2, (fr0 + fr1) / 2 - 1, s(2.4), 0, TAU); a.fill();
      a.fillStyle = rgb(mix(GOLD, [255, 250, 220], .35)); a.fillRect(Math.round(mx + mw / 2 - s(1.2)), Math.round((fr0 + fr1) / 2 - s(2)), 2, 1);
    }
    // the cornice: a deep slab with mutules under it, lit on its face, its shadow down the frieze
    const co0 = S0 - s(138), co1 = S0 - s(132);
    a.fillStyle = 'rgba(14, 6, 22, .42)'; a.fillRect(L - s(4), fr0, R - L + s(8), s(3));
    a.fillStyle = rgb(deep); a.fillRect(L - s(9), co1 - s(1.5), R - L + s(18), s(1.5));
    for (let mx = L - s(8); mx < R + s(8); mx += s(10)) { a.fillStyle = rgb(mul(deep, .75)); a.fillRect(mx, co1 - s(1.5), s(4), s(1.5)); }
    a.fillStyle = rgb(stone); a.fillRect(L - s(10), co0, R - L + s(20), co1 - co0 - s(1.5));
    a.fillStyle = rgb(mix(stone, [255, 252, 240], .3 * day)); a.fillRect(L - s(10), co0, R - L + s(20), 1);
    a.fillStyle = rgb(shade); a.fillRect(L - s(10), co1 - s(1.5) - 1, R - L + s(20), 1);
  }
  // ---- the pediment: the gable, its raking cornice lit along the top with a dark soffit under it, the tympanum set back in
  // its shadow; on it in relief a serpent coiled round a gold disc, its body running out to both corners; gold palmettes
  // at the apex and the corners
  function pediment(L, R, T0, S0, stone, shade, deep) {
    const base = S0 - s(138), ext = s(11), xl = L - ext, xr = R + ext, ya = base - s(33), m = (base - ya) / (T0 - xl);
    const cw = s(5), dd = cw * Math.sqrt(1 + m * m); // the raking cornice's width, measured upright
    const tri3 = (dy, fill) => poly(a, [[xl + dy / m, base], [xr - dy / m, base], [T0, ya + dy]], fill);
    tri3(-1, rgb(deep)); // the cornice's under edge, one pixel proud
    tri3(0, rgb(stone));
    tri3(dd - 1, rgb(deep)); // the soffit
    const tym = mix(deep, shade, .3);
    tri3(dd + 1, rgb(mul(tym, .72))); // the cornice's shadow on the tympanum
    tri3(dd + s(3.5), rgb(tym));
    // the lit top edge of the raking cornice
    a.strokeStyle = rgb(mix(stone, [255, 252, 240], .35 * day + .15)); a.lineWidth = 1;
    a.beginPath(); a.moveTo(xl, base - .5); a.lineTo(T0, ya + .5); a.lineTo(xr, base - .5); a.stroke();
    // the relief, clipped to the tympanum
    a.save(); a.beginPath(); a.moveTo(xl + (dd + s(3.5)) / m, base); a.lineTo(xr - (dd + s(3.5)) / m, base); a.lineTo(T0, ya + dd + s(3.5)); a.closePath(); a.clip();
    const cy = base - s(11), rr = s(7);
    a.fillStyle = rgb(mix(GOLD, deep, .3)); a.beginPath(); a.arc(T0, cy, s(3.8), 0, TAU); a.fill();
    a.fillStyle = rgb(mix(GOLD, [255, 248, 210], .4)); a.fillRect(T0 - s(1.8), cy - s(2.6), s(2), 1);
    const body = (col, dy, wdt) => {
      a.strokeStyle = rgb(col); a.lineWidth = wdt; a.lineCap = 'round';
      a.beginPath(); a.arc(T0, cy + dy, rr, Math.PI * .7, Math.PI * 2.3); a.stroke();
      for (const sd of [-1, 1]) {
        a.beginPath();
        for (let i = 0; i <= 40; i++) {
          const u = i / 40, px = T0 + sd * (rr * .55 + u * ((T0 - xl) - s(26))), py = base - s(4.5) - Math.sin(u * Math.PI * 3.2) * s(2.2) * (1 - u * .5) + dy;
          if (i === 0) a.moveTo(T0 + sd * rr * .62, cy + rr * .78 + dy); else a.lineTo(px, py);
        }
        a.lineWidth = wdt; a.stroke();
      }
    };
    body(mul(tym, .7), 1, s(2.6)); body(shade, 0, s(2.2)); body(mix(stone, shade, .3), -1, 1);
    a.fillStyle = rgb(mix(GOLD, deep, .15)); a.fillRect(T0 - Math.round(rr * .7), cy + Math.round(rr * .55), 1, 1); // its eye
    a.restore();
    // acroteria: gold palmettes, a fan of leaves on a little scroll
    const gl = mix(GOLD, [255, 244, 200], .2), gd = mix(GOLD, deep, .45);
    const palm = (px, py, k) => {
      const r = s(5.5) * k;
      a.fillStyle = rgb(gd); a.beginPath(); a.arc(px, py, r, Math.PI, 0); a.fill();
      a.strokeStyle = rgb(gl); a.lineWidth = 1;
      for (let i = 0; i < 7; i++) { const an = Math.PI * (1.08 + i * .84 / 6); a.beginPath(); a.moveTo(px, py - 1); a.lineTo(px + Math.cos(an) * (r - .5), py + Math.sin(an) * (r - .5)); a.stroke(); }
      a.fillStyle = rgb(gd); a.fillRect(Math.round(px - r * .7), Math.round(py), Math.round(r * 1.4), s(1.6));
      a.fillStyle = rgb(gl); a.fillRect(Math.round(px - r * .7), Math.round(py), Math.round(r * 1.4), 1);
    };
    palm(T0, ya - s(1), 1.1); palm(xl + s(3), base - s(2), .8); palm(xr - s(3), base - s(2), .8);
  }

  // ---- the hillside behind the temple (sanctuary only): its skyline comes down from the top of the picture past the
  // temple's far end to the sea on the open side. A height field lit from the light's side (the slope's folds in light and
  // shade, dithered between five tones of grass), stone breaking through with a lit top and a dark foot, a farther ridge
  // in the haze above it, cypresses and olives throwing their shadows, nearer things larger and clearer.
  // In the harbour's pixels (640 x 360), as drawn (the same on screen in every language).
  const SKY = [[642, 18], [612, 22], [586, 34], [548, 46], [512, 66], [470, 88], [420, 108], [366, 130], [318, 152], [272, 170], [232, 188], [198, 210], [168, 236], [146, 258], [126, 280], [112, 300], [100, 330], [94, 362]];
  const skyY = (xq) => { for (let i = 1; i < SKY.length; i++) if (xq >= SKY[i][0]) { const [x0, y0] = SKY[i - 1], [x1, y1] = SKY[i]; return y0 + (y1 - y0) * (xq - x0) / (x1 - x0); } return H + 1; };
  const ridgeY = (xq) => skyY(xq) - 26 - 16 * noise(xq / 40, 3) - 10 * noise(xq / 13, 7); // the farther ridge
  function hillside() {
    const img = a.createImageData(WW, H), d = img.data;
    const put = (xq, yq, c) => { const o = (yq * WW + xq + PAD) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    const air = P.isleNear, hazeK = (yq) => .5 - .3 * Math.min(1, yq / H); // farther up the slope, more of the harbour's air
    const tones = (base, yq) => { const h = hazeK(yq); return [.55, .7, .84, 1, 1.14].map((k) => mix(lit(mul(base, k)), air, h)); };
    const grass = hex('#7f8a4c'), dry = hex('#9a9258'), rockC = hex('#a59d88');
    // the farther ridge: flat, hazy, its own skyline lit
    for (let xq = 200; xq < W + PAD; xq++) {
      const top = Math.max(0, Math.ceil(ridgeY(xq))), near = Math.max(0, Math.ceil(skyY(xq)));
      for (let yq = top; yq < Math.min(near, H); yq++) {
        const n = noise(xq / 22, yq / 10), c = mix(lit(mul(grass, .78 + n * .2)), air, .62);
        put(xq, yq, yq === top ? mix(c, P.lip, .4) : c);
      }
    }
    const hf = (xq, yq) => noise(xq / 46, yq / 22) * .62 + noise(xq / 15, yq / 9) * .28 + noise(xq / 5, yq / 4) * .1;
    const sgn = fromRight ? 1 : -1;
    for (let xq = SKY[SKY.length - 1][0]; xq < W + PAD; xq++) {
      const top = Math.max(0, Math.ceil(skyY(xq)));
      for (let yq = top; yq < H; yq++) {
        const dx = hf(xq + 1, yq) - hf(xq - 1, yq), dy = hf(xq, yq + 1) - hf(xq, yq - 1);
        let sh = .5 + sgn * dx * 9 - dy * 5 + (noise(xq / 70, yq / 40) - .5) * .5; // lit folds, shaded folds
        const st = noise(xq / 12 + 40, yq / 7), dryK = noise(xq / 60 + 9, yq / 30);
        const T = tones(dryK > .62 ? mix(grass, dry, (dryK - .62) * 2.2) : grass, yq);
        if (st > .76) { // stone breaking through: lit on its top, dark at its foot
          const above = noise(xq / 12 + 40, (yq - 2) / 7) > .76, below = noise(xq / 12 + 40, (yq + 2) / 7) > .76;
          const R = tones(rockC, yq);
          put(xq, yq, !above ? R[4] : !below ? R[0] : sh > .5 ? R[3] : R[2]); continue;
        }
        if (noise(xq / 12 + 40, (yq - 3) / 7) > .76) { put(xq, yq, T[0]); continue; } // the stone's shadow on the grass under it
        sh = Math.max(0, Math.min(.999, sh + (BAYER[(yq & 3) * 4 + (xq & 3)] - .5) * .22));
        let c = T[Math.floor(sh * 5)];
        if (yq - top < 1) c = mix(T[4], P.lip, .45); // the skyline, lit by the sky
        put(xq, yq, c);
      }
    }
    a.putImageData(img, 0, 0);
    // trees: olives (silver-green round clumps on a dark forked trunk) and cypresses (dark flames), each with its shadow
    // on the slope, toward the side away from the light; the nearer (lower) the larger and the less hazy
    const tree = (tx, kind, sc) => {
      const by = Math.round(skyY(tx) + (kind === 'far' ? 3 : 6) + (sc - 1) * 10), hz = hazeK(by);
      const tint = (c) => mix(lit(c), air, hz);
      const shx = (fromRight ? -1 : 1) * Math.round(5 * sc);
      a.fillStyle = 'rgba(16, 20, 12, .32)'; a.beginPath(); a.ellipse(tx + shx, by + 1, 6 * sc, 1.6 * sc, 0, 0, TAU); a.fill();
      if (kind === 'cypress') {
        const h = Math.round(26 * sc), w = Math.round(4 * sc), dk = tint(hex('#2e4a2c')), md = tint(hex('#3f6038')), li = tint(hex('#5c7c48'));
        a.fillStyle = rgb(tint(hex('#4a3a2c'))); a.fillRect(tx, by - 2, 1, 3);
        for (let j = 0; j < h; j++) {
          const v = j / h, ww = Math.max(1, Math.round(w * Math.sin(Math.min(1, (1 - v) * 1.1) * Math.PI * .5 + .25) * (v < .15 ? v / .15 * .6 + .4 : 1)));
          const y = by - 2 - j;
          a.fillStyle = rgb(dk); a.fillRect(tx - ww, y, ww * 2 + 1, 1);
          a.fillStyle = rgb(md); a.fillRect(fromRight ? tx : tx - ww + 1, y, ww, 1);
          if ((j + tx) % 4 === 0) { a.fillStyle = rgb(li); a.fillRect(fromRight ? tx + ww - 1 : tx - ww + 1, y, 1, 1); }
        }
        return;
      }
      const h = Math.round(6 * sc), r = Math.max(3, Math.round(4 * sc)), cy = by - h - r + 1;
      const leaf = tint(hex('#93a274')), leafD = tint(hex('#5c6a46')), leafL = mix(leaf, P.lip, .35), bark = tint(hex('#4a3a2c'));
      const disc = (cx, cyy, rr, c) => { a.fillStyle = rgb(c); for (let yy = -rr; yy <= rr; yy++) { const w = Math.round(Math.sqrt(rr * rr - yy * yy)); a.fillRect(cx - w, cyy + yy, w * 2 + 1, 1); } };
      a.fillStyle = rgb(bark); a.fillRect(tx, by - h, 2, h); a.fillRect(tx - 2, by - h - 1, 2, 2); a.fillRect(tx + 2, by - h - 2, 2, 2);
      for (const [dx, dy, k] of [[-r, 1, .9], [r, 0, 1], [0, -2, 1.1]]) disc(tx + dx, cy + dy + 1, Math.round(r * k), leafD);
      const lo = fromRight ? 1 : -1;
      for (const [dx, dy, k] of [[-r, 0, .8], [r, -1, .9], [0, -3, 1]]) disc(tx + dx + lo, cy + dy, Math.round(r * k * .85), leaf);
      for (const [dx, dy] of [[-r, -2], [0, -5], [r, -3]]) { a.fillStyle = rgb(leafL); a.fillRect(tx + dx - 1 + lo, cy + dy - Math.round(r * .5), 3, 1); }
    };
    for (const [tx, kind, sc] of [[330, 'far', .7], [372, 'far', .75], [560, 'far', .8], [598, 'cypress', .7], [612, 'far', .85], [120, 'olive', .9], [158, 'olive', 1.05], [176, 'cypress', 1.1], [188, 'olive', 1.2], [530, 'olive', 1], [568, 'cypress', .9], [606, 'olive', 1.1]]) tree(tx, kind, sc);
  }

  // each frame: the stone, the light on the chosen plinth (and a fainter one on a hovered plinth), the fire
  function draw(t, { sel = -1, hover = -1, marks = null, occ = null } = {}) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, WW, H);
    x.drawImage(cache, 0, 0); x.setTransform(1, 0, 0, 1, PAD, 0);
    const B = templeBox(g), pl = B.plinth;
    // where a hero stands, the shadow of its feet on the plinth's top (soft, a little toward the side away from the light)
    if (occ && g.land) for (const i of occ) {
      const cx = bayX(i, g) + (fromRight ? -1 : 1) * s(1), cy = B.stand + 1, rx = s(9), ry = Math.max(2, s(2.2));
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rx); gr.addColorStop(0, `rgba(24, 14, 20, ${.5 + .1 * day})`); gr.addColorStop(.6, 'rgba(24, 14, 20, .22)'); gr.addColorStop(1, 'rgba(24, 14, 20, 0)');
      x.save(); x.translate(cx, cy); x.scale(1, ry / rx); x.translate(-cx, -cy); x.fillStyle = gr; x.fillRect(cx - rx, cy - rx, rx * 2, rx * 2); x.restore();
    }
    const ring = (i, col, k) => {
      const cx = bayX(i, g), ty = g.sy - pl.back - pl.h - 2 - pl.top / 2, rx = pl.w / 2 + 1, ry = pl.top / 2 + 1.5;
      // the light standing up from the plinth
      const bm = x.createLinearGradient(0, ty - s(70), 0, ty); bm.addColorStop(0, rgb(col, 0)); bm.addColorStop(1, rgb(col, .14 * k));
      x.fillStyle = bm; x.fillRect(cx - rx, ty - s(70), rx * 2, s(70));
      const gr = x.createRadialGradient(cx, ty, 1, cx, ty, rx * 1.6); gr.addColorStop(0, rgb(col, (.42 + .25 * day) * k)); gr.addColorStop(1, rgb(col, 0));
      x.fillStyle = gr; x.fillRect(cx - rx * 2, ty - rx, rx * 4, rx * 2);
      // the ring on its top
      x.strokeStyle = rgb(mix(col, [255, 255, 255], .35), .9 * k); x.lineWidth = 1; x.beginPath(); x.ellipse(cx, ty, rx - 2, ry, 0, 0, TAU); x.stroke();
      x.strokeStyle = rgb(col, .5 * k); x.beginPath(); x.ellipse(cx, ty, rx + 1, ry + 1.5, 0, 0, TAU); x.stroke();
      // the gold ring on its die, lit
      x.fillStyle = rgb(mix(col, [255, 255, 255], .4), .9 * k); x.fillRect(Math.round(cx) - 2, g.sy - pl.back - Math.round(pl.h / 2) - 1, 4, 1);
    };
    if (marks) for (const i of marks) ring(i, [240, 96, 79], .85 + .15 * Math.sin(t * 3));
    if (hover >= 0 && hover !== sel) ring(hover, [255, 226, 160], .45);
    if (sel >= 0 && !marks?.includes(sel)) { // (a marked plinth keeps its red light, chosen or not)
      const pulse = .85 + .15 * Math.sin(t * 2.2);
      ring(sel, [255, 222, 140], pulse);
      const cx = bayX(sel, g), ty = g.sy - pl.back - pl.h - 2;
      for (let n = 0; n < 6; n++) { const ph = (t * .4 + n / 6) % 1; x.fillStyle = rgb([255, 236, 170], (1 - ph) * .7); x.fillRect((cx + Math.sin(n * 2.3 + t * .7) * pl.w * .42) | 0, (ty - ph * s(60)) | 0, 1, 1); }
    }
    for (const [d, ph] of [[-B.brazier, 0], [B.brazier, 1.7]]) { const bxx = g.tx + d; if (bxx > 10 && bxx < W - 10 && !(B.annex && d > 0)) brazier(bxx, g.sy + s(13), t + ph); }
    if (B.annex) { const A = B.annex; brazier(Math.round((A.x0 + A.x1) / 2), A.top - Math.round(2 * A.k), t + 1.7, .7); }
  }
  // a bronze brazier on a tripod at each end of the steps; its glow on the stone around it, stronger at night
  function brazier(bxx, byy, t) {
    const bronze = lit(BRONZE, 1.15), dk = mul(bronze, .55), hi = mix(bronze, GOLD, .5);
    const gk = .12 + warm * .34 + Math.sin(t * 7.3) * .03 + Math.sin(t * 13.1) * .02;
    const gr = x.createRadialGradient(bxx, byy - 30, 2, bxx, byy - 30, 46 + warm * 40); gr.addColorStop(0, rgb(FIRE[1], gk)); gr.addColorStop(1, 'rgba(240,122,34,0)');
    x.fillStyle = gr; x.fillRect(bxx - 90, byy - 120, 180, 150);
    // the tripod: three legs, splayed, with a ring between them
    x.fillStyle = rgb(dk);
    for (let j = 0; j < 22; j++) { const sp = j / 22 * 5; x.fillRect(Math.round(bxx - 6 + sp * .2 - (22 - j) * .12), byy - j, 1, 1); x.fillRect(Math.round(bxx + 5 + (22 - j) * .12), byy - j, 1, 1); }
    x.fillRect(bxx, byy - 22, 1, 22);
    x.fillStyle = rgb(bronze); x.fillRect(bxx - 5, byy - 11, 11, 1);
    // the bowl, lit on its rim
    for (let j = 0; j < 6; j++) { const w = 10 - Math.round(j * j / 4); x.fillStyle = rgb(mix(bronze, dk, j / 6)); x.fillRect(bxx - w, byy - 29 + j, w * 2 + 1, 1); }
    x.fillStyle = rgb(hi); x.fillRect(bxx - 11, byy - 30, 23, 1);
    x.fillStyle = rgb(mix(hi, FIRE[0], .3)); x.fillRect(fromRight ? bxx + 4 : bxx - 9, byy - 29, 5, 1);
    // the fire
    for (let n = 0; n < 6; n++) {
      const ph = (((t * (1.6 + n * .23) + n * .37) % 1) + 1) % 1, fx = bxx - 7 + n * 3 + Math.sin(t * 6 + n), hgt = 8 + ((n * 7) % 4) * 2 + Math.sin(t * 9 + n * 2) * 2;
      for (let j = 0; j < hgt; j++) { const q = j / hgt; x.fillStyle = rgb(FIRE[Math.max(0, Math.min(3, Math.floor(q * 3 + ph * .9)))], q > .8 ? .6 : 1); x.fillRect(Math.round(fx + Math.sin(t * 8 + j * .5 + n) * q * 1.5), byy - 31 - j, Math.max(1, Math.round((1 - q) * 2.4)), 1); }
    }
    for (let n = 0; n < 4; n++) { const ph = (((t * .8 + n / 4) % 1) + 1) % 1; x.fillStyle = rgb(FIRE[1], 1 - ph); x.fillRect((bxx + Math.sin(n * 3 + t) * 6) | 0, (byy - 40 - ph * 34) | 0, 1, 1); }
  }

  setHour(hour);
  return { draw, setHour, setGeo(ng) { g = tgeo(ng); drawStone(); }, setPad(p) { if (Math.round(p) !== PAD) { sizePad(p); drawStone(); } return PAD; }, get pad() { return PAD; }, get emblems() { return slots.length; }, get geo() { return g; }, bayX: (i) => bayX(i, g), get palette() { return P; }, get box() { return templeBox(g); } };
}
