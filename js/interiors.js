// Interiors: places that are maps of their own, swapped in for the overworld the way portals.js swaps in the Underworld.
//   Caves   a procedural tunnel per cave (from its seed): a candlelit entry hall, three or four chambers joined by
//           winding passages, sometimes a side grotto; monsters wait in the chambers, a chest in the deepest one.
//           Damalis' den (def.den, poi.js planDen) is wider at the mouth and ends in an arena: a round sand floor ringed
//           by tiers of dressed stone, braziers and bones, where she waits (giants.js caveBoss).
//           Round 22: a cave V has really finished (the chest opened this visit, nothing alive, nothing holding her)
//           lets her out by itself after a short beat; and every drop lands on open floor (g.dropSpot / realm.floorSpot).
//           caves2 (Roy 19.11: "harder and bigger, a bit wider, some obstacles, more invested graphics, and a mini-boss of the
//           strongest monster in every cave"): every cave but Damalis' den has one more chamber, bigger chambers and wider
//           passages; columns, stalagmite stands, crystal outcrops and pits in the middle chambers (never on the way through);
//           crystals and mineral bands in its own glow; every hall held; the deepest chamber's keeper is the strongest kind
//           there as a mini-boss (elite + leader); a boss cave keeps its boss and gets its mini-boss in the hall before the arena.
//   Temples a marble hall with two rows of columns, a cella with the cult statue, braziers, oil lamps, a mosaic floor,
//           light shafts and incense; the town's priest stands by the altar and opens the priest's shop.
// API (main.js keeps one as g.interiors and calls update(dt) every frame; poi.js calls the enter methods):
//   enterCave({id, x, z, face, seed, level, kind: 'tunnel'|'treasure', name})
//   enterTemple({id, name, x, z, face, seed, tint, priest, keeper?, keeperAt?, statue?, marble?, dim?, sky?, shaft?})  (keeper: who stands in the priest's place; marble..shaft: a darker temple)
//   enter(kind, def) with def.build(g, I, def) -> realm: any other map (online/masterarea.js: a master's own area)
//   update(dt), leave(), active (getter)
// Built realms are cached by id (the last few), so a second visit is instant. A cave's chest remembers being emptied
// in g.flags['cave_' + id]; its monsters come back on every visit. Online (Roy 28.10) the caves run on a shared 15-minute cycle
// of the world clock (caverest.js): the same monsters for everyone in it during a cycle, its kills down for the rest of it, a
// fresh draw (and a full chest) when the next begins; one who falls in there is kept out until then. The rope at its end is
// the one way out once it is cleared (no auto exit, Roy 27.10).
// The cave chest may be the Cowardly Mimic (Roy 19.11, mimic.js, off by default): openCaveChest asks g.mimic first; its loot
// is paid in one place, payCaveChest, by an ordinary open or by the Mimic caught (outside too, after it climbed the rope).
import * as THREE from './three.module.min.js';
import { forLevel as potionFor } from './potions.js'; // Roy 1.11: ten tiers of draughts, the one of the level
import { L, TX } from './text.js';
import { t, NAMES } from './i18n.js';
import { audio } from './audio.js';
import { animateRig, box, tcyl, ball, cone, mat, makeStatue, skull } from './models.js';
import { makeTemplePriest } from './cast.js';
import * as P from './props.js';
import { chestWeapon } from './drops.js';
import { toonRamp } from './render.js';
import { ETYPES } from './entities.js'; // (round 33: the dungeon pools keep to kinds that exist)
import { paintWorld } from './worldpal.js';
import { isOnline } from './mode.js';
import { CAVE as CAVE_LV } from './aggression.js'; // Roy 09.11 (lvl51): caves hold more monsters, a little more aggressive
import { chestTaken, chestLooted, sweep as sweepCaves, restText, cycleLeft, killsOf, noteKills, lockCave, lockLeft, lockText } from './caverest.js'; // (online: the caves' shared 15-minute cycle)
import { rng as seeded, leaderLevel } from './mlevels.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const h2 = (x, z, s = 0) => { const v = Math.sin(x * 127.1 + z * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
function vnoise(x, z, s = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz, s), b = h2(ix + 1, iz, s), c = h2(ix, iz + 1, s), d = h2(ix + 1, iz + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const FAR = { x: 1e6, z: 1e6 }; // portals.js hums near realm.points.exit: interiors keep theirs out of earshot
const CACHE = 4;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const _Y = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ small shared builders
function rod(parent, a, b, r, color, seg = 5, opts) {
  const d = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length() || 1e-3;
  const m = tcyl(parent, r, r, len, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, seg, opts);
  m.quaternion.setFromUnitVectors(_Y, d.normalize()); return m;
}
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const tx = new THREE.CanvasTexture(c); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false; tx.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(...repeat); }
  return tx;
}
let GLOWTEX = null;
function glowTex() {
  if (GLOWTEX) return GLOWTEX;
  // a soft pool of light in banded pixel rings (reads as pixel art, not a smooth gradient)
  GLOWTEX = canvasTex(32, 32, (x) => {
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const d = Math.hypot(i - 15.5, j - 15.5) / 16; if (d >= 1) continue;
      const a = Math.floor((1 - d) * (1 - d) * 7) / 7;
      x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(i, j, 1, 1);
    }
  });
  GLOWTEX.colorSpace = THREE.NoColorSpace;
  return GLOWTEX;
}

// Candle and brazier flames for a whole interior in two instanced meshes; update() makes them dance.
class FlameSet {
  constructor() { this.list = []; }
  add(x, y, z, s = 1) { this.list.push({ x, y, z, s, ph: Math.random() * 10 }); }
  build(root, own) {
    const n = this.list.length; if (!n) return;
    const geo = new THREE.ConeGeometry(.5, 1, 5); geo.translate(0, .5, 0); own.push(geo);
    const mk = (c) => { const m = new THREE.MeshBasicMaterial({ color: c }); own.push(m); const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; root.add(im); return im; };
    this.outer = mk('#ff8a2a'); this.mid = mk('#ffc04a'); this.inner = mk('#fff4c0');
    this.update(0);
  }
  update(tt) {
    if (!this.outer) return;
    for (let i = 0; i < this.list.length; i++) {
      const f = this.list[i], k = tt * 9 + f.ph, n = Math.sin(k) * .5 + Math.sin(k * 2.3 + 1) * .3 + Math.sin(k * 5.1) * .2;
      const sy = 1 + n * .25, w = 1 - n * .08;
      _q.setFromEuler(_e.set(Math.sin(k * .7) * .08, tt * 2 + f.ph, Math.sin(k * .9) * .08));
      _m.compose(_v.set(f.x, f.y, f.z), _q, _s.set(.13 * f.s * w, .36 * f.s * sy, .13 * f.s * w)); this.outer.setMatrixAt(i, _m);
      _m.compose(_v.set(f.x, f.y, f.z), _q, _s.set(.09 * f.s, .26 * f.s * (1 + Math.sin(k * 1.7 + 2) * .2), .09 * f.s)); this.mid.setMatrixAt(i, _m);
      _m.compose(_v.set(f.x, f.y, f.z), _q, _s.set(.05 * f.s, .15 * f.s * (1 + Math.sin(k * 3.1) * .25), .05 * f.s)); this.inner.setMatrixAt(i, _m);
    }
    this.outer.instanceMatrix.needsUpdate = this.mid.instanceMatrix.needsUpdate = this.inner.instanceMatrix.needsUpdate = true;
  }
}
// Flat additive pools of light on the floor (one instanced mesh): they carry the candles' glow beyond the six real lights.
function glowPools(root, own, pools) {
  if (!pools.length) return null;
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2); own.push(geo);
  const m = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -2 }); own.push(m);
  const im = new THREE.InstancedMesh(geo, m, pools.length); im.frustumCulled = false; im.renderOrder = 2;
  const c = new THREE.Color();
  pools.forEach((p, i) => { _m.compose(_v.set(p.x, p.y, p.z), _q.identity(), _s.set(p.r, 1, p.r)); im.setMatrixAt(i, _m); im.setColorAt(i, c.set(p.color).multiplyScalar(p.k ?? .5)); });
  root.add(im); return im;
}
// a tripod brazier: legs, bowl, coals; returns where the fire sits
function brazier(stat, x, y, z, h = 1.1, bronze = '#9a6a30') {
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .3; rod(stat, [x + Math.cos(a) * .45, y, z + Math.sin(a) * .45], [x + Math.cos(a) * .22, y + h, z + Math.sin(a) * .22], .05, '#5a3e22', 4); }
  tcyl(stat, .5, .28, .32, bronze, x, y + h + .1, z, 8); tcyl(stat, .46, .46, .05, '#2a1610', x, y + h + .25, z, 8, { noShadow: true });
  for (let i = 0; i < 5; i++) ball(stat, .1, i % 2 ? '#ff6a1a' : '#c8401a', x + Math.cos(i * 1.3) * .22, y + h + .27, z + Math.sin(i * 1.3) * .22, 0, { basic: true, noShadow: true });
  return { x, y: y + h + .22, z };
}

// ================================================================== CAVES
// A scalar "openness" field on a half-metre grid: > 0 inside a passage or chamber (metres to its edge), < 0 in rock.
class Field {
  constructor(x0, z0, x1, z1, cell) {
    this.x0 = x0; this.z0 = z0; this.c = cell; this.nx = Math.ceil((x1 - x0) / cell) + 1; this.nz = Math.ceil((z1 - z0) / cell) + 1;
    this.F = new Float32Array(this.nx * this.nz).fill(-9);
  }
  paint(bx0, bz0, bx1, bz1, fn) {
    const c = this.c, i0 = Math.max(0, Math.floor((bx0 - this.x0) / c)), i1 = Math.min(this.nx - 1, Math.ceil((bx1 - this.x0) / c));
    const j0 = Math.max(0, Math.floor((bz0 - this.z0) / c)), j1 = Math.min(this.nz - 1, Math.ceil((bz1 - this.z0) / c));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.nx + i, v = fn(this.x0 + i * c, this.z0 + j * c); if (v > this.F[k]) this.F[k] = v; }
  }
  at(x, z) {
    const gx = clamp((x - this.x0) / this.c, 0, this.nx - 1.001), gz = clamp((z - this.z0) / this.c, 0, this.nz - 1.001);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, F = this.F, n = this.nx, k = j * n + i;
    return (F[k] * (1 - fx) + F[k + 1] * fx) * (1 - fz) + (F[k + n] * (1 - fx) + F[k + n + 1] * fx) * fz;
  }
}

function caveLayout(seed, den = false, ar = ARENA_R, big = false) { // (ar: the arena's radius; a boss cave's grows with its keeper, online/bosscaves.js)
  // caves2 (Roy 19.11: "harder and bigger, and a bit wider: it is too cramped in there"): big = every cave but Damalis' den
  // (the story's own): one more chamber, chambers x1.3 (a boss cave's halls x1.2, its arena as before), passages x1.45 wider
  const R = P.rng(seed * 3 + 911), K = big ? (den ? 1.2 : 1.3) : 1, WK = big ? (den ? 1.3 : 1.45) : 1;
  const nodes = [], paths = [];
  const shape = (r) => ({ r, ex: .78 + R() * .4, rot: R() * Math.PI, ph: [R() * TAU, R() * TAU, R() * TAU] });
  const corridor = (a, b, w0, w1, wiggle) => {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), px = -dz / d, pz = dx / d;
    const ctrl = [a], k = d > 18 ? 2 : 1;
    for (let i = 1; i <= k; i++) { const tt = i / (k + 1), o = (R() - .5) * d * wiggle; ctrl.push({ x: a.x + dx * tt + px * o, z: a.z + dz * tt + pz * o }); }
    ctrl.push(b);
    const pts = [];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
      const steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 1.4));
      for (let s = 0; s < steps; s++) {
        const u = s / steps, u2 = u * u, u3 = u2 * u;
        const cr = (q0, q1, q2, q3) => .5 * (2 * q1 + (-q0 + q2) * u + (2 * q0 - 5 * q1 + 4 * q2 - q3) * u2 + (-q0 + 3 * q1 - 3 * q2 + q3) * u3);
        pts.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z) });
      }
    }
    pts.push({ x: b.x, z: b.z });
    let len = 0; const ns = R() * 50;
    pts.forEach((p, i) => { if (i) len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); p.l = len; });
    pts.forEach((p) => { p.w = w0 + (w1 - w0) * (p.l / (len || 1)) + (vnoise(p.l * .12, ns) - .5) * 1.1; });
    const path = { pts, len, a, b }; paths.push(path); return path;
  };
  const mouth = { x: 0, z: 11 }, entry = den ? { x: 0, z: -5, kind: 'entry', ...shape(7.5) } : { x: 0, z: -2, kind: 'entry', ...shape(big ? 6 : 4.8) };
  nodes.push(entry);
  corridor({ x: 0, z: 13 }, entry, den ? 6.4 : big ? 2.9 : 2.5, den ? 4.8 : big ? 2.9 : 2.3, 0); // the den's mouth is three times as wide
  const n = (den ? 3 : 3 + (R() < .55 ? 1 : 0)) + (big ? 1 : 0);
  let prev = entry, a = Math.PI;
  const clear = (c, r, skip) => nodes.every((o) => o === skip || Math.hypot(o.x - c.x, o.z - c.z) > o.r + r + 7)
    && paths.every((pa) => pa.b === skip || pa.a === skip || pa.pts.every((q) => Math.hypot(q.x - c.x, q.z - c.z) > r + q.w + 3));
  for (let i = 0; i < n; i++) {
    const last = i === n - 1;
    let c = null, r = 0, a2 = a;
    for (let tries = 0; tries < 40 && !c; tries++) {
      a2 = clamp(a + (R() - .5) * (1.3 + tries * .03), Math.PI - 1.3, Math.PI + 1.3);
      const d = (22 + R() * 11) * K + (last ? (den ? 17 + ar - ARENA_R : 4 * K) : 0); r = last ? (den ? ar : (8.6 + R() * 1.4) * K) : (5.8 + R() * 2.6) * K;
      const q = { x: prev.x + Math.sin(a2) * d, z: prev.z + Math.cos(a2) * d };
      if (clear(q, r, prev) || tries === 39) c = q;
    }
    const node = { ...c, kind: last ? 'deep' : 'chamber', ...shape(r), from: prev };
    if (last && den) Object.assign(node, { arena: true, round: true, ex: 1 }); // a true circle
    nodes.push(node); corridor(prev, node, (den ? 2.7 + R() * .4 : 2 + R() * .5) * WK, (den ? 2.9 : 1.9 + R() * .6) * WK, .55);
    prev = node; a = a2;
  }
  // a side grotto off one of the middle chambers
  if (R() < .85) {
    const mids = nodes.filter((q) => q.kind === 'chamber');
    for (let tries = 0; tries < 16 && mids.length; tries++) {
      const host = mids[Math.floor(R() * mids.length)], hd = Math.atan2(host.x - host.from.x, host.z - host.from.z);
      const sa = hd + (R() < .5 ? -1 : 1) * (1.2 + R() * .7), d = host.r + 9 + R() * 6, r = (4 + R() * 1.2) * K;
      const q = { x: host.x + Math.sin(sa) * d, z: host.z + Math.cos(sa) * d };
      if (!clear(q, r, host)) continue;
      const node = { ...q, kind: 'grotto', ...shape(r), from: host }; nodes.push(node); corridor(host, node, 1.8 * WK, 1.7 * WK, .4);
      break;
    }
  }
  return { nodes, paths, mouth, deep: nodes.find((q) => q.kind === 'deep') };
}

