// The living world around the player: streamed terrain chunks, water, sky, obstacles, and "features"
// (villages, ruins, chests, story sites) that are built when she comes near and dropped when she leaves.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { Collide } from './collide.js';
import { ChunkManager, groundU } from './chunks.js';
import { Water } from './water.js';
import { Sky } from './sky.js';
import { Ice } from './ice.js';
import { FarLand } from './farland.js';
import { Skyline } from './skyline.js';
import { Freezer } from './freeze.js';
import { attachShadowMerge, shadowWatchRoot, shadowUnwatchRoot } from './shadowmerge.js';

const SURF = {
  [T.B.SEA]: 'sand', [T.B.BEACH]: 'sand', [T.B.MEADOW]: 'grass', [T.B.OLIVE]: 'grass', [T.B.FOREST]: 'leaves', [T.B.PINE]: 'leaves',
  [T.B.SCRUB]: 'dirt', [T.B.ROCK]: 'stone', [T.B.SNOW]: 'snow', [T.B.MARSH]: 'mud', [T.B.DARK]: 'stone', [T.B.GARDEN]: 'grass',
  [T.B.VOLCANIC]: 'gravel', [T.B.HEROES]: 'gravel', [T.B.FARM]: 'dirt',
};

const STEP = { x: 0, z: 0, set(x, z) { this.x = x; this.z = z; return this; } }; // (World.step's answer, reused)
const FAN = [.26, .52, .79, 1.05, 1.31]; // (World.step: the ways tried round a barred stride, 15 to 75 degrees off it)

