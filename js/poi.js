// The open world's towns and villages, docks, waystones, townsfolk, landmark dressing, wild sites and loot chests
// (Props agent). registerPOIs(g) runs once, after the story registered its sites (g.claims) and before any chunk is
// built: it plans every layout, flattens the pads, reserves the ground and registers lazily built world features.
// The returned update(dt) runs the townsfolk, chest guards and the g.inTown / g.nearRiver flags.
import * as THREE from './three.module.min.js';
import * as T from './terrain.js';
import * as PR from './props.js';
import * as CK from './citykit.js';
import { sash, neckTrim } from './cast.js';
import { ARCHETYPES, archetype, regionOf, extraRoles, attend, pose as npcPose, validateArchetypes } from './npcs.js'; // round 33 (NPC): the roles as data, their lands, how they notice V, their work loops
import { tradeBadge } from './ui.js';
import { animateRig, box } from './models.js';
import { animLod } from './animlod.js';
import { batchRig } from './rigbatch.js';
import { NAMES, t } from './i18n.js';
import { TX, L } from './text.js';
import { regionLevel as monsterLevelAt } from './rpg.js';
import { forLevel as potionFor } from './potions.js'; // Roy 1.11: ten tiers of draughts; a cache holds the one of its land's level
import { findSite } from './giants.js';
import { ferryBerth } from './ferry.js';
import { isOnline } from './mode.js';
import { registerScenery } from './scenery.js'; // Roy 08.11: waterfalls and places to look at in the early areas

const TAU = Math.PI * 2, HP = Math.PI / 2;
const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 99991; };
const wrapA = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const faceTo = (fx, fz, tx, tz) => Math.atan2(tx - fx, tz - fz);
// Roy (city53): "temples that sometimes come out at strange, unclear angles". A temple or any landmark building of a walled town is turned to
// the nearest quarter turn of the town's grid (the agora's axis, the line of its main road), the way a planned Greek town sets its buildings;
// where the town has no agora (a village) the angle is left as it was
const squareTo = (S, ry) => { const a = S?.ago?.a; return a == null ? ry : Math.round((ry + a) / HP) * HP - a; };
// a local (x, z) offset turned by a prop's rotation.y (props face +z)
const turn = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
const SETTLE = new Set(['city', 'town', 'village', 'home']);

// ================================================================== prop instances
// Static props (no animation) are built once per variant and cloned (shared geometry); animated ones are built
// per lot and kept on the lot, so a revisit costs nothing.
const PROTO = new Map();
// props.js makers first (the buildings' look is theirs), then the town-planning kit (harbours, farms, the rock)
const MAKER = (type) => PR.PROPS[type] || CK.KIT[type];
const keyOf = (type, args) => type + JSON.stringify(args || []);
function isStatic(p) { if (p.update) return false; let d = false; p.root.traverse((o) => { if (o.userData.dynamic) d = true; }); return !d; }
function protoFor(type, args) {
  const k = keyOf(type, args); let e = PROTO.get(k);
  if (!e) { const p = MAKER(type)(...(args || [])); e = { p, stat: isStatic(p), used: false }; PROTO.set(k, e); }
  return e;
}
function instance(type, args) {
  const e = protoFor(type, args);
  if (e.stat) { const root = e.p.root.clone(); root.traverse((o) => { if (o.isMesh) o.userData.shared = true; }); return { p: e.p, root, shared: true }; }
  if (!e.used) { e.used = true; return { p: e.p, root: e.p.root, shared: false }; }
  const p = MAKER(type)(...(args || []));
  return { p, root: p.root, shared: false };
}
// position of an anchor relative to its prop root
function localOf(o, top) {
  const m = new THREE.Matrix4(); let n = o;
  while (n && n !== top) { n.updateMatrix(); m.premultiply(n.matrix); n = n.parent; }
  return new THREE.Vector3().setFromMatrixPosition(m);
}
// rough first-build cost (ms) of a lot, used to keep every feature build small
const COST = { waystone: 5, campfire: 3, shrine: 3, forge: 3, windmill: 2.5, watchtower: 2.5, signpost: .8, dock: 4, chest: 3, lampPost: .6,
  library: 40, olympusTemple: 12, labyrinthEntrance: 4, goldenTree: 7, omphalos: 3, whirlpool: 2, acropolis: 6, wreck: 3, ruinedTemple: 1.5,
  cityWall: 1, wallTower: 1.5, cityGate: 4, citadel: 10, townhouse: 1.5, stoneBridge: 3, quay: .3, banner: .3, fountain: 2, townTemple: 4, cave: 3 };

function buildLots(g, lots, id) {
  const world = g.world, root = new THREE.Group(), statics = new THREE.Group();
  root.name = id; root.add(statics);
  const colliders = [], lamps = [], live = [];
  for (const lot of lots) {
    if (!MAKER(lot.type)) continue;
    let inst = lot.inst;
    if (!inst) { inst = instance(lot.type, lot.args); if (!inst.shared) lot.inst = inst; }
    const r = inst.root;
    const y = lot.y != null ? lot.y : world.ground(lot.x, lot.z) + (lot.dy || 0);
    r.position.set(lot.x, y, lot.z); r.rotation.set(0, lot.ry || 0, 0); r.scale.setScalar(lot.s || 1); r.updateMatrix();
    (inst.shared ? statics : root).add(r);
    if (!lot.noCol) for (const c of PR.collidersToWorld(inst.p, r)) colliders.push(c);
    if (inst.p.light && lot.lamp !== false) {
      const v = localOf(inst.p.light, inst.p.root).applyMatrix4(r.matrix);
      lamps.push({ x: v.x, y: v.y, z: v.z, color: inst.p.lightColor || '#ffb35a', r: lot.lampR || 15, i: lot.lampI || 2.4, flicker: !!inst.p.flames || undefined });
    }
    if (!inst.shared && inst.p.update) live.push(inst.p);
    lot.built = inst; lot.root = r;
    lot.onBuild?.(inst.p, r, lot);
  }
  if (statics.children.length) PR.bake(statics, { keepGeo: true });
  return {
    root, colliders, lamps,
    update: (dt, t) => { for (const p of live) p.update(dt, t); },
    dispose: () => {
      statics.traverse((o) => { if (o.isMesh && !o.userData.shared) o.geometry.dispose(); });
      for (const lot of lots) { lot.onDispose?.(lot); if (lot.inst) lot.inst.root.removeFromParent(); lot.built = null; lot.root = null; }
    },
  };
}

// ================================================================== planning context
class Ctx {
  constructor(g) { this.g = g; this.claims = g.claims || []; this.grid = new Map(); this.sites = []; }
  cell(x, z) { return Math.floor(x / 64) * 4096 + Math.floor(z / 64); }
  addLot(l) { const k = this.cell(l.x, l.z); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(l); }
  hitsLot(x, z, r, gap) {
    const i = Math.floor(x / 64), j = Math.floor(z / 64);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const L = this.grid.get((i + a) * 4096 + j + b); if (!L) continue;
      for (const l of L) if (Math.hypot(l.x - x, l.z - z) < l.rad + r + gap) return true;
    }
    return false;
  }
  claimed(x, z, r) { for (const c of this.claims) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true; return false; }
}
function dryAt(x, z) { const h = T.heightAt(x, z); return h > 1.0 && T.waterAt(x, z, h, T.coastDist(x, z)) == null ? h : null; }
function groundOK(x, z, r, maxStep = 2.4) {
  if (!T.inWorld(x, z)) return false;
  const h0 = dryAt(x, z); if (h0 == null) return false;
  let lo = h0, hi = h0;
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + .3, h = dryAt(x + Math.cos(a) * r, z + Math.sin(a) * r);
    if (h == null) return false; lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  return hi - lo < maxStep;
}
function fits(ctx, x, z, rad, o = {}) {
  if (ctx.hitsLot(x, z, rad, o.gap ?? 1.2)) return false;
  if (ctx.claimed(x, z, rad + 1.5)) return false;
  if (T.roadAt(x, z) < rad + (o.road ?? 3.4)) return false;
  if (o.noGround) return T.inWorld(x, z) && dryAt(x, z) != null;
  return groundOK(x, z, rad * .8, o.step ?? 2.4);
}
function addLot(ctx, S, lot) {
  lot.cost ??= COST[lot.type] ?? CK.KIT_COST[lot.type] ?? .45;
  ctx.addLot(lot); if (S) S.lots.push(lot);
  if (!lot.noPad) T.addFlat(lot.x, lot.z, lot.pad ?? lot.rad * .8 + .4, lot.fall ?? 5, T.heightAt(lot.x, lot.z));
  if (!lot.noReserve) ctx.g.world.chunks.reserve(lot.x, lot.z, lot.rad + 1.2);
  return lot;
}
// try to place a lot in a ring [r0, r1] around (cx, cz) (default: the settlement square)
function put(ctx, S, type, args, rad, r0, r1, o = {}) {
  const R = o.R || S.R, cx = o.cx ?? S.cx, cz = o.cz ?? S.cz;
  for (let k = 0; k < (o.tries || 26); k++) {
    const a = o.ang != null ? o.ang + (R() - .5) * (o.spread ?? .8) : R() * TAU;
    const d = r0 + (r1 - r0) * (o.inner ? R() : Math.sqrt(R()));
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!fits(ctx, x, z, rad, o)) continue;
    let ry = o.ry != null ? o.ry : o.away ? faceTo(cx, cz, x, z) : faceTo(x, z, cx, cz) + (R() - .5) * (o.jit ?? .3);
    if (o.square) ry = squareTo(S, ry);
    return addLot(ctx, S, { type, args, x, z, ry, rad, ...(o.lot || {}) });
  }
  return null;
}
// the direction (rotation.y) from a point towards the nearest road, sampled on a ring
function roadDir(x, z, rr = 26) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, d = T.roadAt(x + Math.sin(a) * rr, z + Math.cos(a) * rr); if (d < bd) { bd = d; best = a; } }
  return bd < 40 ? best : null;
}
// the line of the road nearest a point: the math angle of its direction in (x, z), or null when no road is near
function roadAxis(x, z, max = 120) {
  let best = null, bd = max;
  for (const road of T.roads) {
    const P = road.pts;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < bd) { bd = d; best = Math.atan2(dz, dx); }
    }
  }
  return best;
}
// a free spot near a target point, searched outward
function spotNear(ctx, x0, z0, rad, o = {}) {
  for (let d = o.d0 ?? 0; d < (o.d1 ?? 40); d += 2.5) for (let i = 0; i < 12; i++) {
    const a = (o.ang ?? 0) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 12 + d * .37;
    const x = x0 + Math.sin(a) * d, z = z0 + Math.cos(a) * d;
    if (fits(ctx, x, z, rad, o)) return [x, z];
  }
  return null;
}

// ================================================================== waystones
const WS = new Map();
function regWaystone(ctx, id, place, x, z, name, awake = false) {
  const g = ctx.g;
  if (awake && !g.flags['ws_' + id]) g.flags['ws_' + id] = true;
  const ws = { id, place, x, z, name, active: !!g.flags['ws_' + id], prop: null };
  g.waystones.push(ws); WS.set(id, ws);
  ws.interact = g.addInteract({ pos: { x, z }, r: 2.9, h: 3.8, label: TX.touchStone, kind: 'waystone', cond: () => !ws.active && !g.world.realm, onUse: () => wakeStone(g, ws) });
  return {
    type: 'waystone', args: [], x, z, ry: 0, rad: 3.6, cost: COST.waystone,
    onBuild: (p) => { ws.prop = p; PR.setWaystoneActive(p, ws.active); }, onDispose: () => { ws.prop = null; },
  };
}
function wakeStone(g, ws, quiet = false) {
  if (ws.active) return;
  ws.active = true; g.flags['ws_' + ws.id] = true;
  if (ws.prop) PR.setWaystoneActive(ws.prop, true);
  if (!quiet) {
    g.S?.sfx?.('magic');
    g.S?.toast?.(TX.waystoneWoke(ws.name), 5200);
    g.checkpoint = { x: ws.x + 2.5, z: ws.z + 2.5 };
    const y = g.world.ground(ws.x, ws.z);
    g.fx?.spawn?.(new THREE.Vector3(ws.x, y + 1.6, ws.z), 34, { colors: ['#7ff0e0', '#ffffff', '#33cbbd'], speed: 4, life: 1.2, gravity: -2, size: .22, spread: 1.1 });
    g.flash?.(.2, '#9ff7ee');
  }
  g.autosave?.();
}

// ================================================================== town plans
// Every walled town reads differently (Roy, round 14: "much more ancient Greece, every city a bit different"): its size,
// the shape of its wall, the street pattern (rings and lanes, a Hippodamian grid, or bent organic streets), its high
// ground (an acropolis rock with temples, a citadel on a rock, or a citadel on the highest ground), a theatre, stoas on
// the agora, an avenue, a harbour with ships, a canal with bridges. Towns not listed get a plan drawn from their id.
// big: 2 promotes a village to a walled port town (layout only: shops, folk and waystones stay as they were).
const PLAN = {
  athenai: { terraces: 1, size: 1, shape: [.08, .05], streets: 'radial', acro: 'rock', theatre: true, agora: 24, stalls: 14, stoa: 2, avenue: true, trees: 1.3, crowd: 110, canal: true },
  piraeus: { terraces: 1, big: 2, size: .95, shape: [.04, .03], streets: 'grid', grid: 21, harbour: 3, sheds: true, agora: 14, stalls: 8, stoa: 1, crowd: 70 },
  korinthos: { terraces: 1, size: .95, shape: [.18, .06], streets: 'organic', acro: 'citadelRock', theatre: true, agora: 18, stalls: 10, stoa: 1, podium: true, crowd: 80 },
  thebai: { terraces: 1, size: .88, shape: [.25, .04], streets: 'radial', acro: 'citadelRock', agora: 15, stalls: 8, canal: true, crowd: 70 },
  delphoi: { terraces: 2, size: .9, shape: [.12, .1], streets: 'organic', theatre: true, podium: true, agora: 12, stalls: 6, trees: 1.6, crowd: 45 },
  larisa: { terraces: 1, size: .92, shape: [.06, .08], streets: 'grid', grid: 25, agora: 16, stalls: 9, canal: true, crowd: 60 },
  sparta: { terraces: 1, size: .8, shape: [.14, .1], streets: 'organic', sparse: true, agora: 17, stalls: 8, podium: true, trees: 2, crowd: 55 },
  knossos: { terraces: 2, size: .9, shape: [.1, .07], streets: 'organic', harbour: 2, agora: 14, stalls: 8, podium: true, crowd: 60 },
  rhodos: { terraces: 2, size: .95, shape: [.05, .04], streets: 'grid', grid: 20, harbour: 3, colossus: true, theatre: true, agora: 15, stalls: 9, stoa: 1, crowd: 75 },
  pella: { terraces: 1, size: .9, shape: [.12, .03], streets: 'grid', grid: 24, harbour: 2, avenue: true, agora: 17, stalls: 9, stoa: 1, crowd: 65 },
  mytilene: { terraces: 1, big: 2, size: .92, shape: [.2, .06], streets: 'organic', harbour: 2, agora: 12, stalls: 6, crowd: 45 },
  elaia: { size: .9, shape: [0, 0], streets: 'radial', harbour: 2, stalls: 4, crowd: 45 },
};
function planOf(p) {
  const R = PR.rng(hashStr(p.id) + 501), d = PLAN[p.id] || {};
  const big = d.big || (p.kind === 'city' ? 3 : (p.kind === 'town' || p.kind === 'home') ? 2 : 1);
  return { size: .9 + R() * .06, shape: [R() * .18, R() * .08], streets: ['radial', 'grid', 'organic'][Math.floor(R() * 3)], grid: 20 + Math.floor(R() * 6),
    harbour: p.coast ? (big >= 2 ? 2 : 1) : 0, stalls: big === 3 ? 12 : big === 2 ? 6 : 2, stoa: 0, trees: 1, crowd: big === 3 ? 110 : big === 2 ? 55 : 14, ph: R() * TAU, ...d, big };
}
// the wall's radius towards angle a (atan2(z, x) round the square): an oval with a slow wobble, never past the place
function wallShape(S) {
  const [e, j] = S.plan.shape || [0, 0], ph = S.plan.ph || 0, base = S.p.r * (S.plan.size ?? .92) / (1 + e + j);
  S.rwK = { base, e, j, ph }; S.rwA = (a) => T.wallRadius(S.rwK, a); // (the same sum terrain.js wallRadius: the chunk worker draws the town ground's edge from rwK)
  S.rwAt = (x, z) => S.rwA(Math.atan2(z - S.cz, x - S.cx));
  return base * (1 + e * .5);
}
// does a turned rectangle (half sizes hw across, hd along, rotation ry like a prop) sit on free dry ground?
function rectFits(ctx, x, z, ry, hw, hd, o = {}) {
  const st = o.step ?? 3.2, c = Math.cos(ry), sn = Math.sin(ry);
  let lo = Infinity, hi = -Infinity;
  for (let u = -hw; u <= hw + .01; u += Math.max(1, hw / Math.ceil(hw / st))) for (let v = -hd; v <= hd + .01; v += Math.max(1, hd / Math.ceil(hd / st))) {
    const px = x + u * c + v * sn, pz = z - u * sn + v * c;
    if (!T.inWorld(px, pz) || ctx.claimed(px, pz, 1.5) || ctx.hitsLot(px, pz, 1, o.gap ?? .8) || T.roadAt(px, pz) < (o.road ?? 4)) return false;
    if (o.pave !== false && T.paveAt(px, pz) > -1) return false;
    const h = dryAt(px, pz); if (h == null) return false; lo = Math.min(lo, h); hi = Math.max(hi, h);
    if (o.keep && o.keep(px, pz)) return false;
  }
  return hi - lo < (o.maxStep ?? 3.5);
}
// keep houses and streets off a turned rectangle: a row of blocking circles in the planning grid
function blockRect(ctx, x, z, ry, hw, hd, pad = 1) {
  const c = Math.cos(ry), sn = Math.sin(ry), r = Math.min(hw, hd) + pad, n = Math.max(1, Math.ceil(Math.max(hw, hd) / r));
  for (let i = 0; i <= n; i++) { const t = (i / n - .5) * 2 * Math.max(0, Math.max(hw, hd) - r + pad); const u = hw > hd ? t : 0, v = hw > hd ? 0 : t; ctx.addLot({ x: x + u * c + v * sn, z: z - u * sn + v * c, rad: r, type: 'rect-block' }); }
}

// ================================================================== settlements
const STYLE_OF = (p) => (p.kind === 'city' ? 'city' : p.coast ? 'cyc' : 'farm');
function houseFor(S, R) {
  // the white cube houses only in the Cycladic city style; in the others a village house is the town's own (props.js)
  const cyc = (v) => PR.CITY_STYLE === 1 ? { type: 'cycladicHouse', args: [v, 1 + Math.floor(R() * 3)], rad: v === 2 ? 4.6 : v === 3 ? 3.6 : 4.0 }
    : { type: 'townhouse', args: [[0, 2, 1, 4][Math.floor(R() * 4)], 1 + Math.floor(R() * 9), tintOf(S)], rad: 4.0 };
  const farm = () => ({ type: 'farmhouse', args: [1 + Math.floor(R() * 3)], rad: 6.2 });
  const hut = () => ({ type: 'hut', args: [1 + Math.floor(R() * 3)], rad: 4.3 });
  const r = R();
  if (S.style === 'cyc') { if (!S.chapel && R() < .12) { S.chapel = true; return cyc(3); } return r < .14 ? hut() : cyc(Math.floor(R() * 3)); }
  if (S.style === 'city') return r < .45 ? farm() : r < .92 ? cyc(Math.floor(R() * 3)) : hut();
  return r < .42 ? farm() : r < .8 ? hut() : cyc(Math.floor(R() * 2));
}
function planSettlement(ctx, p) {
  const g = ctx.g, R = PR.rng(hashStr(p.id) + 3), plan = planOf(p);
  const home = p.kind === 'home', big = plan.big;
  // cities, towns and V's home port are walled, with streets of town houses; villages stay open and rural
  const walled = big >= 2;
  const S = { p, id: p.id, big, home, walled, plan, style: STYLE_OF(p), R, lots: [], high: [], trees: [], crowd: { paths: [], idle: [] }, spots: { doors: [], plaza: [], seats: [], stalls: [], out: [] }, folk: [], npcs: [] };
  const plazaR = plan.agora || (big === 3 ? 17 : big === 2 ? 13 : 10);
  // the square sits at the place's centre unless the story owns it or the ground is bad there
  let cx = p.x, cz = p.z;
  if (ctx.claimed(cx, cz, plazaR + 3) || !groundOK(cx, cz, plazaR * .6, 6)) {
    let best = null;
    for (let d = plazaR + 6; d < p.r * 1.3 && !best; d += 5) for (let i = 0; i < 18; i++) {
      const a = i / 18 * TAU + d * .1, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      if (!ctx.claimed(x, z, plazaR + 3) && groundOK(x, z, plazaR * .6, 5)) { best = [x, z]; break; }
    }
    if (best) [cx, cz] = best;
  }
  S.cx = cx; S.cz = cz; S.plazaR = plazaR; S.r = p.r;
  // a walled town's agora: a long paved rectangle on the line of the main road through it (stoas line it, planCivic)
  if (walled) {
    const ag = roadAxis(cx, cz) ?? (plan.ph || 0), cu = Math.cos(ag), su = Math.sin(ag);
    S.ago = { a: ag, hu: Math.round(plazaR * (big === 3 ? 1.3 : 1.15)), hv: Math.round(plazaR * (big === 3 ? .85 : .75)), at: (u, v) => [cx + cu * u - su * v, cz + su * u + cu * v], loc: (x, z) => [(x - cx) * cu + (z - cz) * su, -(x - cx) * su + (z - cz) * cu] };
  }
  const sqR = S.ago ? Math.hypot(S.ago.hu, S.ago.hv) : plazaR;
  T.addFlat(cx, cz, sqR, 10, Math.max(1.4, T.heightAt(cx, cz)));
  g.world.chunks.reserve(cx, cz, sqR + 2);
  g.world.addSurface(cx, cz, sqR, 'stone');
  ctx.addLot({ x: cx, z: cz, rad: 2.2, type: 'plaza-centre' }); // keep the very centre open
  const P = { noPad: true, noGround: true, road: 2.6, gap: 1 };
  const lampKind = big === 3 ? 1 : 0;
  // --- the square: waystone, well, quest board, benches, market, lamps
  const wsLot = regWaystone(ctx, p.id, p.id, 0, 0, p.name, home);
  // the town's stone stands on the square's main axis, facing the centre (the north edge of the square, or the
  // nearest free spot to it), so every town keeps it in the same place
  const wsPos = (fits(ctx, cx, cz + plazaR * .55, 3.6, P) ? [cx, cz + plazaR * .55] : null) || spotNear(ctx, cx, cz + plazaR * .55, 3.6, { ...P, d0: 1, d1: plazaR + 10 }) || [cx + 5, cz + 4];
  Object.assign(wsLot, { x: wsPos[0], z: wsPos[1], ry: faceTo(wsPos[0], wsPos[1], cx, cz), noPad: true });
  const ws = WS.get(p.id); ws.x = wsLot.x; ws.z = wsLot.z; ws.interact.pos.x = ws.x; ws.interact.pos.z = ws.z;
  addLot(ctx, S, wsLot);
  const nStall = plan.stalls;
  const stalls = [];
  // the agora's market in tidy rows: two lines of stalls facing each other across the middle (where the main road runs
  // through), a fountain at one end, awnings in lines along the long sides in front of the stoas
  if (S.ago) {
    const A = S.ago, rv = Math.max(6.2, A.hv * .45), fu = A.hu * .62, RM = PR.rng(hashStr(p.id) + 41), PS = { ...P, road: 2, gap: .4 };
    for (const [u, v] of [[fu, 0], [fu, rv], [fu, -rv], [-fu, rv], [-fu, -rv]]) {
      const [fx, fz] = A.at(u, v); if (!fits(ctx, fx, fz, 2.8, PS)) continue;
      S.fountain = addLot(ctx, S, { type: 'fountain', args: [1 + hashStr(p.id) % 3], x: fx, z: fz, ry: A.a + HP, rad: 2.8, noPad: true }); break;
    }
    const us = []; for (let u = 3.2; u <= A.hu - 3.2; u += 6.4) us.push(u, -u);
    for (const u of us) for (const sv of [1, -1]) {
      if (stalls.length >= nStall) continue;
      const [x, z] = A.at(u, sv * rv), [ax, az] = A.at(u, 0); if (!fits(ctx, x, z, 3.0, PS)) continue;
      let kind = Math.floor(R() * 4); if (kind === 2 && !p.coast) kind = 1; if (home) kind = 2;
      stalls.push(addLot(ctx, S, { type: 'marketStall', args: [kind], x, z, ry: faceTo(x, z, ax, az), rad: 3.0, noPad: true }));
    }
    const nAw = big === 3 ? 12 : 6, av = Math.max(rv + 4.6, A.hv - 3.2);
    if (av < A.hv - 1) for (let u = -A.hu + 3, n = 0; u <= A.hu - 3 && n < nAw; u += 4.8) for (const sv of [1, -1]) {
      const [x, z] = A.at(u + (sv > 0 ? 0 : 2.4), sv * av), [ax, az] = A.at(u, 0);
      if (n < nAw && fits(ctx, x, z, 1.9, { ...PS, gap: .8 })) { addLot(ctx, S, { type: 'awning', args: [Math.floor(RM() * 12)], x, z, ry: faceTo(x, z, ax, az), rad: 1.9, noPad: true }); n++; }
    }
  }
  // stoas line the agora's long sides (one, two in Athens), their colonnades on its edge, facing in; then the short ends
  if (S.ago) {
    const A = S.ago, want = Math.max(1, plan.stoa || 0), tint = tintOf(S);
    for (const [u, v, half, ln] of [[0, 1, A.hv, A.hu], [0, -1, A.hv, A.hu], [1, 0, A.hu, A.hv], [-1, 0, A.hu, A.hv]]) {
      if (S.stoas >= want) break;
      for (let len = Math.min(46, Math.floor((ln * 2 - 4) / 4) * 4); len >= 12; len -= 4) {
        const [x, z] = A.at(u * (half + 1.2 + 4.8), v * (half + 1.2 + 4.8)), ry = faceTo(x, z, cx, cz);
        if (!rectFits(ctx, x, z, ry, len / 2 + .8, 4.8, { road: 2.5, maxStep: 4.5, pave: false })) continue;
        stoaFloor(addLot(ctx, S, { type: 'stoa', args: [len, 1 + (S.stoas || 0), tint], x, z, ry, rad: 4.6, pad: len / 2, fall: 4 }));
        blockRect(ctx, x, z, ry, len / 2 + .8, 4.8); S.stoas = (S.stoas || 0) + 1;
        break;
      }
    }
  }
  const well = put(ctx, S, 'well', [], 1.7, 2.5, plazaR - 3, P);
  const board = put(ctx, S, 'questBoard', [1 + Math.floor(R() * 3)], 1.5, 4, plazaR - 1, P);
  const benches = [];
  for (let i = 0; i < big + 1; i++) { const b = put(ctx, S, 'bench', [1 + i], 1.1, plazaR - 3.5, plazaR + .5, P); if (b) benches.push(b); }
  for (let i = S.ago ? nStall : 0; i < nStall; i++) {
    let kind = Math.floor(R() * 4); if (kind === 2 && !p.coast) kind = 1; if (home || (big === 1 && p.coast && i === 0)) kind = 2;
    const s = put(ctx, S, 'marketStall', [kind], 3.0, plazaR - 3, plazaR + 4, P); if (s) stalls.push(s);
  }
  // the shops need three stalls in every town: on a crowded or steep square look wider and harder
  for (let k = 0; k < 6 && stalls.length < Math.min(3, nStall); k++) { const s = put(ctx, S, 'marketStall', [k % 2 ? 0 : 3], 3.0, plazaR - 5, plazaR + 10, { ...P, gap: .6, tries: 80 }); if (s) stalls.push(s); }
  for (let i = 0; i < big; i++) put(ctx, S, 'cart', [Math.floor(R() * 2)], 2.6, plazaR - 1, plazaR + 7, { ...P, jit: 2 });
  // the market fills the square: awnings over rugs of wares and stacks of goods between the stalls (Roy: "add markets")
  const nAw = S.ago ? 4 : big === 3 ? 12 : big === 2 ? 6 : 1, RM = PR.rng(hashStr(p.id) + 41);
  for (let i = 0; i < (S.ago ? 0 : nAw); i++) put(ctx, S, 'awning', [Math.floor(RM() * 12)], 1.9, 5, plazaR - 2.2, { ...P, R: RM, gap: 1.3, jit: .5 });
  for (let i = 0; i < Math.ceil(nAw / 2); i++) put(ctx, S, 'goods', [Math.floor(RM() * 2)], 1.7, plazaR - 4, plazaR + 2, { ...P, R: RM, gap: 1.1 });
  for (let i = 0; i < big + 2; i++) put(ctx, S, 'lampPost', [lampKind], .8, plazaR - 1.5, plazaR + .8, { ...P, gap: 2.5, lot: { lampR: 16 } });
  // every town keeps a priest: at a wayside shrine in a village, at the steps of a temple you can walk into in a walled town
  const shrine = walled ? null : put(ctx, S, 'shrine', [1 + Math.floor(R() * 3)], 2.0, plazaR + 1, plazaR + 12, { road: 3, step: 2 });
  const temple = walled ? put(ctx, S, 'townTemple', [1 + hashStr(p.id) % 3, tintOf(S)], 9.5, plazaR + 11, plazaR + 24, { road: 4, step: 2.4, tries: 60, square: true }) : null;
  if (temple) { S.temple = temple; T.addPave({ x: temple.x + Math.sin(temple.ry) * 10, z: temple.z + Math.cos(temple.ry) * 10, r: 4.5 }); }
  const forge = (big >= 2 || p.id === 'hephaistia' || p.id === 'dion') ? put(ctx, S, 'forge', [], 2.6, plazaR + 2, plazaR + 14, { road: 3, step: 2, square: true }) : null;
  const fire = (big === 1) ? put(ctx, S, 'campfire', [], 2.0, plazaR + 2, plazaR + 9, { road: 3, step: 2 }) : null;
  // --- houses, from the square outwards
  const nHouse = walled ? 0 : 14;
  if (walled) planCity(ctx, S);
  // a village is a tight knot of small houses packed in rings round its earth square, doors to it, gaps left where the
  // roads come in and a lane behind each ring; the farmhouses (three at most) stand at its edge, by the fields
  if (!walled) {
    T.addTownGround({ x: cx, z: cz, R: plazaR + 9, soft: 5 });
    const hs = []; for (let i = 0; i < nHouse; i++) hs.push(houseFor(S, R));
    const small = hs.filter((h) => h.type !== 'farmhouse'), farms = hs.filter((h) => h.type === 'farmhouse').slice(0, 3);
    const door = (lot, h) => { const [fx, fz] = turn(0, h.rad * .72 + .8, lot.ry); S.spots.doors.push({ x: lot.x + fx, z: lot.z + fz, ry: lot.ry + Math.PI }); };
    const a0 = R() * TAU; let rEdge = plazaR + 8;
    for (let ring = 0, rr = plazaR + 5; ring < 3 && small.length; ring++, rr += 7.6) {
      for (let t = ring * 3.5 / rr; small.length;) {
        const h = small[0], pr = h.type === 'hut' ? 2.9 : 3.5, tt = t + pr / rr; if (tt + pr / rr > TAU) break;
        const a = a0 + tt, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        if (!fits(ctx, x, z, pr, { gap: .25, road: 2, step: 2.6 })) { t += 1.2 / rr; continue; }
        door(addLot(ctx, S, { type: h.type, args: h.args, x, z, ry: faceTo(x, z, cx, cz) + (R() - .5) * .12, rad: pr }), h);
        small.shift(); t = tt + (pr + .3) / rr; rEdge = Math.max(rEdge, rr + pr);
      }
    }
    for (const h of farms) { const lot = put(ctx, S, h.type, h.args, h.rad, rEdge + h.rad, rEdge + h.rad + 9, { tries: 40, step: 2.6 }); if (lot) door(lot, h); }
    S.vR = rEdge + 3; // the fields start here (planFarmland)
  }
  // a hill village still gets a handful of small houses: huts and cottages on steeper, wider ground (own stream)
  if (!walled) for (let i = 0, RV = PR.rng(hashStr(p.id) + 59); i < 12 && S.spots.doors.length < 5; i++) {
    const h = S.style !== 'cyc' ? { type: 'hut', args: [1 + Math.floor(RV() * 3)], rad: 4.3 } : PR.CITY_STYLE === 1 ? { type: 'cycladicHouse', args: [Math.floor(RV() * 2), 1 + Math.floor(RV() * 3)], rad: 4.0 } : { type: 'townhouse', args: [[0, 2][Math.floor(RV() * 2)], 1 + Math.floor(RV() * 9), tintOf(S)], rad: 4.0 };
    const lot = put(ctx, S, h.type, h.args, h.rad, plazaR + 2 + h.rad, plazaR + 26, { tries: 40, step: 3.4, R: RV, gap: .6 });
    if (lot) { const [fx, fz] = turn(0, h.rad * .72 + .8, lot.ry); S.spots.doors.push({ x: lot.x + fx, z: lot.z + fz, ry: lot.ry + Math.PI }); }
  }
  // --- outskirts: windmills, pens, stables, watchtowers, tents
  const nMill = p.id === 'mykonos' ? 3 : (big <= 2 && R() < .5) ? 1 : 0;
  for (let i = 0; i < nMill; i++) {
    let best = null, bh = -1e9;
    for (let k = 0; k < 10; k++) {
      const a = R() * TAU, d = Math.max(S.Rw ? S.Rw + 14 : 0, p.r * (.7 + R() * .4)), x = S.cx + Math.cos(a) * d, z = S.cz + Math.sin(a) * d;
      if (!fits(ctx, x, z, 4.6, { step: 3 })) continue;
      const hh = T.heightAt(x, z); if (hh > bh) { bh = hh; best = [x, z]; }
    }
    if (best) addLot(ctx, S, { type: 'windmill', args: [], x: best[0], z: best[1], ry: faceTo(best[0], best[1], S.cx, S.cz), rad: 4.6 });
  }
  if (S.style !== 'cyc') {
    const nPen = p.id === 'larisa' ? 3 : big === 3 ? 1 : 2;
    for (let i = 0; i < nPen; i++) {
      const c = put(ctx, S, 'pen', null, 3.3, S.Rw ? S.Rw + 10 : p.r * .55, S.Rw ? S.Rw + 40 : p.r * 1.05, { lot: { noBuild: true } });
      if (!c) continue;
      for (const [lx, lz, a] of [[0, -2.1, 0], [-2.1, 0, HP], [2.1, 0, HP]]) {
        const [dx, dz] = turn(lx, lz, c.ry);
        S.lots.push({ type: 'fence', args: [4.2, 1 + i], x: c.x + dx, z: c.z + dz, ry: c.ry + a, rad: 2.1, cost: .3 });
      }
      S.spots.out.push({ x: c.x, z: c.z, ry: c.ry });
    }
    const nStable = p.id === 'larisa' ? 3 : (big >= 2 && R() < .6) ? 1 : 0;
    for (let i = 0; i < nStable; i++) put(ctx, S, 'stable', [], 5.8, S.Rw ? S.Rw + 12 : p.r * .5, S.Rw ? S.Rw + 40 : p.r * 1.0, { step: 2.6 });
  }
  const nTower = walled ? 0 : big === 3 ? 2 : big === 2 && R() < .6 ? 1 : 0;
  for (let i = 0; i < nTower; i++) put(ctx, S, 'watchtower', [], 3.4, p.r * .85, p.r * 1.1, { step: 3 });
  if (big === 1 && !home && R() < .3) {
    const c = put(ctx, S, 'tent', [1 + Math.floor(R() * 3)], 3.3, p.r * .7, p.r * 1.1, {});
    if (c) put(ctx, S, 'tent', [2], 3.3, 4, 9, { cx: c.x, cz: c.z, away: true });
  }
  // --- roads: signposts where they leave town, and a few lamps along them in towns
  planRoadside(ctx, S);
  // --- the dock, and round it a harbour: quays, piers, ships, warehouses and cranes (fishing gear in a village)
  if (p.dock) planDock(ctx, S);
  if (p.dock && plan.harbour) planHarbour(ctx, S);
  planShopRow(ctx, S, wsLot, stalls); // Roy (shops95): the trades' booths, in one row on the square (last, so nothing else of the town moves)
  // --- spots for the townsfolk
  const sp = S.spots, at = (lot, lx, lz, dry = 0) => { const [dx, dz] = turn(lx, lz, lot.ry); return { x: lot.x + dx, z: lot.z + dz, ry: lot.ry + dry }; };
  if (well) sp.well = at(well, 0, 2.0, Math.PI);
  if (board) sp.board = at(board, 0, 1.4, Math.PI);
  for (const b of benches) for (const sx of [-.38, .38]) sp.seats.push({ ...at(b, sx, -.02), sit: true });
  for (const s of stalls) sp.stalls.push({ back: at(s, 0, .35), front: at(s, (R() - .5) * 1.4, 2.7, Math.PI) });
  if (shrine) sp.shrine = at(shrine, 0, 1.7, Math.PI);
  if (temple) { sp.shrine = at(temple, 4.4, 9.8, 0); S.templeDoor = at(temple, 0, 8.4, 0); S.templeKeeper = keeperSpot(ctx, temple, at); }
  if (forge) sp.forge = at(forge, .75, .95, Math.PI);
  if (fire) for (const a of [0, 2.1, 4.2]) sp.out.push({ x: fire.x + Math.sin(a) * 2.2, z: fire.z + Math.cos(a) * 2.2, ry: a + Math.PI });
  for (let k = 0; k < 40 && sp.plaza.length < 8; k++) { const a = R() * TAU, d = 2.5 + R() * (plazaR - 3.5), [x, z] = S.ago ? S.ago.at((R() - .5) * 2 * (S.ago.hu - 2), (R() - .5) * 2 * (S.ago.hv - 2)) : [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; if (!ctx.hitsLot(x, z, .4, .6) && !ctx.claimed(x, z, 1)) sp.plaza.push({ x, z, ry: R() * TAU }); }
  for (let k = 0; k < 10 && sp.out.length < 7; k++) { const a = R() * TAU, d = plazaR + 8 + R() * (p.r - plazaR - 6), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!ctx.hitsLot(x, z, .5, .8) && !ctx.claimed(x, z, 1) && dryAt(x, z) != null && T.roadAt(x, z) > 2) sp.out.push({ x, z, ry: R() * TAU }); }
  planFolk(S);
  planTownGreen(ctx, S);
  planCrowd(ctx, S);
  if (walled) planExits(ctx, S);
  return S;
}
// Roy 04.11 (people inside walls): the temple keeper stands on the left of the steps; where another lot crowds the temple (at
// Delphi the citadel's corner reaches its steps) that put her inside its walls. She takes the first of her places round the
// steps that lies in no other lot, else the one furthest into the clear (the left of the steps everywhere it was free)
// how far (m) a person at q stands clear of every planned lot but those of the given type (< 0: inside one)
function lotRoom(ctx, q, skip) {
  let m = Infinity; const i = Math.floor(q.x / 64), j = Math.floor(q.z / 64);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of ctx.grid.get((i + a) * 4096 + j + b) || []) if (l.type !== skip) m = Math.min(m, Math.hypot(l.x - q.x, l.z - q.z) - l.rad - .4);
  return m;
}
function keeperSpot(ctx, temple, at) {
  const room = (q) => lotRoom(ctx, q, 'townTemple');
  const C = [at(temple, -4.4, 9.8, 0), at(temple, 4.4, 9.8, 0), at(temple, -4.4, 12.2, 0), at(temple, 4.4, 12.2, 0)];
  return C.find((q) => room(q) >= 0) || C.reduce((b, q) => (room(q) > room(b) ? q : b), C[0]);
}
// ================================================================== the shop row (Roy, shops95)
// "Shops should have defined places so you don't have to search for them much, and it's clear where each shop is." Every town and
// village keeps its trades side by side in one row of booths (citykit makeShopBooth) on its square, on the side across the square from
// its waystone, fronts to the square, in the same order everywhere, left to right as you face them: weaponsmith, armourer, trader,
// alchemist, artificer (online), each that the town has. A walled town's row stands on the agora's line of market stalls, along the
// main road through it; a village's on the far edge of its square. Where that side is taken it tries the other side, then a step
// along or out (the row turns round the village square). The priest keeps the temple (walled towns) or the wayside shrine.
const ROW_ORDER = ['weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter'];
export const rowRoles = (S) => { const t = new Set([...tradesOf(S), 'alchemist', ...(isOnline() ? ['crafter'] : [])]); return ROW_ORDER.filter((r) => t.has(r)); };
// It is planned after the rest of the town, so every building, street, temple, terrace and citadel stands where it always did; the
// row takes the place of the square's loose market dressing it lands on (market stalls, awnings, heaps of goods, carts: ROW_MOVES),
// a stall left for each of the merchants (planFolk). On a walled town's agora that is the line of stalls on its side of the road.
const ROW_MOVES = new Set(['marketStall', 'awning', 'goods', 'cart']);
function planShopRow(ctx, S, ws, stalls) {
  const all = rowRoles(S), B = CK.BOOTH, gap = .15;
  if (!all.length) return;
  // the lots within reach of a booth at (x, z): null when one of them stays (a building, the well, a fountain, the waystone...)
  const hits = (x, z) => {
    const out = [], i = Math.floor(x / 64), j = Math.floor(z / 64);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of ctx.grid.get((i + a) * 4096 + j + b) || []) {
      if (Math.hypot(l.x - x, l.z - z) >= l.rad + B.rad + gap) continue;
      if (!ROW_MOVES.has(l.type) || !S.lots.includes(l)) return null; out.push(l);
    }
    return out;
  };
  const free = (x, z, moved) => {
    if (ctx.claimed(x, z, B.rad + 1.5) || T.roadAt(x, z) < B.rad + 1.2 || !T.inWorld(x, z) || dryAt(x, z) == null) return false;
    const h = hits(x, z); if (!h) return false; for (const l of h) moved.add(l); return true;
  };
  const wide = [], cands = []; // each: the row's middle (ox, oz), left to right as she faces it (rx, rz), the way the fronts face (fx, fz), how far along it may reach
  if (S.ago) {
    const A = S.ago, cu = Math.cos(A.a), su = Math.sin(A.a), rv = Math.max(6.2, A.hv * .45), [, wv] = A.loc(ws.x, ws.z), s0 = wv >= 0 ? -1 : 1;
    for (const sv of [s0, -s0]) for (const v of [rv, rv + 1.6, rv - .8, Math.max(rv + 2.4, A.hv - 2.4)]) for (const du of [0, 2.5, -2.5, 5, -5]) {
      const [ox, oz] = A.at(du, sv * v), fx = sv * su, fz = -sv * cu; // (the v axis is (-su, cu): the fronts look back across the aisle)
      cands.push({ ox, oz, rx: fz, rz: -fx, fx, fz, ok: (o) => Math.abs(du - sv * o) <= A.hu - .5 }); // (left to right as she faces them: (fz, -fx), u = du - sv * o)
      wide.push({ ox, oz, rx: fz, rz: -fx, fx, fz, ok: (o) => Math.abs(du - sv * o) <= A.hu + 7 }); // (last: a small agora cut by a street, Delphi online with five trades: on past its end)
    }
  } else {
    let fx = S.cx - ws.x, fz = S.cz - ws.z; const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L; // (from the waystone across the square)
    for (const d of [S.plazaR - 2.5, S.plazaR - 1, S.plazaR + 1.5]) for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const c = Math.cos(a), s = Math.sin(a), gx = fx * c - fz * s, gz = fx * s + fz * c; // the row's direction out from the middle
      cands.push({ ox: S.cx + gx * d, oz: S.cz + gz * d, rx: -gz, rz: gx, fx: -gx, fz: -gz, ok: (o) => Math.abs(o) <= S.plazaR + 4 }); // (left to right seen from the middle: (-gz, gx))
    }
  }
  // the whole row on its line, 5 m booth to booth; where a street crosses that line (Sparta, Larisa, Delphi), a gap of one to three
  // booths' width is left for it and the row goes on beyond it, in the same order
  // BETA ONLINE: where a cramped square has no room for the artificer's fifth booth too (Elaia, Delphi, Mytilene), she keeps her old place
  // by the forge and the other four keep the row
  let pick = null, roles = all, n = all.length; const keepSt = Math.min(stalls.length, S.big === 3 ? 2 : 1); // (as many stalls as the town has merchants: planFolk)
  const tries = all.includes('crafter') ? [all, all.filter((r) => r !== 'crafter')] : [all];
  for (const rs of tries) for (const list of [cands, wide]) for (const q of list) for (let m = rs.length; m <= rs.length + 3 && !pick; m++) { // (its own side first, gaps and all)
    roles = rs; n = rs.length;
    const pts = [], moved = new Set();
    for (let j = 0; j < m && pts.length < n; j++) { const o = (j - (m - 1) / 2) * B.step, x = q.ox + q.rx * o, z = q.oz + q.rz * o; if (q.ok(o) && free(x, z, moved)) pts.push([x, z]); else if (m === n) break; }
    const left = stalls.filter((l) => !moved.has(l)).length;
    if (pts.length === n && left >= keepSt) { pick = { pts, fx: q.fx, fz: q.fz, moved }; break; }
  }
  if (!pick) return;
  // the market dressing where the booths go makes way (planned only: nothing of it was built)
  for (const l of pick.moved) {
    S.lots.splice(S.lots.indexOf(l), 1); const k = ctx.cell(l.x, l.z), a = ctx.grid.get(k); a?.splice(a.indexOf(l), 1);
    const si = stalls.indexOf(l); if (si >= 0) stalls.splice(si, 1);
  }
  const ry = Math.atan2(pick.fx, pick.fz);
  S.shopRow = {};
  roles.forEach((role, i) => {
    const [x, z] = pick.pts[i], lot = addLot(ctx, S, { type: 'shopBooth', args: [role], x, z, ry, rad: B.rad, noPad: true });
    const [dx, dz] = turn(B.keeper[0], B.keeper[1], ry);
    S.shopRow[role] = { x: lot.x + dx, z: lot.z + dz, ry, row: true, i };
  });
}

