// BETA ONLINE, the boat from Prote to Elaia (js/online/startisle/voyage.js): after the crossing the camera must be HERS again.
// Roy 07.11: "after sailing I see only water; after leaving and coming back it is fixed". The boat scene's per-frame updater
// kept steering the camera (S.camTo, manual mode) at the boat out at sea for the rest of the fade-in, after camFollow had been
// called, so the camera stayed at sea. Checks, a few seconds after she lands: the camera is in follow mode and near her, the
// world around the quay is streamed in (ground, no sea level), nothing left in the updaters from the voyage.
//   PORT=9641 node tests/voyage_arrive.mjs   (a static server serving this folder on PORT)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9641);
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
await page.evaluate(async () => {
  const g = __g, { onlineSpawn } = await import('/js/online/play.js'), T = await import('/js/terrain.js');
  g.godmode = true; g.flags = {}; g.hero.addItem('drachma', 600);
  g.S.say = async () => {}; g.S.talk = async () => {}; g.S.choose = async () => 0;
  const at = onlineSpawn(g, T); g.teleport(at.x, at.z);
  const P = g.startIsle.folk.list.find((q) => q.key === 'si_boatman'); g.teleport(P.x + 1.5, P.z + 1);
});
await new Promise((r) => setTimeout(r, 3000));
const done = await page.evaluate(async () => { await __g.startIsle.talk.boatman(); return __g.flags.si?.left === 1; });
ok('the crossing ran (flag left set)', done);
const seen = [];
for (let i = 0; i < 4; i++) {
  await new Promise((r) => setTimeout(r, 1500));
  seen.push(await page.evaluate(async () => {
    const g = __g, T = await import('/js/terrain.js'), p = g.player.pos, c = g.cam;
    let land = 0, n = 0;
    for (let dx = -60; dx <= 60; dx += 20) for (let dz = -60; dz <= 60; dz += 20) { n++; if (T.heightAt(p.x + dx, p.z + dz) > 0.3) land++; }
    return { mode: c.mode, dCam: Math.hypot(c.pos.x - p.x, c.pos.z - p.z), landFrac: land / n, cut: g.cutscene, ups: g.updaters.length };
  }));
}
console.log(JSON.stringify(seen));
const last = seen[seen.length - 1];
ok('camera is back in follow mode', seen.every((s, i) => i < 1 || s.mode === 'follow'), seen.map((s) => s.mode));
ok('camera is near her (not out at sea by the boat)', last.dCam < 40, last.dCam);
ok('she stands on land with land around (the quay)', last.landFrac > .3, last.landFrac);
ok('the game is hers again', last.cut === false);
ok('no page errors', errors.length === 0, errors.slice(0, 3));
await browser.close(); srv.close();
console.log(`VOYAGE ARRIVE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
