// Roy 06.12 (CAMPAIGN ONLY, DIVINE PATHS: the skill-pick card's round art window): "just make a beautiful icon for the skill";
// "it doesn't have to show Val at all, it can be only the skill itself, it just has to be an impressive picture". The small pixel
// icon, enlarged in that window, looked poor, so each skill gets a large emblem DRAWN HERE BY HAND as vector art: a sky in the
// element's colours, a middle ground, one bold motif that says what the skill does (with the sword: every campaign skill is a sword
// skill), sparks in front. Crisp at any size, static (no animation, nothing per frame), a few KB of source per skill.
//   cpArtSvg(id)  the skill's picture as an SVG data URL ('' when it has no drawing yet: the card then shows what it showed before,
//                 art.js CP_ART or the pixel icon on the element's sky). The card puts it in its window as one <image> (cards.js
//                 frontSvg), so the picture is its own document: its ids never meet the card's, and the page paints it as an image.
//   cpArtMarkup(id)  the SVG text itself (tools, the sample sheet).
// Only the draft card's window uses these: the HUD bar, the Divine Paths window and every other place keep the pixel icons.
// HOW TO ADD A SKILL: one entry in ART below, `'CP-0NN': () => pic(layers...)`, composed from the parts (sky, stars, clouds, rays,
// hills, temple, sword, bolt, flame, brush / spiral ribbons, sparks, glow) plus the few paths that are the skill's own motif.
// Drawing units: 256 x 256, the window is the inscribed circle; keep what matters inside radius ~105 of (128, 128).

// ------------------------------------------------------------------ small helpers
const n1 = (v) => String(Math.round(v * 10) / 10);
const P = (x, y) => n1(x) + ' ' + n1(y);
const rnd = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rad = (d) => d * Math.PI / 180;
// the game's metal and night (style.css / cards.js)
const INK = '#0d070b', PLUM = '#1a0f17', G1 = '#fff6d0', G2 = '#f6d67a', G3 = '#e2ad48', G4 = '#ad7430', G5 = '#6b4024';

// curves as functions of t in 0..1
const bez = (a, b, c, d) => (t) => { const u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]]; };
const spiral = (cx, cy, r0, r1, a0, a1, sq = 1) => (t) => { const a = rad(a0 + (a1 - a0) * t), r = r0 + (r1 - r0) * t; return [cx + r * Math.cos(a), cy + r * Math.sin(a) * sq]; };
const poly = (pts) => (t) => { const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), u = t * (pts.length - 1) - k; return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u]; };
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
const taper = (t) => 1 - t; // fat at the start
const comet = (t) => Math.pow(t, .7) * (1 - Math.pow(t, 6)); // thin tail, fat head, closed tip
const line = (fn, n) => { let d = ''; for (let i = 0; i <= n; i++) { const p = fn(i / n); d += (i ? 'L' : 'M') + P(p[0], p[1]); } return d; };

// ------------------------------------------------------------------ the parts
const grad = (id, stops, at = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${id}" ${at}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
const rgrad = (id, stops, at = '') => `<radialGradient id="${id}" ${at}>${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</radialGradient>`;
// what every picture's <defs> carries: two blurs, the gold, the sword's steel, the window's own shade
const DEFS = `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter><filter id="B" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
${grad('gd', [[0, G1], [.35, G2], [.7, G3], [1, G4]])}${grad('st', [[0, '#ffffff'], [.5, '#dfe6f4'], [.5, '#8b93b4'], [1, '#4d5278']], 'x1="0" y1="0" x2="1" y2="0"')}
${rgrad('vg', [[.8, PLUM, 0], [.93, PLUM, .22], [1, INK, .6]])}`;
// the sky: vertical colours, then glows [x, y, r, colour, opacity]
const sky = (stops, glows = []) => `<defs>${grad('sk', stops)}${glows.map((g, i) => rgrad('sg' + i, [[0, g[3], g[4]], [.5, g[3], g[4] * .35], [1, g[3], 0]])).join('')}</defs><rect width="256" height="256" fill="url(#sk)"/>${glows.map((g, i) => `<circle cx="${g[0]}" cy="${g[1]}" r="${g[2]}" fill="url(#sg${i})"/>`).join('')}`;
const star4 = (x, y, r, c = '#fff', o = 1) => `<path d="M${P(x, y - r)}Q${P(x + r * .14, y - r * .14)} ${P(x + r, y)}Q${P(x + r * .14, y + r * .14)} ${P(x, y + r)}Q${P(x - r * .14, y + r * .14)} ${P(x - r, y)}Q${P(x - r * .14, y - r * .14)} ${P(x, y - r)}Z" fill="${c}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
// small stars scattered in a box [x0, y0, x1, y1]
function stars(seed, n, box = [0, 0, 256, 150], c = '#fff') { const r = rnd(seed); let s = `<g fill="${c}">`; for (let i = 0; i < n; i++) s += `<circle cx="${n1(box[0] + r() * (box[2] - box[0]))}" cy="${n1(box[1] + r() * (box[3] - box[1]))}" r="${n1(.4 + r() * .8)}" fill-opacity="${n1(.3 + r() * .6)}"/>`; return s + '</g>'; }
// a constellation: a thin line through four-point stars (the card's own sky has one)
const constel = (pts, c = '#fff', o = .8) => `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}" fill="none" stroke="${c}" stroke-opacity="${o * .5}" stroke-width=".7"/>${pts.map((p, i) => star4(p[0], p[1], i % 2 ? 2.6 : 3.8, c, o)).join('')}`;
// light rays from a point: n wedges out to r, each `wide` degrees, between angles a0..a1
function rays(cx, cy, r, n, c, o, wide = 4, a0 = 0, a1 = 360, r0 = 0) { let d = ''; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + .5) / n, w = wide * (i % 2 ? .6 : 1), R = r * (i % 2 ? .82 : 1);
  d += `M${P(cx + r0 * Math.cos(rad(a)), cy + r0 * Math.sin(rad(a)))}L${P(cx + R * Math.cos(rad(a - w)), cy + R * Math.sin(rad(a - w)))}L${P(cx + R * Math.cos(rad(a + w)), cy + R * Math.sin(rad(a + w)))}Z`; } return `<path d="${d}" fill="${c}" fill-opacity="${o}"/>`; }
