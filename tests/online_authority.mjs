// BETA ONLINE: one runner for every shared monster (js/online/authority.js). Roy 28.10: "There must be no situation where one
// player sees something and another doesn't, for everything shared: bosses, mini bosses, monsters, atmosphere, weather, each
// other's HP, animations: everything core."
// Two game pages (players A and B: A has the lower character id, so A runs what both have) on the stand-in Realtime server of
// tests/online_sync.mjs (the same stub: every broadcast really signed and checked):
//   a. the same spot monsters on both, run by A, shown on B (copies: no mind of their own)
//   b. one of them chases B (B struck it): on both pages at the same place (within a few metres: B draws it a moment behind)
//      and after the same player; its blows land on B's hero (sent to B, applied by B's game)
//   c. hit points: A's blow shows on B, B's blow is settled by A and shows on both
//   d. every nearby player's HP is synced (rt.players, for the party frame) but NOT drawn over their head (Roy 3.11: names only)
//   e. hand over: A's tab hidden -> B runs it from where it was; A back -> A runs it again
//   f. a boss cave: both in it meet the same keeper, its one health bar, its fight shown on both
//   f2. Roy 28.10 (MapleStory): a boss both hurt drops ONE loot set, the killer's (B's blow: B's page drops it, A's none;
//      A sees B's; both get the EXP; A's first-kill Epic still waits for a kill of her own)
//   g. a regular cave: the same monsters (names, kinds) for both; one A kills is gone on B
//   g2. the caves' 15-minute cycle (Roy 28.10): kills stay down for the cycle for one who comes in later with nobody
//      inside (the server's list: here a stand-in in this file with the migration's rules, online/cavecycle.js)
//   g3. ...and with someone inside (their page tells hers: the server silent)
//   h. the owner leaves (A disconnects): B takes the monsters over at once
//   i. bandwidth: messages and bytes a second while a fight goes on (printed)
//   j. the campaign: no authority, no names, the monsters' own update
//   PORT=9731 node tests/online_authority.mjs     (serves this folder itself on PORT)
// Prints one line per check and "ONLINE AUTHORITY: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { devCaveServer } = await import(path.join(ROOT, 'js/online/cavecycle.js'));
let CYCLE = 4242, CAVE_OFF = false; const CAVESRV = devCaveServer({ now: () => CYCLE * 900 + 1 }); // (the caves' server: the cycle the pages are told it is)
const PORT = +(process.env.PORT || 9731);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_authority';
await mkdir(OUT, { recursive: true });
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
  if (fn === 'cave_kills' || fn === 'cave_kills_add') { counts['rpc_' + fn] = (counts['rpc_' + fn] || 0) + 1; return CAVE_OFF ? null : CAVESRV.rpc(fn, a).catch((e) => ({ error: e.code })); }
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
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
await Promise.all([ready(A.page), ready(B.page)]);
console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
await A.page.evaluate(() => { __g.godmode = true; });
const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth), other, 240);
ok('both see each other, and the authority layer is in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));

// ======================================================== a. the same spot monsters, run by A, shown on B
const SPOT = await A.page.evaluate(async () => { const T = await import('/js/terrain.js'), MS = await import('/js/online/mobspots.js'); const e = T.PLACES.elaia; const all = MS.allSpots().filter((q) => Math.hypot(q.x - e.x, q.z - e.z) > 700 && Math.hypot(q.x - e.x, q.z - e.z) < 1400); const q = all[Math.floor(all.length / 2)]; return { x: q.x + 55, z: q.z + 10 }; });
const GEN_SEC = Math.floor(Date.now() / 1000);
const fill = (P, dx) => P.page.evaluate(async ({ x, z, sec, dx }) => {
  const g = __g, S = g.spawner, Z = await import('/js/online/zonecount.js'); Z.fakePlayers(2);
  S.spots.clock = () => sec;
  for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); S.spots.state.clear(); S.safe = null;
  g.teleport(x + dx, z); g.player.pos.set(x + dx, g.world.ground(x + dx, z), z);
  const net = S.spots.net, others = net?.others; if (net) net.others = () => [];
  for (let i = 0; i < 60; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
  if (net) net.others = others;
  return g.enemies.filter((e) => e.netId && !e.dead && Math.hypot(e.home.x - x, e.home.z - z) < 110).map((e) => e.netId).sort(); // (the spots both have up: near them both)
}, { ...SPOT, sec: GEN_SEC, dx });
const [la, lb] = [await fill(A, 0), await fill(B, 4)];
let both = la.filter((i) => lb.includes(i));
console.log('      named monsters A:', la.length, 'B:', lb.length, 'on both:', both.length, 'only A:', la.filter((i) => !lb.includes(i)).join(' '), 'only B:', lb.filter((i) => !la.includes(i)).join(' '));
await sleep(6000);
// a spot only one page woke (its wild cap, a step nearer): the other makes its monsters from the runner's word (the union)
const nearSpot = (P) => P.page.evaluate(({ x, z }) => __g.enemies.filter((e) => e.netId && !e.dead && Math.hypot(e.pos.x - x, e.pos.z - z) < 90).map((e) => e.netId).sort(), SPOT);
const [na, nb] = await Promise.all([nearSpot(A), nearSpot(B)]);
both = na.filter((i) => nb.includes(i));
ok('a. the same named monsters on both pages (within 90 m)', both.length >= 3 && both.length === na.length && both.length === nb.length, { a: na.length, b: nb.length, both: both.length, onlyA: na.filter((i) => !nb.includes(i)), onlyB: nb.filter((i) => !na.includes(i)) });
const own = (P) => P.page.evaluate((ids) => { const out = {}; for (const id of ids) { const e = __g.netAuth.byNet.get(id); if (e && !e.dead) out[id] = { own: e._n.own, owner: __g.netAuth.ownerOf(e), ty: e.type, nx: Math.round(e._n.next - performance.now()), dm: Math.round(e._n.dm), age: Math.round(performance.now() - e._n.recv), x: Math.round(e.pos.x), z: Math.round(e.pos.z), sp: !!e._n.sp, ns: !!e._netSpawned }; } return out; }, both);
let oa, ob, runA = 0, copyB = 0;
for (let i = 0; i < 12; i++) { // (the pages run a few frames a second here: a hand-over settles within a frame or two of a word)
  [oa, ob] = await Promise.all([own(A), own(B)]);
  runA = Object.values(oa).filter((x) => x.own).length; copyB = Object.values(ob).filter((x) => !x.own && x.owner === ID.A).length;
  if (runA >= both.length - 1 && copyB >= both.length - 1) break; await sleep(1000);
}
const fps = await Promise.all([A, B].map((P) => P.page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); }; requestAnimationFrame(f); }))));
console.log('      frames a second (A, B):', JSON.stringify(fps));
ok('a. A runs them (the lower id), B shows them as copies of A\'s', runA >= both.length - 1 && copyB >= both.length - 1, { runA, copyB, n: both.length, notCopyB: Object.entries(ob).filter(([, x]) => x.own || x.owner !== ID.A).map(([i, x]) => [i, x, oa[i]]) });

