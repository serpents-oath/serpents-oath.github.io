# 12 Audio, music, visual FX - CURRENT STATE

Audited: master a14f652, code reading plus node data extraction (throwaway scripts with DOM stubs, deleted). No audio was played or recorded. fx2d (merged earlier) and multihit (in flight) are not re-audited.

## 1. Architecture (all EXISTS)

- One engine, `js/audio.js` (2,818 lines): WebAudio only, EVERY sound synthesized at runtime; no audio files are shipped except one embedded public-domain crowd recording (`js/crowdrec.js`, base64 inside the module, "Restaurant ambience.ogg" by stephan, Wikimedia Commons, public domain, 23 s) and the launcher's trailer (`launcher/app/ui/assets/trailer.ogg`, launcher only). `find . -name '*.mp3' -o -name '*.ogg' -o -name '*.wav'` over the repo: only the trailer. No unlicensed assets were generated or copied.
- One `AudioContext` for the whole game (`audio.js:2245`, `latencyHint: 'interactive'`; `grep AudioContext` finds a second use only in comments). Suspended/resumed with `document.hidden` (`audio.js:2314`); a context created before a user gesture is woken by the first pointer/key/touch event (`audio.js:2316-2320`), so autoplay policy is respected.
- Signal chain: sources -> buses (music with its own gentle compressor and shelf, sfx, amb, voice) -> master gain -> glue compressor -> limiter -> soft clipper (never above .95) -> mono switch -> destination, plus a generated-impulse convolution reverb with per-bus sends (`audio.js:2252-2282`).
- Director: `js/sound.js` (`g.sound`) chooses the music state (priorities `scripted > kraken > boss > combat > ship > town > explore`, `audiodata.js MUSIC_RULES`), the ambience air and the town voices; `main.js:1483` keeps the old selector only as a fallback (`g.sound.update` returns false).
- Scheduler: `setInterval(tick, 25 ms)` (`audio.js:2312`) schedules notes ahead of time on the context clock (chip channels, pads, choir, kit rendered at init).

## 2. Inventory (node import)
| Item | Count | Where |
|---|---|---|
| Own songs/themes (`SONGS`, r33 score incl. regional / combat / night / town) | 306 | `audio.js:399`, `music.js` |
| songs33 themes (town 108, region 18, landmark 33, realm 21) | 180 | `songs33.js` (`MUSIC_SET = 'songs33'` is the live set, `audiodata.js:25`) |
| One-shot sfx definitions | 209 (`SFX_NAMES`) | `audio.js:980` |
| Ambience loops | 18: sea, surf, wind, forest, birds, night, river, fire, portal, boat, sail, underworld, rain, cicadas, marsh, drips, embers, crowd | `audio.js:2008 LOOPS` |
| Battle themes per monster family (`BATTLE_OF`) | 23 | `audio.js:175-180` |
| Region music / city music / realm music maps | 23 / 36 / 4 | `audiodata.js` |
| Ship theme, Kraken set (music, rise, roar, armRise, slam, grab, hurt, sink, note) | 1 / 1 | `audiodata.js SHIP_MUSIC, KRAKEN_AUDIO` |
| Monster voices | three sounds (hit, knock, death) per family, `DV_PICK` | `js/deathvoice.js`, `audiodata.js MONSTER_FAMILIES` |
| Weapon sounds | per weapon category/material/size | `audiodata.js WEAPON_AUDIO`, `weaponsfx.js` |
| Footsteps | surface-specific with alias map | `audio.js SURFACES`, `STEP_GAIN` |

Mixing/volume: five buses `master, music, sfx, amb, voice` (`audio.js BUSES`), each with a slider 0..1 on a squared curve (`volCurve`, `audio.js:2180`) and a mute, saved in the browser (`_saveVol`), plus options `reduce` (loud effects ~5 dB softer, x.6), `calm` (ambience half), `mono`. There is no separate "UI sounds" slider (UI sfx share `sfx`); `voice` covers townsfolk speech. Doors, steps, weapons, impacts are `sfx`.

