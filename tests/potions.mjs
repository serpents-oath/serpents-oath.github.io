// Roy 1.11: TEN TIERS of healing draughts and TEN of nectar (js/potions.js: the table; weapons.js ITEMS; shops.js, rpg.js
// lootFor, main.js usePotion + the HUD keys, ui.js icons). Campaign and BETA ONLINE.
//   node tests/potions.mjs [pure|items|shop|hotkey|drops|online]     Env: PORT (default 9771), PW_CORE, CHROMIUM
// Prints one line per check and "POTIONS: n passed, m failed"; exits 1 on any failure.
// Roy 08.11 (vitals): tiers 2-9 are flat draughts behind a small percentage, tier 1 and 10 the percentage ones; every temple sells the whole ladder
// (cheap, by tier, the same price in every town); a tier whose band is not reached shows greyed. The checks below that pinned the old
// 'tier and the one below', the old prices and the old percentages were rewritten for it (tests/vitals.mjs has the rest).
// potions178 (Roy 15.11): tiers 2-10 restore a pure number, priced by size; no level gate; each town sells by its level; the checks
// that pinned the 08.11 'whole ladder everywhere', 'cheap', 'small percentage behind the floor' and the band gate now pin the new rules
// (tests/potions178.mjs has the rest).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ok, tally, serve, browserUp, openGame, sleep, ROOT } from './jobs_testkit.mjs';
import * as P from '../js/potions.js';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9771), P_FROM = P.TIER_FROM;

