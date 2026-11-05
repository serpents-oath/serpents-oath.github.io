// SKILLS V2, package G (the rogue): every rogue skill's own three sound cues (cast, impact, end), as its sfx_spec names
// them, synthesized like every sound of the game (audio.js: WebAudio voices, no samples). The rogue's family (IDENTITY.md):
// steel whisper, cloth snap, hiss of venom, soft thud; shadow pops and gulps; silver chimes for the night; gold coins and
// wings for the Hand of Hermes. A cue is a few small voices (VOICE below) at their own pitch and time; each skill composes
// its own (CUES), so no two skills sound alike. Registered on audio.js with addSfx as 'sv2rog_<skill>_<cast|impact|end>'
// (registerRogueSounds), so the game's own sfx() plays them, louder like every skill (skills.js LOUD), and a page with the
// switch off never has them.
import { addSfx, SFX_NAMES } from '../../../audio.js';

const r = (a, b) => a + Math.random() * (b - a);
// ---- the voices: (A, t, p = pitch factor, v = level)
export const VOICE = {
  whisper(A, t, p = 1, v = .5) { A.nz(t, { type: 'bandpass', q: 3.2, fc: [[0, 2600 * p], [.09, 6200 * p], [.2, 3400 * p]], a: .02, d: .16, v }); A.metal(t + .03, 4100 * p, [1, 1.52], [.3, .14], [.09, .06], .025 * v); },
  snick(A, t, p = 1, v = .6) { A.nz(t, { type: 'highpass', f: 3800 * p, d: .025, v }); A.metal(t, 3000 * p * r(.97, 1.03), [1, 1.41, 2.2], [.5, .25, .1], [.07, .05, .03], .06 * v); A.tone(t, { fc: [[0, 260 * p], [.05, 120]], d: .05, v: .18 * v }); },
  swish(A, t, p = 1, v = .6, d = .14) { A.nz(t, { type: 'bandpass', q: 1.4, fc: [[0, 500 * p], [d * .5, 2200 * p], [d, 700 * p]], a: d * .3, d, v }); },
  cloth(A, t, p = 1, v = .5) { A.crinkle(t, .09, .5 * v, 1100 * p, 1.2, .004, .012); A.nz(t, { type: 'bandpass', q: 1, f: 900 * p, d: .05, v: .35 * v }); },
  stab(A, t, p = 1, v = .7) { A.tone(t, { fc: [[0, 170 * p], [.08, 60]], a: .002, d: .1, v: .55 * v }); A.nz(t, { type: 'bandpass', q: 1.2, f: 700 * p, d: .07, v: .5 * v }); A.nz(t + .01, { buf: 'pink', type: 'lowpass', f: 1300, d: .06, v: .3 * v }); },
  wet(A, t, p = 1, v = .6) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 1600 * p], [.12, 300]], a: .003, d: .13, v: .6 * v, am: [38, .5] }); A.tone(t, { fc: [[0, 140 * p], [.1, 70]], d: .1, v: .3 * v }); },
  hiss(A, t, p = 1, v = .4, d = .35) { A.nz(t, { type: 'highpass', fc: [[0, 3800 * p], [d, 6200 * p]], a: .03, h: d * .3, d, v, am: [24, .45] }); },
  breath(A, t, p = 1, v = .35, d = .3) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .8, fc: [[0, 700 * p], [d, 1100 * p]], a: d * .4, d, v }); },
  whoosh(A, t, p = 1, v = .7, d = .22) { A.nz(t, { type: 'bandpass', q: 1.1, fc: [[0, 350 * p], [d * .45, 1800 * p], [d, 500 * p]], a: d * .35, d, v }); A.nz(t + d * .3, { buf: 'pink', type: 'lowpass', f: 900 * p, d: d * .6, v: .25 * v }); },
  pop(A, t, p = 1, v = .5) { A.tone(t, { fc: [[0, 520 * p], [.07, 110 * p]], a: .002, d: .09, v: .45 * v }); A.nz(t, { type: 'bandpass', q: 2, f: 1400 * p, d: .04, v: .4 * v }); },
  gulp(A, t, p = 1, v = .5) { A.tone(t, { fc: [[0, 240 * p], [.18, 60 * p]], a: .02, d: .2, v: .45 * v }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 900], [.2, 160]], a: .02, d: .22, v: .5 * v }); },
  thud(A, t, p = 1, v = .6) { A.tone(t, { fc: [[0, 130 * p], [.14, 48]], a: .003, d: .16, v: .55 * v }); A.nz(t, { buf: 'pink', type: 'lowpass', f: 700 * p, d: .1, v: .4 * v }); },
  chime(A, t, p = 1, v = .3, d = .5) { A.metal(t, 1320 * p, [1, 2.01, 2.76, 4.07], [.5, .3, .2, .1], [d, d * .7, d * .5, d * .3], .1 * v); },
  coin(A, t, p = 1, v = .4) { A.metal(t, 2350 * p, [1, 1.34], [.5, .3], [.16, .12], .12 * v); A.metal(t + .06, 3150 * p, [1, 1.27], [.5, .25], [.2, .14], .1 * v); },
  glass(A, t, p = 1, v = .5) { for (let i = 0; i < 6; i++) A.nz(t + i * .018 + r(0, .01), { type: 'bandpass', f: r(2500, 6000) * p, q: 3, d: .05, v: .35 * v }); A.metal(t, 2800 * p, [1, 1.7, 2.9], [.4, .25, .15], [.3, .2, .12], .07 * v); },
  crack(A, t, p = 1, v = .5) { A.nz(t, { type: 'highpass', f: 1500 * p, d: .05, v: .7 * v }); A.crk(t + .01, .12, 120, .25 * v, 2600 * p); A.tone(t, { fc: [[0, 200 * p], [.1, 80]], d: .1, v: .3 * v }); },
  grind(A, t, p = 1, v = .5, d = .5) { A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 400 * p], [d, 800 * p]], a: .05, h: d * .4, d, v: .7 * v, am: [13, .5] }); A.crk(t, d, 40, .2 * v, 1400 * p, 'bandpass', 1); },
  bubble(A, t, p = 1, v = .3, n = 6) { for (let i = 0; i < n; i++) A.tone(t + i * r(.04, .09), { fc: [[0, 320 * p * r(.8, 1.3)], [.05, 760 * p * r(.8, 1.3)]], a: .004, d: .05, v: .2 * v }); },
  wind(A, t, p = 1, v = .4, d = .8) { A.nz(t, { buf: 'pink', type: 'lowpass', fc: [[0, 300 * p], [d * .5, 900 * p], [d, 400 * p]], a: d * .35, h: d * .2, d, v }); },
  hum(A, t, p = 1, v = .2, d = .8) { A.tone(t, { f: 110 * p, a: d * .3, h: d * .3, d, v, vib: [5, 14, .1] }); A.tone(t, { f: 165 * p, a: d * .3, h: d * .3, d, v: v * .5 }); },
  shimmer(A, t, p = 1, v = .25, n = 5) { for (let i = 0; i < n; i++) A.tone(t + i * .05, { f: 1046 * p * Math.pow(1.122, i), a: .003, d: .35, v: .05 * v * 2 }); A.nz(t, { type: 'highpass', f: 7000, a: .05, d: .3, v: .08 * v }); },
  click(A, t, p = 1, v = .4) { A.nz(t, { type: 'highpass', f: 4500 * p, d: .012, v }); A.tone(t, { f: 1800 * p, d: .02, v: .08 * v }); },
  sand(A, t, p = 1, v = .3, d = .6) { A.crinkle(t, d, .3 * v, 5200 * p, 2, .003, .01); },
  vine(A, t, p = 1, v = .5) { A.crinkle(t, .14, .6 * v, 1400 * p, 1.5, .004, .015); A.tone(t + .1, { fc: [[0, 220 * p], [.06, 90]], d: .07, v: .3 * v }); },
  wing(A, t, p = 1, v = .4, n = 3) { for (let i = 0; i < n; i++) A.nz(t + i * .07, { type: 'bandpass', q: 1.5, fc: [[0, 600 * p], [.05, 1600 * p]], a: .02, d: .06, v: .35 * v }); },
  choir(A, t, p = 1, v = .1, d = 1.2) { A.choir(t, [45, 52, 57].map((m) => m + Math.round(12 * Math.log2(p))), d * .35, d * .3, d * .5, v); },
  silence(A, t, p = 1, v = .2, d = .5) { A.nz(t, { buf: 'brown', type: 'lowpass', f: 160 * p, a: d * .5, d, v }); A.tone(t, { f: 55 * p, a: d * .5, d, v: .3 * v }); },
  pluck(A, t, p = 1, v = .3) { A.pl(t, Math.round(69 + 12 * Math.log2(p)), v, 'lyre'); },
  rattle(A, t, p = 1, v = .4, d = .35) { A.nz(t, { type: 'bandpass', q: 2.5, f: 4200 * p, a: .01, h: d * .6, d: d * .4, v, am: [34, .9, 'square'] }); },
  roar(A, t, p = 1, v = .5) { A.tone(t, { w: 'sawtooth', fc: [[0, 140 * p], [.2, 90 * p]], a: .02, d: .24, v: .25 * v, filt: ['lowpass', 900, 1], am: [30, .35] }); A.nz(t, { buf: 'pink', type: 'lowpass', f: 700, d: .2, v: .3 * v }); },
  bleat(A, t, p = 1, v = .4) { A.tone(t, { w: 'sawtooth', fc: [[0, 420 * p], [.18, 380 * p]], a: .01, d: .2, v: .14 * v, filt: ['bandpass', 1200, 2], am: [18, .6] }); },
  heartbeat(A, t, p = 1, v = .5) { A.tone(t, { fc: [[0, 70 * p], [.08, 45]], a: .005, d: .1, v: .5 * v }); A.tone(t + .16, { fc: [[0, 62 * p], [.08, 40]], a: .005, d: .1, v: .35 * v }); },
  flick(A, t, p = 1, v = .4) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1800 * p], [.04, 4200 * p]], d: .045, v }); },
  water(A, t, p = 1, v = .4) { A.tone(t, { fc: [[0, 900 * p], [.06, 1500 * p]], a: .002, d: .06, v: .14 * v }); A.nz(t + .02, { buf: 'pink', type: 'bandpass', q: 1.5, f: 1600 * p, d: .18, v: .25 * v }); },
};
const W = VOICE;
// ---- the cues of each skill (sfx_spec: cast | impact | end); time in seconds after the cue starts
export const CUES = {
  // ---------------- Thief
  rog1_bite: { cast: (A, t) => { W.whisper(A, t, 1.05, .55); }, impact: (A, t) => { W.snick(A, t, 1.1, .7); W.snick(A, t + .08, 1.24, .62); }, end: (A, t) => { W.hiss(A, t, 1, .32, .32); } },
  rog1_backstab: { cast: (A, t) => { W.cloth(A, t, .9, .6); }, impact: (A, t) => { W.stab(A, t, 1, .85); W.wet(A, t + .02, .9, .5); }, end: (A, t) => { W.breath(A, t, .8, .3, .32); } },
  rog1_lunge: { cast: (A, t) => { W.breath(A, t, 1.3, .3, .14); }, impact: (A, t) => { W.whoosh(A, t, 1.2, .6, .16); W.stab(A, t + .1, 1.15, .7); }, end: (A, t) => { W.swish(A, t, .6, .35, .2); W.cloth(A, t + .05, .7, .3); } },
  rog1_flurry: { cast: (A, t) => { W.snick(A, t, .8, .4); W.cloth(A, t + .03, 1.1, .3); }, impact: (A, t) => { for (let i = 0; i < 5; i++) W.stab(A, t + i * .07, 1.25 + i * .04, .42); W.stab(A, t + .4, .85, .9); }, end: (A, t) => { W.snick(A, t, 1.4, .3); } },
  rog1_venom: { cast: (A, t) => { W.pop(A, t, 1.8, .35); W.click(A, t + .02, 1, .3); }, impact: (A, t) => { W.glass(A, t, 1, .55); W.hiss(A, t + .03, .9, .4, .45); }, end: (A, t) => { W.bubble(A, t, 1, .45, 8); } },
  rog1_fog: { cast: (A, t) => { W.click(A, t, .7, .4); }, impact: (A, t) => { W.gulp(A, t, .7, .55); W.wind(A, t + .05, .6, .4, .7); }, end: (A, t) => { W.wind(A, t, .5, .35, 1.1); } },
  rog1_slip: { cast: (A, t) => { W.cloth(A, t, 1.2, .55); W.swish(A, t + .05, 1.3, .3, .1); }, impact: (A, t) => { W.whisper(A, t, .7, .25); }, end: (A, t) => { W.breath(A, t, 1.6, .22, .4); } },
  rog1_cutpurse: { cast: (A, t) => { W.coin(A, t, .9, .3); W.coin(A, t + .05, 1.05, .25); }, impact: (A, t) => { W.snick(A, t, 1.5, .6); W.cloth(A, t + .02, 1.3, .4); }, end: (A, t) => { W.coin(A, t, 1.2, .5); W.click(A, t + .12, 1.3, .2); } },
  rog1_mob: { cast: (A, t) => { W.thud(A, t, 1.1, .4); W.cloth(A, t, .8, .4); }, impact: (A, t) => { W.grind(A, t, 1.4, .35, .35); W.hiss(A, t + .05, .8, .4, .4); }, end: (A, t) => { W.swish(A, t, 1.1, .4, .14); } },
  // ---------------- Shadowrunner
  rog2_step: { cast: (A, t) => { W.gulp(A, t, 1, .6); }, impact: (A, t) => { W.pop(A, t, 1, .6); W.stab(A, t + .03, 1.2, .7); }, end: (A, t) => { W.breath(A, t, .6, .25, .4); } },
  rog2_brand: { cast: (A, t) => { W.hiss(A, t, 1.2, .35, .2); }, impact: (A, t) => { W.swish(A, t, 1.3, .5, .12); W.hiss(A, t + .02, .7, .45, .3); W.crack(A, t + .02, 1.6, .2); }, end: (A, t) => { W.vine(A, t, .8, .3); } },
  rog2_shuttle: { cast: (A, t) => { W.rattle(A, t, .8, .3, .25); }, impact: (A, t) => { for (let i = 0; i < 4; i++) W.chime(A, t + i * .09, 1.6 + i * .15, .35, .15); W.snick(A, t, 1.8, .4); }, end: (A, t) => { W.vine(A, t, 1.4, .25); W.whisper(A, t + .1, 1.3, .25); } },
  rog2_hamstring: { cast: (A, t) => { W.grind(A, t, 1.6, .25, .2); W.swish(A, t, .8, .4, .16); }, impact: (A, t) => { W.crack(A, t, .9, .45); W.wet(A, t + .02, 1.1, .45); }, end: (A, t) => { W.water(A, t, .6, .35); W.water(A, t + .14, .55, .25); } },
  rog2_rupture: { cast: (A, t) => { W.wet(A, t, .7, .45); W.heartbeat(A, t + .08, 1, .45); }, impact: (A, t) => { W.gulp(A, t, .55, .7); W.pop(A, t + .02, .5, .7); W.wet(A, t + .03, .6, .6); }, end: (A, t) => { for (let i = 0; i < 4; i++) W.water(A, t + i * .05, .7 + i * .1, .3); } },
  rog2_cuts: { cast: (A, t) => { W.whoosh(A, t, .8, .45, .3); }, impact: (A, t) => { for (let i = 0; i < 8; i++) W.whisper(A, t + i * .06, 1 + (i % 3) * .12, .32); }, end: (A, t) => { W.breath(A, t, .9, .35, .45); } },
  rog2_veil: { cast: (A, t) => { W.cloth(A, t, .7, .5); W.wind(A, t + .02, 1.2, .2, .4); }, impact: (A, t) => { W.silence(A, t, 1.2, .2, .4); }, end: (A, t) => { W.gulp(A, t, 1.3, .3); W.sand(A, t + .02, .7, .4, .3); } },
  rog2_coat: { cast: (A, t) => { W.chime(A, t, 1.9, .3, .3); W.flick(A, t + .04, .7, .3); }, impact: (A, t) => { W.water(A, t, 1.4, .35); }, end: (A, t) => { W.hiss(A, t, .7, .3, .5); } },
  rog2_ult: { cast: (A, t) => { W.coin(A, t, 1, .6); W.gulp(A, t + .12, .9, .5); }, impact: (A, t) => { for (let i = 0; i < 5; i++) { W.whoosh(A, t + i * .1, 1.3 + i * .05, .4, .08); W.snick(A, t + i * .1 + .04, 1.2, .5); W.coin(A, t + i * .1 + .05, 1 + i * .08, .3); } }, end: (A, t) => { W.shimmer(A, t, 1, .6, 7); W.coin(A, t, 1.4, .4); } },
  rog2_mob: { cast: (A, t) => { W.pop(A, t, 1.4, .45); }, impact: (A, t) => { W.pop(A, t, 1.2, .5); }, end: (A, t) => { W.cloth(A, t, 1.4, .3); } },
  // ---------------- Nyx Assassin
  rog3_seal: { cast: (A, t) => { W.thud(A, t, 1.6, .3); W.chime(A, t + .02, .9, .2, .3); }, impact: (A, t) => { W.hum(A, t, 1.6, .16, .7); }, end: (A, t) => { W.glass(A, t, .8, .5); W.chime(A, t, .7, .35, .6); } },
  rog3_chimera: { cast: (A, t) => { W.roar(A, t, 1, .5); W.bleat(A, t + .12, 1, .5); W.hiss(A, t + .22, 1, .35, .2); }, impact: (A, t) => { W.stab(A, t, 1.1, .6); W.stab(A, t + .12, 1.25, .6); W.stab(A, t + .24, 1, .7); }, end: (A, t) => { A.crk(t, .35, 50, .2, 2600); } },
  rog3_ambush: { cast: (A, t) => { W.silence(A, t, 1, .25, .3); }, impact: (A, t) => { W.stab(A, t, .8, .85); W.stab(A, t + .05, .7, .75); W.thud(A, t + .03, .8, .5); }, end: (A, t) => { W.wing(A, t, .8, .45, 4); } },
  rog3_rake: { cast: (A, t) => { W.whoosh(A, t, 1.3, .5, .18); }, impact: (A, t) => { for (let i = 0; i < 3; i++) W.chime(A, t + i * .1, 1.5 + i * .2, .45, .3); }, end: (A, t) => { W.thud(A, t, .8, .7); } },
  rog3_verdict: { cast: (A, t) => { W.breath(A, t, .6, .3, .5); }, impact: (A, t) => { W.whoosh(A, t, 1.6, .5, .1); W.stab(A, t + .05, 1.3, .8); W.chime(A, t + .05, 2.2, .3, .3); }, end: (A, t) => { W.silence(A, t, .8, .2, .6); } },
  rog3_hydra: { cast: (A, t) => { W.hiss(A, t, 1.1, .45, .25); }, impact: (A, t) => { for (let i = 0; i < 9; i++) W.snick(A, t + i * .055, .9 + (i % 4) * .1, .38); }, end: (A, t) => { W.hiss(A, t, .8, .3, .6); } },
  rog3_snare: { cast: (A, t) => { W.grind(A, t, 1.8, .2, .25); }, impact: (A, t) => { W.vine(A, t, 1, .7); W.vine(A, t + .07, 1.2, .5); }, end: (A, t) => { W.sand(A, t, .5, .3, .5); } },
  rog3_cloak: { cast: (A, t) => { W.cloth(A, t, .6, .7); W.whoosh(A, t, .6, .35, .3); }, impact: (A, t) => { W.wind(A, t, .8, .35, .9); W.chime(A, t + .1, 1.2, .15, .6); }, end: (A, t) => { W.breath(A, t, 1.2, .25, .4); } },
  rog3_ult: { cast: (A, t) => { W.silence(A, t, .8, .35, .9); W.hum(A, t, .7, .2, 1.2); }, impact: (A, t) => { for (let i = 0; i < 6; i++) W.chime(A, t + i * .12, 1.3 + (i % 3) * .3, .3, .6); W.swish(A, t, 1.4, .45, .2); }, end: (A, t) => { [84, 88, 86].forEach((m, i) => A.tone(t + i * .09, { f: 440 * 2 ** ((m - 69) / 12), a: .005, d: .12, v: .05, vib: [12, 40, 0] })); } },
  rog3_mob: { cast: (A, t) => { W.whoosh(A, t, .7, .5, .3); W.hum(A, t, 2, .1, .3); }, impact: (A, t) => { W.chime(A, t, 2.4, .12, .2); }, end: (A, t) => { W.thud(A, t, 1, .5); } },
  // ---------------- Shade of Erebus
  rog4_strike: { cast: (A, t) => { W.swish(A, t, 1.1, .5, .12); W.swish(A, t + .06, 1.3, .45, .12); }, impact: (A, t) => { W.snick(A, t, 1, .6); W.snick(A, t + .06, .9, .55); }, end: (A, t) => { W.whisper(A, t, .6, .3); W.breath(A, t + .05, .5, .2, .5); } },
  rog4_wraith: { cast: (A, t) => { W.whoosh(A, t, .9, .6, .2); }, impact: (A, t) => { W.stab(A, t, 1.2, .6); W.whisper(A, t, .8, .4); }, end: (A, t) => { W.cloth(A, t, 1, .4); } },
  rog4_triple: { cast: (A, t) => { W.pop(A, t, 1.3, .45); W.stab(A, t + .03, 1.3, .45); }, impact: (A, t) => { W.pop(A, t, 1.1, .5); W.stab(A, t + .03, 1.2, .5); W.pop(A, t + .2, .8, .7); W.stab(A, t + .23, .95, .75); }, end: (A, t) => { W.breath(A, t, .9, .3, .35); } },
  rog4_basilisk: { cast: (A, t) => { W.rattle(A, t, 1, .45, .45); }, impact: (A, t) => { W.grind(A, t, .8, .6, .7); }, end: (A, t) => { W.crack(A, t, .7, .6); } },
  rog4_sever: { cast: (A, t) => { W.choir(A, t, 1.4, .05, .7); W.breath(A, t, 1.4, .3, .6); }, impact: (A, t) => { W.stab(A, t, .7, .8); W.stab(A, t + .02, 1.1, .5); W.whisper(A, t + .03, .5, .5); }, end: (A, t) => { W.silence(A, t, 1, .25, .6); } },
  rog4_garden: { cast: (A, t) => { W.sand(A, t, .9, .4, .3); }, impact: (A, t) => { W.vine(A, t, .8, .5); A.crk(t + .05, .3, 80, .2, 2000); }, end: (A, t) => { for (let i = 0; i < 4; i++) W.breath(A, t + i * .15, 1.5, .15, .12); } },
  rog4_double: { cast: (A, t) => { W.chime(A, t, 2, .4, .7); }, impact: (A, t) => { W.crack(A, t, 1.8, .35); W.chime(A, t, 1.6, .25, .3); }, end: (A, t) => { W.glass(A, t, 1.1, .7); } },
  rog4_smoke: { cast: (A, t) => { for (let i = 0; i < 3; i++) W.click(A, t + i * .04, .6 + i * .1, .35); }, impact: (A, t) => { W.whoosh(A, t, .5, .7, .35); W.gulp(A, t, .6, .4); }, end: (A, t) => { W.hiss(A, t, .5, .3, .9); } },
  rog4_ult: { cast: (A, t) => { W.choir(A, t, .7, .12, 1.6); W.silence(A, t, .7, .3, 1); }, impact: (A, t) => { for (let i = 0; i < 4; i++) W.whisper(A, t + i * .1, .5 + i * .08, .45); W.gulp(A, t, .5, .5); }, end: (A, t) => { W.breath(A, t, .45, .4, 1); } },
  rog4_mob: { cast: (A, t) => { W.flick(A, t, 1, .5); }, impact: (A, t) => { W.pop(A, t, 1.3, .45); W.pop(A, t + .07, .9, .45); }, end: (A, t) => { W.cloth(A, t, .9, .2); } },
  // ---------------- Hand of Hermes
  rog5_caduceus: { cast: (A, t) => { W.hiss(A, t, 1.3, .3, .2); W.hiss(A, t + .05, 1.6, .25, .2); }, impact: (A, t) => { W.snick(A, t, 1.3, .6); W.snick(A, t + .05, 1.5, .55); }, end: (A, t) => { W.chime(A, t, 1.5, .35, .5); W.pluck(A, t + .05, 1.5, .15); } },
  rog5_coup: { cast: (A, t) => { W.cloth(A, t, 1.3, .4); W.swish(A, t + .08, 1.6, .3, .18); }, impact: (A, t) => { W.stab(A, t, 1.2, .8); W.chime(A, t + .02, 1.9, .5, .7); }, end: (A, t) => { W.click(A, t, .8, .6); W.click(A, t + .05, 1.1, .4); } },
  rog5_lethe: { cast: (A, t) => { W.flick(A, t, 1.3, .45); }, impact: (A, t) => { W.click(A, t, 1.8, .3); W.water(A, t + .02, 1.1, .6); }, end: (A, t) => { W.water(A, t, .8, .3); } },
  rog5_barrage: { cast: (A, t) => { W.cloth(A, t, 1.5, .5); W.flick(A, t + .02, .9, .4); }, impact: (A, t) => { for (let i = 0; i < 6; i++) { A.nz(t + i * .08, { type: 'bandpass', q: 6, fc: [[0, 1800 + i * 120], [.1, 900]], d: .1, v: .18 }); W.stab(A, t + i * .08 + .08, 1.4, .35); } }, end: (A, t) => { W.wing(A, t, 1.2, .3, 4); } },
  rog5_theft: { cast: (A, t) => { for (let i = 0; i < 3; i++) W.flick(A, t + i * .1, 1.1 + i * .1, .4); }, impact: (A, t) => { for (let i = 0; i < 3; i++) { W.snick(A, t + i * .11, 1.1, .5); W.chime(A, t + i * .11 + .02, 1.6 + i * .25, .25, .4); } }, end: (A, t) => { W.coin(A, t, .8, .5); W.cloth(A, t + .05, 1, .3); } },
  rog5_storm: { cast: (A, t) => { W.whoosh(A, t, 1.2, .4, .18); W.coin(A, t, 1.5, .2); }, impact: (A, t) => { for (let i = 0; i < 6; i++) W.swish(A, t + i * .08, 1.1 + (i % 2) * .3, .3, .1); W.snick(A, t + .15, 1.3, .45); }, end: (A, t) => { W.snick(A, t, 1, .4); W.click(A, t + .04, 1.2, .3); } },
  rog5_dilation: { cast: (A, t) => { W.click(A, t, .7, .4); W.sand(A, t + .02, 1, .25, .25); }, impact: (A, t) => { W.hum(A, t, .9, .2, 1.1); A.tone(t, { fc: [[0, 660], [1, 330]], a: .1, d: 1, v: .04, vib: [3, 30, .1] }); }, end: (A, t) => { W.sand(A, t, .8, .45, .7); } },
  rog5_hermes: { cast: (A, t) => { W.wing(A, t, 1, .5, 4); }, impact: (A, t) => { W.whoosh(A, t, 1.5, .5, .3); W.shimmer(A, t + .05, 1.2, .5, 5); }, end: (A, t) => { W.wing(A, t, .8, .3, 2); } },
  rog5_ult: { cast: (A, t) => { W.silence(A, t, 1.3, .4, .7); A.nz(t, { type: 'highpass', fc: [[0, 2000], [.6, 9000]], a: .3, d: .5, v: .15 }); }, impact: (A, t) => { for (let i = 0; i < 3; i++) { A.nz(t + i * .3, { buf: 'pink', type: 'lowpass', f: 600, d: .1, v: .5 }); W.thud(A, t + i * .3, .7, .45); } }, end: (A, t) => { W.glass(A, t, .7, .9); W.gulp(A, t, .5, .5); } },
  rog5_mob: { cast: (A, t) => { W.click(A, t, 1.2, .6); W.chime(A, t + .02, 1.4, .25, .4); }, impact: (A, t) => { W.chime(A, t, 2, .35, .3); W.pop(A, t, 1.5, .3); }, end: (A, t) => { W.chime(A, t, 1.5, .35, .5); W.chime(A, t + .06, 1.12, .3, .5); } },
};
// a recast's own cue (Shadow Hop's second hop, Courier's Recall's return, the veil's ash on a blow)
export const EXTRA = {
  rog2_mob_again: (A, t) => { W.pop(A, t, 1.7, .5); W.swish(A, t, 1.6, .3, .1); },
  rog5_mob_back: (A, t) => { W.chime(A, t, 1.12, .4, .6); W.chime(A, t + .05, 1.5, .35, .6); W.whoosh(A, t, 1.3, .35, .15); },
  rog2_veil_reveal: (A, t) => { W.gulp(A, t, 1.3, .3); W.sand(A, t + .02, .7, .4, .3); W.stab(A, t, 1, .3); },
  rog4_shade_echo: (A, t) => { W.whisper(A, t, .6, .45); W.snick(A, t + .02, .7, .4); },
  rog3_seal_fill: (A, t) => { W.chime(A, t, 2.4, .12, .2); },
  rog3_snare_set: (A, t) => { W.thud(A, t, 1.8, .3); },
  rog4_double_crack: (A, t) => { W.crack(A, t, 2, .25); },
  rog4_ult_echo: (A, t) => { W.whisper(A, t, .45, .3); },
  rog_venom_stack: (A, t) => { W.water(A, t, 1.6, .25); },
};
export const cueName = (id, k) => `sv2rog_${id}_${k}`;
let done = false;
export function registerRogueSounds() {
  if (done) return; done = true;
  const reg = (n, f, o = {}) => { addSfx(n, { rv: o.rv ?? .25, gap: o.gap ?? .03, f(A, t) { f(A, t); } }); if (!SFX_NAMES.includes(n)) SFX_NAMES.push(n); };
  for (const [id, set] of Object.entries(CUES)) for (const k of ['cast', 'impact', 'end']) if (set[k]) reg(cueName(id, k), set[k], { rv: id.endsWith('ult') ? .45 : .25 });
  for (const [k, f] of Object.entries(EXTRA)) reg('sv2rog_' + k, f, { gap: .02 });
}
