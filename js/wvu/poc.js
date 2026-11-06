// World visual upgrade, Phase 1 proof of concept in the real game (Roy 06.11 brief, section 9 "Phase 1"). Only with the
// flag on (flag.js); off, main.js never calls this and nothing here runs.
// The spot: a free, flat stretch of shore 220 m north of Elaia's centre, outside its walls (found by a search for ground
// that no settlement lot, story claim, place, road or water holds; BASELINE_AUDIT.md "Phase 1 spot"). Nothing that exists
// is moved or reskinned: no NPC, quest anchor, door, road or spawn is near it. On it, as one world feature:
//   B01 village house (door toward the sea), M28 cobbled yard before it, two kit Doric columns carrying a marble lintel
//   as the yard's gate (the kit's snap points), T02 ancient olive and T01 young olives round it, and the sea in front in
//   the M01 / M02 / M08 water (upgradeWater, a circle round the spot fading out between 70 and 150 m).
// Colliders: the assets' proxies (house boxes, column and trunk circles). The yard is footstep `stone`. The ground the game
// reads is untouched (no flattening, no terrain journal entry); wild trees and rocks keep off the yard (chunk reservation).
import * as THREE from '../three.module.min.js';
import * as T from '../terrain.js';
import { collidersToWorld } from '../props.js';
import { makeVillageHouse } from './house.js';
import { makeOlive } from './olive.js';
import { makeDoricColumn, columnMaterials } from './column.js';
import { makeCobblePatch } from './ground.js';
import { upgradeWater } from './water.js';

export const POC_SPOT = Object.freeze({ x: 1098.7, z: -394.8 });

// the way to the sea from (x, z): down the coast distance
function seaward(x, z) { const e = 6, gx = T.coastDist(x + e, z) - T.coastDist(x - e, z), gz = T.coastDist(x, z + e) - T.coastDist(x, z - e); return Math.atan2(-gx, -gz); }

export function installWorldVisualUpgrade(g) {
  const { x, z } = POC_SPOT, world = g.world;
  // a last check that the spot is still free (a later change to the towns could reach it): then the PoC stands down
  const busy = world.chunks.reservations.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 14) || (g.claims || []).some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 14);
  const ry = seaward(x, z);
  const info = { on: true, spot: POC_SPOT, ry, placed: !busy, water: false };
  g.wvu = info;
  if (busy) { console.warn('wvu: the PoC spot is taken, nothing placed'); return info; }
  world.chunks.reserve(x, z, 17);
  const turn = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
  const [yx, yz] = turn(-.6, 7.2); // the yard's centre, before the door
  world.addSurface(yx, yz, 5, 'stone');
  info.yard = { x: yx, z: yz };
  info.stand = turn(-.6, 9.5);
  world.addFeature({
    id: 'wvu-poc', x, z, r: 220,
    build(w) {
      const root = new THREE.Group(); root.name = 'wvu-poc'; const colliders = [];
      const place = (a, lx, lz, rot = 0, y = null) => {
        const [px, pz] = turn(lx, lz), r = a.root; r.position.set(px, y ?? w.ground(px, pz), pz); r.rotation.y = ry + rot; r.updateMatrix(); r.updateMatrixWorld(true);
        root.add(r); colliders.push(...collidersToWorld(a, r)); return r;
      };
      const house = makeVillageHouse({ seed: 3 }); place(house, 0, 0);
      info.door = house.anchors.door.getWorldPosition(new THREE.Vector3());
      root.add(makeCobblePatch(w.ground.bind(w), yx, yz, 4.6, { sx: 1.25, sz: .85, seed: 5 }));
      // the yard's gate: two kit columns 3.4 m apart and a marble lintel laid on their top snaps
      const gy = Math.max(...[-1.7, 1.7].map((u) => { const [px, pz] = turn(-.6 + u, 11.6); return w.ground(px, pz); }));
      const cols = [-1.7, 1.7].map((u) => { const c = makeDoricColumn({ D: .5, H: 2.9, stylobate: true }); place(c, -.6 + u, 11.6, 0, gy); return c; });
      const top = cols[0].snaps.top[1];
      { const M = columnMaterials(), lintel = new THREE.Mesh(new THREE.BoxGeometry(4.3, .38, .58), M.marbleS); const [px, pz] = turn(-.6, 11.6); lintel.position.set(px, gy + top + .19, pz); lintel.rotation.y = ry; lintel.castShadow = lintel.receiveShadow = true; root.add(lintel); }
      // olives: the ancient one beside the house, young ones round the yard
      const anc = makeOlive('ancient', [{ x: 0, z: 0, ry: .7 }]); place(anc, -6.6, 3.2);
      for (const [lx, lz, s, r] of [[6.4, 6.4, 1, 2.1], [4.6, 10.8, .85, .4], [-5.4, 10.2, .95, 4.2]]) { const t = makeOlive('young', [{ x: 0, z: 0, s, ry: r }]); place(t, lx, lz); }
      return { root, colliders, dispose: () => {} };
    },
  });
  info.water = !!upgradeWater(world, POC_SPOT, 70, 150);
  return info;
}
