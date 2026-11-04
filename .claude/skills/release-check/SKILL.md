---
name: release-check
description: Verify a Serpent's Oath release round is ready - tests, round number, esbuild IIFE content build, signed manifest, HERCULES, launcher packages, the 4-part zip delivery, SQL and guide for the client. Use only when the client asks for a release/round delivery or to check one; it does not publish anything.
argument-hint: "[round, e.g. 38]"
disable-model-invocation: true
---

# Release check: round $ARGUMENTS

Build a release only when the client asked for one. **The client publishes it himself.** Never create or publish a GitHub release, push to the site, or run SQL on the live project.

## 1. Before building
- The working tree is clean and on the agreed branch. `BUILD_ROUND` in `js/update.js` equals the round.
- The regression suite for this round's changes passes (`/regression-test`), plus `cd launcher && node --test test/*.test.mjs`.
- `node server/supabase/make-setup.mjs --check` passes. New migrations are re-runnable: run them twice on the local Postgres (`tests/sql/pg.mjs`).
- Every `new URL(..., import.meta.url)` in `js/` is guarded with `if (import.meta.url)`. Check with `grep -rn "import.meta.url" js | grep -v three`.
- Disk: the build needs several hundred MB (`df -h /`).

## 2. Build
`ESBUILD=<path to esbuild> launcher/build/make-release.sh <OUT_DIR>` (the header lists TAG, FONTS, RCODESIGN and SIGN_KEY). It produces `OUT_DIR/release-v<round>/`.
- **`import.meta.url` check.** The IIFE build turns `import.meta` into `{}`, so an unguarded `new URL(x, import.meta.url)` throws at load in the launcher.
  - esbuild's "import.meta ... empty" warnings may name only files whose use is guarded. Today those are hudopts.js, social/index.js and inspect.js; chunkpool.js, craft/window.js, temple.js and partyframe.js also handle it. A new file in the warning list must be fixed before shipping.
  - `zcat <REL>/content-game.js.gz | grep -c 'import\.meta'` should be 0.
  - Open the built `index.html` from disk (as the launcher does) in headless Chromium and confirm there is no page error at load.
- `HERCULES <ver> in the release` is printed (the build stops if HERCULES is incomplete).
- The manifest is signed and verified: `node launcher/tools/release.mjs verify --dir <REL> --pub launcher/keys/release-public.pem`, and `release.mjs launcher-key --zip <zip> --pub ...` passes for every launcher ZIP.
- **TESTKEY builds** (`OUT_DIR/test-builds/*-TESTKEY*`) are for local testing only. Never put them in the delivery.

## 3. Pack for the client (the same shape as `/mnt/project-files/serpents-oath/upload-v36/`)
- `upload-v<round>/` contains: `1-v<round>-setup.sql` (run first), any companion or extra SQL numbered in run order, `START-HERE.md` (in Hebrew), and four zips:
  `v<round>-part1-of-4.zip` (Setup.exe + the signed manifest + content files in `files-for-github/`, plus a copy of the SQL and the guide), `part2` (portable Windows launcher), `part3` (Mac Apple silicon), `part4` (Mac Intel). Unzipped together they give one folder with every release asset in `files-for-github/`. State that file count in the guide.
- No Hebrew file names inside the zips.
- `START-HERE.md`: what's new · the files · step 1, SQL in the Supabase SQL Editor, in order (**the client runs the SQL first**) · step 2, the GitHub release (draft, tag `v<round>`, attach every file, set as latest, publish, then reply "פרסמתי") · step 3, what the studio does after that (site `version.json` and the updates entry) · what was tested and what was not (the live server never is).

## 4. Output
A checklist with ✓/✗ for every item above, the path of the delivery folder, and its sizes. Anything ✗ blocks the delivery: say so plainly.
