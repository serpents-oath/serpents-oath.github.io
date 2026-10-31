// BETA ONLINE (Roy 31.10): ANTICHEAT, the server's checks (server/supabase/migrations/20261110140000_anticheat.sql).
//   sql    on a plain local Postgres (tests/sql/pg.mjs: every migration in order; skipped when there is none):
//          for each check, honest play passes and forged values are flagged (or refused / cut), and:
//          the log is append-only; the same flag is written once per throttle window; two critical flags kick the
//          account (rt_hello KICKED, chat muted, out of the world) and a GM lifts it; a GM's saves are not checked;
//          what a character held before (grandfathered) is never flagged; the wrapping survives running earlier
//          migrations again; setup.sql is up to date.
//   lists  the online game booted in a browser: private.ac_items is exactly the game's ITEMS (but drachma, lethe_water
//          and the quest-only qi_...), each with its kind; the witness rule in js/online/avatars.js is wired.
//   node tests/anticheat.mjs [sql|lists]     Env: PORT (default 9766), PG_USER / PG_PORT (tests/sql/pg.mjs)
// Prints one line per check and "ANTICHEAT: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9766);
const FILE = '20261110140000_anticheat.sql';
const MIG = readFileSync(path.join(ROOT, 'server/supabase/migrations', FILE), 'utf8');
const between = (tag, src = MIG) => src.slice(src.indexOf(`-- ${tag}:begin`), src.indexOf(`-- ${tag}:end`));
const sqlItems = [...between('ac_items').matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g)].map((m) => [m[1], m[2]]);

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  ok('setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: 'anticheat' });
    const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
    ok('sql: every migration applies on a fresh database, the anticheat last', pg.files.at(-1) === FILE, pg.files.slice(-2));
    ok('sql: the item list holds the migration\'s rows', +pg.one('select count(*) from private.ac_items') === sqlItems.length && sqlItems.length > 500, sqlItems.length);
    const wrapped = () => pg.one(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and ((p.proname = 'save_character_world' and p.prosrc like '%ac_save_world_inner%') or (p.proname = 'report_progress' and p.prosrc like '%ac_report_progress_inner%'))`);
    ok('sql: save_character_world and report_progress are wrapped (the inner ones are private, not callable by players)', wrapped() === 'report_progress,save_character_world'
      && pg.one(`select has_function_privilege('authenticated', 'private.ac_save_world_inner(uuid, jsonb, int)', 'execute')`) === 'f');

    const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
    const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
    const rev = (id) => +pg.one(`select rev from public.characters where id = '${id}'`);
    const world = (id) => JSON.parse(pg.one(`select world from public.characters where id = '${id}'`));
    const save = (id, uid, w) => pg.err(`select public.save_character_world('${id}', ${J(w)}, ${rev(id)})`, uid);
    const flags = (id, kind) => pg.q(`select severity from private.anticheat_flags where character_id = '${id}'${kind ? ` and kind = '${kind}'` : ''} order by id`);
    const nflags = (id) => +pg.one(`select count(*) from private.anticheat_flags where character_id = '${id}'`);
    const ago = (id, s) => pg.q(`insert into private.ac_save_state (character_id, at) values ('${id}', now() - interval '${s} seconds') on conflict (character_id) do update set at = excluded.at`);
    const hero = (items, o = {}) => ({ pos: [10, 20], hero: { weapon: 'village_blade', weapons: ['village_blade'], gear: { body: 'val_dress' }, gearOwned: ['val_dress'], spare: {}, items, ...o } });
    const key = (c) => 'k'.repeat(86 + (c % 3));

    // ---- the world save: honest play
    const u = user('nausikaa'), c = mk(u, 'Nausikaa');
    ok('sql save: a first save with a few things -> saved, no flag', save(c, u, hero({ potion_hp: 5, wolf_pelt: 20, moly_herb: 1, qi_pelion_ash: 4 })) === 'NO_ERROR' && nflags(c) === 0);
    ago(c, 30);
    ok('sql save: 30 s later, a hunt\'s worth more (+40 pelts, +2 potions) -> no flag', save(c, u, hero({ potion_hp: 7, wolf_pelt: 60, moly_herb: 1, qi_pelion_ash: 4 })) === 'NO_ERROR' && nflags(c) === 0);
    ago(c, 600);
    ok('sql save: 10 minutes later, +8,000 units (under 3,000 + 10 x 600) -> no flag', save(c, u, hero({ potion_hp: 7, wolf_pelt: 8060, moly_herb: 1 })) === 'NO_ERROR' && nflags(c) === 0);
    ok('sql save: things going away (sold, used, a quest item handed in) -> no flag', save(c, u, hero({ potion_hp: 1, wolf_pelt: 10 })) === 'NO_ERROR' && nflags(c) === 0);
    ok('sql save: the server\'s own fields are still stripped (the inner save runs)', (save(c, u, hero({ potion_hp: 1, drachma: 999999, lethe_water: 9 })), !('drachma' in world(c).hero.items) && !('lethe_water' in world(c).hero.items)));

    // ---- forged
    const u2 = user('dolon'), d = mk(u2, 'Dolon');
    save(d, u2, hero({ potion_hp: 2 }));
    ok('sql save: an item the game does not have -> item_unknown (medium), kept in the world', save(d, u2, hero({ potion_hp: 2, sword_of_god: 1 })) === 'NO_ERROR'
      && JSON.stringify(flags(d, 'item_unknown')) === '["medium"]' && world(d).hero.items.sword_of_god === 1);
    ok('sql save: saved again unchanged -> no second flag (only what grew is judged)', (save(d, u2, hero({ potion_hp: 2, sword_of_god: 1 })), flags(d, 'item_unknown').length === 1));
    ago(d, 1);
    ok('sql save: +5,000 units a second after the last save -> item_rate (medium)', save(d, u2, hero({ potion_hp: 2, sword_of_god: 1, wolf_pelt: 5000 })) === 'NO_ERROR' && JSON.stringify(flags(d, 'item_rate')) === '["medium"]');
    ok('sql save: quest item 150 times -> quest_item_excess (low); not counted as units', (save(d, u2, hero({ potion_hp: 2, sword_of_god: 1, wolf_pelt: 5000, moly_herb: 150 })), JSON.stringify(flags(d, 'quest_item_excess')) === '["low"]' && flags(d, 'item_rate').length === 1));
    const many = Array.from({ length: 120 }, (_, i) => `f~gladius~${i % 9 + 1}~0~${i}`);
    ok('sql save: 120 weapons at once -> kit_rate (medium)', save(d, u2, hero({ potion_hp: 2 }, { weapons: ['village_blade', ...many] })) === 'NO_ERROR' && JSON.stringify(flags(d, 'kit_rate')) === '["medium"]');
    ok('sql save: putting on a level-80 weapon at level 1 -> equip_level (medium)', save(d, u2, hero({ potion_hp: 2 }, { weapon: 'f~gladius~80~0~7', weapons: ['f~gladius~80~0~7'] })) === 'NO_ERROR' && JSON.stringify(flags(d, 'equip_level')) === '["medium"]');
    ok('sql save: ... a level-5 one (within the margin) or a named one -> nothing more', save(d, u2, hero({ potion_hp: 2 }, { weapon: 'f~gladius~5~0~7', gear: { body: 'set_x_body@6', head: 'sa_boar_cap' } })) === 'NO_ERROR' && flags(d, 'equip_level').length === 1);
    ok('sql save: no flag kicked anyone so far', pg.one(`select private.ac_kicked_uid('${u2}')`) === 'f');

    // ---- critical: counts no game can make; two of them kick
    const u3 = user('thersites'), t = mk(u3, 'Thersites');
    pg.q(`select public.rt_hello('${t}', '${key(1)}')`, u3);
    save(t, u3, hero({ potion_hp: 2 }));
    ok('sql save: a negative, a fractional and a text count -> item_count (critical): removed / rounded down',
      save(t, u3, hero({ potion_hp: 2.7, wolf_pelt: -5, wool: 'many' })) === 'NO_ERROR' && JSON.stringify(flags(t, 'item_count')) === '["critical"]'
      && JSON.stringify(world(t).hero.items) === '{"potion_hp":2}', world(t).hero.items);
    ok('sql save: one critical flag -> not kicked yet', pg.one(`select private.ac_kicked_uid('${u3}')`) === 'f');
    ok('sql save: the same kind again inside the throttle window -> not written again', (save(t, u3, hero({ potion_hp: 2, wool: -1 })), flags(t, 'item_count').length === 1));
    ok('sql save: 2,000,000 of one item -> cut to 959,904; +2M units at once -> item_rate critical -> the account is KICKED',
      save(t, u3, hero({ potion_hp: 2, wolf_pelt: 2000000 })) === 'NO_ERROR' && world(t).hero.items.wolf_pelt === 959904
      && JSON.stringify(flags(t, 'item_rate')) === '["critical"]' && pg.one(`select private.ac_kicked_uid('${u3}')`) === 't', flags(t));
    ok('sql kick: rt_hello -> KICKED; out of the world; chat muted (MUTED); an auto_kick info row', pg.err(`select public.rt_hello('${t}', '${key(1)}')`, u3) === 'KICKED'
      && +pg.one(`select count(*) from private.rt_active where account_id = '${u3}'`) === 0
      && +pg.one(`select count(*) from private.chat_mutes where account_id = '${u3}' and until > now()`) === 1
      && JSON.stringify(flags(t, 'auto_kick')) === '["info"]' && pg.one('select public.ac_kicked()', u3) === 't');
    ok('sql kick: saves and reports still work while kicked (nothing honest is lost)', save(t, u3, hero({ potion_hp: 3, wolf_pelt: 959904 })) === 'NO_ERROR'
      && pg.err(`select public.report_progress('${t}', 1, 10, 30)`, u3) === 'NO_ERROR');
    ok('sql kick: the Realtime write policies (presence, positions, party) refuse a kicked account',
      ['so_rt_world_write', 'so_rt_zone_write', 'so_rt_party_write'].every((p) => /ac_kicked/.test(pg.one(`select with_check from pg_policies where policyname = '${p}'`) || '')));
    // the GM
    const ug = user('nestor_gm'), gm = mk(ug, 'Nestor');
    ok('sql gm: a player may not read the flags (NOT_ADMIN)', pg.err(`select public.admin_anticheat_flags()`, u) === 'NOT_ADMIN' && pg.err(`select public.admin_anticheat_lift('${u3}')`, u) === 'NOT_ADMIN');
    pg.q(`update public.profiles set is_admin = true where id = '${ug}'`);
    const list = JSON.parse(pg.one(`select public.admin_anticheat_flags('medium')`, ug));
    ok('sql gm: admin_anticheat_flags(medium) lists medium and up, newest first, with the name', list.length > 0 && list.every((f) => ['medium', 'high', 'critical'].includes(f.severity)) && list.some((f) => f.name === 'Thersites' && f.kicked === true)
      && list.every((f, i) => i === 0 || f.at <= list[i - 1].at));
    const fid = list.find((f) => f.name === 'Dolon').id;
    ok('sql gm: a review is written beside the flag (the flag stays)', pg.err(`select public.admin_anticheat_review(${fid}, 'cheat', 'forged sword')`, ug) === 'NO_ERROR'
      && JSON.parse(pg.one(`select public.admin_anticheat_flags('low')`, ug)).find((f) => f.id === fid).reviews[0].verdict === 'cheat'
      && pg.err(`select public.admin_anticheat_review(${fid}, 'maybe')`, ug) === 'VERDICT_INVALID');
    ok('sql gm: the board has one line per flagged character', +pg.one(`select critical from private.anticheat_board where name = 'Thersites'`) >= 2 && pg.one(`select kicked_now from private.anticheat_board where name = 'Thersites'`) === 't');
    ok('sql gm: lifting the kick lets it in again, the mute is over, and it is logged', pg.one(`select public.admin_anticheat_lift('${u3}')`, ug) === '1'
      && pg.err(`select public.rt_hello('${t}', '${key(1)}')`, u3) === 'NO_ERROR' && +pg.one(`select count(*) from private.chat_mutes where account_id = '${u3}' and until > now()`) === 0
      && +pg.one(`select count(*) from private.admin_log where action = 'anticheat_lift'`) === 1);
    ok('sql gm: a GM\'s own saves are not checked', (save(gm, ug, hero({ potion_hp: 2 })), save(gm, ug, hero({ potion_hp: 2, wolf_pelt: 2000000, made_up: 3 }))) === 'NO_ERROR' && nflags(gm) === 0);
    ok('sql gm: auto_kick off -> critical flags kick nobody', (() => {
      pg.q(`update private.online_config set value = value || '{"auto_kick": false}' where key = 'anticheat'`);
      const uk = user('kopreus'), k = mk(uk, 'Kopreus'); save(k, uk, hero({}));
      save(k, uk, hero({ wool: -1 })); save(k, uk, hero({ wool: 5000000 }));
      const r = flags(k).filter((s) => s === 'critical').length >= 2 && pg.one(`select private.ac_kicked_uid('${uk}')`) === 'f';
      pg.q(`update private.online_config set value = value || '{"auto_kick": true}' where key = 'anticheat'`);
      return r;
    })());

    // ---- grandfathered: a beta character already holding what the checks would flag
    const u4 = user('palaia_beta'), b = mk(u4, 'Palaiaa');
    pg.q(`update public.characters set world = ${J(hero({ odd_old_thing: 3, moly_herb: 400, wolf_pelt: 900000 }, { weapon: 'f~gladius~90~0~1', weapons: ['f~gladius~90~0~1', ...many] }))} where id = '${b}'`);
    ok('sql grandfather: a world held before (unknown id, 400 quest items, 900k pelts, a level-90 blade worn, 120 weapons) saves with no flag',
      save(b, u4, world(b)) === 'NO_ERROR' && save(b, u4, world(b)) === 'NO_ERROR' && nflags(b) === 0);

    // ---- the log is append-only
    ok('sql log: an update or a delete of a flag -> APPEND_ONLY', pg.err(`update private.anticheat_flags set severity = 'low'`) === 'APPEND_ONLY' && pg.err(`delete from private.anticheat_flags`) === 'APPEND_ONLY');

    // ---- EXP and drachmas
    const u5 = user('ikaros'), e = mk(u5, 'Ikaros');
    ok('sql progress: an honest report (level 2) -> accepted as before', JSON.parse(pg.one(`select public.report_progress('${e}', 2, 10, 60)`, u5)).level === 2 && nflags(e) === 0);
    ok('sql progress: a little over the bucket -> PROGRESS_TOO_FAST as before (no flag)', pg.err(`select public.report_progress('${e}', 20, 0, 60)`, u5) === 'PROGRESS_TOO_FAST' && nflags(e) === 0);
    const big = JSON.parse(pg.one(`select public.report_progress('${e}', 150, 0, 60)`, u5));
    ok('sql progress: level 2 -> 150 in one report -> answered {refused}, the server\'s level kept, exp_blatant (high)', big.refused === 'PROGRESS_TOO_FAST' && big.level === 2 && !('drachma' in big)
      && +pg.one(`select level from public.characters where id = '${e}'`) === 2 && JSON.stringify(flags(e, 'exp_blatant')) === '["high"]');
    ok('sql progress: other errors are untouched (EXP_INVALID, LEVEL_DOWN)', pg.err(`select public.report_progress('${e}', 2, 999999, 0)`, u5) === 'EXP_INVALID' && pg.err(`select public.report_progress('${e}', 1, 0, 0)`, u5) === 'LEVEL_DOWN');
    const s1 = '11111111-1111-4111-8111-111111111111';
    const dr = (n, base) => JSON.parse(pg.one(`select public.report_progress('${e}', ${pg.one(`select level from public.characters where id = '${e}'`)}, 10, 5, ${n}, ${base}, '${s1}')`, u5));
    const r1 = dr(3000, 0);
    ok('sql progress: an honest windfall (3,000 drachmas) -> taken, nothing held, no flag', r1.drachma === 3000 && r1.drachma_held === 0 && nflags(e) === 1);
    const r2 = dr(3000 + 100000000, r1.drachma);
    ok('sql progress: a forged purse (+100,000,000) -> held back as before, drachma_held (high)', r2.drachma_held > 99000000 && JSON.stringify(flags(e, 'drachma_held')) === '["high"]', r2);

    // ---- movement: what other players saw
    const u6 = user('argos_eye'), w1 = mk(u6, 'Panoptes'), u7 = user('lynkeus'), w2 = mk(u7, 'Lynkeus');
    const wit = (uid, tgt, v = 400) => pg.one(`select public.ac_witness('${tgt}', 'speed', '{"v": ${v}, "n": 5}'::jsonb)`, uid);
    ok('sql witness: a reporter not in the world -> NOT_IN_WORLD', pg.err(`select public.ac_witness('${t}', 'speed')`, u6) === 'NOT_IN_WORLD');
    pg.q(`select public.rt_hello('${w1}', '${key(2)}')`, u6); pg.q(`select public.rt_hello('${w2}', '${key(3)}')`, u7);
    ok('sql witness: an unknown kind -> KIND_INVALID; myself -> ignored', pg.err(`select public.ac_witness('${t}', 'fly')`, u6) === 'KIND_INVALID' && wit(u6, w1) === 'ignored');
    ok('sql witness: one player saw Thersites run at 400 m/s -> witness_speed (low)', wit(u6, t) === 'noted' && JSON.stringify(flags(t, 'witness_speed')) === '["low"]');
    ok('sql witness: the same reporter again at once -> ignored', wit(u6, t) === 'ignored' && flags(t, 'witness_speed').length === 1);
    ok('sql witness: a second account saw it too -> witness_speed_confirmed (medium); a witness never kicks', wit(u7, t) === 'noted' && JSON.stringify(flags(t, 'witness_speed_confirmed')) === '["medium"]'
      && pg.one(`select private.ac_kicked_uid('${u3}')`) === 'f');
    ok('sql client: ac_client_report(integrity) -> client_integrity (low); a made-up kind -> KIND_INVALID',
      pg.one(`select public.ac_client_report('integrity', '{"file":"js/main.js"}'::jsonb)`, u6) === 't' && JSON.stringify(flags(w1, 'client_integrity')) === '["low"]'
      && pg.err(`select public.ac_client_report('hack')`, u6) === 'KIND_INVALID');

    // ---- running earlier migrations again (setup.sql pasted twice) keeps the wrapping
    pg.migrate('20261101120000_jobs_core.sql'); pg.migrate('20261108130000_skill_economy.sql');
    ok('sql again: after jobs_core and skill_economy ran again, the plain functions are back (unwrapped)', !wrapped());
    pg.migrate(FILE);
    ok('sql again: running the anticheat again wraps the new ones (the skill economy\'s save inside), once', wrapped() === 'report_progress,save_character_world'
      && pg.one(`select prosrc like '%job_kit_clean%' from pg_proc where proname = 'ac_save_world_inner'`) === 't' && +pg.one(`select count(*) from pg_proc where proname = 'ac_save_world_inner'`) === 1);
    pg.migrate(FILE);
    ok('sql again: and a third time changes nothing; a save still checks', wrapped() === 'report_progress,save_character_world'
      && (ago(d, 1), save(d, u2, hero({ potion_hp: 2, wolf_pelt: 9000 }))) === 'NO_ERROR' && pg.one(`select count(*) from private.anticheat_flags where character_id = '${d}' and kind = 'item_rate'`) === '1');
    ok('sql again: the config keeps its tuned values (on conflict do nothing)', pg.one(`select value ->> 'kick_after' from private.online_config where key = 'anticheat'`) === '2');
  }
}

// ------------------------------------------------------------------------------------------------ lists
if (want('lists')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page } = await openGame(browser, PORT, { mode: 'online', lvl: 40 });
    const G = await page.evaluate(async () => {
      const { ITEMS } = await import('/js/weapons.js'), { WITNESS } = await import('/js/online/avatars.js');
      return { items: Object.values(ITEMS).map((i) => [i.id, i.kind]), witness: WITNESS };
    });
    const game = G.items.filter(([id]) => !['drachma', 'lethe_water'].includes(id) && !id.startsWith('qi_')).map(([i, k]) => `${i}:${k}`).sort();
    const sql = sqlItems.map(([i, k]) => `${i}:${k}`).sort();
    ok('lists: private.ac_items is exactly the game\'s items and kinds (not drachma, lethe_water, qi_...)', JSON.stringify(game) === JSON.stringify(sql),
      { missing: game.filter((x) => !sql.includes(x)).slice(0, 20), extra: sql.filter((x) => !game.includes(x)).slice(0, 20) });
    ok('lists: every quest-only item of the game starts with qi_ or is listed as quest / key', G.items.filter(([, k]) => k === 'quest' || k === 'key').every(([id]) => id.startsWith('qi_') || id === 'lethe_water' || sqlItems.some(([i, k]) => i === id && (k === 'quest' || k === 'key'))));
    ok('lists: the witness rule is the documented one (120 m/s, 4 in a row, over 1 s, once per 300 s a player)', G.witness?.speed === 120 && G.witness.run === 4 && G.witness.span === 1000 && G.witness.gap === 300000, G.witness);
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`ANTICHEAT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