// ================================================================== walled towns
// Cities, towns and V's home port get a curtain wall with towers and a gatehouse on every road, ring streets and
// lanes paved in stone and lined with town houses, a citadel (Athens has its acropolis instead) and, in Athens and
// Elaia, a canal with stone quays and bridges. Everything is planned on the town's own seed.
export const wallRadius = (S) => S.p.r * (S.big === 3 ? .95 : S.home ? .9 : .92);
const segX = (ax, az, bx, bz, cx, cz, dx, dz) => {
  // intersection of segments AB and CD: [t along AB, u along CD] or null
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sz - (cz - az) * sx) / den, u = ((cx - ax) * rz - (cz - az) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
};
const ryAlong = (ux, uz) => Math.atan2(ux, uz); // a prop's local +z along (ux, uz)
function planCity(ctx, S) {
  const g = ctx.g, p = S.p, R = PR.rng(hashStr(p.id) + 77), cx = S.cx, cz = S.cz, tint = tintOf(S);
  const Rw = S.Rw = wallShape(S), seed = 1 + hashStr(p.id) % 3, rwA = S.rwA, rwAt = S.rwAt, Rmax = S.p.r * (S.plan.size ?? .92);
  const keep = []; // keep-out circles for walls and streets: acropolis, citadel, theatre
  if (S.temple) keep.push({ x: S.temple.x, z: S.temple.z, r: 10.5 }); // (Roy, city53: Pella's and Delphi's citadel was built over the temple, its door inside the keep)
  const kept = (x, z, r) => keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + r);
  S.keep = keep;
  g.world.chunks.reserve(cx, cz, Rmax + 3);
  // --- gates: where the roads leave town
  const gates = [], toGate = [];
  for (const road of T.roads) {
    const P = road.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const d0 = Math.hypot(P[i][0] - cx, P[i][1] - cz), d1 = Math.hypot(P[i + 1][0] - cx, P[i + 1][1] - cz);
      const f0 = d0 - rwAt(P[i][0], P[i][1]), f1 = d1 - rwAt(P[i + 1][0], P[i + 1][1]);
      if (f0 * f1 > 0) continue;
      const t = f0 / (f0 - f1), x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      const near = gates.find((q) => Math.hypot(q.x - x, q.z - z) < 30);
      if (near) { if (Math.hypot(near.x - x, near.z - z) > 8) toGate.push({ road, x, z }); continue; } // (stuck96: shares that gate, endWays)
      if (ctx.claimed(x, z, 6) || dryAt(x, z) == null) continue;
      let ux = P[i + 1][0] - P[i][0], uz = P[i + 1][1] - P[i][1]; if (d1 < d0) { ux = -ux; uz = -uz; }
      const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L;
      // the gate's local x runs across the road; walls join its ends 8 m either side
      gates.push({ x, z, ux, uz, ang: Math.atan2(z - cz, x - cx), ends: [[x - uz * 8, z + ux * 8], [x + uz * 8, z - ux * 8]] });
    }
  }
  S.gates = gates; // round 33 (NPC): the watch keeps them (npcs.js guard)
  // --- a sea gate towards the harbour, where no road gate already looks to the sea. Elaia too (Roy 28.10: its only way
  // towards the harbour looked to be the canal's water gate, and that went into the canal; both its gates face inland)
  if (S.plan.harbour >= 2 && p.seaDir != null) {
    const sx = Math.sin(p.seaDir), sz = Math.cos(p.seaDir), a = Math.atan2(sz, sx), r = rwA(a), x = cx + sx * r, z = cz + sz * r;
    if (!gates.some((q) => Math.hypot(q.x - x, q.z - z) < 40) && dryAt(x, z) != null && !ctx.claimed(x, z, 8)) {
      gates.push({ x, z, ux: sx, uz: sz, ang: a, sea: true, ends: [[x - sz * 8, z + sx * 8], [x + sz * 8, z - sx * 8]] });
      S.seaGate = gates[gates.length - 1];
    }
  }
  // --- the canal (Athens, Elaia and the towns whose plan has one): planned before the walls, which arch over it with a water gate
  let canal = null;
  if (S.plan.canal || S.home) canal = planCanal(ctx, S, R, kept);
  // --- the high ground (an acropolis rock, a citadel on a rock), then the theatre, stoas and a temple on a podium
  planHigh(ctx, S, gates, canal, keep, seed, tint);
  planCivic(ctx, S, gates, canal, keep, tint);
  // --- the citadel: on the highest free ground between the streets and the wall (towns; Athens has its acropolis)
  if (!S.home && !S.citadel && !S.acropolis) {
    let best = null, bh = -Infinity;
    for (let k = 0; k < 70; k++) {
      const a = R() * TAU, d = Rw * .5 + R() * (Rw * .5 - 22), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (gates.some((q) => Math.hypot(q.x - x, q.z - z) < 34) || T.roadAt(x, z) < 22 || ctx.claimed(x, z, 20) || !groundOK(x, z, 12, 6) || kept(x, z, 17)) continue; // (kept: not on a terrace, the theatre or the podium temple)
      if (canal && canalDist(canal, x, z) < 26) continue;
      const h = T.heightAt(x, z) + R() * 2; if (h > bh) { bh = h; best = [x, z]; }
    }
    if (best) {
      const [x, z] = best, h = T.heightAt(x, z) + .3;
      T.addFlat(x, z, 16, 10, h);
      S.citadel = addLot(ctx, S, { type: 'citadel', args: [seed, tint], x, z, ry: squareTo(S, faceTo(x, z, cx, cz)), rad: 18, noPad: true, cost: COST.citadel, lampR: 18 });
      keep.push({ x, z, r: 21 });
      T.addPave({ x: x + Math.sin(S.citadel.ry) * 16, z: z + Math.cos(S.citadel.ry) * 16, r: 5 });
    }
  }
  // --- Roy 11.11: a grand terrace in every city (after the citadel, so nothing planned before it moves)
  layTerraces(S, planGrandTerrace(ctx, S, gates, canal, keep));
  // --- the wall ring: towers between the gates, a straight curtain wall between towers
  const fixed = gates.map((q) => ({ ang: q.ang, gate: q })).sort((a, b) => a.ang - b.ang);
  const ring = []; // [x, z, tower?] corner points in order
  const onRing = (a) => [cx + Math.cos(a) * rwA(a), cz + Math.sin(a) * rwA(a)];
  if (!fixed.length) { const n = Math.max(8, Math.round(TAU * Rw / 24)); for (let i = 0; i < n; i++) ring.push([...onRing(i / n * TAU), true]); }
  for (let i = 0; i < fixed.length; i++) {
    const A = fixed[i], B = fixed[(i + 1) % fixed.length];
    // gate ends: which end of A faces B (the one at the larger angle)
    const endOf = (q, after) => { const [e0, e1] = q.gate.ends, a0 = Math.atan2(e0[1] - cz, e0[0] - cx), a1 = Math.atan2(e1[1] - cz, e1[0] - cx); return wrapA(a1 - a0) > 0 === after ? e1 : e0; };
    const s0 = endOf(A, true), s1 = endOf(B, false);
    const a0 = Math.atan2(s0[1] - cz, s0[0] - cx); let a1 = Math.atan2(s1[1] - cz, s1[0] - cx);
    while (a1 <= a0) a1 += TAU; if (fixed.length === 1) a1 = a0 + TAU - 16 / Rw;
    const n = Math.max(1, Math.round((a1 - a0) * Rw / 24));
    ring.push([s0[0], s0[1], false, 'gs']);
    for (let k = 1; k < n; k++) ring.push([...onRing(a0 + (a1 - a0) * k / n), true]);
    ring.push([s1[0], s1[1], false, 'ge']);
  }
  const wallOK = (x, z) => { const h = dryAt(x, z); return h != null && h > 1.2 && !ctx.claimed(x, z, 3) && !kept(x, z, 3) && (!canal || canalDist(canal, x, z) > canal.w / 2 + 2); };
  const towerAt = new Set();
  const addWall = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az); if (len < 2.5) return;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, ox = mx - cx, oz = mz - cz, ol = Math.hypot(ox, oz) || 1;
    let y = Infinity; for (let k = 0; k <= 6; k++) y = Math.min(y, T.heightAt(ax + (bx - ax) * k / 6, az + (bz - az) * k / 6));
    addLot(ctx, S, { type: 'cityWall', args: [Math.round(len * 2) / 2, seed, 4], x: mx, z: mz, y, ry: Math.atan2(ox / ol, oz / ol), rad: 2, noPad: true, noReserve: true, cost: COST.cityWall });
    for (let d = 2; d < len - 1; d += 4) ctx.addLot({ x: ax + (bx - ax) * d / len, z: az + (bz - az) * d / len, rad: 2.4, type: 'wall-block' });
    for (let d = 0; d < len; d += 6) g.world.chunks.reserve(ax + (bx - ax) * d / len, az + (bz - az) * d / len, 4);
    return S.lots[S.lots.length - 1];
  };
  S.ringRuns = []; // (gates80: the stretches of the ring, walled or open, for planExits)
  for (let i = 0; i < ring.length; i++) {
    const A = ring[i], B = ring[(i + 1) % ring.length];
    if (A[3] === 'gs' && B[3] === 'ge' && ring.length > 2 && i === ring.length - 1 && fixed.length === 1) continue;
    if (A[3] === 'ge' && B[3] === 'gs') continue; // across a gatehouse
    let ok = true; for (let k = 0; k <= 5 && ok; k++) ok = wallOK(A[0] + (B[0] - A[0]) * k / 5, A[1] + (B[1] - A[1]) * k / 5);
    // a canal under this stretch: a water gate over it, wall either side
    const cr = canal && canalCross(canal, A[0], A[1], B[0], B[1]);
    if (cr) {
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, X = [A[0] + (B[0] - A[0]) * cr, A[1] + (B[1] - A[1]) * cr];
      const y = Math.min(T.heightAt(X[0] - ux * 7, X[1] - uz * 7), T.heightAt(X[0] + ux * 7, X[1] + uz * 7));
      // stuck87 (Roy 11.11: "the openings (gates) that face a river ... maybe with some bridge, but currently it's blocked"): the water
      // gate is bridged, its passage paved over the canal and a stone landing across the canal before each face (props.js gateLandings),
      // walked as one deck level with the passage; the canal runs on beneath
      const wry = ryAlong(uz, -ux) + (((X[0] - cx) * uz - (X[1] - cz) * ux) < 0 ? Math.PI : 0);
      addLot(ctx, S, { type: 'cityGate', args: [seed, tint, 2], x: X[0], z: X[1], y, ry: wry, rad: 3, noPad: true, noReserve: true, cost: COST.cityGate, lampR: 14 });
      const wd = T.addDeck({ x: X[0], z: X[1], hw: PR.GATE_LANDING.w / 2, hd: 3.4 + PR.GATE_LANDING.len, rot: -wry, y: () => (wd.off ? null : y + .04) });
      (S.waterGates ||= []).push({ lot: S.lots[S.lots.length - 1], deck: wd });
      if (L * cr > 10) addWall(A[0], A[1], X[0] - ux * 8, X[1] - uz * 8);
      if (L * (1 - cr) > 10) addWall(X[0] + ux * 8, X[1] + uz * 8, B[0], B[1]);
      towerAt.add(i); towerAt.add((i + 1) % ring.length);
      continue;
    }
    if (!ok) { S.ringRuns.push({ A, B, open: true }); continue; }
    if (S.plan.sparse && i % 3 === 1 && A[2] && B[2]) { S.ringRuns.push({ A, B, open: true }); continue; } // an old, open wall: a stretch fallen here and there
    S.ringRuns.push({ A, B, lot: addWall(A[0], A[1], B[0], B[1]) });
    towerAt.add(i); towerAt.add((i + 1) % ring.length);
  }
  ring.forEach((q, i) => {
    if (!q[2] || !towerAt.has(i) || !wallOK(q[0], q[1])) return;
    addLot(ctx, S, { type: 'wallTower', args: [seed, i % 3 === 0 ? 1 : 0, tint], x: q[0], z: q[1], y: T.heightAt(q[0], q[1]), ry: faceTo(cx, cz, q[0], q[1]), rad: 3.4, noPad: true, noReserve: true, cost: COST.wallTower });
  });
  for (const q of gates) {
    const y = T.heightAt(q.x, q.z);
    addLot(ctx, S, { type: 'cityGate', args: [seed, tint], x: q.x, z: q.z, y, ry: ryAlong(q.ux, q.uz), rad: 3, noPad: true, noReserve: true, cost: COST.cityGate, lampR: 15 });
    for (const sx of [-1, 1]) ctx.addLot({ x: q.x - q.uz * 6 * sx, z: q.z + q.ux * 6 * sx, rad: 3.4, type: 'wall-block' });
    // banners just inside the gate, either side of the road
    for (const sx of [-1, 1]) { const bx = q.x - q.ux * 9 - q.uz * 4.6 * sx, bz = q.z - q.uz * 9 + q.ux * 4.6 * sx; if (fits(ctx, bx, bz, .5, { road: 1.6, noGround: true, gap: .5 })) addLot(ctx, S, { type: 'banner', args: [tint, seed], x: bx, z: bz, ry: ryAlong(-q.ux, -q.uz), rad: .5, noPad: true }); }
  }
  // --- streets: rings round the square and lanes out to the wall, all paved; the square too
  if (S.ago) T.addPave({ x: cx, z: cz, hw: S.ago.hu + 1, hd: S.ago.hv + 1, rot: S.ago.a }); else T.addPave({ x: cx, z: cz, r: S.plazaR + 1.5 });
  // no lawn inside the walls: trodden earth and courtyard flags everywhere the paving and the houses leave (chunks.js)
  T.addTownGround({ x: cx, z: cz, R: Rmax + 4, r: (a) => rwA(a) - 2, wall: { ...S.rwK, inset: 2 }, soft: 3 });
  const inAgo = (x, z, m = 0) => { if (!S.ago) return Math.hypot(x - cx, z - cz) < S.plazaR + m; const [u, v] = S.ago.loc(x, z); return Math.abs(u) < S.ago.hu + m && Math.abs(v) < S.ago.hv + m; };
  const streets = [];
  const roadAngs = gates.map((q) => Math.atan2(q.z - cz, q.x - cx)).sort((a, b) => a - b);
  const kA = (a) => rwA(a) / Rw, kind = S.plan.streets, wob = kind === 'organic' ? (a, r) => 1 + .07 * Math.sin(3 * a + r * .05 + (S.plan.ph || 0)) + .04 * Math.sin(5 * a - r * .03) : () => 1;
  if (kind === 'grid') {
    // a Hippodamian grid on the line of the main road, every third street a wide one, cut round the agora
    const q0 = gates[0], th = S.ago ? S.ago.a : q0 ? Math.atan2(q0.uz, q0.ux) : (S.plan.ph || 0), ux = Math.cos(th), uz = Math.sin(th), sp = Math.max(21, Math.min(S.plan.grid || 21, 22)), K = Math.ceil(Rmax / sp); // two rows of houses back to back per block
    for (const [ax, az] of [[ux, uz], [-uz, ux]]) for (let k = -K; k <= K; k++) {
      const ox = cx - az * k * sp, oz = cz + ax * k * sp; let run = [];
      const flush = () => { if (run.length > 1) streets.push({ pts: run, w: k % 3 === 0 ? 6 : 4.4, grid: Math.abs(k) }); run = []; };
      for (let d = -Rmax; d <= Rmax; d += 8) {
        const x = ox + ax * d, z = oz + az * d, rr = Math.hypot(x - cx, z - cz);
        if (rr < rwAt(x, z) - 7 && !inAgo(x, z, 1)) run.push([x, z]); else flush();
      }
      flush();
    }
  } else {
    const rings = []; for (let r = S.plazaR + 15; r <= Rw - 11; r += kind === 'organic' ? 21 : 24) rings.push(r);
    for (const r of rings) {
      const n = Math.max(12, Math.round(TAU * r / 8)), pts = [];
      for (let i = 0; i <= n; i++) { const a = i / n * TAU, rr = r * kA(a) * wob(a, r); pts.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); }
      streets.push({ pts, w: 5, ring: r });
    }
    const lanes = [];
    if (roadAngs.length) for (let i = 0; i < roadAngs.length; i++) {
      const a0 = roadAngs[i]; let a1 = roadAngs[(i + 1) % roadAngs.length]; while (a1 <= a0) a1 += TAU;
      const k = Math.floor((a1 - a0) / 1.0); for (let j = 1; j <= k; j++) lanes.push(a0 + (a1 - a0) * j / (k + 1));
    } else for (let j = 0; j < 5; j++) lanes.push(j / 5 * TAU + .3);
    for (const a of lanes) {
      const pts = []; for (let d = S.plazaR + 1; d <= rwA(a) - 5; d += 8) { const b = kind === 'organic' ? a + .22 * Math.sin(d / 17 + a * 3) : a; pts.push([cx + Math.cos(b) * d, cz + Math.sin(b) * d]); }
      streets.push({ pts, w: 4.4, lane: true });
    }
  }
  // the lane along the inside of the wall
  { const n = Math.round(TAU * (Rw - 6.5) / 8), pts = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = rwA(a) - 6.5; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } streets.push({ pts, w: 4, wallLane: true }); }
  // the way down to the harbour through the sea gate
  // (Elaia: only from the ring street inside the wall, so it keeps clear of V's house and its lane, story.js layout)
  if (S.seaGate) { const q = S.seaGate, pts = []; for (let d = S.home ? rwA(q.ang) - 26 : S.plazaR; d <= Math.hypot(q.x - cx, q.z - cz) + 14; d += 8) pts.push([cx + q.ux * d, cz + q.uz * d]); streets.push({ pts, w: 5.5, road: true, sea: true }); }
  // the main roads through town
  for (const road of T.roads) {
    const P = road.pts; let run = null;
    for (let i = 0; i < P.length; i++) {
      const inside = Math.hypot(P[i][0] - cx, P[i][1] - cz) < rwAt(P[i][0], P[i][1]) + 6;
      if (inside) { (run ||= []).push(P[i]); } else if (run) { if (run.length > 1) streets.push({ pts: run, w: 6.5, road: true, src: road }); run = null; }
    }
    if (run && run.length > 1) streets.push({ pts: run, w: 6.5, road: true, src: road });
  }
  const segOK = (x, z, w) => dryAt(x, z) != null && !ctx.claimed(x, z, 1) && !kept(x, z, w / 2) && !ctx.hitsLot(x, z, w / 2 - .5, 0);
  for (const st of streets) {
    st.segs = []; st.ok = [];
    for (let i = 0; i < st.pts.length - 1; i++) {
      const [ax, az] = st.pts[i], [bx, bz] = st.pts[i + 1];
      const ok = st.road || (segOK(ax, az, st.w) && segOK(bx, bz, st.w) && segOK((ax + bx) / 2, (az + bz) / 2, st.w));
      st.ok.push(ok);
      if (!ok) continue;
      T.addPave({ ax, az, bx, bz, w: st.w });
      st.segs.push([ax, az, bx, bz]);
    }
  }
  if (canal) canal.paveSegs.forEach((q) => T.addPave(q));
  // the canal's bridges before the houses (Roy 28.10: streets ran to the canal's edge and stopped, a house could stand
  // where the street went on), so the rows keep off the bridges and the paving that leads onto them
  if (canal) planCanalWorks(ctx, S, canal, streets, R);
  // --- houses: rows of attached town houses (insulae, citykit.js) with their fronts on the paving, the inner rings first,
  // then the roads, the grid and the lanes; then the blocks between the streets packed with more rows, back to back.
  // A detailed town house (props.js) takes a single plot now and then. The rows are cheap, so the cap is by area.
  const cap = S.home ? 170 : Math.round(Math.max(90, Math.min(420, Rw * Rw * .042)));
  let nh = 0;
  const IW = CK.INSULA_W, ID = 7.0, sqR = S.ago ? Math.hypot(S.ago.hu, S.ago.hv) : S.plazaR;
  const kinds = (d) => { const r = R(); return d < S.plazaR + 26 && r < .35 ? 3 : r < .3 ? 0 : r < .52 ? 1 : r < .7 ? 2 : r < .85 ? 4 : 0; };
  const order = [...streets.filter((q) => q.ring).sort((a, b) => a.ring - b.ring), ...streets.filter((q) => q.road), ...streets.filter((q) => q.grid != null).sort((a, b) => a.grid - b.grid), ...streets.filter((q) => q.lane), ...streets.filter((q) => q.wallLane)];
  // a few small squares among the houses: a fountain, a wayside shrine or a plane tree, with planters round it
  for (let k = 0, t = 0, sqs = []; sqs.length < (S.big === 3 ? 5 : Rw > 80 ? 3 : 1) && t < 80; t++) {
    const st = order[Math.floor(R() * order.length)]; if (!st || !st.segs.length) continue;
    const [ax, az, bx, bz] = st.segs[Math.floor(R() * st.segs.length)], x = (ax + bx) / 2, z = (az + bz) / 2, rr = Math.hypot(x - cx, z - cz);
    if (rr < sqR + 16 || rr > rwAt(x, z) - 16 || sqs.some((q) => Math.hypot(q[0] - x, q[1] - z) < 42) || kept(x, z, 8) || ctx.claimed(x, z, 8) || ctx.hitsLot(x, z, 6.5, 0) || T.roadAt(x, z) < 9 || !groundOK(x, z, 6, 1.8)) continue;
    sqs.push([x, z]); T.addPave({ x, z, r: 7 });
    const kind = k++ % 3;
    if (kind === 0) addLot(ctx, S, { type: 'fountain', args: [seed], x, z, ry: R() * TAU, rad: 2.8, noPad: true });
    else if (kind === 1) addLot(ctx, S, { type: 'shrine', args: [1 + Math.floor(R() * 3)], x, z, ry: R() * TAU, rad: 2, noPad: true });
    else { S.trees.push({ k: 'oak', x, z, s: 1.25 }); ctx.addLot({ x, z, rad: 1.6, type: 'tree' }); }
    for (let i = 0; i < 3; i++) { const a = R() * TAU, px = x + Math.cos(a) * 5.2, pz = z + Math.sin(a) * 5.2; if (fits(ctx, px, pz, .8, { noGround: true, road: 2, gap: .4 })) addLot(ctx, S, { type: 'planter', args: [1 + Math.floor(R() * 6)], x: px, z: pz, ry: R() * TAU, rad: .8, noPad: true }); }
    S.crowd.idle.push({ x: x + 3.4, z, ry: -HP }, { x: x - 3, z: z + 1, ry: HP });
  }
  // one house plot: centre (x, z), the row along (ux, uz), the front toward (fx, fz); off the paving, inside the walls,
  // clear of everything placed and on gentle ground
  const SMP = [[0, 0], [-2.2, -3.3], [2.2, -3.3], [-2.2, 3.3], [2.2, 3.3], [0, 3.4], [0, -3.4]];
  const plotOK = (x, z, ux, uz, fx, fz) => {
    for (const [a, b] of SMP) {
      const px = x + ux * a + fx * b, pz = z + uz * a + fz * b;
      if (Math.hypot(px - cx, pz - cz) > rwAt(px, pz) - 6.8 || T.paveAt(px, pz) > -.15 || kept(px, pz, .5) || ctx.claimed(px, pz, 1) || ctx.hitsLot(px, pz, .6, .05) || T.roadAt(px, pz) < 3.4) return false;
    }
    return groundOK(x, z, 3.4, 1.6);
  };
  // a row of up to kmax plots from the first plot's centre on along (ux, uz): returns how many houses it holds
  const placeRow = (x0, z0, ux, uz, fx, fz, kmax) => {
    let k = 0; while (k < kmax && nh + k < cap && plotOK(x0 + ux * IW * k, z0 + uz * IW * k, ux, uz, fx, fz)) k++;
    if (!k) return 0;
    const mx = x0 + ux * IW * (k - 1) / 2, mz = z0 + uz * IW * (k - 1) / 2, ry = Math.atan2(fx, fz), y = T.heightAt(mx, mz), rr = Math.hypot(mx - cx, mz - cz);
    for (let j = 0; j < k; j++) {
      const hx = x0 + ux * IW * j, hz = z0 + uz * IW * j;
      T.addFlat(hx, hz, 3.4, 3, y);
      for (const sb of [1, -1]) ctx.addLot({ x: hx + fx * 1.5 * sb, z: hz + fz * 1.5 * sb, rad: 2.5, type: 'insula-block' });
      S.spots.doors.push({ x: hx + fx * (ID / 2 + 1.1), z: hz + fz * (ID / 2 + 1.1), ry: ry + Math.PI });
    }
    if (k === 1 && R() < .4) S.lots.push({ type: 'townhouse', args: [kinds(rr), 1 + Math.floor(R() * 9), tint], x: mx, z: mz, y, ry, rad: 3.6, cost: COST.townhouse });
    else S.lots.push({ type: 'insula', args: [k, 1 + Math.floor(R() * 6), ID], x: mx, z: mz, y, ry, rad: ID / 2, cost: CK.KIT_COST.insula * (.5 + k * .25) });
    ctx.g.world.chunks.reserve(mx, mz, k * IW / 2 + 1);
    nh += k; return k;
  };
  // the street fronts, both sides of every street, a lane between rows now and then
  for (const st of order) for (const side of [1, -1]) {
    if (nh >= cap) break;
    const P = st.pts, off = st.w / 2 + .2 + ID / 2;
    for (let i = 0, acc = 0, next = .5 + R() * 2; i < P.length - 1;) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az) || 1;
      if (next >= acc + L) { acc += L; i++; continue; }
      if (!st.ok[i]) { next = acc + L + .5; continue; }
      const ux = (bx - ax) / L, uz = (bz - az) / L, d = next - acc, nx = -uz * side, nz = ux * side;
      const x0 = ax + ux * (d + IW / 2) + nx * off, z0 = az + uz * (d + IW / 2) + nz * off;
      const k = placeRow(x0, z0, ux, uz, -nx, -nz, 2 + Math.floor(R() * 3));
      next += k ? k * IW + (R() < .2 ? 1.8 : .15) : 2.4;
    }
  }
  // the blocks between the streets: rows back to back, nearest the paving first, each facing its nearest street
  const H0 = nh, cand = [];
  for (let gx = cx - Rmax; gx < cx + Rmax; gx += 2.8) for (let gz = cz - Rmax; gz < cz + Rmax; gz += 2.8) {
    const rr = Math.hypot(gx - cx, gz - cz); if (rr > rwAt(gx, gz) - 9 || inAgo(gx, gz, 3)) continue; // houses front the agora too
    const pd = T.paveAt(gx, gz); if (pd > -3.6) continue; // (-99: no paving anywhere near; those go last)
    cand.push([gx, gz, pd]);
  }
  cand.sort((a, b) => b[2] - a[2]);
  for (const [x, z] of cand) {
    if (nh >= cap) break;
    if (ctx.hitsLot(x, z, 2.4, 0)) continue;
    const e = 2.5, gxp = T.paveAt(x + e, z) - T.paveAt(x - e, z), gzp = T.paveAt(x, z + e) - T.paveAt(x, z - e), gl = Math.hypot(gxp, gzp);
    let fx, fz; if (gl > .05) { fx = gxp / gl; fz = gzp / gl; } else { const d = Math.hypot(cx - x, cz - z) || 1; fx = (cx - x) / d; fz = (cz - z) / d; }
    placeRow(x, z, -fz, fx, fx, fz, 3) || placeRow(x, z, fz, -fx, fx, fz, 2) || placeRow(x, z, fz, -fx, -fx, -fz, 2); // back to back, facing the courtyard
  }
  S.houseFill = nh - H0;
  // --- what is left between the houses: yards of trodden earth with a tree, a planter or a kitchen garden in them
  for (let gx = cx - Rmax, nG = 0; gx < cx + Rmax; gx += 5) for (let gz = cz - Rmax; gz < cz + Rmax; gz += 5) {
    const x = Math.round((gx + (R() - .5) * 2) / 2) * 2, z = Math.round((gz + (R() - .5) * 2) / 2) * 2, rr = Math.hypot(x - cx, z - cz);
    if (rr > rwAt(x, z) - 8 || inAgo(x, z, 3) || T.paveAt(x, z) > -1.4 || kept(x, z, 2) || ctx.claimed(x, z, 2) || ctx.hitsLot(x, z, 1.3, .3) || T.roadAt(x, z) < 4 || dryAt(x, z) == null) continue;
    const r = R();
    if (r < .3 && nG < (S.big === 3 ? 12 : 6) && !ctx.hitsLot(x, z, 4.6, .1) && T.paveAt(x, z) < -4.5 && groundOK(x, z, 4, 1.2)) {
      T.addField({ x, z, hw: 3, hd: 4, rot: 0, kind: 'garden', row: 2 }); ctx.addLot({ x, z, rad: 4.2, type: 'garden' }); nG++;
      for (const [u, v] of [[-3.6, -4.4], [3.6, 4.4]]) S.trees.push({ k: R() < .5 ? 'fruit' : 'bush', x: x + u, z: z + v, s: .7, noCol: true });
    } else if (r < .62) { S.trees.push({ k: R() < .45 ? 'olive' : R() < .6 ? 'cypress' : 'fruit', x, z, s: .8 + R() * .3 }); ctx.addLot({ x, z, rad: 1.4, type: 'tree' }); }
    else if (r < .8) addLot(ctx, S, { type: 'planter', args: [1 + Math.floor(R() * 6)], x, z, ry: R() * TAU, rad: .8, noPad: true });
  }
  // --- lamps on the rings, a fountain on the square, banners round it
  for (const st of streets) if (st.ring || st.wallLane || st.grid != null) st.segs.forEach((q, i) => {
    if (i % (st.wallLane ? 6 : st.grid != null ? 5 : 4)) return;
    const [ax, az, bx, bz] = q, L = Math.hypot(bx - ax, bz - az), x = ax - (bz - az) / L * (st.w / 2 - .8), z = az + (bx - ax) / L * (st.w / 2 - .8); // on the kerb, the house fronts follow it
    if (fits(ctx, x, z, .3, { road: 1.5, noGround: true, gap: .1 })) addLot(ctx, S, { type: 'lampPost', args: [S.big === 3 ? 1 : 0], x, z, ry: R() * TAU, rad: .7, noPad: true, lampR: 14 });
  });
  if (!S.fountain) put(ctx, S, 'fountain', [seed], 2.8, 4.5, S.plazaR - 3.5, { noPad: true, noGround: true, road: 2.6, gap: 1 });
  for (let i = 0; i < 4; i++) put(ctx, S, 'banner', [tint, seed], .5, S.plazaR + .3, S.plazaR + 1.6, { noPad: true, noGround: true, road: 2, gap: 2, away: true });
  S.streets = streets;
  endWays(S, streets, toGate);
  // --- an avenue: the main road from its gate to the agora lined with cypresses and herms
  if (S.plan.avenue) {
    const RA = PR.rng(hashStr(p.id) + 61);
    for (const st of streets) if (st.road && !st.sea) st.segs.forEach((q, i) => {
      const [ax, az, bx, bz] = q, L = Math.hypot(bx - ax, bz - az); if (L < 2) return;
      for (const side of [1, -1]) for (let d = 1; d < L; d += 7) {
        const x = ax + (bx - ax) * d / L - (bz - az) / L * (st.w / 2 + 1.6) * side, z = az + (bz - az) * d / L + (bx - ax) / L * (st.w / 2 + 1.6) * side;
        if (Math.hypot(x - cx, z - cz) < S.plazaR + 3 || !fits(ctx, x, z, .9, { road: 1.2, noGround: true, gap: .3 })) continue;
        const ry = Math.atan2((bz - az) * side, -(bx - ax) * side), k = (i + Math.round(d / 7)) % 6;
        if (k === 0 && PR.PROPS.statueBase && fits(ctx, x, z, 1.3, { road: 1.2, noGround: true, gap: .3 })) addLot(ctx, S, { type: 'statueBase', args: [Math.floor(RA() * 4), 1 + Math.floor(RA() * 9)], x, z, ry, rad: 1.2, noPad: true });
        else if (k === 3) addLot(ctx, S, { type: 'herm', args: [1 + Math.floor(RA() * 9)], x, z, ry, rad: .7, noPad: true });
        else { S.trees.push({ k: 'cypress', x, z, s: .9 + RA() * .3 }); ctx.addLot({ x, z, rad: .8, type: 'tree' }); }
      }
    });
  }
}
// Roy 11.11 (stuck96: "every place in cities where she gets stuck"): two ways in town led into a wall. Korinthos' NW road
// crosses the wall 25 m from the gate it shares (gates within 30 m are one), so it ran on into the curtain wall and a tower;
// and the way down to the harbour (Knossos, Pella) started on the square and ran into the back wall of the agora's stoa.
// Only the ways as walked change (S.streets: the crowd's paths, tests/stuck87.mjs), after the town is planned, so no house,
// lot, tree or paving moves: a road that shares a gate ends on the lane along the wall (which leads to the gate), and the
// harbour way starts behind the stoa (its first stretch was paving under the stoa's floor).
function endWays(S, streets, toGate) {
  const cx = S.cx, cz = S.cz, cut = (st, n, p) => { st.pts.splice(n); st.ok.splice(n - 1); st.pts.push(p); st.ok.push(true); };
  for (const st of streets) {
    const road = st.src; delete st.src;
    if (!road || !toGate.some((o) => o.road === road)) continue;
    for (const end of [1, 0]) {
      if (!end) { st.pts.reverse(); st.ok.reverse(); }
      const e = st.pts.at(-1), lane = (x, z) => Math.hypot(x - cx, z - cz) - (S.rwAt(x, z) - 6.5);
      if (toGate.some((o) => o.road === road && Math.hypot(o.x - e[0], o.z - e[1]) < 16) && lane(e[0], e[1]) > 0) {
        let n = st.pts.length; while (n > 1 && lane(...st.pts[n - 1]) > 0) n--;
        if (n > 1 || lane(...st.pts[0]) <= 0) {
          const [ax, az] = st.pts[n - 1], [bx, bz] = st.pts[n]; let t = 0; for (let k = 1; k <= 40; k++) if (lane(ax + (bx - ax) * k / 40, az + (bz - az) * k / 40) <= 0) t = k / 40;
          cut(st, n, [ax + (bx - ax) * t, az + (bz - az) * t]);
        }
      }
      if (!end) { st.pts.reverse(); st.ok.reverse(); }
    }
  }
  const sea = streets.find((st) => st.sea), stoas = S.lots.filter((l) => l.type === 'stoa');
  if (sea && stoas.length) {
    const inStoa = (x, z) => stoas.some((l) => { const c = Math.cos(l.ry), sn = Math.sin(l.ry), dx = x - l.x, dz = z - l.z; return Math.abs(dx * c - dz * sn) < l.args[0] / 2 + .8 + sea.w / 2 && Math.abs(dx * sn + dz * c) < 4.8 + sea.w / 2; });
    const P = sea.pts; if (P.length > 1 && inStoa(...P[0])) {
      let i = 0; while (i < P.length - 1 && inStoa(...P[i + 1])) i++;
      if (i < P.length - 1) {
        const [ax, az] = P[i], [bx, bz] = P[i + 1]; let t = 1; for (let k = 40; k >= 0; k--) if (!inStoa(ax + (bx - ax) * k / 40, az + (bz - az) * k / 40)) t = k / 40;
        P.splice(0, i + 1, [ax + (bx - ax) * t, az + (bz - az) * t]); sea.ok.splice(0, i);
      }
    }
  }
}
// ================================================================== the high ground, civic buildings, harbours
// The acropolis rock (Athens) and the citadel rocks are scenery seen from the streets: the ground under them stays
// at the town's level and the rock stops her like a building, so nothing about walking changes. Their temples and
// keeps stand on the rock as lots of their own (y given), built with the rock as one feature seen from far off.
// Roy 10.11 (gates80): "in all the cities you can exit from every direction; add more exits so it's convenient". After the
// whole town is planned (so nothing in it moves), a side of the wall ring (N -z, E +x, S +z, W -x: a quarter round the
// square each) with no way out gets a gatehouse cut into one of its curtain-wall stretches: the stretch's wall is replaced
// by the same city gate as on the roads, with short walls from its ends to the stretch's towers. Athens (big 3) gets two on
// every side, and any town a gate where two ways out stand over 110 degrees apart. Only where the way through is clear:
// dry, gentle ground from the lane inside the wall to 26 m out, no house, tree, stall, canal, story site or harbour work in
// it; a side that faces the sea or a cliff keeps its wall. The new gates are kept out of the planning grid, the guards'
// list and the reservations of the rest of the world, so no later plan moves; only the wild scatter is kept off the way out.
const EXIT_SIDES = [['N', -HP], ['E', 0], ['S', HP], ['W', Math.PI]];
function planExits(ctx, S) {
  const cx = S.cx, cz = S.cz, seed = 1 + hashStr(S.p.id) % 3, tint = tintOf(S), runs = S.ringRuns || [];
  const angOf = (x, z) => Math.atan2(z - cz, x - cx);
  const exits = S.gates.map((q) => q.ang);
  for (const r of runs) if (r.open) { const mx = (r.A[0] + r.B[0]) / 2, mz = (r.A[1] + r.B[1]) / 2, a = angOf(mx, mz), d = S.rwA(a) + 10; if (dryAt(cx + Math.cos(a) * d, cz + Math.sin(a) * d) != null) exits.push(a); }
  const free = (x, z, r, own) => { // no planned lot (but the wall's own planning blocks) and no tree within r
    const i = Math.floor(x / 64), j = Math.floor(z / 64);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of ctx.grid.get((i + a) * 4096 + j + b) || []) if (l !== own && l.type !== 'wall-block' && Math.hypot(l.x - x, l.z - z) < l.rad + r) return false;
    return !S.trees.some((t) => Math.hypot(t.x - x, t.z - z) < r + 1.2);
  };
  // the best stretch for a gate looking toward angle a (within +-tol): its place, or null
  const find = (a0, tol) => {
    let best = null;
    for (const run of runs) {
      if (!run.lot || run.cut) continue;
      const [ax, az] = run.A, [bx, bz] = run.B, L = Math.hypot(bx - ax, bz - az); if (L < 18) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      for (const off of [0, -2, 2, -4, 4]) {
        if (Math.abs(off) > L / 2 - 9) continue;
        const x = (ax + bx) / 2 + ux * off, z = (az + bz) / 2 + uz * off, a = angOf(x, z), da = Math.abs(wrapA(a - a0)); if (da > tol) continue;
        let nx = -uz, nz = ux; if ((x - cx) * nx + (z - cz) * nz < 0) { nx = -nx; nz = -nz; }
        if (exits.some((e) => Math.abs(wrapA(e - a)) * S.rwA(a) < 30)) continue;
        const y = T.heightAt(x, z); let good = true, hp = null;
        for (let d = -10; d <= 26 && good; d++) for (const lat of d <= 16 ? [-2.4, 0, 2.4] : [0]) {
          const px = x + nx * d + ux * lat, pz = z + nz * d + uz * lat, h = dryAt(px, pz);
          if (h == null || !T.inWorld(px, pz) || ctx.claimed(px, pz, .5) || (S.canal && canalDist(S.canal, px, pz) < S.canal.w / 2 + 2)) { good = false; break; }
          if (Math.abs(d) > 3.4 && d <= 16 && !free(px, pz, .7, run.lot)) { good = false; break; }
          if (Math.abs(d) <= 3 && lat === 0 && (h < y - .4 || h > y + .6)) { good = false; break; }
          if (lat === 0) { if (hp != null && Math.abs(h - hp) > .8) { good = false; break; } hp = h; }
        }
        for (const d of [-3, 0, 3]) for (const lat of [-8, -4, 4, 8]) if (good) { const h = T.heightAt(x + nx * d + ux * lat, z + nz * d + uz * lat); if (h < y - 1.6 || h > y + 1.6) good = false; }
        if (good && (!best || da < best.da)) best = { run, x, z, y, a, da, nx, nz, ux, uz, L, off };
      }
    }
    return best;
  };
  const cut = (q) => {
    const { run, x, z, y, nx, nz, ux, uz } = q;
    run.cut = true; S.lots.splice(S.lots.indexOf(run.lot), 1);
    S.lots.push({ type: 'cityGate', args: [seed, tint], x, z, y, ry: Math.atan2(nx, nz), rad: 3, noPad: true, noReserve: true, cost: COST.cityGate, lampR: 15, exit: true });
    for (const [px, pz, qx, qz] of [[run.A[0], run.A[1], x - ux * 8, z - uz * 8], [x + ux * 8, z + uz * 8, run.B[0], run.B[1]]]) {
      const len = Math.hypot(qx - px, qz - pz); if (len < 1) continue;
      const mx = (px + qx) / 2, mz = (pz + qz) / 2, ox = mx - cx, oz = mz - cz, ol = Math.hypot(ox, oz) || 1;
      let wy = Infinity; for (let k = 0; k <= 4; k++) wy = Math.min(wy, T.heightAt(px + (qx - px) * k / 4, pz + (qz - pz) * k / 4));
      S.lots.push({ type: 'cityWall', args: [Math.ceil(len * 2) / 2, seed, 4], x: mx, z: mz, y: wy, ry: Math.atan2(ox / ol, oz / ol), rad: 2, noPad: true, noReserve: true, cost: COST.cityWall });
    }
    T.addPave({ ax: x - nx * 5, az: z - nz * 5, bx: x + nx * 4, bz: z + nz * 4, w: 4 }); // the passage's paving, joining the lane inside the wall
    for (let d = 4; d <= 16; d += 4) ctx.g.world.chunks.reserve(x + nx * d, z + nz * d, 3.5); // no wild tree or rock in the way out
    exits.push(q.a);
    (S.exits ||= []).push({ x, z, ux: nx, uz: nz, ang: q.a });
    (ctx.exitWays ||= []).push({ x, z, ux: nx, uz: nz }); // (stuck87: the fields' walls keep off the way out, planFarmland)
  };
  const notes = S.exitNotes = [];
  const need = S.big === 3 ? 2 : 1;
  for (const [side, a0] of EXIT_SIDES) {
    let n = exits.filter((e) => Math.abs(wrapA(e - a0)) <= Math.PI / 4).length;
    while (n < need) {
      // first near the side's own direction, then anywhere in its quarter
      const q = find(a0, Math.PI / 8) || find(a0, Math.PI / 4);
      if (!q) { notes.push(side + (n ? ': one way out only' : ': closed (sea, cliff or no clear way)')); break; }
      cut(q); n++; notes.push(side + ': new gate');
    }
  }
  // and where two ways out stand far apart, one between them
  for (let k = 0; k < 4; k++) {
    const s = exits.slice().sort((a, b) => a - b); let gap = 0, mid = 0;
    for (let i = 0; i < s.length; i++) { const a = s[i], b = i + 1 < s.length ? s[i + 1] : s[0] + TAU; if (b - a > gap) { gap = b - a; mid = a + (b - a) / 2; } }
    if (gap < 110 * Math.PI / 180) break;
    const q = find(wrapA(mid), gap / 2 - 25 * Math.PI / 180); if (!q) break;
    cut(q); notes.push('gap ' + Math.round(gap * 180 / Math.PI) + ': new gate');
  }
}
function planHigh(ctx, S, gates, canal, keep, seed, tint) {
  const mode = S.plan.acro; if (!mode || S.home) return;
  const R = PR.rng(hashStr(S.id) + 91), cx = S.cx, cz = S.cz, big = mode === 'rock';
  const rr = big ? 23 : 17, h = big ? 12 : 8.5, stairL = h / .62, foot = rr * 1.2;
  let best = null, bh = -Infinity;
  // on the town's edge (the wall runs up to the rock and on from it), its stair climbing along the slope, not at the square. Roy (city53):
  // the rock is climbed now, so its stair is turned to the quarter turn of the town's grid that looks most towards the game's camera (the
  // south-east, yaw PI/4): she climbs away from it, the stair face-on, not up behind the rock
  const camA = Math.PI / 4, quarter = squareTo(S, camA), facing = [0, 1, 2, 3].map((j) => quarter + j * HP).sort((p, q) => Math.cos(q - camA) - Math.cos(p - camA)); // (the others only where it does not fit)
  for (let k = 0; k < 220; k++) {
    const a = R() * TAU, rw = S.rwA(a), d = S.plazaR + foot + 6 + R() * Math.max(0, rw - foot * .45 - S.plazaR - foot - 6);
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (gates.some((q) => Math.hypot(q.x - x, q.z - z) < foot + 14) || (canal && canalDist(canal, x, z) < foot + 6)) continue;
    for (const ry of facing) {
      if (!rectFits(ctx, x, z, ry, foot, foot, { road: 6, maxStep: 14, step: 5, pave: false, gap: .5 })) continue;
      const [sx, sz] = turn(0, rr + stairL / 2 + 1, ry);
      if (!rectFits(ctx, x + sx, z + sz, ry, 5.5, stairL / 2 + 1, { road: 3, maxStep: 8, pave: false, gap: .5 })) continue;
      const [tx, tz] = turn(0, rr * 1.02 + stairL + 3, ry); if (Math.hypot(x + tx - cx, z + tz - cz) > S.rwA(Math.atan2(z + tz - cz, x + tx - cx)) - 8) continue; // the stair's foot inside the walls
      const hh = T.heightAt(x, z) + R() * 3 + 8 * Math.cos(ry - camA); if (hh > bh) { bh = hh; best = [x, z, ry]; } // (a stair facing the camera is worth 8 m of height)
      break;
    }
  }
  if (!best) return;
  const [x, z, ry] = best, base = Math.max(1.4, T.heightAt(x, z));
  T.addFlat(x, z, foot + 1, 8, base);
  const at = (lx, lz) => { const [dx, dz] = turn(lx, lz, ry); return [x + dx, z + dz]; };
  // Roy (round 19): the rock's stair is built up from the rock's foot, but the level ground ended halfway down it, so its
  // lowest steps hung in the air or sank into the slope; the ground now stays level under the whole flight and its forecourt
  for (let d = rr; d <= rr * 1.02 + stairL + 4; d += 4) T.addFlat(...at(0, d), 6, 6, base);
  S.high.push(addLot(ctx, null, { type: 'acroRock', args: [rr, h, seed, 1], x, z, y: base, ry, rad: foot, noPad: true }));
  keep.push({ x, z, r: foot + 3 });
  const [sx, sz] = at(0, rr + stairL / 2 + 1); blockRect(ctx, sx, sz, ry, 5.6, stairL / 2 + 1); keep.push({ x: sx, z: sz, r: 6 });
  const [fx, fz] = at(0, rr * 1.02 + stairL + 4); T.addPave({ x: fx, z: fz, r: 6.5 });
  const top = base + h;
  rockDecks(x, z, ry, base, rr, h, seed);
  const onTop = (type, args, lx, lz, dry = 0, s = 1, cost = 3) => { const [px, pz] = at(lx, lz); const l = { type, args, x: px, z: pz, y: top, ry: ry + dry, s, rad: 2, cost }; S.high.push(l); return l; };
  if (big) {
    // the Parthenon, a small Ionic temple either side and olive trees and cypresses on the rock
    S.acropolis = onTop('acropolis', [], -2, -4, 0, 1.1, COST.acropolis);
    onTop('townTemple', [2, tint], 15, 4, -HP, .5, 4); onTop('townTemple', [3, tint], -15.5, 6, HP, .45, 4);
    for (const [lx, lz, k] of [[9, 14, 'olive'], [-9, 15, 'olive'], [16, -10, 'cypress'], [-16, -11, 'cypress'], [18, 13, 'cypress'], [-6, 17, 'olive'], [10, -18, 'olive']]) { const [px, pz] = at(lx, lz); S.trees.push({ k, x: px, z: pz, y: top, s: .9 }); }
  } else {
    S.citadel = onTop('citadel', [seed, tint], 0, -1, 0, .95, COST.citadel); S.citadel.lampR = 18;
    for (const [lx, lz] of [[13, 11], [-13, 11]]) { const [px, pz] = at(lx, lz); S.trees.push({ k: 'cypress', x: px, z: pz, y: top, s: .9 }); }
  }
  S.highAt = { x, z, ry, rr, foot, stairL };
}
// Roy (round 19): she waded knee-deep through a stoa's two steps and its floor. The ground is now level under the whole
// building and its steps and floor are walkable decks (terrain.js, step: true, so she steps up them); the lot keeps the
// height it had, since the ground at its centre is now the floor's (props.js makeStoa: steps to .3 and .6, 8 m deep)
function stoaFloor(l) {
  const len = Math.max(12, Math.min(40, l.args[0])), hl = len / 2, base = T.heightAt(l.x, l.z);
  for (let u = -hl + 2; u <= hl - 2 + 1e-6; u += 4) { const [dx, dz] = turn(u, 0, l.ry); T.addFlat(l.x + dx, l.z + dz, 6.6, 4, base); }
  l.y = base;
  T.addDeck({ x: l.x, z: l.z, hw: hl + .6, hd: 4.6, rot: -l.ry, step: true, y: (lz, lx) => base + (Math.abs(lx ?? 0) <= hl + .3 && Math.abs(lz) <= 4.3 ? .6 : .3) });
}
// Roy (city53): the rock's stair and crown are walked. The crown is a disc deck inside its wall, the landing and the stair's treads a step
// deck (every tread .4 m or less, so she steps up it as up a road stair), all from citykit.js acroGeo (the numbers the mesh and its colliders use)
function rockDecks(x, z, ry, base, rr, h, seed) {
  const A = CK.acroGeo(rr, h, seed), top = base + h, zlo = rr * .7, zhi = A.z0 + A.L, zc = (zlo + zhi) / 2, [dx, dz] = turn(0, zc, ry);
  T.addDeck({ x, z, hw: rr * 1.15, hd: rr * 1.15, rot: -ry, y: (lz, lx) => (Math.hypot(lx, lz) <= A.crown(Math.atan2(lz, lx)) && !(Math.abs(lx) < A.W / 2 && lz >= zlo) ? top : null) }); // (the stair's corridor is the step deck's: a plain deck's edge in it is a .4 m rise she may not step)
  const Ls = A.L / A.n;
  T.addDeck({ x: x + dx, z: z + dz, hw: A.W / 2 + .04, hd: (zhi - zlo) / 2, rot: -ry, step: true, y: (lz) => { const zz = zc + lz; return zz < A.z0 ? top : base + (Math.min(A.n - 1, Math.max(0, Math.floor((zhi - zz) / Ls))) + 1) * h / A.n; } });
}
// a podium's platform and stair (citykit.js podiumGeo): the platform a deck, the stair's treads a step deck
function podiumDecks(x, z, ry, base, w, d, h) {
  const G = CK.podiumGeo(w, d, h), top = base + G.top, [dx, dz] = turn(0, d / 2 + G.L / 2, ry);
  T.addDeck({ x, z, hw: w / 2 + .2, hd: d / 2 + .2, rot: -ry, y: () => top });
  T.addDeck({ x: x + dx, z: z + dz, hw: G.tw / 2, hd: G.L / 2, rot: -ry, step: true, y: (lz) => base + (Math.min(G.n - 1, Math.max(0, Math.floor((G.L / 2 - lz) / G.tread))) + 1) * G.top / G.n });
}
// a terrace's rings and flights (citykit.js terraceGeo): a ring a deck with the next level and the flight up to it cut out (a deck found
// first wins, and the step decks are looked at last), every flight a step deck of its own
function terraceDecks(x, z, ry, base, n, w, d) {
  const G = CK.terraceGeo(n, w, d), { lv, run, SW, nS, SH, TR } = G;
  for (let k = 0; k < n; k++) {
    const L = lv[k], N = lv[k + 1];
    T.addDeck({ x, z, hw: L.hw, hd: L.hd, rot: -ry, y: (lz, lx) => (N && ((Math.abs(lx) < N.hw && Math.abs(lz) < N.hd) || (Math.abs(lx) <= SW / 2 + .02 && lz >= N.hd - .02 && lz <= N.hd + run + .02)) ? null : base + L.y) });
    // (the flight a hair wider and longer than the ring's cut-out round it, .04 m, so no sliver of bare ground is left between them: she would
    // fall into it, 1.6 m below the ring, and not climb out)
    const yb = k ? lv[k - 1].y : 0, [fx, fz] = turn(0, L.hd + run / 2 + .04, ry);
    T.addDeck({ x: x + fx, z: z + fz, hw: SW / 2 + .04, hd: run / 2 + .04, rot: -ry, step: true, y: (lz) => base + yb + (Math.min(nS - 1, Math.max(0, Math.floor((run / 2 - .04 - lz) / TR))) + 1) * SH });
  }
}
// a grand terrace's levels and flights (citykit.js grandGeo): a level a deck with the level above and the flight up to it cut out, every
// flight a step deck (the flights a hair bigger than their cut-outs, as the garden terrace's: no sliver of bare ground between them)
function grandDecks(x, z, ry, base, n, w, d) {
  const G = CK.grandGeo(n, w, d), { lv, fl } = G, inR = (R, lx, lz, m) => lx >= R.x0 - m && lx <= R.x1 + m && lz >= R.z0 - m && lz <= R.z1 + m;
  for (let k = 0; k < n; k++) {
    const L = lv[k], N = lv[k + 1], F = fl[k + 1], mx = (L.x0 + L.x1) / 2, mz = (L.z0 + L.z1) / 2, [dx, dz] = turn(mx, mz, ry);
    T.addDeck({ x: x + dx, z: z + dz, hw: (L.x1 - L.x0) / 2, hd: (L.z1 - L.z0) / 2, rot: -ry, y: (lz, lx) => (N && (inR(N, lx + mx, lz + mz, -.01) || inR(F, lx + mx, lz + mz, .02)) ? null : base + L.y) }); // (the level above's own deck a hair wider than its cut-out: no sliver between them)
  }
  for (const F of fl) {
    const mx = (F.x0 + F.x1) / 2, mz = (F.z0 + F.z1) / 2, [dx, dz] = turn(mx, mz, ry);
    T.addDeck({ x: x + dx, z: z + dz, hw: (F.x1 - F.x0) / 2 + .04, hd: (F.z1 - F.z0) / 2 + .04, rot: -ry, step: true, y: (lz, lx) => base + F.yb + (G.tread(F, Math.min(F.x1, Math.max(F.x0, lx + mx)), Math.min(F.z1, Math.max(F.z0, lz + mz))) + 1) * G.SH });
  }
}
// Roy 11.11: "in all the cities (not the small ones) make levels (terraces); I don't mind them being higher, with beautiful stairs". Every
// city and town (not the villages, not Piraeus or Mytilene, the villages drawn as walled ports) gets one grand terrace (citykit.js
// makeGrandTerrace): a raised plaza of 3 levels 2.4 m apart (7.2 m; Athens tries 4 first), wide flights winding up it between balustrades, in the city's
// own stone. Planned after the citadel, on its own random stream, so nothing planned before it moves (the streets and houses planned after
// it go round it). Kept 16 m from the gates, 8 m from the canal and its bridges, 4 m from the roads, off the squares and every lot already
// planned, 4 m inside the wall; smaller sizes are tried where the town is tight (Delphi)
const GRAND_STYLE = { athenai: 'marble', korinthos: 'marble', delphoi: 'marble', rhodos: 'marble', pella: 'marble', elaia: 'marble', thebai: 'stone', larisa: 'stone', sparta: 'stone', knossos: 'minoan' };
function planGrandTerrace(ctx, S, gates, canal, keep) {
  const P = S.p; if (!(P.kind === 'city' || P.kind === 'town' || P.kind === 'home')) return;
  const RG = PR.rng(hashStr(S.id) + 197), cx = S.cx, cz = S.cz;
  // (the rectangle itself, walked round every ~2 m: inside the wall, clear of the gates and the canal, not in the heart of a keep-out circle)
  const clear = (x, z, ry, hw, hd, gm = 16) => {
    const nu = Math.ceil(hw / 2), nv = Math.ceil(hd / 2);
    for (let i = -nu; i <= nu; i++) for (let j = -nv; j <= nv; j++) {
      if (Math.abs(i) !== nu && Math.abs(j) !== nv && (i + j) % 2) continue;
      const [dx, dz] = turn(i / nu * hw, j / nv * hd, ry), px = x + dx, pz = z + dz;
      if ((S.rwAt ? S.rwAt(px, pz) : S.r) - (gm < 16 ? 3 : 4) < Math.hypot(px - cx, pz - cz)) return 'wall';
      if (gates.some((q) => Math.hypot(q.x - px, q.z - pz) < gm) || (canal && canalDist(canal, px, pz) < canal.w / 2 + 8)) return 'gate';
      if (keep.some((k) => Math.hypot(px - k.x, pz - k.z) < k.r - 6)) return 'keep'; // (the lots themselves are kept clear by rectFits: a keep-out circle is wider than what it keeps)
    }
    return null;
  };
  const SIZES = (S.big === 3 ? [[4, 34, 28], [4, 30, 26]] : []).concat([[3, 28, 22], [3, 24, 18], [3, 22, 17], [2, 20, 15], [2, 18, 14], [2, 16, 12, 11]]);
  for (const [NL, TW0, TD0, GM] of SIZES) for (let k = 0; k < 300 && !(GM && S.terraceLots?.length); k++) { // (the smallest only where no garden terrace can be raised instead)
    const G = CK.grandGeo(NL, TW0, TD0), front = G.run + 2, mg = GM ? .6 : 1, hd = (TD0 + front) / 2 + mg, hw = TW0 / 2 + mg + .5;
    const a = RG() * TAU, rw = S.rwA ? S.rwA(a) : S.r, d = S.plazaR + 6 + RG() * Math.max(1, rw - S.plazaR - 10), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const ry = squareTo(S, faceTo(x, z, cx, cz)) + (k % 4 === 3 ? HP : k % 4 === 2 ? -HP : 0), [ox, oz] = turn(0, front / 2, ry); // (its first flight towards the square, or along the street on the later tries)
    if (clear(x + ox, z + oz, ry, hw, hd, GM)) continue;
    if (!rectFits(ctx, x + ox, z + oz, ry, hw, hd, { road: 4, maxStep: k < 150 ? 4.5 : 7, step: 3, gap: .5 })) continue;
    const y = Math.max(1.4, T.heightAt(x, z));
    for (let u = -TW0 / 2 + 2; u <= TW0 / 2 - 2 + 1e-6; u += (TW0 - 4) / Math.ceil((TW0 - 4) / 5)) for (let v = -TD0 / 2 + 2; v <= TD0 / 2 + front + 1e-6; v += 5) { const [fx, fz] = turn(u, v, ry); T.addFlat(x + fx, z + fz, 5.5, 6, y); }
    const st = GRAND_STYLE[S.id] || (S.style === 'city' ? 'marble' : 'stone');
    S.grandTerrace = addLot(ctx, S, { type: 'grandTerrace', args: [NL, TW0, TD0, 1 + hashStr(S.id) % 5, st], x, z, y, ry, rad: Math.min(TW0, TD0) / 2, noPad: true, lampR: 22 });
    grandDecks(x, z, ry, y, NL, TW0, TD0);
    blockRect(ctx, x + ox, z + oz, ry, hw, hd); keep.push({ x: x + ox, z: z + oz, r: Math.max(hw, hd) });
    T.addPave({ x: x + Math.sin(ry) * (TD0 / 2 + front + 2), z: z + Math.cos(ry) * (TD0 / 2 + front + 2), r: 4 });
    Object.assign(S.grandTerrace, { n: NL, w: TW0, d: TD0, style: st, top: y + G.top });
    return true;
  }
  return false;
}
// the garden terraces' decks (planCivic). In a city or town with no room left for a grand terrace of its own (most towns: the theatre, the
// podium, the citadel and the garden terrace fill the ring inside the wall) its first garden terrace is raised into the grand one on the same
// site and within the room it kept: three levels to 7.2 m (two on the smaller Delphi-size site) where it had three to 4.8 m
function layTerraces(S, grand) {
  const P = S.p, town = P.kind === 'city' || P.kind === 'town' || P.kind === 'home';
  for (const [i, l] of (S.terraceLots || []).entries()) {
    const [NL, TW0, TD0] = l.args;
    if (!grand && town && i === 0) {
      const n = TW0 >= 24 ? 3 : 2, st = GRAND_STYLE[S.id] || (S.style === 'city' ? 'marble' : 'stone');
      l.type = 'grandTerrace'; l.args = [n, TW0, TD0, 1 + hashStr(S.id) % 5, st, false]; l.cost = CK.KIT_COST.grandTerrace; l.lampR = 22;
      grandDecks(l.x, l.z, l.ry, l.y, n, TW0, TD0);
      S.grandTerrace = Object.assign(l, { n, w: TW0, d: TD0, style: st, top: l.y + CK.grandGeo(n, TW0, TD0).top, raised: true });
      continue;
    }
    terraceDecks(l.x, l.z, l.ry, l.y, NL, TW0, TD0);
    (S.terraces ||= []).push({ x: l.x, z: l.z, ry: l.ry, y: l.y, n: NL, w: TW0, d: TD0 });
  }
}
// stoas on the agora, a theatre (against the acropolis rock when there is one) and a great temple on a podium
function planCivic(ctx, S, gates, canal, keep, tint) {
  const R = PR.rng(hashStr(S.id) + 93), cx = S.cx, cz = S.cz, P = S.plan;
  const away = (x, z, r) => gates.some((q) => Math.hypot(q.x - x, q.z - z) < r + 12) || (canal && canalDist(canal, x, z) < r + 5) || keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r + r);
  for (let i = S.ago ? 99 : 0; i < (P.stoa || 0); i++) for (let k = 0; k < 60; k++) {
    const a = R() * TAU, len = 22 + Math.floor(R() * 3) * 4, d = S.plazaR + 7 + R() * 6, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, ry = squareTo(S, faceTo(x, z, cx, cz));
    if (away(x, z, 6) || !rectFits(ctx, x, z, ry, len / 2 + .8, 4.8, { road: 3.5, step: 3 })) continue;
    stoaFloor(addLot(ctx, S, { type: 'stoa', args: [len, 1 + i, tint], x, z, ry, rad: 4.6, pad: len / 2, fall: 4 }));
    blockRect(ctx, x, z, ry, len / 2 + .8, 4.8); T.addPave({ x: x + Math.sin(ry) * 5.5, z: z + Math.cos(ry) * 5.5, r: 4 });
    break;
  }
  if (P.theatre) {
    // the theatre's box: the cavea reaches 21 m behind its centre, the stage 11 m in front; skene to the town or away from the rock
    const tryAt = (x, z, ry) => { const [ox, oz] = turn(0, -5, ry); return !away(x + ox, z + oz, 16) && rectFits(ctx, x + ox, z + oz, ry, 21.5, 16.5, { road: 4.5, maxStep: 4.5, step: 4 }); };
    const sq = (x, z, ry) => squareTo(S, ry); // (square to the town's grid: tried at that angle)
    let spot = null;
    if (S.highAt) {
      const H = S.highAt;
      for (const da of [1.35, -1.35, 1.75, -1.75, 2.2, -2.2, .95, -.95]) {
        const a = H.ry + da, d = H.foot + 23; const x = H.x + Math.sin(a) * d, z = H.z + Math.cos(a) * d, ry = sq(x, z, faceTo(H.x, H.z, x, z));
        if (tryAt(x, z, ry)) { spot = [x, z, ry]; break; }
      }
    }
    for (let k = 0; k < 90 && !spot; k++) {
      const a = R() * TAU, rw = S.rwA ? S.rwA(a) : S.r, d = S.plazaR + 26 + R() * Math.max(1, rw - S.plazaR - 52), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, ry = sq(x, z, faceTo(x, z, cx, cz));
      if (tryAt(x, z, ry)) spot = [x, z, ry];
    }
    if (spot) {
      const [x, z, ry] = spot, [ox, oz] = turn(0, -5, ry);
      addLot(ctx, S, { type: 'theatre', args: [14, 1 + hashStr(S.id) % 5], x, z, ry, rad: 6, pad: 19, fall: 6, cost: 8 });
      blockRect(ctx, x + ox, z + oz, ry, 21.5, 16.5); keep.push({ x: x + ox, z: z + oz, r: 19 });
      S.theatre = { x, z, ry };
    }
  }
  const RP = PR.rng(hashStr(S.id) + 95); // (its own stream: the theatre's tries do not move it)
  if (P.podium) for (let k = 0; k < 220; k++) {
    const a = RP() * TAU, rw = S.rwA ? S.rwA(a) : S.r, d = S.plazaR + 22 + RP() * Math.max(1, rw - S.plazaR - 46), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, ry = squareTo(S, faceTo(x, z, cx, cz));
    const [ox, oz] = turn(0, 2, ry);
    if (away(x, z, 16) || !rectFits(ctx, x + ox, z + oz, ry, 9.5, 18.5, { road: 4, maxStep: k < 110 ? 3 : 5, step: 3.5 })) continue;
    const y = T.heightAt(x, z), seed2 = 1 + (hashStr(S.id) + 1) % 3;
    // level under the whole podium and its stair (round 19: one 12 m disc left the corners and the stair's foot on the slope)
    for (const v of [0, -9, 9, 16]) { const [u, w] = turn(0, v, ry); T.addFlat(x + u, z + w, v ? 11 : 12, 6, y); }
    addLot(ctx, S, { type: 'podium', args: [17, 30, 3, seed2], x, z, y, ry, rad: 5, noPad: true });
    podiumDecks(x, z, ry, y, 17, 30, 3);
    const tl = { type: 'townTemple', args: [seed2, tint], x, z, y: y + CK.podiumGeo(17, 30, 3).top, ry, rad: 2, cost: 4 }; S.lots.push(tl);
    blockRect(ctx, x + ox, z + oz, ry, 9.5, 18.5); keep.push({ x, z, r: 15 });
    for (const sx of [-1, 1]) { const [tx, tz] = turn(sx * 12.5, 15, ry); if (fits(ctx, tx, tz, 1, { road: 2, step: 3 })) { S.trees.push({ k: 'cypress', x: tx, z: tz, s: 1 }); ctx.addLot({ x: tx, z: tz, rad: 1, type: 'tree' }); } }
    const [ax, az] = turn(0, 24, ry); if (PR.PROPS.altar && fits(ctx, x + ax, z + az, 3.4, { road: 2, step: 3 })) addLot(ctx, S, { type: 'altar', args: [1], x: x + ax, z: z + az, ry, rad: 3.4, lampR: 12 });
    S.podium = { x, z, ry };
    break;
  }
  // Roy (city53): stepped garden terraces of three levels with a flight of stairs up each, climbed tread by tread (terraceDecks)
  for (let i = 0, RT = PR.rng(hashStr(S.id) + 191); i < (P.terraces || 0); i++) for (let k = 0; k < 260; k++) {
    const a = RT() * TAU, rw = S.rwA ? S.rwA(a) : S.r, d = S.plazaR + 14 + RT() * Math.max(1, rw - S.plazaR - 28), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, ry = squareTo(S, faceTo(x, z, cx, cz));
    const [NL, TW0, TD0] = k < 170 ? [3, 24, 18] : [2, 18, 13], // (a smaller two-level terrace where the walls are tight: Delphi)
       G = CK.terraceGeo(NL, TW0, TD0), [ox, oz] = turn(0, G.run / 2, ry);
    if (away(x, z, 16) || !rectFits(ctx, x + ox, z + oz, ry, TW0 / 2 + 2, TD0 / 2 + G.run / 2 + 2, { road: 4, maxStep: k < 130 ? 4.5 : 7, step: 3.5, gap: .5 })) continue; // (the steeper towns, Delphi, on the later tries)
    const y = Math.max(1.4, T.heightAt(x, z));
    for (const u of [-9, -3, 3, 9]) for (const v of [-6, 0, 6, 12]) { const [fx, fz] = turn(u, v, ry); T.addFlat(x + fx, z + fz, 6.5, 6, y); }
    const lot = addLot(ctx, S, { type: 'terrace', args: [NL, TW0, TD0, 1 + (hashStr(S.id) + i) % 3], x, z, y, ry, rad: 15, noPad: true, lampR: 16 });
    (S.terraceLots ||= []).push(lot); // (its decks are laid by layTerraces, once the grand terrace is planned: Roy 11.11)
    blockRect(ctx, x + ox, z + oz, ry, TW0 / 2 + 1.5, TD0 / 2 + G.run / 2 + 1.5); keep.push({ x, z, r: 16 });
    T.addPave({ x: x + Math.sin(ry) * (TD0 / 2 + G.run + 3), z: z + Math.cos(ry) * (TD0 / 2 + G.run + 3), r: 4 });
    break;
  }
  // statues of gods and heroes round the agora (cities and the bigger towns)
  const SB = S.ago ? [[-.62, 0], [-.92, .78], [.92, .78], [-.92, -.78], [.92, -.78], [-.3, .78], [.3, -.78]].map(([u, v]) => S.ago.at(u * S.ago.hu, v * S.ago.hv)) : null;
  if (PR.PROPS.statueBase) for (let i = 0, n = 0; i < 30 && n < (S.big === 3 ? 6 : 3); i++) {
    const a = R() * TAU, d = S.plazaR - .8 - R() * 1.5, [x, z] = SB ? SB[i % SB.length] : [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
    if (SB && i >= SB.length) break;
    if (!fits(ctx, x, z, 1.4, { noPad: true, noGround: true, road: 2.6, gap: 1.6 })) continue;
    addLot(ctx, S, { type: 'statueBase', args: [n % 4, 1 + n], x, z, ry: faceTo(x, z, cx, cz), rad: 1.4, noPad: true }); n++;
  }
}
// A harbour round the town's dock: a paved waterfront, piers on piles (walkable decks, like the bridges), ships moored
// along them and at anchor out in the bay, warehouses, cranes, stacks of goods and a fish market; a stone mole with a
// lighthouse in the big ports, ship sheds at Piraeus, the Colossus at Rhodes. Villages get a pier, boats and nets.
function planHarbour(ctx, S) {
  const g = ctx.g, p = S.p, H = S.plan.harbour, R = PR.rng(hashStr(S.id) + 97), dk = S.dockLot; if (!dk) return;
  const sa = p.dock.ang, sx = Math.sin(sa), sz = Math.cos(sa), ex = sz, ez = -sx; // seaward, and along the shore
  const dockLine = (x, z) => { const u = (x - dk.x) * sx + (z - dk.z) * sz, v = (x - dk.x) * ex + (z - dk.z) * ez; return u > -6 && u < 90 ? Math.abs(v) : 99; };
  const deep = (x, z, d = 1.2) => T.heightAt(x, z) < -d;
  const free = (x, z, r) => !ctx.claimed(x, z, r) && !ctx.hitsLot(x, z, r, .8) && T.inWorld(x, z);
  const nearCanal = (x, z, m) => S.canal && canalDist(S.canal, x, z) < S.canal.w / 2 + m;
  // the shoreline either side of the dock: from inland, the first point where the ground drops under the deck height
  const span = H >= 3 ? 96 : H === 2 ? 66 : 26, shore = [];
  for (let u = -span; u <= span; u += 6) {
    let x = dk.x + ex * u - sx * 40, z = dk.z + ez * u - sz * 40, k = 0;
    if (T.heightAt(x, z) < 1.2) continue;
    while (k++ < 90 && T.heightAt(x, z) > .55) { x += sx * 1.2; z += sz * 1.2; }
    if (k >= 90 || !T.inWorld(x, z)) continue;
    shore.push({ u, x, z });
  }
  if (!shore.length) return;
  S.harbour = { shore };
  // the waterfront: a paved quay a few metres inland of the waterline, where it runs on unbroken
  const path = [];
  for (let i = 0; i < shore.length; i++) {
    const a = shore[i], qx = a.x - sx * 4, qz = a.z - sz * 4;
    if (ctx.claimed(qx, qz, 2) || nearCanal(qx, qz, 2)) { if (path.length > 1) S.crowd.paths.push({ pts: path.splice(0), w: 4 }); path.length = 0; continue; }
    const b = shore[i + 1];
    if (H >= 2 && b && b.u - a.u <= 6 && Math.hypot(b.x - a.x, b.z - a.z) < 11) T.addPave({ ax: qx, az: qz, bx: b.x - sx * 4, bz: b.z - sz * 4, w: 7 });
    path.push([qx, qz]);
  }
  if (path.length > 1) S.crowd.paths.push({ pts: path, w: 4 });
  const lots = [], add = (l) => { const lot = addLot(ctx, S, { noPad: true, noReserve: true, ...l }); lots.push(lot); return lot; };
  // ship sheds along the shore at Piraeus: the war fleet drawn up under long roofs
  if (S.plan.sheds) for (const s0 of shore.slice().sort((a, b) => Math.abs(b.u) - Math.abs(a.u))) {
    const n = 4, W = n * 6.4, ry = Math.atan2(sx, sz), x = s0.x, z = s0.z;
    if (Math.abs(s0.u) < 30) break;
    const [lx, lz] = [x - sx * 6.5, z - sz * 6.5];
    if (nearCanal(x, z, 10) || dockLine(x, z) < 20) continue;
    let land = true; for (let d = -13; d <= 0 && land; d += 3.25) for (let w = -W / 2 - 1; w <= W / 2 + 1 && land; w += 3.5) { const px = x + sx * d + ex * w, pz = z + sz * d + ez * w; land = T.heightAt(px, pz) > -.3 && T.heightAt(px, pz) < 4 && !ctx.claimed(px, pz, 1) && !ctx.hitsLot(px, pz, 1, .3) && T.roadAt(px, pz) > 3; }
    if (!land) continue;
    let ok = true; for (let d = 0; d <= 13 && ok; d += 3) for (let w = -W / 2; w <= W / 2 && ok; w += 4) ok = !ctx.hitsLot(x + sx * d + ex * w, z + sz * d + ez * w, 1, .2);
    if (!ok) continue;
    add({ type: 'shipShed', args: [n, 1], x, z, y: Math.max(.2, T.heightAt(lx, lz) - 1.2), ry, rad: 3 });
    blockRect(ctx, x, z, ry, W / 2 + .5, 13.5);
    break;
  }
  // piers, each with a ship or boats along it
  const nPier = H >= 3 ? 5 : H === 2 ? 3 : 1, piers = [];
  const order = shore.slice().sort((a, b) => Math.abs(a.u) - Math.abs(b.u));
  for (const s0 of order) {
    if (piers.length >= nPier) break;
    if (Math.abs(s0.u) < 12 || piers.some((q) => Math.abs(q.u - s0.u) < (H >= 2 ? 22 : 14))) continue;
    if (!free(s0.x, s0.z, 2.5) || nearCanal(s0.x, s0.z, 6)) continue;
    if (T.heightAt(s0.x + sx * 12, s0.z + sz * 12) > -.1) continue; // a wide flat beach: the pier would stand on dry sand
    let len = 8; while (len < 34 && !deep(s0.x + sx * len, s0.z + sz * len, 2.4)) len += 2;
    len = Math.min(34, len + 4); if (H === 1) len = Math.min(len, 16);
    let ok = true; for (let d = 2; d <= len && ok; d += 3) ok = free(s0.x + sx * d, s0.z + sz * d, 1.8) && dockLine(s0.x + sx * d, s0.z + sz * d) > 9;
    if (!ok) continue;
    const ry = Math.atan2(sx, sz);
    // the deck at the height of the ground where it starts, so she steps straight on
    add({ type: 'pier', args: [len, 3.2, 1 + piers.length, .6], x: s0.x - sx * .5, z: s0.z - sz * .5, y: 0, ry, rad: 2, noCol: true });
    T.addDeck({ x: s0.x + sx * (len / 2 - .5), z: s0.z + sz * (len / 2 - .5), hw: 1.6, hd: len / 2, rot: -ry, y: () => .6 });
    for (let d = 0; d <= len; d += 3) ctx.addLot({ x: s0.x + sx * d, z: s0.z + sz * d, rad: 2, type: 'pier-block' });
    for (let d = 2; d < len; d += 2.4) g.world.addSurface(s0.x + sx * d, s0.z + sz * d, 1.4, 'wood');
    piers.push({ ...s0, len, ry });
    S.crowd.paths.push({ pts: [[s0.x - sx * 3, s0.z - sz * 3], [s0.x + sx * (len - 1.5), s0.z + sz * (len - 1.5)]], w: 1.4 });
  }
  // ships along the piers: a trireme or a merchantman where the water is deep, fishing boats where it is not
  piers.forEach((q, i) => {
    const side = i % 2 ? 1 : -1, big = H >= 2 && i < (H >= 3 ? 4 : 2), off = big ? (i % 2 ? 5 : 4.2) : 2.6, along = big ? q.len - 5 : q.len * .55;
    const x = q.x + sx * along + ex * off * side, z = q.z + sz * along + ez * off * side;
    const kind = big ? (i % 2 === 0 ? 'trireme' : 'merchantShip') : 'fishingBoat', half = kind === 'trireme' ? 12.5 : kind === 'merchantShip' ? 8.5 : 2.6;
    if (deep(x, z, big ? .9 : .4) && deep(x + sx * half * .8, z + sz * half * .8, big ? .9 : .3) && deep(x - sx * half * .8, z - sz * half * .8, big ? .3 : .1) && free(x, z, 1)) {
      add({ type: kind, args: [1 + i + hashStr(S.id) % 7, big && kind === 'merchantShip' ? 0 : 0], x, z, y: kind === 'fishingBoat' ? -.05 : -.1, ry: q.ry + (R() - .5) * .06, rad: big ? 2.5 : 1.2 });
      for (let d = -half; d <= half; d += 3) ctx.addLot({ x: x + sx * d, z: z + sz * d, rad: big ? 2.4 : 1, type: 'ship-block' });
    }
    const bx = q.x + sx * (q.len * .35) - ex * 3.5 * side, bz = q.z + sz * (q.len * .35) - ez * 3.5 * side;
    if (deep(bx, bz, .3) && free(bx, bz, .5)) add({ type: 'fishingBoat', args: [i + 3, R() < .4 ? 1 : 0], x: bx, z: bz, y: -.05, ry: q.ry + Math.PI + (R() - .5) * .3, rad: 1.2 });
    // a crane at the root of the bigger piers
    if (H >= 2 && i < 2) { const cx2 = q.x - sx * 2 + ex * 5.2 * side, cz2 = q.z - sz * 2 + ez * 5.2 * side; if (free(cx2, cz2, 1.8) && T.roadAt(cx2, cz2) > 3) add({ type: 'crane', args: [i + 1], x: cx2, z: cz2, ry: q.ry, rad: 1.8 }); }
  });
  // boats drawn up on the beach, and in a village the nets drying
  for (let k = 0, n = 0; k < 24 && n < (H >= 2 ? 4 : 3); k++) {
    const s0 = shore[Math.floor(R() * shore.length)], x = s0.x + sx * (2 + R() * 4) + ex * (R() - .5) * 6, z = s0.z + sz * (2 + R() * 4) + ez * (R() - .5) * 6;
    if (!free(x, z, 1.4) || dockLine(x, z) < 7 || nearCanal(x, z, 3) || T.heightAt(x, z) < -1) continue;
    add({ type: 'fishingBoat', args: [k + 11, R() < .3 ? 1 : 0], x, z, y: Math.max(-.05, T.heightAt(x, z) - .15), ry: Math.atan2(sx, sz) + (R() - .5) * .8, rad: 1.4 }); n++;
  }
  for (let k = 0, n = 0; k < 20 && n < (H >= 2 ? 1 : 2); k++) {
    const s0 = shore[Math.floor(R() * shore.length)], x = s0.x - sx * (6 + R() * 4), z = s0.z - sz * (6 + R() * 4);
    if (!fits(ctx, x, z, 2.8, { road: 3, step: 2 }) || nearCanal(x, z, 3)) continue;
    add({ type: 'nets', args: [k + 1], x, z, ry: Math.atan2(ex, ez), rad: 2.8, noPad: false }); n++;
  }
  if (H < 2) { S.harbour.piers = piers; return; }
  // a mole with a lighthouse closing one side of the harbour; the Colossus stands at its head at Rhodes
  let moled = false;
  for (const end of [1, -1]) for (const s0 of shore.filter((q) => q.u * end > span * .4).sort((a, b) => Math.abs(b.u) - Math.abs(a.u)).slice(0, 6)) {
    if (moled) break;
    const ry = Math.atan2(sx, sz) - end * .45, mx = Math.sin(ry), mz = Math.cos(ry);
    let len = 22; while (len < 46 && T.heightAt(s0.x + mx * len, s0.z + mz * len) > -4) len += 3;
    let ok = free(s0.x, s0.z, 3); for (let d = 4; d <= len && ok; d += 4) ok = !ctx.hitsLot(s0.x + mx * d, s0.z + mz * d, 3.2, .5) && dockLine(s0.x + mx * d, s0.z + mz * d) > 12 && !nearCanal(s0.x + mx * d, s0.z + mz * d, 4);
    if (!ok) continue;
    add({ type: 'mole', args: [len, 6, 1, 1], x: s0.x, z: s0.z, y: -.85, ry, rad: 3, lampR: 22, lampI: 3 });
    T.addDeck({ x: s0.x + mx * (len / 2 - 2.6), z: s0.z + mz * (len / 2 - 2.6), hw: 2.9, hd: len / 2 - 2.6, rot: -ry, y: () => .6 });
    for (let d = 0; d <= len; d += 4) ctx.addLot({ x: s0.x + mx * d, z: s0.z + mz * d, rad: 3.2, type: 'mole-block' });
    if (S.plan.colossus) { const hx = s0.x + mx * (len + 8.5), hz = s0.z + mz * (len + 8.5); if (!ctx.hitsLot(hx, hz, 4, .5)) add({ type: 'helios', args: [1], x: hx, z: hz, y: 0, ry: ry + Math.PI, rad: 4 }); }
    moled = true;
  }
  // warehouses and goods behind the quay, facing the water
  const nWare = H >= 3 ? 4 : 2;
  for (let k = 0, n = 0; k < 40 && n < nWare; k++) {
    const s0 = shore[Math.floor(R() * shore.length)], back = 12 + R() * 8, x = s0.x - sx * back, z = s0.z - sz * back, ry = Math.atan2(sx, sz);
    if (dockLine(x, z) < 12 || nearCanal(x, z, 6) || !rectFits(ctx, x, z, ry, 7.6, 4.8, { road: 3, maxStep: 4.5, step: 3, gap: .4 })) continue;
    add({ type: 'warehouse', args: [n + 1, 14], x, z, ry, rad: 4.5, noPad: false, pad: 7, fall: 4, noReserve: false });
    blockRect(ctx, x, z, ry, 7.6, 4.8); n++;
  }
  for (let k = 0, n = 0; k < 30 && n < (H >= 3 ? 7 : 4); k++) {
    const s0 = shore[Math.floor(R() * shore.length)], x = s0.x - sx * (6.5 + R() * 2) + ex * (R() - .5) * 5, z = s0.z - sz * (6.5 + R() * 2) + ez * (R() - .5) * 5;
    if (!fits(ctx, x, z, 1.7, { road: 3, step: 2, noGround: true }) || nearCanal(x, z, 2) || dockLine(x, z) < 5) continue;
    add({ type: 'goods', args: [Math.floor(R() * 3)], x, z, ry: Math.atan2(ex, ez) + (R() - .5) * .4, rad: 1.7 }); n++;
  }
  // the fish market: awnings over the day's catch by the busiest pier
  { const q = piers[0] || shore[Math.floor(shore.length / 2)];
    for (let k = 0, n = 0; k < 24 && n < (H >= 3 ? 5 : 3); k++) {
      const x = q.x - sx * (7 + R() * 5) + ex * (R() - .5) * 18, z = q.z - sz * (7 + R() * 5) + ez * (R() - .5) * 18;
      if (!fits(ctx, x, z, 1.9, { road: 3, step: 2, noGround: true }) || nearCanal(x, z, 2) || dockLine(x, z) < 5) continue;
      add({ type: n % 2 ? 'awning' : 'goods', args: [n % 2 ? 2 + (k % 3) * 4 : 2], x, z, ry: Math.atan2(sx, sz) + (R() - .5) * .3, rad: 1.9 });
      S.crowd.idle.push({ x: x + sx * 2, z: z + sz * 2, ry: Math.atan2(-sx, -sz) });
      n++;
    } }
  // ships at anchor out in the bay, sails set or furled
  for (let k = 0, n = 0; k < 40 && n < (H >= 3 ? 4 : 2); k++) {
    const u = (R() - .5) * span * 2, d = 40 + R() * 60, x = dk.x + ex * u + sx * d, z = dk.z + ez * u + sz * d, kind = R() < .5 ? 'trireme' : 'merchantShip';
    if (!deep(x, z, 3) || !deep(x + sx * 12, z + sz * 12, 2.5) || !deep(x - sx * 12, z - sz * 12, 2.5) || dockLine(x, z) < 22 || ctx.hitsLot(x, z, 14, 4) || !T.inWorld(x, z)) continue;
    const ry = Math.atan2(ex, ez) + (R() < .5 ? 0 : Math.PI) + (R() - .5) * .6;
    add({ type: kind, args: [20 + k, R() < .55 ? 1 : 0], x, z, y: -.1, ry, rad: 8 }); n++;
  }
  S.harbour.piers = piers;
}

