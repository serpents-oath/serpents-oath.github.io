// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: the skills' pictures): "just make a beautiful icon for the skill"; "it doesn't have to show
// Val at all, it can be only the skill itself, it just has to be an impressive picture". The first two shown, he approved: "continue
// like this on everything ... keep them inside [the window], so the picture makes sense ... slightly more in the game's design
// language", and "I wouldn't make them different": ONE picture per skill, on the card and as the skill's icon everywhere.
// So each of the 60 campaign skills has an emblem DRAWN HERE BY HAND as vector art: a banded sky in its element's colours (stars, a
// constellation), a middle ground, one bold dark-outlined motif that says what the skill does (with the sword: every campaign skill
// is a sword skill), sparks in front. Static: no animation, nothing per frame.
//   cpArtSvg(id)     the picture as an SVG data URL ('' for an unknown id). The draft card puts it in its round window as one <image>
//                    (cards.js frontSvg): its own document, so its ids never meet the card's, crisp at any size.
//   cpArtMarkup(id)  the SVG text itself (tools/divine_icons_svg.mjs renders the small 96 px icons of icons.js from it, so the HUD
//                    bar, the Divine Paths window and the notices draw a cached bitmap, never the vector).
// HOW A PICTURE IS MADE: `'CP-0NN': () => icon(element, extra defs, layers...)`, layers from the parts below (bk the backdrop, sword,
// trail, cres, bolt, tongue, shield, vortex, rings ...) plus the few paths that are the skill's own motif.
// Drawing units: 256 x 256; the card's window is the inscribed circle and the small icon is the middle 200 x 200, so the motif stays
// inside radius ~100 of (128, 128); only backdrop (sky, ground, rays) runs to the edge.

// ------------------------------------------------------------------ small helpers
const n1 = (v) => String(Math.round(v * 10) / 10);
const P = (x, y) => n1(x) + ' ' + n1(y);
const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rad = (d) => d * Math.PI / 180, cos = (d) => Math.cos(rad(d)), sin = (d) => Math.sin(rad(d));
const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mixc = (a, b, t) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
// the game's metal and night (style.css / cards.js)
const INK = '#0d070b', PLUM = '#1a0f17', G1 = '#fff6d0', G2 = '#f6d67a', G3 = '#e2ad48', G4 = '#ad7430', G5 = '#6b4024';

// curves as functions of t in 0..1
const bez = (a, b, c, d) => (t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
const spiral = (cx, cy, r0, r1, a0, a1, sq = 1) => (t) => { const a = rad(a0 + (a1 - a0) * t), r = r0 + (r1 - r0) * t; return [cx + r * Math.cos(a), cy + r * Math.sin(a) * sq]; };
const poly = (pts) => (t) => { const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), u = t * (pts.length - 1) - k; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]; };
const seg = (a, b) => (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// a closed smooth path through points (quadratics through the midpoints), or a sharp one
const smooth = (p) => { const m = (a, b) => P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), n = p.length; let d = 'M' + m(p[n - 1], p[0]); for (let i = 0; i < n; i++) d += 'Q' + P(p[i][0], p[i][1]) + ' ' + m(p[i], p[(i + 1) % n]); return d + 'Z'; };
const sharp = (p) => 'M' + p.map((q) => P(q[0], q[1])).join('L') + 'Z';
// a brush stroke: a curve given a half-width along it (a ribbon, a flame trail, a current, a slash); wf(t) -> half width
function brush(fn, n, wf, hard) {
  const L = [], R = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = fn(t), a = fn(Math.max(0, t - .01)), b = fn(Math.min(1, t + .01)); let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const w = wf(t);
    L.push([p[0] - dy * w, p[1] + dx * w]); R.unshift([p[0] + dy * w, p[1] - dx * w]); }
  return (hard ? sharp : smooth)([...L, ...R]);
}
const leaf = (t) => Math.sin(Math.PI * t); // widths: fat in the middle
const comet = (t) => Math.pow(t, .7) * (1 - Math.pow(t, 6)); // thin tail, fat head, closed tip
const line = (fn, n) => { let d = ''; for (let i = 0; i <= n; i++) { const p = fn(i / n); d += (i ? 'L' : 'M') + P(p[0], p[1]); } return d; };
const dirAt = (fn, t) => { const a = fn(Math.max(0, t - .01)), b = fn(Math.min(1, t + .01)); return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };

// ------------------------------------------------------------------ the elements' colours
// sk the sky top to bottom, g its glow, st the stars, bl the sword's four bevel colours, k a five-step ramp (outline-dark .. highlight),
// gr the near ground, hz the far ground, ed the lit edge
const E = {
  neutral: { sk: [[0, '#120c10'], [.5, '#3a2420'], [.85, '#8a6038'], [1, '#d8b070']], g: '#f6d67a', st: '#fff0d0', bl: ['#ffffff', '#dfe6f4', '#8b93b4', '#4d5278'], k: ['#4a3018', '#8a6038', '#c8a46a', '#f0d8a0', '#fff6d0'], gr: '#140c0c', hz: '#3a2418', ed: '#f0c878' },
  fire: { sk: [[0, '#14060e'], [.45, '#451016'], [.8, '#9c2c18'], [1, '#e2641f']], g: '#ff9a3a', st: '#ffe3c0', bl: ['#ffffff', '#fff6d0', '#ffd27a', '#ff9a2a'], k: ['#7a1410', '#c2281a', '#ff6a22', '#ffb03a', '#ffe89a'], gr: '#14060a', hz: '#3a0c12', ed: '#ff9a3a' },
  water: { sk: [[0, '#040a18'], [.45, '#0a2c44'], [.8, '#127080'], [1, '#3ac8c8']], g: '#5fe6d8', st: '#c8fff6', bl: ['#ffffff', '#e4fffb', '#8fe6dc', '#2a9aa2'], k: ['#0a3a44', '#0f6f78', '#3ac8c8', '#a8f4ec', '#f4fffd'], gr: '#04161b', hz: '#0a3440', ed: '#a8f4ec' },
  earth: { sk: [[0, '#100a09'], [.5, '#3a2814'], [1, '#6e5426']], g: '#f0cf78', st: '#fff0c8', bl: ['#ffffff', '#dfe6f4', '#8b93b4', '#4d5278'], k: ['#3e2e1a', '#7c6640', '#b89a62', '#e8d49a', '#fff6d0'], gr: '#140e0a', hz: '#3a2a16', ed: '#e8d49a' },
  wind: { sk: [[0, '#0a1e30'], [.4, '#1c6072'], [.75, '#62c6b8'], [1, '#d4fff0']], g: '#ffffff', st: '#ffffff', bl: ['#ffffff', '#eafff8', '#a4d4d0', '#3f8f98'], k: ['#17505e', '#2c8a90', '#86d6c8', '#d4fff0', '#ffffff'], gr: '#0c2c38', hz: '#1c5a68', ed: '#d4fff0' },
  lightning: { sk: [[0, '#0b0822'], [.45, '#1d1960'], [.8, '#4a3fb6'], [1, '#7f6fe0']], g: '#b9b4ff', st: '#dcd8ff', bl: ['#ffffff', '#ecebff', '#a29cf6', '#4f48c4'], k: ['#2a2480', '#5a50e0', '#8f86ff', '#cfcaff', '#ffffff'], gr: '#0f0b2c', hz: '#1c1850', ed: '#b7b0ff' },
  light: { sk: [[0, '#1a1230'], [.4, '#5a3050'], [.7, '#d8904a'], [1, '#fff0b8']], g: '#fff6d0', st: '#fff6e0', bl: ['#ffffff', '#fffbe6', '#ffe89a', '#e2ad48'], k: ['#8a5a1a', '#d89a2e', '#f6d67a', '#fff0b8', '#ffffff'], gr: '#2a1626', hz: '#5a3040', ed: '#ffe9a0' },
  dark: { sk: [[0, '#07040e'], [.5, '#1e0f3a'], [.85, '#4a2488'], [1, '#7a44c0']], g: '#b07af0', st: '#e0c8ff', bl: ['#f4e8ff', '#d0a8ff', '#8a5ad0', '#3a1c6a'], k: ['#1a0b2e', '#4a2488', '#9a5ad8', '#d0a8ff', '#f4e8ff'], gr: '#0a0514', hz: '#1c0e34', ed: '#c090ff' },
};

// ------------------------------------------------------------------ the parts
const stopsOf = (stops) => stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
const grad = (id, stops, at = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${at}>${stopsOf(stops)}</linearGradient>`;
const rgrad = (id, stops, at = '') => `<radialGradient id="${id}" ${at}>${stopsOf(stops)}</radialGradient>`;
const blade2 = (id, a, b, c, d) => grad(id, [[0, a], [.5, b], [.5, c], [1, d]], 'x1="0" y1="0" x2="1" y2="0"');
// a gradient cut into bands with soft steps (the game's 16-bit skies)
const colAt = (stops, t) => { let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const a = stops[i], b = stops[i + 1]; return mixc(a[1], b[1], Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))); };
// what every picture's <defs> carries: two blurs, the gold, steel, the window's own shade
const DEFS = `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter><filter id="B" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
${grad('gd', [[0, G1], [.35, G2], [.7, G3], [1, G4]])}${blade2('st', '#ffffff', '#dfe6f4', '#8b93b4', '#4d5278')}
${rgrad('vg', [[.8, PLUM, 0], [.93, PLUM, .22], [1, INK, .6]])}`;
// the sky: banded vertical colours, then glows [x, y, r, colour, opacity]
const sky = (stops, glows = []) => `<defs>${grad('sk', (() => { const o = []; const n = 10; for (let k = 0; k < n; k++) { const c = colAt(stops, (k + .5) / n); o.push([Math.round((k / n + (k ? .014 : 0)) * 1000) / 1000, c], [Math.round(((k + 1) / n - .014) * 1000) / 1000, c]); } return o; })())}${glows.map((g, i) => rgrad('sg' + i, [[0, g[3], g[4]], [.5, g[3], g[4] * .35], [1, g[3], 0]])).join('')}</defs><rect width="256" height="256" fill="url(#sk)"/>${glows.map((g, i) => `<circle cx="${g[0]}" cy="${g[1]}" r="${g[2]}" fill="url(#sg${i})"/>`).join('')}`;
const star4 = (x, y, r, c = '#fff', o = 1) => `<path d="M${P(x, y - r)}Q${P(x + r * .14, y - r * .14)} ${P(x + r, y)}Q${P(x + r * .14, y + r * .14)} ${P(x, y + r)}Q${P(x - r * .14, y + r * .14)} ${P(x - r, y)}Q${P(x - r * .14, y - r * .14)} ${P(x, y - r)}Z" fill="${c}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
// small square stars (pixels) scattered in a box [x0, y0, x1, y1]
function stars(seed, n, box = [0, 0, 256, 150], c = '#fff') { const r = rnd(seed); let a = '', b = ''; for (let i = 0; i < n; i++) { const s = n1(.9 + r() * 1.1), d = `M${P(box[0] + r() * (box[2] - box[0]), box[1] + r() * (box[3] - box[1]))}h${s}v${s}h-${s}z`; if (i % 2) a += d; else b += d; } return `<path d="${a}" fill="${c}" fill-opacity=".85"/><path d="${b}" fill="${c}" fill-opacity=".45"/>`; }
// a constellation: a thin line through four-point stars (the card's own sky has one)
const constel = (pts, c = '#fff', o = .8) => `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}" fill="none" stroke="${c}" stroke-opacity="${o * .5}" stroke-width=".7"/>${pts.map((p, i) => star4(p[0], p[1], i % 2 ? 2.6 : 3.8, c, o)).join('')}`;
const CON = [[[40, 66], [58, 52], [78, 62], [94, 46]], [[164, 52], [184, 42], [202, 56], [220, 50]], [[34, 112], [50, 100], [66, 110], [80, 94]], [[178, 98], [198, 112], [218, 102]], [[96, 34], [116, 26], [138, 36], [160, 28]]];
// light rays from a point: n wedges out to r, each `wide` degrees, between angles a0..a1
function rays(cx, cy, r, n, c, o, wide = 4, a0 = 0, a1 = 360, r0 = 0) { let d = ''; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + .5) / n, w = wide * (i % 2 ? .6 : 1), R = r * (i % 2 ? .82 : 1);
  d += `M${P(cx + r0 * cos(a), cy + r0 * sin(a))}L${P(cx + R * cos(a - w), cy + R * sin(a - w))}L${P(cx + R * cos(a + w), cy + R * sin(a + w))}Z`; } return `<path d="${d}" fill="${c}" fill-opacity="${o}"/>`; }
// a cloud bank: lumps [x, y, r] joined down (or up) to a base line; a lit edge on top, or on the underside (under)
const cloud = (lumps, base, fill, lit, o = 1, under = 0) => `<g opacity="${o}"><path d="${lumps.map(([x, y, r]) => `M${P(x - r, y)}A${r} ${r} 0 1 1 ${P(x + r, y)}A${r} ${r} 0 1 1 ${P(x - r, y)}Z`).join('')}M${P(lumps[0][0] - lumps[0][2], base)}L${P(lumps[0][0] - lumps[0][2], lumps[0][1])}L${lumps.map(([x, y]) => P(x, y)).join('L')}L${P(lumps[lumps.length - 1][0] + lumps[lumps.length - 1][2], lumps[lumps.length - 1][1])}V${base}Z" fill="${fill}"/>${lit ? `<path d="${lumps.map(([x, y, r]) => under ? `M${P(x - r * .75, y + r * .6)}A${r} ${r} 0 0 0 ${P(x + r * .6, y + r * .78)}` : `M${P(x - r * .8, y - r * .5)}A${r} ${r} 0 0 1 ${P(x + r * .55, y - r * .8)}`).join('')}" fill="none" stroke="${lit}" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".8"/>` : ''}</g>`;
// a little temple (pediment, four columns, steps), 44 wide at s = 1, standing on (x, y)
const temple = (x, y, s, fill) => `<path transform="translate(${n1(x - 22 * s)} ${n1(y - 41 * s)}) scale(${s})" d="M0 12L22 0L44 12ZM1 13H43V17H1ZM0 37H44V41H0ZM5 18h5v19H5zM15 18h5v19h-5zM24 18h5v19h-5zM34 18h5v19h-5z" fill="${fill}"/>`;
// a Doric column standing on (x, y): h tall, w wide (capital and base wider)
const column = (x, y, h, w, lite, dark) => `<path d="M${P(x - w / 2, y)}V${n1(y - h)}H${n1(x + w / 2)}V${n1(y)}Z" fill="${lite}"/><path d="M${P(x + w * .1, y)}V${n1(y - h)}H${n1(x + w / 2)}V${n1(y)}Z" fill="${dark}"/><path d="M${P(x - w * .2, y)}V${n1(y - h)}" stroke="#fff" stroke-opacity=".4" stroke-width="1"/><path d="M${P(x - w * .75, y - h - 5)}H${n1(x + w * .75)}L${P(x + w * .55, y - h)}H${n1(x - w * .55)}ZM${P(x - w * .7, y)}H${n1(x + w * .7)}V${n1(y + 4)}H${n1(x - w * .7)}Z" fill="${lite}" stroke="${INK}" stroke-width="1"/><path d="M${P(x - w / 2, y)}V${n1(y - h)}M${P(x + w / 2, y - h)}V${n1(y)}" stroke="${INK}" stroke-width="1"/>`;
// ground: a filled silhouette from points down to the bottom, with a lit edge
const ground = (pts, fill, edge, eo = .6) => `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}V256H${pts[0][0]}Z" fill="${fill}"/>${edge ? `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}" fill="none" stroke="${edge}" stroke-opacity="${eo}" stroke-width="1.2" stroke-linejoin="round"/>` : ''}`;
const hills = (seed, y, amp, fill, edge, eo) => { const r = rnd(seed), p = []; for (let x = 0; x <= 256; x += 32) p.push([x, y + (r() - .5) * amp * 2]); return ground(p, fill, edge, eo); };
// a row of Greek wave scrolls along y (the sea's edge)
const scrolls = (y, c, o = .9, x0 = 12, step = 29) => { let d = ''; for (let x = x0; x < 256; x += step) d += line(spiral(x, y, 8, 1.4, 180, 620), 16) + `M${x - 8} ${y}Q${x - 14} ${y + 8} ${x - 21} ${y + 8}`; return `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round" stroke-opacity="${o}"/>`; };
// THE BACKDROP of an element: sky + glows, stars, a constellation, then what `o` asks: rays [cx, cy, opacity], far hills (hz: y),
// a temple [x, y, s], near ground (gr: y), a sea line (sea: y)
function bk(el, o = {}) { const e = E[el], s = o.seed || 1; let m = sky(o.sk || e.sk, (o.glows || [[128, 128, 120, .55]]).map((g) => [g[0], g[1], g[2], g[4] || e.g, g[3]]));
  m += stars(s * 7 + 3, o.stars === undefined ? 22 : o.stars, o.box || [10, 10, 246, 130], e.st);
  for (const c of [].concat(o.con === undefined ? [s % 4] : o.con)) if (c >= 0) m += constel(CON[c], e.st, .75);
  if (o.rays) m += rays(o.rays[0], o.rays[1], 260, o.rays[3] || 16, o.rays[4] || e.g, o.rays[2], 3.6, o.rays[5] || 0, o.rays[6] || 360);
  if (o.hz) m += hills(s * 3 + 1, o.hz, 7, e.hz, e.ed, .45);
  if (o.temple) m += temple(o.temple[0], o.temple[1], o.temple[2], e.hz);
  if (o.sea) m += ground([[0, o.sea], [256, o.sea]], e.gr, '', 0) + scrolls(o.sea + 2, e.k[3], .85);
  if (o.gr) m += hills(s * 5 + 2, o.gr, 4, e.gr, e.ed, .7);
  return m; }
