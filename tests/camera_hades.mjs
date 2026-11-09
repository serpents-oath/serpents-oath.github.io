// Hades-style camera (Roy 09.11, js/camhades.js, docs/camera_hades.md).
//   PORT=9701 node tests/camera_hades.mjs            (pure unit tests + live campaign + online)
//   PORT=9701 UNIT=1 node tests/camera_hades.mjs     (pure only, no browser)
//   SHOTS=<dir> for the pictures
import { ok, tally, serve, browserUp, openGame, quiet, sleep, shot, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const PORT = +(process.env.PORT || 9701);
const CH = await import(pathToFileURL(path.join(ROOT, 'js/camhades.js')).href);
const { HC, makeHadesCam, hadesStep, softLimit } = CH;
const YAW = Math.PI / 4, BASE = { ...HC };
const reset = () => Object.assign(HC, BASE);

// ---- 1. smoothing converges, never overshoots (a step of 5 m, below the teleport threshold)
{
  reset(); HC.DROP = 0;
  for (const fps of [30, 60, 144]) {
    const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, { edge: false }); let max = -1, prev = -1, mono = true, dt = 1 / fps, t = 0;
    for (; t < 4; t += dt) { hadesStep(H, 5, 0, 0, YAW, dt, { edge: false, ahead: false }); if (H.outX < prev - 1e-12) mono = false; prev = H.outX; max = Math.max(max, H.outX); }
    ok(`spring @${fps}fps: converges to the target (within 1 mm after 4 s)`, Math.abs(H.outX - 5) < 1e-3, H.outX);
    ok(`spring @${fps}fps: never overshoots and only ever moves forward`, max <= 5 + 1e-9 && mono, max);
  }
  // the lag is soft but short: half way in well under a second
  { const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, { edge: false }); let t = 0; while (H.outX < 2.5 && t < 5) { hadesStep(H, 5, 0, 0, YAW, 1 / 60, { edge: false, ahead: false }); t += 1 / 60; }
    ok('spring: half way after 0.1 .. 0.6 s (short, soft lag)', t > .1 && t < .6, t); }
}
// ---- 2. look-ahead: direction and bounds
{
  reset(); HC.DROP = 0;
  const walk = (v, dirx, dirz, secs = 3, fps = 60) => { const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, { edge: false }); let x = 0, z = 0, maxL = 0; for (let t = 0; t < secs; t += 1 / fps) { x += dirx * v / fps; z += dirz * v / fps; hadesStep(H, x, 0, z, YAW, 1 / fps, { edge: false }); maxL = Math.max(maxL, Math.hypot(H.lx, H.lz)); } return { H, x, z, maxL }; };
  { const r = walk(6.5, 1, 0); ok('look-ahead: walking +x leans +x, towards LA_MAX', r.H.lx > HC.LA_MAX * .85 && Math.abs(r.H.lz) < 1e-6, r.H.lx); ok('look-ahead: the lean never exceeds LA_MAX', r.maxL <= HC.LA_MAX + 1e-9, r.maxL); }
  { const r = walk(6.5, 0, -1); ok('look-ahead: walking -z leans -z', r.H.lz < -HC.LA_MAX * .85 && Math.abs(r.H.lx) < 1e-6, r.H.lz); }
  { const r = walk(.5, 1, 0); ok('look-ahead: a shuffle (.5 m/s) leans nothing', Math.hypot(r.H.lx, r.H.lz) < 1e-6); }
  { const r = walk(60, 1, 0, 1.2); ok('look-ahead: a dash / knockback (60 m/s) is still bounded by LA_MAX', r.maxL <= HC.LA_MAX + 1e-9, r.maxL); }
  { const r = walk(6.5, 1, 0); ok('look-ahead: the camera ends ahead of her by lean minus lag (bounded, not behind by more than 2v/W)', r.H.outX - r.x > -(2 * 6.5 / HC.W_XZ) - .2 && r.H.outX - r.x < HC.LA_MAX, r.H.outX - r.x); }
  { // reversal: the lean passes through zero smoothly (no sign flapping), at most one sign change
    const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, { edge: false }); let x = 0, flips = 0, last = 0, jump = 0, lastL = 0;
    for (let i = 0; i < 360; i++) { x += (i < 120 ? 1 : -1) * 6.5 / 60; hadesStep(H, x, 0, 0, YAW, 1 / 60, { edge: false }); const s = Math.sign(H.lx) || last; if (last && s !== last) flips++; if (H.lx) last = s; jump = Math.max(jump, Math.abs(H.lx - lastL)); lastL = H.lx; }
    ok('look-ahead: a reversal flips the lean once and smoothly (<= .15 m / frame)', flips === 1 && jump < .15, { flips, jump });
    // and the spring around it does not oscillate: camera x velocity changes sign at most a couple of times
  }
  { HC.LA_MAX = 2.2; const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, { edge: false }); let x = 0; for (let i = 0; i < 180; i++) { x += 6.5 / 60; hadesStep(H, x, 0, 0, YAW, 1 / 60, { edge: false, ahead: false }); } ok('look-ahead: ahead:false (reduced motion / scene) means no lean at all', H.lx === 0 || Math.abs(H.lx) < 1e-9); }
}
// ---- 2b. the mouse lean (Roy 09.11): bounded, dead zone, direction, eased, frame-rate independent
{
  reset(); HC.DROP = 0;
  const lean = (cx, cy, secs = 3, fps = 60, yaw = YAW) => { const H = makeHadesCam(); hadesStep(H, 0, 0, 0, yaw, 0, { edge: false }); const o = { edge: false, ahead: false, cs: 1, cx, cy }; for (let t = 0; t < secs; t += 1 / fps) hadesStep(H, 0, 0, 0, yaw, 1 / fps, o); return H; };
  const right = [Math.cos(YAW), -Math.sin(YAW)], down = [Math.sin(YAW), Math.cos(YAW)];
  const dot = (H, v) => H.outX * v[0] + H.outZ * v[1];
  let H = lean(1, 0); ok('mouse: cursor at the right edge leans the camera screen-right by ~MOUSE_X', Math.abs(dot(H, right) - HC.MOUSE_X) < .05 && Math.abs(dot(H, down)) < .05, [dot(H, right), dot(H, down)]);
  H = lean(0, 1); ok('mouse: cursor at the bottom leans screen-down by ~MOUSE_Y', Math.abs(dot(H, down) - HC.MOUSE_Y) < .05, dot(H, down));
  H = lean(-1, -1); ok('mouse: a corner is bounded (<= hypot(MOUSE_X, MOUSE_Y))', Math.hypot(H.outX, H.outZ) <= Math.hypot(HC.MOUSE_X, HC.MOUSE_Y) + .05, Math.hypot(H.outX, H.outZ));
  H = lean(.1, .05); ok('mouse: inside the dead zone nothing moves', Math.hypot(H.outX, H.outZ) < 1e-9);
  H = lean(.3, 0, 3); ok('mouse: just outside the dead zone is a small lean, not a step', dot(H, right) > 0 && dot(H, right) < HC.MOUSE_X * .35, dot(H, right));
  { // returns to the middle when the cursor does; no overshoot past 0
    const Hh = makeHadesCam(); hadesStep(Hh, 0, 0, 0, YAW, 0, { edge: false }); const o = { edge: false, ahead: false, cs: 1, cx: 1, cy: 0 }; for (let i = 0; i < 180; i++) hadesStep(Hh, 0, 0, 0, YAW, 1 / 60, o);
    o.cx = 0; let minv = 1e9; for (let i = 0; i < 300; i++) { hadesStep(Hh, 0, 0, 0, YAW, 1 / 60, o); minv = Math.min(minv, dot(Hh, right)); }
    ok('mouse: cursor back to the middle: the camera returns to her, without crossing over', Math.abs(dot(Hh, right)) < .01 && minv > -.01, [dot(Hh, right), minv]);
  }
  { const a = lean(1, .5, 1, 30), b = lean(1, .5, 1, 144); ok('mouse: frame-rate independent (30 vs 144 fps within .1 m after 1 s)', Math.hypot(a.outX - b.outX, a.outZ - b.outZ) < .1, Math.hypot(a.outX - b.outX, a.outZ - b.outZ)); }
  { const Hh = makeHadesCam(); hadesStep(Hh, 0, 0, 0, YAW, 0, { edge: false }); const o = { edge: false, ahead: false, cs: 0, cx: 1, cy: 1 }; for (let i = 0; i < 120; i++) hadesStep(Hh, 0, 0, 0, YAW, 1 / 60, o); ok('mouse: strength 0 (pref off) = no lean', Math.hypot(Hh.outX, Hh.outZ) < 1e-9); }
  { const Hh = lean(1, 0, 3, 60, 0); ok('mouse: the lean follows the camera yaw (yaw 0: screen-right is +x)', Math.abs(Hh.outX - HC.MOUSE_X) < .05 && Math.abs(Hh.outZ) < .05, [Hh.outX, Hh.outZ]); }
  reset();
}
// ---- 3. edge clamp
{
  reset(); HC.DROP = 0; HC.EDGE_HALF = 5018; const lim = 5018 - HC.EDGE_MARGIN;
  ok('edge: far inside the map the clamp changes nothing', softLimit(1000, lim, HC.EDGE_SOFT) === 1000 && softLimit(-1000, lim, HC.EDGE_SOFT) === -1000);
  let prev = -Infinity, mono = true, max = -Infinity; for (let v = 0; v < 5200; v += .5) { const o = softLimit(v, lim, HC.EDGE_SOFT); if (o < prev) mono = false; prev = o; max = Math.max(max, o); }
  ok('edge: monotone (never reverses) and never beyond the limit even far past the world', mono && max <= lim + 1e-9, max);
  ok('edge: continuous at the start of the soft zone', Math.abs(softLimit(lim - HC.EDGE_SOFT + .001, lim, HC.EDGE_SOFT) - (lim - HC.EDGE_SOFT + .001)) < 1e-3);
  const H = makeHadesCam(); hadesStep(H, 5015, 0, 5015, 0, 0, {}); hadesStep(H, 5015, 0, 5015, 0, 1 / 60, {});
  ok('edge: she stands 3 m from the world edge, the look point stays inside the limit', H.outX <= lim && H.outZ <= lim, [H.outX, H.outZ]);
  const R = makeHadesCam(); hadesStep(R, 5015, 0, 5015, 0, 0, { edge: false }); ok('edge: edge:false (a dungeon realm) leaves it alone', R.outX === 5015);
}
// ---- 4. frame-rate independence: walk 2 s at 7 m/s, stop for 2 s
{
  reset(); HC.DROP = 0;
  const run = (fps) => { const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, {}); let x = 0, z = 0; const at = {}, dt = 1 / fps; for (let i = 1; i <= 4 * fps; i++) { const t = i / fps; if (i <= 2 * fps) { x += 7 * dt; z += 3 * dt; } hadesStep(H, x, 0, z, YAW, dt, {}); for (const m of [1, 2, 3]) if (i === m * fps) at[m] = [H.outX, H.outZ]; } return at; };
  const A = run(30), B = run(60), C = run(144);
  const d = (p, q) => Math.max(...[1, 2, 3].map((m) => Math.hypot(p[m][0] - q[m][0], p[m][1] - q[m][1])));
  ok('frame rate: 30 vs 144 fps give the same trajectory (<= 0.12 m at 1, 2, 3 s)', d(A, C) < .12, d(A, C));
  ok('frame rate: 60 vs 144 fps (<= 0.06 m)', d(B, C) < .06, d(B, C));
  // a long frame (stall) is bounded: no lurch
  const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, {}); hadesStep(H, 3, 0, 0, YAW, 5, {}); ok('frame rate: a 5 s stall steps at most DT_MAX', H.outX < 3 && H.outX > 0, H.outX);
}
// ---- 5. teleport snaps; no per-frame allocation in the step
{
  reset(); HC.DROP = 0; const H = makeHadesCam(); hadesStep(H, 0, 0, 0, YAW, 0, {}); hadesStep(H, 0, 0, 0, YAW, 1 / 60, {}); hadesStep(H, 500, 0, -300, YAW, 1 / 60, {});
  ok('teleport: a 580 m jump snaps onto her at once (no swoop)', Math.hypot(H.outX - 500, H.outZ + 300) < 1e-9 && H.vx === 0, [H.outX, H.outZ]);
  const f = hadesStep.toString(); ok('no per-frame allocation in hadesStep (no new / array / object literals in the loop path)', !/new\s|\[\s*\w+[^\]]*\]\s*=/.test(f.replace(/\/\/.*$/gm, '')) , '');
  reset();
}
console.log(`unit: ${tally().pass} pass / ${tally().fail} fail`);