// ================================================================== trees in towns
// plane trees round the agora, olives, cypresses and fruit trees in the yards between the houses, cypresses by the temple
function planTownGreen(ctx, S) {
  const R = PR.rng(hashStr(S.id) + 103), cx = S.cx, cz = S.cz, mul = S.plan.trees || 1, kept = (x, z) => (S.keep || []).some((k) => Math.hypot(x - k.x, z - k.z) < k.r + 1.5);
  const tree = (k, x, z, s = .85 + R() * .35, col = true) => { S.trees.push({ k, x, z, s, noCol: !col }); ctx.addLot({ x, z, rad: 1.2, type: 'tree' }); };
  const ok = (x, z, r = 1.1) => !ctx.hitsLot(x, z, r, 0) && !ctx.claimed(x, z, 1.5) && T.roadAt(x, z) > 4 && dryAt(x, z) != null && !kept(x, z);
  // plane trees shading the agora's edge
  const nP = Math.round(S.plazaR * TAU / (S.big >= 2 ? 11 : 9));
  for (let i = 0; i < nP; i++) { const a = i / nP * TAU + R() * .2, d = S.plazaR + .5 + R() * 1.5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (ok(x, z, 1.3) && R() < .75) tree('oak', x, z, .8 + R() * .25); }
  // the temple precinct: cypresses either side of its steps
  if (S.temple) for (const sx of [-1, 1]) for (const lz of [6, 12]) { const [dx, dz] = turn(sx * 7.5, lz, S.temple.ry), x = S.temple.x + dx, z = S.temple.z + dz; if (ok(x, z, 1)) tree('cypress', x, z, .95 + R() * .2); }
  // yards between the houses
  const rIn = S.Rw ? (x, z) => S.rwAt(x, z) - 8 : () => Math.min(S.r * .95, (S.vR ?? S.r) - 3), Rmax = S.Rw ? S.p.r : S.r; // a village's trees stay by its houses, the fields round it
  for (let gx = cx - Rmax; gx < cx + Rmax; gx += 6.5) for (let gz = cz - Rmax; gz < cz + Rmax; gz += 6.5) {
    const x = gx + (R() - .5) * 3, z = gz + (R() - .5) * 3, rr = Math.hypot(x - cx, z - cz);
    if (rr > rIn(x, z) || rr < S.plazaR + 3 || R() > .5 * mul || T.paveAt(x, z) > -1.6 || !ok(x, z)) continue;
    const u = R(); tree(u < .36 ? 'olive' : u < .6 ? 'cypress' : u < .7 ? 'fig' : u < .78 ? 'laurel' : u < .87 ? 'fruit' : u < .92 ? 'oak' : u < .96 ? 'stonepine' : 'poplar', x, z); // (Roy 06.11: figs, laurels and poplars too)
  }
}
// the paths the town's ambient crowd walks: its streets, rounds of the agora and the waterfront; idlers on the square
function planCrowd(ctx, S) {
  const cx = S.cx, cz = S.cz, R = PR.rng(hashStr(S.id) + 107), C = S.crowd;
  for (const st of S.streets || []) {
    let run = [];
    const flush = () => { if (run.length > 1) C.paths.push({ pts: run, w: st.w, loop: false }); run = []; };
    for (let i = 0; i < st.pts.length - 1; i++) { if (st.ok[i]) { if (!run.length) run.push(st.pts[i]); run.push(st.pts[i + 1]); } else flush(); }
    if (st.ring && run.length === st.pts.length) { C.paths.push({ pts: run, w: st.w, loop: true }); run = []; } else flush();
  }
  // round the agora, twice (an inner and an outer round), and along the roads through a village
  for (const f of [.45, .72]) { const n = 14, pts = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; pts.push([cx + Math.cos(a) * S.plazaR * f, cz + Math.sin(a) * S.plazaR * f]); } C.paths.push({ pts, w: 2.5, loop: true }); C.paths.push({ pts, w: 2.5, loop: true }); }
  if (!S.walled) for (const road of T.roads) {
    let run = [];
    for (const q of road.pts) { if (Math.hypot(q[0] - cx, q[1] - cz) < S.r * 1.1) run.push([q[0] + 2.2, q[1]]); else if (run.length) break; }
    if (run.length > 1) C.paths.push({ pts: run, w: 2 });
  }
  // Roy 04.11 (people standing in one another): the two idlers of a plaza spot stood .7 m from it at random angles, so whoever
  // rested on the spot (a townsman, the alchemist, Chiron...) had them in their body, and the two could share one place. Now they
  // stand IDLE_R off, on two sides of it, and none where a trade or another kept spot is (keptSpots); the same draws as before
  const kept = keptSpots(S, ctx), away = (x, z) => !kept.some((u) => Math.hypot(u.x - x, u.z - z) < IDLE_R) && !C.idle.some((u) => Math.hypot(u.x - x, u.z - z) < 1.2);
  for (const q of S.spots.plaza.slice(0, S.big === 3 ? 8 : 4)) {
    const a0 = R() * TAU, a1 = a0 + Math.PI * (.6 + R() * .8);
    for (const a of [a0, a1]) { const x = q.x + Math.cos(a) * IDLE_R, z = q.z + Math.sin(a) * IDLE_R; if (away(x, z)) C.idle.push({ x, z, ry: a + Math.PI }); }
  }
}
const IDLE_R = 1.5; // m from a plaza spot to the crowd's idlers round it

