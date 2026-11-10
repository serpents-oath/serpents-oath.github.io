// BETA ONLINE: PARTY DUNGEONS, dungeon 2: THE KABEIROI FURNACE (40-60), WP2 of Documentation/dungeons/IMPLEMENTATION_PLAN.md.
// The foundry of Hephaestus' smith-helpers in a lava cave, its engines run wild. What is this dungeon's own (data.js holds its
// route, numbers and lines; bossparts.js its boss's fight parts; akmon.js its boss's body):
//   * the place (realm.js THEMES.forge): dark iron and basalt, bronze pipes and braziers instead of the mine's timbers; the
//     bellows hall with two great levers and fire jets across it (the hazard: lanes from nozzles in the walls); the arena, the
//     Great Anvil, ringed by lava, with four channels across its floor that fill one by one in Akmon's overheat (telegraphed:
//     a channel glows for 3 s before it burns; realm burns(x, z) stings whoever stands in a hot one); a wipe cools them again
//   * the lobby (lobby.js LOOKS.forge): a basalt mound with a furnace door and a smoking stack, by Pylos; its NPC Kadmilos, the
//     last engineer, has the weaponsmith's body
//   * the bosses' rows in the game's monster table: Akmon (akmon.js) and the Forge Warden (a bronze bull of the khalkotauros kind,
//     much bigger), both played by bossparts.js PartsBoss
import * as THREE from '../../three.module.min.js';
import { ETYPES } from '../../entities.js';
import { TELE_ALPHA } from '../../projectiles.js';
import { box, tcyl, cone } from '../../models.js';
import { t } from '../../i18n.js';
import { BOSSES } from './data.js';
import { THEMES } from './realm.js';
import { LOOKS } from './lobby.js';
import { PartsBoss } from './bossparts.js';
import { makeAkmon, animateAkmon } from './akmon.js';
import { DX } from './texts.js';

const TAU = Math.PI * 2;
export const FILL = { every: 10, warn: 3 }; // s between two channels filling in the overheat; s a channel glows before it burns

export function registerKabeiroi(g) {
  if (!ETYPES.dg_akmon) {
    const B = BOSSES.akmon;
    ETYPES.dg_akmon = {
      name: { he: 'אקמון', en: 'Akmon', es: 'Acmón' }, hp: 100, dmg: B.blow, speed: B.speed, range: 6, windup: 1, recover: 1, radius: B.radius, height: B.height, hy: 6.5,
      color: '#3a3438', splash: ['#ff8a30', '#b07a3a', '#3a3438'], make: makeAkmon, animate: animateAkmon, boss: true, heavy: true, noStagger: true, aggro: B.aggro, expMul: 0, mat: 'metal',
      dgBoss: 'akmon',
    };
  }
  if (!ETYPES.dg_forgewarden) {
    const O = BOSSES.forgewarden, base = ETYPES[O.body] || ETYPES.boar;
    ETYPES.dg_forgewarden = { ...base, name: { he: 'שומר הכבשן', en: 'The Forge Warden', es: 'El Guardián de la Forja' }, hp: 100, dmg: O.blow, speed: O.speed, radius: O.radius, height: O.height, boss: true, heavy: true, noStagger: true, aggro: O.aggro, expMul: 0, dgBoss: 'forgewarden', ranged: null, leap: null, feat: null, ambush: false, charge: null };
  }
  g.enemyClass = Object.assign(g.enemyClass || {}, { dg_akmon: PartsBoss, dg_forgewarden: PartsBoss });
}

