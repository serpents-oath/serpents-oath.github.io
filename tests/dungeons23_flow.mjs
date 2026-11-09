// PARTY DUNGEONS 2 and 3 in the game (online dev start, ?mode=online&play=1: the page's stand-in server, server.js): for The
// Kabeiroi Furnace (by Pylos, level 50) and The Vault of the Anemoi (by Rhodos, level 90), each end to end, solo:
//   its lobby (its own look and NPC), the window, in from the circle; the hall's waves; the mechanic room alone (the levers'
//   solo window; the pylons in order, a wrong one refused, the next one lit); the mini-boss; the ready check; the boss: its
//   emergence, telegraphs (every blow after >= 0.8 s of warning), every phase (banners), the dungeon's own phase events (the
//   forge's channels fill in the overheat and burn; the tholos' rim falls, the arena shrinks, the ways kept), Thyella's eye
//   (aloft: she takes x0.3, the rods grounded one by one, she crashes stunned and bare), the server's hold at 1 HP, the kill,
//   its death; the loot once (shown, a second claim pays nothing); out and cleanup; a wipe (the boss whole, the arena back).
//   A party stand-in: a second player figure in the fight (people()): chain lightning marks two, the pylons' party window.
//   PORT=9663 node tests/dungeons23_flow.mjs
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const http = await import('node:http'), fs = await import('node:fs/promises'), path = await import('node:path'), url = await import('node:url');
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9663);
const ONLY = process.env.ONLY || null; // (kabeiroi | anemoi: one of the two)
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
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 500)); });
  page.on('console', (m) => { if (/\[dungeons\]|dungeons /.test(m.text()) && !/server dungeon_|pending/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(800);
  return page;
};
const SLOW = +(process.env.SLOW || 5); // (a loaded machine: every real-time limit x this)
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000 * SLOW, polling: 250 }); return true; } catch { return false; } };
// the game's own clock (a loaded machine renders a few frames a second: waits are in game seconds, with a long real limit)
const gwait = (page, secs, real = 240) => page.evaluate(async ([secs, real]) => { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < secs && performance.now() - r0 < real * 1000) await new Promise((s) => setTimeout(s, 100)); return __g.time - t0; }, [secs, real]);
const SHOTS = process.env.SHOTS || null;
const shot = async (page, name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 70 }); };

