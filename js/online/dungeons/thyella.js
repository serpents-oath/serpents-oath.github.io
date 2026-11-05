// BETA ONLINE: PARTY DUNGEONS, Thyella's body (dungeon 3's boss, the Stormbound harpy-queen of Aeolus): a winged woman ~8.4 m
// tall standing on a bird's legs with storm-black talons, wings of some 17 m from tip to tip (primaries and secondaries that
// part as she flaps), a crown of lightning crystals, long hair streaming in the wind, a cape of cloud round her hips and a
// fanned tail. She hovers a metre off the ground; she never walks.
// makeThyella() -> rig; animateThyella(rig, dt, anim) poses it from the boss's animation state (bossparts.js / anemoi.js
// StormBoss fill it; a copy on another page gets the same fields from its runner, online/authority.js):
//   anim.act   'idle' | 'bite' (the talon rake) | 'dive' | 'push' (the gale: one great forward beat) | 'cyclone' (a spin) |
//              'spread' (chain lightning: the crown flares) | 'storm' (wings up, lightning) | 'ascend' | 'stuck' (crashed down:
//              exposed) | 'stag' | 'trans' / 'roar' (the phase cry)
//   anim.k / anim.hit   the wind-up 0..1, the strike 0..1;  anim.air 0..1 (a dive's rise);  anim.aloft 0|1 (in the eye: high up)
//   anim.emerge 0..1 (she comes down out of the clouds);  anim.dying 0..1 (she spirals down, wings torn);  anim.ph the phase
// Her sparks, feathers and cloud wisps are the game's soft particles (g.fx: round, no cubes), spawned from the animation (rig.fxg).
import * as THREE from '../../three.module.min.js';
import { box, tcyl, ball, cone, pivot } from '../../models.js';

const SKIN = '#d8c8b8', SKIN2 = '#b8a898', FEA = '#4a5468', FEA2 = '#2e3444', FEA3 = '#7a8aa4', TIP = '#c8d8ec', TAL = '#1a1c24', HAIR = '#e8eef8', GOLD = '#d8b860';
const v3 = new THREE.Vector3();

