// SKILLS V2, package A (the archer): her sound (IDENTITY.md "string twang, fletching whistle, thock"; catalog sfx_spec per skill:
// cast | impact | end | loop). Built on the game's own synth (audio.js addSfx: the same engine and buses as every sound, its
// reverb, its "reduce intense effects" and its voice limits), from a few archer layers that each skill composes in its own way:
//   creak    the bow's wood and string taking the load (length and pitch: a quick draw, a long full draw, a charge)
//   twang    the string's release (pitch by bow and weight; a fan or a heavy arrow lower and fuller)
//   whistle  the fletching cutting the air (a long flight, a curving one sweeps)
//   thock    the arrowhead biting (wood-and-flesh body, a metal clink for bodkins and iron)
//   + chime, bell, wind, hum, crackle, crack, choir, shatter, sizzle, gallop, tick: the skill's own material
// Every cue is registered once as 'arc.<skill>.<part>' (draw | loose | hit | end | loop). play() also writes a small log the
// tests read (which cue, for which skill, when): a headless page has no running AudioContext.
import { audio, addSfx } from '../../../audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
// ---- layers: (A, t, o) -> builds nodes on the engine at time t
export const creak = (A, t, o = {}) => {
  const d = o.d ?? .3, f = o.f ?? 560, v = o.v ?? .16;
  A.crinkle(t, d, v, f, 7, .014, .045);
  A.tone(t, { w: 'triangle', fc: [[0, f * .2], [d, f * .27]], a: d * .7, d: d * .3 + .04, v: v * .22, filt: ['bandpass', f * .55, 3] });
};
export const twang = (A, t, o = {}) => {
  const f = o.f ?? 196, v = o.v ?? .5, d = o.d ?? .32;
  A.tone(t, { w: 'triangle', fc: [[0, f * 1.1], [.025, f]], a: .002, d, v: v * .42, vib: [36, 16, .01] });
  A.tone(t, { f: f * 2.01, a: .002, d: d * .55, v: v * .12 });
  A.nz(t, { type: 'highpass', f: 3600, d: .018, v: .32 * v * (o.snap ?? 1) });
  A.nz(t, { type: 'bandpass', f: o.body ?? 850, q: 1.3, d: .045, v: .22 * v });
  if (o.thrum) A.tone(t, { fc: [[0, f * .5], [.2, f * .42]], a: .004, d: .25, v: v * .18 });
};
export const whistle = (A, t, o = {}) => { const d = o.d ?? .26; A.nz(t, { type: 'bandpass', q: o.q ?? 9, fc: [[0, o.f0 ?? 2600], [d, o.f1 ?? 1500]], a: d * .3, d: d * .7, v: o.v ?? .16, pan: o.pan || 0 }); };
export const thock = (A, t, o = {}) => {
  const f = o.f ?? 175, v = o.v ?? .5;
  A.tone(t, { fc: [[0, f], [.08, f * .42]], a: .001, d: .11, v: v * .75 });
  A.nz(t, { type: 'bandpass', f: o.bite ?? 1300, q: 1.4, d: .035, v: v * .55 });
  A.nz(t, { type: 'lowpass', f: 2200, d: .025, v: .28 * v });
  if (o.metal) A.metal(t + .004, o.metal, [1, 1.47, 2.4], [.5, .3, .15], [.12, .08, .05], .05 * v / .5);
};
export const chime = (A, t, notes, o = {}) => notes.forEach((m, i) => A.pl(t + i * (o.gap ?? .06), m, (o.v ?? .26) * (1 - i * (o.fall ?? .05)), o.kind || 'lyre'));
export const bell = (A, t, o = {}) => { const d = o.d ?? .6; A.metal(t, o.f ?? 1760, [1, 2.76, 5.4], [.5, .3, .15], [d, d * .6, d * .3], o.v ?? .07); };
export const wind = (A, t, o = {}) => { const d = o.d ?? .6, f0 = o.f0 ?? 380, f1 = o.f1 ?? 1300; A.nz(t, { buf: 'pink', type: 'bandpass', q: o.q ?? .9, fc: [[0, f0], [d * .5, f1], [d, f0 * .8]], a: d * .4, d: d * .6, v: o.v ?? .22 }); };
export const hum = (A, t, o = {}) => { const d = o.d ?? .8, f = o.f ?? 220; A.tone(t, { f, a: d * .3, h: d * .3, d: d * .4, v: o.v ?? .07, vib: [5, 8, .2] }); A.tone(t, { f: f * 1.5, a: d * .35, h: d * .25, d: d * .4, v: (o.v ?? .07) * .45 }); };
export const crackle = (A, t, o = {}) => A.crk(t, o.d ?? .3, o.dens ?? 60, o.v ?? .18, o.f ?? 2600);
export const crack = (A, t, o = {}) => { A.nz(t, { type: 'highpass', f: 1300, d: .06, v: o.v ?? .7 }); A.crk(t, .25, [150, 30], .4 * (o.v ?? .7), 2300); A.tone(t, { fc: [[0, 110], [.4, 40]], a: .003, d: .4, v: .4 * (o.v ?? .7) }); };
export const rumble = (A, t, o = {}) => { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, o.f ?? 420], [o.d ?? .9, 60]], a: .01, d: o.d ?? .9, v: o.v ?? .8 }); A.tone(t, { fc: [[0, 70], [o.d ?? .9, 32]], a: .01, d: o.d ?? .9, v: (o.v ?? .8) * .35 }); };
export const choir = (A, t, notes, o = {}) => A.choir(t, notes, o.a ?? .2, o.h ?? .3, o.d ?? .8, o.v ?? .12);
export const shatter = (A, t, o = {}) => { for (let i = 0; i < (o.n ?? 6); i++) A.nz(t + i * rnd(.008, .02), { type: 'bandpass', f: rnd(2600, 6000), q: 3, d: .05, v: (o.v ?? .3) * rnd(.6, 1) }); A.metal(t, o.f ?? 2900, [1, 1.53, 2.76, 4.1], [.4, .3, .2, .1], [.3, .2, .15, .1], .06); };
export const sizzle = (A, t, o = {}) => A.nz(t, { type: 'highpass', f: o.f ?? 3000, a: .02, d: o.d ?? .35, v: o.v ?? .14, am: [o.am ?? 31, .6] });
export const gallop = (A, t, o = {}) => { for (let i = 0; i < (o.n ?? 6); i++) { const w = t + i * (o.gap ?? .14) + (i % 2) * .05; A.tone(w, { fc: [[0, 140], [.06, 60]], a: .001, d: .08, v: o.v ?? .3 }); A.nz(w, { type: 'lowpass', f: 700, d: .04, v: (o.v ?? .3) * .7 }); } };
export const tick = (A, t, o = {}) => { for (let i = 0; i < (o.n ?? 2); i++) A.metal(t + i * (o.gap ?? .12), (o.f ?? 3200) * (i % 2 ? .82 : 1), [1, 1.6], [.5, .25], [.05, .03], o.v ?? .06); };
export const swish = (A, t, o = {}) => A.nz(t, { type: 'bandpass', q: o.q ?? 1.4, fc: [[0, o.f0 ?? 500], [o.d ?? .2, o.f1 ?? 2200]], a: (o.d ?? .2) * .4, d: (o.d ?? .2) * .6, v: o.v ?? .4 });
export const thud = (A, t, o = {}) => { A.tone(t, { fc: [[0, o.f ?? 120], [.2, 40]], a: .002, d: .22, v: o.v ?? .5 }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, d: .18, v: (o.v ?? .5) * .8 }); };
export const howl = (A, t, o = {}) => A.tone(t, { w: 'sawtooth', fc: [[0, o.f ?? 420], [.35, (o.f ?? 420) * 1.35], [1.1, (o.f ?? 420) * .9]], a: .15, h: .3, d: .6, v: o.v ?? .1, filt: ['bandpass', 1200, 3], vib: [6, 20, .3] });

// ---- the registry
export const CUES = new Map(); // name -> def
export const LOG = []; // { cue, id, t } (tests)
export function cue(id, part, f, o = {}) {
  const name = `arc.${id}.${part}`;
  const def = { rv: o.rv ?? .22, gap: o.gap ?? .02, loud: !!o.loud, f(A, t, opts) { f(A, t, opts || {}); } };
  CUES.set(name, def);
  try { addSfx(name, def); } catch { /* no audio module */ }
  return name;
}
export function play(id, part, opts) {
  const name = `arc.${id}.${part}`; if (!CUES.has(name)) return false;
  LOG.push({ cue: name, id, part, t: performance.now() }); if (LOG.length > 400) LOG.splice(0, 100);
  try { audio?.sfxPlay(name, opts); } catch { /* audio not started */ }
  return true;
}
// a stand-in engine that records every call (tests: each cue builds without throwing)
export function dryRun(name) {
  const def = CUES.get(name); if (!def) return null;
  const calls = []; const A = new Proxy({}, { get: (o, k) => (...a) => { calls.push(k); return { g2: {}, osc: { frequency: {} }, g: {}, s: {} }; } });
  def.f(A, 0, {}); return calls;
}
