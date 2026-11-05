// SKILLS V2, package Z: the wizard's sound cues. Every record has its own three cues (cast, impact, end), registered in the
// game's synth (audio.js addSfx: no samples, the same Web Audio voices as every other game sound) as 'wz_<id>_cast' etc.
// Each cue is composed from the record's own sfx_spec words ("spark crackle | sizzling tick | ember fizz"): every word that
// names a sound picks a voice (VOICE below, ~40 of them: crackle, whoomp, crystal ring, tink, zap, thunder, choir, chime,
// hiss, heartbeat, tick, clang...), layered, and the record's hash tunes the whole cue (pitch x .85-1.2, a small delay
// spread), so no two of the 80 sound alike even where their words do. A word that names nothing falls back to the
// element's voice (the class's family: "glass chime, low hum, crackle, choir pad").
import { addSfx, SFX_NAMES, audio } from '../../../audio.js';
import { hashOf } from '../../poses.js';

const rnd = (a, b) => a + Math.random() * (b - a);
// voice(A, t, k pitch factor, v volume)
const VOICE = {
  crackle: (A, t, k, v) => { A.crk(t, .35, 60, .16 * v, 2600 * k); A.nz(t, { type: 'lowpass', f: 900 * k, d: .2, v: .12 * v }); },
  sizzle: (A, t, k, v) => { A.nz(t, { type: 'highpass', fc: [[0, 3000 * k], [.3, 6000 * k]], a: .01, d: .3, v: .1 * v }); A.crk(t, .25, 90, .08 * v, 4000); },
  whoomp: (A, t, k, v) => { A.nz(t, { type: 'lowpass', fc: [[0, 300 * k], [.12, 1600 * k], [.4, 300]], a: .03, d: .35, v: .32 * v }); A.tone(t, { fc: [[0, 90 * k], [.3, 55]], d: .3, v: .18 * v }); },
  roar: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: .8, fc: [[0, 400 * k], [.2, 1100 * k], [.7, 300]], a: .08, d: .7, v: .4 * v }); A.tone(t, { w: 'sawtooth', fc: [[0, 80 * k], [.6, 55]], a: .05, d: .6, v: .05 * v, filt: ['lowpass', 500, 1] }); },
  boom: (A, t, k, v) => { A.tone(t, { fc: [[0, 120 * k], [.4, 38]], a: .003, d: .55, v: .45 * v }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1400 * k], [.5, 200]], d: .6, v: .5 * v }); A.crk(t + .02, .4, 40, .12 * v, 1800); },
  fizz: (A, t, k, v) => { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 5000 * k], [.4, 2500]], a: .02, d: .4, v: .08 * v, am: [18, .5] }); },
  crystal: (A, t, k, v) => { for (const [i, f] of [[0, 1568], [1, 2349], [2, 3136]]) A.tone(t + i * .03, { f: f * k, a: .002, d: .7, v: .05 * v }); A.tone(t, { f: 4699 * k, a: .002, d: .3, v: .02 * v }); },
  tink: (A, t, k, v) => { for (let i = 0; i < 3; i++) A.tone(t + i * .07, { f: rnd(2600, 3400) * k, a: .001, d: .14, v: .06 * v }); },
  rime: (A, t, k, v) => { A.crk(t, .4, [40, 160], .1 * v, 5200 * k); A.nz(t, { type: 'highpass', f: 7000, d: .3, v: .04 * v }); },
  icy: (A, t, k, v) => { A.nz(t, { type: 'bandpass', q: 1.5, fc: [[0, 4000 * k], [.4, 1200]], a: .01, d: .45, v: .25 * v }); A.tone(t, { f: 1976 * k, a: .002, d: .5, v: .04 * v }); },
  shatter: (A, t, k, v) => { A.nz(t, { type: 'highpass', f: 3000 * k, d: .12, v: .35 * v }); for (let i = 0; i < 6; i++) A.tone(t + rnd(0, .18), { f: rnd(2000, 5200) * k, a: .001, d: .12, v: .05 * v }); A.crk(t, .3, 120, .15 * v, 4000); },
  creak: (A, t, k, v) => { A.tone(t, { w: 'sawtooth', fc: [[0, 180 * k], [.5, 140 * k]], a: .05, d: .5, v: .04 * v, am: [30, .9], filt: ['bandpass', 900 * k, 3] }); },
  zap: (A, t, k, v) => { const z = A.tone(t, { w: 'sawtooth', f: 180 * k, a: .002, d: .14, v: .1 * v, filt: ['bandpass', 2600 * k, 1] }); A.lfo(t, .14, 47, 120, z.osc.frequency, 'square'); A.crk(t, .12, 160, .16 * v, 3600); },
  hum: (A, t, k, v) => { A.tone(t, { f: 110 * k, a: .1, h: .2, d: .4, v: .08 * v, am: [7, .3] }); A.tone(t, { f: 220 * k, a: .1, h: .2, d: .3, v: .03 * v }); },
  thunder: (A, t, k, v) => { A.nz(t, { type: 'highpass', f: 1800, d: .06, v: .4 * v }); const r = A.nz(t + .03, { buf: 'brown', type: 'lowpass', fc: [[0, 1600 * k], [1, 120]], a: .01, d: 1.1, v: .55 * v }); A.wobble(r.g2, t, 1, .08, .03); },
  thud: (A, t, k, v) => { A.tone(t, { fc: [[0, 140 * k], [.12, 55]], a: .002, d: .16, v: .4 * v }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 500, d: .12, v: .3 * v }); },
  stone: (A, t, k, v) => { A.nz(t, { buf: 'brown', type: 'lowpass', f: 700 * k, d: .25, v: .5 * v }); A.crk(t + .01, .3, [180, 30], .25 * v, 1700, 'bandpass', .9); A.tone(t, { fc: [[0, 100 * k], [.2, 45]], d: .25, v: .35 * v }); },
  rumble: (A, t, k, v) => { const r = A.nz(t, { buf: 'brown', type: 'lowpass', f: 260 * k, a: .15, h: .3, d: .6, v: .5 * v }); A.wobble(r.g2, t, .9, .07, .03); },
  pebble: (A, t, k, v) => { for (let i = 0; i < 7; i++) A.nz(t + i * .05 + rnd(0, .03), { type: 'bandpass', f: rnd(1200, 2600) * k, q: 4, d: .03, v: .2 * v }); },
  choir: (A, t, k, v) => { for (const f of [220, 277, 330, 440]) A.tone(t, { w: 'triangle', f: f * k, a: .25, h: .2, d: .7, v: .03 * v, vib: [5, 12, .2], filt: ['lowpass', 2200, .7] }); A.nz(t, { type: 'bandpass', f: 1200 * k, q: 6, a: .25, d: .6, v: .04 * v }); },
  chime: (A, t, k, v) => { for (const [i, f] of [[0, 1047], [1, 1319], [2, 1568]]) A.tone(t + i * .06, { f: f * k, a: .003, d: .9, v: .05 * v }); },
  bell: (A, t, k, v) => { A.metal(t, 520 * k, [1, 2.01, 2.76, 4.07], [.5, .3, .2, .1], [1.6, 1.1, .8, .5], .1 * v); },
  whoosh: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.4, fc: [[0, 500 * k], [.15, 1800 * k], [.35, 600]], a: .06, d: .3, v: .4 * v }); },
  gliss: (A, t, k, v) => { for (let i = 0; i < 8; i++) A.tone(t + i * .035, { f: 523 * k * Math.pow(1.122, i), a: .002, d: .5, v: .035 * v }); },
  pulse: (A, t, k, v) => { A.tone(t, { f: 392 * k, a: .05, d: .5, v: .06 * v, am: [6, .5] }); A.tone(t, { f: 784 * k, a: .05, d: .3, v: .02 * v }); },
  splash: (A, t, k, v) => { A.nz(t, { type: 'lowpass', fc: [[0, 3000 * k], [.25, 500]], d: .3, v: .3 * v }); for (let i = 0; i < 4; i++) A.tone(t + .03 + i * .04, { fc: [[0, 500 * k * rnd(.8, 1.4)], [.05, 1100 * k]], d: .06, v: .05 * v }); },
  drip: (A, t, k, v) => { for (let i = 0; i < 3; i++) A.tone(t + i * .14, { fc: [[0, 700 * k], [.05, 1500 * k]], a: .001, d: .07, v: .06 * v }); },
  hiss: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.3, fc: [[0, 2200 * k], [.4, 3000 * k]], a: .05, d: .45, v: .18 * v, am: [11, .3] }); },
  heart: (A, t, k, v) => { for (const d of [0, .22]) A.tone(t + d, { fc: [[0, 70 * k], [.1, 45]], a: .004, d: .16, v: .4 * v }); },
  tick: (A, t, k, v) => { for (let i = 0; i < 4; i++) A.crk(t + i * .12, .01, 400, .25 * v, 3500 * k); A.tone(t, { f: 1318 * k, a: .002, d: .2, v: .03 * v }); },
  clock: (A, t, k, v) => { A.metal(t, 880 * k, [1, 2.4, 3.9], [.5, .25, .12], [.9, .5, .3], .08 * v); A.crk(t, .01, 400, .25 * v, 3000); },
  rewind: (A, t, k, v) => { A.nz(t, { type: 'bandpass', q: 2, fc: [[0, 4000 * k], [.5, 600]], a: .05, d: .5, v: .12 * v }); for (let i = 0; i < 5; i++) A.crk(t + i * .08, .01, 400, .18 * v, 3000); },
  creakdoor: (A, t, k, v) => { A.tone(t, { w: 'sawtooth', fc: [[0, 120 * k], [.6, 200 * k]], a: .05, d: .6, v: .05 * v, am: [24, .9], filt: ['bandpass', 700, 3] }); },
  wind: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: 3, fc: [[0, 500 * k], [.5, 1200 * k], [1, 500]], a: .3, d: .8, v: .35 * v }); },
  whisper: (A, t, k, v) => { A.nz(t, { type: 'bandpass', q: 5, fc: [[0, 2400 * k], [.3, 3400 * k], [.6, 2000]], a: .1, d: .5, v: .1 * v, am: [9, .6] }); },
  pop: (A, t, k, v) => { A.tone(t, { fc: [[0, 600 * k], [.04, 1600 * k]], a: .001, d: .07, v: .14 * v }); A.nz(t, { type: 'bandpass', f: 2000, q: 2, d: .04, v: .12 * v }); },
  glass: (A, t, k, v) => { A.metal(t, 2200 * k, [1, 2.76, 5.4], [.5, .35, .2], [.6, .4, .25], .06 * v); A.nz(t, { type: 'highpass', f: 5000, d: .05, v: .15 * v }); },
  clang: (A, t, k, v) => { A.metal(t, 380 * k, [1, 1.47, 2.09, 2.76], [.5, .3, .2, .12], [.9, .6, .45, .3], .12 * v); A.tone(t, { fc: [[0, 160 * k], [.2, 70]], d: .2, v: .25 * v }); },
  flutter: (A, t, k, v) => { A.crinkle(t, .35, .25 * v, 1400 * k, 1, .015, .04); },
  strum: (A, t, k, v) => { for (let i = 0; i < 5; i++) A.tone(t + i * .03, { w: 'triangle', f: [262, 330, 392, 523, 659][i] * k, a: .002, d: 1, v: .04 * v, filt: ['lowpass', 3000, .7] }); },
  note: (A, t, k, v) => { A.tone(t, { w: 'triangle', f: 587 * k, a: .06, h: .25, d: .5, v: .06 * v, vib: [5.5, 15, .15] }); },
  breath: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 600 * k], [.6, 1100 * k]], a: .35, d: .6, v: .12 * v }); },
  gather: (A, t, k, v) => { A.tone(t, { fc: [[0, 200 * k], [.5, 600 * k]], a: .3, d: .25, v: .06 * v }); A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 600 * k], [.5, 2400 * k]], a: .4, d: .2, v: .06 * v }); },
  tear: (A, t, k, v) => { A.nz(t, { buf: 'pink', type: 'bandpass', q: 1, fc: [[0, 2600 * k], [.35, 300]], a: .02, d: .4, v: .45 * v }); A.crk(t, .3, [200, 40], .2 * v, 1500); },
  drone: (A, t, k, v) => { for (const d of [-8, 8]) { const r = A.tone(t, { w: 'sawtooth', f: 73 * k, a: .2, h: .4, d: .5, v: .05 * v, filt: ['lowpass', 600, 1] }); r.osc.detune.value = d; } },
  implode: (A, t, k, v) => { A.nz(t, { type: 'lowpass', fc: [[0, 4000 * k], [.25, 150]], a: .2, d: .1, v: .4 * v }); A.tone(t + .22, { fc: [[0, 60 * k], [.3, 30]], d: .4, v: .4 * v }); },
  snap: (A, t, k, v) => { A.nz(t, { type: 'highpass', f: 2500 * k, d: .03, v: .4 * v }); A.tone(t, { f: 1800 * k, a: .001, d: .04, v: .06 * v }); },
};
// words of sfx_spec -> voices (the first hits win; several words may layer)
const WORDS = [
  [/crackl/, 'crackle'], [/sizzl|hiss of|slag/, 'sizzle'], [/whoomp|flame whoosh|furnace/, 'whoomp'], [/roar/, 'roar'], [/explos|boom|blast|eruption|impact/, 'boom'], [/fizz|ember/, 'fizz'],
  [/crystal|glass hum|glass chime|prism/, 'crystal'], [/tink|tings?\b/, 'tink'], [/rime|frost/, 'rime'], [/icy|ice|blizzard|freez/, 'icy'], [/shatter|glass breaks/, 'shatter'], [/creak|groan/, 'creak'],
  [/zap|bolt crack/, 'zap'], [/static|buzz/, 'hum'], [/thunder|clap\b|thunderclap/, 'thunder'], [/thud|tap|strike\b|stamp/, 'thud'], [/stone|crunch|grind/, 'stone'], [/rumble|quake/, 'rumble'], [/pebble|patter/, 'pebble'],
  [/choir|sung|voice/, 'choir'], [/chime|chord/, 'chime'], [/bell|gavel/, 'bell'], [/whoosh|sweep|swish|wind\b/, 'whoosh'], [/harp|gliss/, 'gliss'], [/pulse|beat/, 'pulse'], [/splash|rain|wave crash|water/, 'splash'], [/drip|drop|pour|sip/, 'drip'],
  [/hiss|serpent/, 'hiss'], [/heartbeat/, 'heart'], [/tick/, 'tick'], [/clock/, 'clock'], [/reverse|rewind/, 'rewind'], [/door/, 'creakdoor'], [/howl|breeze|wind/, 'wind'], [/whisper/, 'whisper'], [/pop|uncork|hatch/, 'pop'],
  [/broken|glass/, 'glass'], [/anvil|clang|ring\b/, 'clang'], [/flutter|feather|fold/, 'flutter'], [/strum|lyre|melody/, 'strum'], [/note\b|song/, 'note'], [/breath|inhale|exhale/, 'breath'], [/gather|rising|rise|build|ignite/, 'gather'],
  [/tear|tearing|rip/, 'tear'], [/drone|hum\b/, 'drone'], [/implos|collapse/, 'implode'], [/snap|clap|click|zip/, 'snap'], [/hum/, 'hum'],
];
const EL_VOICE = { fire: 'crackle', frost: 'crystal', storm: 'zap', earth: 'stone', arcane: 'crystal', light: 'chime', life: 'chime', water: 'splash', time: 'tick', chaos: 'tear', shadow: 'drone', star: 'gliss', sun: 'chime' };
export function voicesOf(text, el) {
  const s = String(text || '').toLowerCase(), out = [];
  for (const [re, v] of WORDS) if (re.test(s) && !out.includes(v)) out.push(v);
  if (!out.length) out.push(EL_VOICE[el] || 'chime');
  return out.slice(0, 3);
}
// register the record's three cues; returns { cast, impact, end } names
const made = new Set();
export function registerCues(rec, el, loud = 1) {
  const id = rec.skill_id, sp = rec.sfx_spec || {}, h = hashOf(id), k0 = .85 + ((h & 255) / 255) * .35;
  const names = {};
  for (const [kind, text, v] of [['cast', sp.cast, .9], ['impact', sp.impact, 1.1], ['end', sp.end, .6]]) {
    const name = `wz_${id}_${kind}`, vs = voicesOf(text, el), kk = k0 * (kind === 'end' ? .95 : 1);
    if (!made.has(name)) {
      addSfx(name, { rv: el === 'light' || el === 'life' || el === 'sun' ? .7 : .45, gap: .05, grp: 'wz', f(A, t) { vs.forEach((w, i) => VOICE[w]?.(A, t + i * .025, kk * (1 + i * .03), v * loud * (i ? .7 : 1))); } });
      if (!SFX_NAMES.includes(name)) SFX_NAMES.push(name);
      made.add(name);
    }
    names[kind] = name; names[kind + 'Voices'] = vs;
  }
  return names;
}
// play a cue (the game's sfx volume rules; never throws)
export function play(name, o) { try { audio.sfxPlay(name, o); } catch { /* audio not started */ } }
export { VOICE };
