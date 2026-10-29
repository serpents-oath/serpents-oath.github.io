// BETA ONLINE (Roy 29.10): the server keeps two rules the browser kept until now
// (server/supabase/migrations/20261106120000_server_checks.sql):
//   sql    on a plain local Postgres (tests/sql/pg.mjs: every migration in order; skipped when there is none):
//          job_advance asks for the quest in front of each advance (QUEST_NEEDED): the first oath (the master's trial), each
//          tier (the job's tier quest; the mage's of her path: tier 2 the path asked for), the second oath (q_oath_<job>);
//          a quest counts when it is done or she stands on its last step ('back'); its other checks still come first
//          (LEVEL_LOW, STAT_LOW, PATH_INVALID); a broken quests record is not a pass; a GM is not held to it (and it is
//          logged). replace_job takes the price itself (500 + 20 x level, one Water of Lethe; NO_DRACHMA when short).
//          (trade_confirm's TRADE_UNTRADEABLE: tests/trade_sql.mjs, against the stand-in js/online/tradedev.js.)
//          setup.sql is up to date (make-setup.mjs --check).
//   lists  the online game booted in a browser: the server's untradeable list (and tradedev.js's) is exactly the game's quest
//          items and keys and the two creation outfits; private.job_quest is exactly the game's job quests, with their
//          last step ('back'); the browser's trade window offers none of the untradeable things.
//   node tests/server_checks.mjs [sql|lists]      Env: PORT (default 9764), PG_USER / PG_PORT (tests/sql/pg.mjs)
// Prints one line per check and "SERVER CHECKS: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { UNTRADEABLE } from '../js/online/tradedev.js';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9764);
const MIG = readFileSync(path.join(ROOT, 'server/supabase/migrations/20261106120000_server_checks.sql'), 'utf8');
const between = (tag) => MIG.slice(MIG.indexOf(`-- ${tag}:begin`), MIG.indexOf(`-- ${tag}:end`));
const sqlUntradeable = [...between('untradeable').matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);
const sqlQuests = [...between('job_quest').matchAll(/\('(q_\w+)', '(\w+)', '(\w+)', (\d), (null|'\w+'), (\d+)\)/g)]
  .map((m) => ({ id: m[1], job: m[2], oath: m[3], tier: +m[4], path: m[5] === 'null' ? null : m[5].slice(1, -1), last: +m[6] }));
