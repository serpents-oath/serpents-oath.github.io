// SKILLS V2: writes the two data deliverables from the catalog module (never by hand):
//   Documentation/skills-v2/catalog.json   every v2 record, the full field set of the brief's section 12
//   Documentation/skills-v2/inventory.csv  every existing job skill (js/online/jobskills.js) + Charge, with its verdict
//                                          (Keep / Rewrite / Remove / Replace), the v2 id that carries it on, and why
// Run: node tools/skillsv2_export.mjs   (tests/skillsv2_catalog.mjs checks the files are current)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JOB_SKILLS } from '../js/online/jobskills.js';
import { SKILLS, BY_LEGACY, CATALOG_VERSION } from '../js/skillsv2/catalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'Documentation/skills-v2');

// the old skills no v2 record carries on, decided one by one (AUDIT.md "What goes")
export const UNMAPPED = {
  skill_015: ['Replace', 'war3_command', 'a counter-flip in tier 3 next to Riposte and Fated Reprisal: three counters in one class. Tier 3 gets Order to Strike as its tactical skill; the counter lives in war4_reprisal.'],
  war_ares_banner: ['Remove', '', 'a flat party damage banner: the same buff as War Cry of Ares (party power) at a later tier, and it would stack the party cap (partybuff.js PARTY_CAP .40).'],
  skill_014: ['Replace', 'war5_grapple', 'a second straight dash in tier 5 (Minotaur Charge already is one). The Nemean theme becomes a grab-and-swap control skill.'],
  zephyr: ['Remove', '', "a knock-back gust: the same peel as Backstep Shot (arc1_backstep) and a party haste that now belongs to the wizard's Winged Sandals."],
  arc_scatter_shot: ['Remove', '', 'a tier-1 cone of arrows: the same multi-target role as Ricochet Arrow (arc1_ricochet), in a job that needs a third single-target skill instead.'],
  chain: ['Replace', 'arc2_piercer', "a bouncing bolt: the bounce is already Ricochet Arrow's, and lightning is the tier-4 sun-and-storm job's (arc4_lightning). Tier 2 gets an armour-breaking shot."],
  skill_011: ['Replace', 'arc2_parthian', 'a jump-and-shoot that copied the Parthian shot; the two are merged into one skill.'],
  arc_eagle_eye: ['Remove', '', 'a passive crit buff with no decision in it (always on, no window); its role moves to Steady Aim (arc2_steady), which has a window and a cost.'],
  skill_054: ['Replace', 'arc3_crescent', 'a star-shower that read as the same ground volley as Rain of Arrows; tier 3 gets a curving moon arrow instead.'],
  skill_023: ['Replace', 'arc3_mob', "a leap with no damage in the core tree; it becomes the job's quest mobility move (Moonlit Vanish)."],
  skill_084: ['Replace', 'arc4_sunflare', 'a root that copied Rift Arrow (arc4_rift); the tier-4 control becomes a blinding sun-flare zone.'],
  dash: ['Replace', 'rog1_mob', "a plain no-damage dash in the core tree; dashing is the job's quest mobility move (Echidna's Slide), and tier 1 gets Slip Away as its escape."],
  skill_010: ['Replace', 'rog2_coat', 'a self buff with no visual identity; it becomes Coated Blades, the poison-on-hit window.'],
  skill_027: ['Replace', 'rog3_snare', 'a fire trail that copied Hydra\'s Venom (a damaging ground zone); tier 3 gets a trap instead.'],
  skill_079: ['Replace', 'rog3_ambush', 'an afterimage dash that copied Shadow Step; it becomes the tier-3 teleport ambush.'],
  skill_082: ['Remove', '', "a poison bloom: the third poison ground zone in the class (Hydra's Venom, Nightshade Garden)."],
  rog_talaria_dash: ['Replace', 'rog5_mob', "a tier-5 dash planned for the core tree; dashing belongs to the job's quest mobility (Courier's Recall)."],
  mag_mana_font: ['Remove', '', 'it gave mana. Roy 05.11: only basic blows give mana.'],
  heal_sun_dart: ['Replace', 'wiz2_coil', "a second basic-like damage dart on the Support path; the path's slot goes to a heal-over-time tether."],
  skill_071: ['Replace', 'wiz5_unmaking', 'a damage self-buff that stacked on Spell Echo (wiz5_echo); tier 5 gets a channelled beam instead.'],
};
// the wizard's basic spells and the class-less Charge stay exactly as they are, outside the catalog
const KEEP_OUTSIDE = (id, j) => j.basic ? ['Keep', '', "the wizard's basic spell for this tier and path: basic blows are not job skills (they give mana; Roy 05.11) and stay outside the catalog."] : null;

