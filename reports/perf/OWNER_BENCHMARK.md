# Owner benchmark — what Roy presses, what he sends

The numbers that matter are the ones from Roy's PC (RTX 4070 Laptop, 2560x1494 drawing buffer at 150 % Windows
scaling, his runs of 14.11). The development machine has no graphics card (software rendering), so GPU time and real
frame rates can only be measured by this benchmark on his PC.

**Next run: on the normal, highest graphics quality (Settings: Graphics quality HIGH).** The four runs of 14.11 were on
MEDIUM; the 160 FPS target must hold on HIGH. The first line of the report now says `QUALITY HIGH` / `QUALITY MEDIUM`.
Standard spots: Athens, a master village, the monster field outside it standing still (start the test after ~1.5 min
there), a fight there.

## How to run it (about 1.5 minutes)

1. Start the game from the launcher as usual (CAMPAIGN gives the most complete run; BETA ONLINE also works).
2. Go to a place where the game is slow (a master village, Athens, or a fight) and stand still.
   Use the window/fullscreen mode and the screen you normally play on.
3. Press **Ctrl + Shift + F9** (all three together).
4. A small box appears at the top: "Performance test — please don't touch anything". Do not move the mouse or press keys
   until it says "Done". (**Esc** stops it early; the game is put back the same way.)
5. When it is done, the box shows the result text. Press **Copy** and paste it into WhatsApp / e-mail to the developer,
   or press **Save file** (a Windows "Save As" window asks where to save `serpents-oath-perf-<date>.txt`; send that file).
6. Press **Close**. The game is exactly as it was before the test.

Running it twice (once in a quiet spot, once in the slow spot) is the most useful.

## What it does

- Records the environment: the graphics card name, WebGL2, the screen and window size, the device pixel ratio
  (Windows scaling), the canvas size, the real drawing-buffer size, every image the game draws into (main view with its
  anti-aliasing, post pass, sun shadow map size), the refresh rate (from the launcher), V-Sync, the FPS limit, the
  graphics quality setting.
- Measures 6 s of normal play: frame time median / P95 / P99, average FPS, 1% low (= 1000 / the P99 frame time), frames
  slower than 33 ms and 50 ms, the main thread's CPU time per frame (and how much of it is sending the draw calls), the
  **GPU time** per frame (WebGL timer query; "NOT MEASURED" if the browser does not offer it), draw calls, triangles.
- Then switches one thing at a time for ~2.5 s, with a normal stretch after each (A/B/A):
  H75/H50 render scale 0.75 and 0.5 · E sun shadow pass skipped · N shadow map at half size · F1 post pass (outlines,
  colour) replaced by a plain copy · F2 anti-aliasing (MSAA) off · G see-through effects and particles hidden ·
  C animation poses held · L HUD and minimap updates off · I a minimal scene (floor only) through the same renderer ·
  B the world held still (campaign only) · D monsters' AI off (campaign only) · XS / XW the newest savings switched
  off one at a time (still scenery walked and drawn as before; town shadows not pooled) · K far land and grass reduced.
  Online, B and D are skipped (the world is shared). All changes are visual only and are put back exactly.
- The last line of each test says how much faster (−) or slower (+) the frame was than the normal stretches around it,
  and "CPU vs A" how many ms of main-thread time it saved. With V-Sync on and the game at the screen's rate, frame time
  cannot move; read the CPU column.
- SPLIT (two lines): where the baseline frame's main-thread time goes: the main loop's phases (input+ui, online,
  player, monsters, townsfolk, see-through, HUD+minimap, render...) and, inside render, the rig-batch hooks, three.js's
  matrix walk, the sun's shadow pass and the rest (scene walk, culling, draw calls, post); the audio timer apart.
- DRAWS / NODES: one frame's draw calls by owner (monsters, hero, other people, scenery groups, effects...), view and
  shadow pass apart, and how many scene-graph nodes three.js walks (and how many it no longer walks: still groups).
- ACTORS: monsters, animals, other players and NPCs alive and in view.

## What the developer reads from it

- If H50 (half resolution) makes frames much faster and the GPU column is near the frame time: the pixel load is the
  limit (graphics-card bound). If the frame time barely changes: the CPU (game code / draw submission) is the limit.
  (14.11: CPU-bound on every spot; GPU ~5 ms.)
- E/N show what the sun shadows cost on his card, F1/F2 the post pass and anti-aliasing, G the effects.
- XS / XW: a positive "CPU vs A" is what that saving gives on his PC.

## Notes

- Nothing is sent anywhere by the test; only Copy/Save hand the text to Roy.
- The chord does nothing unless pressed; nothing in the game or the launcher used Ctrl+Shift+F9 before. F3, Shift+F3 and
  Ctrl+Shift+F3 keep their old meaning (the F3 overlay / copy its line).
- **Save file** is an ordinary download. The launcher's game window has no download handler of its own, so Electron
  falls back to its default, which opens the Windows "Save As" dialog. This was not tried inside the launcher here
  (Electron is not on the development machine). If no dialog appears, use **Copy**.