async function dungeon(id, lvl, near) {
  console.log(`\n=== ${id} (level ${lvl}, by ${near})`);
  const page = await open(`&mode=online&lvl=${lvl}`);
  await page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.update = () => {}; });
  // 1 its lobby
  await page.evaluate(async (near) => { const { PLACES } = await import('/js/terrain.js'), P = PLACES[near]; await __g.teleport(P.x + 30, P.z + 30); }, near);
  ok(`${id}: its lobby is placed by ${near}, its NPC built`, await until(page, (id) => !!__g.dungeons.lobbies.list.find((L) => L.d.id === id)?.rig, id, 40));
  const L0 = await page.evaluate((id) => { const g = __g, L = g.dungeons.lobbies.list.find((x) => x.d.id === id), C = g.dungeons.lobbies.circleOf(L); return { C, pin: !!g.mapPins?.get('dg_' + id), it: g.interactables.includes(L.it), kids: L.grp?.children?.length ?? null }; }, id);
  ok(`${id}: a map mark and a "talk" interaction`, L0.pin && L0.it, L0);
  await page.evaluate(async (C) => { await __g.teleport(C.x, C.z); }, L0.C);
  await sleep(1200);
  await page.evaluate((id) => __g.dungeons.lobbies.list.find((L) => L.d.id === id).it.onUse(), id);
  ok(`${id}: the NPC's window`, await until(page, () => !!document.querySelector('#dg-info [data-a=enter]'), null, 5));
  const win = await page.evaluate(() => document.querySelector('#dg-info').textContent);
  ok(`${id}: the window tells the loot (gear levels, any class)`, /any class/i.test(win) && /gear of levels/i.test(win), win.slice(0, 160));
  await shot(page, `${id}-lobby.jpg`);
  await page.click('#dg-info [data-a=enter]');
  ok(`${id}: in (the realm is the dungeon, its theme)`, await until(page, (id) => __g.world.realm?.kind === 'dungeon' && __g.dungeons.run?.d.id === id && !__g.cutscene, id, 30));
  const th = await page.evaluate(() => { const r = __g.dungeons.run; return { kind: r.d.theme.kind, theme: !!r.R.theme, sky: r.R.sky?.sun, surface: r.R.surface }; });
  ok(`${id}: its own theme (not the mine's)`, th.theme && th.kind !== undefined && th.sky !== '#c8b498', th);
  await shot(page, `${id}-entry.jpg`);
  const toRoom = (i) => page.evaluate(async (i) => { const r = __g.dungeons.run, s = r.spotOf(i); await __g.teleport(s.x, s.z - 2); }, i);
  const killAll = () => page.evaluate(() => { const r = __g.dungeons.run; let n = 0; for (const e of [...__g.enemies]) if (e.dgRun === r.id && !e.dead && e !== r.boss && e !== r.mini) { e.damage(1e9, __g.player.pos, {}); n++; } return n; });
  // the hall
  await toRoom(1);
  ok(`${id}: the hall wakes`, await until(page, () => __g.enemies.some((e) => e.dgRun === __g.dungeons.run.id && !e.dead), null, 15));
  const kinds = await page.evaluate(() => [...new Set(__g.enemies.filter((e) => e.dgRun === __g.dungeons.run.id && !e.dead).map((e) => e.type))]);
  let waves = 0;
  for (let k = 0; k < 10; k++) { const n = await killAll(); if (n) waves++; await sleep(900); if (await page.evaluate(() => __g.dungeons.run.done[1])) break; }
  ok(`${id}: the hall's waves (its own monsters) down, its gate opens`, waves >= 3 && await page.evaluate(() => __g.dungeons.run.done[1]), { waves, kinds });
  // the mechanic room alone
  await toRoom(2); await sleep(800);
  if (id === 'kabeiroi') {
    const m = await page.evaluate(async () => {
      const r = __g.dungeons.run, W = r.winches, S = r.R.props.winchSpots, out = { kind: W.constructor.name, n: S.length, win: W.window(1) };
      await __g.teleport(S[0].x, S[0].z); r.winchPull(0, r.now(), true); out.held = W.turned;
      await new Promise((s) => setTimeout(s, 1200));
      await __g.teleport(S[1].x, S[1].z); r.winchPull(1, r.now(), true);
      out.open = W.open; out.done = r.done[2]; out.hz = !!r.R.hazard; return out;
    });
    ok('kabeiroi: the bellows hall alone: two levers within the solo window open it; a fire-jet hazard', m.n === 2 && m.held === 1 && m.open && m.done && m.hz, m);
  } else {
    const m = await page.evaluate(async () => {
      const r = __g.dungeons.run, W = r.winches, S = r.R.props.winchSpots, out = { kind: W.constructor.name, n: S.length, solo: W.window(1), party: W.window(2), hz: !!r.R.hazard };
      out.wrong = W.pull(2, r.now(), r.me(), 1); out.next0 = W.next;
      for (let i = 0; i < S.length; i++) { await __g.teleport(S[i].x, S[i].z); r.winchPull(i, r.now(), true); if (i === 0) out.next1 = W.next; await new Promise((s) => setTimeout(s, 400)); }
      out.open = W.open; out.done = r.done[2]; return out;
    });
    ok('anemoi: the pylons: four in order; a wrong one refused, the next one lit', m.kind === 'Pylons' && m.n === 4 && m.wrong === 'wrong' && m.next0 === 0 && m.next1 === 1, m);
    ok('anemoi: alone, a longer window than a party\'s (no soft lock); in order, the bridge opens; gusts across it', m.solo > m.party && m.open && m.done && m.hz, m);
  }
  // the hazard lands as a lane (a jet / a gust), telegraphed
  const hz = await page.evaluate(() => { const r = __g.dungeons.run, S = r.R.hazard(r.d.route[2].mech, r.people(), r.d.route[2]); return S && { s: S.s, w: S.w, kb: S.kb || 0 }; });
  ok(`${id}: its hazard is a lane with a wind-up of >= 0.8 s`, hz?.s === 'l' && hz.w >= .8, hz);
  await killAll();
  // the mini-boss
  await toRoom(3);
  ok(`${id}: the mini-boss stands in its room`, await until(page, () => !!__g.dungeons.run.mini && !__g.dungeons.run.mini.dead, null, 10));
  const mini = await page.evaluate(() => { const m = __g.dungeons.run.mini; return { type: m.type, cls: m.constructor.name, size: +m.size.toFixed(2), hp: m.maxHp }; });
  ok(`${id}: the mini-boss's HP is the solo-scaled one (miniHp x hpSolo)`, await page.evaluate(async () => { const R = await import('/js/online/dungeons/rules.js'), r = __g.dungeons.run; return r.mini.maxHp === Math.round(r.d.miniHp * R.hpFactor(r.d, 1)) && r.mini.maxHp < r.d.miniHp / 5; }), mini);
  ok(`${id}: its own mini-boss (a parts boss, bigger than its kind)`, /dg_(forgewarden|galeherald)/.test(mini.type) && mini.size >= 1.9, mini);
  await page.evaluate(async () => { const m = __g.dungeons.run.mini; for (let i = 0; i < 60 && !m.dead && m.dyingT < 0; i++) { m.damage(m.maxHp, __g.player.pos, {}); await new Promise((s) => setTimeout(s, 50)); } });
  ok(`${id}: the mini-boss down, its gate opens`, await until(page, () => __g.dungeons.run.done[3], null, 180), await page.evaluate(() => { const m = __g.dungeons.run.mini; return m && { hp: m.hp, dead: m.dead, dy: m.dyingT }; }));
  await killAll();
  // the ready check
  await toRoom(4); await sleep(500);
  await page.evaluate(() => { const r = __g.dungeons.run; r.ready.say(r.me(), r.now()); });
  ok(`${id}: the ready check alone opens the boss gate`, await until(page, () => __g.dungeons.run.done[4], null, 10));
  ok(`${id}: the boss waits in the arena`, await until(page, () => !!__g.dungeons.run.boss, null, 10));
  // the boss
  await toRoom(5); await page.evaluate(async () => { const A = __g.dungeons.run.R.props.arena; await __g.teleport(A.x, A.z + 6); });
  ok(`${id}: the boss emerges when she steps in; the server is told`, await until(page, () => { const B = __g.dungeons.run.boss; return B?.engaged && B.state !== 'spawn' && __g.dungeons.run.serverState === 'boss'; }, null, 20));
  const big = await page.evaluate(() => { const B = __g.dungeons.run.boss; return { type: B.type, h: B.T.height, r: B.radius, phases: B.B.phases.length, parts: Object.keys(B.B.parts).length }; });
  ok(`${id}: a big unique boss with more parts and phases than Rootmaw's (height > 8 m, >= 7 parts, >= 4 phases)`, big.h > 8 && big.parts >= 7 && big.phases >= 4, big);
  await page.evaluate(() => {
    const g = __g, r = g.dungeons.run, log = (window.__tl = []);
    const h = r.ctx.hit; r.ctx.hit = (S) => { log.push({ k: 'hit', s: S.s }); return h(S); };
    const B = r.boss, land = B.land.bind(B); B.land = () => { const P = B.part; log.push({ k: 'land', key: P?.key, kind: P?.A?.kind, t: P?.t, wind: P?.wind, tele: P?.tele?.length || P?.marks?.length || 0 }); return land(); };
    // a party stand-in: a second player in the fight (a figure 6 m from her; people() is what the boss sees)
    const pp = r.people.bind(r); r.people = () => { const o = pp(), H = o[0]; if (window.__mate && H) o.push({ id: 'mate', x: H.x + 6, z: H.z, dead: false, me: false }); return o; };
  });
  await page.evaluate(() => { window.__mate = true; });
  const samp = []; for (let i = 0; i < 60; i++) { await gwait(page, 1, 30); if (i >= 14 && (await page.evaluate(() => window.__tl.filter((x) => x.k === 'land').length)) >= 3) break; samp.push(await page.evaluate(() => { const B = __g.dungeons.run.boss, p = __g.player.pos; return `${B.state}/${B.anim.act}/${B.part?.key || '-'}/g${(+B.gap).toFixed(1)}/d${Math.hypot(B.pos.x - p.x, B.pos.z - p.z).toFixed(1)}/t${B.fightT.toFixed(1)}`; })); }
  await shot(page, `${id}-boss.jpg`);
  let tl = await page.evaluate(() => window.__tl);
  const lands = tl.filter((x) => x.k === 'land');
  ok(`${id}: it fights (parts land, blows sent)`, lands.length >= 3 && tl.some((x) => x.k === 'hit'), { lands: lands.map((x) => x.key), samp });
  ok(`${id}: every part lands after a wind-up >= 0.8 s, telegraphed`, lands.every((x) => x.t >= .8 - 1e-6 && (x.tele > 0 || x.kind === 'ascend')), lands.map((x) => `${x.key} ${(+x.t).toFixed(2)} t${x.tele}`));
  // the phases: push its HP past each threshold
  const phs = await page.evaluate(async (id) => {
    const r = __g.dungeons.run, B = r.boss, out = []; window.__disc = []; const D0 = __g.ui.discover; __g.ui.discover = (a, b) => { window.__disc.push(JSON.stringify([a, b])); return D0.call(__g.ui, a, b); };
    for (let i = 1; i < B.B.phases.length; i++) {
      const f = B.B.phases[i].at - .01;
      for (let n = 0; n < 400 && B.frac() > f && !B.dead; n++) { if (B.transT > 0 || B.aloftT > 0) { B.transT = 0; if (B.aloftT > 0) B.crash(false); } B.exposedT = 0; B.damage(B.maxHp * .03, __g.player.pos, {}); await new Promise((s) => setTimeout(s, 40)); }
      { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < .5 && performance.now() - r0 < 30000) await new Promise((s) => setTimeout(s, 100)); }
      const o = { ph: B.ph, banner: (window.__disc || []).slice(-1)[0] || '', trans: B.state === 'trans' || B.anim.act === 'trans' };
      if (id === 'kabeiroi') o.ch = r.R.theme.channels();
      if (id === 'anemoi') { o.rim = r.R.theme.rim(); o.arenaR = r.R.props.arena.r; }
      out.push(o);
      if (B.B.phases[i].overheat) { const t0 = __g.time, r0 = performance.now(); while (__g.time - t0 < 2 && performance.now() - r0 < 120000) await new Promise((s) => setTimeout(s, 100)); o.ch2 = r.R.theme.channels(); }
    }
    return out;
  }, id);
  ok(`${id}: every phase reached in order, each with its banner and transition`, phs.length === big.phases - 1 && phs.every((p, i) => p.ph === i + 1 && p.banner.length > 4), phs.map((p) => [p.ph, p.banner.slice(0, 60), p.trans]));
  ok(`${id}: the last phase is enraged (quicker, harder: its own banner)`, await page.evaluate(() => { const B = __g.dungeons.run.boss; return !!B.B.phases[B.B.phases.length - 1].enrage && B.ph === B.B.phases.length - 1; }) && phs[phs.length - 1]?.banner.length > 4, phs[phs.length - 1]?.banner);
  if (id === 'kabeiroi') {
    const oh = phs.find((p) => p.ch2);
    ok('kabeiroi: the overheat: a channel glows (warn), then burns (hot)', oh && oh.ch.every((c) => c !== 'hot') && oh.ch2.some((c) => c === 'hot' || c === 'warn'), oh);
    const burn = await page.evaluate(async () => { const r = __g.dungeons.run, X = r.R.theme; for (let i = 0; i < 1200 && !X.channels().includes('hot'); i++) await new Promise((s) => setTimeout(s, 250)); const A = r.R.props.arena, i = X.channels().indexOf('hot'), a = (i + .5) / 4 * Math.PI * 2, d = A.r * .6; return { b: r.R.burns(A.x + Math.sin(a) * d, A.z + Math.cos(a) * d), off: r.R.burns(A.x, A.z) }; });
    ok('kabeiroi: a hot channel burns whoever stands in it (not the middle)', burn.b === 1 && burn.off === 0, burn);
  } else {
    const rim = phs.find((p) => p.rim?.on);
    ok('anemoi: the rim falls (phase 3): the arena shrinks, beyond it is blocked, the ways in and on kept', !!rim && rim.arenaR < 20 && await page.evaluate(() => { const r = __g.dungeons.run, A = r.R.props.arena; return r.R.blocked(A.x + 20, A.z) && !r.R.blocked(A.x, A.z + 20) && !r.R.blocked(A.x + 10, A.z); }), rim);
    // the eye: ascend, the rods, the crash
    const eye = await page.evaluate(async () => {
      const r = __g.dungeons.run, B = r.boss, A = B.B.parts.ascend, wait = (ms) => new Promise((s) => setTimeout(s, ms)), out = {};
      for (let i = 0; i < 1200 && (B.transT > 0 || B.state === 'trans' || B.exposedT > 0); i++) await wait(100);
      B.cancelPart(); B.landAir({}, A);
      out.aloft = B.aloft; out.rods = B.rodSt.length; out.anim = B.anim.aloft;
      const hp = B.hp; B.damage(1000, __g.player.pos, {}); out.taken = hp - B.hp;
      out.script = Object.keys(B.script().phases[B.ph].parts.reduce((o, k) => (o[k] = 1, o), {}));
      for (const R of [...B.rodSt]) { await __g.teleport(R.x, R.z); for (let i = 0; i < 600 && !R.done && B.aloft; i++) await wait(100); }
      out.mask = B.anim.rods; out.n = B.anim.rodsN; out.after = B.aloft; out.stuck = B.state === 'stuck' && B.exposedT > 0;
      const hp2 = B.hp; B.damage(1000, __g.player.pos, {}); out.taken2 = hp2 - B.hp;
      return out;
    });
    ok('anemoi: Thyella ascends: aloft, the four rods shown, her blows only from up there, she takes x0.3', eye.aloft && eye.rods === 4 && eye.anim === 1 && eye.taken > 0 && eye.taken < 1000 * .5 && eye.script.every((k) => ['storm', 'chain', 'gale'].includes(k)), eye);
    ok('anemoi: the rods grounded one by one: she crashes, stunned and bare (x1.5)', eye.mask === 15 && eye.n === 4 && !eye.after && eye.stuck && eye.taken2 > 1000 * 1.2, eye);
    // the party stand-in: chain lightning marks two
    const ch = await page.evaluate(async () => { const r = __g.dungeons.run, B = r.boss; B.exposedT = 0; B.state = 'chase'; B.cancelPart(); const T = r.people()[0]; B.next = {}; const pp = B.B.parts.chain; B.part = null; const P = { key: 'chain', A: pp, ph: 'wind', t: 0, wind: 1.6, tele: [], spots: [], a: 0, T }; B.part = P; B.beginAir(P, pp, T, B.alive()); const n = P.marks.length; B.cancelPart(); return { n, ppl: r.people().length }; });
    ok('anemoi (party stand-in): chain lightning marks two players', ch.n === 2 && ch.ppl >= 2, ch);
  }
  await page.evaluate(() => { window.__mate = false; });
  // the hold, then the server's word
  const held = await page.evaluate(async () => { const B = __g.dungeons.run.boss; for (let i = 0; i < 40; i++) { B.transT = 0; if (B.aloftT > 0) B.crash(false); B.damage(B.maxHp * .05, __g.player.pos, {}); } await new Promise((s) => setTimeout(s, 1500)); return { hp: B.hp, dead: B.dead, dying: B.dyingT }; });
  ok(`${id}: held at 1 HP until the server says so`, held.hp >= 1 && !held.dead && held.dying < 0, held);
  ok(`${id}: the boss's HP is hp x hpSolo (the stand-in's row, the page's boss, the bar)`, await page.evaluate(async () => { const R = await import('/js/online/dungeons/rules.js'), r = __g.dungeons.run, I = r.server.local.inst.get(r.id); return I.hp === R.bossHpFor(r.d, 1) && r.boss.maxHp === I.hp && I.hp === Math.round(r.d.hp * r.d.hpSolo); }));
  await page.evaluate(() => { const r = __g.dungeons.run, S = r.server.local, I = S.inst.get(r.id); I.bossAt -= 700; for (const m of S.mem.values()) if (m.i === r.id) { m.credit = 1e12; m.creditAt = Date.now() / 1000; } I.dmg = I.hp - 10; r.boss.mine = 50; });
  ok(`${id}: Complete: the boss dies`, await until(page, () => __g.dungeons.run.won && __g.dungeons.run.life.state === 'done', null, 120));
  const dying = await page.evaluate(async () => { const B = __g.dungeons.run.boss, seen = []; for (let i = 0; i < 400 && B && !B.dead; i++) { seen.push(+(B.anim.dying || 0).toFixed(2)); await new Promise((s) => setTimeout(s, 300)); } return seen; });
  ok(`${id}: its death animation plays out`, dying.some((x) => x > 0 && x < 1) && await until(page, () => { const B = __g.dungeons.run.boss; return !B || B.dead; }, null, 120), dying.filter((x, i) => i % 10 === 0));
  // the loot, once
  await toRoom(6);
  const before = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level, dr: __g.hero.count('drachma') }));
  await page.evaluate(() => __g.dungeons.run.claim());
  ok(`${id}: the reward screen`, await until(page, () => !!document.querySelector('#dg-reward'), null, 60));
  await shot(page, `${id}-reward.jpg`);
  const rw = await page.evaluate(() => { const R = [...__g.dungeons.run.server.local.rewards.values()][0]; return { roll: R?.reward, acked: R?.acked != null, text: document.querySelector('#dg-reward').textContent, rows: document.querySelectorAll('#dg-reward .dg-it').length, exp: __g.hero.exp, lv: __g.hero.level, dr: __g.hero.count('drachma') }; });
  const L = await page.evaluate((id) => __g.dungeons.run.d.loot, id);
  const rows = [...L.etc, ...L.potions];
  ok(`${id}: the loot is its table's: at least one item, each within its quantity; gear none or in its levels`, rw.roll.items.length >= 1 && rw.roll.items.every(([i, n]) => rows.some((r) => r[0] === i && n >= r[2] && n <= r[3])) && (!rw.roll.gear || (rw.roll.gear.lv >= L.gear.lvl[0] && rw.roll.gear.lv <= L.gear.lvl[1])), rw.roll);
  ok(`${id}: the screen lists the loot (EXP, drachmas, each item, the gear or "no gear")`, /The loot/.test(rw.text) && rw.rows === 2 + rw.roll.items.length + 1 && (rw.roll.gear || /No gear/.test(rw.text)), { rows: rw.rows, text: rw.text.slice(0, 200) });
  ok(`${id}: paid and acknowledged`, (rw.exp !== before.exp || rw.lv > before.lv) && rw.acked && rw.dr - before.dr === rw.roll.drachma, { before, rw: { exp: rw.exp, dr: rw.dr } });
  await page.evaluate(async () => { const r = __g.dungeons.run; r.claimed = null; await r.claim(); });
  await sleep(500);
  const again = await page.evaluate(() => ({ exp: __g.hero.exp, lv: __g.hero.level, dr: __g.hero.count('drachma'), n: __g.dungeons.run.server.local.rewards.size }));
  ok(`${id}: a second claim pays nothing more`, again.exp === rw.exp && again.lv === rw.lv && again.dr === rw.dr && again.n === 1, again);
  // out
  await page.evaluate(() => { window.__its = [...__g.dungeons.run.its]; window.__root = __g.dungeons.run.R.root; __g.dungeons.run.leave(); });
  ok(`${id}: out: the realm gone`, await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 20));
  const out1 = await page.evaluate(() => { const g = __g, M = g.dungeons.LEAKS; return { open: M.open, foes: g.enemies.filter((e) => String(e.netId || '').startsWith('dg:')).length, left: window.__its.filter((it) => g.interactables.includes(it)).length, root: !!window.__root.parent, teles: g.proj?.teles?.length ?? g.proj?.list?.length ?? null }; });
  ok(`${id}: cleanup: no run, no monster, no interaction, no realm root left`, out1.open === 0 && out1.foes === 0 && out1.left === 0 && !out1.root, out1);
  // a wipe in a second run: the boss whole again, the dungeon's phase look back to the start
  await page.evaluate(async (args) => { const [C, id] = args; await __g.teleport(C.x, C.z); __g.dungeons.lobbies.list.find((L) => L.d.id === id).it.onUse(); }, [L0.C, id]);
  await until(page, () => !!document.querySelector('#dg-info [data-a=enter]'), null, 5);
  await page.click('#dg-info [data-a=enter]');
  ok(`${id}: a second run opens fresh`, await until(page, () => __g.world.realm?.kind === 'dungeon' && !__g.cutscene && __g.dungeons.run, null, 30));
  const wipe = await page.evaluate(async (id) => {
    const g = __g, r = g.dungeons.run, wait = (ms) => new Promise((s) => setTimeout(s, ms));
    for (let i = 0; i < 5; i++) r.done[i] = true;
    for (let i = 1; i <= 5; i++) { r.stage = i; r.beat(); await wait(30); }
    await wait(800); const A = r.R.props.arena; await g.teleport(A.x, A.z + 6);
    for (let i = 0; i < 3000 && !(r.boss?.engaged && r.boss.fightT > 3.5); i++) await wait(100);
    const B = r.boss, r0 = A.r;
    for (let n = 0; n < 400 && B.ph < 2; n++) { B.transT = 0; B.damage(B.maxHp * .03, g.player.pos, {}); await wait(30); }
    { const t0 = g.time; for (let i = 0; i < 1200 && g.time - t0 < .5; i++) await wait(100); }
    const mid = id === 'anemoi' ? r.R.theme.rim().on : true;
    g.godmode = false; g.player.inv = 0; g.player.damage(1e12, B.pos, {});
    for (let i = 0; i < 3000 && r.boss.engaged; i++) await wait(100);
    const res = { mid, hp: B.hp, max: B.maxHp, engaged: B.engaged, wipes: r.server.local.inst.get(r.id).wipes, arenaR: r.R.props.arena.r, r0, rim: id === 'anemoi' ? r.R.theme.rim().on : null, ch: id === 'kabeiroi' ? r.R.theme.channels() : null };
    for (let i = 0; i < 600 && !document.querySelector('[data-a=retry]'); i++) await wait(100);
    document.querySelector('[data-a=retry]')?.click();
    for (let i = 0; i < 600 && (g.player.dead || g.cutscene); i++) await wait(100);
    g.godmode = true; return res;
  }, id);
  ok(`${id}: a wipe: the boss whole again, the server counts it, the arena back to the start`, wipe.hp === wipe.max && !wipe.engaged && wipe.wipes === 1 && wipe.arenaR === wipe.r0 && wipe.rim !== true && (!wipe.ch || wipe.ch.every((c) => c === 'cool')) && wipe.mid, wipe);
  await page.evaluate(() => __g.dungeons.run.leave());
  await until(page, () => !__g.world.realm && !__g.dungeons.run && !__g.cutscene, null, 20);
  const out2 = await page.evaluate(() => ({ open: __g.dungeons.LEAKS.open, foes: __g.enemies.filter((e) => String(e.netId || '').startsWith('dg:')).length }));
  ok(`${id}: after the second run nothing is left`, out2.open === 0 && out2.foes === 0, out2);
  await page.close();
}

if (!ONLY || ONLY === 'kabeiroi') await dungeon('kabeiroi', 50, 'pylos');
if (!ONLY || ONLY === 'anemoi') await dungeon('anemoi', 90, 'rhodos');
ok('no page errors', errors.length === 0, errors.slice(0, 4));
await browser.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
