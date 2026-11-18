// FX2D: a hand-drawn 2D effect layer over every skill's 3D/pixel effects (Roy 06.11, after a frame from Arcane: "make an
// attempt and show me one skill of our main character ... add 2D elements in the air around the skill that relate to it";
// then, on Prometheus' Arc: "the skill looks great, make it a bit more subtle, and run this concept on all our skills").
// ON by default; Settings > Display "2D effects" turns it off (prefs.js fx2d). Dev override for one page: ?fx2d=0 / ?fx2d=1.
//
// The look (Arcane's 2D effects over 3D characters, in this game's pixel language):
//  - flat, camera-facing shapes drawn pixel by pixel on one small canvas atlas: no gradients, alpha only 0 or 1, a thin dark
//    ink outline where it helps the shape read. The atlas holds TONES, not colours (outline, ink, deep, mid, light, white,
//    accent, accent light); each sprite looks its tones up in a palette row made from its skill's own colours (SKILLS color
//    and bg) plus an accent of its element, so one atlas serves every skill
//  - stepped animation: positions and frames only change on a 12 fps beat, never blurred in between
//  - kept second to the 3D effect: few and small, the speed lines half see-through and every sprite's last frame half
//    dissolved (an ordered-dither cut on the game's pixel grid, never a soft fade); drawn after the 3D effects (renderOrder),
//    hidden by the land in front (depth test, no depth write)
//
// The kit is data driven: recipeOf(id) reads a skill's data (colour, anim, dur, range/radius, catalog tgt and el, ult,
// buff) and picks a shape (arc, ring, burst, proj, line, bolt, dash, aura: the same split as online/remotefx.js) and an
// element (catalog el; else ELEMENT below for the skill book's and the first skills; else words in its id and name; else the
// hue of its colour). The element picks the motifs: fire = flame licks + embers, lightning = jagged bolts + sparks, ice =
// shards + twinkles, water = drops, poison = bubbles + ink smoke, nature = leaves, earth = rocks + dust, wind = streaks +
// leaves, light = twinkles + runes, shadow = ink smoke + dark shards, time = runes, dragon = flames + scales, physical =
// sparks + stars. The shape lays them out, sized by the skill's reach; an ultimate gets more and bigger. Every foe a skill
// strikes gets a sharp impact star (main.js hitEnemy -> hit()). Basic spells (the mage's) get only a small muzzle glint and
// a small star: a 2D burst on every basic blow was noise. Plain weapon swings get none (hitfx.js already marks them).
// Hand-made recipes override the generic one where a skill earned it (CUSTOM: Prometheus' Arc, the first attempt, toned down).
// Skills v4 (Roy 17.11, v4look): v4 casts get the layer in their own warm row (warmRow; a violet never drifts pink, warmLean),
// their cuts are arc() / thrust() (skillsv4/vfx.js slash / thrust, with variety knobs: cut / cleave / flick, lance, bolt, count,
// ground, motif...), and a cast that draws its own rune ring drops this layer's flare ring (ringed).
// Skills v4 Phase C (Roy 18.11, option 2: the soft glowing look, skillsv4/glow.js): with skillkit.js SMOOTH on, a v4 cast draws
// nothing in this layer (its cuts, beams and bursts are glow.js pieces) and every skill blow's hit is glow.js hitGlow (SMOOTH.hit; SMOOTH is on only online with v4).
//
// Cost: one InstancedMesh (one draw call for every 2D sprite), a fixed pool of MAX sprites, no allocation per frame. Each
// cast has a sprite budget; it shrinks as the pool fills (many casts at once: each gets less, never more than MAX in all),
// and other players' casts (online/remotefx.js) get half and only near the camera.
import * as THREE from './three.module.min.js';
import { SKILLS } from './weapons.js';
import { pref, onPref } from './prefs.js';
import { JOB_SKILLS } from './online/jobskills.js';
import { fxLow } from './pxfx.js';
import { SMOOTH } from './skillkit.js';

// on? ?fx2d=1 / ?fx2d=0 (this page only) wins over the setting
export function fx2dOn(loc = typeof location !== 'undefined' ? location : null) {
  let q = null;
  try { q = loc ? new URLSearchParams(loc.search || '').get('fx2d') : null; } catch { q = null; }
  if (q === '1' || q === 'on') return true;
  if (q === '0' || q === 'off') return false;
  return pref('fx2d') !== false;
}

const STEP = 1 / 12, MAX = 256, AW = 512, AH = 384, ROWS = 64;
// tones in the atlas (R channel = tone x 32 + 16): the palette row gives each its colour
const OUT = 0, INK = 1, DEEP = 2, MID = 3, LIGHT = 4, WHITE = 5, ACC = 6, ACCL = 7;

