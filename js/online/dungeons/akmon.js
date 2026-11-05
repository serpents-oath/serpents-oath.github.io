// BETA ONLINE: PARTY DUNGEONS, Akmon's body (dungeon 2's boss, the Furnace Colossus): a bronze-and-iron automaton half again
// Rootmaw's height (~9.6 m), its torso an anvil with a horn, a furnace glowing behind a barred door in its chest, hammer fists
// on chained wrists, four chimneys on its back that flare before its big blows, a slit-eyed horned helm.
// makeAkmon() -> rig; animateAkmon(rig, dt, anim) poses it from the boss's animation state (bossparts.js / boss.js fill it; a copy
// on another page gets the same fields from its runner, online/authority.js), so every page shows the same move:
//   anim.act   'idle' | 'bite' (the hammer) | 'shockwave' | 'pull' (the chain) | 'vent' | 'pour' | 'roar' (the slag) | 'stuck'
//              (its chest furnace open: exposed) | 'stag' | 'trans' (the phase roar)
//   anim.k / anim.hit   the wind-up 0..1, the strike 0..1;  anim.emerge 0..1 (it climbs out of the forge pit);  anim.dying 0..1
//   anim.ph    the phase: 1 the door ajar, 2 the chains glowing, 3 overheat (the plates glow red, steam everywhere)
// Its sparks and steam are the game's soft particles (g.fx: round, no cubes), spawned from the animation itself (rig.fxg), so
// every page makes its own.
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone, pivot } from '../../models.js';

const IRON = '#3a3438', IRON2 = '#2a262a', IRON3 = '#4e4850', BRZ = '#b07a3a', BRZ2 = '#8a5a2a', BRZ3 = '#d09a54', EMB = '#ff7a2a';
const v3 = new THREE.Vector3();

