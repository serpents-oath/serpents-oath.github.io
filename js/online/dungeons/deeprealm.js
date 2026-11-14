// BETA ONLINE: PARTY DUNGEONS 4 and 5, their places (Roy 05.11: "each dungeon must look and play clearly different"). The same
// realm contract and the same route layout as dungeon 1 (realm.js layoutOf / onFloor: the rooms north of the door, a gate
// across each passage, a round arena), dressed in a world of its own:
//   drowned  (Helike): a sunken marble city under green water light. Broken colonnades for walls, fallen statues, coral and
//            weed, cold teal braziers. The Tide Locks: three valve wheels and a current channel across the room (it drags you
//            west: deep.js); the temple arena: six broken columns round the altar pool Keteios is coiled in, and the flood
//            water that rises over half the floor (from the boss's state, every page alike).
//   starfall (the Abyss): isles of violet stone floating in a void of stars, no walls but the edge's faint light and the drift
//            of rocks, star-lanterns. The Orrery: three consoles and three nested rings in the middle that turn as they are
//            used, a beam when they line up; the throne arena: an inner island and a ring of eight plates that turn between
//            phases, crack (red, the telegraph) and fall into the void for a while.
// The state the realm shows that is the fight's (the flood, the plates) comes in through realm.deep, which deep.js fills every
// frame from the boss's animation fields. Performance (the brief's perf notes): one merged static mesh per realm (props.bake),
// a few lamps per room (the sky's point-light pool lights the nearest), no per-frame allocation.
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone } from '../../models.js';
import { TELE_ALPHA } from '../../projectiles.js';
import * as P from '../../props.js';
import { paintFloor, floorKindOf } from './pqlook.js';
import { layoutOf, onFloor } from './realm.js';
import { PLATES, plateAt } from './deepcore.js';

const TAU = Math.PI * 2, CW = 5, CL = 6;
const FAR = { x: 1e6, z: 1e6 };

