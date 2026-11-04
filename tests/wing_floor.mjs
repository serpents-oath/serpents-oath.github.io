// Wings and the floor (Roy 3.11: "if you have wings, then there are all kinds of attacks that make you go into the floor").
// The wings' hover (models.js hoverRig) lifts r.body; the pose overlays (poseVar: every skill's own variant of its pose, carryV, ...)
// snapshot r.body on the rig's undo list BEFORE the hover is added, and the next frame put that snapshot back. The old frame start
// took last frame's hover off AFTER that restore, so it came off twice, and the body's decay toward 0 added one more hover lower
// every frame: every skill variant #1 and up sank her ~1.7 m (30 fps), 2.9 m (60 fps), the body, legs and arms under the ground.
// Runs the online game in headless Chromium with the ADMIN Seraph wings on (staff.putOn), stands her on flat dry ground and steps
// her rig by hand (models.js animateRig, 30 fps) through each pose of every skill (every variant of every pose) and through every
// step of the basic combos of each weapon style, sampling the lowest point of her body (legs, torso, head, arms; not the wings or
// the weapons) against the terrain under it every frame:
//   floor    with wings the lowest point is never lower under the ground than the same pose bare (tolerance TOL)
//   float    she still floats (idle clearance over FLOAT_MIN: the hover is composed with every pose, not dropped)
//   bare     without wings the rig is never lifted (no hover state)
//   (skill whirl, variant 1, is a somersault of its own: it dips under the ground with or without wings; left out of "floor")
//   PORT=11601 node tests/wing_floor.mjs [full]       (serves this folder itself; "full": every variant of every pose, ~160 cases)
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';

const PORT = +(process.env.PORT || 11601), FULL = process.argv.includes('full'), TOL = +(process.env.TOL || .03), FLOAT_MIN = .25;
const SOMERSAULT = new Set(['skill:whirl#1']);

// the page side: set her up on flat ground, return the case list; then run one case at a time
const setup = async ([WINGS_, FULL_]) => {
  const g = __g, H = g.hero, p = g.player; if (g.spawner) g.spawner.update = () => {};
  if (WINGS_) { const R = await import('/js/online/staffrole.js'); R.setStaffRole('admin'); g.staffDev = true; g.staff.putOn(); }
  g.godmode = true;
  const Hh = (x, z) => g.world.ground(x, z), q = p.pos; let spot = null;
  for (let r = 30; r < 600 && !spot; r += 8) for (let a = 0; a < 6.28 && !spot; a += .3) {
    const x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (g.townAt?.(x, z) || Hh(x, z) < .5) continue;
    let flat = true; for (let k = 0; k < 16; k++) { const y = Hh(x + Math.sin(k * .39) * 8, z + Math.cos(k * .39) * 8); if (y < .5 || Math.abs(y - Hh(x, z)) > .15) flat = false; }
    if (flat) spot = [x, z];
  }
  await g.teleport(...spot);
  const T = await import('/js/three.module.min.js'), M = await import('/js/models.js'), C = await import('/js/catalog.js');
  const { POSE_VAR } = await import('/js/posevar.js'), { SKILLS } = await import('/js/weapons.js');
  const rig = p.rig, v = new T.Vector3();
  await new Promise((r) => setTimeout(r, 1500));
  const skip = new Set(); (rig.wings || []).forEach((w) => w.traverse((o) => skip.add(o)));
  rig.root.traverse((o) => { if (/gear:sa_staff_(wings|blades)/.test(o.name)) o.traverse((s) => skip.add(s)); });
  const parts = [rig.legL, rig.legR, rig.torso, rig.head, rig.armL, rig.armR].filter(Boolean);
  const low = () => { // (every few vertices of every visible body mesh; the batcher may have moved meshes about, so it is walked each time)
    rig.root.updateMatrixWorld(true); let m = 9;
    for (const part of parts) part.traverse((o) => {
      if (skip.has(o) || !o.isMesh || !o.visible || o.userData.outline || o.userData.fx || o.userData.rbProxy || !o.geometry.attributes.position) return;
      const P = o.geometry.attributes.position, stp = Math.max(1, Math.floor(P.count / 30));
      for (let i = 0; i < P.count; i += stp) { v.fromBufferAttribute(P, i); o.localToWorld(v); const d = v.y - Hh(v.x, v.z); if (d < m) m = d; }
    });
    return m;
  };
  const dt = 1 / 30, st = p.anim, clear = () => Object.assign(st, { skill: null, attackT: -1, move: null });
  window.__run = (f, secs) => {
    clear(); for (let i = 0; i < 20; i++) { p.sync(); M.animateRig(rig, dt, st); } // (settled, the hover up)
    const base = low(); let mn = 9, mt = 0; const n = Math.round(secs / dt);
    for (let i = 0; i < n; i++) { f(st, i / (n - 1)); p.sync(); M.animateRig(rig, dt, st); const d = low(); if (d < mn) { mn = d; mt = i / (n - 1); } }
    clear(); return { base: +base.toFixed(3), min: +mn.toFixed(3), at: +mt.toFixed(2), hov: !!rig._hov };
  };
  const cases = window.__cases = [];
  const anims = [...new Set(Object.values(SKILLS).map((s) => s.anim).filter(Boolean))];
  const vmax = {}; for (const [id, vv] of Object.entries(POSE_VAR)) { const a = SKILLS[id]?.anim; if (a) vmax[a] = Math.max(vmax[a] || 0, vv); }
  for (const a of anims) {
    const vs = FULL_ ? Array.from({ length: Math.min(vmax[a] || 0, 9) + 1 }, (_, i) => i) : [...new Set([0, 1, Math.min(vmax[a] || 0, 6)])];
    for (const vv of vs) cases.push({ k: `skill:${a}#${vv}`, f: (s, t) => { s.skill = { id: a, t, v: vv }; }, dur: Math.max(.6, Math.min(2.5, Object.values(SKILLS).find((s) => s.anim === a)?.dur || 1)) });
  }
  const seen = new Set();
  for (const cat of ['sword1', 'bow', 'dagger', 'wand', 'sword2', 'spear', 'staff']) {
    try { const b = g.jobArms.baseAtLevel(cat, 280), w = C.makeId(b, 280, 0); C.resolve(w); if (!H.weapons.includes(w)) H.weapons.push(w); p.equip(w); p.wearGear(); } catch { continue; }
    const S = p.style, key = p.W.style; if (!S?.steps || seen.has(key)) continue; seen.add(key);
    const all = S.steps.map((m, i) => [m, i]); if (S.heavy) all.push([S.heavy, 'heavy']);
    for (const [m, i] of all) cases.push({ k: `basic:${key}/${cat}#${i}`, f: (s, t) => { s.attackT = t; s.combo = m.pose ?? (typeof i === 'number' ? i : 0); s.move = m.move || null; s.style = key; }, dur: Math.max(.35, m.dur || .5), pre: () => p.cancelAttack?.() });
  }
  return { n: cases.length, wings: rig.wings?.length || 0 };
};
const runCase = (i) => { const c = __cases[i]; c.pre?.(); try { return { k: c.k, ...__run(c.f, c.dur) }; } catch (e) { return { k: c.k, err: String(e).slice(0, 120) }; } };

