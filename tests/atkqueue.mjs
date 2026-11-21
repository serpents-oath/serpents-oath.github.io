// atkqueue (Roy 19.11: "if I click fast 3 times it does 3 attacks even though I clicked too fast. It can reach 5-6 extra attacks. It
// feels like terrible lag. The character must attack once per the fixed time of the attack motion, and as long as I keep clicking and
// the next attack has not started yet, the next attack simply will not happen"). A press of the attack button while a blow is in
// progress is DROPPED, never kept for later (entities.js Player.update; attackfeel.js ATK_QUEUE): a blow starts only from a press
// that arrives once the next blow may start, or from the button still held where holding repeats (online).
// Checks, campaign and online dev start, per weapon (campaign: sword, maul, spear, daggers; online: daggers and the jobs' dagger /
// wand / bow), with a
// held clock (every game frame is 1/60 s, or 1/20 s = the loop's longest step for the slow-frame runs):
//   burst     6 real left-button clicks on the canvas within 300 ms, then nothing for 4 s: 1 blow, 0 after the clicking stopped
//   stream    20 clicks over 2 s, then nothing: every blow starts in the frame of a click (none from a kept press), 0 after the stop,
//             never two starts closer than the style's own gap between blows
//   key       the same burst on the attack key (J)
//   slow      long frames (1/20 s, 4 clicks landing inside each frame, 6 frames), then nothing: 0 blows after the stop
//   held      (online, where a held press repeats) motion221 (Roy 21.11: "holding the mouse button must not keep attacking
//             forever"): the MOUSE button held 2 s strikes once; the attack KEY held 2 s keeps striking (as before) and stops
//             with the release
//   rhythm    a click after the blow is over starts the next one in the first frame (clicks are not swallowed)
//   errors    no page errors
//   PORT=9790 node tests/atkqueue.mjs [campaign|online]     MEASURE=1 prints the numbers only (the before / after table)
import { serve, browserUp, openGame, quiet, ok, tally, ROOT } from './jobs_testkit.mjs';
const PORT = +(process.env.PORT || 9790), MEASURE = !!process.env.MEASURE, SRC = process.env.SRC || ROOT;
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const chk = (name, cond, info) => (MEASURE ? console.log('MEASURE', name, JSON.stringify(info ?? '')) : ok(name, cond, info));

