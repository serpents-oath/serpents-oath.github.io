// SKILLS V4 batch 0 (Roy 15.11) on a plain local Postgres (tests/sql/pg.mjs: every migration in order, 20261218100000_skills_v4.sql
// last): the server side of the new skill system, against the page's rules (js/skillsv4/kit.js).
//   * the tables: 193 skills (the 11 authored open), the successors and the 96 orphans as kit.js has them; the file is the
//     generator's output (tools/skillsv4_sql.mjs --check) and setup.sql carries it
//   * skills_v4_sync: her orphans refunded once (a learnt row's fee, a grandfathered row's source price, a hall skill in her saved
//     kit its hall price; a gift nothing), the drachmas credited, the second call refunds nothing; her paid old skills' successors
//     and her bought SKL ids come back as hers; a refunded skill leaves her old kit at the next save (job_skill_kept), a
//     converted one stays; a character that never syncs keeps everything as before
//   * learn_v4_skill: kit.js learnProblemV4's codes (SKILL_NOT_SOLD for Salmon Toss and a skill not authored yet, NO_JOB,
//     TIER_LOW by her standing in the skill's profession (Roy r37: another profession's skill is sold), PATH_INVALID, LEVEL_LOW, SKILL_KNOWN, NO_DRACHMA) and priceV4's price
//   * the migration runs twice (it can be pasted again)
//   PG_USER=pgsv4 PG_PORT=9795 node tests/skillsv4_sql.mjs
import '../tools/skillsv4_pre_wa.mjs'; // (Roy 25.11: batch 0 as it was; the warrior & archer rework on top of it is tests/skills_wa_sql.mjs)
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ORPHANS, priceV4, refundable, successor } from '../js/skillsv4/kit.js';
import { AUTHORED_IDS } from '../tools/skillsv4_sql.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`SKILLS V4 SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

const MIG = new URL('../server/supabase/migrations/20261218100000_skills_v4.sql', import.meta.url);
let fresh = true; try { execFileSync('node', [new URL('../tools/skillsv4_sql.mjs', import.meta.url).pathname, '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('the migration is the generator\'s output (node tools/skillsv4_sql.mjs --check)', fresh);
const mig = readFileSync(MIG, 'utf8');
ok('setup.sql carries it (appended by hand; later migrations follow it)', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.trimEnd()));
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'skills_v4', upTo: '20261231100000' }); // (everything before 20270101100000_skills_war_arc.sql)
ok('every migration applies, 20261218100000_skills_v4.sql among them (later ones follow it)', pg.files.includes('20261218100000_skills_v4.sql'), pg.files.slice(-2));
pg.migrate('20261218100000_skills_v4.sql');
ok('the migration runs a second time (it can be pasted again)', true);
ok(`193 skills, ${AUTHORED_IDS.size} open (the authored ones); the orphans as kit.js ORPHANS`, +pg.one('select count(*) from private.skill_v4_source') === 193 && +pg.one('select count(*) from private.skill_v4_source where open') === AUTHORED_IDS.size
  && JSON.stringify(pg.q('select skill_id from private.skill_v4_orphan order by 1')) === JSON.stringify([...ORPHANS].sort()));
ok('Charge\'s successor is Salmon Toss; Pierce\'s Bronze Cut', pg.one(`select skill_id from private.skill_v4_legacy where old_id = 'charge'`) === 'SKL-000' && pg.one(`select skill_id from private.skill_v4_legacy where old_id = 'pierce'`) === successor('pierce'));
ok('the functions: signed-in players only (anon may not run them)', pg.one(`select has_function_privilege('anon', 'public.skills_v4_sync(uuid, int)', 'execute')`) === 'f' && pg.one(`select has_function_privilege('anon', 'public.learn_v4_skill(uuid, int, text)', 'execute')`) === 'f'
  && pg.one(`select has_function_privilege('authenticated', 'public.learn_v4_skill(uuid, int, text)', 'execute')`) === 't');

const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, world, drachma from public.characters where id = '${id}') x`));
const save = (id, uid, w) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify(w).replace(/'/g, "''")}'::jsonb, ${row(id).rev})`, uid);
const sync = (id, uid) => JSON.parse(pg.one(`select public.skills_v4_sync('${id}', ${row(id).rev})`, uid));
const learn = (id, uid, s) => pg.err(`select public.learn_v4_skill('${id}', ${row(id).rev}, '${s}')`, uid);
const SRC = Object.fromEntries(pg.q(`select skill_id || '|' || src || '|' || price || '|' || job || '|' || tier from private.job_skill_source`).map((l) => { const [id, src, price, job, tier] = l.split('|'); return [id, { src, price: +price, job, tier: +tier }]; }));

