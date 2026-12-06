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
import { BY_CITY } from './cityprofile.js'; // the cities' tiers (the marble rows)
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
function planSettlement(ctx, p2) {
  let g6 = ctx.g, R10 = PR.rng(hashStr(p2.id) + 3), plan2 = planOf(p2), home = p2.kind === "home", big = plan2.big, walled = big >= 2, S18 = { p: p2, id: p2.id, big, home, walled, plan: plan2, style: STYLE_OF(p2), R: R10, lots: [], high: [], trees: [], crowd: { paths: [], idle: [] }, spots: { doors: [], plaza: [], seats: [], stalls: [], out: [] }, folk: [], npcs: [] }, plazaR = plan2.agora || (big === 3 ? 17 : big === 2 ? 13 : 10), cx = p2.x, cz = p2.z;
  if (ctx.claimed(cx, cz, plazaR + 3) || !groundOK(cx, cz, plazaR * 0.6, 6)) {
    let best = null;
    for (let d2 = plazaR + 6; d2 < p2.r * 1.3 && !best; d2 += 5) for (let i2 = 0; i2 < 18; i2++) {
      let a3 = i2 / 18 * TAU + d2 * 0.1, x2 = p2.x + Math.cos(a3) * d2, z2 = p2.z + Math.sin(a3) * d2;
      if (!ctx.claimed(x2, z2, plazaR + 3) && groundOK(x2, z2, plazaR * 0.6, 5)) {
        best = [x2, z2];
        break;
      }
    }
    best && ([cx, cz] = best);
  }
  if (S18.cx = cx, S18.cz = cz, S18.plazaR = plazaR, S18.r = p2.r, walled) {
    let ag = roadAxis(cx, cz) ?? (plan2.ph || 0), cu2 = Math.cos(ag), su2 = Math.sin(ag);
    S18.ago = { a: ag, hu: Math.round(plazaR * (big === 3 ? 1.3 : 1.15)), hv: Math.round(plazaR * (big === 3 ? 0.85 : 0.75)), at: (u2, v5) => [cx + cu2 * u2 - su2 * v5, cz + su2 * u2 + cu2 * v5], loc: (x2_2, z2_2) => [(x2_2 - cx) * cu2 + (z2_2 - cz) * su2, -(x2_2 - cx) * su2 + (z2_2 - cz) * cu2] };
  }
  let sqR = S18.ago ? Math.hypot(S18.ago.hu, S18.ago.hv) : plazaR;
  T.addFlat(cx, cz, sqR, 10, Math.max(1.4, T.heightAt(cx, cz))), g6.world.chunks.reserve(cx, cz, sqR + 2), g6.world.addSurface(cx, cz, sqR, "stone"), ctx.addLot({ x: cx, z: cz, rad: 2.2, type: "plaza-centre" });
  let P18 = { noPad: true, noGround: true, road: 2.6, gap: 1 }, lampKind = big === 3 ? 1 : 0, wsLot = regWaystone(ctx, p2.id, p2.id, 0, 0, p2.name, home), wsPos = (fits(ctx, cx, cz + plazaR * 0.55, 3.6, P18) ? [cx, cz + plazaR * 0.55] : null) || spotNear(ctx, cx, cz + plazaR * 0.55, 3.6, { ...P18, d0: 1, d1: plazaR + 10 }) || [cx + 5, cz + 4];
  Object.assign(wsLot, { x: wsPos[0], z: wsPos[1], ry: faceTo(wsPos[0], wsPos[1], cx, cz), noPad: true });
  let ws2 = WS.get(p2.id);
  ws2.x = wsLot.x, ws2.z = wsLot.z, ws2.interact.pos.x = ws2.x, ws2.interact.pos.z = ws2.z, addLot(ctx, S18, wsLot);
  let nStall = plan2.stalls, stalls = [];
  if (S18.ago) {
    let A9 = S18.ago, rv = Math.max(6.2, A9.hv * 0.45), fu2 = A9.hu * 0.62, RM2 = PR.rng(hashStr(p2.id) + 41), PS = { ...P18, road: 2, gap: 0.4 };
    for (let [u2_2, v5_2] of [[fu2, 0], [fu2, rv], [fu2, -rv], [-fu2, rv], [-fu2, -rv]]) {
      let [fx4, fz] = A9.at(u2_2, v5_2);
      if (fits(ctx, fx4, fz, 2.8, PS)) {
        S18.fountain = addLot(ctx, S18, { type: "fountain", args: [1 + hashStr(p2.id) % 3], x: fx4, z: fz, ry: A9.a + HP, rad: 2.8, noPad: true });
        break;
      }
    }
    let us2 = [];
    for (let u2_3 = 3.2; u2_3 <= A9.hu - 3.2; u2_3 += 6.4) us2.push(u2_3, -u2_3);
    for (let u2_4 of us2) for (let sv of [1, -1]) {
      if (stalls.length >= nStall) continue;
      let [x2_3, z2_3] = A9.at(u2_4, sv * rv), [ax, az] = A9.at(u2_4, 0);
      if (!fits(ctx, x2_3, z2_3, 3, PS)) continue;
      let kind2 = Math.floor(R10() * 4);
      kind2 === 2 && !p2.coast && (kind2 = 1), home && (kind2 = 2), stalls.push(addLot(ctx, S18, { type: "marketStall", args: [kind2], x: x2_3, z: z2_3, ry: faceTo(x2_3, z2_3, ax, az), rad: 3, noPad: true }));
    }
    let nAw2 = big === 3 ? 12 : 6, av = Math.max(rv + 4.6, A9.hv - 3.2);
    if (av < A9.hv - 1) for (let u2_5 = -A9.hu + 3, n3 = 0; u2_5 <= A9.hu - 3 && n3 < nAw2; u2_5 += 4.8) for (let sv_2 of [1, -1]) {
      let [x2_4, z2_4] = A9.at(u2_5 + (sv_2 > 0 ? 0 : 2.4), sv_2 * av), [ax_2, az_2] = A9.at(u2_5, 0);
      n3 < nAw2 && fits(ctx, x2_4, z2_4, 1.9, { ...PS, gap: 0.8 }) && (addLot(ctx, S18, { type: "awning", args: [Math.floor(RM2() * 12)], x: x2_4, z: z2_4, ry: faceTo(x2_4, z2_4, ax_2, az_2), rad: 1.9, noPad: true }), n3++);
    }
  }
  if (S18.ago) {
    let A9_2 = S18.ago, want2 = Math.max(1, plan2.stoa || 0), tint = tintOf(S18);
    for (let [u2_6, v5_3, half, ln3] of [[0, 1, A9_2.hv, A9_2.hu], [0, -1, A9_2.hv, A9_2.hu], [1, 0, A9_2.hu, A9_2.hv], [-1, 0, A9_2.hu, A9_2.hv]]) {
      if (S18.stoas >= want2) break;
      for (let len2 = Math.min(46, Math.floor((ln3 * 2 - 4) / 4) * 4); len2 >= 12; len2 -= 4) {
        let [x2_5, z2_5] = A9_2.at(u2_6 * (half + 1.2 + 4.8), v5_3 * (half + 1.2 + 4.8)), ry = faceTo(x2_5, z2_5, cx, cz);
        if (rectFits(ctx, x2_5, z2_5, ry, len2 / 2 + 0.8, 4.8, { road: 2.5, maxStep: 4.5, pave: false })) {
          stoaFloor(addLot(ctx, S18, { type: "stoa", args: [len2, 1 + (S18.stoas || 0), tint], x: x2_5, z: z2_5, ry, rad: 4.6, pad: len2 / 2, fall: 4 })), blockRect(ctx, x2_5, z2_5, ry, len2 / 2 + 0.8, 4.8), S18.stoas = (S18.stoas || 0) + 1;
          break;
        }
      }
    }
  }
  let well = put(ctx, S18, "well", [], 1.7, 2.5, plazaR - 3, P18), board = put(ctx, S18, "questBoard", [1 + Math.floor(R10() * 3)], 1.5, 4, plazaR - 1, P18), benches = [];
  for (let i2_2 = 0; i2_2 < big + 1; i2_2++) {
    let b3 = put(ctx, S18, "bench", [1 + i2_2], 1.1, plazaR - 3.5, plazaR + 0.5, P18);
    b3 && benches.push(b3);
  }
  for (let i2_3 = S18.ago ? nStall : 0; i2_3 < nStall; i2_3++) {
    let kind2_2 = Math.floor(R10() * 4);
    kind2_2 === 2 && !p2.coast && (kind2_2 = 1), (home || big === 1 && p2.coast && i2_3 === 0) && (kind2_2 = 2);
    let s2 = put(ctx, S18, "marketStall", [kind2_2], 3, plazaR - 3, plazaR + 4, P18);
    s2 && stalls.push(s2);
  }
  for (let k3 = 0; k3 < 6 && stalls.length < Math.min(3, nStall); k3++) {
    let s2_2 = put(ctx, S18, "marketStall", [k3 % 2 ? 0 : 3], 3, plazaR - 5, plazaR + 10, { ...P18, gap: 0.6, tries: 80 });
    s2_2 && stalls.push(s2_2);
  }
  for (let i2_4 = 0; i2_4 < big; i2_4++) put(ctx, S18, "cart", [Math.floor(R10() * 2)], 2.6, plazaR - 1, plazaR + 7, { ...P18, jit: 2 });
  let nAw = S18.ago ? 4 : big === 3 ? 12 : big === 2 ? 6 : 1, RM = PR.rng(hashStr(p2.id) + 41);
  for (let i2_5 = 0; i2_5 < (S18.ago ? 0 : nAw); i2_5++) put(ctx, S18, "awning", [Math.floor(RM() * 12)], 1.9, 5, plazaR - 2.2, { ...P18, R: RM, gap: 1.3, jit: 0.5 });
  for (let i2_6 = 0; i2_6 < Math.ceil(nAw / 2); i2_6++) put(ctx, S18, "goods", [Math.floor(RM() * 2)], 1.7, plazaR - 4, plazaR + 2, { ...P18, R: RM, gap: 1.1 });
  for (let i2_7 = 0; i2_7 < big + 2; i2_7++) put(ctx, S18, "lampPost", [lampKind], 0.8, plazaR - 1.5, plazaR + 0.8, { ...P18, gap: 2.5, lot: { lampR: 16 } });
  let shrine = walled ? null : put(ctx, S18, "shrine", [1 + Math.floor(R10() * 3)], 2, plazaR + 1, plazaR + 12, { road: 3, step: 2 }), temple = walled ? put(ctx, S18, "townTemple", [1 + hashStr(p2.id) % 3, tintOf(S18)], 9.5, plazaR + 11, plazaR + 24, { road: 4, step: 2.4, tries: 60, square: true }) : null;
  temple && (S18.temple = temple, T.addPave({ x: temple.x + Math.sin(temple.ry) * 10, z: temple.z + Math.cos(temple.ry) * 10, r: 4.5 }));
  let forge = big >= 2 || p2.id === "hephaistia" || p2.id === "dion" ? put(ctx, S18, "forge", [], 2.6, plazaR + 2, plazaR + 14, { road: 3, step: 2, square: true }) : null, fire2 = big === 1 ? put(ctx, S18, "campfire", [], 2, plazaR + 2, plazaR + 9, { road: 3, step: 2 }) : null, nHouse = walled ? 0 : 14;
  if (walled && planCity(ctx, S18), !walled) {
    T.addTownGround({ x: cx, z: cz, R: plazaR + 9, soft: 5 });
    let hs2 = [];
    for (let i2_8 = 0; i2_8 < nHouse; i2_8++) hs2.push(houseFor(S18, R10));
    let small = hs2.filter((h3) => h3.type !== "farmhouse"), farms = hs2.filter((h3_2) => h3_2.type === "farmhouse").slice(0, 3), door3 = (lot, h3_3) => {
      let [fx4_2, fz_2] = turn(0, h3_3.rad * 0.72 + 0.8, lot.ry);
      S18.spots.doors.push({ x: lot.x + fx4_2, z: lot.z + fz_2, ry: lot.ry + Math.PI });
    }, a0 = R10() * TAU, rEdge = plazaR + 8;
    for (let ring14 = 0, rr3 = plazaR + 5; ring14 < 3 && small.length; ring14++, rr3 += 7.6) for (let t6 = ring14 * 3.5 / rr3; small.length; ) {
      let h3_4 = small[0], pr3 = h3_4.type === "hut" ? 2.9 : 3.5, tt2 = t6 + pr3 / rr3;
      if (tt2 + pr3 / rr3 > TAU) break;
      let a3_2 = a0 + tt2, x2_6 = cx + Math.cos(a3_2) * rr3, z2_6 = cz + Math.sin(a3_2) * rr3;
      if (!fits(ctx, x2_6, z2_6, pr3, { gap: 0.25, road: 2, step: 2.6 })) {
        t6 += 1.2 / rr3;
        continue;
      }
      door3(addLot(ctx, S18, { type: h3_4.type, args: h3_4.args, x: x2_6, z: z2_6, ry: faceTo(x2_6, z2_6, cx, cz) + (R10() - 0.5) * 0.12, rad: pr3 }), h3_4), small.shift(), t6 = tt2 + (pr3 + 0.3) / rr3, rEdge = Math.max(rEdge, rr3 + pr3);
    }
    for (let h3_5 of farms) {
      let lot_2 = put(ctx, S18, h3_5.type, h3_5.args, h3_5.rad, rEdge + h3_5.rad, rEdge + h3_5.rad + 9, { tries: 40, step: 2.6 });
      lot_2 && door3(lot_2, h3_5);
    }
    S18.vR = rEdge + 3;
  }
  if (!walled) for (let i2_9 = 0, RV = PR.rng(hashStr(p2.id) + 59); i2_9 < 12 && S18.spots.doors.length < 5; i2_9++) {
    let h3_6 = S18.style !== "cyc" ? { type: "hut", args: [1 + Math.floor(RV() * 3)], rad: 4.3 } : PR.CITY_STYLE === 1 ? { type: "cycladicHouse", args: [Math.floor(RV() * 2), 1 + Math.floor(RV() * 3)], rad: 4 } : { type: "townhouse", args: [[0, 2][Math.floor(RV() * 2)], 1 + Math.floor(RV() * 9), tintOf(S18)], rad: 4 }, lot_3 = put(ctx, S18, h3_6.type, h3_6.args, h3_6.rad, plazaR + 2 + h3_6.rad, plazaR + 26, { tries: 40, step: 3.4, R: RV, gap: 0.6 });
    if (lot_3) {
      let [fx4_3, fz_3] = turn(0, h3_6.rad * 0.72 + 0.8, lot_3.ry);
      S18.spots.doors.push({ x: lot_3.x + fx4_3, z: lot_3.z + fz_3, ry: lot_3.ry + Math.PI });
    }
  }
  let nMill = p2.id === "mykonos" ? 3 : big <= 2 && R10() < 0.5 ? 1 : 0;
  for (let i2_10 = 0; i2_10 < nMill; i2_10++) {
    let best_2 = null, bh2 = -1e9;
    for (let k3_2 = 0; k3_2 < 10; k3_2++) {
      let a3_3 = R10() * TAU, d2_2 = Math.max(S18.Rw ? S18.Rw + 14 : 0, p2.r * (0.7 + R10() * 0.4)), x2_7 = S18.cx + Math.cos(a3_3) * d2_2, z2_7 = S18.cz + Math.sin(a3_3) * d2_2;
      if (!fits(ctx, x2_7, z2_7, 4.6, { step: 3 })) continue;
      let hh2 = T.heightAt(x2_7, z2_7);
      hh2 > bh2 && (bh2 = hh2, best_2 = [x2_7, z2_7]);
    }
    best_2 && addLot(ctx, S18, { type: "windmill", args: [], x: best_2[0], z: best_2[1], ry: faceTo(best_2[0], best_2[1], S18.cx, S18.cz), rad: 4.6 });
  }
  if (S18.style !== "cyc") {
    let nPen = p2.id === "larisa" ? 3 : big === 3 ? 1 : 2;
    for (let i2_11 = 0; i2_11 < nPen; i2_11++) {
      let c4 = put(ctx, S18, "pen", null, 3.3, S18.Rw ? S18.Rw + 10 : p2.r * 0.55, S18.Rw ? S18.Rw + 40 : p2.r * 1.05, { lot: { noBuild: true } });
      if (c4) {
        for (let [lx2, lz2, a3_4] of [[0, -2.1, 0], [-2.1, 0, HP], [2.1, 0, HP]]) {
          let [dx, dz] = turn(lx2, lz2, c4.ry);
          S18.lots.push({ type: "fence", args: [4.2, 1 + i2_11], x: c4.x + dx, z: c4.z + dz, ry: c4.ry + a3_4, rad: 2.1, cost: 0.3 });
        }
        S18.spots.out.push({ x: c4.x, z: c4.z, ry: c4.ry });
      }
    }
    let nStable = p2.id === "larisa" ? 3 : big >= 2 && R10() < 0.6 ? 1 : 0;
    for (let i2_12 = 0; i2_12 < nStable; i2_12++) put(ctx, S18, "stable", [], 5.8, S18.Rw ? S18.Rw + 12 : p2.r * 0.5, S18.Rw ? S18.Rw + 40 : p2.r * 1, { step: 2.6 });
  }
  let nTower = walled ? 0 : big === 3 ? 2 : big === 2 && R10() < 0.6 ? 1 : 0;
  for (let i2_13 = 0; i2_13 < nTower; i2_13++) put(ctx, S18, "watchtower", [], 3.4, p2.r * 0.85, p2.r * 1.1, { step: 3 });
  if (big === 1 && !home && R10() < 0.3) {
    let c4_2 = put(ctx, S18, "tent", [1 + Math.floor(R10() * 3)], 3.3, p2.r * 0.7, p2.r * 1.1, {});
    c4_2 && put(ctx, S18, "tent", [2], 3.3, 4, 9, { cx: c4_2.x, cz: c4_2.z, away: true });
  }
  planRoadside(ctx, S18), p2.dock && planDock(ctx, S18), p2.dock && plan2.harbour && planHarbour(ctx, S18), planShopRow(ctx, S18, wsLot, stalls, benches);
  let sp = S18.spots, at12 = (lot_4, lx2_2, lz2_2, dry5 = 0) => {
    let [dx_2, dz_2] = turn(lx2_2, lz2_2, lot_4.ry);
    return { x: lot_4.x + dx_2, z: lot_4.z + dz_2, ry: lot_4.ry + dry5 };
  };
  well && (sp.well = at12(well, 0, 2, Math.PI)), board && (sp.board = at12(board, 0, 1.4, Math.PI));
  for (let b3_2 of benches) for (let sx of [-0.38, 0.38]) sp.seats.push({ ...at12(b3_2, sx, -0.02), sit: true });
  for (let s2_3 of stalls) sp.stalls.push({ back: at12(s2_3, 0, 0.35), front: at12(s2_3, (R10() - 0.5) * 1.4, 2.7, Math.PI) });
  if (shrine && (sp.shrine = at12(shrine, 0, 1.7, Math.PI)), temple && (sp.shrine = at12(temple, 4.4, 9.8, 0), S18.templeDoor = at12(temple, 0, 8.4, 0), S18.templeKeeper = keeperSpot(ctx, temple, at12)), forge && (sp.forge = at12(forge, 0.75, 0.95, Math.PI)), fire2) for (let a3_5 of [0, 2.1, 4.2]) sp.out.push({ x: fire2.x + Math.sin(a3_5) * 2.2, z: fire2.z + Math.cos(a3_5) * 2.2, ry: a3_5 + Math.PI });
  for (let k3_3 = 0; k3_3 < 40 && sp.plaza.length < 8; k3_3++) {
    let a3_6 = R10() * TAU, d2_3 = 2.5 + R10() * (plazaR - 3.5), [x2_8, z2_8] = S18.ago ? S18.ago.at((R10() - 0.5) * 2 * (S18.ago.hu - 2), (R10() - 0.5) * 2 * (S18.ago.hv - 2)) : [cx + Math.cos(a3_6) * d2_3, cz + Math.sin(a3_6) * d2_3];
    !ctx.hitsLot(x2_8, z2_8, 0.4, 0.6) && !ctx.claimed(x2_8, z2_8, 1) && sp.plaza.push({ x: x2_8, z: z2_8, ry: R10() * TAU });
  }
  for (let k3_4 = 0; k3_4 < 10 && sp.out.length < 7; k3_4++) {
    let a3_7 = R10() * TAU, d2_4 = plazaR + 8 + R10() * (p2.r - plazaR - 6), x2_9 = cx + Math.cos(a3_7) * d2_4, z2_9 = cz + Math.sin(a3_7) * d2_4;
    !ctx.hitsLot(x2_9, z2_9, 0.5, 0.8) && !ctx.claimed(x2_9, z2_9, 1) && dryAt(x2_9, z2_9) != null && T.roadAt(x2_9, z2_9) > 2 && sp.out.push({ x: x2_9, z: z2_9, ry: R10() * TAU });
  }
  return planFolk(S18), planTownGreen(ctx, S18), planCrowd(ctx, S18), walled && planExits(ctx, S18), S18;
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
// the great walled cities set their shops in a marble row (citykit BOOTH_TIER); the row also clears the street furniture it lands on
const marbleRow = (S) => !!S.walled && (BY_CITY[S.id]?.tier || 0) >= CK.BOOTH_TIER;
const STREET_FURN = new Set(['bench', 'lampPost', 'banner', 'planter']);
const ROW_CLEARS = new Set(['marketStall', 'awning', 'goods', 'cart', ...STREET_FURN]);
const ROW_MOVES = new Set(['marketStall', 'awning', 'goods', 'cart']);
const ROW_DEPTHS = [9.5, 8.5, 7.5];
function planShopRow(ctx, S18, ws2, stalls, n_s) {
  let all2 = rowRoles(S18), B11 = CK.BOOTH, gap2 = 0.25;
  if (!all2.length) return;
  let [n_l, n_c, n_h] = B11.foot, i2 = (n_h + n_c) / 2 + 0.1, n_d = (n_h - n_c) / 2, hits3 = (x2, z2, i2_2) => {
    let out2 = Math.cos(i2_2), x2_2 = Math.sin(i2_2), z2_2 = [];
    for (let [a3_2, a3_3] of [[-n_l, -n_c], [0, -n_c], [n_l, -n_c], [n_l, n_d], [n_l, n_h], [0, n_h], [-n_l, n_h], [-n_l, n_d]]) z2_2.push([x2 + a3_2 * out2 + a3_3 * x2_2, z2 - a3_2 * x2_2 + a3_3 * out2]);
    return z2_2;
  }, S18_2 = new Set(S18.lots), wv = 3, n_g = /* @__PURE__ */ new Map(), hits3_2 = (n_Z, n_J) => (n_Z + 32768) * 65536 + n_J + 32768, j2 = (S18.ago ? Math.hypot(S18.ago.hu, S18.ago.hv) : S18.plazaR) + 12;
  for (let a3_4 = Math.floor((S18.cx - j2) / 64) - 1; a3_4 <= Math.floor((S18.cx + j2) / 64) + 1; a3_4++) for (let b3 = Math.floor((S18.cz - j2) / 64) - 1; b3 <= Math.floor((S18.cz + j2) / 64) + 1; b3++) for (let l2_2 of ctx.grid.get(a3_4 * 4096 + b3) || []) {
    let b3_2 = l2_2.rad + i2 + gap2;
    if (!(Math.hypot(l2_2.x - S18.cx, l2_2.z - S18.cz) > j2 + b3_2)) for (let n_re = Math.floor((l2_2.x - b3_2) / wv); n_re <= Math.floor((l2_2.x + b3_2) / wv); n_re++) for (let n_we = Math.floor((l2_2.z - b3_2) / wv); n_we <= Math.floor((l2_2.z + b3_2) / wv); n_we++) {
      let n_me = hits3_2(n_re, n_we), n_Ee = n_g.get(n_me);
      n_Ee || n_g.set(n_me, n_Ee = []), n_Ee.push(l2_2);
    }
  }
  let n_w = (n_Z_2, n_J_2) => n_g.get(hits3_2(Math.floor(n_Z_2 / wv), Math.floor(n_J_2 / wv))) || [], n_x = (n_Z_3, n_J_3, n_oe) => {
    let out2_2 = [], n_re_2 = Math.cos(n_oe), n_we_2 = Math.sin(n_oe);
    for (let n_me_2 of [-1, 1]) {
      let x2_3 = n_Z_3 + n_me_2 * (n_l - i2 + 0.1) * n_re_2 + n_d * n_we_2, z2_3 = n_J_3 - n_me_2 * (n_l - i2 + 0.1) * n_we_2 + n_d * n_re_2;
      for (let l2_3 of n_g.get(hits3_2(Math.floor(x2_3 / wv), Math.floor(z2_3 / wv))) || []) if (!(Math.hypot(l2_3.x - x2_3, l2_3.z - z2_3) >= l2_3.rad + i2 + gap2)) {
        if (!ROW_CLEARS.has(l2_3.type) || !S18_2.has(l2_3)) return null;
        out2_2.push(l2_3);
      }
    }
    return out2_2;
  }, free3 = /* @__PURE__ */ new Map(), cands = (x2_4, z2_4) => {
    let n_oe_2 = (Math.round(x2_4 * 2) + 32768) * 65536 + Math.round(z2_4 * 2) + 32768, moved = free3.get(n_oe_2);
    return moved === void 0 && free3.set(n_oe_2, moved = dryAt(x2_4, z2_4)), moved;
  }, B11_2 = (S18.ago ? Math.hypot(S18.ago.hu, S18.ago.hv) : S18.plazaR) + 16, inWorld = ([n_Z_4, B11_3, roadAt, n_ce]) => {
    let n_re_3 = roadAt - n_Z_4, n_we_3 = n_ce - B11_3, n_me_3 = n_re_3 * n_re_3 + n_we_3 * n_we_3 || 1, x2_5 = Math.max(0, Math.min(1, ((S18.cx - n_Z_4) * n_re_3 + (S18.cz - B11_3) * n_we_3) / n_me_3));
    return Math.hypot(S18.cx - n_Z_4 - n_re_3 * x2_5, S18.cz - B11_3 - n_we_3 * x2_5) < B11_2;
  }, l2 = /* @__PURE__ */ new Map();
  for (let n_Z_5 of S18.streets || []) for (let x2_6 of n_Z_5.segs) {
    if (!inWorld(x2_6)) continue;
    let [n_oe_3, z2_5, dryAt_2, n_we_4] = x2_6, z2_6 = n_Z_5.w / 2 + 0.3, n_Ee_2 = [n_oe_3, z2_5, dryAt_2, n_we_4, z2_6];
    for (let x2_7 = Math.floor((Math.min(n_oe_3, dryAt_2) - z2_6) / wv); x2_7 <= Math.floor((Math.max(n_oe_3, dryAt_2) + z2_6) / wv); x2_7++) for (let z2_7 = Math.floor((Math.min(z2_5, n_we_4) - z2_6) / wv); z2_7 <= Math.floor((Math.max(z2_5, n_we_4) + z2_6) / wv); z2_7++) {
      let h3 = hits3_2(x2_7, z2_7), h3_2 = l2.get(h3);
      h3_2 || l2.set(h3, h3_2 = []), h3_2.push(n_Ee_2);
    }
  }
  let A9 = (S18_3) => S18_3.some(([A9_2, su2]) => (l2.get(hits3_2(Math.floor(A9_2 / wv), Math.floor(su2 / wv))) || []).some(([ws2_2, v5, wv_2, s0, du2]) => {
    let s0_2 = wv_2 - ws2_2, s0_3 = s0 - v5, n_je = s0_2 * s0_2 + s0_3 * s0_3 || 1, rv = Math.max(0, Math.min(1, ((A9_2 - ws2_2) * s0_2 + (su2 - v5) * s0_3) / n_je));
    return Math.hypot(A9_2 - ws2_2 - s0_2 * rv, su2 - v5 - s0_3 * rv) < du2;
  })), n__ = (ox, oz) => {
    let { x: A9_3, z: sv, ry: v5_2 } = ox;
    if (!T.inWorld(A9_3, sv) || ctx.claimed(A9_3, sv, B11.rad + 1.5)) return false;
    let n_we_5 = n_x(A9_3, sv, v5_2);
    if (!n_we_5) return false;
    let n_me_4 = hits3(A9_3, sv, v5_2);
    if (A9(n_me_4) || n_me_4.some(([n_tt, n_it]) => T.roadAt(n_tt, n_it) < 2.6) || [0, 2, 4, 6].some((n_tt_2) => cands(n_me_4[n_tt_2][0], n_me_4[n_tt_2][1]) == null)) return false;
    let n_Ee_3 = Math.sin(v5_2), sv_2 = Math.cos(v5_2), fx4_2 = A9_3 + n_Ee_3 * (n_h + 0.9), n_je_2 = sv + sv_2 * (n_h + 0.9), n_Ie = [];
    for (let n_tt_3 of n_w(fx4_2, n_je_2)) if (Math.hypot(n_tt_3.x - fx4_2, n_tt_3.z - n_je_2) < n_tt_3.rad + 0.9) {
      if (!ROW_CLEARS.has(n_tt_3.type) || !S18_2.has(n_tt_3)) return false;
      n_Ie.push(n_tt_3);
    }
    for (let su2_2 = 1.5; su2_2 <= 6; su2_2 += 1.5) {
      let ox_3 = fx4_2 + n_Ee_3 * su2_2, fz_2 = n_je_2 + sv_2 * su2_2;
      if (cands(ox_3, fz_2) == null) return false;
      if (su2_2 <= 1.5) {
        for (let fx4_3 of n_w(ox_3, fz_2)) if (!ROW_CLEARS.has(fx4_3.type) && fx4_3.type !== "plaza-centre" && Math.hypot(fx4_3.x - ox_3, fx4_3.z - fz_2) < fx4_3.rad + 0.4) return false;
      }
    }
    for (let n_tt_4 of [...n_we_5, ...n_Ie]) oz.add(n_tt_4);
    let ox_2 = A9_3 + n_Ee_3 * 4.6, fz = sv + sv_2 * 4.6, n_Be = Math.floor(ox_2 / 64), n_Xe = Math.floor(fz / 64);
    for (let n_tt_5 = -1; n_tt_5 <= 1; n_tt_5++) for (let n_it_2 = -1; n_it_2 <= 1; n_it_2++) for (let oz_2 of ctx.grid.get((n_Be + n_tt_5) * 4096 + n_Xe + n_it_2) || []) ROW_MOVES.has(oz_2.type) && Math.hypot(oz_2.x - ox_2, oz_2.z - fz) < oz_2.rad + 2.6 && S18_2.has(oz_2) && oz.add(oz_2);
    return true;
  }, n_S = [];
  if (S18.ago) {
    let o2 = S18.ago, n_J_4 = Math.max(6.2, o2.hv * 0.45);
    for (let [fx4_4, fz_3] of [[o2.hu - 3, o2.hv - 3], [o2.hu - 1.5, o2.hv - 1.5], [o2.hu * 0.75, n_J_4 + 0.8], [o2.hu + 1, o2.hv + 1]]) n_S.push((ws2_3) => {
      let fx4_5 = fx4_4 * Math.cos(ws2_3), fz_4 = fz_3 * Math.sin(ws2_3), [n_Ee_4, n_Te] = o2.at(fx4_5, fz_4), [n_He, L66] = o2.at(Math.cos(ws2_3) / fx4_4, Math.sin(ws2_3) / fz_3), n_Ie_2 = Math.hypot(n_He - S18.cx, L66 - S18.cz) || 1, L66_2 = Math.hypot(fx4_5, fz_4) || 1, fx4_6 = -(n_He - S18.cx) / n_Ie_2 - (n_Ee_4 - S18.cx) / L66_2, fz_5 = -(L66 - S18.cz) / n_Ie_2 - (n_Te - S18.cz) / L66_2;
      return { x: n_Ee_4, z: n_Te, ry: Math.atan2(fx4_6, fz_5) };
    });
  }
  let a3 = S18.ago ? Math.hypot(S18.ago.hu, S18.ago.hv) : S18.plazaR, fx4 = S18.ago ? [] : [S18.plazaR - 2.5, S18.plazaR - 1, S18.plazaR - 4, S18.plazaR + 1];
  for (let c4 = Math.max(6, a3 * 0.45); c4 <= a3 + 5; c4 += 2) fx4.some((c4_2) => Math.abs(c4_2 - c4) < 1) || fx4.push(c4);
  for (let s2 of fx4) s2 > 4 && n_S.push((s2_2) => {
    let c4_3 = S18.cx + Math.cos(s2_2) * s2, gz_3 = S18.cz + Math.sin(s2_2) * s2;
    return { x: c4_3, z: gz_3, ry: Math.atan2(S18.cx - c4_3, S18.cz - gz_3) };
  });
  let gz = Math.atan2(S18.cz - ws2.z, S18.cx - ws2.x), gz_2 = (o2_2, o2_3) => Math.abs(((o2_2 - o2_3) % TAU + TAU * 1.5) % TAU - Math.PI), m2 = 180, tries = 2.45, n_P = (n_Z_6) => Math.atan2(n_Z_6.z - S18.cz, n_Z_6.x - S18.cx), roles = (all2_2) => ((n_P(all2_2[all2_2.length - 1]) - n_P(all2_2[0])) % TAU + TAU) % TAU, pick7 = null, roles_2 = all2, keepSt = Math.min(stalls.length, S18.big === 3 ? 2 : 1), tries_2 = [], rs2 = (n_Z_7) => tries_2[n_Z_7] ||= Array.from({ length: m2 }, (n_J_5, n_oe_4) => {
    let n_ce_2 = n_S[n_Z_7](n_oe_4 / m2 * TAU), n_re_4 = /* @__PURE__ */ new Set();
    return n__(n_ce_2, n_re_4) ? { ...n_ce_2, moved: n_re_4 } : null;
  }), free3_2 = (n_Z_8, n_J_6) => !n_Z_8.some((n_oe_5, n_ce_3) => n_Z_8.some((n_re_5, n_we_6) => n_we_6 < n_ce_3 && Math.hypot(n_oe_5.x - n_re_5.x, n_oe_5.z - n_re_5.z) < n_J_6 - 0.01)) && stalls.filter((n_oe_6) => !n_Z_8.some((n_ce_4) => n_ce_4.moved.has(n_oe_6))).length >= keepSt, q6 = all2.includes("crafter") ? [all2, all2.filter((r7) => r7 !== "crafter")] : [all2], rs2_2 = [[tries, 19.5], [3.6, 19.5]].flatMap((list) => q6.slice(0, 1).map((wide) => [...list, wide])).concat(q6.slice(1).flatMap((list_2) => [[tries, 19.5, list_2], [3.6, 19.5, list_2]]), q6.map((pick7_2) => [5.5, 60, pick7_2]));
  for (let [n_Z_9, n_J_7, rs2_3] of rs2_2) {
    if (pick7) break;
    let q6_2 = null, roles_3 = rs2_3.length;
    for (let pts = 0; pts < n_S.length && !(q6_2 && q6_2.score < 0.3); pts++) ROW_DEPTHS.forEach((z2_8, n3) => {
      let j2_2 = rs2(pts), moved_2 = n_J_7 > 20 ? n_J_7 : Math.min(z2_8 * 2.2, n_J_7);
      for (let j2_3 = 0; j2_3 < m2; j2_3++) {
        if (!j2_2[j2_3]) continue;
        let q6_3 = [j2_2[j2_3]], z2_9 = j2_3;
        for (let j2_4 = j2_3 + 1; j2_4 < j2_3 + m2 && q6_3.length < roles_3; j2_4++) {
          let o2_4 = j2_2[j2_4 % m2], x2_8 = q6_3[q6_3.length - 1];
          if (!o2_4) continue;
          let n__e = Math.hypot(o2_4.x - x2_8.x, o2_4.z - x2_8.z);
          if (n__e > moved_2) break;
          n__e < z2_8 || (q6_3.push(o2_4), z2_9 = j2_4);
        }
        if (q6_3.length < roles_3 || (z2_9 - j2_3) / m2 * TAU > n_Z_9 + 0.8 || roles(q6_3) > n_Z_9 || !free3_2(q6_3, z2_8)) continue;
        let l2_4 = q6_3.reduce((pts_2, moved_3) => pts_2 + moved_3.x, 0) / q6_3.length, l2_5 = q6_3.reduce((x2_9, z2_10) => x2_9 + z2_10.z, 0) / q6_3.length, left2 = gz_2(Math.atan2(l2_5 - S18.cz, l2_4 - S18.cx), gz) + pts * 0.04 + n3 * 0.2;
        (!q6_2 || left2 < q6_2.score - 1e-9) && (q6_2 = { score: left2, pts: q6_3 });
      }
    });
    q6_2 && (pick7 = q6_2, roles_2 = rs2_3);
  }
  if (pick7 && (pick7.moved = new Set(pick7.pts.flatMap((n_Z_10) => [...n_Z_10.moved]))), !pick7) return;
  for (let l2_6 of pick7.moved) {
    S18.lots.splice(S18.lots.indexOf(l2_6), 1);
    let k3 = ctx.cell(l2_6.x, l2_6.z), a3_5 = ctx.grid.get(k3);
    a3_5?.splice(a3_5.indexOf(l2_6), 1);
    let si3 = stalls.indexOf(l2_6);
    si3 >= 0 && stalls.splice(si3, 1);
  }
  let ry = marbleRow(S18) ? 1 : 0;
  S18.shopRow = {}, roles_2.forEach((role2, i2_3) => {
    let { x: x2_10, z: z2_11, ry: ry_2 } = pick7.pts[i2_3], lot = addLot(ctx, S18, { type: "shopBooth", args: [role2, ry], x: x2_10, z: z2_11, ry: ry_2, rad: B11.rad, noPad: true }), [dx, dz] = turn(B11.keeper[0], B11.keeper[1], ry_2);
    S18.shopRow[role2] = { x: lot.x + dx, z: lot.z + dz, ry: ry_2, row: true, i: i2_3 };
  });
  let n_X = PR.rng(hashStr(S18.id) + 199);
  for (let n_Z_11 of pick7.moved) {
    if (!STREET_FURN.has(n_Z_11.type)) continue;
    let { x: n_J_8, z: n_oe_7, ry: n_ce_5, type: n_re_6, args: n_we_7, rad: n_me_5, ...n_Ee_5 } = n_Z_11, n_Te_2 = (n_ce_5 ?? 0) - faceTo(n_J_8, n_oe_7, S18.cx, S18.cz), n_He_2 = put(ctx, S18, n_re_6, n_we_7, n_me_5, 1.5, 8, { cx: n_J_8, cz: n_oe_7, R: n_X, tries: 40, noPad: true, noGround: true, road: 2, gap: 0.6, inner: true, lot: { ...n_Ee_5, noPad: true } }), n_je_3 = n_s.indexOf(n_Z_11);
    n_je_3 >= 0 && (n_He_2 ? n_s[n_je_3] = n_He_2 : n_s.splice(n_je_3, 1)), n_He_2 && (n_He_2.ry = faceTo(n_He_2.x, n_He_2.z, S18.cx, S18.cz) + n_Te_2);
  }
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
// the wall's ring of points, from gate to gate (gs/ge: a gate's start and end)
function wallRing(n_t, n_e) {
  let n_a = n_t.cx, n_o = n_t.cz, n_s = n_t.Rw, n_n = n_t.rwA, n_r = n_e.map((n_c) => ({ ang: n_c.ang, gate: n_c })).sort((n_c_2, n_h) => n_c_2.ang - n_h.ang), n_i = [], n_l = (n_c_3) => [n_a + Math.cos(n_c_3) * n_n(n_c_3), n_o + Math.sin(n_c_3) * n_n(n_c_3)];
  if (!n_r.length) {
    let n_c_4 = Math.max(8, Math.round(TAU * n_s / 24));
    for (let n_h_2 = 0; n_h_2 < n_c_4; n_h_2++) n_i.push([...n_l(n_h_2 / n_c_4 * TAU), true]);
  }
  for (let n_c_5 = 0; n_c_5 < n_r.length; n_c_5++) {
    let n_h_3 = n_r[n_c_5], n_f = n_r[(n_c_5 + 1) % n_r.length], n_d = (n_b, n_w) => {
      let [n_x, n_k] = n_b.gate.ends, n_v = Math.atan2(n_x[1] - n_o, n_x[0] - n_a), n_M = Math.atan2(n_k[1] - n_o, n_k[0] - n_a);
      return wrapA(n_M - n_v) > 0 === n_w ? n_k : n_x;
    }, n_u = n_d(n_h_3, true), n_p = n_d(n_f, false), n_m = Math.atan2(n_u[1] - n_o, n_u[0] - n_a), n_g = Math.atan2(n_p[1] - n_o, n_p[0] - n_a);
    for (; n_g <= n_m; ) n_g += TAU;
    n_r.length === 1 && (n_g = n_m + TAU - 16 / n_s);
    let n_y = Math.max(1, Math.round((n_g - n_m) * n_s / 24));
    n_i.push([n_u[0], n_u[1], false, "gs"]);
    for (let n_b_2 = 1; n_b_2 < n_y; n_b_2++) n_i.push([...n_l(n_t.ringShift?.get(n_i.length) ?? n_m + (n_g - n_m) * n_b_2 / n_y), true]);
    n_i.push([n_p[0], n_p[1], false, "ge"]);
  }
  return { ring: n_i, fixed: n_r };
}
function planCity(ctx, S18) {
  let g6 = ctx.g, p2 = S18.p, R10 = PR.rng(hashStr(p2.id) + 77), cx = S18.cx, cz = S18.cz, tint = tintOf(S18), Rw = S18.Rw = wallShape(S18), seed = 1 + hashStr(p2.id) % 3, rwA = S18.rwA, rwAt = S18.rwAt, Rmax = S18.p.r * (S18.plan.size ?? 0.92), keep = [];
  S18.temple && keep.push({ x: S18.temple.x, z: S18.temple.z, r: 10.5 });
  let kept = (x2, z2, r7) => keep.some((k3) => Math.hypot(x2 - k3.x, z2 - k3.z) < k3.r + r7);
  S18.keep = keep, g6.world.chunks.reserve(cx, cz, Rmax + 3);
  let gates = [], toGate = [];
  for (let road of T.roads) {
    let P18 = road.pts;
    for (let i2 = 0; i2 < P18.length - 1; i2++) {
      let d0 = Math.hypot(P18[i2][0] - cx, P18[i2][1] - cz), d1 = Math.hypot(P18[i2 + 1][0] - cx, P18[i2 + 1][1] - cz), f02 = d0 - rwAt(P18[i2][0], P18[i2][1]), f13 = d1 - rwAt(P18[i2 + 1][0], P18[i2 + 1][1]);
      if (f02 * f13 > 0) continue;
      let t6 = f02 / (f02 - f13), x2_2 = P18[i2][0] + (P18[i2 + 1][0] - P18[i2][0]) * t6, z2_2 = P18[i2][1] + (P18[i2 + 1][1] - P18[i2][1]) * t6, near2 = gates.find((q6) => Math.hypot(q6.x - x2_2, q6.z - z2_2) < 30);
      if (near2) {
        Math.hypot(near2.x - x2_2, near2.z - z2_2) > 8 && toGate.push({ road, x: x2_2, z: z2_2 });
        continue;
      }
      if (ctx.claimed(x2_2, z2_2, 6) || dryAt(x2_2, z2_2) == null) continue;
      let ux = P18[i2 + 1][0] - P18[i2][0], uz = P18[i2 + 1][1] - P18[i2][1];
      d1 < d0 && (ux = -ux, uz = -uz);
      let L66 = Math.hypot(ux, uz) || 1;
      ux /= L66, uz /= L66, gates.push({ x: x2_2, z: z2_2, ux, uz, ang: Math.atan2(z2_2 - cz, x2_2 - cx), ends: [[x2_2 - uz * 8, z2_2 + ux * 8], [x2_2 + uz * 8, z2_2 - ux * 8]] });
    }
  }
  if (S18.gates = gates, S18.plan.harbour >= 2 && p2.seaDir != null) {
    let sx = Math.sin(p2.seaDir), sz2 = Math.cos(p2.seaDir), a3 = Math.atan2(sz2, sx), r7_2 = rwA(a3), x2_3 = cx + sx * r7_2, z2_3 = cz + sz2 * r7_2;
    !gates.some((q6_2) => Math.hypot(q6_2.x - x2_3, q6_2.z - z2_3) < 40) && dryAt(x2_3, z2_3) != null && !ctx.claimed(x2_3, z2_3, 8) && (gates.push({ x: x2_3, z: z2_3, ux: sx, uz: sz2, ang: a3, sea: true, ends: [[x2_3 - sz2 * 8, z2_3 + sx * 8], [x2_3 + sz2 * 8, z2_3 - sx * 8]] }), S18.seaGate = gates[gates.length - 1]);
  }
  let canal = null;
  if ((S18.plan.canal || S18.home) && (canal = planCanal(ctx, S18, R10, kept)), planHigh(ctx, S18, gates, canal, keep, seed, tint), planCivic(ctx, S18, gates, canal, keep, tint), !S18.home && !S18.citadel && !S18.acropolis) {
    let best = null, bh2 = -1 / 0;
    for (let k3_2 = 0; k3_2 < 70; k3_2++) {
      let a3_2 = R10() * TAU, d2 = Rw * 0.5 + R10() * (Rw * 0.5 - 22), x2_4 = cx + Math.cos(a3_2) * d2, z2_4 = cz + Math.sin(a3_2) * d2;
      if (gates.some((q6_3) => Math.hypot(q6_3.x - x2_4, q6_3.z - z2_4) < 34) || T.roadAt(x2_4, z2_4) < 22 || ctx.claimed(x2_4, z2_4, 20) || !groundOK(x2_4, z2_4, 12, 6) || kept(x2_4, z2_4, 17) || canal && canalDist(canal, x2_4, z2_4) < 26) continue;
      let h3 = T.heightAt(x2_4, z2_4) + R10() * 2;
      h3 > bh2 && (bh2 = h3, best = [x2_4, z2_4]);
    }
    if (best) {
      let [x2_5, z2_5] = best, h3_2 = T.heightAt(x2_5, z2_5) + 0.3;
      T.addFlat(x2_5, z2_5, 16, 10, h3_2), S18.citadel = addLot(ctx, S18, { type: "citadel", args: [seed, tint], x: x2_5, z: z2_5, ry: squareTo(S18, faceTo(x2_5, z2_5, cx, cz)), rad: 18, noPad: true, cost: COST.citadel, lampR: 18 }), keep.push({ x: x2_5, z: z2_5, r: 21 }), T.addPave({ x: x2_5 + Math.sin(S18.citadel.ry) * 16, z: z2_5 + Math.cos(S18.citadel.ry) * 16, r: 5 });
    }
  }
  layTerraces(S18, planGrandTerrace(ctx, S18, gates, canal, keep));
  let { ring: ring14, fixed: s1 } = wallRing(S18, gates), wallOK = (x2_6, z2_6) => {
    let h3_3 = dryAt(x2_6, z2_6);
    return h3_3 != null && h3_3 > 1.2 && !ctx.claimed(x2_6, z2_6, 3) && !kept(x2_6, z2_6, 3) && (!canal || canalDist(canal, x2_6, z2_6) > canal.w / 2 + 2);
  }, towerAt = /* @__PURE__ */ new Set(), addWall = (ax, az, bx2, bz) => {
    let len2 = Math.hypot(bx2 - ax, bz - az);
    if (len2 < 2.5) return;
    let mx = (ax + bx2) / 2, mz = (az + bz) / 2, ox = mx - cx, oz = mz - cz, ol2 = Math.hypot(ox, oz) || 1, y2 = 1 / 0;
    for (let k3_3 = 0; k3_3 <= 6; k3_3++) y2 = Math.min(y2, T.heightAt(ax + (bx2 - ax) * k3_3 / 6, az + (bz - az) * k3_3 / 6));
    addLot(ctx, S18, { type: "cityWall", args: [Math.round(len2 * 2) / 2, seed, 4], x: mx, z: mz, y: y2, ry: Math.atan2(ox / ol2, oz / ol2), rad: 2, noPad: true, noReserve: true, cost: COST.cityWall });
    for (let d2_2 = 2; d2_2 < len2 - 1; d2_2 += 4) ctx.addLot({ x: ax + (bx2 - ax) * d2_2 / len2, z: az + (bz - az) * d2_2 / len2, rad: 2.4, type: "wall-block" });
    for (let d2_3 = 0; d2_3 < len2; d2_3 += 6) g6.world.chunks.reserve(ax + (bx2 - ax) * d2_3 / len2, az + (bz - az) * d2_3 / len2, 4);
    return S18.lots[S18.lots.length - 1];
  };
  S18.ringRuns = [];
  for (let i2_2 = 0; i2_2 < ring14.length; i2_2++) {
    let A9 = ring14[i2_2], B11 = ring14[(i2_2 + 1) % ring14.length];
    if (A9[3] === "gs" && B11[3] === "ge" && ring14.length > 2 && i2_2 === ring14.length - 1 && s1.length === 1 || A9[3] === "ge" && B11[3] === "gs") continue;
    let ok = true;
    for (let k3_4 = 0; k3_4 <= 5 && ok; k3_4++) ok = wallOK(A9[0] + (B11[0] - A9[0]) * k3_4 / 5, A9[1] + (B11[1] - A9[1]) * k3_4 / 5);
    let cr4 = canal && canalCross(canal, A9[0], A9[1], B11[0], B11[1]);
    if (cr4) {
      let L66_2 = Math.hypot(B11[0] - A9[0], B11[1] - A9[1]), ux_2 = (B11[0] - A9[0]) / L66_2, uz_2 = (B11[1] - A9[1]) / L66_2, X10 = [A9[0] + (B11[0] - A9[0]) * cr4, A9[1] + (B11[1] - A9[1]) * cr4], y2_2 = PR.WATER_GATE, wry = ryAlong(uz_2, -ux_2) + ((X10[0] - cx) * uz_2 - (X10[1] - cz) * ux_2 < 0 ? Math.PI : 0), ux_3 = Math.sin(wry), uz_3 = Math.cos(wry), uz_4 = uz_3, S18_2 = -ux_3, S18_3 = 1 / 0, n_Ie = -1 / 0;
      for (let n_Re = 0; n_Re < canal.pts.length; n_Re++) Math.hypot(canal.pts[n_Re][0] - X10[0], canal.pts[n_Re][1] - X10[1]) < y2_2.run + 7 && (S18_3 = Math.min(S18_3, canal.level[n_Re]), n_Ie = Math.max(n_Ie, canal.level[n_Re]));
      let n_ge = 0, n_ze = 0;
      for (let n_Re_2 of [-6, 0, 6]) for (let n_Me of [-1, 1]) n_ge += T.heightAt(X10[0] + ux_3 * n_Re_2 + uz_4 * n_Me * (y2_2.pin + y2_2.pout) / 2, X10[1] + uz_3 * n_Re_2 + S18_2 * n_Me * (y2_2.pin + y2_2.pout) / 2), n_ze++;
      let y2_3 = Math.max(n_ge / n_ze, n_Ie + 0.85), n_Xe = +(y2_3 - S18_3).toFixed(2), wd2 = y2_2.D, wry_2 = (ryAlong_2) => {
        let n_Me_2 = 1 / 0;
        for (let cx_2 = -3.5; cx_2 >= -7; cx_2 -= 0.5) n_Me_2 = Math.min(n_Me_2, canalDist(canal, X10[0] + ux_3 * cx_2 + uz_4 * ryAlong_2 * (y2_2.pin + y2_2.pout) / 2, X10[1] + uz_3 * cx_2 + S18_2 * ryAlong_2 * (y2_2.pin + y2_2.pout) / 2));
        return n_Me_2;
      }, n_xe = [wry_2(-1), wry_2(1)], n__e = (n_xe[0] > canal.w / 2 + 2.5 ? 1 : 0) | (n_xe[1] > canal.w / 2 + 2.5 ? 2 : 0) || (n_xe[0] > n_xe[1] ? 1 : 2);
      T.addFlat(X10[0] + ux_3 * 5, X10[1] + uz_3 * 5, 8, 3, y2_3), addLot(ctx, S18, { type: "cityGate", args: [seed, tint, 3, n_Xe, wd2, n__e], x: X10[0], z: X10[1], y: y2_3, ry: wry, rad: 3, noPad: true, noReserve: true, cost: COST.cityGate, lampR: 14 }), (S18.waterGates ||= []).push({ lot: S18.lots[S18.lots.length - 1], x: X10[0], z: X10[1], ox: ux_3, oz: uz_3, lx: uz_4, lz: S18_2, y: y2_3, lv: S18_3, bin: wd2 }), L66_2 * cr4 > y2_2.hw + 2 && addWall(A9[0], A9[1], X10[0] - ux_2 * y2_2.hw, X10[1] - uz_2 * y2_2.hw), L66_2 * (1 - cr4) > y2_2.hw + 2 && addWall(X10[0] + ux_2 * y2_2.hw, X10[1] + uz_2 * y2_2.hw, B11[0], B11[1]), towerAt.add(i2_2), towerAt.add((i2_2 + 1) % ring14.length);
      continue;
    }
    if (!ok) {
      S18.ringRuns.push({ A: A9, B: B11, open: true });
      continue;
    }
    if (S18.plan.sparse && i2_2 % 3 === 1 && A9[2] && B11[2]) {
      S18.ringRuns.push({ A: A9, B: B11, open: true });
      continue;
    }
    S18.ringRuns.push({ A: A9, B: B11, lot: addWall(A9[0], A9[1], B11[0], B11[1]) }), towerAt.add(i2_2), towerAt.add((i2_2 + 1) % ring14.length);
  }
  ring14.forEach((q6_4, i2_3) => {
    !q6_4[2] || !towerAt.has(i2_3) || !wallOK(q6_4[0], q6_4[1]) || addLot(ctx, S18, { type: "wallTower", args: [seed, i2_3 % 3 === 0 ? 1 : 0, tint], x: q6_4[0], z: q6_4[1], y: T.heightAt(q6_4[0], q6_4[1]), ry: faceTo(cx, cz, q6_4[0], q6_4[1]), rad: 3.4, noPad: true, noReserve: true, cost: COST.wallTower });
  });
  for (let q6_5 of gates) {
    let y2_4 = T.heightAt(q6_5.x, q6_5.z);
    addLot(ctx, S18, { type: "cityGate", args: [seed, tint], x: q6_5.x, z: q6_5.z, y: y2_4, ry: ryAlong(q6_5.ux, q6_5.uz), rad: 3, noPad: true, noReserve: true, cost: COST.cityGate, lampR: 15 });
    for (let sx_2 of [-1, 1]) ctx.addLot({ x: q6_5.x - q6_5.uz * 6 * sx_2, z: q6_5.z + q6_5.ux * 6 * sx_2, rad: 3.4, type: "wall-block" });
    for (let sx_3 of [-1, 1]) {
      let bx2_2 = q6_5.x - q6_5.ux * 9 - q6_5.uz * 4.6 * sx_3, bz_2 = q6_5.z - q6_5.uz * 9 + q6_5.ux * 4.6 * sx_3;
      fits(ctx, bx2_2, bz_2, 0.5, { road: 1.6, noGround: true, gap: 0.5 }) && addLot(ctx, S18, { type: "banner", args: [tint, seed], x: bx2_2, z: bz_2, ry: ryAlong(-q6_5.ux, -q6_5.uz), rad: 0.5, noPad: true });
    }
  }
  S18.ago ? T.addPave({ x: cx, z: cz, hw: S18.ago.hu + 1, hd: S18.ago.hv + 1, rot: S18.ago.a }) : T.addPave({ x: cx, z: cz, r: S18.plazaR + 1.5 }), T.addTownGround({ x: cx, z: cz, R: Rmax + 4, r: (a3_3) => rwA(a3_3) - 2, wall: { ...S18.rwK, inset: 2 }, soft: 3 });
  let inAgo = (x2_7, z2_7, m2 = 0) => {
    if (!S18.ago) return Math.hypot(x2_7 - cx, z2_7 - cz) < S18.plazaR + m2;
    let [u2, v5] = S18.ago.loc(x2_7, z2_7);
    return Math.abs(u2) < S18.ago.hu + m2 && Math.abs(v5) < S18.ago.hv + m2;
  }, streets = [], roadAngs = gates.map((q6_6) => Math.atan2(q6_6.z - cz, q6_6.x - cx)).sort((a3_4, b3) => a3_4 - b3), kA = (a3_5) => rwA(a3_5) / Rw, kind2 = S18.plan.streets, wob = kind2 === "organic" ? (a3_6, r7_3) => 1 + 0.07 * Math.sin(3 * a3_6 + r7_3 * 0.05 + (S18.plan.ph || 0)) + 0.04 * Math.sin(5 * a3_6 - r7_3 * 0.03) : () => 1;
  if (kind2 === "grid") {
    let q0 = gates[0], th2 = S18.ago ? S18.ago.a : q0 ? Math.atan2(q0.uz, q0.ux) : S18.plan.ph || 0, ux_4 = Math.cos(th2), uz_5 = Math.sin(th2), sp = Math.max(21, Math.min(S18.plan.grid || 21, 22)), K10 = Math.ceil(Rmax / sp);
    for (let [ax_2, az_2] of [[ux_4, uz_5], [-uz_5, ux_4]]) for (let k3_5 = -K10; k3_5 <= K10; k3_5++) {
      let ox_2 = cx - az_2 * k3_5 * sp, oz_2 = cz + ax_2 * k3_5 * sp, run = [], flush2 = () => {
        run.length > 1 && streets.push({ pts: run, w: k3_5 % 3 === 0 ? 6 : 4.4, grid: Math.abs(k3_5) }), run = [];
      };
      for (let d2_4 = -Rmax; d2_4 <= Rmax; d2_4 += 8) {
        let x2_8 = ox_2 + ax_2 * d2_4, z2_8 = oz_2 + az_2 * d2_4;
        Math.hypot(x2_8 - cx, z2_8 - cz) < rwAt(x2_8, z2_8) - 7 && !inAgo(x2_8, z2_8, 1) ? run.push([x2_8, z2_8]) : flush2();
      }
      flush2();
    }
  } else {
    let rings = [];
    for (let r7_4 = S18.plazaR + 15; r7_4 <= Rw - 11; r7_4 += kind2 === "organic" ? 21 : 24) rings.push(r7_4);
    for (let r7_5 of rings) {
      let n3 = Math.max(12, Math.round(TAU * r7_5 / 8)), pts = [];
      for (let i2_4 = 0; i2_4 <= n3; i2_4++) {
        let a3_7 = i2_4 / n3 * TAU, rr3 = r7_5 * kA(a3_7) * wob(a3_7, r7_5);
        pts.push([cx + Math.cos(a3_7) * rr3, cz + Math.sin(a3_7) * rr3]);
      }
      streets.push({ pts, w: 5, ring: r7_5 });
    }
    let lanes = [];
    if (roadAngs.length) for (let i2_5 = 0; i2_5 < roadAngs.length; i2_5++) {
      let a0 = roadAngs[i2_5], a1 = roadAngs[(i2_5 + 1) % roadAngs.length];
      for (; a1 <= a0; ) a1 += TAU;
      let k3_6 = Math.floor((a1 - a0) / 1);
      for (let j2 = 1; j2 <= k3_6; j2++) lanes.push(a0 + (a1 - a0) * j2 / (k3_6 + 1));
    }
    else for (let j2_2 = 0; j2_2 < 5; j2_2++) lanes.push(j2_2 / 5 * TAU + 0.3);
    for (let a3_8 of lanes) {
      let pts_2 = [];
      for (let d2_5 = S18.plazaR + 1; d2_5 <= rwA(a3_8) - 5; d2_5 += 8) {
        let b3_2 = kind2 === "organic" ? a3_8 + 0.22 * Math.sin(d2_5 / 17 + a3_8 * 3) : a3_8;
        pts_2.push([cx + Math.cos(b3_2) * d2_5, cz + Math.sin(b3_2) * d2_5]);
      }
      streets.push({ pts: pts_2, w: 4.4, lane: true });
    }
  }
  {
    let n3_2 = Math.round(TAU * (Rw - 6.5) / 8), pts_3 = [];
    for (let i2_6 = 0; i2_6 <= n3_2; i2_6++) {
      let a3_9 = i2_6 / n3_2 * TAU, r7_6 = rwA(a3_9) - 6.5;
      pts_3.push([cx + Math.cos(a3_9) * r7_6, cz + Math.sin(a3_9) * r7_6]);
    }
    streets.push({ pts: pts_3, w: 4, wallLane: true });
  }
  if (S18.seaGate) {
    let q6_7 = S18.seaGate, pts_4 = [];
    for (let d2_6 = S18.home ? rwA(q6_7.ang) - 26 : S18.plazaR; d2_6 <= Math.hypot(q6_7.x - cx, q6_7.z - cz) + 14; d2_6 += 8) pts_4.push([cx + q6_7.ux * d2_6, cz + q6_7.uz * d2_6]);
    streets.push({ pts: pts_4, w: 5.5, road: true, sea: true });
  }
  for (let road_2 of T.roads) {
    let P18_2 = road_2.pts, run_2 = null;
    for (let i2_7 = 0; i2_7 < P18_2.length; i2_7++) Math.hypot(P18_2[i2_7][0] - cx, P18_2[i2_7][1] - cz) < rwAt(P18_2[i2_7][0], P18_2[i2_7][1]) + 6 ? (run_2 ||= []).push(P18_2[i2_7]) : run_2 && (run_2.length > 1 && streets.push({ pts: run_2, w: 6.5, road: true, src: road_2 }), run_2 = null);
    run_2 && run_2.length > 1 && streets.push({ pts: run_2, w: 6.5, road: true, src: road_2 });
  }
  let segOK = (x2_9, z2_9, w2) => dryAt(x2_9, z2_9) != null && !ctx.claimed(x2_9, z2_9, 1) && !kept(x2_9, z2_9, w2 / 2) && !ctx.hitsLot(x2_9, z2_9, w2 / 2 - 0.5, 0);
  for (let st6 of streets) {
    st6.segs = [], st6.ok = [];
    for (let i2_8 = 0; i2_8 < st6.pts.length - 1; i2_8++) {
      let [ax_3, az_3] = st6.pts[i2_8], [bx2_3, bz_3] = st6.pts[i2_8 + 1], ok_2 = st6.road || segOK(ax_3, az_3, st6.w) && segOK(bx2_3, bz_3, st6.w) && segOK((ax_3 + bx2_3) / 2, (az_3 + bz_3) / 2, st6.w);
      st6.ok.push(ok_2), ok_2 && (T.addPave({ ax: ax_3, az: az_3, bx: bx2_3, bz: bz_3, w: st6.w }), st6.segs.push([ax_3, az_3, bx2_3, bz_3]));
    }
  }
  canal && canal.paveSegs.forEach((q6_8) => T.addPave(q6_8)), canal && planCanalWorks(ctx, S18, canal, streets, R10);
  let cap6 = S18.home ? 170 : Math.round(Math.max(90, Math.min(420, Rw * Rw * 0.042))), nh2 = 0, IW = CK.INSULA_W, ID = 7, sqR = S18.ago ? Math.hypot(S18.ago.hu, S18.ago.hv) : S18.plazaR, kinds = (d2_7) => {
    let r7_7 = R10();
    return d2_7 < S18.plazaR + 26 && r7_7 < 0.35 ? 3 : r7_7 < 0.3 ? 0 : r7_7 < 0.52 ? 1 : r7_7 < 0.7 ? 2 : r7_7 < 0.85 ? 4 : 0;
  }, order = [...streets.filter((q6_9) => q6_9.ring).sort((a3_10, b3_3) => a3_10.ring - b3_3.ring), ...streets.filter((q6_10) => q6_10.road), ...streets.filter((q6_11) => q6_11.grid != null).sort((a3_11, b3_4) => a3_11.grid - b3_4.grid), ...streets.filter((q6_12) => q6_12.lane), ...streets.filter((q6_13) => q6_13.wallLane)];
  for (let k3_7 = 0, t6_2 = 0, sqs = []; sqs.length < (S18.big === 3 ? 5 : Rw > 80 ? 3 : 1) && t6_2 < 80; t6_2++) {
    let st6_2 = order[Math.floor(R10() * order.length)];
    if (!st6_2 || !st6_2.segs.length) continue;
    let [ax_4, az_4, bx2_4, bz_4] = st6_2.segs[Math.floor(R10() * st6_2.segs.length)], x2_10 = (ax_4 + bx2_4) / 2, z2_10 = (az_4 + bz_4) / 2, rr3_2 = Math.hypot(x2_10 - cx, z2_10 - cz);
    if (rr3_2 < sqR + 16 || rr3_2 > rwAt(x2_10, z2_10) - 16 || sqs.some((q6_14) => Math.hypot(q6_14[0] - x2_10, q6_14[1] - z2_10) < 42) || kept(x2_10, z2_10, 8) || ctx.claimed(x2_10, z2_10, 8) || ctx.hitsLot(x2_10, z2_10, 6.5, 0) || T.roadAt(x2_10, z2_10) < 9 || !groundOK(x2_10, z2_10, 6, 1.8)) continue;
    sqs.push([x2_10, z2_10]), T.addPave({ x: x2_10, z: z2_10, r: 7 });
    let kind3 = k3_7++ % 3;
    kind3 === 0 ? addLot(ctx, S18, { type: "fountain", args: [seed], x: x2_10, z: z2_10, ry: R10() * TAU, rad: 2.8, noPad: true }) : kind3 === 1 ? addLot(ctx, S18, { type: "shrine", args: [1 + Math.floor(R10() * 3)], x: x2_10, z: z2_10, ry: R10() * TAU, rad: 2, noPad: true }) : (S18.trees.push({ k: "oak", x: x2_10, z: z2_10, s: 1.25 }), ctx.addLot({ x: x2_10, z: z2_10, rad: 1.6, type: "tree" }));
    for (let i2_9 = 0; i2_9 < 3; i2_9++) {
      let a3_12 = R10() * TAU, px12 = x2_10 + Math.cos(a3_12) * 5.2, pz = z2_10 + Math.sin(a3_12) * 5.2;
      fits(ctx, px12, pz, 0.8, { noGround: true, road: 2, gap: 0.4 }) && addLot(ctx, S18, { type: "planter", args: [1 + Math.floor(R10() * 6)], x: px12, z: pz, ry: R10() * TAU, rad: 0.8, noPad: true });
    }
    S18.crowd.idle.push({ x: x2_10 + 3.4, z: z2_10, ry: -HP }, { x: x2_10 - 3, z: z2_10 + 1, ry: HP });
  }
  let SMP = [[0, 0], [-2.2, -3.3], [2.2, -3.3], [-2.2, 3.3], [2.2, 3.3], [0, 3.4], [0, -3.4]], plotOK = (x2_11, z2_11, ux_5, uz_6, fx4, fz) => {
    for (let [a3_13, b3_5] of SMP) {
      let px12_2 = x2_11 + ux_5 * a3_13 + fx4 * b3_5, pz_2 = z2_11 + uz_6 * a3_13 + fz * b3_5;
      if (Math.hypot(px12_2 - cx, pz_2 - cz) > rwAt(px12_2, pz_2) - 6.8 || T.paveAt(px12_2, pz_2) > -0.15 || kept(px12_2, pz_2, 0.5) || ctx.claimed(px12_2, pz_2, 1) || ctx.hitsLot(px12_2, pz_2, 0.6, 0.05) || T.roadAt(px12_2, pz_2) < 3.4) return false;
    }
    return groundOK(x2_11, z2_11, 3.4, 1.6);
  }, placeRow = (x0, z0, ux_6, uz_7, fx4_2, fz_2, kmax) => {
    let k3_8 = 0;
    for (; k3_8 < kmax && nh2 + k3_8 < cap6 && plotOK(x0 + ux_6 * IW * k3_8, z0 + uz_7 * IW * k3_8, ux_6, uz_7, fx4_2, fz_2); ) k3_8++;
    if (!k3_8) return 0;
    let mx_2 = x0 + ux_6 * IW * (k3_8 - 1) / 2, mz_2 = z0 + uz_7 * IW * (k3_8 - 1) / 2, ry = Math.atan2(fx4_2, fz_2), y2_5 = T.heightAt(mx_2, mz_2), rr3_3 = Math.hypot(mx_2 - cx, mz_2 - cz);
    for (let j2_3 = 0; j2_3 < k3_8; j2_3++) {
      let hx = x0 + ux_6 * IW * j2_3, hz = z0 + uz_7 * IW * j2_3;
      T.addFlat(hx, hz, 3.4, 3, y2_5);
      for (let sb of [1, -1]) ctx.addLot({ x: hx + fx4_2 * 1.5 * sb, z: hz + fz_2 * 1.5 * sb, rad: 2.5, type: "insula-block" });
      S18.spots.doors.push({ x: hx + fx4_2 * (ID / 2 + 1.1), z: hz + fz_2 * (ID / 2 + 1.1), ry: ry + Math.PI });
    }
    return k3_8 === 1 && R10() < 0.4 ? S18.lots.push({ type: "townhouse", args: [kinds(rr3_3), 1 + Math.floor(R10() * 9), tint], x: mx_2, z: mz_2, y: y2_5, ry, rad: 3.6, cost: COST.townhouse }) : S18.lots.push({ type: "insula", args: [k3_8, 1 + Math.floor(R10() * 6), ID], x: mx_2, z: mz_2, y: y2_5, ry, rad: ID / 2, cost: CK.KIT_COST.insula * (0.5 + k3_8 * 0.25) }), ctx.g.world.chunks.reserve(mx_2, mz_2, k3_8 * IW / 2 + 1), nh2 += k3_8, k3_8;
  };
  for (let st6_3 of order) for (let side of [1, -1]) {
    if (nh2 >= cap6) break;
    let P18_3 = st6_3.pts, off10 = st6_3.w / 2 + 0.2 + ID / 2;
    for (let i2_10 = 0, acc = 0, next = 0.5 + R10() * 2; i2_10 < P18_3.length - 1; ) {
      let [ax_5, az_5] = P18_3[i2_10], [bx2_5, bz_5] = P18_3[i2_10 + 1], L66_3 = Math.hypot(bx2_5 - ax_5, bz_5 - az_5) || 1;
      if (next >= acc + L66_3) {
        acc += L66_3, i2_10++;
        continue;
      }
      if (!st6_3.ok[i2_10]) {
        next = acc + L66_3 + 0.5;
        continue;
      }
      let ux_7 = (bx2_5 - ax_5) / L66_3, uz_8 = (bz_5 - az_5) / L66_3, d2_8 = next - acc, nx = -uz_8 * side, nz2 = ux_7 * side, x0_2 = ax_5 + ux_7 * (d2_8 + IW / 2) + nx * off10, z0_2 = az_5 + uz_8 * (d2_8 + IW / 2) + nz2 * off10, k3_9 = placeRow(x0_2, z0_2, ux_7, uz_8, -nx, -nz2, 2 + Math.floor(R10() * 3));
      next += k3_9 ? k3_9 * IW + (R10() < 0.2 ? 1.8 : 0.15) : 2.4;
    }
  }
  let H0 = nh2, cand2 = [];
  for (let gx = cx - Rmax; gx < cx + Rmax; gx += 2.8) for (let gz = cz - Rmax; gz < cz + Rmax; gz += 2.8) {
    if (Math.hypot(gx - cx, gz - cz) > rwAt(gx, gz) - 9 || inAgo(gx, gz, 3)) continue;
    let pd3 = T.paveAt(gx, gz);
    pd3 > -3.6 || cand2.push([gx, gz, pd3]);
  }
  cand2.sort((a3_14, b3_6) => b3_6[2] - a3_14[2]);
  for (let [x2_12, z2_12] of cand2) {
    if (nh2 >= cap6) break;
    if (ctx.hitsLot(x2_12, z2_12, 2.4, 0)) continue;
    let e2 = 2.5, gxp = T.paveAt(x2_12 + e2, z2_12) - T.paveAt(x2_12 - e2, z2_12), gzp = T.paveAt(x2_12, z2_12 + e2) - T.paveAt(x2_12, z2_12 - e2), gl3 = Math.hypot(gxp, gzp), fx4_3, fz_3;
    if (gl3 > 0.05) fx4_3 = gxp / gl3, fz_3 = gzp / gl3;
    else {
      let d2_9 = Math.hypot(cx - x2_12, cz - z2_12) || 1;
      fx4_3 = (cx - x2_12) / d2_9, fz_3 = (cz - z2_12) / d2_9;
    }
    placeRow(x2_12, z2_12, -fz_3, fx4_3, fx4_3, fz_3, 3) || placeRow(x2_12, z2_12, fz_3, -fx4_3, fx4_3, fz_3, 2) || placeRow(x2_12, z2_12, fz_3, -fx4_3, -fx4_3, -fz_3, 2);
  }
  S18.houseFill = nh2 - H0;
  for (let gx_2 = cx - Rmax, nG = 0; gx_2 < cx + Rmax; gx_2 += 5) for (let gz_2 = cz - Rmax; gz_2 < cz + Rmax; gz_2 += 5) {
    let x2_13 = Math.round((gx_2 + (R10() - 0.5) * 2) / 2) * 2, z2_13 = Math.round((gz_2 + (R10() - 0.5) * 2) / 2) * 2;
    if (Math.hypot(x2_13 - cx, z2_13 - cz) > rwAt(x2_13, z2_13) - 8 || inAgo(x2_13, z2_13, 3) || T.paveAt(x2_13, z2_13) > -1.4 || kept(x2_13, z2_13, 2) || ctx.claimed(x2_13, z2_13, 2) || ctx.hitsLot(x2_13, z2_13, 1.3, 0.3) || T.roadAt(x2_13, z2_13) < 4 || dryAt(x2_13, z2_13) == null) continue;
    let r7_8 = R10();
    if (r7_8 < 0.3 && nG < (S18.big === 3 ? 12 : 6) && !ctx.hitsLot(x2_13, z2_13, 4.6, 0.1) && T.paveAt(x2_13, z2_13) < -4.5 && groundOK(x2_13, z2_13, 4, 1.2)) {
      T.addField({ x: x2_13, z: z2_13, hw: 3, hd: 4, rot: 0, kind: "garden", row: 2 }), ctx.addLot({ x: x2_13, z: z2_13, rad: 4.2, type: "garden" }), nG++;
      for (let [u2_2, v5_2] of [[-3.6, -4.4], [3.6, 4.4]]) S18.trees.push({ k: R10() < 0.5 ? "fruit" : "bush", x: x2_13 + u2_2, z: z2_13 + v5_2, s: 0.7, noCol: true });
    } else r7_8 < 0.62 ? (S18.trees.push({ k: R10() < 0.45 ? "olive" : R10() < 0.6 ? "cypress" : "fruit", x: x2_13, z: z2_13, s: 0.8 + R10() * 0.3 }), ctx.addLot({ x: x2_13, z: z2_13, rad: 1.4, type: "tree" })) : r7_8 < 0.8 && addLot(ctx, S18, { type: "planter", args: [1 + Math.floor(R10() * 6)], x: x2_13, z: z2_13, ry: R10() * TAU, rad: 0.8, noPad: true });
  }
  for (let st6_4 of streets) (st6_4.ring || st6_4.wallLane || st6_4.grid != null) && st6_4.segs.forEach((q6_15, i2_11) => {
    if (i2_11 % (st6_4.wallLane ? 6 : st6_4.grid != null ? 5 : 4)) return;
    let [ax_6, az_6, bx2_6, bz_6] = q6_15, L66_4 = Math.hypot(bx2_6 - ax_6, bz_6 - az_6), x2_14 = ax_6 - (bz_6 - az_6) / L66_4 * (st6_4.w / 2 - 0.8), z2_14 = az_6 + (bx2_6 - ax_6) / L66_4 * (st6_4.w / 2 - 0.8);
    fits(ctx, x2_14, z2_14, 0.3, { road: 1.5, noGround: true, gap: 0.1 }) && addLot(ctx, S18, { type: "lampPost", args: [S18.big === 3 ? 1 : 0], x: x2_14, z: z2_14, ry: R10() * TAU, rad: 0.7, noPad: true, lampR: 14 });
  });
  S18.fountain || put(ctx, S18, "fountain", [seed], 2.8, 4.5, S18.plazaR - 3.5, { noPad: true, noGround: true, road: 2.6, gap: 1 });
  for (let i2_12 = 0; i2_12 < 4; i2_12++) put(ctx, S18, "banner", [tint, seed], 0.5, S18.plazaR + 0.3, S18.plazaR + 1.6, { noPad: true, noGround: true, road: 2, gap: 2, away: true });
  if (S18.streets = streets, endWays(S18, streets, toGate), S18.plan.avenue) {
    let RA = PR.rng(hashStr(p2.id) + 61);
    for (let st6_5 of streets) st6_5.road && !st6_5.sea && st6_5.segs.forEach((q6_16, i2_13) => {
      let [ax_7, az_7, bx2_7, bz_7] = q6_16, L66_5 = Math.hypot(bx2_7 - ax_7, bz_7 - az_7);
      if (!(L66_5 < 2)) for (let side_2 of [1, -1]) for (let d2_10 = 1; d2_10 < L66_5; d2_10 += 7) {
        let x2_15 = ax_7 + (bx2_7 - ax_7) * d2_10 / L66_5 - (bz_7 - az_7) / L66_5 * (st6_5.w / 2 + 1.6) * side_2, z2_15 = az_7 + (bz_7 - az_7) * d2_10 / L66_5 + (bx2_7 - ax_7) / L66_5 * (st6_5.w / 2 + 1.6) * side_2;
        if (Math.hypot(x2_15 - cx, z2_15 - cz) < S18.plazaR + 3 || !fits(ctx, x2_15, z2_15, 0.9, { road: 1.2, noGround: true, gap: 0.3 })) continue;
        let ry_2 = Math.atan2((bz_7 - az_7) * side_2, -(bx2_7 - ax_7) * side_2), k3_10 = (i2_13 + Math.round(d2_10 / 7)) % 6;
        k3_10 === 0 && PR.PROPS.statueBase && fits(ctx, x2_15, z2_15, 1.3, { road: 1.2, noGround: true, gap: 0.3 }) ? addLot(ctx, S18, { type: "statueBase", args: [Math.floor(RA() * 4), 1 + Math.floor(RA() * 9)], x: x2_15, z: z2_15, ry: ry_2, rad: 1.2, noPad: true }) : k3_10 === 3 ? addLot(ctx, S18, { type: "herm", args: [1 + Math.floor(RA() * 9)], x: x2_15, z: z2_15, ry: ry_2, rad: 0.7, noPad: true }) : (S18.trees.push({ k: "cypress", x: x2_15, z: z2_15, s: 0.9 + RA() * 0.3 }), ctx.addLot({ x: x2_15, z: z2_15, rad: 0.8, type: "tree" }));
      }
    });
  }
  for (let n_N of S18.waterGates || []) for (let n_V of [-1, 1]) for (let n_$ = -PR.WATER_GATE.D; n_$ <= PR.WATER_GATE.D; n_$ += 2) ctx.addLot({ x: n_N.x + n_N.ox * n_$ + n_N.lx * n_V * (PR.WATER_GATE.hw - 0.4), z: n_N.z + n_N.oz * n_$ + n_N.lz * n_V * (PR.WATER_GATE.hw - 0.4), rad: 1.4, type: "wall-block" });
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
// the canal's course bent to run through the water gates of the wall
function canalThroughGates(b3, S18, c4, streets) {
  let S18_2 = PR.WATER_GATE, d2 = S18_2.run, cz = S18_2.hw + 3.6, bridgeAt = (ax, az) => {
    let n_g = Math.hypot(ax, az) || 1;
    return [ax / n_g, az / n_g];
  }, overlaps = (az_2, w2, level, i2) => {
    let r7 = Math.hypot(level[0] - az_2[0], level[1] - az_2[1]), bx2 = r7 / 3, ax_2 = [az_2[0] + w2[0] * bx2, az_2[1] + w2[1] * bx2], bz = [level[0] - i2[0] * bx2, level[1] - i2[1] * bx2], i2_2 = Math.max(1, Math.ceil(r7 / 6)), i2_3 = [];
    for (let c4_2 = 1; c4_2 < i2_2; c4_2++) {
      let az_3 = c4_2 / i2_2, r7_2 = (1 - az_3) ** 3, bz_2 = 3 * (1 - az_3) ** 2 * az_3, ax_3 = 3 * (1 - az_3) * az_3 * az_3, b4 = az_3 ** 3;
      i2_3.push([r7_2 * az_2[0] + bz_2 * ax_2[0] + ax_3 * bz[0] + b4 * level[0], r7_2 * az_2[1] + bz_2 * ax_2[1] + ax_3 * bz[1] + b4 * level[1]]);
    }
    return i2_3;
  }, b3_2 = (L66, uz, st6) => {
    let az_4 = [];
    for (let L66_2 = 0; L66_2 < L66.length; L66_2++) {
      let c4_3 = L66[L66_2], c4_4 = L66[(L66_2 + 1) % L66.length];
      if (c4_3[3] === "ge" && c4_4[3] === "gs" || c4_3[3] === "gs" && c4_4[3] === "ge" && L66.length > 2 && L66_2 === L66.length - 1 && uz.length === 1) continue;
      let st6_2 = -1, cdz = null;
      for (let i2_6 = 0; i2_6 < st6.length - 1 && !cdz; i2_6++) cdz = segX(c4_3[0], c4_3[1], c4_4[0], c4_4[1], st6[i2_6][0], st6[i2_6][1], st6[i2_6 + 1][0], st6[i2_6 + 1][1]), cdz && (st6_2 = i2_6);
      if (!cdz) continue;
      let cdz_2 = Math.hypot(c4_4[0] - c4_3[0], c4_4[1] - c4_3[1]), cdx = (c4_4[0] - c4_3[0]) / cdz_2, cdz_3 = (c4_4[1] - c4_3[1]) / cdz_2, k3 = [c4_3[0] + cdx * cdz_2 * cdz[0], c4_3[1] + cdz_3 * cdz_2 * cdz[0]], st6_3 = cdz_3, uz_2 = -cdx;
      st6_3 * (k3[0] - b3.cx) + uz_2 * (k3[1] - b3.cz) < 0 && (st6_3 = -st6_3, uz_2 = -uz_2);
      let n3_2 = st6_3 * (st6[st6_2 + 1][0] - st6[st6_2][0]) + uz_2 * (st6[st6_2 + 1][1] - st6[st6_2][1]) < 0, st6_4 = n3_2 ? st6.length - 2 - st6_2 : st6_2, c4_5 = n3_2 ? st6.slice().reverse() : st6, n3_3 = (st6_5) => (st6_5[0] - k3[0]) * st6_3 + (st6_5[1] - k3[1]) * uz_2, hi3 = st6_4;
      for (; hi3 >= 0 && n3_3(c4_5[hi3]) > -S18_2.D; ) hi3--;
      if (hi3 < 0) {
        az_4.push({ i: L66_2, A: c4_3, B: c4_4, L: cdz_2, ux: cdx, uz: cdz_3, nx: st6_3, nz: uz_2, rev: n3_2, jo: st6_4, k: hi3 });
        continue;
      }
      let d2_2 = n3_3(c4_5[hi3]), hi3_2 = n3_3(c4_5[hi3 + 1]), i2_4 = (-S18_2.D - d2_2) / (hi3_2 - d2_2), segX_2 = [c4_5[hi3][0] + (c4_5[hi3 + 1][0] - c4_5[hi3][0]) * i2_4, c4_5[hi3][1] + (c4_5[hi3 + 1][1] - c4_5[hi3][1]) * i2_4], i2_5 = [segX_2[0] + st6_3 * S18_2.D, segX_2[1] + uz_2 * S18_2.D], k3_2 = ((i2_5[0] - c4_3[0]) * cdx + (i2_5[1] - c4_3[1]) * cdz_3) / cdz_2;
      az_4.push({ i: L66_2, A: c4_3, B: c4_4, L: cdz_2, ux: cdx, uz: cdz_3, nx: st6_3, nz: uz_2, rev: n3_2, jo: st6_4, k: hi3, Q0: segX_2, X: i2_5, t: k3_2, proj: n3_3, O: c4_5 });
    }
    return az_4;
  };
  b3.ringShift = null;
  let { ring: b3_3, fixed: n3 } = wallRing(b3, b3.gates || []), m2 = (m2_2) => Math.atan2(m2_2[1] - b3.cz, m2_2[0] - b3.cx), pz = 12;
  for (let b3_4 of b3_2(b3_3, n3, S18)) {
    if (!b3_4.X) continue;
    let b3_5 = m2(b3_4.X), qx = b3_3.length, st6_6 = new Map(b3.ringShift || []), b3_6 = (cz + 0.8) / b3.rwA(b3_5), k3_3 = (ax_4, az_5, b3_8) => {
      for (let k3_4 = 0; k3_4 < qx; k3_4++, ax_4 = (ax_4 + b3_8 + qx) % qx) {
        let bx2_2 = b3_3[ax_4];
        if (!bx2_2[2]) return false;
        let S18_3 = st6_6.get(ax_4) ?? m2(bx2_2);
        if (wrapA(az_5 - S18_3) * b3_8 <= 0) return true;
        st6_6.set(ax_4, az_5);
        let c4_6 = b3_3[(ax_4 + b3_8 + qx) % qx], hA = st6_6.get((ax_4 + b3_8 + qx) % qx) ?? m2(c4_6);
        if (wrapA(hA - az_5) * b3_8 * b3.rwA(az_5) >= pz) return true;
        az_5 += b3_8 * pz / b3.rwA(az_5);
      }
      return false;
    }, b3_7 = true;
    b3_4.t * b3_4.L < cz && (b3_7 = k3_3(b3_4.i, b3_5 - b3_6, -1)), b3_7 && (1 - b3_4.t) * b3_4.L < cz && (b3_7 = k3_3((b3_4.i + 1) % qx, b3_5 + b3_6, 1)), b3_7 && st6_6.size > (b3.ringShift?.size || 0) && (b3.ringShift = st6_6);
  }
  b3.ringShift && ({ ring: b3_3, fixed: n3 } = wallRing(b3, b3.gates || []));
  for (let c4_7 of b3_2(b3_3, n3, S18)) {
    let b3_9 = b3_2(b3_3, n3, S18).find((t6_2) => t6_2.i === c4_7.i);
    if (!b3_9 || !b3_9.X) continue;
    let o2 = Math.min(0.5, cz / b3_9.L);
    if (b3_9.t < o2 - 0.01 || b3_9.t > 1 - o2 + 0.01) continue;
    let { O: i2_7, proj: L66_3, nx: b3_10, nz: b3_11, X: t6, Q0: b3_12, k: uz_3, jo: b3_13 } = b3_9, q6 = [b3_10, b3_11], dx = b3_9.rev ? c4.slice().reverse() : c4, b3_14 = null;
    for (let n_S of [8, 6, 12, 18, 26]) {
      let d2_3 = b3_13 + 1;
      for (; d2_3 < i2_7.length && L66_3(i2_7[d2_3]) < S18_2.D + d2 + n_S; ) d2_3++;
      let b3_15 = [t6[0] + b3_10 * d2, t6[1] + b3_11 * d2], d2_4 = i2_7[i2_7.length - 1], bridges = d2_3 < i2_7.length ? overlaps(b3_15, q6, i2_7[d2_3], d2_3 + 1 < i2_7.length ? bridgeAt(i2_7[d2_3 + 1][0] - i2_7[d2_3][0], i2_7[d2_3 + 1][1] - i2_7[d2_3][1]) : q6) : L66_3(d2_4) > S18_2.D + d2 + 3 ? [...overlaps(b3_15, q6, d2_4, q6), d2_4] : L66_3(d2_4) > S18_2.D + d2 ? [[t6[0] + b3_10 * (L66_3(d2_4) - S18_2.D), t6[1] + b3_11 * (L66_3(d2_4) - S18_2.D)]] : [], S18_4 = [t6, b3_15, ...bridges];
      if (S18_4.some(([side_2, n_q]) => streets(side_2, n_q))) continue;
      let side = dx[uz_3 + 1], c4_8 = dx[Math.min(i2_7.length - 1, d2_3)], z2 = S18_4.map((ux, c4_9) => side + (c4_8 - side) * (c4_9 + 1) / (S18_4.length + 1));
      b3_14 = [[...i2_7.slice(0, uz_3 + 1), b3_12, ...S18_4, ...d2_3 < i2_7.length ? i2_7.slice(d2_3) : []], [...dx.slice(0, uz_3 + 1), side, ...z2, ...d2_3 < i2_7.length ? dx.slice(d2_3) : []]];
      break;
    }
    b3_14 && (b3_9.rev && (b3_14[0].reverse(), b3_14[1].reverse()), [S18, c4] = b3_14);
  }
  return { pts: S18, level: c4 };
}
function planCanal(ctx, S18, R10, kept) {
  let p2 = S18.p, cx = S18.cx, cz = S18.cz, Rw = S18.Rw, w2 = 6, best = null, nearGate = (x2, z2) => (S18.gates || []).some((q6) => Math.hypot(x2 - q6.x, z2 - q6.z) < 17), tryLine = (pts2) => {
    let bad2 = 0, gate = 0, lo2 = 1 / 0, hi3 = -1 / 0;
    for (let [x2_2, z2_2] of pts2) {
      if (!T.inWorld(x2_2, z2_2)) return;
      (ctx.claimed(x2_2, z2_2, w2 / 2 + 2) || kept(x2_2, z2_2, w2 / 2 + 3) || Math.hypot(x2_2 - cx, z2_2 - cz) < S18.plazaR + 6) && bad2++, nearGate(x2_2, z2_2) && gate++;
      let h3 = T.heightAt(x2_2, z2_2);
      Math.hypot(x2_2 - cx, z2_2 - cz) < Rw && (lo2 = Math.min(lo2, h3), hi3 = Math.max(hi3, h3));
    }
    let score2 = bad2 * 100 + gate * 60 + (hi3 - lo2) * 4;
    (!best || score2 < best.score) && (best = { score: score2, bad: bad2, steep: hi3 - lo2 >= 25, pts: pts2 });
  };
  if (S18.home) {
    let sea = Math.atan2(p2.dock ? p2.dock.x - cx : 1, p2.dock ? p2.dock.z - cz : 0), ux = Math.sin(sea), uz = Math.cos(sea);
    for (let lat of [30, -30, 36, -36, 24, -24, 42, -42]) {
      let pts2_2 = [], x2_3 = cx - uz * lat - ux * 4, z2_3 = cz + ux * lat - uz * 4;
      for (let k3 = 0; k3 < 40 && (pts2_2.push([x2_3, z2_3]), !(T.coastDist(x2_3, z2_3) < -10)); k3++) x2_3 += ux * 7, z2_3 += uz * 7;
      T.coastDist(x2_3, z2_3) < -10 && tryLine(pts2_2);
    }
  } else for (let k3_2 = 0; k3_2 < 16; k3_2++) {
    let a3 = k3_2 / 16 * Math.PI, ux_2 = Math.cos(a3), uz_2 = Math.sin(a3);
    for (let lat_2 of [-0.42, 0.42, -0.3, 0.3]) {
      let ox = cx - uz_2 * lat_2 * Rw, oz = cz + ux_2 * lat_2 * Rw, pts2_3 = [];
      for (let d2 = -Rw * 1.12; d2 <= Rw * 1.12; d2 += 7) {
        let bend = Math.sin(d2 / Rw * 2.2 + k3_2) * 6;
        pts2_3.push([ox + ux_2 * d2 - uz_2 * bend, oz + uz_2 * d2 + ux_2 * bend]);
      }
      tryLine(pts2_3);
    }
  }
  if (!best || best.bad || best.steep) return null;
  let pts = best.pts, hs2 = pts.map(([x2_4, z2_4]) => T.heightAt(x2_4, z2_4));
  !S18.home && hs2[0] < hs2[hs2.length - 1] && (pts = pts.slice().reverse(), hs2.reverse());
  let level = new Array(pts.length), run = 1 / 0;
  for (let i2 = 0; i2 < pts.length; i2++) {
    let m2 = hs2[i2];
    for (let k3_3 = -2; k3_3 <= 2; k3_3++) {
      let j2 = i2 + k3_3;
      j2 >= 0 && j2 < pts.length && (m2 = Math.min(m2, hs2[j2]));
    }
    run = Math.min(run, m2 - 1.15), level[i2] = S18.home ? 0 : Math.max(0.2, run);
  }
  let pts_2 = pts;
  ({ pts, level } = canalThroughGates(S18, pts, level, (n_b, n_w) => ctx.claimed(n_b, n_w, w2 / 2 + 2) || kept(n_b, n_w, w2 / 2 + 3))), T.addCanal("canal_" + p2.id, pts, w2, level);
  let c4 = { pts, w: w2, level, paveSegs: [] };
  for (let i2_2 = 0; i2_2 < pts_2.length - 1; i2_2++) Math.hypot(pts_2[i2_2][0] - cx, pts_2[i2_2][1] - cz) < Rw - 2 && c4.paveSegs.push({ ax: pts_2[i2_2][0], az: pts_2[i2_2][1], bx: pts_2[i2_2 + 1][0], bz: pts_2[i2_2 + 1][1], w: w2 + 5 });
  return c4.pave = c4.paveSegs[0] || { x: cx, z: cz, r: 0 }, S18.canal = c4, c4;
}
function planCanalWorks(n_t, n_e, n_a, n_o, n_s) {
  let n_n = n_t.g, n_r = n_e.cx, n_i = n_e.cz, n_l = [], n_c = (n_f, n_d, n_u, n_p, n_m, n_g, n_y) => {
    let n_b = segX(n_f, n_d, n_u, n_p, n_a.pts[n_y][0], n_a.pts[n_y][1], n_a.pts[n_y + 1][0], n_a.pts[n_y + 1][1]);
    if (!n_b) return null;
    let n_w = [n_f + (n_u - n_f) * n_b[0], n_d + (n_p - n_d) * n_b[0]];
    if (n_l.some((n_L) => Math.hypot(n_L.x - n_w[0], n_L.z - n_w[1]) < 14)) return null;
    let n_x = Math.hypot(n_u - n_f, n_p - n_d), n_k = (n_u - n_f) / n_x, n_v = (n_p - n_d) / n_x, n_M = n_a.pts[n_y + 1][0] - n_a.pts[n_y][0], n_E = n_a.pts[n_y + 1][1] - n_a.pts[n_y][1], n_T = Math.hypot(n_M, n_E) || 1, n_z = Math.abs(n_k * n_E / n_T - n_v * n_M / n_T), n__ = Math.min(24, n_a.w / Math.max(0.45, n_z) + 7), n_S = { x: n_w[0], z: n_w[1], ux: n_k, uz: n_v, len: n__, w: Math.min(n_m, 5.5), level: n_g, sin: Math.max(0.45, n_z) };
    return n_l.push(n_S), n_S;
  };
  for (let n_f_2 of n_o) {
    let n_d_2 = n_f_2.ok.length, n_u_2 = !!(n_f_2.ring || n_f_2.wallLane), n_p_2 = (n_m_2) => n_u_2 ? n_f_2.ok[(n_m_2 % n_d_2 + n_d_2) % n_d_2] : n_m_2 >= 0 && n_m_2 < n_d_2 && n_f_2.ok[n_m_2];
    for (let n_m_3 = 0; n_m_3 < n_f_2.pts.length - 1; n_m_3++) {
      let [n_g_2, n_y_2] = n_f_2.pts[n_m_3], [n_b_2, n_w_2] = n_f_2.pts[n_m_3 + 1], n_x_2 = 0, n_k_2 = 0;
      for (let n_v_2 = 0; n_v_2 <= 2 && !n_x_2; n_v_2++) n_p_2(n_m_3 - n_v_2) && (n_x_2 = n_v_2 || 0.5);
      for (let n_v_3 = 0; n_v_3 <= 2 && !n_k_2; n_v_3++) n_p_2(n_m_3 + n_v_3) && (n_k_2 = n_v_3 || 0.5);
      if (!(!n_x_2 || !n_k_2)) for (let n_v_4 = 0; n_v_4 < n_a.pts.length - 1; n_v_4++) {
        let n_M_2 = segX(n_g_2, n_y_2, n_b_2, n_w_2, n_a.pts[n_v_4][0], n_a.pts[n_v_4][1], n_a.pts[n_v_4 + 1][0], n_a.pts[n_v_4 + 1][1]);
        if (!(!n_M_2 || Math.hypot(n_g_2 + (n_b_2 - n_g_2) * n_M_2[0] - n_r, n_y_2 + (n_w_2 - n_y_2) * n_M_2[0] - n_i) > n_e.Rw - 3) && n_c(n_g_2, n_y_2, n_b_2, n_w_2, n_f_2.w, n_a.level[n_v_4], n_v_4)) for (let n_E_2 = n_m_3 - Math.floor(n_x_2); n_E_2 <= n_m_3 + Math.floor(n_k_2); n_E_2++) {
          let n_T_2 = n_u_2 ? (n_E_2 % n_d_2 + n_d_2) % n_d_2 : n_E_2;
          if (n_T_2 < 0 || n_T_2 >= n_d_2 || n_f_2.ok[n_T_2]) continue;
          let [n_z_2, n___2] = n_f_2.pts[n_T_2], [n_S_2, n_L_2] = n_f_2.pts[n_T_2 + 1];
          T.addPave({ ax: n_z_2, az: n___2, bx: n_S_2, bz: n_L_2, w: n_f_2.w });
        }
      }
    }
  }
  for (let n_f_3 of T.roads) for (let n_d_3 = 0; n_d_3 < n_f_3.pts.length - 1; n_d_3++) {
    let [n_u_3, n_p_3] = n_f_3.pts[n_d_3], [n_m_4, n_g_3] = n_f_3.pts[n_d_3 + 1];
    if (!(Math.min(Math.hypot(n_u_3 - n_r, n_p_3 - n_i), Math.hypot(n_m_4 - n_r, n_g_3 - n_i)) > n_e.Rw * 1.4)) for (let n_y_3 = 0; n_y_3 < n_a.pts.length - 1; n_y_3++) n_c(n_u_3, n_p_3, n_m_4, n_g_3, 6.5, n_a.level[n_y_3], n_y_3);
  }
  for (let n_f_4 of n_l) {
    let n_d_4 = T.heightAt(n_f_4.x - n_f_4.ux * n_f_4.len / 2, n_f_4.z - n_f_4.uz * n_f_4.len / 2), n_u_4 = T.heightAt(n_f_4.x + n_f_4.ux * n_f_4.len / 2, n_f_4.z + n_f_4.uz * n_f_4.len / 2);
    addBridge(n_t, n_e, n_f_4.x, n_f_4.z, n_f_4.ux, n_f_4.uz, n_f_4.len, n_f_4.w, n_d_4, n_u_4, Math.max(0.5, n_f_4.level + 1.9 - (n_d_4 + n_u_4) / 2), Math.min(n_d_4, n_u_4) - n_f_4.level + 2.2, (n_a.w / 2 + 0.4) / n_f_4.sin + (n_f_4.w / 2 + 1.25 + PR.BRIDGE_APRON.side) * Math.sqrt(1 - n_f_4.sin * n_f_4.sin) / n_f_4.sin);
  }
  let n_h = PR.WATER_GATE;
  for (let n_f_5 of n_e.waterGates || []) {
    let n_d_5 = (n_g_4, n_y_4) => [n_f_5.x + n_f_5.ox * n_g_4 + n_f_5.lx * n_y_4, n_f_5.z + n_f_5.oz * n_g_4 + n_f_5.lz * n_y_4], n_u_5 = Math.atan2(n_f_5.ox, n_f_5.oz), [n_p_4, n_m_5] = n_d_5(n_h.bridge, 0);
    addBridge(n_t, n_e, n_p_4, n_m_5, n_f_5.lx, n_f_5.lz, (n_h.wa + n_h.quay) * 2 - 0.8, n_h.bridgeW, n_f_5.y, n_f_5.y, n_h.rise, n_f_5.y - n_f_5.lv + 2.2, null, 1.5), n_f_5.bridge = n_e.lots[n_e.lots.length - 1];
    for (let n_g_5 of [-1, 1]) {
      let n_y_5 = (n_h.wa + n_h.pout + 0.5) / 2, [n_b_3, n_w_3] = n_d_5(-n_f_5.bin, n_g_5 * n_y_5), [n_x_3, n_k_3] = n_d_5(n_h.bank, n_g_5 * n_y_5);
      T.addPave({ ax: n_b_3, az: n_w_3, bx: n_x_3, bz: n_k_3, w: n_h.pout + 0.5 - n_h.wa });
      let n_v_5 = n_h.wa - 0.15 + (n_h.quay + 0.15) / 2, [n_M_3, n_E_3] = n_d_5((n_h.bank - n_f_5.bin) / 2, n_g_5 * n_v_5);
      T.addDeck({ x: n_M_3, z: n_E_3, hw: (n_h.quay + 0.15) / 2, hd: (n_h.bank + n_f_5.bin) / 2, rot: -n_u_5, y: () => n_f_5.y + n_h.curb });
      let [n_T_3, n_z_3] = n_d_5(n_h.D, n_g_5 * (n_h.pin + n_h.pout) / 2);
      (n_t.exitWays ||= []).push({ x: n_T_3, z: n_z_3, ux: n_f_5.ox, uz: n_f_5.oz });
    }
  }
  for (let n_f_6 = 0; n_f_6 < n_a.pts.length - 1; n_f_6++) {
    let [n_d_6, n_u_6] = n_a.pts[n_f_6], [n_p_5, n_m_6] = n_a.pts[n_f_6 + 1], n_g_6 = Math.hypot(n_p_5 - n_d_6, n_m_6 - n_u_6), n_y_6 = (n_p_5 - n_d_6) / n_g_6, n_b_4 = (n_m_6 - n_u_6) / n_g_6, n_w_4 = (n_d_6 + n_p_5) / 2, n_x_4 = (n_u_6 + n_m_6) / 2;
    if (!(Math.hypot(n_w_4 - n_r, n_x_4 - n_i) > n_e.Rw - 4)) for (let n_k_4 of [1, -1]) {
      let n_v_6 = n_w_4 - n_b_4 * (n_a.w / 2 + 0.15) * n_k_4, n_M_4 = n_x_4 + n_y_6 * (n_a.w / 2 + 0.15) * n_k_4;
      n_l.some((n_E_4) => Math.hypot(n_E_4.x - n_v_6, n_E_4.z - n_M_4) < n_E_4.len / 2 + 1) || (n_e.waterGates || []).some((n_E_5) => Math.abs((n_v_6 - n_E_5.x) * n_E_5.ox + (n_M_4 - n_E_5.z) * n_E_5.oz) < ((n_v_6 - n_E_5.x) * n_E_5.ox + (n_M_4 - n_E_5.z) * n_E_5.oz < 0 ? n_E_5.bin : n_h.bank) && Math.abs((n_v_6 - n_E_5.x) * n_E_5.lx + (n_M_4 - n_E_5.z) * n_E_5.lz) < n_h.hw) || addLot(n_t, n_e, { type: "quay", args: [Math.round(n_g_6 + 1), 3], x: n_v_6, z: n_M_4, ry: ryAlong(n_b_4 * n_k_4, -n_y_6 * n_k_4), rad: 1, noPad: true, noReserve: true, noCol: true, cost: COST.quay });
    }
  }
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
function addBridge(ctx, S18, x2, z2, ux, uz, len2, w2, hA, hB, rise, depth, pl2, apron) {
  let ry = ryAlong(ux, uz), L66 = +len2.toFixed(1), a3 = [L66, +w2.toFixed(1), +hA.toFixed(2), +hB.toFixed(2), +rise.toFixed(2), +Math.max(3, depth).toFixed(1)], P18 = pl2 != null && pl2 < L66 / 2 - 0.05 ? +pl2.toFixed(2) : null;
  P18 != null && a3.push(P18), apron != null && (P18 == null && a3.push(L66 / 2), a3.push(apron));
  let lot = addLot(ctx, S18, { type: "stoneBridge", args: a3, x: x2, z: z2, y: 0, ry, rad: 3, noPad: true, noReserve: true, cost: COST.stoneBridge });
  if (P18 == null) T.addDeck({ x: x2, z: z2, hw: a3[1] / 2 + 0.3, hd: L66 / 2, rot: -ry, y: (lz2) => deckY(L66, a3[2], a3[3], a3[4], lz2) });
  else {
    let Wo2 = a3[1] / 2 + 1.25, SD = PR.BRIDGE_APRON.side;
    T.addDeck({ x: x2, z: z2, hw: Wo2 + SD, hd: L66 / 2, rot: -ry, y: (lz2_2, lx2) => Math.abs(lz2_2) > P18 ? deckY(L66, a3[2], a3[3], a3[4], lz2_2, P18) - PR.BRIDGE_APRON.k * Math.max(0, Math.abs(lx2) - Wo2) : Math.abs(lx2) <= a3[1] / 2 + 0.3 ? deckY(L66, a3[2], a3[3], a3[4], lz2_2, P18) : null });
  }
  let AL = apron ?? PR.BRIDGE_APRON.len;
  for (let e2 of AL > 0 ? [-1, 1] : []) {
    let y0 = deckY(L66, a3[2], a3[3], a3[4], e2 * L66 / 2, P18 ?? L66 / 2);
    T.addDeck({ x: x2 + ux * e2 * (L66 / 2 + AL / 2), z: z2 + uz * e2 * (L66 / 2 + AL / 2), hw: a3[1] / 2 + (P18 == null ? 0.75 : 1.25), hd: AL / 2, rot: -ry, y: (lz2_3) => PR.bridgeApronY(y0, Math.max(0, Math.min(AL, AL / 2 + e2 * lz2_3))) });
  }
  for (let d2 = -L66 / 2; d2 <= L66 / 2; d2 += 3) ctx.addLot({ x: x2 + ux * d2, z: z2 + uz * d2, rad: a3[1] / 2 + 0.5, type: "bridge-block" });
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
// caves2 (Roy 19.11: "there is no reason to make caves under level 15"): online, a plain cave whose level would be under
// CAVES_MIN is not made. Its place is still taken (an unseen stub keeps the same spacing, numbering and random draws), so
// every other cave keeps its spot, id and seed. g.cavesSkipped lists the ones left out. The campaign keeps all its caves.
export const CAVES_MIN = 15;
function planCaves(ctx) {
  let g6 = ctx.g, R10 = PR.rng(5151), H7 = T.HALF, B11 = T.B, skipped = [];
  g6.caves = []; g6.cavesSkipped = skipped;
  let free3 = (x2, z2, road, gap2) => {
    if (!T.inWorld(x2, z2) || T.coastDist(x2, z2) < 45 || T.roadAt(x2, z2) < road || T.placeList.some((p2) => p2.kind !== "sea" && Math.hypot(p2.x - x2, p2.z - z2) < p2.r + 90) || ctx.claimed(x2, z2, 20) || ctx.hitsLot(x2, z2, 12, 10) || g6.caves.some((c4) => Math.hypot(c4.x - x2, c4.z - z2) < gap2) || skipped.some((c4) => Math.hypot(c4.x - x2, c4.z - z2) < gap2)) return null;
    let h3 = T.heightAt(x2, z2);
    if (h3 < 2.5) return null;
    let b3 = T.biomeAt(x2, z2, h3, 0, T.coastDist(x2, z2));
    return CAVE_BIOMES.has(b3) && groundOK(x2, z2, 4.5, 3.5) ? b3 : null;
  }, hillFor = (x2_2, z2_2, ry, reach2 = 16) => {
    let base3 = T.heightAt(x2_2, z2_2);
    for (let u2 of [-2.5, 0, 2.5]) for (let w2 of [4.5, 7, 10]) {
      let [dx, dz] = turn(u2, w2, ry);
      if (T.heightAt(x2_2 + dx, z2_2 + dz) - base3 > 1.2) return null;
    }
    let hp = base3;
    for (let w2_2 = 4.4; w2_2 <= reach2; w2_2++) {
      let [dx_2, dz_2] = turn(0, w2_2, ry), h3_2 = T.heightAt(x2_2 + dx_2, z2_2 + dz_2);
      if (hp - h3_2 > 0.7 || base3 - h3_2 > (w2_2 - 3.4) * 0.45 + 0.5) return null;
      hp = h3_2;
    }
    for (let k3 of [1, 0.75]) {
      let Rh2 = (14 + T.hash2(x2_2, z2_2) * 5) * k3, back6 = Rh2 * 0.5, [bx2, bz] = turn(0, -back6, ry), rise = Math.max(0, T.heightAt(x2_2 + bx2, z2_2 + bz) - base3), ok = true;
      for (let u2_2 = -Rh2 * 1.3; u2_2 <= Rh2 * 1.3 && ok; u2_2 += 3.5) for (let w2_3 = -back6 - Rh2; w2_3 <= 3 && ok; w2_3 += 3.5) {
        if (Math.hypot(u2_2 / (Rh2 * 1.3), (w2_3 + back6) / Rh2) > 1.05) continue;
        let [dx_3, dz_3] = turn(u2_2, w2_3, ry), px12 = x2_2 + dx_3, pz = z2_2 + dz_3;
        (!T.inWorld(px12, pz) || T.waterLevelAt(px12, pz) > 0.01 || T.coastDist(px12, pz) < 14 || T.roadAt(px12, pz) < 6 || T.deckAt(px12, pz, true) != null || T.placeList.some((p2_2) => p2_2.kind !== "sea" && Math.hypot(p2_2.x - px12, p2_2.z - pz) < p2_2.r + 25) || ctx.claimed(px12, pz, 2) || ctx.hitsLot(px12, pz, 1, 1)) && (ok = false);
      }
      if (ok) return { base: base3, H: Math.max(3.5, Math.min(11, (8.5 + T.hash2(z2_2, x2_2) * 3) * k3 - rise * 0.7)), Rh: Rh2 };
    }
    return null;
  }, make = (x2_3, z2_3, ry_2, variant, lots, road_2, hill, o2 = {}) => {
    let n3 = g6.caves.length + skipped.length, S18 = o2.S || 1, seed = o2.seed ?? 100 + n3 * 7, id2 = o2.id || "cave" + n3, [fx4, fz] = turn(0, 3.3 * S18, ry_2);
    if (isOnline() && !o2.den && !o2.minLv && g6.mdb) { // (a plain cave: its level as its sign would show it)
      let [mx0, mz0] = turn(0, 3.4, ry_2), stub = { id: id2, x: x2_3 + mx0, z: z2_3 + mz0, seed, variant, minLv: 0 }, lv0 = 99;
      try { lv0 = g6.mdb.caveConfig(stub, g6.stage).recommendedLevel; } catch { /* (no level: keep it) */ }
      if (lv0 < CAVES_MIN) { stub.level = lv0; skipped.push(stub); return stub; }
    }
    {
      let [bx2_2, bz_2] = turn(0, -2 * (S18 - 1), ry_2);
      T.addCaveHill(x2_3 + bx2_2, z2_3 + bz_2, ry_2, hill.H, hill.Rh);
    }
    T.addFlat(x2_3 + fx4, z2_3 + fz, 2.8 * S18, 6 * S18, hill.base);
    {
      let [hx, hz] = turn(0, -hill.Rh * 0.5, ry_2);
      ctx.addLot({ x: x2_3 + hx, z: z2_3 + hz, rad: hill.Rh * 0.9, type: "hill" });
    }
    lots.unshift(addLot(ctx, null, { type: "cave", args: [variant, seed], x: x2_3, z: z2_3, y: hill.base, ry: ry_2, rad: 5.5 * S18, s: S18, lampR: 10 * S18, lampI: S18 > 1 ? 4 : void 0, noPad: true, cost: COST.cave * S18 })), addFeature(g6, id2, lots, { r: 115 + 40 * (S18 - 1) });
    let [mx, mz] = turn(0, S18 > 1 ? 1.5 * S18 + 4 : 3.4, ry_2), [ix, iz] = turn(0, S18 > 1 ? 1.5 * S18 + 1.2 : 3.4, ry_2), c4_2 = { id: id2, x: x2_3 + mx, z: z2_3 + mz, face: ry_2, seed, variant, level: 0, kind: "tunnel", name: o2.name || L("מערה", "Cave"), road: road_2, den: !!o2.den, S: S18, minLv: o2.minLv || 0 };
    return g6.caves.push(c4_2), g6.addInteract({ pos: { x: x2_3 + ix, z: z2_3 + iz }, r: S18 > 1 ? 4.6 : 2.6, h: 2.4 * S18, kind: "quiet", door: o2.door || c4_2.name, label: o2.label || (o2.den ? L("להיכנס למאורה", "Enter the den") : L("להיכנס למערה", "Enter the cave")), cond: () => !g6.world.realm && !!g6.interiors, onUse: o2.enter ? () => o2.enter(c4_2) : () => {
      c4_2.level = g6.mdb && !c4_2.den ? g6.mdb.caveConfig(c4_2, g6.stage).recommendedLevel : Math.max(1, o2.minLv || 0, Math.round(monsterLevelAt(c4_2.x, c4_2.z))), g6.interiors.enterCave(c4_2);
    } }), c4_2;
  };
  planDen(ctx, free3, make);
  for (let road_3 of T.roads) {
    let P18 = road_3.pts, run = 0, next = 220 + R10() * 300;
    for (let i2 = 1; i2 < P18.length - 1; i2++) {
      if (run += Math.hypot(P18[i2][0] - P18[i2 - 1][0], P18[i2][1] - P18[i2 - 1][1]), run < next) continue;
      let ux = P18[i2 + 1][0] - P18[i2 - 1][0], uz = P18[i2 + 1][1] - P18[i2 - 1][1], ul2 = Math.hypot(ux, uz) || 1, nx = -uz / ul2, nz2 = ux / ul2, c4_3 = null;
      for (let d2 of [14, 18, 23, 28]) {
        for (let side of R10() < 0.5 ? [1, -1] : [-1, 1]) {
          let x2_4 = P18[i2][0] + nx * d2 * side, z2_4 = P18[i2][1] + nz2 * d2 * side, b3_2 = free3(x2_4, z2_4, 11, 360);
          if (b3_2 == null) continue;
          let ry_3 = faceTo(x2_4, z2_4, P18[i2][0], P18[i2][1]), hill_2 = hillFor(x2_4, z2_4, ry_3, d2 - 2.5);
          if (!hill_2) continue;
          let vx = P18[i2][0] + nx * 6.5 * side, vz = P18[i2][1] + nz2 * 6.5 * side, lots_2 = [];
          fits(ctx, vx, vz, 0.8, { road: 2.2, step: 3 }) && lots_2.push(addLot(ctx, null, { type: "caveMarker", args: [i2 % 5], x: vx, z: vz, ry: faceTo(vx, vz, P18[i2][0], P18[i2][1]), rad: 0.9, lampR: 9, lampI: 1.8, noPad: true })), c4_3 = make(x2_4, z2_4, ry_3, b3_2 === B11.DARK || b3_2 === B11.VOLCANIC || b3_2 === B11.HEROES ? 3 : R10() < 0.35 ? 2 : 0, lots_2, true, hill_2);
          break;
        }
        if (c4_3) break;
      }
      c4_3 ? (run = 0, next = 470 + R10() * 260) : next = run + 60;
    }
  }
  let CELL9 = 760;
  for (let gx = -H7 + CELL9 / 2; gx < H7; gx += CELL9) for (let gz = -H7 + CELL9 / 2; gz < H7; gz += CELL9) {
    let best = null;
    for (let tries = 0; tries < 10; tries++) {
      let x3 = gx + (R10() - 0.5) * CELL9 * 0.85, z3 = gz + (R10() - 0.5) * CELL9 * 0.85, b4 = free3(x3, z3, 30, 300);
      if (b4 == null) continue;
      let e2 = 6, gx2 = T.heightAt(x3 + e2, z3) - T.heightAt(x3 - e2, z3), gz2 = T.heightAt(x3, z3 + e2) - T.heightAt(x3, z3 - e2), ry2 = Math.hypot(gx2, gz2) > 0.2 ? Math.atan2(-gx2, -gz2) : R10() * TAU, hill2 = hillFor(x3, z3, ry2);
      if (!hill2) continue;
      let rug = T.ruggedAt(x3, z3);
      if ((!best || rug > best.rug) && (best = { x: x3, z: z3, b: b4, rug, ry: ry2, hill: hill2 }), rug > 0.35) break;
    }
    if (!best) continue;
    let { x: x2_5, z: z2_5, b: b3_3, ry: ry_4, hill: hill_3 } = best;
    make(x2_5, z2_5, ry_4, b3_3 === B11.DARK || b3_3 === B11.VOLCANIC || b3_3 === B11.HEROES ? 3 : b3_3 === B11.PINE || b3_3 === B11.FOREST ? R10() < 0.6 ? 1 : 0 : R10() < 0.3 ? 2 : 0, [], false, hill_3);
  }
  return g6.planBossCaves?.({ ctx, free: free3, make, addLot: addLot, turn: turn, groundOK: groundOK }), g6.caves.length;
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
  let g6 = ctx.g, R10 = PR.rng(7373), CELL9 = 2e3, H7 = T.HALF, B11 = T.B;
  g6.vistas = [];
  let R0 = T.roads[0], idx = (p2) => {
    let bi3 = 0, bd2 = 1 / 0;
    return R0.pts.forEach((q6, i2) => {
      let d2 = Math.hypot(q6[0] - p2.x, q6[1] - p2.z);
      d2 < bd2 && (bd2 = d2, bi3 = i2);
    }), bi3;
  }, ti3 = idx(T.PLACES.temple), hi3 = idx(T.PLACES.heroes);
  e: for (let f3 of [0.5, 0.42, 0.58, 0.34, 0.66]) {
    let m2 = Math.round(ti3 + (hi3 - ti3) * f3), a3 = R0.pts[Math.min(R0.pts.length - 1, m2 + 2)], b3 = R0.pts[Math.max(0, m2 - 2)], ux = a3[0] - b3[0], uz = a3[1] - b3[1], ul2 = Math.hypot(ux, uz) || 1;
    for (let side of [1, -1]) for (let dd2 of [115, 130, 100, 145]) {
      let x2 = R0.pts[m2][0] - uz / ul2 * dd2 * side, z2 = R0.pts[m2][1] + ux / ul2 * dd2 * side;
      if (!T.inWorld(x2, z2) || T.coastDist(x2, z2) < 40 || T.roadAt(x2, z2) < 60 || T.heightAt(x2, z2) < 2.5 || ctx.claimed(x2, z2, 30) || ctx.hitsLot(x2, z2, 18, 14) || !groundOK(x2, z2, 9, 3)) continue;
      let ry = Math.atan2(R0.pts[m2][0] - x2, R0.pts[m2][1] - z2), id2 = "vista_road", lots = [];
      for (let [type, rad2, d2_2, da2] of VISTA_PARTS.caravan) {
        let px12 = x2 + Math.sin(ry + da2) * d2_2, pz = z2 + Math.cos(ry + da2) * d2_2;
        d2_2 && !fits(ctx, px12, pz, rad2, { step: 3, road: 4 }) || lots.push(addLot(ctx, null, { type, args: type === "campfire" ? [] : [1], x: px12, z: pz, ry: ry + Math.PI + da2, rad: rad2, lampR: 12 }));
      }
      addFeature(g6, id2, lots, { r: 120 }), g6.vistas.push({ id: id2, kind: "caravan", x: x2, z: z2, ry, n: 99, story: true, roadIdx: m2 });
      break e;
    }
  }
  for (let gx = -H7 + CELL9 / 2; gx < H7; gx += CELL9) for (let gz = -H7 + CELL9 / 2; gz < H7; gz += CELL9) for (let tries = 0; tries < 8; tries++) {
    let x2_2 = gx + (R10() - 0.5) * CELL9 * 0.75, z2_2 = gz + (R10() - 0.5) * CELL9 * 0.75;
    if (!T.inWorld(x2_2, z2_2) || T.coastDist(x2_2, z2_2) < 50 || T.roadAt(x2_2, z2_2) < 60 || T.placeList.some((p2_2) => Math.hypot(p2_2.x - x2_2, p2_2.z - z2_2) < p2_2.r + 160) || ctx.claimed(x2_2, z2_2, 30) || ctx.hitsLot(x2_2, z2_2, 18, 14) || (g6.caves || []).some((c4) => Math.hypot(c4.x - x2_2, c4.z - z2_2) < 120)) continue;
    let h3 = T.heightAt(x2_2, z2_2);
    if (h3 < 2.5) continue;
    let b3_2 = T.biomeAt(x2_2, z2_2, h3, 0, T.coastDist(x2_2, z2_2));
    if (b3_2 === B11.GARDEN || b3_2 === B11.BEACH || b3_2 === B11.SNOW && R10() < 0.5 || !groundOK(x2_2, z2_2, 9, 3)) continue;
    let n3 = g6.vistas.length, kind2 = vistaKind(b3_2, n3), ry_2 = R10() * TAU, id2_2 = "vista" + n3, lots_2 = [];
    for (let [type_2, rad2_2, dd2_2, da2_2] of VISTA_PARTS[kind2]) {
      let px12_2 = x2_2 + Math.sin(ry_2 + da2_2) * dd2_2, pz_2 = z2_2 + Math.cos(ry_2 + da2_2) * dd2_2;
      if (dd2_2 && !fits(ctx, px12_2, pz_2, rad2_2, { step: 3, road: 4 })) continue;
      let args = type_2 === "fence" ? [4, n3] : type_2 === "campfire" ? [] : [n3 % 3];
      lots_2.push(addLot(ctx, null, { type: type_2, args, x: px12_2, z: pz_2, ry: type_2 === "fence" ? ry_2 + da2_2 + Math.PI / 2 : ry_2 + Math.PI + da2_2 + (R10() - 0.5) * 0.5, rad: rad2_2, lampR: 12 }));
    }
    addFeature(g6, id2_2, lots_2, { r: 120 }), g6.vistas.push({ id: id2_2, kind: kind2, x: x2_2, z: z2_2, ry: ry_2, n: n3 });
    break;
  }
  return g6.vistas.length;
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
        p.root.visible = (!c.hidden || c.revealed || c.opened) && !c.mimicAway; // (mimicAway: the Cowardly Mimic has it, mimic.js)
      },
      onDispose: () => { c.prop = null; } };
    c.lot = lot;
    g.world.chunks?.reserve?.(o.x, o.z, 2);
    c.feature = addFeature(g, 'chest_' + o.id, [lot], { r: 95 });
    c.interact = g.addInteract({
      pos: { x: o.x, z: o.z }, r: 2.3, h: 1.9, label: TX.open, kind: o.kind || (o.quest ? 'quest' : undefined),
      cond: () => !c.opened && (!c.hidden || c.revealed) && !c.mimicAway,
      onUse: () => openIt(c),
    });
    chests.push(c);
    return c;
  };
  const alive = (c) => c.foes.some((e) => !e.dead && g.enemies.includes(e));
  function openIt(c) {
    if (c.opened || c.opening) return;
    if (!c.guardsDone && alive(c)) { g.S?.toast?.(LOCKED, 2600); g.S?.sfx?.('clang'); return; }
    const give = () => {
      c.opened = true; c.opening = false; g.flags['chest_' + c.id] = true;
      if (!c.items || !c.items.length) g.S?.toast?.(TX.chestEmpty, 2200);
      for (const [id, n] of c.items || []) g.give?.(id, n || 1);
      g.removeInteract(c.interact);
      c.onOpen?.(c);
      g.autosave?.();
    };
    // the Cowardly Mimic (Roy 19.11, mimic.js): a chest that rolled the Mimic runs away instead; caught, `give` pays, once
    if (g.mimic?.groundChest(c, give)) return;
    c.opening = true; g.S?.sfx?.('chest');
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
const TRADE_WHERE = { weaponsmith: L("כלי נשק, ליד הנפחייה. קונה גם שלל.", "Weapons, by the forge. Buys loot too."), weaponsmithSquare: L("כלי נשק, בכיכר. קונה גם שלל.", "Weapons, on the square. Buys loot too."), armourer: L("שריון, קסדות, קמעות ומגפיים, בשוק.", "Armour, helms, amulets and boots, at the market."), trader: L("דברים נדירים תמורת שרידים, בקצה השוק.", "Rare things for relics, at the end of the market."), priest: isOnline() ? L("כישורים ושיקויים, ליד המקדשון.", "Skills and draughts, by the shrine.") : L("שיקויים, ליד המקדשון.", "Draughts, by the shrine."), alchemist: L("מאחד שלושה פריטים זהים לאחד מעולה יותר, בכיכר.", "Fuses three of a kind into one finer, on the square."), temple: isOnline() ? L("כישורים ושיקויים, בתוך המקדש.", "Skills and draughts, inside the temple.") : L("שיקויים, בתוך המקדש.", "Draughts, inside the temple."), crafter: L("יוצרת ציוד מחומרים של מפלצות חזקות, ליד הנפחייה.", "Crafts gear from the materials of strong monsters, by the forge."), crafterSquare: L("יוצרת ציוד מחומרים של מפלצות חזקות, בכיכר.", "Crafts gear from the materials of strong monsters, on the square."), weaponsmithRow: L("כלי נשק, בכיכר השוק. קונה גם שלל.", "Weapons, in the market square. Buys loot too."), armourerRow: L("שריון, קסדות, קמעות ומגפיים, בכיכר השוק.", "Armour, helms, amulets and boots, in the market square."), traderRow: L("דברים נדירים תמורת שרידים, בכיכר השוק.", "Rare things for relics, in the market square."), alchemistRow: L("מאחד שלושה פריטים זהים לאחד מעולה יותר, בכיכר השוק.", "Fuses three of a kind into one finer, in the market square."), crafterRow: L("יוצרת ציוד מחומרים של מפלצות חזקות, בכיכר השוק.", "Crafts gear from the materials of strong monsters, in the market square.") };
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
    isOnline() ? ['הכוהן בפנים, אם את צריכה כישורים. כאן בחוץ שומרים על האש.', 'The priest is inside, if you need skills. Out here we keep the fire.'] : ['הכוהן בפנים, אם את צריכה שיקויים. כאן בחוץ שומרים על האש.', 'The priest is inside, if you need draughts. Out here we keep the fire.'],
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
  // dmg155 (Roy 13.11: "cut the number of people in half (in the cities), it makes the game harder"): campaign and online (online
  // after the cut above), every second plain villager after the first is dropped: half of them. Every role with a function
  // (trades, keepers, guards, quest givers, the elder) is untouched, and the rest keep their seeds and ids
  { let j = 0; S.folk = S.folk.filter((f) => f.role !== 'villager' || j++ % 2 === 0); }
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
    a.say = !!(npc.talking && g.ui?._adv && g.ui.speaker === npc.key); // (Roy 27.11: the face talks while the line is on screen, models.js talkFace)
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
      // stutter2711 (Roy 27.11, hitches in the temple where she buys her first skill): inside a realm (a town's temple) the town's
      // people are kept, out of sight and asleep (the distance below), instead of all let go and built again one a frame
      // (10-50 ms each) the moment she walks out. ?realmkeep=0: as before
      for (const S of this.towns) {
        if (inRealm && CK.REALMKEEP) break;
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
export function registerPOIs(g6) {
  validateArchetypes(LINES);
  let t02 = performance.now();
  g6.waystones = g6.waystones || [], g6.docks = g6.docks || [], g6.villagers = g6.villagers || /* @__PURE__ */ new Map(), g6.hiddenMarks = g6.hiddenMarks || [], g6.landmarks = g6.landmarks || {}, g6.claims = g6.claims || [], g6.flags = g6.flags || {}, registerScenery(g6), WS.clear(), FEATURES.length = 0;
  let ctx = new Ctx(g6), chestTick = chestApi(g6);
  g6.wakeWaystone = (id2, quiet = false) => {
    let ws2 = WS.get(id2);
    return ws2 && wakeStone(g6, ws2, quiet), ws2 || null;
  };
  let towns = T.placeList.filter((p2) => SETTLE.has(p2.kind)).sort((a3, b3) => b3.r - a3.r).map((p2_2) => planSettlement(ctx, p2_2)), tTowns = performance.now() - t02, LM = ["library", "omphalos", "labyrinth", "olympus", "hesperides", "gorgon", "noreturn", "whirlpool", "temple", "heroes", "acheron"];
  for (let S18 of towns) {
    clusterFeatures(g6, "town_" + S18.id, S18.lots.filter((l2) => l2 !== S18.dockLot), 8), S18.dockLot && addFeature(g6, "dock_" + S18.id, [S18.dockLot], { r: 110 }), S18.high.length && addFeature(g6, S18.id === "athenai" ? "acropolis" : "high_" + S18.id, S18.high, { r: 260 });
    let best = null, bd2 = 2800;
    for (let id2_2 of LM) {
      let q6 = T.PLACES[id2_2];
      if (!q6) continue;
      let d2 = Math.hypot(q6.x - S18.cx, q6.z - S18.cz);
      d2 < bd2 && (bd2 = d2, best = id2_2);
    }
    S18.landmark = best;
  }
  for (let id2_3 of Object.keys(LANDMARKS)) planLandmark(ctx, id2_3);
  planGorgon(ctx), planNoReturn(ctx);
  let wp = T.PLACES.whirlpool;
  if (wp) {
    let lot = addLot(ctx, null, { type: "whirlpool", args: [], x: wp.x, z: wp.z, ry: 0, y: 0, rad: 8, noPad: true, noReserve: true, noCol: true });
    g6.landmarks.whirlpool = { id: "whirlpool", x: wp.x, z: wp.z, type: "whirlpool", prop: null, lot }, lot.onBuild = (p2_3) => {
      g6.landmarks.whirlpool.prop = p2_3;
    }, lot.onDispose = () => {
      g6.landmarks.whirlpool.prop = null;
    }, addFeature(g6, "lm_whirlpool", [lot], { r: 140 });
  }
  planRoadBridges(ctx);
  for (let S18_2 of towns) if (S18_2.templeDoor) {
    let pf = S18_2.folk.find((f3) => f3.role === "priest"), d2_2 = S18_2.templeDoor, priest = () => [...g6.villagers?.values?.() || []].find((n3) => n3.place === S18_2.id && n3.role === "priest") || (S18_2.priestStub ||= { key: pf ? "tf_" + pf.id : S18_2.id + "_priest", role: "priest", place: S18_2.id, S: S18_2, f: pf, talking: false, anim: { moving: false } });
    g6.addInteract({ pos: { x: d2_2.x, z: d2_2.z }, r: 2.4, h: 3.4, kind: "quiet", door: isOnline() ? L("המקדש (כישורים)", "The temple (skills)", "El templo (habilidades)") : L("המקדש (שיקויים)", "The temple (draughts)", "El templo (pociones)"), label: isOnline() ? L("להיכנס למקדש (כישורים)", "Enter the temple (skills)") : L("להיכנס למקדש (שיקויים)", "Enter the temple (draughts)"), cond: () => !g6.world.realm && !!g6.interiors, onUse: () => g6.interiors.enterTemple({ id: "temple_" + S18_2.id, name: S18_2.p.name, x: d2_2.x, z: d2_2.z, face: d2_2.ry, seed: 1 + hashStr(S18_2.id) % 97, pseed: pf?.seed, tint: tintOf(S18_2), priest: priest() }) });
  }
  planCaves(ctx), planRelics(ctx);
  let nSites = planSites(ctx);
  planVistas(ctx);
  let tFarm0 = performance.now(), crowds = new CK.Crowds(g6), hamlets = planHamlets(ctx, towns);
  g6.poiHamlets = hamlets, g6.poiCrowds = crowds;
  for (let H7 of hamlets) clusterFeatures(g6, H7.id, H7.lots, 8);
  let nFields = 0;
  for (let S18_3 of [...towns, ...hamlets]) {
    let town = !!S18_3.p, rIn = S18_3.Rw ? S18_3.p.r + 6 : town ? S18_3.vR ?? S18_3.r * 0.85 : 19, rOut = rIn + (S18_3.big === 3 ? 140 : S18_3.big === 2 ? 105 : town ? 80 : 60), F3 = { id: S18_3.id, cx: S18_3.cx, cz: S18_3.cz, rIn, rOut, coast: !!S18_3.p?.coast, R: PR.rng(hashStr(S18_3.id) + 211), farms: S18_3.big === 3 ? 4 : town ? 2 : 1, near: !S18_3.Rw };
    planFarmland(ctx, F3), nFields += F3.fields.length;
    for (let l2_2 of F3.lots) l2_2.cost ??= CK.KIT_COST[l2_2.type] ?? COST[l2_2.type] ?? 0.45;
    clusterFeatures(g6, "farm_" + S18_3.id, F3.lots, 8, 140), treeFeatures(g6, "crops_" + S18_3.id, F3.trees, 140);
    let herds = [...F3.herds, ...S18_3.herd ? [S18_3.herd] : []];
    if (herds.length) {
      let f3_2 = { id: "herds_" + S18_3.id, x: S18_3.cx, z: S18_3.cz, r: rOut + 60, build: () => CK.buildHerds(g6, herds) };
      g6.world.addFeature(f3_2), FEATURES.push(f3_2);
    }
    treeFeatures(g6, "green_" + S18_3.id, S18_3.trees, 150), crowds.add(S18_3.id, S18_3.cx, S18_3.cz, S18_3.Rw || S18_3.r, S18_3.crowd.paths, town ? S18_3.plan.crowd : 4, S18_3.crowd.idle), (F3.paths.length || F3.idle.length) && crowds.add("farm_" + S18_3.id, S18_3.cx, S18_3.cz, rOut, F3.paths, Math.min(8, F3.paths.length * 2), F3.idle);
  }
  let tFarm1 = performance.now(), folk = new Townsfolk(g6, towns.concat(templeHouses(g6))), rivers2 = riverIndex();
  g6.poiStats = { ms: Math.round(performance.now() - t02), towns: towns.length, features: FEATURES.length, sites: nSites, waystones: g6.waystones.length, docks: g6.docks.length, hamlets: hamlets.length, fields: nFields, msTowns: Math.round(tTowns), msFarm: Math.round(tFarm1 - tFarm0) }, g6.poiTowns = towns, g6.npcHome = (place2, role2, i2 = 0) => {
    try {
      let S18_4 = towns.find((q6_2) => q6_2.id === place2), f3_3 = S18_4?.folk?.find((x2) => x2.role === role2 && x2.i === i2), h3 = S18_4 && f3_3 && S18_4.spots ? folk.homeSpot({ S: S18_4, role: role2, f: f3_3 }) : null;
      return h3 && h3.x != null ? { x: h3.x, z: h3.z } : null;
    } catch {
      return null;
    }
  }, g6.townAt = (x2_2, z2, pad = 0) => {
    if (g6.world?.realm) return null;
    for (let S18_5 of towns) {
      let dx = x2_2 - S18_5.cx, dz = z2 - S18_5.cz, lim = S18_5.r + 30 + pad;
      if (Math.abs(dx) > lim || Math.abs(dz) > lim) continue;
      let d2_3 = Math.hypot(dx, dz);
      if (!(d2_3 > lim) && d2_3 < (S18_5.rwAt ? S18_5.rwAt(x2_2, z2) + 2 : S18_5.vR ?? S18_5.r * 0.85) + pad) return S18_5;
    }
    return null;
  }, g6.standClear = (S18_6, x2_3, z2_2, gap2 = SPACE) => !keptSpots(S18_6).some((q6_3) => Math.hypot(q6_3.x - x2_3, q6_3.z - z2_2) < gap2) && !(S18_6.reserved || []).some((q6_4) => Math.hypot(q6_4.x - x2_3, q6_4.z - z2_2) < gap2), g6.reserveStand = (S18_7, q6_5, r7 = 2.2) => {
    (S18_7.reserved ||= []).push({ x: q6_5.x, z: q6_5.z }), S18_7.othersT = void 0;
    for (let u2 of S18_7.crowd?.idle || []) {
      let dx_2 = u2.x - q6_5.x, dz_2 = u2.z - q6_5.z, d2_4 = Math.hypot(dx_2, dz_2);
      if (d2_4 < r7) {
        let k3 = d2_4 > 0.01 ? r7 / d2_4 : 0;
        u2.x = q6_5.x + (k3 ? dx_2 * k3 : r7), u2.z = q6_5.z + (k3 ? dz_2 * k3 : 0);
      }
    }
  };
  let ORDER2 = ["weaponsmith", "armourer", "trader", "priest", "alchemist", "crafter"];
  g6.tradeSpots = (S18_8) => S18_8.tradeMarks ||= (S18_8.folk || []).filter((f3_4) => SHOP_ROLES.has(f3_4.role)).sort((a3_2, b3_2) => ORDER2.indexOf(a3_2.role) - ORDER2.indexOf(b3_2.role)).map((f3_5) => {
    let q6_6 = tradeSpot(S18_8, f3_5.role);
    return q6_6 && { role: f3_5.role, x: q6_6.x, z: q6_6.z, name: TRADE_NAME[f3_5.role], text: TRADE_WHERE[q6_6.row ? f3_5.role + "Row" : f3_5.role === "priest" && S18_8.templeDoor ? "temple" : (f3_5.role === "weaponsmith" || f3_5.role === "crafter") && !q6_6.forge ? f3_5.role + "Square" : f3_5.role] };
  }).filter(Boolean);
  let tradeNote = (S18_9) => {
    if (g6.flags.tradesSeen?.[S18_9.id] || g6.cutscene || g6.state !== "play" || !g6.story || g6.story.ch === "prologue" || g6.ui?.modal) return;
    (g6.flags.tradesSeen ||= {})[S18_9.id] = 1;
    let W14 = { weaponsmith: tradeSpot(S18_9, "weaponsmith")?.forge ? L("מוכר הנשק ליד הנפחייה", "the weaponsmith by the forge") : L("מוכר הנשק בכיכר", "the weaponsmith on the square"), armourer: L("השריונאי בשוק", "the armourer at the market"), trader: L("הסוחר הנודד בקצה השוק", "the trader at the end of the market"), priest: S18_9.templeDoor ? L("הכוהן בתוך המקדש", "the priest inside the temple") : L("הכוהן ליד המקדשון", "the priest by the shrine"), alchemist: L("האלכימאי בכיכר", "the alchemist on the square"), crafter: L("האומנית", "the artificer") }, has6 = (r7_2) => S18_9.folk.some((f3_6) => f3_6.role === r7_2), inRow = (r7_3) => !!tradeSpot(S18_9, r7_3)?.row, list = ["weaponsmith", "armourer", "trader", "priest", "alchemist", "crafter"].filter((r7_4) => has6(r7_4) && !inRow(r7_4)).map((r7_5) => t(W14[r7_5])), R0 = ["weaponsmith", "armourer", "trader", "alchemist", "crafter"].filter((r7_6) => has6(r7_6) && inRow(r7_6)).sort((a3_3, b3_3) => tradeSpot(S18_9, a3_3).i - tradeSpot(S18_9, b3_3).i).map((r7_7) => t(TRADE_NAME[r7_7]));
    R0.length && list.unshift(t(L("בכיכר השוק", "in the market square")) + ": " + R0.join(", ")), g6.ui?.toast?.(`<b>${t(S18_9.p.name)}</b>: ${list.join(" · ")}`, 6500);
  }, acc = 0;
  return { towns, sites: ctx.sites, folk, update(dt2) {
    if (!g6.player || !g6.world || (chestTick(dt2), folk.update(dt2), crowds.update(dt2), acc += dt2, acc < 0.5)) return;
    acc = 0;
    let p2_4 = g6.player.pos;
    if (g6.world.realm) {
      g6.inTown = null, g6.nearRiver = false;
      return;
    }
    let town_2 = null;
    for (let S18_10 of towns) if (Math.hypot(p2_4.x - S18_10.cx, p2_4.z - S18_10.cz) < S18_10.r) {
      town_2 = S18_10.id;
      break;
    }
    g6.inTown = town_2, town_2 && tradeNote(towns.find((S18_11) => S18_11.id === town_2)), g6.nearRiver = nearRiver(rivers2, p2_4.x, p2_4.z);
    for (let c4 of g6.caves || []) g6.flags["caveSeen_" + c4.id] || Math.abs(c4.x - p2_4.x) > 55 || Math.abs(c4.z - p2_4.z) > 55 || Math.hypot(c4.x - p2_4.x, c4.z - p2_4.z) > 55 || (g6.flags["caveSeen_" + c4.id] = 1, !g6.cutscene && g6.state === "play" && g6.story?.ch !== "prologue" && g6.ui?.toast?.(t(L("מערה! היא מסומנת במפה.", "A cave! It is on your map.")), 3e3));
  } };
}
