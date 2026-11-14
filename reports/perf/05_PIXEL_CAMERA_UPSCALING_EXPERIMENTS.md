# 05 — Pixel camera / upscaling experiments (video 2 ideas)

All three flags are **off by default** and change nothing unless put in the URL. Machine: see 01 (SwiftShader).

**Roy's run settles it (01): his GPU uses 5.2 ms of a 16.7 ms frame.** Half resolution (H50) brings that to 2.3 ms
but leaves his frame and CPU unchanged. These pixel-side ideas are **of low value on his machine** and were not
pursued further. They stay as off-by-default flags for weaker GPUs (laptops on integrated graphics, phones).

## V2A — render at a lower internal resolution, upscale

| | |
|---|---|
| Hypothesis | at 4K the view + MSAA + post shade 8.29 MP x 4 samples per frame; a lower internal scale cuts that linearly |
| Flag | `?rscale=0.5..1` (render.js `EXP166.rscale`, sets the main renderer's `R.benchScale`; view and post shrink, the canvas is stretched with `image-rendering: pixelated`). The owner benchmark's H75 / H50 rows do the same for one segment and restore. |
| Evidence here | Athens benchmark: H75 **−13 %**, H50 **−19 %** of frame time, CPU unchanged (pixel cost only). SwiftShader shades on the CPU, so this is the direction, not the size. |
| Look | screenshots 960x540 Athens, scale 1 / 0.75 / 0.5 (taken, not committed): at 0.5 edges and the outline are visibly blockier and text-like detail (signs, faces) softens; the hero stays readable. 0.75 is close to 1 at a glance. |
| GPU | Roy's H50 row: GPU 5.1 → 2.3 ms, frame 16.7 → 16.7, CPU unchanged. **Not pixel-bound.** |
| Decision | **not enabled.** It changes the look; it is a setting for Roy to choose (a "render scale" option in graphics settings, or an automatic cap above e.g. 4 MP), after his benchmark. |

## V2B — snap the camera to the pixel grid, compensate the residual in screen space

| | |
|---|---|
| Hypothesis | with a low-resolution target, sub-pixel camera motion makes the whole picture shimmer ("pixel crawl"); snapping the camera to whole view pixels and shifting the canvas by the remainder keeps the picture stable while motion stays smooth |
| Flag | `?v2b=1` (render.js `v2bSnap`: snaps the camera in its own right/up plane at `R.focusDist`, shifts the canvas CSS by the residual, restores the camera after the render) |
| Evidence here | `hires=0`, view 320x180, the camera panned in 0.2-px steps, 24 frames: pixels changed frame to frame **47.4 % plain vs 3.8 % snapped**; pixels different from frame 0: 74 % vs 67 % (perspective parallax remains: only the focus plane is exact). R.render CPU 9.0 vs 8.6 ms (noise): free on the CPU. |
| Where it applies | only where one view pixel is bigger than one device pixel: the low tier (2-device-px grid), `hires=0`, or a render scale < 1 (V2A). **On the default HIRES path one view pixel is one device pixel, so there is nothing to compensate**: V2B does nothing for Roy's current setting. |
| Not measurable here | how the motion feels at 60+ FPS, whether the 1-px canvas shift is visible at the screen edge, click/aim offset of half a view pixel. Roy must look at it (`?hires=0&v2b=1` vs `?hires=0`). |
| Decision | **left off.** Useful together with V2A if Roy adopts a render scale; worth nothing alone on HIRES. |

## V2C — rotate the camera in screen space / cache the background under rotation

The game camera's yaw is fixed (π/4); only dialogue shots turn it. There is no free camera rotation to optimise.
**Not applicable**, no code.

## Roy's machine

Answered by his first run: H75/H50, F1, F2 and N do not change his frame (GPU 5.2 ms, CPU-bound). Not needed: a look
at `?rscale` / `?v2b` in motion (they would only matter on a GPU-bound machine).
