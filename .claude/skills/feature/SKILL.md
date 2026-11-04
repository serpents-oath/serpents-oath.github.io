---
name: feature
description: Build a new feature in Serpent's Oath, from the request to a tested and committed change with acceptance criteria. Use when the client asks for new behavior, content, UI or a system change (not a bug fix).
argument-hint: "<feature request>"
---

# Feature: $ARGUMENTS

## 1. Pin the request
- Write 3 to 6 acceptance criteria that can be checked: behavior, the modes it covers (campaign / online / launcher), the languages it covers (he / en / es), and the inputs it covers (mouse / keyboard / gamepad).
- Ask the client only when the design intent is truly ambiguous and a wrong guess would be expensive. Otherwise choose, and say what you chose.

## 2. Inspect before writing
- Find the owning module: `grep -rn` in `js/` and `js/online/`, then read its header comment. Most modules start with a "what / why" header.
- Check for an existing helper before adding one, for example `js/i18n.js` and `js/text.js` for strings, `js/prefs.js` for settings, `js/winmgr.js` for windows, `js/itemkit.js` and `js/gearkit.js` for items.
- When online is affected, find the server rule in `server/supabase/migrations/`. The server is authoritative: the client never decides rewards, currency, drops or stats on its own.
- When the change crosses 3 or more systems or changes a data shape, run `/architecture-review` first.

## 3. Implement the smallest complete change
- Plain ES modules, three.js r180 from `js/three.module.min.js`, no new dependencies and no bundler for development.
- The release build is an esbuild IIFE. Any `new URL(..., import.meta.url)` must be guarded with `if (import.meta.url)`, because it is empty in the launcher build (see `js/chunkpool.js` and `js/online/inspect.js`).
- Layout is never mirrored by language. Only the text lines are RTL in Hebrew.
- New SQL goes in a new, re-runnable file in `server/supabase/migrations/<timestamp>_<name>.sql`. Then run `node server/supabase/make-setup.mjs`. Never run SQL on the live project.
- Keep the per-frame paths free of allocations. The game is CPU-bound on render submission (see `/performance-audit`).

## 4. Validate
- Add or extend a test in `tests/` in the style of the nearest existing test (`PASS`/`FAIL` lines, exit code 1 on failure). Run it, and run the neighbors that `/regression-test` maps to the touched system.
- Check the visuals with `/visual-review` when they changed. Do not deliver screenshots unless asked.

## 5. Finish
- Commit on the working branch with a descriptive message. Update only the docs the change touched (`/documentation-update`).
- Report briefly (in Hebrew to the client): what changed, how it was tested, what was not verified, and anything the client must do (such as SQL to run).
