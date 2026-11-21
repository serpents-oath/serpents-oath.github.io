// run173 (Roy 14.11): "the run again with shorter times: after 3 seconds of continuous walking the animation of reaching the full
// run starts; the full run 90% of today's speed; and the walk -> full run animation 20% shorter". Real game in headless
// Chromium, the campaign, W held on open level ground, everything timed with the game's own clock (g.time):
//   - the ramp (autoK leaving 1) starts 3.0 s after she starts walking (was 4.5), by her run clock and by game time since W
//   - the ramp reaches its top 3.6 s after it starts (was 4.5: x .8); the run look (anim.run, the stride cadence) starts with it
//   - the top auto-run measured over the last 1.2 s is 9.409 m/s = .9 x 10.4544 (the old top); the walk before it 6.207 (unchanged)
//   - the feet keep to the ground speed (models.js gaitPhase's speed estimate x the rig's scale = her measured speed: no sliding)
//   - the weapon trail still comes at 81.5% of the ramp; a stop of more than .3 s still ends the streak (both unchanged)
// movefeel (Roy 19.11): the full run is 1.3 x the walk (8.069 m/s, was 9.409); WASD walk her the screen's way (W up, A left, S down,
// D right) and the mouse only sets where she faces: with the cursor to her right, D is forward, A a backpedal, W / S strafes, all at
// one pace, and any of them builds the run.
// motion221 (Roy 21.11): she faces the cursor only while she attacks or holds the attack button: walking with the keys alone she
// faces the way she walks (W / A / S / D: up / left / down / right, forward), standing she does not turn to the cursor; with the
// mouse button held (no blow: the press already struck; the campaign's charge kept off for the check) she faces the cursor, A
// is a backpedal, W / S strafes, and every way still builds the run.
//   PORT=9873 PW_CORE=/opt/node-tools/node_modules/playwright-core/index.mjs node tests/run173.mjs   (serves this folder itself)
import { ok, tally, serve, browserUp, openGame, quiet, ROOT } from './jobs_testkit.mjs';
import { AUTO_RUN } from '../js/runblend.js';

