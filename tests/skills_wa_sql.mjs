// WARRIOR & ARCHER REWORK (Roy 25.11) on a plain local Postgres (tests/sql/pg.mjs: every migration in order,
// 20270101100000_skills_war_arc.sql last): the server side of the 64 skills against the page's tables (js/skillsv4/rework.js).
//   * the file is the generator's output (tools/skills_wa_sql.mjs --check), setup.sql carries it, it runs twice
//   * skill_v4_source: the 64 at their level, job tier and price, the budget 8 / 8 / 8 / 6 / 2 a profession; the 65 retired
//     gone; the rogue's and the wizard's rows exactly as before the migration
//   * skills_v4_sync: a retired SKL skill she bought is paid back at its fee, once; a character converted BEFORE the rework is
//     paid for the newly retired ones (a bought row, an old paid skill whose successor is retired) and for nothing twice; a kept
//     skill stays hers at no cost; a retired skill is no longer hers and is not sold
//   * learn_v4_skill: the exact unlock level (LEVEL_LOW one level below), the job tier, the price; her level is remembered
//   * skills_wa_state / skills_wa_form: her own character only, the form only when learnt, the colour rolled once and the same
//     ever after, shown by the state only once revealed; anon may run none of it
//   PG_USER=pgswa PG_PORT=9796 node tests/skills_wa_sql.mjs
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { REWORK, BUDGET, KEPT, ID_OF, RW } from '../js/skillsv4/rework.js';
import { RETIRED_V4, SKILLS_V4 } from '../js/skillsv4/index.js';
import { priceV4 } from '../js/skillsv4/kit.js';
import { WA_MIGRATION, NEW_ORPHANS, retiredPrice } from '../tools/skills_wa_sql.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const end = () => { console.log(`SKILLS WA SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

let fresh = true; try { execFileSync('node', [new URL('../tools/skills_wa_sql.mjs', import.meta.url).pathname, '--check'], { stdio: 'pipe' }); } catch { fresh = false; }
ok('the migration is the generator\'s output (node tools/skills_wa_sql.mjs --check)', fresh);
const mig = readFileSync(new URL('../server/supabase/migrations/' + WA_MIGRATION, import.meta.url), 'utf8');
ok('setup.sql carries it', readFileSync(new URL('../server/supabase/setup.sql', import.meta.url), 'utf8').includes(mig.trimEnd()));
ok('no write outside its own tables and functions (campaign tables untouched; no role is granted)', !/\b(profiles|staff_role|is_admin|saves?)\b/.test(mig.replace(/private\.is_staff/g, '')) && !/grant\s+(?!execute on function public\.(skills_v4_sync|learn_v4_skill|skills_wa_state|skills_wa_form)\()/.test(mig));
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); end(); }

// the state before the rework, with characters in it, then the migration on top (what the live project will see)
const pg = await startPg({ db: 'skills_wa', upTo: '20261231100000' });
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const mkU = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
const mkC = (u, n) => pg.one(`select (public.create_character('${n}', '${LOOK}'::jsonb)).id`, u);
const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select rev, level, drachma from public.characters where id = '${id}') x`));
const sync = (id, uid) => JSON.parse(pg.one(`select public.skills_v4_sync('${id}', ${row(id).rev})`, uid));
const learn = (id, uid, s) => pg.err(`select public.learn_v4_skill('${id}', ${row(id).rev}, '${s}')`, uid);
const set = (c, o) => pg.q(`update public.characters set ${o} where id = '${c}'`);
const others0 = pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job not in ('warrior', 'archer') order by 1`);

