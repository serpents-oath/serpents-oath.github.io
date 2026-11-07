# 02 Persistence, Character Data & Recovery: CURRENT STATE

Audit of master a14f652 (branch audit-a). READ-ONLY. Live DB `exyixhjorhrzunnrxqjs` (eu-central-1, ACTIVE_HEALTHY, Postgres 17.11) was read with SELECT only. Evidence tags: EXISTS / PARTIAL / PLANNED / UNKNOWN. SQL line numbers refer to `server/supabase/setup.sql` (generated, `make-setup.mjs --check` = up to date); the owning migration is named next to it.

## 1. Where each kind of data lives (who is the authority)

| Data | Store | Written by | Authority | Status |
|---|---|---|---|---|
| Campaign progress (3 slots) | browser `localStorage` `serpents-oath-save-<n>` (+ claude.ai cloud copy only inside claude.ai host) | `js/save.js` | the browser | EXISTS. Online mode cannot touch these keys: `js/online/guard.js` (installGuard, blocks Storage.setItem/removeItem/clear for `serpents-oath-(save-*|active|player|slots|thumb-*)`) |
| Account | `auth.users` + `public.profiles` | Supabase Auth, `complete_profile` | server | EXISTS |
| Character row (name, slot 0-4, level, exp, hp, mp, drachma, jobs, active_job, lethe, alloc, appearance, rev) | `public.characters` | RPCs only (no table write grant to anon/authenticated, live-verified) | server for level/exp/drachma/jobs/alloc; client-trusted for hp/mp are not saved at all | EXISTS |
| "World" blob (position, `hero.items`, `hero.weapons`, `hero.gearOwned`, `hero.spare`, `hero.gear`, quests, flags, map) | `public.characters.world` jsonb (limit 262144 bytes) | `save_character_world` (setup.sql:9128, 20261114120000_staff.sql) every >=15 s, on leave, on `pagehide` (keepalive) | CLIENT. Server strips server-owned keys (level, exp, drachma, skills, alloc, hp, mp, jobs, activeJob, lethe, items.drachma, items.lethe_water) and cuts job kits to learned skills, then wraps with anticheat checks | EXISTS (client-authored) |
| Skills (non-job) | `public.character_skills` (rank 1-5, source) | server RPCs | server | EXISTS |
| Job skills / v2 points | `private.job_skill_learnt`, `private.v2_*` | `learn_job_skill`, `learn_v2_skill`, `respec_v2_skills` | server | EXISTS |
| Stats STR/DEX/INT/LUCK | `characters.alloc` | `allocate_stats` (rev-checked), `reset_stats` | server | EXISTS |
| Buffs | not persisted (HP/MP also not saved from play; see play.js header "Not yet") | | | EXISTS as design: buffs are transient |
| Equipment | inside the world blob (`hero.gear`, `hero.weapon`) | save_character_world | client | EXISTS |
| Shared bank (10 slots + coin vault) | `private.account_bank`, `private.account_bank_coins` | `bank_deposit`, `bank_withdraw`, `bank_take_drachma` (game); `companion_*` (app, deposit only) | server, advisory lock per account + character row lock + rev check | EXISTS |
| AFK / Companion | schema `companion.*` (afk, book, config, inv, items, ledger, ops, wallet) + 10 SECURITY DEFINER fns | `companion_*` public RPCs | server, idempotency keys (`companion.replay/remember`), ledger | EXISTS in LIVE only. The SQL is NOT in this repo (see FINDINGS P-04) |
| Character lease (game vs app) | `private.char_lease` (expires by itself) | `companion_enter/leave`; game refuses via `private.in_companion` in `rt_hello`, bank_*, | server | EXISTS |
| World position | inside world blob, `pos`; presence only in Realtime | | client | EXISTS. Not written at high frequency (saves are >=15 s apart by client MIN_GAP, `js/online/play.js`) |

## 2. The save path (online)
```
game (js/online/play.js onlineSession)
  save(rec)  --every >=15 s / leave / pagehide(keepalive)-->  rpc save_character_world(p_id, p_world, p_rev)
        server: lock row (for update), rev must equal (else STALE_REV), strip server-owned keys, job_kit_clean,
                update characters set world=..., rev=rev+1
                wrapper: staff_strip, private.ac_check_save (flags only, see doc 08)
  progress.js  --- rpc report_progress(level, exp, play_s, drachma, base, session) --> token bucket per character
```
* Optimistic concurrency: `rev`. A second window gets `STALE_REV`; `play.js` sets `stale = true`, toasts and stops saving (no overwrite). `report_progress` is NOT rev-checked (it is its own bucket).
* Trades/bank raise `rev` in the same transaction and the page "freezes" saving during a trade (`freeze`/`thaw` in play.js).
* Failure handling: a non-STALE error only does `console.warn('online save')` (play.js:114); the next save retries naturally; `pagehide` save is `keepalive` (browser caps body at 64 KB; world limit is 256 KB; live largest world today 8,556 bytes).

