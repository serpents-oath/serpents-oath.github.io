// SKILLS V2, the tree's server half (server/supabase/migrations/20261125120000_skills_v2_points.sql, package S) on a plain local
// Postgres (tests/sql/pg.mjs: every migration in order up to the starting island, then a few old purchases, then this one):
//   * the generated cost table is the catalog's (js/skillsv2/tree.js sqlCostBlock; --regen rewrites the migration's block)
//   * the points: private.v2_sp_earned / v2_sp_avail agree with js/skillsv2/tree.js at every level of every tier
//   * the backfill: old purchases (private.job_skill_learnt) become v2 nodes by the same rules; one that does not fit is
//     listed in v2_backfill_skipped; the old rows stay; running the migration again changes nothing
//   * learn_v2_skill: NOT_SIGNED_IN, NOT_FOUND (someone else's), STALE_REV, NOT_NODE, QUEST / TRIAL (move / ultimate),
//     JOB_NOT_ACTIVE, TIER_LOW, LEVEL_LOW, PREREQ_MISSING, NO_POINTS, SKILL_KNOWN; a good learn records the points; the
//     points never go negative (a check on the table, and the rule); the answer carries the job view and the v2 state
//   * the wizard's split (Roy 05.11): job 1 both halves, from job 2 only her calling's nodes (PATH_LOCKED); a changed calling
//     (an old page's priest) drops the left calling's nodes of job 2 and up, free
//   * respec_v2_skills: free once per advancement, then the fee from her purse (NO_DRACHMA without it), NOTHING_TO_RESET
//   * mode 'both' (Roy's other option): a node also takes its old skill's drachma price
//   * the page and the server agree on a random walk of learns (tree.js learnProblem vs learn_v2_skill)
//   * setup.sql carries it
//   PG_USER=pgsv2 PG_PORT=9797 node tests/skillsv2_sql.mjs          (--regen: rewrite the migration's generated block first)
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from '../js/skillsv2/tree.js';
import { SKILLS, skill } from '../js/skillsv2/catalog.js';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`SKILLS V2 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

const FILE = '20261125120000_skills_v2_points.sql';
const WIZ = '20261128120000_skills_v2_wizard_calling.sql'; // the wizard's calling (Roy 05.11), on top of FILE (already applied live)
const MIG_URL = new URL('../server/supabase/migrations/' + FILE, import.meta.url);
const BEGIN = '-- BEGIN GENERATED\n', END = '-- END GENERATED\n';
const block = () => { const s = readFileSync(MIG_URL, 'utf8'); return s.slice(s.indexOf(BEGIN) + BEGIN.length, s.indexOf(END)); };
const want = T.sqlCostBlock() + '\n';
if (process.argv.includes('--regen')) { const s = readFileSync(MIG_URL, 'utf8'); writeFileSync(MIG_URL, s.slice(0, s.indexOf(BEGIN) + BEGIN.length) + want + s.slice(s.indexOf(END))); console.log('rewrote the generated block of ' + FILE); }
ok('the migration\'s cost table is the catalog\'s (node tests/skillsv2_sql.mjs --regen)', block() === want);
const MIG = readFileSync(MIG_URL, 'utf8');
ok('setup.sql carries it (node server/supabase/make-setup.mjs)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(MIG.trim().split('\n').slice(-8).join('\n')));
ok('the tree gate holds (tree.js validateTree: no dead ends)', T.validateTree().length === 0, T.validateTree().slice(0, 3));

const { startPg, pgAvailable } = await import('./sql/pg.mjs');
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }
const pg = await startPg({ db: 'skillsv2', upTo: '20261123120000' });
ok('the migrations before this one apply', pg.files.includes(FILE) && pg.files.includes(WIZ), pg.files.slice(-2));

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const setJob = (c, o) => pg.q(`update public.characters set level = ${o.level}, drachma = ${o.drachma ?? 0}, active_job = ${o.active ? `'${o.active}'` : 'null'}, jobs = '${JSON.stringify(o.jobs || {})}' where id = '${c}'`);
const rev = (c) => +pg.one(`select rev from public.characters where id = '${c}'`);

// ---- before the migration: two characters with old purchases (the backfill's input)
const ub = mkU('sv2_bf'), cb = mkC(ub, 'Andromache');
setJob(cb, { level: 60, active: 'warrior', jobs: { warrior: { level: 60, exp: 0, tier: 2, path: null } } });
// pierce -> war1_thrust (T1 root), war_shield_bash -> war1_bash (needs thrust), crescent -> war2_combo (T2 root), impale -> war2_spear,
// riposte -> war1_riposte (33, 3 pts), stoneskin -> war1_stoneskin (3 pts): T1 total 1+2+3+3 = 9 of 14+3 = 17: fits
// skill_007 -> war2_breaker (needs war2_spear) fits; harvest -> a T3 node: TIER_LOW, skipped
for (const [s, fee] of [['war_shield_bash', 50], ['pierce', 0], ['crescent', 400], ['impale', 600], ['riposte', 90], ['stoneskin', 90], ['skill_007', 700], ['harvest', 900]])
  pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cb}', '${s}', 'learn', ${fee})`);
