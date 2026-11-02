// BETA ONLINE ONLY (Roy r36): a skill's profession, shown on every skill a player sees, and the rule that a player buys only her
// own profession's skills.
//   "Make it impossible to buy skills that aren't of your profession."  "Write on every skill which profession it belongs to."
// The rules are pure (jobtree.js skillProf / profBlockCode); this module puts them into words (he / en / es, the job names of
// jobs.js, the Hebrew by the character's body) and into the game:
//   * every shop (jobshops.js P.stock): each skill offer carries `prof` (its tag); one of another profession (or a profession's
//     skill before she has one) cannot be bought: `can` false and the note says why (the trainer of her second job keeps its own
//     note, "only while this is your active job"); P.buy refuses what stock refuses, and the server's learn_job_skill refuses a
//     job that is not the active one (JOB_NOT_ACTIVE) for the skills it sells
//   * the skills window (ui.js skDetail) and the skill bar's tooltip (ui.js) show the tag: ui.skillProfTag(id)
// STAFF (GM / ADMIN, staffrole.js isStaff) buy and learn everything; a general skill stays everyone's.
import { t } from '../i18n.js';
import { JOB_NAME, TIER_NAME } from './jobs.js';
import { skillProf, profBlockCode, PROF_TX } from './jobtree.js';
import { isStaff } from './staffrole.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const LANGS = ['he', 'en', 'es'];
const fmt = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
const pick = (x, lang) => (x ? x[lang] ?? x.en ?? '' : '');
const body = (g) => (g?.onlineChar?.body === 'm' ? 'm' : 'f');

// the tag, as a text object { he, en, es }: "Warrior · Job II · Myrmidon", "Mage · Job III · Theurge", "General"
export function profTag(g, id) {
  const P = skillProf(id); if (!P) return { ...PROF_TX.general };
  const b = body(g), out = {};
  const tierSet = P.job === 'mage' && P.tier >= 2 ? (P.path ? TIER_NAME[P.path] : null) : TIER_NAME[P.job];
  for (const lang of LANGS) {
    const prof = pick(JOB_NAME[P.job]?.[b], lang), title = pick(tierSet?.[P.tier]?.[b], lang);
    out[lang] = [prof, fmt(pick(PROF_TX.tier, lang), { n: ROMAN[P.tier] || P.tier }), title].filter(Boolean).join(' · ');
  }
  return out;
}
export const profTagText = (g, id) => t(profTag(g, id));
// why she may not buy this skill: null, or { code, text } (text: { he, en, es })
export function profBlock(g, id) {
  const code = profBlockCode(id, { job: g?.jobs?.active || null, staff: isStaff() });
  if (!code) return null;
  const P = skillProf(id), b = body(g), text = {};
  for (const lang of LANGS) text[lang] = fmt(pick(PROF_TX[code], lang), { p: pick(JOB_NAME[P.job]?.[b], lang) });
  return { code, job: P.job, text };
}

export function installSkillProf(g, { ui } = {}) {
  if (ui) ui.skillProfTag = (id) => (id ? profTagText(g, id) : '');
  // (the shops: jobshops.js decorates every offer through g.skillProf)
  g.skillProf = { tag: (id) => profTag(g, id), block: (id) => profBlock(g, id) };
  return g.skillProf;
}
