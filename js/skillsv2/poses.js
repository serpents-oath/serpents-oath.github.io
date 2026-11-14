// SKILLS V2, package P (Documentation/skills-v2/IMPLEMENTATION_PLAN.md "Poses"; brief 11 "five phases"): one pose per
// animation language of the catalog (animation_spec.pose, 194 of them), timed on the cast in the brief's five phases:
//   anticipation -> execution -> impact -> follow-through -> recovery
// The phase lengths are the record's own (animation_spec.<phase>.seconds, which define.js sizes from the cast time and the
// skill's timing), so the pose's IMPACT key lands exactly on animation_spec.hit_frame_s, the moment the runtime deals the hit
// (runtime.js): the hand reaches the foe when the damage does, on every page.
//
// How a pose is made (no models.js edit: it registers itself as POSES.SV2 at runtime, and lays itself over the rig after the
// game has posed it, the way models.js poseVar / carryV do):
//   * the language is read as words ('bow-heavy', 'leap-chop', 'staff-strike-ground') and picks one of 14 FAMILIES (thrust,
//     sweep, slam, guard, leap, spin, throw, bow, shout, cast, push, dash, kneel, raise). A family is four keys (the peaks of
//     anticipation, execution, impact and follow-through; recovery eases back to the game's own pose) of a small set of body
//     parameters: crouch, torso pitch / turn / roll, a spin of the whole body, a hop, the feet's stance, the head, and where
//     each hand goes (torso space, as models.js skillPose authors its hands).
//   * every other word of the language bends it (MODS: 'low' crouches, 'sky' lifts the hands, 'twin' mirrors the free hand,
//     'back' leans away, 'heavy' widens it, 'snap' shortens it ...), and the language's own hash gives the last nudge (turn,
//     depth, hand height, which side), so no two of the 194 languages share a body (tests/skillsv2_poses.mjs fingerprints them).
//   * each pose also names the BASE pose of the old set (models.js skillPose: 'dash', 'sweep', 'smash', 'bowshot' ...) the
//     game plays under it: the weapon grips, bows and two-handers stay the game's own, and a page without skills-v2 (or a
//     remote page that does not know the v2 id) still plays a fitting pose from the same cast message (MIGRATION.md 4).
// Where it plays: the hero (castSkill sets p.skillAnim = the base; the overlay reads p.skillId), every online body (an avatar
// whose cast came with a v2 id: runtime.js tags it), mounted or seated bodies keep their legs (as skillPose does: seated), a
// bow or a two-handed weapon keeps its hands (only the body moves), and a rig the game did not re-pose this frame (an
// avatar animated every 2nd or 3rd frame) keeps the overlay it has (nothing builds up: r._undo, put back by models.js first).
// Class packs (W, G, A, Z) never edit this file: they register a pose of their own for a skill id or a language
// (registerPose / runtime.js overrideSkill { pose }); see Documentation/skills-v2/RUNTIME_API.md.
import { POSES, armIK, aimHand, legIK } from '../models.js';