// the den's arena: the walkable circle, then tiers of dressed stone round it (width, rise); fewer on the camera's side
const ARENA_R = 15.5, TIER_W = 1.25, TIER_H = .55, TIERS = 4;
const ROCK = ['#4a3c32', '#524236', '#45382f', '#584739'], ROCKTOP = ['#221c19', '#26201c', '#1e1916'];
const FLOOR = ['#6a5a4a', '#74624f', '#625344', '#7a6852'];
const SAND = ['#a88c62', '#b29670', '#9c8058', '#b89c74'], TREAD = ['#8e8472', '#98907e'], RISER = '#4a4238';
const BOULDER = ['#3a3029', '#42362d', '#352c25', '#2a231f'];
const CANDLE = ['#efe6cc', '#e6d8b0', '#f4ecd8', '#d8c8a0'];

// ---------------- Damalis' arena (the den's deepest chamber): tiers of dressed stone round the sand, built as lathe arcs
// (one merged mesh) so every step reads crisp from above; braziers round the sand and a high warm light over it, a ring
// painted on the floor, bones and horned skulls, broken columns along the top tier, and two gate pillars with torches
// where the tunnel comes in
function buildArena(root, stat, own, o) {
  const { A, R, ground, arcN, ARCS, lamps, pools, flames, cols, used, cp } = o;
  const r0 = A.r + .15, y0 = ground(A.x, A.z), ent = A.ent, cA = new THREE.Color();
  // the tiers
  const pos = [], nor = [], col = [];
  for (let i = 0; i < ARCS; i++) {
    const n = arcN[i]; if (!n) continue;
    const pts = [], cl = [], P2 = (r, y, c) => { pts.push(new THREE.Vector2(r, y)); cl.push(c); };
    let r = r0, y = y0 - .15;
    for (let k = 0; k < n; k++) {
      const y1 = y0 + (k + 1) * TIER_H, tc = TREAD[(k + i) % 2];
      P2(r, y, RISER); P2(r, y1, RISER); P2(r + .03, y1, tc); P2(r + TIER_W, y1, tc);
      r += TIER_W; y = y1;
    }
    P2(r + .03, y, RISER); P2(r + 1.8, y + 1.4, '#3a332c'); // and back into the rock
    const geo = new THREE.LatheGeometry(pts, 3, i / ARCS * TAU, TAU / ARCS + .003), np = pts.length, ca = [];
    for (let sgm = 0; sgm <= 3; sgm++) for (let j = 0; j < np; j++) { cA.set(cl[j]).multiplyScalar(.92 + .16 * h2(i, j, 5)); ca.push(cA.r, cA.g, cA.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(ca, 3));
    const flat = geo.toNonIndexed(); flat.computeVertexNormals(); geo.dispose();
    pos.push(...flat.attributes.position.array); nor.push(...flat.attributes.normal.array); col.push(...flat.attributes.color.array); flat.dispose();
  }
  if (pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.translate(A.x, 0, A.z); own.push(geo);
    const m = paintWorld(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), side: THREE.DoubleSide }), { kind: 'masonry' }); own.push(m); // round 33: painted stone (worldpal.js)
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = mesh.castShadow = true; root.add(mesh);
  }
  const arcOf = (a) => arcN[Math.floor(((a % TAU) + TAU) % TAU / TAU * ARCS) % ARCS];
  const gate = (A.gw + 1.6) / A.r, nearGate = (a) => Math.abs(Math.atan2(Math.sin(a - ent), Math.cos(a - ent))) < gate + .15;
  const at = (a, d) => ({ x: A.x + Math.sin(a) * d, z: A.z + Math.cos(a) * d });
  // braziers round the sand, and a warm light high over the middle
  for (let i = 0; i < 8; i++) {
    const a = ent + (i + .5) / 8 * TAU, q = at(a, A.r - 1.8);
    if (nearGate(a) || Math.hypot(q.x - cp.x, q.z - cp.z) < 3.5) continue;
    const b = brazier(stat, q.x, ground(q.x, q.z), q.z, 1.35); flames.add(b.x, b.y, b.z, 2.5);
    lamps.push({ x: b.x, y: b.y + 1.2, z: b.z, color: '#ff9a40', r: 16, i: 3 }); pools.push({ x: q.x, y: ground(q.x, q.z) + .07, z: q.z, r: 8.5, color: '#ff8a30', k: .42 });
    cols.push({ type: 'circle', x: q.x, z: q.z, r: .65 }); used.push({ x: q.x, z: q.z, r: 1.6 });
  }
  lamps.push({ x: A.x, y: y0 + 11, z: A.z, color: '#ffc488', r: 30, i: 2.6, flicker: false });
  pools.push({ x: A.x, y: y0 + .06, z: A.z, r: 17, color: '#ffb070', k: .2 });
  // a ring painted on the sand, and the scuffed circle where she paces
  for (const [ri, ro, c] of [[4.4, 4.85, '#6e3a24'], [11.0, 11.5, '#6e3a24'], [.0, .9, '#7a4a2c']]) {
    const geo = new THREE.RingGeometry(ri, ro, 48); geo.rotateX(-Math.PI / 2); own.push(geo);
    const m = new THREE.Mesh(geo, mat(c, { noShadow: true })); m.position.set(A.x, y0 + .1, A.z); stat.add(m);
  }
  // bones on the sand and on the tiers; horned skulls up on the top tier, looking down at the sand
  const bones = (x, z, y, n, sp) => { for (let k = 0; k < n; k++) { const bx = x + (R() - .5) * sp, bz = z + (R() - .5) * sp, a = R() * TAU, l = .3 + R() * .45; rod(stat, [bx, y + .05, bz], [bx + Math.sin(a) * l, y + .05, bz + Math.cos(a) * l], .045, k % 2 ? '#d8cfb8' : '#c4baa0', 4, { noShadow: true }); } };
  for (let i = 0; i < 14; i++) {
    const a = R() * TAU, q = at(a, 9 + R() * (A.r - 10.5)); if (nearGate(a) || Math.hypot(q.x - cp.x, q.z - cp.z) < 3) continue;
    const y = ground(q.x, q.z); bones(q.x, q.z, y, 3 + Math.floor(R() * 4), 1.4);
    if (R() < .55) { const sk = skull(stat, 2.8, '#d8cfb8', '#100c0a'); sk.position.set(q.x, y + .15, q.z); sk.rotation.set(R() * .4, R() * TAU, R() * .4); }
  }
  for (let i = 0; i < 26; i++) {
    const a = R() * TAU, n = arcOf(a); if (!n) continue;
    const k = Math.floor(R() * n), q = at(a, r0 + k * TIER_W + TIER_W * (.3 + R() * .4)), y = y0 + (k + 1) * TIER_H;
    if (R() < .5) bones(q.x, q.z, y, 2 + Math.floor(R() * 3), .8);
    else { const sk = skull(stat, 2.6 + R() * .6, '#d8cfb8', '#100c0a'); sk.position.set(q.x, y + .14, q.z); sk.rotation.set(R() * .3, a + Math.PI + (R() - .5), 0); }
  }
  const horned = (x, y, z, face, s) => {
    const gq = new THREE.Group(); gq.position.set(x, y, z); gq.rotation.y = face; stat.add(gq);
    const sk = skull(gq, s, '#e2d8c0', '#100c0a'); sk.position.y = .07 * s;
    box(gq, .05 * s, .03 * s, .1 * s, '#e2d8c0', 0, .03 * s, .06 * s); // the long muzzle of a bull
    for (const sx of [-1, 1]) {
      const h1 = cone(gq, .025 * s, .12 * s, '#d8c8a0', sx * .085 * s, .1 * s, 0, 6); h1.rotation.z = -sx * 1.25;
      const h2b = cone(gq, .016 * s, .08 * s, '#3a3026', sx * .15 * s, .15 * s, 0, 6); h2b.rotation.z = -sx * .35;
    }
    return gq;
  };
  for (let i = 0; i < 5; i++) {
    const a = ent + Math.PI + (i - 2) * .38, n = arcOf(a); if (n < TIERS) continue;
    const q = at(a, r0 + (n - .5) * TIER_W); horned(q.x, y0 + n * TIER_H, q.z, a + Math.PI, 11 + R() * 3);
  }
  // broken columns along the top tier, where they are high
  for (let i = 0; i < 9; i++) {
    const a = ent + Math.PI + (i - 4) * .3 + (R() - .5) * .08, n = arcOf(a); if (n < TIERS) continue;
    const q = at(a, r0 + (n - .45) * TIER_W), yb = y0 + n * TIER_H, h = R() < .4 ? 4.6 : 1.2 + R() * 2.4;
    tcyl(stat, .62, .66, .3, '#9a907c', q.x, yb + .15, q.z, 10); tcyl(stat, .46, .5, h, i % 2 ? '#b0a690' : '#a49a84', q.x, yb + .3 + h / 2, q.z, 10);
    if (h > 4) box(stat, 1.25, .32, 1.25, '#a49a84', q.x, yb + .3 + h + .16, q.z);
    else for (let k = 0; k < 2; k++) { const d = tcyl(stat, .46, .46, .5, '#a49a84', q.x + Math.sin(a + 1.6 + k) * (1.1 + k * .7), yb + .25, q.z + Math.cos(a + 1.6 + k) * (1.1 + k * .7), 10); d.rotation.set(Math.PI / 2, a + k, 0); }
  }
  // the gate: a pillar each side of the way in, a torch and a horned skull on each
  for (const sx of [-1, 1]) {
    const a = ent + sx * gate, q = at(a, A.r + .9), yb = ground(q.x, q.z), H = 4.2;
    box(stat, 1.3, .4, 1.3, '#7a7262', q.x, yb + .2, q.z); box(stat, 1.05, H, 1.05, sx > 0 ? '#9a907c' : '#a29884', q.x, yb + .4 + H / 2, q.z); box(stat, 1.35, .35, 1.35, '#8a8070', q.x, yb + .4 + H + .17, q.z);
    horned(q.x, yb + .4 + H + .35, q.z, a + Math.PI, 9);
    const tq = at(a - sx * .05, A.r - .1); tcyl(stat, .1, .07, .2, '#3a3a42', tq.x, yb + 2.6, tq.z, 6); flames.add(tq.x, yb + 2.75, tq.z, 1.9);
    lamps.push({ x: tq.x, y: yb + 3.4, z: tq.z, color: '#ffa050', r: 12, i: 2.6 }); pools.push({ x: tq.x, y: yb + .07, z: tq.z, r: 6, color: '#ff9a40', k: .35 });
    cols.push({ type: 'circle', x: q.x, z: q.z, r: .85 });
  }
  // round 30 (Roy): an iron gate between the two pillars. It lies sunk in the floor until she steps onto the sand with the
  // keeper alive, then slams up behind her (realm.update), and sinks again when the keeper falls. Its bars sit in `root`,
  // not the baked `stat`, so they can move.
  const pq = [-1, 1].map((sx) => at(ent + sx * gate, A.r + .9)), mx = (pq[0].x + pq[1].x) / 2, mz = (pq[0].z + pq[1].z) / 2;
  const len = Math.hypot(pq[1].x - pq[0].x, pq[1].z - pq[0].z), grp = new THREE.Group(), bars = new THREE.Group();
  grp.position.set(mx, ground(mx, mz), mz); grp.rotation.y = Math.atan2(-(pq[1].z - pq[0].z), pq[1].x - pq[0].x); grp.add(bars); root.add(grp);
  const IRON = '#2c2a30', IRON2 = '#4a4650', span = len - 1.3, n = Math.max(5, Math.round(span / .34));
  for (let i = 0; i < n; i++) { const x = -span / 2 + i * span / (n - 1); tcyl(bars, .055, .055, 4, IRON, x, 2, 0, 6); cone(bars, .09, .32, IRON2, x, 4.16, 0, 5); }
  for (const y of [.5, 1.9, 3.4]) box(bars, span + .1, .13, .12, IRON2, 0, y, 0);
  bars.position.y = -4.6; bars.visible = false;
  const half = gate + .12;
  return { gate: { grp, bars, k: 0, closed: false, x: A.x, z: A.z, ent, half, rIn: A.r - .45, rOut: A.r + 6.5 } };
}

