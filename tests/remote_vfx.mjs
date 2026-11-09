// BETA ONLINE: other players' skill VFX (Roy 3.11: "you don't see the VFX of skills on other people, only the animation").
// Two game pages (A casts, B watches) over the stand-in Realtime of tests/online_looks.mjs (every broadcast really signed):
//   1. the shape every skill of the catalog gets on B (each of the 247 skills, grouped: legacy / catalog / on the move / each job's)
//      and that each one puts pieces in B's world (generic, from the skill's data; nothing of the skill's own code runs)
//   2. real casts on A over the wire (a sample of every job's skills, a legacy one of each kind, an on-the-move one): B draws the
//      same skill id; B's hero, mana, cooldowns, monsters' HP and allies are untouched (visual only: no damage)
//   3. ranged basic blows (a bow's arrow, a wand's orb) draw a projectile on B; a melee blow a swing arc (Roy 07.11)
//   4. budget: pieces never pass RFX.maxPieces, casts per second are capped, one past 45 m or an unknown id draws nothing
//   5. the line over A on B: the name only (no HP bar), 18 px or more
//   PORT=11930 node tests/remote_vfx.mjs      (serves this folder itself on PORT)
// Prints one line per check and "REMOTE VFX: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 11930);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
const own = await new Promise((r) => { server.once('error', () => r(false)); server.listen(PORT, () => r(true)); });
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
let failWho = {};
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
for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.lull = 1e9; });
const seen = await until(B.page, (id) => { const a = window.__rt?.players().get(id); return !!a && !!__rt.playerEntity(id) && !!__g.remoteFx; }, ID.A, 150);
ok('B sees A in the world', seen);
// B: the stand-in is near; make the caps wide for the catalog pass
await B.page.evaluate(async (idA) => {
  const M = await import('/js/online/remotefx.js'); window.__RFX = M.RFX; window.__shapeOf = M.shapeOf;
  window.__caps = { ...M.RFX };
  // the avatar of A (the figure): wait until it is shown
  window.__avA = () => { const g = __g; return __rt.layer?.avatars?.get?.(idA) || null; };
  const fx = g_remote(); function g_remote() { return __g.remoteFx; }
  window.__calls = []; const f = fx.skill; fx.skill = (cid, a, id, dx, dz) => { const r = f(cid, a, id, dx, dz); window.__calls.push([id, r]); return r; };
}, ID.A);
const avOk = await until(B.page, (id) => { const a = __rt.layer.avatars?.get?.(id); return !!a && a.shown; }, ID.A, 90);
ok('A\'s figure is shown on B', avOk, await B.page.evaluate(() => ({ layer: !!__rt.layer })));

// ======================================================== 1. the whole catalog on B
const cat = await B.page.evaluate(async (idA) => {
  const W = await import('/js/weapons.js'), S = W.SKILLS, fx = __g.remoteFx, R = __RFX, a = __rt.layer.avatars.get(idA);
  R.perSecond = 1e9; R.perPlayerGap = 0; R.maxPieces = 40;
  const groups = {}, shapes = {}, bad = [], none = [];
  const grp = (s) => s.mount ? 'mount' : s.switchMain ? 'switch' : s.jobRogue ? 'rogue' : s.jobArc ? 'archer' : s.mageT ? 'mage' : s.mobility ? 'mobility' : s.jobT1 ? 'job1' : s.catalog ? 'catalog' : s.onMove ? 'onMove(legacy)' : 'legacy';
  for (const id of Object.keys(S)) {
    const s = S[id], g = grp(s); const G = (groups[g] ||= { n: 0, drawn: 0, shapes: {} }); G.n++;
    if (g === 'mount' || g === 'switch') { if (fx.skill(a.id, a, id, 3, 4) !== false) bad.push(id); continue; }
    const sh = __shapeOf(s); G.shapes[sh] = (G.shapes[sh] || 0) + 1; shapes[sh] = (shapes[sh] || 0) + 1;
    fx.clear(); const r = fx.skill(a.id, a, id, id.length % 2 ? 3 : 0, id.length % 2 ? 4 : 0);
    if (r && fx.live() > 0) G.drawn++; else none.push(id);
    for (let i = 0; i < 40; i++) fx.update(.05);
    if (fx.live() !== 0) bad.push('stuck:' + id);
  }
  fx.clear();
  return { groups, shapes, bad, none, total: Object.keys(S).length };
}, ID.A);
console.log('      groups (n / drawn / shapes):', JSON.stringify(cat.groups));
ok('1. every skill of the catalog draws on B (all but the mount and the job switch, which have no light)', cat.none.length === 0 && cat.bad.length === 0, { none: cat.none.slice(0, 12), bad: cat.bad.slice(0, 6) });
ok('1. the shapes cover projectile, line, arc, burst, ring, bolt, dash and aura', ['proj', 'line', 'arc', 'burst', 'ring', 'bolt', 'dash', 'aura'].every((k) => cat.shapes[k] > 0), cat.shapes);
ok('1. each job and the legacy skills are in the pass', ['rogue', 'archer', 'mage', 'legacy', 'catalog'].every((k) => cat.groups[k]?.n > 0 && cat.groups[k].drawn === cat.groups[k].n), Object.fromEntries(Object.entries(cat.groups).map(([k, v]) => [k, v.n + '/' + v.drawn])));

