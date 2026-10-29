-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the EXP potion (Roy 29.10: "drinking it gives double EXP for half an hour"; the game:
-- js/exppotion.js, the item weapons.js ITEMS.exp_potion). Runs after every earlier migration; it can be run again.
--
-- Why the server needs to know: report_progress (20261030120000_phase_e_progress.sql, 20261101120000_jobs_core.sql) takes
-- EXP through a bucket per character: it refills at RATE(L) = 5 x killExp(L + 20) a second and holds at most
-- CAP(L) = 4.5 x need(L + 20) (20261031140000_online_quest_exp_x15.sql), and a report whose gain is over what the bucket
-- holds is REFUSED (PROGRESS_TOO_FAST). With the potion's x2:
--   * kills: honest play is 20-60 times under RATE, so 10-30 times under it with x2: they fit as they are
--   * a quest's lump: one quest at its richest (2.1 x need(L)) becomes 4.2 x need(L), still under CAP; two of the richest
--     handed in together (8.4 x need(L)) no longer fit at most levels (CAP / need(L) is 4.5 to 8.2) and that report would be
--     refused again and again. So while a potion runs, the bucket's CAP and RATE are doubled too.
-- The server does not take the game's word for a potion blindly: the inventory lives in the game's world save, so the
-- server cannot see the drink itself; what it bounds is how much doubled time a character can ever claim:
--   * public.exp_potion_boost(p_id, p_seconds): "a potion runs on this character, p_seconds of it left" (the game calls it
--     on each drink and each time she enters the world with one running). The window is the server's own clock:
--     until = now + p_seconds, never more than 2 hours ahead (four potions, js/exppotion.js EXPP.max).
--   * at most 4 hours of doubled time per character in any 24 hours (p_budget below): seconds beyond that are not granted
--     (the answer says how many were). A forged client so gets at most 4 doubled hours a day, the bucket's own bound still
--     holding every second of them; an honest player drinking a potion every 30 minutes all day long would be held to the
--     same 4 hours, which is more than a quest reward will ever hand out.
--   * a GM (admin unlocked) is not held to the bucket at all (report_progress), so this changes nothing for them.
-- How: private.progress_rate and private.progress_cap (called only by report_progress, with the reporting player's level)
-- read the calling account's window (auth.uid(): one character of an account plays at a time) and double while it runs,
-- and for EXPP.grace seconds after it ends (a report a few seconds late still carries EXP earned inside the window).
-- Only these two functions are replaced (same names, arguments and results; now STABLE, as they read a table); one table
-- and one function are added. Nothing is removed.
-- Paste it after 20261105120000_trade.sql.
-- =====================================================================================================================

create table if not exists private.exp_boost (
  character_id uuid primary key references public.characters (id) on delete cascade,
  account_id   uuid not null,
  until        timestamptz not null default now(),          -- the doubled window ends here (server clock)
  day_start    timestamptz not null default now(),          -- the 24-hour budget's window began here
  granted      int not null default 0 check (granted >= 0)  -- doubled seconds granted since day_start
);
create index if not exists exp_boost_account on private.exp_boost (account_id, until);
alter table private.exp_boost enable row level security;
revoke all on private.exp_boost from public, anon, authenticated;

-- true while the calling account has a doubled window (or ended less than 2 minutes ago)
create or replace function private.exp_boosted() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.exp_boost b where b.account_id = auth.uid() and b.until > now() - interval '2 minutes') $$;
revoke all on function private.exp_boosted() from public, anon, authenticated;

create or replace function private.progress_rate(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 5 * (10 + 6 * least(300, greatest(1, coalesce(p_level, 1)) + 20))::numeric
              * (case when private.exp_boosted() then 2 else 1 end) $$;
create or replace function private.progress_cap(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 4.5 * need::numeric * (case when private.exp_boosted() then 2 else 1 end)
       from private.exp_curve where level = least(299, greatest(1, coalesce(p_level, 1)) + 20) $$;
revoke all on function private.progress_rate(int), private.progress_cap(int) from public, anon, authenticated;

-- "a potion runs on this character, p_seconds of it left". Returns {until, left, granted, budget_left}.
-- Errors: NOT_SIGNED_IN, NOT_FOUND (no such character, or another player's), SECONDS_INVALID.
create or replace function public.exp_potion_boost(p_id uuid, p_seconds int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); now_ timestamptz := now(); b record;
  p_max int := 7200;       -- 2 hours waiting at most (js/exppotion.js EXPP.max)
  p_budget int := 14400;   -- doubled seconds a character may claim in 24 hours (js/exppotion.js EXPP.serverDay)
  want int; cur_left int; add int; allow int; ds timestamptz; gr int; new_until timestamptz;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_seconds is null or p_seconds < 0 or p_seconds > 1000000 then raise exception 'SECONDS_INVALID' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.characters c where c.id = p_id and c.account_id = uid) then
    raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  want := least(p_seconds, p_max);
  select * into b from private.exp_boost where character_id = p_id for update;
  if b is null then ds := now_; gr := 0; cur_left := 0;
  else
    ds := b.day_start; gr := b.granted;
    if now_ - ds > interval '24 hours' then ds := now_; gr := 0; end if;
    cur_left := greatest(0, ceil(extract(epoch from (b.until - now_))))::int;
  end if;
  add := greatest(0, want - cur_left);          -- only what reaches past the window already running costs budget
  allow := least(add, greatest(0, p_budget - gr));
  new_until := now_ + make_interval(secs => cur_left + allow);
  insert into private.exp_boost (character_id, account_id, until, day_start, granted)
    values (p_id, uid, new_until, ds, gr + allow)
    on conflict (character_id) do update set account_id = excluded.account_id, until = excluded.until,
      day_start = excluded.day_start, granted = excluded.granted;
  return jsonb_build_object('until', new_until, 'left', cur_left + allow, 'granted', allow, 'budget_left', greatest(0, p_budget - gr - allow));
end $$;
revoke all on function public.exp_potion_boost(uuid, int) from public, anon, authenticated;
grant execute on function public.exp_potion_boost(uuid, int) to authenticated;