// ------------------------------------------------------------------ the place
THEMES.forge = (api) => {
  const { d, TH, LY, root, stat, own, cols, lamps, flames, rand, wall, ROCKS, hooks, CW, g } = api;
  const glowMat = (color, op = .85) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }); own.push(m); return m; };
  const flat = (w, l, mat, x, z, y = .03, a = 0) => { const geo = new THREE.PlaneGeometry(w, l); geo.rotateX(-Math.PI / 2); own.push(geo); const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = a; m.userData.fx = true; root.add(m); return m; };
  const flame = (x, y, z, s = 1, color = TH.lava) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.22 * s, 0), glowMat(color, .9)); own.push(m.geometry); m.position.set(x, y, z); m.userData.fx = true; root.add(m); flames.push(m); return m; };
  const brazier = (x, z, s = 1) => {
    tcyl(stat, .12 * s, .16 * s, 1.2 * s, TH.iron, x, .6 * s, z, 6); tcyl(stat, .55 * s, .3 * s, .4 * s, TH.bronze, x, 1.35 * s, z, 8);
    flame(x, 1.75 * s, z, 1.6 * s, '#ffb040'); flame(x, 1.6 * s, z, 2.2 * s, TH.lava);
    lamps.push({ x, y: 2.2 * s, z, color: TH.light, r: 12 * s, i: 2.4 });
  };
  const pipe = (x0, z0, x1, z1, y, r = .22) => { const len = Math.hypot(x1 - x0, z1 - z0), m = tcyl(stat, r, r, len, TH.bronze, (x0 + x1) / 2, y, (z0 + z1) / 2, 7); m.rotation.set(Math.PI / 2, Math.atan2(x1 - x0, z1 - z0), 0, 'YXZ'); };
  const anvil = (x, z, s = 1, a = 0) => { const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = a; stat.add(grp); box(grp, .7 * s, .5 * s, .5 * s, TH.iron, 0, .25 * s, 0); box(grp, .45 * s, .35 * s, .35 * s, TH.iron, 0, .65 * s, 0); box(grp, 1.3 * s, .3 * s, .55 * s, '#4e4850', 0, .95 * s, 0); cone(grp, .2 * s, .5 * s, '#4e4850', .85 * s, .95 * s, 0, 5).rotation.z = -Math.PI / 2; };
  const lavaMat = glowMat(TH.lava, .75), crustMat = new THREE.MeshLambertMaterial({ color: '#2a1612' }); own.push(crustMat);
  const crackMat = glowMat('#ff6a20', .55);
  const X = {
    surface: 'stone', music: 'rl_cave', fogNear: 8, fogFar: 54,
    sky: { sun: '#e09070', sunI: .55, sky: '#a06850', ground: '#3a2018', hemiI: 1.55, fog: TH.fog, night: .7, lamps: true },
  };
  // the rooms: bronze pipes along the tall wall, braziers, anvils, glowing cracks in the floor
  X.room = (R) => {
    pipe(R.x0 + .3, R.z0 - 1, R.x0 + .3, R.z1 + 1, 3.2); pipe(R.x0 + .3, R.z0 - 1, R.x0 + .3, R.z1 + 1, 2.6, .14);
    for (let z = R.z0 - 4; z > R.z1 + 2; z -= 8) { box(stat, .5, 4.4, .5, TH.iron, R.x0 + .4, 2.2, z); box(stat, .4, .9, .4, TH.iron, R.x1 - .4, .45, z); }
    brazier(R.x0 + 1.4, R.cz - R.len * .22); brazier(R.x1 - 1.4, R.cz + R.len * .22);
    for (let i = 0; i < Math.round(R.len / 9); i++) flat(rand(.15, .3), rand(2.5, 5), crackMat, rand(R.x0 + 2, R.x1 - 2), rand(R.z1 + 2, R.z0 - 2), .025, rand(0, 3));
    if (R.kind === 'combat') { anvil(R.x0 + 2.4, R.z1 + 3, 1.2, .3); anvil(R.x1 - 2.6, R.cz, 1.1, 2); for (const sx of [-1, 1]) box(stat, .2, .12, R.len - 2, '#4a4a4e', sx * 1.1, .06, R.cz); }
    if (R.kind === 'reward' || R.kind === 'gate') brazier(R.cx + (R.kind === 'gate' ? 3 : -3.5), R.z1 + 2, .9);
    return true;
  };
  X.dress = () => true;
  // the mouth of the furnace: a basalt arch and its light
  X.mouth = (E) => {
    for (const sx of [-1, 1]) { box(stat, 1.1, 5, 1.1, ROCKS[1], sx * 2.8, 2.5, E.z0 + .4); box(stat, .9, .5, 1.2, TH.bronze, sx * 2.8, 4.9, E.z0 + .4); }
    box(stat, 6.8, .9, 1.2, ROCKS[0], 0, 5.4, E.z0 + .4); box(stat, 2.4, .5, .3, TH.bronze, 0, 5.4, E.z0 + 1.05);
    lamps.push({ x: 0, y: 3.5, z: E.z0 - 1, color: '#ffc080', r: 14, i: 3, flicker: false });
    return true;
  };
  // the gates: an iron portcullis (the crucible's, glowing seams), the furnace door of the bellows hall, iron bars
  X.gate = (G, grp, kind) => {
    if (kind === 'gate') { box(grp, CW, 4.4, .45, TH.iron, 0, 2.2, 0); for (let i = 0; i < 4; i++) box(grp, CW + .05, .14, .5, TH.bronze, 0, .6 + i * 1.1, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(.12, 3.8, .52), glowMat(TH.lava, .8)); own.push(m.geometry); m.position.set(0, 2.1, 0); m.userData.fx = true; grp.add(m); }
    else if (kind === 'mechanic') { box(grp, CW, 4.2, .4, '#2a262a', 0, 2.1, 0); for (let i = 0; i < 6; i++) box(grp, .2, 4.2, .48, TH.bronze, -CW / 2 + .4 + i * (CW - .8) / 5, 2.1, 0); }
    else { for (let i = 0; i < 6; i++) box(grp, .18, 4.4, .18, TH.iron, -CW / 2 + .45 + i * (CW - .9) / 5, 2.2, 0); box(grp, CW, .25, .25, TH.bronze, 0, 3.9, 0); box(grp, CW, .25, .25, TH.bronze, 0, 1.2, 0); }
    return true;
  };
  // the bellows hall: two levers at the far end, two great bellows against the far wall, fire nozzles in the side walls
  let bellows = [], levers = null, mechRoom = null;
  X.mech = (S, props) => {
    mechRoom = S;
    props.winchSpots = [{ x: S.x0 + 2.6, z: S.z1 + 3.4 }, { x: S.x1 - 2.6, z: S.z1 + 3.4 }];
    levers = props.winchSpots.map((w) => {
      const grp = new THREE.Group(); grp.position.set(w.x, 0, w.z); root.add(grp);
      box(grp, 1.4, .5, 1.0, TH.iron, 0, .25, 0); box(grp, .3, 1.0, .3, TH.bronze, 0, .9, 0);
      const arm = new THREE.Group(); arm.position.y = 1.3; grp.add(arm); box(arm, .18, 1.9, .18, '#5a545c', 0, .9, 0); box(arm, .5, .3, .3, TH.bronze, 0, 1.9, 0);
      const rm = glowMat('#ffd060', .7); rm.side = THREE.DoubleSide;
      const ringG = new THREE.RingGeometry(1.25, 1.45, 32); ringG.rotateX(-Math.PI / 2); own.push(ringG);
      const ring = new THREE.Mesh(ringG, rm); ring.position.y = .05; ring.userData.fx = true; grp.add(ring);
      cols.push({ type: 'circle', x: w.x, z: w.z, r: .7 });
      return { ...w, grp, arm, ring, rm };
    });
    for (const sx of [-1, 1]) {
      const b = new THREE.Group(); b.position.set(sx * 4.5, 0, S.z1 + .9); stat.parent.add(b); // (not baked: they pump)
      box(b, 3, .3, 1.6, TH.bronze, 0, .3, 0); const top = new THREE.Group(); top.position.y = .45; b.add(top); box(top, 3, .25, 1.6, TH.bronze, 0, 1.2, 0); box(top, 2.8, 1.1, 1.4, '#5a3a24', 0, .6, 0);
      bellows.push(top);
    }
    // nozzles in the side walls (the jets come out of them)
    for (let z = S.z0 - 4; z > S.z1 + 5; z -= 4) for (const x of [S.x0 - .2, S.x1 + .2]) { box(stat, .8, .8, .8, TH.iron, x, 1, z); box(stat, .4, .4, .4, '#1a1214', x + (x < 0 ? .45 : -.45), 1, z); }
    return true;
  };
  X.mechUpdate = (dt, W, tt, np) => {
    if (!levers) return;
    levers.forEach((L, i) => {
      const left = W.left(i, tt, np), on = !!W.pulled[i] || W.open;
      L.arm.rotation.x += ((on ? 1.1 : -.5) - L.arm.rotation.x) * Math.min(1, dt * 8);
      L.rm.color.set(W.open ? '#7aff9a' : on ? '#ffd060' : '#a08060'); L.rm.opacity = W.open ? .4 : on ? .5 + .4 * left : .35;
      L.ring.scale.setScalar(on && !W.open ? .4 + .6 * left : 1);
    });
    const pump = W.open ? 0 : 1;
    bellows.forEach((b, i) => { b.scale.y = 1 - pump * (.25 + .25 * Math.sin(tt * 3 + i * Math.PI)); });
  };
  // a fire jet across the hall at someone's row, from a wall's nozzle (the host's word; every page draws it and judges its hero)
  X.hazard = (mech, ppl) => {
    const R = mechRoom; if (!R || !ppl.length) return null;
    const p = ppl[Math.floor(Math.random() * ppl.length)], z = Math.max(R.z1 + 5, Math.min(R.z0 - 2, p.z + (Math.random() - .5) * 3)), west = Math.random() < .5;
    return { s: 'l', x: west ? R.x0 : R.x1, z, a: west ? Math.PI / 2 : -Math.PI / 2, len: R.w, lw: 2.6, w: 1.3, mm: 1.2 };
  };
  // the arena: the Great Anvil's floor, a ring of lava round it, four channels across it, braziers on the rim
  let chans = [], A = null, fill = null, ft = 0;
  X.arena = (R) => {
    A = R; R.pillarAt = [];
    const ringG = new THREE.RingGeometry(R.r + .05, R.r + 1.6, 48); ringG.rotateX(-Math.PI / 2); own.push(ringG);
    const ring = new THREE.Mesh(ringG, lavaMat); ring.position.set(R.cx, .02, R.cz); ring.userData.fx = true; root.add(ring);
    for (let i = 0; i < (d.route.find((r) => r.kind === 'arena')?.channels || 4); i++) {
      const a = (i + .5) / 4 * TAU, r0 = R.r * .32, r1 = R.r - .2, mid = (r0 + r1) / 2, w = 2.6;
      const cx = R.cx + Math.sin(a) * mid, cz = R.cz + Math.cos(a) * mid;
      const crust = flat(w + .4, r1 - r0, crustMat, cx, cz, .02, a); crust.userData.fx = false;
      const lm = glowMat(TH.lava, 0), lava = flat(w, r1 - r0 - .2, lm, cx, cz, .04, a);
      chans.push({ a, r0, r1, w, lava, lm, st: 'cool', t: 0 });
    }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .26; brazier(R.cx + Math.sin(a) * (R.r - 1.4), R.cz + Math.cos(a) * (R.r - 1.4), 1.2); cols.push({ type: 'circle', x: R.cx + Math.sin(a) * (R.r - 1.4), z: R.cz + Math.cos(a) * (R.r - 1.4), r: .7 }); }
    // the great anvil it stands up from (behind its spot), and chimneys beyond the far wall
    anvil(R.cx, R.cz - R.r * .55, 2.6, 0); cols.push({ type: 'box', x: R.cx, z: R.cz - R.r * .55, hw: 1.8, hd: .9, rot: 0 });
    for (let i = 0; i < 3; i++) tcyl(stat, 1.1, 1.4, 14, ROCKS[i % 3], R.cx - 10 + i * 10, 7, R.z1 - 3, 8);
    lamps.push({ x: R.cx, y: 8, z: R.cz, color: TH.light, r: R.r * 1.6, i: 1.8, flicker: false });
    return true;
  };
  // in the overheat (data.js akmon phase overheat) the channels fill one by one; a wipe (phase 0) cools them
  X.onPhase = (ph, P) => {
    if (!ph) { fill = null; for (const C of chans) { C.st = 'cool'; C.t = 0; C.lm.opacity = 0; } return; }
    if (P?.overheat && !fill) { fill = { i: 0 }; ft = 1; }
  };
  X.update = (dt, tt) => {
    if (fill && fill.i < chans.length && (ft -= dt) <= 0) { const C = chans[fill.i++]; C.st = 'warn'; C.t = FILL.warn; ft = FILL.every; g.ui?.toast?.(t(DX.lavaRise), 2200); }
    for (const C of chans) {
      if (C.st === 'warn') { C.t -= dt; C.lm.opacity = (.25 + .3 * Math.abs(Math.sin(tt * 8))) * TELE_ALPHA; // (round 43: its warning at 80%)
        if (C.t <= 0) C.st = 'hot'; }
      else if (C.st === 'hot') C.lm.opacity = .7 + .15 * Math.sin(tt * 3 + C.a);
    }
    lavaMat.opacity = .65 + .12 * Math.sin(tt * 2);
  };
  // stands in a hot channel: 1
  X.burns = (x, z) => {
    if (!A) return 0;
    for (const C of chans) {
      if (C.st !== 'hot') continue;
      const dx = x - A.cx, dz = z - A.cz, along = dx * Math.sin(C.a) + dz * Math.cos(C.a), across = Math.abs(dx * Math.cos(C.a) - dz * Math.sin(C.a));
      if (along > C.r0 && along < C.r1 && across < C.w / 2) return 1;
    }
    return 0;
  };
  X.channels = () => chans.map((C) => C.st); // (tests)
  // the hoard: an iron chest full of bronze and gold ingots
  X.cache = (W, props) => {
    const c = { x: W.cx, z: W.cz - 1.5 }; props.cache = c;
    const grp = new THREE.Group(); grp.position.set(c.x, 0, c.z); root.add(grp);
    box(grp, 1.9, .95, 1.15, TH.iron, 0, .47, 0); box(grp, 2.0, .16, 1.25, TH.bronze, 0, .96, 0);
    for (let i = 0; i < 9; i++) box(grp, .42, .14, .2, i % 3 ? '#e8c060' : TH.bronze, -.6 + (i % 3) * .6, 1.1 + Math.floor(i / 3) * .15, -.2 + (i % 2) * .3);
    const lid = new THREE.Group(); lid.position.set(0, 1, -.58); grp.add(lid); box(lid, 2.0, .22, 1.2, '#2a262a', 0, .1, .58); box(lid, 2.05, .1, .2, TH.bronze, 0, .2, .58); props.lid = lid;
    cols.push({ type: 'box', x: c.x, z: c.z, hw: 1, hd: .65, rot: 0 });
    lamps.push({ x: c.x, y: 2, z: c.z, color: '#ffd080', r: 9, i: 2.2, flicker: false });
    anvil(W.x0 + 1.6, W.z1 + 1.6, 1, .5);
    return true;
  };
  X.dispose = () => { chans = []; bellows = []; levers = null; };
  void hooks; void wall;
  return X;
};

