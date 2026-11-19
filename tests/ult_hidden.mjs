// ulthide (Roy 19.11: "until there is a ULT skill there is no point showing it on the HUD; F can stay reserved for the ULT,
// but it must be possible to change it"), in the real game in headless Chromium (js/main.js barSlots / hasUlt, js/ui.js setSkills):
//   1. campaign, a new hero (no ultimate): the bar has no ULT square, the plate closes up (5 squares counted, narrower than
//      with the ULT), F is still the ULT's key (keys.js), a press of F does nothing and throws nothing
//   2. the ULT's key moves in the keys window like any other (click F, click a free key) while there is no ULT; the bar
//      still has no ULT square
//   3. the ultimate learnt mid-session (Hero.learn, no reload, no forced sync): the gold square appears last on the bar
//      with the key it was given; the key moved back to F in the keys window shows F
//   4. the ultimate taken away again: the square goes
//   5. online (dev start): the same, hidden with no ultimate on place 3 and back when one is set
//   6. touch (?touch=1): the arc's fourth button is hidden until she has an ultimate
//   PORT=12940 node tests/ult_hidden.mjs        (serves this folder itself on PORT)
//   USECT=campaign,online,touch   only those sections
import { ROOT, serve, browserUp, openGame, ok, tally, sleep } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 12940);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
const frames = (page, n = 3) => page.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const settle = (page) => sleep(700).then(() => frames(page)); // (the bar's layout is read again at most every 500 ms)
const quietWorld = (page) => page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies || []) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0; g.godmode = true; });
// the bar as the player sees it
const look = (page) => page.evaluate(() => {
  const H = __g.hero, row = document.querySelector('#skillbar .skslots'), dock = document.querySelector('.dock');
  const sl = [...row.children].filter((e) => e.getBoundingClientRect().width > 0);
  const u = sl.find((e) => e.classList.contains('ult')), tb = document.querySelector('#touch .tb.s4');
  return { ult: H.ult, place3: H.slots[3], bar: sl.map((e) => +e.dataset.i), ultShown: !!u, ultKey: u?.querySelector('.key')?.textContent ?? null, ultEmpty: u?.classList.contains('empty') ?? null,
    skn: getComputedStyle(dock).getPropertyValue('--skn').trim(), dockW: Math.round(dock.getBoundingClientRect().width), barShown: document.getElementById('skillbar').getBoundingClientRect().width > 0,
    arc: tb ? tb.getBoundingClientRect().width > 0 : null, arc3: !!document.querySelector('#touch .tb.s3')?.getBoundingClientRect().width };
});
const keyOfUlt = (page) => page.evaluate(async () => (await import('./js/keys.js')).keys.keyOf('skill3'));
const slow = (o) => { o.page.setDefaultTimeout(120000); return o; };
const ONLY = (process.env.USECT || '').split(',').filter(Boolean);
const section = async (name, fn) => { if (ONLY.length && !ONLY.includes(name)) return; try { await fn(); } catch (e) { ok(`${name}: ran to the end`, false, String(e.stack || e).slice(0, 600)); } };
// the keys window: lift what is on `from`, put it on `to`
const rebind = async (page, from, to) => {
  await page.evaluate(() => __g.openKeys());
  await page.click(`#keybinds .kc[data-code="${from}"]`); await page.click(`#keybinds .kc[data-code="${to}"]`);
  const hint = await page.evaluate(() => document.querySelector('#keybinds .kbhint').textContent);
  await page.click('#keybinds .done'); await settle(page);
  return hint;
};

