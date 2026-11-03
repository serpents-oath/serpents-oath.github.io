// BETA ONLINE JOBS: the skill economy, phase 1 (Roy 30.10, on the proposal fixes-3010/skill-economy/proposal.md and its last
// section "עדכונים מרועי"). ONLINE ONLY: read by the halls' trainers and the towns' priests (jobshops.js), the lessons
// (lessons.js) and the server's source table (tools/skill_sources.mjs -> the latest migration that refills it). Pure data and
// arithmetic: node imports it as it is (the tests, the tool), the browser the same file.
//
// Where each of the 217 job skills comes from (sourceOf / SOURCE), and what it costs:
//   oath     the first oath's gift (jobt1data.js FREE)                                     free
//   hall     every other job-1 skill: the hall's trainer sells it                           JOB1_PRICE(level), below
//   gift     the two skills of each advancement (jobs 2-5, the tier's own module)            free, on advancement day
//   mobility the job's move: the Herald's Road (mobility_quest.js), no gate (Roy)             free
//   priest   8 skills, 2 a job, defensive or utility: ONE priest in ONE town sells each       TEMPLE_PRICE x 3
//   ult      the ultimate of each tier: its (now ~2 h) trial, then the master / the trainer    TEMPLE_PRICE x 2
//   arrow    Golden Net / Plague Arrows: Teucer's gryphon / hydra arrow quests teach them      TEMPLE_PRICE x 1.5
//   lesson   everything else (112 skills): a lesson quest for each pair, then the trainer     TEMPLE_PRICE x 1.5
// (x1.5, x2, x3: rounded to 500, the proposal's rule.) There is NO play-time learning clock (Roy 30.10): the pace comes from the
// prices and the quests' length only. Above job 1 the hall sells nothing without its quest; a lesson not built yet (one not in
// LESSON_BUILT) is sold nowhere.
import { JOB_SKILLS } from './jobskills.js';
import { FREE } from './jobt1data.js';
import { FREE_WAR } from './jobs/warrior_data.js';
import { FREE_BY_TIER } from './jobs/archer_data.js';
import { FREE_T } from './jobs/rogue_data.js';
import { MOB } from './jobs/mobility_data.js';
import { TEMPLE_PRICE } from '../skillcat.js';
import { expFor, killExp, EXP_RATE } from '../pacing.js';

// ------------------------------------------------------------------------------------------- the income model
// The proposal's model (1.5), from the game's own drop and sell code (tests/skill_economy.mjs "model" checks each constant
// against the browser's modules):
//   coins     rpg.js lootFor: 60% of kills drop (2 + 1.2 L) x (0.6-1.4) drachmas, an elite x3; online x1.5 (shops.js ONLINE_COIN_MUL)
//   species   10 of the 99 kinds drop their own coins (monsterdb.js dropsFor): ~0.5 x 5.5 (1 + 0.08 L) a kill of theirs
//   loot      drops.js DROPS.kill: weapon 2.5% / gear 1% a kill (elite 20% / 5%), online x1/15 (DROPS.online.items), sold at half
//             drops.js drachmaPrice (20 + 25 L + 0.45 L^2, gear x0.8), online x1.5 (shops.js sellList)
//   chests    caves, carts, roamers: +10%
//   net       70% of the gross (30% goes to draughts and gear: the proposal's "net")
//   kills     a regular player 120 an hour of play (roads, towns and talk included), an active one 200
// Quests give almost no drachmas (1.5) and are left out: the model is the floor.
export const MODEL = { coinP: .6, coinA: 2, coinB: 1.2, elite: .05, eliteCoin: 3, coinMul: 1.5, speciesP: .10, speciesN: .5, speciesA: 5.5, speciesB: .08,
  weapon: .025, gear: .01, eliteWeapon: .2, eliteGear: .05, items: 1 / 15, sellHalf: .5, priceA: 20, priceB: 25, priceC: .45, gearMul: .8, chests: 1.1, net: .7 };
