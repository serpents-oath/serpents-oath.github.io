// Round 33 physics test (headless, deterministic). The game loop is paused and V (and her mount) are stepped by hand at
// a fixed frame time, so results do not depend on the machine's speed. Slopes, ledges and walls are built in a flat test
// zone (the world's ground is wrapped there, colliders are added and removed), so they do not depend on world generation.
//   PORT=8973 node tests/r33_physics.mjs [section...]   sections: slope ledge wall water mount fps weapons wind feet leak
import { chromium } from '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';

const PORT = +(process.env.PORT || 8973), only = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) console.log('console.error', m.text().slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&god=1&story=ch1&rain=0`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig, null, { timeout: 300000 });
await page.waitForTimeout(3000);

// ---- in-page harness ----
await page.evaluate(async () => {
  const g = __g, W = g.world;
  window.__R = await import('./js/rope.js'); window.__WINDM = await import('./js/wind.js'); window.__WIND = __WINDM.WIND;
  g.updaters.push({ fn: () => { g.cutscene = null; } });
  const H = window.__H = {
    ctl: (mx, my, o = {}) => Object.assign({ move: { x: mx, y: my }, attack: false, dodge: false, block: false, aim: null, sprint: false, attackHeld: false, attackCancel: false }, o),
    // n frames of dt; f(i) -> [mx, my, opts] or a fixed direction; returns per-frame [x, y, z, rootY, groundY]
    run(n, dt, mx, my, o = {}, f = null) {
      const p = g.player, rec = [];
      for (let i = 0; i < n; i++) {
        let c; if (f) { const [a, b, oo] = f(i); c = H.ctl(a, b, oo || {}); } else c = H.ctl(mx, my, o);
        p.update(dt, c); g.time += dt;
        rec.push([p.pos.x, p.pos.y, p.pos.z, p.rig.root.position.y, W.ground(p.pos.x, p.pos.z)]);
      }
      return rec;
    },
    place(x, z, facing = 0) { const p = g.player; p.pos.set(x, 0, z); p.snapGround(); p.facing = facing; p.iceV = null; p.knock.set(0, 0, 0); p._vert = null; p.update(1 / 60, H.ctl(0, 0)); },
    zone: null,
    // a flat test zone: ground there is shape(u, v) where u runs along angle th from (cx, cz); null = the real ground
    shape(fn, th = 0) {
      const Z = H.zone; Z.fn = fn; Z.c = Math.cos(th); Z.s = Math.sin(th);
    },
  };
  // pick a dry, open, fairly flat spot near the start for the zone
  const p = g.player;
  let best = null;
  for (let r = 0; r < 220 && !best; r += 12) for (let a = 0; a < 16; a++) {
    const x = p.pos.x + Math.sin(a / 16 * 6.283) * r, z = p.pos.z + Math.cos(a / 16 * 6.283) * r;
    let ok = true;
    for (let k = 0; k < 12 && ok; k++) { const b = k / 12 * 6.283, xx = x + Math.sin(b) * 22, zz = z + Math.cos(b) * 22; if (W.waterLevel(xx, zz) != null || W.depthAt(xx, zz) > 0) ok = false; }
    if (ok && W.waterLevel(x, z) == null && !g.townAt?.(x, z, 30)) { best = { x, z }; break; }
  }
  best ||= { x: p.pos.x, z: p.pos.z };
  await g.teleport(best.x, best.z);
  const base = W.ground(best.x, best.z), orig = W.ground.bind(W), Z = H.zone = { x: best.x, z: best.z, base, fn: null, c: 1, s: 0, R: 30 };
  W.ground = (x, z) => {
    const dx = x - Z.x, dz = z - Z.z;
    if (Z.fn && dx * dx + dz * dz < Z.R * Z.R) return Z.base + Z.fn(dx * Z.c + dz * Z.s, -dx * Z.s + dz * Z.c);
    return orig(x, z);
  };
  // clear the zone of colliders (rocks, trees) for the duration
  H.off = [];
  for (const a of W.collide.map.values()) for (const c of a) if (!c.off && Math.hypot(c.x - Z.x, c.z - Z.z) < Z.R + (c.R || 0)) { c.off = true; H.off.push(c); }
  for (const e of g.enemies) e.pos.x += 500; // (nobody in the way)
  g.paused = true;
});

const results = [];
const check = (name, ok, info) => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}  ${typeof info === 'string' ? info : JSON.stringify(info)}`); };
const want = (s) => !only.length || only.includes(s);
const ev = (fn, arg) => page.evaluate(fn, arg);

