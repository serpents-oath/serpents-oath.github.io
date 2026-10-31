// The satchel's Use section and its tidy button (Roy 28.10), campaign and BETA ONLINE:
//  "Replace the Mounts category with a category of everything you can use, usually called 'Use' in games. It should have
//   mounts but also potions etc." and "An option in the inventory to tidy up: a button that sorts by type."
//   PORT=9721 node tests/inv_use.mjs [campaign|online]   (a static server serving this folder on PORT)
//   SHOTS=/some/dir/ saves screenshots there.
// Prints one line per check and "INV USE: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9721), SHOTS = process.env.SHOTS || '';
const only = process.argv.slice(2);
const want = (k) => !only.length || only.includes(k);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// one context for both runs: the tidy choice the campaign keeps (localStorage) is the one the online run opens with
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());

async function boot(q) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?${q}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(() => { __g.godmode = true; });
  return { page, errors };
}

// her things: two potions, a map and a scroll (usable), quest things, trophies, coins (not), two mounts
async function stock(page) {
  return page.evaluate(async (shots) => {
    const M = await import('/js/mounts.js'), H = __g.hero, V = __g.vehicles;
    for (const k of Object.keys(H.items)) delete H.items[k];
    Object.assign(H.items, { wolf_pelt: 2, potion_mp: 2, garum_jar: 1, drachma: 50, treasure_map: 1, bronze_key: 1, potion_hp: 3, lore_scroll: 1 });
    const want = [M.STARTER_HORSE, M.MOUNT_IDS.find((id) => id !== M.STARTER_HORSE && /clucker|rooster|chick/.test(id)) || M.MOUNT_IDS[1], M.MOUNT_IDS.find((id) => /drake|dragon/.test(id)) || M.MOUNT_IDS[2]];
    for (const id of want) V.giveMount(id, { quiet: true });
    V.equipMount?.(want[0]);
    H.hp = Math.round(H.maxHp * .5);
    if (shots) { const W = await import('/js/weapons.js'); await Promise.all([...Object.keys(H.items), ...M.MOUNT_IDS].map((id) => W.iconFor(id).catch(() => null))); } // (the shots show the drawn icons)
    return { owned: [...V.owned], equipped: V.equipped };
  }, !!SHOTS);
}
const openTab = (page, tab) => page.evaluate(async (tab) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!__g.ui.invOpen) __g.ui.invBtn.click();
  for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
  document.querySelector(`#inventory .tab[data-tab="${tab}"]`)?.click(); await sleep(200);
}, tab);
const keysOf = (page) => page.evaluate(() => [...document.querySelectorAll('#inventory .bcell[data-k]')].map((b) => b.dataset.k));

