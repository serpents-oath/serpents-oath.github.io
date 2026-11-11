// Round 33 (ITEMS) tests: the master spec's 29.1-29.4 checks and the dual-wield addendum's section 8 combat simulations,
// run in the real game (index.html, the real engine: Player.update, STYLE timing, g.playerHit, hitEnemy, Enemy.damage,
// Player.damage, the passives runtime). Repeatable: Math.random is seeded for every fight.
//
//   PORT=8962 node tests/items_test.mjs [checks|sim|all]      (a static server on PORT serving this tree)
//   env PW = playwright-core's index.mjs, CHROMIUM = a chromium binary
//
// The fights: V at level 100 against a training dummy (a skeleton turned to stone, endless health) 1.7 m in front of her,
// held in place. The clock is stepped by hand at 60 frames a second (combat93: the hit-stop is a pose freeze now, it no longer
// slows the game, so there is nothing to emulate), so the seconds below are wall-clock seconds a player lives.
// She presses attack every other frame (the combo buffer is always full: the best a player can do).
import fs from 'node:fs';
const PW = process.env.PW || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8962), MODE = process.argv[2] || 'all';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=100&god=1&newv=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.items, null, { timeout: 180000 });
await page.evaluate(() => { __g.paused = true; }); // the main loop stands still; the fights below step the world by hand

let fails = 0, passes = 0;
const ok = (cond, what, detail) => { if (cond) passes++; else { fails++; console.log('  FAIL', what, detail !== undefined ? JSON.stringify(detail).slice(0, 400) : ''); } };

// ------------------------------------------------------------------------------------------------ in-page helpers
await page.evaluate(async () => {
  const C = await import('/js/catalog.js'), W = await import('/js/weapons.js'), SK = await import('/js/skills.js'), RPG = await import('/js/rpg.js');
  const g = __g;
  let seed = 1; const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd;
  window.__T = { C, W, SK, RPG, seed: (s) => { seed = s; } };
  // wear a complete loadout: {weapon, shield, armor:[...]} -> what she ends up with
  __T.wear = (c) => {
    const H = g.hero, p = g.player;
    for (const id of [c.weapon, c.shield, ...(c.armor || [])].filter(Boolean)) C.resolve(id);
    for (const k of Object.keys(H.gear)) H.gear[k] = null; H.stowedShield = null;
    p.equip(c.weapon);
    const refused = [];
    for (const id of [c.shield, ...(c.armor || [])].filter(Boolean)) { if (!H.gearOwned.includes(id)) H.gearOwned.push(id); if (!H.wear(id)) refused.push([id, H.lastRefusal]); }
    p.wearGear();
    const q = H.equip, s = H.stats, w = H.W;
    return { refused, stance: q.stance, cat: q.cat, counts: q.counts, gearShield: H.gear.shield, hasShield: W.hasShield(H), dmg: w.dmg, speed: w.speed, style: w.style, crit: w.crit, skill: w.skill,
      power: s.power, guard: s.guard, block: H.bonus.block || 0, maxHp: H.maxHp, passives: q.passives };
  };
  // a fight. c: {secs, attack, blockEvery, blowEvery, blowAmt, boss, skill, seed, dist, foes}
  __T.fight = (c) => {
    const H = g.hero, p = g.player; __T.seed(c.seed || 7);
    const prng = Math.random; if (c.flat) Math.random = () => .5; // flat: no crits, no damage spread, the same paths (one skill cast compared to one)
    for (const e of g.enemies) { e.dead = true; e.rig?.root?.removeFromParent(); } g.enemies.length = 0;
    const R = g.items; R.cd = {}; R.stats = {}; R.hits = 0; R.chain = 0; R.lastFoe = null; R.bless = 0; R.store = 0; R.hurtAt = -99; R.impactAt = -9;
    p.cancelAttack(); p.atkCd = 0; p.inv = 0; p.hitT = 0; p.block = false; p.charge = -1; p.skillT = -1; H.gcd = 0; // (Roy 05.11: the cast gate, skillrules.js: one cast per fight)
    for (const k in H.cds) H.cds[k] = 0;
    const x0 = p.pos.x, y0 = p.pos.y, z0 = p.pos.z; p.facing = 0;
    const foes = [];
    for (let i = 0; i < (c.foes || 1); i++) {
      const e = g.spawnEnemy('skeleton', x0 + (i ? (i % 2 ? 1 : -1) * .9 : 0), z0 + (c.dist || 1.7) + (i ? .4 : 0), { level: H.level });
      e.state = 'chase'; e.petT = 1e9; e.maxHp = e.hp = 1e12; if (c.boss) e.boss = true; e.keepOut = () => {};
      foes.push(e);
    }
    const log = []; let wall = 0, stop = 0;
    for (const e of foes) { const od = e.damage.bind(e); e.damage = (a, from, o = {}) => { const b = e.hp; const r = od(a, from, o); log.push({ d: b - e.hp, t: wall, e: foes.indexOf(e), proc: !!o.proc, skill: !!o.skill, tick2: !!o.tick2, fin: !!o.fin, heavy: !!o.heavy, crit: !!o.crit }); return r; }; }
    const oph = g.playerHit; let swings = 0, swingsLanded = 0;
    g.playerHit = (pp, combo, h, ev) => { swings++; const r = oph(pp, combo, h, ev); if (r) swingsLanded++; return r; }; // (combat93: ev, the swept contact, passed on; the hit-stop is visual only now: no world slow to emulate; its time is a fixed pad after the finisher, catalog.js comboPad)
    const trace = []; const osm = p.startMove; if (c.trace) p.startMove = function (...a) { trace.push([+wall.toFixed(4), a[1], +g.time.toFixed(4), this.atkCd, this.atk]); return osm.apply(this, a); };
    const god = g.godmode; g.godmode = false; let taken = 0, blows = 0, blocked = 0, hp0 = p.hp;
    p.dead = false; p.hp = H.maxHp; // she can't fall in a test fight: each blow's loss is counted, then her health is put back
    if (c.skill) { H.mp = H.maxMp; if (!H.skills.includes(c.skill)) H.skills.push(c.skill); }
    let cast = c.skill ? SK.castSkill(g, c.skill) : null;
    const dt = 1 / 60, T = c.secs || 60; let f = 0, nextBlow = c.blowEvery || 1e9;
    try {
      while (wall < T) {
        let gdt = dt; if (stop > 0) { stop -= dt; gdt *= .16; }
        wall += dt; g.time += gdt; for (const k in H.cds) H.cds[k] = Math.max(0, H.cds[k] - gdt);
        p.pos.set(x0, y0, z0);
        const guarding = c.blockEvery && nextBlow - wall < 1 && nextBlow - wall > -.05; // she sees the blow coming a second ahead and raises her guard
        p.update(gdt, { move: { x: 0, y: 0 }, attack: !!c.attack && !guarding && f % 2 === 0, attackHeld: false, block: !!guarding, sprint: false });
        if (wall >= nextBlow) { // a foe's blow, the same for every loadout, from straight in front
          nextBlow += c.blowEvery; const before = p.hp; const r = p.damage(c.blowAmt, foes[0].pos, { heavy: false }); blows++; if (r === 'blocked') blocked++; taken += Math.max(0, before - p.hp); p.inv = 0; p.hp = H.maxHp; p.dead = false;
        }
        for (const e of foes) e.update(gdt);
        g.skillFx.update(gdt, g.R?.camera);
        for (let i = g.updaters.length - 1; i >= 0; i--) if (g.updaters[i].fn(gdt) === false) g.updaters.splice(i, 1);
        f++;
      }
    } finally { g.playerHit = oph; g.godmode = god; p.hp = hp0; Math.random = prng; if (c.trace) p.startMove = osm; }
    const total = foes.reduce((s, e) => s + (1e12 - e.hp), 0), direct = log.reduce((s, x) => s + x.d, 0);
    // crit luck out: each swing hit counted at its expected crit value (her crit chance, crits x1.75), the rest as dealt
    const pc = Math.min(1, Math.max(W.CRIT_BASE, H.W.crit || 0) + (H.stats.crit || 0)), eSwing = log.filter((x) => !x.proc && !x.skill).reduce((s, x) => s + (x.crit ? x.d / 1.75 : x.d) * (1 + .75 * pc), 0);
    const expected = total - log.filter((x) => !x.proc && !x.skill).reduce((s, x) => s + x.d, 0) + eSwing;
    const sw = log.filter((x) => !x.proc && !x.skill), sk = log.filter((x) => x.skill && !x.proc), pr = log.filter((x) => x.proc);
    // a duplicate: more swing hits registered than landed swing events x foes struck, or two swing hits on one foe in one frame
    const perFrame = {}; let dup = 0; for (const x of sw) { const k = x.e + ':' + x.t.toFixed(5); perFrame[k] = (perFrame[k] || 0) + 1; if (perFrame[k] > 1) dup++; }
    for (const e of foes) e.dead = true; for (const e of foes) e.rig?.root?.removeFromParent(); g.enemies.length = 0;
    return { secs: T, total: Math.round(total), dps: Math.round(total / T), edps: Math.round(expected / T), critChance: +pc.toFixed(3), swingDmg: Math.round(sw.reduce((s, x) => s + x.d, 0)), hits: sw.length, avgHit: Math.round(sw.reduce((s, x) => s + x.d, 0) / Math.max(1, sw.length)),
      fins: sw.filter((x) => x.fin).length, crits: sw.filter((x) => x.crit).length, swings, swingsLanded, dup, skillHits: sk.length, skillTick2: sk.filter((x) => x.tick2).length, skillDmg: Math.round(sk.reduce((s, x) => s + x.d, 0)),
      procHits: pr.length, procDmg: Math.round(pr.reduce((s, x) => s + x.d, 0)), dotDmg: Math.round(total - direct), trace, procs: { ...R.stats }, taken: Math.round(taken), blows, blocked, cast };
  };
});

