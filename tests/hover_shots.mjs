// Round 33 (Roy: with wings she should hover 15% higher, the feet nearly touched the floor): V with wings outside town,
// side on (a low, close camera) and from the game camera, idle and flying, cropped at 2x; and the lowest her feet come
// over the ground while idle and while flying.  PORT=8983 node tests/hover_shots.mjs <out.png>
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8983), OUT = process.argv[2] || 'hover.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errs = 0; page.on('pageerror', (e) => { errs++; console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&god=1&story=ch2&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 1000 });
const wings = await page.evaluate(async () => {
  window.__C = await import('/js/catalog.js'); window.__T = await import('/js/three.module.min.js'); const W = await import('/js/weapons.js');
  const g = __g, p = g.player.pos, H = (x, z) => g.world.ground(x, z);
  let spot = null; for (let r = 30; r < 600 && !spot; r += 8) for (let a = 0; a < 6.28; a += .3) { // flat, dry ground away from town (the carry shots' spot)
    const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (g.townAt?.(x, z) || H(x, z) < .5) continue;
    let dry = true; for (let k = 0; k < 8; k++) if (H(x + Math.sin(k * .785) * 5, z + Math.cos(k * .785) * 5) < .5) dry = false; if (!dry) continue;
    if (Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6 < .04) { spot = [x, z]; break; }
  }
  window.__spot = spot;
  const v = new __T.Vector3();
  window.__feet = () => { const r = g.player.rig; let m = 9; for (const leg of [r.legL, r.legR]) leg.traverse((o) => { if (!o.isMesh || !o.visible || o.userData.outline) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i); o.localToWorld(v); m = Math.min(m, v.y - g.world.ground(v.x, v.z)); } }); return m; };
  return Object.keys(W.GEAR).filter((id) => W.GEAR[id].slot === 'back');
});
const pick = [wings[0], wings[5], wings[10]].filter(Boolean);
const wear = (id) => page.evaluate(async (id) => { const g = __g, H = g.hero; __C.resolve(id); for (const k of Object.keys(H.gear)) H.gear[k] = null; if (!H.gearOwned.includes(id)) H.gearOwned.push(id); H.wear(id); g.player.wearGear(); await g.teleport(...__spot); for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } }, id);
const side = (on) => page.evaluate(async (on) => { const c = __g.cam; if (on) { window.__cam0 = { p: c.pitch, z: c.zoom }; c.pitch = .06; c.zoom = .42; } else if (window.__cam0) { c.pitch = __cam0.p; c.zoom = __cam0.z; } await new Promise((r) => setTimeout(r, 900)); }, on);
const at = () => page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += .75; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
const crop = async () => { let [x, y] = await at(); if (!isFinite(x) || !isFinite(y)) [x, y] = [640, 360]; x = Math.min(1150, Math.max(130, x)); y = Math.min(580, Math.max(140, y)); return page.screenshot({ clip: { x: x - 120, y: y - 120, width: 240, height: 240 } }); };
const lowWhile = async (ms) => { let m = 9; const t = Date.now(); while (Date.now() - t < ms) { m = Math.min(m, await page.evaluate(() => __feet())); await sleep(40); } return m; };
const rows = [];
for (const id of pick) {
  await wear(id); await page.evaluate(() => { __g.player.facing = __g.cam.yawCur + .55; }); await sleep(2200);
  const row = [await crop()];
  await side(true); await page.evaluate(() => { __g.player.facing = __g.cam.yawCur + Math.PI / 2; }); await sleep(1200);
  const idle = await lowWhile(1500); row.push(await crop());
  await page.keyboard.down('KeyD'); await sleep(700); row.push(await crop()); const fly = await lowWhile(900); await page.keyboard.up('KeyD'); await sleep(400);
  await side(false);
  rows.push(row.map((b) => b.toString('base64')));
  console.log(id, 'feet clear idle', idle.toFixed(2), 'flying', fly.toFixed(2));
}
const url = await page.evaluate(async (rows) => {
  const S = 240, U = 2, n = rows[0].length, c = document.createElement('canvas'); c.width = n * S * U; c.height = rows.length * S * U;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  for (let r = 0; r < rows.length; r++) for (let i = 0; i < n; i++) { const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = 'data:image/png;base64,' + rows[r][i]; }); x.drawImage(im, i * S * U, r * S * U, S * U, S * U); }
  return c.toDataURL('image/png');
}, rows);
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote', OUT, 'errors', errs);
await browser.close();