// THE SWORD (a hoplite's xiphos: leaf blade, short guard, bound grip, round pommel), drawn point up, 100 long from the guard,
// the guard at (x, y); rot degrees clockwise, s scale. blade: a gradient id ('hb' the element's, 'st' steel); glow: a colour
const BLADE = 'M-6.3 0V-14C-6.3-36-7.9-56-7.5-70C-6.8-84-3.2-94 0-100C3.2-94 6.8-84 7.5-70C7.9-56 6.3-36 6.3-14V0Z';
const sword = (x, y, rot = 0, s = 1, blade = 'hb', glow = '') => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})">${glow ? `<path d="${BLADE}" fill="${glow}" stroke="${glow}" stroke-width="10" stroke-opacity=".6" fill-opacity=".6" filter="url(#b)"/>` : ''}
<path d="${BLADE}" fill="url(#${blade})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M0-3V-97" stroke="#fff" stroke-opacity=".9" stroke-width="1"/><path d="M-4.2-4V-14C-4.2-36-5.7-56-5.3-70C-4.8-81-2.8-89-1.4-92" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".8"/>
<path d="M-3.4 3H3.4V22H-3.4Z" fill="${G5}" stroke="${INK}" stroke-width="1.5"/><path d="M-3.4 7.5H3.4M-3.4 12.5H3.4M-3.4 17.5H3.4" stroke="${G3}" stroke-width="1.1"/>
<path d="M-19-3Q0-8.5 19-3Q21 1.5 17.5 5Q0 .5-17.5 5Q-21 1.5-19-3Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/><path d="M-16-2.2Q0-6.4 16-2.2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".8"/><circle cx="0" cy="-.6" r="2.6" fill="${G1}" stroke="${G5}" stroke-width=".7"/>
<circle cx="0" cy="27" r="5.6" fill="url(#gd)" stroke="${INK}" stroke-width="1.7"/><circle cx="-1.4" cy="25.4" r="1.7" fill="#fff" fill-opacity=".8"/></g>`;
// the sword's ghost: its outline in one colour (an after-image, an echo, a reflection)
const ghost = (x, y, rot, s, c, o, line = '') => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})" fill="${c}" fill-opacity="${o}"${line ? ` stroke="${line}" stroke-width="1.2"` : ''}><path d="${BLADE}"/><path d="M-19-3Q0-8.5 19-3Q21 1.5 17.5 5Q0 .5-17.5 5Q-21 1.5-19-3ZM-3.4 5H3.4V22H-3.4Z"/><circle cx="0" cy="27" r="5.6"/></g>`;
// where the sword's point is: the guard at (x, y), turned rot, scale s
const tipOf = (x, y, rot, s, k = 1) => [x + sin(rot) * 100 * s * k, y - cos(rot) * 100 * s * k];
// a lightning bolt from a to b: a jagged tapered core; the points (for branches) and the pieces
function boltPts(a, b, seed, segs = 7, jag = .16) { const r = rnd(seed), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, pts = [a];
  for (let i = 1; i < segs; i++) { const t = i / segs + (r() - .5) * .5 / segs, o = (i % 2 ? 1 : -1) * (.45 + r() * .75) * jag * L * (1 - .3 * t); pts.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]); } pts.push(b); return pts; }
const boltD = (pts, w0, w1 = .25) => brush(poly(pts), (pts.length - 1) * 2, (t) => w0 * (1 - t) + w0 * w1 * t + .01, true);
const boltLine = (pts) => 'M' + pts.map((p) => P(p[0], p[1])).join('L');
// bolts drawn: the soft light under them, then outline, body, white core; list of [points, width]
const bolts = (list, k) => glow(list.map(([p, w]) => `<path d="${boltLine(p)}" fill="none" stroke="${k[1]}" stroke-width="${w * 2}" stroke-linejoin="round"/>`).join(''), .9) + list.map(([p, w]) => `<path d="${boltD(p, w)}" fill="${k[3]}" stroke="${k[2]}" stroke-width="1.2" stroke-linejoin="round"/><path d="${boltD(p, w * .5)}" fill="#fff"/>`).join('');
// one flame tongue (a teardrop): base centre (x, y), height h, base width w, the tip leans by `lean`
const flameD = (x, y, h, w, lean = 0) => `M${P(x - w / 2, y)}C${P(x - w * .78, y - h * .32)} ${P(x - w * .1 + lean * .1, y - h * .52)} ${P(x + lean * .55 - w * .12, y - h * .74)}C${P(x + lean * .8 - w * .1, y - h * .86)} ${P(x + lean, y - h * .93)} ${P(x + lean * 1.12, y - h)}C${P(x + lean * 1.05 + w * .1, y - h * .82)} ${P(x + lean * .5 + w * .5, y - h * .62)} ${P(x + w * .62, y - h * .34)}C${P(x + w * .7, y - h * .16)} ${P(x + w * .6, y - h * .04)} ${P(x + w / 2, y)}Q${P(x, y + w * .22)} ${P(x - w / 2, y)}Z`;
// a waving flame tongue rising from (x, y): h high, w wide, its tip drifting by l; k scales it (for the inner, brighter layers)
const tongueD = (x, y, h, w, l, k = 1) => brush(bez([x, y], [x + w * .5, y - h * .4], [x + l * 1.6, y - h * .62], [x + l, y - h]), 12, (t) => Math.pow(1 - t, .75) * w * k * (1 + .22 * Math.sin(t * 9)) + .2);
// a fire of tongues [x, y, h, w, l] in the ramp's layers (dark outside, bright inside)
const fire = (list, k, st = 1.2) => [[1, k[1], ` stroke="${k[0]}" stroke-width="${st}"`], [.72, k[2], ''], [.44, k[3], ''], [.2, k[4], '']].map(([q, c, s]) => `<path d="${list.map(([x, y, h, w, l]) => tongueD(x, y, h * (.5 + .5 * q), w, l, q)).join('')}" fill="${c}"${s}/>`).join('');
// a comet trail along a curve (a dash, a lance): soft light, then the ramp's layers; w the half width at its fattest
const trail = (fn, w, k, n = 22, wf = comet) => glow(`<path d="${brush(fn, n, (t) => wf(t) * w * 1.25 + .2)}" fill="${k[2]}"/>`, .8) + [[1, k[1], ` stroke="${k[0]}" stroke-width="1.3"`], [.74, k[2], ''], [.5, k[3], ''], [.28, k[4], '']].map(([q, c, s]) => `<path d="${brush(fn, n, (t) => wf(t) * w * q + .2)}" fill="${c}"${s}/>`).join('');
// a crescent (a slash, a wave blade): an arc of radius r from a0 to a1 about (cx, cy), w its half width in the middle; sq squashes it
const cres = (cx, cy, r, a0, a1, w, k, sq = 1, n = 16) => { const f = spiral(cx, cy, r, r, a0, a1, sq), g = spiral(cx, cy, r + w * .35, r + w * .35, a0 + (a1 - a0) * .06, a1 - (a1 - a0) * .06, sq); return `<path d="${brush(f, n, (t) => leaf(t) * w + .2)}" fill="${k[2]}" stroke="${k[0]}" stroke-width="1.3" stroke-linejoin="round"/><path d="${brush(g, n, (t) => leaf(t) * w * .5 + .1)}" fill="${k[3]}"/><path d="${brush(spiral(cx, cy, r + w * .62, r + w * .62, a0 + (a1 - a0) * .12, a1 - (a1 - a0) * .12, sq), n, (t) => leaf(t) * w * .2 + .1)}" fill="${k[4]}"/>`; };
// pulse rings on the ground: n ellipses growing from (rx, ry) by the step
const rings = (cx, cy, rx, ry, n, c, grow = 1.6, w = 3) => `<g fill="none" stroke="${c}" stroke-linecap="round">${seq(n, (i) => `<ellipse cx="${cx}" cy="${n1(cy + i * ry * .22)}" rx="${n1(rx * Math.pow(grow, i))}" ry="${n1(ry * Math.pow(grow, i))}" stroke-width="${n1(w - i * .6)}" stroke-opacity="${n1(1 - i * .22)}"/>`)}</g>`;
// sparks: embers / motes scattered in a box; diamonds and dots in the given colours
function sparks(seed, n, box, cols, big = 2.2) { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) { const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]), q = .5 + r() * big, c = cols[i % cols.length], o = n1(.55 + r() * .45);
  s += i % 3 ? `<path d="M${P(x - q * .5, y - q * .5)}h${n1(q)}v${n1(q)}h-${n1(q)}z" fill="${c}" fill-opacity="${o}"/>` : `<path d="M${P(x, y - q * 1.5)}L${P(x + q, y)}L${P(x, y + q * 1.5)}L${P(x - q, y)}Z" fill="${c}" fill-opacity="${o}"/>`; } return s; }
// soft light: shapes under the big / the small blur
const glow = (inner, o = 1) => `<g filter="url(#B)" opacity="${o}">${inner}</g>`;
const soft = (inner, o = 1) => `<g filter="url(#b)" opacity="${o}">${inner}</g>`;
const halo = (x, y, r, c, o = .8) => glow(`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`, o);
const flare = (x, y, r, c = '#fff') => star4(x, y, r, c) + `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r * .24)}" fill="${c}"/>`;
// a faceted rock spire standing on (x, base): a lit face, a dark face, a chipped top
const crag = (x, base, h, w, lean, lite, dark) => { const tx = x + lean, ty = base - h, mx = x + lean * .4 + w * .08, l = [x - w / 2, base], a = [tx - w * .16, ty + h * .1], t = [tx, ty], c = [tx + w * .17, ty + h * .16], r = [x + w / 2, base], m = [tx + w * .02, ty + h * .2];
  return `<path d="M${P(...l)}L${P(...a)}L${P(...t)}L${P(...m)}L${P(mx, base)}Z" fill="${lite}"/><path d="M${P(...t)}L${P(...c)}L${P(...r)}L${P(mx, base)}L${P(...m)}Z" fill="${dark}"/><path d="M${P(...a)}L${P(...t)}L${P(...c)}L${P(...m)}Z" fill="#fff" fill-opacity=".28"/><path d="M${P(...l)}L${P(...a)}L${P(...t)}L${P(...c)}L${P(...r)}M${P(...a)}L${P(...m)}L${P(...c)}M${P(...m)}L${P(mx, base)}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`; };
const shard = (x, y, s, a, lite = '#d6ba7c', dark = '#6a5230') => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M-4 3L0-7L1 4Z" fill="${lite}"/><path d="M0-7L5 2L1 4Z" fill="${dark}"/><path d="M-4 3L0-7L5 2L1 4Z" fill="none" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/></g>`;
// one feather: from (0, 0) along +x, len long, wid wide; turned by `a` degrees about (x, y)
const feather = (x, y, a, len, wid, fill, ln) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(a)})"><path d="M0 0C${P(len * .25, -wid)} ${P(len * .8, -wid * .9)} ${P(len, 0)}C${P(len * .82, wid * .55)} ${P(len * .3, wid * .6)} 0 0Z" fill="${fill}" stroke="${ln}" stroke-width=".9" stroke-linejoin="round"/><path d="M${P(len * .08, 0)}L${P(len * .92, 0)}" stroke="${ln}" stroke-opacity=".5" stroke-width=".6"/></g>`;
// a wing raised up and out to the right from its root (three tiers of feathers); mirror it for the left
function wing(fills, ln) { let s = '';
  for (let i = 0; i < 9; i++) { const t = i / 8; s += feather(4 + 50 * t, -2 - 32 * t, 38 - 106 * Math.pow(t, .8), 36 + 36 * t, 12.5, fills[0], ln); }
  for (let i = 0; i < 8; i++) { const t = i / 7; s += feather(4 + 48 * t, -3 - 31 * t, 32 - 92 * Math.pow(t, .8), 22 + 18 * t, 10, fills[1], ln); }
  for (let i = 0; i < 7; i++) { const t = i / 6; s += feather(4 + 46 * t, -5 - 30 * t, 26 - 78 * Math.pow(t, .8), 12 + 9 * t, 7.4, fills[2], ln); }
  return s; }
