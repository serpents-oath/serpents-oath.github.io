# World visual upgrade: performance, baseline vs after

Measured with `tools/perf.mjs` (`X='&wvu=0'` against `X='&wvu=1'`), headless Chromium with SwiftShader (software GL, no
GPU), 1280 x 720, 2048 shadow map, on 2026-11-07.

**Read the counts, not the milliseconds.** Draw calls, triangles and programs are exact. The machine was shared with
other agents (load average 40-50 on 4 cores), so the millisecond columns are noise: the same scene moved by 3x between
runs. Roy's F3 overlay on his PC is the real GPU figure.

## 1. Scenes

| scene | flag | draw calls (shadow) | triangles (incl. shadow) | programs | geometries | textures |
|---|---|---|---|---|---|---|
| Elaia centre, campaign 15:00 | off | 371 (223) | 0.56 M | 78 | 421 | 120 |
| Elaia centre, campaign 15:00 | on, before the building texture array | 478 (287) | 0.54 M | 76 | 385 | 110 |
| Elaia centre, campaign 15:00 | **on (final)** | **393 (212)** | **0.47 M** | 78 | 336 | 104 |
| Forest near Larisa | off | 110 (50) | 1.29 M | 62 | 164 | 71 |
| Forest near Larisa | on | 113 (51) | 1.44 M | 63 | 165 | 72 |
| Athens | off | 429 (197) | 0.67 M | 78 | 456 | 132 |
| Athens | on | 313 (180) * | 0.62 M | 78 | 466 | 138 |
| Online, Elaia, level 40 | off | 60 (7) | 0.43 M | 69 | 95 | 29 |
| Online, Elaia, level 40 | on | 60 (7) | 0.43 M | 68 | 99 | 30 |
| Phase 1 spot (coast), campaign | off / on (Phase 1) | 87 / 115 | 0.80 / 0.57 M | 64 / 64 | | |

\* Athens on: the median of 3 frames ranged 313-446, because the crowd's rig batching had not settled. Treat it as
"no more than off". It was measured before the building texture array, which only lowers the count.

## 2. What the numbers say

- **Draw calls.**
  - Elaia's farms and market add 22 draws (+6%) once each building is one painted mesh. Before the texture array it was
    +107, because each building had about 10 materials.
  - Trees add a few draws: each local cousin (fruit species, juniper, autumn oak and so on) is its own instanced mesh
    per chunk. Forest +3.
  - No new draws come from the ground (same mesh and material per chunk) or from water (it replaces the old material).
- **Triangles.**
  - Forest +12% (1.29 to 1.44 M with shadows), because the concept trees carry more shape than the old ones.
  - Towns are lower: Elaia 0.56 to 0.47 M, Athens 0.67 to 0.62 M. The fitted buildings are lighter than the game's own
    detailed props.
  - The commonest tree, the young olive T01, was cut from 3.9k to 2.9k tris for this. The old olive is 0.6k.
- **Programs.** At most +1 (the buildings' texture-array material). The ground and water keep their program counts.
- **Memory.**
  - The ground texture array is 128 x 128 x 32 RGBA (2 MB with mips).
  - The building texture array is 64 x 64 x 37 (0.8 MB with mips).
  - The trees replace the old geometry in the cache: one geometry per kind, plus cousins.
  - No downloads: everything is built at load from code.
- **Load.** Building the 50 tree geometries, the 32 ground layers and the building array happens once at start, behind
  the loading screen. No figure was taken on this machine's load (see the note above).

## 3. Budgets enforced (tests/wvu_poc.mjs)

- trees: 7,000 tris and 1 draw each (12,000 for T14 and T49, 8,000 for T03)
- buildings: 6,000 tris and 16 draws before baking (in practice 1-3 draws)
- kit pieces: 3,000 tris and 8 draws
- every test passes; see VISUAL_QA.md

## 4. Known costs and how to lower them

1. **Trees.** There is no geometry LOD yet. The world's instanced trees draw at full detail out to the chunk view
   distance, as before. If Roy's F3 shows the forest frame time up, give the heaviest concepts a lighter far geometry,
   or lower the tufts per tip as was done for T01.
2. **Shadow pass.** The tree concepts cast as before (same casters). Their extra triangles are counted twice, once in the
   main pass and once in the shadow pass.
3. **Rollback.** `?wvu=0` or the pref turns everything off at once.
