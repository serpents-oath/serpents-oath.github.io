// BETA ONLINE: PARTY DUNGEONS, the five dungeons' new dressing (recovered from the v1.121126 bundle): the new bosses' enemy
// types, the grove and maze room themes, each lobby's props and NPC, and the EXT table ext.js exports.
import * as THREE from '../../three.module.min.js';
import { ETYPES } from '../../entities.js';
import { box, tcyl, cone, ball } from '../../models.js';
import { bake as bakeProps } from '../../props.js';
import { makeTemplePriest, makeBlacksmith } from '../../cast.js';
import { BOSSES } from './data.js';
import { THEMES } from './realm.js';
import { DungeonBoss } from './boss.js';
import { PartsBoss } from './bossparts.js';
import { DeepBoss } from './deepboss.js';
import { makeAkmon, animateAkmon } from './akmon.js';
import { makeOuranos, animateOuranos } from './ouranos.js';
import { animateMelanthos } from './melanthos.js';

export function registerPqBosses(t) {
  let e = (o, s, n, r_) => {
    if (ETYPES[o]) return;
    let i_ = BOSSES[s], l = ETYPES[i_.body] || ETYPES[i_.fallback] || ETYPES.skeleton;
    ETYPES[o] = { ...l, name: n, hp: 100, dmg: i_.blow, speed: i_.speed, radius: i_.radius, height: i_.height, hy: i_.height * 0.55, boss: true, heavy: true, noStagger: true, aggro: i_.aggro, expMul: 0, dgBoss: s, ranged: null, leap: null, feat: null, ambush: false, elite: true }, t.enemyClass = Object.assign(t.enemyClass || {}, { [o]: r_ });
  }, a = (o, s, n, r_, i_, l, c, h, f) => {
    if (ETYPES[o]) return;
    let d_ = BOSSES[s];
    ETYPES[o] = { name: n, hp: 100, dmg: d_.blow, speed: d_.speed, range: 6, windup: 1, recover: 1, radius: d_.radius, height: d_.height, hy: d_.height * 0.6, color: c, splash: h, make: r_, animate: i_, boss: true, heavy: true, noStagger: true, aggro: d_.aggro, expMul: 0, mat: f, dgBoss: s }, t.enemyClass = Object.assign(t.enemyClass || {}, { [o]: l });
  };
  e("dg_melanthos", "melanthos", L("מלנתוס", "Melanthos"), DungeonBoss), a("dg_brontes", "brontes", L("ברונטס", "Brontes"), makeAkmon, animateAkmon, PartsBoss, "#3a3438", ["#ff8a30", "#b07a3a", "#3a3438"], "metal"), e("dg_thalasson", "thalasson", L("תלסון", "Thalasson"), DeepBoss), e("dg_asterion", "asterion", L("ההד של אסטריון", "Asterion's Echo"), DungeonBoss), a("dg_ananke", "ananke", L("היד של אננקה", "Ananke's Hand"), makeOuranos, animateOuranos, DeepBoss, "#2a2440", ["#fff2c0", "#ffd060", "#4a3a8a"], "stone");
  ETYPES.dg_melanthos && ETYPES.dg_melanthos.animate !== animateMelanthos && (ETYPES.dg_melanthos.animate = animateMelanthos); // (pq172: his own run, wind-ups, recoveries, turns, phase changes and death: melanthos.js)
  for (let o of ["dg_melanthos", "dg_thalasson", "dg_asterion"]) {
    let s = ETYPES[o];
    s && !s._pqTint && (s._pqTint = true);
  }
}

function groveLobby(t) {
  let e = [];
  tcyl(t, 0.6, 1, 5.5, "#6a5236", -3.6, 2.75, -7.2, 7);
  for (let a = 0; a < 7; a++) ball(t, a % 3 ? 1.5 : 1.9, ["#4e8a34", "#5e9a3a", "#3e7a2e"][a % 3], -3.6 + Math.sin(a) * 1.8, 6.2 + a % 2 * 1.1, -7.2 + Math.cos(a) * 1.4, 1); // (pq159: a round crown, not boxes)
  for (let a of [-1, 1]) {
    box(t, 0.9, 3.8, 0.9, "#d8d0b8", a * 1.9, 1.9, -6);
    for (let o = 0; o < 5; o++) tcyl(t, 0.07, 0.07, 1.1, "#4a8a34", a * 1.9 + 0.5, 0.5 + o * 0.7, -5.6, 4).rotation.z = 0.7 * a;
  }
  box(t, 4.8, 0.8, 1, "#d8d0b8", 0, 4.2, -6), box(t, 2.9, 3.4, 0.2, "#0e1a0a", 0, 1.7, -6.2);
  for (let a = 0; a < 5; a++) tcyl(t, 0.07, 0.07, 0.7 + a * 0.18, "#e8d070", -0.4 + a * 0.2, 5.2 + a * 0.06, -6, 4);
  fxMesh(t, e, new THREE.OctahedronGeometry(0.35, 0), glowMat(e, "#d8ffa0"), 0, 5.9, -6, { flick: 1 });
  for (let a = 0; a < 18; a++) {
    let o = a * 2.3, s = 2.5 + a % 5;
    box(t, 0.2, 0.14, 0.2, ["#f0e070", "#ff9ac0", "#ffffff"][a % 3], Math.sin(o) * s, 0.1, -2 + Math.cos(o) * s * 0.5);
  }
  return e;
}

