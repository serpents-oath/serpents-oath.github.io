// Round 28 (Roy): what drops, and how often, in ONE tunable table. Everything that hands out an item reads this file:
//   rpg.js lootFor (monsters), main.js (bosses), quests.js (rewards), shops.js / encounters.js (stock and prices),
//   chests (interiors.js), roamers.js, knights.js, vistas.js.
// The target (PROGRESSION.md #8): half an hour of play a day gives ONE legendary item in about 4 days (~1 per 2 hours of play)
// and an epic about every 40 minutes. /home/claude/r28/tests/drops_sim.mjs weighs this table against that target.
//
// The rules:
//  * From item level 10 up, Epic and Legendary come ONLY from bosses and quests. Monsters, chests and shops give Normal.
//  * Below item level 10 an Epic may drop from anything, rarely. Legendary: never from a monster.
//  * Weapons and gear that drop are for a hero who can use them: item level <= hero level + 2 (quests: the quest's own level).
import { GEAR, WEAPONS, rollWeapon, withGrade, forgedWeapon, SET_DEFS, SET_SLOTS } from './weapons.js';
import { MAX_LEVEL } from './progress.js';
import { rollItem } from './catalog.js'; // round 33: every source hands out the new catalog (17 sets + 48 standalone identities)
import { isOnline } from './mode.js';

export const DROPS = {
  freeBelow: 10, // item levels under this may drop Epic from any kill
  ahead: 2, // a drop may be at most this many levels above the hero
  kill: { weapon: .025, gear: .01, epicLow: .0035 }, // per kill of a regular monster (elite: see below)
  elite: { weapon: .2, gear: .05, epicLow: .02 },
  chest: { epicLow: .05 }, // a chest / cave / cart under item level 10
  // a boss's chance of leaving a graded item (one roll: legendary first, then epic) of about its own level.
  // Kinds: story = a story boss (one fight), giant = a roaming giant (respawns), knight = a dead knight (respawns),
  // boss = any other named foe with a boss bar (isle echo, a cave's guardian...)
  boss: {
    story: { epic: .55, leg: .12 },
    giant: { epic: .22, leg: .075 },
    knight: { epic: .30, leg: .11 },
    boss: { epic: .20, leg: .06 },
  },
  farmGap: 10, farmMul: .25, // a boss this many levels under the hero is farmed: the chances shrink
  gearShare: .45, // of a dropped item: gear (the rest weapons)
  namedShare: .5, // of a graded weapon: a named one from the ladder (the rest are forged patterns)
  // quests (one-time): Epic share by quest level, and the few Legendary rewards (ids)
  quest: { epic: [[10, .15], [20, .45], [999, .65]], legendary: ['q_tk_olympus', 'q_zeus', 'q_giants'] },
  // round 30 (Roy): the five WINGED sets (fairy, angel, chaos, devil, black dragon; level 150, Heroic only) are never sold,
  // never given by quests and never dropped by monsters: a boss of level >= minLvl, fought by a hero who can wear the piece,
  // has this tiny chance (per kind) of leaving ONE random piece of one of them, on top of its usual roll. Farmed bosses: none.
  winged: { minLvl: 140, story: .03, giant: .004, knight: .006, boss: .004 },
  // BETA ONLINE (Roy 27.10: "it's way too easy to get items; it needs to be significantly harder, like at least 10x harder,
  // even more"): every chance of a weapon or a piece of gear online is x this, ONE multiplier: a kill's weapon / gear / low
  // Epic, a boss's Epic / Legendary (and the winged pieces), a giant's or a knight's Normal spoils, a chest's or a cart's or a
  // vista's weapon, the item a quest adds when it names none, and the "Rare drop!" relic of a kill (main.js rareDrop).
  // Untouched: potions, coins, the species' materials and trophies (dropsFor), treasure maps, scrolls, and the gear a quest
  // names or forges. The campaign: x1 (online() below).
  online: { items: 1 / 15 },
  // prices: drachmas; the relic trader asks relics for graded items
  price: { a: 20, b: 25, c: .45, gearMul: .8, relicEpic: 10, relicLegendary: 30 },
};

