// ROTATING TOWN STOCK (Roy 20.11, js/shopstock.js + js/shops.js state / buyRotating). Node only, no browser, no server:
//   1. the clock: 4-hour windows on a fixed clock, the grace of 60 s after a change
//   2. the pick: the same for the same (town, window) whatever the order of the catalog, another one in another window and in another
//      town, every level inside the band, the kinds and the jobs mixed
//   3. the catalog's side: nothing that is never rolled (wings, signature pieces, staff pieces), Normal grade, the shops' own price
//   4. the towns: level 119 sells, 120 and above sells nothing; a master's hall, a priest and a trader never; online the town's own
//      level is used, not the fixed shops' cap of 100
//   5. Shops: the merchant's own list is untouched (stock() as before, state() = stock() + the rotating offers), a buy in the window
//      takes the price and gives the piece, a buy of another window / of an item that is not on the shelf is refused and costs nothing
//   node tests/shopstock.mjs
const store = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.location = { search: '', href: 'http://localhost/', hostname: 'localhost', protocol: 'http:' };
globalThis.localStorage ??= store; globalThis.sessionStorage ??= store; globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {}; globalThis.removeEventListener ??= () => {};

const ST = await import('../js/shopstock.js');
const C = await import('../js/catalog.js');
const W = await import('../js/weapons.js');
const D = await import('../js/drops.js');
const R = await import('../js/rpg.js');
const { Shops } = await import('../js/shops.js');
const { STOCK, windowOf, windowEnd, windowOk, bandOf, pickStock, poolRows, stockIds, sellsStock, parseKey } = ST;

let pass = 0, fail = 0;
const ok = (name, cond, info) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, info === undefined ? '' : JSON.stringify(info)); } };
const H4 = 4 * 3600 * 1000;

// ---- 1. the clock
ok('a window is 4 hours and the grace 60 s', STOCK.ms === H4 && STOCK.grace === 60000, STOCK);
ok('windows are cut on a fixed clock (the epoch, UTC)', windowOf(0) === 0 && windowOf(H4 - 1) === 0 && windowOf(H4) === 1 && windowEnd(1) === 2 * H4);
const T0 = 500000 * H4; // the start of window 500000
ok('the current window may be bought, any moment of it', windowOk(500000, T0) && windowOk(500000, T0 + H4 - 1));
ok('the window before: only for the grace', windowOk(499999, T0 + 59000) && windowOk(499999, T0 + 60000) && !windowOk(499999, T0 + 60001));
ok('an older or a future window: never', !windowOk(499998, T0) && !windowOk(500001, T0 + H4 - 1) && !windowOk(0, T0));
ok('keys: r:<window>:<id>', parseKey('r:500000:set_argive_helmet@33')?.win === 500000 && parseKey('r:500000:set_argive_helmet@33').id === 'set_argive_helmet@33' && !parseKey('g:set_argive_helmet') && !parseKey('r:x:y'));

// ---- 2. the pick (pure, on a made-up catalog of four jobs)
const rows = [];
for (const [job, cats] of Object.entries({ warrior: ['sword1', 'axe1', 'shield'], archer: ['bow', 'crossbow'], rogue: ['dagger', 'charm'], wizard: ['wand', 'staff', 'orb'] }))
  for (const cat of cats) for (let L = 1; L < 300; L += 10) rows.push({ base: `x_${job}_${cat}_${L}`, lvl: L, max: L + 9, cat, job });
const band100 = bandOf(100), pA = pickStock(rows, 'rhodos', 500000, band100, 4);
ok('the band round level 100 is 97-105', band100[0] === 97 && band100[1] === 105, band100);
ok('four pieces', pA.length === 4, pA);
ok('deterministic: the same pick again, and with the catalog in another order', JSON.stringify(pickStock(rows, 'rhodos', 500000, band100, 4)) === JSON.stringify(pA) && JSON.stringify(pickStock([...rows].reverse(), 'rhodos', 500000, band100, 4)) === JSON.stringify(pA));
ok('every piece inside the band', pA.every((p) => p.lvl >= 97 && p.lvl <= 105), pA);
const info = (p) => rows.find((r) => r.base === p.base);
ok('four different kinds, no job more than twice', new Set(pA.map((p) => info(p).cat)).size === 4 && Object.values(pA.reduce((m, p) => ({ ...m, [info(p).job]: (m[info(p).job] || 0) + 1 }), {})).every((n) => n <= 2), pA.map((p) => p.base));
let changed = 0, jobsSeen = new Set();
for (let w = 500000; w < 500040; w++) { const a = pickStock(rows, 'rhodos', w, band100, 4), b = pickStock(rows, 'rhodos', w + 1, band100, 4); if (JSON.stringify(a) !== JSON.stringify(b)) changed++; for (const p of a) jobsSeen.add(info(p).job); }
ok('the stock changes with the window (40 changes in a row, at least 38 of them a new shelf)', changed >= 38, changed);
ok('over the windows every job is sold', jobsSeen.size === 4, [...jobsSeen]);
ok('another town, another shelf in the same window', JSON.stringify(pickStock(rows, 'pella', 500000, band100, 4)) !== JSON.stringify(pA));
ok('the top of the band is 119 whatever the town', bandOf(119)[0] === 116 && bandOf(119)[1] === 119 && bandOf(117)[1] === 119 && pickStock(rows, 'kos', 500000, bandOf(117), 6).every((p) => p.lvl <= 119));
ok('a town of level 120 or more has no band and no pick', bandOf(120) === null && bandOf(175) === null && pickStock(rows, 'mykonos', 500000, bandOf(120), 4).length === 0);
ok('a low town starts at level 1', bandOf(2)[0] === 1 && bandOf(2)[1] === 7);

