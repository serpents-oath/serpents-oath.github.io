// A local stand-in for a hosted Supabase project, for the tests only. It runs the same server programs Supabase runs:
//   * Postgres: the supabase/postgres image (Supabase's own build, with its roles, schemas, grants and extensions)
//   * Auth: the supabase/gotrue image (Supabase Auth), with email confirmation off (as Roy sets it up)
//   * REST: the postgrest/postgrest image (what /rest/v1 is)
// and, in this process, a small gateway in place of Supabase's API gateway: /auth/v1 -> Auth, /rest/v1 -> REST, the
// apikey header checked (a publishable-style key, a legacy anon JWT, the service_role JWT), CORS for any origin.
// Not covered: Realtime, Storage, the dashboard, Supabase's own rate limits and email settings.
//
//   import { startStack } from './stack.mjs'; const s = await startStack(); ... await s.stop();
// Needs docker (images supabase/postgres:17.11.0.007, supabase/gotrue:v2.177.0, postgrest/postgrest:v12.2.12) and psql.
// Ports (env OB_PORT_BASE, default 54340): +0 Postgres, +1 Auth, +2 REST, +3 the gateway. Container names: <OB_TAG>-db, ...
// (env OB_TAG, default ob<base>: parallel branches each keep to their own names).
import { execFileSync, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS = path.join(HERE, '..', 'migrations');
const IMG = { db: 'supabase/postgres:17.11.0.007', auth: 'supabase/gotrue:v2.177.0', rest: 'postgrest/postgrest:v12.2.12' };
const PW = 'obtest-local-only';
const JWT_SECRET = 'local-test-jwt-secret-with-at-least-32-characters';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b64u = (b) => Buffer.from(b).toString('base64url');
export function jwt(payload, secret = JWT_SECRET) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), body = b64u(JSON.stringify(payload));
  return `${head}.${body}.${createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')}`;
}
const now = () => Math.floor(Date.now() / 1000);

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const rm = (name) => spawnSync('docker', ['rm', '-f', name], { stdio: 'ignore' });

