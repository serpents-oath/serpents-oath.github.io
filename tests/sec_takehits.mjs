// F-03-01 / F-03-06 (audit): the blows another page says it landed on MY hero (authority.js takeHits) are vetted by
// js/online/hitguard.js: the sender must be a known peer near the blow and me, within a rate and a per-blow size derived from
// the monster level; the lethal pierce+boss path needs the same and an origin near me. Rejections are silent and counted
// (netAuth.stats.drop). Honest hits must still land exactly as before.
//   1. unit (node, no browser): vetHit on honest and forged entries
//   2. two game pages on the stand-in server of tests/online_authority.mjs: A sends honest and forged 'ms' h entries to B
//   PORT=9741 node tests/sec_takehits.mjs     (serves this folder itself; one Chromium, two pages)
// Prints PASS/FAIL per check and "SEC TAKEHITS: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9741);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/sec_takehits';
await mkdir(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
// ======================================================== 1. unit: vetHit
const { vetHit, newBuckets, GUARD } = await import(path.join(ROOT, 'js/online/hitguard.js'));
const { monsterDmgLevel } = await import(path.join(ROOT, 'js/pacing.js'));
{
  const me = { x: 100, z: 100, level: 40 }, peer = { x: 104, z: 100, level: 40 }, mon = { x: 108, z: 100, level: 40 };
  const run = (h, o = {}) => vetHit({ h, id: o.id || 'A', now: o.now ?? 1000, buckets: o.buckets || newBuckets(), sender: 'sender' in o ? o.sender : peer, me, mon: 'mon' in o ? o.mon : mon });
  const H = (o = {}) => ['me', 'n:x', o.amt ?? 12, o.ox ?? 108, o.oz ?? 100, o.fl ?? 0, 0, 0, 0, 0, o.lv ?? 40];
  const a = run(H());
  ok('unit: an honest blow passes with its amount and level untouched', a.ok && a.base === 12 && a.lv === 40, a);
  ok('unit: an unknown sender is dropped (peer)', run(H(), { sender: null }).why === 'peer');
  ok('unit: a sender 900 m away is dropped (range)', run(H(), { sender: { x: 1000, z: 100, level: 40 } }).why === 'range');
  ok('unit: a blow whose origin is far from the sender is dropped (range)', run(H({ ox: 900 })).why === 'range');
  ok('unit: a runner 150 m from its monster (the far end of AUTH.dropR) and me still passes', run(H(), { sender: { x: 250, z: 100, level: 40 }, mon: { x: 258, z: 100, level: 40 } }).why === 'range' ? false : true);
  const big = run(H({ amt: 1e7 }));
  ok('unit: 1e7 is capped to the level bound, not applied', big.ok && big.base <= monsterDmgLevel(40) * GUARD.ampMul + 1e-9 && big.base < 1e5, big.base);
  ok('unit: a forged monster level 300 is held to the page\'s top level + slack', run(H({ lv: 300 })).lv === 40 + GUARD.levelSlack, run(H({ lv: 300 })).lv);
  ok('unit: a pierce+boss blow from a near origin passes (the knights\' red)', run(H({ fl: 6 })).ok);
  ok('unit: a pierce+boss blow whose origin is far from me is dropped', run(H({ fl: 6, ox: 100 + 250, oz: 100 }), { sender: { x: 350, z: 100, level: 40 }, mon: null }).why === 'range');
  ok('unit: knock and slow fields are clamped', (() => { const r = run(['me', 'n:x', 5, 108, 100, 0, 9e6, -9e6, 50, 999, 40]); return r.ok && r.knockX === GUARD.knock && r.knockZ === -GUARD.knock && r.slowK === .7 && r.slowT === GUARD.slowDur; })());
  const bk = newBuckets(); let pass1 = 0, n = 400; for (let i = 0; i < n; i++) if (run(H(), { buckets: bk, now: 5000 + i * 2 }).ok) pass1++; // 400 blows in 0.8 s from one sender
  ok('unit: 400 blows in 0.8 s from one sender: only the burst and the refill pass (rate)', pass1 > 100 && pass1 < 200, pass1);
  const bk2 = newBuckets(); let slow = 0; for (let i = 0; i < 100; i++) if (run(H(), { buckets: bk2, now: i * 50 }).ok) slow++; // 20 blows a second for 5 s: a multi-hit's ticks
  ok('unit: 20 blows a second for 5 s (a multi-hit\'s ticks) all pass', slow === 100, slow);
  const bk3 = newBuckets(); for (let i = 0; i < 400; i++) run(H(), { buckets: bk3, now: 100 + i }); // A is limited...
  ok('unit: another sender has its own bucket', run(H(), { buckets: bk3, id: 'B', now: 500 }).ok);
}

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
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
await Promise.all([ready(A.page), ready(B.page)]);
const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth), other, 240);
ok('2. both see each other, and the authority layer is in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
// B's hero: record every blow takeHits hands to it (and apply none, so nothing dies)
await B.page.evaluate(() => { const P = __g.player; window.__taken = []; P.damage = (amt, at, o) => { __taken.push({ amt, pierce: !!o.pierce, boss: !!o.boss }); return true; }; });
const posB = await B.page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, lv: __g.hero.level, maxHp: __g.hero.maxHp, guard: __g.hero.stats?.guard || 0 }));
const send = async (list) => { await A.page.evaluate((l) => { for (let i = 0; i < l.length; i += 40) __rt.sendZone('ms', { h: l.slice(i, i + 40) }); }, list); await sleep(1500); };
const taken = () => B.page.evaluate(() => __taken.slice());
const drops = () => B.page.evaluate(() => ({ ...__g.netAuth.stats.drop }));
const E = (amt, o = {}) => [ID.B, o.name || 'n:forged:1', amt, o.ox ?? posB.x, o.oz ?? posB.z, o.fl ?? 0, 0, 0, 0, 0, o.lv ?? 40];
const dmgL = await B.page.evaluate(async () => (await import('/js/pacing.js')).monsterDmgLevel(40));