export function makeThyella() {
  const root = new THREE.Group(), lift = pivot(root, 0, 0, 0), own = [];
  const glow = (color, op = .8) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }); own.push(m); return m; };
  const gm = (parent, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.fx = true; parent.add(m); own.push(geo); return m; };
  const hips = pivot(lift, 0, 3.6, 0);
  ball(hips, 1.0, FEA2, 0, 0, 0, 1).scale.set(1.25, .9, 1.0);
  // the legs: feathered thighs, bare scaled shins bent back, three talons forward and one behind
  const legs = [-1, 1].map((sx) => {
    const hip = pivot(hips, sx * .7, -.2, 0);
    ball(hip, .62, FEA, 0, -.55, 0, 1).scale.set(1, 1.6, 1);
    const knee = pivot(hip, 0, -1.4, .2);
    tcyl(knee, .2, .16, 1.6, '#5a5a48', 0, -.8, -.2, 6).rotation.x = .25;
    const foot = pivot(knee, 0, -1.6, -.35), toes = [];
    for (let i = 0; i < 4; i++) {
      const back = i === 3, a = back ? Math.PI : (i - 1) * .45, t = pivot(foot, 0, 0, 0); t.rotation.y = a;
      tcyl(t, .1, .08, .7, '#5a5a48', 0, 0, .35, 5).rotation.x = Math.PI / 2;
      const claw = pivot(t, 0, 0, .72); cone(claw, .09, .5, TAL, 0, -.1, .15, 5).rotation.x = 2.2; toes.push(claw);
    }
    return { hip, knee, foot, toes };
  });
  // the tail: a fan of long feathers
  const tail = pivot(hips, 0, -.1, -.9), tailF = [];
  for (let i = 0; i < 7; i++) { const f = pivot(tail, 0, 0, 0); f.rotation.set(-.5, (i - 3) * .22, 0); box(f, .38, .06, 2.6, i % 2 ? FEA : FEA3, 0, 0, -1.3); box(f, .3, .065, .5, TIP, 0, 0, -2.5); tailF.push(f); }
  // the cloud cape round her hips (soft grey spheres that drift)
  const cloudMat = glow('#dfe6f0', .38), clouds = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, c = gm(hips, new THREE.IcosahedronGeometry(.7 + (i % 3) * .2, 1), cloudMat, Math.sin(a) * 1.25, -.7 - (i % 2) * .35, Math.cos(a) * 1.05); c.userData.a = a; clouds.push(c); }
  // the torso: a woman's, a mantle of feathers on the shoulders, a golden breastplate
  const torso = pivot(hips, 0, .6, 0);
  ball(torso, .82, SKIN, 0, .55, 0, 1).scale.set(1.0, 1.3, .75);
  box(torso, 1.5, .9, .55, GOLD, 0, 1.15, .28); box(torso, 1.2, .25, .5, '#b89840', 0, .55, .3);
  const chest = pivot(torso, 0, 1.6, 0);
  ball(chest, .95, FEA2, 0, .15, -.15, 1).scale.set(1.5, .7, 1.0); // (the feather mantle)
  for (let i = 0; i < 9; i++) { const a = (i / 8 - .5) * 2.4; const f = pivot(chest, Math.sin(a) * 1.15, .1, Math.cos(a) * .6 - .2); f.rotation.set(.4, a, 0); box(f, .3, .05, .9, i % 2 ? FEA : FEA3, 0, -.2, .3); }
  // the wings: shoulder, arm, forearm, hand; secondaries on the forearm, primaries on the hand; their edges glow with the storm
  const edgeMat = glow('#a8e0ff', 0);
  const wings = [-1, 1].map((sx) => {
    const sh = pivot(chest, sx * 1.1, .25, -.2);
    tcyl(sh, .3, .24, 2.6, FEA2, sx * 1.3, 0, 0, 6).rotation.z = Math.PI / 2;
    const el = pivot(sh, sx * 2.6, 0, 0); ball(el, .3, FEA2, 0, 0, 0, 0);
    tcyl(el, .24, .18, 2.8, FEA2, sx * 1.4, 0, 0, 6).rotation.z = Math.PI / 2;
    const hand = pivot(el, sx * 2.8, 0, 0); ball(hand, .22, FEA2, 0, 0, 0, 0);
    tcyl(hand, .16, .1, 2.0, FEA2, sx * 1.0, 0, 0, 5).rotation.z = Math.PI / 2;
    // a little clawed thumb at the wrist (she rakes with it too)
    cone(hand, .08, .45, TAL, sx * .1, -.2, .2, 4).rotation.x = 2.4;
    const sec = [], pri = [];
    for (let i = 0; i < 7; i++) { const f = pivot(el, sx * (.3 + i * .38), 0, 0); f.rotation.y = sx * (.12 * i); box(f, .4, .06, 2.4 - i * .05, i % 2 ? FEA : FEA3, 0, 0, -1.15); box(f, .32, .065, .5, TIP, 0, 0, -2.2); sec.push(f); }
    for (let i = 0; i < 4; i++) { const f = pivot(sh, sx * (.3 + i * .55), 0, 0); box(f, .5, .07, 1.6, FEA2, 0, -.02, -.75); sec.push(f); } // (the coverts)
    for (let i = 0; i < 7; i++) { const f = pivot(hand, sx * (.2 + i * .3), 0, 0); f.rotation.y = sx * (.35 + i * .14); box(f, .34, .06, 3.2 + i * .2, i % 2 ? FEA2 : FEA, 0, 0, -1.6 - i * .1); box(f, .28, .065, .7, TIP, 0, 0, -3.1 - i * .2); pri.push(f); }
    gm(hand, new THREE.BoxGeometry(2.2, .08, .1), edgeMat, sx * 1.0, .1, .05);
    gm(el, new THREE.BoxGeometry(2.8, .08, .1), edgeMat, sx * 1.4, .1, .05);
    return { sh, el, hand, sec, pri, sx };
  });
  // the head: a woman's face, long white hair streaming back, a crown of lightning crystals
  const neck = pivot(chest, 0, .6, .1); tcyl(neck, .26, .3, .6, SKIN2, 0, .3, 0, 6);
  const head = pivot(neck, 0, .6, 0);
  ball(head, .48, SKIN, 0, .35, .05, 1).scale.set(.9, 1.15, 1);
  const eyeMat = glow('#bfefff', .95); for (const sx of [-1, 1]) gm(head, new THREE.SphereGeometry(.07, 6, 4), eyeMat, sx * .17, .42, .45);
  box(head, .5, .08, .06, '#8a4a5a', 0, .12, .47); // (the mouth)
  const hair = []; for (let i = 0; i < 7; i++) { const h = pivot(head, (i - 3) * .13, .6, -.25); box(h, .14, .1, 1.8, HAIR, 0, 0, -.85); hair.push(h); }
  const crown = pivot(head, 0, .78, 0); tcyl(crown, .5, .46, .2, GOLD, 0, 0, 0, 10);
  const crownMat = glow('#a8e0ff', .85), gems = [];
  for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 1.8; const p = pivot(crown, Math.sin(a) * .48, .1, Math.cos(a) * .48); p.rotation.set(.25 * Math.cos(a), 0, -.3 * Math.sin(a)); gems.push(gm(p, new THREE.OctahedronGeometry(.16 + (i === 2 ? .1 : 0), 0), crownMat, 0, .35 + (i === 2 ? .18 : 0), 0)); gems[i].scale.y = 2.4; }
  // her arms are the wings: a sceptre of wind hangs from her belt
  const sceptre = pivot(torso, .7, .4, .45); tcyl(sceptre, .05, .05, 1.6, GOLD, 0, -.6, 0, 5); gm(sceptre, new THREE.OctahedronGeometry(.18, 0), crownMat, 0, .25, 0);
  return { root, lift, hips, legs, tail, tailF, clouds, cloudMat, torso, chest, wings, edgeMat, neck, head, hair, crown, crownMat, gems, eyeMat, own,
    s: { scale: 1 }, t: 0, lean: 0, up: 0, aloft: 0, spin: 0, flap: 0, puff: 0, torn: null };
}

