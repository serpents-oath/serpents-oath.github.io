// SKILLS V4 (Roy 15.11, his manifest v4: 193 skills, SKL-000..192): the one table the online jobs will read once the skills are authored
// (skills190 phase 1 = analysis + foundation only: NOTHING in the game imports this yet). Pure: node, the tests and the browser read it.
//   data.js      the manifest's facts (generated: tools/skillsv4_gen.mjs)
//   names.js     the names in Hebrew and Spanish (the manifest has English only)
//   legacy.js    which of today's online skills each one takes the place of (a proposal for Roy)
//   atlasmeta.js where its icon sits in the one icon sheet (generated: tools/skillsv4_atlas.mjs); icons.js draws it
// Record: id 'SKL-007', ico 'ICO-007', n 7 (= its icon cell), name {he, en, es}, job ('warrior' | 'archer' | 'rogue' | 'mage' | null =
// the tutorial's, every class), path (the wizard: null = job 1, shared by both callings; 'damage' | 'support' from job 2), tier (0 the
// tutorial, 1-5), cat (CATS), lvl (unlock level), slot (1-8: its place in the tier by level), order (the manifest's display order),
// buff (the green "+"), power, desc (Roy's Hebrew design note), over (the manifest's gameplay_override), replaces (old ids).
// Batch 0: cat, buff, lvl and slot are the effective values after decisions.js (the manifest's: categoryManifest, buffManifest,
// lvlManifest, slotManifest); design: a changed design note (Mana Bloom).
import { DATA, MANIFEST_VERSION } from './data.js';
import { NAMES } from './names.js';
import { REPLACES, NOT_A_SLOT } from './legacy.js';
import { CATEGORY_FIX, LEVEL_FIX, DESIGN } from './decisions.js';
import { REWORK, REWORK_ON, REWORK_JOBS, RW, BUDGET } from './rework.js';
import { ROGUE, ROG_ON, RRW } from './rework_rog.js';
import { WIZARD, WIZ_ON, WRW } from './rework_wiz.js';

export { MANIFEST_VERSION };
export const CATS = ['STRIKE', 'AOE', 'BUFF', 'DEBUFF', 'CONTROL', 'GUARD', 'MOBILITY', 'HEAL', 'SUMMON', 'PASSIVE', 'ULTIMATE']; // (SUMMON, PASSIVE: Roy 25.11, rework.js)
export const JOBS = ['warrior', 'archer', 'rogue', 'mage'];
export const PATHS = ['damage', 'support'];
// the levels each job tier opens at (= js/online/jobt1data.js TIER_START / balance.js TIER_LEVEL) and the last level of the game
export const TIER_START = [1, 10, 40, 80, 150, 200], TOP_LEVEL = 300;
// today's mage paths (js/online/jobskills.js, the server's job_skill_source.path) for each calling
export const OLD_PATH = { damage: 'hecate', support: 'asclepius' };