export function buildDeepRealm(g, d, instId, hooks = {}) {
  const TH = d.theme, LY = layoutOf(d), R0 = P.rng(11 + d.n * 37), drowned = TH.style !== 'starfall';
  const root = new THREE.Group(), stat = new THREE.Group(); root.add(stat);
  const own = [], cols = [], lamps = [], flick = [], spin = [];
  const rand = (a, b) => a + R0() * (b - a);
  const basic = (c, o = 1, add = false) => { const m = new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide }); own.push(m); return m; };
  const fxMesh = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.fx = true; own.push(geo); parent.add(m); return m; };
  // ---------------- the floor: marble flags with cracks and weed (drowned), violet stone with star specks (starfall)
  const FK = floorKindOf(d); // (pq159: the party quests' own painted floor, pqlook.js; its 128 px tile spans 8 m)
  const tex = FK ? (() => { const t = paintFloor(TH, FK, R0); t.repeat.set(.5, .5); own.push(t); return t; })() : (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = TH.floor; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 220; i++) { const c = new THREE.Color(TH.floor).multiplyScalar(.78 + R0() * .5); x.fillStyle = c.getStyle(); x.fillRect((R0() * 64) | 0, (R0() * 64) | 0, 1 + ((R0() * 3) | 0), 1 + ((R0() * 3) | 0)); }
    if (drowned) {
      x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 4; i++) { x.fillRect(0, i * 16, 64, 1); x.fillRect(i * 16 + (i % 2) * 8, 0, 1, 64); }
      for (let i = 0; i < 14; i++) { x.fillStyle = 'rgba(70,120,90,.45)'; x.fillRect((R0() * 64) | 0, (R0() * 64) | 0, 2 + ((R0() * 4) | 0), 1); }
    } else {
      for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(230,210,255,.75)'; x.fillRect((R0() * 64) | 0, (R0() * 64) | 0, 1, 1); }
      x.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 5; i++) { const y = (R0() * 64) | 0; x.fillRect(0, y, 64, 1); }
    }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; own.push(t); return t;
  })();
  const floorMat = new THREE.MeshLambertMaterial({ map: tex }); own.push(floorMat);
  const uvs = (geo, s) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s[0], uv.getY(i) * s[1]); };
  const floorRect = (cx, cz, w, l, y = 0) => { const geo = new THREE.PlaneGeometry(w, l); geo.rotateX(-Math.PI / 2); uvs(geo, [w / 4, l / 4]); own.push(geo); const m = new THREE.Mesh(geo, floorMat); m.position.set(cx, y, cz); m.receiveShadow = true; m.userData.dgFloor = 1; root.add(m); return m; };
  const STONE = [TH.rock, new THREE.Color(TH.rock).multiplyScalar(.82).getStyle(), new THREE.Color(TH.rock).multiplyScalar(1.18).getStyle()];
  const MARB = [TH.marble, new THREE.Color(TH.marble).multiplyScalar(.85).getStyle()];
  // ---------------- walls: a broken colonnade (drowned) or the edge of an isle over the void (starfall)
  const column = (x, z, h, broken = false) => {
    tcyl(stat, .5, .55, h, MARB[0], x, h / 2, z, 8); box(stat, 1.3, .3, 1.3, MARB[1], x, .15, z);
    if (!broken) box(stat, 1.3, .35, 1.3, MARB[1], x, h + .1, z); else box(stat, .9, .6, .9, MARB[0], x + rand(-.8, .8), .3, z + rand(-.8, .8)).rotation.set(rand(0, 1), rand(0, 3), rand(0, 1));
    if (drowned && R0() < .5) for (let i = 0; i < 2; i++) cone(stat, .12, rand(.6, 1.2), TH.moss, x + rand(-.5, .5), rand(.3, h * .6), z + rand(-.5, .5), 4).rotation.z = rand(-.6, .6);
  };
  const wall = (x0, z0, x1, z1, tall) => {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0);
    if (drowned) {
      const n = Math.max(1, Math.round(len / 3.2));
      for (let i = 0; i < n; i++) {
        const k = (i + .5) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
        if (tall) { const br = R0() < .3; column(x, z, br ? rand(1.5, 3) : rand(4.4, 5.6), br); if (!br && R0() < .6) box(stat, .7, 4, len / n + .4, STONE[i % 3], x, 2, z).rotation.y = a; }
        else { const b = box(stat, rand(1.2, 1.7), rand(.6, 1.1), len / n + .3, i % 2 ? MARB[1] : STONE[i % 3], x, .35, z); b.rotation.y = a + rand(-.1, .1); }
      }
    } else {
      // (the isle's rim: a low lip of stone, a faint line of light, rocks drifting off it)
      const n = Math.max(1, Math.round(len / 2.4));
      for (let i = 0; i < n; i++) { const k = (i + .5) / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k; box(stat, rand(.8, 1.3), rand(.25, .5), len / n + .2, STONE[i % 3], x, -.05, z).rotation.y = a + rand(-.1, .1); if (tall && R0() < .35) { const r = box(stat, rand(.8, 1.8), rand(.8, 1.6), rand(.8, 1.8), STONE[(i + 1) % 3], x + rand(-1.6, 1.6), rand(1.5, 4.5), z + rand(-1.6, 1.6)); r.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); } }
      const lg = new THREE.PlaneGeometry(.18, len); lg.rotateX(-Math.PI / 2); const m = fxMesh(lg, edgeMat); m.position.set((x0 + x1) / 2, .04, (z0 + z1) / 2); m.rotation.y = a;
    }
  };
  const edgeMat = basic(TH.light, .55, true);
  const brazier = (x, z, h = 1.4, color = TH.light) => {
    if (drowned) { tcyl(stat, .25, .35, h, '#5a6a6a', x, h / 2, z, 6); tcyl(stat, .55, .3, .35, '#6a7a72', x, h + .1, z, 8); }
    else { tcyl(stat, .12, .2, h, STONE[0], x, h / 2, z, 5); }
    const f = fxMesh(new THREE.OctahedronGeometry(drowned ? .3 : .38, 0), basic(color, .9, true)); f.position.set(x, h + (drowned ? .45 : .7), z); flick.push(f);
    lamps.push({ x, y: h + 1, z, color, r: 12, i: 2.2 });
  };
  const statue = (x, z, rot = 0, fallen = false) => {
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rot; stat.add(grp);
    box(grp, 1.4, .5, 1.4, MARB[1], 0, .25, 0);
    const body = new THREE.Group(); body.position.y = .5; grp.add(body); if (fallen) { body.rotation.z = Math.PI / 2 - .2; body.position.set(1.4, .4, 0); }
    box(body, .8, 1.6, .5, MARB[0], 0, .8, 0); box(body, .55, .55, .5, MARB[0], 0, 1.95, 0); box(body, .25, 1.1, .25, MARB[1], -.55, 1.1, 0).rotation.z = .3; box(body, .7, .7, .4, MARB[1], 0, 2.5, -.1);
    if (drowned) cone(body, .1, .7, TH.moss, .3, 2.2, .3, 4);
  };
  const coral = (x, z, s = 1) => { for (let i = 0; i < 4; i++) { const c = tcyl(stat, .06 * s, .12 * s, rand(.6, 1.4) * s, i % 2 ? '#d86a6a' : '#e89a6a', x + rand(-.4, .4), .4 * s, z + rand(-.4, .4), 4); c.rotation.set(rand(-.5, .5), 0, rand(-.5, .5)); } };
  const shard = (x, z, s = 1) => { const c = basic(TH.crystal, .85); for (let i = 0; i < 3; i++) { const m = fxMesh(new THREE.OctahedronGeometry(.25 * s, 0), c); m.scale.y = 2.4; m.position.set(x + rand(-.4, .4), .45 * s, z + rand(-.4, .4)); m.rotation.set(rand(-.4, .4), rand(0, 3), rand(-.4, .4)); } };

  // ---------------- the void under the starfall isles: a far floor of stars
  if (!drowned) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'); x.fillStyle = '#05030c'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 140; i++) { const b = R0(); x.fillStyle = `rgba(${200 + (b * 55) | 0},${190 + (b * 50) | 0},255,${.3 + b * .7})`; x.fillRect((R0() * 128) | 0, (R0() * 128) | 0, b > .9 ? 2 : 1, b > .9 ? 2 : 1); }
    const vt = new THREE.CanvasTexture(cv); vt.wrapS = vt.wrapT = THREE.RepeatWrapping; vt.repeat.set(6, 10); vt.magFilter = THREE.NearestFilter; own.push(vt);
    const vg = new THREE.PlaneGeometry(160, 260); vg.rotateX(-Math.PI / 2); const vm = new THREE.MeshBasicMaterial({ map: vt, fog: false }); own.push(vm);
    const v = fxMesh(vg, vm); v.position.set(0, -14, LY.zEnd / 2);
  }
  // ---------------- rooms and passages
  for (const R of LY.rooms) {
    if (R.shape === 'r') {
      floorRect(R.cx, R.cz, R.w, R.len);
      if (!drowned) { box(stat, R.w + .4, 2.2, R.len + .4, STONE[1], R.cx, -1.15, R.cz); for (let i = 0; i < 5; i++) cone(stat, rand(1, 2.4), rand(3, 6), STONE[i % 3], R.cx + rand(-R.w / 2, R.w / 2), -2.2 - rand(1, 3), R.cz + rand(-R.len / 2, R.len / 2), 5).rotation.x = Math.PI; }
      const gapN = R.i < LY.rooms.length - 1, half = CW / 2 + .2;
      wall(R.x0 - .8, R.z0 + .5, R.x0 - .8, R.z1 - .5, true); wall(R.x1 + .8, R.z0 + .5, R.x1 + .8, R.z1 - .5, false);
      if (gapN) { wall(R.x0 - .8, R.z1 - .8, -half - .8, R.z1 - .8, true); wall(half + .8, R.z1 - .8, R.x1 + .8, R.z1 - .8, true); } else wall(R.x0 - .8, R.z1 - .8, R.x1 + .8, R.z1 - .8, true);
      wall(R.x0 - .8, R.z0 + .8, -half - .8, R.z0 + .8, false); wall(half + .8, R.z0 + .8, R.x1 + .8, R.z0 + .8, false);
      brazier(R.x0 + 1, R.cz - R.len * .22); brazier(R.x1 - 1, R.cz + R.len * .22);
      if (R.kind === 'combat') {
        if (drowned) { statue(R.x0 + 3, R.cz + 4, .4); statue(R.x1 - 3.5, R.cz - 5, -.8, true); coral(R.x1 - 2, R.cz + 6); coral(R.x0 + 2, R.cz - 7, 1.3); column(-3, R.cz, 2.2, true); column(3.4, R.cz - 7, 1.6, true); }
        else { shard(R.x0 + 2, R.cz + 5, 1.4); shard(R.x1 - 2, R.cz - 6, 1.2); for (let i = 0; i < 4; i++) { const b = box(stat, rand(1, 2), rand(.6, 1.3), rand(1, 2), STONE[i % 3], rand(R.x0 + 2, R.x1 - 2), .35, rand(R.z1 + 3, R.z0 - 3)); b.rotation.y = rand(0, 3); } }
      }
      if (R.kind === 'miniboss') { if (drowned) { statue(R.x0 + 2.5, R.z1 + 3, .3); statue(R.x1 - 2.5, R.z1 + 3, -.3); for (let i = 0; i < 4; i++) column(R.x0 + 3 + i * (R.w - 6) / 3, R.z0 - 3, 1.2 + (i % 2), true); } else { shard(R.x0 + 2, R.z1 + 2, 1.6); shard(R.x1 - 2, R.z1 + 2, 1.6); } }
    } else {
      // the arena floor (drowned: one disc; starfall: an inner island and eight plates, built below)
      if (drowned) { const geo = new THREE.CircleGeometry(R.r, 48); geo.rotateX(-Math.PI / 2); uvs(geo, [R.r / 2, R.r / 2]); own.push(geo); const m = new THREE.Mesh(geo, floorMat); m.position.set(R.cx, .01, R.cz); m.receiveShadow = true; root.add(m); }
      const n = 32;
      for (let i = 0; i < n; i++) {
        const a0 = i / n * TAU, a1 = (i + 1) / n * TAU, am = (a0 + a1) / 2, sx = Math.sin(am), sz = Math.cos(am);
        if (Math.abs(sx) < CW / 2 / R.r + .06 && sz > 0) continue;
        if (Math.abs(sx) < CW / 2 / R.r + .06 && sz < 0 && R.i < LY.rooms.length - 1) continue;
        wall(R.cx + Math.sin(a0) * (R.r + .9), R.cz + Math.cos(a0) * (R.r + .9), R.cx + Math.sin(a1) * (R.r + .9), R.cz + Math.cos(a1) * (R.r + .9), sx < .35 || sz < -.35);
      }
      R.pillarAt = [];
      if (drowned) {
        const np = R.pillars || 6;
        for (let i = 0; i < np; i++) { const a = (i + .5) / np * TAU, x = R.cx + Math.sin(a) * R.r * .72, z = R.cz + Math.cos(a) * R.r * .72; column(x, z, i % 2 ? 6.5 : 3.2, i % 2 === 0); cols.push({ type: 'circle', x, z, r: .9 }); R.pillarAt.push({ x, z, r: 1 }); }
        // the altar pool in the middle: a dark ring of marble and the glowing water Keteios rises from
        for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; box(stat, 1.8, .45, .9, MARB[i % 2], R.cx + Math.sin(a) * 6.4, .22, R.cz + Math.cos(a) * 6.4).rotation.y = a; }
        const pg = new THREE.CircleGeometry(6, 28); pg.rotateX(-Math.PI / 2); const pool = fxMesh(pg, basic(TH.water, .85)); pool.position.set(R.cx, .06, R.cz);
        lamps.push({ x: R.cx, y: 3, z: R.cz, color: TH.glow, r: 18, i: 2.4, flicker: false });
        for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .4; brazier(R.cx + Math.sin(a) * (R.r - 1.2), R.cz + Math.cos(a) * (R.r - 1.2), 1.6); }
      } else {
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .3; brazier(R.cx + Math.sin(a) * (R.r - 1.5), R.cz + Math.cos(a) * (R.r - 1.5), 2.4, TH.star); }
        lamps.push({ x: R.cx, y: 6, z: R.cz, color: TH.light, r: R.r * 1.4, i: 1.8, flicker: false });
      }
    }
  }
  for (const C of LY.passages) {
    floorRect(C.x, (C.z0 + C.z1) / 2, C.w, CL + .2);
    if (!drowned) box(stat, C.w, 1.6, CL, STONE[1], C.x, -.85, (C.z0 + C.z1) / 2);
    wall(C.x - C.w / 2 - .8, C.z0, C.x - C.w / 2 - .8, C.z1, true); wall(C.x + C.w / 2 + .8, C.z0, C.x + C.w / 2 + .8, C.z1, false);
  }
  // the way in: a drowned stair's arch, or the rift's torn light
  const E = LY.rooms[0];
  if (drowned) { column(-2.6, E.z0 + .4, 4.4); column(2.6, E.z0 + .4, 4.4); box(stat, 6.6, .6, 1.2, MARB[0], 0, 4.7, E.z0 + .4); }
  else { const rg = new THREE.RingGeometry(2.2, 2.8, 24); const r = fxMesh(rg, basic(TH.light, .7, true)); r.position.set(0, 2.6, E.z0 + .4); spin.push(r); }
  lamps.push({ x: 0, y: 3.5, z: E.z0 - 1, color: drowned ? '#a0f0e8' : '#e0d0ff', r: 14, i: 3, flicker: false });

  // ---------------- the gates
  const gates = LY.gates.map((G) => {
    const grp = new THREE.Group(); grp.position.set(G.x, 0, G.z); root.add(grp);
    const kind = d.route[G.from]?.kind;
    if (kind === 'gate') { // the seal: two stone halves with a glowing sigil (drowned: a trident; starfall: a star) that part
      for (const s of [-1, 1]) { const half = new THREE.Group(); half.position.x = s * CW / 4; grp.add(half); box(half, CW / 2, 4.6, .6, drowned ? MARB[1] : STONE[2], 0, 2.3, 0); const sig = fxMesh(new THREE.BoxGeometry(.18, 2.2, .1), basic(TH.glow, .9, true), half); sig.position.set(-s * CW / 4 + s * .2, 2.4, .35); half.userData.s = s; }
    } else if (kind === 'mechanic' && drowned) { // the lock gate: a bronze sluice
      box(grp, CW, 4.2, .4, '#4a6a5a', 0, 2.1, 0); for (let i = 0; i < 4; i++) box(grp, CW + .1, .2, .45, '#8a7a4a', 0, .6 + i * 1.1, .02);
    } else if (!drowned) { // a curtain of starlight
      const m = fxMesh(new THREE.PlaneGeometry(CW, 4.4), basic(TH.light, .45, true), grp); m.position.y = 2.2; grp.userData.curtain = m;
      for (const s of [-1, 1]) box(grp, .4, 4.6, .4, STONE[2], s * CW / 2, 2.3, 0);
    } else { for (let i = 0; i < 6; i++) box(grp, .16, 4.4, .16, '#7a6a3a', -CW / 2 + .45 + i * (CW - .9) / 5, 2.2, 0); box(grp, CW, .25, .25, '#5a4a2a', 0, 3.9, 0); }
    return { ...G, grp, kind, k: 0 };
  });

  // ---------------- the goals' props
  const props = {}, roomOf = (kind) => LY.rooms.find((r) => r.kind === kind);
  const S = roomOf('mechanic');
  if (S) {
    if (drowned) {
      // three valves: two at the far wall, one across the current (south-east): the walk crosses the channel twice
      props.winchSpots = [{ x: S.x0 + 2.6, z: S.z1 + 3 }, { x: S.x1 - 2.6, z: S.z1 + 3 }, { x: S.x1 - 3, z: S.z0 - 4 }];
      props.current = { z0: S.cz + 2.2, z1: S.cz - 2.2, x0: S.x0, x1: S.x1, v: d.route.find((r) => r.kind === 'mechanic').mech.current || 2 };
      const cg = new THREE.PlaneGeometry(S.w, 4.4); cg.rotateX(-Math.PI / 2); const ctex = (() => { const cv = document.createElement('canvas'); cv.width = 32; cv.height = 16; const x = cv.getContext('2d'); x.fillStyle = TH.water; x.fillRect(0, 0, 32, 16); x.fillStyle = 'rgba(200,250,250,.6)'; for (let i = 0; i < 10; i++) x.fillRect((i * 7) % 32, (i * 5) % 16, 4, 1); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(S.w / 4, 1); t.magFilter = THREE.NearestFilter; own.push(t); return t; })();
      const cm = new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: .8, depthWrite: false }); own.push(cm);
      const ch = fxMesh(cg, cm); ch.position.set(S.cx, .05, S.cz); props.channel = { mesh: ch, tex: ctex };
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) box(stat, .4, .5, .4, MARB[1], S.cx + sx * (S.w / 2 - .6) - sx * i * 1.2 * 0, .25, S.cz + (i - 1) * 2.1);
      // the tide: a sheet of water over the whole room that sinks as the valves open
      const tg = new THREE.PlaneGeometry(S.w, S.len); tg.rotateX(-Math.PI / 2); props.tide = fxMesh(tg, basic(TH.water, .35)); props.tide.position.set(S.cx, .25, S.cz);
      props.winches = props.winchSpots.map((w) => {
        const grp = new THREE.Group(); grp.position.set(w.x, 0, w.z); root.add(grp);
        tcyl(grp, .22, .22, 1.1, '#6a7a6a', 0, .55, 0, 6); const wheel = new THREE.Group(); wheel.position.y = 1.2; grp.add(wheel);
        for (let i = 0; i < 4; i++) box(wheel, 1.2, .1, .1, '#b89a52', 0, 0, 0).rotation.y = i * Math.PI / 4;
        tcyl(wheel, .6, .6, .1, '#8a6a3a', 0, 0, 0, 10);
        const rm = basic('#7af0ff', .6); const rg = new THREE.RingGeometry(1.2, 1.4, 28); rg.rotateX(-Math.PI / 2); const ring = fxMesh(rg, rm, grp); ring.position.y = .06;
        cols.push({ type: 'circle', x: w.x, z: w.z, r: .6 }); return { ...w, grp, drum: wheel, ring, rm, spin: 0 };
      });
    } else {
      // the orrery: three consoles round three nested rings that turn in the middle
      props.winchSpots = [{ x: S.x0 + 3, z: S.cz - 2 }, { x: S.x1 - 3, z: S.cz - 2 }, { x: S.cx, z: S.z1 + 3 }];
      const orr = new THREE.Group(); orr.position.set(S.cx, 2.2, S.cz + 2); root.add(orr); props.orrery = orr;
      const ringMats = [], rings = [];
      for (let i = 0; i < 3; i++) {
        const rg = new THREE.TorusGeometry(1.4 + i * .9, .09, 6, 40); const rm = basic(i === 0 ? '#ffe0a0' : i === 1 ? '#c0a0ff' : '#90c0ff', .9, true); ringMats.push(rm);
        const ring = new THREE.Group(); ring.rotation.x = Math.PI / 2; orr.add(ring); fxMesh(rg, rm, ring);
        const notch = fxMesh(new THREE.OctahedronGeometry(.22, 0), rm, ring); notch.position.set(0, 1.4 + i * .9, 0); rings.push(ring);
      }
      const pointer = fxMesh(new THREE.ConeGeometry(.25, .9, 4), basic('#ffffff', .9, true), orr); pointer.position.set(0, 4.6, 0); pointer.rotation.x = Math.PI;
      const core = fxMesh(new THREE.IcosahedronGeometry(.5, 0), basic(TH.star, .9, true), orr);
      const beamM = basic(TH.star, 0, true), beam = fxMesh(new THREE.CylinderGeometry(.4, .4, 30, 8, 1, true), beamM, orr); beam.position.y = 15;
      props.orr = { rings, ringMats, core, beam, beamM, ang: [0, 0, 0] };
      box(stat, 1.4, .6, 1.4, STONE[2], S.cx, .3, S.cz + 2); cols.push({ type: 'circle', x: S.cx, z: S.cz + 2, r: 1 });
      props.winches = props.winchSpots.map((w, i) => {
        const grp = new THREE.Group(); grp.position.set(w.x, 0, w.z); root.add(grp);
        box(grp, .9, 1.1, .9, STONE[0], 0, .55, 0); const drum = fxMesh(new THREE.OctahedronGeometry(.35, 0), ringMats[i], grp); drum.position.y = 1.55;
        const rm = basic('#e0d0ff', .55); const rg = new THREE.RingGeometry(1.2, 1.4, 28); rg.rotateX(-Math.PI / 2); const ring = fxMesh(rg, rm, grp); ring.position.y = .06;
        cols.push({ type: 'circle', x: w.x, z: w.z, r: .6 }); return { ...w, grp, drum, ring, rm, spin: 0 };
      });
    }
  }
  const A = roomOf('arena');
  if (A) {
    props.arena = { x: A.cx, z: A.cz, r: A.r, pillars: A.pillarAt || [] };
    if (drowned) {
      // the flood: a half-disc of deep water that rises over the side the boss picks (deep.js sets realm.deep.fl/fa/fk)
      const fg = new THREE.CircleGeometry(A.r + .5, 40, 0, Math.PI); fg.rotateX(-Math.PI / 2); const fm = basic(TH.water, 0);
      const flood = fxMesh(fg, fm); flood.position.set(A.cx, .1, A.cz); flood.visible = false;
      const eg = new THREE.PlaneGeometry(2 * A.r + 1, .25); eg.rotateX(-Math.PI / 2); const em = basic('#ff4a3a', 0); const edge = fxMesh(eg, em); edge.position.set(A.cx, .15, A.cz); edge.visible = false;
      props.flood = { mesh: flood, mat: fm, edge, em };
    } else {
      // the inner island and the ring of plates (the plates' group turns by the boss's anim.po)
      const ig = new THREE.CircleGeometry(PLATES.inner, 28); ig.rotateX(-Math.PI / 2); uvs(ig, [3, 3]); own.push(ig); const isl = new THREE.Mesh(ig, floorMat); isl.position.set(A.cx, .02, A.cz); root.add(isl);
      box(stat, 2 * PLATES.inner - 1, 2.6, 2 * PLATES.inner - 1, STONE[1], A.cx, -1.35, A.cz);
      const ring = new THREE.Group(); ring.position.set(A.cx, 0, A.cz); root.add(ring);
      const plates = [];
      for (let i = 0; i < PLATES.n; i++) {
        const a0 = i * TAU / PLATES.n, gp = new THREE.Group(); ring.add(gp);
        // (RingGeometry's theta runs from +x towards +y; laid flat by -90 deg about x, +y becomes -z: our angle a = atan2(x, z) maps to theta = pi/2 - a)
        const geo = new THREE.RingGeometry(PLATES.inner + .15, A.r, 6, 1, Math.PI / 2 - a0 - TAU / PLATES.n + .02, TAU / PLATES.n - .04); geo.rotateX(-Math.PI / 2); own.push(geo);
        const top = new THREE.Mesh(geo, floorMat); top.position.y = .02; gp.add(top);
        const am = (i + .5) * TAU / PLATES.n, rr = (PLATES.inner + A.r) / 2;
        const under = box(gp, A.r - PLATES.inner - 1, 1.6, 2 * Math.PI * rr / PLATES.n - 1.2, STONE[i % 3], Math.sin(am) * rr, -.85, Math.cos(am) * rr); under.rotation.y = am + Math.PI / 2;
        const cg = geo.clone(); own.push(cg); const cm = basic('#ff3a2a', 0); const crack = fxMesh(cg, cm, gp); crack.position.y = .08; crack.renderOrder = 5;
        plates.push({ gp, crack, cm, y: 0 });
      }
      // the plates' seams in starlight (one line set, turning with them): the ring reads in the dark, and so does each plate
      const pts = [], C = (r, i, n) => [Math.sin(i / n * TAU) * r, .1, Math.cos(i / n * TAU) * r];
      for (const r of [PLATES.inner + .1, A.r - .1]) for (let i = 0; i < 64; i++) pts.push(...C(r, i, 64), ...C(r, i + 1, 64));
      for (let i = 0; i < PLATES.n; i++) pts.push(...C(PLATES.inner + .1, i, PLATES.n), ...C(A.r - .1, i, PLATES.n));
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); own.push(sg);
      const sm = new THREE.LineBasicMaterial({ color: TH.light, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false }); own.push(sm);
      const seams = new THREE.LineSegments(sg, sm); seams.userData.fx = true; ring.add(seams);
      props.plates = { ring, list: plates };
    }
  }
  const G = roomOf('gate'); if (G) props.antechamber = { x: G.cx, z: G.cz + 1 };
  const W = roomOf('reward');
  if (W) {
    const c = { x: W.cx, z: W.cz - 1.5 }; props.cache = c;
    const grp = new THREE.Group(); grp.position.set(c.x, 0, c.z); root.add(grp);
    if (drowned) { box(grp, 2, 1, 1.2, '#7a5a2a', 0, .5, 0); box(grp, 2.1, .14, 1.3, '#d8b860', 0, 1.02, 0); for (let i = 0; i < 6; i++) box(grp, .35, .2, .25, i % 2 ? '#e8d890' : '#9ff0e8', -.6 + (i % 3) * .6, 1.2, -.2 + Math.floor(i / 3) * .3); }
    else { box(grp, 2, 1, 1.2, STONE[2], 0, .5, 0); box(grp, 2.1, .14, 1.3, TH.marble, 0, 1.02, 0); for (let i = 0; i < 6; i++) { const m = fxMesh(new THREE.OctahedronGeometry(.18, 0), basic(TH.star, .95, true), grp); m.position.set(-.6 + (i % 3) * .6, 1.25, -.2 + Math.floor(i / 3) * .3); } }
    const lid = new THREE.Group(); lid.position.set(0, 1.02, -.6); grp.add(lid); box(lid, 2.1, .22, 1.25, drowned ? '#6a4a1a' : STONE[0], 0, .1, .6); props.lid = lid;
    cols.push({ type: 'box', x: c.x, z: c.z, hw: 1.05, hd: .65, rot: 0 });
    lamps.push({ x: c.x, y: 2, z: c.z, color: drowned ? '#c0fff4' : '#fff0d0', r: 9, i: 2.2, flicker: false });
    if (drowned) { statue(W.x0 + 2, W.z1 + 2, .5); statue(W.x1 - 2, W.z1 + 2, -.5); } else { shard(W.x0 + 1.5, W.z1 + 1.5, 1.5); shard(W.x1 - 1.5, W.z1 + 1.5, 1.5); }
  }
  P.bake(stat);
  root.visible = false;

  const spots = LY.rooms.map((r) => ({ x: r.cx, z: r.shape === 'c' ? r.z0 - 3 : r.z0 - 2.5 }));
  const arrive = { x: 0, z: E.z0 - 2.5 };
  const deep = { fl: 0, fa: 0, fk: 0, pd: 0, pc: 0, pk: 0, po: 0 }; // (the fight's arena state: deep.js writes it every frame)
  const blockedGate = (x, z) => {
    for (const Gt of gates) {
      if (Math.abs(z - Gt.z) > .9 || Math.abs(x - Gt.x) > Gt.w / 2 + .2) continue;
      if (!hooks.gateOpen?.(Gt.from)) return true;
      if (d.route[Gt.to]?.kind === 'arena' && hooks.arenaLock?.() && g.player && g.player.pos.z < Gt.z) return true;
    }
    return false;
  };
  const inPillar = (x, z) => (props.arena?.pillars || []).some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
  const plateDown = (x, z) => { if (!props.plates || !deep.pd) return false; const i = plateAt(props.arena, x, z, deep.po); return i >= 0 && !!(deep.pd & (1 << i)); };
  const realm = {
    id: 'dg:' + instId, kind: 'dungeon', dungeon: d.id, instance: instId, keepFoes: true, style: TH.style,
    root, colliders: cols, lamps, own, layout: LY, gates, props, spots, deep, surface: drowned ? 'stone' : 'cave', fogNear: drowned ? 5 : 10, fogFar: drowned ? 40 : 70,
    music: drowned ? 'rl_underworld' : 'rl_tartarus', drone: .7,
    sky: drowned
      ? { sun: '#9ad8d0', sunI: .55, sky: '#5a9a9a', ground: '#1a3a3a', hemiI: 1.5, fog: TH.fog, night: .6, lamps: true }  // (green water light from far above)
      : { sun: '#c8b0ff', sunI: .45, sky: '#3a2a6a', ground: '#140c24', hemiI: 1.45, fog: TH.fog, night: .75, lamps: true }, // (starlight from below and above)
    points: { shore: arrive, arrive, exit: FAR, mouth: { x: 0, z: E.z0 - .5 }, ...props },
    ground: () => 0,
    waterLevel: () => null,
    inBounds: (x, z) => x > -40 && x < 40 && z < 8 && z > LY.zEnd - 8,
    blocked: (x, z) => !onFloor(LY, x, z, .35) || blockedGate(x, z) || inPillar(x, z) || plateDown(x, z),
    plateDown,
    floorSpot(x, z, clear = 1) {
      const ok = (px, pz) => !!onFloor(LY, px, pz, clear + .3) && !blockedGate(px, pz) && !inPillar(px, pz) && !plateDown(px, pz) && !cols.some((c) => Math.hypot(px - c.x, pz - c.z) < (c.r || 1) + clear * .7);
      if (ok(x, z)) return { x, z };
      for (let dd = .5; dd < 25; dd += .5) for (let i = 0, n = Math.max(8, Math.round(dd * 5)); i < n; i++) { const a = i / n * TAU, px = x + Math.sin(a) * dd, pz = z + Math.cos(a) * dd; if (ok(px, pz)) return { x: px, z: pz }; }
      return { ...arrive };
    },
    wall(x, z, a) { const fx = Math.sin(a), fz = Math.cos(a); for (let s = 1; s < 60; s += .5) { const px = x + fx * s, pz = z + fz * s; if (!onFloor(LY, px, pz, .6) || inPillar(px, pz)) return s; } return 60; },
    update(dt, tt) {
      for (const f of flick) { f.scale.setScalar(.85 + .3 * Math.sin(tt * 7 + f.position.x * 3)); f.rotation.y += dt; }
      for (const s of spin) s.rotation.z += dt * .8;
      for (const Gt of gates) {
        const want = hooks.gateOpen?.(Gt.from) ? 1 : 0, was = Gt.k; Gt.k += Math.max(-dt / .5, Math.min(dt / 1.4, want - Gt.k));
        if (Gt.kind === 'gate') { for (const h of Gt.grp.children) h.position.x = h.userData.s * (CW / 4 + Gt.k * CW * .45); }
        else if (Gt.grp.userData.curtain) { Gt.grp.userData.curtain.material.opacity = .45 * (1 - Gt.k) * (.8 + .2 * Math.sin(tt * 4)); Gt.grp.userData.curtain.visible = Gt.k < .98; }
        else Gt.grp.position.y = -4.6 * Gt.k * Gt.k * (3 - 2 * Gt.k);
        if ((was < .02 && Gt.k >= .02) || (was > .98 && Gt.k <= .98)) hooks.onGate?.(Gt, Gt.k > was);
      }
      // the mechanic's props from its state (Valves: the wheels and the tide; Orrery: the rings and the beam)
      if (props.winches && hooks.winches) {
        const Wm = hooks.winches(), t = hooks.now?.() ?? tt, np = hooks.players?.() || 1;
        if (Wm) props.winches.forEach((w, i) => {
          if (props.orr) { w.rm.color.set(Wm.open ? '#7aff9a' : Wm.aligned?.(i) ? '#ffe0a0' : '#c0a0ff'); w.rm.opacity = .45 + .2 * Math.sin(tt * 3 + i); w.drum.rotation.y += dt * (1 + (Wm.aligned?.(i) ? 0 : 1.5)); const H = Wm.hint?.(); w.ring.scale.setScalar(H && H.i === i && !Wm.open ? 1 + .15 * Math.sin(tt * 6) : 1); return; }
          const left = Wm.left(i, t, np), on = !!Wm.pulled[i] || Wm.open;
          w.spin += dt * (on && !Wm.open ? 5 : 0); w.drum.rotation.z = w.spin;
          w.rm.color.set(Wm.open ? '#7aff9a' : on ? '#7af0ff' : '#4a7a7a'); w.rm.opacity = Wm.open ? .4 : on ? .45 + .45 * left : .3;
          w.ring.scale.setScalar(on && !Wm.open ? .4 + .6 * left : 1);
        });
        if (props.orr && Wm) {
          const O = props.orr; for (let i = 0; i < 3; i++) { const want = -(Wm.pos?.(i) || 0) / (Wm.steps || 6) * TAU; O.ang[i] += Math.atan2(Math.sin(want - O.ang[i]), Math.cos(want - O.ang[i])) * Math.min(1, dt * 5); O.rings[i].rotation.z = O.ang[i]; }
          O.core.rotation.y += dt * 2; O.beamM.opacity += ((Wm.open ? .55 : 0) - O.beamM.opacity) * Math.min(1, dt * 2);
        }
        if (props.tide && Wm) { const k = Wm.open ? 0 : 1 - .25 * Wm.turned; props.tide.position.y += ((.05 + .4 * k) - props.tide.position.y) * Math.min(1, dt); props.tide.material.opacity = .15 + .25 * k; }
      }
      if (props.channel) props.channel.tex.offset.x -= dt * (props.current?.v || 2) * .25;
      if (props.lid) { const want = hooks.cacheOpen?.() ? -1.9 : 0; props.lid.rotation.x += (want - props.lid.rotation.x) * Math.min(1, dt * 3); }
      // the arena's state from the fight
      if (props.flood) {
        const F = props.flood, on = deep.fl > 0, k = on ? deep.fk : 0;
        F.mesh.visible = on || F.mat.opacity > .01; F.edge.visible = F.mesh.visible;
        F.mesh.rotation.y = deep.fa - Math.PI / 2; F.edge.rotation.y = deep.fa;
        F.mat.opacity += ((on ? .25 + .45 * k : 0) - F.mat.opacity) * Math.min(1, dt * 3); F.mesh.position.y = .1 + .55 * k;
        F.em.opacity = on ? (k < 1 ? .6 + .3 * Math.sin(tt * 10) : .35) : 0;
      }
      if (props.plates) {
        const PL = props.plates; PL.ring.rotation.y += ((deep.po || 0) - PL.ring.rotation.y) * Math.min(1, dt * 1.2);
        PL.list.forEach((p, i) => {
          const down = !!(deep.pd & (1 << i)), cr = !!(deep.pc & (1 << i));
          p.y += ((down ? -16 : 0) - p.y) * Math.min(1, dt * (down ? 1.6 : 2.5)); p.gp.position.y = p.y; p.gp.visible = p.y > -15.5;
          p.cm.opacity = cr ? (.25 + .45 * deep.pk) * (.75 + .25 * Math.sin(tt * 14)) * TELE_ALPHA : 0; p.crack.visible = cr; // (round 43: the crack is a warning: at 80%)
          if (cr) p.gp.position.y = Math.sin(tt * 40 + i) * .05 * deep.pk;
        });
      }
    },
    dispose() {
      root.traverse((o) => { if (o.userData?.baked) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      for (const x of own) x.dispose?.();
      root.removeFromParent();
    },
  };
  return realm;
}
