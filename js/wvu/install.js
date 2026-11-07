// World visual upgrade, the installer main.js calls when the flag is on (flag.js; off, nothing under js/wvu/ runs).
// Each part stands alone and falls back to the game's own look if it cannot be placed (a shader anchor missing, a spot
// taken): the ground materials (terrain.js), the water family (water.js), the Phase 1 proof-of-concept spot (poc.js).
import { placePoc } from './poc.js';
import { upgradeGround } from './terrain.js';
import { upgradeWater } from './water.js';
import { installTrees } from './trees.js';
import { installBuildings } from './buildings.js';
import { PROPS } from '../props.js';
import { KIT } from '../citykit.js';

export function installWorldVisualUpgrade(g) {
  const info = placePoc(g);
  try { info.ground = upgradeGround(g.world); } catch (e) { console.warn('wvu: ground', e); }
  try { info.water = !!upgradeWater(g.world, { x: 0, z: 0 }, 1e7, 2e7); } catch (e) { console.warn('wvu: water', e); }
  try { const t = installTrees(g); info.trees = { kinds: t.kinds, swapped: t.swapped }; info.treeState = t; } catch (e) { console.warn('wvu: trees', e); }
  try { const b = installBuildings(g, [PROPS, KIT]); info.buildings = b; } catch (e) { console.warn('wvu: buildings', e); }
  return info;
}
