# Project overview

**The Serpent's Oath** — a Greek-mythology open-world action RPG in rich 16-bit-style pixel art, rendered in 3D with
three.js (fixed high three-quarter MMO camera). Client/owner: Roy. Languages: Hebrew and English (site also Spanish).
Platforms: Windows and macOS through the launcher; also runs in a browser (dev, claude.ai); touch controls exist.

## What exists now (master 777e434, build round 37 + unreleased work)
- **Campaign:** heroine Val (V) searches for her taken husband (Roye/Rain in older docs). Open world of 19.2 km with
  cities, villages, isles, sea, ferry, mounts, dragons; story chapters as resumable beats (`js/story.js`); side
  quests; bosses; items and gear 1-100 in three grades; fusion; shops; 3 local save slots.
  Story side quests (Roy 05.12, `js/sidequests.js` + `js/sidequests_data.js`): 23 between the chapters (one in three
  versions by a choice) and 19 in 6 arcs after chapter 20, keepsakes and titles in the quest log, no EXP; their rewards
  are made by `tools/campgear_data.mjs` (data.js X). Design: `sidequests-0512/SIDEQUESTS.md` in the project files.
- **BETA ONLINE** (since v32): accounts (email + Google; invite code required), character select/creation, one shared
  world (same clock/weather/monsters for all), 4 jobs (warrior, archer, mage, rogue) with 5 tiers to level 300,
  stats, chat with translation, friends/parties/guilds, trade, account bank, crafting, anti-cheat with bans,
  ADMIN/GM staff roles (DB only), forum (website).
- **Launcher** 1.7.0 (Electron): sign-in, install/update of signed content, self-update, news, CAMPAIGN / ONLINE.
- **HERCULES** anti-cheat client package; server-side checks are the authority.
- **Website** `https://serpents-oath.github.io` (separate repo, `gh-pages`): download, updates board, wiki, forum,
  account pages, Companion app. Releases are GitHub Releases on `serpents-oath/serpents-oath.github.io`.

## Tech at a glance
| Area | What |
|---|---|
| Runtime | Browser ES modules, no bundler in dev; esbuild bundle only at release |
| Rendering | three.js r180 (vendored), WebGL, low-res target + outline/dither post, procedural toon rigs |
| Audio | WebAudio synthesis only (no sample files) |
| Backend | Supabase: Auth, Postgres (RLS + SECURITY DEFINER RPCs), Realtime, 2 edge functions |
| Desktop | Electron 43 launcher, NSIS setup (Windows), zipped apps (macOS arm64 + Intel) |
| Releases | Ed25519-signed `game-manifest.json`; content as `content-*.gz` |
| Tests | ~130 node scripts in `tests/` (headless Chromium + SwiftShader), server docker stack, launcher `node --test` |

## How work has been done (from git history)
~900 commits; one branch per task, merged into `master` ("Merge branch 'x'"). Commit messages cite the client's
request. Modules carry a header comment quoting the request that shaped them. Release = `make-release.sh` output +
SQL + a Hebrew `START-HERE.md`; the client runs the SQL and publishes.

See `ARCHITECTURE.md` for the system map and `CONTINUATION_HANDOFF.md` for the current state.
