-- WEAPONS 200: the 200's arrows bought for drachmas (the coordinator's decision 16.11 on Roy's open call: "sold for coins,
-- server-checked, like potions, at every weaponsmith that sells bows / crossbows and at the archer master's village outfitter; each
-- grade where its level fits, in stacks up to the cap"). The arrows are COUNTED (20261219100000_weapons200_arrows.sql: a world save
-- can only lower hero.w200arrows), so the count can only go up here, on the server, against the character's own purse:
--   public.w200_arrows_buy(p_char, p_base, p_n, p_rev)   the signed-in player's own character; p_base one of the 8 arrow kinds of
--     the 200 (private.w200_items, 20261220100000_weapons200_replace.sql); p_n arrows, cut to what fits under the stack (500);
--     the price is the game's (js/weapons200/rules.js ARROW.price: max(1, round(1 + level / 25)) drachmas an arrow, the kind's
--     own level); the purse is characters.drachma. The world's rev is checked and moved (a world save in between would undo
--     nothing: the client freezes its saves around the call, as the bank does). The arrow item itself (the kind at its own level)
--     goes into hero.gearOwned when she owns none of that kind. Answers { rev, base, n, count, cost, drachma }.
--   Which shop sells which kind is the game's (js/weapons200/sources.js); the server checks what can be checked: who, what, the
--   count, the price, the purse. Errors: NOT_SIGNED_IN, NOT_FOUND, STALE_REV, BAD_ARGS, NOT_ARROWS, FULL, NOT_ENOUGH_DRACHMA.
-- Re-runnable: create or replace. Paste it after 20261220100000_weapons200_replace.sql.
create or replace function private.w200_arrow_price(p_lvl int) returns int
language sql immutable set search_path = ''
as $$ select greatest(1, round(1 + greatest(1, p_lvl) / 25.0))::int $$;
revoke all on function private.w200_arrow_price(int) from public, anon, authenticated;

create or replace function public.w200_arrows_buy(p_char uuid, p_base text, p_n int, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); c public.characters%rowtype; it record; have int; n int; each int; cost bigint; h jsonb; owned jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_base is null or p_base !~ '^sa_wpn_[0-9]{4}$' or p_n is null or p_n < 1 then raise exception 'BAD_ARGS' using errcode = 'P0001'; end if;
  select * into it from private.w200_items where base = p_base;
  if not found or it.cat is distinct from 'arrows' then raise exception 'NOT_ARROWS' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  h := case when jsonb_typeof(c.world -> 'hero') = 'object' then c.world -> 'hero' else '{}'::jsonb end;
  have := case when jsonb_typeof(h #> array['w200arrows', p_base]) = 'number' then greatest(0, least(500, floor((h #>> array['w200arrows', p_base])::numeric)))::int else 0 end;
  n := least(p_n, 500 - have);
  if n < 1 then raise exception 'FULL' using errcode = 'P0001'; end if;
  each := private.w200_arrow_price(it.lvl); cost := n::bigint * each;
  if coalesce(c.drachma, 0) < cost then raise exception 'NOT_ENOUGH_DRACHMA' using errcode = 'P0001'; end if;
  h := jsonb_set(h, '{w200arrows}', (case when jsonb_typeof(h -> 'w200arrows') = 'object' then h -> 'w200arrows' else '{}'::jsonb end) || jsonb_build_object(p_base, have + n));
  owned := case when jsonb_typeof(h -> 'gearOwned') = 'array' then h -> 'gearOwned' else '[]'::jsonb end;
  if not exists (select 1 from jsonb_array_elements_text(owned) x where x = p_base or x like p_base || '@%' or x like p_base || '^%') then
    h := jsonb_set(h, '{gearOwned}', owned || to_jsonb(p_base));
  end if;
  perform set_config('w200.grant', 'on', true); -- (the arrows guard lets the count rise for this one write)
  update public.characters
     set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h),
         drachma = drachma - cost, rev = rev + 1, updated_at = now()
   where id = c.id;
  perform set_config('w200.grant', '', true);
  return jsonb_build_object('rev', c.rev + 1, 'base', p_base, 'n', n, 'count', have + n, 'cost', cost, 'drachma', c.drachma - cost);
end $$;
revoke all on function public.w200_arrows_buy(uuid, text, int, int) from public, anon;
grant execute on function public.w200_arrows_buy(uuid, text, int, int) to authenticated;
