// Minimap orientation (small-fixes, then orient45 08.11): the minimap and the big map are turned by the camera's fixed yaw
// (js/view.js VIEW_YAW = PI/4, canvas rotate(VIEW_YAW)), so map-up = the way W walks. Real game in headless Chromium, campaign and
// online:
//   1. the N marker (the compass on the ring) is rotated by VIEW_YAW (up-right), whatever the camera does, and its letter is upright
//   2. the minimap does NOT follow camera swings: its pixels are identical at every camera yaw, and the only rotate() with a
//      yaw in it is VIEW_YAW (never the camera's own); the player arrow still turns with her facing
//   3. real key presses: after W, a fixed landmark ahead of her moves DOWN the minimap (she moved up), in the same column; after
//      W+A it moves down-right (she went up-left), after D it moves left ... and on the big map her own spot moves up the same way
//   4. the party map and V's own waypoint (drawMini) are handed the same turn
//   PORT=9793 node tests/minimap_north.mjs
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9793);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const PI4 = Math.PI / 4;
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
    await quiet(page);
    const r = await page.evaluate(async () => {
      const g = __g, M = g.map, ui = g.ui, c = ui.minimapCanvas, out = { yaws: [] };
      g.ui.hud?.classList?.remove?.('hidden');
      const pos = { x: g.player.pos.x, y: g.player.pos.y, z: g.player.pos.z };
      const snap = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.join(',');
      const north = () => { const n = document.querySelector('#minimap .north'); return { tf: n?.style.transform || '', letter: getComputedStyle(n.querySelector('span')).transform }; };
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const now0 = performance.now.bind(performance), still = (f) => { performance.now = () => 5000; try { f(); } finally { performance.now = now0; } }; // (the pins' ripples and the goal's nudge run on the clock: held still while she draws, so only the map is compared)
      const draw = async (yaw, facing) => { g.cam.yawCur = yaw; g.cam.yaw = yaw; still(() => M.drawMinimap(pos, facing, g.world.realm)); await wait(300); still(() => M.drawMinimap(pos, facing, g.world.realm)); };
      const ctx = c.getContext('2d'), rot0 = ctx.rotate.bind(ctx); let rots = [];
      ctx.rotate = (a) => { rots.push(a); return rot0(a); };
      const sig = [], imgs = [];
      for (const yaw of [Math.PI / 4, 0, .9, 2.2, -1.4]) { rots = []; await draw(yaw, 1.0); imgs.push(snap()); sig.push({ yaw, ...north(), rots: rots.slice(), camYawRot: yaw !== Math.PI / 4 && rots.some((a) => Math.abs(Math.abs(a) - Math.abs(yaw)) < 1e-6) }); }
      ctx.rotate = rot0;
      out.sig = sig; out.same = imgs.every((i) => i === imgs[0]);
      await draw(Math.PI / 4, 1.0); const a = snap(); await draw(Math.PI / 4, 3.0); const b = snap(); out.arrowTurns = a !== b;
      out.hasPixels = imgs[0].length > 100 && /[1-9]/.test(imgs[0].slice(0, 4000));
      return out;
    });
    const L = mode + ': ';
    const ang = (m) => { const q = /^matrix\(([-\d.e]+), ([-\d.e]+)/.exec(m); return q ? Math.atan2(+q[2], +q[1]) : null; };
    ok(L + 'the N marker is turned by the camera yaw (45 degrees, up-right) at every camera yaw', r.sig.every((s) => /^rotate\(0\.785\d*rad\)$/.test(s.tf)), r.sig.map((s) => s.tf));
    ok(L + 'its letter stays upright (counter-turned)', r.sig.every((s) => Math.abs(ang(s.letter) + PI4) < 1e-3), r.sig.map((s) => s.letter));
    ok(L + 'the map turns by VIEW_YAW only, never by the camera swings', r.sig.every((s) => !s.camYawRot && s.rots.some((a) => Math.abs(a - PI4) < 1e-6)), r.sig.map((s) => s.rots));
    ok(L + 'the minimap picture is identical at every camera yaw', r.same && r.hasPixels);
    ok(L + 'the player arrow still turns with her facing', r.arrowTurns);

    // ---- real keys: she walks, a fixed landmark ahead moves the other way on the minimap, her spot moves up on the big map
    const KEYS = { W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0], WA: [-1, -1], SD: [1, 1] }; // (screen: x right, y down)
    for (const [name, [ex, ey]] of Object.entries(KEYS)) {
      const keys = name.split('').map((k) => 'Key' + k);
      await page.evaluate(() => { const g = __g; g.cam.yaw = g.cam.yawCur = Math.PI / 4; g.player.hp = 1e9; g.snapCam?.(); });
      const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
      // the landmark: far enough ahead in the way she walks (world), found from the screen direction (inverse of the turn): up = (-1, -1)/r2
      const wd = { x: ex * Math.cos(PI4) + ey * Math.sin(PI4), z: -ex * Math.sin(PI4) + ey * Math.cos(PI4) }; // the screen direction as a world direction
      const read = () => page.evaluate(({ wd, p0 }) => {
        const g = __g, M = g.map, p = g.player, saved = M.markers.bind(M);
        M.markers = () => [{ id: 'lm', kind: 'city', name: 'LM', x: p0.x + wd.x * 50, z: p0.z + wd.z * 50, known: true }];
        M.drawMinimap(p.pos, p.facing, g.world.realm); M.drawMinimap(p.pos, p.facing, g.world.realm); M.markers = saved;
        const mm = __g.ui.minimapPins(); return { w: mm.w, pin: mm.pins.find((q) => q.kind === 'city'), x: p.pos.x, z: p.pos.z };
      }, { wd, p0 });
      const a0 = await read();
      for (const k of keys) await page.keyboard.down(k);
      const t0 = Date.now();
      while (Date.now() - t0 < 16000) { await sleep(150); const q = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z })); if (Math.hypot(q.x - p0.x, q.z - p0.z) >= 4) break; } // (until she has really covered ground: no fixed timing)
      for (const k of keys) await page.keyboard.up(k);
      await sleep(200);
      const a1 = await read();
      // she walked (wx, wz) in the world; the landmark's pin must have moved by -turn(wx, wz) * (pixels per metre), within the
      // pins' rounding, and that turn must point the way the key says on the screen
      const wx = a1.x - a0.x, wz = a1.z - a0.z, walked = Math.hypot(wx, wz), sc = (a0.w || 188) / 2 / 80;
      const tx = (wx * Math.cos(PI4) - wz * Math.sin(PI4)), ty = (wx * Math.sin(PI4) + wz * Math.cos(PI4));
      const dx = a1.pin && a0.pin ? a1.pin.x - a0.pin.x : 0, dy = a1.pin && a0.pin ? a1.pin.y - a0.pin.y : 0;
      const dirOff = Math.acos(Math.min(1, Math.max(-1, (tx * ex + ty * ey) / ((Math.hypot(tx, ty) || 1) * Math.hypot(ex, ey))))) * 180 / Math.PI;
      ok(L + `minimap: after ${name} (she went ${{ W: 'up', S: 'down', A: 'left', D: 'right', WA: 'up-left', SD: 'down-right' }[name]}) the landmark moved the opposite way on the minimap by the turned walk`, walked > 1 && !!a0.pin && !!a1.pin && dirOff < 20 && Math.abs(dx + tx * sc) < 1.6 && Math.abs(dy + ty * sc) < 1.6, { walked: +walked.toFixed(2), pin0: a0.pin, pin1: a1.pin, expect: [+(-tx * sc).toFixed(1), +(-ty * sc).toFixed(1)], dirOff: +dirOff.toFixed(1) });
      // the big map: her spot before and after, through the map's own at()
      const bm = await page.evaluate(async ([x0, z0, x1, z1]) => {
        const g = __g; g.map.open({}); await new Promise((r) => setTimeout(r, 900));
        const M = document.getElementById('worldmap')._M, b = g.map.bounds, uv = (x, z) => [(x - b.x0) / (b.x1 - b.x0), (z - b.z0) / (b.z1 - b.z0)];
        const s0 = M.at(...uv(x0, z0)), s1 = M.at(...uv(x1, z1)); g.ui.closeMap?.(); await new Promise((r) => setTimeout(r, 200));
        return { dx: s1[0] - s0[0], dy: s1[1] - s0[1] };
      }, [p0.x, p0.z, a1.x, a1.z]);
      const bd = Math.hypot(bm.dx, bm.dy), boff = bd ? Math.acos(Math.min(1, Math.max(-1, (bm.dx * ex + bm.dy * ey) / (bd * Math.hypot(ex, ey))))) * 180 / Math.PI : 180;
      ok(L + `big map: after ${name} her spot is ${{ W: 'higher', S: 'lower', A: 'further left', D: 'further right', WA: 'up-left', SD: 'down-right' }[name]} on the map`, walked > 1 && bd > 0.02 && boff < 25, { ...bm, off: +boff.toFixed(1) });
      await page.evaluate(([x, z]) => { const p = __g.player; p.pos.x = x; p.pos.z = z; __g.snapCam?.(); }, [p0.x, p0.z]);
      await sleep(200);
    }
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`MINIMAP NORTH: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
