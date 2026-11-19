// map_icons (Roy 08.11: "icons on the map share an icon with the Hall of Wizard; fix the Hall of Wizard"; and "the Den of
// Autolycus on the map from the start"), the real game online in headless Chromium, a fresh character:
//   1. every marker kind of the map (MK_ICON in js/ui.js) is listed with its glyph; the four halls and Chiron each have a glyph
//      (and so a picture) that no other marker kind uses, and that differs from every other kind's picture
//   2. the Den's hall marker is on the world map and in the minimap's marker list from the start (a fresh character)
//      (a plain village until Chiron's first talk, Roy 13.11; the four halls as halls after it)
//   PORT=9710 node tests/map_icons.mjs
//   MAPSHEET=<file.png> saves a sheet of every marker glyph (the halls and Chiron outlined)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9710);
const SHEET = process.env.MAPSHEET || '';
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const OWN = ['hall_warrior', 'hall_archer', 'hall_rogue', 'hall_mage', 'chiron'];
// the kind -> sprite table, read from the source the game runs
const src = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
const body = src.match(/const MK_ICON = \{([\s\S]*?)\n\};/)[1].replace(/\/\/.*$/gm, '');
const MK = Object.fromEntries([...body.matchAll(/(\w+):\s*'([\w-]+)'/g)].map((m) => [m[1], m[2]]));
console.log('      marker kinds:', Object.entries(MK).map(([k, v]) => k + '=' + v).join(' '));
ok('1.0: the table is read', Object.keys(MK).length > 25 && MK.hall_mage, Object.keys(MK).length);

const { page, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 1, label: 'icons' });
await quiet(page);
await page.evaluate(async () => { __g.map.open({}); await new Promise((r) => setTimeout(r, 2500)); });
const R = await page.evaluate(async (MK) => {
  const cs = getComputedStyle(document.documentElement), url = (n) => cs.getPropertyValue('--pi-' + n).trim();
  const px = {};
  for (const n of new Set(Object.values(MK))) px[n] = url(n);
  const mk = __g.map.markers();
  const dom = [...document.querySelectorAll('.mapmarks .mk')].map((e) => [...e.classList].find((c) => c.startsWith('t-'))).filter(Boolean);
  const den = mk.find((m) => m.id === 'den');
  return { px, kinds: [...new Set(mk.map((m) => m.kind))], den: den && { kind: den.kind, name: den.name }, ids: mk.filter((m) => /^(marathon|grove|hecate|den|chiron)/.test(m.id)).map((m) => m.id + ':' + m.kind), domDen: dom.filter((k) => k === 't-hall_rogue').length, mini: !!document.querySelector('#minimap') };
}, MK);
const hasPix = Object.values(R.px).every((u) => u && u.length > 30);
ok('1.1: every glyph has a picture', hasPix, Object.entries(R.px).filter(([, u]) => !u || u.length <= 30).map(([n]) => n));
for (const k of OWN) {
  const others = Object.keys(MK).filter((o) => o !== k && !OWN.includes(o));
  ok(`1.2: ${k} (${MK[k]}) shares no glyph name with any other marker kind`, !others.some((o) => MK[o] === MK[k]) && OWN.filter((o) => o !== k).every((o) => MK[o] !== MK[k]), others.filter((o) => MK[o] === MK[k]));
  ok(`1.3: ${k} picture differs from every other kind's`, Object.keys(MK).every((o) => o === k || R.px[MK[o]] !== R.px[MK[k]]));
}
// (Roy 13.11, gm157: the halls show as halls only from Chiron's first talk until the first oath (and again for the second);
// before that they are plain villages under their own names, so a fresh character's Den is a village marker)
ok('2.1: the Den is a marker of the world map for a fresh character (a plain village until Chiron\'s first talk, Roy 13.11)', R.den && R.den.kind === 'village', R.den);
const R2 = await page.evaluate(async () => { (__g.flags.jp ||= {}).hallsMarked = 1; const JP = __g.jobPlaces; for (let i = 0; i < 360 && Object.values(JP.HALLS).some((h) => !h.place.beacon); i++) await new Promise((r) => setTimeout(r, 250)); const mk = __g.map.markers(); const r = mk.filter((m) => /^(marathon|grove|hecate|den|chiron)/.test(m.id)).map((m) => m.id + ':' + m.kind + (m.hall ? ':hall_' + m.hall : '') + (m.beacon ? ':beacon' : '')); delete __g.flags.jp.hallsMarked; return r; });
ok('2.2: after Chiron\'s first talk the four halls are plain village markers with their small hall mark, no beacon (Roy 19.11)', ['marathon', 'grove', 'hecate', 'den'].every((i) => R2.some((x) => x.startsWith(i + ':village:hall_') && !x.includes('beacon'))), R2);
if (SHEET) {
  await page.evaluate(async ({ MK, OWN }) => {
    const cs = getComputedStyle(document.documentElement);
    document.querySelector('.mapview')?.closest('div[class*=map]');
    const w = document.createElement('div');
    w.id = 'sheet'; w.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#241a2c;color:#f4ead0;font:13px monospace;padding:14px;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start';
    for (const [k, n] of Object.entries(MK)) {
      const u = cs.getPropertyValue('--pi-' + n).trim(), img = new Image(); img.src = u.slice(4, -1).replace(/^"|"$/g, ''); await img.decode().catch(() => {});
      const c = document.createElement('div'), own = OWN.includes(k);
      c.style.cssText = `width:132px;text-align:center;padding:8px 2px;border:2px solid ${own ? '#ffd04a' : '#4a3a58'};background:#33263d`;
      img.style.cssText = `width:${(img.naturalWidth || 12) * 4}px;height:${(img.naturalHeight || 12) * 4}px;image-rendering:pixelated;display:block;margin:0 auto 6px`;
      c.innerHTML = `<div>${k}</div><div style="color:#a9d0ff">${n}</div>`; c.prepend(img);
      w.appendChild(c);
    }
    document.body.appendChild(w);
  }, { MK, OWN });
  await sleep(300);
  await page.screenshot({ path: SHEET });
  console.log('      sheet', SHEET);
}
ok('no page errors', errors.length === 0, errors.slice(0, 2));
await browser.close(); srv.close?.();
const t = tally(); console.log(`\n${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