export const KILLS_H = { regular: 120, active: 200 };
const M = MODEL;
const itemPrice = (L, gear = false) => Math.max(5, Math.round((M.priceA + M.priceB * L + M.priceC * L * L) * (gear ? M.gearMul : 1) / 5) * 5);
// drachmas a kill of a level-L foe brings in, on average (gross, before the 10% of chests)
export function perKill(L) {
  const coins = M.coinP * (M.coinA + M.coinB * L) * (1 + M.elite * (M.eliteCoin - 1)) * M.coinMul;
  const species = M.speciesP * M.speciesN * M.speciesA * (1 + M.speciesB * L) * M.coinMul;
  const loot = ((1 - M.elite) * (M.weapon * itemPrice(L) + M.gear * itemPrice(L, true)) + M.elite * (M.eliteWeapon * itemPrice(L) + M.eliteGear * itemPrice(L, true))) * M.items * M.sellHalf * M.coinMul;
  return coins + species + loot;
}
export const grossPerHour = (L, K = KILLS_H.regular) => perKill(L) * K * M.chests;
export const netPerHour = (L, K = KILLS_H.regular) => grossPerHour(L, K) * M.net;
// a new character from level 1, K kills an hour, every kill a level-matched foe (pacing.js: EXP x1.3 a level-matched kill,
// EXP_RATE, +10% the chests' and quests' share, as the proposal's lv.mjs): her level and her net purse after `hours` of play
export function playFrom1(hours, K = KILLS_H.regular, dt = .01) {
  let L = 1, exp = 0, t = 0, purse = 0;
  while (t < hours - 1e-9) {
    const h = Math.min(dt, hours - t);
    purse += netPerHour(L, K) * h; exp += killExp(L, 1.3) * EXP_RATE * 1.1 * K * h;
    while (exp >= expFor(L)) { exp -= expFor(L); L++; }
    t += h;
  }
  return { level: L, purse: Math.round(purse) };
}

// ------------------------------------------------------------------------------------------- the job-1 price curve
// Roy 30.10: "the first job-1 skills should be relatively cheap: 4 hours of play from the start of the game should be enough to
// buy 3 skills; from there the prices rise gradually". The modelled net purse after 4 hours of play from level 1 (playFrom1):
//   regular player (120 kills/h): level 15, 5,790 drachmas      active player (200 kills/h): level 20, 12,000 drachmas
// The first three skills the hall sells are, by job: warrior 10, 10, 15; archer 12, 15, 18 (its two level-10 skills are the
// oath's gift); rogue and mage 10, 15, 18. The dearest three (the archer's) must fit the REGULAR player's 5,790:
//   level <= 18:  1,500 + 75 x (level - 10)             (10: 1,500 · 12: 1,650 · 15: 1,900 · 18: 2,100)
//   level > 18:   2,100 x 1.12 ^ (level - 18)            (22: 3,300 · 26: 5,200 · 32: 10,250)
//   rounded to 50.  The archer's three: 1,650 + 1,900 + 2,100 = 5,650 <= 5,790; the mage's and the rogue's 5,500; the warrior's 4,900.
// In hours of a regular player's net income at the skill's own level: ~1.1 h at 10, ~0.9 h at 18 (the floor the 4-hour rule
// sets), then rising: ~1.2 h at 22, ~1.6 h at 26, ~2.5 h at 32 (the old price, TEMPLE_PRICE, was ~5.5 h at every level).
// The level-18 skill waits for the level, not the purse: a regular player reaches 18 at ~5.3 h, an active one at ~3.3 h.
const r50 = (x) => Math.round(x / 50) * 50, r500 = (x) => Math.round(x / 500) * 500;
export const JOB1_FLAT = { base: 1500, step: 75, knee: 18, rise: 1.12 };
export function JOB1_PRICE(lvl) {
  const L = Math.max(10, lvl | 0), F = JOB1_FLAT;
  return L <= F.knee ? r50(F.base + F.step * (L - 10)) : r50((F.base + F.step * (F.knee - 10)) * Math.pow(F.rise, L - F.knee));
}
export const FOUR_HOURS = { hours: 4, skills: 3 };

// ------------------------------------------------------------------------------------------- the fees above job 1
export const FEE_MUL = { priest: 3, ult: 2, lesson: 1.5, arrow: 1.5 };
export const feePrice = (src, lvl) => r500(TEMPLE_PRICE(lvl) * FEE_MUL[src]);

