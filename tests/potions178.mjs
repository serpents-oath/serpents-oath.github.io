// potions178 (Roy 15.11): no level gate on any draught; most draughts restore a NUMBER (bigger = dearer, a little better value a
// point); a percentage line (25 / 30 / 50 / 100%) and combined draughts (health and mana, by number and by percentage), dear; each
// town sells by its level (Elaia: the starter ones); skills above her level still cannot be bought (js/potions.js, weapons.js
// ITEMS, shops.js, online/hallwares.js + jobshops.js, main.js usePotion, ui.js tooltip, quickbar.js; the migration
// server/supabase/migrations/20261216100000_potions178.sql).
//   pure     node only: the ladder, the prices (per point falls 10-20% from the smallest to the largest), the percentage line
//            dearer a point than the ladder at every level 1..300, the combined ones dearer than their parts, the stock by town
//            level, the online fallback (the old twenty), the old ids unchanged, the texts, the SQL lists exactly the new ids
//   campaign the game at level 5: every new draught is an item with its 3D model and its sprite; Elaia's priest sells only the
//            starter sizes, every town's stock by its level (a table is printed), nothing on a potion row is level-locked and a
//            level-5 hero can buy any of them; a combined draught restores both pools; the tooltip says "+305 HP"; every skill
//            above her level at every temple is not buyable; pictures (Elaia, a later town, the tooltip)
//   online   level 120: before the server knows the new ids a town and a master village's potion seller sell the old twenty
//            (potion_hp in place of the new tier 1); once it does, the master village sells the sizes of her level, the
//            percentage and the combined lines; a hall trainer's skill above her level is not buyable
//   PORT=9178 PW_CORE=.../playwright-core/index.mjs node tests/potions178.mjs [pure|campaign|online]   (serves this folder itself)
//   SHOTS=<dir> for the pictures (default: the scratchpad); JPEG
// Prints one line per check and "POTIONS178: n passed, m failed"; exits 1 on any failure.
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import * as P from '../js/potions.js';
import * as V from '../js/vitals.js';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9178);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/potions178';
const jpg = async (page, name, clip) => {
  try { await mkdir(SHOTS, { recursive: true }); const b = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 180000, animations: 'disabled', ...(clip ? { clip } : {}) }); await writeFile(path.join(SHOTS, name), b); console.log('      shot', name, Math.round(b.length / 1024) + ' KB'); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 120) + ')'); }
};
const box = (page, sel, pad = 10) => page.evaluate(([sel, pad]) => { const r = document.querySelector(sel)?.getBoundingClientRect(); if (!r) return null; const x = Math.max(0, r.left - pad), y = Math.max(0, r.top - pad); return { x, y, width: Math.min(innerWidth - x, r.width + 2 * pad), height: Math.min(innerHeight - y, r.height + 2 * pad) }; }, [sel, pad]);
const HEB = /[֐-׿]/;

