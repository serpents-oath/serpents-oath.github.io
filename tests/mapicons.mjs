// mapicons (Roy 06.11: "the hover over the icons in a town, the ones you look at through the map; and arrange the icons
// in general better, right now it's very crowded on the map"), the real game in headless Chromium, in Elaia's square:
//   1. the world map's hover label (#maptip): a quest to take reads "Quest: <its title>", the town's waystone
//      "Waystone: Elaia", a town's trades "Weaponsmith" and "Priest: skills" (zoomed in), in English and in Hebrew; the
//      controller's / keys' focus on an icon shows the same label; the minimap's pins wear it too
//   2. declutter: at the zoom the map opens at, at a middle zoom and zoomed in, no two icons drawn on one another (two
//      places excepted: they never move); the town's trades fold into its sign until zoomed in ("+N", listed in its label);
//      a pin that stepped aside has its thin line back to its true spot; the icons are smaller far out than up close; a click
//      on the "+N" zooms in
//   3. campaign (en, he) and the online dev start (?mode=online&play=1, en); no page errors
//   PORT=10930 node tests/mapicons.mjs      (serves this folder itself on PORT)
//   MISHOTS=<dir> screenshots (default none)
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10930);
const MISHOTS = process.env.MISHOTS || '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
async function snap(page, name) {
  if (!MISHOTS) return;
  try { await mkdir(MISHOTS, { recursive: true }); await page.screenshot({ path: path.join(MISHOTS, name) }); } catch (e) { console.log('      (no shot', name, String(e.message || e).slice(0, 100) + ')'); }
}
const WORDS = {
  en: { quest: 'Quest: ', waystone: 'Waystone: ', smith: 'Weaponsmith', priest: 'Priest: skills', more: 'Also here: ' },
  he: { quest: 'משימה: ', waystone: 'אבן דרך: ', smith: 'נשקייה', priest: 'כוהן: כישורים', more: 'גם כאן: ' },
};