// ======================================================== b. one chases B: the same place on both, after B, its blows on B
await B.page.evaluate(() => { const H = __g.hero; H.maxHp = H.hp = 1e6; __g.godmode = false; });
const VICTIM = await B.page.evaluate((ids) => {
  const p = __g.player.pos, list = ids.map((id) => __g.netAuth.byNet.get(id)).filter((e) => e && !e.dead && !e.elite && !e.T.ranged && !e.T.turret && !e.T.flying);
  list.sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z));
  const e = list[0]; if (!e) return null;
  { const mates = __g.enemies.filter((o) => o !== e && !o.dead && !o.flying && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > 2.5 && Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 8), m = mates[0]?.pos || e.home, x = m.x + .5, z = m.z; __g.player.pos.set(x, __g.world.ground(x, z), z); } // (B walks up to it, onto ground a monster stood on: a blow from afar it would soon give up on)
  e.damage(1, __g.player.pos.clone(), { noLevel: true }); // (struck: it turns on B)
  return { id: e.netId, type: e.type, d: Math.round(Math.hypot(e.pos.x - p.x, e.pos.z - p.z)) };
}, both);
console.log('      the victim:', JSON.stringify(VICTIM));
const hp0 = await B.page.evaluate(() => __g.hero.hp);
const s0 = { ...counts.ev }, b0 = counts.bytes, st0 = await A.page.evaluate(() => ({ ...__g.netAuth.stats })), tm0 = Date.now();
await sleep(9000);
const look = (P) => P.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); if (!e) return null; return { x: e.pos.x, z: e.pos.z, hp: e.hp, maxHp: e.maxHp, state: e.state, own: e._n.own, focus: e._n.focus, dead: e.dead, anim: { moving: !!e.anim.moving, attackT: e.anim.attackT, windup: e.anim.windup } }; }, VICTIM?.id);
const posB = () => B.page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
let [va, vb] = await Promise.all([look(A), look(B)]); const pb = await posB();
const gap = va && vb ? Math.hypot(va.x - vb.x, va.z - vb.z) : 99, toB = vb ? Math.hypot(vb.x - pb.x, vb.z - pb.z) : 99;
ok('b. A runs it and it is after B (B struck it)', !!va && va.own && va.focus === ID.B && !!vb && !vb.own, { va, vb });
ok('b. it came to B: on both pages beside B (its pack crowds round her too)', va && vb && Math.hypot(va.x - pb.x, va.z - pb.z) < 8 && toB < 8, { a: va && Math.hypot(va.x - pb.x, va.z - pb.z).toFixed(1), b: toB.toFixed(1) });
// the same place: sampled several times while it fights (B draws it a moment behind A)
let worst = 0, n = 0;
for (let i = 0; i < 6; i++) { [va, vb] = await Promise.all([look(A), look(B)]); if (va && vb && !va.dead) { worst = Math.max(worst, Math.hypot(va.x - vb.x, va.z - vb.z)); n++; } await sleep(700); }
ok('b. at the same place on both pages while it fights (within 2.5 m)', n >= 4 && worst < 2.5, { worst: +worst.toFixed(2), samples: n, first: +gap.toFixed(2) });
await until(A.page, (h0) => __g.netAuth.stats.hits > h0, st0.hits, 20); // (a few frames a second here: give it time to land one)
const hp1 = await B.page.evaluate(() => __g.hero.hp);
const hitsA = (await A.page.evaluate(() => __g.netAuth.stats.hits)) - st0.hits;
ok('b. its blows land on B: A sends them, B\'s own game takes them off B\'s hero', hp1 < hp0 && hitsA > 0, { before: hp0, after: hp1, hitsA });
// bandwidth while it fought
const st1 = await A.page.evaluate(() => ({ ...__g.netAuth.stats })), secs = (Date.now() - tm0) / 1000;
const ms = (counts.ev.ms || 0) - (s0.ms || 0), all = counts.bc - Object.values(s0).reduce((a, b) => a + b, 0);
const bw = { secs: +secs.toFixed(1), msPerSec: +(ms / secs).toFixed(2), aSent: st1.sent - st0.sent, aBytesPerSec: Math.round((st1.bytes - st0.bytes) / secs), aEntries: st1.entries - st0.entries, allMsgsPerSec: +(all / secs).toFixed(2), wireBytesPerSec: Math.round((counts.bytes - b0) / secs), hits: st1.hits - st0.hits };
console.log('      bandwidth during the fight:', JSON.stringify(bw));
ok('i. bandwidth: monster state at most ~8 messages a second from the runner', bw.msPerSec > .5 && bw.msPerSec <= 8.5, bw);