// the 8 skills the towns' priests sell (proposal 2.2): one priest, one town, each; the town's own reason in the comment
export const PRIESTS = {
  skill_028: { city: 'rhodos' },          // Iron Colossus Form: the Colossus of Rhodes
  skill_036: { city: 'sparta' },          // Titan Guard: Sparta
  arc_eagle_eye: { city: 'larisa' },      // Eagle Eye: Larisa
  arc_laurel_wreath: { city: 'delphoi' }, // Laurel Wreath: Apollo's laurel at Delphi
  skill_010: { city: 'korinthos' },       // Shadow Pelt: Corinth
  rog_smoke_screen: { city: 'knossos' },  // Smoke Screen: the Labyrinth
  mag_dispel: { city: 'thebai' },         // Dispel: Tiresias of Thebes
  skill_074: { city: 'athenai' },         // Ice Mirror: Athens
};
// the two archer skills Teucer's arrow quests teach (proposal 2.1.4)
export const ARROW_QUEST = { arc_golden_net: 'q_arrows_gryphon', arc_plague_arrows: 'q_arrows_hydra' };
// each advancement's two gifts (the tiers' own modules: warrior_data.js FREE_WAR, archer_data.js FREE_BY_TIER, rogue_data.js
// FREE_T, mage.js TIER_GIFTS: a copy, as mage.js needs a browser; tests/skill_economy.mjs checks it is mage.js's)
export const MAGE_GIFTS = {
  hecate: { 2: ['blizzard', 'mag_twin_bolt'], 3: ['skill_031', 'mag_triad_bolt'], 4: ['skill_041', 'mag_moonfire_bolt'], 5: ['mag_primordial_flame', 'mag_chaos_shard'] },
  asclepius: { 2: ['heal_asclepius_touch', 'heal_serpent_dart'], 3: ['heal_holy_lance', 'heal_dawn_ray'], 4: ['heal_paean', 'heal_laurel_dart'], 5: ['heal_panacea', 'heal_elysian_dart'] },
};
const ADV = new Set([...[FREE_WAR, FREE_BY_TIER, FREE_T].flatMap((T) => Object.values(T).flat()), ...Object.values(MAGE_GIFTS).flatMap((p) => Object.values(p).flat())]);
const OATH = new Set(Object.values(FREE).flat());
const J3 = { warrior: 'war', archer: 'arc', rogue: 'rog', mage: 'mag' };
export const ultQuest = (o) => (o.job === 'mage' ? `q_ult_mag_${o.tier}_${o.path}` : `q_ult_${J3[o.job]}_${o.tier}`);

// ------------------------------------------------------------------------------------------- the lessons (all 112 skills)
// Each pair of lesson skills of a job (and mage path), tier by tier, in level order: one lesson quest teaches both. The first
// is learnt when the quest is done; the second when her level reaches it, from the same trainer (no second quest). A lone
// skill at the end of a tier is a lesson of its own. Lesson b of a tier asks for lesson a first. The quest opens at the level
// of its first skill. Ids as the proposal's table: q_lesson_<job>[_<path>]_<tier><a|b|c> (the mage's shared ones without a path).
// Only the lessons in LESSON_BUILT exist as quests (jobs/lessons_all.js); the others' skills are sold nowhere until they do.
// tiers whose lessons are in the game, by job ('*': every job's): job 2 (phase 1, lessons_t2.js); jobs 3-5 of every job (the
// warrior's and the archer's: lessons_t345_war.js, _arc.js; the rogue's and the mage's: lessons_t345_rog.js, _mag.js)
export const LESSON_BUILT = {
  '*': [2],
  warrior: [3, 4, 5],
  archer: [3, 4, 5],
  rogue: [3, 4, 5],
  mage: [3, 4, 5],
};
export const lessonBuilt = (job, tier) => [...(LESSON_BUILT['*'] || []), ...(LESSON_BUILT[job] || [])].includes(+tier);
const RAW = {};
for (const [id, o] of Object.entries(JOB_SKILLS)) {
  const t = o.tier || 1;
  let src;
  if (t === 1) src = OATH.has(id) ? 'oath' : 'hall';
  else if (ADV.has(id)) src = 'gift';
  else if (MOB[id]) src = 'mobility';
  else if (o.ult) src = 'ult';
  else if (PRIESTS[id]) src = 'priest';
  else if (ARROW_QUEST[id]) src = 'arrow';
  else src = 'lesson';
  RAW[id] = { id, job: o.job, tier: t, path: o.path || null, lvl: o.lvl || 1, src };
}
export const LESSONS = []; // [{ id, job, path, tier, skills: [a, b?], lvl, after, master, built }]
{
  const groups = {};
  for (const r of Object.values(RAW)) if (r.src === 'lesson') (groups[`${r.job}|${r.path || ''}|${r.tier}`] ||= []).push(r);
  for (const k of Object.keys(groups).sort()) {
    const a = groups[k].sort((x, y) => x.lvl - y.lvl || (x.id < y.id ? -1 : 1)), [job, path, tier] = k.split('|');
    let prev = null;
    for (let i = 0, n = 0; i < a.length; i += 2, n++) {
      const id = `q_lesson_${J3[job]}${path ? '_' + path.slice(0, 3) : ''}_${tier}${'abcdef'[n]}`;
      const L0 = { id, job, path: path || null, tier: +tier, skills: a.slice(i, i + 2).map((r) => r.id), lvl: a[i].lvl, after: prev,
        master: job === 'warrior' ? 'kallimachos' : job === 'archer' ? 'atalanta' : job === 'rogue' ? 'autolycus' : path === 'asclepius' ? 'iaso' : 'circe', built: lessonBuilt(job, tier) };
      LESSONS.push(L0); prev = id;
    }
  }
}
export const LESSON_BY = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
export const LESSON_OF = Object.fromEntries(LESSONS.flatMap((l) => l.skills.map((s) => [s, l.id])));

