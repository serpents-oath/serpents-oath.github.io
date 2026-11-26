// SKILLS V4, batch 0: the kit and the economy as pure rules (node, the tests, the SQL generator and the browser read it).
// Roy 15.11 (verbatim to the coordinator): "ignore today's skills, this is a new system. Whoever bought skills: give the coins
// back and let them buy the new ones, or else make a SWITCH ... your call. Note that there is skill 1 that is everyone's, the
// salmon toss: that is what one gets at the start instead of the CHARGE." The coordinator's call:
//   * a learnt old skill WITH a successor (legacy.js) becomes that SKL skill: same place on the bar, no cost (convertKit)
//   * a learnt old skill with NO successor (ORPHANS) is refunded in coins at the price paid, on the server, once per character
//     (the migration's skills_v4_sync; refundable() is the same rule here for the tests)
//   * Salmon Toss (SKL-000) is everyone's from the start, in Charge's place (existing characters too)
// A v4 kit: { skills: [SKL ids she owns], slots: [6: SKL id | system id | null; 3 = the ultimate], ult }.
import { SKILLS_V4, BY_ID, fromOld, NOT_A_SLOT, OLD_PATH, isRetiredV4 } from './index.js';
import { JOB_SKILLS } from '../online/jobskills.js';
import { JOB1_PRICE, feePrice, SOURCE } from '../online/skillecon.js';
import { FIRST_SKILL } from '../skillrules.js';

export const SALMON = 'SKL-000';
export const ULT_SLOT = 3, BAR = 6;
// today's job skills with no place in v4 (refunded, never converted)
export const ORPHANS = Object.freeze(Object.keys(JOB_SKILLS).filter((o) => !fromOld(o) && !NOT_A_SLOT.includes(o)));
// the successor of an old id (Charge -> Salmon Toss), or null
export const successor = (old) => (old === FIRST_SKILL ? SALMON : fromOld(old)?.id || null);

// an old kit (her saved jobKit entry, or the hero's skills / slots / ult) as a v4 kit. keep(id): an id that is neither old nor
// v4 and stays where it is (Call Mount, Switch Main: the system skills). Pure: returns a new kit.
export function convertKit(old = {}, keep = () => false) {
  const skills = [SALMON];
  for (const id of old.skills || []) { const n = successor(id); if (n && !skills.includes(n)) skills.push(n); else if (!n && keep(id) && !skills.includes(id)) skills.push(id); }
  const seen = new Set();
  const slots = Array.from({ length: BAR }, (_, i) => {
    const id = (old.slots || [])[i]; if (!id) return null;
    const n = successor(id) || (keep(id) ? id : null);
    if (!n || seen.has(n) || (i === ULT_SLOT) !== (BY_ID.get(n)?.cat === 'ULTIMATE' || false) && !keep(n)) return null;
    seen.add(n); return n;
  });
  const u = old.ult && successor(old.ult);
  const ult = u && BY_ID.get(u)?.cat === 'ULTIMATE' ? u : null;
  slots[ULT_SLOT] = ult;
  if (!slots.includes(SALMON)) { const i = slots.findIndex((s, k) => !s && k !== ULT_SLOT); if (i >= 0) slots[i] = SALMON; } // (her first skill always on the bar)
  return { skills, slots, ult };
}
// two kits as one: what either owns; the bar and the ultimate of `a` (her saved v4 kit) where it has them
export function mergeKits(a, b) {
  const skills = [...new Set([...(a?.skills || []), ...(b?.skills || [])])];
  const slots = Array.from({ length: BAR }, (_, i) => (a?.slots?.[i] !== undefined ? a.slots[i] : b?.slots?.[i] ?? null));
  return { skills, slots, ult: a?.ult !== undefined ? a.ult : b?.ult ?? null };
}