const ub2 = mkU('sv2_bf2'), cb2 = mkC(ub2, 'Kassandra'); // a jobless one with an old row: skipped (NO_JOB)
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cb2}', 'pierce', 'learn', 10)`);

pg.migrate(FILE); pg.migrate(WIZ);
ok('the migration applies', true);
const nCost = +pg.one('select count(*) from private.v2_skill_cost');
ok(`the cost table holds every catalog skill (${nCost})`, nCost === SKILLS.length);
const nLeg = +pg.one('select count(*) from private.v2_legacy_map');
ok(`the legacy map holds every old id the catalog carries on (${nLeg})`, nLeg === SKILLS.reduce((a, r) => a + r.legacy_ids.length, 0));
// the points: SQL = JS
let bad = [];
for (const [job, cls] of [['warrior', 'warrior'], ['mage', 'wizard']]) for (let t = 1; t <= 5; t++) {
  const rows = pg.q(`select g, private.v2_sp_earned('${job}', ${t}, g), private.v2_sp_avail('${job}', ${t}, ${t}, g), private.v2_sp_avail('${job}', ${t}, ${Math.min(5, t + 1)}, g) from generate_series(1, 300) g`);
  for (const r of rows) { const [L, e, a, v] = r.split('|').map(Number); if (e !== T.spEarned(cls, t, L) || a !== T.spAvail(cls, t, t, L) || v !== T.spAvail(cls, t, Math.min(5, t + 1), L)) { bad.push({ job, t, L, e, a, v }); break; } }
}
ok('points: v2_sp_earned / v2_sp_avail agree with tree.js at every level 1-300 of every tier (warrior, mage)', !bad.length, bad.slice(0, 3));

// ---- the backfill
const got = pg.q(`select skill_id || ':' || source from private.v2_skill_learnt where character_id = '${cb}' order by skill_id`);
ok('backfill: the old warrior purchases became their v2 nodes (chain order settled)', ['war1_bash:backfill', 'war1_riposte:backfill', 'war1_stoneskin:backfill', 'war1_thrust:backfill', 'war2_breaker:backfill', 'war2_combo:backfill', 'war2_spear:backfill'].every((x) => got.includes(x)), got);
const sk = pg.q(`select legacy_id || ':' || reason from private.v2_backfill_skipped order by legacy_id`);
ok('backfill: a node above her tier is listed as skipped (TIER_LOW), the jobless one too (NO_JOB)', sk.includes('harvest:TIER_LOW') && sk.includes('pierce:NO_JOB'), sk);
ok('backfill: the old rows stay', +pg.one(`select count(*) from private.job_skill_learnt where character_id = '${cb}'`) === 8);
const sp1 = pg.q(`select tier || ':' || spent from private.v2_points where character_id = '${cb}' and job = 'warrior' order by tier`);
ok('backfill: the points spent recorded per tier (T1 9, T2 1+2+2 = 5)', sp1.join() === '1:9,2:5', sp1);
pg.migrate(FILE); pg.migrate(WIZ);
ok('the migration runs a second time and changes nothing', pg.q(`select skill_id from private.v2_skill_learnt where character_id = '${cb}'`).length === got.length && pg.q(`select tier || ':' || spent from private.v2_points where character_id = '${cb}' and job = 'warrior' order by tier`).join() === sp1.join());

