// SKILLS V2: the skill tree's rules (Documentation/skills-v2/TREE.md; package T). PURE: node (tests/skillsv2_tree.mjs, the SQL
// generator in tests/skillsv2_sql.mjs) and the browser (treeview.js, which draws it in the K window) read the same module.
//   nodes     every catalog record of a job tier is a node: the core skills are BOUGHT with points; the job's mobility move
//             comes from its quest (the Herald's Road) and its ultimate from its trial, so those two are shown, never bought
//   points    a pool per job tier (SP_POOL: 14 for a regular class, 22 for the wizard), earned level by level inside the tier,
//             plus the "veteran" points once the NEXT advancement is taken (+3 / +5). A node costs its SP_LADDER place
//   learn     tier, level, prerequisites (inside the job, validated: no dead ends), and the points left in that tier
//   wizard    the only class that SPLITS (Roy 05.11): job 1 is shared (both halves learnable); at the job-2 advancement she
//             swears one calling for good (Hecate = damage = War-Magus, Asclepius = support = Oracle-Hierophant; the server keeps
//             it as her jobs.mage.path). From job 2 she learns only her calling's nodes (PATH_LOCKED); no pick before the oath,
//             no switching after it. Her calling is her title and her ultimate's variant
//   respec    one free reset per job advancement; after that a fee in drachmas (the server takes it)
// PRICE_MODE is Roy's decision (TREE.md 5): 'points' = points REPLACE the drachma prices of core skills (the recommendation and
// the default); 'both' = a node needs its points AND today's drachma price of its old skill. The server reads its own copy of
// the switch (private.v2_tree_config), never the page's.
// The state is a small plain object (kept in the world save, g.flags.sv2t): which nodes she learnt, and which of those the
// server has not confirmed yet (learnt on this device while the server had no learn_v2_skill: synced once it has).
import { SKILLS, skill, jobSkills, ultimate, BY_LEGACY, SP_POOL, SP_LADDER, pathOpen } from './catalog.js';
import { TIER_START, MAX_LEVEL } from './catalog/common.js';

export const PRICE_MODE = 'points'; // 'points' (TREE.md 5 option 1, recommended) | 'both' (option 2) -- ONE switch
export const RESPEC_FEE = { base: 200, perLevel: 10 }; // a paid reset: 200 + 10 a level of the job (a free one each advancement)
export const TIER_TOP = 5;
// the game's job id <-> the catalog's class, and the mage's oath path <-> her major path
export const CLS_OF = { warrior: 'warrior', rogue: 'rogue', archer: 'archer', mage: 'wizard' };
export const JOB_OF = { warrior: 'warrior', rogue: 'rogue', archer: 'archer', wizard: 'mage' };
export const MAJOR_OF_PATH = { hecate: 'damage', asclepius: 'support' };
export const PATH_OF_MAJOR = { damage: 'hecate', support: 'asclepius' };
export const MAJORS = ['damage', 'support'];
// the tree's five categories (brief 9: attack / buff / utility / mobility / ultimate); heals and shields read as buffs
export const KINDS = ['attack', 'buff', 'utility', 'mobility', 'ultimate'];
const KIND_OF = { Attack: 'attack', Buff: 'buff', Heal: 'buff', Shield: 'buff', Passive: 'buff', Utility: 'utility', Mobility: 'mobility', Ultimate: 'ultimate' };
export const kindOf = (r) => (r.slot === 'ult' ? 'ultimate' : r.slot === 'mob' ? 'mobility' : KIND_OF[r.category] || 'utility');

// ------------------------------------------------------------------------------------------- points
export const poolOf = (cls) => (cls === 'wizard' ? SP_POOL.wizard : SP_POOL.regular);
export const tierStart = (t) => TIER_START[t];
export const tierEnd = (t) => (t < TIER_TOP ? TIER_START[t + 1] - 1 : MAX_LEVEL);
// the points a tier has given by this level: none below its first level, 1 on it, then evenly up to the whole pool on the
// tier's last level (the SQL's private.v2_sp_earned is the same integer arithmetic)
export function spEarned(cls, tier, level) {
  const p = poolOf(cls).tier, s = tierStart(tier), e = tierEnd(tier), L = Math.min(level | 0, e);
  if (L < s) return 0;
  return Math.min(p, 1 + Math.floor(((p - 1) * (L - s)) / (e - s)));
}
// what she has to spend in a tier: nothing before she holds it; the veteran points once she holds a higher one
export function spAvail(cls, tier, heroTier, level) {
  if (!(heroTier >= tier)) return 0;
  return spEarned(cls, tier, level) + (heroTier > tier ? poolOf(cls).veteran : 0);
}
// the next level that brings a point in this tier (null: the tier's pool is all given)
export function nextPointLevel(cls, tier, level) {
  const now = spEarned(cls, tier, level);
  for (let L = Math.max(level + 1, tierStart(tier)); L <= tierEnd(tier); L++) if (spEarned(cls, tier, L) > now) return L;
  return null;
}

