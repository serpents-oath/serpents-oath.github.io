// CITY-BASED MONSTER LEVELS (Roy 09.11, branch lvl51; concept: skillrefs/SerpentsOath_City_Based_Monster_Level_Progression.md).
// Roy: "in all the cities of the beginning, at a distance of up to 20-30 m, monsters of level 7-15. And then as you go farther it
// rises until it comes back close to another city. Cities that are farther have higher levels around them."
// ONE data table (CITIES below) and ONE pure function (monsterField) that both games read:
//   * ONLINE: online/bestiary.js bandAt takes its area level from here (so every wild spot, elite pocket, world scene, cave and
//     road ambush follows it); the area level the rest of the game reads (online/levels.js: shops, quests, boss-cave sites, sea)
//     is NOT changed.
//   * CAMPAIGN: monsterdb.js baseLevelAt lifts the campaign's own level inside the early cities' land (never lowers it); Val's
//     home cluster (Elaia, the Temple) keeps its low campaign levels (the campaign has no tutorial island: the story starts there).
// The model (the concept's section 6, layer B, and 7):
//   * every city has a tier, an outdoor anchor [A, B] and a reach R. Its own level at e metres out of its edge (the town's radius,
//     T.PLACES r; nothing hostile lives inside) is ell(e): A at the gate, then the rings doorstep [A, A+5], outskirts [A+4, A+12],
//     wilderness [A+10, B], frontier [B-3, B+8] (the ring mid-points; the deep-hazard ring is left to marked elite pockets);
//   * the land between cities is the blend of the cities' own levels by the inverse cube of (travel distance + SOFT): near a gate
//     that city rules, between two cities the level glides from one's curve to the other's: it rises out of the first, and comes
//     down (or up) to the second's doorstep. A city on another landmass counts SEA_PEN metres farther (no road, a voyage);
//   * land no city reaches (far isles, the map's rim) keeps the old area level.
// KILL SWITCH: ?lvl51=0 (one page) / ?lvl51=1, else the pref cityLevels (prefs.js, on by default). Off, every caller does exactly what
// it did before this branch. Pure data and maths (terrain.js only): nothing here writes anywhere.
import * as T from './terrain.js';
import { pref } from './prefs.js';

export const FLAG_PARAM = 'lvl51';
let FORCE = null;
export const forceLvl51 = (v) => { FORCE = v == null ? null : !!v; }; // (tests: both modes in one process)
export function lvl51On() {
  if (FORCE != null) return FORCE;
  try { const v = new URLSearchParams(globalThis.location?.search || '').get(FLAG_PARAM); if (v === '0') return false; if (v === '1') return true; } catch { /* no location (node) */ }
  try { return pref('cityLevels') !== false; } catch { return true; }
}

