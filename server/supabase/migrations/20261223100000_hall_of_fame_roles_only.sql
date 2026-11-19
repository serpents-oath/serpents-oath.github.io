-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the hall of fame ranks by the character's role only (Roy 19.11: "the account is not
-- linked to ADMIN, it is only the character itself"). 20261113120000_character_roles.sql's leaderboard_top also left out
-- every character of an account on the old lists (private.admin_accounts, private.gm_accounts), so the owner's normal
-- characters were never ranked. Now only a GM or ADMIN character is left out. It can be run again.
-- =====================================================================================================================
create or replace function public.leaderboard_top(p_limit int default 5)
returns table (name text, level int, weapon text, portrait_png_base64 text, reached_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.name, x.best, c.appearance ->> 'weapon', c.portrait_png, c.level_reached_at
  from public.characters c join public.profiles p on p.id = c.account_id
  cross join lateral (select greatest(c.level, coalesce((select max((v ->> 'level')::int) from jsonb_each(c.jobs) e(k, v)), 0)) as best) x
  where c.role = 'normal'  -- (a GM or ADMIN character is never ranked; the account's other characters are)
  order by x.best desc, c.exp desc, c.level_reached_at asc, c.created_at asc
  limit greatest(1, least(10, coalesce(p_limit, 5)))
$$;
revoke all on function public.leaderboard_top(int) from public, anon, authenticated;
grant execute on function public.leaderboard_top(int) to anon, authenticated, service_role;
