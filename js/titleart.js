// The title tablet: the whole story carved in stone as six relief panels, drawn into a small canvas
// (pixel art, shown scaled up). Every shape is painted twice: into a height map (grey = how far it stands out)
// and into a tint map (stone, or an inlay colour); the two are then lit from the top left: bevels from the
// height gradient, hard cast shadows, cavity shading, stone grain. Then it stays alive: a slow raking light
// sweeps across the carving, the braziers flicker and warm the stone, eyes glint and dust drifts.
// Landscape 384x216 (three panels a row, the name in the middle band); portrait 260x440 for phones
// (two a row, the name and a carved oath-serpent medallion in a tall band). style.css matches both.
export const ART_W = 384, ART_H = 216, ART_PW = 260, ART_PH = 440;

const STONE = '#c3b394', DEEP = '#a8987a';
const TEAL = '#36c0b2', GOLD = '#dcb050', DARK = '#5a5560', GREEN = '#7fe07a', SEA = '#7fa6b0', BONE = '#e6dccb';

function carve(portrait) {
  const W = portrait ? ART_PW : ART_W, HH = portrait ? ART_PH : ART_H;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = HH; return c.getContext('2d'); };
  const hc = mk(), tc = mk();
  let H = 128, TINT = STONE;
  const both = (fn) => { hc.fillStyle = hc.strokeStyle = `rgb(${H},${H},${H})`; tc.fillStyle = tc.strokeStyle = TINT; fn(hc); fn(tc); };
  const at = (h, tint, fn) => { const ph = H, pt = TINT; H = h; TINT = tint || TINT; both(fn); H = ph; TINT = pt; };
  const rect = (x, y, w, h) => (c) => c.fillRect(x, y, w, h);
  const circ = (x, y, r) => (c) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const ell = (x, y, rx, ry, rot = 0) => (c) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill(); };
  const poly = (pts) => (c) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); c.fill(); };
  const line = (pts, w = 1.6) => (c) => { c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.stroke(); };
  const wave = (x0, x1, y, amp = 1.5, step = 6, w = 1.2) => { const pts = []; for (let x = x0; x <= x1; x += 1) pts.push([x, y + Math.sin(x / step * Math.PI) * amp]); return line(pts, w); };
  const torches = [], glints = [];

  // ---- the slab: raised frame, key-pattern bands, recessed panels
  at(128, STONE, rect(0, 0, W, HH));
  at(150, STONE, rect(0, 0, W, 12)); at(150, STONE, rect(0, HH - 12, W, 12));
  at(118, DEEP, rect(0, 12, W, 1)); at(118, DEEP, rect(0, HH - 13, W, 1)); // undercut below / above the key bands
  for (const y0 of [2, HH - 10]) for (let x = 4; x < W - 8; x += 12) {
    at(105, DEEP, line([[x, y0 + 7], [x, y0 + 1], [x + 8, y0 + 1], [x + 8, y0 + 5], [x + 4, y0 + 5], [x + 4, y0 + 3]], 1.2));
  }
  const PW = 120, PH = 64;
  const PX = portrait ? [8, 132] : [8, 132, 256], PY = portrait ? [16, 88, HH - 16 - PH] : [16, HH - 16 - PH];
  const panels = [];
  for (const py of PY) for (const px of PX) {
    at(138, STONE, rect(px - 2, py - 2, PW + 4, PH + 4)); // a raised moulding around each panel
    at(92, DEEP, rect(px, py, PW, PH)); panels.push([px, py]);
  }
  // pilasters between the panels
  for (const py of PY) for (const x of PX.slice(1).map((p) => p - 4)) { at(150, STONE, rect(x, py - 2, 4, PH + 4)); at(165, STONE, rect(x - 1, py - 3, 6, 3)); at(165, STONE, rect(x - 1, py + PH, 6, 3)); }

  // ---- the name band: two raised fillets, and the oath serpent biting its tail carved in roundels
  const band = portrait ? [PY[1] + PH + 4, PY[2] - 4] : [PY[0] + PH + 4, PY[1] - 4];
  at(146, STONE, rect(8, band[0] + 1, W - 16, 2)); at(146, STONE, rect(8, band[1] - 3, W - 16, 2));
  at(112, DEEP, rect(8, band[0] + 3, W - 16, 1)); at(112, DEEP, rect(8, band[1] - 1, W - 16, 1));
  const ouroboros = (cx, cy, r) => {
    at(146, STONE, circ(cx, cy, r + 2)); at(100, DEEP, circ(cx, cy, r - .5));
    const N = 60, a0 = -Math.PI / 2 + .45, rr = r * .64, arc = Math.PI * 1.8;
    for (let k = N; k >= 0; k--) { // tail first, so the head lies on top
      const t = k / N, a = a0 + t * arc, w = r * (.19 - t * .13);
      at(168 - t * 12, GOLD, circ(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.max(.6, w)));
    }
    for (let k = 3; k < N * .9; k += 5) { // scales: dark notches across the back
      const a = a0 + (k / N) * arc, w = r * (.19 - (k / N) * .13);
      at(150, '#8a6424', line([[cx + Math.cos(a) * (rr - w * .7), cy + Math.sin(a) * (rr - w * .7)], [cx + Math.cos(a) * (rr + w * .7), cy + Math.sin(a) * (rr + w * .7)]], .9));
    }
    // the head turned back along the ring, jaws closing on the tail
    const ha = a0 - .2, hx = cx + Math.cos(ha) * rr, hy = cy + Math.sin(ha) * rr, tx = -Math.sin(ha), ty = Math.cos(ha); // tangent (towards the tail)
    at(178, GOLD, ell(hx, hy, r * .3, r * .22, Math.atan2(ty, tx)));
    at(176, GOLD, poly([[hx - tx * r * .1 + ty * r * .2, hy - ty * r * .1 - tx * r * .2], [hx - tx * r * .44, hy - ty * r * .44], [hx - tx * r * .1 - ty * r * .2, hy - ty * r * .1 + tx * r * .2]]));
    const ex = Math.round(hx - tx * r * .08 - ty * r * .1), ey = Math.round(hy - ty * r * .08 + tx * r * .1);
    at(196, DARK, rect(ex, ey, 1, 1));
    glints.push([ex, ey, 1, 1, '#ff6a3a', 2.4]);
    // V's oath at the centre: a teal spear point
    at(150, TEAL, poly([[cx, cy - r * .42], [cx + r * .16, cy], [cx, cy + r * .42], [cx - r * .16, cy]]));
  };
  if (portrait) ouroboros(W / 2, band[1] - 34, 25);
  else { const cy = (band[0] + band[1]) / 2 + 1; ouroboros(30, cy, 17); ouroboros(W - 30, cy, 17); }

  // ---- a carved person: feet at (x, y), height s; o: {hair: 'braids'|'curls'|'hood'|'crown'|'snakes', dress, arms:[[dx,dy],[dx,dy]], tint, shield, spear}
  const person = (x, y, s, o = {}) => {
    const h = o.h ?? 175, r = s * .12, hy = y - s + r, ny = hy + r, wy = y - s * .45;
    const body = o.dress ? [[x - s * .1, ny], [x + s * .1, ny], [x + s * .2, y], [x - s * .2, y]] : [[x - s * .11, ny], [x + s * .11, ny], [x + s * .09, wy], [x - s * .09, wy]];
    at(h, o.tint, poly(body));
    if (!o.dress) { at(h, o.tint, line([[x - s * .05, wy], [x - s * .1, y]], s * .07)); at(h, o.tint, line([[x + s * .05, wy], [x + s * .1, y]], s * .07)); }
    const arms = o.arms || [[-.22, .38], [.22, .38]];
    for (const [dx, dy] of arms) at(h - 8, o.tint, line([[x + Math.sign(dx) * s * .09, ny + s * .04], [x + dx * s, ny + dy * s]], s * .06));
    if (o.hair === 'hood') at(h - 15, o.hoodTint || DARK, poly([[x - r * 1.5, hy + r * 1.6], [x, hy - r * 1.9], [x + r * 1.5, hy + r * 1.6]]));
    else at(h + 10, o.skin, circ(x, hy, r));
    if (o.hair === 'braids') { at(h + 18, TEAL, ell(x, hy - r * .35, r * 1.05, r * .7)); for (const sx of [-1, 1]) at(h + 14, TEAL, line([[x + sx * r * .9, hy], [x + sx * r * 1.1, hy + r * 2.4], [x + sx * r * .8, hy + r * 3.6]], r * .55)); }
    if (o.hair === 'curls') for (let i = 0; i < 5; i++) at(h + 16, o.hairTint || STONE, circ(x - r + i * r * .5, hy - r * .6, r * .45));
    if (o.hair === 'crown') for (let i = -2; i <= 2; i++) at(h + 20, GOLD, poly([[x + i * r * .45 - r * .25, hy - r * .7], [x + i * r * .45, hy - r * 1.6], [x + i * r * .45 + r * .25, hy - r * .7]]));
    if (o.shield) at(h + 12, STONE, circ(x + o.shield * s * .2, ny + s * .25, s * .17)), at(h + 22, GOLD, circ(x + o.shield * s * .2, ny + s * .25, s * .06));
    if (o.spear) at(h - 4, o.tint, line([[x + o.spear * s * .25, y - s * 1.15], [x + o.spear * s * .25, y + 2]], 1));
  };
  const horse = (x, y, s, ph = 0, tint = DARK) => { // galloping to the left, feet at y
    at(165, tint, ell(x, y - s * .62, s * .5, s * .2));
    at(165, tint, poly([[x - s * .35, y - s * .7], [x - s * .62, y - s * 1.08], [x - s * .5, y - s * 1.12], [x - s * .2, y - s * .8]]));
    at(168, tint, ell(x - s * .66, y - s * 1.0, s * .17, s * .09, .5));
    at(150, tint, line([[x - s * .5, y - s * 1.1], [x - s * .25, y - s * .85]], s * .08));
    for (const [lx, a] of [[-.3, -.5 + ph], [-.18, .2 - ph], [.28, .5 - ph], [.4, -.3 + ph]]) at(158, tint, line([[x + lx * s, y - s * .5], [x + lx * s + Math.sin(a) * s * .3, y - s * .22], [x + lx * s + Math.sin(a * 1.6) * s * .38, y]], s * .07));
    at(150, tint, line([[x + s * .48, y - s * .7], [x + s * .7, y - s * .45], [x + s * .75, y - s * .3]], s * .07));
  };

  // 1. home by the sea: the house, V and Rain hand in hand under the moon
  {
    const [px, py] = panels[0], gy = py + PH - 6;
    at(120, SEA, wave(px + 4, px + PW - 4, gy + 2, 1.2, 5)); at(118, SEA, wave(px + 50, px + PW - 4, gy - 3, 1, 6));
    at(150, STONE, rect(px + 8, gy - 22, 26, 22)); at(165, STONE, poly([[px + 5, gy - 21], [px + 21, gy - 33], [px + 37, gy - 21]])); at(110, DEEP, rect(px + 18, gy - 12, 6, 12));
    person(px + 60, gy, 34, { hair: 'braids', dress: true, arms: [[-.22, .42], [.24, .3]] });
    person(px + 78, gy, 37, { hair: 'curls', arms: [[-.24, .3], [.22, .42]] });
    at(185, GOLD, circ(px + PW - 18, py + 13, 7)); at(92, DEEP, circ(px + PW - 15, py + 11, 6));
  }
  // 2. the black chariot takes Rain
  {
    const [px, py] = panels[1], gy = py + PH - 6;
    for (let i = 0; i < 6; i++) at(175, GOLD, line([[px + 10 + i * 18, py + 6 + (i % 3) * 3], [px + 6 + i * 18, py + 12 + (i % 3) * 3]], 1));
    horse(px + 30, gy, 28, 0); horse(px + 46, gy + 1, 28, .6, '#6a6470');
    at(150, DARK, line([[px + 58, gy - 18], [px + 76, gy - 16]], 1.4));
    at(160, DARK, poly([[px + 74, gy - 24], [px + 98, gy - 24], [px + 100, gy - 8], [px + 74, gy - 8]]));
    at(185, BONE, circ(px + 86, gy - 16, 3));
    at(172, DARK, circ(px + 88, gy - 6, 8)); at(120, DEEP, circ(px + 88, gy - 6, 5));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; at(172, DARK, line([[px + 88, gy - 6], [px + 88 + Math.cos(a) * 6, gy - 6 + Math.sin(a) * 6]], 1)); }
    person(px + 86, gy - 22, 30, { hair: 'hood', tint: DARK, arms: [[-.4, .25], [.3, .1]], spear: 1, h: 180 });
    person(px + 104, gy - 20, 24, { hair: 'curls', arms: [[-.25, -.2], [.3, -.25]], h: 165 });
  }
  // 3. the faceless Athena's temple
  {
    const [px, py] = panels[2], gy = py + PH - 6;
    at(150, STONE, rect(px + 16, gy - 4, 88, 4)); at(160, STONE, rect(px + 20, gy - 8, 80, 4));
    for (let i = 0; i < 5; i++) at(165, STONE, rect(px + 24 + i * 17, gy - 38, 6, 30));
    at(170, STONE, rect(px + 18, gy - 43, 84, 5)); at(176, STONE, poly([[px + 16, gy - 43], [px + 60, gy - 58], [px + 104, gy - 43]]));
    at(190, GOLD, ell(px + 60, gy - 48, 4, 3));
    person(px + 46, gy - 8, 26, { dress: true, hair: 'hood', hoodTint: STONE, arms: [[-.2, .4], [.25, .05]] });
    person(px + 76, gy - 8, 26, { hair: 'braids', shield: -1, arms: [[-.25, .3], [.3, .2]] });
  }
  // 4. Charon rows V across the Acheron, souls drifting above
  {
    const [px, py] = panels[3], gy = py + PH - 8;
    for (let i = 0; i < 3; i++) at(118, GREEN, wave(px + 4, px + PW - 4, gy + 2 + i * 3, 1, 5 + i));
    at(160, DARK, poly([[px + 22, gy - 6], [px + 98, gy - 6], [px + 90, gy + 2], [px + 30, gy + 2]]));
    person(px + 40, gy - 6, 36, { hair: 'hood', tint: DARK, arms: [[.35, .3], [.42, .45]] });
    at(150, DARK, line([[px + 56, gy - 34], [px + 66, gy + 8]], 1.6));
    person(px + 78, gy - 6, 28, { hair: 'braids', shield: 1 });
    at(190, GREEN, rect(px + 26, gy - 46, 2, 6));
    for (const [sx, sy] of [[60, 14], [86, 10], [104, 18], [18, 14]]) { at(140, '#d8e8e0', ell(px + sx, py + sy, 3, 4)); at(140, '#d8e8e0', poly([[px + sx - 3, py + sy], [px + sx + 3, py + sy], [px + sx + 1, py + sy + 8]])); }
  }
  // 5. Hades on his throne, Cerberus asleep, braziers burning
  {
    const [px, py] = panels[4], gy = py + PH - 6;
    at(150, DARK, rect(px + 44, gy - 46, 30, 40)); at(160, DARK, rect(px + 38, gy - 8, 42, 8));
    person(px + 59, gy - 8, 34, { hair: 'crown', tint: '#6e6878', arms: [[-.32, .45], [.32, .45]], h: 180 });
    for (const sx of [2, 106]) { at(160, STONE, rect(px + sx + 2, gy - 12, 8, 12)); at(166, STONE, rect(px + sx + 1, gy - 13, 10, 2)); torches.push([px + sx + 6, gy - 13]); } // flames: animated
    const dx = px + 96, dy = gy;
    at(165, DARK, ell(dx, dy - 7, 13, 6));
    for (const [hx, hy] of [[-12, -15], [-6, -18], [0, -15]]) at(172, DARK, ell(dx + hx, dy + hy, 4, 3));
    for (const [hx, hy] of [[-12, -15], [-6, -18], [0, -15]]) at(190, GREEN, rect(dx + hx - 2, dy + hy - 1, 1, 1)); for (const [hx, hy] of [[-12, -15], [-6, -18], [0, -15]]) glints.push([dx + hx - 2, dy + hy - 1, 1, 1, '#b8ff9a', 1.7]);
  }
  // 6. Medusa, the serpents in her hair, and V raising her shield
  {
    const [px, py] = panels[5], gy = py + PH - 4;
    const mx = px + 40, my = py + 30;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.05 + i / 8 * .9), len = 14 + (i % 3) * 3, pts = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8, rr = 7 + t * len; pts.push([mx + Math.cos(a) * rr + Math.sin(t * 9 + i) * 2, my + Math.sin(a) * rr + Math.cos(t * 9 + i) * 2]); }
      at(165, GREEN, line(pts, 2)); const e = pts[pts.length - 1]; at(178, GREEN, circ(e[0], e[1], 2));
    }
    at(180, STONE, ell(mx, my, 9, 11)); at(196, GREEN, rect(mx - 5, my - 2, 3, 2)); at(196, GREEN, rect(mx + 2, my - 2, 3, 2)); glints.push([mx - 5, my - 2, 3, 2, '#d4ffb0', 0], [mx + 2, my - 2, 3, 2, '#d4ffb0', 0]);
    at(170, STONE, poly([[mx - 9, my + 10], [mx + 9, my + 10], [mx + 18, gy], [mx - 18, gy]]));
    for (let i = 0; i < 4; i++) at(160, GREEN, wave(mx - 30 + i * 3, mx + 30, gy - 2 - i * 2, 1, 4, 1));
    person(px + 96, gy, 34, { hair: 'braids', shield: -1.4, arms: [[-.35, .1], [.25, .4]] });
  }

  return { W, HH, hd: hc.getImageData(0, 0, W, HH).data, td: tc.getImageData(0, 0, W, HH).data, torches, glints, band };
}