const wings = (x, y, s, fills, ln) => { const W = wing(fills, ln); return `<g transform="translate(${x + 4} ${y}) scale(${s})">${W}</g><g transform="translate(${x - 4} ${y}) scale(${-s} ${s})">${W}</g>`; };
// a Greek key round a circle: n teeth between radii r0 and r1
const keyRing = (cx, cy, r0, r1, n) => { let d = ''; const st = 360 / n, rm = r0 + (r1 - r0) * .36; for (let i = 0; i < n; i++) { const a = i * st, q = (r, k) => P(cx + r * cos(a + k * st), cy + r * sin(a + k * st)); d += `M${q(r0, 0)}L${q(r1, 0)}L${q(r1, .62)}L${q(rm, .62)}L${q(rm, .28)}`; } return d; };
// a round hoplite shield: gold rim, a face (a gradient id), a key ring, studs, then the emblem in the boss (r * .45)
const shield = (cx, cy, r, face, line, emblem = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#gd)" stroke="${INK}" stroke-width="2.2"/><circle cx="${cx}" cy="${cy}" r="${n1(r * .86)}" fill="url(#${face})" stroke="${line}" stroke-width="1.6"/><path d="${keyRing(cx, cy, r * .66, r * .78, 20)}" fill="none" stroke="${line}" stroke-width="1.7" stroke-linejoin="round"/><circle cx="${cx}" cy="${cy}" r="${n1(r * .59)}" fill="none" stroke="${line}" stroke-width="1.2"/>${seq(12, (i) => `<circle cx="${n1(cx + r * .93 * cos(i * 30 + 15))}" cy="${n1(cy + r * .93 * sin(i * 30 + 15))}" r="${n1(r * .033)}" fill="${G1}" stroke="${G5}" stroke-width=".6"/>`)}${emblem}<path d="${brush(spiral(cx, cy, r * .93, r * .93, 196, 262), 10, (t) => leaf(t) * r * .045)}" fill="#fff" fill-opacity=".7"/><path d="${brush(spiral(cx, cy, r * .76, r * .76, 205, 250), 8, (t) => leaf(t) * r * .028)}" fill="#fff" fill-opacity=".5"/>`;
const boss = (cx, cy, r, face, inner) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${face})" stroke="${INK}" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="url(#gd)" stroke-width="3.4"/>${inner}`;
// spiral arms about a centre (a vortex, a whirl, a flood): arms of the ramp's colours; sq squashes it into the ground's plane
const vortex = (cx, cy, r0, r1, sq, k, arms = 3, turn = 300, w = 8, a0 = 0) => seq(arms * 2, (i) => { const a = a0 + (i % arms) * 360 / arms + (i < arms ? 0 : 24), q = i < arms ? 1 : .45; return `<path d="${brush(spiral(cx, cy, r0, r1, a, a + turn, sq), 20, (t) => leaf(Math.pow(t, .8)) * w * q + .2)}" fill="${i < arms ? k[2] : k[4]}"${i < arms ? ` stroke="${k[0]}" stroke-width="1.2"` : ''}/>`; });
// chain links along a curve
const chain = (fn, n, c, dark, s = 1) => seq(n, (i) => { const t = (i + .5) / n, p = fn(t), a = dirAt(fn, t); return `<ellipse transform="translate(${P(p[0], p[1])}) rotate(${n1(a)})" rx="${n1(7.5 * s)}" ry="${n1(i % 2 ? 2.2 * s : 4.6 * s)}" fill="none" stroke="${INK}" stroke-width="${n1(4.6 * s)}"/><ellipse transform="translate(${P(p[0], p[1])}) rotate(${n1(a)})" rx="${n1(7.5 * s)}" ry="${n1(i % 2 ? 2.2 * s : 4.6 * s)}" fill="none" stroke="${i % 2 ? dark : c}" stroke-width="${n1(2.6 * s)}"/>`; });
// laurel leaves along an arc about (cx, cy)
const laurel = (cx, cy, r, a0, a1, n, c, ln = INK, len = 15) => seq(n, (i) => { const a = a0 + (a1 - a0) * i / (n - 1), x = cx + r * cos(a), y = cy + r * sin(a), d = a + (a1 > a0 ? 90 : -90); return feather(x, y, d - 34, len, len * .3, c, ln) + feather(x, y, d + 34, len * .9, len * .28, c, ln); }) + `<path d="${line(spiral(cx, cy, r, r, a0, a1), 14)}" fill="none" stroke="${c}" stroke-width="1.4"/>`;
// a crescent moon
const moon = (x, y, r, c, a = -30) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 ${-r}A${r} ${r} 0 1 0 0 ${r}A${n1(r * .72)} ${n1(r * .82)} 0 1 1 0 ${-r}Z" fill="${c}" stroke="${INK}" stroke-width="1.3"/>`;
// a dome of light over (cx, cy): the half circle, its meridians and a ground ring
const dome = (cx, cy, r, c, lite, o = .22) => `<path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}Z" fill="${c}" fill-opacity="${o}"/><g fill="none" stroke="${lite}" stroke-linecap="round"><path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}" stroke-width="2.6"/><path d="M${cx} ${cy - r}V${cy}M${cx} ${cy - r}A${n1(r * .5)} ${r} 0 0 0 ${n1(cx - r * .5)} ${cy}M${cx} ${cy - r}A${n1(r * .5)} ${r} 0 0 1 ${n1(cx + r * .5)} ${cy}M${n1(cx - r * .87)} ${n1(cy - r * .5)}Q${cx} ${n1(cy - r * .34)} ${n1(cx + r * .87)} ${n1(cy - r * .5)}" stroke-width="1.1" stroke-opacity=".7"/><ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${n1(r * .16)}" stroke-width="2"/></g>`;
// the picture: the layers in order, then the window's own shade at the rim
const pic = (extraDefs, ...layers) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs>${DEFS}${extraDefs}</defs>${layers.join('')}<rect width="256" height="256" fill="url(#vg)"/></svg>`;
const icon = (el, extraDefs, ...layers) => pic(blade2('hb', ...E[el].bl) + extraDefs, ...layers);

// the bow wave before a lunging point: two arcs across the sword's line (tp its point, rot its turn)
const bow = (tp, rot, c1, c2, r = 60) => { const a = rot - 90, cx = tp[0] - cos(a) * r, cy = tp[1] - sin(a) * r; return `<path d="${brush(spiral(cx, cy, r + 8, r + 8, a - 30, a + 30), 12, (t) => leaf(t) * 3.2)}" fill="${c1}"/><path d="${brush(spiral(cx, cy, r + 17, r + 17, a - 20, a + 20), 10, (t) => leaf(t) * 1.8)}" fill="${c2}" fill-opacity=".8"/>`; };
// speed lines along the sword's line: [x, y, length, opacity]
const streaks = (rot, list, c) => `<g stroke="${c}" stroke-width="1.3" stroke-linecap="round">${list.map(([x, y, l, o]) => `<path d="M${x} ${y}l${n1(l * sin(rot))} ${n1(-l * cos(rot))}" stroke-opacity="${o}"/>`).join('')}</g>`;
// A DASH: the sword (guard at x, y, turned rot, scale s) as the head of a comet trail from `tail`; w the trail's half width
const dash = (k, x, y, rot, s, tail, w, blade = 'hb', bend = .12) => { const tp = tipOf(x, y, rot, s), dx = tp[0] - tail[0], dy = tp[1] - tail[1], T = bez(tail, [tail[0] + dx * .4 - dy * bend, tail[1] + dy * .4 + dx * bend], [tail[0] + dx * .7 - dy * bend * .4, tail[1] + dy * .7 + dx * bend * .4], [tp[0] + sin(rot) * 3, tp[1] - cos(rot) * 3]);
  return { T, tp, back: trail(T, w, k), front: sword(x, y, rot, s, blade, k[4]) + bow(tp, rot, k[4], k[3]) + star4(tp[0], tp[1], 13, '#fff') }; };
// A THRUST: a straight lance of the element from behind the guard out past the point, with n pressure rings on it
const lance = (k, x, y, rot, s, reach, w, n = 3) => { const a = rot - 90, tp = tipOf(x, y, rot, s), end = [tp[0] + cos(a) * reach, tp[1] + sin(a) * reach], st = [x - cos(a) * 26 * s, y - sin(a) * 26 * s], f = seg(st, end);
  return { tp, end, back: trail(f, w, k, 18, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), .45) * (1 - t * .55)), rings: seq(n, (i) => { const p = f(.5 + i * .16), q = 1 - i * .22; return `<ellipse transform="translate(${P(p[0], p[1])}) rotate(${n1(a)})" rx="${n1(3.4 * q)}" ry="${n1(w * 1.5 * q)}" fill="none" stroke="${k[4]}" stroke-width="${n1(2.4 * q)}"/><ellipse transform="translate(${P(p[0], p[1])}) rotate(${n1(a)})" rx="${n1(5 * q)}" ry="${n1(w * 1.9 * q)}" fill="none" stroke="${k[3]}" stroke-opacity=".6" stroke-width="1"/>`; }) + flare(end[0], end[1], 11) }; };
// a tapering horn / fang / root along a curve, in the ramp's layers
const horn = (fn, w, k, p = .7) => [[1, k[1], ` stroke="${k[0]}" stroke-width="1.3"`], [.6, k[2], ''], [.28, k[4], '']].map(([q, c, s]) => `<path d="${brush(fn, 16, (t) => Math.pow(1 - t, p) * w * q + .2)}" fill="${c}"${s}/>`).join('');
// cracks in the ground from a point: jagged lines to the given ends
const cracks = (o, ends, c, w = 2, seed = 3) => `<path d="${ends.map((b, i) => boltLine(boltPts(o, b, seed + i * 7, 4, .12))).join('')}" fill="none" stroke="${INK}" stroke-width="${w + 2}" stroke-linejoin="round" stroke-linecap="round"/><path d="${ends.map((b, i) => boltLine(boltPts(o, b, seed + i * 7, 4, .12))).join('')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
// an impact burst at a point: light, short rays, a ring on the ground
const burst = (x, y, r, c, a0 = 190, a1 = 350) => halo(x, y, r * .7, c, .8) + rays(x, y, r, 9, '#fff', .85, 3, a0, a1, r * .2) + rings(x, y, r * .6, r * .16, 2, '#fff', 1.6, 1.8);

// ------------------------------------------------------------------ the pictures
const ART = {};
Object.assign(ART, {
  // FORKED SKY (lightning, area): the sword raised, three branching arcs called down
  'CP-043': () => {
    const e = E.lightning, O = [128, 36], A = boltPts(O, [54, 200], 11, 6, .1), C = boltPts(O, [202, 198], 29, 6, .1), M = boltPts(O, [128, 112], 5, 4, .08);
    const a1 = boltPts(A[3], [34, 152], 3, 3, .12), a2 = boltPts(A[4], [88, 206], 8, 3, .14), c1 = boltPts(C[3], [222, 150], 6, 3, .12), c2 = boltPts(C[4], [168, 206], 2, 3, .14);
    return icon('lightning', grad('cl', [[0, '#0d0a2a'], [.6, '#211c5e'], [1, '#3d369c']]),
      bk('lightning', { seed: 2, con: [2, 3], box: [8, 64, 248, 176], glows: [[128, 40, 130, .8], [128, 208, 110, .5, '#8a8aff']], rays: [128, 36, .1, 14, '#c9c4ff', 20, 160] }),
      cloud([[14, 26, 26], [56, 30, 24], [98, 34, 20], [158, 34, 20], [200, 30, 24], [242, 26, 26]], 0, 'url(#cl)', '#a9a3ff', 1, 1),
      cloud([[-6, 44, 22], [34, 50, 16], [78, 52, 13], [178, 52, 13], [222, 50, 16], [262, 44, 22]], 0, 'url(#cl)', '#8f88f0', .9, 1),
      halo(128, 38, 24, '#fff', .95),
      ground([[0, 216], [26, 206], [50, 209], [78, 217], [104, 212], [128, 216], [152, 212], [180, 217], [206, 207], [232, 204], [256, 214]], e.gr, e.ed, .7), temple(226, 205, .5, e.gr),
      glow(`<ellipse cx="54" cy="202" rx="28" ry="9" fill="#cfc9ff"/><ellipse cx="202" cy="200" rx="28" ry="9" fill="#cfc9ff"/>`, .9),
      bolts([[A, 6.4], [C, 6.4], [M, 6], [a1, 2.8], [a2, 2.8], [c1, 2.8], [c2, 2.8]], e.k),
      rings(54, 202, 15, 4, 2, '#fff', 1.7, 1.8) + rings(202, 200, 15, 4, 2, '#fff', 1.7, 1.8),
      rays(54, 202, 24, 7, '#fff', .8, 3, 200, 340, 8), rays(202, 200, 24, 7, '#fff', .8, 3, 200, 340, 8),
      glow(`<circle cx="128" cy="112" r="20" fill="#fff"/><path d="M128 116V204" stroke="#a9a3ff" stroke-width="24"/>`, .75),
      sword(128, 206, 0, .95, 'hb', '#b9b4ff'), flare(128, 111, 20),
      sparks(7, 22, [70, 96, 186, 196], ['#fff', '#cfcaff', G2], 1.6));
  },
  // EMBERSTRIDE (fire, mobility): a flame-lunge down a short lane; the sword as the head of a comet of fire
  'CP-022': () => {
    const e = E.fire, T = bez([52, 206], [80, 190], [108, 166], [204, 86]), lay = (k) => brush(T, 26, (t) => comet(t) * 32 * k + .2);
    const lick = (t, side, h, w) => { const p = T(t), a = dirAt(T, t) + 90; return `<path transform="translate(${P(p[0], p[1])}) rotate(${n1(a + 180 + side * 34)}) translate(${n1(side * comet(t) * 32 * .62)} 0)" d="${flameD(0, 0, h, w, side * 7)}"/>`; };
    const streak = (x, y, l, o) => `<path d="M${x} ${y}l${n1(l * .76)} ${n1(-l * .65)}" stroke-opacity="${o}"/>`;
    return icon('fire', grad('fl', [[0, '#ff7a2a'], [1, '#b3201a']]),
      bk('fire', { seed: 4, con: 0, box: [4, 8, 250, 110], glows: [[150, 128, 120, .6], [60, 216, 70, .5, '#ff7a2a']] }),
      ground([[0, 196], [30, 204], [70, 198], [120, 212], [170, 204], [200, 190], [228, 184], [256, 192]], e.hz, '#ff8a3a', .5), temple(218, 188, .6, e.hz),
      ground([[0, 226], [40, 236], [92, 232], [150, 240], [206, 232], [256, 238]], e.gr, e.ed, .7),
      `<g fill="#ffb03a"><ellipse cx="70" cy="238" rx="15" ry="3.4" fill-opacity=".9"/><ellipse cx="118" cy="242" rx="12" ry="2.6" fill-opacity=".6"/><ellipse cx="160" cy="244" rx="9" ry="2" fill-opacity=".4"/></g>`,
      `<g stroke="#ffd9a0" stroke-width="1.3" stroke-linecap="round">${streak(96, 96, 44, .5)}${streak(60, 132, 30, .35)}${streak(150, 200, 50, .5)}${streak(196, 176, 30, .35)}${streak(128, 62, 26, .3)}</g>`,
      glow(`<path d="${lay(1.25)}" fill="#ff5a1f"/>`, .85),
      `<g fill="url(#fl)" stroke="${e.k[0]}" stroke-width="1">${lick(.36, 1, 30, 14)}${lick(.52, 1, 42, 18)}${lick(.68, 1, 48, 20)}${lick(.82, 1, 38, 17)}${lick(.42, -1, 28, 14)}${lick(.6, -1, 40, 18)}${lick(.75, -1, 44, 19)}${lick(.88, -1, 30, 14)}</g>`,
      `<path d="${lay(1)}" fill="${e.k[1]}" stroke="${e.k[0]}" stroke-width="1.3"/><path d="${lay(.76)}" fill="${e.k[2]}"/><path d="${lay(.52)}" fill="${e.k[3]}"/><path d="${lay(.3)}" fill="${e.k[4]}"/>`,
      `<g fill="#ff8a2a">${lick(.46, 1, 24, 11)}${lick(.62, 1, 30, 12)}${lick(.78, 1, 30, 12)}${lick(.54, -1, 24, 11)}${lick(.7, -1, 30, 12)}${lick(.83, -1, 24, 10)}</g>`,
      sword(120, 156, 55, 1.02, 'hb', '#fff3a8'),
      `<path d="${brush(spiral(150, 126, 68, 68, -66, -6), 12, (t) => leaf(t) * 3.2)}" fill="${G1}"/><path d="${brush(spiral(150, 126, 77, 77, -56, -16), 10, (t) => leaf(t) * 1.8)}" fill="#ffd27a" fill-opacity=".8"/>`,
      star4(203, 87, 13, '#fff'), sparks(9, 30, [36, 120, 150, 226], ['#ffe89a', '#ff9a3a', '#fff'], 2.2), sparks(4, 12, [150, 40, 226, 150], ['#ffe89a', '#fff'], 1.6));
  },
  // GAIA'S BASTION (earth, buff): a guard with the sword that raises a shield; the aspis before the planted blade, the crags risen round it
  'CP-035': () => icon('earth', rgrad('sh', [[0, '#f0dca6'], [.6, '#c2a468'], [1, '#7a5e34']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#c8f08a'], [.5, '#5f9a48'], [1, '#234a26']], 'cx=".4" cy=".35" r=".75"') + grad('au', [[0, '#f4ffb0'], [1, '#7fae5a']]),
    bk('earth', { seed: 5, con: 1, box: [6, 8, 250, 96], glows: [[128, 134, 125, .7], [128, 236, 90, .4, '#8fbe5a']], rays: [128, 134, .13, 18, G2] }),
    crag(20, 262, 150, 62, 10, '#7c6640', '#382a18'), crag(236, 262, 150, 62, -10, '#7c6640', '#382a18'), crag(62, 262, 190, 66, 10, '#b89a62', '#544024'), crag(194, 262, 190, 66, -10, '#b89a62', '#544024'), crag(100, 262, 96, 50, 4, '#9c8252', '#463420'), crag(156, 262, 96, 50, -4, '#9c8252', '#463420'),
    halo(128, 136, 58, '#e8f0a0', .6),
    sword(128, 66, 180, 1.36, 'st'),
    shield(128, 138, 52, 'sh', G5, boss(128, 138, 23, 'gm', `<path d="M109 149L120 131L124.5 138L132 124L147 149Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M132 124L128.4 133L133 136.6L135.6 131Z" fill="#fff" fill-opacity=".85"/>`)),
    `<g fill="none" stroke="url(#au)"><circle cx="128" cy="138" r="66" stroke-width="1.6" stroke-opacity=".9"/><circle cx="128" cy="138" r="72" stroke-width=".8" stroke-opacity=".5" stroke-dasharray="3 5"/></g>`,
    seq(6, (i) => star4(128 + 66 * cos(i * 60 - 30), 138 + 66 * sin(i * 60 - 30), 5, '#f4ffb0')),
    shard(50, 90, 1.5, -20) + shard(206, 84, 1.3, 25) + shard(42, 156, 1, 30) + shard(216, 150, 1.1, -30) + shard(88, 52, .9, 10) + shard(172, 60, 1, -14),
    crag(38, 270, 62, 60, -8, '#c8aa6c', '#5a4428'), crag(218, 270, 62, 60, 8, '#c8aa6c', '#5a4428'),
    `<g fill="none" stroke="#9fd06a" stroke-width="1.6" stroke-linecap="round"><path d="M20 238Q26 226 36 220M58 240Q52 230 44 224M198 240Q204 230 212 224M236 238Q230 226 220 220"/></g>`,
    sparks(5, 24, [40, 40, 216, 230], ['#f4ffb0', G2, '#fff'], 1.6)),
  // STYX PASSAGE (water, mobility): a lunge along a short spectral current; the sword through a ring of the dark river, its ghosts behind it
  'CP-010': () => {
    const ring = (r0, r1, a, span, w, c, o = 1) => `<path d="${brush(spiral(128, 122, r0, r1, a, a + span), 18, (t) => leaf(t) * w)}" fill="${c}" fill-opacity="${o}"/>`;
    const wisp = (x, y, h, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="${flameD(0, 0, h, h * .42, h * .2)}" fill="#a8f4ec" fill-opacity=".75"/><circle cx="0" cy="${n1(-h * .2)}" r="${n1(h * .1)}" fill="#fff"/></g>`;
    return icon('water', rgrad('pt', [[0, '#f4fffd'], [.35, '#a8f4ec', .9], [.75, '#2aa8ac', .55], [1, '#0f5560', 0]]),
      bk('water', { seed: 3, con: -1, stars: 14, box: [10, 60, 246, 190], sk: [[0, '#03090d'], [.5, '#07262e'], [1, '#0d4f5a']], glows: [[128, 122, 120, .55]], rays: [128, 122, .1, 16, '#a8f4ec'] }),
      `<path d="M0 0H256V24L240 38L228 20L212 58L198 24L182 32L166 16L152 44L134 18L114 30L98 14L80 50L62 22L44 34L28 16L12 42L0 24Z" fill="#041014" stroke="#3ac8c8" stroke-opacity=".45" stroke-width="1"/>`,
      `<circle cx="128" cy="122" r="66" fill="url(#pt)"/>`,
      glow(`<circle cx="128" cy="122" r="62" fill="none" stroke="#3ac8c8" stroke-width="14"/>`, .8),
      ring(70, 60, 150, 200, 9, '#0f6f78') + ring(66, 58, 330, 190, 9, '#178a92') + ring(64, 60, 200, 160, 6, '#3ac8c8') + ring(62, 58, 20, 150, 6, '#3ac8c8') + ring(60, 56, 250, 120, 3.2, '#c8fff6') + ring(60, 57, 70, 110, 3, '#c8fff6') + ring(74, 70, 290, 80, 2, '#a8f4ec', .8) + ring(75, 72, 110, 70, 2, '#a8f4ec', .8),
      ground([[0, 204], [256, 204]], '#04161b', '', 0), `<ellipse cx="128" cy="226" rx="70" ry="9" fill="#5fe6d8" fill-opacity=".28"/><ellipse cx="128" cy="240" rx="40" ry="4" fill="#a8f4ec" fill-opacity=".25"/>`,
      scrolls(206, '#a8f4ec'),
      wisp(40, 176, 24, -14) + wisp(216, 168, 22, 12) + wisp(58, 96, 16, -30) + wisp(204, 84, 14, 24),
      `<path d="${brush(bez([30, 160], [72, 122], [118, 166], [216, 100]), 20, (t) => comet(t) * 7)}" fill="#a8f4ec" fill-opacity=".55"/>`,
      ghost(46, 145, 76, 1.04, '#5fe6d8', .22) + ghost(70, 139, 76, 1.04, '#a8f4ec', .42),
      sword(94, 133, 76, 1.04, 'hb', '#a8f4ec'),
      `<path d="${brush(bez([32, 128], [80, 166], [128, 96], [208, 104]), 20, (t) => comet(t) * 5)}" fill="#e4fffb" fill-opacity=".75"/>`,
      star4(196, 108, 14, '#fff'), sparks(3, 26, [30, 60, 226, 196], ['#c8fff6', '#fff', '#5fe6d8'], 1.7));
  },
  // AEOLUS' BREATH (wind, buff): the sword raised to the wind, the wind's wings on it
  'CP-040': () => {
    const curl = (x, y, r, dir, w) => `<path d="${brush(spiral(x, y, r, 2, dir > 0 ? 200 : -20, dir > 0 ? 200 + 520 : -20 - 520), 26, (t) => (1 - t) * w + .3)}"/>`;
    return icon('wind', grad('f1', [[0, '#ffffff'], [1, '#aee9dc']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f2', [[0, '#f2fffb'], [1, '#86d6c8']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f3', [[0, G1], [1, G2]], 'x1="0" y1="0" x2="1" y2="0"') + grad('cw', [[0, '#ffffff'], [1, '#9fe0d2']]),
      bk('wind', { seed: 8, con: 0, box: [6, 6, 250, 70], glows: [[128, 76, 120, .75]], rays: [128, 70, .11, 18, '#fff'] }),
      cloud([[-10, 186, 30], [30, 196, 24], [62, 216, 16], [84, 236, 12]], 256, '#2c8a90', '#c8fff0', .55), cloud([[172, 236, 12], [194, 216, 16], [226, 196, 24], [266, 186, 30]], 256, '#2c8a90', '#c8fff0', .55),
      `<g fill="#fff" fill-opacity=".8">${curl(66, 86, 13, -1, 2.6)}${curl(190, 86, 13, 1, 2.6)}</g>`,
      `<path d="${brush(spiral(128, 124, 50, 26, 160, 380, .42), 22, (t) => leaf(t) * 4.6)}" fill="#fff" fill-opacity=".75"/>`,
      glow(`<path d="M128 70V172" stroke="#fff" stroke-width="30"/>`, .7),
      wings(128, 168, 1.1, ['url(#f1)', 'url(#f2)', 'url(#f3)'], '#17505e'),
      sword(128, 168, 0, 1, 'st', '#ffffff'),
      `<path d="${brush(spiral(128, 134, 40, 18, 10, 200, .4), 20, (t) => leaf(t) * 4.6)}" fill="#fff" fill-opacity=".92" stroke="#62c6b8" stroke-width=".8"/><path d="${brush(spiral(128, 98, 27, 11, -10, 190, .4), 18, (t) => leaf(t) * 3.4)}" fill="#fff" fill-opacity=".92" stroke="#62c6b8" stroke-width=".8"/>`,
      cloud([[10, 236, 28], [52, 244, 24], [96, 250, 20], [160, 250, 20], [204, 244, 24], [246, 236, 28]], 256, 'url(#cw)', '#ffffff', .96),
      feather(60, 56, 30, 16, 4, '#fff', '#1f6475') + feather(192, 48, 140, 14, 3.6, '#fff', '#1f6475') + feather(206, 190, 200, 12, 3, '#fff', '#1f6475'),
      star4(128, 68, 15, '#fff'), sparks(8, 22, [34, 36, 222, 206], ['#fff', G1, '#d4fff0'], 1.5));
  },
  // THE LAST FIRE (fire, ULTIMATE): the sword raised to the dawn, a vast dawn wave in six pulses
  'CP-021': () => {
    const e = E.fire, fl = [[2, 150, 30, -10], [30, 118, 30, 14], [58, 100, 26, -12], [84, 66, 22, 10], [104, 44, 16, -6]];
    return icon('fire', blade2('hu', '#ffffff', G1, '#ffc24a', '#e8741c') + rgrad('sn', [[0, '#ffffff'], [.45, '#fff6c8'], [.8, '#ffd45a'], [1, '#ffab2e']]) + grad('pu', [[0, G1], [1, '#ff9a2a']]),
      bk('fire', { seed: 6, con: [0, 1], box: [6, 6, 250, 56], sk: [[0, '#2a0711'], [.26, '#8a1a14'], [.48, '#e2581a'], [.64, '#ffb840'], [.74, '#fff0b0'], [1, '#ffcf5a']], glows: [[128, 166, 150, .9, '#fff3c0']] }),
      rays(128, 166, 230, 26, G1, .19, 3.3, 180, 360, 40),
      cloud([[-4, 120, 20], [26, 126, 15], [50, 132, 9]], 138, '#a8281a', '#ffd27a', .7), cloud([[206, 132, 9], [228, 124, 16], [258, 118, 20]], 138, '#a8281a', '#ffd27a', .7), cloud([[40, 98, 11], [60, 102, 8]], 106, '#c23a1a', '#ffe89a', .6), cloud([[198, 100, 9], [216, 96, 11]], 105, '#c23a1a', '#ffe89a', .6),
      halo(128, 166, 70, '#fff6c8', .9), `<circle cx="128" cy="166" r="62" fill="url(#sn)"/><circle cx="128" cy="166" r="62" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.4"/>`,
      seq(6, (i) => star4(128 + 90 * cos(-150 + i * 24), 166 + 90 * sin(-150 + i * 24), i === 2 || i === 3 ? 7 : 5.5, '#fff')),
      ground([[0, 172], [30, 168], [60, 174], [92, 178], [128, 180], [164, 178], [196, 174], [226, 168], [256, 172]], '#4a0f12', '#ffd27a', .8), temple(44, 170, .62, '#4a0f12'), temple(210, 170, .5, '#4a0f12'),
      `<path d="M0 180H256V256H0Z" fill="url(#pu)" fill-opacity=".35"/>`,
      rings(128, 208, 44, 9, 3, G1, 1.62, 4.4),
      glow(`<ellipse cx="128" cy="208" rx="60" ry="14" fill="#fff"/><path d="M128 78V196" stroke="#fff3a8" stroke-width="30"/>`, .8),
      fire(fl.flatMap(([x, h, w, l]) => [[x, 266, h, w, l], [256 - x, 266, h, w, -l]]), e.k),
      sword(128, 198, 0, 1.2, 'hu', '#fff3a8'), flare(128, 78, 24),
      sparks(6, 40, [20, 60, 236, 240], [G1, '#ffd27a', '#fff'], 2));
  },
});
Object.assign(ART, {
  // CHARGE (neutral, mobility): a lunge with the sword down a short lane; bronze and dust
  'CP-001': () => { const e = E.neutral, k = [G5, G4, G3, G2, G1], d = dash(k, 122, 160, 58, 1, [44, 200], 20, 'st');
    return icon('neutral', '', bk('neutral', { seed: 1, con: 0, glows: [[160, 120, 120, .55]], hz: 192, temple: [70, 190, .5], gr: 224 }),
      cloud([[52, 214, 11], [70, 208, 10], [88, 213, 8], [102, 216, 5]], 215, '#c8a46a', G1, .75),
      streaks(58, [[90, 100, 40, .5], [56, 140, 28, .35], [150, 204, 46, .5], [190, 180, 26, .35], [130, 66, 24, .3]], G1), d.back, d.front,
      laurel(128, 128, 96, 100, 60, 4, G3, INK, 13), sparks(1, 22, [40, 120, 160, 224], [G1, G2, '#fff'], 1.8)); },
  // ECHO'S REFRAIN (neutral, buff): the sword raised, a small rally pulse from the blade (heals, steadies)
  'CP-005': () => { const e = E.neutral, arc = (r, w, o) => `<path d="${brush(spiral(128, 124, r, r, -32, 32), 12, (t) => leaf(t) * w)}${brush(spiral(128, 124, r, r, 148, 212), 12, (t) => leaf(t) * w)}" fill="${G1}" fill-opacity="${o}" stroke="${G4}" stroke-width=".8"/>`;
    return icon('neutral', '', bk('neutral', { seed: 3, con: 4, glows: [[128, 124, 120, .7]], rays: [128, 124, .1, 16, G1], gr: 226 }),
      halo(128, 124, 40, G1, .7), arc(40, 3.2, 1), arc(58, 2.8, .85), arc(76, 2.4, .65),
      laurel(128, 136, 88, 35, 84, 5, G3, INK, 15), laurel(128, 136, 88, 145, 96, 5, G3, INK, 15),
      sword(128, 186, 0, 1.06, 'st', G1), flare(128, 80, 16),
      `<path d="M84 76h4v-4h4v4h4v4h-4v4h-4v-4h-4zM164 92h3v-3h3v3h3v3h-3v3h-3v-3h-3zM96 168h3v-3h3v3h3v3h-3v3h-3v-3h-3zM170 160h4v-4h4v4h4v4h-4v4h-4v-4h-4z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`,
      sparks(5, 18, [50, 50, 206, 200], [G1, '#fff', '#b8f08a'], 1.5)); },
  // HEARTHGUARD (fire, buff): the sword raised in a guard wreathed in embers; the hearth's shield
  'CP-002': () => { const e = E.fire;
    return icon('fire', rgrad('sh', [[0, '#ffd89a'], [.55, '#d2601e'], [1, '#6a1410']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#5a1414'], [1, '#2a0a0e']]),
      bk('fire', { seed: 2, con: 1, glows: [[128, 140, 120, .6]], rays: [128, 138, .1], hz: 204 }),
      fire([[62, 238, 84, 22, -8], [96, 242, 124, 26, 8], [160, 242, 124, 26, -8], [194, 238, 84, 22, 8]], e.k),
      halo(128, 138, 58, '#ffb03a', .7), sword(102, 178, 35, 1.36, 'hb', '#fff3a8'),
      shield(128, 138, 52, 'sh', '#6a1410', boss(128, 138, 23, 'gm', `<path d="${flameD(128, 153, 28, 18, 3)}" fill="${e.k[2]}" stroke="${INK}" stroke-width="1.2"/><path d="${flameD(128, 152, 17, 10, 1)}" fill="${e.k[4]}"/>`)),
      seq(10, (i) => { const a = i * 36 + 10, x = 128 + 68 * cos(a), y = 138 + 68 * sin(a); return `<path d="M${P(x, y - 5)}L${P(x + 3, y)}L${P(x, y + 5)}L${P(x - 3, y)}Z" fill="${i % 2 ? e.k[4] : e.k[3]}" stroke="${e.k[0]}" stroke-width=".7"/>`; }),
      fire([[110, 250, 40, 14, -5], [146, 250, 40, 14, 5]], e.k, 1), sparks(2, 26, [36, 40, 220, 220], [e.k[4], e.k[3], '#fff'], 1.8)); },
  // HOUNDBREAKER (fire, boss): a heavy overhead chop in two hits; the blade comes down between two fangs of flame
  'CP-006': () => { const e = E.fire, tp = tipOf(150, 76, 201, 1.2);
    return icon('fire', '', bk('fire', { seed: 6, con: 2, glows: [[110, 190, 110, .7]], hz: 190, gr: 204 }),
      cracks([108, 206], [[56, 222], [84, 244], [140, 246], [176, 224]], e.k[3], 2.2),
      horn(bez([58, 110], [44, 150], [72, 182], [104, 200]), 15, [e.k[0], e.k[2], e.k[3], G1, '#fff'], .6), horn(bez([196, 126], [192, 162], [158, 188], [114, 202]), 13, [e.k[0], e.k[2], e.k[3], G1, '#fff'], .6),
      streaks(201, [[176, 40, -40, .5], [128, 44, -30, .4], [190, 80, -30, .35]], '#ffd9a0'),
      sword(150, 76, 201, 1.2, 'hb', '#fff3a8'), burst(tp[0], tp[1] + 6, 42, '#ffb03a'),
      fire([[78, 214, 30, 9, -5], [142, 216, 34, 10, 6]], e.k, 1), sparks(6, 26, [50, 110, 190, 220], [e.k[4], e.k[3], '#fff'], 2)); },
  // THREEFOLD ROAR (fire, area): three slashes, three cones of flame from the same facing
  'CP-011': () => { const e = E.fire, cone = (a, q) => `<g transform="rotate(${a} 128 196) translate(128 196) scale(${q}) translate(-128 -196)">${fire([[128, 196, 128, 28, 0], [112, 192, 78, 15, -10], [144, 192, 78, 15, 10]], e.k)}</g>`;
    return icon('fire', '', bk('fire', { seed: 11, con: [0, 1], glows: [[128, 140, 125, .65]], hz: 206, gr: 228 }),
      halo(128, 180, 44, '#ffb03a', .8), cone(-44, .86), cone(44, .86), cone(0, 1),
      `<g fill="none" stroke="${G1}" stroke-linecap="round" stroke-opacity=".9"><path d="${line(spiral(128, 196, 58, 58, -128, -52), 10)}" stroke-width="2.2"/><path d="${line(spiral(128, 196, 84, 84, -122, -58), 10)}" stroke-width="1.6"/></g>`,
      sword(128, 216, 0, .9, 'hb', '#fff3a8'), flare(128, 126, 13), sparks(11, 30, [40, 50, 216, 200], [e.k[4], e.k[3], '#fff'], 2)); },
  // FORGE OF UNMAKING (fire, area): the sword slammed into a molten anvil rune; three fissures erupt
  'CP-017': () => { const e = E.fire;
    return icon('fire', grad('an', [[0, '#5a4048'], [.3, '#2e2026'], [1, '#150c12']]),
      bk('fire', { seed: 17, con: 3, glows: [[128, 170, 120, .7]], gr: 208 }),
      glow(`<path d="M128 214L44 238M128 214V250M128 214L212 238" stroke="#ff6a22" stroke-width="12" fill="none"/>`, .9),
      cracks([128, 212], [[46, 236], [128, 250], [210, 236]], e.k[4], 3, 5), fire([[46, 240, 34, 9, -5], [128, 254, 30, 9, 0], [210, 240, 34, 9, 5]], e.k, 1),
      `<path d="M80 168H168L190 174L168 180H150C146 192 150 200 164 206V214H92V206C106 200 110 192 106 180H80Z" fill="url(#an)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M82 169.5H168L186 174" fill="none" stroke="#ffb03a" stroke-width="1.6"/>`,
      `<circle cx="128" cy="194" r="9" fill="none" stroke="${e.k[4]}" stroke-width="1.8"/><path d="M128 187V201M122 191L134 197M134 191L122 197" stroke="${e.k[4]}" stroke-width="1.4"/>`,
      halo(128, 168, 26, '#ffe89a', .9), sword(128, 60, 180, 1.07, 'hb', '#fff3a8'), rays(128, 168, 56, 11, '#fff', .85, 2.6, 196, 344, 10),
      sparks(17, 34, [60, 80, 196, 170], [e.k[4], e.k[3], '#fff'], 2.2)); },
  // CINDER FAN (fire, area): a swing that throws a fan of three burning crescents
  'CP-023': () => { const e = E.fire;
    return icon('fire', '', bk('fire', { seed: 23, con: 0, glows: [[140, 130, 125, .6]], hz: 204, temple: [206, 200, .5], gr: 226 }),
      glow(`<path d="${brush(spiral(74, 196, 112, 112, -80, -8), 14, (t) => leaf(t) * 30)}" fill="#ff5a1f"/>`, .7),
      cres(74, 196, 138, -72, -16, 11, e.k), cres(74, 196, 110, -76, -12, 9.5, e.k), cres(74, 196, 82, -80, -8, 8, e.k),
      sword(74, 196, 36, .92, 'hb', '#fff3a8'), sparks(23, 30, [80, 60, 220, 200], [e.k[4], e.k[3], '#fff'], 2.2), star4(128, 122, 10, '#fff')); },
  // HELIOS NEEDLE (fire, boss): a focused solar thrust, three hits on one target
  'CP-024': () => { const e = E.fire, L = lance(e.k, 88, 128, 90, .9, 46, 9);
    return icon('fire', rgrad('sn', [[0, '#ffffff'], [.5, '#fff0a8'], [1, '#ffab2e']]),
      bk('fire', { seed: 24, con: 1, glows: [[70, 140, 110, .7, '#ffd27a']], hz: 200, gr: 226 }),
      `<g transform="rotate(-16 128 128)">${rays(64, 128, 70, 16, G1, .5, 5, 0, 360, 30)}${halo(64, 128, 34, '#fff3c0', .9)}<circle cx="64" cy="128" r="27" fill="url(#sn)" stroke="${e.k[0]}" stroke-width="1.4"/>${L.back}${sword(88, 128, 90, .9, 'hb', '#fff3a8')}${L.rings}</g>`,
      sparks(24, 22, [60, 70, 220, 180], [e.k[4], '#fff'], 1.8)); },
  // HESTIA'S MANTLE (fire, buff): a warm flame mantle runs up the sword; the hearth's brazier and its halo
  'CP-025': () => { const e = E.fire, wrap = (y, r, w) => `<path d="${brush(spiral(128, y, r, r * .5, 10, 200, .4), 18, (t) => leaf(t) * w)}" fill="${e.k[4]}" stroke="${e.k[2]}" stroke-width="1"/>`;
    return icon('fire', '', bk('fire', { seed: 25, con: 2, glows: [[128, 120, 120, .65, '#ffb86a']], rays: [128, 70, .09, 16, G1], gr: 226 }),
      halo(128, 130, 44, '#ffb03a', .8), `<path d="${brush(spiral(128, 138, 44, 22, 170, 372, .4), 20, (t) => leaf(t) * 5)}" fill="${e.k[2]}" fill-opacity=".85"/>`,
      fire([[104, 200, 76, 17, -8], [152, 200, 76, 17, 8], [128, 200, 50, 16, 0]], e.k),
      sword(128, 190, 0, 1.08, 'hb', '#fff3a8'), wrap(150, 36, 5), wrap(116, 26, 4), wrap(90, 16, 3),
      `<path d="M86 196H170Q164 226 128 228Q92 226 86 196Z" fill="url(#gd)" stroke="${INK}" stroke-width="2"/><path d="M82 192H174V199H82Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.6"/><path d="M104 226L96 246M152 226L160 246M128 228V244" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="M104 226L96 246M152 226L160 246M128 228V244" stroke="${G3}" stroke-width="3" stroke-linecap="round"/><path d="M96 206Q128 214 160 206" fill="none" stroke="${G5}" stroke-width="1.3"/>`,
      glow(`<ellipse cx="128" cy="66" rx="30" ry="8" fill="none" stroke="${G1}" stroke-width="6"/>`, .9), `<ellipse cx="128" cy="66" rx="30" ry="8" fill="none" stroke="${INK}" stroke-width="5"/><ellipse cx="128" cy="66" rx="30" ry="8" fill="none" stroke="url(#gd)" stroke-width="3"/>`,
      sparks(25, 24, [60, 40, 196, 190], [e.k[4], e.k[3], '#fff'], 1.8)); },
  // ASHEN VORTEX (fire, utility): a spin with the sword makes a fire whirl that draws foes in
  'CP-026': () => { const e = E.fire, lv = [[204, 24], [178, 36], [150, 50], [120, 64], [90, 78]];
    return icon('fire', '', bk('fire', { seed: 26, con: 0, glows: [[128, 150, 120, .6]], hz: 206, gr: 222 }),
      halo(128, 206, 50, '#ff6a22', .8), lv.map(([y, r]) => `<path d="${brush(spiral(128, y, r, r, 190, 350, .3), 14, (t) => leaf(t) * (3 + r * .07))}" fill="${e.k[1]}" stroke="${e.k[0]}" stroke-width="1"/>`).join(''),
      sword(128, 200, 10, 1.02, 'hb', '#fff3a8'),
      lv.map(([y, r], i) => cres(128, y, r, 12 + i * 6, 168 + i * 6, 3.6 + r * .08, e.k, .3)).join(''),
      rings(128, 214, 30, 6, 2, e.k[4], 1.7, 2.2),
      `<g fill="#5a4a4a" stroke="${INK}" stroke-width=".6">${seq(12, (i) => { const r = rnd(i * 13 + 5), x = 34 + r() * 188, y = 70 + r() * 130, s = 2 + r() * 3; return `<path d="M${P(x, y)}l${n1(s)} ${n1(-s * .6)}l${n1(s * .4)} ${n1(s)}l${n1(-s)} ${n1(s * .5)}z"/>`; })}</g>`,
      sparks(26, 28, [40, 50, 216, 210], [e.k[4], e.k[3], '#fff'], 2)); },
});
// drops of water: [x, y, size, lean]
const drops = (list, c, ln) => list.map(([x, y, s, a]) => `<g transform="translate(${x} ${y}) rotate(${a || 0})"><path d="M0 ${-s}C${n1(s * .1)} ${n1(-s * .4)} ${n1(s * .6)} ${n1(s * .1)} ${n1(s * .6)} ${n1(s * .45)}A${n1(s * .6)} ${n1(s * .6)} 0 1 1 ${n1(-s * .6)} ${n1(s * .45)}C${n1(-s * .6)} ${n1(s * .1)} ${n1(-s * .1)} ${n1(-s * .4)} 0 ${-s}Z" fill="${c}" stroke="${ln}" stroke-width="1"/><circle cx="${n1(-s * .2)}" cy="${n1(s * .4)}" r="${n1(s * .16)}" fill="#fff"/></g>`).join('');
// foam: white dots along a curve
const foam = (fn, n, r = 2.4, seed = 1) => { const q = rnd(seed); return `<g fill="#fff" stroke="#0f6f78" stroke-width=".6">${seq(n, (i) => { const p = fn((i + .5) / n); return `<circle cx="${n1(p[0] + (q() - .5) * 5)}" cy="${n1(p[1] + (q() - .5) * 5)}" r="${n1(r * (.6 + q() * .8))}"/>`; })}</g>`; };
Object.assign(ART, {
  // TIDE REVERSAL (water, area): a wide crest of water slashed across the foes, two waves that push them away
  'CP-007': () => { const e = E.water, W = 'M0 256V186C36 170 62 138 96 110C128 84 168 86 184 110C196 130 186 150 168 148C180 140 180 126 170 118C148 104 126 132 122 168C118 200 160 214 256 208V256Z';
    return icon('water', grad('wv', [[0, '#3ac8c8'], [.5, '#127888'], [1, '#062a3a']]) + grad('wb', [[0, '#1c8a98'], [1, '#07303e']]),
      bk('water', { seed: 7, con: 0, glows: [[150, 120, 120, .5]] }), moon(196, 60, 15, '#e4fffb', -30),
      `<g transform="translate(-30 -24) scale(1.25 1)"><path d="${W}" fill="url(#wb)" stroke="${INK}" stroke-width="2"/></g>`,
      `<path d="${W}" fill="url(#wv)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M14 196C50 176 76 146 106 122C130 104 158 100 172 112" fill="none" stroke="#a8f4ec" stroke-width="2.4" stroke-linecap="round"/><path d="M30 222C70 196 90 170 112 150M60 236C86 216 100 200 110 184" fill="none" stroke="#a8f4ec" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`,
      foam(bez([96, 108], [128, 82], [172, 84], [186, 112]), 9, 3.4, 3), foam(bez([186, 112], [198, 134], [184, 152], [166, 148]), 5, 2.6, 5), foam(bez([60, 118], [80, 96], [110, 78], [140, 76]), 6, 2.2, 9),
      sword(196, 206, -56, .98, 'hb', '#a8f4ec'), `<path d="${brush(spiral(150, 170, 74, 74, 178, 262), 14, (t) => leaf(t) * 4)}" fill="#f4fffd" fill-opacity=".9"/>`,
      drops([[206, 96, 6, 20], [222, 128, 5, 30], [150, 60, 5, 0], [112, 58, 4, -10]], '#a8f4ec', '#0f6f78'), sparks(7, 18, [40, 50, 220, 200], ['#fff', '#a8f4ec'], 1.6)); },
  // FLOODBORN MERCY (water, area): a spin with the sword whips a spiralling flood round her, four hits
  'CP-014': () => { const e = E.water;
    return icon('water', '', bk('water', { seed: 14, con: 4, glows: [[128, 134, 125, .6]], rays: [128, 134, .08] }),
      halo(128, 134, 60, '#3ac8c8', .7), vortex(128, 136, 16, 92, .86, e.k, 4, 250, 9, 20),
      foam(spiral(128, 136, 88, 96, 0, 360, .86), 16, 2.4, 2),
      sword(128, 180, 0, .96, 'hb', '#e4fffb'), `<path d="${brush(spiral(128, 150, 30, 14, 10, 200, .4), 16, (t) => leaf(t) * 4)}" fill="#f4fffd" stroke="#3ac8c8" stroke-width=".8"/>`,
      drops([[128, 40, 7, 0], [218, 134, 7, 90], [128, 226, 7, 180], [38, 134, 7, 270]], '#a8f4ec', '#0f6f78'), flare(128, 84, 13), sparks(14, 20, [40, 40, 216, 216], ['#fff', '#a8f4ec'], 1.6)); },
  // RIPTIDE STEP (water, mobility): a lunge riding a ribbon of water off the blade
  'CP-027': () => { const e = E.water, d = dash(e.k, 116, 146, 66, .98, [40, 206], 17, 'hb', -.2);
    return icon('water', '', bk('water', { seed: 27, con: 0, glows: [[160, 120, 120, .5]], sea: 214 }), moon(70, 56, 13, '#e4fffb', 20),
      `<path d="${brush(spiral(58, 186, 26, 4, 60, -330), 22, (t) => (1 - t) * 6 + .4)}" fill="${e.k[2]}" stroke="${e.k[0]}" stroke-width="1.2"/>`,
      streaks(66, [[96, 92, 40, .5], [150, 190, 44, .45], [190, 168, 26, .35]], '#e4fffb'), d.back, foam(d.T, 10, 2.2, 4), d.front,
      drops([[76, 134, 6, -40], [104, 196, 5, -60], [60, 160, 4, -50]], '#a8f4ec', '#0f6f78'), sparks(27, 20, [40, 110, 170, 210], ['#fff', '#a8f4ec'], 1.6)); },
  // AEGEAN BREAKER (water, area): two crescent waves of water slashed from the blade
  'CP-028': () => { const e = E.water;
    return icon('water', '', bk('water', { seed: 28, con: 1, glows: [[110, 130, 125, .5]], sea: 216, temple: [48, 214, .5] }),
      `<g transform="translate(256 0) scale(-1 1)">${glow(`<path d="${brush(spiral(74, 200, 112, 112, -84, -6), 14, (t) => leaf(t) * 28)}" fill="#3ac8c8"/>`, .6)}${cres(74, 200, 136, -74, -14, 13, e.k)}${foam(spiral(74, 200, 147, 147, -70, -18), 9, 2.6, 2)}${cres(74, 200, 98, -80, -8, 11, e.k)}${foam(spiral(74, 200, 107, 107, -74, -14), 7, 2.4, 6)}${sword(74, 200, 38, .92, 'hb', '#a8f4ec')}</g>`,
      drops([[60, 80, 6, -30], [40, 128, 5, -50], [108, 52, 5, -10]], '#a8f4ec', '#0f6f78'), sparks(28, 18, [40, 50, 200, 200], ['#fff', '#a8f4ec'], 1.6)); },
  // NEREID'S THRUST (water, boss): a compressed lance of water from the point, three pressure hits
  'CP-029': () => { const e = E.water, L = lance(e.k, 82, 184, 43, .86, 62, 10), ax = seg([82, 184], L.end), coil = (t) => { const p = ax(t), w = Math.sin(t * Math.PI * 5) * 13 * (1 - t * .5); return [p[0] + w * cos(43), p[1] + w * sin(43)]; };
    return icon('water', '', bk('water', { seed: 29, con: 2, glows: [[150, 110, 120, .55]], sea: 218 }),
      L.back, `<path d="${line(coil, 40)}" fill="none" stroke="${e.k[0]}" stroke-width="5" stroke-linecap="round"/><path d="${line(coil, 40)}" fill="none" stroke="${e.k[4]}" stroke-width="2.6" stroke-linecap="round"/>`,
      sword(82, 184, 43, .86, 'hb', '#a8f4ec'), L.rings,
      drops([[196, 120, 6, 130], [150, 60, 5, -40], [210, 150, 4, 120]], '#a8f4ec', '#0f6f78'), sparks(29, 20, [60, 50, 210, 190], ['#fff', '#a8f4ec'], 1.6)); },
  // SPRING OF ASCLEPIUS (water, buff): the sword raised calls up a spring that heals; his serpent round the blade
  'CP-030': () => { const e = E.water, jet = (m) => { const f = bez([128, 196], [128 + m * 16, 108], [128 + m * 62, 112], [128 + m * 70, 196]); return `<path d="${brush(f, 18, (t) => leaf(t) * 5 + 1.4)}" fill="${e.k[2]}" stroke="${e.k[0]}" stroke-width="1.2"/><path d="${brush(f, 18, (t) => leaf(t) * 2 + .4)}" fill="${e.k[4]}"/>`; };
    const coil = (y, r, w) => `<path d="${brush(spiral(128, y, r, r, 8, 200, .42), 16, (t) => w)}" fill="#7fc86a" stroke="${INK}" stroke-width="1.3"/><path d="${brush(spiral(128, y - 1, r, r, 40, 150, .42), 10, (t) => w * .3)}" fill="#d8f8a0"/>`;
    return icon('water', grad('bs', [[0, '#f4fffd'], [1, '#6ab8c0']]), bk('water', { seed: 30, con: 1, glows: [[128, 120, 120, .6]], rays: [128, 80, .09, 16, '#e4fffb'] }),
      halo(128, 150, 50, '#5fe6d8', .7), jet(-1), jet(1), sword(128, 190, 0, 1.04, 'hb', '#e4fffb'),
      coil(164, 13, 3.4), coil(140, 13, 3.2), coil(116, 12, 3), `<path d="M134 102C146 96 150 86 142 80C136 76 128 80 130 88" fill="none" stroke="${INK}" stroke-width="8.6" stroke-linecap="round"/><path d="M134 102C146 96 150 86 142 80C136 76 128 80 130 88" fill="none" stroke="#7fc86a" stroke-width="6" stroke-linecap="round"/><circle cx="133" cy="84" r="1.5" fill="${INK}"/><path d="M128 90L122 94M128 90L124 86" stroke="#ff6a6a" stroke-width="1.2"/>`,
      `<path d="M80 194H176Q170 222 128 224Q86 222 80 194Z" fill="url(#bs)" stroke="${INK}" stroke-width="2"/><path d="M74 190H182V198H74Z" fill="url(#bs)" stroke="${INK}" stroke-width="1.6"/><path d="M112 224H144L150 238H106Z" fill="url(#bs)" stroke="${INK}" stroke-width="1.6"/><path d="M90 204Q128 214 166 204" fill="none" stroke="#2a9aa2" stroke-width="1.3"/>`,
      drops([[60, 150, 5, 0], [196, 150, 5, 0], [84, 92, 4, 0], [172, 92, 4, 0]], '#a8f4ec', '#0f6f78'),
      `<path d="M52 96h4v-4h4v4h4v4h-4v4h-4v-4h-4zM196 104h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`, sparks(30, 18, [40, 50, 216, 190], ['#fff', '#a8f4ec'], 1.6)); },
  // UNDERTOW WELL (water, utility): the sword spun opens a pool that slows and drags
  'CP-031': () => { const e = E.water;
    return icon('water', rgrad('wl', [[0, '#020a10'], [.5, '#06303c'], [1, '#127080', 0]]), bk('water', { seed: 31, con: 3, glows: [[128, 170, 120, .5]] }),
      ground([[0, 150], [256, 150]], '#06222c', e.ed, .4), `<ellipse cx="128" cy="176" rx="100" ry="46" fill="url(#wl)"/>`,
      vortex(128, 176, 12, 96, .44, e.k, 3, 320, 8, 40), `<ellipse cx="128" cy="176" rx="15" ry="6.6" fill="#020a10" stroke="${e.k[3]}" stroke-width="1.4"/>`,
      foam(spiral(128, 176, 92, 98, 20, 160, .44), 9, 2.4, 3),
      sword(128, 70, 180, 1, 'hb', '#a8f4ec'), rings(128, 172, 20, 7, 2, '#f4fffd', 1.5, 2),
      `<path d="${brush(spiral(128, 108, 30, 16, 170, 372, .4), 16, (t) => leaf(t) * 3.4)}" fill="#f4fffd" fill-opacity=".85"/>`,
      drops([[80, 128, 5, 0], [182, 122, 6, 0], [150, 96, 4, 0]], '#a8f4ec', '#0f6f78'), sparks(31, 18, [40, 60, 216, 210], ['#fff', '#a8f4ec'], 1.6)); },
});
const EK = ['#3e2e1a', '#7c6640', '#b89a62', '#e8d49a', '#fff6d0'], RK = ['#2a1c10', '#5a3e22', '#8a6438', '#c8a070', '#e8d49a'];
Object.assign(ART, {
  // PILGRIM'S CLEAVE (earth, area): the sword swept in a broad arc close to the ground
  'CP-003': () => { const e = E.earth;
    return icon('earth', '', bk('earth', { seed: 3, con: 0, glows: [[128, 160, 125, .6]], hz: 150, temple: [200, 148, .5] }),
      ground([[0, 168], [256, 168]], '#2a1e12', e.ed, .5), cracks([128, 178], [[60, 206], [110, 236], [170, 232], [212, 200]], '#1a120a', 1.4, 9),
      glow(`<path d="${brush(spiral(128, 172, 90, 90, 8, 172, .42), 14, (t) => leaf(t) * 16)}" fill="#f0cf78"/>`, .7),
      cres(128, 172, 88, 4, 176, 12, [EK[0], EK[1], G3, G2, G1], .42),
      sword(86, 150, 112, .96, 'st', G1),
      crag(40, 214, 26, 22, -6, EK[2], EK[0]) + crag(216, 212, 24, 20, 6, EK[2], EK[0]) + crag(128, 238, 22, 24, 0, EK[2], EK[0]),
      shard(60, 150, 1.5, -30) + shard(96, 122, 1.2, 10) + shard(200, 150, 1.4, 30) + shard(160, 118, 1.1, -20) + shard(128, 104, 1, 0),
      cloud([[40, 190, 9], [56, 186, 8], [200, 188, 8], [216, 190, 9]], 190, '#c8aa6c', G1, .6), sparks(3, 22, [40, 90, 216, 220], [G1, G2, '#fff'], 1.7)); },
  // LABYRINTH THREAD (earth, utility): the sword planted, a safe line traced over the ground (the maze and its thread)
  'CP-009': () => { const e = E.earth, wall = (r, gap) => `<ellipse cx="128" cy="170" rx="${r}" ry="${n1(r * .46)}" fill="none" stroke-dasharray="${n1(r * 2.2)} ${gap}" stroke-dashoffset="${r}"/>`, th = bez([134, 96], [200, 110], [70, 150], [190, 206]);
    return icon('earth', '', bk('earth', { seed: 9, con: 1, glows: [[128, 170, 125, .6]], hz: 130 }),
      ground([[0, 136], [256, 136]], '#2e2214', e.ed, .5), `<ellipse cx="128" cy="170" rx="100" ry="46" fill="#4a3820" stroke="${INK}" stroke-width="2"/>`,
      `<g stroke="${INK}" stroke-width="6" stroke-linecap="round">${wall(92, 12)}${wall(72, 11)}${wall(52, 10)}${wall(32, 9)}</g><g stroke="${EK[3]}" stroke-width="3.4" stroke-linecap="round">${wall(92, 12)}${wall(72, 11)}${wall(52, 10)}${wall(32, 9)}</g>`,
      `<path d="M128 170V124M128 170H40M128 216V200" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M128 170V124M128 170H40M128 216V200" stroke="${EK[3]}" stroke-width="3.4" stroke-linecap="round"/>`,
      halo(128, 166, 18, G2, .9), sword(128, 72, 180, .94, 'st', G1),
      `<path d="${line(th, 30)}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="${line(th, 30)}" fill="none" stroke="#ff5a4a" stroke-width="2.6" stroke-linecap="round"/><path d="${line(th, 30)}" fill="none" stroke="#ffd0b0" stroke-width=".8" stroke-linecap="round"/>`,
      `<circle cx="194" cy="210" r="12" fill="#e2483a" stroke="${INK}" stroke-width="1.8"/><path d="M184 206Q194 198 204 208M183 212Q194 204 205 214M188 202Q198 210 200 220M190 220Q186 210 196 199" fill="none" stroke="#ffb0a0" stroke-width="1.2"/>`,
      sparks(9, 18, [50, 60, 206, 200], [G1, G2, '#fff'], 1.5)); },
  // SENTINEL'S LESSON (earth, buff): the sword held in an angular guard; a block, then the answer
  'CP-015': () => { const e = E.earth, tp = tipOf(92, 184, 40, 1.16);
    return icon('earth', grad('pl', [[0, '#e8d49a'], [.5, '#b89a62'], [1, '#6a5230']]) + grad('pd', [[0, '#a08656'], [1, '#463420']]),
      bk('earth', { seed: 15, con: 4, glows: [[128, 130, 125, .6]], rays: [128, 130, .1, 16, G2], gr: 222 }),
      column(46, 218, 96, 18, EK[2], EK[1]), column(210, 218, 96, 18, EK[2], EK[1]),
      halo(128, 132, 56, '#f0cf78', .6),
      `<path d="M128 62L180 86V150L128 200L76 150V86Z" fill="url(#gd)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M128 72L172 92V146L128 188Z" fill="url(#pd)"/><path d="M128 72L84 92V146L128 188Z" fill="url(#pl)"/><path d="M128 72L172 92V146L128 188L84 146V92Z" fill="none" stroke="${G5}" stroke-width="1.5" stroke-linejoin="round"/><path d="M128 72V188" stroke="${G5}" stroke-width="1.2"/>`,
      `<path d="M108 158L128 100L148 158" fill="none" stroke="${INK}" stroke-width="10" stroke-linejoin="miter"/><path d="M108 158L128 100L148 158" fill="none" stroke="url(#gd)" stroke-width="6" stroke-linejoin="miter"/>`,
      sword(92, 184, 40, 1.16, 'st', ''), burst(150, 116, 30, G1, 0, 360), flare(150, 116, 14),
      sparks(15, 20, [50, 50, 206, 210], [G1, G2, '#fff'], 1.6)); },
  // WAR WITHOUT WITNESS (earth, area): the sword raised calls a short-lived bronze phalanx that advances and strikes three times
  'CP-019': () => { const e = E.earth, sp = (x, y, l) => `<path d="M${x} ${y}l${n1(l * .34)} ${n1(-l * .94)}" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/><path d="M${x} ${y}l${n1(l * .34)} ${n1(-l * .94)}" stroke="${G4}" stroke-width="2.4" stroke-linecap="round"/><path transform="translate(${n1(x + l * .34)} ${n1(y - l * .94)}) rotate(20)" d="M0-16L5-2L0 2L-5-2Z" fill="url(#st)" stroke="${INK}" stroke-width="1.3"/>`;
    const lam = (x, y, s) => `<path d="M${x - 8 * s} ${y + 10 * s}L${x} ${y - 11 * s}L${x + 8 * s} ${y + 10 * s}" fill="none" stroke="${INK}" stroke-width="${6.4 * s}"/><path d="M${x - 8 * s} ${y + 10 * s}L${x} ${y - 11 * s}L${x + 8 * s} ${y + 10 * s}" fill="none" stroke="url(#gd)" stroke-width="${3.6 * s}"/>`;
    return icon('earth', rgrad('sh', [[0, '#f0c890'], [.6, '#b87a3a'], [1, '#6a3c1a']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#7a2a1e'], [1, '#3a100c']]),
      bk('earth', { seed: 19, con: [0, 1], glows: [[128, 120, 125, .65]], rays: [128, 60, .12, 16, G2], gr: 214 }),
      sp(58, 190, 104) + sp(92, 190, 116) + sp(150, 190, 116) + sp(184, 190, 104), halo(128, 70, 30, G1, .8), sword(128, 150, 0, .98, 'st', G1), flare(128, 54, 14),
      shield(70, 172, 30, 'sh', '#6a3c1a', boss(70, 172, 13, 'gm', lam(70, 172, .6))), shield(186, 172, 30, 'sh', '#6a3c1a', boss(186, 172, 13, 'gm', lam(186, 172, .6))), shield(128, 182, 36, 'sh', '#6a3c1a', boss(128, 182, 16, 'gm', lam(128, 182, .75))),
      cloud([[44, 216, 9], [62, 212, 8], [196, 212, 8], [214, 216, 9]], 216, '#c8aa6c', G1, .6), sparks(19, 20, [40, 40, 216, 140], [G1, G2, '#fff'], 1.6)); },
  // FAULTSTEP (earth, mobility): a burst forward, sword first, on a stone ridge that erupts under her
  'CP-032': () => { const e = E.earth, d = dash(EK, 108, 128, 53, .96, [44, 180], 15, 'st');
    return icon('earth', '', bk('earth', { seed: 32, con: 0, glows: [[150, 110, 120, .55]], hz: 204 }),
      streaks(53, [[84, 70, 40, .5], [40, 112, 28, .35], [190, 150, 30, .4]], G1),
      crag(50, 262, 46, 34, 8, EK[1], EK[0]) + crag(84, 262, 66, 40, 12, EK[2], EK[0]) + crag(122, 262, 88, 44, 16, EK[2], '#544024') + crag(162, 262, 112, 46, 20, EK[3], '#544024') + crag(200, 262, 80, 38, 14, EK[2], EK[0]),
      d.back, d.front, shard(70, 190, 1.4, -30) + shard(116, 168, 1.2, 20) + shard(206, 150, 1.3, 40) + shard(150, 190, 1, 0),
      cloud([[36, 236, 10], [58, 232, 9], [220, 232, 9]], 236, '#c8aa6c', G1, .5), sparks(32, 20, [40, 60, 216, 200], [G1, G2, '#fff'], 1.6)); },
  // TITAN'S QUARRY (earth, area): the sword driven into the floor erupts three rows of stone
  'CP-033': () => { const e = E.earth, row = (m) => crag(128 + m * 34, 204, 34, 24, m * 8, EK[2], EK[0]) + crag(128 + m * 60, 222, 54, 32, m * 13, EK[2], '#544024') + crag(128 + m * 88, 242, 76, 40, m * 16, EK[3], '#544024');
    return icon('earth', '', bk('earth', { seed: 33, con: 1, glows: [[128, 170, 125, .65]], hz: 160 }),
      ground([[0, 176], [256, 176]], '#2a1e12', e.ed, .5), cracks([128, 190], [[70, 200], [128, 240], [186, 200], [40, 186], [216, 186]], '#f0cf78', 1.6, 4),
      row(-1), row(1), sword(128, 92, 180, .98, 'st', G1), burst(128, 190, 40, '#f0cf78'),
      crag(128, 232, 34, 28, 0, EK[3], EK[1]) + crag(128, 262, 46, 38, 0, EK[3], '#544024'),
      shard(84, 130, 1.4, -20) + shard(172, 124, 1.3, 25) + shard(60, 160, 1, 30) + shard(198, 158, 1.1, -30), sparks(33, 22, [50, 70, 206, 200], [G1, G2, '#fff'], 1.7)); },
  // ATLAS STRIKE (earth, boss): one heavy blow with the weight of the ground, then two short shocks
  'CP-034': () => { const e = E.earth;
    return icon('earth', rgrad('gl', [[0, '#e8d49a'], [.55, '#8a7248'], [1, '#3a2a18']], 'cx=".36" cy=".3" r=".85"'), bk('earth', { seed: 34, con: 3, glows: [[128, 170, 125, .65]], gr: 226 }),
      cres(128, 186, 62, 150, 210, 7, [EK[0], EK[1], G3, G2, G1]) + cres(128, 186, 62, -30, 30, 7, [EK[0], EK[1], G3, G2, G1]) + cres(128, 186, 84, 156, 204, 5, [EK[0], EK[1], G3, G2, G1]) + cres(128, 186, 84, -24, 24, 5, [EK[0], EK[1], G3, G2, G1]),
      halo(128, 186, 44, '#f0cf78', .7), `<circle cx="128" cy="188" r="38" fill="url(#gl)" stroke="${INK}" stroke-width="2.2"/><g fill="none" stroke="${G3}" stroke-width="1.3"><ellipse cx="128" cy="188" rx="38" ry="13"/><ellipse cx="128" cy="188" rx="15" ry="38"/><path d="M92 176Q128 190 164 176M96 206Q128 218 160 206"/></g>`,
      cracks([128, 152], [[110, 190], [128, 224], [150, 196]], G1, 1.8, 2),
      sword(128, 50, 180, 1.04, 'st', G1), burst(128, 152, 34, G1),
      shard(84, 140, 1.5, -30) + shard(172, 138, 1.4, 30) + shard(70, 196, 1.1, 20) + shard(190, 200, 1.2, -20), sparks(34, 22, [50, 60, 206, 220], [G1, G2, '#fff'], 1.7)); },
  // ROOT OF OLYMPUS (earth, utility): the sword planted, roots rise round it and hold
  'CP-036': () => { const e = E.earth, lf = (x, y, a) => feather(x, y, a, 15, 4.6, '#8fbe5a', '#234a26');
    return icon('earth', '', bk('earth', { seed: 36, con: 2, glows: [[128, 150, 125, .55], [128, 220, 90, .4, '#8fbe5a']], gr: 220 }),
      horn(bez([58, 232], [40, 170], [96, 168], [80, 108]), 9, RK), horn(bez([198, 232], [216, 170], [160, 168], [176, 108]), 9, RK),
      sword(128, 84, 180, .94, 'st', '#d8f8a0'),
      horn(bez([92, 236], [80, 190], [150, 186], [140, 138]), 8, RK), horn(bez([164, 236], [176, 196], [108, 176], [118, 128]), 7, RK), horn(bez([128, 240], [120, 210], [136, 200], [128, 180]), 6, RK),
      lf(80, 108, -120) + lf(80, 108, -40) + lf(176, 108, -60) + lf(176, 108, -140) + lf(140, 138, -20) + lf(118, 128, -160) + lf(62, 160, 200) + lf(194, 160, -20),
      `<g fill="#2a3a1a" stroke="${INK}" stroke-width=".8"><ellipse cx="72" cy="124" rx="3" ry="4.4"/><ellipse cx="184" cy="124" rx="3" ry="4.4"/></g>`,
      rings(128, 230, 40, 7, 2, '#b8f08a', 1.6, 2), sparks(36, 20, [50, 60, 206, 220], ['#d8f8a0', G2, '#fff'], 1.6)); },
});
const IK = ['#17505e', '#5aa8c0', '#bfeaf4', '#eafcff', '#ffffff'];
// a wind curl: a spiral ribbon ending in its eye
const curl = (x, y, r, dir, w, c = '#fff', o = .85) => `<path d="${brush(spiral(x, y, r, 2, dir > 0 ? 200 : -20, dir > 0 ? 720 : -540), 24, (t) => (1 - t) * w + .3)}" fill="${c}" fill-opacity="${o}"/>`;
Object.assign(ART, {
  // KAMPE'S STING (wind, boss): one focused strike that marks its target (her scorpion's tail over the mark)
  'CP-004': () => { const e = E.wind, tail = bez([44, 168], [26, 84], [108, 34], [150, 76]), mk = [150, 124];
    return icon('wind', '', bk('wind', { seed: 4, con: 3, glows: [[150, 124, 110, .6]], hz: 210 }),
      seq(7, (i) => { const p = tail(i / 7.4), r = 12 - i * .9; return `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${n1(r)}" fill="#2c6a58" stroke="${INK}" stroke-width="1.6"/><path d="M${P(p[0] - r * .6, p[1] - r * .4)}A${n1(r)} ${n1(r)} 0 0 1 ${P(p[0] + r * .3, p[1] - r * .8)}" fill="none" stroke="#9fe0b0" stroke-width="1.4" stroke-linecap="round"/>`; }),
      horn(bez([146, 68], [168, 64], [172, 92], [156, 108]), 6.5, [INK, '#7a1a2a', '#e2483a', '#ffb0a0', '#fff']),
      halo(mk[0], mk[1], 30, '#fff', .7), `<g fill="none" stroke="${INK}" stroke-width="5"><circle cx="150" cy="124" r="30"/><circle cx="150" cy="124" r="17"/><path d="M150 84V98M150 150V164M110 124H124M176 124H190"/></g><g fill="none" stroke="url(#gd)" stroke-width="2.6"><circle cx="150" cy="124" r="30"/><circle cx="150" cy="124" r="17"/><path d="M150 84V98M150 150V164M110 124H124M176 124H190"/></g>`,
      sword(74, 190, 49, 1, 'hb', '#fff'), `<path d="M150 116L156 124L150 132L144 124Z" fill="#e2483a" stroke="${INK}" stroke-width="1.2"/>`,
      curl(204, 190, 12, 1, 2.4) + curl(40, 60, 9, -1, 2), sparks(4, 20, [60, 50, 216, 200], ['#fff', '#d4fff0', G2], 1.6)); },
  // OATH OF THE FURIES (wind, boss): a strike, then three spectral oath ribbons round the target
  'CP-012': () => { const e = E.wind, rb = (a) => { const f = spiral(132, 122, 78, 34, a, a + 215, .9); const p = f(0); return `<path d="${brush(f, 22, (t) => leaf(Math.pow(t, .7)) * 7 + .3)}" fill="${e.k[3]}" stroke="${e.k[0]}" stroke-width="1.3"/><path d="${brush(f, 22, (t) => leaf(Math.pow(t, .7)) * 2.4 + .1)}" fill="#e2483a" fill-opacity=".85"/>`; };
    return icon('wind', rgrad('ob', [[0, '#ffffff'], [.5, '#d4fff0'], [1, '#2c8a90']]), bk('wind', { seed: 12, con: 0, glows: [[132, 122, 115, .6]], rays: [132, 122, .08] }),
      rb(20), rb(140), halo(132, 122, 26, '#fff', .9), `<circle cx="132" cy="122" r="17" fill="url(#ob)" stroke="${INK}" stroke-width="1.8"/>`,
      sword(78, 184, 41, 1.02, 'hb', '#fff'), rb(260),
      seq(3, (i) => { const p = spiral(132, 122, 78, 34, 20 + i * 120, 235 + i * 120, .9)(0); return star4(p[0], p[1], 8, '#fff'); }),
      feather(206, 66, -30, 15, 4, '#fff', '#17505e') + feather(48, 96, 200, 13, 3.6, '#fff', '#17505e'), sparks(12, 20, [50, 50, 216, 206], ['#fff', '#d4fff0', '#ffb0a0'], 1.6)); },
  // HERMES' RELAY (wind, mobility): two lunges between two safe points, one hit a leg
  'CP-016': () => { const e = E.wind, A = [64, 200], B = [192, 172], d = dash(e.k, 148, 132, -48, .9, B, 15, 'hb', .1);
    return icon('wind', grad('f1', [[0, '#ffffff'], [1, '#aee9dc']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f3', [[0, G1], [1, G2]], 'x1="0" y1="0" x2="1" y2="0"'),
      bk('wind', { seed: 16, con: 1, glows: [[128, 120, 120, .6]], hz: 216 }),
      rings(A[0], A[1], 13, 4, 2, '#fff', 1.6, 2.2) + rings(B[0], B[1] + 4, 13, 4, 2, '#fff', 1.6, 2.2) + star4(A[0], A[1] - 2, 7, G2) + star4(B[0], B[1] + 2, 7, G2),
      trail(bez(A, [100, 206], [150, 196], B), 11, e.k, 16, (t) => leaf(t) * .9 + .1), d.back,
      wings(148, 134, .4, ['url(#f1)', 'url(#f1)', 'url(#f3)'], '#17505e'), d.front,
      curl(214, 80, 11, 1, 2.2) + curl(52, 110, 9, -1, 2), `<path d="M62 214h4v12h-4zM194 190h4v12h-4zM201 190h4v12h-4z" fill="${G1}" stroke="${INK}" stroke-width=".8"/>`,
      sparks(16, 20, [50, 50, 216, 200], ['#fff', '#d4fff0', G2], 1.6)); },
  // BROKEN CHAIN (wind, boss): a rising blow that splits the chain, then two wing-shaped cuts
  'CP-020': () => { const e = E.wind, L = bez([34, 118], [60, 150], [94, 154], [112, 144]), R = bez([222, 118], [196, 150], [162, 154], [144, 144]);
    return icon('wind', '', bk('wind', { seed: 20, con: 4, glows: [[128, 140, 120, .65]], rays: [128, 140, .09], hz: 220 }),
      cres(128, 168, 84, 196, 254, 10, e.k) + cres(128, 168, 84, -74, -16, 10, e.k) + cres(128, 168, 60, 190, 244, 7, e.k) + cres(128, 168, 60, -64, -10, 7, e.k),
      chain(L, 5, '#c8ccd8', '#7a8098', 1.15), chain(R, 5, '#c8ccd8', '#7a8098', 1.15),
      halo(128, 142, 26, '#fff', .9), sword(128, 204, 0, 1.12, 'hb', '#fff'), rays(128, 142, 40, 12, '#fff', .9, 3, 0, 360, 12),
      `<g fill="none" stroke-linecap="round"><path d="M106 110a8 5 -30 0 1 12 -8M150 116a8 5 30 0 0 -10 -10" stroke="${INK}" stroke-width="5.5"/><path d="M106 110a8 5 -30 0 1 12 -8M150 116a8 5 30 0 0 -10 -10" stroke="#c8ccd8" stroke-width="3"/></g>`,
      flare(128, 90, 13), sparks(20, 22, [50, 50, 206, 200], ['#fff', '#d4fff0', G2], 1.7)); },
  // ZEPHYR BLINK (wind, mobility): vanish into wind with a lunge, reappear ahead
  'CP-037': () => { const e = E.wind, d = dash(e.k, 146, 124, 62, .84, [104, 150], 12, 'hb');
    return icon('wind', '', bk('wind', { seed: 37, con: 0, glows: [[160, 110, 115, .6]], hz: 214 }),
      `<g stroke-dasharray="3 4">${ghost(58, 174, 62, .84, '#d4fff0', .22, '#ffffff')}</g>`, ghost(76, 164, 62, .84, '#d4fff0', .12),
      `<g fill="#fff" fill-opacity=".8">${[[70, 150, 150, 126], [84, 176, 160, 150], [60, 128, 130, 104]].map(([a, b, c, d2]) => `<path d="${brush(bez([a, b], [a + 30, b - 26], [c - 30, d2 + 22], [c, d2]), 14, (t) => leaf(t) * 2.6)}"/>`).join('')}</g>`,
      curl(92, 196, 14, -1, 2.8) + curl(56, 96, 11, 1, 2.2) + curl(120, 84, 8, -1, 1.8),
      streaks(62, [[110, 70, 40, .5], [150, 186, 40, .45]], '#fff'), d.back, d.front,
      feather(96, 132, 20, 14, 3.6, '#fff', '#17505e') + feather(196, 160, 150, 12, 3, '#fff', '#17505e'), sparks(37, 22, [40, 60, 200, 200], ['#fff', '#d4fff0'], 1.6)); },
  // BOREAS CRESCENT (wind, area): three sweeping blades of the north wind
  'CP-038': () => { const e = E.wind, fl = (x, y, r) => `<path d="M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}M${n1(x - r * .7)} ${n1(y - r * .7)}L${n1(x + r * .7)} ${n1(y + r * .7)}M${n1(x - r * .7)} ${n1(y + r * .7)}L${n1(x + r * .7)} ${n1(y - r * .7)}" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`;
    return icon('wind', '', bk('wind', { seed: 38, con: 1, sk: [[0, '#0a1630'], [.45, '#1c4a78'], [.8, '#6ab4d8'], [1, '#e4f8ff']], glows: [[140, 128, 120, .6]], hz: 214, temple: [208, 210, .5] }),
      glow(`<path d="${brush(spiral(40, 132, 110, 110, -40, 40), 12, (t) => leaf(t) * 34)}" fill="#bfeaf4"/>`, .6),
      cres(30, 132, 172, -24, 24, 9, IK), cres(26, 132, 136, -32, 32, 11, IK), cres(22, 132, 98, -40, 40, 12, IK),
      sword(58, 204, 28, .9, 'hb', '#fff'), fl(84, 70, 6) + fl(196, 60, 5) + fl(176, 190, 6) + fl(118, 204, 4) + fl(214, 150, 4),
      sparks(38, 22, [50, 50, 216, 206], ['#fff', '#eafcff'], 1.6)); },
  // ANEMOI'S LUNGE (wind, boss): a compressed lance of air from the point, three pressure hits
  'CP-039': () => { const e = E.wind, L = lance(e.k, 176, 186, -45, .86, 58, 11);
    return icon('wind', '', bk('wind', { seed: 39, con: 1, glows: [[110, 110, 120, .6]], hz: 216 }),
      cloud([[196, 120, 14], [216, 116, 12]], 122, '#2c8a90', '#d4fff0', .55), cloud([[40, 176, 13], [60, 172, 11]], 178, '#2c8a90', '#d4fff0', .55),
      streaks(-45, [[200, 120, 44, .5], [150, 204, 40, .45], [110, 190, 26, .35]], '#fff'), L.back, sword(176, 186, -45, .86, 'hb', '#fff'), L.rings,
      curl(60, 120, 11, 1, 2.2) + curl(120, 50, 9, -1, 2), sparks(39, 20, [50, 50, 206, 200], ['#fff', '#d4fff0'], 1.6)); },
  // CYCLONE OF THE ISLES (wind, utility): the sword spun raises a cyclone that draws foes in
  'CP-041': () => { const e = E.wind, lv = [[202, 16, 0], [180, 26, 5], [156, 38, -4], [130, 52, 6], [104, 66, -3], [80, 80, 2]];
    return icon('wind', grad('cw', [[0, '#ffffff'], [1, '#9fe0d2']]), bk('wind', { seed: 41, con: -1, stars: 10, glows: [[128, 120, 120, .55]], sea: 212 }),
      `<path d="M0 213V206L20 203L44 199L62 207L78 213ZM184 213L204 202L228 198L256 205V213Z" fill="${e.hz}" stroke="${e.ed}" stroke-opacity=".5"/>` + temple(40, 201, .42, e.hz),
      lv.map(([y, r, x]) => `<path d="${brush(spiral(128 + x, y, r, r, 190, 350, .3), 14, (t) => leaf(t) * (3 + r * .06))}" fill="${e.k[1]}" stroke="${e.k[0]}" stroke-width="1"/>`).join(''),
      sword(128, 198, 0, 1, 'hb', '#fff'),
      lv.map(([y, r, x], i) => cres(128 + x, y, r, 10 + i * 5, 170 + i * 5, 3.4 + r * .07, e.k, .3)).join(''),
      cloud([[62, 66, 16], [90, 58, 20], [128, 54, 22], [166, 58, 20], [194, 66, 16]], 62, 'url(#cw)', '#fff', .95),
      rings(128, 212, 26, 5, 2, '#fff', 1.7, 2), sparks(41, 22, [40, 80, 216, 206], ['#fff', '#d4fff0'], 1.6)); },
});
Object.assign(ART, {
  // THUNDERSTEP (lightning, mobility): a blink with a lunge along a path of lightning
  'CP-042': () => { const e = E.lightning, g = [116, 152], tp = tipOf(116, 152, 42, .96), B = boltPts([50, 208], [124, 142], 4, 5, .16);
    return icon('lightning', '', bk('lightning', { seed: 42, con: 0, glows: [[150, 120, 120, .6]], hz: 216 }),
      rings(50, 210, 15, 4, 2, '#fff', 1.7, 2), bolts([[B, 10], [boltPts(B[2], [40, 150], 6, 3, .16), 3], [boltPts(B[3], [136, 204], 9, 3, .16), 3]], e.k),
      streaks(42, [[90, 80, 40, .5], [160, 196, 40, .45], [196, 170, 24, .35]], '#fff'),
      sword(116, 152, 42, .96, 'hb', '#b9b4ff'), bow(tp, 42, '#fff', e.k[3]), flare(tp[0], tp[1], 13),
      bolts([[boltPts(tp, [206, 110], 2, 3, .18), 2.4], [boltPts(tp, [150, 56], 8, 3, .18), 2.4]], e.k), sparks(42, 22, [40, 60, 216, 210], ['#fff', '#cfcaff', G2], 1.6)); },
  // KERAUNOS PIN (lightning, boss): the sword thrust into one target, pinned by three controlled strikes
  'CP-044': () => { const e = E.lightning;
    return icon('lightning', grad('cl', [[0, '#0d0a2a'], [.6, '#211c5e'], [1, '#3d369c']]), bk('lightning', { seed: 44, con: [2, 3], box: [8, 60, 248, 150], glows: [[128, 176, 120, .65]], gr: 186 }),
      cloud([[30, 30, 24], [70, 24, 26], [128, 20, 28], [186, 24, 26], [226, 30, 24]], 0, 'url(#cl)', '#a9a3ff', 1, 1),
      `<g fill="none" stroke="${INK}" stroke-width="5"><ellipse cx="128" cy="184" rx="44" ry="11"/><path d="M128 166V172M128 196V203M74 184H88M168 184H182"/></g><g fill="none" stroke="url(#gd)" stroke-width="2.6"><ellipse cx="128" cy="184" rx="44" ry="11"/><path d="M128 166V172M128 196V203M74 184H88M168 184H182"/></g>`,
      bolts([[boltPts([128, 26], [128, 70], 3, 3, .1), 5], [boltPts([62, 44], [96, 184], 5, 5, .11), 6], [boltPts([194, 44], [160, 184], 7, 5, .11), 6]], e.k),
      sword(128, 80, 180, 1.02, 'hb', '#b9b4ff'), burst(128, 182, 36, '#cfcaff'), rings(96, 186, 9, 3, 2, '#fff', 1.6, 1.6) + rings(160, 186, 9, 3, 2, '#fff', 1.6, 1.6),
      sparks(44, 22, [50, 70, 206, 210], ['#fff', '#cfcaff', G2], 1.6)); },
  // STORMHEART (lightning, buff): the sword charged with the storm; its heart of lightning
  'CP-045': () => { const e = E.lightning;
    return icon('lightning', rgrad('ob', [[0, '#ffffff'], [.4, '#dcd8ff'], [.8, '#6a5ff0'], [1, '#2a2480']]) + grad('cl', [[0, '#3d369c'], [1, '#141040']]),
      bk('lightning', { seed: 45, con: -1, stars: 12, glows: [[128, 128, 125, .7]], rays: [128, 128, .08] }),
      seq(16, (i) => { const a = i * 22.5, r = 16 + (i % 3) * 3; return `<circle cx="${n1(128 + 84 * cos(a))}" cy="${n1(128 + 84 * sin(a))}" r="${r}" fill="url(#cl)" stroke="${INK}" stroke-width="1.2"/>`; }),
      seq(12, (i) => { const a = i * 30 + 8, r = 12; return `<path d="M${P(128 + 74 * cos(a - 8), 128 + 74 * sin(a - 8))}A${r} ${r} 0 0 1 ${P(128 + 74 * cos(a + 8), 128 + 74 * sin(a + 8))}" fill="none" stroke="#a9a3ff" stroke-width="1.4" stroke-linecap="round"/>`; }),
      halo(128, 128, 44, '#b9b4ff', .9),
      bolts(Array.from({ length: 8 }, (_, i) => [boltPts([128 + 20 * cos(i * 45 + 20), 128 + 20 * sin(i * 45 + 20)], [128 + 66 * cos(i * 45 + 20), 128 + 66 * sin(i * 45 + 20)], i * 5 + 1, 3, .2), 3]), e.k),
      `<circle cx="128" cy="128" r="27" fill="url(#ob)" stroke="${INK}" stroke-width="1.8"/><circle cx="128" cy="128" r="27" fill="none" stroke="#cfcaff" stroke-width="1.2"/>`,
      sword(128, 190, 0, 1.08, 'hb', '#fff'), flare(128, 82, 15), sparks(45, 20, [50, 50, 206, 206], ['#fff', '#cfcaff', G2], 1.6)); },
  // IONIAN STORM CAGE (lightning, utility): the sword raised builds an electric cage
  'CP-046': () => { const e = E.lightning, top = [128, 62], foot = [[52, 196], [84, 207], [128, 211], [172, 207], [204, 196]];
    return icon('lightning', '', bk('lightning', { seed: 46, con: [2, 3], box: [8, 20, 248, 120], glows: [[128, 140, 125, .65]], gr: 214 }),
      `<path d="M50 196A78 134 0 0 1 206 196Z" fill="#8a8aff" fill-opacity=".16"/>`,
      bolts([[boltPts(top, [90, 186], 3, 5, .07), 3], [boltPts(top, [166, 186], 4, 5, .07), 3]], e.k),
      halo(128, 150, 30, '#b9b4ff', .7), sword(128, 204, 0, .94, 'hb', '#b9b4ff'),
      bolts(foot.map((f, i) => [boltPts(top, f, i * 9 + 2, 6, i === 2 ? .05 : .09), 4.4]), e.k),
      `<g fill="none"><ellipse cx="128" cy="198" rx="78" ry="14" stroke="${INK}" stroke-width="6"/><ellipse cx="128" cy="198" rx="78" ry="14" stroke="url(#gd)" stroke-width="3.4"/><ellipse cx="128" cy="142" rx="63" ry="10" stroke="${e.k[3]}" stroke-width="1.6" stroke-opacity=".8"/><ellipse cx="128" cy="98" rx="38" ry="6" stroke="${e.k[3]}" stroke-width="1.4" stroke-opacity=".7"/></g>`,
      `<circle cx="128" cy="60" r="8" fill="url(#gd)" stroke="${INK}" stroke-width="1.6"/>`, flare(128, 60, 16),
      sparks(46, 22, [50, 60, 206, 206], ['#fff', '#cfcaff', G2], 1.6)); },
});
const sunD = (x, y, r, id = 'sn') => halo(x, y, r * 1.2, '#fff6c8', .9) + `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/>`;
const SN = rgrad('sn', [[0, '#ffffff'], [.45, '#fff6c8'], [.8, '#ffd45a'], [1, '#ffab2e']]);
Object.assign(ART, {
  // MIRROR VERDICT (light, utility): a cut in the air leaves a reflected silhouette; the next hit strikes twice
  'CP-008': () => { const e = E.light;
    return icon('light', rgrad('mr', [[0, '#ffffff'], [.5, '#d8e8ff'], [1, '#8a9ad8']], 'cx=".4" cy=".3" r=".9"'), bk('light', { seed: 8, con: 4, glows: [[128, 124, 120, .6]], rays: [128, 124, .09] }),
      halo(128, 122, 60, '#fff6d0', .7), `<ellipse cx="128" cy="120" rx="62" ry="78" fill="url(#gd)" stroke="${INK}" stroke-width="2.2"/><ellipse cx="128" cy="120" rx="53" ry="69" fill="url(#mr)" stroke="${G5}" stroke-width="1.6"/>`,
      seq(14, (i) => `<circle cx="${n1(128 + 57.5 * cos(i * 25.7))}" cy="${n1(120 + 73.5 * sin(i * 25.7))}" r="1.8" fill="${G1}" stroke="${G5}" stroke-width=".6"/>`),
      `<path d="M96 80L120 62M100 104L142 70" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-opacity=".8"/>`,
      `<path d="M120 196H136L140 222H116Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/><path d="M108 222H148V229H108Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.6"/>`,
      ghost(168, 186, -33, 1, '#6a7ac8', .55, '#ffffff'), sword(88, 186, 33, 1, 'hb', '#fff6d0'), flare(128, 124, 15),
      sparks(8, 20, [50, 40, 206, 200], ['#fff', G1, G2], 1.6)); },
  // UNBROKEN VOW (light, buff): a golden oath loop traced with the blade; it heals and shields
  'CP-018': () => { const e = E.light, kn = (t) => { const a = t * Math.PI * 2, q = 1 + Math.sin(a) * Math.sin(a); return [128 + 78 * Math.cos(a) / q, 128 + 104 * Math.sin(a) * Math.cos(a) / q]; }, half = (a, b) => (t) => kn(a + (b - a) * t);
    const rib = (f) => `<path d="${brush(f, 26, () => 7)}" fill="${INK}"/><path d="${brush(f, 26, () => 5.2)}" fill="url(#gd)"/><path d="${brush(f, 26, () => 1.2)}" fill="#fff" fill-opacity=".8"/>`;
    return icon('light', '', bk('light', { seed: 18, con: [0, 1], glows: [[128, 128, 125, .7]], rays: [128, 128, .12, 20] }),
      halo(128, 128, 70, '#fff6d0', .7), `<circle cx="128" cy="128" r="88" fill="none" stroke="${G1}" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="2 5"/>`,
      rib(half(.02, .48)), sword(128, 196, 0, 1.12, 'hb', '#fff6d0'), rib(half(.52, .98)),
      seq(6, (i) => star4(128 + 88 * cos(i * 60 + 30), 128 + 88 * sin(i * 60 + 30), 5, '#fff')),
      `<path d="M62 70h4v-4h4v4h4v4h-4v4h-4v-4h-4zM186 178h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`,
      flare(128, 84, 15), sparks(18, 22, [40, 40, 216, 216], ['#fff', G1, G2], 1.6)); },
  // DAWNSTEP (light, mobility): a flash forward with the sword, out of the rising sun
  'CP-047': () => { const e = E.light, d = dash(e.k, 124, 150, 64, 1, [66, 196], 17, 'hb');
    return icon('light', SN, bk('light', { seed: 47, con: 0, glows: [[62, 200, 120, .8]], rays: [62, 202, .14, 20, G1, 180, 360] }),
      sunD(62, 202, 32), ground([[0, 204], [60, 200], [128, 206], [196, 200], [256, 204]], e.gr, e.ed, .7), temple(206, 201, .5, e.gr),
      streaks(64, [[96, 96, 44, .6], [150, 204, 40, .5], [60, 132, 30, .4], [196, 176, 26, .4]], '#fff'), d.back, d.front,
      star4(96, 170, 6, '#fff') + star4(150, 122, 5, '#fff') + star4(176, 150, 4, '#fff'), sparks(47, 22, [40, 80, 216, 200], ['#fff', G1, G2], 1.6)); },
  // APOLLO'S PRISM (light, area): the sword brought down splits a bright beam into three fans
  'CP-048': () => { const e = E.light, fan = (x0, x1, c) => `<path d="M128 166L${x0} 246H${x1}Z" fill="${c}" fill-opacity=".78" stroke="#fff" stroke-opacity=".7" stroke-width="1"/>`;
    return icon('light', grad('pa', [[0, '#ffffff'], [1, '#bfe8ff']]) + grad('pb', [[0, '#d8c8ff'], [1, '#7a8ad8']]), bk('light', { seed: 48, con: [2, 3], sk: [[0, '#140e2c'], [.5, '#3a2a5a'], [.85, '#8a5a7a'], [1, '#e8b080']], glows: [[128, 150, 120, .6]] }),
      glow(`<path d="M128 166L30 246H226Z" fill="#fff6d0"/>`, .7), fan(34, 86, '#ffd45a') + fan(102, 154, '#ffffff') + fan(170, 222, '#8fe0ff'),
      glow(`<path d="M128 30V124" stroke="#fff" stroke-width="18"/>`, .8),
      sword(128, 42, 180, .82, 'hb', '#fff6d0'),
      `<path d="M128 118L174 186H82Z" fill="url(#pa)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M128 118L174 186H138Z" fill="url(#pb)"/><path d="M128 118L138 186M128 118L174 186H82Z" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M122 136L96 178" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
      flare(128, 124, 16), sparks(48, 22, [40, 40, 216, 230], ['#fff', G1, '#bfe8ff'], 1.6)); },
  // SOLAR JUDGMENT (light, boss): the sword brought down focuses a single ray, three hits on one target
  'CP-049': () => { const e = E.light;
    return icon('light', SN, bk('light', { seed: 49, con: [2, 3], glows: [[128, 52, 110, .8]], rays: [128, 52, .13, 22, G1], gr: 204 }),
      sunD(128, 52, 24), glow(`<path d="M108 60H148L134 196H122Z" fill="#fff6d0"/>`, .9), `<path d="M110 62H146L133 196H123Z" fill="#fff" fill-opacity=".55"/>`,
      `<g fill="none" stroke="${INK}" stroke-width="5"><ellipse cx="128" cy="200" rx="46" ry="11"/><ellipse cx="128" cy="200" rx="24" ry="6"/><path d="M128 182V188M128 212V219M72 200H86M170 200H184"/></g><g fill="none" stroke="url(#gd)" stroke-width="2.6"><ellipse cx="128" cy="200" rx="46" ry="11"/><ellipse cx="128" cy="200" rx="24" ry="6"/><path d="M128 182V188M128 212V219M72 200H86M170 200H184"/></g>`,
      sword(128, 96, 180, 1, 'hb', '#fff6d0'), burst(128, 198, 36, '#fff6d0'),
      seq(3, (i) => `<ellipse cx="128" cy="${100 + i * 26}" rx="${22 - i * 5}" ry="${5 - i}" fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity=".9"/>`),
      sparks(49, 22, [60, 60, 196, 220], ['#fff', G1, G2], 1.6)); },
  // AEGIS OF DAWN (light, buff): the sword held in a guard of dawn light; the sun's shield
  'CP-050': () => { const e = E.light;
    return icon('light', SN + rgrad('sh', [[0, '#ffffff'], [.6, '#ffe9a0'], [1, '#d89a2e']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#fff6c8'], [1, '#ffab2e']]),
      bk('light', { seed: 50, con: 1, glows: [[128, 136, 125, .75]], rays: [128, 136, .13, 20, G1] }),
      cloud([[6, 222, 22], [46, 230, 18], [88, 236, 14], [128, 240, 12], [168, 236, 14], [210, 230, 18], [250, 222, 22]], 256, '#e8a070', '#fff6d0', .85),
      halo(128, 134, 60, '#fff6d0', .8), sword(154, 176, -35, 1.36, 'hb', '#fff6d0'),
      laurel(128, 134, 68, 30, 86, 5, G3, INK, 15), laurel(128, 134, 68, 150, 94, 5, G3, INK, 15),
      shield(128, 134, 52, 'sh', '#ad7430', boss(128, 134, 23, 'gm', rays(128, 134, 20, 12, '#d8701e', 1, 7, 0, 360, 10) + `<circle cx="128" cy="134" r="9" fill="#fff" stroke="#d8701e" stroke-width="1.6"/>`)),
      seq(8, (i) => star4(128 + 76 * cos(i * 45 - 100), 134 + 76 * sin(i * 45 - 100), i % 2 ? 4 : 6, '#fff')), sparks(50, 22, [40, 40, 216, 216], ['#fff', G1, G2], 1.6)); },
  // ELYSIAN CHORUS (light, utility): the sword raised makes a field of light that strikes and heals (the lyre of Elysium)
  'CP-051': () => { const e = E.light, arm = (m) => horn(bez([128 + m * 22, 196], [128 + m * 76, 176], [128 + m * 62, 104], [128 + m * 34, 84]), 8, [INK, G4, G2, G1, '#fff'], .35);
    return icon('light', '', bk('light', { seed: 51, con: [0, 1], glows: [[128, 140, 125, .7]], rays: [128, 200, .12, 18, G1, 180, 360], gr: 214 }),
      rings(128, 208, 46, 8, 3, '#fff6d0', 1.45, 3), halo(128, 150, 50, '#fff6d0', .7), arm(-1), arm(1),
      `<path d="M86 84H170V93H86Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M106 90V196M117 90V198M139 90V198M150 90V196" stroke="${G1}" stroke-width="1.5"/><path d="M100 196Q128 214 156 196Q128 204 100 196Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/>`,
      sword(128, 190, 0, 1.06, 'hb', '#fff6d0'), flare(128, 84, 15),
      `<g fill="${G1}" stroke="${INK}" stroke-width=".9"><path d="M54 120a5 4 0 1 1 0 .1zM64 96V120h-2.4V100zM64 96L74 100V106L64 102ZM196 150a5 4 0 1 1 0 .1zM206 126V150h-2.4V130zM206 126L216 130V136L206 132Z"/></g>`,
      `<path d="M190 84h4v-4h4v4h4v4h-4v4h-4v-4h-4zM50 164h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`, sparks(51, 22, [40, 50, 216, 200], ['#fff', G1, G2], 1.6)); },
  // CROWN OF DAYBREAK (light, ULTIMATE): the sword raised and brought down summons a dawn halo, six waves
  'CP-052': () => { const e = E.light;
    return icon('light', SN + blade2('hu', '#ffffff', G1, '#ffd45a', '#d8801e'), bk('light', { seed: 52, con: -1, stars: 12, box: [6, 6, 250, 50], sk: [[0, '#2a1438'], [.25, '#8a3a50'], [.5, '#f0903a'], [.7, '#ffd870'], [1, '#fff6d0']], glows: [[128, 120, 150, .95, '#fff6d0']] }),
      rays(128, 120, 240, 24, '#fff', .26, 3.6, 0, 360, 50),
      cloud([[6, 222, 22], [46, 230, 18], [88, 236, 14], [128, 240, 12], [168, 236, 14], [210, 230, 18], [250, 222, 22]], 256, '#f0a060', '#fff6d0', .85),
      sunD(128, 120, 46), seq(6, (i) => { const a = -150 + i * 24, c = [128 + 52 * cos(a), 120 + 52 * sin(a)]; return `<path d="M${P(c[0] + 9 * cos(a + 90), c[1] + 9 * sin(a + 90))}L${P(128 + 92 * cos(a), 120 + 92 * sin(a))}L${P(c[0] + 9 * cos(a - 90), c[1] + 9 * sin(a - 90))}Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${n1(128 + 96 * cos(a))}" cy="${n1(120 + 96 * sin(a))}" r="3.6" fill="#fff" stroke="${G4}" stroke-width="1"/>`; }),
      `<path d="${line(spiral(128, 120, 52, 52, -170, -10), 16)}" fill="none" stroke="${INK}" stroke-width="9"/><path d="${line(spiral(128, 120, 52, 52, -170, -10), 16)}" fill="none" stroke="url(#gd)" stroke-width="5.6"/>`,
      laurel(128, 124, 70, 20, 84, 6, G2, INK, 16), laurel(128, 124, 70, 160, 96, 6, G2, INK, 16),
      rings(128, 212, 34, 6, 3, '#fff', 1.5, 3.2),
      glow(`<path d="M128 84V196" stroke="#fff" stroke-width="26"/>`, .8), sword(128, 198, 0, 1.18, 'hu', '#fff6d0'), flare(128, 80, 24),
      sparks(52, 36, [30, 30, 226, 226], ['#fff', G1, G2], 1.9)); },
  // VOTIVE ECHO (light, boss): one focused strike, and two radiant echoes of it
  'CP-053': () => { const e = E.light;
    return icon('light', '', bk('light', { seed: 53, con: [2, 3], glows: [[128, 150, 125, .7]], rays: [128, 196, .12, 16, G1, 180, 360], gr: 220 }),
      halo(128, 150, 60, '#fff6d0', .7), ghost(128, 196, -27, 1.06, '#ffe9a0', .6, '#ffffff'), ghost(128, 196, 27, 1.06, '#ffe9a0', .6, '#ffffff'),
      `<path d="${line(spiral(128, 196, 74, 74, -124, -56), 12)}" fill="none" stroke="#fff" stroke-width="1.6" stroke-opacity=".8" stroke-dasharray="3 4"/>`,
      sword(128, 196, 0, 1.12, 'hb', '#fff6d0'), flare(128, 84, 17), star4(tipOf(128, 196, -27, 1.06)[0], tipOf(128, 196, -27, 1.06)[1], 9, '#fff') + star4(tipOf(128, 196, 27, 1.06)[0], tipOf(128, 196, 27, 1.06)[1], 9, '#fff'),
      `<path d="M96 226Q128 240 160 226L154 216H102Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/>`, fire([[128, 218, 22, 8, 2]], ['#8a5a1a', '#f0903a', '#ffd45a', '#fff6c8', '#fff'], 1),
      sparks(53, 22, [50, 50, 206, 200], ['#fff', G1, G2], 1.6)); },
});
const DKW = ['#1a0b2e', '#2a1450', '#4a2488', '#9a5ad8', '#d0a8ff']; // shadow matter: darker than the element's own ramp
Object.assign(ART, {
  // KING'S BOUNDARY (dark, buff): the sword raised draws a spectral boundary round her (the king of the dead's)
  'CP-013': () => { const e = E.dark, wisp = (x, y, h) => `<path d="${flameD(x, y, h, h * .42, 2)}" fill="${e.k[3]}" stroke="${e.k[1]}" stroke-width="1"/><path d="${flameD(x, y - 1, h * .5, h * .2, 1)}" fill="#fff"/>`;
    return icon('dark', '', bk('dark', { seed: 13, con: [2, 3], box: [8, 10, 248, 110], glows: [[128, 160, 125, .6]], gr: 212 }),
      halo(128, 170, 60, '#9a5ad8', .6), dome(128, 200, 82, '#9a5ad8', e.k[3], .2), sword(128, 204, 0, .96, 'hb', '#d0a8ff'),
      wisp(48, 204, 22) + wisp(88, 216, 20) + wisp(168, 216, 20) + wisp(208, 204, 22),
      `<path d="M100 78L104 48L116 64L128 40L140 64L152 48L156 78Z" fill="url(#gd)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M100 78H156V86H100Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/><circle cx="128" cy="68" r="4" fill="${e.k[2]}" stroke="${INK}" stroke-width="1"/><circle cx="110" cy="72" r="2.4" fill="${e.k[3]}" stroke="${INK}" stroke-width=".8"/><circle cx="146" cy="72" r="2.4" fill="${e.k[3]}" stroke="${INK}" stroke-width=".8"/>`,
      flare(128, 106, 12, '#f4e8ff'), sparks(13, 22, [40, 40, 216, 210], ['#f4e8ff', e.k[3], G2], 1.6)); },
  // NYXSTEP (dark, mobility): a blink, sword first, through a seam of shadow
  'CP-054': () => { const e = E.dark, d = dash(e.k, 112, 150, 62, .96, [76, 170], 13, 'hb'), S = bez([84, 40], [60, 100], [100, 150], [70, 218]);
    return icon('dark', '', bk('dark', { seed: 54, con: 1, glows: [[90, 130, 110, .6]], hz: 214 }), moon(196, 58, 16, '#f4e8ff', -30),
      glow(`<path d="${brush(S, 20, (t) => leaf(t) * 30)}" fill="#b07af0"/>`, .9), `<path d="${brush(S, 20, (t) => leaf(t) * 21)}" fill="${e.k[3]}"/><path d="${brush(S, 20, (t) => leaf(t) * 17)}" fill="#07040e"/>`,
      stars(54, 12, [62, 70, 100, 190], '#fff'), streaks(62, [[120, 80, 40, .5], [160, 196, 40, .45]], '#e0c8ff'), d.back, d.front,
      horn(bez([84, 110], [110, 96], [124, 110], [140, 96]), 4, DKW, .5) + horn(bez([80, 190], [106, 196], [118, 184], [136, 196]), 4, DKW, .5),
      sparks(54, 22, [40, 50, 216, 210], ['#f4e8ff', e.k[3]], 1.6)); },
  // OBSIDIAN RAKE (dark, area): three broad violet cuts through the foes
  'CP-055': () => { const e = E.dark, cut = (o, w) => { const f = bez([196 - o, 40 + o * .3], [150 - o, 90 + o * .2], [110 - o, 140 + o * .2], [84 - o * .7, 214 - o * .4]); return glow(`<path d="${brush(f, 16, (t) => leaf(t) * w * 1.5)}" fill="#9a5ad8"/>`, .6) + `<path d="${brush(f, 16, (t) => leaf(t) * w)}" fill="${e.k[2]}" stroke="${INK}" stroke-width="1.6"/><path d="${brush(f, 16, (t) => leaf(t) * w * .55)}" fill="${e.k[3]}"/><path d="${brush(f, 16, (t) => leaf(t) * w * .2)}" fill="#fff"/>`; };
    const ob = (x, y, s, a) => shard(x, y, s, a, '#6a4aa8', '#140a24');
    return icon('dark', '', bk('dark', { seed: 55, con: 2, glows: [[120, 130, 125, .6]], hz: 216 }), moon(52, 60, 14, '#f4e8ff', 30),
      cut(-34, 9), cut(8, 11), cut(50, 9), sword(190, 204, -42, .94, 'hb', '#d0a8ff'),
      ob(60, 190, 2, -20) + ob(206, 96, 1.8, 30) + ob(150, 60, 1.4, 0) + ob(100, 216, 1.4, 20) + ob(210, 150, 1.2, -30), sparks(55, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3]], 1.6)); },
  // THANATOS' POINT (dark, boss): a shadow lance driven from the point, three impacts (death's dark wing behind it)
  'CP-056': () => { const e = E.dark, L = lance(e.k, 112, 104, 126, .82, 38, 10);
    return icon('dark', grad('f1', [[0, '#3a2468'], [1, '#0e0620']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f2', [[0, '#5a3a98'], [1, '#1a0b2e']], 'x1="0" y1="0" x2="1" y2="0"'), bk('dark', { seed: 56, con: 1, glows: [[150, 140, 120, .55]], hz: 218 }), moon(200, 56, 15, '#f4e8ff', -30),
      `<g transform="translate(114 106) rotate(-152) scale(.8)">${wing(['url(#f1)', 'url(#f2)', 'url(#f2)'], '#9a5ad8')}</g>`,
      L.back, sword(112, 104, 126, .82, 'hb', '#d0a8ff'), L.rings,
      feather(60, 170, 60, 14, 4, '#1a0b2e', '#9a5ad8') + feather(120, 206, 20, 12, 3.4, '#1a0b2e', '#9a5ad8'), sparks(56, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3]], 1.6)); },
  // NIGHT'S AEGIS (dark, buff): the sword held in a guard of shadow; the night's shield
  'CP-057': () => { const e = E.dark;
    return icon('dark', rgrad('sh', [[0, '#8a6ad0'], [.6, '#3a2070'], [1, '#140a2a']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#1e1040'], [1, '#07040e']]),
      bk('dark', { seed: 57, con: 0, glows: [[128, 130, 125, .65]], rays: [128, 130, .08] }),
      horn(bez([40, 210], [20, 150], [60, 100], [44, 60]), 9, DKW, .6) + horn(bez([216, 210], [236, 150], [196, 100], [212, 60]), 9, DKW, .6) + horn(bez([76, 226], [50, 200], [70, 170], [56, 150]), 6, DKW, .6) + horn(bez([180, 226], [206, 200], [186, 170], [200, 150]), 6, DKW, .6),
      halo(128, 130, 58, '#9a5ad8', .7), sword(128, 196, 0, 1.24, 'hb', '#d0a8ff'),
      shield(128, 130, 52, 'sh', '#d0a8ff', boss(128, 130, 23, 'gm', moon(126, 130, 13, '#f4e8ff', -30) + star4(140, 122, 4.4, '#fff') + star4(137, 140, 3, '#fff') + star4(144, 132, 2.4, '#fff'))),
      flare(128, 74, 12, '#f4e8ff'), sparks(57, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3], G2], 1.6)); },
  // LETHE POOL (dark, utility): the sword spun opens a field of void that strikes and heals (the river of forgetting)
  'CP-058': () => { const e = E.dark, pop = (x, y, s) => `<path d="M${x} ${y}V${y + 16 * s}" stroke="#2a5a2a" stroke-width="${1.6 * s}"/><g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-9-3-10-12-4-14C-2-10 2-10 4-14C10-12 9-3 0 0Z" fill="#e2483a" stroke="${INK}" stroke-width="1.2"/><circle cx="0" cy="-5" r="2.2" fill="${INK}"/></g>`;
    return icon('dark', rgrad('wl', [[0, '#000000'], [.55, '#1a0b2e'], [1, '#4a2488', 0]]), bk('dark', { seed: 58, con: 3, glows: [[128, 170, 125, .6]] }),
      ground([[0, 150], [256, 150]], '#120822', e.ed, .4), `<ellipse cx="128" cy="180" rx="98" ry="44" fill="url(#wl)"/>`,
      vortex(128, 180, 14, 94, .44, e.k, 3, 310, 7.5, 200), `<ellipse cx="128" cy="180" rx="17" ry="7.5" fill="#000" stroke="${e.k[3]}" stroke-width="1.4"/>`,
      halo(128, 150, 26, '#b07af0', .7), sword(128, 172, 0, .98, 'hb', '#d0a8ff'),
      `<path d="${brush(spiral(128, 180, 22, 22, 10, 170, .44), 12, (t) => leaf(t) * 4)}" fill="${e.k[3]}" stroke="${e.k[0]}" stroke-width="1"/>`,
      drops([[78, 120, 5, 180], [180, 110, 6, 180], [156, 84, 4, 180], [98, 78, 4, 180]], e.k[3], e.k[1]),
      pop(38, 196, 1) + pop(220, 190, 1.1) + pop(58, 214, .8),
      `<path d="M196 70h4v-4h4v4h4v4h-4v4h-4v-4h-4zM54 100h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`, flare(128, 74, 12, '#f4e8ff'), sparks(58, 20, [40, 50, 216, 210], ['#f4e8ff', e.k[3]], 1.6)); },
  // ECLIPSE DOMINION (dark, ULTIMATE): the sword raised calls up a vast violet dome, six pulses
  'CP-059': () => { const e = E.dark;
    return icon('dark', blade2('hu', '#ffffff', '#f4e8ff', '#c090ff', '#6a3ab8') + rgrad('ec', [[0, '#000000'], [.8, '#0a0418'], [1, '#2a1450']]), bk('dark', { seed: 59, con: [0, 1], box: [6, 6, 250, 60], sk: [[0, '#07040e'], [.4, '#2a1260'], [.75, '#7a3ac8'], [1, '#e0b0ff']], glows: [[128, 96, 150, .95, '#d0a8ff']] }),
      rays(128, 96, 240, 24, '#f4e8ff', .22, 3.4, 0, 360, 48), halo(128, 96, 58, '#fff', .95),
      `<circle cx="128" cy="96" r="50" fill="none" stroke="#fff" stroke-width="5"/><circle cx="128" cy="96" r="47" fill="url(#ec)" stroke="${e.k[3]}" stroke-width="1.4"/>`, flare(164, 62, 16),
      dome(128, 208, 96, '#9a5ad8', e.k[3], .16), seq(6, (i) => star4(128 + 96 * cos(-165 + i * 30), 208 + 96 * sin(-165 + i * 30), 6, '#fff')),
      rings(128, 212, 30, 5, 3, '#f4e8ff', 1.5, 3),
      glow(`<path d="M128 96V200" stroke="#d0a8ff" stroke-width="26"/>`, .8), sword(128, 204, 0, 1.12, 'hu', '#f4e8ff'), flare(128, 92, 20),
      sparks(59, 36, [30, 30, 226, 226], ['#f4e8ff', e.k[3], G2], 1.9)); },
  // SHADE OF THE UNSEEN (dark, boss): one focused strike, and two shadow echoes of it
  'CP-060': () => { const e = E.dark;
    return icon('dark', '', bk('dark', { seed: 60, con: [2, 3], glows: [[128, 140, 125, .65]], gr: 222 }), moon(128, 66, 30, '#3a1c6a', 0),
      halo(128, 150, 50, '#9a5ad8', .7), ghost(90, 204, -6, 1, '#0a0514', .92, '#9a5ad8'), ghost(166, 204, 6, 1, '#0a0514', .92, '#9a5ad8'),
      horn(bez([60, 226], [40, 200], [70, 180], [56, 150]), 6, DKW, .6) + horn(bez([196, 226], [216, 200], [186, 180], [200, 150]), 6, DKW, .6),
      `<path d="M72 150h8M176 150h8" stroke="#f4e8ff" stroke-width="2.4" stroke-linecap="round"/>`,
      sword(128, 198, 0, 1.12, 'hb', '#d0a8ff'), flare(128, 86, 15, '#f4e8ff'),
      rings(128, 222, 40, 6, 2, e.k[3], 1.5, 2), sparks(60, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3]], 1.6)); },
});

// ------------------------------------------------------------------ the module's face
const memo = new Map(), urls = new Map();
export const cpArtMarkup = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!memo.has(k)) memo.set(k, ART[k]().replace(/\n/g, '')); return memo.get(k); };
export const cpArtSvg = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!urls.has(k)) urls.set(k, 'data:image/svg+xml,' + encodeURIComponent(cpArtMarkup(k))); return urls.get(k); };
export const CP_ART_IDS = Object.keys(ART).sort();
