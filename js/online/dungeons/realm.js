// BETA ONLINE: PARTY DUNGEONS, the instance's place: a realm of its own (js/interiors.js's contract: root, colliders, lamps,
// ground, blocked, points, update...), built from the dungeon's route (data.js) for one instance. Its id is 'dg:<instance id>',
// so its realtime zone is 'r.dg-<instance id>' (online/realtime.js zoneOf): a channel per instance, no other party in it.
// The rooms lie one after the other to the north (-z) of the mine's mouth, joined by short passages; a gate across each
// passage stays shut until its room's goal is met (instance.js says so: open(i)). The arena is round, with pillars; its gate
// lets players in during the fight but not out (arenaLock). Tall walls stand on the far sides (north, west), low ones on the
// camera's sides (south, east), as the temples and caves have them.
//   layoutOf(d)  the rooms' rectangles / circle, the passages and gates: pure (tests/dungeons_rules.mjs walks it: every room
//                reachable, no gate that can never open)
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone } from '../../models.js';
import * as P from '../../props.js';
import { paintFloor, floorKindOf } from './pqlook.js';

const TAU = Math.PI * 2, CW = 5, CL = 6; // the passages: width, length
const FAR = { x: 1e6, z: 1e6 };
// A dungeon's own look (data.js theme.kind): THEMES[kind](api) -> hooks that dress the rooms, the arena, the gates, the
// mechanic's props and the cache instead of dungeon 1's mine (each hook returns true when it did; absent: the mine's).
// kabeiroi.js ('forge') and anemoi.js ('storm') register theirs. Optional hooks: room(R), arena(R), mouth(E), gate(G, grp, kind),
// mech(S, props), mechUpdate(dt, W, t, players), cache(W, props), dress(), update(dt, tt), blocked(x, z), burns(x, z) (0..1: the
// ground hurts there), hazard(mech, people, room) (a hazard's shape), onPhase(ph, P, props) (the boss's phase; 0: back to the start),
// sky / music / surface / fogNear / fogFar, dispose().
export const THEMES = {};

export function layoutOf(d) {
  const rooms = [], gates = []; let z = 0;
  d.route.forEach((r, i) => {
    if (i > 0) { const c = { i: i - 1, x: 0, z0: z, z1: z - CL, w: CW }; gates.push({ i: i - 1, x: 0, z: z - CL / 2, w: CW, from: i - 1, to: i, c }); z -= CL; }
    if (r.kind === 'arena') { const R = r.r || 18; rooms.push({ ...r, i, shape: 'c', cx: 0, cz: z - R, r: R, z0: z, z1: z - 2 * R }); z -= 2 * R; }
    else { const len = r.len || 12, w = r.w || 10; rooms.push({ ...r, i, shape: 'r', cx: 0, cz: z - len / 2, x0: -w / 2, x1: w / 2, z0: z, z1: z - len, w, len }); z -= len; }
  });
  const passages = gates.map((G) => G.c);
  return { rooms, gates, passages, zEnd: z };
}
// inside the walkable floor (rooms and passages), with `pad` metres off the walls
export function onFloor(LY, x, z, pad = 0) {
  for (const R of LY.rooms) {
    if (R.shape === 'c') { if (Math.hypot(x - R.cx, z - R.cz) < R.r - pad) return R; }
    else if (x > R.x0 + pad && x < R.x1 - pad && z < R.z0 - pad && z > R.z1 + pad) return R;
  }
  // (the passage runs `pad` + .6 metres INTO each room at both ends: a room's floor stops `pad` short of its own edge, so a passage that ended exactly on
  // that edge left a pad-wide strip across every doorway that was neither room nor passage: an invisible wall. A frame of 1/20 s steps over it,
  // a real 60 Hz walk never does: Roy 09.11, "cannot get past the first corridor")
  const pp = Math.max(0, pad) + .6; // (+.6: the round arena's rim curves away from the doorway's corners too)
  for (const C of LY.passages) if (Math.abs(x - C.x) < C.w / 2 - pad && z <= C.z0 + pp && z >= C.z1 - pp) return { passage: C };
  return null;
}
export const roomAt = (LY, x, z) => { const r = onFloor(LY, x, z, -.5); return r && !r.passage ? r : null; };

