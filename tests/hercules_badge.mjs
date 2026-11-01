// HERCULES Anti-Cheat badge in the real game (hercules/hercules-runtime.js, js/hercules.js), headless Chromium:
//   1. ONLINE in the browser (the website edition's decision: the badge shows there, after the deployment check) in Hebrew
//      and English: once the HUD is up, the small logo and exactly "מוגן על ידי הרקולס ANTICHEAT", pointer-events none,
//      clear of every HUD element, for 10 s, once; the screenshots
//   2. the offline browser campaign: never a badge (withheld, BROWSER_CAMPAIGN)
//   3. every HUD option (?hud=1..8, and today's 0), in the Hebrew and the English page, at 1280x720 and 1920x1080: where js/hercules.js badgePlace() puts the
//      badge does not cover the dock, the minimap and buttons, the objective, the "Received" cards, the notes or the chat
//   PORT=9715 node tests/hercules_badge.mjs     HSHOTS=<dir> (default: none) the screenshots
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9715);
const HSHOTS = process.env.HSHOTS || '';
const TEXT = 'מוגן על ידי הרקולס ANTICHEAT';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
async function snap(page, name) {
  if (!HSHOTS) return;
  try { await mkdir(HSHOTS, { recursive: true }); await page.screenshot({ path: path.join(HSHOTS, name), timeout: 120000 }); console.log('      shot', name); }
  catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
const quiet = (page) => page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; g.godmode = true; document.querySelector('#mounthelp [data-a=go]')?.click(); });
// every HUD element that could share the screen with the badge, as the player sees it
const HUD_RECTS = `(() => {
  const out = [];
  const add = (name, e) => { if (!e || e.closest('.hidden')) return; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return; const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2) out.push({ name, l: r.left, t: r.top, r: r.right, b: r.bottom }); };
  for (const s of ['#hud .hud-bottom .dock', '#hud .hud-bottom .bar.ally', '#stats', '#skills', '#hud .hud-end', '#minimap', '#hud .hudbtns', '#hudfold', '#objective', '#tracker', '#rt-chat']) document.querySelectorAll(s).forEach((e) => add(s, e));
  for (const s of ['#itemfeed > *', '#notes > *']) document.querySelectorAll(s).forEach((e) => add(s, e));
  return out;
})()`;
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;

