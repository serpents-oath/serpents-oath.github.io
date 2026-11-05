// SKILLS V2: the catalog's validation (brief 3, 5, 7, 8, 12, 13, 15). Pure (node + browser): returns a list of errors, empty when
// the catalog meets every rule the brief makes checkable. tests/skillsv2_catalog.mjs runs it with the duplicate audit.
import {
  CLASSES, CATEGORY, TARGET, ROLE, SHAPE, MOVE, TIMING, STATUSES, VIS, MOB_LVL, ULT_LVL, ULT_CD, ULT_MANA, TIER_START,
  RATE, REACH_K, GATE_MIN,
} from './catalog/common.js';
import { SP_LADDER, SP_POOL } from './catalog/define.js';

export const EXPECT = { total: 226, regularCore: 8, wizardCore: 14, wizardPath: 7, mobility: 20, ultimates: 16, coreRegular: 120, coreWizard: 70 };
// brief 4: the recommended split of a regular job's 8 core skills (minimums)
export const SPLIT = {
  warrior: { st: 3, aoe: 3, util: 2 },
  rogue: { st: 5, aoe: 1, util: 2 },
  archer: { st: 5, aoe: 1, util: 2 },
};
const DAMAGE_CATS = new Set(['Attack']);
const UTIL_CATS = new Set(['Buff', 'Heal', 'Shield', 'Utility']);
const isAoE = (r) => r.target_type === 'AoE' || r.target_type === 'Ground Target' || r.target_type === 'Multi Target';
// the support kinds a wizard's Support path must spread over (brief 4.1)
export function supportKind(r) {
  const st = new Set(r.status_effects.map((s) => s.status)), b = r.buff?.kind;
  if (r.category === 'Heal' && (st.has('regen') || b === 'regen')) return 'hot';
  if (r.category === 'Heal') return 'heal';
  if (r.category === 'Shield') return 'shield';
  if (st.has('cleanse')) return 'cleanse';
  if (r.category === 'Buff' && (b === 'offense' || b === 'haste' || b === 'precision')) return 'offense-buff';
  if (r.category === 'Buff') return 'defense-buff';
  if (r.category === 'Attack') return 'support-damage';
  return 'utility';
}

