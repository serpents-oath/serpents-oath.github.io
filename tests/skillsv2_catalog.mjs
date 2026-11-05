// SKILLS V2: the catalog gate (brief 14 steps 4-5). Node only, no browser: the schema and rules validator, the counts, the
// duplicate audit, the budget rules Roy fixed (05.11), the inventory covering every existing job skill, and the exported data
// files being current. Run: node tests/skillsv2_catalog.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ok, tally, ROOT } from './jobs_testkit.mjs';
import { SKILLS, BY_ID, validate, jobSkills, ultimate, learnable, fromLegacy, spPool } from '../js/skillsv2/catalog.js';
import { dupAudit, similarity } from '../js/skillsv2/dupaudit.js';
import { EXPECT } from '../js/skillsv2/validate.js';
import { JOB_SKILLS } from '../js/online/jobskills.js';
import { ATTACK_DMG_MUL, VIS, STATUSES } from '../js/skillsv2/catalog/common.js';
import { catalogJson, inventoryCsv, inventory } from '../tools/skillsv2_export.mjs';

const v = validate();
ok('validator: no errors', v.errors.length === 0, v.errors.slice(0, 8));
ok('duplicate audit passes', v.dup.ok, v.dup.fails.slice(0, 8));
ok('no two skills of one job share more than 7 of the 10 components', v.dup.worstJob <= 7, v.dup.worstJob);
console.log(`      (duplicate audit: ${v.dup.pairs.job} same-job pairs, ${v.dup.pairs.cls} same-class, ${v.dup.pairs.cross} cross-class; ${v.dup.warns.length} warnings, ${v.dup.evolutions.length} evolutions)`);

// ---- the brief's counts (section 3)
ok('226 skills', SKILLS.length === 226, SKILLS.length);
ok('ids are unique', BY_ID.size === SKILLS.length);
ok('20 jobs (4 classes x 5 tiers)', new Set(SKILLS.map((r) => r.class + r.job_tier)).size === 20);
ok('16 ultimates (none in tier 1)', SKILLS.filter((r) => r.slot === 'ult').length === EXPECT.ultimates && !jobSkills('warrior', 1, 'ult').length);
ok('20 mobility skills, one per job', SKILLS.filter((r) => r.slot === 'mob').length === 20);
ok('120 regular core (3 classes x 5 x 8)', SKILLS.filter((r) => r.slot === 'core' && r.class !== 'wizard').length === 120);
ok('70 wizard core (5 x 7 Damage + 5 x 7 Support)', SKILLS.filter((r) => r.slot === 'core' && r.class === 'wizard').length === 70
  && [1, 2, 3, 4, 5].every((t) => jobSkills('wizard', t, 'core').filter((r) => r.path === 'damage').length === 7));

// ---- Roy's rules (05.11)
const atk = SKILLS.filter((r) => r.slot === 'core' && r.damage_or_heal_scaling?.beu_per_target && r.traits.timing !== 'summon');
ok('non-ultimate attacks have no cooldown', atk.every((r) => r.cooldown.seconds === 0), atk.filter((r) => r.cooldown.seconds).map((r) => r.skill_id));
ok('every attack carries the x0.8 attack rule in its formula', atk.every((r) => r.damage_or_heal_scaling.formula.includes(`x ${ATTACK_DMG_MUL}`)));
const sup = SKILLS.filter((r) => r.slot === 'core' && ['Buff', 'Heal', 'Shield'].includes(r.category));
ok('buffs, heals and shields keep a cooldown', sup.every((r) => r.cooldown.seconds > 0), sup.filter((r) => !(r.cooldown.seconds > 0)).map((r) => r.skill_id));
ok('ultimates keep a cooldown', SKILLS.filter((r) => r.slot === 'ult').every((r) => r.cooldown.seconds >= 90));
ok('nothing unlocks before level 10 (Charge stays the only one)', SKILLS.every((r) => r.unlock_level >= 10));
ok('no skill gives mana (only basic blows do)', SKILLS.every((r) => !r.status_effects.some((s) => s.status === 'mana') && !/restores? mana|gives? mana/i.test(r.balance_notes)));
ok('every record has all section-12 fields', SKILLS.every((r) => ['skill_id', 'name', 'class', 'job_tier', 'unlock_level', 'category', 'target_type', 'role', 'range_and_area', 'cast_time', 'cooldown', 'resource_cost', 'duration', 'damage_or_heal_scaling', 'buff', 'status_effects', 'stacking_rules', 'skill_tree_requirements', 'animation_spec', 'vfx_spec', 'sfx_spec', 'icon_spec', 'balance_notes'].every((k) => k in r)));
ok('names in he / en / es', SKILLS.every((r) => r.name.he && r.name.en && r.name.es && /[֐-׿]/.test(r.name.he)));
ok('buff visuals come from the framework (buffvfx.js KINDS)', SKILLS.filter((r) => r.buff).every((r) => VIS.includes(r.buff.vis)));
ok('statuses come from the registry', SKILLS.every((r) => r.status_effects.every((s) => STATUSES.includes(s.status))));

// ---- the audit itself catches a duplicate (a self-test: clone a skill with only its name changed)
const a = SKILLS[0], clone = { ...a, skill_id: 'zz_clone', traits: { ...a.traits } };
ok('the duplicate audit fails a cloned skill', !dupAudit([a, clone]).ok && similarity(a, clone).n === 10);

// ---- runtime helpers
ok('the wizard ultimate resolves to her major path', ultimate('wizard', 3, 'support').variant === 'support' && ultimate('wizard', 3, 'damage').name.en !== ultimate('wizard', 3, 'support').name.en);
ok('learnable grows with level', learnable('warrior', 2, 45).length < learnable('warrior', 2, 79).length);
ok('legacy ids resolve', fromLegacy('stoneskin')?.skill_id === 'war1_stoneskin', fromLegacy('stoneskin')?.skill_id);
ok('the skill-point pool covers at least half of a job', [['warrior', 1], ['wizard', 3]].every(([c, t]) => {
  const cost = jobSkills(c, t, 'core').reduce((s, r) => s + r.skill_tree_requirements.sp_cost, 0), pool = spPool(c, t, t);
  return pool >= cost / 2 && pool < cost;
}));

// ---- the inventory: every existing skill has a verdict
const inv = inventory().slice(1);
ok('inventory lists every existing job skill + Charge', inv.length === Object.keys(JOB_SKILLS).length + 1, inv.length);
ok('every verdict is Keep / Rewrite / Remove / Replace with a reason', inv.every((r) => ['Keep', 'Rewrite', 'Remove', 'Replace'].includes(r[8]) && r[11].length > 20));
ok('Replace and Rewrite point at a real v2 skill', inv.filter((r) => /Replace|Rewrite/.test(r[8])).every((r) => BY_ID.has(r[9])));
ok('Mana Font is removed (gives mana)', inv.find((r) => r[0] === 'mag_mana_font')?.[8] === 'Remove');

// ---- the exported files are current (node tools/skillsv2_export.mjs)
const doc = (f) => { try { return readFileSync(path.join(ROOT, 'Documentation/skills-v2', f), 'utf8'); } catch { return ''; } };
ok('Documentation/skills-v2/catalog.json is current', doc('catalog.json') === catalogJson());
ok('Documentation/skills-v2/inventory.csv is current', doc('inventory.csv') === inventoryCsv());

const { pass, fail } = tally();
console.log(`\nskillsv2_catalog: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
