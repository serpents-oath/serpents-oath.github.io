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

const SURF = {
  [T.B.SEA]: 'sand', [T.B.BEACH]: 'sand', [T.B.MEADOW]: 'grass', [T.B.OLIVE]: 'grass', [T.B.FOREST]: 'leaves', [T.B.PINE]: 'leaves',
  [T.B.SCRUB]: 'dirt', [T.B.ROCK]: 'stone', [T.B.SNOW]: 'snow', [T.B.MARSH]: 'mud', [T.B.DARK]: 'stone', [T.B.GARDEN]: 'grass',
  [T.B.VOLCANIC]: 'gravel', [T.B.HEROES]: 'gravel', [T.B.FARM]: 'dirt',
};

export class World {
  constructor(scene, opts = {}) {
    this.scene = scene;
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
  }
  // ---------------------------------------------------------------- queries
  ground(x, z) { if (this.realm) return this.realm.ground(x, z); const d = T.deckAt(x, z); return d != null ? Math.max(d, this.chunks.ground(x, z)) : this.chunks.ground(x, z); }
  waterLevel(x, z) {
    if (this.realm) return this.realm.waterLevel ? this.realm.waterLevel(x, z) : null;
    const i = this.chunks.info(x, z); return i.water;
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
    if (h1 - h0 > .02 && (h1 - h0) / dist > (a.climb ?? 1.35) && !(h1 - h0 < .45 && !this.realm && T.deckAt(nx, nz) != null && T.deckAt.step)) return false;
    if (this.realm && this.realm.blocked && this.realm.blocked(nx, nz)) return false;
    return true;
  }
  resolve(p, r) { this.collide.resolve(p, r); }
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
  addFeature(f) { f.built = null; f.r = f.r || 150; this.features.push(f); return f; }
  removeFeature(f) { this.unbuild(f); const i = this.features.indexOf(f); if (i >= 0) this.features.splice(i, 1); }
  build(f) {
    const b = f.build(this) || {};
    if (b.root && !b.root.parent) { const wp = this.scene.userData.warm?.(b.root); if (wp) wp.then(() => { if (f.built === b && !b.root.parent) this.scene.add(b.root); }); else this.scene.add(b.root); } // (new materials link first: main.js)
    if (b.colliders) this.collide.addAll(b.colliders);
    for (const l of b.lamps || []) this.sky.addLamp(l);
    f.built = b; this.live.add(f);
    f.onBuilt?.(b);
  }
  unbuild(f) {
    const b = f.built; if (!b) return;
    if (b.colliders) this.collide.removeAll(b.colliders);
    for (const l of b.lamps || []) this.sky.removeLamp(l);
    b.dispose?.();
    if (b.root) { b.root.removeFromParent(); b.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    f.built = null; this.live.delete(f); f.onUnbuilt?.();
  }
  // build what is near (nearest first, a little each frame), drop what is far
  updateFeatures(px, pz, force = false) {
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
    return want.length - built;
  }
  // ---------------------------------------------------------------- per frame
  update(dt, focus, camera, t) {
    if (!this.realm) this.chunks.update(focus.x, focus.z, 5);
    this.updateFeatures(focus.x, focus.z);
    for (const f of this.live) f.built.update?.(dt, t);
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
    if (realm.colliders) this.collide.addAll(realm.colliders);
    for (const l of realm.lamps || []) this.sky.addLamp(l);
    this.sky.override = realm.sky || null;
  }
  leaveRealm() {
    const r = this.realm; if (!r) return;
    if (r.colliders) this.collide.removeAll(r.colliders);
    for (const l of r.lamps || []) this.sky.removeLamp(l);
    r.root.visible = false; for (const f of [...this.live]) this.unbuild(f);
    this.realm = null; this.sky.override = null;
  }
}
