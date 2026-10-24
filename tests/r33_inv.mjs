// Round 33 INV checks (Roy: "the satchel says V, not VAL"; "the preview cuts her head off"; "what I'm wearing belongs in the
// preview window: drag to wear or take off, and double-click too"). Runs the real game in headless Chromium and drives it with
// the mouse and keys like a player, plus a few direct reads.
//   PORT=8985 node tests/r33_inv.mjs           (a static server serving this folder on PORT)
//   PW_CORE=<playwright-core/index.mjs>  CHROMIUM=<chromium binary>   (defaults: the paths the round's machines use)
// Prints one line per check and "R33 INV: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 8995);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.addInitScript(() => { try { localStorage.removeItem('so_winpos_v1'); localStorage.removeItem('so_winpos_v2'); localStorage.removeItem('so_pv_open'); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lvl=300&story=ch2&god=1&newv=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(1500);

// a full armoury (the MAX code), and her worn pieces taken off so each check starts from a known state
const ids = await page.evaluate(async () => {
  const g = __g, H = g.hero, C = await import('/js/cheats.js'), CAT = await import('/js/catalog.js');
  C.enterCode(g, 'MAX');
  const of = (slot) => H.gearOwned.filter((id) => CAT.itemInfo(id)?.slot === slot && H.canWear(id));
  const wt = (c) => H.weapons.filter((id) => CAT.itemInfo(id)?.weaponType === c && H.canWield(id));
  for (const k of ['head', 'body', 'feet', 'back', 'shield']) H.wear(null, k);
  g.player.equip(wt('sword1')[0]); g.player.wearGear();
  return { helm: of('helmet')[0], helm2: of('helmet')[1], boots: of('boots')[0], wings: of('wings').find((id) => /icarus|dragon/.test(id)) || of('wings')[0], body: of('body')[0],
    shield: H.gearOwned.find((id) => CAT.itemInfo(id)?.slot === 'shield' || CAT.itemInfo(id)?.weaponType === 'shield'), sword: wt('sword1')[0], sword2: wt('sword1')[1], spear: wt('spear2')[0], pair: wt('dualSword')[0] };
});
console.log('  ..', JSON.stringify(ids));
const H = (expr) => page.evaluate(expr);
const openSatchel = async (tab = 'gear') => {
  await page.evaluate(async (tab) => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(300); }
    document.querySelector(`#inventory .tab[data-tab="${tab}"]`).click(); await sleep(120);
    if (!__g.ui.previewOpen()) { document.querySelector('#inventory .pvbtn').click(); await sleep(400); }
  }, tab);
  await sleep(300);
};
// a satchel card of item `id` (filters cleared, scrolled into view), as a locator
const card = async (id, tab) => {
  await openSatchel(tab);
  const k = await page.evaluate(async (id) => {
    const r = document.querySelector('#inventory .ireset'); r?.click(); await new Promise((r) => setTimeout(r, 80));
    const q = document.querySelector('#inventory input[data-f="q"]');
    const c = [...document.querySelectorAll('#inventory .icard')].find((b) => b.dataset.k.endsWith(':' + id));
    c?.scrollIntoView({ block: 'center' }); return c ? c.dataset.k : null;
  }, id);
  return k ? page.locator(`#inventory .icard[data-k="${k}"]`) : null;
};
// a mouse drag from one element to another, in steps (pointer events, as a player's hand)
async function dragTo(src, dst) {
  const a = await src.boundingBox(), b = await dst.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2 + 6, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 }); await sleep(80);
  await page.mouse.up(); await sleep(450);
}
const slot = (s) => page.locator(`#previewwin .pdslot[data-slot="${s}"]`);
const worn = () => H(() => ({ ...__g.hero.gear, weapon: __g.hero.weapon }));

