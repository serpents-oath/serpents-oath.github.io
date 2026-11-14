// SKILLS V2, package A (the archer): the bow through every archer skill (Roy 31.10: "every archer skill is an arrow"; Roy 05.11:
// the bow drawn toward her body, the arrow straight at the foe, an instant charge with a crouch). Master's bow (models.js
// bowDraw: the bow hand out along the line of the shot, the string hand on the nocking point drawn to her cheek, the nocked
// arrow on the string) plays its OWN timeline for the old 'bowshot' pose (looses at 48% of the pose). A v2 record looses on
// its own hit frame instead (animation_spec.hit_frame_s: the projectile leaves then, runtime.js), sometimes several times
// (Double Shot, Rapid Fire, The Pleiades), sometimes at the sky (Rain of Arrows) or the ground (Silver Trap), sometimes after a
// held, crouched charge (Power Shot, Heartseeker, Sun Volley, Primordial Shot). So each archer skill registers a pose of its
// own (runtime.js overrideSkill { pose: { apply } }) that lays:
//   the body   the catalog language's five-phase pose (poses.js: crouch, pitch, turn, hop, feet), bent per skill (a deeper
//              crouch through a charge, a lean back for a sky shot, a kneel for a trap)
//   the bow    THIS file's driver, timed in seconds of the cast: the draw eases in through the anticipation, holds (a charge
//              draws past full toward her ear, the hips sinking and a faint tremble once full), and the arrow leaves the string
//              on each shot of the plan (the string snaps straight, the draw hand flies back past her cheek); between shots she
//              re-nocks and draws again. Several arrows on the string for a fanned shot (extra arrows nocked beside the first).
//              The aim is the line of the shot raised or lowered by the plan's elevation (head and bow follow it).
// After the pose ends a channel may still be loosing (Rapid Fire's later arrows): index.js keeps driving the bow from the
// cast's clock while she walks (the game's walk under it, as the catalog says: "she can walk while firing").
// Every bone it moves goes on the rig's undo list (models.js puts them back first next frame), and the string is left flagged
// (r._bowN) so master's bowDraw lays it straight again the first frame nothing draws it: nothing is left drawn.
import * as THREE from '../../../three.module.min.js';
import { armIK, aimHand } from '../../../models.js';
import { applyPose, poseOf } from '../../poses.js';
import { makeArrow } from './fx.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const BONES = ['torso', 'head', 'body', 'hip', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR'];
const _P = new THREE.Vector3(); // (the left-handed draw's elbow pole)
const _q = new THREE.Quaternion(), _F = new THREE.Vector3(), _U = new THREE.Vector3(), _A = new THREE.Vector3(), _G = new THREE.Vector3(), _N = new THREE.Vector3(), _m = new THREE.Matrix4(), _tip = new THREE.Vector3();
export const BOWSTATS = { driven: 0, released: 0, fans: 0 };

// a point in a hand's space, in torso space (models.js handToTorso, which is not exported)
function handToTorso(r, side, p, out) {
  const L = side === 'L', A = L ? r.armL : r.armR, E = L ? r.elbowL : r.elbowR, H = L ? r.handL : r.handR;
  A.updateMatrix(); E.updateMatrix(); H.updateMatrix();
  _m.multiplyMatrices(A.matrix, E.matrix).multiply(H.matrix);
  return out.copy(p).applyMatrix4(_m);
}
const keepUndo = (r) => { const U = r._undo ||= []; for (const n of BONES) { const b = r[n]; if (b && !U.some((e) => e[0] === b)) U.push([b, b.quaternion.clone(), b.position.clone()]); } };

