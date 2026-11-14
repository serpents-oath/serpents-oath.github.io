// BETA ONLINE: Prote, the hidden starting island (Roy 05.11, /mnt/project-files/serpents-oath/starting-island-brief.md).
// Every newly created online character starts here: a green island far out in the north-east sea (terrain.js BLOBS.prote and
// ZONES.prote, the 'isle' biome: garden green with beaches), with the starting village copied from beside Elaia (poi.js
// planHamlets lays the same hamlet out here: houses, well, shrine, pen, fence, the statue and Elder Kleon's tutorial), a tiny
// harbour settlement (Skala) that is the quest hub, the Circle of the Masters (the four profession masters, one a profession
// since Roy 07.11, each with a live demonstration of the path's attacks), monsters of levels 1-6 only (the Fields of Elaia's own species), three quest lines up
// to level ~9-10, and a small boat that carries her, by itself, to Elaia's harbour (online/startisle/*.js).
// This module is data and geometry only (no DOM, no three.js), so terrain-side code, the online level map and the tests can
// read it in both modes. The campaign has the land (one deterministic world) but nothing on it, and no mainland map shows it
// (on the island itself the map shows the island alone, Roy 07.11: maps.js).
//
// THE SWITCH (rollback): START_ISLE_ON below. false (or the URL ?oldstart=1 on one page) = the old start: new characters wake
// by the hamlet beside Elaia, which is laid out there again, and nothing is built on the island. The server's half is in
// server/supabase/migrations/20261123120000_starting_island.sql (private.online_config 'start' -> at: 'isle' | 'hamlet').
import * as T from './terrain.js';

export const START_ISLE_ON = true;
export function startIsleOn() {
  try { if (new URLSearchParams(globalThis.location?.search || '').get('oldstart') === '1') return false; } catch { /* no location (a worker, node) */ }
  return START_ISLE_ON;
}

// the island: its id (also its place id, T.PLACES.prote, registered at run time online), its zone id (realtime / analytics /
// the server's config), its middle (the blob's own u, v: terrain.js BLOBS.prote), how far its waters reach
export const ISLE = { id: 'prote', zone: 'start_isle', u: .80, v: -.825, R: 800, LV: [1, 6], LV_STEP: 112 }; // (route79: LV_STEP along the way across, was 105 m out from the village in any direction)
export const isleCentre = () => ({ x: ISLE.u * T.HALF, z: ISLE.v * T.HALF });
// on the island or in its waters (nothing else lies within 1.2 km of its middle)
export function onIsle(x, z) { const c = isleCentre(); return Math.hypot(x - c.x, z - c.z) < ISLE.R; }

// where things stand: offsets (m) from the middle, searched outward for dry, gentle ground when the land is laid out
// ([dx, dz, radius of flat ground, and for a harbour how far from the water it wants to be])
export const SITES = {
  // Roy 10.11 (route79): one way across the island, west to east, never back: the village and the spawn on the west edge, the
  // Circle of the Masters, Skala on the south shore, the eastern meadows, the ridge north of the road, Lykon on the road to the
  // old tower, the boars' stretch of that road, the old watch-post on the eastern headland, and past it the landing where
  // Nausithous' boat waits (the exit). The island itself is 20% smaller (terrain.js BLOBS.prote). Before: village [-190, -40],
  // masters [-20, 60], skala [-60, 235], east [130, -60], ridge [-20, -200], ruins [360, 20]; Lykon by the Circle, the boat at
  // Skala's pier (Documentation/CHANGE_LEDGER.md, route79)
  village: [-262, 62, 15],   // the copied start hamlet (the spawn, Kleon, the statue): the west edge
  masters: [-125, 15, 11],   // the Circle of the Masters: down the road from the village, past the hill's north side, before the harbour
  skala: [-70, 195, 10, 35], // Skala, the harbour hamlet (Phaedra): the south shore, ~35 m up from the water
  east: [25, 160, 8],        // the eastern meadows, past Skala (levels 2-3: the crows and the geese)
  ridge: [110, 60, 8],       // the ridge north of the road (level 4: the slope billies)
  road: [200, 40, 6],        // the road to the old tower (level 5: the olive-grove boars), up to Lykon
  lykon: [255, 25, 3],       // Lykon, the old watchman, on the road a stone's throw before his old tower
  ruins: [295, 15, 9],       // the old watch-post on the far eastern headland (level 6 land, the level-9 quest)
  landing: [318, 40, 4, 12], // the landing below the watch-post: Nausithous' boat, the way off the island
};
// the way across (village -> ruins): the land's level rises along it (isleLevelAt), the quests follow it (route79)
export const ROUTE = ['village', 'masters', 'skala', 'east', 'ridge', 'road', 'lykon', 'ruins', 'landing'];
export function axisOf() {
  const a = siteOf('village'), b = siteOf('ruins'), L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return { x: a.x, z: a.z, ux: (b.x - a.x) / L, uz: (b.z - a.z) / L, len: L };
}
// how far along the way across a point is (m from the village, along the village -> ruins line)
export function progressAt(x, z) { const A = axisOf(); return (x - A.x) * A.ux + (z - A.z) * A.uz; }
// level of the land at (x, z) on the island: 1 round the village, one more every LV_STEP metres further along the way across
// (Roy 10.11, route79: by how far along, no longer by the distance from the village in any direction), never over 6
export function isleLevelAt(x, z) {
  return Math.max(ISLE.LV[0], Math.min(ISLE.LV[1], Math.round(1 + Math.max(0, progressAt(x, z) - 60) / ISLE.LV_STEP)));
}

