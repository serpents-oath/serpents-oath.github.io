// peek89 (Roy 11.11: "you stand right next to a mountain and then see the water through it ... zoom out when standing close"):
// the follow camera lifted clear of the ground (js/camterrain.js, main.js camTerrainTick).
//   PORT=9750 node tests/cam_terrain89.mjs           (pure checks, the map sweep in node, then the game in Chromium)
//   PORT=9750 UNIT=1 node tests/cam_terrain89.mjs    (no browser)
//   SHOTS=<dir> for before/after pictures of two spots (before = g.camTerrain.off, the camera as it was)
// 1. pure: flat ground never lifts (the camera exactly as before); a wall on the camera's side lifts it until clear; the easing
//    is monotone up, holds, comes back to 0, no overshoot.
// 2. map sweep (node, terrain.js heightAt): every walkable land point on a 12 m grid; counts where the old camera was inside the
//    ground / had the ground in its near plane / lost her behind a ridge, and checks that a lift clears every one of them.
// 3. in game: the hero walked along the worst mountain edges the sweep found; each frame the drawn camera is checked against the
//    real ground (inside, near-plane cut, her hidden), with the lift on and off; on open ground the camera is unchanged.
import { ok, tally, serve, browserUp, sleep, SHOTS, ROOT } from './jobs_testkit.mjs';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const PORT = +(process.env.PORT || 9750);
const M = await import(pathToFileURL(path.join(ROOT, 'js/camterrain.js')).href);
const { CT, liftNeeded, liftOffset, viewClear, camTerrainStep, makeCamTerrain } = M;
const YAW = Math.PI / 4, PITCH = .98, D = 29.2, FOV = 30, AS = 16 / 9;

// ---- 1. pure
{
  const flat = () => 0;
  let all0 = true; for (let i = 0; i < 50; i++) { const x = i * 7, l = [x, .8, 0], h = [x, 1.1, 0]; if (liftNeeded(flat, l, h, YAW, PITCH, D, FOV, AS) !== 0) all0 = false; }
  ok('flat ground: no lift anywhere', all0);
  const o = liftOffset([], YAW, PITCH, D, 0);
  ok('lift 0 is the old offset exactly', Math.abs(o[0] - Math.sin(YAW) * Math.cos(PITCH) * D) < 1e-12 && Math.abs(o[1] - Math.sin(PITCH) * D) < 1e-12 && Math.abs(o[2] - Math.cos(YAW) * Math.cos(PITCH) * D) < 1e-12);
  // a cliff rising on the camera's side (+x +z): 30 m high, starting 6 m from her
  const cliff = (x, z) => { const u = (x + z) / Math.SQRT2; return u < 6 ? 0 : Math.min(30, (u - 6) * 2.2); };
  const l = [0, .8, 0], h = [0, 1.1, 0];
  const C0 = liftOffset([], YAW, PITCH, D, 0).map((v, i) => v + l[i]);
  ok('cliff: the old camera is not clear (reproduces the bug)', !viewClear(cliff, C0, l, h, FOV, AS), { camY: C0[1], ground: cliff(C0[0], C0[2]) });
  const s = liftNeeded(cliff, l, h, YAW, PITCH, D, FOV, AS);
  const C1 = liftOffset([], YAW, PITCH, D, s).map((v, i) => v + l[i]);
  ok('cliff: a lift is found and the view is clear', s > 0 && s < 1 && viewClear(cliff, C1, l, h, FOV, AS), s);
  ok('cliff: the lift pulls up and out (higher and farther)', C1[1] > C0[1] && Math.hypot(...C1.map((v, i) => v - l[i])) > Math.hypot(...C0.map((v, i) => v - l[i])));
  // easing
  const S = makeCamTerrain(); let prev = 0, mono = true, over = false;
  for (let i = 0; i < 60; i++) { const v = camTerrainStep(S, .5, 1 / 60); if (v < prev - 1e-12) mono = false; if (v > .5 + 1e-9) over = true; prev = v; }
  ok('ease: rises to the lift, monotone, no overshoot, within 1 s', mono && !over && S.s > .49, S.s);
  { const a = makeCamTerrain(); camTerrainStep(a, .5, 1 / 60); ok('ease: no jump in one frame (<= 20% of the step at 60 fps)', a.s < .1, a.s); }
  let t = 0; for (; t < 5 && S.s > 0; t += 1 / 60) camTerrainStep(S, 0, 1 / 60);
  ok('ease: back to the player\'s view (exactly 0) after HOLD + a few seconds', S.s === 0 && t > CT.HOLD && t < 5, t);
  { const a = makeCamTerrain(); camTerrainStep(a, .3, 0, true); ok('snap: a teleport takes the lift at once', a.s === .3); }
  { // frame-rate independence
    const run = (fps) => { const a = makeCamTerrain(); for (let t = 0; t < .25; t += 1 / fps) camTerrainStep(a, .6, 1 / fps); return a.s; };
    ok('ease: 30 vs 144 fps within .03 after .25 s', Math.abs(run(30) - run(144)) < .03, [run(30), run(144)]);
  }
}

