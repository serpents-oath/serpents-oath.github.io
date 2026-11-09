// BETA ONLINE: the boss caves (js/online/bosscaves.js). The table is whole and covers levels 30-300; every cave is laid into
// the world where the area level fits; walking up to one marks it on the maps and its stele reads the level and the party;
// the entrance takes her into a themed arena whose boss has the right level, size and hit points for its party; the party's
// shared damage goes out and comes in; the kill pays; a top cave is bigger in every way (and its halls fuller online); one
// who falls in a boss cave is kept out until the caves' next cycle (Roy 28.10); the campaign has none of it.
//   PORT=9651 node tests/online_bosscaves.mjs   (a static server serving this folder on PORT)
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9651);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
const errors = [];
const open = async (q) => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { if (/bosscaves/.test(m.text())) { errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&story=ch2&place=elaia&hour=11${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(800);
  return page;
};
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 200 }); return true; } catch { return false; } };

// ------------------------------------------------------------------ online
let page = await open('&mode=online&lvl=300');
await page.evaluate(() => { __g.godmode = true; });
// 1 the table
const tb = await page.evaluate(async () => {
  const M = await import('/js/online/bosscaves.js'), { HP_MUL } = await import('/js/online/mobs.js'), { ETYPES } = await import('/js/entities.js'), R = await import('/js/online/social/rules.js');
  const L = M.BOSS_CAVES;
  return { v: M.validateTable(L, ETYPES), lv: L.map((b) => b.lv), party: L.map((b) => b.party), max: R.PARTY_MAX, steps: L.slice(1).map((b, i) => b.lv - L[i].lv), maxStep: M.MAX_STEP,
    bad: M.validateTable([{ ...L[0], lv: 40 }, ...L.slice(1, -1)], ETYPES), size: [M.sizeOf(30), M.sizeOf(150), M.sizeOf(300)], arena: [M.arenaOf(30), M.arenaOf(300)],
    labels: [M.partyLabel(1).en, M.partyLabel(5).en, M.partyLabel(8).he], on: M.BOSS_CAVES_ON, themes: L.every((b) => M.THEMES[b.theme]) };
});
ok('the table is valid (no problems found)', tb.v.length === 0, tb.v);
ok('it starts at level 30 and ends at 300', tb.lv[0] === 30 && tb.lv[tb.lv.length - 1] === 300, tb.lv);
ok('levels rise in steps of at most MAX_STEP', tb.steps.every((s) => s > 0 && s <= tb.maxStep), tb.steps);
ok('parties run from 1 to the social module\'s full party and never shrink', tb.party[0] === 1 && tb.party[tb.party.length - 1] === tb.max && tb.party.every((p, i) => !i || p >= tb.party[i - 1]), { party: tb.party, max: tb.max });
ok('the checker catches a table that starts above 30 and stops short of 300', tb.bad.includes('first above 30') && tb.bad.some((s) => /last below/.test(s)), tb.bad);
ok('a greater boss is bigger, in a bigger arena', tb.size[0] < tb.size[1] && tb.size[1] < tb.size[2] && tb.arena[1] > tb.arena[0] + 8, { size: tb.size, arena: tb.arena });
ok('party labels', tb.labels[0] === 'Solo: 1 player' && tb.labels[1] === 'Party of 5 players' && /8/.test(tb.labels[2]), tb.labels);
ok('the switch is on in online play', tb.on === true);
// 2 placed in the world, where the level fits
const pl = await page.evaluate(async () => {
  const OL = await import('/js/online/levels.js'), B = __g.bossCaves;
  return { n: B.list.length, want: B.table.length, rows: B.list.map((c) => ({ id: c.boss.id, lv: c.boss.lv, at: OL.onlineLevelAt(c.x, c.z) })), inCaves: __g.caves.filter((c) => /^boss_/.test(c.id)).length,
    gap: Math.min(...B.list.flatMap((a, i) => B.list.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z)))), ms: B.planMs };
});
ok('every boss cave of the table is in the world', pl.n === pl.want, { n: pl.n, want: pl.want });
ok('each lies where the area level is near its own (within 15)', pl.rows.every((r) => Math.abs(r.at - r.lv) <= 15), pl.rows.filter((r) => Math.abs(r.at - r.lv) > 15));
ok('most lie within 5 levels of their own', pl.rows.filter((r) => Math.abs(r.at - r.lv) <= 5).length >= pl.n - 3, pl.rows);
ok('they keep apart, and out of the plain caves\' list', pl.gap > 600 && pl.inCaves === 0, { gap: Math.round(pl.gap), inCaves: pl.inCaves, planMs: pl.ms });
// 3 discovery: the map mark, the stele, the entrance
const LOW = 'boss_kithairon', TOP = 'boss_typhon';
ok('not on the map before she has been there', await page.evaluate((id) => !__g.bossCaves.seen(id) && !__g.mapPins?.get('bc_kithairon'), LOW));
await page.evaluate(async (id) => { const c = __g.bossCaves.byId(id); await __g.teleport(c.x + Math.sin(c.face) * 14, c.z + Math.cos(c.face) * 14); }, LOW);
ok('walking up to it marks it on the maps', await until(page, (id) => __g.bossCaves.seen(id) && !!__g.mapPins.get('bc_kithairon'), LOW, 120)); // (a crowded machine: a frame can take seconds)
const mk = await page.evaluate(() => { const m = __g.map?.markers?.() || []; const x = m.find((q) => q.id === 'pin_bc_kithairon'); return x ? { kind: x.kind, name: x.name, sub: x.sub } : null; });
ok('the world map lists it with its level and party', !!mk && mk.kind === 'giant' && /Kithairon/.test(mk.name) && /level 30/.test(mk.sub) && /Solo/.test(mk.sub), mk);
ok('the stele at its mouth reads the level and the party', await until(page, (id) => { const s = __g.bossCaves.sign(id); return !!s && s.level === 30 && s.party === 1 && s.label === 'Solo: 1 player'; }, LOW, 30), await page.evaluate((id) => __g.bossCaves.sign(id), LOW));
const it = await page.evaluate((id) => { const c = __g.bossCaves.byId(id); const i = __g.interactables.find((q) => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 12 && /boss cave/.test(q.label?.en || '')); return i ? { label: i.label.en, cond: i.cond() } : null; }, LOW);
ok('the entrance offers the boss cave with its level', !!it && /level 30/.test(it.label) && it.cond, it);
// 4 in through the entrance: the arena and its boss
await page.evaluate((id) => { const c = __g.bossCaves.byId(id); const i = __g.interactables.find((q) => Math.hypot(q.pos.x - c.x, q.pos.z - c.z) < 12 && /boss cave/.test(q.label?.en || '')); i.onUse(); }, LOW);
ok('the entrance takes her into the cave', await until(page, () => __g.world.realm?.id === 'interior:cave:boss_kithairon' && !!__g.bossCaves.boss() && !__g.interiors.busy, null, 120));
const lo = await page.evaluate(async () => {
  const M = await import('/js/online/bosscaves.js'), { HP_MUL } = await import('/js/online/mobs.js'), { ETYPES } = await import('/js/entities.js'), { scaleMonster } = await import('/js/rpg.js');
  const e = __g.bossCaves.boss(), R = __g.world.realm, B = e.B, base = ETYPES[B.base], rs = base.make().s?.scale || 1;
  const hp = Math.round(Math.round(Math.round(scaleMonster(ETYPES[e.type], B.lv, false, true, 0, true).hp) * HP_MUL) * M.PARTY.hp(B.party)); // (online monsters x1.5, ol-balance)
  return { type: e.type, lv: e.level, maxHp: e.maxHp, hp, scale: e.baseScale, want: rs * M.sizeOf(B.lv), r: R.layout.deep.r, arena: M.arenaOf(B.lv), theme: R.bc?.TH === M.THEMES[B.theme], boss: !!e.T.boss, sky: R.sky.fog };
});
ok('its boss stands at its level', lo.type === 'bc_kithairon' && lo.lv === 30 && lo.boss, lo);
ok('at its size', Math.abs(lo.scale - lo.want) < 1e-6, { scale: lo.scale, want: lo.want });
ok('with its party\'s hit points', Math.abs(lo.maxHp - lo.hp) <= 1, { maxHp: lo.maxHp, want: lo.hp });
ok('in an arena of its size, dressed in its theme', Math.abs(lo.r - lo.arena) < 1e-6 && lo.theme, lo);
// 5 the party's damage: mine goes out to the others in the cave, theirs comes in
const net = await page.evaluate(async () => {
  const B = __g.bossCaves, e = B.boss(), N = B._net, sent = [], keep = N.rt;
  N.rt = { status: 'on', sendZone: (ev, p) => { sent.push([ev, p]); return 'ok'; }, onZone: () => () => {} };
  const h0 = e.hp; e.damage(1000, __g.player.pos.clone(), { noLevel: true });
  const mine = h0 - e.hp;
  for (let t0 = performance.now(); performance.now() - t0 < 60000 && !sent.length;) await new Promise((r) => setTimeout(r, 250)); // (sent on a frame: at a few frames a second 1.5 s held none)
  await new Promise((r) => setTimeout(r, 1500));
  const h1 = e.hp, took = B.onRemote({ b: e.B.id, d: 500 }), h2 = e.hp, wrong = B.onRemote({ b: 'typhon', d: 500 }), cap = B.onRemote({ b: e.B.id, d: 1e12 }), h3 = e.hp;
  B.onRemote({ b: e.B.id, d: 1, f: .6 }); const h4 = e.hp;
  N.rt = keep;
  return { mine, sent, took, fromThem: h1 - h2, wrong, capped: h2 - h3, quarter: Math.round(e.maxHp * .25), bar: !!e.ui && !e.ui.hidden, f: sent[0]?.[1]?.f, caught: h4 <= e.maxHp * .6 + 1, h3, h4, max: e.maxHp };
});
ok('my blows go out to the cave (bcd) with what they took off', net.sent.length >= 1 && net.sent[0][0] === 'bcd' && net.sent[0][1].b === 'kithairon' && Math.abs(net.sent.reduce((s, x) => s + x[1].d, 0) - net.mine) <= 1, net);
ok('another player\'s blows wear down the same health bar', net.took && net.fromThem === 500 && net.bar, net);
ok('a message for another boss is ignored; one message takes at most a quarter', !net.wrong && net.capped <= net.quarter + 1, net);
ok('the message carries what is left of it, and a copy behind catches up to it', net.f > 0 && net.f < 1 && net.caught, net);
// 6 the kill pays
const kill = await page.evaluate(async () => {
  const e = __g.bossCaves.boss(), n0 = __g.pickups.length, calls = [], og = __g.giveExp; __g.giveExp = (n, p) => { calls.push(n); return og(n, p); };
  e.remoteHit(e.hp + 10); __g.giveExp = og;
  await new Promise((r) => setTimeout(r, 600));
  const got = __g.pickups.slice(n0).map((p) => p.id);
  return { dead: e.dead, got, flag: __g.flags.bcKill_kithairon, drop: e.drop, exp: calls, want: e.exp };
});
ok('the boss falls when the shared bar runs out', kill.dead, kill);
ok('it leaves coin, potions, a relic and a sure Epic on the first kill', kill.got.includes('drachma') && kill.got.some((x) => /^potion_hp\d*$/.test(x)) && kill.got.includes('relic') && kill.drop.length >= 4, kill);
ok('the kill is counted', kill.flag === 1, kill.flag);
ok('the kill gives its EXP once, whole (not shared away twice)', kill.exp.length === 1 && kill.exp[0] === kill.want && kill.want > 0, { exp: kill.exp, want: kill.want });
await page.evaluate(() => __g.interiors.leave());
await until(page, () => !__g.world.realm && !__g.interiors.busy, null, 60);
const back = await page.evaluate(async (id) => { const M = await import('/js/online/bosscaves.js'); const b = __g.bossCaves.back(id), r = await __g.bossCaves.enter(id); return { back: b, entered: r, want: M.respawnMin(30), realm: !!__g.world.realm }; }, LOW);
ok('a felled boss is away for a while: its lair stays quiet', back.back > 0 && back.back <= back.want && !back.entered && !back.realm, back);
// 7 a top cave: bigger in every way
await page.evaluate((id) => __g.bossCaves.enter(id), TOP);
ok('a top cave can be entered too', await until(page, () => __g.world.realm?.id === 'interior:cave:boss_typhon' && !!__g.bossCaves.boss() && !__g.interiors.busy, null, 120));
const hi = await page.evaluate(async () => {
  const M = await import('/js/online/bosscaves.js'), e = __g.bossCaves.boss(), R = __g.world.realm;
  return { lv: e.level, party: e.B.party, scale: e.baseScale, size: e.size, h: e.T.height, maxHp: e.maxHp, r: R.layout.deep.r, shards: e.shards.length, theme: R.bc?.TH === M.THEMES.storm, fogFar: R.fogFar };
});
ok('the top boss: level 275, a party of 8, a crown of shards, a storm cave', hi.lv === 275 && hi.party === 8 && hi.shards > 0 && hi.theme, hi);
ok('it towers over the low one, with far more hit points, in a far wider arena', hi.scale > lo.scale * 2 && hi.h > 10 && hi.maxHp > lo.maxHp * 1000 && hi.r > lo.r + 8, { hi, lo: { scale: lo.scale, maxHp: lo.maxHp, r: lo.r } });
// 8 Roy 28.10: fuller halls; she falls in a boss cave: she rises outside and may not go in again until the next cycle
const full = await page.evaluate(() => { const R = __g.world.realm; return { full: R.full, n: R.spawned.length, ep: R.ep, cycle: __g.netAuth.caveEpoch(), names: R.spawned.every((e, i) => e.netId === 'cv:boss_typhon:' + R.ep + ':' + i) }; });
ok('its halls are fuller online (x1.8 at its level), its monsters named by the cycle', full.full === 1.8 && full.n >= 8 && full.ep === full.cycle && full.names, full);
await page.evaluate(() => { window.__toasts = []; const T = __g.ui.toast; __g.ui.toast = (m, ...a) => { __toasts.push(String(m)); return T.call(__g.ui, m, ...a); }; __g.godmode = false; const P = __g.player; P.inv = 0; P.damage(__g.hero.hp + __g.hero.maxHp * 9, P.pos.clone(), { pierce: true }); });
ok('she falls in the boss cave', await until(page, () => __g.player.dead, null, 20));
await until(page, () => !!document.querySelector('[data-a=retry]'), null, 20);
await page.evaluate(() => document.querySelector('[data-a=retry]').click());
ok('she rises outside it', await until(page, () => !__g.player.dead && !__g.world.realm && !__g.interiors.busy, null, 40));
await page.evaluate(() => { __g.godmode = true; });
const lk = await page.evaluate(async (id) => { const C = await import('/js/caverest.js'); const left = C.lockLeft(__g, id), r = await __g.bossCaves.enter(id); return { left, r, realm: !!__g.world.realm, said: __toasts.filter((m) => /You fell in this cave/.test(m)).length }; }, TOP);
ok('the boss cave keeps her out until the next cycle, and says so', lk.left > 0 && lk.left <= 900e3 && lk.r === false && !lk.realm && lk.said >= 1, lk);
await page.evaluate(async (id) => { const c = __g.bossCaves.byId(id); await __g.teleport(c.x + Math.sin(c.face) * 16, c.z + Math.cos(c.face) * 16); }, TOP);
ok('its stele shows her lock (a red tag)', await until(page, (id) => __g.bossCaves.signLock(id), TOP, 30));
await page.evaluate(() => { const e0 = __g.netAuth.caveEpoch(); __g.netAuth.caveEpoch = () => e0 + 1; });
ok('the next cycle: the tag is gone and she may go in', await until(page, (id) => !__g.bossCaves.signLock(id), TOP, 90) && await page.evaluate(async (id) => (await __g.bossCaves.enter(id)) === true, TOP));
await until(page, () => __g.world.realm?.id === 'interior:cave:boss_typhon' && !__g.interiors.busy, null, 120);
await page.evaluate(() => __g.interiors.leave());
ok('no page errors online', errors.length === 0, errors.slice(0, 3));
await page.close();

// ------------------------------------------------------------------ the campaign: none of it
errors.length = 0;
page = await open('&lvl=40&dx=45&dz=10');
const camp = await page.evaluate(() => ({ api: !!__g.bossCaves, plan: !!__g.planBossCaves, caves: (__g.caves || []).filter((c) => /^boss_/.test(c.id)).length, pins: [...(__g.mapPins || new Map()).keys()].filter((k) => /^bc_/.test(k)).length,
  loaded: performance.getEntriesByType('resource').some((r) => /bosscaves\.js/.test(r.name)) }));
ok('the campaign has no boss caves, never plans them and never loads the module', !camp.api && !camp.plan && camp.caves === 0 && camp.pins === 0 && !camp.loaded, camp);
ok('no page errors in the campaign', errors.length === 0, errors.slice(0, 3));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
