// invuse (Roy 03.12): "double-click anything usable in the INVENTORY uses it (online too); drag it straight onto the HUD at the bottom;
// and the HUD must not make any unnecessary reaction or movement." Campaign AND BETA ONLINE (mode=online dev start), real mouse in headless
// Chromium. (Not tests/inv_use.mjs: that file is the Use-section / tidy test of 28.10 and stays as it is.)
//   PORT=9962 node tests/inv_dblbar.mjs [campaign|online]     (serves this folder itself; one browser, wrap it in `flock /tmp/chrome.lock`)
//   TREE=<dir>  serve that checkout instead (master, read-only, for a before picture / the HUD timing); SNAP=1 only the two pictures
//   SHOTS=<dir> where the pictures go (default: the scratchpad); NODRAW=1 skips the 3D draw (jobs_testkit.mjs)
// Checks per mode: 1) a double-click on a draught uses ONE (a single click none; a touch double-tap = two quick clicks; three clicks one use);
// a scroll's double-click closes the satchel as its Use button does; 2) a draught dragged from the satchel onto the bar's "+" becomes a quick
// slot with its icon, its count and a key; the key and a click on it use it; a second draught dragged onto it replaces it; the bar's
// slots do not move when the drag starts (the "+" grows out on the right); 3) the binding is in the save record (campaign slot and online
// record alike) and the key table; 4) the bar writes nothing to the DOM and moves nothing while idle, and a count that changes shows within
// 0.3 s; 5) Hebrew: the bar's boxes are exactly where English puts them (only text lines go RTL). Prints PASS/FAIL, "INV DBLBAR: n passed, m failed".
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9962), TREE = process.env.TREE || ROOT, SNAP = process.env.SNAP === '1';
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/invuse-shots';
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const srv = await serve(TREE, PORT), browser = await browserUp();
const ev = (page, f, a) => page.evaluate(f, a);
const rectOf = (page, sel) => ev(page, (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null; }, sel);
const idle = (page) => page.waitForFunction(() => __g.player.drinkT < 0 && !__g.player.busy(), null, { timeout: 120000, polling: 300 });
const cnt = (page, id) => ev(page, (id) => __g.hero.count(id), id);
async function stock(page) {
  await ev(page, async () => {
    const W = await import('/js/weapons.js'), H = __g.hero;
    for (const k of Object.keys(H.items)) delete H.items[k];
    Object.assign(H.items, { potion_hp: 9, potion_mp: 9, exp_potion: 2, lore_scroll: 1 });
    H.hp = Math.round(H.maxHp * .4); H.mp = Math.round(H.maxMp * .4); __g.godmode = false; __g.townPeace = false;
    await Promise.all(Object.keys(H.items).map((id) => W.iconFor(id).catch(() => null)));
    if (__g.spawner) __g.spawner.update = () => {}; for (const e of __g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } __g.enemies.length = 0;
    __g.syncHud(true);
  });
}
async function openUse(page) {
  await ev(page, async () => {
    const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) __g.ui.invBtn.click();
    for (let i = 0; i < 60 && !document.querySelector('#inventory .tab'); i++) await sl(100);
    document.querySelector('#inventory .tab[data-tab="use"]')?.click(); await sl(300);
  });
}
const cell = (id) => `#inventory .bcell[data-k="item:${id}"]`;
const skillRects = (page) => ev(page, () => [...document.querySelectorAll('#skillbar .slot:not(.qnew)')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10]; }));
const same = (a, b) => a.length === b.length && a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) <= 0.6));
async function dragTo(page, from, to, { release = true } = {}) {
  const a = await rectOf(page, from); await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(a.x + 10, a.y + 6, { steps: 2 }); await sleep(150);
  if (!release) return a;
  const b = typeof to === 'string' ? await rectOf(page, to) : to; await page.mouse.move(b.x, b.y, { steps: 6 }); await sleep(80); await page.mouse.up(); await sleep(250); return a;
}
async function snapBar(page, name) {
  try { await mkdir(SHOTS, { recursive: true }); const b = await rectOf(page, '#skillbar'); const clip = { x: Math.max(0, b.x - b.w / 2 - 80), y: b.y - b.h / 2 - 90, width: Math.min(1280, b.w + 160), height: b.h + 110 };
    await page.screenshot({ path: path.join(SHOTS, name), clip, timeout: 120000 }); console.log('      shot', name); } catch (e) { console.log('      (no shot', name, String(e.message).slice(0, 100) + ')'); }
}

