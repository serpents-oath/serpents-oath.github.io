// WEAPONS 200, the system side, items 1-2 (Roy 16.11): where the 200 come from, with ?weapons200=1 online, and nothing of it with the
// switch off. Part 1 (node): the city plan of 30-50 (js/weapons200/places.js), its checks and the table place -> what it sells.
// Part 2 (headless Chromium, an online dev start at level 80, js/weapons200/sources.js): no old weapon rolled, dropped, given, crafted
// or on a shelf; the master's village (hall outfitter) sells its class's 1-29; the cities of 30-50 sell the plan; above 50 as today.
// The arrows of the 200 (16.11): the archer master's outfitter, the 30-50 weaponsmiths that sell a bow, every weaponsmith above 50
// (bow or not; by the town's real level, past the shops' cap of 100), each grade where it fits; a buy.
// Part 3: the same page with the switch off (?weapons200=0; ON by default since Roy 16.11): today's catalog, untouched.
//   PW_CORE=<.../playwright-core/index.mjs> PORT=<free port> node tests/wsys_sources.mjs        (SHOT=1 also saves the Delphi weaponsmith)
import { serve, browserUp, openGame, ROOT, ok, tally, sleep } from './jobs_testkit.mjs';
import { cityPlan, planProblems, CITY_BAND, HUBS } from '../js/weapons200/places.js';
import { ROWS } from '../js/weapons200/data.js';
import { arrowPrice } from '../js/weapons200/rules.js';
const AR = Object.fromEntries(ROWS.filter((r) => r.cat === 'arrows').map((r) => [r.base, r]));

// ---- part 1: the plan (weapons only in node: the armour units come from the page's catalog in part 2)
const wpnUnits = ROWS.filter((r) => r.cat !== 'arrows' && r.lvl >= 30 && r.lvl <= 50).map((r) => ({ key: r.base, lvl: r.lvl, kind: r.cls + ':' + r.cat, weapon: true }));
const p1 = cityPlan(wpnUnits);
ok('node: the 200 of 30-50 split over the market cities with no problem', planProblems(wpnUnits, p1).length === 0, planProblems(wpnUnits, p1));
ok('node: deterministic (the same plan twice, in another order)', JSON.stringify(cityPlan([...wpnUnits].reverse())) === JSON.stringify(p1));
ok('node: only the market cities of 30-50', Object.keys(p1).every((c) => CITY_BAND[c]));