function forgeLobby(t) {
  let e = [];
  for (let o = 0; o < 7; o++) {
    let s = (o / 6 - 0.5) * 2.4, n = 4.4;
    box(t, 2.2, 2.4 + o % 3 * 0.9, 2, o % 2 ? "#2e2420" : "#3e302a", Math.sin(s) * n, 1.2, -6 + Math.cos(s) * n * 0.5).rotation.y = s;
  }
  for (let o of [-1, 1]) box(t, 0.6, 4.2, 0.6, "#3a3438", o * 2, 2.1, -6), box(t, 0.8, 0.4, 0.8, "#b07a3a", o * 2, 4.3, -6);
  box(t, 4.8, 0.5, 0.7, "#3a3438", 0, 4.5, -6), box(t, 3.4, 3.6, 0.2, "#1a0e0a", 0, 1.8, -6.3), fxMesh(t, e, new THREE.PlaneGeometry(3, 2.8), glowMat(e, "#ff6a20", 0.7), 0, 1.5, -6.15, { flick: 1 });
  let a = new THREE.Group();
  a.position.set(0, 5.6, -5.9), a.userData.spin = 0.5, t.add(a), tcyl(a, 0.9, 0.9, 0.25, "#b07a3a", 0, 0, 0, 12).rotation.x = Math.PI / 2;
  for (let o = 0; o < 8; o++) {
    let s = o / 8 * TAU;
    box(a, 0.3, 0.3, 0.25, "#d89a4a", Math.sin(s) * 1.05, Math.cos(s) * 1.05, 0);
  }
  fxMesh(a, e, new THREE.CircleGeometry(0.35, 8), glowMat(e, "#ffb040"), 0, 0, 0.14);
  for (let o of [-1, 1]) {
    let s = new THREE.PlaneGeometry(0.6, 6);
    s.rotateX(-Math.PI / 2), fxMesh(t, e, s, glowMat(e, "#ff5a10", 0.8), o * 3.2, 0.05, -3, { flick: 1 });
  }
  for (let o = 0; o < 4; o++) fxMesh(t, e, new THREE.BoxGeometry(1.2 - o * 0.15, 0.9, 1.2 - o * 0.15), glowMat(e, "#6a6260", 0.28 - o * 0.05), -3.4, 5 + o * 1.1, -7.2, { bob: 0.3 + o * 0.1 });
  return tcyl(t, 0.8, 1.1, 5, "#2e2420", -3.4, 2.5, -7.2, 8), box(t, 0.9, 0.7, 0.6, "#3a3438", 2.8, 0.35, -3.6), box(t, 1.4, 0.3, 0.6, "#4e4850", 2.8, 0.85, -3.6), e;
}

function courtLobby(t, e, a) {
  for (let n = 0; n < 8; n++) fxMesh(t, e, new THREE.OctahedronGeometry(0.12, 0), glowMat(e, n % 2 ? "#7af0ff" : "#4ab0ff"), Math.sin(n * 1.7) * 3, 0.4 + n % 3 * 0.5, -5 + Math.cos(n * 1.7) * 1.4, { flick: 1, bob: 0.15 });
  let o = new THREE.CircleGeometry(1.3, 20); // (pqlook165: a round pool of light, not a square tile)
  o.rotateX(-Math.PI / 2);
  let s = fxMesh(t, e, o, glowMat(e, "#2a7a8a", 0.6), 0, 0.07, -2.6);
  s.rotation.z = Math.PI / 4;
  for (let n of [-0.5, 0, 0.5]) box(t, 0.12, 0.05, n ? 0.9 : 1.3, "#e8d8a0", n, 0.09, -2.6 - (n ? 0.2 : 0));
  for (let n = 0; n < 3; n++) fxMesh(t, e, new THREE.SphereGeometry(0.5 + n * 0.2, 6, 4), glowMat(e, "#d8f8ff", 0.2), -1.6 + n * 1.6, 0.6, -6.8, { bob: 0.25, pulse: 1 });
}

