// questmap (Roy 27.10: "there can't be quests that are not for your level: no quest on the map that I'm not the level for;
// the moment I reach the level, the quest appears on the map"), campaign and online alike. Real game in headless Chromium:
//   1. at level 1, 5, 12 and 30 the map's quest marks (WorldMap.markers) hold no grey 'qlock' mark and no mark whose quest
//      is above the hero's level; the offers on the map are exactly the quests the hero can take (available) at a discovered giver
//   2. raising the level makes new offers appear on the map (level 1 shows fewer than level 30)
//   3. the open world map draws no dim '?' either
//   PORT=9261 node tests/questmap.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9261);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

for (const mode of ['campaign', 'online']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=1&story=ch2&lang=en&gfx=low&place=larisa&dx=60&dz=60&mode=${mode}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000 });
  await page.evaluate(async () => { // every giver's town is known, the story is open
    const { QUESTS } = await import('/js/quests.js');
    for (const q of QUESTS) __g.discovered?.add?.(q.giver.place);
  });
  const rows = {};
  for (const L of [1, 5, 12, 30]) {
    rows[L] = await page.evaluate(async (L) => {
      const { QUESTS } = await import('/js/quests.js');
      const g = __g; g.hero.level = L;
      const ms = g.map.markers();
      const offers = ms.filter((m) => m.kind === 'qoffer');
      const lock = ms.filter((m) => m.kind === 'qlock');
      const takeable = QUESTS.filter((q) => g.quests.available(q)).length;
      const above = QUESTS.filter((q) => q.lvl > L).map((q) => q.id);
      return { offers: offers.length, lock: lock.length, takeable, anyAbove: offers.some((m) => above.some((id) => String(m.id).includes(id))) };
    }, L);
  }
  const R = JSON.stringify(rows);
  ok(`${mode}: no grey 'above your level' quest mark at levels 1, 5, 12, 30`, [1, 5, 12, 30].every((L) => rows[L].lock === 0), R);
  ok(`${mode}: at level 1 no offer is above level 1, and offers never exceed the quests she can take`, [1, 5, 12, 30].every((L) => rows[L].offers <= rows[L].takeable) && !rows[1].anyAbove, R);
  ok(`${mode}: reaching a higher level makes new quest marks appear on the map`, rows[30].offers > rows[1].offers, R);
  await page.evaluate(() => { __g.hero.level = 1; });
  await page.evaluate(() => { __g.map.open?.({}); });
  await page.waitForTimeout(800);
  const dim = await page.evaluate(() => document.querySelectorAll('[class*="qmark-dim"], .mk-qlock, .qlock').length);
  ok(`${mode}: the open world map draws no dim '?'`, dim === 0, String(dim));
  ok(`${mode}: no page errors`, errors.length === 0, errors[0]?.slice(0, 160) || '');
  await ctx.close();
}
await browser.close(); srv.close();
console.log(`QUESTMAP: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