async function run(tag, q) {
  const { page, errors } = await boot(q);
  const S = await stock(page);
  await openTab(page, 'weapons');
  const tabs = await page.evaluate(() => [...document.querySelectorAll('#inventory .tab')].map((b) => ({ id: b.dataset.tab, label: b.textContent.trim() })));
  ok(`${tag}: a Use section and no Mounts section`, tabs.some((x) => x.id === 'use') && !tabs.some((x) => x.id === 'mounts') && tabs.length === 5, tabs.map((x) => x.id).join());
  // the old names still open it: refreshInventory with a 'mounts' / 'potion' tab lands on Use
  const alias = await page.evaluate(async () => { const r = []; for (const t of ['mounts', 'mount', 'horse', 'potion']) { __g.ui.refreshInventory(null, t); r.push(document.querySelector('#inventory').dataset.tab); } return r; });
  ok(`${tag}: mount / mounts / horse / potion open Use`, alias.every((x) => x === 'use'), alias);

  await openTab(page, 'use');
  const use = await keysOf(page);
  const bagMounts = S.owned.filter((id) => id !== S.equipped);
  ok(`${tag}: Use holds the potions, the map and the scroll`, ['item:potion_hp', 'item:potion_mp', 'item:treasure_map', 'item:lore_scroll'].every((k) => use.includes(k)), use);
  ok(`${tag}: Use holds her mounts (the worn one on her slot)`, bagMounts.length > 0 && bagMounts.every((id) => use.includes('gear:' + id)) && !use.includes('gear:' + S.equipped), { use, owned: S.owned, eq: S.equipped });
  ok(`${tag}: Use holds nothing she cannot use`, !use.some((k) => /wolf_pelt|garum_jar|drachma|bronze_key/.test(k)), use);
  if (tag === 'online') {
    const um = use.filter((k) => k.startsWith('gear:')).map((k) => k.slice(5));
    ok(`${tag}: online, only the mounts she owns`, um.length === bagMounts.length && um.every((id) => S.owned.includes(id)), um);
  }
  await openTab(page, 'items');
  const items = await keysOf(page);
  ok(`${tag}: Items keeps the rest (no potions, no mounts)`, ['item:wolf_pelt', 'item:garum_jar', 'item:drachma', 'item:bronze_key'].every((k) => items.includes(k)) && !items.some((k) => /potion|gear:|treasure_map|lore_scroll/.test(k)), items);

  // a potion used from Use: the same drink as the potion key
  await openTab(page, 'use');
  const drink = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), H = __g.hero, n0 = H.items.potion_hp, hp0 = H.hp;
    const b = document.querySelector('#inventory .bcell[data-k="item:potion_hp"]'); b.focus();
    b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    for (let i = 0; i < 80 && H.hp < hp0 + H.maxHp * .3; i++) await sleep(100); // (the drink: 40% of her health, after its sip)
    const cell = document.querySelector('#inventory .bcell[data-k="item:potion_hp"]');
    return { n0, n1: H.items.potion_hp, hp0, hp1: H.hp, max: H.maxHp, shown: cell?.querySelector('.n')?.textContent || '' };
  });
  ok(`${tag}: a healing potion used from Use: one fewer, she heals`, drink.n1 === drink.n0 - 1 && drink.hp1 >= drink.hp0 + drink.max * .3, drink);
  ok(`${tag}: the Use bag shows the new count`, drink.shown === String(drink.n1), drink);
  // a mount from Use: worn as before (the Mount slot)
  if (bagMounts.length) {
    const eq = await page.evaluate(async (id) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), b = document.querySelector(`#inventory .bcell[data-k="gear:${id}"]`); b.focus();
      b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await sleep(400);
      return { eq: __g.vehicles.equipped, slot: document.querySelector('#previewwin .pdslot[data-slot="mount"]')?.dataset.k || null, tab: document.querySelector('#inventory').dataset.tab };
    }, bagMounts[0]);
    ok(`${tag}: a mount from Use is equipped (Mount slot)`, eq.eq === bagMounts[0] && eq.slot === 'gear:' + bagMounts[0] && eq.tab === 'use', eq);
  }

  // the tidy button: by type in Items (and kept)
  await openTab(page, 'items');
  const tidy = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), W = await import('/js/weapons.js');
    const b = document.querySelector('#inventory .invfoot .itidy');
    const before = { pressed: b?.getAttribute('aria-pressed'), label: b?.textContent.trim() };
    b.focus(); b.click(); await sleep(200);
    const kinds = [...document.querySelectorAll('#inventory .bcell[data-k]')].map((c) => W.ITEMS[c.dataset.k.slice(5)]?.kind);
    const runs = kinds.filter((k, i) => !i || kinds[i - 1] !== k); // grouped: each kind in one run
    let saved = null; try { saved = JSON.parse(localStorage.getItem('so_invsort')); } catch (e) { /* */ }
    return { before, kinds, grouped: new Set(runs).size === runs.length, pressed: document.querySelector('#inventory .invfoot .itidy')?.getAttribute('aria-pressed'), focus: document.activeElement?.className, saved };
  });
  ok(`${tag}: the tidy button is in the foot`, !!tidy.before.label, tidy.before);
  if (tag === 'online') ok(`${tag}: the campaign's tidy choice came along (a new page, same browser)`, tidy.before.pressed === 'true', tidy.before);
  ok(`${tag}: tidy groups the items by type (coins, keys, quest things, trophies)`, tidy.grouped && tidy.kinds.join() === ['coin', 'key', 'quest', 'trophy'].join(), tidy.kinds);
  ok(`${tag}: tidy is lit and keeps the keys' focus`, tidy.pressed === 'true' && /itidy/.test(tidy.focus || ''), tidy);
  ok(`${tag}: the choice is kept (localStorage)`, tidy.saved?.items === 'type', tidy.saved);
  await openTab(page, 'use');
  const tu = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('#inventory .invfoot .itidy').click(); await sleep(200);
    return [...document.querySelectorAll('#inventory .bcell[data-k]')].map((c) => c.dataset.k);
  });
  const iu = tu.filter((k) => k.startsWith('item:'));
  ok(`${tag}: tidy in Use: potions, then scroll, then map, then the mounts`, iu.slice(0, 2).sort().join() === 'item:potion_hp,item:potion_mp' && iu.slice(2).join() === 'item:lore_scroll,item:treasure_map' && tu.slice(iu.length).every((k) => k.startsWith('gear:')), tu);
  if (SHOTS) { await sleep(1200); await page.screenshot({ path: `${SHOTS}${tag}_use.png` }); }
  // closed and opened again: still by type
  const again = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); __g.ui.closeInventory(); await sleep(200); __g.ui.invBtn.click(); await sleep(300);
    document.querySelector('#inventory .tab[data-tab="items"]').click(); await sleep(200);
    return document.querySelector('#inventory .invfoot .itidy')?.getAttribute('aria-pressed');
  });
  ok(`${tag}: reopened, the satchel is still tidied`, again === 'true', again);
  // the keys reach it: Down past the bag's last row lands on the foot's button, Up goes back
  const kb = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cells = [...document.querySelectorAll('#inventory .bcell[data-k]')], last = cells[cells.length - 1];
    last.focus(); last.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); await sleep(50);
    const down = document.activeElement?.className;
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await sleep(50);
    return { down, up: document.activeElement?.dataset?.k };
  });
  ok(`${tag}: keyboard: Down from the bag reaches the tidy button, Up comes back`, /itidy/.test(kb.down || '') && !!kb.up, kb);
  if (SHOTS) { await sleep(800); await page.screenshot({ path: `${SHOTS}${tag}_items_tidy.png` }); }
  // Roy 29.10: the satchel's slots (satchel.js): 48 a tab, a stack up to 9,999 a slot, a full tab leaves the new thing on the
  // ground (said in a toast), quest things always go in, a row of 8 bought for drachmas (asked first) up to 96, kept in her save
  await openTab(page, 'use');
  const sl = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), g = __g, H = g.hero, S = g.satchel, toasts = [];
    const tw = g.ui.toast; g.ui.toast = (x, ms, w) => { toasts.push(String(x)); return tw.call(g.ui, x, ms, w); };
    const dk = H.devKit; H.devKit = false; // (the lvl= start's armoury has no limit, main.js devKit: a player's satchel here)
    const out = { base: S.cap(H, 'use'), price: [0, 1, 2, 3, 4, 5, 6].map(S.rowPrice) };
    H.items.potion_hp = 10000; out.stack = S.used(H, 'use'); // (potion_hp 2 slots, potion_mp, map, scroll: 5)
    g.ui.refreshInventory(g.invData()); await sleep(150);
    out.row = document.querySelector('#inventory .ibagrow .islots')?.textContent || ''; out.buy = document.querySelector('#inventory .ibagrow .ibuy')?.textContent || '';
    out.cells = document.querySelectorAll('#inventory .igrid .bcell').length;
    // fill Use to its 48: potion_hp takes 45 slots (9,999 each), the other three one each
    H.items.potion_hp = 45 * 9999; out.full = S.used(H, 'use');
    const hp0 = H.items.potion_hp, k0 = g.pickups.length; g.give('potion_hp', 1); await sleep(100);
    const L0 = g.pickups.slice(k0).find((x) => x.id === 'potion_hp');
    out.ground = { kept: H.items.potion_hp === hp0, lies: !!L0, toast: toasts.find((x) => /room|מקום/.test(x)) || null };
    out.stackOk = (g.give('potion_mp', 1), H.items.potion_mp); // (a stack with room in its slot: no new slot)
    // she stands on it: not drawn in, not picked up, the satchel says it is full
    if (L0) { L0.t = 2; L0.away = 0; L0.pos.x = g.player.pos.x + .3; L0.pos.z = g.player.pos.z; const told = () => toasts.some((x) => /full|מלא/.test(x)); for (let w = Date.now(); !told() && Date.now() - w < 20000;) await sleep(100); /* (the pickup speaks on its own frame: a loaded machine draws a frame a second or less, so wait for the word, up to 20 s) */ out.stays = g.pickups.includes(L0) && H.items.potion_hp === hp0; out.here = toasts.some((x) => /full|מלא/.test(x)); }
    // the Items tab full of pelts: a pelt stays out, a quest thing goes in all the same
    H.items.wolf_pelt = 9999 * 48; const pe = H.items.wolf_pelt; g.give('wolf_pelt', 2); out.pelt = H.items.wolf_pelt === pe;
    g.give('moly_herb', 1); out.quest = H.items.moly_herb === 1;
    // a row bought: asked first, 1,000 drachmas, 56 slots, the next row 2,000; the potion goes in now
    H.items.drachma = 5000; g.ui.refreshInventory(g.invData()); await sleep(150);
    document.querySelector('#inventory .ibagrow .ibuy')?.click(); await sleep(150);
    out.ask = document.querySelector('#inventory .icfm p')?.textContent || '';
    out.askedFirst = H.items.drachma === 5000;
    document.querySelector('#inventory .icfm .drop')?.click(); await sleep(250);
    out.after = { cap: S.cap(H, 'use'), rows: H.bag.use, d: H.items.drachma, next: g.invData().bag.use.next, row: document.querySelector('#inventory .ibagrow .islots')?.textContent || '' };
    await sleep(900); const took = L0 && !g.pickups.includes(L0) ? 1 : 0; g.give('potion_hp', 1); out.inNow = H.items.potion_hp === hp0 + 1 + took; out.tookGround = !!took; // (the one at her feet is taken now too)
    // kept: her JSON (a save; online the character's world) carries the rows; an over-full tab keeps every thing
    const R = await import('/js/rpg.js'), J = JSON.parse(JSON.stringify(H.toJSON())), H2 = new R.Hero(J);
    out.saved = { bag: J.bag, use: S.cap(H2, 'use'), pelts: H2.items.wolf_pelt === pe, rec: g.onlineRecord?.()?.hero?.bag?.use ?? null };
    // the most: 6 rows, 96
    H.items.drachma = 1e6; for (let i = 0; i < 9; i++) S.buyRow(H, 'use'); out.max = { cap: S.cap(H, 'use'), next: S.rowPrice(S.rows(H, 'use')), r: S.buyRow(H, 'use') };
    for (const L1 of g.pickups.filter((x) => x.id === 'potion_hp')) { L1.root.removeFromParent(); } g.pickups = g.pickups.filter((x) => x.id !== 'potion_hp');
    delete H.items.wolf_pelt; delete H.items.moly_herb; H.items.potion_hp = 3; H.bag = {}; g.ui.toast = tw; H.devKit = dk;
    return out;
  });
  ok(`${tag}: (Roy 29.10) a tab has 48 slots; the rows cost 1,000 x2 each (1,000 ... 32,000), none past the sixth`, sl.base === 48 && sl.price.join() === '1000,2000,4000,8000,16000,32000,', sl.price);
  ok(`${tag}: (Roy 29.10) a stack takes a slot per 9,999 (10,000 potions: 2 slots)`, sl.stack === 5, sl.stack);
  ok(`${tag}: (Roy 29.10) the tab's foot: used / all slots and the next row's price; the grid shows its free places in whole rows of 8`, /5 \/ 48/.test(sl.row) && /1,000/.test(sl.buy) && sl.cells >= 48 && sl.cells % 8 === 0, { row: sl.row, buy: sl.buy, cells: sl.cells });
  ok(`${tag}: (Roy 29.10) Use full (48): a potion given stays on the ground at her feet, with a message; a stack with room still takes one`, sl.full === 48 && sl.ground.kept && sl.ground.lies && !!sl.ground.toast && sl.stackOk === 3, { full: sl.full, ground: sl.ground, mp: sl.stackOk });
  ok(`${tag}: (Roy 29.10) standing on it with a full tab: it stays on the ground, the satchel says it is full`, sl.stays && sl.here, { stays: sl.stays, here: sl.here });
  ok(`${tag}: (Roy 29.10) Items full: a pelt stays out; a quest thing goes in all the same (never lost)`, sl.pelt && sl.quest, { pelt: sl.pelt, quest: sl.quest });
  ok(`${tag}: (Roy 29.10) buying a row asks first, then 1,000 drachmas: 56 slots, the next 2,000; the potion goes in now`, /1,000/.test(sl.ask) && sl.askedFirst && sl.after.cap === 56 && sl.after.rows === 1 && sl.after.d === 4000 && sl.after.next === 2000 && /\/ 56/.test(sl.after.row) && sl.inNow, { ask: sl.ask, after: sl.after, inNow: sl.inNow, tookGround: sl.tookGround });
  ok(`${tag}: (Roy 29.10) the rows are in her save (her JSON${tag === 'online' ? ', the character\'s world' : ''}); an over-full tab keeps all it holds`, sl.saved.bag?.use === 1 && sl.saved.use === 56 && sl.saved.pelts && (tag !== 'online' || sl.saved.rec === 1), sl.saved);
  ok(`${tag}: (Roy 29.10) at most 96 a tab (6 rows), no seventh`, sl.max.cap === 96 && sl.max.next === null && !sl.max.r.ok && sl.max.r.why === 'max', sl.max);
  if (SHOTS) { await page.evaluate(() => { __g.ui.refreshInventory(__g.invData()); }); await sleep(800); await page.screenshot({ path: `${SHOTS}${tag}_slots.png` });
    await page.evaluate(() => { document.querySelector('#inventory .ibagrow')?.scrollIntoView({ block: 'end' }); document.querySelector('#inventory .ibagrow .ibuy')?.click(); }); await sleep(500); await page.screenshot({ path: `${SHOTS}${tag}_slots_buy.png` });
    await page.evaluate(() => document.querySelector('#inventory .icfm .keep')?.click()); } // (the tab's foot: its slots, the next row's price, the question)
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await page.close();
}

if (want('campaign')) await run('campaign', 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=he');
if (want('online')) {
  // the campaign's tidy choice (same browser) comes along: Items opens by type
  await run('online', 'play=1&nohow=1&nosave=1&mode=online&lvl=40&story=ch2&place=elaia&hour=11&lang=en');
}
console.log(`INV USE: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
