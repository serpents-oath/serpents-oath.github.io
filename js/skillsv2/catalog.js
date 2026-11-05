// SKILLS V2: the catalog loader (brief 12, 14 step 4). One data-driven table of every job skill: 226 records, each with the
// full field set of the brief's section 12, assembled from the four class files (js/skillsv2/catalog/*.js) and indexed for the
// runtime (by id, job, tier, path, legacy id). Pure: node, the tests and the browser all read the same module.
// The game does NOT read this table yet: js/skillsv2/flags.js keeps the old skills live until the class packages wire it
// (Documentation/skills-v2/MIGRATION.md). validate() is the gate every package runs before it lands.
import { WARRIOR } from './catalog/warrior.js';
import { ROGUE } from './catalog/rogue.js';
import { ARCHER } from './catalog/archer.js';
import { WIZARD, WIZ_CALLINGS, wizTitle } from './catalog/wizard.js';
import { validateCatalog } from './validate.js';
import { dupAudit } from './dupaudit.js';
import { SP_LADDER, SP_POOL } from './catalog/define.js';

export const CATALOG_VERSION = 1;
export const SKILLS = Object.freeze([...WARRIOR, ...ROGUE, ...ARCHER, ...WIZARD].map((r) => Object.freeze(r)));
export const BY_ID = new Map(SKILLS.map((r) => [r.skill_id, r]));
// legacy id (js/online/jobskills.js) -> the v2 record that carries it on (Documentation/skills-v2/inventory.csv has the rest)
export const BY_LEGACY = new Map(SKILLS.flatMap((r) => r.legacy_ids.map((l) => [l, r])));

export const skill = (id) => BY_ID.get(id) || null;
export const fromLegacy = (id) => BY_LEGACY.get(id) || null;
// every record of one job ('warrior' | 'rogue' | 'archer' | 'wizard', tier 1-5), optional slot filter ('core' | 'mob' | 'ult')
export const jobSkills = (cls, tier, slot) => SKILLS.filter((r) => r.class === cls && r.job_tier === tier && (!slot || r.slot === slot));
// the wizard's split (Roy 05.11, catalog/wizard.js): job 1 is shared; from job 2 a core skill belongs to one calling only.
// pathOpen(rec, major): may a hero of that calling ('damage' | 'support'; null = not chosen yet) ever learn it?
export const pathOpen = (r, major) => !r || r.class !== 'wizard' || r.slot !== 'core' || r.job_tier < 2 || (!!major && r.path === major);
// what a hero of this class can learn at this level and tier (tiers below hers included: jobs are cumulative); the wizard only
// her own calling's skills from job 2 (major: 'damage' | 'support')
export const learnable = (cls, tier, lvl, major = null) => SKILLS.filter((r) => r.class === cls && r.job_tier <= tier && r.unlock_level <= lvl && pathOpen(r, major));
export { WIZ_CALLINGS, wizTitle };
// the ultimate of a job, resolved to the variant her calling IS (wizard: 2a-5a the damage ultimate, 2b-5b the support one)
export function ultimate(cls, tier, major) {
  const u = jobSkills(cls, tier, 'ult')[0]; if (!u) return null;
  return u.variants && major && u.variants[major] ? { ...u, ...u.variants[major], variant: major } : u;
}
// the tree's points (TREE.md): what a job's nodes cost, and what the hero has to spend in it
export const spCost = (id) => skill(id)?.skill_tree_requirements.sp_cost ?? 0;
export function spPool(cls, tier, heroTier) {
  const p = cls === 'wizard' ? SP_POOL.wizard : SP_POOL.regular;
  return p.tier + (heroTier > tier ? p.veteran : 0);
}
export { SP_LADDER, SP_POOL };

// the gate: schema + rules + counts, and the duplicate audit (tests/skillsv2_catalog.mjs runs it)
export function validate() {
  const errors = validateCatalog(SKILLS), dup = dupAudit(SKILLS);
  return { ok: !errors.length && dup.ok, errors, dup };
}
