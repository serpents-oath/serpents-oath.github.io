-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: ETC trophies (Roy 19.11, the "monster drops v1" files: "the existing items get the names
-- and the look from the files, and only what is missing is added"). No table, function or rule changes: private.ac_items
-- (the server's list of what may sit in a satchel; a save holding an id it does not list raises an item_unknown alert for
-- the GMs) gets 23 signature trophies it lacked, kind 'trophy' like the other 506:
--   * 18 that the game has dropped since the outer rings round the first towns (07.11, levels 12-22: Parnes Wolf, March
--     Wolf, Highwayman ...) and that were never listed here;
--   * 5 that are new with this round: Mormo's and those of the four monsters of the Isle of No Return, whose drop tables
--     were written but never applied (js/monsterdb.js LATE).
-- The new names and icons of the existing materials and trophies are the game's alone (js/etc.js): the server keeps ids.
-- Runs after every earlier migration; it can be run again. Paste it after 20261224100000_gm_admin_events.sql.
-- =====================================================================================================================

insert into private.ac_items (id, kind) values
  -- ac_etc:begin
  ('sig_isleCyclops','trophy'), ('sig_isleDrowned','trophy'), ('sig_isleEcholing','trophy'), ('sig_isleSquall','trophy'),
  ('sig_mormo','trophy'), ('sig_obAsoposLamia','trophy'), ('sig_obBrauronBoar','trophy'), ('sig_obCrommyonSow','trophy'),
  ('sig_obEleusisHarpy','trophy'), ('sig_obHighwayman','trophy'), ('sig_obHymCentaur','trophy'), ('sig_obHymSatyr','trophy'),
  ('sig_obKerkyonWrestler','trophy'), ('sig_obKithGryphon','trophy'), ('sig_obLaurionCentipede','trophy'), ('sig_obMarchSatyr','trophy'),
  ('sig_obMarchSpider','trophy'), ('sig_obMarchWolf','trophy'), ('sig_obParnesHarpy','trophy'), ('sig_obParnesWere','trophy'),
  ('sig_obParnesWolf','trophy'), ('sig_obPholosCentaur','trophy'), ('sig_obStrayBird','trophy')
  -- ac_etc:end
on conflict (id) do update set kind = excluded.kind;