// ---- the atlas: every frame drawn pixel by pixel (fn(x, y) -> tone + 1, 0 = empty), then an outline ring of tone `ol`
function cell(img, X, Y, w, h, fn, ol = INK) {
  const idx = new Int8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = fn(x + .5, y + .5); idx[y * w + x] = v === 0 || v === false || v == null ? -1 : v === true ? MID : v; }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : idx[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = idx[y * w + x];
    if (c < 0 && ol != null && (at(x - 1, y) >= 0 || at(x + 1, y) >= 0 || at(x, y - 1) >= 0 || at(x, y + 1) >= 0)) c = ol;
    if (c < 0) continue;
    const o = ((Y + y) * AW + X + x) * 4; img.data[o] = c * 32 + 16; img.data[o + 1] = 0; img.data[o + 2] = 0; img.data[o + 3] = 255;
  }
  return [X / AW, 1 - (Y + h) / AH, w / AW, h / AH]; // uv rect (the canvas is flipped onto the texture)
}
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const T = (t) => t; // (readability: a tone returned by a drawer)
// speed lines: thin broken strokes of a swing, a crescent bowing up (+y), head at hp along the arc, tail to the left
function smearFn(hp, Wm, chop, from, ph) {
  return (x, y) => {
    const u = (x - 64) / 61, v = (y - 61) / 57, r = Math.hypot(u, v), th = Math.atan2(v, u);
    const t = (th - (-Math.PI + .12)) / (Math.PI - .24); if (t < from || t > hp || t < 0) return 0;
    const s = t / hp, W = Wm * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 2.4))), .6) + .015 * (s > .97 ? 0 : 1);
    const d = (1 - r) / W; if (d < 0 || d > 1) return 0;
    if ((((s * chop + d * 1.7 + ph) % 1) + 1) % 1 < .42) return 0;
    return d < .2 ? WHITE : d < .42 ? LIGHT : d < .7 ? MID : DEEP;
  };
}
const astroid = (x, y, R, sx = 1) => Math.pow(Math.abs(x / sx), 2 / 3) + Math.pow(Math.abs(y), 2 / 3) <= Math.pow(R, 2 / 3);
function starFn(k) {
  return (x, y) => {
    const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy), rx = (dx - dy) * Math.SQRT1_2, ry = (dx + dy) * Math.SQRT1_2;
    if (k === 0) return astroid(dx, dy, 6.5, 1.1) ? WHITE : astroid(dx, dy, 10, 1.1) ? LIGHT : astroid(dx, dy, 13.5, 1.1) ? MID : 0;
    if (k === 1) { if (r < 3.5) return 0; return astroid(dx, dy, 7, 1.1) || astroid(rx, ry, 4.5) ? WHITE : astroid(dx, dy, 14, 1.05) ? MID : astroid(rx, ry, 11) ? DEEP : 0; }
    if (r < 9) return 0; return astroid(dx, dy, 14, 1.05) ? (r < 11.5 ? WHITE : MID) : 0; // the four tips fly apart
  };
}
function sparkFn(len, acc) {
  return (x, y) => {
    const s = (x - (31 - len)) / len; if (s < 0 || s > 1) return 0;
    const h = 2.1 * Math.pow(s, 1.6) * Math.min(1, (1 - s) * 4.5), dy = Math.abs(y - 16); if (dy > h) return 0;
    if (acc) return dy < h * .5 && s > .45 ? WHITE : s > .3 ? ACCL : ACC;
    return dy < h * .5 && s > .4 ? WHITE : s > .3 ? LIGHT : MID;
  };
}
// a shape filled in nested bands by how deep inside it a pixel is (the classic pixel-art flame: dark rim, white heart)
function nested(mask, tones, w = 32, h = 32) {
  const D = new Float32Array(w * h), m = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask(x + .5, y + .5);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m(x, y)) continue; let d = 1;
    for (; d < 9; d++) { let edge = false; for (let k = 0; k < 16 && !edge; k++) { const a = k / 16 * 6.283; if (!m(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d))) edge = true; } if (edge) break; }
    D[y * w + x] = d;
  }
  return (x, y) => { const d = D[Math.floor(y) * w + Math.floor(x)]; return d ? tones[Math.min(tones.length - 1, d - 1)] : 0; };
}
function flameFn(hgt, ph, cut, lift = 0) {
  const lick = (x, y, cx, W, hh, p2) => {
    const s = (30.5 - y) / 28 / hh; if (s < 0 || s > 1) return false;
    const c = cx + 4.5 * Math.sin(s * 5 + p2) * s, b = s < .22 ? Math.sqrt(1 - Math.pow((.22 - s) / .22, 2)) : 1, hw = W * Math.pow(1 - s, .7) * b; // a round belly, a tip whipping over
    return Math.abs(x - c) < hw;
  };
  const mask = (x, y) => {
    const s = (30.5 - y) / 28; if (cut && s > cut[0] * hgt && s < cut[1] * hgt) return false; if (s < lift * hgt) return false;
    return lick(x, y, 16, 9, hgt, ph) || lick(x, y, 23, 4.5, hgt * .6, ph + 2.2) || lick(x, y, 9, 4, hgt * .48, ph + 4.1);
  };
  return nested(mask, [DEEP, DEEP, MID, MID, LIGHT, WHITE]);
}
const PUFF = [[12, 18, 7.5], [19, 14, 8.5], [18, 22, 6.5], [24, 20, 5.5]];
function puffFn(sc, spread) {
  const inP = (x, y) => PUFF.some(([cx, cy, r]) => Math.hypot(x - (16 + (cx - 16) * spread), y - (17 + (cy - 17) * spread)) < r * sc);
  return (x, y) => (!inP(x, y) ? 0 : !inP(x - 2, y - 2) ? DEEP : INK);
}
function leafFn(k) { // a pointed leaf, its midrib dark, one side lit; frame 1 is it turned edge-on
  return (x, y) => {
    const a = .6, dx = x - 16, dy = y - 16, u = dx * Math.cos(a) + dy * Math.sin(a), v = -dx * Math.sin(a) + dy * Math.cos(a), L = 11, W = k ? 2.4 : 5.2;
    if (Math.abs(u) > L) return 0; const hw = W * Math.sqrt(1 - (u / L) * (u / L)) * (1 - .25 * (u / L)); if (Math.abs(v) > hw) return 0;
    return Math.abs(v) < .8 && u < L - 2 ? DEEP : v < 0 ? LIGHT : MID;
  };
}
function dropFn(k) {
  if (k === 0) return (x, y) => { const dx = x - 16, dy = y - 19, r = Math.hypot(dx, dy); if (dy < 0) { const t = -dy / 11; if (t > 1 || Math.abs(dx) > 5.5 * (1 - t)) return 0; } else if (r > 5.5) return 0; return Math.hypot(dx + 2, dy - 1) < 1.8 ? WHITE : dx < -1 ? LIGHT : MID; };
  return (x, y) => { // the splash: a flat crown and three flung beads
    const dx = x - 16, dy = y - 22; if ((dx * dx) / 64 + (dy * dy) / 4 < 1) return Math.abs(dy) < 1 ? LIGHT : MID;
    for (const [bx, by] of [[-8, -7], [0, -10], [8, -7]]) if (Math.hypot(dx - bx, dy - by) < 2) return LIGHT; return 0;
  };
}
function shardFn(k) {
  return (x, y) => {
    const dx = x - 16, dy = y - 16; if (k && Math.abs(dy - 1) < 1.2) return 0; // broken across
    const t = Math.abs(dy) / 13; if (t > 1) return 0; const hw = (dy < 0 ? 4.5 : 3.5) * (1 - t); if (Math.abs(dx) > hw) return 0;
    return Math.abs(dx) < .7 ? WHITE : dx < 0 ? LIGHT : MID;
  };
}
function rockFn(k) {
  const pts = k ? [[-4, -4], [4, -5], [6, 2], [0, 5], [-5, 3]] : [[-7, -5], [2, -8], [8, -2], [6, 6], [-3, 7], [-8, 2]];
  const inside = (x, y) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < 0) return false; s++; } return s > 0; };
  return (x, y) => { const dx = x - 16, dy = y - 16; if (!inside(dx, dy)) return 0; return dx + dy < -4 ? LIGHT : dx + dy < 3 ? MID : DEEP; };
}
function runeFn(k) { // a ring with a glyph (a trident's three prongs on a staff); frame 1 the glyph alone, frame 2 broken
  const glyph = (dx, dy) => (Math.abs(dx) < 1 && dy > -7 && dy < 8) || (dy > -2 && dy < -.5 && Math.abs(dx) < 5.5) || (Math.abs(Math.abs(dx) - 5) < .9 && dy > -7 && dy < -1);
  return (x, y) => {
    const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy);
    if (glyph(dx, dy) && !(k === 2 && (dy > 2 || (dx > 0 && dy < -3)))) return WHITE;
    if (k === 0 && r > 10.5 && r < 12.5) return Math.floor(Math.atan2(dy, dx) * 4) % 2 ? LIGHT : MID;
    if (k === 0 && r > 13.5 && r < 14.5 && hash(Math.floor(Math.atan2(dy, dx) * 6)) < .5) return MID;
    return 0;
  };
}
function twinkleFn(k) { return (x, y) => { const dx = Math.abs(x - 16), dy = Math.abs(y - 16), L = k ? 5 : 9; return (dx < .8 && dy < L) || (dy < .8 && dx < L) ? (dx + dy < 2.5 ? WHITE : LIGHT) : !k && dx < 1.8 && dy < 1.8 ? WHITE : 0; }; }
function boltFn(seed) { // jagged lightning across a 128 x 32 cell, a white core, a branch or two
  const pts = []; for (let i = 0; i <= 8; i++) pts.push([2 + i * 15.5, 16 + (i && i < 8 ? (hash(seed * 31 + i) - .5) * 18 : 0)]);
  const br = [[3, 5], [5, 7]].map(([a]) => { const [x0, y0] = pts[a]; return [[x0, y0], [x0 + 12, y0 + (hash(seed + a) < .5 ? -9 : 9)]]; });
  const dseg = (x, y, [ax, ay], [bx, by]) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - ax - vx * t, y - ay - vy * t); };
  return (x, y) => {
    let d = 99; for (let i = 0; i < 8; i++) d = Math.min(d, dseg(x, y, pts[i], pts[i + 1]));
    let b = 99; for (const [p, q] of br) b = Math.min(b, dseg(x, y, p, q));
    return d < 1.1 ? WHITE : d < 2.2 ? LIGHT : b < .9 ? LIGHT : 0;
  };
}
// a lance's thrust (v4look B): a thick shaft of light and a leaf-shaped head at +x, 128 x 32; k 1 = the same thinner, breaking up
function lanceFn(k) {
  return (x, y) => {
    const s = x / 128, dy = Math.abs(y - 16), head = s > .7, q = (s - .7) / .3, h = (head ? 2.6 * (1 - q) + 6.5 * Math.sin(Math.PI * Math.pow(q, .7)) : 2.6 * Math.pow(s / .7, .6)) * (k ? .6 : 1);
    if (dy > h || (k && !head && (x & 7) < 3)) return 0;
    if (head) return dy > h - 1.2 ? DEEP : dy < h * .45 ? WHITE : LIGHT;
    return dy < h * .4 && s > .35 ? WHITE : s > .25 ? LIGHT : MID;
  };
}
function streakFn(k) { return (x, y) => { const s = x / 128, h = (k ? 1.2 : 2) * Math.pow(s, .8) * Math.min(1, (1 - s) * 6), dy = Math.abs(y - 8); return dy > h ? 0 : dy < h * .45 && s > .5 ? WHITE : s > .35 ? LIGHT : MID; }; }


// ---- the reference look (Roy 07.11, from his four reference animations: a golden crescent slash with a white-yellow core and
// thin trailing sparks, a glowing laurel / Greek-key rune ring on the ground that flares under the caster, ember shards, a short
// ray burst on the hit). Drawn pixel by pixel like the rest: tones only, alpha 0 or 1, the palette row gives the colours
// a flat ground ring, 64 px: an outer rim, a Greek-key meander band, a thin inner ring, a laurel wreath, a sun at its heart.
// k 0 = the flare (white rims), 1 = settled, 2 = fading (broken)
function ringFn(k) {
  return (x, y) => {
    const dx = x - 32, dy = y - 32, r = Math.hypot(dx, dy), u = (((Math.atan2(dy, dx) / (Math.PI * 2)) % 1) + 1) % 1, sec = u * 24, si = Math.floor(sec), su = sec - si;
    if (r > 29.2 && r < 31.6) return k === 2 ? (si % 3 ? 0 : MID) : k === 0 ? ACCL : ACC;
    if (r > 19.2 && r < 20.7) return k === 2 ? 0 : k === 0 ? ACCL : ACC;
    if (r > 22.4 && r < 27.8) { // the meander: a bar, a hook along the outer edge and its return
      const on = su < .2 || (r > 25.6 && su < .68) || (su > .5 && su < .68 && r > 23.6);
      if (on) return k === 2 ? (si % 2 ? 0 : DEEP) : k === 0 ? LIGHT : MID;
    }
    if (k < 2 && r > 9.5 && r < 17) { // laurel leaves, alternate sides of a circle
      const lu = u * 16, lf = lu - Math.floor(lu), side = Math.floor(lu) % 2 ? 1 : -1;
      if (lf > .1 && lf < .82 && Math.abs(r - (13.2 + side * 1.4)) < 1.9 * Math.sin(Math.PI * (lf - .1) / .72)) return k === 0 ? LIGHT : MID;
    }
    if (k < 2 && r < 2.8) return k === 0 ? WHITE : ACC;
    if (k < 2 && r > 28 && r <= 29.2 && si % 2 === 0 && su > .3 && su < .7) return ACC;
    return 0;
  };
}
// a crescent slash, same frame geometry as smearFn (a crescent bowing up, head at hp along the arc, tail to the left) but SOLID: a
// pale leading edge, a white-yellow core, the colour, a deep rim, and two thin broken arcs of trailing sparks outside it
// (v4look B: a, b = the share of the half circle the cut spans, 0..1 the full one; cy = the circle's centre row in the cell, so a
// short arc is moved down to the cell's middle)
function crescentFn(hp, Wm, from, trail = true, a = 0, b = 1, cy = 61) {
  return (x, y) => {
    const u = (x - 64) / 61, v = (y - cy) / 57, r = Math.hypot(u, v) / .9, th = Math.atan2(v, u);
    const t = ((th - (-Math.PI + .12)) / (Math.PI - .24) - a) / (b - a); if (t < from || t > hp || t < 0) return 0;
    const s = t / hp, W = Wm * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(s, 2.4))), .6) + .012 * (s > .97 ? 0 : 1), d = (1 - r) / W;
    if (d >= 0 && d <= 1) return d < .1 ? LIGHT : d < .42 ? WHITE : d < .62 ? LIGHT : d < .84 ? MID : DEEP;
    if (trail && d < 0 && s > .3 && s < .96) { const ro = r - 1; if (ro > .035 && ro < .06 && (s * 9) % 1 < .55) return LIGHT; if (ro > .095 && ro < .115 && (s * 6 + .4) % 1 < .4) return MID; }
    return 0;
  };
}
// a ray burst: eight thin spikes, long and short, a white heart; k 1 = the same pulled apart and shorter
function rayFn(k) {
  return (x, y) => {
    const dx = x - 16, dy = y - 16, r = Math.hypot(dx, dy);
    if (k === 0 && r < 2.6) return WHITE;
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + .2, L = (i % 2 ? 9 : 15.5) * (k ? .7 : 1), al = dx * Math.cos(a) + dy * Math.sin(a), ac = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
      if (al > (k ? 5 : 1.5) && al < L && ac < 1.5 * (1 - al / L) + .35) return ac < .55 && al < L * .6 ? (k ? LIGHT : WHITE) : k ? MID : LIGHT;
    }
    return 0;
  };
}

