-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: potions178 (Roy 15.11: "most potions restore HP / mana by a NUMBER ... percentage potions
-- can be sold too, 30%, 25%, 50%, 100%, and even potions that give both mana and health"). The game (js/potions.js LINES, the
-- items in js/weapons.js ITEMS) adds 23 draughts: potion_hp1 / potion_mp1 (the ladder's first size), potion_both1 ..
-- potion_both10 (health and mana by number), potion_hpp25 / 30 / 50 / 100, potion_mpp25 / 30 / 50 / 100 (by percentage) and
-- potion_bothp30 / 50 / 100 (both, by percentage).
--   * private.ac_items gets the 23 ids, kind 'potion' like the other twenty (the anticheat flags item_unknown for an id it does
--     not list; the trade and the bank take any listed id). Nothing else on the server names a potion: a draught is an ordinary
--     stack, its price is the game's (the purse is reported as ever), so no limit is loosened.
--   * public.potion_ids() (authenticated): the draught ids the server knows. The game asks it once the shops are installed; until
--     it answers with the new ids, every online shop sells only the old twenty, as before this migration (js/online/jobshops.js).
-- Runs after every earlier migration; it can be run again. Paste it after 20261215100000_pq172_rootbound_hp.sql.
-- =====================================================================================================================

insert into private.ac_items (id, kind) values
  -- ac_potions178:begin
  ('potion_both1','potion'), ('potion_both10','potion'), ('potion_both2','potion'), ('potion_both3','potion'),
  ('potion_both4','potion'), ('potion_both5','potion'), ('potion_both6','potion'), ('potion_both7','potion'),
  ('potion_both8','potion'), ('potion_both9','potion'), ('potion_bothp100','potion'), ('potion_bothp30','potion'),
  ('potion_bothp50','potion'), ('potion_hp1','potion'), ('potion_hpp100','potion'), ('potion_hpp25','potion'),
  ('potion_hpp30','potion'), ('potion_hpp50','potion'), ('potion_mp1','potion'), ('potion_mpp100','potion'),
  ('potion_mpp25','potion'), ('potion_mpp30','potion'), ('potion_mpp50','potion')
  -- ac_potions178:end
on conflict (id) do update set kind = excluded.kind;

-- the draught ids the server knows (kind 'potion' of private.ac_items, the EXP potion among them)
create or replace function public.potion_ids() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id order by id), '{}'::text[]) from private.ac_items where kind = 'potion' $$;
revoke all on function public.potion_ids() from public, anon, authenticated;
grant execute on function public.potion_ids() to authenticated;
