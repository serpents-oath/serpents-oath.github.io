// move154 (Roy 13.11 + 14.11): her movement and aim. Real game in headless Chromium, real key and mouse events, the campaign:
//   speed   (13.11 "the top run 20% slower, the normal walk 5% slower, the time from walk to run 10% shorter") W held on open
//           ground: the walk measured over 3 s is 6.207 m/s (was 6.534), the auto-run starts its ramp after 4.5 s (was 5) and
//           is at its top 4.5 s later (was 5), the top measured over 1.5 s is 10.454 m/s (was 13.068); the campaign's Shift
//           sprint is still 8.91 m/s; the weapon trails at the same point of the ramp as before, and another player moving at
//           that speed reads as the same fast run (online/avatars.js, AUTO_RUN.trailRef)
//   hitbox  (13.11 "enlarge the monsters' HITBOX by 30%") a monster's body radius is unchanged; her blow (the instant cone)
//           and her skills' circle (skillcore targets) land on it at reach + 1.3 x its radius and miss at 1.31 x
//   facing  (13.11 "while walking / running, in attacks the character always looks toward the mouse") S held (walking toward
//           the camera) with the cursor off to her side: a blow begun on the move faces the cursor for the whole blow,
//           turns with the cursor when it moves mid-blow, and still faces it in the gap after the blow; she keeps walking
//           where S points all the while
//   run     (14.11 "it should not stop near monsters, only if it really entered combat: as long as it was not hit, or the
//           player decided to attack, it can run") a monster hunting her (and an idle one) beside her while she runs: the
//           run goes on to its top; a blow that lands on her ends it; so does her own attack
//   (run173, Roy 14.11: wait 3 s, ramp 3.6 s; movefeel, Roy 19.11: top 1.3 x the walk = 8.069 m/s; her facing the aim is off here, g.aimRel)
//   PORT=9861 PW_CORE=/opt/node22/lib/node_modules/playwright/index.mjs node tests/move154_movement.mjs   (serves this folder itself)
import { ok, tally, serve, browserUp, openGame, quiet, ROOT, sleep } from './jobs_testkit.mjs';
import { BASE_SPEED, AUTO_RUN, FAST_RUN, fastRun, SPRINT_CAMPAIGN } from '../js/runblend.js';

