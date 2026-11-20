# GM / admin commands (gm144)

Roy 13.11: "Complete GM / admin command system". This file is the audit, the role mapping, the disposition of every
command the specification names, and what the owner runs. BETA ONLINE only; the campaign is untouched.

## 1. How it works in this game

There is no game server process. "Server-authoritative" means a `security definer` Postgres function: the role check,
the validation, the state change and the audit row all happen inside `public.gm_exec` in the database. The page only
sends the typed line. Three consequences that shape everything below:

- A character's inventory, health, position and the monsters around it are simulated by that player's own page. For
  commands that touch those (`/warp`, `/hpmp`, `/recharge`, `/spawn`, `/search`, `/whereami`, `/pos`) the server
  **authorizes and audits**, and the caller's page does the act. For gifts to another player (`/item`, `/heal <name>`,
  `/level <name>`) the server writes what it owns (level, drachma, the grant row) and sends an unsigned message on the
  server-only topic `player:<character id>`; the target's page applies it once per grant id.
- Commands about a server process (save all, shutdown, packets, reload scripts) have nothing to act on: NOT_APPLICABLE.
- Nothing in the client grants a role. The registry in the page is only what the `/cmd` browser draws; the server has
  its own copy and decides alone.

| Piece | File |
|---|---|
| Registry (one source of truth: names, aliases, role, state, usage, examples, texts en/he/es) | `js/online/gmcmd/registry.js` |
| Server copy of the registry (generated; `--check` fails when stale) | `tools/gm/make-registry-sql.mjs` writes the block between `-- gm_registry:begin/end` |
| Server: tables, dispatcher, audit | `server/supabase/migrations/20261214100000_gm_commands.sql` |
| Client dispatcher, client-run handlers, server-message handlers | `js/online/gmcmd/index.js` |
| `/cmd` browser window and the confirmation dialog | `js/online/gmcmd/panel.js`, `style.js`, `strings.js` |
| In-page stand-in server for the dev start and the browser test (same rules) | `js/online/gmcmd/dev.js` |
| Hooks in shared files | `js/online/layer.js` (install, dispose), `js/online/chat.js` (two lines: ignored players' lines are dropped) |
| Tests | `tests/gm144_sql.mjs` (local Postgres), `tests/gm144.mjs` (`data`, `game`) |

## 2. What existed before (audit), all kept as it was

| Command | Where | Server function | Who |
|---|---|---|---|
| `/w <name> <text>`, `/r <text>` | `js/online/chat.js` | `chat_whisper` | every player |
| `/?`, `/help` | `js/online/admindrop.js` | none | staff |
| `/admin <code>` | `js/online/admindrop.js` | `admin_unlock` | admin character |
| `/drop <item> [n]` | `js/online/admindrop.js`, `staffitems.js` | `admin_grant` path | unlocked admin |
| `/flags`, `/bans`, `/unban <name>`, `/confirm <name>` | `js/online/admindrop.js` | `admin_anticheat_*` | staff |
| `/angel` (`/inventory`) | `js/online/staff.js` | `staff_outfit` | staff |
| `/code` | `js/online/staff.js` | `admin_code` | unlocked admin |
| `/max` | `js/online/staff.js` | `staff_max` | staff |
| `/skill` | `js/online/staff.js` | `staff_learn_all` | staff |
| `/skills` | IMPLEMENT | GM | on | Every skill (the new skills, every tier) of every job, or of one job, learnt for free. Giving them to another character is an admin's. |
| `/tp ...`, `/kill <player>` | `js/online/staff.js` | `staff_command` | staff |

These are in the registry (disposition REUSE) so `/cmd` shows them with usage and examples; their code, functions and
permissions are not changed. `/kill` strikes a **player** down; it was never a monster command and still is not.

## 3. Roles

Existing: `public.characters.role` (`normal` / `gm` / `admin`, set only by the owner in SQL), `private.staff_role(uid)`,
and (until gmcmds) the admin unlock (`/admin <code>` set the session's `profiles.is_admin`). Since gmcmds (Roy 19.11,
`20261224100000_gm_admin_events.sql`) an `admin` character is admin as soon as it is played, no code. There is no finer split in the database,
so the specification's seven levels map onto three, each command taking the **stricter** side:

| Spec level | In this game | `private.gm_level` |
|---|---|---|
| 0 player | every character | 0 |
| 1-3 (helper, GM, senior GM) | a `gm` character | 3 |
| 4-5 (admin, head admin) | an `admin` character (always, since gmcmds) | 5 |
| 6 owner | nobody in the game. SQL Editor / `service_role` only | never reached |

A command's `min_role` is stored on the spec's 0-6 scale. So a level-4 command needs an admin character, and every
level-6 command answers UNAVAILABLE in the game with its reason. Adding real levels 1, 2 and 4 later needs only a change
to `private.gm_level`.

## 4. Dispatcher rules (server)

`public.gm_exec(p_line, p_ctx, p_nonce, p_idem)` never raises for something a player caused; it answers
`{ok:false, error}` with one of `UNKNOWN`, `FORBIDDEN`, `UNAVAILABLE` (state + reason), `RATE`, `COOLDOWN`, `CONFIRM`
(nonce, preview, seconds) or a validation code.

- Deny by default: a name that is not in `private.gm_commands` is `UNKNOWN`; a role below `min_role` is `FORBIDDEN`.
  A player is told nothing about commands above their role (`gm_registry()` does not list them, and `/cmd <name>`
  answers as for an unknown command).
- Aliases resolve to the canonical row and share its handler, permission, cooldown and switch.
- Rate limit: a token bucket per account (`online_config` key `gm`: burst 10, 0.5 per second), plus per-command cooldowns.
- Dangerous commands (`/ban`, grants to another player, `/level` of another player) return `CONFIRM` with a one-use nonce
  that expires in 60 seconds and is bound to the caller and the exact line. The dialog's default button is Cancel.
- Grants carry an idempotency key: the same line sent twice counts once. Drachma goes through `characters.drachma` with a
  `reward_ledger` row (source `gm`); items go through a `private.admin_grants` row, validated against the item tables.
- Staff accounts are never banned, muted or kicked by a command.
- Audit: `private.gm_audit`, one row per command asked of the server (allowed, denied, unavailable, failed). Append-only
  (trigger), each row carries the sha256 of the row before it (`private.gm_audit_broken()` returns 0 when the chain
  holds). Private schema, RLS on, nothing granted to any client role. It stores account and character ids, the command,
  the arguments and the result; no IP address, no email, no secret. Staff read it only through `/auditcommand`, which
  shows character names. The older commands of section 2 keep their own logging and are not added to this table.

## 5. The `/cmd` browser

`/cmd`, `/cmd help`, `/cmd all`, `/cmd search <term>`, `/cmd category <name>`, `/cmd page <n>`, `/cmd <command>`.
One window on the game's window system (draggable, Escape closes, keyboard and mouse), in the social windows' plate.
Search box, categories with counts, 8 commands a page, a detail page with usage, examples, the safety warning, role and
state. A click on a usage or an example copies it; "Put in chat" places it in the chat line **without sending it**.
The list comes from `gm_registry()`, so it shows what the server says this character may see: a player sees the
player commands only; staff see theirs and a switch for the unavailable ones, each with its reason. English, Hebrew
and Spanish; Hebrew is written without a gendered "you"; the layout is the same in every language (only text lines run
right to left).

## 6. The rate events (`/startevent`) and `/specialevent` (gmcmds and specialevents, Roy 19.11)

**`/specialevent` is the list of special events** (specialevents, Roy 19.11: "When you run /specialevent it should open a
LIST of the possible EVENTS": Tartarus and the Golden Goose): the Special Events window, `/specialevent <event>` to start
one now, `/specialevent cancel [event]`, `/specialevent daily <event> on|off`, `/specialevent status`. Each one also comes
by itself once a day at a random hour. All of it: `Documentation/SPECIAL_EVENTS.md` (migration
`20261225100000_special_events.sql`).

gmcmds had first built `/specialevent` as the server's **rate event**. That is unchanged, under its other names: a
multiplier on EXP, drops, drachmas or boss spoils (x1.1 to x5) for the whole server or one zone, for a time (default 60
minutes, at most a week). Migration `20261224100000_gm_admin_events.sql`:

- `private.gm_events` keeps them; a new event of a kind (and zone) replaces the one running; never stacked: the highest of a
  kind counts. Every start asks for confirmation, every start and end is in the gm audit and `private.admin_log`.
- The server's own limits follow them: `progress_rate` / `progress_cap` (EXP), `drachma_rate` / `drachma_cap`, `rw_hour`
  (the world-save budgets) are multiplied by the running event, so the anticheat does not flag what an event gives.
- Every page learns them from `gm_registry().events` and the server's `gm_event` message on `chat:global` (announced in the
  chat and as a toast) and multiplies what a kill gives while one runs (`js/online/gmcmd/events.js`): EXP (after the EXP
  potion's x2), the coins a monster leaves, a copy of each item left (chance x - 1), a copy of each boss spoil. A zone event
  counts only while the player stands in that zone.

Commands: `/startevent <exp|drop|drachma|boss|all> <x> [minutes] [message]`, `/startevent off [kind]`, `/startevent`
(what runs); `/endevent [kind]` (`/eventcancel`, `/eventforceend`); `/startmapevent` /
`/stopmapevent` (the caller's zone); `/exprate` `/droprate` `/mesorate` `/bossdroprate <x> [minutes]` (1 or off ends it).
`/eventstatus` lists the running rate events, the live special event, the countdown and the open party dungeons.

## 7. What the owner runs

1. Run `upload-next-sql/gm144.sql` (the same file as the migration) once in the SQL Editor. It can be run again. It adds
   the five private tables, the `gm` row in `online_config`, the private helper functions, and three public functions:
   `gm_registry()` and `gm_exec(...)` (granted to `authenticated`), `gm_command_set(name, on)` (SQL Editor /
   `service_role` only). It does not change any existing table's columns, any existing function, or any role.
2. Roles stay as they are. To make a GM: the existing way (`characters.role`).
3. Switch a command off or on without a release: `select public.gm_command_set('spawn', false);`
4. Tune the limits: the `gm` row of `private.online_config` (`burst`, `per_s`, `confirm_s`, `env`).
5. Read the audit: `select * from private.gm_audit order by id desc limit 100;` and
   `select private.gm_audit_broken();` (0 = untouched).

Until the SQL is run the server gives no list: `/cmd` opens and says it cannot be shown, a new command typed in the
chat gets the chat's usual "unknown command" line, and the older commands keep working as before.

## 8. Limits to know

- `/item`, `/heal`, `/warp`, `/spawn`, `/hpmp`: the server authorizes and logs, the page acts (section 1). A modified
  page could skip the server for effects on **its own** character only, which the existing anti-cheat already covers;
  it cannot grant to others, and cannot change level, drachma, bans or mutes, which the server owns.
- An online target of `/level` follows the server's message; an offline one gets it at next sign-in.
- Monsters from `/spawn` (1 to 10, gone after 10 minutes) give normal rewards to whoever kills them.
- `/hide` and `/unhide` are DISABLED: they need changes inside the realtime presence code. Not built.
- The older `/unban`, `/kill <player>` and `/max` stay at GM level as before, although the specification suggests
  stricter levels. Left unchanged (RULE ZERO); a decision for Roy.
- `/dc` is a one-minute ban: the game has no other server-side disconnect.

## 9. Disposition of every command

REUSE: existed, shown as it is. EXTEND: an existing ability with more reach. IMPLEMENT: new. ALIAS: another name for a
canonical command (same handler and permission). ADAPT: the game-native meaning of a foreign command. DISABLE: makes
sense here but is not built or not safe yet; registered, answers UNAVAILABLE with the reason. NOT_APPLICABLE: belongs to
another game's systems; registered so the answer is honest, never a silent no-op.

Counts over the specification's lists (F: 131, G: 12, 143 names): IMPLEMENT 21, EXTEND 3, REUSE 3, ADAPT 4, ALIAS 8,
DISABLE 43, NOT_APPLICABLE 61 (gm157). Whole registry after gmcmds (Roy 19.11, docs/gm_commands_audit.md): 157 commands
(164 names with aliases): IMPLEMENT 39, REUSE 15, ADAPT 4, EXTEND 3, ALIAS 8, DISABLE 33, NOT_APPLICABLE 55 (specialevents, Roy 19.11: `/startevent`
is a command of its own, the rate events; `/specialevent` is the special events' list); 69 run, 33 are off, 55 are not applicable.

"Role" is the least role that may use or see it. "State": on / off / n/a.

### Section F commands (131)

| Command | Disposition | Role | State | Meaning in this game, and the reason |
|---|---|---|---|---|
| `/level` | IMPLEMENT | admin | on | Set a character's level (1 to 300); the stat points follow the level. |
| `/levelpro` | NOT_APPLICABLE | admin | n/a | Legacy "advanced level" command. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/job` | IMPLEMENT | admin | on | Set a character's job and its tier (the wizard's calling from tier 2). The outgoing job is kept; the page re-enters the world to load the new one. |
| `/setstat` | IMPLEMENT | admin | on | Set one spent stat (str, dex, int, luk, vit, hp, mp, spd) of your character, inside its level's points. |
| `/maxstat` | ALIAS | admin | on | Every stat at its maximum: the older /max. |
| `/hpmp` | ADAPT | admin | on | Set your current health and mana, clamped to your maxima. |
| `/maxhpmp` | NOT_APPLICABLE | admin | n/a | Change maximum health / mana. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/sp` | NOT_APPLICABLE | admin | n/a | Grant or remove skill points. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/ap` | NOT_APPLICABLE | admin | n/a | Grant or remove attribute points. Derived from the level and the stats on the server; there is no separate number to set. Use /level or /setstat. |
| `/maxskill` | ALIAS | admin | on | Every skill learnt: the older /skill. |
| `/resetskill` | DISABLE | admin | off | Reset a character's skill points through the respec path. Planned, not built yet. Nothing runs. |
| `/buff` | DISABLE | GM | off | Apply an approved buff to a target. Planned, not built yet. Nothing runs. |
| `/buffmap` | DISABLE | admin | off | Apply a buff to everyone in the zone. Planned, not built yet. Nothing runs. |
| `/debuff` | DISABLE | GM | off | Apply a controlled debuff. Planned, not built yet. Nothing runs. |
| `/heal` | IMPLEMENT | GM | on | Full health and mana: yours, or a named player's. |
| `/healperson` | ALIAS | GM | on | Heal a named player: /heal <name>. |
| `/healmap` | IMPLEMENT | GM | on | Heal every player the server sees in your zone (at most 50). |
| `/recharge` | ADAPT | GM | on | Your mana full and every skill cooldown cleared. |
| `/fame` | NOT_APPLICABLE | admin | n/a | Change reputation. The game has no such system, and one is not invented for a command. |
| `/face` | DISABLE | admin | off | Set a character's face. Planned, not built yet. Nothing runs. |
| `/hair` | DISABLE | admin | off | Set a character's hairstyle. Planned, not built yet. Nothing runs. |
| `/fly` | NOT_APPLICABLE | GM | n/a | Test flight. The game has no such system, and one is not invented for a command. |
| `/item` | IMPLEMENT | admin | on | Give an item from the catalog straight into a satchel: yours or a named player's. |
| `/drop` | REUSE | admin | on | Drop any item at your feet by name (the older admin command). |
| `/proitem` | ALIAS | admin | on | An enhanced piece: /drop with a grade and a level. |
| `/seteqstat` | NOT_APPLICABLE | admin | n/a | Edit a piece of equipment's numbers. A piece's numbers come from its catalog id (item level and grade). Use /drop <name> [epic\|legendary] [@level]. |
| `/givems` | ALIAS | admin | on | Legacy name for the soft currency: here it is the drachma. |
| `/givenx` | NOT_APPLICABLE | admin | n/a | Premium currency. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/givevp` | NOT_APPLICABLE | admin | n/a | Vote points. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/giverp` | NOT_APPLICABLE | admin | n/a | Reward points. The game has one currency, the drachma (/givedrachma). This currency does not exist and is not invented. |
| `/gmshop` | NOT_APPLICABLE | GM | n/a | A staff test shop. The game has no such system, and one is not invented for a command. |
| `/itemvac` | DISABLE | GM | off | Collect nearby drops from afar. Disabled: pulling loot or monsters from afar is exactly what the anticheat flags. |
| `/forcevac` | DISABLE | admin | off | Force-collect every drop in the map. Disabled: pulling loot or monsters from afar is exactly what the anticheat flags. |
| `/loot` | NOT_APPLICABLE | GM | n/a | Pick up loot by command. The game has no such system, and one is not invented for a command. |
| `/setslot` | NOT_APPLICABLE | admin | n/a | Change inventory capacity. The game has no such system, and one is not invented for a command. |
| `/clearslot` | DISABLE | admin | off | Remove items from a satchel. Not built yet: the satchel is saved by the player's page, so removing from it needs a server-side path first. |
| `/search` | IMPLEMENT | GM | on | Search the game's own catalogs: items, monsters, bosses, places and commands. |
| `/spawn` | IMPLEMENT | GM | on | Spawn a monster from the bestiary beside you (at most 10); it leaves by itself after 10 minutes. |
| `/killall` | DISABLE | admin | off | Kill the monsters in the zone. Planned, not built yet. Nothing runs. |
| `/kill` | REUSE | GM | on | Strike a named PLAYER down (the older staff command). It does not target monsters. |
| `/killmap` | DISABLE | owner (SQL only) | off | Kill every player in the map. Disabled: too dangerous for a live world. |
| `/mobskill` | DISABLE | admin | off | Trigger a monster's skill. Planned, not built yet. Nothing runs. |
| `/checkdmg` | IMPLEMENT | GM | on | Your damage numbers now: the weapon as held, power, crit, attack speed, guard. |
| `/bomb` | DISABLE | admin | off | A controlled damage effect. Planned, not built yet. Nothing runs. |
| `/zakum` | NOT_APPLICABLE | GM | n/a | MapleStory boss Zakum. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/horntail` | NOT_APPLICABLE | GM | n/a | MapleStory boss Horntail. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pinkbean` | NOT_APPLICABLE | GM | n/a | MapleStory boss Pink Bean. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pap` | NOT_APPLICABLE | GM | n/a | MapleStory boss Papulatus. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/pianus` | NOT_APPLICABLE | GM | n/a | MapleStory boss Pianus. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/cake` | NOT_APPLICABLE | GM | n/a | MapleStory event monster. A MapleStory boss, not part of this world. The Greek bosses: /search boss, then /spawn <id>. |
| `/warp` | EXTEND | GM | on | Teleport yourself to a named place or to world coordinates, onto safe ground. |
| `/warpto` | EXTEND | GM | on | Teleport yourself to a player. |
| `/reach` | ALIAS of `/warpto` (EXTEND) | GM | on | Teleport yourself to a player. |
| `/follow` | ALIAS of `/warpto` (EXTEND) | GM | on | Teleport yourself to a player. |
| `/warphere` | EXTEND | GM | on | Bring a player to where you stand. |
| `/summon` | ALIAS of `/warphere` (EXTEND) | GM | on | Bring a player to where you stand. |
| `/warpmap` | IMPLEMENT | admin | on | Summon every player of your zone (up to 50) to where you stand. |
| `/warparea` | ALIAS | admin | on | The players of your zone to you: /warpmap. |
| `/warpworld` | DISABLE | owner (SQL only) | off | Move every player in the world. Disabled: too dangerous for a live world. |
| `/whereami` | IMPLEMENT | GM | on | Your place, zone and coordinates. |
| `/pos` | IMPLEMENT | GM | on | Your coordinates, height and facing. |
| `/inmap` | IMPLEMENT | GM | on | The players the server sees in your zone (names and levels only). |
| `/mapplayers` | IMPLEMENT | GM | on | How many players are in each zone, or who is in a named zone. |
| `/openportal` | NOT_APPLICABLE | GM | n/a | Enable a portal. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/closeportal` | NOT_APPLICABLE | GM | n/a | Disable a portal. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/reloadmap` | NOT_APPLICABLE | admin | n/a | Reload a map. That data ships with the game build; the server holds no copy to reload. |
| `/cleardrops` | DISABLE | admin | off | Clear ground drops. Planned, not built yet. Nothing runs. |
| `/music` | NOT_APPLICABLE | GM | n/a | Change the music. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/night` | DISABLE | GM | off | Change the time of day. The time of day is the same for everyone and comes from the server clock; there is no override. |
| `/startevent` | IMPLEMENT | admin | on | A rate event for the whole server: EXP, drops, drachmas or boss spoils x1.1 to x5 for a time (default 60 minutes), announced to every player. Off ends it; with no words: what runs. |
| `/endevent` | IMPLEMENT | admin | on | End the server-wide special events (of one kind, or all). |
| `/startmapevent` | IMPLEMENT | admin | on | A special event for your zone only (the players standing in it). |
| `/stopmapevent` | IMPLEMENT | admin | on | End your zone's special events. |
| `/reloadevents` | NOT_APPLICABLE | admin | n/a | Reload event configs. Events live in the database (/specialevent, /startevent); there are no event files to reload. |
| `/timer` | NOT_APPLICABLE | GM | n/a | A private countdown. The game has no such system, and one is not invented for a command. |
| `/timermap` | NOT_APPLICABLE | GM | n/a | A countdown for one zone. The chat is one global channel, not per map. Use /mute <name> <minutes>. |
| `/timerall` | IMPLEMENT | admin | on | A countdown every online player sees, ending at the server's time (5 seconds to 1 hour). |
| `/notice` | IMPLEMENT | GM | on | An announcement to every online player, sent by the server under your name. |
| `/servermessage` | IMPLEMENT | admin | on | An announcement every player sees as a banner and in the chat. |
| `/npc` | NOT_APPLICABLE | GM | n/a | Spawn a temporary NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/playernpc` | NOT_APPLICABLE | admin | n/a | A player-look NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/playernpcremove` | NOT_APPLICABLE | admin | n/a | Remove a player-look NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pnpc` | NOT_APPLICABLE | admin | n/a | Place an NPC for good. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pnpcremove` | NOT_APPLICABLE | admin | n/a | Remove a placed NPC. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pmob` | NOT_APPLICABLE | admin | n/a | Place a monster spawn for good. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/pmobremove` | NOT_APPLICABLE | admin | n/a | Remove a placed monster spawn. NPCs, spawns, entrances and music are part of the world build; there is no store for placing them while the game runs. |
| `/startquest` | DISABLE | GM | off | Start a quest for a character. Planned, not built yet. Nothing runs. |
| `/completequest` | DISABLE | admin | off | Complete a quest and its grants once. Planned, not built yet. Nothing runs. |
| `/resetquest` | DISABLE | admin | off | Reset a quest's state. Planned, not built yet. Nothing runs. |
| `/exprate` | IMPLEMENT | admin | on | The EXP multiplier for everyone for a time (a special event of EXP; 1 ends it). |
| `/mesorate` | IMPLEMENT | admin | on | The drachma multiplier for everyone for a time (1 ends it). |
| `/droprate` | IMPLEMENT | admin | on | The drop multiplier for everyone for a time (1 ends it). |
| `/bossdroprate` | IMPLEMENT | admin | on | The boss spoils multiplier for everyone for a time (1 ends it). |
| `/questrate` | DISABLE | admin | off | Change the quest reward multiplier. Quest EXP is EXP: /exprate (or /startevent exp) raises it too. |
| `/travelrate` | NOT_APPLICABLE | admin | n/a | Change travel rates. The game has no such system, and one is not invented for a command. |
| `/fishrate` | NOT_APPLICABLE | admin | n/a | Change fishing rates. The game has no such system, and one is not invented for a command. |
| `/togglecoupon` | NOT_APPLICABLE | admin | n/a | Toggle a rate coupon. The game has no such system, and one is not invented for a command. |
| `/supplyratecoupon` | NOT_APPLICABLE | admin | n/a | Grant a rate coupon. The game has no such system, and one is not invented for a command. |
| `/ban` | IMPLEMENT | GM | on | Ban a player's account for some minutes, or for good, with a reason. Staff are never banned. |
| `/unban` | REUSE | GM | on | Lift a ban (the older command: a character's name or a username). |
| `/jail` | NOT_APPLICABLE | GM | n/a | Move a character into a jail. There is no jail area. Use /ban <name> <minutes> <reason> or /mute. |
| `/unjail` | NOT_APPLICABLE | GM | n/a | Release a jailed character. There is no jail area. Use /ban <name> <minutes> <reason> or /mute. |
| `/dc` | ADAPT | GM | on | Take a player out of the online world for one minute (a one-minute ban: the game's only server-side disconnect). |
| `/dcall` | DISABLE | owner (SQL only) | off | Disconnect every player. Disabled: too dangerous for a live world. |
| `/hide` | DISABLE | GM | off | Hide your avatar from players. Not built yet: hiding needs a change in the realtime layer that every player runs. |
| `/unhide` | DISABLE | GM | off | Show your avatar again. Not built yet: hiding needs a change in the realtime layer that every player runs. |
| `/mutemap` | NOT_APPLICABLE | GM | n/a | Mute one map's chat. The chat is one global channel, not per map. Use /mute <name> <minutes>. |
| `/ignore` | IMPLEMENT | player | on | Stop seeing a player's chat lines and whispers. |
| `/ignored` | IMPLEMENT | player | on | The players on your ignore list. |
| `/monitor` | NOT_APPLICABLE | GM | n/a | Start monitoring a player. The anticheat already watches every player by itself. /flags shows what it found. |
| `/monitors` | NOT_APPLICABLE | GM | n/a | List monitoring jobs. The anticheat already watches every player by itself. /flags shows what it found. |
| `/getacc` | IMPLEMENT | admin | on | A player's status, nothing private: character, level, role, online, banned, muted. |
| `/setgmlevel` | DISABLE | owner (SQL only) | off | Change a character's staff role. Owner only: done in the database (SQL Editor), never from the chat. |
| `/saveall` | NOT_APPLICABLE | admin | n/a | Checkpoint every player. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/shutdown` | NOT_APPLICABLE | owner (SQL only) | n/a | Shut the server down. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/debug` | DISABLE | admin | off | Diagnostic toggles. Planned, not built yet. Nothing runs. |
| `/devtest` | DISABLE | admin | off | Run a registered dev test. Staging only: never in production, and not built yet. |
| `/set` | DISABLE | owner (SQL only) | off | Set a runtime config key. Commands are switched on and off by the owner: select public.gm_command_set(...). Owner only: done in the database (SQL Editor), never from the chat. |
| `/showpackets` | NOT_APPLICABLE | admin | n/a | Packet metrics. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/showmovelife` | NOT_APPLICABLE | admin | n/a | Inspect server-side entity movement. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/showsessions` | ADAPT | admin | on | How many players are online now, per zone. Counts only. |
| `/iplist` | DISABLE | owner (SQL only) | off | List addresses. Never: addresses are not shown in the game to anyone. |
| `/reloaddrops` | NOT_APPLICABLE | admin | n/a | Reload drop tables. That data ships with the game build; the server holds no copy to reload. |
| `/reloadshops` | NOT_APPLICABLE | admin | n/a | Reload shops. That data ships with the game build; the server holds no copy to reload. |
| `/reloadportals` | NOT_APPLICABLE | admin | n/a | Reload the portal graph. That data ships with the game build; the server holds no copy to reload. |
| `/clearquest` | NOT_APPLICABLE | admin | n/a | Legacy quest-data maintenance. The game has no such system, and one is not invented for a command. |
| `/clearquestcache` | NOT_APPLICABLE | admin | n/a | Invalidate the quest cache. The game has no long-running server process: the server is database functions, so there is nothing here to do this to. |
| `/addchannel` | NOT_APPLICABLE | owner (SQL only) | n/a | Add a channel. The game has no such system, and one is not invented for a command. |
| `/removechannel` | NOT_APPLICABLE | owner (SQL only) | n/a | Remove a channel. The game has no such system, and one is not invented for a command. |
| `/addworld` | NOT_APPLICABLE | owner (SQL only) | n/a | Create a world. The game has no such system, and one is not invented for a command. |
| `/removeworld` | NOT_APPLICABLE | owner (SQL only) | n/a | Delete a world. The game has no such system, and one is not invented for a command. |

### Section G commands (12)

| Command | Disposition | Role | State | Meaning in this game, and the reason |
|---|---|---|---|---|
| `/cmd` | IMPLEMENT | player | on | The command browser: every command you may use, with search, usage and examples. |
| `/specialevent` | IMPLEMENT | admin | on | The special events (Tartarus, the Golden Goose): with no words, the list in a window (state, today's time, Start now, Cancel, the daily switch). With an event's name: start it now, announced to every player. Each one also comes by itself once a day at a random hour. |
| `/eventstatus` | IMPLEMENT | GM | on | What runs now: the special events (with their time left), the countdown and the open party dungeons. |
| `/eventcancel` | ALIAS | admin | on | Cancel the special events: /endevent. |
| `/eventforceend` | ALIAS | owner (SQL only) | on | End every special event at once: /endevent. |
| `/bossphase` | DISABLE | admin | off | Test a boss phase. Staging only: never in production, and not built yet. |
| `/testloot` | DISABLE | admin | off | Loot table dry run, nothing granted. Staging only: never in production, and not built yet. |
| `/testpq` | DISABLE | admin | off | Stage a party quest test. Staging only: never in production, and not built yet. |
| `/spawnwave` | DISABLE | GM | off | Spawn a bounded wave tracked as one encounter. Planned, not built yet. Nothing runs. |
| `/arenareset` | DISABLE | admin | off | Reset a staging arena. Staging only: never in production, and not built yet. |
| `/auditcommand` | IMPLEMENT | admin | on | The latest audited commands, redacted (names, never account ids or addresses). |
| `/commandstatus` | IMPLEMENT | admin | on | The command system's health: registry counts, environment, rate limits, the last day's results, the audit chain. |

### Commands in the registry that the spec does not list (17)

| Command | Disposition | Role | State | Meaning in this game, and the reason |
|---|---|---|---|---|
| `/w` | REUSE | player | on | Whisper to one player. |
| `/r` | REUSE | player | on | Answer the last whisper. |
| `/help` | REUSE | player | on | The short list of chat commands (the older help line). |
| `/unignore` | IMPLEMENT | player | on | See a player's lines again. |
| `/max` | REUSE | GM | on | Level 300 and every stat at its maximum, for your own character. |
| `/skill` | REUSE | GM | on | Every skill of every job learnt, for your own character. |
| `/angel` | REUSE | GM | on | The staff-only Seraph set, worn at once. |
| `/code` | REUSE | admin | on | A campaign code (MAX, 10, UNDEAD, CD, MAP...), each asked of the server. |
| `/admin` | REUSE | GM | on | An ADMIN character is admin always, from the moment it enters the world (no code). /admin says so; the old code still answers yes there. |
| `/givedrachma` | IMPLEMENT | admin | on | Add drachmas to a purse on the server: yours or a named player's (1 to 1,000,000). |
| `/tp` | REUSE | GM | on | The older teleport: a point, the map's click mode, summon a player, or go to one. |
| `/bans` | REUSE | GM | on | Who is banned now. |
| `/flags` | REUSE | GM | on | The anticheat's latest flags. |
| `/confirm` | REUSE | GM | on | Confirm an anticheat flag by its number: the account is banned. |
| `/mute` | IMPLEMENT | GM | on | Mute a player's chat and whispers for some minutes (1 to 10080). |
| `/unmute` | IMPLEMENT | GM | on | End a player's mute. |
