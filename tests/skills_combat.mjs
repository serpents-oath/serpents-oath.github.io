// Skill rework (v31) combat checks: the shared primitives (js/skillcore.js) and the reference slice, in the real game.
//   PORT=8971 node tests/skills_combat.mjs        (a static server serving this folder on PORT)
//   PW_CORE=<playwright-core/index.mjs>  CHROMIUM=<chromium binary>   (defaults: the paths the round's machines use)
// Boots the game in headless Chromium, takes V to an open field and casts the slice skills on pinned wolves with a billion
// hit points. Reads the core's events ('strike', 'dotTick', 'hit', 'cleanup'...) and each wolf's own damage() calls.
// Checks: damage lands once, at the hit event (Roy 07.11: a blow's later lines, js/skilllines.js, follow it and are not counted as blows); per-foe BEU totals (blows + ticks) equal the data budget; target caps hold;
// a DoT refreshes instead of stacking; a blessing raises her stats and its expiry restores them; an AoE only hits inside
// its radius; repeated casts leave no casts, statuses or kit objects behind. Prints one line per check and
// "SKILLS COMBAT: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8963);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const near = (a, b, eps = .011) => Math.abs(a - b) <= eps;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 480, height: 300 } }); // (small: swiftshader renders it fast enough for game time to run near real time)
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
page.on('console', (m) => { if (m.type() === 'warning' && /^skill /.test(m.text())) { errors.push(m.text()); console.log('WARN', m.text().slice(0, 300)); } });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&god=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(2000);

// an open field: nothing blocked within 11 m, flat, dry, out of town; then the test helpers
const spot = await page.evaluate(async () => {
  const g = __g, p = g.player, W = g.world, C = await import('/js/skillcore.js');
  for (let r = 30; r < 400; r += 15) for (let a = 0; a < 6.28; a += .35) {
    const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, y0 = W.ground(x, z); let ok = !g.townAt?.(x, z, 14);
    for (let k = 0; ok && k < 24; k++) { const b = k / 24 * 6.28, d = 3 + (k % 3) * 4; const X = x + Math.sin(b) * d, Z = z + Math.cos(b) * d; if (C.blockedAt(g, X, Z) || Math.abs(W.ground(X, Z) - y0) > .8 || (W.depthAt?.(X, Z) || 0) > .05) ok = false; }
    if (ok) { await g.teleport(x, z); return { x, z }; }
  }
  return null;
});
ok('found an open test field', !!spot, JSON.stringify(spot));
await sleep(2500);
await page.evaluate(async (home) => {
  const SK = (await import('/js/weapons.js')).SKILLS;
  const g = __g, H = g.hero, p = g.player, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  g.storyFight = true;
  for (const id of ['skill_001', 'skill_002', 'skill_003', 'skill_004', 'skill_005', 'skill_006', 'skill_085']) H.learn(id);
  const T = window.__sk = { log: [], home: home && { x: home.x, z: home.z } };
  g.skillCore.on((ev) => T.log.push({ type: ev.type, id: ev.id || ev.cast?.id, t: g.time, ct: ev.cast?.t, e: ev.e?._tid, beu: ev.beu, phase: ev.phase, kind: ev.kind, k: ev.k, reason: ev.reason }));
  // wolves at [angle off her facing, distance] (or absolute {x, z}), pinned in place, unkillable; each logs its damage() calls
  T.spawn = async (spots) => {
    if (T.home && Math.hypot(p.pos.x - T.home.x, p.pos.z - T.home.z) > .5) { p.pos.x = T.home.x; p.pos.z = T.home.z; p.pos.y = g.world.ground(T.home.x, T.home.z); } // (dashes and leaps carry her off the open field, into trees that stop a bolt)
    for (const e of g.enemies) { e.hp = 0; e.dead = true; } g.enemies = g.enemies.filter((e) => !e.dead);
    g.updaters = g.updaters.filter((u) => !u.pin);
    const f = p.facing || 0, out = [];
    spots.forEach(([a, d], i) => {
      const x = p.pos.x + Math.sin(f + a) * d, z = p.pos.z + Math.cos(f + a) * d, e = g.spawnEnemy('wolf', x, z, { level: 1 });
      e.maxHp = e.hp = e.baseMaxHp = 1e9; e.noNight = true; e.featCd = e.lcd = 1e9; e._tid = i; e._dmg = []; // (baseMaxHp too: the night layer, monsterdb.js nightTick, rescales hp from it)
      const d0 = e.damage.bind(e); e.damage = (amt, from, o = {}) => { e._dmg.push({ t: g.time, amt, dot: o.dot || null, line: !!o.mline }); return d0(amt, from, o); };
      g.updaters.push({ pin: true, fn: () => { if (e.dead) return false; e.pos.x = x; e.pos.z = z; e.knock?.set?.(0, 0, 0); e.facing = Math.atan2(p.pos.x - x, p.pos.z - z); return true; } });
      out.push(e);
    });
    await sleep(1300);
    for (const e of out) { e.state = 'idle'; e.stunT = 0; e._skDR = null; }
    T.foes = out; return out.length;
  };
  T.cast = (id) => { if (SK[id]) SK[id].mana = Math.min(SK[id].mana || 0, Math.floor(H.maxMp * .9)); H.cds[id] = 0; H.mp = H.maxMp; H.hp = H.maxHp; p.skillT = -1; p.roll = -1; p.drinkT = -1; T.log.length = 0; for (const e of T.foes || []) e._dmg.length = 0; T.t0 = g.time; return g.castSkillId(id); };
  T.wait = async (s) => { const t0 = g.time; while (g.time - t0 < s) await sleep(50); };
  T.face = (x, z) => { p.facing = Math.atan2(x - p.pos.x, z - p.pos.z); };
}, spot);
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---------------------------------------------------------------- 1. damage once, at the hit event (skill_001, melee)
{
  await ev(() => __sk.spawn([[0, 2.2]]));
  const r = await ev(async () => {
    const T = __sk, ok = T.cast('skill_001'); await T.wait(1.4);
    const strikes = T.log.filter((x) => x.type === 'strike'), hitPh = T.log.filter((x) => x.type === 'hit'), dmg = T.foes[0]._dmg.filter((d) => !d.line); // (Roy 07.11, skilllines.js: a blow lands in lines; the blow is its first, the rest are its lines)
    return { ok, strikes: strikes.map((s) => ({ ct: s.ct, t: s.t, beu: s.beu })), hitPh: hitPh.map((h) => ({ ct: h.ct, t: h.t })), dmg: dmg.map((d) => ({ t: d.t, dot: d.dot })), types: [...new Set(T.log.map((x) => x.type))] };
  });
  ok('001 cast', r.ok);
  ok('001: exactly one blow lands', r.strikes.length === 1 && r.dmg.length === 1, `strikes ${r.strikes.length}, damage() calls ${r.dmg.length}`);
  ok('001: the blow lands at its hit time (.22 s), not before', r.strikes[0] && r.strikes[0].ct >= .22 && r.strikes[0].ct < .22 + .2, 'cast t ' + r.strikes[0]?.ct?.toFixed(3));
  ok('001: the damage() call is in the same frame as the "hit" phase event', r.hitPh.length === 1 && r.dmg[0] && r.dmg[0].t === r.hitPh[0].t, JSON.stringify(r.hitPh));
  ok('001: the lifecycle runs windup -> hit -> recovery -> cleanup', ['windup', 'hit', 'recovery', 'cleanup'].every((x) => r.types.includes(x)), r.types.join(','));
}

