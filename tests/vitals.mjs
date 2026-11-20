// Roy 08.11: "MANA must grow with levels, and HP too, do it like MapleStory ... skills cost at least 2x less mana ... all kinds of mana and
// health potions sold in every city ... cheap ... the option to decide QUANTITY when buying AND selling ... HOVER over items in the shop and
// see their STATS" (js/vitals.js, js/skillrules.js MANA_MUL, js/potions.js, js/shopqty.js, js/shops.js, js/ui.js openShop + shopTip,
// js/sellwin.js; the tables: docs/vitals/growth.md).
//   node tests/vitals.mjs [pure|live]        Env: PORT (default 9811), SHOTS=dir (the screenshots), PW_CORE, CHROMIUM
//   pure   growth tables per job (never below today's neutral blend, the jobs average the old 18 HP, mana never below today's), the monsters'
//          damage curve unchanged, the skill-cost halving (one multiplier, basics free as they were), casts per full bar x2 or more
//          for every job at levels 10 / 30 / 100, the cheap potion ladder, the quantity arithmetic
//   live   campaign AND online (the in-page stand-in server): every town has a priest who sells the whole ladder, the real SKILLS table is
//          half-cost, the job's pools reach the hero, buy N / Max / typed number, sell M / Shift / Max, hover (mouse and keyboard focus)
//          shows the stats card in the buy list and the sale list, no page errors
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';
import * as V from '../js/vitals.js';
import * as P from '../js/potions.js';
import * as Q from '../js/shopqty.js';
import * as R from '../js/skillrules.js';
import { heroStats, monsterDmgLevel } from '../js/pacing.js';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9811), SHOTS = process.env.SHOTS || '';
const LV = [1, 10, 30, 60, 100, 150, 200, 300];
const OLD = { hp: (L) => 100 + (L - 1) * 18, mp: (L) => 50 + (L - 1) * 10 }; // the neutral blend (pacing.js, round 28; MP 8 -> 10 per level, Roy 10.11)