// ------------------------------------------------------------------------------------------- nodes
const NODES = new Map();
// a job tier's nodes: { id, cls, tier, path, slot, kind, cost, lvl, pre, branch, legacy, depth, buy } (buy: bought with points)
export function jobNodes(cls, tier) {
  const k = cls + tier; if (NODES.has(k)) return NODES.get(k);
  const recs = jobSkills(cls, tier), byId = new Map();
  const out = recs.map((r) => {
    const q = r.skill_tree_requirements;
    const n = { id: r.skill_id, cls, tier, path: r.path || null, slot: r.slot, kind: kindOf(r), cost: q.sp_cost | 0, lvl: r.unlock_level, pre: [...q.prerequisites], branch: q.branch || null, legacy: [...r.legacy_ids], depth: 0, buy: r.slot === 'core' };
    byId.set(n.id, n); return n;
  });
  const depth = (n, seen = new Set()) => { if (seen.has(n.id)) return 0; seen.add(n.id); return n.pre.length ? 1 + Math.max(...n.pre.map((p) => (byId.has(p) ? depth(byId.get(p), seen) : 0))) : 0; };
  for (const n of out) n.depth = n.buy ? depth(n) : -1;
  NODES.set(k, out); return out;
}
export const nodeOf = (id) => { const r = skill(id); return r ? jobNodes(r.class, r.job_tier).find((n) => n.id === id) || null : null; };
// every node a node needs, itself included (its closure), and what that costs
export function closure(id) {
  const out = new Set(), walk = (x) => { if (out.has(x)) return; out.add(x); for (const p of nodeOf(x)?.pre || []) walk(p); };
  walk(id); return [...out];
}
export const closureCost = (id) => closure(id).reduce((a, x) => a + (nodeOf(x)?.cost || 0), 0);
// the nodes a node opens (its children)
export const opens = (id) => { const n = nodeOf(id); return n ? jobNodes(n.cls, n.tier).filter((m) => m.pre.includes(id)).map((m) => m.id) : []; };

// ------------------------------------------------------------------------------------------- state
//   learnt { [id]: 's' (the server has it) | 'l' (this device only, not yet on the server) }
//   pend   [['learn', id] | ['respec', cls]] what the server has not seen yet, in order
//   free   { [cls]: tier } the job tier whose free reset was used (one free reset per advancement)
//   major  { wizard: 'damage' | 'support' } her pick before the Path Oath fixes it; oath: the oath's path last seen
//   bf     { [cls]: 1 } her old kit was carried over into the tree once
export const emptyState = () => ({ v: 1, learnt: {}, pend: [], free: {}, major: {}, oath: {}, bf: {} });
export function normState(x) {
  const s = emptyState(); if (!x || typeof x !== 'object') return s;
  for (const [id, v] of Object.entries(x.learnt || {})) if (skill(id)?.slot === 'core') s.learnt[id] = v === 's' ? 's' : 'l';
  if (Array.isArray(x.pend)) s.pend = x.pend.filter((o) => Array.isArray(o) && ((o[0] === 'learn' && skill(o[1])) || (o[0] === 'respec' && JOB_OF[o[1]]))).map((o) => [o[0], o[1]]);
  for (const k of ['free', 'bf']) for (const [c, v] of Object.entries(x[k] || {})) if (JOB_OF[c]) s[k][c] = v | 0;
  if (MAJORS.includes(x.major?.wizard)) s.major.wizard = x.major.wizard;
  if (MAJORS.includes(x.oath?.wizard)) s.oath.wizard = x.oath.wizard;
  return s;
}
const clone = (s) => normState(JSON.parse(JSON.stringify(s)));
export const has = (st, id) => !!st.learnt[id];
export function spent(st, cls, tier) {
  let n = 0; for (const id of Object.keys(st.learnt)) { const r = skill(id); if (r && r.class === cls && r.job_tier === tier) n += r.skill_tree_requirements.sp_cost; }
  return n;
}
// ctx (the hero, as the page knows her): { cls, tier (her tier in that job), level (that job's level), major, hasOld(id)
// (an old skill id in her kit: the move or ultimate she already earned), drachma }
export const avail = (ctx, tier) => spAvail(ctx.cls, tier, ctx.tier, ctx.level);
export const left = (st, ctx, tier) => Math.max(0, avail(ctx, tier) - spent(st, ctx.cls, tier)); // never negative
export const over = (st, ctx, tier) => Math.max(0, spent(st, ctx.cls, tier) - avail(ctx, tier));  // (a server that says more than the page counts)
// the old skill's drachma price for PRICE_MODE 'both' (skillecon.js SOURCE, read through priceOf)
export const nodePrice = (id, priceOf) => (PRICE_MODE === 'both' ? (priceOf?.(skill(id)?.legacy_ids?.[0]) || 0) : 0);
export const givenBy = (ctx, id) => !!(skill(id)?.legacy_ids || []).some((l) => ctx.hasOld?.(l));

