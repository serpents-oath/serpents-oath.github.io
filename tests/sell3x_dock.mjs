// sell3x (Roy 19.11: "in the INVENTORY while selling, after the first sale the INVENTORY is as if locked"): online (dev
// stand-in server), a town shop with the satchel docked beside it (js/shopdock.js); three sales in a row, all with the real
// mouse: a click picks a satchel square, a double-click on it opens the sale question, a click on its Sell sells.
// Before the fix that press on Sell brought the shop window to the front (winmgr.js) and its full-screen backdrop covered the
// satchel, so the second sale never started. Checks before each sale: the pointer reaches the satchel square and a single
// click picks it; then that the question came and the coins went up.
//   PORT=10971 node tests/sell3x_dock.mjs        (serves this folder itself)
// Prints one line per check and "n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10971);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, label: 'sell3x', w: 1366, h: 768 });
  await quiet(page);
  await page.evaluate(() => { const S = __g.poiTowns.find((s) => s.id === 'elaia') || __g.poiTowns[0]; __g.shops.open({ role: 'armourer', place: S.id, S, key: 'armourer' }); });
  await page.waitForFunction(() => document.querySelector('#shop') && document.querySelector('#inventory.shopdock'), null, { timeout: 240000 });
  await sleep(1500);
  // the 3D view stops drawing from here (no more animation frames): on a loaded test machine a frame takes seconds and two real
  // clicks would land further apart than the satchel's 500 ms double-click window; the windows are plain page elements
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await sleep(1500);
  // the first square that the shop buys (not worn, not a keepsake), its centre on screen
  const target = () => page.evaluate(() => {
    const list = __g.shops.sellList(__g.shops.saleLv()), can = new Set(list.map((e) => e.key.slice(2)));
    const c = [...document.querySelectorAll('#inventory .bcell[data-k]')].find((x) => can.has(x.dataset.k.replace(/^\w+:/, '')));
    if (!c) return null; c.scrollIntoView({ block: 'nearest' }); const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, k: c.dataset.k };
  });
  const hitIs = (p) => page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.closest?.('#inventory .bcell[data-k]')?.dataset.k === p.k, p);
  const coins = () => page.evaluate(() => __g.hero.count('drachma'));
  for (let k = 0; k < 3; k++) {
    const c = await target(); if (!ok(`sale ${k + 1}: a sellable square in the docked satchel`, !!c)) break;
    ok(`sale ${k + 1}: the pointer reaches the satchel (nothing lies over it)`, await hitIs(c), c);
    await page.mouse.click(c.x, c.y); await sleep(350);
    ok(`sale ${k + 1}: a single click picks the square`, await page.evaluate((k) => document.querySelector('#inventory .bcell.sel')?.dataset.k === k, c.k));
    await sleep(600); // (not a double click with the pick)
    await page.mouse.dblclick(c.x, c.y);
    const asked = await page.waitForFunction(() => document.querySelector('.shopask .yes'), null, { timeout: 15000, polling: 100 }).then(() => true, () => false);
    if (!ok(`sale ${k + 1}: the sale question opens`, asked)) break;
    await sleep(600); // (the question ignores clicks in its first 450 ms: the double click's tail)
    const y = await page.evaluate(() => { const r = document.querySelector('.shopask .yes').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    const c0 = await coins();
    await page.mouse.click(y.x, y.y); await sleep(1200);
    ok(`sale ${k + 1}: Sell (a real mouse press on the shop) sold it`, (await coins()) > c0 && !(await page.evaluate(() => !!document.querySelector('.shopask'))));
  }
  const z = await page.evaluate(() => [+getComputedStyle(document.querySelector('#inventory')).zIndex, +getComputedStyle(document.querySelector('#shop')).zIndex]);
  ok('the docked satchel stays above the shop\'s backdrop', z[0] > z[1], z);
  ok('no page errors', !errors.length, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