// id, tier (0 is the tutorial island: online/startisle, not here), A (the outdoor anchor's low end), B (its high end), R (the reach in m of
// the city's own curve), camp (the campaign's own numbers for Val's home cluster), route (a story road's landmark, not a safe town)
// tier = the intended progression route: the shop ladder (online/levels.js TIER_TOWNS / ANCHORS), the quest and ferry order, the party
// dungeons' and boss caves' bands (docs/world-progression/02, 05). A/B follow the bestiary band of the town (the doorstep species are the
// band's own), so each cave sits by a town of its own level.
const C = (id, tier, A, B, R = 2600, o = {}) => ({ id, tier, A, B, R, ...o });
export const CITIES = [
  // ---- tier 1: the first mainland hub, the cities of the beginning (the doorstep rule: 7-15 within 20-30 m of the gate)
  C('elaia', 1, 8, 21, 2600, { camp: { A: 1, B: 7 } }),
  C('temple', 1, 9, 21, 2600, { camp: { A: 2, B: 8 } }),
  C('athenai', 1, 9, 23, 2600),
  C('piraeus', 1, 9, 22, 2600),
  C('heroes', 1, 11, 17, 1800, { route: true, noCamp: true }),
  C('acheron', 1, 15, 20, 1800, { route: true, noCamp: true }),
  // ---- tier 2 (the Isthmus, Lerna, Lake Stymphalos, Boeotia): players 20-35
  C('korinthos', 2, 17, 24), C('epidauros', 2, 17, 24), C('argos', 2, 21, 27), C('stymphalos', 2, 24, 30), C('thebai', 2, 26, 33),
  // ---- tier 3 (Kirrha, Delphi, the Library, Naupaktos, Olympia): 30-50
  C('kirrha', 3, 31, 38), C('delphoi', 3, 36, 43), C('omphalos', 3, 36, 43), C('library', 3, 40, 47), C('naupaktos', 3, 40, 47), C('olympia', 3, 44, 50),
  // ---- tier 4 (Laconia, Messenia, Thessaly, Pindus): 45-65
  C('sparta', 4, 46, 54), C('gytheion', 4, 46, 54), C('pylos', 4, 50, 57), C('iolkos', 4, 52, 61), C('larisa', 4, 52, 61), C('trikka', 4, 60, 67),
  // ---- tier 5 (Crete, the Maze, Macedon): 65-85
  C('knossos', 5, 65, 73), C('chania', 5, 65, 73), C('labyrinth', 5, 73, 82), C('zakros', 5, 73, 82), C('dion', 5, 75, 85), C('pella', 5, 75, 85),
  // ---- tier 6 (Rhodes, Epirus): 85-110
  C('rhodos', 6, 86, 98), C('dodona', 6, 100, 111),
  // ---- tier 7 (the Cyclades, Kos, Kastoria, the Island of No Return): 105-135
  C('naxos', 7, 108, 116), C('kos', 7, 113, 121), C('mykonos', 7, 118, 126), C('kastoria', 7, 127, 136), C('noreturn', 7, 127, 136),
  // ---- tier 8 (Samos, Ithaca, Chios, Kerkyra): 145-180
  C('samos', 8, 146, 157), C('ithaca', 8, 156, 167), C('chios', 8, 166, 176), C('kerkyra', 8, 172, 181),
  // ---- tier 9 (Lesbos, Lemnos, Thera): 185-245
  C('mytilene', 9, 186, 197), C('hephaistia', 9, 210, 223), C('thera', 9, 230, 243),
  // ---- tier 10 (the Last Island, Olympus, the Hesperides): 250-300
  C('gorgon', 10, 250, 263), C('olympus', 10, 270, 283), C('hesperides', 10, 285, 298),
];
export const BY_CITY = Object.fromEntries(CITIES.map((c) => [c.id, c]));
export const EARLY = CITIES.filter((c) => c.tier === 1 && !c.route).map((c) => c.id); // the doorstep rule's cities
export const SOFT = 150, POWER = 3, SEA_PEN = 3200, COVER_FADE = 300; // the blend: weight 1 / (e + SOFT)^POWER; beyond a city's reach + COVER_FADE it no longer rules
export const RING_CAP = 25; // the early bestiary bands (12-22) apply while the early cities rule and the level is under this
export const CAMP_CAP = 15, CAMP_REACH = 600, CAMP_FADE = 300; // the campaign: the early cities' land only, the rule's own top (15), gone 900 m out of an edge
export const DOORSTEP = 30; // m out of the edge: "20-30 m from the gate" (the doorstep rule)
export const RINGS = [['doorstep', 0, .2], ['outskirts', .2, .4], ['wilderness', .4, .65], ['frontier', .65, 1]]; // the concept's rings by e / R
export const ringName = (f) => (f < .2 ? 'doorstep' : f < .4 ? 'outskirts' : f < .65 ? 'wilderness' : 'frontier');

// the city's own level at f = e / R (0 at the gate .. 1 at the end of its reach and beyond): piecewise linear through the rings' mid-points
export function curve(A, B, f) {
  const P = [[0, A], [.1, A + 2.5], [.3, A + 8], [.525, (A + 10 + B) / 2], [.75, B + 2.5], [1, B + 4]];
  if (f <= 0) return A; if (f >= 1) return P[5][1];
  for (let i = 1; i < P.length; i++) if (f <= P[i][0]) { const [f0, l0] = P[i - 1], [f1, l1] = P[i]; return l0 + (l1 - l0) * (f - f0) / (f1 - f0); }
  return P[5][1];
}

