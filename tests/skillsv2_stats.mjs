// SKILLS V2, package U (stats): the stats the engine lacked, as real numbers in combat (js/skillsv2/stats.js).
//   unit      (node) every record's buff numbers (buff.stats, else the status's DEF value), the spenders' knobs and needs read
//             from the catalog, the gauges: Momentum +1 a beat, max 3, 6 s; Wrath 0-100, holds then decays, spends at 50+
//   off       switch off: nothing wrapped (her Hero's stats, her Player's damage and slowBy, the skill core's strike, the items'
//             post are the prototypes' own): the game is master's
//   campaign  ?skillsv2=1, a warrior at 300, paused and hand-stepped:
//               maxhp      Iron Colossus Form cast: max HP x1.25 and the HP with it; when it ends the max is back, HP under it
//               lifesteal  Blood of Ares cast: Hero.stats.lifesteal +.08 and her blows heal; none without it
//               evade      +20% evade: a roll under it misses, over it lands; pierce and ticks never miss; Slip Away's two
//                          charges miss twice for sure, the third blow lands
//               tenacity   Spirits of Marathon: a 2 s slow lasts 1.4 s; Bloodrush (unstoppable) takes none
//               reflect    Nemean Hide (10%): the striker loses 10% of the blow (after her guard, then her side's level rule);
//                          Shield of Achilles (a shield absorbing it all, 25% reflect) still throws it back
//               momentum   Myrmidon Drill: 3 beats -> 3 Momentum (its tile counts them); Cyclops Breaker at 3 hits at the full
//                          knob and spends them; at 0 it hits x1 (beu / 1.3); Momentum ends 6 s after the last beat
//               wrath      Ruinous Uppercut: 2 beats x10 (+ the blows' own); a blow taken feeds it; Olympus Cleaver under 50
//                          hits x1 and keeps it, at 50+ hits at the knob, heals 8% and spends it; it decays after the hold
//               attack     Caduceus Cut (an attack with a lifesteal status) heals from its own blows
//   online    ?mode=online&skillsv2=1: her own stats wrapped the same (evade and max HP); no page errors
//   PORT=12850 node tests/skillsv2_stats.mjs        (serves this folder itself on PORT; SECT=unit,off,campaign,online)
import { ROOT, serve, browserUp, openGame, ok, tally, quiet } from './jobs_testkit.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const PORT = +(process.env.PORT || 12850);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(n);
const section = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ------------------------------------------------------------------------------------------------ unit (node)
await section('unit', async () => {
  const S = await import('../js/skillsv2/stats.js');
  const cat = JSON.parse(await readFile(path.join(ROOT, 'Documentation/skills-v2/catalog.json'), 'utf8')), arr = Array.isArray(cat) ? cat : cat.skills;
  const R = (id) => arr.find((r) => r.skill_id === id);
  const st = (id) => S.recStats(R(id));
  ok('unit: Iron Colossus Form gives +25% max HP', near(st('war3_iron').maxhp, .25), st('war3_iron'));
  ok('unit: Slip Away gives 2 dodge charges (no roll); Tiresias\' Prophecy 1', st('rog1_slip').charges === 2 && st('rog1_slip').evade === 0 && st('wiz2_prophecy').charges === 1, [st('rog1_slip'), st('wiz2_prophecy')]);
  ok('unit: Night Cloak +20% evade, Smoke Screen +25%, Shadows of Hermes +10%', near(st('rog3_cloak').evade, .2) && near(st('rog4_smoke').evade, .25) && near(st('rog5_hermes').evade, .1));
  ok('unit: Blood of Ares +8% lifesteal, Wrath of Ares +10%', near(st('war4_blood').lifesteal, .08) && near(st('war4_ult').lifesteal, .1));
  ok('unit: tenacity: Marathon .3, Hebe .3, Elysian Mantle (status only) the default, Bloodrush (unstoppable) 1', near(st('war3_marathon').tenacity, .3) && near(st('wiz5_hebe').tenacity, .3) && near(st('wiz3_mantle').tenacity, S.DEF.tenacity) && st('war4_mob').tenacity === 1);
  ok('unit: reflect: Shield of Achilles .25, Nemean Hide .1, Dome of Helios (status only) the default', near(st('war2_ult').reflect, .25) && near(st('war5_hide').reflect, .1) && near(st('wiz2_dome').reflect, S.DEF.reflect));
  ok('unit: an attack\'s statuses are not a buff (Caduceus Cut: none)', S.recStats(R('rog5_caduceus')) === null);
  const all = arr.map((r) => [r.skill_id, S.recStats(r)]).filter(([, s]) => s && (s.maxhp || s.evade || s.charges || s.lifesteal || s.tenacity || s.reflect));
  const named = arr.filter((r) => r.category !== 'Attack' && r.status_effects.some((x) => ['maxhp', 'evade', 'lifesteal', 'tenacity', 'reflect'].includes(x.status)));
  ok(`unit: every non-attack record naming one of the stats gives a number (${named.length})`, named.every((r) => all.some(([id]) => id === r.skill_id)), named.filter((r) => !all.some(([id]) => id === r.skill_id)).map((r) => r.skill_id));
  const sum = S.sumStats([{ key: 'a', id: 'rog4_smoke' }, { key: 'b', id: 'rog3_cloak' }, { key: 'c', id: 'rog5_hermes' }, { key: 'd', id: 'war3_iron', from: 'ally' }], R);
  ok('unit: buffs add up, capped (evade .55 <= .6); someone else\'s entry adds nothing', near(sum.evade, .55) && sum.maxhp === 0, sum);
  ok('unit: Myrmidon Drill and Ruinous Uppercut build (momentum, wrath); Wrath of Ares builds wrath', S.primes(R('war2_combo')).join() === 'momentum' && S.primes(R('war4_uppercut')).join() === 'wrath' && S.primes(R('war4_ult')).join() === 'wrath');
  const b = S.spends(R('war2_breaker')), c = S.spends(R('war4_cleaver'));
  ok('unit: Cyclops Breaker spends Momentum: knob 1.3 at 3', b && b.kind === 'momentum' && near(b.knob, 1.3) && b.need === 3, b);
  ok('unit: Olympus Cleaver spends Wrath: knob 1.35 at 50, heals 8%', c && c.kind === 'wrath' && near(c.knob, 1.35) && c.need === 50 && near(c.heal, .08), c);
  ok('unit: only those two records spend a gauge', arr.filter((r) => S.spends(r)).map((r) => r.skill_id).sort().join() === 'war2_breaker,war4_cleaver');
  const G = S.createGauges();
  G.gainMomentum(0); G.gainMomentum(.3); G.gainMomentum(.6); G.gainMomentum(.9);
  ok('unit: Momentum +1 a beat, max 3', G.momentum(1) === 3);
  ok('unit: Momentum lasts 6 s from the last beat', G.momentum(6.8) === 3 && G.momentum(6.95) === 0);
  G.gainMomentum(10); G.gainMomentum(10.2);
  let r = G.spend(10.5, b); ok('unit: spending 2 stacks: x1 (beu / 1.3), all spent', near(r.k, 1 / 1.3) && r.spent === 2 && G.momentum(10.5) === 0, r);
  G.gainMomentum(11); G.gainMomentum(11.1); G.gainMomentum(11.2); r = G.spend(11.3, b);
  ok('unit: spending 3 stacks: the full knob (x1)', r.k === 1 && r.met && G.momentum(11.3) === 0, r);
  G.gainWrath(20, 30); r = G.spend(20, c);
  ok('unit: Wrath 30 < 50: x1 (beu / 1.35), nothing spent', near(r.k, 1 / 1.35) && !r.met && G.wrath(20) === 30, r);
  G.gainWrath(20, 30); r = G.spend(20.1, c);
  ok('unit: Wrath 60: the knob, all spent', r.k === 1 && r.met && near(r.spent, 60) && G.wrath(20.1) === 0, r);
  G.gainWrath(30, 200); ok('unit: Wrath caps at 100', G.wrath(30) === 100);
  ok('unit: Wrath holds for the hold, then decays', G.wrath(30 + S.WRATH.hold) === 100 && near(G.wrath(30 + S.WRATH.hold + 2), 100 - 2 * S.WRATH.decay) && G.wrath(30 + S.WRATH.hold + 100) === 0);
});

