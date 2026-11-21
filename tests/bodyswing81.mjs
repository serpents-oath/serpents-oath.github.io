// combat81 (Roy 11.11: "in attacks the WHOLE body should do the movement, not just the arm. A real motion right-to-left, then
// left-to-right (alternating) for characters with faster attacks. It should feel smooth."). Checks models.js BODY_SWING on bare V rigs
// stepped at a fixed dt through the real key tracks (as tests/motion.mjs does), every family, on vs off (BODY_SWING.on):
//   whole     the chest's turn round her (torso, in the root's frame) sweeps further with the layer than without, and the hips, the
//             legs' plane (body) and the head take part (not only the arm)
//   alt       two chained basic moves of a fast family turn the body opposite ways through their blows (R->L, then L->R)
//   weight    the hips shift sideways onto one foot in the wind-up and across to the other after the blow (cm)
//   smooth    no frame-to-frame jump of the body's turn bigger than a few degrees, also where a chained move takes over
//   fps       the same body turn at the blow at 30, 60 and 144 fps (frame-rate independent, within a few degrees)
//   walk      walking through a blow the hips stay over the stride (no sideways shift) and the shoulders still twist
//   remote    another player's rig (no feet: avatars.js) plays it too
//   class     the warrior's sword turns her further than the rogue's dagger (weighty vs compact), the wand the least
//   off       ?bodyswing=0 / BODY_SWING.on = false leaves the pose as it was (the layer adds nothing)
//   timing    the attack table (entities.js STYLE) is untouched: durations and hit frames as on master (attackdefs.js view)
//   shots     (argument `shots`) pictures from the real game mid-swing, both directions: SHOTS dir (default scratchpad c81/shots)
//   PORT=9660 node tests/bodyswing81.mjs [rig|shots]
import { serve, browserUp, ok, tally, ROOT, sleep } from './jobs_testkit.mjs';
import { mkdir } from 'node:fs/promises';
const PORT = +(process.env.PORT || 9660), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
const SHOTS = process.env.SHOTS || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/c81/shots';
const srv = await serve(ROOT, PORT), b = await browserUp();
const errors = [];
async function open(mode, q = '', w = 960, h = 540) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname) && /^https?:$/.test(u.protocol), (route) => route.abort());
  const page = await ctx.newPage(); page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/index.html?mouse=0&play=1&nohow=1&nosave=1&lang=en&mode=${mode}&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&god=1${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000, polling: 1000 });
  return { page, ctx };
}
// in the page: run a chain of moves of `style` on a bare V rig, per frame: torso yaw round her, body yaw, hip x, head yaw (rad, root frame)
const RIG = async () => {
  const T = await import('/js/three.module.min.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js'), E = await import('/js/entities.js'), C = await import('/js/catalog.js'), A = await import('/js/attackdefs.js');
  const rnd = Math.random; let seed = 7; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const q = new T.Quaternion(), v = new T.Vector3();
  const yawOf = (r, o) => { r.root.getWorldQuaternion(q).invert(); const w = o.getWorldQuaternion(new T.Quaternion()); v.set(0, 0, 1).applyQuaternion(q.multiply(w)); return Math.atan2(v.x, v.z); };
  // steps: [stepIx...] chained like the Player (each next one at the last hit + .12); o: dt, walk, remote, on, wpn
  window.__bsRun = (style, steps, o = {}) => {
    const dt = o.dt || 1 / 60, S = E.STYLE[style], wpn = o.wpn || 'village_blade';
    M.BODY_SWING.on = o.on !== false;
    const r = M.makeV(); M.equipWeapon(r, W.makeWeapon(wpn), style); r.style = style; __g.scene.add(r.root);
    const st = { moving: false, speed: 1, calm: false, style, attackT: -1, combo: 0, roll: -1, ground: () => 0, feet: o.remote ? undefined : { x: 0, z: 0, fa: 0, left: 0, hit: 1, rem: 0, n: 0 } };
    for (let i = 0; i < Math.round(1.2 / dt); i++) M.animateRig(r, dt, st);
    const sp = C.paceOf({ style, rate: o.rate || 1 }) / C.ATK_SLOW, out = []; let T0 = 0, phase = 0;
    for (let k = 0; k < steps.length; k++) {
      const mv = S.steps[steps[k]], dur = mv.dur / sp, last = mv.h[mv.h.length - 1][0], end = k < steps.length - 1 ? last + .12 : 1.25;
      for (let u = 0; u < end; u += dt / dur) {
        const a = u < 1 ? u : -1; st.attackT = a; st.combo = mv.pose ?? steps[k]; st.move = a >= 0 ? mv.move || null : null; st.atkDur = dur;
        st.moving = !!o.walk; if (o.walk) phase += dt;
        if (st.feet) Object.assign(st.feet, { hit: a >= 0 ? last : 1, n: a >= 0 ? mv.h.length : 0, left: 0, rem: 0 });
        M.animateRig(r, dt, st); r.root.updateMatrixWorld(true);
        out.push({ k, u: +u.toFixed(4), t: T0 + u * dur, torso: yawOf(r, r.torso), body: r.body.rotation.y, hipYaw: yawOf(r, r.hip), hx: r.hip.position.x, head: yawOf(r, r.head), hits: mv.h.map((h) => h[0]) });
      }
      T0 += end * dur;
    }
    r.root.removeFromParent(); M.BODY_SWING.on = true; Math.random = rnd; seed = 7;
    return out;
  };
  window.__bsTable = () => JSON.stringify(Object.fromEntries(Object.entries(E.STYLE).map(([k, s]) => [k, [...s.steps, s.heavy].map((m) => [m.dur, m.h.map((h) => h[0]), m.pose ?? null, m.move || null, m.step ?? null].join(' ')).join(' | ')])));
  window.__bsDefs = () => A.allDefs().map((d) => [d.id, d.baseDur, d.hitTimes.join('/'), d.phases.chainAt.toFixed(2), d.impact, d.collision].join(' '));
};
const rng = (F, key, k) => { const xs = F.filter((f) => k == null || f.k === k).map((f) => f[key]); return Math.max(...xs) - Math.min(...xs); };
const atHit = (F, k, key, i = 0) => { const fr = F.filter((f) => f.k === k); const h = fr[0].hits[i]; let best = fr[0]; for (const f of fr) if (Math.abs(f.u - h) < Math.abs(best.u - h)) best = f; return best[key]; };
const velAtHit = (F, k, key, i = 0) => { const fr = F.filter((f) => f.k === k), h = fr[0].hits[i]; const a = fr.filter((f) => f.u >= h - .08 && f.u <= h + .08); return a[a.length - 1][key] - a[0][key]; };
const maxStep = (F, key) => { let m = 0; for (let i = 1; i < F.length; i++) m = Math.max(m, Math.abs(F[i][key] - F[i - 1][key])); return m; };
const D = (x) => +(x * 57.3).toFixed(1);