function buildCave(g, I, def) {
  const seed = def.seed ?? 1, R = P.rng(seed * 7 + 13), den = !!def.den, big = !den || !!def.bossCave, LY = caveLayout(seed, den, def.arenaR || ARENA_R, big);
  const A = den ? LY.deep : null, TOUT = (def.arenaR || ARENA_R) + .15 + TIERS * TIER_W; // the arena, and the outer edge of its tiers
  const inArena = (x, z, m = 0) => !!A && Math.hypot(x - A.x, z - A.z) < TOUT + m;
  // caves2: each kind of cave its own glow (crystals, the mineral bands): amber in a plain one, blue-green in a wooded one,
  // ice blue in the rock, violet in the dark, ember red in fire country; a boss cave's theme recolours it (online/bosscaves.js)
  const ACC = def.fire ? '#ff7a34' : ['#ffc46e', '#64f0cc', '#86c4ff', '#b884ff'][(def.variant | 0) % 4], ACC_C = new THREE.Color(ACC);
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const own = [], cols = [], lamps = [], pools = [], flames = new FlameSet();
  // ---------------- the field
  let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
  const grow = (x, z, r) => { bx0 = Math.min(bx0, x - r); bz0 = Math.min(bz0, z - r); bx1 = Math.max(bx1, x + r); bz1 = Math.max(bz1, z + r); };
  for (const nd of LY.nodes) grow(nd.x, nd.z, nd.r * 1.4 + 9);
  for (const pa of LY.paths) for (const q of pa.pts) grow(q.x, q.z, q.w + 9);
  const F = new Field(bx0, bz0, bx1, bz1, .5);
  for (const nd of LY.nodes) {
    const c = Math.cos(nd.rot), s = Math.sin(nd.rot), M = nd.r * 1.45 + 7;
    F.paint(nd.x - M, nd.z - M, nd.x + M, nd.z + M, (x, z) => {
      const dx = x - nd.x, dz = z - nd.z, lx = dx * c - dz * s, lz = dx * s + dz * c, th = Math.atan2(lz, lx);
      const rr = nd.round ? nd.r : nd.r * (1 + .13 * Math.sin(3 * th + nd.ph[0]) + .08 * Math.sin(5 * th + nd.ph[1]) + .06 * Math.sin(2 * th + nd.ph[2]));
      return rr - Math.hypot(lx, lz * nd.ex);
    });
  }
  for (const pa of LY.paths) for (let i = 0; i < pa.pts.length - 1; i++) {
    const A = pa.pts[i], B = pa.pts[i + 1], M = Math.max(A.w, B.w) + 7, ex = B.x - A.x, ez = B.z - A.z, L2 = ex * ex + ez * ez || 1e-6;
    F.paint(Math.min(A.x, B.x) - M, Math.min(A.z, B.z) - M, Math.max(A.x, B.x) + M, Math.max(A.z, B.z) + M, (x, z) => {
      const u = clamp(((x - A.x) * ex + (z - A.z) * ez) / L2, 0, 1);
      return A.w + (B.w - A.w) * u - Math.hypot(x - A.x - ex * u, z - A.z - ez * u);
    });
  }
  // rough, uneven walls
  for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) {
    const x = F.x0 + i * F.c, z = F.z0 + j * F.c, k = j * F.nx + i;
    const keep = A ? smooth(A.r + 1, A.r + 7, Math.hypot(x - A.x, z - A.z)) : 1; // the arena's rim stays a clean circle
    if (F.F[k] > -8) F.F[k] += ((vnoise(x * .45, z * .45, seed) - .5) * .9 + (vnoise(x * 1.3, z * 1.3, seed + 3) - .5) * .3) * keep;
  }
  const f = (x, z) => F.at(x, z);
  // ---------------- caves2 (Roy 19.11: "with some obstacles"): in the middle chambers, things to walk round: dripstone
  // columns, stands of stalagmites, crystal outcrops and pits. Never on a passage's line (the way from chamber to chamber runs
  // through each one's middle: a clear 2.4 m stays either side of it, so the chest, the deepest chamber and the rope are always
  // reachable), never in the entry hall, the deepest chamber or an arena
  const obst = [];
  if (big) {
    const lineGap = (x, z) => { let d = 1e9; for (const pa of LY.paths) for (const q of pa.pts) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); return d; };
    for (const nd of LY.nodes) {
      if (nd.kind !== 'chamber') continue;
      const want = 2 + Math.floor(nd.r / 4.5);
      for (let k = 0, made = 0; k < 50 && made < want; k++) {
        const a = R() * TAU, d = nd.r * (.25 + R() * .5), x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d;
        const roll = R(), kind = roll < .28 ? 'pit' : roll < .52 ? 'column' : roll < .78 ? 'stand' : 'crystal';
        const r = kind === 'pit' ? 1.4 + R() * .9 : kind === 'column' ? .9 + R() * .5 : 1 + R() * .5;
        if (f(x, z) < r + 1.8 || lineGap(x, z) < r + 2.4 || obst.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 2.6)) continue;
        obst.push({ x, z, r, kind }); made++;
      }
    }
  }
  const inObst = (x, z, m = 0) => obst.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + m);
  const pitAt = (x, z) => { for (const o of obst) if (o.kind === 'pit') { const d = Math.hypot(o.x - x, o.z - z); if (d < o.r + .6) return { o, d }; } return null; };
  // ---------------- the arena's tiers, in ARCS arcs round it: none where the tunnel comes in, two on the camera's side
  // (it looks from +x+z: there they must not hide her), four elsewhere. tiersAt: how many in the arc at angle a
  // (the gap follows the tunnel itself, wherever its last bend brings it in; A.ent/A.gw: where, and how wide, for the gate)
  const ARCS = 32, arcN = [];
  if (A) {
    for (let i = 0; i < ARCS; i++) { const a = (i + .5) / ARCS * TAU; arcN.push((Math.sin(a) + Math.cos(a)) * .7071 > .42 ? 2 : TIERS); }
    const pa = LY.paths.find((q) => q.b === A); let cross = null;
    for (const q of pa ? pa.pts : []) {
      const d = Math.hypot(q.x - A.x, q.z - A.z); if (d < A.r - 1 || d > TOUT + 2) continue;
      const a = Math.atan2(q.x - A.x, q.z - A.z), half = (q.w + 1.4) / d;
      for (let i = 0; i < ARCS; i++) { const c = (i + .5) / ARCS * TAU, da = Math.abs(Math.atan2(Math.sin(c - a), Math.cos(c - a))); if (da < half + Math.PI / ARCS) arcN[i] = 0; }
      if (!cross || Math.abs(d - A.r - 1) < Math.abs(cross.d - A.r - 1)) cross = { d, a, w: q.w };
    }
    A.ent = cross ? cross.a : Math.atan2(A.from.x - A.x, A.from.z - A.z); A.gw = cross ? cross.w : 3;
  }
  const tiersAt = (x, z) => { const a = Math.atan2(x - A.x, z - A.z); return arcN[Math.floor(((a % TAU) + TAU) % TAU / TAU * ARCS) % ARCS]; };
  // the stone under a point of the rim: its tier's top (the lathe below draws the steps crisply)
  const tierY = (x, z) => { const n = tiersAt(x, z), d = Math.hypot(x - A.x, z - A.z) - (A.r + .15); return n ? Math.min(n, Math.max(0, Math.floor(d / TIER_W) + 1)) * TIER_H : 0; };
  const onRim = (x, z, m = 1) => !!A && Math.hypot(x - A.x, z - A.z) > A.r - .6 && Math.hypot(x - A.x, z - A.z) < TOUT + m && tiersAt(x, z) > 0;
  // ---------------- puddles
  const puddles = [];
  for (let tries = 0; tries < 60 && puddles.length < 5 + (seed % 3); tries++) {
    const nd = LY.nodes[1 + Math.floor(R() * (LY.nodes.length - 1))], a = R() * TAU, d = R() * nd.r * .7; if (nd.arena) continue;
    const x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d, rx = .9 + R() * 1.4, rz = .6 + R() * .9;
    if (f(x, z) < Math.max(rx, rz) + .6 || puddles.some((p) => Math.hypot(p.x - x, p.z - z) < 4) || inObst(x, z, Math.max(rx, rz) + 1)) continue;
    puddles.push({ x, z, rx, rz, rot: R() * Math.PI });
  }
  const inPuddle = (x, z) => {
    for (const p of puddles) {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot), lx = (dx * c - dz * s) / p.rx, lz = (dx * s + dz * c) / p.rz, v = lx * lx + lz * lz;
      if (v < 1) return { p, v };
    }
    return null;
  };
  const floorY = (x, z) => (vnoise(x * .14, z * .14, seed + 7) - .5) * .5 + (vnoise(x * .6, z * .6, seed + 9) - .5) * .12;
  for (const p of puddles) p.y = floorY(p.x, p.z) - .03;
  // ---------------- the heightfield (1 m grid): floor where open, rock masses rising where not; rock on the camera's
  // side of a passage (the camera looks from +x+z) is kept lower so it never hides her
  const GX0 = Math.floor(bx0), GZ0 = Math.floor(bz0), NX = Math.ceil(bx1 - GX0) + 1, NZ = Math.ceil(bz1 - GZ0) + 1;
  const H = new Float32Array(NX * NZ), FV = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = GX0 + i, z = GZ0 + j, fv = f(x, z), k = j * NX + i; FV[k] = fv;
    let y = floorY(x, z);
    const dA = A ? Math.hypot(x - A.x, z - A.z) : 1e9;
    if (A && dA < A.r + 1 && fv >= 0) y *= .25; // the arena's sand, near level
    else if (A && dA < TOUT + .6 && tiersAt(x, z) > 0) y = tierY(x, z) - .1; // under the tiers
    else if (fv < 0) {
      const gx = f(x + .6, z) - f(x - .6, z), gz = f(x, z + .6) - f(x, z - .6), gl = Math.hypot(gx, gz) || 1;
      const camSide = clamp(((gx + gz) * -.7071 / gl) * 1.4, 0, 1);
      y += (1 - Math.exp(fv * 1.1)) * (2.3 + 2.6 * vnoise(x * .18, z * .18, seed + 5)) * (1 - .5 * camSide);
      if (A && dA < TOUT + 9) y += tiersAt(x, z) * TIER_H * (1 - smooth(TOUT + 3, TOUT + 9, dA)); // the rock rises from the top tier
    } else { const pd = inPuddle(x, z); if (pd) y = Math.min(y, pd.p.y - .16 * (1 - pd.v)); }
    const pt = obst.length ? pitAt(x, z) : null; if (pt) y -= 3.2 * smooth(pt.o.r + .6, pt.o.r - .9, pt.d); // a pit's shaft
    H[k] = y;
  }
  const ground = (x, z) => {
    const gx = clamp(x - GX0, 0, NX - 1.001), gz = clamp(z - GZ0, 0, NZ - 1.001), i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * NX + i;
    return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + NX] * (1 - fx) + H[k + NX + 1] * fx) * fz;
  };
  {
    const pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), idx = [], c = new THREE.Color(), sand = new THREE.Color('#c8b088');
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, x = GX0 + i, z = GZ0 + j, fv = FV[k], r = h2(x, z, seed);
      pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z;
      if (fv >= .2 && A && Math.hypot(x - A.x, z - A.z) < A.r + .5) c.set(SAND[Math.floor(vnoise(x * .6, z * .6, seed + 13) * 3.99 + r * .5) % 4]); // the arena's sand
      else if (fv >= .2) {
        c.set(FLOOR[Math.floor(vnoise(x * .5, z * .5, seed + 11) * 3.99 + r * .6) % 4]);
        c.multiplyScalar(.7 + .3 * smooth(.2, 1.6, fv));
        if (inPuddle(x, z)) c.set('#1c272b');
      } else if (fv > -1.3) { c.set(ROCK[Math.floor(r * 4)]).multiplyScalar(1 + .5 * smooth(-1.3, -.2, fv)); // the lit cliff face
        if (big) { const vb = ((H[k] * 1.7 + vnoise(x * .2, z * .2, seed + 21) * 2.2) % 1 + 1) % 1; if (vb < .14) c.multiplyScalar(1.28); else if (vb < .22) c.lerp(ACC_C, .22); } } // caves2: mineral bands in the rock
      else c.set(ROCKTOP[Math.floor(r * 3)]).multiplyScalar(1 - .45 * smooth(-1.3, -4, fv)); // dark rock masses beyond
      if (z > 5 && fv > -.6) c.lerp(sand, smooth(5, 12.5, z) * (fv > .2 ? .9 : .5));
      if (obst.length) { const pt = pitAt(x, z); if (pt) c.multiplyScalar(1 - .88 * smooth(pt.o.r + .5, pt.o.r - .8, pt.d)); } // the pit's dark throat
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const k = j * NX + i;
      if (Math.max(FV[k], FV[k + 1], FV[k + NX], FV[k + NX + 1]) < -5.5) continue;
      if ((i + j) % 2) idx.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1); else idx.push(k, k + NX, k + NX + 1, k, k + NX + 1, k + 1);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals(); own.push(geo);
    const m = paintWorld(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }), { kind: 'rock' }); own.push(m); // round 33: the cave's rock in painted tones (worldpal.js)
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; root.add(mesh);
  }
  // ---------------- boulders heaped along every edge, so the walls read as broken rock, not a grid
  const rockGeo = [new THREE.IcosahedronGeometry(1, 0), new THREE.DodecahedronGeometry(1, 0)]; own.push(...rockGeo);
  const rock = (x, y, z, r, color, sy = .8) => {
    const m = new THREE.Mesh(rockGeo[(h2(x, z, 3) * 2) | 0], mat(color)); m.position.set(x, y, z); m.scale.set(r * (1 + R() * .3), r * sy, r * (.9 + R() * .3));
    m.rotation.set(R() * .6, R() * TAU, R() * .6); m.castShadow = true; stat.add(m); return m;
  };
  for (let z = bz0; z < bz1; z += 1.7) for (let x = bx0; x < bx1; x += 1.7) {
    const jx = x + (R() - .5) * 1.2, jz = z + (R() - .5) * 1.2, fv = f(jx, jz);
    if (fv < -1.2 || fv > .15 || R() < .45 || onRim(jx, jz)) continue;
    const r = .35 + (-fv) * .3 + R() * .45;
    rock(jx, ground(jx, jz) + r * .1, jz, r, BOULDER[Math.floor(R() * 4)], .55 + R() * .45);
    if (fv > -.5) cols.push({ type: 'circle', x: jx, z: jz, r: r * .6 });
  }
  // ---------------- helpers to find spots
  const spot = (nd, minF, maxF, rr = .85) => {
    for (let k = 0; k < 40; k++) {
      const a = R() * TAU, d = Math.sqrt(R()) * nd.r * rr, x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d, fv = f(x, z);
      if (fv >= minF && fv <= maxF && !inPuddle(x, z) && !inObst(x, z, .7)) return { x, z };
    }
    return null;
  };
  // the spot near the wall of a chamber, at angle a
  const wallSpot = (nd, a, want = .9) => {
    let best = null;
    for (let d = 0; d < nd.r * 1.6; d += .25) { const x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d; if (f(x, z) < want) break; best = { x, z }; }
    return best;
  };
  const used = [];
  const free = (x, z, r) => used.every((u) => Math.hypot(u.x - x, u.z - z) > u.r + r);
  // ---------------- candles
  const lamp = (x, y, z, o = {}) => {
    lamps.push({ x, y, z, color: o.color || '#ffa858', r: o.r || 11, i: o.i || 2.6 });
    pools.push({ x, y: ground(x, z) + .07, z, r: o.pool || 5.5, color: o.color || '#ffa040', k: o.k ?? .32 });
  };
  const candleSet = (x, y, z, n, spread) => {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = (i ? .35 + R() * .65 : 0) * spread, cx = x + Math.sin(a) * d, cz = z + Math.cos(a) * d, h = .12 + R() * .38, r = .04 + R() * .03;
      tcyl(stat, r, r * 1.08, h, CANDLE[i % 4], cx, y + h / 2, cz, 6, { noShadow: true });
      tcyl(stat, r * 2, r * 2.6, .025, '#e8dcb8', cx, y + .012, cz, 6, { noShadow: true });
      if (R() < .4) box(stat, .025, h * .5, .025, '#f4ecd8', cx + r * .8, y + h * .65, cz, { noShadow: true });
      flames.add(cx, y + h, cz, .9 + R() * .3);
    }
  };
  const cluster = (x, z, kind, face = 0) => {
    const y0 = ground(x, z);
    used.push({ x, z, r: 1.4 });
    if (kind === 'rock') {
      const r = .45 + R() * .25; rock(x, y0 + r * .1, z, r, ROCK[Math.floor(R() * 4)], .7).scale.y = r * .75;
      candleSet(x, y0 + r * .7, z, 3 + Math.floor(R() * 3), r * .55);
      candleSet(x + Math.sin(face + 1.6) * (r + .25), y0, z + Math.cos(face + 1.6) * (r + .25), 2, .2);
      cols.push({ type: 'circle', x, z, r: r * .9 });
    } else if (kind === 'skulls') {
      ball(stat, .55, '#2c2420', x, y0 + .05, z, 0).scale.y = .45;
      const ns = 4 + Math.floor(R() * 4);
      for (let i = 0; i < ns; i++) {
        const a = i / ns * TAU + R(), d = i < 3 ? .3 : .12, sk = skull(stat, 2.5 + R() * .6, i % 2 ? '#d8cfb8' : '#c8bea4', '#100c0a');
        sk.position.set(x + Math.sin(a) * d, y0 + .22 + (i >= 3 ? .2 : 0), z + Math.cos(a) * d); sk.rotation.y = a + (R() - .5);
      }
      candleSet(x, y0 + .45, z, 2, .15); candleSet(x + .55, y0, z + .3, 3, .3);
      cols.push({ type: 'circle', x, z, r: .6 });
    } else if (kind === 'ledge') {
      // a slab propped against the wall behind, the candles in a row on it
      const g = new THREE.Group(); g.position.set(x, y0, z); g.rotation.y = face; stat.add(g);
      box(g, 1.5, .14, .55, '#4a4038', 0, .95, -.05); ball(g, .42, '#2e2622', -.45, .45, -.05, 0).scale.set(1, 1.1, .8); ball(g, .38, '#342b25', .5, .42, -.05, 0).scale.set(1, 1.1, .8);
      stat.updateMatrixWorld(true);
      for (let i = 0; i < 4; i++) { const lp = new THREE.Vector3(-.55 + i * .37 + (R() - .5) * .1, 1.02, -.05 + (R() - .5) * .15).applyMatrix4(g.matrixWorld); candleSet(lp.x, lp.y, lp.z, 1, 0); }
      cols.push({ type: 'circle', x, z, r: .55 });
    } else {
      // candles straight on the floor, in a little half ring around an offering bowl
      tcyl(stat, .2, .14, .12, '#6a4a30', x, y0 + .06, z, 7);
      for (let i = 0; i < 6; i++) { const a = face + Math.PI / 2 + i / 5 * Math.PI, d = .5 + R() * .15; candleSet(x + Math.sin(a) * d, y0, z + Math.cos(a) * d, 1, 0); }
    }
    lamp(x, y0 + 1.3, z);
  };
  const kinds = ['rock', 'skulls', 'ledge', 'floor'];
  for (const nd of LY.nodes) {
    const nC = nd.arena ? 0 : nd.kind === 'entry' ? (den ? 4 : 2) : nd.kind === 'grotto' ? 1 : nd.kind === 'deep' ? 4 : 3, a0 = R() * TAU;
    for (let i = 0; i < nC; i++) {
      const a = a0 + i / nC * TAU + (R() - .5) * .6, s = wallSpot(nd, a, 1); if (!s || !free(s.x, s.z, 1.5)) continue;
      const k = nd.kind === 'grotto' ? 'skulls' : kinds[Math.floor(R() * 4)];
      cluster(s.x, s.z, k, Math.atan2(nd.x - s.x, nd.z - s.z));
    }
  }
  for (const pa of LY.paths) {
    if (pa.a.x === 0 && pa.a.z === 13) continue; // the mouth has daylight
    let side = R() < .5 ? -1 : 1;
    for (let l = 7 + R() * 3; l < pa.len - 5; l += 9 + R() * 3) {
      const i = pa.pts.findIndex((q) => q.l >= l); if (i < 1) continue;
      const A = pa.pts[i - 1], B = pa.pts[i], tx = B.x - A.x, tz = B.z - A.z, tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * side, nz = tx / tl * side;
      let s = null;
      for (let d = B.w; d > .4; d -= .2) if (f(B.x + nx * d, B.z + nz * d) > .85) { s = { x: B.x + nx * d, z: B.z + nz * d }; break; }
      if (s && free(s.x, s.z, 1.4)) cluster(s.x, s.z, kinds[Math.floor(R() * 4)], Math.atan2(-nx, -nz));
      side = -side;
    }
  }
  // braziers in the bigger chambers, two by the chest
  const deep = LY.deep, din = Math.atan2(deep.x - deep.from.x, deep.z - deep.from.z);
  for (const nd of LY.nodes) if ((nd.kind === 'chamber' && nd.r > 7) || (den && nd.kind === 'entry')) for (let k = 0; k < (den && nd.kind === 'entry' ? 2 : 1); k++) {
    const s = spot(nd, 2.2, 99, .55); if (!s || !free(s.x, s.z, 1.5)) continue;
    const b = brazier(stat, s.x, ground(s.x, s.z), s.z); flames.add(b.x, b.y, b.z, 2.2); used.push({ x: s.x, z: s.z, r: 1.6 });
    lamps.push({ x: b.x, y: b.y + 1, z: b.z, color: '#ff8a3a', r: 15, i: 3 }); pools.push({ x: b.x, y: ground(b.x, b.z) + .07, z: b.z, r: 8, color: '#ff8030', k: .38 });
    cols.push({ type: 'circle', x: s.x, z: s.z, r: .6 });
  }
  // ---------------- the chest, at the far side of the deepest chamber
  let cp = null;
  for (let d = deep.r * .62; d > 0 && !cp; d -= .3) { const x = deep.x + Math.sin(din) * d, z = deep.z + Math.cos(din) * d; if (f(x, z) > 1.7) cp = { x, z }; }
  cp = cp || { x: deep.x, z: deep.z };
  const rich = def.kind === 'treasure';
  const chest = P.makeChest(rich ? 'legendary' : 'rare');
  chest.root.position.set(cp.x, ground(cp.x, cp.z), cp.z); chest.root.rotation.y = Math.atan2(deep.x - cp.x, deep.z - cp.z); root.add(chest.root);
  cols.push(...P.collidersToWorld(chest)); used.push({ x: cp.x, z: cp.z, r: 2.4 });
  for (const sx of [-1, 1]) {
    const a = chest.root.rotation.y + sx * 1.2 + Math.PI, x = cp.x - Math.sin(a) * -2.1, z = cp.z - Math.cos(a) * -2.1;
    if (f(x, z) < .7) continue;
    const b = brazier(stat, x, ground(x, z), z, 1); flames.add(b.x, b.y, b.z, 2.1); cols.push({ type: 'circle', x, z, r: .6 });
    lamps.push({ x: b.x, y: b.y + 1, z: b.z, color: '#ff9a40', r: 13, i: 3 }); pools.push({ x, y: ground(x, z) + .07, z, r: 7, color: '#ff8a30', k: .38 });
  }
  if (rich) { // a heap of coins and the bones of whoever got here first
    for (let i = 0; i < 26; i++) { const a = R() * TAU, d = .7 + R() * 1.2, x = cp.x + Math.sin(a) * d, z = cp.z + Math.cos(a) * d; tcyl(stat, .08, .08, .03, i % 3 ? '#e8b838' : '#c8962a', x, ground(x, z) + .02 + (i % 4) * .02, z, 6, { noShadow: true }); }
  }
  // ---------------- dressing: stalagmites, rubble, bones, roots, puddles
  for (const nd of LY.nodes) {
    if (nd.arena) continue; // (dressed below)
    const nS = Math.round(nd.r * .9);
    for (let i = 0; i < nS; i++) {
      const s = R() < .6 ? spot(nd, .5, 2, 1.25) : spot(nd, -2.2, -.3, 1.45); if (!s || !free(s.x, s.z, .8)) continue;
      const fv = f(s.x, s.z), y = ground(s.x, s.z), n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const h = (k ? .6 : 1.2) + R() * (fv > 0 ? 1.6 : 2.6), r = h * (.16 + R() * .06), ox = k ? (R() - .5) * .9 : 0, oz = k ? (R() - .5) * .9 : 0;
        cone(stat, r, h, k % 2 ? '#4a4038' : '#3e352e', s.x + ox, y + h / 2 - .05, s.z + oz, 5);
        cone(stat, r * .45, h * .35, '#6a5e52', s.x + ox, y + h * .82, s.z + oz, 5, { noShadow: true });
      }
      if (fv > 0) cols.push({ type: 'circle', x: s.x, z: s.z, r: .45 }), used.push({ x: s.x, z: s.z, r: .8 });
    }
    // bones
    const nB = nd.kind === 'entry' ? 1 : 2 + Math.floor(R() * 3);
    for (let i = 0; i < nB; i++) {
      const s = spot(nd, .8, 99, .8); if (!s) continue;
      const y = ground(s.x, s.z);
      for (let k = 0; k < 3 + Math.floor(R() * 3); k++) { const x = s.x + (R() - .5) * 1.1, z = s.z + (R() - .5) * 1.1, a = R() * TAU, l = .25 + R() * .35; rod(stat, [x, y + .04, z], [x + Math.sin(a) * l, y + .04, z + Math.cos(a) * l], .035, k % 2 ? '#d8cfb8' : '#c4baa0', 4, { noShadow: true }); }
      if (R() < .6) { const sk = skull(stat, 2.6, '#d8cfb8', '#100c0a'); sk.position.set(s.x, y + .14, s.z); sk.rotation.set(R() * .4, R() * TAU, R() * .4); }
    }
  }
  for (let i = 0; i < 220; i++) { // rubble
    const x = bx0 + R() * (bx1 - bx0), z = bz0 + R() * (bz1 - bz0), fv = f(x, z); if (fv < .4 || fv > 4 || inPuddle(x, z) || inArena(x, z, -TIERS * TIER_W) || inObst(x, z, .3)) continue;
    const r = .06 + R() * .16, m = new THREE.Mesh(rockGeo[i % 2], mat(i % 3 ? '#4e443b' : '#3a322c')); m.position.set(x, ground(x, z) + r * .3, z); m.scale.set(r, r * .6, r); m.rotation.y = R() * 3; stat.add(m);
  }
  for (let i = 0, made = 0; i < 400 && made < 26; i++) { // roots creeping down over the rock lip and across the floor
    const x = bx0 + R() * (bx1 - bx0), z = bz0 + R() * (bz1 - bz0), fv = f(x, z); if (fv < -1.6 || fv > -1 || onRim(x, z, 2)) continue;
    const gx = f(x + .5, z) - f(x - .5, z), gz = f(x, z + .5) - f(x, z - .5), gl = Math.hypot(gx, gz) || 1, ux = gx / gl, uz = gz / gl;
    const a = [x, ground(x, z) + .1, z], b = [x + ux * 1.4 + (R() - .5) * .5, 0, z + uz * 1.4 + (R() - .5) * .5], c = [b[0] + ux * (.6 + R()) + (R() - .5), 0, b[2] + uz * (.6 + R()) + (R() - .5)];
    b[1] = ground(b[0], b[2]) + .25; c[1] = ground(c[0], c[2]) + .03;
    const cl = R() < .5 ? '#4a3424' : '#5a4230';
    rod(stat, a, b, .07, cl); rod(stat, b, c, .045, cl);
    if (R() < .6) rod(stat, b, [b[0] + (R() - .5) * 1.2, b[1] - .2, b[2] + (R() - .5) * 1.2], .03, cl, 4, { noShadow: true });
    made++;
  }
  for (const p of puddles) {
    const c = Math.cos(p.rot), s = Math.sin(p.rot);
    for (const [k, col, y] of [[1, '#16242a', 0], [.55, '#24404a', .005]]) {
      const geo = new THREE.CircleGeometry(1, 12); geo.rotateX(-Math.PI / 2); own.push(geo);
      const m = new THREE.Mesh(geo, mat(col)); m.position.set(p.x + (k < 1 ? c * p.rx * .2 : 0), p.y + y, p.z - (k < 1 ? s * p.rx * .2 : 0)); m.scale.set(p.rx * k, 1, p.rz * k); m.rotation.y = -p.rot; stat.add(m);
    }
    ball(stat, .04, '#cfe8f0', p.x - p.rx * .3, p.y + .02, p.z, 0, { basic: true, noShadow: true });
  }
  const arena = A ? buildArena(root, stat, own, { A, R, ground, arcN, ARCS, lamps, pools, flames, cols, used, cp }) : null, AG = arena?.gate || null;
  const gateShut = (x, z) => { if (!AG?.closed) return false; const dx = x - AG.x, dz = z - AG.z, d = Math.hypot(dx, dz); return d > AG.rIn && d < AG.rOut && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - AG.ent), Math.cos(Math.atan2(dx, dz) - AG.ent))) < AG.half; };
  // round 30 (Roy): the way out at the cave's end. Once every monster and its keeper are down, a shaft of daylight and a
  // knotted rope show by the deepest chamber's wall, and T there takes her straight out (the mouth still works too)
  const exitAt = (() => { const a = din + Math.PI / 2; for (const s of [1, -1]) { const x = deep.x + Math.sin(a * s) * deep.r * .5, z = deep.z + Math.cos(a * s) * deep.r * .5; if (f(x, z) > 1.6) return { x, z }; } return { x: deep.x - Math.sin(din) * deep.r * .3, z: deep.z - Math.cos(din) * deep.r * .3 }; })();
  const way = new THREE.Group(); way.visible = false; root.add(way);
  {
    const ey = ground(exitAt.x, exitAt.z); way.position.set(exitAt.x, ey, exitAt.z);
    const sg = new THREE.CylinderGeometry(.9, 1.5, 16, 16, 1, true), sm = new THREE.MeshBasicMaterial({ color: '#fff0c8', transparent: true, opacity: .16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    own.push(sg, sm); const shaft = new THREE.Mesh(sg, sm); shaft.position.y = 8; way.add(shaft);
    const pg = new THREE.CircleGeometry(1.7, 24), pm = new THREE.MeshBasicMaterial({ color: '#fff2d0', transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    pg.rotateX(-Math.PI / 2); own.push(pg, pm); const pool = new THREE.Mesh(pg, pm); pool.position.y = .06; way.add(pool);
    tcyl(way, .045, .045, 13, '#7a5a36', 0, 6.8, 0, 5);
    for (let k = 0; k < 10; k++) ball(way, .085, '#6a4a2a', 0, .6 + k * .55, 0, 0);
    way.userData = { shaft: sm, pool: pm };
  }
  // ---------------- caves2: the obstacles dressed, and crystals growing out of the walls (all baked into the cave's few draws)
  if (big) {
    const ROCKS = ['#4a3c32', '#524236', '#45382f', '#3e342c'], TIP = '#7a6c5e', XG = new THREE.OctahedronGeometry(1, 0); own.push(XG);
    const crystal = (x, y, z, h, w, tilt, ry, col) => { const m = new THREE.Mesh(XG, mat(col, { basic: true, fog: false })); /* (unfogged: they glow through the cave's dark) */ m.position.set(x, y + h * .45, z); m.scale.set(w, h, w); m.rotation.set(tilt, ry, tilt * .5); m.castShadow = false; stat.add(m); return m; };
    const glow = (x, z, r, i, k = .4) => { const y = ground(x, z); lamps.push({ x, y: y + 1.4, z, color: ACC, r: r * 1.6, i }); pools.push({ x, y: y + .07, z, r, color: ACC, k }); };
    for (const o of obst) {
      const y0 = ground(o.x, o.z);
      if (o.kind === 'column') { // a dripstone column, floor to the dark: drums of flowstone, knobs and a skirt of little spikes
        tcyl(stat, o.r * .72, o.r * 1.25, 1.6, ROCKS[0], o.x, y0 + .8, o.z, 7);
        tcyl(stat, o.r * .55, o.r * .72, 2.4, ROCKS[1], o.x, y0 + 2.8, o.z, 7);
        tcyl(stat, o.r * .9, o.r * .55, 2.2, ROCKS[2], o.x, y0 + 5.1, o.z, 7);
        for (let i = 0; i < 5; i++) { const a = R() * TAU, d = o.r * (1.05 + R() * .45), h = .5 + R() * 1.1; cone(stat, .16 + R() * .14, h, ROCKS[3], o.x + Math.sin(a) * d, y0 + h / 2 - .05, o.z + Math.cos(a) * d, 5); }
        for (let i = 0; i < 3; i++) { const a = R() * TAU; ball(stat, o.r * (.3 + R() * .2), ROCKS[i % 4], o.x + Math.sin(a) * o.r * .8, y0 + .6 + R() * 3, o.z + Math.cos(a) * o.r * .8, 0); }
        cols.push({ type: 'circle', x: o.x, z: o.z, r: o.r * 1.15 });
      } else if (o.kind === 'stand') { // a stand of tall stalagmites, wet tips
        const n = 4 + Math.floor(R() * 3);
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + R() * .6, d = i ? o.r * (.35 + R() * .5) : 0, h = (i ? 1.3 : 2.6) + R() * 1.6, r = h * (.17 + R() * .05), x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d;
          cone(stat, r, h, ROCKS[i % 4], x, y0 + h / 2 - .05, z, 6); cone(stat, r * .42, h * .3, TIP, x, y0 + h * .84, z, 6, { noShadow: true });
        }
        cols.push({ type: 'circle', x: o.x, z: o.z, r: o.r });
      } else if (o.kind === 'crystal') { // a crystal outcrop on a rock heap, glowing in the cave's colour
        rock(o.x, y0 + .1, o.z, o.r * .8, BOULDER[1], .55);
        const n = 5 + Math.floor(R() * 4);
        for (let i = 0; i < n; i++) { const a = R() * TAU, d = R() * o.r * .6, h = (i ? .7 : 1.6) + R() * 1.1; crystal(o.x + Math.sin(a) * d, y0 + o.r * .25, o.z + Math.cos(a) * d, h, h * (.16 + R() * .06), (R() - .5) * .9, R() * TAU, i % 3 ? ACC : '#ffffff'); }
        glow(o.x, o.z, 5.5, 1.8, .45);
        cols.push({ type: 'circle', x: o.x, z: o.z, r: o.r });
      } else { // a pit: a ring of broken stones round a dark shaft (in fire country, embers far down)
        const n = 9 + Math.floor(o.r * 3);
        for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * .3, d = o.r + .35 + R() * .25, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d; rock(x, ground(x, z) + .05, z, .28 + R() * .22, BOULDER[i % 4], .6); }
        if (def.fire) pools.push({ x: o.x, y: y0 - 2.4, z: o.z, r: o.r * 1.4, color: '#ff5a20', k: .5 });
        cols.push({ type: 'circle', x: o.x, z: o.z, r: o.r + .2 });
      }
      used.push({ x: o.x, z: o.z, r: o.r + 1 });
    }
    // crystals out of the walls: clusters along the lit rock faces, a few with a glow round them
    for (let i = 0, made = 0, lit = 0; i < 700 && made < 22 + LY.nodes.length * 3; i++) {
      const x = bx0 + R() * (bx1 - bx0), z = bz0 + R() * (bz1 - bz0), fv = f(x, z); if (fv < -1 || fv > -.15 || onRim(x, z, 2) || z > 4) continue;
      const y = ground(x, z), n = 2 + Math.floor(R() * 3), gx = f(x + .5, z) - f(x - .5, z), gz = f(x, z + .5) - f(x, z - .5), lean = Math.atan2(gx, gz);
      for (let k = 0; k < n; k++) { const h = .45 + R() * .8; crystal(x + (R() - .5) * .5, y - .1, z + (R() - .5) * .5, h, h * .2, .5 + R() * .4, lean + (R() - .5) * .8, k ? ACC : '#ffffff'); }
      if (lit < 6 + LY.nodes.length && R() < .45) { glow(x + gx * .8, z + gz * .8, 3.6, 1.1, .3); lit++; }
      made++;
    }
  }
  // ---------------- the mouth: daylight falling in from outside
  const M = LY.mouth;
  lamps.push({ x: M.x, y: 3.2, z: M.z - .5, color: '#fff0d0', r: 14, i: 4.5, flicker: false });
  pools.push({ x: M.x, y: ground(M.x, M.z) + .08, z: M.z + .2, r: 6.5, color: '#fff2d8', k: .35 });
  flames.build(root, own);
  glowPools(root, own, pools);
  P.bake(stat);
  // BETA ONLINE: a boss cave dresses itself to match its keeper (online/bosscaves.js: palette, props, light, the realm's sky)
  const DZ = def.dress?.({ g, root, stat, own, cols, lamps, LY, A, ground, floor: f, R, cp, used }) || null;
  root.visible = false;
  // ---------------- the realm
  const arrive = { x: 0, z: 5.5 };
  const pts = { shore: arrive, arrive, mouth: M, chest: cp, exit: FAR };
  LY.nodes.forEach((nd, i) => { pts['n' + i] = { x: nd.x, z: nd.z }; });
  // the nearest open floor to (x, z) with `clear` metres of it all round: off the walls, the puddles and anything solid
  // (drops, the haunch: whatever she must walk up to); searched outward in rings
  const floorSpot = (x, z, clear = 1) => {
    const ok = (px, pz) => f(px, pz) >= clear + .3 && !inPuddle(px, pz) && pz < M.z - 1
      && cols.every((c) => Math.hypot(px - c.x, pz - c.z) > (c.type === 'box' ? Math.hypot(c.hw, c.hd) : c.r) + Math.min(clear, 1) * .7);
    if (ok(x, z)) return { x, z };
    for (let d = .5; d < 30; d += .5) for (let i = 0, n = Math.max(8, Math.round(d * 5)); i < n; i++) {
      const a = i / n * TAU, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; if (ok(px, pz)) return { x: px, z: pz };
    }
    return { x: arrive.x, z: arrive.z };
  };
  const mouthW = den ? 5.5 : 1.6; // how far across the way out leads out
  const realm = {
    id: 'interior:cave:' + def.id, kind: 'cave', root, colliders: cols, lamps, surface: 'cave', fogNear: den ? 4 : 1, fogFar: den ? 32 : 24, points: pts, floorSpot,
    music: 'rl_cave', // round 33b: the caves' theme (songs33.js; our own score plays rx_cave for it)
    sky: { sun: '#8a7c98', sunI: .35, sky: '#8a7c96', ground: '#3a2e24', hemiI: 1.25, fog: '#060508', night: 1, lamps: true },
    ground, layout: LY, chest, own, arenaGate: AG, rope: way, obstacles: obst, ...(DZ?.realm || {}), // (obstacles: caves2's columns, stands, crystals and pits; rope: the way out's group, shaft and knotted rope: tests/cave_rope.mjs)
    waterLevel: (x, z) => { const pd = inPuddle(x, z); return pd ? pd.p.y : null; },
    inBounds: (x, z) => x > bx0 && x < bx1 && z > bz0 && z < bz1,
    blocked: (x, z) => f(x, z) < .25 || z > M.z + 1.2 || gateShut(x, z),
    update(dt, tt) {
      if (realm._tt === tt) return; realm._tt = tt;
      flames.update(tt);
      chest.update?.(dt, tt);
      const p = g.player;
      // the arena gate (Damalis' den): shut behind her once she is on the sand with its keeper alive, open when it falls
      // (or she is not in there: dead, carried out)
      const alive = (realm.boss || []).some((e) => !e.dead && g.enemies.includes(e));
      if (AG) {
        const inside = p && !p.dead && Math.hypot(p.pos.x - AG.x, p.pos.z - AG.z) < AG.rIn - 1.6;
        if (!AG.closed && alive && inside && !I.busy) {
          AG.closed = true; AG.bars.visible = true; audio.sfxPlay('clang'); g.shake?.(.35);
          g.ui?.toast?.(t(def.gateText || L('השער נטרק מאחורייך! אין דרך החוצה עד שהיא תיפול.', 'The gate slams shut behind you! No way out until she falls.')), 3800);
        } else if (AG.closed && (!alive || !p || p.dead || Math.hypot(p.pos.x - AG.x, p.pos.z - AG.z) > AG.rIn + 1)) {
          AG.closed = false; audio.sfxPlay('clang');
          if (!alive && p && !p.dead) g.ui?.toast?.(t(L('השער של הזירה נפתח.', 'The arena gate grinds open.')), 3000);
        }
        const tk = AG.closed ? 1 : 0; AG.k += clamp(tk - AG.k, -dt / 1.4, dt / .35);
        AG.bars.position.y = -4.6 * (1 - AG.k * AG.k * (3 - 2 * AG.k)); AG.bars.visible = AG.k > .002;
      }
      // the way out at the far end: everything that lived here is down
      const clear = !alive && (realm.spawned || []).every((e) => e.hp <= 0) && !g.enemies.some((e) => !e.dead && !e.animal); // (killed, not cleared away by her own fall)
      if (clear && !realm.cleared && !realm.ropeDown && p && !p.dead) g.ui?.toast?.(t(L('המערה נוקתה. בקצה המערה מחכה חבל שמוביל החוצה.', 'The cave is clear. At its far end a rope leads up and out.')), 4200);
      if (realm.ep != null) cycleTick(p);
      // Roy 2.11 (#6, "There's no rope inside the cave anymore"): the rope was tied to `clear` frame by frame, so anything that
      // made the cave look busy again after she had cleared it pulled it back up while she was on her way to it: online, the
      // 15-minute cycle filling the cave again round her (cycleTick), or a monster another page made in here. Once it is down
      // it stays down for the rest of her visit (her way out; online the only one Roy asked for); a new visit starts it up again.
      if (clear) realm.ropeDown = true;
      realm.cleared = clear; way.visible = !!realm.ropeDown;
      if (way.visible) { const pu = .7 + .3 * Math.sin(tt * 2.2); way.userData.shaft.opacity = .16 * pu; way.userData.pool.opacity = .3 * pu; }
      if (p && !p.dead && !g.cutscene && !I.busy && Math.abs(p.pos.x - M.x) < mouthW && p.pos.z > M.z - .2 && Math.hypot(p.pos.x - M.x, p.pos.z - (M.z + .4)) < mouthW) I.leave();
      // all done here (Roy, round 22): she opened the chest on this visit, nothing is left alive and nothing a story holds
      // her for (g.caveHolds: fn(realm, def) -> true to keep her): a short beat, then out she goes
      // online (Roy 27.10: "no need for an exit rope outside if the exit is automatic. Make only a rope"): no auto exit, the rope
      if (p && !p.dead && !g.cutscene && !I.busy && realm.openedNow && !isOnline()) {
        const fine = !g.enemies.some((e) => !e.dead && !e.animal) && !(g.caveHolds || []).some((h) => h(realm, def)) && !g.ui?.questOpen;
        realm.doneT = fine ? (realm.doneT || 0) + dt : 0;
        if (realm.doneT > 2.4) { realm.openedNow = false; I.autoLeave(); }
      }
    },
    // on every visit: the chest's state, the monsters, the interactions
    enter(def2) {
      const its = [];
      sweepCaves(g); // (online: the cycles that are over end, the chests that are due fill, this one too)
      realm.def2 = def2; realm.fell = false; realm.openedNow = false; realm.doneT = 0; realm.ropeDown = false; // (a new visit: the rope is up until she clears it)
      if (AG) { AG.closed = false; AG.k = 0; AG.bars.visible = false; AG.bars.position.y = -4.6; }
      stock(def2);
      // the chest (its cond: while it is shut; online it fills again with the next cycle, even while she is in here)
      its.push(g.addInteract({
        pos: { x: cp.x, z: cp.z }, r: 2.4, h: 1.9, label: TX.open,
        cond: () => g.world.realm === realm && !chest.opened && !chest.mimicAway, // (mimicAway: the Cowardly Mimic has it, mimic.js)
        onUse: () => openCaveChest(g, realm, def2, realm.lv),
      }));
      its.push(g.addInteract({ pos: { x: M.x, z: M.z - 1.4 }, r: 2.2, h: 2.4, kind: 'quiet', label: L('לצאת מהמערה', 'Leave the cave'), cond: () => g.world.realm === realm, onUse: () => I.leave() }));
      its.push(g.addInteract({ pos: { x: exitAt.x, z: exitAt.z }, r: 2.4, h: 2.4, label: L('לטפס החוצה מהמערה', 'Climb out of the cave'), cond: () => g.world.realm === realm && !!realm.ropeDown, onUse: () => I.autoLeave({ quiet: true }) }));
      return its;
    },
  };
  // the chest as it stands for her, and the monsters: on every visit, and online again when a new cycle begins in here
  function stock(def2) {
    let lv = Math.max(1, Math.round(def2.level || g.hero?.level || 1));
    const looted = chestLooted(g, def2.id);
    realm.cleared = false; way.visible = !!realm.ropeDown; // (a cycle filling the cave while she is in here leaves her rope down)
    if (looted && !chest.opened) { chest.opened = true; chest.lid.rotation.x = chest.openAngle; }
    else if (!looted && chest.opened) P.resetChest(chest);
    if (chest.ring) chest.ring.visible = !looted; if (chest.sparkles) chest.sparkles.visible = !looted;
    // monsters: a group in each chamber (the deepest one tougher), at most four groups
    // round 33 (spec 7): a cave's monsters come from its own pool, each at a level drawn (seeded per visit) inside the band its
    // entrance sign shows (monsterdb.js caveRun); a hall's group rolls its leader once. Without monsterdb: the old pools.
    // BETA ONLINE (Roy 28.10: "players entering the same cave should be in the same instance and see the same monsters"): the
    // monsters are drawn from the cave and the world clock's cycle (caverest.js, online/authority.js caveEpoch), not from her own
    // visits and Math.random, and each is named by its place in the draw (cv:cave:cycle:n), so everyone in the cave in one cycle
    // has the same ones; one page runs each, the others show it, a kill is a kill for all. The campaign draws as before.
    const EP = isOnline() && g.netAuth ? g.netAuth.caveEpoch() : null, rnd0 = Math.random, n0 = g.enemies.length;
    if (EP != null) Math.random = seeded('cave:' + def2.id + ':' + EP);
    try {
    const RUN = def2.den || !g.mdb ? null : g.mdb.caveRun(def2, g.stage, EP);
    if (EP != null && !def2.level && RUN) lv = Math.max(1, RUN.D.recommendedLevel | 0); // (online: the cave's own level, not hers, so the keeper is the same for all)
    // online, fuller (Roy 28.10: "caves should be fuller: noticeably more monsters per hall, +50-80%, scaled to the cave's level
    // band"): x1.5 in the lowest band up to x1.8 in the highest (monsterdb.js caveConfig tier; a boss cave by its level)
    const tier = RUN?.D.tier || (lv < 10 ? 1 : lv < 25 ? 2 : lv < 50 ? 3 : lv < 100 ? 4 : 5), FULL0 = EP != null ? 1.5 + .075 * (tier - 1) : 1, CAVE_MORE = CAVE_LV.on() && !def2.bossCave ? CAVE_LV.more(tier) : 1, FULL = FULL0 * CAVE_MORE; // (Roy 09.11, lvl51: caves hold +30-50% more monsters: aggression.js CAVE)
    realm.full = FULL;
    let nth = 0; // (online: each monster built on its own seeded stream, so a page that has built that kind before, its caches warm, draws the rest the same)
    const pool = def2.pool?.length ? def2.pool.filter((k) => ETYPES[k]) : RUN ? RUN.D.pool.filter((k) => ETYPES[k]) : lv < 6 ? ['skeleton', 'scorpion', 'hound', 'skeleton'] : lv < 12 ? ['skeleton', 'scorpion', 'shade', 'stoneSoldier', 'hound'] : ['skeleton', 'shade', 'stoneSoldier', 'scorpion', 'serpent', 'hound'];
    const pick = () => (RUN ? pool[Math.floor(RUN.r() * pool.length)] : pool[Math.floor(Math.random() * pool.length)]);
    const halls = LY.nodes.filter((q) => q.kind === 'chamber' || q.kind === 'grotto').sort(() => Math.random() - .5).slice(0, big ? 6 : 3); // (caves2: every hall of a bigger cave is held)
    const boss = [];
    const put = (nd, type, o = {}) => {
      let s = null;
      for (let k = 0; k < 30 && !s; k++) { const a = Math.random() * TAU, d = Math.random() * nd.r * (FULL > 1 ? .62 : .55), x = nd.x + Math.sin(a) * d, z = nd.z + Math.cos(a) * d; if (f(x, z) > 1.2 && Math.hypot(x - cp.x, z - cp.z) > 2 && !inObst(x, z, .9)) s = { x, z }; }
      if (!s) return null;
      const lv0 = ETYPES[type]?.fixedLv || o.level || (RUN ? RUN.level() : lv), level = o.leader && !ETYPES[type]?.fixedLv ? leaderLevel(lv0) : lv0, r0 = Math.random; if (EP != null) Math.random = seeded('cave:' + def2.id + ':' + EP + ':m' + nth++); // (a leader: +4, Roy 29.10; BETA ONLINE bestiary: a species' own level, online/bestiary.js)
      try { return g.spawnEnemy(type, s.x, s.z, { level, elite: !!o.elite, leader: !!o.leader, ...(CAVE_LV.on() && !def2.bossCave ? { cave: true } : {}) }); } catch (e) { console.warn('interiors: spawn', type, e); return null; } finally { Math.random = r0; } // (round 33: the night layer follows the clock in here too)
    };
    halls.forEach((nd, hi) => { const t0 = pick(), n = Math.round((nd.kind === 'grotto' ? 1 + (Math.random() < .5) : 2 + (Math.random() < .5)) * FULL), ld = RUN ? RUN.leader(hi, n) : false; for (let i = 0; i < n; i++) put(nd, i && Math.random() < .5 && !ld ? pick() : t0, { leader: ld && i === 0 }); });
    // the deepest chamber's keeper: a cyclops or a tough one of the pack, unless another story lives here (giants.js: Damalis)
    const lair = def2.keeper?.(def2, { deep, lv, realm, ground, floor: f }) || g.giants?.caveBoss?.(def2, { deep, lv, realm, ground, floor: f }); // (a boss cave's own keeper: online/bosscaves.js)
    // caves2 (Roy 19.11: "every cave should have a mini-boss of the strongest monster in the cave"): the mini-boss is the
    // strongest kind the cave holds (its halls' pool and the keeper it had), an elite AND a group leader at once: the elite's
    // size and numbers, the leader's +4 levels, hit points, blows, EXP, title and drops (monsterdb.js initEnemy, dropsFor)
    const BYL = g.obest?.BY_ID, power = (k) => (BYL?.[k] ? 1e6 + BYL[k].lv : (ETYPES[k]?.hp || 0) * (ETYPES[k]?.dmg || 1));
    const strongest = (list) => list.filter((k) => ETYPES[k]).reduce((a, k) => (!a || power(k) > power(a) ? k : a), null);
    const mini = (nd, type, level, keep = true) => { const b = put(nd, type, { elite: true, leader: true, level }); if (b) { b.miniBoss = true; if (keep) boss.push(b); } return b; }; // (keep: the deepest chamber's keeper, realm.boss)
    if (lair) {
      boss.push(...lair);
      // a boss cave keeps its boss in the arena; the mini-boss waits in the hall before it, the strongest of the halls' kind
      if (big && def2.bossCave && deep.from && deep.from.kind === 'chamber') { const mt = strongest(pool); if (mt) mini(deep.from, mt, Math.max(1, lv - 6), false); } // (not realm.boss: the arena gate answers to the boss alone)
    } else {
      const k0 = RUN?.D.keeper && ETYPES[RUN.D.keeper] ? RUN.D.keeper : lv >= 8 ? 'cyclops' : pick(); // (BETA ONLINE: the region's elite keeps its cave, online/bestiary.js)
      const bt = big ? strongest([k0, ...pool]) || k0 : k0;
      const b = big ? mini(deep, bt, RUN ? RUN.D.max : lv + 1) : put(deep, bt, { elite: true, level: RUN ? RUN.D.max : lv + 1 }); if (b && !big) boss.push(b); // (the keeper: the top of the band the sign shows)
      for (let i = 0, n = Math.round((1 + (Math.random() < .5)) * FULL); i < n; i++) { const e = put(deep, pick()); if (e) boss.push(e); }
    }
    realm.boss = boss;
    } finally { Math.random = rnd0; }
    realm.lv = lv;
    realm.spawned = g.enemies.slice(n0).filter((e) => !e.dead && !e.animal);
    realm.ep = EP; realm.down = new Set();
    if (EP == null) return;
    realm.spawned.forEach((e, i) => { if (!e.netId) { e.netId = 'cv:' + def2.id + ':' + EP + ':' + i; e._netSp = [e.type, e.level | 0, (e.elite ? 1 : 0) | (e.leader ? 2 : 0), 0]; } }); // (_netSp: a page that meets them without having drawn them makes them too)
    // the ones of this cycle already down (Roy 28.10: "kills are shared and stay dead for the rest of the cycle even for someone
    // entering later"): what she knows (her own kills, ones she saw fall: g.flags), what the server keeps (online/cavecycle.js,
    // fetched as she came near the mouth), and, a moment later, the server's answer to this visit; a player in here already
    // tells her too (online/authority.js: a name that fell on their page falls on hers)
    noteKills(g, def2.id, [], EP, realm.spawned.length);
    bury(def2, [...killsOf(g, def2.id, EP), ...(g.caveNet?.known(def2.id, EP) || [])], true);
    g.caveNet?.fetch(def2.id, EP).then((list) => { if (g.world.realm === realm && realm.ep === EP && list?.length) bury(def2, list, false); }).catch(() => {});
    if (realm.down.size && realm.down.size >= realm.spawned.length) {
      realm.cleared = true; realm.ropeDown = true; way.visible = true;
      g.ui?.toast?.(t(L('המערה כבר נוקתה במחזור הזה. המפלצות יחזרו בעוד ', 'This cave was cleared this cycle. Its monsters return in ')) + t(restText(cycleLeft(g), L)) + '.', 4200);
    }
  }
  // the ones down this cycle: gone from here without a sound (now: at the door, before she sees them)
  function bury(def2, list, now) {
    const fresh = [];
    for (const i of list) {
      const e = realm.spawned[i]; if (!e || realm.down.has(i)) continue;
      realm.down.add(i); fresh.push(i);
      if (e.dead) continue;
      e.hp = 0; e._rewarded = true; e._netQuiet = true;
      if (g.netAuth?.bury) g.netAuth.bury(e); else e.dispose();
    }
    if (fresh.length) noteKills(g, def2.id, fresh, realm.ep, realm.spawned.length);
    if (fresh.length) g.enemies = g.enemies.filter((e) => !e.dead || !realm.spawned.includes(e));
    void now;
  }
  // online, every frame in here: her fall locks her out until the next cycle; the kills are kept (and told to the server);
  // a new cycle fills the cave again (and its chest)
  function cycleTick(p) {
    const def2 = realm.def2; if (!def2) return;
    // Roy 28.10: "If a player dies inside a cave, they cannot re-enter that cave until the next cycle"; she rises outside
    if (p?.dead && !realm.fell) { realm.fell = true; lockCave(g, def2.id); }
    else if (realm.fell && p && !p.dead && !I.busy && !g.cutscene) {
      realm.fell = false; I.leave().then(() => g.ui?.toast?.(t(lockText(lockLeft(g, def2.id), L)), 5200));
      return;
    }
    const fresh = [], tell = [];
    realm.spawned.forEach((e, i) => { if (e.dead && e.hp <= 0 && !realm.down.has(i)) { realm.down.add(i); fresh.push(i); if (!e._remoteKill || e._n?.own) tell.push(i); } });
    if (fresh.length) { noteKills(g, def2.id, fresh, realm.ep, realm.spawned.length); if (tell.length) g.caveNet?.report(def2.id, realm.ep, tell); }
    // a new cycle while she is in here: the cave fills again (not in the middle of a keeper's fight: when it is over; not a
    // boss cave whose keeper she felled and that is still away for her, online/bosscaves.js respawnMin)
    if (g.netAuth && g.netAuth.caveEpoch() !== realm.ep && !I.busy && !g.cutscene && !(realm.boss || []).some((e) => !e.dead && e.engaged) && !(def2.bossCave && g.bossCaves?.back?.(def2.id) > 0)) {
      for (const e of g.enemies) if (!e.dead && !e.animal && !e.story) e.dispose();
      g.enemies = g.enemies.filter((e) => !e.dead);
      sweepCaves(g);
      stock(def2);
      realm.openedNow = false; realm.doneT = 0;
      g.ui?.toast?.(t(L('מחזור חדש: המערה התמלאה שוב.', 'A new cycle: the cave has filled again.')), 3600);
    }
  }
  return realm;
}
function openCaveChest(g, R, def, lv) {
  const c = R.chest; if (c.opened || R.opening) return;
  if ((R.boss || []).some((e) => !e.dead && g.enemies.includes(e))) {
    g.ui.toast(t(L('משהו עדיין שומר על התיבה. קודם תטפלי בו.', 'Something still guards the chest. Deal with it first.')), 2600); audio.sfxPlay('clang'); return;
  }
  // the Cowardly Mimic (Roy 19.11, mimic.js): a chest that rolled the Mimic runs away instead; caught, it pays below, once
  if (g.mimic?.caveChest({ R, def, lv, pay: (at) => payCaveChest(g, R, def, lv, at) })) return;
  R.opening = true; audio.sfxPlay('chest');
  P.openChest(c).then(() => {
    R.opening = false;
    payCaveChest(g, R, def, lv);
  });
}
// the cave chest's loot (the one place it is paid: an ordinary open, or the Mimic caught; `at`: where the relic shines)
function payCaveChest(g, R, def, lv, at) {
  const c = R.chest, rich = def.kind === 'treasure';
  {
    if (c.ring) c.ring.visible = false; if (c.sparkles) c.sparkles.visible = false;
    g.flags['cave_' + def.id] = true; chestTaken(g, def.id); // (online: a time it fills again, caverest.js)
    const items = [[chestWeapon(lv, Math.random, g.hero.level, rich, def), 1], ['drachma', Math.round((rich ? 60 : 15) + lv * (rich ? 12 : 5) * (.8 + Math.random() * .5))]];
    items.push([potionFor(Math.random() < .65 ? 'hp' : 'mp', lv), rich ? 2 : 1]);
    if (!rich && Math.random() < .12) items.push(['treasure_map', 1]);
    if (!rich && Math.random() < .15) items.push(['lore_scroll', 1]);
    const relic = rich || Math.random() < .06;
    if (relic) items.push(['relic', 1]);
    for (const [id, n] of items) if (id) g.give?.(id, n); // (BETA ONLINE: chestWeapon is null more often than not, drops.js DROPS.online)
    R.openedNow = true; R.doneT = 0; // (the realm's update lets her out once nothing else is left: round 22)
    if (relic) {
      at = at ? new THREE.Vector3(at.x, at.y + 1, at.z) : new THREE.Vector3(c.root.position.x, c.root.position.y + 1, c.root.position.z);
      g.fx?.spawn(at, 60, { colors: ['#7af0dc', '#fff6d0', '#c07cff'], speed: 5, gravity: -2, life: 1.6, spread: 1.2 });
      g.skillFx?.beam?.(new THREE.Vector3(at.x, at.y - 1, at.z), 1.4, '#7af0dc'); audio.sfxPlay('levelup');
      g.ui.toast(t(L('<b>שריד עתיק!</b> הסוחרים הנודדים ישלמו עליו הרבה.', '<b>An ancient relic!</b> The travelling traders will pay well for this.')), 5000);
    }
    g.autosave?.();
  }
}

// ================================================================== TEMPLES
// Local layout: the door at z +16 (the bottom of the screen), the nave north to the cella platform (z < -9.1) with the
// statue at its far end (z -14.6). The walls on the camera's side (+x, +z) are cut down low.
const TW = 7.5, TDOOR = 16, TBACK = -18, TPLAT = -9.1;
function shade(c, k) { return new THREE.Color(c).multiplyScalar(k).getStyle(); }
function mosaicTex(tint) {
  const T1 = new THREE.Color(tint).getStyle(), T2 = shade(tint, .6);
  return canvasTex(120, 208, (x, W, Hh) => {
    const px = (i, j, c) => { x.fillStyle = c; x.fillRect(i, j, 1, 1); };
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) px(i, j, (i * 7 + j * 13) % 11 === 0 ? '#ddd0b2' : (i + j) % 2 ? '#e8dcc0' : '#e4d7ba');
    // aisles: a small checker
    for (let j = 8; j < Hh - 8; j++) for (let i = 8; i < W - 8; i++) if ((i < 30 || i > 89) && ((i >> 2) + (j >> 2)) % 2) px(i, j, '#cdbf9f');
    // outer border: dark lines and a meander in the tint
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const e = Math.min(i, j, W - 1 - i, Hh - 1 - j);
      if (e === 1 || e === 7) px(i, j, '#3a2a22');
      else if (e >= 2 && e <= 6) {
        const u = (i < 8 || i > W - 9 ? j : i) % 6, v = e - 2; // a key pattern, 6 px period
        const on = v === 0 || (u === 0 && v < 4) || (v === 3 && u < 4) || (u === 3 && v >= 1 && v <= 3) || (v === 1 && u >= 2 && u <= 3);
        px(i, j, on ? T2 : '#e8dcc0');
      }
    }
    // the nave carpet: framed panels of rosettes and stars, joined by a wave band
    const cx0 = 34, cx1 = 85;
    for (let j = 12; j < Hh - 12; j++) for (let i = cx0; i <= cx1; i++) if (i === cx0 || i === cx1 || i === cx0 + 2 || i === cx1 - 2) px(i, j, '#3a2a22');
    for (let p = 0; p < 4; p++) {
      const y0 = 18 + p * 46, cy = y0 + 20, cxm = 60;
      for (let j = y0; j < y0 + 40; j++) for (let i = cx0 + 4; i <= cx1 - 4; i++) {
        const dx = i - cxm + .5, dy = j - cy + .5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (j === y0 || j === y0 + 39) px(i, j, '#3a2a22');
        else if (r < 17 && r > 15.5) px(i, j, T2);
        else if (r < 15 && (p % 2 ? Math.cos(a * 8) * 13 > r - 2 : Math.abs(Math.cos(a * 4)) * 14 > r)) px(i, j, r < 4 ? '#e8b838' : (p % 2 ? T1 : '#9a3a2a'));
        else if (r < 15 && r > 13) px(i, j, '#3a2a22');
      }
      for (let j = y0 + 40; j < y0 + 46; j++) for (let i = cx0 + 4; i <= cx1 - 4; i++) { const w = Math.sin(i * .6) * 2 + 3; px(i, j, Math.abs(j - y0 - 40 - w) < 1 ? T2 : '#e8dcc0'); }
    }
  });
}
function wallTex(tint, len) {
  return canvasTex(32, 64, (x) => {
    const px = (i, j, c) => { x.fillStyle = c; x.fillRect(i, j, 1, 1); };
    for (let j = 0; j < 64; j++) for (let i = 0; i < 32; i++) {
      let c = (i * 5 + j * 3) % 13 === 0 ? '#e2d6bc' : '#ebe0c8';
      if (j >= 52) c = (i + j) % 7 === 0 ? '#6a221c' : '#7a2a22';
      else if (j === 51 || j === 49) c = '#2a1a14';
      else if (j === 50) c = '#e2b84a';
      else if (j < 4) c = '#d8ccb0';
      else if (j === 4 || j === 13) c = '#2a1a14';
      else if (j > 4 && j < 13) { const u = i % 8, v = j - 5; c = v === 0 || v === 7 || (u === 0 && v < 6) || (v === 5 && u < 6) || (u === 5 && v >= 2 && v <= 5) || (v === 2 && u >= 2 && u <= 5) ? shade(tint, .55) : '#efe3c4'; }
      else if (j > 22 && j < 44 && (i === 2 || i === 29)) c = '#d4c6a6'; // painted panels
      px(i, j, c);
    }
  }, [len / 4, 1]);
}
function buildTemple(g, I, def) {
  const seed = def.seed ?? 1, tint = def.tint || '#d8a838', R = P.rng(seed * 5 + 77);
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const own = [], cols = [], lamps = [], pools = [], flames = new FlameSet();
  // (def.marble [MB, MB2, MB3], def.dim {floor, wall} (colours the painted floor and walls are multiplied by), def.sky, def.shaft:
  // a darker temple of another god, e.g. Hecate's black basalt one (mastervil.js); the town temples leave them out)
  const [MB, MB2, MB3] = def.marble || ['#eee8d8', '#dcd3c0', '#c7bca5'], GOLD = '#e2ab38', BRONZE = '#b0702f';
  const ground = (x, z) => (z < -8.4 && Math.abs(x) < TW + .5 ? .5 * clamp((-8.4 - z) / .9, 0, 1) : 0);
  // floor: the mosaic over the nave, marble around, a dark void outside the walls
  {
    const tex = mosaicTex(tint); own.push(tex);
    const geo = new THREE.PlaneGeometry(TW * 2, TDOOR - TPLAT + .6); geo.rotateX(-Math.PI / 2); own.push(geo);
    const m = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp() }); own.push(m); if (def.dim?.floor) m.color.set(def.dim.floor);
    const fl = new THREE.Mesh(geo, m); fl.position.set(0, .005, (TDOOR + TPLAT - .6) / 2); fl.receiveShadow = true; root.add(fl);
    box(stat, TW * 2 + 1.6, .3, TDOOR - TBACK + 1.4, def.dim?.base || '#8a8070', 0, -.155, (TDOOR + TBACK) / 2);
    box(stat, 4.2, .3, 6, '#b8ae98', 0, -.15, TDOOR + 3); // the threshold outside, in the sun
  }
  // the cella: platform, step, inlaid strips
  box(stat, TW * 2, .5, TPLAT - TBACK, MB2, 0, .25, (TPLAT + TBACK) / 2);
  box(stat, TW * 2, .25, .55, MB3, 0, .125, TPLAT + .27);
  for (const sx of [-1, 1]) box(stat, .3, .02, TPLAT - TBACK - 1, tint, sx * 3, .51, (TPLAT + TBACK) / 2, { noShadow: true });
  box(stat, 6.3, .02, .3, tint, 0, .51, TPLAT - .5, { noShadow: true });
  // walls: tall and painted on the far sides, cut down to a low parapet on the camera's sides
  const wall = (len, rot, x, z) => {
    const tex = wallTex(tint, len); own.push(tex);
    const mt = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonRamp() }); own.push(mt); if (def.dim?.wall) mt.color.set(def.dim.wall);
    const geo = new THREE.BoxGeometry(len, 7.5, .6); own.push(geo);
    const w = new THREE.Mesh(geo, mt); w.position.set(x, 3.75, z); w.rotation.y = rot; w.castShadow = true; w.receiveShadow = true; root.add(w);
    const cap = box(stat, len + .4, .5, 1, MB3, x, 7.6, z); cap.rotation.y = rot;
  };
  wall(TW * 2 + 1.2, 0, 0, TBACK - .3);
  wall(TDOOR - TBACK + .6, Math.PI / 2, -TW - .3, (TDOOR + TBACK) / 2);
  cols.push({ type: 'box', x: 0, z: TBACK - .3, hw: TW + 1, hd: .4, rot: 0 }, { type: 'box', x: -TW - .3, z: (TDOOR + TBACK) / 2, hw: .4, hd: (TDOOR - TBACK) / 2 + 1, rot: 0 });
  box(stat, .6, 1.1, TDOOR - TBACK + .6, MB2, TW + .3, .55, (TDOOR + TBACK) / 2); box(stat, .8, .15, TDOOR - TBACK + .8, MB3, TW + .3, 1.15, (TDOOR + TBACK) / 2);
  cols.push({ type: 'box', x: TW + .3, z: (TDOOR + TBACK) / 2, hw: .4, hd: (TDOOR - TBACK) / 2 + 1, rot: 0 });
  for (const sx of [-1, 1]) {
    const x0 = sx * 1.7, x1 = sx * (TW + .6), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0);
    box(stat, w, 1.1, .6, MB2, cx, .55, TDOOR + .3); box(stat, w + .2, .15, .8, MB3, cx, 1.15, TDOOR + .3);
    cols.push({ type: 'box', x: cx, z: TDOOR + .3, hw: w / 2, hd: .4, rot: 0 });
    // the door jambs
    box(stat, .7, 3.2, .8, MB3, sx * 1.85, 1.6, TDOOR + .3); box(stat, .9, .3, 1, MB2, sx * 1.85, 3.3, TDOOR + .3);
  }
  // pilasters along the tall left wall and a frieze of shields
  for (let z = TDOOR - 3; z > TBACK + 1; z -= 4.5) { box(stat, .5, 7.2, .7, MB, -TW + .05, 3.6, z); tcyl(stat, .32, .32, .08, GOLD, -TW + .35, 5.6, z + 2.25, 10).rotation.z = Math.PI / 2; }
  // banners in the town's colour behind the statue
  for (const sx of [-1, 1]) {
    box(stat, 1.6, 5.2, .08, tint, sx * 3.4, 4.2, TBACK + .05); box(stat, 1.7, .16, .1, GOLD, sx * 3.4, 6.8, TBACK + .06);
    for (let i = 0; i < 5; i++) box(stat, .14, .3, .06, GOLD, sx * 3.4 - .6 + i * .3, 1.5, TBACK + .08, { noShadow: true });
  }
  // the columns, two rows of five
  const column = (x, z, h = 4.6) => {
    tcyl(stat, .5, .56, .26, MB2, x, .13, z, 10); tcyl(stat, .36, .41, h - .6, MB, x, (h - .6) / 2 + .26, z, 12);
    tcyl(stat, .5, .37, .24, MB2, x, h - .22, z, 10); box(stat, 1.05, .18, 1.05, MB3, x, h - .01, z);
    cols.push({ type: 'circle', x, z, r: .5 });
  };
  for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) column(sx * 4.6, 12 - i * 4.5);
  box(stat, .9, .4, 19.2, MB3, -4.6, 4.78, 3); // the architrave on the far row only (one over the near row would hide her)
  // the cult statue on its pedestal, spear and shield beside
  {
    const pz = -14.6;
    box(stat, 3.2, 1.3, 2.6, MB2, 0, .5 + .65, pz); box(stat, 3.5, .22, 2.9, MB3, 0, .5 + .11, pz); box(stat, 3.4, .2, 2.8, MB3, 0, 1.9, pz);
    box(stat, 3.22, .12, 2.62, tint, 0, 1.6, pz, { noShadow: true });
    cols.push({ type: 'box', x: 0, z: pz, hw: 1.8, hd: 1.5, rot: 0 });
    // (def.statue: a temple of another god brings its own cult image, standing on the pedestal; mastervil.js, Hecate's)
    const own2 = def.statue?.(); if (own2) { own2.root.position.set(0, 2, pz); root.add(own2.root); }
    const st = own2 ? null : makeStatue('#efe6d2'); if (st) { st.root.scale.setScalar(2.55); st.root.position.set(0, 2, pz); root.add(st.root); }
    if (!own2) {
    rod(stat, [1.45, 2, pz + .2], [1.45, 8.6, pz + .2], .07, GOLD, 6); cone(stat, .16, .7, GOLD, 1.45, 8.9, pz + .2, 4);
    const sh = tcyl(stat, .95, .95, .14, GOLD, -1.55, 2.95, pz + .55, 14); sh.rotation.set(Math.PI / 2 - .25, .5, 0);
    const em = tcyl(stat, .5, .5, .16, tint, -1.53, 2.96, pz + .58, 10); em.rotation.copy(sh.rotation);
    ball(stat, .55, GOLD, 0, 2 + 2.55 * 1.83, pz, 1).scale.set(1, .55, 1.05); // a gilded helmet
    }
    // offerings at the foot: amphorae, fruit, flowers, coins, little lamps
    const amph = (x, z, s, c) => { tcyl(stat, .1 * s, .14 * s, .12 * s, c, x, ground(x, z) + .06 * s, z, 6); ball(stat, .25 * s, c, x, ground(x, z) + .38 * s, z, 1).scale.y = 1.25; tcyl(stat, .08 * s, .12 * s, .25 * s, c, x, ground(x, z) + .72 * s, z, 6); };
    amph(-1.9, pz + 1.9, 1, '#bc5a33'); amph(-2.35, pz + 1.4, .8, '#9a4426'); amph(2.1, pz + 1.7, .9, '#bc5a33');
    for (const [x, z] of [[-1, pz + 1.75], [1, pz + 1.8]]) {
      tcyl(stat, .32, .22, .18, '#9a6c40', x, .59, z, 8);
      for (let i = 0; i < 6; i++) ball(stat, .1, ['#c83a2a', '#e8b838', '#6a3a8a', '#7aa040'][i % 4], x + Math.cos(i) * .15, .72 + (i % 2) * .06, z + Math.sin(i) * .15, 0);
    }
    for (let i = 0; i < 9; i++) ball(stat, .06, ['#e04848', '#f2e6c4', '#e8a33a'][i % 3], (R() - .5) * 2.4, .55, pz + 1.6 + R() * .5, 0, { basic: true, noShadow: true });
    for (let i = 0; i < 12; i++) tcyl(stat, .07, .07, .03, GOLD, (R() - .5) * 1.4, .52 + (i % 3) * .02, pz + 1.45 + R() * .3, 6, { noShadow: true });
    cols.push({ type: 'box', x: 0, z: pz + 1.7, hw: 2.4, hd: .45, rot: 0 });
  }
  // the altar before the steps, its fire always lit
  {
    const az = -7.1;
    box(stat, 1.9, .9, 1.1, MB2, 0, .45, az); box(stat, 2.1, .14, 1.3, MB3, 0, .97, az); box(stat, 1.92, .2, 1.12, tint, 0, .62, az, { noShadow: true });
    for (let i = 0; i < 5; i++) ball(stat, .1, i % 2 ? '#ff6a1a' : '#c8401a', -.3 + i * .15, 1.06, az + (i % 2 ? .1 : -.1), 0, { basic: true, noShadow: true });
    flames.add(-.15, 1.02, az, 2.2); flames.add(.2, 1.02, az + .05, 1.8);
    lamps.push({ x: 0, y: 2.2, z: az, color: '#ffa850', r: 13, i: 2.8 }); pools.push({ x: 0, y: .03, z: az, r: 6, color: '#ffa040', k: .3 });
    cols.push({ type: 'box', x: 0, z: az, hw: 1.15, hd: .7, rot: 0 });
  }
  // braziers flanking the statue, censers beside the pedestal
  for (const sx of [-1, 1]) {
    const b = brazier(stat, sx * 3.7, .5, -11.6, 1.2, BRONZE); flames.add(b.x, b.y, b.z, 3.2);
    lamps.push({ x: b.x, y: b.y + 1, z: b.z, color: '#ff9a40', r: 15, i: 3 }); pools.push({ x: b.x, y: .53, z: b.z, r: 7, color: '#ff8a30', k: .35 });
    cols.push({ type: 'circle', x: b.x, z: b.z, r: .6 });
    tcyl(stat, .05, .05, .9, BRONZE, sx * 2.25, .95, -13.1, 5); tcyl(stat, .2, .12, .16, BRONZE, sx * 2.25, 1.45, -13.1, 8); cone(stat, .2, .2, BRONZE, sx * 2.25, 1.62, -13.1, 8);
    cols.push({ type: 'circle', x: sx * 2.25, z: -13.1, r: .3 });
  }
  // oil lamps on tall bronze stands along the aisles
  for (const z of [10, 3, -4]) for (const sx of [-1, 1]) {
    const x = sx * 6.5;
    tcyl(stat, .3, .36, .1, BRONZE, x, .05, z, 6); tcyl(stat, .04, .05, 2, BRONZE, x, 1.05, z, 5); tcyl(stat, .22, .1, .12, BRONZE, x, 2.1, z, 7);
    for (const a of [0, 2.1, 4.2]) { box(stat, .14, .05, .08, BRONZE, x + Math.cos(a) * .24, 2.15, z + Math.sin(a) * .24); flames.add(x + Math.cos(a) * .3, 2.17, z + Math.sin(a) * .3, 1.2); }
    lamps.push({ x, y: 2.8, z, color: '#ffb35a', r: 11, i: 2.4 }); pools.push({ x, y: .03, z, r: 5, color: '#ffa040', k: .3 });
    cols.push({ type: 'circle', x, z, r: .35 });
  }
  // light shafts slanting down from high windows in the left wall, with the patches they light
  const shafts = [];
  {
    const tex = canvasTex(8, 32, (x) => { for (let j = 0; j < 32; j++) for (let i = 0; i < 8; i++) { const e = Math.min(i, 7 - i) / 3.5, a = Math.floor(Math.min(1, e) * (.35 + .65 * j / 32) * 4) / 4; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(i, j, 1, 1); } }); own.push(tex);
    tex.colorSpace = THREE.NoColorSpace;
    const sm = new THREE.MeshBasicMaterial({ map: tex, color: def.shaft || '#ffe6b0', transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); own.push(sm);
    for (const z of [9.5, 1.5, -5]) {
      const top = new THREE.Vector3(-TW, 8.5, z), bot = new THREE.Vector3(-1.2, 0, z), d = bot.clone().sub(top), len = d.length();
      const geo = new THREE.PlaneGeometry(2, len); own.push(geo);
      const s = new THREE.Mesh(geo, sm); s.position.copy(top).addScaledVector(d, .5);
      const ax = new THREE.Vector3(0, 0, 1), ay = d.clone().normalize().negate(), az = new THREE.Vector3().crossVectors(ax, ay);
      s.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, ay, az)); root.add(s);
      pools.push({ x: -1.6, y: .03, z, r: 3.6, color: def.shaft || '#fff0c8', k: .45 });
      shafts.push({ top, bot, z });
    }
  }
  // daylight at the door
  lamps.push({ x: 0, y: 3, z: TDOOR + 1.5, color: '#fff2d8', r: 12, i: 2.6, flicker: false });
  pools.push({ x: 0, y: .02, z: TDOOR + 2, r: 7, color: '#ffffff', k: .7 });
  // dust motes in the shafts, incense smoke from the censers
  const NM = 48, mg = new THREE.BoxGeometry(.05, .05, .05); own.push(mg);
  const mm = new THREE.MeshBasicMaterial({ color: '#fff4d0', fog: false }); own.push(mm);
  const motes = new THREE.InstancedMesh(mg, mm, NM); motes.frustumCulled = false; root.add(motes);
  const mote = Array.from({ length: NM }, (_, i) => ({ s: i % 3, u: R(), w: R() - .5, ph: R() * TAU }));
  const puffGeo = new THREE.BoxGeometry(.22, .22, .22); own.push(puffGeo);
  const puffs = Array.from({ length: 22 }, (_, i) => {
    const m = new THREE.MeshBasicMaterial({ color: '#c8c0b8', transparent: true, opacity: 0, depthWrite: false }); own.push(m);
    const p = new THREE.Mesh(puffGeo, m); p.visible = false; root.add(p); return { m: p, life: 0, src: i % 2 ? 1 : -1 };
  });
  let puffT = 0;
  // the priest by the altar
  // (def.keeper: someone else keeps this temple in the priest's place, e.g. a job master (mastervil.js, Roy 06.11: "the wizard
  // inside the building"): keeper() makes the rig, keeperAt where they stand, def.priest is their npc with onTalk)
  const priest = def.keeper ? def.keeper() : makeTemplePriest(def.pseed ?? seed, tint), PP = def.keeperAt || { x: 2.3, z: -7.7 }; // pseed: the face of the town's own priest (poi.js)
  priest.root.position.set(PP.x, 0, PP.z); root.add(priest.root);
  const panim = { moving: false, talk: false };
  cols.push({ type: 'circle', x: PP.x, z: PP.z, r: .45 });
  flames.build(root, own);
  glowPools(root, own, pools);
  P.bake(stat);
  root.visible = false;
  const arrive = { x: 0, z: TDOOR - 2.5 };
  let npc = def.priest;
  const realm = {
    id: 'interior:temple:' + def.id, kind: 'temple', root, colliders: cols, lamps, surface: 'marble', fogNear: 12, fogFar: 48,
    points: { shore: arrive, arrive, door: { x: 0, z: TDOOR }, priest: PP, exit: FAR }, music: 'rl_temple', // round 33b: the temples' theme (songs33.js; our own score plays rx_temple)
    sky: def.sky || { sun: '#ffe2b8', sunI: .55, sky: '#f0dcc0', ground: '#4a3a2c', hemiI: 1.05, fog: '#140f0b', night: .5, lamps: true },
    ground, priest, own,
    waterLevel: () => null,
    inBounds: (x, z) => Math.abs(x) < TW + 2 && z > TBACK - 2 && z < TDOOR + 6,
    blocked: (x, z) => Math.abs(x) > TW - .2 || z < TBACK + .3 || z > TDOOR + 3 || (z > TDOOR - .4 && Math.abs(x) > 1.35),
    update(dt, tt) {
      if (realm._tt === tt) return; realm._tt = tt;
      flames.update(tt);
      const p = g.player;
      // the priest turns to her when she comes near, and talks while the shop is open
      const d = p ? Math.hypot(p.pos.x - PP.x, p.pos.z - PP.z) : 99;
      const want = d < 6 ? Math.atan2(p.pos.x - PP.x, p.pos.z - PP.z) : def.keeper ? 0 : -.5;
      let dr = want - priest.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); priest.root.rotation.y += dr * (1 - Math.pow(.05, dt));
      panim.talk = !!npc?.talking;
      if (npc?.key && g.speakers[npc.key] !== priest) g.speakers[npc.key] = priest; // the priest speaks from in here
      animateRig(priest, dt, panim);
      // motes drift down the shafts
      for (let i = 0; i < NM; i++) {
        const M = mote[i], S = shafts[M.s]; M.u = (M.u + dt * .025) % 1;
        _v.copy(S.top).lerp(S.bot, M.u); _v.z += M.w * 1.6 + Math.sin(tt * .7 + M.ph) * .15; _v.y += Math.sin(tt * .9 + M.ph) * .2;
        _m.makeTranslation(_v.x, _v.y, _v.z); motes.setMatrixAt(i, _m);
      }
      motes.instanceMatrix.needsUpdate = true;
      // incense: grey puffs rising, swelling and fading
      puffT -= dt;
      for (const pf of puffs) {
        if (pf.life <= 0 && puffT <= 0) { puffT = .22; pf.life = 3.2; pf.m.visible = true; pf.m.position.set(pf.src * 2.25 + (Math.random() - .5) * .1, 1.75, -13.1); pf.ph = Math.random() * 6; }
        if (pf.life <= 0) continue;
        pf.life -= dt; const k = 1 - pf.life / 3.2;
        pf.m.position.y += dt * .55; pf.m.position.x += Math.sin(tt * 1.3 + pf.ph) * dt * .2; pf.m.position.z += dt * .08;
        pf.m.scale.setScalar(.6 + k * 2.2); pf.m.material.opacity = .35 * Math.min(1, k * 6) * (1 - k);
        if (pf.life <= 0) pf.m.visible = false;
      }
      if (p && !p.dead && !g.cutscene && !I.busy && p.pos.z > TDOOR + .8 && Math.abs(p.pos.x) < 1.6) I.leave();
    },
    enter(def2) {
      npc = def2.priest || npc || { key: def2.id + '_priest', role: 'priest', place: def2.id, S: { cx: def2.x, cz: def2.z }, talking: false, anim: { moving: false } };
      npc.anim ||= { moving: false };
      const fem = !!priest.info?.female;
      const its = [];
      const nm = NAMES[npc.key]?.n;
      its.push(g.addInteract({
        pos: { x: PP.x, z: PP.z }, r: 2.8, h: 2.4, label: nm ? TX.talk(nm) : fem ? L('לדבר עם הכוהנת', 'Talk to the priestess') : L('לדבר עם הכוהן', 'Talk to the priest'),
        get kind() { return npc.questSign ? 'quest' : def.keeper ? 'social' : 'priest'; }, // the mark over the head: the gold talk diamond, or her quest's '!' (to take) / '?' (to hand in) / grey '?' (under way)
        get sign() { return npc.questSign || '!'; }, // round 33, Roy 06.11 (marks.js)
        cond: () => g.world.realm === realm && !npc.talking,
        // a quest of hers first (quests.js hooks the town's priest), else the shop
        onUse: () => { audio.sfxPlay('ui'); if (npc.onTalk) npc.onTalk(npc); else g.shops?.open(npc); },
      }));
      its.push(g.addInteract({ pos: { x: 0, z: TDOOR - .6 }, r: 2, h: 3, kind: 'quiet', label: L('לצאת מהמקדש', 'Leave the temple'), cond: () => g.world.realm === realm, onUse: () => I.leave() }));
      return its;
    },
  };
  return realm;
}

