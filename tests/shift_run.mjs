// Shift-run (small-fixes): holding Shift runs, letting go of Shift while still walking stops the run. Real game in headless
// Chromium with real key events (input.js), campaign and online (online: no run on foot since Roy 09.11, so steps 1 and 3 check
// there that Shift / a latched toggle do NOT run her):
//   1. W held, Shift pressed: she runs (player.sprinting, run animation, faster)
//   2. Shift released with W still held: she walks again at once (no run animation, walk speed)
//   3. a run that a gamepad / touch run toggle had latched (input.sprintHeld) also ends when Shift is released
//   4. the gamepad's own run is still a toggle (L3 flips input.sprintHeld; it stays on with no key held)
//   5. losing the window's focus while Shift is down drops the run
//   PORT=9794 node tests/shift_run.mjs
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';
// wait for the game's own clock (a slow machine draws a frame a second): `n` game seconds
const sleep = (n) => globalThis.__page.evaluate((n) => new Promise((r) => { const g = __g, t0 = g.time; const f = () => (g.time - t0 >= n ? r() : setTimeout(f, 30)); f(); }), n / 1000 * 1);

const PORT = +(process.env.PORT || 9794);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
    await quiet(page); globalThis.__page = page;
    await page.evaluate(() => { const g = __g; g.player.st = g.player.stMax = 1e6; g.inCombat = () => false; g.godmode = true; });
    const state = () => page.evaluate(() => { const p = __g.player; return { sprinting: p.sprinting, run: !!p.anim.run, moving: !!p.anim.moving }; });
    await page.mouse.move(400, 300); await page.locator('body').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await page.keyboard.down('w'); await sleep(500);
    const walk = await state();
    await page.keyboard.down('Shift'); await sleep(500);
    const run = await state();
    await page.keyboard.up('Shift'); await sleep(500);
    const after = await state();
    // a toggle left on by the pad / touch, then Shift down and up
    await page.evaluate(async () => { (await import('/js/input.js')).input.sprintHeld = true; }); await sleep(300);
    const latched = await state();
    await page.keyboard.down('Shift'); await sleep(200); await page.keyboard.up('Shift'); await sleep(400);
    const afterLatch = await state();
    await page.keyboard.up('w');
    // the pad's own toggle
    const pad = await page.evaluate(async () => { const { input } = await import('/js/input.js'); input.sprintHeld = false; const a = input.sprintHeld; input.sprintHeld = !input.sprintHeld; return { a, b: input.sprintHeld, keys: input.keys.size }; });
    // blur while Shift is down
    await page.keyboard.down('w'); await page.keyboard.down('Shift'); await sleep(300);
    await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(400);
    const blurred = await state(); await page.keyboard.up('Shift'); await page.keyboard.up('w');
    const L = mode + ': ';
    ok(L + 'walking with W only: no run', walk.moving && !walk.sprinting && !walk.run, walk);
    // ONLINE there is no run on foot (CHANGE_LEDGER "Speed", Roy 09.11 combat57: `CAN_SPRINT` false online: Shift and a latched
    // pad / touch sprint do nothing there). The campaign keeps its Shift sprint.
    const online = mode === 'online';
    if (online) ok(L + 'Shift down: no run on foot online (Roy 09.11)', run.moving && !run.sprinting && !run.run, run);
    else ok(L + 'Shift down: she runs', run.sprinting && run.run, run);
    ok(L + 'Shift released while W is held: running stops at once', after.moving && !after.sprinting && !after.run, after);
    if (online) ok(L + 'a latched pad / touch toggle does not run her online (Roy 09.11)', latched.moving && !latched.sprinting && !latched.run, latched);
    else ok(L + 'a pad / touch toggle latched on runs on its own', latched.sprinting, latched);
    ok(L + 'Shift pressed and released ends a latched run too', afterLatch.moving && !afterLatch.sprinting && !afterLatch.run, afterLatch);
    ok(L + 'the pad run is still a toggle (input.sprintHeld flips, no key needed)', pad.a === false && pad.b === true && pad.keys === 0, pad);
    ok(L + 'a lost focus drops a Shift run', !blurred.sprinting, blurred);
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`SHIFT RUN: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
