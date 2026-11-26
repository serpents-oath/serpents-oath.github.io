// WARRIOR & ARCHER REWORK (Roy 25.11, "Warrior & Archer Skill Redesign": 64 skills, the new budget 8 / 8 / 8 / 6 / 2 a path;
// the rogue's and the wizards' follow in their own documents and are untouched here). ONLINE ONLY, on top of skills v4:
// index.js swaps the warrior's and the archer's manifest records for these (the rogue's and the wizard's stay the manifest's).
// Pure data: node, the tests, the SQL generator and the browser read it.
//   wa/war_data.js, wa/arc_data.js   the two central tables (every number, every TBD)
//   ID_OF / SPEC_OF                  Roy's logical id (WAR-01-01) <-> the registry's id (SKL-001)
//   KEPT                             the SKL ids that stay because the new skill is the same idea (a character who owns one
//                                    keeps it, in its place on the bar, at no cost): docs/skills-rework.md section 10
//   every other old warrior / archer SKL id is RETIRED (index.js RETIRED_V4): never cast or sold again, paid back in full by
//   the server (20270101100000_skills_war_arc.sql). A retired id is never given to another skill: the new ones are SKL-193 up.
//   ?skillswa=0 (one page, testers): the warrior and the archer as they were before this (the old batch tests use it).
import { WAR, CRIT } from './wa/war_data.js';
import { ARC, BASE_RANGE } from './wa/arc_data.js';

export { CRIT, BASE_RANGE };
export const BUDGET = Object.freeze({ 1: 8, 2: 8, 3: 8, 4: 6, 5: 2 }); // (skills a job tier, per path: Roy 25.11, every profession's rule)
export const JOB_LEVELS = Object.freeze([10, 40, 80, 150, 200]), MAX_SKILL_LEVEL = 250;
export const REWORK_JOBS = Object.freeze(['warrior', 'archer']);
export const REWORK_ON = (() => { try { return !/[?&]skillswa=(0|off)\b/.test(typeof location !== 'undefined' ? location.search || '' : ''); } catch { return true; } })();
export const TYPES = Object.freeze(['active', 'passive', 'buff', 'debuff', 'mobility', 'summon', 'ultimate', 'transformation']);
const rows = (list, job) => list.map((r, i) => {
  const e = { ...r.e, desc: r.e.desc || r.desc };
  return Object.freeze({ ...r, job, order: i + 1, e: Object.freeze(e), x: Object.freeze({ ...(r.x || {}) }), types: Object.freeze([...r.types]), passive: !!r.passive, cdFixed: r.cdFixed ?? null, pct: r.pct ?? null });
});
export const REWORK = Object.freeze([...rows(WAR, 'warrior'), ...rows(ARC, 'archer')]);
export const RW = new Map(REWORK.map((r) => [r.id, r]));
export const ID_OF = Object.freeze(Object.fromEntries(REWORK.map((r) => [r.spec, r.id])));
export const SPEC_OF = Object.freeze(Object.fromEntries(REWORK.map((r) => [r.id, r.spec])));
export const rw = (idOrSpec) => RW.get(idOrSpec) || RW.get(ID_OF[idOrSpec]) || null;
export const isRework = (id) => REWORK_ON && RW.has(id);
export const isPassive = (id) => REWORK_ON && !!RW.get(id)?.passive;
export const KEPT = Object.freeze(REWORK.filter((r) => +r.id.slice(4) < 193).map((r) => r.id));
// the skills whose cooldown is read exactly as written here (seconds), never by skillrules.js's attack / blessing rule
export const CD_FIXED = Object.freeze(Object.fromEntries(REWORK.filter((r) => r.cdFixed != null).map((r) => [r.id, r.cdFixed])));
// the icon of each: a cell of the second sheet (sheet_wa.js, tools/skills_wa_atlas.mjs), in this table's order
export const ICON_CELL = Object.freeze(Object.fromEntries(REWORK.map((r, i) => [r.id, i])));

// the table's own shape (tests/skills_wa_data.mjs): [] = all holds
export function validateRework() {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  need(REWORK.length === 64, `64 skills (has ${REWORK.length})`);
  need(new Set(REWORK.map((r) => r.id)).size === REWORK.length && new Set(REWORK.map((r) => r.spec)).size === REWORK.length, 'ids and spec ids once each');
  for (const job of REWORK_JOBS) for (let t = 1; t <= 5; t++) {
    const g = REWORK.filter((r) => r.job === job && r.tier === t);
    need(g.length === BUDGET[t], `${job} job ${t}: ${BUDGET[t]} skills (has ${g.length})`);
    for (const r of g) need(r.lvl >= JOB_LEVELS[t - 1] && r.lvl <= (JOB_LEVELS[t] ?? MAX_SKILL_LEVEL + 1) - (t < 5 ? 1 : 0) && r.lvl <= MAX_SKILL_LEVEL, `${r.spec}: level ${r.lvl} outside job ${t}`);
  }
  for (const r of REWORK) {
    need(new RegExp(`^${r.job === 'warrior' ? 'WAR' : 'ARC'}-0${r.tier}-0\\d$`).test(r.spec), `${r.spec}: spec id`);
    need(/^SKL-\d{3}$/.test(r.id), `${r.spec}: id ${r.id}`);
    need(r.name.he && r.name.en && r.name.es && r.e.desc?.he && r.e.desc?.en && r.e.desc?.es, `${r.spec}: name and text he / en / es`);
    need(r.types.length && r.types.every((t) => TYPES.includes(t) || ['dot', 'slow', 'party', 'aoe', 'defensive', 'contact', 'execute', 'area', 'bleed', 'control', 'knockback', 'ground', 'utility', 'companion', 'persistent', 'mythic'].includes(t)), `${r.spec}: types ${r.types}`);
    need(r.passive === r.types.includes('passive') && r.passive === (r.cat === 'PASSIVE'), `${r.spec}: passive`);
    need((r.cat === 'ULTIMATE') === r.types.includes('ultimate'), `${r.spec}: ultimate`);
    if (!r.passive) { const sum = (r.e.hits || []).reduce((a, h) => a + (h.beu || 0) * Math.max(1, h.n | 0) * (h.crit ? CRIT : 1), 0) + (r.e.dot ? r.e.dot.n * r.e.dot.beu : 0) + (r.x.ticks && r.x.tickBeu ? r.x.ticks * r.x.tickBeu : 0);
      if (r.e.budget != null) need(Math.abs(sum - r.e.budget) < .011, `${r.spec}: budget ${r.e.budget} vs its hits ${sum.toFixed(3)}`); }
  }
  return bad;
}
