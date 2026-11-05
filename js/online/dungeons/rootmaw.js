// BETA ONLINE: PARTY DUNGEONS, Rootmaw's body (dungeon 1's boss): an armoured, segmented burrowing beast risen half out of the
// earth, a ring of teeth for a mouth, living roots trailing from its plates and an amber core that shows when its shell opens.
// makeRootmaw() -> rig; animateRig(rig, dt, anim) poses it from the boss's animation state (boss.js fills it; a copy on another
// page gets the same fields from its runner, online/authority.js), so every page shows the same move:
//   anim.act   'idle' | 'bite' | 'burrow' | 'ring' | 'charge' | 'roar' | 'stuck' | 'stag' | 'trans'
//   anim.k     0..1 of the act's wind-up (the telegraph's fill); anim.hit 0..1 of the strike after it
//   anim.bur   0..1 how far under the ground it is; anim.emerge 0..1 (its rise at the fight's start); anim.dying 0..1
//   anim.ph    the phase (0, 1, 2: the plates crack, the core burns, the enraged red); anim.moving
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone, pivot } from '../../models.js';

const SH = '#5a4630', SH2 = '#3e3022', SH3 = '#7a6040', FLESH = '#8a5a48', TOOTH = '#e8dcc0', ROOT = '#5a3c22', AMBER = '#ffb040';
const SEG = 6;

export function makeRootmaw() {
  const root = new THREE.Group(), lift = pivot(root, 0, 0, 0); // (lift: the whole body sinks under the ground with it)
  // the mound of broken earth it rises from
  const mound = pivot(root, 0, 0, 0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 2.3 + (i % 3) * .35; box(mound, .9 + (i % 2) * .5, .45 + (i % 4) * .12, .8, i % 2 ? '#3a2c20' : '#4a3a2a', Math.sin(a) * r, .15, Math.cos(a) * r).rotation.set((i % 3) * .2, a, .3); }
  // the body: a chain of segments rising and leaning forward (+z), each a pivot so the whole spine can wave
  const segs = []; let parent = lift, y = .2;
  for (let i = 0; i < SEG; i++) {
    const s = pivot(parent, 0, i ? 1.05 : y, i ? .05 : 0); segs.push(s); parent = s;
    const r = 1.55 - i * .12;
    tcyl(s, r, r * 1.05, 1.1, FLESH, 0, .5, 0, 10);
    // armour plates round the segment (they lift away when its shell opens)
    s.userData.plates = [];
    for (let j = 0; j < 6; j++) {
      const a = j / 6 * Math.PI * 2 + (i % 2) * .5, pv = pivot(s, Math.sin(a) * r, .55, Math.cos(a) * r); pv.rotation.y = a;
      box(pv, r * 1.05, .95, .32, j % 2 ? SH : SH2, 0, 0, .05); box(pv, r * .7, .2, .38, SH3, 0, .38, .08);
      if (i > 0 && j % 2 === 0) cone(pv, .14, .5, '#c8b890', 0, .2, .3, 4).rotation.x = Math.PI / 2;
      s.userData.plates.push(pv);
    }
    // living roots trailing down from the plates
    if (i % 2 === 1) for (let j = 0; j < 3; j++) {
      const a = j * 2.1 + i, rr = pivot(s, Math.sin(a) * r * .9, .2, Math.cos(a) * r * .9); rr.rotation.set(.6 + j * .2, a, 0);
      tcyl(rr, .09, .14, 1.6, ROOT, 0, -.8, 0, 5); tcyl(rr, .05, .09, .9, ROOT, .1, -1.8, .1, 4).rotation.z = .4;
      s.userData.roots = (s.userData.roots || []).concat(rr);
    }
  }
  // the amber core in the third segment: dim behind the plates, bright when they open (charge stuck, death)
  const coreMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: .5 });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), coreMat); core.position.y = .55; core.userData.fx = true; segs[2].add(core);
  // the head: a ring of teeth round a dark gullet with a glow deep inside
  const head = pivot(segs[SEG - 1], 0, 1.15, .35); head.rotation.x = .9;
  tcyl(head, 1.35, 1.25, .9, SH2, 0, 0, 0, 12);
  const jaw = pivot(head, 0, .5, 0), teeth = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, tp = pivot(jaw, Math.sin(a) * 1.05, 0, Math.cos(a) * 1.05); tp.rotation.y = a; cone(tp, .2, .75, TOOTH, 0, .25, 0, 4).rotation.x = -.5; teeth.push(tp); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .2; cone(jaw, .12, .45, TOOTH, Math.sin(a) * .6, .05, Math.cos(a) * .6, 4).rotation.set(-.3, a, 0); }
  tcyl(head, .85, .7, .3, '#1a0a08', 0, .42, 0, 10, { noShadow: true });
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ff8a30', transparent: true, opacity: .8 });
  const gullet = new THREE.Mesh(new THREE.CircleGeometry(.55, 12), glowMat); gullet.rotation.x = -Math.PI / 2; gullet.position.y = .58; gullet.userData.fx = true; head.add(gullet);
  // feelers round the mouth
  const feel = [];
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + .4, f = pivot(head, Math.sin(a) * 1.25, .3, Math.cos(a) * 1.25); f.rotation.set(-.6, a, 0); tcyl(f, .05, .1, 1.3, ROOT, 0, .6, 0, 4); feel.push(f); }
  const own = [coreMat, glowMat, core.geometry, gullet.geometry];
  return { root, lift, mound, segs, head, jaw, teeth, feel, core, coreMat, glowMat, own, s: { scale: 1 }, t: 0, lean: 0, open: 0, cr: new THREE.Color() };
}

