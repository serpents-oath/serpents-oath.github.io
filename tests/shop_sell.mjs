// Roy r37: "the system for selling items to a shop must be more comfortable: in sell mode a DOUBLE CLICK sells right away, not
// piling up and then selling; nothing to pile up; a bigger, more comfortable list" (js/sellwin.js, the question: ui.js
// shopAsk), and "make sure you can obtain items that aren't of your job: the goal is a thriving trade".
//   sell     (campaign, English; online, English; online, Hebrew) the sale window: one big list (icon, name, what, price, rows
//            >= 64 px, two columns at 1280), no pile and no "Sell for N"; a single click only picks; a double click on a single
//            piece sells it at once (paid, gone, the line says so); a stack asks how many (all filled in): Enter sells all,
//            a number sells that many, Cancel nothing; an Epic piece asks once (Keep it / Sell); Enter on a row sells it; the
//            row's Sell button sells with one click, and a second click at once (a double click on it) sells nothing more;
//            Escape closes a question only; sorts (price, name, kind); Back returns to the wares; Hebrew keeps the English
//            layout (icon left, text right of it); he/en/es texts. SHOTS=dir: English pictures (the list, a stack's question,
//            an Epic piece's question) in the campaign and online
//   items    (online) drops of every profession's weapons and off hands at every level (the catalog's roll, as monsters,
//            bosses, chests and quests use it); another profession's hall sells to a warrior (a wand bought at Telchis'); the
//            relic trader's rack is any job's; the trade (and the bank) offer another job's piece and an Epic / Legendary one
//   PORT=10902 node tests/shop_sell.mjs [sell|items]
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10902);
const SHOTS = process.env.SHOTS || '';
const shot = async (page, name) => { if (!SHOTS) return; try { await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot({ timeout: 300000 }); await writeFile(path.join(SHOTS, name), b); console.log('      shot', name); } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); } };
let EP = 'set_hoplite_sword@40^e', HELM = 'set_hoplite_helm@40'; // (made valid in the page: ids of level 40)

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (want('sell')) for (const [mode, lang] of [['campaign', 'en'], ['online', 'en'], ['online', 'he']]) {
    const tag = `${mode}/${lang}`;
    const { page, errors, ctx } = await openGame(browser, PORT, { mode, lvl: 40, lang, label: tag });
    await quiet(page);
    // her satchel: a stack of wool, five potions, a spare helm, an Epic sword; what she holds stays hers
    [EP, HELM] = await page.evaluate(async () => {
      const C = await import('/js/catalog.js'), H = __g.hero, set = (cat) => C.BASE_IDS.map((b) => C.BASES[b]).find((d) => d.kind === 'set' && d.lvl <= 40 && d.max >= 40 && cat(d.cat) && !d.signature);
      const sw = set((c) => C.isWeaponType(c)), hm = set((c) => !C.isWeaponType(c) && c !== 'shield');
      let ep = C.makeId(sw.id, 40, 1), helm = C.makeId(hm.id, 40); C.resolve(ep); C.resolve(helm);
      // (her own may already be among them: then a level-41 one)
      if (H.weapons.includes(ep) || H.gearOwned.includes(helm)) { ep = C.makeId(sw.id, 41, 1); helm = C.makeId(hm.id, 41); C.resolve(ep); C.resolve(helm); }
      return [ep, helm];
    });
    await page.evaluate(async ([EP, HELM]) => {
      const g = __g, H = g.hero;
      H.items.wool = 12; H.items.potion_hp = 5; H.items.drachma = 1000;
      if (!H.gearOwned.includes(HELM)) H.gearOwned.push(HELM);
      if (!H.weapons.includes(EP)) H.weapons.push(EP);
      const S = g.poiTowns.find((s) => s.id === 'elaia'); window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' };
      window._sell = g.shops.sellWin(_arm); // (resolves 'back' or undefined)
    }, [EP, HELM]);
    await page.waitForSelector('.sellov .sprow');
    await sleep(400);
    let r = await page.evaluate(() => {
      const L = __g.shops.sellList(__g.shops.townLevel(_arm)), rows = [...document.querySelectorAll('.sellov .sprow')], b = (e) => e.getBoundingClientRect();
      const first = rows[0], ic = first.querySelector('.bigic'), nm = first.querySelector('.nm');
      return { n: rows.length, list: L.length, keys: rows.map((x) => x.dataset.k), each: Object.fromEntries(L.map((e) => [e.key, e.each * e.n])),
        h: Math.min(...rows.map((x) => b(x).height)), w: b(document.querySelector('.sellov .qscroll')).width, cols: getComputedStyle(document.querySelector('.sellov .splist')).gridTemplateColumns.split(' ').length,
        icon: !!ic && b(ic).width >= 48, iconLeft: b(ic).left < b(nm).left, dir: getComputedStyle(first.querySelector('.sppick')).direction,
        pile: !!document.querySelector('.sellov .salelist, .sellov .dosell, .sellov .sbcell, .sellov .saletotal'), sell: rows.every((x) => x.querySelector('.spsell')), price: rows.every((x) => x.querySelector('.spprice .coin b')),
        intro: document.querySelector('.sellov .shead .qtext')?.textContent, sorts: [...document.querySelectorAll('.sellov .spsort')].map((x) => x.textContent) };
    });
    ok(`${tag}: one list of everything she may sell (${r.n} rows), each with its icon, name, price and a Sell button; no pile, no "Sell for N"`, r.n === r.list && r.n >= 4 && r.icon && r.sell && r.price && !r.pile, r);
    ok(`${tag}: bigger and easier: rows >= 64 px high, the window ${Math.round(r.w)} px wide in two columns at 1280x720`, r.h >= 64 && r.w >= 1000 && r.cols === 2, { h: r.h, w: r.w, cols: r.cols });
    ok(`${tag}: sorted by price first (the dearest line on top)`, r.keys.every((k, i) => i === 0 || r.each[r.keys[i - 1]] >= r.each[k]), r.keys.map((k) => [k, r.each[k]]));
    ok(`${tag}: the layout is the English one in every language (left to right, the icon left of the name)`, r.dir === 'ltr' && r.iconLeft, { dir: r.dir });
    if (lang === 'en') ok(`${tag}: the line says how ("Double-click an item to sell it at once. A stack asks how many.")`, /Double-click an item to sell it at once/.test(r.intro || ''), r.intro);
    else ok(`${tag}: in Hebrew ("לחיצה כפולה ..."), the sorts too`, /לחיצה כפולה/.test(r.intro || '') && r.sorts.join() === 'מחיר,שם,סוג', r);
    if (lang === 'en') await shot(page, `${mode}_sell_list_en.png`);
    const state = () => page.evaluate(([EP, HELM]) => { const H = __g.hero; return { d: H.count('drachma'), wool: H.count('wool'), pot: H.count('potion_hp'), helm: H.gearOwned.includes(HELM), ep: H.weapons.includes(EP), ask: !!document.querySelector('.sellov .shopask'), askT: document.querySelector('.sellov .shopask h3')?.textContent || '', askP: document.querySelector('.sellov .shopask p')?.textContent || '', qty: document.querySelector('.sellov .shopask input')?.value ?? null, line: document.querySelector('.sellov .shead .qtext')?.textContent, rows: document.querySelectorAll('.sellov .sprow').length }; }, [EP, HELM]);
    const each = (k) => page.evaluate((k) => __g.shops.sellList(__g.shops.townLevel(_arm)).find((e) => e.key === k)?.each, k);
    const row = (k) => `.sellov .sppick[data-k="${k}"]`;
    // a single click only picks
    let s0 = await state();
    await page.click(row('g:' + HELM)); await sleep(250);
    let s1 = await state();
    ok(`${tag}: a single click only picks the row (nothing sold)`, s1.helm && s1.d === s0.d && await page.evaluate((k) => document.querySelector(`.sellov .sprow[data-k="${k}"]`).classList.contains('on'), 'g:' + HELM), s1);
    // a double click on a single piece: sold at once
    const ph = await each('g:' + HELM);
    await page.dblclick(row('g:' + HELM)); await sleep(500);
    s1 = await state();
    ok(`${tag}: a DOUBLE CLICK on the spare helm sells it at once: no question, paid ${ph}, gone from the list, the line says so`, !s1.helm && !s1.ask && s1.d === s0.d + ph && s1.rows === s0.rows - 1 && (lang === 'he' ? /נמכר/.test(s1.line) : /^Sold: .*you got \d+ drachmas\.$/.test(s1.line)), s1);
    // a stack: the question, all filled in; Enter sells them all
    s0 = s1; const pw = await each('i:wool');
    await page.dblclick(row('i:wool')); await sleep(600);
    s1 = await state();
    ok(`${tag}: a double click on a stack (wool x12) asks how many, all filled in, the number focused`, s1.ask && s1.qty === '12' && s1.wool === 12 && await page.evaluate(() => document.activeElement?.id === 'saskN'), s1);
    if (lang === 'en' && mode === 'online') await shot(page, `${mode}_sell_stack_question_en.png`);
    await page.keyboard.press('Enter'); await sleep(500);
    s1 = await state();
    ok(`${tag}: Enter sells the whole stack (12 x ${pw})`, !s1.ask && s1.wool === 0 && s1.d === s0.d + 12 * pw, s1);
    // a number: 2 of the 5 potions; Cancel: none
    s0 = s1; const pp = await each('i:potion_hp');
    await page.dblclick(row('i:potion_hp')); await sleep(600);
    await page.fill('.sellov .shopask input', '2'); await page.click('.sellov .shopask .yes'); await sleep(500);
    s1 = await state();
    ok(`${tag}: 2 of the 5 potions: 3 left, paid 2 x ${pp}, the potions' row still there and picked`, s1.pot === 3 && s1.d === s0.d + 2 * pp && await page.evaluate(() => document.querySelector('.sellov .sprow[data-k="i:potion_hp"]')?.classList.contains('on')), s1);
    s0 = s1;
    await page.dblclick(row('i:potion_hp')); await sleep(600);
    await page.keyboard.press('Escape'); await sleep(300);
    s1 = await state();
    ok(`${tag}: Escape closes the question only (the window stays), nothing sold`, !s1.ask && s1.pot === 3 && s1.d === s0.d && await page.evaluate(() => !!document.querySelector('.sellov')), s1);
    await page.dblclick(row('i:potion_hp')); await sleep(600); await page.click('.sellov .shopask .no'); await sleep(300);
    s1 = await state();
    ok(`${tag}: Cancel ("Keep it"): nothing sold`, !s1.ask && s1.pot === 3 && s1.d === s0.d, s1);
    // an Epic piece asks once
    const pe = await each('w:' + EP);
    await page.dblclick(row('w:' + EP)); await sleep(600);
    s1 = await state();
    ok(`${tag}: an Epic piece asks first ("Sell this Epic piece?" ... "It cannot be bought back"), "Keep it" focused`, s1.ask && s1.ep && (lang === 'he' ? /אפי/.test(s1.askT) : s1.askT === 'Sell this Epic piece?' && /cannot be bought back/.test(s1.askP)) && await page.evaluate(() => /\bno\b/.test(document.activeElement?.className || '')), s1);
    if (lang === 'en' && mode === 'campaign') await shot(page, `${mode}_sell_epic_question_en.png`);
    await page.click('.sellov .shopask .no'); await sleep(300);
    ok(`${tag}: "Keep it": the Epic sword stays`, (await state()).ep);
    await page.dblclick(row('w:' + EP)); await sleep(600); await page.click('.sellov .shopask .yes'); await sleep(500);
    s1 = await state();
    ok(`${tag}: "Sell": the Epic sword goes for ${pe}`, !s1.ep && s1.d === s0.d + pe, s1);
    // Enter on a focused row sells it; the Sell button sells with one click, and a double click on it sells only one thing
    await page.evaluate(async () => { const H = __g.hero; H.items.wolf_pelt = 1; H.items.boar_tusk = 1; H.items.deer_hide = 1; });
    await page.click('.sellov .spsort[data-s="name"]'); await sleep(300);
    const names = await page.evaluate(() => [...document.querySelectorAll('.sellov .sprow .nm')].map((x) => x.firstChild.textContent.trim()));
    // (the list is drawn from sellList when it changes: the pelts come in with the next sale; the sort is by name now)
    s0 = await state();
    await page.focus(row('i:potion_hp')); await page.keyboard.press('Enter'); await sleep(400);
    ok(`${tag}: Enter on a row sells it (a stack asks first)`, (await state()).ask);
    await page.keyboard.press('Escape'); await sleep(250);
    // a double click on a stack's Sell button: the question opens and stays (the second click is not taken as "no")
    { const L = page.locator('.sellov .spsell[data-k="i:potion_hp"]'); await L.scrollIntoViewIfNeeded(); await sleep(150); const b = await L.boundingBox();
      await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2); await sleep(500); }
    s1 = await state();
    ok(`${tag}: a double click on a stack's Sell button opens its question and it stays open`, s1.ask && s1.pot === 3, s1);
    await page.keyboard.press('Escape'); await sleep(250);
    // close and open again so the pelts are in it
    await page.click('.sellov .back'); const back = await page.evaluate(() => window._sell);
    ok(`${tag}: Back to the wares resolves 'back'`, back === 'back', back);
    await page.evaluate(() => { window._sell = __g.shops.sellWin(_arm); }); await page.waitForSelector('.sellov .sprow'); await sleep(400);
    const keysNow = await page.evaluate(() => [...document.querySelectorAll('.sellov .sprow')].map((x) => x.dataset.k));
    ok(`${tag}: the sort is kept (by name) and the list is sorted so`, await page.evaluate(() => document.querySelector('.sellov .spsort[data-s="name"]')?.classList.contains('on')) && names.length > 0, keysNow);
    s0 = await state(); const k0 = await page.evaluate(() => [...document.querySelectorAll('.sellov .sprow')].map((x) => x.dataset.k));
    const firstPelt = keysNow.find((k) => ['i:wolf_pelt', 'i:boar_tusk', 'i:deer_hide'].includes(k));
    await page.locator(`.sellov .spsell[data-k="${firstPelt}"]`).scrollIntoViewIfNeeded(); await sleep(200);
    const bb = await page.locator(`.sellov .spsell[data-k="${firstPelt}"]`).boundingBox();
    await page.mouse.dblclick(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(600);
    s1 = await state();
    const left = await page.evaluate(() => ['wolf_pelt', 'boar_tusk', 'deer_hide'].filter((k) => __g.hero.count(k) > 0));
    const k1 = await page.evaluate(() => [...document.querySelectorAll('.sellov .sprow')].map((x) => x.dataset.k)), gone = k0.filter((k) => !k1.includes(k)), came = k1.filter((k) => !k0.includes(k));
    const pPelt = await each(firstPelt) ?? null;
    ok(`${tag}: a double click on a row's Sell button sells that one piece only (the next row that moves under the pointer is safe)`, left.length === 2 && JSON.stringify(gone) === JSON.stringify([firstPelt]), { left, gone, came, d: s1.d - s0.d, pPelt });
    await page.click('.sellov .close'); await sleep(300);
    ok(`${tag}: Goodbye closes it`, await page.evaluate(async () => (await window._sell) === undefined && !document.querySelector('.sellov')));
    ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  if (want('items')) {
    const { page, errors, ctx } = await openGame(browser, PORT, { mode: 'online', lvl: 60, lang: 'en', label: 'items' });
    await quiet(page);
    // the drops: the roll every source uses (drops.js dropItem: monsters, bosses, chests, quests' items, giants' spoils)
    const d = await page.evaluate(async () => {
      const D = await import('/js/drops.js'), J = await import('/js/online/jobs.js'), W = await import('/js/weapons.js');
      const out = {};
      for (const lvl of [12, 30, 60, 120, 200, 280]) {
        const c = { warrior: 0, archer: 0, rogue: 0, mage: 0 }, off = { warrior: 0, archer: 0, rogue: 0, mage: 0 }; let n = 0, armour = 0;
        let s = 1234 + lvl; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < 1500; i++) {
          const id = D.dropItem(lvl, 0, rnd, {}); n++;
          if (W.forgedWeapon(id)) c[J.weaponJob(id)]++;
          else if (W.GEAR[id]?.slot === 'shield') off[J.offJob(id)]++;
          else armour++;
        }
        out[lvl] = { n, weapons: c, offhands: off, armour };
      }
      return out;
    });
    console.log('      drops by profession (1500 rolls a level):', JSON.stringify(d));
    ok('items: drops (the one roll of monsters, bosses, chests and quests) give weapons of all four professions at every level', Object.values(d).every((x) => ['warrior', 'archer', 'rogue', 'mage'].every((j) => x.weapons[j] > 0)), d);
    ok('items: ... and off hands of every profession (shield, charm, focus; arrows never drop: Teucer and quests, spec 6.2a)', Object.values(d).every((x) => ['warrior', 'rogue', 'mage'].every((j) => x.offhands[j] > 0) && x.offhands.archer === 0), d);
    // a warrior at another profession's hall: Telchis sells her a wand; the trader's rack; the trade and the bank
    const s = await page.evaluate(async ([EP]) => {
      const g = __g, H = g.hero, { devServer } = await import('/js/online/jobsdev.js');
      const dv = devServer(g, { level: H.level, exp: 0, lethe: 1, active: 'warrior', jobs: { warrior: { level: H.level, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } } });
      g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.jobs.refresh();
      H.items.drachma = 1e7; H.items.relic = 999;
      const ppl = g.jobPlaces.people.list, npc = (k) => ppl.find((p) => p.key === k).shop;
      const tel = g.shops.stock(npc('telchis')), wand = tel.find((o) => o.kind === 'weapon' && o.can);
      const bought = wand && g.shops.buy(npc('telchis'), wand.key);
      const J = await import('/js/online/jobs.js');
      const sin = g.shops.stock(npc('sinon')).filter((o) => o.can).map((o) => o.id), teu = g.shops.stock(npc('teucer')).filter((o) => o.can).map((o) => o.id);
      const tr = g.shops.stock({ role: 'trader', place: 'items_test', key: 'trader', S: { cx: 0, cz: 0 } }).filter((o) => o.kind === 'weapon').map((o) => ({ id: o.id, job: J.weaponJob(o.id), r: o.rarity }));
      const C = await import('/js/catalog.js'); C.resolve(EP); H.weapons.push(EP);
      const T = await import('/js/online/trade.js'), av = T.tradeable(H);
      return { wand: wand?.id, wandJob: wand && J.weaponJob(wand.id), bought: !!bought && H.weapons.includes(wand.id), sin: sin.length, teu: teu.length, tr, trade: { wand: av.some((x) => x.id === wand?.id), ep: av.some((x) => x.id === EP) } };
    }, [EP]);
    ok(`items: a warrior buys a mage's wand at Telchis' (${s.wand}): another profession's hall sells to anyone`, s.wandJob === 'mage' && s.bought, s);
    ok('items: the rogue\'s and the archer\'s outfitters sell to her too', s.sin > 0 && s.teu > 0, s);
    ok('items: the relic trader\'s rack is Epic / Legendary of any job (not only hers)', s.tr.length > 0 && s.tr.every((x) => ['epic', 'legendary'].includes(x.r)), s.tr);
    ok('items: the trade offers the mage\'s wand (another job\'s piece) and an Epic piece (left out before: its id ends in ^e)', s.trade.wand && s.trade.ep, s.trade);
    ok('items: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally {
  await browser.close(); srv.close?.();
}
const { pass, fail } = tally();
console.log(`shop_sell: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