// the item multiplier where the game runs (1 in the campaign), and one roll against it (always true in the campaign: no draw)
export const itemMul = () => (isOnline() ? DROPS.online.items : 1);
export const itemRoll = (rnd = Math.random) => { const k = itemMul(); return k >= 1 || rnd() < k; };

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) / 4294967296; };
const clampL = (n) => Math.max(1, Math.min(MAX_LEVEL, Math.round(n)));

// ------------------------------------------------------------------ choosing an item
const gearList = () => Object.values(GEAR).filter((x) => !x.gift && !x.set);
const weaponList = () => Object.values(WEAPONS).filter((w) => !w.forged && !w.gift && !w.set && !/^village_/.test(w.id));
// the one of `list` whose min level is the highest not above L and within a 7-level window (else the nearest below, else the lowest)
function ladderPick(list, L, rnd) {
  let c = list.filter((x) => x.minLevel <= L && x.minLevel >= L - 7);
  if (!c.length) { const below = list.filter((x) => x.minLevel <= L); if (below.length) { const top = Math.max(...below.map((x) => x.minLevel)); c = below.filter((x) => x.minLevel === top); } }
  if (!c.length) { const lo = Math.min(...list.map((x) => x.minLevel)); c = list.filter((x) => x.minLevel === lo); }
  return c[Math.floor(rnd() * c.length)];
}
// Roy 03.12 (campaign only, js/campgear.js): the campaign hands out its own weapons, never the catalog's. When set (the campaign's
// page only), a rolled weapon here becomes a gear piece, a regular kill rolls no weapon, and a chest asks camp.chest. Null online.
let CAMP_ARMS = null;
export function setCampArms(o) { CAMP_ARMS = o; }
// an item id at about level lvl in grade 0|1|2. heroLvl caps it at hero + ahead (free: no cap, quests and shops).
// kind: 'weapon' | 'gear' | undefined (rolled by gearShare)
export function dropItem(lvl, grade = 0, rnd = Math.random, { heroLvl, free = false, kind, maxLvl = MAX_LEVEL } = {}) {
  let L = Math.min(maxLvl, clampL(lvl + (rnd() - .5) * 2));
  if (!free && heroLvl != null) L = clampL(Math.min(L, heroLvl + DROPS.ahead));
  const gear = CAMP_ARMS ? true : (kind || (rnd() < DROPS.gearShare ? 'gear' : 'weapon')) === 'gear';
  { const id = rollItem(L, rnd, { kind: gear ? 'gear' : 'weapon', grade }); if (id) return id; } // round 33: the catalog (an item of level L, its own identity's window)
  if (gear) { const x = ladderPick(gearList(), L, rnd); if (x) return withGrade(x.id, grade); }
  else if (rnd() < DROPS.namedShare) { const w = ladderPick(weaponList(), L, rnd); if (w && w.minLevel >= L - 7) return withGrade(w.id, grade); }
  return rollWeapon(Math.max(1, Math.min(L, maxLvl - 1)), rnd, false, { grade }); // (rollWeapon wobbles the level by up to one)
}
// what a boss of this kind leaves: [] or [[id, 1]]. Pure chance table; the caller passes the boss's level and the hero's.
export function bossGrade(kind, lvl, rnd = Math.random, heroLvl) {
  const T = DROPS.boss[kind] || DROPS.boss.boss, farm = (heroLvl != null && lvl < heroLvl - DROPS.farmGap ? DROPS.farmMul : 1) * itemMul(), u = rnd(); // (online x DROPS.online.items)
  if (u < T.leg * farm) return 2;
  if (u < (T.leg + T.epic) * farm) return 1;
  return 0;
}
export function bossDrops(kind, lvl, rnd = Math.random, heroLvl) {
  const g = bossGrade(kind, lvl, rnd, heroLvl);
  const out = g ? [[dropItem(lvl, g, rnd, { heroLvl }), 1]] : [];
  const w = wingedDrop(kind, lvl, rnd, heroLvl); if (w) out.push([w, 1]);
  return out;
}
// round 30: the winged sets' tiny boss chance (DROPS.winged): a random piece of a random winged set, Heroic, or null
export function wingedDrop(kind, lvl, rnd = Math.random, heroLvl) {
  if (!DROPS.winged.legacy) return null; // round 33: the old winged sets are retired (the catalog's own sets carry wings from level 150)
  const T = DROPS.winged, sets = SET_DEFS.filter((S) => S.winged);
  if (lvl < T.minLvl || !sets.length) return null;
  if (heroLvl != null && (heroLvl + DROPS.ahead < 150 || lvl < heroLvl - DROPS.farmGap)) return null;
  if (rnd() >= (T[kind] ?? T.boss) * itemMul()) return null;
  const S = sets[Math.floor(rnd() * sets.length)];
  const ids = SET_SLOTS.flatMap((k) => { const v = S[k]; return v == null ? [] : (Array.isArray(v) && k === 'weapon' ? v : [v]).map((x) => (Array.isArray(x) ? x[0] : x)); }).filter((id) => WEAPONS[id] || GEAR[id]);
  return ids.length ? withGrade(ids[Math.floor(rnd() * ids.length)], 2) : null;
}
// which kind of boss an enemy is, or null when it is not one
export function bossKind(e) {
  if (!(e.boss || e.T?.boss || e.T?.bossScale)) return null;
  return e.knight ? 'knight' : e.giant ? 'giant' : e.story ? 'story' : 'boss';
}
// the descriptor-only roll for a regular kill (what lootFor adds): { weapon, gear, epic } as grades; the sim reads this too
export function killRoll(lvl, rnd = Math.random, elite = false) {
  const T = elite ? DROPS.elite : DROPS.kill, out = [], k = itemMul(); // (online: every chance x DROPS.online.items)
  if (rnd() < T.weapon * k && !CAMP_ARMS) out.push({ kind: 'weapon', grade: 0 });
  if (rnd() < T.gear * k) out.push({ kind: 'gear', grade: 0 });
  if (lvl < DROPS.freeBelow && rnd() < T.epicLow * k) out.push({ kind: rnd() < .5 || CAMP_ARMS ? 'gear' : 'weapon', grade: 1 });
  return out;
}
export function killDrops(lvl, rnd = Math.random, elite = false, heroLvl) {
  return killRoll(lvl, rnd, elite).map((d) => [dropItem(lvl + (elite ? 1 : 0), d.grade, rnd, { heroLvl, kind: d.kind, maxLvl: d.grade ? DROPS.freeBelow - 1 : MAX_LEVEL }), 1]);
}
// a chest, cave or cart at about this level: a weapon (Normal; Epic now and then under item level 10). Online it is there only
// one time in 1 / DROPS.online.items: null otherwise (the callers give the rest of the chest without it)
export function chestWeapon(lvl, rnd = Math.random, heroLvl, rich = false, def = null) {
  if (CAMP_ARMS) return CAMP_ARMS.chest(lvl, rnd, heroLvl, rich, def);
  if (!itemRoll(rnd)) return null;
  const g = lvl < DROPS.freeBelow && rnd() < DROPS.chest.epicLow ? 1 : 0;
  return dropItem(lvl + (rich ? 2 : 0), g, rnd, { heroLvl, kind: 'weapon', maxLvl: g ? DROPS.freeBelow - 1 : MAX_LEVEL });
}

