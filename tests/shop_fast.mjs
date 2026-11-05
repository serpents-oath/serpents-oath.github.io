// Roy 05.11, the shop: (1) selling fast: no window or question pops up while she sells; she clicks SELL again and again with
// the mouse in one spot, each click sells one piece at once with a small "+N" and a coin sound, and the button stays under
// the pointer (campaign and online; online the sales go through the same shops.js sellItems and their save is sent once the
// clicks stop, and when the window closes); (2) buying a piece her job cannot use (another job's weapon or off hand, or her
// own job's piece over her stats): a line on the offer before she buys, and a message (he / en / es) as she buys it; the
// purchase still goes through; (3) drops: monsters and bosses drop other jobs' pieces too (no filter by her job).
//   fast     (campaign/en, online/en, online/he) ten clicks at one spot on a stack's Sell: ten sold, no dialog of any kind
//            (no .shopask, no window.confirm / alert), the button under the pointer all along (elementFromPoint), a "+N"
//            floats up; a single piece's double click sells it and its dead "Sold" button takes the second click; online:
//            no save while she clicks, ONE save (now) after, and the window's close flushes a pending one
//   unfit    (online, a warrior; he / en / es) Telchis' wand and focus carry the unfit line (in the shop's list too); buying
//            the wand goes through and the message pops up over the shop; her own job's piece over her stats says so;
//            her own job's piece she meets, and every campaign offer, carry none
//   drops    (online, a warrior) monsters' and bosses' rolls (drops.js killDrops / bossDrops) give every job's weapons;
//            drops.js has no job filter
//   PORT=10931 node tests/shop_fast.mjs [fast|unfit|drops]      (serves the folder itself: tests/jobs_testkit.mjs)
import { readFileSync } from 'node:fs';
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10931);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const warrior = (page, lvl = 60) => page.evaluate(async (lvl) => {
  const g = __g, H = g.hero, { devServer } = await import('/js/online/jobsdev.js');
  const dv = devServer(g, { level: H.level, exp: 0, lethe: 1, active: 'warrior', jobs: { warrior: { level: lvl, exp: 0, tier: 2, path: null, alloc: {}, frac: 0 } } });
  g.onlineStats.useClient(dv); await g.onlineStats.bind('local'); g.jobs.refresh();
  H.items.drachma = 1e7; H.items.relic = 999;
}, lvl);

