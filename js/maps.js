// The world map (painted from the terrain itself, a little at a time) and the minimap.
// Round 31 (Roy): "the map fully revealed, nothing to discover": no fog of war any more, and every place, dock, town trade
// and cave shows from the start (old saves too: their stored fog is ignored). Discovering a place still gives its exp and
// its banner; waystones still have to be attuned before she can travel by them.
// Roy 05.11: the starting island (startisle.js) is on no mainland map: the world map paints it as sea and shows none of its
// places. Roy 07.11: ON the island the map opens all the same and shows the island alone (the same painter over the island's
// own bounds, ISLE_N px across: its land, roads, village, Skala, the Circle, the quest marks, her arrow; nothing of the
// mainland, no fog). Off the island the mainland map is as it was.
import * as T from './terrain.js';
import { t } from './i18n.js';
import { L } from './text.js';
import { VIEW_YAW } from './view.js';
import { onIsle, isleCentre, ISLE } from './startisle.js';

const N = 1024;                 // world map raster
const ISLE_N = 512;             // the island's own raster (Roy 07.11): 1.6 km across, ~3 m a pixel
const FOG = 128;                // fog-of-war cells per side (150 m each)
const TILE = 32;                // minimap tile per chunk (2 m per pixel)
const CS = 64;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const LAND = {
  [T.B.SEA]: '#d8c79a', [T.B.BEACH]: '#e3d2a2', [T.B.MEADOW]: '#8aa64e', [T.B.OLIVE]: '#a2a65a', [T.B.FARM]: '#c6ad62',
  [T.B.FOREST]: '#5f8a44', [T.B.PINE]: '#5d7a50', [T.B.SCRUB]: '#b4a574', [T.B.ROCK]: '#9d9484', [T.B.SNOW]: '#f2f2ee',
  [T.B.MARSH]: '#7a8f5c', [T.B.DARK]: '#6a6870', [T.B.GARDEN]: '#94bf5a', [T.B.VOLCANIC]: '#6a4c46', [T.B.HEROES]: '#9a8564',
};
const LANDC = Object.fromEntries(Object.entries(LAND).map(([k, v]) => [k, hex(v)]));
const PARCH = hex('#dccb9f'), SEA_SH = hex('#86bdb4'), SEA_DP = hex('#3d6f88'), LAKE = hex('#6aa8b4'), COAST = hex('#4e3e2a');
// linear -> sRGB lookup for chunk vertex colours
const LUT = new Uint8ClampedArray(1025); for (let i = 0; i <= 1024; i++) LUT[i] = Math.round(Math.pow(i / 1024, 1 / 2.2) * 255);
const lin = (v) => LUT[Math.max(0, Math.min(1024, (v * 1024) | 0))];

const PIN_NAME = { trader: L('סוחר בדרכים', 'Travelling trader'), buy: L('קונים כאן', 'Buy here') };
// the tutorial's sellers still to visit: the town folk (and story people) that carry npc.tutSign (story.js, round 23)
export function tutSellers(g) {
  const out = [];
  for (const n of g.villagers?.values?.() || []) if (n?.tutSign && n.pos) out.push(n);
  for (const n of Object.values(g.npcs || {})) if (n?.tutSign && n.pos && !out.includes(n)) out.push(n);
  return out;
}
// where her '!' stands: over the seller, or over the temple door when the priest keeps shop inside (poi.js dress)
export const tutSpot = (n) => (n.inside && n.badge ? n.badge.position : n.pos);
const PLACE_KIND = { home: 'home', city: 'city', town: 'town', village: 'village', landmark: 'landmark', sea: 'landmark' };

