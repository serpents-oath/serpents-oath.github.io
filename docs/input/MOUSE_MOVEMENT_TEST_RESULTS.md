# Mouse movement: test results

Only what was actually run is listed here. Branch `mouse48` (from master c723fb9). The headless Chromium (swiftshader) runs the game at about 2 fps, and other agents were loading the machine at the same time (load average 9 to 14), so the live checks poll states instead of sleeping fixed times and speeds are measured in game time (`__g.time`).

## tests/mouse_move.mjs (new)

Last full run: **124 passed, 0 failed** (`PORT=9753 node tests/mouse_move.mjs`, about 10 minutes). Earlier runs of the same file went 121/3, 123/1 and 117/4; the failures were harness timing under load (a spot not yet on screen while the camera was still gliding after a hop, a Settings window read before it had drawn), and the waits were fixed in the test. No product code changed because of them.

- Unit part (40 checks, `UNIT=1 node tests/mouse_move.mjs` runs only these): camera-ray picking against the heightfield, snap tolerance, straight line vs. A* around walls, refusing water / blocked / unreachable, window and node caps, the 2 ms clock cap, the follower at 30 / 60 / 144 fps with Movement V2, the throttle (last click wins), the marker numbers and art, and the `controlMode` pref.
- Live, campaign: a click on open ground walks there and stops within the pixel error plus the arrival radius; the marker sits on the ground; idle afterwards; W and arrow keys move her 0.00 m in mouse mode; a click on the HUD, with a text field focused, or with a menu open does nothing; a click in the middle of a thick building is refused with the cue; Space rolls while navigating and the walk carries on; Left Shift sprints faster than the walk; Guard works on its key; a burst of 12 clicks is throttled, the last wins, one marker object; switching mode drops the destination; the Settings button flips the mode and persists it; WASD mode (`?mouse=0`) is unchanged.
- Live, online: the same, plus a network counter that patches fetch / XHR / WebSocket / beacon: **0 extra sends** from a click, and the position sync is the game's own.
- In-game planning time: P50 0 to 0.1 ms, P95 0.2 ms in the last run (earlier runs: up to 1.3 to 4 ms). Pure-world bench (231 of 232 plans ok): P50 0.13 ms, P95 7.7 ms, max 31 ms, with the clock cap in the planner.

Not exercised live: **refusal of a click on deep water** (from the shore in Elaia no deep water is on screen). It is covered by the unit tests and the depth rule in the probe only.

## Existing suites, branch vs. master

| Suite | Branch | Master | Note |
|---|---|---|---|
| movement_v2 | 36/0 | not rerun | |
| movement baseline | ran clean, 0 page errors | | the run rewrote `docs/movement/BASELINE.json`; that was reverted, not part of this change |
| guard_pose | 81/0 | not rerun | |
| minimap_north | 36/0 | not rerun | |
| shift_run | 16/0 | not rerun | |
| walkatk | 59/0 | not rerun | |
| gamepad | 121/0 | | |
| hitreact | 34/0 | | |
| r33_cursor | 19/0 | | |
| r33_physics | 37/37 | 37/37 | |
| settings_v2 | 58/0 (after fix) | | my first Settings row made 2 "home picture large enough" checks fail; the row is now shown in-game only |
| nopause | 67/2 | 67/2 | the same 2 fail on master: "a click on the game is a blow" (campaign, online) |
| mouse_aim | 26/1 | 26/1 | the same 1 fails on master: "keyboard: the nearest foe is auto-targeted" |
| orientation | flaky | flaky | the online W/A/S/D walk checks fail intermittently under load, also on master |
| pad2 | 112 passes, 1 fail | not compared | timed out at 900 s; the one fail ("ran to the end") came from the closed page, so it is **inconclusive** |

## Not run

The known master failures listed in the brief (online_mobs "scale", online_bestiary section 5, jobs_places Elaia shelves, mapicons crowded-Elaia, worldlife "scene updaters cost", skills_combat 4 BEU fails, online_balance stalker 292 vs 289) were not run; this change touches none of those areas (no server, mob, balance or world data). No test was run on a real touch device, with a real gamepad, or in a real (non-headless) browser. The reduced-motion path is covered by number checks, not by a screenshot.

## mouse50 (marker leaves at once; monsters keep their click)

Run on branch mouse50: `tests/mouse_move.mjs` 132/0 (about 2 fps headless, polling waits); movement_v2 36/0; r33_cursor 19/0; gamepad 121/0; mouse_aim 26/1 (the one failure, 'keyboard: the nearest foe is auto-targeted', is the known master failure); nopause was not rerun. Checks added to `tests/mouse_move.mjs`: the checks added to `tests/mouse_move.mjs`: the marker is gone (not visible) 0.6 s of game time after the click while she is still walking and stays gone; the sword cursor shows over a monster in Mouse mode; RMB on a monster makes no plan, no walk order and no marker. The default-pref checks now expect `mouse`.