const gone = RETIRED_V4.find((r) => r.job === 'warrior' && r.tier === 1), gone2 = RETIRED_V4.find((r) => r.job === 'archer' && r.tier === 2), kept = KEPT[0];
const oldGone = NEW_ORPHANS[0], oldKept = SKILLS_V4.find((r) => KEPT.includes(r.id) && r.replaces.length)?.replaces[0];
// A: converted to v4 before the rework; owns a retired skill (bought), a kept one (bought), an old paid skill whose successor
// is retired and an old paid one whose successor is kept
const uA = mkU('swa_a'), cA = mkC(uA, 'Myrto');
set(cA, `level = 120, drachma = 1000, active_job = 'warrior', jobs = '{"warrior":{"level":120,"exp":0,"tier":3,"path":null}}'`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cA}', '${gone.id}', 'learn', 4321), ('${cA}', '${kept}', 'learn', 999), ('${cA}', '${oldGone}', 'learn', 700)${oldKept ? `, ('${cA}', '${oldKept}', 'learn', 800)` : ''}`);
const before = sync(cA, uA), dA0 = row(cA).drachma;
ok(`before the rework she owns ${gone.id} (${gone.en}), ${kept} and the successors of her old ones; nothing is refunded`, before.refund === 0 && before.skills.includes(gone.id) && before.skills.includes(kept), before.skills);
// B: never synced; bought a retired archer skill
const uB = mkU('swa_b'), cB = mkC(uB, 'Kleio');
set(cB, `level = 60, drachma = 0, active_job = 'archer', jobs = '{"archer":{"level":60,"exp":0,"tier":2,"path":null}}'`);
pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cB}', '${gone2.id}', 'learn', 0), ('${cB}', '${gone.id}', 'admin', 0)`);

pg.migrate(WA_MIGRATION);
ok('the migration applies on top of everything before it', true);
pg.migrate(WA_MIGRATION);
ok('... and a second time (it can be pasted again)', true);