export const PHASES = ['anticipation', 'execution', 'impact', 'follow_through', 'recovery'];
const FOOT_Y = .1; // (= models.js FOOT_Y: the feet's floor in the leg's frame)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// ---- the families: four keys each (A anticipation peak, E execution, I impact, F follow-through). Fields (all optional, 0 when
// absent): c crouch (m the hip drops), p torso pitch (+ forward), y torso turn (+ right shoulder back), r roll, b whole-body
// spin (rad, kept from key to key), j hop (m), f / k front / back foot (m), hd head pitch, h / l right / left hand target
// (torso space, x her right, y up, z ahead; null = the base pose's hand)
const K = (o) => o;
export const FAMILIES = {
  thrust: { base: 'dash', keys: [K({ c: .1, p: -.05, y: .45, f: .2, k: .3, h: [.3, .5, -.22], l: [-.22, .5, .25] }), K({ c: .17, p: .22, y: -.25, f: .42, k: .34, h: [.2, .58, .5] }), K({ c: .2, p: .3, y: -.38, f: .5, k: .38, h: [.15, .6, .66], l: [-.3, .45, -.1] }), K({ c: .1, p: .14, y: -.15, f: .3, k: .3, h: [.24, .54, .3] })] },
  sweep: { base: 'sweep', keys: [K({ c: .1, p: .05, y: .85, f: .2, k: .28, h: [.52, .58, -.22] }), K({ c: .14, p: .12, y: -.2, f: .3, k: .3, h: [.05, .62, .58] }), K({ c: .16, p: .14, y: -.85, f: .32, k: .3, h: [-.48, .6, .32], l: [-.5, .4, -.2] }), K({ c: .1, p: .06, y: -.55, f: .24, k: .26, h: [-.36, .5, .1] })] },
  slam: { base: 'smash', keys: [K({ c: .04, p: -.3, hd: -.2, f: .15, k: .2, h: [.14, 1.08, -.12], l: [-.12, 1.02, -.06] }), K({ c: .18, p: .25, f: .3, k: .3, h: [.12, .56, .5], l: [-.1, .54, .46] }), K({ c: .32, p: .46, f: .36, k: .34, h: [.1, .18, .56], l: [-.1, .2, .5] }), K({ c: .24, p: .3, f: .3, k: .3, h: [.14, .3, .46] })] },
  guard: { base: 'aegis', keys: [K({ c: .12, p: .05, y: -.4, f: .2, k: .3, l: [-.12, .6, .12], h: [.3, .4, -.05] }), K({ c: .16, p: .2, y: .35, f: .36, k: .32, l: [-.05, .62, .56] }), K({ c: .18, p: .26, y: .45, f: .4, k: .34, l: [-.02, .64, .62], h: [.28, .5, .3] }), K({ c: .12, p: .12, y: .2, f: .28, k: .3, l: [-.1, .6, .36] })] },
  leap: { base: 'slam', keys: [K({ c: .3, p: .32, f: .1, k: .2, h: [.3, .3, -.1], l: [-.3, .3, -.1] }), K({ j: .62, p: -.12, hd: -.15, h: [.2, 1.0, .1], l: [-.2, .9, .1] }), K({ c: .34, p: .42, f: .3, k: .3, h: [.14, .2, .5], l: [-.16, .22, .4] }), K({ c: .22, p: .24, f: .25, k: .25, h: [.2, .3, .3] })] },
  spin: { base: 'whirl', keys: [K({ c: .14, y: .8, f: .2, k: .2, h: [.55, .6, -.1] }), K({ c: .2, b: -Math.PI, f: .3, k: .3, h: [.66, .6, .12], l: [-.6, .6, .1] }), K({ c: .22, b: -TAU, f: .32, k: .32, h: [.66, .58, .16], l: [-.62, .58, .12] }), K({ c: .12, b: -TAU, f: .2, k: .2, h: [.4, .5, .2] })] },
  throw: { base: 'throw', keys: [K({ c: .06, p: -.15, y: .7, f: .25, k: .3, h: [.32, .98, -.36], l: [-.2, .62, .46] }), K({ c: .1, p: .18, y: -.25, f: .38, k: .32, h: [.16, .82, .5] }), K({ c: .12, p: .28, y: -.45, f: .42, k: .34, h: [.05, .56, .62], l: [-.3, .4, .0] }), K({ c: .08, p: .12, y: -.2, f: .3, k: .3, h: [.12, .5, .4] })] },
  bow: { base: 'bowshot', keys: [K({ c: .08, y: -.15, p: .03, f: .2, k: .22 }), K({ c: .12, y: -.2, p: .02, f: .24, k: .24 }), K({ c: .1, y: -.28, p: -.06, hd: -.05, f: .24, k: .26 }), K({ c: .06, y: -.12, p: 0, f: .2, k: .2 })] },
  shout: { base: 'thunder', keys: [K({ c: .12, p: .22, hd: .15, f: .2, k: .2, h: [.26, .36, .2], l: [-.26, .36, .2] }), K({ c: .06, p: -.22, hd: -.35, f: .24, k: .24, h: [.46, .86, .14], l: [-.46, .86, .14] }), K({ c: .08, p: -.3, hd: -.42, f: .26, k: .26, h: [.5, .92, .12], l: [-.5, .92, .12] }), K({ c: .06, p: -.12, hd: -.2, f: .2, k: .2, h: [.36, .6, .2] })] },
  cast: { base: 'cast', keys: [K({ c: .06, y: .3, p: .04, f: .14, k: .14, h: [.24, .36, -.1], l: [-.22, .42, .12] }), K({ c: .08, y: -.18, p: .1, f: .2, k: .16, h: [.16, .78, .48], l: [-.12, .62, .4] }), K({ c: .1, y: -.24, p: .14, f: .22, k: .18, h: [.12, .84, .6], l: [-.14, .7, .5] }), K({ c: .06, y: -.08, p: .06, f: .16, k: .14, h: [.2, .6, .34] })] },
  push: { base: 'fireball', keys: [K({ c: .08, y: .4, p: -.06, f: .18, k: .24, h: [.24, .5, -.18], l: [-.24, .5, -.18] }), K({ c: .12, y: -.05, p: .18, f: .34, k: .3, h: [.14, .58, .5], l: [-.14, .58, .5] }), K({ c: .14, y: -.08, p: .24, f: .38, k: .32, h: [.12, .6, .64], l: [-.12, .6, .64] }), K({ c: .08, p: .1, f: .26, k: .26, h: [.2, .52, .36], l: [-.2, .5, .3] })] },
  dash: { base: 'dash', keys: [K({ c: .2, p: .38, f: .2, k: .4, h: [.24, .34, .1], l: [-.3, .3, -.2] }), K({ c: .26, p: .55, f: .55, k: .6, h: [.2, .4, .52] }), K({ c: .24, p: .5, f: .52, k: .58, h: [.2, .42, .56] }), K({ c: .14, p: .26, f: .3, k: .3, h: [.24, .4, .3] })] },
  kneel: { base: 'summon', keys: [K({ c: .16, p: .12, f: .14, k: .2, h: [.26, .44, .2] }), K({ c: .38, p: .36, f: .3, k: .3, h: [.2, .02, .48], l: [-.26, .3, .3] }), K({ c: .42, p: .42, f: .32, k: .32, h: [.18, -.08, .54], l: [-.24, .26, .34] }), K({ c: .28, p: .24, f: .24, k: .26, h: [.24, .2, .36] })] },
  raise: { base: 'rise', keys: [K({ c: .1, p: .16, hd: .12, f: .12, k: .12, h: [.26, .28, .32], l: [-.26, .28, .32] }), K({ c: .02, p: -.18, hd: -.36, f: .14, k: .14, h: [.22, 1.1, .12], l: [-.22, 1.1, .12] }), K({ c: 0, p: -.22, hd: -.42, j: .05, f: .14, k: .14, h: [.2, 1.16, .1], l: [-.2, 1.16, .1] }), K({ c: .04, p: -.1, hd: -.2, f: .12, k: .12, h: [.3, .8, .2], l: [-.3, .8, .2] })] },
};
// words -> family (first hit wins, in this order: the more specific first)
const FAMILY_WORDS = [
  ['bow', ['bow', 'nock', 'draw', 'shoot', 'volley', 'loose', 'aim', 'quiver', 'star-nock', 'constellation']],
  ['spin', ['spin', 'whirl', 'orbit', 'storm', 'blade-storm']],
  ['leap', ['leap', 'vault', 'dive', 'hop', 'jump', 'ascend', 'wing-rise', 'drop', 'aerial', 'giant']],
  ['dash', ['dash', 'sprint', 'slide', 'charge', 'rush', 'blink', 'phase', 'swap', 'ride', 'chariot', 'glide', 'sidestep', 'strafe', 'step', 'bolt', 'flicker', 'appear', 'tether', 'grapple', 'through']],
  ['throw', ['throw', 'hurl', 'pelt', 'fan', 'vial', 'net', 'coil', 'lob', 'scatter', 'toss', 'seeds', 'needle', 'flick-cast', 'orb']],
  ['slam', ['overhead', 'slam', 'chop', 'smash', 'hammer', 'anvil', 'stomp', 'ground', 'strike-ground', 'crush', 'labours', 'topple', 'drop-strike']],
  ['kneel', ['kneel', 'plant', 'set', 'seal', 'press', 'breath', 'brand', 'palms-down', 'feather', 'blood']],
  ['guard', ['bash', 'shield', 'aegis', 'parry', 'brace', 'absorb', 'guard', 'cloak', 'wall', 'cage', 'wrap']],
  ['shout', ['shout', 'horn', 'call', 'command', 'sing', 'whistle', 'roar', 'lyre', 'whisper', 'fist-chest', 'salute', 'three-faces']],
  ['sweep', ['sweep', 'cut', 'slash', 'reap', 'cleave', 'rake', 'arc', 'tear', 'serpent-cut', 'scythe']],
  ['thrust', ['thrust', 'stab', 'lunge', 'heart', 'flourish', 'uppercut', 'snatch', 'gather', 'point', 'smite', 'spear']],
  ['push', ['palm', 'push', 'hands', 'clap', 'beam', 'claw', 'drain', 'pull', 'detonate', 'unmake', 'banish']],
  ['raise', ['raise', 'sky', 'heaven', 'crown', 'lantern', 'torch', 'potion', 'cup', 'offer', 'arms-spread', 'summon', 'pillar', 'transform', 'sun', 'twin-form', 'door', 'meadow', 'release', 'split', 'comet', 'mirror']],
  ['cast', ['cast', 'staff', 'sigil', 'finger', 'gesture', 'channel', 'prism', 'clock', 'hourglass', 'circle', 'glow', 'eyes', 'gaze', 'sprinkle', 'rainbow', 'triad', 'freeze', 'fist', 'squint', 'heel']],
];
export function familyOf(lang) {
  const s = String(lang || '').toLowerCase(), words = s.split(/[-_ ]+/);
  for (const [fam, keys] of FAMILY_WORDS) for (const k of keys) if (k.includes('-') ? s.includes(k) : words.includes(k) || words.some((w) => w.startsWith(k) && k.length >= 4)) return fam;
  return 'cast';
}
// modifiers: a word anywhere in the language bends the family's keys
const MODS = {
  low: (k) => { k.c += .12; k.p += .1; }, kneel: (k) => { k.c += .1; }, high: (k) => { lift(k, .14); }, sky: (k) => { lift(k, .16); k.hd -= .15; }, heaven: (k) => { lift(k, .16); k.hd -= .2; },
  back: (k) => { k.p -= .16; k.f -= .05; k.k += .1; }, heavy: (k) => { scale(k, 1.18); }, full: (k) => { scale(k, 1.12); }, giant: (k) => { scale(k, 1.2); k.j *= 1.3; },
  snap: (k) => { scale(k, .82); }, flick: (k) => { scale(k, .78); }, light: (k) => { scale(k, .86); }, quick: (k) => { scale(k, .85); },
  twin: (k) => { mirror(k); }, dual: (k) => { mirror(k); }, two: (k) => { mirror(k); }, triple: (k) => { mirror(k); k.y *= .7; }, cross: (k) => { mirror(k); k.y *= -.6; },
  spin: (k, i) => { if (i >= 1) k.b = (k.b || 0) - (i >= 2 ? TAU : Math.PI); }, chain: (k) => { k.y *= 1.2; }, curve: (k) => { k.r += .12; }, sweep: (k) => { k.y *= 1.25; },
  ground: (k, i) => { if (i === 2) { k.c += .08; k.p += .1; } }, stomp: (k, i) => { if (i === 1) k.j += .18; }, hop: (k, i) => { if (i === 1) k.j += .22; },
  open: (k) => { k.y *= .5; }, sky2: () => {}, night: (k) => { k.hd -= .1; lift(k, .08); }, wing: (k) => { spread(k, .14); }, arms: (k) => { spread(k, .12); },
  set: (k) => { k.c += .06; }, rise: (k, i) => { if (i === 2) k.j += .1; }, call: (k) => { k.hd -= .1; }, flash: (k) => { k.p -= .06; },
};
const scale = (k, s) => { for (const f of ['c', 'p', 'y', 'r', 'j', 'hd']) k[f] *= s; };
const lift = (k, d) => { if (k.h) k.h[1] += d; if (k.l) k.l[1] += d * .8; };
const mirror = (k) => { if (k.h) k.l = [-k.h[0], k.h[1], k.h[2]]; };
const spread = (k, d) => { if (k.h) k.h[0] += d; if (k.l) k.l[0] -= d; };
// a small stable hash of the language (FNV-1a), for the last nudge
export function hashOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ---- the registry (POSES.SV2): one built pose per language, cached; class packs may put their own in (registerPose)
const BUILT = new Map(), CUSTOM = new Map();
const full = (k) => ({ c: 0, p: 0, y: 0, r: 0, b: 0, j: 0, f: 0, k: 0, hd: 0, h: null, l: null, ...k, h: k.h ? [...k.h] : null, l: k.l ? [...k.l] : null });
export function buildPose(lang) {
  const fam = familyOf(lang), F = FAMILIES[fam], words = String(lang).toLowerCase().split(/[-_ ]+/), h = hashOf(String(lang));
  const u = (n) => ((h >>> (n * 4)) & 15) / 15 - .5; // -.5 .. .5, eight independent nibbles
  const keys = F.keys.map((k0, i) => {
    const k = full(k0);
    for (const w of words) MODS[w]?.(k, i);
    // the language's own nudge: turn, depth, pitch, roll, hand height and reach, a side for the free hand
    k.y += u(0) * .32 * (i ? 1 : .6); k.c = clamp(k.c + u(1) * .07, 0, .45); k.p += u(2) * .12; k.r += u(3) * .14;
    if (k.h) { k.h[1] += u(4) * .12; k.h[2] += u(5) * .1; k.h[0] += u(6) * .08; }
    if (k.l) { k.l[1] += u(7) * .12; k.l[2] -= u(5) * .08; }
    k.j = Math.max(0, k.j); k.c = clamp(k.c, 0, .45);
    return k;
  });
  return { lang: String(lang), family: fam, base: F.base, keys, hash: h };
}
export function poseOf(lang) {
  if (CUSTOM.has(lang)) return CUSTOM.get(lang);
  let p = BUILT.get(lang); if (!p) BUILT.set(lang, (p = buildPose(lang)));
  return p;
}
// a class pack's own pose for a language or a skill id: { base?, keys: [A, E, I, F] (fields above) } or { apply(r, st, t, phase, ctx) }
export function registerPose(key, spec) { CUSTOM.set(key, { lang: key, family: spec.family || 'custom', base: spec.base || 'cast', keys: (spec.keys || []).map(full), apply: spec.apply || null, custom: true }); return CUSTOM.get(key); }
export const registered = () => ({ built: [...BUILT.keys()], custom: [...CUSTOM.keys()] });

