// Spawner: wild monster packs by biome (denser at night) and ambient animals around V.
// main.js: `g.spawner = new Spawner(g)`, `update(dt)` while no cutscene runs, `onKilled(e)` on every kill,
// `reset()` after a teleport or a death (clears wild spawns and keeps the respawn point quiet for a while).
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import { Actor, ETYPES, angTo, lerpAng } from './entities.js';
import { CRITTERS, animateCritter } from './bestiary.js';
import { audio } from './audio.js';

const B = T.B, TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => Math.floor(rnd(a, b + 1));

// ---------------------------------------------------------------- monster tables
// [type, weight, packMin, packMax]
const FIELDS = [['boar', 3, 1, 2], ['satyr', 2, 1, 3], ['wolf', 2, 2, 3]];
const WOODS = [['wolf', 4, 2, 4], ['boar', 2, 1, 2], ['satyr', 2, 1, 3], ['harpy', 1, 1, 2]];
const HILLS = [['harpy', 3, 1, 3], ['scorpion', 3, 1, 2], ['wolf', 2, 2, 3]];
const TABLES = {
  [B.MEADOW]: FIELDS, [B.OLIVE]: FIELDS, [B.FARM]: FIELDS, [B.ROAD]: FIELDS,
  [B.FOREST]: WOODS, [B.PINE]: WOODS,
  [B.SCRUB]: HILLS, [B.ROCK]: HILLS,
  [B.BEACH]: [['crab', 4, 1, 3], ['serpent', 1, 1, 1]],
  [B.MARSH]: [['serpent', 2, 1, 1], ['crab', 2, 1, 3], ['skeleton', 2, 1, 3]],
  [B.DARK]: [['shade', 3, 1, 3], ['skeleton', 3, 1, 3], ['hound', 2, 2, 3], ['stoneSoldier', 1, 1, 2]],
  [B.HEROES]: [['shade', 3, 1, 2], ['hound', 2, 2, 3], ['skeleton', 3, 1, 3]],
  [B.VOLCANIC]: [['scorpion', 3, 1, 2], ['skeleton', 2, 1, 3], ['harpy', 2, 1, 2]],
  [B.GARDEN]: [['serpent', 2, 1, 1], ['harpy', 2, 1, 2]],
  [B.SNOW]: [['wolf', 4, 2, 4], ['harpy', 1, 1, 2]],
};
const NIGHT = [['shade', 2, 1, 2], ['skeleton', 2, 1, 3], ['hound', 2, 2, 3]];
const ELITES = { [B.SCRUB]: 'cyclops', [B.ROCK]: 'cyclops' };
// biome density multipliers (wilder places hold more)
const DENS = { [B.DARK]: 1.3, [B.HEROES]: 1.25, [B.VOLCANIC]: 1.2, [B.FARM]: .7, [B.ROAD]: .7, [B.BEACH]: .8, [B.GARDEN]: .8 };
const SWIMS = new Set(['crab', 'serpent']);
const SETTLE = new Set(['city', 'town', 'village', 'home']);

const SP = {
  near: 28, far: 80, keep: 90, drop: 140, // spawn ring, counting radius, despawn radius (m)
  dayTarget: 44, nightMul: 1.35, maxWild: 80, // Roy: ten times the old 5 / 10 so the world never feels empty
  gap: [.45, 1.1], lull: [1.2, 2.6], eliteCd: 300, eliteChance: .12, safeR: 60, safeT: 150,
  roadR: 25, roadKeep: .2, // Roy: fewer monsters right by the main roads: only a fifth of the spots within 25 m of one are kept
  critNear: 28, critFar: 72, critKeep: 80, critDrop: 115, critDay: 11, critNight: 6,
};

// ---------------------------------------------------------------- animals
const ANIMAL = {
  sheep: { walk: .8, run: 3.6, shy: 4.5, roam: 9, graze: .75, radius: .45 },
  goat: { walk: .9, run: 4.2, shy: 4, roam: 9, graze: .7, radius: .4 },
  deer: { walk: 1.1, run: 7.5, shy: 10, roam: 12, graze: .7, radius: .45 },
  dog: { walk: 1.3, run: 5.5, shy: 0, roam: 10, graze: .3, radius: .4, tame: true },
  chicken: { walk: .7, run: 2.6, shy: 1.6, roam: 5, graze: .8, radius: .25, tame: true },
  gull: { walk: .5, run: 6, shy: 7, roam: 4, graze: .6, radius: .25 },
  fish: { walk: .3, run: .3, shy: 0, roam: 3, graze: 0, radius: .2 },
};
const TAME = new Set(['dog', 'chicken', 'gull', 'fish']); // the town's own animals (and birds and fish), free to be in town
const CAP = { sheep: 8, goat: 6, deer: 5, dog: 2, chicken: 6, gull: 6, fish: 5 };
const tmpV = new THREE.Vector3();

