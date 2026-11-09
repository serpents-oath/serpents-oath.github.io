// PARTY DUNGEONS in the game (online dev start, ?mode=online&play=1: no sign-in, the page's stand-in server, server.js):
// the lobby by Stymphalos (its NPC, the circle, the map mark), the NPC's window and its refusals, a solo run of dungeon 1
// end to end (the hall's waves, the sluice's winches alone, the Overseer, the ready check, Rootmaw: its emergence, phases,
// telegraphs, the server's hold at 1 HP, its death; the reward once, a second claim pays nothing), the way out, a wipe
// (the boss whole again), repeated runs without leaks, ?nodungeons, and the campaign without any of it.
//   PORT=9661 node tests/dungeons_flow.mjs
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const http = await import('node:http'), fs = await import('node:fs/promises'), path = await import('node:path'), url = await import('node:url');
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9661);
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
const open = async (q) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { if (/\[dungeons\]|dungeons /.test(m.text()) && !/server dungeon_|pending/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(800);
  return page;
};
// the game's own clock: wait for g.time to move on by secs (with a long real limit)
const gwait = (page, secs, real = 240) => page.evaluate(async ([secs, real]) => { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < secs && performance.now() - r0 < real * 1000) await new Promise((s) => setTimeout(s, 100)); return __g.time - t0; }, [secs, real]);
const SLOW = +(process.env.SLOW || 1); // (a loaded machine renders a few frames a second: SLOW=5 stretches every real-time limit)
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000 * SLOW, polling: 200 }); return true; } catch { return false; } };
const SHOTS = process.env.SHOTS || null; // (pictures only when asked: the disk is small)
const shot = async (page, name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 70 }); };

// ------------------------------------------------------------------ online, level 25
const page = await open('&mode=online&lvl=25');
await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
ok('installed online (g.dungeons)', await page.evaluate(() => !!__g.dungeons && Array.isArray(__g.dungeons.lobbies.list)));
// 1 the lobby
const lob = await page.evaluate(async () => {
  const g = __g, { PLACES } = await import('/js/terrain.js'), P = PLACES.stymphalos;
  await g.teleport(P.x + 30, P.z + 30);
  return { x: P.x, z: P.z };
});
ok('the lobby is placed near Stymphalos and its NPC built', await until(page, () => !!__g.dungeons.lobbies.list[0]?.rig, null, 30));
const L0 = await page.evaluate((P) => {
  const g = __g, L = g.dungeons.lobbies.list[0], C = g.dungeons.lobbies.circleOf(L);
  return { at: L.at, C, d: Math.hypot(L.at.x - P.x, L.at.z - P.z), pin: !!g.mapPins?.get('dg_rootbound'), it: g.interactables.includes(L.it), dry: (g.world.depthAt?.(C.x, C.z) || 0) < .05, slope: Math.abs(g.world.ground(C.x, C.z) - g.world.ground(L.at.x, L.at.z)) };
}, lob);
ok('lobby: 60-75 m from the village, on dry ground', L0.d > 55 && L0.d < 80 && L0.dry, L0);
ok('lobby: a map mark and a "talk" interaction', L0.pin && L0.it);
ok('lobby: only the built dungeons are placed (the sealed ones not)', await page.evaluate(async () => { const { DUNGEONS } = await import('/js/online/dungeons/data.js'); const L = __g.dungeons.lobbies.list; return L.length === DUNGEONS.filter((d) => d.built).length && L.every((x) => x.d.built) && L[0].d.id === 'rootbound'; }));
// 2 the window, and its refusal outside the circle
await page.evaluate(async (C) => { await __g.teleport(C.x + 30, C.z); }, L0.C);
await page.evaluate(() => __g.dungeons.lobbies.list[0].it.onUse());
ok('the NPC\'s window opens', await until(page, () => !!document.querySelector('#dg-info'), null, 5));
const win = await page.evaluate(() => { const w = document.querySelector('#dg-info'); return { text: w.textContent, btn: w.querySelector('[data-a=enter]')?.textContent, others: w.querySelectorAll('.dg-others > div').length }; });
ok('window: the dungeon, its levels, its boss, the four others', /Levels 20-30/.test(win.text) && /Rootmaw/.test(win.text) && win.others === 4, win.btn);
await shot(page, 'dg-window.jpg');
await page.click('#dg-info [data-a=enter]');
ok('window: outside the circle, a refusal in words', await until(page, () => /circle/i.test(document.querySelector('#dg-info .dg-note')?.textContent || ''), null, 5), await page.evaluate(() => document.querySelector('#dg-info .dg-note')?.textContent));
// 3 in: from the circle
await page.evaluate(async (C) => { await __g.teleport(C.x, C.z); }, L0.C);
await sleep(1500);
await shot(page, 'dg-lobby.jpg');
const base = await page.evaluate(() => ({ its: __g.interactables.length, kids: __g.scene.children.length }));
await page.click('#dg-info [data-a=enter]');
ok('in the circle: the run starts (the realm is the dungeon)', await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene, null, 30));
const in1 = await page.evaluate(() => { const r = __g.dungeons.run; return { id: r?.id, mode: r?.server.mode, life: r?.life.state, zone: r?.zone(), hud: !!document.querySelector('#dg-obj') }; });
ok('run: Created -> Entered (stand-in server, local mode), its own zone', in1.life === 'run' && in1.mode === 'local' && /^r\.dg-/.test(in1.zone), in1);
ok('run: the objective panel shows', await until(page, () => !!document.querySelector('#dg-obj')?.textContent, null, 5));
await shot(page, 'dg-entry.jpg');

