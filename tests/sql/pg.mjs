// A plain local Postgres for the jobs tests' server part (no Docker here): every migration in
// server/supabase/migrations/ on a fresh database, after a small stand-in for the parts of Supabase they use
// (tests/sql/supabase_stub.sql: auth.uid() reads the setting test.uid). Needs the Postgres server binaries
// (PG_BIN, default /usr/lib/postgresql/16/bin) and root (the cluster runs as the user PG_USER, default pgt, made if missing).
//   const pg = await startPg({ upTo: '20261031140000' });   // migrations up to and including this prefix (default: all)
//   pg.migrate('20261101120000_jobs_core.sql');             // one more, by file name
//   pg.q(sql, uid)  -> the rows as arrays of strings ('|' separated by psql -At), uid sets auth.uid() for that call
//   pg.err(sql, uid) -> the error code our functions raise (P0001 message), or 'NO_ERROR'
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin', USER = process.env.PG_USER || 'pgt';
const PORT = +(process.env.PG_PORT || 9749), HOME = `/home/${USER}`, DATA = `${HOME}/pgd`;

export const pgAvailable = () => existsSync(`${BIN}/postgres`) && existsSync(`${BIN}/initdb`) && process.getuid?.() === 0;

export async function startPg({ db = 'jobs_test', upTo = null } = {}) {
  const su = (cmd) => execFileSync('su', [USER, '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (spawnSync('id', [USER]).status !== 0) execFileSync('useradd', ['-m', USER]);
  if (!existsSync(`${DATA}/PG_VERSION`)) su(`${BIN}/initdb -D ${DATA} -U postgres -A trust >/dev/null`);
  const up = () => spawnSync('psql', ['-h', HOME, '-p', String(PORT), '-U', 'postgres', '-Atc', 'select 1'], { encoding: 'utf8' }).status === 0;
  if (!up()) { su(`${BIN}/pg_ctl -D ${DATA} -o '-p ${PORT} -k ${HOME}' -l ${HOME}/log start >/dev/null`); for (let i = 0; i < 50 && !up(); i++) await new Promise((r) => setTimeout(r, 200)); }
  const psql = (args, input) => execFileSync('psql', ['-h', HOME, '-p', String(PORT), '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...args], { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] });
  psql(['-c', `drop database if exists ${db}`]); psql(['-c', `create database ${db}`]);
  const file = (f) => psql(['-d', db, '-f', f]);
  file(path.join(ROOT, 'tests/sql/supabase_stub.sql'));
  const dir = path.join(ROOT, 'server/supabase/migrations');
  const all = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of all) if (!upTo || f.slice(0, upTo.length) <= upTo) file(path.join(dir, f));
  const withUid = (sql, uid) => (uid ? `set test.uid = '${uid}';\n` : `set test.uid = '';\n`) + sql;
  return {
    db, files: all,
    migrate: (f) => file(path.join(dir, f)),
    q(sql, uid) { const o = psql(['-d', db, '-At', '-F', '|'], withUid(sql, uid)); return o.split('\n').filter((l) => l !== ''); },
    one(sql, uid) { return this.q(sql, uid)[0]; },
    err(sql, uid) {
      try { this.q(sql, uid); return 'NO_ERROR'; }
      catch (e) { const m = String(e.stderr || e.message).match(/ERROR:\s+([A-Z_]+)/); return m ? m[1] : String(e.stderr || e.message).slice(0, 200); }
    },
  };
}
