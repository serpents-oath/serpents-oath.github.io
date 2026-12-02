// Chapter 18: The War That Wants a Witness (Roy 25.11, campaign package CH18). Hera's road comes down onto a red plain
// under a fortress, where Ares has staged a battle around a wagon camp of ordinary people: he wants the rescue of
// Prometheus to become his war on Zeus. Val and Roye get the people out instead, and refuse his banner.
// Stage: the ridge road, the wagon camp and the siege tower's anchor, the unarmed road and its postern door, the field
// under the fortress (arena: three lanes between rows of planted shields).
// Boss: ARES (yields). Phase 1 spear fan + lunge (a lunge into a shield row stuns him); phase 2 the war banner (sown men
// rise, he is hard to hurt while it stands: walk to it and it is cut down) and the battle line (left half, then right
// half; a shield row between you and him covers you); phase 3 the cover shifts and the blood oath (banner, then a long lunge).
// Beats: c18_road c18_anchor c18_escort c18_offer c18_boss c18_end. Optional: c18_q1 (The Unarmed Road), c18_q2 (The
// Banner We Refuse). Flags set: cf_mountain_route, cf_civilians_evacuated. Read (all optional): c8_q1 (Oren's brother).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, cone, makeRain, animateRig } from '../models.js';
import { angTo } from '../entities.js';
import { makeAres, makeShepherd, makeVillager, makeElder, makeGuard, makeFarmer } from '../cast.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

Object.assign(NAMES, {
  c18_ares: { n: { he: 'ארס', en: 'Ares' }, c: '#e0483a' },
  c18_oren: { n: { he: 'אורן', en: 'Oren' }, c: '#c8b48a' },
  c18_kleio: { n: { he: 'קליאו', en: 'Kleio' }, c: '#d8a8c0' },
  c18_vet: { n: { he: 'הלוחם הזקן', en: 'The old soldier' }, c: '#b8a890' },
});

// ---------------------------------------------------------------- the field under the fortress: shield rows and the banner
const AR = { c: { x: 0, z: -40 }, r: 16, walls: [], spots: [[-10.5, -40], [10.5, -40], [0, -51.5]], bn: { up: false, x: 0, z: 0, t: 0, grp: null }, g: null, told: 0 };
const WALLS = [{ a: [-6.5, -37.2], b: [-6.5, -42.8], up: true }, { a: [6.5, -37.2], b: [6.5, -42.8], up: true }, { a: [-2.8, -33.2], b: [2.8, -33.2], up: false }, { a: [-2.8, -48], b: [2.8, -48], up: false }];
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k); };
const wallAt = (x, z, r) => { for (let i = 0; i < AR.walls.length; i++) { const W = AR.walls[i]; if (W.up && segD(x, z, W.a, W.b) < r) return W; } return null; };
const wallBlock = (x, z) => !!wallAt(x, z, .5);
// does a standing shield row lie between two points (the battle line breaks on it)
const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-6) return false; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; return t > 0 && t < 1 && u > -.08 && u < 1.08; };
const covered = (b, v) => { for (let i = 0; i < AR.walls.length; i++) { const W = AR.walls[i]; if (W.up && cross(b.pos.x, b.pos.z, v.pos.x, v.pos.z, W.a[0], W.a[1], W.b[0], W.b[1])) return true; } return false; };
function setWall(W, up) { W.up = up; W.want = up ? 0 : -1.9; }
function resetArena() { for (let i = 0; i < AR.walls.length; i++) { const W = AR.walls[i]; setWall(W, WALLS[i].up); W.grp.position.y = W.want; } dropBanner(false); }
function shiftCover(b) {
  const g = b.g, p = g.player;
  for (let i = 0; i < AR.walls.length; i++) setWall(AR.walls[i], !WALLS[i].up);
  const W = wallAt(p.pos.x, p.pos.z, 1.1); // a row never rises through her: she is set down beside it
  if (W) { const horiz = W.a[1] === W.b[1]; if (horiz) p.pos.z += p.pos.z >= W.a[1] ? 1.3 : -1.3; else p.pos.x += p.pos.x >= W.a[0] ? 1.3 : -1.3; p.snapGround?.(); }
  g.shake?.(.4);
}
function plantBanner(b) {
  const p = b.g.player.pos, B = AR.bn; let best = 0, bd = -1;
  for (let i = 0; i < AR.spots.length; i++) { const d = Math.hypot(AR.spots[i][0] - p.x, AR.spots[i][1] - p.z); if (d > bd) { bd = d; best = i; } } // the far one: a walk, never under her feet
  B.x = AR.spots[best][0]; B.z = AR.spots[best][1]; B.up = true; B.t = 22; B.grp.position.set(B.x, 0, B.z); B.grp.visible = true;
  b.g.fx.spawn(V3(B.x, 1.4, B.z), 16, { colors: ['#c82a22', '#ffb070', '#3a1a16'], speed: 4, life: .6 });
  b.say(L('הדגל!', 'The banner!'), 'miss');
}
function dropBanner(cut, g) {
  const B = AR.bn; if (!B.grp) return; const was = B.up; B.up = false; B.grp.visible = false;
  if (cut && was && g) { g.fx.spawn(V3(B.x, 1.6, B.z), 22, { colors: ['#c82a22', '#7a1a16', '#d8c8a0'], speed: 5, life: .7, gravity: 8 }); g.S?.sfx('break'); }
}

