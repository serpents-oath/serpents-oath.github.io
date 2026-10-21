// Round 28 (Roy): the shared numbers of the 1-100 progression, so every system (items, monsters, drops, story) reads one source.
// Read /home/claude/r28/SPEC.md (copied to the repo root as PROGRESSION.md) for the whole design.
export const MAX_LEVEL = 100;
export const LVL_GROWTH = 1.07; // per level: what a level-matched weapon is worth, and what a monster's hide is worth

// the three grades every weapon and every piece of gear exists in
export const GRADES = [
  { id: 'normal', rarity: 'common', mul: 1, stats: 1, specials: 0, he: '', en: '' },
  { id: 'epic', rarity: 'epic', mul: 1.4, stats: 1.35, specials: 1, he: 'מעולה', en: 'Masterwork' },
  { id: 'legendary', rarity: 'legendary', mul: 1.95, stats: 1.8, specials: 2, he: 'גיבורי', en: 'Heroic' },
];
export const gradeIndex = (rarity) => (rarity === 'legendary' ? 2 : rarity === 'epic' ? 1 : 0); // 'rare' (round 1-27) folds into normal

// a normal-grade, speed-1 one-hander of item level L (other styles scale from it by their own factor, weapons.js)
export const weaponDmgRef = (L) => 11 * Math.pow(LVL_GROWTH, Math.max(0, L - 1));
// the hero's own growth (rpg.js statsFor): power 1 + .06 (L-1); a level-matched Normal weapon at L must kill a level-L monster
// in the same time at every level, so a monster's hit points grow as weapon x power:
export const monsterHpMul = (L) => Math.pow(LVL_GROWTH, Math.max(0, L - 1)) * (1 + .06 * Math.max(0, L - 1));

// how many levels each chapter's wild monsters and story fights are fixed at (the player is NOT followed up any more:
// arriving under-levelled hurts). Index: g.stage (chapters finished). Entries past ch4 are the (not yet built) later chapters.
export const CHAPTER_LEVEL = [1, 3, 6, 10, 14, 30, 44];