if (want('rig')) {
  // campaign families
  const { page, ctx } = await open('campaign');
  await page.evaluate(RIG);
  const run = (style, steps, o) => page.evaluate(([s, st, o]) => __bsRun(s, st, o), [style, steps, o || {}]);
  for (const [style, wpn, steps] of [['blade', 'village_blade', [0, 1]], ['twohand', 'flamberge', [0, 1]], ['dual', 'harbor_daggers', [0, 1]]]) {
    const on = await run(style, steps, { wpn }), off = await run(style, steps, { wpn, on: false });
    const tOn = rng(on, 'torso', 0), tOff = rng(off, 'torso', 0);
    ok(`whole/${style}: the chest sweeps further round her with the body layer (deg, step 0: at least 14 degrees more)`, tOn - tOff > .25, { on: D(tOn), off: D(tOff) });
    ok(`whole/${style}: hips and legs turn with it (body/hip yaw range grows) and the head follows`, rng(on, 'hipYaw', 0) > rng(off, 'hipYaw', 0) + .2 && rng(on, 'head', 0) > rng(off, 'head', 0) + .05, { hipOn: D(rng(on, 'hipYaw', 0)), hipOff: D(rng(off, 'hipYaw', 0)), headOn: D(rng(on, 'head', 0)), headOff: D(rng(off, 'head', 0)) });
    if (style !== 'dual') {
      const v0 = velAtHit(on, 0, 'hipYaw'), v1 = velAtHit(on, 1, 'hipYaw');
      ok(`alt/${style}: step 0 and step 1 turn the body opposite ways through their blows (R->L then L->R)`, v0 * v1 < 0 && Math.abs(v0) > .05 && Math.abs(v1) > .05, { v0: D(v0), v1: D(v1) });
    } else {
      const v0 = velAtHit(on, 0, 'hipYaw', 0), v1 = velAtHit(on, 0, 'hipYaw', 1);
      ok('alt/dual: the cross turns the body one way for the right blade and back for the left one', v0 * v1 < 0, { v0: D(v0), v1: D(v1) });
    }
    const hx = on.map((f) => f.hx), lo = Math.min(...hx), hi = Math.max(...hx);
    ok(`weight/${style}: the hips shift onto one foot and across to the other (cm, through the chained moves)`, lo < -.02 && hi > .02, { min: +(lo * 100).toFixed(1), max: +(hi * 100).toFixed(1) });
    ok(`off/${style}: with the layer off the hips never shift sideways`, Math.max(...off.map((f) => Math.abs(f.hx))) < 1e-3);
    ok(`smooth/${style}: no new jumps: the hips' and chest's largest turn in a 1/60 s frame stays within 3 degrees (+25%) of the keys' own (chained moves too)`, maxStep(on, 'hipYaw') <= maxStep(off, 'hipYaw') * 1.25 + .052 && maxStep(on, 'torso') <= maxStep(off, 'torso') * 1.25 + .052, { hip: D(maxStep(on, 'hipYaw')), hipOff: D(maxStep(off, 'hipYaw')), torso: D(maxStep(on, 'torso')), torsoOff: D(maxStep(off, 'torso')) });
  }
  // frame-rate independence (sword, chained)
  const f30 = await run('blade', [0, 1], { dt: 1 / 30 }), f60 = await run('blade', [0, 1], { dt: 1 / 60 }), f144 = await run('blade', [0, 1], { dt: 1 / 144 });
  const h30 = atHit(f30, 1, 'hipYaw'), h60 = atHit(f60, 1, 'hipYaw'), h144 = atHit(f144, 1, 'hipYaw');
  ok('fps: the hips\' turn at the second blow is the same at 30, 60 and 144 fps (within 6 degrees)', Math.abs(h30 - h60) < .105 && Math.abs(h144 - h60) < .105, { f30: D(h30), f60: D(h60), f144: D(h144) });
  // walking and the remote rig
  const wk = await run('blade', [0, 1], { walk: true }), wkOff = await run('blade', [0, 1], { walk: true, on: false });
  ok('walk: walking through a blow the hips stay over the stride (no sideways shift) and the chest still twists further', Math.max(...wk.map((f) => Math.abs(f.hx))) < .005 && rng(wk, 'torso', 0) > rng(wkOff, 'torso', 0) + .12, { hx: Math.max(...wk.map((f) => Math.abs(f.hx))), on: D(rng(wk, 'torso', 0)), off: D(rng(wkOff, 'torso', 0)) });
  const rem = await run('blade', [0, 1], { remote: true }), remOff = await run('blade', [0, 1], { remote: true, on: false });
  ok('remote: another player\'s rig (no feet) plays the whole-body swing too', rng(rem, 'hipYaw', 0) > rng(remOff, 'hipYaw', 0) + .2, { on: D(rng(rem, 'hipYaw', 0)), off: D(rng(remOff, 'hipYaw', 0)) });
  // attack speed: a fast weapon plays the same swing, faster (the turn at the blow scaled at most to BODY_SWING.minK)
  const fast = await run('blade', [0, 1], { rate: 1.8 });
  ok('speed: a faster attack speed plays the alternation faster (same order, shorter), still turning the body', fast[fast.length - 1].t < f60[f60.length - 1].t * .7 && velAtHit(fast, 0, 'hipYaw') * velAtHit(fast, 1, 'hipYaw') < 0, { slow: +f60[f60.length - 1].t.toFixed(2), fast: +fast[fast.length - 1].t.toFixed(2) });
  const table = await page.evaluate(() => __bsTable());
  await ctx.close();
  // master's table, for "the timing is untouched"
  const { masterTree } = await import('./jobs_testkit.mjs');
  const mt = await masterTree('4b726f9', '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/c81/base');
  const srvM = await serve(mt, PORT + 1);
  { const ctx2 = await b.newContext(), p2 = await ctx2.newPage(); await p2.goto(`http://localhost:${PORT + 1}/index.html?mouse=0&nohow=1&nosave=1`, { waitUntil: 'domcontentloaded' });
    const tm = await p2.evaluate(async () => { const E = await import('/js/entities.js'); return JSON.stringify(Object.fromEntries(Object.entries(E.STYLE).map(([k, s]) => [k, [...s.steps, s.heavy].map((m) => [m.dur, m.h.map((h) => h[0]), m.pose ?? null, m.move || null, m.step ?? null].join(' ')).join(' | ')]))); });
    ok('timing: every campaign move\'s length, hit frames, pose, move and step are as on master', tm === table); await ctx2.close(); }
  srvM.close();
  // online families (the jobs' styles: dagger, staff, wand, bow)
  const O = await open('online');
  await O.page.evaluate(RIG);
  const orun = (style, steps, o) => O.page.evaluate(([s, st, o]) => __bsRun(s, st, o), [style, steps, o || {}]);
  const dg = await orun('dagger', [0, 1]), dgOff = await orun('dagger', [0, 1], { on: false });
  const dv0 = velAtHit(dg, 0, 'hipYaw'), dv1 = velAtHit(dg, 1, 'hipYaw');
  // motion221 (Roy 21.11: the dagger's basic blows are jabs): both jabs drive the right shoulder forward, so the hips turn the same way
  // through both (no longer the slash / reverse-cut alternation)
  ok('alt/dagger (motion221): the rogue\'s two jabs both turn her into the thrust (same way, the body still turning)', dv0 * dv1 > 0 && Math.abs(dv0) > .05 && Math.abs(dv1) > .05, { v0: D(dv0), v1: D(dv1) });
  ok('whole/dagger: the whole body sweeps (chest range on vs off)', rng(dg, 'torso', 0) > rng(dgOff, 'torso', 0) + .2, { on: D(rng(dg, 'torso', 0)), off: D(rng(dgOff, 'torso', 0)) });
  ok('smooth/dagger: no new jumps (hips and chest within 3 degrees +25% of the keys\' own a frame, chained)', maxStep(dg, 'hipYaw') <= maxStep(dgOff, 'hipYaw') * 1.25 + .052 && maxStep(dg, 'torso') <= maxStep(dgOff, 'torso') * 1.25 + .052, { hip: D(maxStep(dg, 'hipYaw')), hipOff: D(maxStep(dgOff, 'hipYaw')), torso: D(maxStep(dg, 'torso')), torsoOff: D(maxStep(dgOff, 'torso')) });
  const sw = await orun('blade', [0]), wd = await orun('wand', [0, 1], { wpn: 'village_blade' }), st = await orun('staff', [1]);
  ok('class: the warrior\'s sword turns her hips further than the rogue\'s dagger, the wand the least (weighty / compact / graceful)', rng(sw, 'hipYaw', 0) > rng(dg, 'hipYaw', 0) && rng(dg, 'hipYaw', 0) > rng(wd, 'hipYaw', 0), { sword: D(rng(sw, 'hipYaw', 0)), dagger: D(rng(dg, 'hipYaw', 0)), wand: D(rng(wd, 'hipYaw', 0)), staffSweep: D(rng(st, 'hipYaw', 0)) });
  const bw = await orun('bow', [0]), bwOff = await orun('bow', [0], { on: false });
  ok('archer: the bow\'s draw keeps its line (no sideways sweep of the hips added)', Math.abs(rng(bw, 'hipYaw', 0) - rng(bwOff, 'hipYaw', 0)) < .03 && Math.max(...bw.map((f) => Math.abs(f.hx))) < .005, { on: D(rng(bw, 'hipYaw', 0)), off: D(rng(bwOff, 'hipYaw', 0)) });
  const defs = await O.page.evaluate(() => __bsDefs());
  ok('defs: every style\'s moves are in the attack registry (attackdefs.js), the online ones too', ['blade:p0', 'blade:bash', 'dual:cross', 'dagger:p0', 'bow:p0', 'staff:p2'].every((id) => defs.some((d) => d.startsWith(id + ' '))), defs.length);
  await O.ctx.close();
}

