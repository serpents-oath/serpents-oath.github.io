// perf86 (Roy 11.11: "when there's COMBAT the FPS really drops, it must be fixed"): the combat infrastructure changes, checked
// for cost AND for look (RULE ZERO: nothing may look different).
//  a. a monster's white hit blink draws its merged meshes in the blink's material (rigbatch.js flashOn), not part by part:
//     draw calls during a blink of 8 monsters, and the frame's pixels the same as the old part-by-part blink (?norbflash path,
//     FLASHB.on = false) up to the noise of two identical frames
//   PORT=9854 node tests/perf_combat.mjs
import { ok, tally, ROOT, sleep, serve } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9854);
const { chromium } = await import(process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs');
const srv = await serve(ROOT, PORT), browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lang=en&mouse=0&gfx=high&fullres&god=1&lvl=40&story=ch2&place=larisa&dx=160&dz=160&hour=10`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
await sleep(1500);

// eight monsters in view, until every one of them is merged (then the game is stopped: nothing moves between the frames compared)
await page.evaluate(() => {
  const g = __g, P = g.player.pos, c = g.R.camera, f = { x: P.x - c.position.x, z: P.z - c.position.z }, L = Math.hypot(f.x, f.z); f.x /= L; f.z /= L;
  if (g.spawner) g.spawner.update = () => {};
  for (const e of g.enemies) e.dead = true; g.enemies.length = 0;
  const kinds = ['wolf', 'boar', 'skeleton', 'satyr', 'cyclops', 'crab', 'scorpion', 'centaur'];
  window.__mobs = kinds.map((k, i) => { const s = (i % 4 - 1.5) * 2.6, d = 4 + Math.floor(i / 4) * 3; const e = g.spawnEnemy(k, P.x + f.x * d - f.z * s, P.z + f.z * d + f.x * s, { level: 30, spawnFx: false }); return e; });
});
await page.waitForFunction(() => __mobs.every((e) => e.rig.root.userData.rb?.ready && e.rig.root.userData.rb.proxies.length), null, { timeout: 900000, polling: 500 });
await sleep(800);
console.log('all eight merged');
// the game stopped (nothing moves between the frames compared); a frame drawn on demand, its draw calls and its pixels
await page.evaluate(() => { __g.paused = true; });
await sleep(600);
const frame = async (flash, label) => {
  const r = await page.evaluate(async (flash) => {
    const g = __g, RB = await import('/js/rigbatch.js'), info = g.R.renderer.info; RB.FLASHB.on = flash;
    info.autoReset = false; info.reset(); g.R.render(g.scene); const calls = info.render.calls; info.autoReset = true;
    return { calls };
  }, flash);
  r.png = await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 360 } });
  return r;
};
const blink = (on) => page.evaluate((on) => {
  // what entities.js Enemy.damage does for the blink (and restoreMats undoes): every part's material the one white
  const W = window.__WHITE ||= new window.__T.MeshBasicMaterial({ color: '#ffffff' });
  for (const e of __mobs) { if (on) { for (const [m] of e.mats) m.material = W; e.rig.root.userData.rbPause = true; } else e.restoreMats(); }
}, on);
await page.evaluate(async () => { window.__T = await import('/js/three.module.min.js'); });
const diff = async (a, b) => page.evaluate(async ([a, b]) => {
  const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + u; });
  const [A, B] = await Promise.all([load(a), load(b)]), c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
  x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.clearRect(0, 0, c.width, c.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
  return n;
}, [a.toString('base64'), b.toString('base64')]);

const still = await frame(true, 'still');
await blink(true);
const oldA = await frame(false), oldB = await frame(false), now = await frame(true);
await blink(false);
const after = await frame(true);
const noise = await diff(oldA.png, oldB.png), d = await diff(oldA.png, now.png), white = await diff(still.png, now.png);
console.log(`draw calls: still ${still.calls}, blink old ${oldA.calls}, blink new ${now.calls}, after ${after.calls}; pixels differing: old vs old ${noise}, old vs new ${d}, blink vs still ${white}`);
ok('a. the blink is drawn (the frame changes when they blink)', white > 200, white);
ok('a. a blink of eight monsters costs far fewer draw calls than part by part', now.calls < oldA.calls - 8 * 30, { old: oldA.calls, now: now.calls });
ok('a. ...about what the merged rigs cost when still (+-10)', Math.abs(now.calls - still.calls) <= 10, { still: still.calls, now: now.calls });
ok('a. the blink looks the same as before (pixels differing no more than between two identical frames + 0.1%)', d <= noise + 640 * 360 * .001, { noise, d });
ok('a. after the blink: back to the merged draw', Math.abs(after.calls - still.calls) <= 2, { still: still.calls, after: after.calls });
ok('no page errors', !errors.length, errors.slice(0, 2));
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`);
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);
