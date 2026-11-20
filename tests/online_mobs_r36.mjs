// BETA ONLINE, build r36 bug reports (Roy, playing online; positions are world x, z):
//   #4 "Pigs spawn infinitely" (the fields of Elaia, [1050, -240], level 4): online every monster is its region's own species
//      (online/bestiary.js: the Olive-Grove Boar is a 'boar' body), so the boar quest (quests.js q_boars) never counted the
//      boars of the land, and its hunt kept bringing campaign boars out beside her every few seconds. Now a quest counts
//      the land's species by its body (quests.js isKind), and the hunt sees them as the quarry already there.
//   #5 "Still can't see the monsters other people are fighting" (by the start village, [1040, -200]): a monster a page made for
//      its own player (the tutorial's boars, a quest's hunt, a job quest's foes) had no name and never reached the others. Now
//      every such one is named, pinned to its maker and private (online/authority.js solo): the others see it and its fight.
//   #8 "Monsters run away from you" (by the Temple of Hecate, [560, -280], level 8): a monster under level 30 never sees her
//      (online/mobs.js), so one she struck that reached its leash went home healing and never turned on her again. Now a
//      provoked monster is angry for a while (online/mobs.js ANGRY, LEASH_MIN): it turns back on her as in the campaign.
//   2x (Roy: "in general there should be 2x the monsters there are now"): online/mobs.js DENSITY doubles the spots; the
//      packs keep their size, the wild cap (WILD_CAP) holds, and the frame time is measured with the cap full.
// Two game pages (A, B) on the stand-in Realtime server of tests/online_authority.mjs (the same stub, every broadcast signed).
//   PORT=9791 node tests/online_mobs_r36.mjs [section...]     sections: quest sync anger density
//   ROOT=<an export of another commit> runs the same checks against it (the checks a bug fails show it).
// Prints one line per check and "ONLINE MOBS R36: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(process.env.ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = +(process.env.PORT || 9791);
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const LVL = 8;
// round 36 (e2633f5, before DENSITY), measured by this file's density section run with ROOT at an export of it
const BASE36 = { big: 749, minor: 3759, wild: 428 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

// ---------------------------------------------------------------- the stand-in server (as tests/online_sync.mjs)
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const NAME = { A: 'Alkmene', B: 'Bias' };
const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {};
const counts = { bc: 0, bytes: 0, ev: {} };
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
  else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') {
    counts.bc++; counts.ev[m.event] = (counts.ev[m.event] || 0) + 1; const sz = JSON.stringify(m.payload).length; counts.bytes += sz; counts['b_' + m.event] = (counts['b_' + m.event] || 0) + sz;
    for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  }
}
function rpc(name, fn, a) {
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
  if (fn === 'rt_who') return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
  if (fn === 'rt_guilds') return [];
  return null;
}
const STUB = ({ me, name }) => {
  if (!/^https?:$/.test(location.protocol)) return;
  const bus = (m) => window.__bus(m);
  class FakeCh {
    constructor(sock, topic, opts) { this.sock = sock; this.topic = topic; this.opts = opts; this.hs = []; this.state = {}; this.st = 'closed'; }
    on(type, filter, cb) { this.hs.push([type, filter, cb]); return this; }
    subscribe(cb) { this.cb = cb; this.sock.chans.add(this); this.join(); return this; }
    join() { if (this.sock.down) return; bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (this.sock.down || !this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
    async send({ event, payload }) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
    async track(meta) { if (this.st !== 'joined' || this.sock.down) return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
    presenceState() { return this.state; }
    in(m) {
      if (this.st !== 'joined') return;
      if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload });
      if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); }
    }
  }
  class FakeRC {
    constructor() { this.chans = new Set(); this.down = false; window.__sock = this; }
    async setAuth() {}
    channel(topic, opts) { return new FakeCh(this, topic, opts); }
    removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
    disconnect() { for (const c of [...this.chans]) this.removeChannel(c); }
    isConnected() { return !this.down; }
    connect() { this.down = false; }
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
    R.RT.rejoin = 3000; R.RT.heal = 1000;
  })();
};
async function open(name, extra) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__bus', (src, m) => bus(name, m));
  await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a));
  await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
  const page = await ctx.newPage(); pages[name] = page;
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 400)); });
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /\[online\]/.test(t) && process.env.VERBOSE) console.log(name, m.type(), t.slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=${LVL}&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });


