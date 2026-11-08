// Orientation (Roy 08.11, second decision): the camera stays exactly as it always was (yaw PI/4, like MU Online); the MAPS are turned
// by that yaw instead, so what is up on the screen is up on the maps. North is -z (toward the top-right of the screen now), east +x.
//   1. the default camera yaw is PI/4 (js/view.js VIEW_YAW)
//   2. real key presses: W walks UP the screen, S down, A left, D right, W+A up-left, W+D up-right, S+A down-left, S+D down-right
//      (the keys are held until she has covered 3.5 m; the screen direction of her displacement over the steady part, from 1 m out
//      to the end, is within 20 degrees of that, so it does not depend on the start-up ramp or on the frame rate)
//   3. the minimap (turned by VIEW_YAW): a landmark world-north-west of her is straight above her arrow (W walks there), one
//      north-east is straight to the right, true north (-z) is up and to the right; the N marker sits up-right on the ring and
//      its letter is upright
//   4. the big map: the same three, from the DOM markers; its compass arrow points up-right and its N is upright; the map's
//      at / uvAt (marker placement, hover readout, teleport click) are inverse to each other
//   PORT=9811 node tests/orientation.mjs
import { ok, tally, serve, browserUp, openGame, quiet, sleep, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 9811);
const srv = await serve(ROOT, PORT), browser = await browserUp();
// screen directions (x right, y down), the keys as pressed
const KEYDIRS = { W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0], WA: [-1, -1], WD: [1, -1], SA: [-1, 1], SD: [1, 1] };
const NAMES = { W: 'up', S: 'down', A: 'left', D: 'right', WA: 'up-left', WD: 'up-right', SA: 'down-left', SD: 'down-right' };
try {
  for (const mode of (process.env.MODES || 'campaign,online').split(',')) {
    const { page, errors } = await openGame(browser, PORT, { mode, lvl: 12, label: mode });
    await quiet(page);
    const L = mode + ': ';
    ok(L + 'the default camera yaw is PI/4 (unchanged)', await page.evaluate(async () => { const V = await import('/js/view.js'); return Math.abs(__g.cam.yaw - Math.PI / 4) < 1e-9 && Math.abs(__g.cam.yawCur - Math.PI / 4) < 1e-9 && V.VIEW_YAW === Math.PI / 4; }));
    // an open spot to walk on (the start sits among props and walls: a blocked step would read as "did not move"): flat, dry,
    // outside any town, all eight ways walkable for 20 m. She walks from here for every key, and goes back to it after each.
    const spot = await page.evaluate(async () => {
      const g = __g, p = g.player, w = g.world, x0 = p.pos.x, z0 = p.pos.z;
      const clear = (x, z) => {
        if (g.townAt?.(x, z, 60)) return false;
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; let ox = x, oz = z; for (let d = 2; d <= 20; d += 2) { const nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d; if (!w.walkable(p, ox, oz, nx, nz) || w.depthAt(nx, nz) > 0.05 || Math.abs(w.ground(nx, nz) - w.ground(x, z)) > 1.5) return false; ox = nx; oz = nz; } }
        return true;
      };
      for (let R = 0; R <= 700; R += 25) for (let k = 0; k < (R ? 16 : 1); k++) { const a = k * Math.PI / 8, x = x0 + Math.sin(a) * R, z = z0 + Math.cos(a) * R; if (clear(x, z)) { await g.teleport(x, z); g.player.hp = 1e9; return { x, z, R }; } }
      return null;
    });
    ok(L + 'found an open spot to walk on', !!spot, spot);
    await sleep(2500);
    // her world position, and the camera's own ground axes (screen right, screen up = the way the camera looks): the screen
    // direction of a walk is her world displacement on those two axes (not her projected pixel, which the following camera moves with her)
    const probe = () => page.evaluate(() => {
      const g = __g, p = g.player, cam = g.R.camera; cam.updateMatrixWorld(true); const m = cam.matrixWorld.elements;
      const rl = Math.hypot(m[0], m[2]), fl = Math.hypot(m[8], m[10]);
      return { x: p.pos.x, z: p.pos.z, right: [m[0] / rl, m[2] / rl], fwd: [-m[8] / fl, -m[10] / fl] };
    });
    for (const [name, [ex, ey]] of Object.entries(KEYDIRS)) {
      const keys = name.split('').map((c) => 'Key' + c);
      const r0 = await probe();
      // hold the keys until she has really covered ground (a slow headless frame rate stretches the start-up ramp: no fixed
      // timing), then measure over the steady part: from the first sample 1 m out to the last (>= 3 m, or after 9 s)
      for (const k of keys) await page.keyboard.down(k);
      let a = null, b = r0; const t0 = Date.now();
      while (Date.now() - t0 < 16000) {
        await sleep(150); b = await probe(); const m = Math.hypot(b.x - r0.x, b.z - r0.z);
        if (!a && m >= 1) a = b;
        if (a && m >= 3.5) break;
      }
      for (const k of keys) await page.keyboard.up(k);
      a ||= r0;
      await sleep(150);
      const wx = b.x - a.x, wz = b.z - a.z, dx = wx * b.right[0] + wz * b.right[1], dy = -(wx * b.fwd[0] + wz * b.fwd[1]), d = Math.hypot(dx, dy), want = Math.hypot(ex, ey);
      const ang = d ? Math.acos(Math.min(1, Math.max(-1, (dx * ex + dy * ey) / (d * want)))) * 180 / Math.PI : 180;
      ok(L + `${name} walks ${NAMES[name]} on the screen`, d > 0.8 && ang < 20, { metres: +d.toFixed(2), off: +ang.toFixed(1), dx: +dx.toFixed(1), dy: +dy.toFixed(1), world: [+(b.x - a.x).toFixed(2), +(b.z - a.z).toFixed(2)] });
      await page.evaluate(([x, z]) => { const p = __g.player; p.pos.x = x; p.pos.z = z; __g.snapCam?.(); }, [r0.x, r0.z]);
      await sleep(250);
    }
    // ---- the maps, from where she stands. NW = the way W walks (world (-1, -1)), NE = (1, -1) (D walks there), N = (0, -1)
    const r = await page.evaluate(async () => {
      const g = __g, p = g.player, out = {}, M = g.map, ui = g.ui, saved = M.markers.bind(M);
      await new Promise((rs) => setTimeout(rs, 300));
      g.ui.hud?.classList?.remove?.('hidden');
      const pins = (list) => { M.markers = () => list; M.drawMinimap(p.pos, p.facing, g.world.realm); return null; };
      M.markers = () => [{ id: 'a', kind: 'city', name: 'NW', x: p.pos.x - 40, z: p.pos.z - 40, known: true }, { id: 'b', kind: 'city', name: 'NE', x: p.pos.x + 40, z: p.pos.z - 40, known: true }, { id: 'c', kind: 'landmark', name: 'N', x: p.pos.x, z: p.pos.z - 40, known: true }];
      M.drawMinimap(p.pos, p.facing, g.world.realm); await new Promise((rs) => setTimeout(rs, 120)); M.drawMinimap(p.pos, p.facing, g.world.realm);
      const mm = ui.minimapPins(); out.mmW = mm.w; out.pins = mm.pins;
      const n = document.querySelector('#minimap .north'), nb = n.querySelector('span').getBoundingClientRect(), mr = document.querySelector('#minimap').getBoundingClientRect();
      out.mmNorth = { dx: nb.left + nb.width / 2 - (mr.left + mr.width / 2), dy: nb.top + nb.height / 2 - (mr.top + mr.height / 2), tf: getComputedStyle(n.querySelector('span')).transform, tfp: n.style.transform };
      // the minimap picture does not follow camera swings: still the same pins with a swung camera
      g.cam.yawCur = 1.1; M.drawMinimap(p.pos, p.facing, g.world.realm); out.pinsSwung = ui.minimapPins().pins; g.cam.yawCur = g.cam.yaw;
      M.drawMinimap(p.pos, p.facing, g.world.realm);
      // the big map: her marker and the landmarks' markers, from the DOM
      M.markers = () => [{ id: 'a', kind: 'city', name: 'LMNW', x: p.pos.x - 400, z: p.pos.z - 400, known: true }, { id: 'b', kind: 'city', name: 'LMNE', x: p.pos.x + 400, z: p.pos.z - 400, known: true }, { id: 'c', kind: 'city', name: 'LMN', x: p.pos.x, z: p.pos.z - 400, known: true }];
      try { M.open?.(); } catch (e) { out.openErr = String(e); }
      await new Promise((rs) => setTimeout(rs, 1500));
      const c = (el) => { const b = el?.getBoundingClientRect(); return b ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; };
      out.bigPlayer = c(document.querySelector('.mk.t-player'));
      out.bigLm = [...document.querySelectorAll('.mk')].filter((e) => /^LM(NW|NE|N)$/.test(e.textContent.trim().replace(/\s+/g, ''))).map((e) => ({ t: e.textContent.trim(), ...c(e) }));
      const wm = document.getElementById('worldmap'), MM = wm?._M;
      if (MM) { const q = [[.31, .62], [.9, .1], [.5, .5]].map(([u, v]) => { const [x, y] = MM.at(u, v), [u2, v2] = MM.uvAt(x, y); return Math.hypot(u - u2, v - v2); }); out.roundTrip = Math.max(...q); }
      const rose = wm?.querySelector('.rose'), ra = rose?.querySelector('.rarrow'), rb = rose?.querySelector('b');
      if (ra) { const A = ra.getBoundingClientRect(), B = rb.getBoundingClientRect(), R = rose.getBoundingClientRect(); out.rose = { tf: getComputedStyle(ra).transform, nx: B.left + B.width / 2 - (A.left + A.width / 2), ny: B.top + B.height / 2 - (A.top + A.height / 2), nTf: getComputedStyle(rb).transform, inBox: B.left >= R.left - 1 && B.right <= R.right + 1 && B.top >= R.top - 1 && B.bottom <= R.bottom + 1 }; }
      M.markers = saved;
      return out;
    });
    const c = r.mmW / 2, by = (nm) => null;
    const pn = r.pins.slice().sort((a, b) => a.y - b.y);
    // pins: kinds city, city, landmark. NW (-40,-40) -> straight above, NE -> straight right, N -> up-right
    const up = r.pins.filter((q) => Math.abs(q.x - c) < 5 && q.y < c - 10), right = r.pins.filter((q) => Math.abs(q.y - c) < 5 && q.x > c + 10), diag = r.pins.filter((q) => q.x > c + 8 && q.y < c - 8 && Math.abs((q.x - c) + (q.y - c)) < 8);
    ok(L + 'minimap: a landmark world-north-west of her (the way W walks) is straight above her arrow', up.length === 1, { c, pins: r.pins });
    ok(L + 'minimap: a landmark world-north-east of her is straight to the right of her arrow', right.length === 1, { c, pins: r.pins });
    ok(L + 'minimap: a landmark due (world) north is up and to the right of her', diag.length === 1, { c, pins: r.pins });
    const ang = (m) => { const q = /^matrix\(([-\d.e]+), ([-\d.e]+)/.exec(m); return q ? Math.atan2(+q[2], +q[1]) : null; };
    ok(L + 'minimap: the N marker sits at the top of the ring (north = the way W walks), its letter upright', Math.abs(r.mmNorth.dx) < 4 && r.mmNorth.dy < -20 && /^rotate\(0rad\)/.test(r.mmNorth.tfp) && Math.abs(ang(r.mmNorth.tf)) < 1e-3, r.mmNorth);
    ok(L + 'minimap: does not follow camera swings (same pins)', JSON.stringify(r.pinsSwung) === JSON.stringify(r.pins));
    if (r.bigPlayer && r.bigLm.length === 3) {
      const f = (nm) => r.bigLm.find((q) => q.t.replace(/\s+/g, '') === nm), nw = f('LMNW'), ne = f('LMNE'), nn = f('LMN'), P = r.bigPlayer;
      ok(L + 'big map: a landmark world-north-west of her is straight above her marker', nw && nw.y < P.y - 20 && Math.abs(nw.x - P.x) < 6, { nw, P });
      ok(L + 'big map: a landmark world-north-east of her is straight to the right of her marker', ne && ne.x > P.x + 20 && Math.abs(ne.y - P.y) < 6, { ne, P });
      ok(L + 'big map: a landmark due north is up and to the right of her marker (45 degrees)', nn && nn.x > P.x + 10 && nn.y < P.y - 10 && Math.abs((nn.x - P.x) + (nn.y - P.y)) < 10, { nn, P });
    } else ok(L + 'big map: her marker and the three landmarks are on it', false, { p: r.bigPlayer, lm: r.bigLm, err: r.openErr });
    ok(L + 'big map: marker placement and the hover/click hit-test (at / uvAt) are inverses', r.roundTrip < 1e-9, r.roundTrip);
    ok(L + 'big map: the compass arrow points straight up (north = the way W walks) and its N is upright above the tip', r.rose && Math.abs(r.rose.nx) < 4 && r.rose.ny < -8 && r.rose.inBox && /^matrix\(1, 0, 0, 1|^matrix\(1, -?0, -?0, 1|^none/.test(r.rose.tf) && upright(r.rose.nTf), r.rose);
    ok(L + 'no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  }
} finally { await browser.close(); srv.close(); }
function upright(tf) { return tf === 'none' || /^matrix\(1, 0, 0, 1,/.test(tf) || /^matrix\(1, -?0, -?0, 1,/.test(tf); }
const { pass, fail } = tally(); console.log(`ORIENTATION: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
