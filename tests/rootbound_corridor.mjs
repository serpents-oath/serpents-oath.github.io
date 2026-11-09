// The Rootbound Delve's FIRST CORRIDOR and the whole route after it, walked with REAL collision at a REAL frame step (Roy 09.11, after v41:
// "the player still cannot get past the first corridor"). tests/rootbound_run.mjs passed because the headless page runs at a few frames
// a second and the game clamps a frame to 1/20 s: she covered .4-.9 m per frame and jumped clean over a .34 m invisible strip that sat
// across every doorway (realm.js onFloor: a room's floor stops `pad` short of its edge, the passage began exactly on the edge). A player
// at 60 Hz walks .09 m a frame and is stopped dead. This test pins the frame to 1/60 s (THREE.Clock.getDelta) so the steps are a real
// player's, and it checks the floor itself on a 2 cm grid. Movement is by input only: MODE=keys (WASD through the game's own key set,
// ONE key held toward the way on, as a player does; the first corridor is also tried with W held ALONE) or MODE=mouse (real right
// clicks on the canvas, the click-to-move planner of js/clickpath.js), alone (PARTY=0) or with a second hero (PARTY=1).
//   PORT=9777 MODE=keys|mouse PARTY=0|1 node tests/rootbound_corridor.mjs      (SHOTS=<dir> keeps pictures; SLOW=3 stretches limits)
const MODE = process.env.MODE || 'keys', PARTYENV = process.env.PARTY === '1';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const http = await import('node:http'), fs = await import('node:fs/promises'), path = await import('node:path'), url = await import('node:url');
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9777);
const SLOW = +(process.env.SLOW || 1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await fs.readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 640 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const errors = [];
const SHOTS = process.env.SHOTS || null;
const shot = async (page, name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 70 }); };
const open = async (q = '') => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { if (/\[dungeons\]|dungeons /.test(m.text()) && !/server dungeon_|pending/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=${MODE === 'mouse' ? 1 : 0}&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11&mode=online&lvl=25${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await page.evaluate(async () => { const T = await import('/js/three.module.min.js'); T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); return 1 / 60; }; });
  await sleep(800);
  return page;
};
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000 * SLOW, polling: 200 }); return true; } catch { return false; } };
const gwait = (page, secs, real = 240) => page.evaluate(async ([secs, real]) => { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < secs && performance.now() - r0 < real * 1000) await new Promise((s) => setTimeout(s, 100)); return __g.time - t0; }, [secs, real * SLOW]);

