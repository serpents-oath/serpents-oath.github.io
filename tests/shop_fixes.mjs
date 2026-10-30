// Roy's shop fixes of 27.10 (BETA ONLINE evening): #4 the hat bought and not had, #5 only the chosen outfit online, #9 online
// coins x1.5, #10 the satchel shows her drachmas, #11 every shop buys (the sale window, sellwin.js). Two runs: the campaign
// (English) and online (Hebrew); screenshots of the sale window and the satchel go to SHOTS.
//   PORT=9621 node tests/shop_fixes.mjs   (a static server serving this folder on PORT)
import { mkdirSync, readFileSync } from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9621);
const SHOTS = process.env.SHOTS || '/mnt/project-files/serpents-oath/fixes-2710/shop';
try { mkdirSync(SHOTS, { recursive: true }); } catch { /* */ }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };

// the server side of #9: the drachma bucket grows by the same 1.5 (a migration Roy pastes)
const mig = readFileSync(new URL('../server/supabase/migrations/20261031120000_online_coin_x15.sql', import.meta.url), 'utf8');
ok('#9 migration: drachma_rate and drachma_cap x1.5', /drachma_rate[\s\S]*1\.5 \* 4\.2/.test(mig) && /drachma_cap[\s\S]*1\.5 \* 5 \*/.test(mig));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(online) {
  const tag = online ? 'online' : 'campaign', lang = online ? 'he' : 'en';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { fail++; console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=${lang}${online ? '&mode=online' : ''}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(800);
  // a hero of level 1, as an online character starts: the battle dress she chose, the village sword, a purse
  await page.evaluate(async () => {
    const g = __g; g.godmode = true;
    const { Hero } = await import('/js/rpg.js');
    g.hero = new Hero({ level: 1, weapon: 'village_blade', weapons: ['village_blade'], gearOwned: ['battle_dress'], gear: { body: 'battle_dress', head: null, feet: null, back: null, shield: null }, items: { drachma: 1000, potion_hp: 3 }, ultsEarned: true });
    g.player.hero = g.hero; g.player.wearGear(); g.syncHud?.(true);
    const S = g.poiTowns.find((s) => s.id === 'elaia');
    window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' };
  });

  // ---- #4: nothing above her level is sold; what is bought for an empty place goes on; "Buy another" asks first
  let r = await page.evaluate(() => { const st = __g.shops.state(_arm); return st.offers.filter((o) => o.kind === 'gear').map((o) => ({ id: o.id, min: o.min, can: o.can })); });
  ok(`#4 ${tag}: at level 1 the armourer's level-4+ pieces cannot be bought (from level N)`, r.length && r.filter((o) => o.min > 1).every((o) => !o.can), r);
  r = await page.evaluate(() => {
    const g = __g, H = g.hero; H.level = 6; H.exp = 0;
    const st = g.shops.state(_arm), cap = st.offers.find((o) => o.id === 'sa_boar_cap');
    const d0 = H.count('drachma'), res = !!g.shops.buy(_arm, cap.key);
    return { res, can: cap.can, price: cap.price[0].n, paid: d0 - H.count('drachma'), owned: H.gearOwned.includes('sa_boar_cap'), head: H.gear.head, rig: !!g.player.rig.gear?.helm };
  });
  ok(`#4 ${tag}: the cap is bought: paid, owned, and on her head (the place was empty)`, r.res && r.paid === r.price && r.owned && r.head === 'sa_boar_cap' && r.rig, r);
  await page.evaluate(() => { __g.shops.open(_arm); });
  await page.waitForSelector('#shop .buy');
  await sleep(400); await page.screenshot({ path: `${SHOTS}/shop_sell_button_${lang}.png` });
  const capKey = 'g:sa_boar_cap', capSel = `#shop .buy[data-k="${capKey}"]`;
  const d1 = await page.evaluate(() => __g.hero.count('drachma'));
  await page.click(capSel);
  r = await page.evaluate(([s]) => ({ d: __g.hero.count('drachma'), spare: __g.hero.spare.sa_boar_cap | 0, txt: document.querySelector(s)?.textContent }), [capSel]);
  ok(`#4 ${tag}: "Buy another" on a piece she owns takes nothing on the first click (it asks)`, r.d === d1 && r.spare === 0 && /Sure|בטוח/.test(r.txt), r);
  // (the question stands 8 s of wall time; on a crowded machine the click's wait for a stable button (two frames) took up to
  // 20 s after a screenshot, the question had gone and the second click asked again: so the button is clicked at once)
  await page.click(capSel, { force: true });
  r = await page.evaluate(() => ({ d: __g.hero.count('drachma'), spare: __g.hero.spare.sa_boar_cap | 0 }));
  ok(`#4 ${tag}: the second click buys the second copy`, r.d < d1 && r.spare === 1, r);

  // ---- #11: the shop's Sell opens the sale window, the shop facing her satchel
  // a helmet of the town's own level (Elaia: 3 in the campaign, 4 online), in the satchel, not worn
  const HELM = await page.evaluate(() => { const H = __g.hero, id = __g.shops.state(_arm).offers.find((o) => /^set_hunt_helmet/.test(o.id)).id; H.addItem('wool', 5); H.addItem('garum_jar', 1); H.addItem('relic', 2); __g.give(id, 1, true); return id; });
  await page.click('#shop .sellwin');
  await page.waitForSelector('.sellov .sbcell');
  r = await page.evaluate(() => [...document.querySelectorAll('.sellov .sbcell')].map((b) => b.dataset.k));
  ok(`#11 ${tag}: the sale window lists what she may sell`, r.includes('i:wool') && r.includes('g:' + HELM) && r.includes('i:potion_hp'), r);
  ok(`#11 ${tag}: never her worn or held things, quest items, relics or coins`, !r.includes('w:village_blade') && !r.includes('g:battle_dress') && !r.includes('i:garum_jar') && !r.includes('i:relic') && !r.includes('i:drachma'), r);
  ok(`#11 ${tag}: the worn cap's spare copy is sellable (one copy, the worn one stays)`, await page.evaluate(() => __g.shops.sellList().find((e) => e.key === 'g:sa_boar_cap')?.n === 1));
  // a stack: how many first (3 of 5 wool), then a single piece straight in
  const wool = await page.evaluate(() => __g.shops.sellList().find((e) => e.key === 'i:wool').each);
  await page.click('.sellov .sbcell[data-k="i:wool"]');
  await page.waitForSelector('.sellov #sbq');
  await page.fill('.sellov #sbq', '3'); await page.press('.sellov #sbq', 'Tab');
  await page.click('.sellov .qadd');
  await page.click(`.sellov .sbcell[data-k="g:${HELM}"]`);
  const helm = await page.evaluate((id) => __g.shops.sellList().find((e) => e.key === 'g:' + id).each, HELM);
  r = await page.evaluate(() => ({ rows: document.querySelectorAll('.sellov .salelist .offer').length, total: document.querySelector('.sellov .saletotal b')?.textContent, left: document.querySelector('.sellov .sbcell[data-k="i:wool"] .cnt')?.textContent }));
  ok(`#11 ${tag}: the sale shows 3 wool and the helmet, with the total`, r.rows === 2 && +r.total === 3 * wool + helm && r.left === '×2', { ...r, wool, helm });
  await sleep(400);
  await page.screenshot({ path: `${SHOTS}/sell_window_${lang}.png` });
  // a phone's width: the two panels stack, nothing runs off the side
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  r = await page.evaluate(() => { const w = document.querySelector('.sellov .sellwrap').getBoundingClientRect(), b = document.querySelector('.sellov .sellbag').getBoundingClientRect(), s = document.querySelector('.sellov .sellshop').getBoundingClientRect();
    return { left: Math.round(w.left), right: Math.round(w.right), vw: innerWidth, stacked: b.top >= s.bottom - 1 }; });
  ok(`#11 ${tag}: at phone width the panels stack inside the screen`, r.left >= 8 && r.right <= r.vw - 8 && r.stacked, r);
  if (online) await page.screenshot({ path: `${SHOTS}/sell_window_phone_${lang}.png` });
  await page.setViewportSize({ width: 1280, height: 720 }); await sleep(300);
  const before = await page.evaluate((id) => ({ d: __g.hero.count('drachma'), wool: __g.hero.count('wool'), helm: __g.hero.gearOwned.includes(id) }), HELM);
  await page.click('.sellov .dosell');
  r = await page.evaluate((id) => ({ d: __g.hero.count('drachma'), wool: __g.hero.count('wool'), helm: __g.hero.gearOwned.includes(id), rows: document.querySelectorAll('.sellov .salelist .offer').length, msg: document.querySelector('.sellov .shead .qtext')?.textContent }), HELM);
  ok(`#11 ${tag}: sold: paid the total, 2 wool left, the helmet gone, the sale empty`, r.d - before.d === 3 * wool + helm && r.wool === 2 && !r.helm && before.helm && r.rows === 0, { before, r });
  // the price rule: half the shop's price (wool at the hunt's price); online x1.5
  r = await page.evaluate(async () => { const { SELL } = await import('/js/shops.js'); const D = await import('/js/drops.js'); const W = await import('/js/weapons.js');
    return { wool: __g.shops.sellList().find((e) => e.key === 'i:wool').each, woolBase: SELL.wool, cap: __g.shops.sellList().find((e) => e.key === 'g:sa_boar_cap').each, capBase: Math.round(D.drachmaPrice(W.itemLevel(W.GEAR.sa_boar_cap), { gear: true }) / 2) }; });
  const k = online ? 1.5 : 1;
  ok(`#9/#11 ${tag}: sale prices are the base x${k}`, r.wool === Math.round(r.woolBase * k) && r.cap === Math.round(r.capBase * k), r);
  // back to the wares, then goodbye
  await page.click('.sellov .back');
  await page.waitForSelector('#shop:not(.sellov) .buy');
  ok(`#11 ${tag}: "Back to the wares" returns to the shop`, await page.evaluate(() => !!document.querySelector('#shop.shopov:not(.sellov)')));
  await page.evaluate(() => __g.ui.closeShop?.());
  // every other shopkeeper offers Sell too: the temple, the weaponsmith, the trader
  for (const role of ['priest', 'weaponsmith', 'trader']) {
    await page.evaluate((role) => { __g.shops.open({ ...window._arm, role, key: role }); }, role);
    await page.waitForSelector('#shop .sfoot .close');
    ok(`#11 ${tag}: the ${role} has a Sell button`, await page.evaluate(() => !!document.querySelector('#shop .sellwin')));
    await page.evaluate(() => __g.ui.closeShop?.()); await sleep(200);
  }

  // ---- #9: coins earned (give: drops, chests, quests) x1.5 online, x1 in the campaign
  r = await page.evaluate(() => { const H = __g.hero, d = H.count('drachma'); __g.give('drachma', 100, true); return H.count('drachma') - d; });
  ok(`#9 ${tag}: 100 drachmas earned give ${online ? 150 : 100}`, r === (online ? 150 : 100), r);
  r = await page.evaluate(() => { const H = __g.hero, d = H.count('drachma'); H.addItem('wool', 2); const st = __g.shops.state(_arm); __g.shops.sell(_arm); return { got: H.count('drachma') - d, n: st.sell?.n }; });
  ok(`#9 ${tag}: "Sell the hunt" pays x${k}`, r.got === Math.round(r.n * k), r);

  // ---- #10: the satchel shows her drachmas, with the coin
  await page.evaluate(() => { __g.hero.items.drachma = 12345; __g.syncHud?.(true); });
  await page.keyboard.press(await page.evaluate(async () => { const { keys } = await import('/js/keys.js'); return keys.keyOf('inventory'); }));
  await page.waitForSelector('#inventory .purse b');
  r = await page.evaluate(() => ({ txt: document.querySelector('#inventory .purse b').textContent, icon: !!document.querySelector('#inventory .purse .tic'), vis: document.querySelector('#inventory .purse').getBoundingClientRect().width > 20 }));
  ok(`#10 ${tag}: the satchel's head shows 12,345 drachmas with the coin`, r.txt === '12,345' && r.icon && r.vis, r);
  await sleep(600);
  await page.screenshot({ path: `${SHOTS}/satchel_money_${lang}.png` });
  await page.keyboard.press('Escape');

  // ---- #5: online, only the outfit chosen at creation
  if (online) {
    r = await page.evaluate(async () => {
      const P = await import('/js/online/play.js'), { Hero } = await import('/js/rpg.js');
      const look = { body: 'f', hair: 'f_braids', skin: 'skin_2', outfit: 'f_battle_dress', weapon: 'sword' };
      const fresh = P.onlineSave({ level: 1, exp: 0, hp: 50, mp: 20, drachma: 0, appearance: look, world: null }, []).hero;
      // a world saved before the fix, with both dresses and the other one worn
      const old = P.onlineSave({ level: 3, exp: 0, hp: 50, mp: 20, drachma: 0, appearance: look, world: { hero: { gearOwned: ['battle_dress', 'val_dress', 'sa_boar_cap'], gear: { body: 'val_dress', head: 'sa_boar_cap', feet: null, back: null, shield: null } } } }, []).hero;
      const white = P.onlineSave({ level: 1, exp: 0, hp: 50, mp: 20, drachma: 0, appearance: { ...look, outfit: 'f_white_dress' }, world: null }, []).hero;
      // and the campaign's both-dresses rule stays off online, every tick
      const g = __g; g.hero = new Hero(fresh); g.player.hero = g.hero; g.ownDresses(); const after = g.hero.gearOwned.slice();
      return { fresh: fresh.gearOwned, old: old.gearOwned, oldBody: old.gear.body, white: white.gearOwned, after };
    });
    // (Roy 29.10: the battle dress is no creation outfit now: a look stored with it wears the dark cloth, dark_chiton)
    ok('#5 online: a battle-dress character (an older look) owns the dark cloth only', JSON.stringify(r.fresh) === '["dark_chiton"]', r);
    ok('#5 online: an older world loses the other dress and the battle dress (worn: the chosen one goes on)', !r.old.includes('val_dress') && !r.old.includes('battle_dress') && r.old.includes('dark_chiton') && r.old.includes('sa_boar_cap') && r.oldBody === 'dark_chiton', r);
    ok('#5 online: a white-dress character owns the white dress only', JSON.stringify(r.white) === '["val_dress"]', r);
    ok('#5 online: the game never adds the other dress', JSON.stringify(r.after) === '["dark_chiton"]', r);
  } else {
    r = await page.evaluate(() => { const H = __g.hero; H.gearOwned = H.gearOwned.filter((x) => x !== 'val_dress'); __g.ownDresses(); return H.gearOwned.includes('val_dress') && H.gearOwned.includes('battle_dress'); });
    ok('#5 campaign: past the prologue she still owns both dresses (unchanged)', r);
  }
  await ctx.close();
}

await run(false);
await run(true);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
