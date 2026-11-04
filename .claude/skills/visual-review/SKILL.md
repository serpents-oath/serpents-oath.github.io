---
name: visual-review
description: Review rendered visuals and UI of Serpent's Oath against its art direction (16-bit painterly pixel art, shared world palette, parchment UI) and readability rules. Use after any change to models, materials, effects, HUD/windows, or when the client says something "looks wrong".
argument-hint: "<what changed / what to look at>"
---

# Visual review: $ARGUMENTS

## Reference (read only what applies)
- `DESIGN.md` "Art direction" and the camera rules. The two reference images it names are under `/mnt/project-files/medusa-game/ref/`.
- `js/worldpal.js`: the one shared palette (4 to 6 painted tones per material, a cool violet shade, a warm light). `js/pxart.js`: texel-painted textures, NearestFilter, hand-made mips.
- `ENGINE.md` "Render": a low-res pixel buffer with an outline and dither post pass, and MeshToonMaterial through `models.js mat()`.
- The client's design kit, when the UI is involved: `/mnt/project-files/serpents-oath/design-kit/KIT.md`.

## Look at it
- Render the exact case headless. Copy the nearest test (for example `tests/hitfx.mjs`, `tests/creator_looks.mjs`, `tests/see_through.mjs`) or open a viewer page in `tools/`: `foes-lineup.html`, `lineup.html`, `gear-view.html`, `items-gallery.html`, `props-view.html`, `ui-view.html`, `city-street.html`, `hands-view.html`, `arms-view.html`. Serve the repo root with `python3 -m http.server <port>`.
- Point every screenshot env var (`SHOTS`, `PSHOT`, `OUT`) at the scratchpad, not `/mnt/project-files`. Only images the client asked for go to the shared folder.
- Open the images with the Read tool and compare them against the reference: silhouette from the fixed 3/4 camera, outline weight, the palette (no off-palette saturated colors), texel density, and shimmer or mip blur.

## UI rules
- Layout is never mirrored by language. Only the text lines are RTL in Hebrew. Check he, en and es at 1280x720 and 1920x1080.
- Readability: `tests/readability.mjs` measures every visible text. Run it after any UI or font change.
- Reuse the existing window and HUD components (`js/winmgr.js`, `js/hudopts.js`, `style.css`) before adding new styles.

## Output
For each issue: where, what is wrong compared with the reference, and the suggested fix (file). Separate the must-fix items from taste notes. Note that SwiftShader rendering can differ from a real GPU in precision and banding.