// what the map draws now: the visible icons' boxes, and the pairs drawn on one another (two places excepted)
const layout = (page) => page.evaluate(() => {
  const v = document.querySelector('.mapview'), vr = v.getBoundingClientRect();
  const PL = ['t-city', 't-town', 't-village', 't-home', 't-landmark'], place = (k) => PL.includes(k) || /^t-hall_/.test(k);
  const box = [...document.querySelectorAll('.mapmarks .mk:not(.t-player)')].filter((e) => e.offsetParent && !e.classList.contains('fold')).map((e) => {
    const r = e.querySelector(':scope > .pi').getBoundingClientRect();
    return { k: [...e.classList].find((c) => c.startsWith('t-')), id: e._m?.id, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }).filter((b) => b.x > vr.left && b.y > vr.top && b.x < vr.right && b.y < vr.bottom);
  const over = []; box.forEach((a, i) => box.slice(i + 1).forEach((b) => { if (!(place(a.k) && place(b.k)) && Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 3 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 3) over.push([a.k, a.id, b.k, b.id]); }));
  const cave = box.find((b) => b.k === 't-cave');
  return { n: box.length, over, near: v.classList.contains('near'), far: v.classList.contains('far'), folded: document.querySelectorAll('.mapmarks .mk.fold').length, leads: document.querySelectorAll('.mapleads line').length, caveW: cave ? Math.round(cave.w) : null, mks: getComputedStyle(v).getPropertyValue('--mks').trim() };
});
// hover an icon by the mouse (its sprite's middle) and read the label
async function hover(page, sel) {
  const at = await page.evaluate((sel) => {
    const vr = document.querySelector('.mapview').getBoundingClientRect(), mid = (e) => { const r = e.querySelector(':scope > .pi').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const e = [...document.querySelectorAll(sel)].find((x) => { if (!x.offsetParent) return false; const p = mid(x); return p.x > vr.left + 30 && p.y > vr.top + 30 && p.x < vr.right - 30 && p.y < vr.bottom - 30; });
    return e ? mid(e) : null;
  }, sel);
  if (!at) return null;
  await page.mouse.move(at.x + 40, at.y + 60); await page.mouse.move(at.x, at.y, { steps: 3 }); await sleep(150);
  return page.evaluate(() => __g.ui.mapTip());
}
const zoomTo = (page, want) => page.evaluate(async (want) => {
  const v = document.querySelector('.mapview'); let still = 0;
  const cls = () => (v.classList.contains('near') ? 'near' : v.classList.contains('far') ? 'far' : 'mid');
  for (let i = 0; i < 60 && still < 3; i++) {
    const c = cls(); if (c === want) { still++; await new Promise((r) => setTimeout(r, 200)); continue; }
    still = 0; const order = ['far', 'mid', 'near'];
    document.querySelector(order.indexOf(c) < order.indexOf(want) ? '.maptools .zin' : '.maptools .zout')?.click();
    await new Promise((r) => setTimeout(r, 250));
  }
  document.querySelector('.maptools .ctr')?.click(); await new Promise((r) => setTimeout(r, 500));
  return cls();
}, want);

for (const [mode, lang] of [['campaign', 'en'], ['campaign', 'he'], ['online', 'en']]) {
  const W = WORDS[lang], tag = `${mode}/${lang}`;
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 3, lang, label: tag });
  await quiet(page);
  await page.waitForFunction(() => [...__g.villagers.values()].filter((v) => v.place === 'elaia').length > 12, null, { timeout: 180000 }).catch(() => console.log('      (few townsfolk in Elaia)'));
  await page.evaluate(async () => { const { townSpot } = await import('/js/cheats.js'); const s = townSpot(__g, __g.player.pos.x, __g.player.pos.z); if (s) await __g.teleport(s.x, s.z - 6); });
  await sleep(800); await frames(page, 10);
  // ---- the minimap's label
  const mmt = await page.evaluate(() => {
    const { pins } = __g.ui.minimapPins(), r = __g.ui.minimapCanvas.getBoundingClientRect(), k = r.width / __g.ui.minimapCanvas.width;
    const p = pins.find((q) => q.kind === 'waystone') || pins[0]; if (!p) return { none: true };
    return { kind: p.kind, tip: __g.ui.minimapTipAt(r.left + p.x * k, r.top + p.y * k) };
  });
  ok(`${tag}: the minimap's pins wear the map's label (${mmt.kind})`, !!mmt.tip?.head && (mmt.kind !== 'waystone' || mmt.tip.head.startsWith(W.waystone)), mmt);
  // ---- the world map as it opens
  await page.evaluate(async () => { __g.map.open({}); await new Promise((r) => setTimeout(r, 2500)); });
  await zoomTo(page, 'mid');
  const L0 = await layout(page);
  ok(`${tag}: the map as it opens: no two icons on one another`, L0.n > 5 && L0.over.length === 0, L0);
  ok(`${tag}: not zoomed in, the town's trades fold into its sign (the icons are fewer)`, L0.folded >= 4 && !L0.near, { folded: L0.folded });
  const town = await page.evaluate(() => { const e = [...document.querySelectorAll('.mapmarks .mk.place')].find((x) => x._m?.id === 'elaia' && x.querySelector('.cnt:not(.hidden)')) || [...document.querySelectorAll('.mapmarks .mk.place')].find((x) => x._m?.id === 'athenai'); if (!e) return null; e.dataset.mitest = '1'; return { id: e._m.id, cnt: e.querySelector('.cnt:not(.hidden)')?.textContent || '' }; });
  ok(`${tag}: the town's sign wears "+N" for what is folded into it`, !!town && /^\+\d+$/.test(town.cnt), town);
  const tTown = town ? await hover(page, '.mapmarks .mk[data-mitest]') : null;
  ok(`${tag}: hovering the town's sign: its name, and what is folded in ("${W.more}...")`, !!tTown?.head && tTown.more.startsWith(W.more), tTown);
  const tQ = await hover(page, '.mapmarks .mk.t-qoffer:not(.fold)');
  const qTitle = await page.evaluate(() => { const e = document.querySelector('.mapmarks .mk.t-qoffer:not(.fold)'); return e ? String(e._m?.name || '') : null; });
  ok(`${tag}: hovering a quest to take: "${W.quest}<its title>"`, qTitle == null ? true : !!tQ && tQ.head === (qTitle.startsWith(W.quest) ? qTitle : W.quest + qTitle) && !tQ.head.startsWith(W.quest + W.quest), { tQ, qTitle });
  const tW = await hover(page, '.mapmarks .mk.t-waystone:not(.fold)');
  ok(`${tag}: hovering a waystone: "${W.waystone}<its name>"`, !!tW && tW.head.startsWith(W.waystone), tW);
  await page.mouse.move(5, 5); await sleep(150);
  ok(`${tag}: the label goes away with the mouse`, (await page.evaluate(() => __g.ui.mapTip())) == null);
  // the controller / keys: the focus on an icon shows its label
  const tF = await page.evaluate(async () => { const e = document.querySelector('.mapmarks .mk.t-waystone:not(.fold)'); e?.focus(); await new Promise((r) => setTimeout(r, 80)); const r = __g.ui.mapTip(); e?.blur(); return r; });
  ok(`${tag}: the focus on an icon (keys, controller) shows its label too`, !!tF && tF.head === tW?.head, tF);
  await snap(page, `${mode}-${lang}-open.png`);
  // ---- zoomed in: the trades in their row, every one labelled; still none on another
  const zN = await zoomTo(page, 'near');
  const L1 = await layout(page);
  ok(`${tag}: zoomed in on Elaia: no two icons on one another (the trades counted)`, zN === 'near' && L1.n > 5 && L1.over.length === 0, L1);
  ok(`${tag}: icons grow as she zooms in (a cave ${L0.caveW} px -> ${L1.caveW} px)`, L0.caveW != null && L1.caveW != null ? L1.caveW > L0.caveW : +L1.mks > +L0.mks, { far: L0.mks, near: L1.mks });
  const tS = await hover(page, '.mapmarks .mk.t-weaponsmith');
  ok(`${tag}: hovering a town's weaponsmith: "${W.smith}"`, !!tS && tS.head === W.smith, tS);
  const tP = await hover(page, '.mapmarks .mk.t-priest');
  ok(`${tag}: hovering a town's priest: "${W.priest}"`, !!tP && tP.head === W.priest, tP);
  await page.mouse.move(5, 5);
  await snap(page, `${mode}-${lang}-near.png`);
  // a pin that stepped aside has its line; a click on a "+N" zooms in
  const any = await page.evaluate(async () => {
    const v = document.querySelector('.maptools .zout'); for (let i = 0; i < 6; i++) { v.click(); await new Promise((r) => setTimeout(r, 200)); }
    await new Promise((r) => setTimeout(r, 300));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // (the view is drawn on a frame: under load one can take longer than the waits above)
    const moved = [...document.querySelectorAll('.mapmarks .mk')].filter((e) => e.offsetParent && e._tx != null && Math.hypot(e._x - e._tx, e._y - e._ty) > 1).length;
    const leads = document.querySelectorAll('.mapleads line').length;
    const sc = () => +(/scale\(([\d.]+)\)/.exec(document.querySelector('.mapworld').style.transform)?.[1] || 0);
    const c = [...document.querySelectorAll('.mapmarks .mk .cnt:not(.hidden)')].find((x) => x.offsetParent); const s0 = sc();
    c?.click(); for (let i = 0; i < 20 && sc() === s0; i++) await new Promise((r) => setTimeout(r, 150)); // (the view is redrawn on the next frame)
    return { moved, leads, cnt: !!c, s0, s1: sc() };
  });
  ok(`${tag}: every pin that stepped aside has its thin line back to its spot`, any.moved === any.leads, any);
  ok(`${tag}: a click on a "+N" zooms in`, any.cnt && any.s1 > any.s0, any);
  const L2 = await layout(page);
  ok(`${tag}: after that zoom: no two icons on one another`, L2.over.length === 0, L2);
  await page.evaluate(() => __g.ui.closeMap());
  ok(`${tag}: no page errors`, errors.length === 0, errors[0]?.slice(0, 200) || '');
  await ctx.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally();
console.log(`MAPICONS: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
