// SKILLS V4: the level curve (coordinator 16.11: "v4 deals ~1.4x / 2.2x / 2.8x today's damage at ~250; add the per-tier /
// per-job knobs in the v4 registry formula so that, with today's on-level weapon, v4 damage per class follows today's curve at
// every level"). Pure (node, the tools and the browser read it).
// A v4 skill's k = tierK(level, tier) x JOB_MUL[job] x v4K(job, level, path) (registry.js entryOf). jobt1data.js JOB_MUL and
// tierK are not touched.
// The knob is set by HER level, not by the skill's tier: v4's lower-tier skills, with the mana a higher level gives, already
// reach a higher tier's target (a knob by the skill's own tier, as today's job tables have, would have to fall to nothing for
// the new tier's skills to stay on the curve, and nobody would cast them). By her level every skill of her kit keeps the
// strength against the others its entry gives (the new tier's skills stay the strongest), and the kit as a whole follows the
// curve. One knob per job every 10 levels (10 ... 280) and at 25 / 115 / 175, straight lines between them (no jump at a tier's first
// level); her level alone sets it, so each knot is tuned on its own and the kit sits on the curve there.
// The target: single target in game play (BEU a second, before the weapon), today's job of that class at that level
// (tools/jobsim_all.mjs play) times the class's role share (Roy 16.11: the warrior weaker against a boss and very tanky, the rogue
// the most damage with the least health, the archer close behind, the wizard's damage in her cheap magic attack): rogue 1,
// archer .92, wizard .95, warrior .82. Tuned with the rotation sim over the authored kits (mana, blessings kept up, the
// ultimate on its cooldown); the wizard's from 150 on are tuned on the kit authored so far (jobs 1-3): retune when batch 8 lands.
// The wizard's support calling (Asclepius, its own skills of tiers 2-5): x SUPPORT_K of the skill's tier, today's Asclepius /
// Hecate ratio (magedata TIER_MUL), until batches 9-10 are authored and tuned on their own.
export const KNOT = [10, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 110, 115, 120, 130, 140, 150, 160, 170, 175, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280];
export const V4_K = {
  warrior: [.762, .654, .614, .572, .844, .576, .632, .611, .435, .427, .446, .473, .523, .552, .502, .483, .432, .416, .436, .457, .475, .464, .467, .394, .38, .41, .446, .401, .403, .393, .392],
  archer: [.842, .656, .604, .563, .629, .553, .477, .436, .367, .361, .417, .376, .381, .366, .395, .39, .277, .311, .36, .354, .35, .309, .27, .279, .292, .291, .301, .299, .274, .265, .269],
  rogue: [.962, .701, .887, .78, .729, .807, .75, .699, .556, .511, .512, .503, .507, .531, .515, .421, .417, .421, .408, .428, .446, .476, .415, .424, .41, .404, .425, .392, .358, .345, .36],
  mage: [.945, .581, .502, .467, .504, .488, .317, .334, .205, .194, .202, .216, .227, .256, .243, .255, .215, .209, .214, .214, .211, .228, .166, .17, .173, .189, .192, .208, .226, .241, .257],
};
export const SUPPORT_K = { 2: .74 / 1.10, 3: .63 / .80, 4: .48 / .61, 5: .31 / .40 };
// the knob at level L of job `job` (Salmon Toss: her active job); path: the skill's calling ('support' | 'damage' | null)
export function v4K(job, L, tier = 1, path = null) {
  const v = V4_K[job]; if (!v) return 1;
  let k;
  if (L <= KNOT[0]) k = v[0];
  else if (L >= KNOT[KNOT.length - 1]) k = v[v.length - 1];
  else { let i = 1; while (KNOT[i] < L) i++; const a = KNOT[i - 1], b = KNOT[i]; k = v[i - 1] + (v[i] - v[i - 1]) * (L - a) / (b - a); }
  return job === 'mage' && path === 'support' ? k * (SUPPORT_K[tier] ?? 1) : k;
}