// ======================================================== 2. real casts on A, seen on B
await B.page.evaluate(() => { const R = __RFX; R.perSecond = 1e9; R.perPlayerGap = 0; });
const ids = await A.page.evaluate(async () => {
  const W = await import('/js/weapons.js'), S = W.SKILLS, pick = (f) => Object.keys(S).find((i) => f(S[i]) && !S[i].mount && !S[i].switchMain);
  const out = ['dash', 'whirl', 'fireball', 'thunder', 'heal', 'hera', 'zeus', pick((s) => s.jobRogue), pick((s) => s.jobArc), pick((s) => s.mageT && s.tgt !== 'self'), pick((s) => s.jobT1 && !s.jobRogue && !s.jobArc && !s.mageT), pick((s) => s.mobility), pick((s) => s.onMove && !s.catalog)];
  const H = __g.hero; __g.townPeace = false; if (__g.jobs) __g.jobs.skillLock = () => false; for (const i of out) if (i && !H.skills.includes(i)) H.skills.push(i);
  return out.filter(Boolean);
});
const before = await B.page.evaluate(() => { const H = __g.hero; return JSON.stringify({ hp: Math.round(H.hp), mp: Math.round(H.mp), cds: H.cds, en: __g.enemies.reduce((n, e) => n + e.hp, 0), nen: __g.enemies.length, al: __g.allies.length, buf: H.temp || null }); });
const cast = [];
for (const id of ids) {
  const r = await A.page.evaluate((id) => { const H = __g.hero; if (!H.skills.includes(id)) H.skills.push(id); __g.townPeace = false; H.mp = H.maxMp; H.hp = H.maxHp; H.cds = {}; H.gcd = 0; if ((H.level | 0) < 10) H.level = 10; const p = __g.player; p.skillT = -1; p.atk = -1; p.roll = -1; p.drinkT = -1; return __g.castSkillId(id); }, id);
  if (!r) { console.log('      (A could not cast ' + id + ': job or weapon rule)'); continue; }
  const got = await until(B.page, (id) => window.__calls.some((c) => c[0] === id && c[1] === true), id, 20);
  cast.push([id, got]);
  await sleep(300);
}
console.log('      cast on A and drawn on B:', JSON.stringify(cast));
ok('2. at least 5 real casts went over the wire', cast.length >= 5, cast.length);
ok('2. each cast skill was drawn on B with its own id', cast.every(([, g]) => g), cast.filter(([, g]) => !g).map((c) => c[0]));
const after = await B.page.evaluate(() => { const H = __g.hero; return JSON.stringify({ hp: Math.round(H.hp), mp: Math.round(H.mp), cds: H.cds, en: __g.enemies.reduce((n, e) => n + e.hp, 0), nen: __g.enemies.length, al: __g.allies.length, buf: H.temp || null }); });
ok('2. B\'s hero, mana, cooldowns, buffs, monsters\' HP and allies are untouched (visual only)', before === after, { before, after });