let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const cx = cv.getContext('2d'), img = cx.createImageData(AW, AH), F = {};
  const c32 = (col, row, fn, ol) => cell(img, col * 32, 64 + row * 32, 32, 32, fn, ol);
  F.smear = [smearFn(.55, .13, 7, .1, 0), smearFn(1, .15, 7, .05, .3), smearFn(1, .11, 9, .3, .6), smearFn(1, .07, 11, .55, .1)].map((f, i) => cell(img, i * 128, 0, 128, 64, f, INK));
  F.star = [0, 1, 2].map((k) => c32(k, 0, starFn(k)));
  F.spark = [c32(3, 0, sparkFn(28, false), null), c32(4, 0, sparkFn(14, false), null)];
  F.ember = [c32(5, 0, sparkFn(24, true), null), c32(6, 0, sparkFn(11, true), null)];
  F.flame = [flameFn(.5, 0, null), flameFn(1, .5, null), flameFn(1, 1.2, [.5, .6]), flameFn(.85, 2.4, null, .3)].map((f, i) => c32(7 + i, 0, f, OUT));
  F.puff = [[.55, 1], [1, 1], [.78, 1.45], [.42, 1.9]].map(([sc, sp], i) => c32(11 + i, 0, puffFn(sc, sp), OUT));
  F.leaf = [c32(0, 1, leafFn(0)), c32(1, 1, leafFn(1))];
  F.drop = [c32(2, 1, dropFn(0)), c32(3, 1, dropFn(1))];
  F.shard = [c32(4, 1, shardFn(0)), c32(5, 1, shardFn(1))];
  F.rock = [c32(6, 1, rockFn(0), OUT), c32(7, 1, rockFn(1), OUT)];
  F.rune = [0, 1, 2].map((k) => c32(8 + k, 1, runeFn(k)));
  F.twinkle = [c32(11, 1, twinkleFn(0), null), c32(12, 1, twinkleFn(1), null)];
  F.bolt = [1, 2, 3].map((s, i) => cell(img, i * 128, 128, 128, 32, boltFn(s), DEEP));
  F.streak = [cell(img, 384, 128, 128, 16, streakFn(0), null), cell(img, 384, 144, 128, 16, streakFn(1), null)];
  F.ring = [0, 1, 2].map((k) => cell(img, k * 64, 160, 64, 64, ringFn(k), null)); // (the reference look: the ground rune ring, flare / settled / fading)
  F.cres = [[.5, .2, .05], [.85, .22, .05], [1, .22, .1], [1, .13, .5]].map(([hp, W, from], i) => cell(img, i * 128, 224, 128, 64, crescentFn(hp, W, from, i < 3), DEEP));
  F.ray = [0, 1].map((k) => cell(img, 192 + k * 32, 160, 32, 32, rayFn(k), null));
  // v4look B, the cuts' variety (vfx.js slash / thrust o.kind): a heavy cleave (wide, thick), a quick flick (the middle of the
  // arc, short and thin), a lance (a thick shaft with a leaf head). Same texture, same program: only free cells of the atlas
  F.cleave = [[.6, .3, .05], [1, .36, .06], [1, .22, .45]].map(([hp, W, from], i) => cell(img, i * 128, 288, 128, 64, crescentFn(hp, W, from, i < 2), DEEP));
  F.flick = [[.55, .13, 0, 384, 288], [1, .15, .08, 256, 160], [1, .08, .5, 384, 160]].map(([hp, W, from, X, Y], i) => cell(img, X, Y, 128, 64, crescentFn(hp, W, from, i < 2, .2, .8, 75), DEEP));
  F.lance = [0, 1].map((k) => cell(img, k * 128, 352, 128, 32, lanceFn(k), null));
  cx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return (ATLAS = { tex, F, cv });
}

// ---- palettes: one row of 8 colours per skill (its colour and dark, an accent of its element)
const ACCENT = { fire: ['#ff8a2a', '#ffd27a'], lightning: ['#c89aff', '#f4e8ff'], ice: ['#e8fbff', '#ffffff'], water: ['#2a6aff', '#a8e0ff'],
  poison: ['#b8ff3a', '#eaffb0'], nature: ['#ffd84a', '#fff4b0'], earth: ['#a87a4a', '#e0c090'], wind: ['#d8fff0', '#ffffff'], light: ['#ffd84a', '#fff4c0'],
  celestial: ['#c8d8ff', '#ffffff'], shadow: ['#b04aff', '#e0b0ff'], time: ['#ffd88a', '#fff4d0'], dragon: ['#ff4a2a', '#ffc06a'], physical: ['#ffd27a', '#fff4d0'] };
const _c = new THREE.Color(), _h = { h: 0, s: 0, l: 0 }, _g = new THREE.Color('#f2a83a'), PALKEY = new WeakMap(), _wl = { h: 0, s: 0, l: 0 };
// a colour leaned toward the reference gold by amt (fx2d warmRow, vfx.js warmOf), left in _c. A violet (hue .66-.93) is never
// mixed with the gold (Roy 17.11, v4look B: the straight mix of violet and gold is pink / magenta, not the skill's colour): it
// keeps its hue (at most V_MAX, a violet, never a magenta) and takes the lean as light instead
const VIOLET = (h) => h > .66 && h < .93, V_MAX = .8;
export function warmLean(hex, amt) {
  _c.set(hex); _c.getHSL(_wl);
  if (_wl.s > .12 && VIOLET(_wl.h)) _c.setHSL(Math.min(_wl.h, V_MAX), Math.min(1, _wl.s * 1.05), Math.min(.8, _wl.l + (1 - _wl.l) * amt * .45));
  else _c.lerp(_g, amt);
  return _c;
}
function hsl(hex, f) { _c.set(hex); _c.getHSL(_h); const o = f({ ..._h }); _c.setHSL(o.h, Math.min(1, Math.max(0, o.s)), Math.min(1, Math.max(0, o.l))); return [_c.r, _c.g, _c.b]; }
// the class tints (Roy 07.11): bronze-gold, green-gold, violet-bronze, blue-violet-gold. A light lean toward them, never a recolour: a fire
// skill stays fire, a frost skill stays frost, but a warrior's, an archer's, a rogue's and a wizard's light each sit in their own family
export const CLASS_TINT = { warrior: '#e2a248', archer: '#a8d44c', rogue: '#b27ad8', mage: '#8290f4' };
const TINT_AMT = [0, 0, .2, .22, .18, 0, .3, .26]; // by tone: outline, ink, deep, mid, light, white, accent, accent light
const WARM = new THREE.Color('#fff0c0');
function paletteRow(color, bg, el, cls, lean = 1) {
  const A = ACCENT[el] || ACCENT.physical;
  const P = paletteRow0(color, bg, A);
  const tint = CLASS_TINT[cls] ? new THREE.Color(CLASS_TINT[cls]) : null;
  for (let i = 0; i < 8; i++) { // (the white core leans warm for every class: white-yellow, never a cold white)
    _t.setRGB(P[i][0], P[i][1], P[i][2]);
    if (i === 5) _t.lerp(WARM, .3); else if (tint && TINT_AMT[i]) _t.lerp(tint, TINT_AMT[i] * lean);
    P[i] = [_t.r, _t.g, _t.b];
  }
  return P;
}
const _t = new THREE.Color();
function paletteRow0(color, bg, A) {
  return [
    hsl(bg, (c) => ({ ...c, l: Math.min(c.l, .14) * .55 })), // outline
    hsl(bg, (c) => ({ ...c, s: c.s * 1.1, l: Math.min(c.l, .16) })), // ink
    hsl(color, (c) => ({ ...c, s: c.s * 1.05 + .05, l: c.l * .52 })), // deep
    hsl(color, (c) => c), // mid
    hsl(color, (c) => ({ ...c, l: c.l + (1 - c.l) * .55 })), // light
    hsl(color, (c) => ({ ...c, s: c.s * .6, l: .95 })), // white
    hsl(A[0], (c) => c), hsl(A[1], (c) => c),
  ];
}

