-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: potions v1 (Roy 19.11, the "HP/MP useables 160 v1" package). The existing 43 draughts
-- only change their names and pictures in the game (ids, effects, prices unchanged): nothing for the server. The PROPOSED
-- LADDER (js/potions.js LADDER_V1) is OFF in the game by default; these are its 8 ids, listed ahead of time so that turning
-- its flag on later needs no other SQL:
--   potion_hp11 (+4200 health), potion_hp12 (+5800), potion_mp11 (+3000 mana), potion_mp12 (+4000), potion_mp13 (+5200),
--   potion_mp14 (+7700), potion_hpp75 / potion_mpp75 (75% of health / of mana: a rare boss-cave drop, sold nowhere).
--   * private.ac_items gets them, kind 'potion' like every other draught (the anticheat flags item_unknown for an id it does
--     not list; the trade and the bank take any listed id). While the game's flag is off no client makes them: listing an id
--     grants nothing. public.potion_ids() (20261216100000_potions178.sql) answers them with the others; the game sells or drops
--     them online only when its flag is on AND this list has all eight.
-- Runs after every earlier migration; it can be run again. Paste it after 20261224100000_gm_admin_events.sql.
-- =====================================================================================================================

insert into private.ac_items (id, kind) values
  -- ac_potions_v1:begin
  ('potion_hp11','potion'), ('potion_hp12','potion'), ('potion_hpp75','potion'), ('potion_mp11','potion'),
  ('potion_mp12','potion'), ('potion_mp13','potion'), ('potion_mp14','potion'), ('potion_mpp75','potion')
  -- ac_potions_v1:end
on conflict (id) do update set kind = excluded.kind;
