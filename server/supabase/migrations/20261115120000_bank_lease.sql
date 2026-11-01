-- The Serpent's Oath (Roy 1.11): the ACCOUNT BANK and the character lock for the Companion app.
--   * private.account_bank: one bank per account, exactly 10 slots, shared by all the account's characters. A slot holds one
--     kind of thing: 'i' a stackable item, 'w' a weapon, 'g' a gear piece (the game's) or 'f' a fish (the Companion's).
--     The game moves 'i' / 'w' / 'g' (bank_deposit / bank_withdraw, with private.trade_take / trade_give, the same code a
--     trade uses, under the same row lock and rev); the Companion moves only 'f' (its own tables). Neither can touch the
--     other's things, and nothing is made or lost: a deposit takes from a place and puts in a slot in one transaction.
--   * private.char_lease: while the Companion app holds a character, the game does not let it in (rt_hello refuses with
--     CHARACTER_IN_COMPANION); the Companion refuses a character the game has online (social presence). The lease runs out
--     by itself (a crash never locks a character), and only the Companion writes it (sql/companion.sql in the app's repo).
-- Items the game keeps to itself (quest items, keys, creation outfits, gold) never go in. Paste after 20261114120000_staff.sql.

create table if not exists private.account_bank (
  account_id uuid not null references auth.users (id) on delete cascade,
  slot smallint not null check (slot between 0 and 9),
  kind text not null check (kind in ('i', 'w', 'g', 'f')),
  item_id text not null check (item_id ~ '^[A-Za-z0-9_@.:-]{1,80}$'),
  n int not null check (n > 0),
  primary key (account_id, slot));
alter table private.account_bank enable row level security;
revoke all on private.account_bank from public, anon, authenticated;

create table if not exists private.char_lease (
  character_id uuid primary key references public.characters (id) on delete cascade,
  holder text not null default 'companion' check (holder = 'companion'),
  session text not null, expires_at timestamptz not null);
alter table private.char_lease enable row level security;
revoke all on private.char_lease from public, anon, authenticated;

create or replace function private.bank_cap(p_kind text) returns int language sql immutable set search_path = '' as $$ select case p_kind when 'i' then 9999 else 999 end $$;

-- the bank as the clients show it
create or replace function private.bank_view(p_uid uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slots', 10, 'items', coalesce((select jsonb_agg(jsonb_build_object('slot', slot, 'kind', kind, 'id', item_id, 'n', n) order by slot) from private.account_bank where account_id = p_uid), '[]'::jsonb)) $$;

-- put p_n of a thing in the account's bank (fills its stacks, then free slots); BANK_FULL when it does not all fit
create or replace function private.bank_put(p_uid uuid, p_kind text, p_id text, p_n int) returns void language plpgsql security definer set search_path = '' as $$
declare cap int := private.bank_cap(p_kind); left_n int := p_n; s record; free smallint; put int;
begin
  perform pg_advisory_xact_lock(hashtext('bank:' || p_uid::text));
  for s in select slot, n from private.account_bank where account_id = p_uid and kind = p_kind and item_id = p_id and n < cap order by slot for update loop
    put := least(left_n, cap - s.n); update private.account_bank set n = n + put where account_id = p_uid and slot = s.slot; left_n := left_n - put; exit when left_n = 0;
  end loop;
  while left_n > 0 loop
    select g into free from generate_series(0, 9) g where not exists (select 1 from private.account_bank b where b.account_id = p_uid and b.slot = g) order by g limit 1;
    if free is null then raise exception 'BANK_FULL' using errcode = 'P0001'; end if;
    put := least(left_n, cap); insert into private.account_bank (account_id, slot, kind, item_id, n) values (p_uid, free, p_kind, p_id, put); left_n := left_n - put;
  end loop;
end $$;
create or replace function private.bank_pull(p_uid uuid, p_kind text, p_id text, p_n int) returns void language plpgsql security definer set search_path = '' as $$
declare have int; left_n int := p_n; s record; take int;
begin
  perform pg_advisory_xact_lock(hashtext('bank:' || p_uid::text));
  select coalesce(sum(n), 0) into have from private.account_bank where account_id = p_uid and kind = p_kind and item_id = p_id;
  if have < p_n then raise exception 'NOT_ENOUGH' using errcode = 'P0001'; end if;
  for s in select slot, n from private.account_bank where account_id = p_uid and kind = p_kind and item_id = p_id order by n, slot for update loop
    take := least(left_n, s.n);
    if take = s.n then delete from private.account_bank where account_id = p_uid and slot = s.slot; else update private.account_bank set n = n - take where account_id = p_uid and slot = s.slot; end if;
    left_n := left_n - take; exit when left_n = 0;
  end loop;
end $$;
-- is the Companion holding this character right now?
create or replace function private.in_companion(p_char uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.char_lease where character_id = p_char and expires_at > now()) $$;
revoke all on function private.bank_cap(text), private.bank_view(uuid), private.bank_put(uuid, text, text, int), private.bank_pull(uuid, text, text, int), private.in_companion(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- the game's doors
create or replace function public.bank_get() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  return private.bank_view(uid);
end $$;

-- p_kind: 'i' | 'w' | 'g'. The character row is locked and its rev checked and raised, as a trade does, so an open game
-- that saves a stale world is told (STALE_REV) instead of overwriting the move. Answer: the new rev and the bank.
create or replace function public.bank_deposit(p_char uuid, p_kind text, p_id text, p_n int, p_rev int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; h jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind not in ('i', 'w', 'g') or p_id is null or p_id !~ '^[A-Za-z0-9_@.:-]{1,80}$' or p_n is null or p_n < 1 or p_n > private.bank_cap(p_kind) then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  if p_id = any (private.trade_untradeable()) or p_id in ('drachma', 'lethe_water', 'val_dress', 'battle_dress') then raise exception 'ITEM_BOUND' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  h := private.trade_take(c.world -> 'hero', jsonb_build_object('i', jsonb_build_array(jsonb_build_array(p_kind, p_id, p_n))));
  if h is null then raise exception 'NOT_ENOUGH' using errcode = 'P0001'; end if;
  perform private.bank_put(uid, p_kind, p_id, p_n);
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h), rev = rev + 1, updated_at = now() where id = c.id;
  return jsonb_build_object('rev', c.rev + 1, 'bank', private.bank_view(uid));
end $$;

create or replace function public.bank_withdraw(p_char uuid, p_kind text, p_id text, p_n int, p_rev int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; h jsonb;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_kind not in ('i', 'w', 'g') or p_id is null or p_id !~ '^[A-Za-z0-9_@.:-]{1,80}$' or p_n is null or p_n < 1 or p_n > private.bank_cap(p_kind) then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if c.rev is distinct from p_rev then raise exception 'STALE_REV' using errcode = 'P0001'; end if;
  perform private.bank_pull(uid, p_kind, p_id, p_n);      -- NOT_ENOUGH when the bank does not have it
  h := private.trade_give(c.world -> 'hero', jsonb_build_object('i', jsonb_build_array(jsonb_build_array(p_kind, p_id, p_n))));
  update public.characters set world = jsonb_set(case when jsonb_typeof(world) = 'object' then world else '{}'::jsonb end, '{hero}', h), rev = rev + 1, updated_at = now() where id = c.id;
  return jsonb_build_object('rev', c.rev + 1, 'bank', private.bank_view(uid));
end $$;
revoke all on function public.bank_get(), public.bank_deposit(uuid, text, text, int, int), public.bank_withdraw(uuid, text, text, int, int) from public, anon;
grant execute on function public.bank_get(), public.bank_deposit(uuid, text, text, int, int), public.bank_withdraw(uuid, text, text, int, int) to authenticated;

-- ---------------------------------------------------------------- the lock: the game does not take a character the Companion holds
-- (rt_hello as the anticheat migration has it, plus the one check)
create or replace function public.rt_hello(p_character uuid, p_key text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if private.ac_kicked_uid(uid) then raise exception 'KICKED' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_character and account_id = uid;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{86,88}$' then raise exception 'KEY_INVALID' using errcode = 'P0001'; end if;
  insert into private.rt_keys (character_id, account_id, pubkey, at) values (c.id, uid, p_key, now())
    on conflict (character_id) do update set account_id = excluded.account_id, pubkey = excluded.pubkey, at = excluded.at;
  insert into private.rt_active (account_id, character_id, at) values (uid, c.id, now())
    on conflict (account_id) do update set character_id = excluded.character_id, at = excluded.at;
  return jsonb_build_object('character_id', c.id, 'name', c.name, 'level', c.level, 'appearance', c.appearance,
    'now', (extract(epoch from now()) * 1000)::bigint);
end $$;
revoke all on function public.rt_hello(uuid, text) from public, anon;
grant execute on function public.rt_hello(uuid, text) to authenticated;
