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
// Roy 07.12 (v2): "the graphics of the animation must be combined with the sword itself, really as one solid piece. Not the sword
// at the side shooting stripes." All 60 recomposed: one big sword on a line through the middle and the element as its own body (see
// THE SWORD AND ITS ELEMENT AS ONE PIECE below: fuse, aura, flames, hoop, helix, swoosh, zap). After any change here run
// tools/divine_icons_svg.mjs (it redraws the small icons of icons.js from these pictures).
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
const sword = (x, y, rot = 0, s = 1, blade = 'hb', glow = '') => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})"><g transform="scale(1.3 1)">${glow ? `<path d="${BLADE}" fill="${glow}" stroke="${glow}" stroke-width="10" stroke-opacity=".6" fill-opacity=".6" filter="url(#b)"/>` : ''}
<path d="${BLADE}" fill="url(#${blade})" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M0-3V-97" stroke="#fff" stroke-opacity=".9" stroke-width="1"/><path d="M-4.2-4V-14C-4.2-36-5.7-56-5.3-70C-4.8-81-2.8-89-1.4-92" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".8"/>
</g><path d="M-3.4 3H3.4V22H-3.4Z" fill="${G5}" stroke="${INK}" stroke-width="1.5"/><path d="M-3.4 7.5H3.4M-3.4 12.5H3.4M-3.4 17.5H3.4" stroke="${G3}" stroke-width="1.1"/>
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
const drops = (list, c, ln) => list.map(([x, y, s, a]) => `<g transform="translate(${x} ${y}) rotate(${a || 0})"><path d="M0 ${-s}C${n1(s * .1)} ${n1(-s * .4)} ${n1(s * .6)} ${n1(s * .1)} ${n1(s * .6)} ${n1(s * .45)}A${n1(s * .6)} ${n1(s * .6)} 0 1 1 ${n1(-s * .6)} ${n1(s * .45)}C${n1(-s * .6)} ${n1(s * .1)} ${n1(-s * .1)} ${n1(-s * .4)} 0 ${-s}Z" fill="${c}" stroke="${ln}" stroke-width="1"/><circle cx="${n1(-s * .2)}" cy="${n1(s * .4)}" r="${n1(s * .16)}" fill="#fff"/></g>`).join('');
// foam: white dots along a curve
const foam = (fn, n, r = 2.4, seed = 1) => { const q = rnd(seed); return `<g fill="#fff" stroke="#0f6f78" stroke-width=".6">${seq(n, (i) => { const p = fn((i + .5) / n); return `<circle cx="${n1(p[0] + (q() - .5) * 5)}" cy="${n1(p[1] + (q() - .5) * 5)}" r="${n1(r * (.6 + q() * .8))}"/>`; })}</g>`; };
const EK = ['#3e2e1a', '#7c6640', '#b89a62', '#e8d49a', '#fff6d0'], RK = ['#2a1c10', '#5a3e22', '#8a6438', '#c8a070', '#e8d49a'];
const IK = ['#17505e', '#5aa8c0', '#bfeaf4', '#eafcff', '#ffffff'];
// a wind curl: a spiral ribbon ending in its eye
const curl = (x, y, r, dir, w, c = '#fff', o = .85) => `<path d="${brush(spiral(x, y, r, 2, dir > 0 ? 200 : -20, dir > 0 ? 720 : -540), 24, (t) => (1 - t) * w + .3)}" fill="${c}" fill-opacity="${o}"/>`;
const sunD = (x, y, r, id = 'sn') => halo(x, y, r * 1.2, '#fff6c8', .9) + `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/>`;
const SN = rgrad('sn', [[0, '#ffffff'], [.45, '#fff6c8'], [.8, '#ffd45a'], [1, '#ffab2e']]);
const DKW = ['#1a0b2e', '#2a1450', '#4a2488', '#9a5ad8', '#d0a8ff']; // shadow matter: darker than the element's own ramp

// ------------------------------------------------------------------ v2 (Roy 07.12): THE SWORD AND ITS ELEMENT AS ONE PIECE
// "In every skill's icon the graphics of the animation must be combined with the sword itself, really as one solid piece. Not the
// sword at the side shooting stripes." So the motif is ONE mass: a big sword on a line of action through the middle, and the element
// wraps it, runs along it, erupts from it, passing behind AND in front of the blade. The parts below are drawn in the SWORD'S OWN
// FRAME (guard at 0 0, point at 0 -100, pommel at 0 27) and `fuse` puts back + sword + front on the picture as one turned group.
const mid = (rot, s, cx = 128, cy = 128, off = 33) => [cx - sin(rot) * off * s, cy + cos(rot) * off * s]; // the guard, so that the sword's point (0, -off) sits at (cx, cy)
const L2W = (g, rot, s, x, y) => [g[0] + (x * cos(rot) - y * sin(rot)) * s, g[1] + (x * sin(rot) + y * cos(rot)) * s];
const fuse = (g, rot, s, back, front = '', blade = 'hb', glowc = '', m = '') => `<g transform="translate(${n1(g[0])} ${n1(g[1])}) rotate(${rot}) scale(${s})">${back}${m ? `<g mask="url(#${m})">` : ''}${sword(0, 0, 0, 1, blade, glowc)}${m ? '</g>' : ''}${front}</g>`;
// a mask that lets the sword fade out toward its hilt (from y = a, gone, to y = b, whole)
const fadeMask = (id, a, b) => `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="${a}" x2="0" y2="${b}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-120" width="120" height="170"><rect x="-60" y="-120" width="120" height="170" fill="url(#${id}g)"/></mask>`;
// a shape in the ramp's layers: dOf(q) gives the path at size q (1 the outline, smaller the brighter cores)
const lay = (dOf, k, st = 1.3, qs = [1, .68, .4]) => qs.map((q, i) => `<path d="${dOf(q)}" fill="${k[Math.min(4, i + 1)]}"${i ? '' : ` stroke="${k[0]}" stroke-width="${st}" stroke-linejoin="round"`}/>`).join('');
const wrapW = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t * .97 + .03)), .5) * (1 - t * .4);
// the element's body round the blade: from y0 (behind the guard) to y1 (past the point), half width w; wf its profile
const aura = (k, w = 15, o = {}) => { const { y0 = 10, y1 = -116, lean = 0, wf = wrapW, qs, st } = o, fn = (t) => [lean * t * t, y0 + (y1 - y0) * t];
  return lay((q) => brush(fn, 22, (t) => wf(t) * w * q + .2), k, st, qs); };
// tongues leaving the blade: [x0, y0, x1, y1, half width, bulge]
const lk = ([x0, y0, x1, y1, w, b = .25], q) => { const dx = (x1 - x0) * (.45 + .55 * q), dy = (y1 - y0) * (.45 + .55 * q); return brush(bez([x0, y0], [x0 + dx * .3 - dy * b, y0 + dy * .3 + dx * b], [x0 + dx * .7 - dy * b * .7, y0 + dy * .7 + dx * b * .7], [x0 + dx, y0 + dy]), 10, (t) => Math.pow(1 - t, .8) * w * q + .15); };
const licks = (k, list, st, qs) => lay((q) => list.map((l) => lk(l, q)).join(''), k, st, qs);
// n tongues along the blade, both sides by turns; dir 0 toward the point, 180 back toward the hilt; sp how far they splay out
const flames = (k, n, len, w, dir = 0, seed = 1, y0 = -8, y1 = -98, sp = 28, x = 3) => { const r = rnd(seed), L = []; for (let i = 0; i < n; i++) { const sd = i % 2 ? 1 : -1, y = y0 + (y1 - y0) * (i + .5) / n, a = rad(dir + sd * (sp + r() * 16)), l = len * (.7 + r() * .6); L.push([sd * x, y, sd * x + Math.sin(a) * l, y - Math.cos(a) * l, w * (.8 + r() * .4), sd * .3 * (dir > 90 ? -1 : 1)]); } return licks(k, L); };
// a ring round the blade seen from above its plane: the far half goes behind the sword, the near half in front
const hoop = (k, y, rx, ry, w = 4, o = {}) => { const { rot = 0, st = 1.2, x = 0 } = o, half = (a0, a1, q = 1) => brush(spiral(0, 0, rx, rx, a0, a1, ry / rx), 14, (t) => (.3 + .7 * leaf(t)) * w * q), T = `transform="translate(${x} ${y}) rotate(${rot})"`;
  return { back: `<path ${T} d="${half(180, 360)}" fill="${k[1]}" stroke="${k[0]}" stroke-width="${st}"/>`, front: `<path ${T} d="${half(0, 180)}" fill="${k[2]}" stroke="${k[0]}" stroke-width="${st}"/><path ${T} d="${half(16, 164, .42)}" fill="${k[4]}"/>` }; };
const hoops = (k, list) => { const h = list.map((a) => hoop(k, ...a)); return { back: h.map((q) => q.back).join(''), front: h.map((q) => q.front).join('') }; };
// a ribbon coiling round the blade from y0 to y1: radius r0 -> r1, `turns` turns; half turns alternate behind / in front
const helix = (k, o = {}) => { const { y0 = 8, y1 = -104, turns = 3, r0 = 22, r1 = 12, w = 5, first = 1, tilt = .35, st = 1.2, x = 0 } = o, N = Math.round(turns * 2), th0 = first ? -Math.PI / 2 : Math.PI / 2; let back = '', front = '';
  for (let i = 0; i < N; i++) { const fn = (t) => { const u = (i + t) / N, th = th0 + (i + t) * Math.PI, r = r0 + (r1 - r0) * u; return [x + r * Math.sin(th), y0 + (y1 - y0) * u + r * tilt * Math.cos(th)]; }, isF = (i % 2 === 0) === !!first, d = (q) => brush(fn, 10, (t) => (.4 + .6 * leaf(t)) * w * q);
    if (isF) front += `<path d="${d(1)}" fill="${k[2]}" stroke="${k[0]}" stroke-width="${st}" stroke-linejoin="round"/><path d="${brush(fn, 10, (t) => leaf(t) * w * .45)}" fill="${k[4]}"/>`; else back += `<path d="${d(.86)}" fill="${k[1]}" stroke="${k[0]}" stroke-width="${st}" stroke-linejoin="round"/>`; }
  return { back, front }; };
// THE CUT: a crescent of the element swept about the hilt whose leading edge IS the blade (its flat end lies along the blade);
// sweep degrees behind the blade, side 1 clockwise / -1 the other way, r its middle radius, w its half width at the blade
const swoosh = (k, sweep = 110, o = {}) => { const { r = 58, w = 46, side = 1, pv = 12, qs = [1, .72, .46, .24], grow = .8, st } = o;
  return lay((q) => brush(spiral(0, pv, r + w * (1 - q) * .42, r + w * (1 - q) * .42, -90 + side * sweep * (.3 + .7 * q), -90), 20, (t) => Math.pow(t, grow) * w * (.2 + .8 * q) + .15), k, st, qs); };
