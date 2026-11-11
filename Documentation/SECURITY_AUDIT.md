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
| 1 | High | Inventory, EXP, drachma and quest state are client-authored | Not fixed (design); one loophole closed (#4) |
| 2 | Medium | Dungeon satchel grants (incl. drachmas) claimable by any character | **Fixed** |
| 3 | Medium | 17 SECURITY DEFINER functions open to anon, incl. forum writers | **Fixed** (12 stay, by design) |
| 4 | Medium | Save-check item/kit allowance renewed on every save | **Fixed** (bucket) |
| 5 | Medium | `login_email`: one machine could lock the sign-in fallback for everybody | **Fixed** (per-address limit) |
| 6 | Medium | Dungeon rewards can be farmed by a modified client | Not fixed (needs Roy's numbers) |
| 7 | Medium | `job_refund` pays for skills named in the client's saved kit | Not fixed (needs Roy's decision) |
| 8 | Low | Anonymous bug reports could fill the hourly cap for everyone | **Fixed** |
| 9 | Low | `cave_kills_add`: one account could empty every cave for a cycle | **Fixed** (rate limit) |
| 10 | Low | `rt_nudge` flood to any player | **Fixed** (rate limit) |
| 11 | Low | Client address taken from a forgeable header | **Fixed** (cf-connecting-ip first) |
| 12 | Low | Witness-based automatic bans can be steered by 3 colluding accounts | Not fixed (policy) |
| 13 | Low | Usernames (the sign-in name) are public: `username_status`, `forum_user`, forum posts | Not fixed (by design) |
| 14 | Low | `exp_potion_boost` does not check a potion was drunk | Not fixed (part of #1) |
| 15 | Low | `dungeon_ack` accepts a gear id without a level | Not fixed |
| 16 | Low | `hercules_attest` writes a row per call, no rate limit | Not fixed (hercules91's area) |
| 17 | Info | Live database has functions outside the repo (`companion_*`, schema `companion`) | Not reviewable here |

### 1. High: the client is the authority for inventory, EXP, drachma and quest progress (not fixed)
`save_character_world` stores the client's world (items, gear, quests, flags, position) after removing the server-owned
fields; `report_progress` accepts the level, EXP and purse the client reports, bounded by per-character token buckets
(`private.progress_rate/cap`, `drachma_rate/cap`: e.g. level 1: 680 EXP/s and 171 drachma/s; level 100: 3,650 EXP/s and
920 drachma/s). Shop sales are computed in the page (`js/shops.js`). The anticheat (`ac_check_save`, `ac_flag`, rules)
detects and flags, it does not decide. Consequences for a modified client: fast levelling inside the buckets (level 60 in
well under an hour), minted drachma inside the bucket, items added to the saved world up to the save-check allowance with
at most an alert, quest completion (and with it `job_advance`'s quest gate) by editing `world.quests`. Minted coins and items
then move by trade and bank.
**Why not fixed here:** the real fix is server-owned grants (kills, loot, shop sales and quest steps validated by the server),
which is a redesign of the online economy, and tightening the buckets changes how fast honest players progress (Roy's
pacing); both need Roy's decision and real play telemetry. What this branch does: closes the "every save gets the whole
allowance again" loophole (#4) and the grant theft (#2). Recommended next steps, in order: (a) measure honest EXP/drachma per
minute per level from `private.ac_exp_log` / `character_progress` and cut the buckets to that x 2; (b) a server `shop_sell`;
(c) server-side kill credit from the shared-monster owner.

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

### 6. Medium: dungeon rewards can be farmed (not fixed)
`dungeon_beat` lets the stage step by one per call with no time between steps, `dungeon_boss('start')` works from any stage,
and `dungeon_hit`'s plausibility bucket allows a solo kill in about `boss_hp / rate` seconds (a few minutes). The reward
(EXP, drachmas paid through a grant, items, a gear piece) is then rolled by the server. A modified client can repeat a
dungeon every few minutes. **Not fixed:** a minimum time per stage, a boss gate on the last stage, or a cap of rewards per
character per hour all change how dungeons feel; Roy should pick the numbers (the server log `private.dungeon_log` has the
real stage times to base them on).

### 7. Medium: `job_refund` trusts the saved kit (not fixed)
The one-time "priest pays back skills of other jobs" (spec 17.4, for characters made before jobs) pays for every priced skill
found in the client-saved `world.hero.jobKit`. Skills whose source is `oath` / `hall` are always kept by `job_kit_clean`, so a
modified client can name those of jobs it never took and be paid their campaign price once per character. Bounded (once a
character, by her level), smaller than #1's drachma bucket. **Recommended:** once Roy confirms all pre-jobs beta characters
were refunded, refuse it for characters created after the jobs launch (a one-line date check).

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

### 12. Low: witness bans (not fixed)
`ac_witness('vacuum')` bans when 3 independent witnesses (accounts 48 h old, level 10+, other party, other address) agree and
the target's own EXP rate is high. Three cooperating accounts can still frame a fast but honest player. Recommended: set the
witness kinds to `alert` in the anticheat rules (`online_config` 'anticheat', `ban_on` rules) so a GM confirms; Roy's policy.

### 13. Low: usernames are public (not fixed, by design)
`username_status` (sign-up form) and `forum_user` / forum posts show account usernames, which are also the sign-in name.
Combined with Auth's per-address limits this is the normal exposure of any sign-up form. Strong passwords and leaked-password
protection (settings list) are the mitigation.

### 14-17. Low / Info (not fixed)
- `exp_potion_boost` grants the doubled-EXP window (up to 4 h a day) without seeing a potion used: the inventory is the
  client's anyway (#1); the daily budget bounds it.
- `dungeon_ack` accepts a gear id whose level cannot be read (named catalog pieces have none), so the anticheat counts any
  such id as granted once. Low impact (one piece per reward, only affects flagging).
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
4. Run `upload-next-sql/logic92.sql` (this branch's migration) in the SQL Editor after the earlier pending ones.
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
