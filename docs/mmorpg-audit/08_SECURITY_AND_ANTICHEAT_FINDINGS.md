# 08 Security & Anticheat: FINDINGS

No exploit steps. Severity: Critical / High / Medium / Low / Info. Nothing was written to live. No cross-account data read, no unauthenticated write, and no privilege escalation path was found.

## Confirmed good (do not weaken)
RLS enabled everywhere; no direct table writes for client roles; all SECURITY DEFINER functions pin `search_path = ''`; service-only admin functions; roles DB-only with trigger guard; admin unlock rate-limited and logged; publishable key only in client; Realtime channels private with membership policies; chat/whisper only via server functions with masking and rate limit; append-only flag log; trade/bank serialized.

## S-01 (High, CONFIRMED) The server is not authoritative for inventory, quest state, EXP or currency
Same root as doc 02 P-01 and doc 07 I-01/I-02: `save_character_world` stores the client's world; `report_progress` accepts level/EXP/purse inside generous buckets (level 300 theoretically reachable in ~15 h vs 3,300 h design; 171 to 920 drachma/s allowed). This breaks the stated invariant "Authoritative Online rules cannot trust client-reported HP, damage, loot, currency or item ownership". Honest players are unaffected; a modified client is. Hercules does not change this (S-04). Priority: before any public/competitive launch or before trading/economy features are promoted.

## S-02 (Medium, CONFIRMED config / NOT MEASURED false positives) Automatic permanent bans rest on client-reported heuristics
Live rules ban (no expiry) for `item_count`, `equip_level`, `exp_blatant`, `item_rate` critical, `kit_rate` high/critical, `vacuum`, `drachma_held` high/critical. A legitimate edge (a refund or admin grant not recorded as a claim, a big boss windfall, a clock jump) could produce one. Mitigations that exist: GMs and admins exempt, grandfathering of items held before, `equip_confirm_s` 60 s, GM tools `admin_anticheat_unban/lift/review`, claims for dungeon/admin grants. Missing: a false-positive report from real play (only 1 low flag exists, so there is no data), and a test that replays honest sessions. Do not loosen; add measurement first.

## S-03 (Medium, CONFIRMED) Witness-based ban can be steered by colluding accounts
`ac_witness('vacuum')` bans when >= 3 independent witnesses (accounts >= 48 h old, level >= 10, not same party or IP hash) agree and the target's EXP in 10 min exceeds 300*(10+6L). Three cooperating older accounts on different networks can satisfy the witness count against an innocent fast-leveler (EXP condition is the only server-side fact). Reports are limited (1 per target per 300 s, 30/h). Fix direction: require a GM review for first witness-only bans (`ban_on` rule to alert for witness kinds), keep automatic flag. Reference: audit-c (monsters) for the vacuum detector.

## S-04 (Medium, CONFIRMED) Hercules is attestation by the client, not enforcement
`hercules_attest` (setup.sql:7247) stores what the client says (version, protocol, mode, up to 16 check names) and returns ok/min_version; no function reads it to allow or refuse play (grep over the final setup.sql). `ac_client_report` (integrity/devtools/debugger) is `low` and a cheating client simply does not call it. It protects the install path and gives GM visibility; do not count it as server trust. Not a defect (README says so) but must be stated in any marketing claim.

## S-05 (Medium, CONFIRMED) No block/ignore/report-player tools; invitations and whispers reach anyone by character name
Function inventory has no block, ignore or report function (live and repo). `friend_add`, `party_invite`, `guild_invite`, `whisper` accept any existing character name (`private.char_named`); spam is limited by `chat_take` and 20 pending invites per sender, not by the recipient's choice. Mutes exist only as staff/anticheat tools (`private.chat_mutes`). Doc 09 holds the social detail.

## S-06 (Low, CONFIRMED) `login_email` is anon-callable and has a global lockout
Takes a username and password and returns the sign-in address only for a correct password; failures are counted per name (10 per 15 min) and globally (300 per 15 min). Anyone can trip the global limit and block this fallback for everybody for 15 minutes. It is only the fallback for launcher-made accounts after the normal sign-in fails (`js/online/client.js signIn`). Also timing is equalized (fake bcrypt) so it is not a user-existence oracle, but `username_status` (anon) reveals whether a username is taken by design.

## S-07 (Low, CONFIRMED) Auth setting: leaked-password protection is off (advisor WARN)
Dashboard > Authentication > Policies. Setting change, no code. Sign-ups also need an invite code (`private.invite_gate`, 30 codes live).

## S-08 (Low, CONFIRMED) Anon bug-report and forum read surfaces
`submit_bug_report` is anon with a global cap (`bug_limits`): flooding fills the cap and blocks real reports (availability only; 5 reports live). `forum_*` reads are public by design.

## S-09 (Low, CONFIRMED) Any signed-in client can write to any `zone:*` Realtime topic and read `world` presence
Policies `so_rt_zone_write`, `so_rt_world_read`. Position/monster/loot messages are signed with the sender's registered key, so a client can only lie as itself; but the server has no say on what the signed message contains (shared monsters, ground loot, trade offers). Presence on `world` lets every signed-in account see who is online (character id, zone, slow state); there is no "appear offline". Cross-ref audit-b netaudit docs for volume and signature costs.

## S-10 (Low, CONFIRMED) `profiles_update_own` is a permissive UPDATE policy without a column list
Safe today only because the table grant is `UPDATE (gender)`. A future `grant update on public.profiles` would let a player set `is_admin` (though `is_admin()` also needs the admin character role). Keep the revoke in every migration; add a test that fails if the grant widens.

## S-11 (Info) Live DB has code outside the repo (companion schema)
See doc 02 P-04. Security-wise those functions are SECURITY DEFINER with empty search_path and ownership check (`companion.own`), and not executable by anon. Not reviewed beyond three bodies (`companion_enter`, `companion_task_finish`, `companion_bank_deposit_coins`).

## S-12 (Info) Edge functions run with verify_jwt = false
By design (documented); each authenticates itself. The service-role key is only inside the Supabase runtime for `chat-translate`.

## NOT VERIFIED / BLOCKED
Live exploitability of S-01 (not attempted by rule); Auth dashboard settings (email confirmation off per README, rate limits, CAPTCHA, SMTP); that Supabase Realtime enforces the private-channel policies as written under load; the `ac_ip_hash` source; whether the website/gh-pages repo exposes anything (out of scope); penetration test with a second disposable tenant (BLOCKED: none provided).