// ---- the recipe of a skill, from its data
// the skill book's and the first skills' elements (catalog skills carry their own el)
export const ELEMENT = {
  charge: 'physical', bluearc: 'fire', pierce: 'physical', fangs: 'poison', cleave: 'earth', stoneskin: 'earth', zephyr: 'wind', shuttle: 'light',
  veil: 'shadow', riposte: 'light', leap: 'wind', venom: 'poison', warcry: 'fire', chain: 'lightning', impale: 'light', blink: 'shadow',
  earthsplit: 'earth', sunshield: 'light', crescent: 'celestial', blizzard: 'ice', keres: 'shadow', phalanx: 'light', harvest: 'shadow',
  spearrain: 'light', iceprison: 'ice', thousand: 'physical', meteor: 'fire', athena: 'light', hera: 'water', chimaera: 'fire', titanedge: 'celestial',
  myrmidons: 'physical', storm: 'lightning', hydra: 'poison', kronos: 'time', phoenix: 'fire', colossus: 'earth', bound: 'wind', inferno: 'fire',
  gaia: 'earth', void: 'shadow', dash: 'wind', whirl: 'physical', fate: 'shadow', heal: 'nature', quake: 'earth', thunder: 'lightning',
  gaze: 'poison', fireball: 'fire', flurry: 'physical', fog: 'shadow', wave: 'water', prophecy: 'light', hellfire: 'fire', venomtrail: 'poison',
  oath: 'light', rise: 'celestial', zeus: 'lightning',
};
const EL_ALIAS = { underworld: 'shadow', void: 'shadow', chaos: 'shadow', primordial: 'earth', holy: 'light', arcane: 'celestial', moon: 'celestial', blood: 'fire' };
const WORDS = [['fire', /fire|flame|ember|burn|blaze|phoenix|inferno|pyre|hephaest|forge|ash\b/], ['lightning', /lightning|thunder|storm|zeus|spark|bolt|volt/],
  ['ice', /ice|frost|snow|bliz|glacier|chill/], ['water', /water|wave|sea|tide|poseidon|rain|river|spring/], ['poison', /venom|poison|serpent|hydra|tox|asp|viper|fang/],
  ['nature', /leaf|thorn|vine|nature|wild|hind|grove|laurel|bloom|dryad|heal|life/], ['earth', /earth|stone|rock|quake|titan|boulder|mountain|cyclop|minotaur/],
  ['wind', /wind|zephyr|gust|hermes|feather|wing|talaria|dash|stride/], ['shadow', /shadow|dark|night|fog|hades|shade|keres|death|void|chaos|tartar|styx|echidna|curse/],
  ['celestial', /moon|selene|star|pleiad|artemis|celest|astral|orion/], ['time', /time|kronos|chronos|fate|moira/], ['light', /sun|light|holy|apollo|dawn|helios|aegis|judg|athena|gold/]];
function hueElement(color) {
  _c.set(color); _c.getHSL(_h); if (_h.s < .25) return 'physical';
  const d = _h.h * 360; return d < 20 || d >= 340 ? 'fire' : d < 50 ? (_h.l > .7 ? 'light' : 'fire') : d < 70 ? 'light' : d < 160 ? 'nature' : d < 200 ? 'ice' : d < 240 ? 'water' : d < 290 ? 'shadow' : 'shadow';
}
export function elementOf(id, s = SKILLS[id]) {
  const e = s?.el || s?.cat?.el; if (e && e !== 'physical') return EL_ALIAS[e] || e;
  if (ELEMENT[id]) return ELEMENT[id];
  const words = `${id} ${s?.name?.en || JOB_SKILLS[id]?.name?.en || ''}`.toLowerCase();
  for (const [el, re] of WORDS) if (re.test(words)) return el;
  return e === 'physical' ? 'physical' : hueElement(s?.color || '#ffffff');
}
export function shapeOf(s) { // (online/remotefx.js's split, kept in step with it)
  const cat = s.cat || {}, tgt = s.tgt || cat.tgt || '', anim = s.anim || '', range = s.range || cat.range || 0, radius = s.radius || cat.radius || 0;
  if (tgt) {
    if (tgt === 'proj') return 'proj';
    if (tgt === 'line') return 'line';
    if (tgt === 'melee' || tgt === 'cone') return 'arc';
    if (tgt === 'point') return 'burst';
    if (tgt === 'around') return 'ring';
    if (tgt === 'mark' || tgt === 'tether' || tgt === 'chain') return 'bolt';
    if (tgt === 'dash' || tgt === 'leap') return 'dash';
    return 'aura';
  }
  if (anim === 'dash' || anim === 'charge') return 'dash';
  if (anim === 'fireball' || anim === 'throw' || anim === 'bowshot') return range > 0 ? 'proj' : 'aura';
  if (anim === 'whirl' || anim === 'sweep' || anim === 'flurry' || anim === 'smash' || anim === 'slam') return radius ? 'ring' : 'arc';
  if (anim === 'thunder' || anim === 'quake' || anim === 'gaze' || anim === 'wave' || anim === 'ult') return radius ? 'burst' : 'ring';
  if (anim === 'heal' || anim === 'aegis' || anim === 'fate' || anim === 'rise' || anim === 'prophecy' || anim === 'summon' || anim === 'fog') return 'aura';
  if (anim === 'cast') return range > 0 && !radius ? 'proj' : radius ? 'burst' : 'aura';
  return 'ring';
}
// when the blow lands, as a share of the pose (the moment the 2D layer bursts)
const REL = { sweep: .76, smash: .65, slam: .6, whirl: .3, flurry: .3, dash: .1, charge: .3, throw: .65, fireball: .6, bowshot: .6, cast: .6, gaze: .5,
  rise: .5, ult: .45, summon: .5, fog: .4, prophecy: .5, fate: .5, aegis: .3, heal: .5, wave: .5, thunder: .55, quake: .6 };
// the motifs of an element: [main, second]; aura skills of the light family raise runes
const MOTIFS = { fire: ['flame', 'ember'], lightning: ['bolt', 'spark'], ice: ['shard', 'twinkle'], water: ['drop', 'twinkle'], poison: ['bubble', 'puff'],
  nature: ['leaf', 'twinkle'], earth: ['rock', 'dust'], wind: ['streak', 'leaf'], light: ['twinkle', 'spark'], celestial: ['twinkle', 'shard'],
  shadow: ['puff', 'shard'], time: ['rune', 'twinkle'], dragon: ['flame', 'shard'], physical: ['spark', 'twinkle'] };
const AURA_MAIN = { light: 'rune', celestial: 'rune', time: 'rune', shadow: 'rune', physical: 'rune', fire: 'flame', nature: 'leaf', water: 'drop', ice: 'shard', earth: 'rock', poison: 'bubble', wind: 'leaf', lightning: 'spark', dragon: 'flame' };
const RECIPES = new Map();
export function recipeOf(id) {
  if (RECIPES.has(id)) return RECIPES.get(id);
  const s = SKILLS[id]; if (!s) return null;
  const el = elementOf(id, s), shape = shapeOf(s), cls = JOB_SKILLS[id]?.job || s.v4?.job || null, basic = !!JOB_SKILLS[id]?.basic, ult = !!s.ult;
  const reach = Math.max(1.5, Math.min(s.radius || s.cat?.radius || (shape === 'arc' ? 3 : 2.5), 9));
  const r = { id, el, cls, shape, basic, ult, buff: !!(s.buff || s.heal || s.onMove || shape === 'aura'), reach, range: Math.min(s.range || s.cat?.range || 6, 18),
    color: s.color || '#ffffff', bg: s.bg || '#101018', rel: (REL[s.anim] ?? .55) * (s.dur || .5), size: ult ? 1.3 : basic ? .6 : 1, budget: ult ? 34 : basic ? 4 : 20,
    motifs: MOTIFS[el] || MOTIFS.physical, row: -1, v4: !!s.v4, mode: s.v4 ? (s.fx2d ?? 'full') : 'full' };
  RECIPES.set(id, r); return r;
}