// ------------------------------------------------------------------------------------------- every job skill's source
// { id, job, tier, path, lvl, src, quest, price, city, open, sold }. sold: something a player pays for (hall, priest, ult,
// arrow, lesson); open: it can be had now (false: a lesson whose quest is a later phase's)
export const SOURCE = {};
for (const r of Object.values(RAW)) {
  const s = { ...r, quest: null, price: 0, city: null, open: true, sold: false };
  if (r.src === 'oath') s.quest = `q_job_${J3[r.job]}_1`;
  else if (r.src === 'hall') { s.price = JOB1_PRICE(r.lvl); s.sold = true; }
  else if (r.src === 'mobility') s.quest = 'q_herald_road';
  else if (r.src === 'ult') { s.quest = ultQuest(r); s.price = feePrice('ult', r.lvl); s.sold = true; }
  else if (r.src === 'priest') { s.city = PRIESTS[r.id].city; s.price = feePrice('priest', r.lvl); s.sold = true; }
  else if (r.src === 'arrow') { s.quest = ARROW_QUEST[r.id]; s.price = feePrice('arrow', r.lvl); s.sold = true; }
  else if (r.src === 'lesson') { s.quest = LESSON_OF[r.id]; s.price = feePrice('lesson', r.lvl); s.sold = true; s.open = LESSON_BY[s.quest].built; }
  SOURCE[r.id] = Object.freeze(s);
}
export const sourceOf = (id) => SOURCE[id] || null;
export const priceOf = (id) => SOURCE[id]?.price || 0;

// May she learn (pay for) this skill now? null = yes, else the reason's code (the server's learn_job_skill raises the same):
// SKILL_NOT_SOLD (a gift, or not a job skill), LESSON_NOT_READY (its lesson is a later phase's), NO_JOB, TIER_LOW,
// PATH_INVALID, LEVEL_LOW, QUEST_NEEDED, SKILL_KNOWN, NO_DRACHMA. o: { job (active), tier, path (the active job's), jobs (her
// characters.jobs: { job: { tier, path, archived } }), level, done(questId), known, drachma }
// Roy r37: another profession's skill may be learnt too (the shop asks first): by her standing in THAT profession (its tier
// and path when she holds it as her second job; else job 1), never before she has a profession (NO_JOB)
export function learnProblem(id, o) {
  const s = SOURCE[id];
  if (!s || !s.sold) return 'SKILL_NOT_SOLD';
  if (!s.open) return 'LESSON_NOT_READY';
  if (!o.job) return 'NO_JOB';
  const row = o.job === s.job ? { tier: o.tier, path: o.path } : (o.jobs?.[s.job] && !o.jobs[s.job].archived ? o.jobs[s.job] : {});
  if ((row.tier || 1) < s.tier) return 'TIER_LOW';
  if (s.path && (row.path || null) !== s.path) return 'PATH_INVALID';
  if ((o.level || 1) < s.lvl) return 'LEVEL_LOW';
  if (s.quest && !o.done(s.quest)) return 'QUEST_NEEDED';
  if (o.known) return 'SKILL_KNOWN';
  if ((o.drachma ?? 0) < s.price) return 'NO_DRACHMA';
  return null;
}