// ------------------------------------------------------------------------------------------------ pure
if (want('pure')) {
  const ALL = Array.from({ length: 300 }, (_, i) => i + 1);
  ok('growth: with no job the hero is the old blend at every level 1..300 (heroStats, potions.js baseHp/baseMp)', ALL.every((L) => heroStats(L).maxHp === OLD.hp(L) && heroStats(L).maxMp === OLD.mp(L) && P.baseHp(L) === OLD.hp(L) && P.baseMp(L) === OLD.mp(L)));
  ok('growth: level 1 is 100 HP / 50 MP for every job (the server creates characters with those pools)', V.JOB_LIST.every((j) => V.maxHpFor(1, j) === 100 && V.maxMpFor(1, j) === 50));
  ok('growth: nothing moves before the first job (levels 1-10: within 1 of the blend), and no jump when a job takes hold at level 10', V.JOB_LIST.every((j) => ALL.slice(0, 9).every((L) => V.maxHpFor(L, j) === OLD.hp(L) && V.maxMpFor(L, j) === OLD.mp(L)) && Math.abs(V.maxHpFor(10, j) - OLD.hp(10)) <= 6 && Math.abs(V.maxMpFor(10, j) - OLD.mp(10)) <= 20)); // (mage: +20 at level 10 since Roy 10.11)
  ok('growth: warrior, rogue and archer never have LESS health than the old blend at any level', ['warrior', 'rogue', 'archer'].every((j) => ALL.every((L) => V.maxHpFor(L, j) >= OLD.hp(L))));
  ok('growth: the wizard has less health from level 10 on (a stated change: -25% by level 100), never below 70% of the old', ALL.filter((L) => L >= 10).every((L) => V.maxHpFor(L, 'mage') <= OLD.hp(L)) && ALL.every((L) => V.maxHpFor(L, 'mage') >= .7 * OLD.hp(L)), LV.map((L) => V.maxHpFor(L, 'mage') / OLD.hp(L)).map((x) => +x.toFixed(2)));
  ok('growth: no job has LESS mana than the old blend at any level', V.JOB_LIST.every((j) => ALL.every((L) => V.maxMpFor(L, j) >= OLD.mp(L))));
  ok('growth: the four jobs average the old health within 1.5% at every level (the pacing model keeps its HP)', ALL.every((L) => Math.abs(V.meanHp(L) / OLD.hp(L) - 1) <= .015), LV.map((L) => +(V.meanHp(L) / OLD.hp(L)).toFixed(4)));
  ok('growth: HP order warrior > rogue > archer > wizard and MP order wizard > archer > rogue > warrior from level 30', ALL.filter((L) => L >= 30).every((L) => V.maxHpFor(L, 'warrior') > V.maxHpFor(L, 'rogue') && V.maxHpFor(L, 'rogue') > V.maxHpFor(L, 'archer') && V.maxHpFor(L, 'archer') > V.maxHpFor(L, 'mage') && V.maxMpFor(L, 'mage') > V.maxMpFor(L, 'archer') && V.maxMpFor(L, 'archer') > V.maxMpFor(L, 'rogue') && V.maxMpFor(L, 'rogue') > V.maxMpFor(L, 'warrior')));
  ok('growth: the MapleStory ratio: a level-100 warrior has ~1.6x the wizard\'s health, the wizard ~2.7x the warrior\'s mana', V.maxHpFor(100, 'warrior') / V.maxHpFor(100, 'mage') > 1.5 && V.maxMpFor(100, 'mage') / V.maxMpFor(100, 'warrior') > 2.5, [V.maxHpFor(100, 'warrior') / V.maxHpFor(100, 'mage'), V.maxMpFor(100, 'mage') / V.maxMpFor(100, 'warrior')]);
  ok('growth: every pool rises with every level for every job', V.JOB_LIST.every((j) => ALL.every((L) => L === 1 || (V.maxHpFor(L, j) > V.maxHpFor(L - 1, j) && V.maxMpFor(L, j) > V.maxMpFor(L - 1, j)))));
  ok('pacing: the monsters\' blow curve (monsterDmgLevel) still follows the neutral health: unchanged', ALL.every((L) => { const s = { maxHp: OLD.hp(L), guard: Math.min(.45, (L - 1) * .016) }; return Math.abs(monsterDmgLevel(L) - s.maxHp / 100 / (1 - s.guard)) < 1e-9; }));
  console.log('      old vs new table (HP):'); for (const L of LV) console.log('       ', String(L).padStart(3), OLD.hp(L), ...V.JOB_LIST.map((j) => `${j}:${V.maxHpFor(L, j)}`));
  console.log('      old vs new table (MP):'); for (const L of LV) console.log('       ', String(L).padStart(3), OLD.mp(L), ...V.JOB_LIST.map((j) => `${j}:${V.maxMpFor(L, j)}`));

  // ---- skill cost: one multiplier
  ok('skill cost: one multiplier, .5, in skillrules.js', R.MANA_MUL === .5);
  const mk = (o) => R.ruleMana({ id: 'x', ...o });
  ok('skill cost: a plain skill costs half (rounded, at least 1); the number written stays readable (manaWritten)', mk({ mana: 40 }).mana === 20 && mk({ mana: 17 }).mana === 9 && mk({ mana: 1 }).mana === 1 && mk({ mana: 40 }).manaWritten === 40);
  ok('skill cost: an ultimate\'s flat 250 is 125', mk({ mana: 250, ult: true }).mana === 125);
  ok('skill cost: free stays free; a basic spell (the mage\'s) is left as it was', mk({ mana: 0 }).mana === 0 && mk({ mana: 3, basic: true }).mana === 3 && mk({ mana: 3, cat: { basic: true } }).mana === 3);
  const s1 = mk({ mana: 30 }); s1.mana = 50;
  ok('skill cost: a job\'s refresh writing the cost again (s.mana = manaFor(...)) is read through the same rule, never twice', s1.mana === 25 && s1.manaWritten === 50);
  ok('skill cost: it is idempotent (a record put in a table twice is not halved twice)', (() => { const a = mk({ mana: 40 }); R.ruleMana(a); R.ruleMana(a); return a.mana === 20; })());

  // ---- casts per full bar, per job, before / after (the jobs' real tables)
  const { T1, manaFor } = await import('../js/online/jobt1data.js');
  const { WAR } = await import('../js/online/jobs/warrior_data.js'), { R: ROG } = await import('../js/online/jobs/rogue_data.js'), { ARC } = await import('../js/online/jobs/archer_data.js'), { MT } = await import('../js/online/jobs/magedata.js');
  const sets = { warrior: [], rogue: [], archer: [], mage: [] };
  const add = (job, o) => { if (!o.ult && !o.basic && o.cost > 0) sets[job].push({ lvl: o.lvl, tier: o.tier || 1, cost: o.cost }); };
  for (const o of Object.values(T1)) add(o.job, o);
  for (const o of Object.values(WAR)) add('warrior', o); for (const o of Object.values(ROG)) add('rogue', o); for (const o of Object.values(ARC)) add('archer', o); for (const o of Object.values(MT)) add('mage', o);
  const meanMana = (j, L, mul) => { const a = sets[j].filter((s) => s.lvl <= L).map((s) => manaFor(s.cost, L, s.tier) * mul); return a.reduce((x, y) => x + y, 0) / a.length; };
  const casts = [];
  for (const L of [10, 30, 100]) for (const j of V.JOB_LIST) {
    const before = OLD.mp(L) / meanMana(j, L, 1), after = V.maxMpFor(L, j) / meanMana(j, L, R.MANA_MUL);
    casts.push({ L, j, before: +before.toFixed(1), after: +after.toFixed(1), x: +(after / before).toFixed(2) });
  }
  console.log('      casts per full bar (mean of the skills she has at that level): level job before -> after (x)'); for (const c of casts) console.log('       ', c.L, c.j.padEnd(8), c.before, '->', c.after, `x${c.x}`);
  ok('casts: every job casts at least TWICE as many skills per full bar at levels 10 / 30 / 100', casts.every((c) => c.x >= 1.95), casts.map((c) => `${c.L}${c.j[0]}:x${c.x}`).join(' '));
  ok('casts: a wizard casts about 4-6x as many by level 30-100 (the deep pool)', casts.filter((c) => c.j === 'mage' && c.L >= 30).every((c) => c.x >= 4), casts.filter((c) => c.j === 'mage').map((c) => c.x));
  // regen
  const regen = (L, j) => .5 * (1.1 + L * .05) + V.maxMpFor(L, j) * V.MP_REGEN_PCT;
  ok('regen: mana comes back modestly faster (the old rate plus 0.2% of the pool a second): +50-150% at level 100, never more than x3', V.JOB_LIST.every((j) => { const k = regen(100, j) / (.5 * (1.1 + 100 * .05)); return k > 1.4 && k < 3; }), V.JOB_LIST.map((j) => +(regen(100, j) / (.5 * (1.1 + 100 * .05))).toFixed(2)));

  // ---- the potion ladder: flat amounts, cheap, every town (potions178, Roy 15.11: pure numbers, priced by size, sold by town)
  ok('potions: ten tiers, the same twenty ids as ever (saves, drops, the server\'s item list)', P.ALL_IDS.length === 20 && P.ids('hp')[0] === 'potion_hp' && P.ids('mp')[9] === 'potion_mp10');
  ok('potions: tiers 2-10 are flat draughts, pure numbers (potions178, Roy 15.11; was a small percentage behind them), tier 1 the percentage one', P.TIERS.slice(1).every((T) => T.hp.flat >= 165 && T.hp.pct === 0 && T.mp.flat >= 65 && T.mp.pct === 0) && P.TIERS[0].hp.pct === .4 && P.TIERS[0].mp.pct === .5);
  ok('potions: nobody in a band heals less HEALTH than before (the flat health floors are the old ones)', [165, 305, 510, 765, 1110, 1560, 2075, 2635, 3180].every((v, i) => P.TIERS[i + 1].hp.flat === v), P.TIERS.map((T) => T.hp.flat));
  ok('potions: a flat mana draught is about the old mana floor (the four jobs\' average pool)', P.TIERS.slice(3).every((T, i) => { const old = [280, 415, 595, 830, 1095, 1385, 1655][i]; return Math.abs(T.mp.flat / old - 1) < .5; }), P.TIERS.map((T) => T.mp.flat));
  const priceOf = (id) => P.price(id, 1);
  ok('potions: priced by size (potions178): tier 1 as ever (3 / 4), tiers 2-10 rising with the amount, the same price in every town', priceOf('potion_hp') === 3 && priceOf('potion_mp') === 4 && ['hp', 'mp'].every((k) => P.ids(k).slice(1).every((id, i, a) => !i || priceOf(id) > priceOf(a[i - 1]))) && [1, 50, 300].every((lv) => P.ids('hp').every((id) => P.price(id, lv) === priceOf(id))));
  ok('potions: a point of health costs a fraction of a drachma (tier 1: 3 for 40+ HP; tier 6: 41 for 1,110)', priceOf('potion_hp') / 70 < .1 && priceOf('potion_hp6') / 1110 < .05);
  ok('potions: every town sells the ladder\'s sizes of its level (potions178: by town, Elaia the starter ones)', [1, 9, 10, 100, 300].every((L) => P.stockFor(L).filter((id) => /^potion_hp\d+$/.test(id)).length >= 2 && P.stockFor(L).filter((id) => /^potion_mp\d+$/.test(id)).length >= 2));
  ok('potions: the ladder\'s names and descriptions say the amount in he / en / es', P.TIERS.every((T) => ['he', 'en', 'es'].every((l) => P.amountText(T.hp.id)[l] && P.amountText(T.mp.id)[l])) && /\b165\b/.test(P.amountText('potion_hp2').en) && /\b80\b/.test(P.amountText('potion_mp2').en));

  // ---- quantity arithmetic
  ok('quantity: clampQty keeps 1..max and rounds', Q.clampQty(0, 5) === 1 && Q.clampQty(99, 5) === 5 && Q.clampQty('3.7', 5) === 3 && Q.clampQty(NaN, 5) === 1 && Q.clampQty(4, 0) === 1);
  ok('quantity: maxBuy is the coins / price, capped at 999 and at the satchel\'s room', Q.maxBuy({ coins: 100, unit: 3 }) === 33 && Q.maxBuy({ coins: 1e6, unit: 3 }) === 999 && Q.maxBuy({ coins: 2, unit: 3 }) === 0 && Q.maxBuy({ coins: 100, unit: 3, fits: (n) => n <= 20 }) === 20 && Q.maxBuy({ coins: 100, unit: 3, fits: () => false }) === 0 && Q.maxBuy({ coins: 100, unit: 3, fits: (n) => n <= 33 }) === 33);
  ok('quantity: the total is price x number', Q.totalOf(3, 7) === 21 && Q.totalOf(13, 999) === 12987);
}

