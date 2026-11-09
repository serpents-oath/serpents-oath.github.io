// BETA ONLINE monster spots (Roy 26.10: "add many points with monsters"). On top of the spawner's ring of packs round her
// (spawner.js, unchanged), the online world has fixed spots: one candidate every CELL metres, kept where a pack makes sense
// (dry, not steep, in the world) and kept away from towns and villages, the landmarks, the roads' near edges and the starting
// town's safe ground. A spot holds a pack of its land's own kinds (spawner.js pick: biome table, region list, night list),
// its levels from the area's level (monsterdb.js packLevels, the same curve as everything else: 1 at Elaia, rising outward).
// Each spot is seeded: the same place always holds the same kind (by day; the night may bring another), so players learn
// where the wolves are. It wakes when she comes within WAKE metres (never closer than NEAR, so nothing pops up at her side)
// and is swept away with every wild monster past spawner.js SP.drop (140 m): nothing is built for spots out of reach. A spot
// that was fought (at least one kill) rests until the world clock's next window (GEN, below) before it fills again.
// Its pack is the base size x spawnScale (online/mobs.js: + 20% a player, capped), and no spot wakes past WILD_CAP monsters.
// Nothing here is saved. Only spawner.js builds this, and only when online/mobs.js MOB_RULES is on.
// Roy 27.10 ("the world must be the same world for everyone"): a spot's pack is the same for every player. It is drawn from
// the spot's id and the world clock's window (GEN seconds of online/shared.js worldSeconds): the kind, how many, where each
// one stands, its level and the leader; each monster carries its name (e.netId: spot, window, place in the pack), so a kill
// one player makes is a kill for all (online/shared.js sends it; remoteKill takes it out here, and it does not come back in
// that window). A fought spot rests until the next window (the same moment for everyone), not a time of its own. A spot also
// fills while another player is near it, even if she is not (so they do not stand among monsters she cannot see).
// The small spots (MINOR) took the place of the spawner's random ring online (online/mobs.js RING_ONLINE): smaller packs,
// closer together, on the ring's own ground rules (not in a town, rarely by a road), the region's density in their numbers.
import * as T from '../terrain.js';
import { ETYPES } from '../entities.js';
import { rng, hashStr, leaderLevel } from '../mlevels.js';
import { spawnScale, WILD_CAP, DENSITY } from './mobs.js';
import { worldSeconds } from './shared.js';
import * as CP from '../cityprofile.js'; // Roy 09.11 (lvl51): the early cities' doorstep rule: nothing hostile inside the Temple of Athena either
import { WorldLife } from './worldlifeplay.js'; // Roy 08.11: the world scenes (camps, dens, skirmishes, patrols) are spots too

