# 12 Audio and effects - TEST MATRIX

## A. Executed
| # | Check | Method | Result |
|---|---|---|---|
| A1 | Inventory of songs, sfx, loops, buses | node import of `audio.js`, `songs33.js`, `audiodata.js` with DOM stubs (throwaway) | counts in CURRENT_STATE section 2 |
| A2 | Static review of caps, loops, death/respawn/reconnect paths | code reading with line references | FINDINGS F12-01..09 |
| A3 | Repo scan for audio assets / second AudioContext | `grep`, `find` | only trailer.ogg (launcher) and the embedded crowd recording; one AudioContext |

## B. Existing tests NOT RUN (Chromium, machine at load ~65, one-browser rule)
`tests/audio33b.mjs` (director basics, elaia/athens scenes, crowd), `tests/deathvoice.mjs`, `tests/weapon_sounds.mjs`, `tests/hitfx.mjs`, `tests/soft_fx.mjs`, `tests/remote_vfx.mjs`, `tests/nopause.mjs`. Command pattern: `PORT=<free> node tests/<name>.mjs` (read header first).

## C. Proposed measurements (steps; none run, none invented)
| # | Test | Steps | Pass criterion |
|---|---|---|---|
| C1 | Particle growth under skill storms (F12-01) | Headless Chromium on a quiet machine, `?mode=online&play=1&god=1`, console: loop 20 / 50 / 100 times `__g.fx.spawn(__g.player.pos, 30, {})` per frame for 5 s; log `__g.fx.live.length`, `__g.fx.batch.cap`, frame time, `performance.memory` if available | live count and cap stay bounded or the cost per frame is recorded; decision for a cap |
| C2 | Voice cap behaviour (F12-03) | `for (i<100) audio.sfxPlay(name)` in one frame; count `audio.active.length` and which cues were dropped | max 28; list of dropped important cues |
| C3 | Scheduling vs stalls (F12-02) | Use an `OfflineAudioContext` run as `tests/audio33b.mjs basics` does, then inject artificial main-thread stalls (busy loop 80 / 150 / 600 ms) while `audio.tick` is live and record `s.next - ctx.currentTime` | note timing error per stall |
| C4 | Long session | 1 h with F3 open: record `renderer.info.memory.*`, `audio.ks.size`, `audio.active.length`, `Object.keys(audio.loops).length` every 5 min | flat after warm-up |
| C5 | No permanent loops | Scripted: die (`g.player.dead`), retry; enter/exit a cave and the ferry; online `rt` disconnect and reconnect; after each, wait 10 s and assert `Object.keys(audio.loops)` matches the place and `audio.song.name` is the place's song | sets match |
| C6 | 3D spatial audio with many mobs | 300 mobs near, count `_spatial` rejects, CPU of `sfxPlay` | numbers |
