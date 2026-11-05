// BETA ONLINE: PARTY DUNGEONS, a boss's script as pure functions (boss.js plays it in the page; tests/dungeons_rules.mjs checks it
// in node: the phases, the telegraph timings, the soft enrage, a fight's schedule). No DOM, no three.js.
//   phaseOf(B, frac)          the phase at this fraction of its hit points (every page works it out from the shared HP: a copy
//                             shows the same phase as its runner without a message for it)
//   softMul(B, s)             its blows' multiplier after s seconds of fight (the soft enrage: solo stays possible, only harder)
//   pickPart(B, ph, next, t, ctx, rnd)  the next fight part (weighted, off cooldown, its condition met), or null
//   gapOf(B, ph, rnd)         the recovery gap before the next one
//   lint(B)                   what breaks the rules: a dangerous part with a wind-up under MIN_WIND, a phase with no part, ...
//   schedule(B, o)            a fight played on paper: [{t, part, wind, phase}] (the tests time it)
import { MIN_WIND } from './data.js';

export const DANGER = new Set(['bite', 'burrow', 'roots', 'ring', 'charge', // the kinds that hurt (roar only calls adds)
  'thrust', 'sweep', 'quake', 'gaze', 'flood', 'wave', 'pull', 'hand', 'meteor', 'beam', 'well', 'shatter']); // (dungeons 4-5: deepboss.js)
// a part that hurts: one of dungeon 1's kinds, or any later kind with a blow (mul): the lint holds it to the same rules
export const isDanger = (A) => DANGER.has(A?.kind) || A?.mul > 0;

export function phaseOf(B, frac) {
  let k = 0;
  for (let i = 0; i < B.phases.length; i++) if (frac <= B.phases[i].at + 1e-9) k = i;
  return k;
}
export function softMul(B, s) {
  const S = B.soft; if (!S || !(s > S.from)) return 1;
  return 1 + Math.min(S.max, ((s - S.from) / 60) * S.rate);
}
export function pickPart(B, ph, next, t, ctx = {}, rnd = Math.random) {
  const P = B.phases[ph] || B.phases[0];
  const cand = P.parts.filter((k) => {
    const A = B.parts[k]; if (!A || !(A.w > 0) || (next[k] || 0) > t) return false;
    if (A.when === 'crowd' && !(ctx.crowd >= 3)) return false;
    if (A.when === 'behind' && !ctx.behind) return false; // (someone stands at its back)
    if (A.kind === 'bite' && ctx.far) return false; // (nobody in reach of its jaws: not the bite)
    if (ctx.off?.has?.(k)) return false; // (a part it cannot use now: a broken lantern, a broken hand; deepboss.js)
    return true;
  });
  if (!cand.length) return null;
  let r = rnd() * cand.reduce((a, k) => a + B.parts[k].w, 0);
  for (const k of cand) { r -= B.parts[k].w; if (r <= 0) return k; }
  return cand[cand.length - 1];
}
export const gapOf = (B, ph, rnd = Math.random) => (B.gapS[0] + rnd() * (B.gapS[1] - B.gapS[0])) * ((B.phases[ph] || B.phases[0]).pace || 1);

export function lint(B) {
  const out = [];
  for (const [k, A] of Object.entries(B.parts)) {
    if (isDanger(A) && !(A.wind >= MIN_WIND)) out.push(`${k}: wind-up ${A.wind} s under ${MIN_WIND} s`);
    if (isDanger(A) && !A.tele) out.push(`${k}: no telegraph`);
    if (A.wind2 != null && !(A.wind2 >= MIN_WIND)) out.push(`${k}: second wind-up ${A.wind2} s under ${MIN_WIND} s`); // (a quake's shockwave)
    if (!(A.cd > 0)) out.push(`${k}: no cooldown`);
  }
  B.phases.forEach((P, i) => {
    if (!P.parts.length) out.push(`phase ${i}: no parts`);
    for (const k of P.parts) if (!B.parts[k]) out.push(`phase ${i}: unknown part ${k}`);
    if (i && !(P.at < B.phases[i - 1].at)) out.push(`phase ${i}: its threshold must be under the one before`);
  });
  return out;
}

// a fight on paper: HP falls evenly over `secs` (the calibration's assumption), a part every wind + .6 + gap, the phase
// changes (and their pauses) as HP crosses each threshold
export function schedule(B, { secs = 420, n = 4, seed = 7 } = {}) {
  let s = seed >>> 0 || 1; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [], next = {}; let t = 0, ph = 0;
  while (t < secs) {
    const p2 = phaseOf(B, 1 - t / secs);
    if (p2 !== ph) { ph = p2; out.push({ t, part: '@phase', phase: ph, wind: B.phases[ph].transition || 0 }); t += B.phases[ph].transition || 0; continue; }
    const k = pickPart(B, ph, next, t, { crowd: n >= 3 ? n : 1, behind: n >= 2 }, rnd); // (two or more: one of them is at its back now and then)
    if (!k) { t += gapOf(B, ph, rnd); continue; }
    const A = B.parts[k]; next[k] = t + A.cd;
    out.push({ t, part: k, kind: A.kind, wind: windOf(B, A, ph), phase: ph });
    t += A.wind + .6 + gapOf(B, ph, rnd);
  }
  return out;
}
// the wind-up a part really gets in a phase (the enraged phase is quicker, never under MIN_WIND)
export const windOf = (B, A, ph) => Math.max(MIN_WIND, A.wind * ((B.phases[ph] || {}).enrage ? .85 : 1));
