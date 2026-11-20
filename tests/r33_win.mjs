// Round 33 WIN checks (Roy: "the mouse wheel over a window zooms the game"; "open every window in the middle, unless it was
// moved: then for 10 minutes in the same place, after that in the middle again"). Real game, headless Chromium, real wheel and
// drags.   PORT=8995 node tests/r33_win.mjs      Prints one line per check and "R33 WIN: n passed, m failed".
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
await page.addInitScript(() => { try { for (const k of ['so_winpos_v1', 'so_winpos_v2', 'so_pv_open']) localStorage.removeItem(k); } catch { /* */ } });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=300&story=ch2&god=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 });
await sleep(1500);
await page.evaluate(() => { __g.storyFight = true; });

const zoom = () => page.evaluate(() => __g.cam.zoom);
const setZoom = (z) => page.evaluate((z) => { __g.cam.zoom = z; }, z);
const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))); // the game's own frames (it reads the wheel once a frame)
// a real wheel turn with the pointer at the centre of `sel` (or at x, y): did the game's zoom change?
async function wheelAt(where, dy = 240) {
  let x, y;
  if (typeof where === 'string') { const b = await page.locator(where).first().boundingBox(); if (!b) return { missing: true }; x = b.x + b.width / 2; y = b.y + b.height / 2; } else [x, y] = where;
  await frames(); await setZoom(.7); const z0 = await zoom(); // (frames first: a turn from the last call still waiting for a frame would land on this one)
  const tgt = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.className || e.tagName).toString().slice(0, 40) : null; }, [x, y]);
  await page.mouse.move(x, y); await page.mouse.wheel(0, dy); await sleep(250); await page.mouse.wheel(0, -dy / 2); await sleep(250); await frames();
  return { changed: Math.abs((await zoom()) - z0) > 1e-6, tgt };
}
const free = async () => { // an empty spot of the game view (no HUD there)
  return page.evaluate(() => { for (let y = 200; y < innerHeight - 150; y += 37) for (let x = 300; x < innerWidth - 300; x += 41) if (document.elementFromPoint(x, y)?.id === 'view') return [x, y]; return null; });
};

