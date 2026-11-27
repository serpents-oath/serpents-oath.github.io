// Builds js/skillsv4/sheet_rog.js: the THIRD icon sheet, the 32 icons of the rogue's rework (Roy 26.11), the way
// tools/skills_wa_atlas.mjs builds the warrior's and the archer's (its drawing helpers and ops copied here, so that tool stays as it is).
//   node tools/skills_rog_atlas.mjs           build (headless Chromium: canvas 2D; no file is downloaded, nothing external)
//   node tools/skills_rog_atlas.mjs --png F   also write the sheet as a PNG to F (to look at it)
// Every icon starts from a cell of the game's own sheet (sheet.js) and follows its row of js/skillsv4/rog/icons_data.js.
// The green "+" badge is drawn on a timed buff of hers (a BUFF, or an ultimate typed buff) whose base cell has none; ['noplus'] paints an old one out.
// Env: PW_CORE, CHROMIUM (the tests' defaults). Run under `flock /tmp/chrome.lock` where browsers are shared.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROGUE } from '../js/skillsv4/rework_rog.js';
import { ICONS } from '../js/skillsv4/rog/icons_data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const src = fs.readFileSync(path.join(ROOT, 'js/skillsv4/sheet.js'), 'utf8').match(/SHEET_URL = '([^']+)'/)[1];
const rows = ROGUE.map((r) => ({ spec: r.spec, buff: !r.passive && (r.cat === 'BUFF' || r.types.includes('buff')), ...ICONS[r.spec] }));
for (const r of rows) if (r.from == null) throw new Error('no icon row for ' + r.spec);

const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
const out = await page.evaluate(async ({ src, rows }) => {
  const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; });
  const C = 64, COLS = 8, SRC_COLS = 14, K = '#0c0810';
  const sheet = document.createElement('canvas'); sheet.width = C * COLS; sheet.height = C * Math.ceil(rows.length / COLS); const S = sheet.getContext('2d');
  const cv = document.createElement('canvas'); cv.width = cv.height = C; const x = cv.getContext('2d');
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = C; const t = tmp.getContext('2d');
  const snap = () => { t.clearRect(0, 0, C, C); t.filter = 'none'; t.globalAlpha = 1; t.drawImage(cv, 0, 0); };
  // a stroked shape in the sheet's style: dark outline, colour, a thin light core
  const ink = (path, color, lw = 3, core = true) => {
    x.lineCap = x.lineJoin = 'round';
    x.strokeStyle = K; x.lineWidth = lw + 3; x.beginPath(); path(); x.stroke();
    x.strokeStyle = color; x.lineWidth = lw; x.beginPath(); path(); x.stroke();
    if (core && lw >= 3) { x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.beginPath(); path(); x.stroke(); }
  };
  const solid = (path, color, lw = 2) => {
    x.lineJoin = 'round'; x.beginPath(); path(); x.closePath(); x.strokeStyle = K; x.lineWidth = lw + 1.5; x.stroke();
    x.fillStyle = color; x.fill();
    x.save(); x.clip(); const g = x.createLinearGradient(0, 0, C, C); g.addColorStop(0, 'rgba(255,255,255,.45)'); g.addColorStop(.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = g; x.fillRect(0, 0, C, C); x.restore();
  };
  const head = (x1, y1, x2, y2, color, s = 7) => { const a = Math.atan2(y2 - y1, x2 - x1);
    solid(() => { x.moveTo(x2 + Math.cos(a) * s * .5, y2 + Math.sin(a) * s * .5); x.lineTo(x2 - Math.cos(a - .5) * s, y2 - Math.sin(a - .5) * s); x.lineTo(x2 - Math.cos(a + .5) * s, y2 - Math.sin(a + .5) * s); }, color, 1.5); };
  const starP = (cx, cy, r, n, inner = .4) => () => { for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * inner : r; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } };
  const OPS = {
    marks: (pts, c) => { for (const [a, b] of pts) solid(starP(a, b, 4.5, 4, .3), c, 1); },
    hue: (deg) => { snap(); x.clearRect(0, 0, C, C); x.filter = `hue-rotate(${deg}deg)`; x.drawImage(tmp, 0, 0); x.filter = 'none'; },
    soft: (a) => { snap(); x.filter = 'blur(5px) brightness(.8)'; x.globalAlpha = a; x.drawImage(tmp, 0, 0); x.filter = 'none'; x.globalAlpha = 1; },
    dark: (a) => { x.fillStyle = `rgba(6,8,20,${a})`; x.fillRect(0, 0, C, C); },
    flip: () => { snap(); x.clearRect(0, 0, C, C); x.save(); x.translate(C, 0); x.scale(-1, 1); x.drawImage(tmp, 0, 0); x.restore(); },
    noplus: () => { const d = x.getImageData(24, 6, 12, 14).data; let r = 0, g = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const gr = x.createRadialGradient(52, 12, 2, 52, 12, 15); gr.addColorStop(0, `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`); gr.addColorStop(.75, `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`); gr.addColorStop(1, `rgba(${r / n | 0},${g / n | 0},${b / n | 0},0)`);
      x.fillStyle = gr; x.fillRect(36, 0, 28, 28); },
    star: (cx, cy, r, c) => solid(starP(cx, cy, r, 4, .32), c, 1.5),
    up: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r); x.lineTo(cx + r * .8, cy - r * .1); x.lineTo(cx + r * .32, cy - r * .1); x.lineTo(cx + r * .32, cy + r * .8); x.lineTo(cx - r * .32, cy + r * .8); x.lineTo(cx - r * .32, cy - r * .1); x.lineTo(cx - r * .8, cy - r * .1); }, c, 1.5),
    crack: (cx, cy, len, c) => { const p = [[-.5, 0], [-.3, -.09], [-.12, .06], [.05, -.1], [.22, .05], [.38, -.06], [.5, 0]];
      ink(() => p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](cx + a * len, cy + b * len)), c, 2.5);
      ink(() => { x.moveTo(cx - .12 * len, cy + .06 * len); x.lineTo(cx - .2 * len, cy - .26 * len); x.moveTo(cx + .22 * len, cy + .05 * len); x.lineTo(cx + .3 * len, cy - .22 * len); }, c, 1.5, false); },
    arrow: (x1, y1, x2, y2, c, lw = 3) => { ink(() => { x.moveTo(x1, y1); x.lineTo(x2, y2); }, c, lw); head(x1, y1, x2, y2, c, lw * 2.4); },
    coin: (cx, cy, r) => { solid(() => x.arc(cx, cy, r, 0, 7), '#ffcf3a', 2); x.strokeStyle = '#9a6a10'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, r * .68, 0, 7); x.stroke();
      x.beginPath(); x.moveTo(cx, cy - r * .4); x.lineTo(cx + r * .38, cy + r * .32); x.lineTo(cx - r * .38, cy + r * .32); x.closePath(); x.stroke(); },
    ring: (cx, cy, r, c, lw = 2, sq = 1) => ink(() => x.ellipse(cx, cy, r, r * sq, 0, 0, 7), c, lw, false),
    slash: (x1, y1, x2, y2, c, lw = 3) => solid(() => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, nx = -(y2 - y1) * .18, ny = (x2 - x1) * .18; x.moveTo(x1, y1); x.quadraticCurveTo(mx + nx, my + ny, x2, y2); x.quadraticCurveTo(mx + nx * (1 + lw * .25), my + ny * (1 + lw * .25), x1, y1); }, c, 1.5),
    blades: (cx, cy, c) => { for (const s of [-1, 1]) { ink(() => { x.moveTo(cx - s * 13, cy + 13); x.lineTo(cx + s * 13, cy - 13); }, c, 3); ink(() => { x.moveTo(cx - s * 13 - 4, cy + 7); x.lineTo(cx - s * 13 + 4 * s * s, cy + 13 + 2); }, '#e0a850', 2, false); } },
    fan: (cx, cy, r, n, c, spread = 1.25) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * (spread * 2 / Math.max(1, n - 1)), x2 = cx + Math.cos(a) * r, y2 = cy + Math.sin(a) * r;
      solid(() => { x.moveTo(x2, y2); x.lineTo(cx + Math.cos(a + .16) * r * .45, cy + Math.sin(a + .16) * r * .45); x.lineTo(cx + Math.cos(a) * r * .3, cy + Math.sin(a) * r * .3); x.lineTo(cx + Math.cos(a - .16) * r * .45, cy + Math.sin(a - .16) * r * .45); }, c, 1.2); } },
    flame: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r * 1.3); x.quadraticCurveTo(cx + r * 1.1, cy - r * .1, cx + r * .6, cy + r * .7); x.quadraticCurveTo(cx, cy + r * 1.2, cx - r * .6, cy + r * .7); x.quadraticCurveTo(cx - r * 1.1, cy, cx - r * .2, cy - r * .5); x.quadraticCurveTo(cx - r * .1, cy - r * .9, cx, cy - r * 1.3); }, c, 1.2),
    drop: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r * 1.4); x.quadraticCurveTo(cx + r * 1.3, cy + r * .2, cx, cy + r); x.quadraticCurveTo(cx - r * 1.3, cy + r * .2, cx, cy - r * 1.4); }, c, 1.5),
    uturn: (cx, cy, r, c) => { ink(() => { x.moveTo(cx - r, cy + r * 1.4); x.lineTo(cx - r, cy); x.arc(cx, cy, r, Math.PI, 0); x.lineTo(cx + r, cy + r * 1.1); }, c, 3); head(cx + r, cy, cx + r, cy + r * 1.5, c, 8); },
    eye: (cx, cy, r, c, crossed) => { solid(() => { x.moveTo(cx - r, cy); x.quadraticCurveTo(cx, cy - r * .9, cx + r, cy); x.quadraticCurveTo(cx, cy + r * .9, cx - r, cy); }, '#f4f0ff', 1.5); solid(() => x.arc(cx, cy, r * .38, 0, 7), c, 1);
      if (crossed) ink(() => { x.moveTo(cx - r, cy + r * .8); x.lineTo(cx + r, cy - r * .8); }, '#e03040', 3); },
    wrap: (x1, y1, x2, y2, c) => { const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny); ink(() => { for (let i = 0; i <= 40; i++) { const k = .2 + .6 * i / 40, s = Math.sin(i / 40 * Math.PI * 6) * 5; x[i ? 'lineTo' : 'moveTo'](x1 + (x2 - x1) * k + nx / l * s, y1 + (y2 - y1) * k + ny / l * s); } }, c, 1.8, false); },
    // ---- the rogue's own (Roy 26.11)
    puddle: (cx, cy, w, c) => { x.save(); x.globalAlpha = .85; solid(() => x.ellipse(cx, cy, w, w * .3, 0, 0, 7), c, 1.5); x.restore(); for (const [a, b] of [[-.5, -.05], [.35, .08], [.05, -.1]]) solid(() => x.arc(cx + a * w, cy + b * w, 2.2, 0, 7), '#d8ffb0', .6); },
    vial: (cx, cy, r, c) => { solid(() => { x.moveTo(cx - 3, cy - r * 1.3); x.lineTo(cx + 3, cy - r * 1.3); x.lineTo(cx + 3, cy - r * .55); x.quadraticCurveTo(cx + r, cy - r * .3, cx + r, cy + r * .4); x.lineTo(cx + r * .2, cy + r * .9); x.lineTo(cx - r * .3, cy + r * .5); x.lineTo(cx - r * .8, cy + r * .95); x.quadraticCurveTo(cx - r, cy, cx - 3, cy - r * .55); }, c, 1.5);
      solid(() => x.rect(cx - 4, cy - r * 1.6, 8, 4), '#8a5a30', 1); ink(() => { x.moveTo(cx - r * .3, cy + r * .5); x.lineTo(cx, cy + r * .1); x.lineTo(cx + r * .2, cy + r * .9); }, K, 1, false); },
    arcback: (x1, y1, x2, y2, c) => { ink(() => { x.moveTo(x1, y1); x.quadraticCurveTo(x1 - 4, y2, x2, y2); }, c, 2.2); head(x1 - 4, y2, x2, y2, c, 6); },
    boot: (cx, cy, r, c) => { solid(() => { x.moveTo(cx - r * .45, cy - r); x.lineTo(cx + r * .15, cy - r); x.lineTo(cx + r * .2, cy + r * .2); x.lineTo(cx + r * .95, cy + r * .45); x.lineTo(cx + r * .95, cy + r * .8); x.lineTo(cx - r * .5, cy + r * .8); }, c, 1.5);
      for (let i = 0; i < 3; i++) solid(() => { const yy = cy - r * .8 + i * r * .28; x.moveTo(cx - r * .45, yy); x.quadraticCurveTo(cx - r * 1.3, yy - r * .35, cx - r * 1.6 + i * r * .2, yy - r * .1); x.quadraticCurveTo(cx - r * 1.1, yy + r * .12, cx - r * .45, yy + r * .2); }, '#ffffff', 1); },
    reticle: (cx, cy, r, c) => { ink(() => x.arc(cx, cy, r, 0, 7), c, 2.5); ink(() => x.arc(cx, cy, r * .45, 0, 7), c, 2); for (const [a, b] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) ink(() => { x.moveTo(cx + a * r * 1.25, cy + b * r * 1.25); x.lineTo(cx + a * r * .6, cy + b * r * .6); }, c, 2.2); },
    notch: (cx, cy, r, c) => solid(() => { x.moveTo(cx + r * .2, cy - r * .2); x.lineTo(cx + r * .95, cy - r * .95); x.lineTo(cx + r * .8, cy - r * .55); x.lineTo(cx + r * .35, cy - r * .05); }, c, 1.2),
    ghost: (a) => { snap(); x.clearRect(0, 0, C, C); x.drawImage(tmp, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(150,130,220,.3)'; x.fillRect(0, 0, C, C); x.globalCompositeOperation = 'source-over';
      snap(); x.clearRect(0, 0, C, C); x.fillStyle = '#1a1030'; x.fillRect(0, 0, C, C); x.globalAlpha = a; x.drawImage(tmp, 0, 0); x.globalAlpha = 1; },
    mask: (cx, cy, w, c) => { solid(() => { x.moveTo(cx - w, cy - 3); x.quadraticCurveTo(cx, cy - 9, cx + w, cy - 3); x.quadraticCurveTo(cx + w * .8, cy + 7, cx + 2, cy + 4); x.lineTo(cx, cy + 1); x.lineTo(cx - 2, cy + 4); x.quadraticCurveTo(cx - w * .8, cy + 7, cx - w, cy - 3); }, c, 1.5);
      for (const s of [-1, 1]) { x.fillStyle = '#f4e8ff'; x.beginPath(); x.ellipse(cx + s * w * .42, cy - 1.5, 3.2, 1.8, s * .3, 0, 7); x.fill(); } },
    speed: (x0, y0, n, c) => { for (let i = 0; i < n; i++) ink(() => { x.moveTo(x0, y0 - i * 6); x.lineTo(x0 + 12 + (i % 2) * 6, y0 - i * 6); }, c, 1.6, false); },
    star8: (cx, cy, r, c) => solid(starP(cx, cy, r, 8, .28), c, 1.5),
    sparks: (cx, cy, r, c) => { for (let i = 0; i < 9; i++) { const a = i * 2.39, q = r * (.55 + (i % 3) * .2); solid(starP(cx + Math.cos(a) * q, cy + Math.sin(a) * q, 2.6, 4, .3), c, .6); } },
    hand: (cx, cy, r, c) => solid(() => { x.moveTo(cx - r, cy + r * .4); x.quadraticCurveTo(cx - r * .9, cy - r * .3, cx - r * .4, cy - r * .2); x.lineTo(cx - r * .4, cy - r * .7); x.lineTo(cx - r * .1, cy - r * .7); x.lineTo(cx - r * .05, cy - r * .3); x.lineTo(cx + r * .3, cy - r * .3); x.lineTo(cx + r * .3, cy - r * .8); x.lineTo(cx + r * .6, cy - r * .8); x.lineTo(cx + r * .65, cy - r * .2); x.quadraticCurveTo(cx + r * 1.1, cy - r * .1, cx + r, cy + r * .4); }, c, 1.5),
    gem: (cx, cy, r, c) => { solid(() => { x.moveTo(cx, cy - r); x.lineTo(cx + r, cy - r * .2); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy - r * .2); }, c, 1.5); ink(() => { x.moveTo(cx - r, cy - r * .2); x.lineTo(cx + r, cy - r * .2); x.moveTo(cx, cy - r); x.lineTo(cx, cy + r); }, '#ffffff', 1, false); },
    dagger: (x1, y1, x2, y2, c) => { const a = Math.atan2(y2 - y1, x2 - x1), L = Math.hypot(x2 - x1, y2 - y1), nx = -Math.sin(a), ny = Math.cos(a), px = (k) => x1 + Math.cos(a) * L * k, py = (k) => y1 + Math.sin(a) * L * k; // the tip at (x1, y1), the pommel at (x2, y2)
      solid(() => { x.moveTo(x1, y1); x.lineTo(px(.62) + nx * 3, py(.62) + ny * 3); x.lineTo(px(.62) - nx * 3, py(.62) - ny * 3); }, c, 1.2);
      ink(() => { x.moveTo(px(.64) + nx * 6, py(.64) + ny * 6); x.lineTo(px(.64) - nx * 6, py(.64) - ny * 6); }, '#e0a850', 2.5, false); ink(() => { x.moveTo(px(.68), py(.68)); x.lineTo(x2, y2); }, '#6a4a2a', 3, false); },
    ghostshift: (dx, dy, a) => { snap(); x.save(); x.globalAlpha = a; x.globalCompositeOperation = 'destination-over'; x.drawImage(tmp, dx, dy); x.restore(); x.save(); x.globalAlpha = a * .7; x.filter = 'brightness(.35) hue-rotate(40deg)'; x.drawImage(tmp, dx, dy); x.restore(); x.filter = 'none'; x.drawImage(tmp, 0, 0); },
    firering: (cx, cy, r, c, k2) => { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * .55; OPS.flame(px, py - 3, i % 2 ? 5 : 6.5, i % 3 ? c : '#e8a0ff'); }
      for (let i = 0; i < 7; i++) { const a = i * 2.2 + .4; solid(starP(cx + Math.cos(a) * r * .7, cy - 6 + Math.sin(a) * r * .4, 2.2, 4, .3), k2, .5); } },
    shades: (cx, cy, r, n, c, edge) => { for (let i = 0; i < n; i++) { const a = Math.PI + i * Math.PI / (n - 1), px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * .45, h = 9 + (i % 2);
      solid(() => { x.moveTo(px, py - h); x.quadraticCurveTo(px + h * .55, py - h * .9, px + h * .5, py); x.lineTo(px - h * .5, py); x.quadraticCurveTo(px - h * .55, py - h * .9, px, py - h); }, c, 1); ink(() => x.arc(px, py - h * .62, 2.2, Math.PI, 0), edge, 1.2, false); } },
    clock: (cx, cy, r, c) => { solid(() => x.arc(cx, cy, r, 0, 7), '#2a2040', 2); ink(() => x.arc(cx, cy, r, 0, 7), c, 2.5); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ink(() => { x.moveTo(cx + Math.cos(a) * r * .78, cy + Math.sin(a) * r * .78); x.lineTo(cx + Math.cos(a) * r * .92, cy + Math.sin(a) * r * .92); }, c, 1.2, false); }
      ink(() => { x.moveTo(cx, cy); x.lineTo(cx, cy - r * .7); x.moveTo(cx, cy); x.lineTo(cx + r * .5, cy + r * .1); }, '#ffffff', 2, false); },
    obsidian: (cx, cy, r) => { solid(() => x.ellipse(cx, cy, r, r * .55, 0, 0, 7), '#1a0e24', 2); ink(() => { x.moveTo(cx - r * .7, cy); x.lineTo(cx - r * .2, cy - r * .2); x.lineTo(cx + r * .3, cy + r * .1); x.lineTo(cx + r * .75, cy - r * .1); }, '#b050ff', 1.4, false); },
  };
  const plus = () => { const k = 64 / 48, R = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a * k, b * k, w * k, h * k); };
    R(32, 3, 13, 13, '#0e0a08'); R(33, 4, 11, 11, '#2f9a3e'); R(33, 4, 11, 1, '#7fe08a'); R(33, 4, 1, 11, '#5ac868'); R(33, 14, 11, 1, '#1a5a24'); R(35, 8, 7, 3, '#fff'); R(37, 6, 3, 7, '#fff'); };
  const hasPlus = () => { const d = x.getImageData(43, 4, 17, 17).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 90 && d[i + 1] > d[i] * 1.3 && d[i + 1] > d[i + 2] * 1.3) n++; return n / (d.length / 4) > .25; };
  const notes = [];
  rows.forEach((r, i) => {
    x.clearRect(0, 0, C, C); x.filter = 'none'; x.globalAlpha = 1;
    x.drawImage(im, (r.from % SRC_COLS) * C, Math.floor(r.from / SRC_COLS) * C, C, C, 0, 0, C, C);
    const had = hasPlus();
    for (const [op, ...a] of r.ops) { if (!OPS[op]) throw new Error('op ' + op); OPS[op](...a); }
    if (r.buff && (!had || r.ops.some(([o]) => o === 'soft' || o === 'zoom' || o === 'flip' || o === 'noplus'))) plus();
    if (!r.buff && had && !r.ops.some(([o]) => o === 'noplus')) notes.push(r.spec + ': base cell ' + r.from + ' shows a "+" on a non-BUFF');
    S.drawImage(cv, (i % COLS) * C, Math.floor(i / COLS) * C);
  });
  return { webp: sheet.toDataURL('image/webp', .92), png: sheet.toDataURL('image/png'), notes };
}, { src, rows });
await browser.close();
for (const n of out.notes) console.log('note', n);
fs.writeFileSync(path.join(ROOT, 'js/skillsv4/sheet_rog.js'), `// GENERATED by tools/skills_rog_atlas.mjs: do not edit by hand. The rogue's 32 skill icons (512x256 WebP, 64 px cells,\n// cell = rework_rog.js ROG_ICON_CELL), one data URL. The manifest: rog/icons_data.js.\nexport const SHEET_ROG = { cell: 64, cols: 8, w: 512, h: 256 };\nexport const SHEET_ROG_URL = '${out.webp}';\n`);
const pi = process.argv.indexOf('--png');
if (pi > 0) fs.writeFileSync(process.argv[pi + 1], Buffer.from(out.png.split(',')[1], 'base64'));
console.log('sheet_rog.js', Math.round(out.webp.length / 1024) + ' KB', rows.length, 'icons');
