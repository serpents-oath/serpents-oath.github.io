// Campaign chapters 5-20 (Roy 25.11: the 20-chapter campaign package). A STAGE is a chapter's own place: a realm like the
// Underworld or the Island of No Return (portals.js, isle.js), built from a short description. Campaign only: nothing here
// is loaded in BETA ONLINE (story.js imports js/campaign/ only when a campaign save reaches chapter 5).
//
// Performance (Documentation/PERFORMANCE_RULES.md): the ground is ONE vertex-coloured mesh, every still prop is baked
// (props.js bake: one draw per material), lamps are the sky's pooled lamps, and nothing here allocates per frame.
//
//   const st = buildStage(g, {
//     id: 'c5', name: L(he, en),
//     shapes: [{ c: [0, 0], r: 12 }, { a: [0, -10], b: [0, -40], w: 4 }],   // walkable = union of discs and corridors (w: half width)
//     sky: { sun, sky, ground, fog, sunI, hemiI, night, fogNear, fogFar }, music: 'dread', surface: 'stone',
//     paint: (x, z, inside, d, h) => '#rrggbb',      // ground colour (d: distance to the edge, <0 inside; h: hash 0..1)
//     edge: 'cliff' | 'drop' | 'wall',  rim: 3,      // how the land ends past the walkable part
//     water: { y: -.4, color } (drawn under 'drop'), points: { start: {x, z}, boss: {x, z}, ... },
//     gates: { arena: { a: [x, z], b: [x, z] } },    // bars that close across a corridor (st.gate('arena', true))
//     build(K) { K.column(x, z, h, color); ... }     // props; see the kit below
//   });
//   await st.enter('start'); ... await st.leave({x, z});
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { audio } from '../audio.js';
import { box, tcyl, ball, cone, pivot } from '../models.js';
import * as P from '../props.js';
import { paintWorld } from '../worldpal.js';
import { toonRamp } from '../render.js';

const TAU = Math.PI * 2;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const off = (p, a, d) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d });
export const angOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
export const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k); };

const STAGES = new Map();

