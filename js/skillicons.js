// Skill rework (v31): the icons of the Path of Ascent. Every catalog skill gets a 48 px tile in the game's own skill-tile
// style (weapons.js skillTile: the carved bronze frame, the dithered field, the inked 24 px figure smoothed by EPX), registered
// in EXTRA_ICONS under its id, so iconFor(id) works for every skill whether it is ready (in SKILLS) or still locked.
//  * a skill whose pack paints its own figure (pack.icon(d, colour)) uses it;
//  * any other gets a composed PLACEHOLDER figure: the targeting glyph (a fist, an arrow, a ring, a target, a lance, a fan,
//    chevrons, an arc, a figure, an eye, a chain) in its element's colours, with the element's small motif in a corner;
//  * an ultimate's tile gets a frame more ornate with its tier: I gold corners, II a gold rim, III + laurel ticks, IV + a
//    second rim and gems, V a full gold-and-white frame with a crown.
import { Px, pxShade as shade, skillTile, roundTile, EXTRA_ICONS, SKILL_PX, buffBadge } from './weapons.js';
import { CATALOG, EL } from './skillcat.js';

const PI = Math.PI;
// element motifs (corner, 7x7 around cx, cy)
const MOTIF = {
  fire: (d, x, y) => { d.poly([[x, y + 3], [x - 2.5, y], [x - .5, y - 1], [x, y - 3.5], [x + 1, y - 1], [x + 2.5, y]], '#ff8a3a'); d.disk(x, y + 1, 1.2, '#ffe06a'); },
  ice: (d, x, y) => { for (let i = 0; i < 3; i++) { const a = i * PI / 3; d.line(x - Math.cos(a) * 3, y - Math.sin(a) * 3, x + Math.cos(a) * 3, y + Math.sin(a) * 3, '#d8f8ff'); } d.p(x, y, '#ffffff'); },
  poison: (d, x, y) => { d.disk(x, y + 1, 2.2, '#5ac040'); d.poly([[x - 1.5, y], [x, y - 3.5], [x + 1.5, y]], '#5ac040'); d.p(x - 1, y + 1, '#d8ffb0'); },
  lightning: (d, x, y) => { d.line(x + 1, y - 3, x - 1, y, '#fff6a0'); d.line(x - 1, y, x + 1, y, '#fff6a0'); d.line(x + 1, y, x - 1, y + 3, '#fff6a0'); },
  water: (d, x, y) => { d.ring(x, y, 2.5, '#5ad8e0', 0, PI); d.ring(x + 2, y - 1, 1.5, '#a8f0f8', PI, PI * 2); },
  earth: (d, x, y) => { d.poly([[x - 3, y + 2], [x - 1, y - 2], [x + 1, y], [x + 3, y + 2]], '#a07848'); d.line(x - 1, y - 2, x, y + 1, '#e0b070'); },
  light: (d, x, y) => { d.disk(x, y, 1.6, '#fff2b0'); for (let i = 0; i < 8; i++) { const a = i * PI / 4; d.p(x + Math.cos(a) * 3, y + Math.sin(a) * 3, '#ffe9a0'); } },
  celestial: (d, x, y) => { d.line(x - 3, y, x + 3, y, '#fff2c0'); d.line(x, y - 3, x, y + 3, '#fff2c0'); d.p(x, y, '#ffffff'); d.p(x - 2, y - 2, '#bfd8ff'); d.p(x + 2, y + 2, '#bfd8ff'); },
  void: (d, x, y) => { d.ring(x, y, 2.6, '#b08aff'); d.disk(x, y, 1.2, '#1a0a30'); },
  shadow: (d, x, y) => { d.disk(x, y, 2.5, '#5a4a8a'); d.disk(x + 1, y - 1, 2, '#0e0a18'); },
  chaos: (d, x, y) => { d.line(x - 3, y - 3, x + 3, y + 3, '#ff5ad8'); d.line(x + 3, y - 3, x - 3, y + 3, '#ff5ad8'); d.p(x, y, '#ffffff'); },
  time: (d, x, y) => { d.ring(x, y, 2.8, '#e8c070'); d.line(x, y, x, y - 2, '#fff0c0'); d.line(x, y, x + 1.5, y, '#fff0c0'); },
  dragon: (d, x, y) => { d.poly([[x - 3, y + 2], [x, y - 3], [x + 3, y + 2], [x, y]], '#ff6a4a'); d.p(x, y - 1, '#ffe06a'); },
  wind: (d, x, y) => { d.ring(x, y, 2.5, '#d8f4ff', PI * .2, PI * 1.6); d.line(x - 3, y + 2, x + 1, y + 2, '#d8f4ff'); },
  underworld: (d, x, y) => { d.disk(x, y, 2.4, '#3a0a08'); d.p(x - 1, y - 1, '#ff4a3a'); d.p(x + 1, y - 1, '#ff4a3a'); d.line(x - 1, y + 1, x + 1, y + 1, '#ff4a3a'); },
  primordial: (d, x, y) => { d.poly([[x - 3, y + 2], [x - 2, y - 2], [x, y], [x + 2, y - 2], [x + 3, y + 2]], '#ffd24a'); d.p(x, y - 3, '#ffffff'); },
  physical: (d, x, y) => { d.line(x - 2, y + 2, x + 2, y - 2, '#e8ecf2'); d.p(x + 2, y - 2, '#ffffff'); },
};
// targeting glyphs (the figure's body), drawn in c (the element colour)
const GLYPH = {
  melee(d, c) { d.poly([[6, 16], [6, 9], [9, 6], [16, 6], [18, 9], [18, 16], [15, 19], [9, 19]], shade(c, .8)); for (const x of [8, 11, 14]) d.line(x, 7, x, 11, shade(c, .5)); d.rect(7, 15, 11, 2, '#ffd24a'); },
  proj(d, c) { d.line(3, 20, 15, 8, shade(c, .7), 2); d.poly([[13, 5], [20, 4], [19, 11]], c); d.line(14, 9, 19, 5, '#ffffff'); for (const [x, y] of [[4, 15], [7, 21], [2, 18]]) d.p(x, y, shade(c, 1.2)); },
  around(d, c) { d.ring(12, 12, 9, c, 0, PI * 2, 2); d.ring(12, 12, 5, shade(c, .7)); d.disk(12, 12, 2.2, '#ffffff'); },
  point(d, c) { d.ring(12, 14, 7, c, 0, PI * 2, 2); d.line(12, 2, 12, 12, shade(c, 1.2), 2); d.poly([[9, 10], [15, 10], [12, 14]], shade(c, 1.2)); d.disk(12, 14, 1.5, '#ffffff'); },
  line(d, c) { d.line(3, 21, 21, 3, c, 3); d.line(4, 20, 20, 4, '#ffffff'); d.poly([[17, 3], [21, 3], [21, 7]], '#ffffff'); },
  cone(d, c) { d.poly([[4, 20], [21, 6], [21, 21]], shade(c, .6)); d.poly([[4, 20], [21, 11], [21, 21]], c); d.disk(4, 20, 2, '#ffffff'); },
  dash(d, c) { for (const y of [7, 12, 17]) d.line(3, y, 9, y, shade(c, .7)); d.poly([[10, 5], [16, 12], [10, 19], [13, 12]], c); d.poly([[15, 5], [21, 12], [15, 19], [18, 12]], shade(c, 1.2)); },
  leap(d, c) { d.ring(12, 20, 9, c, PI, PI * 2, 2); d.poly([[19, 17], [23, 21], [17, 21]], c); d.rect(2, 21, 20, 1, shade(c, .5)); },
  self(d, c) { d.disk(12, 7, 3, c); d.poly([[7, 21], [8, 12], [16, 12], [17, 21]], shade(c, .8)); d.ring(12, 13, 9, shade(c, 1.2), PI * 1.1, PI * 1.9); },
  mark(d, c) { d.poly([[3, 12], [12, 6], [21, 12], [12, 18]], shade(c, .6)); d.disk(12, 12, 3.2, c); d.disk(12, 12, 1.3, '#0a0806'); d.p(11, 11, '#ffffff'); },
  chain(d, c) { for (let i = 0; i < 4; i++) d.ring(5 + i * 4.5, 19 - i * 4.5, 2.4, i % 2 ? shade(c, .8) : c); },
  tether(d, c) { d.disk(5, 18, 3, c); d.disk(19, 6, 3, shade(c, .8)); d.line(5, 18, 19, 6, shade(c, 1.2)); d.line(6, 18, 19, 7, shade(c, .6)); },
  ult(d, c) { d.poly([[12, 2], [15, 9], [22, 10], [16, 14], [18, 21], [12, 17], [6, 21], [8, 14], [2, 10], [9, 9]], c); d.disk(12, 12, 3, '#ffffff'); },
};
// a placeholder figure for an entry (stage A): its targeting glyph and its element's motif
export function placeholderFigure(e) {
  const d = new Px(24, SKILL_PX), [c] = EL[e.el] || EL.physical;
  (GLYPH[e.slot === 'ult' ? 'ult' : e.tgt] || GLYPH.mark)(d, c);
  (MOTIF[e.el] || MOTIF.physical)(d, 19, 19);
  d.hard(); return d;
}
// the ornate frame of an ultimate, drawn over the 48 px tile, richer with the tier
export function ultFrame(cv, tier) {
  const o = cv.getContext('2d'), N = cv.width, R = (x, y, w, h, c) => { o.fillStyle = c; o.fillRect(x, y, w, h); };
  const G = '#ffcf5a', G2 = '#fff0a0', D = '#6a4218', W = '#ffffff';
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [N - 1, 0, -1, 1], [0, N - 1, 1, -1], [N - 1, N - 1, -1, -1]]) { // corners
    for (let i = 0; i < 7 + tier; i++) { R(x + sx * i, y, 1, 1, i % 3 ? G : G2); R(x, y + sy * i, 1, 1, i % 3 ? G : G2); }
    R(x + sx * 1, y + sy * 1, 1, 1, D); if (tier >= 2) { R(x + sx * 2, y + sy * 2, 1, 1, G2); }
  }
  if (tier >= 2) { for (let i = 8; i < N - 8; i++) { if (i % 2) { R(i, 0, 1, 1, G); R(i, N - 1, 1, 1, G); R(0, i, 1, 1, G); R(N - 1, i, 1, 1, G); } } }
  if (tier >= 3) for (let i = 10; i < N - 10; i += 6) { R(i, 1, 2, 1, '#8ee08a'); R(i, N - 2, 2, 1, '#8ee08a'); } // laurel ticks
  if (tier >= 4) { for (const [x, y] of [[N / 2 - 1, 0], [N / 2 - 1, N - 2], [0, N / 2 - 1], [N - 2, N / 2 - 1]]) { R(x, y, 2, 2, '#ff4a6a'); R(x, y, 1, 1, W); } }
  if (tier >= 5) { for (let i = 0; i < N; i++) { R(i, 0, 1, 1, i % 2 ? G : W); R(i, N - 1, 1, 1, i % 2 ? G : W); R(0, i, 1, 1, i % 2 ? G : W); R(N - 1, i, 1, 1, i % 2 ? G : W); } for (const [dx, h] of [[-4, 3], [0, 5], [4, 3]]) R(N / 2 + dx - 1, 2, 2, h, G2); }
  roundTile(cv, undefined, tier >= 5 ? W : G); // (v31b: the round corner again, its step in the frame's gold)
  return cv;
}
// the tile for an entry: its pack's figure when it paints one, else the placeholder
// (canvas: hand back the canvas itself, for weapons.js iconFor to encode off the main thread)
export function catalogTile(e, draw, canvas) {
  const [c, bg] = EL[e.el] || EL.physical;
  let fig; if (draw) { const d = new Px(24, SKILL_PX); draw(d, c); d.hard(); fig = d.c; } else fig = placeholderFigure(e).c;
  const cv = skillTile(bg, [], fig);
  if (e.slot === 'ult') ultFrame(cv, e.ult || 1);
  buffBadge(cv, e.id); // (Roy 30.10: a weapon buff's "+")
  return canvas ? cv : cv.toDataURL('image/png');
}
// register every catalog id (draws: id -> pack figure painter)
export function registerCatalogIcons(draws = {}) {
  for (const e of CATALOG) { const fn = draws[e.id]; EXTRA_ICONS[e.id] = () => catalogTile(e, fn, true); }
}
