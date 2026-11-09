// Roy 29.10: "When you go into the sea with wings, you just get stuck. If you enter the water with wings, the wings should
// fold nicely, and you can still swim." Runs the real game in headless Chromium, campaign and online (offline play), with
// V stepped by hand at 60 fps (g.paused, as tests/r33_physics.mjs) so results do not hang on the machine's speed:
//   1. wearing flight wings (Harpy's Mantle) she walks off the shore into the sea: swimming within a few seconds, no hover
//   2. in the water she swims: forward (her position moves), turns (her facing follows), and she can swim back out
//   3. the wings fold in ~.3 s, flat along her back (tips down past her hips), and stay still there (no beat, no flutter);
//      no part of a wing comes in front of her back
//   4. the bug itself: a skill still running as she comes into deep water (a dash, cast at the edge) used to freeze her there
//      for good, hovering; now the water ends it and she swims on
//   5. back on the shore the wings open again and she hovers on them
//   6. small wings (Stymphalian Pinions, for show) fold in the water too, no flutter
//   7. online: another player's figure (online/avatars.js) swimming with wings has them folded, and open again on land
//   PORT=9811 node tests/wings_swim.mjs [campaign|online]     (a static server serving this folder on PORT)
// Prints one line per check and "WINGS SWIM: n passed, m failed"; exits 1 on any failure.
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const PORT = +(process.env.PORT || 9811), only = process.argv[2];
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

