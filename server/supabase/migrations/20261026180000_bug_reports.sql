-- =====================================================================================================================
-- The Serpent's Oath: "Report a bug" (Roy 26.10: "at the end of each day, a list of everything players wrote, and I
-- decide what to fix"). Both games send here: the campaign (no account: the anon / publishable key alone) and BETA
-- ONLINE (with the player's session when signed in, else anon too). js/online/bugreport.js is the game's side.
--
-- Safe to run again, and written for the live project's connector: only "create ... if not exists", "create or
-- replace", "alter ... add column if not exists", guarded "create policy", grants and revokes.
--
-- Security model:
--   * Anyone may call submit_bug_report(). Nobody may read, change or remove a report through the API: row level
--     security is on, anon and authenticated hold no grant on the table, and a restrictive policy refuses them anyway.
--   * Server-side checks on every field (lengths, the category and mode lists, the context's size).
--   * Rate limits, per hour: 5 per signed-in account; 5 per anonymous "fingerprint"; and a cap for everyone together.
--     The fingerprint is a random id the game makes once and keeps in the browser's localStorage (so-bug-fp). It is NOT
--     proof of anything: a script can send a new one with every report. The global cap is what bounds that case (it
--     can then hold back honest reports for up to an hour, but never lets the table fill).
--   * Roy reads with bug_reports_since(ts) and triages with set_bug_status(id, status): the SQL editor (postgres) or the
--     service_role key only.
-- Daily digest:   select * from public.bug_reports_since(now() - interval '1 day');
-- Triage:         select public.set_bug_status(42, 'will_fix');            -- new | will_fix | wont_fix | done
-- Error codes (P0001, the message is the code): TEXT_LENGTH, CATEGORY_INVALID, MODE_INVALID, FIELD_TOO_LONG,
-- CONTEXT_INVALID, FINGERPRINT_INVALID, RATE_LIMITED; set_bug_status: STATUS_INVALID, NOT_FOUND.
-- =====================================================================================================================

create schema if not exists private;

create table if not exists public.bug_reports (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  text         text not null check (char_length(text) between 10 and 2000),
  category     text check (category in ('gameplay', 'visual', 'performance', 'crash', 'other')),
  mode         text not null check (mode in ('campaign', 'online')),
  build        text check (char_length(build) <= 40),          -- the game's round (js/update.js BUILD_ROUND)
  launcher     text check (char_length(launcher) <= 40),       -- the launcher's version, when started from it
  platform     text check (char_length(platform) <= 200),      -- a short platform / browser line
  lang         text check (char_length(lang) <= 12),
  context      jsonb check (context is null or (jsonb_typeof(context) = 'object' and octet_length(context::text) <= 2000)),
  user_id      uuid,                                            -- the signed-in account (online), else null
  fingerprint  text not null check (char_length(fingerprint) between 16 and 64),
  client_at    timestamptz,                                     -- when the player wrote it (a report sent later from the offline queue)
  status       text not null default 'new' check (status in ('new', 'will_fix', 'wont_fix', 'done')),
  note         text check (char_length(note) <= 2000),         -- Roy's own note when triaging
  triaged_at   timestamptz
);
create index if not exists bug_reports_created on public.bug_reports (created_at);
create index if not exists bug_reports_fp_created on public.bug_reports (fingerprint, created_at);
create index if not exists bug_reports_user_created on public.bug_reports (user_id, created_at) where user_id is not null;
create index if not exists bug_reports_status on public.bug_reports (status, created_at);

alter table public.bug_reports enable row level security;
-- Supabase grants every new public table (and its identity sequence) to anon and authenticated by default: take it back
revoke all on public.bug_reports from public, anon, authenticated;
revoke all on sequence public.bug_reports_id_seq from public, anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bug_reports' and policyname = 'bug_reports_no_api_access') then
    create policy bug_reports_no_api_access on public.bug_reports as restrictive for all to anon, authenticated using (false) with check (false);
  end if;
end $$;

-- the limits (Roy may change them here and run this function's definition again)
create or replace function private.bug_limits() returns jsonb
language sql immutable set search_path = ''
as $$ select '{"window_min": 60, "per_sender": 5, "global": 150}'::jsonb $$;
revoke all on function private.bug_limits() from public, anon, authenticated;

-- Submit one report. Returns {"ok": true, "id": n}. Raises P0001 with a code (above) when a field is wrong or a limit is hit.
create or replace function public.submit_bug_report(
  p_text text,
  p_mode text,
  p_fingerprint text,
  p_category text default null,
  p_build text default null,
  p_launcher text default null,
  p_platform text default null,
  p_lang text default null,
  p_context jsonb default null,
  p_client_at timestamptz default null
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  lim jsonb := private.bug_limits();
  win interval := make_interval(mins => (lim ->> 'window_min')::int);
  body text := btrim(coalesce(p_text, ''), E' \t\r\n');
  cat text := nullif(btrim(coalesce(p_category, '')), '');
  mine int; everyone int; new_id bigint;
begin
  -- the fields
  if char_length(body) < 10 or char_length(body) > 2000 then raise exception 'TEXT_LENGTH' using errcode = 'P0001'; end if;
  if cat is not null and cat not in ('gameplay', 'visual', 'performance', 'crash', 'other') then raise exception 'CATEGORY_INVALID' using errcode = 'P0001'; end if;
  if p_mode is null or p_mode not in ('campaign', 'online') then raise exception 'MODE_INVALID' using errcode = 'P0001'; end if;
  if p_fingerprint is null or p_fingerprint !~ '^[A-Za-z0-9_-]{16,64}$' then raise exception 'FINGERPRINT_INVALID' using errcode = 'P0001'; end if;
  if char_length(coalesce(p_build, '')) > 40 or char_length(coalesce(p_launcher, '')) > 40
     or char_length(coalesce(p_platform, '')) > 200 or char_length(coalesce(p_lang, '')) > 12 then
    raise exception 'FIELD_TOO_LONG' using errcode = 'P0001';
  end if;
  if p_context is not null and (jsonb_typeof(p_context) <> 'object' or octet_length(p_context::text) > 2000) then
    raise exception 'CONTEXT_INVALID' using errcode = 'P0001';
  end if;
  -- one submit at a time, so the check below and the counts hold
  perform pg_advisory_xact_lock(hashtext('serpents-oath:submit_bug_report'));
  -- the same report a second time (the offline queue sent by two pages at once, a page reloaded while it was sending, an
  -- answer lost on the way): the game stamps each report with the moment it was written, so the sender, that moment and
  -- the text name it. It is stored once; the resend gets the same id back and does not count against the limits.
  if p_client_at is not null then
    select b.id into new_id from public.bug_reports b
      where b.fingerprint = p_fingerprint and b.client_at = p_client_at and b.text = body
      order by b.id limit 1;
    if new_id is not null then return jsonb_build_object('ok', true, 'id', new_id); end if;
  end if;
  -- the limits
  if uid is not null then
    select count(*) into mine from public.bug_reports where user_id = uid and created_at > now() - win;
  else
    select count(*) into mine from public.bug_reports where fingerprint = p_fingerprint and user_id is null and created_at > now() - win;
  end if;
  select count(*) into everyone from public.bug_reports where created_at > now() - win;
  if mine >= (lim ->> 'per_sender')::int or everyone >= (lim ->> 'global')::int then
    raise exception 'RATE_LIMITED' using errcode = 'P0001';
  end if;
  insert into public.bug_reports (text, category, mode, build, launcher, platform, lang, context, user_id, fingerprint, client_at)
  values (body, cat, p_mode, nullif(p_build, ''), nullif(p_launcher, ''), nullif(p_platform, ''), nullif(p_lang, ''), p_context, uid, p_fingerprint,
    case when p_client_at between now() - interval '60 days' and now() + interval '1 day' then p_client_at end)
  returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

-- Roy's daily list: every report since a time, oldest first. The SQL editor (postgres) or the service_role key only.
create or replace function public.bug_reports_since(p_since timestamptz) returns setof public.bug_reports
language plpgsql stable security definer set search_path = ''
as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if coalesce(claims ->> 'role', '') in ('anon', 'authenticated') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query select * from public.bug_reports where created_at >= coalesce(p_since, '-infinity'::timestamptz) order by created_at, id;
end $$;

-- Triage: new | will_fix | wont_fix | done, with an optional note (null keeps the note there is). Returns the row.
create or replace function public.set_bug_status(p_id bigint, p_status text, p_note text default null) returns public.bug_reports
language plpgsql volatile security definer set search_path = ''
as $$
declare claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb; r public.bug_reports;
begin
  if coalesce(claims ->> 'role', '') in ('anon', 'authenticated') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('new', 'will_fix', 'wont_fix', 'done') then raise exception 'STATUS_INVALID' using errcode = 'P0001'; end if;
  update public.bug_reports set status = p_status, note = coalesce(p_note, note), triaged_at = now() where id = p_id returning * into r;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  return r;
end $$;

-- who may call what (Postgres lets PUBLIC run new functions; Supabase also grants them to anon and authenticated)
revoke all on function public.submit_bug_report(text, text, text, text, text, text, text, text, jsonb, timestamptz),
  public.bug_reports_since(timestamptz), public.set_bug_status(bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_bug_report(text, text, text, text, text, text, text, text, jsonb, timestamptz) to anon, authenticated, service_role;
grant execute on function public.bug_reports_since(timestamptz), public.set_bug_status(bigint, text, text) to service_role;