// walk the route: put her in each room in turn (as the passages would), do its goal
const toRoom = (i) => page.evaluate(async (i) => { const r = __g.dungeons.run, s = r.spotOf(i); await __g.teleport(s.x, s.z - 2); }, i);
const killAll = () => page.evaluate(() => { const r = __g.dungeons.run; let n = 0; for (const e of [...__g.enemies]) if (e.dgRun === r.id && !e.dead && e !== r.boss && e !== r.mini) { e.damage(1e7, __g.player.pos, {}); n++; } return n; });
await toRoom(1);
ok('the hall wakes: its first wave', await until(page, () => __g.enemies.some((e) => e.dgRun === __g.dungeons.run.id && !e.dead), null, 15));
let waves = 0;
for (let k = 0; k < 8; k++) { const n = await killAll(); if (n) waves++; await sleep(900); await gwait(page, .9); if (await page.evaluate(() => __g.dungeons.run.done[1])) break; }
ok('the hall: every wave down, its gate opens', await page.evaluate(() => __g.dungeons.run.done[1]), { waves });
ok('the hall had more than one wave', waves >= 2, waves);
// the sluice, alone: one winch, then the other within the solo window
await toRoom(2); await sleep(600);
const w = await page.evaluate(async () => {
  const r = __g.dungeons.run, W = r.winches, Ws = r.R.props.winchSpots;
  await __g.teleport(Ws[0].x, Ws[0].z); r.winchPull(0, r.now(), true); const held = W.turned;
  const win = W.window(1);
  await new Promise((s) => setTimeout(s, 1500));
  await __g.teleport(Ws[1].x, Ws[1].z); r.winchPull(1, r.now(), true);
  return { held, win, open: W.open, done: r.done[2] };
});
ok('the sluice alone: a solo window, both turned in time: open', w.held === 1 && w.open && w.done, w);
// the Overseer
await toRoom(3);
ok('the Overseer stands in its room', await until(page, () => !!__g.dungeons.run.mini && !__g.dungeons.run.mini.dead, null, 10));
await page.evaluate(() => { const m = __g.dungeons.run.mini; for (let i = 0; i < 30 && !m.dead; i++) m.damage(m.maxHp / 6, __g.player.pos, {}); });
ok('the Overseer down: its gate opens', await until(page, () => __g.dungeons.run.done[3], null, 15));
await killAll();
// the ready check at the Root Seal
await toRoom(4); await sleep(500);
await page.evaluate(() => { const r = __g.dungeons.run; r.ready.say(r.me(), r.now()); });
ok('the ready check alone: her word opens the seal', await until(page, () => __g.dungeons.run.done[4], null, 10));
ok('the boss waits in the arena', await until(page, () => !!__g.dungeons.run.boss, null, 10));
// 4 the boss
await toRoom(5); await page.evaluate(async () => { const A = __g.dungeons.run.R.props.arena; await __g.teleport(A.x, A.z + 6); });
ok('Rootmaw: it rises when she steps in (spawn -> fight), the server is told', await until(page, () => { const B = __g.dungeons.run.boss; return B?.engaged && B.state !== 'spawn' && __g.dungeons.run.serverState === 'boss'; }, null, 15));
ok('the boss bar shows (HP + phase ticks)', await until(page, () => !!document.querySelector('.bossbar') && document.querySelectorAll('.bossbar .dg-tick').length >= 2, null, 5));
const lock = await page.evaluate(() => { const r = __g.dungeons.run, A = r.R.props.arena, G = r.R.gates.find((x) => r.d.route[x.to].kind === 'arena'); return { out: r.R.blocked(G.x, G.z), lockOn: !!(r.boss?.engaged), G: G && { z: G.z, from: G.from }, pz: __g.player.pos.z, A: { z: A.z, r: A.r } }; });
ok('the arena\'s exit is shut during the fight', lock.out, lock);
// telegraphs: record what it shows and when its blows land
await page.evaluate(() => {
  const g = __g, r = g.dungeons.run, log = (window.__tl = []);
  for (const k of ['circle', 'cone', 'lane']) { const f = g.proj[k].bind(g.proj); g.proj[k] = (...a) => { log.push({ k: 'tele', s: k, t: performance.now() }); return f(...a); }; }
  const h = r.ctx.hit; r.ctx.hit = (S) => { log.push({ k: 'hit', s: S.s, t: performance.now() }); return h(S); };
  const B = r.boss, land = B.land.bind(B); B.land = () => { const P = B.part; log.push({ k: 'land', key: P?.key, t: P?.t, wind: P?.wind }); return land(); };
});
const samp = []; for (let i = 0; i < 16; i++) { await gwait(page, 1); samp.push(await page.evaluate(() => { const B = __g.dungeons.run.boss, p = __g.player.pos; return B ? `${B.state}/${B.anim.act}/${B.part?.key || '-'}/g${B.gap.toFixed(1)}/d${Math.hypot(B.pos.x - p.x, B.pos.z - p.z).toFixed(1)}` : 'none'; })); }
await shot(page, 'dg-boss.jpg');
const tl = await page.evaluate(() => window.__tl);
const hits = tl.filter((x) => x.k === 'hit'), teles = tl.filter((x) => x.k === 'tele');
const lands = tl.filter((x) => x.k === 'land'), leads = lands.map((x) => x.t);
ok('it fights: telegraphs drawn and blows landed', teles.length >= 3 && hits.length >= 2, { teles: teles.length, hits: hits.length, samp });
ok('every blow landed after a wind-up of at least MIN_WIND (0.8 s) with its telegraph shown', lands.length > 0 && leads.every((s) => s >= .8 - 1e-6), lands.map((x) => `${x.key} ${x.t.toFixed(2)}`));
// phases: its HP down past 55%, then 22% (the phase comes from the HP on every page)
const ph = await page.evaluate(async () => {
  const r = __g.dungeons.run, B = r.boss, out = []; window.__disc = []; const D0 = __g.ui.discover; __g.ui.discover = (a, b) => { window.__disc.push(JSON.stringify([a, b])); return D0.call(__g.ui, a, b); };
  const to = async (f) => { while (B.frac() > f && !B.dead) { if (B.transT > 0) { await new Promise((s) => setTimeout(s, 100)); continue; } B.damage(B.maxHp * .04, __g.player.pos, {}); await new Promise((s) => setTimeout(s, 60)); } { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < .7 && performance.now() - r0 < 60000) await new Promise((s) => setTimeout(s, 100)); } out.push({ ph: B.ph, banner: (window.__disc || []).slice(-1)[0] || '', trans: B.transT > 0 || B.state === 'trans' }); };
  await to(.54); { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < 3 && performance.now() - r0 < 120000) await new Promise((s) => setTimeout(s, 100)); } await to(.21);
  return out;
});
ok('phase 2 at 55% (a banner, a pause)', ph[0]?.ph === 1 && /shell|charge/i.test(ph[0].banner), ph[0]);
ok('phase 3 at 22%: enraged', ph[1]?.ph === 2 && /enraged/i.test(ph[1].banner), ph[1]);
await gwait(page, 3);
ok('a phase change calls its adds', await page.evaluate(() => __g.enemies.some((e) => String(e.netId || '').includes(':add:'))));
// the server holds it at 1 until its tally is whole
const held = await page.evaluate(async () => { const B = __g.dungeons.run.boss; for (let i = 0; i < 40; i++) { B.transT = 0; B.damage(B.maxHp * .05, __g.player.pos, {}); } await new Promise((s) => setTimeout(s, 400)); return { hp: B.hp, dead: B.dead, dying: B.dyingT }; });
ok('the page cannot kill it: held at 1 HP until the server says so', held.hp >= 1 && !held.dead && held.dying < 0, held);
// // the boss's HP is the SOLO one (docs/dungeons/boss_hp_scaling.md): the instance row, the page's boss, and the Overseer's scaled HP
const hpInfo = await page.evaluate(async () => { const R = await import('/js/online/dungeons/rules.js'), r = __g.dungeons.run, I = r.server.local.inst.get(r.id); return { row: I.hp, full: I.full, d: r.d.hp, solo: r.d.hpSolo, want: R.bossHpFor(r.d, 1), max: r.boss.maxHp, mini: r.mini?.maxHp, wantMini: Math.round(r.d.miniHp * R.hpFactor(r.d, 1)), minS: R.minKillS(r.d, 1), left: r.hpLeft }; });
ok('solo: the instance\'s boss HP = hp x hpSolo (the stand-in\'s row), the page\'s Rootmaw has exactly that', hpInfo.row === hpInfo.want && hpInfo.max === hpInfo.want && hpInfo.want === Math.round(hpInfo.d * hpInfo.solo) && hpInfo.full === hpInfo.d && hpInfo.left <= hpInfo.row, hpInfo);
ok('solo: the Overseer\'s HP was scaled the same way', hpInfo.mini === hpInfo.wantMini && hpInfo.mini < 20000, hpInfo);
// (the stand-in's clock: the honest solo floor is minKillS (about a minute); the fight as if that long plus 5 s: its allowance full: the next report completes it)
await page.evaluate((minS) => { const r = __g.dungeons.run, S = r.server.local, I = S.inst.get(r.id); I.bossAt -= minS + 5; for (const m of S.mem.values()) if (m.i === r.id) { m.credit = 1e9; m.creditAt = Date.now() / 1000; } I.dmg = I.hp - 10; r.boss.mine += 50; }, hpInfo.minS);
ok('the server\'s word: Complete, the boss dies (its death animation, then gone)', await until(page, () => __g.dungeons.run.won && __g.dungeons.run.life.state === 'done', null, 10));
ok('its death plays out', await until(page, () => { const B = __g.dungeons.run.boss; return !B || B.dead; }, null, 45), await page.evaluate(() => { const B = __g.dungeons.run.boss; return B && { st: B.state, dy: B.dyingT, dead: B.dead, hp: B.hp }; }));
ok('the boss bar goes', await until(page, () => { const b = document.querySelector('.bossbar'); return !b || b.hidden || b.classList.contains('gone'); }, null, 5), await page.evaluate(() => { const b = document.querySelector('.bossbar'); return b && { hidden: b.hidden, cls: b.className, disp: getComputedStyle(b).display }; }));
// 5 the reward, once
await toRoom(6);
const before = await page.evaluate(() => ({ dr: __g.hero.count('drachma'), relic: __g.hero.items?.relic ?? __g.hero.count?.('relic') ?? null, exp: __g.hero.exp, lv: __g.hero.level }));
await page.evaluate(() => __g.dungeons.run.claim());
ok('the reward screen', await until(page, () => !!document.querySelector('#dg-reward'), null, 10));
await shot(page, 'dg-reward.jpg');
const after = await page.evaluate(() => ({ dr: __g.hero.count('drachma'), roll: [...__g.dungeons.run.server.local.rewards.values()][0]?.reward, relic: __g.hero.items?.relic ?? __g.hero.count?.('relic') ?? null, exp: __g.hero.exp, lv: __g.hero.level, applied: Object.keys(__g.flags.dgApplied || {}).length, R: __g.dungeons.run.server.local.rewards.size, acked: [...__g.dungeons.run.server.local.rewards.values()][0]?.acked != null }));
ok('reward: in her satchel (EXP up), acknowledged to the server', (after.exp !== before.exp || after.lv > before.lv) && after.applied === 1 && after.acked, { before, after });
await page.evaluate(async () => { const r = __g.dungeons.run; r.claimed = null; await r.claim(); });
await sleep(500);
const again = await page.evaluate(() => ({ relic: __g.hero.items?.relic ?? __g.hero.count?.('relic') ?? null, exp: __g.hero.exp, lv: __g.hero.level, R: __g.dungeons.run.server.local.rewards.size, again: /already|again/i.test(document.querySelector('#dg-reward')?.textContent || '') }));
ok('reward: the drachmas paid are the server\'s roll exactly (no online x1.5 on top)', after.dr - before.dr === after.roll?.drachma, { got: after.dr - before.dr, roll: after.roll?.drachma });
ok('reward: the relics of the roll (the loot table: maybe none)', after.relic - before.relic === (after.roll?.items?.find((x) => x[0] === 'relic')?.[1] || 0), { before: before.relic, after: after.relic });
ok('reward: a second claim pays nothing more (same roll, already applied)', again.exp === after.exp && again.lv === after.lv && again.relic === after.relic && again.R === 1, again);
// a crash between the roll and the satchel: dungeon_pending, never twice
const pend = await page.evaluate(async () => { const { applyReward } = await import('/js/online/dungeons/instance.js'), r = __g.dungeons.run, R = [...r.server.local.rewards.values()][0]; const e0 = __g.hero.exp; await applyReward(__g, r.server, r.id, R.reward); return { same: __g.hero.exp === e0 }; });
ok('reward: applying it again (a pending replay) gives nothing twice', pend.same);
// 6 out
await page.evaluate(() => { window.__its = [...__g.dungeons.run.its]; __g.dungeons.run.leave(); });
ok('out: back at the lobby, the realm gone (Cleanup)', await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 20));
const out1 = await page.evaluate((C) => { const g = __g, M = g.dungeons.LEAKS; window.__its0 = new Set(g.interactables); window.__kids0 = new Set(g.scene.children); return { left: window.__its.filter((it) => g.interactables.includes(it)).length, n: window.__its.length, lobbyIt: g.interactables.includes(g.dungeons.lobbies.list[0].it), open: M.open, runs: M.runs, foes: g.enemies.filter((e) => String(e.netId || '').startsWith('dg:')).length, its: g.interactables.length, kids: g.scene.children.length, near: Math.hypot(g.player.pos.x - C.x, g.player.pos.z - C.z) }; }, L0.C);
ok('cleanup: no run open, no dungeon monster, none of its interactions left (the NPC\'s stays)', out1.open === 0 && out1.foes === 0 && out1.n > 0 && out1.left === 0 && out1.lobbyIt, { out1, base });
ok('cleanup: she stands in the lobby\'s circle', out1.near < 25, out1.near);

