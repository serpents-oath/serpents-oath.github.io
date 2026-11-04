# Roadmap

Active priorities only. The client sets direction; this file records it. No dates unless the client gives them.

## Now
1. **Studio setup** — project docs, rules, skills (this round).
2. **Mouse-aim** (merged to master 097c017; confirm done) and stabilise everything on master since v37.
3. **Main character look** — match the reference video, delivered as a preview for approval.
4. **GPU / performance** — per the GPU brief; the measured bottleneck is CPU render submission (town ~10-13 ms).

## Next
- **Release v38** when the client asks: the unreleased master work listed in `BACKLOG.md`, plus SQL fixes (K1).
- Real-hardware checks the sandbox cannot do: controller on a real pad, F3 numbers, GPU atlas.

## Later (stated by existing docs/specs, not scheduled)
- Campaign story beyond the current chapters (`PROGRESSION.md`: from chapter 6 the story is grind-gated by design;
  `js/progress.js CHAPTER_LEVEL` lists 16 chapter levels up to 300). Online levels also run to 300 (`balance.js`).
- BETA ONLINE growth: more shared content and economy tuning (inferred from the pace of online work in git history).

## Dependencies and constraints
- Every DB change ships as SQL the client runs before publishing; the release must not need SQL that is not live yet.
- Releases: tag `v<BUILD_ROUND>`; launcher 1.4.0+ self-updates from the signed manifest.