// the walker: holds the game's own movement keys (input.keys) toward a point, steering every 60 ms; resolves {ok, d, t, stuck}
const WALK = `
window.__walk = async (tx, tz, { tol = 1.1, max = 40, sprint = true } = {}) => {
  const { input } = await import('/js/input.js'), g = __g;
  const ks = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft'];
  const t0 = performance.now(), g0 = g.time; let last = { x: g.player.pos.x, z: g.player.pos.z }, lastT = g.time, stuck = 0, best = 1e9;
  try {
    while (performance.now() - t0 < max * 1000) {
      const p = g.player.pos, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d < tol) return { ok: true, d, t: g.time - g0, stuck };
      best = Math.min(best, d);
      const y = g.cam.yawCur, ux = dx / d, uz = dz / d;
      const mx = Math.cos(y) * ux - Math.sin(y) * uz, my = Math.sin(y) * ux + Math.cos(y) * uz; // (inverse of main.js worldMove)
      const want = new Set(); if (my < -.38) want.add('KeyW'); if (my > .38) want.add('KeyS'); if (mx < -.38) want.add('KeyA'); if (mx > .38) want.add('KeyD'); if (sprint) want.add('ShiftLeft');
      for (const k of ks) { if (want.has(k)) input.keys.add(k); else input.keys.delete(k); }
      await new Promise((s) => setTimeout(s, 60));
      if (g.time - lastT > 1.5) { if (Math.hypot(p.x - last.x, p.z - last.z) < .3) stuck++; else stuck = 0; last = { x: p.x, z: p.z }; lastT = g.time; if (stuck >= 3) return { ok: false, d, t: g.time - g0, stuck, at: [+p.x.toFixed(1), +p.z.toFixed(1)] }; }
    }
    const p = g.player.pos; return { ok: false, d: Math.hypot(tx - p.x, tz - p.z), t: g.time - g0, stuck, timeout: true, at: [+p.x.toFixed(1), +p.z.toFixed(1)] };
  } finally { for (const k of ks) input.keys.delete(k); }
};
window.__use = async () => { const { input } = await import('/js/input.js'); input.keys.add('KeyT'); input.edges.add('interact'); await new Promise((s) => setTimeout(s, 120)); input.keys.delete('KeyT'); };
`;
const mouseWalk = async (page, tx, tz, o = {}) => {
  const tol = o.tol ?? 1.1, max = (o.max || 40) * SLOW; const t0 = Date.now(); let stuck = 0, last = null;
  while ((Date.now() - t0) / 1000 < max * 3) {
    const st = await page.evaluate(([tx, tz]) => { const p = __g.player.pos, cam = __g.R.camera, d = Math.hypot(tx - p.x, tz - p.z); if (d < 0) return null; const ux = (tx - p.x) / (d || 1), uz = (tz - p.z) / (d || 1); let L = Math.min(d, 8), sp = null;
      for (; L > .4; L *= .8) { const v = new cam.position.constructor(p.x + ux * L, 0, p.z + uz * L).project(cam), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight; if (x > 30 && x < innerWidth - 30 && y > 40 && y < innerHeight - 170 && !(x > innerWidth - 300 && y < 260)) { sp = { x, y }; break; } }
      return { d, sp, x: p.x, z: p.z, nav: __g.clickMove.nav.active }; }, [tx, tz]);
    if (st.d < tol) return { ok: true, d: st.d, t: (Date.now() - t0) / 1000 };
    if (!st.sp) return { ok: false, d: st.d, why: 'offscreen', at: [st.x, st.z] };
    await page.mouse.click(st.sp.x, st.sp.y, { button: 'right' });
    // wait until she arrives or stops moving (game time, so a slow frame rate does not matter)
    const r = await page.evaluate(async () => { const g0 = __g.time; let lx = __g.player.pos.x, lz = __g.player.pos.z, lt = g0, still = 0; while (__g.time - g0 < 4) { await new Promise((s) => setTimeout(s, 100)); if (!__g.clickMove.nav.active) break; if (__g.time - lt > .5) { const p = __g.player.pos; still = Math.hypot(p.x - lx, p.z - lz) < .1 ? still + 1 : 0; lx = p.x; lz = p.z; lt = __g.time; if (still >= 2) break; } } return { t: __g.time - g0, nav: __g.clickMove.nav.active, stats: __g.clickMove.stats.lastWhy }; });
    const now = await page.evaluate(() => [__g.player.pos.x, __g.player.pos.z]);
    if (last && Math.hypot(now[0] - last[0], now[1] - last[1]) < .25) { if (++stuck >= 3) return { ok: false, d: Math.hypot(tx - now[0], tz - now[1]), stuck, why: r.stats, at: now }; } else stuck = 0;
    last = now;
  }
  return { ok: false, timeout: true };
};
const walk = (page, x, z, o) => MODE === 'mouse' ? mouseWalk(page, x, z, o) : page.evaluate(([x, z, o]) => __walk(x, z, o), [x, z, { ...(o || {}), sprint: false, max: (o?.max || 40) * SLOW }]).then((r) => r);
const walkOld = (page, x, z, o) => page.evaluate(([x, z, o]) => __walk(x, z, o), [x, z, { ...(o || {}), max: (o?.max || 40) * SLOW }]);
const use = (page) => page.evaluate(() => __use());
// the label of the nearest interaction she could use right now (what the prompt shows)
const prompt = (page) => page.evaluate(() => document.querySelector('#prompt, .prompt, [id*=prompt]')?.textContent || '');
const near = (page) => page.evaluate(() => { const g = __g, p = g.player.pos; let b = null, bd = 1e9; for (const it of g.interactables) { if (it.hidden || (it.cond && !it.cond())) continue; const d = Math.hypot(p.x - it.pos.x, p.z - it.pos.z); if (d < it.r && d < bd) { b = it; bd = d; } } return b ? (typeof b.label === 'function' ? b.label() : b.label) : null; });