// 7 a wipe, then repeated runs: nothing left behind
const enter = async () => {
  await page.evaluate(async (C) => { await __g.teleport(C.x, C.z); __g.dungeons.lobbies.list[0].it.onUse(); }, L0.C);
  await until(page, () => !!document.querySelector('#dg-info [data-a=enter]'), null, 5);
  await page.click('#dg-info [data-a=enter]');
  return until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene && __g.dungeons.run, null, 30);
};
ok('a second run opens fresh', await enter());
const wipe = await page.evaluate(async (SLOW) => {
  const g = __g, r = g.dungeons.run, wait = (ms) => new Promise((s) => setTimeout(s, ms));
  for (let i = 0; i < 5; i++) r.done[i] = true; r.stage = 4;
  for (let i = 1; i <= 5; i++) { r.stage = i; r.beat(); await wait(30); }
  await wait(800); const A = r.R.props.arena; await g.teleport(A.x, A.z + 6);
  for (let i = 0; i < 300 * SLOW && !(r.boss?.engaged && r.boss.fightT > 3.2); i++) await wait(100);
  const B = r.boss; for (let i = 0; i < 100 * SLOW && B.hp >= B.maxHp; i++) { B.transT = 0; B.damage(B.maxHp * .1, g.player.pos, {}); if (B.hp >= B.maxHp) await wait(100); } const hp0 = B.hp;
  g.godmode = false; g.player.inv = 0; g.player.damage(1e9, B.pos, {}); // (she falls; alone, that is everyone)
  for (let i = 0; i < 400 * SLOW && r.boss.engaged; i++) await wait(100);
  const res = { dbg: { own: !g.netAuth?.on?.() || g.netAuth.owns(B), na: !!g.netAuth?.on?.(), ft: +B.fightT.toFixed(1), ppl: r.people().map((p) => p.dead), wT: r.wipeT, won: !!r.won, same: r.boss === B }, dead: g.player.dead, hp0, max: B.maxHp, hp: B.hp, engaged: B.engaged, wipes: r.server.local.inst.get(r.id).wipes, life: r.life.state };
  for (let i = 0; i < 60 * SLOW && !document.querySelector('[data-a=retry]'); i++) await wait(100);
  document.querySelector('[data-a=retry]')?.click();
  for (let i = 0; i < 60 * SLOW && (g.player.dead || g.cutscene); i++) await wait(100);
  await wait(800);
  res.rose = !g.player.dead; res.realm = g.world.realm === r.R; res.bossKept = !!r.boss && !r.boss.dead && g.enemies.includes(r.boss); res.at = Math.round(Math.hypot(g.player.pos.x - r.R.props.antechamber.x, g.player.pos.z - r.R.props.antechamber.z));
  g.godmode = true; return res;
}, SLOW);
ok('a wipe: the boss is whole again, the server counts it, the run goes on', wipe.dead && wipe.hp === wipe.max && wipe.hp0 < wipe.max && !wipe.engaged && wipe.wipes === 1 && wipe.life === 'run', wipe);
ok('after the fall: she rises at the boss gate\'s antechamber, still inside, the boss still there', wipe.rose && wipe.realm && wipe.bossKept && wipe.at < 6, wipe);
await page.evaluate(() => __g.dungeons.run.leave());
await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 20);

