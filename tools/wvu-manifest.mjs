// World visual upgrade: writes docs/world_upgrade/ASSET_MANIFEST.json (Roy 06.11 brief, section 11 "Manifest
// requirements"): all 50 tree ids, 50 building ids and 40 material ids from the brief's tables and the three concept
// sheets, plus the modular kit pieces, each with its source concept, biomes and status. Status comes from js/wvu/status.js (each
// entry tested by tests/wvu_poc.mjs: an id there must build in the browser): planned | generated | validated | integrated.
//   node tools/wvu-manifest.mjs [--check]     (--check: fail if the file on disk is stale)
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/world_upgrade/ASSET_MANIFEST.json');
const { STATUS } = await import(path.join(ROOT, 'js/wvu/status.js'));
const BUILT = new Set(Object.keys(STATUS));

const TREES = ['Young Olive', 'Ancient Olive', 'Sacred Olive', 'Twisted Olive', 'Slender Cypress', 'Old Cypress', 'Coastal Cypress', 'Stone Pine', 'Dark Pine', 'Windswept Pine',
  'Cedar', 'Juniper', 'Plane Tree', 'Giant Plane Tree', 'Laurel Tree', 'Garden Laurel', 'Fig Tree', 'Ancient Fig', 'Almond Blossom', 'Pomegranate',
  'Lemon Tree', 'Orange Tree', 'Quince Tree', 'Pear Tree', 'Apple Tree', 'Date Palm', 'Fan Palm', 'Mountain Fir', 'Holm Oak', 'Broad Oak',
  'Autumn Oak', 'Poplar', 'Willow', 'Myrtle Tree', 'Acacia', 'Thorn Tree', 'Dead Tree', 'Burnt Tree', 'Snow Pine', 'Frosted Cypress',
  'Courtyard Planter Tree', 'Temple Garden Tree', 'Ornamental Blossom Tree', 'Golden Mythic Laurel', 'Silver Olive', 'Swamp Willow', 'Riverbank Poplar', 'Rocky Cliff Tree', 'Giant Sacred Oak', 'Hades Dark Cypress'];
const TREE_BIOMES = [['mediterranean_town', 'sacred_temple', 'dry_badlands'], ['coastal_harbor', 'temperate_forest'], ['alpine_snow', 'mediterranean_town', 'sacred_temple'], ['mediterranean_town', 'river_valley'],
  ['mediterranean_town', 'river_valley'], ['desert_oasis', 'alpine_snow', 'temperate_forest'], ['temperate_forest', 'river_valley', 'dry_badlands'], ['dry_badlands', 'volcanic', 'alpine_snow'],
  ['mediterranean_town', 'sacred_temple'], ['swamp', 'river_valley', 'coastal_harbor', 'sacred_temple', 'underworld']];
// existing species in the game a concept maps onto (chunks.js / treekit.js kinds): the starting point of its Phase 2 work
const TREE_EXISTING = { 1: 'olive', 2: 'ancientolive', 4: 'twisted', 5: 'cypress', 6: 'ancientcypress', 8: 'stonepine', 9: 'pine', 13: 'plane', 15: 'laurel', 17: 'fig', 21: 'fruit', 26: 'palm', 28: 'fir', 29: 'holmoak', 30: 'oak', 32: 'poplar', 33: 'willow', 35: 'acacia', 37: 'dead', 39: 'snowfir' };
const BUILDINGS = ['Village House', 'Merchant House', 'Pottery Workshop', 'Bakery House', 'Herbalist Hut', 'Courtyard Home', 'Small Temple House', 'Public Bath', 'Market Stall Cluster', 'Town Villa',
  'Guard House', 'Barracks', 'Stone Watchtower', 'Gatehouse', 'Inner Wall Tower', 'Noble Manor', 'Castle Courtyard Hall', 'Armory', 'Fortress Keep', 'Hilltop Citadel',
  'Fisherman House', 'Harbor Warehouse', 'Dock Tavern', 'Boathouse', 'Lighthouse', 'Harbor Market', 'Sea Shrine', 'Cliff Villa', 'Port Customs House', 'Naval Watchtower',
  'Desert Clay House', 'Oasis Hut', 'Caravanserai', 'Desert Market Stall', 'Sandstone Shrine', 'Date Merchant House', 'Desert Bathhouse', 'Dune Watchtower', 'Sun Temple', 'Desert Palace Hall',
  'Snow Cottage', 'Fur Trader House', 'Mountain Lodge', 'Snow Chapel', 'Ice Storehouse', 'Hot Spring Bathhouse', 'Frost Guard Post', 'Pine Hall', 'Mountain Watchtower', 'Snow Citadel Gate'];
