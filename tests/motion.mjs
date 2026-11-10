// Motion (Roy 29.10: "see how you make the character's movements smoother and more human"): a bare V rig stepped at a
// fixed dt through the Player's own numbers (walk 5.4 m/s, sprint x1.65, turn 1-.0001^dt, a roll .38 s, a blow, a skill):
//   1. no one-frame jumps where the poses change hands: setting off (the hips), stopping (the legs), a skill's first frame,
//      the end of a blow: every bone turns less than 40 degrees in a 1/60 s step there (the start of a roll: 50)
//   2. the body answers its motion: the chest leans forward as she sets off and back as she stops, banks into a turn with the
//      head leading; the same lean at 30 and 60 fps (within 25%); settled again once she stands
//   3. the stride lifts the feet more at a run than at a walk (gaitPhase G.H)
//   5. (Roy 29.10, the rest of the combos) every combo step chained as played and the charged blow: their timing as on master
//      and a cap per step on the most any bone turns in one frame (~50 where the weapon allows; see LIM)
//   4. the first cut of the combo (Roy 29.10: "smooth the sword's first combo cut"): the sword's, the axe's, the great
//      weapon's and the dual cross keep their timing (STYLE: duration, hit frames, combo window) to the digit, no bone turns
//      more than ~45 degrees in a 1/60 s step through the blow (measured in the body's own frame, fight and calm; the great
//      weapon's off hand 60, the axe's wrist 65), and the sword's wind-up shows: the blade rises from the low hold before it cuts
//   node tests/motion.mjs     (starts its own static server on PORT, default: any free port)
// Prints one line per check and "MOTION: n passed, m failed"; exits 1 on any failure.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const PW = process.env.PW_CORE || '/tmp/claude-0/-home-claude/74703188-d8f3-55f1-abdd-58bc3f840e0b/scratchpad/npm/node_modules/playwright-core/index.mjs';
const { chromium } = await import(PW);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + JSON.stringify(info) : ''}`); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = http.createServer(async (req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try { const b = await readFile(p); res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => srv.listen(+(process.env.PORT || 0), r));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = []; page.on('pageerror', (e) => { errors.push(String(e.stack || e)); console.log('PAGEERROR', String(e.stack || e).slice(0, 300)); });
await page.goto(`http://localhost:${srv.address().port}/index.html?mouse=0&play=1&nohow=1&nosave=1&lvl=40&story=ch2&place=elaia&dx=45&dz=10&hour=11&lang=en&god=1`);
await page.waitForFunction(() => window.__g && __g.state === 'play' && __g.player?.rig && !__g.cutscene, null, { timeout: 600000, polling: 1000 });
const R = await page.evaluate(async () => {
  __g.paused = true;
  // (the same rigs every run: the body's breath and sway start at a random phase, bodyDyn, which moved some peaks by ~15 degrees)
  const rnd = Math.random; let seed = 11; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const T = await import('/js/three.module.min.js'), M = await import('/js/models.js'), W = await import('/js/weapons.js');
  const B = ['hip', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
  const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  // drive(i, st, S) per frame sets st and S.v (speed), S.head (heading); returns per frame {step: max bone turn (deg), bone, tx, tz, hy, footY}
  function scene(wpn, n, drive, dt = 1 / 60) {
    const r = M.makeV(), style = W.WEAPONS[wpn]?.style || 'blade'; M.equipWeapon(r, W.makeWeapon(wpn), style); r.style = style; __g.scene.add(r.root);
    const st = { moving: false, speed: 1, run: false, calm: false, style, attackT: -1, combo: 0, roll: -1, ground: () => 0, feet: { x: 0, z: 0, fa: 0, left: 0, hit: 1, rem: 0 } };
    const S = { v: 0, head: 0, face: 0, x: 0, z: 0 }, out = [];
    for (let i = 0; i < Math.round(1.5 / dt); i++) M.animateRig(r, dt, st);
    let prev = B.map((k) => r[k].quaternion.clone());
    for (let i = 0; i < n; i++) {
      st.attackT = -1; st.roll = -1; st.skill = null; drive(i * dt, st, S);
      if (st.moving || on(st.roll)) S.face = on(st.roll) ? S.head : lerpAng(S.face, S.head, 1 - Math.pow(.0001, dt));
      S.x += Math.sin(S.head) * S.v * dt; S.z += Math.cos(S.head) * S.v * dt;
      r.root.position.set(S.x, 0, S.z); r.root.rotation.y = S.face; Object.assign(st.feet, { x: S.x, z: S.z, fa: S.face });
      M.animateRig(r, dt, st); r.root.updateMatrixWorld(true);
      let step = 0, bone = ''; B.forEach((k, j) => { const a = 2 * Math.acos(Math.min(1, Math.abs(r[k].quaternion.dot(prev[j])))) * 57.3; if (a > step) { step = a; bone = k; } prev[j].copy(r[k].quaternion); });
      const fy = Math.max(...['kneeL', 'kneeR'].map((k) => r[k].localToWorld(new T.Vector3(0, -.342, 0)).y));
      out.push({ t: i * dt, step, bone, tx: r.torso.rotation.x, tz: r.torso.rotation.z, hy: r.head.rotation.y, bp: r._bd?.p || 0, fy, undo: !!r._undo?.length });
    }
    r.root.removeFromParent(); return out;
    function on(v) { return typeof v === 'number' && v >= 0; }
  }
  const max = (F, a, b) => F.filter((f) => f.t >= a && f.t < b).reduce((m, f) => (f.step > m.step ? f : m), { step: 0 });
  const res = {};
  // 1. hand-overs (the village spear: a side-on guard, both hands on the haft)
  let F = scene('village_spear', 90, (t, st, S) => { S.v = t >= .5 ? 5.4 : 0; st.moving = S.v > 0; });
  res.setOff = max(F, .48, .8);
  F = scene('village_spear', 120, (t, st, S) => { const m = t < 1; S.v = m ? 8.91 : 0; st.moving = st.run = m; st.speed = m ? 1.55 : 1; });
  res.stop = max(F, 1, 2);
  F = scene('village_spear', 100, (t, st, S) => { const u = (t - .3) / .9; if (u >= 0 && u < 1) st.skill = { id: 'dash', t: u }; });
  res.skill = max(F, .29, .5); res.skillEnd = max(F, 1.15, 1.6);
  F = scene('village_spear', 100, (t, st, S) => { const u = (t - .3) / .443; if (u >= 0 && u < 1) { st.attackT = u; st.combo = 0; } });
  res.blowEnd = max(F, .3 + .443 - .02, 1.6);
  F = scene('village_spear', 60, (t, st, S) => { const u = (t - .3) / .38; if (t < .3) { S.v = 5.4; st.moving = true; } else if (u < 1) { st.moving = false; st.roll = u; S.v = 13.2 * (1 - u / 2); } else { S.v = 0; st.moving = false; } });
  res.rollStart = max(F, .3, .36);
  // 2. the body: lean on setting off and stopping (sword, calm), a turn, 30 vs 60 fps, standing still
  const lean = (dt) => { const F = scene('village_blade', Math.round(2.4 / dt), (t, st, S) => { st.calm = true; const m = t >= .3 && t < 1.5; S.v = m ? 5.4 : 0; st.moving = m; }, dt);
    // (the lean bodyDyn lays over the chest, rad)
    return { fwd: Math.max(...F.filter((f) => f.t >= .3 && f.t < .8).map((f) => f.bp)), back: Math.min(...F.filter((f) => f.t >= 1.5 && f.t < 1.9).map((f) => f.bp)), still: Math.max(...F.filter((f) => f.t > 2.2).map((f) => Math.abs(f.bp))) };
  };
  res.lean60 = lean(1 / 60); res.lean30 = lean(1 / 30);
  F = scene('village_blade', 120, (t, st, S) => { st.calm = true; S.v = 5.4; st.moving = true; S.head = t < .6 ? 0 : 1.6; });
  res.turn = { bank: Math.min(...F.filter((f) => f.t > .6 && f.t < 1).map((f) => f.tz)), head: Math.max(...F.filter((f) => f.t > .6 && f.t < 1).map((f) => f.hy)) };
  // 3. foot lift: walk vs run
  const lift = (v, run) => { const F = scene('village_blade', 120, (t, st, S) => { S.v = v; st.moving = true; st.run = run; st.speed = run ? 1.55 : 1; }); return Math.max(...F.filter((f) => f.t > 1).map((f) => f.fy)); };
  res.liftWalk = lift(5.4, false); res.liftRun = lift(8.91, true);
  // 4. first cuts: every bone's and the weapon's turn per 1/60 s step in the root's frame, through the blow and 20 frames on
  const E = await import('/js/entities.js'), C = await import('/js/catalog.js');
  const RB = ['hip', 'torso', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR'];
  const cut = (wpn) => { let bone = { a: 0 }, wdir = { a: 0 }, rise = 0, windup = 0, fbone = 0, fweapon = 0;
    for (const calm of [false, true]) {
      const style = W.WEAPONS[wpn].style, r = M.makeV(); M.equipWeapon(r, W.makeWeapon(wpn), style); r.style = style; __g.scene.add(r.root);
      const mv = E.STYLE[style].steps[0], dur = mv.dur / ((W.WEAPONS[wpn].speed || 1) / C.ATK_SLOW), dt = 1 / 60, hit = mv.h[0][0];
      const st = { moving: false, speed: 1, calm, style, attackT: -1, combo: 0, roll: -1, ground: () => 0 };
      for (let i = 0; i < 90; i++) M.animateRig(r, dt, st);
      const qr = new T.Quaternion(), RQ = (k) => { r.root.getWorldQuaternion(qr).invert(); return qr.clone().multiply(r[k].getWorldQuaternion(new T.Quaternion())); };
      const WD = () => new T.Vector3(0, 0, 1).transformDirection(r.weaponR.matrixWorld).applyQuaternion(r.root.getWorldQuaternion(qr).invert());
      r.root.updateMatrixWorld(true); let prev = RB.map(RQ), pd = WD(); const y0 = pd.y;
      for (let i = 0; i < Math.ceil(dur / dt) + 20; i++) {
        const u = i * dt / dur; st.attackT = u < 1 ? u : -1; st.combo = mv.pose ?? 0; st.move = u < 1 ? mv.move || null : null;
        M.animateRig(r, dt, st); r.root.updateMatrixWorld(true);
        RB.forEach((k, j) => { const q = RQ(k), a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(prev[j])))) * 57.3; if (a > bone.a) bone = { a, k, u, calm }; if (!calm) fbone = Math.max(fbone, a); prev[j] = q; });
        const d = WD(), a = Math.acos(Math.min(1, d.dot(pd))) * 57.3; if (a > wdir.a) wdir = { a, u, calm }; if (!calm) fweapon = Math.max(fweapon, a); pd = d;
        if (u < hit && !calm) { rise = Math.max(rise, d.y - y0); if (d.y - y0 > .05) windup++; }
      }
      r.root.removeFromParent();
    }
    return { bone: +bone.a.toFixed(1), at: bone.k + '@' + bone.u.toFixed(2) + (bone.calm ? ' calm' : ''), weapon: +wdir.a.toFixed(1), rise: +rise.toFixed(2), windup, fbone: +fbone.toFixed(1), fweapon: +fweapon.toFixed(1) };
  };
  res.cuts = { sword: cut('village_blade'), axe: cut(Object.keys(W.WEAPONS).find((i) => C.catOf(i) === 'axe1')), great: cut('flamberge'), dual: cut('harbor_daggers') };
  const s0 = (k) => { const m = E.STYLE[k].steps[0]; return [m.dur, m.h.map((h) => h[0]).join('/'), m.pose ?? '', m.move || ''].join(' '); };
  // 5. every step of every combo, chained as the Player plays them (each the moment the last ends), and the charged blow
  //    from the guard: the most any bone turns in one 1/60 s step (the body's frame), and the whole STYLE table's timing
  res.table = JSON.stringify(Object.fromEntries(Object.entries(E.STYLE).map(([k, s]) => [k, [...s.steps, s.heavy].map((m) => [m.dur, m.h.map((h) => h[0]), m.pose ?? null, m.move || null, m.step ?? null].join(' ')).join(' | ')])));
  const ofc = (c) => Object.keys(W.WEAPONS).find((i) => C.catOf(i) === c), CB = RB;
  const chain = (wpn) => {
    const style = W.WEAPONS[wpn].style, r = M.makeV(); M.equipWeapon(r, W.makeWeapon(wpn), style); r.style = style; __g.scene.add(r.root);
    const S = E.STYLE[style], dt = 1 / 60, sp = (W.WEAPONS[wpn].speed || 1) / C.ATK_SLOW, out = [];
    const st = { moving: false, speed: 1, calm: false, style, attackT: -1, combo: 0, roll: -1, ground: () => 0 };
    for (let i = 0; i < 90; i++) M.animateRig(r, dt, st);
    const qr = new T.Quaternion(), RQ = (k) => { r.root.getWorldQuaternion(qr).invert(); return qr.clone().multiply(r[k].getWorldQuaternion(new T.Quaternion())); };
    r.root.updateMatrixWorld(true); let prev = CB.map(RQ);
    for (const [mv, ci] of [...S.steps.map((m, i) => [m, i]), [S.heavy, 'heavy']]) {
      const dur = mv.dur / sp, n = Math.ceil(dur / dt) + (ci === 'heavy' || ci === S.steps.length - 1 ? 20 : 0);
      if (ci === 'heavy') { st.attackT = -1; st.move = null; for (let i = 0; i < 60; i++) M.animateRig(r, dt, st); r.root.updateMatrixWorld(true); prev = CB.map(RQ); }
      let w = { a: 0 };
      for (let i = 0; i < n; i++) { const u = i * dt / dur; st.attackT = u < 1 ? u : -1; st.combo = mv.pose ?? 0; st.move = u < 1 ? mv.move || null : null;
        M.animateRig(r, dt, st); r.root.updateMatrixWorld(true);
        CB.forEach((k, j) => { const q = RQ(k), a = 2 * Math.acos(Math.min(1, Math.abs(q.dot(prev[j])))) * 57.3; if (a > w.a) w = { a: +a.toFixed(1), k, u: +u.toFixed(2) }; prev[j] = q; }); }
      out.push(w);
    }
    r.root.removeFromParent(); return out;
  };
  res.chains = { sword: chain('village_blade'), axe: chain(ofc('axe1')), great: chain('flamberge'), polearm: chain('village_spear'), spear: chain(Object.keys(W.WEAPONS).find((i) => W.WEAPONS[i].style === 'spear')), dual: chain('harbor_daggers') };
  res.timing = { blade: s0('blade'), twohand: s0('twohand'), dual: s0('dual'), slow: C.ATK_SLOW, rate: C.ATK_RATE, win: /comboWin = fin \? 0 : \.55/.test(await (await fetch('/js/entities.js')).text()) };
  Math.random = rnd;
  return res;
});
const pick = (m) => ({ deg: +m.step.toFixed(1), bone: m.bone, t: +(m.t ?? 0).toFixed(3) });
ok('setting off with a side-on guard: no bone turns 40 degrees in a frame (the hips eased square)', R.setOff.step < 40, pick(R.setOff));
ok('stopping from a run: no bone turns 40 degrees in a frame (the stance blends in)', R.stop.step < 40, pick(R.stop));
ok("a skill's first frames: no bone turns 40 degrees in a frame (crossfaded)", R.skill.step < 40, pick(R.skill));
ok("a skill's end: no bone turns 40 degrees in a frame", R.skillEnd.step < 40, pick(R.skillEnd));
ok("a blow's end: no bone turns 40 degrees in a frame (the off hand stays on the haft's line)", R.blowEnd.step < 40, pick(R.blowEnd));
ok("a roll's first frames: no bone turns 50 degrees in a frame (the tuck itself is authored over ~0.07 s; it flipped the off hand ~170)", R.rollStart.step < 50, pick(R.rollStart));
ok('setting off: the chest leans forward (and back on the stop)', R.lean60.fwd > .03 && R.lean60.back < -.02, R.lean60);
ok('the same lean at 30 fps as at 60 (within 25%)', Math.abs(R.lean30.fwd - R.lean60.fwd) < .25 * R.lean60.fwd && Math.abs(R.lean30.back - R.lean60.back) < .25 * Math.abs(R.lean60.back), { l30: R.lean30, l60: R.lean60 });
ok('a left turn: the chest banks into it and the head leads it', R.turn.bank < -.02 && R.turn.head > .05, R.turn);
ok('standing still a while: the lean has settled', R.lean60.still < .005, R.lean60.still);
ok('the feet lift higher at a run than at a walk', R.liftRun > R.liftWalk + .05, { walk: +R.liftWalk.toFixed(3), run: +R.liftRun.toFixed(3) });
const K = R.cuts;
ok("the first cuts keep their timing (STYLE step 0: duration, hit frames, pose, move; ATK_SLOW 1.3 / ATK_RATE, Roy 07.11; the .55 s combo window)", R.timing.blade === '0.25 0.3 0 ' && R.timing.twohand === '0.42 0.42 0 ' && R.timing.dual === '0.42 0.28/0.78 0 cross' && R.timing.slow === 1.3 / R.timing.rate && R.timing.win, R.timing);
ok("the sword's first cut: no bone turns 48 degrees in a frame, nor the blade 45 (it snapped ~95 / 53)", K.sword.bone < 48 && K.sword.weapon < 45, K.sword);
ok("the sword's first cut winds up: the blade rises from the low hold before it cuts down (it stayed under it, or flicked up for a frame)", K.sword.rise > .2 && K.sword.windup >= 3, K.sword);
ok("the axe's first cut (the same keys): no bone turns 65 degrees in a frame (it snapped ~96-111; its single edge turns half round between the wind-up and the cut)", K.axe.bone < 65 && K.axe.weapon < 45, K.axe);
ok("the great weapon's first cut: no bone turns 60 degrees in a frame, nor the blade 45 (it snapped 132 / 82)", K.great.bone < 60 && K.great.weapon < 45, K.great);
ok("the dual cross in a fight: no bone turns 66 degrees in a frame, nor a blade 45 (it snapped ~150 / 127; feel62: the bigger arcs, 50 -> 66, see LIM)", K.dual.fbone < 66 && K.dual.fweapon < 45, K.dual);
ok("the dual cross out of the calm hang: no bone turns 80 degrees in a frame (it snapped ~150-177; the hang sits past aimHand's seam)", K.dual.bone < 80, K.dual);
const TABLE = '{"blade":"0.25 0.3 0   | 0.25 0.3 1   | 0.5 0.28,0.6 2 bash 0.55 | 0.44 0.45 2  0.55","twohand":"0.42 0.42 0   | 0.42 0.42 1   | 0.62 0.52 2  0.45 | 0.62 0.5 2  0.5","polearm":"0.3 0.38 0   | 0.3 0.38 1   | 0.6 0.5 2 spin 0.5 | 0.46 0.45 2  0.55","spear":"0.26 0.4 0   | 0.26 0.4 1   | 0.46 0.5 2  1 | 0.44 0.45 2  0.55","dual":"0.42 0.28,0.78 0 cross  | 0.48 0.15,0.45,0.75 0 flurry 0.5 | 0.5 0.5 3  0.45 | 0.5 0.5 3  0.5"}';
ok('every combo step and charged blow keeps its timing (STYLE: duration, hit frames, pose, move, step; as on master 29.10)', R.table === TABLE, R.table === TABLE ? '' : R.table);
// the most any bone turns in one frame, per step [c1, c2, c3, charged] (master 29.10, for scale: sword 77/47/94/161, axe 111/43/96/~160,
// great 132/51/165/165, polearm 40/34/26/88, hoplite 101/~127/69/~60, pair 149/115/172/172)
// combat57 (Roy 09.11, "much more dramatic attacks", models.js DRAMA): the caps of the blows the bigger body motion touches are raised by what it adds (sword 2nd 52 -> 62, great 3rd/4th 58 -> 70, polearm 4th 95 -> 130, spear 2nd/3rd 65/48 -> 70/55)
// feel62 (Roy 09.11 again: "the whole arm must really move"; models.js DRAMA v2: shoulder turn x1.45, hands x1.22, the weapon's line x1.12, the whole
// body coiling with the shoulders): a bigger arc in the same time is a faster arc, so the peak turn per frame AT THE SWING grows with it (~x1.15-1.3).
// The caps of the steps it touches are raised by that much (sword 2nd 62 -> 68, axe 2nd / charged 52 / 65 -> 60 / 78, great 3rd / charged 70 -> 78,
// polearm spin 30 -> 40, spear 3rd 55 -> 66, pair 1st / 2nd / 3rd / charged 52 / 45 / 65 / 65 -> 66 / 50 / 68 / 68). A one-frame FLIP of an arm (its IK
// seam) is still caught: the shield bash's stab flipped the sword arm 80 degrees at x1.22 and plays combat57's arm factors instead (DRAMA_MOVE.bash)
const LIM = { sword: [48, 68, 40, 65], axe: [65, 60, 40, 78], great: [58, 40, 78, 78], polearm: [45, 35, 40, 130], spear: [50, 70, 66, 65], dual: [66, 50, 68, 68] };
for (const [k, L] of Object.entries(LIM)) ok(`${k}: chained combo and charged blow, no bone turns more than ${L.join('/')} degrees in a frame`, R.chains[k].every((w, i) => w.a < L[i]), R.chains[k].map((w) => `${w.a} ${w.k}@${w.u}`).join(' | '));
ok('no page errors', !errors.length, errors[0]?.slice(0, 160));
console.log(`MOTION: ${pass} passed, ${fail} failed`);
await browser.close(); srv.close();
process.exit(fail ? 1 : 0);
