-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: the ten tiers of healing draughts and of nectar (Roy 1.11; the game: js/potions.js, the
-- items in js/weapons.js ITEMS). potion_hp and potion_mp stay tier 1; tiers 2-10 are potion_hp2 .. potion_hp10 and
-- potion_mp2 .. potion_mp10. The anticheat (20261110140000_anticheat.sql) flags item_unknown (medium) for an id in a saved
-- hero.items that private.ac_items does not list, so the 18 new ids are added here, kind 'potion' like the first two. Nothing
-- else on the server names a potion: a draught is an ordinary stack (the item count and rate checks count it as any item,
-- the trade and the bank take any listed id), so no limit is loosened. Runs after every earlier migration; it can be run again.
-- Paste it after 20261117120000_who_jobs.sql.
-- =====================================================================================================================

insert into private.ac_items (id, kind) values
  -- ac_potions:begin
  ('potion_hp10','potion'), ('potion_hp2','potion'), ('potion_hp3','potion'), ('potion_hp4','potion'),
  ('potion_hp5','potion'), ('potion_hp6','potion'), ('potion_hp7','potion'), ('potion_hp8','potion'),
  ('potion_hp9','potion'), ('potion_mp10','potion'), ('potion_mp2','potion'), ('potion_mp3','potion'),
  ('potion_mp4','potion'), ('potion_mp5','potion'), ('potion_mp6','potion'), ('potion_mp7','potion'),
  ('potion_mp8','potion'), ('potion_mp9','potion')
  -- ac_potions:end
on conflict (id) do update set kind = excluded.kind;