// ======================================================== c. hit points: the same on both
const hA = await A.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); const h0 = e.hp; e.damage(Math.max(2, Math.round(e.maxHp * .1)), __g.player.pos.clone(), { noLevel: true }); return { h0, h1: e.hp }; }, VICTIM.id);
await sleep(1800);
[va, vb] = await Promise.all([look(A), look(B)]);
ok('c. A\'s blow: the same hit points on B', va && vb && Math.abs(va.hp - vb.hp) <= 1 && va.hp < hA.h0, { a: va?.hp, b: vb?.hp, hA });
const hB = await B.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); const h0 = e.hp; e.damage(Math.max(2, Math.round(e.maxHp * .1)), __g.player.pos.clone(), { noLevel: true }); return { h0, h1: e.hp, took: h0 - e.hp }; }, VICTIM.id);
await sleep(1800);
const va2 = await look(A), vb2 = await look(B);
ok('c. B\'s blow: settled by A (A\'s copy loses it too), the same on both', va2 && vb2 && va2.hp < va.hp && Math.abs(va2.hp - vb2.hp) <= 1, { aBefore: va.hp, aAfter: va2?.hp, b: vb2?.hp, hB });

// ======================================================== d. every nearby player's HP over their head
const pA = await A.page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
await B.page.evaluate(({ x, z }) => { const H = __g.hero; H.hp = Math.round(H.maxHp * .5); __g.player.pos.set(x + 3, __g.world.ground(x + 3, z), z); }, pA); await sleep(2500); // (B beside A, half her life gone) // (B hurt: half her life, as A should see it)
const tag = (P, id) => P.page.evaluate((id) => { const T = __rt.layer.overhead.tags.get(id), pl = __rt.players().get(id); return T ? { hidden: T.el.hidden, bar: !!T.el.querySelector('.rt-hp'), party: T.el.classList.contains('party'), hp: pl ? pl.hp / pl.maxHp : null } : null; }, id);
await sleep(600);
const tagUp = (P, id, hurt) => until(P.page, ({ id, hurt }) => { const T = __rt.layer.overhead.tags.get(id), pl = __rt.players().get(id); return !!T && !T.el.hidden && !!pl && (!hurt || pl.hp / pl.maxHp < 1); }, { id, hurt }, 20);
await Promise.all([tagUp(B, ID.A, false), tagUp(A, ID.B, true)]);
const tb = await tag(B, ID.A), ta = await tag(A, ID.B);
ok('d. the other\'s HP is still synced (rt.players) but no bar is drawn over the head (Roy 3.11: names only)', tb && ta && !tb.bar && !ta.bar && !tb.party && !ta.party && ta.hp < 1, { onB: tb, onA: ta });

