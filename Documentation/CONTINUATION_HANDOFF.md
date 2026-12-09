# Continuation handoff

Read this first in a new session (with `CLAUDE.md`). Replace, don't append. Load other docs only for the task at hand.
**Last updated:** 2026-12-07 evening (checkpoint before a context clear, Roy's token-saving V3:
`/mnt/project-files/serpents-oath/token-engine-0512/SerpentsOath_LOW_TOKEN_ENGINE_V3.md`).

## Where things are
- Repo: `/home/claude/game` on `master` (no git remote). Task branches in worktrees `/home/claude/wt-<branch>`.
- Backup of every ref: `/mnt/project-files/serpents-oath/backup/repo-full.bundle` (`git bundle verify` OK; restore:
  `git clone repo-full.bundle game`). Refresh it after each merge batch.
- Client copy: Roy's Windows folder (see CLAUDE.md). He receives release zips, not git.
- Last published release: v1.061226, `BUILD_ROUND = 58` (`js/update.js`), built from 9d06a4ef. Upload folder:
  `/mnt/project-files/serpents-oath/upload-v1.061226/` (older: `upload-v1.031226/`). Launcher files for packaging: `upload-v1.251126/`.
- Release signing key: `/mnt/project-files/.keys/serpents-oath/private.pem` (use only by path via
  `launcher/tools/release.mjs finalize`; never print, copy or commit).

## IN FLIGHT, 09.12 15:45 Israel (if this session stopped mid-way, continue from here)
Roy's order (09.12): 1) finish everything, pack a new package (with SQL) for him to upload to GitHub; 2) on his PC, tidy the
game folder (DONE 09.12: backup\repo-full-0912.bundle verified, 5.3 GB of old files deleted on his approval, code updated
to master, `GITHUB UPLOAD\` is where every package goes, rule in CLAUDE.md); 3) then a tidy CLEAR.
Package v1.091226 (round 59, publish day 09.12) must contain, each on its own branch, NOT merged yet:
- `skillanim` (/home/claude/wt-skillanim): all 60 campaign skill effects in the approved CP-021 style (Roy: "exactly the
  style we want"); last commit d398c983, plus a pass making faint light/wind skills readable (may be uncommitted).
- `launcherwide` (/home/claude/wt-launcherwide): launcher window 16:9 instead of 3:2 (Roy: "wider rather than squarish"),
  verify the NEW logo in the setup splash/icons, launcher 1.8.0, new Setup.exe/Launcher.zip built to scratchpad l29/.
- `signin` (/home/claude/wt-signin) + site branch `site-signin`: one "Sign in / Register" step, email only; registered email
  -> password, unknown -> registration; username sign-in removed (the auto public name stays). New SQL function
  email_registered (rate limited) -> /mnt/project-files/serpents-oath/upload-v1.091226/1-signin-email.sql. Roy chose: in TODAY's package.
- Website (repo serpents-oath/serpents-oath.github.io, branch `site-0912`, worktree /home/claude/wt-site-0912): the PLAY FOR
  FREE 404 (latest release v1.061226 had no SerpentsOath-Setup.exe; Mac zips missing since v39); phones get no download,
  only "open the site on your computer" (Roy); news since 1.191126; wiki regenerated; stale numbers. Roy approves
  screenshots BEFORE any push to gh-pages.
Then: merge all into master, tests (divine_vfx 9/0, divine_paths 60/0, CHECK=1 camp_ttk2 197/0 hash 1433092162, launcher
node --test), bump BUILD_ROUND 59 / BUILD_VERSION '1.091226', pack with scratchpad pack59.sh (it now puts Setup.exe +
Launcher.zip INSIDE the upload zip: 14 files), Hebrew START-HERE.md, copy the package to Roy's PC
`GITHUB UPLOAD\v1.091226\` in <25 MB parts joined there + sha256, refresh the backup bundle (cloud + PC), rewrite this doc.
If a worktree is gone (container reclaimed), its committed work is in the newest bundle in
/mnt/project-files/serpents-oath/backup/; uncommitted work is lost and must be redone from the briefs above.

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

## OPEN WORK, 07.12 evening (read this before anything else)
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