// ---------------------------------------------------------------- 2. per-foe totals equal the budget (blows + ticks)
const BUDGET = { skill_001: 1.05, skill_002: 1.15, skill_003: .65, skill_004: 1.27, skill_005: .85, skill_085: 3.05,
  // ---- SK1 (seg01-03)
  skill_073: 1.26, skill_007: 1.45, skill_008: 1.6, skill_009: .8, skill_010: 0, skill_011: .45, skill_012: .7, skill_086: 3.6,
  skill_013: 1.25, skill_014: 1, skill_016: 1.01, skill_017: 0, skill_018: 1.44, skill_075: 1.05, skill_087: 4.25,
  // ---- end SK1
  // SK4 (seg10-12)
  skill_055: 2, skill_056: 1.25, skill_057: 1.44, skill_058: 1.2, skill_060: 1, skill_082: 2.28, skill_094: 10,
  skill_061: 2.1, skill_062: 1.5, skill_063: 2.75, skill_064: 2.52, skill_066: 2.1, skill_083: 1.75, skill_095: 10.7,
  skill_067: 2.35, skill_068: 1.95, skill_070: 2.6, skill_072: 2.8, skill_084: 2, skill_096: 13.5,
  // ---- SK3 (segments 7-9: skill_037-054, 079-081, 091-093); checked in the SK3 section below
  skill_038: 1.7, skill_039: 1.0, skill_040: 1.3, skill_041: 1.7, skill_042: 2.15, skill_079: 1.3, skill_091: 6.95,
  skill_043: 1.25, skill_044: 1.65, skill_046: 1.2, skill_047: 1.77, skill_080: 1.8, skill_092: 8.3,
  skill_049: 1.7, skill_050: 1.55, skill_051: .7, skill_052: 2.1, skill_054: 2.94, skill_093: 8.9,
  // ---- end SK3
};
await ev((ids) => { const H = __g.hero; window.__sk4 = { skills: H.skills.slice(), slots: H.slots.slice(), ult: H.ult }; Object.defineProperty(H, 'maxMp', { get: () => 1e7, configurable: true }); for (const id of ids) if (!H.skills.includes(id)) H.learn(id); }, Object.keys(BUDGET)); // (SK4: the batches' skills are learnt for the table below, and forgotten after it; a level-40 test hero can't pay a level-250 skill's mana)
for (const [id, spots, wait] of [
  ['skill_001', [[0, 2.2]], 1.3], ['skill_002', [[0, 6]], 5], ['skill_003', [[0, 2.4]], 1.3], ['skill_004', [[0, 6]], 6.2],
  ['skill_005', [[0, 5.4]], 1.4], ['skill_085', [[0, 3], [2, 4], [-2.4, 5]], 4.2],
  // ---- SK1 (seg01-03)
  ['skill_073', [[0, 4.8]], 1.2], ['skill_007', [[0, 2.2]], 1.2], ['skill_008', [[0, 6]], 1.6], ['skill_009', [[0, 3], [2.5, 3.5]], 1.2],
  ['skill_010', [[0, 9]], .8], ['skill_011', [[0, 7]], 1.4], ['skill_012', [[0, 4], [2, 5]], 1.2], ['skill_086', [[0, 3], [2, 5]], 4.8],
  ['skill_013', [[0, 6]], 1], ['skill_014', [[0, 6.2]], 1.2], ['skill_016', [[0, 5]], 3.2], ['skill_017', [[0, 9]], .8],
  ['skill_018', [[0, 6]], 2.8], ['skill_075', [[0, 2.5]], 1.2], ['skill_087', [[0, 3], [2, 6]], 4.6],
  // ---- end SK1
  // SK4 (seg10-12)
  ['skill_055', [[0, 2.2]], 1.6], ['skill_056', [[0, 2.5]], 2], ['skill_057', [[0, 2.5]], 2], ['skill_058', [[0, 5]], 4.6],
  ['skill_060', [[0, 5]], 3], ['skill_082', [[0, 5]], 4.8], ['skill_094', [[0, 4], [2, 6]], 4.8],
  ['skill_061', [[0, 3], [2, 3.5]], 1.6], ['skill_062', [[0, 5]], 1.5], ['skill_063', [[0, 5]], 4], ['skill_064', [[0, 5]], 5],
  ['skill_066', [[0, 2]], 1.8], ['skill_083', [[0, 6]], 4.6], ['skill_095', [[0, 5], [1.5, 7]], 5.2],
  ['skill_067', [[0, 2.5]], 1.2], ['skill_068', [[0, 6]], 1.6], ['skill_070', [[0, 5]], 4.2], ['skill_072', [[0, 7]], 1.6],
  ['skill_084', [[0, 7]], 1.6], ['skill_096', [[0, 5], [.5, 7]], 6.4],
]) {
  await ev((s) => __sk.spawn(s), spots);
  const r = await ev(async ([id, wait]) => {
    const T = __sk, g = __g; T.face(T.foes[0].pos.x, T.foes[0].pos.z);
    const tmp = !g.hero.skills.includes(id); if (tmp) g.hero.skills.push(id); // (a skill outside the learned slice is learned for its cast only)
    const ok = T.cast(id); await T.wait(wait); if (tmp) g.hero.skills.splice(g.hero.skills.indexOf(id), 1);
    const per = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).reduce((a, x) => a + x.beu, 0));
    const calls = T.foes.map((e) => e._dmg.filter((d) => !d.line).length), evs = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).length);
    return { ok, per, calls, evs, live: g.skillCore.live(id).length };
  }, [id, wait]);
  ok(`${id}: per-foe BEU total equals the budget ${BUDGET[id]}`, r.ok && r.per.every((v) => near(v, BUDGET[id])), r.per.map((v) => v.toFixed(3)).join(' '));
  ok(`${id}: one damage() call per blow or tick`, r.calls.join() === r.evs.join(), `calls ${r.calls} events ${r.evs}`);
}
await ev(async () => { const H = __g.hero, S = window.__sk4; if (!S) return; delete H.maxMp; H.skills.length = 0; H.skills.push(...S.skills); H.slots.length = 0; H.slots.push(...S.slots); H.ult = S.ult; H.mp = H.maxMp; const t0 = __g.time; while (__g.skillCore.casts.length && __g.time - t0 < 8) await new Promise((r) => setTimeout(r, 50)); }); // (SK4: back to the reference hero, the table's last casts over)