// ======================================================== e. A's tab hidden: B runs it; A back: A again
const hide = (P, h) => P.page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, h);
await B.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); if (!e) return; const x = e.pos.x + 1.5, z = e.pos.z; __g.player.pos.set(x, __g.world.ground(x, z), z); e.damage(1, __g.player.pos.clone(), { noLevel: true }); }, VICTIM.id); await sleep(1500); // (B back at it, a blow: it turns on her again)
await hide(A, true);
const tookB = await until(B.page, (id) => { const e = __g.netAuth.byNet.get(id); return !!e && !e.dead && e._n.own; }, VICTIM.id, 20);
await sleep(3000);
await until(A.page, (id) => { const e = __g.netAuth.byNet.get(id); return !e || e.dead || !e._n.own; }, VICTIM.id, 15);
const e1 = await look(B), ea = await look(A);
ok('e. A\'s tab hidden: B takes it over (runs it), and A shows B\'s', tookB && e1 && !e1.dead && ea && !ea.own, { b: e1, a: ea && { own: ea.own } });
const bpos = [];
for (let i = 0; i < 4; i++) { const v = await look(B); if (v) bpos.push([v.x, v.z, v.state, v.anim.attackT]); await sleep(500); }
ok('e. under B it goes on fighting (its mind runs on B)', bpos.length >= 3 && bpos.some((p) => p[2] !== 'idle'), bpos);
await hide(A, false);
const backA = await until(A.page, (id) => { const e = __g.netAuth.byNet.get(id); return !!e && (e.dead || e._n.own); }, VICTIM.id, 20);
await sleep(2500);
const e2 = await look(B);
ok('e. A back in view: A runs it again (lowest id), B follows', backA && (!e2 || e2.dead || !e2.own), { b: e2 && { own: e2.own } });