// ---- the plan: when the arrows leave (s of the cast), how she aims, whether she charges, how many on the string
// o (per skill, skills.js): { shots: [s] | 'hits' (the entry's projectile schedule) | 'hit' (one, on the hit frame) | 'start',
//   elev (rad: + up), charge, fan, turn (extra side-on turn when the base pose is not the bow's), lead (s of draw), hold (s the
//   bow stays up after the last shot), walk }
export function bowPlan(rec, entry, o = {}) {
  const ct = Math.max(.3, rec.cast_time), hf = rec.animation_spec.hit_frame_s, an = rec.animation_spec;
  let shots;
  if (Array.isArray(o.shots)) shots = o.shots.slice();
  else if (o.shots === 'start') shots = [Math.max(.12, an.anticipation.seconds * .9)];
  else if (o.shots === 'hits' && entry?.tgt === 'proj' && entry.hits?.[0]) { const h = entry.hits[0], n = Math.max(1, h.n | 0); shots = []; for (let i = 0; i < n; i++) shots.push(h.at + i * (h.every || 0)); if (o.volley) shots = [shots[0]]; }
  else shots = [hf];
  const first = shots[0], last = shots[shots.length - 1];
  return { ct, hf, shots, first, last, elev: o.elev ?? 0, charge: !!o.charge, fan: o.fan || 1, turn: o.turn ?? 0, lead: o.lead ?? Math.max(.12, Math.min(first * .85, .55)),
    hold: o.hold ?? .22, end: Math.max(last + (o.hold ?? .22) + .28, ct), walk: !!o.walk, low: o.low || 0, tremble: o.charge ? 1 : 0 };
}
// the string at cast time T: { p (0 rest, 1 cheek, >1 past it), nocked, w (how strongly the bow arms hold), i (shots loosed) }
export function bowState(plan, T) {
  const S = plan.shots, n = S.length; let i = 0; while (i < n && T >= S[i]) i++;
  const w = smooth(T / .12) * (T <= plan.last + plan.hold ? 1 : 1 - smooth((T - plan.last - plan.hold) / .28));
  let p = 0, nocked = false;
  if (i === 0) { // the first draw: from rest to the cheek over the lead before the first shot (a charge goes further and holds)
    const t0 = S[0] - plan.lead, u = smooth((T - t0) / (plan.lead * .8)); // (full a beat before she looses)
    p = plan.charge ? u + .35 * smooth((T - t0 - plan.lead * .5) / (plan.lead * .5)) : u; nocked = true;
  } else if (i < n) { // between shots: the string snaps back, she nocks the next and draws again
    const a = S[i - 1], b = S[i], gap = b - a, u = (T - a) / gap;
    nocked = u > .28; p = u < .28 ? 0 : smooth((u - .28) / .62) * .92;
  }
  return { p, nocked, w, i };
}

