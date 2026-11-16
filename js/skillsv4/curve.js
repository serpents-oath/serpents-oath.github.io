// SKILLS V4: the level curve (coordinator 16.11: "v4 deals ~1.4x / 2.2x / 2.8x today's damage at ~250; add the per-tier /
// per-job knobs in the v4 registry formula so that, with today's on-level weapon, v4 damage per class follows today's curve at
// every level"). Pure (node, the tools and the browser read it).
// A v4 skill's k = tierK(level, tier) x JOB_MUL[job] x v4K(job, level, path) (registry.js entryOf). jobt1data.js JOB_MUL and
// tierK are not touched.
// The knob is set by HER level, not by the skill's tier: v4's lower-tier skills, with the mana a higher level gives, already
// reach a higher tier's target (a knob by the skill's own tier, as today's job tables have, would have to fall to nothing for
// the new tier's skills to stay on the curve, and nobody would cast them). By her level every skill of her kit keeps the
// strength against the others its entry gives (the new tier's skills stay the strongest), and the kit as a whole follows the
// curve. One knob per job every 5 levels (10 ... 280), straight lines between them (no jump at a tier's first
// level); her level alone sets it, so each knot is tuned on its own and the kit sits on the curve there.
// The target: single target in game play, the rogue on today's rogue at that level (tools/jobsim_all.mjs play, BEU a second
// before the weapon), the other classes on the rogue's boss DPS (with each class's weapon) times ROLE.boss below (Roy 16.11:
// the archer as strong as the rogue at bosses, the wizard <= .90, the warrior <= .80, very tanky). Tuned with the rotation sim
// over the authored kits (mana, blessings kept up, the ultimate on its cooldown): tools/skillsv4_roles.mjs --tune.
// The wizard's support calling (Asclepius, its own skills of tiers 2-5): x SUPPORT_K of the skill's tier, today's Asclepius /
// Hecate ratio (magedata TIER_MUL), and x CALLING_K of her tier (below, the role rule).
import { ROLE } from './decisions.js';
export const KNOT = Array.from({ length: 55 }, (_, i) => 10 + 5 * i); // (10, 15 ... 280: a skill unlocks every few levels)
export const V4_K = {
  warrior: [
    .96, .833, .8, .77, .703, .787, .746, .608, .749, .709, .748, .751, .699, .704,
    .575, .569, .561, .569, .616, .613, .656, .663, .708, .666, .624, .564, .532, .526,
    .51, .51, .49, .503, .497, .51, .526, .538, .52, .497, .546, .535, .452, .459,
    .443, .444, .483, .471, .495, .487, .458, .456, .422, .417, .412, .482, .443,
  ],
  archer: [
    1.272, 1.069, .942, .891, .809, .799, .719, .744, .844, .857, .844, .827, .783, .781,
    .728, .725, .743, .754, .843, .831, .616, .604, .59, .575, .552, .499, .483, .464,
    .433, .425, .455, .495, .499, .497, .492, .439, .43, .407, .406, .409, .399, .422,
    .411, .429, .432, .423, .4, .41, .42, .418, .399, .397, .42, .511, .461,
  ],
  rogue: [
    .962, .748, .701, .887, .78, .874, .729, .646, .807, .754, .75, .742, .699, .644,
    .556, .528, .511, .531, .512, .485, .503, .507, .531, .539, .515, .453, .421, .427,
    .417, .423, .421, .417, .408, .428, .446, .451, .476, .42, .415, .436, .424, .422,
    .41, .416, .404, .407, .425, .426, .392, .381, .358, .352, .345, .405, .36,
  ],
  mage: [
    .997, .771, .672, .635, .57, .544, .484, .499, .622, .606, .403, .439, .406, .386,
    .303, .292, .29, .289, .301, .293, .326, .315, .354, .333, .314, .291, .284, .307,
    .306, .291, .28, .281, .271, .297, .296, .295, .275, .269, .228, .234, .253, .247,
    .249, .235, .26, .257, .261, .274, .272, .268, .242, .234, .257, .297, .262,
  ],
};
export const SUPPORT_K = { 2: .74 / 1.10, 3: .63 / .80, 4: .48 / .61, 5: .31 / .40 };
// THE ROLE RULE (Roy 16.11 18:27: "the archer and the rogue must be the strongest against bosses, but less good at AOE ... the
// attacks that are specifically good against bosses are SINGLE TARGET attacks"). Per tier, with the class's best weapon of the
// tier (tools/weapons200_sim.mjs tableB 'after'): solo boss DPS (the single-target rotation, blessings kept up) relative to the
// top, archer = rogue = 1 (within 5% of each other), the damage wizard <= .90, the warrior <= .80, the support wizard below the
// damage one; clearing ROLE.foes foes: the damage wizard and the warrior on top, the archer and the rogue <= .75 of them.
// The knobs, all by HER level at the same knots: V4_K above is the single-target knob (the rogue's stays on today's rogue, the
// others are set on the rogue's boss DPS x ROLE.boss); AOE_K below is the multi-target one: a v4 cast deals its damage in full on
// the first foe it strikes and AOE_K of it on every other foe (skillcore.js strike / dot, the entry's crowdK), so a boss alone
// never feels it: 1 for the wizard and the warrior (more where their clear needs it), below 1 for the archer and the rogue (the
// rule takes from them only). SUPPORT_K (by the skill's tier, today's Asclepius / Hecate ratio) and CALLING_K (by her tier, on
// every wizard skill she casts in the support calling, the shared job-1 ones too: they would otherwise give her the damage
// calling's strength) put the support calling at ROLE.boss.support. Tuned together by tools/skillsv4_roles.mjs --tune (rerun it
// when the weapons' factors change); tests/skillsv4_roles.mjs checks the order.
export { ROLE }; // (decisions.js: the targets)
export const CALLING_K = { 1: 1, 2: 1.014, 3: .979, 4: .824, 5: .897 };
export const AOE_K = {
  warrior: [
    1, 1, 1, 1, 1, 1.067, 1.001, 1, 1, 1, 1, 1, 1.001, 1,
    1.02, 1.013, 1.039, 1.149, 1.076, 1.091, 1, 1, 1, 1.001, 1.001, 1.001, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.001,
    1, 1, 1.001, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
  ],
  archer: [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .265, .294, .329,
    .2, .2, .2, .2, .2, .2, .301, .38, .373, .347, .347, .381, .343, .316,
    .318, .29, .257, .262, .211, .22, .205, .27, .492, .482, .5, .48, .366, .459,
    .442, .549, .579, .557, .471, .375, .343, .317, .272, .241, .244, .218, .214,
  ],
  rogue: [
    1, 1, .399, .309, .242, .2, .212, .638, .578, .464, .47, .474, .469, .525,
    .482, .531, .527, .599, .516, .536, .58, .74, .767, .712, .739, .836, .831, .422,
    .384, .308, .264, .204, .2, .2, .204, .2, .263, .296, .339, .301, .253, .268,
    .277, .256, .309, .283, .246, .233, .285, .319, .278, .249, .301, .272, .249,
  ],
  mage: [
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1.001, 1, 1, 1, 1.044, 1.004, 1.001, 1.094, 1.001, 1.001, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1.001, 1, 1, 1.001, 1.001, 1, 1.001,
  ],
};
const atLevel = (v, L) => {
  if (L <= KNOT[0]) return v[0];
  if (L >= KNOT[KNOT.length - 1]) return v[v.length - 1];
  let i = 1; while (KNOT[i] < L) i++; const a = KNOT[i - 1], b = KNOT[i]; return v[i - 1] + (v[i] - v[i - 1]) * (L - a) / (b - a);
};
// the knob at level L of job `job` (Salmon Toss: her active job); path: the skill's calling ('support' | 'damage' | null);
// calling: her wizard calling ('asclepius' = support)
export function v4K(job, L, tier = 1, path = null, calling = null) {
  const v = V4_K[job]; if (!v) return 1;
  let k = atLevel(v, L);
  if (job === 'mage' && path === 'support') k *= SUPPORT_K[tier] ?? 1;
  if (job === 'mage' && (path === 'support' || (path == null && calling === 'asclepius'))) k *= CALLING_K[tierOfLevel(L)] ?? 1;
  return k;
}
// a v4 cast's damage on every foe after the first it strikes (AOE_K at her level)
export const crowdK = (job, L) => (AOE_K[job] ? atLevel(AOE_K[job], L) : 1);
const tierOfLevel = (L) => (L >= 200 ? 5 : L >= 150 ? 4 : L >= 80 ? 3 : L >= 40 ? 2 : 1);