// ---------------------------------------------------------------- 2-SK2. budget table, batch agent SK2 (seg04-06: skill_019-036, 076-078, 088-090)
{
  const SK2 = [ // [id, wolves, wait, per-foe budget (one value, or one per wolf)]
    ['skill_019', [[0, 6]], 2, 1], ['skill_020', [[0, 6]], 1.5, .95], ['skill_021', [[0, 2.4]], 1.2, .75], ['skill_023', [[0, 4]], 1.8, .55],
    ['skill_024', [[0, 6]], 6.8, 2.64], ['skill_076', [[0, 5]], 1.4, .9], ['skill_088', [[0, 3], [2, 5]], 4.2, 4.4],
    ['skill_025', [[0, 6]], 1.6, .85], ['skill_026', [[0, 6], [.25, 6.6]], 1.8, [1.9, .35]], ['skill_027', [[0, 4]], 4.6, 1.21],
    ['skill_029', [[0, 5]], 1.5, .65], ['skill_030', [[0, 2]], 1.6, 1.68], ['skill_089', [[0, 7]], 4.2, 5.25],
    ['skill_031', [[0, 5]], 3.9, 1.5], ['skill_032', [[0, 4]], 1.4, 1.45], ['skill_033', [[0, 5]], 1.7, 1], ['skill_034', [[0, 5]], 3.6, .8],
    ['skill_035', [[0, 6]], 1.3, 1.55], ['skill_078', [[0, 5]], 1.1, .75], ['skill_090', [[0, 3], [2, 6]], 4.2, 5.9],
  ];
  const keep = await ev((ids) => { const H = __g.hero, k = { skills: [...H.skills], slots: [...H.slots], ult: H.ult }; for (const id of ids) H.learn(id); return k; }, [...SK2.map((x) => x[0]), 'skill_022', 'skill_028', 'skill_036', 'skill_077']);
  for (const [id, spots, wait, bud] of SK2) {
    await ev((s) => __sk.spawn(s), spots);
    const r = await ev(async ([id, wait]) => {
      const T = __sk, g = __g; T.face(T.foes[0].pos.x, T.foes[0].pos.z); const ok = T.cast(id); await T.wait(wait);
      const per = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).reduce((a, x) => a + x.beu, 0));
      const calls = T.foes.map((e) => e._dmg.filter((d) => !d.line).length), evs = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).length);
      return { ok, per, calls, evs };
    }, [id, wait]);
    const want = r.per.map((_, i) => (Array.isArray(bud) ? bud[i] : bud));
    ok(`SK2 ${id}: per-foe BEU total equals the budget ${want.join('/')}`, r.ok && r.per.every((v, i) => near(v, want[i])), r.per.map((v) => v.toFixed(3)).join(' '));
    ok(`SK2 ${id}: one damage() call per blow or tick`, r.calls.join() === r.evs.join(), `calls ${r.calls} events ${r.evs}`);
  }
  // 034: her next blow on the marked foe sets the rune off at once, and it detonates only once
  await ev((s) => __sk.spawn(s), [[0, 5]]);
  const m = await ev(async () => {
    const T = __sk, g = __g, f = T.foes[0]; T.face(f.pos.x, f.pos.z); const ok = T.cast('skill_034'); await T.wait(1);
    f.damage(1, g.player, {}); const t1 = g.time - T.t0; await T.wait(2.8);
    const det = T.log.filter((x) => x.type === 'strike' && x.phase === 'detonate');
    return { ok, t1, n: det.length, ct: det[0]?.ct, beu: det.reduce((a, x) => a + x.beu, 0) };
  });
  ok('SK2 skill_034: a blow on the marked foe detonates it at once, once', m.ok && m.n === 1 && m.ct < 1.3 && near(m.beu, .8), JSON.stringify(m));
  // 036: the shield takes blows first (10% of her max HP), then breaks
  const s = await ev(async () => {
    const T = __sk, g = __g, H = g.hero, p = g.player, f = T.foes[0], god = g.godmode; const ok = T.cast('skill_036'); await T.wait(.6); g.godmode = false;
    p.hurtUntil = 0; p.inv = 0; p.block = false; const h0 = H.hp; p.damage(H.maxHp * .05, f, {}); const h1 = H.hp;
    await T.wait(.6); p.hurtUntil = 0; p.inv = 0; p.block = false; p.damage(H.maxHp * .2, f, {}); const h2 = H.hp; H.hp = H.maxHp; g.godmode = god;
    return { ok, a: h0 - h1, b: h1 - h2, max: H.maxHp };
  });
  ok('SK2 skill_036: the shield absorbs a small blow whole and part of a big one', s.ok && s.a < 1 && s.b > 0 && s.b < s.max * .2 - 1, JSON.stringify(s));
  // 022: the mirror copy joins g.allies while it stands, and is gone after
  const d = await ev(async () => {
    const T = __sk, g = __g; const ok = T.cast('skill_022'); await T.wait(.8); const during = (g.allies || []).length; await T.wait(4); return { ok, during, after: (g.allies || []).length };
  });
  ok('SK2 skill_022: the decoy stands in g.allies, then leaves', d.ok && d.during >= 1 && d.after === 0, JSON.stringify(d));
  await ev((k) => { const H = __g.hero; H.skills = k.skills; H.slots = k.slots; H.ult = k.ult; }, keep);
}

// ---------------------------------------------------------------- 3. caps hold (skill_003: cap 6 inside its 3.6 m ring)
{
  const spots = Array.from({ length: 9 }, (_, i) => [i / 9 * 6.28, 2 + (i % 3) * .4]);
  await ev((s) => __sk.spawn(s), spots);
  const r = await ev(async () => { const T = __sk; T.cast('skill_003'); await T.wait(1.2); return new Set(T.log.filter((x) => x.type === 'strike').map((x) => x.e)).size; });
  ok('003: nine foes in range, the cap of 6 holds', r === 6, r + ' struck');
  // skill_085's shock pulses: each foe at most once per pulse (once: 'pulse')
  await ev((s) => __sk.spawn(s), [[0, 2.5], [1.5, 3.5], [3, 4], [-1.5, 5]]);
  const u = await ev(async () => { const T = __sk; T.cast('skill_085'); await T.wait(4); const st = T.log.filter((x) => x.type === 'strike'); return { impact: st.filter((x) => x.phase === 'impact').length, shock: st.filter((x) => x.phase !== 'impact').length, n: T.foes.length }; });
  ok('085: one impact blow and three shock blows per foe, never more', u.impact === u.n && u.shock === 3 * u.n, JSON.stringify(u));
}