export function makeAkmon() {
  const root = new THREE.Group(), lift = pivot(root, 0, 0, 0), own = [];
  const glow = (color, op = .8) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }); own.push(m); return m; };
  const gm = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.fx = true; parent.add(m); own.push(geo); return m; };
  const hips = pivot(lift, 0, 3.7, 0);
  box(hips, 2.8, 1.1, 1.9, IRON2, 0, 0, 0); box(hips, 3.0, .35, 2.0, BRZ2, 0, -.5, 0);
  // the legs: columns in bronze greaves, block feet
  const legs = [-1, 1].map((sx) => {
    const hip = pivot(hips, sx * 1.35, -.3, 0);
    tcyl(hip, .72, .62, 1.9, IRON, 0, -.95, 0, 8); box(hip, 1.2, .5, 1.2, BRZ, 0, -.25, 0);
    const knee = pivot(hip, 0, -1.9, 0); ball(knee, .55, BRZ2, 0, 0, .1, 1);
    tcyl(knee, .66, .86, 1.7, IRON, 0, -.85, 0, 8); box(knee, 1.15, 1.2, .3, BRZ, 0, -.7, .55); // (the greave)
    const foot = pivot(knee, 0, -1.75, .2); box(foot, 1.7, .55, 2.3, IRON2, 0, 0, .2); box(foot, 1.8, .2, .5, BRZ2, 0, .3, 1.15);
    return { hip, knee, foot };
  });
  // the torso: a waist, then the anvil
  const torso = pivot(hips, 0, .5, 0);
  box(torso, 2.4, 1.1, 1.7, IRON3, 0, .5, 0);
  const chest = pivot(torso, 0, 1.2, 0);
  box(chest, 4.2, 2.6, 2.6, IRON, 0, 1.3, 0);
  box(chest, 5.6, .55, 3.0, IRON3, 0, 2.85, 0); box(chest, 4.8, .25, 2.8, '#5a545c', 0, 3.2, 0); // (the anvil's face)
  const horn = pivot(chest, 0, 2.9, 1.5); cone(horn, .75, 2.6, IRON3, 0, 0, 1.2, 8).rotation.x = Math.PI / 2;
  box(chest, 1.2, .9, 1.0, IRON2, 0, 2.55, -1.8); // (the heel)
  // the furnace in the chest: a glow behind a barred two-leaf door
  const coreMat = glow('#ff8a30', .9), core = gm(chest, new THREE.BoxGeometry(2.0, 1.5, .2), coreMat, 0, 1.25, 1.22);
  const heartMat = glow('#ffe080', .7), heart = gm(chest, new THREE.IcosahedronGeometry(.55, 1), heartMat, 0, 1.25, 1.05);
  box(chest, 2.5, .25, .3, BRZ3, 0, 2.1, 1.32); box(chest, 2.5, .25, .3, BRZ3, 0, .4, 1.32);
  const doors = [-1, 1].map((sx) => {
    const d = pivot(chest, sx * 1.15, 1.25, 1.36);
    box(d, 1.1, 1.6, .16, BRZ2, -sx * .55, 0, 0);
    for (let i = 0; i < 3; i++) box(d, .12, 1.5, .22, BRZ3, -sx * (.2 + i * .35), 0, .05);
    box(d, 1.1, .14, .22, BRZ3, -sx * .55, .3, .05); d.userData.s = sx;
    return d;
  });
  // bronze plates on the flanks (they fall in its death; the heat shows through them in the overheat)
  const plates = [], heatMat = glow('#ff3a10', 0);
  for (const sx of [-1, 1]) for (let j = 0; j < 3; j++) {
    const p = pivot(chest, sx * 2.15, .55 + j * .8, .3 - j * .3); p.rotation.z = sx * .08;
    box(p, .3, .7, 2.0, j % 2 ? BRZ : BRZ2, sx * .05, 0, 0); box(p, .34, .12, 2.1, BRZ3, sx * .05, .3, 0);
    gm(p, new THREE.BoxGeometry(.06, .6, 1.8), heatMat, sx * .24, 0, 0);
    plates.push(p);
  }
  for (let i = 0; i < 4; i++) box(chest, .5, .5, .1, BRZ3, -1.5 + i, 2.45, 1.32); // (rivets)
  // the chimneys on its back: they glow and smoke before the shockwave and the vent
  const ventMat = glow('#ff6a20', .15), vents = [];
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i, v = pivot(chest, x, 2.0, -1.35); v.rotation.x = -.35 - (i % 2) * .1;
    tcyl(v, .34, .42, 1.8, IRON2, 0, .9, 0, 8); tcyl(v, .44, .44, .2, BRZ2, 0, 1.75, 0, 8);
    gm(v, new THREE.CircleGeometry(.3, 10), ventMat, 0, 1.87, 0).rotation.x = -Math.PI / 2;
    vents.push(v);
  }
  // the arms: pauldron, upper arm, forearm, a hammer for a fist, a chain from the wrist
  const chainMat = glow('#ff9a40', 0);
  const arms = [-1, 1].map((sx) => {
    const sh = pivot(chest, sx * 2.7, 2.2, 0);
    box(sh, 1.7, 1.0, 1.9, BRZ, sx * .35, .35, 0); box(sh, 1.8, .2, 2.0, BRZ3, sx * .35, .85, 0); cone(sh, .25, .7, BRZ3, sx * .8, 1.05, 0, 5);
    tcyl(sh, .55, .5, 2.2, IRON, sx * .3, -1.0, 0, 8);
    const el = pivot(sh, sx * .3, -2.15, 0); ball(el, .5, BRZ2, 0, 0, 0, 1);
    tcyl(el, .58, .7, 2.0, IRON3, 0, -1.0, 0, 8); box(el, .9, .3, .9, BRZ, 0, -.2, 0);
    const fist = pivot(el, 0, -2.2, 0);
    box(fist, 1.25, 1.1, 1.9, IRON2, 0, -.2, 0); box(fist, 1.35, .25, 2.0, BRZ2, 0, .25, 0); box(fist, 1.3, .25, .3, BRZ3, 0, -.6, .9); box(fist, 1.3, .25, .3, BRZ3, 0, -.6, -.9);
    // the chain: links hanging from the wrist
    const chain = pivot(el, sx * .55, -1.6, 0), links = [];
    let par = chain;
    for (let i = 0; i < 6; i++) { const l = pivot(par, 0, i ? -.42 : 0, 0); box(l, i % 2 ? .1 : .32, .44, i % 2 ? .32 : .1, '#2a2628', 0, -.2, 0); if (i % 2 === 0) gm(l, new THREE.BoxGeometry(.06, .3, .34), chainMat, 0, -.2, 0); links.push(l); par = l; }
    return { sh, el, fist, chain, links, sx };
  });
  // the head: a horned helm with a slit of fire for eyes
  const head = pivot(chest, 0, 3.35, .2);
  box(head, 1.4, 1.2, 1.4, IRON3, 0, .6, 0); box(head, 1.5, .25, 1.5, BRZ, 0, 1.25, 0); box(head, 1.0, .5, .2, IRON2, 0, .35, .72);
  const eyeMat = glow('#ffb040', .95); gm(head, new THREE.BoxGeometry(1.0, .14, .06), eyeMat, 0, .72, .72);
  for (const sx of [-1, 1]) { const h = pivot(head, sx * .7, 1.0, 0); h.rotation.z = -sx * .9; cone(h, .22, 1.2, BRZ3, 0, .55, 0, 6); }
  box(head, .25, .5, 1.3, BRZ3, 0, 1.55, 0); // (the crest)
  return { root, lift, hips, legs, torso, chest, horn, doors, core, coreMat, heart, heartMat, plates, heatMat, vents, ventMat, arms, chainMat, head, eyeMat, own,
    s: { scale: 1 }, t: 0, open: 0, lean: 0, heat: 0, puff: 0, cr: new THREE.Color(), fall: null };
}

