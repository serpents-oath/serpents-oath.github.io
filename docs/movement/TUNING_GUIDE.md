# Movement V2 — tuning guide

## Switches
- `?mv2=0` / `?mv2=1` for one page; otherwise the pref `movementV2` (`js/prefs.js`, default **true**; `setPref('movementV2', false)` in the console, or clear `so_prefs`). **Off = the exact old lines run.**
- `?movementlab=1` opens the developer overlay (not reachable otherwise; it is a separate module loaded only for that query).

## Where the numbers live
`js/movement.js` `DEFAULTS` (profiles `ground` = plain walk/run, `sprint`, `combat` = guard raised, rope drag, walking through a blow) and `MV.cfg.gaitK`.
| field | meaning | range from the brief | now (ground / sprint / combat) |
|---|---|---|---|
| `accel90` ms | rest to 90 % of target speed | run 80-160, sprint 100-200 | 110 / 150 / 110 |
| `brake10` ms | speed to 10 % after the stick is let go | 80-170 | 100 / 120 / 80 |
| `reverse90` ms | stick pushed the other way, to 90 % of the new speed | 120-240 | 170 / 210 / 150 |
| `turn90` ms | stick pushed sideways, to 90 % of the new velocity | — | 120 / 150 / 110 |
| `face90` ms | heading to 90 % of a turn (old game: 250) | 90-180 | 130 / 140 / 150 |
| `maxTurn` rad/s | fastest heading swing (stops a 180 from snapping) | — | 18 / 16 / 14 |
| `leanK`, `leanMax` | cosmetic lean per m/s^2 and its cap (rad) | — | .006,.07 / .006,.09 / .004,.05 |
| `gaitK` /s | how closely the stride's speed estimate follows a brake (old 14) | — | 70 |
Never changes: top speeds, `BASE_SPEED`, sprint 1.65, guard .45, skills, dash distances, cooldowns, hitboxes.

## Movement Lab (`?movementlab=1`)
Top-left panel: white arrow = stick (world direction), green = real velocity, amber = heading; mode, speed against target, frame-time p50/p95/p99
(of the browser's frames), a **V2** checkbox (old movement vs V2 live), a profile selector with sliders for every number above, **Save preset** /
**Restore** (localStorage `so_mvlab`), **Defaults**. Changes affect the open page only (and the preset on this browser). To make a value permanent, edit `DEFAULTS`.

## How to tune
1. Feel too floaty at start: lower `accel90` (stay >= 80). Too abrupt: raise. 2. Skating on release: lower `brake10`; precision fights want the `combat` profile short.
3. Turns lazy: lower `face90`; spinning/snapping: lower `maxTurn`. 4. Leaning too much: lower `leanK`. 5. Re-run `node tests/movement_v2.mjs` (checks the brief's windows) and
`tests/movement_baseline.mjs` (writes the table).
Rule of thumb: a curve reaches 50 % of its way after `t90 * 0.30`, so `accel90 110` gives half speed after 33 ms — the first frame already moves.
