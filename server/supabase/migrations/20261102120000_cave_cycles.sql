-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the caves' shared cycle (Roy 28.10: "Caves run on a shared cycle of 15 minutes (world
-- clock), the same for everyone: everyone in the cave during a cycle sees the same monsters, kills are shared and stay dead
-- for the rest of the cycle even for someone entering later").
-- Players in a cave tell each other of its kills on the cave's channel (js/online/authority.js); this keeps the kills of the
-- running cycle for the one who comes in when nobody is inside (js/online/cavecycle.js asks as she nears the mouth and again
-- as she enters). A cycle is the world clock (world_clock(): the server's seconds) cut into 900-second windows; its number
-- is floor(seconds / 900), the browser's caveEpoch (js/caverest.js CYCLE_S). A monster of a cave is its place in that
-- cycle's seeded draw (0..399). Rows of cycles more than two behind are cleared as new ones come in.
--   cave_kills(p_cave, p_cycle) -> int[]          the places down in that cave this cycle (sorted)
--   cave_kills_add(p_cave, p_cycle, p_idx int[])   these are down; the running cycle (or the one either side of it, a clock a
--                                                  little off) only; at most 64 at once; returns how many were new
-- Signed-in players only (the game's role). Nothing here is a reward: a false report only empties a cave for one cycle.
-- Errors: SIGNED_OUT, CAVE_INVALID, CYCLE_INVALID, KILLS_INVALID.
-- The browser's stand-in for a dev start with no account (js/online/cavecycle.js devCaveServer) keeps the same rules.
-- Paste it after 20261101120000_jobs_core.sql. It can be run again.
-- =====================================================================================================================

create table if not exists public.cave_cycle_kills (
  cave_id text not null,
  cycle integer not null,
  idx smallint not null,
  at timestamptz not null default now(),
  primary key (cave_id, cycle, idx)
);
alter table public.cave_cycle_kills enable row level security; -- (no policies: read and written through the functions only)
revoke all on table public.cave_cycle_kills from public, anon, authenticated;

-- the running cycle (900 s windows of the server's clock)
create or replace function private.cave_cycle_now() returns integer
language sql volatile set search_path = ''
as $$ select floor(extract(epoch from clock_timestamp()) / 900)::integer $$;
revoke all on function private.cave_cycle_now() from public, anon, authenticated;

create or replace function private.cave_check(p_cave text) returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_cave is null or length(p_cave) < 1 or length(p_cave) > 64 or p_cave !~ '^[A-Za-z0-9_.:-]+$' then
    raise exception 'CAVE_INVALID' using errcode = 'P0001';
  end if;
end $$;
revoke all on function private.cave_check(text) from public, anon, authenticated;

create or replace function public.cave_kills(p_cave text, p_cycle integer) returns integer[]
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT' using errcode = 'P0001'; end if;
  perform private.cave_check(p_cave);
  if p_cycle is null then raise exception 'CYCLE_INVALID' using errcode = 'P0001'; end if;
  return coalesce((select array_agg(k.idx::integer order by k.idx) from public.cave_cycle_kills k where k.cave_id = p_cave and k.cycle = p_cycle), '{}'::integer[]);
end $$;

create or replace function public.cave_kills_add(p_cave text, p_cycle integer, p_idx integer[]) returns integer
language plpgsql volatile security definer set search_path = ''
as $$
declare c integer := private.cave_cycle_now(); n integer := 0;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT' using errcode = 'P0001'; end if;
  perform private.cave_check(p_cave);
  if p_cycle is null or p_cycle < c - 1 or p_cycle > c + 1 then raise exception 'CYCLE_INVALID' using errcode = 'P0001'; end if;
  if p_idx is null or cardinality(p_idx) < 1 or cardinality(p_idx) > 64 or exists (select 1 from unnest(p_idx) i where i is null or i < 0 or i > 399) then
    raise exception 'KILLS_INVALID' using errcode = 'P0001';
  end if;
  insert into public.cave_cycle_kills (cave_id, cycle, idx)
    select p_cave, p_cycle, i::smallint from (select distinct unnest(p_idx) i) d
    on conflict do nothing;
  get diagnostics n = row_count;
  delete from public.cave_cycle_kills where cycle < c - 2; -- (the cycles that are over: a small table)
  return n;
end $$;

revoke all on function public.cave_kills(text, integer), public.cave_kills_add(text, integer, integer[]) from public, anon, authenticated;
grant execute on function public.cave_kills(text, integer), public.cave_kills_add(text, integer, integer[]) to authenticated;
