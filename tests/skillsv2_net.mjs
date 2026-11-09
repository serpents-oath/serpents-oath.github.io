// SKILLS V2, package N: the network in the real game (js/skillsv2/net.js; MIGRATION.md 4; RUNTIME_API.md 6 and 8).
// Three pages over the stand-in Realtime of tests/skillsv2_runtime.mjs (every broadcast really signed): A casts with the switch on,
// B watches with it on, C with it off.
//   legacy    a v2 cast with a legacy id goes out once as [n, 'k', legacy, dx, dz, base pose, dur, v2 id]; one with no legacy id as
//             [n, 'k', v2 id, dx, dz, base pose, dur] (seven fields: no repeat); no second 's' act, and her p.skillAnim is never
//             hidden while the cast starts (the runtime's old way to keep realtime's pose watcher quiet); C draws the legacy look,
//             and nothing for a v2 id it does not know; B swaps in the v2 id either way
//   looks     on B: a pack's registered remote look (net.js REMOTE_LOOKS) plays instead of the generic one, on a visual-only cast
//             (her body a copy, B's hero, mana, cooldowns untouched); a pack's overrideSkill hooks are replayed the same way;
//             a v2 skill with no pack look falls back to remotefx.js's generic look; the replays end and leave nothing behind
//   buffs     A's v2 buff shows its look on A's body on B (showOn 'party'); a party buff message (jbuff 'v2_<id>') puts its look on
//             each member it reached; B's own blessing from the party reads the record's name and look in the Buff Bar
//   foes      a foe's statuses on B show as one look (showOn 'enemy') and fade when they end
//   traffic   no new message kinds: the broadcasts are the ones the game already sends, one act per cast
//   errors    no page errors on any page
//   PORT=12930 node tests/skillsv2_net.mjs        (serves this folder itself on PORT)
import { ROOT, serve, browserUp, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12930);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

const ID = { A: '00000000-0000-4000-8000-00000000000a', B: '00000000-0000-4000-8000-00000000000b', C: '00000000-0000-4000-8000-00000000000c' };
const NAME = { A: 'Alkmene', B: 'Bias', C: 'Kreon' };
const pages = {}, joined = new Map(), presence = new Map(), keys = {}, queues = {}, acts = [], events = [];
const deliver = (name, msg) => { const p = pages[name]; if (!p) return; queues[name] = (queues[name] || Promise.resolve()).then(() => p.evaluate((m) => window.__busIn?.(m), msg).catch(() => {})); };
const syncPres = (topic) => { const P = presence.get(topic) || new Map(); for (const n of joined.get(topic) || []) { const state = {}; for (const [k, meta] of P) state[k] = [meta]; deliver(n, { t: 'sync', topic, state }); } };
function bus(name, m) {
  const set = (t) => { let s = joined.get(t); if (!s) joined.set(t, (s = new Set())); return s; };
  if (m.t === 'join') { set(m.topic).add(name); if (m.topic === 'world') syncPres('world'); }
  else if (m.t === 'leave') { set(m.topic).delete(name); const P = presence.get(m.topic); if (P?.delete(ID[name])) syncPres(m.topic); }
  else if (m.t === 'drop') { for (const s of joined.values()) s.delete(name); for (const [t, P] of presence) if (P.delete(ID[name])) syncPres(t); }
  else if (m.t === 'track') { let P = presence.get(m.topic); if (!P) presence.set(m.topic, (P = new Map())); P.set(m.key, m.meta); syncPres(m.topic); }
  else if (m.t === 'bc') {
    events.push([name, m.event, String(m.topic).split(':')[0]]);
    try { if (m.event === 'st') { const e = JSON.parse(m.payload.d).e; if (e) acts.push([name, Date.now(), e]); } } catch { /* */ }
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
    join() { bus({ t: 'join', topic: this.topic }); setTimeout(() => { if (!this.sock.chans.has(this)) return; this.st = 'joined'; this.cb?.('SUBSCRIBED'); }, 40); }
    async send({ event, payload }) { if (this.st !== 'joined') return 'error'; bus({ t: 'bc', topic: this.topic, event, payload }); return 'ok'; }
    async track(meta) { if (this.st !== 'joined') return 'error'; bus({ t: 'track', topic: this.topic, key: this.opts.config.presence.key, meta }); return 'ok'; }
    presenceState() { return this.state; }
    in(m) { if (this.st !== 'joined') return; if (m.t === 'bc') for (const [ty, , cb] of this.hs) if (ty === 'broadcast') cb({ event: m.event, payload: m.payload }); if (m.t === 'sync') { this.state = m.state; for (const [ty, , cb] of this.hs) if (ty === 'presence') cb(); } }
  }
  class FakeRC {
    constructor() { this.chans = new Set(); window.__sock = this; }
    async setAuth() {} channel(topic, opts) { return new FakeCh(this, topic, opts); }
    removeChannel(c) { this.chans.delete(c); c.st = 'closed'; bus({ t: 'leave', topic: c.topic }); }
    disconnect() { for (const c of [...this.chans]) this.removeChannel(c); } isConnected() { return true; } connect() {}
  }
  window.__busIn = (m) => { for (const c of window.__sock?.chans || []) if (c.topic === m.topic) c.in(m); };
  (async () => {
    const C = await import('/js/online/client.js'), R = await import('/js/online/realtime.js');
    Object.assign(C.online, { configured: () => true, signedIn: () => true, accessToken: async () => 'tok', select: async () => [{ id: me, name }], rpc: (fn, a) => window.__rpc(fn, a || {}) });
    R.RT.vendor = async () => ({ default: { RealtimeClient: FakeRC } });
  })();
};
const open = async (name, extra) => {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  await ctx.exposeBinding('__bus', (src, m) => bus(name, m)); await ctx.exposeBinding('__rpc', async (src, fn, a) => rpc(name, fn, a));
  await ctx.addInitScript(STUB, { me: ID[name], name: NAME[name] });
  const page = await ctx.newPage(); pages[name] = page; const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', name, String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&hour=11&mode=online${extra}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  return { name, page, ctx, errors };
};
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 250 }); return true; } catch { return false; } };