// (online/masterhouse.js builds the masters' halls with the same flames, floor glows and braziers, Roy 11.11)
export { FlameSet, glowPools, brazier };

// ================================================================== the manager
function disposeRealm(R) {
  R.root.traverse((o) => { if (o.userData?.baked) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
  for (const x of R.own || []) x.dispose?.();
  R.root.removeFromParent();
}
// Round 22 (Roy: "items must never end up inside walls, then you can't take them"): where a drop may land near (x, z).
// In a cave, the nearest open floor (realm.floorSpot); in the open world, pushed out of every collider and off deep water,
// searched outward when that is not enough. `clear`: metres of room it needs all round.
export function dropSpot(g, x, z, clear = 1) {
  const W = g.world, R = W.realm;
  if (R?.floorSpot) return R.floorSpot(x, z, clear);
  const free = (px, pz) => {
    if (!W.inBounds(px, pz) || W.depthAt(px, pz) > .6) return null;
    const q = { x: px, z: pz }; W.collide?.resolve?.(q, clear, false);
    if (Math.hypot(q.x - px, q.z - pz) > 3 || W.depthAt(q.x, q.z) > .6) return null;
    const q2 = { x: q.x, z: q.z }; // and clear of everything after the push (not wedged between two)
    return W.collide?.resolve?.(q2, clear, false) ? null : q;
  };
  const q0 = free(x, z); if (q0) return q0;
  for (let d = 1; d < 16; d += 1) for (let i = 0, n = Math.round(d * 5); i < n; i++) {
    const a = i / n * TAU, q = free(x + Math.sin(a) * d, z + Math.cos(a) * d); if (q) return q;
  }
  return { x, z };
}
export class Interiors {
  constructor(g) {
    this.g = g; this.cache = new Map(); this.cur = null; this.busy = false;
    g.dropSpot = (x, z, clear) => dropSpot(g, x, z, clear);
    // every drop through g.dropLoot lands where she can pick it up. main.js may do this itself (then it marks dropLoot.safe;
    // see the round 22 report); until it does, the drop is moved here first, with room for its own half-metre scatter
    if (typeof g.dropLoot === 'function' && !g.dropLoot.safe) {
      const raw = g.dropLoot;
      g.dropLoot = Object.assign((id, n, x, z, special) => { const q = g.dropSpot(x, z, 1.1); return raw(id, n, q.x, q.z, special); }, { safe: true, raw });
    }
  }
  // a cave she has finished lets her out (round 22): a word, whatever still lies on the floor into her bag, the usual fade,
  // and she stands outside its mouth; the giants' haunch, if it lay in there, comes along on its rope (giants.js carryOut)
  // (o.quiet: she asked for it herself, at the rope at the cave's end: no word, no wait)
  async autoLeave(o = {}) {
    const g = this.g, c = this.cur; if (!c || this.busy) return false;
    if (!o.quiet) g.ui?.toast?.(t(L('המערה שקטה. הגיע הזמן לצאת.', 'The cave is quiet. Time to head out.')), 2600);
    for (const h of [...(g.pickups || [])]) if (h.id != null && h.n != null && h.root && h.t > .3) { g.onLoot?.(h.id, h.n, h); h.root.removeFromParent(); g.pickups = g.pickups.filter((x) => x !== h); }
    if (!o.quiet) await new Promise((r) => setTimeout(r, 1100));
    if (this.cur !== c || g.world.realm !== c.R || g.player?.dead) return false;
    const id = c.R.id, ok = await this.leave();
    if (ok) g.giants?.carryOut?.(id);
    return ok;
  }
  get active() { return !!this.cur; }
  realm(kind, def) {
    const key = kind + ':' + def.id;
    let R = this.cache.get(key);
    if (R) { this.cache.delete(key); this.cache.set(key, R); return R; }
    const t0 = performance.now();
    R = def.build ? def.build(this.g, this, def) : kind === 'cave' ? buildCave(this.g, this, def) : buildTemple(this.g, this, def); // (def.build: a map made elsewhere, e.g. a master's own area: online/masterarea.js)
    R.buildMs = Math.round(performance.now() - t0);
    this.cache.set(key, R);
    for (const [k, old] of this.cache) { if (this.cache.size <= CACHE) break; if (old !== this.g.world.realm) { disposeRealm(old); this.cache.delete(k); } }
    return R;
  }
  enterCave(cave) { return this.enter('cave', cave); }
  enterTemple(temple) { return this.enter('temple', temple); }
  async enter(kind, def) {
    const g = this.g; if (this.busy || g.world.realm || !def) return false;
    // online (Roy 28.10): "If a player dies inside a cave, they cannot re-enter that cave until the next cycle" (boss caves too)
    if (kind === 'cave' && lockLeft(g, def.id) > 0) { g.ui?.toast?.(t(lockText(lockLeft(g, def.id), L)), 4800); audio.sfxPlay('clang'); return false; }
    this.busy = true;
    const wasCut = g.cutscene; g.cutscene = true;
    try {
      if (audio.door) audio.door(kind === 'temple' ? 'temple' : 'cave', true); else audio.sfxPlay(kind === 'temple' ? 'door' : 'dodge');
      await g.fade(1, .6);
      const R = this.realm(kind, def);
      g.realmReturn = [def.x, def.z]; g.realmCheckpoint = R.points.arrive;
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      g.world.enterRealm(R);
      await g.teleport(R.points.arrive.x, R.points.arrive.z);
      g.player.facing = Math.PI; g.song = null; g.musicAuto = true;
      this.cur = { kind, def, R, its: [] };
      this.cur.its = R.enter(def);
      const sub = def.sub || (kind === 'temple' ? L('מקדש', 'Temple') : def.den ? L('בסוף המנהרה, זירה', 'An arena waits at the end') : def.kind === 'treasure' && !g.flags?.['cave_' + def.id] ? L('המפה הובילה לכאן', 'The map led here') : L('מנהרה לאור נרות', 'A candlelit tunnel'));
      g.ui.discover?.(def.name || (kind === 'temple' ? L('המקדש', 'The temple') : L('מערה', 'Cave')), sub);
      return true;
    } finally {
      g.cutscene = wasCut; this.busy = false;
      g.fade(0, .9);
    }
  }
  async leave() {
    const g = this.g, c = this.cur; if (!c || this.busy) return false;
    this.busy = true;
    const wasCut = g.cutscene; g.cutscene = true;
    try {
      if (audio.door) audio.door(c.kind === 'temple' ? 'temple' : 'cave', false); else audio.sfxPlay(c.kind === 'temple' ? 'door' : 'dodge');
      await g.fade(1, .6);
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      this.cleanup();
      if (g.world.realm === c.R) g.world.leaveRealm();
      await g.teleport(c.def.x, c.def.z);
      g.player.facing = c.def.face ?? 0;
      g.realmReturn = null; g.realmCheckpoint = null; g.song = null; g.musicAuto = true;
      return true;
    } finally {
      g.cutscene = wasCut; this.busy = false;
      g.fade(0, .9); g.autosave?.();
    }
  }
  cleanup() {
    const c = this.cur; if (!c) return;
    for (const it of c.its || []) this.g.removeInteract(it);
    this.cur = null;
  }
  update(dt) {
    const c = this.cur; if (!c) return;
    if (this.g.world.realm !== c.R) { if (!this.busy) this.cleanup(); return; } // something else took her out
    c.R.update(dt, this.g.time);
  }
}