// may she learn it now? null = yes, else a code (the server's learn_v2_skill raises the same ones)
export function learnProblem(st, id, ctx, priceOf) {
  const r = skill(id); if (!r) return 'NOT_NODE';
  if (r.class !== ctx.cls) return 'OTHER_JOB';
  if (r.slot === 'mob') return 'QUEST';
  if (r.slot === 'ult') return 'TRIAL';
  if (has(st, id)) return 'SKILL_KNOWN';
  if (r.job_tier > (ctx.tier || 0)) return 'TIER_LOW';
  if (!pathOpen(r, ctx.major)) return 'PATH_LOCKED'; // (the wizard's other calling: never hers)
  if ((ctx.level || 0) < r.unlock_level) return 'LEVEL_LOW';
  if (r.skill_tree_requirements.prerequisites.some((p) => !has(st, p))) return 'PREREQ_MISSING';
  if (left(st, ctx, r.job_tier) < r.skill_tree_requirements.sp_cost) return 'NO_POINTS';
  if (nodePrice(id, priceOf) > (ctx.drachma ?? Infinity)) return 'NO_DRACHMA';
  return null;
}
// a node's state for the window: learned / ready / tier / level / prereq / points / drachma / quest / trial (and the code)
export function nodeState(st, id, ctx, priceOf) {
  const r = skill(id); if (!r) return 'soon';
  if (r.slot !== 'core') {
    if (givenBy(ctx, id)) return 'learned';
    if (r.class === 'wizard' && r.slot === 'ult' && !ctx.major) return 'path'; // (her calling picks it: chosen at job 2)
    if (r.job_tier > (ctx.tier || 0)) return 'tier';
    if ((ctx.level || 0) < r.unlock_level) return 'level';
    return r.slot === 'mob' ? 'quest' : 'trial';
  }
  if (has(st, id)) return 'learned';
  const c = learnProblem(st, id, ctx, priceOf);
  return !c ? 'ready' : { TIER_LOW: 'tier', PATH_LOCKED: 'path', LEVEL_LOW: 'level', PREREQ_MISSING: 'prereq', NO_POINTS: 'points', NO_DRACHMA: 'drachma' }[c] || 'tier';
}
// learn: a new state (src 'l': this device, queued for the server; 's': the server said so), or { code } when refused
export function learn(st, id, ctx, { src = 'l', priceOf } = {}) {
  const c = learnProblem(st, id, ctx, priceOf); if (c) return { code: c };
  const s = clone(st); s.learnt[id] = src; if (src === 'l') s.pend.push(['learn', id]);
  return { st: s, cost: skill(id).skill_tree_requirements.sp_cost };
}
// the reset: free once per advancement (the tier she holds now), else the fee; every node of the job comes back
export const respecFee = (ctx) => RESPEC_FEE.base + RESPEC_FEE.perLevel * Math.max(1, ctx.level | 0);
export function respecInfo(st, ctx) {
  const ids = Object.keys(st.learnt).filter((id) => skill(id)?.class === ctx.cls);
  const free = (st.free[ctx.cls] || 0) < (ctx.tier || 1);
  const refund = ids.reduce((a, id) => a + skill(id).skill_tree_requirements.sp_cost, 0);
  return { ids, free, fee: free ? 0 : respecFee(ctx), refund };
}
export function respec(st, ctx, { local = true } = {}) {
  const I = respecInfo(st, ctx); if (!I.ids.length) return { code: 'NOTHING_TO_RESET' };
  if (!I.free && (ctx.drachma ?? 0) < I.fee) return { code: 'NO_DRACHMA' };
  const s = clone(st); for (const id of I.ids) delete s.learnt[id];
  if (I.free) s.free[ctx.cls] = ctx.tier || 1;
  s.pend = s.pend.filter((o) => !(o[0] === 'learn' && I.ids.includes(o[1]))); // (learns the server never saw: simply gone)
  if (local && I.ids.some((id) => st.learnt[id] === 's')) s.pend.push(['respec', ctx.cls]);
  return { st: s, ...I };
}
// the wizard's calling: the oath she swore at the job-2 advancement (her J.path), else none yet (no pick before it, Roy 05.11).
// seeOath remembers it; should the server ever report another one (an old page's priest), the nodes of the calling she left
// (job 2 and up) go: she can never use them (job 1's are both callings' and stay)
export function majorOf(st, oathPath) { return MAJOR_OF_PATH[oathPath] || null; }
export function seeOath(st, oathPath) {
  const m = MAJOR_OF_PATH[oathPath] || null; if (!m || st.oath.wizard === m) return { st, reset: [] };
  const s = clone(st), reset = Object.keys(s.learnt).filter((id) => !pathOpen(skill(id), m));
  for (const id of reset) delete s.learnt[id];
  s.pend = s.pend.filter((o) => !(o[0] === 'learn' && reset.includes(o[1])));
  s.oath.wizard = m; s.major.wizard = m;
  return { st: s, reset };
}
// (the old pre-oath pick: gone with the split; kept as a refusal so an old caller gets a code, not a change)
export function pickMajor() { return { code: 'PATH_SWORN' }; }
// the ultimate a job tier shows: the wizard's variant is her calling
export const ultOf = (cls, tier, major) => ultimate(cls, tier, major);
// carry her old kit over once: every old skill she holds that a v2 node carries on (legacy_ids) is learnt, cheapest-first in
// unlock order, while the rules allow (tier, level, prerequisites, points); what does not fit stays an old skill
export function carryOver(st, ctx, oldIds) {
  if (st.bf[ctx.cls]) return { st, got: [] };
  let s = clone(st); const got = [];
  const want = [...new Set(oldIds.map((l) => BY_LEGACY.get(l)).filter((r) => r && r.class === ctx.cls && r.slot === 'core').map((r) => r.skill_id))];
  want.sort((a, b) => skill(a).job_tier - skill(b).job_tier || skill(a).unlock_level - skill(b).unlock_level);
  for (let pass = 0; pass < 3; pass++) for (const id of want) { if (has(s, id)) continue; const r = learn(s, id, ctx); if (r.st) { s = r.st; got.push(id); } }
  s.bf[ctx.cls] = 1;
  return { st: s, got };
}
// the server's word (learn_v2_skill / respec_v2_skills / v2_tree_state answer { learnt: [ids] }): it holds what it lists;
// what this device learnt and the server has not seen stays queued
export function adopt(st, server) {
  if (!server || !Array.isArray(server.learnt)) return st;
  const s = clone(st), srv = new Set(server.learnt.filter((id) => skill(id)?.slot === 'core'));
  const queued = new Set(s.pend.filter((o) => o[0] === 'learn').map((o) => o[1]));
  for (const id of Object.keys(s.learnt)) if (!srv.has(id) && !queued.has(id)) delete s.learnt[id];
  for (const id of srv) s.learnt[id] = 's';
  for (const id of queued) if (srv.has(id)) s.pend = s.pend.filter((o) => !(o[0] === 'learn' && o[1] === id));
  if (server.free && typeof server.free === 'object') for (const [c, v] of Object.entries(server.free)) if (JOB_OF[c]) s.free[c] = Math.max(s.free[c] || 0, v | 0);
  return s;
}

