// MONSTER SIZE +10% (Roy 09.11, branch lvl51): "enlarge the monsters a little (by about 10%)".
// Every regular monster (campaign and online, every species, normal and elite, leaders) is built SIZE_K times bigger: the model (entities.js Enemy
// baseScale), its body height (T.height: the name plate and the health bar sit on it, the hit effects aim at it) and its radius (the hit radius, how
// close it stands, its shadow). Hit points, blows, EXP, speed and reach are NOT changed. The knock-back class (knockback.js reads T.kbH ?? T.height) keeps
// the UNSCALED height, so the bodies' light / heavy classes do not move.
// Not scaled: the bosses (T.boss / T.bossScale: each has its own arena-fitted scale, not one constant), the Stone Knights (protected), the named giants,
// the boss caves' keepers, the Mormo and the managers' kinds (their own classes build themselves: only a plain Enemy is boosted, see entities.js).
// A type is boosted once (T.sizeK marks it: a bestiary row made from a boosted body keeps the mark and is not boosted twice).
import { lvl51On } from './cityprofile.js';

export const SIZE_K = 1.1;
export const exemptType = (T) => !!(T.boss || T.bossScale || T.mimic || T.stone);
export function boostType(T) {
  if (!T || T.sizeK != null) return T?.sizeK || 1;
  if (!lvl51On() || exemptType(T)) { T.sizeK = 1; return 1; }
  T.kbH = T.kbH ?? T.height ?? 1.8; // (knock-back classes by the body as it was)
  if (T.height != null) T.height *= SIZE_K;
  if (T.radius != null) T.radius = +(T.radius * SIZE_K).toFixed(3);
  if (T.hy != null) T.hy *= SIZE_K;
  T.sizeK = SIZE_K;
  return SIZE_K;
}
