// skills190 (Roy 15.11): the skill icon sheet in a real browser (headless Chromium; serves the worktree itself on PORT).
//   PORT=<free port> node tests/skills190_icons.mjs        (SHOT=<png path> also saves a picture of all 193 in the UI's slot frames)
// Checks: the DOM sprite shows each skill's own cell (pixels of a painted icon = the sheet's cell), the canvas path and the <img> path
// give the same pixels, an unknown id is a plain field (no broken image), no image request goes out (the sheet is a data URL),
// painting all 193 is a one-off cost (timed), and nothing of it runs per frame (no rAF, no timers left).
import { serve, browserUp, ok, tally, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 8790);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
try {
  const page = await browser.newPage({ viewport: { width: 1010, height: 640 } });
  const reqs = []; page.on('request', (r) => { if (/\.(png|webp|jpe?g)(\?|$)/.test(r.url())) reqs.push(r.url()); });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const HTML = '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:8px;background:#0b0910;font:12px sans-serif;color:#e8dcc0}.row{display:flex;gap:4px;align-items:center;margin:2px 0}.lab{width:74px;margin-left:10px}</style></head><body><div id="out"></div></body></html>';
  await page.route(`http://127.0.0.1:${PORT}/__sv4test*`, (rt) => rt.fulfill({ contentType: 'text/html', body: HTML })); // (a page on the server's origin)
  await page.goto(`http://127.0.0.1:${PORT}/__sv4test?skillswa=0`); // (Roy 25.11: the 193 of the first sheet as they were; the warrior's and the archer's second sheet is tests/skills_wa.mjs ui)
  const r = await page.evaluate(async () => {
    let raf = 0; const rq = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { raf++; return rq(f); };
    const I = await import('/js/skillsv4/icons.js'), X = await import('/js/skillsv4/index.js'), M = await import('/js/skillsv4/atlasmeta.js');
    const out = document.getElementById('out');
    const t0 = performance.now();
    const groups = [['tutorial', X.SKILLS_V4.filter((s) => !s.job)]];
    for (const j of ['warrior', 'archer', 'rogue']) for (let t = 1; t <= 5; t++) groups.push([`${j} ${t}`, X.tierSkills(j, t)]);
    groups.push(['wizard 1', X.tierSkills('mage', 1)]);
    for (const p of ['damage', 'support']) for (let t = 2; t <= 5; t++) groups.push([`${p} ${t}`, X.tierSkills('mage', t, p)]);
    // 3 groups a line (the tutorial alone): one slot frame each, 24 px icons in the test picture, the HUD's 48 px checked below
    let line = null;
    groups.forEach(([lab, list], i) => {
      if (i === 0 || (i - 1) % 3 === 0) { line = document.createElement('div'); line.className = 'row'; out.appendChild(line); }
      const l = document.createElement('span'); l.className = 'lab'; l.textContent = lab; line.appendChild(l);
      for (const s of list) { const e = I.slotEl(s.id, 24); e.title = s.name.en; line.appendChild(e); }
    });
    const big = document.createElement('div'); big.className = 'row'; out.appendChild(big);
    for (const id of ['SKL-000', 'SKL-003', 'SKL-083', 'SKL-120', 'SKL-164', 'SKL-192']) big.appendChild(I.slotEl(id, 48));
    const domMs = performance.now() - t0;
    // the sheet's own pixels of a cell, to compare with
    const im = await I.loadSheet(), C = M.SHEET.cell;
    const ref = document.createElement('canvas'); ref.width = im.naturalWidth; ref.height = im.naturalHeight; const ro = ref.getContext('2d'); ro.drawImage(im, 0, 0);
    const cellPx = (n, x, y) => Array.from(ro.getImageData((n % M.SHEET.cols) * C + x, Math.floor(n / M.SHEET.cols) * C + y, 1, 1).data);
    // canvas path at the cell's own size: pixel for pixel
    const cv = document.createElement('canvas'); cv.width = cv.height = C; const co = cv.getContext('2d');
    let canvasSame = true;
    for (const n of [0, 7, 83, 120, 191, 192]) { co.clearRect(0, 0, C, C); I.drawIcon(co, n, 0, 0, C); for (const [x, y] of [[10, 10], [32, 32], [50, 20]]) if (cellPx(n, x, y).join() !== Array.from(co.getImageData(x, y, 1, 1).data).join()) canvasSame = false; }
    // DOM path: the element's background size / offset point at the right cell (64 px: offset = -col*64, -row*64)
    const e = I.iconEl('SKL-083', 64); document.body.appendChild(e);
    const cs = getComputedStyle(e), domRight = cs.backgroundPosition === `${-(83 % 14) * 64}px ${-Math.floor(83 / 14) * 64}px` && cs.backgroundSize === `${M.SHEET.w}px ${M.SHEET.h}px` && /^url\("data:image\/webp/.test(cs.backgroundImage);
    const u = I.iconEl('SKL-999', 48); document.body.appendChild(u);
    const unknownPlain = getComputedStyle(u).backgroundImage === 'none';
    // <img> path
    const url = await I.iconURL('SKL-120'); const img = new Image(); await new Promise((r) => { img.onload = r; img.src = url; });
    const t = document.createElement('canvas'); t.width = t.height = C; const to = t.getContext('2d'); to.drawImage(img, 0, 0);
    const imgSame = [[10, 10], [32, 32]].every(([x, y]) => cellPx(120, x, y).join() === Array.from(to.getImageData(x, y, 1, 1).data).join());
    e.remove(); u.remove();
    const styleTags = document.querySelectorAll('#sv4-css').length;
    await new Promise((r) => setTimeout(r, 300));
    return { domMs, canvasSame, domRight, unknownPlain, imgSame, url: url.slice(0, 5), raf, styleTags, n: document.querySelectorAll('.sv4i').length };
  });
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  ok('all 193 icons + 6 large painted', r.n === 199, r.n);
  ok('the DOM sprite points at the skill\'s own cell of the one sheet', r.domRight);
  ok('canvas drawIcon = the sheet\'s cell, pixel for pixel', r.canvasSame);
  ok('<img> path (iconURL) = the sheet\'s cell', r.imgSame, r.url);
  ok('an unknown id shows a plain field, not a broken image', r.unknownPlain);
  ok('no image request at all (the sheet travels in the code)', reqs.length === 0, reqs.slice(0, 3));
  ok('one stylesheet for every icon', r.styleTags === 1);
  ok('nothing runs per frame (no animation frame asked)', r.raf === 0, r.raf);
  console.log(`INFO  painting 199 icons (DOM) took ${r.domMs.toFixed(1)} ms once`);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT, clip: { x: 0, y: 0, width: 1010, height: 360 } }); console.log('shot', process.env.SHOT); }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
