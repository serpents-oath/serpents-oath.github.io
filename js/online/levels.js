// BETA ONLINE: the online world's own area levels, 1 to 300 (phase-a-audit.md 2.4: "the campaign's world danger only reaches
// level ~24, so online needs its own level map for regions and dungeons; the REGION_HOOK in rpg.js is the seam").
// ONLINE ONLY: main.js installs it (installOnlineLevels) only in online mode; the campaign keeps monsterdb.js's map exactly.
// THE TABLE TO TUNE is ANCHORS below: one level for each named place. Everything else follows from it:
//   * the field: between places the level blends smoothly, each place holding sway over the land round it (an inverse-distance
//     blend to the 4th power: close to "the nearest place's level", with soft borders, so a far island never lifts the land
//     round the starting hamlet);
//   * the start: levels 1-5 round the hamlet where a new character starts (online/play.js onlineSpawn), rising 1 level per
//     START_RAMP metres out of it, whatever the field says;
//   * islands: land not joined to the mainland (nor to Crete or Rhodes, whose towns are on the shop ladder) is never under
//     ISLAND_MIN (an island without a place of its own takes its neighbours' level, at least that), except the start's own
//     waters (an island within ISLAND_NEAR metres of the starting hamlet, a swim from its beach, takes the land's level);
//   * the hardest places: snow-capped peaks (over PEAK_H0 metres, full at PEAK_H1) and the edge of the map (past EDGE0 of the
//     half-width, full at EDGE1) rise towards HARD.
// The mainland's towns follow the audit's order and their gear shops (online/pacing.js SHOP_TIERS: the area level sits in
// the lower half of what the town sells, so its shop has gear for the land round it and a step beyond); the far mainland, the
// islands and the hardest places carry 100-300, where the shops end and drops, bosses and quests take over.
import * as T from '../terrain.js';
import { onIsle, isleLevelAt } from '../startisle.js'; // Roy 05.11: the starting island, levels 1-6 only

export const MIN = 1, MAX = 300;
// the hamlet where a new online character starts (online/play.js onlineSpawn resolves it when the world is laid out; this
// is where it stands today, for anything that needs the map before then: tests, the sim)
export const START = { x: 51, z: -476 };
export const START_RAMP = 130, START_R = 500; // the start's ceiling: a level every START_RAMP metres out of it (5 at START_R), then
// quickly out of the way (the field rules again within a few hundred metres)
export const startCap = (d) => MIN + d / START_RAMP + Math.pow(Math.max(0, d - START_R) / 100, 2);
export const ANCHORS = {
  // ---- the mainland, 1-100, town by town along the audit's order (shop tier in brackets)
  elaia: 4, temple: 4, athenai: 8 /* [6-16] */, piraeus: 9, heroes: 12, acheron: 16,
  korinthos: 18 /* [14-24] */, epidauros: 20, argos: 23, stymphalos: 25,
  thebai: 27 /* [22-34] */, kirrha: 33,
  delphoi: 37 /* [32-44] */, omphalos: 39, library: 41, naupaktos: 44, olympia: 45,
  sparta: 47 /* [42-54] */, gytheion: 50, pylos: 52, iolkos: 52,
  larisa: 57 /* [52-64] */, trikka: 62,
  knossos: 68 /* [62-76] Crete */, chania: 66, labyrinth: 74, zakros: 78,
  dion: 76, pella: 80 /* [74-88] */,
  rhodos: 92 /* [86-100] */,
  // ---- the far mainland and the islands, 100-250
  dodona: 105, naxos: 110, kos: 115, mykonos: 120, kastoria: 130, noreturn: 130, samos: 150, ithaca: 160, chios: 170,
  kerkyra: 175, mytilene: 190, hephaistia: 215, thera: 235,
  // ---- the hardest places, 250-300
  gorgon: 255, olympus: 275, hesperides: 290,
};
export const TIER_TOWNS = ['elaia', 'athenai', 'korinthos', 'thebai', 'delphoi', 'sparta', 'larisa', 'knossos', 'pella', 'rhodos'];
export const POWER = 4, SOFT = 150; // the blend: weight 1 / (d + SOFT)^POWER
export const ISLAND_MIN = 100, ISLAND_NEAR = 1600;
export const PEAK_H0 = 110, PEAK_H1 = 150, EDGE0 = .92, EDGE1 = .985, HARD = 285;