// a cloud bank: lumps [x, y, r] joined down (or up) to a base line; a lit edge on top, or on the underside (under)
const cloud = (lumps, base, fill, lit, o = 1, under = 0) => `<g opacity="${o}"><path d="${lumps.map(([x, y, r]) => `M${P(x - r, y)}A${r} ${r} 0 1 1 ${P(x + r, y)}A${r} ${r} 0 1 1 ${P(x - r, y)}Z`).join('')}M${P(lumps[0][0] - lumps[0][2], base)}L${P(lumps[0][0] - lumps[0][2], lumps[0][1])}L${lumps.map(([x, y]) => P(x, y)).join('L')}L${P(lumps[lumps.length - 1][0] + lumps[lumps.length - 1][2], lumps[lumps.length - 1][1])}V${base}Z" fill="${fill}"/>${lit ? `<path d="${lumps.map(([x, y, r]) => under ? `M${P(x - r * .75, y + r * .6)}A${r} ${r} 0 0 0 ${P(x + r * .6, y + r * .78)}` : `M${P(x - r * .8, y - r * .5)}A${r} ${r} 0 0 1 ${P(x + r * .55, y - r * .8)}`).join('')}" fill="none" stroke="${lit}" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".8"/>` : ''}</g>`;
// a little temple (pediment, four columns, steps), 44 wide at s = 1, standing on (x, y)
const temple = (x, y, s, fill) => `<path transform="translate(${n1(x - 22 * s)} ${n1(y - 41 * s)}) scale(${s})" d="M0 12L22 0L44 12ZM1 13H43V17H1ZM0 37H44V41H0ZM5 18h5v19H5zM15 18h5v19h-5zM24 18h5v19h-5zM34 18h5v19h-5z" fill="${fill}"/>`;
// ground: a filled silhouette from points down to the bottom, with a lit edge
const ground = (pts, fill, edge, eo = .6) => `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}V256H${pts[0][0]}Z" fill="${fill}"/>${edge ? `<path d="M${pts.map((p) => P(p[0], p[1])).join('L')}" fill="none" stroke="${edge}" stroke-opacity="${eo}" stroke-width="1.2" stroke-linejoin="round"/>` : ''}`;
// THE SWORD (a hoplite's xiphos: leaf blade, short guard, bound grip, round pommel), drawn point up, 100 long from the guard,
// the guard at (x, y); rot degrees clockwise, s scale. blade: a gradient id for hot / charged blades (default steel).
const BLADE = 'M-6.3 0V-14C-6.3-36-7.9-56-7.5-70C-6.8-84-3.2-94 0-100C3.2-94 6.8-84 7.5-70C7.9-56 6.3-36 6.3-14V0Z';
const sword = (x, y, rot = 0, s = 1, blade = 'st', glow = '') => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})">${glow ? `<path d="${BLADE}" fill="${glow}" stroke="${glow}" stroke-width="10" stroke-opacity=".6" fill-opacity=".6" filter="url(#b)"/>` : ''}
<path d="${BLADE}" fill="url(#${blade})" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M0-3V-97" stroke="#fff" stroke-opacity=".9" stroke-width="1"/><path d="M-4.4-4V-14C-4.4-36-5.9-56-5.5-70C-5-81-2.8-89-1.4-92" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".8"/>
<path d="M-3.4 3H3.4V22H-3.4Z" fill="${G5}" stroke="${INK}" stroke-width="1.3"/><path d="M-3.4 7.5H3.4M-3.4 12.5H3.4M-3.4 17.5H3.4" stroke="${G3}" stroke-width="1.1"/>
<path d="M-19-3Q0-8.5 19-3Q21 1.5 17.5 5Q0 .5-17.5 5Q-21 1.5-19-3Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><path d="M-16-2.2Q0-6.4 16-2.2" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".8"/><circle cx="0" cy="-.6" r="2.6" fill="${G1}" stroke="${G5}" stroke-width=".7"/>
<circle cx="0" cy="27" r="5.6" fill="url(#gd)" stroke="${INK}" stroke-width="1.4"/><circle cx="-1.4" cy="25.4" r="1.7" fill="#fff" fill-opacity=".8"/></g>`;
// the sword's ghost: its outline in one colour (an after-image, a reflection)
const ghost = (x, y, rot, s, c, o) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${rot}) scale(${s})" fill="${c}" fill-opacity="${o}" ><path d="${BLADE}"/><path d="M-19-3Q0-8.5 19-3Q21 1.5 17.5 5Q0 .5-17.5 5Q-21 1.5-19-3ZM-3.4 5H3.4V22H-3.4Z"/><circle cx="0" cy="27" r="5.6"/></g>`;
// a lightning bolt from a to b: a jagged tapered core; returns the points (for branches) and the markup pieces
function boltPts(a, b, seed, segs = 7, jag = .16) { const r = rnd(seed), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, pts = [a];
  for (let i = 1; i < segs; i++) { const t = i / segs + (r() - .5) * .5 / segs, o = (i % 2 ? 1 : -1) * (.45 + r() * .75) * jag * L * (1 - .3 * t); pts.push([a[0] + dx * t + nx * o, a[1] + dy * t + ny * o]); } pts.push(b); return pts; }
const boltD = (pts, w0, w1 = .25) => brush(poly(pts), (pts.length - 1) * 2, (t) => w0 * (1 - t) + w0 * w1 * t + .01, true);
const boltLine = (pts) => 'M' + pts.map((p) => P(p[0], p[1])).join('L');
// one flame tongue: base centre (x, y), height h, base width w, the tip leans by `lean` and curls
const flameD = (x, y, h, w, lean = 0) => `M${P(x - w / 2, y)}C${P(x - w * .78, y - h * .32)} ${P(x - w * .1 + lean * .1, y - h * .52)} ${P(x + lean * .55 - w * .12, y - h * .74)}C${P(x + lean * .8 - w * .1, y - h * .86)} ${P(x + lean, y - h * .93)} ${P(x + lean * 1.12, y - h)}C${P(x + lean * 1.05 + w * .1, y - h * .82)} ${P(x + lean * .5 + w * .5, y - h * .62)} ${P(x + w * .62, y - h * .34)}C${P(x + w * .7, y - h * .16)} ${P(x + w * .6, y - h * .04)} ${P(x + w / 2, y)}Q${P(x, y + w * .22)} ${P(x - w / 2, y)}Z`;
// sparks: embers / motes scattered in a box, drifting sizes; diamonds and dots in the given colours
function sparks(seed, n, box, cols, big = 2.2) { const r = rnd(seed); let s = ''; for (let i = 0; i < n; i++) { const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]), q = .5 + r() * big, c = cols[i % cols.length], o = n1(.55 + r() * .45);
  s += i % 3 ? `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(q * .6)}" fill="${c}" fill-opacity="${o}"/>` : `<path d="M${P(x, y - q * 1.5)}L${P(x + q, y)}L${P(x, y + q * 1.5)}L${P(x - q, y)}Z" fill="${c}" fill-opacity="${o}"/>`; } return s; }