const sorted = (a) => [...a].sort();
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  ok('setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'server_checks' });
    ok('sql: every migration applies on a fresh database, server_checks last', pg.files.at(-1) === '20261106120000_server_checks.sql', pg.files.slice(-2));
    ok('sql: the job_quest table holds the migration\'s rows', +pg.one('select count(*) from private.job_quest') === sqlQuests.length && sqlQuests.length === 28, sqlQuests.length);
    const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
    const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
    const row = (id) => JSON.parse(pg.one(`select row_to_json(x) from (select level, rev, lethe, drachma, jobs, active_job, alloc from public.characters where id = '${id}') x`));
    const set = (id, o) => pg.q(`update public.characters set ${Object.entries(o).map(([k, v]) => `${k} = ${typeof v === 'object' ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : v}`).join(', ')} where id = '${id}'`);
    const quests = (id, q) => set(id, { world: { hero: { items: {} }, pos: [3, 4], quests: q } });
    const adv = (id, uid, job, p = null) => pg.err(`select public.job_advance('${id}', '${job}', ${row(id).rev}${p ? `, '${p}'` : ''})`, uid);

    // ---- the warrior: the first oath, a tier, then the archer as the second oath
    const u = user('kallimache'), c = mk(u, 'Kallimache');
    set(c, { level: 9 }); quests(c, {});
    ok('sql: under level 10 with no quest -> LEVEL_LOW (the level is asked first)', adv(c, u, 'warrior') === 'LEVEL_LOW');
    set(c, { level: 45 });
    ok('sql: the first oath with no quests at all -> QUEST_NEEDED', adv(c, u, 'warrior') === 'QUEST_NEEDED' && row(c).active_job === null);
    quests(c, { done: ['q_job_arc_1', 'q_job_war_2', 'q_oath_warrior'], act: {} });
    ok('sql: the first oath with other masters\' quests done -> QUEST_NEEDED', adv(c, u, 'warrior') === 'QUEST_NEEDED');
    quests(c, { done: [], act: { q_job_war_1: { s: 2, n: 0 } } });
    ok('sql: the warrior\'s trial short of its last step -> QUEST_NEEDED', adv(c, u, 'warrior') === 'QUEST_NEEDED');
    quests(c, { done: [], act: { q_job_war_1: { s: '3' } } });
    ok('sql: a step that is not a number -> QUEST_NEEDED', adv(c, u, 'warrior') === 'QUEST_NEEDED');
    ok('sql: a broken quests record -> QUEST_NEEDED, not an error of its own', ['"x"', '[]', '{"done":"q_job_war_1","act":{"q_job_war_1":7}}'].every((bad) => { pg.q(`update public.characters set world = '{"quests":${bad}}'::jsonb where id = '${c}'`); return adv(c, u, 'warrior') === 'QUEST_NEEDED'; }));
    quests(c, { done: [], act: { q_job_war_1: { s: 3, n: 0, giver: 'Kallimachos' } } });
    const rev0 = row(c).rev;
    ok('sql: back from the trial (its last step) -> the first oath', adv(c, u, 'warrior') === 'NO_ERROR' && row(c).active_job === 'warrior' && row(c).jobs.warrior.tier === 1 && row(c).rev === rev0, row(c));
    ok('sql: tier 2 with STR under 120 -> STAT_LOW (the stat is asked first)', adv(c, u, 'warrior') === 'STAT_LOW');
    pg.q(`select public.allocate_stats('${c}', '{"str":120}', ${row(c).rev}, 'warrior')`, u);
    quests(c, { done: ['q_job_war_1', 'q_job_war_3'], act: { q_job_war_2: { s: 2 } } });
    ok('sql: tier 2 without q_job_war_2 (on its step 2; tier 3\'s done) -> QUEST_NEEDED', adv(c, u, 'warrior') === 'QUEST_NEEDED' && row(c).jobs.warrior.tier === 1);
    quests(c, { done: ['q_job_war_1', 'q_job_war_2'], act: {} });
    ok('sql: tier 2 with q_job_war_2 done', adv(c, u, 'warrior') === 'NO_ERROR' && row(c).jobs.warrior.tier === 2);
    ok('sql: the second oath (archer) with the archer\'s first trial done only -> QUEST_NEEDED', (quests(c, { done: ['q_job_arc_1'] }), adv(c, u, 'archer') === 'QUEST_NEEDED') && !row(c).jobs.archer);
    quests(c, { done: [], act: { q_oath_archer: { s: 1 } } });
    ok('sql: the second oath back from q_oath_archer', adv(c, u, 'archer') === 'NO_ERROR' && row(c).jobs.archer?.level === 30);

    // ---- the mage: tier 2 by the path asked for, tier 3 by the path she walks
    const u2 = user('iaso_pupil'), m = mk(u2, 'Iasonia');
    set(m, { level: 85 }); quests(m, { done: ['q_job_mag_1'] });
    ok('sql: the mage\'s first oath (q_job_mag_1 done)', adv(m, u2, 'mage') === 'NO_ERROR');
    pg.q(`select public.allocate_stats('${m}', '{"int":250}', ${row(m).rev}, 'mage')`, u2);
    quests(m, { done: ['q_job_mag_1', 'q_job_mag_2_hecate'] });
    ok('sql: mage tier 2 with no path -> PATH_INVALID (asked first)', adv(m, u2, 'mage') === 'PATH_INVALID');
    ok('sql: mage tier 2 on Asclepius\' path with Hecate\'s door done -> QUEST_NEEDED', adv(m, u2, 'mage', 'asclepius') === 'QUEST_NEEDED');
    quests(m, { done: ['q_job_mag_1', 'q_job_mag_2_hecate'], act: { q_job_mag_2_asclepius: { s: 3 } } });
    ok('sql: mage tier 2 on Asclepius\' path, back from his door', adv(m, u2, 'mage', 'asclepius') === 'NO_ERROR' && row(m).jobs.mage.path === 'asclepius' && row(m).jobs.mage.tier === 2);
    quests(m, { done: ['q_job_mag_3_hecate'] });
    ok('sql: mage tier 3 with Hecate\'s road done (she walks Asclepius\') -> QUEST_NEEDED', adv(m, u2, 'mage') === 'QUEST_NEEDED');
    quests(m, { done: ['q_job_mag_3_asclepius'] });
    ok('sql: mage tier 3 with Asclepius\' road done', adv(m, u2, 'mage') === 'NO_ERROR' && row(m).jobs.mage.tier === 3);

    // ---- a GM is not held to the quest, and it is logged
    const u3 = user('roy_gm'), gm = mk(u3, 'Archon');
    set(gm, { level: 20 }); quests(gm, {});
    pg.q(`update public.profiles set is_admin = true where id = '${u3}'`);
    ok('sql: a GM swears the first oath with no quest (logged)', adv(gm, u3, 'rogue') === 'NO_ERROR' && row(gm).active_job === 'rogue'
      && +pg.one(`select count(*) from private.admin_log where user_id = '${u3}' and action = 'job_advance_no_quest' and detail ->> 'job' = 'rogue'`) === 1);

    // ---- the job-replacement price is the server's (20261102140000_jobs_t1.sql; unchanged here)
    set(c, { drachma: 100, lethe: 1 });
    const rep = () => pg.err(`select public.replace_job('${c}', ${row(c).rev}, 'archer', 'rogue')`, u);
    ok('sql: replace_job with a short purse -> NO_DRACHMA (nothing moves)', rep() === 'NO_DRACHMA' && row(c).lethe === 1 && row(c).drachma === 100);
    set(c, { drachma: 5000 });
    ok('sql: replace_job takes 500 + 20 x 30 drachmas and one Water of Lethe', rep() === 'NO_ERROR' && row(c).drachma === 5000 - (500 + 20 * 30) && row(c).lethe === 0 && row(c).jobs.archer.archived === true, row(c));
    ok('sql: replace_job with no Water -> NO_LETHE', pg.err(`select public.replace_job('${c}', ${row(c).rev}, 'rogue', 'mage')`, u) === 'NO_LETHE');
  }
}