// ============================================================== campaign: a new hero, the keys window, the ultimate learnt
await section('campaign', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'campaign', lvl: '', label: 'campaign' }));
  await quietWorld(page); await settle(page);
  const A = await look(page);
  ok('a new hero has no ultimate', A.ult === null && A.place3 == null, JSON.stringify(A));
  ok('no ULT square on the bar: the five regular places only', !A.ultShown && A.bar.join() === '0,1,2,4,5', JSON.stringify(A));
  ok('the plate counts five squares (hudopts.css --skn)', A.skn === '5', JSON.stringify(A));
  ok('F is still the ULT\'s key', (await keyOfUlt(page)) === 'KeyF');
  const before = await page.evaluate(() => { const H = __g.hero; return JSON.stringify([H.mp, H.cds, H.skills, H.slots]); });
  await page.keyboard.press('KeyF'); await frames(page, 6);
  ok('a press of F with no ultimate does nothing', before === await page.evaluate(() => { const H = __g.hero; return JSON.stringify([H.mp, H.cds, H.skills, H.slots]); }) && !errors.length, errors.join(' | ').slice(0, 300));
  // the key moved while there is no ULT
  const free = await page.evaluate(async () => { const { keys } = await import('./js/keys.js'); return ['KeyV', 'KeyN', 'KeyH', 'KeyY', 'KeyJ'].find((c) => !keys.actionOf(c)); });
  const hint = await rebind(page, 'KeyF', free);
  const B = await look(page);
  ok(`the keys window moves the ULT from F to ${free} with no ultimate yet`, (await keyOfUlt(page)) === free && /Ultimate|ULT|is on/i.test(hint), hint);
  ok('still no ULT square', !B.ultShown && B.bar.join() === '0,1,2,4,5' && B.dockW === A.dockW, JSON.stringify(B));
  // the ultimate, learnt mid-session
  await page.evaluate(() => { const H = __g.hero; H.learn('oath'); H.mp = H.maxMp = 999; });
  await settle(page);
  const C = await look(page), label = free.replace(/^Key/, '');
  ok('the ultimate learnt: the gold square appears, last on the bar, no reload', C.ult === 'oath' && C.ultShown && C.ultEmpty === false && C.bar.join() === '0,1,2,4,5,3', JSON.stringify(C));
  ok(`it shows the key it was given (${label})`, C.ultKey === label, JSON.stringify(C));
  ok('the plate counts six squares and is wider', C.skn === '6' && C.dockW > A.dockW + 40, JSON.stringify([A.dockW, C.dockW, C.skn]));
  const map = await page.evaluate(async (c) => { const { keys } = await import('./js/keys.js'); return [keys.actionOf('KeyF') || null, keys.actionOf(c)]; }, free);
  ok(`F no longer holds the ULT, ${label} does (keys.js table)`, map[0] !== 'skill3' && map[1] === 'skill3', JSON.stringify(map));
  await rebind(page, free, 'KeyF');
  const D = await look(page);
  ok('moved back to F in the keys window: the square shows F', (await keyOfUlt(page)) === 'KeyF' && D.ultShown && D.ultKey === 'F', JSON.stringify(D));
  // taken away again
  await page.evaluate(() => { const H = __g.hero; H.skills = H.skills.filter((s) => s !== 'oath'); H.ult = null; H.slots[3] = null; });
  await settle(page);
  const E = await look(page);
  ok('the ultimate gone: the square goes, the plate closes up again', !E.ultShown && E.bar.join() === '0,1,2,4,5' && E.dockW === A.dockW && E.skn === '5', JSON.stringify(E));
  ok('no page errors (campaign)', !errors.length, errors.join(' | ').slice(0, 400));
  await ctx.close();
});

// ============================================================== online (dev start): the same rule
await section('online', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'online', lvl: 1, label: 'online' }));
  await quietWorld(page); await settle(page);
  const A = await look(page);
  ok('online: the dev hero\'s ultimate shows on the bar as before', !!A.place3 && A.ultShown && A.bar.at(-1) === 3, JSON.stringify(A));
  const id = A.place3;
  await page.evaluate(() => { const H = __g.hero; H.ult = null; H.slots[3] = null; });
  await settle(page);
  const B = await look(page);
  ok('online: no ultimate on place 3, no ULT square', !B.ultShown && !B.bar.includes(3) && B.dockW < A.dockW - 40, JSON.stringify(B));
  await page.keyboard.press('KeyF'); await frames(page, 6);
  await page.evaluate((id) => __g.hero.setUlt(id), id);
  await settle(page);
  const C = await look(page);
  ok('online: the ultimate set again, the square is back', C.ultShown && C.bar.at(-1) === 3 && C.dockW === A.dockW && C.ultKey === 'F', JSON.stringify(C));
  ok('no page errors (online)', !errors.length, errors.join(' | ').slice(0, 400));
  await ctx.close();
});

// ============================================================== touch: the arc's fourth button
await section('touch', async () => {
  const { page, ctx, errors } = slow(await openGame(browser, PORT, { mode: 'campaign', lvl: '', label: 'touch', q: '&touch=1', w: 900, h: 420 }));
  await quietWorld(page); await settle(page);
  const A = await look(page);
  ok('touch: no ultimate, the arc has its three skill buttons and no fourth', A.arc === false && A.arc3 && !A.barShown, JSON.stringify(A));
  await page.evaluate(() => __g.hero.learn('oath'));
  await settle(page);
  const B = await look(page);
  ok('touch: the ultimate learnt, the fourth button shows', B.arc === true && B.ult === 'oath', JSON.stringify(B));
  ok('no page errors (touch)', !errors.length, errors.join(' | ').slice(0, 400));
  await ctx.close();
});

await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
