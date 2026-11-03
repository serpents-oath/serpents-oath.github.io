// Readability (Roy 28.10, campaign and online: "Make sure everything is readable. The item explanation (tooltip), for example,
// is too small. Enlarge it by 20% and make the text readable and good."). Runs the real game (campaign, then the online
// offline-play start) in headless Chromium, in English and Hebrew, at 1280x720 and 1920x1080, opens each window and HUD
// piece in turn and measures every visible piece of text with tests/readability_kit.js: the size it is drawn at, its
// contrast against what is behind it, and whether its box clips it.
//   PORT=9891 node tests/readability.mjs                 (a static server serving this folder on PORT)
//   AUDIT=<file.json>   also writes every measured row (the audit's raw data)
//   SHOTS=<dir> TAG=<prefix>   screenshots of each window (TAG_<scene>_<lang>_<w>.png)
//   HUD=1..8   with that HUD option (?hud=N, js/hudopts.js);  PHONE=0   no phone check
//   SCENES=tooltip,shop   only those scenes;  ONLY=campaign|online|phone   one of the runs (the phone check goes with the campaign's);  CHECKS=0   measure only (for a run on the old code: no pass/fail)
// Prints one line per check and "READABILITY: n passed, m failed"; exits 1 on any failure.
import fs from 'node:fs';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const HUD = process.env.HUD || ''; // HUD=1..8: one of the HUD options (js/hudopts.js, ?hud=N)
const PORT = +(process.env.PORT || 9891), SHOTS = process.env.SHOTS, TAG = process.env.TAG || 'shot', AUDIT = process.env.AUDIT, CHECKS = process.env.CHECKS !== '0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (!CHECKS) return; if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info !== '' ? '  ' + JSON.stringify(info).slice(0, 900) : ''}`); };
const until = async (page, fn, arg, secs = 30) => { try { await page.waitForFunction(fn, arg, { timeout: secs * 1000, polling: 150 }); return true; } catch { return false; } };
const VPS = [[1280, 720], [1920, 1080]], LANGS = ['en', 'he'];
// the tooltip's sizes before this round (style.css #itemtip.tt4 ...), to check the +20%
const OLD = { base: 13.5, name: 16.5, sub: 12.5, row: 13, val: 13, desc: 13, foot: 12 };
const audit = [];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function boot(q) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e.stack || e).slice(0, 300)));
  await page.addInitScript(() => { try { for (const k of ['so_winpos_v1', 'so_winpos_v2', 'so_pv_open', 'so_pause_tab']) localStorage.removeItem(k); } catch { /* */ } });
  await page.goto(`http://localhost:${PORT}/index.html?${q}${HUD ? '&hud=' + HUD : ''}`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(async () => {
    const g = __g; g.godmode = true; const C = await import('/js/cheats.js'); C.enterCode(g, 'MAX');
    const W = await import('/js/weapons.js'); await Promise.all([...g.hero.weapons, ...g.hero.gearOwned].slice(0, 60).map((id) => W.iconFor(id)));
    document.querySelector('#mounthelp [data-a=go]')?.click();
  });
  return { ctx, page };
}
const measure = (page, sels) => page.evaluate(async (sels) => {
  const K = await import('/tests/readability_kit.js');
  return sels.flatMap((s) => [...document.querySelectorAll(s)].flatMap((e) => K.measure(e).map((r) => ({ ...r, root: s }))));
}, sels);
const shot = async (page, name) => { if (SHOTS) try { await page.screenshot({ path: `${SHOTS}/${TAG}_${name}.png`, timeout: 120000 }); } catch (e) { console.log(`  .. no screenshot ${name}: ${String(e.message || e).slice(0, 80)}`); } }; // (a loaded machine can take long to draw a frame)
const closeAll = (page) => page.evaluate(async () => {
  const ui = __g.ui, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  ui.itemTipHide?.(); ui.closeShop?.(); if (ui.mapOpen) ui.closeMap(); if (ui.invOpen) ui.closeInventory(); if (ui.skillsOpen) ui.closeSkills();
  if (document.getElementById('pause')) document.querySelector('#pause [data-a=resume], #pause [data-a=back]')?.click();
  __g.statsWin?.close?.(); __g.questLog?.close?.(); document.querySelector('#qbanner')?.classList.add('hidden');
  if (__g._rdQuest) { __g._rdQuest = false; delete __g.quests.act.q_smith; if (__g.quests.tracked === 'q_smith') __g.quests.tracked = Object.keys(__g.quests.act)[0] || null; __g.hero.takeItem('wolf_pelt', __g.hero.count('wolf_pelt')); ui.setTracker?.(__g.quests.trackerRows()); } // (the questlog scene's quest goes again: the HUD scenes after it see the world as before) document.querySelector('.craftov .close, .craftov [data-a=close]')?.click(); document.querySelector('.craftov')?.remove();
  for (let i = 0; i < 4 && !document.getElementById('dialog')?.classList.contains('hidden'); i++) { ui._adv?.(); await sleep(100); }
  ui.hideToast?.(); ui.hideNotes?.(); document.getElementById('signzoom')?.remove(); document.querySelector('.rd-sample')?.remove();
  const bb = document.querySelector('.bossbar'); if (bb) bb.hidden = true;
  await sleep(250);
});
// a cell of the satchel: its centre (scrolled into view)
const cellAt = (page, pick) => page.evaluate((pick) => {
  const cs = [...document.querySelectorAll('#inventory .bcell[data-k]')]; const c = pick === 'last' ? cs[cs.length - 1] : typeof pick === 'string' ? cs.find((b) => b.dataset.k.includes(pick)) || cs[0] : cs[pick | 0];
  c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, k: c.dataset.k };
}, pick);
const openSatchel = (page, tab) => page.evaluate(async (tab) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  if (!__g.ui.invOpen) { __g.ui.invBtn.click(); await sleep(400); }
  for (let i = 0; i < 50 && !document.querySelector('#inventory .tab'); i++) await sleep(100);
  document.querySelector(`#inventory .tab[data-tab="${tab}"]`)?.click(); await sleep(300);
}, tab);
async function hoverTip(page, tab, pick) {
  await openSatchel(page, tab); await sleep(500); // (the drawer slides in: its cells move until it stops)
  let c;
  for (let i = 0; i < 3; i++) {
    c = await cellAt(page, pick);
    await page.mouse.move(5, 5); await sleep(150);
    await page.mouse.move(c.x - 3, c.y - 3); await page.mouse.move(c.x, c.y, { steps: 3 });
    if (await until(page, () => document.getElementById('itemtip').classList.contains('on'), null, 5)) break;
  }
  await sleep(350);
  return c;
}