// ---- learn_v2_skill
const learn = (c, u, s, r = rev(c)) => pg.err(`select public.learn_v2_skill('${c}', ${r}, '${s}')`, u);
const u = mkU('sv2_a'), c = mkC(u, 'Penthesilea'), other = mkU('sv2_b');
ok('NOT_SIGNED_IN', pg.err(`select public.learn_v2_skill('${c}', ${rev(c)}, 'war1_thrust')`, null) === 'NOT_SIGNED_IN');
ok("someone else's character: NOT_FOUND", learn(c, other, 'war1_thrust') === 'NOT_FOUND');
ok('an old rev: STALE_REV', learn(c, u, 'war1_thrust', rev(c) - 1) === 'STALE_REV');
ok('before any job: NO_JOB', learn(c, u, 'war1_thrust') === 'NO_JOB');
setJob(c, { level: 12, active: 'warrior', jobs: { warrior: { level: 12, exp: 0, tier: 1, path: null } } });
ok('an unknown id: NOT_NODE', learn(c, u, 'pierce') === 'NOT_NODE');
ok('a mobility move is the quest\'s: QUEST', learn(c, u, 'war1_mob') === 'QUEST');
ok('an ultimate is the trial\'s: TRIAL', learn(c, u, 'war2_ult') === 'TRIAL');
ok("another job's node: JOB_NOT_ACTIVE", learn(c, u, 'arc1_double') === 'JOB_NOT_ACTIVE');
ok('a job-2 node at job 1: TIER_LOW', learn(c, u, 'war2_combo') === 'TIER_LOW');
ok('a level-13 node at 12: LEVEL_LOW', learn(c, u, 'war1_bash') === 'LEVEL_LOW');
const r1 = JSON.parse(pg.one(`select public.learn_v2_skill('${c}', ${rev(c)}, 'war1_thrust')`, u));
ok('a root at level 12: learnt; the answer carries the job view and the v2 state', r1.active_job === 'warrior' && r1.v2.learnt.includes('war1_thrust') && r1.v2.spent.warrior['1'] === 1 && r1.fee === 0, r1.v2);
ok('again: SKILL_KNOWN', learn(c, u, 'war1_thrust') === 'SKILL_KNOWN');
ok('level 12 gives 1 point (tree.js says so too): the second root is NO_POINTS', T.spEarned('warrior', 1, 12) === 1 && learn(c, u, 'war1_arc') === 'NO_POINTS');
setJob(c, { level: 16, active: 'warrior', jobs: { warrior: { level: 16, exp: 0, tier: 1, path: null } } });
ok('a node whose prerequisite she lacks: PREREQ_MISSING (war1_leap needs war1_arc)', learn(c, u, 'war1_leap') === 'PREREQ_MISSING');
const noNeg = pg.err(`update private.v2_points set spent = -1 where character_id = '${c}'`);
ok('the points spent can never be negative (the table refuses -1)', noNeg !== 'NO_ERROR', noNeg);

// ---- the page and the server agree on a random walk (tree.js learnProblem vs learn_v2_skill), a warrior then a wizard
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const [job, cls, lv, tier, path] of [['warrior', 'warrior', 70, 2, null], ['mage', 'wizard', 120, 3, 'hecate']]) {
  const uu = mkU('sv2_w_' + job), cc = mkC(uu, job === 'mage' ? 'Medea' : 'Hippolyta');
  setJob(cc, { level: lv, active: job, jobs: { [job]: { level: lv, exp: 0, tier, path } } });
  let st = T.emptyState(); const ctx = { cls, tier, level: lv, major: path === 'hecate' ? 'damage' : path === 'asclepius' ? 'support' : null, hasOld: () => false, drachma: 0 }, ids = SKILLS.filter((r) => r.class === cls && r.job_tier <= tier + 1).map((r) => r.skill_id);
  const mism = []; let learnt = 0;
  for (let i = 0; i < 140; i++) {
    const id = ids[Math.floor(rnd() * ids.length)], js = T.learnProblem(st, id, ctx), sq = learn(cc, uu, id), sqc = sq === 'NO_ERROR' ? null : sq;
    if (js !== sqc) mism.push({ id, js, sq });
    if (!js) { st = T.learn(st, id, ctx).st; learnt++; }
  }
  for (let t = 1; t <= tier; t++) { const s = +(pg.one(`select coalesce((select spent from private.v2_points where character_id = '${cc}' and job = '${job}' and tier = ${t}), 0)`)); if (s !== T.spent(st, cls, t) || s > T.avail(ctx, t)) mism.push({ t, sql: s, js: T.spent(st, cls, t) }); }
  ok(`${job}: 140 random learns, the page and the server agree on every answer and the points (${learnt} learnt, never over the pool)`, !mism.length, mism.slice(0, 4));
  if (job === 'mage') {
    const rows = pg.q(`select k.path || ':' || k.tier from private.v2_skill_learnt l join private.v2_skill_cost k using (skill_id) where l.character_id = '${cc}'`);
    ok('the wizard: job 1 from both halves, from job 2 only her calling (Hecate: damage)', rows.some((x) => x === 'support:1') && rows.some((x) => /^damage:[23]$/.test(x)) && !rows.some((x) => /^support:[2-5]$/.test(x)), rows);
    ok('the wizard: another calling\'s node of job 2 is PATH_LOCKED on the server', learn(cc, uu, 'wiz2_touch') === 'PATH_LOCKED');
    // a changed calling (an old page's priest): the left calling's nodes of job 2 and up go, job 1 stays
    pg.q(`update public.characters set jobs = '${JSON.stringify({ mage: { level: lv, exp: 0, tier, path: 'asclepius' } })}' where id = '${cc}'`);
    const s2 = JSON.parse(pg.one(`select public.v2_tree_state('${cc}', ${rev(cc)})`, uu));
    ok('a changed calling (Hecate -> Asclepius): the damage nodes of job 2+ go, job 1 stays', s2.v2.learnt.length > 0 && s2.v2.learnt.every((id) => skill(id).job_tier === 1) && s2.v2.spent.mage?.['2'] === 0, s2.v2);
    // same path again: nothing more happens
    pg.one(`select public.learn_v2_skill('${cc}', ${rev(cc)}, 'wiz2_touch')`, uu);
    const s3 = JSON.parse(pg.one(`select public.v2_tree_state('${cc}', ${rev(cc)})`, uu));
    ok('the same calling again keeps what she learns after it', s3.v2.learnt.includes('wiz2_touch') && s2.v2.learnt.every((id) => s3.v2.learnt.includes(id)), s3.v2);
  }
}

