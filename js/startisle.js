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
export const ISLE = { id: 'prote', zone: 'start_isle', u: .80, v: -.825, R: 800, LV: [1, 6], LV_STEP: 105 };
export const isleCentre = () => ({ x: ISLE.u * T.HALF, z: ISLE.v * T.HALF });
// on the island or in its waters (nothing else lies within 1.2 km of its middle)
export function onIsle(x, z) { const c = isleCentre(); return Math.hypot(x - c.x, z - c.z) < ISLE.R; }

// where things stand: offsets (m) from the middle, searched outward for dry, gentle ground when the land is laid out
// ([dx, dz, radius of flat ground, and for a harbour how far from the water it wants to be])
export const SITES = {
  village: [-190, -40, 15],  // the copied start hamlet (the spawn, Kleon, the statue): west, on the low hills
  masters: [-20, 60, 11],    // the Circle of the Masters: between the village and the harbour
  skala: [-60, 235, 10, 35], // Skala, the harbour hamlet (the quest hub): the south shore, ~35 m up from the water
  east: [130, -60, 8],       // the eastern meadows (levels 3-4)
  ridge: [-20, -200, 8],     // the northern ridge (levels 3-4)
  ruins: [360, 20, 9],       // the old watch-post on the far eastern headland (level 6 land, the level-9 quest)
};
// level of the land at (x, z) on the island: 1 round the village, one more every LV_STEP metres out of it, never over 6
export function isleLevelAt(x, z, village) {
  const v = village || siteOf('village');
  const d = Math.hypot(x - v.x, z - v.z);
  return Math.max(ISLE.LV[0], Math.min(ISLE.LV[1], Math.round(1 + Math.max(0, d - 60) / ISLE.LV_STEP)));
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
// the pier at Skala: from the shore nearest Skala's middle, straight out to sea; returns the walk-on end, the far end, the
// boat's mooring, the heading out to sea
export function pierOf() {
  if (cache.has('pier')) return cache.get('pier');
  const s = siteOf('skala');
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
  cache.set('pier', P);
  return P;
}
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
export function arrivalOf() {
  if (cache.has('arrive')) return cache.get('arrive');
  const E = T.PLACES.elaia; if (!E || E.x == null) return null;
  const D = E.dock || { x: E.x, z: E.z };
  let at = null;
  for (let k = 0; k < 60 && !at; k++) {
    const f = k / 60, x = D.x + (E.x - D.x) * f, z = D.z + (E.z - D.z) * f;
    if (T.coastDist(x, z) > 7 && dry(x, z) != null) at = { x, z };
  }
  at ||= { x: E.x, z: E.z };
  const out = { x: Math.round(at.x * 10) / 10, z: Math.round(at.z * 10) / 10, facing: Math.atan2(E.x - at.x, E.z - at.z), dock: { x: D.x, z: D.z } };
  cache.set('arrive', out);
  return out;
}
// the island roads (terrain.js addRoad, before the land streams): the spawn by the village gate - the Circle of the Masters -
// Skala, the Circle - the eastern meadows - the ruins, and a branch up to the ridge. A road stops at the Circle's edge (its
// floor and altar stay whole: online/startisle/build.js CIRCLE). Kept as point lists here so tests can check them
export const CIRCLE_EDGE = 27; // (Roy 09.11: the Sanctuary's paved court, r 26: build.js CIRCLE.r)
export function roadsOf() {
  const S = (k) => { const p = siteOf(k); return [p.x, p.z]; }, sp = spawnOf(), M = siteOf('masters');
  const edge = (to) => { const d = Math.hypot(to[0] - M.x, to[1] - M.z) || 1; return [M.x + (to[0] - M.x) / d * CIRCLE_EDGE, M.z + (to[1] - M.z) / d * CIRCLE_EDGE]; };
  const spawn = [sp.x, sp.z], sk = S('skala'), ea = S('east');
  return [
    [spawn, edge(spawn)],
    [edge(sk), sk],
    [edge(ea), ea, S('ruins')],
    [ea, S('ridge')],
  ];
}
export const _clearCache = () => cache.clear(); // (tests)