// ------------------------------------------------------------------ the land: which landmass a point is on (a coarse flood fill)
const LC = 80;
let LAND = null, RES = null;
function landmass() {
  if (LAND) return LAND;
  const H = T.HALF, N = Math.ceil(2 * H / LC), dry = new Uint8Array(N * N), lab = new Int32Array(N * N).fill(-1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) dry[j * N + i] = T.coastDist(-H + (i + .5) * LC, -H + (j + .5) * LC) > 0 ? 1 : 0;
  const idx = (x, z) => { const i = Math.floor((x + H) / LC), j = Math.floor((z + H) / LC); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  let id = 0;
  for (let s0 = 0; s0 < N * N; s0++) {
    if (!dry[s0] || lab[s0] >= 0) continue;
    const st = [s0]; lab[s0] = id;
    while (st.length) { const c = st.pop(), i = c % N, j = (c - i) / N; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= N || b >= N) continue; const q = b * N + a; if (dry[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } }
    id++;
  }
  LAND = { lab, dry, N, idx };
  return LAND;
}
// the landmass of a point (a wet cell takes its nearest dry neighbour's; -1: open sea)
function labelAt(x, z) {
  const M = landmass();
  for (let r = 0; r < 3; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (r && Math.abs(di) < r && Math.abs(dj) < r) continue; const s = M.idx(x + di * LC, z + dj * LC); if (s >= 0 && M.lab[s] >= 0) return M.lab[s]; }
  return -1;
}
// the cities as the world has laid them out (T.PLACES after initTerrain): { c (the table's row), x, z, r (edge radius), lab }
function resolved() {
  if (RES && RES.n === Object.keys(T.PLACES).length) return RES;
  const list = [];
  for (const c of CITIES) { const p = T.PLACES[c.id]; if (!p || p.x == null) continue; list.push({ c, x: p.x, z: p.z, r: p.r || 40, lab: labelAt(p.x, p.z) }); }
  RES = { n: Object.keys(T.PLACES).length, list };
  return RES;
}

// ------------------------------------------------------------------ the field
// mode 'online': every city; 'camp': the campaign's early cities only (Val's home cluster at its campaign numbers, the story roads left out)
// { L (the blended city level, a float), k (how far the cities rule here, 0..1), dom (the city that rules), e (m out of its edge), f, early (an early city rules) }
export function monsterField(x, z, mode = 'online') {
  const R = resolved().list, lab = labelAt(x, z), camp = mode === 'camp';
  let ws = 0, ls = 0, k = 0, bw = -1, dom = null, de = 0;
  for (const q of R) {
    const c = q.c; if (camp && (c.tier !== 1 || c.noCamp)) continue;
    const A = camp && c.camp ? c.camp.A : c.A, B = camp && c.camp ? c.camp.B : c.B;
    let d = Math.hypot(x - q.x, z - q.z); if (q.lab !== lab || lab < 0) d += SEA_PEN;
    const e = Math.max(0, d - q.r), w = 1 / Math.pow(e + SOFT, POWER);
    ws += w; ls += w * (camp ? Math.min(CAMP_CAP, curve(A, B, e / c.R)) : curve(A, B, e / c.R));
    const ki = camp ? Math.max(0, Math.min(1, (CAMP_REACH + CAMP_FADE - e) / CAMP_FADE)) : Math.max(0, Math.min(1, (c.R + COVER_FADE - e) / COVER_FADE)); if (ki > k) k = ki;
    if (w > bw) { bw = w; dom = c; de = e; }
  }
  if (!ws) return { L: 0, k: 0, dom: null, e: 0, f: 0, early: false };
  return { L: ls / ws, k, dom: dom.id, e: de, f: Math.min(1, de / dom.R), early: dom.tier === 1 && !dom.route };
}
// true while an early city rules the land here and the level is still in the early bands' range (bestiary.js: the ring bands first)
export function ringOn(x, z) { const F = monsterField(x, z); return F.early && F.k > 0 && F.L <= RING_CAP; }
// the monster level at (x, z) given the old area level L0 (the rest of the world's, unchanged): the cities where they reach, L0 elsewhere
export function blend(L0, F) { return F.k > 0 ? Math.round(L0 * (1 - F.k) + F.L * F.k) : Math.round(L0); }
// the campaign: its own level (base) lifted to the early cities' land, never lowered; k fades it out at the reach's end
export function campaignLift(base, x, z) {
  const F = monsterField(x, z, 'camp');
  return F.k > 0 && F.L > base ? base + (F.L - base) * F.k : base;
}
// the ring a point is in, for tables: { city, ring, e, f }
export function ringOfPoint(x, z) { const F = monsterField(x, z); return { city: F.dom, ring: ringName(F.f), e: F.e, f: F.f }; }
// the doorstep level of a city (the field at DOORSTEP m out of its edge, on the side away from the nearest other city)
export function doorstepOf(id) {
  const q = resolved().list.find((o) => o.c.id === id); if (!q) return null;
  let best = null;
  for (let a = 0; a < 16; a++) {
    const t = a / 16 * Math.PI * 2, x = q.x + Math.cos(t) * (q.r + DOORSTEP), z = q.z + Math.sin(t) * (q.r + DOORSTEP);
    if (T.coastDist(x, z) <= 3) continue;
    const F = monsterField(x, z); (best ||= []).push(F.L);
  }
  return best ? best.sort((p, o) => p - o)[best.length >> 1] : curve(q.c.A, q.c.B, 0);
}
export const resetCityProfile = () => { RES = null; LAND = null; };
// the landmass label of a table city (cities with the same label share dry land: no sea penalty between them), for the docs and the tests
export const landOfCity = (id) => resolved().list.find((o) => o.c.id === id)?.lab ?? null;