const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&mode=online'), open('B', '&mode=online')]);
await Promise.all([ready(A.page), ready(B.page)]);
console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s (${ROOT})`);
for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; });
const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth), other, 240);
ok('both see each other, and the authority layer is in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
// a hand-stepped world (the pages run a frame or two a second on this machine): `secs` of game time in steps of dt, the
// spawner, the quests and every monster as main.js runs them; the online layer's own frame (names, sends) once a step
const stepper = () => {
  window.__step = (secs, dt = .1, each) => {
    const g = __g; g.paused = true; g.cutscene = null;
    for (let i = 0, n = Math.round(secs / dt); i < n; i++) {
      g.time += dt; each?.(i);
      g.spawner.update(dt); g.quests.update(dt);
      for (const e of [...g.enemies]) if (!e.dead) { try { e.update(dt); } catch (err) { (window.__errs ||= []).push(String(err).slice(0, 200)); } }
      g.enemies = g.enemies.filter((e) => !e.dead);
      try { window.__rt?.layer?.frame?.(dt); } catch { /* */ }
      try { g.netAuth?.frame?.(); } catch { /* */ }
    }
  };
};
for (const P of [A, B]) await P.page.evaluate(stepper);
const go = (P, x, z) => P.page.evaluate(({ x, z }) => { const g = __g; g.teleport(x, z); g.player.pos.set(x, g.world.ground(x, z), z); g.spawner.safe = null; }, { x, z });
const clear = (P) => P.page.evaluate(() => { for (const e of [...__g.enemies]) e.dispose(); __g.enemies = []; __g.spawner.spots.state.clear(); });

// ======================================================== #4 the boar quest by the start village (Roy at [1050, -240], level 4)
if (want('quest')) {
  await go(A, 1050, -240); await clear(A);
  const Q = await A.page.evaluate(() => {
    const g = __g, p = g.player.pos; g.hero.level = 4;
    g.quests.begin('q_boars');
    // the land's own boars (the region's species: online/bestiary.js obOliveBoar, a 'boar' body), three of them beside her
    const land = [];
    for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('obOliveBoar', p.x + 6 + i * 2, p.z + 4, { spawnFx: false }); e.wild = true; land.push(e); }
    const made = []; const se = g.spawnEnemy; g.spawnEnemy = (...a) => { const e = se(...a); if (a[0] === 'boar') made.push(a[0]); return e; }; // (the quest's hunt brings campaign boars)
    window.__step(40, .25); // (the hunt looks every 5-8 s)
    const hunt0 = made.length;
    const n0 = g.quests.act.q_boars?.n ?? null;
    for (const e of land) e.damage(e.hp + 9e9, p.clone(), { noLevel: true });
    const n1 = g.quests.act.q_boars ? g.quests.act.q_boars.n : 'next step';
    g.spawnEnemy = se;
    return { body: land[0].T.obBody || null, hunt0, made, n0, n1, s: g.quests.act.q_boars?.s ?? null };
  });
  ok('#4 the land\'s boars are a boar body (online/bestiary.js obBody)', Q.body === 'boar', Q);
  ok('#4 with three of the land\'s boars beside her, the quest\'s hunt brings no more boars out', Q.hunt0 === 0, Q);
  ok('#4 a land boar she kills counts for "Drive off wild boars" (3 of 5)', Q.n0 === 0 && Q.n1 === 3, Q);
  // a long stand in the fields killing every boar that comes near: the boars that pop out for her stay few, the quest ends
  const L = await A.page.evaluate(() => {
    const g = __g, p = g.player.pos; let pops = 0, kills = 0;
    const se = g.spawnEnemy; g.spawnEnemy = (...a) => { const e = se(...a); if (/boar/i.test(a[0]) && a[3]?.spawnFx) pops++; return e; };
    window.__step(240, .25, (i) => { if (i % 8) return; for (const e of g.enemies) if (!e.dead && (e.T?.obBody === 'boar' || e.type === 'boar') && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 40) { e.damage(e.hp + 9e9, p.clone(), { noLevel: true }); kills++; } });
    g.spawnEnemy = se;
    return { pops, kills, act: g.quests.act.q_boars || null };
  });
  ok('#4 four minutes of killing every boar near: the quest\'s step is done, and boars stopped popping out beside her (<= 2)', L.pops <= 2 && (!L.act || L.act.s >= 1), L);
  ok('#4 campaign boars still count (the campaign\'s type match unchanged)', await A.page.evaluate(async () => { const Q = await import('/js/quests.js'); return !!Q.isKind && Q.isKind(['boar'], { type: 'boar', T: {} }) && !Q.isKind(['boar'], { type: 'wolf', T: {} }); }));
  await A.page.evaluate(() => { delete __g.quests.act.q_boars; });
}

// ======================================================== #5 what another player fights by the start village: seen by both
if (want('sync')) {
  await Promise.all([go(A, 1040, -200), go(B, 1046, -196)]); await Promise.all([clear(A), clear(B)]);
  await sleep(3000);
  // A's own monsters, made as the tutorial and a quest's hunt make them (g.spawnEnemy, nothing else): a boar, a boar of the hunt
  const mine = await A.page.evaluate(() => {
    const g = __g, p = g.player.pos;
    const t = g.spawnEnemy('boar', p.x + 5, p.z + 3, { level: 1, spawnFx: false }); t.tut = true;
    const h = g.spawnEnemy('boar', p.x + 8, p.z - 4, { spawnFx: true }); h.questHunt = 'q_boars';
    window.__mine = [t, h];
    window.__step(1, .1);
    return [t, h].map((e) => ({ id: e.netId || null, ty: e.type, priv: !!e.netPriv }));
  });
  ok('#5 A\'s own monsters get a name the moment they are made (pinned, private)', mine.every((m) => m.id && m.priv), mine);
  const ids = mine.map((m) => m.id);
  // A strikes the hunt's boar (her fight): B must see both, and the fight
  for (let i = 0; i < 8; i++) { await A.page.evaluate(() => { window.__step(.5, .1); const h = window.__mine[1]; if (!h.dead) h.damage(Math.max(1, Math.round(h.maxHp * .1)), __g.player.pos.clone(), { noLevel: true }); }); await B.page.evaluate(() => window.__step(.3, .1)); await sleep(700); }
  const onB = await B.page.evaluate((ids) => ids.map((id) => { const e = __g.netAuth.byNet.get(id); return e ? { dead: e.dead, own: e._n.own, priv: !!e.netPriv, noAim: !!e.noAim, hp: e.hp, maxHp: e.maxHp, state: e.state, x: e.pos.x, z: e.pos.z } : null; }), ids);
  const onA = await A.page.evaluate(() => window.__mine.map((e) => ({ hp: e.hp, maxHp: e.maxHp, state: e.state, x: e.pos.x, z: e.pos.z, focus: e._n?.focus ?? null })));
  ok('#5 B sees both of A\'s monsters (copies of A\'s, not hers to run)', onB.every((x) => x && !x.dead && !x.own && x.priv), { onB });
  const hpA = onA[1].hp, hpSame = await until(B.page, ({ id, h }) => { window.__step(.1, .1); const e = __g.netAuth.byNet.get(id); return !!e && Math.abs(e.hp - h) <= 1; }, { id: ids[1], h: hpA }, 30); // (B draws it a moment behind: A's last states still on their way)
  ok('#5 B sees A\'s fight: the boar A strikes shows A\'s hit points on B', !!onB[1] && hpA < onA[1].maxHp && onB[1].hp < onB[1].maxHp && hpSame, { a: onA[1], b: onB[1], hpSame });
  // (both places are read again once B has caught up with A's hit points: since the knockback of 08.11, CHANGE_LEDGER "kbHit", every blow
  // slides the boar .4-1.2 m, so B's copy read two blows behind A's (36 against 16 hp on a slow machine) stood 3-4 m off for that reason alone)
  const atA = await A.page.evaluate(() => { const e = window.__mine[1]; return { x: e.pos.x, z: e.pos.z, hp: e.hp }; });
  const atB = await B.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); return e ? { x: e.pos.x, z: e.pos.z, hp: e.hp } : null; }, ids[1]);
  ok('#5 ...at A\'s place for it (within 3 m)', !!atB && Math.hypot(atB.x - atA.x, atB.z - atA.z) < 3, { a: atA, b: atB, firstRead: { a: onA[1], b: onB[1] } });
  // B's blow passes through it (hers to fight alone), it never turns on B
  const bb = await B.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); if (!e) return null; const h0 = e.hp; const r = e.damage(9999, __g.player.pos.clone(), { noLevel: true }); return { r, h0, h1: e.hp, dead: e.dead }; }, ids[0]);
  await sleep(1500);
  const t0a = await A.page.evaluate(() => { window.__step(.5, .1); const t = window.__mine[0]; return { hp: t.hp, maxHp: t.maxHp, dead: t.dead, focus: t._n?.focus ?? null }; });
  ok('#5 B\'s blow on it does nothing (on B and on A: A\'s own)', !!bb && bb.r === false && bb.h1 === bb.h0 && !t0a.dead && t0a.hp === t0a.maxHp, { bb, t0a });
  // A kills it: gone on B too
  await A.page.evaluate(() => { const h = window.__mine[1]; h.damage(h.hp + 9e9, __g.player.pos.clone(), { noLevel: true }); window.__step(.3, .1); });
  ok('#5 A kills it: gone on B too', await until(B.page, (id) => { window.__step(.1, .1); const e = __g.netAuth.byNet.get(id); return !e || e.dead; }, ids[1], 20));
  // A goes away (her own are gone with her): the tutorial's boar too
  await A.page.evaluate(() => { const t = window.__mine[0]; t.dispose(); window.__step(.3, .1); });
  ok('#5 one A drops (the tutorial clears its pack) is gone on B', await until(B.page, (id) => { window.__step(.1, .1); const e = __g.netAuth.byNet.get(id); return !e || e.dead; }, ids[0], 20));
}

// ======================================================== #8 by the Temple of Hecate (level 8): struck, it does not walk off
if (want('anger')) {
  await go(A, 560, -280); await clear(A);
  const R = await A.page.evaluate(() => {
    const g = __g, p = g.player.pos, out = [];
    for (const type of ['obBilly', 'obGoose', 'obOliveBoar', 'obOliveCrow']) {
      if (!g.enemies) g.enemies = [];
      const x = p.x + 4, z = p.z, e = g.spawnEnemy(type, x, z, { spawnFx: false }); e.wild = true;
      e.damage(1, p.clone(), { noLevel: true });
      // she backs off along a line, past its leash, then stands; it is struck once more and she stands by it
      const sx = p.x, sz = p.z; let maxHome = 0;
      window.__step(12, .1, () => { p.x -= .45; p.y = g.world.ground(p.x, p.z); maxHome = Math.max(maxHome, Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z)); });
      const far = { state: e.state, d: +Math.hypot(e.pos.x - p.x, e.pos.z - p.z).toFixed(1) };
      // she walks up to 5 m of it and waits: an angry one comes for her (it does not walk home past her)
      const a = Math.atan2(p.x - e.pos.x, p.z - e.pos.z); p.x = e.pos.x + Math.sin(a) * 5; p.z = e.pos.z + Math.cos(a) * 5; p.y = g.world.ground(p.x, p.z);
      let fought = 0; window.__step(6, .1, () => { if (!['idle', 'return', 'lurk', 'spawn'].includes(e.state)) fought++; });
      out.push({ type, lvl: e.level, far, fought, state: e.state, d: +Math.hypot(e.pos.x - p.x, e.pos.z - p.z).toFixed(1), hp: Math.round(e.hp / e.maxHp * 100), maxHome: +maxHome.toFixed(1) });
      e.dispose(); g.enemies = g.enemies.filter((x) => !x.dead); p.x = sx; p.z = sz;
    }
    // and one never struck still leaves her alone (under level 30: no fight by sight)
    const q = g.spawnEnemy('obBilly', p.x + 6, p.z, { spawnFx: false }); q.wild = true;
    let calm = true; window.__step(6, .1, () => { if (!['idle', 'return', 'lurk', 'spawn'].includes(q.state)) calm = false; });
    q.dispose();
    return { out, calm };
  });
  for (const r of R.out) ok(`#8 ${r.type} (level ${r.lvl}) struck, she backs off and comes back within 5 m: it turns on her again`, r.fought > 20, r); // (6 s at 10 steps a second: fighting most of it; a charger may stand at its leash between rushes)
  ok('#8 one she never struck still lets her pass (sub-30 passive rule kept)', R.calm, R);
}

