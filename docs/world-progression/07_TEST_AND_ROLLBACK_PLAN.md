# 07 — Test and rollback plan (lvl51)

## Tests added: `tests/city_levels.mjs` (`PORT=<free> node tests/city_levels.mjs [tables|online|campaign]`)
* tables (node): (a) every early city 25 m out of its edge: field and species in 7-15, all directions; (b) every road polyline: <= 7 levels per 200 m except the listed seams, early roads rise then fall to the next doorstep; (c) doorstep medians strictly increase over ten tiers, far cities above 15; (d) party dungeons vs their town (+-10 or the listed exception), boss caves, 200 sampled ordinary caves all 12+; (e) deterministic with `Math.random` forbidden; (f) campaign lift equals the online level at the Athens/Piraeus doorsteps, Val's home low, far lands untouched; (g) aggression table, size constant, cost (`bandAt` ~0.1 ms), kill switch.
* online / campaign (headless Chromium): spots round the early towns (none inside, species 7-15), size x1.1 vs the kill-switch page (height, radius, model; knock-back height and HP identical), bosses not scaled, aggression probes (passive 5/9, small radius 12, cave one step up, boss/story exempt), a real cave by Athens: 12+ and +%, page errors none.
* Tool: `node tools/world_levels.mjs [--csv|--maps|--old]` (table, PNG/SVG overlay, before/after).

## Existing suites updated (they pinned the old rules)
See the final report (which assertions changed and why).

## Rollback
`?lvl51=0` per page, the pref `cityLevels` for everyone, or revert the merge. No data to restore.