const BUILD_FAMILY = ['mediterranean_civilian', 'fortified_citadel', 'coast_harbor', 'desert_oasis', 'snow_alpine'];
const BUILD_BIOMES = [['mediterranean_town'], ['acropolis_fortified'], ['coastal_harbor', 'sunny_island'], ['desert_oasis', 'dry_badlands'], ['alpine_snow', 'frozen_highlands']];
const BUILD_EXISTING = { 1: 'townhouse / hut', 2: 'townhouse', 6: 'townhouse v0 (court)', 9: 'marketStall', 13: 'watchtower', 14: 'cityGate', 15: 'wallTower', 19: 'citadel', 20: 'acropolis', 22: 'warehouse (citykit)', 24: 'shipShed (citykit)', 27: 'shrine', 7: 'townTemple' };
const MATERIALS = ['Calm Sea Water', 'Shallow Turquoise Water', 'Deep Sea Water', 'River Water', 'Fast River Rapids', 'Pond Water', 'Swamp Water', 'Shore Foam Water',
  'Bright Meadow Grass', 'Dry Sun Grass', 'Dark Forest Grass', 'Mossy Ground', 'Clover Meadow', 'Ancient Garden Grass', 'Dirt Path', 'Packed Earth',
  'Muddy Ground', 'Cracked Dry Soil', 'Farmland Soil', 'Ash Ground', 'Beige Sand', 'Golden Beach Sand', 'Red Desert Sand', 'Pebble Shore',
  'Gravel Ground', 'Rocky Ground', 'Mountain Stone', 'Cobblestone Road', 'Marble Tile', 'Greek Mosaic Tile', 'Temple Ceramic Tile', 'Clay Courtyard',
  'Snow Ground', 'Trampled Snow', 'Blue Ice', 'Cracked Ice', 'Lava Surface', 'Ember Fire Ground', 'Obsidian Rock', 'Wooden Dock Planks'];
const MAT_BIOMES = [['coastal_harbor', 'river_valley', 'swamp'], ['mediterranean_town', 'temperate_forest', 'river_valley'], ['swamp', 'temperate_forest', 'desert_oasis', 'coastal_harbor', 'volcanic'],
  ['mediterranean_town', 'acropolis_fortified', 'sacred_temple', 'alpine_snow'], ['alpine_snow', 'frozen_highlands', 'volcanic', 'underworld', 'coastal_harbor']];
// what draws the surface today (chunks.js ground shader / water.js): Phase 2 upgrades these, it does not add a parallel system
const MAT_EXISTING = { 1: 'water.js open sea', 2: 'water.js shelf + caustics', 3: 'water.js deep band', 4: 'water.js river lanes', 5: 'water.js fast-river streaks', 6: 'water.js lake', 7: 'MARSH biome + water.js', 8: 'water.js foam line',
  9: 'MEADOW', 10: 'SCRUB / dryness', 11: 'FOREST', 13: 'GARDEN', 15: 'road shader', 16: 'TOWNGROUND', 21: 'BEACH', 22: 'BEACH', 26: 'ROCK', 27: 'ROCK cliffs', 28: 'aPave town paving', 33: 'SNOW', 37: 'VOLCANIC', 40: 'props dock / deck' };
