// SKILLS V4: the level curve (coordinator 16.11: "v4 deals ~1.4x / 2.2x / 2.8x today's damage at ~250; add the per-tier /
// per-job knobs in the v4 registry formula so that, with today's on-level weapon, v4 damage per class follows today's curve at
// every level"). Pure (node, the tools and the browser read it).
// A v4 skill's k = tierK(level, tier) x JOB_MUL[job] x v4K(job, level, path) (registry.js entryOf). jobt1data.js JOB_MUL and
// tierK are not touched.
// The knob is set by HER level, not by the skill's tier: v4's lower-tier skills, with the mana a higher level gives, already
// reach a higher tier's target (a knob by the skill's own tier, as today's job tables have, would have to fall to nothing for
// the new tier's skills to stay on the curve, and nobody would cast them). By her level every skill of her kit keeps the
// strength against the others its entry gives (the new tier's skills stay the strongest), and the kit as a whole follows the
// curve. One knob per job a level (10 ... 300, curvedata.js: a skill unlocks at a level of its own, and each step of the kit is
// met where it happens); her level alone sets it, so each level is tuned on its own and the kit sits on the curve there.
// The target: single target in game play, the rogue on today's rogue at that level (tools/jobsim_all.mjs play, BEU a second
// before the weapon), the other classes on the rogue's boss DPS (with each class's weapon) times ROLE.boss below (Roy 16.11:
// the archer as strong as the rogue at bosses, the wizard <= .90, the warrior <= .80, very tanky). Tuned with the rotation sim
// over the authored kits (mana, blessings kept up, the ultimate on its cooldown): tools/skillsv4_roles.mjs --tune.
// The wizard's support calling (Asclepius, its own skills of tiers 2-5): x SUPPORT_K of the skill's tier, today's Asclepius /
// Hecate ratio (magedata TIER_MUL), and x CALLING_K of her level (below, the role rule).
import { ROLE } from './decisions.js';
import { FIRST, V4_K, AOE_K, CALLING_K } from './curvedata.js';
export { ROLE, V4_K, AOE_K, CALLING_K };
export const KNOT = V4_K.rogue.map((_, i) => FIRST + i); // (10 ... 300: one knob a level)
export const SUPPORT_K = { 2: .74 / 1.10, 3: .63 / .80, 4: .48 / .61, 5: .31 / .40 };
// THE ROLE RULE (Roy 16.11 18:27: "the archer and the rogue must be the strongest against bosses, but less good at AOE ... the
// attacks that are specifically good against bosses are SINGLE TARGET attacks"; the targets: decisions.js ROLE). At every level,
// with the class's best weapon (tools/weapons200_sim.mjs tableB 'after'): solo boss DPS (the single-target rotation, blessings
// kept up) relative to the top, archer = rogue = 1 (within 5% of each other), the damage wizard <= .90, the warrior <= .80, the
// support wizard .75; clearing ROLE.foes foes: the damage wizard and the warrior on top, the archer and the rogue <= .75 of them.
// The knobs, all by HER level: V4_K is the single-target knob (the rogue's stays on today's rogue, the others are set on the
// rogue's boss DPS x ROLE.boss); AOE_K the multi-target one: a v4 cast deals its damage in full on the first foe it strikes and
// AOE_K of it on every other foe (skillcore.js strike / dot, the entry's crowdK), so a boss alone never feels it: 1 for the
// wizard and the warrior (more where their clear needs it), below 1 for the archer and the rogue (the rule takes from them
// only). SUPPORT_K (by the skill's tier, today's Asclepius / Hecate ratio) and CALLING_K (on every wizard skill she casts in the
// support calling, the shared job-1 ones too: they would otherwise give her the damage calling's strength) put the support
// calling at ROLE.boss.support. The archer's boss strength is this curve's alone (weapons200/rules.js ARCHER_BOSS stays 1: one
// owner, no double boost). Tuned together by tools/skillsv4_roles.mjs --tune --write (rerun it when a kit or the weapons'
// factors change); tests/skillsv4_roles.mjs checks the order at every level.
const atLevel = (v, L) => { const x = Math.min(v.length - 1, Math.max(0, (+L || FIRST) - FIRST)), i = Math.floor(x), f = x - i; return f && i + 1 < v.length ? v[i] + (v[i + 1] - v[i]) * f : v[i]; };
// the knob at level L of job `job` (Salmon Toss: her active job); path: the skill's calling ('support' | 'damage' | null);
// calling: her wizard calling ('asclepius' = support)
export function v4K(job, L, tier = 1, path = null, calling = null) {
  const v = V4_K[job]; if (!v) return 1;
  let k = atLevel(v, L);
  if (job === 'mage' && path === 'support') k *= SUPPORT_K[tier] ?? 1;
  if (job === 'mage' && (path === 'support' || (path == null && calling === 'asclepius'))) k *= atLevel(CALLING_K, L);
  return k;
}
// a v4 cast's damage on every foe after the first it strikes (AOE_K at her level)
export const crowdK = (job, L) => (AOE_K[job] ? atLevel(AOE_K[job], L) : 1);
