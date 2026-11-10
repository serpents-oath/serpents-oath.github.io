// Round 33 INV checks (Roy: "the satchel says V, not VAL"; "the preview cuts her head off"; "what I'm wearing belongs in the
// preview window: drag to wear or take off, and double-click too"). v31b: the satchel is a drawer at the screen's edge (Roy's
// option 4, "Side Satchel") with her figure and worn slots at its top; the same checks, on the new markup. Runs the real game in headless Chromium and drives it with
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
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&story=ch2&god=1&newv=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(1500);

// a full armoury (the MAX code), and her worn pieces taken off so each check starts from a known state
const ids = await page.evaluate(async () => {
  const g = __g, H = g.hero, C = await import('/js/cheats.js'), CAT = await import('/js/catalog.js');
  C.enterCode(g, 'MAX');
  const WP = await import('/js/weapons.js'); await Promise.all([...H.weapons, ...H.gearOwned].map((id) => WP.iconFor(id))); // (the full armoury's icons drawn once, up front: the slow software GL draws each in ~0.1 s)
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
    for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
    document.querySelector(`#inventory .tab[data-tab="${tab}"]`).click(); await sleep(120);
  }, tab);
  await sleep(300);
};
// a bag item `id` (scrolled into view), as a locator; null when it is not in the bag (worn: it is on her)
const card = async (id, tab) => {
  await openSatchel(tab);
  const k = await page.evaluate(async (id) => {
    const c = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((b) => b.dataset.k.endsWith(':' + id));
    c?.scrollIntoView({ block: 'center' }); return c ? c.dataset.k : null;
  }, id);
  return k ? page.locator(`#inventory .bcell[data-k="${k}"]`) : null;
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
const nameEn = await H(() => document.querySelector('#inventory .who b')?.textContent.trim());
await page.evaluate(async () => { const I = await import('/js/i18n.js'); __g.ui.closeInventory(); I.setLang('he'); });
await sleep(300); await openSatchel('weapons');
const nameHe = await H(() => document.querySelector('#inventory .who b')?.textContent.trim());
ok('the satchel names her VAL (English)', nameEn === 'VAL', nameEn);
ok('the satchel names her VAL (Hebrew)', nameHe === 'VAL', nameHe);
const pdHe = await H(() => [...document.querySelectorAll('#previewwin .pdslot')].map((x) => x.getAttribute('aria-label')).join('|'));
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
ok('slot icons are 48 px wells (52 px framed, as the bag\'s)', lay.sizes.every(([w, h]) => w === 52 && h === 52), JSON.stringify(lay.sizes[0]));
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
await dragTo(slot('head'), page.locator('#inventory .invpane'));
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
// v31b: a worn piece is on her, not in the bag (the bag holds what she can still put on); taking it off puts it back in the bag
ok('a worn piece is not in the bag (it is on her)', (await card(ids.boots, 'gear')) === null);
await slot('feet').dblclick(); await sleep(450);
ok('double-click its slot: taken off, and back in the bag', (await worn()).feet === null && (await card(ids.boots, 'gear')) !== null);
// a weapon dragged onto the main hand: in her hand; the weapon hand never empties
c = await card(ids.sword2, 'weapons');
await dragTo(c, slot('main'));
ok('drag a sword onto the main hand: in her hand', (await worn()).weapon === ids.sword2);
await slot('main').dblclick(); await sleep(400);
ok('double-click the main hand takes the weapon off: bare-handed (body76, Roy 10.11)', (await worn()).weapon === 'fists');
c = await card(ids.sword2, 'weapons'); await dragTo(c, slot('main'));
ok('and the sword dragged back onto it is in her hand again', (await worn()).weapon === ids.sword2);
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
// keyboard: Enter on a focused bag item wears it (v31b: no detail pane; the grid's keys)
c = await card(ids.body, 'gear'); await c.focus(); await page.keyboard.press('Enter'); await sleep(450);
ok('keyboard: Enter on a focused bag item wears it', (await worn()).body === ids.body);
// hover tooltip on a worn slot
await page.mouse.move(0, 0); await sleep(100);
await slot('body').hover(); await sleep(300); await slot('body').hover({ position: { x: 30, y: 30 } });
let tip = null; for (let i = 0; i < 20 && !tip; i++) { await sleep(150); tip = await H(() => { const t = document.getElementById('itemtip'); return t.classList.contains('on') ? t.textContent.replace(/\s+/g, ' ').slice(0, 80) : null; }); }
ok('hovering a worn slot shows the item tooltip', !!tip, tip || '');
// ============================================================================ 3b. the drawer (v31b, Roy's option 4; nopause 26.10: fixed in the middle of the screen), her figure inside it
const pvVis = () => H(() => { const w = document.getElementById('previewwin'); return !!w && w.isConnected && w.getClientRects().length > 0; });
const rects = () => H(() => { const r = (s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b && { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width) }; }; return { book: r('#inventory .invbook'), pv: r('#previewwin'), vw: innerWidth }; });
let R0 = await rects();
ok('a slim drawer in the middle of the screen, the world in sight around it', Math.abs((R0.book.l + R0.book.r) / 2 - R0.vw / 2) <= 2 && R0.book.w <= 460, JSON.stringify(R0.book)); // (nopause: was "at the right edge")
ok('her figure and slots are inside the drawer, at its top', !!R0.pv && R0.pv.l >= R0.book.l && R0.pv.r <= R0.book.r && R0.pv.t - R0.book.t < 80 && await H(() => document.getElementById('inventory').contains(document.getElementById('previewwin'))), JSON.stringify(R0.pv));
await (async () => { const b = await page.locator('#inventory .invhead h2').boundingBox(); await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x - 160, b.y + 60, { steps: 6 }); await page.mouse.up(); await sleep(200); })();
let R1 = await rects();
ok('the drawer stays put (not a window to drag)', R1.book.l === R0.book.l && R1.book.t === R0.book.t, JSON.stringify(R1.book));
await page.setViewportSize({ width: 1700, height: 900 }); await sleep(500);
let R3 = await rects();
ok('a wide screen: still in the middle, the same width', Math.abs((R3.book.l + R3.book.r) / 2 - 1700 / 2) <= 2 && R3.book.w === R0.book.w, JSON.stringify(R3.book)); // (nopause: was "at the right edge")
await page.setViewportSize({ width: 1280, height: 720 }); await sleep(500);
await page.locator('#inventory .invhead .x').click(); await sleep(400);
ok('closing the satchel (X) closes her figure with it', !(await pvVis()) && !(await H(() => __g.ui.previewOpen())));
await page.evaluate(() => __g.ui.invBtn.click()); await sleep(600);
ok('reopening the satchel brings her figure back', await pvVis());
await page.keyboard.press('Escape'); await page.waitForFunction(() => !__g.ui.invOpen, null, { timeout: 15000 }).catch(() => {}); await sleep(300);
ok('Escape closes the satchel and her figure together', !(await H(() => __g.ui.invOpen)) && !(await pvVis()));
await page.keyboard.press('KeyI'); await page.waitForFunction(() => __g.ui.invOpen, null, { timeout: 15000 }).catch(() => {}); await sleep(600);
ok('the satchel key opens it again, figure and all', (await H(() => __g.ui.invOpen)) && await pvVis());
await page.mouse.click(200, 360); await page.waitForFunction(() => !__g.ui.invOpen, null, { timeout: 15000 }).catch(() => {}); await sleep(300);
ok('a click on the world beside it closes it', !(await H(() => __g.ui.invOpen)));
await openSatchel('gear');
ok('no figure while the satchel is closed', await (async () => { await page.evaluate(() => __g.ui.closeInventory()); await sleep(300); const v = await pvVis(); await openSatchel('gear'); return !v; })());
// Roy's bug: every place in the drawer shows the game's pointer, never the system's (her figure's empty places above all)
const sysCur = await H(() => {
  const b = document.querySelector('#inventory .invbook').getBoundingClientRect(), bad = [];
  for (let y = b.top + 1; y < b.bottom - 1; y += 5) for (let x = b.left + 1; x < b.right - 1; x += 5) {
    const el = document.elementFromPoint(x, y); if (!el) continue; const c = getComputedStyle(el).cursor;
    if (!/image-set|url\(/.test(c)) bad.push(`${Math.round(x)},${Math.round(y)} ${el.tagName}.${el.className} ${c}`);
  }
  return bad;
});
ok("the game's pointer everywhere in the drawer (no system cursor over empty places)", sysCur.length === 0, sysCur.slice(0, 3).join(' | '));

// ============================================================================ 4. framing: head to feet inside the canvas
async function frame(label) {
  await sleep(1400); // (the fit eases over a few frames)
  // nopause (26.10): the game runs on under the satchel, so a change of gear settles in game time (her weapons going to her back
  // in town, her idle): a slow machine needs more than the wall-clock wait above for a second of game time to pass
  { const t0 = await H(() => __g.time); await page.waitForFunction((t0) => __g.time - t0 > 1, t0, { timeout: 180000 }).catch(() => {}); }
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
await (async () => { const b = await page.locator('#previewwin .pvview').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 65, b.y + b.height / 2, { steps: 5 }); await page.mouse.up(); })(); // (a drag on her turns her, ~45°)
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
    res = { ok: true, weapon: h.weapon, head: h.gear.head, shield: h.gear.shield, S, name: document.querySelector('#inventory .who b')?.textContent.trim() };
    __g.ui.closeInventory();
  } catch (e) { res = { ok: false, err: String(e.stack || e) }; }
  g.hero = H0; g.player.equip(H0.weapon); g.player.wearGear();
  return res;
});
ok('an old save (amulet slot, no shield key, retired ids) loads', old.ok, old.err || JSON.stringify({ w: old.weapon, h: old.head, s: old.shield }));
ok("the old save's worn pieces show in the slots", old.ok && old.S.main?.endsWith(':' + old.weapon) && (!old.head || old.S.head?.endsWith(':' + old.head)) && (!old.shield || old.S.shield?.endsWith(':' + old.shield)), JSON.stringify(old.S));