// ---- light it once: a base colour per pixel plus how strongly the raking sweep catches it
function light(M) {
  const { W, HH: H, hd, td } = M, N = W * H;
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hAt = (x, y) => hd[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4];
  // smooth value noise for weathering patches
  const G = 24, gw = Math.ceil(W / G) + 2, gh = Math.ceil(H / G) + 2, grid = Float32Array.from({ length: gw * gh * 2 }, rnd);
  const vn = (x, y, s, o) => { const fx = x / s, fy = y / s, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, q = (i, j) => grid[(((iy + j) % gh) * gw + ((ix + i) % gw)) * 2 + o];
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (q(0, 0) * (1 - su) + q(1, 0) * su) * (1 - sv) + (q(0, 1) * (1 - su) + q(1, 1) * su) * sv; };
  // summed-area table of heights for the cavity term
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0, row = 0; x < W; x++) { row += hd[(y * W + x) * 4]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row; }
  const boxAvg = (x, y, r) => { const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1);
    return (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0)); };
  const base = new Uint8ClampedArray(N * 4), gain = new Uint8Array(N);
  const Lx = -.55, Ly = -.62, Lz = .56; // towards the light: up-left and in front
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, i = p * 4, h = hd[i];
    // bevel from the height gradient (the old two-neighbour rule, kept for its crisp carved steps) and a soft normal
    const up = hAt(x - 1, y - 1), dn = hAt(x + 1, y + 1);
    const gx = (hAt(x + 1, y) - hAt(x - 1, y)) / 40, gy = (hAt(x, y + 1) - hAt(x, y - 1)) / 40;
    const nl = Math.hypot(gx, gy, 1), ndl = (-gx * Lx - gy * Ly + Lz) / nl / Lz; // 1 on the flat
    let l = 1 + Math.max(-.42, Math.min(.42, (h - up) / -60 + (h - dn) / 70)) * .8 + (ndl - 1) * .35;
    l += (h - 128) / 520;
    // cast shadow: anything standing higher towards the light within ~10 px
    for (let s = 1; s <= 10; s++) { if (hAt(x - s, y - s) - h > s * 11 + 4) { l *= .74; break; } }
    // cavities and recesses gather shade; proud edges catch a little extra
    const cav = boxAvg(x, y, 3) - h; l *= 1 - Math.max(0, Math.min(.18, cav / 140)); if (cav < -18) l *= 1.04;
    // grain, weathering patches, a few darker pits
    const n = rnd(), big = vn(x, y, 22, 0), big2 = vn(x + 50, y + 30, 40, 1);
    l *= .925 + n * .035 + big * .07; if (n > .992) l *= .86;
    l = Math.round(l * 10) / 10; // a few hard steps: carved, not airbrushed
    const warm = (big2 - .5) * .07, tr = td[i], tg = td[i + 1], tb = td[i + 2];
    const inlay = Math.abs(tr - 195) + Math.abs(tg - 179) + Math.abs(tb - 148) > 40 && Math.abs(tr - 168) + Math.abs(tg - 152) + Math.abs(tb - 122) > 40;
    base[i] = tr * l * (1 + warm); base[i + 1] = tg * l; base[i + 2] = tb * l * (1 - warm); base[i + 3] = 255;
    // the sweep: faces turned to the light and inlays (gold, enamel) flash, flat stone just warms
    gain[p] = Math.min(255, 40 + Math.max(0, ndl - 1) * 260 + (h - up < -6 ? 70 : 0) + (inlay ? 90 : 0) + (h > 150 ? 20 : 0));
  }
  // hairline cracks and chips, kept out of the name band
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const oc = cv.getContext('2d');
  oc.putImageData(new ImageData(base, W, H), 0, 0);
  oc.strokeStyle = 'rgba(40, 30, 20, .45)'; oc.lineWidth = 1;
  for (let k = 0; k < (W * H) / 11000; k++) {
    let x = rnd() * W, y = rnd() * H; if (y > M.band[0] - 6 && y < M.band[1]) y = M.band[1] + 2 + rnd() * 20;
    oc.beginPath(); oc.moveTo(Math.round(x) + .5, Math.round(y) + .5);
    for (let j = 0; j < 6; j++) { x += (rnd() - .5) * 14; y += rnd() * 8; oc.lineTo(Math.round(x) + .5, Math.round(y) + .5); }
    oc.stroke();
  }
  base.set(oc.getImageData(0, 0, W, H).data);
  return { base, gain };
}

