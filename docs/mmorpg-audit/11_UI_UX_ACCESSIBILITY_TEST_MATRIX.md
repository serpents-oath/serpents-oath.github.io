# 11 UI/UX/accessibility - TEST MATRIX

One Chromium at a time; machine load 60-75 during the audit. Screenshots are kept outside the repo in /mnt/project-files/serpents-oath/previews/audit/.

| # | Test | Status | Result |
|---|---|---|---|
| UI1 | Static inventory of screens, shortcuts (`keys.js` DEFAULTS), persistence, a11y rules | DONE | CURRENT_STATE + FINDINGS (code evidence, not a runtime test) |
| UI2 | Existing `tests/readability.mjs` (kit `tests/readability_kit.js`), 1280x720, en, campaign | PARTIAL: 23 PASS, 0 FAIL, then ABORTED | See result block below |
| UI3 | 1920x1080 sweep of all screens | NOT MEASURED | Steps: start `python3 -m http.server` in the repo, run the readability test with the viewport set to 1920x1080 (and `deviceScaleFactor` 1 and 2), languages he/en/es, then compare screenshots. |
| UI4 | 2560x1440 and 3440x1440 sweep | NOT MEASURED | Same as UI3 with those viewports. Look for: HUD stays at its 1080p CSS size (F11-01), windows remembered positions, tooltip placement near edges. |
| UI5 | Contrast of all HUD text beyond tooltip/HUD sample | NOT MEASURED | Extend per-screen runs of the readability kit (min 12 px text, AA contrast). |
| UI6 | Keyboard-only walk (Tab through title, temple, inventory, skills) | NOT MEASURED | Manual or playwright Tab-order recording; check F11-04 gaps. |
| UI7 | Controller walk | NOT MEASURED | Needs a gamepad or a stub; not available here. |
| UI8 | Flash analysis of top 5 skill FX | NOT MEASURED | Record 2 s video per FX and count luminance flips per second. |

## UI2 result (real run, 1280x720, language en, campaign, one Chromium, load 60-75)
- Screens measured: hud, tooltip (3 checks: min text 12 px, WCAG AA contrast, no clipping), satchel, skills, tooltip-gear, tooltip-use, plus tooltip-inside-screen checks (first/last satchel cell, each edge and corner, not covering the item): 23 PASS, 0 FAIL. Lowest contrast seen on the HUD: 5.04 (AA needs 4.5); smallest HUD text 12.1 px; tooltip text 1.2x the old size confirmed.
- The run then aborted at the `campaign/map` screen: "Target page, context or browser has been closed". During the run the kernel reported killing a process for lack of memory (shared 16 GB limit, about 12 GB in use). Cause: memory pressure, not a game defect (NOT VERIFIED either way). Remaining screens, other languages (he, es) and the online mode in this script are NOT RUN.
- To finish: on an idle machine run `node tests/readability.mjs` from the repo with a static server (`python3 -m http.server 9893 --bind 127.0.0.1`), nothing else open. Screenshots of the 6 completed screens are in /mnt/project-files/serpents-oath/previews/audit/readability/.
- This does not cover 1080p/1440p/3440x1440 (UI3, UI4).
