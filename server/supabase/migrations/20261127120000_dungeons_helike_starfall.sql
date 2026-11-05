-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE: PARTY DUNGEONS 4 and 5 (Roy 05.11, party-dungeons-brief.md 5: The Drowned Reliquary of
-- Helike, levels 120-150, and The Starfall Abyss, levels 150-200). The game: js/online/dungeons/deep.js and its files; the
-- numbers: js/online/dungeons/data.js (the boss HP from tools/dungeon_calib.mjs, a reference party of 6: Roy 05.11's party cap;
-- the Abyss's HP is the weak party's ceiling, DESIGN.md 7); this file's test: tests/dungeons_deep_sql.mjs.
-- What it changes: the two dungeons' rows of private.online_config 'dungeons' (list.helike, list.starfall): built, the boss
-- HP, the stages, the reward table the server rolls (dungeon_claim: exp, drachma, the potion and relics, the gear's level and
-- its epic / legendary chance) and the loot table (Roy 05.11's roller shape: etc, potions, gear; read by the roller when it
-- lands, ignored before). Nothing else: the functions and tables are 20261124120000_party_dungeons.sql's, unchanged.
-- It can be run again (each row is written whole). Rollback: set list.helike / list.starfall back to
-- {"n": 4|5, "lv_min": .., "lv_max": .., "built": false}. Paste it after 20261126120000 (dungeons 2 and 3) or anywhere after
-- 20261124120000_party_dungeons.sql.
-- =====================================================================================================================

update private.online_config
   set value = jsonb_set(jsonb_set(value, '{list,helike}', '{"n":4,"lv_min":120,"lv_max":150,"built":true,"hp":1334563500,"stages":7,"reward":{"exp":432000,"drachma":6000,"potion":"potion_hp7","potions":4,"relics":4,"gear_lv":150,"epic":0.03,"legendary":0.002},"loot":{"etc":[["relic",1,2,4],["cm_moonsilver",0.6,2,5],["cm_ichor",0.35,1,3],["serpent_scale",0.5,1,3],["cm_phoenix",0.02,1,1],["treasure_map",0.08,1,1]],"potions":[["potion_hp7",1,2,4],["potion_mp7",0.7,2,3]],"gear":{"lvl":[130,150],"chance":0.35,"rarity":{"common":0.78,"rare":0.19,"epic":0.028,"legendary":0.002}}}}'::jsonb), '{list,starfall}', '{"n":5,"lv_min":150,"lv_max":200,"built":true,"hp":2284871700,"stages":7,"reward":{"exp":723000,"drachma":10000,"potion":"potion_hp8","potions":5,"relics":6,"gear_lv":200,"epic":0.035,"legendary":0.005},"loot":{"etc":[["relic",1,3,6],["cm_ichor",0.6,2,5],["cm_adamant",0.3,1,3],["golden_apple",0.1,1,1],["cm_phoenix",0.03,1,1],["cm_titan_ember",0.02,1,1]],"potions":[["potion_hp8",1,3,5],["potion_mp8",0.8,2,4]],"gear":{"lvl":[160,200],"chance":0.45,"rarity":{"common":0.72,"rare":0.24,"epic":0.035,"legendary":0.005}}}}'::jsonb),
       updated_at = now()
 where key = 'dungeons';