// ---------------- slopes: a cliff she can't climb slides her along it; a walkable ramp is walked; no float, no jitter
if (want('slope')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, sp = p.speed * (1 + (g.hero.stats.speed || 0)), out = {};
    const th = .5; H.shape((u) => Math.max(0, u - 2) * 3, th); // a 72-degree rock face at u = 2, facing a slanted way
    const ux = Math.cos(th), uz = Math.sin(th), tx = -Math.sin(th), tz = Math.cos(th);
    H.place(Z.x - ux * 1, Z.z - uz * 1);
    const a = Math.PI / 4, mx = ux * Math.cos(a) + tx * Math.sin(a), mz = uz * Math.cos(a) + tz * Math.sin(a); // 45 degrees into it
    const rec = H.run(90, 1 / 60, mx, mz), e = rec[rec.length - 1];
    out.along = (e[0] - (Z.x - ux)) * tx + (e[2] - (Z.z - uz)) * tz; out.ideal = sp * 1.5 * Math.sin(a);
    out.climb = Math.max(...rec.map((q) => q[1])) - Z.base;
    // (from the frame after she meets the rock: the meeting itself is one change of pace)
    const stp = (i) => Math.hypot(rec[i][0] - rec[i - 1][0], rec[i][2] - rec[i - 1][2]); let i0 = 20; while (i0 < rec.length - 2 && stp(i0) > sp / 60 * .97) i0++;
    let jit = 0; for (let i = i0 + 2; i < rec.length; i++) jit = Math.max(jit, Math.abs(stp(i) - stp(i - 1)));
    out.jit = jit;
    // a walkable 40-degree ramp: she walks up it, feet on it all the way (no float, no sink)
    H.shape((u) => Math.max(0, u) * .84, th); H.place(Z.x - ux * 3, Z.z - uz * 3);
    const rr = H.run(150, 1 / 60, ux, uz);
    out.rampUp = rr[rr.length - 1][1] - Z.base; out.rampGap = Math.max(...rr.slice(5).map((q) => Math.abs(q[3] - q[4])));
    const dn = H.run(150, 1 / 60, -ux, -uz); out.rampDownGap = Math.max(...dn.slice(5).map((q) => Math.abs(q[3] - q[4])));
    return out;
  });
  check('slope: a cliff slides her along it at an angle', r.along > r.ideal * .5, { along: +r.along.toFixed(2), ideal: +r.ideal.toFixed(2) });
  check('slope: never climbs the cliff', r.climb < .35, { climb: +r.climb.toFixed(3) });
  check('slope: sliding is smooth (no jitter)', r.jit < .03, { jit: +r.jit.toFixed(4) });
  check('slope: walks up a walkable ramp', r.rampUp > 3, { up: +r.rampUp.toFixed(2) });
  check('slope: feet on the ramp up and down (no float/sink)', r.rampGap < .02 && r.rampDownGap < .02, { up: +r.rampGap.toFixed(4), down: +r.rampDownGap.toFixed(4) });
}

// ---------------- ledges and steps: she falls off a drop under gravity and lands; eases down a step; can't walk up a wall of rock
if (want('ledge')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, out = {};
    H.shape((u) => (u < 0 ? 2.5 : 0), 0); H.place(Z.x - 1, Z.z);
    const rec = H.run(80, 1 / 60, 1, 0); // off the edge, along +x
    let air = 0, maxDrop = 0, landed = -1;
    for (let i = 1; i < rec.length; i++) { const gap = rec[i][3] - rec[i][4]; if (gap > .02) air++; maxDrop = Math.max(maxDrop, rec[i - 1][3] - rec[i][3]); if (landed < 0 && i > 5 && gap <= .001 && rec[i][4] < Z.base + .1 && air > 0) landed = i; }
    out.air = air; out.maxDrop = maxDrop; out.landed = landed; out.endGap = rec[rec.length - 1][3] - rec[rec.length - 1][4];
    const back = H.run(60, 1 / 60, -1, 0), eb = back[back.length - 1]; out.backUp = eb[1] - Z.base;
    // a .25 m step down: eased, not snapped
    H.shape((u) => (u < 0 ? .25 : 0), 0); H.place(Z.x - 1, Z.z);
    const st = H.run(60, 1 / 60, 1, 0); let sd = 0; for (let i = 1; i < st.length; i++) sd = Math.max(sd, st[i - 1][3] - st[i][3]);
    out.stepDrop = sd; out.stepEnd = st[st.length - 1][3] - st[st.length - 1][4];
    return out;
  });
  check('ledge: falls over several frames (gravity), no snap', r.air >= 12 && r.maxDrop < .45, { airFrames: r.air, maxDropPerFrame: +r.maxDrop.toFixed(3) });
  check('ledge: lands on the ground below', r.landed > 0 && Math.abs(r.endGap) < .01, { landedAt: r.landed, endGap: +r.endGap.toFixed(4) });
  check('ledge: cannot walk back up a 2.5 m drop', r.backUp < .3, { backUp: +r.backUp.toFixed(3) });
  check('step: a 25 cm step down is eased', r.stepDrop < .2 && Math.abs(r.stepEnd) < .01, { maxDropPerFrame: +r.stepDrop.toFixed(3), endGap: +r.stepEnd.toFixed(4) });
}