function labyrinthLobby(t) {
  let e = [];
  for (let o of [-1, 1]) {
    let s = box(t, 2.6, 5, 2.4, "#3a2e2c", o * 3, 2.5, -6.2);
    s.rotation.y = o * 0.25;
    for (let n = 0; n < 4; n++) cone(t, 0.25, 0.9, "#e8d8b8", o * 1.8, 4.2 - n * 0.9, -5.4, 4).rotation.z = o * Math.PI / 2;
  }
  box(t, 7, 1.2, 2.4, "#2e2424", 0, 5.6, -6.2);
  for (let o = 0; o < 6; o++) cone(t, 0.25, 0.8, "#e8d8b8", -2.2 + o * 0.9, 4.8, -5.2, 4).rotation.x = Math.PI;
  box(t, 3.2, 4, 0.2, "#080404", 0, 2, -6.6);
  for (let o = 0; o < 6; o++) box(t, 0.14, 4, 0.14, "#3a3a40", -1.3 + o * 0.52, 2, -6.3);
  for (let o of [-1, 1]) tcyl(t, 0.1, 0.12, 2.6, "#2a2224", o * 5, 1.3, -4.4, 5), fxMesh(t, e, new THREE.OctahedronGeometry(0.25, 0), glowMat(e, "#ff5a3a"), o * 5, 2.8, -4.4, { flick: 1 });
  for (let o of [-1, 1]) {
    let s = fxMesh(t, e, new THREE.PlaneGeometry(1.4, 2.4), glowMat(e, "#a8c8e8", 0.4), o * 4.6, 1.5, -6.6);
    s.rotation.y = -o * 0.4;
  }
  let a = new THREE.Group();
  a.position.set(0, 6.6, -5.2), a.userData.spin = 0.2, t.add(a);
  for (let o = 0; o < 4; o++) {
    let s = o / 4 * TAU;
    box(a, 0.5, 1.4, 0.2, "#8a3a2a", Math.sin(s) * 0.9, Math.cos(s) * 0.9, 0).rotation.z = -s;
  }
  return e;
}

function loomLobby(t, e, a) {
  for (let n = 0; n < 3; n++) {
    let r_ = new THREE.TorusGeometry(2 + n * 0.8, 0.06, 4, 32), i_ = fxMesh(t, e, r_, glowMat(e, "#ffd060", 0.8), 0, 3.4 + n * 0.3, -6.4, { spin: 0.3 + n * 0.2 });
    i_.rotation.x = 0.4 + n * 0.5;
  }
  let o = new THREE.Group();
  o.position.set(0, 9, -9), o.userData.spin = 0.15, t.add(o);
  for (let n = 0; n < 9; n++) {
    let r_ = n / 9 * TAU;
    fxMesh(o, e, new THREE.OctahedronGeometry(0.18, 0), glowMat(e, "#fff2c0"), Math.sin(r_) * 3, Math.cos(r_) * 1.4, Math.cos(r_) * 3, { flick: 1 });
  }
  let s = new THREE.Group();
  s.position.set(4, 12, -16), s.userData.bob = 0.4, s.userData.y0 = 12, t.add(s), box(s, 4, 0.3, 0.3, "#c8a060", 0, 3, 0), box(s, 0.3, 3.4, 0.3, "#c8a060", -1.9, 1.4, 0), box(s, 0.3, 3.4, 0.3, "#c8a060", 1.9, 1.4, 0);
  for (let n = 0; n < 9; n++) box(s, 0.04, 2.8, 0.04, "#ffd060", -1.6 + n * 0.4, 1.5, 0);
  for (let n = 0; n < 3; n++) {
    let r_ = new THREE.Group();
    r_.position.set(0, 0.5 + n * 0.3, -6), r_.userData.spin = (n % 2 ? -1 : 1) * (0.1 + n * 0.05), t.add(r_);
    for (let i_ = 0; i_ < 10; i_++) {
      let l = i_ / 10 * TAU;
      box(r_, 0.9, 0.3, 0.5, "#5a4a7a", Math.sin(l) * (5 + n), 0, Math.cos(l) * (2 + n * 0.4));
    }
  }
}

function lobbyTick(t, e) {
  let a = performance.now() / 1e3;
  t.props?.grp?.traverse?.((s) => {
    let n = s.userData;
    n.spin && (s.rotation.y += e * (n.spin === 1 ? 0.8 : n.spin)), n.spin === 1 && n.y0 == null && (s.position.y = 6 + Math.sin(a * 1.3) * 0.3), n.bob && (s.position.y = (n.y0 ?? s.position.y) + Math.sin(a * 1.4 + s.position.x) * n.bob), n.flick && s.material && (s.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(a * 3.1 + s.position.x * 2))), n.pulse && s.scale.setScalar(0.8 + 0.3 * Math.abs(Math.sin(a * 1.7 + s.position.x)));
  });
  let o = t.rig?.root;
  o && t.d.id === "rootbound" && o.traverse((s) => {
    s.userData.leaf != null && (s.rotation.y = Math.sin(a * 2 + s.userData.leaf) * 0.4);
  });
}