// ---- timing: the five phases of a record, as shares of the pose's length (0..1). The impact key sits at the end of
// execution = animation_spec.hit_frame_s (define.js: hit_frame_s = cast x (anticipation + execution))
export function phaseTimes(spec) {
  const s = PHASES.map((p) => Math.max(0, +spec?.[p]?.seconds || 0)), tot = s.reduce((a, b) => a + b, 0) || 1;
  const b = [0]; for (const x of s) b.push(b[b.length - 1] + x / tot);
  const hit = spec?.hit_frame_s != null && spec.cast_time > 0 ? spec.hit_frame_s / spec.cast_time : b[2];
  const h = clamp(hit, 0, 1); if (Math.abs(h - b[2]) < .02 && h < b[3]) b[2] = h; // (the impact starts on the hit: shares that sum to it in seconds land a rounding off)
  return { b, hit: h, total: tot };
}
// which phase t (0..1) is in, and the key frame times: N at 0, A at end of anticipation, E midway through execution,
// I at the impact (= the hit), I held to the end of impact, F at the end of follow-through, N again at 1 (recovery)
export function phaseAt(times, t) { const b = times.b; for (let i = 0; i < 5; i++) if (t < b[i + 1]) return PHASES[i]; return 'recovery'; }
const NEUTRAL = full({});
const lerpKey = (a, b, w, out) => {
  for (const f of ['c', 'p', 'y', 'r', 'b', 'j', 'f', 'k', 'hd']) out[f] = a[f] + (b[f] - a[f]) * w;
  for (const f of ['h', 'l']) { const A = a[f], B = b[f]; out[f] = A && B ? [A[0] + (B[0] - A[0]) * w, A[1] + (B[1] - A[1]) * w, A[2] + (B[2] - A[2]) * w] : (w < .5 ? A : B) || A || B; out[f + 'w'] = A && B ? 1 : A ? 1 - w : w; }
  return out;
};
// the pose's body at t: the blend of its keys (and how strongly each hand target holds: hw / lw, 0..1)
export function sample(pose, times, t, out = {}) {
  const [A, E, I, F] = pose.keys, b = times.b, hit = times.hit;
  const R = { ...NEUTRAL, b: F?.b || 0 }; // (recovery keeps a whole turn's spin: no snap back at the end)
  const tl = [[0, NEUTRAL], [b[1], A], [(b[1] + hit) / 2, E], [hit, I], [Math.max(hit, b[3]), I], [Math.max(hit, b[4]), F], [1, R]];
  if (!A) return lerpKey(NEUTRAL, NEUTRAL, 0, out);
  let i = 0; while (i < tl.length - 2 && t >= tl[i + 1][0]) i++;
  const [t0, k0] = tl[i], [t1, k1] = tl[i + 1], w = t1 > t0 ? smooth((t - t0) / (t1 - t0)) : 1;
  lerpKey(k0, k1, w, out);
  if (!(out.h)) out.hw = 0; if (!(out.l)) out.lw = 0;
  return out;
}