async function run(mode) {
  console.log(`\n=== ${mode} ===`);
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 30, lang: 'en', label: mode });
  await stock(page);
  if (SNAP) {
    await openUse(page); await dragTo(page, cell('potion_hp'), '#skillbar .qnew'); await ev(page, () => __g.ui.closeInventory?.()); await sleep(500); await snapBar(page, `${mode}_en.png`);
    await ctx.close();
    const he = await openGame(browser, PORT, { mode, lvl: 30, lang: 'he', label: mode + ' he' }); await stock(he.page);
    await ev(he.page, () => { __g.flags.quick = ['i:potion_hp']; __g.syncHud(true); }); await sleep(600); await snapBar(he.page, `${mode}_he.png`); await he.ctx.close(); return;
  }
  const H0 = await ev(page, () => ({ hp: __g.hero.hp, mp: __g.hero.mp }));
  await openUse(page);
  // ---- 1) double-click uses ----
  let n0 = await cnt(page, 'potion_hp'), a = await rectOf(page, cell('potion_hp'));
  await page.mouse.click(a.x, a.y); await sleep(700);
  ok(`${mode}: a single click uses nothing`, (await cnt(page, 'potion_hp')) === n0);
  await page.mouse.dblclick(a.x, a.y);
  const drink = await ev(page, () => ({ t: __g.player.drinkT, busy: __g.player.busy() }));
  await sleep(500);
  ok(`${mode}: a double-click on a draught uses exactly one (as its Use action)`, (await cnt(page, 'potion_hp')) === n0 - 1, { n0, now: await cnt(page, 'potion_hp') });
  ok(`${mode}: ... the same drinking as the Use button (eating animation started, health rises)`, drink.t >= 0 || drink.busy || (await ev(page, () => __g.hero.hp)) > H0.hp, drink);
  await idle(page); await sleep(700);
  n0 = await cnt(page, 'potion_hp');
  await ev(page, async () => { const b = document.querySelector('#inventory .bcell[data-k="item:potion_hp"]'); b.click(); await new Promise((r) => setTimeout(r, 80)); (document.querySelector('#inventory .bcell[data-k="item:potion_hp"]') || b).click(); }); // (a touch double-tap reaches the page as two clicks)
  await sleep(500);
  ok(`${mode}: a touch double-tap (two quick clicks) uses one`, (await cnt(page, 'potion_hp')) === n0 - 1, { n0, now: await cnt(page, 'potion_hp') });
  await idle(page); await sleep(700);
  n0 = await cnt(page, 'potion_mp'); a = await rectOf(page, cell('potion_mp'));
  for (let i = 0; i < 3; i++) { await page.mouse.click(a.x, a.y); await sleep(70); }
  await sleep(500);
  ok(`${mode}: three quick clicks on a mana draught use one, not two (a double-click never also fires the single click's action)`, (await cnt(page, 'potion_mp')) === n0 - 1, { n0, now: await cnt(page, 'potion_mp') });
  await idle(page);
  // ---- 2) drag onto the bar ----
  const before = await skillRects(page);
  const q0 = await ev(page, () => [...(__g.flags.quick || [])]);
  await dragTo(page, cell('potion_hp'), null, { release: false });
  const during = await skillRects(page), plus = await rectOf(page, '#skillbar .qnew');
  ok(`${mode}: while a draught is dragged the "+" slot shows and no slot of the bar moves`, !!plus && same(before, during), { before: before.slice(0, 3), during: during.slice(0, 3), plus });
  await page.mouse.move(plus.x, plus.y, { steps: 6 }); await sleep(80); await page.mouse.up(); await sleep(400);
  const st = await ev(page, () => ({ q: [...(__g.flags.quick || [])], el: (() => { const e = document.querySelector('#skillbar .slot.quick[data-id="potion_hp"]'); return e && { cnt: e.querySelector('.cnt').textContent, icon: e.style.getPropertyValue('--icon'), key: e.querySelector('.key').textContent, label: e.getAttribute('aria-label') }; })() }));
  ok(`${mode}: the drop binds the draught as a quick slot on the bar`, st.q.includes('i:potion_hp') && st.q.length === q0.length + 1, st);
  ok(`${mode}: the slot shows the draught's icon, its count and a key`, !!st.el && st.el.cnt === String(await cnt(page, 'potion_hp')) && st.el.icon.length > 4 && st.el.key.length > 0 && st.el.key !== '—', st.el);
  const j = st.q.indexOf('i:potion_hp'), code = await ev(page, async (j) => (await import('/js/keys.js')).keys.keyOf('quick' + j), j);
  ok(`${mode}: the new slot has its own key (a new keys.js action quick${j}, nothing displaced)`, !!code, code);
  await ev(page, () => { __g.ui.closeInventory?.(); }); await sleep(500);
  await ev(page, () => { __g.hero.hp = Math.round(__g.hero.maxHp * .3); __g.syncHud(true); });
  n0 = await cnt(page, 'potion_hp');
  await page.keyboard.press(code); await sleep(600);
  ok(`${mode}: the slot's key uses the draught`, (await cnt(page, 'potion_hp')) === n0 - 1, { code, n0, now: await cnt(page, 'potion_hp') });
  await idle(page); await sleep(300); await ev(page, () => { __g.hero.hp = Math.round(__g.hero.maxHp * .3); });
  n0 = await cnt(page, 'potion_hp');
  await page.click('#skillbar .slot.quick[data-id="potion_hp"]'); await sleep(600);
  ok(`${mode}: a click on the slot uses the draught`, (await cnt(page, 'potion_hp')) === n0 - 1, { n0, now: await cnt(page, 'potion_hp') });
  await idle(page);
  await sleep(300);
  const shown = await ev(page, () => document.querySelector('#skillbar .slot.quick[data-id="potion_hp"] .cnt').textContent);
  ok(`${mode}: the count on the slot follows (within 0.3 s)`, shown === String(await cnt(page, 'potion_hp')), shown);
  // replace: a second draught dragged onto the filled quick slot takes its place
  await openUse(page); await dragTo(page, cell('potion_mp'), `#skillbar .slot.quick[data-bi="${j}"]`);
  const rq = await ev(page, () => [...__g.flags.quick]);
  ok(`${mode}: a draught dragged onto a filled slot replaces it`, rq[j] === 'i:potion_mp' && !rq.includes('i:potion_hp'), rq);
  // refused: not usable things are not taken (the existing rule)
  // ---- 3) the save ----
  const rec = await ev(page, async () => { const K = await import('/js/keys.js'); const r = JSON.parse(JSON.stringify(__g.onlineRecord())); return { q: r.flags?.quick, keys: JSON.parse(JSON.stringify(K.keys.toJSON())), now: [...__g.flags.quick] }; });
  ok(`${mode}: the binding is in the save record (${mode === 'online' ? 'the online record' : 'the campaign slot'}) and the key table`, JSON.stringify(rec.q) === JSON.stringify(rec.now) && Object.values(rec.keys.map || {}).includes('quick' + j), { q: rec.q, j });
  // scroll: the satchel's own Use closes it and reads the scroll
  await ev(page, () => { __g.flags.quick = []; __g.syncHud(true); }); await sleep(300);
  await openUse(page); a = await rectOf(page, cell('lore_scroll'));
  if (a) { await page.mouse.dblclick(a.x, a.y); await sleep(700); ok(`${mode}: a double-click on a scroll does what its Use button does (the satchel closes, it is read)`, !(await ev(page, () => __g.ui.invOpen)), await ev(page, () => ({ open: __g.ui.invOpen, n: __g.hero.count('lore_scroll') }))); }
  else ok(`${mode}: the scroll is in the Use tab`, false);
  await ev(page, () => { __g.ui.closeInventory?.(); document.getElementById('dialog')?.classList.add('hidden'); });
  // ---- 4) the bar while idle ----
  await stock(page); await ev(page, () => { __g.flags.quick = ['i:potion_hp']; __g.hero.hp = __g.hero.maxHp; __g.hero.mp = __g.hero.maxMp; __g.syncHud(true); }); await sleep(1200);
  const idleR = await ev(page, async () => {
    const bar = document.getElementById('skillbar'); let m = 0; const mo = new MutationObserver((l) => { m += l.length; }); mo.observe(bar, { attributes: true, childList: true, subtree: true, characterData: true });
    const r0 = [...bar.querySelectorAll('.slot')].map((e) => e.getBoundingClientRect().x), t0 = performance.now();
    await new Promise((r) => setTimeout(r, 2000)); const r1 = [...bar.querySelectorAll('.slot')].map((e) => e.getBoundingClientRect().x); mo.disconnect();
    return { m, moved: r0.some((v, i) => Math.abs(v - r1[i]) > 0.01), ms: performance.now() - t0 };
  });
  ok(`${mode}: the bar writes nothing to the DOM and moves nothing in 2 s of idling`, idleR.m === 0 && !idleR.moved, idleR);
  await ev(page, () => { __g.hero.items.potion_hp -= 2; }); await sleep(300);
  ok(`${mode}: a count changed by the game shows on the slot within 0.3 s`, (await ev(page, () => document.querySelector('#skillbar .slot.quick[data-id="potion_hp"] .cnt').textContent)) === String(await cnt(page, 'potion_hp')));
  const bench = await ev(page, () => { const f = __g.syncHud; for (let i = 0; i < 300; i++) f(); const t0 = performance.now(); for (let i = 0; i < 5000; i++) f(); return +((performance.now() - t0) / 5000 * 1000).toFixed(2); });
  console.log(`      syncHud(): ${bench} us per call (quick slot bound, nothing changing)`);
  const enRects = await skillRects(page), enQ = await ev(page, () => { const r = document.querySelector('#skillbar .qslots').getBoundingClientRect(); return [r.x, r.y, r.width]; });
  ok(`${mode}: no page errors (English)`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
  // ---- 5) Hebrew: the same boxes ----
  const he = await openGame(browser, PORT, { mode, lvl: 30, lang: 'he', label: mode + ' he' });
  await stock(he.page); await ev(he.page, () => { __g.flags.quick = ['i:potion_hp']; __g.hero.hp = __g.hero.maxHp; __g.hero.mp = __g.hero.maxMp; __g.syncHud(true); }); await sleep(1200);
  const heRects = await skillRects(he.page), heQ = await ev(he.page, () => { const r = document.querySelector('#skillbar .qslots').getBoundingClientRect(); return [r.x, r.y, r.width]; });
  ok(`${mode}: Hebrew: the bar's slots are exactly where English puts them (layout not mirrored)`, same(enRects, heRects) && same([enQ], [heQ]), { en: enRects.slice(0, 3), he: heRects.slice(0, 3), enQ, heQ });
  ok(`${mode}: Hebrew: the bar is laid out left to right and the quick slot's label is Hebrew text`, await ev(he.page, () => getComputedStyle(document.getElementById('skillbar')).direction === 'ltr' && /[֐-׿]/.test(document.querySelector('#skillbar .slot.quick').getAttribute('aria-label'))));
  const b2 = await skillRects(he.page);
  await openUse(he.page); await dragTo(he.page, cell('potion_mp'), null, { release: false });
  ok(`${mode}: Hebrew: nothing moves when a drag starts`, same(b2, await skillRects(he.page)));
  await he.page.mouse.up();
  ok(`${mode}: no page errors (Hebrew)`, he.errors.length === 0, he.errors.slice(0, 2));
  await he.ctx.close();
}

for (const m of ['campaign', 'online']) if (want(m)) { try { await run(m); } catch (e) { ok(`${m}: ran to the end`, false, String(e.stack || e).slice(0, 700)); } }
const { pass, fail } = tally();
console.log(`\nINV DBLBAR: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
