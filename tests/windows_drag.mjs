// dragall (Roy 19.11: "we said ALL the windows in the game can be moved; it didn't happen"): every window of the game, opened
// in the real game (headless Chromium), dragged by its head with the real mouse, and checked that it moved by the drag (winmgr.js
// snaps it by up to SNAP.near px, so a few px either way count as moved). The list and the reasons for what stays fixed:
// docs/windows_drag_audit.md. Also: the satchel comes back where it was dragged (10 minutes, as every window), docked beside a
// shop its head drags the pair, and the death screen does not move.
//   PORT=9873 node tests/windows_drag.mjs      (serves this folder itself on PORT; two pages: the campaign and the online dev
//   start, ?mode=online with the page's stand-in server; slow on a loaded machine: PART=campaign or PART=online runs one page,
//   ONLY=<regex> only the windows whose name matches)
// Prints one line per check and "WINDOWS DRAG: n passed, m failed".
import { serve, browserUp, openGame, sleep, ok, tally, quiet, freshServer, settled } from './jobs_testkit.mjs';
import { ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9873);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const TOL = 14; // px: the snap (10) and the grid (8 / 2) may move it a little more or less than the mouse did

const rect = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
const until = async (page, fn, arg = null, s = 20) => { try { await page.waitForFunction(fn, arg, { timeout: s * 1000 }); return true; } catch { return false; } };
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// a real drag on the head: a point of it that is no button, toward the middle of the screen. Returns { before, after, want, hit }
async function dragHead(page, head, box, dx0 = 140, dy0 = 70) {
  const before = await rect(page, box); if (!before) return { missing: box };
  const pt = await page.evaluate((s) => {
    const h = document.querySelector(s); if (!h) return null;
    const r = h.getBoundingClientRect();
    for (const fx of [.5, .3, .7, .15, .85]) for (const fy of [.5, .3, .7]) {
      const x = r.left + r.width * fx, y = r.top + r.height * fy, e = document.elementFromPoint(x, y);
      if (e && h.contains(e) && !e.closest('button, input, select, textarea, a, label, [data-nodrag]')) return { x, y };
    }
    return null;
  }, head);
  if (!pt) return { missing: head + ' (no free point on it)', before };
  const sx = pt.x < (await page.evaluate(() => innerWidth / 2)) ? 1 : -1, sy = pt.y < (await page.evaluate(() => innerHeight / 2)) ? 1 : -1;
  const want = { dx: sx * dx0, dy: sy * dy0 };
  await page.mouse.move(pt.x, pt.y); await page.mouse.down();
  await page.mouse.move(pt.x + want.dx / 3, pt.y + want.dy / 3, { steps: 4 });
  await page.mouse.move(pt.x + want.dx, pt.y + want.dy, { steps: 6 });
  await page.mouse.up(); await settled(page, box, 350); await frames(page); // (Roy 20.11, faster tests: landed = its box stands still; 350 ms at most, as before)
  const after = await rect(page, box), vw = await page.evaluate(() => [innerWidth, innerHeight]);
  // where it should land: moved by the drag, but kept inside the screen (winmgr.js clamps; a tall window has little room)
  const fit = (v, size, view) => (size <= view ? Math.max(0, Math.min(view - size, v)) : v);
  want.x = fit(before.x + want.dx, before.w, vw[0]); want.y = fit(before.y + want.dy, before.h, vw[1]);
  return { before, after, want };
}
const movedBy = (d) => d.after && Math.abs(d.after.x - d.want.x) <= TOL && Math.abs(d.after.y - d.want.y) <= TOL && Math.hypot(d.after.x - d.before.x, d.after.y - d.before.y) > 40;
const fmt = (d) => d.missing ? `missing ${d.missing}` : `(${d.before.x},${d.before.y}) -> (${d.after?.x},${d.after?.y}) wanted (${d.want.x},${d.want.y})`;
const RESULTS = [];
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null; // (ONLY=<regex>: just the windows whose name matches)
async function check(page, name, { open, head, box, close, wait = 700 }) {
  if (ONLY && !ONLY.test(name)) return null;
  try {
    await page.evaluate(open); await settled(page, head, wait); // (open = its head shown and still; `wait` ms at most, as before)
    if (!(await until(page, (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, head, 60))) { ok(`${name}: opens`, false, `no ${head}; ` + await page.evaluate(() => JSON.stringify({ cut: !!__g.cutscene, state: __g.state, modal: __g.ui.modal, open: [...document.querySelectorAll('#ui > [id], body > [id]')].filter((e) => e.getClientRects().length && /overlay|win|dialog/.test(e.className + e.getAttribute('role'))).map((e) => e.id) })).catch(() => '')); RESULTS.push([name, false]); await page.evaluate(close).catch(() => {}); return null; }
    const d = await dragHead(page, head, box), good = movedBy(d);
    ok(`${name}: dragged by its head, it moves`, good, fmt(d)); RESULTS.push([name, good]);
    await page.evaluate(close).catch((e) => console.log('   (close', name, String(e).slice(0, 120) + ')')); await until(page, (s) => { const e = document.querySelector(s); return !e || !e.getClientRects().length; }, head, .35); // (closed = its head gone; 350 ms at most, as before)
    return d;
  } catch (e) { ok(`${name}: no error`, false, String(e.message || e).slice(0, 300)); RESULTS.push([name, false]); try { await page.evaluate(close); } catch { /* */ } return null; }
}

// ===================================================================================================== the campaign
const PART = process.env.PART || 'all'; // campaign | online | all
if (PART !== 'online') {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 60 });
  await page.evaluate(() => { try { localStorage.removeItem('so_winpos_v2'); } catch { /* */ } __g.storyFight = true; });
  await quiet(page);
  await page.evaluate(() => { const H = __g.hero; H.items.wool = 12; H.items.potion_hp = 5; H.items.drachma = 5000; });

  // the satchel
  const satchel = await check(page, 'satchel', { open: () => __g.ui.invBtn.click(), head: '#inventory .invhead h2', box: '#inventory .invbook', close: () => {} });
  if (satchel?.after) {
    await page.evaluate(() => __g.ui.closeInventory()); await sleep(400);
    await page.evaluate(() => __g.ui.invBtn.click()); await sleep(800);
    const again = await rect(page, '#inventory .invbook');
    ok('satchel: reopened, it is where she dragged it (as every window, for 10 minutes)', again && again.x === satchel.after.x && again.y === satchel.after.y, `${JSON.stringify(satchel.after)} -> ${JSON.stringify(again)}`);
    // a click on the world beside it still closes it
    const spot = await page.evaluate(() => { const r = document.querySelector('#inventory .invbook').getBoundingClientRect(); for (const [x, y] of [[r.right + 60, r.top + 40], [r.left - 60, r.top + 40], [innerWidth - 20, innerHeight / 2], [20, innerHeight / 2]]) if (x > 0 && x < innerWidth && document.elementFromPoint(x, y)?.id === 'inventory') return [x, y]; return null; });
    if (spot) { await page.mouse.click(spot[0], spot[1]); await sleep(400); ok('satchel: a click on the world beside it still closes it', !(await page.evaluate(() => __g.ui.invOpen))); }
    await page.evaluate(() => __g.ui.invOpen && __g.ui.closeInventory()); await sleep(300);
  }
  await check(page, 'skills window', { open: () => __g.ui.toggleSkills(), head: '#skillwin .whead h2', box: '#skillwin', close: () => __g.ui.closeSkills() });
  await check(page, 'quest log', { open: () => __g.questLog.open(), head: '#questlog .whead h2', box: '#questlog', close: () => __g.questLog.close?.() ?? document.querySelector('#questlog [data-a=close]')?.click() });
  await check(page, 'quest offer scroll', {
    open: () => { __g.ui.questOffer({ giver: 'philon', title: { he: 'משימה', en: 'A task' }, text: { he: 'טקסט', en: 'Some text.' }, reward: { he: 'פרס', en: 'A reward' } }); },
    head: '#questoffer .kicker', box: '#questoffer .qscroll', close: () => __g.ui.closeQuestOffer?.() });
  // a shop: the satchel docks beside it and its head drags the pair; then the shop's own head
  {
    await page.evaluate(() => { const offers = Array.from({ length: 6 }, (_, i) => ({ key: 'k' + i, id: 'potion_hp', name: { he: 'שיקוי', en: 'Potion ' + i }, price: [], can: false, rarity: 'common' })); window._shop = __g.ui.openShop({ who: 'philon', title: { he: 'חנות', en: 'Shop' }, wallet: [], offers }); });
    const docked = await until(page, () => document.getElementById('inventory')?.classList.contains('shopdock'), null, 15);
    ok('shop: the satchel docks beside it', docked);
    if (docked) {
      await sleep(600);
      const s0 = await rect(page, '#shop .qscroll'), b0 = await rect(page, '#inventory .invbook');
      const dd = await dragHead(page, '#inventory .invhead h2', '#inventory .invbook', 60, 40);
      const s1 = await rect(page, '#shop .qscroll'), b1 = await rect(page, '#inventory .invbook');
      // (the satchel stays level with the shop's top as far as its own height lets it: shopdock.js keeps it on screen)
      ok('shop: the docked satchel\'s head drags the shop and the satchel together', s1 && b1 && Math.abs((s1.x - s0.x) - (b1.x - b0.x)) <= 2 && Math.hypot(s1.x - s0.x, s1.y - s0.y) > 30 && Math.abs(b1.y - Math.max(4, Math.min(720 - b1.h - 4, s1.y))) <= 2, `${fmt(dd)} shop ${s0.x},${s0.y} -> ${s1?.x},${s1?.y}`);
    }
    await check(page, 'shop', { open: () => {}, head: '#shop .shead .kicker', box: '#shop .qscroll', close: () => __g.ui.closeShop?.() });
    await sleep(600);
    ok('shop closed: the satchel it opened goes with it', !(await page.evaluate(() => __g.ui.invOpen)));
  }
  await check(page, 'sell window', {
    open: () => { const S = __g.poiTowns.find((s) => s.id === 'elaia'); window._sell = __g.shops.sellWin({ role: 'armourer', place: 'elaia', S, key: 'armourer' }); },
    head: '#shop .sphead .kicker', box: '#shop .qscroll', close: () => __g.ui.closeShop?.(), wait: 1000 });
  await sleep(600); await page.evaluate(() => __g.ui.invOpen && __g.ui.closeInventory());
  await check(page, 'fusion (alchemist)', { open: () => { __g.fusion.open(null); }, head: '#shop .sheet > .kicker', box: '#shop .qscroll', close: () => __g.ui.closeShop?.(), wait: 1000 });
  await sleep(600); await page.evaluate(() => __g.ui.invOpen && __g.ui.closeInventory());
  await page.evaluate(() => { __g.ui.closeShop?.(); __g.ui.invOpen && __g.ui.closeInventory(); }); await sleep(500);
  await check(page, 'key-binding window', { open: () => __g.openKeys(), head: '#keybinds .invhead h2', box: '#keybinds .kbbook', close: () => { document.querySelector('#keybinds .invhead .x')?.click(); } });
  await page.evaluate(() => document.getElementById('keybinds')?.remove());
  // settings (the pause menu) and the windows it opens
  await check(page, 'settings (pause menu)', { open: () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true })); }, head: '#pause .frame > h2', box: '#pause .frame', close: () => {} });
  await check(page, 'bug report', { open: () => document.querySelector('#pause [data-a=bug]').click(), head: '#bugrep-h', box: '#bugrep .bugframe', close: () => document.querySelector('#bugrep [data-a=cancel]').click() });
  await check(page, 'how to play', { open: () => document.querySelector('#pause [data-a=how]').click(), head: '#howto .frame > h2', box: '#howto .frame', close: () => document.querySelector('#howto [data-a=go]').click() });
  await sleep(500);
  await page.evaluate(() => { document.querySelector('#pause [data-a=resume]')?.click(); }); await sleep(500);
  await check(page, 'mount note', { open: () => { __g.ui.closeOverlay('pause'); __g.paused = false; __g.vehicles.showHelp(); }, head: '#mounthelp .frame > h2', box: '#mounthelp .frame', close: () => document.querySelector('#mounthelp [data-a=go]').click() });
  // the same frame with no title (the online Lethe question): dragged by the frame itself
  await check(page, 'a titleless frame (Lethe question, ui.overlay)', { open: () => { __g.ui.overlay('letheask', '<p>Drink from the Lethe? A long enough line of words to grab.</p><div class="row"><button type="button" class="slab">Yes</button></div>'); }, head: '#letheask .frame > p', box: '#letheask .frame', close: () => __g.ui.closeOverlay('letheask') });
  await check(page, 'knucklebones table', { open: async () => { const m = await import('/js/astragaloi.js'); window._kb = m.openKnucklebones({ name: { he: 'מלח', en: 'Sailor' } }); }, head: '#kbg .kb > h2', box: '#kbg .kb', close: async () => (await import('/js/astragaloi.js')).closeKnucklebones() });
  // the death screen stays where it is (the whole screen's moment)
  {
    await page.evaluate(() => { __g.ui.overlay('gameover', '<h2>You fell</h2><p>a line</p>'); }); await sleep(400);
    const d = await dragHead(page, '#gameover .frame > h2', '#gameover .frame');
    ok('death screen: not a window to drag (stays in place)', d.after && d.after.x === d.before.x && d.after.y === d.before.y, fmt(d));
    await page.evaluate(() => __g.ui.closeOverlay('gameover'));
  }
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 400));
  await page.context().close();
}