const srv = await serve(ROOT, PORT), browser = await browserUp();
try {
  const sweep = async (WINGS) => {
    const { page, ctx, errors } = await openGame(browser, PORT, { mode: 'online', lvl: 300, w: 480, h: 270, label: WINGS ? 'wings' : 'bare' });
    const S = await page.evaluate(setup, [WINGS, FULL]);
    const rows = []; for (let i = 0; i < S.n; i++) rows.push(await page.evaluate(runCase, i));
    await ctx.close(); return { S, rows, errors };
  };
  const B = await sweep(false), W = await sweep(true);
  ok('setup: the Seraph wings are on (two wing pivots) and the cases were built', W.S.wings === 2 && W.S.n > 40 && W.S.n === B.S.n, [W.S, B.S.n]);
  // (the ground poses dip a little under the floor themselves: a deep crouch's thigh, a lunge's knee, a somersault; the wings must add no sink to them)
  const by = Object.fromEntries(B.rows.map((r) => [r.k, r]));
  const worse = W.rows.filter((r) => r.err || !by[r.k] || by[r.k].err || r.min < by[r.k].min - TOL);
  ok(`floor: with wings no pose or blow takes her lower under the ground than the same pose without them (more than ${TOL} m), ${W.rows.length} cases`, worse.length === 0, worse.slice(0, 10).map((r) => `${r.k} wings ${r.min} bare ${by[r.k]?.min}`));
  const abs = W.rows.filter((r) => !r.err && r.min < -TOL && !SOMERSAULT.has(r.k) && by[r.k].min >= -TOL);
  ok('floor: no pose that stays above the ground bare goes under it with wings', abs.length === 0, abs.slice(0, 8));
  const flt = W.rows.filter((r) => !r.err && r.base < FLOAT_MIN);
  ok(`float: she still hovers when idle in every case (clearance >= ${FLOAT_MIN} m)`, flt.length === 0, flt.slice(0, 6));
  const lift = W.rows.filter((r) => !r.err && r.min < by[r.k].min + .15 && !SOMERSAULT.has(r.k));
  ok('float: the hover is carried through every pose (the lowest point is at least .15 m higher than bare)', lift.length === 0, lift.slice(0, 6).map((r) => `${r.k} wings ${r.min} bare ${by[r.k].min}`));
  ok('no page errors (wings)', W.errors.length === 0, W.errors.slice(0, 2));
  ok('bare: no hover state in any case (nothing lifted)', B.rows.every((r) => !r.err && !r.hov), B.rows.filter((r) => r.hov || r.err).slice(0, 4));
  ok('no page errors (bare)', B.errors.length === 0, B.errors.slice(0, 2));
} finally { await browser.close(); srv.close(); }
const { pass, fail } = tally(); console.log(`\nWING FLOOR: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