if (!['off', 'campaign', 'online'].some(want)) { const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 60 });
  const r = await page.evaluate(() => {
    const g = __g, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    return { v2: !!g.skillsV2, stats: own(g.hero, 'stats'), dmg: own(g.player, 'damage'), slow: own(g.player, 'slowBy'), strike: own(g.skillCore, 'strike'), post: g.items ? own(g.items, 'post') : false };
  });
  ok('off: no skills-v2; her stats, damage and slowBy, the core\'s strike and the items\' post are the prototypes\' (master)', !r.v2 && !r.stats && !r.dmg && !r.slow && !r.strike && !r.post, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

// the bench in the page: paused, stepped by hand (time, the skill core, the runtime's and this package's frames)
const BENCH = () => {
  const g = __g, A = g.skillsV2, S = A.stats, R = A.runtime, dt = 1 / 60;
  g.paused = true; g.townPeace = false;
  const p = g.player, H = g.hero;
  const step = (sec) => { for (let i = 0; i < Math.round(sec / dt); i++) { g.time += dt; g.skillFx.update(dt, null); for (const k in H.cds) H.cds[k] = Math.max(0, H.cds[k] - dt); H.gcd = Math.max(0, (H.gcd || 0) - dt); if (p.snareT > 0) p.snareT -= dt; S.frame(dt); } };
  const foe = (dz = 2) => { const f = g.spawnEnemy('boar', p.pos.x, p.pos.z + dz, { level: 100, spawnFx: false }); f.update = () => {}; f.state = 'idle'; f.hp = f.maxHp = 1e9; return f; };
  const clean = () => { g.skillFx.buffs = []; A.store.clear(); S.gauges.reset(); H.cds = {}; H.gcd = 0; H.mp = H.maxMp = Math.max(H.maxMp, 5000); p.inv = 0; p.hurtUntil = -1; p.snareT = 0; p.snare = 0; p.skillT = -1; p.skillId = null; g.skillCore.cancelAll('test'); step(dt); H.hp = H.maxHp; };
  const cast = async (id) => { const { castSkill } = await import('/js/skills.js'); R.learn(id); H.cds[id] = 0; H.gcd = 0; p.skillT = -1; return castSkill(g, id); };
  return { g, A, S, R, p, H, step, foe, clean, cast };
};

for (const mode of ['campaign', 'online']) await section(mode, async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 300, q: '&skillsv2=1' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.stats && __g.skillsV2.runtime, null, { timeout: 120000 });
  const r = await page.evaluate(async ({ BENCH, mode }) => {
    const B = (0, eval)('(' + BENCH + ')')(), { g, A, S, R, p, H, step, foe, clean, cast } = B, out = {};
    const rnd0 = Math.random; const roll = (v) => { Math.random = () => v; };
    try {
      // ---- maxhp (a real cast)
      clean(); const m0 = H.maxHp; H.hp = m0 * .5; const hp0 = H.hp;
      out.ironCast = await cast('war3_iron'); step(.8);
      out.maxhp = { m0, m1: H.maxHp, gain: H.hp - hp0, k: S.current().maxhp };
      step(14);
      out.maxhpEnd = { m: H.maxHp, m0, hp: H.hp };
      if (mode === 'online') { clean(); A.store.add('rog3_cloak', { skill: 'rog3_cloak', dur: 5 }); step(1 / 60); roll(.05); const a = p.damage(20, foe().pos); Math.random = rnd0; out.onlineEvade = a; out.onlineStats = Object.prototype.hasOwnProperty.call(H, 'stats'); return out; }
      // ---- lifesteal
      clean(); const f1 = foe(); roll(.99); // (no crit)
      H.hp = H.maxHp * .5; let h = H.hp; g.basicHit(f1, 1, false, p.pos); out.lsNone = H.hp - h;
      out.bloodCast = await cast('war4_blood'); step(.6); out.ls = H.stats.lifesteal;
      H.hp = H.maxHp * .5; h = H.hp; const fh = f1.hp; g.basicHit(f1, 1, false, p.pos); out.lsGain = H.hp - h; out.lsDealt = fh - f1.hp;
      Math.random = rnd0;
      // ---- evade
      clean(); A.store.add('rog3_cloak', { skill: 'rog3_cloak', dur: 5 }); step(1 / 60);
      const f2 = foe(1.2), hit = (o) => { p.hurtUntil = -1; p.inv = 0; const a = H.hp, r0 = p.damage(30, f2.pos, o); return { r: r0, lost: a - H.hp }; };
      roll(.1); out.evLow = hit(); roll(.5); out.evHigh = hit(); roll(.01); out.evPierce = hit({ pierce: true }); out.evTick = hit({ tick: true }); Math.random = rnd0;
      clean(); A.store.add('rog1_slip', { skill: 'rog1_slip', dur: 6, max: 2 }); step(1 / 60); roll(.99);
      out.slip = [hit(), hit(), hit()]; Math.random = rnd0;
      // ---- tenacity
      clean(); A.store.add('war3_marathon', { skill: 'war3_marathon', dur: 10 }); step(1 / 60); p.slowBy(.5, 2); out.ten = p.snareT;
      clean(); A.store.add('war4_mob', { skill: 'war4_mob', dur: 2.5 }); step(1 / 60); p.slowBy(.5, 2); out.unstop = p.snareT;
      clean(); p.slowBy(.5, 2); out.noTen = p.snareT;
      // ---- reflect
      clean(); A.store.add('war5_hide', { skill: 'war5_hide', dur: 8 }); step(1 / 60); const f3 = foe(1.2), fh3 = f3.hp; p.hurtUntil = -1; roll(.99); const rr = p.damage(200, f3.pos); Math.random = rnd0;
      out.refl = { r: rr, foeLost: fh3 - f3.hp, want: 200 * (1 - H.stats.guard) * .1 * (g.mdb?.levelGate?.(f3)?.mul ?? 1) }; // (her side's level rule, entities.js, as for every blow of hers)
      clean(); out.achCast = await cast('war2_ult'); step(1.8); const f4 = foe(1.2), fh4 = f4.hp; p.hurtUntil = -1; const hpA = H.hp; const ra = p.damage(50, f4.pos);
      out.reflShield = { r: ra, lost: hpA - H.hp, foeLost: fh4 - f4.hp, shield: R.shield().pool };
      // ---- momentum
      clean(); const f5 = foe(1.6); const ev = []; const off = g.skillCore.on((x) => { if (x.type === 'strike') ev.push({ id: x.cast?.id, beu: x.beu }); });
      out.drill = await cast('war2_combo'); step(2.5); out.mom = S.momentum();
      A.refresh(g.skillCore.activeBuffs()); out.momTile = document.querySelector('#buffbar .bb[data-key="v2:war2_combo"] .st, #buffbar .bb[data-key="v2:war2_combo"]')?.textContent || '';
      out.momEntry = A.store.list().find((e) => e.id === 'war2_combo')?.stacks;
      ev.length = 0; await cast('war2_breaker'); step(2.5); out.brkFull = ev.filter((x) => x.id === 'war2_breaker').map((x) => x.beu); out.momAfter = S.momentum();
      ev.length = 0; await cast('war2_breaker'); step(2.5); out.brkLow = ev.filter((x) => x.id === 'war2_breaker').map((x) => x.beu);
      await cast('war2_combo'); step(2.5); const m1 = S.momentum(); step(6.2); out.momExpire = [m1, S.momentum()];
      out.breakerBeu = A.catalog.skill('war2_breaker').damage_or_heal_scaling.beu_per_hit;
      // ---- wrath
      clean(); ev.length = 0; await cast('war4_uppercut'); step(2.5); out.wrUp = S.wrath(); out.upBeats = ev.filter((x) => x.id === 'war4_uppercut').length;
      const w0 = S.wrath(); p.hurtUntil = -1; p.damage(10, f5.pos); out.wrTaken = S.wrath() - w0;
      ev.length = 0; const wBefore = S.wrath(); await cast('war4_cleaver'); step(2.5); out.clvLow = { beu: ev.filter((x) => x.id === 'war4_cleaver').map((x) => x.beu), wBefore, wAfter: S.wrath() };
      S.gauges.gainWrath(g.skillFx.now(), 60); H.hp = H.maxHp * .5; const hpC = H.hp; ev.length = 0; await cast('war4_cleaver'); step(2.5);
      out.clvHigh = { beu: ev.filter((x) => x.id === 'war4_cleaver').map((x) => x.beu), wAfter: S.wrath(), heal: H.hp - hpC, maxHp: H.maxHp };
      out.cleaverBeu = A.catalog.skill('war4_cleaver').damage_or_heal_scaling.beu_per_hit;
      S.gauges.gainWrath(g.skillFx.now(), 100); step(5.5); const wh = S.wrath(); step(3); out.wrDecay = [wh, S.wrath()];
      off();
      // ---- an attack's own lifesteal
      clean(); const f6 = foe(1.6); H.hp = H.maxHp * .5; const hpd = H.hp; roll(.99); await cast('rog5_caduceus'); step(2); Math.random = rnd0; out.cad = H.hp - hpd;
      out.gear = H.equip?.bonus?.lifesteal || 0;
      for (const f of g.enemies) f.dead = true;
    } finally { Math.random = rnd0; }
    return out;
  }, { BENCH: BENCH.toString(), mode });
  const P = mode;
  ok(`${P}: Iron Colossus Form casts`, r.ironCast, r);
  ok(`${P}: max HP x1.25 while it runs, and the HP comes with it`, near(r.maxhp.m1, r.maxhp.m0 * 1.25, 1e-6 * r.maxhp.m0) && near(r.maxhp.gain, r.maxhp.m0 * .25, 1), r.maxhp);
  ok(`${P}: when it ends the max is back and her HP is under it`, near(r.maxhpEnd.m, r.maxhpEnd.m0, 1e-6 * r.maxhpEnd.m0) && r.maxhpEnd.hp <= r.maxhpEnd.m + 1e-6, r.maxhpEnd);
  if (mode === 'online') {
    ok('online: evade works on her own hero (a roll under it misses)', r.onlineEvade === false && r.onlineStats, r);
  } else {
    ok(`${P}: no lifesteal from gear here (the bench), so a blow heals nothing without the buff`, r.gear === 0 && r.lsNone === 0, [r.gear, r.lsNone]);
    ok(`${P}: Blood of Ares: Hero.stats.lifesteal = .08 and her blow heals`, r.bloodCast && near(r.ls, .08) && r.lsGain > 0, [r.ls, r.lsGain, r.lsDealt]);
    ok(`${P}: evade 20%: a roll of .1 misses (nothing lost), .5 lands`, r.evLow.r === false && r.evLow.lost === 0 && r.evHigh.r === true && r.evHigh.lost > 0, [r.evLow, r.evHigh]);
    ok(`${P}: a pierce and a tick never miss`, r.evPierce.lost > 0 && r.evTick.lost > 0, [r.evPierce, r.evTick]);
    ok(`${P}: Slip Away: two blows miss whatever the roll, the third lands`, r.slip[0].r === false && r.slip[1].r === false && r.slip[2].r === true, r.slip);
    ok(`${P}: tenacity .3: a 2 s slow lasts 1.4 s (2 without)`, near(r.ten, 1.4, 1e-9) && near(r.noTen, 2, 1e-9), [r.ten, r.noTen]);
    ok(`${P}: Bloodrush (unstoppable): no slow at all`, !(r.unstop > 0), r.unstop);
    ok(`${P}: reflect 10%: the striker loses about 10% of the blow (after her guard)`, r.refl.r === true && r.refl.foeLost > 0 && Math.abs(r.refl.foeLost - r.refl.want) <= Math.max(2, r.refl.want * .06), r.refl);
    ok(`${P}: Shield of Achilles: the shield takes the blow and 25% still goes back`, r.achCast && r.reflShield.lost === 0 && r.reflShield.foeLost > 0, r.reflShield);
    ok(`${P}: Myrmidon Drill: 3 beats -> 3 Momentum, counted on its tile`, r.drill && r.mom === 3 && r.momEntry === 3, [r.mom, r.momEntry, r.momTile]);
    ok(`${P}: Cyclops Breaker at 3 Momentum hits at the full knob (catalog beu) and spends it`, r.brkFull.length && r.brkFull.every((b) => near(b, r.breakerBeu, 1e-9)) && r.momAfter === 0, [r.brkFull, r.breakerBeu, r.momAfter]);
    ok(`${P}: Cyclops Breaker at 0 hits x1 (beu / 1.3)`, r.brkLow.length && r.brkLow.every((b) => near(b, r.breakerBeu / 1.3, 1e-9)), [r.brkLow, r.breakerBeu]);
    ok(`${P}: Momentum ends 6 s after the last beat`, r.momExpire[0] === 3 && r.momExpire[1] === 0, r.momExpire);
    ok(`${P}: Ruinous Uppercut: 2 beats x10 Wrath plus 2 a landed blow`, r.upBeats === 2 && near(r.wrUp, 2 * 10 + 2 * 2, 1e-9), [r.upBeats, r.wrUp]);
    ok(`${P}: a blow taken feeds Wrath (+4)`, near(r.wrTaken, 4, 1e-9), r.wrTaken);
    ok(`${P}: Olympus Cleaver under 50 Wrath: x1 (beu / 1.35), Wrath kept (and fed by the blow)`, r.clvLow.beu.length && r.clvLow.beu.every((b) => near(b, r.cleaverBeu / 1.35, 1e-9)) && r.clvLow.wAfter >= r.clvLow.wBefore, r.clvLow);
    ok(`${P}: Olympus Cleaver at 50+: the full knob, heals 8% of max HP, Wrath spent`, r.clvHigh.beu.length && r.clvHigh.beu.every((b) => near(b, r.cleaverBeu, 1e-9)) && r.clvHigh.heal >= r.clvHigh.maxHp * .08 - 1 && r.clvHigh.wAfter <= 4, [r.clvHigh, r.cleaverBeu]);
    ok(`${P}: Wrath holds, then decays`, r.wrDecay[0] === 100 && r.wrDecay[1] < 100, r.wrDecay);
    ok(`${P}: Caduceus Cut heals from its own blows`, r.cad > 0, r.cad);
  }
  ok(`${P}: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
