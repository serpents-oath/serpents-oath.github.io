// inv156 (Roy 13.11 and 14.11): the satchel (INVENTORY) and its figure, in the real game (headless Chromium):
//   grid     the squares 1.8x (46 -> 83 px), the item drawn at 72 px (3x its 24 px sprite) with nearest-neighbour pixels
//            (crisp), on whole pixels; the 494 px drawer (coins171: was 764); no Quests tab (asking for it opens Weapons); the quest log (U) is
//            not touched
//   tip      the hover card sits right next to the hovered square, its top level with it (on its right, on its left at the
//            screen's right edge), never over the square
//   shop     the satchel docked beside a shop closes in the same frame as the shop (Goodbye); "Sell" (the shop swapping to
//            its sale window) keeps it; the docked satchel fits beside the shop (no overlap) with fewer columns
//   pose     online: the figure (online/stillpic.js) stands in the game's own idle stance (heroes.js settle without the
//            picture pose holdAside); campaign: her live rig, lent to the preview's own scene for the draw and put back
//            at the same place among its parent's children, the world scene not walked or re-matrixed for it, a draw on
//            every second frame of the game
//   drag     the dragged card's ghost follows by translate
//   PORT=10956 node tests/inv156_inventory.mjs [grid|tip|shop|pose|drag]   (serves this folder itself; SHOTS=<dir> pictures)
// Prints one line per check and "INV156: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 10956), SHOTS = process.env.SHOTS || '';
const shot = async (page, name, clip) => { if (!SHOTS) return; await mkdir(SHOTS, { recursive: true }); await writeFile(path.join(SHOTS, name), await page.screenshot(clip ? { clip, type: 'jpeg', quality: 82, timeout: 300000 } : { type: 'jpeg', quality: 82, timeout: 300000 })); console.log('      shot', name); };
const openSat = (page, side = false) => page.evaluate(async (side) => { try { localStorage.setItem('so_invside', side ? '1' : '0'); localStorage.setItem('so_invside_on', side ? '1' : '0'); } catch {} __g.openInv(); for (let i = 0; i < 80 && !document.querySelector('#inventory .bcell[data-k]'); i++) await new Promise((r) => setTimeout(r, 100)); }, side);

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  if (want('grid') || want('tip') || want('drag')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, label: 'campaign', w: 1280, h: 720 });
    await quiet(page);
    await openSat(page);
    await sleep(800);
    if (want('grid')) {
      const G = await page.evaluate(() => {
        const c = document.querySelector('#inventory .bcell[data-k]'), r = c.getBoundingClientRect(), ic = c.querySelector('.tic'), s = getComputedStyle(ic), ir = ic.getBoundingClientRect();
        const book = document.querySelector('#inventory .invbook').getBoundingClientRect();
        return { w: r.width, h: r.height, bg: s.backgroundSize, ir: s.imageRendering, iw: ir.width, ix: ir.left - r.left, iy: ir.top - r.top, book: book.width, tabs: [...document.querySelectorAll('#inventory .tab')].map((b) => b.dataset.tab), cols: getComputedStyle(document.querySelector('#inventory .igrid')).gridTemplateColumns.split(' ').length, ql: !!document.querySelector('#qlbtn') };
      });
      ok('grid: the squares are 1.8x (83 px)', Math.round(G.w) === 83 && Math.round(G.h) === 83, G);
      ok('grid: the icon is 72 px (3x its 24 px sprite), nearest-neighbour, on whole pixels of its square', G.bg === '72px 72px' && G.ir === 'pixelated' && Math.round(G.iw) === 72 && Number.isInteger(G.ix) && Number.isInteger(G.iy), G);
      ok('grid: the drawer is 494 px, 5 columns (coins171, Roy 14.11: 3 squares narrower; was 764 px, 8)', Math.round(G.book) === 494 && G.cols === 5, G);
      ok('grid: no Quests tab (weapons, gear, use, items)', G.tabs.join() === 'weapons,gear,use,items', G.tabs);
      ok('grid: the quest log button (U) is still on the HUD', G.ql);
      const T = await page.evaluate(async () => { __g.closeInv(); __g.openInv('quests'); await new Promise((r) => setTimeout(r, 200)); const t = document.querySelector('#inventory')?.dataset.tab; __g.ui.refreshInventory(null, 'quests'); return [t, document.querySelector('#inventory')?.dataset.tab, !!document.querySelector('#inventory .qlist4')]; });
      ok('grid: asking for the quests tab opens Weapons, no quest list in the satchel', T[0] === 'weapons' && T[1] === 'weapons' && !T[2], T);
      await page.evaluate(async () => { const WP = await import('/js/weapons.js'); await Promise.all(__g.hero.gearOwned.map((id) => WP.iconFor(id))); document.querySelector('#inventory .tab[data-tab="gear"]').click(); });
      await sleep(1500);
      await shot(page, 'inv156_inventory.jpg', { x: 230, y: 0, width: 820, height: 720 });
      await page.evaluate(() => document.querySelector('#inventory .tab[data-tab="weapons"]').click()); await sleep(500);
    }
    if (want('tip')) {
      // the card beside the square: hover the 3rd cell of the first row, then the last cell of a row near the right edge
      const at = async (sel) => {
        const b = await page.evaluate((sel) => { const c = document.querySelector(sel); c.scrollIntoView({ block: 'nearest' }); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, sel);
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 2 });
        await page.waitForFunction(() => document.querySelector('#itemtip.on'), null, { timeout: 30000 });
        await sleep(150);
        return page.evaluate(() => { const t = document.querySelector('#itemtip').getBoundingClientRect(), c = document.querySelector('#inventory .bcell.hov').getBoundingClientRect(); return { t: [t.left, t.top, t.right, t.bottom], c: [c.left, c.top, c.right, c.bottom], vw: innerWidth, vh: innerHeight }; });
      };
      const adj = (P) => { const right = Math.abs(P.t[0] - (P.c[2] + 12)) <= 1, left = Math.abs(P.t[2] - (P.c[0] - 12)) <= 1, top = Math.abs(P.t[1] - Math.min(P.c[1], P.vh - 4 - (P.t[3] - P.t[1]))) <= 1 || P.t[1] === 4;
        const over = P.t[0] < P.c[2] && P.t[2] > P.c[0] && P.t[1] < P.c[3] && P.t[3] > P.c[1]; return { right, left, top, over }; };
      let P = await at('#inventory .igrid .bcell[data-k]:nth-child(1)'), A = adj(P);
      ok('tip: next to the hovered square, on its right, its top level with it, not over it', A.right && A.top && !A.over, { ...P, ...A });
      await shot(page, 'inv156_tooltip.jpg', { x: 230, y: 0, width: 1050, height: 720 });
      await page.mouse.move(5, 700); await sleep(300);
      // the satchel moved to the right edge: the card flips to the square's left
      await page.evaluate(() => { const b = document.querySelector('#inventory .invbook'); b.style.margin = '0'; b.style.left = (innerWidth - b.offsetWidth - 14) + 'px'; b.style.right = 'auto'; });
      await sleep(200);
      P = await at('#inventory .igrid .bcell[data-k]:nth-child(8)'); A = adj(P);
      ok('tip: at the screen\'s right edge it flips to the square\'s left', A.left && A.top && !A.over, { ...P, ...A });
    }
    if (want('drag')) {
      const b = await page.evaluate(() => { const r = document.querySelectorAll('#inventory .igrid .bcell[data-k]')[1].getBoundingClientRect(); return { x: r.x, y: r.y }; });
      await page.mouse.move(b.x + 40, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + 80, b.y + 60, { steps: 4 }); await page.mouse.move(b.x + 120, b.y + 90, { steps: 2 });
      const D = await page.evaluate(() => { const g = document.querySelector('.dndghost'); if (!g) return null; const r = g.getBoundingClientRect(); return { tr: g.style.translate, left: g.style.left, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
      await page.keyboard.press('Escape'); await page.mouse.up();
      ok('drag: the ghost follows the pointer by translate (no left / top)', D && /px/.test(D.tr) && !D.left && Math.abs(D.cx - (b.x + 120)) < 2 && Math.abs(D.cy - (b.y + 90)) < 2, D);
    }
    ok('campaign: no page errors', !errors.length, errors.slice(0, 2));
    await page.context().close();
  }

  if (want('shop')) {
    const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, label: 'shop', w: 1366, h: 768 });
    await quiet(page);
    await page.evaluate(() => { const S = __g.poiTowns.find((s) => s.id === 'elaia'); window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' }; __g.hero.items.drachma = 5000; window._sh = __g.shops.open(_arm); });
    await page.waitForFunction(() => document.querySelector('#shop') && document.querySelector('#inventory.shopdock'), null, { timeout: 60000 });
    await sleep(1200);
    const L = await page.evaluate(() => { const s = document.querySelector('#shop .qscroll').getBoundingClientRect(), b = document.querySelector('#inventory .invbook').getBoundingClientRect(); return { s: [s.left, s.right], b: [b.left, b.right, b.width], vw: innerWidth, cols: getComputedStyle(document.querySelector('#inventory .igrid')).gridTemplateColumns.split(' ').length }; });
    ok('shop: the docked satchel stands beside the shop, inside the screen, fewer columns', L.b[0] >= L.s[1] && L.b[1] <= L.vw && L.cols >= 4 && L.cols <= 5, L);
    await shot(page, 'inv156_shop.jpg');
    // Sell: the shop swaps to its sale window, the satchel stays
    await page.evaluate(() => document.querySelector('#shop .sellwin').click());
    await page.waitForFunction(() => document.querySelector('#shop.sellov'), null, { timeout: 30000 });
    await sleep(700);
    ok('shop: "Sell" (to the sale window) keeps the satchel', await page.evaluate(() => !!document.querySelector('#inventory.shopdock')));
    await page.evaluate(() => document.querySelector('#shop .back').click());
    await page.waitForFunction(() => document.querySelector('#shop:not(.sellov)'), null, { timeout: 30000 });
    await sleep(700);
    ok('shop: "Back to the wares" keeps the satchel', await page.evaluate(() => !!document.querySelector('#inventory.shopdock')));
    // Goodbye: gone in the same frame (checked in a microtask after the click, before the next animation frame)
    const C = await page.evaluate(() => new Promise((res) => {
      let raf = false; requestAnimationFrame(() => { raf = true; });
      document.querySelector('#shop .close').click();
      queueMicrotask(() => queueMicrotask(() => res({ inv: !!document.querySelector('#inventory'), shop: !!document.querySelector('#shop'), raf, open: __g.ui.invOpen })));
    }));
    ok('shop: Goodbye closes the docked satchel in the same frame', !C.inv && !C.shop && !C.raf && !C.open, C);
    ok('shop: no page errors', !errors.length, errors.slice(0, 2));
    await page.context().close();
  }

  if (want('pose')) {
    { // online: the still in the game's idle stance
      const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 30, label: 'online', w: 1280, h: 720 });
      await quiet(page);
      await page.evaluate(() => { const H = __g.hero, w = H.weapons.find((x) => /sword/.test(x)); if (w) { H.weapon = w; __g.player.equip(w); } });
      await sleep(1000);
      await openSat(page, true);
      for (let i = 0; i < 240 && !(await page.evaluate(async () => (await import('/js/online/stillpic.js')).stillState().draws > 0)); i++) await sleep(500); // (an async predicate: polled here, waitForFunction would take its promise as true)
      await sleep(500);
      const Q = await page.evaluate(async () => {
        const S = (await import('/js/online/stillpic.js')).stillState().rig, HZ = await import('/js/online/heroes.js'), H = __g.hero, look = __g.player.rig.look;
        const hand = (r) => { r.root.updateMatrixWorld(true); const p = r.handR.getWorldPosition(new HZ.THREE.Vector3()), q = r.root.worldToLocal(p.clone()); return [q.x, q.y, q.z]; };
        // (the idle breathes: a fresh rig settled for the same 40 frames is within a few cm of hers; the picture pose is ~13 cm off)
        const idle = HZ.heroOf({ appearance: look, gear: H.gear, weapon: H.weapon }); HZ.settle(idle, 40, { moving: false, calm: true }, false);
        const pic = HZ.heroOf({ appearance: look, gear: H.gear, weapon: H.weapon }); HZ.settle(pic, 40);
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        return { still: hand(S), idle: hand(idle), pic: hand(pic), dIdle: d(hand(S), hand(idle)), dPic: d(hand(S), hand(pic)) };
      });
      ok('pose (online): the figure holds her weapon as in the game\'s idle, not the picture pose', Q.dIdle < .06 && Q.dPic > .1 && Q.dPic > 3 * Q.dIdle, Q);
      await shot(page, 'inv156_preview.jpg', await (await page.$('#previewwin')).boundingBox());
      ok('pose (online): no page errors', !errors.length, errors.slice(0, 2));
      await page.context().close();
    }
    { // campaign: her live rig, lent to the preview's own scene for each draw (pose170: now only under ?pvlive=1; by default
      // the campaign preview is a still figure of her own, js/pvstill.js, checked in tests/pose170.mjs)
      const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 30, label: 'campaign pose', w: 1280, h: 720, q: '&pvlive=1' });
      await quiet(page);
      await openSat(page, true);
      await sleep(1500);
      const P = await page.evaluate(async () => {
        const g = __g, root = g.player.rig.root, par = root.parent, at = par.children.indexOf(root);
        let walks = 0; const sc = g.scene, u = sc.updateMatrixWorld; sc.updateMatrixWorld = function (...a) { walks++; return u.apply(this, a); };
        const upd = g.ui.update; let inPv = 0, frames = 0; g.ui.update = function () { frames++; const w0 = walks; const r = upd.call(this); inPv += walks - w0; return r; };
        const n0 = g.ui.invPerf.pv.n;
        await new Promise((r) => { let k = 0; const f = () => (++k < 40 && frames < 24 ? requestAnimationFrame(f) : setTimeout(r, 50)); requestAnimationFrame(f); });
        g.ui.update = upd; sc.updateMatrixWorld = u;
        return { same: root.parent === par && par.children.indexOf(root) === at, inPv, frames, draws: g.ui.invPerf.pv.n - n0, layer: root.layers.isEnabled(2) };
      });
      ok('pose (campaign): her rig is back where it hangs after the draws (same parent, same place)', P.same, P);
      ok('pose (campaign): the preview\'s draws never walk the world scene', P.inPv === 0, P);
      ok('pose (campaign): a draw on every second frame', P.frames >= 6 && Math.abs(P.draws - P.frames / 2) <= 1.5, P);
      ok('pose (campaign): no page errors', !errors.length, errors.slice(0, 2));
      await page.context().close();
    }
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally();
console.log(`INV156: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
