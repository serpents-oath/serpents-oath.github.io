// BETA ONLINE: the temple on the cliff (Roy 26.10 18:08: the characters stand in a temple placed where Val stands on the
// home screen, without Val, over the same background; 18:50: much bigger, the five characters standing in it with room
// between them). The background is the campaign home's own harbour (homescene.js createScene, drawn as it is, untouched);
// this draws the temple on a transparent canvas of the same size (640 x 360 pixels, shown at 2x) laid over it, in the
// same hour's light (homescene.js paletteAt and lightAt).
// A Doric temple facing us: six columns and so five bays, one for each character's place; a pediment with gold acroteria;
// three steps; the rock it is built on running down into the cliff; a bronze brazier burning at each end of the steps
// (the fire moves; the stone is drawn once an hour). The chosen bay is lit gold.
// Its size and place: geo { tx, sy, k, rock } (the middle, the top of the steps where the characters stand, the scale:
// k = 1 is a bay of 40 pixels and columns of 110; hill: set into a hillside, Roy 26.10: "as if part of the mountain" —
// a grassy, stony slope rising behind it from the sea on its open side to the top of the picture past its far end,
// with olive trees, in the hour's light).
// Val's feet on the home screen are at V_FEET; sanctuary.js LAYOUT says how the select screen frames it.
import { paletteAt, lightAt } from '../homescene.js';

export const W = 640, H = 360;
// where Val stands on the home screen, in these pixels: the middle of her figure and the soles of her boots (style.css
// #title.home .val: 240 x 320 css pixels at right 232, bottom 118), so the temple can be measured from it
export const V_FEET = [464, 286];
export const GEO = { tx: V_FEET[0], sy: V_FEET[1], k: 1 };
export const TX = GEO.tx, SY = GEO.sy, BAY = 40;
export const bayX = (i, g = GEO) => g.tx + (i - 2) * BAY * g.k; // the middle of bay i (0..4, left to right as drawn)
const TAU = Math.PI * 2;
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const rgb = (a, al = 1) => `rgba(${Math.max(0, Math.min(255, a[0])) | 0},${Math.max(0, Math.min(255, a[1])) | 0},${Math.max(0, Math.min(255, a[2])) | 0},${al})`;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// smooth value noise (0..1) for the rock, the same everywhere and every time
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const p = hash(i, j), q = hash(i + 1, j), r = hash(i, j + 1), t = hash(i + 1, j + 1);
  return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
};
const MARBLE = hex('#e9e0cb'), GOLD = hex('#e0b048'), FIRE = [hex('#fff3b0'), hex('#ffc24a'), hex('#f07a22'), hex('#b8361c')];

// the temple's measurements at scale k (every length of the drawing is k times the small temple's)
export function templeBox(g = GEO) {
  const s = (v) => Math.round(v * g.k), half = s(118);
  return { left: g.tx - half, right: g.tx + half, colTop: g.sy - s(110), archTop: g.sy - s(120), entTop: g.sy - s(136), apex: g.sy - s(169), bay: BAY * g.k, brazier: half + s(12) };
}

