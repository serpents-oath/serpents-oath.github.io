# GM / admin commands: audit and build (gmcmds, Roy 19.11)

Roy 19.11: "many things in /cmd do not work! SPECIAL EVENT - NOT BUILT YET??? why? build it. Can't I do JOB? Can't I do
SKILLS and get everything? If you are ADMIN you should not have to do it every time you enter the server: it is kept
forever. ADMIN is a job of its own that can use every weapon and every skill as it likes."

Every one of the 157 commands of the registry (`js/online/gmcmd/registry.js`, mirrored in `private.gm_commands`) was
checked against the server (`gm_run` in `20261214100000_gm_commands.sql` and the later migrations) and the page
(`js/online/gmcmd/index.js`, the older chat commands in `js/admindrop.js` and `js/online/staff.js`). The full reference
table stays in `Documentation/GM_COMMANDS.md`; this file is the audit and what changed.

## What was wrong

1. **Every admin command failed after each entry.** `private.gm_level` gave 5 only when `profiles.is_admin` was set, and
   only `/admin <code>` set it; entering the world again (or another character) cleared it. So `/level`, `/item`,
   `/givedrachma`, `/setstat`, `/hpmp`, `/getacc`, `/drop`, `/code`, `/commandstatus`, `/auditcommand`, `/showsessions` and
   the rest answered FORBIDDEN until the code was typed again. Fixed: an ADMIN character is admin as soon as it is played.
2. **Not built**: `/specialevent` (reserved for a Tartarus event that does not exist), the event commands, the rate
   commands, `/job`, `/warpmap`, `/servermessage`, `/checkdmg`; there was no command that gives every v4 skill.
3. **ADMIN's hands and skills**: the staff bypass let an admin wield anything, but the level-70 grips (two one-handers,
   two daggers) and the WEAPONS 200 hand rules (dual two-handers, the wizard's orb / book) still asked for the job, and the
   v4 skills window showed only the active job's skills.

## What was done

Server, one migration: `server/supabase/migrations/20261224100000_gm_admin_events.sql` (re-runnable; `setup.sql`
regenerated):

- **Admin always**: `public.is_admin()` and `private.admin_for()` read the character's role only; entering the world with
  an ADMIN character sets `profiles.is_admin` (any other character clears it, as before); `admin_unlock` answers yes on an
  ADMIN character without comparing a code (no try counted), NOT_ALLOWED elsewhere; `admin_lock` leaves an ADMIN character
  admin. The role itself is still set only by the owner in the database. A NORMAL or GM sibling is unchanged.
- **Special events** (the rate events; since specialevents, Roy 19.11, `/specialevent` itself is the list of special events
  and the rate events start with `/startevent`: `Documentation/SPECIAL_EVENTS.md`): `private.gm_events` and `private.gm_event_cmd`; `/specialevent`, `/startevent`, `/endevent`,
  `/eventcancel`, `/eventforceend`, `/startmapevent`, `/stopmapevent`, `/exprate`, `/droprate`, `/mesorate`,
  `/bossdroprate`. A start needs confirmation; every start / end is audited (gm audit chain + `admin_log`) and announced
  (`gm_event` on `chat:global`). The server's own EXP and drachma limits and the world-save budgets (`progress_rate`,
  `progress_cap`, `drachma_rate`, `drachma_cap`, `rw_hour`) are multiplied by the running event, so the anticheat follows.
- **/job** `<job> [tier] [path] [--to name]` (admin): `private.gm_set_job` (the outgoing job written back, the new job at the
  character's level / EXP); the page saves and enters the world again to load it (a target's page too).
- **/skills** `[all | mine | <job>] [--to name]` (GM for oneself, admin for another): every v4 skill (tier 1+) of the job(s)
  learnt for free (`private.job_skill_learnt`, source 'admin'); the page adds them to the kit at once. `/skill` (the older
  command) now also runs `/skills all`.