// ------------------------------------------------------------------ the painter (the world map and, Roy 07.11, the island's own)
// a raster R: {N, x0, z0, S (m a pixel), H, Bm, Wt, SD, isleAsSea}: sampled a row at a time, then painted onto a 2d context
function makeRaster(n, x0, z0, S, isleAsSea) {
  return { N: n, x0, z0, S, isleAsSea, H: new Float32Array(n * n), Bm: new Uint8Array(n * n), Wt: new Int8Array(n * n), SD: new Float32Array(n * n) };
}
function sampleRasterRow(R, j) {
  const { N: n, S } = R;
  for (let i = 0; i < n; i++) {
    const x = R.x0 + (i + .5) * S, z = R.z0 + (j + .5) * S, k = j * n + i;
    if (R.isleAsSea && onIsle(x, z)) { R.H[k] = -30; R.SD[k] = -400; R.Bm[k] = T.B.SEA; R.Wt[k] = 1; continue; } // (Prote, the starting island: painted as open sea)
    const h = T.heightAt(x, z), sd = T.lastCoast;
    R.H[k] = h; R.SD[k] = sd; R.Bm[k] = T.biomeAt(x, z, h, 0, sd);
    const w = T.waterAt(x, z, h, sd); R.Wt[k] = w === null ? 0 : w > .01 ? 2 : 1;
  }
}
// roads(r): which of T.roads to draw (the mainland map leaves the island's out, the island's map draws only them)
function paintRaster(R, ctx, roads) {
  const { N: n, S, H } = R, img = ctx.createImageData(n, n), d = img.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, w = R.Wt[k];
    let c;
    if (w === 1) {
      const depth = Math.max(0, -H[k]);
      c = mix(SEA_SH, SEA_DP, Math.min(1, depth / 14));
      // engraved wave lines near the shore
      const sd = -R.SD[k]; if (sd < 260 && ((j + (i >> 3)) % 9 === 0) && (sd > 40)) c = mix(c, [235, 240, 230], .18 * (1 - sd / 260));
    } else if (w === 2) c = LAKE;
    else {
      c = LANDC[R.Bm[k]] || LANDC[T.B.MEADOW];
      // hill shading from the north-west, stronger on high ground
      const hx = H[k + (i < n - 1 ? 1 : 0)] - H[k - (i > 0 ? 1 : 0)], hz = H[k + (j < n - 1 ? n : 0)] - H[k - (j > 0 ? n : 0)];
      const shade = Math.max(-.32, Math.min(.32, -(hx + hz) / (S * 2) * 2.2));
      c = shade > 0 ? mix(c, [255, 248, 225], shade * .55) : mix(c, [60, 48, 40], -shade * .8);
      if (H[k] > 70) c = mix(c, [246, 246, 240], Math.min(.85, (H[k] - 70) / 60));
      c = mix(c, PARCH, .2);
      // a dark ink coast line
      if ((i > 0 && R.Wt[k - 1] === 1) || (i < n - 1 && R.Wt[k + 1] === 1) || (j > 0 && R.Wt[k - n] === 1) || (j < n - 1 && R.Wt[k + n] === 1)) c = COAST;
    }
    const nz = ((i * 73856093) ^ (j * 19349663)) & 15; const g = 1 + (nz - 7.5) * .006;
    d[k * 4] = c[0] * g; d[k * 4 + 1] = c[1] * g; d[k * 4 + 2] = c[2] * g; d[k * 4 + 3] = 255;
  }
  const x = ctx; x.putImageData(img, 0, 0);
  const P = (wx, wz) => [(wx - R.x0) / S, (wz - R.z0) / S];
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const r of T.rivers) {
    x.strokeStyle = '#4f8fa6'; x.lineWidth = Math.max(1.5, r.w / S * 1.2);
    x.beginPath(); r.pts.forEach(([a, b], m) => { const [px, pz] = P(a, b); m ? x.lineTo(px, pz) : x.moveTo(px, pz); }); x.stroke();
  }
  x.setLineDash([3, 2]);
  for (const r of T.roads) {
    if (!roads(r)) continue;
    x.strokeStyle = 'rgba(110,78,44,.85)'; x.lineWidth = 1.6;
    x.beginPath(); r.pts.forEach(([a, b], m) => { const [px, pz] = P(a, b); m ? x.lineTo(px, pz) : x.moveTo(px, pz); }); x.stroke();
  }
  x.setLineDash([]);
}