const ease = (k) => k * k * (3 - 2 * k);
const ENRAGE = new THREE.Color('#ff3020'), AMB = new THREE.Color(AMBER);
export function animateRootmaw(r, dt, A = {}) {
  r.t += dt; const t = r.t, act = A.act || 'idle', k = Math.max(0, Math.min(1, A.k || 0)), hit = Math.max(0, Math.min(1, A.hit || 0));
  const dying = Math.max(0, A.dying || 0), emerge = A.emerge == null ? 1 : Math.max(0, Math.min(1, A.emerge)), bur = Math.max(0, Math.min(1, A.bur || 0));
  // how far under: burrowed, still rising, sinking in death
  const down = Math.max(bur, 1 - ease(emerge), dying > .4 ? ease((dying - .4) / .6) * .8 : 0);
  r.lift.position.y = -down * 7.5;
  r.mound.visible = true; r.mound.position.y = -Math.min(.3, down * .3);
  // the spine: a slow wave; a lean forward for the bite and the charge, back for the roar
  let lean = 0, shake = 0;
  if (act === 'bite') lean = hit > 0 ? 1.1 * (1 - hit * .6) : -.45 * ease(k);
  else if (act === 'charge') lean = .9 * ease(Math.max(k, hit > 0 ? 1 : 0));
  else if (act === 'stuck') lean = 1.15;
  else if (act === 'roar' || act === 'trans') lean = -.6 * Math.sin(Math.min(1, k + hit) * Math.PI);
  else if (act === 'ring') shake = .25 * Math.max(k, hit);
  else if (act === 'stag') shake = .35;
  r.lean += (lean - r.lean) * Math.min(1, dt * (hit > 0 ? 14 : 5));
  const sway = A.moving ? .14 : .08;
  r.segs.forEach((s, i) => {
    const w = Math.sin(t * 1.6 - i * .7) * sway + (shake ? Math.sin(t * 34 + i) * shake : 0);
    s.rotation.x = (i ? r.lean / (SEG - 1) : 0) + (i ? .12 : 0) + (dying ? Math.sin(t * 9 + i) * .08 * (1 - dying) : 0);
    s.rotation.z = w;
  });
  // the shell opens when it is stuck (its core bare), in death, and as it cracks phase by phase
  const open = act === 'stuck' ? 1 : dying > 0 ? 1 : (A.ph || 0) * .12;
  r.open += (open - r.open) * Math.min(1, dt * 6);
  for (const s of r.segs) for (const pv of s.userData.plates) { pv.rotation.x = -r.open * .9; pv.position.y = .55 + r.open * .15; }
  for (const s of r.segs) for (const rr of s.userData.roots || []) rr.rotation.z = Math.sin(t * 2.3 + rr.position.x) * .25;
  // the jaws: open on the wind-up, snap shut on the bite, gape in the roar
  const gape = act === 'bite' ? (hit > 0 ? 1 - hit : ease(k)) : act === 'roar' || act === 'trans' ? 1 : act === 'stuck' ? .2 : .25 + .15 * Math.sin(t * 2);
  r.teeth.forEach((tp, i) => { tp.rotation.x = -gape * .9; tp.position.y = Math.sin(t * 6 + i) * .02; });
  r.jaw.rotation.y = t * (act === 'ring' ? 2.5 : .3);
  r.feel.forEach((f, i) => { f.rotation.x = -.6 - gape * .5 + Math.sin(t * 3 + i * 1.7) * .2; });
  // the glow: amber, brighter as it is hurt; red when enraged; the core bright while bare
  const enr = (A.ph || 0) >= 2 ? 1 : 0;
  r.cr.copy(AMB).lerp(ENRAGE, enr * (.6 + .4 * Math.sin(t * 6)));
  r.glowMat.color.copy(r.cr); r.glowMat.opacity = .55 + .35 * gape;
  r.coreMat.color.copy(r.cr); r.coreMat.opacity = .25 + .7 * r.open * (.75 + .25 * Math.sin(t * 8));
  r.core.scale.setScalar(.8 + .25 * r.open);
}
