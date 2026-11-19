// feel62 (Roy 09.11): (A) "the whole combat system more fun: mechanics / animations / movement" and (B) "a general breathing motion: humans
// aren't just static". Checks (js/combatfeel.js, entities.js Player.startMove, main.js playerHit, hitreact.js recoil, models.js DRAMA / BREATH):
//   pure     the hit-stop table (bounded 40-90 ms, finisher >= heavy >= light, the old values), the lunge (bounded, never into the foe, none
//            while walking, the old cut off the cone), the soft lock (cone, reach, the dead), the recoil's order, the juice levels
//   chain    three presses, each as the blow before lets go, play combo moves 0, 1, 2 in order (atkqueue, Roy 19.11: a press inside a blow is
//            dropped, tests/atkqueue.mjs), the finisher's pause (atkCd), and a press after the combo
//            window (.55 s) starts again at 0; a roll after the hit frame breaks the swing off (cancel) and the next press is move 0
//   stop     every landed basic blow asks for a hit-stop of 40-90 ms (main.js g.hitstop, the local frame's dt: client-only), the finisher .085
//   lunge    a foe 2.8 m ahead pulls her step in to LUNGE.max through Actor.moveBy; a wall (World.step refusing) stops it; none while walking
//   recoil   a landed blow knocks the struck model back (rig root off its position by up to RECOIL.fin) and it is home again after RECOIL.dur;
//            the monster's own position is untouched; juice 'off' gives none
//   drama    every style's chained combo turns the body (DRAMA coil: r.body.rotation.y) and the shoulder line more than combat57's factors
//   breath   two V rigs at rest breathe (the chest's breath BREATH.chest, bounded), out of phase; it fades out within ~.5 s of a blow and
//            back after; an NPC rig (makePhilon) breathes too; no bone jumps more than 6 degrees a frame at rest / on the hand-overs
//   errors   no page errors, campaign and online
//   PORT=9670 node tests/feel62_feel.mjs [pure|game|online]
import { serve, browserUp, openGame, quiet, sleep, ok, tally, ROOT } from './jobs_testkit.mjs';
import { pathToFileURL } from 'node:url';
const PORT = +(process.env.PORT || 9670);
const only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const F = await import(pathToFileURL(ROOT + '/js/combatfeel.js').href);