const csv = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

export function inventory() {
  const rows = [['legacy_id', 'class', 'tier', 'path', 'kind', 'name_en', 'name_he', 'exists_today', 'verdict', 'v2_id', 'v2_name_en', 'reason']];
  rows.push(['charge', 'all', 0, '', 'first skill', 'Charge', 'הסתערות', true, 'Keep', '', '', 'the one skill before level 10 (js/skillrules.js FIRST_SKILL); Roy 05.11 keeps it as is, outside the job catalog.']);
  for (const [id, j] of Object.entries(JOB_SKILLS)) {
    const kind = j.ult ? 'ultimate' : j.basic ? 'basic' : 'skill';
    let verdict, v2 = '', v2n = '', why;
    const rec = BY_LEGACY.get(id);
    if (rec) {
      v2 = rec.skill_id; v2n = rec.name.en;
      if (rec.legacy_ids.length > 1) {
        verdict = 'Replace'; const with_ = rec.legacy_ids.filter((x) => x !== id).join(', ');
        why = rec.slot === 'ult' ? `merged with ${with_} into one ultimate with a variant per major path (the brief's count: one ultimate per job).`
          : `merged with ${with_} into ${rec.name.en}: the two did the same job (brief 6, no duplicates).`;
      }
      else if (rec.name.en === j.name.en) { verdict = 'Keep'; why = `same concept and name; every number is re-derived by the v2 rules (BEU from cast time and reach, cooldown by Roy's rules), new animation, VFX and SFX specs.`; }
      else { verdict = 'Rewrite'; why = `reworked as ${rec.name.en}: ${(rec.balance_notes || '').split('. ')[0].replace(/\.$/, '')}.`; }
    } else {
      const u = UNMAPPED[id] || KEEP_OUTSIDE(id, j);
      if (!u) throw new Error(`inventory: ${id} has no verdict (add it to UNMAPPED)`);
      [verdict, v2, why] = u; v2n = v2 ? SKILLS.find((r) => r.skill_id === v2)?.name.en || '' : '';
      if (v2 && !v2n) throw new Error(`inventory: ${id} points at unknown ${v2}`);
    }
    rows.push([id, j.job === 'mage' ? 'wizard' : j.job, j.tier, j.path || '', kind, j.name.en, j.name.he, !!j.exists, verdict, v2, v2n, why]);
  }
  return rows;
}

export function catalogJson() {
  return JSON.stringify({ version: CATALOG_VERSION, generated_by: 'tools/skillsv2_export.mjs', count: SKILLS.length, skills: SKILLS }, null, 1) + '\n';
}
export const inventoryCsv = () => inventory().map((r) => r.map(csv).join(',')).join('\n') + '\n';

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'catalog.json'), catalogJson());
  writeFileSync(join(OUT, 'inventory.csv'), inventoryCsv());
  const inv = inventory().slice(1), by = {};
  for (const r of inv) by[r[8]] = (by[r[8]] || 0) + 1;
  console.log(`catalog.json: ${SKILLS.length} records; inventory.csv: ${inv.length} rows`, by);
}