// ============================================================================ 1. the wheel
let spot = null; for (let i = 0; i < 20 && !spot; i++) { spot = await free(); if (!spot) await sleep(1000); } // (the MAX code's level-up splash passes)
if (!spot) console.log('  .. no free spot:', await page.evaluate(() => { const e = document.elementFromPoint(640, 360); return e.tagName + '#' + e.id + '.' + e.className; }));
let w = await wheelAt(spot);
ok('wheel over the game itself still zooms', w.changed, `target ${w.tgt}`);
const hudSel = await page.evaluate(() => ['#minimap', '#tracker', '#objective', '.dock', '#hud .bar'].find((s) => { const e = document.querySelector(s); return e && e.getClientRects().length; }));
if (hudSel) { w = await wheelAt(hudSel); ok(`wheel over a HUD panel (${hudSel}) does not zoom`, !w.changed, `target ${w.tgt}`); }
// the satchel and its preview
await page.evaluate(() => __g.ui.invBtn.click()); await sleep(600);
await page.evaluate(() => document.querySelector('#inventory .tab[data-tab="gear"]').click()); await sleep(400);
w = await wheelAt('#inventory .invpane');
ok('wheel over the satchel list does not zoom', !w.changed, `target ${w.tgt}`);
const sc = await page.evaluate(() => document.querySelector('#inventory .invpane').scrollTop);
await page.mouse.wheel(0, 400);
// (the scroll lands asynchronously; under load it can take well over the old fixed 300 ms, so wait for it, up to 8 s)
const scrolled = await page.waitForFunction((sc) => document.querySelector('#inventory .invpane').scrollTop > sc, sc, { timeout: 8000 }).then(() => true, () => false);
ok('...it scrolls the list instead', scrolled, `from ${sc} to ${await page.evaluate(() => document.querySelector('#inventory .invpane').scrollTop)}`);
await page.evaluate(() => __g.ui.setInvSide(true)); await sleep(600); // (her figure's side panel is closed until its toggle opens it: the checks below need it open)
w = await wheelAt('#previewwin .pdcol'); ok('wheel over her figure\'s slots (in the drawer) does not zoom', !w.changed, `target ${w.tgt}`);
w = await wheelAt('#previewwin .pvview'); ok('wheel over the preview figure does not zoom the game', !w.changed, `target ${w.tgt}`);
await page.evaluate(() => __g.ui.setInvSide(false)); await sleep(300);
w = await wheelAt([6, 360]); ok('a full-screen menu open, wheel outside it (backdrop): no zoom', !w.changed, `target ${w.tgt}`);
await page.evaluate(() => __g.ui.closeInventory()); await sleep(400);
// the skills window (not full-screen: the game outside it may zoom)
await page.evaluate(() => __g.ui.toggleSkills()); await sleep(700);
w = await wheelAt('#skillwin'); ok('wheel over the skills window does not zoom', !w.changed, `target ${w.tgt}`);
const sw = await page.evaluate(() => { const r = document.getElementById('skillwin').getBoundingClientRect(); return [r.left, r.right]; });
const out = await page.evaluate(([l, r]) => { for (let y = 100; y < innerHeight - 100; y += 23) for (const x of [l - 30, r + 30, 20, innerWidth - 20]) if (x > 0 && x < innerWidth && document.elementFromPoint(x, y)?.id === 'view') return [x, y]; return null; }, sw);
if (out) { w = await wheelAt(out); ok('skills window open, wheel over the game beside it: zooms (only the HUD-level window is open)', w.changed); }
await page.evaluate(() => __g.ui.closeSkills()); await sleep(300);
// the map
await page.evaluate(() => __g.ui.mapBtn.click()); await sleep(900);
w = await wheelAt('#worldmap'); ok('wheel over the map does not zoom the game', !w.changed, `target ${w.tgt}`);
await page.evaluate(() => __g.ui.closeMap?.()); await sleep(400);
// a shop
await page.evaluate(() => { const offers = Array.from({ length: 24 }, (_, i) => ({ key: 'k' + i, id: 'potion_hp', name: { he: 'שיקוי', en: 'Potion ' + i }, price: [], can: false, rarity: 'common' })); __g.ui.openShop({ who: 'philon', title: { he: 'חנות', en: 'Shop' }, wallet: [], offers }); });
await sleep(600);
w = await wheelAt('#shop .offers'); ok('wheel over a shop does not zoom', !w.changed, `target ${w.tgt}`);
await page.evaluate(() => __g.ui.closeShop?.()); await sleep(300);
// a quest offer
await page.evaluate(() => { __g.ui.questOffer({ giver: 'philon', title: { he: 'משימה', en: 'A task' }, text: { he: 'טקסט', en: 'Some text '.repeat(40) }, reward: { he: 'פרס', en: 'A reward' } }); });
await sleep(600);
w = await wheelAt('#questoffer .qscroll'); ok('wheel over a quest scroll does not zoom', !w.changed, `target ${w.tgt}`);
await page.evaluate(() => __g.ui.closeQuestOffer?.() ?? document.querySelector('#questoffer')?.remove()); await sleep(300);
// the key-binding window
await page.evaluate(() => __g.openKeys()); await sleep(700);
w = await wheelAt('#keybinds .kbbook'); ok('wheel over the key window does not zoom', !w.changed, `target ${w.tgt}`);
await page.keyboard.press('Escape'); await sleep(400); await page.evaluate(() => document.getElementById('keybinds')?.remove());
// the pause menu
await page.keyboard.press('Escape'); await sleep(600);
w = await wheelAt('#pause .frame'); ok('wheel over the pause menu does not zoom', !w.changed, `target ${w.tgt}`);
await page.keyboard.press('Escape'); await sleep(500);
// a dialogue box
await page.evaluate(() => { __g.ui.say('philon', { he: 'שלום', en: 'Hello there, a line of dialogue.' }); }); await sleep(600);
const dsel = await page.evaluate(() => ['#dialog', '#dlg', '.dialog'].find((s) => document.querySelector(s)?.getClientRects().length));
if (dsel) { w = await wheelAt(dsel); ok('wheel over a dialogue box does not zoom', !w.changed, `target ${w.tgt}`); }
await page.evaluate(() => __g.ui._adv?.()); await sleep(300);