// ------------------------------------------------------------------ the 3D place
// hooks (instance.js): gateOpen(i) -> bool, arenaLock() -> bool (the fight is on: no way out of the arena), winches (the
// sluice's state, mechanics.js), now() (the shared clock, s)
export function buildDungeonRealm(g, d, instId, hooks = {}) {
  const TH = d.theme, LY = layoutOf(d), R0 = P.rng(7 + d.n * 31);
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const own = [], cols = [], lamps = [], flames = [], anim = [];
  const rand = (a, b) => a + R0() * (b - a);
  // the floor: one rock texture for every room (pq159: the party quests' own painted floor, pqlook.js; its 128 px tile spans 8 m)
  const FK = floorKindOf(d);
  const tex = FK ? (() => { const t = paintFloor(TH, FK, R0); t.repeat.set(.5, .5); own.push(t); return t; })() : (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = TH.floor; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) { const c = new THREE.Color(TH.floor).multiplyScalar(.75 + R0() * .55); x.fillStyle = c.getStyle(); x.fillRect((R0() * 64) | 0, (R0() * 64) | 0, 1 + ((R0() * 4) | 0), 1 + ((R0() * 3) | 0)); }
    for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, (R0() * 64) | 0, 64, 1); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; own.push(t); return t;
  })();
  const floorMat = new THREE.MeshLambertMaterial({ map: tex }); own.push(floorMat);
  const floorRect = (cx, cz, w, l) => { const geo = new THREE.PlaneGeometry(w, l); geo.rotateX(-Math.PI / 2); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * l / 4); own.push(geo); const m = new THREE.Mesh(geo, floorMat); m.position.set(cx, 0, cz); m.receiveShadow = true; m.userData.dgFloor = 1; root.add(m); };
  const floorDisc = (cx, cz, r) => { const geo = new THREE.CircleGeometry(r, 40); geo.rotateX(-Math.PI / 2); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r / 2, uv.getY(i) * r / 2); own.push(geo); const m = new THREE.Mesh(geo, floorMat); m.position.set(cx, .01, cz); m.receiveShadow = true; m.userData.dgFloor = 1; root.add(m); };
  const ROCKS = [TH.rock, new THREE.Color(TH.rock).multiplyScalar(.82).getStyle(), new THREE.Color(TH.rock).multiplyScalar(1.15).getStyle()];
  // a rock wall from (x0, z0) to (x1, z1): blocks of stone, tall or low
  let XW = null; // (pq159: a theme may lay its own walls: X.wall)
  const wall = (x0, z0, x1, z1, tall) => {
    if (XW?.wall?.(x0, z0, x1, z1, tall)) return;
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.6)), a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const k = (i + .5) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k, h = tall ? rand(4.6, 6.4) : rand(.8, 1.3);
      const b = box(stat, rand(1.6, 2.2), h, len / n + .5, ROCKS[i % 3], x, h / 2 - .1, z); b.rotation.y = a + rand(-.08, .08);
      if (tall && R0() < .35) box(stat, rand(.8, 1.3), rand(.5, 1.1), rand(.8, 1.4), ROCKS[(i + 1) % 3], x, h + .2, z).rotation.y = rand(0, 3);
    }
  };
  const lantern = (x, z, h = 2.6, color = TH.light) => {
    tcyl(stat, .06, .06, h, '#3a2a1a', x, h / 2, z, 5); box(stat, .5, .06, .06, '#3a2a1a', x + .2, h, z);
    box(stat, .22, .3, .22, '#2a2018', x + .42, h - .25, z);
    const fm = new THREE.MeshBasicMaterial({ color }); own.push(fm); const f = new THREE.Mesh(new THREE.OctahedronGeometry(.1, 0), fm); own.push(f.geometry); f.position.set(x + .42, h - .25, z); f.userData.fx = true; root.add(f); flames.push(f);
    lamps.push({ x: x + .42, y: h, z, color, r: 13, i: 2.4 });
  };
  const roots = (x, z, s = 1, color = TH.root) => { for (let i = 0; i < 3; i++) { const r = tcyl(stat, .12 * s, .22 * s, rand(1.5, 3) * s, color, x + rand(-.6, .6), .6 * s, z + rand(-.6, .6), 5); r.rotation.set(rand(-.9, .9), rand(0, 3), rand(-.9, .9)); } };
  const crystal = (x, z, s = 1) => { const c = new THREE.MeshBasicMaterial({ color: TH.crystal || '#d0d8e0', transparent: true, opacity: .85 }); own.push(c); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.25 * s, 0), c); own.push(m.geometry); m.scale.y = 2.4; m.position.set(x + rand(-.4, .4), .4 * s, z + rand(-.4, .4)); m.rotation.set(rand(-.4, .4), rand(0, 3), rand(-.4, .4)); m.userData.fx = true; root.add(m); } lamps.push({ x, y: 1, z, color: TH.crystal || '#c0d0ff', r: 7, i: 1.2, flicker: false }); };
  const X = THEMES[TH.kind]?.({ g, d, TH, LY, root, stat, own, cols, lamps, flames, anim, rand, R0, wall, lantern, crystal, floorRect, floorDisc, ROCKS, hooks, CW, CL }) || null;
  XW = X;

  // ---------------- rooms and passages
  for (const R of LY.rooms) {
    if (R.shape === 'r') {
      floorRect(R.cx, R.cz, R.w, R.len);
      const gapN = R.i < LY.rooms.length - 1, gapS = true; // (south: the passage in; the entry's is the mine's mouth)
      // west (tall) and east (low)
      wall(R.x0 - .8, R.z0 + .5, R.x0 - .8, R.z1 - .5, true); wall(R.x1 + .8, R.z0 + .5, R.x1 + .8, R.z1 - .5, false);
      // north (tall) with the passage's gap, south (low) with its gap
      const half = CW / 2 + .2;
      if (gapN) { wall(R.x0 - .8, R.z1 - .8, -half - .8, R.z1 - .8, true); wall(half + .8, R.z1 - .8, R.x1 + .8, R.z1 - .8, true); } else wall(R.x0 - .8, R.z1 - .8, R.x1 + .8, R.z1 - .8, true);
      if (gapS) { wall(R.x0 - .8, R.z0 + .8, -half - .8, R.z0 + .8, false); wall(half + .8, R.z0 + .8, R.x1 + .8, R.z0 + .8, false); }
      // dressing: timber frames along the walls, lanterns, roots breaking through, ore crystals
      if (X?.room?.(R)) continue;
      for (let z = R.z0 - 3; z > R.z1 + 2; z -= 6) {
        for (const sx of [-1, 1]) { const x = sx < 0 ? R.x0 + .35 : R.x1 - .35; tcyl(stat, .16, .18, 3.4, '#6a4a2a', x, 1.7, z, 6); }
        box(stat, R.w + .4, .3, .35, '#5a3c22', 0, 3.45, z); // (a cross beam: low enough to read as a mine, high enough to walk under)
      }
      lantern(R.x0 + .9, R.cz - R.len * .2); lantern(R.x1 - .9, R.cz + R.len * .2);
      if (R.kind !== 'entry') { roots(R.x0 + 1.2, R.z1 + 2, 1.2); crystal(R.x1 - 1.5, R.z1 + 2.2, 1); }
    } else {
      floorDisc(R.cx, R.cz, R.r);
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2;
        const sx = Math.sin(am), sz = Math.cos(am);
        if (Math.abs(sx) < CW / 2 / R.r + .06 && sz > 0) continue; // (the way in, south)
        if (Math.abs(sx) < CW / 2 / R.r + .06 && sz < 0 && R.i < LY.rooms.length - 1) continue; // (the way on, north)
        const tall = sx < .35 || sz < -.35; // (far sides: tall)
        wall(R.cx + Math.sin(a0) * (R.r + .9), R.cz + Math.cos(a0) * (R.r + .9), R.cx + Math.sin(a1) * (R.r + .9), R.cz + Math.cos(a1) * (R.r + .9), tall);
      }
      // the pillars (the charge breaks against them as against the walls), roots coiled round them
      if (X?.arena?.(R)) { R.pillarAt ||= []; continue; }
      const np = R.pillars || 4;
      R.pillarAt = [];
      for (let i = 0; i < np; i++) {
        const a = (i + .5) / np * TAU, x = R.cx + Math.sin(a) * R.r * .58, z = R.cz + Math.cos(a) * R.r * .58;
        tcyl(stat, 1.1, 1.4, 7, ROCKS[i % 3], x, 3.5, z, 8); roots(x, z, 1.6);
        cols.push({ type: 'circle', x, z, r: 1.4 }); R.pillarAt.push({ x, z, r: 1.5 });
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3; crystal(R.cx + Math.sin(a) * (R.r - 1.6), R.cz + Math.cos(a) * (R.r - 1.6), 1.3); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; lantern(R.cx + Math.sin(a) * (R.r - .8), R.cz + Math.cos(a) * (R.r - .8), 3.2, TH.rootGlow || TH.light); }
      lamps.push({ x: R.cx, y: 7, z: R.cz, color: TH.rootGlow || TH.light, r: R.r * 1.6, i: 1.6, flicker: false });
    }
  }
  for (const C of LY.passages) {
    floorRect(C.x, (C.z0 + C.z1) / 2, C.w, CL + .2);
    wall(C.x - C.w / 2 - .8, C.z0, C.x - C.w / 2 - .8, C.z1, true); wall(C.x + C.w / 2 + .8, C.z0, C.x + C.w / 2 + .8, C.z1, false);
  }
  // the mouth: daylight falling in from the south, the timber frame of the mine
  const E = LY.rooms[0];
  if (!X?.mouth?.(E)) box(stat, .4, 4, .4, '#6a4a2a', -2.4, 2, E.z0 + .4); box(stat, .4, 4, .4, '#6a4a2a', 2.4, 2, E.z0 + .4); box(stat, 5.4, .45, .5, '#5a3c22', 0, 4, E.z0 + .4);
  if (!X?.mouth) lamps.push({ x: 0, y: 3.5, z: E.z0 - 1, color: '#fff0d0', r: 14, i: 3.6, flicker: false });

  // ---------------- the gates: bars of iron and timber across each passage, sunk into the floor when open
  const gates = LY.gates.map((G) => {
    const grp = new THREE.Group(); grp.position.set(G.x, 0, G.z); root.add(grp);
    const kind = d.route[G.from]?.kind;
    if (X?.gate?.(G, grp, kind)) { /* (the dungeon's own) */ } else if (kind === 'gate') { // the Root Seal: a wall of living roots that parts
      for (const s of [-1, 1]) { const half = new THREE.Group(); half.position.x = s * CW / 4; grp.add(half); for (let i = 0; i < 7; i++) { const r = tcyl(half, .2, .28, 4.6, i % 2 ? TH.root : '#4a2e18', s * (i - 3) * .17, 2.3, rand(-.2, .2), 5); r.rotation.z = rand(-.25, .25); } ball(half, .45, TH.rootGlow || '#e0a040', 0, 2.4, .35, 1, { basic: true }); half.userData.s = s; }
    } else if (kind === 'mechanic') { // the sluice gate: planks on a frame
      box(grp, CW, 4.2, .35, '#5a3c22', 0, 2.1, 0); for (let i = 0; i < 5; i++) box(grp, CW + .1, .18, .4, '#3a2a1a', 0, .5 + i * .85, .02);
    } else {
      for (let i = 0; i < 6; i++) box(grp, .16, 4.4, .16, '#3a3a40', -CW / 2 + .45 + i * (CW - .9) / 5, 2.2, 0);
      box(grp, CW, .25, .25, '#2a2a30', 0, 3.9, 0); box(grp, CW, .25, .25, '#2a2a30', 0, 1.2, 0);
    }
    return { ...G, grp, kind, k: 0 };
  });

  // ---------------- the props of the goals
  const props = {};
  const roomOf = (kind) => LY.rooms.find((r) => r.kind === kind);
  {
    const S = roomOf('mechanic');
    if (S && !X?.mech?.(S, props)) {
      props.winchSpots = [{ x: S.x0 + 2.4, z: S.z1 + 3.2 }, { x: S.x1 - 2.4, z: S.z1 + 3.2 }];
      props.winches = props.winchSpots.map((w) => {
        const grp = new THREE.Group(); grp.position.set(w.x, 0, w.z); root.add(grp);
        for (const sx of [-.7, .7]) box(grp, .25, 1.4, .25, '#5a3c22', sx, .7, 0);
        const drum = new THREE.Group(); drum.position.y = 1.2; grp.add(drum); tcyl(drum, .4, .4, 1.2, '#6a4a2a', 0, 0, 0, 8).rotation.z = Math.PI / 2; box(drum, .1, .9, .1, '#3a2a1a', .65, .3, 0);
        const rm = new THREE.MeshBasicMaterial({ color: '#ffd060', transparent: true, opacity: .7, side: THREE.DoubleSide, depthWrite: false }); own.push(rm);
        const ringG = new THREE.RingGeometry(1.25, 1.45, 32, 1, 0, TAU); ringG.rotateX(-Math.PI / 2); own.push(ringG);
        const ring = new THREE.Mesh(ringG, rm); ring.position.y = .05; ring.userData.fx = true; grp.add(ring);
        cols.push({ type: 'circle', x: w.x, z: w.z, r: .7 });
        return { ...w, grp, drum, ring, rm, spin: 0 };
      });
      // the dam: a low stone sill with water held behind the sluice gate
      const wm = new THREE.MeshBasicMaterial({ color: '#2a4a5a', transparent: true, opacity: .75 }); own.push(wm);
      const wg = new THREE.PlaneGeometry(CW + 6, 3); wg.rotateX(-Math.PI / 2); own.push(wg);
      const water = new THREE.Mesh(wg, wm); water.position.set(0, .06, S.z1 - CL / 2 - 1.2); water.userData.fx = true; root.add(water); props.water = water;
    }
    const A = roomOf('arena'); if (A) props.arena = { x: A.cx, z: A.cz, r: A.r, pillars: A.pillarAt || [], rods: A.rodsAt || [] }; // (rods: a theme's lightning rods, anemoi.js)
    const G = roomOf('gate'); if (G) props.antechamber = { x: G.cx, z: G.cz + 1 };
    const W = roomOf('reward');
    if (W && !X?.cache?.(W, props)) {
      const c = { x: W.cx, z: W.cz - 1.5 }; props.cache = c;
      const grp = new THREE.Group(); grp.position.set(c.x, 0, c.z); root.add(grp);
      box(grp, 1.8, .9, 1.1, '#5a3c22', 0, .45, 0); box(grp, 1.9, .16, 1.2, '#b8c0c8', 0, .92, 0);
      for (let i = 0; i < 9; i++) box(grp, .4, .14, .2, '#d8e0e8', -.6 + (i % 3) * .6, 1.08 + Math.floor(i / 3) * .15, -.2 + (i % 2) * .3);
      const lid = new THREE.Group(); lid.position.set(0, .95, -.55); grp.add(lid); box(lid, 1.9, .2, 1.15, '#4a3220', 0, .1, .55); props.lid = lid;
      cols.push({ type: 'box', x: c.x, z: c.z, hw: 1, hd: .65, rot: 0 });
      lamps.push({ x: c.x, y: 2, z: c.z, color: '#e8f0ff', r: 9, i: 2.2, flicker: false });
      crystal(W.x0 + 1.4, W.z1 + 1.4, 1.4); crystal(W.x1 - 1.4, W.z1 + 1.4, 1.4);
      // Roy 09.11 ("a way out at the end"): the exit, plain to see: a timber door-frame of pale light, a ring on the floor in front of it
      // (instance.js: its use key leaves; the hoard first, when she has not taken it)
      const ex = { x: W.x1 - 2.6, z: W.z0 - 5.5 }; props.exitPortal = ex;
      for (const sx of [-1.4, 1.4]) box(stat, .4, 3.4, .4, '#6a4a2a', ex.x + sx, 1.7, ex.z); box(stat, 3.4, .4, .5, '#5a3c22', ex.x, 3.5, ex.z);
      const pm = new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: .5, side: THREE.DoubleSide, depthWrite: false }); own.push(pm);
      const pgeo = new THREE.PlaneGeometry(2.4, 3.2); own.push(pgeo); const pl = new THREE.Mesh(pgeo, pm); pl.position.set(ex.x, 1.7, ex.z); pl.userData.fx = true; root.add(pl);
      const prg = new THREE.RingGeometry(1.3, 1.55, 32); prg.rotateX(-Math.PI / 2); own.push(prg); const pr = new THREE.Mesh(prg, pm); pr.position.set(ex.x, .06, ex.z + 1.2); pr.userData.fx = true; root.add(pr);
      lamps.push({ x: ex.x, y: 2.2, z: ex.z + 1, color: '#bfe8ff', r: 10, i: 2.4, flicker: false });
      props.portalFx = { pm, pr };
    }
    const O = roomOf('miniboss'); if (O && !X?.dress?.()) { for (let i = 0; i < 5; i++) { const x = rand(O.x0 + 2, O.x1 - 2), z = rand(O.z1 + 2, O.z0 - 4); if (Math.abs(x) < 3) continue; box(stat, rand(1, 2), rand(.6, 1.2), rand(1, 2), ROCKS[i % 3], x, .4, z).rotation.y = rand(0, 3); } }
    const H = roomOf('combat'); if (H && !X?.dress) { for (const sx of [-1, 1]) { box(stat, .2, .12, H.len - 2, '#4a4a4e', sx * 1.1, .06, H.cz); } box(stat, 1.4, .9, 2, '#5a4a3a', -1.1, .55, H.cz + 3); box(stat, 1.2, .3, 1.6, '#8a8a90', -1.1, 1.05, H.cz + 3); }
  }
  P.bake(stat);
  root.visible = false;

  const spots = LY.rooms.map((r) => ({ x: r.cx, z: r.shape === 'c' ? r.z0 - 3 : r.z0 - 2.5 }));
  const arrive = { x: 0, z: E.z0 - 2.5 };
  const blockedGate = (x, z) => {
    for (const G of gates) {
      if (Math.abs(z - G.z) > .9 || Math.abs(x - G.x) > G.w / 2 + .2) continue;
      if (!hooks.gateOpen?.(G.from)) return true;
      // the arena's way in: once the fight is on, nobody leaves it (coming in, from the antechamber, is allowed)
      if (d.route[G.to]?.kind === 'arena' && hooks.arenaLock?.() && g.player && g.player.pos.z < G.z) return true;
    }
    return false;
  };
  const inPillar = (x, z) => (props.arena?.pillars || []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
  const realm = {
    id: 'dg:' + instId, kind: 'dungeon', dungeon: d.id, instance: instId, keepFoes: true,
    root, colliders: cols, lamps, own, layout: LY, gates, props, spots, surface: X?.surface || 'cave', fogNear: X?.fogNear ?? 6, fogFar: X?.fogFar ?? 46,
    music: X?.music || 'rl_cave', drone: .7,
    sky: X?.sky || { sun: '#c8b498', sunI: .5, sky: '#a89482', ground: '#3e3024', hemiI: 1.55, fog: TH.fog || '#060508', night: .7, lamps: true }, // (a mine lit by its lanterns: dark, but the floor and the walls read)
    theme: X, onPhase: (ph, P) => X?.onPhase?.(ph, P, props), burns: (x, z) => X?.burns?.(x, z) || 0, hazard: X?.hazard || null,
    points: { shore: arrive, arrive, exit: FAR, mouth: { x: 0, z: E.z0 - .5 }, ...props },
    ground: () => 0,
    waterLevel: () => null,
    inBounds: (x, z) => x > -40 && x < 40 && z < 8 && z > LY.zEnd - 8,
    blocked: (x, z) => !onFloor(LY, x, z, .35) || blockedGate(x, z) || inPillar(x, z) || !!X?.blocked?.(x, z),
    floorSpot(x, z, clear = 1) {
      const ok = (px, pz) => !!onFloor(LY, px, pz, clear + .3) && !blockedGate(px, pz) && !inPillar(px, pz) && !cols.some((c) => Math.hypot(px - c.x, pz - c.z) < (c.r || 1) + clear * .7);
      if (ok(x, z)) return { x, z };
      for (let dd = .5; dd < 25; dd += .5) for (let i = 0, n = Math.max(8, Math.round(dd * 5)); i < n; i++) { const a = i / n * TAU, px = x + Math.sin(a) * dd, pz = z + Math.cos(a) * dd; if (ok(px, pz)) return { x: px, z: pz }; }
      return { ...arrive };
    },
    // metres from (x, z) along angle a to the edge of the floor (the charge's lane)
    wall(x, z, a) { const fx = Math.sin(a), fz = Math.cos(a); for (let s = 1; s < 60; s += .5) { const px = x + fx * s, pz = z + fz * s; if (!onFloor(LY, px, pz, .6) || inPillar(px, pz)) return s; } return 60; },
    update(dt, tt) {
      for (const f of flames) f.scale.setScalar(.85 + .3 * Math.sin(tt * 11 + f.position.x * 3));
      for (const G of gates) {
        const want = hooks.gateOpen?.(G.from) ? 1 : 0; // (the arena's stays open in the fight: it lets the risen back in, and only the way out is barred)
        const was = G.k; G.k += Math.max(-dt / .5, Math.min(dt / 1.4, want - G.k));
        if (G.anim) G.anim(G.k, dt);
        else if (G.kind === 'gate') { for (const h of G.grp.children) h.position.x = h.userData.s * (CW / 4 + G.k * CW * .45); }
        else G.grp.position.y = -4.6 * G.k * G.k * (3 - 2 * G.k);
        if ((was < .02 && G.k >= .02) || (was > .98 && G.k <= .98)) hooks.onGate?.(G, G.k > was);
      }
      X?.update?.(dt, tt);
      if (X?.mechUpdate && hooks.winches?.()) X.mechUpdate(dt, hooks.winches(), hooks.now?.() ?? tt, hooks.players?.() || 1);
      else if (props.winches && hooks.winches) {
        const W = hooks.winches(), t = hooks.now?.() ?? tt, np = hooks.players?.() || 1;
        props.winches.forEach((w, i) => {
          const left = W.left(i, t, np), on = !!W.pulled[i] || W.open;
          w.spin += dt * (on && !W.open ? 6 : 0); w.drum.rotation.x = w.spin;
          w.rm.color.set(W.open ? '#7aff9a' : on ? '#ffd060' : '#a08060'); w.rm.opacity = W.open ? .4 : on ? .5 + .4 * left : .35;
          w.ring.scale.setScalar(on && !W.open ? .4 + .6 * left : 1);
        });
        if (props.water) props.water.position.z += ((W.open ? 1 : 0) * -6 + (LY.rooms.find((r) => r.kind === 'mechanic').z1 - CL / 2 - 1.2) - props.water.position.z) * Math.min(1, dt);
      }
      if (props.portalFx) { props.portalFx.pm.opacity = .42 + .18 * Math.sin(tt * 3); props.portalFx.pr.scale.setScalar(1 + .06 * Math.sin(tt * 3)); }
      if (props.lid) { const want = hooks.cacheOpen?.() ? -1.9 : 0; props.lid.rotation.x += (want - props.lid.rotation.x) * Math.min(1, dt * 3); }
    },
    dispose() {
      X?.dispose?.();
      root.traverse((o) => { if (o.userData?.baked) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      for (const x of own) x.dispose?.();
      root.removeFromParent();
    },
  };
  return realm;
}