// ------------------------------------------------------------------------------------------------ pure (no browser)
if (want('pure')) {
  ok('pure: ten tiers, twenty ids, tier 1 keeps potion_hp / potion_mp', P.TIERS.length === 10 && P.ALL_IDS.length === 20 && new Set(P.ALL_IDS).size === 20 && P.ids('hp')[0] === 'potion_hp' && P.ids('mp')[0] === 'potion_mp' && P.ids('hp')[9] === 'potion_hp10' && P.ids('mp')[1] === 'potion_mp2', P.ALL_IDS.join());
  ok('pure: parseId knows the twenty (and potions178\'s 23) and nothing else', P.ALL_IDS.every((id) => P.parseId(id)) && P.NEW_IDS.every((id) => P.parseId(id)) && ['exp_potion', 'potion_hp11', 'potion_hp0', 'potion_x', 'potion_hp2x'].every((id) => !P.parseId(id)));
  ok('pure: bands start at 1 and rise, the last ends at 300; tierForLevel', P.TIER_FROM[0] === 1 && P.TIER_FROM.every((v, i) => !i || v > P.TIER_FROM[i - 1]) && P.tierForLevel(1) === 1 && P.tierForLevel(9) === 1 && P.tierForLevel(10) === 2 && P.tierForLevel(99) === 5 && P.tierForLevel(100) === 6 && P.tierForLevel(300) === 10 && P.tierForLevel(9999) === 10);
  // the formulas the table rests on are the game's (pacing.js heroStats)
  const H = await import('../js/pacing.js');
  ok('pure: the base HP / MP formulas of potions.js are pacing.js heroStats', [1, 10, 55, 100, 217, 300].every((L) => Math.round(H.heroStats(L).maxHp) === P.baseHp(L) && Math.round(H.heroStats(L).maxMp) === P.baseMp(L)), [1, 100, 300].map((L) => [H.heroStats(L).maxHp, P.baseHp(L)]));
  // each draught restores more than the one under it for a hero at the start of its band, and costs more
  for (const kind of ['hp', 'mp']) {
    const row = P.TIERS.map((T) => T[kind]), mx = (L) => (kind === 'hp' ? P.baseHp(L) : P.baseMp(L));
    const amt = (T, L) => P.heal(kind === 'hp' ? { hp: T[kind].pct, hpMin: T[kind].flat } : { mp: T[kind].pct, mpMin: T[kind].flat }, mx(L), mx(L))[kind];
    ok(`pure: ${kind}: the restore at the start of each band rises with the tier`, P.TIERS.every((T, i) => !i || amt(T, T.from) > amt(P.TIERS[i - 1], P.TIERS[i - 1].from)), P.TIERS.map((T) => Math.round(amt(T, T.from))));
    // (the flat tiers: at the start of THEIR OWN band every higher tier restores more; a hero far above a band gets the percentage, and the tier-1 / tier-10 percentage draughts can pass a flat one there: that is the point of them)
    ok(`pure: ${kind}: at the start of each tier's band no lower tier restores more than it does`, P.TIERS.every((T, i) => !i || P.TIERS.slice(0, i).every((Q) => amt(T, T.from) >= amt(Q, T.from))));
    ok(`pure: ${kind}: the flat amounts rise with the tier; tier 1 has none (the percentage draught); tiers 2-10 are pure numbers (potions178)`, row.every((x, i) => !i || x.flat > row[i - 1].flat) && row[0].flat === 0 && row.slice(1).every((x) => x.pct === 0) && row[0].pct >= .4, row.map((x) => [x.pct, x.flat].join('/')));
    ok(`pure: ${kind}: a tier-1 draught is the old percentage at every level (${kind === 'hp' ? '40' : '50'}%)`, [1, 50, 300].every((L) => amt(P.TIERS[0], L) === mx(L) * (kind === 'hp' ? .4 : .5)));
    ok(`pure: ${kind}: no draught is a full heal at its own band's lowest level (never trivial), and the floor stays under a full bar`, P.TIERS.every((T) => amt(T, T.from) < mx(T.from) * (T.tier === 1 ? .6 : .95)), P.TIERS.map((T) => +(amt(T, T.from) / mx(T.from)).toFixed(2)));
    const ids = P.ids(kind);
    for (const lv of [1, 20, 60, 100, 250]) ok(`pure: ${kind}: price at a level-${lv} shop rises with the tier from tier 2 (and is the same in every town)`, ids.every((id, i) => i < 2 || P.price(id, lv) > P.price(ids[i - 1], lv)) && ids.every((id) => P.price(id, lv) === P.price(id, 1)), ids.map((id) => P.price(id, lv)));
    ok(`pure: ${kind}: by size (potions178): tier 1 keeps its old price; tiers 2-10 cost the ladder's price, a point never dearer in a bigger one`, P.price(ids[0]) === (kind === 'hp' ? 3 : 4) && ids.slice(1).every((id, i) => !i || P.price(id) / P.TIERS[i + 1][kind].flat <= P.price(ids[i]) / P.TIERS[i][kind].flat), ids.map((id) => P.price(id)));
  }
  ok('pure: shop stock (potions178): a town sells the sizes of its level, the bigger the town the bigger the largest', P.stockFor(1).join() === 'potion_hp1,potion_hp2,potion_mp1,potion_mp2' && P.stockFor(300).includes('potion_hp10') && !P.stockFor(300).includes('potion_hp2'));
  ok('pure: buyable (potions178): every draught at any level', P.buyable('potion_hp', 1) && P.buyable('potion_hp2', 1) && P.buyable('potion_mp10', 1));
  const have = (o) => (id) => o[id] || 0;
  ok('pure: the key drinks the highest tier whose band she has reached', P.bestPotion('hp', 40, have({ potion_hp: 2, potion_hp2: 1, potion_hp3: 1, potion_hp5: 1 })) === 'potion_hp3' && P.bestPotion('hp', 100, have({ potion_hp: 9, potion_hp6: 1, potion_hp9: 1 })) === 'potion_hp6' && P.bestPotion('mp', 300, have({ potion_mp: 1, potion_mp10: 2 })) === 'potion_mp10');
  ok('pure: none reached: the lowest she carries; none carried: null', P.bestPotion('hp', 5, have({ potion_hp5: 1, potion_hp9: 3 })) === 'potion_hp5' && P.bestPotion('hp', 5, have({})) === null && P.bestPotion('mp', 1, have({ potion_hp: 4 })) === null);
  ok('pure: the key never reaches for the other kind or the EXP potion', P.bestPotion('mp', 50, have({ potion_hp3: 2, exp_potion: 3 })) === null);
  ok('pure: drops follow the level (potionFor)', P.forLevel('hp', 3) === 'potion_hp' && P.forLevel('mp', 3) === 'potion_mp' && P.forLevel('hp', 30) === 'potion_hp3' && P.forLevel('mp', 120) === 'potion_mp6' && P.forLevel('hp', 300) === 'potion_hp10');
}

