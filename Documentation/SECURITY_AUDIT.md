# BETA ONLINE security audit (server / logic side)

Roy 11.11: "I want the game as protected as possible, both in the logic of how things work and physically." Branch
`logic92`. Scope: the Supabase side of BETA ONLINE (`server/supabase/migrations`, the two edge functions, and how
`js/online/*` calls them). The launcher's third-party program scan (HERCULES client) is a separate stream (hercules91).

**Threat model.** A cheater who has the public anon key, a valid account of their own and full control of their client: they
can call any REST/RPC endpoint with any arguments, replay calls, race them and flood them.

**Method.** Code review of every public function's final definition (all migrations applied on a local Postgres with
Supabase's default grants emulated, `tests/sql/pg.mjs supabaseGrants`), the table grants and RLS policies, the edge functions,
and the earlier audit (`docs/mmorpg-audit/08_SECURITY_AND_ANTICHEAT_FINDINGS.md`, `07_ITEMS_ECONOMY_FINDINGS.md`), plus the
Supabase advisor output of 11.11 (68 RLS-no-policy INFO, 124 SECURITY DEFINER functions executable by authenticated, 17 by
anon, leaked-password protection off). Nothing was run against the live database.

**Fixes:** one migration, `server/supabase/migrations/20261211130000_security_hardening.sql` (also in `setup.sql` and as the
standalone file `/mnt/project-files/serpents-oath/upload-next-sql/logic92.sql`). No RPC signature changed; the game client
needs no change. Test: `tests/security_sql.mjs`.