- **/warpmap** (`/warparea`): every online player of the caller's zone (at most 50) summoned to the caller (confirmation).
- **/servermessage**: an announcement shown in every chat and as a toast across the screen.
- **/checkdmg**: the caller's own damage numbers (page only).
- `/eventstatus` lists the running special events.

Client: `js/online/gmcmd/events.js` (new: follows the events, multiplies EXP, drachmas, item drops and boss spoils of a kill
while one runs; a zone event only in that zone), `index.js` (the answers, the server's `job` / `skills` / `gm_event`
messages, the big notice), `strings.js`, `dev.js` (the test stand-in), `registry.js`; `js/admindrop.js` (`/admin` says admin
is permanent, no code asked); `js/online/staff.js` (`/skill` + `/skills all`); `js/online/jobarms.js` and
`js/weapons200/hands.js` (an admin's grips ignore the job and the wizard's path); `js/skillsv4/online.js` (an admin's skills
window lists every owned v4 skill of every job, at tier 5).

## Still not built, and why

- `/buff`, `/buffmap`, `/debuff`: buffs live only on each player's page; a server-sent buff needs a buff list the server
  keeps and checks, so a staff buff cannot be faked by a player.
- `/face`, `/hair`: the appearance is chosen at character creation; changing it needs a server path that writes
  `characters.appearance` and redraws the avatar on every page.
- `/killall`, `/cleardrops`, `/mobskill`, `/bomb`, `/spawnwave`: the shared monsters are run by one page per zone
  (`authority.js`), not by the server; these need a message the authority page obeys and the other pages follow.
- `/startquest`, `/completequest`, `/resetquest`: quest state is in the player's saved world, written by the page; a staff
  change needs a server-side quest path first. `/questrate`: quest EXP is EXP, so `/exprate` covers it.