const [A, B, C] = await Promise.all([open('A', '&dx=45&dz=10&skillsv2=1'), open('B', '&dx=49&dz=12&skillsv2=1'), open('C', '&dx=47&dz=13')]);
try {
  // (three pages on a software GPU: their frames are not drawn, so each page's game loop keeps a usable rate under load; every
  // piece of the logic still runs: avatars, acts, the looks' objects in the scene)
  for (const P of [A, B, C]) await P.page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.lull = 1e9; if (__g.R) __g.R.render = () => {}; });
  await until(A.page, () => !!__g.skillsV2?.net, null, 90); await until(B.page, () => !!__g.skillsV2?.net, null, 90);
  const seen = await Promise.all([B, C].map((P) => until(P.page, (id) => { const a = window.__rt?.layer?.avatars?.get?.(id); return !!a && a.shown && !!__g.remoteFx; }, ID.A, 150)));
  ok('setup: B and C see A in the world; net is installed on A and B, not on C', seen.every(Boolean) && (await C.page.evaluate(() => !__g.skillsV2)), seen);
  await sleep(600); // (net's beat: the sender, the receiver and remotefx wrapped)
  const kinds0 = new Set(events.map((e) => e[1] + '@' + e[2]));
  ok('setup: B\'s remotefx and receive hook are wrapped (runtime, then net) before the test watches them', await until(B.page, () => !!__g.remoteFx?._sv2net && !!window.__rt?.hooks?.onState?._sv2net, null, 60));
  for (const P of [B, C]) await P.page.evaluate(async () => { const M = await import('/js/online/remotefx.js'); M.RFX.perSecond = 1e9; M.RFX.perPlayerGap = 0; const fx = __g.remoteFx; window.__calls = []; const f = fx.skill; fx.skill = (cid, a, id, dx, dz) => { const r = f(cid, a, id, dx, dz); window.__calls.push([id, r]); return r; }; });
  // A: every write to her skillAnim while a v2 cast starts is logged (a null there is the old hiding)
  await A.page.evaluate(() => {
    const p = __g.player, R = __g.skillsV2.runtime; let v = p.skillAnim; window.__nulls = [];
    Object.defineProperty(p, 'skillAnim', { configurable: true, enumerable: true, get: () => v, set(x) { if (!x && R.isV2(p.skillId) && p.skillT >= 0 && p.skillT < .5) window.__nulls.push([p.skillId, +p.skillT.toFixed(3)]); v = x; } });
  });
  const pick = await A.page.evaluate(() => {
    const C = __g.skillsV2.catalog;
    const war = C.SKILLS.filter((r) => r.class === 'warrior' && r.job_tier === 1);
    const noLeg = C.SKILLS.filter((r) => !r.legacy_ids.length && r.cast_time >= .5 && r.slot === 'core' && r.class === 'warrior');
    return { leg: 'war1_thrust', noLeg: noLeg[0]?.skill_id, plain: noLeg[1]?.skill_id || war.find((r) => r.skill_id !== 'war1_thrust' && r.category === 'Attack')?.skill_id, buff: 'war1_stoneskin' };
  });
  console.log('      picked:', JSON.stringify(pick));
  // B: a pack's registered remote look for the legacy one, a pack's hooks for the one with no legacy id; the third has none
  await B.page.evaluate(async (pick) => {
    const N = await import('/js/skillsv2/net.js'), R = __g.skillsV2.runtime; window.__pack = []; window.__hk = [];
    N.registerRemoteLook(pick.leg, (c, ctx) => { window.__pack.push({ remote: ctx.remote, body: c.p !== __g.player, same: ctx.g.player === c.p }); c.at(.05, 'impact', () => { c.kit.flash({ x: c.p.pos.x, y: c.p.pos.y + 1, z: c.p.pos.z }, { color: '#ff0', r: 1 }); window.__pack.push('flash'); }); });
    // (the class packs (warrior, archer) give every one of their records a look on every v2 page: B drops it for the two picks
    // below, so one is the pack's hooks alone and the other has no pack look at all, as these checks mean; their poses stay)
    const O = (await import('/js/skillsv2/runtime.js')).OVERRIDES.get(pick.plain); if (O) { delete O.look; delete O.hooks; delete O.remote; delete O.run; }
    R.overrideSkill(pick.noLeg, { look: undefined, remote: undefined, hooks: { windup(c) { window.__hk.push(['windup', !!c.remote]); }, impact(c, h, ctr, foes) { window.__hk.push(['impact', !!c.remote, foes.length]); } } });
    const H = __g.hero; window.__b0 = { hp: H.hp, mp: H.mp, cds: JSON.stringify(H.cds), kit: __g.skillCore.kit.live.length };
  }, pick);
  const cast = (id) => A.page.evaluate((id) => { const g = __g, H = g.hero; g.skillsV2.runtime.learn(id); g.townPeace = false; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; const p = g.player; p.skillT = -1; p.atk = -1; p.roll = -1; p.drinkT = -1; return g.castSkillId(id); }, id);
  const res = {};
  // (a page that runs slowly may let an act age past avatars.js's 1.5 s window and skip it: a cast is tried again, up to 3 times)
  for (const k of ['leg', 'noLeg', 'plain', 'buff']) {
    const id = pick[k]; if (!id) { res[k] = null; continue; }
    for (let tries = 1; tries <= 3; tries++) {
      for (const P of [B, C]) await P.page.evaluate(() => { window.__calls.length = 0; });
      const n0 = acts.length, s0 = await B.page.evaluate(() => ({ ...__g.skillsV2.net.stats, rtRecv: __g.skillsV2.runtime.stats.recv }));
      const did = await cast(id);
      const legacy = await A.page.evaluate((id) => __g.skillsV2.catalog.skill(id).legacy_ids[0] || null, id);
      const lang = await A.page.evaluate((id) => __g.skillsV2.catalog.skill(id).animation_spec.pose, id);
      const gotB = await until(B.page, (id) => window.__calls.some((c) => c[0] === id), id, 12);
      const posedB = await until(B.page, ([cid, lang]) => window.__rt.layer.avatars.get(cid)?.rig?._sv2At?.lang === lang, [ID.A, lang], 6);
      const wantC = legacy || id; const gotC = await until(C.page, (id) => window.__calls.some((c) => c[0] === id), wantC, 12);
      await sleep(1600);
      const mine = acts.slice(n0).filter((a) => a[0] === 'A');
      const b = await B.page.evaluate((id) => ({ call: window.__calls.find((c) => c[0] === id)?.[1], stats: { ...__g.skillsV2.net.stats, rtRecv: __g.skillsV2.runtime.stats.recv } }), id);
      const cOk = await C.page.evaluate((id) => window.__calls.find((c) => c[0] === id)?.[1], wantC);
      res[k] = { id, tries, did, legacy, k: mine.filter((a) => a[2][1] === 'k').map((a) => a[2]), s: mine.filter((a) => a[2][1] === 's').length, gotB, posedB, bCall: b.call, gotC, cOk,
        d: Object.fromEntries(Object.entries(b.stats).map(([x, v]) => [x, v - (s0[x] || 0)])) };
      if (gotB && gotC) break;
    }
  }
  console.log('      casts:', JSON.stringify(res));
  for (const P of [A, B, C]) console.log('      fps', P.name, await P.page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })));
  const L = res.leg, NL = res.noLeg, PL = res.plain, BF = res.buff;
  ok('legacy: a v2 cast with a legacy id goes out once as [n, k, legacy, dx, dz, pose, dur, v2 id], no second pose act', L.did && L.legacy && L.k.length === 1 && L.k[0][2] === L.legacy && L.k[0][7] === L.id && typeof L.k[0][5] === 'string' && L.s === 0, L);
  ok('legacy: one with no legacy id goes out once as [n, k, v2 id, dx, dz, pose, dur] (seven fields), no second pose act', !!NL && NL.did && NL.k.length === 1 && NL.k[0][2] === NL.id && NL.k[0].length === 7 && NL.s === 0, NL);
  const nulls = await A.page.evaluate(() => window.__nulls);
  ok('legacy: her p.skillAnim is never hidden while a v2 cast starts (the duplicate-pose gap)', nulls.length === 0, nulls);
  ok('legacy: C (switch off) draws the legacy look; nothing for a v2 id it does not know', L.gotC && L.cOk === true && NL.gotC && NL.cOk === false, { L: [L.gotC, L.cOk], NL: [NL.gotC, NL.cOk] });
  ok('legacy: B (switch on) swaps in the v2 id either way, and plays the v2 pose on A\'s body', L.gotB && NL.gotB && L.d.rtRecv === 1 && NL.d.rtRecv === 1 && L.posedB && NL.posedB, { L: [L.gotB, L.d.rtRecv, L.posedB], NL: [NL.gotB, NL.d.rtRecv, NL.posedB] });
  const pack = await B.page.evaluate(() => ({ pack: window.__pack, hk: window.__hk }));
  ok('looks: B plays the pack\'s registered remote look (not the generic) on a visual-only cast (a copy of A\'s body)', L.bCall === true && L.d.replays === 1 && L.d.generic === 0 && pack.pack.some((x) => x?.remote && x.body && x.same) && pack.pack.includes('flash'), { d: L.d, pack: pack.pack });
  ok('looks: B replays a pack\'s overrideSkill hooks for a remote cast (windup, impact, marked remote)', NL.bCall === true && NL.d.replays === 1 && pack.hk.some((x) => x[0] === 'windup' && x[1]) && pack.hk.some((x) => x[0] === 'impact' && x[1]), { d: NL.d, hk: pack.hk });
  ok('looks: a v2 skill with no pack look falls back to the generic remote look (remotefx.js)', !!PL && PL.bCall === true && PL.d.replays === 0 && PL.d.generic === 1, PL);
  await sleep(1500);
  const after = await B.page.evaluate(() => { const H = __g.hero, b0 = window.__b0; return { b0, hp: H.hp, mp: H.mp, cds: JSON.stringify(H.cds), replays: __g.skillsV2.net.replays(), broken: [...__g.skillsV2.net.broken] }; });
  ok('looks: visual only on B (her health, mana and cooldowns untouched); the replays end; none broke', after.hp === after.b0.hp && after.mp === after.b0.mp && after.cds === after.b0.cds && after.replays === 0 && !after.broken.length, after);
  // ---- buffs
  const bf = await B.page.evaluate(async ([cid, id]) => {
    const N = __g.skillsV2.net, b = N.bodies.get(cid), V = __g.skillsV2.vfx, rec = __g.skillsV2.catalog.skill(id);
    return { want: rec.buff?.vis, keys: b ? [...b.list.keys()] : [], looks: b ? V.looksOf(b.host).map((x) => x.kind) : [] };
  }, [ID.A, BF?.id]);
  ok('buffs: A\'s v2 buff shows its look on A\'s body on B (showOn party), with no message of its own', !!BF && BF.did && BF.k.length === 1 && bf.want && bf.keys.includes('v2:' + BF.id) && bf.looks.includes(bf.want), { bf, k: BF?.k });
  const pb = await B.page.evaluate(async (cid) => {
    const g = __g, N = g.skillsV2.net, C = g.skillsV2.catalog, rec = C.SKILLS.find((r) => r.buff?.party && r.buff.vis !== 'plate_bands');
    const a = window.__rt.layer.avatars.get(cid);
    const n = N.showPartyBuff({ type: 'jbuff', from: 'someone-else', kind: 'v2_' + rec.skill_id, x: a.x, z: a.z, f: 0, r: 12, dur: 4 });
    const far = N.showPartyBuff({ type: 'jbuff', from: 'someone-else', kind: 'v2_' + rec.skill_id, x: a.x + 80, z: a.z, f: 0, r: 12, dur: 4 });
    const b = N.bodies.get(cid), looks = g.skillsV2.vfx.looksOf(b.host).map((x) => x.kind);
    g.partyBuff?.apply?.({ kind: 'v2_' + rec.skill_id, guard: .2, dur: 4, color: '#fff' });
    for (let i = 0; i < 40 && !(g.skillsV2.last || []).some((e) => e.key === 'pb:v2_' + rec.skill_id && e.name === rec.name.en); i++) await new Promise((r) => setTimeout(r, 250));
    const fxb = (g.skillFx.buffs || []).map((x) => [x.id, x.skill || null]), keys = (g.skillsV2.last || []).map((e) => e.key);
    const tile = (g.skillsV2.last || []).find((e) => e.key === 'pb:v2_' + rec.skill_id);
    return { id: rec.skill_id, vis: rec.buff.vis, n, far, looks, pb: !!g.partyBuff, tile: tile ? { name: tile.name, vis: tile.vis, party: tile.party } : null, name: rec.name.en, fxb, keys };
  }, ID.A);
  ok('buffs: a party buff message (jbuff v2_<id>) puts its look on each member it reached, not on one out of range', pb.n >= 1 && pb.far === 0 && pb.looks.includes(pb.vis), pb);
  ok('buffs: B\'s own blessing from the party shows the record\'s name and look in the Buff Bar', !pb.pb || (pb.tile && pb.tile.name === pb.name && pb.tile.vis === pb.vis && pb.tile.party), pb);
  const kinds1 = [...new Set(events.map((e) => e[1] + '@' + e[2]))].filter((k) => !kinds0.has(k)); // (before the foe below: its runner's monster sync is the game's own)
  // ---- foes
  const fo = await B.page.evaluate(async () => {
    const g = __g, p = g.player.pos, f = g.spawnEnemy('boar', p.x + 3, p.z + 2, { level: 10, spawnFx: false }); f.update = () => {}; f.state = 'idle';
    const now = g.skillFx.now(); f._sv2st = { mark: now + 30, sunder: now + 30 };
    for (let i = 0; i < 40 && !g.skillsV2.vfx.looksOf(f).length; i++) await new Promise((r) => setTimeout(r, 250));
    const dbg = { inList: g.enemies.includes(f), hidden: !!f.hidden, dead: !!f.dead, st: g.skillsV2.net.statusLooks(f, g.skillFx.now()).map((x) => x.kind) };
    const on = g.skillsV2.vfx.looksOf(f).filter((x) => !x.out).map((x) => x.kind);
    f._sv2st = {}; for (let i = 0; i < 60 && g.skillsV2.vfx.looksOf(f).length; i++) await new Promise((r) => setTimeout(r, 250));
    const off = g.skillsV2.vfx.looksOf(f).length;
    f.dead = true;
    return { on, off, dbg };
  });
  ok('foes: a foe\'s statuses show as one look on B (showOn enemy: mark first), and fade when they end', fo.on.length === 1 && fo.on[0] === 'reticle' && fo.off === 0, fo);
  // ---- traffic
  ok('traffic: no new message kinds (the casts rode the position message as one act each)', kinds1.length === 0 && [L, NL, PL, BF].every((x) => !x || x.k.length === 1), { kinds0: [...kinds0], new: kinds1 });
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 600)); }
for (const P of [A, B, C]) ok('errors: no page errors on ' + P.name, P.errors.length === 0, P.errors.slice(0, 2));
for (const P of [A, B, C]) await P.ctx.close();
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\nskillsv2_net: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
