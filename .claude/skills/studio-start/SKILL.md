---
name: studio-start
description: Start or resume a studio session on Serpent's Oath. Checks git state, finds the current task, loads only the docs that task needs, and gives a short status. Use at the start of a session, after a context reset, or when asked "where are we".
argument-hint: "[task or area, optional]"
---

# Studio start

Goal: know the real state before acting. Spend few tokens: read file headers and `git log`, not whole files.

## Steps
1. **Git state.** `git status -sb`, `git branch --show-current`, `git log --oneline -8`, `git worktree list`. Note any uncommitted work that is not yours. Never stash, reset or clean it.
2. **Current task.** Use `$ARGUMENTS` if one was given. Otherwise check, in this order: the newest entries in `Documentation/` (roadmap, decision log, task board, if present), the last commit messages, and the newest folder under `/mnt/project-files/serpents-oath/` (the client's delivery folders, such as `upload-v36/START-HERE.md`). Read those; do not change them.
3. **Load only what the task needs:**
   - Gameplay, items, stats: `DESIGN.md`, `PROGRESSION.md`, the module header in `js/<system>.js`
   - Engine, rendering, world: `ENGINE.md`, `js/render.js`, `js/main.js` (`loop()`)
   - Online: `server/README.md`, `js/online/` headers, `server/supabase/migrations/` (newest first)
   - Launcher and release: `docs/launcher-architecture.md`, `launcher/build/make-release.sh` header
   - Anti-cheat: `hercules/README.md`
4. **Environment check (only what the task needs):** `node -v`, Playwright core at `$PW_CORE` (default: scratchpad `npm/node_modules/playwright-core`), Chromium at `/opt/pw-browsers/chromium`, Postgres binaries at `/usr/lib/postgresql/16/bin` for the `*_sql` tests, and `df -h /` (disk space is tight).

## Output (5 to 10 lines)
Branch and clean or dirty · current round (`BUILD_ROUND` in `js/update.js`) · the task in one line · relevant files · known open risks · the next step. Write it in Hebrew when it goes to the client.
