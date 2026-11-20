// A plain local Postgres for the jobs tests' server part (no Docker here): every migration in
// server/supabase/migrations/ on a fresh database, after a small stand-in for the parts of Supabase they use
// (tests/sql/supabase_stub.sql: auth.uid() reads the setting test.uid). Needs the Postgres server binaries
// (PG_BIN, default /usr/lib/postgresql/16/bin) and root (the cluster runs as the user PG_USER, default pgt, made if missing).
//   const pg = await startPg({ upTo: '20261031140000' });   // migrations up to and including this prefix (default: all)
//   pg.migrate('20261101120000_jobs_core.sql');             // one more, by file name
//   pg.q(sql, uid)  -> the rows as arrays of strings ('|' separated by psql -At), uid sets auth.uid() for that call
//   pg.err(sql, uid) -> the error code our functions raise (P0001 message), or 'NO_ERROR'
// Every test user has finished their account (20261109160000_account_profile.sql: birth date, gender, the current terms;
// without them the online game refuses the account): a test-only trigger fills those in for each new profile, unless
// startPg({ completeProfiles: false }) or a call runs `set test.incomplete = 'on'` first (tests/account_sql.mjs).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin', USER = process.env.PG_USER || 'pgt';
const PORT = +(process.env.PG_PORT || 9749), HOME = `/home/${USER}`, DATA = `${HOME}/pgd`;

// the test fixture: a new profile without the account's details gets them (an adult, 'other', the current terms), so the
// tests of the game's rules start from players who may play; it waits for the columns (a test may migrate step by step)
export const TEST_COMPLETE_PROFILES = `
create or replace function public.__test_complete_profile() returns trigger language plpgsql as $f$
declare tv text;
begin
  if not (to_jsonb(new) ? 'birth_date') or (to_jsonb(new) ->> 'birth_date') is not null or coalesce(current_setting('test.incomplete', true), '') = 'on' then return new; end if;
  execute 'select private.legal() ->> ''terms_version''' into tv;
  new := jsonb_populate_record(new, jsonb_build_object('birth_date', '2000-01-01', 'gender', 'other', 'terms_version', tv, 'terms_accepted_at', now()));
  return new;
end $f$;
do $d$ begin
  if to_regclass('public.profiles') is not null then
    drop trigger if exists __test_complete_profile on public.profiles;
    create trigger __test_complete_profile before insert on public.profiles for each row execute function public.__test_complete_profile();
  end if;
end $d$;
`;

export const pgAvailable = () => existsSync(`${BIN}/postgres`) && existsSync(`${BIN}/initdb`) && process.getuid?.() === 0;

export async function startPg({ db = 'jobs_test', upTo = null, completeProfiles = true, invites = false, supabaseGrants = false } = {}) {
  const su = (cmd) => execFileSync('su', [USER, '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (spawnSync('id', [USER]).status !== 0) execFileSync('useradd', ['-m', USER]);
  if (!existsSync(`${DATA}/PG_VERSION`)) su(`${BIN}/initdb -D ${DATA} -U postgres -A trust >/dev/null`);
  const up = () => spawnSync('psql', ['-h', HOME, '-p', String(PORT), '-U', 'postgres', '-Atc', 'select 1'], { encoding: 'utf8' }).status === 0;
  if (!up()) { su(`${BIN}/pg_ctl -D ${DATA} -o '-p ${PORT} -k ${HOME}' -l ${HOME}/log start >/dev/null`); for (let i = 0; i < 50 && !up(); i++) await new Promise((r) => setTimeout(r, 200)); }
  const psql = (args, input) => execFileSync('psql', ['-h', HOME, '-p', String(PORT), '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  psql(['-c', `drop database if exists ${db}`]); psql(['-c', `create database ${db}`]);
  const file = (f) => psql(['-d', db, '-f', f]);
  file(path.join(ROOT, 'tests/sql/supabase_stub.sql'));
  // supabaseGrants: what a real Supabase project does to every new object in public (anon and authenticated may run every new
  // function and touch every new table unless a migration revokes it), so a test can see the grants the live project has
  if (supabaseGrants) psql(['-d', db, '-c', `alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role`]);
  const dir = path.join(ROOT, 'server/supabase/migrations');
  const all = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of all) if (!upTo || f.slice(0, upTo.length) <= upTo) file(path.join(dir, f));
  if (completeProfiles) psql(['-d', db], TEST_COMPLETE_PROFILES);
  // registration is closed by invitation codes in production (20261116120000_invite_codes.sql); the game's tests sign up freely
  // (20261230100000_invite_optional.sql switches them off in the migrations: a test that asks for them switches them on)
  psql(['-d', db], `do $$ begin if to_regclass('private.invite_config') is not null then update private.invite_config set required = ${invites ? 'true' : 'false'}; end if; end $$;`);
  const withUid = (sql, uid) => (uid ? `set test.uid = '${uid}';\n` : `set test.uid = '';\n`) + sql;
  return {
    db, files: all,
    migrate: (f) => file(path.join(dir, f)),
    q(sql, uid) { const o = psql(['-d', db, '-At', '-F', '|'], withUid(sql, uid)); return o.split('\n').filter((l) => l !== ''); },
    one(sql, uid) { return this.q(sql, uid)[0]; },
    // every job quest passed in the character's saved world (20261106120000_server_checks.sql: job_advance asks for the quest;
    // the jobs tests that check other rules start past it). Needs that migration applied.
    jobQuestsDone(id) { this.q(`update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{quests}', jsonb_build_object('done', (select coalesce(jsonb_agg(quest_id order by quest_id), '[]'::jsonb) from private.job_quest))) where id = '${id}'`); },
    // an unlocked ADMIN playing this character (20261113120000_character_roles.sql: admin is the character's role, while it is
    // the one played, plus the code typed): role 'admin', the account's character played now, profiles.is_admin. Before that
    // migration only the flag is set. unAdmin(uid, id): the role back to 'normal' (which ends the unlock).
    makeAdmin(uid, id) {
      this.q(`do $m$ begin
        if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'role') then
          update public.characters set role = 'admin' where id = '${id}';
          insert into private.rt_active (account_id, character_id, at) values ('${uid}', '${id}', now())
            on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
        end if;
        update public.profiles set is_admin = true where id = '${uid}';
      end $m$`);
    },
    unAdmin(uid, id) {
      this.q(`do $m$ begin
        if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'characters' and column_name = 'role') then
          update public.characters set role = 'normal' where id = '${id}';
        end if;
        update public.profiles set is_admin = false where id = '${uid}';
      end $m$`);
    },
    err(sql, uid) {
      try { this.q(sql, uid); return 'NO_ERROR'; }
      catch (e) { const m = String(e.stderr || e.message).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : String(e.stderr || e.message).slice(0, 200); }
    },
  };
}
