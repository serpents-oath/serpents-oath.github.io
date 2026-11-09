-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: PARTY DUNGEONS, the boss's hit points by party size (Roy 09.11: "the Rootbound Delve must work
-- end to end, solo included"). The audit (docs/dungeons/rootbound_audit.md) found the boss's HP the same for one player as for six:
-- alone at level 20 the keeper takes about 2 hours of perfect uptime and the server closes an instance after 2 hours. The reasoning,
-- the table for all five dungeons and the calculation: docs/dungeons/boss_hp_scaling.md (tools/dungeon_scale.mjs). The game:
-- js/online/dungeons/rules.js hpFactor (the page's mirror and its stand-in server), data.js hpSolo; this file's tests:
-- tests/dungeons_sql.mjs, dungeons23_sql.mjs, dungeons_deep_sql.mjs.
-- What it changes:
--   * private.online_config 'dungeons': each dungeon's row gains "hp_solo" (the share of the full boss a lone player gets:
--     rootbound .12, kabeiroi .06, anemoi .065, helike .16, starfall .14). Nothing else of the rows is touched (hp, reward, loot).
--   * private.dg_hp_factor(dungeon, n) = hp_solo ^ (1 - (n - 1) / (cap - 1)), n clamped to 1 .. cap (cap 6): 1 -> hp_solo, 6 -> 1.0.
--     A dungeon with no hp_solo gets 1 (the full boss) for every n.
--   * public.dungeon_open: boss_hp = round(hp x factor(n)), n = the roster's size when the instance opens (the log's 'open' row
--     also keeps hp and hp_full). Everything else of the function is as it was (20261124120000).
--   * public.dungeon_hit: the anti-cheat's plausibility rate (and with it the shortest honest kill, min_s) is computed from the
--     dungeon's FULL hp (config), not from this instance's boss_hp, so a lone player may report what a member of a party may.
--     An instance opened before this file has boss_hp = hp: its numbers are exactly as before.
-- Rewards do not depend on the party's size (a solo clear pays in full: it is harder in uptime). Players already inside an open instance
-- keep the boss they have. Nothing is deleted. It can be run again (create or replace, the config keys are set the same way).
-- Rollback: remove "hp_solo" from the config rows (every new instance has its full HP again).
-- Paste it after 20261129130000_start_isle_depart_early.sql.
-- =====================================================================================================================

-- hp_solo per dungeon (only the dungeons that exist in the config)
update private.online_config
   set value = (select jsonb_set(value, '{list}', coalesce(value -> 'list', '{}'::jsonb) || coalesce((
         select jsonb_object_agg(k, (value -> 'list' -> k) || jsonb_build_object('hp_solo', v))
           from (values ('rootbound', 0.12), ('kabeiroi', 0.06), ('anemoi', 0.065), ('helike', 0.16), ('starfall', 0.14)) t(k, v)
          where value -> 'list' -> k is not null), '{}'::jsonb))),
       updated_at = now()
 where key = 'dungeons';

