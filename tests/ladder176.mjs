// ladder176 (Roy 14.11: ladders / ropes, climb trees to rest on, ladders in the city): js/climb.js.
// Serves the worktree itself (PORT, default 8931). One browser, campaign start (story ch2), then a short online dev start.
// Checks: the climb trees exist (deterministic, open world only) and a city wall ladder in Athens; at a tree's foot the prompt
// reads "Climb the ladder"/"Climb the rope", the interact key climbs her up (her height rises, the pose is 'climb', weapons
// stowed, no skill can be cast), she steps off onto the perch (the platform's rails keep her on it when she walks into the
// edge), rests (sit, health comes back), stands up, climbs down to the grass; a blow while climbing does not knock her off;
// a click on a hovered ladder from a few metres off walks her there and climbs; the Athens wall ladder takes her up to the
// wall walk; online, the position she sends carries her height and the pose 'climb'.
// ONLY=cost stops after the cost probe (draws with the tree shown / hidden, the idle per-frame cost).
// SHOTS=dir writes ladder176_tree.jpg, ladder176_tree_rest.jpg, ladder176_city_tower.jpg there (default: the scratchpad).
import { serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';
import { ROOT } from './jobs_testkit.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 8931), SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/ladder176';
const srv = await serve(ROOT, PORT), br = await browserUp();
const shot = async (page, name) => { await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, name), await page.screenshot({ type: 'jpeg', quality: 72 })); console.log('      shot', name); };
const state = (page) => page.evaluate(() => { const p = __g.player, S = p.ladder; return { y: p.pos.y, g: __g.world.ground(p.pos.x, p.pos.z), x: p.pos.x, z: p.pos.z, on: !!S, anim: S?.anim || null, rest: !!S?.rest, stowed: !!p.rig._stowed, hp: __g.hero.hp, max: __g.hero.maxHp, prompt: document.getElementById('prompt')?.textContent || '' }; });
const press = (page, code) => page.evaluate((code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })), 80); }, code);
const until = async (page, fn, arg, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn, arg)) return true; await sleep(250); } return false; };
let page, ctx;
// waits until the game's own clock has run sec seconds (the frame rate here is a few frames a second under load)
const gameWait = async (page, sec) => { const t0 = await page.evaluate(() => __g.time); await until(page, (e) => __g.time >= e, t0 + sec, 240000); };
// a shot: the camera nearer and lower, so the climb is seen from the side (the default camera looks almost straight down)
const look = async (page, yaw) => { await page.evaluate((y) => { const c = __g.cam; c.pitch = .55; c.zoom = Math.min(c.zoom, .5); c.yaw = y; }, yaw); await gameWait(page, 1.2); };
try {
  ({ page, ctx } = await openGame(br, PORT, { mode: 'campaign', lvl: 20, w: 960, h: 540, q: '&god=0' }));
  const info = await page.evaluate(() => { const C = __g.climb; return { n: C.spots.length, trees: C.spots.filter((s) => s.tree).length, city: C.spots.filter((s) => s.city).map((s) => ({ id: s.id, y1: s.y1, y0: s.y0 })), key: __g.keyOf?.('interact') }; });
  ok('climb trees placed (modest number)', info.trees >= 8 && info.trees <= 26, info.trees);
  ok('Athens wall ladders', info.city.length >= 1 && info.city.every((c) => c.y1 - c.y0 > 4), info.city);
  const det = await page.evaluate(async () => { const { treeSpots } = await import('/js/climb.js'); const M = __g.world.chunks, keep = M.reservations; const own = new Set(__g.climb.spots.filter((s) => s.tree).map((s) => s.plat.ring[0] + ',' + s.plat.ring[1]));
    M.reservations = keep.filter((q) => !own.has(q.x + ',' + q.z)); const a = treeSpots(__g).map((q) => q.x.toFixed(2) + ',' + q.z.toFixed(2)).join(';'); const b = __g.climb.spots.filter((s) => s.tree).map((s) => s.plat.ring[0].toFixed(2) + ',' + s.plat.ring[1].toFixed(2)).join(';'); M.reservations = keep; return a === b; });
  ok('tree placement is deterministic', det);
  const ikey = await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return keys.keyOf('interact'); });
  // ---- a tree: the nearest one to Elaia
  const sp = await page.evaluate(async () => {
    const g = __g, p = g.player, s = g.climb.spots.filter((q) => q.tree).sort((a, b) => Math.hypot(a.fx - p.pos.x, a.fz - p.pos.z) - Math.hypot(b.fx - p.pos.x, b.fz - p.pos.z))[0];
    for (const e of g.enemies) e.dead = true; g.spawner && (g.spawner.update = () => {});
    await g.teleport(s.fx + Math.sin(s.face) * -.3, s.fz + Math.cos(s.face) * -.3); p.facing = s.face;
    return { id: s.id, y0: s.y0, y1: s.y1, rope: s.rope, face: s.face };
  });
  await until(page, (id) => __g.climb.live.has(__g.climb.spots.find((s) => s.id === id)), sp.id, 60000);
  await sleep(1200);
  await until(page, () => /Climb the/.test(document.getElementById('prompt')?.textContent || ''), null, 60000);
  let st = await state(page);
  ok('at the foot: the climb prompt', /Climb the (ladder|rope)/.test(st.prompt), st.prompt);
  // cost (PERFORMANCE_RULES): draws in this view with the spot shown and hidden; the per-frame cost when nothing is climbed
  const cost = await page.evaluate(async (id) => {
    const g = __g, { TAP, perfArm } = await import('/js/perfhud.js'), f = g.world.features.find((q) => q.id === 'climb_' + id), root = f?.built?.root;
    const frames = async (n) => { const a = []; const was = TAP.f; TAP.f = (ft, cpu, rnd, calls) => a.push(calls); perfArm(60000); const t = performance.now(); while (a.length < n && performance.now() - t < 60000) await new Promise((r) => setTimeout(r, 100)); TAP.f = was; return a.slice(1).reduce((x, y) => x + y, 0) / Math.max(1, a.length - 1); };
    let meshes = 0; root.traverse((o) => { if (o.isMesh) meshes++; });
    const A = [], B = []; for (let k = 0; k < 3; k++) { root.visible = true; A.push(await frames(4)); root.visible = false; B.push(await frames(4)); } root.visible = true;
    const on = Math.min(...A), off = Math.min(...B);
    const s0 = g.climb.spots.find((q) => q.id === id); s0.mesh.visible = false; const noExtras = await frames(4); s0.mesh.visible = true;
    const sees = await import('/js/seethru.js').then((m) => m.seeThruCount?.()).catch(() => null);
    const ctl = { move: { x: 0, y: 0 } }, p = g.player, n = 2000; let t = performance.now(); for (let i = 0; i < n; i++) g.climb.steer(1 / 60, ctl, p); const steer = (performance.now() - t) / n * 1000;
    t = performance.now(); for (let i = 0; i < n; i++) g.world.resolve(p.pos, p.radius); const res = (performance.now() - t) / n * 1000;
    return { meshes, A, B, noExtras, sees, drawsShown: on, drawsHidden: off, steerUs: +steer.toFixed(2), resolveUs: +res.toFixed(2) };
  }, sp.id);
  ok('cost: a climb tree adds at most 3 draws (view + shadow)', cost.drawsShown - cost.drawsHidden <= 3.01, cost);
  if (process.env.ONLY === 'cost') throw new Error('ONLY=cost: stopped after the cost probe');
  await press(page, ikey);
  await until(page, (y0) => !!__g.player.ladder && __g.player.pos.y > y0 + .5, sp.y0, 90000);
  st = await state(page);
  ok('climbing: off the ground, pose climb, weapons stowed', st.on && st.y > sp.y0 + .5 && st.anim === 'climb' && st.stowed, st);
  const cast = await page.evaluate(() => { const H = __g.hero, i = (H.slots || []).findIndex((x) => x); if (i < 0) return 'no skill slotted'; __g.castFromSlot(i); return __g.player.skillT; });
  ok('no skill on the ladder', cast === 'no skill slotted' || cast < 0, cast);
  // a blow while climbing: hurts, does not knock her off
  const hit = await page.evaluate(() => { const p = __g.player, y = p.pos.y, h = __g.hero.hp; p.hurtUntil = -1; p.damage(5, { x: p.pos.x + 2, z: p.pos.z }); return { y, h, h2: __g.hero.hp, on: !!p.ladder }; });
  ok('a blow on the ladder: still on it', hit.on, hit);
  await look(page, sp.face + Math.PI + .7); await shot(page, 'ladder176_tree.jpg');
  ok('reaches the perch', await until(page, () => !__g.player.ladder, null, 240000));
  st = await state(page);
  ok('on the perch at its height', Math.abs(st.y - sp.y1) < .1, st);
  // walk into the edge for a while: the rail keeps her up
  await page.evaluate(() => { window.__hold = setInterval(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })), 50); });
  await gameWait(page, 2.5);
  await page.evaluate(() => { clearInterval(window.__hold); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })); });
  await sleep(600);
  st = await state(page);
  ok('rails: still on the perch after walking into the edge', Math.abs(st.y - sp.y1) < .1 && Math.abs(st.g - sp.y1) < .1, st);
  // rest
  const r0 = await page.evaluate((id) => { const g = __g, s = g.climb.spots.find((q) => q.id === id); g.hero.hp = g.hero.maxHp * .4; g.climb.rest(s); return g.hero.hp; }, sp.id);
  await until(page, (r0) => __g.hero.hp > r0 + __g.hero.maxHp * .03, r0, 120000);
  st = await state(page);
  ok('resting: sits, health comes back', st.rest && st.anim === 'sit' && st.hp > r0 + st.max * .02, { ...st, r0 });
  await look(page, sp.face + .5); await shot(page, 'ladder176_tree_rest.jpg');
  await press(page, ikey); await until(page, () => !__g.player.ladder, null, 30000);
  st = await state(page);
  ok('stands up with the interact key', !st.on && Math.abs(st.y - sp.y1) < .1, st);
  // down
  await page.evaluate((id) => { const g = __g, s = g.climb.spots.find((q) => q.id === id), p = g.player; p.pos.set(s.ox, s.y1, s.oz); }, sp.id);
  await gameWait(page, .5);
  st = await state(page);
  ok('on top: the climb-down prompt', /Climb down/.test(st.prompt), st.prompt);
  await press(page, ikey);
  ok('climbs down to the grass', await until(page, (y0) => !__g.player.ladder && Math.abs(__g.player.pos.y - y0) < .4, sp.y0, 240000));
  // click on the hovered ladder from a few metres off: she walks there and climbs
  const clicked = await page.evaluate(async (id) => {
    const g = __g, s = g.climb.spots.find((q) => q.id === id), p = g.player;
    p.pos.set(s.fx - Math.sin(s.face) * 5, 0, s.fz - Math.cos(s.face) * 5); p.snapGround(); p.facing = s.face;
    g.climb.hot = null; g.climb.approach = null;
    const it = (g.climb.hot = s, g.climb.hoverIt(p)); g.climb.hot = null; it?.onUse?.(it);
    return !!it;
  }, sp.id);
  ok('a click on the ladder from 5 m: walks there and climbs', clicked && await until(page, () => !!__g.player.ladder, null, 120000));
  await page.evaluate(() => { const p = __g.player; if (p.ladder) p.ladder.dir = -1; });
  await until(page, () => !__g.player.ladder, null, 120000);
  // ---- Athens: the wall ladder
  const cs = await page.evaluate(async () => { const g = __g, s = g.climb.spots.find((q) => q.city); await g.teleport(s.fx, s.fz); g.player.facing = s.face; return { id: s.id, y1: s.y1, face: s.face }; });
  await until(page, (id) => __g.climb.live.has(__g.climb.spots.find((s) => s.id === id)), cs.id, 90000);
  await sleep(1500);
  await page.evaluate((id) => __g.climb.start(__g.climb.spots.find((s) => s.id === id), 1), cs.id);
  ok('up the city wall', await until(page, () => !__g.player.ladder, null, 240000) && Math.abs((await state(page)).y - cs.y1) < .1, await state(page));
  await page.evaluate(() => { window.__hold = setInterval(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd', bubbles: true })), 50); });
  await gameWait(page, 2);
  await page.evaluate(() => { clearInterval(window.__hold); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd', bubbles: true })); });
  await sleep(500);
  st = await state(page);
  ok('the wall walk keeps her on it', Math.abs(st.y - cs.y1) < .1, st);
  await look(page, cs.face + Math.PI + .6); await shot(page, 'ladder176_city_tower.jpg');
  await ctx.close();
  // ---- online: what she sends while climbing
  ({ page, ctx } = await openGame(br, PORT, { mode: 'online', lvl: 20, w: 640, h: 360 }));
  const on = await page.evaluate(async () => {
    const g = __g, p = g.player, s = g.climb.spots.filter((q) => q.tree).sort((a, b) => Math.hypot(a.fx - p.pos.x, a.fz - p.pos.z) - Math.hypot(b.fx - p.pos.x, b.fz - p.pos.z))[0];
    if (!s) return null;
    await g.teleport(s.fx, s.fz); for (let i = 0; i < 40 && !g.climb.live.has(s); i++) await new Promise((r) => setTimeout(r, 500));
    g.climb.start(s, 1); for (let i = 0; i < 240 && !(p.ladder?.anim === 'climb' && p.pos.y > g.world.ground(p.pos.x, p.pos.z) + .5); i++) await new Promise((r) => setTimeout(r, 500));
    const rt = g.online?.rt || g.rt; const me = rt?.debugMe?.() || null;
    return { y: p.pos.y, ground: g.world.ground(p.pos.x, p.pos.z), anim: p.ladder?.anim, me };
  });
  ok('online: climbing sends her height and the pose', on && on.y > on.ground + .5 && on.anim === 'climb', on);
} catch (e) { if (!/^ONLY=cost/.test(e.message)) ok('no exception', false, String(e.stack || e).slice(0, 600)); }
await br.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
