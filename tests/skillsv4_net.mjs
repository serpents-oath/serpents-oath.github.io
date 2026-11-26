// SKILLS V4: other players see a v4 cast as it is (js/skillsv4/net.js; realtime.js queueSkill / actOf). Two pages over the
// stand-in Realtime of tests/skillsv2_net.mjs (every broadcast really signed), both with ?skillsv4=1: A a warrior of job 5 at 250
// casts, B watches.
//   wire      A's v4 cast goes out once as [n, 'k', cell number, dx, dz, pose, dur] (a number, not the SKL id), no second pose act
//   look      B replays the skill's own look (net.js stats.replays, not the generic look) and A's pose plays on B
//   sandbox   B replays every authored v4 skill as if A cast it: none breaks, and B's hero (health, mana, cooldowns, blessings,
//             her weapon's reach), her hooks (g.hitEnemy, g.basicHit, jobs.evade, player.damage, items.onKill / hurt) and the
//             skills' shared state (vfx.js B03_STATE, EVADE) are exactly as before; the replays end
//   party     v4's party prims reach a real party member: Olympian Bulwark's shell, the War Drum's blessing, a party heal (and
//             Spell Focus's 15% more healing) arrive on B; out of the party B takes nothing
//   budget    many casts at once: the live replays never weigh more than RV4.weight (a normal 3, an ultimate 6) nor number more
//             than RV4.max; the rest, and a cast further than RV4.full, get the generic pooled look; the kit's draws at the peak
//   errors    no page errors on either page
//   PORT=12934 node tests/skillsv4_net.mjs        (serves this folder itself on PORT)   Env: PW_CORE, CHROMIUM
import { ROOT, serve, browserUp, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12934);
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

