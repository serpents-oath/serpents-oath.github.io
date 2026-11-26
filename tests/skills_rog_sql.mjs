// ROGUE REWORK (Roy 26.11) on a plain local Postgres (tests/sql/pg.mjs: every migration in order, 20270102100000_skills_rogue.sql
// last): the server side of the rogue's 32 skills against the page's tables (js/skillsv4/rework_rog.js).
//   * the file is the generator's output (tools/skills_rog_sql.mjs --check), setup.sql carries it, it runs twice
//   * skill_v4_source: the 32 at their level, job tier and price, the budget 8 / 8 / 8 / 6 / 2; the 37 retired gone; the
//     warrior's, the archer's and the wizard's rows exactly as before the migration
//   * skills_v4_sync: a retired rogue skill she bought is paid back at its fee, once; the warrior's refunds still work
//   * learn_v4_skill: the exact unlock level (LEVEL_LOW one level below), the job tier, the price
//   * Cheat Death (skills_rog_state / skills_rog_cheat): her own character only, only when learnt and a rogue now, once an hour
//     on the server's clock (CHEAT_COOLDOWN within it), ready again after it
//   * Thread Seeker: private.skill_rog_thread_k 1.25 only for a rogue who owns it; ff_kills / ff_claim_row are the fateforge
//     migration's text with only the roll divided by it; anon may run none of it
//   PG_USER=pgsrog PG_PORT=9797 node tests/skills_rog_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ROGUE, ROG_KEPT, ROG_ID_OF } from '../js/skillsv4/rework_rog.js';
import { RETIRED_ROG } from '../js/skillsv4/index.js';
import { priceV4 } from '../js/skillsv4/kit.js';
import { ROG_MIGRATION, NEW_ORPHANS, retiredPrice, CHEAT, THREAD } from '../tools/skills_rog_sql.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`SKILLS ROG SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
const BUDGET = { 1: 8, 2: 8, 3: 8, 4: 6, 5: 2 };

let fresh = true; try { execFileSync('node', [new URL('../tools/skills_rog_sql.mjs', import.meta.url).pathname, '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('the migration is the generator\'s output (node tools/skills_rog_sql.mjs --check)', fresh);
const migDir = new URL('../server/supabase/migrations/', import.meta.url);
const mig = readFileSync(new URL(ROG_MIGRATION, migDir), 'utf8');
ok('setup.sql carries it', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.trimEnd()));
ok('no write outside its own tables and functions (campaign tables untouched; no role is granted)', !/\b(profiles|staff_role|is_admin|saves?)\b/.test(mig.replace(/private\.is_staff/g, ''))
  && !/grant\s+(?!execute on function public\.(skills_v4_sync|skills_rog_state|skills_rog_cheat|ff_kills)\()/.test(mig));
// the carried fateforge functions: the original text, with only Thread Seeker's lines added
{
  const fnText = (src, head) => { const i = src.indexOf(head); return src.slice(i, src.indexOf('$$;', i)); };
  const ff = readFileSync(new URL('20261229100000_fateforge_sources.sql', migDir), 'utf8');
  const norm = (s) => s.replace(/; tk double precision := 1/, '').replace(/\n\s*tk := private\.skill_rog_thread_k\(c\.id\);[^\n]*/, '')
    .replace(/random\(\) \/ private\.skill_rog_thread_k\(p_char\)/, 'random()').replace(/random\(\) \/ tk/, 'random()');
  for (const h of ['create or replace function public.ff_kills(', 'create or replace function private.ff_claim_row(']) {
    const a = fnText(ff, h), b = fnText(mig, h);
    ok(`${h.slice(27)}..: the fateforge text exactly, but for Thread Seeker's divided roll`, a.length > 200 && b !== a && norm(b) === a, b.length - a.length);
  }
}
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

// the state after the warrior/archer rework, with characters in it, then the migration on top (what the live project will see)
const pg = await startPg({ db: 'skills_rog', upTo: '20270101100000' });
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, level, drachma from public.characters where id = '${id}') x`));
const sync = (id, uid) => JSON.parse(pg.one(`select public.skills_v4_sync('${id}', ${row(id).rev})`, uid));
const learn = (id, uid, s) => pg.err(`select public.learn_v4_skill('${id}', ${row(id).rev}, '${s}')`, uid);
const set = (c, o) => pg.q(`update public.characters set ${o} where id = '${c}'`);
const others0 = pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job <> 'rogue' order by 1`);

