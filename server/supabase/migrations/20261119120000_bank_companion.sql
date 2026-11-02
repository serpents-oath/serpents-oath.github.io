-- The Serpent's Oath (Roy 2.11): the ACCOUNT BANK and the Companion app, version 2.
-- Roy: "All of this you take to the bank NPC ... In the real game you can go and take it. A player from the app can only
-- deposit, not take anything. 10 slots total in this bank."
--   * The Companion app (its own repo, sql/companion.sql v2) now DEPOSITS ONLY. What it puts in a slot is a real game item
--     (kind 'i': the healing draughts and nectars potion_hp .. potion_hp10 / potion_mp .. potion_mp10, the Ancient Scroll,
--     the Treasure Map, the Ancient Relic), so the game's own bank_withdraw takes it out like anything else.
--   * Drachmas: the app may also deposit coins. They do not take a slot: the account has one coin vault next to the 10 slots
--     (private.account_bank_coins). Only the game takes them out: bank_take_drachma adds them to a character's purse
--     (public.characters.drachma, the server's purse; the page then asks report_progress for it, as after guild_create).
--   * bank_view (what bank_get answers to both clients) now also says how many drachmas wait in the vault: {drachma}.
-- Nothing else changes: the 10 slots, the stacks, the 'f' fish of version 1 (still shown read-only), the character lock.
-- Paste it after 20261118120000_potions.sql. It can be run again.

create table if not exists private.account_bank_coins (
  account_id uuid primary key references auth.users (id) on delete cascade,
  drachma bigint not null default 0 check (drachma >= 0 and drachma <= 1000000000));
alter table private.account_bank_coins enable row level security;
revoke all on private.account_bank_coins from public, anon, authenticated;

-- the bank as the clients show it: the 10 slots and the coin vault
create or replace function private.bank_view(p_uid uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slots', 10,
    'items', coalesce((select jsonb_agg(jsonb_build_object('slot', slot, 'kind', kind, 'id', item_id, 'n', n) order by slot) from private.account_bank where account_id = p_uid), '[]'::jsonb),
    'drachma', coalesce((select drachma from private.account_bank_coins where account_id = p_uid), 0)) $$;

-- put drachmas in the account's vault (the Companion's deposit); VAULT_FULL past a billion
create or replace function private.bank_coins_put(p_uid uuid, p_n bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_n is null or p_n < 1 then raise exception 'BAD_AMOUNT' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('bank:' || p_uid::text));
  if coalesce((select drachma from private.account_bank_coins where account_id = p_uid), 0) + p_n > 1000000000 then raise exception 'VAULT_FULL' using errcode = 'P0001'; end if;
  insert into private.account_bank_coins (account_id, drachma) values (p_uid, p_n)
    on conflict (account_id) do update set drachma = private.account_bank_coins.drachma + excluded.drachma;
end $$;
revoke all on function private.bank_view(uuid), private.bank_coins_put(uuid, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------- the game's door: take drachmas from the vault into a purse
-- The character row is locked; a character the Companion holds is refused (CHARACTER_IN_COMPANION). The purse is the server's
-- (characters.drachma), so no rev is needed: the page calls report_progress next and its answer brings the hero's purse in line.
create or replace function public.bank_take_drachma(p_char uuid, p_n bigint) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.characters; have bigint;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_n is null or p_n < 1 or p_n > 1000000000 then raise exception 'BANK_INVALID' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('bank:' || uid::text));
  select drachma into have from private.account_bank_coins where account_id = uid for update;
  if coalesce(have, 0) < p_n then raise exception 'NOT_ENOUGH' using errcode = 'P0001'; end if;
  update private.account_bank_coins set drachma = drachma - p_n where account_id = uid;
  update public.characters set drachma = drachma + p_n, updated_at = now() where id = c.id;
  return jsonb_build_object('drachma', c.drachma + p_n, 'bank', private.bank_view(uid));
end $$;
revoke all on function public.bank_take_drachma(uuid, bigint) from public, anon;
grant execute on function public.bank_take_drachma(uuid, bigint) to authenticated;
