// AGGRESSION BY LEVEL (Roy 09.11, branch lvl51): "decide from which level monsters are more aggressive, check how it is in MapleStory and do the same."
// The MapleStory pattern, as the model (not a quote): the first monsters (Maple Island, snails and mushrooms, level 1-10) never start a fight, they
// answer a blow; the ordinary field monsters of the mainland (from about the first job, level ~10-12) notice you on sight within a small radius,
// and the radius and how long they chase grow with their level up to a cap; cave and dungeon monsters are one step more aggressive and faster to
// notice; elites and bosses keep their own always-on AI (this table never touches a boss: online/mobs.js exempt()).
// ONE small table; online/mobs.js sightOf and leashOf read it (online only, as MOB_RULES: the campaign's monsters already see on sight and stay so).
// The rest of the fight (leash home, de-aggro at 2.6 x the radius, touch contact, hit-aggro and the pack's call) is unchanged, so a new player is never
// trapped: under level 10 nothing chases her unless she struck it or stands on it.
// Off with ?lvl51=0 / the pref cityLevels: then online/mobs.js has its old rule (passive under 30, a ramp to 40).
import { lvl51On } from './cityprofile.js';

// from: first level of the row; k: sight radius as a share of the body's aggro radius (0: never by sight); leash: x the follow distance
export const AGGR = [
  { from: 1, k: 0, leash: 1, name: 'passive until hit' },
  { from: 10, k: .3, leash: 1, name: 'wary: on sight, very small radius' },
  { from: 12, k: .5, leash: 1, name: 'on sight, small radius' },
  { from: 20, k: .65, leash: 1, name: 'on sight' },
  { from: 30, k: .85, leash: 1.05, name: 'on sight, wide' },
  { from: 40, k: 1, leash: 1.1, name: 'full radius' },
  { from: 80, k: 1.1, leash: 1.15, name: 'wide radius, long chase' },
  { from: 160, k: 1.2, leash: 1.2, name: 'cap' },
];
export const rowOf = (level, cave = false) => {
  let i = 0; const L = Math.max(1, level | 0);
  for (let j = 0; j < AGGR.length; j++) if (L >= AGGR[j].from) i = j;
  return AGGR[Math.min(AGGR.length - 1, i + (cave && i > 0 ? 1 : 0))]; // (a cave: one row up; the passive row stays passive)
};
export const sightK = (level, cave = false) => rowOf(level, cave).k;
export const leashK = (level, cave = false) => rowOf(level, cave).leash;
// the caves: a step more aggressive (the row above, and the body's radius x aggroK), and fuller (more: x the hall counts by the cave's tier 1..5)
export const CAVE = {
  on: lvl51On, aggroK: 1.15,
  more: (tier) => (tier <= 2 ? 1.5 : tier === 3 ? 1.45 : 1.4),
};