// lightning on the blade (sword's frame): a jagged bolt from a to b
const zap = (k, a, b, seed, w = 3, segs = 6, jag = .14) => bolts([[boltPts(a, b, seed, segs, jag), w]], k);
const V = (el, o, defs, ...L) => icon(el, defs || '', bk(el, o), ...L);
// zoom every layer after the backdrop about the middle (a sword-less picture: the content as the hero, big)
const iconZ = (z, el, defs, back, ...rest) => icon(el, defs, back, z === 1 ? rest.join('') : `<g transform="translate(128 128) scale(${z}) translate(-128 -128)">${rest.join('')}</g>`);
Object.assign(ART, {
  // EMBERSTRIDE (fire, dash): the sword IS the comet: the blade its white core, the fire streaming back off both edges
  'CP-022': () => { const e = E.fire, g = mid(90, 1.3, 128, 128, 26);
    return V('fire', { seed: 3, hz: 200, temple: [208, 203, .5], glows: [[150, 110, 120, .7]], con: 1 }, '', glow(`<circle cx="150" cy="112" r="50" fill="${e.k[3]}"/>`, .8),
      fuse(g, 90, 1.3, aura(e.k, 33, { y0: 62, y1: -113, wf: comet, qs: [1, .74, .5, .3] }) + flames(e.k, 8, 46, 11, 180, 5, -88, 20, 22, 12), flare(0, -100, 15), 'hb', e.k[4]),
      sparks(4, 18, [30, 120, 150, 230], [e.k[4], e.k[3], '#fff'], 2)); },
  // THUNDERSTEP (lightning, dash): the sword is the head of the bolt: one thick zigzag ends in the hilt and crawls on over the blade
  'CP-042': () => { const e = E.lightning, g = mid(90, 1.2, 128, 128, 6), B = [[0, 24], [-30, 44], [18, 60], [-16, 82], [2, 100]];
    return V('lightning', { seed: 5, glows: [[160, 96, 110, .75]], con: 2, hz: 210, temple: [208, 213, .5] }, '', glow(`<circle cx="166" cy="92" r="44" fill="${e.k[3]}"/>`, .8),
      fuse(g, 90, 1.2, bolts([[B, 15]], e.k) + aura(e.k, 12, { y0: 14, y1: -112, qs: [1, .6] }), zap(e.k, [0, -106], [0, 8], 7, 2.6, 7, .1) + zap(e.k, [4, -62], [34, -86], 3, 2, 3) + zap(e.k, [-4, -34], [-36, -40], 6, 2, 3) + zap(e.k, [5, -14], [30, 4], 8, 1.6, 3) + flare(0, -102, 17), 'hb', e.k[3]),
      sparks(8, 14, [40, 60, 220, 220], ['#fff', e.k[3]], 1.8)); },
  // CINDER FAN (fire, arc): three burning crescents fan from one swing, each ending on the blade
  'CP-023': () => { const e = E.fire, g = [62, 170];
    return V('fire', { seed: 6, hz: 206, glows: [[140, 120, 120, .6]], con: 3 }, '',
      fuse(g, 90, 1.15, swoosh(e.k, 118, { side: -1, r: 92, w: 15 }) + swoosh(e.k, 96, { side: -1, r: 60, w: 12 }) + swoosh(e.k, 74, { side: -1, r: 32, w: 10 }) + licks(e.k, [[-60, -70, -86, -84, 6], [-84, -30, -108, -34, 6], [-92, 8, -112, 22, 5], [-40, -96, -56, -116, 5]]), flare(0, -100, 13), 'hb', e.k[4]),
      sparks(5, 16, [60, 30, 230, 150], [e.k[4], e.k[3]], 2)); },
  // NEREID'S THRUST (water, spear): the water coils up the blade and leaves the point as one lance
  'CP-029': () => { const e = E.water, g = mid(0, .98, 128, 128, 66), H = helix(e.k, { turns: 2.5, r0: 25, r1: 12, w: 9.5, y0: 14, y1: -92 }), R = hoops(e.k, [[-116, 15, 5, 3], [-134, 10, 3.6, 2.4]]);
    return V('water', { seed: 4, sea: 222, glows: [[160, 96, 110, .6]], con: 1 }, '',
      fuse(g, 0, .98, aura(e.k, 16, { y0: 6, y1: -108, qs: [1, .6] }) + H.back + R.back, H.front + aura(e.k, 9, { y0: -76, y1: -158, wf: (t) => Math.pow(1 - t, .7) * (.5 + .5 * Math.min(1, t * 6)), qs: [1, .62, .34, .16] }) + R.front + flare(0, -154, 10), 'hb', e.k[3]),
      drops([[196, 120, 4, 40], [150, 60, 3, 40], [206, 86, 3, 30]], e.k[3], e.k[0])); },
  // FORKED SKY (lightning, bolt): the sky's bolt strikes the raised point, runs down the blade and forks off it three ways
  'CP-043': () => { const e = E.lightning, g = [128, 172];
    return V('lightning', { seed: 2, con: [2, 3], glows: [[128, 50, 120, .8], [128, 200, 100, .4, '#8a8aff']], gr: 222 }, grad('cl', [[0, '#0d0a2a'], [.6, '#211c5e'], [1, '#3d369c']]),
      cloud([[14, 22, 26], [56, 26, 24], [98, 30, 20], [158, 30, 20], [200, 26, 24], [242, 22, 26]], 0, 'url(#cl)', '#a9a3ff', 1, 1),
      fuse(g, 0, 1.2, zap(e.k, [0, -138], [0, -98], 4, 7, 3, .2) + zap(e.k, [-3, -70], [-74, 10], 11, 6, 6, .13) + zap(e.k, [3, -70], [74, 6], 29, 6, 6, .13) + zap(e.k, [-40, -34], [-78, -40], 5, 2.4, 3) + zap(e.k, [42, -30], [80, -44], 9, 2.4, 3) + aura(e.k, 12, { y0: 8, y1: -112, qs: [1, .6] }), zap(e.k, [0, -100], [0, 6], 5, 3, 7, .1) + flare(0, -100, 20), 'hb', e.k[3]),
      rings(40, 186, 13, 4, 2, '#fff', 1.7, 1.8) + rings(216, 180, 13, 4, 2, '#fff', 1.7, 1.8), sparks(7, 16, [50, 60, 206, 200], ['#fff', e.k[3]], 1.6)); },
  // FORGE OF UNMAKING (fire, anvil): the blade driven into the molten anvil; the metal runs and the fire climbs the steel
  'CP-017': () => { const e = E.fire, g = [128, 54];
    return V('fire', { seed: 7, glows: [[128, 180, 120, .8]], con: 1, gr: 232 }, grad('an', [[0, '#5a3a34'], [1, '#1a0c10']]),
      `<path d="M60 176H196L184 196H152L160 230H96L104 196H72Z" fill="url(#an)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M64 178H192" stroke="${e.k[3]}" stroke-width="2"/>`,
      fire([[100, 180, 60, 16, -10], [156, 180, 52, 15, 10]], e.k),
      fuse(g, 180, 1.3, aura(e.k, 16, { y0: -40, y1: -112, qs: [1, .6] }), flames(e.k, 5, 26, 6, 180, 4, -96, -44, 22, 2), 'hb', e.k[4]),
      cracks([128, 180], [[84, 186], [172, 184], [110, 224], [146, 226]], e.k[3], 2.6), fire([[128, 190, 34, 22, 0], [80, 184, 30, 11, -8], [176, 184, 28, 11, 8]], e.k), halo(128, 180, 14, '#fff', .9),
      sparks(3, 20, [50, 60, 206, 180], [e.k[4], e.k[3], '#fff'], 2.2)); },
});
const SKN = ['#0a3a2a', '#1c7a5a', '#3ac890', '#a8f4cc', '#f4fffd'], lowClip = (y) => `<clipPath id="lo"><rect x="0" y="${y}" width="256" height="256"/></clipPath>`;
const needle = (k, y0, y1, w, qs = [1, .62, .34, .16]) => aura(k, w, { y0, y1, wf: (t) => Math.pow(1 - t, .7) * (.5 + .5 * Math.min(1, t * 6)), qs });
Object.assign(ART, {
  // CHARGE (neutral, dash): the plain lunge: steel at the head of its own wake, two shock rings thrown round the blade
  'CP-001': () => { const e = E.neutral, g = mid(90, 1.22, 128, 128, 28), R = hoops(e.k, [[-58, 24, 8, 4.4], [-14, 34, 11, 5]]);
    return V('neutral', { seed: 1, hz: 208, temple: [208, 211, .5], glows: [[140, 100, 120, .6]], con: 1 }, '',
      fuse(g, 90, 1.22, aura(e.k, 26, { y0: 72, y1: -112, wf: comet, qs: [1, .7, .44] }) + R.back, R.front + flare(0, -100, 15), 'st', e.k[4])); },
  // ECHO'S REFRAIN (neutral, ring): the rally pulse rings out round the raised blade like the orbits of one note
  'CP-005': () => { const e = E.neutral, g = mid(0, 1.3, 128, 126), A = hoop(e.k, -44, 50, 15, 6, { rot: 22 }), B = hoop(e.k, -44, 50, 15, 6, { rot: -22 }), C = hoop(e.k, -92, 20, 6, 3.4);
    return V('neutral', { seed: 4, glows: [[128, 110, 120, .7]], rays: [128, 70, .12, 16], con: 2 }, '',
      fuse(g, 0, 1.3, aura(e.k, 17, { y0: 12, y1: -116, qs: [1, .62] }) + A.back + B.back + C.back, A.front + B.front + C.front + flare(0, -100, 16), 'st', e.k[4]),
      sparks(2, 12, [50, 30, 206, 160], [e.k[4], e.k[3]], 2)); },
  // HOUNDBREAKER (fire, heavy chop): one heavy crescent of fire comes down with the blade and bursts where the point lands
  'CP-006': () => { const e = E.fire, g = [128, 58], tp = L2W(g, 180, 1.2, 0, -100);
    return V('fire', { seed: 5, glows: [[150, 170, 120, .7]], con: 3, gr: 214 }, '',
      cracks(tp, [[tp[0] - 60, tp[1] + 16], [tp[0] + 44, tp[1] + 10], [tp[0] - 14, tp[1] + 34], [tp[0] + 20, tp[1] + 32]], e.k[3], 2.6),
      fuse(g, 180, 1.2, swoosh(e.k, 92, { side: -1, r: 56, w: 38 }) + licks(e.k, [[-58, -62, -80, -78, 7], [-82, -26, -104, -24, 7]]), '', 'hb', e.k[4]),
      fire([[tp[0] - 22, tp[1] + 8, 40, 13, -12], [tp[0] + 20, tp[1] + 8, 36, 12, 12], [tp[0], tp[1] + 10, 26, 16, 0]], e.k), flare(tp[0], tp[1] - 2, 18),
      sparks(4, 18, [90, 120, 236, 220], [e.k[4], e.k[3], '#fff'], 2.2)); },
  // THE LAST FIRE (fire, ULTIMATE): the raised sword burns as the dawn itself: the sun behind it, the wave of fire ringing out
  'CP-021': () => { const e = E.fire, g = [128, 190], R = hoops(e.k, [[14, 70, 17, 8], [-22, 50, 12, 6]]);
    return V('fire', { seed: 11, sk: [[0, '#1a0610'], [.4, '#6a1414'], [.75, '#e2641f'], [1, '#ffd87a']], glows: [[128, 110, 130, .9, '#ffd87a']], rays: [128, 110, .22, 20, '#ffe89a'], con: -1, stars: 10 }, SN,
      fuse(g, 0, 1.36, sunD(0, -52, 42) + R.back + aura(e.k, 30, { y0: 26, y1: -128, qs: [1, .72, .46, .24] }) + flames(e.k, 8, 42, 10, 0, 6, 10, -96, 22, 10), R.front + flare(0, -100, 22), 'hb', '#fff'),
      sparks(8, 22, [30, 20, 226, 180], [e.k[4], '#fff', e.k[3]], 2.4)); },
  // HELIOS NEEDLE (fire, beam): the sun rides the guard and the blade is its one ray, fire winding down to a needle
  'CP-024': () => { const e = E.fire, g = mid(90, .9, 128, 128, 56), H = helix(e.k, { turns: 3, r0: 19, r1: 7, w: 6.5, y0: -14, y1: -100 });
    return V('fire', { seed: 4, glows: [[80, 130, 110, .7]], con: 2, hz: 212, temple: [208, 215, .5] }, SN,
      fuse(g, 90, .9, rays(0, 6, 46, 12, '#ffe89a', .9, 5, 0, 360, 24) + sunD(0, 6, 24) + aura(e.k, 14, { y0: 0, y1: -112, qs: [1, .6] }) + H.back, H.front + needle(e.k, -78, -164, 9) + flare(0, -160, 10), 'hb', e.k[4])); },
  // STYX PASSAGE (water, portal): the blade comes through the river's gate: spectral behind the ring, steel in front
  'CP-010': () => { const e = E.water, g = mid(90, 1.2, 128, 128, 12), R = hoop(e.k, -16, 50, 17, 8);
    return V('water', { seed: 6, sk: [[0, '#04060f'], [.5, '#0a2030'], [1, '#1c6a70']], glows: [[140, 110, 110, .6]], con: 0 }, '',
      fuse(g, 90, 1.2, aura([e.k[0], e.k[0], e.k[1], e.k[2], e.k[3]], 24, { y0: 82, y1: -30, wf: comet }) + R.back + `<ellipse cx="0" cy="-16" rx="46" ry="15" fill="${e.k[3]}" fill-opacity=".4"/>`, R.front + flare(0, -100, 14), 'hb', e.k[3]),
      sparks(5, 12, [40, 40, 216, 216], [e.k[3], '#fff'], 1.8)); },
  // RIPTIDE STEP (water, dash): the lunge rides one long ribbon of water that winds off the blade
  'CP-027': () => { const e = E.water, g = mid(90, 1.15, 128, 128, 20), H = helix(e.k, { turns: 1.5, r0: 26, r1: 12, w: 9, y0: 66, y1: -96, tilt: .3 });
    return V('water', { seed: 7, sea: 216, glows: [[150, 110, 120, .6]], con: 1 }, '',
      fuse(g, 90, 1.15, aura(e.k, 22, { y0: 80, y1: -112, wf: comet, qs: [1, .6] }) + H.back, H.front + flare(0, -100, 14), 'hb', e.k[3]),
      drops([[210, 80, 4, 60], [196, 136, 3, 80], [60, 110, 3, 70]], e.k[3], e.k[0])); },
  // SPRING OF ASCLEPIUS (water, fountain): the healer's serpent winds up the blade and the spring leaps from its point
  'CP-030': () => { const e = E.water, g = [128, 186], H = helix(SKN, { turns: 2.5, r0: 17, r1: 13, w: 6.5, y0: 16, y1: -80 });
    return V('water', { seed: 5, glows: [[128, 100, 120, .6]], con: 0, sea: 226 }, '',
      rings(128, 222, 40, 8, 2, e.k[3], 1.5, 2.4),
      fuse(g, 0, 1.3, licks(e.k, [[0, -104, -62, -30, 10, .55], [0, -104, 62, -30, 10, -.55], [0, -100, -34, -44, 7, .6], [0, -100, 34, -44, 7, -.6]], 1.3, [1, .66, .36]) + H.back, H.front + `<ellipse transform="translate(17 -86) rotate(-35)" rx="7.5" ry="5" fill="${SKN[2]}" stroke="${SKN[0]}" stroke-width="1.2"/><circle cx="19" cy="-88" r="1.3" fill="${INK}"/>` + flare(0, -102, 12), 'st', e.k[3]),
      drops([[44, 150, 4, 0], [212, 150, 4, 0], [60, 176, 3, 0], [196, 176, 3, 0]], e.k[3], e.k[0])); },
  // UNDERTOW WELL (water, vortex): the blade plunged into the pool it opened; the whirl turns round it and climbs the steel
  'CP-031': () => { const e = E.water, g = [128, 62], vx = vortex(128, 190, 84, 8, .36, e.k, 3, 300, 9), H = helix(e.k, { turns: 1.5, r0: 9, r1: 20, w: 6, y0: -44, y1: -92 });
    return V('water', { seed: 9, glows: [[128, 190, 110, .6]], con: 2 }, lowClip(190),
      `<ellipse cx="128" cy="190" rx="92" ry="34" fill="${e.k[0]}" stroke="${e.k[1]}" stroke-width="2"/>`, vx,
      fuse(g, 180, 1.24, H.back, H.front, 'hb', e.k[3]), `<g clip-path="url(#lo)"><ellipse cx="128" cy="190" rx="30" ry="11" fill="${e.k[0]}"/>${vx}</g>`,
      licks(e.k, [[120, 190, 98, 150, 6, -.3], [136, 190, 160, 154, 6, .3]]), drops([[92, 140, 3, -20], [168, 144, 3, 20]], e.k[3], e.k[0])); },
});
const SH = rgrad('sh', [[0, '#f0dca6'], [.6, '#c2a468'], [1, '#7a5e34']], 'cx=".38" cy=".32" r=".8"'), GK = [G5, G4, G3, G2, G1];
const spear = (x, y0, y1) => `<path d="M${x} ${y0}V${y1}" stroke="${INK}" stroke-width="4.4"/><path d="M${x} ${y0}V${y1}" stroke="${EK[2]}" stroke-width="2.2"/><path d="M${x - 5} ${y1 + 2}L${x} ${y1 - 20}L${x + 5} ${y1 + 2}Z" fill="${EK[3]}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`;
Object.assign(ART, {
  // PILGRIM'S CLEAVE (earth, arc): the broad low sweep: one thick crescent of dust and stone, the blade its front edge
  'CP-003': () => { const e = E.earth, g = [192, 172];
    return V('earth', { seed: 2, glows: [[120, 130, 120, .6]], con: 1, gr: 218 }, '',
      fuse(g, -90, 1.12, swoosh(EK, 124, { r: 60, w: 42 }) + shard(60, -84, 2, 30) + shard(96, -40, 2.4, 70) + shard(104, 8, 2, 110) + shard(84, 50, 1.6, 140) + shard(30, -106, 1.6, 10), flare(0, -100, 12), 'st', e.g),
      sparks(4, 12, [60, 30, 220, 130], [EK[4], EK[3]], 2)); },
  // LABYRINTH THREAD (earth, maze): the planted sword is the spindle: the gold thread winds down it and runs off as the maze's line
  'CP-009': () => { const e = E.earth, g = [128, 54], H = helix(GK, { turns: 4, r0: 13, r1: 15, w: 3.6, y0: -30, y1: -92, tilt: .3 }), M = 'M128 204H164V190H186V214H150V226H206V200H224M128 204H92V190H70V214H106V226H50V200H32';
    return V('earth', { seed: 7, glows: [[128, 150, 120, .6]], con: 3, gr: 184 }, '',
      `<path d="${M}" fill="none" stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><path d="${M}" fill="none" stroke="${G2}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
      fuse(g, 180, 1.24, H.back, H.front, 'st', e.g), `<ellipse cx="128" cy="204" rx="16" ry="6" fill="${e.gr}" stroke="${G2}" stroke-width="2"/>`, halo(128, 200, 12, G1, .7)); },
  // FAULTSTEP (earth, dash): the lunge bursts out of the ground: the ridge of stone breaks up along the blade's own line
  'CP-032': () => { const e = E.earth, g = mid(90, 1.2, 128, 128, 16);
    return V('earth', { seed: 6, glows: [[150, 100, 120, .6]], con: 1, gr: 224, temple: [208, 227, .5] }, '',
      fuse(g, 90, 1.2, aura(EK, 24, { y0: 80, y1: -112, wf: comet, qs: [1, .62] }) + crag(-18, 76, 50, 22, -10, EK[2], EK[0]) + crag(16, 86, 40, 20, 10, EK[2], EK[0]) + crag(-16, 34, 50, 22, -15, EK[2], EK[0]) + crag(17, 44, 54, 22, 13, EK[2], EK[0]), crag(-13, 2, 40, 15, -12, EK[3], EK[1]) + crag(13, 8, 34, 14, 12, EK[3], EK[1]) + flare(0, -100, 14), 'st', e.g),
      sparks(5, 12, [30, 110, 150, 230], [EK[4], EK[3]], 2.2)); },
  // ATLAS STRIKE (earth, hammer): the blow with the world's weight on it: a boulder rides the blade and the ground breaks under the point
  'CP-034': () => { const e = E.earth, g = [128, 62], tp = L2W(g, 180, 1.16, 0, -100);
    return V('earth', { seed: 9, glows: [[150, 170, 120, .6]], con: 3, gr: 212 }, '',
      cracks(tp, [[tp[0] - 64, tp[1] + 14], [tp[0] + 50, tp[1] + 8], [tp[0] - 20, tp[1] + 34], [tp[0] + 24, tp[1] + 30]], EK[3], 2.6), rings(tp[0], tp[1] + 6, 30, 8, 2, EK[3], 1.6, 2.6),
      fuse(g, 180, 1.16, aura(EK, 22, { y0: 36, y1: -40, wf: comet, qs: [1, .6] }), `<path d="M-30 -70L-10 -86L22 -80L33 -54L18 -30L-16 -28L-33 -48Z" fill="${EK[2]}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><path d="M22 -80L33 -54L18 -30L4 -52Z" fill="${EK[0]}"/><path d="M-30 -70L-10 -86L4 -52L-16 -56Z" fill="${EK[3]}"/><path d="M-10 -86L22 -80L4 -52Z" fill="${EK[4]}" fill-opacity=".7"/><path d="M-30 -70L-10 -86L22 -80L33 -54L18 -30L-16 -28L-33 -48ZM-10 -86L4 -52L22 -80M4 -52L18 -30M4 -52L-16 -56L-33 -48M-16 -56L-16 -28" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`, 'st', e.g),
      burst(tp[0], tp[1], 26, EK[4]), sparks(7, 14, [100, 150, 236, 226], [EK[4], EK[3]], 2.4)); },
  // ROOT OF OLYMPUS (earth, roots): the planted blade takes root: living roots wind up it and spread through the ground
  'CP-036': () => { const e = E.earth, g = [128, 52], H = helix(RK, { turns: 2.5, r0: 9, r1: 22, w: 6.5, y0: -22, y1: -94 }), rt = (m, a, b) => horn(bez([128 + m * 8, 206], [128 + m * 30, 196], [128 + m * a, 214], [128 + m * b, 204]), 7, RK, .6), lf = (x, y, a) => feather(x, y, a, 15, 5, '#8fbe5a', '#234a26');
    return V('earth', { seed: 4, glows: [[128, 140, 120, .6, '#b8e08a']], con: 2, gr: 208 }, '',
      rt(-1, 60, 96) + rt(1, 60, 96) + rt(-1, 40, 60) + rt(1, 40, 60),
      fuse(g, 180, 1.24, H.back, H.front + lf(22, -60, 20) + lf(-20, -44, 160) + lf(16, -30, -20), 'st', '#b8e08a'),
      `<ellipse cx="128" cy="210" rx="22" ry="7" fill="${RK[1]}" stroke="${INK}" stroke-width="1.4"/>` + lf(60, 200, -70) + lf(196, 200, -110)); },
  // KAMPE'S STING (wind, mark): the sword is the sting on the monster's curled tail, driven through the mark
  'CP-004': () => { const e = E.wind, g = [128, 98], R = hoop(GK, -90, 24, 9, 4.4);
    return V('wind', { seed: 3, sk: [[0, '#08141e'], [.5, '#17505e'], [1, '#62c6b8']], glows: [[160, 170, 110, .6]], con: 1 }, '',
      fuse(g, 180, 1.08, horn(spiral(36, 34, 13, 36, -230, 180), 10, IK, .5) + R.back, R.front + flare(0, -100, 13), 'hb', '#fff')); },
  // OATH OF THE FURIES (wind, chains): three oath ribbons bound round the one blade, their ends flying
  'CP-012': () => { const e = E.wind, g = mid(0, 1.25, 128, 130), RD = ['#4a0c14', '#8a1c22', '#d84a3a', '#ff9a7a', '#ffe0d0'], A = helix(IK, { turns: 2, r0: 22, r1: 14, w: 5, y0: 10, y1: -70 }), B = helix(RD, { turns: 2, r0: 21, r1: 13, w: 5, y0: -4, y1: -84 }), C = helix(GK, { turns: 2, r0: 20, r1: 12, w: 5, y0: -18, y1: -98 });
    return V('wind', { seed: 6, sk: [[0, '#0a1420'], [.5, '#1c4a5e'], [1, '#62a6b8']], glows: [[128, 110, 120, .5]], con: 3 }, '',
      fuse(g, 0, 1.25, A.back + B.back + C.back + licks(IK, [[14, -70, 50, -92, 5, -.4]]) + licks(RD, [[13, -84, 46, -116, 5, -.3]]) + licks(GK, [[-12, -98, -44, -112, 5, .4]]), A.front + B.front + C.front + flare(0, -100, 12), 'hb', '#fff')); },
  // HERMES' RELAY (wind, dash): the messenger's sword: wings on its guard, the wind streaming off it
  'CP-016': () => { const e = E.wind, g = mid(90, 1.2, 128, 128, 22);
    return V('wind', { seed: 8, glows: [[150, 110, 120, .5]], con: 0, hz: 214, temple: [208, 217, .5] }, '',
      fuse(g, 90, 1.2, aura(IK, 20, { y0: 76, y1: -112, wf: comet, qs: [1, .6] }) + `<g transform="scale(1 -1)">${wings(0, 2, .56, ['#ffffff', '#d4fff0', '#86d6c8'], '#17505e')}</g>`, flare(0, -100, 14), 'hb', '#fff')); },
  // BROKEN CHAIN (wind, chainbreak): the rising blade parts the chain; the two cuts open from it like wings
  'CP-020': () => { const e = E.wind, g = mid(0, 1.25, 128, 132), CH = ['#c8d0dc', '#5a6478'];
    return V('wind', { seed: 4, glows: [[128, 100, 120, .5]], con: 2 }, '',
      fuse(g, 0, 1.25, swoosh(IK, 62, { r: 74, w: 17 }) + swoosh(IK, 62, { side: -1, r: 74, w: 17 }) + chain(bez([-78, -10], [-54, -22], [-30, -40], [-10, -44]), 5, CH[0], CH[1], 1.5) + chain(bez([10, -52], [30, -60], [52, -86], [76, -80]), 5, CH[0], CH[1], 1.5), rays(0, -48, 26, 8, '#fff', .9, 4, 0, 360, 8) + flare(0, -48, 15) + flare(0, -100, 10), 'hb', '#fff')); },
  // ZEPHYR BLINK (wind, dash): the sword leaves as wind: point and edge still steel, the hilt already gone to curls of air
  'CP-037': () => { const e = E.wind, g = mid(90, 1.28, 128, 128, 30);
    return V('wind', { seed: 9, glows: [[150, 100, 120, .5]], con: 1, hz: 216 }, fadeMask('fd', 24, -44),
      fuse(g, 90, 1.28, aura(IK, 16, { y0: 30, y1: -112, qs: [1, .6] }), licks(IK, [[-7, -20, -22, 56, 6, .3], [7, -8, 20, 66, 6, -.3], [0, 0, 2, 80, 5, .1]], 1.2) + curl(-24, 62, 12, -1, 4, '#fff', .95) + curl(24, 74, 11, 1, 4, '#fff', .95) + curl(0, 90, 8, 1, 3, '#fff', .9) + flare(0, -100, 15), 'hb', '#fff', 'fd')); },
  // ANEMOI'S LUNGE (wind, spear): the thrust squeezes the air: pressure rings tighten up the blade into one lance
  'CP-039': () => { const e = E.wind, g = mid(-90, .98, 128, 128, 66), R = hoops(IK, [[-14, 30, 9, 5], [-46, 23, 7, 4.4], [-76, 16, 5, 3.6], [-118, 11, 3.6, 2.6]]);
    return V('wind', { seed: 5, glows: [[100, 100, 120, .5]], con: 0, hz: 218 }, '',
      fuse(g, -90, .98, aura(IK, 15, { y0: 14, y1: -110, qs: [1, .6] }) + R.back, needle(IK, -78, -162, 9) + R.front + flare(0, -158, 10), 'hb', '#fff')); },
  // AEOLUS' BREATH (wind, wings): the raised sword takes wing: the wings grow from its guard and the wind winds up the blade
  'CP-040': () => { const e = E.wind, g = [128, 182], H = helix(IK, { turns: 2, r0: 17, r1: 11, w: 5.5, y0: -12, y1: -96 });
    return V('wind', { seed: 7, glows: [[128, 100, 120, .6]], rays: [128, 60, .12, 14], con: 2 }, '',
      cloud([[20, 232, 30], [70, 238, 26], [128, 240, 26], [186, 238, 26], [236, 232, 30]], 262, '#d4fff0', '#ffffff', .9),
      fuse(g, 0, 1.25, wings(0, -2, .6, ['#ffffff', '#d4fff0', '#86d6c8'], '#17505e') + H.back, H.front + flare(0, -100, 14), 'hb', '#fff')); },
});
const jag = (k, fn, w, seed) => { const r = rnd(seed), p = []; for (let i = 0; i <= 7; i++) { const q = fn(i / 7), j = i && i < 7 ? (i % 2 ? 1 : -1) * (2 + r() * 3) : 0; p.push([q[0] + j, q[1] + j * .5]); } return bolts([[p, w]], k); };
const MIST = ['#2a1450', '#6a4a9a', '#b8a0e0', '#e8dcff', '#ffffff'];
Object.assign(ART, {
  // KERAUNOS PIN (lightning, beam): the sword pins the target and the sky pins the sword: three strikes meet on the pommel and run down the steel
  'CP-044': () => { const e = E.lightning, g = [128, 92], R = hoop(e.k, -92, 30, 10, 4.6);
    return V('lightning', { seed: 4, glows: [[128, 60, 120, .7]], con: 3, gr: 214 }, '',
      fuse(g, 180, 1.14, zap(e.k, [-44, 84], [-2, 30], 3, 6, 4, .16) + zap(e.k, [0, 90], [0, 32], 8, 7, 4, .2) + zap(e.k, [44, 84], [2, 30], 12, 6, 4, .16) + aura(e.k, 13, { y0: 24, y1: -112, qs: [1, .6] }) + R.back, zap(e.k, [0, 24], [0, -100], 5, 2.2, 8, .09) + R.front + flare(0, 28, 15) + flare(0, -100, 11), 'hb', e.k[3]),
      sparks(6, 14, [70, 150, 220, 226], ['#fff', e.k[3]], 1.8)); },
  // STORMHEART (lightning, halo): the storm sits IN the blade: a white heart at its middle, arcs leaping off the charged steel
  'CP-045': () => { const e = E.lightning, g = mid(0, 1.3, 128, 128), O = [0, -50], z = (x, y, sd) => zap(e.k, O, [x, y], sd, 2.6, 4, .2);
    return V('lightning', { seed: 7, glows: [[128, 128, 120, .8]], con: 0 }, '',
      fuse(g, 0, 1.3, aura(e.k, 20, { y0: 14, y1: -118, qs: [1, .7, .42] }) + z(-44, -84, 2) + z(46, -78, 5) + z(-50, -34, 9) + z(48, -22, 4) + z(-30, 4, 6) + z(32, 12, 8), zap(e.k, [0, -104], [0, 6], 3, 2.6, 8, .1) + halo(0, -50, 16, '#fff', .95) + `<circle cx="0" cy="-50" r="11" fill="#fff" stroke="${e.k[2]}" stroke-width="2"/>` + flare(0, -50, 17) + flare(0, -100, 10), 'hb', e.k[3])); },
  // DAWNSTEP (light, dash): the sun comes up on the guard and the sword is its first beam
  'CP-047': () => { const e = E.light, g = mid(90, 1.25, 128, 128, 18);
    return V('light', { seed: 6, glows: [[110, 150, 120, .7]], con: 0, hz: 210, temple: [208, 213, .5] }, SN,
      fuse(g, 90, 1.25, aura(e.k, 26, { y0: 78, y1: -114, wf: comet, qs: [1, .7, .44] }) + rays(0, 2, 50, 14, '#fff6c8', .95, 5, 0, 360, 26) + sunD(0, 2, 25), flare(0, -100, 18), 'hb', '#fff')); },
  // SOLAR JUDGMENT (light, sun): the sun itself holds the sword: the blade is its one ray, brought down on a single point
  'CP-049': () => { const e = E.light, g = [128, 98], tp = L2W(g, 180, 1.18, 0, -100);
    return V('light', { seed: 8, glows: [[90, 60, 120, .8]], con: -1, stars: 10, gr: 220 }, SN,
      rings(tp[0], tp[1] + 6, 26, 7, 2, '#fff6c8', 1.6, 2.4),
      fuse(g, 180, 1.18, rays(0, 40, 62, 14, '#fff6c8', .95, 6, 0, 360, 32) + sunD(0, 40, 31) + aura(e.k, 17, { y0: 30, y1: -116, qs: [1, .7, .44] }), '', 'hb', '#fff'),
      burst(tp[0], tp[1], 24, '#fff6c8'), flare(tp[0], tp[1], 16)); },
  // ELYSIAN CHORUS (light, field): the raised sword stands in its pillar of light, wreathed with the victors' laurel
  'CP-051': () => { const e = E.light, g = [128, 184], R = hoop(GK, -40, 42, 14, 4), lv = (a0, a1, c, ln) => seq(5, (i) => { const a = a0 + (a1 - a0) * (i + .5) / 5, x = 42 * cos(a), y = -40 + 14 * sin(a); return feather(x, y, a + 60, 15, 5, c, ln) + feather(x, y, a + 120, 13, 4.4, c, ln); });
    return V('light', { seed: 4, glows: [[128, 110, 120, .8]], con: 1 }, '',
      soft(`<rect x="92" y="0" width="72" height="230" fill="#fff6c8"/>`, .5), rings(128, 218, 44, 9, 2, '#fff6c8', 1.5, 2.4),
      fuse(g, 0, 1.26, aura(e.k, 22, { y0: 26, y1: -124, qs: [1, .7, .42] }) + R.back + lv(190, 350, '#9ab05a', '#3a4a1a'), R.front + lv(10, 170, '#cfe08a', '#3a4a1a') + flare(0, -100, 16), 'hb', '#fff'),
      sparks(5, 16, [70, 20, 186, 200], ['#fff', G1], 2.2)); },
  // NYXSTEP (dark, dash): the blade comes out of a seam torn in the night, its hilt still inside
  'CP-054': () => { const e = E.dark, g = mid(90, 1.32, 128, 128, 42);
    return V('dark', { seed: 5, glows: [[150, 100, 120, .6]], con: 3, hz: 216, temple: [208, 219, .5] }, fadeMask('fd', 22, -12),
      fuse(g, 90, 1.32, `<path d="${brush(seg([-58, 18], [58, 18]), 16, (t) => leaf(t) * 21 * (1 + .22 * Math.sin(t * 25)) + .2, true)}" fill="#05020a" stroke="${e.k[3]}" stroke-width="2.4" stroke-linejoin="round"/>` + stars(9, 8, [-40, 4, 40, 32], '#fff') + aura(DKW, 17, { y0: 10, y1: -114, qs: [1, .62] }), licks(e.k, [[-9, 6, -24, -52, 7, .25], [9, 6, 24, -60, 7, -.25]]) + flare(0, -100, 14, e.k[4]), 'hb', e.k[2], 'fd')); },
  // ECLIPSE DOMINION (dark, ULTIMATE): the raised sword crosses the eclipsed sun; its dominion closes round it as a dome
  'CP-059': () => { const e = E.dark, g = [128, 194], R = hoop(e.k, 26, 76, 17, 6.5);
    return V('dark', { seed: 9, glows: [[128, 100, 130, .9, '#d0a8ff']], rays: [128, 108, .2, 20, '#d0a8ff'], con: -1, stars: 14 }, '',
      fuse(g, 0, 1.36, `<path d="M-76 26A76 104 0 0 1 76 26Z" fill="${e.k[2]}" fill-opacity=".16" stroke="${e.k[3]}" stroke-width="2.4"/>` + R.back + halo(0, -62, 50, '#f4e8ff', .9) + rays(0, -62, 66, 16, '#f4e8ff', .9, 4, 0, 360, 40) + `<circle cx="0" cy="-62" r="40" fill="#05020a" stroke="${e.k[4]}" stroke-width="2.2"/>` + flare(-28, -90, 12), R.front + flare(0, -100, 20, e.k[4]), 'hb', e.k[3]),
      sparks(6, 18, [30, 30, 226, 200], [e.k[4], e.k[3]], 2.2)); },
});
const Z = 1;
Object.assign(ART, {
  // HEARTHGUARD (fire, buff): the sword raised in a guard wreathed in embers; the hearth's shield
  'CP-002': () => { const e = E.fire;
    return iconZ(1.06, 'fire', rgrad('sh', [[0, '#ffd89a'], [.55, '#d2601e'], [1, '#6a1410']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#5a1414'], [1, '#2a0a0e']]),
      bk('fire', { seed: 2, con: 1, glows: [[128, 140, 120, .6]], rays: [128, 138, .1], hz: 204 }),
      fire([[62, 238, 84, 22, -8], [96, 242, 124, 26, 8], [160, 242, 124, 26, -8], [194, 238, 84, 22, 8]], e.k),
      halo(128, 138, 58, '#ffb03a', .7), shield(128, 138, 52, 'sh', '#6a1410', boss(128, 138, 23, 'gm', `<path d="${flameD(128, 153, 28, 18, 3)}" fill="${e.k[2]}" stroke="${INK}" stroke-width="1.2"/><path d="${flameD(128, 152, 17, 10, 1)}" fill="${e.k[4]}"/>`)),
      seq(10, (i) => { const a = i * 36 + 10, x = 128 + 68 * cos(a), y = 138 + 68 * sin(a); return `<path d="M${P(x, y - 5)}L${P(x + 3, y)}L${P(x, y + 5)}L${P(x - 3, y)}Z" fill="${i % 2 ? e.k[4] : e.k[3]}" stroke="${e.k[0]}" stroke-width=".7"/>`; }),
      fire([[110, 250, 40, 14, -5], [146, 250, 40, 14, 5]], e.k, 1), sparks(2, 26, [36, 40, 220, 220], [e.k[4], e.k[3], '#fff'], 1.8)); },
  // TIDE REVERSAL (water, area): a wide crest of water slashed across the foes, two waves that push them away
  'CP-007': () => { const e = E.water, W = 'M0 256V186C36 170 62 138 96 110C128 84 168 86 184 110C196 130 186 150 168 148C180 140 180 126 170 118C148 104 126 132 122 168C118 200 160 214 256 208V256Z';
    return iconZ(Z, 'water', grad('wv', [[0, '#3ac8c8'], [.5, '#127888'], [1, '#062a3a']]) + grad('wb', [[0, '#1c8a98'], [1, '#07303e']]),
      bk('water', { seed: 7, con: 0, glows: [[150, 120, 120, .5]] }), moon(196, 60, 15, '#e4fffb', -30),
      `<g transform="translate(-30 -24) scale(1.25 1)"><path d="${W}" fill="url(#wb)" stroke="${INK}" stroke-width="2"/></g>`,
      `<path d="${W}" fill="url(#wv)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M14 196C50 176 76 146 106 122C130 104 158 100 172 112" fill="none" stroke="#a8f4ec" stroke-width="2.4" stroke-linecap="round"/><path d="M30 222C70 196 90 170 112 150M60 236C86 216 100 200 110 184" fill="none" stroke="#a8f4ec" stroke-opacity=".5" stroke-width="1.6" stroke-linecap="round"/>`,
      foam(bez([96, 108], [128, 82], [172, 84], [186, 112]), 9, 3.4, 3), foam(bez([186, 112], [198, 134], [184, 152], [166, 148]), 5, 2.6, 5), foam(bez([60, 118], [80, 96], [110, 78], [140, 76]), 6, 2.2, 9),
      `<path d="${brush(spiral(150, 170, 74, 74, 178, 262), 14, (t) => leaf(t) * 4)}" fill="#f4fffd" fill-opacity=".9"/>`,
      drops([[206, 96, 6, 20], [222, 128, 5, 30], [150, 60, 5, 0], [112, 58, 4, -10]], '#a8f4ec', '#0f6f78'), sparks(7, 18, [40, 50, 220, 200], ['#fff', '#a8f4ec'], 1.6)); },
  // MIRROR VERDICT (light, utility): a cut in the air leaves a reflected silhouette; the next hit strikes twice
  'CP-008': () => { const e = E.light;
    return iconZ(Z, 'light', rgrad('mr', [[0, '#ffffff'], [.5, '#d8e8ff'], [1, '#8a9ad8']], 'cx=".4" cy=".3" r=".9"'), bk('light', { seed: 8, con: 4, glows: [[128, 124, 120, .6]], rays: [128, 124, .09] }),
      halo(128, 122, 60, '#fff6d0', .7), `<ellipse cx="128" cy="120" rx="62" ry="78" fill="url(#gd)" stroke="${INK}" stroke-width="2.2"/><ellipse cx="128" cy="120" rx="53" ry="69" fill="url(#mr)" stroke="${G5}" stroke-width="1.6"/>`,
      seq(14, (i) => `<circle cx="${n1(128 + 57.5 * cos(i * 25.7))}" cy="${n1(120 + 73.5 * sin(i * 25.7))}" r="1.8" fill="${G1}" stroke="${G5}" stroke-width=".6"/>`),
      `<path d="M96 80L120 62M100 104L142 70" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-opacity=".8"/>`,
      `<path d="M120 196H136L140 222H116Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/><path d="M108 222H148V229H108Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.6"/>`,
      `<g opacity=".5" transform="translate(256 0) scale(-1 1)">${cres(128, 236, 120, -122, -66, 8, E.light.k)}</g>`, cres(128, 236, 120, -122, -66, 10, E.light.k), flare(128, 124, 15),
      sparks(8, 20, [50, 40, 206, 200], ['#fff', G1, G2], 1.6)); },
  // THREEFOLD ROAR (fire, area): three slashes, three cones of flame from the same facing
  'CP-011': () => { const e = E.fire, cone = (a, q) => `<g transform="rotate(${a} 128 196) translate(128 196) scale(${q}) translate(-128 -196)">${fire([[128, 196, 128, 28, 0], [112, 192, 78, 15, -10], [144, 192, 78, 15, 10]], e.k)}</g>`;
    return iconZ(Z, 'fire', '', bk('fire', { seed: 11, con: [0, 1], glows: [[128, 140, 125, .65]], hz: 206, gr: 228 }),
      halo(128, 180, 44, '#ffb03a', .8), cone(-44, .86), cone(44, .86), cone(0, 1),
      `<g fill="none" stroke="${G1}" stroke-linecap="round" stroke-opacity=".9"><path d="${line(spiral(128, 196, 58, 58, -128, -52), 10)}" stroke-width="2.2"/><path d="${line(spiral(128, 196, 84, 84, -122, -58), 10)}" stroke-width="1.6"/></g>`,
      flare(128, 126, 13), sparks(11, 30, [40, 50, 216, 200], [e.k[4], e.k[3], '#fff'], 2)); },
  // KING'S BOUNDARY (dark, buff): the sword raised draws a spectral boundary round her (the king of the dead's)
  'CP-013': () => { const e = E.dark, wisp = (x, y, h) => `<path d="${flameD(x, y, h, h * .42, 2)}" fill="${e.k[3]}" stroke="${e.k[1]}" stroke-width="1"/><path d="${flameD(x, y - 1, h * .5, h * .2, 1)}" fill="#fff"/>`;
    return iconZ(1.12, 'dark', '', bk('dark', { seed: 13, con: [2, 3], box: [8, 10, 248, 110], glows: [[128, 160, 125, .6]], gr: 212 }),
      halo(128, 170, 60, '#9a5ad8', .6), dome(128, 200, 82, '#9a5ad8', e.k[3], .2), wisp(48, 204, 22) + wisp(88, 216, 20) + wisp(168, 216, 20) + wisp(208, 204, 22),
      `<path d="M100 78L104 48L116 64L128 40L140 64L152 48L156 78Z" fill="url(#gd)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M100 78H156V86H100Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.8"/><circle cx="128" cy="68" r="4" fill="${e.k[2]}" stroke="${INK}" stroke-width="1"/><circle cx="110" cy="72" r="2.4" fill="${e.k[3]}" stroke="${INK}" stroke-width=".8"/><circle cx="146" cy="72" r="2.4" fill="${e.k[3]}" stroke="${INK}" stroke-width=".8"/>`,
      flare(128, 106, 12, '#f4e8ff'), sparks(13, 22, [40, 40, 216, 210], ['#f4e8ff', e.k[3], G2], 1.6)); },
  // FLOODBORN MERCY (water, area): a spin with the sword whips a spiralling flood round her, four hits
  'CP-014': () => { const e = E.water;
    return iconZ(Z, 'water', '', bk('water', { seed: 14, con: 4, glows: [[128, 134, 125, .6]], rays: [128, 134, .08] }),
      halo(128, 134, 60, '#3ac8c8', .7), vortex(128, 136, 16, 92, .86, e.k, 4, 250, 9, 20),
      foam(spiral(128, 136, 88, 96, 0, 360, .86), 16, 2.4, 2),
      `<path d="${brush(spiral(128, 150, 30, 14, 10, 200, .4), 16, (t) => leaf(t) * 4)}" fill="#f4fffd" stroke="#3ac8c8" stroke-width=".8"/>`,
      drops([[128, 40, 7, 0], [218, 134, 7, 90], [128, 226, 7, 180], [38, 134, 7, 270]], '#a8f4ec', '#0f6f78'), flare(128, 84, 13), sparks(14, 20, [40, 40, 216, 216], ['#fff', '#a8f4ec'], 1.6)); },
  // SENTINEL'S LESSON (earth, buff): the sword held in an angular guard; a block, then the answer
  'CP-015': () => { const e = E.earth, tp = [150, 116];
    return iconZ(1.1, 'earth', grad('pl', [[0, '#e8d49a'], [.5, '#b89a62'], [1, '#6a5230']]) + grad('pd', [[0, '#a08656'], [1, '#463420']]),
      bk('earth', { seed: 15, con: 4, glows: [[128, 130, 125, .6]], rays: [128, 130, .1, 16, G2], gr: 222 }),
      column(46, 218, 96, 18, EK[2], EK[1]), column(210, 218, 96, 18, EK[2], EK[1]),
      halo(128, 132, 56, '#f0cf78', .6),
      `<path d="M128 62L180 86V150L128 200L76 150V86Z" fill="url(#gd)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M128 72L172 92V146L128 188Z" fill="url(#pd)"/><path d="M128 72L84 92V146L128 188Z" fill="url(#pl)"/><path d="M128 72L172 92V146L128 188L84 146V92Z" fill="none" stroke="${G5}" stroke-width="1.5" stroke-linejoin="round"/><path d="M128 72V188" stroke="${G5}" stroke-width="1.2"/>`,
      `<path d="M108 158L128 100L148 158" fill="none" stroke="${INK}" stroke-width="10" stroke-linejoin="miter"/><path d="M108 158L128 100L148 158" fill="none" stroke="url(#gd)" stroke-width="6" stroke-linejoin="miter"/>`,
      burst(150, 116, 30, G1, 0, 360), flare(150, 116, 14),
      sparks(15, 20, [50, 50, 206, 210], [G1, G2, '#fff'], 1.6)); },
  // UNBROKEN VOW (light, buff): a golden oath loop traced with the blade; it heals and shields
  'CP-018': () => { const e = E.light, kn = (t) => { const a = t * Math.PI * 2, q = 1 + Math.sin(a) * Math.sin(a); return [128 + 78 * Math.cos(a) / q, 128 + 104 * Math.sin(a) * Math.cos(a) / q]; }, half = (a, b) => (t) => kn(a + (b - a) * t);
    const rib = (f) => `<path d="${brush(f, 26, () => 7)}" fill="${INK}"/><path d="${brush(f, 26, () => 5.2)}" fill="url(#gd)"/><path d="${brush(f, 26, () => 1.2)}" fill="#fff" fill-opacity=".8"/>`;
    return iconZ(1.1, 'light', '', bk('light', { seed: 18, con: [0, 1], glows: [[128, 128, 125, .7]], rays: [128, 128, .12, 20] }),
      halo(128, 128, 70, '#fff6d0', .7), `<circle cx="128" cy="128" r="88" fill="none" stroke="${G1}" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="2 5"/>`,
      rib(half(.02, .48)), rib(half(.52, .98)),
      seq(6, (i) => star4(128 + 88 * cos(i * 60 + 30), 128 + 88 * sin(i * 60 + 30), 5, '#fff')),
      `<path d="M62 70h4v-4h4v4h4v4h-4v4h-4v-4h-4zM186 178h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`,
      flare(128, 84, 15), sparks(18, 22, [40, 40, 216, 216], ['#fff', G1, G2], 1.6)); },
  // WAR WITHOUT WITNESS (earth, area): the sword raised calls a short-lived bronze phalanx that advances and strikes three times
  'CP-019': () => { const e = E.earth, sp = (x, y, l) => `<path d="M${x} ${y}l${n1(l * .34)} ${n1(-l * .94)}" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/><path d="M${x} ${y}l${n1(l * .34)} ${n1(-l * .94)}" stroke="${G4}" stroke-width="2.4" stroke-linecap="round"/><path transform="translate(${n1(x + l * .34)} ${n1(y - l * .94)}) rotate(20)" d="M0-16L5-2L0 2L-5-2Z" fill="url(#st)" stroke="${INK}" stroke-width="1.3"/>`;
    const lam = (x, y, s) => `<path d="M${x - 8 * s} ${y + 10 * s}L${x} ${y - 11 * s}L${x + 8 * s} ${y + 10 * s}" fill="none" stroke="${INK}" stroke-width="${6.4 * s}"/><path d="M${x - 8 * s} ${y + 10 * s}L${x} ${y - 11 * s}L${x + 8 * s} ${y + 10 * s}" fill="none" stroke="url(#gd)" stroke-width="${3.6 * s}"/>`;
    return iconZ(1.08, 'earth', rgrad('sh', [[0, '#f0c890'], [.6, '#b87a3a'], [1, '#6a3c1a']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#7a2a1e'], [1, '#3a100c']]),
      bk('earth', { seed: 19, con: [0, 1], glows: [[128, 120, 125, .65]], rays: [128, 60, .12, 16, G2], gr: 214 }),
      sp(58, 190, 104) + sp(92, 190, 116) + sp(150, 190, 116) + sp(184, 190, 104), halo(128, 70, 30, G1, .8), flare(128, 54, 14),
      shield(70, 172, 30, 'sh', '#6a3c1a', boss(70, 172, 13, 'gm', lam(70, 172, .6))), shield(186, 172, 30, 'sh', '#6a3c1a', boss(186, 172, 13, 'gm', lam(186, 172, .6))), shield(128, 182, 36, 'sh', '#6a3c1a', boss(128, 182, 16, 'gm', lam(128, 182, .75))),
      cloud([[44, 216, 9], [62, 212, 8], [196, 212, 8], [214, 216, 9]], 216, '#c8aa6c', G1, .6), sparks(19, 20, [40, 40, 216, 140], [G1, G2, '#fff'], 1.6)); },
  // ASHEN VORTEX (fire, utility): a spin with the sword makes a fire whirl that draws foes in
  'CP-026': () => { const e = E.fire, lv = [[204, 24], [178, 36], [150, 50], [120, 64], [90, 78]];
    return iconZ(Z, 'fire', '', bk('fire', { seed: 26, con: 0, glows: [[128, 150, 120, .6]], hz: 206, gr: 222 }),
      halo(128, 206, 50, '#ff6a22', .8), lv.map(([y, r]) => `<path d="${brush(spiral(128, y, r, r, 190, 350, .3), 14, (t) => leaf(t) * (3 + r * .07))}" fill="${e.k[1]}" stroke="${e.k[0]}" stroke-width="1"/>`).join(''),
      lv.map(([y, r], i) => cres(128, y, r, 12 + i * 6, 168 + i * 6, 3.6 + r * .08, e.k, .3)).join(''),
      rings(128, 214, 30, 6, 2, e.k[4], 1.7, 2.2),
      `<g fill="#5a4a4a" stroke="${INK}" stroke-width=".6">${seq(12, (i) => { const r = rnd(i * 13 + 5), x = 34 + r() * 188, y = 70 + r() * 130, s = 2 + r() * 3; return `<path d="M${P(x, y)}l${n1(s)} ${n1(-s * .6)}l${n1(s * .4)} ${n1(s)}l${n1(-s)} ${n1(s * .5)}z"/>`; })}</g>`,
      sparks(26, 28, [40, 50, 216, 210], [e.k[4], e.k[3], '#fff'], 2)); },
  // AEGEAN BREAKER (water, area): two crescent waves of water slashed from the blade
  'CP-028': () => { const e = E.water;
    return iconZ(Z, 'water', '', bk('water', { seed: 28, con: 1, glows: [[110, 130, 125, .5]], sea: 216, temple: [48, 214, .5] }),
      `<g transform="translate(256 0) scale(-1 1)">${glow(`<path d="${brush(spiral(74, 200, 112, 112, -84, -6), 14, (t) => leaf(t) * 28)}" fill="#3ac8c8"/>`, .6)}${cres(74, 200, 136, -74, -14, 13, e.k)}${foam(spiral(74, 200, 147, 147, -70, -18), 9, 2.6, 2)}${cres(74, 200, 98, -80, -8, 11, e.k)}${foam(spiral(74, 200, 107, 107, -74, -14), 7, 2.4, 6)}</g>`,
      drops([[60, 80, 6, -30], [40, 128, 5, -50], [108, 52, 5, -10]], '#a8f4ec', '#0f6f78'), sparks(28, 18, [40, 50, 200, 200], ['#fff', '#a8f4ec'], 1.6)); },
  // TITAN'S QUARRY (earth, area): the sword driven into the floor erupts three rows of stone
  'CP-033': () => { const e = E.earth, row = (m) => crag(128 + m * 34, 204, 34, 24, m * 8, EK[2], EK[0]) + crag(128 + m * 60, 222, 54, 32, m * 13, EK[2], '#544024') + crag(128 + m * 88, 242, 76, 40, m * 16, EK[3], '#544024');
    return iconZ(Z, 'earth', '', bk('earth', { seed: 33, con: 1, glows: [[128, 170, 125, .65]], hz: 160 }),
      ground([[0, 176], [256, 176]], '#2a1e12', e.ed, .5), cracks([128, 190], [[70, 200], [128, 240], [186, 200], [40, 186], [216, 186]], '#f0cf78', 1.6, 4),
      row(-1), row(1), burst(128, 190, 40, '#f0cf78'),
      crag(128, 232, 34, 28, 0, EK[3], EK[1]) + crag(128, 262, 46, 38, 0, EK[3], '#544024'),
      shard(84, 130, 1.4, -20) + shard(172, 124, 1.3, 25) + shard(60, 160, 1, 30) + shard(198, 158, 1.1, -30), sparks(33, 22, [50, 70, 206, 200], [G1, G2, '#fff'], 1.7)); },
  // GAIA'S BASTION (earth, buff): a guard with the sword that raises a shield; the aspis before the planted blade, the crags risen round it
  'CP-035': () => iconZ(Z, 'earth', rgrad('sh', [[0, '#f0dca6'], [.6, '#c2a468'], [1, '#7a5e34']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#c8f08a'], [.5, '#5f9a48'], [1, '#234a26']], 'cx=".4" cy=".35" r=".75"') + grad('au', [[0, '#f4ffb0'], [1, '#7fae5a']]),
    bk('earth', { seed: 5, con: 1, box: [6, 8, 250, 96], glows: [[128, 134, 125, .7], [128, 236, 90, .4, '#8fbe5a']], rays: [128, 134, .13, 18, G2] }),
    crag(20, 262, 150, 62, 10, '#7c6640', '#382a18'), crag(236, 262, 150, 62, -10, '#7c6640', '#382a18'), crag(62, 262, 190, 66, 10, '#b89a62', '#544024'), crag(194, 262, 190, 66, -10, '#b89a62', '#544024'), crag(100, 262, 96, 50, 4, '#9c8252', '#463420'), crag(156, 262, 96, 50, -4, '#9c8252', '#463420'),
    halo(128, 136, 58, '#e8f0a0', .6),
    shield(128, 138, 52, 'sh', G5, boss(128, 138, 23, 'gm', `<path d="M109 149L120 131L124.5 138L132 124L147 149Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M132 124L128.4 133L133 136.6L135.6 131Z" fill="#fff" fill-opacity=".85"/>`)),
    `<g fill="none" stroke="url(#au)"><circle cx="128" cy="138" r="66" stroke-width="1.6" stroke-opacity=".9"/><circle cx="128" cy="138" r="72" stroke-width=".8" stroke-opacity=".5" stroke-dasharray="3 5"/></g>`,
    seq(6, (i) => star4(128 + 66 * cos(i * 60 - 30), 138 + 66 * sin(i * 60 - 30), 5, '#f4ffb0')),
    shard(50, 90, 1.5, -20) + shard(206, 84, 1.3, 25) + shard(42, 156, 1, 30) + shard(216, 150, 1.1, -30) + shard(88, 52, .9, 10) + shard(172, 60, 1, -14),
    crag(38, 270, 62, 60, -8, '#c8aa6c', '#5a4428'), crag(218, 270, 62, 60, 8, '#c8aa6c', '#5a4428'),
    `<g fill="none" stroke="#9fd06a" stroke-width="1.6" stroke-linecap="round"><path d="M20 238Q26 226 36 220M58 240Q52 230 44 224M198 240Q204 230 212 224M236 238Q230 226 220 220"/></g>`,
    sparks(5, 24, [40, 40, 216, 230], ['#f4ffb0', G2, '#fff'], 1.6)),
  // BOREAS CRESCENT (wind, area): three sweeping blades of the north wind
  'CP-038': () => { const e = E.wind, fl = (x, y, r) => `<path d="M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}M${n1(x - r * .7)} ${n1(y - r * .7)}L${n1(x + r * .7)} ${n1(y + r * .7)}M${n1(x - r * .7)} ${n1(y + r * .7)}L${n1(x + r * .7)} ${n1(y - r * .7)}" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>`;
    return iconZ(Z, 'wind', '', bk('wind', { seed: 38, con: 1, sk: [[0, '#0a1630'], [.45, '#1c4a78'], [.8, '#6ab4d8'], [1, '#e4f8ff']], glows: [[140, 128, 120, .6]], hz: 214, temple: [208, 210, .5] }),
      glow(`<path d="${brush(spiral(40, 132, 110, 110, -40, 40), 12, (t) => leaf(t) * 34)}" fill="#bfeaf4"/>`, .6),
      cres(30, 132, 172, -24, 24, 9, IK), cres(26, 132, 136, -32, 32, 11, IK), cres(22, 132, 98, -40, 40, 12, IK),
      fl(84, 70, 6) + fl(196, 60, 5) + fl(176, 190, 6) + fl(118, 204, 4) + fl(214, 150, 4),
      sparks(38, 22, [50, 50, 216, 206], ['#fff', '#eafcff'], 1.6)); },
  // CYCLONE OF THE ISLES (wind, utility): the sword spun raises a cyclone that draws foes in
  'CP-041': () => { const e = E.wind, lv = [[202, 16, 0], [180, 26, 5], [156, 38, -4], [130, 52, 6], [104, 66, -3], [80, 80, 2]];
    return iconZ(Z, 'wind', grad('cw', [[0, '#ffffff'], [1, '#9fe0d2']]), bk('wind', { seed: 41, con: -1, stars: 10, glows: [[128, 120, 120, .55]], sea: 212 }),
      `<path d="M0 213V206L20 203L44 199L62 207L78 213ZM184 213L204 202L228 198L256 205V213Z" fill="${e.hz}" stroke="${e.ed}" stroke-opacity=".5"/>` + temple(40, 201, .42, e.hz),
      lv.map(([y, r, x]) => `<path d="${brush(spiral(128 + x, y, r, r, 190, 350, .3), 14, (t) => leaf(t) * (3 + r * .06))}" fill="${e.k[1]}" stroke="${e.k[0]}" stroke-width="1"/>`).join(''),
      lv.map(([y, r, x], i) => cres(128 + x, y, r, 10 + i * 5, 170 + i * 5, 3.4 + r * .07, e.k, .3)).join(''),
      cloud([[62, 66, 16], [90, 58, 20], [128, 54, 22], [166, 58, 20], [194, 66, 16]], 62, 'url(#cw)', '#fff', .95),
      rings(128, 212, 26, 5, 2, '#fff', 1.7, 2), sparks(41, 22, [40, 80, 216, 206], ['#fff', '#d4fff0'], 1.6)); },
  // IONIAN STORM CAGE (lightning, utility): the sword raised builds an electric cage
  'CP-046': () => { const e = E.lightning, top = [128, 62], foot = [[52, 196], [84, 207], [128, 211], [172, 207], [204, 196]];
    return iconZ(Z, 'lightning', '', bk('lightning', { seed: 46, con: [2, 3], box: [8, 20, 248, 120], glows: [[128, 140, 125, .65]], gr: 214 }),
      `<path d="M50 196A78 134 0 0 1 206 196Z" fill="#8a8aff" fill-opacity=".16"/>`,
      bolts([[boltPts(top, [90, 186], 3, 5, .07), 3], [boltPts(top, [166, 186], 4, 5, .07), 3]], e.k),
      halo(128, 150, 30, '#b9b4ff', .7), bolts(foot.map((f, i) => [boltPts(top, f, i * 9 + 2, 6, i === 2 ? .05 : .09), 4.4]), e.k),
      `<g fill="none"><ellipse cx="128" cy="198" rx="78" ry="14" stroke="${INK}" stroke-width="6"/><ellipse cx="128" cy="198" rx="78" ry="14" stroke="url(#gd)" stroke-width="3.4"/><ellipse cx="128" cy="142" rx="63" ry="10" stroke="${e.k[3]}" stroke-width="1.6" stroke-opacity=".8"/><ellipse cx="128" cy="98" rx="38" ry="6" stroke="${e.k[3]}" stroke-width="1.4" stroke-opacity=".7"/></g>`,
      `<circle cx="128" cy="60" r="8" fill="url(#gd)" stroke="${INK}" stroke-width="1.6"/>`, flare(128, 60, 16),
      sparks(46, 22, [50, 60, 206, 206], ['#fff', '#cfcaff', G2], 1.6)); },
  // APOLLO'S PRISM (light, area): the sword brought down splits a bright beam into three fans
  'CP-048': () => { const e = E.light, fan = (x0, x1, c) => `<path d="M128 166L${x0} 246H${x1}Z" fill="${c}" fill-opacity=".78" stroke="#fff" stroke-opacity=".7" stroke-width="1"/>`;
    return iconZ(1.12, 'light', grad('pa', [[0, '#ffffff'], [1, '#bfe8ff']]) + grad('pb', [[0, '#d8c8ff'], [1, '#7a8ad8']]), bk('light', { seed: 48, con: [2, 3], sk: [[0, '#140e2c'], [.5, '#3a2a5a'], [.85, '#8a5a7a'], [1, '#e8b080']], glows: [[128, 150, 120, .6]] }),
      glow(`<path d="M128 166L30 246H226Z" fill="#fff6d0"/>`, .7), fan(34, 86, '#ffd45a') + fan(102, 154, '#ffffff') + fan(170, 222, '#8fe0ff'),
      glow(`<path d="M128 30V124" stroke="#fff" stroke-width="18"/>`, .8), `<path d="M128 18V122" stroke="${INK}" stroke-width="10"/><path d="M128 18V122" stroke="#fff6d0" stroke-width="6"/><path d="M128 18V122" stroke="#fff" stroke-width="2.4"/>`,
      `<path d="M128 118L174 186H82Z" fill="url(#pa)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M128 118L174 186H138Z" fill="url(#pb)"/><path d="M128 118L138 186M128 118L174 186H82Z" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M122 136L96 178" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,
      flare(128, 124, 16), sparks(48, 22, [40, 40, 216, 230], ['#fff', G1, '#bfe8ff'], 1.6)); },
  // AEGIS OF DAWN (light, buff): the sword held in a guard of dawn light; the sun's shield
  'CP-050': () => { const e = E.light;
    return iconZ(1.16, 'light', SN + rgrad('sh', [[0, '#ffffff'], [.6, '#ffe9a0'], [1, '#d89a2e']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#fff6c8'], [1, '#ffab2e']]),
      bk('light', { seed: 50, con: 1, glows: [[128, 136, 125, .75]], rays: [128, 136, .13, 20, G1] }),
      cloud([[6, 222, 22], [46, 230, 18], [88, 236, 14], [128, 240, 12], [168, 236, 14], [210, 230, 18], [250, 222, 22]], 256, '#e8a070', '#fff6d0', .85),
      halo(128, 134, 60, '#fff6d0', .8), laurel(128, 134, 68, 30, 86, 5, G3, INK, 15), laurel(128, 134, 68, 150, 94, 5, G3, INK, 15),
      shield(128, 134, 52, 'sh', '#ad7430', boss(128, 134, 23, 'gm', rays(128, 134, 20, 12, '#d8701e', 1, 7, 0, 360, 10) + `<circle cx="128" cy="134" r="9" fill="#fff" stroke="#d8701e" stroke-width="1.6"/>`)),
      seq(8, (i) => star4(128 + 76 * cos(i * 45 - 100), 134 + 76 * sin(i * 45 - 100), i % 2 ? 4 : 6, '#fff')), sparks(50, 22, [40, 40, 216, 216], ['#fff', G1, G2], 1.6)); },
  // CROWN OF DAYBREAK (light, ULTIMATE): the sword raised and brought down summons a dawn halo, six waves
  'CP-052': () => { const e = E.light;
    return iconZ(Z, 'light', SN + blade2('hu', '#ffffff', G1, '#ffd45a', '#d8801e'), bk('light', { seed: 52, con: -1, stars: 12, box: [6, 6, 250, 50], sk: [[0, '#2a1438'], [.25, '#8a3a50'], [.5, '#f0903a'], [.7, '#ffd870'], [1, '#fff6d0']], glows: [[128, 120, 150, .95, '#fff6d0']] }),
      rays(128, 120, 240, 24, '#fff', .26, 3.6, 0, 360, 50),
      cloud([[6, 222, 22], [46, 230, 18], [88, 236, 14], [128, 240, 12], [168, 236, 14], [210, 230, 18], [250, 222, 22]], 256, '#f0a060', '#fff6d0', .85),
      sunD(128, 120, 46), seq(6, (i) => { const a = -150 + i * 24, c = [128 + 52 * cos(a), 120 + 52 * sin(a)]; return `<path d="M${P(c[0] + 9 * cos(a + 90), c[1] + 9 * sin(a + 90))}L${P(128 + 92 * cos(a), 120 + 92 * sin(a))}L${P(c[0] + 9 * cos(a - 90), c[1] + 9 * sin(a - 90))}Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><circle cx="${n1(128 + 96 * cos(a))}" cy="${n1(120 + 96 * sin(a))}" r="3.6" fill="#fff" stroke="${G4}" stroke-width="1"/>`; }),
      `<path d="${line(spiral(128, 120, 52, 52, -170, -10), 16)}" fill="none" stroke="${INK}" stroke-width="9"/><path d="${line(spiral(128, 120, 52, 52, -170, -10), 16)}" fill="none" stroke="url(#gd)" stroke-width="5.6"/>`,
      laurel(128, 124, 70, 20, 84, 6, G2, INK, 16), laurel(128, 124, 70, 160, 96, 6, G2, INK, 16),
      rings(128, 212, 34, 6, 3, '#fff', 1.5, 3.2),
      glow(`<path d="M128 84V196" stroke="#fff" stroke-width="26"/>`, .8), flare(128, 80, 24),
      sparks(52, 36, [30, 30, 226, 226], ['#fff', G1, G2], 1.9)); },
  // OBSIDIAN RAKE (dark, area): three broad violet cuts through the foes
  'CP-055': () => { const e = E.dark, cut = (o, w) => { const f = bez([196 - o, 40 + o * .3], [150 - o, 90 + o * .2], [110 - o, 140 + o * .2], [84 - o * .7, 214 - o * .4]); return glow(`<path d="${brush(f, 16, (t) => leaf(t) * w * 1.5)}" fill="#9a5ad8"/>`, .6) + `<path d="${brush(f, 16, (t) => leaf(t) * w)}" fill="${e.k[2]}" stroke="${INK}" stroke-width="1.6"/><path d="${brush(f, 16, (t) => leaf(t) * w * .55)}" fill="${e.k[3]}"/><path d="${brush(f, 16, (t) => leaf(t) * w * .2)}" fill="#fff"/>`; };
    const ob = (x, y, s, a) => shard(x, y, s, a, '#6a4aa8', '#140a24');
    return iconZ(Z, 'dark', '', bk('dark', { seed: 55, con: 2, glows: [[120, 130, 125, .6]], hz: 216 }), moon(52, 60, 14, '#f4e8ff', 30),
      cut(-34, 9), cut(8, 11), cut(50, 9), ob(60, 190, 2, -20) + ob(206, 96, 1.8, 30) + ob(150, 60, 1.4, 0) + ob(100, 216, 1.4, 20) + ob(210, 150, 1.2, -30), sparks(55, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3]], 1.6)); },
  // NIGHT'S AEGIS (dark, buff): the sword held in a guard of shadow; the night's shield
  'CP-057': () => { const e = E.dark;
    return iconZ(1.16, 'dark', rgrad('sh', [[0, '#8a6ad0'], [.6, '#3a2070'], [1, '#140a2a']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#1e1040'], [1, '#07040e']]),
      bk('dark', { seed: 57, con: 0, glows: [[128, 130, 125, .65]], rays: [128, 130, .08] }),
      horn(bez([40, 210], [20, 150], [60, 100], [44, 60]), 9, DKW, .6) + horn(bez([216, 210], [236, 150], [196, 100], [212, 60]), 9, DKW, .6) + horn(bez([76, 226], [50, 200], [70, 170], [56, 150]), 6, DKW, .6) + horn(bez([180, 226], [206, 200], [186, 170], [200, 150]), 6, DKW, .6),
      halo(128, 130, 58, '#9a5ad8', .7), shield(128, 130, 52, 'sh', '#d0a8ff', boss(128, 130, 23, 'gm', moon(126, 130, 13, '#f4e8ff', -30) + star4(140, 122, 4.4, '#fff') + star4(137, 140, 3, '#fff') + star4(144, 132, 2.4, '#fff'))),
      flare(128, 74, 12, '#f4e8ff'), sparks(57, 22, [40, 40, 216, 216], ['#f4e8ff', e.k[3], G2], 1.6)); },
  // LETHE POOL (dark, utility): the sword spun opens a field of void that strikes and heals (the river of forgetting)
  'CP-058': () => { const e = E.dark, pop = (x, y, s) => `<path d="M${x} ${y}V${y + 16 * s}" stroke="#2a5a2a" stroke-width="${1.6 * s}"/><g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-9-3-10-12-4-14C-2-10 2-10 4-14C10-12 9-3 0 0Z" fill="#e2483a" stroke="${INK}" stroke-width="1.2"/><circle cx="0" cy="-5" r="2.2" fill="${INK}"/></g>`;
    return iconZ(Z, 'dark', rgrad('wl', [[0, '#000000'], [.55, '#1a0b2e'], [1, '#4a2488', 0]]), bk('dark', { seed: 58, con: 3, glows: [[128, 170, 125, .6]] }),
      ground([[0, 150], [256, 150]], '#120822', e.ed, .4), `<ellipse cx="128" cy="180" rx="98" ry="44" fill="url(#wl)"/>`,
      vortex(128, 180, 14, 94, .44, e.k, 3, 310, 7.5, 200), `<ellipse cx="128" cy="180" rx="17" ry="7.5" fill="#000" stroke="${e.k[3]}" stroke-width="1.4"/>`,
      halo(128, 150, 26, '#b07af0', .7), `<path d="${brush(spiral(128, 180, 22, 22, 10, 170, .44), 12, (t) => leaf(t) * 4)}" fill="${e.k[3]}" stroke="${e.k[0]}" stroke-width="1"/>`,
      drops([[78, 120, 5, 180], [180, 110, 6, 180], [156, 84, 4, 180], [98, 78, 4, 180]], e.k[3], e.k[1]),
      pop(38, 196, 1) + pop(220, 190, 1.1) + pop(58, 214, .8),
      `<path d="M196 70h4v-4h4v4h4v4h-4v4h-4v-4h-4zM54 100h3v-3h3v3h3v3h-3v3h-3v-3h-3z" fill="#b8f08a" stroke="#3f6a3a" stroke-width=".8"/>`, flare(128, 74, 12, '#f4e8ff'), sparks(58, 20, [40, 50, 216, 210], ['#f4e8ff', e.k[3]], 1.6)); },
});
const ghostV = (x, y, rot, s, c, o, ln) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})"><g transform="scale(1.3 1)">${ghost(0, 0, 0, 1, c, o, ln)}</g></g>`;
Object.assign(ART, {
  // HESTIA'S MANTLE (fire, halo): the raised sword stands in the hearth's flame; real tongues of fire climb it on both sides
  'CP-025': () => { const e = E.fire, g = [128, 192];
    return V('fire', { seed: 6, glows: [[128, 120, 120, .8, '#ffb03a']], con: 3, hz: 214, temple: [208, 217, .5] }, '',
      halo(128, 110, 60, '#ffb03a', .7),
      fuse(g, 0, 1.22, fire([[-14, 16, 78, 15, -16], [14, 16, 78, 15, 16], [-22, -26, 70, 13, -16], [22, -26, 70, 13, 16], [-14, -64, 56, 11, -10], [14, -64, 56, 11, 10]], e.k), fire([[-12, 24, 30, 11, -8], [12, 24, 30, 11, 8], [0, 22, 22, 10, 0]], e.k) + flare(0, -100, 14), 'hb', e.k[4]),
      sparks(3, 18, [50, 20, 206, 150], [e.k[4], e.k[3], '#fff'], 2)); },
  // VOTIVE ECHO (light, mirror): one strike straight down and its two bright echoes after it on the same line
  'CP-053': () => { const e = E.light, g = mid(90, 1.04, 128, 128, 36);
    return V('light', { seed: 7, glows: [[150, 128, 120, .7]], con: 2, hz: 214, temple: [42, 217, .45] }, '',
      ghostV(70, 86, 90, .86, '#fff6c8', .55, e.k[1]), ghostV(70, 170, 90, .86, '#fff6c8', .55, e.k[1]), flare(156, 86, 9) + flare(156, 170, 9),
      fuse(g, 90, 1.04, aura(e.k, 16, { y0: 12, y1: -114, qs: [1, .6] }), flare(0, -100, 16), 'hb', '#fff'),
      rays(196, 128, 34, 10, '#fff', .9, 4, 0, 360, 14), sparks(7, 14, [150, 60, 226, 200], ['#fff', G1], 2)); },
  // THANATOS' POINT (dark, spear): death's winged sword driven straight down; the shadow leaves its point as one black lance
  'CP-056': () => { const e = E.dark, g = [128, 72], H = helix(DKW, { turns: 2, r0: 13, r1: 4, w: 4, y0: -80, y1: -140, tilt: .4 });
    return V('dark', { seed: 3, glows: [[128, 110, 120, .6]], con: 2, gr: 220 }, '',
      wings(128, 84, .92, [DKW[2], DKW[3], DKW[4]], INK),
      fuse(g, 180, .96, aura(DKW, 16, { y0: 6, y1: -112, qs: [1, .6] }) + H.back, needle(e.k, -78, -150, 8, [1, .6, .3]) + H.front + flare(0, -146, 10, e.k[4]), 'hb', e.k[2]),
      sparks(6, 12, [60, 40, 196, 220], [e.k[3], e.k[4]], 1.8)); },
  // SHADE OF THE UNSEEN (dark, mirror): the strike and its two shadows come down together, three points on one line
  'CP-060': () => { const e = E.dark, g = [128, 70];
    return V('dark', { seed: 7, glows: [[128, 180, 120, .6]], con: 0, gr: 214 }, '',
      ghostV(88, 60, 180, .92, e.k[2], .75, e.k[4]), ghostV(168, 60, 180, .92, e.k[2], .75, e.k[4]),
      fuse(g, 180, 1.04, aura(DKW, 15, { y0: 8, y1: -112, qs: [1, .6] }), '', 'hb', e.k[2]),
      burst(88, 152, 16, e.k[4]) + burst(168, 152, 16, e.k[4]) + burst(128, 174, 24, e.k[4]), flare(128, 174, 15, e.k[4]), sparks(9, 12, [50, 140, 206, 226], [e.k[4], e.k[3]], 1.8)); },
});
Object.assign(ART, {
  // THREEFOLD ROAR (fire, triple): three cones of flame roar out from one point, apart, each its own fire
  'CP-011': () => { const e = E.fire, cone = (a, L) => `<g transform="translate(128 206) rotate(${a})">${lay((q) => brush(seg([0, 0], [0, -L]), 16, (t) => (3 + 34 * t) * q * (1 - Math.pow(t, 8)) * (1 + .12 * Math.sin(t * 22)) + .2), e.k, 1.4, [1, .74, .48, .24])}${fire([[-18, -L + 10, 30, 9, -8], [0, -L + 6, 38, 11, 0], [18, -L + 10, 30, 9, 8]], e.k)}</g>`;
    return V('fire', { seed: 11, glows: [[128, 120, 125, .65]], con: [0, 1], hz: 214, temple: [210, 217, .45] }, '',
      halo(128, 200, 30, '#ffb03a', .9), cone(-54, 120), cone(54, 120), cone(0, 150), flare(128, 204, 14), sparks(11, 24, [30, 30, 226, 200], [e.k[4], e.k[3], '#fff'], 2)); },
  // ASHEN VORTEX (fire, vortex): a whirl of real flame, a funnel of fire tongues turning, widening to the top
  'CP-026': () => { const e = E.fire, rows = seq(6, (i) => { const y = 214 - i * 26, r = 10 + i * 11, h = 34 + i * 4, w = 8 + i * 1.4; return `<ellipse cx="128" cy="${y - 6}" rx="${r}" ry="${n1(r * .26)}" fill="none" stroke="${e.k[2]}" stroke-width="3" stroke-opacity=".8"/>` + fire([[128 - r, y, h, w, -16], [128 + r, y, h, w, 16], [128 + (i % 2 ? .4 : -.4) * r, y + 3, h * .9, w, i % 2 ? 10 : -10]], e.k); });
    return V('fire', { seed: 8, glows: [[128, 120, 125, .75]], con: 0, gr: 222, temple: [214, 225, .45] }, '',
      glow(`<path d="M116 214L60 60H196L140 214Z" fill="${e.k[2]}"/>`, .65), rows, rings(128, 220, 26, 6, 2, e.k[3], 1.6, 2.4), sparks(9, 26, [40, 20, 216, 200], [e.k[4], e.k[3], '#fff'], 2.2)); },
  // AEGEAN BREAKER (water, wave): two great crests break together, one inside the other
  'CP-028': () => { const e = E.water;
    return V('water', { seed: 28, con: 1, glows: [[110, 130, 125, .5]], sea: 216, temple: [208, 214, .5] }, '',
      glow(`<path d="${brush(spiral(40, 212, 120, 120, -84, -6), 14, (t) => leaf(t) * 34)}" fill="#3ac8c8"/>`, .6),
      cres(40, 212, 150, -76, -8, 26, e.k), foam(spiral(40, 212, 166, 166, -72, -14), 10, 3, 2), cres(40, 212, 96, -82, -2, 22, e.k), foam(spiral(40, 212, 108, 108, -76, -8), 7, 2.6, 6),
      curl(178, 88, 14, 1, 4, '#fff', .9), drops([[60, 70, 6, -30], [220, 120, 5, 30], [116, 50, 5, -10]], '#a8f4ec', '#0f6f78'), sparks(28, 18, [40, 40, 216, 200], ['#fff', '#a8f4ec'], 1.6)); },
  // TITAN'S QUARRY (earth, spikes): three ranks of stone spikes break up out of the cracked floor, the middle one tallest
  'CP-033': () => { const e = E.earth;
    return V('earth', { seed: 33, con: 1, glows: [[128, 150, 125, .65]], hz: 150 }, '',
      ground([[0, 168], [256, 168]], '#2a1e12', e.ed, .5), cracks([128, 196], [[60, 204], [128, 244], [196, 204], [30, 186], [226, 186]], '#f0cf78', 1.8, 4),
      crag(60, 178, 70, 32, -10, EK[2], EK[0]) + crag(196, 178, 70, 32, 10, EK[2], EK[0]),
      crag(88, 206, 110, 44, -12, EK[2], '#544024') + crag(168, 206, 110, 44, 12, EK[2], '#544024'), burst(128, 196, 34, '#f0cf78'),
      crag(128, 226, 160, 56, 0, EK[3], '#544024'), crag(44, 236, 62, 36, -14, EK[3], EK[1]) + crag(212, 236, 62, 36, 14, EK[3], EK[1]),
      shard(60, 100, 1.6, -20) + shard(196, 96, 1.5, 25) + shard(94, 62, 1.2, 10) + shard(166, 58, 1.3, -14), sparks(33, 18, [40, 40, 216, 190], [G1, G2, '#fff'], 1.8)); },
});

// ------------------------------------------------------------------ the module's face
const memo = new Map(), urls = new Map();
export const cpArtMarkup = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!memo.has(k)) memo.set(k, ART[k]().replace(/\n/g, '')); return memo.get(k); };
export const cpArtSvg = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!urls.has(k)) urls.set(k, 'data:image/svg+xml,' + encodeURIComponent(cpArtMarkup(k))); return urls.get(k); };
export const CP_ART_IDS = Object.keys(ART).sort();
