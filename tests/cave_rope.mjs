// The rope at a cave's far end (Roy 2.11, bug #6: "There's no rope inside the cave anymore", ONLINE, cave1): the way out is
// a shaft of daylight and a knotted rope by the deepest chamber's wall (interiors.js buildCave `way`, realm.rope), lowered
// when the cave is cleared and, since this fix, kept down for the rest of the visit: online a new 15-minute cycle filling the
// cave round her (or a stray monster another page made in here) used to pull it back up while she walked to it.
//   online    cave1: the rope meshes are there (a rope and its knots under the daylight), up while monsters live; cleared:
//             down, drawn and usable ("Climb out of the cave"); a new cycle fills the cave again and the rope stays down;
//             a stray living monster in the cave does not pull it up either; the rope takes her out; a new visit starts it up
//   campaign  cave1: the same rope; cleared: down and usable; it takes her out
//   PORT=9641 node tests/cave_rope.mjs [online|campaign]     (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9641), only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };

async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  return { page, errors, ctx };
}
// the rope as the page has it: its group shown all the way up, its meshes (the knotted rope: toon-shaded, not the light), the
// "Climb out" spot live, and whether a frame really draws the rope (renderBufferDirect sees its meshes)
const ropeState = (page) => page.evaluate(async () => {
  const R = __g.world.realm, W = R?.rope || R?.root?.children.find((o) => o.userData?.shaft); if (!W) return { none: true };
  let shown = true; for (let a = W; a; a = a.parent) shown = shown && a.visible;
  const solid = []; W.traverse((o) => { if (o.isMesh && !o.material.transparent) solid.push(o); });
  const it = __g.interactables.find((q) => (typeof q.label === 'function' ? q.label() : q.label)?.en === 'Climb out of the cave');
  const ren = __g.R.renderer, orig = ren.renderBufferDirect, seen = new Set(solid); let drawn = 0;
  ren.renderBufferDirect = function (cam, sc, geo, mat, obj) { if (seen.has(obj)) drawn++; return orig.apply(this, arguments); };
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  ren.renderBufferDirect = orig;
  return { shown, solid: solid.length, rope: solid.some((o) => o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height > 10), live: !!it?.cond?.(), at: it ? [Math.round(it.pos.x), Math.round(it.pos.z)] : null, drawn, cleared: !!R.cleared, alive: __g.enemies.filter((e) => !e.dead && !e.animal).length };
});
const killAll = (page) => page.evaluate(() => { for (let k = 0; k < 4; k++) for (const e of [...__g.enemies]) if (!e.dead && !e.animal) e.damage(999999, __g.player, {}); });
const enter = async (page) => {
  // cave1 (lv14) is not built online since caves2 (no caves under 15): the first plain cave there is used instead
  const id = await page.evaluate(() => { const c = __g.caves.find((q) => q.id === 'cave1') || __g.caves.find((q) => !q.den && !q.bossCave); window.__cave = c; __g.interiors.enterCave(c); return c.id; });
  return until(page, (id) => __g.world.realm?.id === 'interior:cave:' + id && !__g.interiors.busy, id, 120);
};
const nearRope = (page) => page.evaluate(async () => { const it = __g.interactables.find((q) => (typeof q.label === 'function' ? q.label() : q.label)?.en === 'Climb out of the cave'); await __g.teleport(it.pos.x + 3, it.pos.z + 3); __g.player.facing = Math.atan2(-3, -3); __g.cam.yaw = Math.atan2(3, 3); __g.snapCam?.(); });
const climb = (page) => page.evaluate(() => __g.interactables.find((q) => (typeof q.label === 'function' ? q.label() : q.label)?.en === 'Climb out of the cave').onUse());

if (want('online')) {
  const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&mode=online&lvl=40&story=ch2&place=elaia&hour=11&lang=en');
  ok('online: in cave1', await enter(page));
  await sleep(1500);
  let s = await ropeState(page);
  ok('online: the rope is built in cave1 (a long knotted rope and its knots)', s.rope && s.solid >= 5, s);
  ok('online: up while its monsters live (no climb yet)', s.alive > 0 && !s.shown && !s.live, s);
  await killAll(page);
  ok('online: cleared, the rope is down', await until(page, () => __g.world.realm?.cleared && (__g.world.realm.rope || __g.world.realm.root.children.find((o) => o.userData?.shaft)).visible, null, 60));
  await nearRope(page); await sleep(1500);
  s = await ropeState(page);
  ok('online: the rope is shown, drawn and usable', s.shown && s.live && s.drawn > 0, s);
  // a new cycle while she is in here: the cave fills again round her, her rope stays down
  await page.evaluate(() => { const e0 = __g.netAuth.caveEpoch(); __g.netAuth.caveEpoch = () => e0 + 1; });
  ok('online: a new cycle fills the cave again', await until(page, () => __g.enemies.some((e) => !e.dead && !e.animal), null, 60));
  await sleep(1000);
  s = await ropeState(page);
  ok('online: ...and the rope she lowered stays down and usable', s.shown && s.live && s.drawn > 0 && s.alive > 0, s);
  await climb(page);
  ok('online: the rope takes her out', await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 40));
  // a new visit (the next cycle's monsters there): the rope is up until it is cleared again
  ok('online: in again', await enter(page));
  await sleep(1500);
  s = await ropeState(page);
  ok('online: a new visit with monsters: the rope is up again', s.alive > 0 ? !s.shown && !s.live : s.shown && s.live, s);
  // a stray monster (another page's) appearing after the clear does not pull it up
  await killAll(page);
  await until(page, () => __g.world.realm?.cleared, null, 60);
  await page.evaluate(() => { const p = __g.player.pos; __g.spawnEnemy(__g.world.realm.spawned[0]?.type || 'skeleton', p.x + 2, p.z - 2, { level: 3 }); });
  await sleep(1000);
  s = await ropeState(page);
  ok('online: a stray living monster in the cave leaves the rope down', s.alive > 0 && s.shown && s.live, s);
  ok('online: no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

if (want('campaign')) {
  const { page, errors, ctx } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&hour=11&lang=en');
  ok('campaign: in cave1', await enter(page));
  await sleep(1500);
  let s = await ropeState(page);
  ok('campaign: the rope is built in cave1', s.rope && s.solid >= 5, s);
  ok('campaign: up while its monsters live', s.alive > 0 && !s.shown && !s.live, s);
  await killAll(page);
  ok('campaign: cleared, the rope is down', await until(page, () => __g.world.realm?.cleared && (__g.world.realm.rope || __g.world.realm.root.children.find((o) => o.userData?.shaft)).visible, null, 60));
  await nearRope(page); await sleep(1500);
  s = await ropeState(page);
  ok('campaign: the rope is shown, drawn and usable', s.shown && s.live && s.drawn > 0, s);
  await climb(page);
  ok('campaign: the rope takes her out', await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 40));
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}
await browser.close();
console.log(`\nCAVE ROPE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
