// World visual upgrade: the honest status of every catalogue id that has a runtime asset (plain data, read by
// tools/wvu-manifest.mjs to write docs/world_upgrade/ASSET_MANIFEST.json, and by tests/wvu_poc.mjs, which fails if an id
// listed here does not build). An id missing here is `planned`.
//   generated   a real runtime asset/material exists (js/wvu/registry.js or js/wvu/materials.js)
//   validated   it passed its automated checks (budget, collider, tiling 5 x 5 with no seam, shader compiles)
//   integrated  it is wired into the real world under the flag (where: says where)
// Each entry: [status, renderPath, where (integrated) or why not]
const G = 'js/wvu/materials.js MATERIALS (painted, 8 m tile, ground texture array) + js/wvu/terrain.js (ground shader)';
const W = 'js/wvu/water.js (derived from water.js\'s live shader, world-wide)';
export const STATUS = {
  // water (shader family; validated = compiles in the gallery and in game, no shader errors)
  M01: ['integrated', W, 'all open sea between 1.5 and 8 m deep: crescent wavelets'],
  M02: ['integrated', W, 'the sea shelf under 1.7 m: turquoise bands and a two-tone sun-net'],
  M03: ['integrated', W, 'sea deeper than ~8 m: navy steps and long swell lines'],
  M04: ['integrated', W, 'every river: clear teal over a pebbled bed, downstream streaks'],
  M05: ['integrated', W, 'rivers where they run fast (flow > 1.1): white water racing downstream'],
  M06: ['integrated', W, 'every lake (water above sea level that does not flow): green-blue, lily pads on the shallows'],
  M07: ['integrated', W, 'water in the MARSH biome (the lake margins): murky, duckweed'],
  M08: ['integrated', W, 'every sea and lake shore: a narrow lace band at the waterline and a thin second line'],
  // ground
  M09: ['integrated', G, 'MEADOW biome, half of the OLIVE groves, orchard / pasture / fallow fields'],
  M10: ['integrated', G, 'OLIVE groves (dry half), SCRUB, wheat and barley fields'],
  M11: ['integrated', G, 'FOREST and PINE floors'],
  M12: ['integrated', G, 'moss patches in the forests; the DARK lands'],
  M13: ['integrated', G, 'clover patches in the meadows'],
  M14: ['integrated', G, 'GARDEN, the starting isle, the HEROES fields'],
  M15: ['integrated', G, 'every road (packed path), lowlands'],
  M16: ['integrated', G, 'town ground (terrain.js townGroundAt), ploughed fields, vineyards, kitchen gardens'],
  M17: ['integrated', G, 'MARSH biome'],
  M18: ['integrated', G, 'cracked patches in the SCRUB'],
  M19: ['integrated', G, 'FARM biome outside the laid-out fields'],
  M20: ['integrated', G, 'VOLCANIC biome'],
  M21: ['integrated', G, 'sand away from the sea (dunes inland, lake beaches)'],
  M22: ['integrated', G, 'sea beaches'],
  M23: ['validated', G, 'not placed: the map has no desert (kept for a desert region)'],
  M24: ['integrated', G, 'a pebble strip at every sea waterline and river bank on sand'],
  M25: ['integrated', G, 'roads over rock (mountain roads)'],
  M26: ['integrated', G, 'ROCK on the flat'],
  M27: ['integrated', G, 'ROCK on steep ground and cliffs'],
  M28: ['integrated', G + '; js/wvu/ground.js (draped patch)', 'all town paving (streets, squares, quays) and the PoC yard'],
  M29: ['validated', G, 'not placed yet: temple floors (buildings phase)'],
  M30: ['validated', G, 'not placed yet: house and bath floors (buildings phase)'],
  M31: ['validated', G, 'not placed yet: temple floors (buildings phase)'],
  M32: ['validated', G, 'not placed yet: courtyards (buildings phase)'],
  M33: ['integrated', G, 'SNOW biome'],
  M34: ['integrated', G, 'roads over snow'],
  M35: ['integrated', G + ' + ' + W, 'water lying in the SNOW biome freezes (thick ice); the current map has little or none'],
  M36: ['integrated', G + ' + ' + W, 'the same, where the ice is thin (shallows)'],
  M37: ['validated', G, 'not placed: no lava in the world; painting it would read as a hazard that does not exist'],
  M38: ['validated', G, 'not placed: as M37'],
  M39: ['integrated', G, 'rock in the VOLCANIC biome and the DARK lands'],
  M40: ['validated', G, 'not placed yet: docks and piers (buildings phase, harbours)'],
  // Phase 1 assets
  T01: ['generated', 'js/wvu/olive.js', 'PoC spot only'],
  T02: ['generated', 'js/wvu/olive.js', 'PoC spot only'],
  B01: ['generated', 'js/wvu/house.js', 'PoC spot only'],
  kit_column_doric: ['generated', 'js/wvu/column.js', 'PoC spot (yard gate)'],
  kit_column_doric_ruined: ['generated', 'js/wvu/column.js makeDoricColumn({ ruined })', 'PoC spot (beyond the gate)'],
};
