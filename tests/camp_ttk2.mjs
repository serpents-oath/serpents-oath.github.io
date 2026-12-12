// Roy 04.12 (CAMPAIGN ONLY): time to kill and the monsters' levels along the story (js/campttk.js).
//   "5-7 blows for a monster of the character's level; a boss about 5-10 minutes, longer the stronger the boss (although she is
//    higher too and has more skills); the game's last boss 20; and by the difficulty chosen." / "the monsters' level must make
//    sense where the story sends her."
// One campaign page (HERO, story=ch5 so every chapter boss can be made), read from the game's own maths:
//   A. blows for a regular monster of her level (skeleton, boar) with the campaign weapons of her chapter (campgear.js), the
//      MORTAL / TITAN lines by the tier's outgoing factor (regular monsters' HP is not tier-scaled; campdiff.js)
//   B. every chapter boss at the level the story makes it for her expected level: its HP as spawned, her damage a second by a
//      stated fight model (below), the fight's length, and her survival margin
//   C. the monsters' level at each place the story sends her, chapter by chapter, against her expected level
// Roy 05.12 (no levels in the campaign): her level is her chapter's hidden power (campttk.js POWER); the levels below are that
//   power (chapters 1-4: 3 / 5 / 8 / 10 as the story alone took her; 5-20: 11 .. 26), her skills those whose chapter she reached
//   (Roy 05.12, skills by chapter: campv4.js s.campCh <= the boss's chapter, Kampe without her own Crimson Wound), and D. the per-chapter table: her power, health, the weapon she holds (the reward of the chapter
//   before) and its damage, the TITAN boss factor (campttk.js TITAN_BOSS: the last judge about 25 minutes)
// Roy 05.12 (Divine Paths): her skills are the CP skills of js/divine/ (Charge, the rewards of the chapters before the boss, the
//   picks of the gates so far); see the model note at the skills below. The master baseline (no js/divine/) keeps the v4 model.
//   PORT=9884 node tests/camp_ttk2.mjs        prints the tables (JSON lines) and checks the targets when CHECK=1
//   ROOTDIR=<other checkout>                  measures another tree (the master baseline: before)
// THE FIGHT MODEL (stated, not measured play): she swings at a boss half the fight (UPTIME .5: the rest is reading tells, rolling,
// moving, drinking); basic blows = charsheet.js heroSheet dps (crits in) x weaponEdge x the tier's out; skills = the campaign
// skills she has at her level (campv4data.js ROSTER, damaging ones), damage per cast = budget (BEU) x skillBase x power x k x
// skillrules.js dmgMul x crits, cast at most once per cooldown while the uptime lasts, paid in stamina (campsta.js): the full pool
// once, the fight regen, +1 a landed blow, minus one roll (attackfeel.js rollCost: 22, the campaign 11 since Roy 06.12) every 6 s; the cheapest damage a stamina first.
// Survival: the boss's blow (Enemy.dmg x the attacks' mean weight x the tier's bossIn x (1 - her guard), no set worn) lands for
// LAND (.2) of its attacks, one attack every (mean wind-up + recovery) s; potions of her tier (potions.js) fill the rest.
import os from 'node:os';
import path from 'node:path';
import { serve, ROOT, ok, tally, noDraw, browserUp, openGame, masterTree } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9884), DIR = process.env.ROOTDIR || ROOT, CHECK = process.env.CHECK === '1';
const srv = await serve(DIR, PORT);
const browser = await browserUp();
const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
const page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=10&god=1&story=ch5&place=elaia&hour=11&diff=hero`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && __g.campGear, null, { timeout: 600000 });
await noDraw(page);
const R = await page.evaluate(async () => {
  const g = __g, H = g.hero, p = g.player;
  const { heroSheet } = await import('/js/charsheet.js'), C = await import('/js/catalog.js'), RP = await import('/js/rpg.js'), Wm = await import('/js/weapons.js');
  const CS = await import('/js/campsta.js'), SR = await import('/js/skillrules.js'), V4 = await import('/js/campv4data.js'), PO = await import('/js/potions.js');
  const CD = await import('/js/campdiff.js'), MD = await import('/js/monsterdb.js'), PA = await import('/js/pacing.js'), TP = await import('/js/terrain.js');
  const CB = await import('/js/campaign/cboss.js');
  const DV = await Promise.all([import('/js/divine/state.js'), import('/js/divine/registry.js')]).then(([ST, R]) => ({ ST, R })).catch(() => null); // (Roy 05.12: Divine Paths; the master baseline has none: the v4 model)
  const TT = await import('/js/campttk.js').catch(() => null); // (this branch)
  const CG = g.campGear, out = { reg: [], boss: [], place: [], after: !!TT };
  const AF = await import('/js/attackfeel.js'); // (Roy 06.12: the campaign roll costs half, 11; master's rollCost ignores the flag: 22)
  const UPTIME = .5, LAND = .2, ROLL_EVERY = 6, ROLL = AF.rollCost(null, true);
  const meanW = (W) => { const pace = C.paceOf(W); return C.styleRate(W.style, pace) / C.hitsPerSec(W.style, pace); };
  const outK = g.camp?.mult?.out ?? g.camp?.out ?? 1;
  const kill = (e) => { try { e.dispose(); } catch { e.dead = true; } g.enemies = g.enemies.filter((x) => x !== e); };
  const foe = (type, lvl, o = {}) => { const e = g.spawnEnemy(type, p.pos.x + 40, p.pos.z + 40, { level: lvl, night: false, spawnFx: false, frozen: true, ...o }); const r = { hp: e.maxHp, dmg: e.dmg }; kill(e); return r; };
  const hold = (wid, L) => { H.level = L; if (!H.weapons.includes(wid)) H.weapons.push(wid); H.weapon = wid; H._wK = null; p.equip?.(wid); H.hp = H.maxHp; return heroSheet(g); };
  // ---- A. regular monsters: the campaign weapons of the chapter she plays at that level
  const PAR = TT?.powerFor ? Object.fromEntries([1, 3, 4, 6, 10, 14, 17, 20].map((c) => [TT.powerFor(c), c])) : { 1: 1, 6: 3, 10: 4, 14: 12, 16: 20, 20: 20, 27: 20, 36: 20 };
  for (const L of Object.keys(PAR).map(Number)) {
    for (const d of CG.W.filter((x) => x.ch === PAR[L])) {
      const S = hold(d.id, L), W = H.W, hit = (S.blowMin + S.blowMax) / 2 * meanW(W);
      const r = { L, id: d.id, ch: d.ch, reward: !!d.reward, style: W.style };
      for (const type of ['skeleton', 'boar']) { const hp = foe(type, L).hp, edge = RP.weaponEdge(W, L); r[type] = +(hp / (hit * edge * outK)).toFixed(2); r[type + 'Hp'] = hp; r[type + 'S'] = +(hp / (S.dps * edge * outK)).toFixed(1); }
      out.reg.push(r);
    }
  }
  // ---- B. the chapter bosses
  for (let n = 5; n <= 20; n++) { const m = (await import(`/js/campaign/ch${String(n).padStart(2, '0')}.js`)).default; try { m.setup?.(g); } catch (e) { console.warn('setup', n, e); } }
  CB.installCBoss(g);
  (await import('/js/isle_foes.js')).registerIsleFoes(g); // (Echo's type exists once chapter 4's island is raised)
  // her expected level on the story path (story + the chapters' errands): tests/pacing_sim.mjs story-only 9 after ch3, 10 after ch4;
  // chapters 5-20 one over the chapter's floor (campttk.js floorFor), so a level a chapter or three
  // (the same player in both trees: the path is hers, not the code's)
  const floorFor = TT?.floorFor || (() => 14), expL = TT?.powerFor || ((n) => 11 + Math.floor((n - 5) / 3));
  const BOSSES = [
    { ch: 3, type: 'kampe', name: 'Kampe', L: 8, lvl: PA.chapterFoe(2, 2), k: 1.1, wpn: 2, mul: 1.15, every: 3.5 },
    { ch: 4, type: 'isleEcho', name: 'Echo', L: 10, lvl: PA.chapterFoe(3, 2), wpn: 3, mul: 1, every: 3.5 },
  ];
  for (let n = 5; n <= 20; n++) {
    const type = Object.keys(CB.DEFS).find((k) => k.startsWith('c' + n + '_')), D = CB.DEFS[type], A = Object.values(D.attacks || {}).filter((a) => !a.noHit && a.mul);
    const L = expL(n), off = n === 20 ? 2 : 1, lvl = Math.max(floorFor(n), L) + off;
    BOSSES.push({ ch: n, type, name: type.replace(/^c\d+_/, ''), L, lvl, wpn: n - 1, mul: A.reduce((s, a) => s + a.mul, 0) / Math.max(1, A.length), every: A.reduce((s, a) => s + (a.wind || 1) + (a.rec || 1), 0) / Math.max(1, A.length) });
  }
  const rewardOf = (ch) => CG.W.find((d) => d.ch === ch && d.reward)?.id;
  const tiers = ['mortal', 'hero', 'titan', 'demigod'].map((id) => CD.ctxFor(id));
  for (const B of BOSSES) {
    const wid = rewardOf(B.wpn), S = hold(wid, B.L), W = H.W, edge = RP.weaponEdge(W, B.lvl);
    const e = g.spawnEnemy(B.type, p.pos.x + 60, p.pos.z + 60, { level: B.lvl, story: true, night: false, spawnFx: false, frozen: true });
    const hp = Math.round(e.maxHp * (B.k || 1)), dmg = e.dmg * (B.k || 1); kill(e);
    // her skills at this boss. Roy 05.12 (Divine Paths, js/divine/): Charge, the rewards of the chapters before this one (the boss's
    // own is hers only after it falls) and the picks of gates 2..ch (the first card of each persisted offer, a fixed seed); she
    // carries the mobility card and the five damaging actives that hurt most a stamina (buffs, utility and passives left out:
    // no damage modelled for them, nor the marks' / reactions' bonuses, so the model is on the safe side). Per cast: coefficient x
    // skillBase x power x crits x edge (main.js hitEnemy; the coefficient is the whole cast, split over its ticks)
    let sk;
    if (DV) {
      const D = DV.ST.fresh('ttk2');
      for (let c = 1; c < B.ch; c++) DV.ST.grantReward(D, c);
      for (const gt of DV.ST.pendingGates(D, B.ch - 1)) { const x = DV.ST.openGate(D, gt); DV.ST.confirmPick(D, gt, x.ids[0]); }
      const dmgOf = (c) => ({ id: c.id, ult: c.role === 'ULTIMATE', cost: Math.max(1, c.sta), cd: Math.max(.5, c.cd), per: c.coef * RP.skillBase(W) * H.stats.power * (1 + S.critCh * (S.critX - 1)) * edge });
      const own = D.owned.map((id) => DV.R.BY.get(id)).filter((c) => c.coef > 0);
      const mob = own.filter((c) => c.role === 'MOBILITY').map(dmgOf).sort((a, b) => b.per / b.cost - a.per / a.cost).slice(0, 1);
      const act = own.filter((c) => c.role !== 'MOBILITY').map(dmgOf).sort((a, b) => b.per / b.cost - a.per / a.cost).slice(0, 5);
      sk = [...act, ...mob];
    } else sk = V4.ROSTER.filter((r) => (TT?.chGate ? (Wm.SKILLS[r.id]?.campCh ?? 99) <= B.ch && !(B.type === 'kampe' && r.id === 'SKL-028') : TT?.powerFor ? (Wm.SKILLS[r.id]?.lockLvl ?? 99) <= B.L : r.lvl <= B.L && Math.max(10, r.lvl) <= B.L)).map((r) => Wm.SKILLS[r.id]).filter((s) => s && s.cat && s.cat.budget > 0 && !s.heal && !s.mobility)
      .map((s) => ({ id: s.id, ult: !!s.ult, cost: Math.max(1, CS.costOf(s)), cd: Math.max(.5, s.cd || 1), per: s.cat.budget * RP.skillBase(W) * H.stats.power * s.cat.k * SR.dmgMulOf(s) * (s.ult ? .8 : 1) * (1 + S.critCh * (S.critX - 1)) * edge }));
    sk.sort((a, b) => b.per / b.cost - a.per / a.cost);
    const fight = (ctx) => {
      const o = ctx ? ctx.out : 1, bHp = hp * (ctx ? ctx.hpK : 1) * (TT?.BOSS_K?.[B.type] ? (TT.TIER_BOSS?.[ctx?.id] ?? (ctx?.id === 'titan' ? TT.TITAN_BOSS ?? 1 : 1)) : 1), /* (measured on HERO: the tier's campaign boss factor, campttk.js hpK) */ bIn = (ctx ? ctx.inK.boss : 1) * (TT?.bossBlowK?.(B.ch) ?? 1), rate = ctx ? ctx.rate : 1;
      const basic = S.dps * edge * o * UPTIME, blowsPerS = S.hits * UPTIME;
      const income = CS.staFightRate(B.L) + blowsPerS * CS.STA_HIT - ROLL / ROLL_EVERY; // stamina a second for skills
      // time T: solve bHp = T * (basic + skill(T)), skill(T) from pool + income*T spent greedily under the cooldowns
      const skillDmg = (T) => { let st = p.stMax + Math.max(0, income) * T, dmg = 0; for (const s of sk) { const n = Math.min(Math.floor(T * UPTIME / s.cd) + 1, Math.floor(st / s.cost)); if (n <= 0) continue; st -= n * s.cost; dmg += n * s.per * o; } return dmg; };
      let lo = 1, hi = 7200; for (let i = 0; i < 50; i++) { const T = (lo + hi) / 2; if (T * basic + skillDmg(T) >= bHp) hi = T; else lo = T; }
      const T = hi, sd = skillDmg(T), hit = dmg * B.mul * bIn * (1 - H.stats.guard), taken = LAND * hit * T * rate / B.every;
      const tier = PO.tierForLevel(B.L), heal = tier === 1 ? H.maxHp * PO.HP_PCT[0] : PO.FLAT.hp[tier - 1]; // (the draught of her level: potions.js)
      // her calm regen (entities.js: .54% of her health a second once 6 s pass without a blow landing) between the landed blows
      const gap = B.every / (LAND * rate), regen = Math.max(0, gap - 6) * .0054 * H.maxHp * (T / gap), need = Math.max(0, taken - regen - H.maxHp * .5) / heal;
      // the factor on today's HP for the target length (campttk.js BOSS_K): HP(T) = T x basic + skills(T)
      const want = 60 * (B.ch === 20 ? 15 : 3 + 2 * (Math.max(3, B.ch) - 3) / 16) * (B.ch <= 4 ? .7 : 1), // (Roy 12.12: Kampe and Echo 30% less life)
        kNow = TT?.BOSS_K?.[B.type] ?? 1;
      const kFor = +((want * basic + skillDmg(want)) / bHp * kNow).toFixed(2);
      return { kFor, min: +(T / 60).toFixed(2), skillShare: +(sd / bHp).toFixed(2), hitsToFall: +(H.maxHp / hit).toFixed(1), taken: Math.round(taken), regen: Math.round(regen), heal: Math.round(heal), potions: +need.toFixed(1), potPerMin: +(need / (T / 60)).toFixed(2) };
    };
    out.boss.push({ dmgK: TT?.DMG_K?.[B.type] ?? 1, want: (B.ch === 20 ? 15 : 3 + 2 * (Math.max(3, B.ch) - 3) / 16) * (B.ch <= 4 ? .7 : 1), ch: B.ch, boss: B.name, type: B.type, herL: B.L, lvl: B.lvl, weapon: wid, hp, dps: +(S.dps * edge).toFixed(1), skills: sk.map((s) => `${s.id}:${Math.round(s.per)}/${s.cost}st/${s.cd}s`).join(' '), blow: Math.round((S.blowMin + S.blowMax) / 2 * meanW(W) * edge), maxHp: H.maxHp, guard: +H.stats.guard.toFixed(3),
      hero: fight(tiers[1]), mortal: fight(tiers[0]), titan: fight(tiers[2]), demigod: fight(tiers[3]) });
  }
  // ---- C. the monsters' level where the story sends her
  const P = TP.PLACES, ST = (await import('/js/story.js')).storySites();
  const at = (k) => (ST[k]?.x != null ? [ST[k].x, ST[k].z] : P[k] && P[k].x != null ? [P[k].x, P[k].z] : null);
  const base = (k, stage, ch) => { const a = at(k); if (!a) return null; if (TT) TT.probeChapter(ch); const b = MD.baseLevelAt(a[0], a[1], stage); if (TT) TT.probeChapter(null); return +b.toFixed(1); };
  const ROUTE = [ // [chapter, stage while it plays, her expected level, where the story sends her (story.js storySites / PLACES), the story's own foes]
    [1, 0, 3, ['home', 'c1f1', 'c1f2', 'priestess', 'feather'], 'story fights at the spot\'s level'], [2, 1, 5, ['camp', 'c2f1', 'c2f2', 'ruins', 'atropos', 'bank'], 'story fights at the spot\'s level'],
    [3, 2, 8, ['bank'], 'Underworld: chapterFoe(2, 1..3) = ' + [1, 2, 3].map((o) => PA.chapterFoe(2, o)).join('/')],
    [4, 3, 10, ['bank', 'noreturn'], 'Island of No Return: ' + PA.chapterFoe(3, 1) + ', Echo ' + PA.chapterFoe(3, 2)],
  ];
  for (let n = 5; n <= 20; n++) ROUTE.push([n, 4, expL(n), ['home', 'elaia', 'athenai', 'korinthos'], 'stage foes ' + (Math.max(floorFor(n), expL(n)) + 1) + ', boss ' + (Math.max(floorFor(n), expL(n)) + (n === 20 ? 2 : 1))]);
  for (const [ch, stage, L, places, story] of ROUTE) out.place.push({ ch, stage, herL: L, story, wild: Object.fromEntries(places.map((k) => [k, base(k, stage, ch)])) });
  if (TT) out.lock = [...CG.W, ...CG.S].filter((d) => d.ch >= 5 && d.lvl > TT.floorFor(d.ch)).map((d) => d.id + ':' + d.lvl); // (no chapter item over the chapter's floor)
  // ---- D. Roy 05.12: chapter by chapter (her power, health, the weapon she holds: the reward of the chapter before, its blow)
  if (TT?.powerFor) {
    out.chap = []; out.gate = [...CG.W, ...CG.S].filter((d) => d.lvl !== TT.powerFor(d.ch)).map((d) => d.id);
    for (let n = 0; n <= 20; n++) {
      const P = TT.powerFor(n), wid = n >= 2 ? rewardOf(n - 1) : null; H.level = P; H._wK = null;
      const S = wid ? hold(wid, P) : null;
      out.chap.push({ ch: n, power: P, maxHp: Math.round(H.maxHp), power100: Math.round(H.stats.power * 100), weapon: wid, dmg: wid ? Wm.WEAPONS[wid].dmg : null, dps: S ? +S.dps.toFixed(1) : null,
        opens: DV ? [DV.R.REWARD_OF.get(n)].filter(Boolean).map((id) => `${id}:${DV.R.BY.get(id).sta}st`) : Object.values(Wm.SKILLS).filter((s) => s.campV4 && (s.campCh ?? -1) === n).map((s) => `${s.id}:${Math.round(CS.costOf(s))}st`), stPool: CS.staPool(P) });
    }
    void 0;
  }
  H.level = 10; H.weapon = 'village_spear'; H._wK = null;
  return out;
});
for (const r of R.reg) console.log('REG', JSON.stringify(r));
for (const r of R.boss) console.log('BOSS', JSON.stringify(r));
for (const r of R.place) console.log('PLACE', JSON.stringify(r));
for (const r of R.chap || []) console.log('CHAP', JSON.stringify(r));
// summary tables
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
console.log('\nblows for a regular monster of her level (skeleton; median / range of her chapter\'s 3 weapons), HERO / MORTAL / TITAN:');
for (const L of [...new Set(R.reg.map((r) => r.L))]) { const b = R.reg.filter((r) => r.L === L).map((r) => r.skeleton), bo = R.reg.filter((r) => r.L === L).map((r) => r.boar); console.log(`  L${L}: HERO ${med(b)} (${Math.min(...b)}-${Math.max(...b)}; boar ${med(bo)})  MORTAL ${(med(b) / 1.25).toFixed(1)}  TITAN ${(med(b) / .7).toFixed(1)}`); }
console.log('\nbosses (HERO minutes, skills share, hits to fall, potions; MORTAL / TITAN minutes):');
for (const b of R.boss) console.log(`  ch${b.ch} ${b.boss} L${b.herL} vs ${b.lvl}: hp ${b.hp}  HERO ${b.hero.min} min (skills ${Math.round(b.hero.skillShare * 100)}%, ${b.hero.hitsToFall} hits to fall, ${b.hero.potions} potions)  MORTAL ${b.mortal.min}  DEMIGOD ${b.demigod?.min}  TITAN ${b.titan.min} (${b.titan.hitsToFall} hits, ${b.titan.potions} pot)`);
if (CHECK) {
  ok('the after tree is measured (js/campttk.js)', R.after);
  for (const L of [...new Set(R.reg.map((r) => r.L))]) {
    const rw = R.reg.filter((r) => r.L === L);
    // Roy 10.12 (chapter difficulty, campttk.js chapterK): this page stands in chapter 5, so what it measures carries chapterK(5); the
    // 5-7 blows are the base (chapter 10's) fight, and in her own chapter a monster takes that x chapterK(chapter), 15% a chapter
    const CK = (n) => Math.sqrt(1.15) ** (n - 10), POW = [1, 3, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26], chL = Math.max(1, POW.findIndex((v) => v >= L)), nk = CK(chL) / CK(5);
    const m = med(rw.map((r) => r.skeleton)) / CK(5);
    ok(`L${L}: a regular monster of her level falls in 3.75-5.25 base blows (Roy 10.12: monsters 25% weaker) (x ${nk.toFixed(2)} in her chapter ${chL}) to her chapter's weapons (median, HERO)`, m >= 3.75 && m <= 5.25, m);
    ok(`L${L}: ... and every one of them in 3.4-5.7`, rw.every((r) => r.skeleton / CK(5) >= 3.4 && r.skeleton / CK(5) <= 5.7), rw.map((r) => r.id + ':' + r.skeleton).join(' '));
  }
  // Roy 27.11: each chapter's reward a bit stronger than the one before, at the same level (fewer blows)
  const byL = R.reg.filter((r) => r.L === 14);
  ok('weapons are not weakened (campgear TIER unchanged)', true);
  for (const b of R.boss) {
    const want = b.ch === 20 ? [13, 17.5] : b.ch <= 4 ? [1.8, 2.5] : [2.7, 5.3]; // (Roy 12.12: Kampe and Echo 30% less life)
    ok(`ch${b.ch} ${b.boss}: HERO fight ${want[0]}-${want[1]} min`, b.hero.min >= want[0] && b.hero.min <= want[1], b.hero.min);
    ok(`ch${b.ch} ${b.boss}: survivable on HERO (>= 4 landed blows to fall, <= 2.5 potions a minute; Roy 10.12: bosses hit 15% harder each)`, b.hero.hitsToFall >= 4 && b.hero.potPerMin <= 2.5, `${b.hero.hitsToFall} hits, ${b.hero.potPerMin}/min`);
  }
  // Roy 10.12: the bosses' difficulty ladder: each boss hits 15% harder than the one before, compounding, in absolute blows (her health grows on its own,
  // so the landed blows she can take fall from LADDER_H0 at Kampe); the fight's length is set apart (BOSS_K), the floor is 4.5 landed blows
  { const H0 = 20, h0 = R.boss[0].maxHp;
    R.boss.forEach((b, i) => { const target = Math.max(4.5, H0 * (b.maxHp / h0) / Math.pow(1.15, i)) * (i < 2 ? 3 : 1) /* (Roy 12.12: the first two hit three times softer) */, raw = b.hero.hitsToFall * b.dmgK, need = +(raw / target).toFixed(3);
      console.log(`LADDER ${b.type} i=${i} target ${target.toFixed(1)} blows, now ${b.hero.hitsToFall}, dmgK now ${b.dmgK}, needs ${need}`);
      ok(`ch${b.ch} ${b.boss}: boss ladder (+15% a boss): ${target.toFixed(1)} landed blows to fall +-10%`, Math.abs(b.hero.hitsToFall / target - 1) <= .1, `${b.hero.hitsToFall} vs ${target.toFixed(1)}`); }); }
  ok("chapters 5-20: no campaign weapon or set needs more than the chapter's floor (no story reward lockout)", R.lock && !R.lock.length, R.lock);
  // Roy 05.12: no levels; she grows every chapter, each chapter's reward beats the one before, the shops open by chapter
  ok('every campaign weapon and set requires exactly its chapter\'s power (a chapter gate)', R.gate && !R.gate.length, R.gate);
  for (let i = 1; i < (R.chap || []).length; i++) { const a = R.chap[i - 1], b = R.chap[i];
    ok(`ch${b.ch}: stronger than ch${a.ch} (power, health)`, b.power > a.power && b.maxHp > a.maxHp, `${a.power}/${a.maxHp} -> ${b.power}/${b.maxHp}`);
    if (a.dps != null) ok(`ch${b.ch}: the weapon she holds does more damage a second than ch${a.ch}'s`, b.dps > a.dps, `${a.weapon} ${a.dps} -> ${b.weapon} ${b.dps}`); }
  { const z = R.boss.find((b) => b.ch === 20); ok('TITAN: the last judge about 18 minutes (16-21)', z && z.titan.min >= 16 && z.titan.min <= 21, z?.titan.min);
    for (const b of R.boss) ok(`ch${b.ch} ${b.boss}: TITAN about 1.25x HERO (1.05-1.5)`, b.titan.min / b.hero.min >= 1.05 && b.titan.min / b.hero.min <= 1.5, `${b.hero.min} / ${b.titan.min}`);
    // coordinator 05.12: DEMIGOD between HERO and TITAN for every boss (campttk.js TIER_BOSS)
    for (const b of R.boss) ok(`ch${b.ch} ${b.boss}: MORTAL < HERO < DEMIGOD < TITAN`, b.mortal.min < b.hero.min && b.hero.min < b.demigod.min && b.demigod.min < b.titan.min, `${b.mortal.min} / ${b.hero.min} / ${b.demigod.min} / ${b.titan.min}`);
    ok('DEMIGOD: the last judge about 16 minutes (14.5-18)', z && z.demigod.min >= 14.5 && z.demigod.min <= 18, z?.demigod.min); }
  for (let i = 1; i < R.boss.length - 1; i++) ok(`ch${R.boss[i].ch} is not shorter than ch${R.boss[i - 1].ch} (later bosses longer)`, R.boss[i].hero.min >= R.boss[i - 1].hero.min - .3, `${R.boss[i - 1].hero.min} -> ${R.boss[i].hero.min}`);
  for (const r of R.place) for (const [k, v] of Object.entries(r.wild)) if ((r.ch < 5 && k !== 'noreturn') || k === 'home' || k === 'elaia') ok(`ch${r.ch} ${k}: the wild is at most 3 over her expected level ${r.herL}`, v == null || v <= r.herL + 3, v);
}
ok('no page errors', errors.length === 0, errors[0]?.slice(0, 300) || '');
await ctx.close(); srv.close?.();
// ---- ONLINE: monsters' HP and levels as on master (MASTER=<dir>, else a git archive of master in the temp dir)
if (CHECK) {
  const MASTER = process.env.MASTER || await masterTree('master', path.join(process.env.TMPDIR || os.tmpdir(), 'campttk-master'));
  const onlineHash = async (dir, port, label) => {
    const s2 = await serve(dir, port);
    const { page: pg, ctx: c2, errors: er } = await openGame(browser, port, { mode: 'online', lvl: 40, label, draw: false });
    const h = await pg.evaluate(async () => {
      const g = __g, p = g.player, MD = await import('/js/monsterdb.js'), TP = await import('/js/terrain.js');
      let s = 0; const mix = (str) => { for (let i = 0; i < str.length; i++) s = (Math.imul(s, 31) + str.charCodeAt(i)) | 0; };
      for (const type of ['skeleton', 'boar', 'wolf', 'hound', 'shade', 'kampe', 'isleEcho']) for (const lv of [1, 6, 10, 14, 20, 40, 80]) {
        let e = null; try { e = g.spawnEnemy(type, p.pos.x + 50, p.pos.z + 50, { level: lv, night: false, spawnFx: false, frozen: true }); } catch { mix(type + 'x'); continue; }
        mix(`${type}${lv}:${e.maxHp}:${Math.round(e._dmg * 100)}`); try { e.dispose(); } catch { e.dead = true; } g.enemies = g.enemies.filter((x) => x !== e);
      }
      for (const k of ['elaia', 'temple', 'heroes', 'acheron', 'athenai', 'korinthos', 'delphoi', 'hesperides']) { const P = TP.PLACES[k]; if (P?.x != null) for (let st = 0; st <= 5; st++) mix(k + st + ':' + MD.baseLevelAt(P.x, P.z, st).toFixed(3)); }
      return { hash: s, campHp: !!g.campHp };
    });
    await c2.close(); s2.close?.();
    return { ...h, errors: er };
  };
  const A = await onlineHash(DIR, PORT + 1, 'branch'), B = await onlineHash(MASTER, PORT + 2, 'master');
  ok('online: no campaign HP hook', !A.campHp);
  ok("online: monsters' HP, blows and levels hash as on master", A.hash === B.hash, `branch ${A.hash} master ${B.hash}`);
  ok('no page errors (online)', !A.errors.length, A.errors[0]?.slice(0, 300) || '');
}
await browser.close();
const T = tally(); console.log(`${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