const gone = RETIRED_ROG.find((r) => r.tier === 1), gone2 = RETIRED_ROG.find((r) => r.tier === 3), kept = ROG_KEPT[0];
const oldGone = NEW_ORPHANS[0];
// A: synced before the rogue's rework; owns a retired rogue skill (bought), a kept one (bought), an old paid skill whose
// successor is retired now
const uA = mkU('srog_a'), cA = mkC(uA, 'Nyx');
set(cA, `level = 120, drachma = 1000, active_job = 'rogue', jobs = '{"rogue":{"level":120,"exp":0,"tier":3,"path":null}}'`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cA}', '${gone.id}', 'learn', 4321), ('${cA}', '${kept}', 'learn', 999), ('${cA}', '${oldGone}', 'learn', 700)`);
const before = sync(cA, uA), dA0 = row(cA).drachma;
ok(`before the rework she owns ${gone.id} (${gone.en}) and ${kept}; nothing is refunded`, before.refund === 0 && before.skills.includes(gone.id) && before.skills.includes(kept), before.skills);
// B: never synced; bought a retired tier-3 skill
const uB = mkU('srog_b'), cB = mkC(uB, 'Erebia');
set(cB, `level = 90, drachma = 0, active_job = 'rogue', jobs = '{"rogue":{"level":90,"exp":0,"tier":3,"path":null}}'`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cB}', '${gone2.id}', 'learn', 0)`);

pg.migrate(ROG_MIGRATION);
ok('the migration applies on top of everything before it', true);
pg.migrate(ROG_MIGRATION);
ok('... and a second time (it can be pasted again)', true);

