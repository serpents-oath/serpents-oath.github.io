// SKILLS V4: the TICKS of a cast, by job tier (Roy 19.11: "in the FIRST job of a profession do not make skills with more than 2
// ticks, and of course not every skill does ticks! Job 2 can go up to 4 ticks, job 3 up to 6, job 4 up to 8 and job 5 up to 12.
// But again, selected skills. Play with it: job 5 can also get a skill that does 3 ticks. Keep it varied.").
// A TICK is one damage number on one foe. A cast's ticks on a foe are the sum of three things:
//   blows   every strike of the cast on that foe: each hit spec of its entry x its pulses n (skills/bNN.js `hits`), plus a blow
//           its run() lands on its own (EXTRA below)
//   lines   a blow of a skill in V4_LINES lands in that many lines (skilllines.js linesFor: the skill's biggest blow in all of
//           them, a smaller blow by its share squared, at least 1), each its own number and its own crit roll; same total
//   dot     a damage-over-time it leaves pays what it owes in dotTicks() ticks (skillcore.js dotPlan), same total
// castTicks(id, e) counts them for one foe taking the whole cast (a boss alone: the most a cast can show on one foe), and
// TICK_CAP is Roy's ceiling for the skill's job tier. Only the split is set here: a skill's total damage, its cooldown and its
// cost are its entry's, untouched. tests/skillsv4_ticks.mjs holds every skill under its cap. Pure data: node and the browser.
export const TICK_CAP = Object.freeze({ 0: 2, 1: 2, 2: 4, 3: 6, 4: 8, 5: 12 }); // (tier 0: Salmon Toss, everyone's first skill)
// Roy 25.11 (the warrior's and the archer's rework, rework.js): its hit and tick counts are his own, written per skill (three
// arrows in job 1, ten in job 3, sixteen ticks in job 4 ...), so those skills are not held to the caps above: tickCapOf is null
import { RW, REWORK_ON } from './rework.js';
import { RRW, ROG_ON } from './rework_rog.js';
import { WRW, WIZ_ON } from './rework_wiz.js';
export const tickCapOf = (id, tier) => ((REWORK_ON && RW.has(id)) || (ROG_ON && RRW.has(id)) || (WIZ_ON && WRW.has(id)) ? null : TICK_CAP[tier]); // (Roy 26.11: the rogue's counts are his own too, rework_rog.js; Roy 27.11 the wizard's, rework_wiz.js)

// the lines of the skill's MAIN blow; a skill not here lands every blow in ONE line (a single big hit stays single). Selected
// skills only, where the picture is already several things landing at once
export const V4_LINES = Object.freeze({
  'SKL-091': 2, // Ebon Fan (job 2): the fan of ebony blades snaps shut
  'SKL-136': 2, // Volt Spear (job 3): the javelin, then the bolt that answers from the sky
  'SKL-144': 5, // Prism Rupture (job 4): the prism bursts into shards on the foe
  'SKL-151': 3, // Codex Unbound (job 4, ultimate): the last page's blow
  'SKL-039': 3, // Ares Unchained (job 5, ultimate): the last blow of the rampage
  'SKL-073': 2, // Thousand Suns (job 5): every wave of arrows lands twice
  'SKL-116': 2, // Phantom Pursuit (job 5): each of the pursuit's cuts is a double cut
  'SKL-152': 2, // Genesis Ray (job 5): the beam's pulses
  'SKL-159': 7, // Birth of a New Sun (job 5, ultimate): the sun's birth
});
export const v4Lines = (id) => V4_LINES[id] || 1;

// the ticks a v4 skill's damage-over-time is paid in: by the skill's job tier, or its own count here
export const DOT_TICKS_BY_TIER = Object.freeze({ 0: 1, 1: 1, 2: 2, 3: 4, 4: 6, 5: 10 });
export const V4_DOT_TICKS = Object.freeze({
  'SKL-028': 7, // Ares' Brand (job 4): the brand burns on, the blow and seven ticks
  'SKL-032': 3, // Worldsplitter (job 5): the fissure's fire, three ticks
});
// the rework's own: Earthscar's fissure is zone ticks (no status); Crimson Wound's bleed 6, Ember Quiver's burn 4 (Roy's)
export const WA_DOT_TICKS = Object.freeze({ 'SKL-028': 6, 'SKL-225': 4 });
// Roy 26.11 (the rogue's rework): Viper Edge's poison, 5 ticks a second apart (Roy's 5 s)
export const ROG_DOT_TICKS = Object.freeze({ 'SKL-250': 5 });
export const dotTicks = (id, tier) => (REWORK_ON && WA_DOT_TICKS[id]) || (ROG_ON && ROG_DOT_TICKS[id]) || (V4_DOT_TICKS[id] ?? DOT_TICKS_BY_TIER[tier] ?? 4);

// blows a skill's run() lands on the SAME foe beyond its entry's hits: Sunspot Brand's and Timeglass Mark's later burst, the
// second talon of Owl's Verdict on a marked foe
export const EXTRA = Object.freeze({ 'SKL-078': 1, 'SKL-150': 1, 'SKL-182': 1 });

// the lines of one blow of `beu` of skill id whose biggest blow is `max` (skilllines.js linesFor's rule, kept in step by the test)
export function blowLines(id, beu, max) {
  const L = v4Lines(id); if (L === 1) return 1;
  const k = max > 0 ? Math.max(0, Math.min(1, beu / max)) : 1;
  return Math.max(1, Math.min(L, Math.round(L * k * k)));
}
// the ticks of one cast of the entry e (skills/bNN.js) of tier `tier` on one foe: { blows, direct (blows in their lines), dot, total }
export function castTicks(id, e, tier) {
  const hits = (e?.hits || []).filter((h) => h.cond !== 'others'), max = Math.max(0, ...(e?.hits || []).map((h) => +h.beu || 0));
  let blows = EXTRA[id] || 0, direct = EXTRA[id] || 0;
  for (const h of hits) { const n = Math.max(1, h.n | 0); blows += n; direct += n * blowLines(id, h.beu, max); }
  const dot = e?.dot ? dotTicks(id, tier) : 0;
  return { blows, direct, dot, total: direct + dot };
}