// ------------------------------------------------------------------------------------------------ pure
if (want('pure')) {
  const pts = (id) => { const D = P.defOf(id); return (D.add.hp || 0) + (D.add.mp || 0); };
  ok('pure: no draught has a level gate (buyable at level 1, every id)', [...P.ALL_IDS, ...P.NEW_IDS].every((id) => P.buyable(id, 1)));
  ok('pure: 23 new ids, all distinct from the old twenty; parseId knows all 43 and not the EXP potion', P.NEW_IDS.length === 23 && new Set([...P.ALL_IDS, ...P.NEW_IDS]).size === 43 && [...P.ALL_IDS, ...P.NEW_IDS].every((id) => P.parseId(id)) && !P.parseId('exp_potion') && !P.parseId('potion_hp11'));
  for (const k of ['hp', 'mp', 'both']) {
    const L = P.ladder(k), pr = L.map((id) => P.price(id)), pp = L.map((id) => P.price(id) / pts(id));
    ok(`pure: ${k}: the ladder's ten sizes restore a number, each bigger than the last, and cost more`, L.every((id, i) => { const R = P.restoreOf(id); return !R.hpPct && !R.mpPct && (!i || (pts(id) > pts(L[i - 1]) && pr[i] > pr[i - 1])); }), pr.join(' '));
    ok(`pure: ${k}: a point never costs more in a bigger draught; the largest is 10-20% cheaper a point than the smallest`, pp.every((v, i) => !i || v <= pp[i - 1] + 1e-12) && 1 - pp[9] / pp[0] >= .10 && 1 - pp[9] / pp[0] <= .20, pp.map((v) => v.toFixed(4)).join(' '));
  }
  ok('pure: the ladder\'s first size is the new potion_hp1 (+70) / potion_mp1 (+40); tiers 2-10 keep the 08.11 floors as pure numbers', P.restoreOf('potion_hp1').hpAdd === 70 && P.restoreOf('potion_mp1').mpAdd === 40 && P.TIERS.slice(1).every((T) => JSON.stringify(P.restoreOf(T.hp.id)) === JSON.stringify({ hpAdd: T.hp.flat }) && JSON.stringify(P.restoreOf(T.mp.id)) === JSON.stringify({ mpAdd: T.mp.flat })) && P.TIERS[9].hp.flat === 3180 && P.TIERS[1].hp.flat === 165);
  ok('pure: the old potion_hp / potion_mp are unchanged (40% / 50%, 3 / 4 drachmas)', JSON.stringify(P.restoreOf('potion_hp')) === '{"hpPct":0.4}' && JSON.stringify(P.restoreOf('potion_mp')) === '{"mpPct":0.5}' && P.price('potion_hp') === 3 && P.price('potion_mp') === 4);
  // the percentage line is dear: at every level 1..300 a point it restores (to the four jobs' average hero) costs more than a point of the ladder's dearest size
  const dearest = { hp: Math.max(...P.ladder('hp').map((id) => P.price(id) / pts(id))), mp: Math.max(...P.ladder('mp').map((id) => P.price(id) / pts(id))) };
  const pctIds = P.NEW_IDS.filter((id) => P.defOf(id).line === 'pct');
  const pctOk = pctIds.every((id) => { const D = P.defOf(id); for (let L = 1; L <= 300; L++) { const got = (D.pct.hp || 0) * V.meanHp(L) + (D.pct.mp || 0) * V.meanMp(L), worth = (D.pct.hp || 0) * V.meanHp(L) * dearest.hp + (D.pct.mp || 0) * V.meanMp(L) * dearest.mp; if (P.price(id) < worth || !got) return false; } return true; });
  ok('pure: the percentage line (25 / 30 / 50 / 100%, health, mana, both) is dearer a point than any ladder size at every level 1..300', pctIds.length === 11 && pctOk, pctIds.map((id) => P.price(id)).join(' '));
  ok('pure: a combined draught by number costs more than its two parts bought apart', P.ladder('both').every((id, i) => P.price(id) > P.price(P.ladder('hp')[i]) + P.price(P.ladder('mp')[i])));
  ok('pure: heal() gives the number, or the percentage of her pool, of each pool it restores', JSON.stringify(P.heal(P.restoreOf('potion_both3'), 1000, 500)) === '{"hp":305,"mp":175}' && JSON.stringify(P.heal(P.restoreOf('potion_hpp25'), 1000, 500)) === '{"hp":250,"mp":0}' && JSON.stringify(P.heal(P.restoreOf('potion_bothp100'), 900, 400)) === '{"hp":900,"mp":400}' && P.heal({ hp: .4, hpMin: 50 }, 100, 0).hp === 50);
  // where: by the town's level
  const st = (lv, k) => P.stockFor(lv, k);
  ok('pure: a level-1 town (Elaia) sells only the starter sizes: +70 / +165 health, +40 / +80 mana', st(1).join() === 'potion_hp1,potion_hp2,potion_mp1,potion_mp2', st(1));
  const topTier = (lv) => Math.max(...st(lv).filter((id) => P.defOf(id).line === 'flat').map((id) => P.defOf(id).tier));
  ok('pure: the bigger the town\'s level the bigger the sizes it sells (the largest never shrinks; 4 ladder sizes a kind from level 25)', [1, 5, 10, 24, 25, 45, 70, 100, 140, 185, 235, 280, 300].every((lv, i, a) => !i || topTier(lv) >= topTier(a[i - 1])) && topTier(1) === 2 && topTier(100) === 7 && topTier(300) === 10 && st(60).filter((id) => /^potion_hp\d/.test(id)).length === 4);
  const line = (lv, kind, l) => st(lv).filter((id) => { const D = P.defOf(id); return (kind === 'both') === (D.kind === 'both') && D.line === l; }).length;
  ok('pure: the lines start at their levels: combined by number 10, percentage 15, combined percentage 18', !line(9, 'both', 'flat') && line(10, 'both', 'flat') === 3 && !line(14, 'one', 'pct') && line(15, 'one', 'pct') === 8 && !line(17, 'both', 'pct') && line(18, 'both', 'pct') === 3 && line(300, 'both', 'flat') === 2);
  ok('pure: online before the server knows the new ids: the old twenty only, potion_hp / potion_mp in place of tier 1', st(1, false).join() === 'potion_hp,potion_hp2,potion_mp,potion_mp2' && [1, 30, 100, 300].every((lv) => st(lv, false).every((id) => P.ALL_IDS.includes(id))));
  P.setServerIds(['potion_hp']); const k1 = P.serverKnows(); P.setServerIds([...P.ALL_IDS, ...P.NEW_IDS, 'exp_potion']); const k2 = P.serverKnows(); P.setServerIds(null);
  ok('pure: serverKnows only when the server lists every new id', !k1 && k2 && !P.serverKnows());
  ok('pure: the HUD key still drinks the old way (highest reached tier; potion_hp before the new tier 1)', P.bestPotion('hp', 40, (id) => ({ potion_hp: 2, potion_hp1: 3, potion_hp3: 1, potion_hp5: 1 })[id] || 0) === 'potion_hp3' && P.bestPotion('hp', 5, (id) => ({ potion_hp: 1, potion_hp1: 1 })[id] || 0) === 'potion_hp' && P.bestPotion('hp', 5, (id) => ({ potion_hp1: 1 })[id] || 0) === 'potion_hp1');
  // texts
  const defs = P.NEW_IDS.map((id) => P.defOf(id));
  ok('pure: the new names are distinct in he / en / es; Hebrew in he, none in en / es', ['he', 'en', 'es'].every((l) => new Set(defs.map((d) => d.name[l])).size === 23) && defs.every((d) => HEB.test(d.name.he) && HEB.test(d.flav.he) && !HEB.test(d.name.en + d.flav.en + d.name.es + d.flav.es)));
  ok('pure: the amount sentence names the exact number or percentage in he / en / es', /^Restores 305 health and 175 mana\.$/.test(P.amountText('potion_both3').en) && /25%/.test(P.amountText('potion_hpp25').he) && /^Restaura 70 de salud\.$/.test(P.amountText('potion_hp1').es) && P.amountText('potion_hp1').he === 'משיב 70 חיים.');
  // the server
  const MIG = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261216100000_potions178.sql'), 'utf8'), SETUP = readFileSync(path.join(ROOT, 'server/supabase/setup.sql'), 'utf8');
  const rows = [...MIG.slice(MIG.indexOf('-- ac_potions178:begin'), MIG.indexOf('-- ac_potions178:end')).matchAll(/\('([a-z0-9_]+)','potion'\)/g)].map((m) => m[1]).sort();
  ok('pure: the migration lists exactly the 23 new ids (kind potion) and makes public.potion_ids() for authenticated only', rows.join() === P.NEW_IDS.slice().sort().join() && /create or replace function public\.potion_ids\(\) returns text\[\]/.test(MIG) && /security definer set search_path = ''/.test(MIG) && /revoke all on function public\.potion_ids\(\) from public, anon, authenticated;\s*grant execute on function public\.potion_ids\(\) to authenticated;/.test(MIG));
  ok('pure: setup.sql ends with the same migration', SETUP.trimEnd().endsWith(MIG.trimEnd()));
}

