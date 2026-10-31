-- A small stand-in for the parts of Supabase the migrations use, so they can run on a plain Postgres (tests/jobs_core.mjs).
-- auth.uid() reads the setting test.uid (set it per call: set test.uid = '<uuid>'); auth.users is a bare table whose insert
-- trigger (phase_b) makes the profile; realtime.send / realtime.messages are no-ops for the realtime migrations.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_admin') then create role supabase_admin nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_realtime_admin') then create role supabase_realtime_admin nologin; end if;
end $$;
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists realtime;
create extension if not exists pgcrypto with schema extensions;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb, raw_app_meta_data jsonb default '{}'::jsonb, encrypted_password text, created_at timestamptz default now());
alter table auth.users add column if not exists encrypted_password text; -- (Supabase Auth's bcrypt hash; public.login_email checks it)
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$ select 'authenticated' $$;
create or replace function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('sub', auth.uid()) $$;
create table if not exists realtime.messages (id bigserial primary key, topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ select $$;
create or replace function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic', true) $$;
grant usage on schema auth, extensions, realtime to anon, authenticated, service_role;
