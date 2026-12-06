// hudbar (Roy 30.10): from level 10 the HUD's button row under the minimap (map M, satchel I, skills K, quest log U,
// pause Esc) folds away under a small gold arrow (js/ui.js hudFold, style.css .hudrow), in the real game in headless Chromium:
//   1. below level 10 there is no arrow and the row shows; at level 10 the arrow appears
//   2. a click folds the row (the arrow turns, takes no focus); a second click brings it back
//   3. the keys M, I, K, U and Esc still work while the row is folded
//   4. folded is the character's (g.flags.hudmin): it comes back after a real save and Continue (campaign slot 1)
//   5. Hebrew (laid out as in English: the minimap and the row on the right, Roy 31.10) and Spanish online; no page errors
//   PORT=12800 node tests/hudbar.mjs        (serves this folder itself on PORT)
//   HUD=1..8   with that HUD option (?hud=N, js/hudopts.js)
//   HSHOTS=<dir> the screenshots (default /mnt/project-files/serpents-oath/fixes-3010/hud-bar; HSHOTS=0: none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12800);
const HQ = process.env.HUD ? '&hud=' + process.env.HUD : ''; // (HUD=N: with that HUD option)
const HSHOTS = process.env.HSHOTS ?? '/mnt/project-files/serpents-oath/fixes-3010/hud-bar';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function snap(page, name) {
  if (!HSHOTS || HSHOTS === '0') return;
  try { await mkdir(HSHOTS, { recursive: true }); await page.screenshot({ path: path.join(HSHOTS, name), timeout: 120000 }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const quietWorld = (page) => page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; g.godmode = true; document.querySelector('#mounthelp [data-a=go]')?.click(); });
// the arrow and the row as the player sees them
const look = (page) => page.evaluate(() => {
  const f = document.getElementById('hudfold'), row = document.querySelector('.hudrow'), b = document.querySelector('.hudbtns');
  const fr = f?.getBoundingClientRect(), br = b.getBoundingClientRect(), cs = getComputedStyle(b), mm = document.getElementById('minimap').getBoundingClientRect();
  return { arrow: !!f && !f.classList.contains('hidden') && fr.width > 0, aw: f?.offsetWidth, ah: f?.offsetHeight, ax: fr && fr.x + fr.width / 2, ay: fr?.y, mmx: mm.x + mm.width / 2, mmb: mm.bottom,
    min: row.classList.contains('min'), rowShown: cs.visibility !== 'hidden' && +cs.opacity > 0.5 && br.height > 20, expanded: f?.getAttribute('aria-expanded'), label: f?.getAttribute('aria-label'),
    flag: __g.flags?.hudmin ?? null, focus: document.activeElement?.id || document.activeElement?.tagName, level: __g.hero.level };
});
const slow = (o) => { o.page.setDefaultTimeout(120000); return o; }; // (a loaded machine can take long to draw the frame a click waits on)
const settle = (page) => sleep(500).then(() => frames(page));

const ONLY = (process.env.HSECT || '').split(',').filter(Boolean);
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

// ============================================================== campaign, English: level 9 -> 10, fold, keys
await section('campaign', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'campaign', lvl: 9, lang: 'en', label: 'campaign', q: HQ }));
  await quietWorld(page); await settle(page);
  const L0 = await look(page);
  ok('level 9: no arrow, the row shows', L0.level === 9 && !L0.arrow && L0.rowShown && !L0.min, JSON.stringify(L0));
  await page.evaluate(() => { const H = __g.hero; let n = 0; while (H.level < 10 && n++ < 50) H.gainExp(H.expNext - H.exp + 1); });
  await settle(page);
  const L1 = await look(page);
  ok('level 10: the arrow appears under the row, centred under the minimap', L1.level === 10 && L1.arrow && L1.rowShown && !L1.min && Math.abs(L1.ax - L1.mmx) < 3 && L1.expanded === 'true', JSON.stringify(L1));
  ok('the arrow is small (at most 44 x 22 CSS px before the HUD scale) and labelled', L1.aw <= 44 && L1.ah <= 22 && /Hide the button row/.test(L1.label), JSON.stringify(L1));
  await snap(page, 'en_desktop_open.png');
  await page.click('#hudfold'); await settle(page);
  const L2 = await look(page);
  ok('a click folds the row away (saved on the character as flags.hudmin)', L2.min && !L2.rowShown && L2.arrow && L2.flag === 1 && L2.expanded === 'false' && /Show/.test(L2.label), JSON.stringify(L2));
  ok('folded, the arrow rises under the minimap and keeps no focus', L2.ay < L1.ay && L2.ay > L2.mmb && L2.focus !== 'hudfold', JSON.stringify(L2));
  await snap(page, 'en_desktop_folded.png');
  // the keys while folded
  const key = async (code, open, close = code) => {
    await page.keyboard.press(code); await frames(page, 5); await sleep(150);
    const o = await page.evaluate(open); await page.keyboard.press(close); await frames(page, 5); await sleep(150);
    return o && !(await page.evaluate(open));
  };
  ok('folded: M opens and closes the map', await key('KeyM', () => __g.ui.mapOpen));
  ok('folded: I opens and closes the satchel', await key('KeyI', () => __g.ui.invOpen));
  ok('folded: K opens and closes the skills', await key('KeyK', () => __g.ui.skillsOpen || !!document.querySelector('#dpwin'))); // (campaign: the Divine Paths window, js/divine/draft.js)
  ok('folded: U opens and closes the quest log', await key('KeyU', () => !!document.getElementById('questlog')));
  ok('folded: Esc opens and closes the pause', await key('Escape', () => !!document.getElementById('pause')));
  ok('folded: still folded after the keys', (await look(page)).min);
  await page.click('#hudfold'); await settle(page);
  const L3 = await look(page);
  ok('a second click brings the row back', !L3.min && L3.rowShown && L3.flag === null && L3.expanded === 'true' && L3.focus !== 'hudfold', JSON.stringify(L3));
  // the buttons work again once open
  await page.click('#mapbtn'); await frames(page, 4);
  ok('open again: the map button works', await page.evaluate(() => __g.ui.mapOpen));
  await page.keyboard.press('KeyM'); await frames(page, 4);
  ok('campaign: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

// ============================================================== Hebrew (the English layout), online
await section('hebrew', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'online', lvl: 9, lang: 'he', label: 'he', q: HQ }));
  await quietWorld(page); await settle(page);
  const L0 = await look(page);
  ok('online he, level 9: no arrow', !L0.arrow && L0.rowShown, JSON.stringify(L0));
  await ctx.close();
  const o = slow(await openGame(browser, PORT, { mode: 'online', lvl: 12, lang: 'he', label: 'he12', q: HQ }));
  await quietWorld(o.page); await settle(o.page);
  const L1 = await look(o.page);
  ok('online he, level 12: the arrow, centred under the minimap on the right as in English, labelled in Hebrew', L1.arrow && L1.ax > 640 && Math.abs(L1.ax - L1.mmx) < 3 && /שורת הכפתורים/.test(L1.label), JSON.stringify(L1));
  await snap(o.page, 'he_desktop_open.png');
  await o.page.click('#hudfold'); await settle(o.page);
  const L2 = await look(o.page);
  ok('online he: a click folds the row', L2.min && !L2.rowShown && L2.flag === 1, JSON.stringify(L2));
  await o.page.keyboard.press('KeyI'); await frames(o.page, 5);
  ok('online he, folded: I opens the satchel', await o.page.evaluate(() => __g.ui.invOpen));
  await o.page.keyboard.press('KeyI'); await o.page.waitForFunction(() => !__g.ui.invOpen); await frames(o.page, 5);
  await snap(o.page, 'he_desktop_folded.png');
  await o.page.click('#hudfold'); await settle(o.page);
  ok('online he: a second click brings it back', !(await look(o.page)).min);
  ok('hebrew: no page errors', errors.length === 0 && o.errors.length === 0, [...errors, ...o.errors].slice(0, 2).join(' | ').slice(0, 300));
  await o.ctx.close();
});

