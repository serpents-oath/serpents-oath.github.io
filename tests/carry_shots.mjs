// Round 33 (Roy: a two-hander held in one hand, out of a fight, points down ~45 degrees, a spear a little less, never into
// the ground): V outside town with each two-hander (mastery, one hand + shield) and a two-handed spear without a shield,
// idle and on the move (game camera), then idle, on the move and sprinting side on (a low, close camera), cropped at 2x; and the lowest the weapon comes
// to the ground over a few seconds of each, on flat ground and on a slope.
//   PORT=8983 node tests/carry_shots.mjs <out.png>
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8983), OUT = process.argv[2] || 'carry.png';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let errs = 0; page.on('pageerror', (e) => { errs++; console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&god=1&story=ch2&hour=11`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000, polling: 1000 });
const spots = await page.evaluate(async () => {
  window.__C = await import('/js/catalog.js'); window.__T = await import('/js/three.module.min.js');
  const g = __g, p = g.player.pos, H = (x, z) => g.world.ground(x, z), slope = (x, z) => Math.hypot(H(x + 1, z) - H(x - 1, z), H(x, z + 1) - H(x, z - 1)) / 2;
  let flat = null, hill = null;
  for (let r = 30; r < 600 && !(flat && hill); r += 8) for (let a = 0; a < 6.28; a += .3) {
    const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (g.townAt?.(x, z) || H(x, z) < .5) continue;
    let dry = true; for (let k = 0; k < 8; k++) if (H(x + Math.sin(k * .785) * 5, z + Math.cos(k * .785) * 5) < .5) dry = false; if (!dry) continue; // no shore or water within 5 m
    const s = slope(x, z), s2 = Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6; // the same slope over 6 m: a hillside, not a step
    if (!flat && s < .04 && s2 < .04) flat = [x, z]; if (!hill && s > .25 && s < .7 && Math.abs(s2 - s) < .08) hill = [x, z];
  }
  return { flat, hill: hill || flat };
});
console.log('spots', JSON.stringify(spots));
const L = await page.evaluate(async () => {
  const W = await import('/js/weapons.js'), ids = Object.keys(W.WEAPONS), of = (c) => ids.filter((id) => __C.catOf(id) === c);
  const sh = of('shield')[2] || Object.keys(W.GEAR).find((id) => W.GEAR[id].slot === 'shield');
  return [[of('sword2')[3], sh], [of('axe2')[3], sh], [of('spear2')[3], sh], [of('spear2')[3], '']];
});
console.log('loadouts', JSON.stringify(L));
const wear = (ids) => page.evaluate((ids) => {
  const g = __g, H = g.hero, p = g.player, C = __C;
  for (const id of ids.filter(Boolean)) C.resolve(id);
  for (const k of Object.keys(H.gear)) H.gear[k] = null; H.stowedShield = null;
  const [w, sh] = ids; if (!H.weapons.includes(w)) H.weapons.push(w);
  if (sh) { if (!H.gearOwned.includes(sh)) H.gearOwned.push(sh); H.wear(sh); }
  p.equip(w); p.wearGear();
  return [H.W.style, H.equip?.stance];
}, ids);
const tp = (s, face) => page.evaluate(async ([s, face]) => { const g = __g; await g.teleport(s[0], s[1]); g.player.facing = (g.cam?.yawCur || 0) + face; for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.fightAt = -99; }, [s, face]);
// a side camera: low and close (restored after); the crops then show her profile
let cam0 = null;
const side = (on) => page.evaluate(async (on) => { const c = __g.cam; if (on) { window.__cam0 = { p: c.pitch, z: c.zoom }; c.pitch = .1; c.zoom = .42; } else if (window.__cam0) { c.pitch = __cam0.p; c.zoom = __cam0.z; } await new Promise((r) => setTimeout(r, 900)); }, on);
const at = () => page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += .9; v.project(g.R.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
const crop = async () => { let [x, y] = await at(); if (!isFinite(x) || !isFinite(y)) [x, y] = [640, 360]; x = Math.min(1150, Math.max(130, x)); y = Math.min(580, Math.max(140, y)); return page.screenshot({ clip: { x: x - 120, y: y - 130, width: 240, height: 240 } }); };
// the lowest point of the held weapon above the ground under it, sampled while fn runs
await page.evaluate(() => {
  const v = new __T.Vector3();
  window.__low = () => { const g = __g, r = g.player.rig; let m = 9; for (const w of [r.weaponR]) { if (!w || !w.visible) continue; const a = w.userData.butt, b = w.userData.tip;
    for (let i = 0; i <= 16; i++) { v.set(0, 0, a + (b - a) * i / 16); w.localToWorld(v); m = Math.min(m, v.y - g.world.ground(v.x, v.z)); } } return m; };
});
const lowWhile = async (ms) => { let m = 9; const t = Date.now(); while (Date.now() - t < ms) { m = Math.min(m, await page.evaluate(() => __low())); await sleep(30); } return m; };
const shots = [], rows = [];
for (const ids of L) {
  const st = await wear(ids);
  const row = [], low = {};
  for (const [name, s] of [['flat', spots.flat], ['slope', spots.hill]]) {
    await tp(s, .55); await sleep(1800);
    low[name + '_idle'] = await lowWhile(800);
    if (name === 'flat') {
      row.push(await crop()); // game camera, idle
      await page.keyboard.down('KeyD'); await sleep(600); row.push(await crop()); await page.keyboard.up('KeyD'); await sleep(600); // game camera, on the move
      await side(true); await page.evaluate(() => { __g.player.facing = (__g.cam?.yawCur || 0) + Math.PI / 2; }); await sleep(900); row.push(await crop()); // side on, idle
    }
    await page.keyboard.down('KeyD'); await sleep(500); if (name === 'flat') row.push(await crop()); low[name + '_move'] = await lowWhile(700); await page.keyboard.up('KeyD'); await sleep(500);
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyA'); await sleep(500); if (name === 'flat') row.push(await crop()); low[name + '_sprint'] = await lowWhile(700); await page.keyboard.up('KeyA'); await page.keyboard.up('ShiftLeft'); await sleep(500);
    if (name === 'flat') await side(false);
  }
  shots.push(row.map((b) => b.toString('base64')));
  rows.push([ids[0], ids[1] || '-', st.join('/'), ...Object.entries(low).map(([k, v]) => k + '=' + v.toFixed(2))].join(' '));
  console.log(rows[rows.length - 1]);
}
const url = await page.evaluate(async (rows) => {
  const S = 240, U = 2, n = rows[0].length, c = document.createElement('canvas'); c.width = n * S * U; c.height = rows.length * S * U;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  for (let r = 0; r < rows.length; r++) for (let i = 0; i < rows[r].length; i++) {
    const im = new Image(); await new Promise((ok) => { im.onload = ok; im.src = 'data:image/png;base64,' + rows[r][i]; }); x.drawImage(im, i * S * U, r * S * U, S * U, S * U);
  }
  return c.toDataURL('image/png');
}, shots);
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote', OUT, 'errors', errs);
await browser.close();