// ------------------------------------------------------------------------------------------------ the tables
{
  const src = Object.fromEntries(pg.q(`select skill_id, job, tier, lvl, cat, price, open, path from private.skill_v4_source where job = 'rogue'`).map((l) => { const [id, job, tier, lvl, cat, price, open, pth] = l.split('|'); return [id, { job, tier: +tier, lvl: +lvl, cat, price: +price, open, pth }]; }));
  ok('the rogue: exactly the 32', Object.keys(src).length === 32 && ROGUE.every((w) => src[w.id]), Object.keys(src).length);
  const bad = ROGUE.filter((w) => { const s = src[w.id]; return !s || s.tier !== w.tier || s.lvl !== w.lvl || s.cat !== w.cat || s.price !== priceV4(w.id) || s.open !== 't' || s.pth !== ''; }).map((w) => w.spec);
  ok('each at its unlock level, job tier, tab and price, sold, no calling', !bad.length, bad);
  let budget = true; for (let t = 1; t <= 5; t++) if (+pg.one(`select count(*) from private.skill_v4_source where job = 'rogue' and tier = ${t}`) !== BUDGET[t]) budget = false;
  ok('the budget 8 / 8 / 8 / 6 / 2', budget);
  ok(`the ${RETIRED_ROG.length} retired: gone from the source, listed with their price`, +pg.one(`select count(*) from private.skill_rog_retired`) === RETIRED_ROG.length && +pg.one(`select count(*) from private.skill_v4_source s join private.skill_rog_retired t using (skill_id)`) === 0
    && +pg.one(`select price from private.skill_rog_retired where skill_id = '${gone.id}'`) === retiredPrice(gone));
  ok('the warrior\'s, the archer\'s and the wizard\'s rows (and Salmon Toss): exactly as before', JSON.stringify(pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job <> 'rogue' order by 1`)) === JSON.stringify(others0), others0.length);
  ok(`no old skill converts to a retired one (${NEW_ORPHANS.length} more orphans)`, +pg.one(`select count(*) from private.skill_v4_legacy g join private.skill_rog_retired t using (skill_id)`) === 0
    && +pg.one(`select count(*) from private.skill_v4_orphan where skill_id in (${NEW_ORPHANS.map((o) => `'${o}'`).join(', ')})`) === NEW_ORPHANS.length);
  const fn = ['public.skills_v4_sync(uuid, int)', 'public.skills_rog_state(uuid, int)', 'public.skills_rog_cheat(uuid, int)', 'public.ff_kills(uuid, jsonb)'];
  ok('the functions: signed-in players only (anon may not run them)', fn.every((f) => pg.one(`select has_function_privilege('anon', '${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('authenticated', '${f}', 'execute')`) === 't'));
  ok('... the private ones: no player at all', ['private.skill_rog_thread_k(uuid)', 'private.ff_claim_row(uuid, text, text, text, text)'].every((f) => pg.one(`select has_function_privilege('authenticated', '${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('anon', '${f}', 'execute')`) === 'f'));
  ok('... security definer with an empty search_path', +pg.one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname, p.proname) in (('public', 'skills_v4_sync'), ('public', 'skills_rog_state'), ('public', 'skills_rog_cheat'), ('public', 'ff_kills'), ('private', 'skill_rog_thread_k'), ('private', 'ff_claim_row')) and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=""%'`) === 6);
  ok('the new tables: no direct access for a player', ['skill_rog_retired', 'skill_rog_cheat'].every((t) => pg.one(`select has_table_privilege('authenticated', 'private.${t}', 'select')`) === 'f' && pg.one(`select relrowsecurity from pg_class where oid = 'private.${t}'::regclass`) === 't'));
}

// ------------------------------------------------------------------------------------------------ the refund
{
  const r1 = sync(cA, uA), dA1 = row(cA).drachma;
  ok(`synced before the rework: her bought ${gone.id} paid back at its fee (4321) and her old ${oldGone} (700); the kept one not`, r1.refund === 5021 && dA1 - dA0 === 5021, { refund: r1.refund, credited: dA1 - dA0 });
  ok(`... ${gone.id} is no longer hers; ${kept} is, at no cost`, !r1.skills.includes(gone.id) && r1.skills.includes(kept), r1.skills);
  ok('the second call pays nothing (once a skill)', sync(cA, uA).refund === 0 && row(cA).drachma === dA1);
  ok('a retired skill is not sold (SKILL_NOT_SOLD)', learn(cA, uA, gone.id) === 'SKILL_NOT_SOLD');
  const rB = sync(cB, uB);
  ok(`a character who never synced: her bought ${gone2.id} at its listed price (a row with fee 0)`, rB.refund === retiredPrice(gone2) && row(cB).drachma === retiredPrice(gone2) && !rB.skills.includes(gone2.id), rB.refund);
  ok('another account\'s character: NOT_FOUND', pg.err(`select public.skills_v4_sync('${cA}', ${row(cA).rev})`, uB) === 'NOT_FOUND');
}

// ------------------------------------------------------------------------------------------------ the sale: exact levels
const u = mkU('srog_l'), c = mkC(u, 'Lethe');
{
  const bad = [];
  for (const w of ROGUE) {
    set(c, `active_job = 'rogue', drachma = 100000000, level = ${w.lvl - 1}, jobs = '{"rogue":{"level":1,"exp":0,"tier":${w.tier},"path":null}}'`);
    const low = learn(c, u, w.id);
    set(c, `level = ${w.lvl}, jobs = '{"rogue":{"level":1,"exp":0,"tier":${Math.max(1, w.tier - 1)},"path":null}}'`);
    const tier = w.tier > 1 ? learn(c, u, w.id) : 'TIER_LOW';
    set(c, `jobs = '{"rogue":{"level":1,"exp":0,"tier":${w.tier},"path":null}}'`);
    const d0 = row(c).drachma, got = learn(c, u, w.id), paid = d0 - row(c).drachma;
    if (low !== 'LEVEL_LOW' || tier !== 'TIER_LOW' || got !== 'NO_ERROR' || paid !== priceV4(w.id) || learn(c, u, w.id) !== 'SKILL_KNOWN') bad.push({ s: w.spec, low, tier, got, paid });
  }
  ok('the rogue\'s 32: LEVEL_LOW one level below, TIER_LOW a job below, sold at its level for its price, once', !bad.length, bad.slice(0, 4));
}

// ------------------------------------------------------------------------------------------------ Cheat Death's hour
{
  const st = (cc, uu) => JSON.parse(pg.one(`select public.skills_rog_state('${cc}', ${row(cc).rev})`, uu));
  const cheat = (cc, uu) => pg.err(`select public.skills_rog_cheat('${cc}', ${row(cc).rev})`, uu);
  ok(`${CHEAT} learnt (Lethe), never used: ready (cheat_ready_in 0)`, st(c, u).cheat_ready_in === 0);
  ok('the rise is recorded', cheat(c, u) === 'NO_ERROR' && +pg.one(`select count(*) from private.skill_rog_cheat where character_id = '${c}'`) === 1);
  const r1 = st(c, u).cheat_ready_in;
  ok('... then the state counts the hour down', r1 > 3590 && r1 <= 3600, r1);
  ok('a second rise within the hour: CHEAT_COOLDOWN (her death stands)', cheat(c, u) === 'CHEAT_COOLDOWN');
  pg.q(`update private.skill_rog_cheat set used_at = now() - interval '3601 seconds' where character_id = '${c}'`);
  ok('after the hour: ready again, and she may rise', st(c, u).cheat_ready_in === 0 && cheat(c, u) === 'NO_ERROR');
  ok('not learnt (A): NOT_LEARNT, nothing recorded', cheat(cA, uA) === 'NOT_LEARNT' && +pg.one(`select count(*) from private.skill_rog_cheat where character_id = '${cA}'`) === 0);
  set(c, `active_job = 'warrior'`);
  pg.q(`update private.skill_rog_cheat set used_at = now() - interval '3601 seconds' where character_id = '${c}'`);
  ok('learnt but playing another profession: NOT_LEARNT', cheat(c, u) === 'NOT_LEARNT');
  set(c, `active_job = 'rogue'`);
  ok('another account\'s character: NOT_FOUND (state and rise)', cheat(c, uB) === 'NOT_FOUND' && pg.err(`select public.skills_rog_state('${c}', 0)`, uB) === 'NOT_FOUND');
  ok('not signed in: NOT_SIGNED_IN', pg.err(`select public.skills_rog_cheat('${c}', 0)`) === 'NOT_SIGNED_IN');
}

// ------------------------------------------------------------------------------------------------ Thread Seeker
{
  const k = (cc) => +pg.one(`select private.skill_rog_thread_k('${cc}')`);
  ok(`${THREAD} owned by a rogue (Lethe): x1.25; without it (Nyx): x1`, k(c) === 1.25 && k(cA) === 1);
  set(c, `active_job = 'archer'`);
  ok('... the same character playing another profession: x1', k(c) === 1);
  set(c, `active_job = 'rogue'`);
  ok('ff_kills and ff_claim_row call it (the roll divided by it)', /random\(\) \/ tk/.test(pg.one(`select replace(prosrc, E'\n', ' ') from pg_proc where proname = 'ff_kills'`)) && /random\(\) \/ private\.skill_rog_thread_k\(p_char\)/.test(pg.one(`select replace(prosrc, E'\n', ' ') from pg_proc where proname = 'ff_claim_row'`)));
}
console.log(`(${ROG_ID_OF['ROG-05-01']} Cheat Death, ${ROG_ID_OF['ROG-04-02']} Thread Seeker)`);
end();
