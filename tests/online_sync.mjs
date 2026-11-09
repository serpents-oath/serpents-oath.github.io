// BETA ONLINE: two players in one world (Roy 27.10, after playing with a friend):
//   1. "We don't always see the other players... after a few minutes we were in the same place and didn't see each other."
//   2. "Some have rain, some have sun; some have monsters and some don't. The world must be the same world for everyone."
//   3. "Even when I see my friend, I don't see any of his animation: no attack, no running, nothing."
// Two game pages (two browser contexts, players A and B) run the REAL realtime layer (js/online/realtime.js, layer.js,
// avatars.js) over a stand-in for Supabase Realtime: each page's socket (RT.vendor) and server calls (client.rpc: rt_hello,
// rt_who, rt_guilds) are stubbed, and this script is the server between them: it passes the broadcasts, keeps the presence
// lists and sends their syncs. Everything signed is really signed and checked (WebCrypto ECDSA, as live).
//   a. see each other: both appear in the other's world, although A's first rt_who call failed (it used to be final)
//   b. animation: B sees A walk and run (the gait moving the legs), attack, roll and block; and a skill when A has one
//   c. weather: same rain, clouds and wind on both at the same moment, from the shared clock; rain on both in a wet slot (PNGs)
//   d. monsters: the same spot monsters (id, kind, level, place) on both pages; one A kills drops on B, and is not made again
//   e. presence lost: B keeps seeing A from A's signed positions while A's presence does not reach B
//   f. tab hidden: A's frames stop, A's tab still sends a beat; B keeps A; back in view A's presence goes out at once
//   g. reconnect: B's socket drops and the library does not rejoin; B joins again by itself and both see each other again
//   h. campaign: no shared weather, no spots, the ring still spawns (as before)
//   PORT=9611 node tests/online_sync.mjs      (serves this folder itself on PORT)
// Prints one line per check and "ONLINE SYNC: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 9611);
const OUT = process.env.OUT || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/online_sync';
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

// ---------------------------------------------------------------- the stand-in server
const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b' };
const NAME = { A: 'Alkmene', B: 'Bias' };
const pages = {}; // name -> page
const joined = new Map(); // topic -> Set(name)
const presence = new Map(); // topic -> Map(key -> meta)
const keys = {}; // character id -> pubkey
const counts = { bc: 0, st: 0, mk: 0, track: 0, actions: 0 };
const hidePres = new Set(); // 'B<-A': B is not told of A's presence
let failWho = { A: 1 }; // A's first rt_who call fails (a network blip)
const queues = {}; // name -> the promise chain of its deliveries (in order)
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => {
  const P = presence.get(topic) || new Map();
  for (const n of joined.get(topic) || []) {
    const state = {}; for (const [k, meta] of P) { const who = Object.keys(ID).find((x) => ID[x] === k); if (hidePres.has(n + '<-' + who)) continue; state[k] = [meta]; }
    deliver(n, { t: 'sync', topic, state });
  }
};
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
  else if (m.t === 'track') { counts.track++; let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') {
    counts.bc++; if (m.event === 'st') counts.st++; if (m.event === 'mk') counts.mk++;
    try { if (m.event === 'st' && JSON.parse(m.payload.d).e) counts.actions++; } catch { /* */ }
    for (const n of joined.get(m.topic) || []) if (n !== name) deliver(n, { t: 'bc', topic: m.topic, event: m.event, payload: m.payload });
  }
}
function rpc(name, fn, a) {
  if (fn === 'rt_hello') { keys[a.p_character] = a.p_key; return { name: NAME[name], level: 40, appearance: {}, now: Date.now() }; }
  if (fn === 'rt_who') {
    if (failWho[name] > 0) { failWho[name]--; throw new Error('NETWORK'); }
    return (a.p_ids || []).filter((i) => keys[i]).map((i) => ({ character_id: i, name: NAME[Object.keys(ID).find((x) => ID[x] === i)], level: 40, appearance: {}, pubkey: keys[i] }));
  }
  if (fn === 'rt_guilds') return [];
  return null;
}