const PORT = +(process.env.PORT || 9861);
const srv = await serve(ROOT, PORT), browser = await browserUp();
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const SHOT = process.env.SHOT_DIR || ''; // (SHOT_DIR=<dir>: a picture of the blow on the move and of the run beside the hound)
const snap = async (page, name) => { if (SHOT) try { await page.screenshot({ path: `${SHOT}/${name}.jpg`, type: 'jpeg', quality: 70 }); } catch (e) { console.log('(no shot', name, String(e).slice(0, 80) + ')'); } };
try {
  const { page, errors } = await openGame(browser, PORT, { mode: 'campaign', lvl: 12, q: '&dx=45&dz=10', label: 'campaign' });
  await quiet(page);
  await page.evaluate(() => { const g = __g; g.player.st = g.player.stMax = 1e6; g.godmode = true; g.aimRel.on = false; }); // (run173: the keys in her aim's frame are tests/run173.mjs; here W / S walk the screen's way, as these checks were written)
  // game-clock waits (a slow machine draws few frames a second)
  const wait = (s) => page.evaluate((s) => new Promise((r) => { const g = __g, t0 = g.time; const f = () => (g.time - t0 >= s ? r() : setTimeout(f, 20)); f(); }), s);
  // record her track while `s` game seconds pass: [t, x, z, autoK, runT, trail, facing, jumped]. With `loop` (the open line's start,
  // openLine) she is put back at its start whenever she is 12 m down it (walkLine has seen her walk that far freely) (the run's clock and ramp go on: a long run on a short line)
  const track = (s, loop = null) => page.evaluate(([s, loop]) => new Promise((r) => {
    const g = __g, p = g.player, t0 = g.time, out = [];
    const f = () => {
      let j = false; if (loop && Math.hypot(p.pos.x - loop.x, p.pos.z - loop.z) > 12) { p.pos.set(loop.x, g.world.ground(loop.x, loop.z), loop.z); j = true; }
      out.push([g.time - t0, p.pos.x, p.pos.z, p.autoK, p.runT, !!p.anim.trail, p.facing, j]); if (g.time - t0 >= s) r(out); else setTimeout(f, 15);
    }; f();
  }), [s, loop]);
  const speedOver = (T, a, b) => { // horizontal m/s between game times a and b of track T (the steps she walked; not a put-back)
    let d = 0, t = 0, back = -9;
    for (let i = 1; i < T.length; i++) { // (a put-back step, and the .4 s after it while she gets going again: neither their way nor their time)
      const q = T[i], o = T[i - 1]; if (q[7]) back = q[0];
      if (o[0] < a || q[0] > b || q[0] - back < .4) continue; t += q[0] - o[0]; d += Math.hypot(q[1] - o[1], q[2] - o[2]);
    }
    return t > 0 ? d / t : 0;
  };
  await page.mouse.move(640, 600); await page.locator('body').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
  // put her at the start of `len` m of open, level ground ahead of the camera (where W walks): no wall, no water, no slope
  const openLine = (len, skip = []) => page.evaluate(([len, skip]) => {
    const g = __g, p = g.player, W = g.world, y = g.cam.yawCur, fx = Math.sin(y), fz = Math.cos(y);
    const good = (x0, z0) => {
      const h0 = W.ground(x0, z0); if (!(h0 > -50)) return false;
      for (let d = 0; d <= len; d += 2) { const x = x0 + fx * d, z = z0 + fz * d, h = W.ground(x, z); if (!(Math.abs(h - h0) < Math.max(.6, d * .015)) || W.collide?.blocked?.(x, z, .6) || g.townAt?.(x, z) || (W.depthAt?.(x, z) > 0)) return false; }
      return true;
    };
    for (let r = 0; r < 1200; r += 40) for (let a = 0; a < 6.28; a += r ? 20 / r : 7) {
      const x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r;
      if (skip.some((q) => Math.hypot(q.x - x, q.z - z) < 30)) continue;
      if (good(x, z)) { p.pos.set(x, W.ground(x, z), z); p.snapGround?.(); return { x, z, r }; }
    }
    return null;
  }, [len, skip]);
  // an open line she really walks down: W held 2.5 s from its start must take her 13 m (else the next one); then back at its start
  const walkLine = async (len) => {
    const skip = [];
    for (let i = 0; i < 6; i++) {
      const q = await openLine(len, skip); if (!q) return null;
      await wait(1); await page.keyboard.down('w'); const P = await track(2.5); await page.keyboard.up('w'); await wait(1.2);
      const far = Math.max(...P.map((s) => Math.hypot(s[1] - q.x, s[2] - q.z)));
      if (far > 13) { await page.evaluate((q) => { const p = __g.player; p.pos.set(q.x, __g.world.ground(q.x, q.z), q.z); }, q); await wait(.6); return { ...q, tries: i + 1 }; }
      skip.push(q);
    }
    return null;
  };

  // ---------------------------------------------------------------- speed
  const consts = await page.evaluate(async () => { const R = await import('/js/runblend.js'); return { base: R.BASE_SPEED, top: R.BASE_SPEED * R.AUTO_RUN.max, wait: R.AUTO_RUN.wait, ramp: R.AUTO_RUN.ramp, sprint: R.BASE_SPEED * R.SPRINT_CAMPAIGN }; });
  ok('constants: walk 6.534 x .95, top 1.3 x the walk (movefeel), wait 3 / ramp 3.6 s (run173), sprint 8.91', near(consts.base, 6.2073, 1e-6) && near(consts.top, 8.06949, 1e-6) && consts.wait === 3 && near(consts.ramp, 3.6, 1e-9) && near(consts.sprint, 8.91, 1e-6), consts);
  // the 11 s run, on a line where nothing stops her (a stretch of .5 s under 1 m/s: something in the way; the next line)
  let spot = null, T = null, walk = 0, top = 0;
  for (let i = 0; i < 4 && !(walk > 5 && top > 5); i++) {
    spot = await walkLine(40); if (!spot) break;
    await page.keyboard.down('w'); T = await track(11, spot); await page.keyboard.up('w'); await wait(1.2);
    walk = speedOver(T, 1, 4); top = speedOver(T, 9.4, 10.9);
    const diag = []; for (let t = 0; t < 11; t += 1) diag.push([t, +speedOver(T, t, t + 1).toFixed(2), T.filter((q) => q[0] >= t && q[0] < t + 1 && q[7]).length]);
    console.log('      (run on', JSON.stringify(spot), 'per second [t, m/s, put-backs]:', JSON.stringify(diag) + ')');
  }
  ok('open level ground found for the speed runs', !!spot, spot);
  const rampStart = T.find((q) => q[3] > 1.001), rampTop = T.find((q) => q[3] >= AUTO_RUN.max - 1e-3), trailOn = T.find((q) => q[5]);
  ok(`walk measured over 3 s: ${walk.toFixed(3)} m/s (6.207)`, near(walk, 6.2073, .2), walk);
  ok(`top auto-run measured over 1.5 s: ${top.toFixed(3)} m/s (8.069, movefeel)`, near(top, 8.06949, .3), top);
  ok(`the ramp starts after ${rampStart?.[4].toFixed(2)} s of running (3, run173)`, rampStart && near(rampStart[4], 3, .15), rampStart?.[4]);
  ok(`the ramp is at its top after ${rampTop?.[4].toFixed(2)} s (6.6, run173)`, rampTop && near(rampTop[4], 6.6, .25), rampTop?.[4]);
  const trailK = 1 + (AUTO_RUN.max - 1) * .815;
  ok(`the weapon trails from autoK ${trailOn?.[3].toFixed(3)} (81.5% of the ramp: ${trailK.toFixed(3)})`, trailOn && trailOn[3] >= trailK - .02 && trailOn[3] < trailK + .06, trailOn?.[3]);
  // another player at that speed (avatars.js: v / (BASE_SPEED x trailRef)) reads as the same fast run; a walk does not
  ok('a remote player at the trail speed reads as a fast run, one walking does not', fastRun(BASE_SPEED * trailK / (BASE_SPEED * AUTO_RUN.trailRef)) && !fastRun(BASE_SPEED / (BASE_SPEED * AUTO_RUN.trailRef)));
  const spot2 = await walkLine(40);
  await page.keyboard.down('w'); await page.keyboard.down('Shift');
  const S = await track(2.5, spot2);
  await page.keyboard.up('Shift'); await page.keyboard.up('w'); await wait(1);
  const sprint = speedOver(S, .8, 2.4);
  ok(`the campaign's Shift sprint is unchanged: ${sprint.toFixed(3)} m/s (8.91)`, near(sprint, 8.91, .3) && near(BASE_SPEED * SPRINT_CAMPAIGN, 8.91, 1e-9), sprint);

  // ---------------------------------------------------------------- hitbox
  const hb = await page.evaluate(async () => {
    const g = __g, p = g.player, { ETYPES } = await import('/js/entities.js'), { hitR } = await import('/js/hitbox.js');
    const e = g.spawnEnemy('hound', p.pos.x + 30, p.pos.z, { level: 1 });
    await new Promise((r) => { const t0 = g.time; const f = () => (g.time - t0 > 2.5 ? r() : setTimeout(f, 30)); f(); });
    e.update = () => {}; e.state = 'idle'; e.hp = e.maxHp = 1e9;
    const body = e.radius, out = { body, etype: ETYPES.hound.radius, hitR: hitR(e) };
    const put = (d) => { e.pos.x = p.pos.x + Math.sin(p.facing) * d; e.pos.z = p.pos.z + Math.cos(p.facing) * d; e.pos.y = p.pos.y; };
    const blow = (k) => { const reach = g.hero.W.reach || 2.3; put(reach + k * body); const h0 = e.hp; g.playerHit(p, 0, [0, 1, {}]); return e.hp < h0; };
    const circle = (k) => { put(3 + k * body); return g.skillCore.targets({ kind: 'circle', x: p.pos.x, z: p.pos.z, r: 3, los: false }).includes(e); };
    out.blow129 = blow(1.295); out.blow131 = blow(1.31); out.circle129 = circle(1.295); out.circle131 = circle(1.31);
    e.dead = true; e.rig.root.visible = false; g.enemies = g.enemies.filter((q) => q !== e);
    return out;
  });
  ok('the monster\'s body radius is unchanged (its collision, its walk)', hb.body === hb.etype && near(hb.hitR, hb.body * 1.3, 1e-9), hb);
  ok('her blow lands at reach + 1.3 x its radius', hb.blow129, hb);
  ok('her blow misses at reach + 1.31 x its radius', !hb.blow131, hb);
  ok('a skill\'s circle takes it at 1.3 x its radius, not at 1.31 x', hb.circle129 && !hb.circle131, hb);

  // ---------------------------------------------------------------- facing toward the cursor in a blow on the move
  // the cursor off to her right on the screen, S held (she walks toward the camera); one click: one blow
  await openLine(60); await wait(.5);
  const sc = await page.evaluate(() => { const g = __g; g.player.facing = 0; g.storyFight = true; return { w: innerWidth, h: innerHeight }; }); // (a fight on: weapons in hand, as tests/aim78.mjs)
  await page.mouse.move(sc.w * .85, sc.h * .55);
  await page.keyboard.down('s'); await wait(.8);
  const fx = page.evaluate(() => new Promise(async (r) => {
    const g = __g, p = g.player, M = await import('/js/mouseaim.js'), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const out = { during: [], gap: [], mv: [] };
    const aimA = () => { const a = g.mouseAim?.() || null; const pt = a?.pt || a; return pt ? Math.atan2(pt.x - p.pos.x, pt.z - p.pos.z) : null; };
    let was = p.atk >= 0, ended = -1, lx = p.pos.x, lz = p.pos.z; const t0 = g.time;
    window.__aimA = aimA;
    const f = () => {
      const A = aimA(), mvA = Math.atan2(p.pos.x - lx, p.pos.z - lz), moved = Math.hypot(p.pos.x - lx, p.pos.z - lz); lx = p.pos.x; lz = p.pos.z;
      if (p.atk >= 0) { was = true; if (A != null && p.atk > .35) out.during.push(Math.abs(wrap(p.facing - A))); }
      else if (was && ended < 0) ended = g.time;
      if (ended >= 0 && g.time - ended < .45 && A != null) out.gap.push(Math.abs(wrap(p.facing - A)));
      if (moved > .02) out.mv.push(mvA);
      if ((ended >= 0 && g.time - ended > .5) || g.time - t0 > 6) { out.A = A; out.facing = p.facing; out.blow = was; r(out); } else setTimeout(f, 15);
    };
    setTimeout(f, 0);
  }).catch((e) => ({ err: String(e) })));
  // (the click goes in while the recorder runs)
  await page.mouse.down(); await sleep(60); await page.mouse.up();
  const F = await fx;
  await page.keyboard.up('s'); await wait(.6);
  const camMv = await page.evaluate(() => { const g = __g, y = g.cam.yawCur, mv = { x: 0, y: 1 } /* S: input.js moveVector y +1 */; return Math.atan2(Math.cos(y) * mv.x + Math.sin(y) * mv.y, -Math.sin(y) * mv.x + Math.cos(y) * mv.y); });
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), max = (a) => Math.max(0, ...a);
  const offs = (F.mv || []).map((a) => Math.abs(wrap(a - camMv))).sort((a, b) => a - b), mvOff = offs.length ? offs[offs.length >> 1] : 9; // (the median step)
  ok(`a blow on the move faces the cursor through the blow (worst ${max(F.during || []).toFixed(3)} rad)`, F.during?.length > 2 && max(F.during) < .2, { n: F.during?.length, max: max(F.during || []), err: F.err });
  ok(`and in the gap after it (worst ${max(F.gap || []).toFixed(3)} rad)`, F.gap?.length > 1 && max(F.gap) < .2, { n: F.gap?.length });
  ok(`her steps keep going where S points (median step ${mvOff.toFixed(3)} rad off)`, mvOff < .25, { mvOff, n: F.mv?.length });
  // the cursor moved mid-blow: she turns with it
  await page.mouse.move(sc.w * .85, sc.h * .55); await page.keyboard.down('s'); await wait(.6);
  await page.mouse.down(); await sleep(40); await page.mouse.up();
  await page.evaluate(() => new Promise((r) => { const g = __g, p = g.player, t0 = g.time; const f = () => (p.atk >= .15 || g.time - t0 > 3 ? r() : setTimeout(f, 10)); f(); }));
  await page.mouse.move(sc.w * .15, sc.h * .55);
  const turned = await page.evaluate(() => new Promise((r) => { const g = __g, p = g.player, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let best = 9; const f = () => { const A = window.__aimA(); if (A != null) best = Math.min(best, Math.abs(wrap(p.facing - A))); if (p.atk < 0) r(best); else setTimeout(f, 10); }; f(); }));
  await snap(page, 'move154_blow_on_the_move'); // (just after the blow, still facing the cursor in the gap while S walks her down)
  await page.evaluate(() => { __g.storyFight = false; });
  await page.keyboard.up('s'); await wait(.8);
  ok(`the cursor moved mid-blow: she turns with it (closest ${turned.toFixed(3)} rad)`, turned < .25, turned);

  // ---------------------------------------------------------------- the run beside monsters
  const spot3 = await walkLine(40);
  const runNear = await page.evaluate(async () => {
    const g = __g, p = g.player;
    const hunter = g.spawnEnemy('hound', p.pos.x + 30, p.pos.z, { level: 1 }), idler = g.spawnEnemy('hound', p.pos.x - 30, p.pos.z, { level: 1 });
    await new Promise((r) => { const t0 = g.time; const f = () => (g.time - t0 > 2.5 ? r() : setTimeout(f, 30)); f(); });
    for (const e of [hunter, idler]) { e.update = () => {}; e.hp = e.maxHp = 1e9; }
    hunter.state = 'chase'; idler.state = 'idle';
    // they keep pace beside her, 6 m and 8 m off (a hunting one and an idle one)
    window.__pace = setInterval(() => { hunter.pos.set(p.pos.x + 4, p.pos.y, p.pos.z + 1); idler.pos.set(p.pos.x - 5, p.pos.y, p.pos.z - 1); for (const e of [hunter, idler]) e.rig?.root?.position.copy(e.pos); }, 10); // (their update is off: the figures are moved with them)
    window.__foes = [hunter, idler];
    return { combat: g.inCombat() };
  });
  await page.keyboard.down('w');
  const R1 = await track(10, spot3);
  await snap(page, 'move154_run_beside_hound');
  const mid = await page.evaluate(() => ({ combat: __g.inCombat(), engaged: __g.engaged(), autoK: __g.player.autoK }));
  // a monster's blow lands on her
  await page.evaluate(() => { const g = __g, p = g.player; g.godmode = false; p.hurtUntil = 0; p.inv = 0; p.damage(1, window.__foes[0].pos.clone()); g.godmode = true; });
  const R2 = await track(1, spot3);
  const after = await page.evaluate(() => ({ engaged: __g.engaged(), autoK: __g.player.autoK, runT: __g.player.runT }));
  await page.keyboard.up('w');
  await page.evaluate(() => { clearInterval(window.__pace); for (const e of window.__foes) { e.dead = true; e.rig.root.visible = false; } __g.enemies = __g.enemies.filter((q) => !window.__foes.includes(q)); __g.fightAt = -99; });
  await wait(5.5);
  ok('a monster hunting beside her puts her in a fight (g.inCombat, which cut the run before) but not engaged', mid.combat && !mid.engaged, { runNear, mid });
  const top1 = speedOver(R1, 9.3, 10);
  ok(`with it beside her the run goes on to its top (autoK ${mid.autoK.toFixed(3)}, ${top1.toFixed(2)} m/s)`, mid.autoK >= AUTO_RUN.max - 1e-3 && near(top1, 8.06949, .4), { autoK: mid.autoK, top1 });
  ok('a blow that lands on her ends the run', after.engaged && after.autoK < 1.001 && after.runT === 0, after);
  // her own attack ends it too (no monster near: the blow itself cuts the run)
  const spot4 = await walkLine(40);
  await page.keyboard.down('w');
  const R3 = await track(9.5, spot4);
  const before = await page.evaluate(() => __g.player.autoK);
  await page.mouse.down(); await sleep(40); await page.mouse.up();
  await page.evaluate(() => new Promise((r) => { const g = __g, p = g.player, t0 = g.time; const f = () => (p.atk >= 0 || g.time - t0 > 3 ? r() : setTimeout(f, 10)); f(); }));
  await wait(.3);
  const atkCut = await page.evaluate(() => ({ autoK: __g.player.autoK, runT: __g.player.runT }));
  await page.keyboard.up('w');
  ok(`her own attack ends the run (autoK ${before.toFixed(3)} -> ${atkCut.autoK.toFixed(3)})`, before > 1.25 && atkCut.autoK < 1.001, { before, atkCut, n: R3.length });
  ok('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`MOVE154: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