if (want('pure')) {
  const H = F.HITSTOP, hs = [F.hitStopFor(false, false), F.hitStopFor(false, true), F.hitStopFor(true, false), F.hitStopFor(true, true)];
  ok('hit-stop: light .05 / heavy .075 / finisher .085 (as before: catalog.js counts them), all within 40-90 ms', hs[0] === .05 && hs[1] === .075 && hs[2] === .085 && hs[3] === .085 && hs.every((v) => v >= .04 && v <= .09) && H.max <= .09, hs);
  const L = F.LUNGE, at = (d, ang = 0, base = .35, r = .5) => F.lungeDist(base, { dx: Math.sin(ang) * d, dz: Math.cos(ang) * d, d, r }, 0, 1);
  ok('lunge: a foe 3 m ahead pulls the step in to LUNGE.max', Math.abs(at(3) - L.max) < 1e-9, at(3));
  ok('lunge: a foe 1.6 m ahead: she stops LUNGE.stop off its body (gap .35)', Math.abs(at(1.6) - .35) < 1e-9, at(1.6));
  ok('lunge: a foe close in front: no step at all (never into it)', at(1.1) === 0 && at(.5) === 0);
  ok('lunge: walking (base 0): none, whatever is ahead', at(3, 0, 0) === 0);
  ok('lunge: no foe: the style\'s own step', F.lungeDist(.35, null, 0, 1) === .35);
  ok('lunge: a foe off the cone (55 degrees) only cuts (old rule)', Math.abs(at(3, 55 * Math.PI / 180) - .35) < 1e-9 && at(1.2, 55 * Math.PI / 180) === 0);
  ok('lunge: a foe behind: the style\'s step', at(2, Math.PI) === .35);
  ok('lunge: a foe past LUNGE.range does not pull', at(L.range + .5) === .35);
  ok('lunge: the spear finisher\'s own 1 m step is kept (max(LUNGE.max, base))', Math.abs(at(4, 0, 1) - 1) < 1e-9 && Math.abs(at(3, 0, 1.4) - 1.4) < 1e-9);
  let worst = 0; for (let d = .2; d < 6; d += .05) for (let a = -3; a < 3; a += .1) for (const b of [0, .35, .55, 1]) { const v = at(d, a, b); if (v < 0 || v > Math.max(L.max, b) + 1e-9 || (Math.abs(a) < .8 && v > Math.max(0, d - .5 - L.stop) + 1e-9)) worst++; }
  ok('lunge: bounded over a grid of foes (never negative, never past the cap, never into a foe ahead)', worst === 0, worst);
  const foe = (ang, d, o = {}) => ({ pos: { x: Math.sin(ang) * d, z: Math.cos(ang) * d }, radius: .5, ...o });
  const D = Math.PI / 180;
  ok('soft lock: a foe 15 degrees off the aim takes the blow', Math.abs(F.softLock({ x: 0, z: 0 }, 0, [foe(15 * D, 2)], 2.3) - 15 * D) < 1e-9);
  ok('soft lock: a foe 45 degrees off is left alone', F.softLock({ x: 0, z: 0 }, 0, [foe(45 * D, 2)], 2.3) === 0);
  ok('soft lock: out of reach, dead or spawning: left alone', F.softLock({ x: 0, z: 0 }, 0, [foe(10 * D, 6), foe(10 * D, 2, { dead: true }), foe(10 * D, 2, { state: 'spawn' })], 2.3) === 0);
  ok('soft lock: the nearer to the aim of two wins', Math.abs(F.softLock({ x: 0, z: 0 }, 0, [foe(20 * D, 2), foe(-6 * D, 2.5)], 2.3) + 6 * D) < 1e-9);
  ok('recoil: light < heavy < finisher, a crit adds', F.recoilDist({}) < F.recoilDist({ heavy: true }) && F.recoilDist({ heavy: true }) < F.recoilDist({ fin: true }) && F.recoilDist({ crit: true }) > F.recoilDist({}) && F.recoilDist({ fin: true, crit: true }) <= .35);
  ok('juice levels: full 1, low .5, off 0', F.JUICE_LEVELS.full === 1 && F.JUICE_LEVELS.low === .5 && F.JUICE_LEVELS.off === 0);
}

