// Roy 04.12: a thing fades for the hero only when it hides at least 70% of her, counted from her feet up (js/seethru.js hits, HERO_K/HERO_NEED).
// A magenta wall is put between the camera and her: tall (covers her) -> a ghost; a low one (covers only her lower 40%, like a rowing boat or
// a low fence) -> never a ghost; one covering her lower ~85% -> a ghost; a tall one that stops short of her feet (floats above) -> not.
//   PORT=<free port> PW_CORE=... CHROMIUM=... node tests/seethru70.mjs   (starts its own check page on a static server from tests/jobs_testkit.mjs if it exists; else give PORT of a server on the tree)
const PW = process.env.PW_CORE || '/opt/node-tools/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9796);
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const http = await import('node:http'), fs = await import('node:fs/promises'), path = await import('node:path');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer(async (q, r) => { try { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const b = await fs.readFile(path.join(ROOT, u)); r.writeHead(200, { 'content-type': MIME[path.extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(PORT);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage(); page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
await page.goto(`http://127.0.0.1:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&gfx=high&god=1&lvl=5&story=ch1&place=elaia&hour=12`, { timeout: 300000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
await page.waitForTimeout(4000);
const res = await page.evaluate(async () => {
  const THREE = await import('/js/three.module.min.js'), U = await import('/js/seethru.js'), g = __g, P = g.player, R = g.R, out = {};
  g.cutscene = null; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const inList = (o) => U.seeThruList().some((r) => r.o === o);
  const cam = () => R.camera.position.clone(), feet = () => new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z);
  // a flat wall facing the camera, across her, from y0 to y1 above her feet (her height: ~2 m)
  const wall = (y0, y1) => { // an upright wall halfway (horizontally) from the camera to her: it shows half the height, so a band y0..y1 (above her feet) at her
    // is a band of (y1 - y0) / 2 centred on the line's height there
    const f = feet(), c = cam(), o = new THREE.Mesh(new THREE.BoxGeometry(8, (y1 - y0) * .5, .02), new THREE.MeshToonMaterial({ color: '#ff00ff' }));
    o.position.set((c.x + f.x) / 2, c.y + ((f.y + (y0 + y1) / 2) - c.y) * .5, (c.z + f.z) / 2); o.rotation.y = Math.atan2(c.x - f.x, c.z - f.z); o.updateMatrixWorld(true); return o;
  };
  const test = async (y0, y1) => { const o = wall(y0, y1); g.scene.add(o); for (let i = 0; i < 24; i++) { g.seeThruTick(true); await sleep(200); if (inList(o)) break; } const r = inList(o); g.scene.remove(o); o.geometry.dispose(); for (let i = 0; i < 20 && inList(o); i++) { g.seeThruTick(true); await sleep(150); } return r; };
  // her rays sit at six even heights between her feet and head (about 0.6 to 1.9 m above her ground; measured: the cover fades from about 1.4 m up) (HERO_K = 6 even heights, feet to head); 5 in a row from the bottom fade her cover
  out.tall = await test(-.5, 3);
  out.low = await test(-.5, 1.0);      // 2 of 6 (a boat, a low fence)
  out.half = await test(-.5, 1.25);    // 3 of 6
  out.most = await test(-.5, 1.75);    // 5 of 6 = 83%
  out.above = await test(1.2, 3);
  return out;
});
console.log(JSON.stringify(res));
ok('a tall wall over her fades', res.tall === true);
ok('a low cover (2 of 6 heights, from her feet) does not fade', res.low === false);
ok('a cover over half of her does not fade', res.half === false);
ok('a cover over her lower 83% fades', res.most === true);
ok('a wall that leaves her feet open does not fade', res.above === false);
console.log(`SEETHRU70: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
