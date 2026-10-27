// Look variants side by side: for each variant (name=lk-overrides, the ?lk= syntax of render.js) and each scene, a
// screenshot at the same frozen hour.  PORT=9390 V="base=;warm=sun:1.2,hemi:1" S="athens road" node tools/lookshots.mjs
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9390), W = +(process.env.W || 1280), H = +(process.env.H || 720);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/perf/look';
await mkdir(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
const BASE = 'play=1&nohow=1&nosave=1&gfx=high&god=1&lang=en&fullres';
const SCENES = {
  athens: [`${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai`, 15.5],
  road: [`${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&dx=260&dz=40`, 11],
  forest: [`${BASE}&lvl=30&story=ch2&place=larisa&dx=160&dz=160`, 10],
  elaia: [`${BASE}&lvl=5&story=ch1&place=elaia`, 15],
  dusk: [`${BASE}&lvl=20&story=ch1&done=c1_card&place=athenai&dx=260&dz=40`, 18.4],
};
const V = (process.env.V || 'base=').split(';').map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; });
const S = (process.env.S || 'athens road').split(/\s+/);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const sc of S) for (const [vn, lk] of V) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 200)));
  const [q, hour] = SCENES[sc];
  await page.goto(`http://127.0.0.1:${PORT}/index.html?${q}&hour=${hour}${lk ? '&lk=' + lk : ''}${process.env.X || ''}`);
  try { await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 400000 }); }
  catch (e) { console.log(sc, vn, 'did not start'); await ctx.close(); continue; }
  await page.evaluate((h) => { const s = __g.world.sky; s.hour = h; s.frozen = true; document.querySelectorAll('#hud, .hud, #minimap').forEach((e) => (e.style.visibility = 'hidden')); }, hour);
  await page.waitForTimeout(9000);
  await page.evaluate(() => { const s = __g.world.sky; s.cloud.x = 40; s.cloud.y = 15; const cv = __g.R.renderer.domElement; for (const el of document.querySelectorAll('body *')) if (el !== cv && !el.contains(cv) && getComputedStyle(el).position !== 'static') el.style.visibility = 'hidden'; }); // (the same cloud shadows in every shot)
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${sc}-${vn}.jpg`), quality: 88 });
  console.log('shot', sc, vn);
  await ctx.close();
}
await browser.close(); srv.close();
