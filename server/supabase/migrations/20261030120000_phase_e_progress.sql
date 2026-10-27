-- =====================================================================================================================
-- The Serpent's Oath, BETA ONLINE, Phase E: progress reports (level, EXP, time played, drachmas) from the online game.
-- Runs after the Phase B and E (stats) migrations. It can be run again: tables are created if missing, the curve rows are
-- written again, functions are replaced.
--
-- The game plays the levels in the browser; this records them on the character's row, so stat points grow (allocate_stats
-- reads the row's level) and the website's Hall of Fame (leaderboard_top: level, then EXP, then level_reached_at) is true.
-- The server does not trust the report. It refuses:
--   LEVEL_INVALID       a level outside 1..300
--   LEVEL_DOWN          a lower level than the server has (levels never go down)
--   EXP_INVALID         EXP outside 0 .. (what this level needs - 1), or not 0 at level 300 (the game's own curve)
--   PROGRESS_TOO_FAST   more EXP since the last report than the time allows (below)
--   NOT_FOUND           no such character, or another player's
-- A refused report changes nothing; the game keeps playing and reports again with its next save.
-- level_reached_at is the server's own clock: the Phase B trigger moves it whenever `level` changes.
--
-- How fast is too fast (a token bucket of EXP, per character, on the server's clock):
--   * EXP is compared as a total: cum(level) + exp, the EXP from level 1 (private.exp_curve, the game's js/pacing.js expFor,
--     written out here row by row so the two can never round differently; tests/online_progress.mjs checks every row).
--   * The bucket refills at RATE(L) = 5 x killExp(L + 20) EXP a second, killExp(L) = 10 + 6 L (js/pacing.js): five kills a
--     second, every second, of monsters 20 levels above the character, at the server's level L before the report. Honest
--     play is about one on-level kill every few seconds (EXP_RATE .7 on top), so this is 20-60 times anything a player
--     keeps up; elites (x3), night (x1.3), the kill growth (to x1.4) and gear's EXP bonus all fit under it.
--   * It holds at most CAP(L) = 3 x need(L + 20): a quest pays at most 2 x need(its level) (x .7), so a hand-in of quests
--     20 levels above, a boss, an area blow on a pack, or an hour or more of play while the network was down all fit.
--     Waiting offline only fills the bucket to CAP, so time away cannot be saved up.
--   * With that, a forged client needs at least ~15 hours of real time, reporting all along, to go from 1 to 300 (the
--     honest pace is ~700 hours); it can never jump there. Levels from 1 to 10 come within minutes either way.
-- Admin bypass: a player with admin unlocked (private.require_admin) is not held to the rate or to "never down" on their
-- own characters, and admin_set_level(p_id, p_level, p_exp) sets any character's level (logged in private.admin_log).
-- No reset of stat points comes with a lower level: allocate_stats refuses a total over the points of the level, and the
-- points already spent stay (a GM lowering a level is a GM's call).
--
-- Drachmas (the same report, optional): the server's characters.drachma is the purse. Functions on the server spend from
-- it too (guild_create's 500), so the game never overwrites it: it reports what its purse is now (p_drachma) and what the
-- server last told it (p_drachma_base), and the server adds the difference (the game's own gains and spending since) to
-- the row. The answer gives the purse back; the game takes the server's own changes from it. p_session (one per page
-- load) makes a report sent again after its answer was lost count once: within a session, a base that is not the last
-- one answered means the answer never arrived, and the difference is taken from what that report already counted.
--   * spending is never held back; the purse never goes below 0
--   * gains come from a second bucket on the same clock: DRATE(L) = 4.2 x (2 + 1.2 (L + 20)) drachmas a second (the most
--     coins an elite at L + 20 can leave, x 3 x 1.4, every second: ten and more times a player who kills without a pause), holding at
--     most DCAP(L) = 5 x drachmaPrice(L + 20) (the item price in the game, 20 + 25 x + .45 x^2; 3,725 at level 1), which takes a quest's
--     purse, a full satchel of the hunt sold at once, and the odd chest together
--   * a gain larger than the bucket is not refused: the bucket's worth is added and the rest is held (drachma_held in the
--     answer); the game keeps it in its purse and it is counted again with the next reports, as the bucket refills. A
--     forged purse so only ever grows at DRATE; an honest windfall over DCAP arrives a few seconds late
--   * a GM (admin unlocked) is not held to the bucket; admin_set_drachma sets any purse (logged)
-- =====================================================================================================================

-- the game's EXP curve (js/pacing.js expFor; level 300 needs nothing more): need = EXP from this level to the next,
-- cum = EXP from level 1 to the start of this level
create table if not exists private.exp_curve (
  level int primary key check (level between 1 and 300),
  need  bigint not null check (need >= 0),
  cum   bigint not null check (cum >= 0)
);
alter table private.exp_curve enable row level security;
revoke all on private.exp_curve from public, anon, authenticated;
insert into private.exp_curve (level, need, cum) values
  (1, 61, 0), (2, 181, 61), (3, 346, 242), (4, 554, 588), (5, 806, 1142), (6, 1102, 1948), (7, 1445, 3050), (8, 1837, 4495), (9, 2281, 6332), (10, 2781, 8613),
  (11, 3340, 11394), (12, 3962, 14734), (13, 4649, 18696), (14, 5407, 23345), (15, 6238, 28752), (16, 7147, 34990), (17, 8137, 42137), (18, 9213, 50274), (19, 10378, 59487), (20, 11637, 69865),
  (21, 12994, 81502), (22, 14452, 94496), (23, 16017, 108948), (24, 17692, 124965), (25, 19481, 142657), (26, 21390, 162138), (27, 23421, 183528), (28, 25580, 206949), (29, 27870, 232529), (30, 30296, 260399),
  (31, 32863, 290695), (32, 35574, 323558), (33, 38435, 359132), (34, 41449, 397567), (35, 44621, 439016), (36, 47955, 483637), (37, 51456, 531592), (38, 55128, 583048), (39, 58976, 638176), (40, 63004, 697152),
  (41, 67217, 760156), (42, 71618, 827373), (43, 76214, 898991), (44, 81007, 975205), (45, 86003, 1056212), (46, 91206, 1142215), (47, 96621, 1233421), (48, 102252, 1330042), (49, 108104, 1432294), (50, 114181, 1540398),
  (51, 120487, 1654579), (52, 127029, 1775066), (53, 133809, 1902095), (54, 140833, 2035904), (55, 148105, 2176737), (56, 155629, 2324842), (57, 163411, 2480471), (58, 171455, 2643882), (59, 179766, 2815337), (60, 188347, 2995103),
  (61, 197205, 3183450), (62, 206343, 3380655), (63, 215766, 3586998), (64, 225478, 3802764), (65, 235485, 4028242), (66, 245791, 4263727), (67, 256401, 4509518), (68, 267319, 4765919), (69, 278549, 5033238), (70, 290098, 5311787),
  (71, 301969, 5601885), (72, 314166, 5903854), (73, 326696, 6218020), (74, 339561, 6544716), (75, 352768, 6884277), (76, 366320, 7237045), (77, 380223, 7603365), (78, 394480, 7983588), (79, 409098, 8378068), (80, 424080, 8787166),
  (81, 439431, 9211246), (82, 455157, 9650677), (83, 471260, 10105834), (84, 487748, 10577094), (85, 504623, 11064842), (86, 521891, 11569465), (87, 539557, 12091356), (88, 557625, 12630913), (89, 576100, 13188538), (90, 594986, 13764638),
  (91, 614289, 14359624), (92, 634014, 14973913), (93, 654164, 15607927), (94, 674746, 16262091), (95, 695762, 16936837), (96, 717220, 17632599), (97, 739122, 18349819), (98, 761474, 19088941), (99, 784280, 19850415), (100, 807546, 20634695),
  (101, 815489, 21442241), (102, 823432, 22257730), (103, 831375, 23081162), (104, 839318, 23912537), (105, 847261, 24751855), (106, 855204, 25599116), (107, 863148, 26454320), (108, 871091, 27317468), (109, 879034, 28188559), (110, 886977, 29067593),
  (111, 894920, 29954570), (112, 902863, 30849490), (113, 910806, 31752353), (114, 918749, 32663159), (115, 926692, 33581908), (116, 934635, 34508600), (117, 942578, 35443235), (118, 950521, 36385813), (119, 958464, 37336334), (120, 966408, 38294798),
  (121, 974351, 39261206), (122, 982294, 40235557), (123, 990237, 41217851), (124, 998180, 42208088), (125, 1006123, 43206268), (126, 1014066, 44212391), (127, 1022009, 45226457), (128, 1029952, 46248466), (129, 1037895, 47278418), (130, 1045838, 48316313),
  (131, 1053781, 49362151), (132, 1061724, 50415932), (133, 1069667, 51477656), (134, 1077611, 52547323), (135, 1085554, 53624934), (136, 1093497, 54710488), (137, 1101440, 55803985), (138, 1109383, 56905425), (139, 1117326, 58014808), (140, 1125269, 59132134),
  (141, 1133212, 60257403), (142, 1141155, 61390615), (143, 1149098, 62531770), (144, 1157041, 63680868), (145, 1164984, 64837909), (146, 1172927, 66002893), (147, 1180871, 67175820), (148, 1188814, 68356691), (149, 1196757, 69545505), (150, 1204700, 70742262),
  (151, 1212643, 71946962), (152, 1220586, 73159605), (153, 1228529, 74380191), (154, 1236472, 75608720), (155, 1244415, 76845192), (156, 1252358, 78089607), (157, 1260301, 79341965), (158, 1268244, 80602266), (159, 1276187, 81870510), (160, 1284131, 83146697),
  (161, 1292074, 84430828), (162, 1300017, 85722902), (163, 1307960, 87022919), (164, 1315903, 88330879), (165, 1323846, 89646782), (166, 1331789, 90970628), (167, 1339732, 92302417), (168, 1347675, 93642149), (169, 1355618, 94989824), (170, 1363561, 96345442),
  (171, 1371504, 97709003), (172, 1379447, 99080507), (173, 1387391, 100459954), (174, 1395334, 101847345), (175, 1403277, 103242679), (176, 1411220, 104645956), (177, 1419163, 106057176), (178, 1427106, 107476339), (179, 1435049, 108903445), (180, 1442992, 110338494),
  (181, 1450935, 111781486), (182, 1458878, 113232421), (183, 1466821, 114691299), (184, 1474764, 116158120), (185, 1482707, 117632884), (186, 1490650, 119115591), (187, 1498594, 120606241), (188, 1506537, 122104835), (189, 1514480, 123611372), (190, 1522423, 125125852),
  (191, 1530366, 126648275), (192, 1538309, 128178641), (193, 1546252, 129716950), (194, 1554195, 131263202), (195, 1562138, 132817397), (196, 1570081, 134379535), (197, 1578024, 135949616), (198, 1585967, 137527640), (199, 1593910, 139113607), (200, 1601854, 140707517),
  (201, 1609797, 142309371), (202, 1617740, 143919168), (203, 1625683, 145536908), (204, 1633626, 147162591), (205, 1641569, 148796217), (206, 1649512, 150437786), (207, 1657455, 152087298), (208, 1665398, 153744753), (209, 1673341, 155410151), (210, 1681284, 157083492),
  (211, 1689227, 158764776), (212, 1697170, 160454003), (213, 1705114, 162151173), (214, 1713057, 163856287), (215, 1721000, 165569344), (216, 1728943, 167290344), (217, 1736886, 169019287), (218, 1744829, 170756173), (219, 1752772, 172501002), (220, 1760715, 174253774),
  (221, 1768658, 176014489), (222, 1776601, 177783147), (223, 1784544, 179559748), (224, 1792487, 181344292), (225, 1800430, 183136779), (226, 1808374, 184937209), (227, 1816317, 186745583), (228, 1824260, 188561900), (229, 1832203, 190386160), (230, 1840146, 192218363),
  (231, 1848089, 194058509), (232, 1856032, 195906598), (233, 1863975, 197762630), (234, 1871918, 199626605), (235, 1879861, 201498523), (236, 1887804, 203378384), (237, 1895747, 205266188), (238, 1903690, 207161935), (239, 1911633, 209065625), (240, 1919577, 210977258),
  (241, 1927520, 212896835), (242, 1935463, 214824355), (243, 1943406, 216759818), (244, 1951349, 218703224), (245, 1959292, 220654573), (246, 1967235, 222613865), (247, 1975178, 224581100), (248, 1983121, 226556278), (249, 1991064, 228539399), (250, 1999007, 230530463),
  (251, 2006950, 232529470), (252, 2014893, 234536420), (253, 2022837, 236551313), (254, 2030780, 238574150), (255, 2038723, 240604930), (256, 2046666, 242643653), (257, 2054609, 244690319), (258, 2062552, 246744928), (259, 2070495, 248807480), (260, 2078438, 250877975),
  (261, 2086381, 252956413), (262, 2094324, 255042794), (263, 2102267, 257137118), (264, 2110210, 259239385), (265, 2118153, 261349595), (266, 2126097, 263467748), (267, 2134040, 265593845), (268, 2141983, 267727885), (269, 2149926, 269869868), (270, 2157869, 272019794),
  (271, 2165812, 274177663), (272, 2173755, 276343475), (273, 2181698, 278517230), (274, 2189641, 280698928), (275, 2197584, 282888569), (276, 2205527, 285086153), (277, 2213470, 287291680), (278, 2221413, 289505150), (279, 2229356, 291726563), (280, 2237300, 293955919),
  (281, 2245243, 296193219), (282, 2253186, 298438462), (283, 2261129, 300691648), (284, 2269072, 302952777), (285, 2277015, 305221849), (286, 2284958, 307498864), (287, 2292901, 309783822), (288, 2300844, 312076723), (289, 2308787, 314377567), (290, 2316730, 316686354),
  (291, 2324673, 319003084), (292, 2332616, 321327757), (293, 2340560, 323660373), (294, 2348503, 326000933), (295, 2356446, 328349436), (296, 2364389, 330705882), (297, 2372332, 333070271), (298, 2380275, 335442603), (299, 2388218, 337822878), (300, 0, 340211096)
on conflict (level) do update set need = excluded.need, cum = excluded.cum;

-- the EXP bucket of each character (see above); a character with no row yet starts with a full bucket
create table if not exists private.character_progress (
  character_id uuid primary key,
  credit       numeric not null default 0 check (credit >= 0),
  at           timestamptz not null default now(),
  dcredit      numeric not null default 0 check (dcredit >= 0), -- the drachma bucket (same clock)
  d_session    uuid,                                           -- the page load of the last report with drachmas
  d_ack        bigint,                                         -- the purse that report was answered with
  d_client     bigint                                          -- the game's purse that report counted (sent - held)
);
alter table private.character_progress add column if not exists dcredit numeric not null default 0 check (dcredit >= 0);
alter table private.character_progress add column if not exists d_session uuid;
alter table private.character_progress add column if not exists d_ack bigint;
alter table private.character_progress add column if not exists d_client bigint;
alter table private.character_progress enable row level security;
revoke all on private.character_progress from public, anon, authenticated;

create or replace function private.progress_rate(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select 5 * (10 + 6 * least(300, greatest(1, coalesce(p_level, 1)) + 20))::numeric $$;
create or replace function private.progress_cap(p_level int) returns numeric
language sql stable set search_path = ''
as $$ select 3 * need::numeric from private.exp_curve where level = least(299, greatest(1, coalesce(p_level, 1)) + 20) $$;
create or replace function private.drachma_rate(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select 4.2 * (2 + 1.2 * least(300, greatest(1, coalesce(p_level, 1)) + 20))::numeric $$;
create or replace function private.drachma_cap(p_level int) returns numeric
language sql immutable set search_path = ''
as $$ select 5 * greatest(5, round((20 + 25 * x + 0.45 * x * x) / 5) * 5) from (select least(300, greatest(1, coalesce(p_level, 1)) + 20)::numeric as x) v $$;
revoke all on function private.progress_rate(int), private.progress_cap(int), private.drachma_rate(int), private.drachma_cap(int) from public, anon, authenticated;

-- Record the character's progress. p_level and p_exp are what the game shows (EXP into the current level, as Hero.exp);
-- p_play_seconds is the play time since the last accepted report (counted, at most the server time since then + 60 s;
-- before the first report, since the character was made).
-- p_drachma (optional): the game's purse now, with p_drachma_base (the purse the server last answered, or the row's when the
-- page loaded the character) and p_session (one id per page load); see the header.
-- Returns {level, exp, play_seconds, level_reached_at, total, up, drachma, drachma_held} (up: levels gained by this report;
-- drachma: the purse on the server now; drachma_held: the part of the gain left for later reports).
-- Errors: NOT_SIGNED_IN, NOT_FOUND, LEVEL_INVALID, LEVEL_DOWN, EXP_INVALID, PROGRESS_TOO_FAST, DRACHMA_INVALID.
create or replace function public.report_progress(p_id uuid, p_level int, p_exp bigint, p_play_seconds int default 0,
  p_drachma bigint default null, p_drachma_base bigint default null, p_session uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid(); cur record; gm boolean; b record; now_ timestamptz := now();
  old_total numeric; new_total numeric; gain numeric; credit numeric; secs numeric; played int; r public.characters;
  dcredit numeric; dfrom bigint; ddelta numeric; dapplied numeric := 0; dheld numeric := 0; purse bigint;
begin
  if uid is null then raise exception 'NOT_SIGNED_IN' using errcode = 'P0001'; end if;
  if p_level is null or p_level < 1 or p_level > 300 then raise exception 'LEVEL_INVALID' using errcode = 'P0001'; end if;
  if p_exp is null or p_exp < 0 or p_exp >= greatest(1, (select need from private.exp_curve where level = p_level))
     or (p_level = 300 and p_exp <> 0) then raise exception 'EXP_INVALID' using errcode = 'P0001'; end if;
  if p_drachma is not null and (p_drachma < 0 or p_drachma_base is null or p_drachma_base < 0 or p_session is null) then
    raise exception 'DRACHMA_INVALID' using errcode = 'P0001'; end if;
  select c.id, c.level, c.exp, c.play_seconds, c.created_at, c.drachma into cur from public.characters c where c.id = p_id and c.account_id = uid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  gm := public.is_admin();
  if p_level < cur.level and not gm then raise exception 'LEVEL_DOWN' using errcode = 'P0001'; end if;
  select cum + least(cur.exp, greatest(need - 1, 0)) into old_total from private.exp_curve where level = cur.level;
  select cum + p_exp into new_total from private.exp_curve where level = p_level;
  gain := new_total - old_total;
  -- the bucket, refilled for the time since it was last used (a new one: full)
  select * into b from private.character_progress where character_id = p_id for update;
  secs := case when b is null then 0 else greatest(0, extract(epoch from (now_ - b.at))) end;
  credit := case when b is null then private.progress_cap(cur.level)
                 else least(private.progress_cap(cur.level), b.credit + private.progress_rate(cur.level) * secs) end;
  if gain > credit and not gm then raise exception 'PROGRESS_TOO_FAST' using errcode = 'P0001'; end if;
  credit := greatest(0, credit - greatest(gain, 0));
  -- drachmas: the game's change since what was last counted, added to the server's purse (gains through their bucket)
  dcredit := case when b is null then private.drachma_cap(cur.level)
                  else least(private.drachma_cap(cur.level), b.dcredit + private.drachma_rate(cur.level) * secs) end;
  purse := cur.drachma;
  if p_drachma is not null then
    dfrom := case when b is not null and b.d_session = p_session and p_drachma_base is distinct from b.d_ack then b.d_client
                  else p_drachma_base end;
    ddelta := p_drachma - dfrom;
    dapplied := case when ddelta <= 0 or gm then ddelta else least(ddelta, floor(dcredit)) end;
    dheld := ddelta - dapplied;
    dcredit := greatest(0, dcredit - greatest(dapplied, 0));
    purse := greatest(0, cur.drachma + dapplied)::bigint;
  end if;
  insert into private.character_progress (character_id, credit, at, dcredit, d_session, d_ack, d_client)
    values (p_id, credit, now_, dcredit, p_session, case when p_drachma is null then null else purse end, (p_drachma - dheld)::bigint)
    on conflict (character_id) do update set credit = excluded.credit, at = excluded.at, dcredit = excluded.dcredit,
      d_session = coalesce(excluded.d_session, character_progress.d_session),
      d_ack = case when p_drachma is null then character_progress.d_ack else excluded.d_ack end,
      d_client = case when p_drachma is null then character_progress.d_client else excluded.d_client end;
  -- time played: what the game says, but never more than the server's clock allows since the last report
  played := greatest(0, least(coalesce(p_play_seconds, 0), (case when b is null then extract(epoch from (now_ - cur.created_at)) else secs end)::int + 60));
  update public.characters set level = p_level, exp = p_exp, play_seconds = play_seconds + played, drachma = purse, updated_at = now_
    where id = p_id returning * into r;
  if gm and (p_level < cur.level or gain > 0 or dapplied > 0) then
    insert into private.admin_log (user_id, action, detail) values (uid, 'report_progress',
      jsonb_build_object('character', p_id, 'from', cur.level, 'to', p_level, 'drachma_from', cur.drachma, 'drachma_to', purse));
  end if;
  return jsonb_build_object('level', r.level, 'exp', r.exp, 'play_seconds', r.play_seconds, 'level_reached_at', r.level_reached_at,
    'total', new_total, 'up', r.level - cur.level, 'drachma', r.drachma, 'drachma_held', dheld);
end $$;

-- A GM sets any character's level (and EXP into it). For the "set level" admin command of the chat phase.
-- Errors: NOT_ADMIN, NOT_FOUND, LEVEL_INVALID, EXP_INVALID.
create or replace function public.admin_set_level(p_id uuid, p_level int, p_exp bigint default 0) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); was int; r public.characters;
begin
  if p_level is null or p_level < 1 or p_level > 300 then raise exception 'LEVEL_INVALID' using errcode = 'P0001'; end if;
  if p_exp is null or p_exp < 0 or p_exp >= greatest(1, (select need from private.exp_curve where level = p_level))
     or (p_level = 300 and p_exp <> 0) then raise exception 'EXP_INVALID' using errcode = 'P0001'; end if;
  select level into was from public.characters where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  update public.characters set level = p_level, exp = p_exp, updated_at = now() where id = p_id returning * into r;
  insert into private.admin_log (user_id, action, detail) values (uid, 'set_level', jsonb_build_object('character', p_id, 'from', was, 'to', p_level, 'exp', p_exp));
  return jsonb_build_object('level', r.level, 'exp', r.exp, 'level_reached_at', r.level_reached_at);
end $$;

-- A GM sets any character's purse. Errors: NOT_ADMIN, NOT_FOUND, DRACHMA_INVALID.
create or replace function public.admin_set_drachma(p_id uuid, p_drachma bigint) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare uid uuid := private.require_admin(); was bigint; r public.characters;
begin
  if p_drachma is null or p_drachma < 0 then raise exception 'DRACHMA_INVALID' using errcode = 'P0001'; end if;
  select drachma into was from public.characters where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  update public.characters set drachma = p_drachma, updated_at = now() where id = p_id returning * into r;
  insert into private.admin_log (user_id, action, detail) values (uid, 'set_drachma', jsonb_build_object('character', p_id, 'from', was, 'to', p_drachma));
  return jsonb_build_object('drachma', r.drachma);
end $$;

revoke all on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid), public.admin_set_level(uuid, int, bigint),
  public.admin_set_drachma(uuid, bigint) from public, anon, authenticated;
grant execute on function public.report_progress(uuid, int, bigint, int, bigint, bigint, uuid), public.admin_set_level(uuid, int, bigint),
  public.admin_set_drachma(uuid, bigint) to authenticated;
