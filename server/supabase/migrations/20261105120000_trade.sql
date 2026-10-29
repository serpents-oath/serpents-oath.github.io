-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: trade between two characters (Roy 29.10: "need to add trade between characters, as an
-- option on the right mouse button"). Runs after 20261104130000_jobs_beta.sql. It can be run again (the table is made if
-- missing, the functions are replaced).
--
-- Where things live, and why the trade is done here:
--   * drachmas are the server's (characters.drachma): the trade moves them here, under row locks, never in a browser;
--   * items (hero.items), weapons (hero.weapons) and gear (hero.gearOwned), with their extra copies (hero.spare), live in the
--     character's world save (characters.world), which the browser writes (save_character_world, with the rev it read).
--     The trade takes them out of the giver's saved world and puts them into the taker's, in the same transaction that
--     moves the drachmas, and moves both rows' rev on, so a browser that missed the trade cannot save over it (STALE_REV).
--
-- How a trade goes (js/online/trade.js is the browser's side): the two browsers agree on the two offers over their zone
-- channel (signed messages), then each one CONFIRMS on the server with both offers as it saw them (its own and the other's)
-- and the rev of its last save (it saves first and saves nothing more until the trade ends). The second confirm whose two
-- offers are the same as the first one's, crossed, commits the trade at once:
--   * both characters' rows are locked (in id order, so two trades never wait on each other in a circle);
--   * the first confirmer's row must still have the rev it confirmed with (its browser saved nothing since, e.g. the
--     window closed and the last save went out): else the trade is called off (STALE), nothing moves;
--   * each side must still have, in its SAVED world, every item it gives (and not worn: hero.weapon, hero.gear, the shield
--     put away), and the drachmas on its row: else the trade is called off (ITEMS_MISSING / NO_DRACHMA), nothing moves;
--   * the items move between the two worlds, the drachmas between the two rows, both revs move on by one; the trade is
--     marked done with what each side gave. Asking again (a second confirm, a lost answer) gives the same result and moves
--     nothing more.
--   The other browser learns it from a nudge on its player:<id> channel (and asks trade_state), or by asking.
--
-- Tables: private.trades (id, a, b, a_conf, b_conf, state open|done|cancelled, reason, result, times). Nothing in public.
-- Functions (each names the character it acts for; the account must own it):
--   trade_confirm(p_char, p_trade, p_with, p_mine, p_theirs, p_rev) -> view   (commits when both sides agree)
--   trade_withdraw(p_char, p_trade) -> view    my confirm taken back (an offer changed); a done trade stays done
--   trade_cancel(p_char, p_trade) -> view      the trade is called off (unless it is done already)
--   trade_state(p_char, p_trade) -> view
--   view: {id, state, reason, waiting (my confirm is in, the other's not), gave, got (done: what I gave and got), rev (my row's
--          rev now: the browser saves on from it), drachma (my purse now)}
-- An offer: {"d": drachmas, "i": [[kind, id, n], ...]}, kind i (an item, by count), w (a weapon), g (a piece of gear); at most
-- 12 entries; the server sorts and sums it (the browsers send it the same way). Never traded: drachma (as an item),
-- lethe_water (the server's own count), the creation outfits val_dress / battle_dress (the world load gives the chosen one
-- back: it would be a copy). Quest items are kept out by the browser (the server does not know the item kinds).
-- Errors: NOT_SIGNED_IN, NOT_FOUND, TRADE_INVALID, TRADE_TOO_MANY, TRADE_SELF, TRADE_MISMATCH, STALE_REV, NO_SUCH_PLAYER.
-- tests/trade_sql.mjs runs this file on a plain Postgres and checks it against the browser tests' stand-in
-- (js/online/tradedev.js).
-- Paste it after 20261104130000_jobs_beta.sql.
-- =====================================================================================================================

create table if not exists private.trades (
  id         uuid primary key,
  a          uuid not null references public.characters (id) on delete cascade, -- the first to confirm
  b          uuid not null references public.characters (id) on delete cascade,
  a_conf     jsonb,          -- {mine, theirs, rev, at}
  b_conf     jsonb,
  state      text not null default 'open' check (state in ('open', 'done', 'cancelled')),
  reason     text,
  result     jsonb,          -- done: {a: what a gave, b: what b gave}
  created_at timestamptz not null default now(),
  done_at    timestamptz
);
create index if not exists trades_a on private.trades (a);
create index if not exists trades_b on private.trades (b);
alter table private.trades enable row level security;
revoke all on private.trades from public, anon, authenticated;

-- an offer, checked and put in its one shape: {d, i: [[k, id, n], ...] sorted by k then id, one entry per item}
create or replace function private.trade_norm(o jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare d numeric; e jsonb; arr jsonb;
begin
  if o is null then o := '{}'::jsonb; end if;
  if jsonb_typeof(o) <> 'object' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'd' and jsonb_typeof(o -> 'd') <> 'number' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  d := coalesce((o ->> 'd')::numeric, 0);
  if d < 0 or d > 1000000000000 or d <> floor(d) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if o ? 'i' and jsonb_typeof(o -> 'i') <> 'array' then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if jsonb_array_length(coalesce(o -> 'i', '[]'::jsonb)) > 12 then raise exception 'TRADE_TOO_MANY' using errcode = 'P0001'; end if;
  for e in select value from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) loop
    if jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 3 or jsonb_typeof(e -> 0) <> 'string' or jsonb_typeof(e -> 1) <> 'string'
       or jsonb_typeof(e -> 2) <> 'number' or (e ->> 0) not in ('i', 'w', 'g') or (e ->> 1) !~ '^[A-Za-z0-9_@.:-]{1,80}$'
       or (e ->> 2)::numeric <> floor((e ->> 2)::numeric) or (e ->> 2)::numeric < 1 or (e ->> 2)::numeric > 9999
       or (e ->> 1) in ('drachma', 'lethe_water', 'val_dress', 'battle_dress') then
      raise exception 'TRADE_INVALID' using errcode = 'P0001';
    end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_array(k, id, n) order by k collate "C", id collate "C"), '[]'::jsonb) into arr
    from (select x ->> 0 k, x ->> 1 id, sum((x ->> 2)::int) n from jsonb_array_elements(coalesce(o -> 'i', '[]'::jsonb)) x group by 1, 2) s;
  if exists (select 1 from jsonb_array_elements(arr) x where (x ->> 2)::int > 9999) then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  return jsonb_build_object('d', d::bigint, 'i', arr);