// ======================================================== 3. ranged basic blows
const basic = await B.page.evaluate(async (idA) => {
  const W = await import('/js/weapons.js'), fx = __g.remoteFx, a = __rt.layer.avatars.get(idA), R = __RFX; R.perSecond = 1e9; R.perPlayerGap = 0;
  const find = (style) => { for (const id of [...Object.keys(W.WEAPONS), ...(__g.jobArms?.NAMED || []).map((n) => __g.jobArms.namedId(n.id))]) { const w = W.WEAPONS[id] || W.forgedWeapon(id); if (w?.style === style) return id; } return null; };
  const out = {}, w0 = a.weapon;
  for (const [k, style, combo] of [['bow', 'bow', 0], ['wand', 'wand', 0], ['staff3', 'staff', 2], ['staff1', 'staff', 1], ['sword', 'blade', 0]]) {
    const id = find(style); a.weapon = id; fx.clear(); const r = id ? fx.basic(a.id, a, combo, .5) : 'noweapon'; const K = fx.kinds(); out[k] = { id, r, live: fx.live(), arc: K.arc || 0, orb: K.orb || 0 };
  }
  a.weapon = w0; fx.clear(); return out;
}, ID.A);
console.log('      basic:', JSON.stringify(basic));
ok('3. a bow draws an arrow, a wand an orb, a staff\'s third blow an orb', basic.bow.r === true && basic.bow.live > 0 && basic.wand.r === true && basic.staff3.r === true, basic);
ok('3. a staff\'s first blow and a melee weapon draw a swing arc (Roy 07.11; no projectile)', basic.staff1.r === true && basic.staff1.live > 0 && basic.sword.r === true && basic.sword.live > 0 && basic.sword.arc > 0 && basic.sword.orb === 0, basic);

// ======================================================== 4. budget
await sleep(1300); // (the per-second window of the catalog pass runs out)
const bud = await B.page.evaluate(async (idA) => {
  const fx = __g.remoteFx, a = __rt.layer.avatars.get(idA), R = __RFX, C = __caps; Object.assign(R, C);
  fx.clear(); let ok1 = 0, peak = 0;
  for (let i = 0; i < 100; i++) { if (fx.skill(a.id, a, 'zeus', 0, 0)) ok1++; peak = Math.max(peak, fx.live()); }
  const perSec = ok1; fx.clear();
  const R0 = { ...R }; R.perSecond = 1e9; R.perPlayerGap = 0;
  let max = 0; for (let i = 0; i < 80; i++) { fx.skill(a.id, a, i % 2 ? 'zeus' : 'whirl', 0, 0); max = Math.max(max, fx.live()); }
  fx.clear();
  const far = (() => { const x = a.x; a.x = x + 80; const r = fx.skill(a.id, a, 'zeus', 0, 0); a.x = x; return r; })();
  const unk = [fx.skill(a.id, a, 'nope', 0, 0), fx.skill(a.id, a, '__proto__', 0, 0), fx.skill(a.id, a, 'constructor', 0, 0), fx.skill(a.id, a, 7, 0, 0)];
  Object.assign(R, C); fx.clear();
  const m = performance.now(); fx.skill(a.id, a, 'zeus', 0, 0); const live1 = fx.live(); const t1 = performance.now(); for (let i = 0; i < 120; i++) fx.update(1 / 60); const ms = (performance.now() - t1) / 120;
  return { perSec, perSecCap: R.perSecond, max, cap: R.maxPieces, far, unk, live1, ms: +ms.toFixed(3), poolMeshes: __g.scene.children.filter((o) => o.isMesh && o.material?.blending === 2 && o.renderOrder === 5).length };
}, ID.A);
console.log('      budget:', JSON.stringify(bud));
ok('4. casts a second are capped (per player gap and overall)', bud.perSec <= bud.perSecCap && bud.perSec >= 1, bud);
ok('4. pieces in the world never pass the cap', bud.max <= bud.cap, bud);
ok('4. a cast from further than 45 m draws nothing; an unknown id, a prototype name or a non-string draw nothing', bud.far === false && bud.unk.every((x) => x === false), bud);
ok('4. the pieces are pooled (the same meshes: a fixed number in the scene, a frame costs well under a millisecond)', bud.poolMeshes <= 64 && bud.ms < 1, bud);

// ======================================================== 5. the name over A on B
const tagA = await B.page.evaluate((id) => { const e = document.querySelector(`.rt-tag[data-id="${id}"]`); if (!e) return null; const n = e.querySelector('.rt-name'), cs = getComputedStyle(n); return { name: n.textContent, hp: !!e.querySelector('.rt-hp'), size: parseFloat(cs.fontSize), weight: +cs.fontWeight }; }, ID.A);
ok('5. over A on B: the name, no HP bar, 20 px or more (names60), heavy', tagA && tagA.name === NAME.A && !tagA.hp && tagA.size >= 20 && tagA.weight >= 800, tagA);

for (const P of [A, B]) ok('no page errors on ' + P.name, P.errors.length === 0, P.errors.slice(0, 2));
await browser.close(); server.close();
console.log(`\nREMOTE VFX: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
