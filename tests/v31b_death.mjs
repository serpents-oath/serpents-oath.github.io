// v31b (Roy, item 4): when V dies, her grave rises where she fell and her ghost (her face, her teal hair and braids, in
// see-through pale cyan with a wispy tail) hovers over it, waiting, until the player clicks the death card's button.
// Runs the real game in headless Chromium: kills her in the overworld by day (three times over: nothing may pile up),
// in a story fight (she gets up where she fell), in a town at night, on a hillside, in online mode, at sea in a boat, and
// on the Island of No Return. Roy 26.10: on foot she falls and lies on the ground (never into it), then is gone into the
// grave, quickly; the ghost waits close beside it; the camera never zooms in.
//   PORT=8996 node tests/v31b_death.mjs [day|story|night|slope|online|sea|isle ...]   (a static server serving this folder on PORT)
//   SHOTS=<dir>  (default /mnt/project-files/serpents-oath/v31b/death)
// Prints one line per check and "V31B DEATH: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8996);
const SHOTS = process.env.SHOTS || '/mnt/project-files/serpents-oath/v31b/death';
fs.mkdirSync(SHOTS, { recursive: true });
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function boot(q, ready = () => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`);
  await page.waitForFunction(ready, null, { timeout: 240000 });
  await sleep(1500);
  return { page, errors };
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const info = (page) => page.evaluate(() => __g.deathFx.info());
// game time, not wall time: the software renderer runs the game slowly
const waitT = (page, t, ms = 120000) => page.waitForFunction((t) => __g.deathFx.info().t >= t, t, { timeout: ms, polling: 100 });
const gameWait = async (page, s) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((x) => __g.time >= x, t0 + s, { timeout: 600000, polling: 100 }); };

// what the scene holds of the death scene, and how much of everything
const census = (page) => page.evaluate(() => {
  const g = __g, P = g.deathFx.parts(); let meshes = 0, mine = 0;
  const own = new Set(); for (const o of [P.ghost, P.grave, P.wreath, P.glow]) o?.traverse((q) => own.add(q));
  const sparks = new Set([...(g.fx?.pool || []), ...(g.fx?.live || [])]); // (the effects' own pool of little cubes: it only grows to the busiest moment)
  g.scene.traverse((o) => { if ((o.isMesh || o.isSprite) && !sparks.has(o)) { meshes++; if (own.has(o)) mine++; } });
  const m = g.R?.renderer?.info?.memory || {};
  return { meshes, mine, children: g.scene.children.length, geo: m.geometries, tex: m.textures, ghostId: P.ghost?.uuid, graveId: P.grave?.uuid };
});

// every frame of the scene (after deathfx's own update): how far below the ground her lowest vertex goes (her braids and
// a cape included), how far over she lies (her up axis' height: 1 standing, 0 flat), how far the camera stands from its
// look point against its own distance (Roy 26.10: she falls and lies on the ground, never sinking into it; no zoom)
async function watchFall(page) {
  await page.evaluate(() => {
    const g = __g, F = g.deathFx, V = g.player.rig.root.position.constructor, v = new V(), up = new V();
    const M = window.__fall = { clear: Infinity, clearAt: -1, part: '', up0: 1, upMin: 1, upAt: -1, hiddenAt: -1, camK: Infinity, n: 0 };
    F.__upd ||= F.update;
    F.update = (dt) => {
      F.__upd(dt); const i = F.info(); if (!i.on) return;
      const r = g.player.rig, W = g.world; M.n++;
      if (r.root.visible) {
        r.root.updateMatrixWorld(true);
        r.root.traverseVisible((o) => {
          if (!o.isMesh || o.userData.outline) return; const a = o.geometry?.attributes?.position; if (!a) return;
          for (let k = 0, st = Math.max(1, a.count >> 6); k < a.count; k += st) { v.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld); const c = v.y - W.ground(v.x, v.z); if (c < M.clear) { M.clear = c; M.clearAt = i.t; M.part = o.name || o.geometry.type; } }
        });
        up.set(0, 1, 0).applyQuaternion(r.root.quaternion); if (up.y < M.upMin) { M.upMin = up.y; M.upAt = i.t; }
      } else if (M.hiddenAt < 0) M.hiddenAt = i.t;
      M.camK = Math.min(M.camK, g.cam.pos.distanceTo(g.cam.look) / g.camDist());
    };
  });
}
const fallInfo = (page) => page.evaluate(() => window.__fall);

async function kill(page, o = {}) {
  await page.evaluate((o) => {
    const g = __g, p = g.player; g.godmode = false; p.inv = 0;
    if (o.foes) for (let i = 0; i < o.foes; i++) { const a = i * 2.1, e = g.spawnEnemy(o.type || 'wolf', p.pos.x + Math.sin(a) * 2.2, p.pos.z + Math.cos(a) * 2.2, { level: 1, story: !!o.story }); }
    p.damage(p.hero.maxHp * 20 + 999, p.pos.clone().add({ x: 1, y: 0, z: 0 }), { pierce: true, heavy: true });
  }, o);
}
// over `s` seconds of game time: how the ghost moves, whether anything winds up or strikes at her
async function watch(page, s) {
  return page.evaluate(async (s) => {
    const g = __g, P = g.deathFx.parts(), G = P.ghost, t0 = g.time, ys = [], xs = [], heads = [], busy = new Set();
    let hurtAfter = 0; const hp0 = g.hero.hp;
    while (g.time - t0 < s) {
      await new Promise((r) => setTimeout(r, 60));
      ys.push(G.position.y); xs.push(G.position.x + G.position.z); heads.push(g.deathFx.info().head);
      for (const e of g.enemies) if (!e.dead && ['windup', 'attack', 'aim', 'leapWind', 'rushWind', 'rush'].includes(e.state) && e.pos.distanceTo(g.player.pos) < 6) busy.add(e.type + ':' + e.state);
      if (g.hero.hp > hp0) hurtAfter++;
    }
    const span = (a) => Math.max(...a) - Math.min(...a);
    return { dy: span(ys), dxz: span(xs), dhead: span(heads), n: ys.length, busy: [...busy], hpNow: g.hero.hp };
  }, s);
}
// the camera: ghost and grave on screen, above the death card
async function framing(page) {
  return page.evaluate(() => {
    const g = __g, P = g.deathFx.parts(), cam = g.R.camera, V = cam.position.constructor;
    const scr = (v) => { const q = v.clone().project(cam); return { x: (q.x + 1) / 2 * innerWidth, y: (1 - q.y) / 2 * innerHeight, z: q.z }; };
    const G = P.ghost.position.clone().add(new V(0, 1.1, 0)), grave = (P.grave?.parent ? P.grave : P.wreath).position.clone().add(new V(0, .5, 0));
    const card = document.querySelector('#gameover .frame')?.getBoundingClientRect();
    return { ghost: scr(G), grave: scr(grave), cardTop: card ? card.top : null, w: innerWidth, h: innerHeight, focus: !!g.cam.focus };
  });
}
const onScreenAbove = (f, k) => { const p = f[k]; return p.x > 40 && p.x < f.w - 40 && p.y > 20 && p.y < (f.cardTop ?? f.h) - 10 && p.z < 1; };

async function deathScene(page, tag, label, o = {}) {
  await watchFall(page);
  await kill(page, o);
  await waitT(page, .1);
  const i0 = await info(page);
  ok(`${label}: the death scene starts (ghost and ${i0.sea ? 'sea wreath' : 'grave'} in the scene)`, i0.on && i0.ghost && (i0.sea ? i0.wreath : i0.grave), i0);
  if (o.sea !== undefined) ok(`${label}: ${o.sea ? 'water: a floating wreath, no mound' : 'land: a mound and stele'}`, i0.sea === o.sea, { sea: i0.sea });
  await waitT(page, .75); if (o.shots) await shot(page, `${tag}_1_grave_rising`);
  const i1 = await info(page);
  await waitT(page, 1.45); if (o.shots) await shot(page, `${tag}_2_ghost_rising`);
  await page.waitForSelector('#gameover [data-a=retry]', { timeout: 60000 });
  await waitT(page, 3.2);
  const i2 = await info(page);
  ok(`${label}: the grave rose out of the ground`, i0.sea || (i0.gravePos[1] < i2.gravePos[1] - .8), { start: i0.gravePos?.[1], at075: i1.gravePos?.[1], later: i2.gravePos?.[1] });
  ok(`${label}: the ghost rose (higher, faded in)`, i2.ghostPos[1] > i0.ghostPos[1] + .5 && i2.opacity > .4 && i0.opacity < .05, { y0: i0.ghostPos[1], y: i2.ghostPos[1], op0: i0.opacity, op: i2.opacity });
  ok(`${label}: her body is gone into the grave (rig hidden)`, !i2.rigVisible);
  const fm = await fallInfo(page);
  if (!i0.sea && i0.fell) {
    ok(`${label}: she falls and lies on the ground (her up axis level with it)`, fm.upMin < .3 && fm.upAt < .8, { upMin: fm.upMin, at: fm.upAt });
    ok(`${label}: no part of her goes into the ground (lowest vertex no deeper than her soles standing, 5 cm)`, fm.clear > -.05, { clear: fm.clear, at: fm.clearAt, part: fm.part });
    ok(`${label}: quick: lying by 0.6 s, gone into the grave by 1 s`, fm.hiddenAt > 0 && fm.hiddenAt <= 1.0, { hiddenAt: fm.hiddenAt });
  }
  ok(`${label}: no zoom: the camera keeps its own distance through the scene`, fm.camK > .97 && i2.camK === 1, { camK: fm.camK, focusK: i2.camK });
  if (!i0.sea) { const d = Math.hypot(i2.ghostPos[0] - (i2.graveCentre?.[0] ?? 0), i2.ghostPos[2] - (i2.graveCentre?.[1] ?? 0)); ok(`${label}: the ghost waits close beside the grave (within 0.9 m of its middle)`, d < .9, { d }); }
  await shot(page, `${tag}_3_waiting`);
  const w = await watch(page, 3);
  ok(`${label}: the ghost hovers and drifts (bob, drift, head turns)`, w.dy > .08 && w.dxz > .03 && w.dhead > .05, w);
  ok(`${label}: nothing winds up or strikes at her while she is dead`, w.busy.length === 0 && w.hpNow <= 0, w);
  const f = await framing(page);
  ok(`${label}: the camera frames the ghost and the grave above the card`, f.focus && onScreenAbove(f, 'ghost') && onScreenAbove(f, 'grave'), f);
  // it waits: still there, still the card, a while later
  await gameWait(page, 4);
  const i3 = await info(page), card = await page.$('#gameover [data-a=retry]');
  ok(`${label}: it all stays until continue`, i3.on && i3.ghost && (i3.grave || i3.wreath) && !!card && (await page.evaluate(() => __g.player.dead)), { t: i3.t });
  if (o.shots) await shot(page, `${tag}_4_still_waiting`);
  // continue: a real click on the card's button
  await page.click('#gameover [data-a=retry]');
  await page.waitForFunction(() => !__g.cutscene && !__g.player.dead && !document.getElementById('gameover'), null, { timeout: 60000, polling: 100 });
  await gameWait(page, 1.2);
  const after = await page.evaluate(() => { const g = __g, P = g.deathFx.parts(); return { info: g.deathFx.info(), inScene: [P.ghost, P.grave, P.wreath, P.glow].filter((o) => o?.parent).length, kneel: !!g.player.anim.kneel, rig: g.player.rig.root.visible, rigY: g.player.rig.root.position.y - g.player.pos.y, focus: g.cam.focus, pos: [g.player.pos.x, g.player.pos.z] }; });
  ok(`${label}: continue cleans up (nothing of it left in the scene, her body back, camera back on her)`, !after.info.on && after.inScene === 0 && after.rig && !after.kneel && !after.focus && Math.abs(after.rigY) < .6, after);
  if (o.shots) await shot(page, `${tag}_5_after_continue`);
  return { i0, i2, after };
}

// ================================================================== day, the overworld: three deaths
if (want('day')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11');
  // three deaths where she stands (a story fight's rule: no teleport), out in the fields where the world around stays the
  // same (no town crowd coming and going): nothing may pile up. The first one builds the ghost and the grave
  await page.evaluate(() => { __g.storyFight = true; });
  await deathScene(page, 'day0', 'day, death 1 (builds them)', { sea: false }); await gameWait(page, 3);
  // (the world keeps streaming in round her even standing still: the town's houses and crowd a little way off fill in
  // over time. So each death's growth is held against what the same stretch of time standing still adds)
  const c0 = await census(page); await gameWait(page, 8); const c1 = await census(page), cs = [];
  const idle = { meshes: c1.meshes - c0.meshes, geo: c1.geo - c0.geo, tex: c1.tex - c0.tex };
  for (let n = 2; n <= 4; n++) { await deathScene(page, `day${n}`, `day, death ${n}`, { sea: false }); await gameWait(page, 3); cs.push(await census(page)); }
  await page.evaluate(() => { __g.storyFight = false; });
  // and the full one, with wolves on her, that sends her to the nearest town
  const r = await deathScene(page, 'day1', 'day, overworld', { shots: true, foes: 3, sea: false });
  ok('day: she rose again in a town (not where she fell)', Math.hypot(r.after.pos[0] - r.i0.ghostPos[0], r.after.pos[1] - r.i0.ghostPos[2]) > 5, r.after.pos);
  const ids = [c1, ...cs, await census(page)];
  ok('5 deaths: the same ghost and grave every time (built once, kept)', ids.every((c) => c.ghostId === c1.ghostId && c.graveId === c1.graveId), ids.map((c) => c.ghostId?.slice(0, 6)));
  ok('5 deaths: none of it left in the scene after each continue', ids.every((c) => c.mine === 0), ids.map((c) => c.mine));
  const grow = cs.map((c, i) => { const b = i ? cs[i - 1] : c1; return { meshes: c.meshes - b.meshes, geo: c.geo - b.geo, tex: c.tex - b.tex }; });
  ok('deaths 2-4 in one place: no meshes, geometries or textures pile up (meshes and textures flat; geometries: the base game\'s own fall-and-rise adds ~3 a death with this effect switched off too, measured)', grow.every((d) => d.meshes <= Math.max(0, idle.meshes) + 2 && d.geo <= 3 * Math.max(0, idle.geo) + 8 && d.tex <= Math.max(0, idle.tex) + 1), { idle, perDeath: grow, counts: cs.map((c) => [c.meshes, c.geo, c.tex]) });
  ok('day: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== a story fight: she gets up where she fell
if (want('story')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=15');
  await page.evaluate(() => { __g.storyFight = true; });
  const at = await page.evaluate(() => [__g.player.pos.x, __g.player.pos.z]);
  const r = await deathScene(page, 'story', 'story fight', { shots: true, foes: 3, story: true, type: 'skeleton', sea: false });
  ok('story fight: she gets up where she fell (no teleport), the fight goes on', Math.hypot(r.after.pos[0] - at[0], r.after.pos[1] - at[1]) < 3 && (await page.evaluate(() => __g.enemies.filter((e) => e.story && !e.dead).length)) > 0, { at, now: r.after.pos });
  await page.evaluate(() => { __g.storyFight = false; });
  ok('story fight: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== night, in a town street
if (want('night')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=22&dz=-8&hour=22.5');
  await deathScene(page, 'night', 'night, in town', { shots: true, foes: 2, sea: false });
  ok('night: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== on a hillside: she lies along the slope, nothing of her in it
if (want('slope')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11');
  const at = await page.evaluate(async () => { // (the nearest open ground sloping 17 to 31 degrees)
    const g = __g, W = g.world, p = g.player;
    for (let r = 10; r < 220; r += 6) for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (W.depthAt(x, z) > 0 || W.collide?.blocked?.(x, z, 1.5)) continue;
      const s = Math.hypot((W.ground(x + 1, z) - W.ground(x - 1, z)) / 2, (W.ground(x, z + 1) - W.ground(x, z - 1)) / 2);
      if (s > .3 && s < .6) { await g.teleport(x, z); return [x, z, s]; }
    }
    return null;
  });
  ok('slope: found a hillside to fall on', !!at, at);
  await gameWait(page, 2);
  await page.evaluate(() => { __g.storyFight = true; });
  for (const [k, f] of [[0, .6], [1, 2.4], [2, 4.2]]) { // (three ways she can face it)
    await page.evaluate((f) => { __g.player.facing = f; }, f); await gameWait(page, .3);
    await deathScene(page, `slope${k}`, `on a hillside (facing ${f})`, { shots: k === 0, sea: false });
  }
  ok('slope: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== online mode (the launcher's BETA ONLINE): the same death
if (want('online')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11');
  await page.evaluate(() => { __g.storyFight = true; });
  await deathScene(page, 'online', 'online mode', { shots: true, sea: false });
  ok('online: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== at sea, in a boat
if (want('sea')) {
  const { page, errors } = await boot('play=1&nohow=1&nosave=1&lvl=40&story=ch2&hour=17');
  await page.evaluate(async () => {
    const g = __g; await g.teleport(470, 330); await new Promise((r) => setTimeout(r, 1500));
    const V = g.vehicles, b = V.boats.find((q) => q.id === 'boat_piraeus');
    b.pos.set(560, 0, 420); b.heading = Math.PI / 2; b.spd = 0; V.showBoat(b, true); V.board(b, true); g.snapCam();
  });
  await gameWait(page, 2);
  ok('sea: she is in the boat on open water', await page.evaluate(() => !!__g.player.boat && __g.world.depthAt(__g.player.boat.pos.x, __g.player.boat.pos.z) > 1));
  const r = await deathScene(page, 'sea', 'at sea, in a boat', { shots: true, sea: true });
  ok('sea: after continue she is ashore, out of the boat', !(await page.evaluate(() => !!__g.player.boat)) && (await page.evaluate(() => __g.world.depthAt(__g.player.pos.x, __g.player.pos.z))) < .9, r.after.pos);
  ok('sea: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

// ================================================================== the Island of No Return (a realm)
if (want('isle')) {
  const D = 'c3_crossed,c3_souls,c3_fight,c3_hound,c3_gate,c3_hades,c3_descent,c3_ambush,c3_bridge,c3_chains,c3_kampe,c4_shore,c4_stele,c4_crew';
  const { page, errors } = await boot(`play=1&nohow=1&nosave=1&god=1&story=ch4&done=${D}&lvl=9&isle=1`, () => window.__g && __g.state === 'play' && __g.player?.rig && __g.world?.realm?.id === 'isle');
  // past its arrival scene: the talk is clicked through
  for (let i = 0; i < 200 && (await page.evaluate(() => __g.cutscene || (__g.ui?.speaker && __g.ui.speaker !== 'none'))); i++) { await page.keyboard.press('Space'); await sleep(300); }
  await page.evaluate(async () => { const g = __g, R = g.world.realm, c = g.realmCheckpoint || R.points.shore; await g.teleport(c.x, c.z + 4); });
  await gameWait(page, 1.5);
  ok('isle: she is on the island', await page.evaluate(() => __g.world.realm?.id === 'isle'));
  await deathScene(page, 'isle', 'on the Island of No Return', { shots: true });
  ok('isle: she rises on the island again', await page.evaluate(() => __g.world.realm?.id === 'isle'));
  ok('isle: no page errors', errors.length === 0, errors[0]?.slice(0, 300));
  await page.close();
}

await browser.close();
console.log(`V31B DEATH: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
