// BETA ONLINE JOBS, phase 8 (Roy's jobs spec 12 "party combo and synergy", 18.1 step 8, 18.2 "armor break / marked / exposed are
// seen and take effect for every party member"): js/online/synergy.js.
//   solo      one online page (the stand-in job server): 12.1 the statuses and their badges, the +30% cap; 12.3 the Break gauge on
//             a boss cave's keeper (under its bar, Shield Bash's Break, the archer's brk, chill layers, BROKEN: +20%, a stun lands,
//             Erebus +50%, the next gauge x1.25); 12.2 shatter, toxic smoke, firestorm, mark + Backstab; 12.4 control 3 in 10 s
//             -> half, allies' blessings +40%; the table: every warrior tier-1 skill
//   party     two pages (A: the lower id runs the monsters, B: copies) on the stand-in Realtime server of
//             tests/online_authority.mjs: a status B puts on its copy is on A's monster (and the other way), both pages' blows
//             read it, expose's 3 crits are each member's own, B's stun stops A's monster (and wears off on B's copy), B's
//             taunt turns A's monster to B; the boss's gauge: B's Break shows on B at once and is A's to keep, the same number on
//             both, BROKEN on both; pictures (he + en) from B: a status on a monster, the gauge
//   campaign  no synergy, no Break, no 'sy': the campaign untouched
//   node tests/jobs_synergy.mjs [solo|party|campaign]     Env: PORT (default 9842), SHOTS (pictures; default the scratchpad)
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { devCaveServer } = await import(path.join(ROOT, 'js/online/cavecycle.js'));
const CYCLE = 4242, CAVE_OFF = false; const CAVESRV = devCaveServer({ now: () => CYCLE * 900 + 1 });
const PORT = +(process.env.PORT || 9842);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/syn-shots';
const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
async function shot(page, name) {
  try { await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot(); await writeFile(path.join(SHOTS, name), b, { flag: SHOTS.startsWith('/mnt/') ? 'wx' : 'w' }).catch(async (e) => { if (e.code === 'EEXIST') await writeFile(path.join(SHOTS, name.replace(/\.png$/, `-${Date.now()}.png`)), b, { flag: 'wx' }); else throw e; }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const gwait = async (page, secs) => { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t, t0 + secs, { timeout: 300000, polling: 100 }).catch(() => {}); };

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
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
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

// ================================================================================================ solo
const { freshServer, quiet } = await import(path.join(ROOT, 'tests/jobs_testkit.mjs'));
const asJob = async (page, job) => { await freshServer(page, { level: 60 }); const r = await page.evaluate(async (job) => { const r = await __g.jobs.advance(job); return { ok: r?.ok, active: __g.jobs.active }; }, job); await gwait(page, .4); return r; };
if (want('solo')) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR solo', String(e.stack || e).slice(0, 400)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=60&story=ch2&place=elaia&hour=11`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  await quiet(page);
  ok('solo: online: the synergy layer is in (g.synergy, g.jobBreak, the items\' hooks)', await page.evaluate(() => !!__g.synergy && typeof __g.jobBreak === 'function' && !!__g.items._syn));
  // ---- the table: every warrior skill (tiers 1-5) has its entry (the spec's combo column)
  const tab = await page.evaluate(async () => { const { JOB_SKILLS } = await import('/js/online/jobskills.js'), { SYN_SKILLS, SYN } = await import('/js/online/synergy.js'); const { WAR } = await import('/js/online/jobs/warrior_data.js'); const w1 = [...new Set([...Object.keys(JOB_SKILLS).filter((id) => JOB_SKILLS[id].job === 'warrior'), ...Object.keys(WAR)])]; return { n: w1.length, miss: w1.filter((id) => !SYN_SKILLS[id]?.role), dup: w1.filter((id) => SYN_SKILLS[id]?.brk != null || SYN_SKILLS[id]?.vsBroken != null), heavy: w1.filter((id) => SYN_SKILLS[id]?.heavy).length, BRK: SYN.BRK }; });
  ok('table: every warrior skill, tiers 1-5, has its entry (its role; her Break is warrior.js\'s own, never counted twice)', tab.n >= 40 && !tab.miss.length && !tab.dup.length && tab.heavy >= 8, tab);
  ok('warrior at 60 (the stand-in server)', (await asJob(page, 'warrior')).ok);
  await page.evaluate(async () => { const T = await import('/js/terrain.js'), r = T.roads.find((r) => r.hall === 'marathon'), q = r.pts[Math.floor(r.pts.length / 2)]; await __g.teleport(q[0], q[1]); }); // (out of Elaia: no skills in a town's peace)
  await gwait(page, .6); await quiet(page);
  // a bench of foes in front of her: tough skeletons that stand still
  await page.evaluate(() => {
    const g = __g, p = g.player; window.__F = (dx, dz, type = 'skeleton') => { const x = p.pos.x + dx, z = p.pos.z + dz; const e = g.spawnEnemy(type, x, z, { level: 60, spawnFx: false }); e.maxHp = e.hp = 1e7; e.update = () => {}; e.state = 'chase'; return e; };
    g.godmode = true; g.critBonus = -5;
  });
  // ---- 12.1 statuses, the badges, the +30% cap
  const st = await page.evaluate(async () => {
    const g = __g, S = g.synergy, e = window.__F(0, 4), m = (x) => +g.jobT1.takenMul(x).toFixed(3), out = {};
    out.none = m(e); S.apply(e, 'sunder'); out.sunder = m(e); S.apply(e, 'mark'); out.both = m(e);
    e.stunT = 5; out.ctl = m(e); e.stunT = 0;
    e.marked = g.time + 5; out.vuln = m(e); e.marked = 0;
    await new Promise((r) => setTimeout(r, 1500));
    const B = S._badges.get(e); out.badge = B ? { key: B.key, vis: B.spr.visible, inScene: !!B.spr.parent } : null; out.act = S.activeOf(e);
    window.__E = e; return out;
  });
  ok('12.1: Sundered +10% (+15% on a controlled foe), Marked +8%; both +18%', st.none === 1 && st.sunder === 1.1 && st.both === 1.18 && st.ctl === 1.23, st);
  ok('12.4: with the core\'s vuln (x1.25 in Enemy.damage) the statuses get only the 5% left of +30%', st.vuln === 1.05, st);
  ok('12.1: the foe shows its statuses (pixel badges over its head)', st.badge?.inScene && st.badge.vis && /sunder/.test(st.badge.key) && /mark/.test(st.badge.key), st.badge);
  // ---- 12.4 control on a normal foe: 3 in 10 s full, then half
  const dr = await page.evaluate(() => { const g = __g, core = g.skillCore, e = window.__F(-3, 4), c = { id: 'test', k: 1, s: null, e: {}, g, p: g.player, done: false, hitsOn: new Map() }, out = []; for (let i = 0; i < 5; i++) { e.stunT = 0; core.cc(c, e, { k: 'stun', dur: 2 }); out.push(+e.stunT.toFixed(2)); } e.stunT = 0; return out; });
  ok('12.4: a normal foe under control 3 times in 10 s: the next ones half as long (not the core\'s quarter, eighth...)', dr.join() === '2,2,2,1,1', dr);
  // ---- Roy 29.10: an elite: the same 12.4 rule (its control is the core's half: 1 s for a 2 s stun), and a smaller Break gauge (50)
  const el = await page.evaluate(async () => {
    const g = __g, core = g.skillCore, S = g.synergy, p = g.player, c = { id: 'test', k: 1, s: null, e: {}, g, p, done: false, hitsOn: new Map() }, out = { dr: [] };
    const mk = (dx, dz, o = {}) => { const e = g.spawnEnemy('skeleton', p.pos.x + dx, p.pos.z + dz, { level: 60, spawnFx: false, ...o }); e.maxHp = e.hp = 1e7; e.update = () => {}; e.state = 'chase'; return e; };
    const e = mk(1.5, 5, { elite: true }), n = mk(-1.5, 5);
    for (let i = 0; i < 5; i++) { e.stunT = 0; core.cc(c, e, { k: 'stun', dur: 2 }); out.dr.push(+e.stunT.toFixed(2)); } e.stunT = 0;
    const B = S.brkOf(e); out.max0 = B.max; out.p0 = B.poise;
    g.jobArcher.brk(e, 18); out.archer = +(out.p0 - B.poise).toFixed(2);
    out.normal = S.addBreak(n, 10); out.normalArcher = (g.jobArcher.brk(n, 18), n._brk ? n._brk.poise : null);
    e.hp = e.maxHp * .9; e.updateBar?.(); await new Promise((r) => setTimeout(r, 900));
    const St = S._strips.get(e); out.strip = St ? { vis: St.sp.visible, inScene: !!St.sp.parent, p: St.sp.userData.poise, max: St.sp.userData.max, below: St.sp.position.y < e.bar.position.y } : null;
    out.stripNormal = S._strips.has(n);
    S.addBreak(e, 40); out.broken = S.broken(e); out.max1 = B.max; out.stunAtBreak = +(e.stunT || 0).toFixed(2);
    out.mul = +(g.items.pre(e, {}).mul / g.items.pre(n, {}).mul).toFixed(3);
    for (let i = 0; i < 20 && !S._strips.get(e)?.sp.userData.broken; i++) await new Promise((r) => setTimeout(r, 250)); out.stripBroken = S._strips.get(e)?.sp.userData.broken; // (a frame can take a while on software GL)
    window.__EL = e; return out;
  });
  ok('12.4 (Roy 29.10): an elite under control 3 times in 10 s: the next ones half as long too (1, 1, 1, .5, .5: an elite takes half a control)', el.dr.join() === '1,1,1,0.5,0.5', el.dr);
  ok('12.3 (Roy 29.10): an elite has a Break gauge, smaller than a boss\'s (50); the archer\'s Break takes 18 off it; a normal foe has none', el.max0 === 50 && el.p0 === 50 && el.archer === 18 && el.normal === false && el.normalArcher === null, el);
  ok('12.3 (Roy 29.10): the elite\'s gauge shows as a strip under its HP plate (a normal foe: none)', el.strip?.vis && el.strip.inScene && el.strip.below && el.strip.p === 32 && el.strip.max === 50 && !el.stripNormal, el.strip);
  ok('12.3 (Roy 29.10): at 0 the elite is BROKEN: a 1 s stun, +20% on every blow, the next gauge 25% bigger (62.5), the strip shows it', el.broken && el.stunAtBreak >= 1 && el.mul === 1.2 && el.max1 === 62.5 && el.stripBroken === true, el);
  await page.evaluate(() => { const e = window.__EL, p = __g.player; __g.camera?.lookAt?.(e.pos); p.facing = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); });
  await gwait(page, .5); await shot(page, 'elite_break_strip.png');
  // ---- 12.2 shatter: frozen (three chill layers) + a warrior's heavy blow: +60%, shards round it, the ice ends
  const sh = await page.evaluate(async () => {
    const g = __g, S = g.synergy, T = g.jobT1.T1S, e = window.__F(2, 6), f = window.__F(3.4, 6), clean = window.__F(-2, 7);
    for (let i = 0; i < 3; i++) T.chill(g, e, g.skillCore);
    const fz = S.frozen(e), r = +(g.items.pre(e, { heavy: true }).mul / g.items.pre(clean, { heavy: true }).mul).toFixed(3), rl = +(g.items.pre(e, { heavy: false }).mul / g.items.pre(clean, { heavy: false }).mul).toFixed(3);
    const f0 = f.hp, n0 = S.stats.shatter; g.hitEnemy(e, 1, true, g.player.pos.clone(), {});
    return { fz, ratio: r, light: rl, shatter: S.stats.shatter - n0, shard: Math.round(f0 - f.hp), after: { frozen: S.frozen(e), stun: +(e.stunT || 0).toFixed(2) } };
  });
  ok('12.2 shatter: three chill layers freeze; a warrior\'s heavy blow on it +60% (a light one: nothing)', sh.fz && sh.ratio === 1.6 && sh.light === 1, sh);
  ok('12.2 shatter: ice shards hit the foe beside it, and the ice ends', sh.shatter === 1 && sh.shard > 0 && !sh.after.frozen && sh.after.stun === 0, sh);
  // ---- 12.2 toxic smoke: burning + poisoned -> both spread 3 m
  const sm = await page.evaluate(async () => { const g = __g, S = g.synergy, e = window.__F(-4, 9), f = window.__F(-5.5, 9), far = window.__F(-12, 9), n0 = S.stats.smoke; e.addDot('burn', 5, 6); e.addDot('poison', 5, 6); const t0 = g.time; while (g.time < t0 + .5) await new Promise((r) => setTimeout(r, 100)); return { smoke: S.stats.smoke - n0, near: (f.dots || []).map((d) => d.kind).sort(), far: (far.dots || []).length }; });
  ok('12.2 toxic smoke: a burning foe poisoned: a cloud spreads both to the foe beside it (not to one 8 m off)', sm.smoke === 1 && sm.near.join() === 'burn,poison' && sm.far === 0, sm);
  // ---- 12.3 the Break gauge, on a boss cave's keeper
  await page.evaluate(() => { const c = __g.bossCaves.byId('kithairon'); __g.teleport(c.x, c.z); return __g.bossCaves.enter('kithairon'); });
  const inBoss = await page.waitForFunction(() => __g.world.realm?.id === 'interior:cave:boss_kithairon' && !!__g.bossCaves.boss() && !__g.interiors.busy, null, { timeout: 300000, polling: 250 }).then(() => true, () => false);
  ok('12.3: in the boss cave (kithairon)', inBoss);
  await page.evaluate(() => { const g = __g, b = g.bossCaves.boss(); b.maxHp = b.hp = 1e8; b.damage(1, g.player.pos.clone(), { noLevel: true }); b.engage?.(); const a = Math.atan2(g.player.pos.x - b.pos.x, g.player.pos.z - b.pos.z), r = (b.radius || 1) + 1.4; g.player.pos.set(b.pos.x + Math.sin(a) * r, b.pos.y, b.pos.z + Math.cos(a) * r); g.player.facing = a + Math.PI; b.update = () => {}; });
  await gwait(page, .5);
  const gz = () => page.evaluate(() => { const el = document.querySelector('.bossbar .bb-poise'), b = __g.bossCaves.boss(), B = __g.synergy.brkOf(b); return { shown: !!el && !el.hidden && el.getBoundingClientRect().width > 20, p: el ? +el.dataset.p : null, max: el ? +el.dataset.max : null, lbl: el?.querySelector('.bbk-lbl')?.textContent, broken: __g.synergy.broken(b), n: B.n, under: !!el && el.getBoundingClientRect().top > document.querySelector('.bossbar .bb-frame').getBoundingClientRect().bottom - 1 }; });
  let G0 = await gz();
  ok('12.3: the poise gauge shows under the boss\'s health bar, full (100)', G0.shown && G0.under && G0.p === 100 && G0.max === 100, G0);
  await page.evaluate(() => { const g = __g, H = g.hero; for (const id of ['war_shield_bash', 'quake']) if (!H.skills.includes(id)) H.skills.push(id); H.cds = {}; H.mp = H.maxMp; g.castSkillId('war_shield_bash'); });
  await gwait(page, 1.6);
  let G1 = await gz(); const sund = await page.evaluate(() => __g.synergy.has(__g.bossCaves.boss(), 'sunder'));
  ok('12.3: Shield Bash on the boss: warrior.js\'s Break (22 x her blow, 11-33) off the one gauge, and the boss Sundered', G1.p >= 67 && G1.p <= 89 && sund, { G1, sund });
  const G2 = await page.evaluate(() => { const g = __g, b = g.bossCaves.boss(), T = g.jobT1.T1S; const p0 = g.synergy.brkOf(b).poise; g.jobArcher.brk(b, 18); const a = p0 - g.synergy.brkOf(b).poise; for (let i = 0; i < 3; i++) T.chill(g, b, g.skillCore); return { archer: +a.toFixed(2), chill: +(p0 - a - g.synergy.brkOf(b).poise).toFixed(2), stun: +(b.stunT || 0).toFixed(2) }; });
  ok('12.3: the archer\'s Break (18, archer.js brk) and three chill layers (3 + 3 + 10; no freeze on a boss)', G2.archer === 18 && G2.chill === 16 && G2.stun === 0, G2);
  const G3 = await page.evaluate(() => {
    const g = __g, S = g.synergy, b = g.bossCaves.boss(), p = g.player, B = S.brkOf(b);
    S.addBreak(b, 60); const broke = S.broken(b), max = B.max;
    const m1 = g.items.pre(b, {}).mul; const u = B.until; B.until = 0; const m0 = g.items.pre(b, {}).mul; B.until = u;
    p.skillId = 'rog_erebus_strike'; p.skillT = 0; const me = g.items.pre(b, {}).mul; p.skillId = null; p.skillT = -1;
    const c = { id: 'test', k: 1, s: null, e: {}, g, p, done: false, hitsOn: new Map() }; b.stunT = 0; g.skillCore.cc(c, b, { k: 'stun', dur: 3, boss: 0 }); const stun = +b.stunT.toFixed(2); b.stunT = 0;
    return { broke, max, ratio: +(m1 / m0).toFixed(3), erebus: +(me / m0).toFixed(3), stun };
  });
  await gwait(page, .2); const G4 = await gz();
  ok('12.3: at 0 the boss is BROKEN (the bar says so), and the next gauge is 25% bigger (125)', G3.broke && G4.broken && /BROKEN/.test(G4.lbl) && G3.max === 125, { G3, G4 });
  ok('12.3: broken: every blow +20% (outside the +30% cap); Erebus Strike +50% on top', G3.ratio === 1.2 && G3.erebus === 1.8, G3);
  ok('12.3: broken: a stun lands on the boss (1 s at most)', G3.stun === 1, G3);
  const G5 = await page.evaluate(() => { const g = __g, b = g.bossCaves.boss(), S = g.synergy; const n = S.addBreak(b, 10); S.brkOf(b).until = g.time; return { took: n, p: S.brkOf(b).poise, broken: S.broken(b) }; });
  ok('12.3: no Break while broken; after it the gauge is full again at 125', !G5.took && G5.p === 125 && !G5.broken, G5);
  // ---- Roy 29.10: the 12.4 rule on a boss too: its soft slow (the core's .6 s) and a broken boss's stun, half as long after 3 in 10 s
  const BD = await page.evaluate(() => {
    const g = __g, S = g.synergy, b = g.bossCaves.boss(), p = g.player, c = { id: 'test', k: 1, s: null, e: {}, g, p, done: false, hitsOn: new Map() }, out = { slow: [], stun: [] };
    S.brkOf(b).until = -1; b._syn.cc = [];
    for (let i = 0; i < 5; i++) { b.slowT = 0; b.slow = 0; g.skillCore.cc(c, b, { k: 'stun', dur: 3, boss: 0 }); out.slow.push(+b.slowT.toFixed(2)); }
    b.slowT = 0; b.slow = 0; b._syn.cc = [];
    S.addBreak(b, 1e3); out.broken = S.broken(b);
    for (let i = 0; i < 5; i++) { b.stunT = 0; g.skillCore.cc(c, b, { k: 'stun', dur: 3, boss: 0 }); out.stun.push(+b.stunT.toFixed(2)); }
    b.stunT = 0; S.brkOf(b).until = g.time; return out;
  });
  ok('12.4 (Roy 29.10): a boss under control 3 times in 10 s: its soft slow half as long after (.6 x3, then .3)', BD.slow.join() === '0.6,0.6,0.6,0.3,0.3', BD.slow);
  ok('12.4 (Roy 29.10): a broken boss: its stuns 1 s x3, then .5 s', BD.broken && BD.stun.join() === '1,1,1,0.5,0.5', BD);
  await page.evaluate(() => __g.interiors.leave()); await gwait(page, 1); await quiet(page);
  // ---- the rogue: mark + Backstab = always a critical
  ok('rogue at 60', (await asJob(page, 'rogue')).ok);
  const bc = await page.evaluate(() => { const g = __g, p = g.player, a = window.__F(1, 5), b = window.__F(-1, 5); g.synergy.apply(a, 'mark'); p.skillId = 'rog_backstab'; p.skillT = 0; const ca = g.items.critAdd(a), cb = g.items.critAdd(b); p.skillId = null; p.skillT = -1; return +(ca - cb).toFixed(3); });
  ok('12.2: a marked foe: Backstab always a critical (+100% crit chance)', bc === 1, bc);
  // ---- the archer: firestorm (a wind skill on a burning foe)
  ok('archer at 60', (await asJob(page, 'archer')).ok);
  const fs = await page.evaluate(async () => { const g = __g, p = g.player, S = g.synergy, e = window.__F(0, 8), f = window.__F(2, 9), n0 = S.stats.storm; e.addDot('burn', 5, 6); const t0 = g.time; while (g.time < t0 + .3) await new Promise((r) => setTimeout(r, 100)); p.skillId = 'zephyr'; p.skillT = 0; g.hitEnemy(e, .3, false, p.pos.clone(), {}); p.skillId = null; p.skillT = -1; return { storm: S.stats.storm - n0, near: g.skillCore.statusOn(f, 'burn').length }; });
  ok('12.2 firestorm: Zephyr\'s Gust on a burning foe spreads the burn to the foe beside it', fs.storm === 1 && fs.near >= 1, fs);
  // ---- 12.4 allies' blessings: +40% together
  const ac = await page.evaluate(async () => { const g = __g, H = g.hero, A = g.mageAllies; if (!A) return null; for (const id of ['a', 'b', 'c']) A._recv({ k: 'buff', id, power: .3, time: 30 }); await new Promise((r) => setTimeout(r, 800)); const tp = H.temp?.power || 0, base = H.stats.power - tp; return { k: +(tp / base).toFixed(3) }; });
  ok('12.4: three members\' blessings of +30% each: +40% together, no more', ac && ac.k > .35 && ac.k <= .401, ac);
  ok('solo: no page errors', !errors.length, errors.slice(0, 3));
  await ctx.close();
}