export class Animal extends Actor {
  constructor(g, kind, x, z, o = {}) {
    super(g, CRITTERS[kind].make(), x, z);
    const A = ANIMAL[kind];
    this.kind = kind; this.A = A; this.home = new THREE.Vector3(x, 0, z); this.roam = o.roam ?? A.roam;
    this.radius = A.radius; this.wade = .3; this.climb = 1.1; this.wild = true;
    this.noTown = !TAME.has(kind); // sheep, goats and deer keep out of towns (World.walkable); dogs and hens live there
    this.t = Math.random() * 3; this.to = null; this.flee = 0; this.skip = Math.floor(Math.random() * 5);
    this.st = { moving: false, speed: .35, graze: false, fly: false, jump: false };
    this.facing = Math.random() * TAU;
    if (kind === 'gull') {
      this.air = true; this.ang = Math.random() * TAU; this.orbitR = rnd(5, 10); this.w = rnd(.35, .6) * (Math.random() < .5 ? 1 : -1);
      this.rig.flyH = rnd(3.5, 6.5); this.rig.fw = 1; this.airT = rnd(10, 25);
    }
    if (kind === 'fish') { this.rig.jumpT = -rnd(.5, 4); this.ang = Math.random() * TAU; }
    this.sync();
  }
  dispose() { this.dead = true; this.remove(); }
  update(dt) {
    if (this.dead) return;
    // off-screen animals tick at a fifth of the rate with the accumulated time
    this.acc = (this.acc || 0) + dt;
    if (this.pd() > 40 && ++this.skip % 5) return;
    dt = Math.min(.25, this.acc); this.acc = 0;
    const g = this.g, st = this.st;
    st.moving = false; st.graze = false; st.speed = .35; st.fly = false;
    if (this.kind === 'gull') this.gull(dt);
    else if (this.kind === 'fish') this.fish(dt);
    else this.walker(dt);
    animateCritter(this.rig, dt, st);
    if (this.kind === 'fish' && this.rig.event === 'splash') this.splash();
    this.sync();
  }
  pd() { const p = this.g.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  walker(dt) {
    const g = this.g, A = this.A, st = this.st, p = g.player, d = this.pd();
    if (A.shy && d < A.shy && !p.dead) this.flee = this.kind === 'chicken' ? .6 : rnd(1.6, 2.6);
    if (this.flee > 0) {
      this.flee -= dt;
      const a = angTo(p.pos, this.pos) + Math.sin(g.time * 2 + this.home.x) * .35;
      this.facing = lerpAng(this.facing, a, 1 - Math.pow(.001, dt));
      if (!this.moveBy(Math.sin(this.facing) * A.run * dt, Math.cos(this.facing) * A.run * dt)) this.facing += 1.2;
      st.moving = true; st.speed = 1; if (this.kind === 'chicken') st.fly = true;
      this.to = null; return;
    }
    // a dog trots over to V and sits by her
    if (this.kind === 'dog' && d < 10 && d > 2.4 && !p.dead) this.to = tmpV.set(p.pos.x, 0, p.pos.z).clone();
    this.t -= dt;
    if (this.t <= 0 && !this.to) {
      const hd = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
      if (hd > this.roam * 1.5) { this.to = this.home.clone(); this.t = 4; }
      else if (Math.random() < .45) { const a = Math.random() * TAU, r = Math.random() * this.roam; this.to = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r); this.t = 8; }
      else { this.grazing = Math.random() < A.graze; this.t = rnd(2, 6); }
    }
    if (this.to) {
      const dx = this.to.x - this.pos.x, dz = this.to.z - this.pos.z, dd = Math.hypot(dx, dz);
      const stop = this.kind === 'dog' && d < 10 ? 2.2 : .4;
      if (dd < stop || this.t <= 0) { this.to = null; this.t = rnd(1.5, 4); this.grazing = this.kind !== 'dog' && Math.random() < A.graze; }
      else {
        const sp = this.kind === 'dog' && d < 10 ? A.walk * 2 : A.walk;
        this.facing = lerpAng(this.facing, Math.atan2(dx, dz), 1 - Math.pow(.02, dt));
        if (!this.moveBy(Math.sin(this.facing) * sp * dt, Math.cos(this.facing) * sp * dt)) { this.to = null; this.t = 1; }
        st.moving = true; st.speed = sp > 1.6 ? .8 : .35;
      }
    } else st.graze = !!this.grazing;
  }
  gull(dt) {
    const g = this.g, st = this.st, d = this.pd();
    if (this.air) {
      this.ang += this.w * dt; this.airT -= dt;
      const x = this.home.x + Math.cos(this.ang) * this.orbitR, z = this.home.z + Math.sin(this.ang) * this.orbitR;
      this.facing = Math.atan2(x - this.pos.x, z - this.pos.z);
      this.pos.x = x; this.pos.z = z;
      const wl = g.world.waterLevel(x, z), gy = g.world.ground(x, z);
      this.pos.y = Math.max(gy, wl ?? -1e9);
      st.fly = true; st.moving = true;
      // now and then glide down onto a dry spot near home
      if (this.airT <= 0) {
        this.airT = rnd(12, 30);
        if (wl == null && Math.random() < .5 && d > 12 && !g.world.sky?.isNight) { this.air = false; this.groundT = rnd(8, 20); this.rig.fw = 1; }
      }
      return;
    }
    // on the ground: peck about, take off when V comes close or after a while
    this.groundT -= dt;
    if (d < this.A.shy || this.groundT <= 0) { this.air = true; this.airT = rnd(15, 30); return; }
    if (this.rig.lift > .3) return; // still gliding down
    this.walker(dt);
  }
  fish(dt) {
    const w = this.g.world;
    // drift slowly in the water; jumps come from animateCritter
    this.ang += dt * .2;
    const nx = this.home.x + Math.cos(this.ang) * this.roam, nz = this.home.z + Math.sin(this.ang) * this.roam;
    const wl = w.waterLevel(nx, nz);
    if (wl != null && wl - w.ground(nx, nz) > .4) { this.facing = Math.atan2(nx - this.pos.x, nz - this.pos.z); this.pos.x = nx; this.pos.z = nz; this.pos.y = wl; }
  }
  splash() {
    const g = this.g, z = this.rig.jumpT < 0 ? .9 : -.9; // entering ahead, leaving behind
    const p = tmpV.set(this.pos.x + Math.sin(this.facing) * z, this.pos.y + .05, this.pos.z + Math.cos(this.facing) * z);
    g.fx.spawn(p, 7, { colors: ['#ffffff', '#cfeeff', '#8fd0ee'], speed: 2.4, life: .5, gravity: 9, size: .09, spread: .25 });
    if (this.pd() < 28) try { audio.sfxPlay('splash'); } catch { /* optional sfx */ }
  }
}