// ======================================================== k. drops (Roy 28.10, MapleStory): on the ground for all, the killer's for a while, a quest's hers alone
for (const P of [A, B]) await P.page.evaluate(() => { __rt.layer.loot.LOOT.own = 4; }); // (the killer's window, short for the test)
const KD = await A.page.evaluate(async (ids) => {
  const W = await import('/js/weapons.js'), Q = Object.keys(W.ITEMS).find((k) => W.ITEMS[k].kind === 'quest');
  const e = ids.map((id) => __g.netAuth.byNet.get(id)).find((x) => x && !x.dead && x._n.own); if (!e) return null;
  const before = [...__rt.layer.loot.live.keys()];
  e.drop = [['wool', 3], [Q, 1]]; e.damage(e.hp + 50, __g.player.pos.clone(), { noLevel: true });
  await new Promise((r) => setTimeout(r, 300));
  const mine = __g.pickups.filter((L) => L.id === 'wool' || L.id === Q).map((L) => ({ id: L.id, x: L.pos.x, z: L.pos.z, net: L.net?.i || null }));
  return { id: e.netId, Q, x: e.pos.x, z: e.pos.z, mine, before };
}, both.concat(VICTIM ? [VICTIM.id] : []));
ok('k. A kills one: its drops lie on A (the quest item too, unsent)', !!KD && KD.mine.some((d) => d.id === 'wool' && d.net) && KD.mine.some((d) => d.id === KD.Q && !d.net), KD);
const lootOn = (P) => P.page.evaluate((Q) => ({ wool: __g.pickups.filter((L) => L.id === 'wool').map((L) => ({ x: L.pos.x, z: L.pos.z, net: L.net?.i || null, o: L.net?.o })), quest: __g.pickups.filter((L) => L.id === Q).length, have: __g.hero.items?.wool || 0 }), KD?.Q);
await B.page.evaluate(({ x, z }) => { __g.player.pos.set(x + 1, __g.world.ground(x + 1, z), z); }, KD || { x: 0, z: 0 }); // (B right beside it)
await until(B.page, () => __g.pickups.some((L) => L.id === 'wool' && L.net), null, 15);
const lb0 = await lootOn(B), wA = KD?.mine.find((d) => d.id === 'wool' && d.net), wB = lb0.wool.find((d) => d.net === wA?.net);
ok('k. B sees the same drop at the same place, A\'s, and not the quest item', !!wB && Math.hypot(wB.x - wA.x, wB.z - wA.z) < .3 && wB.o === ID.A && lb0.quest === 0, { onB: lb0, onA: wA });
await sleep(1500);
const lb1 = await lootOn(B);
ok('k. B cannot pick it up in the killer\'s window', lb1.wool.some((d) => d.net === wA?.net) && lb1.have === lb0.have, lb1);
await B.page.evaluate(({ x, z }) => { __g.player.pos.set(x, __g.world.ground(x, z), z); }, wA || { x: 0, z: 0 });
const gotB = await until(B.page, (n) => (__g.hero.items?.wool || 0) >= n + 3, lb0.have, 20);
const goneA = await until(A.page, (i) => !__g.pickups.some((L) => L.net?.i === i), wA?.net, 10);
ok('k. after it, B picks it up: B has it, and it is gone on A too', gotB && goneA, { gotB, goneA, have: (await lootOn(B)).have, was: lb0.have });