// ---------------- walls: slides along a slanted wall, never inside it, steady in a sharp corner
if (want('wall')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, C = g.world.collide, out = {};
    H.shape((u) => 0, 0);
    const rot = .4, wall = C.add({ type: 'box', x: Z.x, z: Z.z + 3, hw: 6, hd: .25, rot }); // (box local x = dx cos + dz sin)
    const nx = -Math.sin(rot), nz = Math.cos(rot); // the wall's normal (local +z) in world space
    const dist = () => { const dx = p.pos.x - wall.x, dz = p.pos.z - wall.z, lx = dx * wall.c + dz * wall.s, lz = -dx * wall.s + dz * wall.c; const ox = Math.max(0, Math.abs(lx) - wall.hw), oz = Math.max(0, Math.abs(lz) - wall.hd); return Math.hypot(ox, oz); };
    H.place(Z.x - nx * 1.5, Z.z + 3 - nz * 1.5);
    const tx = Math.cos(rot), tz = Math.sin(rot), a = Math.PI / 4, mx = nx * Math.cos(a) + tx * Math.sin(a), mz = nz * Math.cos(a) + tz * Math.sin(a);
    let minD = 9, steps = [];
    for (let i = 0; i < 90; i++) { const x = p.pos.x, z = p.pos.z; H.run(1, 1 / 60, mx, mz); minD = Math.min(minD, dist()); steps.push(Math.hypot(p.pos.x - x, p.pos.z - z)); }
    out.minD = minD; out.slide = (p.pos.x - (Z.x - nx * 1.5)) * tx + (p.pos.z - (Z.z + 3 - nz * 1.5)) * tz;
    let jit = 0; for (let i = 45; i < steps.length; i++) jit = Math.max(jit, Math.abs(steps[i] - steps[i - 1])); out.jit = jit;
    C.remove(wall);
    // a sharp V corner (60 degrees) pushed into: she settles, no shaking, outside both walls
    const w1 = C.add({ type: 'box', x: Z.x + 3, z: Z.z - 1.5, hw: 3, hd: .2, rot: .52 }), w2 = C.add({ type: 'box', x: Z.x + 3, z: Z.z + 1.5, hw: 3, hd: .2, rot: -.52 });
    H.place(Z.x - 1, Z.z); const rec = H.run(120, 1 / 60, 1, 0);
    let wob = 0; for (let i = 90; i < 120; i++) wob = Math.max(wob, Math.hypot(rec[i][0] - rec[119][0], rec[i][2] - rec[119][2]));
    out.cornerWobble = wob; out.cornerIn = C.blocked(p.pos.x, p.pos.z, p.radius - .03);
    C.remove(w1); C.remove(w2);
    // a post (tree trunk) dead ahead: she slides round it
    const post = C.add({ type: 'circle', x: Z.x + 2, z: Z.z + .1, r: .5 });
    H.place(Z.x - 1, Z.z); H.run(120, 1 / 60, 1, 0); out.postPast = p.pos.x - (Z.x + 2); out.postIn = C.blocked(p.pos.x, p.pos.z, p.radius - .03);
    C.remove(post);
    return out;
  });
  check('wall: never inside a slanted wall', r.minD > .45 - .02, { minDist: +r.minD.toFixed(3) });
  check('wall: slides along it when walking in at 45 degrees', r.slide > 3, { slid: +r.slide.toFixed(2) });
  check('wall: sliding is steady (no jitter)', r.jit < .02, { jit: +r.jit.toFixed(4) });
  check('wall: steady in a sharp corner, outside both walls', r.cornerWobble < .01 && !r.cornerIn, { wobble: +r.cornerWobble.toFixed(4), inside: r.cornerIn });
  check('wall: slides round a post in her way', r.postPast > 1 && !r.postIn, { past: +r.postPast.toFixed(2) });
}

