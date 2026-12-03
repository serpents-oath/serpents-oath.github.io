// Chapter 6: The Sea That Remembers (Roy 25.11, campaign package CH06). The bronze leaf from the hound's core names a port a
// day down the coast. A storm sits on it: an old harbour guardian has woken and is drowning the customs records, and the
// one captain who will sail south, Thaleia, will not cast off while her dockhands are cut off behind the flooded lock.
// Stage: the storm quay, the sluice yard, the long pier (the bell tolls twice, then a wave takes one side), the customs
// yard, the warded pier (arena). Boss: THE TIDE WARDEN (three strips of floor: the wall floods two of them; anchors; the
// undertow; the sluice and its valves). Beats: c6_port c6_sluice c6_storm c6_slate c6_boss c6_end.
// Optional: c6_q1 (The Last Boat), c6_q2 (A Name in Salt). Flags set: cf_harbor_pass, cf_forged_transfer_found,
// cf_boat (dockhands she sent back herself: 0-2), cf_salt (she compared the hands in the ledger). Reads: cf_clasp, cf_damas.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, humanoid, finish } from '../models.js';
import { makeVillager, villagerLook, makeScholar } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

Object.assign(NAMES, {
  thaleia: { n: { he: 'תלאיה', en: 'Thaleia' }, c: '#5ac8c8' },
  c6_clerk: { n: { he: 'הלבלר', en: 'The clerk' }, c: '#b8b0a0' },
  c6_hand: { n: { he: 'סוור', en: 'Dockhand' }, c: '#c8a878' },
  c6_warden: { n: { he: 'שומר הגאות', en: 'The Tide Warden' }, c: '#6ad0c0' },
});
const seedOf = (from, woman) => { for (let s = from; s < from + 60; s++) { const k = villagerLook(s); if (k.female === woman && !k.elder && !k.child) return s; } return from; };

// ---------------------------------------------------------------- the warden: a harbour colossus of green bronze, barnacled, a lantern in its chest
function makeTideWarden() {
  const B = '#4a8a7a', B2 = '#356a60', B3 = '#6aa894', SH = '#d8d0b8', AM = '#ffc060', IR = '#3a4448';
  const r = humanoid({ skin: B, top: B, bottom: B2, legs: B2, boots: B2, sleeve: B, faceless: true, scale: 1.4 });
  r.skull.visible = false;
  ball(r.head, .21, B3, 0, .17, 0, 1).scale.set(1.05, 1.1, 1); // a diver's helm: a round crown, a grille, one lit slit
  tcyl(r.head, .23, .25, .07, B2, 0, .06, 0, 8); box(r.head, .3, .05, .06, B2, 0, .2, .18);
  box(r.head, .2, .035, .03, AM, 0, .2, .215, { basic: true, noShadow: true });
  for (const sx of [-1, 1]) cone(r.head, .05, .2, B2, sx * .2, .3, -.02, 4).rotation.z = -sx * .5;
  // chest plates and the lantern behind a cage
  box(r.torso, .46, .3, .12, B3, 0, .46, .13); box(r.torso, .4, .2, .1, B2, 0, .2, .12);
  const lamp = ball(r.torso, .09, AM, 0, .47, .2, 1, { basic: true, noShadow: true }); lamp.material = lamp.material.clone();
  for (const sx of [-1, 0, 1]) box(r.torso, .02, .2, .02, IR, sx * .07, .47, .285, { noShadow: true });
  for (const sx of [-1, 1]) { ball(r.torso, .19, B3, sx * .33, .64, 0, 1).scale.set(1.1, .8, 1.1); ball(r.torso, .05, SH, sx * .36, .76, .06, 0); ball(r.torso, .04, SH, sx * .26, .78, -.08, 0); }
  ball(r.torso, .05, SH, .14, .3, .19, 0); ball(r.torso, .04, SH, -.16, .58, .2, 0); ball(r.torso, .045, SH, -.05, .1, .18, 0);
  // weed hanging from the belt, greaves, barnacled forearms
  tcyl(r.torso, .26, .28, .09, IR, 0, .02, 0, 8);
  for (let i = 0; i < 5; i++) box(r.hip, .07, .3 + (i % 2) * .1, .03, i % 2 ? '#2e5a3a' : '#3a6a44', (i - 2) * .1, -.18, .17, { noShadow: true });
  for (const E of [r.elbowL, r.elbowR]) { tcyl(E, .1, .12, .26, B3, 0, -.2, 0, 7); ball(E, .04, SH, .08, -.14, .05, 0); }
  for (const K of [r.kneeL, r.kneeR]) { tcyl(K, .1, .13, .3, B3, 0, -.2, 0, 7); box(K, .2, .07, .26, B2, 0, -.4, .05); }
  // the anchor it carries, a length of chain on the other wrist
  const an = new THREE.Group(); r.handR.add(an); an.position.set(0, -.05, .1); an.rotation.x = Math.PI / 2;
  tcyl(an, .035, .035, 1.25, IR, 0, .45, 0, 6); box(an, .42, .06, .06, IR, 0, 1, 0); tcyl(an, .07, .07, .03, IR, 0, 1.1, 0, 8).rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) { const f = box(an, .34, .07, .07, IR, sx * .16, -.08, 0); f.rotation.z = sx * .7; cone(an, .07, .16, IR, sx * .31, .06, 0, 4).rotation.z = -sx * .4; }
  for (let i = 0; i < 4; i++) box(r.elbowL, .07, .05, .04, IR, 0, -.36 - i * .07, .02 * (i % 2 ? 1 : -1), { noShadow: true });
  finish(r); r.lamp = lamp;
  return r;
}