// ------------------------------------------------------------------------------------------------ lists
if (want('lists')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page } = await openGame(browser, PORT, { mode: 'online', lvl: 40 });
    const G = await page.evaluate(async () => {
      const { ITEMS } = await import('/js/weapons.js'), { QUESTS } = await import('/js/quests.js'), { tradeable } = await import('/js/online/trade.js');
      const untradeable = Object.values(ITEMS).filter((i) => (i.kind === 'quest' || i.kind === 'key') && i.id !== 'lethe_water' && i.id !== 'sun_shard' && i.id !== 'star_shard').map((i) => i.id);
      const qs = QUESTS.filter((q) => /^q_(job_(war|arc|rog|mag)_\d|oath_)/.test(q.id)).map((q) => ({ id: q.id, last: q.steps.length - 1, back: q.steps.at(-1)?.id }));
      // her satchel with one of each quest item and key, the treasure map, the creation outfit and a starter weapon spare
      const H = __g.hero; for (const id of untradeable) H.items[id] = 1; H.items.treasure_map = 1;
      if (!H.gearOwned.includes('val_dress')) H.gearOwned.push('val_dress');
      const offered = tradeable(H).map((x) => x.id);
      return { untradeable, qs, offered };
    });
    const want0 = [...G.untradeable, 'val_dress', 'battle_dress'];
    ok('lists: the server\'s untradeable list is the game\'s quest items and keys and the two creation outfits', same(sqlUntradeable, want0),
      { missing: want0.filter((x) => !sqlUntradeable.includes(x)), extra: sqlUntradeable.filter((x) => !want0.includes(x)) });
    ok('lists: the stand-in\'s (tradedev.js UNTRADEABLE) is the same', same(UNTRADEABLE, sqlUntradeable));
    ok('lists: the treasure map and the starter weapons are not on it', !sqlUntradeable.some((x) => ['treasure_map', 'village_spear', 'village_blade', 'arc_shepherd_bow', 'rog_harbor_shiv', 'mag_olive_wand', 'war_marathon_hoplon'].includes(x)));
    ok('lists: the trade window offers none of them (the map, yes)', !G.offered.some((x) => sqlUntradeable.includes(x)) && G.offered.includes('treasure_map'), G.offered.filter((x) => sqlUntradeable.includes(x)));
    const gq = Object.fromEntries(G.qs.map((q) => [q.id, q]));
    ok('lists: private.job_quest names exactly the game\'s job quests', same(Object.keys(gq), sqlQuests.map((q) => q.id)), same(Object.keys(gq), sqlQuests.map((q) => q.id)) ? '' : { game: Object.keys(gq).sort(), sql: sqlQuests.map((q) => q.id).sort() });
    ok('lists: each one\'s last step is the game\'s, and it is "back"', sqlQuests.every((q) => gq[q.id]?.last === q.last && gq[q.id]?.back === 'back'), sqlQuests.filter((q) => gq[q.id]?.last !== q.last).map((q) => [q.id, q.last, gq[q.id]?.last]));
    const key = { warrior: 'war', archer: 'arc', rogue: 'rog', mage: 'mag' };
    ok('lists: every row\'s job / oath / tier / path matches its id', sqlQuests.every((q) => q.oath === 'second' ? q.id === `q_oath_${q.job}` && q.tier === 1
      : q.id === `q_job_${key[q.job]}_${q.tier}${q.path ? '_' + q.path : ''}` && (q.oath === 'first') === (q.tier === 1) && (!!q.path) === (q.job === 'mage' && q.tier > 1)));
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`SERVER CHECKS: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
