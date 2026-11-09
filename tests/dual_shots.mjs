// Round 33 (dual pairs a fifth larger): V holding pairs of blades in the game, slung on the back, idle, running and mid-attack, with wings on,
// cropped round her at 2x, to check the size beside her and that the blades clear the body and the wings.
//   PORT=8977 node tests/dual_shots.mjs <out.png>
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8977), OUT = process.argv[2] || 'dual.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errs = 0; page.on('pageerror', (e) => { errs++; console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&god=1&story=ch2&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 1000 });
await page.evaluate(async () => { window.__C = await import('/js/catalog.js'); const g = __g; for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } });
// loadouts: [weapon, wings]; a sword1 and an axe1 first, for the size beside a one-hander, then pairs (with wings on)
const L = process.env.LOADOUTS ? process.env.LOADOUTS.split(';').map((s) => s.split(',')) : await page.evaluate(async () => {
  const W = await import('/js/weapons.js'), C = __C, ids = Object.keys(W.WEAPONS), of = (c) => ids.filter((id) => C.catOf(id) === c);
  const wings = Object.keys(W.GEAR).filter((id) => W.GEAR[id].slot === 'back'), ds = of('dualSword'), da = of('dualAxe');
  return [[of('sword1')[0], ''], [of('axe1')[0], ''], [ds[0], ''], [da[0], ''], [ds[Math.floor(ds.length / 2)], wings[4]], [da[Math.floor(da.length / 2)], wings[7]], [ds[ds.length - 1], wings[10]], [da[da.length - 1], wings[11]]];
});
console.log('loadouts', JSON.stringify(L));
const wear = (ids) => page.evaluate((ids) => {
  const g = __g, H = g.hero, p = g.player, C = __C;
  for (const id of ids.filter(Boolean)) C.resolve(id);
  for (const k of Object.keys(H.gear)) H.gear[k] = null; H.stowedShield = null;
  const [w, wings] = ids; if (!H.weapons.includes(w)) H.weapons.push(w); p.equip(w);
  if (wings) { if (!H.gearOwned.includes(wings)) H.gearOwned.push(wings); H.wear(wings); }
  p.wearGear(); p.facing = (g.cam?.yawCur || 0) + .55; p.sync?.();
}, ids);
const at = () => page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += .9; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
const crop = async () => { let [x, y] = await at(); if (!isFinite(x) || !isFinite(y)) [x, y] = [640, 360]; x = Math.min(1150, Math.max(130, x)); y = Math.min(580, Math.max(140, y)); return page.screenshot({ clip: { x: x - 120, y: y - 130, width: 240, height: 240 } }); };
// a spot outside the town walls (weapons are slung on the back in town: g.townPeace), on dry ground
const out = await page.evaluate(() => {
  const g = __g, p = g.player.pos, H = (x, z) => (g.world.ground ? g.world.ground(x, z) : 1);
  const home = { x: p.x, z: p.z };
  for (let r = 30; r < 400; r += 10) for (let a = 0; a < 6.28; a += .4) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (!g.townAt?.(x, z) && H(x, z) > .4) return { home, x, z }; }
  return { home, x: p.x + 120, z: p.z };
});
const tp = (x, z) => page.evaluate(async ([x, z]) => { await __g.teleport(x, z); __g.player.facing = (__g.cam?.yawCur || 0) + .55; for (const e of __g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } }, [x, z]);
const shots = [];
for (const ids of L) {
  await tp(out.home.x, out.home.z); await wear(ids); await sleep(2500);
  const row = [await crop()]; // slung on her back, in town
  await tp(out.x, out.z); await page.evaluate(() => { __g.player.facing = (__g.cam?.yawCur || 0) + .55; }); await sleep(2500);
  row.push(await crop());
  await page.keyboard.down('KeyD'); await sleep(650); row.push(await crop()); await page.keyboard.up('KeyD'); await sleep(900);
  await page.keyboard.down('KeyJ'); await sleep(60); await page.keyboard.up('KeyJ'); await sleep(170); row.push(await crop());
  await sleep(450); await page.keyboard.down('KeyJ'); await sleep(60); await page.keyboard.up('KeyJ'); await sleep(260); row.push(await crop());
  await sleep(1000);
  shots.push(row.map((b) => b.toString('base64')));
  console.log('shot', ids.join(' '), await page.evaluate(() => JSON.stringify({ peace: __g.townPeace, unarmed: __g.player.rig.unarmed, stowed: !!__g.player.rig._stowed })));
}
// compose: one row per loadout (slung in town, idle, run, attack, attack 2), 2x
const url = await page.evaluate(async (rows) => {
  const S = 240, U = 2, c = document.createElement('canvas'); c.width = 5 * S * U; c.height = rows.length * S * U;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  for (let r = 0; r < rows.length; r++) for (let i = 0; i < 5; i++) {
    const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = 'data:image/png;base64,' + rows[r][i]; }); x.drawImage(im, i * S * U, r * S * U, S * U, S * U);
  }
  return c.toDataURL('image/png');
}, shots);
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote', OUT, 'errors', errs);
await browser.close();
