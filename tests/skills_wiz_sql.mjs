// WIZARD REWORK (Roy 27.11) on a plain local Postgres (tests/sql/pg.mjs: every migration in order, 20270103100000_skills_wizard.sql
// last): the server side of the wizard's 56 skills against the page's tables (js/skillsv4/rework_wiz.js).
//   * the file is the generator's output (tools/skills_wiz_sql.mjs --check), setup.sql carries it, it runs twice
//   * skill_v4_source: the 56 at their level, job tier, calling (hecate / asclepius; job 1 none) and price, the budget 8 shared,
//     then 8 / 8 / 6 / 2 a calling; the 69 retired gone; the warrior's, the archer's and the rogue's rows exactly as before
//   * skills_v4_sync: a retired wizard skill she bought is paid back at its fee, once
//   * learn_v4_skill: the exact unlock level (LEVEL_LOW one level below), the job tier, the calling (PATH_INVALID), the price
//   * the Drakon's colour (skills_wa_form 'drakon'): rolled once from its four, only when learnt; the dragon forms untouched
//   * the long waits (skills_wiz_state / skills_wiz_use): her own character only, only when learnt and a wizard now, once a wait
//     on the server's clock (WIZ_COOLDOWN within it), ready again after it, BAD_KEY; anon may run none of it
//   PG_USER=pgswiz PG_PORT=9798 node tests/skills_wiz_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { WIZARD, WIZ_KEPT, WIZ_ID_OF } from '../js/skillsv4/rework_wiz.js';
import { RETIRED_WIZ, OLD_PATH } from '../js/skillsv4/index.js';
import { priceV4 } from '../js/skillsv4/kit.js';
import { WIZ_MIGRATION, NEW_ORPHANS, LONG_KEYS, DRAKON } from '../tools/skills_wiz_sql.mjs';
import { retiredPrice } from '../tools/skills_rog_sql.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`SKILLS WIZ SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
const BUDGET = { 1: 8, 2: 8, 3: 8, 4: 6, 5: 2 };

let fresh = true; try { execFileSync('node', [new URL('../tools/skills_wiz_sql.mjs', import.meta.url).pathname, '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('the migration is the generator\'s output (node tools/skills_wiz_sql.mjs --check)', fresh);
const migDir = new URL('../server/supabase/migrations/', import.meta.url);
const mig = readFileSync(new URL(WIZ_MIGRATION, migDir), 'utf8');
ok('setup.sql carries it', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.trimEnd()));
ok('no write outside its own tables and functions (campaign tables untouched; no role is granted)', !/\b(profiles|staff_role|is_admin|saves?)\b/.test(mig.replace(/private\.is_staff/g, ''))
  && !/grant\s+(?!execute on function public\.(skills_v4_sync|skills_wiz_state|skills_wiz_use)\()/.test(mig));
ok('the form source: only the Drakon\'s row is written (no delete of the dragon forms)', !/delete from private\.skill_wa_form_source/.test(mig) && /on conflict \(form\) do update/.test(mig));
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

const pg = await startPg({ db: 'skills_wiz', upTo: '20270102100000' });
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, level, drachma from public.characters where id = '${id}') x`));
const sync = (id, uid) => JSON.parse(pg.one(`select public.skills_v4_sync('${id}', ${row(id).rev})`, uid));
const learn = (id, uid, s) => pg.err(`select public.learn_v4_skill('${id}', ${row(id).rev}, '${s}')`, uid);
const set = (c, o) => pg.q(`update public.characters set ${o} where id = '${c}'`);
const others0 = pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job <> 'mage' order by 1`);
const forms0 = pg.q(`select form, skill_id, colors from private.skill_wa_form_source order by 1`);
const mageJobs = (lvl, tier, pth) => `'{"mage":{"level":${lvl},"exp":0,"tier":${tier},"path":${pth ? `"${pth}"` : 'null'}}}'`;

const gone = RETIRED_WIZ.find((r) => r.tier === 1), gone2 = RETIRED_WIZ.find((r) => r.tier === 3), kept = WIZ_KEPT[0];
const oldGone = NEW_ORPHANS[0];
// A: synced before the rework; owns a retired wizard skill (bought), a kept one (bought), an old paid skill whose successor is retired
const uA = mkU('swiz_a'), cA = mkC(uA, 'Circe');
set(cA, `level = 120, drachma = 1000, active_job = 'mage', jobs = ${mageJobs(120, 3, 'hecate')}`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cA}', '${gone.id}', 'learn', 4321), ('${cA}', '${kept}', 'learn', 999), ('${cA}', '${oldGone}', 'learn', 700)`);
const before = sync(cA, uA), dA0 = row(cA).drachma;
ok(`before the rework she owns ${gone.id} (${gone.en}) and ${kept}; nothing is refunded`, before.refund === 0 && before.skills.includes(gone.id) && before.skills.includes(kept), before.skills);
const uB = mkU('swiz_b'), cB = mkC(uB, 'Medea');
set(cB, `level = 90, drachma = 0, active_job = 'mage', jobs = ${mageJobs(90, 3, 'asclepius')}`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cB}', '${gone2.id}', 'learn', 0)`);