// batch 0 (decisions.js): cat / buff / lvl / slot are the EFFECTIVE values; the manifest's own stay beside them
// (categoryManifest, buffManifest, lvlManifest, slotManifest). `category` = cat (the coordinator's name for it)
const eff = DATA.map((r) => {
  const [he, es] = NAMES[r.id] || [], cat = CATEGORY_FIX[r.id] || r.cat, lvl = LEVEL_FIX[r.id] ?? r.lvl;
  return { ...r, n: +r.id.slice(4), name: Object.freeze({ he, en: r.en, es }), replaces: Object.freeze(REPLACES[r.id] || []),
    cat, category: cat, categoryManifest: r.cat, buff: cat === 'BUFF', buffManifest: r.buff, lvl, lvlManifest: r.lvl, slotManifest: r.slot,
    ...(DESIGN[r.id] ? { design: Object.freeze({ ...DESIGN[r.id] }) } : {}) };
});
{ // a level moved inside its tier moves its slot (the slot is its place in the tier by level)
  const groups = new Map(); for (const r of eff) if (r.tier) { const k = `${r.job}/${r.path ?? '-'}/${r.tier}`; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
  for (const g of groups.values()) if (g.some((r) => LEVEL_FIX[r.id] != null)) [...g].sort((a, b) => a.lvl - b.lvl).forEach((r, i) => { r.slot = i + 1; });
}
// Roy 25.11 (rework.js): the warrior's and the archer's 32 + 32 take the place of their manifest records. A kept id (the same
// idea) keeps its old `replaces`; every other old warrior / archer record is RETIRED_V4 (never in SKILLS_V4: not shown, sold,
// cast or converted to; the server pays it back). manifest: its record before (the icon's cell, the old name)
const OLD_WA = REWORK_ON ? eff.filter((r) => REWORK_JOBS.includes(r.job)) : [];
// Roy 26.11 (rework_rog.js): the rogue's 32 take the place of her 40 manifest records the same way (RETIRED_ROG)
const OLD_ROG = ROG_ON ? eff.filter((r) => r.job === 'rogue') : [];
// Roy 27.11 (rework_wiz.js): the wizard's 56 take the place of her 72 the same way (RETIRED_WIZ); a row keeps its calling (path)
const OLD_WIZ = WIZ_ON ? eff.filter((r) => r.job === 'mage') : [];
const swap = (list, OLD) => list.map((w) => {
  const old = OLD.find((r) => r.id === w.id) || null, tierRows = list.filter((x) => x.job === w.job && x.tier === w.tier && (x.path ?? null) === (w.path ?? null));
  return { id: w.id, ico: 'ICO-' + w.id.slice(4), en: w.name.en, job: w.job, path: w.path ?? null, tier: w.tier, cat: w.cat, category: w.cat, categoryManifest: old?.categoryManifest ?? null, lvl: w.lvl, lvlManifest: old?.lvlManifest ?? null,
    slot: tierRows.indexOf(w) + 1, slotManifest: old?.slotManifest ?? null, order: tierRows.indexOf(w) + 1, buff: w.cat === 'BUFF', buffManifest: old?.buffManifest ?? null, power: w.power,
    file: `icons/ICO-${w.id.slice(4)}_${w.name.en.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}.png`, desc: w.e.desc.he, jobHe: old?.jobHe ?? null, n: +w.id.slice(4), name: w.name,
    replaces: old ? old.replaces : Object.freeze([]), spec: w.spec, types: w.types, passive: w.passive, rework: true, manifest: old ? Object.freeze({ en: old.en, lvl: old.lvl, cat: old.cat }) : null };
});
const reworked = REWORK_ON ? swap(REWORK, OLD_WA) : [];
const reworkedRog = ROG_ON ? swap(ROGUE, OLD_ROG) : [];
const reworkedWiz = WIZ_ON ? swap(WIZARD, OLD_WIZ) : [];
export const RETIRED_V4 = Object.freeze(OLD_WA.filter((r) => !RW.has(r.id)).map((r) => Object.freeze(r)));
export const RETIRED_ROG = Object.freeze(OLD_ROG.filter((r) => !RRW.has(r.id)).map((r) => Object.freeze(r))); // (Roy 26.11: the rogue's, 20270102100000_skills_rogue.sql)
export const RETIRED_WIZ = Object.freeze(OLD_WIZ.filter((r) => !WRW.has(r.id)).map((r) => Object.freeze(r))); // (Roy 27.11: the wizard's, 20270103100000_skills_wizard.sql)
export const isRetiredV4 = (id) => RETIRED_V4.some((r) => r.id === id) || RETIRED_ROG.some((r) => r.id === id) || RETIRED_WIZ.some((r) => r.id === id);
export const SKILLS_V4 = Object.freeze([...eff.filter((r) => !OLD_WA.includes(r) && !OLD_ROG.includes(r) && !OLD_WIZ.includes(r)), ...reworked, ...reworkedRog, ...reworkedWiz].sort((a, b) => a.n - b.n).map((r) => Object.freeze(r)));
export const BY_ID = new Map(SKILLS_V4.map((r) => [r.id, r]));
export const BY_OLD = new Map(SKILLS_V4.flatMap((r) => r.replaces.map((o) => [o, r])));
export const skillV4 = (id) => BY_ID.get(id) || null;
export const fromOld = (oldId) => BY_OLD.get(oldId) || null;
// one job tier's 8 skills, by unlock slot. The wizard: job 1 is the same 8 for both callings; from job 2 only her calling's
export const tierSkills = (job, tier, path = null) => SKILLS_V4.filter((r) => r.job === job && r.tier === tier && (r.path === null || r.path === path)).sort((a, b) => a.slot - b.slot);
// everything a hero of that job (and calling) may learn at this level: jobs are cumulative; the tutorial skill is everyone's
export const learnableV4 = (job, lvl, path = null) => SKILLS_V4.filter((r) => (r.job === null || (r.job === job && (r.path === null || r.path === path))) && r.lvl <= lvl);
export { NOT_A_SLOT };

// the table's own shape, checked (tests/skills190_data.mjs runs it; returns the problems, [] = all hold). The manifest's 193, of
// which the warrior's and the archer's (40 + 40) are Roy 25.11's 32 + 32 (rework.js BUDGET: 8 / 8 / 8 / 6 / 2); the rogue and the
// wizard keep 8 a tier until their own documents come (both came: Roy 26.11 rework_rog.js, Roy 27.11 rework_wiz.js)
export function validateV4(list = SKILLS_V4) {
  const bad = [], need = (c, m) => { if (!c) bad.push(m); };
  const want = (REWORK_ON ? 193 - 80 + REWORK.length : 193) - (ROG_ON ? 40 - ROGUE.length : 0) - (WIZ_ON ? 72 - WIZARD.length : 0); // (Roy 26.11: the rogue's 40 are her 32; Roy 27.11: the wizard's 72 are her 56)
  need(list.length === want, `${want} skills (has ${list.length})`);
  need(new Set(list.map((r) => r.id)).size === list.length, 'every id once');
  list.forEach((r) => {
    need(/^SKL-\d{3}$/.test(r.id) && r.n === +r.id.slice(4), `${r.id}: id`);
    need(r.ico === 'ICO-' + r.id.slice(4), `${r.id}: icon id ${r.ico}`);
    need(new RegExp(`^icons/${r.ico}_[a-z0-9_]+\\.png$`).test(r.file), `${r.id}: icon file ${r.file}`);
    need(CATS.includes(r.cat), `${r.id}: category ${r.cat}`);
    need(r.buff === (r.cat === 'BUFF'), `${r.id}: BUFF badge ${r.buff} vs category ${r.cat}`);
    need(r.name.he && r.name.en && r.name.es, `${r.id}: name he/en/es`);
    if (r.tier === 0) { need(r.job === null && r.lvl === 1, `${r.id}: the tutorial skill`); return; }
    need(JOBS.includes(r.job), `${r.id}: job ${r.job}`);
    need(r.job === 'mage' ? (r.tier === 1 ? r.path === null : PATHS.includes(r.path)) : r.path === null, `${r.id}: path ${r.path} (job ${r.job}, tier ${r.tier})`);
    need(r.lvl >= TIER_START[r.tier] && r.lvl < (TIER_START[r.tier + 1] ?? TOP_LEVEL + 1), `${r.id}: level ${r.lvl} outside job ${r.tier} (${TIER_START[r.tier]}-${(TIER_START[r.tier + 1] ?? 301) - 1})`);
  });
  const groups = new Map();
  for (const r of list) if (r.tier) { const k = `${r.job}/${r.path ?? '-'}/${r.tier}`; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
  for (const [k, g] of groups) {
    const [job, , tier] = k.split('/'), rwk = (REWORK_ON && REWORK_JOBS.includes(job)) || (ROG_ON && job === 'rogue') || (WIZ_ON && job === 'mage'), n = rwk ? BUDGET[+tier] : 8;
    need(g.length === n, `${k}: ${n} skills (has ${g.length})`);
    need(new Set(g.map((r) => r.slot)).size === g.length && g.every((r) => r.slot >= 1 && r.slot <= n), `${k}: slots 1-${n} once each`);
    const bySlot = [...g].sort((a, b) => a.slot - b.slot);
    need(bySlot.every((r, i) => !i || (rwk ? r.lvl >= bySlot[i - 1].lvl : r.lvl > bySlot[i - 1].lvl)), `${k}: levels rise with the slot`); // (the rework: several skills may open at one level)
    if (!rwk) need(g.filter((r) => r.cat === 'ULTIMATE').length === (+tier >= 2 ? 1 : 0), `${k}: one ultimate from job 2 (none in job 1)`);
    else need(g.filter((r) => r.cat === 'ULTIMATE').length === (+tier >= 2 && +tier <= 4 ? 1 : 0), `${k}: one ultimate in jobs 2-4 (Roy 25.11: job 5's two are not typed ultimate)`);
  }
  for (const j of JOBS) for (let t = 1; t <= 5; t++) for (const p of j === 'mage' && t >= 2 ? PATHS : [null]) need(groups.has(`${j}/${p ?? '-'}/${t}`), `${j}/${p ?? '-'}/${t}: missing`);
  const olds = list.flatMap((r) => r.replaces);
  need(olds.length === new Set(olds).size, 'an old skill replaced twice');
  return bad;
}