const ease = (k) => k * k * (3 - 2 * k);
const clamp = (x) => Math.max(0, Math.min(1, x));

export function animateThyella(r, dt, A = {}) {
  r.t += dt; const t = r.t, act = A.act || 'idle', k = clamp(A.k || 0), hit = clamp(A.hit || 0), ph = A.ph || 0;
  const dying = clamp(A.dying || 0), emerge = A.emerge == null ? 1 : clamp(A.emerge), air = clamp(A.air || 0);
  // how high: a hover (1 m, bobbing), a dive's rise (+7 m), the eye (+11 m); she comes down out of the clouds; in death she falls
  r.aloft += ((A.aloft ? 1 : 0) - r.aloft) * Math.min(1, dt * (A.aloft ? 1.2 : 5));
  const stuck = act === 'stuck', hover = stuck ? 0 : 1 + Math.sin(t * 2.1) * .25;
  let up = hover + ease(air) * 7 + ease(r.aloft) * 11 + (1 - ease(emerge)) * 22;
  if (dying > 0) up = Math.max(0, (r.up || up) * (1 - ease(dying)));
  r.up += (up - r.up) * Math.min(1, dt * (act === 'dive' && hit > 0 ? 18 : stuck ? 9 : 4));
  r.lift.position.y = r.up;
  // pose targets: wing spread (sp: 0 folded .. 1 wide), wing raise (wr: -1 down .. 1 up), forward sweep (sw), lean, legs (lg: forward)
  let sp = .85, wr = 0, sw = 0, lean = 0, lg = 0, headX = 0, crown = .5 + .2 * Math.sin(t * 3), shake = 0, spin = 0, flapK = 1;
  if (act === 'bite') { // the talon rake: up, legs forward, then a sweep down
    if (hit > 0) { lg = 1.3 - hit * .6; lean = .3; wr = .4; } else { const e = ease(k); lg = -.3 + 1.6 * e; lean = -.35 * e; wr = .7 * e; }
  } else if (act === 'dive') {
    if (hit > 0) { sp = 1; wr = -.3; lean = .3; lg = .9; } else { const e = ease(k); sp = 1 - .75 * e; wr = .8 * e; lean = .9 * e; lg = -.4 * e; flapK = 1 - e * .8; }
  } else if (act === 'push') { // the gale: wings back, then one great beat forward
    if (hit > 0) { sp = 1; sw = .9 - hit * .3; wr = -.5; lean = .25; } else { const e = ease(k); sp = 1; sw = -.8 * e; wr = .8 * e; lean = -.3 * e; flapK = 1 - e; }
  } else if (act === 'cyclone') { const e = hit > 0 ? 1 : ease(k); spin = 9 * e; sp = .5 + .5 * e; wr = .2; }
  else if (act === 'spread' || act === 'storm') { const e = hit > 0 ? 1 : ease(k); sp = 1; wr = .95 * e; headX = -.45 * e; crown = .6 + .4 * e + (hit > 0 ? .3 * Math.sin(t * 40) : 0); flapK = 1 - .6 * e; }
  else if (act === 'ascend') { const e = hit > 0 ? 1 : ease(k); sp = 1; wr = .6 * Math.sin(t * 12) * e + .3; flapK = 2; headX = -.3 * e; crown = 1; }
  else if (act === 'roar' || act === 'trans') { const e = Math.sin(Math.min(1, k + hit) * Math.PI); sp = 1; wr = .9 * e; headX = -.6 * e; crown = 1; shake = act === 'trans' ? .04 : 0; }
  else if (stuck) { sp = 1.05; wr = -.9; lean = .7; lg = -.6; headX = .5; crown = .25 + .15 * Math.sin(t * 9); flapK = 0; }
  else if (act === 'stag') { shake = .1; lean = -.2; flapK = .4; }
  if (r.aloft > .3 && act === 'idle') { flapK = 1.6; sp = 1; }
  if (dying > 0) { sp = .6 + .4 * Math.sin(t * 8) * (1 - dying); wr = -.4; lean = .5; headX = .6; crown = .3 * (1 - dying); spin = 3 * (1 - dying); flapK = .3; }
  const f = Math.min(1, dt * (hit > 0 ? 14 : 6));
  r.lean += (lean - r.lean) * f;
  r.torso.rotation.x = r.lean * .6 + (shake ? Math.sin(t * 40) * shake : 0);
  r.hips.rotation.x = r.lean * .5;
  r.torso.rotation.z = shake ? Math.sin(t * 31) * shake : 0;
  r.spin = spin > 0 ? r.spin + spin * dt : r.spin * Math.max(0, 1 - dt * 6);
  r.lift.rotation.y = r.spin;
  r.neck.rotation.x += (headX - r.neck.rotation.x) * f; r.head.rotation.y = act === 'idle' ? Math.sin(t * .6) * .3 : 0;
  // the wings: a slow beat while she hovers (faster aloft), its pose on top
  r.flap += dt * (2.4 * flapK + .2);
  const beat = Math.sin(r.flap * 2.6) * .55 * Math.min(1, flapK);
  for (const W of r.wings) {
    const s = W.sx;
    W.sh.rotation.z += ((wr * .9 + beat) * s - W.sh.rotation.z) * f;
    W.sh.rotation.y += (-sw * s * .9 - W.sh.rotation.y) * f;
    W.el.rotation.y += (s * (1 - sp) * 1.6 - W.el.rotation.y) * f; // (folding: the forearm swings back)
    W.el.rotation.z = -beat * s * .35;
    W.hand.rotation.y += (s * (1 - sp) * 1.9 - W.hand.rotation.y) * f;
    W.hand.rotation.z = -beat * s * .45;
    W.pri.forEach((p, i) => { p.rotation.x = Math.sin(r.flap * 2.6 - .6 - i * .15) * .12 * flapK; });
  }
  // legs: hanging under her, forward in a rake, tucked aloft
  for (const L of r.legs) { L.hip.rotation.x += (-lg - (r.aloft * .6) - L.hip.rotation.x) * f; L.knee.rotation.x += ((stuck ? 1.4 : .5 + lg * .3) - L.knee.rotation.x) * f; L.foot.rotation.x = -L.hip.rotation.x - L.knee.rotation.x + (act === 'bite' && hit > 0 ? -.6 : 0); for (const c of L.toes) c.rotation.x = act === 'bite' && hit <= 0 ? -.5 * k : 0; }
  r.tail.rotation.x = -.2 + Math.sin(t * 1.3) * .08 + r.lean * .4; r.tailF.forEach((p, i) => { p.rotation.y = (i - 3) * (.22 + .08 * sp) + Math.sin(t * 2 + i) * .03; });
  r.hair.forEach((h, i) => { h.rotation.x = -.4 + Math.sin(t * 4 + i * .7) * .15 - r.lean * .3; h.rotation.y = Math.sin(t * 3.1 + i) * .12; });
  r.clouds.forEach((c, i) => { const a = c.userData.a + t * .35; c.position.x = Math.sin(a) * 1.25; c.position.z = Math.cos(a) * 1.05; c.scale.setScalar(1 + .15 * Math.sin(t * 1.7 + i)); });
  r.cloudMat.opacity = .38 * (1 - dying) * (stuck ? .5 : 1);
  // the storm in her: the crown, the eyes, her wings' edges from phase 2 (brighter as it grows)
  r.crownMat.opacity = clamp(crown) * (1 - dying * .9);
  r.eyeMat.opacity = .95 * (1 - dying);
  r.edgeMat.opacity = (ph >= 2 ? .35 + .3 * Math.sin(t * 6) : ph >= 1 ? .15 : 0) * (1 - dying) + (act === 'storm' || act === 'spread' ? .4 * k : 0);
  if (ph >= 4) r.edgeMat.color.set(Math.sin(t * 10) > 0 ? '#ffffff' : '#a8e0ff');
  // in death her primaries tear away one by one
  if (dying > .1) { if (!r.torn) r.torn = r.wings.flatMap((W) => W.pri.map((p) => ({ p, vy: 0, at: .1 + Math.random() * .6, y0: p.position.y, x0: p.position.x }))); for (const T of r.torn) if (dying > T.at) { T.vy -= dt * 6; T.p.position.y += T.vy * dt; T.p.rotation.z += dt * 3; } }
  else if (r.torn) { for (const T of r.torn) { T.p.position.y = T.y0; T.p.position.x = T.x0; T.p.rotation.z = 0; } r.torn = null; }
  // soft particles: crown sparks, wind and cloud wisps, a burst of feathers when she crashes
  const G = r.fxg; if (!G?.fx?.spawn || !r.root.visible) return;
  r.puff -= dt;
  if (r.puff <= 0) {
    r.puff = dying > 0 ? .07 : act === 'storm' || act === 'spread' || act === 'ascend' ? .09 : .3;
    r.gems[2].getWorldPosition(v3);
    G.fx.spawn(v3, 2, { colors: ['#e8f4ff', '#a8e0ff', '#ffffff'], speed: 2.2, life: .6, gravity: -1, spread: .3 });
    if (r.aloft > .5 || emerge < 1) { r.hips.getWorldPosition(v3); G.fx.spawn(v3, 3, { colors: ['#e6ecf4', '#c8d0dc'], speed: 1.2, life: 1.4, gravity: -.5, spread: 1.6 }); }
    if (dying > 0 && dying < .9) { r.chest.getWorldPosition(v3); G.fx.spawn(v3, 3, { colors: [FEA, FEA3, TIP], speed: 3, life: 1.6, gravity: 3, spread: 1.4 }); }
  }
  if (stuck && Math.random() < .25) { r.crown.getWorldPosition(v3); G.fx.spawn(v3, 2, { colors: ['#a8e0ff', '#ffffff'], speed: 3, life: .5, gravity: 2, spread: .4 }); }
  if (act === 'push' && hit > 0 && Math.random() < .6) { r.chest.getWorldPosition(v3); G.fx.spawn(v3, 4, { colors: ['#e8f0ff', '#c8d8f0'], speed: 9, life: .5, gravity: 0, spread: 2.5 }); }
}
