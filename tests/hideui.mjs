// hideui (Roy 05.12): Settings > Display > "Hide all UI" (js/hideui.js, prefs.js hideUI, style.css html.hideui), campaign and online:
//   1. the option is in Display (en / he / es text) and off by default
//   2. switching it on puts `hideui` on <html>, keeps it in so_prefs, and every HUD root is gone: the HUD (bars, skill bar, minimap,
//      tracker, objective, buttons), toasts, floating numbers, banners, notes, item feed, name tags; online also the over-head layer
//      and the party frame; the monsters' HP plates are not drawn
//   3. the Settings menu still opens (Esc) and can turn it off again; windows the player opens (satchel), a dialogue and an overlay
//      (the death screen's kind) show, and while one is open no HUD piece returns
//   4. it persists over a reload (class back at once in play), and switching off brings every HUD root back
//   PORT=9611 node tests/hideui.mjs        (serves this folder itself on PORT; one browser at a time: flock /tmp/chrome.lock)
// Prints one line per check and "HIDEUI: n passed, m failed"; exits 1 on any failure.
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, frames, until } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9611);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
// an element counts as shown when it (and every ancestor) takes space: display:none anywhere above gives no client rects
const shown = (page, sels) => page.evaluate((sels) => Object.fromEntries(sels.map((s) => { const e = document.querySelector(s); return [s, !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden']; })), sels);
const HUD = ['#hud', '#minimap', '#tracker', '#objective', '#skillbar', '#stats', '#floats', '#notes', '#itemfeed', '#banner', '#toast', '#hud .hudbtns', '#pausebtn'];
const open = async (page, want) => { await page.keyboard.press('Escape'); try { await until(page, (w) => !!document.querySelector('#pause .ptab') === w, want, 30000); } catch { /* the check says */ } await sleep(150); };
const tab = (page, id) => page.evaluate((id) => document.querySelector(`#pause .ptab[data-tab="${id}"]`)?.click(), id);
const stir = (page) => page.evaluate(() => { // make every HUD piece have something to show
  const g = __g, ui = g.ui; ui.toast('hello', 60000); ui.floatText?.('7', 600, 400, { cls: 'dmg' }); ui.notice?.('note'); ui.note?.('note');
  ui.setTracker?.([{ id: 't', title: 'Quest', lines: ['a'] }]);
  ui.objective?.('Go to the temple');
  let e = g.enemies.find((x) => !x.dead && x.state !== 'lurk' && x.state !== 'spawn');
  if (!e) { const p = g.player.pos; e = g.spawnEnemy('hound', p.x + 3, p.z + 3, { level: 3 }); if (e) { e.state = 'chase'; e.hp = e.maxHp; } }
  if (e) { e.hp = Math.max(1, e.maxHp - 1); e.updateBar(); return { enemy: true, bar: e.bar.visible }; }
  return { enemy: false };
});

for (const mode of ['campaign', 'online']) {
  const lang = mode === 'campaign' ? 'he' : 'en', T = `${mode}:`;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 40, lang });
  const url = page.url();
  await sleep(1500);
  const before = await shown(page, HUD.filter((s) => s !== '#toast'));
  ok(`${T} HUD roots show by default`, ['#hud', '#minimap', '#skillbar', '#stats'].every((s) => before[s]), before);
  const st0 = await stir(page); await sleep(300);
  const seen = await shown(page, ['#objective', '#tracker', '#toast']);
  ok(`${T} (setup) the HP plate and the objective show before hiding`, st0.bar === true && seen['#objective'], { st0, seen });
  // 1. the option
  await open(page, true); await tab(page, 'display'); await sleep(200);
  const o = await page.evaluate(() => { const b = document.querySelector('#pause #ppane-display [data-a=hideui]'); return { has: !!b, txt: b?.textContent, pressed: b?.getAttribute('aria-pressed'), pref: JSON.parse(localStorage.getItem('so_prefs') || '{}').hideUI ?? false, cls: document.documentElement.classList.contains('hideui') }; });
  ok(`${T} Settings > Display has "Hide all UI" (off by default)`, o.has && o.pressed === 'false' && !o.pref && !o.cls && (lang === 'he' ? /הסתר את כל הממשק/.test(o.txt) : /Hide all UI/.test(o.txt)), o);
  // 2. on
  await page.evaluate(() => document.querySelector('#pause [data-a=hideui]').click()); await sleep(200);
  const on = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('hideui'), pref: JSON.parse(localStorage.getItem('so_prefs')).hideUI, txt: document.querySelector('#pause [data-a=hideui]').textContent, pressed: document.querySelector('#pause [data-a=hideui]').getAttribute('aria-pressed') }));
  ok(`${T} switching it on sets the root class, keeps it in so_prefs and says so`, on.cls && on.pref === true && on.pressed === 'true' && /(מופעל|On)$/.test(on.txt), on);
  // the menu is still there while it is on (the settings window itself is not HUD)
  const menu = await shown(page, ['#pause', '#pause .ptabs', '#pause [data-a=hideui]']);
  ok(`${T} the Settings menu is shown with the option on`, Object.values(menu).every(Boolean), menu);
  await open(page, false);
  const s1 = await stir(page); await sleep(400);
  const hid = await shown(page, HUD.concat(mode === 'online' ? ['#rt-over', '#partyframe', '#rt-chat', '.soinvstack'] : []));
  ok(`${T} every HUD root is hidden`, Object.values(hid).every((v) => !v), Object.entries(hid).filter(([, v]) => v).map(([k]) => k));
  const tags = await page.evaluate(() => { const t = document.getElementById('nametags'); return !t || t.getClientRects().length === 0; });
  ok(`${T} the name tags layer is hidden`, tags);
  const plate = await page.evaluate(() => { const e = __g.enemies.find((x) => !x.dead && x.state !== 'lurk' && x.state !== 'spawn'); if (!e) return null; e.hp = Math.max(1, e.maxHp - 1); e.updateBar(); return e.bar.visible; });
  ok(`${T} the monsters' HP plates are not drawn (a wounded monster in play)`, plate === false, { plate, hadEnemy: st0.enemy, plateBefore: st0.bar });
  const pref = await page.evaluate(async () => { const h = await import('/js/hideui.js'); return h.HIDE.on; });
  ok(`${T} HIDE.on is the one flag the drawn parts read`, pref === true);
  // 3. things the player opens still show, and no HUD returns while they are open
  await page.keyboard.press('i'); await sleep(700);
  let w = await shown(page, ['#inventory', ...HUD]);
  ok(`${T} the satchel opens and shows; no HUD piece returns`, w['#inventory'] && HUD.every((s) => !w[s]), w);
  await page.keyboard.press('i'); await sleep(500);
  await page.evaluate(() => { __g.ui.say('Test', 'A line'); }); await sleep(500);
  w = await shown(page, ['#dialog', ...HUD]);
  ok(`${T} a dialogue shows; no HUD piece returns`, w['#dialog'] && HUD.every((s) => !w[s]), w);
  await page.evaluate(() => { __g.ui._adv?.(); }); await sleep(400);
  await page.evaluate(() => { __g.ui.overlay('gameover', '<h2>Fell</h2><button class="slab" data-a="x">Again</button>'); }); await sleep(300);
  w = await shown(page, ['#gameover', ...HUD]);
  ok(`${T} a death-screen style overlay shows; no HUD piece returns`, w['#gameover'] && HUD.every((s) => !w[s]), w);
  await page.evaluate(() => __g.ui.closeOverlay('gameover'));
  // 4. persistence
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  const re = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('hideui'), pref: JSON.parse(localStorage.getItem('so_prefs')).hideUI }));
  ok(`${T} it persists over a reload`, re.cls && re.pref === true, re);
  const hid2 = await shown(page, ['#hud', '#minimap', '#skillbar', '#stats', ...(mode === 'online' ? ['#rt-over'] : [])]);
  ok(`${T} and the HUD is still hidden after the reload`, Object.values(hid2).every((v) => !v), hid2);
  // 5. off again from the menu
  await open(page, true); await tab(page, 'display'); await sleep(200);
  await page.evaluate(() => document.querySelector('#pause [data-a=hideui]').click()); await sleep(200);
  await open(page, false); await sleep(600);
  const back = await shown(page, ['#hud', '#minimap', '#skillbar', '#stats']);
  const off = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('hideui'), pref: JSON.parse(localStorage.getItem('so_prefs')).hideUI }));
  ok(`${T} switching it off from the menu brings the HUD back`, !off.cls && off.pref === false && Object.values(back).every(Boolean), { off, back });
  ok(`${T} no page errors`, errors.length === 0, errors.slice(0, 2));
  await ctx.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`HIDEUI: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
