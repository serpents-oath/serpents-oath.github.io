// World visual upgrade, the runtime asset registry (Roy 06.11 brief, sections 3 and 11). One entry per catalogue id that
// has a real runtime asset; docs/world_upgrade/ASSET_MANIFEST.json lists all 140 concept ids (50 trees, 50 buildings,
// 40 materials) plus the kit pieces, with their status. tools/wvu-manifest.mjs writes that file from the brief's tables
// and from REGISTRY below (an id is `generated` only when it is here; never otherwise). tests/wvu_poc.mjs builds every
// entry in the browser and checks it (loads, triangle budget, collider, anchors, tiling).
// Entry: { id, kind: 'tree'|'building'|'prop'|'terrain'|'water', concept, biomes, build: () => asset (kit.js contract),
//          budget: { tris, draws } }
import { makeVillageHouse } from './house.js';
import { makeOlive } from './olive.js';
import { SPECIES, makeTree } from './trees.js';
import { BUILDINGS, buildingAsset } from './buildings.js';
import { KIT_PIECES, kitPiece } from './kitpieces.js';
import { makeDoricColumn } from './column.js';
import { cobbleTexture, cobbleMaterial } from './ground.js';

export const REGISTRY = {
  B01: { id: 'B01', name: 'Village House', kind: 'building', concept: 1, biomes: ['mediterranean_town', 'coastal_harbor'], build: () => makeVillageHouse(), budget: { tris: 6000, draws: 10 } },
  T01: { id: 'T01', name: 'Young Olive', kind: 'tree', concept: 1, biomes: ['mediterranean_town', 'sacred_temple', 'dry_hills'], build: () => makeOlive('young'), budget: { tris: 6000, draws: 1 } },
  T02: { id: 'T02', name: 'Ancient Olive', kind: 'tree', concept: 2, biomes: ['mediterranean_town', 'sacred_temple', 'dry_hills'], build: () => makeOlive('ancient'), budget: { tris: 16000, draws: 1 } },
  M28: { id: 'M28', name: 'Cobblestone Road', kind: 'terrain', concept: 28, biomes: ['mediterranean_town', 'acropolis_fortified'], build: () => ({ id: 'M28', texture: cobbleTexture(), material: cobbleMaterial(), meta: { tile: [4, 4], texelsPerMetre: 16 } }), budget: null },
  M01: { id: 'M01', name: 'Calm Sea Water', kind: 'water', concept: 1, biomes: ['coastal_harbor', 'sunny_island'], shader: 'js/wvu/water.js', budget: null },
  M02: { id: 'M02', name: 'Shallow Turquoise Water', kind: 'water', concept: 2, biomes: ['coastal_harbor', 'sunny_island'], shader: 'js/wvu/water.js', budget: null },
  M08: { id: 'M08', name: 'Shore Foam Water', kind: 'water', concept: 8, biomes: ['coastal_harbor', 'sunny_island'], shader: 'js/wvu/water.js', budget: null },
  kit_column_doric_ruined: { id: 'kit_column_doric_ruined', name: 'Doric column, ruined (kit)', kind: 'prop', concept: null, biomes: ['sacred_temple', 'mediterranean_town'], build: () => makeDoricColumn({ ruined: true, seed: 11 }), budget: { tris: 3000, draws: 4 } },
  kit_column_doric: { id: 'kit_column_doric', name: 'Doric column (kit)', kind: 'prop', concept: null, biomes: ['*'], build: () => makeDoricColumn({ stylobate: true }), budget: { tris: 2600, draws: 4 } },
};
// the trees (trees.js): every concept but T01 / T02 (olive.js, above)
for (const id of Object.keys(SPECIES)) if (!REGISTRY[id]) REGISTRY[id] = { id, name: SPECIES[id].name, kind: 'tree', concept: Number(id.slice(1)), biomes: [], build: () => makeTree(id), budget: { tris: ['T14', 'T49'].includes(id) ? 12000 : ['T03'].includes(id) ? 8000 : 7000, draws: 1 } };
// the buildings (buildings.js): every concept but B01 (house.js, above), at its own footprint
for (const [id, b] of Object.entries(BUILDINGS)) if (!REGISTRY[id]) REGISTRY[id] = { id, name: b.name, kind: 'building', concept: Number(id.slice(1)), biomes: [], build: () => buildingAsset(id), budget: { tris: 6000, draws: 16 } };
// the modular kit (kitpieces.js): the standalone pieces
for (const [k, [name]] of Object.entries(KIT_PIECES)) REGISTRY['kit_' + k] = { id: 'kit_' + k, name: name + ' (kit)', kind: 'prop', concept: null, biomes: ['*'], build: () => kitPiece(k), budget: { tris: 3000, draws: 8 } };