// ---- 3. the real catalog
const P = poolRows(), all = [...P.arms, ...P.armour], def = (r) => C.BASES[r.base];
ok('the pool has weapons / off hands and armour', P.arms.length > 20 && P.armour.length > 20, [P.arms.length, P.armour.length]);
ok('no wings (bosses), no signature piece, no staff piece, nothing retired or never rolled', all.every((r) => { const d = def(r); return !(d.cat === 'wings' && !d.cape) && !d.signature && !d.staffOnly && !d.retired && !d.noRoll; }));
ok('armour on the armour side only', P.armour.every((r) => ['helmet', 'body', 'boots', 'wings'].includes(def(r).cat)) && P.arms.every((r) => !['helmet', 'body', 'boots', 'wings'].includes(def(r).cat)));

// ---- 4. the towns (a made-up level field: a town's level is its x)
R.setRegionLevel((x) => x, null);
const town = (id, lv, big = 2) => ({ id, cx: lv, cz: 0, big });
const npc = (role, S, o = {}) => ({ role, S, place: S?.id, key: S?.id + '_' + role, ...o });
const WIN = 500000;
const smith100 = npc('weaponsmith', town('rhodos', 100)), arm100 = npc('armourer', town('rhodos', 100)), vill = npc('weaponsmith', town('zakros', 78, 1));
const idsS = stockIds(smith100, WIN), idsA = stockIds(arm100, WIN), idsV = stockIds(vill, WIN);
const lvlOf = (id) => C.parseId(id).lvl;
ok('a town of level 100: the weaponsmith shows 4 weapons / off hands, the armourer 4 pieces of armour', idsS.length === 4 && idsA.length === 4 && idsS.every((id) => !['helmet', 'body', 'boots', 'wings'].includes(C.catOf(id))) && idsA.every((id) => ['helmet', 'body', 'boots', 'wings'].includes(C.catOf(id))), [idsS, idsA]);
ok('all of them of level 97-105, Normal grade', [...idsS, ...idsA].every((id) => lvlOf(id) >= 97 && lvlOf(id) <= 105 && C.parseId(id).g === 0), [...idsS, ...idsA].map(lvlOf));
ok('a village (no armourer): 4 + 2 at its weaponsmith, level 75-83', idsV.length === 6 && idsV.every((id) => lvlOf(id) >= 75 && lvlOf(id) <= 83) && idsV.filter((id) => ['helmet', 'body', 'boots', 'wings'].includes(C.catOf(id))).length === 2, idsV);
ok('the same shelf for everyone in the window, another in the next', JSON.stringify(stockIds(smith100, WIN)) === JSON.stringify(idsS) && JSON.stringify(stockIds(smith100, WIN + 1)) !== JSON.stringify(idsS));
ok('level 119 still sells, never above 119', stockIds(npc('weaponsmith', town('t119', 119)), WIN).length === 4 && stockIds(npc('weaponsmith', town('t119', 119)), WIN).every((id) => lvlOf(id) >= 116 && lvlOf(id) <= 119));
for (const lv of [120, 130, 175, 290]) ok(`a town of level ${lv} sells no rotating gear`, !sellsStock(npc('weaponsmith', town('t' + lv, lv))) && stockIds(npc('weaponsmith', town('t' + lv, lv)), WIN).length === 0 && stockIds(npc('armourer', town('t' + lv, lv)), WIN).length === 0);
ok('never at a master\'s hall, a priest, a trader, or a seller with no town', !sellsStock(npc('weaponsmith', town('marathon', 20), { hall: true })) && !sellsStock(npc('priest', town('rhodos', 100))) && !sellsStock(npc('trader', town('rhodos', 100))) && !sellsStock({ role: 'weaponsmith' }));
location.search = '?mode=online';
ok('online: the town\'s own level (105), not the fixed shops\' cap of 100', stockIds(npc('weaponsmith', town('dodona', 105)), WIN).every((id) => lvlOf(id) >= 102 && lvlOf(id) <= 110) && stockIds(npc('weaponsmith', town('dodona', 105)), WIN).length === 4);
ok('online: an early city is never under the monsters at its gate (Athens: 9)', ST.townLevel(town('athenai', 4)) === 9 && ST.townLevel(town('rhodos', 92)) === 92);
location.search = '';
ok('the campaign: the area level as it is', ST.townLevel(town('athenai', 4)) === 4);