// soft light: shapes under the big blur
const glow = (inner, o = 1) => `<g filter="url(#B)" opacity="${o}">${inner}</g>`;
const soft = (inner, o = 1) => `<g filter="url(#b)" opacity="${o}">${inner}</g>`;
// the picture: the layers in order, then the window's own shade at the rim
const pic = (extraDefs, ...layers) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs>${DEFS}${extraDefs}</defs>${layers.join('')}<rect width="256" height="256" fill="url(#vg)"/></svg>`;

// hot / charged blades (the sword's left and right bevels)
const blade2 = (id, a, b, c, d) => grad(id, [[0, a], [.5, b], [.5, c], [1, d]], 'x1="0" y1="0" x2="1" y2="0"');
// a faceted rock spire standing on (x, base): a lit face and a dark face
const crag = (x, base, h, w, lean, lite, dark) => { const tx = x + lean, ty = base - h, mx = x + lean * .4 + w * .08, l = [x - w / 2, base], a = [tx - w * .16, ty + h * .1], t = [tx, ty], c = [tx + w * .17, ty + h * .16], r = [x + w / 2, base], m = [tx + w * .02, ty + h * .2];
  return `<path d="M${P(...l)}L${P(...a)}L${P(...t)}L${P(...m)}L${P(mx, base)}Z" fill="${lite}"/><path d="M${P(...t)}L${P(...c)}L${P(...r)}L${P(mx, base)}L${P(...m)}Z" fill="${dark}"/><path d="M${P(...a)}L${P(...t)}L${P(...c)}L${P(...m)}Z" fill="#fff" fill-opacity=".28"/><path d="M${P(...l)}L${P(...a)}L${P(...t)}L${P(...c)}L${P(...r)}M${P(...a)}L${P(...m)}L${P(...c)}M${P(...m)}L${P(mx, base)}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`; };
// one feather: from (0, 0) along +x, len long, wid wide; turned by `a` degrees about (x, y)
const feather = (x, y, a, len, wid, fill, line) => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(a)})"><path d="M0 0C${P(len * .25, -wid)} ${P(len * .8, -wid * .9)} ${P(len, 0)}C${P(len * .82, wid * .55)} ${P(len * .3, wid * .6)} 0 0Z" fill="${fill}" stroke="${line}" stroke-width=".9" stroke-linejoin="round"/><path d="M${P(len * .08, 0)}L${P(len * .92, 0)}" stroke="${line}" stroke-opacity=".5" stroke-width=".6"/></g>`;
// a wing spread up and out to the right from its root (three tiers of feathers); mirror it for the left
function wing(fills, line) { let s = '';
  for (let i = 0; i < 9; i++) { const t = i / 8; s += feather(4 + 50 * t, -2 - 32 * t, 38 - 106 * Math.pow(t, .8), 36 + 36 * t, 12.5, fills[0], line); }
  for (let i = 0; i < 8; i++) { const t = i / 7; s += feather(4 + 48 * t, -3 - 31 * t, 32 - 92 * Math.pow(t, .8), 22 + 18 * t, 10, fills[1], line); }
  for (let i = 0; i < 7; i++) { const t = i / 6; s += feather(4 + 46 * t, -5 - 30 * t, 26 - 78 * Math.pow(t, .8), 12 + 9 * t, 7.4, fills[2], line); }
  return s; }

