// Roy 08.11 ("MANA must grow with levels, and HP too, do it like MapleStory, compare it to wizard / warrior / rogue / archer"):
// max health and mana by JOB, in one pure file (no imports): pacing.js heroStats reads it, rpg.js Hero.stats passes the job in
// (online: the active job, js/online/stats.js; the campaign has no job, so it keeps the neutral blend), potions.js reads the
// class average to size the flat draughts, tests/vitals.mjs and docs/vitals/growth.md print the tables.
//
// THE MODEL (MapleStory's feel, in this game's HP scale). In MapleStory a level gives a warrior about 22-24 HP and 4 MP, a
// magician about 10-12 HP and 18-22 MP, an archer / thief in between (an archer a little less HP, a thief a little more).
// Here a level gave everybody 18 HP and 8 MP (pacing.js heroStats). The monsters' blow follows the NEUTRAL max HP
// (pacing.js monsterDmgLevel), so the four jobs' HP slopes average 18.25 (the old 18 within 1.4%): the balance the pacing
// model and the bosses were written for stays where it was, and the jobs differ around it. Only the wizard has LESS health
// than before (and says so, docs/vitals/growth.md); nobody has less mana than before.
//
//   job        HP / level   MP / level      (neutral, today, before a job: 18 / 8)
//   warrior       23            8            high HP; MP the same as before (a warrior is never below today's mana)
//   rogue         19           11
//   archer        18           12            health as before, more mana
//   mage (wizard) 13           24            low HP, a deep mana pool
//
// Before a job is chosen (levels 1-9 online, and the whole campaign, which has no job) the hero is the NEUTRAL blend: exactly
// the old 100 + 18 (L-1) HP and 50 + 8 (L-1) MP. A job takes hold at JOB_LEVEL (10, the first advancement): from there each
// level adds the job's own slope instead of the neutral one, so choosing a job never makes the pools jump:
//     maxHp(L, job) = neutralHp(L) + (hpSlope(job) - 18) x max(0, L - 9)
//     maxMp(L, job) = neutralMp(L) + (mpSlope(job) - 8)  x max(0, L - 9)
// Roy 10.11 ("give a bit more mana each level, it's still a little tough and needs far too many potions"): every MP
// slope above went up by about a quarter: neutral 8 -> 10, warrior 8 -> 10, rogue 11 -> 14, archer 12 -> 15, mage 24 -> 30
// (the formulas below use the new values; the flat mana draughts, sized on meanMp in potions.js, grow with it).
export const JOB_LEVEL = 10;
export const NEUTRAL = Object.freeze({ hp0: 100, hpPer: 18, mp0: 50, mpPer: 10 });
export const JOBS = Object.freeze({
  warrior: { hpPer: 23, mpPer: 10 },
  rogue: { hpPer: 19, mpPer: 14 },
  archer: { hpPer: 18, mpPer: 15 },
  mage: { hpPer: 13, mpPer: 30 },
});
export const JOB_LIST = Object.freeze(['warrior', 'rogue', 'archer', 'mage']);
export const neutralHp = (L) => NEUTRAL.hp0 + (L - 1) * NEUTRAL.hpPer;
export const neutralMp = (L) => NEUTRAL.mp0 + (L - 1) * NEUTRAL.mpPer;
const since = (L) => Math.max(0, L - (JOB_LEVEL - 1));
export function maxHpFor(L, job) { const J = JOBS[job]; return neutralHp(L) + (J ? (J.hpPer - NEUTRAL.hpPer) * since(L) : 0); }
export function maxMpFor(L, job) { const J = JOBS[job]; return neutralMp(L) + (J ? (J.mpPer - NEUTRAL.mpPer) * since(L) : 0); }
// the average of the four jobs (what a flat draught is sized against, potions.js)
export const meanHp = (L) => JOB_LIST.reduce((a, j) => a + maxHpFor(L, j), 0) / JOB_LIST.length;
export const meanMp = (L) => JOB_LIST.reduce((a, j) => a + maxMpFor(L, j), 0) / JOB_LIST.length;

// Mana flows back: 0.5 x (1.1 + 0.05 L + gear) a second as before (entities.js), plus this share of the max a second, so a
// big pool (a wizard's) is not a 5-minute wait. 0.2% of the max: a warrior at level 100 gets +1.7 /s on 3.05, a wizard +4.0.
export const MP_REGEN_PCT = .002;