// ================================================================== farmland and hamlets
// Fields round every town and village outside its walls (Roy: "add farming areas around the cities"): a patchwork turned
// to the line of the nearest road, painted on the ground (terrain.js addField; nothing about the ground's height
// changes), with vines in rows, orchards and olive groves, low field walls, haystacks, a threshing floor, flocks in
// the pastures and a few workers. Planned last, after the caves, wild sites and far scenes, so it keeps clear of them.
// Nothing in a field is solid: she can walk through the crops, and nothing stands where a quest might want the ground.
const FIELD_KINDS = [['wheat', .26], ['barley', .1], ['green', .17], ['ploughed', .13], ['pasture', .1], ['vine', .1], ['orchard', .06], ['olive', .08]];
function pickField(R, coast) { let u = R(); for (const [k, w] of FIELD_KINDS) { const ww = coast && (k === 'wheat' || k === 'barley') ? w * .7 : w; if (u < ww) return k; u -= ww; } return 'fallow'; }
// stuck87: does a wall of half length hl along local x (turned by ry, as a prop) at (x, z) cross the first 44 m of a gates80 gate's
// way out (poi.js planExits, ctx.exitWays), within 4 m of it?
function acrossExit(ctx, x, z, ry, hl) {
  const ax = Math.cos(ry) * hl, az = -Math.sin(ry) * hl, L2 = 4 * (ax * ax + az * az) || 1;
  for (const q of ctx.exitWays || []) for (let d = 0; d <= 44; d += 2) {
    const px = q.x + q.ux * d - (x - ax), pz = q.z + q.uz * d - (z - az), t = Math.max(0, Math.min(1, (px * 2 * ax + pz * 2 * az) / L2));
    if (Math.hypot(px - 2 * ax * t, pz - 2 * az * t) < 4) return true;
  }
  return false;
}
function planFarmland(ctx, F) {
  // F: { id, cx, cz, rIn, rOut, coast, R } -> F.trees, F.herds, F.lots, F.paths, F.idle
  // square to the world grid and snapped to the ground's 2 m vertices, so the painted fields keep straight, crisp edges
  const R = F.R, ra = roadDir(F.cx, F.cz, 40), th = Math.round((ra ?? R() * TAU) / HP) * HP, c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th));
  const W = 15 + R() * 5, D = 21 + R() * 7, gap = 3, n = Math.ceil(F.rOut / Math.min(W, D)) + 1;
  F.trees = []; F.herds = []; F.lots = []; F.paths = []; F.idle = []; F.fields = [];
  const clear = (x, z, r) => !ctx.claimed(x, z, r) && !ctx.hitsLot(x, z, r, 1) && T.inWorld(x, z) && dryAt(x, z) != null && T.paveAt(x, z) < -1;
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const jitter = (R() - .5) * 4, lx = i * (W + gap) + (j % 2 ? W * .3 : 0), lz = j * (D + gap) + jitter;
    let x = Math.round((F.cx + lx * c - lz * s) / 2) * 2, z = Math.round((F.cz + lx * s + lz * c) / 2) * 2;
    const rr = Math.hypot(x - F.cx, z - F.cz);
    if ((!F.near && rr < F.rIn + Math.max(W, D) * .5) || rr > F.rOut || R() < .14) continue;
    let hw = Math.round((W / 2 - R() * 2) / 2) * 2, hd = Math.round((D / 2 - R() * 3) / 2) * 2;
    // every corner, edge and the middle must be clear farmland ground: dry, gentle, off the roads and away from anything
    // placed; round a village its nearest edge also keeps outside the houses' ring
    const fitsF = (x, z, hw, hd) => {
      if (F.near) { const dx = F.cx - x, dz = F.cz - z; if (Math.hypot(Math.max(0, Math.abs(dx * c + dz * s) - hw), Math.max(0, Math.abs(-dx * s + dz * c) - hd)) < F.rIn) return false; }
      let lo = Infinity, hi = -Infinity;
      for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const px = x + u * hw * c - v * hd * s, pz = z + u * hw * s + v * hd * c;
        if (!clear(px, pz, 2) || T.roadAt(px, pz) < 5.5) return false;
        const h = T.heightAt(px, pz); lo = Math.min(lo, h); hi = Math.max(hi, h);
        const b = T.biomeAt(px, pz, h); if (b === T.B.ROCK || b === T.B.SNOW || b === T.B.BEACH || b === T.B.MARSH || b === T.B.DARK || b === T.B.VOLCANIC) return false;
      }
      return hi - lo <= 5;
    };
    if (!fitsF(x, z, hw, hd)) {
      if (!F.near) continue;
      // next to a village's houses a field is cut short on the side toward them, so the fields come right up to it
      const su = Math.sign((x - F.cx) * c + (z - F.cz) * s) || 1, sv = Math.sign(-(x - F.cx) * s + (z - F.cz) * c) || 1;
      let cut = null;
      for (const [fu, fv] of [[.5, 1], [1, .5], [.5, .5]]) {
        const nhw = Math.max(4, Math.round(hw * fu / 2) * 2), nhd = Math.max(4, Math.round(hd * fv / 2) * 2), ou = (hw - nhw) * su, ov = (hd - nhd) * sv;
        const nx = x + ou * c - ov * s, nz = z + ou * s + ov * c;
        if (fitsF(nx, nz, nhw, nhd)) { cut = [nx, nz, nhw, nhd]; break; }
      }
      if (!cut) continue;
      [x, z, hw, hd] = cut;
    }
    const kind = pickField(R, F.coast), f = T.addField({ x, z, hw, hd, rot: th, kind, grass: kind === 'pasture' || kind === 'orchard' }); // an olive grove is bare tilled earth under its rows
    F.fields.push(f);
    ctx.addLot({ x, z, rad: Math.min(hw, hd), type: 'field' });
    const at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
    if (kind === 'vine') for (let u = -hw + 1.4; u < hw - .8; u += 2.8) for (let v = -hd + 1.3; v < hd - .8; v += 2.5) { const [px, pz] = at(u, v); F.trees.push({ k: 'vine', x: px, z: pz, ry: -th + HP, s: .9 + R() * .2, noCol: true }); }
    else if (kind === 'orchard' || kind === 'olive') { const st = kind === 'olive' ? 7.5 : 6; for (let u = -hw + st / 2; u < hw - 1; u += st) for (let v = -hd + st / 2; v < hd - 1; v += st) { const [px, pz] = at(u + (R() - .5), v + (R() - .5)); F.trees.push({ k: kind === 'olive' ? 'olive' : 'fruit', x: px, z: pz, s: .75 + R() * .25 }); } } // solid trunks (citykit plant)
    else if (kind === 'pasture' && R() < .7) F.herds.push({ x, z, hw: hw - 1, hd: hd - 1, rot: th, kind: R() < .6 ? 'sheep' : 'goat', n: 4 + Math.floor(R() * 6) });
    else if (kind === 'ploughed' && R() < .35) F.herds.push({ x, z, hw: hw * .5, hd: hd * .6, rot: th, kind: 'ox', n: 2 });
    else if ((kind === 'wheat' || kind === 'barley') && R() < .35) { const [px, pz] = at((R() - .5) * hw, (R() - .5) * hd); F.lots.push({ type: 'haystack', args: [1 + Math.floor(R() * 5)], x: px, z: pz, ry: R() * TAU, rad: 1.8 }); }
    // a dry-stone wall along one long side now and then, and a worker or two
    // (stuck87, Roy 11.11 "the gates ... currently it's blocked": no wall across the way out of a gates80 gate, its first 44 m; the
    // draws are made all the same, so nothing else in the fields moves)
    if (R() < .3) { const side = R() < .5 ? -1 : 1, [px, pz] = at(side * (hw + .9), 0), wl = Math.round(hd * 2 - 2), wa = 1 + Math.floor(R() * 5); if (!acrossExit(ctx, px, pz, -th + HP, wl / 2)) F.lots.push({ type: 'fieldWall', args: [wl, wa], x: px, z: pz, ry: -th + HP, rad: 1 }); }
    if (R() < .22) { const [ax, az] = at(-hw + 1, (R() - .5) * hd), [bx, bz] = at(hw - 1, (R() - .5) * hd); F.paths.push({ pts: [[ax, az], [bx, bz]], w: 1 }); }
    else if (R() < .15) { const [px, pz] = at((R() - .5) * hw, (R() - .5) * hd); F.idle.push({ x: px, z: pz, ry: R() * TAU }); }
  }
  // a threshing floor and a farmhouse or two by the fields
  for (let k = 0, nT = 0; k < 30 && nT < 1; k++) {
    const a = R() * TAU, d = F.rIn + 4 + R() * 20, x = F.cx + Math.cos(a) * d, z = F.cz + Math.sin(a) * d;
    if (!fits(ctx, x, z, 4.6, { road: 3, step: 1.5 })) continue;
    F.lots.push(addLot(ctx, null, { type: 'threshing', args: [1 + k], x, z, ry: R() * TAU, rad: 4.6, noCol: true })); nT++;
  }
  for (let k = 0, nF = 0; k < 30 && nF < (F.farms ?? 2); k++) {
    const a = R() * TAU, d = F.rIn + 10 + R() * (F.rOut - F.rIn - 10), x = F.cx + Math.cos(a) * d, z = F.cz + Math.sin(a) * d;
    if (!fits(ctx, x, z, 6.2, { road: 4, step: 2.4 }) || T.fieldAt(x, z)) continue;
    F.lots.push(addLot(ctx, null, { type: 'farmhouse', args: [1 + Math.floor(R() * 3)], x, z, ry: roadDir(x, z, 30) ?? R() * TAU, rad: 6.2 })); nF++;
  }
}
// Hamlets: a few small farms with a shrine, a well and a pen beside the roads between the towns (layout only: no
// waystone, no shops, nobody to talk to), each in its own ring of fields
function planHamlets(ctx, towns) {
  const R = PR.rng(4242), out = [], places = T.placeList.filter((p) => p.kind !== 'sea');
  for (const road of T.roads) {
    if (road.isle) continue; // (the starting island's roads: its two hamlets are its own, online/startisle)
    const P = road.pts; let run = 0;
    for (let i = 1; i < P.length && out.length < 14; i++) {
      run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (run < 420) continue;
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz) || 1, side = R() < .5 ? 1 : -1;
      const x = P[i][0] - dz / L * 24 * side, z = P[i][1] + dx / L * 24 * side;
      if (places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 260) || out.some((h) => Math.hypot(h.x - x, h.z - z) < 500)) continue;
      if (!groundOK(x, z, 14, 4) || ctx.claimed(x, z, 30) || ctx.hitsLot(x, z, 22, 2) || T.coastDist(x, z) < 30) continue;
      const b = T.biomeAt(x, z, T.heightAt(x, z)); if (b === T.B.ROCK || b === T.B.SNOW || b === T.B.DARK || b === T.B.VOLCANIC || b === T.B.MARSH) continue;
      out.push({ x, z }); run = 0;
    }
  }
  // BETA ONLINE (Roy 27.10: "the starting village needs to be next to Elaia"): the nearest hamlet above stands over a
  // kilometre out, so online one more is laid out just outside Elaia's wall, beside a road out of town (last, so the
  // ones above and their ids stay as they were; online/play.js onlineSpawn starts a new character there). The campaign's
  // world is unchanged.
  // Roy 05.11 (starting-island-brief.md): with the starting island on (startisle.js START_ISLE_ON), that hamlet is laid out on
  // the island instead (the same layout, the copy), with Skala, the island's harbour hamlet (its own plan); beside Elaia
  // nothing is laid out any more. The switch off brings the old start back exactly (online/startisle/index.js hamletSpots)
  if (isOnline()) {
    const SI = ctx.g.startIsle;
    // (the old spot is still found, not laid out: online/levels.js keeps the world's level curve anchored there, so the
    // levels round Elaia stay as they were for everyone; online/play.js onlineSpawn(g, T, { mainland: true }))
    if (SI?.on) { ctx.g.poiOldStart = startHamlet(ctx, towns, places, out); out.push(...SI.hamletSpots()); }
    else { const st = startHamlet(ctx, towns, places, out); if (st) out.push(st); }
  }
  const hamlets = out.map(({ x, z, start, id, isle, plan }, i) => {
    const H = { id: id || (start ? 'hamletStart' : 'hamlet' + i), start: !!start, isle: !!isle, cx: x, cz: z, r: 24, R: PR.rng(9001 + i * 17), lots: [], trees: [], crowd: { paths: [], idle: [] }, coast: false };
    const R2 = H.R, S = { R: R2, cx: x, cz: z, lots: H.lots };
    T.addFlat(x, z, 6, 10); ctx.g.world.chunks.reserve(x, z, 26);
    const n = 3 + Math.floor(R2() * 3);
    T.addTownGround({ x, z, R: 9, soft: 4 });
    if (plan) { plan(ctx, H, { put: (...a) => put(ctx, ...a), addLot: (l) => addLot(ctx, H, l), fits: (...a) => fits(ctx, ...a), roadDir }); return H; } // (a hamlet with a plan of its own: the island's Skala)
    // BETA ONLINE (Roy 27.10: "put the statue in the middle of the village, and show people praying to it"): the start
    // hamlet keeps its middle open, a small green (H.plaza) where online/statue.js stands the statue and its worshippers;
    // the houses, the well, the shrine, the trees and the standing villagers keep round it
    const plaza = start ? { x, z, r: 4.6 } : null;
    if (plaza) { ctx.addLot({ x, z, rad: plaza.r, type: 'plaza', cost: 0 }); H.plaza = plaza; }
    for (let k = 0; k < n; k++) { const u = R2(); put(ctx, S, u < .5 ? 'hut' : 'farmhouse', [1 + Math.floor(R2() * 3)], u < .5 ? 4.3 : 6.2, u < .5 ? 6 : 9, u < .5 ? 13 : 17, { tries: 30, step: 2.6, gap: .6 }); }
    put(ctx, S, 'well', [], 1.7, plaza ? 7.6 : 1, plaza ? 12 : 6, { road: 3 });
    put(ctx, S, 'shrine', [1 + Math.floor(R2() * 3)], 2, plaza ? 8 : 4, plaza ? 14 : 11, { road: 3, step: 2 });
    const pen = put(ctx, S, 'pen', null, 3.3, 10, 20, { lot: { noBuild: true } });
    if (pen) { for (const [lx, lz, a] of [[0, -2.1, 0], [-2.1, 0, HP], [2.1, 0, HP], [0, 2.1, 0]]) { const [dx, dz] = turn(lx, lz, pen.ry); H.lots.push({ type: 'fence', args: [4.2, 1 + k0()], x: pen.x + dx, z: pen.z + dz, ry: pen.ry + a, rad: 2.1, cost: .3 }); } H.herd = { x: pen.x, z: pen.z, hw: 1.5, hd: 1.5, rot: -pen.ry, kind: R2() < .5 ? 'goat' : 'sheep', n: 3 }; }
    for (let k = 0; k < 6; k++) { const a = R2() * TAU, d = 6 + R2() * (start ? 13 : 16), tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d; if (fits(ctx, tx, tz, 1.2, { road: 4 })) { H.trees.push({ k: R2() < .5 ? 'olive' : R2() < .6 ? 'cypress' : 'fruit', x: tx, z: tz }); ctx.addLot({ x: tx, z: tz, rad: 1.2, type: 'tree' }); } }
    if (start) startFence(ctx, H, x, z);
    for (let k = 0; k < 3; k++) { const a = R2() * TAU, d = plaza ? 7.4 : 4; H.crowd.idle.push({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, ry: a }); }
    function k0() { return Math.floor(R2() * 3); }
    return H;
  });
  void towns;
  return hamlets;
}
// BETA ONLINE (Roy 31.10: "the village must be nicely fenced"): a ring of the rustic post-and-rail fence (props.js makeFence,
// the pens' own) round the start hamlet, START_FENCE.r m out, open toward the road where she comes in (START_FENCE.gate rad
// either side of the way to it, poi.js roadDir), and broken wherever a house, the pen or a tree already stands on the line
// or the road comes too close (so nothing is cut through and no one is shut in). Each panel is a hamlet lot: built and solid
// (its footprint, props.js rect) like the pen's. H.fence keeps the ring for the tutorial (online/tutorial.js).
export const START_FENCE = { r: 23.5, panel: 4.2, gate: .19 };
function startFence(ctx, H, cx, cz) {
  const F = START_FENCE, n = Math.round(TAU * F.r / F.panel), gate = roadDir(cx, cz, F.r + 6);
  H.fence = { x: cx, z: cz, r: F.r, gate, panels: 0 };
  for (let i = 0; i < n; i++) {
    const a = (i + .5) / n * TAU, x = cx + Math.sin(a) * F.r, z = cz + Math.cos(a) * F.r;
    if (gate != null && Math.abs(Math.atan2(Math.sin(a - gate), Math.cos(a - gate))) < F.gate) continue; // the way in
    if (ctx.hitsLot(x, z, 1.4, .3) || T.roadAt(x, z) < 4.5 || !T.inWorld(x, z) || dryAt(x, z) == null) continue;
    H.lots.push({ type: 'fence', args: [TAU * F.r / n + .15, 1 + (i % 3)], x, z, ry: a, rad: 2.1, cost: .3, noPad: true });
    H.fence.panels++;
  }
}
// where the online start hamlet goes: beside a road that leaves Elaia, START_GAP-ish metres past its wall (the closest
// spot that passes, from START_GAP[0] out), 24-34 m off the road on firm, dry, gentle ground in no one else's way, with a
// dry walk from the road to it (so it is reached on foot), and not by the sea
const START_GAP = [55, 160];
function startHamlet(ctx, towns, places, out) {
  const S = towns.find((s) => s.id === 'elaia'), E = T.PLACES.elaia; if (!E) return null;
  const cx = S?.cx ?? E.x, cz = S?.cz ?? E.z, wall = S?.Rw || S?.r || E.r;
  const dry = (ax, az, bx, bz) => { for (let k = 0; k <= 12; k++) { const x = ax + (bx - ax) * k / 12, z = az + (bz - az) * k / 12, h = T.heightAt(x, z); if (T.waterAt(x, z, h, T.coastDist(x, z)) != null) return false; } return true; };
  let best = null;
  for (const road of T.roads) {
    if (road.spur) continue; // (a main road only: beside a hall's spur, terrain.js addRoad, the start, online/play.js onlineSpawn, which keeps off spurs, lands far from the hamlet)
    const P = road.pts;
    for (let i = 1; i < P.length; i++) {
      const d = Math.hypot(P[i][0] - cx, P[i][1] - cz), gap = d - wall; if (gap < START_GAP[0] || gap > START_GAP[1]) continue;
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], L = Math.hypot(dx, dz) || 1;
      for (const off of [26, 32]) for (const side of [1, -1]) {
        const x = P[i][0] - dz / L * off * side, z = P[i][1] + dx / L * off * side, dc = Math.hypot(x - cx, z - cz);
        if (dc - wall < START_GAP[0] || (best && dc >= best.d)) continue;
        if (places.some((p) => p.id !== 'elaia' && Math.hypot(p.x - x, p.z - z) < p.r + 120) || out.some((h) => Math.hypot(h.x - x, h.z - z) < 300)) continue;
        if (T.roadAt(x, z) < 16 || !groundOK(x, z, 14, 4) || ctx.claimed(x, z, 30) || ctx.hitsLot(x, z, 22, 2) || T.coastDist(x, z) < 40) continue;
        const b = T.biomeAt(x, z, T.heightAt(x, z)); if (b === T.B.ROCK || b === T.B.SNOW || b === T.B.DARK || b === T.B.VOLCANIC || b === T.B.MARSH) continue;
        if (!dry(P[i][0], P[i][1], x, z)) continue;
        best = { x, z, d: dc, start: true };
      }
    }
  }
  return best;
}
// distance from a point to the canal's centre line
function canalDist(c, x, z) {
  let best = Infinity;
  for (let i = 0; i < c.pts.length - 1; i++) {
    const [ax, az] = c.pts[i], [bx, bz] = c.pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return best;
}
// where segment AB crosses the canal: t along AB, or null
function canalCross(c, ax, az, bx, bz) {
  for (let i = 0; i < c.pts.length - 1; i++) { const r = segX(ax, az, bx, bz, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]); if (r) return r[0]; }
  return null;
}
function planCanal(ctx, S, R, kept) {
  const p = S.p, cx = S.cx, cz = S.cz, Rw = S.Rw, w = 6;
  let best = null;
  // Roy 28.10: a canal that left town through a gatehouse's side (Larisa, Thebai) put the road out of the gate into the
  // water, and opened the wall beside it. A line passing within 17 m of a gate (its 8 m half width, the canal's, a bank)
  // is the last choice, though one is still taken when every line does
  const nearGate = (x, z) => (S.gates || []).some((q) => Math.hypot(x - q.x, z - q.z) < 17);
  const tryLine = (pts) => {
    let bad = 0, gate = 0, lo = Infinity, hi = -Infinity;
    for (const [x, z] of pts) {
      if (!T.inWorld(x, z)) return;
      if (ctx.claimed(x, z, w / 2 + 2) || kept(x, z, w / 2 + 3) || Math.hypot(x - cx, z - cz) < S.plazaR + 6) bad++;
      if (nearGate(x, z)) gate++;
      const h = T.heightAt(x, z); if (Math.hypot(x - cx, z - cz) < Rw) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    }
    const score = bad * 100 + gate * 60 + (hi - lo) * 4;
    if (!best || score < best.score) best = { score, bad, steep: hi - lo >= 25, pts };
  };
  if (S.home) {
    // Elaia: from a basin near the square straight out to the harbour, beside V's house rather than through it
    const sea = Math.atan2(p.dock ? p.dock.x - cx : 1, p.dock ? p.dock.z - cz : 0);
    const ux = Math.sin(sea), uz = Math.cos(sea);
    for (const lat of [30, -30, 36, -36, 24, -24, 42, -42]) {
      const pts = []; let x = cx - uz * lat - ux * 4, z = cz + ux * lat - uz * 4;
      for (let k = 0; k < 40; k++) { pts.push([x, z]); if (T.coastDist(x, z) < -10) break; x += ux * 7; z += uz * 7; }
      if (T.coastDist(x, z) < -10) tryLine(pts);
    }
  } else {
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI, ux = Math.cos(a), uz = Math.sin(a);
      for (const lat of [-.42, .42, -.3, .3]) {
        const ox = cx - uz * lat * Rw, oz = cz + ux * lat * Rw, pts = [];
        for (let d = -Rw * 1.12; d <= Rw * 1.12; d += 7) { const bend = Math.sin(d / Rw * 2.2 + k) * 6; pts.push([ox + ux * d - uz * bend, oz + uz * d + ux * bend]); }
        tryLine(pts);
      }
    }
  }
  if (!best || best.bad || best.steep) return null;
  let pts = best.pts;
  // flow downhill: the higher end first; the surface sits a metre and a bit under the lowest bank downstream
  const hs = pts.map(([x, z]) => T.heightAt(x, z));
  if (!S.home && hs[0] < hs[hs.length - 1]) { pts = pts.slice().reverse(); hs.reverse(); }
  const level = new Array(pts.length); let run = Infinity;
  for (let i = 0; i < pts.length; i++) { let m = hs[i]; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < pts.length) m = Math.min(m, hs[j]); } run = Math.min(run, m - 1.15); level[i] = S.home ? 0 : Math.max(.2, run); }
  T.addCanal('canal_' + p.id, pts, w, level);
  const c = { pts, w, level, paveSegs: [] };
  for (let i = 0; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - cx, pts[i][1] - cz) < Rw - 2) c.paveSegs.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1], w: w + 5 });
  c.pave = c.paveSegs[0] || { x: cx, z: cz, r: 0 };
  S.canal = c;
  return c;
}
function planCanalWorks(ctx, S, c, streets, R) {
  const g = ctx.g, cx = S.cx, cz = S.cz, bridges = [];
  // a bridge wherever a paved street crosses. Roy 28.10 ("roads that end at water"): the street's paving stops short of the
  // water where the bank is low or wet (segOK), and that used to cost the bridge, so the street ran to the canal and
  // ended there. Now a street paved within two stretches on BOTH sides gets its bridge, and the stretches between are
  // paved onto it (a ring street or the wall lane wraps round)
  const bridgeAt = (ax, az, bx, bz, w, level, i) => {
    const r = segX(ax, az, bx, bz, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]); if (!r) return null;
    const X = [ax + (bx - ax) * r[0], az + (bz - az) * r[0]];
    if (bridges.some((b) => Math.hypot(b.x - X[0], b.z - X[1]) < 14)) return null;
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const cdx = c.pts[i + 1][0] - c.pts[i][0], cdz = c.pts[i + 1][1] - c.pts[i][1], cl = Math.hypot(cdx, cdz) || 1;
    const sin = Math.abs(ux * cdz / cl - uz * cdx / cl), len = Math.min(24, c.w / Math.max(.45, sin) + 7);
    const b = { x: X[0], z: X[1], ux, uz, len, w: Math.min(w, 5.5), level, sin: Math.max(.45, sin) }; bridges.push(b); return b;
  };
  for (const st of streets) {
    const n = st.ok.length, loop = !!(st.ring || st.wallLane), at = (j) => (loop ? st.ok[((j % n) + n) % n] : j >= 0 && j < n && st.ok[j]);
    for (let k = 0; k < st.pts.length - 1; k++) {
      const [ax, az] = st.pts[k], [bx, bz] = st.pts[k + 1];
      let lo = 0, hi = 0; for (let d = 0; d <= 2 && !lo; d++) if (at(k - d)) lo = d || .5; for (let d = 0; d <= 2 && !hi; d++) if (at(k + d)) hi = d || .5;
      if (!lo || !hi) continue;
      for (let i = 0; i < c.pts.length - 1; i++) {
        const X = segX(ax, az, bx, bz, c.pts[i][0], c.pts[i][1], c.pts[i + 1][0], c.pts[i + 1][1]);
        if (!X || Math.hypot(ax + (bx - ax) * X[0] - cx, az + (bz - az) * X[0] - cz) > S.Rw - 3) continue;
        if (!bridgeAt(ax, az, bx, bz, st.w, c.level[i], i)) continue;
        for (let j = k - Math.floor(lo); j <= k + Math.floor(hi); j++) { const m = loop ? ((j % n) + n) % n : j; if (m < 0 || m >= n || st.ok[m]) continue; const [px, pz] = st.pts[m], [qx, qz] = st.pts[m + 1]; T.addPave({ ax: px, az: pz, bx: qx, bz: qz, w: st.w }); }
      }
    }
  }
  // and where a main road crosses it outside the walls (the canal runs on a little past them; the road bridges of
  // planRoadBridges are only over the rivers terrain.js knows of, not the towns' canals)
  for (const road of T.roads) for (let k = 0; k < road.pts.length - 1; k++) {
    const [ax, az] = road.pts[k], [bx, bz] = road.pts[k + 1];
    if (Math.min(Math.hypot(ax - cx, az - cz), Math.hypot(bx - cx, bz - cz)) > S.Rw * 1.4) continue;
    for (let i = 0; i < c.pts.length - 1; i++) bridgeAt(ax, az, bx, bz, 6.5, c.level[i], i);
  }
  for (const b of bridges) {
    const hA = T.heightAt(b.x - b.ux * b.len / 2, b.z - b.uz * b.len / 2), hB = T.heightAt(b.x + b.ux * b.len / 2, b.z + b.uz * b.len / 2);
    // (stuck87, Roy 11.11: the parapets end just past the water's edges, the deck's far corner included where it crosses at a slant,
    // its shoulders included, so a street along the quay crosses the bridge's end on the level)
    addBridge(ctx, S, b.x, b.z, b.ux, b.uz, b.len, b.w, hA, hB, Math.max(.5, b.level + 1.9 - (hA + hB) / 2), Math.min(hA, hB) - b.level + 2.2, (c.w / 2 + .4) / b.sin + (b.w / 2 + 1.25 + PR.BRIDGE_APRON.side) * Math.sqrt(1 - b.sin * b.sin) / b.sin);
  }
  // (stuck87: a water gate whose landings would run into a street's bridge over the canal keeps its portcullis down, as before)
  const overlaps = (b, d) => { // (any of the bridge's deck, aprons and shoulders inside the gate's deck, with half a metre to spare)
    for (let t = -b.len / 2 - 3; t <= b.len / 2 + 3; t += .5) for (const o of [-1, 0, 1]) {
      const x = b.x + b.ux * t - b.uz * o * (b.w / 2 + 1.25), z = b.z + b.uz * t + b.ux * o * (b.w / 2 + 1.25), dx = x - d.x, dz = z - d.z;
      if (Math.abs(dx * d.c + dz * d.s) < d.hw + .5 && Math.abs(-dx * d.s + dz * d.c) < d.hd + .5) return true;
    }
    return false;
  };
  for (const q of S.waterGates || []) if (bridges.some((b) => overlaps(b, q.deck))) { q.lot.args[2] = 1; q.deck.off = true; }
  // quays: stone banks along both sides inside the walls, broken where a bridge lands
  for (let i = 0; i < c.pts.length - 1; i++) {
    const [ax, az] = c.pts[i], [bx, bz] = c.pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (Math.hypot(mx - cx, mz - cz) > S.Rw - 4) continue;
    for (const side of [1, -1]) {
      const x = mx - uz * (c.w / 2 + .15) * side, z = mz + ux * (c.w / 2 + .15) * side;
      if (bridges.some((b) => Math.hypot(b.x - x, b.z - z) < b.len / 2 + 1)) continue;
      addLot(ctx, S, { type: 'quay', args: [Math.round(L + 1), 3], x, z, ry: ryAlong(uz * side, -ux * side), rad: 1, noPad: true, noReserve: true, noCol: true, cost: COST.quay });
    }
  }
  void g; void R;
}
// Stone bridges over the rivers, one per road crossing (terrain.js leaves the river bed under the crossing open)
function planRoadBridges(ctx) {
  const g = ctx.g; let n = 0;
  for (const road of T.roads) for (const sp of road.spans || []) {
    const A0 = road.pts[sp.a], B0 = road.pts[sp.b];
    let ux = B0[0] - A0[0], uz = B0[1] - A0[1]; const L0 = Math.hypot(ux, uz) || 1; ux /= L0; uz /= L0;
    // trim each end to 5 m beyond the water's edge
    const wet = (d) => { const x = A0[0] + ux * d, z = A0[1] + uz * d, h = T.heightAt(x, z), sd = T.coastDist(x, z); return T.waterAt(x, z, h, sd) != null; };
    let d0 = 0; while (d0 < L0 && !wet(d0)) d0 += .5;
    let d1 = L0; while (d1 > d0 && !wet(d1)) d1 -= .5;
    if (d1 <= d0) continue;
    d0 = Math.max(0, d0 - 5); d1 = Math.min(L0, d1 + 5);
    const len = d1 - d0, mx = A0[0] + ux * (d0 + d1) / 2, mz = A0[1] + uz * (d0 + d1) / 2;
    const hA = T.heightAt(A0[0] + ux * d0, A0[1] + uz * d0), hB = T.heightAt(A0[0] + ux * d1, A0[1] + uz * d1);
    const S = { lots: [] };
    addBridge(ctx, S, mx, mz, ux, uz, len, 5, hA, hB, Math.max(.6, sp.level + 2.2 - (hA + hB) / 2), Math.min(hA, hB) - sp.level + 3.5);
    addFeature(g, 'bridge_' + n++, S.lots, { r: 150 });
  }
  return n;
}
// the deck's top along the bridge (the same curve makeStoneBridge builds)
// (pl: a canal bridge's parapet half length, stuck87: its arch rises between the parapets only, the deck past them runs straight from
// the bank's height at one end to the other's, level with the streets along the quays)
function deckY(len, hA, hB, rise, z, pl = len / 2) { const t = Math.max(-.5, Math.min(.5, z / len)), u = Math.max(-.5, Math.min(.5, z / (2 * pl))); return hA + (hB - hA) * (t + .5) + rise * (1 - 4 * u * u); }
// a stone bridge whose deck the ground query walks on (terrain deck), from A = centre - u*len/2 to B
// (pl: where the parapets end, from the middle; props.js makeStoneBridge. Past them the deck is paved out to the parapets' outer faces
// and walked that wide, stuck87)
function addBridge(ctx, S, x, z, ux, uz, len, w, hA, hB, rise, depth, pl) {
  const ry = ryAlong(ux, uz), L = +len.toFixed(1), a = [L, +w.toFixed(1), +hA.toFixed(2), +hB.toFixed(2), +rise.toFixed(2), +Math.max(3, depth).toFixed(1)];
  const P = pl != null && pl < L / 2 - .05 ? +pl.toFixed(2) : null; if (P != null) a.push(P);
  const lot = addLot(ctx, S, { type: 'stoneBridge', args: a, x, z, y: 0, ry, rad: 3, noPad: true, noReserve: true, cost: COST.stoneBridge });
  if (P == null) T.addDeck({ x, z, hw: a[1] / 2 + .3, hd: L / 2, rot: -ry, y: (lz) => deckY(L, a[2], a[3], a[4], lz) });
  else { // (past the parapets: paved out to their outer faces, w/2 + 1.25, then the sloping shoulders, PR.BRIDGE_APRON.side)
    const Wo = a[1] / 2 + 1.25, SD = PR.BRIDGE_APRON.side;
    T.addDeck({ x, z, hw: Wo + SD, hd: L / 2, rot: -ry, y: (lz, lx) => (Math.abs(lz) > P ? deckY(L, a[2], a[3], a[4], lz, P) - PR.BRIDGE_APRON.k * Math.max(0, Math.abs(lx) - Wo) : Math.abs(lx) <= a[1] / 2 + .3 ? deckY(L, a[2], a[3], a[4], lz, P) : null) });
  }
  // stuck87 (Roy 11.11): the paved apron on from each end (props.js makeStoneBridge, as wide as the flared end, w/2 + .75): where the
  // bank beside the road falls away from the deck's end it is a ramp onto the deck, where the ground is higher the ground wins
  const AL = PR.BRIDGE_APRON.len;
  for (const e of [-1, 1]) {
    const y0 = deckY(L, a[2], a[3], a[4], e * L / 2, P ?? L / 2);
    T.addDeck({ x: x + ux * e * (L / 2 + AL / 2), z: z + uz * e * (L / 2 + AL / 2), hw: a[1] / 2 + (P == null ? .75 : 1.25), hd: AL / 2, rot: -ry, y: (lz) => PR.bridgeApronY(y0, Math.max(0, Math.min(AL, AL / 2 + e * lz))) });
  }
  for (let d = -L / 2; d <= L / 2; d += 3) ctx.addLot({ x: x + ux * d, z: z + uz * d, rad: a[1] / 2 + .5, type: 'bridge-block' });
  return lot;
}
function planRoadside(ctx, S) {
  const p = S.p, rs = S.Rw ? S.Rw + 14 : Math.max(S.plazaR + 12, p.r * .85), cross = [];
  for (const road of T.roads) {
    const P = road.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const d0 = Math.hypot(P[i][0] - S.cx, P[i][1] - S.cz), d1 = Math.hypot(P[i + 1][0] - S.cx, P[i + 1][1] - S.cz);
      if (Math.min(d0, d1) > p.r * 1.3) continue;
      // lamps along the road inside town
      if (S.big >= 2 && d0 > S.plazaR + 5 && d0 < p.r * .8 && i % 2 === 0 && (S.roadLamps = (S.roadLamps || 0)) < (S.big === 3 ? 10 : 5)) {
        const dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1], L = Math.hypot(dx, dz) || 1, side = i % 4 ? 1 : -1;
        const x = P[i][0] + dz / L * 3.8 * side, z = P[i][1] - dx / L * 3.8 * side;
        if (fits(ctx, x, z, .7, { road: 2.2, noGround: true, gap: 2 })) { addLot(ctx, S, { type: 'lampPost', args: [S.big === 3 ? 1 : 0], x, z, ry: Math.atan2(dx, dz) + HP * side, rad: .7, noPad: true, lampR: 15 }); S.roadLamps++; }
      }
      if ((d0 - rs) * (d1 - rs) > 0) continue;
      const t = (rs - d0) / (d1 - d0), x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      if (cross.some((c) => Math.hypot(c[0] - x, c[1] - z) < 25)) continue;
      let dx = P[i + 1][0] - P[i][0], dz = P[i + 1][1] - P[i][1]; if (d1 < d0) { dx = -dx; dz = -dz; }
      cross.push([x, z, Math.atan2(dx, dz)]);
    }
  }
  for (const [x, z, a] of cross) for (const side of [1, -1]) {
    const sx = x + Math.cos(a) * 3.9 * side, sz = z - Math.sin(a) * 3.9 * side;
    if (!fits(ctx, sx, sz, .9, { road: 1.8, noGround: true })) continue;
    addLot(ctx, S, { type: 'signpost', args: [[+(a - HP).toFixed(2), +(a + HP).toFixed(2)]], x: sx, z: sz, ry: 0, rad: .9, noPad: true });
    break;
  }
}
function planDock(ctx, S) {
  const g = ctx.g, p = S.p, d = p.dock, ang = d.ang, sx = Math.sin(ang), sz = Math.cos(ang);
  let x = d.x, z = d.z;
  for (let k = 0; k < 60 && T.heightAt(x, z) < -.15; k++) { x -= sx * 1.5; z -= sz * 1.5; }
  const rx = x - sx * 1.5, rz = z - sz * 1.5;
  let len = 6; while (len < 22 && T.heightAt(rx + sx * len, rz + sz * len) > -2.6) len += 1;
  len = Math.max(10, Math.min(22, len + 3));
  const DW = 4.8; // round 33 (SHIP agent, Roy): the pier twice as wide (ferry.js SHIP.pierW is its half)
  const lot = addLot(ctx, S, { type: 'dock', args: [len, DW], x: rx, z: rz, ry: ang, y: 0, rad: 2, noPad: true, noReserve: true, lampR: 14 });
  const [mx, mz] = turn(DW / 2 + 1.25, len - 3, ang), [tx, tz] = turn(0, len - 1, ang), [cx, cz] = turn(0, len / 2, ang);
  g.docks.push({ place: p.id, x: rx + tx, z: rz + tz, ang, moor: { x: rx + mx, z: rz + mz }, name: p.name, len,
    deck: { x: rx + cx, z: rz + cz, hw: DW / 2, hd: len / 2, rot: -ang, y: .5 } });
  { const dk = g.docks[g.docks.length - 1]; dk.ferry = ferryBerth(g, dk, (l) => ctx.addLot(l)); } // ferry.js: her ship's berth
  for (let s = 1; s < len; s += 2.4) for (const k of [-1.2, 1.2]) { const [ax, az] = turn(k, s, ang); g.world.addSurface(rx + ax, rz + az, 1.5, 'wood'); }
  g.world.chunks.reserve(rx + cx, rz + cz, len / 2 + 2);
  S.spots.shore = { x: rx - sx * 2.2, z: rz - sz * 2.2, ry: ang };
  S.dockLot = lot;
}

