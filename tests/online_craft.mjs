// BETA ONLINE: crafting (js/online/craft/). Roy 27.10: "Items for high levels will of course need to be CRAFTED somehow, and
// the ITEMS for that craft come only from high-level monsters. We need an NPC in every city who does the CRAFT for that. Of
// course crafting very high-level items is only in secret places; in later stages of the game you get hints about where they
// are". Checks, on the online offline-play world:
//   the tables (every recipe resolves to its set's pieces at its level and rarity, 200+ only at a hidden forge, materials
//   registered as kind 'craft'); material drops only from monsters of their tier's level (the pure roll over many kills, and
//   real kills of a level-39 and a level-90 wolf); the artificer in every town; the craft flow in a town (window, recipe,
//   piece, materials, fee, Craft, the piece in the satchel, the materials gone); a hidden forge off the map until found,
//   found by walking up to it, its recipes only there; the hints gated by level (no chart below its level, the rumours only
//   high enough, the chart's three pieces: riddle, a rough pin, a close pin). And the campaign has no artificer at all.
// Screenshots (SHOTS=dir): the craft window in Hebrew and English, the craft moment, a hidden forge.
//   PORT=9671 node tests/online_craft.mjs
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9671), SHOTS = process.env.SHOTS || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function boot(url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => { page.errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  page.on('console', (m) => { if (/^craft/.test(m.text())) { page.errors.push(m.text()); console.log('CONSOLE', m.text().slice(0, 300)); } });
  await page.goto(`http://localhost:${PORT}/index.html?${url}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 900000 });
  await sleep(800);
  return { page, ctx };
}
// the item icons are drawn in the background: a screenshot waits for the ones in the window
const icons = async (page) => { await until(page, () => [...document.querySelectorAll('.craftov [data-ictok]')].every((e) => /url/.test(e.style.backgroundImage)), null, 40); await sleep(1500); };
const until = async (page, fn, arg, secs = 60) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 200 }); return true; } catch { return false; } };

// ------------------------------------------------------------------ online
const { page, ctx } = await boot('play=1&nohow=1&nosave=1&lang=en&mode=online&lvl=120&story=ch2&place=elaia&hour=11&rain=0');
ok('crafting is installed online', await until(page, () => !!__g.craft?.forges, null, 60));

// the tables
const tab = await page.evaluate(async () => {
  const g = __g, D = g.craft.data, { ITEMS } = await import('/js/weapons.js'), C = await import('/js/online/craft/index.js');
  const pieces = Object.fromEntries(D.RECIPES.map((R) => [R.id, C.recipePieces(R).map((p) => p.id)]));
  return { bad: g.craft.validateRecipes(), n: D.RECIPES.length, pieces, high: D.RECIPES.filter((R) => R.lvl >= 200).map((R) => R.at),
    kinds: D.MATERIAL_IDS.map((id) => ITEMS[id]?.kind), chart: ITEMS[D.HINTS.item]?.kind, isCraft: D.MATERIAL_IDS.every(C.isCraftItem), potion: C.isCraftItem('potion_hp'),
    sell: await (async () => { const S = await import('/js/shops.js'); return D.MATERIAL_IDS.filter((id) => S.SELL[id] != null); })() };
});
ok('every recipe valid (sets, levels in their windows, materials, forges)', tab.bad.length === 0, tab.bad);
ok('every recipe makes the whole set (armour and weapons)', Object.values(tab.pieces).every((l) => l.length >= 9) && tab.pieces.r_chaos.includes('set_chaos_apeiron^l'), Object.fromEntries(Object.entries(tab.pieces).map(([k, v]) => [k, v.length])));
ok('level 200+ only at a hidden forge', tab.high.length >= 4 && tab.high.every((a) => a !== 'town'), tab.high);
ok("materials and the chart are kind 'craft' (own odds, never sold)", tab.kinds.every((k) => k === 'craft') && tab.chart === 'craft' && tab.isCraft && !tab.potion && tab.sell.length === 0, tab);

// the drop roll: never under level 40, each tier from its level, at about its odds
const roll = await page.evaluate(async () => {
  const C = await import('/js/online/craft/index.js'), D = C.CRAFT_DATA;
  let s = 7; const rnd = () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0), ((s >>> 0) % 1e6) / 1e6);
  const kill = (level, o = {}, n = 20000, hero = 1, st = null) => { const c = {}; for (let i = 0; i < n; i++) for (const [id, k] of C.craftDrops({ level, pos: { x: 0, z: 0 }, ...o }, rnd, hero, st)) c[id] = (c[id] || 0) + k; return c; };
  return { l20: kill(20), l39: kill(39), l39boss: kill(39, { boss: true }, 500), l45: kill(45), l90: kill(90), l200: kill(200), l260: kill(260), l45lead: kill(45, { leader: true }), boss200: kill(200, { boss: true }, 500),
    remote: kill(200, { _remoteKill: true }, 2000), p1: D.TIERS[0].p,
    hintLow: kill(220, {}, 30000, 120), hintHigh: kill(220, {}, 30000, 175), hintWeak: kill(120, {}, 30000, 175) };
});
const sum = (c, ids) => ids.reduce((s, id) => s + (c[id] || 0), 0);
const T1 = ['cm_orichalcum', 'cm_talos'], T2 = ['cm_moonsilver', 'cm_selene'], T3 = ['cm_ichor', 'cm_phoenix'], T4 = ['cm_adamant', 'cm_titan_ember'], T5 = ['cm_void', 'cm_spark'], ALL = [...T1, ...T2, ...T3, ...T4, ...T5];
ok('no material from monsters under level 40 (20,000 kills each, bosses too)', sum(roll.l20, ALL) === 0 && sum(roll.l39, ALL) === 0 && sum(roll.l39boss, ALL) === 0, { l20: roll.l20, l39: roll.l39 });
ok('level 45: only the first tier, at about its odds', sum(roll.l45, [...T2, ...T3, ...T4, ...T5]) === 0 && Math.abs(roll.l45.cm_orichalcum / 20000 - roll.p1) < .008 && (roll.l45.cm_talos || 0) < 120, roll.l45);
ok('level 90: the second tier (and now and then the first)', roll.l90.cm_moonsilver > 300 && roll.l90.cm_orichalcum > 50 && sum(roll.l90, [...T3, ...T4, ...T5]) === 0, roll.l90);
ok('level 200: the fourth tier, never the fifth', roll.l200.cm_adamant > 150 && sum(roll.l200, T5) === 0, roll.l200);
ok('level 260: the fifth tier', roll.l260.cm_void > 100, roll.l260);
ok('a pack leader drops more; a boss always leaves its tier', roll.l45lead.cm_orichalcum > roll.l45.cm_orichalcum * 3 && roll.boss200.cm_adamant >= 1000, { lead: roll.l45lead.cm_orichalcum, boss: roll.boss200 });
ok("a kill another player made gives nothing here", sum(roll.remote, ALL) === 0, roll.remote);
ok('chart pieces: none under the first hint level, none from weak monsters, some late', !roll.hintLow.forge_chart && !roll.hintWeak.forge_chart && roll.hintHigh.forge_chart > 30, { low: roll.hintLow.forge_chart || 0, weak: roll.hintWeak.forge_chart || 0, high: roll.hintHigh.forge_chart });

// real kills (the hook after the game's own reward)
const kills = await page.evaluate(async () => {
  const g = __g, p = g.player.pos, R = Math.random, out = {};
  const ids = () => new Set(g.pickups.map((l) => l.id));
  for (const lvl of [39, 90]) {
    const before = g.pickups.length; Math.random = () => .0001;
    try { const e = g.spawnEnemy('wolf', p.x + 30, p.z + 30, { level: lvl, spawnFx: false }); e.damage(1e9, g.player, {}); for (let i = 0; i < 5 && !e.dead; i++) e.damage(1e9, g.player, {}); } finally { Math.random = R; }
    out[lvl] = g.pickups.slice(before).map((l) => l.id).filter((id) => /^cm_|^forge_chart$/.test(id));
  }
  return out;
});
ok('a real level-39 kill drops no material', kills[39].length === 0, kills);
ok('a real level-90 kill drops the tier-2 material', kills[90].includes('cm_moonsilver'), kills);

// the artificer in every town
const folk = await page.evaluate(() => { const T = __g.poiTowns || []; return { towns: T.length, with: T.filter((S) => (S.folk || []).some((f) => f.role === 'crafter')).length, marks: T.filter((S) => (__g.tradeSpots(S) || []).some((m) => m.role === 'crafter')).length }; });
ok('an artificer in every town and village (and on the map)', folk.towns > 10 && folk.with === folk.towns && folk.marks === folk.towns, folk);

// the craft flow in Elaia
const setup = await page.evaluate(async () => {
  const g = __g, H = g.hero; H.level = 60; H.items.drachma = 50000; H.addItem('cm_orichalcum', 20); H.addItem('cm_talos', 2); g.flags.craft = {};
  const S = g.poiTowns.find((s) => s.id === 'elaia'), q = g.tradeSpots(S).find((m) => m.role === 'crafter');
  g.teleport(q.x + 2, q.z + 1.5);
  return { at: q && [Math.round(q.x), Math.round(q.z)] };
});
ok('Elaia has an artificer spot', !!setup.at, setup);
ok('she stands there', await until(page, () => [...__g.villagers.values()].some((v) => v.role === 'crafter' && v.S.id === 'elaia' && v.rig?.root?.parent && Math.hypot(v.pos.x - __g.player.pos.x, v.pos.z - __g.player.pos.z) < 12), null, 90));
await page.evaluate(() => { const v = [...__g.villagers.values()].find((x) => x.role === 'crafter' && x.S.id === 'elaia'); __g.teleport(v.pos.x + Math.sin(v.facing || 0) * 1.8, v.pos.z + Math.cos(v.facing || 0) * 1.8); });
await sleep(600);
await page.evaluate(() => { const v = [...__g.villagers.values()].find((x) => x.role === 'crafter' && x.S.id === 'elaia'); __g.poi.folk ? __g.poi.folk.talk(v) : __g.craft.open(v); });
ok('talking to her opens the craft window', await until(page, () => !!document.querySelector('.craftov .cr-list'), null, 20));
const win = await page.evaluate(() => ({
  rows: [...document.querySelectorAll('.cr-rec')].map((li) => [li.dataset.r, li.querySelector('.cr-chip').className.split(' ').pop()]),
  pieces: document.querySelectorAll('.cr-piece').length, needs: [...document.querySelectorAll('.cr-need')].map((x) => x.className), btn: !!document.querySelector('.cr-do:not([disabled])'),
  mats: document.querySelectorAll('.cr-mat').length, secrets: !!document.querySelector('.cr-secrets'),
}));
ok('the list: the level-50 and 60 sets ready, the 80 set shown as a goal (needs level), nothing beyond', win.rows.some(([r, k]) => r === 'r_sparta' && k === 'ok') && win.rows.some(([r, k]) => r === 'r_dawn' && k === 'ok') && win.rows.some(([r, k]) => r === 'r_delphi' && k === 'lock') && !win.rows.some(([r]) => r === 'r_olympian'), win.rows);
ok('a recipe shows its pieces, its materials (owned / needed) and a live Craft button', win.pieces >= 9 && win.needs.length === 2 && win.needs.every((c) => /ok/.test(c)) && win.btn, win);
ok('no hidden-forge talk at level 60', !win.secrets);
if (SHOTS) { await icons(page); await page.screenshot({ path: `${SHOTS}/craft_window_en.png` }); }
const made = await page.evaluate(async () => {
  const g = __g, H = g.hero, D = g.craft.data, before = { o: H.count('cm_orichalcum'), t: H.count('cm_talos'), d: H.count('drachma') };
  document.querySelector('.cr-rec[data-r="r_dawn"]').click();
  await new Promise((r) => setTimeout(r, 200));
  const body = [...document.querySelectorAll('.cr-piece')].find((b) => /_body/.test(b.dataset.p)); body.click();
  await new Promise((r) => setTimeout(r, 200));
  const need = [...document.querySelectorAll('.cr-need b')].map((b) => b.textContent);
  const id = document.querySelector('.cr-piece.on').dataset.p;
  document.querySelector('.cr-do').click();
  await new Promise((r) => setTimeout(r, 300));
  return { id, need, owned: H.gearOwned.includes(id) || H.weapons.includes(id), after: { o: H.count('cm_orichalcum'), t: H.count('cm_talos'), d: H.count('drachma') }, before, done: !!document.querySelector('.cr-done .cr-burst'), fee: D.RECIPES.find((R) => R.id === 'r_dawn').drachma };
});
ok('crafting the First Dawn armour: the piece is hers (Epic, level 60)', made.owned && /^set_dawn_body(@60)?\^e$/.test(made.id), made);
ok('it took the materials (body armour x1.5 of the shards) and the fee', made.before.o - made.after.o === 18 && made.before.t - made.after.t === 1 && made.before.d - made.after.d === made.fee, made);
ok('the craft moment plays', made.done);
if (SHOTS) { await icons(page); await sleep(500); await page.screenshot({ path: `${SHOTS}/craft_moment_en.png` }); }
const again = await page.evaluate(async () => {
  document.querySelector('.cr-ok').click(); await new Promise((r) => setTimeout(r, 200));
  document.querySelector('.cr-rec[data-r="r_dawn"]').click(); await new Promise((r) => setTimeout(r, 200));
  [...document.querySelectorAll('.cr-piece')].find((b) => /_body/.test(b.dataset.p)).click(); await new Promise((r) => setTimeout(r, 200));
  return { disabled: !!document.querySelector('.cr-do[disabled]'), why: document.querySelector('.qlocked')?.textContent, miss: [...document.querySelectorAll('.cr-need.miss')].length };
});
ok('without enough materials the button greys and says why', again.disabled && /Missing materials/.test(again.why || '') && again.miss >= 1, again);
// a forge's recipe is not made in a town
const town200 = await page.evaluate(() => { const g = __g, R = g.craft.data.RECIPES.find((x) => x.id === 'r_athena'), P = g.craft.recipePieces(R)[0]; g.hero.level = 205; return g.craft.whyNot(g, R, P.id, 'town')?.en; });
ok('a level-200 recipe cannot be made at a town artificer', /hidden place/.test(town200 || ''), town200);
await page.evaluate(() => { __g.ui.closeShop?.(); });

// the hints, gated by level
const hints = await page.evaluate(async () => {
  const g = __g, H = g.hero, D = g.craft.data, out = {};
  g.flags.craft = {}; H.level = 150;
  out.rum150 = g.craft.rumoursFor(g).map((F) => F.id);
  H.level = 190; out.rum190 = g.craft.rumoursFor(g).map((F) => F.id);
  H.level = 260; out.rum260 = g.craft.rumoursFor(g).map((F) => F.id);
  H.level = 175; g.flags.craft = {};
  const pins = () => [...g.mapPins.entries()].filter(([k]) => /^craft/.test(k)).map(([k, m]) => [k, m.kind, Math.round(Math.hypot(m.x - D.FORGES[0].x, m.z - D.FORGES[0].z))]);
  g.give(D.HINTS.item, 3, true);
  const read = async () => { g.onUseItem(D.HINTS.item); await new Promise((r) => setTimeout(r, 300)); for (let i = 0; i < 12 && g.cutscene; i++) { await new Promise((r) => setTimeout(r, 500)); g.ui._adv?.(); } };
  out.pins0 = pins();
  await read(); out.p1 = g.flags.craft.pieces?.lemnos; out.pins1 = pins();
  await read(); out.p2 = g.flags.craft.pieces?.lemnos; out.pins2 = pins();
  await read(); out.p3 = g.flags.craft.pieces?.lemnos; out.pins3 = pins();
  out.left = H.count(D.HINTS.item);
  return out;
});
ok('no rumour at 150; Lemnos at 190; all three at 260', hints.rum150.length === 0 && hints.rum190.join() === 'lemnos' && hints.rum260.length === 3, hints);
ok('no forge on the map before any hint', hints.pins0.length === 0, hints.pins0);
ok('the first chart piece: the riddle only, no pin', hints.p1 === 1 && hints.pins1.length === 0, hints);
ok('the second: a rough "somewhere here" pin within the first radius', hints.p2 === 2 && hints.pins2.length === 1 && hints.pins2[0][1] === 'qlock' && hints.pins2[0][2] <= 420, hints.pins2);
ok('the third: a closer pin', hints.p3 === 3 && hints.pins3[0][2] <= 130 && hints.pins3[0][2] < hints.pins2[0][2], hints.pins3);
ok('the charts were used up', hints.left === 0, hints.left);

// a hidden forge: in the world, off the map until found, found by walking up to it, its recipes only there
const pre = await page.evaluate(() => { const g = __g; g.flags.craft = {}; g.craft.syncPins(g); const F = g.craft.data.FORGES[0];
  const mk = g.map?.markers?.() || []; return { inScene: g.craft.forges.every((f) => f.root.parent === g.scene), onMap: mk.filter((m) => /craft_/.test(m.id)).length, x: F.x, z: F.z }; });
ok('the forges stand in the world from the start', pre.inScene);
ok('no forge on the map until found', pre.onMap === 0, pre);
await page.evaluate(({ x, z }) => { __g.godmode = true; __g.hero.level = 215; __g.teleport(x + 30, z + 6); }, pre);
await sleep(3000);
const notYet = await page.evaluate(() => !!__g.flags.craft?.found?.lemnos);
ok('30 m away it is not found yet', !notYet);
await page.evaluate(({ x, z }) => { __g.teleport(x + 7, z + 5); }, pre);
ok('walking up to it finds it', await until(page, () => !!__g.flags.craft?.found?.lemnos, null, 60));
const after = await page.evaluate(() => { const g = __g, mk = g.map?.markers?.() || []; return mk.filter((m) => /craft_/.test(m.id)).map((m) => [m.id, m.kind]); });
ok('found: its mark is on the map now', after.some(([id, k]) => id === 'pin_craft_lemnos' && k === 'crafter'), after);
await page.evaluate(() => { const g = __g, H = g.hero; H.items.drachma = 500000; H.addItem('cm_adamant', 40); H.addItem('cm_titan_ember', 4); H.addItem('cm_ichor', 20); H.addItem('cm_phoenix', 2); g.craft.openForge(g.craft.data.FORGES[0]); });
ok('its window opens at the forge', await until(page, () => !!document.querySelector('.craftov.cr-forge .cr-list'), null, 20));
const fw = await page.evaluate(() => ({ rows: [...document.querySelectorAll('.cr-rec')].map((li) => li.dataset.r), btn: !!document.querySelector('.cr-do:not([disabled])') }));
ok("the forge lists only its own recipes (Athena's, Zeus')", fw.rows.join() === 'r_athena,r_zeus' && fw.btn, fw);
if (SHOTS) { await icons(page); await sleep(300); await page.screenshot({ path: `${SHOTS}/craft_forge_window_en.png` }); }
const fm = await page.evaluate(async () => { const H = __g.hero; document.querySelector('.cr-do').click(); await new Promise((r) => setTimeout(r, 300)); const id = document.querySelector('.cr-done') && [...H.gearOwned, ...H.weapons].find((x) => /^set_athena_.*\^l$/.test(x)); return id; });
ok('a Legendary Athena piece crafted at the forge', /^set_athena_.*\^l$/.test(fm || ''), fm);
await page.evaluate(() => __g.ui.closeShop?.());
if (SHOTS) {
  for (const [i, nm] of [[0, 'lemnos'], [1, 'caldera'], [2, 'firstfire']]) {
    await page.evaluate((i) => { const F = __g.craft.data.FORGES[i]; __g.teleport(F.x, F.z + 7); }, i);
    await sleep(12000);
    await page.screenshot({ path: `${SHOTS}/craft_forge_${nm}.png` });
  }
}
ok('no page errors online', page.errors.length === 0, page.errors.slice(0, 3));
await ctx.close();

// Hebrew window
if (SHOTS || process.env.HE) {
  const B = await boot('play=1&nohow=1&nosave=1&lang=he&mode=online&lvl=200&story=ch2&place=elaia&hour=11&rain=0');
  await until(B.page, () => !!__g.craft?.forges, null, 60);
  await B.page.evaluate(() => { const g = __g, H = g.hero; H.items.drachma = 90000; H.addItem('cm_adamant', 12); H.addItem('cm_titan_ember', 1); H.addItem('cm_ichor', 14); H.addItem('cm_phoenix', 1); H.addItem('cm_moonsilver', 9); g.flags.craft = { pieces: { lemnos: 1 } };
    const v = [...g.villagers.values()].find((x) => x.role === 'crafter'); if (v) g.craft.open(v); else g.craft.open(null); });
  await until(B.page, () => !!document.querySelector('.craftov .cr-list'), null, 20);
  await icons(B.page); await sleep(15000); // (the icons are drawn one by one: reopen once they are all cached)
  await B.page.evaluate(() => { __g.ui.closeShop?.(); const v = [...__g.villagers.values()].find((x) => x.role === 'crafter'); __g.craft.open(v || null); });
  await until(B.page, () => !!document.querySelector('.craftov .cr-list'), null, 20); await icons(B.page);
  const he = await B.page.evaluate(() => ({ title: document.querySelector('#crttl')?.textContent, secrets: !!document.querySelector('.cr-secrets .cr-sec') }));
  ok('Hebrew: the window in Hebrew, with the hidden forges', /האומנית/.test(he.title || '') && he.secrets, he);
  if (SHOTS) await B.page.screenshot({ path: `${SHOTS}/craft_window_he.png` });
  await B.page.evaluate(() => document.querySelector('.cr-secrets')?.scrollIntoView());
  if (SHOTS) { await sleep(300); await B.page.screenshot({ path: `${SHOTS}/craft_window_he_secrets.png` }); }
  await B.ctx.close();
}

// ------------------------------------------------------------------ the campaign: nothing of it
const C = await boot('play=1&nohow=1&nosave=1&lang=en&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11');
await sleep(2000);
const camp = await C.page.evaluate(async () => { const { ITEMS } = await import('/js/weapons.js'); return { craft: !!__g.craft, crafters: (__g.poiTowns || []).filter((S) => (S.folk || []).some((f) => f.role === 'crafter')).length, mats: !!ITEMS.cm_orichalcum }; });
ok('the campaign: no crafting, no artificer, no materials', !camp.craft && camp.crafters === 0 && !camp.mats, camp);
await C.ctx.close();

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
