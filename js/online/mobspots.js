// BETA ONLINE monster spots (Roy 26.10: "add many points with monsters"). On top of the spawner's ring of packs round her
// (spawner.js, unchanged), the online world has fixed spots: one candidate every CELL metres, kept where a pack makes sense
// (dry, not steep, in the world) and kept away from towns and villages, the landmarks, the roads' near edges and the starting
// town's safe ground. A spot holds a pack of its land's own kinds (spawner.js pick: biome table, region list, night list),
// its levels from the area's level (monsterdb.js packLevels, the same curve as everything else: 1 at Elaia, rising outward).
// Each spot is seeded: the same place always holds the same kind (by day; the night may bring another), so players learn
// where the wolves are. It wakes when she comes within WAKE metres (never closer than NEAR, so nothing pops up at her side)
// and is swept away with every wild monster past spawner.js SP.drop (140 m): nothing is built for spots out of reach. A spot
// that was fought (at least one kill) rests REST seconds (shorter with more players: / spawnScale) before it fills again.
// Its pack is the base size x spawnScale (online/mobs.js: + 20% a player, capped), and no spot wakes past WILD_CAP monsters.
// Nothing here is saved. Only spawner.js builds this, and only when online/mobs.js MOB_RULES is on.
import * as T from '../terrain.js';
import { ETYPES } from '../entities.js';
import { rng, hashStr } from '../mlevels.js';
import { spawnScale, WILD_CAP } from './mobs.js';

export const CELL = 60; // one candidate spot per 60 x 60 m
export const KEEP = .85; // the share of candidate cells that hold a spot (before the rules below)
export const WAKE = 85, NEAR = 42; // it fills when she is between NEAR and WAKE metres from it
export const REST = 90; // seconds a fought spot rests (/ spawnScale)
export const TOWN_PAD = 45, TOWN_MUL = 1.4; // towns and villages: their radius x TOWN_MUL + TOWN_PAD
export const MARK_PAD = 35; // landmarks: their radius + this
export const ROAD_CLEAR = 22; // no spot within this of a road's centre line
export const SAFE = { place: 'elaia', r: 420 }; // the starting town and its fields: the first steps are quiet
export const HAMLET_CLEAR = 60, START_CLEAR = 180; // the hamlets by the roads (poi.js g.poiHamlets) and the one a new character starts in (online/levels.js)
const SETTLE = new Set(['city', 'town', 'village', 'home']);

const cache = new Map();
const key = (i, j) => i * 65536 + j;
// the spot of cell (i, j), or null: pure (terrain only), deterministic, cached
export function spotAt(i, j) {
  const k = key(i, j);
  if (cache.has(k)) return cache.get(k);
  let S = null;
  const r = rng(hashStr('mobspot:' + i + ',' + j));
  if (r() < KEEP) {
    const x = (i + .15 + r() * .7) * CELL, z = (j + .15 + r() * .7) * CELL;
    if (spotOk(x, z)) {
      const h = T.heightAt(x, z);
      S = { id: i + ':' + j, i, j, x, z, seed: hashStr('mobspot:' + i + ',' + j + ':kind'), biome: T.biomeAt(x, z, h, 0) };
    }
  }
  cache.set(k, S);
  return S;
}
// the rules a spot's ground must pass (terrain only, so the whole map can be laid out without loading it)
export function spotOk(x, z) {
  if (!T.inWorld(x, z)) return false;
  const h = T.heightAt(x, z);
  if (h < 1.2) return false; // the sea and the wet shore
  const wl = T.waterLevelAt(x, z); if (wl != null && wl > h - .1) return false; // a lake or a river
  for (const [dx, dz] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (Math.abs(T.heightAt(x + dx, z + dz) - h) > 3) return false; // too steep
  const b = T.biomeAt(x, z, h, 0);
  if (b === T.B.SEA || b == null || b < 0) return false;
  for (const p of T.placeList) {
    if (p.x == null || p.kind === 'sea') continue;
    const d = Math.hypot(x - p.x, z - p.z);
    if (SETTLE.has(p.kind) ? d < p.r * TOWN_MUL + TOWN_PAD : d < (p.r || 40) + MARK_PAD) return false;
  }
  const s = T.PLACES[SAFE.place]; if (s && Math.hypot(x - s.x, z - s.z) < SAFE.r) return false;
  if (T.roadAt(x, z) < ROAD_CLEAR) return false;
  return true;
}
// every spot on the map (tests and the overview map; the game itself only looks at the few cells round her)
export function allSpots() {
  const n = Math.ceil(T.HALF / CELL), out = [];
  for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const S = spotAt(i, j); if (S) out.push(S); }
  return out;
}