export function makeExt(t) {
  return { rootbound: { lobby: (e) => groveLobby(e), npc: groveNpc, lobbyTick: lobbyTick }, kabeiroi: { lobby: (e) => forgeLobby(e), npc: forgeNpc, lobbyTick: lobbyTick }, anemoi: { ...t.HELIKE, lobby: (e, a) => {
    let o = t.HELIKE.lobby(e, a) || [];
    return courtLobby(e, o, a.d.theme), o;
  }, npc: courtNpc, lobbyTick: lobbyTick }, helike: { lobby: (e) => labyrinthLobby(e), npc: labyrinthNpc, lobbyTick: lobbyTick }, starfall: { ...t.STARFALL, lobby: (e, a) => {
    let o = t.STARFALL.lobby(e, a) || [];
    return loomLobby(e, o, a.d.theme), o;
  }, npc: loomNpc, lobbyTick: lobbyTick } };
}

const TAU = Math.PI * 2;

const L = (t, e) => ({ he: t, en: e, es: e });

THEMES.grove = (t) => {
  let { TH: e, root: a, stat: o, own: s, cols: n, lamps: r_, flames: i_, rand: l, CW: c, R0: h } = t, h0 = h, f = (v, M = 0.85) => {
    let E = new THREE.MeshBasicMaterial({ color: v, transparent: true, opacity: M, depthWrite: false });
    return s.push(E), E;
  }, d_ = [e.leaf, e.leaf2, "#4a8a34"], u = ["#f0e070", "#ff9ac0", "#d0a0ff", "#ffffff", "#ff8050"], p = (v, M, E = 1, T = true) => {
    tcyl(o, 0.22 * E, 0.38 * E, 3.4 * E, e.bark, v, 1.7 * E, M, 6), ball(o, 1.35 * E, d_[v * 7 + M & 1 ? 0 : 1], v, 3.9 * E, M, 1), ball(o, 0.95 * E, d_[2], v + 0.7 * E, 4.5 * E, M - 0.3 * E, 1), ball(o, 0.85 * E, d_[v * 7 + M & 1 ? 1 : 0], v - 0.7 * E, 4.2 * E, M + 0.4 * E, 1), ball(o, 0.7 * E, d_[2], v + 0.1 * E, 5.2 * E, M + 0.1 * E, 1), T && n.push({ type: "circle", x: v, z: M, r: 0.45 * E }); // (pq159: round leaf clusters, not boxes)
  }, m = (v, M, E, T, z_) => {
    for (let _ = 0; _ < z_; _++) {
      let S = l(v, M), L_ = l(T, E);
      box(o, 0.08, 0.3, 0.08, "#4a7a2a", S, 0.15, L_), ball(o, 0.12, u[_ % u.length], S, 0.34, L_, 0), ball(o, 0.07, "#fff6c0", S, 0.4, L_, 0); // (pqlook165: round blooms, not square ones)
    }
  }, g = (v, M, E = 1) => {
    tcyl(o, 0.08 * E, 0.1 * E, 0.4 * E, "#e8e0c8", v, 0.2 * E, M, 5), cone(o, 0.3 * E, 0.22 * E, "#c83a2a", v, 0.5 * E, M, 6);
  }, y_ = (v, M, E = 2.4) => {
    tcyl(o, 0.34, 0.5, E, e.stone, v, E / 2, M, 6).rotation.y = l(-0.3, 0.3), ball(o, 0.42, e.moss, v, E, M, 0).scale.y = 0.4, n.push({ type: "circle", x: v, z: M, r: 0.55 }); // (pqlook165: a rough standing stone, not a block)
  }, b = (v, M) => {
    let E = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), f("#f0ffa0", 0.9));
    s.push(E.geometry), E.position.set(v, l(0.8, 2.2), M), E.userData.fx = true, a.add(E), i_.push(E);
  }, w = (v, M, E, T, z_ = 0) => {
    let _ = new THREE.PlaneGeometry(E, T);
    _.rotateX(-Math.PI / 2), s.push(_);
    let S = new THREE.Mesh(_, f(e.water, 0.55));
    return S.position.set(v, 0.05, M), S.rotation.y = z_, S.userData.fx = true, a.add(S), S;
  }, x_ = [], k = { surface: "grass", music: "rl_isle", fogNear: 14, fogFar: 70, sky: { sun: "#fff2c8", sunI: 1.2, sky: "#a8d8f0", ground: "#4e6a34", hemiI: 1.35, fog: "#c8e0c0", night: 0, lamps: false } };
  return k.wall = (v, M, E, T, z_) => { // (pq159: the grove's walls: low banks of mossy rock under the forest edge, not tall pale blocks)
    let _ = Math.hypot(E - v, T - M), S = Math.max(1, Math.round(_ / 2.2)), L_ = Math.atan2(E - v, T - M), R = ["#5e6a48", "#6a7450", "#525c3c"];
    for (let D = 0; D < S; D++) {
      let H = (D + 0.5) / S, X = v + (E - v) * H, Y = M + (T - M) * H, h = z_ ? l(2.2, 3.4) : l(0.7, 1.1);
      box(o, l(1.8, 2.4), h, _ / S + 0.6, R[D % 3], X, h / 2 - 0.1, Y).rotation.y = L_ + l(-0.1, 0.1), box(o, l(1.7, 2.3), 0.3, _ / S + 0.5, D % 2 ? e.moss : e.leaf2, X, h + 0.05, Y).rotation.y = L_ + l(-0.1, 0.1);
      z_ && h0() < 0.45 && ball(o, l(0.6, 0.9), e.leaf, X + l(-0.4, 0.4), h + 0.4, Y + l(-0.4, 0.4), 0);
    }
    return true;
  }, k.room = (v) => {
    for (let M = v.z0 - 2.5; M > v.z1 + 2; M -= 6.5) p(v.x0 + 0.9, M, l(0.9, 1.2)), p(v.x1 - 0.9, M - 3, l(0.9, 1.2));
    m(v.x0 + 1.5, v.x1 - 1.5, v.z0 - 1, v.z1 + 1, Math.round(v.len * 1.1));
    for (let M = 0; M < 4; M++) b(l(v.x0 + 2, v.x1 - 2), l(v.z1 + 2, v.z0 - 2));
    if (g(v.x0 + 2.2, v.z1 + 2.5, 1.2), g(v.x1 - 2, v.z0 - 3, 1), v.id === "gr_arch") for (let M of [-1, 1]) y_(M * 4, v.cz - 2, 2.8);
    if (v.id === "gr_glade") {
      tcyl(o, 0.5, 0.5, 4.5, e.stone, v.x0 + 4, 0.5, v.cz + 6, 8).rotation.z = Math.PI / 2, tcyl(o, 0.5, 0.5, 3, e.stone, v.x1 - 4, 0.5, v.cz - 2, 8).rotation.set(0, 0.6, Math.PI / 2), p(v.x1 - 4, v.z1 + 4, 1.4), y_(-6, v.cz + 2, 2), y_(5, v.cz + 8, 1.6);
      for (let M = 0; M < 3; M++) tcyl(o, 0.3, 0.25, 0.4, "#a07a3a", v.x0 + 2 + M * 0.7, 0.2, v.z0 - 2.5, 6);
    }
    if (v.id === "gr_stones") for (let M = 0; M < 2; M++) for (let E = 0; E < 9; E++) {
      let T = -1.2 + E * 0.3, z_ = v.w * 0.42 + M * 1.2;
      box(o, 2.2, 0.45 + M * 0.45, 1, e.stone, Math.sin(T) * z_, (0.45 + M * 0.45) / 2, v.z1 + 1.2 + (1 - Math.cos(T)) * 2 - M * 0.2).rotation.y = T;
    }
    if (v.id === "gr_stream") {
      // (pqlook165: the pale flat sheets of the spring and the stream gave way to pqart3.js's flowing water and fall)
      for (let T = 0; T < 5; T++) box(o, 1.2, 0.25, 3.4, e.bark, -2.4 + T * 1.2, 0.14, v.cz - 1);
      for (let T = 0; T < 4; T++) { let r1 = l(0.6, 1.2), r2 = l(0.4, 0.8), r3 = l(0.6, 1.2), z_ = ball(o, (r1 + r3) / 4, T % 2 ? e.stone : "#8a8a72", v.x0 + 1 + T * 0.8, 0.2, v.cz - 2.6 + T % 2 * 3.2, 0); z_.scale.y *= r2 / (r1 + r3) * 2.2; } // (the same draws of the rand as the blocks were) // (pqlook165: worn boulders, not square blocks)
    }
    if (v.id === "gr_ring") for (let M = 0; M < 12; M++) {
      let E = M / 12 * TAU;
      g(v.cx + Math.sin(E) * 3.6, v.cz + Math.cos(E) * 3.6, 1.1);
    }
    if (v.id === "gr_shrine") for (let M of [-1, 1]) for (let E = 0; E < 3; E++) tcyl(o, 0.05, 0.05, 1.2 + E * 0.3, "#c8a860", v.cx + M * 4 + E * 0.2, 0.6 + E * 0.15, v.z1 + 2, 4);
    return true;
  }, k.arena = (v) => {
    v.pillarAt = [];
    for (let T = 0; T < 4; T++) {
      let z_ = (T + 0.5) / 4 * TAU, _ = v.cx + Math.sin(z_) * v.r * 0.58, S = v.cz + Math.cos(z_) * v.r * 0.58;
      box(o, 2, 5.5, 1.6, "#8a8670", _, 2.75, S).rotation.y = z_, box(o, 2.2, 0.8, 1.8, "#6a6656", _, 0.4, S).rotation.y = z_, box(o, 1.6, 0.9, 1.3, "#9a967e", _, 5.9, S).rotation.y = z_ + 0.2, box(o, 2.1, 0.4, 1.7, e.moss, _, 6.4, S).rotation.y = z_, box(o, 2.06, 2.2, 0.4, e.moss, _, 1.1, S).rotation.y = z_ + 0.05, n.push({ type: "circle", x: _, z: S, r: 1.3 }), v.pillarAt.push({ x: _, z: S, r: 1.4 });
    }
    let M = v.cx, E = v.z1 - 5;
    // (pq163: the tree stands over the way to the shrine: its trunk and crown in a group of their own, baked apart, that
    // pqart.js puts aside while she is north of the arena, so it never hides the shrine and its hoard)
    const ht = new THREE.Group(); ht.userData.dynamic = true; o.add(ht); v.heartCrown = ht; const o0 = o; o = ht;
    tcyl(o, 2.2, 3.4, 12, e.bark, M, 6, E, 8);
    for (let T = 0; T < 11; T++) { // (pq159: the heart tree's crown as round leaf masses, not boxes)
      let z_ = T / 11 * TAU, rr = T % 2 ? 4.6 : 2.8;
      ball(o, T % 3 ? 2.6 : 3.2, d_[T % 3], M + Math.sin(z_) * rr, 12.5 + T % 3 * 1.1, E - 1.5 + Math.cos(z_) * rr * .7, 1);
    }
    for (let T = 0; T < 5; T++) { let z_ = T / 5 * TAU + .4; tcyl(o, 0.35, 0.6, 5, e.bark, M + Math.sin(z_) * 2.2, 10, E + Math.cos(z_) * 1.6, 5).rotation.set(Math.cos(z_) * 0.7, 0, -Math.sin(z_) * 0.7); }
    for (let T = 0; T < 6; T++) {
      let z_ = T / 6 * TAU;
      tcyl(o, 0.4, 0.6, 6, e.bark, M + Math.sin(z_) * 3, 1, E + Math.cos(z_) * 3, 5).rotation.set(Math.cos(z_) * 0.8, 0, -Math.sin(z_) * 0.8);
    }
    o = o0; bakeProps(ht);
    m(v.cx - v.r * 0.7, v.cx + v.r * 0.7, v.cz + v.r * 0.7, v.cz - v.r * 0.7, 50);
    for (let T = 0; T < 8; T++) {
      let z_ = T / 8 * TAU + 0.2;
      p(v.cx + Math.sin(z_) * (v.r + 2.5), v.cz + Math.cos(z_) * (v.r + 2.5), 1.3, false);
    }
    for (let T = 0; T < 6; T++) b(v.cx + l(-v.r * 0.6, v.r * 0.6), v.cz + l(-v.r * 0.6, v.r * 0.6));
    return r_.push({ x: v.cx, y: 8, z: v.cz, color: "#fff2c0", r: v.r * 1.6, i: 1.4, flicker: false }), true;
  }, k.mouth = (v) => {
    for (let M of [-1, 1]) {
      box(o, 0.8, 4.4, 0.8, e.stone, M * 2.6, 2.2, v.z0 + 0.4);
      for (let E = 0; E < 4; E++) tcyl(o, 0.06, 0.06, 1.2, e.leaf, M * 2.6 + 0.45, 0.6 + E * 1, v.z0 + 0.4, 4).rotation.z = 0.6;
    }
    return box(o, 6.2, 0.7, 0.9, e.stone, 0, 4.6, v.z0 + 0.4), r_.push({ x: 0, y: 3.5, z: v.z0 - 1, color: "#fff6d8", r: 14, i: 2.6, flicker: false }), true;
  }, k.gate = (v, M, E) => {
    if (E === "gate") return false;
    for (let T = 0; T < 7; T++) {
      let z_ = tcyl(M, 0.14, 0.2, 4.4, T % 2 ? e.bark : e.root, -c / 2 + 0.4 + T * (c - 0.8) / 6, 2.2, 0, 5);
      z_.rotation.z = T % 2 ? 0.12 : -0.12;
    }
    for (let T = 0; T < 3; T++) box(M, c, 0.16, 0.2, e.leaf, 0, 1 + T * 1.3, 0.05);
    return true;
  }, k.update = (v, M) => {
    for (let E of x_) E.material.opacity = 0.5 + 0.1 * Math.sin(M * 3 + E.position.x);
  }, k;
};