// ------------------------------------------------------------------ the pictures
const ART = {
  // FORKED SKY (lightning, area): the sword raised, three branching arcs called down
  'CP-043': () => {
    const O = [128, 34], A = boltPts(O, [48, 206], 11, 6, .1), C = boltPts(O, [208, 204], 29, 6, .1), M = boltPts(O, [128, 120], 5, 5, .08);
    const a1 = boltPts(A[3], [20, 156], 3, 3, .12), a2 = boltPts(A[4], [86, 212], 8, 3, .14), c1 = boltPts(C[3], [236, 152], 6, 3, .12), c2 = boltPts(C[4], [170, 212], 2, 3, .14), all = [A, C, M, a1, a2, c1, c2];
    return pic(blade2('hb', '#ffffff', '#ecebff', '#a29cf6', '#4f48c4') + grad('cl', [[0, '#0d0a2a'], [.6, '#211c5e'], [1, '#3d369c']]),
      sky([[0, '#0b0822'], [.45, '#1d1960'], [.8, '#4a3fb6'], [1, '#7f6fe0']], [[128, 40, 130, '#b9b4ff', .8], [128, 208, 110, '#8a8aff', .5]]),
      stars(43, 26, [8, 64, 248, 176], '#dcd8ff'), constel([[26, 112], [44, 98], [62, 108], [78, 92]], '#e8e4ff', .8), constel([[180, 96], [200, 110], [224, 100]], '#e8e4ff', .75),
      rays(128, 34, 250, 14, '#c9c4ff', .1, 3.2, 20, 160),
      cloud([[14, 26, 26], [56, 30, 24], [98, 34, 20], [158, 34, 20], [200, 30, 24], [242, 26, 26]], 0, 'url(#cl)', '#a9a3ff', 1, 1),
      cloud([[-6, 44, 22], [34, 50, 16], [78, 52, 13], [178, 52, 13], [222, 50, 16], [262, 44, 22]], 0, 'url(#cl)', '#8f88f0', .9, 1),
      glow(`<circle cx="128" cy="38" r="24" fill="#fff"/>`, .95),
      ground([[0, 216], [26, 206], [50, 209], [78, 217], [104, 212], [128, 216], [152, 212], [180, 217], [206, 207], [232, 204], [256, 214]], '#0f0b2c', '#b7b0ff', .7), temple(232, 205, .5, '#0f0b2c'),
      glow(all.map((p, i) => `<path d="${boltLine(p)}" fill="none" stroke="#7a70ff" stroke-width="${i < 3 ? 11 : 6}" stroke-linejoin="round"/>`).join('') + `<ellipse cx="48" cy="208" rx="30" ry="9" fill="#cfc9ff"/><ellipse cx="208" cy="206" rx="30" ry="9" fill="#cfc9ff"/>`, .9),
      all.map((p, i) => `<path d="${boltD(p, i < 3 ? 7 : 3)}" fill="#c4beff" stroke="#8f86ff" stroke-width="1.2" stroke-linejoin="round"/><path d="${boltD(p, i < 3 ? 3.4 : 1.4)}" fill="#fff"/>`).join(''),
      `<g fill="none" stroke="#fff" stroke-linecap="round"><ellipse cx="48" cy="208" rx="17" ry="4.5" stroke-width="1.6"/><ellipse cx="48" cy="208" rx="28" ry="7.5" stroke-opacity=".55" stroke-width="1"/><ellipse cx="208" cy="206" rx="17" ry="4.5" stroke-width="1.6"/><ellipse cx="208" cy="206" rx="28" ry="7.5" stroke-opacity=".55" stroke-width="1"/></g>`,
      rays(48, 208, 26, 7, '#fff', .8, 3, 200, 340, 8), rays(208, 206, 26, 7, '#fff', .8, 3, 200, 340, 8),
      glow(`<circle cx="128" cy="120" r="20" fill="#fff"/><path d="M128 124V218" stroke="#a9a3ff" stroke-width="24"/>`, .75),
      sword(128, 220, 0, .98, 'hb', '#b9b4ff'), star4(128, 120, 20, '#fff'), `<circle cx="128" cy="120" r="5" fill="#fff"/>`,
      sparks(7, 22, [70, 96, 186, 200], ['#fff', '#cfcaff', '#f6d67a'], 1.6));
  },
  // EMBERSTRIDE (fire, mobility): a flame-lunge down a short lane; the sword as the head of a comet of fire
  'CP-022': () => {
    const T = bez([10, 240], [52, 216], [92, 180], [208, 82]), lay = (k) => brush(T, 26, (t) => comet(t) * 34 * k + .2);
    const lick = (t, side, h, w) => { const p = T(t), q = T(t + .02), a = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI + 90; return `<path transform="translate(${P(p[0], p[1])}) rotate(${n1(a + 180 + side * 34)}) translate(${n1(side * comet(t) * 34 * .62)} 0)" d="${flameD(0, 0, h, w, side * 7)}"/>`; };
    const streak = (x, y, l, o) => `<path d="M${x} ${y}l${n1(l * .76)} ${n1(-l * .65)}" stroke-opacity="${o}"/>`;
    return pic(blade2('hb', '#ffffff', '#fff6d0', '#ffd27a', '#ff9a2a') + grad('fl', [[0, '#ff7a2a'], [1, '#b3201a']]),
      sky([[0, '#14060e'], [.45, '#451016'], [.8, '#9c2c18'], [1, '#e2641f']], [[150, 128, 120, '#ff9a3a', .6], [40, 236, 80, '#ff7a2a', .5]]),
      stars(22, 22, [4, 8, 250, 110], '#ffe3c0'), constel([[38, 60], [58, 46], [80, 56], [96, 38]], '#ffe9c8', .75),
      ground([[0, 196], [30, 204], [70, 198], [120, 212], [170, 204], [200, 190], [228, 184], [256, 192]], '#3a0c12', '#ff8a3a', .5), temple(228, 186, .6, '#3a0c12'),
      ground([[0, 226], [40, 236], [92, 232], [150, 240], [206, 232], [256, 238]], '#14060a', '#ff9a3a', .7),
      `<g fill="#ffb03a"><ellipse cx="58" cy="244" rx="15" ry="3.4" fill-opacity=".9"/><ellipse cx="112" cy="247" rx="12" ry="2.6" fill-opacity=".6"/><ellipse cx="160" cy="249" rx="9" ry="2" fill-opacity=".4"/></g>`,
      `<g stroke="#ffd9a0" stroke-width="1.3" stroke-linecap="round">${streak(96, 96, 44, .5)}${streak(60, 132, 30, .35)}${streak(150, 200, 50, .5)}${streak(196, 176, 30, .35)}${streak(128, 62, 26, .3)}</g>`,
      glow(`<path d="${lay(1.25)}" fill="#ff5a1f"/>`, .85),
      `<g fill="url(#fl)" stroke="#7a1410" stroke-width="1">${lick(.42, 1, 34, 15)}${lick(.56, 1, 44, 18)}${lick(.7, 1, 50, 20)}${lick(.83, 1, 38, 17)}${lick(.48, -1, 32, 15)}${lick(.62, -1, 42, 18)}${lick(.76, -1, 46, 19)}${lick(.88, -1, 30, 14)}</g>`,
      `<path d="${lay(1)}" fill="#c2281a" stroke="#7a1410" stroke-width="1.2"/><path d="${lay(.76)}" fill="#ff6a22"/><path d="${lay(.52)}" fill="#ffb03a"/><path d="${lay(.3)}" fill="#ffe89a"/>`,
      `<g fill="#ff8a2a">${lick(.5, 1, 26, 11)}${lick(.64, 1, 32, 12)}${lick(.78, 1, 30, 12)}${lick(.56, -1, 26, 11)}${lick(.7, -1, 30, 12)}${lick(.83, -1, 24, 10)}</g>`,
      sword(118, 158, 55, 1.06, 'hb', '#fff3a8'),
      `<path d="${brush(spiral(150, 126, 70, 70, -68, -4), 12, (t) => leaf(t) * 3.2)}" fill="#fff6d0"/><path d="${brush(spiral(150, 126, 80, 80, -58, -14), 10, (t) => leaf(t) * 1.8)}" fill="#ffd27a" fill-opacity=".8"/>`,
      star4(205, 85, 13, '#fff'), sparks(9, 34, [6, 120, 150, 250], ['#ffe89a', '#ff9a3a', '#fff'], 2.2), sparks(4, 12, [150, 40, 246, 150], ['#ffe89a', '#fff'], 1.6));
  },
  // GAIA'S BASTION (earth, buff): a guard with the sword that raises a shield; the aspis before the planted blade, the crags risen round it
  'CP-035': () => {
    let key = ''; for (let i = 0; i < 20; i++) { const a = i * 18, q = (r, d) => P(128 + r * Math.cos(rad(a + d)), 130 + r * Math.sin(rad(a + d))); key += `M${q(38, 0)}L${q(45, 0)}L${q(45, 11)}L${q(40.5, 11)}L${q(40.5, 5)}`; }
    const shard = (x, y, s, a) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M-4 3L0-7L1 4Z" fill="#d6ba7c"/><path d="M0-7L5 2L1 4Z" fill="#6a5230"/><path d="M-4 3L0-7L5 2L1 4Z" fill="none" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/></g>`;
    return pic(rgrad('sh', [[0, '#f0dca6'], [.6, '#c2a468'], [1, '#7a5e34']], 'cx=".38" cy=".32" r=".8"') + rgrad('gm', [[0, '#c8f08a'], [.5, '#5f9a48'], [1, '#234a26']], 'cx=".4" cy=".35" r=".75"') + grad('au', [[0, '#f4ffb0'], [1, '#7fae5a']]),
      sky([[0, '#100a09'], [.5, '#3a2814'], [1, '#6e5426']], [[128, 130, 125, '#f0cf78', .7], [128, 236, 90, '#8fbe5a', .4]]),
      stars(35, 20, [6, 8, 250, 96], '#fff0c8'), constel([[176, 40], [196, 30], [214, 44], [234, 36]], '#fff0c8', .75),
      rays(128, 130, 134, 18, '#f6d67a', .13, 4.6),
      crag(20, 262, 150, 62, 10, '#7c6640', '#382a18'), crag(236, 262, 150, 62, -10, '#7c6640', '#382a18'), crag(62, 262, 196, 66, 10, '#b89a62', '#544024'), crag(194, 262, 196, 66, -10, '#b89a62', '#544024'), crag(100, 262, 96, 50, 4, '#9c8252', '#463420'), crag(156, 262, 96, 50, -4, '#9c8252', '#463420'),
      glow(`<circle cx="128" cy="130" r="62" fill="#e8f0a0"/>`, .6),
      sword(128, 50, 180, 1.56, 'st', ''),
      `<circle cx="128" cy="130" r="58" fill="url(#gd)" stroke="${INK}" stroke-width="2"/><circle cx="128" cy="130" r="50" fill="url(#sh)" stroke="${G5}" stroke-width="1.6"/><path d="${key}" fill="none" stroke="${G5}" stroke-width="1.7" stroke-linejoin="round"/><circle cx="128" cy="130" r="34" fill="none" stroke="${G5}" stroke-width="1.2"/>`,
      Array.from({ length: 12 }, (_, i) => `<circle cx="${n1(128 + 54 * Math.cos(rad(i * 30 + 15)))}" cy="${n1(130 + 54 * Math.sin(rad(i * 30 + 15)))}" r="1.9" fill="${G1}" stroke="${G5}" stroke-width=".6"/>`).join(''),
      `<circle cx="128" cy="130" r="26" fill="url(#gm)" stroke="${INK}" stroke-width="1.6"/><circle cx="128" cy="130" r="26" fill="none" stroke="url(#gd)" stroke-width="3.4"/><path d="M107 142L119 122L124 130L132 114L149 142Z" fill="url(#gd)" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M132 114L128 124L133 128L136 122Z" fill="#fff" fill-opacity=".85"/>`,
      `<path d="${brush(spiral(128, 130, 54, 54, 196, 262), 10, (t) => leaf(t) * 2.6)}" fill="#fff" fill-opacity=".7"/><path d="${brush(spiral(128, 130, 44, 44, 205, 250), 8, (t) => leaf(t) * 1.6)}" fill="#fff" fill-opacity=".5"/>`,
      `<g fill="none" stroke="url(#au)"><circle cx="128" cy="130" r="72" stroke-width="1.6" stroke-opacity=".9"/><circle cx="128" cy="130" r="78" stroke-width=".8" stroke-opacity=".5" stroke-dasharray="3 5"/></g>`,
      [0, 60, 120, 180, 240, 300].map((a) => star4(128 + 72 * Math.cos(rad(a - 30)), 130 + 72 * Math.sin(rad(a - 30)), 5, '#f4ffb0')).join(''),
      shard(44, 84, 1.5, -20) + shard(212, 78, 1.3, 25) + shard(34, 150, 1, 30) + shard(224, 146, 1.1, -30) + shard(84, 44, .9, 10) + shard(176, 56, 1, -14),
      crag(38, 270, 62, 60, -8, '#c8aa6c', '#5a4428'), crag(218, 270, 62, 60, 8, '#c8aa6c', '#5a4428'),
      `<g fill="none" stroke="#9fd06a" stroke-width="1.6" stroke-linecap="round"><path d="M20 238Q26 226 36 220M58 240Q52 230 44 224M198 240Q204 230 212 224M236 238Q230 226 220 220"/></g>`,
      sparks(5, 24, [30, 30, 226, 240], ['#f4ffb0', '#f6d67a', '#fff'], 1.6));
  },
  // STYX PASSAGE (water, mobility): a lunge along a short spectral current; the sword through a ring of the dark river, its ghosts behind it
  'CP-010': () => {
    const ring = (r0, r1, a, span, w, c, o = 1) => `<path d="${brush(spiral(128, 122, r0, r1, a, a + span), 18, (t) => leaf(t) * w)}" fill="${c}" fill-opacity="${o}"/>`;
    let scroll = ''; for (let x = 12; x < 256; x += 29) scroll += line(spiral(x, 206, 8, 1.4, 180, 620), 16) + `M${x - 8} 206Q${x - 14} 214 ${x - 21} 214`;
    const wisp = (x, y, h, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="${flameD(0, 0, h, h * .42, h * .2)}" fill="#a8f4ec" fill-opacity=".75"/><circle cx="0" cy="${n1(-h * .2)}" r="${n1(h * .1)}" fill="#fff"/></g>`;
    return pic(blade2('hb', '#ffffff', '#e4fffb', '#8fe6dc', '#2a9aa2') + rgrad('pt', [[0, '#f4fffd'], [.35, '#a8f4ec', .9], [.75, '#2aa8ac', .55], [1, '#0f5560', 0]]),
      sky([[0, '#03090d'], [.5, '#07262e'], [1, '#0d4f5a']], [[128, 122, 120, '#5fe6d8', .55]]),
      stars(10, 14, [10, 60, 246, 190], '#c8fff6'),
      `<path d="M0 0H256V24L240 38L228 20L212 58L198 24L182 32L166 16L152 44L134 18L114 30L98 14L80 50L62 22L44 34L28 16L12 42L0 24Z" fill="#041014" stroke="#3ac8c8" stroke-opacity=".45" stroke-width="1"/>`,
      rays(128, 122, 128, 16, '#a8f4ec', .1, 4),
      `<circle cx="128" cy="122" r="66" fill="url(#pt)"/>`,
      glow(`<circle cx="128" cy="122" r="62" fill="none" stroke="#3ac8c8" stroke-width="14"/>`, .8),
      ring(70, 60, 150, 200, 9, '#0f6f78') + ring(66, 58, 330, 190, 9, '#178a92') + ring(64, 60, 200, 160, 6, '#3ac8c8') + ring(62, 58, 20, 150, 6, '#3ac8c8') + ring(60, 56, 250, 120, 3.2, '#c8fff6') + ring(60, 57, 70, 110, 3, '#c8fff6') + ring(74, 70, 290, 80, 2, '#a8f4ec', .8) + ring(75, 72, 110, 70, 2, '#a8f4ec', .8),
      ground([[0, 204], [256, 204]], '#04161b', '', 0), `<ellipse cx="128" cy="226" rx="70" ry="9" fill="#5fe6d8" fill-opacity=".28"/><ellipse cx="128" cy="240" rx="40" ry="4" fill="#a8f4ec" fill-opacity=".25"/>`,
      `<path d="${scroll}" fill="none" stroke="#a8f4ec" stroke-width="1.5" stroke-linecap="round" stroke-opacity=".9"/>`,
      wisp(30, 176, 26, -14) + wisp(226, 168, 22, 12) + wisp(52, 96, 16, -30) + wisp(210, 84, 14, 24),
      `<path d="${brush(bez([0, 168], [62, 118], [118, 166], [216, 100]), 20, (t) => comet(t) * 7)}" fill="#a8f4ec" fill-opacity=".55"/>`,
      ghost(30, 149, 76, 1.12, '#5fe6d8', .22) + ghost(60, 141.5, 76, 1.12, '#a8f4ec', .42),
      sword(90, 134, 76, 1.12, 'hb', '#a8f4ec'),
      `<path d="${brush(bez([4, 122], [70, 170], [128, 96], [214, 102]), 20, (t) => comet(t) * 5)}" fill="#e4fffb" fill-opacity=".75"/>`,
      star4(200, 107, 14, '#fff'), sparks(3, 26, [20, 60, 236, 200], ['#c8fff6', '#fff', '#5fe6d8'], 1.7));
  },
  // AEOLUS' BREATH (wind, buff): the sword raised to the wind, the wind's wings on it
  'CP-040': () => {
    const W = wing(['url(#f1)', 'url(#f2)', 'url(#f3)'], '#17505e'), curl = (x, y, r, dir, w) => `<path d="${brush(spiral(x, y, r, 2, dir > 0 ? 200 : -20, dir > 0 ? 200 + 520 : -20 - 520), 26, (t) => (1 - t) * w + .3)}"/>`;
    return pic(grad('f1', [[0, '#ffffff'], [1, '#aee9dc']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f2', [[0, '#f2fffb'], [1, '#86d6c8']], 'x1="0" y1="0" x2="1" y2="0"') + grad('f3', [[0, '#fff6d0'], [1, '#f6d67a']], 'x1="0" y1="0" x2="1" y2="0"') + grad('cw', [[0, '#ffffff'], [1, '#9fe0d2']]),
      sky([[0, '#0a1e30'], [.4, '#1c6072'], [.75, '#62c6b8'], [1, '#d4fff0']], [[128, 72, 120, '#ffffff', .75]]),
      stars(40, 20, [6, 6, 250, 70], '#fff'), constel([[30, 44], [50, 30], [72, 40], [92, 24]], '#fff', .8),
      rays(128, 64, 220, 18, '#fff', .11, 3.2),
      cloud([[-10, 186, 30], [30, 196, 24], [62, 216, 16], [84, 236, 12]], 256, '#2c8a90', '#c8fff0', .55), cloud([[172, 236, 12], [194, 216, 16], [226, 196, 24], [266, 186, 30]], 256, '#2c8a90', '#c8fff0', .55),
      `<g fill="#fff" fill-opacity=".8">${curl(46, 132, 20, 1, 3.4)}${curl(210, 132, 20, -1, 3.4)}${curl(74, 84, 11, -1, 2.2)}${curl(184, 84, 11, 1, 2.2)}</g>`,
      `<path d="${brush(spiral(128, 122, 58, 30, 160, 380, .42), 22, (t) => leaf(t) * 5)}" fill="#fff" fill-opacity=".75"/>`,
      glow(`<path d="M128 60V176" stroke="#fff" stroke-width="30"/>`, .7),
      `<g transform="translate(133 168) scale(1.34)">${W}</g><g transform="translate(123 168) scale(-1.34 1.34)">${W}</g>`,
      sword(128, 170, 0, 1.1, 'st', '#ffffff'),
      `<path d="${brush(spiral(128, 132, 44, 20, 10, 200, .4), 20, (t) => leaf(t) * 5)}" fill="#fff" fill-opacity=".92" stroke="#62c6b8" stroke-width=".8"/><path d="${brush(spiral(128, 92, 30, 12, -10, 190, .4), 18, (t) => leaf(t) * 3.6)}" fill="#fff" fill-opacity=".92" stroke="#62c6b8" stroke-width=".8"/>`,
      cloud([[10, 236, 28], [52, 244, 24], [96, 250, 20], [160, 250, 20], [204, 244, 24], [246, 236, 28]], 256, 'url(#cw)', '#ffffff', .96),
      feather(52, 60, 30, 16, 4, '#fff', '#1f6475') + feather(196, 44, 140, 14, 3.6, '#fff', '#1f6475') + feather(214, 176, 200, 12, 3, '#fff', '#1f6475'),
      star4(128, 60, 15, '#fff'), sparks(8, 22, [24, 30, 232, 210], ['#fff', '#fff6d0', '#d4fff0'], 1.5));
  },
  // THE LAST FIRE (fire, ULTIMATE): the sword raised to the dawn, a vast dawn wave in six pulses
  'CP-021': () => {
    const tongue = (x, h, w, l, k) => brush(bez([x, 266], [x + w * .5, 266 - h * .4], [x + l * 1.6, 266 - h * .62], [x + l, 266 - h]), 14, (t) => Math.pow(1 - t, .75) * w * k * (1 + .22 * Math.sin(t * 9)) + .2);
    const wall = (k, c, st = '') => `<path d="${[[2, 150, 30, -10], [30, 118, 30, 14], [58, 100, 26, -12], [84, 66, 22, 10], [104, 44, 16, -6]].map(([x, h, w, l]) => tongue(x, h * (.5 + .5 * k), w, l, k) + tongue(256 - x, h * (.5 + .5 * k), w, -l, k)).join('')}" fill="${c}"${st}/>`;
    const row = (seed, n, y, h, fill) => { const r = rnd(seed); let d = ''; for (let i = 0; i < n; i++) { const x = 8 + 240 * (i + r() * .6) / n, e = Math.abs(x - 128) / 128; d += flameD(x, y, h * (.55 + .7 * e + r() * .3), 15 + r() * 6, (x < 128 ? -1 : 1) * (4 + r() * 8)); } return `<path d="${d}" fill="${fill}"/>`; };
    return pic(blade2('hb', '#ffffff', '#fff6d0', '#ffc24a', '#e8741c') + rgrad('sn', [[0, '#ffffff'], [.45, '#fff6c8'], [.8, '#ffd45a'], [1, '#ffab2e']]) + grad('pu', [[0, '#fff6d0'], [1, '#ff9a2a']]),
      sky([[0, '#2a0711'], [.26, '#8a1a14'], [.48, '#e2581a'], [.64, '#ffb840'], [.74, '#fff0b0'], [1, '#ffcf5a']], [[128, 170, 150, '#fff3c0', .9]]),
      stars(21, 18, [6, 6, 250, 56], '#ffe9c8'), constel([[26, 50], [44, 36], [64, 46]], '#fff0d0', .8), constel([[194, 44], [212, 32], [232, 46]], '#fff0d0', .8),
      rays(128, 170, 230, 26, '#fff6d0', .19, 3.3, 180, 360, 40),
      cloud([[-4, 120, 20], [26, 126, 15], [50, 132, 9]], 138, '#a8281a', '#ffd27a', .7), cloud([[206, 132, 9], [228, 124, 16], [258, 118, 20]], 138, '#a8281a', '#ffd27a', .7), cloud([[40, 98, 11], [60, 102, 8]], 106, '#c23a1a', '#ffe89a', .6), cloud([[198, 100, 9], [216, 96, 11]], 105, '#c23a1a', '#ffe89a', .6),
      glow(`<circle cx="128" cy="170" r="70" fill="#fff6c8"/>`, .9), `<circle cx="128" cy="170" r="62" fill="url(#sn)"/><circle cx="128" cy="170" r="62" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.4"/>`,
      Array.from({ length: 6 }, (_, i) => star4(128 + 92 * Math.cos(rad(-150 + i * 24)), 170 + 92 * Math.sin(rad(-150 + i * 24)), i === 2 || i === 3 ? 7 : 5.5, '#fff')).join(''),
      ground([[0, 172], [30, 168], [60, 174], [92, 178], [128, 180], [164, 178], [196, 174], [226, 168], [256, 172]], '#4a0f12', '#ffd27a', .8), temple(40, 170, .62, '#4a0f12'), temple(214, 170, .5, '#4a0f12'),
      `<path d="M0 180H256V256H0Z" fill="url(#pu)" fill-opacity=".35"/>`,
      `<g fill="none" stroke="#fff6d0" stroke-linecap="round"><ellipse cx="128" cy="214" rx="46" ry="10" stroke-width="4.4"/><ellipse cx="128" cy="218" rx="82" ry="20" stroke-width="3.4" stroke-opacity=".9"/><ellipse cx="128" cy="224" rx="122" ry="32" stroke-width="2.6" stroke-opacity=".75"/></g>`,
      glow(`<ellipse cx="128" cy="214" rx="60" ry="14" fill="#fff"/><path d="M128 76V206" stroke="#fff3a8" stroke-width="30"/>`, .8),
      wall(1, '#b3201a', ' stroke="#5a0e10" stroke-width="1.2"'), wall(.72, '#ff6a22'), wall(.44, '#ffc24a'), wall(.22, '#fff3b0'), row(5, 7, 268, 16, '#ffd27a'),
      sword(128, 206, 0, 1.3, 'hb', '#fff3a8'), star4(128, 76, 24, '#fff'), `<circle cx="128" cy="76" r="6" fill="#fff"/>`,
      sparks(6, 40, [10, 60, 246, 250], ['#fff6d0', '#ffd27a', '#fff'], 2));
  },
};

// ------------------------------------------------------------------ the module's face
const memo = new Map();
export const cpArtMarkup = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!memo.has(k)) memo.set(k, ART[k]().replace(/\n/g, '')); return memo.get(k); };
const urls = new Map();
export const cpArtSvg = (id) => { const k = String(id).toUpperCase(); if (!ART[k]) return ''; if (!urls.has(k)) urls.set(k, 'data:image/svg+xml,' + encodeURIComponent(cpArtMarkup(k))); return urls.get(k); };
export const CP_ART_IDS = Object.keys(ART);
