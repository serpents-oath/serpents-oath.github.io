// BETA ONLINE JOBS, the skill economy: every built lesson quest in one list (pure; node reads it for the tests). lessons.js
// puts them in the quests' table and runs their ext steps; jobshops.js names them on the trainer's shelf. A new module of
// lessons (a job's tiers 3-5) adds its QUESTS and ITEMS here, and its tiers to skillecon.js LESSON_BUILT.
import { questMin, HALL_OF_MASTER } from '../questpace.js';
import { LESSON_QUESTS as T2, LESSON_ITEMS as T2_ITEMS, MASTER } from './lessons_t2.js';
import { QUESTS_WAR, ITEMS_WAR } from './lessons_t345_war.js';
import { QUESTS_ARC, ITEMS_ARC } from './lessons_t345_arc.js';
import { ROG_LESSONS } from './lessons_t345_rog.js';
import { MAG_LESSONS } from './lessons_t345_mag.js';
import { ITEMS_RM } from './lessons_kit_rm.js';

export { MASTER };
export const LESSON_QUESTS = [...T2, ...QUESTS_WAR, ...QUESTS_ARC, ...ROG_LESSONS, ...MAG_LESSONS];
export const LESSON_Q_BY = Object.fromEntries(LESSON_QUESTS.map((q) => [q.id, q]));
// the quest-only items of the lessons that ask for them: id -> { id, quest, n, name, desc, color, icon? }
export const LESSON_ITEMS = { ...T2_ITEMS, ...ITEMS_WAR, ...ITEMS_ARC, ...ITEMS_RM };
// the pace (questpace.js): from the master's hall, through the three stages, and back
export function PACE_MIN(id) {
  const q = LESSON_Q_BY[id]; return q ? questMin(q.steps, HALL_OF_MASTER[q.giver.role]) : null;
}
