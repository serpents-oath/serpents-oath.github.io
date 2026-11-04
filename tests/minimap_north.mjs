// Minimap north (small-fixes): north is always up, whatever the camera does. Real game in headless Chromium, campaign and
// online. The minimap is drawn at several camera yaws from one spot with one facing:
//   1. the N marker's rotation is 0 at every yaw (it used to turn with the camera)
//   2. the map's pixels are identical at every yaw (the map did not turn), while turning the player's facing does change
//      them (the arrow still turns)
//   3. the party map and V's own waypoint (drawMini) are handed no rotation either: a recording canvas context sees no
//      rotate() call for the camera's yaw from the minimap's draw
//   PORT=9793 node tests/minimap_north.mjs
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9793);
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
    await quiet(page);
    const r = await page.evaluate(async () => {
      const g = __g, M = g.map, ui = g.ui, c = ui.minimapCanvas, out = { yaws: [] };
      g.ui.hud?.classList?.remove?.('hidden');
      const pos = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z };
      const snap = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.join(',');
      const north = () => document.querySelector('#minimap .north')?.style.transform || '';
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const now0 = performance.now.bind(performance), still = (f) => { performance.now = () => 5000; try { f(); } finally { performance.now = now0; } }; // (the pins' ripples and the goal's nudge run on the clock: held still while she draws, so only the map is compared)
      const draw = async (yaw, facing) => { g.cam.yawCur = yaw; g.cam.yaw = yaw; still(() => M.drawMinimap(pos, facing, g.world.realm)); await wait(300); still(() => M.drawMinimap(pos, facing, g.world.realm)); };
      // every rotate() the minimap's draw makes with the camera's yaw in it
      const ctx = c.getContext('2d'), rot0 = ctx.rotate.bind(ctx); let rots = [];
      ctx.rotate = (a) => { rots.push(a); return rot0(a); };
      const sig = []; const imgs = [];
      for (const yaw of [0, .9, 2.2, -1.4]) { rots = []; await draw(yaw, 1.0); imgs.push(snap()); sig.push({ yaw, north: north(), turned: rots.some((a) => Math.abs(Math.abs(a) - Math.abs(yaw)) < 1e-6 && yaw !== 0) }); }
      ctx.rotate = rot0;
      out.sig = sig; out.same = imgs.every((i) => i === imgs[0]);
      await draw(0, 1.0); const a = snap(); await draw(0, 3.0); const b = snap(); out.arrowTurns = a !== b;
      out.hasPixels = imgs[0].length > 100 && /[1-9]/.test(imgs[0].slice(0, 4000));
      return out;
    });
    const L = mode + ': ';
    ok(L + 'the N marker never turns (rotate(0rad) at every camera yaw)', r.sig.every((s) => /^rotate\(0(rad)?\)$/.test(s.north) || s.north === ''), r.sig.map((s) => s.north));
    ok(L + 'no rotation by the camera yaw is applied while the minimap draws', r.sig.every((s) => !s.turned), r.sig);
    ok(L + 'the minimap picture is identical at every camera yaw', r.same && r.hasPixels);
    ok(L + 'the player arrow still turns with her facing', r.arrowTurns);
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`MINIMAP NORTH: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