// ------------------------------------------------------------------------------------------- the gate
// no dead ends (brief 9): every prerequisite is a core skill of the same job tier (and wizard path) that opens no later; every
// node is reachable and its whole chain fits the tier's pool; every job opens with two roots (one a path for the wizard); the
// pool sits between half the job and the whole job (a build is a choice); the costs are the ladder's
export function validateTree() {
  const err = [];
  for (const cls of Object.keys(JOB_OF)) for (let tier = 1; tier <= TIER_TOP; tier++) {
    const N = jobNodes(cls, tier), core = N.filter((n) => n.buy), key = `${cls}${tier}`, pool = poolOf(cls);
    const ids = new Set(core.map((n) => n.id));
    for (const n of core) {
      for (const p of n.pre) { const q = core.find((m) => m.id === p); if (!q) err.push(`${n.id}: prerequisite ${p} not a core node of ${key}`); else { if (q.lvl > n.lvl) err.push(`${n.id}: prerequisite ${p} opens later`); if (q.path !== n.path) err.push(`${n.id}: prerequisite crosses paths`); } }
      if (closure(n.id).some((x) => !ids.has(x))) err.push(`${n.id}: chain leaves the job`);
      if (closureCost(n.id) > pool.tier) err.push(`${n.id}: its chain costs ${closureCost(n.id)} > pool ${pool.tier}`);
      if (n.cost < 1) err.push(`${n.id}: costs nothing`);
    }
    const roots = core.filter((n) => !n.pre.length);
    if (cls === 'wizard') { for (const p of MAJORS) if (!roots.some((n) => n.path === p)) err.push(`${key}: no ${p} root`); }
    else if (roots.length < 2) err.push(`${key}: ${roots.length} root(s), two wanted`);
    const full = core.reduce((a, n) => a + n.cost, 0);
    if (!(pool.tier >= full / 2 && pool.tier < full)) err.push(`${key}: pool ${pool.tier} not between half and all of ${full}`);
    const ladder = cls === 'wizard' ? SP_LADDER.wizard : SP_LADDER.regular, want = (cls === 'wizard' ? [...ladder, ...ladder] : ladder).slice().sort().join();
    if (core.map((n) => n.cost).sort().join() !== want) err.push(`${key}: costs off the ladder`);
    if (tier >= 2 && !N.some((n) => n.slot === 'ult')) err.push(`${key}: no ultimate`);
    if (!N.some((n) => n.slot === 'mob')) err.push(`${key}: no mobility move`);
    for (let L = tierStart(tier); L <= tierEnd(tier); L++) if (spEarned(cls, tier, L) < spEarned(cls, tier, L - 1)) { err.push(`${key}: points go down at ${L}`); break; }
    if (spEarned(cls, tier, tierEnd(tier)) !== pool.tier) err.push(`${key}: the pool is not all given by level ${tierEnd(tier)}`);
  }
  return err;
}