// ---------------------------------------------------------------- 4. AoE only inside its radius (skill_003, 3.6 m)
{
  await ev((s) => __sk.spawn(s), [[0, 2], [2, 2.6], [-2, 2.8], [.5, 5.6], [3, 6.2], [-2.5, 7]]);
  const r = await ev(async () => {
    const T = __sk, p = __g.player; T.cast('skill_003'); await T.wait(1.2);
    const hit = new Set(T.log.filter((x) => x.type === 'strike').map((x) => x.e));
    return T.foes.map((e) => ({ d: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z), r: e.radius || .5, hit: hit.has(e._tid), dmg: e._dmg.length }));
  });
  const wrong = r.filter((f) => f.hit !== (f.d < 3.6 + f.r));
  ok('003: foes inside the ring are hit, foes outside are not', wrong.length === 0 && r.filter((f) => f.hit).length === 3, r.map((f) => `${f.d.toFixed(1)}m:${f.hit ? 'hit' : 'miss'}`).join(' '));
  ok('003: foes outside the ring take no damage at all', r.filter((f) => !f.hit).every((f) => f.dmg === 0));
}

// ---------------------------------------------------------------- 5. DoT refresh (skill_004 poison: 4 ticks, refresh, never stacks)
{
  await ev((s) => __sk.spawn(s), [[0, 6]]);
  const r = await ev(async () => {
    const T = __sk, g = __g, e = T.foes[0], core = g.skillCore; T.face(e.pos.x, e.pos.z);
    T.cast('skill_004'); await T.wait(2.2);
    const ticks1 = e._dmg.filter((d) => d.dot).length, st1 = core.statusOn(e, 'poison').map((s) => s.left);
    __g.hero.cds.skill_004 = 0; __g.hero.mp = __g.hero.maxMp; __g.player.skillT = -1;
    g.castSkillId('skill_004'); await T.wait(1.0);
    const st2 = core.statusOn(e, 'poison').map((s) => s.left), stacks = core.statusOn(e, 'poison').length;
    await T.wait(5);
    // the refresh is the second 'status' event (the second brand landing): every tick after it belongs to the new count of 4
    const sts = T.log.filter((x) => x.type === 'status'), tRef = sts[1]?.t ?? Infinity, ticks = T.log.filter((x) => x.type === 'dotTick');
    return { ticks1, st1, st2, stacks, before: ticks.filter((x) => x.t <= tRef).length, all: ticks.length, calls: e._dmg.filter((d) => d.dot).length, refreshes: sts.length, after: core.statusOn(e, 'poison').length };
  });
  ok('004: poison ticks once a second after the hit', r.ticks1 >= 1 && r.ticks1 <= 2 && r.st1.length === 1, `ticks ${r.ticks1}, left ${r.st1}`);
  ok('004: a second cast refreshes (one status, ticks start over)', r.stacks === 1 && r.st2[0] >= 3, `stacks ${r.stacks}, left ${r.st2}`);
  ok('004: total ticks = ticks before the refresh + 4', r.refreshes === 2 && r.all === r.before + 4 && r.calls === r.all, `${r.all} = ${r.before} + 4 (damage() calls ${r.calls})`);
  ok('004: the poison is gone once it runs out', r.after === 0);
}

// ---------------------------------------------------------------- 6. blessing: stats up, expiry restores them (skill_006, 8 s)
{
  const r = await ev(async () => {
    const T = __sk, g = __g, H = g.hero, P = (k) => +(H.stats[k] ?? 0);
    const b0 = { power: P('power'), temp: JSON.stringify(H.temp || null) };
    T.cast('skill_006'); await T.wait(1);
    const b1 = { power: P('power'), temp: { ...(H.temp || {}) }, tray: g.skillCore.activeBuffs().map((b) => b.id) };
    __g.hero.cds.skill_006 = 0; __g.hero.mp = __g.hero.maxMp; __g.player.skillT = -1; g.castSkillId('skill_006'); await T.wait(.5);
    const b2 = { power: P('power'), n: (g.skillFx.buffs || []).filter((b) => b.id === 'grp:offense').length };
    await T.wait(8.8);
    return { b0, b1, b2, b3: { power: P('power'), temp: JSON.stringify(H.temp || null) } };
  });
  const base = r.b0.power - (JSON.parse(r.b0.temp)?.power || 0);
  ok('006: power rises by 12% of her base, speed by 8%', near(r.b1.temp.power, .12 * base, .01 * base + 1e-6) && near(r.b1.temp.speed, .08, 1e-6), JSON.stringify(r.b1.temp));
  ok('006: the blessing shows on the tray', r.b1.tray.includes('skill_006'));
  ok('006: recasting refreshes, never stacks', r.b2.n === 1 && near(r.b2.power, r.b1.power, 1e-6));
  ok('006: when it expires her stats are restored exactly', r.b3.temp === r.b0.temp && near(r.b3.power, r.b0.power, 1e-9), `${r.b0.power} -> ${r.b1.power} -> ${r.b3.power}`);
}

// ---------------------------------------------------------------- 7. cleanup after repeated casts of every slice skill
{
  await ev((s) => __sk.spawn(s), [[0, 3], [1.5, 4], [-1.5, 5]]);
  const r = await ev(async () => {
    const T = __sk, g = __g, core = g.skillCore, sc = g.scene, count = () => { let n = 0; sc.traverse(() => n++); return n; }, kitLeft = () => { let n = 0; sc.traverse((o) => { if (o.userData?.skillKit) n++; }); return n; };
    await T.wait(.5); const n0 = count(), tex0 = g.renderer?.info?.memory?.textures ?? 0, geo0 = g.renderer?.info?.memory?.geometries ?? 0;
    const ids = ['skill_001', 'skill_002', 'skill_003', 'skill_004', 'skill_005', 'skill_085', 'skill_006'];
    let peak = 0;
    for (let round = 0; round < 3; round++) for (const id of ids) { T.face(T.foes[0].pos.x, T.foes[0].pos.z); T.cast(id); await T.wait(.35); peak = Math.max(peak, core.kit.live.length); }
    await T.wait(12);
    const st = T.foes.reduce((a, e) => a + (e._sk?.length || 0), 0);
    return { kit: kitLeft(), casts: core.casts.length, live: core.kit.live.length, tracked: core.tracked.size, st, peak, n0, n1: count(), tex: (g.renderer?.info?.memory?.textures ?? 0) - tex0, geo: (g.renderer?.info?.memory?.geometries ?? 0) - geo0, stats: core.stats };
  });
  ok('cleanup: no casts left', r.casts === 0, String(r.casts));
  ok('cleanup: no kit objects left', r.live === 0, `live ${r.live} (peak ${r.peak})`);
  ok('cleanup: no statuses left on any foe', r.st === 0 && r.tracked === 0);
  ok('cleanup: no skill-kit object is left in the scene', r.kit === 0, String(r.kit));
  // (the wolves' own attack telegraphs and the game's settled hit chips come and go: a small drift is not a skill leak)
  ok('cleanup: the scene does not grow with the casts', r.n1 <= r.n0 + 12, `${r.n0} -> ${r.n1}`);
  ok('cleanup: geometries/textures do not pile up', r.geo <= 40 && r.tex <= 40, `geo +${r.geo}, tex +${r.tex}`);
}

