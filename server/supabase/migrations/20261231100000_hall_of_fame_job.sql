-- Hall of Fame shows each hero's job (Roy 20.11: the site shows name, level and job only).
-- leaderboard_top gains one column at the end, job = the job the character plays now (characters.active_job; null before
-- a job is chosen). Everything else is as in 20261223100000_hall_of_fame_roles_only.sql. A function's return columns
-- cannot change in place, so it is dropped and made again in one transaction. Safe to run more than once.
begin;
drop function if exists public.leaderboard_top(int);
create function public.leaderboard_top(p_limit int default 5)
returns table (name text, level int, weapon text, portrait_png_base64 text, reached_at timestamptz, job text)
language sql stable security definer set search_path = ''
as $$
  select c.name, x.best, c.appearance ->> 'weapon', c.portrait_png, c.level_reached_at, c.active_job
  from public.characters c join public.profiles p on p.id = c.account_id
  cross join lateral (select greatest(c.level, coalesce((select max((v ->> 'level')::int) from jsonb_each(c.jobs) e(k, v)), 0)) as best) x
  where c.role = 'normal'  -- (a GM or ADMIN character is never ranked; the account's other characters are)
  order by x.best desc, c.exp desc, c.level_reached_at asc, c.created_at asc
  limit greatest(1, least(10, coalesce(p_limit, 5)))
$$;
revoke all on function public.leaderboard_top(int) from public, anon, authenticated;
grant execute on function public.leaderboard_top(int) to anon, authenticated, service_role;
commit;