for (let k = 0; k < 3; k++) { await enter(); await sleep(1500); await page.evaluate(() => { (window.__roots ||= []).push(__g.dungeons.run.R.root); __g.dungeons.run.leave(); }); await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 20); }
const out2 = await page.evaluate(() => { const g = __g, M = g.dungeons.LEAKS; return { open: M.open, runs: M.runs, foes: g.enemies.filter((e) => String(e.netId || '').startsWith('dg:')).length, its: g.interactables.length, kids: g.scene.children.length, teles: g.proj?.teles?.length ?? g.proj?.list?.length ?? null, rootsLeft: (window.__roots || []).filter((r) => r.parent).length, wins: [...document.querySelectorAll('#dg-info, #dg-reward, #dg-obj, .bossbar')].filter((x) => !x.hidden && x.offsetParent !== null).length, newIts: g.interactables.filter((it) => !window.__its0.has(it)).map((it) => it.kind || it.type || it.label || it.name || it.id || Object.keys(it).slice(0, 4).join('/')).slice(0, 20), newKids: g.scene.children.filter((k) => !window.__kids0.has(k)).map((k) => k.name || k.userData?.kind || k.type).slice(0, 30) }; });
ok('after 5 runs: nothing left (runs closed, monsters, interactions, scene, windows)', out2.runs === 5 && out2.open === 0 && out2.foes === 0 && out2.its - out2.newIts.filter((k) => k === 'quiet').length <= out1.its && out2.rootsLeft === 0 && out2.wins === 0, { out1, out2 });
ok('no page errors online', errors.length === 0, errors.slice(0, 3));
await page.close();

// ------------------------------------------------------------------ the switch, and the campaign
const off = await open('&mode=online&lvl=25&nodungeons=1');
ok('?nodungeons: no dungeons at all', await off.evaluate(() => !__g.dungeons && !__g.mapPins?.get?.('dg_rootbound')));
await off.close();
const camp = await open('&lvl=25');
ok('the campaign has none of it', await camp.evaluate(() => !__g.dungeons && !document.querySelector('#so-dg-css')));
await camp.close();

await browser.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
