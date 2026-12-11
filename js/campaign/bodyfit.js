// Roy 11.12 (CAMPAIGN ONLY): "the three-headed dog sits in the stone: check that the NPCs, the main character, nothing passes through
// another". A big creature set down in a chapter (Cerberus after the fight, js/campaign/ch10.js) is placed on ground that is free
// for its whole body and made solid, so she can no longer walk into it and it never rests inside a pylon, a rock or a wall.
import * as THREE from '../three.module.min.js';

const free = (g, x, z) => { const W = g.world; return !(W.collide?.blocked?.(x, z, .3) || (W.depthAt?.(x, z) || 0) > 0 || (W.walkable && g.player && !W.walkable(g.player, x, z, x, z))); };
const spots = [];
// the body's footprint (the rig's box on the ground at x, z, turned to face), sampled every .6 m: every sample on open ground
// and not on anyone who stands there (she, the people of the chapter); the margin is kept round the body's rim
export function fits(g, root, x, z, face, margin = .3) {
  root.position.set(x, root.position.y, z); root.rotation.y = face; root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(root);
  for (let xx = bb.min.x - margin; xx <= bb.max.x + margin; xx += .6) for (let zz = bb.min.z - margin; zz <= bb.max.z + margin; zz += .6) if (!free(g, xx, zz)) return null;
  const others = [g.player, ...Object.values(g.npcs || {}).filter((n) => n.rig?.root !== root), ...g.allies || []];
  for (const o of others) { const q = o?.pos; if (q && q.x > bb.min.x - .8 && q.x < bb.max.x + .8 && q.z > bb.min.z - .8 && q.z < bb.max.z + .8) return null; }
  return bb;
}
// the nearest spot to (x, z) where the body fits, trying the given heading first and then the others; the root is left there
export function fitBody(g, root, x, z, face = 0) {
  const turns = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI * .75, -Math.PI * .75, Math.PI];
  for (let r = 0; r <= 16; r += 1) {
    const n = r === 0 ? 1 : Math.ceil(r * 5);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      for (const t of turns) if (fits(g, root, px, pz, face + t)) return { x: px, z: pz, face: face + t };
    }
  }
  root.position.set(x, root.position.y, z); root.rotation.y = face; return { x, z, face, unfit: true }; // (nowhere: as asked)
}
// n circles down the body's length make it solid for her and for everyone (the realm's colliders: removed with the chapter's stage)
export function solidBody(g, x, z, face, len, r, n = 3) {
  const cols = [], realm = g.world.realm;
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0 : (i / (n - 1) - .5) * (len - 2 * r); const c = { type: 'circle', x: x + Math.sin(face) * t, z: z + Math.cos(face) * t, r }; cols.push(c); realm?.colliders?.push(c); g.world.collide?.add(c); }
  return () => { for (const c of cols) { g.world.collide?.remove(c); const k = realm?.colliders?.indexOf(c); if (k >= 0) realm.colliders.splice(k, 1); } };
}
