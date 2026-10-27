// BETA ONLINE caves (Roy 27.10): a cleared cave rests (caverest.js, 20 min, kept in g.flags so it survives a reload) and its
// sign floats a draining hourglass; the rope at the far end is the one way out (no auto exit); a click / tap / use key / the
// controller's X on a cave sign brings the camera in on it with the recommended level large. The campaign keeps its old caves.
//   PORT=9641 node tests/online_caves.mjs   (a static server serving this folder on PORT)
//   SHOTS=/mnt/project-files/serpents-oath/fixes-2710/caves  to save the pictures
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9641), SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('so_pad', '1');
    const pad = window.__pad = { id: 'test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  await until(page, () => !!__g.caveSigns, null, 60);
  return { page, errors, ctx };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };
const frames = (page, n = 4) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
// the nearest ordinary cave; she stands `d` metres out in front of its sign, the camera behind her looking that way
const nearSign = (page, d) => page.evaluate(async (d) => {
  const g = __g, p = g.player.pos, c = g.caves.filter((q) => !q.den).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  window.__cave = c; const s = g.caveSigns.spot(c), f = c.face || 0;
  await g.teleport(s.x + Math.sin(f) * d, s.z + Math.cos(f) * d); g.player.facing = f + Math.PI; g.cam.yaw = f; g.snapCam?.();
  return { id: c.id, x: s.x, z: s.z };
}, d);
const cardState = (page) => page.evaluate(() => { const el = document.getElementById('signzoom'); return { zoom: !!__g.caveSigns.Z, mode: __g.cam.mode, card: !!el && !el.classList.contains('out'), lv: el?.querySelector('.lv')?.textContent, rest: el && el.querySelector('.rest').style.display !== 'none' ? el.querySelector('.rest').textContent : '' }; });
const killAll = (page) => page.evaluate(() => { for (let k = 0; k < 4; k++) for (const e of [...__g.enemies]) if (!e.dead && !e.animal) e.damage(999999, __g.player, {}); });
const itemByLabel = (en) => `__g.interactables.find((it) => (typeof it.label === 'function' ? it.label() : it.label)?.en === ${JSON.stringify(en)})`;