if (want('shots')) {
  // pictures from the real game: the heroine striking a training foe, paused mid-swing, the R->L cut and the L->R cut
  await mkdir(SHOTS, { recursive: true });
  const { page, ctx } = await open('campaign', '', 640, 400);
  await page.evaluate(async () => { const T = await import('/js/three.module.min.js'); window.__budget = 0; T.Clock.prototype.getDelta = function () { this.oldTime = performance.now(); if (window.__budget > 0) { window.__budget--; return 1 / 60; } return 0; }; });
  const adv = async (n) => { await page.evaluate((n) => { window.__budget = n; }, n); await page.waitForFunction(() => window.__budget === 0, null, { timeout: 300000, polling: 20 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  await page.evaluate(() => { const g = __g; for (const e of g.enemies || []) { e.dead = true; if (e.rig?.root) e.rig.root.visible = false; } g.enemies.length = 0; if (g.spawner) g.spawner.update = () => {}; document.querySelectorAll('#hud, .hud, #ui').forEach((x) => { x.style.visibility = 'hidden'; }); });
  await adv(30);
  for (const [name, step, frac] of [['swing_RtoL', 0, .3], ['swing_LtoR', 1, .3], ['swing_RtoL_follow', 0, .5]]) {
    const n = await page.evaluate(([step, frac]) => { const g = __g, p = g.player, st = p.style; p.cancelAttack(); p.comboWin = step ? 1 : 0; p.combo = step ? step - 1 : 0; p.atkCd = 0;
      p.startMove(st, step, { move: { x: 0, y: 0 } }, { x: 0, y: 0 }, false); return Math.max(1, Math.round(frac * p.atkDur * 60)); }, [step, frac]);
    await adv(n);
    await page.screenshot({ path: `${SHOTS}/${name}.png`, clip: { x: 170, y: 60, width: 300, height: 280 } });
    console.log('  shot', `${SHOTS}/${name}.png`);
    await adv(80);
  }
  await ctx.close();
}
ok('no page errors', !errors.length, errors.slice(0, 2));
await b.close(); srv.close();
const { pass, fail } = tally(); console.log(`BODYSWING81: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