export function validateCatalog(recs) {
  const bad = [], err = (m) => bad.push(m);
  const ids = new Set(), byJob = {}, legacy = new Map(), names = new Map();
  for (const r of recs) {
    const id = r.skill_id;
    if (!/^[a-z]{3}[1-5]_[a-z0-9_]+$/.test(id)) err(`${id}: id format`);
    if (ids.has(id)) err(`${id}: duplicate id`); ids.add(id);
    for (const l of ['he', 'en', 'es']) if (!r.name?.[l]) err(`${id}: name.${l} missing`);
    const nk = r.class + ':' + r.name.en; if (names.has(nk)) err(`${id}: name "${r.name.en}" also ${names.get(nk)}`); names.set(nk, id);
    if (!CLASSES.includes(r.class)) err(`${id}: class`);
    if (!CATEGORY.includes(r.category)) err(`${id}: category ${r.category}`);
    if (!TARGET.includes(r.target_type)) err(`${id}: target_type ${r.target_type}`);
    if (!ROLE.includes(r.role)) err(`${id}: role ${r.role}`);
    if (!SHAPE.includes(r.traits.shape)) err(`${id}: shape ${r.traits.shape}`);
    if (!MOVE.includes(r.traits.movement)) err(`${id}: movement ${r.traits.movement}`);
    if (!TIMING.includes(r.traits.timing)) err(`${id}: timing ${r.traits.timing}`);
    if (!r.traits.animation) err(`${id}: animation language`);
    for (const s of r.status_effects) if (!STATUSES.includes(s.status)) err(`${id}: status ${s.status}`);
    // levels (Roy: Charge is the only skill before 10; brief 7, 8)
    if (!(r.unlock_level >= 10)) err(`${id}: unlock ${r.unlock_level} < 10`);
    if (r.unlock_level < TIER_START[r.job_tier] && r.slot !== 'mob') err(`${id}: unlock ${r.unlock_level} before its tier (${TIER_START[r.job_tier]})`);
    if (r.slot === 'mob' && r.unlock_level !== MOB_LVL[r.job_tier]) err(`${id}: mobility level ${r.unlock_level} != ${MOB_LVL[r.job_tier]}`);
    if (r.slot === 'mob' && r.category !== 'Mobility') err(`${id}: mobility category`);
    if (r.slot === 'ult') {
      if (r.job_tier < 2) err(`${id}: an ultimate in job 1`);
      if (r.unlock_level !== ULT_LVL[r.job_tier]) err(`${id}: ultimate level`);
      if (r.cooldown.seconds !== ULT_CD[r.job_tier]) err(`${id}: ultimate cooldown`);
      if (r.resource_cost.cost_units !== ULT_MANA) err(`${id}: ultimate mana`);
    }
    // Roy 05.11: attacks have no cooldown; buffs / heals / shields / control / summons keep one
    const dmg = !!r.damage_or_heal_scaling?.beu_per_target;
    if (r.slot === 'core' && DAMAGE_CATS.has(r.category) && r.cooldown.seconds !== 0 && r.traits.timing !== 'summon') err(`${id}: an attack with a cooldown (Roy 05.11)`);
    if (r.slot === 'core' && !dmg && !(r.cooldown.seconds > 0)) err(`${id}: a non-damaging skill needs a cooldown`);
    if (r.slot === 'core' && DAMAGE_CATS.has(r.category) && !dmg) err(`${id}: an attack with no damage`);
    if (r.slot === 'mob' && !(r.cooldown.seconds > 0)) err(`${id}: mobility needs a cooldown (brief 8)`);
    if (r.resource_cost.cost_units == null) err(`${id}: no cost`);
    // the budget (brief 13): BEU per second of cast within the band of its reach; a knob above 1 needs a condition
    const sc = r.damage_or_heal_scaling;
    if (dmg && r.slot === 'core' && r.cooldown.seconds > 0 && !(r.cooldown.seconds >= r.duration)) err(`${id}: a damaging summon whose cooldown is shorter than its life`);
    if (dmg && r.slot === 'core' && r.cooldown.seconds === 0) {
      const per = sc.beu_per_target / Math.max(r.cast_time, GATE_MIN), want = RATE * (REACH_K[sc.reach] ?? 1);
      if (per < want * .7 || per > want * 1.46) err(`${id}: ${per.toFixed(2)} BEU/s outside the band of ${sc.reach} (${want.toFixed(2)})`);
      if (sc.knob > 1 && !sc.condition) err(`${id}: knob ${sc.knob} with no condition`);
      if (sc.knob > 1.45 || sc.knob < .7) err(`${id}: knob ${sc.knob} out of [.7, 1.45]`);
    }
    // buffs
    if (r.buff) {
      if (!VIS.includes(r.buff.vis)) err(`${id}: buff visual ${r.buff.vis}`);
      if (!(r.duration > 0)) err(`${id}: a buff with no duration`);
      const pw = r.buff.stats?.power || 0, up = r.cooldown.seconds > 0 ? r.duration / r.cooldown.seconds : 1;
      if (pw >= .1 && r.slot !== 'ult' && up > .5) err(`${id}: power buff uptime ${(up * 100).toFixed(0)}% > 50%`);
      if (/^stack/i.test(r.stacking_rules) && !/max|up to|cap/i.test(r.stacking_rules)) err(`${id}: stacks with no cap`);
    }
    // presentation (brief 11, 12)
    for (const p of ['anticipation', 'execution', 'impact', 'follow_through', 'recovery']) if (!r.animation_spec[p]?.text) err(`${id}: animation ${p} missing`);
    if (!r.vfx_spec.motif) err(`${id}: vfx motif`); if (!r.sfx_spec.cast || !r.sfx_spec.impact) err(`${id}: sfx cast/impact`);
    if (!r.icon_spec.glyph) err(`${id}: icon`); if (!r.balance_notes) err(`${id}: balance notes`);
    for (const l of r.legacy_ids) { if (legacy.has(l)) err(`${id}: legacy ${l} also in ${legacy.get(l)}`); legacy.set(l, id); }
    (byJob[r.class + ':' + r.job_tier] ||= []).push(r);
  }
  // counts (brief 3)
  const core = recs.filter((r) => r.slot === 'core'), mob = recs.filter((r) => r.slot === 'mob'), ult = recs.filter((r) => r.slot === 'ult');
  if (recs.length !== EXPECT.total) err(`total ${recs.length} != ${EXPECT.total}`);
  if (mob.length !== EXPECT.mobility) err(`mobility ${mob.length} != 20`);
  if (ult.length !== EXPECT.ultimates) err(`ultimates ${ult.length} != 16`);
  if (core.filter((r) => r.class !== 'wizard').length !== EXPECT.coreRegular) err('regular core != 120');
  if (core.filter((r) => r.class === 'wizard').length !== EXPECT.coreWizard) err('wizard core != 70');
  for (const cls of CLASSES) for (let t = 1; t <= 5; t++) {
    const J = byJob[cls + ':' + t] || [], C = J.filter((r) => r.slot === 'core'), key = `${cls} job ${t}`;
    if (J.filter((r) => r.slot === 'mob').length !== 1) err(`${key}: needs one mobility`);
    if (J.filter((r) => r.slot === 'ult').length !== (t === 1 ? 0 : 1)) err(`${key}: ultimates`);
    const st = C.filter((r) => DAMAGE_CATS.has(r.category) && r.target_type === 'Single Target').length;
    const aoe = C.filter((r) => DAMAGE_CATS.has(r.category) && isAoE(r)).length;
    const util = C.filter((r) => UTIL_CATS.has(r.category)).length;
    if (!st) err(`${key}: no single-target attack`); if (!aoe) err(`${key}: no AoE attack`); if (!util) err(`${key}: no buff/utility`);
    if (!C.some((r) => r.traits.interaction !== 'none' || r.category === 'Utility')) err(`${key}: no tactical skill`);
    if (cls === 'wizard') {
      if (C.length !== EXPECT.wizardCore) err(`${key}: ${C.length} core != 14`);
      const D = C.filter((r) => r.path === 'damage'), S = C.filter((r) => r.path === 'support');
      if (D.length !== 7 || S.length !== 7) err(`${key}: paths ${D.length}/${S.length} != 7/7`);
      if (!D.some((r) => DAMAGE_CATS.has(r.category) && r.target_type === 'Single Target')) err(`${key}: Damage path lacks single target`);
      if (!D.some((r) => DAMAGE_CATS.has(r.category) && isAoE(r))) err(`${key}: Damage path lacks AoE`);
      const kinds = new Set(S.map(supportKind)); if (kinds.size < 5) err(`${key}: Support path has ${kinds.size} kinds (${[...kinds]}) < 5`);
      if (S.filter((r) => supportKind(r) === 'heal').length > 2) err(`${key}: Support path is mostly direct heals`);
    } else {
      if (C.length !== EXPECT.regularCore) err(`${key}: ${C.length} core != 8`);
      const sp = SPLIT[cls]; if (st < sp.st || aoe < sp.aoe || util < sp.util) err(`${key}: split ST ${st}/${sp.st} AoE ${aoe}/${sp.aoe} util ${util}/${sp.util}`);
      if (st + aoe === C.length || util === C.length) err(`${key}: all attacks or all buffs`);
    }
    // the job's buffs each look different (brief 10.2)
    const vis = J.filter((r) => r.buff).map((r) => r.buff.vis); if (new Set(vis).size !== vis.length && t >= 2) err(`${key}: two buffs share a visual (${vis})`);
    // AoE never beats the job's best single target on ONE foe (brief 13)
    // a skill that keeps a cooldown (a biting summon) can only be recast once per cooldown: its rate is per cycle
    const rate = (r) => r.damage_or_heal_scaling.beu_per_target / Math.max(r.cast_time, GATE_MIN, r.cooldown.seconds || 0);
    const bestST = Math.max(0, ...C.filter((r) => r.damage_or_heal_scaling?.beu_per_target && r.target_type === 'Single Target').map(rate));
    for (const r of C.filter((r) => r.damage_or_heal_scaling?.beu_per_target && isAoE(r))) if (rate(r) >= bestST) err(`${r.skill_id}: AoE out-damages the job's best single target on one foe`);
    // the tree: prerequisites inside the job, never above its level, never an ultimate / a move; no cycles; all reachable
    const inJob = new Map(C.map((r) => [r.skill_id, r]));
    for (const r of C) for (const p of r.skill_tree_requirements.prerequisites) {
      const q = inJob.get(p); if (!q) { err(`${r.skill_id}: prerequisite ${p} not a core skill of the job`); continue; }
      if (q.unlock_level > r.unlock_level) err(`${r.skill_id}: prerequisite ${p} opens later`);
      if (cls === 'wizard' && q.path !== r.path) err(`${r.skill_id}: prerequisite crosses paths`);
    }
    const roots = C.filter((r) => !r.skill_tree_requirements.prerequisites.length);
    if (!roots.length) err(`${key}: no root node`);
    if (cls === 'wizard' && (!roots.some((r) => r.path === 'damage') || !roots.some((r) => r.path === 'support'))) err(`${key}: each path needs a root`);
    // points: a job's pool never buys the whole tier (a decision), always buys more than half
    const total = C.reduce((a, r) => a + r.skill_tree_requirements.sp_cost, 0), pool = SP_POOL[cls === 'wizard' ? 'wizard' : 'regular'].tier;
    if (!(pool < total && pool > total / 2)) err(`${key}: SP pool ${pool} vs tree ${total}`);
    const ladder = SP_LADDER[cls === 'wizard' ? 'wizard' : 'regular'];
    if (cls === 'wizard' && pool < ladder.reduce((a, b) => a + b, 0)) err(`${key}: a pure path is not affordable`);
  }
  // the warrior has defence, life and life regeneration (brief 15)
  const W = recs.filter((r) => r.class === 'warrior').flatMap((r) => r.status_effects.map((s) => s.status));
  for (const k of ['guard', 'maxhp', 'regen']) if (!W.includes(k)) err(`warrior lacks ${k}`);
  // every ultimate of a class differs in kind (brief 7)
  for (const cls of CLASSES) { const U = ult.filter((r) => r.class === cls).map((r) => r.traits.timing + '/' + r.target_type); if (new Set(U).size !== U.length) err(`${cls}: two ultimates of the same kind (${U})`); }
  return bad;
}