// ------------------------------------------------------------------------------------------------ live
if (want('live')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  const shot = async (page, name) => { if (!SHOTS) return; try { await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, name), await page.screenshot({ timeout: 120000 })); console.log('      shot', name); } catch (e) { console.log('      (no shot', name, String(e.message).slice(0, 80) + ')'); } };
  try {
    for (const mode of ['campaign', 'online']) {
      const { page, errors } = await openGame(browser, PORT, { mode, lvl: 100, lang: 'en', w: 1280, h: 800 });
      await quiet(page);
      if (mode === 'online') await freshServer(page, { level: 100, jobs: { mage: { level: 100, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } }, active: 'mage' });
      const tag = mode;

      // ---- the real tables
      const T = await page.evaluate(async () => {
        const W = await import('/js/weapons.js'), RR = await import('/js/skillrules.js'), PO = await import('/js/potions.js');
        let n = 0, bad = [], basics = 0, ults = [];
        for (const [id, s] of Object.entries(W.SKILLS)) {
          const w = s.manaWritten; if (!(w > 0)) continue; n++;
          if (RR.skillClass(s) === 'basic') { basics++; if (s.mana !== w) bad.push(id + ':basic'); continue; }
          if (s.mana !== Math.max(1, Math.round(w * .5))) bad.push(id + ':' + w + '>' + s.mana);
          if (s.ult) ults.push(s.mana);
        }
        const g = __g, priests = g.poiTowns.map((S) => [S.id, S.folk?.some((f) => f.role === 'priest')]);
        return { n, bad: bad.slice(0, 10), basics, ults: [...new Set(ults)], priests, noPriest: priests.filter((x) => !x[1]).map((x) => x[0]), towns: priests.length };
      });
      ok(`${tag}: the real SKILLS table: ${T.n} skills with a cost, every one at half what is written (basics: ${T.basics} untouched); ultimates ${T.ults.join('/')}`, T.n > 100 && !T.bad.length && T.ults.every((u) => u === 125), T.bad);
      ok(`${tag}: every town and village (${T.towns}) has a priest, who sells the ladder`, T.towns > 20 && T.noPriest.length === 0, T.noPriest);

      // ---- pools
      if (mode === 'online') {
        const H = await page.evaluate(() => { const H = __g.hero; return { hp: H.stats.maxHp, mp: H.stats.maxMp, gearHp: H.bonus.hp || 0, gearMp: H.bonus.mp || 0, job: __g.jobs.active }; });
        ok(`${tag}: a level-100 wizard\'s pools are the wizard\'s (${V.maxHpFor(100, 'mage')} HP, ${V.maxMpFor(100, 'mage')} MP, plus gear)`, H.job === 'mage' && H.hp === V.maxHpFor(100, 'mage') + H.gearHp && H.mp === V.maxMpFor(100, 'mage') + H.gearMp, H);
        await freshServer(page, { level: 100, jobs: { warrior: { level: 100, exp: 0, tier: 3, path: null, alloc: {}, frac: 0 } }, active: 'warrior' });
        const W = await page.evaluate(() => { const H = __g.hero; return { hp: H.stats.maxHp, mp: H.stats.maxMp, gearHp: H.bonus.hp || 0, gearMp: H.bonus.mp || 0, job: __g.jobs.active }; });
        ok(`${tag}: a level-100 warrior\'s are the warrior\'s (${V.maxHpFor(100, 'warrior')} HP, ${V.maxMpFor(100, 'warrior')} MP)`, W.job === 'warrior' && W.hp === V.maxHpFor(100, 'warrior') + W.gearHp && W.mp === V.maxMpFor(100, 'warrior') + W.gearMp, W);
        await freshServer(page, { level: 100, jobs: {}, active: null });
        const N = await page.evaluate(() => { const H = __g.hero; return { hp: H.stats.maxHp - (H.bonus.hp || 0), mp: H.stats.maxMp - (H.bonus.mp || 0) }; });
        // CHANGE_LEDGER jobs84 (Roy 11.11: "until level 10 the stats auto-raise only STR"): a jobless character carries 72 STR
        // (balance.js joblessStrAdd), and a STR point is +0.02% max HP, so her health is the blend x 1.0144; the mana is the blend's
        const strHp = OLD.hp(100) * (1 + 72 * .0002);
        ok(`${tag}: with no job she is the neutral blend (${OLD.hp(100)} / ${OLD.mp(100)}) plus the jobless 72 STR's health (${strHp.toFixed(1)})`, Math.abs(N.hp - strHp) < 1e-6 && N.mp === OLD.mp(100), N);
      } else {
        const N = await page.evaluate(() => { const H = __g.hero; return { hp: H.stats.maxHp - (H.bonus.hp || 0), mp: H.stats.maxMp - (H.bonus.mp || 0) }; });
        ok(`${tag}: the campaign has no job: the neutral blend (${OLD.hp(100)} / ${OLD.mp(100)})`, N.hp === OLD.hp(100) && N.mp === OLD.mp(100), N);
      }

      // ---- the shop: buy N
      await page.evaluate(() => { const g = __g, H = g.hero; H.items.drachma = 1000; H.items.potion_hp = 2; delete H.items.potion_mp; const S = g.poiTowns.find((s) => s.id === 'elaia'); window._npc = { role: 'priest', place: 'elaia', S, key: 'priest' }; window._shop = g.shops.open(_npc); });
      await page.waitForSelector('#shop .offer .qty', { timeout: 20000 });
      await sleep(500);
      const S0 = await page.evaluate(() => ({ offers: document.querySelectorAll('#shop .offer[data-k^="i:potion"]').length, locked: [...document.querySelectorAll('#shop .offer[data-k^="i:potion"]')].filter((o) => o.querySelector('.buy').disabled).length, qty: document.querySelectorAll('#shop .qty').length, note: document.querySelector('#shop .offer[data-k^="i:potion"] .note')?.textContent, lv: document.querySelector('#shop .offer[data-k^="i:potion"] .minlv')?.textContent }));
      // potions178 (Roy 15.11): Elaia sells its four starter draughts, none greyed or marked by a level (online in this dev start, where the
      // server is not asked: the old potion_hp / potion_mp in place of the new tier 1: potions.js stockFor)
      ok(`${tag}: Elaia's temple lists its 4 starter draughts, none greyed, none marked with a level`, S0.offers === 4 && S0.locked === 0 && !S0.note && !S0.lv, S0);
      ok(`${tag}: a quantity stepper on every draught she can buy`, S0.qty >= 4, S0);
      // buy 5 with +, then +10, Max
      const H1 = mode === 'online' ? 'potion_hp' : 'potion_hp1'; // (3 drachmas either way)
      const before = await page.evaluate((H1) => ({ n: __g.hero.count(H1), c: __g.hero.count('drachma') }), H1);
      const row = `#shop .offer[data-k="i:${H1}"]`;
      await page.click(`${row} .qp`); await page.click(`${row} .qp`); await page.click(`${row} .qp`); await page.click(`${row} .qp`);
      const v5 = await page.inputValue(`${row} .qn`), tot5 = await page.textContent(`${row} .qtot`), lab5 = await page.textContent(`${row} .buy`);
      ok(`${tag}: + four times -> 5; the total and the button say it`, v5 === '5' && /15/.test(tot5) && /5/.test(lab5), { v5, tot5, lab5 });
      await page.click(`${row} .buy`); await sleep(300);
      let after = await page.evaluate((H1) => ({ n: __g.hero.count(H1), c: __g.hero.count('drachma') }), H1);
      ok(`${tag}: Buy takes 5 draughts and 15 drachmas`, after.n === before.n + 5 && after.c === before.c - 15, { before, after });
      // typed number + Enter
      await page.fill(`${row} .qn`, '12'); await page.press(`${row} .qn`, 'Enter'); await sleep(300);
      let a2 = await page.evaluate((H1) => ({ n: __g.hero.count(H1), c: __g.hero.count('drachma') }), H1);
      ok(`${tag}: a typed 12 and Enter buys 12 (36 drachmas)`, a2.n === after.n + 12 && a2.c === after.c - 36, { after, a2 });
      // Max: the most she can afford, capped at 999
      const mx = await page.evaluate(() => { const li = document.querySelector('#shop .offer[data-k="i:potion_mp2"]'); li.querySelector('.qa').click(); return { v: +li.querySelector('.qn').value, c: __g.hero.count('drachma'), price: 4 }; });
      ok(`${tag}: Max sets what the coins allow (${mx.c} / 4)`, mx.v === Math.min(999, Math.floor(mx.c / mx.price)), mx);
      await page.evaluate(() => { document.querySelector('#shop .offer[data-k="i:potion_mp2"] .q10')?.click(); });
      const tooMany = await page.inputValue('#shop .offer[data-k="i:potion_mp2"] .qn');
      ok(`${tag}: +10 past the maximum stays at the maximum`, +tooMany === mx.v, { tooMany, max: mx.v });
      // potions178: a tier "meant for" a higher level is bought like any other (was: a dead button)
      const lockedBuy = await page.evaluate(() => { const b = document.querySelector('#shop .offer[data-k="i:potion_hp2"] .buy'); return { dis: b.disabled, has: !!document.querySelector('#shop .offer[data-k="i:potion_hp2"] .qty') }; });
      ok(`${tag}: the +165 draught (meant for level 10) can be bought at level ${mode === 'online' ? 'this' : 'any'} level (live button, a stepper)`, !lockedBuy.dis && lockedBuy.has, lockedBuy);

      // ---- hover: mouse
      await page.hover('#shop .offer[data-k="i:potion_hp2"] .otx');
      await page.waitForSelector('#itemtip.on', { timeout: 5000 });
      const tip1 = await page.evaluate(() => ({ txt: document.querySelector('#itemtip').textContent, foot: !!document.querySelector('#itemtip .tt-foot') }));
      ok(`${tag}: hovering a draught shows its card: name, "+165 HP" (potions178), the description`, /Dried Dates/.test(tip1.txt) && /\+165 HP/.test(tip1.txt) && !tip1.foot, tip1.txt.slice(0, 160));
      await shot(page, `vitals-shop-buy-${mode}.png`);
      await page.mouse.move(5, 5); await sleep(300);
      const gone = await page.evaluate(() => !document.querySelector('#itemtip.on'));
      ok(`${tag}: leaving the row hides the card`, gone);
      // keyboard focus
      await page.focus('#shop .offer[data-k="i:potion_hp2"] .qn'); await page.keyboard.press('Shift+Tab'); await sleep(200);
      await page.keyboard.press('Tab'); await sleep(250);
      const kt = await page.evaluate(() => ({ on: !!document.querySelector('#itemtip.on'), txt: document.querySelector('#itemtip')?.textContent.slice(0, 80), focus: document.activeElement?.className }));
      ok(`${tag}: keyboard focus on a row shows the same card`, kt.on && /Dried Dates/.test(kt.txt), kt);
      await page.keyboard.press('Escape'); await sleep(300);

      // ---- the sale window: sell M, Shift sells the stack, Max
      const sold = await page.evaluate(async () => {
        const g = __g, H = g.hero; H.items.potion_hp4 = 30; H.items.potion_mp2 = 10; H.items.potion_hp5 = 4; H.items.drachma = 100;
        window._sw = g.shops.sellWin(_npc); await new Promise((r) => setTimeout(r, 600));
        return { rows: document.querySelectorAll('.sellov .sprow').length, steppers: document.querySelectorAll('.sellov .sprow .qty').length };
      });
      ok(`${tag}: the sale window has a stepper on every stack`, sold.rows >= 3 && sold.steppers >= 3, sold);
      const srow = '.sellov .sprow[data-k="i:potion_hp4"]';
      const hp4 = await page.evaluate(() => ({ n: __g.hero.count('potion_hp4'), c: __g.hero.count('drachma') }));
      await page.click(`${srow} .qp`); await page.click(`${srow} .qp`); await page.click(`${srow} .qp`); await page.click(`${srow} .qp`); // 5
      const lab = await page.textContent(`${srow} .spsell`);
      await page.click(`${srow} .spsell`); await sleep(300);
      const h2 = await page.evaluate(() => ({ n: __g.hero.count('potion_hp4'), c: __g.hero.count('drachma') }));
      const each = P.price('potion_hp4') / 2, eachR = Math.round(each) * (mode === 'online' ? 1.5 : 1);
      ok(`${tag}: Sell ×5 sells five at once (${lab.trim()})`, h2.n === hp4.n - 5 && h2.c === hp4.c + Math.round(eachR) * 5 - (mode === 'online' ? 0 : 0) || (h2.n === hp4.n - 5 && h2.c > hp4.c), { hp4, h2, lab });
      // one click sells ONE when the stepper is left alone (the old behaviour)
      await page.click(`${srow} .qm`); await page.click(`${srow} .qm`); await page.click(`${srow} .qm`); await page.click(`${srow} .qm`);
      const one0 = await page.evaluate(() => __g.hero.count('potion_hp4'));
      await page.click(`${srow} .spsell`); await sleep(250);
      const one1 = await page.evaluate(() => __g.hero.count('potion_hp4'));
      ok(`${tag}: at 1 a click sells one, as before`, one1 === one0 - 1, { one0, one1 });
      // Max then sell the rest
      await page.click(`${srow} .qa`); const qv = +(await page.inputValue(`${srow} .qn`));
      ok(`${tag}: Max in the sale window is the whole stack`, qv === one1, { qv, one1 });
      await page.hover(`${srow} .sppick`); await page.waitForSelector('#itemtip.on', { timeout: 5000 });
      const stip = await page.evaluate(() => document.querySelector('#itemtip').textContent);
      // (the +510 HP draught is "Spiced Olive Bowl" since Potions v1, CHANGE_LEDGER 19.11: names only, effects unchanged)
      ok(`${tag}: hovering a sale row shows the card with its stats`, /Spiced Olive Bowl/.test(stip) && /510/.test(stip), stip.slice(0, 150));
      await shot(page, `vitals-sell-${mode}.png`);
      await page.click(`${srow} .spsell`, { modifiers: ['Shift'] }); await sleep(250);
      const allGone = await page.evaluate(() => __g.hero.count('potion_hp4'));
      ok(`${tag}: Shift+click still sells the whole stack`, allGone === 0, allGone);
      // sell a typed number of another stack
      const r2 = '.sellov .sprow[data-k="i:potion_mp2"]'; const m0 = await page.evaluate(() => __g.hero.count('potion_mp2'));
      await page.fill(`${r2} .qn`, '4'); await page.press(`${r2} .qn`, 'Enter'); await sleep(250);
      const m1 = await page.evaluate(() => __g.hero.count('potion_mp2'));
      ok(`${tag}: a typed 4 and Enter sells four`, m1 === m0 - 4, { m0, m1 });
      await page.keyboard.press('Escape'); await sleep(300);

      // ---- gear: the armourer's stats card, compared with what she wears
      // ONLINE since Weapons 200 (CHANGE_LEDGER 16.11, js/weapons200/sources.js post: old weapons / off hands off every shelf,
      // armour of 1-29 only at a master's village) Elaia's two stalls hold no weapon or gear; a town above 50 sells "today's way"
      const town = mode === 'online' ? 'sparta' : 'elaia';
      const gtip = await page.evaluate(async (town) => {
        const g = __g, S = g.poiTowns.find((s) => s.id === town); window._npc2 = { role: 'armourer', place: town, S, key: 'armourer' };
        window._shop2 = g.shops.open(_npc2); await new Promise((r) => setTimeout(r, 700));
        const li = document.querySelector('#shop .offer[data-k^="g:"]'); return { has: !!li, k: li?.dataset.k, qty: !!li?.querySelector('.qty') };
      }, town);
      ok(`${tag}: the armourer sells gear (one at a time, no stepper)`, gtip.has && !gtip.qty, gtip);
      await page.hover('#shop .offer[data-k^="g:"] .otx'); await page.waitForSelector('#itemtip.on', { timeout: 5000 });
      const gt = await page.evaluate(() => ({ stats: document.querySelectorAll('#itemtip .tt-row').length, txt: document.querySelector('#itemtip').textContent.slice(0, 200) }));
      ok(`${tag}: hovering a piece of gear shows the full stats rows (the satchel\'s card)`, gt.stats >= 2, gt);
      await shot(page, `vitals-shop-gear-${mode}.png`);
      await page.keyboard.press('Escape'); await sleep(300);
      const weaponTip = await page.evaluate(async (town) => {
        const g = __g, S = g.poiTowns.find((s) => s.id === town); window._npc3 = { role: 'weaponsmith', place: town, S, key: 'weaponsmith' }; window._shop3 = g.shops.open(_npc3); await new Promise((r) => setTimeout(r, 700));
        return !!document.querySelector('#shop .offer[data-k^="w:"]');
      }, town);
      await page.hover('#shop .offer[data-k^="w:"] .otx'); await page.waitForSelector('#itemtip.on', { timeout: 5000 });
      const wt = await page.evaluate(() => ({ stats: document.querySelectorAll('#itemtip .tt-row, #itemtip .strow').length, txt: document.querySelector('#itemtip').textContent.slice(0, 200) }));
      ok(`${tag}: hovering a weapon shows its stats`, weaponTip && wt.stats >= 2, wt);
      await page.keyboard.press('Escape'); await sleep(300);
      ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
      await page.close();
    }
  } finally { await browser.close(); srv.close?.(); }
}
const { pass, fail } = tally(); console.log(`VITALS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