- `/resetskill`: the v4 refund path (`skills_v4_sync` refund) is once per character; a staff reset needs its own refund.
- `/clearslot`: the satchel is saved by the page; removing items needs a server-side path.
- `/hide`, `/unhide`: needs a change in the realtime layer every player runs.
- `/debug`: no diagnostic toggles exist to switch.
- By design (never in production): `/itemvac`, `/forcevac` (what the anticheat flags), `/killmap`, `/warpworld`, `/dcall`
  (too dangerous), `/bossphase`, `/testloot`, `/testpq`, `/arenareset`, `/devtest` (staging only), `/setgmlevel`, `/set`
  (owner, SQL), `/iplist` (addresses are never shown), `/night` (the clock is the server's, shared by everyone).
- `/eventforceend` is an alias of `/endevent` kept at the owner's level (6), so in the game it answers FORBIDDEN; `/endevent`
  is the admin's way.

## Every command

"Before" / "Now": on, off, n/a (not applicable). "Least role" as the registry stores it (GM = levels 1-3, admin = 4-5).

### Built in gmcmds (17)

| Command | Least role | Before | Now | What it does here (and the reason, when it does not run) |
|---|---|---|---|---|
| `/job` | admin | off | on | Set a character's job and its tier (the wizard's calling from tier 2). The outgoing job is kept; the page re-enters the world to load the new one. |
| `/skills` | GM | new | on | Every skill (the new skills, every tier) of every job, or of one job, learnt for free. Giving them to another character is an admin's. |
| `/checkdmg` | GM | off | on | Your damage numbers now: the weapon as held, power, crit, attack speed, guard. |
| `/warpmap` | admin | off | on | Summon every player of your zone (up to 50) to where you stand. |
| `/warparea` | admin | off | on | The players of your zone to you: /warpmap. (alias of /warpmap) |
| `/specialevent` | admin | off | on | (gmcmds built it as the rate event below; since specialevents, Roy 19.11, it is the special events' list: Documentation/SPECIAL_EVENTS.md.) The special events (Tartarus, the Golden Goose): with no words, the list in a window; with an event's name: start it now. |
| `/startevent` | admin | n/a | on | A rate event for the whole server: EXP, drops, drachmas or boss spoils x1.1 to x5 for a time (default 60 minutes), announced to every player. Off ends it; with no words: what runs. (an alias of /specialevent in gmcmds; a command of its own since specialevents) |
| `/endevent` | admin | n/a | on | End the server-wide special events (of one kind, or all). |
| `/startmapevent` | admin | n/a | on | A special event for your zone only (the players standing in it). |
| `/stopmapevent` | admin | n/a | on | End your zone's special events. |
| `/eventcancel` | admin | n/a | on | Cancel the special events: /endevent. (alias of /endevent) |
| `/eventforceend` | owner (SQL) | n/a | on | End every special event at once: /endevent. (alias of /endevent) |
| `/servermessage` | admin | off | on | An announcement every player sees as a banner and in the chat. |
| `/exprate` | admin | off | on | The EXP multiplier for everyone for a time (a special event of EXP; 1 ends it). |
| `/mesorate` | admin | off | on | The drachma multiplier for everyone for a time (1 ends it). |
| `/droprate` | admin | off | on | The drop multiplier for everyone for a time (1 ends it). |
| `/bossdroprate` | admin | off | on | The boss spoils multiplier for everyone for a time (1 ends it). |

### Fixed (17)

| Command | Least role | Before | Now | What it does here (and the reason, when it does not run) |
|---|---|---|---|---|
| `/level` | admin | on | on | Set a character's level (1 to 300); the stat points follow the level. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/setstat` | admin | on | on | Set one spent stat (str, dex, int, luk, vit, hp, mp, spd) of your character, inside its level's points. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/hpmp` | admin | on | on | Set your current health and mana, clamped to your maxima. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/skill` | GM | on | on | Every skill of every job learnt, for your own character. Now also learns every v4 skill of every job on the server (/skills all). |
| `/code` | admin | on | on | A campaign code (MAX, 10, UNDEAD, CD, MAP...), each asked of the server. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/admin` | GM | on | on | An ADMIN character is admin always, from the moment it enters the world (no code). /admin says so; the old code still answers yes there. Was: had to type the code at every entry; now an ADMIN character is admin at once ("/admin off" leaves it on). |
| `/item` | admin | on | on | Give an item from the catalog straight into a satchel: yours or a named player's. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/drop` | admin | on | on | Drop any item at your feet by name (the older admin command). Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/proitem` | admin | on | on | An enhanced piece: /drop with a grade and a level. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/givedrachma` | admin | on | on | Add drachmas to a purse on the server: yours or a named player's (1 to 1,000,000). Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/givems` | admin | on | on | Legacy name for the soft currency: here it is the drachma. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/eventstatus` | GM | on | on | What runs now: the special events (with their time left), the countdown and the open party dungeons. Was: "Tartarus not installed"; now lists the running special events. |
| `/timerall` | admin | on | on | A countdown every online player sees, ending at the server's time (5 seconds to 1 hour). Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/getacc` | admin | on | on | A player's status, nothing private: character, level, role, online, banned, muted. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/commandstatus` | admin | on | on | The command system's health: registry counts, environment, rate limits, the last day's results, the audit chain. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/auditcommand` | admin | on | on | The latest audited commands, redacted (names, never account ids or addresses). Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |
| `/showsessions` | admin | on | on | How many players are online now, per zone. Counts only. Was: FORBIDDEN until "/admin <code>" was typed after each entry; now runs for an ADMIN character at once. |

### Worked before, unchanged (35)

| Command | Least role | Before | Now | What it does here (and the reason, when it does not run) |
|---|---|---|---|---|
| `/cmd` | player | on | on | The command browser: every command you may use, with search, usage and examples. |
| `/w` | player | on | on | Whisper to one player. |
| `/r` | player | on | on | Answer the last whisper. |
| `/help` | player | on | on | The short list of chat commands (the older help line). |
| `/ignore` | player | on | on | Stop seeing a player's chat lines and whispers. |
| `/unignore` | player | on | on | See a player's lines again. |
| `/ignored` | player | on | on | The players on your ignore list. |
| `/maxstat` | admin | on | on | Every stat at its maximum: the older /max. |
| `/max` | GM | on | on | Level 300 and every stat at its maximum, for your own character. |
| `/maxskill` | admin | on | on | Every skill learnt: the older /skill. |
| `/heal` | GM | on | on | Full health and mana: yours, or a named player's. |
| `/healperson` | GM | on | on | Heal a named player: /heal <name>. |
| `/healmap` | GM | on | on | Heal every player the server sees in your zone (at most 50). |
| `/recharge` | GM | on | on | Your mana full and every skill cooldown cleared. |
| `/angel` | GM | on | on | The staff-only Seraph set, worn at once. |
| `/search` | GM | on | on | Search the game's own catalogs: items, monsters, bosses, places and commands. |
| `/spawn` | GM | on | on | Spawn a monster from the bestiary beside you (at most 10); it leaves by itself after 10 minutes. |
| `/kill` | GM | on | on | Strike a named PLAYER down (the older staff command). It does not target monsters. |
| `/warp` | GM | on | on | Teleport yourself to a named place or to world coordinates, onto safe ground. |
| `/tp` | GM | on | on | The older teleport: a point, the map's click mode, summon a player, or go to one. |
| `/warpto` | GM | on | on | Teleport yourself to a player. |
| `/warphere` | GM | on | on | Bring a player to where you stand. |
| `/whereami` | GM | on | on | Your place, zone and coordinates. |
| `/pos` | GM | on | on | Your coordinates, height and facing. |
| `/inmap` | GM | on | on | The players the server sees in your zone (names and levels only). |
| `/mapplayers` | GM | on | on | How many players are in each zone, or who is in a named zone. |
| `/notice` | GM | on | on | An announcement to every online player, sent by the server under your name. |
| `/ban` | GM | on | on | Ban a player's account for some minutes, or for good, with a reason. Staff are never banned. |
| `/unban` | GM | on | on | Lift a ban (the older command: a character's name or a username). |
| `/bans` | GM | on | on | Who is banned now. |
| `/flags` | GM | on | on | The anticheat's latest flags. |
| `/confirm` | GM | on | on | Confirm an anticheat flag by its number: the account is banned. |
| `/dc` | GM | on | on | Take a player out of the online world for one minute (a one-minute ban: the game's only server-side disconnect). |
| `/mute` | GM | on | on | Mute a player's chat and whispers for some minutes (1 to 10080). |
| `/unmute` | GM | on | on | End a player's mute. |

### Still off (not built), with the reason (33)

| Command | Least role | Before | Now | What it does here (and the reason, when it does not run) |
|---|---|---|---|---|
| `/resetskill` | admin | off | off | Reset a character's skill points through the respec path. Planned, not built yet. Nothing runs. |
| `/buff` | GM | off | off | Apply an approved buff to a target. Planned, not built yet. Nothing runs. |
| `/buffmap` | admin | off | off | Apply a buff to everyone in the zone. Planned, not built yet. Nothing runs. |
| `/debuff` | GM | off | off | Apply a controlled debuff. Planned, not built yet. Nothing runs. |
| `/face` | admin | off | off | Set a character's face. Planned, not built yet. Nothing runs. |
| `/hair` | admin | off | off | Set a character's hairstyle. Planned, not built yet. Nothing runs. |
| `/itemvac` | GM | off | off | Collect nearby drops from afar. Disabled: pulling loot or monsters from afar is exactly what the anticheat flags. |
| `/forcevac` | admin | off | off | Force-collect every drop in the map. Disabled: pulling loot or monsters from afar is exactly what the anticheat flags. |
| `/clearslot` | admin | off | off | Remove items from a satchel. Not built yet: the satchel is saved by the player's page, so removing from it needs a server-side path first. |
| `/killall` | admin | off | off | Kill the monsters in the zone. Planned, not built yet. Nothing runs. |
| `/killmap` | owner (SQL) | off | off | Kill every player in the map. Disabled: too dangerous for a live world. |
| `/mobskill` | admin | off | off | Trigger a monster's skill. Planned, not built yet. Nothing runs. |
| `/bomb` | admin | off | off | A controlled damage effect. Planned, not built yet. Nothing runs. |
| `/warpworld` | owner (SQL) | off | off | Move every player in the world. Disabled: too dangerous for a live world. |
| `/cleardrops` | admin | off | off | Clear ground drops. Planned, not built yet. Nothing runs. |
| `/night` | GM | off | off | Change the time of day. The time of day is the same for everyone and comes from the server clock; there is no override. |
| `/spawnwave` | GM | off | off | Spawn a bounded wave tracked as one encounter. Planned, not built yet. Nothing runs. |
| `/bossphase` | admin | off | off | Test a boss phase. Staging only: never in production, and not built yet. |
| `/testloot` | admin | off | off | Loot table dry run, nothing granted. Staging only: never in production, and not built yet. |
| `/testpq` | admin | off | off | Stage a party quest test. Staging only: never in production, and not built yet. |
| `/arenareset` | admin | off | off | Reset a staging arena. Staging only: never in production, and not built yet. |
| `/startquest` | GM | off | off | Start a quest for a character. Planned, not built yet. Nothing runs. |
| `/completequest` | admin | off | off | Complete a quest and its grants once. Planned, not built yet. Nothing runs. |
| `/resetquest` | admin | off | off | Reset a quest's state. Planned, not built yet. Nothing runs. |
| `/questrate` | admin | off | off | Change the quest reward multiplier. Quest EXP is EXP: /exprate (or /startevent exp) raises it too. |
| `/dcall` | owner (SQL) | off | off | Disconnect every player. Disabled: too dangerous for a live world. |
| `/hide` | GM | off | off | Hide your avatar from players. Not built yet: hiding needs a change in the realtime layer that every player runs. |
| `/unhide` | GM | off | off | Show your avatar again. Not built yet: hiding needs a change in the realtime layer that every player runs. |
| `/setgmlevel` | owner (SQL) | off | off | Change a character's staff role. Owner only: done in the database (SQL Editor), never from the chat. |
| `/debug` | admin | off | off | Diagnostic toggles. Planned, not built yet. Nothing runs. |
| `/devtest` | admin | off | off | Run a registered dev test. Staging only: never in production, and not built yet. |
| `/set` | owner (SQL) | off | off | Set a runtime config key. Commands are switched on and off by the owner: select public.gm_command_set(...). Owner only: done in the database (SQL Editor), never from the chat. |
| `/iplist` | owner (SQL) | off | off | List addresses. Never: addresses are not shown in the game to anyone. |

### Not applicable to this game (registered so the answer is honest) (55)

| Command | Least role | Before | Now | What it does here (and the reason, when it does not run) |
|---|---|---|---|---|
| `/levelpro` | admin | n/a | n/a | Legacy "advanced level" command. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/maxhpmp` | admin | n/a | n/a | Change maximum health / mana. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/sp` | admin | n/a | n/a | Grant or remove skill points. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/ap` | admin | n/a | n/a | Grant or remove attribute points. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/fame` | admin | n/a | n/a | Change reputation. The game has no such system, and one is not invented for a command. |
| `/fly` | GM | n/a | n/a | Test flight. The game has no such system, and one is not invented for a command. |
| `/seteqstat` | admin | n/a | n/a | Edit a piece of equipment's numbers. A piece's numbers come from its catalog id (item level and grade). Use /drop <name> [epic\|legendary] [@level]. |
| `/givenx` | admin | n/a | n/a | Premium currency. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/givevp` | admin | n/a | n/a | Vote points. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/giverp` | admin | n/a | n/a | Reward points. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/gmshop` | GM | n/a | n/a | A staff test shop. The game has no such system, and one is not invented for a command. |
| `/loot` | GM | n/a | n/a | Pick up loot by command. The game has no such system, and one is not invented for a command. |
| `/setslot` | admin | n/a | n/a | Change inventory capacity. The game has no such system, and one is not invented for a command. |
| `/zakum` | GM | n/a | n/a | MapleStory boss Zakum. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/horntail` | GM | n/a | n/a | MapleStory boss Horntail. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pinkbean` | GM | n/a | n/a | MapleStory boss Pink Bean. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pap` | GM | n/a | n/a | MapleStory boss Papulatus. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pianus` | GM | n/a | n/a | MapleStory boss Pianus. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/cake` | GM | n/a | n/a | MapleStory event monster. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/openportal` | GM | n/a | n/a | Enable a portal. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/closeportal` | GM | n/a | n/a | Disable a portal. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/reloadmap` | admin | n/a | n/a | Reload a map. That data ships with the game build; the server holds no copy to reload. |
| `/music` | GM | n/a | n/a | Change the music. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/reloadevents` | admin | n/a | n/a | Reload event configs. Events live in the database (/specialevent, /startevent); there are no event files to reload. |
| `/timer` | GM | n/a | n/a | A private countdown. The game has no such system, and one is not invented for a command. |
| `/timermap` | GM | n/a | n/a | A countdown for one zone. The chat is one global channel, not per map. Use /mute <name> <minutes>. |
| `/npc` | GM | n/a | n/a | Spawn a temporary NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/playernpc` | admin | n/a | n/a | A player-look NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/playernpcremove` | admin | n/a | n/a | Remove a player-look NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pnpc` | admin | n/a | n/a | Place an NPC for good. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pnpcremove` | admin | n/a | n/a | Remove a placed NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pmob` | admin | n/a | n/a | Place a monster spawn for good. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pmobremove` | admin | n/a | n/a | Remove a placed monster spawn. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/travelrate` | admin | n/a | n/a | Change travel rates. The game has no such system, and one is not invented for a command. |
| `/fishrate` | admin | n/a | n/a | Change fishing rates. The game has no such system, and one is not invented for a command. |
| `/togglecoupon` | admin | n/a | n/a | Toggle a rate coupon. The game has no such system, and one is not invented for a command. |
| `/supplyratecoupon` | admin | n/a | n/a | Grant a rate coupon. The game has no such system, and one is not invented for a command. |
| `/jail` | GM | n/a | n/a | Move a character into a jail. There is no jail area. Use /ban <name> <minutes> <reason> or /mute. |
| `/unjail` | GM | n/a | n/a | Release a jailed character. There is no jail area. Use /ban <name> <minutes> <reason> or /mute. |
| `/mutemap` | GM | n/a | n/a | Mute one map's chat. The chat is one global channel, not per map. Use /mute <name> <minutes>. |
| `/monitor` | GM | n/a | n/a | Start monitoring a player. The anticheat already watches every player by itself. /flags shows what it found. |
| `/monitors` | GM | n/a | n/a | List monitoring jobs. The anticheat already watches every player by itself. /flags shows what it found. |
| `/saveall` | admin | n/a | n/a | Checkpoint every player. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/shutdown` | owner (SQL) | n/a | n/a | Shut the server down. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/showpackets` | admin | n/a | n/a | Packet metrics. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/showmovelife` | admin | n/a | n/a | Inspect server-side entity movement. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/reloaddrops` | admin | n/a | n/a | Reload drop tables. That data ships with the game build; the server holds no copy to reload. |
| `/reloadshops` | admin | n/a | n/a | Reload shops. That data ships with the game build; the server holds no copy to reload. |
| `/reloadportals` | admin | n/a | n/a | Reload the portal graph. That data ships with the game build; the server holds no copy to reload. |
| `/clearquest` | admin | n/a | n/a | Legacy quest-data maintenance. The game has no such system, and one is not invented for a command. |
| `/clearquestcache` | admin | n/a | n/a | Invalidate the quest cache. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/addchannel` | owner (SQL) | n/a | n/a | Add a channel. The game has no such system, and one is not invented for a command. |
| `/removechannel` | owner (SQL) | n/a | n/a | Remove a channel. The game has no such system, and one is not invented for a command. |
| `/addworld` | owner (SQL) | n/a | n/a | Create a world. The game has no such system, and one is not invented for a command. |
| `/removeworld` | owner (SQL) | n/a | n/a | Delete a world. The game has no such system, and one is not invented for a command. |