// ---------------------------------------------------------------- the arena: three strips (west channel, the dry spine, east channel), two valves
const AR = { c: { x: 0, z: -61 }, r: 15, top: -45.5, safe: -1, half: 0, anchorT: 0, ax: 0, az: 0, sluice: false, boss: null, anchor: null, marks: [], g: null };
const STRIP = [-10, 0, 10], stripOf = (x) => (x < -5 ? 0 : x > 5 ? 2 : 1);
const VALVE = [{ x: -11.2, z: -52.6 }, { x: 11.2, z: -52.6 }];
const underAnchor = (v) => AR.anchorT > 0 && Math.hypot(v.pos.x - AR.ax, v.pos.z - AR.az) < 2.6;
const inWall = (v) => v.pos.z < AR.top + 1 && stripOf(v.pos.x) !== AR.safe && !underAnchor(v); // (behind the fallen anchor the wall breaks)
const inHalf = (v) => v.pos.z < AR.top + 1 && v.pos.x * AR.half > 0;
const FOAM = { colors: ['#ffffff', '#9fe8e0', '#3a8a8a'], speed: 6, life: .7, gravity: 9, spread: 2.4 }, fv = new THREE.Vector3();
function foam(g, x, z, n = 16) { g.fx.spawn(fv.set(x, .5, z), n, FOAM); }
function lastAnchor(b, Z) {
  AR.ax = Z.x; AR.az = Z.z; AR.anchorT = 9; AR.anchor.position.set(Z.x, 0, Z.z); AR.anchor.visible = true;
  b.vuln = Math.max(b.vuln, 2.6); b.say(L('השרשרת מתוחה!', 'The chain is taut!'));
}
function resetArena() { AR.anchorT = 0; AR.sluice = false; AR.safe = -1; if (AR.anchor) AR.anchor.visible = false; }

function setup() {
  registerCBoss('c6_warden', {
    name: L('שומר הגאות', 'The Tide Warden'), title: L('זקיף הנמל שהים שכח לכבות', 'The harbour sentinel the sea forgot to put out'),
    make: makeTideWarden, hp: 900, dmg: 21, speed: 2.7, radius: 1.3, height: 2.3, scale: 1.5, keep: 3.6, color: '#4a8a7a', splash: ['#ffffff', '#9fe8e0', '#4a8a7a'],
    leash: { x: AR.c.x, z: AR.c.z, r: 11 }, yield: true, gap: 1.1, firstWait: 2.4,
    phases: [
      { hp: 1, attacks: ['wall', 'anchor', 'swing'] },
      { hp: .65, attacks: ['wall', 'anchor', 'undertow', 'swing'] },
      { hp: .3, attacks: ['wall', 'anchor', 'undertow', 'sluice', 'swing'], speed: 1.15 },
    ],
    attacks: {
      // Tidal Wall: the bell tolls twice; the sea comes over two of the three strips. Stand on the third (or behind a fallen anchor).
      wall: { wind: 1.9, rec: 2, weight: 2, noHit: true, noFace: true, sfxWind: 'bell', sfxHit: 'splash', shapes: () => [],
        begin(b, A) { AR.safe = Math.floor(b.rnd() * 3) % 3; A.bell = false; for (let i = 0; i < 3; i++) if (i !== AR.safe) b.teles.push(teleLane(b.g, STRIP[i], AR.top, Math.PI, 31, 10)); b.rig.lamp.scale.setScalar(2.2); },
        step(b, A, dt, k) { if (k < 1) { for (let i = 0; i < b.teles.length; i++) b.teles[i].set(k); if (!A.bell && k > .3) { A.bell = true; b.g.S.sfx('bell'); } } },
        strike(b) { b.hurtAll(inWall, 1.15 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); for (let i = 0; i < 3; i++) if (i !== AR.safe) { foam(b.g, STRIP[i], AR.c.z - 6); foam(b.g, STRIP[i], AR.c.z + 6); } b.rig.lamp.scale.setScalar(1); } },
      // Anchor Drop: three circles, one after the other. The last anchor stays in the floor: the chain is taut (an opening), and it is cover.
      anchor: { wind: .7, rec: 3.2, cd: 7, noHit: true, sfxWind: 'stone_grind', shake: 0, shapes: () => [],
        strike(b) {
          const p = b.g.player.pos, a = b.rnd() * Math.PI * 2; AR.anchorT = 0; AR.anchor.visible = false;
          for (let i = 0; i < 3; i++) { let x = p.x + Math.sin(a) * 3 * i, z = p.z + Math.cos(a) * 3 * i; const d = Math.hypot(x - AR.c.x, z - AR.c.z); if (d > 12) { x = AR.c.x + (x - AR.c.x) / d * 12; z = AR.c.z + (z - AR.c.z) / d * 12; }
            b.zone({ x, z, r: 2.4, delay: 1.4 + i * .6, mul: .95, color: '#9fe8e0', sfx: 'charge_slam', onHit: i === 2 ? lastAnchor : null }); }
        } },
      // Undertow: the water runs out toward the edge and takes her with it; the dry spine's heart is the only footing when it comes back
      undertow: { wind: 2.3, rec: 1.8, cd: 10, mul: 1.1, noFace: true, sfxWind: 'kraken_sink', sfxHit: 'splash', shapes: [{ t: 'ring', r0: 5.6, r1: 16.5, at: AR.c }],
        begin(b) { b.say(L('הזרם מושך החוצה!', 'The undertow pulls outward!'), 'miss'); },
        step(b, A, dt, k) {
          if (k < .2 || k >= 1) return;
          const p = b.g.player; if (p.dead) return; const dx = p.pos.x - AR.c.x, dz = p.pos.z - AR.c.z, d = Math.hypot(dx, dz); if (d < .4 || d > 13.4) return;
          const nx = p.pos.x + dx / d * 2.5 * dt, nz = p.pos.z + dz / d * 2.5 * dt; if (!b.g.world.realm?.blocked?.(nx, nz)) { p.pos.x = nx; p.pos.z = nz; }
        } },
      // Sluice Break: one half of the floor floods, then the other. A lit valve drains it and leaves the warden standing dry.
      sluice: { wind: 2.6, rec: 3.2, cd: 15, noHit: true, noFace: true, sfxWind: 'bell', sfxHit: 'splash', shapes: () => [], can: (b) => b.zones.length === 0,
        begin(b, A) { AR.half = b.rnd() < .5 ? -1 : 1; A.second = null; A.t2 = 0; AR.sluice = true; b.teles.push(teleLane(b.g, AR.half * 7.6, AR.top, Math.PI, 31, 15.2)); b.rig.lamp.scale.setScalar(2.6); b.say(L('הסכר נפרץ! השסתום דולק', 'The sluice breaks! A valve is lit'), 'miss'); },
        step(b, A, dt, k) {
          if (k < 1) { for (let i = 0; i < b.teles.length; i++) b.teles[i].set(k); return; }
          if (!A.second) return;
          A.t2 += dt; A.second.set(Math.min(1, A.t2 / 1.6));
          if (A.t2 >= 1.6) { A.second = null; b.killTeles(); AR.half = -AR.half; b.hurtAll(inHalf, 1.1 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); foam(b.g, AR.half * 8, AR.c.z, 24); b.g.S.sfx('splash'); b.g.shake?.(.3); }
        },
        strike(b, A) { b.hurtAll(inHalf, 1.1 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); foam(b.g, AR.half * 8, AR.c.z, 24); A.t2 = 0; A.second = teleLane(b.g, -AR.half * 7.6, AR.top, Math.PI, 31, 15.2); b.teles.push(A.second); },
        end(b) { AR.sluice = false; b.rig.lamp.scale.setScalar(1); } },
      // (not in the package's list: a plain swing of the anchor, so standing under it is not free)
      swing: { wind: 1.1, rec: 1.3, max: 5.2, weight: .8, mul: .9, shapes: [{ t: 'sector', r: 5.4, half: 1.05, track: .5 }], sfxWind: 'stone_whoosh' },
    },
    onSpawn(b) { AR.boss = b; resetArena(); },
    onUpdate(b, dt) {
      if (AR.anchorT > 0 && (AR.anchorT -= dt) <= 0) AR.anchor.visible = false;
      if (AR.sluice && b.act?.id !== 'sluice') { AR.sluice = false; b.rig.lamp.scale.setScalar(1); }
    },
    onYield() { resetArena(); },
  });
}
// she turns a lit valve: the half drains, the sluice attack is called off, the warden stalls with its lamp bare
function useValve(i) {
  const b = AR.boss; if (!b || !AR.sluice) return;
  AR.sluice = false; b.stun(3.4); b.rig.lamp.scale.setScalar(1); b.g.S.sfx('stone_grind'); foam(b.g, VALVE[i].x * .6, VALVE[i].z - 6, 20);
  b.g.onValve?.();
}