export class WorldMap {
  constructor(g, fogSaved) {
    this.g = g;
    this.canvas = document.createElement('canvas'); this.canvas.width = N; this.canvas.height = N;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.fillStyle = '#cdbb8e'; this.ctx.fillRect(0, 0, N, N);
    this.R = makeRaster(N, -T.HALF, -T.HALF, T.SIZE / N, true);
    this.H = this.R.H; this.Bm = this.R.Bm; this.Wt = this.R.Wt; this.SD = this.R.SD;
    this.row = 0; this.done = false; this.building = false; this.version = 0;
    this.fog = new Uint8Array(FOG * FOG); this.fogC = document.createElement('canvas'); this.fogC.width = FOG; this.fogC.height = FOG;
    this.fogVer = 0; this.fogDirty = true;
    this.fog.fill(1); // round 31: everything uncovered (a saved fog, fogSaved, no longer matters)
    this.B = { x0: -T.HALF, z0: -T.HALF, x1: T.HALF, z1: T.HALF }; // the mainland map's bounds (this.bounds while the mainland map is the one shown)
    // Roy 07.11: the starting island's own map (painted when she is there: drawMinimap starts it, open() too)
    const c = isleCentre(), r = ISLE.R, isle = this.isle = { N: ISLE_N, bounds: { x0: c.x - r, z0: c.z - r, x1: c.x + r, z1: c.z + r }, row: 0, done: false, building: false, version: 0, image: null };
    isle.canvas = document.createElement('canvas'); isle.canvas.width = ISLE_N; isle.canvas.height = ISLE_N;
    isle.ctx = isle.canvas.getContext('2d'); isle.ctx.fillStyle = '#cdbb8e'; isle.ctx.fillRect(0, 0, ISLE_N, ISLE_N);
    isle.R = makeRaster(ISLE_N, isle.bounds.x0, isle.bounds.z0, r * 2 / ISLE_N, false);
    g.mapPins ||= new Map(); // round 23: anyone may pin something on both maps: g.mapPins.set(id, {x, z, kind, name?})
    // minimap: chunk tiles painted from the streamed terrain's own colours
    this.tiles = new Map();
    this.local = document.createElement('canvas'); this.local.width = TILE * 8; this.local.height = TILE * 8;
    this.localKey = ''; this.localDirty = true; this.localB = { x0: 0, z0: 0, x1: 1, z1: 1 };
    const ch = g.world.chunks, prev = ch.onBuilt;
    ch.onBuilt = (c) => { prev?.(c); this.addTile(c); };
    for (const c of ch.chunks.values()) this.addTile(c);
  }
  // ------------------------------------------------------------------ the painted world map
  startBuilding() {
    if (this.building || this.done) return; this.building = true;
    const step = () => {
      const t0 = performance.now();
      while (this.row < N && performance.now() - t0 < 7) this.sampleRow(this.row++);
      if (this.row < N) setTimeout(step, 0);
      else { this.paint(); this.done = true; this.building = false; }
    };
    setTimeout(step, 0);
  }
  sampleRow(j) { sampleRasterRow(this.R, j); }
  paint() {
    paintRaster(this.R, this.ctx, (r) => !r.isle); // (the starting island's roads stay off the mainland map)
    this.H = this.Bm = this.Wt = this.SD = this.R.H = this.R.Bm = this.R.Wt = this.R.SD = null; // free the samples
    this.image = this.canvas; this.version++;
    if (this.g.ui.mapOpen) this.refresh();
  }
  // ------------------------------------------------------------------ the island's own map (Roy 07.11)
  // she is on the starting island: the map shows the island alone (startisle.js onIsle; never in a realm)
  isleShown() { return !this.g.world?.realm && !!this.g.startIsle?.here?.(); }
  get bounds() { return this.isleShown() ? this.isle.bounds : this.B; } // (waypoint.js, online/social/partymap.js read the open map's bounds here)
  startIsleBuilding() {
    const I = this.isle; if (I.building || I.done) return; I.building = true;
    const step = () => {
      const t0 = performance.now();
      while (I.row < I.N && performance.now() - t0 < 7) sampleRasterRow(I.R, I.row++);
      if (I.row < I.N) setTimeout(step, 0);
      else {
        paintRaster(I.R, I.ctx, (r) => !!r.isle); // (only the island's roads)
        I.R = null; I.image = I.canvas; I.version++; I.done = true; I.building = false;
        if (this.g.ui.mapOpen) this.refresh();
      }
    };
    setTimeout(step, 0);
  }
  // the island's marks: everything of the island (its places, people with quests, the quest marks), nothing of the mainland;
  // the island's own name is the map itself, not a pin
  isleMarkers() { return this.markers().filter((m) => m.x != null && onIsle(m.x, m.z) && m.id !== ISLE.id); }
  // ------------------------------------------------------------------ fog of war
  loadFog(s) {
    try {
      const bin = atob(s); for (let i = 0; i < this.fog.length; i++) this.fog[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
    } catch { /* corrupt: start fresh */ }
  }
  fogState() {
    const bytes = new Uint8Array(this.fog.length >> 3);
    for (let i = 0; i < this.fog.length; i++) if (this.fog[i]) bytes[i >> 3] |= 1 << (i & 7);
    let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s);
  }
  reveal(x, z, r = 260) {
    if (this.fog[0]) return; // round 31: all uncovered already
    const cell = T.SIZE / FOG, ci = (x + T.HALF) / cell, cj = (z + T.HALF) / cell, rr = r / cell;
    for (let j = Math.floor(cj - rr); j <= Math.ceil(cj + rr); j++) for (let i = Math.floor(ci - rr); i <= Math.ceil(ci + rr); i++) {
      if (i < 0 || j < 0 || i >= FOG || j >= FOG) continue;
      if (Math.hypot(i + .5 - ci, j + .5 - cj) > rr) continue;
      const k = j * FOG + i; if (!this.fog[k]) { this.fog[k] = 1; this.fogDirty = true; }
    }
  }
  // the MAP cheat (cheats.js, round 23 Roy): the whole world map uncovered at once; it stays uncovered (saved like any fog)
  revealAll() { this.fog.fill(1); this.fogDirty = true; this.refresh(); }
  revealed(x, z) { const cell = T.SIZE / FOG, i = Math.floor((x + T.HALF) / cell), j = Math.floor((z + T.HALF) / cell); return !!this.fog[j * FOG + i]; }
  fogCanvas() {
    if (!this.fogDirty) return this.fogC;
    this.fogDirty = false; this.fogVer++;
    const x = this.fogC.getContext('2d'), img = x.createImageData(FOG, FOG);
    for (let k = 0; k < this.fog.length; k++) img.data[k * 4 + 3] = this.fog[k] ? 0 : 255;
    x.putImageData(img, 0, 0);
    return this.fogC;
  }
  // ------------------------------------------------------------------ markers
  markers() {
    const g = this.g, out = [];
    for (const [id, p] of Object.entries(T.PLACES)) {
      if (p.x == null) continue;
      // Roy 19.11 ("the MASTER villages: tone them down!! On the map they should look like a normal city/village, just with a
      // different marking"): a marked hall is the same plain village pin under its own name, plus `hall` (the job), its hue and
      // its hall name: ui.js draws one small mark in that hue beside the village icon (world map, minimap, legend), nothing more
      if (p.beacon) { out.push({ id, kind: p.mkPlain || p.mk || PLACE_KIND[p.kind] || 'landmark', x: p.x, z: p.z, name: t(p.name), sub: p.sub ? t(p.sub) : '', known: true, hall: p.jobHall || true, hue: p.beaconHue, hallName: t(p.beaconName || p.name) }); continue; }
      out.push({ id, kind: p.mkPlain || p.mk || PLACE_KIND[p.kind] || 'landmark', x: p.x, z: p.z, name: t(p.name), sub: p.sub ? t(p.sub) : '', known: true }); // (map148: a hall without its beacon is a plain village)
    }
    for (const w of g.waystones || []) out.push({ id: w.id, kind: 'waystone', x: w.x, z: w.z, name: t(w.name), known: !!w.active, active: !!w.active });
    for (const d of g.docks || []) if (!d.ferry) out.push({ id: 'dock_' + d.place, kind: 'dock', x: d.x, z: d.z, name: t(d.name || ''), known: true });
    for (const m of g.ferry?.mapMarkers?.() || []) out.push(m); // ferry.js: each port's ship and captain
    // a town's trades (poi.js tradeSpots): weaponsmith, armourer, trader, priest, each where it keeps shop
    // (the minimap puts them on their spots; the world map lines them up under the town's name: ax/az, i of n)
    for (const S of g.poiTowns || []) {
      const tr = g.tradeSpots?.(S) || [], P = T.PLACES[S.id] || S.p;
      tr.forEach((m, i) => out.push({ id: 'trade_' + S.id + '_' + m.role, kind: m.role, x: m.x, z: m.z, ax: P.x, az: P.z, i, n: tr.length, town: S.id, name: t(S.p.name), text: m.text, known: true }));
    }
    // caves (poi.js planCaves): all of them, from the start (round 31)
    for (const c of g.caves || []) out.push({ id: c.id, kind: 'cave', x: c.x, z: c.z, name: t(c.name), sub: g.flags?.['cave_' + c.id] ? t(L('נחקרה', 'Explored')) : '', known: true });
    for (const m of g.quests?.mapMarkers?.() || []) out.push({ ...m, kind: m.kind || 'quest' }); // quest (the followed goal: the quest arrow), qturn (? to hand in), qoffer (! to take), qwait (grey ?)
    for (const m of g.portals?.mapMarkers?.() || []) out.push({ ...m, name: t(m.name) });
    for (const m of g.hiddenMarks || []) if (m.until > g.time) out.push({ ...m, kind: m.kind || 'quest' });
    const h = g.vehicles?.horseMarker?.(); if (h) out.push({ ...h, kind: 'horse', known: true });
    // round 23 (Roy): pins other modules set and clear (g.mapPins: id -> {x, z, kind, name?}); the wandering trader
    // (encounters.js, kind 'trader') shows as his purse while he is near, never as a town's trader
    for (const [id, m] of g.mapPins || []) {
      if (!m || m.x == null || m.z == null) continue;
      const kind = m.kind === 'trader' ? 'merchant' : m.kind || 'landmark';
      out.push({ id: 'pin_' + id, kind, x: m.x, z: m.z, tip: /^dg_/.test(id) ? 'dungeon' : /^bc_/.test(id) ? 'bosscave' : undefined, name: m.name ? t(m.name) : kind === 'merchant' ? t(PIN_NAME.trader) : undefined, sub: m.sub ? t(m.sub) : '', known: true, active: true });
    }
    // a tutorial seller V still has to buy from (story.js sets npc.tutSign): the gold '?' on her spot until she buys (Roy 06.11)
    for (const n of tutSellers(g)) { const at = tutSpot(n); out.push({ id: 'tut_' + (n.id || n.key), kind: 'tutshop', x: at.x, z: at.z, name: t(n.name?.en ? n.name : PIN_NAME.buy), sub: t(PIN_NAME.buy), known: true, active: true }); }
    const s = g.story?.target?.();
    if (s) out.push({ id: 'next', kind: 'story', x: s.x, z: s.z, name: t(s.name), sub: s.sub ? t(s.sub) : '', chapter: s.chapter, next: true, known: true });
    return out;
  }
  // ------------------------------------------------------------------ the open map
  options() {
    const p = this.g.player, player = { x: p.pos.x, z: p.pos.z, facing: p.facing, angle: p.facing };
    if (this.isleShown()) { // Roy 07.11: on the starting island, the island alone (whole, at its own size: zoom 1 = fits the view)
      const I = this.isle;
      return { image: I.image || I.canvas, imageVersion: I.version, fog: null, fogVersion: 0, bounds: I.bounds, markers: this.isleMarkers(), player, zoom: 1 };
    }
    return {
      image: this.image || this.canvas, imageVersion: this.version, fog: null, fogVersion: 0, bounds: this.B, // round 31: no fog
      markers: this.markers().filter((m) => m.x == null || !onIsle(m.x, m.z)), player,
    };
  }
  open({ onPick, onGround, groundHint, travelCost } = {}) {
    if (!this.done && !this.building) this.startBuilding();
    if (this.isleShown()) this.startIsleBuilding();
    this.onPick = onPick;
    // onGround(x, z): a click on open ground (the teleport cheat); waystone clicks still go to onPick
    this.g.ui.openMap({ ...this.options(), onGround, groundHint, travelCost, onPick: (id, m) => { const w = (this.g.waystones || []).find((q) => q.id === id) || m; this.onPick?.(w); } });
    this.g.waypoint?.attachMap(); // round 33: V's own mark (waypoint.js): right-click / long-press on the map
    this.g.partyMap?.attachMap(); // online only (js/online/social/partymap.js): my party's members, wherever they are
  }
  refresh() { if (this.g.ui.mapOpen) this.g.ui.refreshMap?.(this.options()); }
  // ------------------------------------------------------------------ minimap
  addTile(ch) {
    const c = ch.colors; if (!c) return;
    const tile = document.createElement('canvas'); tile.width = TILE; tile.height = TILE;
    const x = tile.getContext('2d'), img = x.createImageData(TILE, TILE), V = TILE + 1;
    for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
      const v = (j * V + i) * 3, o = (j * TILE + i) * 4;
      img.data[o] = lin(c[v]); img.data[o + 1] = lin(c[v + 1]); img.data[o + 2] = lin(c[v + 2]); img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    this.tiles.set(ch.ci + ',' + ch.cj, tile);
    if (this.tiles.size > 700) this.tiles.delete(this.tiles.keys().next().value);
    this.localDirty = true;
  }
  composeLocal(px, pz) {
    const ci = Math.floor(px / CS), cj = Math.floor(pz / CS);
    const key = (ci >> 1) + ',' + (cj >> 1);
    if (key === this.localKey && !this.localDirty) return;
    this.localKey = key; this.localDirty = false;
    const i0 = (ci >> 1) * 2 - 3, j0 = (cj >> 1) * 2 - 3, x = this.local.getContext('2d');
    this.localB = { x0: i0 * CS, z0: j0 * CS, x1: (i0 + 8) * CS, z1: (j0 + 8) * CS };
    x.imageSmoothingEnabled = false;
    // the painted world map underneath where no chunk has been seen yet
    if (this.done) {
      const s = N / T.SIZE;
      x.drawImage(this.canvas, (this.localB.x0 + T.HALF) * s, (this.localB.z0 + T.HALF) * s, 8 * CS * s, 8 * CS * s, 0, 0, TILE * 8, TILE * 8);
    } else { x.fillStyle = '#b9b07e'; x.fillRect(0, 0, TILE * 8, TILE * 8); }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const tl = this.tiles.get((i0 + i) + ',' + (j0 + j)); if (tl) x.drawImage(tl, i * TILE, j * TILE);
    }
    this.localVer = (this.localVer || 0) + 1;
  }
  drawMinimap(pos, facing, realm) {
    const g = this.g, ui = g.ui;
    if (!ui.updateMinimap) return;
    // the gold star goes where V must go right now (the story step or the followed quest), else to the chapter's goal
    const gt = g.guideTarget?.(), gm = gt ? { id: 'guide', kind: 'story', x: gt.x, z: gt.z, next: true, known: true } : null;
    if (realm) { ui.updateMinimap({ image: null, bounds: { x0: pos.x - 100, z0: pos.z - 100, x1: pos.x + 100, z1: pos.z + 100 }, player: { x: pos.x, z: pos.z, facing }, radius: 70, markers: gm ? [gm] : [], rotate: 0 }); g.partyMap?.drawMini(ui.minimapCanvas, pos, VIEW_YAW, 70, realm, facing); return; } // (online only: party members in this same realm)
    if (!this.isle.done && !this.isle.building && this.isleShown()) this.startIsleBuilding(); // (Roy 07.11: the island's map painted while she is there, ready when she opens it)
    this.composeLocal(pos.x, pos.z);
    // the minimap is turned by the camera's yaw (view.js, fixed) so "up" on it is "up" on screen: the way W walks
    // (the followed quest's mark rides the rim from any distance, like the story's star: round 22)
    let near = this.markers().filter((m) => m.next || m.qnext || Math.abs(m.x - pos.x) < 400 && Math.abs(m.z - pos.z) < 400 || m.beacon && Math.hypot(m.x - pos.x, m.z - pos.z) < 1200);
    if (gm) near = near.filter((m) => !m.next).concat(gm);
    ui.updateMinimap({ image: this.local, imageVersion: this.localVer, bounds: this.localB, player: { x: pos.x, z: pos.z, facing, angle: facing }, radius: 80, markers: near, rotate: 0 });
    g.partyMap?.drawMini(ui.minimapCanvas, pos, VIEW_YAW, 80, null, facing); // online only (js/online/social/partymap.js): my party's members, on their spot or on the rim
    g.waypoint?.drawMini(ui.minimapCanvas, pos, VIEW_YAW, 80); // round 33: V's own mark, on its spot or on the rim
  }
}