const MAZE_WALLS = [[-13, 9, -3, 9], [3, 9, 9, 9], [-9, 20, 9, 20], [-6, 20, -6, 28], [6, 22, 6, 30]];

THEMES.maze = (t) => {
  let { d: e, TH: a, root: o, stat: s, own: n, cols: r_, lamps: i_, flames: l, rand: c, LY: h, CW: f } = t, d_ = (w, x_ = 0.9) => {
    let k = new THREE.MeshBasicMaterial({ color: w, transparent: true, opacity: x_, depthWrite: false });
    return n.push(k), k;
  }, u = [], p = (w, x_, k = 2.4) => {
    tcyl(s, 0.07, 0.09, k, "#2a2224", w, k / 2, x_, 5);
    let v = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), d_("#ff6a3a"));
    n.push(v.geometry), v.position.set(w, k + 0.15, x_), v.userData.fx = true, o.add(v), l.push(v), i_.push({ x: w, y: k + 0.3, z: x_, color: a.light, r: 10, i: 2.2 });
  }, m = (w, x_, k) => {
    let v = new THREE.PlaneGeometry(1.6, 2.4);
    n.push(v);
    let M = new THREE.Mesh(v, d_(a.mirror, 0.45));
    M.position.set(w, 1.6, x_), M.rotation.y = k, M.userData.fx = true, o.add(M), box(s, 1.8, 0.14, 0.14, "#c8a050", w, 2.85, x_).rotation.y = k;
  }, g = (w, x_, k, v = 1) => {
    let M = new THREE.Group();
    M.position.set(w, 0, x_), M.rotation.y = k, s.add(M), box(M, 0.9 * v, 0.9 * v, 1 * v, "#4a3a36", 0, 2.6 * v, 0), cone(M, 0.14 * v, 0.8 * v, "#e8d8b8", -0.55 * v, 3.2 * v, 0, 5).rotation.z = 0.9, cone(M, 0.14 * v, 0.8 * v, "#e8d8b8", 0.55 * v, 3.2 * v, 0, 5).rotation.z = -0.9;
  }, y_ = (w, x_, k) => {
    let v = new THREE.CircleGeometry(0.42, 14); // (pqlook165: a round glow, not a square tile: Roy saw squares)
    v.rotateX(-Math.PI / 2), n.push(v);
    let M = new THREE.Mesh(v, d_(k, 0.6));
    M.position.set(w, 0.04, x_), M.rotation.y = Math.PI / 4, M.userData.fx = true, o.add(M);
  }, b = { surface: "stone", music: "rl_temple", fogNear: 6, fogFar: 44, sky: { sun: "#ff9070", sunI: 0.45, sky: "#5a2a24", ground: "#2a1414", hemiI: 1.4, fog: a.fog, night: 0.7, lamps: true }, dyn: null };
  return b.room = (w) => {
    for (let x_ = w.z0 - 3; x_ > w.z1 + 2; x_ -= 7) p(w.x0 + 0.6, x_), p(w.x1 - 0.6, x_ - 3.5);
    for (let x_ = w.z0 - 5; x_ > w.z1 + 3; x_ -= 9) box(s, 0.3, 3.6, 2.2, "#5a3a30", w.x0 + 0.2, 1.8, x_), box(s, 0.34, 3, 1.8, "#a85a3a", w.x0 + 0.22, 1.8, x_);
    if (w.maze) {
      for (let [x_, k, v, M] of MAZE_WALLS) {
        let E = Math.min(x_, v) - 0.5, T = Math.max(x_, v) + 0.5, z_ = w.z0 - Math.min(k, M) + 0.5, _ = w.z0 - Math.max(k, M) - 0.5;
        u.push({ x0: E, x1: T, z0: z_, z1: _ });
        let S = T - E, L_ = z_ - _, R = Math.max(1, Math.round(Math.max(S, L_) / 2.4));
        for (let I = 0; I < R; I++) {
          let F = (I + 0.5) / R, D = E + S * (S > L_ ? F : 0.5), H = z_ - L_ * (S > L_ ? 0.5 : F);
          box(s, S > L_ ? S / R + 0.05 : S, 3.4, S > L_ ? L_ : L_ / R + 0.05, I % 2 ? "#4a3a36" : "#54423c", D, 1.7, H), box(s, S > L_ ? S / R : S + 0.1, 0.2, S > L_ ? L_ + 0.1 : L_ / R, "#8a3a2a", D, 2.6, H);
        }
      }
      for (let [x_, k, v] of [[-11, 12, "#ffb070"], [-11, 17, "#ffb070"], [-9, 23, "#ffb070"], [11, 12, "#a8c8ff"], [11, 17, "#a8c8ff"], [10, 23, "#a8c8ff"], [-11, 26, "#ffe08a"], [-7, 31, "#ffe08a"], [0, 31, "#ffe08a"]]) y_(x_, w.z0 - k, v);
      m(w.x1 - 0.3, w.z0 - 6, -Math.PI / 2), m(-6.6, w.z0 - 24, Math.PI / 2);
    }
    return w.kind === "quest" && !w.maze && (g(w.x1 - 0.6, w.cz, -Math.PI / 2), m(w.x1 - 0.3, w.cz + 6, -Math.PI / 2)), w.kind === "entry" && (g(w.x0 + 0.6, w.cz, Math.PI / 2, 1.2), g(w.x1 - 0.6, w.cz, -Math.PI / 2, 1.2)), true;
  }, b.arena = (w) => {
    w.pillarAt = [];
    for (let v = 0; v < 8; v++) {
      let M = v / 8 * TAU, E = w.cx + Math.sin(M) * (w.r - 0.6), T = w.cz + Math.cos(M) * (w.r - 0.6);
      p(E, T, 3), v % 2 && g(w.cx + Math.sin(M) * (w.r + 0.6), w.cz + Math.cos(M) * (w.r + 0.6), M + Math.PI, 1.4);
    }
    for (let v = 0; v < 3; v++) {
      let M = v / 3 * TAU + 0.6, E = new THREE.CircleGeometry(1.6, 16);
      E.rotateX(-Math.PI / 2), n.push(E);
      let T = new THREE.Mesh(E, d_("#060304", 0.9));
      T.position.set(w.cx + Math.sin(M) * w.r * 0.82, 0.03, w.cz + Math.cos(M) * w.r * 0.82), o.add(T);
    }
    let x_ = new THREE.RingGeometry(w.r * 0.3, w.r * 0.32, 48);
    x_.rotateX(-Math.PI / 2), n.push(x_);
    let k = new THREE.Mesh(x_, d_("#8a3a2a", 0.5));
    return k.position.set(w.cx, 0.03, w.cz), o.add(k), i_.push({ x: w.cx, y: 8, z: w.cz, color: "#ff8a5a", r: w.r * 1.6, i: 1.5, flicker: false }), true;
  }, b.blocked = (w, x_) => u.some((k) => w > k.x0 - 0.3 && w < k.x1 + 0.3 && x_ < k.z0 + 0.3 && x_ > k.z1 - 0.3) || !!b.dyn?.(w, x_), b;
};