// ===================================================================================================== online (dev start)
if (PART !== 'campaign') {
  const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 60 });
  await page.evaluate(() => { try { localStorage.removeItem('so_winpos_v2'); } catch { /* */ } });
  await quiet(page);
  // a warrior of job tier 2 on the page's stand-in server (as tests/panels83.mjs): the stats window and the job view need one
  await freshServer(page, { level: 60, active: 'warrior', alloc: { str: 200, dex: 60, vit: 80 }, jobs: { warrior: { level: 60, exp: 0, tier: 2, path: null, alloc: { str: 200, dex: 60, vit: 80 }, frac: 0 } } });
  await page.evaluate(() => { __g.hero.level = 60; __g.jobs.refresh(); });
  await check(page, 'online: satchel', { open: () => __g.ui.invBtn.click(), head: '#inventory .invhead h2', box: '#inventory .invbook', close: () => __g.ui.closeInventory() });
  await check(page, 'online: stats window', { open: () => __g.statsWin.toggle(), head: '#statswin .whead h2', box: '#statswin', close: () => __g.statsWin.toggle(), wait: 4000 }); // (wait: it draws itself again when the server's numbers come)
  await check(page, 'online: skills window', { open: () => __g.ui.toggleSkills(), head: '#skillwin .whead h2', box: '#skillwin', close: () => __g.ui.closeSkills() });
  for (const [k, id] of [['party', 'soparty'], ['guild', 'soguild'], ['friends', 'sofriends']]) await check(page, `online: ${k} window`, { open: new Function(`__g.social.wins.open('${k}')`), head: `#${id} .whead h2`, box: `#${id}`, close: new Function(`__g.social.wins.close('${k}')`) });
  await check(page, 'online: guild emblem editor', { open: async () => { const m = await import('/js/online/social/emblem.js'); window._emb = m.openEmblemEditor({ onConfirm: () => {}, onClose: () => {} }); }, head: '#soemblem .whead h2', box: '#soemblem', close: () => document.querySelector('#soemblem [data-a=close], #soemblem .x')?.click() });
  // the bank, the trade window, a player's Info and equipment windows, the dungeon and party-quest windows: one maker (inspect.js gameWindow)
  for (const [id, title] of [['bankwin', 'Account Bank'], ['trwin', 'Trade'], ['trinfo', 'Info'], ['dg-info', 'A dungeon']]) {
    await check(page, `online: ${id} (gameWindow)`, { open: new Function(`return import('/js/online/inspect.js').then((m) => { window._gw = m.gameWindow({ id: '${id}', title: '${title}' }); window._gw.body.innerHTML = '<p style="padding:20px">body</p>'; })`), head: `#${id} .whead h2`, box: `#${id}`, close: () => window._gw.close() });
  }
  await check(page, 'online: /cmd window', { open: async () => { const m = await import('/js/online/gmcmd/panel.js'); window._gm = m.createPanel({ load: async () => ({ commands: [], level: 0 }) }); await window._gm.open(); }, head: '#gmcmd .whead h2', box: '#gmcmd', close: () => window._gm.dispose() });
  await check(page, 'online: craft window', { open: () => { __g.craft.open(null); }, head: '#shop .sheet > .kicker', box: '#shop .qscroll', close: () => __g.ui.closeShop?.(), wait: 1200 });
  await sleep(600); await page.evaluate(() => __g.ui.invOpen && __g.ui.closeInventory());
  await check(page, 'online: master\'s demo bar', { open: async () => { const m = await import('/js/online/startisle/masterdemo.js'), p = __g.player.pos; window._demo = m.openDemo(__g, { key: 'chiron', job: 'warrior' }, { x: p.x + 6, z: p.z }); }, head: '#si-demo h2', box: '#si-demo', close: () => document.querySelector('#si-demo [data-a=close]')?.click(), wait: 1500 });
  ok('online: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 400));
  await page.context().close();
}

console.log('\nwindows dragged:', RESULTS.map(([n, g]) => `${g ? 'yes' : 'NO '} ${n}`).join('\n  '));
const { pass, fail } = tally();
console.log(`WINDOWS DRAG: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
