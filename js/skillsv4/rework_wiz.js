// WIZARD REWORK (Roy 27.11, "Wizard Skills": 56 skills, 8 shared in job 1 and then 8 / 8 / 6 / 2 a calling, the budget of the
// warrior's, the archer's and the rogue's reworks, rework.js / rework_rog.js). ONLINE ONLY, on top of skills v4, the same way:
// index.js swaps the wizard's manifest records for these. Pure data: node, the tests, the SQL generator, the browser.
//   wiz/wiz_data.js            the central table (every number, every TBD and PROPOSED)
//   WIZ_ID_OF / WIZ_SPEC_OF    Roy's logical id (WIZ-D-02-01) <-> the registry's id (SKL-278)
//   path                       null = job 1, both callings; 'damage' | 'support' = the calling chosen at the job-2 advancement
//                              (the job hall's existing choice: g.jobs.path 'hecate' | 'asclepius', index.js OLD_PATH)
//   WIZ_KEPT                   the SKL ids that stay because the new skill is the same idea (Emberbolt, Arcane Transit, Luminous
//                              Transit): docs/skills-rework.md section 12
//   every other old wizard SKL id is RETIRED (index.js RETIRED_WIZ): never cast or sold again, paid back in full by the server
//   (20270103100000_skills_wizard.sql). The new ones are SKL-271 up (no retired id is reused).
//   ?skillswa=0 turns this off with the other reworks (the old batch tests); ?skillswiz=0 this one alone.
import { WIZ, CRIT, VIS_R, CLASSICAL } from './wiz/wiz_data.js';
import { REWORK_ON, BUDGET, JOB_LEVELS, MAX_SKILL_LEVEL, TYPES } from './rework.js';

export { CRIT, VIS_R, CLASSICAL };
export const WIZ_ON = REWORK_ON && (() => { try { return !/[?&]skillswiz=(0|off)\b/.test(typeof location !== 'undefined' ? location.search || '' : ''); } catch { return true; } })();
const rows = (list, job) => list.map((r, i) => {
  const e = { ...r.e, desc: r.e.desc || r.desc };
  return Object.freeze({ ...r, job, order: i + 1, e: Object.freeze(e), x: Object.freeze({ ...(r.x || {}) }), types: Object.freeze([...r.types]), passive: !!r.passive, cdFixed: r.cdFixed ?? null, pct: r.pct ?? null });
});
export const WIZARD = Object.freeze(rows(WIZ, 'mage'));
export const WRW = new Map(WIZARD.map((r) => [r.id, r]));
export const WIZ_ID_OF = Object.freeze(Object.fromEntries(WIZARD.map((r) => [r.spec, r.id])));
export const WIZ_SPEC_OF = Object.freeze(Object.fromEntries(WIZARD.map((r) => [r.id, r.spec])));
export const wrw = (idOrSpec) => WRW.get(idOrSpec) || WRW.get(WIZ_ID_OF[idOrSpec]) || null;
export const isWiz = (id) => WIZ_ON && WRW.has(id);
export const WIZ_KEPT = Object.freeze(WIZARD.filter((r) => +r.id.slice(4) < 271).map((r) => r.id));
// the skills whose cooldown is read exactly as written (seconds), never by skillrules.js's attack / blessing rule
export const WIZ_CD_FIXED = Object.freeze(Object.fromEntries(WIZARD.filter((r) => r.cdFixed != null).map((r) => [r.id, r.cdFixed])));
// the icon of each: a cell of the fourth sheet (sheet_wiz.js, tools/skills_wiz_atlas.mjs), in this table's order
export const WIZ_ICON_CELL = Object.freeze(Object.fromEntries(WIZARD.map((r, i) => [r.id, i])));
// her normal attack's spell (Roy: Emberbolt, then Solar Lance / Lucent Bolt, then Brushstroke Barrage / Apollo's Lightbow): the
// newest one she owns of her calling replaces the one before it (x.replaces)
export const WIZ_BASIC = Object.freeze(WIZARD.filter((r) => r.x.basic).map((r) => r.id));

// the table's own shape (tests/skills_wiz_data.mjs): [] = all holds
export function validateWiz() {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  need(WIZARD.length === 56, `56 skills (has ${WIZARD.length})`);
  need(new Set(WIZARD.map((r) => r.id)).size === WIZARD.length && new Set(WIZARD.map((r) => r.spec)).size === WIZARD.length, 'ids and spec ids once each');
  for (let t = 1; t <= 5; t++) for (const path of t === 1 ? [null] : ['damage', 'support']) {
    const g = WIZARD.filter((r) => r.tier === t && r.path === path), k = `wizard ${path || 'shared'} job ${t}`;
    need(g.length === BUDGET[t], `${k}: ${BUDGET[t]} skills (has ${g.length})`);
    for (const r of g) need(r.lvl >= JOB_LEVELS[t - 1] && r.lvl <= (JOB_LEVELS[t] ?? MAX_SKILL_LEVEL + 1) - (t < 5 ? 1 : 0) && r.lvl <= MAX_SKILL_LEVEL, `${r.spec}: level ${r.lvl} outside job ${t}`);
    need(g.filter((r) => r.cat === 'ULTIMATE').length === (t >= 2 && t <= 4 ? 1 : 0), `${k}: one ultimate in jobs 2-4`);
  }
  for (const r of WIZARD) {
    const P = r.path === null ? 'S' : r.path === 'damage' ? 'D' : 'H';
    need(new RegExp(`^WIZ-${P}-0${r.tier}-0\\d$`).test(r.spec) && (r.tier === 1) === (r.path === null), `${r.spec}: spec id / path`);
    need(/^SKL-\d{3}$/.test(r.id), `${r.spec}: id ${r.id}`);
    need(r.name.he && r.name.en && r.name.es && r.e.desc?.he && r.e.desc?.en && r.e.desc?.es, `${r.spec}: name and text he / en / es`);
    need(r.types.length && r.types.every((t) => TYPES.includes(t) || ['projectile', 'chain', 'debuff', 'defensive', 'party', 'aoe', 'lightning', 'zone', 'heal', 'basic'].includes(t)), `${r.spec}: types ${r.types}`);
    need(r.passive === r.types.includes('passive') && r.passive === (r.cat === 'PASSIVE'), `${r.spec}: passive`);
    need((r.cat === 'ULTIMATE') === r.types.includes('ultimate'), `${r.spec}: ultimate`);
    if (r.x.replaces) { const o = WIZARD.find((x) => x.spec === r.x.replaces); need(o && o.x.basic && (o.path === null || o.path === r.path) && o.tier < r.tier, `${r.spec}: replaces ${r.x.replaces}`); }
    if (!r.passive) { const sum = (r.e.hits || []).reduce((a, h) => a + (h.beu || 0) * Math.max(1, h.n | 0) * (h.crit ? CRIT : 1), 0) + (r.e.dot ? r.e.dot.n * r.e.dot.beu : 0) + (r.x.ticks && r.x.tickBeu ? r.x.ticks * r.x.tickBeu : 0);
      if (r.e.budget != null) need(Math.abs(sum - r.e.budget) < .011, `${r.spec}: budget ${r.e.budget} vs its hits ${sum.toFixed(3)}`); }
  }
  return bad;
}