Positional audio: `_spatial(pos, max)` returns gain, pan and low-pass from listener position; the listener is set by `setListener` each frame; sounds beyond range are dropped (`audio.js:2236, 2473`).

## 3. Voice / particle caps and pools

| Mechanism | Cap | Evidence |
|---|---|---|
| Concurrent sfx voices | `MAX_SFX = 28`; steps stop at 24, extra layers at 22 (`MAX_SFX - 4/-6`); per-name minimum gap `def.gap ?? .035 s`; `_prune` drops ended entries | `audio.js:2165, 2443-2468, 2514, 2532` |
| Karplus-Strong note cache | 110 entries, oldest evicted | `audio.js:2414` |
| Ambience loops | start lazily, die 4 s after reaching gain 0 (sources stopped, node disconnected, entry deleted) | `audio.js:2758-2790 _loopTick` |
| Songs | one current `this.song`, cross-fade out list `this.fading`; same name again is a no-op; a re-requested fading song is taken back, not duplicated | `audio.js:2544-2566` |
| Town crowd | one recording copy, looped seamlessly | `audio.js:2131-2150` |
| 2D skill FX (fx2d) | one InstancedMesh, fixed pool `MAX = 256`; per-cast budget shrinks as the pool fills; other players' casts get half, only near the camera | `fx2d.js:27-44, 275` |
| Hit-effect sprites (hitfx) | `POOL = 128` | `hitfx.js:120` |
| Weapon trails | `TRAIL_MAX = 64` vertices | `fx.js:13` |
| Particles (`Particles`, entities.js) | NO hard cap: `spawn` pops from a pool or allocates a new record; count scaled x.5 (low tier) / x.8 (medium) by `fxCount`; `live.splice` per death; `ParticleBatch.grow` doubles capacity on demand | `entities.js:88-130`, `pxfx.js:83`, `fxbatch.js:83-85` |
| Particle drawing | one InstancedMesh, one draw call, sorted back to front each frame | `fxbatch.js:55-100` |

## 4. Death / respawn / reconnect behaviour (static reading)
- Death plays `audio.play('fate')` directly (`main.js:1042`); the director sets `M.scripted` while `g.player.dead` (`sound.js:198`); on retry `g.musicAuto = true` (`main.js:1059`) and when the director leaves `scripted` it records `M.track = audio.current` ('fate'), then the next `want()` differs from it and `audio.play(W.id)` fades to the place's music. `fate` is a finite song replaced by the next `play()`.
- Ambience is recomputed from world state every director tick, so a loop left on after a state change (death, realm exit, zone change) goes to gain 0 and is torn down in ~4 s (`air()` in `sound.js:222+`, `_loopTick`). The only override that holds is `g.ambOverride` (opening cutscene), cleared in `opening.js:244`.
- Reconnect / online: audio is entirely local. `online/layer.js` and `realtime.js` do not touch `audio` for reconnect (grep: no `audio.` call in the reconnect path found); a dropped connection cannot start a loop. Remote players' skill sounds/effects arrive through `online/remotefx.js` and are thinned (half budget, near only).
- Stop-all helper `audio.stopLoops()` exists but is never called by the game (`grep`), so nothing depends on it.

## 5. Tests that already exist
`tests/audio33b.mjs` (director, songs33, crowd bus), `tests/deathvoice.mjs`, `tests/weapon_sounds.mjs`, `tests/hitfx.mjs`, `tests/soft_fx.mjs`, `tests/remote_vfx.mjs`, `tests/nopause.mjs`. All need headless Chromium: NOT RUN in this audit (one-Chromium rule, load ~65).

## 6. Unknowns / NOT MEASURED
Audio underruns, audio memory, main-thread ms of `tick()` and of note scheduling, P95 FPS with 20/50/100 overlapping skills, behaviour of the 28-voice cap under load (does a dropped voice include important cues?), zone-transition crossfade behaviour in play, long-session memory. Exact procedures in TEST_MATRIX.