// ============================================================================ 1. her name: VAL, in both languages
await openSatchel('weapons');
const nameEn = await H(() => document.querySelector('#inventory .who .wtxt b')?.textContent.trim());
await page.evaluate(async () => { const I = await import('/js/i18n.js'); __g.ui.closeInventory(); I.setLang('he'); });
await sleep(300); await openSatchel('weapons');
const nameHe = await H(() => document.querySelector('#inventory .who .wtxt b')?.textContent.trim());
ok('the satchel names her VAL (English)', nameEn === 'VAL', nameEn);
ok('the satchel names her VAL (Hebrew)', nameHe === 'VAL', nameHe);
const pdHe = await H(() => [...document.querySelectorAll('#previewwin .pdcap')].map((x) => x.textContent).join('|'));
ok('the worn slots are labelled in Hebrew', /ראש/.test(pdHe) && /יד ימין/.test(pdHe), pdHe);
await page.evaluate(async () => { const I = await import('/js/i18n.js'); __g.ui.closeInventory(); I.setLang('en'); });
await sleep(300);

// ============================================================================ 2. the slots, in the preview window
await openSatchel('gear');
const lay = await H(() => {
  const w = document.getElementById('previewwin'), view = w.querySelector('.pvview').getBoundingClientRect();
  const S = [...w.querySelectorAll('.pdslot')].map((b) => ({ s: b.dataset.slot, r: b.getBoundingClientRect() }));
  return { slots: S.map((x) => x.s), sizes: S.map((x) => [Math.round(x.r.width), Math.round(x.r.height)]), left: S.filter((x) => x.r.right <= view.left + 1).map((x) => x.s), right: S.filter((x) => x.r.left >= view.right - 1).map((x) => x.s),
    stripGone: !document.querySelector('#inventory .eqstrip, #inventory .eqslot') }; // (v31 T3: the satchel has no worn strip of its own any more)
});
ok('the preview window holds every worn slot', ['head', 'back', 'body', 'feet', 'main', 'shield', 'mount'].every((s) => lay.slots.includes(s)), lay.slots.join(','));
ok('slots sit around her (armour one side, hands and mount the other)', lay.left.length === 4 && lay.right.length === 3, `${lay.left} | ${lay.right}`);
ok('slot icons are 48 px wells (56 px framed)', lay.sizes.every(([w, h]) => w === 56 && h === 56), JSON.stringify(lay.sizes[0]));
ok("the satchel has no worn strip of its own: the preview's slots are the one place for worn gear (v31 T3)", lay.stripGone);

