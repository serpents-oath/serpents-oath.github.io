// BETA ONLINE (Roy 31.10): ANTICHEAT, the server's checks (server/supabase/migrations/20261110140000_anticheat.sql).
//   sql    on a plain local Postgres (tests/sql/pg.mjs: every migration in order; skipped when there is none):
//          for each check, honest play passes and forged values are flagged (or refused / cut), and:
//          the log is append-only; the same flag is written once per throttle window; two critical flags kick the
//          account (rt_hello KICKED, chat muted, out of the world) and a GM lifts it; a GM's saves are not checked;
//          what a character held before (grandfathered) is never flagged; the wrapping survives running earlier
//          migrations again; setup.sql is up to date.
//   lists  the online game booted in a browser: private.ac_items is exactly the game's ITEMS (but drachma, lethe_water
//          and the quest-only qi_...), each with its kind; the witness rule in js/online/avatars.js is wired.
//   policy (20261110160000_anticheat_ban_policy.sql, Roy 31.10): any server flag bans until a GM lifts it; the GMs in the
//          world are alerted, the whole game gets the 'ac_ban' line, the email goes to pg_net (a stub records it); a
//          witness never bans or broadcasts (GMs alerted only); a GM (a gm or admin character, 20261113120000_character_roles.sql) is exempt; /unban.
//          The first checks above run with ban_on 'critical' (the first policy) so their counts stay meaningful.
//   notice js/online/acnotice.js in node: the he/en/es lines, a friendly name per server kind, the listeners.
//   vac    js/online/vacwatch.js in node: the watching page's mob-vacuum rule (reports a runner pulling, never a bystander).
//   rules  (in sql; 20261110180000_anticheat_rules.sql) /drop grants never ban, carried over-level never, worn over-level bans,
//          the vacuum alerts (since Roy 11.11 a GM confirms: no witness ban) at 3 independent witnesses + the EXP bar and not below, GM settings refuse the API, the rules table.
//   node tests/anticheat.mjs [sql|notice|vac|lists]     Env: PORT (default 9766), PG_DB (default anticheat), PG_USER / PG_PORT (tests/sql/pg.mjs)
// Prints one line per check and "ANTICHEAT: n passed, m failed"; exits 1 on any failure.
import { ok, tally, serve, browserUp, openGame, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const only = process.argv.slice(2), want = (s) => !only.length || only.includes(s);
const PORT = +(process.env.PORT || 9766);
const FILE = '20261110140000_anticheat.sql', POLICY = '20261110160000_anticheat_ban_policy.sql', RULES = '20261110180000_anticheat_rules.sql';
const MIG = readFileSync(path.join(ROOT, 'server/supabase/migrations', FILE), 'utf8');
const between = (tag, src = MIG) => src.slice(src.indexOf(`-- ${tag}:begin`), src.indexOf(`-- ${tag}:end`));
const POTIONS = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261118120000_potions.sql'), 'utf8'); // (the ten tiers of draughts add their rows: Roy 1.11)
const POTIONS178 = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261216100000_potions178.sql'), 'utf8'); // (potions178, Roy 15.11: the 23 new draughts)
const ETC = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261225100000_etc_trophies.sql'), 'utf8'); // (ETC, Roy 19.11: the 18 outer-ring trophies the list lacked and the 5 new ones)
const FATE = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261228100000_fateforge.sql'), 'utf8'); // (THE FATEFORGE, Roy 19.11: its 18 threads)
const FATE_SRC = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261229100000_fateforge_sources.sql'), 'utf8'); // (Roy 20.11: the two catalysts)
const POTIONS_V1 = readFileSync(path.join(ROOT, 'server/supabase/migrations', '20261226120000_potions_v1.sql'), 'utf8'); // (potions v1, Roy 19.11: the proposed ladder's 8 ids, listed while its flag is off)
const ladderSql = [...between('ac_potions_v1', POTIONS_V1).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g)].map((m) => [m[1], m[2]]);
const sqlItems = [...[...between('ac_items').matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g), ...between('ac_potions', POTIONS).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g), ...between('ac_potions178', POTIONS178).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g), ...between('ac_etc', ETC).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g), ...between('ac_fateforge', FATE).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g), ...between('ac_fateforge_sources', FATE_SRC).matchAll(/\('([A-Za-z0-9_]+)','([a-z]+)'\)/g)].map((m) => [m[1], m[2]]), ...ladderSql];