// ---- 2. the map sweep (node)
const T = await import(pathToFileURL(path.join(ROOT, 'js/terrain.js')).href);
T.initTerrain();
const H = T.heightAt, worst = [];
{
  let tot = 0, bad0 = 0, inside0 = 0, unres = 0, maxS = 0; const t0 = Date.now();
  for (let x = -4900; x < 4900; x += 12) for (let z = -4900; z < 4900; z += 12) {
    const h = H(x, z); if (h < .5 || T.waterAt(x, z, h) !== null) continue;
    if (Math.max(Math.abs(H(x + 1, z) - h), Math.abs(H(x, z + 1) - h)) > 1.2) continue; // (too steep to stand on)
    tot++;
    const l = [x, h + .8, z], hc = [x, h + 1.1, z], C0 = liftOffset([], YAW, PITCH, D, 0).map((v, i) => v + l[i]);
    if (viewClear(H, C0, l, hc, FOV, AS)) continue;
    bad0++; if (H(C0[0], C0[2]) > C0[1]) inside0++;
    const s = liftNeeded(H, l, hc, YAW, PITCH, D, FOV, AS); maxS = Math.max(maxS, s);
    const C1 = liftOffset([], YAW, PITCH, D, s).map((v, i) => v + l[i]);
    if (!viewClear(H, C1, l, hc, FOV, AS)) unres++;
    worst.push([x, z, s, H(C0[0], C0[2]) - C0[1]]);
  }
  console.log(`      sweep: ${tot} walkable points, ${bad0} with a blocked old view (${inside0} with the camera inside the ground), max lift ${maxS}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  ok('sweep: the old camera is blocked somewhere (the bug is real)', bad0 > 0 && inside0 > 0, { bad0, inside0 });
  ok('sweep: every blocked spot is cleared by a lift (none left for option 1)', unres === 0, unres);
  worst.sort((a, b) => b[3] - a[3]);
}
if (process.env.UNIT) { const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }

// ---- 3. in game
const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const spots = worst.slice(0, 5);
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&lvl=20&god=1&hour=11&rain=0&story=ch2&place=elaia`, { timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000 });
  await page.evaluate(() => { const g = __g; if (g.spawner) g.spawner.update = () => {}; for (const e of g.enemies) e.dead = true; });
  // put her at (x, z) and walk her a few metres toward the slope, frame by frame: the drawn camera against the real ground
  const walk = (x, z, off) => page.evaluate(async ([x, z, off]) => {
    const g = __g, p = g.player, raf = () => new Promise((r) => requestAnimationFrame(r)), c = g.R.camera.position;
    g.camTerrain.off = off; p.pos.set(x, g.world.ground(x, z), z); g.snapCam();
    for (let i = 0; i < 40 && !g.world.chunks.chunkAt?.(x, z)?.mesh; i++) await new Promise((r) => setTimeout(r, 250));
    let inside = 0, nearCut = 0, hidden = 0, frames = 0, maxJump = 0, last = null, maxS = 0;
    for (let i = 0; i < 70; i++) {
      const a = i < 35 ? i / 35 : (70 - i) / 35; // in toward the slope (+x +z, the camera's side) and back out
      p.pos.x = x + a * 4; p.pos.z = z + a * 4; p.pos.y = g.world.ground(p.pos.x, p.pos.z);
      await raf(); frames++;
      const gy = g.world.ground(c.x, c.z); if (gy > c.y) inside++;
      // the near plane: the ground nearer than it, straight down the view's middle and lower edge
      const f = g.cam.look.clone().sub(c).normalize();
      for (const tilt of [0, .26]) { const d = f.clone(); d.y -= tilt; d.normalize(); for (const r of [4, 6, 8]) { const q = c.clone().addScaledVector(d, r); if (q.y < g.world.ground(q.x, q.z)) { nearCut++; break; } } }
      // her chest seen from the camera
      const h = p.pos.clone(); h.y += 1.1; for (let k = 1; k < 20; k++) { const q = h.clone().lerp(c, k / 20); if (q.y < g.world.ground(q.x, q.z) + .2) { hidden++; break; } }
      if (last) maxJump = Math.max(maxJump, last.distanceTo(c)); last = c.clone(); maxS = Math.max(maxS, g.camTerrain.st.s);
    }
    return { frames, inside, nearCut, hidden, maxJump: +maxJump.toFixed(2), maxS: +maxS.toFixed(2) };
  }, [x, z, off]);
  let before = 0, after = 0;
  for (const [x, z, s] of spots) {
    const r0 = await walk(x, z, true), r1 = await walk(x, z, false);
    const b0 = r0.inside + r0.nearCut + r0.hidden, b1 = r1.inside + r1.nearCut + r1.hidden; before += b0; after += b1;
    console.log(`      (${x}, ${z}) sweep lift ${s}: before ${JSON.stringify(r0)}  after ${JSON.stringify(r1)}`);
    ok(`(${x}, ${z}): with the lift, no frame inside / cut / hiding her`, b1 === 0, r1);
    ok(`(${x}, ${z}): the camera moves smoothly (no frame jump over 1.5 m while she walks)`, r1.maxJump < 1.5, r1.maxJump);
  }
  ok('the mountain edges were bad before (the bug reproduced in the game)', before > 0, before);
  // open ground: unchanged
  const flat = await page.evaluate(async () => {
    const g = __g, p = g.player, P = g.T?.PLACES || null; const raf = () => new Promise((r) => requestAnimationFrame(r));
    g.camTerrain.off = false; const x = -950, z = -2900; // (a field near the first spot, re-measured below)
    let best = null; for (let dx = -200; dx <= 200 && !best; dx += 20) for (let dz = -200; dz <= 200 && !best; dz += 20) { const X = x + dx, Z = z + dz, h = g.world.ground(X, Z); let flat = true; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; for (const r of [10, 20, 30]) if (Math.abs(g.world.ground(X + Math.cos(a) * r, Z + Math.sin(a) * r) - h) > 2) flat = false; } if (flat && g.world.waterLevel?.(X, Z) == null) best = [X, Z]; }
    if (!best) return null; p.pos.set(best[0], g.world.ground(best[0], best[1]), best[1]); g.snapCam(); for (let i = 0; i < 30; i++) await raf();
    const c = g.R.camera.position, L = g.cam.look, d = g.camDist(), pit = g.cam.pitch, y = g.cam.yawCur;
    return { s: g.camTerrain.st.s, err: Math.hypot(c.x - L.x - Math.sin(y) * Math.cos(pit) * d, c.y - L.y - Math.sin(pit) * d, c.z - L.z - Math.cos(y) * Math.cos(pit) * d) };
  });
  ok('open ground: no lift, the camera exactly where it always was', flat && flat.s === 0 && flat.err < .05, flat);
  if (process.env.SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    for (const [i, [x, z]] of spots.slice(0, 2).entries()) for (const off of [true, false]) {
      await page.evaluate(async ([x, z, off]) => { const g = __g, p = g.player; g.camTerrain.off = off; p.pos.set(x, g.world.ground(x, z), z); g.snapCam(); for (let i = 0; i < 40; i++) await new Promise((r) => requestAnimationFrame(r)); }, [x, z, off]);
      await sleep(1500); await page.screenshot({ path: path.join(SHOTS, `cam89_spot${i + 1}_${off ? 'before' : 'after'}.png`) }); console.log('      shot', `cam89_spot${i + 1}_${off ? 'before' : 'after'}.png`);
    }
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