const glowMat = (t, e, a = 0.85) => {
  let o = new THREE.MeshBasicMaterial({ color: e, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide });
  return t.push(o), o;
};

const fxMesh = (t, e, a, o, s, n, r_, i_ = {}) => {
  e.push(a);
  let l = new THREE.Mesh(a, o);
  return l.position.set(s, n, r_), Object.assign(l.userData, { fx: true, y0: n }, i_), t.add(l), l;
};

const dressNpc = (t, e) => {
  let a = new THREE.Group();
  return t.root.add(a), e(a), t;
};

const groveNpc = () => dressNpc(makeTemplePriest(3, "#6aa040"), (t) => {
  tcyl(t, 0.03, 0.03, 0.5, "#e8d070", 0.38, 1.15, 0.2, 4).rotation.x = 1.2;
  for (let e = 0; e < 6; e++) box(t, 0.14, 0.06, 0.1, e % 2 ? "#7ac050" : "#5aa03a", Math.sin(e) * 0.22, 1.85 + e % 2 * 0.06, Math.cos(e) * 0.22).userData.leaf = e;
});

const forgeNpc = () => dressNpc(makeBlacksmith(), (t) => {
  box(t, 0.3, 0.26, 0.1, "#b07a3a", 0, 1.62, 0.18), box(t, 0.22, 0.22, 0.28, "#8a6a3a", 0.38, 1, 0.1), box(t, 0.5, 0.3, 0.06, "#2a2420", 0, 1.25, 0.22);
});