// ---------------------------------------------------------------- spawner
export class Spawner {
  constructor(g) {
    this.g = g; this.t = 0; this.ct = .5; this.gap = 4; this.lull = 4; this.eliteCd = 60; this.safe = null; this.settles = null;
    this.packId = 0; this.inRealm = false;
  }
  wild() { return this.g.enemies.filter((e) => e.wild && !e.dead); }
  reset() {
    const g = this.g;
    for (const e of g.enemies) if (e.wild) e.dispose();
    g.enemies = g.enemies.filter((e) => !e.dead);
    for (const c of g.critters) if (c instanceof Animal) c.dispose();
    g.critters = g.critters.filter((c) => !(c instanceof Animal));
    this.lull = 4; this.gap = 2;
    if (g.player) this.safe = { x: g.player.pos.x, z: g.player.pos.z, t: g.time };
  }
  onKilled(e) {
    if (!e || !e.wild) return;
    this.lull = Math.max(this.lull, rnd(...SP.lull));
    if (e.elite) this.eliteCd = SP.eliteCd;
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!p || g.state !== 'play') return;
    if (g.world.realm) { if (!this.inRealm) { this.inRealm = true; this.reset(); } return; }
    this.inRealm = false;
    this.lull -= dt; this.gap -= dt; this.eliteCd -= dt;
    // monsters every ~0.5 s, animals every ~0.7 s, on different frames
    this.t -= dt; this.ct -= dt;
    if (this.t <= 0) { this.t = .5; this.tickMonsters(); }
    else if (this.ct <= 0) { this.ct = .7; this.tickAnimals(); }
  }
  // ------------------------------------------------ monsters
  tickMonsters() {
    const g = this.g, p = g.player.pos;
    let n = 0, far = false;
    for (const e of g.enemies) {
      if (!e.wild || e.dead) continue;
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d > SP.drop) { e.dispose(); far = true; } else if (d < SP.keep) n++;
    }
    if (far) g.enemies = g.enemies.filter((e) => !e.dead);
    if (g.storyFight || g.player.dead || this.lull > 0 || this.gap > 0) return;
    const night = !!g.world.sky?.isNight;
    const here = g.world.biomeAt(p.x, p.z);
    const target = Math.round(SP.dayTarget * (DENS[here] ?? 1) * (night ? SP.nightMul : 1));
    if (n >= target || this.wild().length >= SP.maxWild) return;
    const spot = this.findSpot(SP.near, SP.far, true);
    if (!spot) { this.gap = .5; return; }
    this.spawnPack(spot.x, spot.z, spot.biome, night);
    this.gap = rnd(...SP.gap);
  }
  pick(biome, night) {
    let list = TABLES[biome];
    if (!list) return null;
    if (night) list = list.concat(NIGHT);
    list = list.filter((e) => ETYPES[e[0]]);
    const tot = list.reduce((s, e) => s + e[1], 0);
    let r = Math.random() * tot;
    for (const e of list) { r -= e[1]; if (r <= 0) return e; }
    return list[list.length - 1] || null;
  }
  spawnPack(x, z, biome, night) {
    const g = this.g, id = ++this.packId;
    const eliteType = ELITES[biome];
    if (eliteType && ETYPES[eliteType] && this.eliteCd <= 0 && Math.random() < SP.eliteChance) {
      this.eliteCd = SP.eliteCd;
      this.make(eliteType, x, z, { elite: true }, id);
      return;
    }
    const e = this.pick(biome, night);
    if (!e) return;
    const [type, , a, b] = e, count = irnd(a, b + 1);
    for (let i = 0; i < count; i++) {
      let px = x, pz = z;
      if (i) for (let k = 0; k < 4; k++) {
        const ang = Math.random() * TAU, r = rnd(1.8, 3.6), qx = x + Math.cos(ang) * r, qz = z + Math.sin(ang) * r;
        if (this.dryOk(qx, qz, SWIMS.has(type))) { px = qx; pz = qz; break; }
      }
      this.make(type, px, pz, {}, id);
    }
  }
  make(type, x, z, o, pack) {
    try {
      const e = this.g.spawnEnemy(type, x, z, { spawnFx: false, ...o });
      e.wild = true; e.pack = pack;
      return e;
    } catch (err) { console.warn('spawner: could not spawn', type, err); return null; }
  }
  // ------------------------------------------------ placement
  settlements() {
    if (!this.settles) this.settles = Object.values(T.PLACES).filter((pl) => SETTLE.has(pl.kind) && pl.x != null);
    return this.settles;
  }
  nearSettlement(x, z, mul = 1.4) {
    for (const s of this.settlements()) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r * mul) return s; }
    return null;
  }
  blocked(x, z) {
    const g = this.g;
    if (!g.world.inBounds(x, z)) return true;
    for (const c of g.claims || []) if (Math.hypot(x - c.x, z - c.z) < c.r) return true;
    return false;
  }
  // dry, not too steep, not inside a collider
  dryOk(x, z, swims = false) {
    const w = this.g.world;
    const dep = w.depthAt(x, z);
    if (dep > (swims ? .5 : .05)) return false;
    const h = w.ground(x, z);
    if (Math.abs(w.ground(x + 1.5, z) - h) > 1.3 || Math.abs(w.ground(x, z + 1.5) - h) > 1.3) return false;
    tmpV.set(x, h, z); w.resolve(tmpV, .6);
    return Math.abs(tmpV.x - x) + Math.abs(tmpV.z - z) < .01;
  }
  findSpot(near, far, monsters) {
    const g = this.g, p = g.player.pos, w = g.world;
    // the camera looks from +x+z towards -x-z: points far "up" the screen stay in view longest, so avoid them
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * TAU, dx = Math.sin(a), dz = Math.cos(a);
      if ((-dx - dz) * .7071 > .55 && Math.random() < .75) continue;
      const r = rnd(near, far), x = p.x + dx * r, z = p.z + dz * r;
      if (this.blocked(x, z)) continue;
      if (monsters) {
        if (this.nearSettlement(x, z) || this.g.townAt?.(x, z, 35)) continue;
        if (this.safe && g.time - this.safe.t < SP.safeT && Math.hypot(x - this.safe.x, z - this.safe.z) < SP.safeR) continue;
        if (Math.random() > SP.roadKeep && T.roadAt(x, z) < SP.roadR) continue; // the pack goes further out instead
      }
      const biome = w.biomeAt(x, z);
      if (biome === B.SEA || biome == null || biome < 0) continue;
      const swims = biome === B.BEACH || biome === B.MARSH;
      if (!this.dryOk(x, z, swims)) continue;
      return { x, z, biome };
    }
    return null;
  }
  // ------------------------------------------------ animals
  tickAnimals() {
    const g = this.g, p = g.player.pos;
    let n = 0, gone = false;
    const counts = {};
    for (const c of g.critters) {
      if (!(c instanceof Animal)) continue;
      const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      if (d > SP.critDrop) { c.dispose(); gone = true; continue; }
      if (d < SP.critKeep) { n++; counts[c.kind] = (counts[c.kind] || 0) + 1; }
    }
    if (gone) g.critters = g.critters.filter((c) => !c.dead);
    const night = !!g.world.sky?.isNight;
    if (n >= (night ? SP.critNight : SP.critDay)) return;
    const w = g.world;
    for (let k = 0; k < 4; k++) {
      const a = Math.random() * TAU, r = rnd(SP.critNear, SP.critFar), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (this.blocked(x, z)) continue;
      const plan = this.animalPlan(x, z, night, counts);
      if (!plan) continue;
      const [kind, want, spread] = plan;
      if (!TAME.has(kind) && g.townAt?.(x, z, 12)) continue; // no flock or deer inside a town
      const cnt = Math.min(want, CAP[kind] - (counts[kind] || 0));
      if (cnt <= 0) continue;
      for (let i = 0; i < cnt; i++) {
        let qx = x, qz = z;
        if (i) { const b = Math.random() * TAU, rr = rnd(.8, spread); qx += Math.cos(b) * rr; qz += Math.sin(b) * rr; }
        if (kind === 'fish') { const wl = w.waterLevel(qx, qz); if (wl == null || wl - w.ground(qx, qz) < .5) continue; }
        else if (kind !== 'gull' && !this.dryOk(qx, qz)) continue;
        const c = new Animal(g, kind, qx, qz);
        if (kind === 'fish') c.pos.y = w.waterLevel(qx, qz);
        if (kind === 'gull') { c.home.set(x, 0, z); }
        g.critters.push(c);
      }
      return;
    }
  }
  animalPlan(x, z, night, counts) {
    const w = this.g.world;
    const wl = w.waterLevel(x, z);
    if (wl != null) {
      const dep = wl - w.ground(x, z);
      if (dep > .6 && dep < 7 && (counts.fish || 0) < 5) return ['fish', irnd(1, 2), 3];
      if (!night && dep < 3 && (counts.gull || 0) < 6 && this.coastal(x, z)) return ['gull', irnd(2, 4), 4];
      return null;
    }
    const s = this.nearSettlement(x, z, 1);
    if (s) {
      if (Math.hypot(x - s.x, z - s.z) > s.r * .85) return null;
      if (night) return (counts.dog || 0) < 2 ? ['dog', 1, 1] : null;
      if (Math.random() < .6 && (counts.chicken || 0) < 6) return ['chicken', irnd(2, 4), 2.5];
      return (counts.dog || 0) < 2 ? ['dog', 1, 1] : null;
    }
    const b = w.biomeAt(x, z);
    if (b === B.BEACH) return !night && (counts.gull || 0) < 6 ? ['gull', irnd(2, 4), 4] : null;
    if (b === B.MEADOW || b === B.FARM || b === B.OLIVE) {
      const near = this.nearSettlement(x, z, 1) || this.settlements().find((pl) => Math.hypot(x - pl.x, z - pl.z) < pl.r + 300);
      if (near) return Math.random() < .62 ? ['sheep', irnd(3, 6), 4] : ['goat', irnd(2, 4), 3.5];
      return Math.random() < .3 ? ['deer', irnd(1, 2), 3] : null;
    }
    if (b === B.FOREST || b === B.PINE) return ['deer', irnd(1, 3), 3.5];
    if (b === B.SCRUB || b === B.ROCK) return Math.random() < .5 ? ['goat', irnd(1, 3), 3] : null;
    return null;
  }
  coastal(x, z) {
    // shallow water next to land: some dry ground within ~25 m
    const w = this.g.world;
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; if (w.waterLevel(x + Math.cos(a) * 25, z + Math.sin(a) * 25) == null) return true; }
    return false;
  }
}