// ---------------------------------------------------------------- 8. cancellation: a realm change / teleport ends casts and statuses
{
  await ev((s) => __sk.spawn(s), [[0, 6]]);
  const r = await ev(async () => {
    const T = __sk, g = __g, core = g.skillCore, e = T.foes[0]; T.face(e.pos.x, e.pos.z);
    T.cast('skill_004'); await T.wait(1.2);
    const had = core.statusOn(e, 'poison').length; T.cast('skill_085'); await T.wait(.3);
    const live = core.live().length, p = g.player; p.pos.x += 60; await T.wait(.3);
    const after = { casts: core.casts.length, st: core.statusOn(e, 'poison').length, cancel: T.log.filter((x) => x.type === 'cancel').map((x) => x.reason) };
    p.pos.x -= 60; await T.wait(.3);
    return { had, live, after };
  });
  ok('teleport: the running ultimate is cancelled and the poison cleared', r.had === 1 && r.live >= 1 && r.after.casts === 0 && r.after.st === 0 && r.after.cancel.includes('teleport'), JSON.stringify(r));
}

// ---------------------------------------------------------------- 8b. the cast budget: 30 casts at once never exceed MAX_CASTS (and never hang)
{
  const r = await ev(async () => {
    const T = __sk, g = __g, core = g.skillCore, C = await import('/js/skillcore.js'); T.log.length = 0; let peak = 0;
    for (let i = 0; i < 30; i++) { g.hero.cds.skill_006 = 0; g.hero.mp = g.hero.maxMp; g.castSkillId('skill_006'); peak = Math.max(peak, core.live().length); }
    const budget = T.log.filter((x) => x.type === 'cancel' && x.reason === 'budget').length;
    await T.wait(9.5);
    return { peak, max: C.MAX_CASTS, budget, left: core.casts.length };
  });
  ok('budget: 30 casts at once stay within MAX_CASTS, the oldest cancelled', r.peak <= r.max && r.budget >= 30 - r.max && r.left === 0, JSON.stringify(r));
}

// ---------------------------------------------------------------- 10. a skill cuts into a skill (Roy: Q while R works stops R, Q goes)
{
  await ev(() => {
    const T = __sk, g = __g, H = g.hero; if (!H.skills.includes('whirl')) H.learn('whirl');
    // cast in the middle of whatever she is doing (T.cast clears her pose first; this does not)
    T.cut = (id) => { H.cds[id] = 0; H.mp = H.maxMp; return g.castSkillId(id); };
    T.until = async (fn, max = 6) => { const t0 = g.time; while (!fn() && g.time - t0 < max) await new Promise((r) => setTimeout(r, 16)); return fn(); };
    T.dmgN = () => T.foes.reduce((a, e) => a + e._dmg.filter((d) => !d.line).length, 0); // (blows: a blow's later lines, Roy 07.11, are its own)
  });
  // an old skill (Cyclone of Ares: five blows over 1.5 s) cut by skill_001 after its first blow
  await ev((s) => __sk.spawn(s), [[0, 2], [2.1, 2], [-2.1, 2]]);
  const a = await ev(async () => {
    const T = __sk, g = __g, H = g.hero, p = g.player;
    const ok0 = T.cast('whirl'); await T.until(() => T.dmgN() > 0, 3);
    const cdW = H.cds.whirl, n1 = T.dmgN(), mp0 = (H.mp = H.maxMp), cost = __g.hero && (await import('/js/weapons.js')).SKILLS.skill_001.mana;
    H.cds.skill_001 = 0; const ok1 = g.castSkillId('skill_001'); const mpSpent = mp0 - H.mp, now = p.skillId, cd1 = H.cds.skill_001;
    T.log.length = 0; for (const e of T.foes) e._dmg.length = 0;
    await T.wait(2.4);
    return { ok0, ok1, n1, now, cdW, cdW2: H.cds.whirl, cd1, mpSpent, cost, after: T.dmgN(), strikes: T.log.filter((x) => x.type === 'strike').length, ring: g.skillFx.live.length };
  });
  ok('cut: an old skill (whirl) is cut by skill_001 mid-cast', a.ok0 && a.n1 > 0 && a.ok1 && a.now === 'skill_001', JSON.stringify({ n1: a.n1, now: a.now }));
  ok('cut: the cut skill\'s remaining blows never land (only skill_001\'s blow does)', a.after === a.strikes && a.strikes >= 1, `damage() after the cut ${a.after}, skill_001 blows ${a.strikes}`);
  ok('cut: the new skill pays its own mana and cooldown; the cut one keeps its cooldown', a.mpSpent === a.cost && a.cd1 > 0 && a.cdW > 0 && a.cdW2 > 0, JSON.stringify({ mp: a.mpSpent, cost: a.cost, cd1: a.cd1, cdW: a.cdW }));
  // a catalog ultimate before its impact: cut cleanly, nothing of it lands, its pieces go
  await ev((s) => __sk.spawn(s), [[0, 2.2], [1.5, 3.5], [-1.5, 4]]);
  const b = await ev(async () => {
    const T = __sk, g = __g, core = g.skillCore;
    T.cast('skill_085'); await T.wait(.6);
    const c = core.posed(), owned0 = c ? c.owned.filter((x) => !x.dead).length : -1;
    const ok1 = T.cut('skill_001'); await T.wait(.05);
    const left = core.live('skill_085').length, ownedAfter = c ? c.owned.filter((x) => !x.dead).length : -1;
    await T.wait(3);
    return { ok1, owned0, left, ownedAfter, ult: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_085').length, q: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_001').length, intr: T.log.filter((x) => x.type === 'interrupt').map((x) => x.id), live: core.kit.live.length };
  });
  ok('cut: an ultimate before its impact is cut by skill_001', b.ok1 && b.intr.includes('skill_085') && b.left === 0, JSON.stringify(b));
  ok('cut: none of its blows land, its effects are gone, skill_001 lands', b.ult === 0 && b.q >= 1 && b.owned0 > 0 && b.ownedAfter === 0 && b.live === 0, `ult blows ${b.ult}, pieces ${b.owned0} -> ${b.ownedAfter}, kit live ${b.live}`);
  // ...and once its impact began it plays out: the other skill is refused
  await ev((s) => __sk.spawn(s), [[0, 2.2], [1.5, 3.5], [-1.5, 4]]);
  const c = await ev(async () => {
    const T = __sk, g = __g;
    T.cast('skill_085'); await T.until(() => T.log.some((x) => x.type === 'strike' && x.id === 'skill_085'), 5);
    const ok1 = T.cut('skill_001'); await T.wait(3);
    const st = T.log.filter((x) => x.type === 'strike');
    return { ok1, ult: st.filter((x) => x.id === 'skill_085').length, q: st.filter((x) => x.id === 'skill_001').length, n: T.foes.length };
  });
  ok('cut: an ultimate past its impact is not cut (the new skill is refused)', !c.ok1 && c.q === 0 && c.ult === 4 * c.n, JSON.stringify(c));
  // a projectile already in flight keeps flying and lands; one not launched yet never leaves
  await ev((s) => __sk.spawn(s), [[0, 11]]);
  const d = await ev(async () => {
    const T = __sk, g = __g, e = T.foes[0]; T.face(e.pos.x, e.pos.z);
    T.cast('skill_002'); await T.until(() => T.log.some((x) => x.type === 'launch'), 3);
    const ok1 = T.cut('skill_003'); await T.wait(2);
    const flew = T.log.filter((x) => x.type === 'strike' && x.id === 'skill_002').length;
    T.cast('skill_002'); await T.wait(.05); const early = T.log.some((x) => x.type === 'launch');
    const ok2 = T.cut('skill_003'); await T.wait(2);
    return { ok1, flew, early, ok2, never: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_002').length, launches: T.log.filter((x) => x.type === 'launch' && x.id === 'skill_002').length, live: g.skillCore.casts.length };
  });
  ok('cut: a launched projectile keeps flying and lands', d.ok1 && d.flew === 1, JSON.stringify(d));
  ok('cut: a projectile cut before its launch never leaves, deals nothing', !d.early && d.ok2 && d.never === 0 && d.launches === 0, JSON.stringify(d));
  // a refused cast (its cooldown is running) leaves the running skill alone
  await ev((s) => __sk.spawn(s), [[0, 2.4]]);
  const f = await ev(async () => {
    const T = __sk, g = __g, H = g.hero;
    T.cast('skill_003'); await T.wait(.1); H.cds.skill_001 = 5; H.mp = H.maxMp;
    const ok1 = g.castSkillId('skill_001'); const still = g.player.skillId; await T.wait(1.2);
    return { ok1, still, strikes: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_003').length, intr: T.log.filter((x) => x.type === 'interrupt').length };
  });
  ok('cut: a refused cast (on cooldown) does not stop the running skill', !f.ok1 && f.still === 'skill_003' && f.strikes === 1 && f.intr === 0, JSON.stringify(f));
}

// ---------------------------------------------------------------- 9. persistence: learned path skills and their bar slots survive a save
{
  const r = await ev(async () => {
    const RPG = await import('/js/rpg.js'), H = __g.hero;
    H.slots[0] = 'skill_002'; H.slots[1] = 'skill_005';
    const d = JSON.parse(JSON.stringify(H.toJSON())), H2 = new RPG.Hero(d);
    const CAT = await import('/js/skillcat.js'), NR = CAT.SEGMENTS.flat().find((e) => !e.ready)?.id || 'skill_999'; // (any id not ready yet)
    const unready = new RPG.Hero({ ...d, skills: [...d.skills, NR], slots: [NR, ...d.slots.slice(1)] });
    return { nr: NR, had: H.skills.filter((s) => s.startsWith('skill_')).sort().join(), skills: H2.skills.filter((s) => s.startsWith('skill_')).sort(), slots: H2.slots.slice(0, 2), ult: H2.skills.includes('skill_085'), dropped: !unready.skills.includes(NR) && unready.slots[0] !== NR };
  });
  ok('save: the learned path skills come back', r.skills.join() === r.had && ['skill_001', 'skill_002', 'skill_003', 'skill_004', 'skill_005', 'skill_006', 'skill_085'].every((x) => r.skills.includes(x)), r.skills.join()); // (?lvl= learns every ready skill)
  ok('save: their bar slots come back', r.slots.join() === 'skill_002,skill_005', r.slots.join());
  ok(`save: an id that is not ready (${r.nr}) is dropped, like any unknown id`, r.dropped);
}

// ---------------------------------------------------------------- SK1: conditional blows (015 counter / alt, 074 mirror)
{
  const one = async (id, spots, wait, hitAt, o) => {
    await ev((s) => __sk.spawn(s), spots);
    return ev(async ([id, wait, hitAt, o]) => {
      const T = __sk, g = __g, p = g.player; T.face(T.foes[0].pos.x, T.foes[0].pos.z);
      const tmp = !g.hero.skills.includes(id); if (tmp) g.hero.skills.push(id);
      const ok = T.cast(id); let res = null;
      if (hitAt != null) { await T.wait(hitAt); const inv = p.inv; p.inv = 0; res = p.damage(100, T.foes[0], o || {}); p.inv = inv; }
      await T.wait(wait); if (tmp) g.hero.skills.splice(g.hero.skills.indexOf(id), 1);
      return { ok, res: typeof res === 'number' ? Math.round(res) : res, per: T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).reduce((a, x) => a + x.beu, 0)) };
    }, [id, wait, hitAt, o]);
  };
  const a = await one('skill_015', [[0, 2.2]], 1, .25);
  ok('015: a blow during the stance is turned aside and the counter lands (1.35)', a.ok && a.per.every((v) => near(v, 1.35)), JSON.stringify(a));
  const b = await one('skill_015', [[0, 2.2]], 1.2, null);
  ok('015: no blow, the plain cut lands (0.35)', b.ok && b.per.every((v) => near(v, .35)), JSON.stringify(b));
  const m = await one('skill_074', [[0, 2.5]], 1, .2, { ranged: true });
  ok('074: a ranged blow on the mirror sends the frost pulse (0.4)', m.ok && m.per.every((v) => near(v, .4)), JSON.stringify(m));
  const n = await one('skill_074', [[0, 2.5]], 1, null);
  ok('074: no ranged blow, no pulse', n.ok && n.per.every((v) => near(v, 0)), JSON.stringify(n));
}