pg.migrate(WIZ_MIGRATION);
ok('the migration applies on top of everything before it', true);
pg.migrate(WIZ_MIGRATION);
ok('... and a second time (it can be pasted again)', true);

// ------------------------------------------------------------------------------------------------ the tables
{
  const src = Object.fromEntries(pg.q(`select skill_id, job, tier, lvl, cat, price, open, path from private.skill_v4_source where job = 'mage'`).map((l) => { const [id, job, tier, lvl, cat, price, open, pth] = l.split('|'); return [id, { job, tier: +tier, lvl: +lvl, cat, price: +price, open, pth }]; }));
  ok('the wizard: exactly the 56', Object.keys(src).length === 56 && WIZARD.every((w) => src[w.id]), Object.keys(src).length);
  const bad = WIZARD.filter((w) => { const s = src[w.id]; return !s || s.tier !== w.tier || s.lvl !== w.lvl || s.cat !== w.cat || s.price !== priceV4(w.id) || s.open !== 't' || s.pth !== (w.path ? OLD_PATH[w.path] : ''); }).map((w) => w.spec);
  ok('each at its unlock level, job tier, tab, calling and price, sold', !bad.length, bad);
  let budget = true;
  for (let t = 1; t <= 5; t++) for (const p of t === 1 ? [null] : ['hecate', 'asclepius']) if (+pg.one(`select count(*) from private.skill_v4_source where job = 'mage' and tier = ${t} and path ${p ? `= '${p}'` : 'is null'}`) !== BUDGET[t]) budget = false;
  ok('the budget: 8 shared, then 8 / 8 / 6 / 2 a calling', budget);
  ok(`the ${RETIRED_WIZ.length} retired: gone from the source, listed with their price`, +pg.one(`select count(*) from private.skill_wiz_retired`) === RETIRED_WIZ.length && +pg.one(`select count(*) from private.skill_v4_source s join private.skill_wiz_retired t using (skill_id)`) === 0
    && +pg.one(`select price from private.skill_wiz_retired where skill_id = '${gone.id}'`) === retiredPrice(gone));
  ok('the warrior\'s, the archer\'s and the rogue\'s rows (and Salmon Toss): exactly as before', JSON.stringify(pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job <> 'mage' order by 1`)) === JSON.stringify(others0), others0.length);
  ok(`no old skill converts to a retired one (${NEW_ORPHANS.length} more orphans)`, +pg.one(`select count(*) from private.skill_v4_legacy g join private.skill_wiz_retired t using (skill_id)`) === 0
    && +pg.one(`select count(*) from private.skill_v4_orphan where skill_id in (${NEW_ORPHANS.map((o) => `'${o}'`).join(', ')})`) === NEW_ORPHANS.length);
  const fn = ['public.skills_v4_sync(uuid, int)', 'public.skills_wiz_state(uuid, int)', 'public.skills_wiz_use(uuid, int, text)'];
  ok('the functions: signed-in players only (anon may not run them)', fn.every((f) => pg.one(`select has_function_privilege('anon', '${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('authenticated', '${f}', 'execute')`) === 't'));
  ok('... security definer with an empty search_path', +pg.one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname, p.proname) in (('public', 'skills_v4_sync'), ('public', 'skills_wiz_state'), ('public', 'skills_wiz_use')) and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=""%'`) === 3);
  ok('the new tables: no direct access for a player', ['skill_wiz_retired', 'skill_wiz_long'].every((t) => pg.one(`select has_table_privilege('authenticated', 'private.${t}', 'select')`) === 'f' && pg.one(`select relrowsecurity from pg_class where oid = 'private.${t}'::regclass`) === 't'));
  const forms1 = pg.q(`select form, skill_id, colors from private.skill_wa_form_source order by 1`);
  ok(`the form source: the warrior's dragon and eclipse as before, and drakon (${DRAKON}, four colours)`, JSON.stringify(forms1.filter((l) => !l.startsWith('drakon|'))) === JSON.stringify(forms0) && forms1.some((l) => l === `drakon|${DRAKON}|{green,yellow,red,blue}`), forms1);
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
}

// ------------------------------------------------------------------------------------------------ the sale: exact levels and the calling
const u = mkU('swiz_l'), c = mkC(u, 'Hekate');
{
  const bad = [];
  for (const w of WIZARD) {
    const pth = w.path ? OLD_PATH[w.path] : 'hecate', other = pth === 'hecate' ? 'asclepius' : 'hecate';
    set(c, `active_job = 'mage', drachma = 100000000, level = ${w.lvl - 1}, jobs = ${mageJobs(1, w.tier, pth)}`);
    const low = learn(c, u, w.id);
    set(c, `level = ${w.lvl}, jobs = ${mageJobs(1, Math.max(1, w.tier - 1), pth)}`);
    const tier = w.tier > 1 ? learn(c, u, w.id) : 'TIER_LOW';
    set(c, `jobs = ${mageJobs(1, w.tier, other)}`);
    const wrong = w.path ? learn(c, u, w.id) : 'PATH_INVALID';
    set(c, `jobs = ${mageJobs(1, w.tier, pth)}`);
    const d0 = row(c).drachma, got = learn(c, u, w.id), paid = d0 - row(c).drachma;
    if (low !== 'LEVEL_LOW' || tier !== 'TIER_LOW' || wrong !== 'PATH_INVALID' || got !== 'NO_ERROR' || paid !== priceV4(w.id) || learn(c, u, w.id) !== 'SKILL_KNOWN') bad.push({ s: w.spec, low, tier, wrong, got, paid });
  }
  ok('the wizard\'s 56: LEVEL_LOW one level below, TIER_LOW a job below, PATH_INVALID for the other calling, sold at its level for its price, once', !bad.length, bad.slice(0, 4));
}

// ------------------------------------------------------------------------------------------------ the Drakon's colour
{
  const form = (cc, uu, done = false) => pg.err(`select public.skills_wa_form('${cc}', ${row(cc).rev}, 'drakon', ${done})`, uu);
  const formR = (cc, uu, done = false) => JSON.parse(pg.one(`select public.skills_wa_form('${cc}', ${row(cc).rev}, 'drakon', ${done})`, uu));
  ok('not learnt (Medea): NOT_LEARNT', form(cB, uB) === 'NOT_LEARNT');
  const a = formR(c, u), b = formR(c, u, true), d = formR(c, u);
  ok(`learnt (Hekate): one of the four, the same ever after; revealed once p_done`, ['green', 'yellow', 'red', 'blue'].includes(a.color) && a.color === b.color && b.color === d.color && a.revealed === false && d.revealed === true, [a, d]);
}

// ------------------------------------------------------------------------------------------------ the long waits
{
  const st = (cc, uu) => JSON.parse(pg.one(`select public.skills_wiz_state('${cc}', ${row(cc).rev})`, uu)).ready_in;
  const use = (cc, uu, k) => pg.err(`select public.skills_wiz_use('${cc}', ${row(cc).rev}, '${k}')`, uu);
  const s0 = st(c, u);
  ok('both learnt (Hekate), never used: ready (0 / 0)', s0.eclipse === 0 && s0.muses === 0, s0);
  ok('Eclipse Incarnate is recorded', use(c, u, 'eclipse') === 'NO_ERROR' && +pg.one(`select count(*) from private.skill_wiz_long where character_id = '${c}'`) === 1);
  const r1 = st(c, u);
  ok('... the state counts its 420 s down, the Muses still ready', r1.eclipse > 410 && r1.eclipse <= 420 && r1.muses === 0, r1);
  ok('a second cast within it: WIZ_COOLDOWN', use(c, u, 'eclipse') === 'WIZ_COOLDOWN');
  ok('the Muses: once an hour', use(c, u, 'muses') === 'NO_ERROR' && st(c, u).muses > 3590 && use(c, u, 'muses') === 'WIZ_COOLDOWN');
  pg.q(`update private.skill_wiz_long set used_at = now() - interval '3601 seconds' where character_id = '${c}'`);
  ok('after the wait: ready again, and she may cast', st(c, u).eclipse === 0 && st(c, u).muses === 0 && use(c, u, 'eclipse') === 'NO_ERROR');
  ok('an unknown key: BAD_KEY', use(c, u, 'dragon') === 'BAD_KEY');
  ok('not learnt (Medea): NOT_LEARNT, nothing recorded', use(cB, uB, 'muses') === 'NOT_LEARNT' && +pg.one(`select count(*) from private.skill_wiz_long where character_id = '${cB}'`) === 0);
  set(c, `active_job = 'warrior'`);
  ok('learnt but playing another profession: NOT_LEARNT', use(c, u, 'muses') === 'NOT_LEARNT');
  set(c, `active_job = 'mage'`);
  ok('another account\'s character: NOT_FOUND (state and cast)', use(c, uB, 'muses') === 'NOT_FOUND' && pg.err(`select public.skills_wiz_state('${c}', 0)`, uB) === 'NOT_FOUND');
  ok('not signed in: NOT_SIGNED_IN', pg.err(`select public.skills_wiz_use('${c}', 0, 'muses')`) === 'NOT_SIGNED_IN');
}
console.log(`(${LONG_KEYS.eclipse} Eclipse Incarnate, ${LONG_KEYS.muses} Blessing of the Muses, ${WIZ_ID_OF['WIZ-D-05-01']} Drakon of the Four)`);
end();