// ======================================================== f. a boss cave: the same keeper, one health bar
for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; __g.netAuth.caveEpoch = () => 4242; for (const e of __g.enemies) if (e.wild) e.dispose(); });
const enterBoss = (P) => P.page.evaluate(() => { const c = __g.bossCaves.byId('kithairon'); __g.teleport(c.x, c.z); return __g.bossCaves.enter('kithairon'); });
await Promise.all([enterBoss(A), enterBoss(B)]);
const inBoss = (P) => until(P.page, () => __g.world.realm?.id === 'interior:cave:boss_kithairon' && !!__g.bossCaves.boss() && !__g.interiors.busy, null, 120);
ok('f. both are in the boss cave', (await Promise.all([inBoss(A), inBoss(B)])).every(Boolean));
// caves2 (Roy 19.11, CHANGE_LEDGER "Caves: bigger, wider..."; distances x1.2-1.3) put the keeper ~155 m from the way in, past
// AUTH.near (150 m: a runner sends a monster only to players within that of it), so two players standing at the entrance each
// keep an idle keeper of their own until they walk in. Both step 40 m down the hall toward it, to where the old cave had them.
for (const P of [A, B]) await P.page.evaluate(() => { const g = __g, b = g.bossCaves.boss(), p = g.player.pos, dx = b.pos.x - p.x, dz = b.pos.z - p.z, d = Math.hypot(dx, dz) || 1, k = Math.max(0, Math.min(1, (d - 115) / d)); p.set(p.x + dx * k, p.y, p.z + dz * k); p.y = g.world.ground(p.x, p.z); });
await until(B.page, () => { const b = __g.bossCaves.boss(); return !!b?._n && !b._n.own; }, null, 30);
const boss = (P) => P.page.evaluate(() => { const b = __g.bossCaves.boss(); return b && { id: b.netId, hp: b.hp, maxHp: b.maxHp, own: b._n?.own, engaged: !!b.engaged, bar: !!b.ui && !b.ui.hidden, state: b.state, x: b.pos.x, z: b.pos.z }; });
let [ka, kb] = await Promise.all([boss(A), boss(B)]);
ok('f. the same keeper (one name) on both, run by A, a copy on B', ka?.id && ka.id === kb?.id && ka.own && !kb.own, { ka, kb });
await A.page.evaluate(() => { const b = __g.bossCaves.boss(); b.damage(Math.round(b.maxHp * .08), __g.player.pos.clone(), { noLevel: true }); });
await sleep(2000);
[ka, kb] = await Promise.all([boss(A), boss(B)]);
ok('f. A strikes it: the same health bar on B, the fight shown on B (its bar up)', ka && kb && Math.abs(ka.hp - kb.hp) <= 1 && ka.hp < ka.maxHp && kb.engaged && kb.bar, { ka, kb });
const kbHp = kb.hp;
await B.page.evaluate(() => { const b = __g.bossCaves.boss(); b.damage(Math.round(b.maxHp * .08), __g.player.pos.clone(), { noLevel: true }); });
await sleep(2000);
[ka, kb] = await Promise.all([boss(A), boss(B)]);
ok('f. B strikes it: A settles it, one bar on both (no "bcd" double count)', ka && kb && ka.hp < kbHp - 1 && Math.abs(ka.hp - kb.hp) <= 1 && !(counts.ev.bcd > 0), { ka, kb, bcd: counts.ev.bcd || 0 });
await sleep(2500);
[ka, kb] = await Promise.all([boss(A), boss(B)]);
ok('f. it fights at the same place on both', ka && kb && Math.hypot(ka.x - kb.x, ka.z - kb.z) < 3, { a: [ka?.x, ka?.z], b: [kb?.x, kb?.z], state: [ka?.state, kb?.state] });
// f2. one loot set: B lands the killing blow (on her copy: A runs it), A hurt it too
const lootSt = (P) => P.page.evaluate(() => ({ ...__rt.layer.loot.stats, exp: __g.hero.exp, lvl: __g.hero.level, first: __g.flags.bcKill_kithairon || 0, net: __g.pickups.filter((L) => L.net).length }));
const [la0, lb0k] = await Promise.all([lootSt(A), lootSt(B)]);
const held = await B.page.evaluate(() => { const b = __g.bossCaves.boss(); b.damage(b.hp + b.maxHp, __g.player.pos.clone(), { noLevel: true }); return { dead: b.dead, hp: b.hp }; });
ok('f2. B\'s killing blow on her copy does not fell it on her page by itself (its runner settles it)', !held.dead && held.hp >= 1, held);
const fell = (P) => until(P.page, () => !__g.bossCaves.boss(), null, 30);
ok('f2. the boss falls on both', (await Promise.all([fell(A), fell(B)])).every(Boolean));
await sleep(3000);
const [la1, lb1k] = await Promise.all([lootSt(A), lootSt(B)]);
const grew = (x, y) => y.lvl > x.lvl || y.exp > x.exp;
ok('f2. ONE loot set: B (the killer) made the drops, A made none of it', lb1k.made > lb0k.made && la1.made === la0.made && la1.muted > la0.muted, { a: [la0.made, la1.made, la1.muted - la0.muted], b: [lb0k.made, lb1k.made] });
ok('f2. A sees B\'s drops (owned by B for the owner window)', la1.shown >= la0.shown + (lb1k.made - lb0k.made) && await A.page.evaluate((b) => __g.pickups.some((L) => L.net && L.net.o === b), ID.B), { shown: la1.shown - la0.shown, made: lb1k.made - lb0k.made });
ok('f2. both got the EXP', grew(la0, la1) && grew(lb0k, lb1k), { a: [la0.lvl, la0.exp, la1.lvl, la1.exp], b: [lb0k.lvl, lb0k.exp, lb1k.lvl, lb1k.exp] });
ok('f2. the kill is B\'s (her first-kill count); A\'s first-kill Epic still waits', lb1k.first === lb0k.first + 1 && la1.first === la0.first, { a: [la0.first, la1.first], b: [lb0k.first, lb1k.first] });
for (const P of [A, B]) await P.page.evaluate(() => __g.interiors.leave());
await Promise.all([A, B].map((P) => until(P.page, () => !__g.world.realm && !__g.interiors.busy, null, 90)));