const godAnim = (r, dt, an) => animateRig(r, dt, an); // (a boss with an animate of its own is drawn merged: cboss.js finish -> rigbatch)
function setup() {
  registerCBoss('c18_ares', {
    name: L('ארס', 'Ares'), title: L('המלחמה שרוצה עדים', 'The war that wants a witness'),
    make: makeAres, animate: godAnim, hp: 1150, dmg: 25, speed: 4.3, radius: .8, height: 2.3, scale: 1.45, keep: 3.1, color: '#a8241e', splash: ['#ffffff', '#ffb070', '#a8241e'],
    leash: { x: AR.c.x, z: AR.c.z, r: 13 }, yield: true, gap: 1,
    phases: [
      { hp: 1, attacks: ['barrage', 'lunge'] },
      { hp: .7, attacks: ['barrage', 'lunge', 'banner', 'lineL'] },
      { hp: .35, attacks: ['barrage', 'lunge', 'banner', 'lineL', 'oath'], speed: 1.1, onEnter: shiftCover },
    ],
    attacks: {
      // Spear Barrage: three lanes in a fan; the gaps between them are safe
      barrage: { wind: 1.4, rec: 2, max: 15, mul: .95, sfxWind: 'spear_recall', fx: ['#ffffff', '#ffb070', '#a8241e'],
        shapes: (b) => { const a = angTo(b.pos, b.g.player.pos); return [{ t: 'lane', len: 13, w: 2, a }, { t: 'lane', len: 13, w: 2, a: a - .62 }, { t: 'lane', len: 13, w: 2, a: a + .62 }]; } },
      // Shield Breaker: a long lunge; into a shield row he breaks on it and is stunned
      lunge: { wind: 1.6, rec: 1.3, min: 2.5, max: 40, weight: 1.6, shapes: [{ t: 'lane', len: 18, w: 2.6, track: .6 }], mul: 1.3, dash: true, dashSpeed: 28, sfxWind: 'charge_start', sfxHit: 'charge_slam' },
      // War Banner: he plants it across the field; two sown men rise (never more than two), and blows on him bite less while it stands
      banner: { wind: 2, rec: 1.4, cd: 17, noHit: true, shake: 0, sfxWind: 'rise_cry', sfxHit: 'rise_summon', shapes: () => [], can: () => !AR.bn.up,
        begin: plantBanner, adds: { type: 'skeleton', n: 2, max: 2, r: 5, under: 3 } },
      // Battle Line: the half of the field on his left, then the half on his right. A shield row between you and him holds it off
      lineL: { wind: 2.2, rec: .1, cd: 11, noHit: true, shake: 0, sfxWind: 'thunder_call', shapes: (b) => [{ t: 'sector', r: 15, half: 1.42, a: b.facing + Math.PI / 2 }],
        strike: lineStrike, end: (b) => { if (!b.yielded && !b.dead) b.begin('lineR'); } },
      lineR: { wind: 1.5, rec: 2, noHit: true, shake: 0, sfxWind: 'thunder_call', shapes: (b) => [{ t: 'sector', r: 15, half: 1.42, a: b.facing - Math.PI / 2 }], strike: lineStrike },
      // Blood Oath: the banner goes up, then a long lunge. Cut the banner first, then step off the line
      oath: { wind: 2.6, rec: 1.6, cd: 15, min: 3, max: 40, shapes: [{ t: 'lane', len: 19, w: 2.8, track: .5 }], mul: 1.4, dash: true, dashSpeed: 30, sfxWind: 'rise_cry', sfxHit: 'charge_slam',
        begin: (b) => { if (!AR.bn.up) plantBanner(b); }, strike: (b) => { if (AR.bn.up) b.summon({ type: 'skeleton', n: 2, max: 2, r: 5, under: 3 }); } },
    },
    onDamage: () => (AR.bn.up ? .45 : 1),
    onUpdate(b, dt) {
      const B = AR.bn; if (!B.up) return;
      const p = b.g.player.pos; B.t -= dt;
      if (Math.hypot(p.x - B.x, p.z - B.z) < 2.3) { dropBanner(true, b.g); b.g.onAresBanner?.(); } else if (B.t <= 0) dropBanner(false);
    },
    dashStop: (b, x, z) => wallAt(x, z, .6 + b.radius * .5),
    onDashEnd(b, A, hit) { if (hit && hit !== 'wall') { b.stun(2.4); b.g.fx.spawn(V3(b.pos.x, 1.4, b.pos.z), 18, { colors: ['#d8a454', '#ffffff', '#7a4a1e'], speed: 5, life: .6, gravity: 9 }); b.g.onAresStun?.(); } else b.vuln = 1; },
    onYield: () => dropBanner(false),
  });
}
function lineStrike(b, A) {
  const Q = A.shapes[0], g = b.g; if (!Q) return;
  b.hurtAll((v) => b.inShape(Q, v) && !covered(b, v), g.flags.c_easy ? .75 : 1.15, { heavy: true });
  g.fx.spawn(V3(b.pos.x + Math.sin(Q.a) * 6, 1, b.pos.z + Math.cos(Q.a) * 6), 20, { colors: ['#ffb070', '#a8241e', '#3a1a16'], speed: 7, life: .5, gravity: 6, spread: 3 });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 62, face: Math.PI }, oren0: { x: 1.8, z: 55 }, camp: { x: 0, z: 37 }, shelter: { x: -6.5, z: 39.5 }, ref1: { x: -5, z: 37.6 }, ref2: { x: -7.8, z: 37.2 }, ref3: { x: -6.2, z: 41.4 },
  tower: { x: 8.2, z: 29.5 }, anchor: { x: 5.2, z: 33.6 }, campFoe: { x: 4, z: 32 },
  roadIn: { x: -2.6, z: 14 }, road: { x: -4, z: 3 }, road2: { x: -6, z: -3 }, door: { x: -14.2, z: 1 }, doorIn: { x: -12.2, z: 1.2 },
  nook: { x: 19.5, z: 9 }, kleio: { x: 21, z: 10.2 }, kleio2: { x: 22, z: 8.2 }, nookFoe: { x: 15, z: 8 },
  mound: { x: 5.2, z: -15.5 }, vet: { x: 6.6, z: -14.2 }, mouth: { x: -.6, z: -19.5 }, wait: { x: 1.6, z: -17.5 },
  bossIn: { x: 0, z: -27.5 }, boss: { x: 0, z: -45 },
};
const roadX = (z) => (z > 26 ? 0 : z > 13 ? (z - 26) * .23 : -3); // the middle of the wagon road
function stage() {
  return {
    name: L('המישור שמתחת למבצר', 'The Plain below the Fortress'), points: PT, music: 'dread', surface: 'dirt', seed: 18,
    shapes: [{ c: [0, 62], r: 6 }, { a: [0, 58], b: [0, 46], w: 3.4 }, { c: [0, 36], r: 12 }, { a: [0, 26], b: [-3, 13], w: 3.4 }, { c: [-4, 2], r: 11.5 },
      { a: [5, 4], b: [16, 8], w: 3 }, { c: [20, 9], r: 5.5 }, { a: [-2.5, -8], b: [0, -22], w: 3.4 }, { c: [5, -15], r: 4.2 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-4.4, -23.6], b: [4.4, -23.6], color: '#4a2a22' } },
    sky: { sun: '#ffcc9c', sunI: 1.05, sky: '#c4a696', ground: '#4a3c36', hemiI: 1.9, fog: '#b48a6c', night: 0, fogNear: 20, fogFar: 88 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .4 ? '#4a3d39' : h < .75 ? '#54443e' : '#3f3430';
      if (z < -23) { const r = Math.hypot(x - AR.c.x, z - AR.c.z); if (r > AR.r - 1.2) return '#6a4a3c'; return Math.abs(Math.abs(x) - 6.5) < .5 ? '#6e4a3c' : (Math.sin(x * .5) + Math.sin(z * .43) > 1.2) ? '#8e4a3a' : h < .5 ? '#a07c68' : '#967360'; } // the field: trampled red earth, two worn lines
      if (Math.hypot(x, z - 36) < 12) return h < .3 ? '#8a7258' : h < .65 ? '#927a5e' : '#84694e'; // the camp: straw and dust
      const lo = Math.sin(x * .37 + z * .11) + Math.sin(z * .29 - x * .07); // scorched patches and paler dust, in broad drifts
      if (lo > 1.25) return h < .5 ? '#8a4636' : '#7e3e30';
      if (lo < -1.3) return h < .5 ? '#b49a7e' : '#aa9074';
      if (z > -8 && z < 58 && Math.abs(Math.abs(x - roadX(z)) - .9) < .3) return '#5c4438'; // the wagons' ruts down the middle of the road
      if (Math.hypot(x + 4, z - 2) < 11.5) return h < .5 ? '#8e705c' : '#866852';
      return h < .5 ? '#866a56' : '#7c624e';
    },
    build(K) {
      const { P } = K, CH = '#3a302c', WOOD = '#5a4030', RED = '#a8241e';
      // the ridge road: a milestone, a dead tree, the drum heard from here
      K.prop(P.makeStele(3), -3.4, 60.5, .5); K.tree(4.2, 64.5, 1, '#5a4a3a', '#3a2c24'); K.rock(-4.4, 64.8, .8, '#6a4a40');
      // the wagon camp: tents, carts, a cooking fire with no fire in it, bundles
      K.prop(P.makeTent(1), -7.4, 41.6, .8); K.prop(P.makeTent(2), -9.4, 35.4, 1.5); K.prop(P.makeTent(3), -3.4, 43.8, .2);
      K.prop(P.makeCart(1), -1.8, 39.8, .9); K.prop(P.makeCart(2), -8.6, 30.6, 2.3);
      for (const [x, z, s] of [[-4.4, 35.2, .4], [-5.2, 35.6, .3], [-10.6, 38.8, .4], [-1.2, 42.6, .35]]) K.crate(x, z, s);
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; K.rock(-5.4 + Math.sin(a) * .7, 39.2 + Math.cos(a) * .7, .16, '#5a4a40'); }
      K.tcyl(K.stat, .34, .28, .3, '#2a2420', -5.4, .5, 39.2, 8); // the pot: cold
      // the siege tower and its chain: a tall frame on rollers, a chain down to the anchor ring
      { const tx = PT.tower.x, tz = PT.tower.z;
        for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) K.tcyl(K.stat, .16, .2, 7.4, WOOD, tx + dx, 3.7, tz + dz, 6).castShadow = true;
        for (const y of [.5, 2.7, 5, 7.2]) K.box(K.stat, 3.2, .22, 3.2, y > 7 ? CH : WOOD, tx, y, tz);
        K.box(K.stat, 3, 2.2, .14, CH, tx, 6.1, tz + 1.5); K.box(K.stat, .14, 2.2, 3, CH, tx - 1.5, 6.1, tz);
        for (const dz of [-1.3, 1.3]) { const r = K.tcyl(K.stat, .42, .42, 3.4, '#4a3428', tx, .42, tz + dz, 8); r.rotation.z = Math.PI / 2; }
        K.boxCol(tx, tz, 1.7, 1.7);
        const ch = K.box(K.stat, .1, .1, 5.2, '#8a7a6a', (tx + PT.anchor.x) / 2 + .4, 1.1, (tz + PT.anchor.z) / 2 + .2); ch.rotation.y = Math.atan2(PT.anchor.x - tx, PT.anchor.z - tz); ch.rotation.x = .3;
        K.tcyl(K.stat, .5, .62, .4, '#5a5048', PT.anchor.x, .2, PT.anchor.z + .9, 8); K.tcyl(K.stat, .1, .1, .9, '#b8823a', PT.anchor.x, .75, PT.anchor.z + .9, 6); K.circ(PT.anchor.x, PT.anchor.z + .9, .6); }
      K.brazier(3.6, 44.4, '#ff9a50'); K.brazier(-10.8, 32.6, '#ff9a50');
      // what a staged battle leaves: dropped shields, broken spears, stones
      for (const [x, z] of [[2.2, 50], [-1.6, 47.4], [6.5, 38.5], [2.4, 21], [-1.2, 17.4], [-9.5, 2.4], [-.5, -4.6], [2.8, 8.6], [-3.4, -13], [.8, -18.4], [-11, -1.6], [9.5, 6.8], [13, 8.4]]) {
        const k = K.R(); if (k < .4) { const d = K.tcyl(K.stat, .44, .44, .06, k < .2 ? '#9a6a2e' : '#7a5226', x, .05, z, 9); d.rotation.x = (K.R() - .5) * .3; } else if (k < .75) { const sp = K.tcyl(K.stat, .035, .035, 2 + K.R(), '#5a4434', x, .05, z, 4); sp.rotation.z = Math.PI / 2; sp.rotation.y = K.R() * 3; } else K.rock(x, z, .3 + K.R() * .2, '#5a3e36'); }
      // the unarmed road: overturned carts and low walls for cover, the fortress's postern door in a wall
      K.wall([-9, 8], [-5.5, 6.2], 1.3, '#6a5248'); K.wall([1.5, 2.5], [4, -.5], 1.3, '#6a5248'); K.wall([-8, -5.2], [-4.4, -6.4], 1.2, '#6a5248');
      K.prop(P.makeCart(3), -1.2, 5.6, 2.6); K.crate(-2.6, -2.4, .45); K.crate(-1.8, -2.9, .35);
      K.wall([-15.4, -5], [-15.4, -.4], 4.6, '#4a3a34', 1); K.wall([-15.4, 2.4], [-15.4, 7], 4.6, '#4a3a34', 1); K.box(K.stat, 1, 1.4, 2.9, '#4a3a34', -15.4, 3.9, 1);
      K.box(K.stat, .16, 3, 2.6, '#6a4a2e', -15.3, 1.5, 1); K.box(K.stat, .2, .2, 2.6, '#b8823a', -15.2, 2.2, 1); // the door: bronze-bound oak
      K.brazier(-13.6, 3.6, '#ffb060'); K.prop(P.makeBanner(RED, 2), 3.6, 9.4, .4);
      // the nook: an overturned cart, a dry cistern
      K.prop(P.makeCart(4), 21.6, 11.8, 1.9); K.tcyl(K.stat, 1, 1.1, .5, '#6a5a50', 18.2, .25, 12.2, 9); K.circ(18.2, 12.2, 1.1); K.rock(23.4, 6.4, .8, '#6a4a40');
      // the mound before the field: a war banner on a tall pole (c18_q2 lowers it)
      K.tcyl(K.stat, .9, 1.3, .5, '#6a4a3c', PT.mound.x, .25, PT.mound.z - 1.6, 9); K.tcyl(K.stat, .08, .1, 5.4, WOOD, PT.mound.x, 3.1, PT.mound.z - 1.6, 6); K.circ(PT.mound.x, PT.mound.z - 1.6, .5);
      { const fl = K.dyn(PT.mound.x, 0, PT.mound.z - 1.6); box(fl, 1.5, 1.9, .06, RED, .8, 4.6, 0); box(fl, 1.5, .16, .08, '#d8a848', .8, 5.6, 0); box(fl, .5, .5, .07, '#1a1210', .8, 4.7, .01); K.P.bake(fl); AR.flag = fl; }
      // the field under the fortress: the wall behind it, towers, his banners, the rim of spears
      for (const [x0, x1] of [[-19, -6], [6, 19]]) { K.box(K.stat, x1 - x0, 9, 2.2, '#4a3632', (x0 + x1) / 2, 4.5, -58.4).castShadow = true; for (let x = x0 + .8; x < x1; x += 1.9) K.box(K.stat, .9, .8, 2.2, '#4a3632', x, 9.4, -58.4); }
      K.box(K.stat, 12, 3.4, 2.2, '#4a3632', 0, 7.3, -58.4); K.box(K.stat, 5.6, 5.6, .3, '#2a1e1c', 0, 2.8, -57.6); // the great gate, shut
      for (const x of [-7.4, 7.4]) { K.box(K.stat, 3.4, 12.5, 3.4, '#52403a', x, 6.25, -58).castShadow = true; K.box(K.stat, 3.9, .7, 3.9, '#3a2c28', x, 12.8, -58); const bn = K.box(K.stat, 1.3, 4.6, .08, RED, x, 8, -56.2); bn.rotation.x = .04; }
      for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .3 && Math.cos(a) > 0) continue; if (Math.cos(a) < -.86) continue;
        const x = AR.c.x + Math.sin(a) * (AR.r + .8), z = AR.c.z + Math.cos(a) * (AR.r + .8); const s = K.tcyl(K.stat, .04, .05, 2.8, '#6a5444', x, 1.3, z, 4); s.rotation.x = (K.R() - .5) * .3; s.rotation.z = (K.R() - .5) * .3; K.cone(K.stat, .07, .3, '#c3c8d2', x, 2.8, z, 4); if (i % 3 === 0) K.rock(x + .4, z + .3, .5, '#5a3e36'); }
      for (const [x, z] of [[-11.5, -30.5], [11.5, -30.5], [-12.5, -50], [12.5, -50]]) K.brazier(x, z, '#ff7a40', { r: 14 });
      // the shield rows (they rise and sink: the cover shifts) and the war banner he plants
      AR.walls = WALLS.map((W) => {
        const horiz = W.a[1] === W.b[1], len = Math.hypot(W.b[0] - W.a[0], W.b[1] - W.a[1]), grp = K.dyn((W.a[0] + W.b[0]) / 2, 0, (W.a[1] + W.b[1]) / 2); grp.rotation.y = horiz ? Math.PI / 2 : 0;
        box(grp, .34, .5, len, '#4a3428', 0, .25, 0); const n = Math.round(len / .95);
        for (let i = 0; i < n; i++) { const z = -len / 2 + (i + .5) * len / n; for (const s of [-1, 1]) { const d = tcyl(grp, .46, .46, .07, i % 2 ? '#b8823a' : '#9a6a2e', s * .2, 1.02, z, 10); d.rotation.z = Math.PI / 2; tcyl(grp, .13, .13, .09, '#d8a454', s * .22, 1.02, z, 6).rotation.z = Math.PI / 2; } tcyl(grp, .04, .04, 2.2, '#6a5444', 0, 1.3, z + .4, 4); cone(grp, .07, .28, '#c3c8d2', 0, 2.5, z + .4, 4); }
        K.P.bake(grp); const o = { a: W.a, b: W.b, up: W.up, want: W.up ? 0 : -1.9, grp }; grp.position.y = o.want; return o;
      });
      { const bn = K.dyn(0, 0, 0); tcyl(bn, .07, .09, 4.2, WOOD, 0, 2.1, 0, 6); box(bn, 1.3, 1.7, .06, RED, .7, 3.2, 0); box(bn, 1.3, .14, .08, '#d8a848', .7, 4.1, 0); cone(bn, .1, .36, '#d8a848', 0, 4.4, 0, 4);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.3, 28), new THREE.MeshBasicMaterial({ color: '#ff5a40', transparent: true, opacity: .7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .1; ring.userData.dynamic = true; bn.add(ring);
        K.P.bake(bn); bn.visible = false; AR.bn.grp = bn; AR.bn.ring = ring; }
      K.tick((dt, tt) => {
        for (let i = 0; i < AR.walls.length; i++) { const W = AR.walls[i], y = W.grp.position.y; if (y !== W.want) W.grp.position.y = y + Math.sign(W.want - y) * Math.min(Math.abs(W.want - y), dt * 5); }
        if (AR.bn.up) AR.bn.ring.scale.setScalar(1 + Math.sin(tt * 8) * .07);
        if (AR.flagDown && AR.flag.position.y > -3.4) AR.flag.position.y = Math.max(-3.4, AR.flag.position.y - dt * 1.4);
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  if (!AR.blockOn) { AR.blockOn = true; st.block(wallBlock); }
  if (done('c18_q2')) { AR.flagDown = true; AR.flag.position.y = -3.4; }
  const roye = C.follower('rain', makeRain());
  const lv = (o = 0) => C.lv(o);
  // (a main step never completes while an optional errand is running: the errand's fight may carry her across the step's mark)
  const reach = async (pt, r, o) => { for (;;) { await C.reach(pt, r, o); if (!C.busy) return; await S.until(() => !C.busy); } };
  const knowsOren = done('c8_q1');
  const oren = C.npc('c18_oren', makeShepherd(), done('c18_road') ? { x: -3.6, z: 38.6 } : PT.oren0, done('c18_road') ? 1.6 : 0);
  if (!done('c18_escort')) { C.npc('c18_r1', makeVillager(31), PT.ref1, 1.2); C.npc('c18_r2', makeElder(), PT.ref2, .8); C.npc('c18_r3', makeVillager(52), PT.ref3, 2).rig.root.scale.setScalar(.64); }
  if (!done('c18_q1')) { C.npc('c18_kleio', makeVillager(77), PT.kleio, -1.8); C.npc('c18_k2', makeFarmer(9), PT.kleio2, -1.4); }
  C.npc('c18_vet', makeGuard(5, '#6a5a50'), PT.vet, -2.2);

  // ---- the ridge road: a battle with nobody to fight it for
  await C.beat('c18_road', async () => {
    await C.scene(async () => {
      C.shot(PT.camp, 14, 13, 30, 1.1); C.card();
      await S.wait(3.4);
      await S.talk([
        ['none', L('המדרגות של הרה עולות מהגן אל מישור אדום. מתחת למבצר מתנהל קרב, ואין בו שני צדדים.', "Hera's stair climbs out of the garden onto a red plain. Under the fortress a battle is being fought, and it has no two sides.")],
        ['rain', L('תופים. בלי חצוצרות. אף אחד שם לא מאותת לאף אחד.', "Drums. No trumpets. Nobody down there is signalling anybody.")],
        ['V', L('כי זה לא קרב. זאת במה.', "Because it isn't a battle. It's a stage.")],
      ]);
      C.shot(PT.oren0, 3.4, 2.4, 5); S.face(p, PT.oren0); S.face(oren, p.pos);
      await S.talk(knowsOren ? [
        ['c18_oren', L('את. את הוצאת את אחי מתוך האבן. לא חשבתי שאבקש ממך משהו פעמיים.', "You. You brought my brother out of the stone. I never thought I'd ask you for anything twice.")],
      ] : [
        ['c18_oren', L('חכו. יש לכם להב, ואתם לא לובשים את האדום שלו. קוראים לי אורן. אני רועה צאן, מצפון לכאן.', "Wait. You carry a blade and you don't wear his red. My name is Oren. I keep sheep, north of here.")],
      ]);
      await S.talk([
        ['c18_oren', L('אנחנו ארבעים במחנה העגלות. המלחמה ירדה עלינו בלילה אחד, כמו אוהל.', "There are forty of us in the wagon camp. The war came down around us in one night, like a tent.")],
        ['c18_oren', L('בכל דרך החוצה עומדים חיילים. הם לא רוצים כלום. הם לא אוכלים. הם עומדים איפה שהתוף שם אותם.', "Soldiers stand on every road out. They want nothing. They don't eat. They stand where the drum puts them.")],
        ['rain', L('זרועים. שיני דרקון. רק אל אחד שותל כאלה.', "Sown men. Dragon's teeth. Only one god plants those.")],
        ['V', L('ארס.', 'Ares.')],
        ['c18_oren', L('אני לא מבקש שתנצחו במלחמה שלו. רק שתוציאו אותנו ממנה.', "I'm not asking you to win his war. Only to get us out of it.")],
        ['V', L('אז זה מה שעושים היום. אף אחד כאן לא ימות בשביל שלנו תהיה דרך פנויה.', "Then that's what today is. Nobody here dies so that we can have a clear road.")],
      ]);
    });
    oren.pos.set(-3.6, 0, 38.6); oren.rig.root.rotation.y = 1.6;
  });

  // ---- the wagon camp: the siege tower's anchor
  await C.beat('c18_anchor', async () => {
    await reach(PT.camp, 5, L('רדי אל מחנה העגלות', 'Go down to the wagon camp'));
    await C.scene(async () => {
      C.shot(PT.tower, -9, 6, 10, 1.3);
      await S.talk([
        ['none', L('מגדל מצור עומד מעל המחנה. שרשרת מושכת אותו אל טבעת עיגון באדמה, רוחב כף יד בכל הלמות תוף.', "A siege tower stands over the camp. A chain hauls it toward an anchor ring in the ground, a hand's breadth with every drumbeat.")],
        ['c18_oren', L('הוא זז כבר יומיים. הילדים סופרים את התופים.', "It has been moving for two days. The children count the drums.")],
        ['V', L('אם אוציא את הפין מהעוגן, אין לו במה להיאחז.', "If I pull the pin from the anchor, it has nothing to hold on to.")],
      ]);
    });
    S.objective(L('פני את הזרועים שליד העוגן', 'Clear the sown men by the anchor')); g.markTarget = PT.campFoe; // (Roy 01.12: the place wears the gold mark)
    await C.fight([{ type: 'skeleton', at: PT.campFoe, dx: 0, dz: 0, level: lv() }, { type: 'skeleton', at: PT.campFoe, dx: 3, dz: -2, level: lv() }, { type: 'kouretes', at: PT.campFoe, dx: -2, dz: -3, level: lv(), delay: .8 }, { type: 'boneArcher', at: PT.campFoe, dx: 4, dz: -5, level: lv(), delay: 1.2 }]); g.markTarget = null;
    await C.use(PT.anchor, L('לשלוף את פין העוגן', 'Pull the anchor pin'), L('שלפי את הפין מטבעת העיגון', 'Pull the pin from the anchor ring'));
    S.sfx('door_iron'); g.shake?.(.5);
    await C.scene(async () => {
      C.shot(PT.tower, -8, 5, 9, 1.4);
      await S.talk([
        ['none', L('השרשרת נופלת רפויה. המגדל חורק פעם אחת ועומד. התוף ממשיך, ושום דבר כבר לא זז לפיו.', "The chain falls slack. The tower groans once and stands. The drum goes on, and nothing moves to it any more.")],
        ['rain', L('הוא אף פעם לא היה אמור להגיע מהר. מישהו רצה שהם יסתכלו עליו מתקרב.', "It was never meant to arrive quickly. Someone wanted them to watch it come.")],
        ['V', L('מלחמה שרוצה עדים.', 'A war that wants a witness.')],
        ['c18_oren', L('יש דלת קטנה בחומת המבצר, בסוף הדרך הפתוחה. מאחוריה ההרים. אני אאסוף את כולם.', "There is a small door in the fortress wall, at the end of the open road. Behind it, the hills. I'll gather everyone.")],
      ]);
    });
  });

  // ---- optional: the second group, in the nook east of the road
  C.side('c18_q1', { at: PT.kleio, label: L('הדרך הלא חמושה', 'The Unarmed Road'), cond: () => done('c18_anchor'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.kleio, -4, 2.6, 4.5); S.face(p, PT.kleio);
      await S.talk([
        ['c18_kleio', L('אל תתקרבי. אין לנו כלום. אני אורגת, והוא חורש. זה כל מה שיש כאן.', "Don't come closer. We have nothing. I weave, and he ploughs. That is all there is here.")],
        ['V', L('אני לא באתי לקחת. אורן אוסף את כולם אל הדלת שבחומה.', "I didn't come to take. Oren is gathering everyone to the door in the wall.")],
        ['c18_kleio', L('אורן חי? שמענו את התוף נעצר וחשבנו שזה הסוף. קוראים לי קליאו. הדרך אל המחנה מלאה בהם.', "Oren is alive? We heard the drum falter and thought it was the end. My name is Kleio. The way to the camp is full of them.")],
        ['rain', L('לכו מאחורי העגלות ההפוכות. הם מסתכלים רק על מי שמחזיק נשק.', "Walk behind the overturned carts. They only look at people holding weapons.")],
      ]);
    });
    S.objective(L('פני את הדרך אל המחנה בשביל קליאו ואנשיה', 'Clear the road to the camp for Kleio and her people')); g.markTarget = PT.nookFoe; // (Roy 01.12: where, and for whom)
    await C.fight([{ type: 'skeleton', at: PT.nookFoe, dx: 0, dz: 0, level: lv() }, { type: 'boneArcher', at: PT.nookFoe, dx: -3, dz: -2, level: lv() }, { type: 'skeleton', at: PT.nookFoe, dx: -4, dz: 1.5, level: lv(), delay: .8 }]); g.markTarget = null;
    await C.scene(async () => {
      C.shot(PT.nookFoe, 5, 4, 7, 1.4);
      const k = g.npcs.c18_kleio, k2 = g.npcs.c18_k2;
      if (k && k2) await Promise.all([S.walk(k, { x: 9, z: 5.4 }, 3.4), S.walk(k2, { x: 10.4, z: 6.4 }, 3.2)]);
      await S.talk([
        ['none', L('הם עוברים מאחורי העגלות, כפופים, בלי לרוץ. קליאו נעצרת רגע ליד Val.', 'They pass behind the carts, bent low, not running. Kleio stops a moment beside Val.')],
        ['c18_kleio', L('כשזה ייגמר אארוג משהו עם השם שלך. איך קוראים לך?', "When this is over I'll weave something with your name in it. What is your name?")],
        ['V', L('Val. ולו קוראים Roye.', 'Val. And his name is Roye.')],
        ['c18_kleio', L('Val ו-Roye. אני אזכור את שניכם.', "Val and Roye. I'll remember you both.")],
      ]);
      await g.fade(1, .6); C.removeNpc('c18_kleio'); C.removeNpc('c18_k2'); await g.fade(0, .6);
    });
  } });

  // ---- the unarmed road: two lines of sown men, then the door
  await C.beat('c18_escort', async () => {
    C.checkpoint('camp');
    await reach(PT.roadIn, 4, L('פתחי את הדרך אל הדלת שבחומה', 'Open the road to the door in the wall'));
    await S.say('rain', L('הם עומדים בשתי שורות. אני נשאר עם האנשים. תקראי לי כשהדרך פתוחה.', "They stand in two lines. I'll stay with the people. Call me when the road is open."));
    await C.fight([{ type: 'skeleton', at: PT.road, dx: 2, dz: 3, level: lv() }, { type: 'skeleton', at: PT.road, dx: -3, dz: 2, level: lv() }, { type: 'boneArcher', at: PT.road, dx: 0, dz: -3, level: lv(), delay: .8 }, { type: 'kouretes', at: PT.road, dx: 4, dz: -1, level: lv(), delay: 1.4 }]);
    C.checkpoint('road');
    await reach(PT.road2, 4, L('שברי את השורה השנייה של הזרועים, ליד הדלת', 'Break the second line of sown men, by the door'));
    await C.fight([{ type: 'kouretes', at: PT.road2, dx: -3, dz: 2, level: lv() }, { type: 'skeleton', at: PT.road2, dx: -5, dz: -1, level: lv() }, { type: 'skeleton', at: PT.road2, dx: -1, dz: -3, level: lv(), delay: .8 }, { type: 'boneArcher', at: PT.road2, dx: -6, dz: 3, level: lv(), delay: 1.2 }]);
    await C.use(PT.doorIn, L('לפתוח את הדלת', 'Open the door'), L('פתחי את הדלת שבחומה', 'Open the door in the wall'));
    S.sfx('door_gate');
    await C.scene(async () => {
      await g.fade(1, .6);
      const walkers = [];
      for (const [k, x, z] of [['c18_oren', -8, 3.4], ['c18_r1', -7, 1], ['c18_r2', -8.6, -.6], ['c18_r3', -6.4, 2.6]]) { const n = g.npcs[k]; if (n) { n.pos.set(x, 0, z); walkers.push(n); } }
      roye.pos.set(-9.4, 0, 4.4); S.face(roye, PT.door);
      await g.teleport(-10.6, -1.6); S.face(p, { x: -8, z: 1.5 });
      C.shot({ x: -10.5, z: 1.5 }, 7, 5, 8, 50); await g.fade(0, .8);
      const ws = walkers.filter((n) => n.name !== 'c18_oren').map((n, i) => S.walk(n, { x: -13.6, z: 1 + (i - 1) * .5 }, 2.6 + i * .3));
      await S.talk([
        ['none', L('הם עוברים אחד אחד. אף אחד לא רץ. אישה זקנה נעצרת, ו-Roye לוקח ממנה את הצרור ונושא אותו עד הסף.', 'They go through one by one. Nobody runs. An old woman stops, and Roye takes her bundle and carries it to the threshold.')],
        ['none', L('ילד שואל אותו אם הוא חייל. Roye אומר שלא. הילד שואל אז מה הוא. Roye חושב רגע, ואומר: דייג.', 'A boy asks him if he is a soldier. Roye says no. The boy asks what he is, then. Roye thinks a moment, and says: a fisherman.')],
      ]);
      await Promise.all(ws);
      for (const k of ['c18_r1', 'c18_r2', 'c18_r3']) C.removeNpc(k);
      S.face(oren, p.pos);
      await S.talk([
        ['c18_oren', L('ארבעים נכנסו למלחמה הזאת, וארבעים יוצאים ממנה. לא ידעתי שזה אפשרי.', "Forty went into this war, and forty are walking out of it. I did not know that could happen.")],
        ['c18_oren', L('הוא לא ייתן לכם לעבור. הוא חיכה שמישהו יבוא.', "He will not let you pass. He has been waiting for someone to come.")],
        ['V', L('אז שלא יחכה יותר. לך איתם, אורן.', "Then he can stop waiting. Go with them, Oren.")],
      ]);
      await S.walk(oren, { x: -13.6, z: 1 }, 3.2);
      await g.fade(1, .5); C.removeNpc('c18_oren'); await g.fade(0, .6);
    });
    C.flag('civilians_evacuated', 1);
  });

  // ---- optional: the banner on the mound, and the man who sits under it
  C.side('c18_q2', { at: PT.vet, label: L('הדגל שאנחנו מסרבים לו', 'The Banner We Refuse'), cond: () => done('c18_escort') && !done('c18_boss'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.vet, 3.6, 2.6, 4.8); S.face(p, PT.vet);
      await S.talk([
        ['none', L('מתחת לדגל מלחמה גבוה יושב חייל זקן. המגן שלו מונח הפוך, והוא אוכל ממנו זיתים.', 'Under a tall war banner sits an old soldier. His shield lies face down, and he is eating olives off it.')],
        ['c18_vet', L('אתם הולכים אליו. רואים לפי ההליכה. כולם הולכים אליו ככה, פעם אחת.', "You're going to him. I can tell by the walk. Everyone walks to him like that, once.")],
        ['V', L('נלחמת בשבילו?', 'You fought for him?')],
        ['c18_vet', L('ארבע מלחמות. ניצחתי בכולן. תשאלי מה יש לי. צליעה, ושמות של אנשים שאני לא מסוגל להגיד בקול.', "Four wars. I won them all. Ask me what I own. A limp, and the names of men I cannot say out loud.")],
        ['c18_vet', L('הוא יגיד לכם שחופש קונים במלחמה. אני קניתי. תסתכלו מה קיבלתי בעודף.', "He will tell you freedom is bought with war. I bought. Look what I got in change.")],
        ['rain', L('למה אתה עוד יושב מתחת לדגל שלו?', 'Why are you still sitting under his banner?')],
        ['c18_vet', L('כי אני לא מגיע לחבל לבד.', "Because I can't reach the rope by myself.")],
      ]);
    });
    await C.use(PT.mound, L('להוריד את הדגל', 'Lower the banner'), L('הורידי את דגל המלחמה', 'Lower the war banner'));
    AR.flagDown = true; S.sfx('drag');
    await C.scene(async () => {
      C.shot({ x: PT.mound.x, z: PT.mound.z - 1.6, y: 3 }, 5, 3, 7, 1.3);
      await S.wait(2.2);
      await S.talk([
        ['none', L('הדגל יורד לאט. הזקן מקפל אותו לארבע, כמו שמקפלים שמיכה, ומניח אותו על המגן.', 'The banner comes down slowly. The old man folds it in four, the way you fold a blanket, and lays it on the shield.')],
        ['c18_vet', L('עכשיו זה סתם בד. אפשר לכסות בו מישהו בלילה.', "Now it's only cloth. You could cover someone with it at night.")],
      ]);
    });
  } });

  // ---- the field: Ares makes his offer
  await C.beat('c18_offer', async () => {
    C.checkpoint('road');
    await reach(PT.mouth, 3.5, L('לכי אל השדה שמתחת למבצר', 'Go to the field under the fortress'));
    const ar = C.npc('c18_ares', makeAres(), PT.boss, 0); ar.rig.root.scale.setScalar(1.45);
    await C.scene(async () => {
      S.music('omen');
      await g.teleport(PT.bossIn.x, PT.bossIn.z + 1.5); p.facing = Math.PI; roye.pos.set(1.8, 0, PT.bossIn.z + 2.6); S.face(roye, PT.boss);
      C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2 }, 4, 3, 8, 1.2);
      await S.talk([
        ['none', L('בשדה הריק שמתחת לחומה עומד אדם אחד בשריון ארד, ומחכה כמו מי שהזמין אורחים.', 'On the empty field under the wall one man stands in bronze, waiting like someone who has invited guests.')],
        ['c18_ares', L('ארבעים איש דרך דלת אחת. ואני נתתי. חשבתם שלא ראיתי?', "Forty people through one door. And I let you. Did you think I didn't see?")],
        ['c18_ares', L('אני לא האויב שלכם. אני מחכה מאתיים שנה למישהו שיש לו סיבה.', "I am not your enemy. I have waited two hundred years for someone with a reason.")],
        ['c18_ares', L('אבא שלי כובל את מה שמפחיד אותו. אתם רוצים את הטיטאן חופשי. אני רוצה את הכס ריק.', "My father chains what frightens him. You want the titan free. I want the throne empty.")],
        ['c18_ares', L('צעדו תחת הדגל שלי, וכל שער בהר ההוא ייפתח לפניכם.', "March under my banner, and every gate on that mountain will open before you.")],
        ['V', L('והאנשים בעגלות? בשביל מה הם היו?', "And the people in the wagons? What were they for?")],
        ['c18_ares', L('עדים. מלחמה שאף אחד לא רואה היא סתם רצח.', "Witnesses. A war that nobody sees is only a murder.")],
        ['rain', L('ואחר כך? כשהכס יהיה ריק?', "And afterwards? When the throne is empty?")],
        ['c18_ares', L('יישב עליו מי שחזק יותר.', 'Whoever is stronger will sit in it.')],
        ['rain', L('אז הוא לא ריק. אני הורדתי אש מההר כדי שאנשים יבשלו עליה. לא כדי שיהיה להם מלך חדש להישרף בשבילו.', "Then it isn't empty. I carried a fire off that mountain so people could cook on it. Not so they could have a new king to burn for.")],
        ['c18_ares', L('כל חופש נקנה במלחמה.', 'All freedom is won by war.')],
        ['rain', L('אז אף פעם לא ראית מישהו עורך שולחן בשביל מישהו אחר.', 'Then you have never seen anyone set a table for another person.')],
        ['none', L('ארס צוחק. זה צחוק קצר, בלי שמחה. הוא מרים את המגן.', 'Ares laughs. It is a short laugh with no joy in it. He raises his shield.')],
        ['c18_ares', L('אם לא תהיו הצבא שלי, תהיו הדוגמה שלי.', "If you will not be my army, you will be my example.")],
        ['V', L('Roye, אחורה. זה שלי.', 'Roye, get back. This one is mine.')],
      ]);
      await g.fade(1, .5); C.removeNpc('c18_ares'); roye.pos.set(PT.wait.x, 0, PT.wait.z); S.face(roye, PT.boss);
    });
  });

  // ---- Ares
  let b = null;
  if (!done('c18_boss')) {
    C.checkpoint('road'); C.removeNpc('c18_ares');
    resetArena(); st.gate('arena', false); roye.hold = true; roye.pos.set(PT.wait.x, 0, PT.wait.z); roye.pos.y = st.realm.ground(PT.wait.x, PT.wait.z); S.face(roye, PT.boss);
    if (!st.here() || p.pos.z > -25) { S.objective(L('היכנסי אל השדה', 'Step onto the field')); g.markTarget = PT.bossIn; await S.until(() => p.pos.z < -25.5 && !p.dead && !C.busy); g.markTarget = null; S.objective(null); }
    g.fade(0, .6);
    AR.told = 0;
    g.onAresStun = () => { if (AR.told & 1) return; AR.told |= 1; S.toast(L('הוא נשבר על <b>שורת המגנים</b>. עכשיו!', 'He broke on the <b>shield row</b>. Now!'), 5000); };
    g.onAresBanner = () => { if (AR.told & 2) return; AR.told |= 2; S.toast(L('הדגל נפל. בלי הדגל <b>המכות שלך חוזרות לנשוך</b>.', 'The banner is down. Without it <b>your blows bite again</b>.'), 5000); };
    b = await C.boss({
      type: 'c18_ares', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 13 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
      hint: L('עמדי כך ש<b>שורת מגנים</b> תהיה בינך לבינו: ההסתערות שלו נשברת עליה, וקו הקרב לא עובר אותה. כשהדגל עולה, <b>לכי אליו</b>.', 'Stand so a <b>shield row</b> is between you and him: his lunge breaks on it and the battle line does not pass it. When the banner goes up, <b>walk to it</b>.'),
      intro: async () => {
        S.toast(L('<b>שלושה נתיבים</b> בין שורות מגנים. הסתערות שלו אל תוך שורה משאירה אותו חשוף.', '<b>Three lanes</b> between rows of shields. A lunge of his into a row leaves him open.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>דגל המלחמה:</b> כל עוד הוא עומד, קשה לפגוע בארס. לכי אל הדגל והפילי אותו. <b>קו הקרב</b> מכה חצי שדה, ואז את השני.', '<b>The war banner:</b> while it stands Ares is hard to hurt. Walk to it and cut it down. The <b>battle line</b> strikes one half of the field, then the other.')
        : L('<b>המחסה זז:</b> השורות מתחלפות. <b>שבועת הדם:</b> דגל, ואחריו הסתערות ארוכה.', '<b>The cover shifts:</b> the rows change places. <b>Blood oath:</b> a banner, then a long lunge.'), 7000),
    });
    g.onAresStun = g.onAresBanner = null;
    C.story.done.add('c18_boss'); g.autosave();
  }
  roye.hold = false;

  // ---- he withdraws: the road to the mountain
  await C.beat('c18_end', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      if (!b) C.npc('c18_ares', makeAres(), PT.boss, 0).rig.root.scale.setScalar(1.45);
      roye.pos.set(p.pos.x + 1.4, 0, p.pos.z + 1.2); roye.pos.y = st.realm.ground(roye.pos.x, roye.pos.z); S.face(roye, at); S.face(p, at);
      C.shot({ ...at, y: 1.8 }, 4, 3, 6.5, 1.4); S.music('fate');
      await S.talk([
        ['none', L('ארס יורד על ברך אחת. המגן שלו סדוק לכל רוחבו. בשדה אין אף אחד שיראה את זה, וזה מה שכואב לו.', "Ares goes down on one knee. His shield is cracked clean across. There is nobody on the field to see it, and that is what hurts him.")],
        ['c18_ares', L('את לא נלחמת כמו מישהי שלמדה בשדה. את נלחמת כמו מישהי שלמדה על מסלול. עם שעון.', "You don't fight like someone who learned on a field. You fight like someone who learned on a track. Against a clock.")],
        ['c18_ares', L('מי מלמד אשת דייג לזוז ככה?', "Who teaches a fisherman's wife to move like that?")],
        ['none', L('Val לא עונה. Roye מביט בה, ואחר כך בארס.', 'Val does not answer. Roye looks at her, and then at Ares.')],
      ]);
      if (done('c18_q2')) await S.say('c18_ares', L('והדגל שעל התל ירד. אפילו המתים שלי עוזבים אותי היום.', "And the banner on the mound is down. Even my own dead are leaving me today."));
      await S.talk([
        ['c18_ares', L('לכו. ההר נמצא במזרח, במקום שבו הנהרות מתחילים. הוא תלוי על הסלע הגבוה ביותר, והנשר של אבי שומר עליו.', "Go. The mountain is in the east, where the rivers begin. He hangs on the highest rock, and my father's eagle keeps him.")],
        ['c18_ares', L('שחררו אותו בלעדיי, וזאת תהיה הצלה. אף אחד לא שר שירים על הצלות.', "Free him without me, and it will be a rescue. Nobody sings songs about rescues.")],
        ['V', L('טוב.', 'Good.')],
        ['c18_ares', L('יש נייר על הדרך ההיא, ילדה. צו ישן, קרוע. קראתי אותו. הייתי מספר לך מה כתוב בו, אילו צעדת איתי.', "There is a paper on that road, girl. An old order, torn. I have read it. I would have told you what it says, had you marched with me.")],
        ['rain', L('איזה נייר?', 'What paper?')],
        ['none', L('ארס מחייך בפעם הראשונה, ולא עונה. Val כבר הולכת.', 'Ares smiles for the first time, and does not answer. Val is already walking.')],
      ]);
      await g.fade(1, 1.2);
      if (b) { b.rig.root.visible = false; } C.removeNpc('c18_ares');
      C.flag('mountain_route', 1); C.flag('civilians_evacuated', 1);
      await S.talk([
        ['none', L('עד הערב המישור ריק. התוף שותק. המגדל עומד במקומו ומעלה חלודה.', 'By evening the plain is empty. The drum is silent. The tower stands where it stopped, and rusts.')],
        ['none', L('מאחורי הגבעות, ארבעים אנשים שלא יידעו לעולם לאן הלכו השניים מעמידים סיר על אש.', 'Beyond the hills, forty people who will never know where the two of them went are setting a pot on a fire.')],
        ['none', L('ובמזרח, מעל המקום שבו הנהרות מתחילים, משהו גדול חג לאט סביב פסגה אחת.', 'And in the east, over the place where the rivers begin, something large circles slowly round a single peak.')],
      ]);
      if (b) { try { b.dispose(); } catch (e) { /* */ } g.enemies = g.enemies.filter((e) => e !== b); }
    });
  });
}

export default { n: 18, title: L('המלחמה שרוצה עדים', 'The War That Wants a Witness'), setup, stage, run };