const courtNpc = () => dressNpc(makeTemplePriest(2, "#2ab0c0"), (t) => {
  tcyl(t, 0.04, 0.05, 2, "#ff8a7a", 0.45, 1, 0.1, 5);
  for (let e = 0; e < 3; e++) tcyl(t, 0.03, 0.03, 0.35, "#ff9a8a", 0.45 + (e - 1) * 0.12, 2 + e * 0.05, 0.1, 4).rotation.z = (e - 1) * 0.7;
});

const labyrinthNpc = () => dressNpc(makeTemplePriest(5, "#6a1a1a"), (t) => {
  box(t, 0.3, 0.34, 0.08, "#f0e8d8", 0, 1.62, 0.2), box(t, 0.06, 0.06, 0.02, "#1a1010", -0.07, 1.66, 0.25), box(t, 0.06, 0.06, 0.02, "#1a1010", 0.07, 1.66, 0.25), box(t, 0.7, 1.2, 0.08, "#3a1414", 0, 1, -0.22);
});

const loomNpc = () => dressNpc(makeTemplePriest(7, "#d8b040"), (t) => {
  for (let e of [-1, 1]) tcyl(t, 0.03, 0.03, 0.5, "#e8d8a8", e * 0.42, 1.1, 0.15, 4), tcyl(t, 0.09, 0.09, 0.14, "#ffd060", e * 0.42, 1.1, 0.15, 6);
  for (let e = 0; e < 3; e++) ball(t, 0.05, "#fff2c0", Math.sin(e * 2) * 0.3, 2.05 + e * 0.05, Math.cos(e * 2) * 0.3, 0, { basic: true });
});
