// Skill rework (v31) catalog checks: plain node, no browser. Imports js/skillcat.js (pure data and math) directly.
//   node tests/skills_catalog.mjs
// Checks: 96 entries with unique ids that do not collide with the legacy skill ids (the K(...) rows of weapons.js and skillbook.js);
// the 12 ultimates at their exact levels and tier cooldowns; every prerequisite resolves; no cycles; a path from
// skill_001 to every ultimate; each segment's shape (m1..m6 chain, side hangs off m3/m4, ultimate needs m6);
// budgets add up; units (tierK, mana, price); validateCatalog() returns nothing; only ready entries become SKILLS.
// Prints one line per check and "SKILLS CATALOG: n passed, m failed"; exits 1 on any failure.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as C from '../js/skillcat.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); };
const { CATALOG, CAT, ULT_LEVELS } = C;

// ids
const ids = CATALOG.map((e) => e.id);
ok('catalog has 96 entries', CATALOG.length === 96, String(CATALOG.length));
ok('ids are unique', new Set(ids).size === ids.length);
ok('ids are skill_001..skill_096', ids.slice().sort().every((id, i) => id === 'skill_' + String(i + 1).padStart(3, '0')));
// the legacy skills are the K('id', ...) rows of weapons.js (the core set) and skillbook.js (the book of 100)
const src = (f) => readFileSync(fileURLToPath(new URL('../js/' + f, import.meta.url)), 'utf8');
const legacy = ['weapons.js', 'skillbook.js'].flatMap((f) => [...src(f).matchAll(/^\s*K\('([\w-]+)'/gm)].map((m) => m[1]));
ok('legacy skill ids were found (weapons.js + skillbook.js)', legacy.length >= 50, legacy.length + ' ids');
const clash = ids.filter((id) => legacy.includes(id));
ok('no catalog id collides with a legacy skill id', clash.length === 0, clash.join(','));
ok('validateCatalog(legacy ids) finds nothing wrong', C.validateCatalog(legacy).length === 0, C.validateCatalog(legacy).slice(0, 5).join('; '));

// ultimates
const ults = CATALOG.filter((e) => e.slot === 'ult');
ok('12 ultimates', ults.length === 12);
ok('ultimates are skill_085..096 at the exact levels', ults.every((u, i) => u.id === 'skill_' + String(85 + i).padStart(3, '0') && u.lvl === ULT_LEVELS[i]), ults.map((u) => u.id + '@' + u.lvl).join(' '));
ok('ultimate levels are 35,60,80,105,130,150,180,205,230,250,275,299', ULT_LEVELS.join(',') === '35,60,80,105,130,150,180,205,230,250,275,299');
const tierOk = ults.every((u) => u.ult >= 1 && u.ult <= 5 && u.cdS === C.ULT_TIER_CD[u.ult] && u.mana === C.ULT_MANA);
ok('ultimates use their tier cooldown and the ultimate mana', tierOk, ults.map((u) => `${u.id}:t${u.ult}/${u.cdS}s/${u.mana}`).join(' '));
ok('ultimate tiers never go down along the path', ults.every((u, i) => i === 0 || u.ult >= ults[i - 1].ult));

// prerequisites
const unresolved = CATALOG.flatMap((e) => e.node.req.filter((r) => !CAT[r]).map((r) => e.id + '->' + r));
ok('every prerequisite resolves', unresolved.length === 0, unresolved.join(','));
const later = CATALOG.flatMap((e) => e.node.req.filter((r) => CAT[r] && CAT[r].lvl > e.lvl).map((r) => e.id + '<' + r));
ok('no prerequisite has a higher level than its skill', later.length === 0, later.join(','));
const needsUlt = CATALOG.filter((e) => e.node.req.some((r) => CAT[r]?.slot === 'ult'));
ok('nothing requires an ultimate (they are milestones)', needsUlt.length === 0, needsUlt.map((e) => e.id).join(','));
const state = {}, cyc = (id) => { if (state[id] === 1) return true; if (state[id] === 2) return false; state[id] = 1; const c = (CAT[id]?.node.req || []).some(cyc); state[id] = 2; return c; };
ok('no cycles', !CATALOG.some((e) => cyc(e.id)));
ok('skill_001 is the only start node', CATALOG.filter((e) => e.node.start).map((e) => e.id).join(',') === 'skill_001' && CAT.skill_001.node.req.length === 0);
// reachability: breadth-first from skill_001 over "unlocks" edges
const kids = {}; for (const e of CATALOG) for (const r of e.node.req) (kids[r] ||= []).push(e.id);
const seen = new Set(['skill_001']), q = ['skill_001'];
while (q.length) for (const k of kids[q.shift()] || []) if (!seen.has(k) && CAT[k].node.req.every((r) => seen.has(r) || r === k)) { seen.add(k); q.push(k); }
ok('every skill is reachable from skill_001', seen.size === 96, 96 - seen.size + ' unreachable');
ok('there is a path from skill_001 to each ultimate', ults.every((u) => seen.has(u.id)));

// segment shape
const shapeBad = [];
for (let k = 1; k <= 12; k++) {
  const seg = CATALOG.filter((e) => e.seg === k), by = Object.fromEntries(seg.map((e) => [e.slot, e]));
  if (seg.length !== 8) shapeBad.push(`seg ${k} has ${seg.length}`);
  for (let i = 2; i <= 6; i++) if (by['m' + i]?.node.req[0] !== by['m' + (i - 1)]?.id) shapeBad.push(`seg ${k} m${i}`);
  if (k > 1 && by.m1?.node.req[0] !== CATALOG.find((e) => e.seg === k - 1 && e.slot === 'm6')?.id) shapeBad.push(`seg ${k} m1 does not follow seg ${k - 1} m6`);
  if (![by.m3?.id, by.m4?.id].includes(by.side?.node.req[0])) shapeBad.push(`seg ${k} side hangs off ${by.side?.node.req[0]}`);
  if (by.ult?.node.req[0] !== by.m6?.id) shapeBad.push(`seg ${k} ultimate does not need m6`);
  if (!(by.ult?.lvl >= by.m6?.lvl)) shapeBad.push(`seg ${k} ultimate below m6`);
}
ok('each segment: m1..m6 chain, side off m3/m4, ultimate after m6', shapeBad.length === 0, shapeBad.join('; '));
const posSet = new Set(CATALOG.map((e) => e.node.col + ',' + e.node.row));
ok('no two nodes share a tree position', posSet.size === 96);

// data and units
const noBud = CATALOG.filter((e) => Math.abs(C.budgetOf(e) - e.budget) > .011 && !e.budgetMax);
ok('every entry\'s hits add up to its BEU budget', noBud.length === 0, noBud.map((e) => `${e.id}:${C.budgetOf(e)}/${e.budget}`).join(' '));
ok('every entry has he+en name and description', CATALOG.every((e) => e.name?.he && e.name?.en && e.desc?.he && e.desc?.en));
ok('tierK: 1 at L1, 1.06 at L2, capped at L30', C.tierK(1) === 1 && Math.abs(C.tierK(2) - 1.06) < 1e-9 && C.tierK(30) === C.tierK(300));
ok('manaFor grows 4% a level', C.manaFor({ cost: 10, lvl: 1, slot: 'm1' }) === 10 && C.manaFor({ cost: 10, lvl: 26, slot: 'm1' }) === 20 && C.manaFor({ cost: 10, lvl: 99, slot: 'ult' }) === C.ULT_MANA);
ok('ultimate prices are 1.5x the temple price', ults.every((u) => u.price === Math.round(C.TEMPLE_PRICE(u.lvl) * 1.5 / 50) * 50) && CATALOG.filter((e) => e.slot !== 'ult').every((e) => e.price === C.TEMPLE_PRICE(e.lvl)));

// ready / learnable
const ready = CATALOG.filter((e) => e.ready).map((e) => e.id);
ok('the reference slice (001-006, 085) is ready', ['skill_001', 'skill_002', 'skill_003', 'skill_004', 'skill_005', 'skill_006', 'skill_085'].every((id) => ready.includes(id)), ready.join(','));
const sk = C.toSkill(CAT.skill_001);
ok('toSkill makes a SKILLS record (catalog, mana, cd, unlock, profile)', sk.catalog && sk.mana > 0 && sk.cd > 0 && sk.unlock === CAT.skill_001.lvl && sk.prof?.phases?.length > 0);
ok('ultimate record carries its tier and rank', C.toSkill(CAT.skill_085).ultTier === CAT.skill_085.ult && C.toSkill(CAT.skill_085).ult);

console.log(`SKILLS CATALOG: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