// ============================================================================ 3. drag and double-click
// drag a helmet card onto the head slot: worn
let c = await card(ids.helm, 'gear');
await dragTo(c, slot('head'));
ok('drag a helmet from the satchel onto the head slot: worn', (await worn()).head === ids.helm, (await worn()).head);
ok('the head slot shows it', await H(() => document.querySelector('#previewwin .pdslot[data-slot="head"]').dataset.k?.endsWith(':' + __g.hero.gear.head)));
// a helmet dropped on the boots slot is refused
c = await card(ids.helm2, 'gear');
await dragTo(c, slot('feet'));
ok('a helmet dropped on the boots slot is refused', (await worn()).head === ids.helm && !(await worn()).feet);
// drag the head slot back into the satchel: taken off
await dragTo(slot('head'), page.locator('#inventory .gearcol'));
ok('drag the head slot into the satchel: taken off', (await worn()).head === null);
// boots dropped onto her (the 3D view): worn in their own slot
c = await card(ids.boots, 'gear');
await dragTo(c, page.locator('#previewwin .pvview'));
ok('boots dropped onto her: worn on her feet', (await worn()).feet === ids.boots);
// double-click a bag card: worn; double-click its slot: taken off
c = await card(ids.wings, 'gear');
await c.dblclick(); await sleep(450);
ok('double-click a bag item: worn (wings)', (await worn()).back === ids.wings);
await slot('back').dblclick(); await sleep(450);
ok('double-click a worn slot: taken off', (await worn()).back === null);
// double-click a worn card in the satchel takes it off too
c = await card(ids.boots, 'gear');
await c.dblclick(); await sleep(450);
ok('double-click a worn card in the satchel: taken off', (await worn()).feet === null);
// a weapon dragged onto the main hand: in her hand; the weapon hand never empties
c = await card(ids.sword2, 'weapons');
await dragTo(c, slot('main'));
ok('drag a sword onto the main hand: in her hand', (await worn()).weapon === ids.sword2);
await slot('main').dblclick(); await sleep(400);
ok('double-click the main hand keeps a weapon (she always holds one)', (await worn()).weapon === ids.sword2);
// shield onto the off-hand beside a one-hander: held; with a pair in her hands it is refused (the game's own hands rule)
c = await card(ids.shield, 'weapons');
await dragTo(c, slot('shield'));
ok('drag a shield onto the off-hand: held', (await worn()).shield === ids.shield);
c = await card(ids.pair, 'weapons');
await c.dblclick(); await sleep(450);
const afterPair = await worn();
ok('double-click a pair: both hands, the shield put away (hands rule)', afterPair.weapon === ids.pair && !afterPair.shield);
ok('the off-hand slot shows both hands', await H(() => document.querySelector('#previewwin .pdslot[data-slot="shield"]').classList.contains('both')));
c = await card(ids.shield, 'weapons');
await dragTo(c, slot('shield'));
ok('a shield dropped beside a pair is refused', !(await worn()).shield);
// keyboard: a focused slot, Delete takes it off
c = await card(ids.helm, 'gear'); await c.dblclick(); await sleep(400);
await slot('head').focus(); await page.keyboard.press('Delete'); await sleep(400);
ok('keyboard: Delete on a focused slot takes it off', (await worn()).head === null);
// keyboard: the detail pane's Equip button still works (Enter)
c = await card(ids.body, 'gear'); await c.click(); await sleep(200);
await page.locator('#inventory .detail .act .go').focus(); await page.keyboard.press('Enter'); await sleep(450);
ok("keyboard: the detail pane's Equip button still wears it", (await worn()).body === ids.body);
// hover tooltip on a worn slot
await page.mouse.move(0, 0); await sleep(100);
await slot('body').hover(); await sleep(300); await slot('body').hover({ position: { x: 30, y: 30 } });
let tip = null; for (let i = 0; i < 20 && !tip; i++) { await sleep(150); tip = await H(() => { const t = document.getElementById('itemtip'); return t.classList.contains('on') ? t.textContent.replace(/\s+/g, ' ').slice(0, 80) : null; }); }
ok('hovering a worn slot shows the item tooltip', !!tip, tip || '');
// ============================================================================ 3b. docked to the satchel, closes with it (Roy, INV2)
const pvVis = () => H(() => { const w = document.getElementById('previewwin'); return !!w && !w.classList.contains('hidden') && w.getClientRects().length > 0; });
const rects = () => H(() => { const r = (s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b && { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width) }; }; return { book: r('#inventory .invbook'), pv: r('#previewwin') }; });
let R0 = await rects();
ok('docked at 1280x720: the preview sits on the satchel\'s detail side, inside its edge', R0.pv.r <= R0.book.r && R0.pv.l >= R0.book.l && R0.pv.l > (R0.book.l + R0.book.r) / 2, JSON.stringify(R0));
// drag the satchel by its head: the preview moves with it, by the same amount
await (async () => { const b = await page.locator('#inventory .invhead .who').boundingBox(); await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x - 10, b.y + 40, { steps: 6 }); await page.mouse.up(); await sleep(200); })();
let R1 = await rects();
ok('dragging the satchel carries the preview along (one unit)', R1.pv.l - R0.pv.l === R1.book.l - R0.book.l && R1.pv.t - R0.pv.t === R1.book.t - R0.book.t && R1.book.t !== R0.book.t, `${R1.book.l - R0.book.l},${R1.book.t - R0.book.t} / ${R1.pv.l - R0.pv.l},${R1.pv.t - R0.pv.t}`);
// and the preview's own title bar drags the pair
await (async () => { const b = await page.locator('#previewwin .whead h3').boundingBox(); await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 5, b.y - 20, { steps: 6 }); await page.mouse.up(); await sleep(200); })();
let R2 = await rects();
ok("the preview's title bar drags the satchel with it", R2.pv.l - R1.pv.l === R2.book.l - R1.book.l && R2.pv.t - R1.pv.t === R2.book.t - R1.book.t && R2.book.t !== R1.book.t, `${R2.book.l - R1.book.l},${R2.book.t - R1.book.t} / ${R2.pv.l - R1.pv.l},${R2.pv.t - R1.pv.t}`);
// a wide screen: side by side, touching
await page.setViewportSize({ width: 1700, height: 900 }); await sleep(500);
let R3 = await rects();
ok('a wide screen: docked beside the satchel, all on screen', Math.abs(R3.pv.l - R3.book.r - 6) <= 1 && R3.pv.r <= 1700 && R3.book.l >= 0, JSON.stringify(R3));
await page.setViewportSize({ width: 1280, height: 720 }); await sleep(500);
// closing the satchel closes it (X, Escape, the satchel key), reopening brings it back
await page.locator('#inventory .invhead .x').click(); await sleep(400);
ok('closing the satchel (X) closes the preview', !(await pvVis()) && !(await H(() => __g.ui.previewOpen())));
await page.evaluate(() => __g.ui.invBtn.click()); await sleep(600);
ok('reopening the satchel brings the preview back (it was open)', await pvVis());
await page.keyboard.press('Escape'); await sleep(500);
ok('Escape closes the satchel and the preview together', !(await H(() => __g.ui.invOpen)) && !(await pvVis()));
await page.evaluate(() => __g.ui.invBtn.click()); await sleep(600);
await page.locator('#inventory .pvbtn').click(); await sleep(300);
const natW = (await rects()).book.w;
ok('hiding the preview: the satchel keeps its own size', natW === R0.book.w, `${natW} vs ${R0.book.w}`);
await page.evaluate(() => __g.ui.closeInventory()); await sleep(300); await page.evaluate(() => __g.ui.invBtn.click()); await sleep(600);
ok('reopening the satchel keeps the preview closed when it was closed', !(await pvVis()));
await openSatchel('gear');
ok('no preview while the satchel is closed', await (async () => { await page.evaluate(() => __g.ui.closeInventory()); await sleep(300); const v = await pvVis(); await openSatchel('gear'); return !v; })());