const srv = (want('game') || want('online')) ? await serve(ROOT, PORT) : null, b = srv ? await browserUp() : null;
// the page's clock pinned to 1/60 s a frame and advanced by hand (frames run only when asked)
const pin = (page) => page.evaluate(async () => { const T = await import('/js/three.module.min.js'); window.__budget = 0; T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); if (window.__budget > 0) { window.__budget--; return 1 / 60; } return 0; }; });
const adv = async (page, n) => { await page.evaluate((n) => { window.__budget = n; }, n); await page.waitForFunction(() => window.__budget === 0, null, { timeout: 300000, polling: 20 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); }; // (and two real frames: other clocks spend the budget too, and an edge must be consumed by the main loop)

async function gameChecks(mode) {
  const { page, errors } = await openGame(b, PORT, { mode, lvl: 40, q: '&god=1', w: 800, h: 450 });
  await quiet(page); await pin(page); await adv(page, 10);
  // a training foe in front of her; its own moves off (it never walks or strikes), immortal
  const setup0 = (dist = 2.8, wpn = 'village_blade') => page.evaluate(async ({ dist, wpn }) => {
    const g = __g, p = g.player; g.storyFight = true; // (online Elaia is a town: no swing in its peace, main.js townPeace; a story fight lifts it)
    for (const e of g.enemies) { e.dead = true; e.rig?.root && (e.rig.root.visible = false); } g.enemies.length = 0;
    p.hero.bare = false; p.equip(wpn); p.cancelAttack(); p.roll = -1; p.atkCd = 0; p.facing = 0; p.inv = 0;
    const e = g.spawnEnemy('skeleton', p.pos.x, p.pos.z + dist, {}); e.maxHp = e.hp = 1e9; e.T = { ...e.T, speed: 0, aggro: 0, dmg: 0, windup: 99 };
    e.state = 'spawn'; e.t = 0; // (up at once below)
    for (let i = 0; i < 400 && e.state === 'spawn'; i++) e.update(1 / 30);
    window.__foe = e; return { foe: e.state, d: Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) };
  }, { dist, wpn });
  const setup = async (...a) => { const r = await setup0(...a); await adv(page, 3); return r; }; // (a few frames: the weapon's rig settles, rig.unarmed is cleared, before the first press)
  const press = (k = 'attack') => page.evaluate(async (k) => { const { input } = await import('/js/input.js'); input.edges.add(k); }, k);
  // atkqueue (Roy 19.11): a press while a blow is in progress is dropped, so a combo is pressed blow by blow: wait until the next blow may start, then press
  const pressNext = async () => { for (let i = 0; i < 240; i++) { if (await page.evaluate(() => { const p = __g.player; return p.atkCd <= 0 && p.atkGapT <= 0 && (p.atk < 0 || (!p.charged && !!p.move && p.hitIx >= p.move.h.length)); })) break; await adv(page, 1); } await press(); };
  // record, per frame: atk, combo, roll, position, the hit-stops asked for, the foe's root offset
  await page.evaluate(() => {
    const g = __g; window.__stops = []; const hs = g.hitstop; g.hitstop = (s) => { window.__stops.push(+s.toFixed(4)); return hs(s); };
    window.__rec = []; g.updaters.push({ fn: () => { const p = g.player, e = window.__foe; window.__rec.push({ t: g.time, q: p.atkQ, buf: +(p.atkBuf || 0).toFixed(3), atk: p.atk, combo: p.combo, roll: p.roll, cd: p.atkCd, x: p.pos.x, z: p.pos.z, off: e?.rig ? Math.hypot(e.rig.root.position.x - e.pos.x, e.rig.root.position.z - e.pos.z) : 0, ex: e?.pos.x, ez: e?.pos.z, coil: Math.abs(p.rig.body.rotation.y) }); } });
  });
  const rec = () => page.evaluate(() => { const r = window.__rec; window.__rec = []; return r; });
  const stops = () => page.evaluate(() => { const s = window.__stops; window.__stops = []; return s; });

  // ---- the chain: three presses, each as soon as the next blow may start (atkqueue: a press inside a blow is dropped), then wait it out
  let s0 = await setup(2.8); await rec(); await stops();
  const p0 = await page.evaluate(() => ({ x: __g.player.pos.x, z: __g.player.pos.z }));
  await press(); await adv(page, 3); await pressNext(); await adv(page, 3); await pressNext(); await adv(page, 150);
  let R = await rec();
  const starts = []; for (let i = 0; i < R.length; i++) if (R[i].atk >= 0 && (i === 0 || R[i - 1].atk < 0 || R[i].combo !== R[i - 1].combo)) starts.push({ i, combo: R[i].combo, t: +R[i].t.toFixed(3) });
  ok(`${mode}: three presses, each as the blow before lets go, play the combo 0, 1, 2 in order`, starts.map((s) => s.combo).join() === '0,1,2', { starts, trace: R.filter((r, i) => i % 3 === 0).slice(0, 40).map((r) => `${r.t.toFixed(2)}:${r.atk.toFixed(2)}c${r.combo}q${r.q}b${r.buf}`).join(' ') });
  const finEnd = R.findIndex((r, i) => i > (starts[2]?.i ?? 1e9) && r.atk < 0);
  ok(`${mode}: the finisher ends in its pause (atkCd > 0)`, finEnd > 0 && R[finEnd].cd > 0, R[finEnd]);
  const S = await stops();
  ok(`${mode}: every landed blow asks for a hit-stop of 40-90 ms; the finisher .085`, S.length >= 3 && S.every((v) => v >= .04 && v <= .09) && S.includes(.085), S);
  ok(`${mode}: the hit-stop is the local frame's (main.js stopT x .16 of dt); nothing in combatfeel.js sends anything`, !(await page.evaluate(async () => /fetch|send|realtime|channel/.test(await (await fetch('/js/combatfeel.js')).text().then((t) => t.replace(/\/\/.*$/gm, ''))))));
  // the lunge: the first move's step in, toward the foe 2.8 m ahead (gap 2.8 - r - .75)
  const first = R.slice(0, (starts[1]?.i ?? 20));
  const moved1 = Math.hypot(first[first.length - 1].x - p0.x, first[first.length - 1].z - p0.z);
  const info = await page.evaluate(() => ({ r: window.__foe.radius, d: Math.hypot(window.__foe.pos.x - __g.player.pos.x, window.__foe.pos.z - __g.player.pos.z) }));
  ok(`${mode}: the first blow's step in closes on the foe ahead (LUNGE.max ${F.LUNGE.max} m; it was the style's .35)`, moved1 > .8 && moved1 <= F.LUNGE.max + .02, { moved1: +moved1.toFixed(3), foe0: s0 });
  ok(`${mode}: after the combo she stands off the foe's body (never into it)`, info.d - info.r >= F.LUNGE.stop - .1, info);
  // the recoil: the struck model off its position for a moment, its position untouched
  const offs = R.map((r) => r.off), maxOff = Math.max(...offs), ex = R.map((r) => r.ex);
  ok(`${mode}: a landed blow knocks the struck model back (root off its position, at most ${(F.RECOIL.fin + F.RECOIL.crit + .05).toFixed(2)} m)`, maxOff > .04 && maxOff < F.RECOIL.fin + F.RECOIL.crit + .05, +maxOff.toFixed(3));
  ok(`${mode}: ... and it is home again after it (the last frames: no offset)`, offs.slice(-10).every((o) => o < 1e-4), offs.slice(-10));
  ok(`${mode}: the drama coil turns her whole body through the blows (r.body yaw > .1 rad)`, Math.max(...R.map((r) => r.coil)) > .1, +Math.max(...R.map((r) => r.coil)).toFixed(3));

  // ---- the reset: a press after the combo window is move 0 again; a press inside it chains
  await setup(2.2); await rec();
  await press(); await adv(page, 45); // move 0 ends (~.5 s with its hit-stop), its window .55 s still open
  await pressNext(); await adv(page, 6);
  R = await rec(); const c1 = R[R.length - 1].combo;
  await adv(page, 150); await rec(); // past every window
  await press(); await adv(page, 4); R = await rec();
  ok(`${mode}: a press inside the combo window chains (move 1), one after it starts again (move 0)`, c1 === 1 && R[R.length - 1].combo === 0 && R[R.length - 1].atk >= 0, { c1, after: R[R.length - 1] });

  // ---- the roll cancel: after the hit frame, Space breaks the swing off; the next press is move 0
  await adv(page, 150); await setup(2.2); await rec();
  await press(); await adv(page, 2); await press(); await adv(page, 20); // in move 0 past its hit (30% of ~.36 s); the second press, inside the blow, is dropped (atkqueue)
  const pre = await page.evaluate(() => ({ atk: __g.player.atk, combo: __g.player.combo, hits: __g.player.hitIx }));
  await press('dodge'); await adv(page, 1);
  const mid = await page.evaluate(() => ({ atk: __g.player.atk, roll: __g.player.roll, q: __g.player.atkQ }));
  ok(`${mode}: Space after the hit frame cancels the swing into a roll (no press kept)`, pre.hits >= 1 && mid.atk < 0 && mid.roll >= 0 && !mid.q, { pre, mid });
  await adv(page, 60); await press(); await adv(page, 3);
  const after = await page.evaluate(() => ({ atk: __g.player.atk, combo: __g.player.combo }));
  ok(`${mode}: after the roll the next press starts the combo at move 0`, after.atk >= 0 && after.combo === 0, after);

  // ---- a wall: World.step refusing every step past .3 m ahead stops the lunge there (Actor.moveBy)
  await adv(page, 150); await setup(2.8); await rec();
  const wall = await page.evaluate(() => { const g = __g, p = g.player, w = g.world, z0 = p.pos.z + .3; w.__step = w.step; w.step = function (a, ox, oz, dx, dz) { if (a === p && oz + dz > z0) return null; return this.__step(a, ox, oz, dx, dz); }; return z0; });
  await press(); await adv(page, 30);
  const wz = await page.evaluate(() => { const w = __g.world; w.step = w.__step; delete w.__step; return __g.player.pos.z; });
  ok(`${mode}: a wall .3 m ahead stops the lunge (collision-safe: the normal movement path)`, wz <= wall + 1e-6, { wz, wall });
  // ---- walking: no step in on top of her own steps
  await adv(page, 150); await setup(2.8); await rec();
  await page.evaluate(() => { const p = __g.player; p.startMove(p.style, 0, { move: { x: 0, y: 1 }, aim: null }, { x: 0, y: 1 }, true); });
  ok(`${mode}: walking, a blow adds no step in (her own steps carry her)`, (await page.evaluate(() => __g.player.stepD)) === 0);
  await page.evaluate(() => __g.player.cancelAttack());

  // ---- juice off: no recoil, no jolt
  await adv(page, 150); await setup(2.2); await rec();
  await page.evaluate(async () => { const C = await import('/js/combatfeel.js'); C.JUICE.level = 'off'; __g.cam.imp = null; });
  await press(); await adv(page, 2); await pressNext(); await adv(page, 2); await pressNext(); await adv(page, 120);
  R = await rec(); const imp = await page.evaluate(() => !!__g.cam.imp);
  ok(`${mode}: juice 'off': no recoil on the struck model, no camera jolt (the hit-stop stays: it is the cadence)`, Math.max(...R.map((r) => r.off)) < 1e-4 && !imp && (await stops()).length >= 3, Math.max(...R.map((r) => r.off)));
  await page.evaluate(async () => { const C = await import('/js/combatfeel.js'); C.JUICE.level = 'full'; });

  // ---- the breath: two bare V rigs at rest and an NPC rig, stepped at 1/60 s
  const BR = await page.evaluate(async () => {
    const M = await import('/js/models.js'), T = await import('/js/three.module.min.js'), g = __g;
    const B = ['hip', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
    const run = (r, frames, drive) => { const st = { moving: false, speed: 1, calm: true, style: 'blade', attackT: -1, combo: 0, roll: -1, ground: () => 0, feet: { x: 0, z: 0, fa: 0, left: 0, hit: .3, rem: 0 } }; const out = [];
      let prev = B.map((k) => r[k]?.quaternion.clone());
      for (let i = 0; i < frames; i++) { st.attackT = -1; drive?.(i / 60, st); M.animateRig(r, 1 / 60, st); let step = 0; B.forEach((k, j) => { if (!r[k]) return; const a = 2 * Math.acos(Math.min(1, Math.abs(r[k].quaternion.dot(prev[j])))) * 57.3; step = Math.max(step, a); prev[j].copy(r[k].quaternion); }); out.push({ amp: r._bd?.amp || 0, wi: r._bd?.wi || 0, step, sh: r.armL?.position.y || 0 }); }
      return out; };
    const a = M.makeV(), c = M.makeV(); a.style = c.style = 'blade'; g.scene.add(a.root); g.scene.add(c.root);
    const A = run(a, 600), C = run(c, 600);
    // the hand-overs: rest -> walk -> a blow -> rest
    const H = run(M.makeV(), 360, (t, st) => { st.moving = t > 1 && t < 2; st.calm = false; if (t > 3 && t < 3.4) { st.attackT = (t - 3) / .4; st.combo = 0; } });
    const n = M.makePhilon(); g.scene.add(n.root); const N = run(n, 400);
    a.root.removeFromParent(); c.root.removeFromParent(); n.root.removeFromParent();
    const sl = (X, a, b) => X.slice(a, b);
    const corr = (x, y) => { const mx = x.reduce((s, v) => s + v, 0) / x.length, my = y.reduce((s, v) => s + v, 0) / y.length; let n = 0, dx = 0, dy = 0; for (let i = 0; i < x.length; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; } return n / Math.sqrt(dx * dy || 1); };
    return { B: M.BREATH, maxA: Math.max(...sl(A, 120).map((f) => Math.abs(f.amp))), maxC: Math.max(...sl(C, 120).map((f) => Math.abs(f.amp))), corr: corr(sl(A, 120).map((f) => f.amp), sl(C, 120).map((f) => f.amp)), apart: sl(A, 120).reduce((m, f, i) => m + Math.abs(f.amp - C[120 + i].amp), 0) / Math.max(1e-9, sl(A, 120).reduce((m, f) => m + Math.abs(f.amp), 0)),
      restStep: Math.max(...sl(A, 60).map((f) => f.step), ...sl(C, 60).map((f) => f.step)), wiBlow: H[Math.round(3.35 * 60)].wi, wiBack: H[355].wi, wiWalk: H[Math.round(1.8 * 60)].wi, hoStep: Math.max(...H.slice(30).map((f) => f.step)),
      walkStep: Math.max(...H.slice(50, 175).map((f) => f.step)), npc: Math.max(...sl(N, 120).map((f) => Math.abs(f.amp))), npcHas: !!n._bd };
  });
  const lim = BR.B.chest * BR.B.ampFight + 1e-6;
  ok(`${mode}: at rest she breathes (the chest's rise and fall > .02 rad), bounded by BREATH.chest x ampFight (${lim.toFixed(3)})`, BR.maxA > .02 && BR.maxA <= lim && BR.maxC > .02 && BR.maxC <= lim, { a: BR.maxA, c: BR.maxC });
  ok(`${mode}: two figures breathe out of step (their own phase and pace: mean |a - b| > .5 of mean |a|; in step it is 0)`, BR.apart > .5, { apart: +BR.apart.toFixed(3), corr: +BR.corr.toFixed(3) });
  ok(`${mode}: at rest no bone moves more than 6 degrees a frame (the breath and the fidgets are slow)`, BR.restStep < 6, +BR.restStep.toFixed(2));
  ok(`${mode}: walking it is a share (BREATH.walk), in a blow it has faded out, back at rest after`, Math.abs(BR.wiWalk - BR.B.walk) < .12 && BR.wiBlow < .4 && BR.wiBack > .8, { walk: BR.wiWalk, blow: BR.wiBlow, back: BR.wiBack });
  ok(`${mode}: an NPC (makePhilon) breathes too`, BR.npcHas && BR.npc > .015, BR.npc);
  ok(`${mode}: no page errors`, !errors.length, errors[0]?.slice(0, 200));
  await page.context().close();
}
if (want('game')) await gameChecks('campaign');
if (want('online')) await gameChecks('online');
if (b) { await b.close(); srv.close(); }
const T = tally(); console.log(`FEEL62: ${T.pass} passed, ${T.fail} failed`); process.exit(T.fail ? 1 : 0);