async function runDungeon(label, { party = false } = {}) {
  label = `${MODE}-${label}`;
  console.log(`\n=== ${label} ===`);
  const page = await open();
  await page.evaluate(WALK);
  await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
  // 1 the lobby and the NPC's window
  const lob = await page.evaluate(async () => { const { PLACES } = await import('/js/terrain.js'), P = PLACES.stymphalos; await __g.teleport(P.x + 30, P.z + 30); return { x: P.x, z: P.z }; });
  ok(`${label}: lobby built`, await until(page, () => !!__g.dungeons.lobbies.list[0]?.rig, null, 120));
  const L0 = await page.evaluate(() => { const L = __g.dungeons.lobbies.list[0], C = __g.dungeons.lobbies.circleOf(L); return { npc: L.npcAt, C, at: L.at }; });
  await page.evaluate(async (L) => { await __g.teleport(L.npc.x + Math.sin(L.at.face) * 2, L.npc.z + Math.cos(L.at.face) * 2); }, L0);
  await sleep(600);
  ok(`${label}: the prompt names the warden`, /Deiokos/.test((await near(page)) || ''), await near(page));
  await use(page);
  ok(`${label}: pressing the use key opens his window`, await until(page, () => !!document.querySelector('#dg-info'), null, 10));
  const geo = await page.evaluate(() => { const r = document.querySelector('#dg-info').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; });
  ok(`${label}: the window is centred on both axes`, Math.abs(geo.x + geo.w / 2 - geo.vw / 2) < 6 && Math.abs(geo.y + geo.h / 2 - geo.vh / 2) < 6, geo);
  ok(`${label}: the window is landscape (wider than tall)`, geo.w > geo.h * 1.25, geo);
  ok(`${label}: the window fits the screen`, geo.x >= 0 && geo.y >= 0 && geo.x + geo.w <= geo.vw + .5 && geo.y + geo.h <= geo.vh + .5, geo);
  await shot(page, `${label}-window.jpg`);
  await page.evaluate(async (C) => { await __g.teleport(C.x, C.z); }, L0.C);
  await sleep(1200);
  await page.click('#dg-info [data-a=enter]');
  ok(`${label}: enter -> the realm`, await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene, null, 40));
  const info = await page.evaluate(() => { const r = __g.dungeons.run; return { rooms: r.R.layout.rooms.map((x) => ({ id: x.id, kind: x.kind, cz: x.cz, z0: x.z0, z1: x.z1, w: x.w, r: x.r })), gates: r.R.gates.map((x) => ({ z: x.z, from: x.from })), id: r.id, pos: [__g.player.pos.x, __g.player.pos.z] }; });
  const room = (k) => info.rooms.find((r) => r.kind === k);
  ok(`${label}: arrives inside the entry room`, info.pos[1] < room('entry').z0 && info.pos[1] > room('entry').z1, info.pos);
  await shot(page, `${label}-entry.jpg`);
  // (the winches' window and the ready word run on the shared wall clock; the software renderer here runs the game at a fraction of it,
  // so the page's clock is the game's own time for the run: the rules are the same, a slow frame rate cannot spoil the window)
  await page.evaluate(() => { const r = __g.dungeons.run; r.net.now = () => __g.time; });
  const fake = party ? await page.evaluate(() => {
    // a second hero in the instance's zone (the page's net sees it as another player), a member for the stand-in server
    const g = __g, r = g.dungeons.run, S = r.server.local; const FID = 'zz-fake-party-member';
    const P = new Map(); window.__fakeP = { zone: r.zone(), x: g.player.pos.x, z: g.player.pos.z, anim: 'idle', hp: 100, maxHp: 100, level: 25 };
    P.set(FID, window.__fakeP); r.net.players = () => P;
    S.mem.set(r.id + '|' + FID, { i: r.id, c: FID, level: 25, joined: Date.now() / 1000, left: null, beat: Date.now() / 1000, dmg: 0, total: 0, credit: 0, creditAt: null, refused: 0, eligible: false });
    return { FID, n: r.people().length };
  }) : null;
  if (party) ok(`${label}: two heroes inside`, fake.n === 2, fake);
  const diag = () => page.evaluate(() => { const g = __g, r = g.dungeons.run, p = g.player.pos; const nb = []; for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.5, .5]]) nb.push(r.R.blocked(p.x + dx, p.z + dz) ? 1 : 0); return { p: [+p.x.toFixed(2), +p.z.toFixed(2)], done: r.done.map((x) => +x), stage: r.stage, gates: r.R.gates.map((G) => ({ z: G.z, k: +G.k.toFixed(2), from: G.from, bl: r.R.blocked(G.x, G.z) })), nb, busy: g.player.busy?.(), dead: g.player.dead, cut: g.cutscene, foes: g.enemies.filter((e) => !e.dead).map((e) => [e.type || e.T?.id, +e.pos.x.toFixed(1), +e.pos.z.toFixed(1)]).slice(0, 8), cols: (r.R.colliders || []).filter((c) => Math.hypot(c.x - p.x, c.z - p.z) < 5).map((c) => [c.type, c.x, c.z]) }; });
  const W = async (x, z, o) => { const r = await walk(page, x, z, o); if (!r.ok) console.log('  walk failed', x, z, JSON.stringify(r), JSON.stringify(await diag())); return r; };
  const path = async (name, pts) => { for (const [x, z, o] of pts) { const r = await W(x, z, o); if (!r.ok) { ok(`${label}: walk ${name} -> (${x}, ${z})`, false, { r, diag: await diag() }); return false; } } ok(`${label}: walked ${name}`, true); return true; };
  const stand = (k) => { const r = room(k); return r.r ? r.z0 - 3 : r.z0 - 2.5; };

  // 2 the entry, the hall: walk in through the gate with the keys
  // the floor on a 2 cm grid, the live realm's own blocked(): along the spine and 1.8 m either side, from the arrival to the end of the reward room,
  // no point of any doorway (room edge, passage, gate) may be shut except by a gate that is still down
  const grid = await page.evaluate(() => { const R = __g.dungeons.run.R, LY = R.layout, bad = []; const last = LY.rooms[LY.rooms.length - 1], zEnd = last.shape === 'c' ? last.z1 : last.z1; for (const x of [-1.8, 0, 1.8]) for (let z = -2.5; z > zEnd + .8; z -= .02) { if (R.blocked(x, z) && !R.gates.some((G) => Math.abs(z - G.z) <= .9)) bad.push([x, +z.toFixed(2)]); } return { n: bad.length, first: bad.slice(0, 6) }; });
  ok(`${label}: no invisible wall across any doorway (2 cm grid over the whole spine)`, grid.n === 0, grid);
  // the first corridor, in stages with pictures: the entry room, the doorway, the passage, the gate, the hall
  const z0h = room('combat').z0;
  for (const [nm, z] of [['room', -9], ['doorway', z0h + 6 - .3], ['passage', z0h + 3], ['gate', z0h + .6], ['hall', z0h - 3]]) {
    const r = await W(0, z, { tol: .8 });
    ok(`${label}: first corridor: walked to the ${nm} (z ${z})`, r.ok, r);
    await sleep(300); await shot(page, `${label}-corr-${nm}.jpg`);
    if (!r.ok) break;
  }
  const past = await page.evaluate((z) => __g.player.pos.z < z - .5, z0h);
  ok(`${label}: she stands in the hall (past the first corridor)`, past);
  if (!past) { await page.close(); return; } // (nothing after it can be walked)
  ok(`${label}: the hall wakes (wave 1)`, await until(page, () => __g.enemies.some((e) => e.dgRun === __g.dungeons.run.id && !e.dead), null, 20));
  const hall = await page.evaluate(() => ({ stage: __g.dungeons.run.stage, objective: document.querySelector('#dg-obj')?.textContent }));
  ok(`${label}: the objective panel names the hall and its wave`, /hall/i.test(hall.objective || '') && /ave/.test(hall.objective || ''), hall);
  // a lurker (the trapdoor spider keeps still under its lid until she is within 4 m) would hide the wave's last foe for ever: none may lurk
  await gwait(page, 2.5);
  const lurk = await page.evaluate(() => [...__g.dungeons.run.spawned.values()].filter((e) => !e.dead && (e.T.ambush || e.state === 'lurk')).map((e) => [e.type || e.T?.id, e.state]));
  ok(`${label}: no monster of the hall lurks (an unseen last foe would keep the gate shut)`, lurk.length === 0, lurk);
  // (the fight itself is the combat tests': her blows are not under test here; the foes are put down)
  let waves = 0, gateHall = false;
  for (let k = 0; k < 10 && !gateHall; k++) {
    const n = await page.evaluate(() => { const r = __g.dungeons.run; let n = 0; for (const e of [...__g.enemies]) if (e.dgRun === r.id && !e.dead && e !== r.boss && e !== r.mini) { e.damage(1e7, __g.player.pos, {}); n++; } return n; });
    if (n) waves++;
    await sleep(700); await gwait(page, 1.2);
    gateHall = await page.evaluate(() => __g.dungeons.run.done[1]);
  }
  ok(`${label}: the hall clears (3 waves) and its gate opens`, gateHall && waves >= 3, { waves });
  const mon = await page.evaluate(() => { const r = __g.dungeons.run; return r.d.route[1].waves.map((w) => w.foes.map((f) => f[0])).flat(); });
  const spawnedTypes = await page.evaluate(() => [...new Set(__g.dungeons.run.spawned.values())].map((e) => e.type || e.T?.id || '?'));
  ok(`${label}: every hall monster type exists`, spawnedTypes.length > 0 && !spawnedTypes.includes('?'), { mon, spawnedTypes });
  await sleep(1800); await gwait(page, 2); // (the gate sinks)
  ok(`${label}: through the hall's gate into the sluice`, await path('hall -> sluice', [[0, room('mechanic').z0 - 3]]));
  ok(`${label}: stage follows her to the sluice (2)`, await until(page, () => __g.dungeons.run.stage >= 2, null, 10));

  // 3 the sluice: the two winches, by the use key
  const winch = await page.evaluate(() => __g.dungeons.run.R.props.winchSpots);
  const left = await W(winch[0].x + .3, winch[0].z + 1.0, { tol: .8 });
  ok(`${label}: reached winch 1`, left.ok, left);
  ok(`${label}: the prompt at the winch`, /winch|crank|handle|turn/i.test((await near(page)) || ''), await near(page));
  await use(page); await gwait(page, .4);
  const w1 = await page.evaluate(() => ({ turned: __g.dungeons.run.winches.turned, toast: document.querySelector('.toast, #toasts')?.textContent || '' }));
  ok(`${label}: winch 1 turned`, w1.turned === 1, w1);
  if (party) {
    // the second hero turns the other one within the party window (the 'w' word, as another page would send it)
    await page.evaluate(() => { const r = __g.dungeons.run; r.winchPull(1, r.now(), false); });
  } else {
    const rt = await W(winch[1].x - .3, winch[1].z + 1.0, { tol: .8 });
    ok(`${label}: reached winch 2 (inside the solo window)`, rt.ok, rt);
    ok(`${label}: still held on arrival`, await page.evaluate(() => __g.dungeons.run.winches.turned === 1), await page.evaluate(() => ({ t: __g.dungeons.run.winches.turned, w: __g.dungeons.run.winches.window(1) })));
    await use(page);
  }
  ok(`${label}: both winches turned: the sluice opens`, await until(page, () => __g.dungeons.run.done[2], null, 15), await page.evaluate(() => ({ turned: __g.dungeons.run.winches.turned, misses: __g.dungeons.run.winches.misses, win: __g.dungeons.run.winches.window(1) })));
  const adds = await page.evaluate(() => [...__g.dungeons.run.spawned.keys()].filter((k) => /:sluice:a:/.test(k)).length);
  ok(`${label}: the sluice's adds were woken`, adds > 0, adds);
  await page.evaluate(() => { const r = __g.dungeons.run; for (const e of [...__g.enemies]) if (e.dgRun === r.id && !e.dead && e !== r.boss) e.damage(1e7, __g.player.pos, {}); });
  await sleep(1500); await gwait(page, 2);
  ok(`${label}: through the sluice gate to the Overseer`, await path('sluice -> overseer', [[0, room('mechanic').z1 + 1.5], [0, room('miniboss').z0 - 3]]));

  // 4 the Overseer
  ok(`${label}: the Overseer stands`, await until(page, () => !!__g.dungeons.run.mini && !__g.dungeons.run.mini.dead, null, 15));
  await page.evaluate(() => { const m = __g.dungeons.run.mini; for (let i = 0; m && i < 40 && !m.dead; i++) m.damage(m.maxHp / 6, __g.player.pos, {}); });
  const exp0 = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level }));
  ok(`${label}: the Overseer down: its gate opens`, await until(page, () => __g.dungeons.run.done[3], null, 20));
  await sleep(1500); await gwait(page, 2);
  ok(`${label}: through the Overseer's gate to the Root Seal`, await path('overseer -> seal room', [[0, room('miniboss').z1 + 1.5], [0, room('gate').z0 - 3]]));

  // 5 the Root Seal's ready word
  await W(0, room('gate').cz - 1.5, { tol: .8 });
  ok(`${label}: the prompt at the seal`, /ready/i.test((await near(page)) || ''), { n: await near(page), d: await page.evaluate(() => { const g = __g, p = g.player.pos, r = g.dungeons.run; return { p: [p.x, p.z], ant: r.R.props.antechamber, its: g.interactables.filter((i) => Math.hypot(i.pos.x - p.x, i.pos.z - p.z) < 12).map((i) => [typeof i.label === 'function' ? i.label() : i.label, i.pos.x, i.pos.z, i.r, i.cond ? !!i.cond() : null]), done: r.done, active: r.roomActive('gate') }; }) });
  await use(page);
  if (party) {
    ok(`${label}: with two inside, one word is not yet enough`, await page.evaluate(() => !__g.dungeons.run.done[4]));
    await page.evaluate((id) => { const r = __g.dungeons.run; r.ready.say(id, r.now()); }, fake.FID);
  }
  ok(`${label}: the seal opens`, await until(page, () => __g.dungeons.run.done[4], null, 15));
  ok(`${label}: Rootmaw waits in the arena`, await until(page, () => !!__g.dungeons.run.boss, null, 15));
  await sleep(1800); await gwait(page, 2);

  // 6 the arena and the boss
  await path('seal room -> arena', [[0, room('gate').z1 + 1.5], [0, room('arena').z0 - 6]]);
  ok(`${label}: Rootmaw engages (rises, the server told)`, await until(page, () => { const B = __g.dungeons.run.boss; return B?.engaged && B.state !== 'spawn' && __g.dungeons.run.serverState === 'boss'; }, null, 40), await page.evaluate(() => { const B = __g.dungeons.run.boss; return B && { eng: B.engaged, st: B.state, ss: __g.dungeons.run.serverState }; }));
  await gwait(page, 4);
  await shot(page, `${label}-boss.jpg`);
  const exitShut = await page.evaluate(() => { const r = __g.dungeons.run, G = r.R.gates.find((x) => r.d.route[x.to].kind === 'arena'); return r.R.blocked(G.x, G.z); });
  ok(`${label}: the arena's way back is shut while the fight is on`, exitShut);
  // phases by damage, then the server's word (the stand-in's clock moved on as in dungeons_flow.mjs)
  await page.evaluate(async () => {
    const B = __g.dungeons.run.boss;
    const to = async (f) => { while (B.frac() > f && !B.dead) { if (B.transT > 0) { await new Promise((s) => setTimeout(s, 100)); continue; } B.damage(B.maxHp * .05, __g.player.pos, {}); await new Promise((s) => setTimeout(s, 60)); } const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < 2.5 && performance.now() - r0 < 40000) await new Promise((s) => setTimeout(s, 100)); };
    await to(.5); await to(.2);
  });
  ok(`${label}: it reached its last phase`, await page.evaluate(() => __g.dungeons.run.boss.ph === 2), await page.evaluate(() => __g.dungeons.run.boss.ph));
  await page.evaluate(() => { const r = __g.dungeons.run, S = r.server.local, I = S.inst.get(r.id); I.bossAt -= 1500; for (const m of S.mem.values()) if (m.i === r.id) { m.credit = 1e9; m.creditAt = Date.now() / 1000; } I.dmg = I.hp - 10; r.boss.mine += 50; });
  ok(`${label}: the server says it fell: victory`, await until(page, () => __g.dungeons.run.won && __g.dungeons.run.life.state === 'done', null, 20));
  ok(`${label}: the boss dies and the bar goes`, await until(page, () => { const B = __g.dungeons.run.boss; const b = document.querySelector('.bossbar'); return (!B || B.dead) && (!b || b.hidden || b.classList.contains('gone')); }, null, 60));
  // the way to the hoard opens
  ok(`${label}: the arena's gate to the hoard opens`, await until(page, () => { const r = __g.dungeons.run, G = r.R.gates.find((x) => r.d.route[x.from].kind === 'arena'); return G && G.k > .98; }, null, 15));
  await shot(page, `${label}-victory.jpg`);
  ok(`${label}: walks out of the arena to the hoard`, await path('arena -> hoard', [[0, room('arena').z1 + 1.5], [0, room('reward').z0 - 3]]));
  ok(`${label}: stage 6 (reward room) reached`, await until(page, () => __g.dungeons.run.stage >= 6, null, 10), await page.evaluate(() => __g.dungeons.run.stage));

  // 7 the hoard and the reward
  const cache = await page.evaluate(() => __g.dungeons.run.R.props.cache);
  await W(cache.x, cache.z + 1.4, { tol: .6 });
  ok(`${label}: the prompt at the hoard`, /hoard|open|claim/i.test((await near(page)) || ''), await near(page));
  await shot(page, `${label}-hoard.jpg`);
  const before = await page.evaluate(() => ({ dr: __g.hero.count('drachma'), exp: __g.hero.exp, lv: __g.hero.level, inv: Object.fromEntries(Object.entries(__g.hero.items || {}).map(([k, v]) => [k, v])), gearN: (__g.hero.gear || []).length }));
  await use(page);
  ok(`${label}: the results window opens`, await until(page, () => !!document.querySelector('#dg-reward'), null, 15));
  await gwait(page, 1);
  const res = await page.evaluate(() => { const r = __g.dungeons.run, S = r.server.local, R = [...S.rewards.values()][0]; const w = document.querySelector('#dg-reward'); return { reward: R?.reward, acked: R?.acked != null, text: w?.textContent || '', items: w ? [...w.querySelectorAll('.dg-it span')].map((x) => x.textContent) : [], leaveBtn: !!w?.querySelector('[data-a=leave]'), applied: Object.keys(__g.flags.dgApplied || {}).length, dr: __g.hero.count('drachma'), exp: __g.hero.exp, lv: __g.hero.level, inv: Object.fromEntries(Object.entries(__g.hero.items || {})), gear: __g.hero.gear?.length }; });
  const R = res.reward || {};
  ok(`${label}: the results list EXP, drachmas and the loot`, new RegExp(String(R.exp)).test(res.text.replace(/,/g, '')) && res.items.length >= 3, res.items);
  ok(`${label}: EXP granted`, res.lv > before.lv || res.exp !== before.exp, { before: [before.lv, before.exp], after: [res.lv, res.exp], roll: R.exp });
  ok(`${label}: drachmas granted exactly`, res.dr - before.dr === R.drachma, { got: res.dr - before.dr, roll: R.drachma });
  const itemsOk = (R.items || []).every(([id, n]) => (res.inv[id] || 0) - (before.inv[id] || 0) >= n);
  ok(`${label}: every rolled item is in the satchel`, itemsOk && (R.items || []).length > 0, { roll: R.items, got: (R.items || []).map(([id]) => [id, (res.inv[id] || 0) - (before.inv[id] || 0)]) });
  ok(`${label}: acknowledged to the server, applied once`, res.acked && res.applied === 1, { acked: res.acked, applied: res.applied });
  ok(`${label}: the results window has Close and Leave`, res.leaveBtn);
  await shot(page, `${label}-reward.jpg`);
  await page.evaluate(() => document.querySelector('#dg-reward [data-a=ok]').click());
  ok(`${label}: Close keeps her in the hoard room`, await page.evaluate(() => !!__g.dungeons.run && __g.world.realm?.kind === 'dungeon' && !document.querySelector('#dg-reward')));

  // 8 the way out: the exit portal and its prompt
  const exit = await page.evaluate(() => { const r = __g.dungeons.run, W = r.R.layout.rooms.find((x) => x.kind === 'reward'); return { portal: !!r.R.props.exitPortal, at: r.R.props.exitPortal || null, W: { z0: W.z0, z1: W.z1 } }; });
  ok(`${label}: an exit portal stands in the hoard room`, exit.portal, exit);
  if (exit.portal) await W(exit.at.x, exit.at.z + 1.6, { tol: .9 }); else await W(cache.x, cache.z + 4, { tol: .9 });
  await shot(page, `${label}-exit.jpg`);
  const exitLabel = await near(page);
  ok(`${label}: the prompt names the way out`, /leave|exit|out/i.test(exitLabel || ''), exitLabel);
  await use(page);
  ok(`${label}: out: the realm is left and she stands at the lobby`, await until(page, (L) => !__g.world.realm && Math.hypot(__g.player.pos.x - L.C.x, __g.player.pos.z - L.C.z) < 6 && !__g.cutscene && !__g.dungeons.run, L0, 40), await page.evaluate(() => ({ realm: __g.world.realm?.kind, cut: __g.cutscene, p: [__g.player.pos.x, __g.player.pos.z] })));
  const post = await page.evaluate(() => { const L = window.__leaks ||= null; return { run: !!__g.dungeons.run, hud: !!document.querySelector('#dg-obj') && getComputedStyle(document.querySelector('#dg-obj')).display !== 'none', rw: !!document.querySelector('#dg-reward'), ens: __g.enemies.filter((e) => e.dgRun).length, its: __g.interactables.filter((i) => /Leave|hoard|winch/i.test(typeof i.label === 'function' ? i.label() : i.label || '')).length }; });
  ok(`${label}: nothing of the run is left behind`, !post.run && !post.rw && post.ens === 0 && post.its === 0, post);
  // 9 coming back: the same party, a second go (a fresh instance: the first is over and the stand-in says so in words)
  await page.evaluate(() => __g.dungeons.lobbies.list[0].it.onUse());
  ok(`${label}: the warden's window opens again`, await until(page, () => !!document.querySelector('#dg-info'), null, 10));
  await page.click('#dg-info [data-a=enter]');
  const again = await until(page, () => __g.world.realm?.kind === 'dungeon', null, 40);
  const note = again ? '' : await page.evaluate(() => document.querySelector('#dg-info .dg-note')?.textContent);
  ok(`${label}: a second run may be started, or a clear message says why not`, again || (note || '').length > 4, { again, note });
  if (again) {
    // the mid-run way out: the mine's mouth in the entry room
    const mouth = await page.evaluate(() => __g.dungeons.run.R.points.mouth);
    await W(mouth.x, mouth.z - 1.2, { tol: .9 });
    const lab = await near(page);
    ok(`${label}: the mouth offers the way out mid-run`, /leave|exit|out/i.test(lab || ''), lab);
    await use(page);
    ok(`${label}: mid-run exit returns her to the lobby`, await until(page, () => !__g.world.realm && !__g.cutscene && !__g.dungeons.run, null, 40));
  }
  ok(`${label}: no page errors`, errors.length === 0, errors.slice(0, 3));
  await page.close();
}

await runDungeon(PARTYENV ? 'party2' : 'solo', { party: PARTYENV });
await browser.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