// ============================================================================ 4. framing: head to feet inside the canvas
async function frame(label) {
  await sleep(1400); // (the fit eases over a few frames)
  const f = await H(() => {
    const F = __g.ui.previewFrame(), w = document.getElementById('previewwin'), cv = w.querySelector('canvas').getBoundingClientRect(), wr = w.getBoundingClientRect();
    return { F, inWin: cv.left >= wr.left - 1 && cv.right <= wr.right + 1 && cv.top >= wr.top - 1 && cv.bottom <= wr.bottom + 1, inScreen: cv.left >= -1 && cv.top >= -1 && cv.right <= innerWidth + 1 && cv.bottom <= innerHeight + 1, cvw: Math.round(cv.width), cvh: Math.round(cv.height) };
  });
  const F = f.F, B = F?.body, inside = B && B.y1 < 1 && B.y0 > -1 && B.x0 > -1 && B.x1 < 1, big = B && B.y1 - B.y0 > 1.25;
  ok(`framing ${label}: her body, head (helmet) to feet, inside the canvas`, inside, B ? `y ${B.y0.toFixed(2)}..${B.y1.toFixed(2)} x ${B.x0.toFixed(2)}..${B.x1.toFixed(2)} (all ${F.x0.toFixed(2)}..${F.x1.toFixed(2)})` : 'no frame');
  ok(`framing ${label}: centred on her: hips on the centre line`, F && Math.abs(F.hipX) < .06, F ? `hip x ${F.hipX.toFixed(3)}` : '');
  ok(`framing ${label}: centred on her: head-to-feet column in the middle`, B && Math.abs((B.y0 + B.y1) / 2) < .1, B ? `mid ${((B.y0 + B.y1) / 2).toFixed(3)}` : '');
  ok(`framing ${label}: she fills the frame (not a dot)`, big, B ? `h ${(B.y1 - B.y0).toFixed(2)}` : '');
  ok(`framing ${label}: the canvas is whole, in the window and on screen`, f.inWin && f.inScreen, `${f.cvw}x${f.cvh}`);
}
// the tallest look: crested helmet, wings, a long spear
await page.evaluate((ids) => { const g = __g, H = g.hero; g.player.equip(ids.spear); for (const id of [ids.wings, ids.helm]) if (!Object.values(H.gear).includes(id)) H.wear(id); g.player.wearGear(); }, ids);
await frame('helmet + wings + spear, 1280x720');
await page.evaluate(() => { __g.ui.previewOpen() && document.querySelector('#previewwin .pvb[data-a="r"]').click(); });
await frame('turned 45°');
await page.evaluate((ids) => { const g = __g, H = g.hero; for (const k of ['head', 'back']) H.wear(null, k); g.player.equip(ids.sword); g.player.wearGear(); }, ids);
await frame('no helmet, a sword');
await page.evaluate((ids) => { const g = __g, H = g.hero; g.player.equip(ids.spear); H.wear(ids.helm); H.wear(ids.wings); g.player.wearGear(); }, ids);
for (const [w, h] of [[900, 560], [1024, 480], [440, 760]]) {
  await page.setViewportSize({ width: w, height: h }); await sleep(300);
  await frame(`at ${w}x${h}`);
}
await page.setViewportSize({ width: 1280, height: 720 }); await sleep(300);

