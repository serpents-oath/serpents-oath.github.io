---
name: bugfix
description: Reproduce, diagnose, fix and regression-test a bug in Serpent's Oath (game, online, or launcher). Use for any reported defect, crash, console error, wrong number, or "it used to work". The name is bugfix, not bug, so it cannot collide with Claude Code's built-in commands.
argument-hint: "<bug report>"
---

# Bug: $ARGUMENTS

## 1. Reproduce first
- Turn the report into exact steps: mode (campaign / online / launcher), level, place, job, language, input device. Bug reports from inside the game (`js/bugreport.js`) carry `perf` and `gpuName`.
- Reproduce it headless where possible. Copy the nearest test's setup (`tests/jobs_testkit.mjs`: `serve`, `browserUp`, `openGame`; URL flags such as `?play=1&nohow=1&nosave=1&lvl=..&god=1`). Use `window.__g` for game state.
- For online logic, reproduce on the local Postgres (`tests/sql/pg.mjs`: `startPg()`, `pg.q()`, `pg.err()`), never on the live project.
- If it cannot be reproduced, say so and list what was tried. Do not "fix" blind.

## 2. Diagnose
- Find the root cause in the module that owns it. Check `git log -S'<symbol>'` and `git log -L` for when it changed.
- Check that the same rule agrees across systems: client and server formulas (`js/pacing.js` and `js/online/pacing.js`, `js/online/balance.js` and the SQL), and campaign and online.

## 3. Fix
- Make the smallest fix at the root cause. Do not change unrelated behavior or game rules. A design change needs the client's approval.

## 4. Prove it
- First a failing check that captures the bug (a new `ok(...)` in the closest test, or a new `tests/<topic>.mjs`). Then the fix. Then the check passes.
- Run the system's neighbors (`/regression-test`).

## 5. Report (short; Hebrew to the client)
Cause in one or two sentences · fix · the test that guards it · what is still unverified (such as a real GPU or the live server).