// ---------------- water: wading into deep water she swims; in and out with no snap; never stands on the water
if (want('water')) {
  const r = await ev(async () => {
    const g = __g, H = __H, Z = H.zone, p = g.player, W = g.world, out = {};
    H.shape(null);
    // real water: a shore near the start with deep water a few metres off
    let spot = null;
    for (let rr = 20; rr < 500 && !spot; rr += 10) for (let a = 0; a < 48 && !spot; a++) {
      const x = Z.x + Math.sin(a / 48 * 6.283) * rr, z = Z.z + Math.cos(a / 48 * 6.283) * rr;
      if (W.depthAt(x, z) > 1.6) for (let b = 0; b < 16; b++) { const xs = x + Math.sin(b / 16 * 6.283) * 14, zs = z + Math.cos(b / 16 * 6.283) * 14; if (W.depthAt(xs, zs) === 0 && !W.collide.blocked(xs, zs, .6)) { spot = { x: xs, z: zs, dx: (x - xs) / 14, dz: (z - zs) / 14 }; break; } }
    }
    if (!spot) return { none: true };
    g.paused = false; await g.teleport(spot.x, spot.z); await new Promise((r) => setTimeout(r, 2500)); g.paused = true;
    H.place(spot.x, spot.z);
    const rin = H.run(260, 1 / 60, spot.dx, spot.dz), rout = H.run(700, 1 / 60, -spot.dx, -spot.dz), all = rin.concat(rout);
    let jump = 0; for (let i = 1; i < all.length; i++) jump = Math.max(jump, Math.abs(all[i][3] - all[i - 1][3]));
    out.jump = jump; out.swam = rin.some((q, i) => i > 0) && (await Promise.resolve(true));
    // swimming: was she ever floating at the surface (root above the ground by > .4)
    out.float = Math.max(...rin.map((q) => q[3] - q[4])); out.back = W.depthAt(p.pos.x, p.pos.z);
    out.endGap = all[all.length - 1][3] - all[all.length - 1][4]; out.nan = all.some((q) => q.some((v) => !isFinite(v)));
    out.trace = rout.filter((q, i) => i % 40 === 0).map((q) => [+(q[0] - spot.x).toFixed(1), +(q[2] - spot.z).toFixed(1), +q[1].toFixed(2), +W.depthAt(q[0], q[2]).toFixed(2)]);
    // in deep water she is swimming, and her body is at the surface, not on the bottom or on the water
    H.place(spot.x + spot.dx * 14, spot.z + spot.dz * 14); H.run(60, 1 / 60, 0, 0);
    const wl = W.waterLevel(p.pos.x, p.pos.z); out.deepSwim = p.swimming; out.bodyVsSurface = p.rig.root.position.y - wl;
    return out;
  });
  if (r.none) check('water: found a shore to test', false, 'no deep water near the start');
  else {
    check('water: in and out with no snap of her body', r.jump < .3 && !r.nan, { maxJumpPerFrame: +r.jump.toFixed(3) });
    check('water: swims in deep water, body at the surface', r.deepSwim && r.bodyVsSurface < -.3 && r.bodyVsSurface > -.8, { swimming: r.deepSwim, rootBelowSurface: +r.bodyVsSurface.toFixed(2) });
    check('water: back on the shore, feet on the ground', Math.abs(r.endGap) < .02 && r.back < .1, { endGap: +r.endGap.toFixed(4), depth: +r.back.toFixed(2) });
  }
}