// ============================================================================ 5. an old save still loads, and its slots show
const old = await page.evaluate(async () => {
  const { Hero } = await import('/js/rpg.js'), g = __g, H0 = g.hero, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let res = {};
  try {
    // a round-22 style hero: the amulet slot, no shield key (each weapon carried its own shield), retired weapon ids among the real ones
    const h = new Hero({ level: 45, exp: 10, weapon: 'village_blade', weapons: ['village_blade', 'poseidon_trident', 'old_gone_sword'], gear: { head: 'boar_cap', neck: 'owl_amulet', body: null, feet: null, back: null },
      gearOwned: ['boar_cap', 'owl_amulet', 'gone_piece'], items: { potion_hp: 2 }, skills: ['whirl'], slots: ['whirl'] });
    if (__g.ui.invOpen) { __g.ui.closeInventory(); await sleep(200); }
    g.hero = h; g.player.equip(h.weapon); g.player.wearGear();
    __g.ui.invBtn.click(); await sleep(400);
    document.querySelector('#inventory .tab[data-tab="weapons"]').click(); await sleep(200);
    const S = Object.fromEntries([...document.querySelectorAll('#previewwin .pdslot')].map((b) => [b.dataset.slot, b.dataset.k || null]));
    res = { ok: true, weapon: h.weapon, head: h.gear.head, shield: h.gear.shield, S, name: document.querySelector('#inventory .who .wtxt b')?.textContent.trim() };
    __g.ui.closeInventory();
  } catch (e) { res = { ok: false, err: String(e.stack || e) }; }
  g.hero = H0; g.player.equip(H0.weapon); g.player.wearGear();
  return res;
});
ok('an old save (amulet slot, no shield key, retired ids) loads', old.ok, old.err || JSON.stringify({ w: old.weapon, h: old.head, s: old.shield }));
ok("the old save's worn pieces show in the slots", old.ok && old.S.main?.endsWith(':' + old.weapon) && (!old.head || old.S.head?.endsWith(':' + old.head)) && (!old.shield || old.S.shield?.endsWith(':' + old.shield)), JSON.stringify(old.S));

if (process.env.SHOTS) { // the after screenshots (the run's own state)
  await openSatchel('gear'); await sleep(1500);
  await page.screenshot({ path: process.env.SHOTS + 'test_end.png' });
}
ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
console.log(`R33 INV: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