## 3. Atomicity inventory (what is transactional)
| Operation | Atomic? | Evidence |
|---|---|---|
| Trade (items + drachma, two characters) | YES. both rows locked in id order, rev checked, one transaction, idempotent (state done returns same view) | `trade_confirm` setup.sql:3328 (20261105120000_trade.sql) |
| Bank deposit/withdraw | YES. character row `for update`, `pg_advisory_xact_lock('bank:'||account)`, rev check, take+put in one function | setup.sql:9886/9903 (20261122120000_cross_job_skills.sql), `bank_put/bank_pull` |
| Bank coin vault to purse | YES. row lock + advisory lock; check constraint `drachma between 0 and 1e9` | `bank_take_drachma` setup.sql:9485 |
| Dungeon reward claim | YES, idempotent. PK(instance_id, character_id) + `on conflict do nothing`; ack idempotent via `acked_at` | `dungeon_claim` :11242, `dungeon_ack` :11269 |
| Reward to satchel after claim | NO. the page applies the reward to its own world then calls ack (two steps, client in the middle). Crash between is covered by `dungeon_pending` | js/online/dungeons/instance.js:14 |
| Skill/job purchase (drachma - price + learnt row) | YES, one function | `learn_job_skill` :9807 |
| Create/reorder character | YES. profile row locked "one create/reorder at a time"; unique(account_id,slot) DEFERRABLE, unique(name_norm) | setup.sql:3771, :403 |
| Delete character | single DELETE with name confirmation; HARD delete, cascades (see P-02) | setup.sql:386 |
| Quest rewards, shop buy/sell, drops, chest | NOT server operations online. They happen in the client and arrive through world blob + report_progress buckets | docs 07, 10 |

## 4. Schema integrity (live-verified)
* characters: CHECK drachma>=0, exp>=0, hp>=0, mp>=0, level 1..300, slot 0..4, lethe 0..1000, portrait <=41000 bytes; UNIQUE(name_norm); UNIQUE(account_id, slot) deferrable; FK account_id -> profiles ON DELETE CASCADE -> auth.users cascade.
* account_bank: PK(account_id, slot), slot 0..9, n>0, item id regex; account_bank_coins 0..1e9; trades FKs cascade.
* Social tables (friends, parties member ids, guild_members, social_invites) intentionally have NO FK to characters (20261029120000_social.sql header); functions "heal" lazily (`party_heal`).
* No `updated_at`-based history, no soft delete, no per-item instance table (items are counts / strings).

## 5. Backup and restore capability
* Region eu-central-1 (Frankfurt) CONFIRMED via `get_project`.
* Plan, daily backups, PITR: UNKNOWN. `server/README.md` says "one Supabase project (free tier)"; the tool cannot read plan or backup settings. Do not claim PITR. NOT MEASURED: see TEST_MATRIX T-R1 for the dashboard steps (Project Settings > Database > Backups).
* Repo-side rebuild: `server/supabase/setup.sql` rebuilds schema+functions but `Documentation/KNOWN_ISSUES.md` K1 says a second paste fails (rt_who return type), and the `companion` schema is not in it.
* Migration ledger: live `list_migrations` records only 9 versions (20261027...); the other ~47 repo migrations were applied via the SQL editor and are not tracked in `supabase_migrations`. Live function NAMES match the repo exactly for every public function the repo defines (139 of 139 present live; 0 missing); live has 10 extra public `companion_*` functions and 14 `companion.*` functions that the repo does not define (FINDINGS P-04). Body-for-body equality of the other functions is NOT VERIFIED (spot check: live `save_character_world` contains the `ac_check_save` and `staff_strip` wrapper, as the repo's final version does).

## 6. Baseline (real, 2026-11-07)
auth.users 4; profiles 4; characters 5 (max 2 per account); admin-role characters 1; characters.world bytes max 8,556 / avg 5,779; orphan rows after character deletes: character_progress 1, social_presence 1, party_members 1; negative item counts in any world 0; max rev 387; account_bank rows 0; bank coin rows 0; trades 0; dungeon_rewards 0; anticheat flags 1 (pos_jump/low); kicks 0; invite_codes 30; hercules attestations 14; bug_reports 5. The live game has therefore almost no exercised history of bank/trade/dungeon: those code paths are tested only by repo tests, not by live data.

## 7. Risks to other modes
* Campaign: independent (local only); no server dependency. A browser-storage wipe is unrecoverable (no export/backup UI was found; NOT VERIFIED beyond `js/save.js` header).
* Launcher/Hercules: not on the persistence path. See audit-b docs for reconnect/launcher.
* Companion: shares the character lease and bank; its SQL lives outside this repo.
