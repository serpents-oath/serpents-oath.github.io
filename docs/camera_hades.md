# The Hades camera, and ours (Roy 09.11)

Roy: "Look at how the camera moves in Hades; I want it to be like that in ours."

## Research, and how far it can be trusted

Web research was thin. Supergiant has not published a camera talk or post-mortem I could find, and the search results were
mostly generic camera-design pages. What was confirmed from sources:

- Hades is presented in an isometric (three-quarter, fixed-angle) view; Supergiant moved the game from its own C# / XNA engine
  to a C++ engine based on The Forge during development. Source: https://en.wikipedia.org/wiki/Hades_(video_game)
- Players report the zoomed-out isometric view is a comfort issue for some and that the camera has no close-up option
  (a Steam thread asking for a camera mod; no answer about follow behaviour, bounds or lag). Source:
  https://steamcommunity.com/app/1145360/discussions/0/2997669713997048459/
- General camera-system background consulted, not Hades-specific: https://pixune.com/blog/game-camera-setups/ and
  https://www.socratopia.app/library/game-design-compelling-en/chapter-14

Everything below about how the camera *moves* is therefore from play experience of the game (unverified against a primary
source), and should be read as a description of the target feel, not a quote from Supergiant:

1. Fixed angle. The pitch and yaw never change; the camera only translates (and zooms a little in set pieces).
2. Soft follow. The camera trails Zagreus on a short, critically damped-feeling lag. It never snaps in normal play and never
   oscillates, so a dash or a turn does not jerk the picture.
3. Slight look-ahead. The view leans a little the way he is moving / dashing, so there is more screen in front of him than behind.
4. He sits slightly below the middle of the screen (more room above, where the room's threats come from).
5. Room-bounded. The camera is clamped to the room's playfield, so it stops at room edges and never shows empty void; in small
   rooms it is nearly static.
6. Set pieces move it on purpose: a slow pull-back for boss introductions and arena fights, a glide to an NPC / boss in
   conversations and room reveals, small shakes on heavy hits, and a hard cut (not a swoop) when a new room loads.

## What our game does (js/camhades.js, behind the pref `cameraStyle`)

| Hades behaviour | Ours |
|---|---|
| fixed angle | unchanged: yaw PI/4, pitch .98 (main.js). Only the look point moves. N-up minimap / map and "W walks north" are untouched |
| soft critically damped follow | exact critically damped spring on the look point (`HC.W_XZ` 5.5/s ground, `HC.W_Y` 9/s height); no overshoot at any frame rate (exact step, dt bounded to 1/20 s, target taken at mid-step) |
| look-ahead | smoothed velocity (`VEL_RATE`), lean along it up to `LA_MAX` 2.2 m between `LA_V0` 1 and `LA_V1` 5 m/s, smoothed again (`LA_RATE`); bounded by construction, passes through zero on a reversal; off under the OS "reduce motion" setting and in cut scenes |
| mouse lean (Roy's clarification, the main feature) | the look point drifts toward the cursor in every direction: cursor offset from the screen's middle (-1..1) minus a `MOUSE_DEAD` .14 dead zone, times `MOUSE_X` 3.4 m / `MOUSE_Y` 2.6 m, eased (`MOUSE_RATE` 4/s) and fed to the spring so it is also damped; returns to her when the cursor is centred. Off over the HUD / windows (`input.overCanvas`), outside the window, with a menu or dialogue open, in a cut scene, on touch, in keyboard-only or controller mode, under reduce-motion. Strength pref `camLook` 0-200% (slider in Settings > Camera; 0 = off). Raycasts (click-to-move, mouse aim) use the real camera, so they stay correct |
| hero below middle | look point shifted `DROP` .7 m up-screen |
| room / world bounds | soft clamp (tanh ease, `EDGE_SOFT` 14 m inside `EDGE_MARGIN` 8 m) at the mainland edge (terrain HALF), so the view never shows past the sea surround. Not applied in dungeon realms (no common bounds; their own camera framing is kept) |
| mountains beside her (peek89, Roy 11.11) | `js/camterrain.js`: each frame the smallest lift (0..1: distance x (1 + `CT.K_OUT` .55 s), pitch + `CT.DPITCH` .42 s, "zoom out" up and back) that keeps the camera `CAM_CLR` m above the ground, the ground out of the 4 m near plane and her chest in sight; eased in (`RISE` 9/s), held `HOLD` .6 s, eased back (`FALL` 1.6/s) to the player's own zoom. 0 on open ground (camera unchanged). Both camera styles; overworld only (not in the realms, at a grave or in a talk shot) |
| hard cut on new room | a jump of more than `SNAP_DIST` 7 m in a frame (teleport, respawn, boarding, zone change) snaps the spring onto her; main.js's existing camEase treats it as a cut, no swoop |
| boss pull-back | already there: `g.camWide` (giants, knights, boss caves) steps the camera back; not changed |
| talk / reveal focus | already there: dialogue camera, `S.camTo`, `g.cam.focus` (death grave); the spring keeps tracking her under them so the return is short |
| shake on hits | unchanged (`g.shake`, `g.impact`, pref `shake`); applied after the follow |

`cameraStyle: 'classic'` runs the previous code exactly (lerp 9/s on the look point). Settings > Camera has a toggle
(he / en / es). All constants are in the `HC` object at the top of js/camhades.js; tune them there.

Not verified: how it feels on a real GPU at a steady 60-144 fps with a controller or keys. Tests ran on a slow software
renderer. Roy should try it and adjust `W_XZ` (lag), `LA_MAX` (lean), `DROP`.