export function createTemple(canvas, { hour = 21, geo = GEO } = {}) {
  const x = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
  const cache = document.createElement('canvas'); cache.width = W; cache.height = H; const a = cache.getContext('2d');
  let P = null, warm = 0, fromRight = true, g = geo;
  const s = (v) => Math.round(v * g.k);

  function setHour(h) {
    P = paletteAt(h); warm = .2 + P.night * .8;
    const L = lightAt(P); fromRight = !L || L.x >= g.tx; // (no light up: lit as if by the moon on the open side)
    drawStone();
  }
  // a stone colour in the hour's light: the sunlit side, the shade side, the dark (and the fire's warmth at night)
  const lit = (c, k = 1) => { const day = 1 - P.night; const base = mul(mix(c, mix(c, P.light, .3), .7), (.36 + day * .64) * k); return mix(base, mul(mix(c, FIRE[2], .35), .4 * k), P.night * .35); };

  function drawStone() {
    a.clearRect(0, 0, W, H);
    const T0 = g.tx, S0 = g.sy, B = templeBox(g);
    const stone = lit(MARBLE), shade = lit(MARBLE, .7), deep = lit(MARBLE, .5), dark = lit(MARBLE, .32);
    const L = B.left, R = B.right;
    if (g.hill) hillside();
    // the rock under it, from the steps down into the cliff (the harbour's own cliff colours)
    a.fillStyle = rgb(P.cliff); a.beginPath(); a.moveTo(L - s(8), S0 + s(12)); a.lineTo(R + s(8), S0 + s(12)); a.lineTo(R + s(30), H); a.lineTo(L - s(40), H); a.lineTo(L - s(22), S0 + s(34)); a.fill();
    a.fillStyle = rgb(mul(P.cliff, .72)); for (const [rx, ry, rw, rh] of [[-132, 30, 40, 6], [-78, 22, 56, 5], [20, 30, 48, 8], [88, 18, 34, 5], [-122, 48, 30, 7], [-60, 44, 70, 4]]) a.fillRect(T0 + s(rx), S0 + s(ry), s(rw), Math.max(1, s(rh)));
    a.fillStyle = rgb(P.lip); a.fillRect(L - s(8), S0 + s(12), R - L + s(16), 1);
    // the three steps
    for (let i = 0; i < 3; i++) { const y = S0 + s(i * 4), e = s(i * 5); a.fillStyle = rgb(i === 0 ? stone : shade); a.fillRect(L - e, y, R - L + e * 2, s(4)); a.fillStyle = rgb(deep); a.fillRect(L - e, y + s(4) - 1, R - L + e * 2, 1); }
    // the cella behind the columns: dark, a warm light from the door deep inside
    a.fillStyle = rgb(mul(dark, .55)); a.fillRect(L + s(8), S0 - s(104), R - L - s(16), s(104));
    const gr = a.createRadialGradient(T0, S0 - s(40), 4, T0, S0 - s(40), s(90)); gr.addColorStop(0, rgb(mix(FIRE[1], dark, .4), .18 + warm * .3)); gr.addColorStop(1, 'rgba(0,0,0,0)');
    a.fillStyle = gr; a.fillRect(L + s(8), S0 - s(104), R - L - s(16), s(104));
    a.fillStyle = rgb(mul(dark, .4)); a.fillRect(T0 - s(14), S0 - s(70), s(28), s(70)); // the door
    a.fillStyle = rgb(mix(FIRE[1], dark, .5), .25 + warm * .5); a.fillRect(T0 - s(12), S0 - s(66), s(24), s(66));
    // the columns: fluted, lit on the side the light is on
    for (const d of [-100, -60, -20, 20, 60, 100]) column(T0 + s(d), B.colTop, S0, s(5), stone, shade, deep);
    // the entablature: architrave, the frieze with its triglyphs and gold shields, the cornice
    a.fillStyle = rgb(shade); a.fillRect(L - s(4), S0 - s(120), R - L + s(8), s(10)); a.fillStyle = rgb(stone); a.fillRect(L - s(4), S0 - s(120), R - L + s(8), s(2));
    a.fillStyle = rgb(deep); a.fillRect(L - s(4), S0 - s(132), R - L + s(8), s(12));
    for (let fx = L - s(2); fx < R; fx += s(20)) { a.fillStyle = rgb(mul(deep, .66)); a.fillRect(fx, S0 - s(132), s(6), s(12)); a.fillStyle = rgb(mul(deep, .45)); a.fillRect(fx + s(2), S0 - s(131), 1, s(10)); a.fillStyle = rgb(mix(GOLD, deep, .35)); a.fillRect(fx + s(11), S0 - s(128), s(4), s(4)); }
    a.fillStyle = rgb(stone); a.fillRect(L - s(8), S0 - s(136), R - L + s(16), s(4)); a.fillStyle = rgb(shade); a.fillRect(L - s(8), S0 - s(133), R - L + s(16), 1);
    // the pediment and its gold acroteria
    const top = S0 - s(136), apex = top - s(30);
    a.fillStyle = rgb(stone); tri(a, L - s(10), top, R + s(10), top, T0, apex - s(3));
    a.fillStyle = rgb(deep); tri(a, L + s(2), top - 1, R - s(2), top - 1, T0, apex + s(4));
    a.fillStyle = rgb(mix(GOLD, deep, .55)); a.beginPath(); a.arc(T0, top - s(12), s(5), 0, TAU); a.fill(); // a gold shield in the tympanum
    for (const dx of [-36, 36]) { a.fillStyle = rgb(mix(GOLD, deep, .7)); a.fillRect(T0 + s(dx) - s(10), top - s(6), s(20), s(2)); }
    a.fillStyle = rgb(mix(GOLD, stone, .2));
    a.fillRect(T0 - s(2), apex - s(9), s(4), s(6)); a.fillRect(T0 - s(4), apex - s(6), s(8), s(2)); a.fillRect(L - s(12), top - s(5), s(4), s(5)); a.fillRect(R + s(8), top - s(5), s(4), s(5));
  }
  // the hillside behind the temple (sanctuary only): its skyline comes down from the top of the picture past the temple's
  // far end, behind the roof, to the sea at the cliff's height on the open side, then on down to the foreground. Grass in
  // two or three tones (value noise), patches of stone, tufts, olive trees on the slope and against the sky.
  // In the harbour's pixels (640 x 360), as drawn in Latin order (mirrored on screen in Hebrew).
  const SKY = [[642, 18], [612, 22], [586, 34], [548, 46], [512, 66], [470, 88], [420, 108], [366, 130], [318, 152], [272, 170], [232, 188], [198, 210], [168, 236], [146, 258], [126, 280], [112, 300], [100, 330], [94, 362]];
  const skyY = (xq) => { for (let i = 1; i < SKY.length; i++) if (xq >= SKY[i][0]) { const [x0, y0] = SKY[i - 1], [x1, y1] = SKY[i]; return y0 + (y1 - y0) * (xq - x0) / (x1 - x0); } return H + 1; };
  function hillside() {
    const haze = (c) => mix(lit(c), P.isleNear, .32); // a little of the harbour's air between us and the slope
    const grass = [haze(hex('#879050')), haze(hex('#717c48')), haze(hex('#5c683e'))], stone = haze(hex('#a49c88')), stoneD = haze(hex('#7a7466')), rim = mix(haze(hex('#b0b682')), P.lip, .3);
    const img = a.createImageData(W, H), d = img.data;
    const put = (xq, yq, c) => { const o = (yq * W + xq) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    for (let xq = SKY[SKY.length - 1][0]; xq < W; xq++) {
      const top = Math.max(0, Math.ceil(skyY(xq)));
      for (let yq = top; yq < H; yq++) {
        const n = noise(xq / 30, yq / 14) * .6 + noise(xq / 9, yq / 5) * .4, st = noise(xq / 11 + 40, yq / 7);
        let c = grass[n > .62 ? 0 : n > .4 ? 1 : 2];
        if (st > .78) c = noise(xq / 3, yq / 2) > .5 ? stone : stoneD; // the stone showing through
        else if (((xq * 7 + yq * 13) % 29 === 0) && n < .55) c = grass[2]; // a tuft
        if (yq - top < 1) c = rim; // the skyline, lit by the sky
        put(xq, yq, c);
      }
    }
    a.putImageData(img, 0, 0);
    // olive trees: a dark forked trunk, a crown of a few round clumps, silver-green, lit on top and shaded beneath
    const leaf = haze(hex('#93a274')), leafD = haze(hex('#5c6a46')), leafL = mix(leaf, P.lip, .35), bark = haze(hex('#4a3a2c'));
    const disc = (cx, cy, r, c) => { a.fillStyle = rgb(c); for (let yy = -r; yy <= r; yy++) { const w = Math.round(Math.sqrt(r * r - yy * yy)); a.fillRect(cx - w, cy + yy, w * 2 + 1, 1); } };
    for (const [tx, sc] of [[120, .8], [158, 1], [188, 1.15], [530, 1], [568, .85], [606, 1.1]]) {
      const by = Math.round(skyY(tx)) + 3, h = Math.round(6 * sc), r = Math.max(3, Math.round(4 * sc)), cy = by - h - r + 1;
      a.fillStyle = rgb(bark); a.fillRect(tx, by - h, 2, h); a.fillRect(tx - 2, by - h - 1, 2, 2); a.fillRect(tx + 2, by - h - 2, 2, 2);
      for (const [dx, dy, k] of [[-r, 1, .9], [r, 0, 1], [0, -2, 1.1]]) disc(tx + dx, cy + dy + 1, Math.round(r * k), leafD);
      for (const [dx, dy, k] of [[-r, 0, .8], [r, -1, .9], [0, -3, 1]]) disc(tx + dx, cy + dy, Math.round(r * k), leaf);
      for (const [dx, dy] of [[-r, -2], [0, -5], [r, -3]]) { a.fillStyle = rgb(leafL); a.fillRect(tx + dx - 1, cy + dy - Math.round(r * .5), 3, 1); }
    }
  }
  function column(cx, y0, y1, r, stone, shade, deep) {
    const w = r * 2;
    for (let i = 0; i < w; i++) {
      const u = i / (w - 1), sd = fromRight ? u : 1 - u;
      const col = sd > .62 ? stone : sd > .3 ? mix(shade, stone, (sd - .3) / .32) : mix(deep, shade, sd / .3);
      a.fillStyle = rgb(mul(col, i % 3 === 1 ? .9 : 1)); a.fillRect(cx - r + i, y0 + s(4), 1, y1 - y0 - s(4));
    }
    a.fillStyle = rgb(stone); a.fillRect(cx - r - s(3), y0, w + s(6), s(2)); a.fillStyle = rgb(shade); a.fillRect(cx - r - s(2), y0 + s(2), w + s(4), s(2));
  }
  const tri = (c, x1, y1, x2, y2, x3, y3) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.fill(); };

  // each frame: the stone, the light of the chosen bay, the fire
  function draw(t, { sel = -1 } = {}) {
    x.clearRect(0, 0, W, H);
    x.drawImage(cache, 0, 0);
    if (sel >= 0) {
      const cx = bayX(sel, g), S0 = g.sy, pulse = .8 + .2 * Math.sin(t * 2.2);
      const gr = x.createRadialGradient(cx, S0, 2, cx, S0, s(34)); gr.addColorStop(0, rgb([255, 222, 140], .45 * pulse)); gr.addColorStop(1, 'rgba(255,222,140,0)');
      x.fillStyle = gr; x.fillRect(cx - s(40), S0 - s(20), s(80), s(34));
      const bm = x.createLinearGradient(0, S0 - s(108), 0, S0); bm.addColorStop(0, 'rgba(255,236,180,0)'); bm.addColorStop(1, rgb([255, 228, 160], .16 * pulse));
      x.fillStyle = bm; x.fillRect(cx - s(15), S0 - s(108), s(30), s(108));
      x.fillStyle = rgb(GOLD, .9); x.fillRect(cx - s(14), S0, s(28), 1);
      for (let n = 0; n < 7; n++) { const ph = (t * .45 + n / 7) % 1; x.fillStyle = rgb([255, 236, 170], (1 - ph) * .75); x.fillRect((cx + Math.sin(n * 2.3 + t * .7) * s(11)) | 0, (S0 - s(4) - ph * s(90)) | 0, 1, 1); }
    }
    const B = templeBox(g);
    for (const [d, ph] of [[-B.brazier, 0], [B.brazier, 1.7]]) { const bx = g.tx + d; if (bx > 10 && bx < W - 10) brazier(bx, g.sy + s(9), t + ph); }
  }
  function brazier(bx, by, t) {
    const bronze = lit(hex('#b07a3c'), 1.15), dk = mul(bronze, .55);
    const gk = .1 + warm * .32 + Math.sin(t * 7.3) * .03 + Math.sin(t * 13.1) * .02;
    const gr = x.createRadialGradient(bx, by - 24, 2, bx, by - 24, 36 + warm * 34); gr.addColorStop(0, rgb(FIRE[1], gk)); gr.addColorStop(1, 'rgba(240,122,34,0)');
    x.fillStyle = gr; x.fillRect(bx - 80, by - 100, 160, 130);
    x.fillStyle = rgb(dk); for (const dx of [-5, 0, 5]) x.fillRect(bx + dx - (dx ? Math.sign(dx) : 0), by - 18, 1, 18);
    x.fillStyle = rgb(bronze); x.fillRect(bx - 5, by - 10, 10, 1);
    for (let j = 0; j < 5; j++) { const w = 8 - Math.round(j * j / 4); x.fillStyle = rgb(mix(bronze, dk, j / 5)); x.fillRect(bx - w, by - 24 + j, w * 2, 1); }
    x.fillStyle = rgb(mix(bronze, GOLD, .5)); x.fillRect(bx - 9, by - 25, 18, 1);
    for (let n = 0; n < 5; n++) {
      const ph = (t * (1.6 + n * .23) + n * .37) % 1, fx = bx - 6 + n * 3 + Math.sin(t * 6 + n), hgt = 6 + ((n * 7) % 4) * 2 + Math.sin(t * 9 + n * 2) * 2;
      for (let j = 0; j < hgt; j++) { const q = j / hgt; x.fillStyle = rgb(FIRE[Math.min(3, Math.floor(q * 3 + ph * .9))], q > .8 ? .6 : 1); x.fillRect(Math.round(fx + Math.sin(t * 8 + j * .5 + n) * q * 1.5), by - 26 - j, Math.max(1, Math.round((1 - q) * 2)), 1); }
    }
    for (let n = 0; n < 3; n++) { const ph = (t * .8 + n / 3) % 1; x.fillStyle = rgb(FIRE[1], 1 - ph); x.fillRect((bx + Math.sin(n * 3 + t) * 5) | 0, (by - 34 - ph * 30) | 0, 1, 1); }
  }

  setHour(hour);
  return { draw, setHour, setGeo(ng) { g = ng; drawStone(); }, get geo() { return g; }, bayX: (i) => bayX(i, g), get palette() { return P; } };
}