// ============================================================== Spanish online
await section('spanish', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'online', lvl: 40, lang: 'es', label: 'es', q: HQ }));
  await quietWorld(page); await settle(page);
  const L1 = await look(page);
  ok('online es: the arrow, labelled in Spanish', L1.arrow && /Ocultar/.test(L1.label), JSON.stringify(L1));
  await page.click('#hudfold'); await settle(page);
  const L2 = await look(page);
  ok('online es: folds, and the label turns to "Mostrar"', L2.min && /Mostrar/.test(L2.label), JSON.stringify(L2));
  await page.keyboard.press('KeyM'); await frames(page, 5);
  ok('online es, folded: M opens the map', await page.evaluate(() => __g.ui.mapOpen));
  await page.keyboard.press('KeyM'); await frames(page, 5);
  ok('spanish: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

// ============================================================== a real save and Continue (campaign slot 1)
await section('save/load', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR save', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?lang=en${HQ}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('serpents-oath-slots', '1'); localStorage.setItem('serpents-oath-active', '1'); localStorage.setItem('serpents-oath-lang', 'en');
    // Roy 03.12: a campaign save carries its permanent difficulty (what New Game's choice writes first); the autosave keeps it, so Continue plays
    localStorage.setItem('serpents-oath-save-1', JSON.stringify({ t: Date.now(), campaignDifficulty: { id: 'hero', locked: true, selectedAt: new Date().toISOString(), configVersionAtSelection: 1 } })); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&lang=en&mode=campaign&lvl=12&story=ch2&place=elaia&hour=11${HQ}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1200); await quietWorld(page); await settle(page);
  await page.click('#hudfold'); await settle(page);
  await page.evaluate(() => __g.autosave()); await sleep(300);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('serpents-oath-save-1') || 'null')?.flags?.hudmin ?? null);
  ok('save: folded is written into the slot with the world (flags.hudmin)', saved === 1, JSON.stringify(saved));
  await page.goto(`http://localhost:${PORT}/index.html?lang=en${HQ}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('#title [data-a=continue]', { timeout: 120000 }); await sleep(500);
  await page.click('#title [data-a=continue]'); await sleep(400);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 600000 });
  await sleep(2500); await frames(page);
  const L = await look(page);
  ok('load: after Continue the row is still folded, the arrow showing', L.level === 12 && L.min && !L.rowShown && L.arrow && L.flag === 1, JSON.stringify(L));
  await page.click('#hudfold'); await settle(page);
  ok('load: and a click brings it back', !(await look(page)).min);
  ok('save/load: no page errors', errors.length === 0, errors.slice(0, 2).join(' | ').slice(0, 300));
  await ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