// ---- the economy: where each v4 skill is bought and what it costs (the same rule as today's hall and lessons: skillecon.js)
//   SKL-000   given to everyone, never sold
//   job 1     the hall's trainer, JOB1_PRICE(level)            (today's hall skills)
//   job 2-5   the hall's trainer, TEMPLE_PRICE x 1.5 (a lesson's) (no lesson quest yet: the batches that author a tier add one)
//   ultimate  TEMPLE_PRICE x 2 (today's ultimates'; the trial quest comes with its batch)
export function priceV4(id) {
  const r = BY_ID.get(id); if (!r || r.tier === 0) return 0;
  if (r.tier === 1) return JOB1_PRICE(r.lvl);
  return feePrice(r.cat === 'ULTIMATE' ? 'ult' : 'lesson', r.lvl);
}
// why she may not buy it now (the server's codes: learn_v4_skill), or null. The old system's rules (learn_job_skill, Roy r37 and
// 15.11): any profession's skill, once she has a profession, judged by her STANDING in the skill's own profession (its tier and
// calling when she holds it: her active job or her second, not archived; else job 1 and no calling), and never above her level.
// o: { job (her active job), tier, path (her standing in the skill's job; path 'hecate' | 'asclepius'), level, known, drachma, staff }
export function learnProblemV4(id, o) {
  const r = BY_ID.get(id);
  if (!r || r.tier === 0) return 'SKILL_NOT_SOLD';
  if (!o.staff) {
    if (!o.job) return 'NO_JOB';
    if ((o.tier || 1) < r.tier) return 'TIER_LOW';
    if (r.path && OLD_PATH[r.path] !== (o.path || null)) return 'PATH_INVALID';
    if ((o.level || 1) < r.lvl) return 'LEVEL_LOW';
  }
  if (o.known) return 'SKILL_KNOWN';
  if ((o.drachma ?? 0) < priceV4(id)) return 'NO_DRACHMA';
  return null;
}
// her standing in profession j (jobshops.js standing, learn_job_skill's jr): jobs = her jobs record ({ job: { tier, path, archived } }),
// active / activeTier / activePath: the active job's live values
export function standingV4(j, { jobs = {}, active = null, activeTier = 1, activePath = null } = {}) {
  if (active && active === j) return { tier: activeTier || 1, path: activePath || null };
  const x = jobs?.[j]; return x && !x.archived ? { tier: x.tier || 1, path: x.path || null } : { tier: 1, path: null };
}
// the refund of her orphans: learnt = [{ skill_id, fee, source }] (the server's job_skill_learnt rows), kits = the old ids in her
// saved kits. A paid row gives back what it cost (its fee, or the source's price when the row is the grandfathered kind with
// fee 0); a hall skill (bought on the page, no row) its price; a gift, the oath's, a move: nothing (never paid for)
export function refundable(learnt = [], kits = []) {
  const out = new Map();
  for (const l of learnt) if (ORPHANS.includes(l.skill_id) && (l.source === 'learn' || l.source === 'grandfather')) out.set(l.skill_id, +l.fee > 0 ? +l.fee : SOURCE[l.skill_id]?.price || 0);
  for (const id of kits) if (ORPHANS.includes(id) && !out.has(id) && SOURCE[id]?.src === 'hall') out.set(id, SOURCE[id].price || 0);
  return out;
}
export const v4Count = () => SKILLS_V4.length;
// Roy 25.11 (rework.js): a saved v4 kit read today. A retired id leaves it (the server pays it back: skills_v4_sync), a passive
// is owned but never on the bar; everything else as it was. Pure: returns a new kit and what it dropped
export function cleanKit(k) {
  if (!k) return { kit: k, dropped: [] };
  const dropped = (k.skills || []).filter(isRetiredV4), live = (id) => id && !isRetiredV4(id) && !BY_ID.get(id)?.passive;
  return { kit: { skills: (k.skills || []).filter((id) => !isRetiredV4(id)), slots: (k.slots || []).map((id) => (live(id) ? id : null)), ult: live(k.ult) ? k.ult : null }, dropped };
}