// ---------------- mounts: summon, mount, ride (a turn, a wall), dismount, five times over; nothing left behind
if (want('mount')) {
  const r = await ev(async () => {
    const g = __g, H = __H, Z = H.zone, p = g.player, V = g.vehicles, C = g.world.collide, out = { cycles: [] };
    g.paused = false; await g.teleport(Z.x, Z.z); await new Promise((r) => setTimeout(r, 1500)); g.paused = true;
    H.shape((u) => 0, 0);
    const id = 'mount_bronze_warhorse';
    V.giveMount(id, { equip: true, quiet: true });
    const wall = C.add({ type: 'box', x: Z.x, z: Z.z + 9, hw: 8, hd: .3, rot: 0 });
    const horses0 = V.horses.length, kids0 = g.scene.children.length, vis0 = g.scene.children.filter((o) => o.visible).length;
    for (let k = 0; k < 5; k++) {
      H.place(Z.x, Z.z - 4, 0); g.hero.cds && (g.hero.cds.mount_call = 0);
      for (const c in g.hero.cds) g.hero.cds[c] = 0;
      g.cutscene = null; // (the harness clears it every frame, but frames stop while paused: a story line that began just before the pause would hold it)
      const ok = V.callMount(); if (!ok) { out.cycles.push({ called: false }); continue; }
      let seatErr = 0, nan = false, inWall = false, minWall = 9;
      for (let i = 0; i < 240; i++) {
        const t = i / 60, c = H.ctl(t > 1 && t < 2.2 ? .3 : 0, t > .8 ? 1 : 0, { sprint: t > 2 });
        V.control(1 / 60, c); g.time += 1 / 60;
        const hs = p.mounted; if (!hs) break;
        if (V.mountT >= 1 && !V.mountWait) { hs.h.seat.getWorldPosition(H._v ||= new (p.pos.constructor)()); seatErr = Math.max(seatErr, H._v.distanceTo(p.rig.root.position)); }
        if (!isFinite(hs.pos.x + hs.pos.y + hs.pos.z + p.rig.root.position.y)) nan = true;
        const dz = wall.z - hs.pos.z; minWall = Math.min(minWall, Math.abs(dz) - wall.hd);
      }
      const hs = p.mounted; out.mounted = !!hs;
      V.dismount(false);
      for (let i = 0; i < 60; i++) { p.update(1 / 60, H.ctl(0, 0)); V.updateHop(1 / 60); g.time += 1 / 60; }
      const gap = p.rig.root.position.y - g.world.ground(p.pos.x, p.pos.z), tilt = Math.abs(p.rig.root.rotation.x) + Math.abs(p.rig.root.rotation.z);
      out.cycles.push({ seatErr: +seatErr.toFixed(3), nan, minWall: +minWall.toFixed(2), gap: +gap.toFixed(3), tilt: +tilt.toFixed(3), inBox: C.blocked(p.pos.x, p.pos.z, p.radius - .05), mounted: !!p.mounted });
      V.dismiss?.(); for (let i = 0; i < 100; i++) { V.updateLeaving?.(1 / 60); g.time += 1 / 60; } // (sent off: it trots away and is gone)
    }
    C.remove(wall);
    for (let i = 0; i < 240; i++) { g.fx.update?.(1 / 60); for (const f of [g.cfx, g.skillFx]) try { f?.update?.(1 / 60, g.R?.camera); } catch (e) { } }
    out.kids = g.scene.children.filter((o) => o.visible).length - vis0; out.horses = V.horses.length - horses0; out.leaving = V.leaving.length; // (particles are pooled: hidden ones wait in the scene)
    const seen = {}; for (const o of g.scene.children.slice(kids0).filter((o) => o.visible)) { let nm = 0; o.traverse(() => nm++); const k = o.type + ':' + (o.name || '') + ':' + nm + ' nodes'; seen[k] = (seen[k] || 0) + 1; } out.what = seen;
    return out;
  });
  const cy = r.cycles.filter((c) => c.called !== false);
  check('mount: summoned and ridden five times', cy.length === 5, { cycles: r.cycles.length, called: cy.length });
  check('mount: rider stays in the saddle', cy.every((c) => c.seatErr < .02 && !c.nan), cy.map((c) => c.seatErr));
  check('mount: the horse never passes through a wall', cy.every((c) => c.minWall > .3), cy.map((c) => c.minWall));
  check('mount: dismounts clean (on her feet, upright, in the open)', cy.every((c) => Math.abs(c.gap) < .02 && c.tilt < .01 && !c.inBox && !c.mounted), cy.map((c) => [c.gap, c.tilt]));
  check('mount: nothing piles up (mounts sent off are gone, nothing new left in the scene)', r.kids <= 2 && r.horses <= 0 && !r.leaving, { sceneChildrenDelta: r.kids, horses: r.horses, leaving: r.leaving, what: r.what });
}