const srv = await serve(SRC, PORT), b = await browserUp();
// the page's clock held: a game frame advances only when asked, by __step s
const pin = (page) => page.evaluate(async () => { const T = await import('/js/three.module.min.js'); window.__budget = 0; window.__step = 1 / 60; T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); if (window.__budget > 0) { window.__budget--; return window.__step; } return 0; }; });
const adv = async (page, n) => { await page.evaluate((n) => { window.__budget = n; }, n); await page.waitForFunction(() => window.__budget === 0, null, { timeout: 300000, polling: 5 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };

async function run(mode) {
  const { page, errors } = await openGame(b, PORT, { mode, lvl: 40, q: '&god=1&mouse=1', w: 800, h: 450 });
  await quiet(page); await pin(page);
  // no 3D drawing and no wait for the screen between frames (on a headless software-GL page a frame can take a second); the input
  // path, the loop and her update run as in play
  await page.evaluate(() => { __g.R.render = () => {}; if (__g.R.renderPortrait) __g.R.renderPortrait = () => {}; window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 0); });
  await adv(page, 10);
  const box = await page.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return { x: c.x + c.width * .5, y: c.y + c.height * .3 }; });
  await page.mouse.move(box.x, box.y);
  // every blow that starts is written down with the game frame it started in (Player.startMove gives each blow a new atkInst; the
  // updaters run before her own update, so a start is seen at the next pass: __f is then the frame it started in, or, started in a
  // pass with the clock held, the frame before)
  await page.evaluate(() => { const g = __g; window.__f = 0; window.__starts = []; let last = g.player.atkInst;
    g.updaters.push({ fn: (dt) => { const p = g.player; if (p.atkInst !== last) { last = p.atkInst; if (p.atk >= 0) window.__starts.push(window.__f); } if (dt > 0) window.__f++; } }); });
  const fresh = async (wpn, step = 1 / 60) => { await page.evaluate(({ wpn, step }) => { const g = __g, p = g.player; g.storyFight = true; g.townPeace = false; p.hero.bare = false; if (wpn && p.hero.weapon?.id !== wpn) p.equip(wpn); p.cancelAttack(); p.cancelCharge?.(); p.roll = -1; p.atkCd = 0; p.atkGapT = 0; p.comboWin = 0; p.inv = 0; window.__step = 1 / 60; window.__keep = step; }, { wpn, step });
    await adv(page, 40); await page.evaluate(() => { window.__f = 0; window.__starts = []; window.__step = window.__keep; }); };
  const starts = () => page.evaluate(() => ({ f: window.__f, s: window.__starts.slice(), busy: __g.player.atk >= 0, q: __g.player.atkQ }));
  const click = async () => { await page.mouse.down(); await page.mouse.up(); };
  const gapOf = () => page.evaluate(async () => { const p = __g.player; return { style: p.W.style, dur: +(p.atkDur || 0).toFixed(3) }; });

  const W = mode === 'online' ? ['harbor_daggers'] : ['village_blade', 'cyclops_maul', 'village_spear', 'harbor_daggers'];
  if (mode === 'online') { // the jobs' own weapons at her level: a rogue's dagger (the fastest blows), a wand (its blow is a shot), a bow
    const ids = await page.evaluate(async () => { const C = await import('/js/catalog.js'), A = __g.jobArms, out = []; for (const c of ['dagger', 'wand', 'bow']) { try { const id = C.makeId(A.baseAtLevel(c, 40), 40, 0); C.resolve(id); out.push(id); } catch (e) { out.push(null); } } return out; });
    for (const id of ids) if (id) W.push(id); chk(`${mode}: the jobs' dagger, wand and bow are there to test`, ids.every(Boolean), ids); }
  const rows = [];
  for (const w of W) {
    const row = { w };
    // burst: 6 clicks, one every 3 frames (50 ms apart, 300 ms in all)
    await fresh(w); let clicks = [];
    for (let i = 0; i < 6; i++) { await click(); clicks.push((await starts()).f); await adv(page, 3); }
    let stop = (await starts()).f; await adv(page, 240); let r = await starts();
    row.burst = { total: r.s.length, afterStop: r.s.filter((f) => f > stop + 1).length }; Object.assign(row, await gapOf());
    // stream: 20 clicks, one every 6 frames (2 s)
    await fresh(w); clicks = [];
    for (let i = 0; i < 20; i++) { await click(); clicks.push((await starts()).f); await adv(page, 6); }
    stop = (await starts()).f; await adv(page, 240); r = await starts();
    const minGap = r.s.slice(1).reduce((m, f, i) => Math.min(m, f - r.s[i]), 1e9);
    row.stream = { total: r.s.length, afterStop: r.s.filter((f) => f > stop + 1).length, unclicked: r.s.filter((f) => !clicks.includes(f) && !clicks.includes(f - 1)).length, minGapFrames: minGap, during: r.s.filter((f) => f <= stop + 1).length };
    // key: 6 presses of J, one every 3 frames
    await fresh(w);
    for (let i = 0; i < 6; i++) { await page.keyboard.down('KeyJ'); await page.keyboard.up('KeyJ'); await adv(page, 3); }
    stop = (await starts()).f; await adv(page, 240); r = await starts();
    row.key = { total: r.s.length, afterStop: r.s.filter((f) => f > stop + 1).length };
    // slow: every frame is 1/20 s (the loop's longest step), 4 clicks land inside each of 6 frames
    await fresh(w, 1 / 20);
    for (let i = 0; i < 6; i++) { for (let k = 0; k < 4; k++) await click(); await adv(page, 1); }
    stop = (await starts()).f; await adv(page, 80); r = await starts();
    row.slow = { total: r.s.length, afterStop: r.s.filter((f) => f > stop + 1).length, sameFrame: r.s.length - new Set(r.s).size };
    // rhythm: a click once the blow is over starts the next one at once
    await fresh(w); await click(); await adv(page, 1);
    for (let i = 0; i < 400; i++) { await adv(page, 1); if (await page.evaluate(() => { const p = __g.player; return p.atk < 0 && p.atkCd <= 0 && p.atkGapT <= 0; })) break; }
    const f0 = (await starts()).f; await click(); await adv(page, 2); r = await starts();
    row.rhythm = { total: r.s.length, lag: r.s.length > 1 ? r.s[1] - f0 : null };
    // held (where holding repeats): 2 s held, then released
    row.repeats = await page.evaluate(() => { const p = __g.player; return !!__g.chargeGate && !p.canCharge(); });
    if (row.repeats) { await fresh(w); await page.mouse.down(); await adv(page, 120); const h = await starts(); await page.mouse.up(); await adv(page, 1); stop = (await starts()).f; await adv(page, 240); r = await starts();
      row.held = { during: h.s.length, afterStop: r.s.filter((f) => f > stop + 1).length };
      await fresh(w); await page.keyboard.down('KeyJ'); await adv(page, 120); const hk = await starts(); await page.keyboard.up('KeyJ'); await adv(page, 1); stop = (await starts()).f; await adv(page, 240); r = await starts();
      row.heldKey = { during: hk.s.length, afterStop: r.s.filter((f) => f > stop + 1).length }; }
    rows.push(row); console.log('   ', mode, JSON.stringify(row));
  }
  const all = (f) => rows.every(f), list = (f) => rows.map((x) => [x.w, f(x)]);
  chk(`${mode}: 6 clicks in 300 ms give ONE blow (every weapon)`, all((x) => x.burst.total === 1), list((x) => x.burst.total));
  chk(`${mode}: no blow starts after the 6 clicks stopped`, all((x) => x.burst.afterStop === 0), list((x) => x.burst.afterStop));
  chk(`${mode}: 20 clicks over 2 s: no blow starts after the clicking stopped`, all((x) => x.stream.afterStop === 0), list((x) => x.stream.afterStop));
  chk(`${mode}: 20 clicks over 2 s: every blow starts in the frame of a click (none from a kept press)`, all((x) => x.stream.unclicked === 0), list((x) => x.stream.unclicked));
  chk(`${mode}: 20 clicks over 2 s: more than one blow, and far fewer than clicks`, all((x) => x.stream.total > 1 && x.stream.total <= 10), list((x) => [x.stream.total, x.stream.minGapFrames]));
  chk(`${mode}: 6 presses of the attack key: one blow, none after the stop`, all((x) => x.key.total === 1 && x.key.afterStop === 0), list((x) => [x.key.total, x.key.afterStop]));
  chk(`${mode}: long frames (1/20 s, 4 clicks in each): no blow after the clicking stopped, never two in one frame`, all((x) => x.slow.afterStop === 0 && x.slow.sameFrame === 0), list((x) => [x.slow.total, x.slow.afterStop]));
  chk(`${mode}: a click after the blow is over starts the next one in the first frame`, all((x) => x.rhythm.total === 2 && x.rhythm.lag <= 1), list((x) => [x.rhythm.total, x.rhythm.lag]));
  const held = rows.filter((x) => x.held);
  if (held.length) chk(`${mode}: the mouse button held 2 s strikes ONCE (motion221), nothing after the release`, held.every((x) => x.held.during === 1 && x.held.afterStop === 0), held.map((x) => [x.w, x.held.during, x.held.afterStop]));
  if (held.length) chk(`${mode}: the attack key held keeps striking (as before) and stops with the release`, held.every((x) => x.heldKey.during >= 2 && x.heldKey.afterStop === 0), held.map((x) => [x.w, x.heldKey.during, x.heldKey.afterStop]));
  chk(`${mode}: no page errors`, errors.length === 0, errors.slice(0, 2));
  await page.context().close();
}
try { if (want('campaign')) await run('campaign'); if (want('online')) await run('online'); }
finally { await b.close(); srv.close(); }
const t = tally(); console.log(`\natkqueue: ${t.pass} passed, ${t.fail} failed`); process.exit(t.fail ? 1 : 0);