const [A, B] = await Promise.all([open('A', '&dx=45&dz=10&skillsv4=1&skillswa=0&lvl=250&god=1'), open('B', '&dx=49&dz=12&skillsv4=1&skillswa=0&lvl=250&god=1')]);
try {
  for (const P of [A, B]) await P.page.evaluate(() => { __g.godmode = true; if (__g.spawner) __g.spawner.lull = 1e9; if (__g.R) { __g.R.render0 = __g.R.render; __g.R.render = () => {}; } });
  const v4 = await Promise.all([A, B].map((P) => until(P.page, () => !!__g.sv4 && !!__g.sv4Net, null, 150)));
  const seen = await until(B.page, (id) => { const a = window.__rt?.layer?.avatars?.get?.(id); return !!a && a.shown && !!__g.remoteFx?._sv4net; }, ID.A, 150);
  ok('setup: v4 and its net on both pages; B sees A, its remotefx wrapped', v4.every(Boolean) && seen, { v4, seen });
  // A: a warrior of job 5 at 250 (the page's stand-in server), two of batch 2 learnt; out of the town's peace
  const setA = await A.page.evaluate(async () => {
    const g = __g, { devServer } = await import('/js/online/jobsdev.js');
    const dv = devServer(g, { level: 250, exp: 0, lethe: 1, jobs: { warrior: { level: 250, exp: 0, tier: 5, path: null, alloc: { str: 0, dex: 0, int: 0, vit: 0, wis: 0 }, frac: 0 } }, active: 'warrior' });
    g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.hero.clamp?.(); g.jobs.refresh();
    const H = g.hero; H.addItem('drachma', 5e7); const out = {};
    for (const id of ['SKL-030', 'SKL-026']) { const r = await g.sv4.learn(id); out[id] = r.ok || r.code === 'SKILL_KNOWN' ? true : r.code; if (!H.skills.includes(id)) { g.learnSkill?.(id); if (!H.skills.includes(id)) H.skills.push(id); } } // (a network test: the skill given when the stand-in refuses it)
    g.townPeace = false;
    return { out, job: g.jobs.active, tier: g.jobs.tier };
  });
  console.log('      A:', JSON.stringify(setA));
  for (const P of [B]) await P.page.evaluate(async () => { const M = await import('/js/online/remotefx.js'); M.RFX.perSecond = 1e9; M.RFX.perPlayerGap = 0; const fx = __g.remoteFx; window.__calls = []; const f = fx.skill; fx.skill = (cid, a, id, dx, dz) => { const pose = a?.act?.id || null; const r = f(cid, a, id, dx, dz); window.__calls.push([id, r, pose]); return r; }; });
  // ---- wire and look: A casts, B replays
  const res = {};
  for (const id of ['SKL-030', 'SKL-026']) {
    let r = null;
    for (let tries = 1; tries <= 3; tries++) {
      await B.page.evaluate(() => { window.__calls.length = 0; });
      const n0 = acts.length, s0 = await B.page.evaluate(() => ({ ...__g.sv4Net.stats }));
      const did = await A.page.evaluate((id) => { const g = __g, H = g.hero, p = g.player; if (!H.skills.includes(id)) { g.learnSkill?.(id); if (!H.skills.includes(id)) H.skills.push(id); } g.townPeace = false; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; p.skillT = -1; p.atk = -1; p.roll = -1; p.drinkT = -1; const r = g.castSkillId(id); return r === false ? { no: true, why: g.jobs?.skillLock?.(id) ?? null, has: H.skills.includes(id), mp: H.mp, need: (window.__SK = null) } : r; }, id);
      const n = +id.slice(4), gotB = await until(B.page, (n) => window.__calls.some((c) => c[0] === n), n, 12);
      await sleep(800);
      const mine = acts.slice(n0).filter((a) => a[0] === 'A');
      const b = await B.page.evaluate((n) => { const c = window.__calls.find((c) => c[0] === n); return { call: c?.[1], pose: c?.[2] || null, d: __g.sv4Net.stats }; }, n);
      r = { id, tries, did, k: mine.filter((a) => a[2][1] === 'k').map((a) => a[2]), s: mine.filter((a) => a[2][1] === 's').length, gotB, poseB: b.pose, bCall: b.call,
        d: Object.fromEntries(Object.entries(b.d).map(([x, v]) => [x, v - (s0[x] || 0)])) };
      if (gotB) break;
    }
    res[id] = r;
  }
  console.log('      casts:', JSON.stringify(res));
  for (const id of ['SKL-030', 'SKL-026']) {
    const r = res[id], n = +id.slice(4);
    ok(`wire ${id}: goes out once as [n, k, ${n}, dx, dz, pose, dur] (its cell number), no second pose act`, r.did !== false && !r.did?.no && r.k.length === 1 && r.k[0][2] === n && typeof r.k[0][5] === 'string' && r.s === 0, r);
    ok(`look ${id}: B replays its own look (not the generic), A's pose plays on B`, r.gotB && r.bCall === true && r.d.replays === 1 && r.d.generic === 0 && !!r.poseB && r.poseB === r.k[0]?.[5], r);
  }
  // ---- party: v4's party prims reach a real party member on another page (allies.js: the signed 'jb' zone message, taken only
  // from her own party within 40 m, numbers clamped there); a page out of the party takes nothing
  // (the stand-in has no party server: social/index.js's refresh publishes party_id null; the test's party stands over it)
  const party = async (id) => { await Promise.all([A, B].map((P) => P.page.evaluate((id) => { const rt = window.__rt, f = rt.__sms0 || (rt.__sms0 = rt.setMyState); window.__party = id;
    rt.setMyState = (p) => f.call(rt, p && 'party_id' in p ? { ...p, party_id: window.__party } : p); rt.setMyState({ party_id: id }); }, id))); };
  await party('party-v4');
  const peer = await until(A.page, (id) => (__g.mageAllies?.peers?.() || []).some((x) => x.character_id === id), ID.B, 90)
    && await until(B.page, (id) => (__g.mageAllies?.peers?.() || []).some((x) => x.character_id === id), ID.A, 90);
  const bState = () => B.page.evaluate(() => { const g = __g, A = g.mageAllies, H = g.hero, t0 = g.skillFx?.now?.() ?? 0;
    return { shield: +(A.shieldLeft() / H.maxHp).toFixed(3), hot: +A.S.hots.reduce((x, h) => x + h.per * h.left, 0).toFixed(4), drum: (g.skillFx?.buffs || []).some((b) => b.id === 'jb_sv4_wardrum' && b.until > t0) }; });
  const bReset = () => B.page.evaluate(() => { const A = __g.mageAllies; A.S.shield = null; A.S.hots.length = 0; });
  const castA = (id) => A.page.evaluate((id) => { const g = __g, H = g.hero, p = g.player; if (!H.skills.includes(id)) { g.learnSkill?.(id); if (!H.skills.includes(id)) H.skills.push(id); }
    g.townPeace = false; H.mp = H.maxMp; H.cds = {}; H.gcd = 0; p.skillT = -1; p.atk = -1; p.roll = -1; p.drinkT = -1; const r = g.castSkillId(id); return r !== false; }, id);
  await bReset();
  const pr = { peer };
  pr.bulwark = await castA('SKL-025'); await until(B.page, () => __g.mageAllies.shieldLeft() > 0, null, 30); pr.afterBulwark = await bState(); // (the first zone message waits for her key: slow on a loaded machine)
  await sleep(1200);
  pr.drum = await castA('SKL-013'); await until(B.page, () => (__g.skillFx?.buffs || []).some((b) => b.id === 'jb_sv4_wardrum'), null, 10); pr.afterDrum = await bState();
  await bReset();
  const heal = (focus) => A.page.evaluate(async (focus) => { const g = __g, P = await import('/js/skillsv4/prims.js'), fx = g.skillFx, t0 = fx.now();
    fx.buffs = (fx.buffs || []).filter((b) => b.id !== 'grp:focus'); if (focus) fx.buffs.push({ id: 'grp:focus', skill: 'SKL-125', until: t0 + 10, bonus: {} });
    const n = P.partyHeal(g, { pct: .1, time: 2, every: 1, r: 10 }); fx.buffs = fx.buffs.filter((b) => b.id !== 'grp:focus'); return { n, boost: focus ? .15 : 0 }; }, focus);
  pr.heal = await heal(false); await until(B.page, () => __g.mageAllies.S.hots.length > 0, null, 10); pr.afterHeal = await bState(); await bReset();
  pr.healF = await heal(true); await until(B.page, () => __g.mageAllies.S.hots.length > 0, null, 10); pr.afterHealF = await bState(); await bReset();
  // out of the party: B leaves; A's own message to B (as a forged one would be) is not taken
  await B.page.evaluate(() => { window.__party = 'another'; window.__rt.setMyState({ party_id: 'another' }); }); await sleep(1500);
  await A.page.evaluate((to) => window.__rt.sendZone('jb', { to, k: 'shield', pct: .3, time: 6 }), ID.B); await sleep(2500); pr.outside = await bState();
  await party(null);
  console.log('      party:', JSON.stringify(pr));
  ok('party: the two pages see each other as party members (allies.js peers)', pr.peer, pr);
  ok('party: Olympian Bulwark (shield prim, party) puts a shell of 12% of B\'s own health on B', pr.bulwark && Math.abs(pr.afterBulwark.shield - .12) < .011, pr.afterBulwark);
  ok('party: the War Drum (a party blessing through allies.js) blesses B (jb_sv4_wardrum in B\'s buffs)', pr.drum && pr.afterDrum.drum, pr.afterDrum);
  ok('party: a party heal reaches B (10% over its ticks); with Spell Focus up it is 15% more (11.5%)', Math.abs(pr.afterHeal.hot - .1) < .002 && Math.abs(pr.afterHealF.hot - .115) < .002, { plain: pr.afterHeal, focus: pr.afterHealF });
  ok('party: a page out of the party takes nothing (a shell sent to it is refused)', pr.outside.shield === 0, pr.outside);
  // ---- sandbox: every authored v4 skill replayed on B as if A cast it (first the party section's blessings run out on B: a
  // blessing ending on its own during the sandbox is not a replay's doing)
  await B.page.evaluate(async () => { const fx = __g.skillFx, t0 = fx?.now?.() ?? 0; for (const b of fx?.buffs || []) b.until = Math.min(b.until, t0); if (fx) (await import('/js/skillbook.js')).tickBuffs(fx); }); // (her game clock is slow on a loaded machine: they end now)
  await until(B.page, () => !(__g.skillFx?.buffs || []).length && !__g.hero.temp?.power, null, 60);
  const sb = await B.page.evaluate(async (cid) => {
    const g = __g, H = g.hero, N = g.sv4Net, { AUTHORED } = await import('/js/skillsv4/skills/index.js'), V = await import('/js/skillsv4/vfx.js');
    const a = window.__rt.layer.avatars.get(cid), ids = Object.keys(AUTHORED).filter((id) => AUTHORED[id].run);
    const snap = () => JSON.stringify({ hp: H.hp, mp: H.mp, cds: H.cds, temp: H.temp || null, reach: H.W?.reach, buffs: (g.skillFx?.buffs || []).map((b) => b.id), blessings: (g.skillCore?.activeBuffs?.() || []).map((b) => b.id || b.label || b.group),
      b03: { ...V.B03_STATE, inst: !!V.B03_STATE.inst, W: !!V.B03_STATE.W }, ev: { until: V.EVADE.until, p: V.EVADE.p, g: !!V.EVADE.g }, sv4Hurt: !!g.sv4Hurt, sv4Kill: !!g.sv4Kill });
    const hooks = () => [g.hitEnemy, g.basicHit, g.jobs?.evade, g.player.damage, g.items?.onKill, g.items?.hurt];
    const s0 = snap(), h0 = hooks(), N0 = { ...N.stats }, R0 = { ...N.RV4 };
    Object.assign(N.RV4, { max: 99, weight: 1e9, maxS: 2.5 });
    const ran = {};
    for (let i = 0; i < ids.length; i += 8) {
      for (const id of ids.slice(i, i + 8)) { try { ran[id] = g.remoteFx.skill(cid, a, +id.slice(4), 2.2, 1.4); } catch (e) { ran[id] = 'threw ' + e.message; } }
      for (let k = 0; k < 40 && N.replays(); k++) await new Promise((r) => setTimeout(r, 150));
    }
    for (let k = 0; k < 60 && N.replays(); k++) await new Promise((r) => setTimeout(r, 200));
    Object.assign(N.RV4, R0);
    const s1 = snap(), h1 = hooks();
    return { n: ids.length, notReplayed: Object.entries(ran).filter(([, v]) => v !== true).map(([k, v]) => k + ':' + v), broken: [...N.broken], same: s0 === s1, s0, s1,
      hooksSame: h0.every((f, i) => f === h1[i]), left: N.replays(), d: Object.fromEntries(Object.entries(N.stats).map(([x, v]) => [x, v - (N0[x] || 0)])) };
  }, ID.A);
  console.log('      sandbox:', JSON.stringify({ n: sb.n, notReplayed: sb.notReplayed, broken: sb.broken, d: sb.d, left: sb.left }));
  ok(`sandbox: all ${sb.n} authored v4 skills replay on B in their own look, none breaks`, sb.notReplayed.length === 0 && sb.broken.length === 0, { notReplayed: sb.notReplayed, broken: sb.broken });
  ok('sandbox: B\'s hero, her blessings and her hooks untouched; the skills\' shared state (B03_STATE, EVADE) as before; the replays end', sb.same && sb.hooksSame && sb.left === 0, sb.same ? { hooks: sb.hooksSame, left: sb.left } : { s0: sb.s0, s1: sb.s1 });
  // ---- budget: six ultimates and four normal casts at once from A's place, one far
  const bu = await B.page.evaluate(async (cid) => {
    const g = __g, N = g.sv4Net, a = window.__rt.layer.avatars.get(cid), { SKILLS } = await import('/js/weapons.js');
    const ults = Object.keys(SKILLS).filter((id) => /^SKL-/.test(id) && SKILLS[id].ult).slice(0, 6), norm = ['SKL-030', 'SKL-026', 'SKL-027', 'SKL-032'];
    for (let k = 0; k < 40 && N.replays(); k++) await new Promise((r) => setTimeout(r, 150));
    const s0 = { ...N.stats }; let maxW = 0, maxN = 0;
    for (const id of [...ults, ...norm]) { g.remoteFx.skill(cid, a, +id.slice(4), 2, 1); maxW = Math.max(maxW, N.weight()); maxN = Math.max(maxN, N.replays()); }
    const far = { ...a, x: g.player.pos.x + 40, z: g.player.pos.z, shown: true }; g.remoteFx.skill('far-one', far, 30, 0, 0);
    await new Promise((r) => setTimeout(r, 900));
    // the kit's draws now: its visible renderables (a mesh, points or a line: one draw each; these pages draw no frames on a
    // software GPU, so they are counted, not rendered; each skill's own draws are measured rendered by its batch test)
    let draws = 0; const kit = g.scene.children.filter((o) => o.userData?.skillKit && o.visible);
    for (const o of kit) o.traverseVisible((m) => { if (m.isMesh || m.isPoints || m.isLine) draws++; });
    return { ults, maxW, maxN, d: Object.fromEntries(Object.entries(N.stats).map(([x, v]) => [x, v - (s0[x] || 0)])), draws, pieces: kit.length, RV4: N.RV4 };
  }, ID.A);
  console.log('      budget:', JSON.stringify(bu));
  ok('budget: the live replays never weigh more than RV4.weight nor number more than RV4.max; the rest and the far one get the generic look', bu.maxW <= bu.RV4.weight && bu.maxN <= bu.RV4.max && bu.d.budget >= 1 && bu.d.far === 1 && bu.d.generic >= bu.d.budget + 1, bu);
  ok(`budget: the kit's renderables with the most replays at once: ${bu.draws} (<= ${bu.RV4.weight})`, bu.draws <= bu.RV4.weight, { draws: bu.draws, pieces: bu.pieces });
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 600)); }
for (const P of [A, B]) ok('errors: no page errors on ' + P.name, P.errors.length === 0, P.errors.slice(0, 2));
for (const P of [A, B]) await P.ctx.close();
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`\nskillsv4_net: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
