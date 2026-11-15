// shop174 (Roy 14.11): Power stands out in the stats window; an item's level a little bolder; everything is bought whatever her
// level (weapons, gear: wearing still waits, the row says "Requires level N" in he/en/es); a skill bought leaves the shop's list.
//   campaign (en)  the armourer, the weaponsmith and the priest of Elaia at level 1: pieces above her level are sold and marked,
//                  one bought is hers but not worn (canWear / canWield refuse); the draughts wait for no level (potions178); a skill
//                  bought is gone from the priest's list, one above her level still waits
//   online (he)    the warrior's hall: Enyo sells a job-1 skill, and it is gone from her list; the outfitter sells pieces above
//                  her level, marked; the stats window's Power line is ember-coloured (computed style); the pictures
//   PORT=9174 PW_CORE=.../playwright-core/index.mjs node tests/shop174.mjs [campaign|online]   (serves this folder itself)
//   SHOTS=<dir> for the pictures (default: the scratchpad); they are written as JPEG
import { ok, tally, serve, browserUp, openGame, quiet, freshServer, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9174);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/shop174';
const jpg = async (page, name, clip) => {
  try { await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot({ type: 'jpeg', quality: 82, timeout: 180000, animations: 'disabled', ...(clip ? { clip } : {}) }); await writeFile(path.join(SHOTS, name), b); console.log('      shot', name, Math.round(b.length / 1024) + ' KB'); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
};
const box = (page, sel, pad = 10) => page.evaluate(([sel, pad]) => { const r = document.querySelector(sel)?.getBoundingClientRect(); if (!r) return null; const x = Math.max(0, r.left - pad), y = Math.max(0, r.top - pad); return { x, y, width: Math.min(innerWidth - x, r.width + 2 * pad), height: Math.min(innerHeight - y, r.height + 2 * pad) }; }, [sel, pad]);

const server = await serve(ROOT, PORT);
const browser = await browserUp();
try {
  if (want('campaign')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 1, w: 1280, h: 720, label: 'campaign' });
    await quiet(page);
    const r = await page.evaluate(() => {
      const g = __g, H = g.hero; g.godmode = true; H.level = 1; H.noLocks = false; H.addItem('drachma', 500000);
      const S = g.poiTowns.find((s) => s.id === 'elaia'), arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' }, ws = { role: 'weaponsmith', place: 'elaia', S, key: 'weaponsmith' }, pr = { role: 'priest', place: 'elaia', S, key: 'priest' };
      window._shop = { arm, ws, pr };
      const gear = g.shops.stock(arm).filter((o) => o.kind === 'gear' && o.min > H.level);
      const weap = g.shops.stock(ws).filter((o) => o.kind === 'weapon' && o.min > H.level);
      const pots = g.shops.stock(pr).filter((o) => o.kind === 'item' && /^potion_/.test(o.id)); // (potions178, Roy 15.11: every draught is sold at any level)
      const o = gear.find((x) => !x.owned), d0 = H.count('drachma'), res = o ? !!g.shops.buy(arm, o.key) : false, slot = o && o.slot, paid = d0 - H.count('drachma');
      const w = weap.find((x) => !x.owned), d1 = H.count('drachma'), wres = w ? !!g.shops.buy(ws, w.key) : false;
      return {
        gear: gear.map((x) => ({ id: x.id, min: x.min, can: x.can, note: x.note })), weap: weap.map((x) => ({ id: x.id, min: x.min, can: x.can, note: x.note?.en })), pots: pots.map((x) => ({ id: x.id, can: x.can })),
        bought: o && { id: o.id, res, paid, price: o.price[0].n, owned: H.gearOwned.includes(o.id), worn: H.gear[slot] === o.id, canWear: H.canWear(o.id), wear: H.wear(o.id, slot), why: H.lastRefusal },
        wbought: w && { id: w.id, res: wres, paid: d1 - H.count('drachma'), owned: H.weapons.includes(w.id), inHand: H.weapon === w.id, canWield: H.canWield(w.id) },
      };
    });
    ok('campaign: the armourer offers pieces above level 1, every one can be bought', r.gear.length > 0 && r.gear.every((x) => x.can), r.gear.slice(0, 3));
    ok('campaign: their line says "Requires level N" in he / en / es', r.gear.every((x) => x.note?.en === `Requires level ${x.min}` && x.note?.he === `דורש רמה ${x.min}` && x.note?.es === `Requiere nivel ${x.min}`), r.gear[0]?.note);
    ok('campaign: a piece above her level is bought: paid, hers, not worn, and wearing it is refused (needLevel)', r.bought && r.bought.res && r.bought.paid === r.bought.price && r.bought.owned && !r.bought.worn && !r.bought.canWear && r.bought.wear === null && r.bought.why === 'needLevel', r.bought);
    ok('campaign: the weaponsmith sells a weapon above her level too (marked), not put in her hand, canWield false', r.weap.length > 0 && r.weap.every((x) => x.can && /^Requires level/.test(x.note)) && r.wbought?.res && r.wbought.owned && !r.wbought.inHand && !r.wbought.canWield, { weap: r.weap.slice(0, 2), w: r.wbought });
    ok('campaign: the draughts wait for no level (potions178, Roy 15.11: was "the higher tiers wait")', r.pots.length > 0 && r.pots.every((x) => x.can), r.pots.slice(0, 3));
    const s = await page.evaluate(() => {
      const g = __g, H = g.hero, pr = _shop.pr;
      H.skills = ['charge']; H.level = 1; // (the dev start knows every skill: a hero who knows one, so the priest has some to teach)
      const hi = g.shops.stock(pr).filter((o) => o.kind === 'skill' && o.min > H.level);
      H.level = 60;
      const sk = g.shops.stock(pr).filter((o) => o.kind === 'skill'), o = sk.find((x) => x.can);
      const res = o ? !!g.shops.buy(pr, o.key) : false, after = g.shops.stock(pr).filter((x) => x.kind === 'skill');
      return { n: sk.length, id: o?.id, res, learnt: o ? H.skills.includes(o.id) : false, still: after.some((x) => x.id === o?.id), owned: after.filter((x) => x.owned).length, hiCan: hi.filter((x) => x.can).length, hi: hi.length };
    });
    ok('campaign: a skill bought at the priest is learnt and gone from his list; none he lists is one she knows', s.res && s.learnt && !s.still && s.owned === 0, s);
    ok('campaign: a skill above her level still waits (not buyable)', s.hiCan === 0, s);
    ok('campaign: no page errors', errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  }

  if (want('online')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 39, w: 1280, h: 720, label: 'online', lang: 'he' });
    await quiet(page);
    await freshServer(page, { level: 39 });
    const r = await page.evaluate(async () => {
      const g = __g, H = g.hero; g.godmode = true; await g.jobs.advance('warrior'); await new Promise((r) => setTimeout(r, 50));
      H.addItem('drachma', 900000);
      const { T1 } = await import('/js/online/jobt1data.js'); H.skills = H.skills.filter((id) => !T1[id]); g.jobT1?.refresh?.(true); // (the dev start knows every skill: the job-1 ones forgotten, as tests/jobs_t1.mjs does)
      const P = g.jobPlaces.people, tr = P.list.find((p) => p.key === 'enyo').shop, out = P.list.find((p) => p.shop?.role === 'job_outfitter' && p.shop.job === 'warrior')?.shop;
      window._hall = { tr, out };
      const sk = g.shops.stock(tr).filter((o) => o.kind === 'skill'), o = sk.find((x) => x.can && !x.confirm);
      const res = o ? await g.shops.buy(tr, o.key) : false, after = g.shops.stock(tr).filter((x) => x.kind === 'skill');
      const pieces = out ? g.shops.stock(out).filter((x) => (x.kind === 'gear' || x.kind === 'weapon') && x.min > H.level) : [];
      return { n: sk.length, id: o?.id, res: !!res, learnt: o ? H.skills.includes(o.id) : false, still: after.some((x) => x.id === o?.id), ownedListed: after.filter((x) => x.owned).length, out: !!out, pieces: pieces.map((x) => ({ id: x.id, min: x.min, can: x.can, he: x.note?.he })) };
    });
    ok('online: a job-1 skill bought at Enyo is learnt and gone from her list (none listed is one she knows)', r.res && r.learnt && !r.still && r.ownedListed === 0, r);
    ok('online: the warrior outfitter sells pieces above her level, marked "דורש רמה N"', r.out && r.pieces.length > 0 && r.pieces.every((x) => x.can && x.he === `דורש רמה ${x.min}`), r.pieces.slice(0, 3));

    // the shop window: a piece above her level, its line and its level tag; the hover card's level
    await page.waitForSelector('button[data-a="later"]', { timeout: 8000 }).catch(() => {}); // (the Second Oath's window, after the advance)
    await page.evaluate(() => document.querySelector('button[data-a="later"]')?.click()); await sleep(300);
    await page.evaluate(() => { __g.shops.open(_hall.out); });
    await page.waitForSelector('#shop .offer', { timeout: 30000 }).catch(() => {});
    await sleep(500);
    const css = await page.evaluate(() => { const t = document.querySelector('#shop .tags span.minlv'), n = document.querySelector('#shop small.note.lowlv'); return { tag: t ? getComputedStyle(t).fontWeight : null, note: n ? { text: n.textContent, fw: getComputedStyle(n).fontWeight } : null }; });
    ok('online: the shop row\'s level tag is bold (700); a piece above her level says "דורש רמה N" in bold', css.tag === '700' && /^דורש רמה \d+$/.test(css.note?.text || '') && css.note.fw === '700', css);
    await page.evaluate(() => document.querySelector('#shop small.note.lowlv')?.closest('.offer')?.scrollIntoView({ block: 'center' })); await sleep(200);
    await jpg(page, 'shop174_shop_buy.jpg', await box(page, '#shop .qscroll'));
    const li = await page.evaluate(() => { const li = [...document.querySelectorAll('#shop .offer')].find((x) => x.querySelector('.minlv.low')) || document.querySelector('#shop .offer'); li.scrollIntoView({ block: 'center' }); return li.dataset.k; });
    await sleep(200);
    await page.evaluate((k) => document.querySelector(`#shop .offer[data-k="${k}"] .otx`).dispatchEvent(new MouseEvent('mouseover', { bubbles: true })), li);
    await page.waitForSelector('#itemtip.on', { timeout: 5000 }).catch(() => {});
    await sleep(400);
    const tip = await page.evaluate(() => { const t = document.querySelector('#itemtip.on .tt-lv'); return t ? { fw: getComputedStyle(t).fontWeight, bg: getComputedStyle(t).backgroundColor, text: t.textContent } : null; });
    ok('online: the hover card\'s item level is bold on its own chip', tip && tip.fw === '700' && tip.bg !== 'rgba(0, 0, 0, 0)', tip);
    const u = await page.evaluate(() => { const a = document.querySelector('#shop .qscroll').getBoundingClientRect(), b = document.querySelector('#itemtip').getBoundingClientRect(); const x = Math.max(0, Math.min(a.left, b.left) - 8), y = Math.max(0, Math.min(a.top, b.top) - 8); return { x, y, width: Math.min(innerWidth - x, Math.max(a.right, b.right) - x + 8), height: Math.min(innerHeight - y, Math.max(a.bottom, b.bottom) - y + 8) }; });
    await jpg(page, 'shop174_item_level.jpg', u);
    await page.evaluate(() => __g.ui.closeShop?.());
    await sleep(300);

    // the trainer's list after the purchase
    await page.evaluate(() => { __g.shops.open(_hall.tr); });
    await page.waitForSelector('#shop .offer', { timeout: 30000 }).catch(() => {});
    await sleep(500);
    await jpg(page, 'shop174_skill_gone.jpg', await box(page, '#shop .qscroll'));
    await page.evaluate(() => __g.ui.closeShop?.());
    await sleep(300);

    // the stats window: Power's line (now, and the details) in ember
    await page.evaluate(() => { const W = __g.statsWin; W.open ? W.open() : W.toggle(); });
    await page.waitForSelector('#statswin .pl[data-l="power"]', { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('#statswin [data-a="detail"]')?.click());
    await sleep(500);
    const st = await page.evaluate(() => {
      const c = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).color : null; };
      return { power: c('#statswin .pl[data-l="power"] b'), hp: c('#statswin .pl[data-l="maxHp"] b'), dpower: c('#statswin .dr[data-d="power"] .dv'), dhp: c('#statswin .dr[data-d="maxHp"] .dv') };
    });
    ok('online: the stats window\'s Power line is ember (#ffd08a), the other lines keep their colour', st.power === 'rgb(255, 208, 138)' && st.hp !== st.power && (!st.dpower || (st.dpower === 'rgb(255, 208, 138)' && st.dhp !== st.dpower)), st);
    await jpg(page, 'shop174_stats.jpg', await box(page, '#statswin'));
    ok('online: no page errors', errors.length === 0, errors.slice(0, 3));
    await page.context().close();
  }
} finally {
  await browser.close(); server.close();
}
const { pass, fail } = tally();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
