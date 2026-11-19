// dmgstick (Roy 19.11: "the DMG often stays after the monster dies"): a skill's blow lands in lines (main.js hitLines), its
// numbers stacked in one column over the foe (ui.js floatText o.col). When the foe fell before the last line, the lines it
// still owed never came, and the column hung there unfaded for 4 s (and 60 frames) before it blinked out. Now:
//   kill     a 7-line blow whose first line kills the foe: its column starts the number's fade at once (Enemy.die -> ui.colEnd)
//            and goes (the old code: held unfaded)
//   owed     a column whose later lines never come (no death: a line that did not land) fades out once they are overdue (their
//            gaps + 0.7 s and 30 frames), then goes (the old code: held unfaded 4 s and 60 frames, then gone at once)
//   full     a column whose lines all come still fades after its last line, as before; plain numbers still go in 2.6 s
//   PORT=<free port> node tests/dmgstick.mjs        (serves this folder on PORT; campaign page)
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 10470);
const srv = await serve(ROOT, PORT), browser = await browserUp();
let errors = [];
try {
  const G = await openGame(browser, PORT, { mode: 'campaign', lvl: 40, w: 480, h: 270, label: 'dmgstick' }); errors = G.errors;
  const page = G.page;
  await quiet(page);
  const R = await page.evaluate(async () => {
    const g = __g, p = g.player, ui = g.ui, F = document.querySelector('#floats');
    g.R.render = () => {}; // (no 3D drawing: on a headless software-GL page a frame can take a second, which would stretch every timer here)
    const frames = (cond, max = 3000) => new Promise((r) => { let n = 0; const f = () => (cond() || ++n > max ? r() : requestAnimationFrame(f)); f(); });
    const fading = (el) => !!el && el.getAnimations().some((a) => a.animationName === 'ftfade' && a.playState === 'running');
    // watch el until it leaves the page: how long (ms, frames) and whether it ever ran the fade on the way (polled every frame,
    // and by a MutationObserver for the moment it goes). On this headless page a frame can take a second, so the column's own
    // rule (its owed lines overdue: their gaps + 0.7 s and 30 frames) is checked in frames, not by a wall-clock bound
    const watch = (el, t0 = performance.now(), maxMs = 90000) => new Promise((r) => {
      let frames = 0, sawFade = fading(el), done = false;
      const end = () => { if (done) return; done = true; mo.disconnect(); r({ ms: Math.round(performance.now() - t0), frames, sawFade, gone: !el?.isConnected }); };
      const mo = new MutationObserver(() => { if (el && el.isConnected) sawFade ||= fading(el); else end(); });
      if (!el || !el.isConnected) { end(); return; }
      mo.observe(F, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
      const f = () => { if (done) return; frames++; sawFade ||= fading(el); if (!el.isConnected || performance.now() - t0 > maxMs) end(); else requestAnimationFrame(f); }; requestAnimationFrame(f);
    });
    F.querySelectorAll(':scope > *').forEach((x) => x.remove());
    const out = {};
    // kill: a real 7-line blow on a foe with 1 hit point
    p.facing = 0;
    const e = g.spawnEnemy('skeleton', p.pos.x, p.pos.z + 3.5, { level: 40, spawnFx: false }); e.keepOut = () => {}; e.update = () => {};
    await frames(() => false, 5);
    e.state = 'chase'; e.hp = 1;
    const tk = performance.now();
    g.hitEnemy(e, 1, false, p.pos.clone(), { sid: 'rog_erebus_strike' });
    const col = F.querySelector('.ftcol');
    out.kill = { dead: e.dead, col: !!col, lines: col ? col.querySelectorAll('.ft').length : 0, fadingSoon: fading(col) };
    Object.assign(out.kill, await watch(col, tk));
    // owed: a column of 5 lines whose lines 1-4 never come (no foe dies)
    F.querySelectorAll(':scope > *').forEach((x) => x.remove());
    const to = performance.now();
    ui.floatText(240, 130, 123, 'dmg', { col: { k: 'owed1', i: 0, n: 5, t: 990001 } });
    const c2 = F.querySelector('.ftcol');
    out.owed = { col: !!c2, fadingAt0: fading(c2) };
    Object.assign(out.owed, await watch(c2, to));
    // full: all 4 lines come, ~60 ms apart; then a plain number
    F.querySelectorAll(':scope > *').forEach((x) => x.remove());
    for (let i = 0; i < 4; i++) ui.floatText(240, 130, 50 + i, 'dmg', { col: { k: 'full1', i, n: 4, t: 990002 } });
    const tf = performance.now(), c3 = F.querySelector('.ftcol');
    out.full = { lines: c3 ? c3.querySelectorAll('.ft').length : 0, fading: fading(c3) };
    Object.assign(out.full, await watch(c3, tf));
    const tp = performance.now(); ui.floatText(240, 130, 77, 'dmg');
    const n1 = F.querySelector(':scope > .ft');
    out.plain = await watch(n1, tp);
    return out;
  });
  ok('kill: the first line kills the foe; its column is up', R.kill.dead && R.kill.col && R.kill.lines >= 1, R.kill);
  ok('kill: the column starts its fade at once (the foe is dead: no more lines will come; was: held unfaded 4 s+)', R.kill.fadingSoon, R.kill);
  ok('kill: and it goes', R.kill.gone, R.kill);
  ok('owed: a column whose later lines never come is not faded at first (they may still come)', R.owed.col && !R.owed.fadingAt0, R.owed);
  ok('owed: once they are overdue it fades out as a number does, then goes (was: held unfaded, then blinked out)', R.owed.sawFade && R.owed.gone, R.owed);
  ok('full: a column of all its lines fades after the last, as before, and goes', R.full.lines === 4 && R.full.fading && R.full.gone, R.full);
  ok('full: a plain number still goes', R.plain.gone, R.plain);
} finally {
  await browser.close(); srv.close();
}
ok('no page errors', errors.length === 0, errors.slice(0, 3).map((e) => e.slice(0, 200)));
const T = tally();
console.log(`DMGSTICK: ${T.pass} passed, ${T.fail} failed`);
process.exit(T.fail ? 1 : 0);