// ------------------------------------------------------------------------------------------------ the refund
{
  // her old skills: a paid orphan (a learnt row, fee), a grandfathered orphan (fee 0: its source's price), a hall orphan in her
  // kit (no row), a paid skill with a successor (converted, never refunded), a gift orphan (never paid for)
  const orph = (src, job) => ORPHANS.find((o) => SRC[o]?.src === src && (!job || SRC[o].job === job));
  const paid = orph('priest') || orph('lesson'), grand = ORPHANS.find((o) => o !== paid && ['priest', 'lesson', 'ult', 'arrow'].includes(SRC[o]?.src)), hall = orph('hall', 'warrior') || orph('hall');
  const gift = ORPHANS.find((o) => ['gift', 'oath'].includes(SRC[o]?.src));
  const conv = Object.keys(SRC).find((o) => successor(o) && ['priest', 'lesson', 'ult'].includes(SRC[o].src));
  const u = mkU('sv4_a'), c = mkC(u, 'Myrto');
  pg.q(`update public.characters set level = 80, drachma = 1000, active_job = 'warrior', jobs = '{"warrior":{"level":80,"exp":0,"tier":2,"path":null}}' where id = '${c}'`);
  pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${c}', '${paid}', 'learn', 777), ('${c}', '${grand}', 'grandfather', 0), ('${c}', '${conv}', 'learn', 500)`);
  const kit = ['charge', hall, gift, conv, paid, grand].filter(Boolean);
  save(c, u, { hero: { jobKit: { warrior: { skills: kit, slots: [hall, conv, null, null, null, null], ult: null } } } });
  const keptBefore = row(c).world.hero.jobKit.warrior.skills;
  const learnt = [{ skill_id: paid, fee: 777, source: 'learn' }, { skill_id: grand, fee: 0, source: 'grandfather' }, { skill_id: conv, fee: 500, source: 'learn' }];
  let want = 0; for (const v of refundable(learnt, keptBefore).values()) want += v;
  const d0 = row(c).drachma, r1 = sync(c, u), d1 = row(c).drachma;
  ok(`skills_v4_sync refunds her orphans as kit.js refundable does (${paid} 777, ${grand} its price, ${hall} its hall price; not ${gift}, not ${conv}): ${want}`, r1.refund === want && want === 777 + SRC[grand].price + (hall && keptBefore.includes(hall) ? SRC[hall].price : 0) && d1 - d0 === want && r1.drachma === d1, { r1: { refund: r1.refund }, want, d0, d1, keptBefore });
  const rf = pg.q(`select skill_id from private.skill_v4_refund where character_id = '${c}' order by 1`);
  ok('the refund rows: exactly the orphans paid back (never the gift, never the converted one)', JSON.stringify(rf) === JSON.stringify([paid, grand, hall].filter((x) => x && keptBefore.includes(x) || x === paid || x === grand).sort()), rf);
  ok(`her v4 skills: the successor of her paid ${conv} (${successor(conv)})`, r1.skills.includes(successor(conv)), r1.skills);
  const r2 = sync(c, u);
  ok('the second call refunds nothing (once per character)', r2.refund === 0 && row(c).drachma === d1, r2.refund);
  save(c, u, { hero: { jobKit: { warrior: { skills: kit, slots: [hall, conv, null, null, null, null], ult: null } } } });
  const after = row(c).world.hero.jobKit.warrior;
  ok('her next save: the refunded skills leave her old kit (and its bar), the converted one and the rest stay', ![paid, grand, hall].some((x) => after.skills.includes(x)) && after.skills.includes(conv) && after.skills.includes('charge') && after.slots[0] === null && after.slots[1] === conv, after);
  // a character that never syncs: nothing changes for her
  const u2 = mkU('sv4_b'), c2 = mkC(u2, 'Kleio');
  pg.q(`update public.characters set level = 80, active_job = 'warrior', jobs = '{"warrior":{"level":80,"exp":0,"tier":2,"path":null}}' where id = '${c2}'`);
  pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${c2}', '${paid}', 'learn', 777)`);
  save(c2, u2, { hero: { jobKit: { warrior: { skills: ['charge', paid, hall].filter(Boolean), slots: [paid, null, null, null, null, null], ult: null } } } });
  const k2 = row(c2).world.hero.jobKit.warrior;
  ok('a character whose page never syncs keeps every old skill exactly (the switch off)', k2.skills.includes(paid) && (!hall || k2.skills.includes(hall)) && k2.slots[0] === paid, k2);
  // someone else's character
  const u3 = mkU('sv4_c');
  ok('another account\'s character: NOT_FOUND', pg.err(`select public.skills_v4_sync('${c}', ${row(c).rev})`, u3) === 'NOT_FOUND');
}

