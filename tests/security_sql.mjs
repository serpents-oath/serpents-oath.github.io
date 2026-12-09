// BETA ONLINE security hardening (Roy 11.11, branch logic92; server/supabase/migrations/20261211130000_security_hardening.sql,
// Documentation/SECURITY_AUDIT.md) on a plain local Postgres with Supabase's default grants (tests/sql/pg.mjs supabaseGrants:
// every new public function is anon's and authenticated's unless a migration revokes it, as on the real project):
//   grants   anon may run exactly the public SECURITY DEFINER functions the signed-out screens need (sign-in, bug reports,
//            leaderboard, legal, the forum's readers); the forum's writers are signed-in only; every function authenticated
//            could run before the migration it still can; setup.sql is up to date; the migration runs twice
//   login    login_email: 30 failed tries from one address (cf-connecting-ip, which a client cannot forge) => RATE_LIMITED for
//            that address only; another address still gets an answer; x-forwarded-for is used only without the others
//   bugs     a signed-out reporter is limited by its address too (made-up fingerprints do not help)
//   grants2  a dungeon's satchel grant (drachmas) is its own character's: another character's purse report cannot take it;
//            a GM's ground drop is still anyone's
//   bucket   the save check: one save of 2,500 new units is not flagged; five such saves in a row at once are (item_rate,
//            via bucket, medium: an alert, never a ban), and nothing else of the save changes
//   cave     cave_kills_add takes at most 200 new kills at once per account (more are passed over without an error)
//   PG_USER=pgl92 PG_PORT=9749 node tests/security_sql.mjs
// Prints one line per check and "SECURITY SQL: n passed, m failed"; exits 1 on any failure.
import { startPg, pgAvailable } from './sql/pg.mjs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? '  ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); return !!cond; };
const done = () => { console.log(`SECURITY SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

try { execFileSync('node', [path.join(ROOT, 'server/supabase/make-setup.mjs'), '--check'], { stdio: 'pipe' }); ok('setup.sql is up to date', true); }
catch { ok('setup.sql is up to date', false, 'run node server/supabase/make-setup.mjs'); }
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const MIG = '20261211130000_security_hardening.sql';
const ANON_OK = ['email_registered', 'forum_filter_words', 'forum_home', 'forum_me', 'forum_ranks', 'forum_topic', 'forum_topics', 'forum_user',
  'leaderboard_top', 'legal_info', 'login_email', 'submit_bug_report', 'username_status'];
const defs = (pg, role) => pg.q(`select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and has_function_privilege('${role}', p.oid, 'execute') order by 1`);

// ---- grants: the database before the migration, then with it
const pre = await startPg({ db: 'security_pre', supabaseGrants: true, upTo: '20261211125959' });
const authBefore = defs(pre, 'authenticated');
const pg = await startPg({ db: 'security_test', supabaseGrants: true });
ok('the migration is in the run', pg.files.includes(MIG));
const anon = defs(pg, 'anon').map((s) => s.replace(/^public\./, '').replace(/\(.*$/, ''));
ok('anon runs exactly the signed-out functions', JSON.stringify([...new Set(anon)].sort()) === JSON.stringify(ANON_OK), anon);
const authAfter = defs(pg, 'authenticated');
const lost = authBefore.filter((s) => !authAfter.includes(s));
ok('authenticated keeps every function it had', lost.length === 0, lost);
for (const f of ['forum_new_topic', 'forum_reply', 'forum_edit', 'forum_delete', 'forum_mod'])
  ok(`${f}: signed-in only`, !anon.includes(f) && authAfter.some((s) => s.replace(/^public\./, '').startsWith(`${f}(`)));
try { pg.migrate(MIG); ok('the migration runs a second time', true); } catch (e) { ok('the migration runs a second time', false, String(e.stderr || e).slice(0, 200)); }
ok('...and the grants are the same after it', JSON.stringify(defs(pg, 'authenticated')) === JSON.stringify(authAfter) && defs(pg, 'anon').length === anon.length);

// ---- login_email: one address's failures
const hdr = (o) => `set request.headers = '${JSON.stringify(o)}';\n`;
const LOOK = '{"body":"f","hair":"f_braids","skin":"skin_2","outfit":"f_white_dress","weapon":"sword"}';
const user = (n) => pg.one(`insert into auth.users (email, raw_user_meta_data, encrypted_password) values ('${n}@x.invalid', '{"username":"${n}"}', extensions.crypt('right-pass', extensions.gen_salt('bf', 4))) returning id`);
const ua = user('secalpha'), ub = user('secbeta');
const tryLogin = (name, pass, h) => { try { return pg.one(hdr(h) + `select coalesce(public.login_email('${name}', '${pass}'), 'NULL')`); } catch (e) { const m = String(e.stderr || e).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : 'ERR'; } };
const IP1 = { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' };
let answers = [];
for (let i = 0; i < 30; i++) answers.push(tryLogin(`nobody${i}`, 'wrong', IP1)); // (3 names would hit the per-name 10 first: 30 names)
ok('30 failed tries from one address are answered (null)', answers.every((a) => a === 'NULL'), [...new Set(answers)]);
ok('the 31st from that address: RATE_LIMITED, even with the right password', tryLogin('secalpha', 'right-pass', IP1) === 'RATE_LIMITED');
ok('a forged x-forwarded-for does not get round it (cf-connecting-ip decides)', tryLogin('secalpha', 'right-pass', { ...IP1, 'x-forwarded-for': '9.9.9.9' }) === 'RATE_LIMITED');
ok('another address still signs in', tryLogin('secalpha', 'right-pass', { 'cf-connecting-ip': '198.51.100.2' }) === 'secalpha@x.invalid');
ok('without cf-connecting-ip the first x-forwarded-for counts (as before)', tryLogin('secbeta', 'right-pass', { 'x-forwarded-for': '192.0.2.5, 10.0.0.1' }) === 'secbeta@x.invalid');

// ---- bug reports without an account: the address counts
const report = (fp, h) => { try { pg.one(hdr(h) + `select public.submit_bug_report('the door in the cave does not open ${fp}', 'campaign', '${fp}')`); return 'ok'; } catch (e) { const m = String(e.stderr || e).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : 'ERR'; } };
const IPB = { 'cf-connecting-ip': '203.0.113.50' };
const rb = []; for (let i = 0; i < 6; i++) rb.push(report(`fingerprint_made_up_${String(i).padStart(4, '0')}`, IPB));
ok('a signed-out address: 5 reports an hour, made-up fingerprints or not', JSON.stringify(rb) === JSON.stringify(['ok', 'ok', 'ok', 'ok', 'ok', 'RATE_LIMITED']), rb);
ok('another address may still report', report('fingerprint_other_addr_0001', { 'cf-connecting-ip': '203.0.113.51' }) === 'ok');

// ---- a satchel grant is its own character's
const A = pg.one(`select (public.create_character('Sekura', '${LOOK}'::jsonb)).id`, ua);
const B = pg.one(`select (public.create_character('Sekbeta', '${LOOK}'::jsonb)).id`, ub);
pg.q(`insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values ('${ua}', '${A}', 'drachma', 400, 400, 'satchel')`);
ok("another character cannot claim A's dungeon drachmas", pg.one(`select private.ac_grant_claim('${B}', 'drachma', 400)`) === '0');
ok('A claims her own', pg.one(`select private.ac_grant_claim('${A}', 'drachma', 400)`) === '400');
pg.q(`insert into private.admin_grants (by_account, character_id, item, count, left_n, "where") values ('${ua}', '${A}', 'potion_hp', 5, 5, 'ground')`);
ok("a GM's ground drop is still anyone's", pg.one(`select private.ac_grant_claim('${B}', 'potion_hp', 5)`) === '5');

// ---- the save check's bucket
const rev = (id) => +pg.one(`select rev from public.characters where id = '${id}'`);
const save = (id, uid, items) => pg.one(`select public.save_character_world('${id}', '${JSON.stringify({ hero: { items } })}'::jsonb, ${rev(id)})`, uid);
const flags = (id, via) => +pg.one(`select count(*) from private.anticheat_flags where character_id = '${id}' and kind = 'item_rate'${via ? ` and detail ->> 'via' = '${via}'` : ''}`);
pg.q(`update public.characters set world = '{"hero":{"items":{}}}'::jsonb where id = '${B}'`);
save(B, ub, { potion_hp: 1 }); // (her first save: the anticheat starts its record)
save(B, ub, { potion_hp: 2501 });
ok('one save of 2,500 new units: no flag', flags(B) === 0);
let n = 2501, quick = 1;
while (flags(B) === 0 && quick < 8) { n += 2500; quick++; save(B, ub, { potion_hp: n }); }
ok('the same again and again at once: item_rate via the bucket on the 5th (the bucket holds burst + rate x window = 12,000)', flags(B, 'bucket') === 1 && quick === 5, { quick });
ok('...medium (an alert), and the save itself kept', pg.one(`select severity from private.anticheat_flags where character_id = '${B}' and kind = 'item_rate'`) === 'medium'
  && pg.one(`select world #>> '{hero,items,potion_hp}' from public.characters where id = '${B}'`) === String(n));
ok('...and not banned', pg.one(`select count(*) from private.anticheat_kicks where account_id = '${ub}'`) === '0');

// ---- cave kills: 200 at once per account
const cyc = pg.one(`select private.cave_cycle_now()`);
let got = 0;
for (let k = 0; k < 4; k++) got += +pg.one(`select public.cave_kills_add('cave_sec', ${cyc}, array(select generate_series(${k * 64}, ${k * 64 + 63})))`, ua);
ok('cave_kills_add: 200 new kills at once, the rest passed over without an error', got === 200, got);
ok('...a kill already on the list costs nothing', pg.one(`select public.cave_kills_add('cave_sec', ${cyc}, array[0, 1])`, ua) === '0');
ok('...another account has its own', pg.one(`select public.cave_kills_add('cave_sec', ${cyc}, array[300, 301])`, ub) === '2');
done();