const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
const rnd = Math.random;
export class Fx2D {
  constructor(g) {
    this.g = g; this.on = fx2dOn(); this.mesh = null; this.acc = 0; this.rows = new Map(); this.last = null; this.hitAt = new WeakMap(); this.starsBeat = 0;
    this.stats = { casts: 0, sprites: 0, dropped: 0, peak: 0 };
    onPref((k) => { if (k === 'fx2d') { this.on = fx2dOn(); if (!this.on) this.clear(); } });
  }
  build() {
    if (this.mesh) return;
    const A = atlas(); this.F = A.F;
    this.palData = new Uint8Array(8 * ROWS * 4); this.palTex = new THREE.DataTexture(this.palData, 8, ROWS, THREE.RGBAFormat);
    this.palTex.magFilter = this.palTex.minFilter = THREE.NearestFilter; this.palTex.needsUpdate = true;
    const geo = new THREE.PlaneGeometry(1, 1);
    this.fr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.pa = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    for (const b of [this.fr, this.pa]) b.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFrame', this.fr); geo.setAttribute('aPal', this.pa);
    const mat = new THREE.MeshBasicMaterial({ map: A.tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }); // (v4look: both faces in one draw; three drew a transparent two-sided mesh twice, back then front: flat sprites need no order)
    const pal = this.palTex;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.palMap = { value: pal };
      sh.vertexShader = 'attribute vec4 aFrame;\nattribute vec2 aPal;\nvarying vec2 vPal;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = aFrame.xy + uv * aFrame.zw; vPal = aPal;');
      sh.fragmentShader = 'uniform sampler2D palMap;\nvarying vec2 vPal;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
  vec4 fx2dT = texture2D( map, vMapUv );
  if ( fx2dT.a < 0.5 ) discard;
  vec2 fx2dP = mod( floor( gl_FragCoord.xy ), 4.0 );
  float fx2dB = ( 4.0 * mod( 2.0 * mod( fx2dP.x, 2.0 ) + 3.0 * mod( fx2dP.y, 2.0 ), 4.0 ) + mod( 2.0 * floor( fx2dP.x / 2.0 ) + 3.0 * floor( fx2dP.y / 2.0 ), 4.0 ) + 0.5 ) / 16.0;
  if ( fx2dB > vPal.y ) discard;
  diffuseColor.rgb = texture2D( palMap, vec2( ( floor( fx2dT.r * 7.99 ) + 0.5 ) / 8.0, ( vPal.x + 0.5 ) / ${ROWS}.0 ) ).rgb;`);
    };
    mat.customProgramCacheKey = () => 'fx2d2'; mat.onBeforeCompile.sideFree = true; // (perf164, render.js split: no normal read, the same on either face)
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, MAX); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0; m.frustumCulled = false; m.renderOrder = 20; m.name = 'fx2d';
    this.g.scene.add(m);
    this.pool = Array.from({ length: MAX }, () => ({ on: false })); this.live = 0;
  }
  row(key, color, bg, el, cls, lean) { // a palette row (built once a skill, recycled when all 64 are used)
    let r = this.rows.get(key); if (r != null) return r;
    r = this.rows.size % ROWS; if (this.rows.size >= ROWS) for (const [k, v] of this.rows) if (v === r) { this.rows.delete(k); break; }
    this.rows.set(key, r); const P = paletteRow(color, bg, el, cls, lean);
    for (let i = 0; i < 8; i++) { const o = (r * 8 + i) * 4; this.palData[o] = P[i][0] * 255; this.palData[o + 1] = P[i][1] * 255; this.palData[o + 2] = P[i][2] * 255; this.palData[o + 3] = 255; }
    this.palTex.needsUpdate = true; return r;
  }
  // one sprite: frames (uv rects), hold = beats a frame, delay = beats before it shows; motion in m/s, applied each beat
  emit(o) {
    if (this.live >= MAX) { this.stats.dropped++; return null; }
    let P = null; for (const q of this.pool) if (!q.on) { P = q; break; } if (!P) return null;
    Object.assign(P, { on: true, age: -(o.delay || 0), fi: 0, hold: 1, vx: 0, vy: 0, vz: 0, grav: 0, drag: 1, rot: 0, spin: 0, velRot: false, rotOff: 0, flip: 1, sy: null, axis: null, dir: null, swing: null, flat: false, grow: 0, alpha: 1, flareOf: null, row: this.cur, tok: this.tok }, o);
    P.sy ??= P.sx; this.live++; this.stats.sprites++; return P;
  }
  beat() {
    let n = 0; this.starsBeat = 0;
    for (const P of this.pool) {
      if (!P.on) continue;
      P.age++; if (P.age <= 0) { n++; continue; }
      if (P.age === 1 && P.tok?.cancelled) { P.on = false; this.live--; continue; } // (its cast was cut before it landed)
      if (P.age > 1) { P.x += P.vx * STEP; P.y += P.vy * STEP; P.z += P.vz * STEP; P.vy -= P.grav * STEP; P.vx *= P.drag; P.vy *= P.drag; P.vz *= P.drag; P.rot += P.spin; if (P.grow) { P.sx += P.grow; P.sy += P.grow; } }
      P.fi = Math.floor((P.age - 1) / P.hold); if (P.fi >= P.frames.length) { P.on = false; this.live--; } else n++;
    }
    this.stats.peak = Math.max(this.stats.peak, n);
  }
  update(dt, cam) {
    if (!this.mesh || !cam) return;
    this.acc += Math.min(dt, .25);
    while (this.acc >= STEP) { this.acc -= STEP; this.beat(); }
    const e = cam.matrixWorld.elements;
    _r.set(e[0], e[1], e[2]); _u.set(e[4], e[5], e[6]); _f.set(e[8], e[9], e[10]);
    const M = this.mesh.instanceMatrix.array, FR = this.fr.array, PA = this.pa.array; let n = 0;
    if (this.live) for (const P of this.pool) {
      if (!P.on || P.age <= 0) continue;
      let a = P.rot, X = P.sx;
      if (P.flat) { // lying on the ground (the rune ring): right = east, up = north, facing the sky
        const c = Math.cos(a), s = Math.sin(a), Y = P.sy, o = n * 16;
        M[o] = c * X; M[o + 1] = 0; M[o + 2] = -s * X; M[o + 3] = 0; M[o + 4] = s * Y; M[o + 5] = 0; M[o + 6] = c * Y; M[o + 7] = 0; M[o + 8] = 0; M[o + 9] = 1; M[o + 10] = 0; M[o + 11] = 0;
        M[o + 12] = P.x; M[o + 13] = P.y; M[o + 14] = P.z; M[o + 15] = 1;
        FR.set(P.frames[P.fi], n * 4); PA[n * 2] = P.row; PA[n * 2 + 1] = P.fi === P.frames.length - 1 && P.frames.length > 2 ? P.alpha * .5 : P.alpha; n++; continue;
      }
      if (P.velRot) a = Math.atan2(P.vx * _u.x + P.vy * _u.y + P.vz * _u.z, P.vx * _r.x + P.vy * _r.y + P.vz * _r.z) + P.rotOff;
      else if (P.axis) { const ar = P.axis.x * _r.x + P.axis.y * _r.y + P.axis.z * _r.z, au = P.axis.x * _u.x + P.axis.y * _u.y + P.axis.z * _u.z; a = Math.atan2(au, ar); X = Math.max(.3, Math.hypot(ar, au)); }
      else if (P.dir) a = Math.atan2(-(P.dir.x * _r.x + P.dir.z * _r.z), P.dir.x * _u.x + P.dir.z * _u.z) + P.rotOff; // its +y (the bow) along a world direction on screen (rotOff: a cut turned on screen, arc())
      const c = Math.cos(a), s = Math.sin(a);
      if (P.swing) P.flip = c * (P.swing.x * _r.x + P.swing.z * _r.z) + s * (P.swing.x * _u.x + P.swing.z * _u.z) < 0 ? -1 : 1; // the head where the blade ends
      X *= P.flip; const Y = P.sy, o = n * 16;
      M[o] = (_r.x * c + _u.x * s) * X; M[o + 1] = (_r.y * c + _u.y * s) * X; M[o + 2] = (_r.z * c + _u.z * s) * X; M[o + 3] = 0;
      M[o + 4] = (_u.x * c - _r.x * s) * Y; M[o + 5] = (_u.y * c - _r.y * s) * Y; M[o + 6] = (_u.z * c - _r.z * s) * Y; M[o + 7] = 0;
      M[o + 8] = _f.x; M[o + 9] = _f.y; M[o + 10] = _f.z; M[o + 11] = 0;
      M[o + 12] = P.x; M[o + 13] = P.y; M[o + 14] = P.z; M[o + 15] = 1;
      FR.set(P.frames[P.fi], n * 4); PA[n * 2] = P.row; PA[n * 2 + 1] = P.fi === P.frames.length - 1 && P.frames.length > 2 ? P.alpha * .5 : P.alpha; n++; // (its last frame half dissolved: a pixel checker, never a soft fade)
    }
    this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.fr.needsUpdate = true; this.pa.needsUpdate = true; }
  }
  clear() { if (!this.pool) return; for (const P of this.pool) P.on = false; this.live = 0; if (this.mesh) this.mesh.count = 0; }

  // ---- the motifs: q = where (x, y, z), d = outward direction (x, z), s = size, w = delay in beats
  motif(kind, q, d, s, w) {
    const F = this.F, sp = (k) => k * (.8 + rnd() * .4), x = q.x, y = q.y, z = q.z;
    switch (kind) {
      case 'flame': return this.emit({ frames: F.flame, delay: w, x, y, z, sx: 1.15 * s * (.85 + rnd() * .3), vy: 1.8 });
      case 'ember': case 'spark': { const v = sp(8); return this.emit({ frames: kind === 'ember' ? F.ember : F.spark, hold: 2, delay: w, x, y, z, sx: 1.05 * s * (.8 + rnd() * .4), vx: d.x * v, vz: d.z * v, vy: 1.5 + rnd() * 3, grav: 9, drag: .82, velRot: true }); }
      case 'rays': return this.emit({ frames: F.ray, delay: w, x, y, z, sx: 2.2 * s, rot: rnd() * 6 });
      case 'star': return this.emit({ frames: F.star, delay: w, x, y, z, sx: 1.6 * s, rot: (rnd() - .5) * .5 });
      case 'puff': case 'dust': return this.emit({ frames: F.puff, hold: 2, delay: w, x, y, z, sx: (kind === 'dust' ? .75 : .85) * s, vx: d.x * .6, vz: d.z * .6, vy: .6, rot: rnd() * 6, drag: .9 });
      case 'bubble': { const v = sp(2.5); return this.emit({ frames: [F.drop[0], F.drop[0], F.drop[1]], hold: 2, delay: w, x, y, z, sx: .7 * s, vx: d.x * v, vz: d.z * v, vy: 2.4, drag: .85, rot: Math.PI, row: this.cur }); }
      case 'leaf': { const v = sp(3); return this.emit({ frames: [F.leaf[0], F.leaf[1], F.leaf[0], F.leaf[1], F.leaf[0]], hold: 2, delay: w, x, y, z, sx: .9 * s, vx: d.x * v, vz: d.z * v, vy: 2.6, grav: 3.5, drag: .88, rot: rnd() * 6, spin: .55 }); }
      case 'drop': { const v = sp(4); return this.emit({ frames: [F.drop[0], F.drop[0], F.drop[0], F.drop[1]], hold: 2, delay: w, x, y, z, sx: .75 * s, vx: d.x * v, vz: d.z * v, vy: 5, grav: 14, drag: .9, velRot: true, rotOff: -Math.PI / 2 }); }
      case 'shard': { const v = sp(6.5); return this.emit({ frames: [F.shard[0], F.shard[0], F.shard[1]], hold: 2, delay: w, x, y, z, sx: 1 * s, vx: d.x * v, vz: d.z * v, vy: 2 + rnd() * 2, grav: 7, drag: .85, velRot: true, rotOff: -Math.PI / 2 }); }
      case 'rock': { const v = sp(3); return this.emit({ frames: [F.rock[0], F.rock[0], F.rock[0], F.rock[1]], hold: 2, delay: w, x, y, z, sx: .7 * s, vx: d.x * v, vz: d.z * v, vy: 5.5, grav: 16, rot: rnd() * 6, spin: .6 }); }
      case 'rune': return this.emit({ frames: [F.rune[0], F.rune[0], F.rune[1], F.rune[2]], hold: 2, delay: w, x, y, z, sx: 1.2 * s, vy: .9 });
      case 'twinkle': return this.emit({ frames: [F.twinkle[0], F.twinkle[1], F.twinkle[0], F.twinkle[1]], hold: 1, delay: w, x, y: y + rnd() * .5, z, sx: 1 * s, vx: d.x * .5, vz: d.z * .5, vy: .5 });
      case 'streak': { const L = 1.4 * s; return this.emit({ frames: [F.streak[0], F.streak[0], F.streak[1]], delay: w, x, y, z, sx: L, sy: L / 8, axis: { x: d.x * L, y: 0, z: d.z * L }, vx: d.x * 5, vz: d.z * 5 }); }
      case 'bolt': { const L = 1.5 * s, a = { x: d.x * L, y: (rnd() - .3) * L * .6, z: d.z * L }; return this.emit({ frames: [F.bolt[0], F.bolt[1], F.bolt[2]], delay: w, x: x + a.x / 2, y: y + a.y / 2, z: z + a.z / 2, sx: L, sy: L / 4, axis: a }); }
    }
    return null;
  }
  // ---- Skills v4's cuts in this layer (Roy 17.11, v4look A2: skillsv4/vfx.js slash() / thrust() were voxel cubes): pal is the
  // cut's own { W, H, E } palette (light, colour, dark), made into a row once; no allocation beyond the sprite's own record
  palRow(pal) {
    let k = PALKEY.get(pal); if (!k) PALKEY.set(pal, (k = 'pal:' + pal.W + pal.H + pal.E));
    return this.row(k, pal.E ? pal.H : pal.S || pal.H || '#d8e0ec', pal.E || pal.H || '#1a1424', 'physical', null, 0); // (a needle's: S steel, H its dark)
  }
  // a crescent cut at P across the facing yaw, camera-facing: size its width (m), roll turns it on screen, life its time (s).
  // The knobs a batch makes each cut its own with (v4look B, every one optional; cast time only, nothing a frame):
  //   kind 'cut' (default, the old skills' crescent) | 'cleave' (wide and thick, heavy) | 'flick' (the middle of the arc, short, thin)
  //   thick  its thickness (the crescent's height against its width, 1 = as drawn)   span  its width against its size (1)
  //   ground a height: laid flat on the ground there (a sweep seen from above) instead of standing up to the camera
  //   mirror the other way round (a backhand)   count 1-3 cuts (double / triple), gap beats apart (1 = 1/12 s), step the size of
  //   each next one (x .85), alt false: all at the same roll (else each next turned the other way), lead m each next one further on
  //   motif a fx2d motif ('ember' 'spark' 'shard' 'flame' 'leaf' 'drop' 'rune' 'twinkle' 'star' 'rays' 'puff'...) flung from the
  //   cut, mn of them (3), in the cut's colours; warm true: the cut in the gold of the reference (else its own palette)
  arc(P, yaw, pal, o = {}) {
    if (!this.on) return null; this.build();
    const F = this.F, frames = o.kind === 'cleave' ? F.cleave : o.kind === 'flick' ? F.flick : F.cres, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const n = Math.max(1, Math.min(3, o.count | 0 || 1)), row = o.warm ? this.goldRow(null) : this.palRow(pal), hold = Math.max(1, Math.round((o.life ?? .24) * 3));
    const cur = this.cur, tok = this.tok; this.cur = row; this.tok = null;
    let first = null, sx = o.size ?? 2.8, roll = o.roll || 0;
    for (let i = 0; i < n; i++) {
      const back = (roll < 0 ? -1 : 1) * (o.mirror ? -1 : 1), L = (o.lead ?? .25) * i, x = P.x + fx * L, z = P.z + fz * L, w = (o.delay || 0) + i * (o.gap ?? 1);
      const W = sx * (o.span ?? 1), H = sx * .48 * (o.thick ?? 1);
      const e = o.ground != null
        ? this.emit({ frames, hold, delay: w, flat: true, x, y: o.ground, z, sx: W * back, sy: H, rot: yaw + roll * .55, alpha: 1 })
        : this.emit({ frames, hold, delay: w, x, y: P.y, z, sx: W, sy: H, dir: { x: fx, z: fz }, rotOff: roll * .55, alpha: 1 });
      if (e && o.ground == null) e.swing = { x: -fz * back, z: fx * back };
      first ??= e; sx *= o.step ?? .85; if (o.alt !== false) roll = -roll || (i ? 0 : .5);
    }
    if (o.motif) for (let i = 0, m = o.mn ?? 3; i < m; i++) { const a = yaw + (i / Math.max(1, m - 1) - .5) * 1.6, s = (o.size ?? 2.8) / 2.8;
      this.motif(o.motif, { x: P.x + Math.sin(a) * s * .9, y: P.y + (i % 2) * .2, z: P.z + Math.cos(a) * s * .9 }, { x: Math.sin(a), z: Math.cos(a) }, s * .8, (o.delay || 0) + 1 + (i % 2)); }
    this.cur = cur; this.tok = tok; return first;
  }
  // a thrust's streak from P along yaw: it shoots len m forward over its life. Knobs (v4look B, optional): kind 'streak' (default) |
  // 'lance' (a thick shaft with a leaf head) | 'bolt' (jagged); width its thickness (1); count 1-3 side by side, fan rad apart (.22),
  // gap beats apart (0: together); motif at the tip, mn of them; warm true: the reference gold
  thrust(P, yaw, pal, o = {}) {
    if (!this.on) return null; this.build();
    const F = this.F, len = o.len ?? .7, L = len + 1, v = len / Math.max(.08, o.life ?? .14), n = Math.max(1, Math.min(3, o.count | 0 || 1));
    const frames = o.kind === 'lance' ? F.lance : o.kind === 'bolt' ? F.bolt : F.streak, fr = o.kind === 'bolt' ? frames : [frames[0], frames[0], frames[1]];
    const cur = this.cur, tok = this.tok; this.cur = o.warm ? this.goldRow(null) : this.palRow(pal); this.tok = null;
    const sy = L / (o.kind === 'lance' ? 3.6 : o.kind === 'bolt' ? 4 : 7) * (o.width ?? 1);
    let first = null;
    for (let i = 0; i < n; i++) {
      const a = yaw + (i - (n - 1) / 2) * (o.fan ?? .22), fx = Math.sin(a), fz = Math.cos(a);
      const e = this.emit({ frames: fr, delay: (o.delay || 0) + i * (o.gap ?? 0), x: P.x + fx * L * .5, y: P.y, z: P.z + fz * L * .5, sx: L, sy, axis: { x: fx * L, y: 0, z: fz * L }, vx: fx * v, vz: fz * v, alpha: 1 });
      first ??= e;
    }
    if (o.motif) { const fx = Math.sin(yaw), fz = Math.cos(yaw); for (let i = 0, m = o.mn ?? 3; i < m; i++) { const a = yaw + (i - (m - 1) / 2) * .5;
      this.motif(o.motif, { x: P.x + fx * (L + len), y: P.y, z: P.z + fz * (L + len) }, { x: Math.sin(a), z: Math.cos(a) }, .8, (o.delay || 0) + 2); } }
    this.cur = cur; this.tok = tok; return first;
  }
  // a ray starburst at P (v4look B: an ultimate's or a heavy blow's strong moment, the reference's ray burst on the hit, big):
  // the ray frames size m wide, a white star at its heart, n motifs ('ember' by default) flung round it, in pal's row (or the
  // reference gold: o.warm); delay in beats. Cast time only
  burst(P, pal, o = {}) {
    if (!this.on) return null; this.build();
    const cur = this.cur, tok = this.tok, s = o.size ?? 2, w = o.delay || 0; this.cur = o.warm ? this.goldRow(null) : this.palRow(pal); this.tok = null;
    const e = this.emit({ frames: this.F.ray, hold: 2, delay: w, x: P.x, y: P.y, z: P.z, sx: 2.2 * s, rot: rnd() * 6 });
    this.motif('star', P, { x: 0, z: 0 }, s * .6, w);
    for (let i = 0, n = o.n ?? 8; i < n; i++) { const a = (i + rnd() * .5) / n * 6.283; this.motif(o.motif || 'ember', P, { x: Math.sin(a), z: Math.cos(a) }, s * .5, w + (i % 2)); }
    this.cur = cur; this.tok = tok; return e;
  }
  // a jagged bolt (or, off the lightning family, a bright streak) from a to b
  line(a, b, s, w, bolt) {
    const F = this.F, ax = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, L = Math.hypot(ax.x, ax.y, ax.z) || 1;
    return this.emit({ frames: bolt ? [F.bolt[0], F.bolt[1], F.bolt[2]] : [F.streak[0], F.streak[0], F.streak[1]], delay: w, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, sx: L, sy: bolt ? Math.min(L / 4, 1.1 * s) : .3 * s, axis: ax });
  }

  // ---- a cast: p = the caster ({pos, facing}, or the player), tgt = a foe or a point (pos) or null; o.remote: someone else's
  cast(id, p, tgt = null, o = {}) {
    if (!this.on || !p?.pos) return false;
    const R = recipeOf(id); if (!R) return false;
    this.build();
    const cam = this.g.R?.camera;
    if (o.remote && cam && cam.position.distanceTo(p.pos) > 45) return false;
    const load = this.live / MAX, k = (o.remote ? .5 : 1) * (load > .75 ? .3 : load > .5 ? .6 : 1);
    this.cur = this.row(id, R.color, R.bg, R.el, R.cls); this.tok = o.tok || null; // (castSkill's token: a cut cast drops what had not shown yet)
    if (!o.remote) this.last = { R, row: this.cur, t: this.g.time ?? 0 }; // (her own blows that follow wear this cast's colours)
    // Skills v4 (Roy 17.11: "keep the line of the previous skills"; this layer on every skill was his own 06.11 request): a v4
    // cast gets the 2D layer too, in its own colours: its motifs in its own row, its ring, crescent and hit rays in its warm row
    // (warmRow: its colour leaning gold, a small hue of its own), never the shared class gold, so two v4 skills keep apart.
    // SKILLS[id].fx2d (registry.js, from the entry's e.fx2d): 'full' (default) | 'flare' (the ground ring only) | false (hit stars only)
    if (R.v4 && (R.mode === false || SMOOTH.on)) { this.tok = null; return false; } // (Phase C: a v4 cast's look is all glow.js)
    this.stats.casts++;
    try { if (!R.basic && !(o.remote && load > .5)) this.flare(R, p); if (R.mode !== 'flare') (CUSTOM[id] || generic)(this, R, p, tgt, fxLow() ? k * .6 : k, o); } catch (e) { console.warn('fx2d', id, e); }
    this.tok = null; return true;
  }
  // the reference gold (warm ember gold, a brighter gold line, white-yellow only at the heart); the class a light lean on it
  goldRow(cls) { return this.row('gold:' + (cls || '-'), '#f2a83a', '#2a1408', 'fire', cls, .6); }
  // the reference gold of a cast: the class gold for today's skills; a v4 skill's own warm row (its colour halfway to the gold,
  // turned a little by its id), so its ring, crescent and rays read as the same line as the old skills but in its own light
  warmRow(R) {
    if (!R?.v4) return this.goldRow(R?.cls);
    if (R.wRow >= 0 && this.rows.get('v4:' + R.id) === R.wRow) return R.wRow;
    warmLean(R.color, .45); _c.getHSL(_h);
    let hh = 0; for (let i = 0; i < R.id.length; i++) hh = (hh * 31 + R.id.charCodeAt(i)) % 997;
    let h = (_h.h + (hh / 997 - .5) * .08 + 1) % 1; if (VIOLET(_h.h)) h = Math.min(h, V_MAX); // (a violet's own turn never toward magenta)
    _c.setHSL(h, Math.min(1, _h.s * 1.1 + .1), Math.min(.72, Math.max(.5, _h.l)));
    return (R.wRow = this.row('v4:' + R.id, '#' + _c.getHexString(), R.bg, R.el, R.cls, .6));
  }
  // the ground rune ring (the reference look): flares under the caster the moment a skill starts, three beats (.25 s, an ultimate's second
  // ring one beat behind), then gone. One or two sprites a cast; it never outlasts the skill's own 2D effect (tests/skillvfx.mjs)
  flare(R, p) {
    const F = this.F, big = R.shape === 'ring' || R.shape === 'burst', d = Math.min(R.ult ? 15 : 10.5, Math.max(4.8, (big ? R.reach * 2.25 : R.shape === 'arc' ? R.reach * 1.65 : 4.5) * (R.ult ? 1.4 : 1)));
    if (R.v4 && this.ringId === R.id && (this.g.time ?? 0) - this.ringT < .1) return; // (v4look B: the cast drew its own rune ring: no second ring)
    const cur = this.cur; this.cur = this.warmRow(R);
    const y = p.pos.y + .09, rot = rnd() * 6.283;
    this.fl0 = this.emit({ frames: F.ring, flat: true, x: p.pos.x, y, z: p.pos.z, sx: d * .85, grow: d * .07, rot, alpha: 1, flareOf: R.id });
    this.fl1 = R.ult && !fxLow() ? this.emit({ frames: F.ring, flat: true, delay: 1, x: p.pos.x, y: y + .01, z: p.pos.z, sx: d * .6, grow: d * .12, rot: -rot, alpha: .8, flareOf: R.id }) : null;
    this.cur = cur;
  }
  // a v4 cast drew its own rune ring (vfx.js dress: kit telegraph / runeRing): the flare's ring of the same cast goes (Roy 17.11,
  // v4look B: never two rings at once), whether the flare came first (dropped now) or comes later this frame (cast: skipped)
  ringed(id) {
    this.ringId = id; this.ringT = this.g.time ?? 0;
    for (const P of [this.fl0, this.fl1]) if (P?.on && P.flareOf === id) { P.on = false; this.live--; }
    this.fl0 = this.fl1 = null;
  }
  // a foe struck by a skill: a sharp star at the contact and a few of the element's bits (main.js hitEnemy)
  hit(e, extra = {}) {
    if (!this.on || !e?.pos) return;
    this.build();
    const now = this.g.time ?? 0, L = this.last && now - this.last.t < 3 ? this.last : null;
    if ((this.hitAt.get(e) ?? -9) > now - .18 || this.starsBeat >= 4 || this.live > MAX * .8) return;
    this.hitAt.set(e, now); this.starsBeat++;
    if (SMOOTH.on) { const V = (extra.sid && recipeOf(extra.sid)) || L?.R || null; if (!V?.basic) SMOOTH.hit?.(this.g, e, { color: V?.color || '#ffd890', ult: V?.ult }); return; } // (Phase C, online v4 only: every skill blow (skillcore.js strike: extra.sid) gets glow.js hitGlow, never the 2D stars)
    const R = L?.R, el = R?.el || EL_ALIAS[extra.el] || extra.el || 'physical';
    this.cur = L ? L.row : this.row('hit:' + el, el === 'physical' ? '#fff0c4' : (ACCENT[el] || ACCENT.physical)[0], '#160f24', el); this.tok = null;
    const s = (R?.size || 1) * (R?.basic ? .6 : 1), q = { x: e.pos.x, y: e.pos.y + (e.T?.height || 1.8) * .6, z: e.pos.z };
    this.motif('star', q, { x: 0, z: 0 }, s, 0);
    if (R?.basic) return;
    const own = this.cur; this.cur = this.warmRow(R); this.motif('rays', q, { x: 0, z: 0 }, s * (R?.ult ? 1.3 : 1), 0); // the reference look: a short ray burst and embers flung from the hit
    for (let i = 0, c = fxLow() ? 1 : 3; i < c; i++) { const a = rnd() * 6.283; this.motif('ember', q, { x: Math.cos(a), z: Math.sin(a) }, s * .9, i); }
    this.cur = own;
    const m = (R?.motifs || MOTIFS[el] || MOTIFS.physical)[1];
    for (let i = 0; i < 3; i++) { const a = rnd() * 6.283; this.motif(m === 'twinkle' ? 'spark' : m, q, { x: Math.cos(a), z: Math.sin(a) }, s * .8, i ? 1 : 0); }
  }
}

// ---- the generic recipe: the shape lays out the element's motifs
function generic(X, R, p, tgt, k) {
  const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, f0 = p.facing || 0, fx = Math.sin(f0), fz = Math.cos(f0), s = R.size;
  const n = Math.max(1, Math.round(R.budget * k)), w0 = Math.round(R.rel * 12), [M1, M2] = R.motifs, bolt = R.el === 'lightning';
  const out = (a) => ({ x: Math.sin(a), z: Math.cos(a) }), at = (a, r, y) => ({ x: x0 + Math.sin(a) * r, y: y0 + y, z: z0 + Math.cos(a) * r });
  const T = tgt?.pos ? { x: tgt.pos.x, y: tgt.pos.y, z: tgt.pos.z } : p.castAim ? { x: p.castAim.x, y: y0, z: p.castAim.z } : { x: x0 + fx * Math.min(R.range, 6), y: y0, z: z0 + fz * Math.min(R.range, 6) };
  if (R.basic) { X.motif('twinkle', { x: x0 + fx * .8, y: y0 + 1.3, z: z0 + fz * .8 }, { x: fx, z: fz }, .8, w0); return; }
  const spread = (cx, cz, r, y, cnt, kind, w, ring = false) => { for (let i = 0; i < cnt; i++) { const a = ring ? (i + rnd() * .5) / cnt * 6.283 : rnd() * 6.283, rr = r * (ring ? .85 + rnd() * .2 : Math.sqrt(rnd())); X.motif(kind, { x: cx + Math.sin(a) * rr, y: y0 + y + rnd() * .6, z: cz + Math.cos(a) * rr }, out(a), s, w + (i % 3 === 2 ? 1 : 0)); } };
  switch (R.shape) {
    case 'arc': {
      const Rr = Math.max(2.2, Math.min(R.reach * 1.1, 5)), arc = 2.6, sy = Rr * 1.25;
      // the reference look: a solid crescent with a white-yellow core and thin trailing sparks, the old speed lines behind it
      const sw = { x: -Math.cos(f0), z: Math.sin(f0) }, cx = x0 + fx * sy * .45, cz = z0 + fz * sy * .45;
      const cr = X.emit({ row: X.warmRow(R), frames: X.F.cres, delay: w0, x: cx, y: y0 + 1.4, z: cz, sx: Rr * 2.7, sy: sy * 1.08, dir: { x: fx, z: fz }, alpha: 1 }); if (cr) cr.swing = sw;
      if (!fxLow()) { const sm = X.emit({ frames: X.F.smear, delay: w0, x: cx, y: y0 + 1.4, z: cz, sx: Rr * 2.5, sy, dir: { x: fx, z: fz }, alpha: .5 }); if (sm) sm.swing = sw; }
      for (let i = 0, c = Math.round(n * .3); i < c; i++) { const u = (i + .5) / c, a = f0 + arc / 2 - arc * u; X.motif(M1, at(a, Rr * (.7 + rnd() * .25), .4 + rnd() * .5), out(a), s, w0 + Math.floor(u * 2)); }
      for (let i = 0, c = Math.round(n * .35); i < c; i++) { const u = rnd(), a = f0 + arc / 2 - arc * u; X.motif(M2, at(a, Rr * (.85 + rnd() * .2), .7 + rnd() * .6), out(a), s, w0 + Math.floor(u * 2)); }
      break;
    }
    case 'ring': {
      const Rr = Math.max(1.6, Math.min(R.reach, 7));
      spread(x0, z0, Rr, .4, Math.round(n * .4), M1, w0, true); spread(x0, z0, Rr * .9, .8, Math.round(n * .35), M2, w0 + 1, true);
      if (bolt) for (let i = 0; i < 3; i++) { const a = rnd() * 6.283; X.line({ x: x0, y: y0 + 1.2, z: z0 }, at(a, Rr, .3), s, w0, true); }
      break;
    }
    case 'burst': {
      const Rr = Math.max(1.4, Math.min(R.reach, 7)), ty = T.y + 1;
      X.motif('star', { x: T.x, y: ty, z: T.z }, { x: 0, z: 0 }, s * Math.min(1.8, .6 + Rr * .2), w0);
      if (bolt || R.el === 'light') X.line({ x: T.x + (rnd() - .5) * 2, y: ty + 7, z: T.z }, { x: T.x, y: ty - .6, z: T.z }, s * 1.3, w0, bolt);
      spread(T.x, T.z, Rr * .7, .3, Math.round(n * .4), M1, w0); spread(T.x, T.z, Rr * .6, .9, Math.round(n * .3), M2, w0 + 1);
      break;
    }
    case 'proj': {
      const H = { x: x0 + fx * .9, y: y0 + 1.3, z: z0 + fz * .9 }, d = Math.hypot(T.x - x0, T.z - z0) || R.range, ux = (T.x - x0) / d, uz = (T.z - z0) / d;
      X.motif('star', H, { x: 0, z: 0 }, s * .6, w0);
      for (let i = 0, c = Math.round(n * .25); i < c; i++) X.motif(M2 === 'twinkle' ? 'spark' : M2, H, { x: ux + (rnd() - .5) * .8, z: uz + (rnd() - .5) * .8 }, s * .8, w0);
      for (let i = 1, c = Math.min(4, Math.round(n * .2)); i <= c; i++) { const u = i / (c + 1) * Math.min(d, R.range); X.motif(M1, { x: x0 + ux * u, y: y0 + 1.2, z: z0 + uz * u }, { x: ux, z: uz }, s * .8, w0 + Math.round(u / 20 * 12)); }
      break;
    }
    case 'line': {
      const L = Math.min(R.range, 14);
      for (let i = 0; i < 3; i++) { const o = (i - 1) * .45; X.line({ x: x0 + fz * o + fx * .8, y: y0 + 1 + i * .15, z: z0 - fx * o + fz * .8 }, { x: x0 + fz * o + fx * L, y: y0 + 1 + i * .15, z: z0 - fx * o + fz * L }, s, w0 + i % 2, bolt); }
      for (let i = 0, c = Math.round(n * .4); i < c; i++) { const u = (i + .5) / c * L; X.motif(M1, { x: x0 + fx * u, y: y0 + .6 + rnd() * .6, z: z0 + fz * u }, out(f0 + (rnd() < .5 ? 1.57 : -1.57)), s, w0 + Math.floor(u / L * 3)); }
      break;
    }
    case 'bolt': {
      const a = { x: x0 + fx * .5, y: y0 + 1.3, z: z0 + fz * .5 }, b = { x: T.x, y: T.y + 1.1, z: T.z };
      X.line(a, b, s, w0, bolt || R.el === 'shadow' || R.el === 'celestial'); X.motif('star', b, { x: 0, z: 0 }, s * .8, w0 + 1);
      spread(T.x, T.z, 1, .8, Math.round(n * .3), M2, w0 + 1);
      break;
    }
    case 'dash': {
      const L = Math.min(R.range, 12);
      X.motif('dust', { x: x0 - fx * .3, y: y0 + .4, z: z0 - fz * .3 }, { x: -fx, z: -fz }, s, 0); X.motif('dust', { x: x0 + fz * .5, y: y0 + .3, z: z0 - fx * .5 }, { x: -fx, z: -fz }, s * .8, 1);
      for (let i = 0; i < 4; i++) { const o = (i - 1.5) * .35, h = .5 + i * .3; X.line({ x: x0 + fz * o, y: y0 + h, z: z0 - fx * o }, { x: x0 + fz * o + fx * L * (.5 + rnd() * .4), y: y0 + h, z: z0 - fx * o + fz * L * (.5 + rnd() * .4) }, s, 1 + (i % 2), bolt); }
      for (let i = 0, c = Math.round(n * .3); i < c; i++) { const u = (i + .5) / c * L; X.motif(M1, { x: x0 + fx * u, y: y0 + .5 + rnd() * .7, z: z0 + fz * u }, out(f0 + (rnd() < .5 ? 1.8 : -1.8)), s * .9, 1 + Math.floor(u / L * 3)); }
      break;
    }
    default: { // aura: a buff, a heal, a summons: her element rising round her
      const main = AURA_MAIN[R.el] || M1;
      for (let i = 0, c = Math.max(3, Math.round(n * .3)); i < c; i++) { const a = i / c * 6.283 + rnd() * .4; X.motif(main, at(a, 1.1 + rnd() * .4, .3 + rnd() * .9), out(a), s * .85, w0 + (i % 3)); }
      for (let i = 0, c = Math.round(n * .3); i < c; i++) { const a = rnd() * 6.283; X.motif(M2 === main ? 'twinkle' : M2, at(a, .6 + rnd() * 1, .8 + rnd() * 1.2), out(a), s * .8, w0 + 1 + (i % 3)); }
    }
  }
}

// ---- hand-made recipes
const CUSTOM = {
  // Prometheus' Arc, the first attempt (Roy: "looks great, a bit more subtle"): speed lines outside the 3D arc, a few flame
  // licks, spark streaks with an amber ember among them, a wisp of ink smoke at each end
  bluearc(X, R, p, tgt, k) {
    const F = X.F, f0 = p.facing, x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z, fx = Math.sin(f0), fz = Math.cos(f0), w0 = 5, arc = 2.8;
    const Rr = Math.max(2.6, (X.g.hero?.W?.reach || 2.3) * 1.5), sy = Rr * 1.25;
    const sm = X.emit({ frames: F.smear, delay: w0, x: x0 + fx * sy * .45, y: y0 + 1.5, z: z0 + fz * sy * .45, sx: Rr * 2.5, sy, dir: { x: fx, z: fz }, alpha: .5 });
    if (sm) sm.swing = { x: -Math.cos(f0), z: Math.sin(f0) };
    const at = (a, r, y) => ({ x: x0 + Math.sin(a) * r, y: y0 + y, z: z0 + Math.cos(a) * r });
    for (let i = 0, c = Math.max(1, Math.round(3 * k)); i < c; i++) { const u = (i + .5) / c, a = f0 + arc / 2 - arc * u; X.emit({ frames: F.flame, delay: w0 + Math.floor(u * 2), ...at(a, Rr * (.72 + rnd() * .2), .3 + rnd() * .3), sx: 1.05 + rnd() * .3, vy: 1.8 }); }
    for (let i = 0, c = Math.round(10 * k); i < c; i++) {
      const u = rnd(), a = f0 + arc / 2 - arc * u, v = 7 + rnd() * 5;
      X.emit({ frames: i % 5 === 4 ? F.ember : F.spark, hold: 2, delay: w0 + Math.floor(u * 2), ...at(a, Rr * (.85 + rnd() * .2), .7 + rnd() * .7), sx: .9 + rnd() * .4, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 1.5 + rnd() * 3, grav: 9, drag: .8, velRot: true });
    }
    for (const side of [1, -1]) { const a = f0 + side * arc / 2 * .92; X.emit({ frames: F.puff, hold: 2, delay: w0 + (side > 0 ? 1 : 3), ...at(a, Rr * .85, .7), sx: .65, vy: .6, rot: rnd() * 6, spin: .12 * side, drag: .9 }); }
  },
};
export function installFx2d(g) { const X = new Fx2D(g); g.fx2d = X; return X; }
export const FX2D = { MAX, STEP, atlas, paletteRow };
