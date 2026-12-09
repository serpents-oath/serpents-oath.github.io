# Continuation handoff

Read this first in a new session (with `CLAUDE.md`). Replace, don't append. Load other docs only for the task at hand.
**Last updated:** 2026-12-09 night (checkpoint before Roy's CLEAR; token-saving V3:
`/mnt/project-files/serpents-oath/token-engine-0512/SerpentsOath_LOW_TOKEN_ENGINE_V3.md`).

## Where things are
- Repo: `/home/claude/game` on `master` (no git remote). Task branches in worktrees `/home/claude/wt-<branch>`.
- Backup of every ref: `/mnt/project-files/serpents-oath/backup/repo-full-0912.bundle` (and the same file on Roy's PC in
  `SerpentsOath\backup\`). Restore: `git clone repo-full-0912.bundle game`. Website repo backup: `backup/site-0912.bundle`.
  Refresh after each merge batch. (Older: repo-full-0712.bundle, repo-full.bundle.)
- Client copy: Roy's Windows folder (see CLAUDE.md). He receives release zips, not git.
- Last published release: v1.061226, `BUILD_ROUND = 58` (`js/update.js`), built from 9d06a4ef. Upload folder:
  `/mnt/project-files/serpents-oath/upload-v1.061226/` (older: `upload-v1.031226/`). Launcher files for packaging: `upload-v1.251126/`.
- Release signing key: `/mnt/project-files/.keys/serpents-oath/private.pem` (use only by path via
  `launcher/tools/release.mjs finalize`; never print, copy or commit).

## STATE AT THE CLEAR, 09.12 night (read first; replaces everything below that says "not merged")
Merged into master (all done and tested): skillanim (all 60 campaign skill effects in realistic element matter, Roy:
"exactly the style we want"; divine_vfx 9/0, divine_paths 60/0, CHECK=1 camp_ttk2 197/0 hash 1433092162), launcherwide
(launcher 1.8.0: window 16:9, Updates panel level with the clip, darker backdrop, status line in the footer, LEARN MORE in the
title bar, floating CAMPAIGN/ONLINE buttons), signin (one "Sign in / Register" step with the email only; unknown email ->
registration; username sign-in removed; new SQL function `email_registered`, migration 20270104100000; launcher tests green).
NOT built, NOT published: package v1.091226 (round 59). Master still says `BUILD_ROUND = 58`, `BUILD_VERSION = '1.061226'`.
FIRST THING TO DO next session, in this order:
1. **Find the launcher build tools.** `launcher/build/build-launcher-win.sh` needs `exe-build` (Electron win32 zip cache,
   `tools/node_modules/resedit`, `src/patch_exe.js`), expected at `/mnt/project-files/medusa-game/exe-build`, which does NOT exist
   in the cloud or in Roy's `SerpentsOath` folder. Ask Roy where it is (maybe a `medusa-game` folder on his PC; request access
   with device_request_folder_access) or rebuild the tools (official Electron v43.7.11 zip + resedit; rewrite patch_exe.js:
   exe icon from launcher/app/icon.ico + version info; then build/harden.mjs win-integrity). Roy chose "wait for build":
   nothing ships until launcher 1.8.0 (Setup.exe + Launcher.zip) exists. Do not merge a launcher version bump into a package
   that carries the old 1.7.9 Setup.exe (the manifest would advertise a launcher that does not exist).
   Scratch: new setup/zip go to scratchpad `l29/`; `pack59.sh` (scratchpad, may be gone) = pack58.sh with Setup.exe +
   Launcher.zip INSIDE the upload zip (14 files); recreate from CLAUDE.md "Release" + `launcher/build/make-release.sh`.
2. Bump `BUILD_ROUND` to 59 and `BUILD_VERSION` to `1.` + DDMMYY of the day Roy publishes (Israel time), tag `v1.DDMMYY`.
3. Package into `C:\Users\roybn\OneDrive\Desktop\רועי\SerpentsOath\GITHUB UPLOAD\v<version>\` on Roy's PC (rule in CLAUDE.md;
   files >25 MB in parts, joined there, sha256 checked) and a copy in `/mnt/project-files/serpents-oath/upload-v<version>/`:
   game zip, `1-signin-email.sql` (already written, in `upload-v1.091226/`), Hebrew START-HERE.md (what is new since
   v1.061226: skills v4, launcher, sign-in; he runs the SQL, then publishes). Sign with `release.mjs finalize` using the key by path.
4. The Mac download on the site points at release v38 (Roy chose "Keep v38").
Website (repo `serpents-oath/serpents-oath.github.io`, branch `site-0912` in `/home/claude/wt-site-0912`, backup in
`backup/site-0912.bundle`): NOT pushed. Contains: PLAY FOR FREE 404 fix (links pinned to releases that carry the files),
no downloads on phones (message instead), news for 1.201126..1.091226, wiki regenerated, corrected numbers, and the email-first
sign-in merged in. Screenshots: `/mnt/project-files/serpents-oath/site-0912/` and `signin-0912/`. Roy has seen them; he must
approve before anything is pushed to `gh-pages` (the live branch). The site's sign-in needs Roy to run `1-signin-email.sql`
first (clients fall back gracefully until then). Questions left for Roy: "click Install" wording in step 2, "12 weapon kinds",
Mana/LV labels on campaign skill cards on the wiki.
Questions left for Roy about the launcher: error/retry buttons stay above CAMPAIGN while the status text is in the footer;
footer version text no longer centred; the uninstaller's header picture is still the OLD logo (exe-build assets/header.bmp is
outside the repo; offer to redraw from launcher/build/brand/). Roy's PC folder (done 09.12): backup\ with the bundle, 5.3 GB of old
files deleted on his approval, code reset to master; `GITHUB UPLOAD\` does not exist yet (create with the first package).
Old accounts that only ever signed in by username (made-up `@players.serpents-oath.invalid` address) can no longer sign in to
the launcher/site by username: unknown how many exist; decide with Roy.
Stutter test (V-Sync On) and icon v3 verdict are still unanswered by Roy (see below).

## AFTER THE CLEAR: Roy's open topics (09.12; when he asks "what is open", list these first)
- **Game protection against hackers, at the data level (Roy 09.12, to do after the CLEAR).** His words: "we need to think
  about the whole topic of protecting the game against hackers, not anti-cheat, but really at the DATABASE level etc.: what
  can and cannot be changed in the game's files etc. We never talked about it." Scope to cover with him: what the client may
  decide vs what the server must decide (every reward, item, coin, EXP, drop, trade, skill point and stat written only by
  server functions, never by direct table writes); Supabase RLS on every table and every RPC's checks (SECURITY DEFINER,
  inputs, rate limits); what a player can change in the installed files (the launcher's signed manifest and HERCULES check
  the files before launch, but the client is still the player's: anything trusted from it can be forged); save files of the
  campaign (local, editable: acceptable or not?); the anon key's reach; account enumeration by the new email-first sign-in;
  secrets that must never ship. Start with an audit report (no live DB writes; schema changes as SQL files Roy runs).

## OLDER OPEN WORK, 07.12 evening (items 1 and 4 are DONE, see the state above)
Master (e8ab41b7 + this doc) is far ahead of the published v1.061226 and holds, all CAMPAIGN ONLY, online hash 1433092162 unchanged:
auto-equip + no mobility slot + Charge from chapter 2; first skill picked at the start (no temple skill); K window like online;
difficulty picker floating/blurred; temple texts "draughts"; hit feel (`js/camphit.js`); combat (skill cd and stamina x.7, roll half
price, no charged blow, guard stands still, a blow ends the run, sword on her back in dialogue: CAMPAIGN_SKILLS.md section 9);
boss HP re-fit (`campttk.js BOSS_K`, camp_ttk2 CHECK=1 197/0); the Greek pick card (`js/divine/cards.js`, one look, confirm UNDER
the card, Medusa emblem on the back, 3D turn, synthesized sounds `js/divine/cardsfx.js`); 60 hand-drawn emblems v3
(`js/divine/art_svg.js`; small icons `js/divine/icons.js` regenerated by `tools/divine_icons_svg.mjs`, rerun after any drawing
change); skill effects on the online glow machinery (`js/divine/glowfx.js`, `choreo.js`, `vfxshapes.js`, `vfx.js`);
`tests/motion_even.mjs`, `tests/divine_vfx.mjs`, `js/gpuq.js` probe.

1. **Skill animation, waiting for Roy's tuning.** He wants the SCALE and exaggeration of the 06.12 skillvfx version with
   realistic graphics. One showpiece is done and NOT merged: branch `skillanim` (a071ba21), CP-021 The Last Fire with
   `js/divine/flames.js` (instanced flame tongues). Pictures: `/mnt/project-files/serpents-oath/shots-0712/anim/one-cp021*.{png,gif}`.
   Roy said: "do one skill, we get aligned, then run on all the rest". After his notes: tune CP-021, then apply to all 31
   shapes / 60 skills (brief in CAMPAIGN_SKILLS.md sections 11-12), merge. Not measured: GPU cost on his PC (3440x1440, 4x MSAA).
   Seen while measuring: the engine's damage-number sprites add up to ~128 draws in a big cast (over the 100 rule); not fixed, not reported to Roy yet.
2. **Icons v3, waiting for Roy's verdict.** Rules he set: sword only straight up / down / left / right, or no sword when the
   content carries the icon; sword and effect as one piece; motif inside the circle. Sheet:
   `/mnt/project-files/serpents-oath/card-art/icons/sheet-60-v3.png`. Weakest: CP-004, CP-037, CP-006, CP-024.
   Paid image generators are out (Canva quota gone, OpenAI/Blender cost money); the icons are drawn in code.
3. **Stutter.** Motion is even at every frame rate (measured). Cause inferred: launcher rounds 50-51 (14-15.11) cut real V-Sync
   and defaulted V-Sync off, so 187 fps on a 144 Hz panel. Roy chose "Test first": he must set Settings > Display > V-Sync On,
   play a minute and report; then decide whether launcher 1.7.8 restores real V-Sync (`launcher/app/main.js:72`). Nothing changed yet.
4. **Second package not built.** Roy has not asked yet. When he does: bump `BUILD_ROUND` to 59, version = 1.DDMMYY of the day he
   publishes, adapt scratch `pack58.sh` logic (make-release, launcher files from `upload-v1.251126/`, `release.mjs finalize/verify`),
   rewrite START-HERE.md with everything above, refresh the bundle.
5. Unanswered by Roy: "10% slowmo" meaning (implemented as time x0.12 for 0.15 s on the combo finisher); red hit flash strength.
6. Tests that cannot run here: `tests/hitreact.mjs` (needs a static server the permission system refuses to start).
   Known old failures: hudbar save/load, difficulty D19.
7. Finished worktrees can be removed with `git worktree remove` (wt-autoequip, wt-cards, wt-combat, wt-diffui, wt-diffui2,
   wt-firstskill, wt-hitfeel, wt-stutter, wt-stutter2, wt-templetext, wt-skillicons, wt-skillvfx); keep wt-skillanim.
Conventions with Roy: replies in Hebrew, gender-neutral, each line starting with RLM; the game addresses Val in the feminine;
decision cards in English; the thread hit the attached-files cap, so files go as markdown links.

## Campaign state on master (Roy, Dec 2026; all CAMPAIGN ONLY, online unchanged)
- Difficulty tiers MORTAL/HERO/DEMIGOD/TITAN (`js/campdiff.js`).
- Skills cost stamina only, no mana potions or bar (`js/campsta.js`).
- No player levels or EXP: hidden power by chapter (`js/campttk.js` POWER/powerFor/syncPower, `gateLevel`);
  items and quests read "Unlocks after chapter N" (`js/reqword.js`); after chapter 20 everything opens.
  EXP potions become 400 drachmas. Monster levels still shown.
- Boss lengths (model): HERO Kampe ~5 min .. ch19 ~9.5, Zeus HERO 20 / DEMIGOD ~22 / TITAN ~24-25; 5-7 blows per
  regular monster. Model and checks: `tests/camp_ttk2.mjs` (CHECK=1 includes the online hash).
- 60 campaign weapons and 60 sets (`js/campgear*.js`, generated by `tools/campgear_data.mjs`), Mimic cave.
- Online: small rowing boats removed. See-through only when >70% of her (from the feet) is hidden (`js/seethru.js`).

## Merged on 05-06.12 (in package v1.061226, round 58, not yet published)
- Divine Paths: the campaign skill system (`js/divine/`, doc `Documentation/CAMPAIGN_SKILLS.md`): 60 CP skills, a draft
  card pick before chapters 2-20, loadout (5 active, mobility slot replacing roll, 4 passive), chapter reward = that
  chapter boss's own move. No skills in campaign shops; old skill quests give drachmas/relics. Icons inlined
  (`tools/divine_icons.py` -> `js/divine/icons.js`; the release ships no loose images).
- Side quests (`js/sidequests*.js`): 23 between chapters, 19 post-game, keepsakes, titles, hound and shelf props.
- Hide all UI (`js/hideui.js`, Settings > Display), campaign and online.
- Black Knight scene faster, ring 30% smaller; dialogue camera keeps the approach side (online too).
- Package: `/mnt/project-files/serpents-oath/upload-v1.061226/` (zip + START-HERE.md, no SQL). Build script:
  scratchpad `pack58.sh` (make-release, then the 25.11 launcher files, finalize, verify).

## Next
1. Roy publishes v1.061226 (rename + rebuild if he publishes on another day); then delete `upload-v1.031226`.
2. Divine Paths follow-ups: production art/animation per skill, real playtime of boss lengths.
3. Open questions to Roy (unanswered): borderline foods; raising archer/rogue skill_pct; weapon-swing changes
   campaign-only?

## Known test noise (fails on master too)
hudbar save/load, nopause online click, settings_v2 (4), shift_run (2), r33_ui, readability (13), fade77 "local",
shop phone-tap. `tests/pick.mjs --run` must not run inside `flock /tmp/chrome.lock`.