// lay the bow on a rig for the plan at cast time T (blend w): arms, string, nocked arrows. Returns the arrow tip (world) or null
export function driveBow(r, plan, T, wMul = 1, wMin = 0) {
  const B = r?._bowS; if (!B || r._stowed || r.weaponR?.visible === false || !r.torso || !r.head || !r.hip) return null;
  const S = bowState(plan, T), w = Math.max(S.w, wMin) * wMul; if (w <= .002) return null;
  keepUndo(r);
  const H = r.hip, To = r.torso, bh = r._bowL ? 'L' : 'R', sh = r._bowL ? 'R' : 'L', m = r._bowL ? -1 : 1; // (bh: the bow's hand, sh: the string's; m mirrors for a left-handed bow)
  // the side-on turn the bow's own base pose gives (the others get it here), the head sighting down the arrow
  if (plan.turn) To.rotation.y += plan.turn * w * m;
  r.head.rotation.y += .82 * w * m; r.head.rotation.x -= plan.elev * .55 * w;
  if (plan.charge && S.i === 0 && S.p > 1.02) To.rotation.y += Math.sin(T * 47) * .012 * (S.p - 1) / .35; // (full and held: a faint tremble)
  // the shot's line in torso space: her forward raised by the elevation
  _q.copy(r.body?.quaternion || _q.identity()).multiply(H.quaternion).multiply(To.quaternion).invert();
  const F = _F.set(0, Math.sin(plan.elev), Math.cos(plan.elev)).applyQuaternion(_q);
  const U = _U.set(0, Math.cos(plan.elev), -Math.sin(plan.elev)).applyQuaternion(_q);
  U.addScaledVector(F, -U.dot(F)).normalize().applyAxisAngle(F, .24 * m);
  r.head.updateMatrix(); const A = _A.set(-.07 * m, .05, .15).applyMatrix4(r.head.matrix);
  const pull = clamp(S.p, 0, 1.4), D = .62 + .04 * Math.min(1, pull), G = _G.copy(A).addScaledVector(F, D).addScaledVector(U, -B.nz);
  armIK(r, bh, G, w); aimHand(r, bh, U, w, _N.crossVectors(U, F));
  const full = -(D - .02), x = B.rest + (full - B.rest) * Math.min(1, pull) - Math.max(0, pull - 1) * .3;
  const hold = S.nocked || pull > 0;
  B.lay(hold ? x : B.rest, S.nocked && w > .4); r._bowN = true; // (flagged: bowDraw lays it straight once nothing draws it)
  if (hold) handToTorso(r, bh, _N.set(x - .03, 0, B.nz), _G);
  else { _G.copy(A).addScaledVector(F, -.12 - .06 * Math.min(1, (T - plan.shots[Math.max(0, S.i - 1)]) / .2)).addScaledVector(U, -.02); _N.set(-.05 * m, 0, 0).applyQuaternion(_q); _G.add(_N); }
  armIK(r, sh, _G, w, r._bowL ? _P.copy(F).negate().addScaledVector(U, .35).add(_N.set(.25, 0, 0)) : undefined);
  if (r._bowL) aimHand(r, sh, U, w, F); else aimHand(r, sh, F, w);
  // a fan: more arrows nocked beside the first (children of the nocked arrow: they show only while it does)
  if (plan.fan > 1) {
    let fan = r._arcFan;
    if (!fan || fan.parent !== B.arrow) { fan?.removeFromParent(); fan = r._arcFan = new THREE.Group(); fan.userData.arcFan = true; B.arrow.add(fan); fan.userData.n = 0; }
    if (fan.userData.n !== plan.fan) {
      while (fan.children.length) fan.children[0].removeFromParent();
      for (let k = 1; k < plan.fan; k++) {
        const a = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .075, m = makeArrow('plain'); m.userData.kind = 'nocked';
        m.position.set(Math.sin(a) * .59, 0, -.59 + Math.cos(a) * .59); m.rotation.y = a; fan.add(m);
      }
      fan.userData.n = plan.fan; BOWSTATS.fans++;
    }
    fan.visible = true; r._arcFanF = r._fn;
  } else if (r._arcFan) r._arcFan.visible = false;
  BOWSTATS.driven++;
  r._arcBow = { T, p: S.p, nocked: S.nocked, i: S.i, w };
  if (S.nocked && B.arrow.visible) { B.arrow.updateWorldMatrix(true, false); B.arrow.localToWorld(_tip.set(0, 0, .26)); (r._arcTipW ||= new THREE.Vector3()).copy(_tip); r._arcTipF = r._fn; return _tip; }
  return null;
}
// a fan left on a rig nothing drives this frame is hidden (index.js, every frame)
export function hideStaleFan(r) { if (r?._arcFan && r._arcFanF !== r._fn) r._arcFan.visible = false; }

// ---- the pose a skill registers: the language's body (bent by `body`), then the bow from the plan
// spec: { lang, body(keys) (bends the four keys in place), plan, onTip(r, tipWorld, T) }. The bow keeps the cast's own clock
// (r._arcCast, index.js) where there is one, so the string leaves exactly when the arrow does; else the pose's
export function archerPose(rec, plan, spec = {}) {
  const base = poseOf(spec.lang || rec.animation_spec.pose);
  const keys = base.keys.map((k) => ({ ...k, h: k.h ? [...k.h] : null, l: k.l ? [...k.l] : null }));
  spec.body?.(keys);
  const bodyPose = { ...base, keys, apply: null, lang: 'arc:' + rec.skill_id };
  const dur = Math.max(.3, rec.cast_time);
  return {
    base: spec.base || base.base, family: base.family, lang: 'arc:' + rec.skill_id, keys,
    apply(r, st, t, phase, ctx) {
      const s = applyPose(r, st, bodyPose, ctx.times, t, { THREE, style: st?.style });
      const c = r._arcCast, T = c && !c.done && c._arc?.id === rec.skill_id ? c.t : t * dur, tip = driveBow(r, plan, T, 1, smooth(T / .1) * (1 - smooth((t - .88) / .12))); // (inside the pose the bow is hers throughout: the base pose's own draw never shows)
      if (tip) spec.onTip?.(r, tip, T);
      r._sv2At = { t, phase, lang: bodyPose.lang };
      return s;
    },
  };
}