// ------------------------------------------------------------------------------------------------ the tables
{
  const src = Object.fromEntries(pg.q(`select skill_id, job, tier, lvl, cat, price, open, path from private.skill_v4_source where job in ('warrior', 'archer')`).map((l) => { const [id, job, tier, lvl, cat, price, open, pth] = l.split('|'); return [id, { job, tier: +tier, lvl: +lvl, cat, price: +price, open, pth }]; }));
  ok('the warrior and the archer: exactly the 64', Object.keys(src).length === 64 && REWORK.every((w) => src[w.id]), Object.keys(src).length);
  const bad = REWORK.filter((w) => { const s = src[w.id]; return !s || s.job !== w.job || s.tier !== w.tier || s.lvl !== w.lvl || s.cat !== w.cat || s.price !== priceV4(w.id) || s.open !== 't' || s.pth !== ''; }).map((w) => w.spec);
  ok('each at its unlock level, job tier, tab and price, sold, no calling', !bad.length, bad);
  let budget = true; for (const job of ['warrior', 'archer']) for (let t = 1; t <= 5; t++) if (+pg.one(`select count(*) from private.skill_v4_source where job = '${job}' and tier = ${t}`) !== BUDGET[t]) budget = false;
  ok('the budget 8 / 8 / 8 / 6 / 2 a profession', budget);
  ok('the 65 retired: gone from the source, listed with their price', +pg.one(`select count(*) from private.skill_wa_retired`) === RETIRED_V4.length && +pg.one(`select count(*) from private.skill_v4_source s join private.skill_wa_retired t using (skill_id)`) === 0
    && +pg.one(`select price from private.skill_wa_retired where skill_id = '${gone.id}'`) === retiredPrice(gone));
  ok('the rogue\'s and the wizard\'s rows (and Salmon Toss): exactly as before', JSON.stringify(pg.q(`select skill_id, job, path, tier, lvl, cat, price, open from private.skill_v4_source where job is null or job not in ('warrior', 'archer') order by 1`)) === JSON.stringify(others0), others0.length);
  ok(`no old skill converts to a retired one (${NEW_ORPHANS.length} more orphans); a kept one's old skill still converts`, +pg.one(`select count(*) from private.skill_v4_legacy g join private.skill_wa_retired t using (skill_id)`) === 0
    && +pg.one(`select count(*) from private.skill_v4_orphan where skill_id in (${NEW_ORPHANS.map((o) => `'${o}'`).join(', ')})`) === NEW_ORPHANS.length && (!oldKept || +pg.one(`select count(*) from private.skill_v4_legacy where old_id = '${oldKept}'`) === 1));
  const fn = ['public.skills_v4_sync(uuid, int)', 'public.learn_v4_skill(uuid, int, text)', 'public.skills_wa_state(uuid, int)', 'public.skills_wa_form(uuid, int, text, boolean)'];
  ok('the functions: signed-in players only (anon and public may not run them)', fn.every((f) => pg.one(`select has_function_privilege('anon', '${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('authenticated', '${f}', 'execute')`) === 't'));
  ok('... security definer with an empty search_path', +pg.one(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('skills_v4_sync', 'learn_v4_skill', 'skills_wa_state', 'skills_wa_form') and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=""%'`) === 4);
  ok('the new tables: no direct access for a player', ['skill_wa_retired', 'skill_wa_learnt', 'skill_wa_form', 'skill_wa_form_source'].every((t) => pg.one(`select has_table_privilege('authenticated', 'private.${t}', 'select')`) === 'f' && pg.one(`select relrowsecurity from pg_class where oid = 'private.${t}'::regclass`) === 't'));
}

// ------------------------------------------------------------------------------------------------ the refund
{
  const r1 = sync(cA, uA), dA1 = row(cA).drachma;
  ok(`a character converted before the rework: her bought ${gone.id} paid back at its fee (4321) and her old ${oldGone} (700); the kept ones not`, r1.refund === 5021 && dA1 - dA0 === 5021, { refund: r1.refund, credited: dA1 - dA0 });
  ok(`... ${gone.id} is no longer hers; ${kept} and the kept successor of ${oldKept} are, at no cost`, !r1.skills.includes(gone.id) && r1.skills.includes(kept) && (!oldKept || r1.skills.some((s) => SKILLS_V4.find((x) => x.id === s)?.replaces.includes(oldKept))), r1.skills);
  const r2 = sync(cA, uA);
  ok('the second call pays nothing (once a skill)', r2.refund === 0 && row(cA).drachma === dA1);
  ok('the refund rows: the two retired ones only', JSON.stringify(pg.q(`select skill_id from private.skill_v4_refund where character_id = '${cA}' order by 1`)) === JSON.stringify([gone.id, oldGone].sort()));
  ok('a retired skill is not sold (SKILL_NOT_SOLD)', learn(cA, uA, gone.id) === 'SKILL_NOT_SOLD');
  const rB = sync(cB, uB);
  ok(`a character who never synced: her bought ${gone2.id} at its listed price (a row with fee 0), a staff gift nothing`, rB.refund === retiredPrice(gone2) && row(cB).drachma === retiredPrice(gone2) && !rB.skills.includes(gone2.id) && !rB.skills.includes(gone.id), rB.refund);
  ok('another account\'s character: NOT_FOUND', pg.err(`select public.skills_v4_sync('${cA}', ${row(cA).rev})`, uB) === 'NOT_FOUND');
}

// ------------------------------------------------------------------------------------------------ the sale: exact levels
{
  const u = mkU('swa_l'), c = mkC(u, 'Thaleia');
  for (const job of ['warrior', 'archer']) {
    const bad = [];
    for (const w of REWORK.filter((x) => x.job === job)) {
      set(c, `active_job = '${job}', drachma = 100000000, level = ${w.lvl - 1}, jobs = '{"${job}":{"level":1,"exp":0,"tier":${w.tier},"path":null}}'`);
      const low = learn(c, u, w.id);
      set(c, `level = ${w.lvl}, jobs = '{"${job}":{"level":1,"exp":0,"tier":${Math.max(1, w.tier - 1)},"path":null}}'`);
      const tier = w.tier > 1 ? learn(c, u, w.id) : 'TIER_LOW';
      set(c, `jobs = '{"${job}":{"level":1,"exp":0,"tier":${w.tier},"path":null}}'`);
      const d0 = row(c).drachma, got = learn(c, u, w.id), paid = d0 - row(c).drachma;
      const at = +pg.one(`select level from private.skill_wa_learnt where character_id = '${c}' and skill_id = '${w.id}'`);
      if (low !== 'LEVEL_LOW' || tier !== 'TIER_LOW' || got !== 'NO_ERROR' || paid !== priceV4(w.id) || at !== w.lvl || learn(c, u, w.id) !== 'SKILL_KNOWN') bad.push({ s: w.spec, low, tier, got, paid, at });
    }
    ok(`the ${job}'s 32: LEVEL_LOW one level below, TIER_LOW a job below, sold at its level for its price, her level remembered, once`, !bad.length, bad.slice(0, 4));
  }
  const st = JSON.parse(pg.one(`select public.skills_wa_state('${c}', ${row(c).rev})`, u));
  ok('skills_wa_state: the level each was learnt at; no form shown before its reveal', REWORK.every((w) => st.learnt_at[w.id] === w.lvl) && st.forms.dragon === null && st.forms.eclipse === null, st.forms);
  const form = (k, done, who = u) => { try { return JSON.parse(pg.one(`select public.skills_wa_form('${c}', ${row(c).rev}, '${k}', ${done})`, who)); } catch (e) { return String(e.stderr || e.message).match(/ERROR:\s+([A-Z_]+)/)?.[1]; } };
  const f1 = form('dragon', false), f2 = form('dragon', false), f3 = form('dragon', true), f4 = form('dragon', false);
  ok('the dragon\'s colour: one of the five, rolled once, the same on every call; revealed only after the reveal is done', RW.get(ID_OF['WAR-05-01']).x.colors.includes(f1.color) && f1.revealed === false && f2.color === f1.color && f2.revealed === false && f3.revealed === false && f4.revealed === true && f4.color === f1.color, [f1, f4]);
  const e1 = form('eclipse', true);
  ok('the eclipse dragon: black or white', ['black', 'white'].includes(e1.color), e1);
  const st2 = JSON.parse(pg.one(`select public.skills_wa_state('${c}', ${row(c).rev})`, u));
  ok('... and the state shows both once revealed', st2.forms.dragon?.color === f1.color && st2.forms.eclipse?.color === e1.color);
  ok('an unknown form: BAD_FORM; another account: NOT_FOUND', form('hydra', false) === 'BAD_FORM' && form('dragon', false, uB) === 'NOT_FOUND' && pg.err(`select public.skills_wa_state('${c}', 0)`, uB) === 'NOT_FOUND');
  ok('a form she has not learnt: NOT_LEARNT (no colour is rolled)', (() => { try { pg.one(`select public.skills_wa_form('${cA}', ${row(cA).rev}, 'dragon', false)`, uA); return false; } catch (e) { return /NOT_LEARNT/.test(String(e.stderr)); } })() && +pg.one(`select count(*) from private.skill_wa_form where character_id = '${cA}'`) === 0);
  const colours = new Set(); for (let i = 0; i < 40; i++) { const uu = mkU('swa_r' + i), cc = mkC(uu, 'Roll' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + Math.floor(i / 26))); pg.q(`insert into private.job_skill_learnt (character_id, skill_id, source, fee) values ('${cc}', '${ID_OF['WAR-05-01']}', 'admin', 0)`); colours.add(JSON.parse(pg.one(`select public.skills_wa_form('${cc}', 0, 'dragon', false)`, uu)).color); }
  ok('40 characters roll more than one colour, all from the five (the server\'s dice)', colours.size > 1 && [...colours].every((x) => RW.get(ID_OF['WAR-05-01']).x.colors.includes(x)), [...colours]);
  // a skill hers before the rework (kept): counted from the level she is first seen at
  const stA = JSON.parse(pg.one(`select public.skills_wa_state('${cA}', ${row(cA).rev})`, uA));
  ok(`a kept skill owned before today counts from her level now (${kept}: 120), and stays there`, stA.learnt_at[kept] === 120 && (set(cA, 'level = 130'), JSON.parse(pg.one(`select public.skills_wa_state('${cA}', ${row(cA).rev})`, uA)).learnt_at[kept] === 120));
}
end();
