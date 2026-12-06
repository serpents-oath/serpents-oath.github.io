// Roy 03.12 (js/campsta.js): CAMPAIGN ONLY: no mana, no mana potions, every skill costs STAMINA (the bar running and rolling already use),
// each skill its own amount, and spamming skills is realistic for a while but never for an hour. ONLINE must stay exactly as it was.
//   campaign (L10, L20, L36 pages):  g.campSta; no mana is spent; a cast spends exactly its stamina cost; the costs differ per skill
//                                    (cheapest < typical < most expensive < ultimate); a refused cast flashes the ST bar and spends nothing;
//                                    stamina flows back out of a fight fast and in a fight slowly; the MP bar and the mana-potion slot are
//                                    hidden, the ST bar shows its numbers; tooltips say stamina; no mana potion in the shops, the loot, the
//                                    quests; an old save's mana draughts become drachmas once; running and skills share the one pool
//   measure                          casts from a full bar (cheapest / typical / dearest), regen per second, and how long continuous casting
//                                    lasts, by stepping campsta.js's own rules (printed as the table the ledger quotes)
//   online (mode=online)             no campSta; casting spends mana (H.mp), not stamina; the MP bar and the potion slot are shown; the temple's
//                                    stock still sells mana potions; the shared text keeps "mana"
// Usage: PORT=<free port> node tests/camp_stamina.mjs     (serves the repo itself; NODRAW=1 speeds it up)
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import * as CS from '../js/campsta.js';

const PORT = +(process.env.PORT || 9991);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const errors = [];

// ---- the numbers, by stepping the rules (no browser): how far a bar goes, per level and per skill
function sim(lvl, cost, { castGap = .55, hitEvery = 1.2, secs = 3600 } = {}) {
  const pool = CS.staPool(lvl), rate = CS.staFightRate(lvl);
  let st = pool, t = 0, rest = 0, last = -9, n = 0, emptyAt = null, casts10 = 0, castsAfter = 0, nextHit = hitEvery, firstEmpty = null, castsBurst = 0;
  const dt = .05;
  while (t < secs) {
    if (t >= last + castGap && st >= cost) { st -= cost; rest = CS.STA_REST; last = t; n++; if (firstEmpty === null) castsBurst++; if (t >= 60) castsAfter++; if (st < cost && firstEmpty === null) firstEmpty = t; }
    if (rest > 0) rest -= dt; else st = Math.min(pool, st + rate * dt);
    if (t >= nextHit) { nextHit += hitEvery; st = Math.min(pool, st + CS.STA_HIT); } // her basic blows between casts
    t += dt;
  }
  return { pool, rate, castsBurst, burstSecs: firstEmpty ?? secs, sustained: castsAfter / (secs - 60), total: n };
}