// ---------------- frame rate: the same run at 60, 30, 20 fps goes as far; hair stays sane; a long stall explodes nothing
if (want('fps')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, out = {};
    H.shape((u) => 0, 0);
    const go = (dt) => {
      H.place(Z.x - 10, Z.z, Math.PI / 2);
      for (const B of p.rig.vbr || []) B.rope.live = false; for (const Q of p.rig.ropes || []) Q.R.live = false;
      const N = Math.round(4 / dt); let dev = 0, nan = false, stretch = 0;
      const rec = H.run(N, dt, 0, 0, {}, (i) => { const t = i * dt, f = Math.floor(t / .8) % 2 ? -1 : 1; return [f * Math.cos(t * .7), f * Math.sin(t * .7), { sprint: true }]; });
      // (sampled once at the end and along the way)
      for (const B of p.rig.vbr || []) { const P = B.rope.p, Rr = B.rope.r; for (let k = 1; k < P.length; k++) { if (!isFinite(P[k].x + P[k].y + P[k].z)) nan = true; dev = Math.max(dev, P[k].distanceTo(Rr[k])); stretch = Math.max(stretch, P[k].distanceTo(P[k - 1]) / (B.rope.link * (B.rope.scale?.() || 1))); } }
      const e = rec[rec.length - 1]; return { x: e[0], z: e[2], dev, nan, stretch };
    };
    // a deviation sampled every frame for the braids at each rate
    const devRun = (dt) => {
      H.place(Z.x - 10, Z.z, Math.PI / 2); for (const B of p.rig.vbr || []) B.rope.live = false;
      let dev = 0, nan = false; const N = Math.round(4 / dt);
      for (let i = 0; i < N; i++) {
        const t = i * dt, f = Math.floor(t / .8) % 2 ? -1 : 1; H.run(1, dt, f * Math.cos(t * .7), f * Math.sin(t * .7), { sprint: true });
        for (const B of p.rig.vbr || []) { const P = B.rope.p, Rr = B.rope.r; for (let k = 1; k < P.length; k++) { if (!isFinite(P[k].x + P[k].y + P[k].z)) nan = true; dev = Math.max(dev, P[k].distanceTo(Rr[k])); } }
      }
      return { dev, nan };
    };
    const a = go(1 / 60), b = go(1 / 30), c = go(1 / 20);
    out.d30 = Math.hypot(a.x - b.x, a.z - b.z); out.d20 = Math.hypot(a.x - c.x, a.z - c.z);
    out.dev60 = devRun(1 / 60); out.dev30 = devRun(1 / 30); out.dev20 = devRun(1 / 20);
    // a stall: a rope stepped with a 5 s frame, and with a zero frame, stays finite and laid out
    const R = __R.makeRope({ n: 8, link: .08, anchor: (o) => o.set(0, 2, 0), rest: (i, o) => o.set(0, 2 - i * .08, -.05) });
    __R.stepRope(R, 1 / 60); __R.stepRope(R, 5); __R.stepRope(R, 0); __R.stepRope(R, NaN);
    out.stall = R.p.every((q) => isFinite(q.x + q.y + q.z)) && R.p[7].distanceTo(R.p[0]) < .8;
    return out;
  });
  check('fps: the same run ends in the same place at 60, 30 and 20 fps (36 m of running)', r.d30 < .5 && r.d20 < .6, { d30: +r.d30.toFixed(3), d20: +r.d20.toFixed(3) });
  check('fps: braids stay within reach at 60/30/20 fps', [r.dev60, r.dev30, r.dev20].every((q) => !q.nan && q.dev < .45), { dev60: +r.dev60.dev.toFixed(3), dev30: +r.dev30.dev.toFixed(3), dev20: +r.dev20.dev.toFixed(3) });
  check('fps: a long stall or a zero frame breaks no rope', r.stall, '');
}

