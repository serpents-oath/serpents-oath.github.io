// BETA ONLINE (Roy 2.11: "change the quests so they fit ONLINE, only in the ONLINE version"): the side quests' online levels.
// Pure (node reads it for tests/quest_exp.mjs). quests.js applies it at load, online only; the campaign never calls it.
//   level = the giver's area level (online/levels.js ANCHORS: what the monsters round that place are made at)
//         + how far the quest stood over the easiest campaign quest of the same giver place (at most ONLINE_STEP_MAX)
//   and never under the area of a place where it sends her to fight (a kill, a hunt to collect, a guarded chest: those monsters
//   are that area's level, and 20 levels over her they cannot be hit, mlevels.js MISS_GAP), nor under a quest it follows
//   (`after`). A giver place without an anchor keeps the quest's own level.
import { ANCHORS as ONLINE_AREA, MAX as ONLINE_MAX } from './levels.js';

export const ONLINE_STEP_MAX = 5;
const FIGHT = new Set(['kill', 'collect', 'chest']);
export const fightArea = (q, area = ONLINE_AREA) => Math.max(0, ...(q.steps || []).filter((s) => FIGHT.has(s.k) && area[s.at] != null).map((s) => area[s.at]));
export function onlineQuestLevels(list, area = ONLINE_AREA) {
  const base = {}, by = Object.fromEntries(list.map((q) => [q.id, q]));
  for (const q of list) { const p = q.giver?.place; if (area[p] != null) base[p] = Math.min(base[p] ?? Infinity, q.lvl); }
  const out = {};
  for (const q of list) {
    const p = q.giver?.place, A = area[p];
    out[q.id] = A == null ? q.lvl : Math.max(1, Math.min(ONLINE_MAX, Math.max(A + Math.min(ONLINE_STEP_MAX, q.lvl - base[p]), fightArea(q, area))));
  }
  for (let pass = 0, moved = true; moved && pass < 10; pass++) {
    moved = false;
    for (const q of list) for (const a of q.after || []) if (by[a] && out[a] > out[q.id]) { out[q.id] = out[a]; moved = true; }
  }
  return out;
}
// Roy's coordinator, 2.11: "a new character must be able to take Elaia's first quest at level 1": online, a re-levelled side quest
// can be TAKEN up to ONLINE_TAKE_UNDER levels under its level (never under 1); its EXP, rewards and recommended level stay at it
export const ONLINE_TAKE_UNDER = 3;
export const takeLevel = (lvl) => Math.max(1, lvl - ONLINE_TAKE_UNDER);