export class World {
  constructor(scene, opts = {}) {
    this.scene = scene;
    // cores (Roy 29.10, "too heavy"): the scene itself never moves; left to update its matrix every frame it made three
    // work out every object's matrices again every frame, the still ones too (chunks.js freezes the chunks)
    scene.matrixAutoUpdate = false;
    this.collide = new Collide();
    this.chunks = new ChunkManager(scene, this.collide);
    this.water = new Water(scene);
    this.sky = new Sky(scene, { hour: opts.hour ?? 9 });
    this.ice = new Ice(scene, this); // glazed sheets on the high snowfields (ice.js)
    this.farland = new FarLand(scene); // the hills' shape where chunks haven't streamed in yet (round 22)
    this.skyline = new Skyline(scene); // the real islands and mountains on the horizon, in haze (round 33, skyline.js)
    groundU.uCloud.value = this.sky.cloud;
    this.chunks.onBuilt = (ch) => this.water.build(ch);
    this.chunks.onDispose = (ch) => this.water.dispose(ch);
    this.features = []; this.live = new Set(); this.realm = null; this.surfaces = [];
    this.buildQueue = 0;
    this.freezer = new Freezer(); // cores (Roy 29.10): the still parts of the sites and towns keep their matrices (freeze.js)
    attachShadowMerge(this.freezer); // GPU pass (04.11): and their still casters draw the shadow map merged (shadowmerge.js)
  }
  // ---------------------------------------------------------------- queries
  ground(x, z) { if (this.realm) return this.realm.ground(x, z); const d = T.deckAt(x, z); return d != null ? Math.max(d, this.chunks.ground(x, z)) : this.chunks.ground(x, z); }
  waterLevel(x, z) {
    if (this.realm) return this.realm.waterLevel ? this.realm.waterLevel(x, z) : null;
    return this.chunks.waterAt(x, z);
  }
  depthAt(x, z) { const w = this.waterLevel(x, z); if (w == null) return 0; return Math.max(0, w - this.ground(x, z)); }
  biomeAt(x, z) { return this.realm ? -1 : this.chunks.info(x, z).biome; }
  iceAt(x, z) { return this.realm ? 0 : this.ice.at(x, z); } // 0..1: how much of a glazed sheet is underfoot
  inBounds(x, z) { return this.realm ? this.realm.inBounds(x, z) : Math.abs(x) < T.HALF - 15 && Math.abs(z) < T.HALF - 15; }
  walkable(a, ox, oz, nx, nz) {
    if (!this.inBounds(nx, nz)) return false;
    // monsters and wild animals stop at a town's edge (they may still walk out of one); g.townAt is null in a realm
    if (a.noTown && !this.realm && a.g.townAt?.(nx, nz, 2) && !a.g.townAt(ox, oz, 2)) return false;
    if (a.flying) return true;
    const d = this.depthAt(nx, nz);
    if (d > (a.wade ?? .95) && d > this.depthAt(ox, oz) - .01) return false;
    const h0 = this.ground(ox, oz), h1 = this.ground(nx, nz), dist = Math.hypot(nx - ox, nz - oz) || 1e-4;
    // (a road stair's tread, chunks.js roadFlights, is stepped up onto, from below or from the side: Roy, round 19)
    // (round 33 physics: the far half of the step too, so a step that only half reaches a rock face can't creep up it)
    const cl = a.climb ?? 1.35, steep = h1 - h0 > .02 && ((h1 - h0) / dist > cl || (h1 - this.ground((ox + nx) / 2, (oz + nz) / 2)) / (dist / 2) > cl * 1.15);
    // (stuck87, Roy 11.11 "near bridges ... stuck-like, you can't pass": the seam where a deck meets the ground, a bridge's end or side, a
    // pier's foot, is stepped over up to a curb's height, .3 m, either way; it stopped her dead before at a rise of a few centimetres
    // over the stride's length)
    if (steep && !(h1 - h0 < .45 && !this.realm && T.deckAt(nx, nz) != null && T.deckAt.step) && !(h1 - h0 < .3 && !this.realm && (T.deckAt(nx, nz) != null || T.deckAt(ox, oz) != null)) && !this.hauls(ox, oz, h1)) return false;
    if (this.realm && this.realm.blocked && this.realm.blocked(nx, nz)) return false;
    return true;
  }
  // round 33 (physics): out of the water up a steep bank. From water over half a metre deep (swimming, or wading deep) a
  // body hauls itself up onto ground up to .75 m over the water's face, however steep the bank (a cut
  // river bank, a harbour's edge): it used to stop her a few metres out, swimming on the spot against the bank
  hauls(ox, oz, h1) { const wl = this.waterLevel(ox, oz); return wl != null && wl - this.ground(ox, oz) > .5 && h1 <= wl + .75; }
  resolve(p, r) { this.collide.resolve(p, r); }
  // round 33 (physics): one step of walking by (dx, dz) from (ox, oz) for body a, under the walkable rules. Returns the
  // spot she reaches, or null when every way is barred. A step into a slope too steep to climb (or the sea's edge for a
  // body that may not wade) slides along it instead of stopping dead: first along the ground's contour line there (the
  // tangent of the slope, so walking at an angle into a hillside keeps the part of the stride that runs along it,
  // whichever way the hill faces), then, where the ground breaks too sharply for a tangent (a cliff's foot, a quay's
  // edge), the nearest way within 75 degrees of the stride that is open, shortened to the stride's share along it (the
  // lower of the two sides when both are), then along each axis (the old rule)
  step(a, ox, oz, dx, dz) {
    const nx = ox + dx, nz = oz + dz;
    if (this.walkable(a, ox, oz, nx, nz)) return STEP.set(nx, nz);
    const L = Math.hypot(dx, dz); if (L < 1e-6) return null;
    const mx = ox + dx * .5, mz = oz + dz * .5, e = .12, gx = this.ground(mx + e, mz) - this.ground(mx - e, mz), gz = this.ground(mx, mz + e) - this.ground(mx, mz - e), gl = Math.hypot(gx, gz);
    if (gl > 1e-4) {
      const tx = -gz / gl, tz = gx / gl, d = dx * tx + dz * tz; // the stride's share along the contour
      if (Math.abs(d) > L * .05 && this.walkable(a, ox, oz, ox + tx * d, oz + tz * d)) return STEP.set(ox + tx * d, oz + tz * d);
    }
    const ux = dx / L, uz = dz / L;
    for (const an of FAN) {
      const c = Math.cos(an), sn = Math.sin(an), l = L * c; let bx = 0, bz = 0, bh = Infinity;
      for (const sg of [1, -1]) {
        const vx = ux * c - uz * sn * sg, vz = uz * c + ux * sn * sg, x = ox + vx * l, z = oz + vz * l;
        if (this.walkable(a, ox, oz, x, z)) { const h = this.ground(x, z); if (h < bh) { bh = h; bx = x; bz = z; } }
      }
      if (bh < Infinity) return STEP.set(bx, bz);
    }
    if (Math.abs(dx) > 1e-5 && this.walkable(a, ox, oz, nx, oz)) return STEP.set(nx, oz);
    if (Math.abs(dz) > 1e-5 && this.walkable(a, ox, oz, ox, nz)) return STEP.set(ox, nz);
    return null;
  }
  // footstep surface under a point: site floors (marble, wood...) win over the biome
  surfaceAt(x, z) {
    for (const s of this.surfaces) if (Math.abs(x - s.x) < s.r && Math.abs(z - s.z) < s.r && Math.hypot(x - s.x, z - s.z) < s.r) return s.kind;
    if (this.realm) return this.realm.surface || 'stone';
    if (this.depthAt(x, z) > .05) return 'water';
    if (this.ice.at(x, z) > .5) return 'ice'; // glaze rings hard and glassy underfoot
    if (T.roadAt(x, z) < 3) return this.biomeAt(x, z) === T.B.ROCK ? 'stone' : 'gravel'; // round 22: a road crunches
    return SURF[this.biomeAt(x, z)] || 'grass';
  }
  addSurface(x, z, r, kind) { const s = { x, z, r, kind }; this.surfaces.push(s); return s; }
  // ---------------------------------------------------------------- features
  // f: {id, x, z, r (keep-alive radius), build(world) -> {root, colliders(world space), lamps, update(dt,t), dispose()}}
  addFeature(f) { f.built = null; f.r = f.r || 150; this.features.push(f); this.featScan = null; return f; }
  removeFeature(f) { this.unbuild(f); const i = this.features.indexOf(f); if (i >= 0) this.features.splice(i, 1); this.featScan = null; }
  build(f) {
    const b = f.build(this) || {};
    if (b.root && !b.root.parent) { const wp = this.scene.userData.warm?.(b.root); if (wp) wp.then(() => { if (f.built === b && !b.root.parent) this.scene.add(b.root); }); else this.scene.add(b.root); } // (new materials link first: main.js)
    if (b.colliders) this.collide.addAll(b.colliders);
    for (const l of b.lamps || []) this.sky.addLamp(l);
    f.built = b; this.live.add(f); if (b.root) this.freezer.add(b.root);
    f.onBuilt?.(b);
  }
  unbuild(f) {
    const b = f.built; if (!b) return;
    if (b.colliders) this.collide.removeAll(b.colliders);
    for (const l of b.lamps || []) this.sky.removeLamp(l);
    if (b.root) this.freezer.remove(b.root);
    b.dispose?.();
    if (b.root) { b.root.removeFromParent(); b.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    f.built = null; this.live.delete(f); f.onUnbuilt?.();
    this.featScan = null; // (unbuilt from outside too: the next frame looks again)
  }
  // build what is near (nearest first, a little each frame), drop what is far. Perf (Roy 2.11): the list (every feature of
  // the world) is walked again only when something waits to be built, the focus has moved 4 m, the realm or the list
  // changed, or after 30 frames anyway; standing still it is not walked every frame
  updateFeatures(px, pz, force = false) {
    const rk = this.realm ? this.realm.id : undefined, S = this.featScan;
    if (!force && S && !S.pend && S.rk === rk && Math.abs(px - S.x) + Math.abs(pz - S.z) < 4 && ++S.n < 30) return 0;
    let built = 0;
    const want = [];
    for (const f of this.features) {
      if (f.realm !== (this.realm ? this.realm.id : undefined)) { if (f.built) this.unbuild(f); continue; }
      const d = Math.hypot(f.x - px, f.z - pz);
      if (!f.built && d < f.r) want.push([d, f]);
      else if (f.built && d > f.r + 60 && !f.keep) this.unbuild(f);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, f] of want) { if (!force && built >= 1) break; this.build(f); built++; }
    this.featScan = { x: px, z: pz, rk, n: 0, pend: want.length - built };
    return want.length - built;
  }
  // ---------------------------------------------------------------- per frame
  update(dt, focus, camera, t) {
    if (!this.realm) { this.chunks.seeR = (this.scene.fog?.far || 0) + (camera ? camera.position.distanceTo(focus) : 0) + 8; this.chunks.update(focus.x, focus.z, 5); } // (seeR, perf86: the furthest the camera can see a chunk through the haze, from her: chunks.js keeps those)
    this.updateFeatures(focus.x, focus.z);
    for (const f of this.live) f.built.update?.(dt, t);
    this.freezer.tick();
    this.sky.update(dt, focus, camera);
    this.ice.update(dt, focus, !this.realm);
    this.water.update(dt, camera, this.scene.fog, this.sky.waterLight);
    this.water.far.visible = !this.realm;
    if (!this.realm && T.terrainReady()) this.farland.update(5); this.farland.visible = !this.realm;
    this.skyline.update(focus, camera, this.scene.fog, !this.realm);
  }
  // stream everything around a point right now (loading screens, teleports)
  preload(x, z) { if (!this.realm) this.chunks.update(x, z, 0, true); this.updateFeatures(x, z, true); }
  enterRealm(realm) {
    this.realm = realm; this.chunks.clear();
    for (const f of [...this.live]) this.unbuild(f);
    realm.root.visible = true; if (!realm.root.parent) this.scene.add(realm.root);
    shadowWatchRoot(realm.root); // (perfmd166: its still casters merged for the shadow pass, shadowmerge.js REALMSH)
    if (realm.colliders) this.collide.addAll(realm.colliders);
    for (const l of realm.lamps || []) this.sky.addLamp(l);
    this.sky.override = realm.sky || null;
  }
  leaveRealm() {
    const r = this.realm; if (!r) return;
    if (r.colliders) this.collide.removeAll(r.colliders);
    for (const l of r.lamps || []) this.sky.removeLamp(l);
    r.root.visible = false; shadowUnwatchRoot(r.root); for (const f of [...this.live]) this.unbuild(f);
    this.realm = null; this.sky.override = null;
  }
}
