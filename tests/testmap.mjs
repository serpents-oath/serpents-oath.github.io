// Roy 20.11 (faster tests): the one map from changed files to the tests worth running. tests/pick.mjs reads it (a git range in,
// the smallest set of tests out, run one browser at a time); the /regression-test skill points here. Add a row when a new system
// gets its tests; a name that is not a file in tests/ makes pick.mjs complain.
//   MAP        [pattern, tests]: pattern is a RegExp on the changed file's path from the repo root; every row that matches counts
//   NODRAW_OK  tests that were run with NODRAW=1 (tests/jobs_testkit.mjs: the 3D draw skipped) and gave the same result as with the
//              draw, so pick.mjs runs them that way (--draw runs them as written). Only tests that never look at the picture.
// pick.mjs adds three rules of its own, so most new work needs no row:
//   a changed tests/x.mjs runs x;  js/.../name.js runs the tests named name, name_* or name<digits>*;
//   a migration runs the *_sql tests whose name is in the migration's file name, plus server_checks and make-setup --check.
export const MAP = [
  // campaign difficulty (Roy 03.12)
  [/^js\/(campdiff|campaign\/cbvariants|campaign\/cboss|save|home|entities|projectiles|boss|isle_foes|ferry)\.js$|^style\.css$/, ['difficulty']],
  // campaign time to kill and levels along the story (Roy 04.12)
  [/^js\/(campttk|monsterdb|campaign\/chapter|campaign\/ch\d\d|campgear\/data|campgear)\.js$|^tools\/campgear_data\.mjs$/, ['camp_ttk2', 'campgear_ttk', 'camp_nolevels']],
  [/^js\/(reqword|campv4|skillrules)\.js$/, ['camp_nolevels']], // Roy 05.12: no levels in the campaign
  [/^js\/camphit\.js$/, ['knockback', 'hitreact', 'feel62_feel', 'multihit', 'atkqueue', 'divine_paths', 'camp_ttk2']], // Roy 06.12: the campaign's hit feedback and combo finisher
  [/^js\/divine\/\w+\.js$/, ['divine_paths', 'divine_vfx', 'camp_ttk2', 'camp_nolevels', 'camp_stamina']], // Roy 05.12: Divine Paths, the campaign's skill system
  // online: jobs
  [/^js\/online\/(jobs[a-z]*|jobt1[a-z]*|jobskills|jobtree[a-z]*|jobarms|jobcast|jobmodels|jobswitch)\.js$/, ['jobs_core', 'jobs_synergy', 'jobs_stats']],
  [/^js\/online\/jobs\/(warrior|lessons_t345_war)/, ['jobs_warrior']],
  [/^js\/online\/jobs\/(archer|lessons_t345_arc)/, ['jobs_archer']],
  [/^js\/online\/jobs\/(mage|lessons_t345_mag)/, ['jobs_mage']],
  [/^js\/online\/jobs\/(rogue|lessons_t345_rog)/, ['jobs_rogue']],
  [/^js\/online\/jobs\/mobility/, ['jobs_mobility']],
  [/^js\/online\/jobs\/masterboss/, ['masterboss']],
  [/^js\/online\/(jobplaces|master[a-z]*)\.js$/, ['jobs_places', 'master_houses', 'master_why', 'mastervil_live']],
  [/^js\/online\/jobtour\.js$/, ['jobs_tour']],
  // online: trade, bank, social, craft, bestiary
  [/^js\/online\/trade(dev)?\.(js|css)$/, ['online_trade', 'online_trade2', 'trade_sql']],
  [/^js\/online\/(trade|tradepv)\.(js|css)$|^js\/preview\.js$/, ['trade_partner']], // tradeprev: the other trader's figure beside the trade window
  [/^js\/online\/bank\.js$/, ['online_bank', 'bank_invite_sql']],
  [/^js\/online\/social\//, ['online_social', 'partymap', 'partyframe_snap']],
  [/^js\/online\/craft\//, ['online_craft']],
  [/^js\/online\/bestiary\.js$|^js\/bestiary\.js$/, ['online_bestiary']],
  [/^js\/online\/chat\.js$|^js\/online\/profanity\.js$/, ['chat_channels', 'chat_filter', 'chat_group_sql']],
  // online: the shared world
  [/^js\/online\/(realtime|layer|authority|mobs|mobspots|remotefx)\.js$/, ['online_sync', 'online_authority', 'online_mobs', 'remote_vfx', 'online_rate']],
  [/^js\/online\/(progress|pacing|balance|stats|statswin)\.js$/, ['online_progress', 'online_balance', 'online_stats']],
  [/^js\/online\/(creator|appearance|hairstyles|selectposes|avatars)\.js$/, ['creator_looks', 'creator_preview', 'select_v2', 'select_poses', 'online_looks']],
  [/^js\/online\/tutorial\.js$/, ['online_tutorial']],
  [/^js\/online\/(play|hallwares|jobshops)\.js$/, ['clothes_keep']], // Roy 25.11: bought clothes stay after leaving and entering
  [/^js\/online\/(cavecycle|bosscaves)\.js$/, ['online_caves', 'online_bosscaves', 'cave_cycles_sql']],
  [/^js\/online\/startisle\//, ['startisle_flow', 'startisle_guide', 'startisle_spawns', 'startisle_isle2', 'startisle_existing', 'voyage_arrive']],
  [/^js\/online\/dungeons\/(pq|root)/, ['pq172', 'pq159_bosses', 'rootbound_run', 'rootbound_corridor']],
  [/^js\/online\/dungeons\/deep/, ['dungeons_deep', 'dungeons_deep_flow']],
  [/^js\/online\/dungeons\/(?!pq|root|deep)/, ['dungeons_rules', 'dungeons_flow', 'dungeons23_rules', 'dungeons23_flow']],
  [/^js\/online\/events\/tartarus/, ['tartarus_rules', 'tartarus_flow', 'specialevents']],
  [/^js\/online\/events\/(?!tartarus)/, ['specialevents', 'specialevents_sql']],
  [/^js\/online\/gmcmd\//, ['gmcmds_sql', 'gm157', 'gm157_map']],
  [/^js\/online\/(staff[a-z]*|acnotice)\.js$/, ['staff', 'roles_sql']],
  [/^js\/online\/(worldlife[a-z]*)\.js$/, ['worldlife']],
  [/^js\/online\/travelfee\.js$/, ['fasttravel_sql']],
  [/^js\/(online\/)?fateforge/, ['fateforge', 'fateforge_sql']],
  // server
  [/^server\/supabase\/migrations\//, ['server_checks']],
  [/^server\/supabase\/functions\//, ['ac_notify_edge.test', 'translate_edge.test']],
  // combat and skills
  [/^js\/(skill[a-z]*|cast|skilldata\/|skillpacks\/)/, ['skills_combat', 'skills_catalog', 'skills_cd', 'attack_speed']],
  [/^js\/skillsv2\//, ['skillsv2_catalog', 'skillsv2_runtime', 'skillsv2_tree', 'skillsv2_buffs', 'skillsv2_stats']],
  [/^js\/skillsv4\//, ['skillsv4_wiring', 'skillsv4_ticks', 'skillsv4_roles', 'skillsv4_net', 'skill_pct']],
  // Roy 25.11 the warrior & archer rework (64 skills): the tables (node), the 64 cast in the stand-in (browser), the server (postgres)
  [/^(js\/skillsv4\/(rework|index|registry|kit|online|ticks|icons)\.js|js\/skillsv4\/wa\/|js\/skillsv4\/skills\/wa_|js\/(skillstd|skills|entities)\.js$|js\/online\/(netloot|jobs\/partybuff)\.js$|tools\/skills_wa_)/, ['skills_wa_data', 'skills_wa']],
  [/^(js\/skillsv4\/(rework|index|kit)\.js|js\/skillsv4\/wa\/(war|arc)_data\.js|tools\/skills(_wa|v4)_sql\.mjs|tools\/skillsv4_pre_wa\.mjs|server\/supabase\/migrations\/2027010110\d+_skills_war_arc\.sql)$/, ['skills_wa_sql', 'skillsv4_sql']],
  // Roy 26.11: the rogue's 32 (rework_rog.js, rog/, skills/rog.js, its migration and generators) and the shared hooks they wrap
  [/^(js\/skillsv4\/(rework_rog|index|registry|kit|online|ticks|icons|sheet_rog)\.js|js\/skillsv4\/rog\/|js\/skillsv4\/skills\/(rog|b05)\.js|js\/(skillstd|skills|entities)\.js$|js\/online\/(realtime|avatars|jobs\/partybuff)\.js$|tools\/skills_rog_)/, ['skills_rog_data', 'skills_rog']],
  [/^(js\/skillsv4\/(rework_rog|index|kit)\.js|js\/skillsv4\/rog\/rog_data\.js|tools\/skills_rog_sql\.mjs|server\/supabase\/migrations\/2027010(1|2)10\d+_skills_(war_arc|rogue)\.sql|server\/supabase\/migrations\/20261229100000_fateforge_sources\.sql)$/, ['skills_rog_sql', 'fateforge_sql']],
  // Roy 27.11: the wizard's 56 (rework_wiz.js, wiz/, skills/wiz.js, its migration and generators) and the shared hooks they wrap
  [/^(js\/skillsv4\/(rework_wiz|index|registry|kit|online|ticks|icons|sheet_wiz)\.js|js\/skillsv4\/wiz\/|js\/skillsv4\/skills\/(wiz|b07|index)\.js|js\/(skillstd|skills|entities)\.js$|js\/online\/jobs\/(partybuff|allies)\.js$|tools\/skills_wiz_)/, ['skills_wiz_data', 'skills_wiz']],
  [/^(js\/skillsv4\/(rework_wiz|index|kit)\.js|js\/skillsv4\/wiz\/wiz_data\.js|tools\/skills_(wiz|rog)_sql\.mjs|server\/supabase\/migrations\/2027010(1|2|3)10\d+_skills_(war_arc|rogue|wizard)\.sql)$/, ['skills_wiz_sql']],
  // Roy 21.11 the skill damage cap: its data, its tool and what feeds the reference (weapons, sets, monsters, job multipliers)
  [/^(js\/(skillcap|skillrules|pacing|catalog|online\/jobt1data|online\/balance)\.js|js\/weapons200\/data\.js|js\/species\/list\.js|tools\/(skill_pct|skillsv4_roles)\.mjs)$/, ['skill_pct']],
  [/^js\/(hitfx|hitreact|impact|knockback|combat[a-z]*|attack[a-z]*|dotticks)\.js$/, ['hitfx', 'hitreact', 'knockback', 'attack_speed', 'attack_rate', 'atkqueue', 'multihit']],
  [/^js\/(weapons|weaponstats|weaponlooks[a-z_]*|hands)\.js$/, ['weapon_stats', 'weapon_looks', 'hands', 'attack_looks']],
  [/^js\/weapons200\//, ['weapons200_data', 'weapons200_wiring', 'weapons200_models', 'weapons200_hands', 'wsys_parity', 'wsys_sources']],
  [/^js\/(entities|aggression|spawner|horde)\.js$/, ['atkqueue', 'attack_speed', 'vitals', 'online_mobs']],
  // items, shops, potions
  [/^js\/(satchel|itemkit|gear[a-z_]*|gearkit|slimgear)\.js$/, ['items_test', 'inv_use', 'inv_drop', 'gear_ui', 'inv156_inventory']],
  [/^js\/(shops|shopdock|shopqty|sellwin|shopstock)\.js$/, ['shop_sell', 'shop_fast', 'shop_fixes', 'shop_names', 'sell3x_dock', 'shopstock']],
  [/^js\/(potions|potionart[a-z_]*|potionlook|exppotion)\.js$/, ['potions', 'potions178', 'potions_v1']],
  [/^js\/eatfood\.js$/, ['eat_anim', 'online_looks']], // Roy 27.11: food draughts are eaten
  [/^js\/(etc|drops|toss)\.js$/, ['etc_names', 'inv_drop', 'item_dispose']],
  // quests and story
  [/^js\/(quest[a-z]*|npcs|story)\.js$|^js\/online\/quest[a-z]*\.js$/, ['quest_ui', 'quest_parallel', 'questmap', 'questmarks', 'quest_exp']],
  [/^js\/(pacing|progress|rpg|levels|mlevels)\.js$/, ['pacing_sim', 'verify_pacing', 'online_balance', 'online_stats']],
  // world
  [/^js\/(world|chunks|chunkworker|chunkpool|terrain|overworld)\.js$/, ['chunk_worker', 'v31_world', 'trees', 'city_exits', 'wings_swim']],
  [/^js\/(poi|props|citykit|cityprofile|interiors)\.js$/, ['city_exits', 'city_levels', 'npc_overlap']],
  [/^js\/wvu\//, ['wvu_poc']],
  [/^js\/(maps|mapsurround|marks|mobmarks)\.js$/, ['map_marks', 'map_icons', 'map_stable', 'map_coords', 'map_surround', 'mob_marks', 'minimap_north']],
  // drawing: these look at the picture, never run them with NODRAW
  [/^js\/(render|rigbatch|animlod|animvis|viewcull|seethru|shadowmerge|fxbatch|vegmerge)\.js$/, ['perfhud', 'see_through', 'seraph_draws', 'freeze']],
  [/^js\/(models|cast|pxart|pxfoes)\.js$/, ['creator_looks', 'online_looks', 'runpose', 'guard_pose']],
  // HUD, windows, input
  [/^js\/(ui|hudopts|i18n|winmgr|text)\.(js|css)$|^style\.css$/, ['readability', 'r33_ui', 'r33_win', 'hudbar', 'settings_v2', 'windows_drag']],
  [/^js\/(input|controls|keyboard|keys|clickmove|clickpath|mouseaim)\.js$/, ['r33_cursor', 'r33_camera', 'shift_run', 'nopause', 'mouse_aim']],
  [/^js\/(gamepad|padui|padosk|paddiagram)\.js$/, ['gamepad', 'pad2']],
  [/^js\/(movement|runblend|climb|collide)\.js$/, ['move154_movement', 'movement_v2', 'shift_run', 'run173']],
  [/^js\/(save|home|homescene)\.js$/, ['save_ambiguous', 'v31b_home', 'loadfade']],
  [/^js\/(audio[a-z]*|music|sound|songs33|weaponsfx|combatsfx)\.js$/, ['audio33b', 'weapon_sounds', 'loadmusic']],
  // the boot and the loop: a short smoke set (a change there is usually for one system: run that system's tests too)
  [/^js\/main\.js$|^index\.html$/, ['shift_run', 'hudbar', 'nopause', 'loadfade']],
  // anti-cheat, launcher
  [/^hercules\/|^js\/hercules\.js$/, ['hercules_badge', 'hercules_sql', 'anticheat']],
];

// verified on 20.11 with NODRAW=1: the same PASS / FAIL lines as with the draw (see Documentation/CHANGE_LEDGER.md for the times)
export const NODRAW_OK = [
  'skill_pct',
  'clothes_keep', 'hudbar', 'shift_run', 'ult_hidden', 'vitals', 'shop_sell', 'shop_fast', 'sell3x_dock', 'weapon_stats', 'skills_cd', 'inv156_inventory',
  'pq172', 'knockback', 'attack_speed', 'attack_rate', 'dmgstick', 'windows_drag',
];
// tried and NOT draw-free (they lean on how little game time passes between two reads on a slow page): potions (a heal read 3 hp
// of regeneration later), quest_ui (the touch tap on the fold button). tests/fateforge.mjs skips the draw by itself.