// the page side: the client and the Realtime library stood in for, before the game's modules run
const STUB = ({ me, name }) => {
  if (!/^https?:$/.test(location.protocol)) return; // (the blank page before the game's)
  window.__olsync = { me };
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
    // the socket drops: the server forgets my presence and channels; the channels close and are NOT rejoined by the library
    drop() { this.down = true; for (const c of this.chans) { c.st = 'closed'; c.cb?.('CLOSED'); } bus({ t: 'drop' }); }
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok',
      select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
    R.RT.rejoin = 3000; R.RT.heal = 1000; // (quicker than live, so the test does not wait minutes)
  })();
};

async function open(name, extra) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__bus', (src, m) => bus(name, m));
  await ctx.exposeBinding('__rpc', async (src, fn, a) => { try { return rpc(name, fn, a); } catch (e) { throw e; } });
  await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
  const page = await ctx.newPage(); pages[name] = page;
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { const t = m.text(); if (/\[online\]/.test(t) && process.env.VERBOSE) console.log(name, t.slice(0, 200)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11${extra}`, { timeout: 300000 });
  return { name, page, ctx, errors };
}
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };
const ready = (p) => p.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });

const t0 = Date.now();
const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
await Promise.all([ready(A.page), ready(B.page)]);
console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; });

// ======================================================== a. they see each other
const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id)), other, 240);
const [ab, ba] = await Promise.all([sees(A, ID.B), sees(B, ID.A)]);
const dbg = async (P) => P.page.evaluate(() => { const d = __rt?._debug?.(); return d && { status: d.status, joined: d.joined, pres: d.pres.map((x) => x[0].slice(-1)), who: d.who }; });
ok('a. A sees B in the world (after a failed first rt_who: asked again)', ab, ab ? '' : await dbg(A));
ok('a. B sees A in the world', ba, ba ? '' : await dbg(B));

// ======================================================== b. B sees A's animation
// (out in the wild: in a town the weapons stay on the back, main.js townPeace)
const SPOT = await A.page.evaluate(async () => { const T = await import('/js/terrain.js'), MS = await import('/js/online/mobspots.js'); const e = T.PLACES.elaia; const all = MS.allSpots().filter((q) => Math.hypot(q.x - e.x, q.z - e.z) > 700 && Math.hypot(q.x - e.x, q.z - e.z) < 1400); const q = all[Math.floor(all.length / 2)]; return { x: q.x + 55, z: q.z + 10 }; });
await A.page.evaluate(({ x, z }) => __g.teleport(x, z), SPOT); await B.page.evaluate(({ x, z }) => __g.teleport(x + 5, z + 3), SPOT);
await Promise.all([A.page.evaluate(() => { for (const e of __g.enemies) if (e.wild) e.dispose(); }), B.page.evaluate(() => { for (const e of __g.enemies) if (e.wild) e.dispose(); })]);
await until(B.page, (id) => !!__rt.playerEntity(id), ID.A, 60);
await sleep(3000);
await A.page.evaluate(() => { const R = window.__selfRec = { legs: [] }; setInterval(() => R.legs.push(+(__g.player.rig.legL?.rotation.x || 0).toFixed(3)), 40); });
const selfSwing = () => A.page.evaluate(() => { const L = window.__selfRec.legs; let sw = 0; for (let i = 1; i < L.length; i++) sw += Math.abs(L[i] - L[i - 1]); window.__selfRec.legs = []; return +sw.toFixed(2); });
// a recorder on B: A's figure's state every 40 ms
await B.page.evaluate((id) => {
  const R = window.__animRec = { moving: 0, run: 0, gait: 0, legs: [], atk: 0, roll: 0, block: 0, skill: 0, skills: [], n: 0 };
  setInterval(() => {
    const a = __rt.layer.avatars.get(id); if (!a?.shown) return; const A = a.anim; R.n++;
    if (A.moving) R.moving++; if (A.run) R.run++; if ((a.rig._gait?.w || 0) > .5) R.gait++; if (A.attackT >= 0) R.atk++; if (A.roll >= 0) R.roll++; if (A.block) R.block++; if (A.skill && A.skill.id !== 'swim') { R.skill++; R.skills.push(A.skill.id); }
    R.legs.push(+(a.rig.legL?.rotation.x || 0).toFixed(3));
  }, 40);
}, ID.A);
const K = await A.page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return { up: keys.keyOf('up'), sprint: keys.keyOf('sprint'), attack: keys.keyOf('attack'), dodge: keys.keyOf('dodge'), block: keys.keyOf('block'), skill: __g.hero.slots?.findIndex((s) => s) ?? -1, skillKey: null }; });
if (K.skill >= 0) K.skillKey = await A.page.evaluate(async (i) => { const { keys } = await import('/js/keys.js'); return keys.keyOf('skill' + i); }, K.skill);
const rec = () => B.page.evaluate(() => { const R = window.__animRec; const L = R.legs; let sw = 0; for (let i = 1; i < L.length; i++) sw += Math.abs(L[i] - L[i - 1]); const out = { ...R, legSwing: +sw.toFixed(2), legs: undefined, skills: [...new Set(R.skills)] }; Object.assign(R, { moving: 0, run: 0, gait: 0, legs: [], atk: 0, roll: 0, block: 0, skill: 0, skills: [], n: 0 }); return out; });
await rec(); await selfSwing();
await A.page.keyboard.down(K.up); await sleep(3500); await A.page.keyboard.up(K.up); await sleep(1200);
const walk = await rec(), walkSelf = await selfSwing();
// (gait: the planted-feet walk of models.js gaitPhase is on, which it only is when the figure really moves over the ground)
ok('b. B sees A walk (moving, the stride on, the legs swing)', walk.moving > 3 && walk.gait > 3 && walk.legSwing > .2, { ...walk, aOwnLegSwing: walkSelf });
await A.page.keyboard.down(K.sprint); await A.page.keyboard.down(K.up); await sleep(3500); await A.page.keyboard.up(K.up); await A.page.keyboard.up(K.sprint); await sleep(1200);
const run = await rec();
ok('b. B sees A run', run.run > 3 && run.gait > 3 && run.legSwing > .2, run);
// A's own state alongside (what A did, so each check compares with what really happened on A's side)
await A.page.evaluate(() => { const S = window.__selfSt = { atk: 0, roll: 0, block: 0, skill: 0 }; setInterval(() => { const P = __g.player; if (P.atk >= 0) S.atk++; if (P.roll >= 0) S.roll++; if (P.block) S.block++; if (P.skillT >= 0) S.skill++; }, 40); });
const self = () => A.page.evaluate(() => { const S = window.__selfSt, o = { ...S }; for (const k in S) S[k] = 0; return o; });
await rec(); await self();
for (let i = 0; i < 3; i++) { await A.page.keyboard.press(K.attack, { delay: 60 }); await sleep(700); }
await A.page.waitForFunction(() => __g.player.atk < 0, null, { timeout: 30000 }).catch(() => {}); await sleep(1500);
const atk = await rec(), atkSelf = await self();
ok('b. B sees A attack (the swing plays on A\'s figure)', atkSelf.atk > 0 && atk.atk > 2, { b: atk, aOwn: atkSelf });
await A.page.evaluate(() => { __g.player.st = __g.player.stMax; __g.player.rollCd = 0; });
await A.page.keyboard.press(K.dodge, { delay: 60 });
await A.page.waitForFunction(() => __g.player.roll >= 0, null, { timeout: 15000 }).catch(() => {});
await A.page.waitForFunction(() => __g.player.roll < 0, null, { timeout: 15000 }).catch(() => {}); await sleep(1500);
const roll = await rec(), rollSelf = await self();
ok('b. B sees A roll', rollSelf.roll > 0 && roll.roll > 1, { b: roll, aOwn: rollSelf });
await A.page.keyboard.down(K.block); await sleep(2500); await A.page.keyboard.up(K.block); await sleep(1000);
const blk = await rec(), blkSelf = await self();
if (blkSelf.block > 0) ok('b. B sees A hold the shield up', blk.block > 3, { b: blk, aOwn: blkSelf });
else console.log('      (A\'s weapon does not block: block check skipped)', JSON.stringify(blkSelf));
// a skill A can use with what A holds: mana full, no cooldown
const sk0 = await A.page.evaluate(async () => { const W = await import('/js/weapons.js'), { keys } = await import('/js/keys.js'), H = __g.hero; H.mp = H.maxMp; H.cds = {}; __g.player.st = __g.player.stMax;
  const i = H.slots.findIndex((id) => id && W.SKILLS[id] && W.meetsNeeds(W.SKILLS[id], H.W.style, H) && !W.SKILLS[id].ult); return i < 0 ? null : { i, id: H.slots[i], key: keys.keyOf('skill' + i) }; });
if (sk0?.key) {
  // (on a busy machine the roll above can still be on when the key goes down, and the press is dropped: pressed again, up to 5 times)
  for (let i = 0; i < 5; i++) {
    await A.page.waitForFunction(() => __g.player.roll < 0 && __g.player.atk < 0, null, { timeout: 15000 }).catch(() => {});
    await A.page.evaluate(() => { __g.hero.mp = __g.hero.maxMp; __g.hero.cds = {}; });
    await A.page.keyboard.press(sk0.key, { delay: 60 });
    if (await A.page.waitForFunction(() => __g.player.skillT >= 0, null, { timeout: 5000 }).then(() => true, () => false)) break;
  }
  await A.page.waitForFunction(() => __g.player.skillT < 0, null, { timeout: 20000 }).catch(() => {}); await sleep(1500);
  const sk = await rec(), skSelf = await self(), anim = await A.page.evaluate(() => __g.player.skillAnim || null);
  ok('b. B sees A use a skill (the same skill pose)', skSelf.skill > 0 && sk.skill > 0 && sk.skills.includes(anim), { b: sk, aOwn: skSelf, skill: sk0.id, anim });
} else console.log('      (A has no usable skill on a key: skill check skipped)');
ok('b. the actions went out with the positions (few, small messages)', counts.actions >= 3, counts);

// ======================================================== c. the weather
const wx = (P) => P.page.evaluate(async () => {
  const S = await import('/js/online/shared.js'), { WIND } = await import('/js/wind.js'), g = __g, sky = g.world.sky;
  return { sec: Math.round(S.worldSeconds(g)), want: +S.rainAt(S.worldSeconds(g)).toFixed(3), k: +g.weather.k.toFixed(3), rain: +(sky.rain || 0).toFixed(3), shared: !!g.weather.shared, cloudX: +sky.cloud.x.toFixed(0), windT: Math.round(WIND.t), fogFar: Math.round(g.scene.fog.far - (g.R?.camera?.position?.distanceTo(g.cam.look) || 0)) };
});
let [wa, wb] = await Promise.all([wx(A), wx(B)]);
ok('c. both follow the shared weather (installed online)', wa.shared && wb.shared, { wa, wb });
ok('c. same rain on both at the same moment', Math.abs(wa.k - wb.k) < .05 && Math.abs(wa.want - wb.want) < .02, { a: wa.k, b: wb.k, want: [wa.want, wb.want] });
ok('c. same clouds and wind clock on both', Math.abs(wa.cloudX - wb.cloudX) < 30 && Math.abs(wa.windT - wb.windT) < 30, { cloud: [wa.cloudX, wb.cloudX], wind: [wa.windT, wb.windT] });
// a slot of rain: both clocks moved (the same way) to the next wet slot
const wetAt = await A.page.evaluate(async () => { const S = await import('/js/online/shared.js'); const n0 = Math.floor(Date.now() / 1000 / S.SHARED.slot); for (let n = n0 + 1; n < n0 + 400; n++) if (S.rainWant(n) > .7) return n * S.SHARED.slot + S.SHARED.ramp + 20; return null; });
const skew = (P, at) => P.page.evaluate((at) => { const d = at - Date.now() / 1000, f = () => Date.now() / 1000 + d; __g.weather.shared.sec = f; __g.world.sky.sharedT = f; }, at);
await Promise.all([skew(A, wetAt), skew(B, wetAt)]);
await sleep(8000);
[wa, wb] = await Promise.all([wx(A), wx(B)]);
ok('c. a wet slot: it rains on both, as hard, with the haze pulled in', wa.k > .6 && Math.abs(wa.k - wb.k) < .05 && wa.fogFar < 70 && wb.fogFar < 70, { wa, wb });
await mkdir('/mnt/project-files/serpents-oath/fixes-2710/olsync', { recursive: true }).catch(() => {});
for (const P of [A, B]) {
  const f = `online_sync_rain_${P.name}.png`;
  await P.page.screenshot({ path: path.join(OUT, f), timeout: 120000 }).catch((e) => console.log('      (no screenshot', String(e).slice(0, 80) + ')'));
}
// a dry slot again on both
const dryAt = await A.page.evaluate(async () => { const S = await import('/js/online/shared.js'); const n0 = Math.floor(Date.now() / 1000 / S.SHARED.slot); for (let n = n0 + 1; n < n0 + 400; n++) if (!S.rainWant(n) && !S.rainWant(n - 1)) return n * S.SHARED.slot + 60; return null; });
await Promise.all([skew(A, dryAt), skew(B, dryAt)]);
await sleep(6000);
[wa, wb] = await Promise.all([wx(A), wx(B)]);
ok('c. a dry slot: dry on both', wa.k < .05 && wb.k < .05, { a: wa.k, b: wb.k });

// ======================================================== d. the monsters
// both stand at the same place in the wild, with the same window of the clock; the spots fill as they come
const GEN_SEC = Math.floor(Date.now() / 1000);
const fill = (P) => P.page.evaluate(async ({ x, z, sec }) => {
  const g = __g, S = g.spawner, Z = await import('/js/online/zonecount.js'); Z.fakePlayers(2); // (both count the two of them)
  S.spots.clock = () => sec;
  for (const e of g.enemies) if (e.wild) e.dispose(); g.enemies = g.enemies.filter((e) => !e.dead); S.spots.state.clear(); S.safe = null;
  g.teleport(x, z); g.player.pos.set(x, g.world.ground(x, z), z);
  // (the other player's figure here may still stand where it was a moment ago, and a spot by it fills for its sake: checked apart below)
  const net = S.spots.net, others = net?.others; if (net) net.others = () => [];
  for (let i = 0; i < 60; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
  if (net) net.others = others;
  const live = g.enemies.filter((e) => e.wild && !e.dead);
  return { all: live.length, ring: live.filter((e) => !e.netId).length, list: live.filter((e) => e.netId).map((e) => [e.netId, e.type, e.level, Math.round(e.pos.x * 10) / 10, Math.round(e.pos.z * 10) / 10]).sort() };
}, { ...SPOT, sec: GEN_SEC });
const [ma, mb] = [await fill(A), await fill(B)];
const keyOf = (r) => r.join('|'), sa = new Set(ma.list.map(keyOf)), same = mb.list.filter((r) => sa.has(keyOf(r))).length;
console.log('      monsters A:', ma.all, 'B:', mb.all, 'same (id, kind, level, place):', same);
ok('d. the spots filled round them, and no random ring online', ma.list.length >= 3 && ma.ring === 0 && mb.ring === 0, { a: ma.all, b: mb.all, ringA: ma.ring, ringB: mb.ring });
ok('d. the same monsters on both pages: id, kind, level and place', ma.list.length === mb.list.length && same >= Math.max(3, ma.list.length * .9), { a: ma.list.slice(0, 4), b: mb.list.slice(0, 4), same, n: ma.list.length });
// A kills one: it falls on B too
await sleep(4000); // (both have joined the zone channel of this place)
const victim = await A.page.evaluate(() => { const e = __g.enemies.find((x) => x.netId && !x.dead && !x.elite); e.damage(9e9, __g.player, {}); return e.netId; });
const gone = await until(B.page, (id) => !__g.enemies.some((e) => e.netId === id && !e.dead), victim, 30);
ok('d. a monster A kills drops on B as well (one small message)', gone && counts.mk >= 1, { victim, mk: counts.mk });
const back = await B.page.evaluate((id) => { const S = __g.spawner; for (const s of S.spots.state.values()) { for (const e of s.live || []) e.dispose(); s.live = null; s.restGen = -1e9; } __g.enemies = __g.enemies.filter((e) => !e.dead); for (let i = 0; i < 30; i++) S.tickMonsters(); return __g.enemies.some((e) => e.netId === id && !e.dead); }, victim);
ok('d. B filling the spot again in that window does not bring it back', !back);
// a spot too close to B for B's own waking ring fills when another player stands in that ring (so B sees what they see)
const ow = await B.page.evaluate(async () => {
  const g = __g, S = g.spawner, MS = await import('/js/online/mobspots.js'), p = g.player.pos;
  const q = S.spots.near(p.x, p.z, 60).find((o) => !S.spots.state.get(o.id)?.live); if (!q) return null;
  const st = S.spots.st(q); st.restGen = -1e9; S.safe = null; g.player.pos.set(q.x + 5, p.y, q.z); // (inside its NEAR: B alone would not wake it)
  const net = S.spots.net, others = net.others, n0 = () => (S.spots.state.get(q.id)?.live || []).length;
  net.others = () => []; S.spots.tick(); const alone = n0();
  net.others = () => [{ x: q.x + (q.near + q.wake) / 2, z: q.z }]; S.spots.tick(); const withOther = n0();
  net.others = others; return { id: q.id, alone, withOther };
});
ok('d. a spot fills for B when another player stands in its waking ring, even inside B\'s own NEAR', ow && ow.alone === 0 && ow.withOther > 0, ow);

// ======================================================== e. presence lost, positions still come
for (const P of [A, B]) await P.page.evaluate(() => { const g = __g; g.teleport(g.player.pos.x, g.player.pos.z); });
await sleep(1500);
const nearAB = async () => { const p = await A.page.evaluate(() => [__g.player.pos.x, __g.player.pos.z]); await B.page.evaluate(([x, z]) => __g.teleport(x + 4, z + 2), p); };
await nearAB(); await sleep(4000);
hidePres.add('B<-A'); syncPres('world');
await A.page.evaluate(() => __rt.setMyState({ probe: Date.now() })); // (A's presence goes out again; B is not told of it)
await sleep(6000);
const keep = await B.page.evaluate((id) => ({ listed: __rt.players().has(id), shown: !!__rt.playerEntity(id), pres: __rt._debug().pres.find((x) => x[0] === id)?.[1] }), ID.A);
ok('e. B keeps A while A\'s presence does not reach it (A\'s signed positions keep A listed)', keep.listed && keep.shown && keep.pres?.viaPos, keep);
hidePres.delete('B<-A'); syncPres('world');
await sleep(2000);

// ======================================================== f. A's tab hidden
const seenAt = () => B.page.evaluate((id) => Math.round(performance.now() - (__rt.players().get(id)?.seenAt || 0)), ID.A);
await A.page.evaluate(() => { window.__rtF = __g.rtFrame; __g.rtFrame = () => {}; Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(12000);
const hid = { sinceLast: await seenAt(), shown: await B.page.evaluate((id) => !!__rt.playerEntity(id), ID.A) };
ok('f. A\'s tab hidden (no frames): A still sends a beat, and B keeps A', hid.sinceLast < 7000 && hid.shown, hid);
const tr0 = counts.track;
await A.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); __g.rtFrame = window.__rtF; });
await sleep(2500);
ok('f. back in view: A\'s presence goes out at once', counts.track > tr0, { tracks: counts.track - tr0 });

// ======================================================== g. B's socket drops
const dropped = await B.page.evaluate(() => { window.__sock.drop(); return __rt._debug().joined; });
ok('g. B\'s socket drops: every channel of B closed', dropped.length === 0, dropped);
const [ab2, ba2] = await Promise.all([until(A.page, (id) => !!__rt.playerEntity(id), ID.B, 90), until(B.page, (id) => !!__rt.playerEntity(id), ID.A, 90)]);
ok('g. B joins again by itself (the library did not): A sees B again', ab2, ab2 ? '' : await dbg(A));
ok('g. and B sees A again', ba2, ba2 ? '' : await dbg(B));

ok('no page errors (online)', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors][0]?.slice(0, 200));
await A.ctx.close(); await B.ctx.close();

// ======================================================== h. the campaign as before
{
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en`, { timeout: 300000 });
  await ready(page);
  const c = await page.evaluate(async (spot) => {
    const g = __g, S = g.spawner; await new Promise((r) => setTimeout(r, 1500));
    const out = { shared: !!g.weather.shared, skyShared: !!g.world.sky.sharedT, spots: !!S.spots, layer: !!window.__rt };
    g.teleport(spot.x, spot.z); await new Promise((r) => setTimeout(r, 3000));
    for (let i = 0; i < 200; i++) { S.lull = 0; S.gap = 0; S.tickMonsters(); }
    const live = g.enemies.filter((x) => x.wild && !x.dead); out.ring = live.length; out.netIds = live.filter((x) => x.netId).length;
    return out;
  }, SPOT);
  ok('h. campaign: no shared weather or sky, no spots, no online layer', !c.shared && !c.skyShared && !c.spots && !c.layer, c);
  ok('h. campaign: the random ring still spawns its packs (no spot ids)', c.ring > 5 && c.netIds === 0, c);
  ok('h. no page errors (campaign)', !errors.length, errors[0]?.slice(0, 200));
  await ctx.close();
}

await browser.close(); server.close();
console.log(`ONLINE SYNC: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