// ======================================================== 2x: the spots, the monsters about her, the cap, the frame time
if (want('density')) {
  // round 36 (e2633f5): the same box of land held this many spots (big, small); measured with CELL 52, MINOR.cell 26
  const D = await A.page.evaluate(async () => {
    const MS = await import('/js/online/mobspots.js'), M = await import('/js/online/mobs.js');
    let big = 0, minor = 0;
    const box = [-1200, -1200, 1600, 400]; // (x0, z0, x1, z1): Elaia, Attica, the Temple of Hecate, the road to Athens
    for (let i = Math.floor(box[0] / MS.CELL); i <= Math.floor(box[2] / MS.CELL); i++) for (let j = Math.floor(box[1] / MS.CELL); j <= Math.floor(box[3] / MS.CELL); j++) { const S = MS.spotAt(i, j); if (S && S.x >= box[0] && S.x < box[2] && S.z >= box[1] && S.z < box[3]) big++; }
    for (let i = Math.floor(box[0] / MS.MINOR.cell); i <= Math.floor(box[2] / MS.MINOR.cell); i++) for (let j = Math.floor(box[1] / MS.MINOR.cell); j <= Math.floor(box[3] / MS.MINOR.cell); j++) { const S = MS.minorAt(i, j); if (S && S.x >= box[0] && S.x < box[2] && S.z >= box[1] && S.z < box[3]) minor++; }
    return { big, minor, cell: MS.CELL, mcell: MS.MINOR.cell, density: M.DENSITY ?? 1, cap: M.WILD_CAP };
  });
  console.log('      spots in the box:', JSON.stringify(D));
  const BASE = { big: +(process.env.BASE_BIG || BASE36.big), minor: +(process.env.BASE_MINOR || BASE36.minor) };
  if (BASE.big && BASE.minor) {
    const k = (D.big + D.minor) / (BASE.big + BASE.minor);
    ok('2x: about twice the spots of round 36 on the same land (1.8-2.2)', k > 1.8 && k < 2.2, { k: +k.toFixed(2), D, BASE });
  }
  // the monsters about her along a route through the fields and Attica (every spot she passes woken, day): the count, the cap
  const route = [[1050, -240], [760, -60], [560, -280], [1080, -640], [200, -420], [-300, -700], [-700, 300], [-1300, -900], [400, 900], [-900, -1700], [1500, -1500], [-1600, 1600]]; // (the fields, Attica, the halls, the Isthmus, Boeotia, the south)
  const W = await A.page.evaluate((route) => {
    const g = __g, S = g.spawner, out = [];
    S.spots.clock = () => 4242 * 90 + 5;
    for (const [x, z] of route) {
      for (const e of [...g.enemies]) e.dispose(); g.enemies = []; S.spots.state.clear();
      g.teleport(x, z); g.player.pos.set(x, g.world.ground(x, z), z); S.safe = null; // (after the teleport: it keeps the spot it lands on quiet, spawner.js safeR)
      for (let i = 0; i < 30; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
      out.push(S.wild().filter((e) => !e._netSpawned).length);
    }
    return out;
  }, route);
  const sum = W.reduce((a, b) => a + b, 0);
  console.log('      wild monsters about her along the route:', JSON.stringify(W), 'sum', sum);
  const BASEW = +(process.env.BASE_WILD || BASE36.wild);
  if (BASEW) ok('2x: about twice the monsters about her along the route (1.6-2.4 x round 36)', sum / BASEW > 1.6 && sum / BASEW < 2.4, { sum, base: BASEW, k: +(sum / BASEW).toFixed(2) });
  ok('2x: never past the wild cap', W.every((n) => n <= D.cap), { W, cap: D.cap });
  // the frame time with the cap full (Lerna by Argos at night, everything woken), against 110 monsters (round 36's cap)
  const F = await A.page.evaluate(async (cap) => {
    const g = __g, S = g.spawner, P = (await import('/js/terrain.js')).PLACES.argos;
    for (const e of [...g.enemies]) e.dispose(); g.enemies = []; S.spots.state.clear();
    const x = P.x + 120, z = P.z + 60; g.teleport(x, z); g.player.pos.set(x, g.world.ground(x, z), z);
    const types = ['obFieldRat', 'obBilly', 'obGoose', 'obOliveBoar', 'obOliveCrow'];
    const fill = (n) => { for (const e of [...g.enemies]) e.dispose(); g.enemies = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 6 + Math.sqrt(i) * 5; const e = g.spawnEnemy(types[i % types.length], x + Math.sin(a) * r, z + Math.cos(a) * r, { spawnFx: false }); e.wild = true; } };
    g.paused = true;
    // a hand-stepped frame's monster work: every monster's update (the game's own JS), the median of 30 frames (the draw is not
    // timed: on this machine's swiftshader, with other work running, a draw's time is noise)
    const med = (a) => { a.sort((x, y) => x - y); return +a[Math.floor(a.length / 2)].toFixed(2); };
    const ms = async (n) => {
      fill(n); await new Promise((r) => setTimeout(r, 300));
      const up = [];
      for (let k = 0; k < 30; k++) {
        const t = performance.now(); for (const e of g.enemies) if (!e.dead) { try { e.update(1 / 60); } catch { /* */ } } up.push(performance.now() - t);
      }
      return { n, update: med(up) };
    };
    const r = { m0: await ms(0), m110: await ms(110), mcap: await ms(cap) };
    for (const e of [...g.enemies]) e.dispose(); g.enemies = [];
    return r;
  }, D.cap);
  console.log('      a frame with 0 / 110 / ' + D.cap + ' monsters about her (median ms of their updates):', JSON.stringify(F));
  ok('2x: the frame with the cap full is measured (printed above), its monsters\' updates under 1.9x those of 110 (linear: 1.64x)', F.mcap.update > 0 && F.mcap.update <= Math.max(1, F.m110.update) * 1.9, F);
}

ok('no page errors', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors][0]?.slice(0, 300));
await A.ctx.close(); await B.ctx.close();
await browser.close(); server.close();
console.log(`ONLINE MOBS R36: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