const TAU = Math.PI * 2;
export class MobSpots {
  constructor(g, spawner) {
    this.g = g; this.sp = spawner;
    this.state = new Map(); // id -> { live: [enemies], kills, until, n }
  }
  st(S) { let s = this.state.get(S.id); if (!s) this.state.set(S.id, (s = { live: null, kills: 0, until: -1, n: 0 })); return s; }
  // spots near (x, z) within r
  near(x, z, r) {
    const out = [], i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const S = spotAt(i, j); if (S && Math.hypot(S.x - x, S.z - z) < r && this.clear(S)) out.push(S); }
    return out;
  }
  // (the hamlets are laid out with the world, so this check is made in play, once a spot, and kept)
  clear(S) {
    const H = this.g.poiHamlets; if (!H) return true;
    let c = (this.clr ||= new Map()).get(S.id);
    if (c === undefined) {
      const st = this.g.onlineLevels?.startPoint?.();
      c = !(st && Math.hypot(S.x - st.x, S.z - st.z) < START_CLEAR) && !H.some((h) => Math.hypot(S.x - h.cx, S.z - h.cz) < HAMLET_CLEAR);
      this.clr.set(S.id, c);
    }
    return c;
  }
  reset() { for (const s of this.state.values()) { s.live = null; s.kills = 0; } }
  killed(e) { const s = e.spot && this.state.get(e.spot); if (s) s.kills++; }
  // every spawner tick (~0.5 s): close the spots whose packs are gone, wake the ones she is coming up to
  tick() {
    const g = this.g, p = g.player.pos, now = g.time;
    for (const s of this.state.values()) {
      if (!s.live || s.live.some((e) => !e.dead)) continue;
      if (s.kills > 0) s.until = now + REST / spawnScale();
      s.live = null; s.kills = 0;
    }
    if (g.world.realm) return;
    let wild = this.sp.wild().length;
    for (const S of this.near(p.x, p.z, WAKE)) {
      if (wild >= WILD_CAP) return;
      const s = this.st(S), d = Math.hypot(S.x - p.x, S.z - p.z);
      if (s.live || now < s.until || d < NEAR) continue;
      const sf = this.sp.safe; if (sf && now - sf.t < 150 && Math.hypot(S.x - sf.x, S.z - sf.z) < 60) continue; // (where she just came back to life: spawner.js SP.safeR / safeT)
      wild += this.fill(S, s, WILD_CAP - wild);
    }
  }
  // its pack: the land's kind for this spot (seeded), base size x the player scale, levels from the area
  fill(S, s, room = 99) {
    const g = this.g, sp = this.sp, night = !!g.world.sky?.isNight;
    if (sp.blocked(S.x, S.z) || g.townAt?.(S.x, S.z, 35)) { s.until = g.time + 20; return 0; }
    for (const c of g.caves || []) if (Math.hypot(S.x - c.x, S.z - c.z) < 30) { s.until = g.time + 1e9; return 0; } // a cave mouth
    const r = rng(S.seed + (night ? 7 : 0));
    let pick = null;
    for (let k = 0; k < 4 && !pick; k++) { const e = sp.pick(S.biome, night, S.x, S.z, r); if (e && !ETYPES[e[0]]?.aquatic) pick = e; }
    if (!pick) { s.until = g.time + 30; return 0; }
    const [type, , a, b] = pick, base = Math.max(2, Math.min(b + 1, a + Math.floor(r() * (b - a + 2))));
    const count = Math.max(1, Math.min(10, room, Math.round(base * spawnScale()))); // (never past WILD_CAP)
    const M = g.mdb, gk = 'spot:' + S.id + ':' + (++s.n), PL = M ? M.packLevels(type, S.x, S.z, g.stage, count, gk) : null;
    const lead = !!(M && M.leaderFor(gk, PL.base, count));
    const swims = !!ETYPES[type]?.swims;
    s.live = []; s.kills = 0;
    for (let i = 0; i < count; i++) {
      let px = S.x, pz = S.z, ok = sp.dryOk(px, pz, swims);
      for (let k = 0; k < 6 && (i || !ok); k++) {
        const ang = Math.random() * TAU, rr = i ? 1.8 + Math.random() * 3.4 : 2 + Math.random() * 8, qx = S.x + Math.cos(ang) * rr, qz = S.z + Math.sin(ang) * rr;
        if (sp.dryOk(qx, qz, swims)) { px = qx; pz = qz; ok = true; break; }
      }
      if (!ok) continue;
      const e = sp.make(type, px, pz, PL ? { level: PL.levels[i], leader: lead && i === 0 } : {}, 'spot:' + S.id);
      if (e) { e.spot = S.id; s.live.push(e); }
    }
    if (!s.live.length) { s.live = null; s.until = g.time + 30; }
    return s.live ? s.live.length : 0;
  }
}
