// Roy 10.11: right-click-to-move is RETIRED (js/clickmove.js MOUSE_MOVE_RETIRED). Even with an old stored pref
// controlMode 'mouse' (prefs.js saved it with any other setting since v40) and ?mouse=1, WASD walks, the right button
// guards and the left button attacks, as before round 40.   PORT=9771 node tests/nomouse67.mjs
import { serve, browserUp, openGame, ok, tally, sleep, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9771);
const srv = await serve(ROOT, PORT);
const browser = await browserUp();
for (const mode of ['campaign', 'online']) {
  const ctx0 = await browser.newContext();
  const { page, ctx, errors } = await openGame(browser, PORT, { mode, lvl: 20, q: '&mouse=1&god=1&hour=11&rain=0', w: 960, h: 540, label: mode });
  // the old stored choice, as v40/v41 saved it
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('so_prefs') || '{}'); s.controlMode = 'mouse'; localStorage.setItem('so_prefs', JSON.stringify(s)); });
  await page.reload(); await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 }); await sleep(2500);
  const st = await page.evaluate(async () => { const PF = await import('/js/prefs.js'); const IN = await import('/js/input.js'); const KY = await import('/js/keys.js');
    return { on: !!__g.clickMove?.on, pref: PF.pref('controlMode'), keyMove: IN.input.keyMove, m2: KY.keys.actionOf('Mouse2'), m0: KY.keys.actionOf('Mouse0'), row: !!document.querySelector('.mvslot button') }; });
  ok(`[${mode}] click-to-move is off despite stored 'mouse' and ?mouse=1`, st.on === false && st.pref === 'wasd' && st.keyMove !== false, st);
  ok(`[${mode}] right button = Guard, left button = attack`, st.m2 === 'block' && st.m0 === 'attack', st);
  const c = await page.evaluate(() => { const r = document.getElementById('view').getBoundingClientRect(); return { x: r.left + r.width * .7, y: r.top + r.height * .45 }; });
  const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await page.mouse.move(c.x, c.y); await page.mouse.down({ button: 'right' }); await sleep(250);
  const held = await page.evaluate(async () => (await import('/js/input.js')).input.blockHeld);
  await page.mouse.up({ button: 'right' }); await sleep(900);
  const p1 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z, blk: false }));
  ok(`[${mode}] a right-click raises the guard and does not walk her`, held === true && Math.hypot(p1.x - p0.x, p1.z - p0.z) < .3, { held, p0, p1 });
  await page.keyboard.down('KeyW'); await sleep(3500); await page.keyboard.up('KeyW');
  const p2 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  ok(`[${mode}] W walks her`, Math.hypot(p2.x - p1.x, p2.z - p1.z) > .3, { p1, p2 });
  ok(`[${mode}] no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close(); await ctx0.close();
}
await browser.close(); srv.close();
const { pass, fail } = tally(); console.log(`NOMOUSE67: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