// ---- 5. Shops: the list beside it, the buy, the refusal
let clock = WIN * H4 + 1000;
const hero = new R.Hero({ level: 100 }); hero.addItem('drachma', 1000000);
const toasts = [], given = [];
const g = { hero, flags: {}, time: 0, ui: { toast: (x) => toasts.push(x) }, shopClock: () => clock,
  give: (id, n = 1) => { given.push(id); return W.WEAPONS[id] ? hero.addWeapon(id) : hero.addGear(id); } };
const S = new Shops(g);
const own = S.stock(smith100), st = S.state(smith100), rot = st.offers.filter((o) => o.rot != null);
ok('stock() (the merchant\'s own list) holds no rotating offer', own.length > 0 && own.every((o) => o.rot == null && !String(o.key).startsWith('r:')));
ok('state() = the own list, then the rotating offers', JSON.stringify(st.offers.slice(0, own.length).map((o) => [o.key, o.price[0].n])) === JSON.stringify(own.map((o) => [o.key, o.price[0].n])) && rot.length === 4 && st.offers.length === own.length + 4, [own.length, st.offers.length]);
ok('state().rot: the window and the time left in it', st.rot?.win === WIN && st.rot.left === H4 - 1000, st.rot);
ok('the price is the shops\' own for a Normal piece of its level', rot.every((o) => o.price.length === 1 && o.price[0].id === 'drachma' && o.price[0].n === D.drachmaPrice(lvlOf(o.id), { gear: o.kind === 'gear', grade: 0 })), rot.map((o) => [o.id, o.price[0].n]));
ok('every rotating offer is Normal grade', rot.every((o) => (o.rarity || 'common') === 'common'), rot.map((o) => o.rarity));
const tr = S.state(npc('trader', town('rhodos', 100))), pr = S.state(npc('priest', town('rhodos', 100))), hi = S.state(npc('weaponsmith', town('t150', 150)));
ok('a trader, a priest and a town of level 150: no rotating offer, no line', [tr, pr, hi].every((x) => !x.rot && x.offers.every((o) => o.rot == null)));
// a buy in the window
const o1 = rot[0], coins0 = hero.count('drachma');
const r1 = S.buy(smith100, o1.key);
ok('a buy in the window: the price taken, the piece given', !!r1 && hero.count('drachma') === coins0 - o1.price[0].n && given.at(-1) === o1.id && (hero.weapons.includes(o1.id) || hero.gearOwned.includes(o1.id)), [o1.id, coins0 - hero.count('drachma')]);
// the window changes
const coins1 = hero.count('drachma'), n1 = given.length;
clock = (WIN + 1) * H4 + 30000; // 30 s into the next window
const o2 = rot[1];
ok('30 s after the change the old shelf is still honoured (the grace)', !!S.buy(smith100, o2.key) && given.length === n1 + 1 && hero.count('drachma') === coins1 - o2.price[0].n);
clock = (WIN + 1) * H4 + 61000;
const coins2 = hero.count('drachma'), n2 = given.length, t2 = toasts.length;
ok('61 s after the change it is refused: nothing taken, nothing given, the player is told', S.buy(smith100, rot[2].key) === false && hero.count('drachma') === coins2 && given.length === n2 && toasts.length === t2 + 1);
// forged keys in the current window
const cur = windowOf(clock), shelf = stockIds(smith100, cur), other = stockIds(arm100, cur)[0], far = C.makeId(C.BASE_IDS.find((b) => C.BASES[b].lvl >= 200 && !C.BASES[b].signature), 250, 2);
ok('an item that is not on this merchant\'s shelf in this window is refused', !shelf.includes(other) && S.buy(smith100, `r:${cur}:${other}`) === false && S.buy(smith100, `r:${cur}:${far}`) === false && S.buy(smith100, `r:${cur}:nothing`) === false && hero.count('drachma') === coins2 && given.length === n2);
ok('a key of a future window is refused', S.buy(smith100, `r:${cur + 1}:${stockIds(smith100, cur + 1)[0]}`) === false && given.length === n2);
ok('a town of level 150: even a well-formed key is refused', S.buy(npc('weaponsmith', town('t150', 150)), `r:${cur}:${shelf[0]}`) === false && given.length === n2);
ok('the new window\'s shelf is sold', !!S.buy(smith100, `r:${cur}:${shelf[0]}`) && given.at(-1) === shelf[0]);
hero.takeItem('drachma', hero.count('drachma'));
ok('without the coins nothing is given', S.buy(smith100, `r:${cur}:${shelf[1]}`) === false && given.at(-1) === shelf[0]);
// the opening's shopping list: no rotating offer in its shops while it is open
g.flags.tutShop = { place: 'elaia', want: ['sword'], got: {}, said: {}, v: 2 };
ok('the opening\'s shopping: no rotating stock in those shops until the list is done', S.rotating(npc('weaponsmith', town('elaia', 3))).length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