const pad = (n) => String(n).padStart(2, '0');
// QA evidence of the Phase 1 assets (tests/wvu_poc.mjs measures these again and fails if they drift past the budget)
const POC = {
  T01: { renderPath: 'js/wvu/olive.js oliveGeometry("young")', dimensions: { height: 3.21, footprint: [3.08, 1.59] }, tris: 3884, draws: 1, collisionShape: 'circle r .2 (trunk only)', LOD: 'one level (instanced; vegetation shader fades leaf detail with distance)', textureSet: 'vegetation shader (chunks.js VEG_FS: leaf flecks, bark grooves)' },
  T02: { renderPath: 'js/wvu/olive.js oliveGeometry("ancient")', dimensions: { height: 5.23, footprint: [5.61, 7.32] }, tris: 7476, draws: 1, collisionShape: 'circle r .95 (bole only)', LOD: 'one level (tall material)', textureSet: 'vegetation shader' },
  B01: { renderPath: 'js/wvu/house.js makeVillageHouse', dimensions: { height: 4.23, footprint: [7.8, 5.3], door: [0.95, 2.0] }, tris: 2976, draws: 10, collisionShape: '2 boxes (main block, annex)', snapPoints: ['ground'], anchors: ['door'], LOD: 'one level', textureSet: 'kit: plaster, ashlar, rubble, tile, tile2, blue-planks, dark, leaf, bloom, pot (16 texels/m)' },
  M28: { renderPath: 'js/wvu/ground.js cobbleMaterial / makeCobblePatch', dimensions: { tile: [4, 4] }, textureSet: 'cobble-M28 64x64 px, seamless (torus-generated)', qa: '5x5 repeat: tools/wvu-lineup.html?view=tile, tests/wvu_poc.mjs edge test' },
  M01: { renderPath: 'js/wvu/water.js upgradedWaterMaterial', textureSet: 'shader (no texture)', qa: 'animated; in game round the PoC spot' },
  M02: { renderPath: 'js/wvu/water.js upgradedWaterMaterial', textureSet: 'shader (no texture)', qa: 'animated caustic net' },
  M08: { renderPath: 'js/wvu/water.js upgradedWaterMaterial', textureSet: 'shader (no texture)', qa: 'animated lace foam band' },
};
const st = (id) => STATUS[id]?.[0] || 'planned';
const ev = (id) => { const e = STATUS[id]; if (!e) return {}; return { renderPath: e[1], ...POC[id], qa: 'tests/wvu_poc.mjs (builds, budget / tiling 5 x 5 / shader); tools/wvu-lineup.html, tools/wvu-materials.html; in game with ?wvu=1', [e[0] === 'integrated' ? 'integrated' : 'note']: e[2] }; };
const out = {
  about: 'World visual upgrade asset manifest (Roy 06.11 brief). Generated by tools/wvu-manifest.mjs; do not edit by hand. Status: planned | generated | validated | integrated. Statuses from js/wvu/status.js, each checked by tests/wvu_poc.mjs.',
  units: { PLAYER_HEIGHT_UNITS: 1.85, DOOR_HEIGHT: 2.0, ROAD_WIDTH: 6.6, TREE_HEIGHT_RANGE: [1.7, 21.5], TERRAIN_TEXEL_DENSITY: 16, unit: 'metre' },
  references: { trees: 'world_upgrade/references/01_Trees_50_Concepts.png (5 x 10, row-major 1-50)', terrain: 'world_upgrade/references/02_Terrain_40_Materials.png (8 x 5, row-major 1-40)', buildings: 'world_upgrade/references/03_Buildings_50_Concepts.png (5 x 10, row-major 1-50)' },
  trees: TREES.map((name, i) => ({ assetId: 'T' + pad(i + 1), category: 'tree', name, sourceConcept: { sheet: '01_Trees_50_Concepts.png', index: i + 1 }, biomes: TREE_BIOMES[Math.floor(i / 5)], existing: TREE_EXISTING[i + 1] || null, status: st('T' + pad(i + 1)), ...ev('T' + pad(i + 1)) })),
  buildings: BUILDINGS.map((name, i) => ({ assetId: 'B' + pad(i + 1), category: 'building', name, styleFamily: BUILD_FAMILY[Math.floor(i / 10)], sourceConcept: { sheet: '03_Buildings_50_Concepts.png', index: i + 1 }, biomes: BUILD_BIOMES[Math.floor(i / 10)], existing: BUILD_EXISTING[i + 1] || null, status: st('B' + pad(i + 1)), ...ev('B' + pad(i + 1)) })),
  materials: MATERIALS.map((name, i) => ({ assetId: 'M' + pad(i + 1), category: i < 8 ? 'water' : 'terrain', name, sourceConcept: { sheet: '02_Terrain_40_Materials.png', index: i + 1 }, biomes: MAT_BIOMES[Math.floor(i / 8)], existing: MAT_EXISTING[i + 1] || null, status: st('M' + pad(i + 1)), ...ev('M' + pad(i + 1)) })),
  kit: [
    { assetId: 'kit_column_doric', category: 'modular', name: 'Doric column (fluted shaft with entasis, annulets, echinus, abacus, weathered marble, optional stylobate)', status: st('kit_column_doric'), renderPath: 'js/wvu/column.js makeDoricColumn', dimensions: { height: 3.75, diameter: .62 }, LOD: 'THREE.LOD: fluted < 45 m, 12-sided plain beyond', collisionShape: 'circle', snapPoints: ['foot', 'top', 'abacus'], qa: 'tests/wvu_poc.mjs; in game as the PoC yard gate (two columns + lintel on the top snaps)' },
    { assetId: 'kit_column_doric_ruined', category: 'modular', name: 'Doric column, ruined (broken stump, fallen drums and capital)', status: st('kit_column_doric_ruined'), renderPath: 'js/wvu/column.js makeDoricColumn({ ruined })', collisionShape: 'circles (stump, drums, capital)' },
    ...['capital_ionic', 'half_column', 'lintel', 'pediment', 'courtyard_arch', 'colonnade', 'stair_block', 'marble_platform', 'stone_plinth', 'plaster_wall', 'castle_wall_segment', 'gate_arch', 'crenellation', 'balcony', 'door_wood', 'window_blue_shutter', 'roof_ridge', 'roof_tile', 'mosaic_panel', 'temple_floor', 'fountain', 'amphora', 'clay_jar', 'barrel', 'crate', 'market_awning', 'wooden_fence', 'stone_fence', 'torch', 'brazier', 'banner', 'well', 'dock_rope', 'bollard', 'bridge_plank', 'signpost', 'stone_lamp', 'rubble_cluster', 'shrine_pedestal', 'altar', 'statue_plinth']
      .map((k) => ({ assetId: 'kit_' + k, category: 'modular', name: k.replace(/_/g, ' '), status: 'planned', note: /door_wood|window_blue_shutter|roof_tile|roof_ridge|plaster_wall/.test(k) ? 'exists inside B01 (house.js) as parts; to be split out as a standalone kit piece' : undefined })),
  ],
};
const n = { trees: out.trees.length, buildings: out.buildings.length, materials: out.materials.length };
if (n.trees !== 50 || n.buildings !== 50 || n.materials !== 40) throw new Error('catalogue size ' + JSON.stringify(n));
out.summary = { catalogue: 140, generated: [...out.trees, ...out.buildings, ...out.materials].filter((e) => e.status !== 'planned').map((e) => e.assetId), kitGenerated: out.kit.filter((e) => e.status !== 'planned').map((e) => e.assetId), registry: [...BUILT] };
const txt = JSON.stringify(out, null, 1) + '\n';
if (process.argv.includes('--check')) { const cur = (() => { try { return readFileSync(OUT, 'utf8'); } catch { return ''; } })(); if (cur !== txt) { console.error('ASSET_MANIFEST.json is stale: run node tools/wvu-manifest.mjs'); process.exit(1); } console.log('manifest up to date'); }
else { writeFileSync(OUT, txt); console.log('wrote', OUT, n, 'generated', out.summary.generated.join(' '), '| kit', out.summary.kitGenerated.join(' ')); }