try {
  const C = {};
  for (const lvl of [10, 20, 36]) {
    const A = await openGame(browser, PORT, { mode: 'campaign', lvl, label: 'camp' + lvl }); errors.push(...A.errors);
    await quiet(A.page);
    const r = await A.page.evaluate(async () => {
      const g = __g, H = g.hero, p = g.player, { SKILLS } = await import('/js/weapons.js'), R = await import('/js/skillrules.js'), CSm = await import('/js/campsta.js');
      const TT = await import('/js/campttk.js'); // (Roy 05.12: no level lock on a campaign skill; the ones she holds at this level are those of the chapters it reaches, s.campCh)
      const own = H.skills.map((id) => SKILLS[id]).filter((s) => s && !s.passive && (s.cp || (s.campV4 && (s.campCh ?? 0) <= TT.chapterFor(H.level))) && s.mana > 0 && !R.levelLocked(s, H.level)); // (Roy 05.12 Divine Paths: the CP skills she holds, js/divine/)
      const all = Object.values(SKILLS).filter((s) => (s.cp || s.campV4) && s.mana > 0).map((s) => ({ id: s.id, ult: !!s.ult, cost: s.mana }));
      const info = own.map((s) => ({ id: s.id, ult: !!s.ult, cost: s.mana, written: s.manaWritten, cd: s.cd }));
      // a cast: pick a non-ultimate skill that casts on the spot
      const out = { campSta: !!g.campSta, info, all, stMax: p.stMax, want: CSm.staPool(H.level), hp: H.mp, chTable: JSON.stringify(CSm.CH_LEVEL) === JSON.stringify(TT.POWER) };
      const pick = own.filter((s) => !s.ult && !s.onMove).sort((a, b) => a.mana - b.mana);
      const tryCast = async (s) => { H.cds = {}; H.gcd = 0; p.st = p.stMax; p.dead = false; const mp0 = H.mp, st0 = p.st; const ok1 = (await import('/js/skills.js')).castSkill(g, s.id); return { id: s.id, ok: ok1, dSt: st0 - p.st, dMp: mp0 - H.mp, cost: s.mana }; };
      out.cast = null; for (const s of pick) { const c = await tryCast(s); if (c.ok) { out.cast = c; break; } }
      // a refused cast: no stamina, flash counted, nothing spent, no cooldown set
      if (out.cast) {
        const s = SKILLS[out.cast.id]; p.skillT = -1; p.atk = -1; await new Promise((r) => setTimeout(r, 900)); H.cds = {}; H.gcd = 0;
        let flashes = 0; const f0 = g.onNoStamina; g.onNoStamina = () => { flashes++; f0?.(); };
        p.st = s.mana - 1; const mp0 = H.mp; const ok2 = (await import('/js/skills.js')).castSkill(g, s.id);
        out.refused = { ok: ok2, flashes, st: p.st, dMp: mp0 - H.mp, cd: H.cds[s.id] || 0 }; g.onNoStamina = f0;
      }
      // regen: out of a fight vs in a fight
      const t0 = g.time; g.time = t0 + 100; p.st = 10; p.stT = 0; const outRate = CSm.regenRate(p); CSm.pay(g, { mana: 1 }); const fightRate = CSm.regenRate(p);
      out.rates = { outRate, fightRate, expectFight: CSm.staFightRate(H.level) };
      // the bar: the MP bar and the potion slot are hidden, ST takes numbers
      const vis = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).display !== 'none' : null; };
      out.hud = { mp: vis('#stats .bar.mp'), pmp: vis('.slot.pmp'), sp: vis('#stats .bar.sp'), cls: document.querySelector('#stats').className, num: document.querySelector('#stats .bar.sp .num')?.textContent || '' };
      // text: a skill's tooltip row / the swap
      const i18n = await import('/js/i18n.js');
      out.text = { mana: i18n.t(i18n.UI.mana), en: i18n.t({ he: 'מאנה', en: 'Not enough mana' }), hint: i18n.t({ he: '', en: 'Every skill costs mana (the blue bar)' }) };
      // potions
      const { Hero, campGive, isManaPotion, lootFor } = await import('/js/rpg.js'), P = await import('/js/potions.js');
      const h2 = new Hero({ level: 20, items: { potion_mp: 3, potion_mp2: 1, potion_hp: 2, potion_both1: 1 } });
      out.refund = { mp: h2.count('potion_mp') + h2.count('potion_mp2') + h2.count('potion_both1'), hp: h2.count('potion_hp'), drachma: h2.count('drachma'), manaRefund: h2.manaRefund };
      const fresh = new Hero({ bare: true }); out.fresh = { mp: fresh.count('potion_mp'), hp: fresh.count('potion_hp') };
      h2.addItem('potion_mp5', 2); out.addMp = h2.count('potion_mp5');
      out.give = [campGive('potion_mp', 2, 10), campGive('potion_hp', 2, 10)];
      let mpDrops = 0, rolls = 0; for (let i = 0; i < 4000; i++) for (const [id] of lootFor('wolf', 10 + (i % 30), Math.random, i % 7 === 0, 20)) { rolls++; if (isManaPotion(id)) mpDrops++; }
      out.loot = { mpDrops, rolls };
      let shopMp = 0, shopHp = 0, shops = 0; for (const S of g.poiTowns || []) { const st = g.shops.stock({ role: 'priest', place: S.id, S, key: 'priest' }); shops++; for (const o of st) if (o.kind === 'item' && /^potion/.test(o.id)) { if (isManaPotion(o.id)) shopMp++; else shopHp++; } }
      out.shop = { shops, shopMp, shopHp };
      const { QUESTS } = await import('/js/quests.js'); let qMp = 0; for (const q of QUESTS) { for (const [id] of q.reward?.items || []) if (isManaPotion(id)) qMp++; for (const st of q.steps || []) for (const [id] of st.items || []) if (isManaPotion(id)) qMp++; }
      out.questMp = qMp;
      // sprint and skill share the pool: a fight sprint drains the same st a skill needs
      out.share = { stMax: p.stMax, spendsRoll: typeof p.spend === 'function' };
      return out;
    });
    C[lvl] = r;
    ok(`L${lvl}: campaign has campSta, no mana spent`, r.campSta && r.cast?.ok && Math.abs(r.cast.dMp) < 1e-6, { cast: r.cast });
    ok(`L${lvl}: a cast spends exactly the skill's stamina cost`, r.cast && Math.abs(r.cast.dSt - r.cast.cost) < 1e-6, r.cast);
    ok(`L${lvl}: the pool is stMax = ${r.want}`, r.stMax === r.want, { stMax: r.stMax, want: r.want });
    const non = r.all.filter((x) => !x.ult), ults = r.info.filter((x) => x.ult), costs = non.map((x) => x.cost).sort((a, b) => a - b);
    // (Divine Paths: 57 cards; Roy 06.12 x .7 rounded: 5-15 stamina, 10 amounts: at least 10 of them; was 7-21, 15 amounts, at least 12)
    ok(`L${lvl}: costs differ per skill (the whole campaign roster)`, new Set(costs).size >= Math.min(10, Math.floor(costs.length * .6)) && costs[0] < costs[costs.length - 1], { n: costs.length, distinct: new Set(costs).size, costs });
    const ultsAll = r.all.filter((x) => x.ult);
    if (ultsAll.length) ok(`L${lvl}: an ultimate costs more than every ordinary skill`, ultsAll.every((u) => u.cost > costs[costs.length - 1]), { ults: ultsAll.map((u) => u.cost), max: costs[costs.length - 1] });
    ok(`L${lvl}: a refused cast flashes the ST bar, spends nothing, sets no cooldown`, r.refused && !r.refused.ok && r.refused.flashes >= 1 && Math.abs(r.refused.dMp) < 1e-6 && r.refused.cd === 0, r.refused);
    ok(`L${lvl}: stamina flows back slowly in a fight, fast out of one`, r.rates.outRate === CS.STA_OUT_RATE && Math.abs(r.rates.fightRate - r.rates.expectFight) < 1e-6 && r.rates.fightRate < r.rates.outRate / 2, r.rates);
    ok(`L${lvl}: no MP bar, no mana-potion slot; the ST bar shows numbers`, r.hud.mp === false && r.hud.pmp === false && r.hud.sp === true && /campsta/.test(r.hud.cls) && /^\d+\/\d+$/.test(r.hud.num), r.hud);
    ok(`L${lvl}: texts say stamina`, /stamina/i.test(r.text.mana) && !/mana/i.test(r.text.en) && /stamina/i.test(r.text.en) && /green bar/.test(r.text.hint), r.text);
    ok(`L${lvl}: an old save's mana draughts become drachmas once; health kept`, r.refund.mp === 0 && r.refund.hp === 2 && r.refund.drachma > 0 && r.refund.manaRefund === r.refund.drachma, r.refund);
    ok(`L${lvl}: a new hero has no mana potion; a granted one pays drachmas`, r.fresh.mp === 0 && r.fresh.hp === 3 && r.addMp === 0 && r.give[0][0] === 'drachma' && r.give[1][0] === 'potion_hp', { fresh: r.fresh, give: r.give });
    ok(`L${lvl}: no mana potion in loot, shops or quest rewards`, r.loot.mpDrops === 0 && r.shop.shopMp === 0 && r.shop.shopHp > 0 && r.questMp === 0, { loot: r.loot, shop: r.shop, q: r.questMp });
    await A.ctx.close();
  }

  // ---- the numbers a typical build gets (the skills she really owns at that level, the rule's own functions)
  console.log('\nlevel | pool | regen/s fight | skill (cost) | casts from full | seconds of continuous casting | sustained casts/s after | casts in an hour | gate-speed spam would be');
  for (const lvl of [10, 20, 36]) {
    const info = C[lvl].info.filter((x) => !x.ult).sort((a, b) => a.cost - b.cost), ult = C[lvl].info.filter((x) => x.ult).sort((a, b) => a.cost - b.cost);
    const typ = info[Math.floor(info.length / 2)], rows = [['cheapest', info[0]], ['typical', typ], ['dearest', info[info.length - 1]], ...(ult.length ? [['ultimate', ult[0]]] : [])];
    for (const [nm, s] of rows) {
      const m = sim(lvl, s.cost), full = Math.floor(CS.staPool(lvl) / s.cost);
      console.log(`  L${lvl} | ${m.pool} | ${m.rate.toFixed(1)} | ${nm} ${s.id} (${s.cost}) | ${full} | ${m.burstSecs.toFixed(1)} s | ${m.sustained.toFixed(2)} /s | ${m.total} | ${(3600 / .55) | 0}`);
      if (nm === 'typical') {
        ok(`L${lvl}: typical skill: a real burst, then only partial spam, never endless`, full >= 6 && m.burstSecs >= 6 && m.burstSecs <= 60 && m.sustained < 1 / .55 * .5 && m.sustained > 0.05, { full, burst: m.burstSecs, sustained: m.sustained });
      }
      if (nm === 'cheapest') ok(`L${lvl}: even the cheapest skill cannot be cast without end at gate speed`, m.sustained < 1 / .55 * .75, { sustained: m.sustained });
    }
  }

  // ---- ONLINE is untouched
  const O = await openGame(browser, PORT, { mode: 'online', lvl: 40, label: 'online' }); errors.push(...O.errors);
  await quiet(O.page);
  const on = await O.page.evaluate(async () => {
    const g = __g, H = g.hero, p = g.player, { SKILLS } = await import('/js/weapons.js'), sk = await import('/js/skills.js'), R = await import('/js/skillrules.js');
    const out = { campSta: !!g.campSta, regen: !!g.staRegen };
    const vis = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).display !== 'none' : null; };
    out.hud = { mp: vis('#stats .bar.mp'), pmp: vis('.slot.pmp'), cls: document.querySelector('#stats').className };
    const cands = H.skills.map((id) => SKILLS[id]).filter((s) => s && !s.passive && !s.ult && s.mana > 0 && !s.onMove && !s.switchMain && !s.mount && !R.levelLocked(s, H.level));
    out.cands = cands.length; out.tried = [];
    for (const s of cands) { H.cds = {}; H.gcd = 0; p.skillT = -1; p.atk = -1; H.mp = H.maxMp; p.st = p.stMax; const mp0 = H.mp, st0 = p.st; const okc = sk.castSkill(g, s.id); out.tried.push([s.id, okc, mp0 - H.mp, s.mana]); if (okc) { out.cast = { id: s.id, dMp: mp0 - H.mp, dSt: st0 - p.st, cost: s.mana, written: s.manaWritten, rule: R.manaCost(s.manaWritten, s) }; break; } await new Promise((r) => setTimeout(r, 700)); }
    H.cds = {}; H.gcd = 0; p.skillT = -1; H.mp = 0; if (out.cast) { const f = { n: 0 }; const f0 = g.onNoStamina; g.onNoStamina = () => f.n++; out.noMp = { ok: sk.castSkill(g, out.cast.id), flashes: f.n }; g.onNoStamina = f0; }
    const i18n = await import('/js/i18n.js'); out.text = i18n.t(i18n.UI.mana);
    const { isManaPotion } = await import('/js/rpg.js'), P = await import('/js/potions.js');
    out.potions = { isMana: isManaPotion('potion_mp'), stock: P.stockFor(10, true).filter((id) => /^potion_mp/.test(id) || /^potion_both/.test(id)).length };
    const { Hero } = await import('/js/rpg.js'); const h2 = new Hero({ level: 20, items: { potion_mp: 3 } }); out.keeps = h2.count('potion_mp'); out.fresh = new Hero({ bare: true }).count('potion_mp');
    return out;
  });
  console.log('online:', JSON.stringify(on).slice(0, 700));
  // Roy 06.12: the pool grows with every chapter (campsta.js STA_PER_CH); its chapter table is campttk.js POWER
  ok('stamina grows after every chapter (a step up with each chapter done, the prologue and chapter 1 120, chapter 20 about 206), campsta.js CH_LEVEL = campttk.js POWER', CS.CH_LEVEL.every((L, c) => c < 2 || CS.staPool(L) > CS.staPool(CS.CH_LEVEL[c - 1])) && CS.staPool(CS.CH_LEVEL[0]) === 120 && CS.staPool(CS.CH_LEVEL[1]) === 120 && Math.abs(CS.staPool(CS.CH_LEVEL[20]) - 206) <= 1 && Object.values(C).every((x) => x.chTable), CS.CH_LEVEL.map((L) => CS.staPool(L)));
  ok('online: no campSta, mana is still spent by a cast (not stamina)', !on.campSta && !on.regen && on.cast && on.cast.dMp > 0 && Math.abs(on.cast.dMp - on.cast.cost) < 1e-6 && Math.abs(on.cast.dSt) < 1e-6, on.cast);
  ok('online: the cost is still the halved written mana (skillrules.manaCost)', on.cast && on.cast.cost === on.cast.rule, on.cast);
  ok('online: an empty mana bar refuses the cast with no stamina flash', on.noMp && !on.noMp.ok && on.noMp.flashes === 0, on.noMp);
  ok('online: the MP bar and the mana-potion slot are still shown, no campsta class', on.hud.mp === true && on.hud.pmp !== false && !/campsta/.test(on.hud.cls), on.hud);
  ok('online: the word stays Mana; mana potions are still sold and held', on.text === 'Mana' && !on.potions.isMana && on.potions.stock > 0 && on.keeps === 3 && on.fresh === 1, { text: on.text, potions: on.potions, keeps: on.keeps, fresh: on.fresh });
  await O.ctx.close();
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) { ok('test ran to the end', false, String(e.stack || e).slice(0, 600)); }
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