// where js/hercules.js badgePlace() puts the badge for HUD option n (the badge's own size measured as the runtime does)
const PLACE = async (n) => {
  const { applyHudOption } = await import('/js/hudopts.js');
  const { badgePlace } = await import('/js/hercules.js');
  applyHudOption(document.getElementById('ui'), n);
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  await new Promise((ok) => setTimeout(ok, 400));
  const el = document.createElement('div'); el.className = 'hercules-badge on'; el.id = 'hb-preview'; el.lang = 'he'; el.dir = 'rtl';
  el.innerHTML = '<img src="hercules/hercules-badge.png" width="67" height="45" alt=""><span class="hb-t">מוגן על ידי הרקולס <b>ANTICHEAT</b></span>';
  el.style.cssText = 'position:fixed;right:0;bottom:0;opacity:.94';
  document.body.appendChild(el);
  const row = el.getBoundingClientRect(); el.classList.add('stack'); const stack = el.getBoundingClientRect(); el.classList.remove('stack');
  const p = badgePlace({ row: { w: row.width, h: row.height }, stack: { w: stack.width, h: stack.height } });
  const s = p.layout === 'stack' ? stack : row, k = p.scale || 1;
  const rect = { r: innerWidth - p.right, b: innerHeight - p.bottom }; rect.l = rect.r - s.width * k; rect.t = rect.b - s.height * k;
  // leave the preview where the badge would be (for the picture)
  el.style.right = p.right + 'px'; el.style.bottom = p.bottom + 'px'; el.classList.toggle('stack', p.layout === 'stack'); el.style.transform = k !== 1 ? `scale(${k})` : '';
  return { p, rect, vw: innerWidth, vh: innerHeight };
};
// every HUD option (?hud=0..8) at two screen sizes, in the page's own language (the Hebrew page is laid out as the English one)
async function placements(page, lang) {
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width: w, height: h }); await sleep(800);
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const r = await page.evaluate(PLACE, n);
      r.hud = await page.evaluate(HUD_RECTS);
      const hits = r.hud.filter((x) => overlap(x, r.rect)).map((x) => x.name);
      const dock = r.hud.find((x) => x.name.endsWith('.dock'));
      ok(`${lang}: ?hud=${n} at ${w}x${h}: the badge (${r.p.layout}${r.p.scale !== 1 ? ' x' + r.p.scale : ''}) is clear of the HUD and inside the screen`, hits.length === 0 && r.rect.l >= 0 && r.rect.t >= 0 && r.rect.r <= r.vw && r.rect.b <= r.vh, JSON.stringify({ rect: r.rect, dock: dock && { l: Math.round(dock.l), r: Math.round(dock.r), t: Math.round(dock.t), w: Math.round(dock.r - dock.l) }, hits }));
      if (w === 1280 && (n === 0 || n === 7 || n === 8)) await snap(page, `badge-placement-hud${n}-${w}-${lang}.png`);
      await page.evaluate(() => document.getElementById('hb-preview')?.remove());
    }
  }
}
async function online(lang, hud = 0) {
  const tag = hud ? `${lang}, ?hud=${hud}` : lang;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 40, lang, q: hud ? '&hud=' + hud : '', label: 'badge-' + lang + (hud ? '-hud' + hud : '') });
  page.setDefaultTimeout(120000);
  await quiet(page);
  const st0 = await page.evaluate(() => window.HERCULES && window.HERCULES.whenSettled());
  ok(`${tag}: the runtime in the browser: ready (the deployment check: secure context, hercules.json, the files' SHA-256), online`, st0 && st0.state === 'ready' && st0.platform === 'browser' && st0.mode === 'online', JSON.stringify(st0 && { s: st0.state, p: st0.platform, m: st0.mode, r: st0.reason }));
  await page.waitForFunction(() => !!document.getElementById('hercules-badge'), null, { timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('hercules-badge')?.classList.contains('on'), null, { timeout: 30000 });
  await sleep(600);
  const b = await page.evaluate((HR) => {
    const el = document.getElementById('hercules-badge'), r = el.getBoundingClientRect(), cs = getComputedStyle(el), img = el.querySelector('img');
    const x = r.left + r.width / 2, y = r.top + r.height / 2, ir = img.getBoundingClientRect();
    return { logo: { w: ir.width, h: ir.height }, right: innerWidth - r.right, scale: el.style.transform, place: window.HERCULES.status().badge.layout, text: el.textContent, pe: cs.pointerEvents, z: +cs.zIndex, op: +cs.opacity, under: document.elementFromPoint(x, y)?.id || document.elementFromPoint(x, y)?.tagName, img: img.naturalWidth, src: img.currentSrc.split('/').pop(),
      rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, vw: innerWidth, vh: innerHeight, st: window.HERCULES.status(), lang: el.lang, dir: el.dir, page: document.documentElement.dir };
  });
  b.hud = await page.evaluate(HUD_RECTS);
  ok(`${tag}: the badge: the small logo and exactly "${TEXT}"`, b.text === TEXT && b.img > 0 && /hercules-badge/.test(b.src), JSON.stringify({ t: b.text, src: b.src }));
  // owner 31.10 "make the anti-cheat logo 30% smaller": 96x64 -> 67x45 (72x48 -> 50x34 on a small screen), the badge
  // anchored where it was (14 px from the right, js/hercules.js MARGIN); a scale() from badgePlace is applied on top
  { const small = b.vh <= 640 || b.vw <= 900, want = small ? [50, 34] : [67, 45], k = /scale\(([\d.]+)\)/.test(b.scale) ? +RegExp.$1 : 1;
    ok(`${tag}: the logo is 70% of its first size (${want.join('x')}${k !== 1 ? ' x' + k : ''}), anchored 14 px from the right`, Math.abs(b.logo.w - want[0] * k) < 0.6 && Math.abs(b.logo.h - want[1] * k) < 0.6 && Math.abs(b.right - 14) < 0.6, JSON.stringify({ logo: b.logo, right: b.right, scale: b.scale, layout: b.place, vw: b.vw, vh: b.vh })); }
  ok(`${tag}: pointer-events none, the game under it gets the pointer; z-index 24 (under the overlays)`, b.pe === 'none' && b.under !== 'hercules-badge' && b.z === 24, `${b.pe} ${b.under} z${b.z}`);
  const hits = b.hud.filter((h) => overlap(h, b.rect)).map((h) => h.name);
  ok(`${tag}: clear of every HUD element (${b.hud.length} checked)`, hits.length === 0 && b.rect.r <= b.vw && b.rect.b <= b.vh, JSON.stringify({ rect: b.rect, hits }));
  ok(`${tag}: after the HUD was up (once per launch)`, b.st.badge.count === 1 && b.st.badge.state === 'showing');
  await snap(page, `badge-ingame-${lang}${hud ? '-hud' + hud : ''}.png`);
  await page.waitForFunction(() => window.HERCULES.status().badge.state === 'done', null, { timeout: 40000 });
  const d = await page.evaluate(() => ({ st: window.HERCULES.status().badge, el: !!document.getElementById('hercules-badge'), again: window.HERCULES.gameUiReady({ round: 33, mode: 'online' }) }));
  ok(`${tag}: gone after 10 s (from its first visible frame; a timer can fire late while the game page is busy loading), and never again`, !d.el && d.st.visibleMs >= 9950 && d.st.visibleMs <= 13000 && d.again === false && d.st.count === 1, `${d.st.visibleMs} ms`);
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2));
  return { page, ctx };
}

try {
  // ---------------------------------------------------------------- 1. online, Hebrew and English; 3. every HUD option in each
  for (const lang of ['he', 'en']) { const o = await online(lang); await placements(o.page, lang); await o.ctx.close(); }
  // ---------------------------------------------------------------- 1b. the live badge with HUD option 8 (one low strip, about to be the default)
  for (const lang of ['he', 'en']) { const o = await online(lang, 8); await o.ctx.close(); }
  // ---------------------------------------------------------------- 2. the offline browser campaign: no badge
  const c = await openGame(browser, PORT, { mode: 'campaign', lvl: 20, lang: 'en', label: 'badge-campaign' });
  await sleep(4000);
  const cs = await c.page.evaluate(() => ({ st: window.HERCULES.status(), el: !!document.getElementById('hercules-badge') }));
  ok('the offline browser campaign never shows the badge (withheld: BROWSER_CAMPAIGN)', !cs.el && cs.st.badge.state === 'withheld' && cs.st.badge.reason === 'BROWSER_CAMPAIGN', JSON.stringify(cs.st.badge));
  await c.ctx.close();
} catch (e) { ok('ran to the end', false, String(e.stack || e).slice(0, 600)); }

await browser.close(); srv.close();
const t = tally();
console.log(`\nHERCULES badge: ${t.pass} passed, ${t.fail} failed`);
process.exit(t.fail ? 1 : 0);