// ======================================================== g. a regular cave: the same monsters for both
const CAVE = await A.page.evaluate(() => { const p = __g.player.pos; const c = (__g.caves || []).filter((c) => !c.den && !c.boss && c.kind !== 'boss' && !/^boss_/.test(c.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; return c ? c.id : null; });
const enterCave = (P) => P.page.evaluate((id) => { const c = __g.caves.find((q) => q.id === id); __g.teleport(c.x, c.z); return __g.interiors.enterCave(c); }, CAVE);
await Promise.all([enterCave(A), enterCave(B)]);
const inCave = (P) => until(P.page, (id) => __g.world.realm?.id === 'interior:cave:' + id && !__g.interiors.busy && __g.enemies.some((e) => e.netId), CAVE, 120);
ok('g. both in the same cave (' + CAVE + ')', (await Promise.all([inCave(A), inCave(B)])).every(Boolean));
await sleep(3500);
const cave = (P) => P.page.evaluate(() => { const p = __g.player.pos; return __g.enemies.filter((e) => e.netId && !e.dead).map((e) => [e.netId, e.type, e._n ? (e._n.own ? 'own' : 'copy') : '-', Math.round(Math.hypot(e.pos.x - p.x, e.pos.z - p.z))]).sort(); });
let [ca, cb] = await Promise.all([cave(A), cave(B)]);
const same = ca.filter(([i, t]) => cb.some(([j, u]) => i === j && t === u)).length;
ok('g. the same monsters in it (names and kinds) for both', ca.length >= 3 && same === ca.length && cb.length === ca.length, { a: ca.slice(0, 5), b: cb.slice(0, 5), n: [ca.length, cb.length], same });
// (caves2, Roy 19.11: the caves are bigger, and a runner sends a monster only to players within AUTH.near = 150 m of it: the ones
// deeper in than that are each page's own until she walks in. B shows A's for every monster within 140 m of her.)
const cbNear = cb.filter((x) => x[3] <= 140);
ok('g. A runs them, B shows them (those within 140 m of her)', ca.every((x) => x[2] === 'own') && cbNear.length >= 3 && cbNear.filter((x) => x[2] === 'copy').length >= cbNear.length - 1, { a: ca.map((x) => x[2]), b: cb.map((x) => x[2] + '@' + x[3]) });
const kill = await A.page.evaluate(() => { const e = __g.enemies.find((x) => x.netId && !x.dead); e.damage(9e9, __g.player.pos.clone(), { noLevel: true }); return e.netId; });
ok('g. one A kills is gone on B too', await until(B.page, (id) => !__g.enemies.some((e) => e.netId === id && !e.dead), kill, 20), kill);
// g2. B goes; A kills two more and goes too (nobody inside); B, knowing nothing of it (her own record wiped), comes back alone
const live = (P) => P.page.evaluate(() => __g.enemies.filter((e) => e.netId && !e.dead && !e.animal).map((e) => e.netId).sort());
const outOf = (P) => P.page.evaluate(() => __g.interiors.leave()).then(() => until(P.page, () => !__g.world.realm && !__g.interiors.busy, null, 90));
await outOf(B);
const kill2 = await A.page.evaluate(() => { const L = __g.enemies.filter((x) => x.netId && !x.dead).slice(0, 2); for (const e of L) e.damage(9e9, __g.player.pos.clone(), { noLevel: true }); return L.map((e) => e.netId); });
let srv = 0; for (let i = 0; i < 40 && srv < 3; i++) { await sleep(500); srv = (await CAVESRV.rpc('cave_kills', { p_cave: CAVE, p_cycle: CYCLE })).length; }
ok('g2. the cycle\'s kills reach the server (the page that ran them tells it)', srv >= 3, { srv, rpc: counts.rpc_cave_kills_add });
const aliveA = await live(A);
await outOf(A);
await B.page.evaluate((id) => { delete __g.flags.caveKills?.[id]; __g.caveNet.cache.clear(); }, CAVE);
await enterCave(B); await inCave(B);
await until(B.page, (n) => __g.enemies.filter((e) => e.netId && !e.dead && !e.animal).length === n, aliveA.length, 20);
let lbx = await live(B);
ok('g2. late, with nobody inside: the ones killed this cycle stay down for her (the server\'s list)', lbx.length === aliveA.length && ![kill, ...kill2].some((i) => lbx.includes(i)), { b: lbx.length, a: aliveA.length, killed: [kill, ...kill2] });
// g3. A comes in too; B goes; A kills two more with the server silent; B (her record wiped again) comes back while A is inside
CAVE_OFF = true;
await enterCave(A); await inCave(A); await sleep(2500);
await outOf(B);
const kill3 = await A.page.evaluate(() => { const L = __g.enemies.filter((x) => x.netId && !x.dead).slice(0, 2); for (const e of L) e.damage(9e9, __g.player.pos.clone(), { noLevel: true }); return L.map((e) => e.netId); });
await sleep(1500);
const aliveA3 = await live(A);
await B.page.evaluate((id) => { delete __g.flags.caveKills?.[id]; __g.caveNet.cache.clear(); }, CAVE);
await enterCave(B); await inCave(B);
const same3 = await until(B.page, (want) => { const l = __g.enemies.filter((e) => e.netId && !e.dead && !e.animal).map((e) => e.netId).sort(); return l.length === want.length && l.every((x, i) => x === want[i]); }, aliveA3, 30);
lbx = await live(B);
ok('g3. late, with A inside (the server silent): A\'s page tells hers, the same ones down on both', same3 && !kill3.some((i) => lbx.includes(i)), { b: lbx.length, a: aliveA3.length, kill3 });
CAVE_OFF = false;

// ======================================================== h. the owner leaves: B takes them over at once
await A.page.evaluate(() => __rt.disconnect());
const tookAll = await until(B.page, () => { const L = __g.enemies.filter((e) => e._n && !e.dead); return L.length > 0 && L.every((e) => e._n.own); }, null, 15);
ok('h. A leaves: B runs every monster of the cave (no frozen copies)', tookAll, await B.page.evaluate(() => __g.enemies.filter((e) => e._n && !e.dead).map((e) => [e.netId, e._n.own])));
ok('no page errors (online)', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors][0]?.slice(0, 300));
console.log('      messages by event:', JSON.stringify(counts.ev), 'bytes by event:', JSON.stringify(Object.fromEntries(Object.entries(counts).filter(([k]) => k.startsWith('b_')))));
await A.ctx.close(); await B.ctx.close();

// ======================================================== j. the campaign as before
{
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en`, { timeout: 300000 });
  await ready(page);
  const c = await page.evaluate(async (spot) => {
    const g = __g, S = g.spawner; await new Promise((r) => setTimeout(r, 1500));
    g.teleport(spot.x, spot.z); await new Promise((r) => setTimeout(r, 3000));
    for (let i = 0; i < 200; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
    const live = g.enemies.filter((x) => !x.dead);
    return { auth: !!g.netAuth, layer: !!window.__rt, n: live.length, named: live.filter((x) => x.netId || x._n).length, ownUpdate: live.filter((x) => Object.prototype.hasOwnProperty.call(x, 'update')).length, loaded: performance.getEntriesByType('resource').some((r) => /authority\.js/.test(r.name)) };
  }, SPOT);
  ok('j. campaign: no authority layer (never loaded), no named monsters, every monster runs its own update', !c.auth && !c.layer && !c.loaded && c.n > 3 && c.named === 0 && c.ownUpdate === 0, c);
  const cv = await page.evaluate(async () => { const c = (__g.caves || []).find((q) => !q.den && !/^boss_/.test(q.id)); __g.teleport(c.x, c.z); await __g.interiors.enterCave(c); for (let i = 0; i < 200 && (__g.interiors.busy || !__g.world.realm); i++) await new Promise((r) => setTimeout(r, 250)); const n = __g.enemies.filter((e) => !e.dead); return { realm: __g.world.realm?.id, n: n.length, named: n.filter((e) => e.netId).length, runs: c.runs }; });
  ok('j. campaign caves: drawn per visit as before (no names, the visit counted)', cv.realm && cv.n > 0 && cv.named === 0 && cv.runs >= 1, cv);
  ok('j. no page errors (campaign)', !errors.length, errors[0]?.slice(0, 300));
  await ctx.close();
}
await browser.close(); server.close();
console.log(`ONLINE AUTHORITY: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
