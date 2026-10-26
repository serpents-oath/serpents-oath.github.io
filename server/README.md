# BETA ONLINE server (Supabase)

The online mode's only backend is one Supabase project (free tier): Auth for accounts, Postgres for accounts, characters
and saves, and (later phases) Realtime for chat, presence, parties and shared bosses. There is no server code of our own
to deploy: the rules live in Postgres (row level security plus `SECURITY DEFINER` functions), and the game calls them
over Supabase's HTTP APIs. Nothing in this folder ships with the game (keep it out of `release.mjs pack --content`).

| Path | What |
|---|---|
| `supabase/migrations/*.sql` | The schema, in order. Every file can be run again safely. |
| `supabase/setup.sql` | All migrations in one file, for pasting into the dashboard's SQL Editor. Generated: `node server/supabase/make-setup.mjs` (the server test fails if it is stale). |
| `supabase/test/stack.mjs` | A local stand-in for a Supabase project: Supabase's own Postgres image, Supabase Auth (GoTrue), PostgREST, and a small gateway for `/auth/v1` and `/rest/v1`. Docker. |
| `supabase/test/db.test.mjs` | Server tests: names, accounts, sessions, RLS, admin unlock, password reset, characters, leaderboard, pacing config, re-running the setup. |
| `../tests/online_b.mjs` | The game's online home against the same stack, in headless Chromium. |
| `../js/online/` | The game side: `config.js` (URL and public key), `client.js` (plain fetch), `names.js`, `messages.js`, `guard.js`, `pacing.js`. |

## Tests

    node server/supabase/test/db.test.mjs     # about a minute
    node tests/online_b.mjs                    # a few minutes (it also loads the game twice)

Both need docker with `supabase/postgres:17.11.0.007`, `supabase/gotrue:v2.177.0` and `postgrest/postgrest:v12.2.12`,
and `psql`. Ports 54340-54343 (`OB_PORT_BASE` moves them). The two tests use the same ports: run them one after the other.

## Setting up the real project

Roy's steps (Hebrew): `/mnt/project-files/serpents-oath/online/supabase-setup.md`. In short: create the project,
turn off "Confirm email", run `setup.sql` in the SQL Editor, run `select public.admin_set_code('...');` once, and put
the Project URL and the anon / publishable key into `js/online/config.js`. The service_role / secret key and the
database password are never needed by the game and never go into the repo or a chat.

## Things only Roy (or someone with the dashboard) does

- **Reset a password** (there is no reset by email): SQL Editor, `select public.admin_reset_password('username', 'new password at least 8 chars');`.
  It signs that account out everywhere. If Supabase ever refuses this function access to `auth.users`, the fallback is
  the Auth admin API with the service_role key, run from a trusted machine:
  `PUT <url>/auth/v1/admin/users/<user id>` with `{"password": "..."}` (headers `apikey` and `Authorization: Bearer <service_role key>`).
- **Change the admin code**: run `admin_set_code` again. Players who already unlocked keep admin until:
  `update public.profiles set is_admin = false where is_admin;`
- **Delete an account**: Authentication > Users > delete. Its profile and characters go with it (cascade).

## Notes for later phases

- New schema goes into a new migration file, written to be re-runnable (`create ... if not exists`,
  `alter table ... add column if not exists`, `create or replace function`, `drop policy if exists` before `create policy`),
  then `node server/supabase/make-setup.mjs`.
- Every new function: `security definer set search_path = ''`, check `auth.uid()`, then
  `revoke ... from public, anon, authenticated` and grant only where it belongs (Supabase grants new public functions
  to `anon` and `authenticated` by default).
- Admin (GM) functions start with `perform private.require_admin();`.
- Realtime (chat, presence): speaks Phoenix channels over a websocket. Vendor the official `@supabase/supabase-js` UMD
  browser build into `js/vendor/` then (pinned version), or write a small channel client; `client.js` already holds the
  access token it needs.