// ------------------------------------------------------------------ quests
export function questGrade(q) {
  if (DROPS.quest.legendary.includes(q.id)) return 2;
  const lvl = q.lvl || 1, h = hash(q.id);
  for (const [top, p] of DROPS.quest.epic) if (lvl < top) return h < p ? 1 : 0;
  return 0;
}
// the item a quest hands over besides what it names: a weapon or gear piece of its level and grade
export function questItem(q, rnd = Math.random) {
  const h = hash(q.id + '#kind');
  return dropItem(q.lvl || 1, questGrade(q), rnd, { free: true, kind: h < .5 ? 'gear' : 'weapon' });
}

// ------------------------------------------------------------------ prices
export const itemLevelOf = (d) => (d ? d.ilvl || d.minLevel || 1 : 1);
// drachmas for a Normal item of level L (weapons); gear is gearMul of it. Grade multiplies for the odd graded offer.
export function drachmaPrice(L, { gear = false, grade = 0 } = {}) {
  const P = DROPS.price, base = (P.a + P.b * L + P.c * L * L) * (gear ? P.gearMul : 1) * [1, 4, 12][grade | 0];
  return Math.max(5, Math.round(base / 5) * 5);
}
export const relicPrice = (grade) => (grade >= 2 ? DROPS.price.relicLegendary : DROPS.price.relicEpic);
export { forgedWeapon };