// ------------------------------------------------------------------------------------------------ sql
if (want('sql')) {
  ok('setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
  if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
  else {
    const pg = await startPg({ db: process.env.PG_DB || 'anticheat' });
    const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
    ok('sql: every migration applies on a fresh database, the anticheat, its ban policy and then its rules (the later migrations after them, in name order)', pg.files[pg.files.indexOf(FILE) + 1] === POLICY && pg.files[pg.files.indexOf(FILE) + 2] === RULES && pg.files.slice(pg.files.indexOf(RULES) + 1).every((f) => f > RULES), pg.files.slice(-4));
    ok('sql policy: the config holds the defaults (ban_on rules, a rules table, no time limit, broadcast, email to the game\'s address)',
      pg.one(`select value ->> 'ban_on' from private.online_config where key = 'anticheat'`) === 'rules'
      && pg.one(`select value -> 'rules' ->> 'equip_level' from private.online_config where key = 'anticheat'`) === 'ban'
      && pg.one(`select jsonb_typeof(value -> 'ban_minutes') from private.online_config where key = 'anticheat'`) === 'null'
      && pg.one(`select (value ->> 'broadcast') || (value ->> 'email') || (value -> 'gm_emails' ->> 0) from private.online_config where key = 'anticheat'`) === 'truetrueserpents-oath@proton.me');
    // (the first checks below were written for the first policy: run them under it, the new one is checked further down)
    pg.q(`update private.online_config set value = value || '{"ban_on": "critical"}' where key = 'anticheat'`);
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
    const worn60 = (id, piece, s = 61) => pg.q(`update private.ac_save_state set over_worn = jsonb_set(over_worn, '{${piece}}', to_jsonb(extract(epoch from now()) - ${s})) where character_id = '${id}'`);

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
    ok('sql save: putting on a level-80 weapon at level 1 -> remembered, no flag yet (a level-up report may still be on its way)', save(d, u2, hero({ potion_hp: 2 }, { weapon: 'f~gladius~80~0~7', weapons: ['f~gladius~80~0~7'] })) === 'NO_ERROR'
      && flags(d, 'equip_level').length === 0 && pg.one(`select over_worn ? 'f~gladius~80~0~7' from private.ac_save_state where character_id = '${d}'`) === 't');
    worn60(d, 'f~gladius~80~0~7');
    ok('sql save: ... still worn 60 s later, still over the server\'s level -> equip_level (high)', save(d, u2, hero({ potion_hp: 2 }, { weapon: 'f~gladius~80~0~7', weapons: ['f~gladius~80~0~7'] })) === 'NO_ERROR' && JSON.stringify(flags(d, 'equip_level')) === '["high"]');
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
    // (Roy 11.11, 20261211140000_reward_budgets.sql: what is past the save's item bucket is cut too, so the stack keeps at most
    // the bucket's 12,000 units)
    ok('sql save: 2,000,000 of one item -> cut (959,904 cap, then the item bucket: <= 12,000 kept); +2M units at once -> item_rate critical -> the account is KICKED',
      save(t, u3, hero({ potion_hp: 2, wolf_pelt: 2000000 })) === 'NO_ERROR' && world(t).hero.items.wolf_pelt <= 12000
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
    pg.makeAdmin(ug, gm); // (20261113120000_character_roles.sql: Nestor is an ADMIN character, played now, code typed)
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
    // (Roy 11.11, 20261211140000_reward_budgets.sql: past the character's hour budget a purse jump is dropped, not held: an alert)
    ok('sql progress: a forged purse (+100,000,000) -> dropped past the drachma budget (drachma_rejected), drachma_budget (medium)', r2.drachma_rejected > 99000000 && r2.drachma_held < 1000000 && JSON.stringify(flags(e, 'drachma_budget')) === '["medium"]', r2);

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

    // ---- THE BAN POLICY (20261110160000_anticheat_ban_policy.sql): Realtime and pg_net stand-ins that record what is sent
    pg.q(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql
            as $f$ insert into realtime.messages (topic, extension, payload, event, private) values ($3, 'broadcast', $1, $2, $4) $f$;
          create schema if not exists net;
          create table if not exists net.calls (id bigserial primary key, url text, body jsonb, headers jsonb);
          create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000)
            returns bigint language sql as $f$ insert into net.calls (url, body, headers) values ($1, $2, $4) returning id $f$;`);
    pg.q(`update private.online_config set value = value || '{"ban_on": "server_any"}' where key = 'anticheat'`);
    const sent = (topic, event) => pg.q(`select payload from realtime.messages where topic = '${topic}'${event ? ` and event = '${event}'` : ''} order by id`).map((x) => JSON.parse(x));
    const banned = (uid) => pg.one(`select private.ac_kicked_uid('${uid}')`) === 't';
    const notices = (uid) => pg.q(`select row_to_json(n) from private.ac_notices n where account_id = '${uid}' order by id`).map((x) => JSON.parse(x));
    // the GMs: Nestor (admin unlocked, above) and Mentor, whose character is made gm (admin_gm_add, now a role); both in the world
    const um = user('mentor_gm'), mc = mk(um, 'Mentor');
    pg.q(`select public.rt_hello('${gm}', '${key(4)}')`, ug);
    // Roy 31.10 (20261110180000_anticheat_rules.sql): GMs are a database setting: the SQL editor / service_role only
    const fns = ['admin_gm_add(text, text)', 'admin_gm_remove(text)', 'admin_gm_list()'];
    ok('sql rules gm: admin_gm_add / remove / list are not executable by anon or authenticated (granted to service_role only)',
      fns.every((f) => pg.one(`select has_function_privilege('authenticated', 'public.${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('anon', 'public.${f}', 'execute')`) === 'f'
        && pg.one(`select has_function_privilege('service_role', 'public.${f}', 'execute')`) === 't'));
    const asApi = (sql, uid, role = 'authenticated') => pg.err(`set request.jwt.claims = '{"role":"${role}","sub":"${uid}"}'; set role ${role}; ${sql}`, uid);
    ok('sql rules gm: through the API, a player AND an unlocked admin are refused (permission denied)', /permission denied/.test(asApi(`select public.admin_gm_add('Mentor')`, u))
      && /permission denied/.test(asApi(`select public.admin_gm_add('Mentor')`, ug)) && /permission denied/.test(asApi(`select public.admin_gm_list()`, ug)));
    ok('sql rules gm: a signed-in call that gets past the grant (a player\'s JWT) -> FORBIDDEN; nothing marked', pg.err(`select public.admin_gm_add('Mentor')`, ug) === 'FORBIDDEN'
      && pg.err(`set request.jwt.claims = '{"role":"authenticated"}'; select public.admin_gm_add('Mentor')`) === 'FORBIDDEN' && pg.one(`select role from public.characters where id = '${mc}'`) === 'normal');
    ok('sql rules gm: in the SQL editor (no JWT) -> marked, listed, logged', JSON.parse(pg.one(`select public.admin_gm_add('Mentor', 'helps')`)).username === 'mentor_gm'
      && pg.one(`select role from public.characters where id = '${mc}'`) === 'gm' && JSON.parse(pg.one(`select public.admin_gm_list()`)).some((g) => g.names === 'Mentor')
      && +pg.one(`select count(*) from private.admin_log where action = 'gm_add'`) === 1);
    ok('sql rules gm: ... and as service_role (a script with the secret key)', pg.err(`set request.jwt.claims = '{"role":"service_role"}'; set role service_role; select public.admin_gm_list()`) === 'NO_ERROR');
    pg.q(`select public.rt_hello('${mc}', '${key(5)}')`, um); // (roles: a GM's powers are the character played now's)
    ok('sql policy gm: a marked GM (not unlocked) may use the anticheat tools but not mark GMs', pg.one(`select public.ac_is_gm()`, um) === 't'
      && pg.err(`select public.admin_anticheat_flags()`, um) === 'NO_ERROR' && pg.err(`select public.admin_gm_add('Dolon')`, um) === 'FORBIDDEN' && pg.one(`select public.ac_is_gm()`, u) === 'f');
    pg.q(`select private.ac_set_notify('https://ref.supabase.co/functions/v1/ac-notify', 's3cret')`);

    // any server flag (here a medium one) -> banned until further notice
    const u8 = user('sinon'), sn = mk(u8, 'Sinon');
    pg.q(`select public.rt_hello('${sn}', '${key(6)}')`, u8);
    save(sn, u8, hero({ potion_hp: 2 }));
    ok('sql policy: an honest save -> no flag, not banned, nothing sent', nflags(sn) === 0 && !banned(u8) && sent('chat:global', 'ac_ban').length === 0);
    ok('sql policy: one medium server flag (item_unknown) -> banned at once, with no end (until = infinity)', save(sn, u8, hero({ potion_hp: 2, sword_of_god: 1 })) === 'NO_ERROR'
      && banned(u8) && pg.one(`select until = 'infinity' from private.anticheat_kicks where account_id = '${u8}' and lifted_at is null`) === 't'
      && JSON.stringify(flags(sn, 'auto_ban')) === '["info"]');
    ok('sql policy: banned -> rt_hello KICKED, out of the world, chat muted with no end', pg.err(`select public.rt_hello('${sn}', '${key(6)}')`, u8) === 'KICKED'
      && +pg.one(`select count(*) from private.rt_active where account_id = '${u8}'`) === 0
      && pg.one(`select until = 'infinity' from private.chat_mutes where account_id = '${u8}'`) === 't');
    const bc = sent('chat:global', 'ac_ban');
    ok('sql policy broadcast: the whole game gets one ac_ban line on chat:global {n: Sinon, k: item_unknown, min: null}', bc.length === 1 && bc[0].n === 'Sinon' && bc[0].k === 'item_unknown' && bc[0].min === null, bc);
    ok('sql policy broadcast: the banned page gets ac_ban on its own player: topic (it leaves the world)', sent('player:' + sn, 'ac_ban').length === 1);
    const al = sent('player:' + gm, 'ac_alert'), al2 = sent('player:' + mc, 'ac_alert');
    ok('sql policy alert: both GMs in the world (unlocked and marked) get an ac_alert {ban: true, the offence, the severity}', al.length === 1 && al2.length === 1
      && al[0].n === 'Sinon' && al[0].k === 'item_unknown' && al[0].sev === 'medium' && al[0].ban === true && al[0].src === 'save', { al, al2 });
    const nt = notices(u8);
    ok('sql policy: one notice row (ban, broadcast, 2 GMs alerted, to be mailed to serpents-oath@proton.me)', nt.length === 1 && nt[0].kind === 'ban' && nt[0].broadcast === true
      && nt[0].gms_alerted === 2 && nt[0].email === true && JSON.stringify(nt[0].emails) === '["serpents-oath@proton.me"]' && nt[0].mail_queued === true, nt);
    const call = JSON.parse(pg.one(`select row_to_json(c) from net.calls c order by id desc limit 1`) || 'null');
    ok('sql policy email: pg_net is called with the function\'s URL, the secret header and {type, notice, to}', call?.url === 'https://ref.supabase.co/functions/v1/ac-notify'
      && call.headers['x-ac-secret'] === 's3cret' && call.body.type === 'ac_notice' && call.body.notice.name === 'Sinon' && call.body.notice.offence === 'item_unknown'
      && call.body.notice.kind === 'ban' && JSON.stringify(call.body.to) === '["serpents-oath@proton.me"]' && !('emails' in call.body.notice), call);
    ok('sql policy: more flags while banned -> logged, no second broadcast / alert / notice', (ago(sn, 1), save(sn, u8, hero({ potion_hp: 2, sword_of_god: 1, wolf_pelt: 9000 }))) === 'NO_ERROR'
      && flags(sn, 'item_rate').length === 1 && sent('chat:global', 'ac_ban').length === 1 && notices(u8).length === 1);
    ok('sql policy: saves and reports still work while banned', save(sn, u8, hero({ potion_hp: 3 })) === 'NO_ERROR' && pg.err(`select public.report_progress('${sn}', 1, 10, 30)`, u8) === 'NO_ERROR');

    // a low one, and EXP: any severity bans
    const u9 = user('elpenor'), el = mk(u9, 'Elpenor'); save(el, u9, hero({}));
    ok('sql policy: a LOW server flag (quest_item_excess) bans too', (save(el, u9, hero({ moly_herb: 150 })), JSON.stringify(flags(el, 'quest_item_excess')) === '["low"]' && banned(u9)));
    const u10 = user('phaethon'), ph = mk(u10, 'Phaethon');
    ok('sql policy: a forged EXP report (exp_blatant) bans; the broadcast names it', JSON.parse(pg.one(`select public.report_progress('${ph}', 150, 0, 60)`, u10)).refused === 'PROGRESS_TOO_FAST'
      && banned(u10) && sent('chat:global', 'ac_ban').some((m) => m.n === 'Phaethon' && m.k === 'exp_blatant'));

    // witnesses never ban, never broadcast: the GMs are told
    const u11 = user('kapaneus'), kp = mk(u11, 'Kapaneus');
    pg.q(`select public.rt_hello('${kp}', '${key(7)}')`, u11);
    const nb = sent('chat:global', 'ac_ban').length, na = sent('player:' + gm, 'ac_alert').length, nc = +pg.one('select count(*) from net.calls');
    wit(u6, kp); wit(u7, kp);
    ok('sql policy witness: two players report Kapaneus (low, then confirmed medium) -> not banned, still in the world', JSON.stringify(flags(kp)) === '["low","medium"]' && !banned(u11)
      && +pg.one(`select count(*) from private.rt_active where account_id = '${u11}'`) === 1 && pg.err(`select public.rt_hello('${kp}', '${key(7)}')`, u11) === 'NO_ERROR');
    ok('sql policy witness: nothing on chat:global, nothing to his page, no email', sent('chat:global', 'ac_ban').length === nb && sent('player:' + kp).length === 0
      && +pg.one('select count(*) from net.calls') === nc && notices(u11).every((n) => n.kind === 'alert' && !n.broadcast && !n.email));
    const wa = sent('player:' + gm, 'ac_alert').slice(na);
    ok('sql policy witness: the GMs get an alert for each (ban: false, source witness)', wa.length === 2 && wa.every((a) => a.n === 'Kapaneus' && a.ban === false && a.src === 'witness'), wa);
    ok('sql policy client: ac_client_report never bans either', (pg.q(`select public.ac_client_report('devtools')`, u11), !banned(u11) && flags(kp, 'client_devtools').length === 1));

    // a GM is exempt
    save(mc, um, hero({ potion_hp: 2 }));
    ok('sql policy gm: a marked GM\'s forged save -> no flag, no ban', save(mc, um, hero({ potion_hp: 2, made_up: 1, wolf_pelt: 2000000 })) === 'NO_ERROR' && nflags(mc) === 0 && !banned(um));
    ok('sql policy gm: a witness report on a GM writes nothing', (pg.q(`select public.ac_witness('${mc}', 'speed', '{"v": 400}'::jsonb)`, u6), nflags(mc) === 0));

    // lifting: /unban name
    ok('sql policy lift: a player may not unban (NOT_ADMIN); an unknown name -> NO_SUCH_PLAYER', pg.err(`select public.admin_anticheat_unban('Sinon')`, u11) === 'NOT_ADMIN'
      && pg.err(`select public.admin_anticheat_unban('Nobody_here')`, um) === 'NO_SUCH_PLAYER');
    ok('sql policy lift: /bans lists the banned (Sinon, no end)', JSON.parse(pg.one(`select public.admin_anticheat_bans()`, um)).some((b) => b.names === 'Sinon' && b.until === null));
    ok('sql policy lift: the marked GM unbans Sinon by name -> back in the world, chat open, logged', JSON.parse(pg.one(`select public.admin_anticheat_unban('sinon')`, um)).lifted === 1
      && !banned(u8) && pg.err(`select public.rt_hello('${sn}', '${key(6)}')`, u8) === 'NO_ERROR'
      && +pg.one(`select count(*) from private.chat_mutes where account_id = '${u8}' and until > now()`) === 0
      && +pg.one(`select count(*) from private.anticheat_flags where account_id = '${u8}' and kind = 'kick_lifted'`) === 1);
    ok('sql policy lift: admin_anticheat_lift(account) still works (Elpenor)', pg.one(`select public.admin_anticheat_lift('${u9}')`, ug) === '1' && !banned(u9));

    // the knobs
    pg.q(`update private.online_config set value = value || '{"ban_minutes": 5, "broadcast": false}' where key = 'anticheat'`);
    const u12 = user('melanthios'), ml = mk(u12, 'Melanthios'); save(ml, u12, hero({}));
    save(ml, u12, hero({ odd_thing: 1 }));
    ok('sql policy knobs: ban_minutes 5 -> a 5-minute ban; broadcast false -> no chat:global line (the GMs still told)', banned(u12)
      && pg.one(`select until < now() + interval '6 minutes' from private.anticheat_kicks where account_id = '${u12}' and lifted_at is null`) === 't'
      && !sent('chat:global', 'ac_ban').some((m) => m.n === 'Melanthios') && sent('player:' + gm, 'ac_alert').some((m) => m.n === 'Melanthios' && m.min === 5));
    pg.q(`update private.online_config set value = value || '{"ban_on": "off", "ban_minutes": null, "broadcast": true}' where key = 'anticheat'`);
    const u13 = user('antinoos'), an = mk(u13, 'Antinoos'); save(an, u13, hero({}));
    ok('sql policy knobs: ban_on off -> flagged and the GMs told, nobody banned', (save(an, u13, hero({ odd_thing: 1 })), flags(an, 'item_unknown').length === 1 && !banned(u13) && notices(u13)[0]?.kind === 'alert'));
    pg.q(`update private.online_config set value = value || '{"ban_on": "server_any"}' where key = 'anticheat'`);

    // ---- THE RULES (20261110180000_anticheat_rules.sql, Roy 31.10): the response by a table; /drop never bans; worn over-level
    //      bans, carried does not; the mob vacuum bans only on strong evidence
    pg.q(`update private.online_config set value = value || '{"ban_on": "rules"}' where key = 'anticheat'`);
    const nalerts = (uid) => notices(uid).filter((n) => n.kind === 'alert').length;
    const grant = (uid, ch, item, n, where = 'ground') => pg.err(`select public.admin_grant_record('${ch}', '${item}', ${n}, '${where}')`, uid);
    // /drop: the admin (Nestor) drops; another player picks it up
    const ur = user('rhexenor'), rx = mk(ur, 'Rhexenor');
    pg.q(`select public.rt_hello('${rx}', '${key(8)}')`, ur);
    save(rx, ur, hero({ potion_hp: 1 }));
    ok('sql rules drop: a player may not record a grant (NOT_ADMIN); an admin only for her own character (NOT_FOUND); a bad count -> GRANT_INVALID',
      grant(ur, rx, 'wolf_pelt', 5) === 'NOT_ADMIN' && grant(ug, rx, 'wolf_pelt', 5) === 'NOT_FOUND' && grant(ug, gm, 'wolf_pelt', 0) === 'GRANT_INVALID');
    ok('sql rules drop: the admin\'s /drop is recorded (private.admin_grants, admin_log)', grant(ug, gm, 'wolf_pelt', 999) === 'NO_ERROR' && grant(ug, gm, 'wolf_pelt', 999) === 'NO_ERROR'
      && grant(ug, gm, 'wolf_pelt', 999) === 'NO_ERROR' && grant(ug, gm, 'wolf_pelt', 999) === 'NO_ERROR' && grant(ug, gm, 'wolf_pelt', 999) === 'NO_ERROR'
      && +pg.one(`select sum(left_n) from private.admin_grants where item = 'wolf_pelt'`) === 4995 && +pg.one(`select count(*) from private.admin_log where action = 'drop'`) === 5);
    ago(rx, 1);
    ok('sql rules drop: a player who picked up 4,995 dropped pelts a second after his last save -> no flag, not banned; the grants are taken',
      save(rx, ur, hero({ potion_hp: 1, wolf_pelt: 4995 })) === 'NO_ERROR' && nflags(rx) === 0 && !banned(ur)
      && +pg.one(`select sum(left_n) from private.admin_grants where item = 'wolf_pelt'`) === 0 && +pg.one(`select sum(n) from private.admin_grant_claims where character_id = '${rx}'`) === 4995);
    ago(rx, 1);
    ok('sql rules: the same gain again with no grant left -> item_rate (medium) -> an alert to the GMs, not a ban', save(rx, ur, hero({ potion_hp: 1, wolf_pelt: 9990 })) === 'NO_ERROR'
      && JSON.stringify(flags(rx, 'item_rate')) === '["medium"]' && !banned(ur) && nalerts(ur) === 1);
    const pieces = Array.from({ length: 100 }, (_, i) => `f~gladius~${i % 9 + 1}~0~${i}`);
    for (const pc of pieces) grant(ug, gm, pc, 1);
    pg.q(`insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values ('${ug}', '${gm}', 'qi_pelion_ash', 200, 200, 'satchel'), ('${ug}', '${gm}', 'sword_of_god', 1, 1, 'ground')`);
    ago(rx, 1);
    ok('sql rules drop: 100 dropped weapons, 200 dropped quest items and an id the list lacks, all granted -> no kit_rate, no quest_item_excess, no item_unknown',
      save(rx, ur, hero({ potion_hp: 1, wolf_pelt: 9990, qi_pelion_ash: 200, sword_of_god: 1 }, { weapons: ['village_blade', ...pieces] })) === 'NO_ERROR'
      && flags(rx, 'kit_rate').length === 0 && flags(rx, 'quest_item_excess').length === 0 && flags(rx, 'item_unknown').length === 0 && !banned(ur));
    pg.q(`select public.admin_grant_record('${gm}', 'drachma', 1000000, 'ground')`, ug);
    const s2 = '22222222-2222-4222-8222-222222222222';
    const rp = JSON.parse(pg.one(`select public.report_progress('${rx}', 1, 10, 5, 1000000, 0, '${s2}')`, ur));
    ok('sql rules drop: 1,000,000 dropped drachmas -> into the purse at once (nothing held), no drachma_held',
      rp.drachma === 1000000 && rp.drachma_held === 0 && rp.drachma_granted > 990000 && +pg.one(`select drachma from public.characters where id = '${rx}'`) === 1000000 && flags(rx, 'drachma_held').length === 0, rp);
    const rp2 = JSON.parse(pg.one(`select public.report_progress('${rx}', 1, 10, 5, 1000000, ${rp.drachma}, '${s2}')`, ur));
    ok('sql rules drop: ... and the next report counts it once (no double)', rp2.drachma === 1000000 && rp2.drachma_held === 0, rp2);

    // over-level: carried is fine, worn bans
    const uo = user('orsilochos'), os = mk(uo, 'Orsilochos');
    pg.q(`select public.rt_hello('${os}', '${key(9)}')`, uo);
    save(os, uo, hero({}));
    const hiBlade = 'f~gladius~80~0~9';
    ok('sql rules level: a level-80 weapon in the satchel at level 1 -> carry_level (info) only: not banned, no alert', save(os, uo, hero({}, { weapons: ['village_blade', hiBlade] })) === 'NO_ERROR'
      && JSON.stringify(flags(os, 'carry_level')) === '["info"]' && !banned(uo) && notices(uo).length === 0);
    ok('sql rules level: putting it on -> nothing yet (remembered)', save(os, uo, hero({}, { weapon: hiBlade, weapons: ['village_blade', hiBlade] })) === 'NO_ERROR' && flags(os, 'equip_level').length === 0 && !banned(uo));
    ok('sql rules level: ... 30 s later still worn -> still nothing', (worn60(os, hiBlade, 30), save(os, uo, hero({}, { weapon: hiBlade, weapons: ['village_blade', hiBlade] }))) === 'NO_ERROR' && flags(os, 'equip_level').length === 0);
    worn60(os, hiBlade, 61);
    ok('sql rules level: ... 61 s later, still worn and still over the server\'s level -> equip_level (high) -> BANNED, broadcast',
      save(os, uo, hero({}, { weapon: hiBlade, weapons: ['village_blade', hiBlade] })) === 'NO_ERROR' && JSON.stringify(flags(os, 'equip_level')) === '["high"]' && banned(uo)
      && sent('chat:global', 'ac_ban').some((m) => m.n === 'Orsilochos' && m.k === 'equip_level'));
    const ul = user('leiodes'), lo = mk(ul, 'Leiodes');
    save(lo, ul, hero({}));
    const mid = 'f~gladius~12~0~3';
    save(lo, ul, hero({}, { weapon: mid, weapons: ['village_blade', mid] }));
    pg.q(`update public.characters set level = 10 where id = '${lo}'`); // (her level-up report arrives after the save that put the new blade on)
    worn60(lo, mid, 61);
    ok('sql rules level: an honest level-up whose report came after the save -> no flag, and forgotten', save(lo, ul, hero({}, { weapon: mid, weapons: ['village_blade', mid] })) === 'NO_ERROR'
      && flags(lo, 'equip_level').length === 0 && !banned(ul) && pg.one(`select over_worn::text from private.ac_save_state where character_id = '${lo}'`) === '{}');

    // the mob vacuum: Thoas pulls; the witnesses are aged accounts with level-10+ characters, in the world
    const ut = user('thoas'), th = mk(ut, 'Thoas');
    pg.q(`select public.rt_hello('${th}', '${key(10)}')`, ut);
    pg.q(`update public.characters set level = 20 where id = '${th}'`);
    const W = ['peiros', 'akamas', 'mentes', 'iphitos', 'polites', 'deiphobos', 'helenos'].map((n, i) => {
      const uid = user(n), ch = mk(uid, n[0].toUpperCase() + n.slice(1));
      pg.q(`update public.profiles set created_at = now() - interval '5 days' where id = '${uid}'; update public.characters set level = 15 where id = '${ch}'`);
      pg.q(`select public.rt_hello('${ch}', '${key(11 + i)}')`, uid);
      return { uid, ch };
    });
    const vac = (w, mobs = 12, spots = 4, ip = null) => pg.one(`${ip ? `set request.headers = '{"x-forwarded-for":"${ip}, 10.0.0.1"}'; ` : ''}select public.ac_witness('${th}', 'vacuum', '{"mobs": ${mobs}, "spots": ${spots}, "jump": 60, "v": 300}'::jsonb)`, w.uid);
    ok('sql rules vacuum: a report under 8 monsters or 3 spots -> ignored, nothing written', vac(W[0], 7, 4) === 'ignored' && vac(W[0], 12, 2) === 'ignored' && nflags(th) === 0);
    ok('sql rules vacuum: one witness -> witness_vacuum (low): an alert, no ban', vac(W[0], 12, 4, '1.1.1.1') === 'noted' && JSON.stringify(flags(th, 'witness_vacuum')) === '["low"]' && !banned(ut) && nalerts(ut) === 1);
    // a second report from the same address (another account) and a party mate of the first count once
    pg.q(`insert into public.parties (id, leader_id) values ('33333333-3333-4333-8333-333333333333', '${W[0].ch}');
          insert into public.party_members (party_id, character_id) values ('33333333-3333-4333-8333-333333333333', '${W[0].ch}'), ('33333333-3333-4333-8333-333333333333', '${W[1].ch}')`);
    pg.q(`update private.ac_witness_log set party_id = '33333333-3333-4333-8333-333333333333' where reporter = '${W[0].uid}'`);
    ok('sql rules vacuum: a party mate of the first, and another account from the first\'s address -> still one witness (no confirmed flag)',
      vac(W[1], 12, 4, '2.2.2.2') === 'noted' && vac(W[2], 12, 4, '1.1.1.1') === 'noted' && flags(th, 'witness_vacuum_confirmed').length === 0, flags(th));
    // a young account, and a level-3 character, do not count
    const uy = user('neos'), ny = mk(uy, 'Neos'); pg.q(`update public.characters set level = 15 where id = '${ny}'`); pg.q(`select public.rt_hello('${ny}', '${key(20)}')`, uy);
    const uz = user('mikros'), mz = mk(uz, 'Mikros'); pg.q(`update public.profiles set created_at = now() - interval '5 days' where id = '${uz}'`); pg.q(`select public.rt_hello('${mz}', '${key(21)}')`, uz);
    ok('sql rules vacuum: a two-hour-old account and a level-1 character -> not counted', vac({ uid: uy }, 12, 4, '5.5.5.5') === 'noted' && vac({ uid: uz }, 12, 4, '6.6.6.6') === 'noted'
      && flags(th, 'witness_vacuum_confirmed').length === 0);
    ok('sql rules vacuum: a second independent witness -> witness_vacuum_confirmed (medium): alert, no ban', vac(W[3], 12, 4, '3.3.3.3') === 'noted'
      && JSON.stringify(flags(th, 'witness_vacuum_confirmed')) === '["medium"]' && !banned(ut));
    ok('sql rules vacuum: a third independent witness, but Thoas\'s EXP is ordinary -> still no ban (below the threshold)', vac(W[4], 12, 4, '4.4.4.4') === 'noted'
      && flags(th, 'vacuum').length === 0 && !banned(ut));
    // his EXP in the last 10 minutes: 300 kills at level 20 = 300 x 130 = 39,000 is the bar
    pg.q(`insert into private.ac_exp_log (character_id, gain) values ('${th}', 38000)`);
    ok('sql rules vacuum: 3 witnesses and EXP just under the bar (38,000 of 39,000) -> no ban', vac(W[5], 12, 4, '7.7.7.7') === 'noted' && flags(th, 'vacuum').length === 0 && !banned(ut));
    pg.q(`insert into private.ac_exp_log (character_id, gain) values ('${th}', 4000)`);
    // (Roy 11.11, 20261211140000_reward_budgets.sql: witnesses never ban; the GMs are alerted and one confirms: admin_anticheat_confirm)
    ok('sql rules vacuum: 3+ independent witnesses AND EXP over the bar -> vacuum (high) -> an alert to the GMs, NOT banned', vac(W[6], 12, 4, '8.8.8.8') === 'noted'
      && JSON.stringify(flags(th, 'vacuum')) === '["high"]' && !banned(ut) && !sent('chat:global', 'ac_ban').some((m) => m.n === 'Thoas' && m.k === 'vacuum')
      && JSON.parse(pg.one(`select detail::text from private.anticheat_flags where character_id = '${th}' and kind = 'vacuum'`)).witnesses >= 3);

    // the EXP log and exp_rate (an alert only)
    const ue = user('euryalos'), eu = mk(ue, 'Euryalos');
    // (Roy 2.11, 20261120140000_quest_exp_low_boost.sql: the log keeps a gain without the boost of level 10 and under; Roy 07.11,
    // 20261129120000_exp_low_boost_120.sql: x1.2, so 71 / 1.2)
    ok('sql rules exp: an accepted report writes its gain to the EXP log (without the low-level boost)', pg.err(`select public.report_progress('${eu}', 2, 10, 60)`, ue) === 'NO_ERROR'
      && +pg.one(`select sum(gain) from private.ac_exp_log where character_id = '${eu}'`) === 59.17);
    pg.q(`insert into private.ac_exp_log (character_id, gain) values ('${eu}', 10000000)`);
    ok('sql rules exp: EXP far over the half-hour rate -> exp_rate (medium): an alert, no ban', pg.err(`select public.report_progress('${eu}', 2, 20, 60)`, ue) === 'NO_ERROR'
      && JSON.stringify(flags(eu, 'exp_rate')) === '["medium"]' && !banned(ue) && nalerts(ue) === 1);

    // position jumps: a line in the log only
    const uj = user('pheres'), pj = mk(uj, 'Pheres');
    save(pj, uj, { ...hero({}), pos: [0, 0] }); ago(pj, 5);
    ok('sql rules pos: 2 km in 5 s between two saves -> pos_jump (low), logged only (no alert, no ban)', save(pj, uj, { ...hero({}), pos: [2000, 0] }) === 'NO_ERROR'
      && JSON.stringify(flags(pj, 'pos_jump')) === '["low"]' && notices(uj).length === 0 && !banned(uj));
    ago(pj, 600);
    ok('sql rules pos: 2 km in 10 minutes -> nothing', save(pj, uj, { ...hero({}), pos: [0, 0] }) === 'NO_ERROR' && flags(pj, 'pos_jump').length === 1);

    // who may unlock admin: admin_allow_add (now: the character's role admin), SQL only; /admin needs the code AND an admin character played now
    pg.q(`select public.admin_set_code('acrules-code-1')`);
    const ua1 = user('alkinoos'), ua2 = user('arete');
    // (20261113120000_character_roles.sql: admin is a character's role, while it is the one played: each plays one)
    const ca1 = mk(ua1, 'Alkinoos'), ca2 = mk(ua2, 'Arete'); pg.q(`select public.rt_hello('${ca1}', '${key(23)}')`, ua1); pg.q(`select public.rt_hello('${ca2}', '${key(24)}')`, ua2);
    const unlock = (uid, code) => JSON.parse(pg.one(`select public.admin_unlock('${code}')`, uid));
    const isAdm = (uid) => pg.one(`select is_admin from public.profiles where id = '${uid}'`) === 't';
    const tries = (uid) => +pg.one(`select count(*) from private.admin_attempts where user_id = '${uid}'`);
    ok('sql rules admin: the right code from an account not on the list -> NOT_ALLOWED, not admin, no try counted', unlock(ua1, 'acrules-code-1').error === 'NOT_ALLOWED' && !isAdm(ua1) && tries(ua1) === 0);
    const afns = ['admin_allow_add(text, text)', 'admin_allow_remove(text)', 'admin_allow_list()'];
    ok('sql rules admin: the list\'s functions refuse the API (not granted to anon / authenticated; FORBIDDEN with a player\'s JWT), even for an unlocked admin',
      afns.every((f) => pg.one(`select has_function_privilege('authenticated', 'public.${f}', 'execute')`) === 'f' && pg.one(`select has_function_privilege('service_role', 'public.${f}', 'execute')`) === 't')
      && /permission denied/.test(asApi(`select public.admin_allow_add('alkinoos')`, ug)) && pg.err(`select public.admin_allow_add('alkinoos')`, ug) === 'FORBIDDEN'
      && pg.one(`select role from public.characters where id = '${ca1}'`) === 'normal');
    ok('sql rules admin: in the SQL editor -> on the list (by username), listed, logged', JSON.parse(pg.one(`select public.admin_allow_add('alkinoos', 'Roy')`)).username === 'alkinoos'
      && JSON.parse(pg.one(`select public.admin_allow_list()`)).some((a) => a.username === 'alkinoos' && a.unlocked === true) /* (gmcmds, Roy 19.11: an ADMIN character is admin at once, no code) */ && +pg.one(`select count(*) from private.admin_log where action = 'admin_allow'`) === 1);
    ok('sql rules admin: on the list: admin with no code (gmcmds); any code answers yes and counts no try', unlock(ua1, 'nope').ok === true && unlock(ua1, 'acrules-code-1').ok === true && isAdm(ua1) && tries(ua1) === 0
      && pg.one('select public.is_admin()', ua1) === 't');
    ok('sql rules admin: another account with the right code, not on the list -> still NOT_ALLOWED', unlock(ua2, 'acrules-code-1').error === 'NOT_ALLOWED' && !isAdm(ua2));
    ok('sql rules admin: taken off the list (SQL) -> admin gone at once, and /admin refused again', pg.one(`select public.admin_allow_remove('alkinoos')`) === 't' && !isAdm(ua1)
      && unlock(ua1, 'acrules-code-1').error === 'NOT_ALLOWED');
    pg.q(`select public.admin_allow_add('arete')`); unlock(ua2, 'acrules-code-1');

    // the table is the config: a client flag never bans even when the table says so; a kind can be made to ban
    pg.q(`update private.online_config set value = jsonb_set(jsonb_set(value, '{rules,client_devtools}', '"ban"'), '{rules,item_unknown}', '"ban"') where key = 'anticheat'`);
    const uc = user('kebriones'), kc = mk(uc, 'Kebriones'); pg.q(`select public.rt_hello('${kc}', '${key(22)}')`, uc);
    ok('sql rules table: client_devtools set to "ban" -> still only an alert (a client report never bans)', (pg.q(`select public.ac_client_report('devtools')`, uc), !banned(uc) && nalerts(uc) === 1));
    save(kc, uc, hero({}));
    ok('sql rules table: item_unknown set to "ban" -> an unknown item bans', save(kc, uc, hero({ odd_new: 1 })) === 'NO_ERROR' && banned(uc));
    ok('sql rules table: a witness kind set to "ban" -> still an alert (the vacuum too, Roy 11.11)', (() => {
      pg.q(`update private.online_config set value = jsonb_set(value, '{rules,witness_speed}', '"ban"') where key = 'anticheat'`);
      const r = pg.one(`select private.ac_action('witness_speed', 'low', 'witness')`) === 'alert' && pg.one(`select private.ac_action('vacuum', 'high', 'witness')`) === 'alert'
        && pg.one(`select private.ac_action('item_rate', 'critical', 'save')`) === 'ban' && pg.one(`select private.ac_action('item_rate', 'medium', 'save')`) === 'alert'
        && pg.one(`select private.ac_action('carry_level', 'info', 'save')`) === 'log' && pg.one(`select private.ac_action('pos_jump', 'low', 'save')`) === 'log'
        && pg.one(`select private.ac_action('something_new', 'medium', 'save')`) === 'alert';
      pg.q(`update private.online_config set value = jsonb_set(value, '{rules,witness_speed}', '"alert"') where key = 'anticheat'`);
      return r;
    })());
    pg.q(`update private.online_config set value = value || '{"ban_on": "server_any"}' where key = 'anticheat'`);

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
    pg.migrate(POLICY);
    ok('sql again: running the ban policy again puts its response back and keeps the tuned config (ban_on, the GMs)', pg.one(`select prosrc like '%ac_respond%' from pg_proc where proname = 'ac_flag'`) === 't'
      && pg.one(`select value ->> 'ban_on' from private.online_config where key = 'anticheat'`) === 'server_any' && pg.one(`select role from public.characters where id = '${mc}'`) === 'gm'
      && (ago(d, 1), save(d, u2, hero({ potion_hp: 2, wolf_pelt: 99000, odd2: 1 }))) === 'NO_ERROR' && pg.one(`select private.ac_kicked_uid('${u2}')`) === 't');
    ok('sql again: ... which also gave the API back admin_gm_add (the policy\'s grant)', pg.one(`select has_function_privilege('authenticated', 'public.admin_gm_add(text, text)', 'execute')`) === 't');
    pg.migrate(RULES);
    ok('sql again: running the rules again: the rules response is back, GM settings SQL-only again, the tuned config kept (ban_on, the rules table)',
      pg.one(`select prosrc like '%ac_action%' from pg_proc where proname = 'ac_respond'`) === 't'
      && pg.one(`select has_function_privilege('authenticated', 'public.admin_gm_add(text, text)', 'execute')`) === 'f'
      && pg.one(`select value ->> 'ban_on' from private.online_config where key = 'anticheat'`) === 'server_any'
      && pg.one(`select value -> 'rules' ->> 'item_unknown' from private.online_config where key = 'anticheat'`) === 'ban'
      && pg.one(`select prosrc like '%ac_grant_claim%' from pg_proc where proname = 'ac_check_save'`) === 't'
      && pg.one(`select prosrc like '%ac_exp_log%' from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and proname = 'report_progress'`) === 't');
    ok('sql again: ... and its clean-up takes every unlock not on its old list (Nestor, Arete: roles are not on it); its own admin_unlock is back',
      pg.one(`select is_admin from public.profiles where id = '${ug}'`) === 'f' && pg.one(`select is_admin from public.profiles where id = '${ua2}'`) === 'f'
      && pg.one(`select prosrc like '%admin_accounts%' from pg_proc where proname = 'admin_unlock'`) === 't');
    pg.migrate('20261113120000_character_roles.sql');
    ok('sql again: running the roles file again puts the roles back in charge: Arete (admin, played now) unlocks, the GMs are exempt again',
      pg.one(`select prosrc like '%admin_accounts%' from pg_proc where proname = 'admin_unlock'`) === 'f' && unlock(ua2, 'acrules-code-1').ok === true
      && pg.one('select public.is_admin()', ua2) === 't' && pg.one(`select private.ac_is_gm('${um}')`) === 't' && pg.one(`select role from public.characters where id = '${mc}'`) === 'gm');
  }
}

// ------------------------------------------------------------------------------------------------ notice
// js/online/acnotice.js in node (no browser): the three languages, the friendly names, the listeners
if (want('notice')) {
  globalThis.document ||= { documentElement: {} };
  const { setLang } = await import(path.join(ROOT, 'js/i18n.js'));
  const N = await import(path.join(ROOT, 'js/online/acnotice.js'));
  const POL = readFileSync(path.join(ROOT, 'server/supabase/migrations', POLICY), 'utf8');
  const serverKinds = [...new Set([...MIG.matchAll(/ac_flag\([^;]*?'([a-z_]+)',\s*(?:'[a-z]+'|case[^;]*?end),[^;]*?'(save|progress)'\)/gs)].map((m) => m[1]))];
  ok('notice: every kind the server flags itself (that bans) has a friendly name', serverKinds.length >= 8 && serverKinds.every((k) => N.OFFENCE[k]), serverKinds);
  const RUL = readFileSync(path.join(ROOT, 'server/supabase/migrations', RULES), 'utf8');
  const ruleKinds = [...new Set([...RUL.matchAll(/ac_flag\([^;]*?'([a-z_]+)',\s*(?:'[a-z]+'|case[^;]*?end),[^;]*?'(save|progress|witness)'\)/gs)].map((m) => m[1]))];
  const tableKinds = Object.keys(JSON.parse(RUL.match(/"rules": (\{[\s\S]*?\n  \})/)[1])).filter((k) => k !== 'default');
  const { OFFENCE: MAIL } = await import(path.join(ROOT, 'server/supabase/functions/ac-notify/index.ts')).catch(() => ({ OFFENCE: null }));
  ok('notice: every kind the rules migration flags, and every kind in its rules table, has a friendly name (game and email)', ruleKinds.includes('vacuum') && ruleKinds.includes('equip_level')
    && [...ruleKinds, ...tableKinds].every((k) => N.OFFENCE[k] && (!MAIL || MAIL[k])), { ruleKinds, tableKinds, missing: [...ruleKinds, ...tableKinds].filter((k) => !N.OFFENCE[k] || (MAIL && !MAIL[k])) });
  const line = { n: 'Sinon', k: 'item_rate', min: null };
  setLang('he'); const he = N.banLine(line);
  setLang('es'); const es = N.banLine(line);
  setLang('en'); const en = N.banLine(line);
  ok('notice: the game-wide line in Hebrew, Spanish and English (Roy\'s words: offence, the suspicions, until further notice)',
    he === 'השחקן "Sinon" ביצע עבירה "צבירת חפצים מהירה מדי" לפי החשדות, ויורחק עד להודעה חדשה.'
    && es === 'El jugador "Sinon" cometió la infracción "obtener objetos demasiado rápido", según las sospechas, y queda expulsado hasta nuevo aviso.'
    && en === 'Player "Sinon" committed the offence "gaining items impossibly fast", according to the suspicions, and is banned until further notice.', { he, es, en });
  ok('notice: a timed ban says how long; an unknown kind reads "abnormal activity"; a name cannot reorder the line', /banned for 5 minutes/.test(N.banLine({ ...line, min: 5 }))
    && /abnormal activity/.test(N.banLine({ n: 'x', k: 'zzz' })) && !/‮/.test(N.banLine({ n: 'a‮b', k: 'item_rate' })));
  const subs = new Map(), lines = [], banned = [];
  const rt = { meId: () => 'me1', on: (topic, fn) => { subs.set(topic, fn); return () => subs.delete(topic); } };
  const h = N.installAcNotice({ system: (t, bad) => lines.push([t, !!bad]) }, rt, { onBanned: (t) => banned.push(t) });
  subs.get('chat:global')(line, { event: 'ac_ban', signed: false });
  subs.get('chat:global')(line, { event: 'ac_ban', signed: true }); // (a player's signed message: never)
  subs.get('chat:global')({ text: 'hi' }, { event: 'msg', signed: false });
  ok('notice: chat:global ac_ban -> one red system line; signed or other events ignored', lines.length === 1 && lines[0][0] === en && lines[0][1] === true, lines);
  subs.get('player:me1')({ n: 'Kapaneus', k: 'witness_speed', sev: 'low', src: 'witness', ban: false }, { event: 'ac_alert', signed: false });
  ok('notice: a GM alert (witness: alert only, no ban)', lines.length === 2 && /alert only/.test(lines[1][0]) && /Kapaneus/.test(lines[1][0]));
  subs.get('player:me1')({ k: 'exp_blatant', min: null }, { event: 'ac_ban', signed: false });
  ok('notice: my own ban -> the line and onBanned (the layer leaves the world)', banned.length === 1 && /banned from the online world until further notice/.test(banned[0]) && /forged experience/.test(banned[0]));
  h.dispose();
  ok('notice: dispose removes the listeners', subs.size === 0);
  ok('notice: the server sends exactly these events', /'ac_ban', 'chat:global'/.test(POL) && /'ac_ban', 'player:'/.test(POL) && /'ac_alert', 'player:'/.test(POL));
}

// ------------------------------------------------------------------------------------------------ vac
// js/online/vacwatch.js in node: what a watching page reports as a mob vacuum, and what it does not
if (want('vac') || want('notice')) {
  const { createVacWatch, spotOf, VAC } = await import(path.join(ROOT, 'js/online/vacwatch.js'));
  ok('vac: a monster\'s spot from its name', spotOf('sp12:3:4') === 'sp12' && spotOf('cv:den:7:2') === 'cv:den' && spotOf('gi:7') === 'gi' && spotOf('x') === 'x');
  const run = ({ pull = true, mobs = 8, spots = 3, speed = 'jump', to = 'R', rounds = 2, gapMs = 20000 } = {}) => {
    let T = 0; const reps = [];
    const pos = { R: { x: 0, z: 0 }, B: { x: 200, z: 200 } };
    const W = createVacWatch({ posOf: (c) => pos[c] || null, report: (c, d) => reps.push([c, d]), now: () => T });
    for (let r = 0; r < rounds; r++) {
      const ids = Array.from({ length: mobs }, (_, i) => `s${i % spots}:${r}:${i}`);
      // where they stand (first heard): 40-60 m out round their spots
      W.onMs({ t: T, m: ids.map((id, i) => ({ i: id, x: 40 + i, z: 20 })) }, 'R');
      T += speed === 'jump' ? 300 : 6000; // (a jump: 40 m in 0.3 s; a chase: 40 m in 6 s)
      const tgt = to === 'R' ? pos.R : pos.B;
      W.onMs({ t: T, m: ids.map((id, i) => ({ i: id, x: pull ? tgt.x + (i % 3) : 40 + i, z: pull ? tgt.z + 1 : 20 })) }, 'R');
      T += gapMs;
    }
    return reps;
  };
  const r1 = run();
  ok('vac: 8 monsters of 3 spots jumping 40 m in 0.3 s onto their runner, twice within a minute -> one report naming the runner', r1.length === 1 && r1[0][0] === 'R' && r1[0][1].mobs === 8 && r1[0][1].spots === 3 && r1[0][1].v > VAC.speed, r1);
  ok('vac: only once (one round) -> nothing', run({ rounds: 1 }).length === 0);
  ok('vac: 7 monsters -> nothing; 8 of 2 spots -> nothing', run({ mobs: 7 }).length === 0 && run({ spots: 2 }).length === 0);
  ok('vac: monsters chasing her at a run (40 m in 6 s) -> nothing', run({ speed: 'chase' }).length === 0);
  ok('vac: monsters jumping onto ANOTHER player (not their runner) -> nothing (nobody is framed by monsters round them)', run({ to: 'B' }).length === 0);
  ok('vac: two pulls ten minutes apart -> nothing (twice within a minute)', run({ gapMs: 600000 }).length === 0);
  // far from where they were first heard, without a jump (a slow drag over many states)
  let T = 0; const reps = []; const W = createVacWatch({ posOf: () => ({ x: 0, z: 0 }), report: (c, d) => reps.push(d), now: () => T });
  for (let round = 0; round < 2; round++) {
    const ids = Array.from({ length: 9 }, (_, i) => `d${i % 3}:${round}:${i}`);
    for (let k = 0; k <= 10; k++) { W.onMs({ m: ids.map((id, i) => ({ i: id, x: 120 - k * 12 + (i % 2), z: 0 })) }, 'R'); T += 1000; }
    T += 10000;
  }
  ok('vac: monsters dragged 120 m from where they stood onto their runner (past any leash) -> reported', reps.length === 1 && reps[0].mobs === 9, reps);
}

// ------------------------------------------------------------------------------------------------ lists
if (want('lists')) {
  const srv = await serve(ROOT, PORT), browser = await browserUp();
  try {
    const { page } = await openGame(browser, PORT, { mode: 'online', lvl: 40 });
    const G = await page.evaluate(async () => {
      const { ITEMS } = await import('/js/weapons.js'), { WITNESS } = await import('/js/online/avatars.js');
      const layer = await import('/js/online/layer.js'), { helpLines } = await import('/js/admindrop.js'), N = await import('/js/online/acnotice.js'), VW = await import('/js/online/vacwatch.js');
      return { items: Object.values(ITEMS).map((i) => [i.id, i.kind]), witness: WITNESS, layer: typeof layer.startOnlineLayer === 'function', vac: typeof VW.installVacWatch === 'function' && VW.VAC.mobs === 8,
        help: helpLines({ online: true, staff: true }).join('\n'), helpPlayer: helpLines({ online: true }).join('\n'), ban: N.banLine({ n: 'A', k: 'kit_rate' }) };
    });
    const game = G.items.filter(([id]) => !['drachma', 'lethe_water'].includes(id) && !id.startsWith('qi_')).map(([i, k]) => `${i}:${k}`).sort();
    // (potions v1: the ladder's ids are listed ahead of its flag; while the flag is off the game has none of them)
    const ladderOff = ladderSql.length === 8 && ladderSql.every(([i]) => !G.items.some(([id]) => id === i));
    ok('lists: the potions v1 ladder\'s 8 ids are in the SQL and, its flag off, not items of the game', ladderOff);
    const sql = sqlItems.filter(([i]) => !ladderOff || !ladderSql.some(([l]) => l === i)).map(([i, k]) => `${i}:${k}`).sort();
    ok('lists: private.ac_items is exactly the game\'s items and kinds (not drachma, lethe_water, qi_...)', JSON.stringify(game) === JSON.stringify(sql),
      { missing: game.filter((x) => !sql.includes(x)).slice(0, 20), extra: sql.filter((x) => !game.includes(x)).slice(0, 20) });
    ok('lists: every quest-only item of the game starts with qi_ or is listed as quest / key', G.items.filter(([, k]) => k === 'quest' || k === 'key').every(([id]) => id.startsWith('qi_') || id === 'lethe_water' || sqlItems.some(([i, k]) => i === id && (k === 'quest' || k === 'key'))));
    ok('lists: the online layer loads with the ban notices; /? lists /unban and /bans to staff only (tests/staff.mjs), and no /gm (GMs are set in the database); a ban line renders in the page', G.layer && /\/unban/.test(G.help) && !/\/unban|\/bans/.test(G.helpPlayer) && /\/bans/.test(G.help) && !/\/gm/.test(G.help) && G.vac && /until further notice|עד להודעה חדשה|hasta nuevo aviso/.test(G.ban), { layer: G.layer, ban: G.ban });
    ok('lists: the witness rule is the documented one (120 m/s, 4 in a row, over 1 s, once per 300 s a player)', G.witness?.speed === 120 && G.witness.run === 4 && G.witness.span === 1000 && G.witness.gap === 300000, G.witness);
  } finally { await browser.close(); srv.close(); }
}

const { pass, fail } = tally();
console.log(`ANTICHEAT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
