-- The Serpent's Oath, BETA ONLINE: the second job in rt_who (Roy: the Info window of another player shows both job levels).
-- rt_who (20261027140000_phase_h_realtime.sql) gave name, level, look and key. It now also gives the second job: the one job the
-- character holds that is not the active one and not archived (private.second_job, spec 5.7), with its level from
-- characters.jobs (the server's own copy: the active build's level is the row's `level`, the other job's is jobs.<job>.level).
-- job2 / job2_level are null with no second job. Every existing column and the grants are kept.
drop function if exists public.rt_who(uuid[]);
create function public.rt_who(p_ids uuid[]) returns table (character_id uuid, name text, level int, appearance jsonb, pubkey text, job2 text, job2_level int)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_ids is null or cardinality(p_ids) > 64 then raise exception 'TOO_MANY' using errcode = 'P0001'; end if;
  return query
    select c.id, c.name, c.level, c.appearance, k.pubkey, s.j,
           case when s.j is null then null else greatest(1, least(300, coalesce(nullif(c.jobs #>> array[s.j, 'level'], '')::int, 1))) end
      from public.characters c
      join private.rt_keys k on k.character_id = c.id
      cross join lateral (select case when c.active_job is null then null else private.second_job(c.jobs, c.active_job) end as j) s
     where c.id = any (p_ids) and k.at > now() - interval '1 day';
end $$;
revoke all on function public.rt_who(uuid[]) from public, anon;
grant execute on function public.rt_who(uuid[]) to authenticated;