// ---------------------------------------------------------------- SK3: segments 7-9 (skill_037-054, 079-081, 091-093)
// per-foe budgets (blows + ticks), then each special mechanic: Celestial Rake's star, Rift Shot's ripple, Moonfall Mine's
// trigger and fuse, Fated Reprisal's parry, Time Dilation's cooldown recovery, Solar Bulwark's barrier, Atlas Brace's
// guard and first-blow bonus, Dragonheart Overdrive's rank over Olympian Focus, and the cleanup after all of them
{
  const SK3 = ['skill_037', 'skill_038', 'skill_039', 'skill_040', 'skill_041', 'skill_042', 'skill_079', 'skill_091', 'skill_043', 'skill_044', 'skill_045', 'skill_046', 'skill_047', 'skill_048', 'skill_080', 'skill_092', 'skill_049', 'skill_050', 'skill_051', 'skill_052', 'skill_053', 'skill_054', 'skill_081', 'skill_093'];
  // (these are level 160-240 skills: at the test's level 40 some cost more mana than she has, so their cost is capped here)
  const learned = await ev(async (ids) => { const H = __g.hero, W = await import('/js/weapons.js'); for (const id of ids) { H.learn(id); W.SKILLS[id].mana = Math.min(W.SKILLS[id].mana || 0, Math.floor(H.maxMp * .9)); } return ids.filter((id) => H.skills.includes(id)).length; }, SK3);
  ok('SK3: all 24 skills are ready and learnable', learned === SK3.length, `${learned}/${SK3.length}`);
  // (the night layer, monsterdb.js nightTick, rescales a foe's hit points from its base when night falls mid-test: the SK3
  // wolves are held to the day so their billion hit points stay; and they never leap (out of reach in the air) during a 5 s field.
  // Before each spawn she goes back to the open field the test found (dashes and leaps move her), facing north)
  await ev((home) => { const T = __sk, g = __g, s0 = T.spawn; T.spawn = async (s) => { const p = g.player; if (home && Math.hypot(p.pos.x - home.x, p.pos.z - home.z) < 30) { p.pos.x = home.x; p.pos.z = home.z; p.pos.y = g.world.ground(home.x, home.z); p.facing = 0; } const n = await s0(s); for (const e of T.foes) { e.noNight = true; e.baseMaxHp = e.maxHp = e.hp = 1e9; e.featCd = 1e9; e.lcd = 1e9; } return n; }; }, spot);
  const ULT3 = [[0, 3], [2, 4], [-2.4, 5]];
  for (const [id, spots, wait] of [
    ['skill_038', [[0, 2.2]], 1.3], ['skill_039', [[0, 3]], 1], ['skill_040', [[0, 3], [.6, 3.6]], 4.6], ['skill_041', [[0, 6]], 6.6], ['skill_042', [[0, 2]], 1.6],
    ['skill_079', [[0, 2.5]], 1.6], ['skill_091', ULT3, 4.4], ['skill_043', [[0, 2]], 1.4], ['skill_044', [[0, 8]], 1.4], ['skill_046', [[0, 3]], 1.2],
    ['skill_047', [[0, 2]], 6], ['skill_080', [[0, 4]], 2.6], ['skill_092', ULT3, 5.4], ['skill_049', [[0, 2.5]], 1.8], ['skill_050', [[0, 5]], 1.6],
    ['skill_051', [[0, 5]], 1.2], ['skill_052', [[0, 5]], 5], ['skill_054', [[0, 3]], 1.6], ['skill_093', ULT3, 6.4],
  ]) {
    await ev((s) => __sk.spawn(s), spots);
    const r = await ev(async ([id, wait]) => {
      const T = __sk, g = __g; T.face(T.foes[0].pos.x, T.foes[0].pos.z);
      for (const e of T.foes) { const d0 = e.die.bind(e); e.die = (...a) => { e._why = [g.time.toFixed(2), Math.round(e.hp), String(new Error().stack).split('\n').slice(2, 6).map((l) => l.trim().replace(/https?:\/\/[^/]+/, '')).join(' < ')].join(' '); return d0(...a); }; }
      const ok = T.cast(id); await T.wait(wait);
      const per = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).reduce((a, x) => a + x.beu, 0));
      const calls = T.foes.map((e) => e._dmg.filter((d) => !d.line).length), evs = T.foes.map((e) => T.log.filter((x) => (x.type === 'strike' || x.type === 'dotTick') && x.e === e._tid).length);
      const cut = T.log.filter((x) => x.type !== 'strike' && x.type !== 'dotTick' && x.type !== 'tick').map((x) => `${x.type}:${x.id}:${x.reason || x.phase || ''}@${(x.ct ?? -1).toFixed(2)}`);
      const fs = T.foes.map((e) => [g.enemies.includes(e) ? 'in' : 'OUT', e.dead ? 'dead' : '', e.state, e.hidden ? 'hidden' : '', e.peaceful ? 'peaceful' : '', Math.hypot(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z).toFixed(1), 'dmg ' + e._dmg.map((d) => Math.round(d.amt)).join(','), 'died ' + (e._why || '-')].join('/'));
      return { ok, per, calls, evs, cut, at: g.time - T.t0, pid: g.player.skillId, fs };
    }, [id, wait]);
    ok(`${id}: per-foe BEU total equals the budget ${BUDGET[id]}`, r.ok && r.per.every((v) => near(v, BUDGET[id])), r.per.map((v) => v.toFixed(3)).join(' ') + (r.per.every((v) => near(v, BUDGET[id])) ? '' : `  [waited ${r.at.toFixed(2)}, now ${r.pid}, foes ${r.fs.join(' ')}] ` + r.cut.join(' ')));
    ok(`${id}: one damage() call per blow or tick`, r.calls.join() === r.evs.join(), `calls ${r.calls} events ${r.evs}`);
  }
  // Rift Shot: the ripple only when the struck foe was already slowed
  await ev((s) => __sk.spawn(s), [[0, 7], [.16, 8.4], [-.16, 8.4]]);
  const rs = await ev(async () => {
    const T = __sk, f0 = T.foes[0], others = (ph) => T.log.filter((x) => x.type === 'strike' && x.e !== f0._tid).length;
    T.face(f0.pos.x, f0.pos.z); T.cast('skill_044'); await T.wait(1.2); const a = { main: T.log.filter((x) => x.type === 'strike' && x.e === f0._tid).length, others: others() };
    f0.slowBy(.3, 4); T.face(f0.pos.x, f0.pos.z); T.cast('skill_044'); await T.wait(1.2); const b = { main: T.log.filter((x) => x.type === 'strike' && x.e === f0._tid).length, others: others(), beu: T.log.filter((x) => x.type === 'strike' && x.e !== f0._tid).map((x) => x.beu) };
    return { a, b };
  });
  ok('044: no ripple off an unslowed foe; a slowed foe ripples .3 BEU onto its neighbours', rs.a.main === 1 && rs.a.others === 0 && rs.b.main === 1 && rs.b.others === 2 && rs.b.beu.every((v) => near(v, .3)), JSON.stringify(rs));
  // Moonfall Mine: a foe on the glyph sets it off once armed; nobody near: the fuse at 5 s after placing
  await ev((s) => __sk.spawn(s), [[0, 4]]);
  const mm = await ev(async () => { const T = __sk; T.face(T.foes[0].pos.x, T.foes[0].pos.z); T.cast('skill_080'); await T.wait(2.4); return T.log.filter((x) => x.type === 'strike').map((x) => +x.ct.toFixed(2)); });
  ok('080: a foe standing on it: one burst right after it arms (1.4 s)', mm.length === 1 && mm[0] >= 1.39 && mm[0] < 1.8, JSON.stringify(mm));
  await ev((s) => __sk.spawn(s), [[0, 9.2]]);
  const mf = await ev(async () => { const T = __sk; T.face(T.foes[0].pos.x, T.foes[0].pos.z); T.cast('skill_080'); await T.wait(6.6); return { st: T.log.filter((x) => x.type === 'strike').map((x) => +x.ct.toFixed(2)), live: __g.skillCore.live('skill_080').length }; });
  ok('080: nobody steps on it: it bursts on its fuse (about 5.6 s) and catches the foe at its edge', mf.st.length === 1 && mf.st[0] > 5.5 && mf.st[0] < 6.1 && mf.live === 0, JSON.stringify(mf));
  // Fated Reprisal: a blow inside the window is swallowed and answered; none: no blow, a short guard
  await ev((s) => __sk.spawn(s), [[0, 2], [2, 2.4], [-2, 2.6]]);
  const fr = await ev(async () => {
    const T = __sk, g = __g, p = g.player, H = g.hero; g.godmode = false; p.inv = 0; p.hurtUntil = -1;
    T.cast('skill_081'); await T.wait(.2); const hp0 = p.hp; const res = p.damage(40, T.foes[0].pos, {}); const hp1 = p.hp; await T.wait(.8);
    const a = { res, lost: hp0 - hp1, strikes: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_081').map((x) => x.beu) };
    p.hurtUntil = -1; T.cast('skill_081'); await T.wait(.9);
    const b = { strikes: T.log.filter((x) => x.type === 'strike' && x.id === 'skill_081').length, guard: H.temp?.guard || 0 };
    g.godmode = true; return { a, b };
  });
  ok('081: a blow inside the parry is swallowed (no damage) and every foe around takes 1.4 BEU', fr.a.res === 'blocked' && fr.a.lost === 0 && fr.a.strikes.length === 3 && fr.a.strikes.every((v) => near(v, 1.4)), JSON.stringify(fr.a));
  ok('081: nothing caught: no blow, only the short 8% guard', fr.b.strikes === 0 && near(fr.b.guard, .08, 1e-6), JSON.stringify(fr.b));
  // Time Dilation: other cooldowns recover 12% faster (never an ultimate's), its speed blessing
  const td = await ev(async () => {
    const T = __sk, g = __g, H = g.hero; T.cast('skill_045'); await T.wait(.3); H.cds.skill_001 = 10; H.cds.skill_091 = 50; const t0 = g.time; await T.wait(2); const dt = g.time - t0;
    return { a: 10 - H.cds.skill_001, u: 50 - H.cds.skill_091, dt, speed: H.temp?.speed || 0 };
  });
  ok('045: a running cooldown recovers 1.12x as fast, an ultimate\'s at 1x', near(td.a / td.dt, 1.12, .03) && near(td.u / td.dt, 1, .03) && near(td.speed, .18, 1e-6), JSON.stringify(td));
  await ev(async () => { await __sk.wait(3.5); });
  // Solar Bulwark: a barrier of 12% of her health swallows blows until spent
  const sb = await ev(async () => {
    const T = __sk, g = __g, p = g.player, H = g.hero; g.godmode = false; p.inv = 0; p.hurtUntil = -1; p.snare = .3; p.snareT = 3;
    T.cast('skill_048'); await T.wait(.5); const cap = H.maxHp * .12, hp0 = p.hp; const small = cap * .4 / (1 - H.stats.guard);
    const r1 = p.damage(small, T.foes[0].pos, {}); const hp1 = p.hp; p.hurtUntil = -1;
    const r2 = p.damage(cap * 2 / (1 - H.stats.guard), T.foes[0].pos, {}); const hp2 = p.hp; p.hurtUntil = -1; p.hp = H.maxHp;
    g.godmode = true; return { r1, lost1: hp0 - hp1, r2, lost2: hp1 - hp2, cap, snare: p.snareT };
  });
  ok('048: a blow under the barrier is absorbed whole; a bigger one breaks it and the rest goes through', sb.r1 === 'blocked' && sb.lost1 === 0 && sb.r2 === true && near(sb.lost2, sb.cap * 1.4, sb.cap * .05), JSON.stringify(sb));
  ok('048: it cleansed her minor slow', sb.snare === 0, String(sb.snare));
  // Atlas Brace: 25% guard; the first blow taken grants 10% power once
  const ab = await ev(async () => {
    const T = __sk, g = __g, p = g.player, H = g.hero; await T.wait(6.5); g.godmode = false; p.inv = 0; p.hurtUntil = -1;
    const g0 = H.stats.guard; T.cast('skill_053'); await T.wait(.3); const g1 = H.stats.guard, tg = H.temp?.guard || 0, pw0 = H.temp?.power || 0;
    p.damage(20, T.foes[0].pos, {}); p.hurtUntil = -1; const pw1 = H.temp?.power || 0; p.damage(20, T.foes[0].pos, {}); p.hurtUntil = -1; const pw2 = H.temp?.power || 0;
    g.godmode = true; p.hp = H.maxHp; return { g0, g1, tg, pw0, pw1, pw2, groups: (g.skillFx.buffs || []).filter((b) => b.id === 'grp:atlas').length };
  });
  // (her guard is capped at .6: the blessing adds .25, the total shows it up to the cap)
  ok('053: guard rises by 25 points; the first blow absorbed grants power once', near(ab.tg, .25, 1e-6) && near(ab.g1, Math.min(.6, ab.g0 + .25), .011) && ab.pw0 === 0 && ab.pw1 > 0 && ab.pw2 === ab.pw1 && ab.groups === 1, JSON.stringify(ab));
  // Dragonheart Overdrive (offense rank 2) replaces Olympian Focus (rank 1); Focus cannot then overwrite it
  const dh = await ev(async () => {
    const T = __sk, g = __g, H = g.hero; await T.wait(6.5); const base = H.stats.power - (H.temp?.power || 0);
    T.cast('skill_006'); await T.wait(.3); const a = H.temp?.power || 0; T.cast('skill_037'); await T.wait(.3); const b = { power: H.temp?.power || 0, as: H.temp?.atkSpeed || 0 };
    T.cast('skill_006'); await T.wait(.3); const c = H.temp?.power || 0; const n = (g.skillFx.buffs || []).filter((x) => x.id === 'grp:offense' && x.until > g.skillFx.now()).length;
    return { base, a, b, c, n };
  });
  ok('037: 18% power and 10% attack speed replace Focus\'s 12%; Focus then cannot overwrite it', near(dh.a, .12 * dh.base, .01 * dh.base) && near(dh.b.power, .18 * dh.base, .01 * dh.base) && near(dh.b.as, .1, 1e-6) && near(dh.c, dh.b.power, 1e-6) && dh.n === 1, JSON.stringify(dh));
  // cleanup after every SK3 skill, three rounds
  await ev((s) => __sk.spawn(s), [[0, 3], [1.5, 4], [-1.5, 5]]);
  const cl = await ev(async (ids) => {
    const T = __sk, g = __g, core = g.skillCore, sc = g.scene, kitLeft = () => { let n = 0; sc.traverse((o) => { if (o.userData?.skillKit) n++; }); return n; };
    let peak = 0;
    for (let round = 0; round < 2; round++) for (const id of ids) { T.face(T.foes[0].pos.x, T.foes[0].pos.z); T.cast(id); await T.wait(.3); peak = Math.max(peak, core.kit.live.length); }
    await T.wait(14);
    return { kit: kitLeft(), casts: core.casts.length, live: core.kit.live.length, st: T.foes.reduce((a, e) => a + (e._sk?.length || 0), 0), peak, guards: (g.player._sk3Guards || []).filter((x) => x.until > g.time).length };
  }, SK3);
  ok('SK3 cleanup: no casts, kit objects, statuses or guards left; the kit stays under its cap', cl.casts === 0 && cl.live === 0 && cl.kit === 0 && cl.st === 0 && cl.guards === 0 && cl.peak < 260, JSON.stringify(cl));
}

ok('no page errors or skill warnings', errors.length === 0, errors.slice(0, 3).join(' | '));
console.log(`SKILLS COMBAT: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