// ================================================================== landmarks, islands and wild sites
const LANDMARKS = {
  library: { type: 'library', rad: 10, pad: 11 },
  labyrinth: { type: 'labyrinthEntrance', rad: 17, pad: 18, oz: -7 },
  olympus: { type: 'olympusTemple', rad: 18, pad: 20 },
  hesperides: { type: 'goldenTree', rad: 8, pad: 9 },
  omphalos: { type: 'omphalos', rad: 5, pad: 6.5 },
};
function planLandmark(ctx, id) {
  const g = ctx.g, p = T.PLACES[id], L0 = LANDMARKS[id]; if (!p) return;
  if (ctx.claimed(p.x, p.z, 4)) { g.landmarks[id] = { id, x: p.x, z: p.z, claimed: true }; return; }
  const ry = roadDir(p.x, p.z, 26) ?? (p.seaDir ?? 0);
  const [ox, oz] = turn(0, L0.oz || 0, ry);
  T.addFlat(p.x + ox, p.z + oz, L0.pad, 14, Math.max(1.4, T.heightAt(p.x, p.z)));
  const lot = addLot(ctx, null, { type: L0.type, args: [], x: p.x, z: p.z, ry, rad: L0.rad, noPad: true, lampR: 18, lampI: 2.8 });
  const rec = g.landmarks[id] = { id, x: p.x, z: p.z, ry, type: L0.type, prop: null, lot };
  lot.onBuild = (pp) => { rec.prop = pp; }; lot.onDispose = () => { rec.prop = null; };
  if (id === 'olympus' || id === 'library') g.world.addSurface(p.x + ox, p.z + oz, L0.pad - 1, 'marble');
  addFeature(g, 'lm_' + id, [lot], { r: 140 });
}
// The Last Island: a garden of people turned to stone around a ruined temple.
function planGorgon(ctx) {
  const g = ctx.g, p = T.PLACES.gorgon; if (!p) return;
  const R = PR.rng(808), lots = [];
  if (!ctx.claimed(p.x, p.z, 12)) {
    T.addFlat(p.x, p.z, 11, 10, Math.max(1.4, T.heightAt(p.x, p.z)));
    lots.push(addLot(ctx, null, { type: 'ruinedTemple', args: [3, true], x: p.x, z: p.z, ry: p.seaDir ?? 0, rad: 12, noPad: true }));
  }
  const statues = [];
  for (let i = 0; i < 30; i++) {
    const a = R() * TAU, d = 14 + Math.sqrt(R()) * 34, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (!fits(ctx, x, z, 1.1, { road: 0, step: 3, gap: 1.5 })) continue;
    const pose = Math.floor(R() * 8), seed = 1 + Math.floor(R() * 2);
    const flee = pose === 2;
    const ry = faceTo(x, z, p.x, p.z) + (flee ? Math.PI : 0) + (R() - .5) * .8;
    statues.push(addLot(ctx, null, { type: 'petrified', args: [seed, pose, null], x, z, ry, rad: 1.1, pad: 1.4, fall: 2 }));
  }
  if (lots.length) addFeature(g, 'lm_gorgon', lots, { r: 130 });
  clusterFeatures(g, 'gorgon_st', statues, 4);
  g.landmarks.gorgon = { id: 'gorgon', x: p.x, z: p.z, ry: p.seaDir ?? 0, type: 'ruinedTemple', lot: lots[0] || null };
}
// The Island of No Return: two ruined temples, broken statues and a wreck on the shore.
function planNoReturn(ctx) {
  const g = ctx.g, p = T.PLACES.noreturn; if (!p) return;
  const R = PR.rng(909), lots = [];
  for (const [ox, oz, s] of [[0, 0, 5], [26, -18, 9]]) {
    const sp = spotNear(ctx, p.x + ox, p.z + oz, 12, { road: 0, step: 4, d1: 40 }); if (!sp) continue;
    T.addFlat(sp[0], sp[1], 11, 10, Math.max(1.4, T.heightAt(sp[0], sp[1])));
    lots.push(addLot(ctx, null, { type: 'ruinedTemple', args: [s, false], x: sp[0], z: sp[1], ry: (p.seaDir ?? 0) + R() * .6, rad: 12, noPad: true }));
  }
  for (let i = 0; i < 10; i++) {
    const a = R() * TAU, d = 8 + R() * 30, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
    if (!fits(ctx, x, z, 1.1, { road: 0, step: 3 })) continue;
    lots.push(addLot(ctx, null, { type: 'petrified', args: [3 + Math.floor(R() * 3), [5, 3, 0, 6][i % 4], i % 3 ? (i % 2 ? 'head' : 'arm') : null], x, z, ry: R() * TAU, rad: 1.1, pad: 1.4, fall: 2 }));
  }
  // the wreck lies where the beach meets the sea, near the island's landing
  if (p.dock) {
    const sx = Math.sin(p.dock.ang), sz = Math.cos(p.dock.ang);
    let x = p.dock.x + Math.cos(p.dock.ang) * 26, z = p.dock.z - Math.sin(p.dock.ang) * 26;
    for (let k = 0; k < 60 && T.heightAt(x, z) < .1; k++) { x -= sx * 1.5; z -= sz * 1.5; }
    lots.push(addLot(ctx, null, { type: 'wreck', args: [1], x: x + sx * .5, z: z + sz * .5, ry: p.dock.ang + 1.2, y: Math.max(0, T.heightAt(x, z)) - .1, rad: 5, noPad: true }));
  }
  clusterFeatures(g, 'noreturn', lots, 7);
  g.landmarks.noreturn = { id: 'noreturn', x: p.x, z: p.z, type: 'ruins' };
}
// Relics: three legendary pieces of gear wait in guarded chests at the far places of the myths
// (the Gorgon's island, the Hesperides' garden with Ladon's brood, the temple on Olympus).
const RELICS = [
  { id: 'relic_talaria', at: 'gorgon', d0: 14, items: [['talaria', 1]], level: 20, guards: [{ type: 'stoneSoldier', n: 2 }, { type: 'serpent', n: 1, elite: true }] },
  { id: 'relic_lion', at: 'hesperides', d0: 11, items: [['nemean_pelt', 1]], level: 23, guards: [{ type: 'serpent', n: 2 }, { type: 'serpent', n: 1, elite: true }] },
  { id: 'relic_achilles', at: 'olympus', d0: 22, items: [['achilles_helm', 1]], level: 26, guards: [{ type: 'stoneSoldier', n: 3 }, { type: 'cyclops', n: 1, elite: true }] },
];
function planRelics(ctx) {
  const g = ctx.g;
  for (const R of RELICS) {
    const p = T.PLACES[R.at]; if (!p) continue;
    const sp = spotNear(ctx, p.x, p.z, 1.4, { road: 3, step: 2, d0: R.d0, d1: R.d0 + 40 }); if (!sp) continue;
    g.addChest({ id: R.id, x: sp[0], z: sp[1], rarity: 'legendary', items: R.items, guards: R.guards.map((x) => ({ ...x, level: R.level })) });
  }
}
// Caves: rock mounds with a dark mouth; each leads into a candle-lit tunnel (interiors.js). The owner walked a long way and
// never met one, so now there are many and they are easy to find: one every ~600 m of road (a torch-lit cairn with a
// ram's skull at the verge, the mouth turned to the road 11-25 m off it), and more out in the hills and the rugged country.
// Every cave shows on the minimap while she is near it (maps.js) and on the world map once she has passed it.
// Roy (round 22): Damalis' den, a cave of its own for the giants' quest (giants.js), with a mouth three times any other's.
// It lies 260-380 m from where the giants will stand (giants.js findSite, from where the story has her see them), on the
// far side from the road when it can, on dry ground with no water or cliff on the straight way back: she drags the haunch
// home over it. Planned first, so the other caves keep their distance. g.giantsSite0 tells giants.js where that was.
const DEN_S = 3, DEN_LV = 46;
function planDen(ctx, free, make) {
  const g = ctx.g; let s = null;
  try { const w = g.story?.giantsWatch?.(); s = w && findSite(w.at, w.ahead); } catch (e) { console.warn('poi: no ground for the giants', e); }
  if (!s) return null;
  g.giantsSite0 = { x: s.x, z: s.z, a: s.a };
  const S = DEN_S, R = PR.rng(7311);
  // the way home: the straight line to the giants, sampled every ~6 m
  const path = (x, z) => {
    const d = Math.hypot(x - s.x, z - s.z), n = Math.ceil(d / 6); let hp = T.heightAt(x, z), worst = 0;
    for (let i = 1; i <= n; i++) {
      const k = i / n, px = x + (s.x - x) * k, pz = z + (s.z - z) * k, h = T.heightAt(px, pz);
      if (T.waterLevelAt(px, pz) > .01 && h < (T.waterLevelAt(px, pz) ?? 0) + .3) return null;
      if (T.coastDist(px, pz) < 8 || !T.inWorld(px, pz)) return null;
      worst = Math.max(worst, Math.abs(h - hp) / (d / n)); hp = h;
    }
    return worst < .55 ? worst : null;
  };
  // the mouth looks back toward the giants (give or take), over flat ground, a big hill rising behind it
  const hillAt = (x, z, ry) => {
    const base = T.heightAt(x, z);
    for (const u of [-9, -4.5, 0, 4.5, 9]) for (const v of [6, 10, 15, 21]) { const [dx, dz] = turn(u, v, ry); if (Math.abs(T.heightAt(x + dx, z + dz) - base) > 1.6) return null; }
    const Rh = 30 + T.hash2(x, z) * 6, back = Rh * .5 + 2 * (S - 1), near = T.placeList.filter((p) => p.kind !== 'sea' && Math.hypot(p.x - x, p.z - z) < p.r + 30 + Rh * 2);
    for (let u = -Rh * 1.3; u <= Rh * 1.3; u += 6) for (let v = -back - Rh; v <= 8; v += 6) {
      if (Math.hypot(u / (Rh * 1.3), (v + back) / Rh) > 1.05 && v < -12) continue;
      const [dx, dz] = turn(u, v, ry), px = x + dx, pz = z + dz;
      if (!T.inWorld(px, pz) || T.waterLevelAt(px, pz) > .01 || T.coastDist(px, pz) < 20 || T.roadAt(px, pz) < 10 || T.deckAt(px, pz, true) != null) return null;
      if (near.some((p) => Math.hypot(p.x - px, p.z - pz) < p.r + 30) || ctx.claimed(px, pz, 2) || ctx.hitsLot(px, pz, 1, 2)) return null;
    }
    return { base, H: 15 + T.hash2(z, x) * 3, Rh };
  };
  let best = null;
  for (let i = 0; i < 260; i++) {
    const far = i < 160, a = far ? s.a + (R() - .5) * 2.4 : R() * TAU, d = 260 + R() * 120; // beyond them first, then anywhere round
    const x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
    if (free(x, z, 26, 0) == null || !groundOK(x, z, 9, 3)) continue;
    const wst = path(x, z); if (wst == null) continue;
    const back = Math.atan2(s.x - x, s.z - z), ry = back + (R() - .5) * .8, hill = hillAt(x, z, ry); if (!hill) continue;
    const sc = -wst * 40 - Math.abs(d - 310) * .05 - (far ? 0 : 6) - Math.abs(wrapA(ry - back)) * 3;
    if (!best || sc > best.sc) best = { x, z, ry, hill, sc };
    if (far && best && i > 30 && best.sc > -9) break; // good enough
  }
  if (!best) return null;
  const { x, z, ry, hill } = best, lots = [];
  // two skull cairns with torches flank the way in, twice a roadside one's size
  for (const sx of [-1, 1]) {
    const [dx, dz] = turn(sx * 9.5, 1.5 * S + 9, ry), vx = x + dx, vz = z + dz;
    lots.push(addLot(ctx, null, { type: 'caveMarker', args: [sx > 0 ? 1 : 3], x: vx, z: vz, ry: ry + sx * .25, rad: 1.8, s: 2.1, lampR: 14, lampI: 2.6, noPad: true }));
  }
  { const [dx, dz] = turn(0, 1.5 * S + 7, ry); g.world.chunks.reserve(x + dx, z + dz, 12); } // no trees in the yard before the mouth
  return make(x, z, ry, 3, lots, false, hill, { S, id: 'den', seed: 977, den: true, minLv: DEN_LV, name: L('מאורת דמאליס', "Damalis' Den") });
}
const CAVE_BIOMES = new Set([T.B.ROCK, T.B.SCRUB, T.B.PINE, T.B.FOREST, T.B.MEADOW, T.B.OLIVE, T.B.DARK, T.B.VOLCANIC, T.B.HEROES]);
function planCaves(ctx) {
  const g = ctx.g, R = PR.rng(5151), H = T.HALF, B = T.B;
  g.caves = [];
  const free = (x, z, road, gap) => {
    if (!T.inWorld(x, z) || T.coastDist(x, z) < 45 || T.roadAt(x, z) < road) return null;
    if (T.placeList.some((p) => p.kind !== 'sea' && Math.hypot(p.x - x, p.z - z) < p.r + 90)) return null;
    if (ctx.claimed(x, z, 20) || ctx.hitsLot(x, z, 12, 10) || g.caves.some((c) => Math.hypot(c.x - x, c.z - z) < gap)) return null;
    const h = T.heightAt(x, z); if (h < 2.5) return null;
    const b = T.biomeAt(x, z, h, 0, T.coastDist(x, z));
    return CAVE_BIOMES.has(b) && groundOK(x, z, 4.5, 3.5) ? b : null;
  };
  // Roy (round 19): caves stood alone on flat ground; each now opens at the foot of a hill (terrain.js addCaveHill) that
  // rises behind it, higher where the land does not already climb there. The hill's ground must be clear of water,
  // roads, towns, bridges and other lots; a smaller hill is tried before the spot is given up
  const hillFor = (x, z, ry, reach = 16) => {
    const base = T.heightAt(x, z);
    // and the mouth looks out over open ground, not into a bank a few steps away
    for (const u of [-2.5, 0, 2.5]) for (const w of [4.5, 7, 10]) { const [dx, dz] = turn(u, w, ry); if (T.heightAt(x + dx, z + dz) - base > 1.2) return null; }
    // nor over a drop: she walks up to it from the road (or from 16 m out) without a cliff in the way
    let hp = base; for (let w = 4.4; w <= reach; w++) { const [dx, dz] = turn(0, w, ry), h = T.heightAt(x + dx, z + dz); if (hp - h > .7 || base - h > (w - 3.4) * .45 + .5) return null; hp = h; }
    for (const k of [1, .75]) {
      const Rh = (14 + T.hash2(x, z) * 5) * k, back = Rh * .5, [bx, bz] = turn(0, -back, ry), rise = Math.max(0, T.heightAt(x + bx, z + bz) - base);
      let ok = true;
      for (let u = -Rh * 1.3; u <= Rh * 1.3 && ok; u += 3.5) for (let w = -back - Rh; w <= 3 && ok; w += 3.5) {
        if (Math.hypot(u / (Rh * 1.3), (w + back) / Rh) > 1.05) continue;
        const [dx, dz] = turn(u, w, ry), px = x + dx, pz = z + dz;
        if (!T.inWorld(px, pz) || T.waterLevelAt(px, pz) > .01 || T.coastDist(px, pz) < 14 || T.roadAt(px, pz) < 6 || T.deckAt(px, pz, true) != null) ok = false;
        else if (T.placeList.some((p) => p.kind !== 'sea' && Math.hypot(p.x - px, p.z - pz) < p.r + 25) || ctx.claimed(px, pz, 2) || ctx.hitsLot(px, pz, 1, 1)) ok = false;
      }
      if (ok) return { base, H: Math.max(3.5, Math.min(11, (8.5 + T.hash2(z, x) * 3) * k - rise * .7)), Rh };
    }
    return null;
  };
  // o.S scales the mouth (Damalis' den: 3); o.id, o.name, o.minLv, o.den for a cave of the story's own
  const make = (x, z, ry, variant, lots, road, hill, o = {}) => {
    const n = g.caves.length, S = o.S || 1, seed = o.seed ?? 100 + n * 7, id = o.id || 'cave' + n, [fx, fz] = turn(0, 3.3 * S, ry);
    // a big mouth keeps the hill's own notch (terrain.js, sized for a normal one) buried in its mound, a little behind it
    { const [bx, bz] = turn(0, -2 * (S - 1), ry); T.addCaveHill(x + bx, z + bz, ry, hill.H, hill.Rh); }
    T.addFlat(x + fx, z + fz, 2.8 * S, 6 * S, hill.base); // the hill, a level doorstep
    { const [hx, hz] = turn(0, -hill.Rh * .5, ry); ctx.addLot({ x: x + hx, z: z + hz, rad: hill.Rh * .9, type: 'hill' }); } // later lots keep off it
    lots.unshift(addLot(ctx, null, { type: 'cave', args: [variant, seed], x, z, y: hill.base, ry, rad: 5.5 * S, s: S, lampR: 10 * S, lampI: S > 1 ? 4 : undefined, noPad: true, cost: COST.cave * S }));
    addFeature(g, id, lots, { r: 115 + 40 * (S - 1) });
    const [mx, mz] = turn(0, S > 1 ? 1.5 * S + 4 : 3.4, ry), [ix, iz] = turn(0, S > 1 ? 1.5 * S + 1.2 : 3.4, ry);
    const c = { id, x: x + mx, z: z + mz, face: ry, seed, variant, level: 0, kind: 'tunnel', name: o.name || L('מערה', 'Cave'), road, den: !!o.den, S, minLv: o.minLv || 0 };
    g.caves.push(c);
    g.addInteract({ pos: { x: x + ix, z: z + iz }, r: S > 1 ? 4.6 : 2.6, h: 2.4 * S, kind: 'quiet', label: o.label || (o.den ? L('להיכנס למאורה', 'Enter the den') : L('להיכנס למערה', 'Enter the cave')), cond: () => !g.world.realm && !!g.interiors,
      onUse: o.enter ? () => o.enter(c) : () => { c.level = g.mdb && !c.den ? g.mdb.caveConfig(c, g.stage).recommendedLevel : Math.max(1, o.minLv || 0, Math.round(monsterLevelAt(c.x, c.z))); g.interiors.enterCave(c); } }); // (round 33: the chest and the halls read the band its sign shows)
    return c;
  };
  planDen(ctx, free, make);
  // by the roads
  for (const road of T.roads) {
    const P = road.pts; let run = 0, next = 220 + R() * 300;
    for (let i = 1; i < P.length - 1; i++) {
      run += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (run < next) continue;
      const ux = P[i + 1][0] - P[i - 1][0], uz = P[i + 1][1] - P[i - 1][1], ul = Math.hypot(ux, uz) || 1, nx = -uz / ul, nz = ux / ul;
      let c = null;
      for (const d of [14, 18, 23, 28]) {
        for (const side of R() < .5 ? [1, -1] : [-1, 1]) {
          const x = P[i][0] + nx * d * side, z = P[i][1] + nz * d * side, b = free(x, z, 11, 360); if (b == null) continue;
          const ry = faceTo(x, z, P[i][0], P[i][1]), hill = hillFor(x, z, ry, d - 2.5); if (!hill) continue;
          const vx = P[i][0] + nx * 6.5 * side, vz = P[i][1] + nz * 6.5 * side, lots = [];
          if (fits(ctx, vx, vz, .8, { road: 2.2, step: 3 })) lots.push(addLot(ctx, null, { type: 'caveMarker', args: [i % 5], x: vx, z: vz, ry: faceTo(vx, vz, P[i][0], P[i][1]), rad: .9, lampR: 9, lampI: 1.8, noPad: true }));
          c = make(x, z, ry, b === B.DARK || b === B.VOLCANIC || b === B.HEROES ? 3 : R() < .35 ? 2 : 0, lots, true, hill);
          break;
        }
        if (c) break;
      }
      if (c) { run = 0; next = 470 + R() * 260; } else next = run + 60; // nothing fits here: look again a little further on
    }
  }
  // out in the wild: the rugged country first, then any hill or wood
  const CELL = 760;
  for (let gx = -H + CELL / 2; gx < H; gx += CELL) for (let gz = -H + CELL / 2; gz < H; gz += CELL) {
    let best = null;
    for (let tries = 0; tries < 10; tries++) {
      const x = gx + (R() - .5) * CELL * .85, z = gz + (R() - .5) * CELL * .85, b = free(x, z, 30, 300); if (b == null) continue;
      // the mouth looks downhill, out from the foot of the slope (round 19: where its hill fits)
      const e = 6, gx2 = T.heightAt(x + e, z) - T.heightAt(x - e, z), gz2 = T.heightAt(x, z + e) - T.heightAt(x, z - e);
      const ry = Math.hypot(gx2, gz2) > .2 ? Math.atan2(-gx2, -gz2) : R() * TAU, hill = hillFor(x, z, ry); if (!hill) continue;
      const rug = T.ruggedAt(x, z); if (!best || rug > best.rug) best = { x, z, b, rug, ry, hill };
      if (rug > .35) break;
    }
    if (!best) continue;
    const { x, z, b, ry, hill } = best;
    make(x, z, ry, b === B.DARK || b === B.VOLCANIC || b === B.HEROES ? 3 : b === B.PINE || b === B.FOREST ? (R() < .6 ? 1 : 0) : R() < .3 ? 2 : 0, [], false, hill);
  }
  g.planBossCaves?.({ ctx, free, make, addLot, turn, groundOK }); // BETA ONLINE (Roy 27.10): the boss caves, after every other cave (online/bosscaves.js; never set in the campaign)
  return g.caves.length;
}
// Hidden corners of the map: ruins, roadside shrines, standing stones, watch posts and camps.
const SITE_KINDS = {
  ruins: [['ruinedColumns', 6.2, 0, 0], ['brokenArch', 5.4, 9, .8]],
  temple: [['ruinedTemple', 12, 0, 0]],
  shrine: [['shrine', 2, 0, 0], ['bench', 1.1, 3.2, 1.2]],
  stones: [['standingStones', 6.5, 0, 0]],
  tower: [['watchtower', 3.4, 0, 0], ['tent', 3.3, 6.5, 1.0], ['campfire', 2, 5, -1.1]],
  camp: [['tent', 3.3, 0, 0], ['tent', 3.3, 6.5, 2.2], ['campfire', 2, 4, 1.1], ['cart', 2.6, 6, -1.4]],
  arch: [['brokenArch', 5.4, 0, 0], ['standingStones', 6.5, 12, 1.6]],
};
function siteKind(b, R) {
  const B = T.B, r = R();
  const pick = (a) => a[Math.floor(r * a.length)];
  if (b === B.ROCK || b === B.SNOW) return pick(['stones', 'tower', 'arch', 'stones']);
  if (b === B.PINE) return pick(['tower', 'camp', 'stones', 'shrine']);
  if (b === B.FOREST) return pick(['shrine', 'camp', 'stones', 'ruins']);
  if (b === B.MEADOW || b === B.OLIVE || b === B.FARM) return pick(['ruins', 'shrine', 'camp', 'arch', 'temple', 'shrine']);
  if (b === B.SCRUB) return pick(['ruins', 'arch', 'stones', 'tower', 'temple']);
  if (b === B.DARK || b === B.VOLCANIC) return pick(['ruins', 'stones', 'temple']);
  if (b === B.GARDEN) return 'shrine';
  return null;
}
function planSites(ctx) {
  const g = ctx.g, R = PR.rng(4242), CELL = 1100, H = T.HALF;
  let n = 0;
  for (let gx = -H + CELL / 2; gx < H; gx += CELL) for (let gz = -H + CELL / 2; gz < H; gz += CELL) {
    for (let tries = 0; tries < 3; tries++) {
      const x = gx + (R() - .5) * CELL * .8, z = gz + (R() - .5) * CELL * .8;
      if (!T.inWorld(x, z)) continue;
      const sd = T.coastDist(x, z); if (sd < 45) continue;
      if (T.roadAt(x, z) < 18) continue;
      if (T.placeList.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 90)) continue;
      if (ctx.claimed(x, z, 40) || ctx.hitsLot(x, z, 20, 20)) continue;
      const h = T.heightAt(x, z); if (h < 2.5) continue;
      const kind = siteKind(T.biomeAt(x, z, h, 0, sd), R); if (!kind) continue;
      const parts = SITE_KINDS[kind];
      if (!groundOK(x, z, parts[0][1], 3.2)) continue;
      const ry = R() * TAU, lots = [], sid = 'site' + n;
      for (const [type, rad, dd, da] of parts) {
        const px = x + Math.sin(ry + da) * dd, pz = z + Math.cos(ry + da) * dd;
        if (dd && !fits(ctx, px, pz, rad, { step: 3, road: 4 })) continue;
        const args = type === 'ruinedTemple' ? [n, false] : type === 'cart' || type === 'tent' ? [n % 2] : type === 'watchtower' || type === 'campfire' ? [] : [1 + n % 3];
        lots.push(addLot(ctx, null, { type, args, x: px, z: pz, ry: ry + (dd ? Math.PI + da : 0) + (R() - .5) * .4, rad, lampR: 13 }));
      }
      addFeature(g, sid, lots, { r: 110 });
      ctx.sites.push({ id: sid, kind, x, z });
      // a third of them hide a small cache
      if (n % 3 === 1) {
        const sp = spotNear(ctx, x + 3, z + 3, 1.2, { road: 4, step: 2, d0: 2, d1: 16 });
        if (sp) g.addChest({ id: sid, x: sp[0], z: sp[1], rarity: n % 9 === 4 ? 'rare' : 'common', items: n % 2 ? [[potionFor('hp', monsterLevelAt(x, z)), 1 + (n % 5 === 1 ? 1 : 0)]] : [[potionFor('hp', monsterLevelAt(x, z)), 1], [potionFor('mp', monsterLevelAt(x, z)), 1]], quiet: true });
      }
      n++;
      break;
    }
  }
  return n;
}