// ------------------------------------------------------------------------------------------------ the game
if (want('campaign') || want('online')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    if (want('campaign')) {
      const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 5, w: 1280, h: 720, label: 'campaign' });
      await quiet(page);
      const R = await page.evaluate(async () => {
        const g = __g, H = g.hero, P = await import('/js/potions.js'), W = await import('/js/weapons.js'), K = await import('/js/itemkit.js').catch(() => null);
        g.godmode = true; H.level = 5; H.noLocks = false; H.addItem('drachma', 100000);
        const out = {};
        out.items = P.NEW_IDS.filter((id) => !W.ITEMS[id] || W.ITEMS[id].kind !== 'potion' || !W.ITEMS[id].stack || !W.ITEMS[id].restore);
        out.models = P.NEW_IDS.filter((id) => !W.ITEM_BUILD?.[id]);
        out.sprites = P.NEW_IDS.filter((id) => !getComputedStyle(document.documentElement).getPropertyValue('--pi-' + P.iconName(id)));
        // every town's priest: its level and what it sells (potions), and the skills it lists above her level
        const towns = g.poiTowns.map((S) => ({ id: S.id, S }));
        out.towns = []; out.locked = []; out.skillsOpen = [];
        for (const { id, S } of towns) {
          const npc = { role: 'priest', place: id, S, key: 'priest' }, lv = g.shops.townLevel(npc), st = g.shops.stock(npc);
          const pots = st.filter((o) => o.kind === 'item' && P.parseId(o.id));
          out.towns.push({ id, lv, pots: pots.map((o) => o.id), want: P.stockFor(lv).join() === pots.map((o) => o.id).join() });
          out.locked.push(...pots.filter((o) => !o.can || o.note || o.gate || o.lowLv).map((o) => id + ':' + o.id));
          out.skillsOpen.push(...st.filter((o) => o.kind === 'skill' && (o.min || 1) > H.level && o.can).map((o) => id + ':' + o.id));
        }
        // buy a large draught at level 5 in a far town
        const far = out.towns.slice().sort((a, b) => b.lv - a.lv)[0], fnpc = { role: 'priest', place: far.id, S: g.poiTowns.find((s) => s.id === far.id), key: 'priest' };
        const big = g.shops.stock(fnpc).filter((o) => o.kind === 'item' && P.parseId(o.id)).sort((a, b) => b.price[0].n - a.price[0].n)[0];
        const n0 = H.count(big.id), d0 = H.count('drachma'); await g.shops.buy(fnpc, big.key);
        out.bought = { id: big.id, got: H.count(big.id) - n0, paid: d0 - H.count('drachma'), price: big.price[0].n };
        out.far = far.id;
        return out;
      });
      ok('campaign: the 23 new draughts are items (kind potion, stackable, a restore), each with a 3D model and a HUD sprite', !R.items.length && !R.models.length && !R.sprites.length, { items: R.items, models: R.models, sprites: R.sprites });
      const el = R.towns.find((t) => t.id === 'elaia');
      ok('campaign: Elaia\'s priest sells only the starter draughts (+70 / +165 health, +40 / +80 mana)', el && el.pots.join() === 'potion_hp1,potion_hp2,potion_mp1,potion_mp2', el);
      ok('campaign: every temple sells what its town\'s level says (potions.js stockFor)', R.towns.length > 30 && R.towns.every((t) => t.want), R.towns.filter((t) => !t.want).slice(0, 3));
      ok('campaign: towns of higher level sell bigger draughts and the dear lines (some town sells tier 3, the percentage and the combined ones)', R.towns.some((t) => ['potion_hp3', 'potion_hpp100', 'potion_both3', 'potion_bothp50'].every((id) => t.pots.includes(id))), R.towns.map((t) => t.lv).join(' '));
      console.log('      towns (id level: potions):\n' + R.towns.sort((a, b) => a.lv - b.lv).map((t) => `        ${t.id} ${t.lv}: ${t.pots.map((id) => id.slice(7)).join(' ')}`).join('\n'));
      ok('campaign: no potion row anywhere is level-locked or marked (a level-5 hero can buy them all)', !R.locked.length, R.locked.slice(0, 5));
      ok('campaign: a level-5 hero buys the dearest draught of the highest town (' + R.far + ')', R.bought.got === 1 && R.bought.paid === R.bought.price, R.bought);
      ok('campaign: no temple lets her buy a skill above her level', !R.skillsOpen.length, R.skillsOpen.slice(0, 5));

      // a combined draught restores both pools; the tooltip
      const D = await page.evaluate(async () => {
        const g = __g, H = g.hero; for (const k of Object.keys(H.items)) if (/^potion_/.test(k)) delete H.items[k];
        H.items.potion_both3 = 2; (g.flags.potPin ||= {}).hp = 'potion_both3'; g.paused = false; g.cutscene = null; g.player.drinkT = -1;
        await new Promise((r) => setTimeout(r, 300)); H.hp = 1; H.mp = 1; const hp0 = H.hp, mp0 = H.mp; g.ui.onPotion(0);
        for (let i = 0; i < 30 && H.count('potion_both3') === 2; i++) await new Promise((r) => setTimeout(r, 100));
        await new Promise((r) => setTimeout(r, 1000));
        return { left: H.count('potion_both3'), dhp: H.hp - hp0, dmp: H.mp - mp0, maxHp: H.maxHp, maxMp: H.maxMp };
      });
      ok('campaign: a combined draught on the HP slot restores both pools (+305 health, +175 mana, capped by the pools)', D.left === 1 && Math.abs(D.dhp - Math.min(305, D.maxHp - 1)) < 2 && Math.abs(D.dmp - Math.min(175, D.maxMp - 1)) < 2, D);

      // pictures: Elaia's priest, a later town's priest, the tooltip of a draught
      const openAt = async (town) => {
        await page.evaluate((town) => { const g = __g; g.shops.open({ role: 'priest', place: town, S: g.poiTowns.find((s) => s.id === town), key: 'priest' }); }, town);
        await page.waitForSelector('#shop .offer', { timeout: 30000 }).catch(() => {}); await sleep(600);
        await page.evaluate(() => { const o = [...document.querySelectorAll('#shop .offer')].find((x) => /potion_(both\d|hpp)/.test(x.dataset.k || '')) || [...document.querySelectorAll('#shop .offer')].find((x) => /potion_/.test(x.dataset.k || '')); o?.scrollIntoView({ block: 'start' }); }); await sleep(250);
      };
      const closeShop = () => page.evaluate(async () => { document.querySelector('#shop [data-a="close"], #shop .close, #shop button.x')?.click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 500)); });
      await openAt('elaia');
      const rows = await page.evaluate(() => [...document.querySelectorAll('#shop .offer')].filter((x) => /potion_/.test(x.dataset.k || '')).map((x) => ({ k: x.dataset.k, lock: x.classList.contains('locked') || x.classList.contains('no') || !!x.querySelector('.lowlv'), text: x.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) })));
      ok('campaign: Elaia\'s shop window lists the 4 starter draughts', rows.length === 4, rows);
      await jpg(page, 'potions178_elaia_shop.jpg', await box(page, '#shop .qscroll'));
      // the tooltip of the +165 draught
      await page.evaluate(() => { const o = [...document.querySelectorAll('#shop .offer')].find((x) => /potion_hp2/.test(x.dataset.k || '')); o?.querySelector('.otx')?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
      await page.waitForSelector('#itemtip.on', { timeout: 5000 }).catch(() => {}); await sleep(400);
      const tip = await page.evaluate(() => document.querySelector('#itemtip.on')?.textContent || '');
      ok('campaign: the tooltip says the exact number (+165 HP) and no level', /\+165 HP/.test(tip) && !/level/i.test(tip), tip.slice(0, 160));
      const u = await page.evaluate(() => { const a = document.querySelector('#shop .qscroll').getBoundingClientRect(), b = document.querySelector('#itemtip').getBoundingClientRect(); const x = Math.max(0, Math.min(a.left, b.left) - 8), y = Math.max(0, Math.min(a.top, b.top) - 8); return { x, y, width: Math.min(innerWidth - x, Math.max(a.right, b.right) - x + 8), height: Math.min(innerHeight - y, Math.max(a.bottom, b.bottom) - y + 8) }; });
      await jpg(page, 'potions178_tooltip.jpg', u);
      await closeShop();
      // a later town: the highest-level one
      await openAt(R.far);
      await jpg(page, 'potions178_later_town_shop.jpg', await box(page, '#shop .qscroll'));
      await closeShop();
      ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2));
    }

    if (want('online')) {
      const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 120, w: 1280, h: 720, label: 'online' });
      await quiet(page);
      const R = await page.evaluate(async () => {
        const g = __g, H = g.hero, P = await import('/js/potions.js'); H.addItem('drachma', 200000); H.noLocks = false;
        const out = {}, pots = (npc) => g.shops.stock(npc).filter((o) => o.kind === 'item' && P.parseId(o.id));
        const town = { role: 'priest', place: 'elaia', S: g.poiTowns.find((s) => s.id === 'elaia'), key: 'priest' };
        const seller = { role: 'job_potions', hall: 'marathon', place: 'hall_marathon', key: 'machaon', job: 'warrior' };
        P.setServerIds(null);
        out.before = { town: pots(town).map((o) => o.id), hall: pots(seller).map((o) => o.id) };
        P.setServerIds([...P.ALL_IDS, ...P.NEW_IDS, 'exp_potion']);
        out.after = { town: pots(town).map((o) => o.id), hall: pots(seller).map((o) => ({ id: o.id, can: o.can, note: o.note })), hallLv: g.shops.townLevel(seller) };
        const tr = { role: 'job_trainer', hall: 'marathon', place: 'hall_marathon', key: 'enyo', job: 'warrior' };
        H.level = 1; out.trainerOpen = g.shops.stock(tr).filter((o) => o.kind === 'skill' && (o.min || 1) > 1 && o.can).map((o) => o.id); H.level = 120;
        return out;
      });
      ok('online: before the server knows the new ids, a town and a master village sell only the old twenty (potion_hp in place of the new tier 1)', [...R.before.town, ...R.before.hall].every((id) => /^potion_(hp|mp)(\d{0,2})$/.test(id) && !/^potion_(hp|mp)1$/.test(id)) && R.before.town.includes('potion_hp') && R.before.hall.length > 0, R.before);
      ok('online: once it does, the master village\'s potion seller sells the sizes of her level (120: tiers 4-7), the percentage and the combined lines', R.after.hallLv === 120 && ['potion_hp4', 'potion_hp7', 'potion_mp6', 'potion_both6', 'potion_hpp100', 'potion_mpp25', 'potion_bothp50'].every((id) => R.after.hall.some((o) => o.id === id)) && !R.after.hall.some((o) => /^potion_hp([1-3]|8|9|10)$/.test(o.id)), R.after.hall.map((o) => o.id).join(' '));
      ok('online: nothing on the potion seller is level-locked', R.after.hall.every((o) => o.can && !o.note), R.after.hall.filter((o) => !o.can || o.note).slice(0, 3));
      ok('online: Elaia (online) sells the starter draughts once the server knows them', R.after.town.includes('potion_hp1') && !R.after.town.includes('potion_hp'), R.after.town);
      ok('online: a hall trainer lets no level-1 hero buy a skill above her level', !R.trainerOpen.length, R.trainerOpen);
      ok('online: no page errors', errors.length === 0, errors.slice(0, 2));
    }
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`POTIONS178: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
