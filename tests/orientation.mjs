// Orientation (Roy 08.11): "if I press W I should go north, S south ... and WA north-west". Real game in headless Chromium,
// campaign and online. North is -z on the maps (toUV: v grows with z, the top of the map is the smallest z), east is +x.
//   1. the default camera has yaw 0 (js/view.js): it stands south of her and looks north
//   2. real key presses: W walks north, S south, A west, D east, W+A north-west, W+D north-east, S+A south-west, S+D south-east
//      (her world displacement is within 20 degrees (a wall may bend a step) of that direction and she really moved)
//   3. on screen (the camera's projection) a point due north of her is straight above her, due east straight to her right
//   4. the minimap: a landmark due north is drawn above her arrow (same x), due east to the right of it
//   5. the big map: the same two, from the player's marker and a landmark marker
//   6. the minimap stays north up when the camera is turned (existing behaviour: only the N marker / arrow tell the rest)
//   PORT=9811 node tests/orientation.mjs
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9811);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const DIRS = { W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0], WA: [-1, -1], WD: [1, -1], SA: [-1, 1], SD: [1, 1] };
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
    await quiet(page);
    const L = mode + ': ';
    ok(L + 'the default camera yaw is 0 (looking north)', await page.evaluate(() => __g.cam.yaw === 0 && __g.cam.yawCur === 0));
    // a wide open spot to walk on: the start's own, found by looking for flat ground with room all round
    await page.evaluate(() => { const g = __g; g.cam.zoom = g.cam.zoom; g.player.hp = 1e9; });
    for (const [name, [ex, ez]] of Object.entries(DIRS)) {
      const keys = name.split('').map((c) => 'Key' + c);
      // back to the start spot (nothing in the way is guaranteed there: the step is short), then hold the keys
      const r0 = await page.evaluate(() => { const p = __g.player; return { x: p.pos.x, z: p.pos.z }; });
      for (const k of keys) await page.keyboard.down(k);
      { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t + .5, t0, { timeout: 120000, polling: 50 }); } // (half a second of GAME time, not of wall time: a software-rendered headless frame can take 0.5 s, and Movement V2's speed-up needs a few frames)
      for (const k of keys) await page.keyboard.up(k);
      await sleep(150);
      const r1 = await page.evaluate(() => { const p = __g.player; return { x: p.pos.x, z: p.pos.z }; });
      const dx = r1.x - r0.x, dz = r1.z - r0.z, d = Math.hypot(dx, dz), want = Math.hypot(ex, ez);
      const cos = d ? (dx * ex + dz * ez) / (d * want) : 0, ang = Math.acos(Math.min(1, Math.max(-1, cos))) * 180 / Math.PI;
      ok(L + `${name} walks ${{ W: 'north', S: 'south', A: 'west', D: 'east', WA: 'north-west', WD: 'north-east', SA: 'south-west', SD: 'south-east' }[name]} (-z is north)`, d > 0.15 && ang < 20, { moved: +d.toFixed(2), off: +ang.toFixed(1), dx: +dx.toFixed(2), dz: +dz.toFixed(2) });
      // she walks back to where she was (the other way), so the next key starts from the same place
      await page.evaluate(([x, z]) => { const p = __g.player; p.pos.x = x; p.pos.z = z; __g.snapCam?.(); }, [r0.x, r0.z]);
      { const t0 = await page.evaluate(() => __g.time); await page.waitForFunction((t) => __g.time >= t + .15, t0, { timeout: 120000, polling: 50 }); } // (two game frames, so the snapped camera is drawn before the next key)
    }
    // ---- the screen and the maps, from where she stands
    const r = await page.evaluate(async () => {
      const g = __g, p = g.player, THREE = await import('/js/three.module.min.js');
      g.cam.yaw = g.cam.yawCur = 0; g.snapCam();
      await new Promise((rs) => setTimeout(rs, 400));
      const out = {}, cam = g.R.camera; cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
      const scr = (x, z) => { const v = new THREE.Vector3(x, g.world.ground(x, z), z).project(cam); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 }; };
      const me = scr(p.pos.x, p.pos.z), N = scr(p.pos.x, p.pos.z - 20), E = scr(p.pos.x + 20, p.pos.z), NE = scr(p.pos.x + 14.14, p.pos.z - 14.14);
      out.screen = { N: { dx: +(N.x - me.x).toFixed(4), dy: +(N.y - me.y).toFixed(4) }, E: { dx: +(E.x - me.x).toFixed(4), dy: +(E.y - me.y).toFixed(4) }, NE: { dx: +(NE.x - me.x).toFixed(3), dy: +(NE.y - me.y).toFixed(3) } };
      // the minimap with two landmarks of its own: due north and due east of her
      const M = g.map, ui = g.ui, saved = M.markers.bind(M);
      g.ui.hud?.classList?.remove?.('hidden');
      M.markers = () => [{ id: 'tn', kind: 'city', name: 'N', x: p.pos.x, z: p.pos.z - 40, known: true }, { id: 'te', kind: 'city', name: 'E', x: p.pos.x + 40, z: p.pos.z, known: true }];
      M.drawMinimap(p.pos, p.facing, g.world.realm); await new Promise((rs) => setTimeout(rs, 120)); M.drawMinimap(p.pos, p.facing, g.world.realm);
      const mm = ui.minimapPins(); out.mmW = mm.w; out.pins = mm.pins.filter((q) => q.kind === 'city');
      // the minimap with the camera turned: still north up (the existing rule), the N marker never turns
      g.cam.yawCur = 1.1; M.drawMinimap(p.pos, p.facing, g.world.realm); out.pinsTurned = ui.minimapPins().pins.filter((q) => q.kind === 'city'); out.northTurned = document.querySelector('#minimap .north')?.style.transform || '';
      g.cam.yawCur = 0; M.drawMinimap(p.pos, p.facing, g.world.realm);
      // the big map: her marker and the landmarks' markers, from the DOM
      M.markers = () => [{ id: 'tn', kind: 'city', name: 'LMN', x: p.pos.x, z: p.pos.z - 400, known: true }, { id: 'te', kind: 'city', name: 'LME', x: p.pos.x + 400, z: p.pos.z, known: true }];
      try { M.open?.(); } catch (e) { out.openErr = String(e); }
      await new Promise((rs) => setTimeout(rs, 1500));
      const c = (el) => { const b = el?.getBoundingClientRect(); return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; };
      const pl = c(document.querySelector('.mk.t-player'));
      const lm = [...document.querySelectorAll('.mk')].filter((e) => /^(LMN|LME)$/.test(e.textContent.trim()) || /LMN|LME/.test(e.getAttribute('aria-label') || ''));
      out.bigPlayer = pl; out.bigLm = lm.map((e) => ({ t: (e.textContent || e.getAttribute('aria-label')).trim(), ...c(e) }));
      M.markers = saved;
      return out;
    });
    ok(L + 'on screen, a point due north is straight above her', r.screen.N.dy < -0.05 && Math.abs(r.screen.N.dx) < 0.003, r.screen.N);
    ok(L + 'on screen, a point due east is straight to her right', r.screen.E.dx > 0.05 && Math.abs(r.screen.E.dy) < 0.003, r.screen.E);
    ok(L + 'on screen, north-east is up and to the right', r.screen.NE.dx > 0.02 && r.screen.NE.dy < -0.02, r.screen.NE);
    const c = r.mmW / 2, pn = r.pins.length === 2 ? r.pins.slice().sort((a, b) => a.y - b.y) : [];
    ok(L + 'minimap: a landmark due north is drawn above her arrow, same column', pn.length === 2 && pn[0].y < c - 10 && Math.abs(pn[0].x - c) < 4, { c, pins: r.pins });
    ok(L + 'minimap: a landmark due east is drawn to the right of her arrow, same row', pn.length === 2 && pn[1].x > c + 10 && Math.abs(pn[1].y - c) < 4, { c, pins: r.pins });
    ok(L + 'minimap: still north up with the camera turned (the N marker and the picture do not turn)', JSON.stringify(r.pinsTurned) === JSON.stringify(r.pins) && /^rotate\(0(rad)?\)$/.test(r.northTurned), { turned: r.pinsTurned, north: r.northTurned });
    if (r.bigPlayer && r.bigLm.length === 2) {
      const n = r.bigLm.find((q) => /N/.test(q.t.slice(-1)) || /LMN/.test(q.t)), e = r.bigLm.find((q) => /LME/.test(q.t));
      ok(L + 'big map: a landmark due north is above her marker', n && n.y < r.bigPlayer.y - 20 && Math.abs(n.x - r.bigPlayer.x) < 6, { n, p: r.bigPlayer });
      ok(L + 'big map: a landmark due east is to the right of her marker', e && e.x > r.bigPlayer.x + 20 && Math.abs(e.y - r.bigPlayer.y) < 6, { e, p: r.bigPlayer });
    } else ok(L + 'big map: her marker and both landmarks are on it', false, { p: r.bigPlayer, lm: r.bigLm, err: r.openErr });
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`ORIENTATION: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