// ------------------------------------------------------------------------------------------- the server's cost table
// the rows of private.v2_skill_cost and private.v2_legacy_map, generated from the catalog (the migration's GENERATED block;
// tests/skillsv2_sql.mjs fails when it is stale and rewrites it with --regen)
const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => (a.length ? `array[${a.map(q).join(', ')}]::text[]` : `'{}'::text[]`);
export function sqlCostBlock() {
  const rows = SKILLS.map((r) => `  (${q(r.skill_id)}, ${q(JOB_OF[r.class])}, ${r.job_tier}, ${q(r.path)}, ${q(r.slot)}, ${r.unlock_level}, ${r.skill_tree_requirements.sp_cost}, ${arr(r.skill_tree_requirements.prerequisites)}, ${arr(r.legacy_ids)})`);
  const leg = SKILLS.flatMap((r) => r.legacy_ids.map((l) => `  (${q(l)}, ${q(r.skill_id)})`));
  const pools = Object.keys(JOB_OF).map((c) => `  (${q(JOB_OF[c])}, ${poolOf(c).tier}, ${poolOf(c).veteran})`);
  return [
    'insert into private.v2_skill_cost (skill_id, job, tier, path, slot, lvl, sp, prereq, legacy) values',
    rows.join(',\n'),
    'on conflict (skill_id) do update set job = excluded.job, tier = excluded.tier, path = excluded.path, slot = excluded.slot, lvl = excluded.lvl, sp = excluded.sp, prereq = excluded.prereq, legacy = excluded.legacy;',
    `delete from private.v2_skill_cost where skill_id not in (${SKILLS.map((r) => q(r.skill_id)).join(', ')});`,
    'insert into private.v2_legacy_map (legacy_id, skill_id) values',
    leg.join(',\n'),
    'on conflict (legacy_id) do update set skill_id = excluded.skill_id;',
    'insert into private.v2_sp_pool (job, pool, veteran) values',
    pools.join(',\n'),
    'on conflict (job) do update set pool = excluded.pool, veteran = excluded.veteran;',
    `insert into private.v2_tier_level (tier, first, last) values ${[1, 2, 3, 4, 5].map((t) => `(${t}, ${tierStart(t)}, ${tierEnd(t)})`).join(', ')}`,
    'on conflict (tier) do update set first = excluded.first, last = excluded.last;',
  ].join('\n');
}
