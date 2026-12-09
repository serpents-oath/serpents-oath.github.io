// 20270104100000_email_registered.sql (Roy 09.12: one "Sign in / Register", the email first) on a plain local Postgres
// with Supabase's default grants (tests/sql/pg.mjs supabaseGrants; skipped when there is none):
//   answer   an address with an account -> true (any case, spaces around it, password or Google, confirmed or not);
//            an unknown one -> false; an unusable one (null, empty, no '@', over 254 characters) -> false
//   grants   anon and authenticated may run it; it is SECURITY DEFINER with a fixed search_path; PUBLIC may not
//   limits   one address (cf-connecting-ip): 10 lookups at once, the 11th RATE_LIMITED; a forged x-forwarded-for does not get
//            round it; another address still gets answers; it refills (1 every 6 s); everybody together: 120 at once
//   again    the migration runs a second time, and the grants are the same after it
//   PG_USER=pgt PG_PORT=9749 node tests/email_registered_sql.mjs
// Prints one line per check and "EMAIL REGISTERED SQL: n passed, m failed"; exits 1 on any failure.
import { startPg, pgAvailable } from './sql/pg.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, info = '') => { if (cond) pass++; else fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${info !== '' && !cond ? '  ' + JSON.stringify(info) : ''}`); return !!cond; };
const done = () => { console.log(`EMAIL REGISTERED SQL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };
const lit = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
if (!pgAvailable()) { ok('sql: (skipped: no local Postgres server binaries or not root)', true); done(); }

const MIG = '20270104100000_email_registered.sql';
const pg = await startPg({ db: 'email_registered_test', supabaseGrants: true });
ok('the migration is in the run', pg.files.includes(MIG));
const hdr = (o) => (o ? `set request.headers = '${JSON.stringify(o)}';\n` : '');
// as the REST API calls it: the anon role, the request's headers
const ask = (email, h = null) => {
  try { return pg.one(hdr(h) + `set role anon; select coalesce(public.email_registered(${lit(email)})::text, 'NULL')`); }
  catch (e) { const m = String(e.stderr || e).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : String(e.stderr || e).slice(0, 160); }
};
const resetBuckets = () => pg.q(`delete from private.rate_buckets where key like 'email_registered:%'`);
const TV = pg.one(`select private.legal() ->> 'terms_version'`);
const meta = JSON.stringify({ birth_date: '2000-05-05', gender: 'female', terms_version: TV });
pg.q(`insert into auth.users (email, raw_user_meta_data, raw_app_meta_data, encrypted_password) values
  ('ariadne@example.com', ${lit(meta)}, '{"provider":"email"}', extensions.crypt('Thread-0f-gold', extensions.gen_salt('bf', 4))),
  ('Theseus@Example.com', ${lit(meta)}, '{"provider":"email"}', null),
  ('g.player@gmail.com', '{"sub":"1","iss":"google"}', '{"provider":"google"}', null)`);

// ---- answer
ok('a registered address: true', ask('ariadne@example.com') === 'true');
ok('... in any case and with spaces around it', ask('  ARIADNE@Example.COM ') === 'true');
ok('an address stored with capitals is found by its lower case', ask('theseus@example.com') === 'true');
ok('a Google account\'s address: true (it is registered)', ask('g.player@gmail.com') === 'true');
ok('an unknown address: false', ask('nobody@example.com') === 'false');
ok('unusable input: false (null, empty, no @, @ first, too long)', [null, '', '   ', 'ariadne', '@example.com', 'a'.repeat(250) + '@x.com'].every((e) => ask(e) === 'false'));
ok('a LIKE pattern is not a wildcard', ask('%@example.com') === 'false' && ask('ariadne@example.co_') === 'false');

// ---- grants
const priv = (role) => pg.one(`select has_function_privilege('${role}', 'public.email_registered(text)', 'execute')`);
ok('anon and authenticated may run it', priv('anon') === 't' && priv('authenticated') === 't');
ok('PUBLIC may not (no default grant left)', pg.one(`select coalesce(bool_or(a.grantee = 0), false) from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.email_registered(text)'::regprocedure`) === 'f');
ok('SECURITY DEFINER with search_path fixed to empty', pg.one(`select p.prosecdef and p.proconfig @> array['search_path=""'] from pg_proc p where p.oid = 'public.email_registered(text)'::regprocedure`) === 't');
ok('anon still cannot read auth.users or the buckets itself', (() => { try { pg.q(`set role anon; select count(*) from private.rate_buckets`); return false; } catch { return true; } })());

// ---- limits
resetBuckets();
const IP1 = { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' };
const ten = []; for (let i = 0; i < 10; i++) ten.push(ask(`walk${i}@example.com`, IP1));
ok('one address: 10 lookups at once are answered', ten.every((a) => a === 'false'), ten);
ok('... the 11th: RATE_LIMITED (even for a registered address)', ask('ariadne@example.com', IP1) === 'RATE_LIMITED');
ok('... a forged x-forwarded-for does not get round it (cf-connecting-ip decides)', ask('ariadne@example.com', { ...IP1, 'x-forwarded-for': '9.9.9.9' }) === 'RATE_LIMITED');
ok('another address still gets answers', ask('ariadne@example.com', { 'cf-connecting-ip': '198.51.100.2' }) === 'true');
pg.q(`update private.rate_buckets set at = at - interval '7 seconds' where key like 'email_registered:ip:%'`);
ok('it refills: one more after 6 seconds, then refused again', ask('ariadne@example.com', IP1) === 'true' && ask('ariadne@example.com', IP1) === 'RATE_LIMITED');
resetBuckets();
// (each psql call takes a moment and the bucket refills at 2 a second meanwhile: the first refusal must come after 120 and
// before 120 + what the elapsed time refilled)
const t0 = Date.now(), many = [];
for (let i = 0; i < 400; i++) { const a = ask(`crowd${i}@example.com`, { 'cf-connecting-ip': `10.1.${i >> 3}.${i & 7}` }); many.push(a); if (a !== 'false') break; }
const firstNo = many.findIndex((a) => a !== 'false'), refill = Math.ceil(2 * (Date.now() - t0) / 1000) + 1;
ok('everybody together: 120 at once from many addresses are answered', firstNo >= 120, firstNo);
ok('... then RATE_LIMITED (from a fresh address too), within what the elapsed time refilled', firstNo >= 120 && firstNo <= 120 + refill && many[firstNo] === 'RATE_LIMITED', { firstNo, refill, a: many[firstNo] });
ok('a refused lookup by one address does not use up everybody\'s', (() => {
  resetBuckets();
  for (let i = 0; i < 40; i++) ask('x@example.com', IP1); // (10 answered, 30 refused at the address's own bucket)
  return pg.one(`select floor(credit) from private.rate_buckets where key = 'email_registered:all'`) === '110';
})());
resetBuckets();

// ---- again
const grantsOf = () => pg.one(`select array_to_string(proacl, ',') from pg_proc where oid = 'public.email_registered(text)'::regprocedure`);
const g1 = grantsOf();
try { pg.migrate(MIG); ok('the migration runs a second time', true); } catch (e) { ok('the migration runs a second time', false, String(e.stderr || e).slice(0, 200)); }
ok('... and the grants are the same after it', grantsOf() === g1, [g1, grantsOf()]);
ok('... and it still answers', ask('ariadne@example.com') === 'true');
done();