const PORT = +(process.env.PORT || 9000 + Math.floor(Math.random() * 900));
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  // ---- part 2: the switch on
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 80, label: 'wsys-on', q: '&weapons200=1' });
  await page.waitForFunction(() => !!__g.weapons200?.sources && !!__g.shops, null, { timeout: 120000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const R = await page.evaluate(async () => {
    const g = __g, S = g.weapons200.sources, C = await import('/js/catalog.js'), Dr = await import('/js/drops.js'), W = await import('/js/weapons.js');
    const D = await import('/js/weapons200/data.js'), clsOf = Object.fromEntries(D.ROWS.map((r) => [r.base, r.cls])), T = await import('/js/terrain.js'), Cr = await import('/js/online/craft/index.js'), CD = await import('/js/online/craft/data.js'), P = await import('/js/weapons200/places.js');
    S.sweep();
    const isW = (id) => !!C.parseId(id)?.def?.w200, cat = (id) => C.catOf(id), rnd = ((s) => () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296))(7);
    const out = {};
    out.oldRollable = C.BASE_IDS.filter((b) => { const d = C.BASES[b]; return !d.w200 && !d.staffOnly && !C.BASES[b].noRoll && ['sword1', 'axe1', 'sword2', 'axe2', 'spear2', 'dualSword', 'dualAxe', 'bow', 'greatbow', 'dagger', 'rogPair', 'charm', 'wand', 'staff', 'focus', 'shield'].includes(d.cat) && !!S.oldInfo(b); });
    out.kept = ['village_blade', 'village_spear', 'village_axe'].map((b) => [b, !!C.BASES[b]?.retired, S.swapOf(b)]);
    out.rolls = {};
    for (const L of [12, 20, 40, 80, 150, 250]) { const r = []; for (let i = 0; i < 40; i++) { const id = C.rollItem(L, rnd, { kind: 'weapon' }); r.push(id); } out.rolls[L] = { n: r.length, w200: r.filter(isW).length, other: [...new Set(r.filter((x) => !isW(x)))].slice(0, 4) }; }
    out.drops = {};
    for (const L of [3, 8, 20, 60, 200]) { const r = []; for (let i = 0; i < 40; i++) { const id = Dr.dropItem(L, 0, rnd, { kind: 'weapon' }); r.push(S.swapOf(id)?.id || id); } out.drops[L] = r.filter((x) => !isW(x) && !(C.parseId(x) && !C.parseId(x).def.w200 && !S.oldInfo(x))).slice(0, 4); }
    // give: an old id -> its counterpart (a pair: two), a quiet (GM / staff) give as typed
    const H = g.hero, cnt = (id) => (H.weapons.includes(id) || H.gearOwned.includes(id) ? 1 : 0) + (H.spare?.[id] || 0);
    const old1 = C.makeId('set_hunt_sword1', 12, 1), m1 = S.swapOf(old1), pair = C.BASE_IDS.find((b) => C.BASES[b].cat === 'dualSword' && C.BASES[b].lvl <= 40 && C.BASES[b].max >= 40), oldP = C.makeId(pair, 40, 0), mP = S.swapOf(oldP);
    const b1 = cnt(m1.id); g.give(old1, 1); const a1 = cnt(m1.id);
    const bP = cnt(mP.id); g.give(oldP, 1); const aP = cnt(mP.id);
    const q = C.makeId('set_hunt_sword1', 14, 0); C.resolve(q); g.give(q, 1, true); const qOwned = H.weapons.includes(q);
    out.give = { old1, m1, b1, a1, ownsOld: H.weapons.includes(old1), oldP, mP, bP, aP, quietTyped: qOwned };
    // equip of the old id she was given -> the counterpart
    g.player.equip(old1); out.equip = { asked: old1, wearing: H.weapon, want: m1.id };
    // craft: each recipe's weapon pieces
    out.craft = CD.RECIPES.slice(0, 8).map((Rc) => { const ps = Cr.recipePieces(Rc); return { r: Rc.id, lvl: Rc.lvl, weapons: ps.filter((p) => !['helmet', 'body', 'boots', 'wings'].includes(p.cat)).map((p) => p.id), oldOnes: ps.filter((p) => S.oldInfo(p.id)).map((p) => p.id) }; });
    // the shops
    const stock = (npc) => g.shops.stock(npc).filter((o) => o.kind === 'weapon' || o.kind === 'gear');
    const town = (place, role) => ({ key: place + '_' + role, role, place, S: { id: place, cx: T.PLACES[place].x, cz: T.PLACES[place].z } });
    const lvOf = (id) => C.parseId(id)?.lvl ?? W.itemLevel(W.WEAPONS[id] || W.GEAR[id] || {});
    const sum = (list) => list.map((o) => `${o.id}${isW(o.id) ? '' : '*'}`);
    out.halls = {};
    for (const [hall, job] of [['marathon', 'warrior'], ['grove', 'archer'], ['den', 'rogue'], ['hecate', 'mage']]) {
      const o = stock({ key: 'x', role: 'job_outfitter', place: 'hall_' + hall, hall, job }), cl = stock({ key: 'y', role: 'job_clothier', place: 'hall_' + hall, hall, job });
      out.halls[hall] = { job, w200: o.filter((x) => isW(x.id)).map((x) => [x.id, lvOf(x.id), clsOf[C.parseId(x.id).def.id]]), old: o.filter((x) => S.oldInfo(x.id)).map((x) => x.id), clothes: cl.map((x) => [x.id, lvOf(x.id)]) };
    }
    out.cities = {};
    for (const c of ['kirrha', 'delphoi', 'naupaktos', 'olympia', 'sparta', 'gytheion', 'pylos', 'elaia', 'knossos']) {
      const w = stock(town(c, 'weaponsmith')), a = T.PLACES[c].kind !== 'village' ? stock(town(c, 'armourer')) : [];
      out.cities[c] = { lv: g.shops.townLevel(town(c, 'weaponsmith')), weaponsmith: sum(w), armourer: sum(a), old: [...w, ...a].filter((x) => S.oldInfo(x.id)).map((x) => x.id) };
    }
    const tr = stock(town('sparta', 'trader')); out.trader = { lv: H.level, offers: sum(tr), old: tr.filter((x) => S.oldInfo(x.id)).map((x) => x.id) };
    // the arrows of the 200 (the coordinator's decision 16.11): the archer master's outfitter, every weaponsmith that sells a bow /
    // crossbow of the 200, each grade where its level fits; a buy in the dev start (no character: from the satchel)
    const AR = Object.fromEntries(D.ROWS.filter((r) => r.cat === 'arrows').map((r) => [r.base, r])), bowCat = (id) => ['bow', 'crossbow'].includes(D.BY_BASE.get(C.parseId(id)?.base || id)?.cat);
    const arrowsAt = (npc) => g.shops.stock(npc).filter((o) => o.w200arrows).map((o) => ({ base: o.id, lvl: AR[o.id]?.lvl, each: o.price[0].n, qmax: o.qmax, can: o.can, key: o.key }));
    out.arrows = { lv: H.level, halls: {}, cities: {} };
    for (const [hall, job] of [['marathon', 'warrior'], ['grove', 'archer'], ['den', 'rogue'], ['hecate', 'mage']]) out.arrows.halls[hall] = arrowsAt({ key: 'x', role: 'job_outfitter', place: 'hall_' + hall, hall, job });
    for (const c of ['kirrha', 'delphoi', 'naupaktos', 'olympia', 'sparta', 'gytheion', 'pylos', 'elaia', 'knossos']) {
      const npc = town(c, 'weaponsmith');
      out.arrows.cities[c] = { lv: g.shops.townLevel(npc), bow: g.shops.stock(npc).some((o) => !o.w200arrows && bowCat(o.id)), band: !!P.CITY_BAND[c], arrows: arrowsAt(npc) };
    }
    // a high town (real level above the online shops' cap of 100): its arrows by the real level, everything else still capped
    const R0 = await import('/js/rpg.js'), realOf = (c) => Math.max(1, Math.round(R0.regionLevel(T.PLACES[c].x, T.PLACES[c].z)));
    const hi = Object.keys(T.PLACES).filter((c) => T.PLACES[c].kind !== 'hall' && realOf(c) >= 140).sort((a, b) => realOf(b) - realOf(a))[0];
    if (hi) { const npc = town(hi, 'weaponsmith'); out.arrows.high = { place: hi, real: realOf(hi), lv: g.shops.townLevel(npc), arrows: arrowsAt(npc), maxOther: Math.max(0, ...stock(npc).filter((o) => !o.w200arrows).map((o) => lvOf(o.id))) }; }
    const grove = { key: 'x', role: 'job_outfitter', place: 'hall_grove', hall: 'grove', job: 'archer' }, A10 = 'sa_wpn_0114';
    H.w200arrows = { ...(H.w200arrows || {}), [A10]: 480 };
    const dr0 = H.count('drachma'); if (dr0 < 100) H.addItem?.('drachma', 100 - dr0);
    const d0 = H.count('drachma'), o10 = arrowsAt(grove).find((x) => x.base === A10);
    const st = await g.shops.buy(grove, 'w200a:' + A10, 50);
    out.buy = { qmax: o10?.qmax, each: o10?.each, d0, d1: H.count('drachma'), n1: H.w200arrows[A10], item: H.gearOwned.some((x) => C.parseId(x)?.base === A10 || x === A10), state: !!st,
      full: arrowsAt(grove).find((x) => x.base === A10), again: await g.shops.buy(grove, 'w200a:' + A10, 5) };
    const pl = S.plan(); out.plan = pl.plan; out.problems = P.planProblems(pl.units, pl.plan);
    out.units = pl.units.map((u) => [u.key, u.lvl, u.kind, u.weapon]);
    return out;
  });
  ok('on: no replaced base can roll', R.oldRollable.length === 0, R.oldRollable.slice(0, 5));
  ok('on: the three starting weapons stay (not retired, no counterpart)', R.kept.every(([, ret, m]) => !ret && !m), R.kept);
  for (const [L, r] of Object.entries(R.rolls)) ok(`on: a weapon rolled at level ${L} is one of the 200`, r.n === 0 || r.w200 === r.n || (r.w200 === 0 && r.n === 0), r);
  for (const [L, bad] of Object.entries(R.drops)) ok(`on: a weapon dropped at level ${L} is (or is given as) one of the 200`, bad.length === 0, bad);
  ok('on: an old weapon given -> its counterpart, the old id never owned', R.give.a1 === R.give.b1 + 1 && !R.give.ownsOld, R.give);
  ok('on: a pair given -> two of its one-hander', R.give.aP === R.give.bP + 2, [R.give.oldP, R.give.mP, R.give.bP, R.give.aP]);
  ok('on: a quiet give (GM / staff grant) as typed', R.give.quietTyped);
  ok('on: equipping the old id puts on its counterpart', R.equip.wearing === R.equip.want, R.equip);
  ok('on: every recipe makes the 200 of its level, no old weapon', R.craft.every((c) => !c.oldOnes.length && c.weapons.length), R.craft.map((c) => `${c.r}@${c.lvl}: ${c.weapons.join(' ')}`));
  for (const [h, x] of Object.entries(R.halls)) {
    const cls = { warrior: 'warrior', archer: 'archer', rogue: 'rogue', mage: 'wizard' }[x.job];
    ok(`on: ${h} (the ${x.job}'s master) sells its class's 200 of 1-29 and no old weapon`, x.w200.some(([, L]) => L <= 29) && x.w200.every(([, , c]) => c === cls) && !x.old.length, { n: x.w200.length, low: x.w200.filter(([, L]) => L <= 29).map(([id, L]) => id + '@' + L), old: x.old });
  }
  ok('on: the plan of the page (weapons and today\'s armour) has no problem', R.problems.length === 0, R.problems);
  for (const c of Object.keys(R.plan)) {
    const want = new Set(R.plan[c]), got = new Set([...R.cities[c].weaponsmith, ...R.cities[c].armourer].map((s) => s.replace(/\*$/, '')));
    ok(`on: ${c} sells its share of the plan and no old weapon`, [...want].every((k) => got.has(k)) && !R.cities[c].old.length, { lv: R.cities[c].lv, plan: want.size, missing: [...want].filter((k) => !got.has(k)).slice(0, 5) });
  }
  ok('on: a town of tier 1 sells no weapon of 1-50 at its weaponsmith (the master\'s village and the cities do)', !R.cities.elaia.weaponsmith.some((s) => /sa_wpn_/.test(s)) && !R.cities.elaia.old.length, R.cities.elaia);
  ok('on: above 50 (Knossos) the rack and shields are the 200, no old weapon', !R.cities.knossos.old.length && R.cities.knossos.weaponsmith.some((s) => /sa_wpn_/.test(s)), R.cities.knossos.weaponsmith);
  ok('on: the trader (level 80) offers the 200, no old weapon', !R.trader.old.length && R.trader.offers.some((s) => /sa_wpn_/.test(s)), R.trader);
  const A = R.arrows, fits = (r, L) => r.lvl <= L + 5 && (AR[r.base]?.max ?? 0) >= L - 10;
  ok('on: the archer master\'s outfitter sells the arrows of 10 and 20, and (at 80) the grade round her level', ['sa_wpn_0114', 'sa_wpn_0115', 'sa_wpn_0117'].every((b) => A.halls.grove.some((x) => x.base === b)) && A.halls.grove.every((x) => x.lvl <= 29 || fits(x, A.lv)), A.halls.grove);
  ok('on: the other masters\' outfitters sell no arrows', ['marathon', 'den', 'hecate'].every((h) => !A.halls[h].length), A.halls);
  ok('on: the price an arrow is the game\'s (rules.js arrowPrice)', Object.values(A.halls).flat().concat(Object.values(A.cities).flatMap((c) => c.arrows)).every((x) => x.each === arrowPrice(x.lvl)));
  for (const [c, x] of Object.entries(A.cities)) {
    const want = [...(x.band && x.bow ? ['sa_wpn_0116'] : []), ...(x.lv > 50 ? ROWS.filter((r) => r.cat === 'arrows' && r.lvl > 50 && r.lvl <= x.lv && r.max >= x.lv).map((r) => r.base) : [])];
    ok(`on: ${c} (level ${x.lv}${x.band ? ', a city of 30-50' : ''}, ${x.bow ? 'sells a bow' : 'no bow'}) sells the arrows ${want.join(' ') || 'none'}`, JSON.stringify(x.arrows.map((a) => a.base).sort()) === JSON.stringify(want.sort()), x.arrows);
  }
  ok('on: some city weaponsmith of 30-50 sells a bow and the arrows of 40', Object.values(A.cities).some((x) => x.band && x.bow && x.arrows.length));
  { const h = A.high, want = h ? ROWS.filter((r) => r.cat === 'arrows' && r.lvl > 50 && r.lvl <= h.real && r.max >= h.real).map((r) => r.base) : [];
    ok(`on: a high town (${h?.place}, real level ${h?.real}, its shops capped at ${h?.lv}) sells the arrows of its real level (${want.join(' ')}), every other item still by the cap (≤ ${h?.lv} + 4, the shields' "a little above")`, !!h && h.lv <= 100 && want.length === 1 && AR[want[0]].lvl >= 140 && JSON.stringify(h.arrows.map((a) => a.base)) === JSON.stringify(want) && h.maxOther <= h.lv + 4, h); }
  ok('on: above 50 a weaponsmith sells its grade whatever its rack (Knossos, level ' + A.cities.knossos.lv + (A.cities.knossos.bow ? ', a bow' : ', no bow') + ')', A.cities.knossos.lv > 50 && A.cities.knossos.arrows.length > 0, A.cities.knossos);
  ok(`on: a buy (dev start): 480 + 50 asked -> 500, ${R.buy.each} an arrow taken from the purse, the item owned; then full`, R.buy.qmax === 20 && R.buy.n1 === 500 && R.buy.d1 === R.buy.d0 - 20 * R.buy.each && R.buy.item && R.buy.state && R.buy.full && R.buy.full.can === false && R.buy.again === false, R.buy);
  ok('on: no page error', !errors.length, errors.slice(0, 3));
  // the table: place -> what it sells (30-50)
  const U = new Map(R.units.map(([k, L, kind, w]) => [k, { L, kind, w }]));
  console.log('\nTHE CITY PLAN (30-50): place -> what it sells (weapons at the weaponsmith; armour at the armourer, in a village at its weaponsmith)');
  for (const c of Object.keys(R.plan)) {
    const ks = R.plan[c], hub = HUBS.find((h) => h.city === c);
    const byL = {}; for (const k of ks) { const u = U.get(k); (byL[u.L] ||= []).push(u.w ? u.kind.split(':')[1] : u.kind); }
    console.log(`  ${c.padEnd(10)} band ${CITY_BAND[c].join('-')}${hub ? `  HUB ${hub.from}-${hub.to}` : ''}  ${ks.length} items`);
    for (const L of Object.keys(byL).sort((a, b) => a - b)) console.log(`     ${L}: ${byL[L].sort().join(', ')}`);
  }
  console.log('\nTHE MASTERS\' VILLAGES (1-29, the outfitter):');
  for (const [h, x] of Object.entries(R.halls)) console.log(`  ${h.padEnd(9)} ${x.job.padEnd(8)} ${x.w200.filter(([, L]) => L <= 29).map(([id, L]) => `${id.replace(/@.*/, '')}@${L}`).join(' ')}`);
  if (process.env.SHOT) {
    await page.evaluate(() => { const T = __g; return import('/js/terrain.js').then((Tm) => { const npc = { key: 'delphoi_weaponsmith', role: 'weaponsmith', place: 'delphoi', S: { id: 'delphoi', cx: Tm.PLACES.delphoi.x, cz: Tm.PLACES.delphoi.z } }; T.ui.openShop(T.shops.state(npc)); }); });
    await sleep(1200); await page.screenshot({ path: process.env.SHOT });
  }
  await page.context().close();

  // ---- part 3: the switch off: today's catalog, nothing retired, no sources hook
  const off = await openGame(browser, PORT, { mode: 'online', lvl: 80, label: 'wsys-off', q: '&weapons200=0' }); // ON by default since Roy 16.11: off = ?weapons200=0
  const O = await off.page.evaluate(async () => {
    const C = await import('/js/catalog.js');
    return { api: !!__g.weapons200?.sources, gone: C.BASE_IDS.filter((b) => C.BASES[b].w200gone).length, retired: C.BASE_IDS.filter((b) => C.BASES[b].retired).length, hunt: !!C.BASES.set_hunt_sword1?.noRoll };
  });
  ok('off: no sources, nothing retired by the 200, the old weapons roll as today', !O.api && O.gone === 0 && !O.hunt, O);
  await off.page.context().close();
} finally { await browser.close(); srv.close?.(); }
const t = tally(); console.log(`WSYS SOURCES: ${t.pass} passed, ${t.fail} failed`);