const ease = (k) => k * k * (3 - 2 * k);
const clamp = (x) => Math.max(0, Math.min(1, x));
const HOT = new THREE.Color('#ff8a30'), RAGE = new THREE.Color('#ff2a10'), COLD = new THREE.Color('#1a1214');
export function animateAkmon(r, dt, A = {}) {
  r.t += dt; const t = r.t, act = A.act || 'idle', k = clamp(A.k || 0), hit = clamp(A.hit || 0), ph = A.ph || 0;
  const dying = clamp(A.dying || 0), emerge = A.emerge == null ? 1 : clamp(A.emerge);
  // out of the forge pit; in death, down on its knees and over
  r.lift.position.y = -(1 - ease(emerge)) * 11 - (dying > .3 ? ease((dying - .3) / .7) * 2.2 : 0);
  // pose targets
  let sx = [0, 0], sz = [0, 0], ex = [0, 0], lean = 0, knee = 0, open = ph >= 1 ? .12 : 0, ventK = ph >= 3 ? .45 : .1, headX = 0, shake = 0;
  const breath = Math.sin(t * 1.6) * .03;
  if (act === 'bite') { // the hammer: both up, then down
    if (hit > 0) { sx = [.7 - hit * .2, .7 - hit * .2]; ex = [-.2, -.2]; lean = .35; knee = .3; }
    else { const e = ease(k); sx = [-2.7 * e, -2.7 * e]; ex = [-.6 * e, -.6 * e]; lean = -.2 * e; }
  } else if (act === 'shockwave') {
    if (hit > 0) { sx = [.9, .9]; sz = [.3, -.3]; lean = .45; knee = .7; ventK = 1; }
    else { const e = ease(k); sx = [-1.5 * e, -1.5 * e]; sz = [-.7 * e, .7 * e]; ventK = .2 + .8 * e; knee = .2 * e; }
  } else if (act === 'pull') {
    if (hit > 0) { sx = [-1.4 + hit * 1.8, -.2]; ex = [-.3, 0]; lean = -.2 * hit; }
    else { const e = ease(k); sx = [.9 * e, -.2]; sz = [-.4 * e, 0]; ex = [-.9 * e, 0]; }
  } else if (act === 'vent') { const e = hit > 0 ? 1 : ease(k); lean = .4 * e; ventK = .3 + .7 * e; sx = [.5 * e, .5 * e]; headX = .3 * e; }
  else if (act === 'pour') { const e = hit > 0 ? 1 : ease(k); lean = .35 * e; open = Math.max(open, .3 + .4 * e); sx = [-.6 * e, -.6 * e]; sz = [-.9 * e, .9 * e]; }
  else if (act === 'roar' || act === 'trans') { const e = Math.sin(Math.min(1, k + hit) * Math.PI); sx = [-2.2 * e, -2.2 * e]; sz = [-.8 * e, .8 * e]; headX = -.5 * e; ventK = 1; shake = act === 'trans' ? .05 : 0; }
  else if (act === 'stuck') { open = 1; knee = 1.1; lean = .2; sx = [.25, .25]; sz = [-.25, .25]; headX = .4; ventK = .6; }
  else if (act === 'stag') { shake = .12; lean = -.15; }
  if (dying > 0) { open = 1; knee = 1.3; lean = .15 + ease(clamp((dying - .45) / .55)) * 1.2; sx = [.6, .6]; sz = [-.3, .3]; headX = .6; ventK = 0; }
  const f = Math.min(1, dt * (hit > 0 ? 16 : 6));
  r.lean += (lean - r.lean) * f;
  r.torso.rotation.x = r.lean + breath + (shake ? Math.sin(t * 40) * shake : 0);
  r.torso.rotation.z = shake ? Math.sin(t * 33) * shake : 0;
  r.head.rotation.x += (headX - r.head.rotation.x) * f; r.head.rotation.y = act === 'idle' ? Math.sin(t * .5) * .2 : 0;
  // its walk: a heavy stride
  const stride = A.moving ? Math.sin(t * 3.2) : 0;
  r.legs.forEach((L, i) => {
    const s = i ? -1 : 1;
    L.hip.rotation.x += ((stride * .45 * s) - knee * .55 - L.hip.rotation.x) * f;
    L.knee.rotation.x += ((Math.max(0, -stride * s) * .6) + knee - L.knee.rotation.x) * f;
    L.foot.rotation.x = -L.hip.rotation.x - L.knee.rotation.x;
  });
  r.hips.position.y = 3.7 - knee * .9 + Math.abs(stride) * .12;
  r.arms.forEach((M, i) => {
    M.sh.rotation.x += (sx[i] + (A.moving ? -stride * .25 * (i ? -1 : 1) : Math.sin(t * 1.3 + i) * .04) - M.sh.rotation.x) * f;
    M.sh.rotation.z += (sz[i] - M.sh.rotation.z) * f;
    M.el.rotation.x += (ex[i] - .15 - M.el.rotation.x) * f;
    M.links.forEach((l, j) => { l.rotation.x = Math.sin(t * 2 + j * .7 + i) * .12 - M.sh.rotation.x * (j ? .08 : .6); l.rotation.z = Math.sin(t * 1.7 + j) * .08; });
  });
  // the furnace door: ajar from phase 2, wide in a pour and when it is bare
  r.open += (open - r.open) * Math.min(1, dt * 5);
  for (const d of r.doors) d.rotation.y = d.userData.s * r.open * 1.75;
  // the heat: hotter as it is hurt, red in the overheat; in death, it cools to black
  const over = ph >= 3 ? 1 : 0;
  r.heat += ((over ? .55 + .25 * Math.sin(t * 7) : 0) * (1 - dying) - r.heat) * Math.min(1, dt * 3);
  r.heatMat.opacity = r.heat;
  r.cr.copy(HOT).lerp(RAGE, over * (.5 + .5 * Math.sin(t * 5))).lerp(COLD, dying);
  r.coreMat.color.copy(r.cr); r.coreMat.opacity = (.55 + .25 * Math.sin(t * 9) + .35 * r.open) * (1 - dying * .8);
  r.heartMat.opacity = (.3 + .6 * r.open) * (1 - dying); r.heart.scale.setScalar(.8 + .5 * r.open + .1 * Math.sin(t * 11));
  r.eyeMat.color.copy(r.cr); r.eyeMat.opacity = .95 * (1 - dying);
  const vk = Math.max(ventK, act === 'bite' && hit > 0 ? .8 : 0);
  r.ventMat.opacity = (.15 + .8 * vk) * (1 - dying); r.ventMat.color.copy(r.cr);
  r.chainMat.opacity = (ph >= 2 ? .5 + .3 * Math.sin(t * 4) : 0) * (1 - dying);
  // in death the plates fall away
  if (dying > .15) { if (!r.fall) r.fall = r.plates.map((p, i) => ({ p, vy: 0, rx: (i % 2 ? 1 : -1) * (.6 + Math.random()), y0: p.position.y })); for (const F of r.fall) { F.vy -= dt * 9; F.p.position.y = Math.max(F.y0 - 5, F.p.position.y + F.vy * dt); F.p.rotation.x += F.rx * dt; } }
  else if (r.fall) { for (const F of r.fall) { F.p.position.y = F.y0; F.p.rotation.x = 0; } r.fall = null; }
  // sparks and steam (the game's soft particles, rig.fxg: set by the boss on every page)
  const G = r.fxg; if (!G?.fx?.spawn || !r.root.visible || emerge < .2) return;
  r.puff -= dt;
  if (r.puff <= 0 && (vk > .5 || over || dying > 0 && dying < .8)) {
    r.puff = dying > 0 ? .08 : over ? .12 : .18;
    const v = r.vents[(Math.random() * 4) | 0]; v.getWorldPosition(v3); v3.y += 1.6;
    G.fx.spawn(v3, dying > 0 ? 4 : 3, { colors: dying > 0 ? ['#6a6064', '#3a3438', '#9a9094'] : ['#ffb040', '#ff6a20', '#5a4a48'], speed: 2.5, life: 1.1, gravity: -3, spread: .4 });
  }
  if (act === 'pour' && hit > 0 && Math.random() < .5) { r.core.getWorldPosition(v3); G.fx.spawn(v3, 3, { colors: ['#ff5a10', '#ffd060'], speed: 4, life: .6, gravity: 9, spread: .5 }); }
  if (act === 'stuck' && Math.random() < .3) { r.heart.getWorldPosition(v3); G.fx.spawn(v3, 2, { colors: ['#ffe080', '#ff8a30'], speed: 2, life: .7, gravity: -1, spread: .5 }); }
}