// Far scenes: smoke over the trees marks trouble out in the wild; vistas.js shows it from afar and stages the encounter
const VISTA_PARTS = {
  caravan: [['cart', 2.6, 0, 0], ['cart', 2.6, 5.5, 1.3], ['tent', 3.3, 7, -1.6], ['campfire', 2, 4, 2.6]],
  pyre: [['campfire', 2, 0, 0], ['cairn', 1.6, 5.5, .9], ['cairn', 1.6, 5.5, -1.4], ['stele', 1.3, 6, 2.6]],
  flock: [['fence', 2.2, 5, 0], ['fence', 2.2, 5, 1.6], ['tent', 3.3, 7, 3.4], ['campfire', 2, 2.5, 4.4]],
  fallen: [['ruinedColumns', 6.2, 0, 0], ['brokenArch', 5.4, 9, .8], ['campfire', 2, 6, -1.8]],
};
function vistaKind(b, i) {
  const B = T.B, k = ['caravan', 'pyre', 'flock', 'fallen'];
  if (b === B.DARK || b === B.VOLCANIC || b === B.HEROES) return i % 2 ? 'pyre' : 'fallen';
  if (b === B.MEADOW || b === B.FARM || b === B.OLIVE) return i % 3 === 0 ? 'caravan' : 'flock';
  if (b === B.ROCK || b === B.SNOW) return i % 2 ? 'fallen' : 'pyre';
  return k[i % 4];
}
function planVistas(ctx) {
  const g = ctx.g, R = PR.rng(7373), CELL = 2000, H = T.HALF, B = T.B;
  g.vistas = [];
  // the first one is staged off the road north of the temple, so the long walk to the valley of heroes has something
  // in it: story.js (beat c2_vista) shows it from afar and V leaves it for later
  const R0 = T.roads[0], idx = (p) => { let bi = 0, bd = Infinity; R0.pts.forEach((q, i) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const ti = idx(T.PLACES.temple), hi = idx(T.PLACES.heroes);
  story: for (const f of [.5, .42, .58, .34, .66]) {
    const m = Math.round(ti + (hi - ti) * f), a = R0.pts[Math.min(R0.pts.length - 1, m + 2)], b = R0.pts[Math.max(0, m - 2)], ux = a[0] - b[0], uz = a[1] - b[1], ul = Math.hypot(ux, uz) || 1;
    for (const side of [1, -1]) for (const dd of [115, 130, 100, 145]) {
      const x = R0.pts[m][0] - uz / ul * dd * side, z = R0.pts[m][1] + ux / ul * dd * side;
      if (!T.inWorld(x, z) || T.coastDist(x, z) < 40 || T.roadAt(x, z) < 60 || T.heightAt(x, z) < 2.5) continue;
      if (ctx.claimed(x, z, 30) || ctx.hitsLot(x, z, 18, 14) || !groundOK(x, z, 9, 3)) continue;
      const ry = Math.atan2(R0.pts[m][0] - x, R0.pts[m][1] - z), id = 'vista_road', lots = [];
      for (const [type, rad, d2, da] of VISTA_PARTS.caravan) {
        const px = x + Math.sin(ry + da) * d2, pz = z + Math.cos(ry + da) * d2;
        if (d2 && !fits(ctx, px, pz, rad, { step: 3, road: 4 })) continue;
        lots.push(addLot(ctx, null, { type, args: type === 'campfire' ? [] : [1], x: px, z: pz, ry: ry + Math.PI + da, rad, lampR: 12 }));
      }
      addFeature(g, id, lots, { r: 120 });
      g.vistas.push({ id, kind: 'caravan', x, z, ry, n: 99, story: true, roadIdx: m });
      break story;
    }
  }
  for (let gx = -H + CELL / 2; gx < H; gx += CELL) for (let gz = -H + CELL / 2; gz < H; gz += CELL) {
    for (let tries = 0; tries < 8; tries++) {
      const x = gx + (R() - .5) * CELL * .75, z = gz + (R() - .5) * CELL * .75;
      if (!T.inWorld(x, z) || T.coastDist(x, z) < 50 || T.roadAt(x, z) < 60) continue;
      if (T.placeList.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + 160)) continue;
      if (ctx.claimed(x, z, 30) || ctx.hitsLot(x, z, 18, 14)) continue;
      if ((g.caves || []).some((c) => Math.hypot(c.x - x, c.z - z) < 120)) continue;
      const h = T.heightAt(x, z); if (h < 2.5) continue;
      const b = T.biomeAt(x, z, h, 0, T.coastDist(x, z));
      if (b === B.GARDEN || b === B.BEACH || b === B.SNOW && R() < .5) continue;
      if (!groundOK(x, z, 9, 3)) continue;
      const n = g.vistas.length, kind = vistaKind(b, n), ry = R() * TAU, id = 'vista' + n, lots = [];
      for (const [type, rad, dd, da] of VISTA_PARTS[kind]) {
        const px = x + Math.sin(ry + da) * dd, pz = z + Math.cos(ry + da) * dd;
        if (dd && !fits(ctx, px, pz, rad, { step: 3, road: 4 })) continue;
        const args = type === 'fence' ? [4, n] : type === 'campfire' ? [] : [n % 3];
        lots.push(addLot(ctx, null, { type, args, x: px, z: pz, ry: type === 'fence' ? ry + da + Math.PI / 2 : ry + Math.PI + da + (R() - .5) * .5, rad, lampR: 12 }));
      }
      addFeature(g, id, lots, { r: 120 });
      g.vistas.push({ id, kind, x, z, ry, n });
      break;
    }
  }
  return g.vistas.length;
}

// ================================================================== features
function addFeature(g, id, lots, o = {}) {
  lots = lots.filter((l) => !l.noBuild);
  if (!lots.length) return null;
  let cx = 0, cz = 0; for (const l of lots) { cx += l.x; cz += l.z; } cx /= lots.length; cz /= lots.length;
  let ext = 0; for (const l of lots) ext = Math.max(ext, Math.hypot(l.x - cx, l.z - cz) + (l.rad || 2));
  const f = { id, x: cx, z: cz, r: (o.r || 105) + ext, lots, build: () => buildLots(g, lots, id) };
  g.world.addFeature(f); FEATURES.push(f);
  return f;
}
// group lots by 32 m cells, splitting a cell when its first-build cost passes the budget
function clusterFeatures(g, prefix, lots, budget = 8, r = 105) {
  const cells = new Map();
  for (const l of lots) { if (l.noBuild) continue; const k = Math.floor(l.x / 32) + ',' + Math.floor(l.z / 32); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(l); }
  let n = 0;
  for (const list of cells.values()) {
    let cur = [], c = 0;
    for (const l of list) {
      if (cur.length && (c + l.cost > budget || cur.length >= 10)) { addFeature(g, prefix + '_' + n++, cur, { r }); cur = []; c = 0; }
      cur.push(l); c += l.cost;
    }
    if (cur.length) addFeature(g, prefix + '_' + n++, cur, { r });
  }
}
const FEATURES = [];
// planted trees (towns, orchards, vines) as instanced features, one per 64 m cell so only the near ones are built
function treeFeatures(g, prefix, list, r = 140) {
  const cells = new Map();
  for (const t of list) { const k = Math.floor(t.x / 64) + ',' + Math.floor(t.z / 64); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
  let n = 0;
  for (const arr of cells.values()) {
    let x = 0, z = 0; for (const t of arr) { x += t.x; z += t.z; } x /= arr.length; z /= arr.length;
    const f = { id: prefix + '_' + n++, x, z, r: r + 46, build: () => CK.buildTrees(g, arr) }; g.world.addFeature(f); FEATURES.push(f);
  }
}

// ================================================================== chests
function chestApi(g) {
  const chests = [];
  const LOCKED = L('נעול. השומרים שלה עוד בסביבה.', 'Locked. Its guards are still around.');
  const UNLOCK = L('קליק. המנעול נפתח.', 'Click. The lock opens.');
  const HIDDEN = L('תיבה נסתרת', 'Hidden chest');
  g.addChest = (o) => {
    const c = { ...o, opened: !!g.flags['chest_' + o.id], guardsDone: !!g.flags['chestG_' + o.id] || !(o.guards && o.guards.length), spawned: false, foes: [], revealed: false, prop: null };
    c.rarity ||= 'common';
    const ry = o.ry ?? PR.rng(hashStr(o.id))() * TAU;
    const lot = { type: 'chest', args: [c.rarity], x: o.x, z: o.z, ry, rad: 1.2, cost: COST.chest, noPad: true,
      onBuild: (p) => {
        c.prop = p;
        if (c.opened) { p.lid.rotation.x = -(p.openAngle || 1.9); p.opened = true; if (p.shaft) p.shaft.visible = false; }
        p.root.visible = !c.hidden || c.revealed || c.opened;
      },
      onDispose: () => { c.prop = null; } };
    c.lot = lot;
    g.world.chunks?.reserve?.(o.x, o.z, 2);
    c.feature = addFeature(g, 'chest_' + o.id, [lot], { r: 95 });
    c.interact = g.addInteract({
      pos: { x: o.x, z: o.z }, r: 2.3, h: 1.9, label: TX.open, kind: o.kind || (o.quest ? 'quest' : undefined),
      cond: () => !c.opened && (!c.hidden || c.revealed),
      onUse: () => openIt(c),
    });
    chests.push(c);
    return c;
  };
  const alive = (c) => c.foes.some((e) => !e.dead && g.enemies.includes(e));
  function openIt(c) {
    if (c.opened || c.opening) return;
    if (!c.guardsDone && alive(c)) { g.S?.toast?.(LOCKED, 2600); g.S?.sfx?.('clang'); return; }
    c.opening = true; g.S?.sfx?.('chest');
    const give = () => {
      c.opened = true; c.opening = false; g.flags['chest_' + c.id] = true;
      if (!c.items || !c.items.length) g.S?.toast?.(TX.chestEmpty, 2200);
      for (const [id, n] of c.items || []) g.give?.(id, n || 1);
      g.removeInteract(c.interact);
      c.onOpen?.(c);
      g.autosave?.();
    };
    if (c.prop) PR.openChest(c.prop).then(give); else give();
  }
  g.revealHidden = (r = 60) => {
    const p = g.player?.pos; if (!p) return 0;
    g.hiddenMarks = g.hiddenMarks || [];
    let n = 0;
    for (const c of chests) {
      if (!c.hidden || c.opened || Math.hypot(c.x - p.x, c.z - p.z) > r) continue;
      c.revealed = true; n++;
      if (c.prop) c.prop.root.visible = true;
      g.hiddenMarks.push({ x: c.x, z: c.z, until: (g.time || 0) + 30, kind: 'quest', name: c.name || HIDDEN });
      g.fx?.spawn?.(new THREE.Vector3(c.x, g.world.ground(c.x, c.z) + 1, c.z), 24, { colors: ['#ffe28a', '#ffffff'], speed: 3, life: 1.4, gravity: -1.5, size: .2, spread: .8 });
    }
    return n;
  };
  // guards wake when V first comes near; the lock opens when they are gone
  let acc = 0;
  return (dt) => {
    acc += dt; if (acc < .25) return; acc = 0;
    const p = g.player?.pos; if (!p || g.world.realm) return;
    for (const c of chests) {
      if (c.opened || c.guardsDone) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (!c.spawned && d < 25 && g.spawnEnemy && (!c.hidden || c.revealed)) {
        c.spawned = true; c.foes = [];
        let k = 0;
        for (const gd of c.guards) for (let i = 0; i < (gd.n || 1); i++, k++) {
          const a = k * 2.399 + .5, rr = 3.2 + (k % 3);
          const e = g.spawnEnemy(gd.type, c.x + Math.sin(a) * rr, c.z + Math.cos(a) * rr, { elite: !!gd.elite, level: gd.level, spawnFx: true });
          if (e && isOnline()) e.netId = 'pc:' + Math.round(c.x) + ',' + Math.round(c.z) + ':' + k; // BETA ONLINE (Roy 28.10): the same guards for every player at this camp (online/authority.js)
          if (e) c.foes.push(e);
        }
      } else if (c.spawned) {
        const left = c.foes.filter((e) => !e.dead && g.enemies.includes(e));
        const killed = c.foes.filter((e) => e.dead).length;
        if (!left.length && killed >= c.foes.length) { c.guardsDone = true; g.flags['chestG_' + c.id] = true; if (d < 40) { g.S?.toast?.(UNLOCK, 2200); g.S?.sfx?.('door_lock', { open: true }); } }
        else if (!left.length) { c.spawned = false; } // the guards were dropped (far away, a respawn): call them again next time
      }
    }
  };
}

// round 23 (Roy): the temples outside the towns get a keeper with a quest too: Zeus' temple on Olympus (the Temple of
// Athena, the Last Island and the Island of No Return belong to the story). Each is a household of one that the
// townsfolk run like a town's (spawned near, gone far); it never counts as a town anywhere else (g.poiTowns, g.townAt).
const TEMPLE_KEEPERS = [{ id: 'olympus', lx: -4, lz: 21.5 }];
function templeHouses(g) {
  const out = [];
  for (const k of TEMPLE_KEEPERS) {
    const lm = g.landmarks?.[k.id], p = T.PLACES[k.id]; if (!lm?.lot || !p) continue; // the story claimed the spot: no temple, no keeper
    const [dx, dz] = turn(k.lx, k.lz, lm.ry || 0), spot = { x: lm.x + dx, z: lm.z + dz, ry: lm.ry || 0 };
    const S = { id: k.id, p, cx: lm.x, cz: lm.z, r: 40, big: 0, landmark: k.id, templeKeeper: spot, npcs: [], spots: { doors: [], plaza: [spot], seats: [], stalls: [], out: [] } };
    S.folk = [{ id: k.id + '_acolyte0', role: 'acolyte', i: 0, k: 0, seed: hashStr(k.id) * 7 + 11, nightOut: true }];
    out.push(S);
  }
  return out;
}
// ================================================================== townsfolk
const MALE = [['ניקיאס', 'Nikias'], ['תרון', 'Theron'], ['ליקוס', 'Lykos'], ['קליאס', 'Kallias'], ['דמוס', 'Demos'], ['אריסטון', 'Ariston'],
  ['קלאון', 'Kleon'], ['מנון', 'Menon'], ['טימון', 'Timon'], ['גלאוקוס', 'Glaukos'], ['יאסון', 'Iason'], ['נסטור', 'Nestor'], ['לינוס', 'Linos'],
  ['קסנתוס', 'Xanthos'], ['פיידון', 'Phaidon'], ['קרפוס', 'Karpos'], ['פילוקלס', 'Philokles'], ['אוטוליקוס', 'Autolykos'], ['קריטון', 'Kriton'], ['ביון', 'Bion']];
const FEMALE = [['קליאו', 'Kleio'], ['מליטה', 'Melitta'], ['פדרה', 'Phaedra'], ['יאנתה', 'Ianthe'], ['תאליה', 'Thaleia'], ['קלואי', 'Chloe'],
  ['דפנה', 'Daphne'], ['אירנה', 'Eirene'], ['ליסנדרה', 'Lysandra'], ['מירטו', 'Myrto'], ['קורינה', 'Korinna'], ['ניסה', 'Nysa'], ['תאה', 'Thea'],
  ['רודה', 'Rhode'], ['קסנתה', 'Xanthe'], ['אגתה', 'Agathe'], ['דוריס', 'Doris'], ['איונה', 'Ione'], ['פילה', 'Phile'], ['ארטה', 'Arete']];
// round 33 (NPC): each role's title and map colour live with its archetype (npcs.js)
const TITLE = Object.fromEntries(Object.entries(ARCHETYPES).filter(([, A]) => A.title).map(([k, A]) => [k, A.title]));
const ROLE_COLOR = Object.fromEntries(Object.entries(ARCHETYPES).map(([k, A]) => [k, A.color]));
// the four trades (see shops.js); their marks over the head share these colours. Towns keep all four, villages only
// the priest and the weaponsmith. The first three keep their old order so their faces (the seeds) stay as they were
export const SHOP_ROLES = new Set(['priest', 'weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter']); // (crafter: online only, see planFolk)
// round 28 (Roy): the fifth trade, in EVERY town and village: the alchemist fuses three of a thing into one of a finer grade (fusion.js)
const tradesOf = (S) => (S.big >= 2 ? ['priest', 'armourer', 'trader', 'weaponsmith'] : ['priest', 'weaponsmith']);
const TRADE_NAME = {
  weaponsmith: L('מוכר הנשק', 'Weaponsmith'), armourer: L('השריונאי', 'Armourer'), trader: L('הסוחר הנודד', 'Trader'), priest: L('הכוהן', 'Priest'), alchemist: L('האלכימאי', 'Alchemist'), crafter: L('האומנית', 'Artificer'),
};
const TRADE_WHERE = {
  weaponsmith: L('כלי נשק, ליד הנפחייה. קונה גם שלל.', 'Weapons, by the forge. Buys loot too.'),
  weaponsmithSquare: L('כלי נשק, בכיכר. קונה גם שלל.', 'Weapons, on the square. Buys loot too.'),
  armourer: L('שריון, קסדות, קמעות ומגפיים, בשוק.', 'Armour, helms, amulets and boots, at the market.'),
  trader: L('דברים נדירים תמורת שרידים, בקצה השוק.', 'Rare things for relics, at the end of the market.'),
  priest: L('כישורים ושיקויים, ליד המקדשון.', 'Skills and draughts, by the shrine.'),
  alchemist: L('מאחד שלושה פריטים זהים לאחד מעולה יותר, בכיכר.', 'Fuses three of a kind into one finer, on the square.'),
  temple: L('כישורים ושיקויים, בתוך המקדש.', 'Skills and draughts, inside the temple.'),
  crafter: L('יוצרת ציוד מחומרים של מפלצות חזקות, ליד הנפחייה.', 'Crafts gear from the materials of strong monsters, by the forge.'),
  crafterSquare: L('יוצרת ציוד מחומרים של מפלצות חזקות, בכיכר.', 'Crafts gear from the materials of strong monsters, on the square.'),
  // Roy (shops95): the trades' booths stand in one row on the square
  weaponsmithRow: L('כלי נשק, בשורת החנויות שבכיכר. קונה גם שלל.', 'Weapons, in the shop row on the square. Buys loot too.'),
  armourerRow: L('שריון, קסדות, קמעות ומגפיים, בשורת החנויות שבכיכר.', 'Armour, helms, amulets and boots, in the shop row on the square.'),
  traderRow: L('דברים נדירים תמורת שרידים, בשורת החנויות שבכיכר.', 'Rare things for relics, in the shop row on the square.'),
  alchemistRow: L('מאחד שלושה פריטים זהים לאחד מעולה יותר, בשורת החנויות שבכיכר.', 'Fuses three of a kind into one finer, in the shop row on the square.'),
  crafterRow: L('יוצרת ציוד מחומרים של מפלצות חזקות, בשורת החנויות שבכיכר.', 'Crafts gear from the materials of strong monsters, in the shop row on the square.'),
};
// where each trade keeps shop, the same on every visit (and on the maps): the weaponsmith by the forge, the armourer
// behind the first free market stall, the trader at the far stall, the priest inside the temple of a walled town or
// by the wayside shrine of a village. Without a forge or a free stall they keep a fixed corner of the square.
// Roy 04.11 ("NPCs stand inside each other, you can't click them"): the corners were picked each on its own, so two trades
// could share one (the artificer and the weaponsmith of a village with no forge on plaza[2]), or stand on a plaza spot a step
// from another's, or on the smith's anvil spot. Now the trades are seated once per town, in a fixed order, each on the first of
// its places that is SPACE (m) clear of the ones already given (the smith's forge, the temple keeper, the stalls' keepers);
// with none clear, the next free plaza spot, else a step aside from its first choice. S.tradeAt keeps the answer.
export const SPACE = 2; // m between two people who keep one spot
const SPACE_REST = 1.4; // m between a townsman at rest and anyone else standing
const TRADE_SEAT = ['priest', 'weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter'];
function tradeChoices(S, role) {
  if (S.shopRow?.[role]) return [S.shopRow[role]]; // Roy (shops95): her booth in the town's shop row
  const sp = S.spots, st = sp.stalls, nM = S.folk.reduce((n, f) => n + (f.role === 'merchant'), 0), last = st.length - 1;
  const stall = (i) => (i >= nM && i < st.length ? st[i].back : null), hasTrader = S.big >= 2;
  const byForge = (lx, lz = .65) => { const a = sp.forge.ry - Math.PI, [dx, dz] = turn(lx, lz, a); return { x: sp.forge.x + dx, z: sp.forge.z + dz, ry: a, forge: true }; };
  switch (role) {
    case 'priest': return [S.templeDoor || sp.shrine || sp.plaza[0] || sp.well];
    // by the forge, on the other side from the smith at the anvil, facing the street
    case 'weaponsmith': return sp.forge ? [byForge(-2.45), byForge(-2.6, -1.5)] : [stall(hasTrader && nM + 1 >= last ? -1 : nM + 1), stall(hasTrader ? -1 : nM), sp.plaza[2], sp.well];
    case 'armourer': return [stall(nM < last ? nM : -1), sp.plaza[2], sp.well];
    case 'trader': return [stall(last > nM ? last : -1), sp.plaza[3], sp.well];
    case 'alchemist': return [sp.plaza[4], sp.plaza[1], sp.well];
    // online only: the artificer by the forge, on the far side from the weaponsmith (else a corner of the square)
    case 'crafter': return sp.forge ? [byForge(2.45, -.3), byForge(2.6, -1.5)] : [sp.plaza[5], sp.plaza[2], sp.well]; // (Roy 04.11: a step out from the hearth's face, not in it)
  }
  return [];
}
// the spots of a town that someone keeps (a trade, the smith at the anvil, the temple keeper, a stall's keeper): no one else stands there
// (ctx: while the town is planned, the lots: a place by the forge that falls in another lot, a house behind it, is passed over)
export function keptSpots(S, ctx) {
  if (S.kept) return S.kept;
  const sp = S.spots || {}, out = [];
  if (sp.forge && S.folk?.some((f) => f.role === 'smith')) out.push(sp.forge);
  if (S.templeKeeper && S.folk?.some((f) => f.role === 'acolyte')) out.push(S.templeKeeper);
  for (const f of S.folk || []) if (f.role === 'merchant' && sp.stalls?.[f.i]) out.push(sp.stalls[f.i].back);
  const at = S.tradeAt = {}, clear = (q) => q && !out.some((u) => Math.hypot(u.x - q.x, u.z - q.z) < SPACE) && (!q.forge || !ctx || lotRoom(ctx, q, 'forge') >= 0);
  for (const role of TRADE_SEAT) {
    if (!S.folk?.some((f) => f.role === role)) continue;
    const c = tradeChoices(S, role).filter(Boolean), inside = role === 'priest' && !!S.templeDoor;
    let q = inside ? c[0] : c.find(clear) || (sp.plaza || []).find(clear);
    if (!q && c[0]) { // a step aside from the first choice, round it
      for (let d = SPACE; d <= SPACE * 2 && !q; d += .5) for (let k = 0; k < 8 && !q; k++) { const a = k / 8 * TAU, p = { x: c[0].x + Math.cos(a) * d, z: c[0].z + Math.sin(a) * d, ry: c[0].ry }; if (clear(p)) q = p; }
    }
    q ||= c[0] || null;
    at[role] = q;
    if (q && !inside) out.push(q); // (the priest inside the temple stands in there, not at its door)
  }
  return (S.kept = out);
}
function tradeSpot(S, role) {
  if (!S.tradeAt) keptSpots(S);
  return S.tradeAt[role] || null;
}
// a hanging sign beside a trade: a post, an arm and a board with the trade's own icon (the one the maps use)
const signTex = {};
function signTexture(role) {
  if (signTex[role]) return signTex[role];
  const ic = tradeBadge(role), c = document.createElement('canvas'); c.width = c.height = 28;
  const x = c.getContext('2d'); x.fillStyle = '#3a2416'; x.fillRect(0, 0, 28, 28); x.fillStyle = '#c8a46a'; x.fillRect(1, 1, 26, 26);
  if (ic) x.drawImage(ic, 2, 2);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return (signTex[role] = t);
}
CK.setBoothSign(signTexture); // (Roy, shops95: the booths' boards wear the same icon)
function tradeSign(role) {
  const g = new THREE.Group();
  box(g, .12, 2.9, .12, '#5a3a22', 0, 1.45, 0); box(g, 1.15, .09, .09, '#5a3a22', .52, 2.84, 0);
  // the board hangs from the arm and turns slowly toward the camera, tipped up a little, so it reads from above
  const hb = new THREE.Group(); hb.position.set(.6, 2.8, 0); hb.rotation.order = 'YXZ'; hb.rotation.x = -.45; g.add(hb); g.userData.board = hb;
  for (const sx of [-.4, .4]) box(hb, .02, .14, .02, '#2a1a10', sx, -.07, 0, { noShadow: true });
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(.96, .96), new THREE.MeshBasicMaterial({ map: signTexture(role), side: THREE.DoubleSide, fog: false }));
  bd.position.set(0, -.62, .03); hb.add(bd); box(hb, 1, 1, .04, '#3a2416', 0, -.62, 0);
  const bk = bd.clone(); bk.position.z = -.03; bk.rotation.y = Math.PI; hb.add(bk); // painted on both faces
  return g;
}
const SHOP_CANOPY = new Set(['weaponsmith', 'trader', 'alchemist', 'crafter']); // (Roy, city53: the keepers who stand in the open get a striped canopy; a stall, a forge's smith and the temple have their own)
const badgeMat = {}, _sv = new THREE.Vector3();
function badgeSprite(role) {
  const tex = badgeMat[role] || (badgeMat[role] = (() => { const t = new THREE.CanvasTexture(tradeBadge(role)); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, depthTest: false, transparent: true }); })()); // seen through awnings and roofs
  const s = new THREE.Sprite(tex); s.scale.setScalar(.75); s.renderOrder = 20; return s;
}
// each town's own colour: the trim on its traders' uniforms and a sash or collar on its folk, so towns feel apart
const TOWN_TINTS = ['#b42a2a', '#2e6ab0', '#2a8a5a', '#d8a030', '#7a3a9a', '#c8602a', '#3a9aa8', '#a83a6a', '#5a7a2a', '#e0c040'];
const tintOf = (S) => TOWN_TINTS[hashStr(S.id + 'tint') % TOWN_TINTS.length];