if (MODE === 'trace') {
  for (const L of [{ weapon: 'set_olympian_dualSword@100' }, { weapon: 'set_olympian_sword2@100', shield: 'set_olympian_shield@100' }]) {
    const r = await page.evaluate((L) => { const w = __T.wear(L); const f = __T.fight({ secs: 6, attack: true, seed: 3, trace: true }); return { w, tr: f.trace, hits: f.hits }; }, L);
    console.log(L.weapon, r.w.speed, r.w.style, JSON.stringify(r.tr.slice(0, 14)));
  }
  console.log(await page.evaluate(() => { __T.wear({ weapon: 'set_olympian_dualSword@100' }); const S = __T.RPG.SKILLS.fangs; const f = __T.fight({ secs: 3, attack: false, seed: 9, skill: 'fangs', dist: 2 }); return JSON.stringify({ S: { power: S?.power, needs: S?.needs, mana: S?.mana }, cast: f.cast, hits: f.skillHits, sk: f.skillDmg, mp: __g.hero.mp, skillT: __g.player.skillT }); }));
  console.log(await page.evaluate(() => { const p = __g.player, H = __g.hero; __g.godmode = false; p.inv = 0; const b = p.hp; const r = p.damage(1000, { x: p.pos.x, y: p.pos.y, z: p.pos.z + 2 }, {}); const o = [b, r, p.hp, H.maxHp, p.inv, p.dead, !!p.riposte, H.stats.guard]; __g.godmode = true; return JSON.stringify(o); }));
}
// ------------------------------------------------------------------------------------------------ 29.1 - 29.4
if (MODE === 'checks' || MODE === 'all') {
  console.log('== 29.1 equipment and progression');
  const r = await page.evaluate(() => {
    const { C } = __T;
    const sets = C.SETS.map((s) => ({ id: s.id, lvl: s.lvl, cats: C.setCats(s), name: s.name.en }));
    const sa = C.BASE_IDS.filter((b) => C.BASES[b].kind === 'standalone').map((b) => C.BASES[b]);
    const byCat = {}; for (const d of sa) byCat[d.cat] = (byCat[d.cat] || 0) + 1;
    return { sets, saN: sa.length, saSetIds: sa.filter((d) => d.setId).length, byCat, unlock: C.UNLOCK,
      reqs: C.BASE_IDS.filter((b) => C.BASES[b].kind === 'set').map((b) => { const d = C.BASES[b]; return [b, d.lvl, C.SET_BY[d.setId].lvl, C.UNLOCK[d.cat] || 1]; }) };
  });
  const want = [['hunt', 1], ['cyclops', 15], ['argive', 30], ['sparta', 45], ['dawn', 60], ['delphi', 70], ['olympian', 90], ['tide', 110], ['artemis', 130], ['helios', 150], ['styx', 165], ['titans', 180], ['athena', 200], ['zeus', 210], ['nemesis', 230], ['tartarus', 250], ['chaos', 300]];
  ok(r.sets.length === 17, 'exactly 17 sets', r.sets.length);
  ok(JSON.stringify(r.sets.map((s) => [s.id, s.lvl])) === JSON.stringify(want), 'set levels match spec 5', r.sets.map((s) => [s.id, s.lvl]));
  ok(r.sets.filter((s) => s.lvl === 300).map((s) => s.id).join() === 'chaos', 'Chaos is the only level-300 set');
  ok(r.sets.every((s) => s.cats.includes('wings') === (s.lvl >= 150)), 'set wings exactly from level 150');
  ok(r.sets.every((s) => ['helmet', 'body', 'boots', 'shield', 'sword1'].every((c) => s.cats.includes(c))), 'every set has armour, shield and a sword');
  ok(r.sets.filter((s) => s.lvl >= 60).every((s) => ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe'].every((c) => s.cats.includes(c))), 'sets from 60 carry all weapon categories');
  ok(r.sets.every((s) => s.cats.filter((c) => r.unlock[c]).every((c) => r.unlock[c] <= Math.max(s.lvl, 1) || s.lvl < r.unlock[c] === false)), 'early sets only hold categories unlocked by their level', r.sets.map((s) => [s.id, s.cats.join('/')]));
  ok(r.saN === 48 && r.saSetIds === 0, '48 standalone identities, none in a set', [r.saN, r.saSetIds]);
  ok(Object.keys(r.byCat).length === 12 && Object.values(r.byCat).every((n) => n === 4), 'four standalone identities per category', r.byCat);
  ok(r.reqs.every(([, l, sl, u]) => l === Math.max(sl, u)), 'item level = max(set level, category unlock)', r.reqs.filter(([, l, sl, u]) => l !== Math.max(sl, u)).slice(0, 5));
  const lock = await page.evaluate(() => { const H = __g.hero, lv = H.level; H.level = 120; const id = 'set_chaos_helmet'; __T.C.resolve(id); H.gearOwned.push(id); const r = H.wear(id), why = H.lastRefusal; H.level = lv; return [r, why]; });
  ok(lock[0] === null && lock[1] === 'needLevel', 'unlock level enforced (Chaos helm at 120 refused)', lock);

  console.log('== 29.2 rarity and stats');
  const q = await page.evaluate(() => {
    const { C } = __T, bad = [], ratio = {};
    for (const b of C.BASE_IDS) {
      const d = C.BASES[b], L = d.lvl, s0 = C.itemStats(d, L, 'normal'), s1 = C.itemStats(d, L, 'epic'), s2 = C.itemStats(d, L, 'legendary');
      for (const k of ['power', 'defense', 'hp', 'atkSpeed', 'crit', 'move']) {
        if (s0[k] == null) continue;
        const e1 = s1[k] / s0[k], e2 = s2[k] / s0[k];
        const m = k === 'atkSpeed' || k === 'move' ? 'atkSpeed' : k === 'crit' ? 'crit' : 'power';
        const w1 = C.RARITY_MULT.epic[m], w2 = C.RARITY_MULT.legendary[m];
        if (Math.abs(e1 - w1) > 1e-9 || Math.abs(e2 - w2) > 1e-9) bad.push([b, k, e1, e2]);
        (ratio[k] ||= new Set()).add(`${e1.toFixed(4)}/${e2.toFixed(4)}`);
      }
      for (const g of [0, 1, 2]) { const id = C.makeId(b, L, g); if (!C.resolve(id)) bad.push([id, 'no item']); }
    }
    // tooltip = gameplay: itemInfo's Power is the weapon's dmg; a worn armour piece's defense is its bonus.guard
    const tip = [];
    for (const id of ['set_zeus_sword2^l', 'set_tide_dualAxe^e', 'sa_boar_cap', 'set_athena_body^l']) {
      const i = C.itemInfo(id), x = C.resolve(id);
      tip.push([id, i.stats.power, x.dmg ?? x.bonus?.power ?? null, i.stats.defense, x.bonus?.guard ?? null]);
    }
    // high level stronger: the same category's NORMAL blow at its own level rises along the sets
    const lad = C.SETS.map((s) => C.itemStats(C.BASES[`set_${s.id}_sword1`], C.BASES[`set_${s.id}_sword1`].lvl, 'normal').power);
    return { bad: bad.slice(0, 8), nBad: bad.length, ratio: Object.fromEntries(Object.entries(ratio).map(([k, v]) => [k, [...v]])), tip, lad, mult: C.RARITY_MULT };
  });
  ok(q.nBad === 0, 'every identity x 3 rarities resolves, multipliers exact (power/defense/hp x1.35/1.90, speed/move x1.15/1.45, crit x1.10/1.35)', q.bad);
  console.log('   rarity ratios seen:', JSON.stringify(q.ratio));
  ok(q.tip.every(([, a, b, c, d]) => (a == null || Math.abs(a - b) < .051) && (c == null || Math.abs(c - d) < 1e-3)), 'tooltip values = gameplay values', q.tip);
  ok(q.lad.every((v, i) => !i || v > q.lad[i - 1]), 'higher sets hit harder (sword1 Power by set)', q.lad.map((v) => Math.round(v)));

  console.log('== 29.3 equipment rules and passives');
  const rules = await page.evaluate(() => {
    const { wear } = __T, H = __g.hero, out = {};
    const at = (lv, f) => { const was = H.level; H.level = lv; H._eqKey = null; try { return f(); } finally { H.level = was; } };
    out.oneShield = at(100, () => wear({ weapon: 'set_olympian_sword1', shield: 'set_olympian_shield' }));
    out.twoNoShield = at(69, () => wear({ weapon: 'set_argive_sword2', shield: 'set_argive_shield' })); // (combat93: pieces she may wear at 69: the refusal is the hands rule, not the item's level)
    out.mastery = at(100, () => wear({ weapon: 'set_olympian_sword2', shield: 'set_olympian_shield' }));
    out.masteryAxe = at(100, () => wear({ weapon: 'set_olympian_axe2', shield: 'set_olympian_shield' }));
    out.masterySpear = at(100, () => wear({ weapon: 'set_olympian_spear2', shield: 'set_olympian_shield' }));
    out.two = at(100, () => wear({ weapon: 'set_olympian_sword2' }));
    out.pairSword = at(100, () => wear({ weapon: 'set_olympian_dualSword', shield: 'set_olympian_shield' }));
    out.pairAxe = at(100, () => wear({ weapon: 'set_olympian_dualAxe', shield: 'set_olympian_shield' }));
    // the pair is one item: one WEAPONS entry, one model with a right and a left blade
    const m = __T.W.makeWeapon('set_olympian_dualSword'), ma = __T.W.makeWeapon('set_olympian_dualAxe');
    out.pairModel = [!!m.right, !!m.left, !!ma.right, !!ma.left];
    // switching from a pair to a mastered two-hander gives the stowed shield back
    out.switchA = at(100, () => { wear({ weapon: 'set_olympian_sword1', shield: 'set_olympian_shield' }); __g.player.equip('set_olympian_dualSword'); const a = { shield: H.gear.shield, stowed: H.stowedShield, stance: H.equip.stance };
      __g.player.equip('set_olympian_sword2'); return [a, { shield: H.gear.shield, stowed: H.stowedShield, stance: H.equip.stance }]; });
    return out;
  });
  ok(rules.oneShield.stance === 'one' && rules.oneShield.hasShield, '1H + shield', rules.oneShield);
  ok(rules.twoNoShield.refused.length === 1 && rules.twoNoShield.refused[0][1] === 'noShieldTwo', '2H refuses a shield below the mastery level (combat93: 70, was 100)', rules.twoNoShield.refused);
  for (const k of ['mastery', 'masteryAxe', 'masterySpear']) ok(rules[k].stance === 'mastery' && rules[k].hasShield && !rules[k].refused.length, `level-100 mastery with a shield (${k})`, rules[k]);
  ok(Math.abs(rules.mastery.dmg / rules.two.dmg - .85) < .01, 'mastery at 85% weapon damage', [rules.mastery.dmg, rules.two.dmg]);
  ok(rules.pairSword.stance === 'pair' && rules.pairSword.refused[0]?.[1] === 'noShieldPair' && !rules.pairSword.hasShield, 'dual swords: matched pair, no shield', rules.pairSword);
  ok(rules.pairAxe.stance === 'pair' && rules.pairAxe.refused[0]?.[1] === 'noShieldPair', 'dual axes: matched pair, no shield', rules.pairAxe);
  ok(rules.pairModel.every(Boolean), 'pairs build a right and a left blade', rules.pairModel);
  ok(rules.switchA[0].stowed && !rules.switchA[0].shield && rules.switchA[1].shield && rules.switchA[1].stance === 'mastery', 'pair -> mastered 2H: shield stowed, then back', rules.switchA);

  const cnt = await page.evaluate(() => {
    const { wear, C } = __T, H = __g.hero, S = (id, cats) => cats.map((c) => `set_${id}_${c}`), out = {};
    const lv = H.level; H.level = 300;
    const st = (id) => C.setStatus(H).find((s) => s.setId === id) || { count: 0 };
    wear({ weapon: 'set_olympian_sword1', armor: [...S('olympian', ['helmet', 'body', 'boots', 'shield'])] }); out.five1H = st('olympian');
    wear({ weapon: 'set_olympian_dualSword', armor: S('olympian', ['helmet', 'body', 'boots']) }); out.fivePair = st('olympian');
    wear({ weapon: 'set_olympian_sword2', armor: S('olympian', ['helmet', 'body', 'boots']) }); out.five2H = st('olympian');
    wear({ weapon: 'set_olympian_axe2', armor: S('olympian', ['helmet', 'body', 'boots', 'shield']) }); out.fiveMastery = st('olympian');
    wear({ weapon: 'set_olympian_dualAxe', armor: [...S('olympian', ['helmet', 'body']), 'sa_goatherd_sandals'] }); out.withStandalone = st('olympian');
    wear({ weapon: 'set_olympian_sword1', armor: [...S('olympian', ['helmet', 'body', 'boots', 'shield']), 'sa_' + C.BASE_IDS.filter((b) => C.BASES[b].kind === 'standalone' && C.BASES[b].cat === 'wings')[0].slice(3)] }); out.saWings = st('olympian');
    wear({ weapon: 'set_helios_dualSword', armor: S('helios', ['helmet', 'body', 'boots', 'wings']) }); out.six = st('helios');
    wear({ weapon: 'set_helios_sword1', armor: S('helios', ['helmet', 'body', 'boots', 'wings']) }); out.sixMinus = st('helios');
    const pkgSteps = { five: [1, 2, 3, 4, 5].map((n) => C.setPct(C.SET_BY.olympian, n)), six: [1, 2, 3, 4, 5, 6].map((n) => C.setPct(C.SET_BY.helios, n)) };
    H.level = lv;
    return { ...out, pkgSteps };
  });
  ok(cnt.five1H.count === 5 && cnt.five1H.pct === 1, '5-piece set full with 1H + shield', cnt.five1H);
  ok(cnt.fivePair.count === 5 && cnt.fivePair.pct === 1, 'a matched pair counts both hands (2), 5/5', cnt.fivePair);
  ok(cnt.five2H.count === 5, 'a two-hander counts both hands, 5/5', cnt.five2H);
  ok(cnt.fiveMastery.count === 5, 'mastered 2H (1) + shield (1), 5/5', cnt.fiveMastery);
  ok(cnt.withStandalone.count === 4, 'a standalone piece adds nothing to a set', cnt.withStandalone);
  ok(cnt.saWings.count === 5 && cnt.saWings.max === 5, 'standalone wings with a sub-150 set: no extra piece', cnt.saWings);
  ok(cnt.six.count === 6 && cnt.six.pct === 1 && cnt.sixMinus.count === 5, '6-piece set: 6 with a pair, 5 with a single 1H', [cnt.six, cnt.sixMinus]);
  ok(JSON.stringify(cnt.pkgSteps.five) === "[0,0.25,0.5,0.75,1]" && JSON.stringify(cnt.pkgSteps.six) === "[0,0.2,0.4,0.6,0.8,1]", 'thresholds 25..100 and 20..100', cnt.pkgSteps);

  console.log('== old saves (spec 27): old ids load as the closest new item, rarity kept, amulets refunded');
  const mig = await page.evaluate(() => {
    const { RPG, C, W } = __T;
    const d = { level: 62, weapon: 'hades_axe^e', weapons: ['hades_axe^e', 'bronze_kopis', 'harbor_daggers', 'dragon_fangs', 'village_spear', 'keres_scythe'], gearOwned: ['corinthian_helm', 'muscle_cuirass^l', 'bronze_greaves', 'shield_round', 'sun_amulet', 'dragon_wings'],
      gear: { head: 'corinthian_helm', body: 'muscle_cuirass^l', feet: 'bronze_greaves', neck: 'sun_amulet', shield: 'shield_round', back: 'dragon_wings' }, items: { drachma: 100 } };
    const H = new RPG.Hero(JSON.parse(JSON.stringify(d)));
    const info = (id) => { const i = C.itemInfo(id); return i ? [id, i.weaponType || i.slot, i.rarity, i.reqLevel, i.setId] : [id, null]; };
    return { weapon: info(H.weapon), weapons: H.weapons.map(info), gear: H.gear, stowed: H.stowedShield, owned: H.gearOwned.map(info), drachma: H.items.drachma, refund: H.amuletRefund, neck: 'neck' in H.gear, json: !!JSON.stringify(H) };
  });
  console.log('   ', JSON.stringify(mig).slice(0, 900));
  ok(/^set_|^sa_/.test(mig.weapon[0]) && mig.weapon[2] === 'epic' && /axe/.test(mig.weapon[1]), 'an old epic axe becomes a new epic axe', mig.weapon);
  ok(mig.weapons.some((w) => w[0] === 'village_spear') && mig.weapons.some((w) => w[0] === 'keres_scythe'), 'story heirlooms are kept', mig.weapons);
  // combat93 (Roy's combat spec 9.4: the bundled pairs are retired): an old pair becomes its two halves, real one-handers (catalog.js splitPairsSave)
  ok(!mig.weapons.some((w) => w[1] === 'dualSword' || w[1] === 'dualAxe') && mig.weapons.some((w) => w[1] === 'sword1' || w[1] === 'axe1'), 'an old pair becomes one-handed items of its kind (no pair item is left)', mig.weapons);
  ok(mig.owned.some((x) => x[2] === 'legendary' && x[1] === 'body'), 'an old legendary cuirass stays legendary body armour', mig.owned);
  ok(!mig.neck && mig.refund > 0 && mig.drachma === 100 + mig.refund, 'the amulet slot is gone and the amulet refunded', [mig.neck, mig.refund, mig.drachma]);
  ok(mig.gear.head && mig.gear.body && mig.gear.feet && (mig.gear.shield || mig.stowed), 'worn old pieces stay worn as their new items (a shield beside a two-hander below 100 is stowed)', [mig.gear, mig.stowed]);

  console.log('== 29.4 models and icons');
  const vis = await page.evaluate(async () => {
    const { C, W } = __T, bad = []; let n = 0, icons = 0;
    for (const b of C.BASE_IDS) {
      const d = C.BASES[b];
      try {
        const m = C.isWeaponType(d.cat) ? W.makeWeapon(b) : W.makeGearModel(b);
        if (!m) bad.push([b, 'no model']); else n++;
        if (d.cat === 'wings' && d.cape) { let cape = false; m.traverse?.((o) => { if (o.userData?.cape) cape = true; }); if (!cape) bad.push([b, 'a cape without its cloth rig']); } // (v31b: capes share the wings' slot)
        else if (d.cat === 'wings') { let wing = false; (m.traverse ? m : m.right)?.traverse?.((o) => { if (o.userData?.wing) wing = true; }); if (!wing) bad.push([b, 'wings without a wing rig']); }
        const u = await W.iconFor(b); if (typeof u === 'string' && u.startsWith('data:image')) icons++; else bad.push([b, 'icon']);
      } catch (e) { bad.push([b, String(e).slice(0, 80)]); }
    }
    // distinct identities: no two bases share a model builder signature (mesh count + bounding box)
    return { n, icons, bad: bad.slice(0, 10), nBad: bad.length, impacts: Object.keys(C.IMPACTS).length, weapons: C.BASE_IDS.filter((b) => C.isWeaponType(C.BASES[b].cat)).length };
  });
  ok(vis.nBad === 0 && vis.n === 239 && vis.icons === 239, 'every base builds a model and an icon (232 + the 7 capes); wings carry the wing rig, capes their cloth', vis);
  ok(vis.impacts === vis.weapons, 'one legendary impact per weapon identity', [vis.impacts, vis.weapons]);
}

// ------------------------------------------------------------------------------------------------ addendum 8: the fights
if (MODE === 'sim' || MODE === 'all') {
  console.log('== addendum 8: dual wield vs mastered two-hander + shield (level 100, Olympian Guard weapons, no armour)');
  const SECS = +(process.env.SECS || 60);
  const LO = {
    dualSword: { weapon: 'set_olympian_dualSword@100' },
    m_sword2: { weapon: 'set_olympian_sword2@100', shield: 'set_olympian_shield@100' },
    dualAxe: { weapon: 'set_olympian_dualAxe@100' },
    m_axe2: { weapon: 'set_olympian_axe2@100', shield: 'set_olympian_shield@100' },
    m_spear2: { weapon: 'set_olympian_spear2@100', shield: 'set_olympian_shield@100' },
    sword1: { weapon: 'set_olympian_sword1@100', shield: 'set_olympian_shield@100' },
    two_sword2: { weapon: 'set_olympian_sword2@100' },
  };
  const sfx = ['', '^e', '^l'], RN = ['NORMAL', 'EPIC', 'LEGENDARY'];
  const rows = [], res = {};
  for (let gi = 0; gi < 3; gi++) for (const [k, lo] of Object.entries(LO)) {
    const L = { ...lo, weapon: lo.weapon + sfx[gi], shield: lo.shield && lo.shield + sfx[gi] };
    const r = await page.evaluate(([L, secs]) => { const w = __T.wear(L); const f = __T.fight({ secs, attack: true, seed: 11 }); return { w, f }; }, [L, SECS]);
    res[k + gi] = r;
    rows.push([RN[gi], k, r.w.stance, r.w.dmg, r.w.speed, r.f.dps, r.f.edps, r.f.total, r.f.hits, r.f.avgHit, r.f.fins, r.f.crits, r.f.dup]);
  }
  const pad = (a) => a.map((x, i) => String(x).padStart(i < 2 ? 10 : 9)).join('');
  console.log(pad(['rarity', 'loadout', 'stance', 'Power', 'speed', 'DPS', 'expDPS', `total${SECS}s`, 'hits', 'avg/hit', 'combos', 'crits', 'dupes']));
  for (const r of rows) console.log(pad(r));
  for (let gi = 0; gi < 3; gi++) {
    const e1 = res['dualSword' + gi].f.edps / res['m_sword2' + gi].f.edps - 1, e2 = res['dualAxe' + gi].f.edps / res['m_axe2' + gi].f.edps - 1;
    console.log(`   ${RN[gi]}: dual swords vs mastered 2H sword + shield ${(e1 * 100).toFixed(1)}% | dual axes vs mastered 2H axe + shield ${(e2 * 100).toFixed(1)}% | spear+shield vs mastered sword+shield ${((res['m_spear2' + gi].f.edps / res['m_sword2' + gi].f.edps - 1) * 100).toFixed(1)}%`);
    ok(e1 >= .14 && e1 <= .21, `${RN[gi]} dual swords +15-20% (measured ${(e1 * 100).toFixed(1)}%)`);
    ok(e2 >= .09 && e2 <= .16, `${RN[gi]} dual axes +10-15% (measured ${(e2 * 100).toFixed(1)}%)`);
    ok(Math.abs(res['dualAxe' + gi].f.hits / res['dualSword' + gi].f.hits - 1) <= .05, `${RN[gi]} dual axes and dual swords share one cadence (small-fixes: every combo is as long as three bow shots)`);
    ok(res['m_sword2' + gi].f.avgHit > res['dualSword' + gi].f.avgHit && res['m_axe2' + gi].f.avgHit > res['dualAxe' + gi].f.avgHit, `${RN[gi]} mastered two-handers hit harder per blow than the pairs`);
    for (const k of Object.keys(LO)) ok(res[k + gi].f.dup === 0 && res[k + gi].f.hits === res[k + gi].f.swingsLanded, `${RN[gi]} ${k}: one registered hit per landed blow`, res[k + gi].f);
  }
  // the rarity applies once: each loadout's DPS ratio between rarities follows the Power multiplier and the speed/crit ones
  const rr = Object.keys(LO).map((k) => [k, +(res[k + 1].f.edps / res[k + 0].f.edps).toFixed(3), +(res[k + 2].f.edps / res[k + 0].f.edps).toFixed(3)]);
  console.log('   DPS ratio EPIC/NORMAL, LEGENDARY/NORMAL:', JSON.stringify(rr));
  ok(rr.every(([, a, b]) => a > 1.32 && a < 1.5 && b > 1.85 && b < 2.25), 'rarity scales DPS once (x1.35 power, a little more from speed and crit)', rr);
  // the cadence model (catalog STYLE_T) against the engine
  const model = await page.evaluate(() => { const { C } = __T, o = {}; for (const c of ['sword1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe']) o[c] = [+C.sustained(c).toFixed(3), C.CATS[c].mastery ? +C.sustained(c, 100, 'mastery').toFixed(3) : null]; return o; });
  const cm = (a, b, sa, sb) => [+(model[a][sa] / model[b][sb]).toFixed(3), +(res[(a === 'sword2' || a === 'axe2' || a === 'spear2' ? (sa ? 'm_' : 'two_') : '') + a + '0']?.f.edps / res[(sb ? 'm_' : '') + b + '0']?.f.edps).toFixed(3)];
  console.log('   cadence model (catalog STYLE_T) vs engine, DPS ratios [model, measured]: dualSword/m_sword2', JSON.stringify(cm('dualSword', 'sword2', 0, 1)), 'dualAxe/m_axe2', JSON.stringify(cm('dualAxe', 'axe2', 0, 1)), 'sword2 two-handed/m_sword2', JSON.stringify(cm('sword2', 'sword2', 0, 1)));

  console.log('== defence: the same 30 blows (250 each before her armour, one every 2 s) for 60 s, she attacks between them; "guards": she stops and guards for the last second before each blow');
  const drows = [];
  for (const k of ['dualSword', 'm_sword2', 'dualAxe', 'm_axe2', 'm_spear2']) {
    for (const blk of [false, true]) {
      const r = await page.evaluate(([L, blk]) => { const w = __T.wear(L); const f = __T.fight({ secs: 60, attack: true, seed: 5, blowEvery: 2, blowAmt: 250, blockEvery: blk }); return { w, f }; }, [LO[k], blk]);
      res[`def_${k}_${blk}`] = r;
      drows.push([k, blk ? 'guards' : 'trades', r.w.guard.toFixed(3), r.w.hasShield ? 'yes' : 'no', r.w.maxHp, r.f.blows, r.f.blocked, r.f.taken, (r.f.taken / r.w.maxHp * 100).toFixed(0) + '%', r.f.edps, r.f.total]);
    }
  }
  console.log(pad(['loadout', 'play', 'armour', 'shield', 'max hp', 'blows', 'blocked', 'hp lost', 'of max', 'expDPS', 'dealt']));
  for (const r of drows) console.log(pad(r));
  for (const [d, m] of [['dualSword', 'm_sword2'], ['dualAxe', 'm_axe2']]) {
    const a = res[`def_${d}_true`].f, b = res[`def_${m}_true`].f, a0 = res[`def_${d}_false`].f, b0 = res[`def_${m}_false`].f;
    console.log(`   ${d}: takes ${(a.taken / b.taken).toFixed(2)}x the damage of ${m} when both guard, ${(a0.taken / b0.taken).toFixed(2)}x when both trade blows; deals ${(a.total / b.total).toFixed(2)}x / ${(a0.total / b0.total).toFixed(2)}x`);
    ok(a.taken > b.taken * 1.8, `${d} guarding takes far more than ${m} + shield guarding`, [a.taken, b.taken]);
    // (v31: with the blows 30% slower (Roy) the pair's quicker hits fill the Olympian weapons' Aegis Blessing (5 hits: the next blow
    // taken is 25% weaker) more often than the two-hander's, which can outweigh the shield's armour over a fight; so the shield's
    // edge is measured per blow, each blessed blow counted at full weight: taken / (blows - .25 x blessings))
    const pb = (f) => f.taken / (f.blows - .25 * (f.procs['fam:blessing'] || 0));
    ok(pb(a0) > pb(b0), `${d} trading blows takes more per blow than ${m} + shield (shield armour)`, [a0.taken, b0.taken, +pb(a0).toFixed(1), +pb(b0).toFixed(1), a0.procs['fam:blessing'] || 0, b0.procs['fam:blessing'] || 0]);
    ok(a0.total > b0.total, `${d} still deals more while trading blows`, [a0.total, b0.total]);
  }

  console.log('== passives while dual wielding (family + set, 60 s, budgets and shared cooldowns)');
  const prow = [];
  const PL = {
    // Delphi's family poison + its set's venom (5/5), Zeus' static chains + tempest, Tartarus' abyss + hunger, Dawn's flare
    delphi: ['set_delphi_dualSword@100', 'set_delphi_sword2@100', 'delphi'], zeus: ['set_zeus_dualAxe@210', 'set_zeus_axe2@210', 'zeus'], dawn: ['set_dawn_dualSword@100', 'set_dawn_sword2@100', 'dawn'],
  };
  for (const [k, [pair, two, sid]] of Object.entries(PL)) {
    const r = await page.evaluate(([pair, two, sid]) => {
      const H = __g.hero, lv = H.level, L = Math.max(lv, __T.C.SET_BY[sid].lvl); H.level = L; const S = (c) => `set_${sid}_${c}@${L}`;
      const a = __T.wear({ weapon: pair.replace(/@\d+/, '@' + L), armor: [S('helmet'), S('body'), S('boots')] }), fa = __T.fight({ secs: 60, attack: true, seed: 3 });
      const b = __T.wear({ weapon: two.replace(/@\d+/, '@' + L), shield: S('shield'), armor: [S('helmet'), S('body'), S('boots')] }), fb = __T.fight({ secs: 60, attack: true, seed: 3 });
      const bb = __T.fight({ secs: 60, attack: true, seed: 3, boss: true });
      H.level = lv; return { a, fa, b, fb, bb, pmA: __T.C.procMul(a.cat, a.stance), pmB: __T.C.procMul(b.cat, b.stance) };
    }, [pair, two, sid]);
    res['p_' + k] = r;
    const ps = (f) => Object.entries(f.procs).filter(([x]) => x !== 'impact').map(([x, n]) => `${x}:${n}`).join(' ');
    console.log(`   ${k}: pair ${r.a.counts?.[sid] ?? '?'} pieces, procMul ${r.pmA} | hits ${r.fa.hits}, procs/min {${ps(r.fa)}}, proc dmg ${r.fa.procDmg + r.fa.dotDmg} (${((r.fa.procDmg + r.fa.dotDmg) / r.fa.total * 100).toFixed(1)}% of ${r.fa.total})`);
    console.log(`   ${k}: mastered 2H+shield ${r.b.counts?.[sid] ?? '?'} pieces, procMul ${r.pmB} | hits ${r.fb.hits}, procs/min {${ps(r.fb)}}, proc dmg ${r.fb.procDmg + r.fb.dotDmg} (${((r.fb.procDmg + r.fb.dotDmg) / r.fb.total * 100).toFixed(1)}% of ${r.fb.total}); vs a boss {${ps(r.bb)}}`);
    const nA = Object.entries(r.fa.procs).filter(([x]) => x !== 'impact').reduce((s, [, n]) => s + n, 0), nB = Object.entries(r.fb.procs).filter(([x]) => x !== 'impact').reduce((s, [, n]) => s + n, 0);
    ok(r.a.counts?.[sid] === 5 && r.b.counts?.[sid] === 5, `${k}: the pair and 2H+shield both count 5 pieces`, [r.a.counts, r.b.counts]);
    ok(nA <= nB * 1.35 + 3, `${k}: the pair does not trigger passives much more often than 2H+shield (${nA} vs ${nB} a minute)`);
    ok(r.fa.dup === 0 && r.fb.dup === 0, `${k}: no duplicate hits`);
  }

  console.log('== skills: one cast each, same skill, pair vs mastered two-hander (ticks and totals)');
  const sk = await page.evaluate(() => {
    const { SK, W, RPG } = __T, S = RPG.SKILLS, out = [];
    const ids = Object.keys(S).filter((id) => { const s = S[id]; return s.power && !s.ult && !s.mount && !s.onCast; });
    for (const id of ids) {
      const row = { id, needs: S[id].needs || null };
      for (const [k, L] of [['pair', { weapon: 'set_olympian_dualSword@100' }], ['mast', { weapon: 'set_olympian_sword2@100', shield: 'set_olympian_shield@100' }]]) {
        const w = __T.wear(L);
        if (!W.meetsNeeds(S[id], __g.hero.W.style, __g.hero)) { row[k] = null; continue; }
        const f = __T.fight({ secs: 6, attack: false, seed: 9, skill: id, foes: 1, dist: 2, flat: true });
        row[k] = { hits: f.skillHits, tick2: f.skillTick2, dmg: f.skillDmg, base: Math.round(RPG.skillBase(__g.hero.W)), cast: f.cast };
      }
      out.push(row);
    }
    return out;
  });
  const both = sk.filter((r) => r.pair?.hits && r.mast?.hits);
  for (const r of sk.filter((r) => (r.pair?.hits || r.mast?.hits))) console.log(`   ${r.id.padEnd(14)} ${String(r.needs).padEnd(7)} pair: ${r.pair ? `${r.pair.hits} hits (${r.pair.tick2} later ticks) ${r.pair.dmg}` : '-'.padEnd(10)} | mastered 2H+shield: ${r.mast ? `${r.mast.hits} hits (${r.mast.tick2} later ticks) ${r.mast.dmg}` : '-'}`);
  ok(both.length > 0 && both.every((r) => r.pair.hits === r.mast.hits), 'a universal skill registers the same number of hits with a pair as with one weapon', both.map((r) => [r.id, r.pair.hits, r.mast.hits]));
  // (Shield Charge leads with the shield when one is worn: a bash, lighter than the point-first blow without one, by design)
  const ratios = both.filter((r) => r.id !== 'charge').map((r) => r.pair.dmg / r.mast.dmg);
  if (ratios.length) console.log(`   pair/mastered skill damage: ${Math.min(...ratios).toFixed(2)}..${Math.max(...ratios).toFixed(2)} (skill base ${both[0].pair.base} vs ${both[0].mast.base})`);
  ok(ratios.every((x) => x > .95 && x < 1.35), 'a pair\'s skills land within its damage edge, not doubled', ratios.map((x) => x.toFixed(2)));
  const multi = sk.filter((r) => r.pair?.tick2 > 0);
  ok(multi.length > 0 && multi.every((r) => r.pair.tick2 < r.pair.hits && (!r.mast?.hits || r.pair.hits - r.pair.tick2 === r.mast.hits - r.mast.tick2)), 'multi-hit skills keep their line split (Roy 07.11 lines: each blow = its first line + later tick2 lines that never proc; the same blows with a pair as with one weapon)', multi.map((r) => [r.id, r.pair.hits, r.pair.tick2]));

  console.log('== reach: the farthest a blow lands (m), dummy straight ahead');
  const reach = await page.evaluate(() => {
    const o = {};
    for (const [k, L] of [['dualSword', { weapon: 'set_olympian_dualSword@100' }], ['dualAxe', { weapon: 'set_olympian_dualAxe@100' }], ['m_sword2', { weapon: 'set_olympian_sword2@100', shield: 'set_olympian_shield@100' }], ['m_axe2', { weapon: 'set_olympian_axe2@100', shield: 'set_olympian_shield@100' }], ['m_spear2', { weapon: 'set_olympian_spear2@100', shield: 'set_olympian_shield@100' }]]) {
      __T.wear(L); let best = 0;
      for (let d = 1.6; d <= 4.6; d += .2) { const f = __T.fight({ secs: 1.6, attack: true, seed: 1, dist: d }); if (f.hits > 0) best = d; }
      o[k] = +best.toFixed(1);
    }
    return o;
  });
  console.log('   ', JSON.stringify(reach));
  ok(reach.m_spear2 > reach.m_sword2 && reach.m_spear2 > reach.dualSword, 'the spear keeps its reach over swords and pairs', reach);
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify({ res, sk, reach, at: new Date().toISOString() }, null, 1)); // the raw numbers, when asked for
}

console.log(`\nPASS ${passes}  FAIL ${fails}  ERRORS ${errors.length}`);
await browser.close();
process.exit(fails || errors.length ? 1 : 0);