async function run(online) {
  const tag = online ? 'online' : 'campaign';
  const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await ctx.route('**/*', (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(r.request().url()) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=80&god=1&story=ch2&place=elaia&hour=11&lang=en${online ? '&mode=online' : ''}`);
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 300000 });
  await page.waitForTimeout(2000);
  // ---- harness: a shore with open deep water past it, no rock in the way; V stepped by hand
  const found = await page.evaluate(async () => {
    const g = __g, W = g.world, p = g.player;
    window.__C = await import('/js/catalog.js'); window.__SK = await import('/js/skills.js'); window.__T = await import('/js/three.module.min.js');
    setInterval(() => { for (const e of g.enemies) if (!e.dead) { e.dead = true; e.rig?.root?.removeFromParent(); } }, 200);
    let spot = null; const Z = p.pos.clone();
    const clear = (x, z, dx, dz, n) => { for (let i = 0; i <= n; i++) if (W.collide.blocked(x + dx * i, z + dz * i, .8)) return false; return true; };
    for (let rr = 0; rr < 1500 && !spot; rr += 10) for (let a = 0; a < 48 && !spot; a++) {
      const x = Z.x + Math.sin(a / 48 * 6.283) * rr, z = Z.z + Math.cos(a / 48 * 6.283) * rr;
      if (W.depthAt(x, z) > 2) for (let b = 0; b < 16; b++) { const dx = Math.sin(b / 16 * 6.283), dz = Math.cos(b / 16 * 6.283), xs = x + dx * 14, zs = z + dz * 14; if (W.depthAt(xs, zs) === 0 && !g.townAt?.(xs, zs, 30) && clear(xs, zs, -dx, -dz, 30) && W.depthAt(xs - dx * 30, zs - dz * 30) > 2) { spot = { x: xs, z: zs, dx: -dx, dz: -dz }; break; } }
    }
    if (!spot) return null;
    await g.teleport(spot.x, spot.z); await new Promise((r) => setTimeout(r, 2500));
    g.paused = true; g.updaters.push({ fn: () => { g.cutscene = null; } });
    const ctl = (mx, my) => ({ move: { x: mx, y: my }, attack: false, dodge: false, block: false, aim: null, sprint: false, attackHeld: false, attackCancel: false });
    const H = window.__H = {
      spot,
      wear(id) { const h = g.hero; __C.resolve(id); if (!h.gearOwned.includes(id)) h.gearOwned.push(id); h.wear(id); p.wearGear(); },
      home() { p.pos.set(spot.x, 0, spot.z); p.snapGround(); p.facing = Math.atan2(spot.dx, spot.dz); p._vert = null; p.swimming = false; for (let i = 0; i < 90; i++) H.step(0, 0); },
      step(mx, my) { p.update(1 / 60, ctl(mx, my)); g.time += 1 / 60; },
      // n frames along (mx, my); stop(i) ends it early; returns the frames run
      go(n, mx, my, stop) { let i = 0; for (; i < n; i++) { H.step(mx, my); if (stop?.(i)) { i++; break; } } return i; },
      wings: () => p.rig.wings.map((w) => [w.userData.wing, w.rotation.y, w.rotation.z]),
      fold(r = p.rig) { return Math.max(...r.wings.map((w) => { const s = w.userData.wing; return Math.max(Math.abs(w.rotation.y - s * .2), Math.abs(w.rotation.z + s * 1.45)); })); },
      // the furthest forward any wing vertex comes in her torso's frame (+z is her front; her back is at about -.12)
      front(r = p.rig) {
        r.root.updateMatrixWorld(true); const inv = new __T.Matrix4().copy(r.torso.matrixWorld).invert(), v = new __T.Vector3(), m = new __T.Matrix4(); let z = -9;
        for (const w of r.wings) w.traverse((o) => { const a = o.isMesh && !o.userData.outline && o.geometry?.attributes?.position; if (!a) return; m.multiplyMatrices(inv, o.matrixWorld); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); z = Math.max(z, v.z); } });
        return z;
      },
    };
    return spot;
  });
  ok(`${tag}: found a shore with open sea past it`, !!found, found || '');
  if (!found) { await ctx.close(); return; }

  // ---- 1-3: flight wings, into the sea
  const r1 = await page.evaluate(() => {
    const H = __H, g = __g, p = g.player, S = H.spot, out = {};
    H.wear('sa_harpy_mantle'); H.home();
    out.hoverDry = p.rig.hovering; out.flight = p.rig.wingFlight;
    out.toSwim = H.go(900, S.dx, S.dz, () => p.swimming) / 60; out.swim = p.swimming;
    // the fold: frames until the wings are within .02 rad of their place, and how far it has come by .1 s
    let fr = 0, at6 = null; for (; fr < 120; fr++) { H.step(S.dx, S.dz); if (fr === 5) at6 = p.rig._wsw; if (H.fold() < .02) break; }
    out.foldS = (fr + 1) / 60; out.at6 = at6; out.hovWet = p.rig.hovering; out.wsw = p.rig._wsw;
    // swimming on: 2 s forward, then a turn of 90 degrees for 1.5 s
    H.go(20, S.dx, S.dz); const a = p.pos.clone(); let still = 0; const w0 = H.wings(); let front = -9;
    for (let i = 0; i < 120; i++) { H.step(S.dx, S.dz); still = Math.max(still, ...H.wings().map((w, k) => Math.max(Math.abs(w[1] - w0[k][1]), Math.abs(w[2] - w0[k][2])))); if (i % 20 === 0) front = Math.max(front, H.front()); }
    out.fwd = Math.hypot(p.pos.x - a.x, p.pos.z - a.z); out.still = still; out.front = front; out.swim2 = p.swimming;
    const f0 = p.facing, b = p.pos.clone(); H.go(90, S.dz, -S.dx);
    out.turn = Math.abs(Math.atan2(Math.sin(p.facing - f0), Math.cos(p.facing - f0))); out.side = Math.hypot(p.pos.x - b.x, p.pos.z - b.z);
    out.skill = p.anim.skill?.id; out.tilt = p._tilt;
    // ---- 5: back out onto the shore
    out.outS = H.go(1500, -S.dx, -S.dz, () => !p.swimming && g.world.depthAt(p.pos.x, p.pos.z) < .3) / 60; out.dry = !p.swimming;
    let k = 0; for (; k < 90; k++) { H.step(0, 0); if (p.rig._wsw === 0 && p.rig.hovering) break; }
    out.openS = (k + 1) / 60; H.go(60, 0, 0); out.hovBack = p.rig.hovering; out.wswBack = p.rig._wsw; out.openFold = H.fold();
    return out;
  });
  ok(`${tag}: flight wings hover her on dry land`, r1.hoverDry && r1.flight, { hovering: r1.hoverDry, flight: r1.flight });
  ok(`${tag}: walking into the sea she is swimming within 8 s`, r1.swim && r1.toSwim < 8, { seconds: +r1.toSwim.toFixed(2) });
  ok(`${tag}: in the water no hover, the swim pose`, !r1.hovWet && r1.skill === 'swim' && r1.tilt > 1.2, { hovering: r1.hovWet, skill: r1.skill, tilt: +(r1.tilt || 0).toFixed(2) });
  ok(`${tag}: the wings fold in about .3 s (an eased fold, not a snap)`, r1.foldS >= .2 && r1.foldS <= .5 && r1.at6 > 0 && r1.at6 < .6 && r1.wsw === 1, { foldSeconds: +r1.foldS.toFixed(2), at100ms: +(r1.at6 || 0).toFixed(2) });
  ok(`${tag}: folded flat along her back: no wing vertex in front of her back`, r1.front < -.08, { furthestForward: +r1.front.toFixed(3) });
  ok(`${tag}: folded wings stay still while she swims (no beat, no flutter)`, r1.still < .005, { maxChange: +r1.still.toFixed(4) });
  ok(`${tag}: she swims forward (2 s)`, r1.swim2 && r1.fwd > 1.5, { metres: +r1.fwd.toFixed(2) });
  ok(`${tag}: she turns and swims the new way`, r1.turn > 1.2 && r1.side > 1, { turn: +r1.turn.toFixed(2), metres: +r1.side.toFixed(2) });
  ok(`${tag}: she swims back out onto the shore`, r1.dry && r1.outS < 25, { seconds: +r1.outS.toFixed(2) });
  ok(`${tag}: out of the water the wings open and she hovers again`, r1.hovBack && r1.wswBack === 0 && r1.openS < .8 && r1.openFold > .3, { openSeconds: +r1.openS.toFixed(2), hovering: r1.hovBack });

  // ---- 4: into the water mid-skill (the freeze)
  const r4 = await page.evaluate(() => {
    const H = __H, g = __g, p = g.player, h = g.hero, S = H.spot, out = {};
    H.home();
    const id = h.skills.find((k) => k === 'dash') || h.skills[0];
    H.go(900, S.dx, S.dz, () => g.world.depthAt(p.pos.x, p.pos.z) > .98);
    h.cds[id] = 0; h.mp = h.maxMp; out.id = id; out.cast = __SK.castSkill(g, id); out.skillT0 = p.skillT;
    const a = p.pos.clone(); H.go(120, S.dx, S.dz);
    out.swim = p.swimming; out.skillT = p.skillT; out.moved = Math.hypot(p.pos.x - a.x, p.pos.z - a.z); out.hov = p.rig.hovering; out.fold = H.fold();
    H.go(1500, -S.dx, -S.dz, () => !p.swimming && g.world.depthAt(p.pos.x, p.pos.z) < .3); H.go(60, 0, 0);
    return out;
  });
  ok(`${tag}: a skill cast at the water's edge (${r4.id})`, r4.cast && r4.skillT0 >= 0, { cast: r4.cast, skillT: r4.skillT0 });
  ok(`${tag}: ...the water ends it: she swims on, wings folded, not frozen hovering`, r4.swim && r4.skillT < 0 && r4.moved > 1.5 && !r4.hov && r4.fold < .02, { skillT: r4.skillT, metres: +r4.moved.toFixed(2), hovering: r4.hov, fold: +r4.fold.toFixed(3) });

  // ---- 6: small wings (for show): they fold too, and do not flutter in the water
  const r6 = await page.evaluate(() => {
    const H = __H, g = __g, p = g.player, S = H.spot, out = {};
    H.wear('sa_stymphalian_pinions'); H.home(); out.flight = p.rig.wingFlight; out.n = p.rig.wings.length;
    H.go(900, S.dx, S.dz, () => p.swimming); H.go(40, S.dx, S.dz);
    const w0 = H.wings(); let still = 0; for (let i = 0; i < 60; i++) { H.step(S.dx, S.dz); still = Math.max(still, ...H.wings().map((w, k) => Math.max(Math.abs(w[1] - w0[k][1]), Math.abs(w[2] - w0[k][2])))); }
    out.swim = p.swimming; out.fold = H.fold(); out.still = still; out.front = H.front();
    H.go(1500, -S.dx, -S.dz, () => !p.swimming && g.world.depthAt(p.pos.x, p.pos.z) < .3); H.go(60, 0, 0); out.openFold = H.fold();
    return out;
  });
  ok(`${tag}: small wings fold flat in the water and keep still`, r6.n > 0 && r6.flight === false && r6.swim && r6.fold < .02 && r6.still < .005 && r6.front < -.08, r6);
  ok(`${tag}: ...and open again (half open, for show) on land`, r6.openFold > .3, { openFold: +r6.openFold.toFixed(2) });

  // ---- 7: online, another player's figure
  if (online) {
    const r7 = await page.evaluate(async () => {
      const g = __g, p = g.player, S = __H.spot, { createAvatars } = await import('/js/online/avatars.js');
      const t0 = performance.now(), P = { character_id: 'other', appearance: {}, gear: { back: 'sa_harpy_mantle' }, zone: 'z', seenAt: t0 };
      const rt = { players: () => new Map([['other', P]]), serverNow: () => performance.now(), zonesNear: () => ['z'], RT: { stale: 1e9 }, hooks: {} };
      const av = createAvatars(g, rt), out = {};
      const wet = { x: S.x + S.dx * 24, z: S.z + S.dz * 24 }, dry = { x: S.x - S.dx * 2, z: S.z - S.dz * 2 };
      let T = performance.now() - 2000, last = 0;
      const feed = (at, anim, secs) => { for (let i = 0; i < secs * 60; i++) { T += 1000 / 60; P.seenAt = performance.now(); if (T - last > 100) { rt.hooks.onState('other', { t: T, x: at.x, z: at.z, y: anim === 'swim' ? (g.world.waterLevel(at.x, at.z) ?? 0) - .55 : null, ry: 0, anim }); last = T; } av.update(1 / 60); } };
      // (serverNow runs on the clock: the feed is laid down ahead of it, then the figure is stepped through it)
      rt.serverNow = () => T + 300;
      feed(dry, 'idle', 1.5); const a = av.get('other'); out.has = !!a; out.wings = a?.rig.wings.length; out.hovDry = a?.rig.hovering;
      feed(wet, 'swim', 1.5); out.wsw = a.rig._wsw; out.hovWet = a.rig.hovering; out.fold = __H.fold(a.rig); out.front = __H.front(a.rig);
      feed(dry, 'idle', 2); out.wswDry = a.rig._wsw; out.hovBack = a.rig.hovering; out.openFold = __H.fold(a.rig);
      av.clear(); return out;
    });
    ok('online: another player with wings is drawn with them, hovering on land', r7.has && r7.wings > 0 && r7.hovDry, r7);
    ok('online: swimming, the other player\'s wings fold flat on her back (no hover)', r7.wsw === 1 && !r7.hovWet && r7.fold < .02 && r7.front < -.08, { wsw: r7.wsw, hovering: r7.hovWet, fold: +r7.fold.toFixed(3), front: +r7.front.toFixed(3) });
    ok('online: back on land her wings open and she hovers again', r7.wswDry === 0 && r7.hovBack && r7.openFold > .3, { wsw: r7.wswDry, hovering: r7.hovBack });
  }
  ok(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).map((e) => e.slice(0, 200)));
  await ctx.close();
}

if (only !== 'online') await run(false);
if (only !== 'campaign') await run(true);
await browser.close();
console.log(`WINGS SWIM: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