// ============================================================================ 2. positions: centred, remembered 10 minutes after a move
const ctr = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { cx: Math.round(r.left + r.width / 2 - innerWidth / 2), cy: Math.round(r.top + r.height / 2 - innerHeight / 2), x: Math.round(r.left), y: Math.round(r.top) }; }, sel);
const near0 = (c) => Math.abs(c.cx) <= 2 && Math.abs(c.cy) <= 2;
async function dragBy(sel, dx, dy) {
  const b = await page.locator(sel).first().boundingBox(); const x = b.x + Math.min(30, b.width / 2), y = b.y + Math.min(12, b.height / 2);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await page.mouse.move(x + dx, y + dy, { steps: 4 }); await page.mouse.up(); await sleep(200);
}
const later = (min) => page.evaluate((m) => { const real = window.__realNow || (window.__realNow = Date.now); Date.now = () => real() + m * 60000; }, min);
// the skills window
const openSk = async () => { await page.evaluate(() => __g.ui.toggleSkills()); await sleep(600); }, closeSk = async () => { await page.evaluate(() => __g.ui.closeSkills()); await sleep(300); };
await openSk(); let c = await ctr('#skillwin');
ok('skills window opens centred', near0(c), JSON.stringify(c));
await dragBy('#skillwin .whead h2', -90, 40); const moved = await ctr('#skillwin'); await closeSk(); await openSk(); c = await ctr('#skillwin');
ok('skills window: moved, reopened at the same spot', c.x === moved.x && c.y === moved.y && !near0(c), `${moved.x},${moved.y} -> ${c.x},${c.y}`);
await closeSk(); await later(9); await openSk(); c = await ctr('#skillwin');
ok('skills window: 9 minutes later still there', c.x === moved.x && c.y === moved.y);
await closeSk(); await later(11); await openSk(); c = await ctr('#skillwin');
ok('skills window: more than 10 minutes after the move, centred again', near0(c), JSON.stringify(c));
await closeSk(); await later(0);
// the satchel (v31b, Roy's option 4; nopause 26.10: in the middle of the screen). dragall (Roy 19.11: "all the windows can be
// moved"): a window like the others now: it opens in the middle, a drag on its head moves it, reopened it comes back there
const openInv = async () => { await page.evaluate(() => __g.ui.invBtn.click()); await sleep(700); }, closeInv = async () => { await page.evaluate(() => __g.ui.closeInventory()); await sleep(300); };
const edge = () => page.evaluate(() => { const r = document.querySelector('#inventory .invbook').getBoundingClientRect(); return { dx: Math.round(r.left + r.width / 2 - innerWidth / 2), dy: Math.round(r.top + r.height / 2 - innerHeight / 2), t: Math.round(r.top), w: Math.round(r.width) }; });
await openInv(); let e0 = await edge();
ok('satchel opens in the middle of the screen', Math.abs(e0.dx) <= 2 && Math.abs(e0.dy) <= 2 && e0.t >= 0, JSON.stringify(e0)); // (nopause: was "a drawer at the right edge, full height")
await dragBy('#inventory .invhead h2', -60, 30); let e1 = await edge(); await closeInv(); await openInv(); let e2 = await edge();
ok('satchel: a drag moves it, and it reopens where it was dragged', e1.dx < e0.dx - 30 && JSON.stringify(e2) === JSON.stringify(e1), `${JSON.stringify(e0)} ${JSON.stringify(e1)} ${JSON.stringify(e2)}`);
await closeInv(); await page.evaluate(() => { try { localStorage.removeItem('so_winpos_v2'); } catch { /* */ } location.reload(); });
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 180000 }); await sleep(1500); // (a fresh page: nothing remembered)
await page.setViewportSize({ width: 1700, height: 900 }); await sleep(400); await openInv(); e2 = await edge();
ok('satchel: a wider screen, the same slim satchel in the middle', Math.abs(e2.dx) <= 2 && Math.abs(e2.dy) <= 2 && e2.w === e0.w, JSON.stringify(e2)); // (nopause: was "at the edge")
await closeInv(); await page.setViewportSize({ width: 1280, height: 720 }); await sleep(300);
// a remembered spot is clamped on screen when the screen shrank
await openSk(); await dragBy('#skillwin .whead h2', 200, 60); await closeSk();
await page.setViewportSize({ width: 1000, height: 640 }); await sleep(300); await openSk();
const cl = await page.evaluate(() => { const r = document.getElementById('skillwin').getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 || (r.width > innerWidth || r.height > innerHeight); });
ok('a remembered spot is clamped on a smaller screen', cl);
await closeSk(); await page.setViewportSize({ width: 1280, height: 720 });
// the old "for ever" positions are gone
ok('the old remember-for-ever store is dropped', await page.evaluate(() => localStorage.getItem('so_winpos_v1') === null));

ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
console.log(`R33 WIN: ${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