// Roy 27.10 ("we need to spread a bit more monsters from now on, but not make the packs bigger; they're a good size"): the
// spots closer together (big ones 60 -> 52 m, small ones 30 -> 26 m: about a third more of each), the packs as they were
export const CELL = Math.round(52 / Math.sqrt(DENSITY)); // one candidate spot per 52 x 52 m (was 60; Roy r36: x DENSITY spots, 37 m)
export const KEEP = .85; // the share of candidate cells that hold a spot (before the rules below)
export const WAKE = 85, NEAR = 42; // it fills when she is between NEAR and WAKE metres from it
export const REST = 90; // (was: seconds a fought spot rested; now it rests until the next GEN window, the same moment for everyone)
export const TOWN_PAD = 45, TOWN_MUL = 1.4; // towns and villages: their radius x TOWN_MUL + TOWN_PAD
export const MARK_PAD = 35; // landmarks: their radius + this
export const ROAD_CLEAR = 22; // no spot within this of a road's centre line
export const SAFE = { place: 'elaia', r: 420 }; // the starting town and its fields: the first steps are quiet
export const HAMLET_CLEAR = 60, START_CLEAR = 180; // the hamlets by the roads (poi.js g.poiHamlets) and the one a new character starts in (online/levels.js)
const SETTLE = new Set(['city', 'town', 'village', 'home']);
export const GEN = 90; // s of the world clock: a spot's pack is drawn anew each window (and a fought one rests until the next)
// the small spots: one candidate every `cell` m, `keep` of them; they wake between `near` and `wake` m (the ring's 28-80)
// Roy 29.10 (online/bestiary.js SEA_BANDS): a spot with open water near (.4-4 m deep, 4-60 m off) holds a sea pack, in the water,
// `share` of its windows; drawn from the spot's own seeded stream, so every page has the same
export const SEA = { share: .5, near: 4, far: 60, deep: [.4, 4], tries: 16 };
export const MINOR = { cell: Math.round(26 / Math.sqrt(DENSITY)), /* (was 30, then 26; Roy r36: x DENSITY, 18 m) */ keep: .9, wake: 80, near: 28, road: 12, elite: .04 };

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
      S = { id: i + ':' + j, i, j, x, z, seed: hashStr('mobspot:' + i + ',' + j + ':kind'), biome: T.biomeAt(x, z, h, 0), wake: WAKE, near: NEAR };
    }
  }
  cache.set(k, S);
  return S;
}
// the small spot of cell (i, j) of the MINOR grid, or null: pure, deterministic, cached (the ring's ground rules: spotOk minor)
const mcache = new Map();
export function minorAt(i, j) {
  const k = key(i, j);
  if (mcache.has(k)) return mcache.get(k);
  let S = null;
  const r = rng(hashStr('mobmin:' + i + ',' + j));
  if (r() < MINOR.keep) {
    const x = (i + .1 + r() * .8) * MINOR.cell, z = (j + .1 + r() * .8) * MINOR.cell;
    if (spotOk(x, z, true)) S = { id: 'm' + i + ':' + j, i, j, x, z, seed: hashStr('mobmin:' + i + ',' + j + ':kind'), biome: T.biomeAt(x, z, T.heightAt(x, z), 0), wake: MINOR.wake, near: MINOR.near, minor: true };
  }
  mcache.set(k, S);
  return S;
}
// the rules a spot's ground must pass (terrain only, so the whole map can be laid out without loading it). minor: the ring's
// rules (no town, no road's edge), not the big spots' wider berth round places and the quiet start
export function spotOk(x, z, minor = false) {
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
    if (minor) { if (SETTLE.has(p.kind) && d < p.r * TOWN_MUL) return false; if (p.kind === 'landmark' && d < p.r + 20 && CP.lvl51On() && CP.EARLY.includes(p.id)) return false; continue; } // (lvl51: an early city's landmark, the Temple, is not a spawn ground either)
    if (SETTLE.has(p.kind) ? d < p.r * TOWN_MUL + TOWN_PAD : d < (p.r || 40) + MARK_PAD) return false;
  }
  if (minor) return T.roadAt(x, z) >= MINOR.road;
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
    this.state = new Map(); // id -> { live: [enemies], kills, until, n, gen, restGen }
    this.dead = new Map(); // e.netId -> the window it fell in (mine and the others': not made again in that window)
    this.net = null; // online/shared.js: { kill(netId), others() -> [{x, z}], flush() }
    this.life = new WorldLife(g, this); // Roy 08.11 (online/worldlife.js): the scenes between the places; they wake, fill, die and rest here
  }
  // the world clock's window now (online/shared.js; a test can set this.clock)
  gen() { return Math.floor((this.clock ? this.clock() : worldSeconds(this.g)) / GEN); }
  st(S) { let s = this.state.get(S.id); if (!s) this.state.set(S.id, (s = { live: null, kills: 0, until: -1, n: 0, gen: -1, restGen: -1e9 })); return s; }
  // spots near (x, z) within r (the big ones, past their berth from the hamlets and the start; and the small ones)
  near(x, z, r) {
    const out = [], i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const S = spotAt(i, j); if (S && Math.hypot(S.x - x, S.z - z) < r && this.clear(S)) out.push(S); }
    const C = MINOR.cell, m0 = Math.floor((x - r) / C), m1 = Math.floor((x + r) / C), n0 = Math.floor((z - r) / C), n1 = Math.floor((z + r) / C);
    for (let i = m0; i <= m1; i++) for (let j = n0; j <= n1; j++) { const S = minorAt(i, j); if (S && Math.hypot(S.x - x, S.z - z) < r) out.push(S); }
    for (const S of this.life.near(x, z, r)) out.push(S); // the world scenes (online/worldlife.js)
    return out;
  }
  // (the hamlets are laid out with the world, so this check is made in play, once a spot, and kept)
  clear(S) {
    const H = this.g.poiHamlets; if (!H) return true;
    let c = (this.clr ||= new Map()).get(S.id);
    if (c === undefined) {
      const st = this.g.onlineLevels?.startPoint?.(), si = this.g.startIsle?.on ? this.g.startIsle.spawn?.() : null; // (and the starting island's spawn, online/startisle)
      c = !(st && Math.hypot(S.x - st.x, S.z - st.z) < START_CLEAR) && !(si && Math.hypot(S.x - si.x, S.z - si.z) < START_CLEAR) && !H.some((h) => Math.hypot(S.x - h.cx, S.z - h.cz) < HAMLET_CLEAR);
      this.clr.set(S.id, c);
    }
    return c;
  }
  reset() { for (const s of this.state.values()) { s.live = null; s.kills = 0; } }
  killed(e) {
    const s = e.spot && this.state.get(e.spot); if (s) s.kills++;
    if (e.netId) { this.dead.set(e.netId, this.gen()); if (!e._remoteKill) this.net?.kill(e.netId); } // (a death settled for another player, online/authority.js, stays down here too)
  }
  // monsters another player near me killed (online/shared.js): gone from my world too, quietly (no reward, no split brood)
  remoteKill(ids) {
    const gen = this.gen(), want = new Set(ids);
    for (const id of ids) this.dead.set(id, gen);
    for (const e of this.g.enemies) {
      if (e.dead || !e.netId || !want.has(e.netId)) continue;
      e._remoteKill = true; e._rewarded = true; e.boomed = true; // (main.js onEnemyKilled gives nothing for it; entities.js die splits nothing)
      try { e.die(); } catch { e.dispose?.(); }
    }
  }
  // another player in the ring round spot S where their own game wakes it (between S.near and S.wake: what fills it for them)
  othersWake(S) { for (const o of this.net?.others?.() || []) { const d = Math.hypot(o.x - S.x, o.z - S.z); if (d >= S.near && d <= S.wake) return true; } return false; }
  // every spawner tick (~0.5 s): close the spots whose packs are gone, wake the ones she (or another player) is coming up to
  tick() {
    const g = this.g, p = g.player.pos, gen = this.gen();
    for (const s of this.state.values()) {
      if (!s.live || s.live.some((e) => !e.dead)) continue;
      if (s.kills > 0 || s.live.every((e) => e._remoteKill || this.dead.has(e.netId))) s.restGen = gen + 1; // (fought: it rests until the next window)
      s.live = null; s.kills = 0;
    }
    for (const [id, w] of this.dead) if (w < gen - 2) this.dead.delete(id);
    if (g.world.realm) return;
    this.life.tick(); // the scenes' props, first-sight lines and the road ambush (online/worldlifeplay.js)
    let wild = this.sp.wild().filter((e) => !e._netSpawned).length; // (another page's monsters shown here, online/authority.js, are theirs to count)
    for (const S of this.near(p.x, p.z, WAKE + 20)) {
      if (wild >= WILD_CAP) return;
      const s = this.st(S), d = Math.hypot(S.x - p.x, S.z - p.z);
      if (s.live || gen < s.restGen) continue;
      if ((d < S.near || d > S.wake) && !this.othersWake(S)) continue;
      const sf = this.sp.safe; if (sf && now(g) - sf.t < 150 && Math.hypot(S.x - sf.x, S.z - sf.z) < 60) continue; // (where she just came back to life: spawner.js SP.safeR / safeT)
      wild += this.fill(S, s, WILD_CAP - wild, gen);
    }
  }
  // its pack, drawn from the spot and the window: the land's kind for this spot (seeded), base size x the player scale
  // (the small spots: x the region's density too), places round the spot and levels from the area, all from the same seed
  fill(S, s, room = 99, gen = this.gen()) {
    if (S.wl) return this.life.fill(this, S, s, room, gen); // a world scene's fixed pack (online/worldlifeplay.js)
    const g = this.g, sp = this.sp, night = !!g.world.sky?.isNight;
    if (sp.blocked(S.x, S.z) || g.townAt?.(S.x, S.z, 35)) { s.restGen = gen + 1; return 0; }
    for (const c of g.caves || []) if (Math.hypot(S.x - c.x, S.z - c.z) < 30) { s.restGen = 1e12; return 0; } // a cave mouth
    const key = 'spot:' + S.id + ':' + gen, q = rng(key); // (everything of this window's pack: the same draws on every player's side)
    const r = rng(S.seed + (night ? 7 : 0));
    let pick = null, type, count, elite = false, sea = null;
    const et = S.minor && q() < MINOR.elite ? sp.eliteAt?.(S.x, S.z, S.biome) : null;
    if (!et && g.obest?.seaPick) { // (its own stream: a spot far from the water draws exactly as before)
      const qs = rng(key + ':sea'), W = g.world;
      for (let k = 0; k < SEA.tries && !sea; k++) { const a = qs() * TAU, d = SEA.near + qs() * (SEA.far - SEA.near), x = S.x + Math.cos(a) * d, z = S.z + Math.sin(a) * d, dp = W.depthAt?.(x, z) ?? 0; if (dp > SEA.deep[0] && dp < SEA.deep[1]) sea = { x, z }; }
      if (sea && qs() < SEA.share) { const e = g.obest.seaPick(S.x, S.z, qs); if (e && ETYPES[e[0]]?.aquatic) { pick = e; const [, , a, b] = e; type = e[0]; count = Math.max(1, Math.min(6, room, a + Math.floor(qs() * (b - a + 1)))); } }
      if (!pick) sea = null;
    }
    if (et) { type = et; count = 1; elite = true; }
    else if (sea) { /* the sea pack above */ }
    else {
      for (let k = 0; k < 4 && !pick; k++) { const e = sp.pick(S.biome, night, S.x, S.z, r); if (e && !ETYPES[e[0]]?.aquatic) pick = e; }
      if (!pick) { s.restGen = gen + 1; return 0; }
      const [, , a, b] = pick, base = S.minor ? (a + Math.floor(q() * (b - a + 2))) * (night ? 1.35 : 1) /* (the ring's own sizes: a..b+1, more at night) */ : Math.max(2, Math.min(b + 1, a + Math.floor(r() * (b - a + 2))));
      const reg = S.minor ? sp.regionAt(S.x, S.z) : null, rd = reg ? 1 + ((reg.R.dens ?? 1) - 1) * reg.k : 1;
      type = pick[0]; count = Math.max(1, Math.min(10, room, Math.round(base * spawnScale() * rd))); // (never past WILD_CAP)
    }
    const M = g.mdb, PL = M ? M.packLevels(type, S.x, S.z, g.stage, count, key) : null;
    const lead = !elite && !!(M && M.leaderFor(key, PL.base, count));
    const swims = !!ETYPES[type]?.swims;
    s.live = []; s.kills = 0; s.gen = gen; s.n++;
    for (let i = 0; i < count; i++) {
      const cx = sea ? sea.x : S.x, cz = sea ? sea.z : S.z, fits = (x, z) => (sea ? (g.world.depthAt?.(x, z) ?? 0) > .35 : sp.dryOk(x, z, swims)); // (a sea pack: in the water round its spot)
      let px = cx, pz = cz, ok = fits(px, pz);
      for (let k = 0; k < 6 && (i || !ok); k++) {
        const ang = q() * TAU, u = q(), rr = i ? 1.8 + u * 3.4 : 2 + u * 8, qx = cx + Math.cos(ang) * rr, qz = cz + Math.sin(ang) * rr;
        if (fits(qx, qz)) { px = qx; pz = qz; ok = true; break; }
      }
      const id = S.id + ':' + gen + ':' + i, fa = q() * TAU; // (drawn before any skip, so the rest of the pack lands the same)
      if (!ok || this.dead.has(id)) continue; // (one already killed in this window, here or by another player, stays dead)
      { const o = g.netAuth?.byNet?.get(id); if (o && !o.dead) { o.spot = S.id; s.live.push(o); continue; } } // (another player's page woke it first and it is here already, online/authority.js)
      const e = sp.make(type, px, pz, PL ? { level: lead && i === 0 ? leaderLevel(PL.levels[i]) : PL.levels[i] /* (a leader: +4, Roy 29.10) */, leader: lead && i === 0, ...(elite ? { elite: true } : {}) } : elite ? { elite: true } : {}, 'spot:' + S.id);
      if (e) { e.spot = S.id; e.netId = id; e.facing = fa; e._netSp = [type, e.level | 0, (e.elite ? 1 : 0) | (e.leader ? 2 : 0) | 4, 0]; s.live.push(e); } // (_netSp: a page near that has not woken this spot makes it from the runner's word)
    }
    if (!s.live.length) { s.live = null; s.restGen = gen + 1; }
    return s.live ? s.live.length : 0;
  }
}
const now = (g) => g.time;