const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
let anchors = null, land = null, start = { ...START };
// BETA ONLINE JOBS (jobplaces.js): the four halls are places too, each with its anchor (~5, spec 14: "so the place doesn't change
// the area's levels"); added once their T.PLACES entries are there
export function addAnchor(id, L) { ANCHORS[id] = L; anchors = null; }
function prep() {
  if (anchors) return;
  anchors = Object.entries(ANCHORS).map(([id, L]) => { const p = T.PLACES[id]; return p && p.x != null ? { id, x: p.x, z: p.z, L } : null; }).filter(Boolean);
}
// which landmass a point is on: a coarse flood fill of dry land (CELL m), the mainland and the shop ladder's islands marked "home"
const LC = 60;
function landmass() {
  if (land) return land;
  const H = T.HALF, N = Math.ceil(2 * H / LC), dry = new Uint8Array(N * N), lab = new Int32Array(N * N).fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) dry[j * N + i] = T.coastDist(-H + (i + .5) * LC, -H + (j + .5) * LC) > 0 ? 1 : 0; // (the coast field: a cheap lookup)
  const idx = (x, z) => { const i = Math.floor((x + H) / LC), j = Math.floor((z + H) / LC); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const fill = (s, id) => { if (s < 0 || !dry[s] || lab[s] >= 0) return; const st = [s]; lab[s] = id; while (st.length) { const c = st.pop(), i = c % N, j = (c - i) / N; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a; if (dry[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } } };
  // near a point: the nearest dry cell (a town on the shore may sit on a wet cell of this coarse grid)
  const seed = (x, z) => { for (let r = 0; r < 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const s = idx(x + di * LC, z + dj * LC); if (s >= 0 && dry[s]) return s; } return -1; };
  const home = new Set();
  let id = 0;
  for (const p of [START, ...TIER_TOWNS.map((k) => T.PLACES[k]).filter(Boolean)]) { const s = seed(p.x, p.z); if (s < 0) continue; if (lab[s] < 0) fill(s, id++); home.add(lab[s]); }
  land = { lab, idx, home, dry, N };
  return land;
}
// (only the home landmasses are filled, so a labelled cell is home; a dry one without a label is an island; a wet cell of the coarse
// grid, a shore, goes with its neighbours)
export function isHomeLand(x, z) {
  const M = landmass(), s = M.idx(x, z); if (s < 0) return true;
  if (M.lab[s] >= 0) return true; if (M.dry[s]) return false;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const q = M.idx(x + dx * LC, z + dz * LC); if (q >= 0 && M.lab[q] >= 0) return true; }
  return false;
}

// the area level at (x, z): a whole number 1-300
export function onlineLevelAt(x, z) {
  if (onIsle(x, z)) return isleLevelAt(x, z); // the starting island and its waters: 1 by the village, never over 6 (startisle.js)
  prep();
  let ws = 0, ls = 0;
  for (const a of anchors) { const d = Math.hypot(x - a.x, z - a.z) + SOFT, w = 1 / (d * d * d * d); ws += w; ls += w * a.L; }
  let L = ws ? ls / ws : MIN;
  const ds = Math.hypot(x - start.x, z - start.z);
  if (ds > ISLAND_NEAR && !isHomeLand(x, z)) L = Math.max(L, ISLAND_MIN); // an island off the ladder: never under ISLAND_MIN (its own anchor, or its neighbours', set the rest)
  const h = T.heightAt(x, z), tp = cl((h - PEAK_H0) / (PEAK_H1 - PEAK_H0)); if (tp > 0) L += (HARD - L) * tp * tp; // a snow peak
  const m = Math.max(Math.abs(x), Math.abs(z)) / T.HALF, te = cl((m - EDGE0) / (EDGE1 - EDGE0)); if (te > 0) L += (HARD - L) * te; // the edge
  L = Math.min(L, startCap(ds)); // the start: 1-5 round the hamlet
  return Math.max(MIN, Math.min(MAX, Math.round(L)));
}
export function setStart(p) { if (p && isFinite(p.x) && isFinite(p.z)) start = { x: p.x, z: p.z }; }
export const startPoint = () => start;

// main.js (online only): the region hooks of rpg.js and monsterdb.js read this map instead of the campaign's; the story's floor
// does not apply (online characters do not play the chapters). The start is the hamlet onlineSpawn finds, once the world has it.
// (Roy 05.11: with the starting island on it stays at the old start beside Elaia, so the mainland's levels are unchanged; the
// island has its own 1-6, startisle.js isleLevelAt)
export function installOnlineLevels(g, RP, MD, onlineSpawn) {
  let resolved = false;
  const level = (x, z) => {
    if (!resolved && g.poiHamlets) { resolved = true; try { setStart(onlineSpawn(g, T, { mainland: true })); } catch { /* the default START */ } }
    return onlineLevelAt(x, z);
  };
  RP.setRegionLevel(level, (x, z) => level(x, z));
  MD.setBaseLevel?.((x, z) => level(x, z));
  g.onlineLevels = { level, startPoint };
}