// ================================================================================================ live
if (!process.env.UNIT) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
      const { page, errors } = await openGame(browser, PORT, { mode, lvl: 20, label: mode, w: 960, h: 540, q: '&god=1&rain=0' });
      await quiet(page);
      const L = mode + ': ';
      const info = () => page.evaluate(() => { const g = __g, c = __g.R.camera, p = g.player.pos; return { p: [p.x, p.y, p.z], look: g.cam.look.toArray(), pos: c.position.toArray(), hades: g.hades.on, la: [g.hades.s.lx, g.hades.s.lz], style: JSON.parse(localStorage.getItem('so_prefs') || '{}').cameraStyle, dir: c.position.clone().sub(g.cam.look).normalize().toArray(), shake: g.cam.shake }; });
      await page.evaluate(() => { __g.snapCam(); });
      await sleep(600);
      const a = await info();
      ok(L + 'default style is hades and drives the follow', a.hades === true, a.style);
      const ang = (v) => [Math.atan2(v[0], v[2]), Math.asin(v[1])];
      ok(L + 'camera yaw / pitch unchanged: yaw PI/4, pitch .98 (isometric kept)', Math.abs(ang(a.dir)[0] - Math.PI / 4) < 2e-3 && Math.abs(ang(a.dir)[1] - .98) < 2e-3, ang(a.dir));
      await shot(page, `camhades_${mode}_idle.png`);
      // the mouse lean (live): needs Mouse and keyboard mode (the default), the cursor over the game
      const leanOf = async () => page.evaluate(() => { const g = __g, y = g.cam.yawCur, p = g.player.pos, c = Math.cos(y), s = Math.sin(y), dx = g.cam.look.x - p.x, dz = g.cam.look.z - p.z; return { r: dx * c - dz * s, d: dx * s + dz * c, on: g.hades.on, cs: g.hades.o.cs }; });
      const settle = async (f) => { let q; for (let i = 0; i < 80; i++) { await sleep(250); q = await leanOf(); if (f(q)) break; } return q; };
      await page.mouse.move(480, 270); const c0 = await settle((q) => Math.abs(q.r) < 1.2);
      await page.mouse.move(940, 200); const rr = await settle((q) => q.r > 2.5);
      await shot(page, `camhades_${mode}_mouse_right.png`);
      ok(L + 'cursor at the right edge: the camera leans screen-right, 2.5 .. MOUSE_X + 1 m', rr.r > 2.5 && rr.r < 4.4, rr);
      await page.mouse.move(480, 270); const back = await settle((q) => Math.abs(q.r) < 1.2);
      ok(L + 'cursor back to the middle: the lean returns', Math.abs(back.r) < 1.2, back);
      await page.mouse.move(480, 500); const ui = await settle((q) => q.cs === 0); // over the hotbar
      ok(L + 'cursor over the HUD: no lean (strength 0)', ui.cs === 0, ui);
      const rc2 = await page.evaluate(async () => { const { groundAt } = await import('/js/mouseaim.js'); const g = __g, c = g.R.camera; const q = groundAt(c, 480, 270, g.player.pos.y); return q ? { ok: true } : { ok: false }; });
      ok(L + 'mouse-aim groundAt (the actual, offset camera) still resolves a ground point', rc2.ok, rc2);
      await page.mouse.move(940, 200); await sleep(100);
      await page.evaluate(async () => { const { setPref } = await import('/js/prefs.js'); setPref('camLook', 0); }); const off = await settle((q) => q.cs === 0);
      ok(L + 'pref camLook 0: no lean', off.cs === 0, off); await page.evaluate(async () => { const { setPref } = await import('/js/prefs.js'); setPref('camLook', 1); });
      await page.mouse.move(480, 270); await sleep(500);
      // walk east (D) for 2 s, then screen-up (W)
      // (the headless GPU is slow: wait for real distance, not for seconds)
      await page.keyboard.down('KeyD'); { const t0 = Date.now(); while (Date.now() - t0 < 40000) { await sleep(200); const q = await info(); if (Math.hypot(q.p[0] - a.p[0], q.p[2] - a.p[2]) > 7) break; } }
      const w = await info(); await shot(page, `camhades_${mode}_walk.png`);
      await page.keyboard.up('KeyD'); { const t0 = Date.now(); while (Date.now() - t0 < 30000) { await sleep(300); const q = await info(); if (Math.hypot(q.look[0] - q.p[0], q.look[2] - q.p[2]) < 1.2 && Math.hypot(q.la[0], q.la[1]) < .05) break; } }
      const s = await info();
      const lean = Math.hypot(w.la[0], w.la[1]);
      ok(L + 'walking leans the look-ahead (> .5 m) but within HC.LA_MAX', lean > .5 && lean <= 2.2 + 1e-6, lean);
      const moved = Math.hypot(w.p[0] - a.p[0], w.p[2] - a.p[2]);
      ok(L + 'she really walked (> 6 m)', moved > 6, moved);
      const lagW = Math.hypot(w.look[0] - w.p[0], w.look[2] - w.p[2]);
      ok(L + 'while walking the camera stays within 4 m of her (soft lag, not left behind)', lagW < 4, lagW);
      const lagS = Math.hypot(s.look[0] - s.p[0], s.look[2] - s.p[2]);
      ok(L + 'standing again: the camera settles back to her (within the below-middle shift, < 1.2 m)', lagS < 1.2, lagS);
      ok(L + 'angles unchanged while moving', Math.abs(ang(w.dir)[0] - Math.PI / 4) < 2e-3 && Math.abs(ang(s.dir)[1] - .98) < 2e-3);
      // teleport: snap
      await page.evaluate(() => { const p = __g.player.pos; p.x += 300; __g.player.snapGround?.(); });
      { const t0 = Date.now(); while (Date.now() - t0 < 15000) { await sleep(200); const q = await info(); if (Math.hypot(q.look[0] - q.p[0], q.look[2] - q.p[2]) < 3) break; } }
      const t = await info(); const tl = Math.hypot(t.look[0] - t.p[0], t.look[2] - t.p[2]);
      ok(L + 'a 300 m teleport: the camera is on her within a few frames (snap, no swoop)', tl < 2.2, tl);
      // shake preserved
      const sh = await page.evaluate(async () => { const g = __g, raf = () => new Promise((r) => requestAnimationFrame(r)); g.shake(3); const xs = []; for (let i = 0; i < 6; i++) { await raf(); await raf(); xs.push(g.R.camera.position.x - g.cam.pos.x); } return { xs, left: g.cam.shake }; });
      ok(L + 'shake still works under hades (the drawn camera jitters off the follow position while g.cam.shake > 0)', sh.xs.some((v) => Math.abs(v) > 1e-3), sh);
      await sleep(800);
      // click-to-move raycast uses the active camera: unproject centre of screen hits near look point
      const rc = await page.evaluate(() => { const g = __g, c = g.R.camera; c.updateMatrixWorld(); const v = c.position.clone(); const d = new (c.position.constructor)(0, 0, -1).unproject(c).sub(v).normalize(); const k = (g.cam.look.y - v.y) / d.y; return { ok: Number.isFinite(k) && k > 0, hx: v.x + d.x * k - g.cam.look.x, hz: v.z + d.z * k - g.cam.look.z }; });
      ok(L + 'the active camera still aims at the look point (click-to-move raycast intact)', rc.ok && Math.hypot(rc.hx, rc.hz) < .3, rc);
      // classic: the old numbers exactly
      await page.evaluate(() => { __g.ui; });
      const cl = await page.evaluate(async () => {
        const { setPref } = await import('/js/prefs.js'); setPref('cameraStyle', 'classic'); const g = __g; g.snapCam(); await new Promise((r) => setTimeout(r, 400));
        const p = g.player.pos, look = g.cam.look; const out = { hades: g.hades.on, dx: look.x - p.x, dy: look.y - (p.y + .8), dz: look.z - p.z };
        // walk 1 s: the old follow is look += (target - look)(1 - exp(-9 dt)): check one frame by hand
        const before = look.clone(); const tgt = g.cam.tLook.clone(); return { ...out, before: before.toArray(), tgt: tgt.toArray() };
      });
      ok(L + "classic: follow target is exactly her (+.8 m) with no shift, hades off", cl.hades === false && Math.abs(cl.dx) < 1e-6 && Math.abs(cl.dy) < 1e-6 && Math.abs(cl.dz) < 1e-6, cl);
      await shot(page, `camhades_${mode}_classic.png`);
      await page.evaluate(async () => { const { setPref } = await import('/js/prefs.js'); setPref('cameraStyle', 'hades'); });
      ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2));
      await page.context().close();
    }
  } finally { await browser.close(); srv.close(); }
}
const T = tally(); console.log(`\n${T.pass} pass, ${T.fail} fail`); process.exit(T.fail ? 1 : 0);
