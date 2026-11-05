// SKILLS V2, package W: the warrior's own poses, one per skill (registered in the shared registry, POSES.SV2 registerPose, by
// skill id: runtime.js overrideSkill(id, { pose: id })). Each starts from the language's five-phase pose (poses.js: the
// animation_spec.pose words) and is given the warrior's weight (IDENTITY.md "grounded, heavy follow-through"): she sinks
// deeper into the impact, the torso commits over the front foot, the follow-through holds before the recovery. Then each
// skill gets its own body where its animation_spec asks for one (Skin of Stone's crossed arms, the shield raised over the
// head for Shield of Achilles, the fist on the chest of Blood of Ares, the grab and heave of Nemean Grapple ...).
// Skills with several blows (Myrmidon Drill, Earthshaker, Hydra Cleave, the uppercut's two beats, the whirls and the Twelve
// Labours) get a scripted pose: one strike per blow, on the blow's own time (beats from the entry the runtime plays).
import * as THREE from '../../../three.module.min.js';
import { poseOf, registerPose, applyPose } from '../../poses.js';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const copyKey = (k) => ({ ...k, h: k.h ? [...k.h] : null, l: k.l ? [...k.l] : null });
const KEYS = ['A', 'E', 'I', 'F'];

// the warrior's weight on any pose: deeper at the impact, committed, a held follow-through
function weigh(keys) {
  const [A, E, I, F] = keys;
  A.c += .03; E.p += .03; I.c = clamp(I.c + .06, 0, .48); I.p += .05; I.f += .04; F.c = clamp(F.c + .04, 0, .45); F.p += .03;
  return keys;
}
// the base poses that already pitch her torso well forward (models.js skillPose: 'dash' .5 rad, 'smash' .55 at its blow,
// 'slam' a dive): their v2 keys lean half as far on top, or at the game's camera she reads as lying on the ground
const DEEP = new Set(['dash', 'smash', 'slam']);
const tame = (k, base) => { if (k && DEEP.has(base) && k.p > 0) { k.p *= .5; k.c = (k.c || 0) * .8; } return k; };
// per skill: (keys) => void, editing the A E I F keys (fields: c p y r b j f k hd, h / l hand targets)
const set = (k, o) => { for (const [n, v] of Object.entries(o)) k[n] = Array.isArray(v) ? [...v] : v; };
const add = (k, o) => { for (const [n, v] of Object.entries(o)) { if (Array.isArray(v)) { k[n] = k[n] ? k[n].map((x, i) => x + v[i]) : [...v]; } else k[n] = (k[n] || 0) + v; } };
const OWN = {
  war1_thrust: ([A, E, I]) => { add(I, { f: .12, c: .04 }); if (I.h) I.h[2] += .1; add(A, { y: .1 }); },
  war1_arc: ([A, E, I, F]) => { add(I, { y: -.25, c: .05 }); add(F, { y: -.15 }); add(A, { y: .15 }); },
  war1_bash: ([A, E, I]) => { set(I, { l: [-.02, .62, .74] }); add(I, { p: .1, f: .1 }); add(E, { j: .05 }); },
  war1_leap: ([A, E, I]) => { add(I, { c: .06 }); add(E, { j: .1 }); },
  war1_quake: ([A, E, I]) => { if (A.h) A.h[1] += .14; if (A.l) A.l[1] += .12; add(A, { p: -.12 }); add(I, { c: .1, p: .1 }); },
  war1_stoneskin: ([A, E, I, F]) => { set(A, { c: .12, p: .08, h: [-.08, .52, .22], l: [.08, .5, .22] }); set(E, { c: .2, p: .12, h: [-.12, .5, .25], l: [.12, .48, .25] }); set(I, { c: .27, p: .14, hd: .12, f: .3, k: .32, h: [-.14, .46, .26], l: [.14, .44, .26] }); set(F, { c: .18, p: .08, h: [-.1, .5, .22], l: [.1, .5, .22] }); },
  war1_challenge: ([A, E, I]) => { set(E, { h: [.18, .6, .5], l: [-.18, .6, .5], c: .14 }); set(I, { h: [.55, 1.0, .1], l: [-.4, .7, .4], p: -.32, hd: -.45, c: .1 }); },
  war1_riposte: ([A, E, I, F]) => { set(A, { c: .16, y: -.35, l: [-.05, .72, .4], h: [.3, .45, -.1] }); set(E, { y: .45, l: [.05, .74, .5], c: .18 }); set(I, { y: -.42, p: .3, f: .48, k: .36, c: .2, h: [.12, .56, .74], l: [-.3, .5, .1] }); },
  war1_mob: ([A, E, I]) => { set(E, { l: [-.02, .64, .62] }); set(I, { l: [-.02, .64, .66], p: .4 }); },
  war2_spear: ([A, E, I]) => { if (A.h) A.h = [.34, 1.06, -.44]; add(I, { f: .1, p: .06 }); },
  war2_earthsplit: ([A, E, I]) => { add(I, { c: .1, p: .14 }); if (A.h) A.h[1] += .1; },
  war2_breaker: ([A, E, I]) => { add(A, { p: -.18, c: .04 }); if (A.h) A.h[1] += .16; if (A.l) A.l[1] += .14; add(I, { c: .08 }); },
  war2_myrmidons: ([A, E, I, F]) => { set(A, { h: [.3, .5, -.2], c: .1, y: .3 }); set(I, { h: [.22, .96, .7], l: [-.32, .5, .0], p: -.1, hd: -.2, y: -.2, f: .3 }); set(F, { h: [.24, .8, .5] }); },
  war2_phalanx: ([A, E, I, F]) => { set(E, { l: [-.02, .7, .5], c: .22, f: .4, k: .42 }); set(I, { l: [0, .72, .6], h: [.3, .66, .2], c: .26, p: .2, f: .44, k: .44 }); set(F, { l: [0, .7, .56], c: .24, f: .42, k: .42 }); },
  war2_warcry: ([A, E, I]) => { set(I, { h: [.58, .9, -.05], l: [-.58, .9, -.05], p: -.34, hd: -.5, c: .14 }); },
  war2_ult: ([A, E, I, F]) => { set(A, { c: .22, p: .2, h: [.3, .4, .2], l: [-.3, .4, .2] }); set(E, { c: .1, h: [.24, .9, .2], l: [-.24, .9, .2] }); set(I, { c: .2, p: -.12, hd: -.35, h: [.18, 1.18, .14], l: [-.18, 1.18, .14], f: .3, k: .3 }); set(F, { c: .16, h: [.2, 1.1, .16], l: [-.2, 1.1, .16] }); },
  war2_mob: ([A, E]) => { add(E, { j: .12 }); },
  war3_minotaur: ([A, E, I]) => { add(E, { hd: .35, p: .1 }); add(I, { hd: .4, p: .1 }); },
  war3_harvest: ([A, E, I, F]) => { for (const k of [A, E, I, F]) k.y = -k.y; if (A.h) A.h[0] = -Math.abs(A.h[0]); if (I.h) I.h[0] = Math.abs(I.h[0]); add(I, { c: .05 }); },
  war3_verdict: ([A, E, I]) => { add(E, { j: .12 }); add(I, { c: .08 }); },
  war3_athena: ([A, E, I]) => { set(A, { h: [.32, 1.12, -.42], l: [-.25, .8, .5], p: -.2, y: .6 }); add(I, { f: .1 }); },
  war3_colossus: ([A, E, I]) => { if (A.h) A.h[1] += .18; if (A.l) A.l[1] += .16; add(A, { p: -.18 }); add(I, { c: .14, p: .2 }); },
  war3_marathon: ([A, E, I, F]) => { set(A, { h: [.12, .95, .3], l: [-.04, .75, .3], c: .06, p: -.1 }); set(I, { h: [.12, .1, .55], l: [-.02, .3, .52], c: .34, p: .38, f: .36, k: .34 }); set(F, { h: [.12, .3, .5], l: [-.02, .5, .5], c: .24 }); },
  war3_iron: ([A, E, I, F]) => { set(I, { h: [.55, .72, .0], l: [-.55, .72, 0], c: .24, p: .06, hd: .1 }); set(F, { h: [.45, .6, .1], l: [-.45, .6, .1], c: .18 }); },
  war3_command: ([A, E, I]) => { set(I, { h: [.24, .88, .74], l: [-.32, .42, 0], p: -.06, hd: -.12, f: .34 }); },
  war3_ult: ([A, E, I]) => { if (A.h) A.h[1] += .16; if (A.l) A.l[1] += .16; add(I, { c: .12, p: .16 }); },
  war3_mob: ([A, E, I]) => { add(I, { f: .14 }); },
  war4_cleaver: ([A, E, I]) => { add(E, { j: .15 }); add(I, { c: .1, p: .14 }); },
  war4_reprisal: ([A, E, I, F]) => { set(A, { c: .22, p: .18, h: [-.1, .5, .24], l: [.1, .5, .24], hd: .15 }); set(E, { c: .26, p: .22, h: [-.12, .46, .2], l: [.12, .46, .2], hd: .2 }); set(I, { c: .2, p: .26, f: .48, k: .36, h: [.14, .6, .72], l: [-.14, .6, .72], hd: -.05 }); },
  war4_crescent: ([A, E, I]) => { add(I, { y: -.2, c: .04 }); },
  war4_guard: ([A, E, I, F]) => { set(E, { h: [.04, .7, .5], l: [-.04, .7, .5], c: .12 }); set(I, { h: [.62, .8, .1], l: [-.62, .8, .1], c: .22, p: .04, hd: -.1 }); },
  war4_blood: ([A, E, I, F]) => { set(A, { h: [.4, .7, .3], c: .1 }); set(I, { h: [.04, .62, .26], l: [-.42, .4, .1], hd: -.32, p: -.18, c: .14 }); set(F, { h: [.06, .6, .24], hd: -.15 }); },
  war4_ult: ([A, E, I, F]) => { set(A, { c: .3, p: .3, h: [.3, .3, .2], l: [-.3, .3, .2], hd: .2 }); set(I, { c: .14, p: -.32, hd: -.5, h: [.62, 1.0, .1], l: [-.62, 1.0, .1] }); set(F, { c: .16, p: -.1, h: [.5, .7, .2], l: [-.5, .7, .2] }); },
  war5_club: ([A, E, I]) => { if (A.h) A.h[1] += .2; if (A.l) A.l[1] += .18; add(A, { p: -.2 }); add(I, { c: .1, p: .16 }); },
  war5_grapple: ([A, E, I, F]) => { set(A, { c: .24, p: .3, h: [.16, .5, .5], l: [-.16, .5, .5] }); set(E, { c: .2, p: .1, h: [.16, .74, .64], l: [-.16, .74, .64] }); set(I, { c: .12, p: -.38, y: .6, hd: -.3, h: [.2, 1.12, -.1], l: [-.2, 1.12, -.1] }); set(F, { c: .32, p: .42, y: -.5, h: [.15, .3, .6], l: [-.15, .3, .6] }); },
  war5_pillar: ([A, E, I, F]) => { set(A, { c: .34, p: .32, h: [.18, .1, .4], l: [-.18, .1, .4] }); set(E, { c: .16, p: -.1, h: [.2, .9, .2], l: [-.2, .9, .2] }); set(I, { c: .12, p: .22, f: .44, h: [.18, .96, .66], l: [-.18, .96, .66] }); },
  war5_ladon: ([A, E, I]) => { add(E, { j: .1, p: .2 }); add(I, { c: .1 }); },
  war5_hide: ([A, E, I, F]) => { set(A, { h: [.3, .9, -.3], l: [-.3, .9, -.3], p: -.15, c: .08 }); set(I, { h: [.36, .96, .1], l: [-.36, .96, .1], hd: -.25, c: .16, p: .04 }); set(F, { h: [.3, .6, .25], l: [-.3, .6, .25], c: .1 }); },
  war5_rally: ([A, E, I, F]) => { set(E, { h: [.14, .86, .24], l: [-.34, .6, .2] }); set(I, { h: [.14, 1.06, .2], l: [-.5, .8, .1], p: -.32, hd: -.5, c: .08 }); set(F, { h: [.2, .8, .26] }); },
  war5_mob: ([A, E, I]) => { set(A, { c: .4, p: .34, h: [.36, .9, -.05], l: [-.36, .9, -.05] }); add(I, { c: .1 }); },
};
// the multi-blow poses: beats = [{ at (s), side (+1 / -1) }] and the body each blow strikes with (a strike key and its
// recoil key); before the first beat the record's own anticipation, after the last its follow-through
const MULTI = {
  war2_combo: { lang: 'thrust', strike: (s) => ({ c: .2, p: .26, y: -.3 * s, f: .5, k: .38, h: [.16, .6, .7], l: [-.3, .5, .05] }), recoil: (s) => ({ c: .16, p: .12, y: .2 * s, f: .36, k: .34, h: [.3, .52, .1], l: [-.24, .5, .2] }) },
  war4_uppercut: { lang: 'uppercut', strike: (s, i) => (i === 0 ? { c: .06, p: -.22, y: -.3, hd: -.3, f: .4, k: .3, h: [.2, 1.15, .4] } : { c: .34, p: .46, f: .4, k: .36, h: [.12, .2, .6], l: [-.12, .24, .5] }), recoil: () => ({ c: .14, p: .1, h: [.24, .9, .2], j: .08 }) },
  war4_earthshaker: { lang: 'overhead', strike: (s, i) => ({ c: .3 + i * .03, p: .44, f: .36, k: .34, h: [.1, .16, .56], l: [-.1, .2, .5] }), recoil: () => ({ c: .1, p: -.2, f: .3, k: .3, hd: -.15, h: [.14, 1.06, -.1], l: [-.12, 1.0, -.06] }) },
  war5_hydra: { lang: 'sweep', strike: (s, i) => ({ c: .18 + i * .02, p: .16, y: -.85 * s, f: .34, k: .3, h: [-.48 * s, .6, .32 + i * .04] }), recoil: (s) => ({ c: .12, p: .06, y: .7 * s, f: .3, k: .28, h: [.5 * s, .6, -.1] }) },
  war4_chain: { lang: 'whirl-chain', spin: true, strike: () => ({ c: .22, p: .08, f: .32, k: .32, h: [.7, .66, .14], l: [-.4, .6, .2] }), recoil: () => ({ c: .2, p: .06, f: .3, k: .3, h: [.7, .62, .1], l: [-.36, .58, .2] }) },
  war5_spears: { lang: 'whirl-spear', spin: true, strike: () => ({ c: .2, p: .1, f: .3, k: .3, h: [.66, .9, .1], l: [-.5, .7, .1] }), recoil: () => ({ c: .18, p: .04, f: .28, k: .28, h: [.6, .84, .1], l: [-.5, .66, .1] }) },
  war5_ult: { lang: 'labours', strike: (s, i) => [
    { c: .32, p: .46, h: [.1, .16, .56], l: [-.1, .2, .5] }, { c: .18, p: .16, y: -.85 * s, h: [-.48 * s, .6, .32] }, { c: .2, p: .3, y: -.38, f: .5, h: [.15, .6, .7] },
  ][i % 3], recoil: (s, i) => ({ c: .14, p: -.1, y: .4 * s, hd: -.1, h: [.3 * s, .95, -.05], l: [-.2, .7, .1] }) },
};
const NEUTRAL = { c: 0, p: 0, y: 0, r: 0, b: 0, j: 0, f: 0, k: 0, hd: 0, h: null, l: null };
const full = (k) => ({ ...NEUTRAL, ...k, h: k.h ? [...k.h] : null, l: k.l ? [...k.l] : null });
function lerpK(a, b, w, out = {}) {
  for (const f of ['c', 'p', 'y', 'r', 'b', 'j', 'f', 'k', 'hd']) out[f] = (a[f] || 0) + ((b[f] || 0) - (a[f] || 0)) * w;
  for (const f of ['h', 'l']) { const A = a[f], B = b[f]; out[f] = A && B ? A.map((x, i) => x + (B[i] - x) * w) : (w < .5 ? A : B) || A || B; }
  return out;
}
// a scripted multi-blow pose: t (0..1 of the pose's length dur seconds) -> one key laid on the rig through applyPose
const HOLD = { b: [0, .2, .4, .6, .8, 1], hit: .4 }, HOLD_T = .5;
function multiPose(id, M, beats, dur, anticip, lang) {
  const base = poseOf(M.lang), A = full(copyKey(base.keys[0])), F = full(copyKey(base.keys[3]));
  const tmp = { lang: id, family: 'war-multi', base: base.base, keys: [null, null, null, null] }, K = {};
  const n = beats.length, t0 = beats[0].at, tl = beats[n - 1].at;
  const bodyAt = (s) => {
    let k;
    if (s < t0) { const u = s / t0; k = u < anticip ? lerpK(NEUTRAL, A, smooth(u / anticip), K) : lerpK(A, full(M.recoil(beats[0].side, 0)), smooth((u - anticip) / (1 - anticip)), K); const w = smooth((s - t0 * .82) / (t0 * .18)); if (w > 0) k = lerpK(k, full(M.strike(beats[0].side, 0)), w, {}); }
    else if (s >= tl) { const u = (s - tl) / Math.max(.05, dur - tl); const S = full(M.strike(beats[n - 1].side, n - 1)); k = u < .4 ? S : lerpK(S, lerpK(F, NEUTRAL, smooth((u - .4) / .6)), smooth((u - .4) / .6), K); }
    else {
      let i = 0; while (i < n - 2 && s >= beats[i + 1].at) i++;
      const a = beats[i].at, b = beats[i + 1].at, u = (s - a) / Math.max(.01, b - a);
      const S0 = full(M.strike(beats[i].side, i)), R1 = full(M.recoil(beats[i + 1].side, i + 1)), S1 = full(M.strike(beats[i + 1].side, i + 1));
      k = u < .45 ? lerpK(S0, R1, smooth(u / .45), K) : lerpK(R1, S1, smooth((u - .45) / .55) ** 1.6, K);
    }
    if (M.spin) k.b = -TAU * clamp((s - t0 * .5) / Math.max(.1, tl - t0 * .5 + .1), 0, 1) * Math.max(1, Math.round(n / 2));
    return k;
  };
  return registerPose(id, { base: base.base, family: 'war-multi', apply(r, st, t, phase) {
    const k = tame(full(bodyAt(clamp(t, 0, 1) * dur)), base.base); tmp.keys[0] = tmp.keys[1] = tmp.keys[2] = tmp.keys[3] = k;
    const out = applyPose(r, st, tmp, HOLD, HOLD_T, { THREE, style: st?.style });
    r._sv2At = { t, phase, lang }; // (the record's own language and the cast's real phase, not the held key's)
    return out;
  } }).lang = lang;
}
// register every warrior pose; R: the runtime (toEntry: the blows' times). Returns { id: { pose id, dur } }
export function registerWarriorPoses(records, R, timing) {
  const out = {};
  for (const rec of records) {
    const id = rec.skill_id, T = timing[id];
    if (MULTI[id] && T?.beats?.length > 1) {
      multiPose(id, MULTI[id], T.beats, T.dur, (rec.animation_spec.anticipation?.seconds || .1) / Math.max(.05, T.beats[0].at), rec.animation_spec.pose);
      out[id] = { pose: id, multi: true };
      continue;
    }
    const base = poseOf(rec.animation_spec.pose), keys = weigh(base.keys.map(copyKey));
    OWN[id]?.(keys); for (const k of keys) tame(k, base.base);
    registerPose(id, { base: base.base, family: 'war-' + base.family, keys }).lang = rec.animation_spec.pose; // (registered under her id, it speaks the record's language: _sv2At.lang)
    out[id] = { pose: id, multi: false, own: !!OWN[id] };
  }
  return out;
}
export const OWN_POSES = Object.keys(OWN), MULTI_POSES = Object.keys(MULTI);
export { KEYS };