// ------------------------------------------------------------------ resolving the sites (deterministic: the same land, the same spots)
const dry = (x, z) => { const h = T.heightAt(x, z); return h > 1.3 && T.waterAt(x, z, h, T.coastDist(x, z)) == null ? h : null; };
export function flatAt(x, z, r) {
  const h0 = dry(x, z); if (h0 == null) return Infinity;
  let lo = h0, hi = h0;
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, h = dry(x + Math.cos(a) * r, z + Math.sin(a) * r); if (h == null) return Infinity; lo = Math.min(lo, h); hi = Math.max(hi, h); }
  return hi - lo;
}
const cache = new Map();
export function siteOf(key) {
  if (cache.has(key)) return cache.get(key);
  const c = isleCentre(), [dx, dz, r, wc] = SITES[key];
  let best = null, bs = Infinity;
  for (let k = 0; k < 120; k++) {
    const a = k * 2.399, d = k ? 4 + Math.sqrt(k) * 9 : 0, x = c.x + dx + Math.cos(a) * d, z = c.z + dz + Math.sin(a) * d;
    const f = flatAt(x, z, r); if (!isFinite(f)) continue;
    const cd = T.coastDist(x, z), s = f + d * .02 + (cd < r + 10 ? 50 : 0) + (wc != null ? Math.abs(cd - wc) * .08 : 0);
    if (s < bs) { bs = s; best = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }; }
    if (f < 1.2 && k > 12) break;
  }
  best ||= { x: c.x + dx, z: c.z + dz };
  cache.set(key, best);
  return best;
}
// the pier at Skala (or, key 'landing', the boat's landing below the watch-post: boatPier): from the shore nearest the site's
// middle, straight out to sea; returns the walk-on end, the far end, the boat's mooring, the heading out to sea
export function pierOf(key = 'skala') {
  const ck = key === 'skala' ? 'pier' : 'pier:' + key;
  if (cache.has(ck)) return cache.get(ck);
  const s = siteOf(key);
  let best = null;
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a);
    for (let d = 10; d < 170; d += 3) {
      const x = s.x + ux * d, z = s.z + uz * d;
      if (T.coastDist(x, z) < -2) { if (!best || d < best.d) best = { d, a, x, z }; break; }
    }
  }
  const a = best ? best.a : Math.PI, ux = Math.sin(a), uz = Math.cos(a), sx = best ? best.x - ux * 4 : s.x, sz = best ? best.z - uz * 4 : s.z;
  const P = { a, shore: { x: sx, z: sz }, end: { x: sx + ux * 16, z: sz + uz * 16 }, moor: { x: sx + ux * 17.5 - uz * 2.6, z: sz + uz * 17.5 + ux * 2.6 }, len: 16 };
  cache.set(ck, P);
  return P;
}
// Nausithous' boat and the voyage leave from the landing at the island's far end (Roy 10.11, route79: the exit at the end of
// the way across; before, from Skala's pier, which stays Skala's with its fishing boats)
export const boatPier = () => pierOf('landing');
// where a new character first stands: a few steps out of the village gate toward the harbour road, facing the houses
export function spawnOf() {
  const v = siteOf('village'), m = siteOf('masters'), a = Math.atan2(m.x - v.x, m.z - v.z);
  for (let d = 30; d < 60; d += 2) {
    const x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d;
    if (isFinite(flatAt(x, z, 1.5))) return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, facing: Math.atan2(v.x - x, v.z - z) };
  }
  return { x: v.x + Math.sin(a) * 34, z: v.z + Math.cos(a) * 34, facing: a + Math.PI };
}
// the arrival in the main world: Elaia's harbour, on the quay by its dock (terrain.js settlePlace: PLACES.elaia.dock), a few
// metres inland from the water, facing the town
// a quay spot on the beach: dry, not paved, off the decks and roads, outside the town's ground, out a little from the
// town's edge (ARRIVE_EDGE) and within ARRIVE_SHORE of the sea
const ARRIVE_EDGE = 12, ARRIVE_ROAD = 8, ARRIVE_SHORE = [2, 4];
export function arrivalOf() {
  if (cache.has('arrive')) return cache.get('arrive');
  const E = T.PLACES.elaia; if (!E || E.x == null) return null;
  const D = E.dock || { x: E.x, z: E.z };
  const beach = (x, z) => { const h = T.heightAt(x, z), sd = T.coastDist(x, z); return h > .3 && T.waterAt(x, z, h, sd) == null && T.biomeAt(x, z, h, 0, sd) === T.B.BEACH ? { h, sd } : null; };
  const offRoad = (d) => d == null || d >= ARRIVE_ROAD;
  const clear = (x, z) => T.paveAt(x, z) < -ARRIVE_ROAD && T.deckAt(x, z) == null && offRoad(T.roadAt(x, z)) && T.townGroundAt(x, z) <= 0;
  let at = null, best = Infinity;
  for (let k = 0; k < 240; k++) {
    const a = k / 240 * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a);
    let edge = null;
    for (let d = 20; d < 260; d += 1) if (T.townGroundAt(E.x + ux * d, E.z + uz * d) <= 0) { edge = d; break; }
    if (edge != null) for (let d = edge + ARRIVE_EDGE; d < edge + 160; d += 1.5) {
      const x = E.x + ux * d, z = E.z + uz * d, b = beach(x, z);
      if (!b || b.sd > ARRIVE_SHORE[1]) continue;
      if (b.sd < ARRIVE_SHORE[0]) break;
      let ok = clear(x, z);
      for (let i = 0; i < 8 && ok; i++) {
        const r = i / 8 * Math.PI * 2, x2 = x + Math.cos(r) * 3, z2 = z + Math.sin(r) * 3, b2 = beach(x2, z2);
        ok = !!b2 && Math.abs(b2.h - b.h) < .35 && clear(x2, z2);
      }
      if (!ok) continue;
      const dd = Math.hypot(x - D.x, z - D.z);
      if (dd < best) { best = dd; at = { x, z }; }
      break;
    }
  }
  at ||= { x: E.x, z: E.z };
  const out = { x: Math.round(at.x * 10) / 10, z: Math.round(at.z * 10) / 10, facing: Math.atan2(E.x - at.x, E.z - at.z), dock: { x: D.x, z: D.z } };
  cache.set('arrive', out);
  return out;
}
// the island roads (terrain.js addRoad, before the land streams): the spawn by the village gate - the Circle of the Masters -
// Skala, then on along the way across: Skala - the eastern meadows - the ridge - the boars' road - Lykon - the ruins, and from
// Lykon a branch past the ruins down to the landing (route79). A road stops at the Circle's edge (its floor and altar stay whole: online/startisle/build.js CIRCLE). Kept
// as point lists here so tests can check them
export const CIRCLE_EDGE = 27; // (Roy 09.11: the Sanctuary's paved court, r 26: build.js CIRCLE.r)
export function roadsOf() {
  const S = (k) => { const p = siteOf(k); return [p.x, p.z]; }, sp = spawnOf(), M = siteOf('masters');
  const edge = (to) => { const d = Math.hypot(to[0] - M.x, to[1] - M.z) || 1; return [M.x + (to[0] - M.x) / d * CIRCLE_EDGE, M.z + (to[1] - M.z) / d * CIRCLE_EDGE]; };
  const spawn = [sp.x, sp.z], sk = S('skala'), B = boatPier();
  return [
    [spawn, edge(spawn)],
    [edge(sk), sk],
    [sk, S('east'), S('ridge'), S('road'), S('lykon'), S('ruins')],
    [S('lykon'), [B.shore.x - Math.sin(B.a) * 3, B.shore.z - Math.cos(B.a) * 3]], // (past the ruins' stones, to the landing)
  ];
}
export const _clearCache = () => cache.clear(); // (tests)