// ---------------- weapons: every grip stays on its hand through swings and swaps; a pair is two models; no duplicates
if (want('weapons')) {
  const r = await ev(async () => {
    const g = __g, H = __H, Z = H.zone, p = g.player, rig = p.rig, out = { styles: {} };
    const { WEAPONS } = await import('./js/weapons.js');
    const by = {}; for (const w of Object.values(WEAPONS)) if (!by[w.style] && !w.forged) by[w.style] = w.id;
    const ids = Object.values(by); out.ids = ids;
    g.townPeace = false; H.shape((u) => 0, 0);
    const count = () => { let n = 0; rig.root.traverse((o) => { if (o.userData?.weapon && o.parent && !o.parent.userData?.weapon) n++; }); return n; };
    for (let k = 0; k < 3; k++) for (const id of ids) {
      g.hero.level = Math.max(g.hero.level, 40); p.equip(id); H.place(Z.x, Z.z);
      const n = count(), pair = !!(rig.weaponR && rig.weaponL);
      // her grip: the weapon's place and turn in the hand's own frame (a polearm's hands slide along its haft: gripZ)
      let drift = 0;
      const rel0 = []; for (const w of [rig.weaponR, rig.weaponL]) if (w) rel0.push([w, w.parent, w.position.clone(), w.quaternion.clone()]);
      for (let i = 0; i < 70; i++) {
        H.run(1, 1 / 60, 0, 0, { attack: i % 12 === 0 });
        for (const [w, par, p0, q0] of rel0) { if (w.parent !== par) drift = 9; drift = Math.max(drift, Math.hypot(w.position.x - p0.x, w.position.y - p0.y), w.quaternion.angleTo(q0)); }
      }
      const S = out.styles[id] ||= { n: 0, pair, drift: 0, onHands: true, style: g.hero.W?.style };
      S.n = Math.max(S.n, n); S.drift = Math.max(S.drift, drift);
      const up = (o, t) => { for (; o; o = o.parent) if (o === t) return true; return false; };
      if (rig.weaponR && !up(rig.weaponR, rig.handR)) S.onHands = false;
      if (rig.weaponL && !up(rig.weaponL, rig.handL)) S.onHands = false;
      if (pair && rig.weaponR === rig.weaponL) S.onHands = false;
    }
    return out;
  });
  const S = Object.entries(r.styles);
  check('weapons: one model per hand after 3 rounds of swaps (no duplicates)', S.every(([, s]) => s.n <= 2 && s.n >= 1), S.map(([id, s]) => `${s.style}:${s.n}`).join(' '));
  check('weapons: every weapon stays rigid on its hand through the swings', S.every(([, s]) => s.drift < .002 && s.onHands), S.map(([id, s]) => `${s.style}:${s.drift.toFixed(4)}`).join(' '));
  check('weapons: a dual pair is two separate models, one per hand', S.some(([, s]) => s.style === 'dual' && s.pair), '');
}

// ---------------- wind: one shared wind; a storm blows harder and moves loose cloth more than a breeze
if (want('wind')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, WIND = __WIND, out = {};
    H.shape((u) => 0, 0);
    // the rope itself: the same hanging rope in still air, a breeze and a storm
    const tip = (s) => {
      const keep = { ax: WIND.ax, az: WIND.az, s: WIND.s }; WIND.ax = WIND.x * s * 14; WIND.az = WIND.z * s * 14; WIND.s = s;
      const R = __R.makeRope({ n: 8, link: .08, k: 260, damp: 16, anchor: (o) => o.set(0, 2, 0), rest: (i, o) => o.set(0, 2 - i * .08, 0) });
      for (let i = 0; i < 180; i++) __R.stepRope(R, 1 / 60);
      Object.assign(WIND, keep); return Math.hypot(R.p[7].x, R.p[7].z);
    };
    out.calm = tip(0); out.breeze = tip(.3); out.storm = tip(1.1);
    // the game's wind: a shower brings it up (wind.js eases toward its level), one direction for everyone
    const keep = { ...WIND, shader: WIND.shader }, rain0 = g.world.sky.rain, upd = (n) => { for (let i = 0; i < n; i++) __WINDM.updateWind(g, 1 / 30); };
    g.world.sky.rain = 0; upd(900); out.dry = WIND.base; g.world.sky.rain = 1; upd(900); out.wet = WIND.base; out.trees = !!WIND.shader.value && Math.abs(WIND.shader.value.z - WIND.s) < 1e-6; g.world.sky.rain = rain0; Object.assign(WIND, keep);
    out.dirOk = Math.abs(Math.hypot(WIND.x, WIND.z) - 1) < 1e-6;
    return out;
  });
  check('wind: a rope hangs straight in still air', r.calm < .005, { tip: +r.calm.toFixed(4) });
  check('wind: a breeze moves it a little, a storm more (and not wildly)', r.breeze > r.calm + .005 && r.storm > r.breeze * 2 && r.storm < .25, { breeze: +r.breeze.toFixed(3), storm: +r.storm.toFixed(3) });
  check('wind: a shower brings a stronger wind', r.wet > r.dry + .4, { dry: +r.dry.toFixed(2), wet: +r.wet.toFixed(2) });
  check('wind: one shared direction, fed to the trees and the grass', r.dirOk && r.trees, '');
}