const PORT = +(process.env.PORT || 9873);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const OLD_TOP = 10.4544, OLD_WAIT = 4.5, OLD_RAMP = 4.5, RUN_K = 1.3; // (movefeel: top = 1.3 x the walk)
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, q: '&dx=45&dz=10', label: 'campaign', w: 960, h: 540 });
  await quiet(page);
  await page.evaluate(() => { const g = __g; g.player.st = g.player.stMax = 1e6; g.godmode = true; });
  const wait = (s) => page.evaluate((s) => new Promise((r) => { const g = __g, t0 = g.time; const f = () => (g.time - t0 >= s ? r() : setTimeout(f, 20)); f(); }), s);
  // her track while W is held for `s` game seconds; W goes down inside the same evaluate's first frame, so t is game time since W.
  // Rows: [t, x, z, autoK, runT, trail, animRun, gaitV (m/s), jumped]. `loop`: put back at the line's start every 12 m (the run's clock goes on)
  const track = (s, loop) => page.evaluate(([s, loop]) => new Promise((r) => {
    const g = __g, p = g.player, out = []; let t0 = null;
    const f = () => {
      if (t0 === null) t0 = g.time;
      let j = false; if (Math.hypot(p.pos.x - loop.x, p.pos.z - loop.z) > 12) { p.pos.set(loop.x, g.world.ground(loop.x, loop.z), loop.z); j = true; }
      const G = p.rig?._gait, sc = p.rig?.root?.scale?.y || 1;
      out.push([g.time - t0, p.pos.x, p.pos.z, p.autoK, p.runT, !!p.anim.trail, !!p.anim.run, G ? G.v * sc : NaN, j]);
      if (g.time - t0 >= s) r(out); else setTimeout(f, 15);
    }; f();
  }), [s, loop]);
  const speedOver = (T, a, b) => { let d = 0, t = 0, back = -9; for (let i = 1; i < T.length; i++) { const q = T[i], o = T[i - 1]; if (q[8]) back = q[0]; if (o[0] < a || q[0] > b || q[0] - back < .4) continue; t += q[0] - o[0]; d += Math.hypot(q[1] - o[1], q[2] - o[2]); } return t > 0 ? d / t : 0; };
  const gaitOver = (T, a, b) => { let s = 0, n = 0, back = -9; for (const q of T) { if (q[8]) back = q[0]; if (q[0] < a || q[0] > b || q[0] - back < .5 || !(q[7] === q[7])) continue; s += q[7]; n++; } return n ? s / n : NaN; };
  await page.mouse.move(480, 400); await page.locator('body').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
  // open, level ground ahead of the camera (as tests/move154_movement.mjs openLine)
  const openLine = (len, skip) => page.evaluate(([len, skip]) => {
    const g = __g, p = g.player, W = g.world, y = g.cam.yawCur, fx = Math.sin(y), fz = Math.cos(y);
    const good = (x0, z0) => { const h0 = W.ground(x0, z0); if (!(h0 > -50)) return false; for (let d = 0; d <= len; d += 2) { const x = x0 + fx * d, z = z0 + fz * d, h = W.ground(x, z); if (!(Math.abs(h - h0) < Math.max(.6, d * .015)) || W.collide?.blocked?.(x, z, .6) || g.townAt?.(x, z) || (W.depthAt?.(x, z) > 0)) return false; } return true; };
    for (let r = 0; r < 1200; r += 40) for (let a = 0; a < 6.28; a += r ? 20 / r : 7) { const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r; if (skip.some((q) => Math.hypot(q.x - x, q.z - z) < 30)) continue; if (good(x, z)) { p.pos.set(x, W.ground(x, z), z); p.snapGround?.(); return { x, z }; } }
    return null;
  }, [len, skip]);

  // the timing runs walk W along the camera's forward line (openLine): the aim-relative keys (below) off for them
  await page.evaluate(() => { __g.aimRel.on = false; });
  const C = await page.evaluate(async () => { const R = await import('/js/runblend.js'); return { wait: R.AUTO_RUN.wait, ramp: R.AUTO_RUN.ramp, top: R.BASE_SPEED * R.AUTO_RUN.max, base: R.BASE_SPEED, sprint: R.BASE_SPEED * R.SPRINT_CAMPAIGN }; });
  ok(`constants: wait 3 s (was ${OLD_WAIT}), ramp 3.6 s (${OLD_RAMP} x .8), top ${C.top.toFixed(4)} m/s (1.3 x the walk, movefeel), walk and Shift sprint unchanged`,
    C.wait === 3 && near(C.ramp, OLD_RAMP * .8, 1e-9) && near(C.top, C.base * RUN_K, 1e-6) && near(C.base, 6.2073, 1e-6) && near(C.sprint, 8.91, 1e-6), C);

  let T = null, walk = 0, top = 0; const skip = [];
  for (let i = 0; i < 4; i++) {
    const spot = await openLine(40, skip); if (!spot) break; skip.push(spot);
    await wait(1.2);
    await page.keyboard.down('w'); T = await track(8, spot); await page.keyboard.up('w'); await wait(1);
    walk = speedOver(T, .8, 2.8); top = speedOver(T, 6.8, 8);
    if (walk > 5 && top > 5) break; // (else something stood in her way: the next line)
  }
  ok('open level ground found', !!T && walk > 5);
  const start = T.findIndex((q) => q[3] > 1.001), topI = T.findIndex((q) => q[3] >= AUTO_RUN.max - 1e-3), trailI = T.findIndex((q) => q[5]);
  const S = T[start], P = T[start - 1], X = T[topI];
  const tStart = S && P ? (P[0] + S[0]) / 2 : NaN, rampLen = X && S ? X[0] - tStart : NaN, frame = S && P ? S[0] - P[0] : 1;
  console.log(`      (frames ~${(T[T.length - 1][0] / T.length * 1000).toFixed(0)} ms; ramp start game t ${tStart.toFixed(3)} s, runT ${S?.[4].toFixed(3)}; top at game t ${X?.[0].toFixed(3)})`);
  ok(`the ramp starts ${tStart.toFixed(2)} s (game time) after W, run clock ${S?.[4].toFixed(2)} s (3.0, was 4.5)`, near(tStart, 3, .15 + frame) && near(S?.[4], 3, .1 + frame), { tStart, runT: S?.[4] });
  ok(`no ramp before it: autoK 1 for the first 3 s`, T.filter((q) => q[0] < 2.9).every((q) => q[3] <= 1.001));
  // (both ends are read 1e-3 inside the smoothstep: with a top of 1.3 that is e0 ~ .033 of the ramp at each end, so the measured length is ramp x (1 - 2 e0))
  let e0 = 0; for (let k = 0; k < 60; k++) e0 += ((1e-3 / (AUTO_RUN.max - 1)) - (3 * e0 * e0 - 2 * e0 ** 3) > 0 ? 1 : -1) * .5 ** (k + 2) * 2;
  const rampSeen = AUTO_RUN.ramp * (1 - 2 * e0);
  ok(`the ramp is at its top ${rampLen.toFixed(2)} s after it starts (3.6, was 4.5; ${rampSeen.toFixed(2)} between the 1e-3 marks)`, near(rampLen, rampSeen, .15 + frame), rampLen);
  ok(`the run look starts with the ramp (anim.run from autoK > 1, not before)`, S?.[6] === true && T.filter((q) => q[0] < 2.9).every((q) => !q[6]));
  ok(`walk before the ramp ${walk.toFixed(3)} m/s (6.207, unchanged)`, near(walk, 6.2073, .2), walk);
  ok(`full run measured over 1.2 s: ${top.toFixed(3)} m/s = ${(top / walk).toFixed(3)} x the walk (1.3, movefeel)`, near(top, 6.2073 * RUN_K, .3), top);
  const gW = gaitOver(T, .8, 2.8), gT = gaitOver(T, 6.8, 8);
  ok(`the stride follows the ground speed (gait ${gW.toFixed(2)} / ${gT.toFixed(2)} m/s vs ${walk.toFixed(2)} / ${top.toFixed(2)})`, near(gW, walk, .5) && near(gT, top, .6), { gW, gT });
  const trailK = 1 + (AUTO_RUN.max - 1) * .815;
  ok(`the weapon trails from autoK ${T[trailI]?.[3].toFixed(3)} (81.5% of the ramp: ${trailK.toFixed(3)})`, trailI > 0 && T[trailI][3] >= trailK - .02 && T[trailI][3] < trailK + .06, T[trailI]?.[3]);
  // the streak: a stop of more than .3 s ends it (unchanged)
  const afterStop = await page.evaluate(() => ({ runT: __g.player.runT, autoK: __g.player.autoK }));
  ok('a stop (1 s) ends the streak: run clock 0, back to a walk', afterStop.runT === 0 && afterStop.autoK <= 1.001, afterStop);

  // ---------------------------------------------------------------- WASD the screen's way, facing the aim (movefeel, Roy 19.11; main.js aimRelMove)
  await page.evaluate(() => { __g.aimRel.on = true; });
  // a point to her right on the screen with no HUD over it; the cursor there, and the game's own aim heading (mouseaim.js mouseAim)
  const aimRight = async () => {
    const pt = await page.evaluate(async () => { const m = await import('/js/mouseaim.js'), g = __g, c = g.R.camera, v = g.player.pos.clone(); v.y += 1; v.project(c);
      const x0 = (v.x + 1) / 2 * innerWidth, y0 = (1 - v.y) / 2 * innerHeight;
      for (const dx of [.22, .18, .26, .14, .3]) for (const dy of [0, -.04, .04]) { const x = x0 + dx * innerWidth, y = y0 + dy * innerHeight; if (!m.overUI(x, y)) return { x, y, x0, y0 }; }
      return { x: x0 + .22 * innerWidth, y: y0, x0, y0 }; });
    await page.mouse.move(pt.x, pt.y); await wait(.6);
    return page.evaluate(async (pt) => { const m = await import('/js/mouseaim.js'), a = m.mouseAim(__g), p = __g.player; return { ...pt, aim: a ? Math.atan2(a.pt.x - p.pos.x, a.pt.z - p.pos.z) : null, facing: p.facing }; }, pt);
  };
  // hold `keys` for s game seconds. rows [t, facing, legA]; way: her heading over the hold (from .4 s); sdx / sdy: that way on the screen
  // (px, y down); v: m/s; slip: how far the foot that is down (models.js gait phase) moves over the ground / how far she moves (one frame each)
  const hold = async (keys, s, btn = false) => {
    if (btn) await page.evaluate(async () => { const I = (await import('/js/input.js')).input; __g._cg = __g.chargeGate; __g.chargeGate = () => false; I.keys.add('Mouse0'); I.attackHeld = true; }); // (the button held after its press)
    for (const k of keys) await page.keyboard.down(k);
    const out = await page.evaluate((s) => new Promise((r) => {
      const g = __g, p = g.player, rows = [], F = p.pos.clone(), c = g.R.camera, A = p.pos.clone(), B = p.pos.clone(); let t0 = null, lt = -1, prev = null, slip = 0, way = 0, a0 = null, gv = 0, gn = 0, path = 0, pt = 0, rs = 0, rc = 0, sx = 0, sy = 0, lp = null;
      const f = () => {
        if (t0 === null) t0 = g.time;
        if (g.time !== lt) {
          lt = g.time; const R = p.rig, G = R._gait || { D: .4 }, t = g.time - t0;
          rows.push([t, p.facing, G.la || 0]);
          if (t >= .4 && !a0) a0 = p.pos.clone();
          if (lp && t > .4) { const dx = p.pos.x - lp.x, dz = p.pos.z - lp.z, d = Math.hypot(dx, dz); path += d; pt += t - lp.t; // (each frame: her way off her facing, and on the screen)
            if (d > 1e-4) { const r = Math.atan2(dx, dz) - p.facing; rs += Math.sin(r) * d; rc += Math.cos(r) * d; A.set(lp.x, p.pos.y, lp.z).project(c); B.copy(p.pos).project(c); sx += (B.x - A.x) * innerWidth / 2; sy -= (B.y - A.y) * innerHeight / 2; } }
          lp = { x: p.pos.x, z: p.pos.z, t };
          if (t >= .6) { gv += G.v || 0; gn++; }
          const PD = Math.PI * G.D, w = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))), side = w(R.phase) <= PD ? 'L' : w(R.phase + Math.PI) <= PD ? 'R' : null;
          if (side) { R.root.updateMatrixWorld(true); (side === 'L' ? R.kneeL : R.kneeR).localToWorld(F.set(0, -.342, 0)); if (prev && prev.side === side && t > .6) { slip += Math.hypot(F.x - prev.x, F.z - prev.z); way += Math.hypot(p.pos.x - prev.px, p.pos.z - prev.pz); } prev = { side, x: F.x, z: F.z, px: p.pos.x, pz: p.pos.z }; } else prev = null;
        }
        if (g.time - t0 >= s) {
          r({ rows, heading: Math.atan2(p.pos.x - a0.x, p.pos.z - a0.z), rel: Math.atan2(rs, rc), v: pt > 0 ? path / pt : 0, sdx: sx, sdy: sy, slip: way > 0 ? slip / way : NaN, gait: gn ? gv / gn : 0, k: p.autoK, rt: p.runT });
        } else setTimeout(f, 10);
      }; f();
    }), s);
    for (const k of keys) await page.keyboard.up(k);
    if (btn) await page.evaluate(async () => { const I = (await import('/js/input.js')).input; I.keys.delete('Mouse0'); I.attackHeld = false; __g.chargeGate = __g._cg; });
    await wait(.8);
    return out;
  };
  const yawTo = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const faces = (R, aim) => R.rows.every((q) => q[0] < .3 || yawTo(q[1], aim) < .35); // (motion221: standing she does not face the aim; the held button turns her within its first ~.2 s)
  const meanLa = (R) => { const q = R.rows.filter((q) => q[0] > .6); return q.reduce((a, b) => a + Math.abs(b[2]), 0) / Math.max(1, q.length); }; // (|stride heading| off her facing)
  const run = async (keys, s = 1.6, btn = false) => { await openLine(40, []); await wait(.8); const A = await aimRight(); return { A, R: await hold(keys, s, btn) }; };
  const facesWalk = (R) => R.rows.filter((q) => q[0] > .5).length > 0 && Math.abs(R.rel) < .3; // (her way within ~17 degrees of her facing)

  const PACE = 6.2073, back = (R) => Math.abs(R.rel) > Math.PI - .25, side = (R) => near(Math.abs(R.rel), Math.PI / 2, .3), ahead = (R) => Math.abs(R.rel) < .5; // (ahead: the cursor's ground point is a little off her screen-right line and she nears it)
  // keys alone: she faces the way she walks (motion221)
  const W0 = await run(['w']);
  ok(`the cursor to her right on the screen is the game's aim (${W0.A.aim?.toFixed(2)} rad); standing she does not turn to it (motion221)`, W0.A.aim !== null && yawTo(W0.A.facing, W0.A.aim) > .3, W0.A);
  ok(`W alone: up the screen (${W0.R.sdx.toFixed(0)}, ${W0.R.sdy.toFixed(0)} px), she faces the walk (${W0.R.rel.toFixed(2)} rad off it), ${W0.R.v.toFixed(2)} m/s`, W0.R.sdy < -3 * Math.abs(W0.R.sdx) && facesWalk(W0.R) && near(W0.R.v, PACE, .5), W0.R);
  const A0 = await run(['a']);
  ok(`A alone: left on the screen (${A0.R.sdx.toFixed(0)}, ${A0.R.sdy.toFixed(0)} px), away from the cursor, she faces the walk (${A0.R.rel.toFixed(2)} rad), forward stride (gait ${A0.R.gait.toFixed(2)})`, A0.R.sdx < -3 * Math.abs(A0.R.sdy) && facesWalk(A0.R) && A0.R.gait > 3 && near(A0.R.v, PACE, .5), A0.R);
  const S0 = await run(['s']);
  ok(`S alone: down the screen (${S0.R.sdx.toFixed(0)}, ${S0.R.sdy.toFixed(0)} px), she faces the walk (${S0.R.rel.toFixed(2)} rad)`, S0.R.sdy > 3 * Math.abs(S0.R.sdx) && facesWalk(S0.R), S0.R);
  // the mouse button held: she faces the cursor, the keys still walk her the screen's way
  const W1 = await run(['w'], 1.6, true);
  ok(`held, W: up the screen (${W1.R.sdx.toFixed(0)}, ${W1.R.sdy.toFixed(0)} px), not toward the cursor, a strafe off her facing (${W1.R.rel.toFixed(2)} rad), ${W1.R.v.toFixed(2)} m/s`, W1.R.sdy < -3 * Math.abs(W1.R.sdx) && side(W1.R) && near(W1.R.v, PACE, .5), W1.R);
  ok('held, W: she faces the aim the whole way', faces(W1.R, W1.A.aim));
  const A1 = await run(['a'], 1.6, true);
  ok(`held, A: left on the screen (${A1.R.sdx.toFixed(0)}, ${A1.R.sdy.toFixed(0)} px), away from the cursor: a backpedal (${A1.R.rel.toFixed(2)} rad), full pace ${A1.R.v.toFixed(2)} m/s`, A1.R.sdx < -3 * Math.abs(A1.R.sdy) && back(A1.R) && near(A1.R.v, PACE, .5), A1.R);
  ok(`held, A: she keeps facing the aim, the stride runs backwards (gait ${A1.R.gait.toFixed(2)} m/s), the planted foot slips ${(A1.R.slip * 100).toFixed(0)}%`, faces(A1.R, A1.A.aim) && A1.R.gait < -3 && A1.R.slip < .3, A1.R.slip);
  const D1 = await run(['d'], 1.6, true);
  ok(`held, D: right on the screen (${D1.R.sdx.toFixed(0)}, ${D1.R.sdy.toFixed(0)} px), toward the cursor: forward (${D1.R.rel.toFixed(2)} rad), facing the aim`, D1.R.sdx > 3 * Math.abs(D1.R.sdy) && ahead(D1.R) && faces(D1.R, D1.A.aim) && near(D1.R.v, PACE, .5), D1.R);
  const S1 = await run(['s'], 1.6, true);
  ok(`held, S: down the screen (${S1.R.sdx.toFixed(0)}, ${S1.R.sdy.toFixed(0)} px), a strafe the other way to W (${S1.R.rel.toFixed(2)} rad), facing the aim`, S1.R.sdy > 3 * Math.abs(S1.R.sdx) && side(S1.R) && Math.sign(S1.R.rel) !== Math.sign(W1.R.rel) && faces(S1.R, S1.A.aim) && near(S1.R.v, PACE, .5), S1.R);
  ok(`held, W / S: the legs step sideways (stride ${meanLa(W1.R).toFixed(2)} / ${meanLa(S1.R).toFixed(2)} rad off her facing), the planted foot slips ${(W1.R.slip * 100).toFixed(0)}% / ${(S1.R.slip * 100).toFixed(0)}% of her way`, Math.abs(meanLa(W1.R) - Math.PI / 2) < .3 && Math.abs(meanLa(S1.R) - Math.PI / 2) < .3 && W1.R.slip < .5 && S1.R.slip < .5, { w: W1.R.slip, s: S1.R.slip });
  ok(`held, D: the planted foot slips ${(D1.R.slip * 100).toFixed(0)}% (the walk as before)`, D1.R.slip < .3, D1.R.slip);
  const WA = await run(['w', 'a'], 4, true);
  ok(`held, W + A (up-left on the screen, away from the cursor): the run builds after 3 s all the same (autoK ${WA.R.k.toFixed(3)}), facing the aim (motion221: the held button no longer cuts the run)`, WA.R.sdx < 0 && WA.R.sdy < 0 && WA.R.k > 1.001 && faces(WA.R, WA.A.aim), { k: WA.R.k, sdx: WA.R.sdx, sdy: WA.R.sdy });
  ok(`every way builds the run clock (held W / A / D / S ${W1.R.rt.toFixed(2)} / ${A1.R.rt.toFixed(2)} / ${D1.R.rt.toFixed(2)} / ${S1.R.rt.toFixed(2)} s; A alone ${A0.R.rt.toFixed(2)})`, [W1, A1, D1, S1, A0].every((q) => q.R.rt > 1.2));
  // the cursor on her: walking off it she faces the walk, no jitter
  await openLine(40, []); await wait(.8); const A2 = await aimRight();
  const her = await page.evaluate(() => { const g = __g, v = g.player.pos.clone(); v.y += 1; v.project(g.R.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  await page.mouse.move(her.x, her.y); await wait(.3); // (on her body, where she is on the screen now)
  const onHer = await page.evaluate(() => __g.aimRel.onHer);
  const Dz = await hold(['w'], 1.6), turn = Dz.rows.slice(1).reduce((m, q, i) => (q[0] > .5 ? Math.max(m, yawTo(q[1], Dz.rows[i][1])) : m), 0);
  ok(`the cursor on her (${onHer}): W walks her off it (up the screen ${Dz.sdx.toFixed(0)}, ${Dz.sdy.toFixed(0)} px) with no jitter (largest turn in a frame ${turn.toFixed(3)} rad)`, onHer && Dz.sdy < -3 * Math.abs(Dz.sdx) && turn < .1, { turn });
  // Keyboard only: no mouse aim, W walks up the screen as before
  await page.evaluate(async () => { (await import('/js/controls.js')).setCtlMode('keyboard', { store: false }); });
  await openLine(40, []); await wait(.8);
  const K1 = await hold(['w'], 1.2);
  ok(`Keyboard only: W walks up the screen as before (${K1.sdx.toFixed(0)}, ${K1.sdy.toFixed(0)} px)`, K1.sdy < -3 * Math.abs(K1.sdx), K1);
  await page.evaluate(async () => { (await import('/js/controls.js')).setCtlMode('mouse', { store: false }); });
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`RUN173: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