// Roy 29.10: the satchel's slots (satchel.js). The bag is drawn in rows of 8; each bag tab's foot says its slots and its next
// row; the MAX code's whole armoury is past any limit (as past the level locks), a plain hero's is not; an over-full tab
// (an old save with more than its slots) keeps every thing and takes nothing new
await openSatchel('weapons'); await sleep(300);
const sat = await page.evaluate(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), g = __g, H = g.hero, S = g.satchel, R = await import('/js/rpg.js');
  const grid = document.querySelector('#inventory .igrid'), cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  const row = document.querySelector('#inventory .ibagrow')?.textContent.replace(/\s+/g, ' ').trim() || '';
  const tabs = []; for (const tb of ['gear', 'use', 'items', 'quests']) { document.querySelector(`#inventory .tab[data-tab="${tb}"]`).click(); await sleep(120); tabs.push([tb, !!document.querySelector('#inventory .ibagrow')]); }
  const max = { noLocks: !!H.noLocks, used: S.used(H, 'weapons'), fits: S.fits(H, 'village_spear', 1) };
  const plain = new R.Hero(JSON.parse(JSON.stringify(H.toJSON()))); plain.noLocks = false;
  const over = { used: S.used(plain, 'weapons'), cap: S.cap(plain, 'weapons'), kept: plain.weapons.length > 48, fits: S.fits(plain, H.weapons[0], 1), quest: S.fits(plain, 'moly_herb', 1) };
  return { cols, row, tabs, max, over };
});
ok('(Roy 29.10) the bag is drawn in rows of 8', sat.cols === 8, sat.cols);
ok('(Roy 29.10) each bag tab ends with its slots and the next row to buy (the quest log has none)', /\/ 48/.test(sat.row) && /1,000/.test(sat.row) && sat.tabs.every(([tb, has]) => has === (tb !== 'quests')), { row: sat.row, tabs: sat.tabs });
ok('(Roy 29.10) the MAX code\'s whole armoury: past any limit (as past the level locks)', sat.max.noLocks && sat.max.used > 48 && sat.max.fits, sat.max);
ok('(Roy 29.10) the same satchel without the code: over-full, every thing kept, nothing new taken but a quest thing', sat.over.used > sat.over.cap && sat.over.kept && !sat.over.fits && sat.over.quest, sat.over);

if (process.env.SHOTS) { // the after screenshots (the run's own state)
  await openSatchel('gear'); await sleep(1500);
  await page.screenshot({ path: process.env.SHOTS + 'test_end.png' });
}
ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
console.log(`R33 INV: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