// ---------------- feet: while a foot is down it stays put (its ground speed against hers), on the flat and on a slope
if (want('feet')) {
  const r = await ev(() => {
    const g = __g, H = __H, Z = H.zone, p = g.player, rig = p.rig, V3 = p.pos.constructor, out = {};
    g.townPeace = false;
    const ank = (K) => K.localToWorld(new V3(0, -.342, 0));
    const go = (o, secs, slope) => {
      H.shape(slope ? (u) => u * slope : (u) => 0, 0); H.place(Z.x - 15, Z.z, Math.PI / 2);
      for (let i = 0; i < 30; i++) H.run(1, 1 / 60, 1, 0, o);
      const S = []; let prev = null; const dt = 1 / 60;
      for (let i = 0; i < secs * 60; i++) {
        const px = p.pos.x, pz = p.pos.z; H.run(1, dt, 1, 0, o); rig.root.updateMatrixWorld(true);
        const a = ank(rig.kneeL), b = ank(rig.kneeR), gy = (q) => g.world.ground(q.x, q.z);
        // (a foot is down in the middle of its contact: the gait's own phase if the rig has one, else the lowest frames)
        const G = rig._gait, ph = rig.phase, dn = (u) => G ? Math.abs(Math.atan2(Math.sin(u), Math.cos(u))) < Math.PI * G.D * .8 : null;
        if (prev) S.push({ bv: Math.hypot(p.pos.x - px, p.pos.z - pz) / dt, l: [Math.hypot(a.x - prev[0].x, a.z - prev[0].z) / dt, a.y - gy(a), dn(ph)], r: [Math.hypot(b.x - prev[1].x, b.z - prev[1].z) / dt, b.y - gy(b), dn(ph + Math.PI)] });
        prev = [a, b];
      }
      const body = S.reduce((s, q) => s + q.bv, 0) / S.length;
      let n = 0, sum = 0, hmin = 9, hdown = [];
      for (const side of ['l', 'r']) { const lo = Math.min(...S.map((q) => q[side][1])); hmin = Math.min(hmin, lo); for (const q of S) if (q[side][2] ?? q[side][1] < lo + .012) { n++; sum += q[side][0]; hdown.push(q[side][1]); } }
      return { body: +body.toFixed(2), footDown: +(sum / n).toFixed(2), slide: +(sum / n / body).toFixed(3), down: +(n / S.length / 2).toFixed(2), ankleOverGround: +(hdown.reduce((a, b) => a + b, 0) / hdown.length).toFixed(3) };
    };
    out.walk = go({}, 2.5); out.run = go({ sprint: true }, 1.6); out.guard = go({ block: true }, 2.5);
    out.up = go({}, 2, .5); out.flat = go({}, 2);
    return out;
  });
  for (const k of ['walk', 'run', 'guard']) check(`feet: a foot down stays put at a ${k} (slides < 15% of her speed)`, r[k].slide < .15, r[k]);
  check('feet: on a 27-degree slope her feet stand on it like on the flat', Math.abs(r.up.ankleOverGround - r.flat.ankleOverGround) < .04 && r.up.slide < .2, { up: r.up, flat: r.flat });
}

// ---------------- leaks: repeated equips and mounts leave the scene, the updaters and the fx as they were
if (want('leak')) {
  const r = await ev(() => {
    const g = __g, H = __H, p = g.player;
    const n0 = g.scene.children.length, u0 = g.updaters.length;
    const w0 = g.hero.weapon; for (let i = 0; i < 20; i++) p.equip(w0);
    let meshes = 0; p.rig.root.traverse((o) => { if (o.isMesh) meshes++; });
    for (let i = 0; i < 20; i++) p.equip(w0);
    let meshes2 = 0; p.rig.root.traverse((o) => { if (o.isMesh) meshes2++; });
    return { scene: g.scene.children.length - n0, updaters: g.updaters.length - u0, meshes, meshes2 };
  });
  check('leak: re-equipping 40 times adds nothing to her rig or the scene', r.meshes2 === r.meshes && r.scene <= 0 && r.updaters <= 0, r);
}

await ev(() => { const g = __g; for (const c of __H.off) c.off = false; g.paused = false; });
const pass = results.filter((q) => q.ok).length;
console.log(`PHYSICS ${pass}/${results.length} PASS`);
console.log('ERRORS', errors.length);
await browser.close();
process.exit(pass === results.length && !errors.length ? 0 : 1);