// ================= online
{
  const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&mode=online&lvl=40&story=ch2&place=elaia&hour=11&lang=en');
  await page.evaluate(() => { __g.flags.caveRest = {}; });
  let at = await nearSign(page, 5);
  ok('the sign by the cave is up', await until(page, (id) => !!__g.caveSigns?.read(id), at.id, 30), at);
  const D = await page.evaluate((id) => __g.caveSigns.read(id), at.id);
  ok('online: a "Read the sign" spot stands by it', await page.evaluate((s) => !!eval(s), itemByLabel('Read the sign')));
  // (3) a click on the board
  await frames(page, 6);
  let r = await page.evaluate((id) => __g.caveSigns.screenOf(id), at.id);
  ok('the sign is on screen', !!r && r.cx > 0 && r.cx < 1280 && r.cy > 0 && r.cy < 720, r);
  const atk0 = await page.evaluate(() => __g.player.attacking || __g.player.state);
  await page.mouse.move(r.cx, r.cy); await sleep(400);
  ok('the mouse over it shows its level by the pointer', await until(page, () => { const t = document.getElementById('signtip'); return t && t.style.display !== 'none' && /Recommended level/.test(t.textContent); }, null, 10));
  await page.mouse.click(r.cx, r.cy);
  let c = await cardState(page);
  ok('a click on the sign zooms the camera in and shows the level large', c.zoom && c.mode === 'manual' && c.card && c.lv === String(D.recommendedLevel), { c, D });
  ok('the click does not swing at the air', await page.evaluate(async () => { const { input } = await import('/js/input.js'); return !input.edges.has('attack'); }), atk0);
  ok('the camera came in close on the board', await until(page, (s) => Math.hypot(__g.R.camera.position.x - s.x, __g.R.camera.position.z - s.z) < 8 && Math.abs(__g.R.camera.position.y - __g.world.ground(s.x, s.z)) < 5, at, 30), await page.evaluate(() => __g.R.camera.position.toArray().map(Math.round)));
  await shot(page, 'caves_sign_zoom');
  ok('after a moment it eases back by itself', await until(page, () => !__g.caveSigns.Z && __g.cam.mode === 'follow' && !document.getElementById('signzoom'), null, 90), await cardState(page));
  // the use key beside it
  await nearSign(page, .8); await frames(page, 4);
  const useKey = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return keys.keyOf('interact'); });
  await page.keyboard.press(useKey);
  ok('the use key beside it reads it too', await until(page, () => !!__g.caveSigns.Z, null, 10), await cardState(page));
  await page.mouse.click(200, 420); // (a click anywhere on the world puts it back)
  ok('a click puts it back', await until(page, () => !__g.caveSigns.Z && __g.cam.mode === 'follow', null, 10));
  // the controller's X
  await page.evaluate(() => { __pad.buttons[2] = { pressed: true, value: 1 }; }); await frames(page, 3); await page.evaluate(() => { __pad.buttons[2] = { pressed: false, value: 0 }; }); await frames(page, 3);
  ok("the controller's X reads it", await until(page, () => !!__g.caveSigns.Z, null, 10), await cardState(page));
  await page.evaluate(() => __g.caveSigns.unzoom());
  // (1)(2) in the cave: clear it, the rest starts, no auto exit, the rope
  await page.evaluate(() => { const c = __cave; c.level = __g.mdb ? __g.mdb.caveConfig(c, __g.stage).recommendedLevel : 40; return __g.interiors.enterCave(c); });
  ok('in the cave, monsters waiting', await until(page, () => __g.world.realm?.kind === 'cave' && __g.enemies.some((e) => !e.dead && !e.animal), null, 60), await page.evaluate(() => __g.enemies.length));
  const n0 = await page.evaluate(() => __g.enemies.filter((e) => !e.dead && !e.animal).length);
  await killAll(page);
  ok('every one down: the cave is cleared', await until(page, () => __g.world.realm?.cleared, null, 60));
  const rest = await page.evaluate((id) => ({ left: (__g.flags.caveRest?.[id] || 0) - Date.now() }), at.id);
  ok('cleared online: it rests 20 minutes (in the world save)', rest.left > 19 * 60e3 && rest.left <= 20 * 60e3, rest);
  ok('the rest is in the save record and comes back with the character', await page.evaluate(async (id) => {
    const rec = JSON.parse(JSON.stringify(__g.onlineRecord())); const { onlineSave } = await import('/js/online/play.js');
    const sv = onlineSave({ id: 'x', name: 'V', level: 40, exp: 0, hp: 1, mp: 1, drachma: 0, appearance: {}, world: rec, rev: 1 }, []);
    return sv.flags.caveRest[id] === __g.flags.caveRest[id];
  }, at.id));
  // the chest, then no auto exit
  await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 500)); const cp = __g.world.realm.points.chest, it = __g.interactables.find((it) => Math.hypot(it.pos.x - cp.x, it.pos.z - cp.z) < .5 && (!it.cond || it.cond())); window.__chestIt = !!it; it?.onUse?.(it); });
  ok('the chest opens', await until(page, (id) => !!__g.flags['cave_' + id], at.id, 30));
  ok('online the chest fills again with the cave (a time, not true)', await page.evaluate((id) => typeof __g.flags['cave_' + id] === 'number' && __g.flags['cave_' + id] >= __g.flags.caveRest[id], at.id));
  await sleep(9000);
  ok('no auto exit: she is still inside after the chest', await page.evaluate(() => __g.world.realm?.kind === 'cave'));
  const rope = await page.evaluate((s) => { const it = eval(s); return it ? { x: it.pos.x, z: it.pos.z, live: !!it.cond() } : null; }, itemByLabel('Climb out of the cave'));
  ok('the rope at the far end is down', !!rope?.live, rope);
  await page.evaluate(async (r) => { await __g.teleport(r.x + 2.2, r.z + 2.2); __g.player.facing = Math.atan2(-2.2, -2.2); }, rope); await sleep(2500); await shot(page, 'caves_rope');
  await page.evaluate((s) => eval(s).onUse(), itemByLabel('Climb out of the cave'));
  ok('the rope takes her out', await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 30));
  // back in: nobody home, the rope is already down
  await page.evaluate(() => __g.interiors.enterCave(__cave));
  ok('back in while it rests', await until(page, () => __g.world.realm?.kind === 'cave' && !__g.interiors.busy, null, 60));
  await sleep(1500);
  ok('no monsters while it rests', await page.evaluate(() => __g.enemies.filter((e) => !e.dead && !e.animal).length === 0 && __g.world.realm.cleared), n0);
  await page.evaluate((s) => eval(s).onUse(), itemByLabel('Climb out of the cave'));
  ok('and out by the rope', await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 30));
  // the hourglass over the sign
  at = await nearSign(page, 4.2);
  ok('the sign floats an hourglass while it rests', await until(page, (id) => !!__g.caveSigns.list.get(id)?.H?.hg.visible, at.id, 20));
  await sleep(1000);
  await shot(page, 'caves_hourglass');
  r = await page.evaluate((id) => __g.caveSigns.screenOf(id), at.id);
  await page.mouse.click(r.cx, r.cy);
  await until(page, (s) => Math.hypot(__g.R.camera.position.x - s.x, __g.R.camera.position.z - s.z) < 9, at, 30);
  c = await cardState(page);
  ok('the read-up-close card shows the time left', c.zoom && /Resting · monsters return in (19|20) min/.test(c.rest), c);
  await shot(page, 'caves_sign_zoom_resting');
  await page.evaluate(() => __g.caveSigns.unzoom());
  // the rest runs out: the hourglass goes, the cave fills (monsters and chest)
  await page.evaluate((id) => { __g.flags.caveRest[id] = Date.now() - 1; __g.flags['cave_' + id] = Date.now() - 1; }, at.id);
  ok('time up: the hourglass goes and the chest is due', await until(page, (id) => !__g.caveSigns.list.get(id).H.hg.visible && !__g.flags['cave_' + id] && !__g.flags.caveRest[id], at.id, 15));
  await page.evaluate(() => __g.interiors.enterCave(__cave));
  ok('in again after the rest: the monsters are back', await until(page, () => __g.world.realm?.kind === 'cave' && __g.enemies.some((e) => !e.dead && !e.animal), null, 60));
  ok('and the chest is full again', await page.evaluate(() => !__g.world.realm.chest.opened));
  ok('online: no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}
// ================= the campaign: as before
{
  const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en');
  const at = await nearSign(page, 5);
  ok('campaign: the sign is up', await until(page, (id) => !!__g.caveSigns?.read(id), at.id, 30));
  await sleep(800);
  ok('campaign: no read spot, no hourglass', await page.evaluate((s) => !eval(s) && ![...__g.caveSigns.list.values()].some((x) => x.H), itemByLabel('Read the sign')));
  const r = await page.evaluate((id) => __g.caveSigns.screenOf(id), at.id);
  if (r) await page.mouse.click(r.cx, r.cy); await sleep(400);
  ok('campaign: a click on the sign does not zoom', await page.evaluate(() => !__g.caveSigns.Z && __g.cam.mode === 'follow'));
  await page.evaluate(() => { const c = __cave; c.level = __g.mdb ? __g.mdb.caveConfig(c, __g.stage).recommendedLevel : 40; return __g.interiors.enterCave(c); });
  await until(page, () => __g.world.realm?.kind === 'cave' && __g.enemies.some((e) => !e.dead && !e.animal), null, 60);
  await killAll(page);
  await until(page, () => __g.world.realm?.cleared, null, 60);
  ok('campaign: clearing starts no rest', await page.evaluate(() => !__g.flags.caveRest));
  await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 500)); const cp = __g.world.realm.points.chest, it = __g.interactables.find((it) => Math.hypot(it.pos.x - cp.x, it.pos.z - cp.z) < .5 && (!it.cond || it.cond())); it?.onUse?.(it); });
  ok('campaign: the chest is emptied for good (true)', await until(page, (id) => __g.flags['cave_' + id] === true, at.id, 30));
  ok('campaign: the auto exit still takes her out', await until(page, () => !__g.world.realm, null, 60));
  await page.evaluate(() => __g.interiors.enterCave(__cave));
  ok('campaign: the monsters are back on the next visit', await until(page, () => __g.world.realm?.kind === 'cave' && __g.enemies.some((e) => !e.dead && !e.animal), null, 60));
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