await send([E(10)]);
let t = await taken();
ok('2. an honest blow from A (a peer 4 m away) lands on B exactly as before', t.length === 1 && Math.abs(t[0].amt - 10) < 1e-6, t);
await send([E(1e7)]);
t = await taken();
ok('2. a forged 1e7 blow is cut to the level bound', t.length === 2 && t[1].amt <= dmgL * GUARD.ampMul + 1e-6 && t[1].amt < 1e5, t[1]);
await send([E(10, { lv: 300 })]);
t = await taken();
ok('2. a forged monster level 300 does not multiply the blow by 18x', t.length === 3 && t[2].amt <= 10 * (1 + .06 * GUARD.levelSlack) + 1e-6, t[2]);
// a multi-hit's ticks: 30 blows in one go all land
await send(Array.from({ length: 30 }, () => E(3, { fl: 16 })));
t = await taken();
ok('2. 30 tick blows at once (a multi-hit, a crowd) all land', t.length === 33, t.length);
await sleep(2500);
const before = (await taken()).length;
await send(Array.from({ length: 360 }, () => E(1)));
t = await taken(); const d1 = await drops();
ok('2. a flood of 360 blows in a moment: most dropped and counted (rate)', t.length - before < 250 && d1.rate > 100, { landed: t.length - before, drop: d1 });
await sleep(3000);
const n2 = (await taken()).length;
await send([E(1, { fl: 6, ox: posB.x + 400, oz: posB.z })]);
t = await taken();
ok('2. a lethal pierce+boss blow from a far origin is dropped (range), B untouched', t.length === n2 && (await drops()).range > d1.range, await drops());
await send([E(1, { fl: 6 })]);
t = await taken();
ok('2. a lethal pierce+boss blow from near B still kills (the knights\' red unchanged)', t.length === n2 + 1 && t[n2].pierce && t[n2].boss && t[n2].amt >= (posB.maxHp + 40) / Math.max(.05, 1 - posB.guard) - 1e-6, t[n2]);
await send([['someone-else', 'n:forged:1', 10, posB.x, posB.z, 0, 0, 0, 0, 0, 40]]);
ok('2. a blow aimed at another character is ignored', (await taken()).length === n2 + 1);
ok('2. no page errors', !A.errors.length && !B.errors.length, (A.errors[0] || B.errors[0] || '').slice(0, 300));
console.log(`      ${Math.round((Date.now() - t0) / 1000)} s`);
await A.ctx.close(); await B.ctx.close();
await browser.close(); server.close();
console.log(`SEC TAKEHITS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
