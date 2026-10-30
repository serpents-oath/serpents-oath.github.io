// BETA ONLINE JOBS (Roy 30.10: the mobility skills "must be obtained through a 4-stage quest"; and, as a direction for later, "beyond
// job-1 skills almost no skills are sold: everything else comes from quests"): the one path by which a quest grants a skill.
// ONLINE ONLY (the job quests that use it are installed online only; nothing in the campaign registers here).
//   questSkill(questId, byJob, o)  registers what a quest grants: { job: skillId } (one entry a job; a mage path's own:
//                                   { mage: { hecate: id, asclepius: id } }), from job tier o.tier (default 1). A skill
//                                   registered here is QUEST-ONLY: the hall's trainer does not sell it (jobshops.js), and it
//                                   never had a price (jobs.js paidPrice 0: nothing to refund)
//   rewardSkill(g, questId)        the skill this quest gives her now (her active job's, its tier reached) or null: the quest's
//                                   reward.skill is a getter on it, so quests.js shows it on the offer and learns it on completion
//   installQuestSkills(g)          a quest done stays done: when she later takes up (or reaches the tier of) another job the same
//                                   quest names, that job's skill comes to her too (once a second, quietly checked; saved with
//                                   the job's kit, as every learnt skill is: the world save)
export const QUEST_SKILL = {}; // skill id -> { quest, job, path, tier }
const BY_QUEST = {}; // quest id -> [skill id]

export function questSkill(questId, byJob, { tier = 1 } = {}) {
  for (const [job, v] of Object.entries(byJob)) {
    const add = (id, path = null) => { if (!id) return; QUEST_SKILL[id] = { quest: questId, job, path, tier }; (BY_QUEST[questId] ||= []).includes(id) || BY_QUEST[questId].push(id); };
    if (typeof v === 'string') add(v); else for (const [path, id] of Object.entries(v || {})) add(id, path);
  }
  return BY_QUEST[questId];
}
export const questOnly = (id) => !!QUEST_SKILL[id];
export const skillsOfQuest = (questId) => [...(BY_QUEST[questId] || [])];

// The skill economy (Roy 30.10, js/online/skillecon.js): a quest that TEACHES rather than gives. Done, it grants the right to
// learn its skills from a trainer for a fee (a lesson x1.5, an ultimate's trial x2, Teucer's arrow quests x1.5): the skill is
// not handed over, and the hall's trainer DOES list it (with its fee, "after the lesson ..."). skillecon.js's SOURCE is the
// table; lessons.js registers every lesson, ultimate trial and arrow quest here on install.
//   questTeach(questId, ids, o)   registers { quest, fee, kind } for each skill id
//   teachOf(id)                   the record, or null;  teachDone(g, id)  her quest for it is done
export const QUEST_TEACH = {}; // skill id -> { quest, kind, fee }
export function questTeach(questId, ids, { kind = 'lesson', fee = 1.5 } = {}) {
  for (const id of ids || []) if (id) QUEST_TEACH[id] = { quest: questId, kind, fee };
  return ids;
}
export const teachOf = (id) => QUEST_TEACH[id] || null;
export const teachDone = (g, id) => { const r = QUEST_TEACH[id]; return !!r && !!g?.quests?.done?.has(r.quest); };

// the one of this quest's skills that fits her active job (and path) at the tier she holds in it
export function rewardSkill(g, questId) {
  const J = g?.jobs, job = J?.active; if (!job) return null;
  for (const id of BY_QUEST[questId] || []) {
    const r = QUEST_SKILL[id];
    if (r.job !== job || (J.tier || 1) < r.tier) continue;
    if (r.path && J.path && r.path !== J.path) continue;
    return id;
  }
  return null;
}
// a reward object whose `skill` follows her job (quests.js reads R.skill on the offer and on completion)
export function skillReward(g0, questId, rest = {}) {
  const R = { ...rest };
  Object.defineProperty(R, 'skill', { enumerable: true, configurable: true, get: () => rewardSkill(g0(), questId) });
  return R;
}

export function installQuestSkills(g) {
  if (g.questSkills) return g.questSkills;
  let acc = 0;
  // a done quest's skill for the job she holds now (a second job, a job taken back from Chiron's archive, a tier reached later)
  const reconcile = (quiet = false) => {
    const Q = g.quests, H = g.hero; if (!Q || !H) return [];
    const got = [];
    for (const qid of Object.keys(BY_QUEST)) {
      if (!Q.done?.has(qid)) continue;
      const id = rewardSkill(g, qid); if (!id || H.skills.includes(id)) continue;
      g.learnSkill?.(id, quiet); if (H.skills.includes(id)) got.push(id);
    }
    if (got.length) g.autosave?.();
    return got;
  };
  g.updaters?.push({ fn: (dt) => { if (g.state !== 'play' || !g.quests || !g.hero) return; acc += dt; if (acc < 1) return; acc = 0; reconcile(); } });
  return (g.questSkills = { QUEST_SKILL, QUEST_TEACH, questOnly, skillsOfQuest, teachOf, teachDone: (id) => teachDone(g, id), rewardSkill: (qid) => rewardSkill(g, qid), reconcile });
}
