// Builds js/skillsv4/sheet_wa.js: the SECOND icon sheet, the 64 icons of the warrior's and the archer's rework (Roy 25.11).
//   node tools/skills_wa_atlas.mjs           build (headless Chromium: canvas 2D; no file is downloaded, nothing external)
//   node tools/skills_wa_atlas.mjs --png F   also write the sheet as a PNG to F (to look at it)
// Every icon starts from a cell of the game's own sheet (sheet.js) and follows its row of js/skillsv4/wa/icons_data.js:
// reuse = the cell as it is, adapt / new = the ops below drawn on it in the sheet's style (dark outline, bright core, top-left light).
// The green "+" badge is drawn on a BUFF whose base cell has none; ['noplus'] paints an old badge out.
// Env: PW_CORE, CHROMIUM (the tests' defaults). Run under `flock /tmp/chrome.lock` where browsers are shared.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REWORK } from '../js/skillsv4/rework.js';
import { ICONS } from '../js/skillsv4/wa/icons_data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const CHROMIUM = process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const src = fs.readFileSync(path.join(ROOT, 'js/skillsv4/sheet.js'), 'utf8').match(/SHEET_URL = '([^']+)'/)[1];
const rows = REWORK.map((r) => ({ spec: r.spec, buff: r.cat === 'BUFF', ...ICONS[r.spec] }));
for (const r of rows) if (r.from == null) throw new Error('no icon row for ' + r.spec);

const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
const page = await browser.newPage({ viewport: { width: 600, height: 600 } });
const out = await page.evaluate(async ({ src, rows }) => {
  const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = src; });
  const C = 64, COLS = 8, SRC_COLS = 14, K = '#0c0810';
  const sheet = document.createElement('canvas'); sheet.width = sheet.height = C * COLS; const S = sheet.getContext('2d');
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
    zoom: (k) => { snap(); x.clearRect(0, 0, C, C); x.drawImage(tmp, C / 2 - C * k / 2, C / 2 - C * k / 2, C * k, C * k); },
    noplus: () => { const d = x.getImageData(24, 6, 12, 14).data; let r = 0, g = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      const gr = x.createRadialGradient(52, 12, 2, 52, 12, 15); gr.addColorStop(0, `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`); gr.addColorStop(.75, `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`); gr.addColorStop(1, `rgba(${r / n | 0},${g / n | 0},${b / n | 0},0)`);
      x.fillStyle = gr; x.fillRect(36, 0, 28, 28); },
    star: (cx, cy, r, c) => solid(starP(cx, cy, r, 4, .32), c, 1.5),
    star5: (cx, cy, r, c) => solid(starP(cx, cy, r, 5, .45), c, 1.5),
    heart: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy + r * .9); x.bezierCurveTo(cx - r * 1.5, cy - r * .1, cx - r * .7, cy - r * 1.1, cx, cy - r * .35); x.bezierCurveTo(cx + r * .7, cy - r * 1.1, cx + r * 1.5, cy - r * .1, cx, cy + r * .9); }, c),
    up: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r); x.lineTo(cx + r * .8, cy - r * .1); x.lineTo(cx + r * .32, cy - r * .1); x.lineTo(cx + r * .32, cy + r * .8); x.lineTo(cx - r * .32, cy + r * .8); x.lineTo(cx - r * .32, cy - r * .1); x.lineTo(cx - r * .8, cy - r * .1); }, c, 1.5),
    waves: (cx, cy, n, c) => { for (let i = 0; i < n; i++) ink(() => x.arc(cx - 8 + i * 6, cy, 9, -1, 1), c, 2, false); },
    crack: (cx, cy, len, c) => { const p = [[-.5, 0], [-.3, -.09], [-.12, .06], [.05, -.1], [.22, .05], [.38, -.06], [.5, 0]];
      ink(() => p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](cx + a * len, cy + b * len)), c, 2.5);
      ink(() => { x.moveTo(cx - .12 * len, cy + .06 * len); x.lineTo(cx - .2 * len, cy - .26 * len); x.moveTo(cx + .22 * len, cy + .05 * len); x.lineTo(cx + .3 * len, cy - .22 * len); }, c, 1.5, false); },
    arrow: (x1, y1, x2, y2, c, lw = 3) => { ink(() => { x.moveTo(x1, y1); x.lineTo(x2, y2); }, c, lw); head(x1, y1, x2, y2, c, lw * 2.4); },
    arcline: (x1, y1, x2, y2, h, c) => { ink(() => { x.moveTo(x1, y1); x.quadraticCurveTo((x1 + x2) / 2, y1 - h * 2, x2, y2); }, c, 2.5); head((x1 + x2) / 2, y1 - h, x2, y2, c, 7); },
    horns: (cx, cy, w, c) => { for (const s of [-1, 1]) solid(() => { x.moveTo(cx + s * w * .15, cy + 6); x.quadraticCurveTo(cx + s * w * .7, cy + 6, cx + s * w * .6, cy - 9); x.quadraticCurveTo(cx + s * w * .45, cy + 1, cx + s * w * .15, cy); }, '#e8e0d0', 1.5);
      solid(() => x.arc(cx, cy + 4, 4, 0, 7), c, 1); },
    coin: (cx, cy, r) => { solid(() => x.arc(cx, cy, r, 0, 7), '#ffcf3a', 2); x.strokeStyle = '#9a6a10'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, r * .68, 0, 7); x.stroke();
      x.beginPath(); x.moveTo(cx, cy - r * .4); x.lineTo(cx + r * .38, cy + r * .32); x.lineTo(cx - r * .38, cy + r * .32); x.closePath(); x.stroke(); },
    inward: (cx, cy, r, c) => { for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r, x2 = cx + Math.cos(a) * r * .6, y2 = cy + Math.sin(a) * r * .6;
      ink(() => { x.moveTo(x1, y1); x.lineTo(x2, y2); }, c, 2.5); head(x1, y1, x2, y2, c, 6); } },
    ring: (cx, cy, r, c, lw = 2, sq = 1) => ink(() => x.ellipse(cx, cy, r, r * sq, 0, 0, 7), c, lw, false),
    slash: (x1, y1, x2, y2, c, lw = 3) => solid(() => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, nx = -(y2 - y1) * .18, ny = (x2 - x1) * .18; x.moveTo(x1, y1); x.quadraticCurveTo(mx + nx, my + ny, x2, y2); x.quadraticCurveTo(mx + nx * (1 + lw * .25), my + ny * (1 + lw * .25), x1, y1); }, c, 1.5),
    sword: (cx, cy, len, c) => { const d = Math.sign(len), L = Math.abs(len); // the tip at (cx, cy); len > 0: the hilt above (planted), < 0: the hilt below
      solid(() => { x.moveTo(cx, cy); x.lineTo(cx + 3, cy - d * 5); x.lineTo(cx + 3, cy - d * L * .72); x.lineTo(cx - 3, cy - d * L * .72); x.lineTo(cx - 3, cy - d * 5); }, c, 1.5);
      solid(() => x.rect(cx - 8, cy - d * L * .72 - (d > 0 ? 3 : 0), 16, 3), '#e0a850', 1); solid(() => x.rect(cx - 1.5, cy - d * L - (d > 0 ? 0 : -0) + (d > 0 ? 0 : -L * .25), 3, L * .25), '#8a5a30', 1); },
    blades: (cx, cy, c) => { for (const s of [-1, 1]) { ink(() => { x.moveTo(cx - s * 13, cy + 13); x.lineTo(cx + s * 13, cy - 13); }, c, 3); ink(() => { x.moveTo(cx - s * 13 - 4, cy + 7); x.lineTo(cx - s * 13 + 4 * s * s, cy + 13 + 2); }, '#e0a850', 2, false); } },
    dome: (cx, cy, r, c) => { x.save(); x.globalAlpha = .45; solid(() => x.arc(cx, cy, r, Math.PI, 0), c, 1); x.restore(); ink(() => x.arc(cx, cy, r, Math.PI, 0), c, 2.5); ink(() => x.ellipse(cx, cy, r, r * .22, 0, 0, 7), c, 1.5, false); },
    shields: (cx, cy, r, n, c) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      solid(() => { x.moveTo(px - 5, py - 6); x.lineTo(px + 5, py - 6); x.lineTo(px + 5, py + 1); x.quadraticCurveTo(px + 4, py + 6, px, py + 8); x.quadraticCurveTo(px - 4, py + 6, px - 5, py + 1); }, c, 1.5); } },
    rift: (x1, y1, x2, y2, dark, glow) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const lens = (k) => () => { x.moveTo(x1, y1); x.quadraticCurveTo(mx, my - k, x2, y2); x.quadraticCurveTo(mx, my + k, x1, y1); };
      x.save(); x.shadowColor = glow; x.shadowBlur = 8; x.fillStyle = glow; x.beginPath(); lens(15)(); x.fill(); x.restore(); x.fillStyle = dark; x.beginPath(); lens(10)(); x.fill();
      x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.moveTo(x1, y1); x.quadraticCurveTo(mx, my - 15, x2, y2); x.stroke(); },
    fan: (cx, cy, r, n, c, spread = 1.25) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i - (n - 1) / 2) * (spread * 2 / Math.max(1, n - 1)), x2 = cx + Math.cos(a) * r, y2 = cy + Math.sin(a) * r;
      solid(() => { x.moveTo(x2, y2); x.lineTo(cx + Math.cos(a + .16) * r * .45, cy + Math.sin(a + .16) * r * .45); x.lineTo(cx + Math.cos(a) * r * .3, cy + Math.sin(a) * r * .3); x.lineTo(cx + Math.cos(a - .16) * r * .45, cy + Math.sin(a - .16) * r * .45); }, c, 1.2); } },
    belt: (cx, cy, r, c) => { ink(() => x.ellipse(cx, cy, r, r * .3, 0, 0, 7), c, 3.5); for (let i = 0; i < 7; i++) { const a = i * 2 * Math.PI / 7 + .3, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * .3; OPS.flame(px, py - 3, 5, i % 2 ? '#ffe070' : c); } },
    flame: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r * 1.3); x.quadraticCurveTo(cx + r * 1.1, cy - r * .1, cx + r * .6, cy + r * .7); x.quadraticCurveTo(cx, cy + r * 1.2, cx - r * .6, cy + r * .7); x.quadraticCurveTo(cx - r * 1.1, cy, cx - r * .2, cy - r * .5); x.quadraticCurveTo(cx - r * .1, cy - r * .9, cx, cy - r * 1.3); }, c, 1.2),
    drop: (cx, cy, r, c) => solid(() => { x.moveTo(cx, cy - r * 1.4); x.quadraticCurveTo(cx + r * 1.3, cy + r * .2, cx, cy + r); x.quadraticCurveTo(cx - r * 1.3, cy + r * .2, cx, cy - r * 1.4); }, c, 1.5),
    sit: (cx, cy, r, c) => { solid(() => x.arc(cx, cy - r * .95, r * .34, 0, 7), c, 1.2); solid(() => { x.moveTo(cx - r * .35, cy - r * .55); x.lineTo(cx + r * .35, cy - r * .55); x.lineTo(cx + r * .9, cy + r * .5); x.lineTo(cx - r * .9, cy + r * .5); }, c, 1.2); },
    dragon: (cx, cy, r, colors, eclipse) => { const body = eclipse ? '#2a2630' : '#c8402a';
      if (eclipse) { solid(() => x.arc(cx, cy - 2, r * .95, 0, 7), '#f4f0e4', 1.5); x.fillStyle = '#101018'; x.beginPath(); x.arc(cx + 5, cy - 4, r * .82, 0, 7); x.fill(); }
      solid(() => { x.moveTo(cx - r * .9, cy + r * .1); x.lineTo(cx - r * .35, cy - r * .35); x.lineTo(cx - r * .2, cy - r * .95); x.lineTo(cx + r * .1, cy - r * .5); x.lineTo(cx + r * .55, cy - r * .9); x.lineTo(cx + r * .5, cy - r * .3); x.lineTo(cx + r * .85, cy + r * .25); x.lineTo(cx + r * .3, cy + r * .2); x.lineTo(cx - r * .1, cy + r * .6); x.lineTo(cx - r * .85, cy + r * .5); x.lineTo(cx - r * .55, cy + r * .3); }, body, 2);
      solid(() => x.arc(cx - r * .12, cy - r * .08, r * .13, 0, 7), '#ffe070', 1);
      const n = colors.length; colors.forEach((c, i) => solid(() => x.arc(cx + (i - (n - 1) / 2) * (n > 2 ? 10 : 14), cy + r * .98, n > 2 ? 4 : 5, 0, 7), c, 1.2)); },
    zig: (pts, c) => { ink(() => pts.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a, b)), c, 2.5); const n = pts.length; head(pts[n - 2][0], pts[n - 2][1], pts[n - 1][0], pts[n - 1][1], c, 8); for (const [a, b] of pts.slice(1, -1)) solid(starP(a, b, 4, 4, .3), '#fff', 1); },
    ticks: (x1, y1, x2, y2, n, c) => { ink(() => { x.moveTo(x1, y1); x.lineTo(x2, y2); }, c, 2.5); head(x1, y1, x2, y2, c, 7); for (let i = 0; i < n; i++) { const px = x1 + (x2 - x1) * i / n; ink(() => { x.moveTo(px, y1 - 4); x.lineTo(px, y1 + 4); }, c, 1.5, false); } },
    bow: (cx, cy, r, c) => { ink(() => x.arc(cx - r * .5, cy, r, -1.15, 1.15), c, 3.5); ink(() => { x.moveTo(cx - r * .5 + Math.cos(1.15) * r, cy - Math.sin(1.15) * r); x.lineTo(cx - r * .5 + Math.cos(1.15) * r, cy + Math.sin(1.15) * r); }, '#fff', 1, false); },
    tri: (x1, y1, x2, y2, c) => { const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny); for (const o of [-6, 0, 6]) OPS.arrow(x1 + nx / l * o, y1 + ny / l * o, x2 + nx / l * o, y2 + ny / l * o, c, 2.2); },
    uturn: (cx, cy, r, c) => { ink(() => { x.moveTo(cx - r, cy + r * 1.4); x.lineTo(cx - r, cy); x.arc(cx, cy, r, Math.PI, 0); x.lineTo(cx + r, cy + r * 1.1); }, c, 3); head(cx + r, cy, cx + r, cy + r * 1.5, c, 8); },
    ice: (cx, cy, w, c) => { x.save(); x.globalAlpha = .8; solid(() => x.ellipse(cx, cy, w, w * .28, 0, 0, 7), c, 1.5); x.restore(); for (const o of [-.55, 0, .5]) solid(() => { x.moveTo(cx + o * w - 4, cy); x.lineTo(cx + o * w, cy - 11 - Math.abs(o) * -6); x.lineTo(cx + o * w + 4, cy); }, '#eaf8ff', 1.2); },
    rain: (n, c) => { for (let i = 0; i < n; i++) { const px = 8 + (i * 37 % 50), py = 10 + (i * 23 % 34); OPS.arrow(px + 3, py - 9, px, py, c, 1.6); } },
    dwarf: (cx, cy, h, c) => { solid(() => { x.moveTo(cx - h * .4, cy); x.lineTo(cx + h * .4, cy); x.lineTo(cx + h * .3, cy - h * .5); x.lineTo(cx - h * .3, cy - h * .5); }, c, 1.5); solid(() => x.arc(cx, cy - h * .68, h * .24, 0, 7), '#f0c8a0', 1.2);
      solid(() => { x.moveTo(cx - h * .3, cy - h * .8); x.lineTo(cx + h * .3, cy - h * .8); x.lineTo(cx + h * .05, cy - h * 1.45); }, '#c83a2a', 1.2); solid(() => x.arc(cx + h * .5, cy - h * .3, h * .26, 0, 7), '#8a6a3a', 1.2); },
    eye: (cx, cy, r, c, crossed) => { solid(() => { x.moveTo(cx - r, cy); x.quadraticCurveTo(cx, cy - r * .9, cx + r, cy); x.quadraticCurveTo(cx, cy + r * .9, cx - r, cy); }, '#f4f0ff', 1.5); solid(() => x.arc(cx, cy, r * .38, 0, 7), c, 1);
      if (crossed) ink(() => { x.moveTo(cx - r, cy + r * .8); x.lineTo(cx + r, cy - r * .8); }, '#e03040', 3); },
    radial: (cx, cy, r, n, c) => { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; ink(() => { x.moveTo(cx + Math.cos(a) * r * .45, cy + Math.sin(a) * r * .45); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }, c, 1.4, false); } },
    tree: (cx, cy, h) => { solid(() => x.rect(cx - 2, cy - h * .35, 4, h * .35), '#7a4a22', 1.2); solid(() => x.arc(cx, cy - h * .6, h * .34, 0, 7), '#3fae4a', 1.5); solid(() => x.arc(cx - h * .14, cy - h * .7, h * .13, 0, 7), '#8fe08a', 0); },
    funnel: (cx, cy, h, c) => { for (let i = 0; i < 4; i++) { const k = i / 3, w = 3 + k * h * .32; ink(() => x.ellipse(cx + Math.sin(i * 1.7) * 2, cy - k * h, w, w * .32, 0, 0, 7), c, 2, false); } },
    wrap: (x1, y1, x2, y2, c) => { const nx = -(y2 - y1), ny = x2 - x1, l = Math.hypot(nx, ny); ink(() => { for (let i = 0; i <= 40; i++) { const k = .2 + .6 * i / 40, s = Math.sin(i / 40 * Math.PI * 6) * 5; x[i ? 'lineTo' : 'moveTo'](x1 + (x2 - x1) * k + nx / l * s, y1 + (y2 - y1) * k + ny / l * s); } }, c, 1.8, false); },
    cloud: (cx, cy, w) => solid(() => { x.arc(cx - w * .5, cy + 2, w * .3, Math.PI * .5, Math.PI * 1.5); x.arc(cx - w * .15, cy - 4, w * .34, Math.PI, 0); x.arc(cx + w * .35, cy, w * .32, Math.PI * 1.3, Math.PI * .5); }, '#5a6078', 2),
    bolt: (x1, y1, x2, y2, c) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; ink(() => { x.moveTo(x1, y1); x.lineTo(mx - 4, my + 2); x.lineTo(mx + 4, my - 2); x.lineTo(x2, y2); }, c, 2.2); },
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
fs.writeFileSync(path.join(ROOT, 'js/skillsv4/sheet_wa.js'), `// GENERATED by tools/skills_wa_atlas.mjs: do not edit by hand. The warrior's and the archer's 64 skill icons (512x512 WebP, 64 px cells,\n// cell = rework.js ICON_CELL), one data URL. The manifest: wa/icons_data.js.\nexport const SHEET_WA = { cell: 64, cols: 8, w: 512, h: 512 };\nexport const SHEET_WA_URL = '${out.webp}';\n`);
const pi = process.argv.indexOf('--png');
if (pi > 0) fs.writeFileSync(process.argv[pi + 1], Buffer.from(out.png.split(',')[1], 'base64'));
console.log('sheet_wa.js', Math.round(out.webp.length / 1024) + ' KB', rows.length, 'icons');