export function buildStage(g, def) {
  if (STAGES.has(def.id)) return STAGES.get(def.id);
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const cols = [], lamps = [], flames = [], ticks = [], PT = def.points || {};
  // signed distance to the walkable union (negative inside)
  const sd = (x, z) => { let d = 1e9; for (const s of def.shapes) d = Math.min(d, s.c ? Math.hypot(x - s.c[0], z - s.c[1]) - s.r : segD(x, z, s.a, s.b) - s.w); return d; };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const s of def.shapes) for (const [p, r] of s.c ? [[s.c, s.r]] : [[s.a, s.w], [s.b, s.w]]) { x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); z0 = Math.min(z0, p[1] - r); z1 = Math.max(z1, p[1] + r); }
  const M = def.margin ?? 14; x0 -= M; x1 += M; z0 -= M; z1 += M;
  const hgt = def.height || (() => 0), gy = (x, z) => hgt(x, z);
  const edge = def.edge || 'cliff', rim = def.rim ?? 3.2;
  // ---- the ground: one sheet, walkable part flat, the rest heaped up (cliff), dropped away (drop) or level (wall)
  {
    const W = x1 - x0, D = z1 - z0, cell = def.cell || (W * D > 26000 ? 1.5 : 1), nx = Math.ceil(W / cell), nz = Math.ceil(D / cell);
    const geo = new THREE.PlaneGeometry(W, D, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3), c = new THREE.Color();
    const pal = def.pal || {}, F1 = pal.floor || '#8a8478', F2 = pal.floor2 || '#7e786c', O1 = pal.out || '#4a4640', O2 = pal.out2 || '#423e3a';
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = sd(x, z), inside = d < .5, h = hash(Math.round(x), Math.round(z));
      let y = gy(x, z);
      if (!inside) {
        if (edge === 'cliff') { let up = (1.2 + hash(x, z) * rim) * smooth(.5, 2.6, d); for (let k = 1; k <= 7; k++) if (sd(x - k * .7, z - k * .7) < .4) { up = Math.min(up, .25 + k * .8); break; } y += up; } // low on the camera's side (+x+z)
        else if (edge === 'drop') y -= smooth(.5, 3.5, d) * (def.dropH ?? 7) + hash(x, z) * .5 * smooth(.5, 2, d);
      }
      pos.setY(i, y);
      c.set(def.paint?.(x, z, inside, d, h) || (inside ? (h < .5 ? F1 : F2) : (h < .5 ? O1 : O2)));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, paintWorld(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }), { kind: def.groundKind || 'rock' }));
    m.receiveShadow = true; root.add(m);
  }
  let waterM = null;
  if (def.water) {
    waterM = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 120, z1 - z0 + 120), new THREE.MeshBasicMaterial({ color: def.water.color || '#1e2e38', transparent: true, opacity: def.water.opacity ?? .86 }));
    waterM.rotation.x = -Math.PI / 2; waterM.position.set((x0 + x1) / 2, def.water.y ?? -1.2, (z0 + z1) / 2); root.add(waterM);
  }
  // ---- gates: a row of bars across a corridor, down (open) or up (closed)
  const gates = {};
  for (const [id, G] of Object.entries(def.gates || {})) {
    const a = G.a, b = G.b, len = Math.hypot(b[0] - a[0], b[1] - a[1]), grp = pivot(root, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    grp.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2; grp.userData.dynamic = true;
    const n = Math.max(3, Math.round(len / .7));
    for (let i = 0; i < n; i++) tcyl(grp, .07, .07, 3, G.color || '#3a3a40', -len / 2 + (i + .5) * len / n, 1.5, 0, 5);
    box(grp, len, .16, .2, G.color || '#3a3a40', 0, 2.9, 0); P.bake(grp);
    gates[id] = { a, b, grp, closed: !!G.closed, y: G.closed ? 0 : -3.4 }; grp.position.y = gates[id].y;
  }
  const blockers = []; // chapter mechanics: (x, z) => true where nobody may stand right now
  // ---- the kit: still props (baked at the end), each with its collider
  let seed = def.seed || 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const circ = (x, z, r) => cols.push({ type: 'circle', x, z, r });
  const K = {
    root, stat, R, sd, gy, circ, cols, lamps, box, tcyl, ball, cone, pivot, P, THREE,
    boxCol: (x, z, hw, hd, rot = 0) => cols.push({ type: 'box', x, z, hw, hd, rot }),
    // a fluted column (drums and a capital), whole or broken
    column(x, z, h = 4, color = '#d8d2c2', o = {}) {
      const y = gy(x, z), r = o.r || .38; tcyl(stat, r * 1.25, r * 1.35, .22, color, x, y + .11, z, 8);
      tcyl(stat, r * .9, r, h, color, x, y + .22 + h / 2, z, 8).castShadow = true;
      if (!o.broken) box(stat, r * 2.5, .2, r * 2.5, color, x, y + h + .32, z); else tcyl(stat, r * .7, r * .9, .3, color, x + r * 1.6, y + .15, z + r * .8, 7).rotation.z = 1.4;
      circ(x, z, r + .12);
    },
    wall(a, b, h = 2.6, color = '#8a8478', th = .5) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, rot = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const m = box(stat, th, h, len, color, x, gy(x, z) + h / 2, z); m.rotation.y = rot; m.castShadow = true; cols.push({ type: 'box', x, z, hw: th / 2, hd: len / 2, rot: -rot });
    },
    rock(x, z, s = 1, color = '#5a5650') { const m = ball(stat, s, color, x, gy(x, z) + s * .35, z, 0); m.scale.set(1 + R() * .5, .7 + R() * .5, 1 + R() * .4); m.rotation.y = R() * TAU; m.castShadow = true; circ(x, z, s * .85); },
    // a fire bowl on a stand: a lamp of the sky's pool and a flame that flickers
    brazier(x, z, color = '#ffb060', o = {}) {
      const y = gy(x, z); tcyl(stat, .1, .16, 1.2, o.stand || '#3a3a36', x, y + .6, z, 6); tcyl(stat, .34, .16, .22, o.stand || '#3a3a36', x, y + 1.28, z, 7);
      const f = cone(root, .2, .55, color, x, y + 1.65, z, 6, { basic: true, noShadow: true }); f.userData.dynamic = true; flames.push(f); circ(x, z, .35);
      lamps.push({ x, y: y + 2.2, z, color, r: o.r || 13, i: o.i || 2.2, flicker: true });
    },
    lamp(x, y, z, color = '#ffd8a0', r = 14, i = 2) { lamps.push({ x, y, z, color, r, i }); },
    crate(x, z, s = .5, color = '#6a5238') { box(stat, s * 2, s * 2, s * 2, color, x, gy(x, z) + s, z).castShadow = true; circ(x, z, s * 1.1); },
    slab(x, z, w, d, h = .25, color = '#9a9488', rot = 0) { const m = box(stat, w, h, d, color, x, gy(x, z) + h / 2, z); m.rotation.y = rot; },
    tree(x, z, s = 1, leaf = '#5e7a44', trunk = '#4a3a2a') { const y = gy(x, z); tcyl(stat, .12 * s, .2 * s, 1.6 * s, trunk, x, y + .8 * s, z, 6); ball(stat, 1.1 * s, leaf, x, y + 2.2 * s, z, 0).castShadow = true; ball(stat, .8 * s, leaf, x + .6 * s, y + 1.9 * s, z + .3 * s, 0); circ(x, z, .3 * s); },
    // one of props.js's ready pieces (makeRuinedColumns, makeBrokenArch, makeAltar, makeStele, makeCampfire, makeWreck ...)
    prop(p, x, z, rot = 0, scale = 1) {
      p.root.position.set(x, gy(x, z), z); p.root.rotation.y = rot; p.root.scale.setScalar(scale); root.add(p.root);
      if (p.colliders) cols.push(...P.collidersToWorld(p)); for (const l of p.lamps || []) lamps.push({ ...l, x: x + l.x, y: gy(x, z) + l.y, z: z + l.z });
      if (p.update) ticks.push((dt, tt) => p.update(dt, tt));
      return p;
    },
    // something that moves: its own group under the root, never baked
    dyn(x = 0, y = 0, z = 0) { const gp = pivot(root, x, y, z); gp.userData.dynamic = true; return gp; },
    tick(fn) { ticks.push(fn); },
  };
  def.build?.(K);
  P.bake(stat);
  root.visible = false;
  const col = (v, d) => new THREE.Color(v || d), S = def.sky || {};
  const realm = {
    id: 'camp_' + def.id, kind: 'campaign', root, colliders: cols, lamps, points: { shore: PT.start, exit: { x: 1e6, z: 1e6 }, ...PT }, // (exit: portals.js hums near it; ours is out of earshot)
    sky: { sun: col(S.sun, '#ffe8c8'), sunI: S.sunI ?? 1, sky: col(S.sky, '#a8b8d0'), ground: col(S.ground, '#4a4640'), hemiI: S.hemiI ?? 2, fog: col(S.fog, '#3a3e48'), night: S.night ?? 0, lamps: S.lamps ?? (S.night > .4) },
    fogNear: S.fogNear ?? 14, fogFar: S.fogFar ?? 70, drone: def.drone ?? 0, music: def.music || 'dread', surface: def.surface || 'stone',
    rain: def.rain || 0, sea: def.sea || 0,
    ground: gy,
    waterLevel: def.water && def.water.wade ? (x, z) => (sd(x, z) > .5 ? def.water.y : null) : null,
    inBounds: (x, z) => x > x0 && x < x1 && z > z0 && z < z1,
    blocked(x, z) {
      if (sd(x, z) > (def.slack ?? 0)) return true;
      for (const id in gates) { const G = gates[id]; if (G.closed && segD(x, z, G.a, G.b) < .7) return true; }
      for (let i = 0; i < blockers.length; i++) if (blockers[i](x, z)) return true;
      return false;
    },
    update(dt, tt) {
      for (let i = 0; i < flames.length; i++) flames[i].scale.y = 1 + Math.sin(tt * 11 + i * 2.1) * .2;
      for (const id in gates) { const G = gates[id], want = G.closed ? 0 : -3.4; if (G.y !== want) { G.y += Math.sign(want - G.y) * Math.min(Math.abs(want - G.y), dt * (G.closed ? 9 : 3)); G.grp.position.y = G.y; } }
      for (let i = 0; i < ticks.length; i++) ticks[i](dt, tt);
    },
  };
  const st = {
    def, realm, root, points: PT, sd, K, blockers, gates,
    here: () => g.world.realm === realm,
    gate(id, closed) { const G = gates[id]; if (!G || G.closed === closed) return; G.closed = closed; audio.sfxPlay('door_bars', { open: !closed }); },
    block(fn) { blockers.push(fn); return () => { const i = blockers.indexOf(fn); if (i >= 0) blockers.splice(i, 1); }; },
    // in (from the overworld; `back` is where she comes out again) and out
    async enter(arrive = 'start', o = {}) {
      if (g.world.realm === realm) return;
      const wasCut = g.cutscene; g.cutscene = true;
      await g.fade(1, o.slow ? 1.4 : .7);
      if (g.world.realm) g.world.leaveRealm();
      const p = g.player; g.realmReturn = o.back ? [o.back.x, o.back.z] : g.realmReturn || [p.pos.x, p.pos.z];
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      g.world.enterRealm(realm);
      const a = typeof arrive === 'string' ? PT[arrive] || PT.start : arrive;
      await g.teleport(a.x, a.z);
      p.facing = a.face ?? Math.PI; g.song = null; g.musicAuto = true; g.realmCheckpoint = a;
      if (g.weather) { g.weather.force = null; g.weather.want = 0; }
      g.cutscene = wasCut;
      if (!o.dark) await g.fade(0, 1);
    },
    async leave(to, o = {}) {
      if (g.world.realm !== realm) return;
      const wasCut = g.cutscene; g.cutscene = true;
      await g.fade(1, .8);
      for (const e of g.enemies) e.dispose(); g.enemies = [];
      g.world.leaveRealm(); g.markTarget = null; g.world.sky.frozen = false;
      const t = to || (g.realmReturn ? { x: g.realmReturn[0], z: g.realmReturn[1] } : g.checkpoint);
      await g.teleport(t.x, t.z);
      g.realmReturn = null; g.song = null; g.musicAuto = true;
      g.cutscene = wasCut;
      if (!o.dark) await g.fade(0, 1);
      g.autosave();
    },
  };
  STAGES.set(def.id, st);
  return st;
}
export const stageOf = (id) => STAGES.get(id);
export { L };
