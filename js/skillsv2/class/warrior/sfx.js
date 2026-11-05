// SKILLS V2, package W: the warrior's sound cues. Each of the warrior's records names three sounds in its sfx_spec (cast |
// impact | end, in words: "leather creak | bronze thunk | grit settling"). This file turns those words into the game's own
// synthesis (audio.js: filtered noise, tones, struck metal partials, crackle, the drum kit), so every skill gets three cues of
// its own, registered once as audio sfx (addSfx: 'sv2w.<skill>.<part>'), in the class's sound family (IDENTITY.md: bronze
// clang, leather creak, stone crack, low drum). The cue is the record's words read in order: "a + b" plays b on the heels of
// a, "three ..." repeats, "rising" climbs; the job's tier lowers the pitch (heavier from job to job) and the skill's own
// hash gives each its own voice, so no two of the 49 share a cue.
import { addSfx } from '../../../audio.js';
import { sfx } from '../../../skills.js';

const rnd = (a, b) => a + Math.random() * (b - a);
// ---- the atoms: (A engine, t start, v volume, k pitch) -> nodes. Each is a short, mixed sound of the warrior's world
const AT = {
  creak(A, t, v, k) { A.crinkle(t, .22, .3 * v, 900 * k, 1.4); A.nz(t, { buf: 'pink', type: 'bandpass', f: 500 * k, q: 2, a: .04, d: .16, v: .12 * v }); },
  thunk(A, t, v, k) { A.metal(t, 330 * k, [1, 2.36, 3.9], [.6, .35, .2], [.16, .1, .07], .3 * v); A.tone(t, { fc: [[0, 150 * k], [.12, 60]], a: .002, d: .14, v: .5 * v }); A.nz(t, { type: 'lowpass', f: 1400, d: .04, v: .4 * v }); },
  clang(A, t, v, k) { A.metal(t, 760 * k, [1, 1.6, 2.61, 3.62, 4.4], [.5, .4, .35, .25, .15], [.7, .55, .4, .3, .2], .22 * v); A.nz(t, { type: 'highpass', f: 3800, d: .04, v: .3 * v }); A.tone(t, { fc: [[0, 180 * k], [.1, 70]], a: .002, d: .12, v: .35 * v }); },
  ring(A, t, v, k) { A.metal(t, 1180 * k, [1, 2.02, 3.1], [.5, .25, .15], [1.1, .7, .45], .1 * v); },
  grit(A, t, v, k) { A.crk(t, .45, [70, 15], .16 * v, 2000 * k, 'bandpass', 1.2); A.nz(t, { buf: 'brown', type: 'lowpass', f: 700, a: .02, d: .35, v: .25 * v }); },
  whoosh(A, t, v, k) { A.nz(t, { type: 'bandpass', q: 1.3, fc: [[0, 380 * k], [.12, 1800 * k], [.3, 420 * k]], a: .09, d: .22, v: .85 * v }); A.nz(t, { buf: 'pink', type: 'lowpass', f: 450, a: .1, d: .2, v: .3 * v }); },
  flame(A, t, v, k) { A.nz(t, { buf: 'pink', type: 'bandpass', q: .7, fc: [[0, 500 * k], [.25, 1500 * k]], a: .06, d: .38, v: .5 * v }); A.crk(t + .05, .35, 60, .12 * v, 3000); },
  crackle(A, t, v, k) { A.crk(t, .4, [120, 30], .22 * v, 2600 * k); A.nz(t, { type: 'highpass', f: 2200, d: .06, v: .25 * v }); },
  hiss(A, t, v, k) { A.nz(t, { type: 'highpass', fc: [[0, 3200 * k], [.4, 5200 * k]], a: .03, d: .4, v: .22 * v }); },
  grunt(A, t, v, k) { A.tone(t, { w: 'sawtooth', fc: [[0, 150 * k], [.14, 105 * k]], a: .01, d: .16, v: .22 * v, filt: ['bandpass', 650 * k, 2.2] }); A.nz(t, { type: 'bandpass', f: 520 * k, q: 1.6, a: .01, d: .12, v: .2 * v }); },
  shout(A, t, v, k) { for (const [m, d] of [[1, 0], [1.5, 6]]) A.tone(t, { w: 'sawtooth', fc: [[0, 175 * k * m], [.1, 205 * k * m], [.5, 150 * k * m]], a: .03, h: .2, d: .3, v: .12 * v, filt: ['bandpass', 760 * k, 1.6], vib: [6, 12 + d, .1] }); A.nz(t, { type: 'bandpass', f: 1100 * k, q: 1, a: .03, h: .15, d: .25, v: .14 * v }); },
  roar(A, t, v, k) { A.tone(t, { w: 'sawtooth', fc: [[0, 105 * k], [.25, 128 * k], [.9, 72 * k]], a: .06, h: .3, d: .55, v: .32 * v, filt: ['lowpass', 900 * k, 1.2], am: [28, .35] }); A.nz(t, { buf: 'pink', type: 'bandpass', f: 600 * k, q: .8, a: .08, h: .25, d: .5, v: .35 * v }); },
  growl(A, t, v, k) { A.tone(t, { w: 'sawtooth', fc: [[0, 68 * k], [.6, 58 * k]], a: .1, h: .25, d: .45, v: .3 * v, filt: ['lowpass', 520, 1.4], am: [24, .5] }); },
  thud(A, t, v, k) { A.tone(t, { fc: [[0, 95 * k], [.22, 38]], a: .002, d: .26, v: .7 * v }); A.nz(t, { buf: 'brown', type: 'lowpass', f: 420, d: .14, v: .55 * v }); },
  boom(A, t, v, k) { A.nz(t, { type: 'highpass', f: 900, d: .06, v: .55 * v }); A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 1600 * k], [.7, 90]], a: .004, d: .7, v: .9 * v }); A.tone(t, { fc: [[0, 72 * k], [.8, 28]], a: .003, d: .85, v: .6 * v }); A.crk(t + .04, .5, [60, 10], .2 * v, 2000); },
  crack(A, t, v, k) { A.nz(t, { type: 'highpass', f: 1500 * k, d: .05, v: .6 * v }); A.crk(t, .3, [220, 40], .32 * v, 2400 * k); A.tone(t, { fc: [[0, 130 * k], [.3, 42]], d: .3, v: .4 * v }); },
  rumble(A, t, v, k) { const r = A.nz(t, { buf: 'brown', type: 'lowpass', fc: [[0, 300 * k], [1.3, 50]], a: .15, d: 1.1, v: .9 * v }); A.wobble(r.g2, t, 1.2, .14, .12); A.tone(t, { fc: [[0, 52 * k], [1.2, 30]], a: .15, d: 1, v: .3 * v }); },
  gravel(A, t, v, k) { A.crk(t, .35, [160, 40], .24 * v, 1700 * k, 'bandpass', 1); A.nz(t, { buf: 'brown', type: 'bandpass', f: 380 * k, q: .8, a: .02, d: .3, v: .35 * v }); },
  drum(A, t, v, k) { A.dr(t, 'k', .75 * v); A.dr(t + .004, 't', .4 * v); A.tone(t, { fc: [[0, 80 * k], [.3, 44]], a: .003, d: .32, v: .4 * v }); },
  horn(A, t, v, k) { for (const m of [1, 1.5]) A.tone(t, { w: 'sawtooth', fc: [[0, 196 * k * m * .97], [.12, 196 * k * m]], a: .08, h: .45, d: .45, v: .07 * v, filt: ['lowpass', 1300 * k, 1.1], vib: [5, 9, .3] }); A.nz(t, { type: 'bandpass', f: 800 * k, q: 3, a: .08, h: .4, d: .3, v: .05 * v }); },
  choir(A, t, v, k) { for (const f of [220, 277.2, 329.6, 440]) A.tone(t + rnd(0, .05), { w: 'triangle', f: f * k, a: .25, h: .5, d: .8, v: .05 * v, vib: [5.5, 10, .3] }); },
  chime(A, t, v, k) { A.metal(t, 1760 * k, [1, 2.76, 5.4], [.5, .3, .2], [.9, .6, .35], .12 * v); },
  gong(A, t, v, k) { A.metal(t, 170 * k, [1, 1.48, 2.11, 2.93, 3.7], [.6, .45, .35, .25, .15], [2.6, 2, 1.6, 1.1, .8], .3 * v); A.nz(t, { buf: 'pink', type: 'lowpass', f: 900, a: .002, d: .3, v: .25 * v }); },
  chain(A, t, v, k) { for (let i = 0; i < 6; i++) A.metal(t + i * rnd(.03, .06), rnd(2000, 2800) * k, [1, 1.52], [.5, .25], [.07, .05], .08 * v); A.nz(t, { type: 'bandpass', f: 3000, q: 1, a: .02, d: .25, v: .07 * v }); },
  heart(A, t, v, k) { for (const w of [0, .17]) A.tone(t + w, { fc: [[0, 62 * k], [.12, 40]], a: .004, d: .16, v: (w ? .45 : .6) * v, filt: ['lowpass', 220, .7] }); },
  hum(A, t, v, k) { A.tone(t, { f: 110 * k, a: .2, h: .3, d: .5, v: .12 * v, am: [7, .3] }); A.tone(t, { f: 220 * k, a: .2, h: .3, d: .4, v: .05 * v }); },
  whistle(A, t, v, k) { A.tone(t, { fc: [[0, 700 * k], [.3, 1900 * k]], a: .04, d: .3, v: .06 * v }); A.nz(t, { type: 'bandpass', q: 6, fc: [[0, 900 * k], [.3, 2600 * k]], a: .05, d: .28, v: .1 * v }); },
  skid(A, t, v, k) { A.nz(t, { type: 'bandpass', q: .8, fc: [[0, 1100 * k], [.35, 500]], a: .01, d: .32, v: .35 * v }); A.crk(t, .3, 90, .12 * v, 1500, 'bandpass'); },
  snap(A, t, v, k) { A.nz(t, { type: 'highpass', f: 2600 * k, d: .02, v: .55 * v }); A.tone(t, { fc: [[0, 420 * k], [.04, 200]], a: .001, d: .05, v: .3 * v }); },
  drip(A, t, v, k) { for (const w of [0, .14]) A.tone(t + w, { fc: [[0, 1100 * k], [.06, 420 * k]], a: .002, d: .07, v: .1 * v }); },
  tick(A, t, v, k) { for (const w of [0, .22]) A.metal(t + w, 3100 * k, [1, 1.9], [.5, .2], [.05, .03], .08 * v); },
  snort(A, t, v, k) { for (const w of [0, .16]) A.nz(t + w, { type: 'bandpass', f: 650 * k, q: 1.4, a: .02, d: .16, v: .4 * v }); },
  wood(A, t, v, k) { A.crinkle(t, .45, .2 * v, 420 * k, 3); A.tone(t, { w: 'sawtooth', fc: [[0, 160 * k], [.45, 120 * k]], a: .05, d: .4, v: .05 * v, filt: ['bandpass', 500, 4] }); },
  shatter(A, t, v, k) { for (let i = 0; i < 5; i++) A.nz(t + i * .025, { type: 'bandpass', f: rnd(1500, 4200) * k, q: 1.5, d: .05, v: .35 * v }); A.crk(t + .05, .3, 50, .2 * v, 2600); A.metal(t, 2600 * k, [1, 1.7], [.3, .2], [.2, .15], .06 * v); },
  breath(A, t, v, k) { A.nz(t, { type: 'bandpass', q: .6, fc: [[0, 900 * k], [.35, 1500 * k]], a: .2, d: .25, v: .16 * v }); },
  clap(A, t, v, k) { A.nz(t, { type: 'bandpass', f: 1400 * k, q: 1, d: .05, v: .7 * v }); A.tone(t, { fc: [[0, 230 * k], [.06, 120]], a: .001, d: .07, v: .35 * v }); },
  stab(A, t, v, k) { A.nz(t, { type: 'bandpass', q: 3, fc: [[0, 1400 * k], [.06, 3400 * k]], a: .005, d: .07, v: .6 * v }); A.metal(t + .02, 2800 * k, [1, 1.47], [.5, .3], [.12, .08], .07 * v); },
  cloth(A, t, v, k) { A.nz(t, { type: 'bandpass', f: 2100 * k, q: 1.4, a: .004, d: .06, v: .5 * v }); A.crinkle(t + .02, .2, .2 * v, 1600 * k, 1); },
  wind(A, t, v, k) { const r = A.nz(t, { buf: 'pink', type: 'bandpass', q: 1.2, fc: [[0, 450 * k], [.6, 900 * k], [1.1, 500 * k]], a: .25, d: .8, v: .3 * v }); A.wobble(r.g2, t, 1, .12, .1); },
  anvil(A, t, v, k) { for (const [f, d] of [[440, 1.6], [554, 1.4], [660, 1.2]]) A.metal(t, f * k, [1, 2.4, 3.9], [.5, .25, .12], [d, d * .6, d * .4], .12 * v); A.tone(t, { fc: [[0, 110 * k], [.3, 55]], a: .002, d: .3, v: .4 * v }); },
  key(A, t, v, k) { A.metal(t, 1900 * k, [1, 2.2], [.5, .2], [.05, .03], .12 * v); A.metal(t + .12, 1500 * k, [1, 2.2], [.5, .2], [.07, .04], .14 * v); A.tone(t + .18, { fc: [[0, 160 * k], [.1, 70]], a: .002, d: .12, v: .4 * v }); },
  step(A, t, v, k) { for (let i = 0; i < 3; i++) { A.tone(t + i * .14, { fc: [[0, 80 * k], [.1, 40]], a: .002, d: .12, v: .45 * v }); A.nz(t + i * .14, { buf: 'brown', type: 'lowpass', f: 380, d: .08, v: .35 * v }); } },
  shard(A, t, v, k) { for (let i = 0; i < 4; i++) A.metal(t + i * rnd(.04, .09), rnd(2400, 3600) * k, [1, 2.3], [.4, .2], [.08, .05], .05 * v); },
  pulse(A, t, v, k) { A.tone(t, { fc: [[0, 90 * k], [.5, 50]], a: .02, d: .5, v: .25 * v, am: [4, .5] }); },
  owl(A, t, v, k) { for (const w of [0, .3]) A.tone(t + w, { fc: [[0, 420 * k], [.08, 470 * k], [.25, 380 * k]], a: .03, d: .25, v: .09 * v, vib: [4, 15, .05] }); },
  bite(A, t, v, k) { A.nz(t, { type: 'bandpass', f: 1800 * k, q: 2, d: .04, v: .5 * v }); A.tone(t, { fc: [[0, 260 * k], [.05, 140]], a: .001, d: .06, v: .3 * v }); },
  slide(A, t, v, k) { A.nz(t, { buf: 'brown', type: 'bandpass', q: .9, fc: [[0, 260 * k], [.7, 160 * k]], a: .08, d: .6, v: .45 * v }); A.crk(t, .6, 40, .1 * v, 1200, 'bandpass'); },
};
export const ATOMS = Object.keys(AT);
// the words of a cue -> atoms (first match in a part wins its main sound; a second word may add one)
const WORDS = [
  [/anvil/, 'anvil'], [/gong/, 'gong'], [/choir|chant/, 'choir'], [/horn/, 'horn'], [/owl/, 'owl'], [/key turn/, 'key'], [/chain/, 'chain'],
  [/heart/, 'heart'], [/pulse/, 'pulse'], [/hum/, 'hum'], [/whistl/, 'whistle'], [/growl|lion/, 'growl'], [/snort/, 'snort'], [/roar/, 'roar'],
  [/shout|cry|command/, 'shout'], [/grunt|strain|groan|heave/, 'grunt'], [/inhale|breath/, 'breath'], [/creak|leather|ratchet/, 'creak'],
  [/wood/, 'wood'], [/clang|parry/, 'clang'], [/ring|chime|shimmer|toll/, 'chime'], [/thunk|clank|lock|knock|gavel/, 'thunk'],
  [/stab|cut|slash|chop|swish|tear/, 'stab'], [/whoosh|whir|whirl|rush|spinning|wave/, 'whoosh'], [/flame|ember|fire/, 'flame'],
  [/crackl|sparks/, 'crackle'], [/massive|colossal/, 'boom'], [/slab/, 'slide'], [/hiss/, 'hiss'], [/crack|boom|thunder/, 'boom'], [/crash|slam|impact|thud|stamp|beat|plant|clap/, 'thud'],
  [/rumble/, 'rumble'], [/gravel|pebble|rocks|stones|debris|slabs|patter|grind|grit/, 'gravel'], [/drum/, 'drum'], [/shard|shatter|panel/, 'shatter'],
  [/skid|scrape|slide/, 'skid'], [/snap|flap|cloth/, 'cloth'], [/drip/, 'drip'], [/tick/, 'tick'], [/wind/, 'wind'], [/step|stride|run|pounding|stampede/, 'step'],
  [/bite/, 'bite'], [/dust|settl|fade|out|tail|dying/, 'grit'], [/throw|leap|dive|kick/, 'whoosh'], [/pulled|rattle/, 'chain'],
];
const NUM = { two: 2, three: 3, twelve: 6 };
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// a cue's plan: [[atom, at, pitch, vol] ...] from its words
export function planOf(text, part) {
  const s = String(text || '').toLowerCase().replace(/\(.*?\)/g, ''), plan = [];
  if (!s.trim() || s.trim() === 'none') return plan;
  const parts = s.split(/\s*\+\s*|\s*,\s*|\s+and\s+|\s+with\s+|\s+or\s+/).filter(Boolean);
  let at = 0;
  for (const p of parts) {
    const n = Object.entries(NUM).find(([w]) => p.includes(w))?.[1] || 1, rising = /rising|builds/.test(p);
    const hits = WORDS.filter(([re]) => re.test(p)).map(([, a]) => a), atoms = [...new Set(hits)].slice(0, 2);
    if (!atoms.length) atoms.push(part === 'impact' ? 'thud' : part === 'end' ? 'grit' : 'whoosh');
    for (let i = 0; i < n; i++) atoms.forEach((a, j) => plan.push([a, at + i * (n > 3 ? .16 : .13) + j * .03, rising ? 1 + i * .08 : 1, j ? .7 : 1]));
    at += (n > 1 ? n * .13 : 0) + (part === 'cast' ? .07 : .05);
  }
  return plan;
}
// the warrior's cue names for a record
export const cueName = (id, part) => `sv2w.${id}.${part}`;
const TIER_PITCH = { 1: 1, 2: .95, 3: .9, 4: .86, 5: .82 };
export const CUES = new Map(); // name -> plan (tests read it)
export function registerCues(rec) {
  const sp = rec.sfx_spec || {}, h = hashOf(rec.skill_id), base = (TIER_PITCH[rec.job_tier] || 1) * (1 + (((h & 255) / 255) - .5) * .12), ult = rec.slot === 'ult';
  const out = {};
  for (const part of ['cast', 'impact', 'end']) {
    const plan = planOf(sp[part], part), name = cueName(rec.skill_id, part);
    if (!plan.length) { out[part] = null; continue; }
    const vol = (part === 'impact' ? 1 : .8) * (ult ? 1.15 : 1), rv = .18 + (ult ? .25 : 0) + (part === 'end' ? .1 : 0);
    addSfx(name, { rv, gap: .04, loud: part === 'impact', f(A, t) { for (const [a, dt, kk, vv] of plan) { try { AT[a](A, t + dt, vv * vol, base * kk); } catch { /* one atom never breaks a cue */ } } } });
    CUES.set(name, { plan, k: +base.toFixed(4) }); out[part] = name;
  }
  return out;
}
// what the pack plays (and what the tests read: every cue each cast asked for)
export const PLAYED = [];
export function play(name, id, part) { if (!name) return null; PLAYED.push({ id, part, name }); if (PLAYED.length > 400) PLAYED.splice(0, 200); return sfx(name); }