// ================================================================================================ party (two pages)
if (want('party')) {
  const t0 = Date.now();
  const [A, B] = await Promise.all([open('A', '&mode=online&dx=45&dz=10'), open('B', '&mode=online&dx=49&dz=12')]);
  await Promise.all([ready(A.page), ready(B.page)]);
  console.log(`      both in the world after ${Math.round((Date.now() - t0) / 1000)} s`);
  for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; __g.critBonus = -5; });
  const sees = (P, other) => until(P.page, (id) => !!(window.__rt?.players?.().get(id) && __rt.playerEntity(id) && __g.netAuth && __g.synergy), other, 240);
  ok('party: both see each other; authority and synergy are in', (await Promise.all([sees(A, ID.B), sees(B, ID.A)])).every(Boolean));
  // the same spot monsters on both, run by A (as tests/online_authority.mjs a.)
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
    return g.enemies.filter((e) => e.netId && !e.dead && Math.hypot(e.home.x - x, e.home.z - z) < 110).map((e) => e.netId).sort();
  }, { ...SPOT, sec: GEN_SEC, dx });
  const [la, lb] = [await fill(A, 0), await fill(B, 4)];
  const both = la.filter((i) => lb.includes(i));
  await sleep(6000);
  // one monster both have, A runs it, B has a copy; it stands still on A (its mind off: the checks read numbers, not a chase)
  let M = null;
  for (let i = 0; i < 20 && !M; i++) {
    M = await B.page.evaluate((ids) => { const p = __g.player.pos; const l = ids.map((id) => __g.netAuth.byNet.get(id)).filter((e) => e && !e.dead && e._n && !e._n.own && !e.elite && !e.T.flying); l.sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z)); return l[0]?.netId || null; }, both);
    if (!M) await sleep(1000);
  }
  const runA = M && await A.page.evaluate((id) => { const e = __g.netAuth.byNet.get(id); if (!e) return false; e.maxHp = e.hp = 1e7; return e._n.own; }, M);
  ok('party: a monster both pages have, run by A, a copy on B', !!M && runA, { M, both: both.length });
  const S_ = (P) => P.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id), S = g.synergy; if (!e) return null; return { act: S.activeOf(e), taken: +g.jobT1.takenMul(e).toFixed(3), expose: e._t1?.expose ? { n: e._t1.expose.n, on: e._t1.expose.until > g.time } : null, stun: +(e.stunT || 0).toFixed(2), focus: e._n.focus, own: e._n.own, badge: S._badges.get(e)?.key || '' }; }, M);
  const waitAct = (P, k, secs = 40) => until(P.page, ([id, k]) => { const e = __g.netAuth.byNet.get(id); return !!e && __g.synergy.activeOf(e).includes(k) && (__g.synergy._badges.get(e)?.key || '').includes(k); }, [M, k], secs); // (the badge too: drawn on the next frame)
  // ---- B sunders its copy: A's monster is Sundered, A's blows +10%
  const s0 = await S_(A);
  await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.jobT1.T1S.sunder(g, e); }, M);
  const gotS = await waitAct(A, 'sunder');
  const s1 = await S_(A);
  ok('12.1 / 18.2: B\'s Sunder (on its copy) is on A\'s monster too: A sees it and A\'s blows on it +10%', gotS && s0.taken === 1 && s1.taken === 1.1 && /sunder/.test(s1.badge), { s0, s1 });
  // ---- A marks it: B sees the mark and B's blows +18% (both)
  await A.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.synergy.apply(e, 'mark'); }, M);
  const gotM = await waitAct(B, 'mark');
  const m1 = await S_(B);
  const preB = await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id), F = g.enemies.find((x) => x !== e && !x.dead && x.netId && !x._t1); return F ? +(g.items.pre(e, {}).mul / g.items.pre(F, {}).mul).toFixed(3) : null; }, M);
  ok('12.1 / 18.2: A\'s Mark is on B\'s copy: B sees it (badge, sigil) and B\'s blows on it +18% with the Sunder', gotM && m1.taken === 1.18 && /mark/.test(m1.badge) && preB === 1.18, { m1, preB });
  // ---- A exposes it: on both, 3 crits each (each member's own)
  await A.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.synergy.apply(e, 'expose'); }, M);
  const gotE = await waitAct(B, 'expose');
  await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.items.pre(e, { crit: true }); }, M); // (one blow of B's)
  await sleep(1500);
  const [ea, eb] = await Promise.all([S_(A), S_(B)]);
  ok('12.1 / 18.2: A\'s Expose is on B\'s copy, and its three critical blows are each member\'s own (B used one: B 2, A still 3)', gotE && ea.expose?.on && eb.expose?.on && ea.expose.n === 3 && eb.expose.n === 2, { a: ea.expose, b: eb.expose });
  // ---- B stuns its copy: A's monster stops; on B the stun wears off (a copy's used to stick)
  await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id), c = { id: 'test', k: 1, s: null, e: {}, g, p: g.player, done: false, hitsOn: new Map() }; e._syn && (e._syn.cc = []); g.skillCore.cc(c, e, { k: 'stun', dur: 2.5 }); }, M);
  const gotStun = await until(A.page, (id) => (__g.netAuth.byNet.get(id)?.stunT || 0) > 0, M, 20);
  ok('12.2: B\'s stun on its copy stuns A\'s monster (the runner\'s): a rogue\'s ambush without stealth reads it on every page', gotStun, await S_(A));
  await gwait(B.page, 3);
  const stB = await S_(B);
  ok('a copy\'s stun wears off on its own page (it used to stay for ever: no update of its own)', stB.stun === 0, stB);
  // ---- B taunts it: A's monster turns to B
  await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.jobT1.T1S.taunt(g, e); }, M);
  const gotT = await until(A.page, ([id, b]) => __g.netAuth.byNet.get(id)?._n?.focus === b, [M, ID.B], 20);
  ok('12.2: B\'s Challenge on its copy: A\'s monster (A runs it) goes after B (the boss\'s back free for the others)', gotT, await S_(A));
  // ---- pictures: B's view of the monster with its statuses (he, en)
  await B.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id), p = g.player, a = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z); const x = e.pos.x - Math.sin(a) * 4.5, z = e.pos.z - Math.cos(a) * 4.5; p.pos.set(x, g.world.ground(x, z), z); p.facing = a; g.synergy.apply(e, 'sunder'); g.synergy.apply(e, 'mark'); }, M);
  await A.page.evaluate((id) => { const g = __g, e = g.netAuth.byNet.get(id); g.synergy.apply(e, 'expose'); g.synergy.apply(e, 'shock'); e.addDot('burn', 1, 8); }, M);
  await waitAct(B, 'burn', 15); await B.page.evaluate(() => { __g.cam.zoom = .6; }); await gwait(B.page, .8); // (the wheel's nearest: the badges readable)
  const setLang = (P, l) => P.page.evaluate(async (l) => { (await import('/js/i18n.js')).setLang(l); }, l);
  await shot(B.page, 'synergy-status-from-B-en-v2.png');
  await setLang(B, 'he'); await gwait(B.page, .3); await shot(B.page, 'synergy-status-from-B-he-v2.png'); await setLang(B, 'en');

  // ---- the boss: one Break gauge for both
  for (const P of [A, B]) await P.page.evaluate(() => { __g.netAuth.caveEpoch = () => 4242; for (const e of __g.enemies) if (e.wild) e.dispose(); });
  const enterBoss = (P) => P.page.evaluate(() => { const c = __g.bossCaves.byId('kithairon'); __g.teleport(c.x, c.z); return __g.bossCaves.enter('kithairon'); });
  await Promise.all([enterBoss(A), enterBoss(B)]);
  const inBoss = (P) => until(P.page, () => __g.world.realm?.id === 'interior:cave:boss_kithairon' && !!__g.bossCaves.boss() && !__g.interiors.busy, null, 120);
  ok('party: both in the boss cave', (await Promise.all([inBoss(A), inBoss(B)])).every(Boolean));
  await until(B.page, () => { const b = __g.bossCaves.boss(); return !!b?._n && !b._n.own; }, null, 30);
  await A.page.evaluate(() => { const b = __g.bossCaves.boss(); b.maxHp = b.hp = 1e8; b.damage(1, __g.player.pos.clone(), { noLevel: true }); });
  await sleep(2500);
  const gz = (P) => P.page.evaluate(() => { const b = __g.bossCaves.boss(), el = document.querySelector('.bossbar .bb-poise'), S = __g.synergy; if (!b) return null; const B = S.brkOf(b); return { own: b._n?.own, p: B.poise, shown: Math.round(S.shownPoise(b)), max: B.max, broken: S.broken(b), ui: el && !el.hidden ? { p: +el.dataset.p, lbl: el.querySelector('.bbk-lbl')?.textContent } : null }; });
  await until(A.page, () => !!__g.bossCaves.boss()?._n?.own, null, 30); await until(B.page, () => { const b = __g.bossCaves.boss(); return !!b?._n && !b._n.own; }, null, 30);
  const nowB = await B.page.evaluate(() => { const b = __g.bossCaves.boss(); __g.synergy.addBreak(b, 30); return Math.round(__g.synergy.shownPoise(b)); });
  const gotA = await until(A.page, () => { const b = __g.bossCaves.boss(); return b && __g.synergy.brkOf(b).poise === 70; }, null, 40);
  await sleep(1500);
  const [ga, gb] = await Promise.all([gz(A), gz(B)]);
  ok('12.3: B\'s Break shows on B at once (70), A (the runner) takes it off the one gauge', nowB === 70 && gotA && ga.own && !gb.own, { nowB, ga, gb });
  ok('12.3: the same gauge on both pages (70 / 100), under the boss\'s bar on both', ga.p === 70 && gb.p === 70 && gb.shown === 70 && ga.ui?.p === 70 && gb.ui?.p === 70, { ga, gb });
  await shot(B.page, 'synergy-break-gauge-from-B-en-v2.png');
  await setLang(B, 'he'); await B.page.evaluate(async () => { const b = __g.bossCaves.boss(), { t } = await import('/js/i18n.js'); if (b?.ui && b.B) { b.ui.querySelector('b').textContent = t(b.B.name); } }); await gwait(B.page, .3);
  await shot(B.page, 'synergy-break-gauge-from-B-he-v2.png'); await setLang(B, 'en');
  const bossName = (P) => P.page.evaluate(async () => { const b = __g.bossCaves.boss(), { t } = await import('/js/i18n.js'); if (b?.ui && b.B) b.ui.querySelector('b').textContent = t(b.B.name); });
  await bossName(B);
  // A breaks it: BROKEN on both
  await A.page.evaluate(() => { const b = __g.bossCaves.boss(); __g.synergy.addBreak(b, 80); });
  const brB = await until(B.page, () => { const b = __g.bossCaves.boss(); return b && __g.synergy.broken(b); }, null, 40);
  await Promise.all([gwait(A.page, .4), gwait(B.page, .4)]); // (the bar is drawn on the next frame)
  const [ba, bb] = await Promise.all([gz(A), gz(B)]);
  const preBB = await B.page.evaluate(() => { const g = __g, b = g.bossCaves.boss(), B = g.synergy.brkOf(b), m1 = g.items.pre(b, {}).mul, u = B.until; B.until = 0; const m0 = g.items.pre(b, {}).mul; B.until = u; return +(m1 / m0).toFixed(3); });
  ok('12.3: A breaks it: BROKEN on both pages (B\'s bar says so), the next gauge 125 on both, B\'s blows +20%', brB && ba.broken && bb.broken && /BROKEN/.test(bb.ui?.lbl || '') && ba.max === 125 && bb.max === 125 && preBB === 1.2, { ba, bb, preBB });
  await gwait(B.page, .4);
  await shot(B.page, 'synergy-broken-from-B-en-v2.png');
  await setLang(B, 'he'); await bossName(B); await gwait(B.page, .3); await shot(B.page, 'synergy-broken-from-B-he-v2.png'); await setLang(B, 'en'); await bossName(B);
  const wire = { sy: counts.ev.sy || 0, bytes: counts.b_sy || 0 };
  ok('party: the synergy messages are few and small (sy)', wire.sy > 0 && wire.bytes / Math.max(1, wire.sy) < 1500, wire);
  ok('party: no page errors', !A.errors.length && !B.errors.length, [...A.errors, ...B.errors].slice(0, 3));
  await A.ctx.close(); await B.ctx.close();
}

// ================================================================================================ campaign
if (want('campaign')) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  await gwait(page, 1);
  const c = await page.evaluate(() => ({ syn: !!__g.synergy, jb: typeof __g.jobBreak, items: !!__g.items?._syn, css: !!document.getElementById('syn-css'), hit: __g.hitEnemy.toString().includes('skillHit(e, skillNow()') }));
  ok('campaign: no synergy, no Break, the items and blows untouched', !c.syn && c.jb === 'undefined' && !c.items && !c.css && !c.hit, c);
  await ctx.close();
}

console.log(`JOBS SYNERGY: ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
