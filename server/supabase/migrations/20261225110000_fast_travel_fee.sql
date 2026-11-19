-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: fast travel's fee (Roy 19.11: "make teleporting to a city cost 700 money").
-- A waystone's fast travel (js/main.js fastTravel) costs 700 drachmas. Online the purse is the server's (characters.drachma),
-- so the server takes the fee:
--   private.fast_travel_fee()            the price, 700 (the game's FAST_TRAVEL_FEE in js/main.js shows the same number)
--   public.fast_travel_pay(p_char)       the signed-in player's own character: takes the fee from its purse or refuses.
--     Answers { cost, drachma }. The purse is the server's, so no rev is needed (as bank_take_drachma): the page calls
--     report_progress next and its answer brings the hero's purse in line (js/online/travelfee.js).
--     Errors: NOT_SIGNED_IN, NOT_FOUND (not this account's character), CHARACTER_IN_COMPANION, NOT_ENOUGH_DRACHMA (nothing changes).
--   Where she stands is the game's (the world save), as it always was; the server checks what it can: who, the price, the purse.
-- Re-runnable: create or replace. Paste it after 20261224100000_gm_admin_events.sql.
-- =====================================================================================================================
create or replace function private.fast_travel_fee() returns bigint
language sql immutable set search_path = ''
as $$ select 700::bigint $$;
revoke all on function private.fast_travel_fee() from public, anon, authenticated;

create or replace function public.fast_travel_pay(p_char uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := auth.uid(); c public.characters%rowtype; cost bigint := private.fast_travel_fee();
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  select * into c from public.characters where id = p_char and account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if private.in_companion(c.id) then raise exception 'CHARACTER_IN_COMPANION' using errcode = 'P0001'; end if;
  if coalesce(c.drachma, 0) < cost then raise exception 'NOT_ENOUGH_DRACHMA' using errcode = 'P0001'; end if;
  update public.characters set drachma = drachma - cost, updated_at = now() where id = c.id;
  return jsonb_build_object('cost', cost, 'drachma', c.drachma - cost);
end $$;
revoke all on function public.fast_travel_pay(uuid) from public, anon;
grant execute on function public.fast_travel_pay(uuid) to authenticated;