**Second pass (Roy 11.11, branch `logic94`: "Do whatever is needed so we are protected"):** the findings left open (#1, #6,
#7, #12, #14, #15), in `server/supabase/migrations/20261211140000_reward_budgets.sql` (also in `setup.sql` and as
`/mnt/project-files/serpents-oath/upload-next-sql/logic94.sql`; run it after `logic92.sql`). No RPC signature changed; the
page changed only where it must (the dungeon's REWARD_CAP message, the EXP potion tells the server before it saves, the
GMs' `/confirm`). Test: `tests/reward_budget_sql.mjs`.

## What is solid (keep it)
- **Tables.** Every table in `public` has RLS. Clients can only SELECT their own `profiles` / `characters` /
  `character_skills` rows and the forum categories, and UPDATE only `profiles.gender` (a column grant). Social, party, guild,
  bug report, forum post and cave tables have deny-all policies or no grants; everything in `private` and `companion` is
  out of reach (no schema usage). The 68 "RLS enabled, no policy" INFO lines are this deny-all on purpose: not a problem.
- **Ownership.** Every character-taking RPC checks `account_id = auth.uid()` (directly, `private.my_char`,
  `private.trade_mine`, `private.dg_member`); none acts on another account's character id.
- **Admin / GM.** Admin functions call `private.require_admin()` (`profiles.is_admin` AND the active character's DB role
  `admin`); staff functions check `private.is_staff`; `admin_set_code` / `admin_reset_password` / forum admin lists are
  service-role only. Roles are DB-only with a trigger guard.
- **Races and double spends.** Trade, bank, skills, job changes, guild fee, Lethe, report_progress lock the character row
  (`for update`), trades lock both rows in id order, the bank takes an advisory lock per account, the DB refuses a negative
  purse (`characters_drachma_check`). Trades commit only on two matching confirms, are idempotent by trade id, check the
  rev. One-time rewards are recorded (`lethe_claims`, `job_refund_at`, `dungeon_rewards` unique per member,
  `start_isle` flag, EXP potion daily budget).
- **Input bounds.** Amounts are range-checked (trade 0..1e12 and 1..9999 per item, bank caps, portrait 30 KB PNG check,
  world 256 KB, chat/forum lengths, dungeon damage per bucket).
- **Search path.** Every SECURITY DEFINER function pins `search_path = ''`.
- **Edge functions.** `ac-notify` accepts only the shared secret (constant-time compare); `chat-translate` checks the caller's
  JWT with Auth and lets the database (`tr_job`) decide what may be translated.

## Findings, by severity

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | Inventory, EXP, drachma and quest state are client-authored | **Bounded** (logic94: hard per-character budgets; still client-authored inside them) |
| 2 | Medium | Dungeon satchel grants (incl. drachmas) claimable by any character | **Fixed** |
| 3 | Medium | 17 SECURITY DEFINER functions open to anon, incl. forum writers | **Fixed** (12 stay, by design) |
| 4 | Medium | Save-check item/kit allowance renewed on every save | **Fixed** (bucket) |
| 5 | Medium | `login_email`: one machine could lock the sign-in fallback for everybody | **Fixed** (per-address limit) |
| 6 | Medium | Dungeon rewards can be farmed by a modified client | **Fixed** (logic94: 4 an hour, 12 a day per dungeon) |
| 7 | Medium | `job_refund` pays for skills named in the client's saved kit | **Fixed for new characters** (logic94: server records; older ones as before) |
| 8 | Low | Anonymous bug reports could fill the hourly cap for everyone | **Fixed** |
| 9 | Low | `cave_kills_add`: one account could empty every cave for a cycle | **Fixed** (rate limit) |
| 10 | Low | `rt_nudge` flood to any player | **Fixed** (rate limit) |
| 11 | Low | Client address taken from a forgeable header | **Fixed** (cf-connecting-ip first) |
| 12 | Low | Witness-based automatic bans can be steered by 3 colluding accounts | **Fixed** (logic94: alerts; a GM confirms) |
| 13 | Low | Usernames (the sign-in name) are public: `username_status`, `forum_user`, forum posts | Not fixed (by design) |
| 14 | Low | `exp_potion_boost` does not check a potion was drunk | **Fixed** (logic94: a potion taken from the saved satchel) |
| 15 | Low | `dungeon_ack` accepts a gear id without a level | **Fixed** (logic94) |
| 16 | Low | `hercules_attest` writes a row per call, no rate limit | Not fixed (hercules91's area) |
| 17 | Info | Live database has functions outside the repo (`companion_*`, schema `companion`) | Not reviewable here |

### 1. High: the client is the authority for inventory, EXP, drachma and quest progress (BOUNDED, logic94)
`save_character_world` stores the client's world (items, gear, quests, flags, position) after removing the server-owned
fields; `report_progress` accepts the level, EXP and purse the client reports, bounded by per-character token buckets
(`private.progress_rate/cap`, `drachma_rate/cap`: e.g. level 1: 680 EXP/s and 171 drachma/s; level 100: 3,650 EXP/s and
920 drachma/s). Shop sales are computed in the page (`js/shops.js`). The anticheat (`ac_check_save`, `ac_flag`, rules)
detects and flags, it does not decide. Consequences for a modified client (before logic94): level 60 in ~25 minutes, minted
drachma inside the bucket, items added to the saved world up to the save-check allowance with at most an alert, quest
completion (and with it `job_advance`'s quest gate) by editing `world.quests`. Minted coins and items then move by trade
and bank.

**What logic94 did: hard rolling budgets per character** (`20261211140000_reward_budgets.sql`), on top of the old buckets:
- `private.reward_ledger` records every EXP and drachma gain the server accepted, and every reward the server paid out
  itself (a dungeon's EXP x3 and coins, so they never use up a budget). A report may add only what is left of the **hour's
  budget** and of the **day's** (10 x the hour's), at her current level. Past it the rest of that gain is refused (her
  level / EXP go as far as the budget reaches; the purse grows by the budget, the excess is dropped, not held), the answer
  carries `exp_rejected` / `drachma_rejected`, the page follows the server's numbers (as with every report), and the GMs
  get an alert (`exp_budget` / `drachma_budget`, medium, never a ban). GMs / ADMINs are not budgeted.
- **The numbers** (`online_config 'anticheat'`, tunable without SQL changes):

  | budget an hour | formula (x = level + `rw_ahead` 5) | level 1 | level 30 | level 60 | level 100 |
  |---|---|---|---|---|---|
  | EXP | `rw_exp_kills_h` 4,800 x (10 + 6x) + `rw_exp_need_h` 12 x need(x) | 234 k | 1.59 M | 4.75 M | 13.2 M |
  | drachmas | `rw_dr_kills_h` 6,000 x (2 + 1.2x) + `rw_dr_sales_h` 30 x drachmaPrice(x) | 61 k | 307 k | 586 k | 996 k |

  **How they relate to the honest maximum** (the game's own tables: `js/pacing.js`, `js/rpg.js lootFor`, `js/drops.js`,
  PROGRESSION.md): the game is built for ~300 kills an hour (level 100 in ~170 hours of hunting, `tests/pacing_sim.mjs`).
  The test counts a "fastest honest hour" with everything stacked at once: 1,000 kills an hour of monsters 5 levels over her
  (3x the design pace) x EXP_RATE .7 x potion 2 x night 1.3 x kill growth 1.4 x gear 1.2 x low-level 1.2, plus two of the
  richest quests (effort 2, x1.5 online, potion, gear) in the same hour. That hour is at most **0.85** of the EXP budget at
  any level (worst at level 1), and its drachmas (1,000 kills' coins x1.5 online x1.5 elites/luck + 30 sales of
  level-(L+5) pieces) at most **0.43** of the drachma budget. The anticheat's existing `exp_rate` alert (4,800 on-level kills
  + 6 bars an hour) sits under the EXP budget, so a GM hears of a fast character before anything is cut.
  **What a forged client can still do:** take the whole budget every hour: level 60 in ~1.2 hours of real time (was ~25
  minutes), level 100 in ~3 hours (was ~2), at most 10 such hours a day; it is flagged on the way.
- **Items and kit:** the save's per-character buckets (items 3,000 + 10/s up to 12,000 units; weapons/gear 60 + 0.5/s up to
  510 pieces, 20261211130000) now **cut**: what a save adds past them is taken back out of the stored world (a stack back to
  what fits; extra pieces off, the last ids first, a removed piece in her hand / worn goes back to what the previous save had)
  and `item_budget` / `kit_budget` (medium) alerts the GMs. The single-save checks and their severities are as before.
- **What the server owns outright:** dungeon rewards (rolled, granted, capped: #6), job advancement (`job_advance` writes the
  job, tier and level itself), the job refund (#7), the Water of Lethe, trades and the bank, the EXP potion window (#14).
- **Not owned by the server (by architecture), and why:** quest completion rewards and shop sales/purchases. Quest
  objectives and rewards live in the page (`js/quests.js`, ~1,800 lines of per-quest data; the BETA ONLINE quests in
  `js/online/jobquests.js`), and the inventory a sale takes from is the page's world, so a server `quest_complete` or
  `shop_sell` would still have to trust the page that the quest was done or the item owned; the budgets above bound both
  (a quest's EXP and coins, a sale's coins). Next steps if Roy wants more: (a) measure honest EXP/drachma per hour from
  `private.reward_ledger` and lower `rw_*` to ~2x the real top; (b) server-side kill credit from the shared-monster owner
  (`authority.js`), which would let the EXP budget shrink to the kills the server saw; (c) a server quest table (generated
  from `js/quests.js`, like `private.job_quest`) with a once-per-character `quest_complete` that pays the quest's EXP / coins.

### 2. Medium: a dungeon reward could be claimed by another character (FIXED)
`dungeon_ack` records the reward as `private.admin_grants` rows (items, gear, drachmas) for the winner's character.
`private.ac_grant_claim` took grants of ANY character (it only preferred the owner's), and `report_progress` pays a claimed
`drachma` grant straight into the purse. Another player who reported a purse jump bigger than their bucket at the right
moment took the winner's coins (and the winner's own report was then held and flagged). **Fix:** a `satchel` grant is
claimable only by its own character, unless a GM made it (`admin_grant_record`: ground, stable, or the GM's satchel, which
players pick up as before).

### 3. Medium: SECURITY DEFINER functions open to anon (FIXED)
Supabase grants every new public function to anon. The advisor listed 17. `forum_new_topic`, `forum_reply`, `forum_edit`,
`forum_delete`, `forum_mod` refused a signed-out caller inside (`NOT_SIGNED_IN`) but were reachable. **Fix:** a guarded loop
revokes EXECUTE from `anon` and `PUBLIC` on every public SECURITY DEFINER function except the 12 the signed-out screens need
(`login_email`, `username_status`, `legal_info`, `submit_bug_report`, `leaderboard_top`, the forum readers `forum_home`,
`forum_topics`, `forum_topic`, `forum_user`, `forum_ranks`, `forum_filter_words`, `forum_me`); whoever could run a function
through PUBLIC (authenticated, service_role) gets it by name first, so signed-in players lose nothing (tested: the
authenticated set is identical before and after). The loop also covers the live-only `companion_*` functions. The 12 that
stay are needed by design: sign-in and sign-up run before there is a session, the campaign's bug reporter has no account,
the website's forum and leaderboard are public. Each was reviewed: they return only public data (`forum_me` answers
`signed_in: false`; `login_email` see #5).
(2026-12-09) A 13th: `email_registered` (Roy 09.12, the "Sign in / Register" email step) says only whether an address has an
account; against enumeration it is rate limited per caller address (10 at once, then 1 per 6 s) and for everybody (120 at once,
then 2/s), RATE_LIMITED past that; the clients then show the password step with "Create an account" (never blocked).
The "124 executable by authenticated" WARN is how this project works (every rule is a SECURITY DEFINER RPC with its own
checks), not a defect; it stays.

### 4. Medium: the save check's item allowance renewed on every save (FIXED)
`ac_check_save` allowed `item_burst` (3,000) + `item_rate` (10/s) x seconds since the previous save, and 60 + 0.5/s pieces of
weapons/gear. A save one second after the last got the whole 3,000 again, and the server has no limit on how often a client
saves: a loop of saves added thousands of units a minute with no flag. **Fix:** each allowance is also a bucket kept per
character (`ac_save_state.item_credit` / `kit_credit`), filling at the same rate up to what one save could ever get
(burst + rate x `window_s`, i.e. 12,000 units / 510 pieces). Past the bucket: an `item_rate` / `kit_rate` flag at `medium`
(`via: bucket`, an alert to the GMs, never a ban). The single-save rule and its severities are unchanged, so an honest
player's saves are judged exactly as before. Still a detector, not a block (see #1).

### 5. Medium: `login_email` (anon) could be used to lock everybody out of the fallback sign-in (FIXED)
It returns an account's address only for the right password (timing equalized with a dummy bcrypt, so it does not reveal
whether a username exists), with 10 failures per username and 300 for everyone per 15 minutes. One machine trying 300 random
names locked the fallback (launcher-made accounts with a real address) for all players for 15 minutes. **Fix:** also 30
failures per client address per 15 minutes (`private.login_attempts.ip`, hashed), so the global cap needs many addresses.
It does not leak an address to anyone without the password. Accounts made in the game sign in with a derived address
(`username@<domain>`), i.e. directly at Supabase Auth: their brute-force protection is Auth's own rate limits and password
rules (see the settings list).

### 6. Medium: dungeon rewards can be farmed (FIXED, logic94)
`dungeon_beat` lets the stage step by one per call with no time between steps, `dungeon_boss('start')` works from any stage,
and `dungeon_hit`'s plausibility bucket allows a solo kill in about `boss_hp / rate` seconds. A modified client could repeat a
dungeon every few minutes. **Fix:** `dungeon_claim` pays at most `reward_cap.hour` (**4**) rewarded runs of one dungeon per
character in any hour and `reward_cap.day` (**12**) in any 24 hours (`online_config 'dungeons'`, tunable); past that it
answers `REWARD_CAP` and rolls nothing (the page says "You have had the most rewards this dungeon gives for now"). Another
dungeon still pays. Why 4 / 12: a run is ~10-15 minutes at the fastest (the stages plus a boss calibrated to ~7 minutes for a
full party, `ref_party` / `target_s`), so 4 an hour is about the fastest an honest party goes; 12 a day is three full hours
of one dungeon. GMs / ADMINs are not capped. The design's "no daily cap" (Documentation/dungeons/DESIGN.md) is replaced by
this one at Roy's request. Each reward the server rolls is also written to the reward ledger (#1) as paid by the server.

### 7. Medium: `job_refund` trusts the saved kit (FIXED for new characters, logic94)
The one-time "priest pays back skills of other jobs" (spec 17.4, for characters made before jobs) paid for every priced skill
found in the client-saved `world.hero.jobKit`. **Fix:** the migration stores a cutoff (`online_config 'job_refund_cutoff'`,
the moment it first ran). A character made after it is paid back only skills the server itself sold her
(`private.job_skill_learnt`, source `learn`, a fee), and at most the fee she paid. Characters made before it are the
pre-jobs beta characters the refund exists for; the server has no record of what they bought in the page then (those
purchases were never sent to it), so they keep the old rule (once per character, bounded by the price table and their
level). Residual: an old character that has not taken its refund yet can still name job skills it never bought, once.

### 8. Low: anonymous bug reports could block everyone's reports (FIXED)
`submit_bug_report` (anon, for the campaign) limited a signed-out sender by its fingerprint, which the caller makes up, and
everyone together to 150 an hour. **Fix:** a signed-out report also counts against its address (5 an hour), and signed-out
reports may fill at most 100 of the 150 (`bug_limits.global_anon`, default two thirds), so signed-in players can still report.

### 9. Low: `cave_kills_add` griefing (FIXED)
Any signed-in account could mark all 400 monsters of every cave dead for the cycle (15 minutes), emptying caves for players
who come in later. **Fix:** a per-account bucket (200 new kills at once, then 2 a second); more are passed over without an
error (the players inside still tell each other through the cave's channel).

### 10. Low: `rt_nudge` flood (FIXED)
A ping to any player's private channel with no limit (their page re-reads its social state each time). **Fix:** 30 at once,
then 1 a second per account; more are dropped silently (a nudge is only a hint).

### 11. Low: the client's address came from a header the client can write (FIXED)
`private.ac_ip_hash` took the first `x-forwarded-for` entry, which a client can set itself; the witness rule's "different
networks" check relied on it. **Fix:** `private.req_ip()` takes Cloudflare's `cf-connecting-ip` first, then `x-real-ip`, then
the old header; used by the witness check, `login_email` and bug reports. (If the live project does not forward
`cf-connecting-ip`, the behaviour is as before: UNVERIFIED on live.)

### 12. Low: witness bans (FIXED, logic94)
`ac_witness('vacuum')` banned when 3 independent witnesses agreed and the target's EXP rate was high; three cooperating
accounts could frame a fast but honest player. **Fix:** `private.ac_action` never turns a witness flag into a ban (whatever
the rules table says), the table's `vacuum` is `alert` and `witness_ban_kinds` is empty. The GMs get the alert; a GM confirms
with `admin_anticheat_confirm(flag id)` (chat: `/flags` now shows each flag's `#id`, then `/confirm <id>`), which writes a
`cheat` review and bans the account as the automatic ban did (until `/unban`, or `ban_minutes`).

### 13. Low: usernames are public (not fixed, by design)
`username_status` (sign-up form) and `forum_user` / forum posts show account usernames, which are also the sign-in name.
Combined with Auth's per-address limits this is the normal exposure of any sign-up form. Strong passwords and leaked-password
protection (settings list) are the mitigation.

### 14-17. Low / Info
- `exp_potion_boost` (**FIXED**, logic94): new doubled time needs an EXP potion in the satchel the server keeps
  (`characters.world`), and the server takes one out per 30 minutes granted (no rev change: the page took it from its own
  satchel already, and now tells the server before it saves). Telling the server again about a window already running (a
  reload, within 2 minutes of the server's clock) costs nothing. No potion: `refused: NO_POTION`, no doubled time. The 4-hour
  daily budget stays.
- `dungeon_ack` (**FIXED**, logic94): the gear id must have a level the server can read (`private.item_base_level`, every
  catalog base and named piece with its first level, generated by `tools/item_base_levels.mjs` from `js/catalog.js` /
  `js/weapons.js`; a catalog id at its base's own level has no `@L`), within the roll's level (-8 / +2), within the dungeon's
  loot-table levels (+-2), and of the roll's grade.
- `hercules_attest` inserts a row per call (pruned by age only). Belongs to the HERCULES stream; suggest a per-account rate.
- The live project has functions and a `companion` schema not in this repo (`companion_*`). They are not anon-executable
  (advisor) and #3's loop covers them for anon. They could not be reviewed; their source should be added to the repo.

## Settings Roy must change himself

**Supabase dashboard (project exyixhjorhrzunnrxqjs):**
1. Authentication > Policies (or Auth > Settings > Password security): turn ON **Leaked password protection** (the advisor's
   WARN), and set the **minimum password length** to at least 8 with letters + digits.
2. Authentication > Rate Limits: keep sign-in / sign-up / token refresh limits at the defaults or lower (they are the only
   brute-force guard for accounts made in the game); consider **CAPTCHA** (Auth > Attack Protection: hCaptcha or Turnstile)
   for sign-up and sign-in.
3. Authentication > Sessions: optionally a session time-box / inactivity timeout.
4. Run `upload-next-sql/logic92.sql` in the SQL Editor after the earlier pending ones, then `upload-next-sql/logic94.sql`
   (the reward budgets).
5. API settings: keep the `service_role` / secret key out of every client (it is only in the Edge Function secrets);
   rotate it if it was ever pasted anywhere else.

**GitHub (the game repo and the website repo):**
1. Settings > Branches: protect `master` (no force pushes, no deletion; require a pull request if more people get access).
2. Settings > Code security: turn on **secret scanning** and **push protection**, and Dependabot alerts.
3. Account: two-factor authentication on (and on the Supabase and Resend accounts).
4. Releases are signed with a key kept off the repo; keep it off any synced folder (OneDrive) shared with others.

## Tests
`tests/security_sql.mjs` (local Postgres with Supabase's grants): anon's exact function set, authenticated unchanged, forum
writers signed-in only, migration re-runnable, `login_email` per-address limit (and the forged header ignored), anonymous bug
report per-address limit, satchel grant ownership vs a GM's ground drop, the save bucket (5 quick saves of 2,500 units: alert,
no ban, the save kept), `cave_kills_add` cap.
`tests/reward_budget_sql.mjs` (logic94): the item level table is the game's; the fastest honest hour is under both hour
budgets at every level; an hour of honest-sized reports is never cut; reports past the EXP budget are cut to it (alert, no
ban), a server payout makes room, the budget comes back after an hour, an ADMIN is not budgeted; drachmas past the budget
are dropped, owed dungeon coins never; a save past the item / kit bucket keeps what fits; the 5th rewarded run of a dungeon in
an hour is REWARD_CAP; dungeon_ack's level / grade / loot-table checks; job_refund before and after the cutoff; a witness
'ban' only alerts and a GM confirms; the EXP potion is taken from the saved satchel.