-- the factor (double precision: the page's Math.pow)
create or replace function private.dg_hp_factor(p_dungeon text, p_n int) returns double precision
language plpgsql stable security definer set search_path = ''
as $$
declare s double precision; cap int := greatest(2, private.dg_num('cap', 6)::int); k int := greatest(1, least(coalesce(p_n, 1), greatest(2, private.dg_num('cap', 6)::int)));
begin
  s := (private.dg_cfg() -> 'list' -> p_dungeon ->> 'hp_solo')::double precision;
  if s is null or s <= 0 or s >= 1 then return 1; end if;
  return power(s, 1 - (k - 1)::double precision / (cap - 1));
end $$;
revoke all on function private.dg_hp_factor(text, int) from public, anon, authenticated;

create or replace function public.dungeon_open(p_char uuid, p_dungeon text, p_near uuid[] default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare d jsonb; pid uuid; lead uuid; roster uuid[]; r record; iid uuid; cap int := private.dg_num('cap', 8)::int; n int; hp0 bigint; hp1 bigint;
begin
  perform private.my_char(p_char);
  perform private.dg_sweep();
  d := private.dg_cfg() -> 'list' -> p_dungeon;
  if p_dungeon is null or d is null then raise exception 'DUNGEON_UNKNOWN' using errcode = 'P0001'; end if;
  if not coalesce((d ->> 'built')::boolean, false) then return jsonb_build_object('ok', false, 'code', 'DUNGEON_CLOSED'); end if;
  pid := private.party_of(p_char);
  if pid is not null then
    perform pg_advisory_xact_lock(hashtext('so-dungeon:' || pid::text));
    select p.leader_id into lead from public.parties p where p.id = pid;
    -- already open for this party: the same one (a second click, the second window)
    select i.id into iid from private.dungeon_instances i where i.party_id = pid and i.state in ('open', 'run', 'boss');
    if iid is not null then return private.dg_view(iid) || jsonb_build_object('existing', true); end if;
    if lead is distinct from p_char then return jsonb_build_object('ok', false, 'code', 'NOT_LEADER'); end if;
    select array_agg(m.character_id order by m.joined_at) into roster from public.party_members m where m.party_id = pid and m.left_at is null;
  else
    perform pg_advisory_xact_lock(hashtext('so-dungeon:' || p_char::text));
    select i.id into iid from private.dungeon_instances i where i.party_id is null and i.leader_id = p_char and i.state in ('open', 'run', 'boss');
    if iid is not null then return private.dg_view(iid) || jsonb_build_object('existing', true); end if;
    roster := array[p_char];
  end if;
  n := coalesce(cardinality(roster), 0);
  if n > cap then return jsonb_build_object('ok', false, 'code', 'PARTY_TOO_BIG', 'n', n, 'cap', cap); end if;
  for r in select c.id, c.name, c.level from public.characters c join unnest(roster) with ordinality u(id, k) on u.id = c.id order by u.k loop
    if r.level < (d ->> 'lv_min')::int then return jsonb_build_object('ok', false, 'code', 'MEMBER_LOW', 'who', r.name, 'level', r.level); end if;
    if r.level > (d ->> 'lv_max')::int then return jsonb_build_object('ok', false, 'code', 'MEMBER_HIGH', 'who', r.name, 'level', r.level); end if;
  end loop;
  for r in select c.id, c.name from public.characters c where c.id = any (roster) and c.id <> p_char loop
    if not private.is_online(r.id) then return jsonb_build_object('ok', false, 'code', 'MEMBER_OFFLINE', 'who', r.name); end if;
    if p_near is null or not (r.id = any (p_near)) then return jsonb_build_object('ok', false, 'code', 'MEMBER_AWAY', 'who', r.name); end if;
  end loop;
  for r in select c.name from private.dungeon_members m join private.dungeon_instances i on i.id = m.instance_id join public.characters c on c.id = m.character_id
            where m.character_id = any (roster) and m.left_at is null and i.state in ('open', 'run', 'boss') limit 1 loop
    return jsonb_build_object('ok', false, 'code', 'MEMBER_BUSY', 'who', r.name);
  end loop;
  -- the boss's HP = the dungeon's hp x the factor of the party's size now (20261201120000; a dungeon with no hp_solo keeps its full hp)
  hp0 := (d ->> 'hp')::bigint; hp1 := greatest(1, round(hp0 * private.dg_hp_factor(p_dungeon, n)))::bigint;
  insert into private.dungeon_instances (dungeon, party_id, leader_id, boss_hp) values (p_dungeon, pid, p_char, hp1) returning id into iid;
  insert into private.dungeon_members (instance_id, character_id, level, job)
    select iid, c.id, c.level, c.active_job from public.characters c where c.id = any (roster);
  perform private.dg_log(iid, p_char, 'open', jsonb_build_object('dungeon', p_dungeon, 'n', n, 'hp', hp1, 'hp_full', hp0,
    'levels', (select jsonb_agg(c.level) from public.characters c where c.id = any (roster)),
    'jobs', (select jsonb_agg(c.active_job) from public.characters c where c.id = any (roster))));
  return private.dg_view(iid) || jsonb_build_object('existing', false);
end $$;

create or replace function public.dungeon_hit(p_char uuid, p_inst uuid, p_dmg bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare x record; d jsonb; ref numeric; rate numeric; burst numeric; cr numeric; took bigint; total bigint; n int; min_s numeric; fight_s numeric;
begin
  select * into x from private.dg_member(p_char, p_inst);
  if (x.mem).joined_at is null or (x.mem).left_at is not null then raise exception 'NOT_MEMBER' using errcode = 'P0001'; end if;
  if p_dmg is null or p_dmg < 0 or p_dmg > 100000000 then raise exception 'HIT_INVALID' using errcode = 'P0001'; end if;
  if (x.inst).state <> 'boss' then return private.dg_view(p_inst) || jsonb_build_object('took', 0); end if;
  d := private.dg_cfg() -> 'list' -> (x.inst).dungeon;
  -- the plausibility rate is the FULL boss's (the dungeon's own hp), not this instance's scaled boss_hp (20261201120000)
  ref := coalesce((d ->> 'hp')::numeric, (x.inst).boss_hp) / (private.dg_num('ref_party', 4) * private.dg_num('target_s', 420));
  rate := ref * private.dg_num('cap_mul', 4); burst := rate * private.dg_num('burst_s', 25);
  -- the bucket: it fills at `rate` a second (from the fight's start for her first report), never above `burst`
  cr := least(burst, (x.mem).credit + rate * least(60, greatest(0, extract(epoch from (now() - coalesce((x.mem).credit_at, (x.inst).boss_at, now()))))));
  took := least(p_dmg, floor(cr))::bigint;
  update private.dungeon_members set credit = cr - took, credit_at = now(), dmg = dmg + took, dmg_total = dmg_total + took,
    refused = refused + (p_dmg - took), last_beat = now() where instance_id = p_inst and character_id = p_char;
  if p_dmg - took > burst then
    perform private.ac_flag(auth.uid(), p_char, 'dungeon_dps', 'medium', jsonb_build_object('instance', p_inst, 'reported', p_dmg, 'took', took, 'rate', round(rate), 'via', 'dungeon_hit'), 'auto');
  end if;
  update private.dungeon_instances set dmg = least(boss_hp, dmg + took) where id = p_inst returning dmg into total;
  if total >= (x.inst).boss_hp then
    select count(*) into n from private.dungeon_members where instance_id = p_inst and joined_at is not null;
    min_s := (x.inst).boss_hp / (greatest(1, n) * rate);
    fight_s := extract(epoch from (now() - (x.inst).boss_at));
    if fight_s < min_s then
      -- faster than any party could: held one short of the kill until the clock allows it
      update private.dungeon_instances set dmg = boss_hp - 1 where id = p_inst;
      perform private.dg_log(p_inst, p_char, 'too_fast', jsonb_build_object('s', round(fight_s, 1), 'min_s', round(min_s, 1)));
    else
      update private.dungeon_instances set state = 'done', done_at = now() where id = p_inst;
      update private.dungeon_members set eligible = true
        where instance_id = p_inst and joined_at is not null
          and (left_at is null or left_at > now() - make_interval(secs => private.dg_num('grace_s', 120)))
          and last_beat > now() - make_interval(secs => private.dg_num('grace_s', 120));
      perform private.dg_log(p_inst, null, 'done', jsonb_build_object('s', round(fight_s, 1), 'attempt', (x.inst).attempt, 'wipes', (x.inst).wipes,
        'dmg', (select jsonb_object_agg(m.character_id, jsonb_build_object('dmg', m.dmg, 'total', m.dmg_total, 'refused', m.refused, 'job', m.job, 'level', m.level))
                from private.dungeon_members m where m.instance_id = p_inst)));
    end if;
  end if;
  return private.dg_view(p_inst) || jsonb_build_object('took', took);
end $$;

revoke all on function public.dungeon_open(uuid, text, uuid[]), public.dungeon_hit(uuid, uuid, bigint) from public, anon;
grant execute on function public.dungeon_open(uuid, text, uuid[]), public.dungeon_hit(uuid, uuid, bigint) to authenticated;