async function openSettings(page) { for (let i = 0; i < 3 && !(await page.evaluate(() => !!document.getElementById('pause'))); i++) { await page.keyboard.press('Escape'); await until(page, () => !!document.getElementById('pause'), null, 4); } await sleep(400); }
// ------------------------------------------------------------------ the scenes: [name, roots to measure, open(page)]
const CAMPAIGN = [
  ['hud', ['#hud'], async (page) => {
    await page.evaluate(() => __g.ui.setTracker([
      { id: 'rd1', title: { he: 'דרך הגיבורים', en: 'Road of Heroes' }, text: { he: 'לכי אל העמק', en: 'Walk to the valley' }, main: true, tracked: true, steps: [{ text: { he: 'דברי עם פילון', en: 'Talk to Philon' }, done: true }, { text: { he: 'הביסי 5 חזירי בר', en: 'Beat 5 wild boars' }, cur: true, progress: '2/5' }, { text: { he: 'חזרי אל פילון', en: 'Go back to Philon' } }], giver: { he: 'פילון', en: 'Philon' }, giverPlace: { he: 'אלאיה', en: 'Elaia' } }, // (a step still to come, faded, and the giver chip: both judged too)
      { id: 'rd2', title: { he: 'הצמר של לידיה', en: "Lydia's wool" }, text: { he: 'אספי 3 צמר', en: 'Gather 3 wool' }, progress: '1/3' }]));
  }],
  ['tooltip', ['#itemtip'], (page) => hoverTip(page, 'weapons', 'set_')],
  ['tooltip-gear', ['#itemtip'], (page) => hoverTip(page, 'gear', 'set_')],
  ['tooltip-use', ['#itemtip'], (page) => hoverTip(page, 'use', 0)],
  ['satchel', ['#inventory', '#previewwin'], async (page) => { await openSatchel(page, 'gear'); await page.mouse.move(5, 5); await page.evaluate(() => __g.ui.itemTipHide()); }],
  ['skills', ['#skillwin'], (page) => page.evaluate(async () => { __g.ui.toggleSkills(); await new Promise((r) => setTimeout(r, 900)); })],
  ['map', ['#worldmap'], (page) => page.evaluate(async () => { __g.ui.openMap ? document.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true })) : 0; await new Promise((r) => setTimeout(r, 1200)); })],
  ['shop', ['#shop'], (page) => page.evaluate(async () => { const S = __g.poiTowns.find((s) => s.id === 'elaia'); window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' }; __g.shops.open(_arm); await new Promise((r) => setTimeout(r, 900)); })],
  ['sell', ['#shop'], async (page) => {
    await page.evaluate(async () => { const H = __g.hero; H.addItem('wool', 5); H.addItem('potion_hp', 2); const S = __g.poiTowns.find((s) => s.id === 'elaia'); window._arm = { role: 'armourer', place: 'elaia', S, key: 'armourer' }; __g.shops.open(_arm); await new Promise((r) => setTimeout(r, 700)); document.querySelector('#shop .sellwin')?.click(); });
    await until(page, () => !!document.querySelector('.sellov .sprow'), null, 10);
    // Roy r37: a double click on the wool's row: the stack's question over the list (both are measured)
    await page.evaluate(async () => { document.querySelector('.sellov .sppick[data-k="i:wool"]')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await new Promise((r) => setTimeout(r, 500)); });
  }],
  ['settings', ['#pause'], openSettings],
  // Roy 30.10: the quest log (U) with a running quest picked, and the quest progress banner (questlog.js)
  ['questlog', ['#questlog', '#qbanner'], (page) => page.evaluate(async () => {
    const { QUESTS } = await import('/js/quests.js'), Qs = __g.quests, q = QUESTS.find((x) => x.id === 'q_smith');
    if (!Qs.act.q_smith && !Qs.done.has('q_smith')) { __g.hero.takeItem('wolf_pelt', __g.hero.count('wolf_pelt')); Qs.accept(q, { name: { he: 'הנפח', en: 'the Smith' } }); __g._rdQuest = true; }
    __g.questLog.open('q_smith'); __g.give('wolf_pelt', 1); await new Promise((r) => setTimeout(r, 700));
  })],
  ['dialogue', ['#dialog'], async (page) => { await page.evaluate(() => { __g.ui.say({ he: 'פילון', en: 'Philon' }, { he: 'הדרך אל העמק עוברת ליד המקדש הישן. הרימי את המגן, ילדה.', en: 'The road to the valley runs past the old shrine. Keep your shield up, child.' }); }); await sleep(400); await page.evaluate(() => __g.ui._adv?.()); await sleep(400); }],
  ['messages', ['#toast', '#notes', '#banner', '#prompt', '#itemfeed'], async (page) => {
    await page.evaluate(() => { const ui = __g.ui; const he = document.documentElement.lang === 'he'; ui.toast(he ? '<b>השער</b> של תבאי פתוח' : 'The <b>gate</b> of Thebes is open', 30000, 'centre'); ui.note(he ? '<b>3 צמר</b> נמכרו לשריונאי' : '<b>3 wool</b> sold to the armourer', 30000); ui.prompt('<kbd>E</kbd> Talk'); });
    await sleep(1400);
  }],
  ['boss', ['.bossbar'], (page) => page.evaluate(async () => { const B = await import('/js/boss.js'); B.bossBar({ he: 'מדוזה', en: 'Medusa' }, { he: 'הגורגונה', en: 'The Gorgon' }); await new Promise((r) => setTimeout(r, 500)); })],
];
const ONLINE = [
  ['hud', ['#hud'], null],
  ['tooltip', ['#itemtip'], (page) => hoverTip(page, 'weapons', 'set_')],
  ['satchel', ['#inventory', '#previewwin'], async (page) => { await openSatchel(page, 'weapons'); await page.mouse.move(5, 5); await page.evaluate(() => __g.ui.itemTipHide()); }],
  ['skills-jobs', ['#skillwin'], (page) => page.evaluate(async () => { __g.ui.toggleSkills(); await new Promise((r) => setTimeout(r, 1200)); })],
  ['stats', ['#statswin'], (page) => page.evaluate(async () => { __g.statsWin?.toggle(); await new Promise((r) => setTimeout(r, 700)); })],
  ['craft', ['.craftov'], async (page) => { await page.evaluate(() => { __g.hero.addItem('cm_adamant', 3); __g.craft?.open(null); }); await until(page, () => !!document.querySelector('.craftov .cr-list'), null, 15); await sleep(500); }],
  ['shop', ['#shop'], (page) => page.evaluate(async () => { const S = __g.poiTowns.find((s) => s.id === 'elaia'); __g.shops.open({ role: 'weaponsmith', place: 'elaia', S, key: 'weaponsmith' }); await new Promise((r) => setTimeout(r, 900)); })],
  // other players' names over their heads (overhead.js): a sample tag with the real markup, over the world
  ['overhead', ['.rd-sample'], (page) => page.evaluate(async () => {
    const d = document.createElement('div'); d.className = 'rd-sample'; d.style.cssText = 'position:fixed;left:50%;top:40%;';
    d.innerHTML = '<div class="rt-tag party" style="position:relative"><div class="rt-stack"><div class="rt-bub"><span>On my way!</span></div><div class="rt-line"><b class="rt-name">Atalanta</b><small class="rt-guild">Argonauts</small></div><div class="rt-hp"><i style="width:70%"></i></div></div></div>'
      + '<div class="rt-tag" style="position:relative;left:160px"><div class="rt-stack"><div class="rt-line"><b class="rt-name">Kastor</b></div><div class="rt-hp"><i style="width:40%"></i></div></div></div>';
    (document.getElementById('rt-over') || document.getElementById('ui')).appendChild(d); await new Promise((r) => setTimeout(r, 300));
  })],
  ['settings', ['#pause'], openSettings],
  // the card a cave's sign shows up close (species/signs.js): she goes to the nearest cave first (so this scene is the last)
  ['cavesign', ['#signzoom'], (page) => page.evaluate(async () => {
    const g = __g, p = g.player.pos, c = window.__rdCave ||= g.caves.filter((q) => !q.den).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0], s = g.caveSigns.spot(c); // (the same cave every time: once she stands there, another may be nearer to her)
    if (!g.caveSigns.list.get(c.id) || Math.hypot(p.x - s.x, p.z - s.z) > 8) { await g.teleport(s.x + 3, s.z + 3); for (let i = 0; i < 150 && !g.caveSigns.list.get(c.id); i++) await new Promise((r) => setTimeout(r, 200)); }
    for (let i = 0; i < 4; i++) { const e = g.caveSigns.list.get(c.id); if (e) g.caveSigns.card(e); await new Promise((r) => setTimeout(r, 900)); const el = document.getElementById('signzoom'); if (el && !el.classList.contains('out')) break; } // (a card from the scene before may still be easing out: show it again)
    if (!document.getElementById('signzoom')) console.log('  .. cave card missing', JSON.stringify({ id: c.id, has: !!g.caveSigns.list.get(c.id), n: g.caveSigns.list.size, d: Math.hypot(g.player.pos.x - s.x, g.player.pos.z - s.z) }));
  })],
];
// windows whose every text must be >= 12 px and AA (the HUD over the world and the map's names are measured but judged apart)
const STRICT = new Set(['tooltip', 'tooltip-gear', 'tooltip-use', 'satchel', 'skills', 'skills-jobs', 'shop', 'sell', 'settings', 'stats', 'craft', 'dialogue', 'messages', 'boss', 'cavesign', 'hud', 'map', 'overhead', 'questlog']);
// what is not judged: disabled controls (WCAG's exemption), names of map places out of the map's view
const exempt = (r) => /\bdisabled\b|:disabled/.test(r.sel) || r.dis || /\.more span\.arrow/.test(r.sel); // (the dialogue's blinking ▶ is measured mid-blink)

async function run(mode, q, scenes) {
  if (process.env.SCENES) scenes = scenes.filter(([n]) => process.env.SCENES.split(',').includes(n)); // (SCENES=a,b: only those)
  const { ctx, page } = await boot(q);
  for (const lang of LANGS) {
    await page.evaluate(async (lang) => { const I = await import('/js/i18n.js'); I.setLang(lang); __g.ui.relabel?.(); }, lang);
    for (const [w, h] of VPS) {
      await page.setViewportSize({ width: w, height: h }); await sleep(500);
      for (const [name, roots, open] of scenes) {
        await closeAll(page);
        try { if (open) await open(page); } catch (e) { console.log(`  .. ${mode}/${name}: ${String(e.message || e).slice(0, 200)}`); }
        await sleep(300);
        // the screenshot first: headless Chromium may draw no frame by itself, and a CSS fade-in (the cave card's) stays at
        // opacity 0 until one is drawn
        if (SHOTS) await shot(page, `${mode}_${name}_${lang}_${w}`); else await page.screenshot({ timeout: 120000 }).catch(() => {});
        const rows = await measure(page, roots);
        // disabled buttons: mark (exempt from the contrast rule)
        const dis = await page.evaluate((roots) => roots.flatMap((s) => [...document.querySelectorAll(s)].flatMap((e) => [...e.querySelectorAll('button:disabled, [aria-disabled="true"], .owned, .dim')].map((b) => b.textContent.trim().slice(0, 40)))), roots);
        for (const r of rows) { if (dis.includes(r.text)) r.dis = true; audit.push({ mode, lang, vp: `${w}x${h}`, scene: name, ...r }); }
        if (AUDIT) fs.writeFileSync(AUDIT, JSON.stringify(audit)); // (after each scene: a stopped run keeps what it measured)
        if (CHECKS && STRICT.has(name)) {
          const tag = `${mode} ${name} ${lang} ${w}x${h}`;
          if (!rows.length) { ok(`${tag}: has text to measure`, false); continue; }
          const judged = rows.filter((r) => !exempt(r) && !(name === 'map' && r.sel.includes('mapmarks')));
          const small = judged.filter((r) => r.px < 12 - 0.01);
          const low = judged.filter((r) => r.cr < (r.px >= 24 || (r.px >= 18.66 && +r.weight >= 700) ? 3 : 4.5) - 0.01);
          const clip = judged.filter((r) => r.clip || r.off);
          ok(`${tag}: no text under 12 px (min ${Math.min(...judged.map((r) => r.px))})`, !small.length, small.map((r) => [r.sel, r.text, r.px]));
          ok(`${tag}: all text at WCAG AA contrast (min ${Math.min(...judged.map((r) => r.cr))})`, !low.length, low.map((r) => [r.sel, r.text, r.cr, r.fg, r.bg]));
          ok(`${tag}: no text clipped or off the screen`, !clip.length, clip.map((r) => [r.sel, r.text, r.clip, r.off]));
        }
        if (CHECKS && name === 'tooltip') await tooltipChecks(page, `${mode} ${lang} ${w}x${h}`, lang);
      }
    }
  }
  await closeAll(page);
  await ctx.close();
}
// the tooltip: 1.2x the old sizes; inside the screen wherever the item is
async function tooltipChecks(page, tag, lang) {
  const fs0 = await page.evaluate(() => { const t = document.getElementById('itemtip'), f = (s) => { const e = t.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
    return { base: parseFloat(getComputedStyle(t).fontSize), name: f('.tt-nm'), sub: f('.tt-sub'), row: f('.tt-row .sl'), val: f('.tt-row .sv'), desc: f('.tt-desc'), foot: f('.tt-foot span') }; });
  const bad = Object.entries(fs0).filter(([k, v]) => v != null && Math.abs(v / OLD[k] - 1.2) > 0.04);
  ok(`${tag}: the tooltip's text is 1.2x the old (${Object.entries(fs0).map(([k, v]) => `${k} ${OLD[k]}->${v}`).join(', ')})`, !bad.length && fs0.base >= 16, fs0);
  // a real hover on the satchel's first and last cells, then the free placement beside an item at each edge and corner
  const box = () => page.evaluate(() => { const r = document.getElementById('itemtip').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, sh: document.getElementById('itemtip').scrollHeight, ch: document.getElementById('itemtip').clientHeight }; });
  const inside = (b) => b.l >= 0 && b.t >= 0 && b.r <= b.vw && b.b <= b.vh && b.sh <= b.ch + 1;
  for (const pick of [0, 'last']) { await hoverTip(page, 'weapons', pick); const b = await box(); ok(`${tag}: the tooltip over the satchel's ${pick === 0 ? 'first' : 'last'} cell is inside the screen, nothing cut`, inside(b), b); }
  const res = await page.evaluate(() => {
    const W = innerWidth, H = innerHeight, S = 52, out = [];
    for (const [name, x, y] of [['top-left', 0, 0], ['top', W / 2 - S / 2, 0], ['top-right', W - S, 0], ['right', W - S, H / 2], ['bottom-right', W - S, H - S], ['bottom', W / 2, H - S], ['bottom-left', 0, H - S], ['left', 0, H / 2]]) {
      const a = { left: x, top: y, right: x + S, bottom: y + S, width: S, height: S }; __g.ui.placeItemTip(a, true);
      const r = document.getElementById('itemtip').getBoundingClientRect();
      out.push({ name, in: r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, covers: r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top, r: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    }
    return out;
  });
  ok(`${tag}: placed beside an item at each edge and corner, the tooltip stays inside the screen`, res.every((x) => x.in), res.filter((x) => !x.in));
  ok(`${tag}: ... and does not cover the item`, res.filter((x) => x.covers).length === 0, res.filter((x) => x.covers));
  await page.mouse.move(5, 5);
}

const ONLY = process.env.ONLY;
if (!ONLY || ONLY === 'campaign') await run('campaign', 'play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en', CAMPAIGN);
if (!ONLY || ONLY === 'online') await run('online', 'play=1&nohow=1&nosave=1&mode=online&lvl=40&story=ch2&place=elaia&hour=11&lang=en', ONLINE);
// a phone (touch): the tooltip fits the width
if ((!ONLY || ONLY === 'campaign' || ONLY === 'phone') && CHECKS && process.env.PHONE !== '0') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/index.html?play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=he`, { timeout: 300000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await sleep(1500);
  await page.evaluate(async () => { const C = await import('/js/cheats.js'); C.enterCode(__g, 'MAX'); document.querySelector('#mounthelp [data-a=go]')?.click(); });
  await openSatchel(page, 'weapons');
  const c = await cellAt(page, 'set_');
  await page.touchscreen.tap(c.x, c.y); await until(page, () => document.getElementById('itemtip').classList.contains('on'), null, 5); await sleep(400);
  const b = await page.evaluate(() => { const t = document.getElementById('itemtip'), r = t.getBoundingClientRect(); return { on: t.classList.contains('on'), l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight, fs: parseFloat(getComputedStyle(t).fontSize) }; });
  ok('phone (390x844, touch, Hebrew): the tooltip opens on a tap, inside the screen', b.on && b.l >= 0 && b.r <= b.vw && b.t >= 0 && b.b <= b.vh, b);
  await page.screenshot(); // (a mobile page in headless Chromium draws no frames by itself: the card's fade-in stays at opacity 0 until one is drawn)
  let rows = []; for (let i = 0; i < 6 && !rows.length; i++) { rows = await measure(page, ['#itemtip']); if (!rows.length) await sleep(500); }
  ok('phone: the tooltip text is at least 12 px, AA, not clipped', rows.length && rows.every((r) => r.px >= 12 && r.cr >= 4.5 && !r.clip && !r.off), rows.filter((r) => r.px < 12 || r.cr < 4.5 || r.clip || r.off).map((r) => [r.sel, r.text, r.px, r.cr, r.clip, r.off]));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${TAG}_phone_tooltip_he.png` });
  await ctx.close();
}
await browser.close();
if (AUDIT) fs.writeFileSync(AUDIT, JSON.stringify(audit));
if (CHECKS) console.log(`READABILITY${HUD ? ' (hud ' + HUD + ')' : ''}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