// ---- respec
const respec = (cc, uu) => pg.err(`select public.respec_v2_skills('${cc}', ${rev(cc)})`, uu);
{
  const uu = mkU('sv2_rs'), cc = mkC(uu, 'Atalanta');
  setJob(cc, { level: 45, active: 'archer', jobs: { archer: { level: 45, exp: 0, tier: 2, path: null } } });
  ok('nothing learnt: NOTHING_TO_RESET', respec(cc, uu) === 'NOTHING_TO_RESET');
  for (const s of ['arc1_double', 'arc1_ricochet', 'arc2_power']) learn(cc, uu, s);
  const r = JSON.parse(pg.one(`select public.respec_v2_skills('${cc}', ${rev(cc)})`, uu));
  ok('the first reset at job 2 is free; every node comes back', r.free === true && r.fee === 0 && r.v2.learnt.length === 0 && r.v2.free.archer === 2, r);
  learn(cc, uu, 'arc1_double');
  ok('a second reset in the same job tier, an empty purse: NO_DRACHMA', respec(cc, uu) === 'NO_DRACHMA');
  pg.q(`update public.characters set drachma = 5000 where id = '${cc}'`);
  const r2 = JSON.parse(pg.one(`select public.respec_v2_skills('${cc}', ${rev(cc)})`, uu));
  ok('... with drachmas: the fee (200 + 10 a level = 650) is taken, as tree.js respecFee says', r2.free === false && r2.fee === 650 && T.respecFee({ level: 45 }) === 650 && +pg.one(`select drachma from public.characters where id = '${cc}'`) === 4350, r2);
  setJob(cc, { level: 85, drachma: 4350, active: 'archer', jobs: { archer: { level: 85, exp: 0, tier: 3, path: null } } });
  learn(cc, uu, 'arc1_double');
  const r3 = JSON.parse(pg.one(`select public.respec_v2_skills('${cc}', ${rev(cc)})`, uu));
  ok('after the next advancement (job 3): free again', r3.free === true && r3.fee === 0, r3);
}

// ---- mode 'both': a node also takes its old skill's drachma price
{
  pg.q(`update private.v2_tree_config set value = value || '{"mode":"both"}' where key = 'tree'`);
  const uu = mkU('sv2_both'), cc = mkC(uu, 'Phaedra');
  setJob(cc, { level: 60, drachma: 0, active: 'warrior', jobs: { warrior: { level: 60, exp: 0, tier: 2, path: null } } });
  const price = +pg.one(`select coalesce((select price from private.job_skill_source where skill_id = 'pierce'), 0)`); // (war1_thrust's old skill)
  const e = learn(cc, uu, 'war1_thrust');
  pg.q(`update public.characters set drachma = ${price + 5} where id = '${cc}'`);
  const r = JSON.parse(pg.one(`select public.learn_v2_skill('${cc}', ${rev(cc)}, 'war1_thrust')`, uu));
  ok(`mode 'both': without the old price (${price}) NO_DRACHMA, with it learnt and the price taken`, price > 0 && e === 'NO_DRACHMA' && r.fee === price && +pg.one(`select drachma from public.characters where id = '${cc}'`) === 5, { price, e, fee: r?.fee });
  const p2 = JSON.parse(pg.one(`select public.learn_v2_skill('${cc}', ${rev(cc)}, 'war2_combo')`, uu)); // (crescent has no price: points only)
  ok("mode 'both': a node whose old skill had no price costs only its points", p2.fee === 0 && p2.v2.learnt.includes('war2_combo'), p2.fee);
  pg.q(`update private.v2_tree_config set value = value || '{"mode":"points"}' where key = 'tree'`);
}
ok('the RPCs are granted to signed-in players only', pg.q(`select has_function_privilege('anon', 'public.learn_v2_skill(uuid,int,text)', 'execute')::text || has_function_privilege('authenticated', 'public.learn_v2_skill(uuid,int,text)', 'execute')::text || has_function_privilege('anon', 'public.respec_v2_skills(uuid,int)', 'execute')::text`)[0] === 'falsetruefalse');
end();
