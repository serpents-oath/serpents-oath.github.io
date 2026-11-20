// BETA ONLINE (Roy 31.10): A ROLE PER CHARACTER (server/supabase/migrations/20261113120000_character_roles.sql), on a plain
// local Postgres (tests/sql/pg.mjs: every migration in order; skipped when there is none):
//   the column (enum normal | gm | admin, default normal); no player can change it (direct writes, a SECURITY DEFINER path,
//   every API function); the powers follow the character played now (rt_active) and the character a call is about:
//   an ADMIN character is admin on entering (gmcmds, Roy 19.11: no code, kept forever; "/admin <code>" just answers yes), its
//   NORMAL sibling is not, switching characters ends it, the dropdown's demotion ends it at once; a GM character is exempt from the ban path and its sibling is not; the old list functions now
//   set roles; the owner's view private.users_overview; the top list; the one-time move of the old GM list; running again.
//   node tests/roles_sql.mjs     Env: PG_DB (default roles), PG_USER / PG_PORT (tests/sql/pg.mjs)
// Prints one line per check and "ROLES: n passed, m failed"; exits 1 on any failure.
import { ok, tally, ROOT } from './jobs_testkit.mjs';
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const MIG = '20261113120000_character_roles.sql';
ok('setup.sql is up to date', (() => { try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); return true; } catch { return false; } })());
if (!pgAvailable()) ok('sql: (skipped: no local Postgres server binaries or not root)', true);
else {
  const pg = await startPg({ db: process.env.PG_DB || 'roles' });
  const J = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'::jsonb`;
  const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data) values ('${n}@x.invalid', '{"username":"${n}"}') returning id`);
  const mk = (uid, name) => pg.one(`select (public.create_character('${name}', '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}'::jsonb)).id`, uid);
  const role = (id) => pg.one(`select role from public.characters where id = '${id}'`);
  const setRole = (id, r) => pg.q(`update public.characters set role = '${r}' where id = '${id}'`); // (the Table Editor: postgres, no JWT)
  let kn = 0; const key = () => 'k'.repeat(86 + (kn++ % 3));
  const hello = (id, uid) => { const e = pg.err(`select public.rt_hello('${id}', '${key()}')`, uid); if (e !== 'NO_ERROR') console.log('  (rt_hello: ' + e + ')'); return e; };
  const unlock = (uid, code) => JSON.parse(pg.one(`select public.admin_unlock('${code}')`, uid));
  const isAdmin = (uid) => pg.one('select public.is_admin()', uid) === 't';
  const isGm = (uid) => pg.one('select public.ac_is_gm()', uid) === 't';
  const flagOn = (uid) => pg.one(`select is_admin from public.profiles where id = '${uid}'`) === 't';
  const tries = (uid) => +pg.one(`select count(*) from private.admin_attempts where user_id = '${uid}'`);
  const rev = (id) => +pg.one(`select rev from public.characters where id = '${id}'`);
  const save = (id, uid, items) => pg.err(`select public.save_character_world('${id}', ${J({ pos: [10, 20], hero: { weapon: 'village_blade', weapons: ['village_blade'], gear: { body: 'val_dress' }, gearOwned: ['val_dress'], spare: {}, items } })}, ${rev(id)})`, uid);
  const nflags = (id) => +pg.one(`select count(*) from private.anticheat_flags where character_id = '${id}' and severity <> 'info'`);
  const banned = (uid) => pg.one(`select private.ac_kicked_uid('${uid}')`) === 't';
  const api = (sql, uid, r = 'authenticated') => pg.err(`set request.jwt.claims = '{"role":"${r}","sub":"${uid}"}'; set role ${r}; ${sql}`, uid);
  // an unknown item bans (so the ban path is one save away)
  pg.q(`update private.online_config set value = jsonb_set(value, '{rules,item_unknown}', '"ban"') where key = 'anticheat'`);
  pg.q(`select public.admin_set_code('roles-code-1')`);

  // ---- the column
  const ua = user('admin2671'), adam = mk(ua, 'Adam'), hyst = mk(ua, 'Hysteria');
  ok('column: characters.role is the enum player_role (normal, gm, admin), not null, default normal',
    pg.one(`select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'player_role'`) === 'normal,gm,admin'
    && pg.one(`select udt_name || ' ' || is_nullable || ' ' || column_default from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'role'`) === "player_role NO 'normal'::player_role");
  ok('column: a new character is normal', role(adam) === 'normal' && role(hyst) === 'normal');

  // ---- nobody but the owner writes it
  ok('write: a player (authenticated, own row) cannot update role directly (permission denied)', /permission denied/.test(api(`update public.characters set role = 'admin' where id = '${adam}'`, ua)) && role(adam) === 'normal');
  ok('write: ... nor insert a character with a role', /permission denied/.test(api(`insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance, role) values ('${ua}', 4, 'Zed', 'zed', 1, 1, '{}', 'admin')`, ua)));
  ok('write: anon neither', /permission denied/.test(api(`update public.characters set role = 'admin'`, ua, 'anon')));
  ok('write: role has no column grant for anon / authenticated',
    ['anon', 'authenticated'].every((r) => pg.one(`select has_column_privilege('${r}', 'public.characters', 'role', 'UPDATE') or has_column_privilege('${r}', 'public.characters', 'role', 'INSERT')`) === 'f'));
  pg.q(`create or replace function public.__t_set_role(p uuid, r text) returns void language plpgsql security definer set search_path = '' as $f$ begin update public.characters set role = r::public.player_role where id = p; end $f$;
        create or replace function public.__t_new_admin(u uuid) returns void language plpgsql security definer set search_path = '' as $f$ begin insert into public.characters (account_id, slot, name, name_norm, hp, mp, appearance, role) values (u, 3, 'Sneaky', 'sneaky', 1, 1, '{}', 'admin'); end $f$;
        grant execute on function public.__t_set_role(uuid, text), public.__t_new_admin(uuid) to authenticated`);
  ok('write: a SECURITY DEFINER function (runs as postgres) called by a signed-in player -> ROLE_READ_ONLY', pg.err(`select public.__t_set_role('${adam}', 'admin')`, ua) === 'ROLE_READ_ONLY' && role(adam) === 'normal');
  ok('write: ... called through the API (a JWT of authenticated, set role authenticated) -> ROLE_READ_ONLY', api(`select public.__t_set_role('${adam}', 'gm')`, ua) === 'ROLE_READ_ONLY' && role(adam) === 'normal');
  ok('write: ... a JWT claim of authenticated with no user -> ROLE_READ_ONLY', pg.err(`set request.jwt.claims = '{"role":"authenticated"}'; select public.__t_set_role('${adam}', 'gm')`) === 'ROLE_READ_ONLY');
  ok('write: ... inserting a character that is born admin -> ROLE_READ_ONLY', pg.err(`select public.__t_new_admin('${ua}')`, ua) === 'ROLE_READ_ONLY');
  ok('write: the service_role key may', pg.err(`set request.jwt.claims = '{"role":"service_role"}'; select public.__t_set_role('${hyst}', 'gm')`) === 'NO_ERROR' && role(hyst) === 'gm');
  ok('write: the Table Editor / SQL Editor (postgres, no JWT) may, and it is logged', (setRole(hyst, 'normal'), role(hyst) === 'normal')
    && +pg.one(`select count(*) from private.admin_log where action = 'role' and detail ->> 'character' = '${hyst}'`) === 2);
  pg.q('drop function public.__t_set_role(uuid, text); drop function public.__t_new_admin(uuid)');
  // every function a player (or anyone) can call: none writes the role column
  const callable = pg.q(`select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
      and p.prosrc ~* 'update\\s+public\\.characters[^;]*\\mrole\\M\\s*='`);
  ok('write: no function anon / authenticated may execute updates characters.role', callable.length === 0, callable);
  ok('write: the functions that do (the old list wrappers) are service_role only',
    ['admin_allow_add(text, text)', 'admin_allow_remove(text)', 'admin_gm_add(text, text)', 'admin_gm_remove(text)'].every((f) => pg.one(`select has_function_privilege('authenticated', 'public.${f}', 'execute') or has_function_privilege('anon', 'public.${f}', 'execute')`) === 'f'));
  // the player's own API calls: entering, saving, reporting, a portrait: the role stays
  setRole(adam, 'gm');
  hello(adam, ua); save(adam, ua, { potion_hp: 1 }); pg.err(`select public.report_progress('${adam}', 1, 5, 10)`, ua);
  ok('write: entering, a world save (even one carrying "role"), a progress report leave the role as it was', save(adam, ua, { potion_hp: 1, role: 'admin' }) === 'NO_ERROR' && role(adam) === 'gm');
  ok('read: a player sees only their own characters (and so only their own roles)', pg.one(`set role authenticated; select count(*) from public.characters`, user('peeker')) === '0'
    && pg.one(`set role authenticated; select string_agg(role::text, ',' order by slot) from public.characters`, ua) === 'gm,normal');
  setRole(adam, 'normal');

  // ---- ADMIN: only while playing the admin character
  setRole(adam, 'admin');
  pg.q(`delete from private.rt_active where account_id = '${ua}'`);
  ok('admin: not in the world (no character played) -> /admin NOT_ALLOWED, no try counted', unlock(ua, 'roles-code-1').error === 'NOT_ALLOWED' && tries(ua) === 0 && !isAdmin(ua));
  hello(hyst, ua);
  ok('admin: playing the NORMAL sibling (Hysteria) -> NOT_ALLOWED, no try counted', unlock(ua, 'roles-code-1').error === 'NOT_ALLOWED' && tries(ua) === 0 && !flagOn(ua));
  ok('admin: ... and no GM powers either', !isGm(ua) && pg.err('select public.admin_anticheat_flags()', ua) === 'NOT_ADMIN');
  hello(adam, ua);
  ok('admin: playing Adam (admin): GM powers and admin at once, no code (gmcmds, Roy 19.11)', isGm(ua) && isAdmin(ua) && flagOn(ua) && pg.err('select public.admin_anticheat_flags()', ua) === 'NO_ERROR');
  ok('admin: playing Adam: /admin <any code> answers yes (nothing to unlock), no try counted', unlock(ua, 'nope').ok === true && unlock(ua, 'roles-code-1').already === true && isAdmin(ua) && tries(ua) === 0);
  ok('admin: unlocked: the admin functions work (admin_set_level)', pg.err(`select public.admin_set_level('${hyst}', 5)`, ua) === 'NO_ERROR' && pg.one(`select level from public.characters where id = '${hyst}'`) === '5');
  save(adam, ua, { potion_hp: 1 });
  ok('admin: unlocked Adam\'s own save is not checked (an unknown item: no flag, no ban)', save(adam, ua, { potion_hp: 1, odd_admin_thing: 1 }) === 'NO_ERROR' && nflags(adam) === 0 && !banned(ua));
  hello(hyst, ua);
  ok('admin: switching to Hysteria ends the unlock at once: is_admin false, the flag off, GM powers gone', !isAdmin(ua) && !flagOn(ua) && !isGm(ua)
    && pg.err(`select public.admin_set_level('${hyst}', 6)`, ua) === 'NOT_ADMIN');
  hello(adam, ua);
  ok('admin: back on Adam: admin again with no code (kept forever)', isAdmin(ua) && flagOn(ua));
  setRole(adam, 'normal');
  ok('admin: the dropdown sets Adam to normal -> the unlock is gone at once, /admin NOT_ALLOWED', !isAdmin(ua) && !flagOn(ua) && unlock(ua, 'roles-code-1').error === 'NOT_ALLOWED' && !isGm(ua));
  setRole(adam, 'admin');
  ok('admin: set back to admin -> GM and admin at once (the character is played now)', isGm(ua) && isAdmin(ua) && flagOn(ua));
  setRole(adam, 'gm');
  ok('admin: admin -> gm also ends the unlock (GM powers stay)', !isAdmin(ua) && !flagOn(ua) && isGm(ua));
  setRole(adam, 'admin');
  ok('admin: a stale unlock flag gives another character nothing (flag forced on while playing Hysteria)',
    (hello(hyst, ua), pg.q(`update public.profiles set is_admin = true where id = '${ua}'`), !isAdmin(ua) && pg.err(`select public.admin_set_level('${hyst}', 7)`, ua) === 'NOT_ADMIN'));
  pg.q(`update public.profiles set is_admin = false where id = '${ua}'`);

  // the per-character save check: an unlocked admin playing Bia; a save of her sibling Bob is checked and bans the account
  const ub = user('bia_acc'), bia = mk(ub, 'Bia'), bob = mk(ub, 'Bob');
  setRole(bia, 'admin'); hello(bia, ub); unlock(ub, 'roles-code-1');
  save(bob, ub, { potion_hp: 1 });
  ok('admin: an unlocked ADMIN playing Bia saves her NORMAL sibling Bob with an unknown item -> checked, flagged, banned', isAdmin(ub)
    && save(bob, ub, { potion_hp: 1, odd_bob_thing: 1 }) === 'NO_ERROR' && nflags(bob) === 1 && banned(ub));

  // ---- GM: only while playing the GM character
  const ug = user('gaia_acc'), gaia = mk(ug, 'Gaia'), gnome = mk(ug, 'Gnome');
  setRole(gaia, 'gm');
  hello(gaia, ug);
  ok('gm: playing Gaia (gm): ac_is_gm, the anticheat tools; not admin, cannot unlock', isGm(ug) && pg.err('select public.admin_anticheat_bans()', ug) === 'NO_ERROR' && !isAdmin(ug)
    && unlock(ug, 'roles-code-1').error === 'NOT_ALLOWED');
  save(gaia, ug, { potion_hp: 1 });
  ok('gm: Gaia\'s save with an unknown item -> no flag, no ban (a GM is never checked)', save(gaia, ug, { potion_hp: 1, odd_gm_thing: 1 }) === 'NO_ERROR' && nflags(gaia) === 0 && !banned(ug));
  ok('gm: a flag written straight at Gaia (private.ac_flag) -> refused', pg.one(`select private.ac_flag('${ug}', '${gaia}', 'item_unknown', 'medium', '{}', 'save')`) === 'f');
  ok('gm: the first policy\'s kick (ac_enforce) skips Gaia', (pg.q(`select private.ac_enforce('${ug}', '${gaia}')`), !banned(ug)));
  hello(gnome, ug);
  ok('gm: playing her NORMAL sibling Gnome: no GM powers', !isGm(ug) && pg.err('select public.admin_anticheat_bans()', ug) === 'NOT_ADMIN' && pg.err(`select public.admin_anticheat_unban('Bia')`, ug) === 'NOT_ADMIN');
  const before = +pg.one('select coalesce(max(id), 0) from private.ac_notices');
  save(gnome, ug, { potion_hp: 1 });
  ok('gm: Gnome\'s save with an unknown item -> flagged and banned', save(gnome, ug, { potion_hp: 1, odd_gnome_thing: 1 }) === 'NO_ERROR' && nflags(gnome) === 1 && banned(ug));
  // GMs in the world now: Adam's account plays Hysteria (normal), Gaia's account is out (banned), Bia's account is out: none
  ok('gm: the GMs alerted are those whose character played now is gm / admin (none now)', pg.one(`select gms_alerted from private.ac_notices where id > ${before} order by id limit 1`) === '0');
  hello(adam, ua);
  ok('gm: an ADMIN character has the GM tools: /unban lifts the ban', isAdmin(ua) && JSON.parse(pg.one(`select public.admin_anticheat_unban('Gnome')`, ua)).lifted === 1 && !banned(ug));

  // ---- the old list functions, now roles
  ok('wrappers: refused from the API (FORBIDDEN with a player\'s JWT; not granted to authenticated)', pg.err(`select public.admin_allow_add('Hysteria')`, ua) === 'FORBIDDEN'
    && /permission denied/.test(api(`select public.admin_gm_add('Hysteria')`, ua)) && role(hyst) === 'normal');
  ok('wrappers: NO_SUCH_PLAYER for a name that is no one', pg.err(`select public.admin_allow_add('nobody_here')`) === 'NO_SUCH_PLAYER');
  let r = JSON.parse(pg.one(`select public.admin_allow_add('Hysteria', 'Roy')`));
  ok('wrappers: admin_allow_add(character name) -> that character only', r.username === 'admin2671' && JSON.stringify(r.characters) === '["Hysteria"]' && role(hyst) === 'admin' && role(adam) === 'admin');
  ok('wrappers: admin_allow_list lists the admin characters', JSON.stringify(JSON.parse(pg.one('select public.admin_allow_list()')).filter((x) => x.username === 'admin2671').map((x) => x.character)) === '["Adam","Hysteria"]');
  hello(hyst, ua); unlock(ua, 'roles-code-1');
  ok('wrappers: admin_allow_remove(character) -> normal, and the unlock goes with it', isAdmin(ua) && pg.one(`select public.admin_allow_remove('Hysteria')`) === 't' && role(hyst) === 'normal' && !isAdmin(ua) && !flagOn(ua)
    && role(adam) === 'admin' && pg.one(`select public.admin_allow_remove('Hysteria')`) === 'f');
  r = JSON.parse(pg.one(`select public.admin_allow_add('gaia_acc')`));
  ok('wrappers: admin_allow_add(username) -> every character of the account', JSON.stringify(r.characters) === '["Gaia","Gnome"]' && role(gaia) === 'admin' && role(gnome) === 'admin');
  ok('wrappers: admin_allow_remove(username) -> all of them normal', pg.one(`select public.admin_allow_remove('gaia_acc')`) === 't' && role(gaia) === 'normal' && role(gnome) === 'normal');
  r = JSON.parse(pg.one(`select public.admin_gm_add('admin2671', 'helps')`));
  ok('wrappers: admin_gm_add(username) -> its normal characters gm, an admin one stays admin', role(adam) === 'admin' && role(hyst) === 'gm' && JSON.stringify(r.changed) === '["Hysteria"]');
  ok('wrappers: admin_gm_list lists the gm characters', JSON.parse(pg.one('select public.admin_gm_list()')).some((g) => g.names === 'Hysteria' && g.role === 'gm'));
  ok('wrappers: admin_gm_remove -> the gm ones normal (the admin untouched)', pg.one(`select public.admin_gm_remove('admin2671')`) === 't' && role(hyst) === 'normal' && role(adam) === 'admin');
  pg.q(`update private.anticheat_kicks set lifted_at = null where account_id = '${ug}'`);
  ok('wrappers: admin_gm_add(character) lifts a ban in force, as before', (pg.q(`select public.admin_gm_add('Gnome')`), role(gnome) === 'gm' && !banned(ug)));
  ok('wrappers: the old account tables are not written any more', +pg.one('select count(*) from private.gm_accounts') === 0 && +pg.one('select count(*) from private.admin_accounts') === 0);
  ok('wrappers: and no power reads them any more (the top list neither: roles only)', JSON.stringify(pg.q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and (p.prosrc like '%admin_accounts%' or p.prosrc like '%gm_accounts%')`)) === '[]');

  // ---- the top list (the website's hall of fame calls leaderboard_top)
  pg.q(`update public.characters set level = 299 where id = '${adam}'; update public.characters set level = 298 where id = '${gnome}'`);
  const top = () => pg.q('select name from public.leaderboard_top(10)');
  ok('top list: an ADMIN character (Adam) and a GM character (Gnome) are not ranked; Adam\'s normal sibling is', !top().includes('Adam') && !top().includes('Gnome') && top().includes('Hysteria'), top());
  setRole(adam, 'normal'); setRole(gnome, 'normal');
  ok('top list: ... and are again once normal', top()[0] === 'Adam' && top()[1] === 'Gnome', top());
  pg.q(`insert into private.admin_accounts (account_id) values ('${ua}'); insert into private.gm_accounts (account_id) values ('${ug}')`);
  // Roy 19.11 ("the account is not linked to ADMIN, it is only the character itself"; migration
  // 20261223100000_hall_of_fame_roles_only.sql): the old account lists no longer keep anyone off the top list, only the character's role does
  ok('top list: an account on the old admin list or the old GM list is still ranked while its characters are normal (roles only, Roy 19.11)', top()[0] === 'Adam' && top()[1] === 'Gnome' && top().includes('Hysteria') && top().includes('Gaia'), top());
  pg.q(`delete from private.admin_accounts; delete from private.gm_accounts`);
  setRole(adam, 'admin'); setRole(gnome, 'gm');
  ok('top list: still open to anon (the website) and returns rows', pg.one(`set role anon; select count(*) > 0 from public.leaderboard_top(5)`) === 't');

  // ---- the owner's view
  hello(adam, ua);
  const ov = pg.q(`select username || ':' || coalesce(character, '-') || ':' || coalesce(level::text, '-') || ':' || coalesce(role::text, '-') || ':' || playing_now || ':' || admin_unlocked || ':' || (last_entered_world is not null) from private.users_overview`);
  const mine = ov.filter((x) => x.startsWith('admin2671:'));
  // (Roy 19.11: an ADMIN character is admin as soon as it is played, so admin_unlocked is already true here)
  ok('view: one row per character, by account then slot, with level, role, playing now, last entered',
    JSON.stringify(mine) === JSON.stringify(['admin2671:Adam:299:admin:true:true:true', 'admin2671:Hysteria:5:normal:false:false:true']), mine);
  ok('view: an account without characters has one row (no character)', ov.includes('peeker:-:-:-:false:false:false'));
  ok('view: accounts in the order they were made', ov.findIndex((x) => x.startsWith('admin2671:')) < ov.findIndex((x) => x.startsWith('bia_acc:')) && ov.findIndex((x) => x.startsWith('bia_acc:')) < ov.findIndex((x) => x.startsWith('gaia_acc:')));
  ok('view: in schema private, not readable by anon / authenticated', ['anon', 'authenticated'].every((r) => pg.one(`select has_table_privilege('${r}', 'private.users_overview', 'select')`) === 'f')
    && pg.err('set role authenticated; select * from private.users_overview', ua) !== 'NO_ERROR');
  pg.q(`update public.profiles set is_admin = true where id = '${ua}'`);
  ok('view: admin_unlocked shows on the character played now', pg.one(`select admin_unlocked from private.users_overview where character = 'Adam'`) === 't');
  pg.q(`update public.profiles set is_admin = false where id = '${ua}'`);

  // ---- running it again; the one-time move of the old GM list
  const roles = () => pg.one(`select string_agg(name || '=' || role, ',' order by name) from public.characters`);
  const was = roles();
  pg.migrate(MIG); pg.migrate(MIG);
  ok('again: running the file twice more keeps every role and the guard', roles() === was && pg.err(`select 1 from public.characters`, ua) === 'NO_ERROR'
    && api(`update public.characters set role = 'admin' where id = '${hyst}'`, ua) !== 'NO_ERROR' && +pg.one(`select count(*) from pg_trigger where tgname in ('characters_role_guard', 'characters_role_changed', 'rt_active_role_follow')`) === 3);
  pg.q(`insert into private.gm_accounts (account_id) values ('${ub}'); insert into private.admin_accounts (account_id) values ('${ua}');
        alter table public.characters drop column role cascade`);
  pg.migrate(MIG);
  ok('legacy: when the column is first made, the characters of a gm_accounts account become gm; admin_accounts gives no one admin',
    role(bia) === 'gm' && role(bob) === 'gm' && role(adam) === 'normal' && role(hyst) === 'normal' && role(gaia) === 'normal');
  setRole(bia, 'normal'); pg.migrate(MIG);
  ok('legacy: ... only that first time (a later run keeps the owner\'s choice)', role(bia) === 'normal' && role(bob) === 'gm');
}

const { pass, fail } = tally();
console.log(`ROLES: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
