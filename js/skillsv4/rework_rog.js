// ROGUE REWORK (Roy 26.11, "Rogue Skills": 32 skills, the budget 8 / 8 / 8 / 6 / 2 of the warrior's and the archer's rework,
// rework.js; the wizard's follows in its own document and is untouched here). ONLINE ONLY, on top of skills v4, the same way
// as rework.js: index.js swaps the rogue's manifest records for these. Pure data: node, the tests, the SQL generator, the browser.
//   rog/rog_data.js            the central table (every number, every TBD and PROPOSED)
//   ROG_ID_OF / ROG_SPEC_OF    Roy's logical id (ROG-01-01) <-> the registry's id (SKL-081)
//   ROG_KEPT                   the SKL ids that stay because the new skill is the same idea (Twin Cut = Twin Prick, Haste =
//                              Shadow Haste, Shadow Leap = Shade Slip): docs/skills-rework.md section 11
//   every other old rogue SKL id is RETIRED (index.js RETIRED_ROG): never cast or sold again, paid back in full by the server
//   (20270102100000_skills_rogue.sql). The new ones are SKL-242 up (no retired id is reused).
//   ?skillswa=0 turns this off with the warrior's and the archer's (the old batch tests); ?skillsrog=0 this one alone.
import { ROG, CRIT, BASE_RANGE } from './rog/rog_data.js';
import { REWORK_ON, BUDGET, JOB_LEVELS, MAX_SKILL_LEVEL, TYPES } from './rework.js';

export { CRIT, BASE_RANGE };
export const ROG_ON = REWORK_ON && (() => { try { return !/[?&]skillsrog=(0|off)\b/.test(typeof location !== 'undefined' ? location.search || '' : ''); } catch { return true; } })();
const rows = (list, job) => list.map((r, i) => {
  const e = { ...r.e, desc: r.e.desc || r.desc };
  return Object.freeze({ ...r, job, order: i + 1, e: Object.freeze(e), x: Object.freeze({ ...(r.x || {}) }), types: Object.freeze([...r.types]), passive: !!r.passive, cdFixed: r.cdFixed ?? null, pct: r.pct ?? null });
});
export const ROGUE = Object.freeze(rows(ROG, 'rogue'));
export const RRW = new Map(ROGUE.map((r) => [r.id, r]));
export const ROG_ID_OF = Object.freeze(Object.fromEntries(ROGUE.map((r) => [r.spec, r.id])));
export const ROG_SPEC_OF = Object.freeze(Object.fromEntries(ROGUE.map((r) => [r.id, r.spec])));
export const rrw = (idOrSpec) => RRW.get(idOrSpec) || RRW.get(ROG_ID_OF[idOrSpec]) || null;
export const isRog = (id) => ROG_ON && RRW.has(id);
export const ROG_KEPT = Object.freeze(ROGUE.filter((r) => +r.id.slice(4) < 242).map((r) => r.id));
// the skills whose cooldown is read exactly as written (seconds), never by skillrules.js's attack / blessing rule
export const ROG_CD_FIXED = Object.freeze(Object.fromEntries(ROGUE.filter((r) => r.cdFixed != null).map((r) => [r.id, r.cdFixed])));
// the icon of each: a cell of the third sheet (sheet_rog.js, tools/skills_rog_atlas.mjs), in this table's order
export const ROG_ICON_CELL = Object.freeze(Object.fromEntries(ROGUE.map((r, i) => [r.id, i])));
// a guaranteed critical blow's weight in a budget: the skill's own critical size (x.critTo: Behind the Veil's x2), else CRIT
const critW = (r) => (r.x.critTo && r.spec === 'ROG-04-03' ? r.x.critTo : CRIT);

// the table's own shape (tests/skills_rog_data.mjs): [] = all holds
export function validateRog() {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  need(ROGUE.length === 32, `32 skills (has ${ROGUE.length})`);
  need(new Set(ROGUE.map((r) => r.id)).size === ROGUE.length && new Set(ROGUE.map((r) => r.spec)).size === ROGUE.length, 'ids and spec ids once each');
  for (let t = 1; t <= 5; t++) {
    const g = ROGUE.filter((r) => r.tier === t);
    need(g.length === BUDGET[t], `rogue job ${t}: ${BUDGET[t]} skills (has ${g.length})`);
    for (const r of g) need(r.lvl >= JOB_LEVELS[t - 1] && r.lvl <= (JOB_LEVELS[t] ?? MAX_SKILL_LEVEL + 1) - (t < 5 ? 1 : 0) && r.lvl <= MAX_SKILL_LEVEL, `${r.spec}: level ${r.lvl} outside job ${t}`);
    need(g.filter((r) => r.cat === 'ULTIMATE').length === (t >= 2 && t <= 4 ? 1 : 0), `rogue job ${t}: one ultimate in jobs 2-4`);
  }
  for (const r of ROGUE) {
    need(new RegExp(`^ROG-0${r.tier}-0\\d$`).test(r.spec), `${r.spec}: spec id`);
    need(/^SKL-\d{3}$/.test(r.id), `${r.spec}: id ${r.id}`);
    need(r.name.he && r.name.en && r.name.es && r.e.desc?.he && r.e.desc?.en && r.e.desc?.es, `${r.spec}: name and text he / en / es`);
    need(r.types.length && r.types.every((t) => TYPES.includes(t) || ['dot', 'aoe', 'defensive', 'melee', 'lifesteal', 'debuff', 'stealth', 'projectile', 'party', 'loot'].includes(t)), `${r.spec}: types ${r.types}`);
    need(r.passive === r.types.includes('passive') && r.passive === (r.cat === 'PASSIVE'), `${r.spec}: passive`);
    need((r.cat === 'ULTIMATE') === r.types.includes('ultimate'), `${r.spec}: ultimate`);
    if (!r.passive) { const sum = (r.e.hits || []).reduce((a, h) => a + (h.beu || 0) * Math.max(1, h.n | 0) * (h.crit ? critW(r) : 1), 0) + (r.e.dot ? r.e.dot.n * r.e.dot.beu : 0) + (r.x.ticks && r.x.tickBeu ? r.x.ticks * r.x.tickBeu : 0) + (r.x.pulseBeu || 0);
      if (r.e.budget != null) need(Math.abs(sum - r.e.budget) < .011, `${r.spec}: budget ${r.e.budget} vs its hits ${sum.toFixed(3)}`); }
  }
  return bad;
}