end $$;

-- a list without one value
create or replace function private.trade_without(l jsonb, v text) returns jsonb
language sql immutable set search_path = ''
as $$ select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(l) = 'array' then l else '[]'::jsonb end) x where x <> to_jsonb(v) $$;

-- the hero record (world.hero) without what an offer gives away; null when it does not have it all (or it is worn)
create or replace function private.trade_take(h jsonb, o jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare e jsonb; k text; id text; n int; have numeric; lst text; sp int; worn boolean;
begin
  if h is null or jsonb_typeof(h) <> 'object' then h := '{}'::jsonb; end if;
  if coalesce(jsonb_typeof(h -> 'items'), '') <> 'object' then h := jsonb_set(h, '{items}', '{}'::jsonb); end if;
  if coalesce(jsonb_typeof(h -> 'spare'), '') <> 'object' then h := jsonb_set(h, '{spare}', '{}'::jsonb); end if;
  for e in select value from jsonb_array_elements(o -> 'i') loop
    k := e ->> 0; id := e ->> 1; n := (e ->> 2)::int;
    if k = 'i' then
      have := case when jsonb_typeof(h #> array['items', id]) = 'number' then (h #>> array['items', id])::numeric else 0 end;
      if have < n then return null; end if;
      if have = n then h := h #- array['items', id]; else h := jsonb_set(h, array['items', id], to_jsonb(have - n)); end if;
    else
      lst := case k when 'w' then 'weapons' else 'gearOwned' end;
      if coalesce(jsonb_typeof(h -> lst), '') <> 'array' or not ((h -> lst) ? id) then return null; end if;
      sp := case when jsonb_typeof(h #> array['spare', id]) = 'number' then greatest(0, (h #>> array['spare', id])::int) else 0 end;
      worn := coalesce(h ->> 'weapon', '') = id or coalesce(h ->> 'stowedShield', '') = id
        or exists (select 1 from jsonb_each(case when jsonb_typeof(h -> 'gear') = 'object' then h -> 'gear' else '{}'::jsonb end) g where g.value = to_jsonb(id));
      if 1 + sp - (case when worn then 1 else 0 end) < n then return null; end if;
      if n <= sp then
        h := case when sp - n > 0 then jsonb_set(h, array['spare', id], to_jsonb(sp - n)) else h #- array['spare', id] end;
      else -- every copy goes, the first one too (never worn here: checked above)
        h := h #- array['spare', id];
        h := jsonb_set(h, array[lst], private.trade_without(h -> lst, id));
        if k = 'w' and jsonb_typeof(h -> 'newWeapons') = 'array' then h := jsonb_set(h, '{newWeapons}', private.trade_without(h -> 'newWeapons', id)); end if;
        if k = 'g' and jsonb_typeof(h -> 'newGear') = 'array' then h := jsonb_set(h, '{newGear}', private.trade_without(h -> 'newGear', id)); end if;
      end if;
    end if;
  end loop;
  return h;
end $$;

-- the hero record with what an offer brings (a piece already owned: more copies; a new one: owned, marked new)
create or replace function private.trade_give(h jsonb, o jsonb) returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare e jsonb; k text; id text; n int; have numeric; lst text; nw text; sp int;
begin
  if h is null or jsonb_typeof(h) <> 'object' then h := '{}'::jsonb; end if;
  if coalesce(jsonb_typeof(h -> 'items'), '') <> 'object' then h := jsonb_set(h, '{items}', '{}'::jsonb); end if;
  if coalesce(jsonb_typeof(h -> 'spare'), '') <> 'object' then h := jsonb_set(h, '{spare}', '{}'::jsonb); end if;
  for e in select value from jsonb_array_elements(o -> 'i') loop
    k := e ->> 0; id := e ->> 1; n := (e ->> 2)::int;
    if k = 'i' then
      have := case when jsonb_typeof(h #> array['items', id]) = 'number' then (h #>> array['items', id])::numeric else 0 end;
      h := jsonb_set(h, array['items', id], to_jsonb(have + n));
    else
      lst := case k when 'w' then 'weapons' else 'gearOwned' end; nw := case k when 'w' then 'newWeapons' else 'newGear' end;
      if coalesce(jsonb_typeof(h -> lst), '') <> 'array' then h := jsonb_set(h, array[lst], '[]'::jsonb); end if;
      sp := case when jsonb_typeof(h #> array['spare', id]) = 'number' then greatest(0, (h #>> array['spare', id])::int) else 0 end;
      if (h -> lst) ? id then h := jsonb_set(h, array['spare', id], to_jsonb(sp + n));
      else
        h := jsonb_set(h, array[lst], (h -> lst) || to_jsonb(id));
        if coalesce(jsonb_typeof(h -> nw), '') <> 'array' then h := jsonb_set(h, array[nw], '[]'::jsonb); end if;
        h := jsonb_set(h, array[nw], (h -> nw) || to_jsonb(id));
        if n > 1 then h := jsonb_set(h, array['spare', id], to_jsonb(sp + n - 1)); end if;
      end if;
    end if;
  end loop;
  return h;
end $$;

-- what one character sees of a trade
create or replace function private.trade_view(t private.trades, me uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', t.id, 'state', t.state, 'reason', t.reason,
    'waiting', t.state = 'open' and (case when me = t.a then t.a_conf else t.b_conf end) is not null,
    'gave', case when t.state = 'done' then t.result -> (case when me = t.a then 'a' else 'b' end) end,
    'got', case when t.state = 'done' then t.result -> (case when me = t.a then 'b' else 'a' end) end,
    'rev', c.rev, 'drachma', c.drachma)
  from public.characters c where c.id = me
$$;

-- my character (the signed-in account's), and the trade's row locked (null: no such trade)
create or replace function private.trade_mine(p_char uuid) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_char is null or not exists (select 1 from public.characters where id = p_char and account_id = auth.uid()) then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
end $$;

create or replace function public.trade_confirm(p_char uuid, p_trade uuid, p_with uuid, p_mine jsonb, p_theirs jsonb, p_rev int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare t private.trades; mine jsonb; theirs jsonb; other uuid; oc jsonb; ca public.characters; cb public.characters;
        oa jsonb; ob jsonb; ha jsonb; hb jsonb; why text;
begin
  perform private.trade_mine(p_char);
  if p_trade is null then raise exception 'TRADE_INVALID' using errcode = 'P0001'; end if;
  if p_with is null or p_with = p_char then raise exception 'TRADE_SELF' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.characters where id = p_with) then raise exception 'NO_SUCH_PLAYER' using errcode = 'P0001'; end if;
  mine := private.trade_norm(p_mine); theirs := private.trade_norm(p_theirs);
  delete from private.trades where (state <> 'done' and created_at < now() - interval '1 day') or created_at < now() - interval '90 days';
  insert into private.trades (id, a, b) values (p_trade, p_char, p_with) on conflict (id) do nothing;
  select * into t from private.trades where id = p_trade for update;
  if not ((t.a = p_char and t.b = p_with) or (t.b = p_char and t.a = p_with)) then raise exception 'TRADE_MISMATCH' using errcode = 'P0001'; end if;
  if t.state <> 'open' then return private.trade_view(t, p_char); end if; -- (done: the same answer again, nothing moves twice)
  -- both rows, in id order (the order every trade locks them in)
  if t.a < t.b then
    select * into ca from public.characters where id = t.a for update; select * into cb from public.characters where id = t.b for update;
  else
    select * into cb from public.characters where id = t.b for update; select * into ca from public.characters where id = t.a for update;
  end if;
  if (case when p_char = t.a then ca.rev else cb.rev end) is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  oc := jsonb_build_object('mine', mine, 'theirs', theirs, 'rev', p_rev, 'at', now());
  if p_char = t.a then update private.trades set a_conf = oc where id = t.id returning * into t;
  else update private.trades set b_conf = oc where id = t.id returning * into t; end if;
  other := case when p_char = t.a then t.b else t.a end;
  oc := case when p_char = t.a then t.b_conf else t.a_conf end;
  -- the other side's confirm, still fresh, on the very same two offers (crossed)
  if oc is null or (oc ->> 'at')::timestamptz < now() - interval '2 minutes' or oc -> 'mine' <> theirs or oc -> 'theirs' <> mine then
    perform realtime.send(jsonb_build_object('type', 'trade', 'id', t.id, 'state', 'waiting'), 'trade', 'player:' || other::text, true);
    return private.trade_view(t, p_char);
  end if;
  -- commit: what a gives and what b gives
  oa := case when p_char = t.a then mine else theirs end; ob := case when p_char = t.a then theirs else mine end;
  if ((case when p_char = t.a then t.b_conf else t.a_conf end) ->> 'rev')::int is distinct from (case when p_char = t.a then cb.rev else ca.rev end) then why := 'STALE';
  elsif ca.drachma < (oa ->> 'd')::bigint or cb.drachma < (ob ->> 'd')::bigint then why := 'NO_DRACHMA';
  else
    ha := private.trade_take(ca.world -> 'hero', oa); hb := private.trade_take(cb.world -> 'hero', ob);
    if ha is null or hb is null then why := 'ITEMS_MISSING'; end if;
  end if;
  if why is not null then
    update private.trades set state = 'cancelled', reason = why, done_at = now() where id = t.id returning * into t;
    perform realtime.send(jsonb_build_object('type', 'trade', 'id', t.id, 'state', 'cancelled'), 'trade', 'player:' || other::text, true);
    return private.trade_view(t, p_char);
  end if;
  ha := private.trade_give(ha, ob); hb := private.trade_give(hb, oa);
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', ha),
    drachma = drachma - (oa ->> 'd')::bigint + (ob ->> 'd')::bigint, rev = rev + 1, updated_at = now() where id = t.a;
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', hb),
    drachma = drachma - (ob ->> 'd')::bigint + (oa ->> 'd')::bigint, rev = rev + 1, updated_at = now() where id = t.b;
  update private.trades set state = 'done', result = jsonb_build_object('a', oa, 'b', ob), done_at = now() where id = t.id returning * into t;
  perform realtime.send(jsonb_build_object('type', 'trade', 'id', t.id, 'state', 'done'), 'trade', 'player:' || other::text, true);
  return private.trade_view(t, p_char);
end $$;

create or replace function public.trade_withdraw(p_char uuid, p_trade uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare t private.trades;
begin
  perform private.trade_mine(p_char);
  select * into t from private.trades where id = p_trade and (a = p_char or b = p_char) for update;
  if not found then return jsonb_build_object('id', p_trade, 'state', 'none'); end if;
  if t.state = 'open' then
    if p_char = t.a then update private.trades set a_conf = null where id = t.id returning * into t;
    else update private.trades set b_conf = null where id = t.id returning * into t; end if;
  end if;
  return private.trade_view(t, p_char);
end $$;

create or replace function public.trade_cancel(p_char uuid, p_trade uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare t private.trades;
begin
  perform private.trade_mine(p_char);
  select * into t from private.trades where id = p_trade and (a = p_char or b = p_char) for update;
  if not found then return jsonb_build_object('id', p_trade, 'state', 'none'); end if;
  if t.state = 'open' then
    update private.trades set state = 'cancelled', reason = 'CANCELLED', done_at = now() where id = t.id returning * into t;
    perform realtime.send(jsonb_build_object('type', 'trade', 'id', t.id, 'state', 'cancelled'), 'trade', 'player:' || (case when p_char = t.a then t.b else t.a end)::text, true);
  end if;
  return private.trade_view(t, p_char);
end $$;

create or replace function public.trade_state(p_char uuid, p_trade uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare t private.trades;
begin
  perform private.trade_mine(p_char);
  select * into t from private.trades where id = p_trade and (a = p_char or b = p_char);
  if not found then return jsonb_build_object('id', p_trade, 'state', 'none'); end if;
  return private.trade_view(t, p_char);
end $$;

revoke all on function private.trade_norm(jsonb), private.trade_without(jsonb, text), private.trade_take(jsonb, jsonb), private.trade_give(jsonb, jsonb),
  private.trade_view(private.trades, uuid), private.trade_mine(uuid) from public, anon, authenticated;
revoke all on function public.trade_confirm(uuid, uuid, uuid, jsonb, jsonb, int), public.trade_withdraw(uuid, uuid), public.trade_cancel(uuid, uuid),
  public.trade_state(uuid, uuid) from public, anon, authenticated;
grant execute on function public.trade_confirm(uuid, uuid, uuid, jsonb, jsonb, int), public.trade_withdraw(uuid, uuid), public.trade_cancel(uuid, uuid),
  public.trade_state(uuid, uuid) to authenticated;
