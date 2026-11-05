// SKILLS V2, package U (settings): the buffs' looks quality (js/skillsv2/settings.js).
//   unit      (node) clean() keeps only known choices; the character's choice (g.flags.sv2q) wins over the browser's; writing
//             keeps both (the browser always, the character while she plays)
//   off       switch off: the Settings window has no Buff effects box (master)
//   on        ?skillsv2=1, campaign: the defaults reach the looks (self full, party full, enemy reduced); the box sits in the
//             Display topic with three rows (on you, on your party, on enemies) of three choices; a click sets vfx.setQuality
//             at once, is kept on the character and in the browser, and shows on reopening; the arrows move a row's choice;
//             a new set of looks (a new scene) gets the choices again; a choice loaded with the character is applied
//   he, es    the words in Hebrew (campaign) and Spanish (online); the rows are laid out left to right as in English
//   PORT=12870 node tests/skillsv2_settings.mjs      (serves this folder itself on PORT; SECT=unit,off,on,he,es)
import { ROOT, serve, browserUp, openGame, ok, tally, sleep, quiet } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12870);
const ONLY = (process.env.SECT || '').split(',').filter(Boolean);
const want = (n) => !ONLY.length || ONLY.includes(n);
const section = async (name, fn) => { if (!want(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };

await section('unit', async () => {
  const S = await import('../js/skillsv2/settings.js');
  ok('unit: clean() keeps known choices, fills the rest with the defaults', JSON.stringify(S.clean({ self: 'off', party: 'loud', x: 1 })) === JSON.stringify({ self: 'off', party: 'full', enemy: 'reduced' }));
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  ok('unit: nothing stored: the defaults (as buffvfx.js)', JSON.stringify(S.readPrefs({}, store)) === JSON.stringify(S.DEFAULTS));
  let saved = 0; const g = { state: 'play', flags: {}, autosave: () => saved++ };
  S.writePrefs(g, { enemy: 'off' }, store);
  ok('unit: a choice is kept on the character (and saved) and in the browser', g.flags.sv2q?.enemy === 'off' && saved === 1 && JSON.parse(mem.get(S.KEY)).enemy === 'off', [g.flags, saved, mem.get(S.KEY)]);
  ok('unit: the character\'s choice wins over the browser\'s', S.readPrefs({ flags: { sv2q: { self: 'reduced' } } }, store).self === 'reduced' && S.readPrefs({ flags: {} }, store).enemy === 'off');
  const home = { state: 'title', flags: { x: 1 } }; S.writePrefs(home, { self: 'off' }, store);
  ok('unit: on the home screen only the browser keeps it', !home.flags.sv2q && JSON.parse(mem.get(S.KEY)).self === 'off');
  const words = Object.values(S.TXT).every((o) => o.he && o.en && o.es && o.he !== o.en);
  ok('unit: every word in he, en and es', words);
});

if (!['off', 'on', 'he', 'es'].some(want)) { const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const srv = await serve(ROOT, PORT);
const browser = await browserUp();

const openSettings = async (page) => {
  for (let i = 0; i < 5 && !(await page.$('#pause #ppane-display')); i++) { await page.keyboard.press('Escape'); await sleep(900); }
  await page.evaluate(() => document.querySelector('#pause #ptab-display')?.click()); await sleep(200);
};
const closeSettings = async (page) => { for (let i = 0; i < 3 && (await page.$('#pause')); i++) { await page.evaluate(() => document.querySelector('#pause [data-a=resume]')?.click()); await sleep(500); } };
const readBox = (page) => page.evaluate(() => {
  const box = document.querySelector('#pause .sv2q'); if (!box) return null;
  return { pane: box.closest('.ppane')?.id || null, legend: box.querySelector('legend').textContent, help: box.querySelector('.sethelp').textContent,
    rows: [...box.querySelectorAll('.sv2qrow')].map((r) => ({ aud: r.dataset.aud, label: r.querySelector('.vl').textContent, dir: getComputedStyle(r).direction,
      btns: [...r.querySelectorAll('button')].map((b) => ({ q: b.dataset.q, text: b.textContent, on: b.getAttribute('aria-checked') === 'true', x: b.getBoundingClientRect().left })) })) };
});

await section('off', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 60 });
  await quiet(page); await openSettings(page);
  const r = await page.evaluate(() => ({ pause: !!document.querySelector('#pause #ppane-display'), box: !!document.querySelector('.sv2q'), v2: !!__g.skillsV2 }));
  ok('off: the Settings window opens, with no Buff effects box (master)', r.pause && !r.box && !r.v2, r);
  ok('off: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await section('on', async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 60, q: '&skillsv2=1' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.settings && __g.skillsV2.vfx, null, { timeout: 120000 });
  const q0 = await page.evaluate(() => ({ ...__g.skillsV2.vfx.quality }));
  ok('on: the defaults reach the looks (self full, party full, enemy reduced)', q0.self === 'full' && q0.party === 'full' && q0.enemy === 'reduced', q0);
  await openSettings(page);
  const b = await readBox(page);
  ok('on: the Buff effects box sits in the Display topic', b && b.pane === 'ppane-display' && b.legend === 'Buff effects', b && { pane: b.pane, legend: b.legend });
  ok('on: three rows (on you, on your party, on enemies) of three choices (Full, Reduced, Off)', b && b.rows.map((r) => r.aud).join() === 'self,party,enemy' && b.rows.every((r) => r.btns.map((x) => x.text).join() === 'Full,Reduced,Off'), b?.rows);
  ok('on: the current choice is marked', b && b.rows.every((r) => r.btns.filter((x) => x.on).length === 1) && b.rows[2].btns.find((x) => x.on).q === 'reduced', b?.rows.map((r) => r.btns.map((x) => x.on)));
  await page.evaluate(() => { document.querySelector('#pause .sv2qrow[data-aud=enemy] button[data-q=off]').click(); document.querySelector('#pause .sv2qrow[data-aud=self] button[data-q=reduced]').click(); });
  const c = await page.evaluate(() => ({ q: { ...__g.skillsV2.vfx.quality }, flags: __g.flags?.sv2q, ls: JSON.parse(localStorage.getItem('so.sv2q') || 'null') }));
  ok('on: a click sets the looks\' quality at once (vfx.setQuality)', c.q.enemy === 'off' && c.q.self === 'reduced' && c.q.party === 'full', c.q);
  ok('on: the choice is kept on the character (g.flags.sv2q) and in the browser', c.flags?.enemy === 'off' && c.flags?.self === 'reduced' && c.ls?.enemy === 'off', c);
  // the arrows: Right on the party's chosen button moves it to Reduced
  await page.evaluate(() => document.querySelector('#pause .sv2qrow[data-aud=party] button[data-q=full]').focus());
  await page.keyboard.press('ArrowRight'); await sleep(100);
  const k = await page.evaluate(() => ({ q: __g.skillsV2.vfx.quality.party, f: document.activeElement?.dataset?.q, pause: !!document.querySelector('#pause') }));
  ok('on: the arrows move a row\'s choice (and stay in the window)', k.q === 'reduced' && k.f === 'reduced' && k.pause, k);
  await closeSettings(page); await openSettings(page);
  const b2 = await readBox(page);
  ok('on: reopened, the window shows the choices', b2 && b2.rows.map((r) => r.btns.find((x) => x.on)?.q).join() === 'reduced,reduced,off', b2?.rows.map((r) => r.btns.find((x) => x.on)?.q));
  await closeSettings(page);
  // a self look follows its quality: reduced leaves out the minor pieces
  const look = await page.evaluate(async () => {
    const A = __g.skillsV2; A.store.add('test_look', { name: { he: 'x', en: 'x', es: 'x' }, dur: 30, vis: 'orbit_orbs', skill: 'test_look' });
    A.refresh(__g.skillCore.activeBuffs()); await new Promise((r) => setTimeout(r, 900));
    return A.vfx.stats();
  });
  ok('on: a look on her wears the reduced set of pieces', look.meshes > look.visible && look.visible > 0, look);
  // a new set of looks (a new scene) gets the choices again; a choice loaded with the character is applied
  const re = await page.evaluate(async () => {
    const A = __g.skillsV2, { createBuffVfx } = await import('/js/skillsv2/buffvfx.js');
    const tick = () => { for (const u of [...__g.updaters]) u.fn(.6); }; // (a headless page draws few frames: the game's updaters, stepped by hand)
    A.vfx.dispose(); A.vfx = createBuffVfx(__g.scene);
    tick(); const a = { ...A.vfx.quality };
    __g.flags.sv2q = { self: 'off', party: 'off', enemy: 'full' };
    tick(); const b = { ...A.vfx.quality };
    return { a, b };
  });
  ok('on: a new set of looks gets the choices again', re.a.self === 'reduced' && re.a.enemy === 'off', re.a);
  ok('on: a choice loaded with the character is applied', re.b.self === 'off' && re.b.party === 'off' && re.b.enemy === 'full', re.b);
  ok('on: no page errors', !errors.length, errors.slice(0, 2));
  await ctx.close();
});

for (const [lang, mode, legend] of [['he', 'campaign', 'אפקטים של חיזוקים'], ['es', 'online', 'Efectos de mejoras']]) await section(lang, async () => {
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 60, lang, q: '&skillsv2=1' });
  await quiet(page);
  await page.waitForFunction(() => window.__g?.skillsV2?.settings, null, { timeout: 120000 });
  await openSettings(page);
  const b = await readBox(page);
  ok(`${lang}: the box speaks the language`, b && b.legend === legend && b.rows.every((r) => r.label && r.btns.every((x) => x.text)), b && { legend: b.legend, rows: b.rows.map((r) => [r.label, r.btns.map((x) => x.text)]) });
  ok(`${lang}: the rows are laid out left to right (Full, Reduced, Off) as in English`, b && b.rows.every((r) => r.dir === 'ltr' && r.btns.map((x) => x.q).join() === 'full,reduced,off' && r.btns[0].x < r.btns[1].x && r.btns[1].x < r.btns[2].x), b?.rows.map((r) => [r.dir, r.btns.map((x) => Math.round(x.x))]));
  ok(`${lang}: no page errors`, !errors.length, errors.slice(0, 2));
  await ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