try {
  if (want('fast')) for (const [mode, lang] of [['campaign', 'en'], ['online', 'en'], ['online', 'he']]) {
    const tag = `${mode}/${lang}`;
    const { page, errors, ctx } = await openGame(browser, PORT, { mode, lvl: 30, lang, label: tag });
    const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
    await quiet(page);
    // her satchel: 20 wool, a spare cap; online: the server's save and report counted (the page's own, or stand-ins)
    await page.evaluate(() => {
      const g = __g, H = g.hero; H.items.wool = 30; H.items.drachma = 100; H.items.boar_tusk = 1; H.items.wolf_pelt = 1;
      window._saves = []; window._reports = 0; window._shopSaves = 0;
      { const sv0 = g.shops.saveNow.bind(g.shops); g.shops.saveNow = () => { window._shopSaves++; return sv0(); }; }
      if (g.online || new URLSearchParams(location.search).get('mode') === 'online') {
        const on = g.online || (g.online = {}), save0 = on.save?.bind(on);
        on.save = (rec, o = {}) => { window._saves.push({ now: !!o.now, t: performance.now() }); return save0 ? save0(rec, o) : Promise.resolve(); };
        if (!g.onlineRecord) g.onlineRecord = () => ({ stand_in: true });
        const P = g.onlineProgress || (g.onlineProgress = {}), rep0 = P.report?.bind(P);
        P.report = (o) => { window._reports++; return rep0 ? rep0(o) : Promise.resolve(); };
      }
      const S = g.poiTowns.find((s) => s.id === 'elaia'); window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' };
      window._sell = g.shops.sellWin(_arm);
    });
    await page.waitForSelector('.sellov .sprow'); await sleep(400);
    const st = () => page.evaluate(() => ({ d: __g.hero.count('drachma'), wool: __g.hero.count('wool'), ask: !!document.querySelector('.shopask'), saves: window._saves.length, now: window._saves.filter((x) => x.now).length, shop: window._shopSaves }));
    const each = await page.evaluate(() => __g.shops.sellList(__g.shops.townLevel(_arm)).find((e) => e.key === 'i:wool').each);
    const L = page.locator('.sellov .spsell[data-k="i:wool"]'); await L.scrollIntoViewIfNeeded(); await sleep(150);
    const b = await L.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const s0 = await st();
    // ten clicks, as fast as a hand, the mouse never moving; after each: what is under the pointer
    const under = [], gains = [];
    for (let i = 0; i < 10; i++) {
      await page.mouse.click(x, y); await sleep(40);
      under.push(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest?.('.spsell')?.dataset.k || e?.className || null; }, [x, y]));
      gains.push(await page.evaluate(() => document.querySelectorAll('.sellov .spgain').length));
    }
    const s1 = await st();
    ok(`${tag}: ten clicks at one spot on Sell (wool x30) sell ten, one each (${each} drachmas), at once`, s1.wool === 20 && s1.d === s0.d + 10 * each, { s0, s1 });
    ok(`${tag}: no window of any kind: no question in the shop, no browser dialog`, !s1.ask && dialogs.length === 0, { ask: s1.ask, dialogs });
    ok(`${tag}: the Sell button stays under the pointer through every click`, under.every((k) => k === 'i:wool'), under);
    ok(`${tag}: a small "+N" floats up from the button on each sale (and goes)`, gains.some((n) => n > 0) && await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 1000)); return !document.querySelector('.sellov .spgain'); }), gains);
    const line = await page.evaluate(() => document.querySelector('.sellov .shead .qtext')?.textContent || '');
    ok(`${tag}: the line at the top says what was sold (${lang})`, lang === 'he' ? /^נמכר: צמר/.test(line) : /^Sold: Wool, you got \d+ drachmas\.$/.test(line), line);
    if (mode === 'online') {
      // a burst of five clicks as a hand makes them (in the page, 60 ms apart: a slow test page would space real ones out)
      await page.waitForFunction((n) => window._shopSaves > n, s1.shop, { timeout: 10000 }).catch(() => {}); await sleep(800);
      const B = await page.evaluate(async () => {
        const b = document.querySelector('.sellov .spsell[data-k="i:wool"]'), w0 = __g.hero.count('wool'), n0 = window._shopSaves;
        for (let i = 0; i < 5; i++) { b.click(); await new Promise((r) => setTimeout(r, 60)); }
        const mid = window._shopSaves, w1 = __g.hero.count('wool'), t0 = performance.now();
        while (window._shopSaves === mid && performance.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 50));
        const at = Math.round(performance.now() - t0); await new Promise((r) => setTimeout(r, 1500));
        return { sold: w0 - w1, during: mid - n0, after: window._shopSaves - n0, at };
      });
      ok(`${tag}: online: five fast clicks: five sold, no save while she clicked; then ONE save (sent at once) ${B.at} ms after the last`, B.sold === 5 && B.during === 0 && B.after === 1, B);
      ok(`${tag}: online: the purse went with it (the progress report)`, await page.evaluate(() => window._reports > 0));
    }
    // a single piece: a double click sells it; its second click lands on its own dead "Sold" button, never the next row
    const k0 = await page.evaluate(() => [...document.querySelectorAll('.sellov .sprow')].map((r) => r.dataset.k));
    { const T = page.locator('.sellov .spsell[data-k="i:boar_tusk"]'); await T.scrollIntoViewIfNeeded(); await sleep(150); const bt = await T.boundingBox();
      const before = await st(); await page.mouse.dblclick(bt.x + bt.width / 2, bt.y + bt.height / 2); await sleep(300);
      const r = await page.evaluate(([x, y]) => ({ tusk: __g.hero.count('boar_tusk'), pelt: __g.hero.count('wolf_pelt'), keys: [...document.querySelectorAll('.sellov .sprow')].map((r) => r.dataset.k), under: document.elementFromPoint(x, y)?.closest('.spsell'), }), [bt.x + bt.width / 2, bt.y + bt.height / 2]);
      const dead = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y)?.closest('.spsell'); return { k: e?.dataset.k, disabled: !!e?.disabled, text: e?.textContent }; }, [bt.x + bt.width / 2, bt.y + bt.height / 2]);
      ok(`${tag}: a double click on a single piece's Sell sells it alone; its row keeps its place, its button "Sold" and dead`, r.tusk === 0 && r.pelt === 1 && JSON.stringify(r.keys) === JSON.stringify(k0) && dead.k === 'i:boar_tusk' && dead.disabled && (await st()).ask === false, { r: { ...r, under: undefined }, dead, before });
    }
    // online: a sale and the window closed at once: its save goes as it closes (not lost, not waiting)
    if (mode === 'online') {
      await sleep(1500); const n0 = await st();
      await page.evaluate(() => { document.querySelector('.sellov .spsell[data-k="i:wool"]').click(); document.querySelector('.sellov .close').click(); }); await sleep(150);
      const n1 = await st(); await sleep(2000); const n2 = await st();
      ok(`${tag}: online: a sale and Goodbye at once: the save is sent as the window closes (once: none after)`, n1.shop === n0.shop + 1 && n1.now > n0.now && n2.shop === n1.shop, { n0, n1, n2 });
    } else { await page.evaluate(() => document.querySelector('.sellov .close').click()); await sleep(200); }
    ok(`${tag}: the window closed`, await page.evaluate(async () => (await window._sell) === undefined && !document.querySelector('.sellov')));
    ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  if (want('unfit')) {
    for (const lang of ['en', 'he', 'es']) {
      const tag = `online/${lang}`;
      const { page, errors, ctx } = await openGame(browser, PORT, { mode: 'online', lvl: 60, lang, label: tag });
      await quiet(page); await warrior(page);
      const r = await page.evaluate(async () => {
        const g = __g, H = g.hero, ppl = g.jobPlaces.people.list, npc = (k) => ppl.find((p) => p.key === k).shop, J = await import('/js/online/jobs.js');
        const tel = g.shops.stock(npc('telchis'));
        const wand = tel.find((o) => o.kind === 'weapon' && o.can && !o.owned) || tel.find((o) => o.kind === 'weapon' && o.can), off = tel.find((o) => o.kind === 'gear' && o.can && J.offJob(o.id) === 'mage');
        // her own job: a warrior's weapon at her level (over her stats: she has put no points in) and one she meets (level 1)
        const C = await import('/js/catalog.js'), war = (lv) => { const d = C.BASE_IDS.map((b) => C.BASES[b]).find((d) => C.isWeaponType(d.cat) && J.weaponJob(C.makeId(d.id, Math.max(d.lvl, lv))) === 'warrior' && d.lvl <= lv && d.max >= lv && !d.signature); const id = C.makeId(d.id, lv); C.resolve(id); return id; };
        const hi = war(60), lo = war(Math.max(1, 5));
        return { wand: wand && { key: wand.key, id: wand.id, unfit: wand.unfit, can: wand.can, owned: !!wand.owned, n0: H.copies(wand.id) }, off: off && { id: off.id, unfit: off.unfit }, hi: g.jobs.fitNote(hi), lo: g.jobs.fitNote(lo), hiReqs: g.jobs.reqText(hi) };
      });
      const tri = (o) => !!o && ['he', 'en', 'es'].every((k) => typeof o[k] === 'string' && o[k].length > 10);
      ok(`${tag}: Telchis' wand (a mage's) carries the unfit line, in he, en and es (${r.wand?.unfit?.[lang]})`, tri(r.wand?.unfit) && r.wand.can && (lang !== 'en' || /^A Mage's weapon: in your hands, no skills and a weak basic attack\.$/.test(r.wand.unfit.en)), r.wand);
      ok(`${tag}: a mage's off hand (a focus) says it goes on only beside a mage's weapon`, tri(r.off?.unfit) && /Mage's off hand/.test(r.off.unfit.en), r.off);
      ok(`${tag}: her own job's weapon over her stats says what it requires (${r.hiReqs})`, tri(r.hi) && r.hi.en.includes(r.hiReqs) && /can't equip it yet/.test(r.hi.en), r.hi);
      ok(`${tag}: her own job's weapon she can use carries nothing`, r.lo === null, r.lo);
      // the shop: the line on the offer before she buys; the buy goes through; the message pops up over the shop
      await page.evaluate(() => { const g = __g, n = g.jobPlaces.people.list.find((p) => p.key === 'telchis').shop; window._shop = g.shops.open(n); });
      await page.waitForSelector('#shop .offer'); await sleep(300);
      const shown = await page.evaluate((k) => { const b = document.querySelector(`#shop .buy[data-k="${CSS.escape(k)}"]`), li = b?.closest('.offer'); return { note: li?.querySelector('.note.unfit')?.textContent || '', disabled: b?.disabled }; }, r.wand.key);
      ok(`${tag}: the shop's list shows the line on the wand before she buys, and its Buy is open`, shown.note === r.wand.unfit[lang] && shown.disabled === false, shown);
      const d0 = await page.evaluate(() => __g.hero.count('drachma'));
      await page.click(`#shop .buy[data-k="${r.wand.key}"]`); await sleep(250);
      if (r.wand.owned) { await page.click(`#shop .buy[data-k="${r.wand.key}"]`); await sleep(250); } // ("Buy another" asks once more, Roy 27.10 #4)
      const after = await page.evaluate((id) => ({ has: __g.hero.copies(id), d: __g.hero.count('drachma'), toast: document.querySelector('#toast')?.textContent || '', vis: !document.querySelector('#toast')?.classList.contains('hidden'), z: +getComputedStyle(document.querySelector('#toast')).zIndex, shopZ: +getComputedStyle(document.querySelector('#shop')).zIndex, ask: !!document.querySelector('.shopask') }), r.wand.id);
      const head = { en: /^Bought: .+\. Note, it is not for you:/, he: /^קנית: .+\. שימי לב, הוא לא מתאים לך:/, es: /^Comprado: .+\. Ojo, no es para ti:/ }[lang];
      ok(`${tag}: buying it goes through (paid), no question, and the message pops up over the shop: "${after.toast.slice(0, 90)}"`, after.has === r.wand.n0 + 1 && after.d < d0 && !after.ask && after.vis && head.test(after.toast) && after.toast.includes(r.wand.unfit[lang]) && after.z > after.shopZ, after);
      await page.keyboard.press('Escape'); await sleep(200);
      ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 3));
      await ctx.close();
    }
    // the campaign: no jobs, so no offer is ever marked
    const { page, errors, ctx } = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, lang: 'en', label: 'campaign unfit' });
    await quiet(page);
    const c = await page.evaluate(() => { const g = __g, S = g.poiTowns.find((s) => s.id === 'elaia'); return ['armourer', 'weaponsmith', 'trader'].flatMap((role) => g.shops.stock({ role, place: 'elaia', S, key: role })).filter((o) => o.unfit).length; });
    ok('campaign: no shop offer carries an unfit line (no jobs there)', c === 0, c);
    ok('campaign: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  if (want('drops')) {
    const src = readFileSync(new URL('../js/drops.js', import.meta.url), 'utf8');
    ok('drops.js has no job / class filter (no job, weaponJob, offJob, STYLE_JOB in its code)', !/\b(weaponJob|offJob|STYLE_JOB|jobs\.|\.job\b|active)\b/.test(src.replace(/\/\/.*$/gm, '')));
    const { page, errors, ctx } = await openGame(browser, PORT, { mode: 'online', lvl: 60, lang: 'en', label: 'drops' });
    await quiet(page); await warrior(page);
    const d = await page.evaluate(async () => {
      const D = await import('/js/drops.js'), J = await import('/js/online/jobs.js'), W = await import('/js/weapons.js'), H = __g.hero;
      const count = (ids) => { const c = { warrior: 0, archer: 0, rogue: 0, mage: 0, offOther: 0 }; for (const id of ids) { if (W.forgedWeapon(id)) c[J.weaponJob(id)]++; else if (W.GEAR[id]?.slot === 'shield' && J.offJob(id) !== 'warrior') c.offOther++; } return c; };
      const kills = [], bosses = [];
      for (let i = 0; i < 40000; i++) for (const [id] of D.killDrops(60, Math.random, true, H.level)) kills.push(id);
      for (let i = 0; i < 40000; i++) for (const [id] of D.bossDrops('boss', 60, Math.random, H.level)) bosses.push(id);
      return { active: __g.jobs.active, kills: count(kills), bosses: count(bosses), nk: kills.length, nb: bosses.length };
    });
    console.log('      drops for a warrior (elite kills, bosses):', JSON.stringify(d));
    ok(`drops: a warrior's kills drop archers', rogues' and mages' weapons too (${d.nk} items)`, d.active === 'warrior' && d.kills.archer + d.kills.rogue + d.kills.mage > 0 && d.kills.warrior > 0, d.kills);
    ok(`drops: a warrior's bosses (Epic / Legendary) drop other jobs' weapons too (${d.nb} items)`, d.bosses.archer + d.bosses.rogue + d.bosses.mage > 0, d.bosses);
    ok('drops: other jobs\' off hands drop too', d.kills.offOther + d.bosses.offOther > 0, d);
    ok('drops: no page errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
} finally {
  await browser.close(); srv.close?.();
}
const { pass, fail } = tally();
console.log(`shop_fast: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