// ------------------------------------------------------------------------------------------------ learn_v4_skill
{
  const u = mkU('sv4_l'), c = mkC(u, 'Thaleia');
  const set = (o) => pg.q(`update public.characters set ${o} where id = '${c}'`);
  set(`level = 60, drachma = 0, active_job = null, jobs = '{}'`);
  const soon = Array.from({ length: 193 }, (_, i) => 'SKL-' + String(i).padStart(3, '0')).find((id) => !AUTHORED_IDS.has(id));
  ok(`Salmon Toss is never sold (SKILL_NOT_SOLD); nor a skill not authored yet (${soon})`, learn(c, u, 'SKL-000') === 'SKILL_NOT_SOLD' && (!soon || learn(c, u, soon) === 'SKILL_NOT_SOLD') && learn(c, u, 'SKL-999') === 'SKILL_NOT_SOLD');
  ok('no job: NO_JOB', learn(c, u, 'SKL-001') === 'NO_JOB');
  set(`active_job = 'mage', jobs = '{"mage":{"level":60,"exp":0,"tier":1,"path":null}}'`);
  ok('Roy r37: a wizard buys a warrior\'s job-1 skill (her standing in the warrior\'s line: job 1); its job-2 skill: TIER_LOW', learn(c, u, 'SKL-001') === 'NO_DRACHMA' && learn(c, u, 'SKL-009') === 'TIER_LOW');
  set(`jobs = '{"mage":{"level":60,"exp":0,"tier":1,"path":null},"warrior":{"level":40,"exp":0,"tier":2,"path":null}}'`);
  ok('... with the warrior as her second job at job 2, its job-2 skill passes the tier (then her level: LEVEL_LOW for 79)', learn(c, u, 'SKL-009') === 'NO_DRACHMA' && learn(c, u, 'SKL-016') === 'LEVEL_LOW');
  set(`jobs = '{"mage":{"level":60,"exp":0,"tier":1,"path":null},"warrior":{"level":40,"exp":0,"tier":2,"path":null,"archived":true}}'`);
  ok('... an archived second job does not count (TIER_LOW)', learn(c, u, 'SKL-009') === 'TIER_LOW');
  set(`active_job = 'warrior', jobs = '{"warrior":{"level":60,"exp":0,"tier":1,"path":null}}'`);
  ok('a job-2 skill at job 1: TIER_LOW', learn(c, u, 'SKL-009') === 'TIER_LOW');
  set(`level = 20`);
  ok('War Breath (27) at 20: LEVEL_LOW', learn(c, u, 'SKL-003') === 'LEVEL_LOW');
  set(`level = 60`);
  ok('short of its price: NO_DRACHMA', learn(c, u, 'SKL-003') === 'NO_DRACHMA');
  set(`drachma = 100000`);
  const d0 = row(c).drachma, r = learn(c, u, 'SKL-003');
  ok(`War Breath bought at priceV4 (${priceV4('SKL-003')})`, r === 'NO_ERROR' && d0 - row(c).drachma === priceV4('SKL-003'), { r, paid: d0 - row(c).drachma });
  ok('... once (SKILL_KNOWN)', learn(c, u, 'SKL-003') === 'SKILL_KNOWN');
  pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${c}', 'pierce', 'learn', 1500)`);
  ok(`a skill she owns through a paid old one (pierce -> ${successor('pierce')}): SKILL_KNOWN`, learn(c, u, successor('pierce')) === 'SKILL_KNOWN');
  ok('her sync lists what she bought', JSON.parse(pg.one(`select public.skills_v4_sync('${c}', ${row(c).rev})`, u)).skills.includes('SKL-003'));
  set(`active_job = 'mage', jobs = '{"mage":{"level":60,"exp":0,"tier":1,"path":null}}'`);
  ok('a wizard of job 1 buys Mana Bloom (the shared job 1: no calling needed)', learn(c, u, 'SKL-126') === 'NO_ERROR');
}
end();