// ------------------------------------------------------------------ the lobby by Pylos: a basalt mound, a furnace door, a smoking stack
LOOKS.forge = (grp) => {
  for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.6, r = 4.4; box(grp, 2.4, 2.2 + (i % 3) * .9, 2, i % 2 ? '#2e2420' : '#3e302a', Math.sin(a) * r, 1.1, -6 + Math.cos(a) * r * .5).rotation.y = a; }
  box(grp, 3.4, 3.2, .4, '#1a0e0a', 0, 1.6, -6.4); box(grp, 3.0, 2.6, .2, '#ff6a20', 0, 1.3, -6.25); // (the furnace's glow behind the door)
  for (const sx of [-1, 1]) { box(grp, .5, 3.8, .5, '#3a3438', sx * 1.95, 1.9, -6); box(grp, .7, .4, .7, '#b07a3a', sx * 1.95, 3.9, -6); }
  box(grp, 4.6, .5, .6, '#b07a3a', 0, 3.7, -6); box(grp, 1.4, .8, .3, '#3a3438', 0, 4.3, -6);
  tcyl(grp, .9, 1.2, 7, '#2e2420', -3.2, 3.5, -7.4, 8); tcyl(grp, 1.0, 1.0, .4, '#b07a3a', -3.2, 7, -7.4, 8);
  box(grp, .9, .7, .6, '#3a3438', 2.6, .35, -3.8); box(grp, 1.4, .3, .6, '#4e4850', 2.6, .85, -3.8); // (an anvil by the door)
};
