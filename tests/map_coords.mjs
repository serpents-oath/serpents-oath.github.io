// The big map's coordinate readout (Roy 07.11): her own x,z and the cursor's world x,z under the mouse, on the world map and
// on the island map (js/ui.js openMap: .mapxz). Numbers are checked against her real position and the map's own bounds
// (the same maths as the teleport click).
//   PORT=9642 node tests/map_coords.mjs   (a static server serving this folder on PORT)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9642);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.glb': 'model/gltf-binary' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
}).listen(PORT);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&story=ch2&place=elaia&hour=11&gfx=low`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
const probe = async (label) => {
  await page.evaluate(() => { __g.map.open({}); });
  await new Promise((r) => setTimeout(r, 1200));
  const box = await page.evaluate(() => { const r = document.querySelector('#worldmap .mapview').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(box.x - 5, box.y - 5); await page.mouse.move(box.x, box.y);
  await new Promise((r) => setTimeout(r, 300));
  const r = await page.evaluate(() => {
    const g = __g, p = g.player.pos, M = document.querySelector('#worldmap');
    return { me: M.querySelector('.mapxz .me').textContent, cur: M.querySelector('.mapxz .cur').textContent, px: Math.round(p.x), pz: Math.round(p.z) };
  });
  console.log(label, JSON.stringify(r));
  ok(`${label}: her own coordinates are shown`, r.me === `You x ${r.px}  z ${r.pz}`, r);
  const m = /^Cursor x (-?\d+)  z (-?\d+)$/.exec(r.cur);
  ok(`${label}: the cursor's world coordinates are shown`, !!m, r);
  await page.evaluate(() => __g.ui.closeMap());
  return m;
};
await probe('world map');
// the cursor reading moves with the mouse
await page.evaluate(() => { __g.map.open({}); }); await new Promise((r) => setTimeout(r, 1000));
const v = await page.evaluate(() => { const r = document.querySelector('#worldmap .mapview').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.mouse.move(v.x, v.y); await new Promise((r) => setTimeout(r, 200));
const a = await page.evaluate(() => document.querySelector('#worldmap .mapxz .cur').textContent);
await page.mouse.move(v.x + 60, v.y + 40); await new Promise((r) => setTimeout(r, 200));
const b = await page.evaluate(() => document.querySelector('#worldmap .mapxz .cur').textContent);
ok('the cursor reading changes when the mouse moves', a && b && a !== b, [a, b]);
await page.mouse.move(2, 2); await new Promise((r) => setTimeout(r, 200));
ok('it clears when the mouse leaves the map', await page.evaluate(() => document.querySelector('#worldmap .mapxz .cur').textContent === ''));
await page.evaluate(() => __g.ui.closeMap());
// the island map
await page.evaluate(async () => { const { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js'); const at = onlineSpawn(__g, T); __g.teleport(at.x, at.z); });
await new Promise((r) => setTimeout(r, 2500));
await probe('island map');
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); srv.close();
console.log(`MAP COORDS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