// ---- laying it over a rig, after the game has posed it this frame
const BONES = ['torso', 'head', 'body', 'hip', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR'];
// r: the rig; st: its animation state (p.anim / an avatar's anim); pose: poseOf(); times: phaseTimes(); t: 0..1 of the pose;
// o: { style, seated, THREE } -> the sampled body (for tests: the key it was at)
export function applyPose(r, st, pose, times, t, o = {}) {
  if (!r?.torso || !r.armR || !(t >= 0 && t <= 1)) return null;
  const T3 = o.THREE; if (!T3) return null;
  if (pose.apply) return pose.apply(r, st, t, phaseAt(times, t), { times, sample: (tt) => sample(pose, times, tt) });
  const s = sample(pose, times, t, r._sv2S ||= {});
  const U = r._undo ||= []; for (const n of BONES) { const b = r[n]; if (b && !U.some((e) => e[0] === b)) U.push([b, b.quaternion.clone(), b.position.clone()]); }
  const style = o.style || st?.style || 'blade', seated = !!(o.seated || st?.ride || st?.sit), walking = !!st?.skill?.walk; // (as skillPose: seated, or walking through it, the legs stay the game's)
  const bow = !!r._bowS && !r._stowed, two = style === 'twohand' || style === 'polearm' || style === 'greatbow', dual = style === 'dual';
  const T = r.torso, mir = bow && r._bowL ? -1 : 1; // (a bow in the left hand: the torso's twist and lean mirrored)
  T.rotation.x += s.p; T.rotation.y += s.y * mir; T.rotation.z += s.r * mir;
  if (r.head) r.head.rotation.x += s.hd;
  if (!seated) {
    if (r.body && !walking) { r.body.rotation.y += s.b; r.body.position.y += s.j; }
    if (!walking && r.hip && r.legL && r.legR && r.kneeL && (s.c > .005 || s.f > .005 || s.k > .005 || s.j > .005)) {
      const wl = clamp(Math.max(s.c / .2, s.f / .3, s.k / .3, s.j > .005 ? 1 : 0), 0, 1); // (blend the legs in as the pose asks for them)
      const hy = r.hip.position.y - s.c; r.hip.position.y = hy;
      const hz = r.hip.position.z, y = FOOT_Y - (hy - .02) - (r.body?.position.y || 0) + (s.j > .005 ? s.j * .55 : 0);
      legIK(r, 'L', y, s.f - hz, -.08, wl); legIK(r, 'R', y, -s.k - hz, .08, wl);
    }
  }
  if (!bow && !two) {
    const tv = r._sv2v ||= [new T3.Vector3(), new T3.Vector3(), new T3.Vector3()];
    if (s.h && s.hw > .01) { armIK(r, 'R', tv[0].set(s.h[0], s.h[1], s.h[2]), s.hw); aimHand(r, 'R', tv[1].set(s.h[0] * .3, s.h[1] > .9 ? 1 : .2, 1).normalize(), s.hw * .7); }
    if (s.l && s.lw > .01 && !(dual && !s.l)) armIK(r, 'L', tv[2].set(s.l[0], s.l[1], s.l[2]), s.lw);
  }
  r._sv2At = { t, phase: phaseAt(times, t), lang: pose.lang };
  return s;
}

// ---- the registry on the game's own table (no models.js edit): POSES.SV2
export const REGISTRY = { FAMILIES, PHASES, familyOf, poseOf, buildPose, registerPose, phaseTimes, phaseAt, sample, applyPose, registered };
export function installPoses() { if (!POSES.SV2) POSES.SV2 = REGISTRY; return POSES.SV2; }