const LINES = {
  general: [
    ['יום טוב! הזיתים השנה כבדים.', 'Good day! The olives are heavy this year.'],
    ['סבתא שלי אומרת שפעם האלים הלכו בדרכים האלה.', 'My grandma says the gods once walked these roads.'],
    ['לא שותים מהנחל אחרי החשכה. הנימפות לא אוהבות לחלוק.', "Don't drink from the stream after dark. The nymphs don't like to share."],
    ['תיזהרי מהעיזים. יש להן דעות.', 'Mind the goats. They have opinions.'],
    ['אכלת? יש לחם וגבינה על השולחן. אל תתביישי.', "Have you eaten? There's bread and cheese on the table. Don't be shy."],
    ['לפני דרך ארוכה, טיפת יין להרמס. הוא זוכר.', 'Before a long trip, a drop of wine for Hermes. He remembers.'],
    ['אומרים שאבן דרך זוכרת כל מי שנגע בה.', 'They say a waystone remembers everyone who touched it.'],
    ['חג הקציר מתקרב. דמטר הייתה נדיבה השנה.', "Harvest festival's coming. Demeter was generous this year."],
    ['את הולכת כמו מישהי שיודעת לאן.', "You walk like someone who knows where she's going."],
    ['זרים מביאים חדשות. מה את מביאה?', 'Strangers bring news. What do you bring?'],
    ['שוב שודדים בדרך הצפונית. עדיף ללכת ביום.', 'Bandits on the north road again. Better travel by day.'],
    ['פעם ראיתי קנטאור. טוב, את החצי האחורי שלו.', 'I saw a centaur once. Well, the back half.'],
    ['כל ילד פה מכיר את הסיפור של פרסאוס.', 'Every child here knows the tale of Perseus.'],
    ['בן דוד שלי נשבע שראה איש מאבן הולך בין ערביים.', 'My cousin swears he saw a stone man walking at dusk.'],
    ['שקט היום. ככה אני אוהב.', "Quiet today. That's how I like it."],
    ['רעמים מעל ההרים ואין ענן. זאוס במצב רוח.', "Thunder over the hills and not a cloud. Zeus is in a mood."],
    ['יוצאת לדרך? תעירי את אבני הדרך, הן יחזירו אותך הביתה.', "Heading out? Wake the waystones, they'll bring you home."],
    ['ינשופים מקננים במקדש. אתנה משגיחה עלינו.', "Owls are nesting in the temple. Athena's watching over us."],
    ['בערב מחלקים תאנים בכיכר. תבואי מוקדם.', 'They hand out figs on the square in the evening. Come early.'],
    ['הכלבים נבחו כל הלילה על הגבעה. משהו עבר שם.', 'The dogs barked at the hill all night. Something passed by.'],
    ['ראית את לוח המשימות בכיכר? תמיד מישהו צריך עזרה.', 'Seen the quest board on the square? Someone always needs help.'],
    ['השכנה שלי בטוחה שהיא צאצאית של הרקלס.', "My neighbour's sure she's descended from Heracles."],
    ['עוד יום, עוד אמפורה.', 'Another day, another amphora.'],
    ['ראית חמור בלי בעלים? הוא שלי. הוא אוהב לטייל.', 'Seen a donkey with no owner? Mine. He likes to wander.'],
    ['באתונה מתווכחים על משמעות החיים. פה, על גבינה.', 'In Athens they argue about the meaning of life. Here, about cheese.'],
    ['יש מפלצות שמפחדות מאש. לא כולן. בהצלחה.', 'Some monsters fear fire. Not all. Good luck.'],
    ['הדרכים פה ארוכות. תמלאי מים.', 'The roads here are long. Fill your waterskin.'],
    ['הבן שלי רוצה להיות גיבור. קודם שיסדר את החדר.', 'My son wants to be a hero. First he can tidy his room.'],
    ['יש לנו שתי עונות: זיתים, ותלונות על הזיתים.', 'We have two seasons: olives, and talking about olives.'],
  ],
  coast: [
    ['הים סוער היום. הדייגים מתפללים פעמיים.', 'The sea is rough today. The fishers pray twice.'],
    ['מריחה? מלח ואורן. ככה מריח בית.', 'Smell that? Salt and pine. That is home.'],
    ['ספינה בלי צוות נכנסה לנמל בשבוע שעבר. אף אחד לא נוגע בה.', 'A ship with no crew drifted in last week. Nobody touches it.'],
    ['יש לך סירה? תשמרי על החוף בטווח ראייה.', 'Got a boat? Keep the coast in sight.'],
    ['השחפים פה גונבים לחם מהיד.', 'The gulls here snatch bread from your hand.'],
    ['אחרי סערה הגלים זורקים לחוף דברים מוזרים.', 'After a storm the waves wash up strange things.'],
    ['תבואי לרציף בשקיעה. הנוף יפהפה.', 'Come to the dock at sunset. The view is lovely.'],
  ],
  inland: [
    ['החיטה יצאה עבה השנה. אפילו העורבים השמינו.', 'The wheat came in thick this year. Even the crows got plump.'],
    ['הרועים שוב ראו אורות על הגבעה.', 'The shepherds saw lights on the hill again.'],
    ['רוחות הנהר נעלבות כששוכחים מנחות.', 'River spirits take offence when we forget offerings.'],
    ['פה רחוק מהים, אז הדגים מגיעים מיובשים.', "We're far from the sea, so the fish come dried."],
    ['הדבורים במצב רוח טוב השנה. הדבש מצוין.', "The bees are happy this year. The honey's wonderful."],
  ],
  night: [
    ['מאוחר להסתובב. לחושך יש שיניים לאחרונה.', "It's late to be out. The dark has teeth lately."],
    ['גם לך אין שינה? הכלבים לא מפסיקים ליילל.', "Can't sleep either? The dogs won't stop howling."],
    ['תישארי ליד המנורות. מה שמסתובב בלילה שונא אש.', 'Stay near the lamps. What walks at night hates fire.'],
    ['בלילה המפלצות חזקות יותר, וגם נותנות יותר ניסיון.', 'Monsters hit harder at night, and teach you more.'],
    ['ששש. אמא שלי ישנה.', "Shh. My mum's asleep."],
  ],
  smith: [
    ['תביאי ארד, ואעשה לך להב ששר.', "Bring me bronze and I'll make you a blade that sings."],
    ['גם הפייסטוס היה נפח, והטוב מכולם.', 'Hephaestus was a smith too, the best of them all.'],
    ['הלהב שלך עבר הרבה. תשמני אותו.', "Your blade's seen a lot. Oil it."],
    ['ברזל לוהט לא משקר.', "Hot iron doesn't lie."],
    ['לא קרוב מדי לסדן. ניצוצות.', 'Not too close to the anvil. Sparks.'],
    ['כולם רוצים "משהו כמו של אכילס". אני עושה טוב יותר.', 'Everyone wants "something like Achilles had". I make better.'],
  ],
  fisher: [
    ['הרשתות עלו מלאות צלופחים שחורים. סימן רע.', 'The nets came up full of black eels. A bad sign.'],
    ['לא שורקים בסירה. זה קורא לרוח.', "Never whistle on a boat. It calls the wind."],
    ['מעבר לכף המים מסתובבים במעגלים. תתרחקי.', 'Past the point the water spins in circles. Keep away.'],
    ['הטונה שוחה דרומה. עונה טובה.', 'The tuna are running south. A good season.'],
    ['הדג הכי גדול שתפסתי? ברח. בגודל של סירה, באמת.', 'My biggest fish? Got away. Boat-sized, truly.'],
    ['פוסידון נותן ופוסידון לוקח.', 'Poseidon gives and Poseidon takes.'],
  ],
  shepherd: [
    ['איבדתי החודש שתי כבשים לזאבים. או למשהו גדול יותר.', 'Lost two ewes to wolves this month. Or something bigger.'],
    ['פאן מנגן בגבעות בצהריים. אם תשמעי חליל, תיזהרי.', 'Pan plays in these hills at noon. If you hear pipes, take care.'],
    ['כבשים מרגישות סערה לפני השמיים.', 'Sheep feel a storm before the sky does.'],
    ['ספרתי את הכבשים ונרדמתי. זה עובד.', 'Counted the sheep and fell asleep. It works.'],
    ['העיז הזאת היא הבוסית פה.', "That goat's the boss here."],
  ],
  merchant: [
    ['תאנים מכיוס, שמן מאטיקה, כדים מקורינתוס!', 'Figs from Chios, oil from Attica, jars from Corinth!'],
    ['גם האלים לוקחים מנחות, מותק.', 'Even the gods take offerings, dear.'],
    ['המסחר דליל מאז שהדרכים נהיו מסוכנות.', "Trade's been slow since the roads got dangerous."],
    ['זה? ישר מטרויה. כמעט.', 'This? Straight from Troy. Almost.'],
    ['המבצע של היום: שני כדים במחיר של שניים!', "Today's deal: two jars for the price of two!"],
  ],
  // round 33 (NPC): the watch, the stoa, the fields
  guard: [
    ['השער נסגר בשקיעה. אחרי זה, רק עם סיבה טובה.', 'The gate shuts at sunset. After that, only with a good reason.'],
    ['ראינו זאבים על הדרך הבוקר. תחזיקי את החרב קרוב.', 'We saw wolves on the road this morning. Keep your blade close.'],
    ['אני רואה הכול מכאן. גם את הגנב בשוק. במיוחד אותו.', 'I see everything from here. The thief in the market too. Him especially.'],
    ['משמרת ארוכה. השמש לא זזה היום.', "Long watch. The sun hasn't moved all day."],
    ['אל תביאי צרות לעיר, ולא נצטרך להכיר.', "Don't bring trouble to town, and we'll never have to meet properly."],
  ],
  scholar: [
    ['שאלה טובה שווה יותר מתשובה מהירה.', 'A good question is worth more than a quick answer.'],
    ['כתבתי על הכוכבים כל הלילה. הם לא שיתפו פעולה.', 'I wrote about the stars all night. They did not cooperate.'],
    ['אומרים שהאלים שומעים הכול. אז למה הם לא עונים?', 'They say the gods hear everything. Then why do they never answer?'],
    ['הייתי במצרים. שם הספרים ישנים יותר מההרים.', 'I was in Egypt once. There the books are older than the mountains.'],
    ['כל מה שאני יודע, אני יודע שאני לא יודע. אבל על אוכל אני יודע הרבה.', 'All I know is that I know nothing. Except about lunch. I know a lot about lunch.'],
  ],
  farmer: [
    ['השעורה מבשילה. עוד שבוע, אם הגשם יחכה.', 'The barley is ripening. Another week, if the rain waits.'],
    ['חזירי בר חפרו לי חצי שדה. תהרגי אחד, אבשל לך.', 'Wild boar dug up half my field. Kill one and I will cook it for you.'],
    ['דמטר נותנת, אבל הגב שלי משלם.', 'Demeter gives, but my back pays.'],
    ['ידיים ביבול, עיניים בשמיים.', 'Hands in the crop, eyes on the sky.'],
  ],
  acolyte: [
    ['כל בוקר מטאטאים כאן את המדרגות. האלים אוהבים כניסה נקייה.', 'The steps are swept every morning. The gods like a clean doorway.'],
    ['הכוהן בפנים, אם את צריכה כישורים. כאן בחוץ שומרים על האש.', 'The priest is inside, if you need skills. Out here we keep the fire.'],
    ['עולי רגל מביאים סיפורים יותר ממנחות. גם זה טוב.', 'Pilgrims bring more stories than offerings. That is good too.'],
    ['שבי רגע בצל העמודים. הדרך תחכה.', 'Sit a moment in the shade of the columns. The road will wait.'],
  ],
  priest: [
    ['תשאירי קצת דבש במקדשון. האלים שמים לב לדברים קטנים.', 'Leave a little honey at the shrine. The gods notice small things.'],
    ['העשן עלה עקום הבוקר. משהו לא בסדר בעולם.', "The smoke rose crooked this morning. Something's wrong in the world."],
    ['כל שבועה נשמעת, ילדה. בחרי מילים בזהירות.', 'Every oath is heard, child. Choose your words with care.'],
    ['מתפללים לגשם ואז מתלוננים על הבוץ.', 'We pray for rain, then grumble about mud.'],
    ['המנחה הכי טובה? תודה כנה.', 'The best offering? Honest thanks.'],
  ],
  elder: [
    ['כשהייתי צעיר, האורקל ענתה ישר. היום רק חידות.', 'When I was young the Oracle answered plainly. Now, only riddles.'],
    ['הכפר הזה עמד פה לפני חומות טרויה.', 'This village stood here before the walls of Troy.'],
    ['תכבדי את הדרכים הישנות. ידיים טובות סללו אותן.', 'Respect the old roads. Good hands laid them.'],
    ['יש לך מבט של מישהי שאוהבים אותה.', 'You have the look of someone who is loved.'],
    ['בגילי נותנים לצעירות לרדוף מפלצות, ומספרים עליהן סיפורים.', 'At my age you let the young chase monsters, then tell the tales.'],
    ['קפצי לבקר מתי שתרצי. תמיד מישהו פה צריך עזרה.', "Drop by any time. Someone here always needs a hand."],
  ],
};
// a line or two that only makes sense in one place
const PLACE_LINES = {
  elaia: [['Roye? כולם מכירים את Roye. תחזירי אותו הביתה.', 'Roye? Everyone knows Roye. Bring him home.']],
  athenai: [['באתונה יש פילוסוף בכל פינה.', 'Athens has a philosopher on every corner.']],
  piraeus: [['כל מה שמגיע לאתונה עובר פה קודם. גם רכילות.', 'Everything bound for Athens passes here first. Gossip too.']],
  korinthos: [['קורינתוס: כדים, מסחר, ועוד כדים.', 'Corinth: jars, trade, and more jars.']],
  sparta: [['כן.', 'Yes.'], ['בספרטה לא מדברים הרבה.', "In Sparta we don't talk much."]],
  delphoi: [['התור לאורקל ארוך. תביאי אוכל.', 'The line for the Oracle is long. Bring food.']],
  thebai: [['מאז הספינקס, אף אחד פה לא אוהב חידות.', 'Since the Sphinx, nobody here likes riddles.']],
  larisa: [['לריסה, עיר הסוסים. הסוסים פה חכמים.', 'Larisa, city of horses. Clever horses, too.']],
  olympia: [['פה מתאמנים לאולימפיאדה.', 'People train for the Games here.']],
  knossos: [['המבוך? פה לא מדברים עליו.', "The Labyrinth? We don't talk about it here."]],
  mykonos: [['מיקונוס: רוח, טחנות, ועוד רוח.', 'Mykonos: wind, windmills, and more wind.']],
  naxos: [['דיוניסוס עשה פה מסיבה בשבוע שעבר. האי עוד מתאושש.', 'Dionysus threw a party here last week. The island is still recovering.']],
  hephaistia: [['האי של הנפח. אם משהו מתפוצץ, זה בכוונה.', "The smith's island. If something explodes, it's on purpose."]],
  ithaca: [['המלך שלנו יצא לטיול קצר לפני עשר שנים. הוא יחזור.', "Our king left on a short trip ten years ago. He'll be back."]],
  iolkos: [['מכאן יצאה הארגו.', 'The Argo sailed from here.'],
    ['גיזת הזהב? חוט אחד ממנה, והייתי פורש.', "The Golden Fleece? One thread of it and I'd retire."]],
  pella: [['פה בצפון קר, אבל האנשים חמים.', "It's cold up north, but the people are warm."]],
  kastoria: [['באגם יש מפלצת. או בול עץ.', "There's a monster in the lake. Or a log."]],
  kerkyra: [['מדי פעם נשטף לחוף מישהו שטוען שהוא מלך. אנחנו מגישים לו מרק.', 'Now and then a man washes up saying he is a king. We give him soup.']],
  trikka: [['אסקלפיוס נולד פה. כולם פה קצת רופאים.', "Asclepius was born here. We're all a bit of a doctor."]],
  naupaktos: [['במספנה בונים ספינות כל היום.', 'At the yard they build ships all day.']],
  stymphalos: [['הרקלס גירש פעם את הציפורים. הן חזרו.', 'Heracles chased the birds off once. They came back.']],
  epidauros: [['פה באים להתרפא, ולפעמים לתיאטרון.', 'People come here to heal, and sometimes for the theatre.']],
  gytheion: [['הנמל של ספרטה. פה מדברים קצת יותר.', "Sparta's port. Here we talk a little more."]],
  chios: [['מסטיק מכיוס, הכי טוב בעולם.', 'Chios mastic, the best in the world.']],
  kos: [['פה לומדים רפואה. מקום טוב להתעלף בו.', 'People study medicine here. A good place to faint.']],
  zakros: [['הארמון שלנו קטן מקנוסוס, אבל עם נוף לים.', 'Our palace is smaller than Knossos, but it has a sea view.']],
};
const LANDMARK_LINES = {
  library: [['מעל דלפי, מתחת למקדש אפולו, יש ספרייה שאיש לא זוכר מי בנה.', "Above Delphi, under Apollo's temple, is a library no one remembers building."],
    ['מלומדים הלכו לחפש את הספרייה ליד דלפי. רק הספרים חזרו.', 'Scholars went looking for the library near Delphi. Only the books came back.']],
  omphalos: [['בדלפי מונחת אבן טבור העולם, איפה שנפגשו הנשרים של זאוס.', "At Delphi lies the navel stone of the world, where Zeus's eagles met."]],
  labyrinth: [['בקנוסוס לא מדברים על המבוך, גם לא באור יום.', 'In Knossos nobody speaks of the Labyrinth, not even by day.'],
    ['בלילות ירח מלא שומעים געייה מתחת לקנוסוס.', 'On full-moon nights you can hear a bellow under Knossos.']],
  olympus: [['ביום בהיר רואים שלג על האולימפוס. אף אחד לא מטפס לשם.', 'On a clear day you can see snow on Olympus. Nobody climbs it.']],
  hesperides: [['מלחים מספרים על גן בקצה המערבי של העולם, עם תפוחי זהב.', 'Sailors tell of a garden at the western edge of the world, with golden apples.']],
  gorgon: [['יש אי בים מלא פסלים. אף אחד לא פיסל אותם.', "There's an island full of statues. Nobody carved them."]],
  noreturn: [['ספינות שמפליגות לאי הלבן לא חוזרות.', "Ships that sail for the white island don't come back."]],
  whirlpool: [['הליקה טבעה במפרץ בלילה אחד. היום המים שם מסתובבים.', 'Helike sank under the gulf in one night. Now the water there spins.']],
  temple: [['מקדש אתנה על דרך הגבעה. לפסל שלה אין פנים.', 'The Temple of Athena sits on the hill road. Her statue has no face.']],
  heroes: [['אחרי המקדש, הגיבורים המתים עומדים לאורך הדרך.', 'Past the temple, the dead heroes line the road.']],
  acheron: [['איפה שהנהרות השחורים נפגשים, המתים מחכים למעבורת.', 'Where the black rivers meet, the dead wait for the ferry.']],
};

function planFolk(S) {
  // about half again as many folk as before; only the nearest ten ever animate (see Townsfolk.update)
  const n = S.big === 3 ? 18 : S.big === 2 ? 13 : 9, roles = ['elder'];
  if (S.spots.forge) roles.push('smith');
  if (S.p.coast) roles.push('fisher');
  if (S.home || (S.big === 1 && !S.p.coast)) roles.push('shepherd');
  for (let i = 0; i < Math.min(S.big === 3 ? 2 : 1, S.spots.stalls.length); i++) if (!S.home || i) roles.push('merchant');
  roles.push(...tradesOf(S));
  while (roles.length < n + 2) roles.push('villager');
  // round 23 (Roy): every temple gets someone with a quest: a temple keeper on the steps (the priest is inside selling
  // skills). Not Elaia's: its temple belongs to the story's opening (the tutorial priest). Added last, so every other
  // villager keeps the seed, face and id it always had.
  if (S.templeKeeper && !S.home) roles.push('acolyte');
  roles.push('alchemist'); // round 28: the fusion NPC, last so every other face and id stays as it was
  roles.push(...extraRoles(S)); // round 33 (NPC): the watch, a scholar, a farmer (npcs.js), after everyone older
  if (isOnline()) roles.push('crafter'); // BETA ONLINE (Roy 27.10): the artificer in every town (js/online/craft/), last of all so every other citizen keeps their seed and id; never in the campaign
  const count = {}, base = hashStr(S.id);
  S.folk = roles.map((role, k) => {
    const i = count[role] = (count[role] ?? -1) + 1;
    return { id: S.id + '_' + role + i, role, i, k, seed: base * 7 + k * 131 + 11, nightOut: SHOP_ROLES.has(role) || role === 'acolyte' || role === 'fisher' || (role === 'villager' && i < 2) || role === 'guard' };
  });
  // Roy (city53): online only, the citizens who only stand about (the plain villagers: no trade, no errand, one line) are 60% fewer; the
  // first one stays (the quests' hook, quests.js isWho) and every trade, keeper, guard and quest giver is untouched. The campaign keeps all.
  if (isOnline()) { const m = S.folk.filter((f) => f.role === 'villager').length, keep = Math.max(1, Math.round(m * .4)); S.folk = S.folk.filter((f) => f.role !== 'villager' || f.i < keep); }
}