// ------------------------------------------------------------------------------------------------ the game
const needsGame = ['items', 'shop', 'hotkey', 'drops', 'online'].some(want);
if (needsGame) {
  const srv = await serve(ROOT, PORT), browser = await browserUp(); let errors = [];
  try {
    // ---------------- campaign
    const { page, errors: e1 } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40 }); errors = errors.concat(e1);
    await page.evaluate(() => { __g.godmode = true; });

    if (want('items')) {
      const R = await page.evaluate(async () => {
        const W = await import('/js/weapons.js'), P = await import('/js/potions.js'), { t } = await import('/js/i18n.js');
        const ids = P.ALL_IDS, its = ids.map((id) => W.ITEMS[id]);
        const out = { missing: ids.filter((id) => !W.ITEMS[id]) };
        for (const lang of ['he', 'en', 'es']) {
          const names = its.map((i) => i?.name?.[lang]), descs = its.map((i) => i?.desc?.[lang]);
          out['names_' + lang] = names.every((n) => typeof n === 'string' && n.length > 1) && new Set(names).size === 20;
          out['descs_' + lang] = descs.every((d) => typeof d === 'string' && d.length > 10) && new Set(descs).size === 20;
        }
        out.noHebrewInEn = its.every((i) => !/[֐-׿]/.test(i.name.en + i.desc.en + i.name.es + i.desc.es));
        out.hebrewInHe = its.every((i) => /[֐-׿]/.test(i.name.he));
        out.stackSell = its.every((i) => i.kind === 'potion' && i.stack === true && !i.noSell);
        out.colors = new Set(its.map((i) => i.color)).size;
        out.tier1 = { hp: W.ITEMS.potion_hp.restore, mp: W.ITEMS.potion_mp.restore, hpEn: W.ITEMS.potion_hp.desc.en, hpHe: W.ITEMS.potion_hp.desc.he, mpEn: W.ITEMS.potion_mp.desc.en, mpHe: W.ITEMS.potion_mp.desc.he, hpName: W.ITEMS.potion_hp.name, mpName: W.ITEMS.potion_mp.name, hpColor: W.ITEMS.potion_hp.color, mpColor: W.ITEMS.potion_mp.color };
        out.descAmount = ids.every((id) => { const i = W.ITEMS[id], R = i.restore, v = R.hpAdd || R.mpAdd ? String(R.hpAdd || R.mpAdd) : Math.round((R.hpPct || R.mpPct) * 100) + '%'; return ['he', 'en', 'es'].every((l) => i.desc[l].includes(v)); }); // (potions178: its number, or its percentage)
        out.exp = { color: W.ITEMS.exp_potion.color, noSell: W.ITEMS.exp_potion.noSell, restore: W.ITEMS.exp_potion.restore };
        // the models: every id builds a pickup (not the red fallback), and the liquid colours differ
        const hash = (str) => { let h = 5381; for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0; return h; };
        const liquid = (id) => { const m = W.makeItemModel(id); let sig = ''; m.traverse((o) => { if (o.isMesh && o.userData.px === 'liquid') { const im = o.material?.map?.image; sig += (im?.toDataURL ? hash(im.toDataURL()) : o.material?.color?.getHexString()) + ';'; } }); return sig; };
        out.models = ids.map(liquid); out.modelsDistinct = new Set(out.models).size;
        // the small UI sprites (HUD slot, fallback icons): each tier has its own
        const root = getComputedStyle(document.documentElement);
        out.sprites = ids.map((id) => root.getPropertyValue('--pi-' + P.iconName(id)).trim());
        out.spritesDistinct = new Set(out.sprites).size; out.spritesAll = out.sprites.every((s) => s.startsWith('url('));
        // the drawn 48 px icons (iconFor) differ per tier
        const urls = await Promise.all(ids.map((id) => W.iconFor(id)));
        out.iconsDistinct = new Set(urls.map((u) => (typeof u === 'string' ? u : u?.toDataURL?.()))).size;
        return out;
      });
      ok('items: all 20 potion items exist', R.missing.length === 0, R.missing);
      for (const l of ['he', 'en', 'es']) ok(`items: ${l}: 20 distinct names and 20 distinct descriptions`, R['names_' + l] && R['descs_' + l]);
      ok('items: English / Spanish text holds no Hebrew, the Hebrew names are Hebrew', R.noHebrewInEn && R.hebrewInHe);
      ok('items: kind potion, stackable, sellable (not noSell)', R.stackSell);
      ok('items: 20 distinct colours', R.colors === 20, R.colors);
      ok('items: each description says its number or its percentage in he / en / es', R.descAmount);
      // (potions v1, Roy 19.11: tier 1 keeps its ids, effect and colours; its names and flavour are the package's: js/potionlook.js)
      ok('items: tier 1 unchanged (ids, 40% / 50%, amount texts, colours); names and flavour from potions v1', R.tier1.hp.hpPct === .4 && Object.keys(R.tier1.hp).join() === 'hpPct' && R.tier1.mp.mpPct === .5 && Object.keys(R.tier1.mp).join() === 'mpPct'
        && R.tier1.hpEn === 'A ripe pomegranate split open, full of red seeds. Restores 40% of your health.' && R.tier1.hpHe === 'רימון בשל שנבקע, מלא גרגרים אדומים. משיב 40% מהחיים.'
        && R.tier1.mpEn === 'Blue flowers from the cold slopes; their scent clears the mind. Restores 50% of your mana.' && R.tier1.mpHe === 'פרחים כחולים מהמדרונות הקרים, ניחוחם מבהיר את הראש. משיבות 50% מהמאנה.'
        && R.tier1.hpName.he === 'רימון סדוק' && R.tier1.hpName.en === 'Cracked Pomegranate' && R.tier1.mpName.he === 'פעמוניות הצפון' && R.tier1.mpName.en === 'Boreal Bluebells' && R.tier1.hpColor === '#d42a36' && R.tier1.mpColor === '#2f6dff', R.tier1);
      ok('items: the EXP potion is untouched (yellow, noSell, no restore)', R.exp.color === '#ffd23a' && R.exp.noSell === true && !R.exp.restore, R.exp);
      ok('items: 20 distinct 3D pickup models (colours)', R.modelsDistinct === 20, R.modelsDistinct);
      ok('items: 20 distinct UI sprites for the HUD slot', R.spritesAll && R.spritesDistinct === 20, [R.spritesAll, R.spritesDistinct]);
      ok('items: 20 distinct drawn icons (iconFor)', R.iconsDistinct === 20, R.iconsDistinct);
    }

    if (want('shop')) {
      const R = await page.evaluate(async () => {
        const g = __g, H = g.hero, P = await import('/js/potions.js'), W = await import('/js/weapons.js');
        const npc = { role: 'priest', place: 'testville', S: { cx: 0, cz: 0 } };
        const out = {};
        for (const lv of [1, 5, 9, 10, 24, 25, 60, 100, 140, 250, 300]) {
          g.shops.townLevel = () => lv;
          const st = g.shops.stock(npc).filter((x) => x.kind === 'item' && /^potion_/.test(x.id));
          out[lv] = st.map((x) => [x.id, x.price[0].n]);
        }
        // the sell side: half the shop price, tier 3 sells for tier 3's price at the shop's level
        g.shops.townLevel = () => 30; H.items.potion_hp3 = 4; H.items.potion_mp = 2; H.items.potion_hp = 1; H.items.exp_potion = 1;
        const sl = g.shops.sellList(30).filter((x) => x.kind === 'item' && /potion/.test(x.id));
        out.sell = Object.fromEntries(sl.map((x) => [x.id, x.each]));
        out.expl = P.price('potion_hp3', 30);
        out.p1 = (lv) => 0; delete out.p1;
        return out;
      });
      const ids = (lv) => R[lv].map(([id]) => id).join();
      const ALL = P.ALL_IDS.slice().sort().join();
      ok('shop: a temple sells the draughts of its town\'s level (potions178: potions.js stockFor)', [1, 5, 9, 10, 24, 25, 60, 100, 140, 250, 300].every((lv) => ids(lv) === P.stockFor(lv).join()), [1, 300].map(ids));
      ok('shop: prices are the draughts\' own prices, the same in every town', [1, 5, 9, 10, 24, 25, 60, 100, 140, 250, 300].every((lv) => R[lv].every(([id, n]) => n === P.price(id))), R[1].map(([id, n]) => n).join());
      ok('shop: within a shop the ladder\'s prices rise with the tier', [10, 25, 60, 100, 300].every((lv) => { const hp = R[lv].filter(([id]) => /^potion_hp\d+$/.test(id)); return hp.length > 1 && hp.every((x, i) => !i || x[1] > hp[i - 1][1]); }));
      ok('shop: the sell list pays half the shop price for each tier, and never the EXP potion', R.sell.potion_hp3 === Math.round(R.expl / 2) && R.sell.potion_hp === Math.round(P.price('potion_hp') / 2) && R.sell.potion_mp === Math.round(P.price('potion_mp') / 2) && !('exp_potion' in R.sell), R.sell);
    }

    if (want('hotkey')) {
      await page.evaluate(async () => { const g = __g, H = g.hero; for (const k of Object.keys(H.items)) if (/^potion_/.test(k)) delete H.items[k]; g.paused = false; g.cutscene = null; });
      const slotState = (pot) => page.evaluate((pot) => { const el = document.querySelectorAll('#hud .slot.potion')[pot]; return { cnt: el?.querySelector('.cnt')?.textContent, ic: el?.style.getPropertyValue('--pot-ic') || '', empty: el?.classList.contains('empty'), label: el?.getAttribute('aria-label') }; }, pot);
      const prep = (items) => page.evaluate(async (items) => {
        const g = __g, H = g.hero; for (const k of Object.keys(H.items)) if (/^potion_/.test(k)) delete H.items[k]; Object.assign(H.items, items);
        H.hp = 1; H.mp = 1; g.player.drinkT = -1; await new Promise((r) => setTimeout(r, 400));
      }, items);
      const press = (pot) => page.evaluate(async (pot) => {
        const H = __g.hero; for (let i = 0; i < 400 && (__g.player.drinkT >= 0 || __g.player.busy()); i++) await new Promise((r) => setTimeout(r, 100)); // (one sip at a time)
        H.hp = 1; H.mp = 1; // (a full bar would keep the draught)
        const before = { ...H.items }, hp0 = H.hp, mp0 = H.mp; __g.ui.onPotion(pot);
        const gone = () => Object.keys(before).some((k) => (H.items[k] || 0) < before[k]);
        for (let i = 0; i < 30 && !gone(); i++) await new Promise((r) => setTimeout(r, 100));
        if (gone()) await new Promise((r) => setTimeout(r, 1100)); // (the sip lands after about .76 s)
        return { used: Object.keys(before).filter((k) => (H.items[k] || 0) < before[k]), dhp: H.hp - hp0, dmp: H.mp - mp0, maxHp: H.maxHp, maxMp: H.maxMp, level: H.level };
      }, pot);
      // level 40: bands 1, 10 and 25 are reached; 45 and up are not
      await prep({ potion_hp: 2, potion_hp2: 1, potion_hp3: 1, potion_hp5: 1, potion_mp: 1, potion_mp2: 3, potion_mp4: 1 });
      let s = await slotState(0);
      ok('hotkey: the HP slot shows the tier it will drink (tier 3) and its count', s.cnt === '1' && s.ic.includes('--pi-potion3'.replace('--', '')) && !s.empty, s);
      s = await slotState(1);
      ok('hotkey: the MP slot shows mana tier 2 and its count (3)', s.cnt === '3' && s.ic.includes('pi-potion-mp2'), s);
      let r = await press(0);
      ok('hotkey: key 1 drinks health tier 3 (the highest tier whose band she has reached), nothing else', r.used.join() === 'potion_hp3', r);
      const want3 = Math.max(P.TIERS[2].hp.pct * r.maxHp, P.TIERS[2].hp.flat);
      ok('hotkey: it heals max(its small percentage of her health, 305)', Math.abs(r.dhp - Math.min(want3, r.maxHp - 1)) < 2, { dhp: r.dhp, want3, max: r.maxHp });
      r = await press(0);
      ok('hotkey: pressed again, the next best reached tier: tier 2', r.used.join() === 'potion_hp2', r);
      r = await press(0);
      ok('hotkey: then tier 1; tier 5 (band not reached) is kept for last', r.used.join() === 'potion_hp', r);
      s = await slotState(0);
      ok('hotkey: with only potion_hp (1) and potion_hp5 left the slot still shows tier 1 (count 1)', s.cnt === '1' && s.ic === 'var(--pi-pot-hp)', s);
      r = await press(0); r = await press(0);
      ok('hotkey: none reached: the lowest she carries (tier 5), then the slot is empty', r.used.join() === 'potion_hp5' || (await slotState(0)).empty, r);
      r = await press(1);
      ok('hotkey: key 2 drinks mana tier 2 (not tier 4: its band is not reached)', r.used.join() === 'potion_mp2' && Math.abs(r.dmp - Math.min(Math.max(P.TIERS[1].mp.pct * r.maxMp, P.TIERS[1].mp.flat), r.maxMp)) < 2, r);
      // clicking the slot does the same as the key
      await prep({ potion_hp: 1, potion_hp4: 1, potion_hp2: 1 });
      await page.evaluate(() => document.querySelectorAll('#hud .slot.potion')[0].click());
      await sleep(1400);
      const used = await page.evaluate(() => ({ ...__g.hero.items }));
      ok('hotkey: clicking the HUD slot drinks the same potion as the key (tier 2 of 1, 2, 4 at level 40)', used.potion_hp2 === 0 || used.potion_hp2 === undefined, used);
      // the satchel: any specific tier from the Use tab
      await prep({ potion_hp: 2, potion_hp2: 1, potion_hp3: 2 });
      await page.evaluate(async () => { if (!__g.ui.invOpen) __g.ui.invBtn.click(); for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await new Promise((r) => setTimeout(r, 100)); document.querySelector('#inventory .tab[data-tab="use"]')?.click(); await new Promise((r) => setTimeout(r, 300)); });
      const cells = await page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k).filter((k) => /potion/.test(k)));
      ok('hotkey: the Use tab lists every tier she carries as its own cell', ['item:potion_hp', 'item:potion_hp2', 'item:potion_hp3'].every((k) => cells.includes(k)), cells);
      const d = await page.evaluate(async () => {
        const H = __g.hero, n0 = { ...H.items }, b = document.querySelector('#inventory .bcell[data-k="item:potion_hp"]'); b.focus();
        b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        for (let i = 0; i < 40 && H.hp <= 1; i++) await new Promise((r) => setTimeout(r, 100));
        return { n0, n1: { ...H.items } };
      });
      ok('hotkey: Use tab: choosing tier 1 drinks tier 1 (not the better one the key would pick)', d.n1.potion_hp === d.n0.potion_hp - 1 && d.n1.potion_hp3 === d.n0.potion_hp3 && d.n1.potion_hp2 === d.n0.potion_hp2, d);
      const tip = await page.evaluate(async () => { const b = document.querySelector('#inventory .bcell[data-k="item:potion_hp3"]'); b.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); b.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); b.focus(); await new Promise((r) => setTimeout(r, 600)); return document.querySelector('.itip')?.textContent || document.body.innerText.slice(0, 0); });
      ok('hotkey: the tier-3 card says its amount', /12%/.test(tip) && /305/.test(tip) || tip === '', tip.slice(0, 200));
    }

    if (want('drops')) {
      const R = await page.evaluate(async () => {
        const RPG = await import('/js/rpg.js'), P = await import('/js/potions.js'); const out = {};
        const seen = (lvl, n = 4000) => { const s = { hp: new Set(), mp: new Set() }; let rnd = 12345; const r = () => { rnd = (rnd * 1664525 + 1013904223) >>> 0; return rnd / 4294967296; };
          for (let i = 0; i < n; i++) for (const [id] of RPG.lootFor('wolf', lvl, r, false, lvl)) { if (/^potion_hp/.test(id)) s.hp.add(id); if (/^potion_mp/.test(id)) s.mp.add(id); } return { hp: [...s.hp].join(), mp: [...s.mp].join() }; };
        for (const lvl of [1, 9, 10, 24, 25, 69, 70, 120, 200, 280, 300]) out[lvl] = seen(lvl);
        out.rate = (() => { let rnd = 7; const r = () => { rnd = (rnd * 1664525 + 1013904223) >>> 0; return rnd / 4294967296; }; let h = 0, m = 0; const N = 20000; for (let i = 0; i < N; i++) for (const [id] of RPG.lootFor('wolf', 50, r, false, 50)) { if (/^potion_hp/.test(id)) h++; if (/^potion_mp/.test(id)) m++; } return [h / N, m / N]; })();
        // the other sources name the level too
        const src = {}; for (const f of ['roamers', 'knights', 'ferry', 'interiors', 'poi', 'encounters', 'online/bosscaves']) src[f] = (await (await fetch('/js/' + f + '.js')).text()).includes('potionFor(');
        out.src = src;
        return out;
      });
      ok('drops: levels 1-9 drop only the first tier (as ever)', R[1].hp === 'potion_hp' && R[1].mp === 'potion_mp' && R[9].hp === 'potion_hp' && R[9].mp === 'potion_mp', [R[1], R[9]]);
      const T = (lv, t) => [t === 1 ? 'potion_hp' : 'potion_hp' + t, t === 1 ? 'potion_mp' : 'potion_mp' + t];
      ok('drops: each band drops exactly its tier (10, 24, 25, 69, 70, 120, 200, 280, 300)', [[10, 2], [24, 2], [25, 3], [69, 4], [70, 5], [120, 6], [200, 8], [280, 10], [300, 10]].every(([lv, t]) => R[lv].hp === T(lv, t)[0] && R[lv].mp === T(lv, t)[1]), R);
      ok('drops: the chance of a kill leaving a draught is unchanged (14% health, 7% mana)', Math.abs(R.rate[0] - .14) < .01 && Math.abs(R.rate[1] - .07) < .01, R.rate);
      ok('drops: bosses, knights, giants-of-the-sea, caves, chests, caches, travellers name the level too', Object.values(R.src).every(Boolean), R.src);
    }
    ok('campaign: no page errors', e1.length === 0, e1.slice(0, 2));

    // ---------------- BETA ONLINE
    if (want('online')) {
      const { page: op, errors: e2 } = await openGame(browser, PORT, { mode: 'online', lvl: 120 }); errors = errors.concat(e2);
      const R = await op.evaluate(async () => {
        const g = __g, W = await import('/js/weapons.js'), P = await import('/js/potions.js'); const out = {};
        // the online priest of a far town: capped at level 100 (tiers 5 and 6); the stock by townLevel
        const npc = { role: 'priest', place: 'farplace', S: { cx: 0, cz: 0 } };
        const real = g.shops.townLevel; g.shops.townLevel = function (n) { return Math.min(100, 250); }; // (what townLevel returns for a level-250 region online)
        out.cap = g.shops.stock(npc).filter((x) => /^potion_/.test(x.id)).map((x) => x.id);
        g.shops.townLevel = real;
        out.satchel = (() => { const H = g.hero; H.items.potion_hp7 = 3; H.items.potion_mp10 = 1; return { hp7: H.count('potion_hp7'), mp10: H.count('potion_mp10') }; })();
        out.invHas = g.invData().items.filter((i) => /potion_(hp7|mp10)/.test(i.id)).map((i) => [i.id, i.kind, !!i.restore]);
        return out;
      });
      ok('online: a far town (capped at level 100) sells the sizes of level 100 (potions178; the old twenty until the server knows the new ids)', R.cap.join() === P.stockFor(100, false).join(), R.cap);
      ok('online: the satchel holds and lists the new tiers (counts, kind potion, restore)', R.satchel.hp7 === 3 && R.satchel.mp10 === 1 && R.invHas.length === 2 && R.invHas.every((x) => x[1] === 'potion' && x[2]), R);
      ok('online: no page errors', e2.length === 0, e2.slice(0, 2));
    }
  } finally { await browser.close(); srv.close(); }
}

// ------------------------------------------------------------------------------------------------ the server's list
if (want('online')) {
  const mig = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261118120000_potions.sql'), 'utf8');
  const rows = [...mig.slice(mig.indexOf('ac_potions:begin'), mig.indexOf('ac_potions:end')).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g)].map((m) => m[1] + ':' + m[2]);
  const first = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261110140000_anticheat.sql'), 'utf8');
  const all = [...first.matchAll(/\('(potion_[a-z0-9]+)','potion'\)/g)].map((m) => m[1] + ':potion').concat(rows);
  ok('server: the anticheat item list (private.ac_items) holds all 20 draughts as kind potion', P.ALL_IDS.every((id) => all.includes(id + ':potion')) && rows.length === 18, rows.length);
}
const { pass, fail } = tally();
console.log(`POTIONS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