export async function startStack({ base = +(process.env.OB_PORT_BASE || 54340), migrations = true, log = () => {}, tag: tag0 = process.env.OB_TAG || null } = {}) {
  const P = { db: base, auth: base + 1, rest: base + 2, gw: base + 3 };
  const tag = tag0 || `ob${base}`, // the containers' name prefix (env OB_TAG: a parallel run keeps its own)
    names = { db: `${tag}-db`, auth: `${tag}-auth`, rest: `${tag}-rest` };
  for (const n of Object.values(names)) rm(n);
  const env = { ...process.env, PGPASSWORD: PW };
  // psql as a role (supabase_admin is the image's superuser; postgres is the role the hosted SQL editor uses)
  const psql = (sql, { user = 'postgres', file = null, vars = {} } = {}) => {
    const args = ['-h', '127.0.0.1', '-p', String(P.db), '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-A', '-t'];
    for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
    if (file) args.push('-f', file); else args.push('-c', sql);
    const r = spawnSync('psql', args, { env, encoding: 'utf8' });
    if (r.status !== 0) { const e = new Error((r.stderr || '').trim() || `psql exit ${r.status}`); e.stderr = r.stderr; throw e; }
    return r.stdout.trim();
  };

  log('postgres: starting');
  docker('run', '-d', '--name', names.db, '--network', 'host', '-e', `POSTGRES_PASSWORD=${PW}`, '-e', `JWT_SECRET=${JWT_SECRET}`, '-e', 'JWT_EXP=3600',
    IMG.db, 'postgres', '-D', '/etc/postgresql', '-p', String(P.db), '-c', 'listen_addresses=127.0.0.1');
  for (let i = 0; ; i++) {
    // the image's init runs a temporary server on the unix socket only; the TCP port answers once the real one is up
    try { if (psql('select 1', { user: 'supabase_admin' }) === '1') break; } catch { /* not yet */ }
    if (i > 120) throw new Error('postgres did not start');
    await sleep(1000);
  }
  // the login roles the API servers use (hosted Supabase sets these itself)
  psql(`alter role authenticator with login password '${PW}'; alter role supabase_auth_admin with login password '${PW}'; alter role postgres with password '${PW}';`, { user: 'supabase_admin' });

  log('auth: starting');
  docker('run', '-d', '--name', names.auth, '--network', 'host',
    '-e', `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${PW}@127.0.0.1:${P.db}/postgres`, '-e', 'GOTRUE_DB_DRIVER=postgres',
    '-e', 'GOTRUE_API_HOST=127.0.0.1', '-e', `PORT=${P.auth}`, '-e', `API_EXTERNAL_URL=http://127.0.0.1:${P.gw}/auth/v1`,
    '-e', 'GOTRUE_SITE_URL=http://localhost', '-e', `GOTRUE_JWT_SECRET=${JWT_SECRET}`, '-e', 'GOTRUE_JWT_EXP=3600',
    '-e', 'GOTRUE_JWT_AUD=authenticated', '-e', 'GOTRUE_JWT_ADMIN_ROLES=service_role', '-e', 'GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated',
    '-e', 'GOTRUE_EXTERNAL_EMAIL_ENABLED=true', '-e', 'GOTRUE_DISABLE_SIGNUP=false',
    '-e', 'GOTRUE_MAILER_AUTOCONFIRM=true', // = "Confirm email" off in the dashboard
    '-e', 'GOTRUE_RATE_LIMIT_TOKEN_REFRESH=100000', '-e', 'GOTRUE_RATE_LIMIT_VERIFY=100000', '-e', 'GOTRUE_RATE_LIMIT_EMAIL_SENT=100000',
    IMG.auth);
  for (let i = 0; ; i++) {
    try { const r = await fetch(`http://127.0.0.1:${P.auth}/health`); if (r.ok) break; } catch { /* not yet */ }
    if (i > 90) throw new Error('auth did not start: ' + spawnSync('docker', ['logs', '--tail', '20', names.auth], { encoding: 'utf8' }).stderr);
    await sleep(1000);
  }

  if (migrations) {
    for (const f of readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql')).sort()) { log('migration ' + f); psql(null, { file: path.join(MIGRATIONS, f) }); }
  }

  log('rest: starting');
  docker('run', '-d', '--name', names.rest, '--network', 'host',
    '-e', `PGRST_DB_URI=postgres://authenticator:${PW}@127.0.0.1:${P.db}/postgres`, '-e', 'PGRST_DB_SCHEMAS=public,graphql_public',
    '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${JWT_SECRET}`, '-e', `PGRST_SERVER_PORT=${P.rest}`, '-e', 'PGRST_SERVER_HOST=127.0.0.1',
    '-e', 'PGRST_DB_USE_LEGACY_GUCS=false', '-e', 'PGRST_DB_CHANNEL_ENABLED=true',
    IMG.rest);
  for (let i = 0; ; i++) {
    try { const r = await fetch(`http://127.0.0.1:${P.rest}/`); if (r.status < 500) break; } catch { /* not yet */ }
    if (i > 240) throw new Error('rest did not start'); // (2 minutes: a busy machine starts it slowly)
    await sleep(500);
  }

  // the keys: a publishable-style key (new projects), the legacy anon JWT and the service_role JWT
  const keys = {
    publishable: 'sb_publishable_localtest_0000000000000000',
    anon: jwt({ role: 'anon', iss: 'supabase-local', iat: now(), exp: now() + 10 * 365 * 86400 }),
    service: jwt({ role: 'service_role', iss: 'supabase-local', iat: now(), exp: now() + 10 * 365 * 86400 }),
  };
  const gw = http.createServer((req, res) => gateway(req, res, P, keys));
  gw.stats = { requests: 0, byPath: {} };
  await new Promise((r) => gw.listen(P.gw, '127.0.0.1', r));
  const url = `http://127.0.0.1:${P.gw}`;
  log('stack up at ' + url);

  return {
    url, keys, ports: P, psql, gw,
    reloadSchema: () => psql(`notify pgrst, 'reload schema'`),
    async stop() { await new Promise((r) => gw.close(r)); gw.closeAllConnections?.(); for (const n of Object.values(names)) rm(n); },
  };
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile, x-supabase-api-version',
  'access-control-expose-headers': 'content-range, x-supabase-api-version',
  'access-control-max-age': '600',
};
function gateway(req, res, P, keys) {
  if (req.method === 'OPTIONS') { res.writeHead(200, CORS); return res.end(); }
  const u = new URL(req.url, 'http://x');
  const route = u.pathname.startsWith('/auth/v1/') ? { port: P.auth, path: u.pathname.slice(8) } : u.pathname.startsWith('/rest/v1/') ? { port: P.rest, path: u.pathname.slice(8) } : null;
  const key = req.headers.apikey;
  const send = (code, obj) => { res.writeHead(code, { ...CORS, 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (!route) return send(404, { message: 'no route' });
  if (![keys.publishable, keys.anon, keys.service].includes(key)) return send(401, { message: 'Invalid API key', hint: 'Double check your Supabase `anon` or `service_role` API key.' });
  const headers = { ...req.headers, host: `127.0.0.1:${route.port}` };
  delete headers.apikey; delete headers.origin;
  if (!headers.authorization) headers.authorization = `Bearer ${key === keys.publishable ? keys.anon : key}`; // the gateway puts the anon role on a publishable key
  if (/^Bearer sb_/.test(headers.authorization || '')) return send(401, { message: 'Invalid JWT: a publishable key is not a JWT' });
  const up = http.request({ host: '127.0.0.1', port: route.port, method: req.method, path: route.path + u.search, headers }, (r) => {
    const h = {};
    for (const [k, v] of Object.entries(r.headers)) if (!k.startsWith('access-control-')) h[k] = v;
    res.writeHead(r.statusCode, { ...h, ...CORS });
    r.pipe(res);
  });
  up.on('error', (e) => send(502, { message: 'upstream: ' + e.message }));
  req.pipe(up);
}

// node stack.mjs: start it and keep it running (for manual tries); Ctrl-C stops it
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await startStack({ log: (m) => console.log('[stack]', m) });
  console.log(JSON.stringify({ url: s.url, publishable: s.keys.publishable }, null, 1));
  process.on('SIGINT', async () => { await s.stop(); process.exit(0); });
}