const FLAME = ['#7a2a10', '#e8823a', '#ffb347', '#fff1b8'];
// opts.portrait: force a layout (default: follows the screen, and redraws when it turns)
export function drawTitleArt(opts = {}) {
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const mq = window.matchMedia?.('(max-aspect-ratio: 1/1)'), still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let S = null, img = null, d = null, dust = [];
  const setup = () => {
    const portrait = opts.portrait ?? !!mq?.matches;
    if (S && S.portrait === portrait) return;
    const M = carve(portrait), L = light(M);
    S = { ...M, ...L, portrait };
    c.width = M.W; c.height = M.HH; c.dataset.layout = portrait ? 'portrait' : 'landscape';
    img = ctx.createImageData(M.W, M.HH); d = img.data;
    let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    dust = Array.from({ length: Math.round(M.W * M.HH / 1700) }, () => ({ x: r() * M.W, y: r() * M.HH, vx: 1 + r() * 2.5, vy: -.6 - r() * 1.6, ph: r() * 9, a: .25 + r() * .45 }));
  };
  const tick = (t) => {
    const { W, HH: H, base, gain } = S;
    d.set(base);
    if (!still) {
      // 1. raking light: a diagonal band crossing the tablet every 11 s, stepped so it stays pixel art
      const per = 11, run = 6.5, k = (t % per) / run;
      if (k < 1) {
        const span = W + H * .6 + 120, cx = -60 + k * span, hw = 22;
        for (let y = 0; y < H; y++) {
          const u0 = Math.max(0, Math.floor(cx - hw - y * .6)), u1 = Math.min(W - 1, Math.ceil(cx + hw - y * .6));
          for (let x = u0; x <= u1; x++) {
            const f = 1 - Math.abs(x + y * .6 - cx) / hw; if (f <= 0) continue;
            const p = y * W + x, m = 1 + Math.round(f * 3) / 3 * gain[p] / 255 * .42, i = p * 4;
            d[i] *= m; d[i + 1] *= m; d[i + 2] *= m * .96;
          }
        }
      }
    }
    // 2. braziers: warm the stone around them, then a flickering flame
    for (const [fx, fy] of S.torches) {
      const fl = still ? .6 : .55 + .25 * Math.sin(t * 9.1 + fx) + .2 * Math.sin(t * 23.7 + fx * 3), R = 20;
      for (let y = Math.max(0, fy - R); y < Math.min(H, fy + R); y++) for (let x = Math.max(0, fx - R); x < Math.min(W, fx + R); x++) {
        const dd = Math.hypot(x - fx, (y - fy) * 1.2) / R; if (dd >= 1) continue;
        const m = Math.round((1 - dd) * fl * 4) / 4 * .32, i = (y * W + x) * 4;
        d[i] *= 1 + m; d[i + 1] *= 1 + m * .72; d[i + 2] *= 1 + m * .25;
      }
      const hgt = still ? 10 : 8 + Math.round(fl * 5 + Math.sin(t * 17 + fx) * 1.2);
      for (let y = 0; y < hgt; y++) {
        const tt = y / hgt, half = Math.max(0, Math.round((1 - tt) * 3.4 + (still ? 0 : Math.sin(t * 13 + y * 1.7 + fx) * .7) - tt));
        const sway = still ? 0 : Math.round(Math.sin(t * 7 + y * .6) * tt * 1.6);
        for (let x = -half; x <= half; x++) {
          const e = Math.abs(x) / (half + .01), col = FLAME[Math.min(3, Math.max(0, Math.round(3 - e * 2.2 - tt * 1.6)))];
          const px = fx + x + sway, py = fy - 1 - y, i = (py * W + px) * 4;
          if (px < 0 || py < 0 || px >= W) continue;
          d[i] = parseInt(col.slice(1, 3), 16); d[i + 1] = parseInt(col.slice(3, 5), 16); d[i + 2] = parseInt(col.slice(5, 7), 16);
        }
      }
    }
    if (!still) {
      // 3. eyes: Medusa's stare pulses, Cerberus blinks awake now and then, the serpent's eye catches the light
      for (const [gx, gy, gw, gh, col, ph] of S.glints) {
        const v = Math.sin(t * 1.3 + ph * 2.1); if (v < .55) continue;
        const a = Math.round((v - .55) / .45 * 3) / 3, r = parseInt(col.slice(1, 3), 16), g = parseInt(col.slice(3, 5), 16), b = parseInt(col.slice(5, 7), 16);
        for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) { const i = (y * W + x) * 4; d[i] += (r - d[i]) * a; d[i + 1] += (g - d[i + 1]) * a; d[i + 2] += (b - d[i + 2]) * a; }
      }
      // 4. dust drifting up through the light
      for (const m of dust) {
        const x = Math.floor(((m.x + m.vx * t) % W + W) % W), y = Math.floor(((m.y + m.vy * t) % H + H) % H);
        const a = m.a * (.5 + .5 * Math.sin(t * 1.7 + m.ph)); if (a < .12) continue;
        const i = (y * W + x) * 4; d[i] += (255 - d[i]) * a; d[i + 1] += (244 - d[i + 1]) * a; d[i + 2] += (214 - d[i + 2]) * a;
      }
    }
    ctx.putImageData(img, 0, 0);
  };
  setup(); tick(0);
  // runs while the canvas is on the page (30 fps); stops for good once it is removed
  let seen = false, last = 0;
  const t0 = performance.now();
  const loop = (now) => {
    if (c.isConnected) seen = true; else if (seen || now - t0 > 10000) return;
    if (!document.hidden && now - last > 33) { last = now; if (opts.portrait == null) setup(); if (!still || now - t0 < 50) tick((now - t0) / 1000); }
    requestAnimationFrame(loop);
  };
  if (!still) requestAnimationFrame(loop);
  else if (opts.portrait == null) mq?.addEventListener?.('change', () => { setup(); tick(0); });
  return c;
}