class Townsfolk {
  constructor(g, towns) {
    this.g = g; this.towns = towns; this.all = []; this.awake = []; this.acc = 0; this.queue = [];
  }
  spawn(S, f) {
    const g = this.g;
    // round 33 (NPC): the role's model from its archetype (npcs.js), in the town's colour and its land's dress
    const A = archetype(f.role), rig = A.model(f, S, tintOf(S), S.region ||= regionOf(S.id));
    if (f.role === 'villager' && !rig.info?.child) { if (f.seed % 3) sash(rig, tintOf(S), .08, (f.seed % 2 ? 1 : -1) * .72); else neckTrim(rig, tintOf(S)); }
    const female = !!rig.info?.female, list = female ? FEMALE : MALE, nm = list[hashStr(f.id) % list.length], tt = TITLE[f.role];
    const name = tt ? { he: nm[0] + tt[female ? 2 : 0], en: nm[1] + tt[female ? 3 : 1] } : { he: nm[0], en: nm[1] };
    const key = 'tf_' + f.id;
    NAMES[key] = { n: name, c: ROLE_COLOR[f.role] || '#cdbb98' };
    const npc = {
      id: f.id, place: S.id, role: f.role, name, key, rig, pos: rig.root.position, facing: 0, anim: { moving: false, speed: .5 },
      S, f, mode: 'idle', t: .5 + Math.random() * 2, spot: null, target: null, hidden: false, talking: false, onTalk: null,
      speed: 1.05 + (hashStr(f.id + 's') % 40) / 100, partner: null, last: -1,
    };
    const s0 = this.homeSpot(npc) || S.spots.plaza[0] || { x: S.cx, z: S.cz, ry: 0 }, dn = this.dryNear(s0.x, s0.z), start0 = dn ? { ...s0, ...dn } : s0; // (Roy 27.10: never standing in the water)
    const start = this.keeps(npc) ? start0 : this.freeAt(npc, start0) || start0; // (Roy 04.11: not into someone already standing there)
    rig.root.position.set(start.x, g.world.ground(start.x, start.z), start.z);
    rig.root.rotation.y = npc.facing = start.ry || 0;
    g.scene.add(rig.root);
    batchRig(rig); rig.root.userData.rbCull = 4.5; // (Perf, Roy 03.11: the people who hold still were never merged (part by part draws) and every one was checked and matrix-updated each frame, seen or not; now merged, and left out of the frame while neither the camera nor the sun's shadow box reaches them: rigbatch.js)
    npc.interact = g.addInteract({ pos: npc.pos, label: TX.talk(name), r: A.interact.r, h: A.interact.h, kind: 'quiet', cond: () => !npc.hidden && !npc.asleep, onUse: () => this.talk(npc) });
    if (this.night() && !f.nightOut) this.hide(npc, true);
    if (SHOP_ROLES.has(f.role)) this.dress(npc, start);
    S.npcs.push(npc); this.all.push(npc);
    g.villagers.set(npc.id, npc); g.speakers[key] = rig;
    g.onVillager?.(npc, true);
    return npc;
  }
  // a trade's sign beside its spot and its badge over the head; the priest of a walled town is inside the temple
  // (interiors.js), so the badge floats over the temple door and the priest stays hidden out here
  dress(npc, at) {
    const S = npc.S, inside = npc.role === 'priest' && !!S.templeDoor, deco = npc.deco = new THREE.Group();
    if (!inside && tradeSpot(S, npc.role)?.row) { npc.sign = null; npc.badge = badgeSprite(npc.role); npc.badgeY = 2.75; npc.badge.position.y = npc.badgeY; npc.rig.root.add(npc.badge); this.g.scene.add(deco); return; } // (Roy, shops95: her booth in the shop row carries the trade's board)
    const k = inside ? 1 : CK.SHOP_SCALE, [sx, sz] = turn((inside ? 2.8 : -1.8) * k, (inside ? .4 : 1.5) * k, at.ry || 0); // out front, by her left hand (Roy, shops95: the front is 20% smaller, so it stands that much nearer, her canopy still over her)
    const sg = npc.sign = CK.makeShopFront(signTexture(npc.role), ROLE_COLOR[npc.role] || '#b42a2a', !inside && SHOP_CANOPY.has(npc.role) ? 1 : 0); sg.position.set(at.x + sx, this.g.world.ground(at.x + sx, at.z + sz), at.z + sz); sg.rotation.y = at.ry || 0; deco.add(sg); sg.updateMatrixWorld(true);
    npc.badge = badgeSprite(npc.role);
    npc.badgeY = inside ? this.g.world.ground(at.x, at.z) + 4.2 : 2.75;
    if (inside) { npc.inside = true; this.hide(npc, true); npc.mode = 'inside'; npc.badge.position.set(at.x, npc.badgeY, at.z); npc.badge.scale.setScalar(1); deco.add(npc.badge); }
    else { npc.badge.position.y = npc.badgeY; npc.rig.root.add(npc.badge); }
    this.g.scene.add(deco);
  }
  despawn(npc) {
    const g = this.g;
    npc.deco?.removeFromParent();
    g.removeInteract(npc.interact);
    npc.rig.root.removeFromParent();
    if (npc.spot) npc.spot.occ = null;
    g.villagers.delete(npc.id); delete g.speakers[npc.key];
    const S = npc.S; S.npcs.splice(S.npcs.indexOf(npc), 1); this.all.splice(this.all.indexOf(npc), 1);
    g.onVillager?.(npc, false);
  }
  night() { return this.g.world.sky.night > .55; }
  homeSpot(npc) {
    const sp = npc.S.spots;
    switch (npc.role) {
      case 'smith': return sp.forge;
      case 'merchant': return sp.stalls[npc.f.i]?.back;
      case 'priest': case 'weaponsmith': case 'armourer': case 'trader': case 'alchemist': case 'crafter': return tradeSpot(npc.S, npc.role);
      case 'acolyte': return npc.S.templeKeeper || sp.plaza[0];
      case 'fisher': return sp.shore || sp.plaza[1];
      case 'shepherd': return sp.out[npc.f.i % Math.max(1, sp.out.length)];
      case 'guard': return this.post(npc, 0) || sp.plaza[(npc.f.i * 3 + 1) % Math.max(1, sp.plaza.length)];
      case 'scholar': return sp.board || sp.seats[0] || sp.plaza[2 % Math.max(1, sp.plaza.length)];
      case 'farmer': return sp.out[(npc.f.i + 2) % Math.max(1, sp.out.length)] || sp.plaza[0];
      default: return sp.doors.length ? sp.doors[npc.f.k % sp.doors.length] : sp.plaza[npc.f.k % Math.max(1, sp.plaza.length)];
    }
  }
  // round 33 (NPC): a watchman's post just inside a gate, by the road (side by i), facing out; k 1: further in, his beat
  post(npc, k) {
    const G = npc.S.gates?.filter((q) => !q.sea); if (!G?.length) return null;
    const q = G[Math.floor(npc.f.i / 2) % G.length], side = npc.f.i % 2 ? 1 : -1, d = 4 + k * 7;
    return { x: q.x + q.ux * d - q.uz * 2.6 * side, z: q.z + q.uz * d + q.ux * 2.6 * side, ry: Math.atan2(-q.ux, -q.uz) + (k ? Math.PI : 0) };
  }
  hide(npc, on) {
    npc.hidden = on; npc.rig.root.visible = !on;
    if (on) { npc.mode = 'home'; npc.t = 4 + Math.random() * 6; if (npc.spot) { npc.spot.occ = null; npc.spot = null; } }
  }
  // ---------------------------------------------------------------- behaviour
  pathOK(npc, x, z) {
    const claims = this.g.claims || [], p = npc.pos;
    for (const c of claims) {
      const dx = x - p.x, dz = z - p.z, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.z - p.z) * dz) / L2));
      if (Math.hypot(p.x + dx * t - c.x, p.z + dz * t - c.z) < c.r + 1) return false;
    }
    return true;
  }
  // Roy 27.10 ("the village NPCs shouldn't walk through water"): any water counts, a shallow edge they would wade too
  wet(x, z) { return this.g.world.depthAt(x, z) > 0; }
  // is the way from (x, z) through the route's corners to the spot dry all along (sampled every half metre)?
  dryWay(x, z, route, spot) {
    for (const q of [...(route || []), spot]) {
      const L = Math.hypot(q.x - x, q.z - z), n = Math.ceil(L / .5);
      for (let i = 1; i <= n; i++) if (this.wet(x + (q.x - x) * i / n, z + (q.z - z) * i / n)) return false;
      x = q.x; z = q.z;
    }
    return true;
  }
  // the way round what stands in between (v31), and round the water: null when there is none on dry land
  route(npc, x1, z1) {
    const W = (x, z) => this.wet(x, z), r = CK.routeAround(this.g.world.collide, npc.pos.x, npc.pos.z, x1, z1, .4, W);
    return this.dryWay(npc.pos.x, npc.pos.z, r, { x: x1, z: z1 }) ? r || [] : null;
  }
  // the nearest dry place to (x, z) (a spot of an old layout that sits in a canal: where she stands instead)
  dryNear(x, z) {
    if (!this.wet(x, z)) return { x, z };
    for (let d = 1; d <= 12; d += 1) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!this.wet(px, pz) && !this.g.world.collide.blocked(px, pz, .3)) return { x: px, z: pz }; }
    return null;
  }
  // ---------------------------------------------------------------- room to stand (Roy 04.11: "lots of NPCs stand inside each
  // other, so you can't click them"). The trades and the temple keeper keep their own spot (keptSpots: placed apart at the
  // source); everyone else, wherever they stop (a door, a plaza spot, the well, a stall's front, a chat), stops SPACE_REST clear
  // of the others standing or headed there, of the kept spots, of the people who are not townsfolk (the story's, the halls',
  // Chiron, the guild master, the banker: g.speakers) and of the crowd's idlers; else a step aside, else another errand
  keeps(npc) { return SHOP_ROLES.has(npc.role) || npc.role === 'acolyte'; }
  others(S) {
    const now = this.g.time || 0;
    if (S.othersT !== undefined && now - S.othersT < 1 && S.others) return S.others;
    const g = this.g, out = [], R2 = (S.r || 40) + 30;
    for (const [key, rig] of Object.entries(g.speakers || {})) {
      const r = rig?.root; if (key.startsWith('tf_') || !r || r === g.player?.rig?.root || !r.visible || r.parent !== g.scene) continue; // (tf_: the townsfolk themselves)
      if (Math.hypot(r.position.x - S.cx, r.position.z - S.cz) < R2) out.push({ x: r.position.x, z: r.position.z, r: SPACE });
    }
    for (const q of S.reserved || []) out.push({ x: q.x, z: q.z, r: SPACE }); // (Chiron is long: two metres round them)
    for (const T0 of g.poiCrowds?.towns || []) if (T0.id === S.id) for (const q of T0.idle) out.push(q);
    S.othersT = now; return (S.others = out);
  }
  taken(npc, x, z, gap = SPACE_REST) {
    const S = npc.S;
    for (const o of S.npcs) {
      if (o === npc || o.hidden) continue;
      const q = o.mode === 'walk' && o.target ? o.target : o.pos;
      if (Math.hypot(q.x - x, q.z - z) < gap) return true;
    }
    const own = S.spots && this.homeSpot(npc); // (the smith's anvil and a merchant's own stall are theirs to stand at)
    if (S.spots && keptSpots(S).some((q) => q !== own && Math.hypot(q.x - x, q.z - z) < Math.max(gap, 1.6))) return true; // (a trade, with the sign at her side, wants a little more room)
    return this.others(S).some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(gap, q.r || 0));
  }
  // a kept spot that the buildings, once up, show to be inside a solid (Pella's and Delphi's temple keeper stood in the citadel's
  // walls, which reach over the temple's steps there): moved out to the nearest open ground, for good (the spot object itself, so
  // the maps, the quests and her walks home all follow); a stall's keeper behind the counter is meant to be there
  unwall(n) {
    const h = this.homeSpot(n), C = this.g.world.collide;
    if (!h || h.unwalled || n.S.spots.stalls.some((s) => s.back === h)) return;
    const q = { x: h.x, z: h.z }; if (!C.resolve(q, .15, false) || Math.hypot(q.x - h.x, q.z - h.z) < .4) return;
    const o = { x: h.x, z: h.z }; C.resolve(o, .5, false); if (this.wet(o.x, o.z)) return;
    h.x = o.x; h.z = o.z; h.unwalled = true; n.S.tradeMarks = null; n.S.othersT = undefined;
    this.goTo(n, h, 'idle', 4);
  }
  // the spot itself when it is clear, else the nearest clear, dry, open place a step or two round it (null: none; a bench
  // seat is taken or not, never shifted)
  freeAt(npc, spot) {
    const C = this.g.world.collide, own = this.homeSpot(npc);
    // (a spot inside a solid, a chat's middle in a stall, is never reached: the walk ends pressed to its edge, where the stall's
    // keeper steps out too. Her own spot, a seat, is hers however it stands)
    if (!this.taken(npc, spot.x, spot.z) && (spot.sit || own && Math.hypot(spot.x - own.x, spot.z - own.z) < .05 || !C.blocked(spot.x, spot.z, .3))) return spot;
    if (spot.sit) return null;
    const a0 = (hashStr(npc.id) % 360) * Math.PI / 180;
    for (const d of [1.4, 2, 2.6]) for (let k = 0; k < 8; k++) {
      const a = a0 + k * TAU / 8, x = spot.x + Math.cos(a) * d, z = spot.z + Math.sin(a) * d;
      if (this.wet(x, z) || C.blocked(x, z, .35) || this.taken(npc, x, z)) continue;
      return { x, z, ry: spot.ry };
    }
    return null;
  }
  goTo(npc, spot, then, dur) {
    if (!spot || this.wet(spot.x, spot.z) || !this.pathOK(npc, spot.x, spot.z)) return false;
    if (spot.occ && spot.occ !== npc) return false;
    if (then !== 'home' && !this.keeps(npc)) { const f = this.freeAt(npc, spot); if (!f) return false; spot = f; }
    const route = this.route(npc, spot.x, spot.z); if (!route) return false; // (Roy 27.10: never across the water: another errand)
    if (npc.spot && npc.spot !== spot) npc.spot.occ = null;
    npc.spot = spot; spot.occ = npc;
    npc.mode = 'walk'; npc.target = spot; npc.then = then; npc.dur = dur; npc.best = Infinity; npc.stuck = 0;
    npc.route = route.length ? route : null; npc.replan = false; // v31 (Roy): round houses and fountains, not into them
    return true;
  }
  choose(npc) {
    const S = npc.S, sp = S.spots, R = Math.random, night = this.night();
    npc.anim.sit = false; npc.anim.attackT = undefined; npc.partner = null; npc.anim.talk = false;
    if (night && !npc.f.nightOut) { const h = this.homeSpot(npc) || sp.plaza[0]; if (h && this.goTo(npc, { x: h.x, z: h.z, ry: h.ry }, 'home', 0)) return; this.hide(npc, true); return; }
    const pickArr = (a) => a[Math.floor(R() * a.length)];
    const role = npc.role, r = R();
    const stay = (spot, mode, d0, d1) => this.goTo(npc, spot, mode, d0 + R() * (d1 - d0));
    const Bh = archetype(role).behavior, busy = R() < (Bh.share ?? 0) ? 'work' : 'idle'; // round 33 (NPC): the role's work loop at its spot, part of the time (npcs.js)
    if (role === 'smith' && sp.forge && r < .72 && stay(sp.forge, 'work', 10, 22)) return;
    if (role === 'merchant' && sp.stalls[npc.f.i] && stay(sp.stalls[npc.f.i].back, busy, 10, 24)) return; // (Roy 04.11: always at her stall: off on errands she came back wedged against its edge, in someone's place)
    // the trades never leave their spot, day or night, so V always finds them in the same place
    if (SHOP_ROLES.has(role) || role === 'acolyte') { const h = this.homeSpot(npc); if (h && this.goTo(npc, { x: h.x, z: h.z, ry: h.ry }, busy, 20 + R() * 20)) return; npc.mode = 'idle'; npc.t = 4; return; }
    if (role === 'guard') { const h = r < .7 ? this.homeSpot(npc) : this.post(npc, 1); if (h && this.goTo(npc, { ...h }, r < .7 ? 'work' : 'idle', r < .7 ? 18 + R() * 20 : 6 + R() * 6)) return; }
    if (role === 'scholar' && r < .6) { const h = this.homeSpot(npc); if (h && stay(h, h.sit ? 'sit' : 'work', 12, 26)) return; }
    if (role === 'farmer' && sp.out.length && r < .75 && stay(this.homeSpot(npc) || pickArr(sp.out), 'work', 12, 26)) return;
    if (role === 'fisher' && sp.shore && r < .6 && stay(sp.shore, busy, 12, 26)) return;
    if (role === 'shepherd' && sp.out.length && r < .7 && stay(pickArr(sp.out), busy, 10, 20)) return;
    if (role === 'elder' && r < .5) { const s = sp.seats.find((q) => !q.occ); if (s && stay(s, 'sit', 18, 40)) return; }
    if (role === 'elder' && r < .75 && sp.board && stay(sp.board, 'idle', 8, 16)) return;
    // ordinary errands
    const k = R();
    if (!night && k < .22) { // a chat with a neighbour
      const other = S.npcs.find((o) => o !== npc && !o.hidden && !o.talking && !o.partner && o.mode !== 'walk' && o.mode !== 'work' && o.mode !== 'sit' &&
        (o.role === 'villager' || o.role === 'elder' || o.role === 'shepherd' || o.role === 'scholar') && Math.hypot(o.pos.x - npc.pos.x, o.pos.z - npc.pos.z) < 22);
      if (other) {
        const mx = (npc.pos.x + other.pos.x) / 2, mz = (npc.pos.z + other.pos.z) / 2, a = Math.atan2(other.pos.x - npc.pos.x, other.pos.z - npc.pos.z);
        const d = 10 + R() * 6;
        const s1 = { x: mx - Math.sin(a) * .7, z: mz - Math.cos(a) * .7, ry: a }, s2 = { x: mx + Math.sin(a) * .7, z: mz + Math.cos(a) * .7, ry: a + Math.PI };
        if (this.goTo(npc, s1, 'chat', d)) { if (this.goTo(other, s2, 'chat', d)) { npc.partner = other; other.partner = npc; return; } }
      }
    }
    if (k < .4 && sp.stalls.length && stay(pickArr(sp.stalls).front, 'idle', 5, 12)) return;
    if (k < .52 && sp.well && stay(sp.well, 'idle', 4, 9)) return;
    if (k < .66) { const s = sp.seats.find((q) => !q.occ); if (s && stay(s, 'sit', 12, 28)) return; }
    if (k < .82 && sp.doors.length && stay(pickArr(sp.doors), 'idle', 6, 14)) return;
    if (night && sp.out.length && stay(pickArr(sp.out), 'idle', 8, 16)) return;
    if (sp.plaza.length && stay({ ...pickArr(sp.plaza) }, 'idle', 4, 10)) return;
    if (this.taken(npc, npc.pos.x, npc.pos.z)) { const f = this.freeAt(npc, { x: npc.pos.x, z: npc.pos.z, ry: npc.facing }); if (f && stay(f, 'idle', 3, 7)) return; } // (Roy 04.11: not left standing in someone)
    npc.mode = 'idle'; npc.t = 3 + R() * 4;
  }
  step(npc, dt) {
    const g = this.g, a = npc.anim, P = g.player?.pos;
    const dP = P ? Math.hypot(P.x - npc.pos.x, P.z - npc.pos.z) : 99;
    if (npc.talking) {
      a.moving = false; a.sit = false; a.attackT = undefined;
      a.talk = g.ui?.talking && g.ui?.speaker === npc.key;
      if (P) this.face(npc, Math.atan2(P.x - npc.pos.x, P.z - npc.pos.z), dt);
      a.look = P || null;
      return;
    }
    a.look = npc.partner ? npc.partner.pos : attend(npc, dt, P, dP, this.still); // round 33 (NPC): a glance as she comes near, not a stare (npcs.js)
    if (npc.mode === 'walk') {
      // v31: the way round what stands in between, corner by corner (Townsfolk.goTo)
      while (npc.route?.length > 1 && Math.hypot(npc.route[0].x - npc.pos.x, npc.route[0].z - npc.pos.z) < .45) { npc.route.shift(); npc.best = Infinity; }
      const tg = npc.route?.length > 1 ? npc.route[0] : npc.target, dx = tg.x - npc.pos.x, dz = tg.z - npc.pos.z, d = Math.hypot(dx, dz);
      if (d < .2 && tg === npc.target) { // arrived
        npc.pos.x = tg.x; npc.pos.z = tg.z;
        a.moving = false;
        if (npc.then === 'home') { this.hide(npc, true); return; }
        npc.mode = npc.then; npc.t = npc.dur; a.sit = npc.then === 'sit';
        if (npc.mode === 'work') npc.workT = 0;
        return;
      }
      // V standing in the way: wait
      if (dP < 1.1 && ((P.x - npc.pos.x) * dx + (P.z - npc.pos.z) * dz) > 0) { a.moving = false; return; }
      const s = Math.min(d, npc.speed * dt), nx = npc.pos.x + dx / d * s, nz = npc.pos.z + dz / d * s;
      { const w1 = g.world.depthAt(nx, nz); if (w1 > 0 && w1 >= g.world.depthAt(npc.pos.x, npc.pos.z)) { npc.mode = 'idle'; npc.t = this.taken(npc, npc.pos.x, npc.pos.z) ? .1 : 1; a.moving = false; return; } } // (Roy 27.10: not one step into the water, however shallow; out of it, always)
      const ox = npc.pos.x, oz = npc.pos.z;
      npc.pos.x = nx; npc.pos.z = nz;
      g.world.resolve(npc.pos, .32);
      if (g.world.collide.blocked(npc.pos.x, npc.pos.z, .2)) { npc.pos.x = ox; npc.pos.z = oz; } // (v31: wedged between two things: no step at all, never into either)
      npc.pos.y = g.world.ground(npc.pos.x, npc.pos.z);
      this.face(npc, Math.atan2(dx, dz), dt * 1.4);
      a.moving = true; a.speed = .42 + npc.speed * .1;
      if (d < npc.best - .3) { npc.best = d; npc.stuck = 0; }
      else if ((npc.stuck += dt) > 1 && !npc.replan) { npc.replan = true; npc.stuck = 0; npc.best = Infinity; const r2 = this.route(npc, npc.target.x, npc.target.z); if (r2) npc.route = r2.length ? r2 : null; } // (v31: held up: look for a way round once, on dry land)
      else if (npc.stuck > 2.5) { npc.mode = 'idle'; npc.t = this.taken(npc, npc.pos.x, npc.pos.z) ? .1 : .5 + Math.random(); a.moving = false; } // (Roy 04.11: held up in someone's place: choose again at once)
      return;
    }
    a.moving = false;
    if (npc.turnTo && npc.mode === 'idle') this.face(npc, Math.atan2(npc.turnTo.x - npc.pos.x, npc.turnTo.z - npc.pos.z), dt * .5); // she has stayed close: they turn to her
    else if (npc.spot && npc.mode !== 'idle' || (npc.spot && npc.spot.ry != null && npc.mode === 'idle' && !a.look)) this.face(npc, npc.spot.ry ?? npc.facing, dt * .6);
    if (npc.mode === 'chat') {
      const o = npc.partner;
      if (o) { this.face(npc, Math.atan2(o.pos.x - npc.pos.x, o.pos.z - npc.pos.z), dt); npc.chatT = (npc.chatT || 0) + dt; a.talk = (Math.floor(npc.chatT / 2.2) % 2) === (npc.id < o.id ? 0 : 1) && o.mode === 'chat'; }
      else a.talk = false;
    } else a.talk = false;
    if (npc.mode === 'work' && archetype(npc.role).behavior.work === 'hammer') { // the smith at the anvil (the others' loops: npcs.js pose)
      npc.workT += dt; const c = npc.workT % 1.6;
      a.attackT = c < .55 ? c : undefined; a.combo = 2;
    } else a.attackT = undefined;
    if ((npc.t -= dt) <= 0) { if (npc.partner) { npc.partner.partner = null; } this.choose(npc); }
  }
  face(npc, ang, k) {
    const r = npc.rig.root; r.rotation.y += wrapA(ang - r.rotation.y) * Math.min(1, k * 6); npc.facing = r.rotation.y;
  }
  talk(npc) {
    const g = this.g;
    if (npc.onTalk) { npc.onTalk(npc); return; }
    if (npc.talking) return;
    if (npc.role === 'alchemist' && g.fusion) { g.fusion.open(npc); return; }
    if (npc.role === 'crafter') { g.craft?.open(npc); return; } // online only (js/online/craft/)
    if (SHOP_ROLES.has(npc.role) && g.shops) { g.shops.open(npc); return; }
    npc.talking = true;
    const line = this.line(npc);
    const done = () => { npc.talking = false; npc.anim.talk = false; };
    Promise.resolve(g.S?.say?.(npc.key, line)).then(done, done);
  }
  line(npc) {
    const R = Math.random, S = npc.S, night = this.night();
    let pool;
    if (night && R() < .5) pool = LINES.night;
    else if (LINES[npc.role] && R() < .5) pool = LINES[npc.role];
    else if (PLACE_LINES[S.id] && R() < .3) pool = PLACE_LINES[S.id];
    else if (S.landmark && LANDMARK_LINES[S.landmark] && R() < .35) pool = LANDMARK_LINES[S.landmark];
    else if (R() < .3) pool = S.p.coast ? LINES.coast : LINES.inland;
    else pool = LINES.general;
    let i = Math.floor(R() * pool.length); if (pool.length > 1 && pool[i] === npc.last) i = (i + 1) % pool.length;
    npc.last = pool[i];
    return L(pool[i][0], pool[i][1]);
  }
  // ---------------------------------------------------------------- per frame
  update(dt) {
    const g = this.g, P = g.player?.pos;
    if (!P || !g.scene) return;
    this.acc += dt;
    if (this.acc > .5) {
      this.acc = 0;
      const inRealm = !!g.world.realm;
      // which towns are close enough to be lived in
      for (const S of this.towns) {
        const d = Math.hypot(P.x - S.cx, P.z - S.cz);
        if (!inRealm && d < S.r + 85) { if (!S.live) { S.live = true; for (const f of S.folk) if (!S.npcs.some((n) => n.f === f)) this.queue.push([S, f]); } }
        else if (S.live && (inRealm || d > S.r + 150)) { S.live = false; this.queue = this.queue.filter((q) => q[0] !== S); for (const n of [...S.npcs]) this.despawn(n); }
      }
      // day and night: some go home at dusk and come out at dawn
      const night = this.night();
      for (const n of this.all) {
        if (n.hidden && (!night || n.f.nightOut) && n.mode === 'home' && (n.t -= .5) <= 0) {
          const h0 = this.homeSpot(n), h1 = h0 && (this.dryNear(h0.x, h0.z) || h0), h = h1 && (this.keeps(n) ? h1 : this.freeAt(n, h1) || h1); if (h) { n.pos.set(h.x, g.world.ground(h.x, h.z), h.z); }
          this.hide(n, false); n.mode = 'idle'; n.t = .5 + Math.random() * 2;
        } else if (!n.hidden && night && !n.f.nightOut && n.mode !== 'walk' && !n.talking && Math.random() < .15) { n.t = 0; }
      }
      // the nearest ten move and breathe; the rest hold still (and vanish far away)
      const list = this.all.map((n) => [Math.hypot(n.pos.x - P.x, n.pos.z - P.z), n]).sort((x, y) => x[0] - y[0]);
      this.awake = [];
      for (const [d, n] of list) {
        n.asleep = !(d < 60 && this.awake.length < 10 && !n.hidden);
        if (!n.asleep) this.awake.push(n);
        n.rig.root.visible = !n.hidden && d < 95;
        n.rig.root.userData.rbLazy = n.asleep; // (rigbatch.js: the ones that hold still are checked every 16th frame)
      }
      for (const n of this.awake) if (this.keeps(n) && !n.inside && n.mode !== 'walk' && !n.talking) this.unwall(n);
      // (Roy 04.11) whoever still finds themselves at rest in someone's place chooses again now; one wedged there, against a
      // stall or a wall with no way out, steps to the nearest clear place beside it
      for (const n of this.awake) {
        if (this.keeps(n) || n.hidden || n.talking || n.mode === 'walk' || n.mode === 'sit' || !this.taken(n, n.pos.x, n.pos.z)) { n.kicked = 0; continue; }
        if ((n.kicked = (n.kicked || 0) + 1) < 3) { n.t = Math.min(n.t, .05); continue; }
        const f = this.freeAt(n, { x: n.pos.x, z: n.pos.z, ry: n.facing }); if (f && f !== n.spot) { n.pos.set(f.x, g.world.ground(f.x, f.z), f.z); n.kicked = 0; if (n.spot) n.spot.occ = null; n.spot = null; }
      }
    }
    // new villagers. Roy 27.10 (stutters on the way into a town): building one takes 10-50 ms, and a town's twenty came one
    // per frame, so the frames ran slow for the whole approach. A town still far ahead (they come alive 85 m out) now has
    // its people built in the browser's idle time between frames, one at a time and no more than one every 0.1 s; the
    // town she is already in (a teleport, a load) still gets one per frame, to be full at once
    if (this.queue.length) {
      const S0 = this.queue[0][0];
      if (Math.hypot(P.x - S0.cx, P.z - S0.cz) < S0.r + 20) { const [S, f] = this.queue.shift(); if (S.live) this.spawn(S, f); }
      else if (!this.idleAsk && performance.now() - (this.idleAt || 0) > 100) {
        this.idleAsk = true;
        const go = () => { this.idleAsk = false; this.idleAt = performance.now(); if (!this.g.scene || !this.g.player) return; const q = this.queue.shift(); if (q && q[0].live) this.spawn(q[0], q[1]); };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 400 }); else setTimeout(go, 16);
      }
    }
    const pp = this.pp ||= P.clone(); this.still = Math.hypot(P.x - pp.x, P.z - pp.z) < .03 * Math.max(1, dt * 60); pp.copy(P); // is V standing still (npcs.js attend)
    for (const n of this.awake) {
      if (n.hidden) continue;
      n.rig.root.userData.rbLazy = false;
      this.step(n, dt);
      const ad = animLod.step(n.rig, dt, n.pos, n.talking); if (!ad) continue; // (Perf, Roy 31.10: further off a step every 2nd / 3rd frame, off screen none: animlod.js)
      animateRig(n.rig, ad, n.anim);
      npcPose(n, ad); // round 33 (NPC): work loops, stances and talk gestures over the shared animation
    }
    // the trades' marks: within a short walk, out of cutscenes, and giving way to the gold mark of a quest. Round 33 (Roy):
    // the floating badge gives its place to the gold talk diamond everyone V can talk to wears (main.js, marks.js: it reads
    // n.badgeOn, and for the priest inside the temple floats over the door where the badge was); the stall sign beside
    // her keeps the trade's icon. The badge object stays as the anchor (position, badgeY) for the marks.
    for (const n of this.all) {
      const b = n.badge; if (!b) continue;
      const bp = n.inside ? b.position : n.pos;
      n.badgeOn = !g.cutscene && (n.inside || !n.questMark) && Math.abs(bp.x - P.x) + Math.abs(bp.z - P.z) < 44;
      b.visible = false;
      const hb = n.sign?.userData.board, cp = g.cam?.pos;
      if (hb && cp && n.badgeOn) { hb.getWorldPosition(_sv); hb.rotation.y += wrapA(Math.atan2(cp.x - _sv.x, cp.z - _sv.z) - n.sign.rotation.y - hb.rotation.y) * Math.min(1, dt * 3); }
    }
  }
}

// ================================================================== flags for music and ambience
function riverIndex() {
  return [...(T.rivers || []), ...(T.SCENERY || []).flatMap((f) => f.sound || [])].map((r) => { // (the scenery's falls, brook and spring play the river's loop too)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of r.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { r, x0: x0 - 40, z0: z0 - 40, x1: x1 + 40, z1: z1 + 40 };
  });
}
function nearRiver(idx, x, z, m = 25) {
  for (const q of idx) {
    if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue;
    const P = q.r.pts, lim = q.r.w * .5 + m;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      if (Math.min(a[0], b[0]) - lim > x || Math.max(a[0], b[0]) + lim < x || Math.min(a[1], b[1]) - lim > z || Math.max(a[1], b[1]) + lim < z) continue;
      const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
      if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < lim) return true;
    }
  }
  return false;
}

// ================================================================== entry point
export function registerPOIs(g) {
  validateArchetypes(LINES); // round 33 (NPC): every role's model, title, lines and work loop present (warns in the console)
  const t0 = performance.now();
  g.waystones = g.waystones || []; g.docks = g.docks || []; g.villagers = g.villagers || new Map();
  g.hiddenMarks = g.hiddenMarks || []; g.landmarks = g.landmarks || {}; g.claims = g.claims || [];
  g.flags = g.flags || {};
  registerScenery(g); // Roy 08.11: waterfalls and places to look at in the early areas (scenery.js): their footprints are claimed first, so nothing else is planned on them
  WS.clear(); FEATURES.length = 0;
  const ctx = new Ctx(g);
  const chestTick = chestApi(g);
  g.wakeWaystone = (id, quiet = false) => { const ws = WS.get(id); if (ws) wakeStone(g, ws, quiet); return ws || null; };

  // settlements, biggest first so they get the best ground
  const towns = T.placeList.filter((p) => SETTLE.has(p.kind)).sort((a, b) => b.r - a.r).map((p) => planSettlement(ctx, p)), tTowns = performance.now() - t0;
  const LM = ['library', 'omphalos', 'labyrinth', 'olympus', 'hesperides', 'gorgon', 'noreturn', 'whirlpool', 'temple', 'heroes', 'acheron'];
  for (const S of towns) {
    clusterFeatures(g, 'town_' + S.id, S.lots.filter((l) => l !== S.dockLot), 8);
    if (S.dockLot) addFeature(g, 'dock_' + S.id, [S.dockLot], { r: 110 });
    if (S.high.length) addFeature(g, S.id === 'athenai' ? 'acropolis' : 'high_' + S.id, S.high, { r: 260 });
    let best = null, bd = 2800;
    for (const id of LM) { const q = T.PLACES[id]; if (!q) continue; const d = Math.hypot(q.x - S.cx, q.z - S.cz); if (d < bd) { bd = d; best = id; } }
    S.landmark = best;
  }
  // landmark dressing (the story owns the temple, the heroes' road and the Acheron)
  for (const id of Object.keys(LANDMARKS)) planLandmark(ctx, id);
  planGorgon(ctx);
  planNoReturn(ctx);
  const wp = T.PLACES.whirlpool;
  if (wp) {
    const lot = addLot(ctx, null, { type: 'whirlpool', args: [], x: wp.x, z: wp.z, ry: 0, y: 0, rad: 8, noPad: true, noReserve: true, noCol: true });
    g.landmarks.whirlpool = { id: 'whirlpool', x: wp.x, z: wp.z, type: 'whirlpool', prop: null, lot };
    lot.onBuild = (p) => { g.landmarks.whirlpool.prop = p; }; lot.onDispose = () => { g.landmarks.whirlpool.prop = null; };
    addFeature(g, 'lm_whirlpool', [lot], { r: 140 });
  }
  // stone bridges where the roads cross rivers
  planRoadBridges(ctx);
  // temple doors: inside is a map of its own, with the town's priest (interiors.js)
  for (const S of towns) if (S.templeDoor) {
    // the town's priest lives in there (the villager out here stays hidden); the inside one wears the same face (pseed)
    const pf = S.folk.find((f) => f.role === 'priest');
    const d = S.templeDoor, priest = () => [...(g.villagers?.values?.() || [])].find((n) => n.place === S.id && n.role === 'priest') || (S.priestStub ||= { key: pf ? 'tf_' + pf.id : S.id + '_priest', role: 'priest', place: S.id, S, f: pf, talking: false, anim: { moving: false } });
    g.addInteract({ pos: { x: d.x, z: d.z }, r: 2.4, h: 3.4, kind: 'quiet', label: L('להיכנס למקדש (כישורים)', 'Enter the temple (skills)'), cond: () => !g.world.realm && !!g.interiors,
      onUse: () => g.interiors.enterTemple({ id: 'temple_' + S.id, name: S.p.name, x: d.x, z: d.z, face: d.ry, seed: 1 + hashStr(S.id) % 97, pseed: pf?.seed, tint: tintOf(S), priest: priest() }) });
  }
  // caves in the hills: each opens into a tunnel map of its own
  planCaves(ctx);
  // waystones live only in towns now (one on each square); the landmarks are reached on foot, by road or by boat
  planRelics(ctx);
  // the wild
  const nSites = planSites(ctx);
  // far scenes with smoke over them (vistas.js)
  planVistas(ctx);
  // hamlets along the roads, then farmland round everything (last, so the fields keep clear of all of the above)
  const tFarm0 = performance.now(), crowds = new CK.Crowds(g), hamlets = planHamlets(ctx, towns);
  g.poiHamlets = hamlets; // (where they stand: BETA ONLINE starts its new characters in one, online/play.js onlineSpawn)
  g.poiCrowds = crowds; // (the walking crowds: tests/start_fixes.mjs checks none of them wades)
  for (const H of hamlets) clusterFeatures(g, H.id, H.lots, 8);
  let nFields = 0;
  for (const S of [...towns, ...hamlets]) {
    const town = !!S.p, rIn = S.Rw ? S.p.r + 6 : town ? (S.vR ?? S.r * .85) : 19, rOut = rIn + (S.big === 3 ? 140 : S.big === 2 ? 105 : town ? 80 : 60);
    const F = { id: S.id, cx: S.cx, cz: S.cz, rIn, rOut, coast: !!S.p?.coast, R: PR.rng(hashStr(S.id) + 211), farms: S.big === 3 ? 4 : town ? 2 : 1, near: !S.Rw }; // a village's fields come up to its houses
    planFarmland(ctx, F); nFields += F.fields.length;
    for (const l of F.lots) l.cost ??= CK.KIT_COST[l.type] ?? COST[l.type] ?? .45;
    clusterFeatures(g, 'farm_' + S.id, F.lots, 8, 140);
    treeFeatures(g, 'crops_' + S.id, F.trees, 140);
    const herds = [...F.herds, ...(S.herd ? [S.herd] : [])];
    if (herds.length) { const f = { id: 'herds_' + S.id, x: S.cx, z: S.cz, r: rOut + 60, build: () => CK.buildHerds(g, herds) }; g.world.addFeature(f); FEATURES.push(f); }
    treeFeatures(g, 'green_' + S.id, S.trees, 150);
    crowds.add(S.id, S.cx, S.cz, S.Rw || S.r, S.crowd.paths, town ? S.plan.crowd : 4, S.crowd.idle);
    if (F.paths.length || F.idle.length) crowds.add('farm_' + S.id, S.cx, S.cz, rOut, F.paths, Math.min(8, F.paths.length * 2), F.idle);
  }
  const tFarm1 = performance.now();
  const folk = new Townsfolk(g, towns.concat(templeHouses(g)));
  const rivers = riverIndex();
  g.poiStats = { ms: Math.round(performance.now() - t0), towns: towns.length, features: FEATURES.length, sites: nSites, waystones: g.waystones.length, docks: g.docks.length, hamlets: hamlets.length, fields: nFields, msTowns: Math.round(tTowns), msFarm: Math.round(tFarm1 - tFarm0) };
  g.poiTowns = towns;
  // Roy 10.11 (markers that jump): where a town's folk stand when nobody has moved them (the same post the person is spawned on), loaded or not;
  // the quest marks use it instead of the town's middle while the person is not in the world (quests.js whereIs)
  g.npcHome = (place, role, i = 0) => {
    try { const S = towns.find((q) => q.id === place), f = S?.folk?.find((x) => x.role === role && x.i === i); const h = S && f && S.spots ? folk.homeSpot({ S, role, f }) : null; return h && h.x != null ? { x: h.x, z: h.z } : null; } catch { return null; }
  };
  // is (x, z) inside a settlement? A walled town: inside its wall line (S.rwAt, plus the gatehouse's depth); a village:
  // within its houses (S.vR). Returns the town (S.id, S.cx, S.cz, S.p.name...) or null; always null in a realm. V's
  // weapons stay slung in town (main.js g.townPeace); the spawner can use it to keep monsters out. pad widens it (m).
  g.townAt = (x, z, pad = 0) => {
    if (g.world?.realm) return null;
    for (const S of towns) { // (perf3 07.11: asked twice a step by every monster, overworld.js walkable; a town plainly too far is passed over without the square root. Same answer.)
      const dx = x - S.cx, dz = z - S.cz, lim = S.r + 30 + pad; if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
      const d = Math.hypot(dx, dz); if (d > lim) continue;
      if (d < (S.rwAt ? S.rwAt(x, z) + 2 : S.vR ?? S.r * .85) + pad) return S;
    }
    return null;
  };
  // Roy 04.11 (people standing in one another): where someone who is not a townsman may stand for good in a town (online: the
  // guild master, Chiron, the banker): SPACE clear of the kept spots (the trades, the smith, the stalls' keepers, the temple
  // keeper) and of those placed so before; reserveStand records the place (the townsfolk keep off it too: Townsfolk.others)
  g.standClear = (S, x, z, gap = SPACE) => !keptSpots(S).some((q) => Math.hypot(q.x - x, q.z - z) < gap) && !(S.reserved || []).some((q) => Math.hypot(q.x - x, q.z - z) < gap);
  g.reserveStand = (S, q, r = 2.2) => {
    (S.reserved ||= []).push({ x: q.x, z: q.z }); S.othersT = undefined;
    for (const u of S.crowd?.idle || []) { const dx = u.x - q.x, dz = u.z - q.z, d = Math.hypot(dx, dz); if (d < r) { const k = d > .01 ? r / d : 0; u.x = q.x + (k ? dx * k : r); u.z = q.z + (k ? dz * k : 0); } } // (the crowd's idlers there step back: citykit Crowds keeps these objects)
  };
  // the trades of a town for the maps (maps.js): where each keeps shop, what it sells
  const ORDER = ['weaponsmith', 'armourer', 'trader', 'priest', 'alchemist', 'crafter'];
  g.tradeSpots = (S) => S.tradeMarks ||= (S.folk || []).filter((f) => SHOP_ROLES.has(f.role)).sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role)).map((f) => {
    const q = tradeSpot(S, f.role);
    return q && { role: f.role, x: q.x, z: q.z, name: TRADE_NAME[f.role], text: TRADE_WHERE[q.row ? f.role + 'Row' : f.role === 'priest' && S.templeDoor ? 'temple' : (f.role === 'weaponsmith' || f.role === 'crafter') && !q.forge ? f.role + 'Square' : f.role] };
  }).filter(Boolean);
  // the first time V walks into a town, a note of who keeps shop there and where (never in the prologue or a cutscene)
  const tradeNote = (S) => {
    if (g.flags.tradesSeen?.[S.id] || g.cutscene || g.state !== 'play' || !g.story || g.story.ch === 'prologue' || g.ui?.modal) return;
    (g.flags.tradesSeen ||= {})[S.id] = 1;
    const W = { weaponsmith: tradeSpot(S, 'weaponsmith')?.forge ? L('מוכר הנשק ליד הנפחייה', 'the weaponsmith by the forge') : L('מוכר הנשק בכיכר', 'the weaponsmith on the square'), armourer: L('השריונאי בשוק', 'the armourer at the market'),
      trader: L('הסוחר הנודד בקצה השוק', 'the trader at the end of the market'), priest: S.templeDoor ? L('הכוהן בתוך המקדש', 'the priest inside the temple') : L('הכוהן ליד המקדשון', 'the priest by the shrine'), alchemist: L('האלכימאי בכיכר', 'the alchemist on the square'), crafter: L('האומנית', 'the artificer') };
    const has = (r) => S.folk.some((f) => f.role === r), inRow = (r) => !!tradeSpot(S, r)?.row;
    const list = ['weaponsmith', 'armourer', 'trader', 'priest', 'alchemist', 'crafter'].filter((r) => has(r) && !inRow(r)).map((r) => t(W[r]));
    // Roy (shops95): the shop row first, its booths named left to right as she faces them
    const R0 = ['weaponsmith', 'armourer', 'trader', 'alchemist', 'crafter'].filter((r) => has(r) && inRow(r)).sort((a, b) => tradeSpot(S, a).i - tradeSpot(S, b).i).map((r) => t(TRADE_NAME[r]));
    if (R0.length) list.unshift(t(L('שורת החנויות בכיכר', 'the shop row on the square')) + ': ' + R0.join(', '));
    g.ui?.toast?.(`<b>${t(S.p.name)}</b>: ${list.join(' · ')}`, 6500);
  };

  let acc = 0;
  return {
    towns, sites: ctx.sites, folk,
    update(dt) {
      if (!g.player || !g.world) return;
      chestTick(dt);
      folk.update(dt);
      crowds.update(dt);
      acc += dt; if (acc < .5) return; acc = 0;
      const p = g.player.pos;
      if (g.world.realm) { g.inTown = null; g.nearRiver = false; return; }
      let town = null;
      for (const S of towns) if (Math.hypot(p.x - S.cx, p.z - S.cz) < S.r) { town = S.id; break; }
      g.inTown = town;
      if (town) tradeNote(towns.find((S) => S.id === town));
      g.nearRiver = nearRiver(rivers, p.x, p.z);
      // a cave she passes goes on the world map, with a word the first time
      for (const c of g.caves || []) {
        if (g.flags['caveSeen_' + c.id] || Math.abs(c.x - p.x) > 55 || Math.abs(c.z - p.z) > 55 || Math.hypot(c.x - p.x, c.z - p.z) > 55) continue;
        g.flags['caveSeen_' + c.id] = 1;
        if (!g.cutscene && g.state === 'play' && g.story?.ch !== 'prologue') g.ui?.toast?.(t(L('מערה! היא מסומנת במפה.', 'A cave! It is on your map.')), 3000);
      }
    },
  };
}