// ---------------------------------------------------------------- the long pier's waves (before the boss): bell, bell, then one side goes under
const WV = { on: false, t: 0, st: 0, side: 1, bells: 0, mesh: null, z0: 11, z1: -15.5, from: new THREE.Vector3() };
function waveTick(g, dt) {
  const m = WV.mesh; if (!m) return;
  const p = g.player;
  if (!WV.on || g.cutscene || !p || p.dead || p.pos.z > WV.z0 + 3 || p.pos.z < WV.z1 - 2) { if (m.visible) m.visible = false; WV.st = 0; WV.t = 1.2; return; }
  WV.t -= dt;
  if (WV.st === 0) { if (WV.t <= 0) { WV.st = 1; WV.t = 1.7; WV.bells = 0; WV.side = -WV.side; m.position.x = WV.side * 1.85; m.visible = true; } return; }
  const k = 1 - WV.t / 1.7; m.material.opacity = .1 + k * .34;
  if (WV.bells === 0 || (WV.bells === 1 && k > .32)) { WV.bells++; g.S.sfx('bell', { vol: .7 }); }
  if (WV.t <= 0) {
    WV.st = 0; WV.t = 2.1; m.visible = false; g.S.sfx('splash'); g.shake?.(.2);
    for (let z = WV.z0 - 3; z > WV.z1; z -= 6) foam(g, WV.side * 1.9, z, 8);
    if (p.pos.x * WV.side > .05 && p.pos.z < WV.z0 && p.pos.z > WV.z1) p.damage(p.maxHp * .1, WV.from.set(WV.side * 5, 0, p.pos.z), { heavy: true, cat: 'script' }); // (cat script: a percentage of her health, never scaled by the difficulty, campdiff.js)
  }
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 47, face: Math.PI }, thaleia: { x: 4.2, z: 43.5 }, quay: { x: 0, z: 42 },
  yard: { x: 0, z: 24 }, wheel: { x: -7.4, z: 21 }, lock: { x: 0, z: 13.5 },
  pierIn: { x: 0, z: 9 }, pierMid: { x: 0, z: -3 }, jetty1: { x: -8.6, z: 3 }, jetty2: { x: 8.6, z: -8 }, bell: { x: 3.2, z: 14.6 },
  customsIn: { x: 0, z: -19 }, customs: { x: 0, z: -27 }, clerk: { x: -5.5, z: -30.5 }, slate: { x: 4.6, z: -32 }, ledger: { x: 8, z: -23 },
  hand1: { x: -7, z: -24 }, hand2: { x: -8.2, z: -27 },
  bossIn: { x: 0, z: -48.5 }, boss: { x: 0, z: -66 }, shipEnd: { x: 6, z: -44 },
};
function stage(g) {
  AR.g = g;
  return {
    name: L('נמל העוגן: מזח הסערה', 'Anchor Port: the Storm Quay'), points: PT, music: 'sea', surface: 'stone', seed: 6, edge: 'drop', dropH: 6, rain: .55, sea: 1,
    water: { y: -.9, color: '#16343c', opacity: .9 },
    shapes: [{ c: [0, 45], r: 7 }, { a: [0, 40], b: [0, 32], w: 3.2 }, { c: [0, 23], r: 10 }, { a: [0, 14], b: [0, -17], w: 3.7 },
      { a: [-3, 3], b: [-8.6, 3], w: 2.3 }, { a: [3, -8], b: [8.6, -8], w: 2.3 }, { c: [0, -27], r: 11 }, { a: [0, -37], b: [0, -47], w: 3.2 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { lock: { a: [-3.9, 12.6], b: [3.9, 12.6], closed: true, color: '#2e4a4c' }, arena: { a: [-3.4, -45.6], b: [3.4, -45.6], color: '#2e4a4c' } },
    sky: { sun: '#b8d0d8', sunI: .85, sky: '#6a8896', ground: '#2a4248', hemiI: 2.05, fog: '#3e5a64', night: .28, lamps: true, fogNear: 16, fogFar: 74 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .5 ? '#1e3238' : '#243a40';
      if (z < AR.top) { // the warded pier: a dry spine of pale stone between two wet channels
        const s = stripOf(x); if (Math.abs(Math.abs(x) - 5) < .55) return '#c8b070';
        return s === 1 ? (h < .5 ? '#8a9690' : '#7e8a86') : ((Math.floor(z / 2) & 1) ? '#2e5e62' : '#285458');
      }
      if (z < 13 && z > -17 && Math.abs(x) < 4.2) return Math.abs(x) < .3 ? '#c8b070' : (Math.floor(z / 1.4) & 1) ? '#6a5a44' : '#5e5040'; // the long pier: planks, a painted line down the middle
      if (d > -1.1) return '#4a5a5a'; // a wet rim
      return (Math.floor(x / 1.6) + Math.floor(z / 1.6)) & 1 ? '#6e7a78' : '#66726e';
    },
    build(K) {
      const { P } = K, W = '#5a4a38', ST = '#7a8684';
      // the quay: Thaleia's ship alongside, bollards, cargo, lanterns
      const ship = K.prop(P.makeBoat(), 9.4, 45.5, .35, 1.7); ship.root.position.y = -.75;
      K.prop(P.makeLampPost(0), -4.4, 41.5); K.prop(P.makeLampPost(0), 3.4, 33.5);
      for (const [x, z] of [[5.6, 46.6], [5.2, 41.2], [-5.6, 47.5]]) { K.tcyl(K.stat, .2, .26, .7, '#3a4448', x, .35, z, 7); K.circ(x, z, .3); }
      K.crate(-4.6, 45.2, .5, W); K.crate(-3.8, 46.3, .38, W); K.crate(-5, 44.2, .3, '#6a5a40');
      // the sluice yard: the lock wheel, a net rack, barrels, the harbour bell on its post
      K.tcyl(K.stat, .14, .2, 1.2, '#3a4448', PT.wheel.x - 1.1, .6, PT.wheel.z, 6); K.circ(PT.wheel.x - 1.1, PT.wheel.z, .45);
      const wh = K.tcyl(K.stat, .62, .62, .1, '#8a5a30', PT.wheel.x - 1.1, 1.35, PT.wheel.z, 10); wh.rotation.z = Math.PI / 2;
      for (let i = 0; i < 4; i++) { const sp = K.box(K.stat, .06, 1.5, .06, '#6a4424', PT.wheel.x - 1.05, 1.35, PT.wheel.z); sp.rotation.x = i * Math.PI / 4; }
      K.tcyl(K.stat, .1, .13, 3.2, W, PT.bell.x, 1.6, PT.bell.z, 6); K.box(K.stat, .1, .1, 1.1, W, PT.bell.x, 3.1, PT.bell.z - .4); K.circ(PT.bell.x, PT.bell.z, .3);
      K.cone(K.stat, .28, .42, '#c89a4a', PT.bell.x, 2.72, PT.bell.z - .8, 8); K.lamp(PT.bell.x, 3.4, PT.bell.z - .6, '#ffc878', 12, 1.6);
      for (const [x, z] of [[6.5, 27.5], [7.3, 26.6], [-6.5, 28.2], [6.8, 18.2]]) { K.tcyl(K.stat, .34, .3, .8, '#6a4a2c', x, .4, z, 8); K.circ(x, z, .4); }
      K.prop(P.makeMarketStall(2), 6.4, 22.5, -1.4); K.crate(-5.5, 16.5, .45, W); K.crate(-6.3, 17.3, .3, W);
      K.wall([-9, 15.5], [-4.2, 13.2], 1.1, ST); K.wall([4.2, 13.2], [9, 15.5], 1.1, ST);
      // the long pier: posts down both sides, lanterns, two side jetties
      for (let z = 10; z > -16; z -= 4.3) for (const s of [-1, 1]) K.tcyl(K.stat, .13, .16, 1.5, W, s * 3.75, .4, z, 6);
      K.brazier(-3.3, 11, '#ffb060'); K.brazier(3.3, -15.6, '#ffb060'); K.crate(PT.jetty1.x - .9, PT.jetty1.z + 1.1, .4, W); K.crate(PT.jetty2.x + .9, PT.jetty2.z - 1.1, .4, W);
      // the customs yard: the record house (three walls, shelves of tablets), a ward stone, cargo
      K.wall([1.5, -35.5], [8.5, -33], 2.6, '#8a8676'); K.wall([8.5, -33], [9.6, -27.5], 2.6, '#8a8676'); K.wall([-9.4, -32], [-4.5, -35.8], 1.2, ST);
      for (const [x, z, r] of [[3.4, -34.1, .35], [6.6, -33], [8.6, -30.4, 1.4]]) K.slab(x, z - (r > 1 ? 0 : .0), 1.6, .5, 1.5, '#6a5238', r || .35);
      K.prop(P.makeStele(3), -6.6, -20.4, .6); K.prop(P.makeLampPost(0), 2.4, -29.5); K.prop(P.makeLampPost(0), -3.2, -18.2);
      K.crate(7.2, -20.6, .5, W); K.crate(8.2, -21.6, .36, W); K.crate(-8.4, -22.2, .45, W);
      K.slab(PT.slate.x, PT.slate.z, 1.3, .8, .9, '#7a6a52', .35);
      const sl = K.box(K.root, .5, .05, .34, '#3a4a52', PT.slate.x, .95, PT.slate.z); sl.rotation.y = .35; sl.userData.dynamic = true; AR.slate = sl;
      const lg = K.box(K.root, .34, .07, .26, '#7a4a34', PT.ledger.x, .06, PT.ledger.z); lg.rotation.y = 1; lg.userData.dynamic = true; AR.ledger = lg;
      // the warded pier: a rim of mooring stones, four braziers, the two valves, the warden's drowned gate behind
      for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .24 && Math.cos(a) > 0) continue; K.tcyl(K.stat, .3, .38, .9, '#4a5a5c', AR.c.x + Math.sin(a) * (AR.r + .2), .3, AR.c.z + Math.cos(a) * (AR.r + .2), 6); }
      for (const [x, z] of [[-4.6, -48], [4.6, -48], [-4.4, -74.6], [4.4, -74.6]]) K.brazier(x, z, '#ffc070', { stand: '#2e3a3c' });
      K.prop(P.makeBrokenArch(4), 0, -77.6, 0, 1.3);
      for (const v of VALVE) { K.tcyl(K.stat, .16, .22, 1, '#3a4448', v.x, .5, v.z, 6); const w = K.tcyl(K.stat, .5, .5, .09, '#b87a3a', v.x, 1.12, v.z, 9); w.rotation.x = Math.PI / 2; w.rotation.z = .4; K.circ(v.x, v.z, .4);
        const mk = new THREE.Mesh(new THREE.RingGeometry(.9, 1.25, 24), new THREE.MeshBasicMaterial({ color: '#ffd070', transparent: true, opacity: .8, depthWrite: false })); mk.rotation.x = -Math.PI / 2; mk.position.set(v.x, .1, v.z); mk.visible = false; K.root.add(mk); AR.marks.push(mk); }
      // the last anchor (one, moved to where it fell) and the pier's wave warning (one, moved from side to side)
      const an = K.dyn(0, 0, 0); tcyl(an, .09, .09, 2.4, '#3a4448', 0, 1.3, 0, 6).rotation.z = .16; box(an, 1.1, .16, .16, '#3a4448', .2, 2.3, 0); for (const s of [-1, 1]) { box(an, .9, .2, .2, '#3a4448', s * .42, .22, 0).rotation.z = -s * .6; cone(an, .2, .4, '#3a4448', s * .82, .52, 0, 4); }
      K.P.bake(an); an.visible = false; AR.anchor = an;
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(3.7, WV.z0 - WV.z1), new THREE.MeshBasicMaterial({ color: '#9fe8e0', transparent: true, opacity: .2, depthWrite: false })); wm.rotation.x = -Math.PI / 2; wm.position.set(1.85, .09, (WV.z0 + WV.z1) / 2); wm.visible = false; wm.renderOrder = 5; K.root.add(wm); WV.mesh = wm;
      K.tick((dt, tt) => {
        waveTick(g, dt);
        const on = AR.sluice; if (AR.marks[0].visible !== on) { AR.marks[0].visible = AR.marks[1].visible = on; }
        if (on) { const s = 1 + Math.sin(tt * 9) * .1; AR.marks[0].scale.setScalar(s); AR.marks[1].scale.setScalar(s); }
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const SH = seedOf(31, false), SH2 = seedOf(SH + 1, false), SH3 = seedOf(SH2 + 1, false);
  C.npc('thaleia', makeVillager(seedOf(12, true)), PT.thaleia, angOf(PT.thaleia, PT.quay));
  if (done('c6_sluice')) st.gate('lock', false);
  if (done('c6_slate') || done('c6_q2')) { if (done('c6_slate')) AR.slate.visible = false; if (done('c6_q2')) AR.ledger.visible = false; }
  WV.on = done('c6_sluice') && !done('c6_slate');

  // ---- the quay: Thaleia will not sail
  await C.beat('c6_port', async () => {
    await C.scene(async () => {
      C.shot(PT.quay, 9, 8, 12, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('יום הליכה לאורך החוף. העוגן שבתוך הגל חקוק מעל שער הנמל, והסערה עומדת מעליו ולא זזה.', "A day's walk down the coast. The anchor inside a wave is cut over the harbour gate, and the storm stands on top of it and does not move.")],
        ['none', L('ספינה אחת קשורה למזח. כל השאר ברחו או טבעו.', 'One ship is tied to the quay. The rest have fled or sunk.')],
      ]);
      C.shot(PT.thaleia, 3.5, 2.6, 5); S.face(p, PT.thaleia);
      await S.talk([
        ['V', L('את הקברניטה? אני צריכה לרדת דרומה. אל האי האחרון.', 'Are you the captain? I need to go south. To the Last Island.')],
        ['thaleia', L('תלאיה. ואף אחד לא מפליג לשם. אבל היום אני גם לא מפליגה לשום מקום אחר.', "Thaleia. And nobody sails there. But today I'm not sailing anywhere else either.")],
        ['thaleia', L('השומר הישן של הנמל התעורר. הוא מציף את בית המכס, והסוורים שלי תקועים מאחורי הסכר.', 'The old harbour warden woke up. It is flooding the customs house, and my dockhands are cut off behind the lock.')],
        ['V', L('הוא מטביע את הרשומות.', "It's drowning the records.")],
        ['thaleia', L('הים זוכר כל ספינה. בני אדם זוכרים את מה ששילמו להם לזכור.', 'The sea remembers every ship. Men remember what they are paid to.')],
        ['V', L('אז תראי לי את הגרסה של הים.', "Then show me the sea's version.")],
        ['thaleia', L('תוציאי לי את האנשים, ואני אקח אותך גם אל סוף העולם. גלגל הסכר בחצר. אני לא עוזבת את הספינה.', "Get my people out and I'll take you to the end of the world. The lock wheel is in the yard. I don't leave my ship.")],
      ]);
    });
  });

  // ---- the lock wheel
  await C.beat('c6_sluice', async () => {
    C.checkpoint('start');
    await C.reach(PT.yard, 5, L('לכי אל חצר הסכר', 'Go to the lock yard'));
    const l = C.lv(0);
    await S.say('V', L('סרטנים. המים העלו אותם עד לכאן.', 'Crabs. The water has brought them all the way up here.'));
    await C.fight([{ type: 'crab', at: PT.yard, dx: -3, dz: -2, level: l }, { type: 'crab', at: PT.yard, dx: 3, dz: -3, level: l }, { type: 'crab', at: PT.yard, dx: 0, dz: -5, level: l, delay: .8 }]);
    await C.use(PT.wheel, L('לסובב את גלגל הסכר', 'Turn the lock wheel'), L('סובבי את גלגל הסכר', 'Turn the lock wheel'));
    await C.scene(async () => {
      C.shot(PT.lock, 6, 5, 9, 1.4); S.sfx('stone_grind'); await S.wait(.9);
      st.gate('lock', false); S.shake(.3); S.sfx('splash');
      await S.talk([
        ['none', L('הגלגל חורק. המים שבתעלה יורדים, וסורגי הסכר שוקעים אל תוך האבן.', 'The wheel groans. The water in the channel drops, and the bars of the lock sink into the stone.')],
        ['none', L('מעבר להם, מזח ארוך. פעמון הנמל מצלצל פעמיים, ואז גל שלם עולה על צד אחד שלו.', 'Beyond them, a long pier. The harbour bell tolls twice, and then a whole wave climbs over one side of it.')],
        ['V', L('פעמיים, ואז המים. פעם ימין, פעם שמאל.', 'Twice, then the water. One side, then the other.')],
      ]);
    });
  });
  WV.on = !done('c6_slate');

  // ---- optional: two dockhands on the side jetties
  let boat = C.flag('boat') || 0;
  C.side('c6_q1', { at: PT.jetty1, label: L('הסירה האחרונה', 'The Last Boat'), cond: () => done('c6_sluice'), run: async () => {
    const h1 = C.npc('c6_h1', makeVillager(SH3), { x: PT.jetty1.x - .6, z: PT.jetty1.z }, 1.57), h2 = C.npc('c6_h2', makeVillager(seedOf(SH3 + 1, true)), { x: PT.jetty2.x + .6, z: PT.jetty2.z }, -1.57);
    await C.scene(async () => { C.shot(PT.jetty1, 3, 2.6, 4.5); await S.talk([
      ['c6_hand', L('אל תתקרבי! הקרשים פה מחזיקים בקושי, ועוד אחת תקועה בצד השני.', "Stay back! These planks are barely holding, and there's another of us stuck on the far side.")],
      ['V', L('יש קו צבוע באמצע המזח. רוץ לאורכו כשהפעמון שותק, ואל תעצור. אני מביאה אותה.', "There's a painted line down the middle of the pier. Run along it when the bell is quiet, and don't stop. I'll fetch her.")],
    ]); });
    C.flag('boat', ++boat);
    S.walk(h1, { x: 0, z: 16 }, 5.5).then(() => C.removeNpc('c6_h1'));
    const t0 = g.time; let late = false;
    S.objective(L('הגיעי אל הסוורת במזח השני', 'Reach the dockhand on the other jetty')); g.markTarget = PT.jetty2;
    await S.until(() => (S.near(PT.jetty2, 3) && !p.dead) || (late = g.time - t0 > 75));
    g.markTarget = null; S.objective(null);
    if (late) { C.removeNpc('c6_h2'); await S.say('none', L('חבל נזרק מהמזח הראשי. תלאיה עזבה את הספינה שלה בכל זאת, ומושכת את הסוורת אל הקרשים.', 'A rope is thrown from the main quay. Thaleia has left her ship after all, and hauls the dockhand up onto the planks.')); return; }
    await C.scene(async () => { C.shot(PT.jetty2, -3, 2.6, 4.5); await S.talk([
      ['c6_hand', L('ספרתי את הפעמון ארבעים פעם. אף אחד לא בא.', 'I counted the bell forty times. Nobody came.')],
      ['V', L('עכשיו באו. על הקו, ובריצה.', 'Somebody has now. On the line, and run.')],
    ]); });
    C.flag('boat', ++boat);
    S.walk(h2, { x: 0, z: 16 }, 5.5).then(() => C.removeNpc('c6_h2'));
  } });

  // ---- the long pier, the customs yard
  await C.beat('c6_storm', async () => {
    C.checkpoint('yard');
    S.toast(L('<b>הפעמון מצלצל פעמיים</b>, ואז גל עולה על הצד המסומן של המזח. עברי לצד השני.', 'The <b>bell tolls twice</b>, then a wave takes the marked side of the pier. Cross to the other side.'), 9000);
    await C.reach(PT.pierMid, 3.5, L('חצי את המזח הארוך', 'Cross the long pier'));
    await S.until(() => !C.busy); // (an errand on the jetties crosses this spot: the story waits its turn)
    await S.say('V', L('הוא לא מנסה להטביע אותי. הוא מנסה להטביע את מה שבקצה.', "It isn't trying to drown me. It's trying to drown what is at the far end."));
    await C.reach(PT.customsIn, 3.5, L('הגיעי אל בית המכס', 'Reach the customs house'));
    await S.until(() => !C.busy);
    C.checkpoint('customsIn');
    const l = C.lv(0);
    C.npc('c6_d1', makeVillager(SH), PT.hand1, 1.2); C.npc('c6_d2', makeVillager(SH2), PT.hand2, 1.5);
    await C.fight([{ type: 'serpent', at: PT.customs, dx: 0, dz: -2, level: l }, { type: 'crab', at: PT.customs, dx: -4, dz: 1, level: l }, { type: 'crab', at: PT.customs, dx: 4, dz: 0, level: l }, { type: 'serpent', at: PT.customs, dx: 2, dz: -5, level: l, delay: 1.2 }]);
    await C.scene(async () => {
      C.shot(PT.hand1, 4, 2.8, 5); S.face(p, PT.hand1);
      await S.talk([
        ['c6_hand', L('תלאיה שלחה אותך? חשבנו שהיא כבר חתכה את החבלים.', "Thaleia sent you? We thought she'd cut her ropes by now.")],
        ['V', L('היא מחכה. הסכר פתוח. לכו לאורך הקו שבאמצע, ורק כשהפעמון שותק.', 'She is waiting. The lock is open. Keep to the line down the middle, and only when the bell is quiet.')],
        ['c6_hand', L('הלבלר עוד בפנים. הוא לא מוכן לעזוב את הלוחות שלו. תיזהרי ממנו: הוא מפחד, ואנשים שמפחדים משקרים.', "The clerk is still inside. He won't leave his tablets. Mind him: he is afraid, and frightened men lie.")],
      ]);
      await g.fade(1, .6); C.removeNpc('c6_d1'); C.removeNpc('c6_d2'); await g.fade(0, .6);
    });
  });
  if (done('c6_storm')) { C.removeNpc('c6_d1'); C.removeNpc('c6_d2'); }
  if (!done('c6_end')) C.npc('c6_clerk', makeScholar(7), PT.clerk, angOf(PT.clerk, PT.customs));

  // ---- optional: the ledger the clerk dropped
  C.side('c6_q2', { at: PT.ledger, label: L('שם במלח', 'A Name in Salt'), cond: () => done('c6_storm'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.ledger, 3, 2.6, 4.2);
      await S.talk([
        ['none', L('פנקס עור ספוג מי ים, שנפל למישהו שרץ. הדיו נמרח, אבל המלח שמר על החריטה שמתחתיו.', 'A leather ledger soaked in sea water, dropped by someone running. The ink has run, but the salt kept the scoring beneath it.')],
        ['none', L('שורה אחרי שורה באותה יד צפופה של לבלר. ורק שורה אחת, של "הנוסע", כתובה ביד אחרת: רחבה, בטוחה, לא ממהרת.', 'Line after line in the same cramped clerk\'s hand. And one line only, "the passenger", is written in another: broad, sure, unhurried.')],
        ['V', L('הוא לא כתב את השורה הזאת. מישהו לקח לו את הקולמוס מהיד.', "He didn't write this line. Someone took the pen out of his hand.")],
        ['none', L('ליד השורה, במקום חתימה של נוסע, טביעת אגודל. גדולה מדי בשביל Roye. היא מכירה את הידיים שלו.', "Beside the line, where a passenger signs, a thumbprint. Too large to be Roye's. She knows his hands.")],
      ]);
    });
    AR.ledger.visible = false; C.flag('salt', 1);
  } });

  // ---- the slate
  await C.beat('c6_slate', async () => {
    C.checkpoint('customsIn');
    await C.use(PT.clerk, L('לדבר עם הלבלר', 'Speak to the clerk'), L('דברי עם הלבלר שבבית המכס', 'Speak to the clerk in the customs house'), 2.8);
    await C.scene(async () => {
      C.shot(PT.clerk, 3.5, 2.5, 4.6); S.face(p, PT.clerk);
      await S.talk([
        ['c6_clerk', L('אין פה מה לראות. הרשומות נרטבו. הכול אבוד.', 'There is nothing to see here. The records are wet. All of it is lost.')],
        ['V', L('לוח ארד עם עוגן בתוך גל. "העברה. יורש חי." מי עבר כאן?', 'A bronze leaf with an anchor inside a wave. "Transfer. Living heir." Who came through here?')],
        ['c6_clerk', L('נוסע. הוא ביקש להפליג. הוא עלה לבד, מרצונו. כך כתוב.', 'A passenger. He asked to sail. He boarded alone, of his own will. So it is written.')],
        ['V', L('איפה כתוב?', 'Written where?')],
        ['c6_clerk', L('...בלוח שעל הדלפק. אבל אני לא נתתי לך אותו.', '...On the slate on the counter. But I did not give it to you.')],
      ]);
    });
    await C.use(PT.slate, L('לקרוא את לוח המשלוחים', 'Read the shipping slate'), L('קראי את הלוח שעל הדלפק', 'Read the slate on the counter'));
    await C.scene(async () => {
      C.shot({ x: PT.slate.x, z: PT.slate.z, y: 1 }, 2.6, 2.4, 3.6, 1.6); S.music('omen');
      await S.talk([
        ['none', L('לוח צפחה, שתי שורות. הראשונה: "נוסע אחד, חי. יעד: לא לרשום. עלה מרצונו." ולידה חותם.', 'A slate, two lines. The first: "One passenger, living. Destination: not to be entered. Boarded willingly." And a seal beside it.')],
        ['none', L('שלושה ראשים של כלב. אבל האוזניים הפוכות, והשעווה חדשה. מישהו העתיק את החותם של השאול, ולא טרח לדייק.', "Three heads of a hound. But the ears are the wrong way round, and the wax is new. Someone copied the seal of the dead and did not trouble to get it right.")],
        ['V', L('הסימן שעל המרכבה. הוא מזויף. האדס אמר אמת.', "The mark on the chariot. It's forged. Hades told the truth.")],
        ['none', L('השורה השנייה ישנה הרבה יותר, חרוטה ולא כתובה: "שלשלאות. משלוח אחד. אל ההר." והתאריך שלצידה הוא מלפני מאתיים שנה.', 'The second line is far older, cut and not written: "Chains. One shipment. To the mountain." And the date beside it is two hundred years gone.')],
        ['none', L('Val מביטה בתאריך זמן רב. Roye סיפר לה פעם, בלילה, סיפור שהתחיל בדיוק שם. היא לא אומרת את זה בקול.', 'Val looks at the date a long time. Roye told her a story once, at night, that began exactly there. She does not say so aloud.')],
        ['c6_clerk', L('הם אמרו שאם הלוח יישאר, השומר יבוא לקחת אותו. והוא בא. עכשיו את מבינה למה רציתי שהכול ייטבע?', 'They said that if the slate stayed, the warden would come for it. And it came. Now do you see why I wanted it all to drown?')],
        ['V', L('מי "הם"?', 'Who are "they"?')],
        ['c6_clerk', L('אנשים של מלך. הם לא אמרו איזה. כששאלתי, הם אמרו שאין לו שם.', 'A king\'s men. They did not say which. When I asked, they said he has no name.')],
      ]);
      if (C.flag('salt')) await S.say('V', L('והשורה של הנוסע לא נכתבה ביד שלך. ראיתי את הפנקס. הוא לא ביקש שום דבר.', "And the passenger's line isn't in your hand. I saw the ledger. He asked for nothing."));
      AR.slate.visible = false;
      await S.say('none', L('היא לוקחת את הלוח. מהמזח נשמע קול של אבן נגררת, ופעמון הנמל מתחיל לצלצל בלי הפסקה.', 'She takes the slate. From the pier comes the sound of stone dragging, and the harbour bell starts ringing and does not stop.'));
    });
    C.flag('forged_transfer_found', 1); WV.on = false;
  });
  WV.on = false;

  // ---- the Tide Warden
  let b = null;
  if (!done('c6_boss')) {
    C.checkpoint('customsIn');
    resetArena(); st.gate('arena', false);
    S.objective(L('צאי אל המזח המוגן', 'Go out onto the warded pier'));
    await S.goTo(PT.bossIn, () => p.pos.z < -47.4 && !p.dead); // (S.goTo: the mark comes back after an errand)
    S.objective(null);
    const valves = VALVE.map((v, i) => g.addInteract({ pos: v, r: 2.6, h: 1.5, kind: 'story', label: L('לסובב את השסתום', 'Turn the valve'), cond: () => st.here() && AR.sluice && !g.cutscene, onUse: () => useValve(i) }));
    let told = false; g.onValve = () => { if (told) return; told = true; S.toast(L('התעלה התרוקנה והשומר <b>עומד על יבש</b>. עכשיו!', 'The channel has drained and the warden <b>stands dry</b>. Now!'), 5000); };
    try {
      b = await C.boss({
        type: 'c6_warden', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 11 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
        hint: L('המים מכסים <b>שתיים משלוש הרצועות</b>: עמדי על השלישית. אחרי העוגן האחרון השרשרת מתוחה, וזה הרגע להכות.', 'The water covers <b>two of the three strips</b>: stand on the third. After the last anchor the chain is taut, and that is the moment to strike.'),
        intro: async (bb) => {
          C.shot({ x: PT.boss.x, z: PT.boss.z, y: 3 }, 4, 3.4, 9, 1.2);
          await S.talk([
            ['none', L('הספינה של תלאיה מתקרבת אל קצה המזח. ואז המים שבין הספינה למזח קמים על רגליהם.', "Thaleia's ship comes round to the pier's end. And then the water between ship and pier gets to its feet.")],
            ['none', L('ארד ירוק, צדפות, עוגן ביד אחת. בחזה שלו, מאחורי סורגים, דולק פנס שמישהו שכח לכבות לפני מאות שנים.', 'Green bronze, barnacles, an anchor in one fist. In its chest, behind bars, burns a lantern somebody forgot to put out centuries ago.')],
            ['V', L('אתה לא שומר על הנמל. אתה שומר על שקר. תן לי לעבור.', "You aren't guarding the harbour. You're guarding a lie. Let me pass.")],
          ]);
          bb.rig.lamp.scale.setScalar(2.4); S.sfx('bell'); await S.wait(.9); bb.rig.lamp.scale.setScalar(1);
          S.toast(L('<b>שלוש רצועות</b> במזח. הפעמון מצלצל פעמיים והים מכסה שתיים מהן: עמדי על זו שלא סומנה.', '<b>Three strips</b> run down the pier. The bell tolls twice and the sea covers two: stand on the unmarked one.'), 8000);
        },
        onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>זרם תחתי:</b> המים מושכים אותך אל השוליים. רוצי אל לב הרצועה היבשה.', '<b>Undertow:</b> the water drags you to the edge. Run for the heart of the dry strip.') : L('<b>פריצת הסכר:</b> חצי אחד מוצף, ואז השני. <b>שסתום דולק</b> מנקז הכול ומשתק את השומר.', '<b>Sluice break:</b> one half floods, then the other. A <b>lit valve</b> drains it all and stalls the warden.'), 7000),
      });
    } finally { for (const it of valves) g.removeInteract(it); g.onValve = null; AR.boss = null; }
    C.story.done.add('c6_boss'); g.autosave();
  }

  // ---- the lantern goes out; south with Thaleia
  await C.beat('c6_end', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      C.shot({ ...at, y: 2.4 }, 4.5, 3.4, 7, 1.4); S.music('fate');
      await S.talk([
        ['none', L('השומר כורע. העוגן נשמט מידו. הפנס שבחזהו מהבהב, ובפעם הראשונה הפעמון שותק.', 'The warden kneels. The anchor slips from its hand. The lantern in its chest flickers, and for the first time the bell is silent.')],
        ['none', L('Val מרימה את הלוח מול הפנס. האור עובר על שתי השורות, לאט, כמו אצבע של מי שלומד לקרוא.', 'Val holds the slate up to the lantern. The light passes over the two lines, slowly, like the finger of someone learning to read.')],
        ['V', L('ציוו עליך להטביע את זה. אבל אתה זוכר כל ספינה. גם את זאת.', 'You were ordered to drown this. But you remember every ship. This one too.')],
        ['none', L('השומר מפנה את ראשו דרומה, אל הים הפתוח, ונשאר כך. אחר כך הפנס כבה, והים לוקח אותו בחזרה בעדינות.', 'The warden turns its head south, to the open sea, and holds there. Then the lantern goes out, and the sea takes it back, gently.')],
      ]);
      if (b) { b.holdDeath = false; b.yielded = false; b.D = { ...b.D, yield: false }; b.die(); }
      await S.wait(1.6);
      const th = C.npc('thaleia', makeVillager(seedOf(12, true)), PT.shipEnd, angOf(PT.shipEnd, p.pos));
      C.shot(PT.shipEnd, -3.5, 2.6, 5); S.face(p, PT.shipEnd);
      const n = C.flag('boat') || 0;
      await S.talk([
        ['thaleia', n >= 2 ? L('כל האנשים שלי על הסיפון. גם השניים מהמזחים הקטנים. את זה אני לא אשכח.', "All my people are aboard. The two from the side jetties as well. I will not forget that.") : L('האנשים שלי על הסיפון. את האחרונים משכתי בעצמי, אבל את פתחת להם את הדרך.', 'My people are aboard. I hauled the last ones in myself, but you opened the way for them.')],
        ['thaleia', L('דרומה הוא הסתכל. אל האי שאף אחד לא מפליג אליו. יש שם מקדש על הצוק, ושומרת אחת שעוד מדליקה בו אור.', 'South, it looked. To the island nobody sails to. There is a sanctuary on its cliff, and one keeper who still lights a lamp there.')],
        ['V', L('האי האחרון. שם יושבת מדוזה.', 'The Last Island. Where Medusa sits.')],
        ['thaleia', L('אומרים שמה שהים זוכר, המראה שלה ראתה. אם מישהו העביר אדם חי דרך הנמל שלי, שם תדעי לאן.', 'They say what the sea remembers, her mirror saw. If someone moved a living man through my harbour, there you will learn where to.')],
        ['V', L('הלוח הזה כתוב לפני מאתיים שנה, תלאיה.', 'This slate was cut two hundred years ago, Thaleia.')],
        ['thaleia', L('אז מישהו מחכה כבר הרבה זמן. עלי. הרוח לא תחזיק לנצח.', 'Then someone has been waiting a long time. Come aboard. This wind will not hold for ever.')],
      ]);
      C.flag('harbor_pass', 1); void th;
      await g.fade(1, 1.4);
      await S.say('none', L('הספינה יוצאת מתחת לסערה אל ים שקט. Val מחזיקה את הלוח על הברכיים כל הלילה, ולא קוראת אותו שוב.', 'The ship slips out from under the storm onto a quiet sea. Val holds the slate on her knees all night, and does not read it again.'));
    });
  });
}

export default { n: 6, title: L('הים שזוכר', 'The Sea That Remembers'), setup, stage, run };
