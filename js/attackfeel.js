// The feel of a basic blow by job and phase (recovered from the published v1.121126 bundle): each weapon style's job and its
// motion profile, how fast she turns toward her aim in each phase of a blow, the mastery stance's costs, the roll's stamina
// cost, the attack input queue and which actions may cut into which phases. Pure data and small functions (entities.js reads
// them).
import { ATK_WALK_MELEE, ATK_WALK_RANGED } from './catalog.js';
import { FAMILY } from './impact.js'; // (as in v1.121126: imported, unused)

// the phase of a blow at time t (a fraction of the move m): before the first hit, through the hits, the follow-through up
// to chainAt, then the recovery
export function phaseOf(m, t, chainAt) {
  const h = m.h, a = h[0][0] - .1, b = h[h.length - 1][0];
  return t < a ? 'startup' : t <= b ? 'active' : t <= (chainAt ?? b + .12) ? 'followThrough' : 'recovery';
}

const JOB_OF = { blade: 'warrior', twohand: 'warrior', dual: 'warrior', polearm: 'warrior', spear: 'warrior', dagger: 'rogue', dagger2: 'rogue', bow: 'archer', greatbow: 'archer', bowmelee: 'archer', wand: 'mage', staff: 'mage' };
export const MOTION = Object.freeze({
  warrior: Object.freeze({ speed: 1, accel: 1, brake: 1, turn: 1, look: 'grounded: planted feet, weight transfer, torso rotation' }),
  rogue: Object.freeze({ speed: 1, accel: 1.18, brake: 1.15, turn: 1.2, look: 'agile: low centre, quick starts and pivots, compact strikes' }),
  archer: Object.freeze({ speed: 1, accel: 1, brake: 1, turn: 1, look: 'mobile with the bow lowered, steady while drawing' }),
  mage: Object.freeze({ speed: 1, accel: 1, brake: 1, turn: 1, look: 'graceful, controlled, stable casting silhouette' }),
});
// turning toward the aim during a blow: k (the ease), the rate per phase, her walk during a blow, and the snap below which she
// just faces the aim
export const FACE = Object.freeze({ k: 26, turn: Object.freeze({ startup: 16, active: 3.5, followThrough: 6, recovery: 11 }), walkMelee: ATK_WALK_MELEE, walkRanged: ATK_WALK_RANGED, snapBelow: .06 });
const STYLE_FEEL = Object.freeze({
  blade: { body: 'blade', turn: 1, mass: 'medium' }, twohand: { body: 'twohand', turn: .72, mass: 'heavy' }, dual: { body: 'dual', turn: 1.05, mass: 'medium' },
  polearm: { body: 'polearm', turn: .82, mass: 'long' }, spear: { body: 'spear', turn: .9, mass: 'long' }, dagger: { body: 'dagger', turn: 1.25, mass: 'light' },
  dagger2: { body: 'dual', turn: 1.2, mass: 'light' }, staff: { body: 'staff', turn: .9, mass: 'long' }, wand: { body: 'wand', turn: 1.1, mass: 'light' },
  bow: { body: 'bow', turn: 1, mass: 'light' }, greatbow: { body: 'greatbow', turn: .85, mass: 'medium' }, bowmelee: { body: 'bowmelee', turn: 1, mass: 'light' },
});
// the mastery stance (a two-handed weapon with a shield): slower turns and walk in a blow, a dearer roll
export const MASTERY = Object.freeze({ turn: .75, walk: .8, roll: 1.25 });
const ROLL_COST = 22;
// Roy 06.12 (CAMPAIGN ONLY: "the roll should cost half the STAMINA"): camp = true (entities.js, not online) halves it: 11, mastery 14
export const CAMP_ROLL_MUL = .5;
export const rollCost = (stance, camp = false) => Math.round(ROLL_COST * (stance === 'mastery' ? MASTERY.roll : 1) * (camp ? CAMP_ROLL_MUL : 1));
export const turnRate = (style, phase, stance = null) => (FACE.turn[phase] ?? FACE.turn.recovery) * (STYLE_FEEL[style]?.turn ?? 1) * (stance === 'mastery' ? MASTERY.turn : 1);
export const jobOfStyle = (style) => JOB_OF[style] || 'warrior';
export const motionOf = (job) => MOTION[job] || MOTION.warrior;
// the attack press: one at most, taken only when the next blow may start, kept window s while a roll / drink / skill holds her.
// atkqueue (Roy 19.11): presses made while a blow is in progress are dropped, never queued (was: up to 4 queued in a swing)
export const ATK_QUEUE = Object.freeze({ max: 1, window: .15 });
// the phases of a blow each action may cut into
const CANCEL = Object.freeze({
  dodge: Object.freeze(['startup', 'active', 'followThrough', 'recovery']),
  skill: Object.freeze(['startup', 'active', 'followThrough', 'recovery']),
  guard: Object.freeze(['followThrough', 'recovery']),
  attack: Object.freeze(['followThrough', 'recovery']),
  charge: Object.freeze([]),
  hitTaken: Object.freeze(['startup', 'active', 'followThrough', 'recovery']),
});
export const canCancel = (action, phase, charged = false) => charged && (action === 'guard' || action === 'attack') ? false : !!CANCEL[action]?.includes(phase);
