// Chapter 12: The King Who Would Not Kneel (Roy 25.11, campaign package CH12). From the court of the Erinyes Val walks down
// to Hades' palace. He is not the one who took Roye: he reads the forged order nailed to his own boundary, tries her (a
// trial, not a killing), names the king with no name (DEUCALION, said here for the first time) and lets the coin, the
// thread and the stone open the forbidden way out. Stage: the stair landing, the Hall of Names, the Asphodel court, the
// throne hall (arena, two boundary anchors), the forbidden door.
// Boss: HADES (yields). Phase 1 bident line + boundary rings; phase 2 the Shade Layer (the hall sinks to the realm of shades,
// her blows are muffled until she touches the lit anchor or it lapses); phase 3 the False Decree (a tether to an anchor:
// cut it at the anchor or by striking him, or the King's Sentence follows; two cut anchors and he yields).
// Beats: c12_arrive c12_names c12_court c12_audience c12_boss c12_way c12_end. Optional: c12_q1 (The Names of the Dead),
// c12_q2 (A Seat for Eryx). Flags set: cf_hades_exit_seal, cf_deucalion_named, cf_death_final_rule_known, cf_names_filed,
// cf_eryx_seated. Read (all optional): story.done c9_q1 (Eryx has his name back).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, pivot, animateRig, makeStatue } from '../models.js';
import { makeHades, HADES_SEAT } from '../cast.js';
import { batchRig } from '../rigbatch.js';
import { registerCBoss } from './cboss.js';
import { V3, off, angOf } from './stage.js';

NAMES.dione ||= { n: { he: 'דיונה', en: 'Dione' }, c: '#c8b8f0' };
NAMES.eryx ||= { n: { he: 'אריקס', en: 'Eryx' }, c: '#9fd8d0' };
Object.assign(NAMES, {
  c12_shade: { n: { he: 'צל', en: 'A shade' }, c: '#9fd8d0' },
  c12_hades: { n: { he: 'האדס', en: 'Hades' }, c: '#b07aff' },
});

// ---------------------------------------------------------------- the hall's state: the layer, the two anchors, the tether
const HA = { c: { x: 0, z: -24 }, r: 15, at: [{ x: -10, z: -19 }, { x: 10, z: -29 }], orbs: [], marks: [], layer: 0, layerT: 0, marked: -1, decree: -1, cut: 0, acc: 0, used: -1, first: true, sayT: 0, veil: null, fires: null, tether: null, door: null, doorOpen: false, lampOrb: null };
const SILVER = '#e8f0ff', BLUE = '#6aa8ff', RED = '#ff4a3a';
const cuts = () => (HA.cut & 1) + (HA.cut >> 1 & 1);
function setLayer(g, on, T = 12, at = HA.c, r = HA.r) {
  HA.layer = on ? 1 : 0; HA.layerT = T;
  if (HA.veil) { HA.veil.visible = !!on; HA.veil.position.set(at.x, .1, at.z); HA.veil.scale.setScalar(r / HA.r); }
  if (HA.fires) HA.fires.visible = !!on && at === HA.c;
  if (!on) { for (const m of HA.marks) m.visible = false; HA.marked = -1; }
  g.S.sfx('magic');
}
function orbColor(i) { HA.orbs[i]?.material.color.set(HA.decree === i ? RED : HA.cut >> i & 1 ? SILVER : BLUE); }
function placeTether(b, i) {
  const T = HA.tether, A = HA.at[i], dx = A.x - b.pos.x, dz = A.z - b.pos.z;
  T.position.set(b.pos.x + dx / 2, 2.4, b.pos.z + dz / 2); T.rotation.y = Math.atan2(dx, dz); T.scale.z = Math.hypot(dx, dz);
}
function endDecree() { const i = HA.decree; HA.decree = -1; if (HA.tether) HA.tether.visible = false; if (i >= 0) orbColor(i); }
// the tether cut: the anchor burns clean, he reels; the second one ends the trial
function sever(b) {
  const i = HA.decree; if (i < 0) return;
  HA.cut |= 1 << i; endDecree();
  b.g.fx.spawn(V3(HA.at[i].x, 2.6, HA.at[i].z), 26, { colors: ['#ffffff', SILVER, BLUE], speed: 6, life: .8, gravity: 4 }); b.g.S.sfx('crack');
  b.stun(3);
  if (cuts() >= 2) b.yieldNow();
  else b.g.S.toast(L('<b>עוגן אחד נקי.</b> נשאר עוד אחד.', '<b>One anchor is clean.</b> One more.'), 5000);
}
function resetHall(g) { HA.cut = 0; HA.acc = 0; HA.used = -1; HA.first = true; endDecree(); if (HA.layer) setLayer(g, 0); for (let i = 0; i < 2; i++) orbColor(i); }

// the palace's shades: a pale draped figure with no face (opaque, so it is drawn merged like every villager)
const merged = (r) => { batchRig(r); return r; }; // (people who stand still are merged from their first frame, not when the camera first finds them)
const shade = (tint) => merged(makeStatue(tint, true));
function makeHadesBoss() {
  const r = makeHades(), tk = r.tick;
  r.tick = (rr, dt, st) => { if (st) tk(rr, dt, st); }; // (cboss.js ticks a rig a second time without its state: his tick needs it)
  return r;
}
function setup() {
  registerCBoss('c12_hades', {
    name: L('האדס', 'Hades'), title: L('אדון המתים, שומר הגבול', 'Lord of the Dead, keeper of the boundary'),
    make: makeHadesBoss, animate: (r, dt, st) => { if (!(st.windup > 0)) st.windup = -1; animateRig(r, dt, st); },
    hp: 1150, dmg: 24, speed: 3.3, radius: 1.05, height: 4.7, keep: 4.6, color: '#2a2436', splash: ['#ffffff', '#b07aff', '#6aa8ff'],
    leash: { x: HA.c.x, z: HA.c.z, r: 10.5 }, yield: true, gap: 1.1, firstWait: 2.4,
    phases: [
      { hp: 1, attacks: ['bident', 'rings'] },
      { hp: .7, attacks: ['bident', 'rings', 'layer'] },
      { hp: .35, attacks: ['bident', 'rings', 'layer', 'decree'], onEnter: (b) => { b.cd.decree = 0; } },
    ],
    attacks: {
      // Bident Line: the bident goes up, a long blue line; step across it
      bident: { wind: 1.4, rec: 2, min: 3, max: 40, weight: 2, shapes: [{ t: 'lane', len: 15, w: 2.3, track: .6 }], mul: 1.2, vuln: 1.5, fx: ['#ffffff', '#b07aff', '#6aa8ff'] },
      // Boundary Ring: two rings with a gap between them; stand at his feet, in the gap, or beyond
      rings: { wind: 1.7, rec: 2, max: 14, shapes: [{ t: 'ring', r0: 3.4, r1: 6.6 }, { t: 'ring', r0: 8.8, r1: 12.2 }], mul: 1, sfxWind: 'glyph', fx: ['#ffffff', '#6aa8ff', '#3a4a8a'] },
      // Shade Layer: the hall sinks to the realm of shades; one anchor is lit, touching it pulls the hall back and staggers him
      layer: { wind: 2.3, rec: 2.5, cd: 22, noHit: true, shake: 0, sfxWind: 'glyph', sfxHit: 'magic', shapes: () => [], can: (b) => !HA.layer && HA.decree < 0 && !(b.phase === 2 && b.hp < b.maxHp * .08), // (held at the floor: only decrees are left to answer)
        begin: (b, A) => { if (HA.first) A.rec = 5.5; b.say(L('שכבת הצללים', 'The Shade Layer'), 'miss'); }, // (the first time he lets her look)
        strike: (b) => { setLayer(b.g, 1, HA.first ? 10 : 14); HA.first = false; HA.marked = b.rnd() < .5 ? 0 : 1; HA.marks[HA.marked].visible = true; } },
      // False Decree: a tether to an anchor that is not yet clean; cut it there, or strike him hard enough, before the count ends
      decree: { wind: 5, rec: .8, cd: 12, weight: 3, noHit: true, shake: 0, sfxWind: 'stone_grind', sfxHit: 'boss_roar', shapes: () => [], can: () => cuts() < 2 && !HA.layer,
        begin: (b) => { const i = HA.cut & 1 ? 1 : HA.cut & 2 ? 0 : b.rnd() < .5 ? 0 : 1; HA.decree = i; HA.acc = 0; orbColor(i); placeTether(b, i); HA.tether.visible = true; b.say(L('צו מזויף!', 'A false decree!')); },
        step: (b, A, dt, k) => { if (k < 1 && HA.decree >= 0) { placeTether(b, HA.decree); if (HA.acc > b.maxHp * .05) sever(b); } },
        strike: (b) => { endDecree(); setLayer(b.g, 1, 9); HA.marked = b.rnd() < .5 ? 0 : 1; HA.marks[HA.marked].visible = true; },
        end: (b) => { if (!b.yielded) b.begin('sentence'); } },
      // King's Sentence (after a decree that stood): front and back at once, his flanks are safe; then a thrust
      sentence: { wind: 2, rec: .5, shapes: [{ t: 'sector', r: 13, half: 1 }, { t: 'sector', r: 13, half: 1, back: true }], mul: 1.1, fx: ['#ffffff', '#b07aff', '#6aa8ff'], end: (b) => { if (!b.yielded) b.begin('thrust'); } },
      thrust: { wind: 1.1, rec: 2.6, shapes: [{ t: 'lane', len: 15, w: 2.3, track: .7 }], mul: 1.2, vuln: 2.2, fx: ['#ffffff', '#b07aff', '#6aa8ff'] },
    },
    onUpdate(b, dt) {
      if (HA.layer && (HA.layerT -= dt) <= 0) setLayer(b.g, 0);
      if (HA.used >= 0) {
        const i = HA.used; HA.used = -1;
        if (HA.decree === i) sever(b);
        else if (HA.layer && HA.marked === i) { setLayer(b.g, 0); b.stun(2.5); }
      }
    },
    // in the shade layer her blows pass through a shadow; in the last phase the false order holds him up until both anchors are clean
    onDamage(b, amount) {
      if (HA.decree >= 0) HA.acc += amount;
      let k = HA.layer ? .4 : 1;
      if (b.phase === 2 && cuts() < 2) {
        const room = b.hp - b.maxHp * .06, v = b.vuln > 0 ? (b.D.vulnMul || 1.3) : 1;
        if (amount * k * v > room) { k = Math.max(0, room) / ((amount || 1) * v); if (b.g.time > HA.sayT) { HA.sayT = b.g.time + 3; b.say(L('הצו המזויף מחזיק אותו', 'The false order holds him'), 'miss'); } }
      }
      return k;
    },
    onYield: (b) => { endDecree(); if (HA.layer) setLayer(b.g, 0); },
  });
}

// ---------------------------------------------------------------- the stage
const DOOR = { x: -30.1, z: -39.2 }, DDIR = Math.atan2(-11, -6); // the forbidden door, and the way the corridor runs to it
const PT = {
  start: { x: 0, z: 46, face: Math.PI }, hallIn: { x: 0, z: 25 }, hall: { x: 0, z: 16 }, dione: { x: -4, z: 19.5 }, ledger: { x: -5.4, z: 21 },
  shard1: { x: 7.5, z: 22.5 }, shard2: { x: -6.5, z: 8.5 }, idle1: { x: 5.5, z: 11 }, idle2: { x: 7.2, z: 18.5 },
  courtIn: { x: -17.5, z: 17.8 }, court: { x: -23, z: 19 }, lamp: { x: -25.8, z: 20.6 }, tablet: { x: -24.6, z: 21.6 },
  eryx: { x: 16.5, z: 13.4 }, bench: { x: 20.6, z: 11.2 },
  door1: { x: 0, z: 2 }, bossIn: { x: 0, z: -12 }, audience: { x: 0, z: -27.5 }, throne: { x: 0, z: -35.5 }, boss: { x: 0, z: -33.4 },
  way: { x: -20.5, z: -33.6 }, sockets: { x: -28.2, z: -38.2 }, door: { x: DOOR.x + .9, z: DOOR.z + .5 },
};
function anchorPost(K, x, z, tall = 3.4) {
  K.tcyl(K.stat, .7, .85, .3, '#23243a', x, .15, z, 8); const m = K.box(K.stat, .55, tall, .55, '#2c2e48', x, .3 + tall / 2, z); m.castShadow = true; m.rotation.y = .785;
  K.box(K.stat, .8, .12, .8, '#aab4d0', x, .36 + tall, z).rotation.y = .785; K.circ(x, z, .7);
  const orb = ball(K.root, .34, BLUE, x, tall + .95, z, 1, { basic: true, noShadow: true }); orb.material = orb.material.clone(); orb.userData.dynamic = true;
  return orb;
}
function stage() {
  return {
    name: L('ארמון האדס', "Hades' Palace"), points: PT, music: 'dread', surface: 'stone', seed: 12, edge: 'drop', dropH: 9, drone: .5,
    shapes: [{ c: [0, 46], r: 5 }, { a: [0, 42], b: [0, 27], w: 3.4 }, { c: [0, 16], r: 11.5 },
      { a: [-10, 16], b: [-19, 18], w: 2.8 }, { c: [-23, 19], r: 6.5 }, { a: [10, 15], b: [16, 13], w: 2.6 }, { c: [19, 12], r: 4.6 },
      { a: [0, 5], b: [0, -10], w: 3.2 }, { c: [HA.c.x, HA.c.z], r: HA.r }, { a: [-12, -29], b: [-23, -35], w: 2.6 }, { c: [-27, -37.5], r: 5 }],
    gates: { arena: { a: [-3.5, -7], b: [3.5, -7], color: '#8a94b8', closed: true }, way: { a: [-15.4, -34.3], b: [-18.3, -29], color: '#8a94b8', closed: true } },
    water: { y: -3.2, color: '#0c1638', opacity: .92 },
    sky: { sun: '#eef0ff', sunI: 1.1, sky: '#b4bcdc', ground: '#55586e', hemiI: 2.4, fog: '#262c50', night: .14, fogNear: 24, fogFar: 96 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .5 ? '#2a2d44' : '#33374f';
      const ra = Math.hypot(x - HA.c.x, z - HA.c.z);
      if (ra < HA.r + .4) return ra > HA.r - 1 ? '#aab4d0' : ra < 2.2 ? '#8a94c8' : (Math.floor(ra / 2.1) & 1) ? '#6e7290' : '#434764'; // the throne hall: rings of black marble, a silver rim
      if (Math.hypot(x + 23, z - 19) < 6.9) return h < .25 ? '#8a8e98' : h < .6 ? '#767a86' : '#6a6e7c'; // the Asphodel court: ash-grey ground
      if (d > -.7) return '#8a94b8'; // a silver edge to every walk
      return (Math.floor(x / 1.6) + Math.floor(z / 1.6)) & 1 ? '#74788e' : '#484c64';
    },
    build(K) {
      const C1 = '#5a5e80', C2 = '#aab4d0', F = '#7ab0ff';
      // the stair landing and the colonnade
      for (let i = 0; i < 5; i++) K.slab(0, 49.6 - i * .01, 7 - i * 1.1, .5, .3 + i * .3, '#2c2f48'); // the foot of the long stair (it climbs away behind her)
      for (let z = 40; z >= 28; z -= 4) for (const s of [-1, 1]) K.column(s * 2.9, z, 5, C1);
      K.brazier(-3.4, 44, F); K.brazier(3.4, 44, F);
      // the Hall of Names: benches for the named, the ledger on its lectern, shelves of name tablets
      for (const [x, z, r] of [[5.5, 12.4, .5], [8.2, 17.4, 1.2], [-7.5, 12, -.6], [3.2, 23.6, 1.5]]) { K.slab(x, z, 2.6, .7, .5, '#4a4e6a', r); K.circ(x, z, .8); }
      K.box(K.stat, .9, 1.1, .6, '#2c2e48', PT.ledger.x - .9, .55, PT.ledger.z + .9).rotation.y = .7; K.box(K.stat, 1, .08, .7, '#d8d2c2', PT.ledger.x - .9, 1.16, PT.ledger.z + .9).rotation.set(.25, .7, 0); K.circ(PT.ledger.x - .9, PT.ledger.z + .9, .7);
      for (let i = 0; i < 7; i++) { const a = 3.5 + i * .33, x = Math.sin(a) * 10.6, z = 16 + Math.cos(a) * 10.6; const m = K.box(K.stat, 1.9, 3.2, .5, '#2a2c44', x, 1.6, z); m.rotation.y = a; m.castShadow = true; for (let j = 0; j < 3; j++) K.box(K.stat, 1.6, .1, .56, j % 2 ? '#c8c0a8' : '#8a94b8', x, .8 + j * .9, z).rotation.y = a; K.circ(x, z, .9); }
      K.brazier(-8, 22.5, F); K.brazier(8.6, 9.6, F); K.column(-3.9, 6.2, 5, C1); K.column(3.9, 6.2, 5, C1);
      for (const [x, z] of [[PT.shard1.x, PT.shard1.z], [PT.shard2.x, PT.shard2.z]]) K.box(K.stat, .34, .05, .26, '#c8a070', x + .3, .03, z + .2).rotation.y = x;
      // the Asphodel court: grey flowers, a boundary lamp burning the wrong colour, the tablet nailed to its foot
      for (let i = 0; i < 26; i++) { const a = K.R() * 6.283, r = 1.2 + K.R() * 4.6, x = -23 + Math.sin(a) * r, z = 19 + Math.cos(a) * r; K.tcyl(K.stat, .02, .02, .5, '#7a8478', x, .25, z, 4); K.ball(K.stat, .1, i % 3 ? '#d8dce0' : '#b8c0d0', x, .55, z, 0); }
      HA.lampOrb = anchorPost(K, PT.lamp.x, PT.lamp.z, 2.6); HA.lampOrb.material.color.set(RED);
      K.box(K.stat, .5, .66, .06, '#b08a4a', PT.tablet.x - .5, .6, PT.tablet.z - .5).rotation.set(-.3, .8, 0);
      K.brazier(-27.5, 15.5, F); K.rock(-19.5, 23.6, .8, '#3a3e52'); K.rock(-28, 22.6, .6, '#3a3e52');
      // the bench alcove
      K.slab(PT.bench.x + .9, PT.bench.z - .7, 2.4, .7, .5, '#4a4e6a', .6); K.circ(PT.bench.x + .9, PT.bench.z - .7, .8); K.column(21.8, 14.6, 4, C1, { broken: true }); K.brazier(16.4, 9.6, F);
      // the throne hall: columns round the far half, blue braziers, the throne built to his seat, the two boundary anchors
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, sx = Math.sin(a), cz = Math.cos(a); if (sx + cz > .2 || Math.abs(a - 4.3) < .32) continue; K.column(HA.c.x + sx * 14, HA.c.z + cz * 14, 6.5, C1, { r: .5 }); }
      for (const [x, z] of [[-6.5, -11.5], [6.5, -11.5], [-5.2, -36.4], [5.2, -36.4]]) K.brazier(x, z, F, { r: 15, i: 2.4 });
      const HS = HADES_SEAT, th = pivot(K.stat, PT.throne.x, 0, PT.throne.z); th.scale.setScalar(HS.scale);
      const [az0, az1] = HS.armZ, azc = (az0 + az1) / 2, ad = az1 - az0, BZ = az0 - .1, BAS = '#20202e', BAS2 = '#2e3048';
      box(th, HS.armX * 2 - .1, HS.seat, ad, BAS, 0, HS.seat / 2, azc); box(th, HS.armX * 2 - .2, .06, ad - .08, '#3a2a60', 0, HS.seat + .02, azc + .03);
      box(th, HS.armX * 2 + .34, 3.2, .26, BAS, 0, 1.6, BZ - .13).castShadow = true; box(th, HS.armX * 2 - .1, 1.7, .03, '#3a3e6a', 0, 1.3, BZ + .01);
      for (const sx of [-1, 1]) { box(th, .22, HS.armY, ad, BAS, sx * HS.armX, HS.armY / 2, azc); box(th, .28, .06, ad + .08, C2, sx * HS.armX, HS.armY + .02, azc); box(th, .3, 3.7, .3, BAS2, sx * (HS.armX + .33), 1.85, BZ - .12); cone(th, .2, .6, C2, sx * (HS.armX + .33), 4, BZ - .12, 4); }
      for (let i = 0; i < 5; i++) { const h = .55 - Math.abs(i - 2) * .1; cone(th, .09, h, C2, (i - 2) * .26, 3.2 + h / 2, BZ - .12, 4); }
      K.boxCol(PT.throne.x, PT.throne.z - .5, 1.5, 1.2); K.slab(PT.throne.x, PT.throne.z + 1.2, 5.4, 4.4, .06, '#3a2a60');
      K.lamp(PT.throne.x, 6.5, PT.throne.z + 1.5, '#b07aff', 9, 1.5);
      HA.orbs = HA.at.map((A) => anchorPost(K, A.x, A.z));
      HA.marks = HA.at.map((A) => { const m = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.6, 28), new THREE.MeshBasicMaterial({ color: SILVER, transparent: true, opacity: .8, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(A.x, .14, A.z); m.visible = false; K.root.add(m); return m; });
      // the two layers: a blue veil over the floor and blue fire round the rim (shown only in the shade layer), the decree's tether
      HA.veil = new THREE.Mesh(new THREE.CircleGeometry(HA.r, 40), new THREE.MeshBasicMaterial({ color: '#3a6aff', transparent: true, opacity: .2, depthWrite: false })); HA.veil.rotation.x = -Math.PI / 2; HA.veil.visible = false; HA.veil.renderOrder = 2; K.root.add(HA.veil);
      HA.fires = K.dyn(HA.c.x, 0, HA.c.z); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + .2; cone(HA.fires, .34, 1.5, '#6a9aff', Math.sin(a) * 12.6, .75, Math.cos(a) * 12.6, 5, { basic: true, noShadow: true }); } K.P.bake(HA.fires); HA.fires.visible = false;
      HA.tether = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 1), new THREE.MeshBasicMaterial({ color: RED })); HA.tether.visible = false; K.root.add(HA.tether);
      // the forbidden door: two pillars and a lintel with nothing behind them but dark, a slab that sinks when it opens, three hollows in the sill
      const dg = pivot(K.stat, DOOR.x, 0, DOOR.z); dg.rotation.y = DDIR;
      for (const s of [-1, 1]) { box(dg, .7, 5, .7, '#23243a', s * 1.5, 2.5, 0).castShadow = true; box(dg, .8, .14, .8, C2, s * 1.5, 5.07, 0); }
      box(dg, 4.2, .6, .8, '#23243a', 0, 5.44, 0); box(dg, 3.2, .16, 1.2, C2, 0, .08, -.9);
      for (let i = 0; i < 3; i++) tcyl(dg, .16, .16, .04, '#23243a', (i - 1) * .8, .18, -.9, 8);
      const slab = K.dyn(DOOR.x, 0, DOOR.z); slab.rotation.y = DDIR; box(slab, 2.3, 4.9, .3, '#0e1020', 0, 2.45, 0); box(slab, .08, 4.4, .34, C2, 0, 2.45, 0); K.P.bake(slab); HA.door = slab;
      K.circ(DOOR.x, DOOR.z, 1.9); K.brazier(-30.6, -35.2, F);
      K.tick((dt, tt) => {
        if (HA.marked >= 0) HA.marks[HA.marked].scale.setScalar(1 + Math.sin(tt * 8) * .08);
        if (HA.layer) HA.veil.material.opacity = .18 + Math.sin(tt * 2.2) * .04;
        if (HA.doorOpen && slab.position.y > -5.2) slab.position.y = Math.max(-5.2, slab.position.y - dt * 1.3);
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const hollow = (at, n, l, d = 0) => { const out = []; for (let i = 0; i < n; i++) out.push({ type: i % 3 === 2 ? 'shade' : 'lostsoul', at, dx: Math.sin(i * 2.4) * 2.6, dz: Math.cos(i * 2.4) * 2.6, level: l, delay: d + i * .5 }); return out; };
  C.npc('dione', shade('#c8b8f0'), PT.dione, angOf(PT.dione, PT.hallIn));
  C.npc('c12_idle1', shade('#8ac8d0'), PT.idle1, 2.4); C.npc('c12_idle2', shade('#a8d0c8'), PT.idle2, -1.9);
  const named = C.flag('eryx') === 1 || done('c9_q1'), EK = named ? 'eryx' : 'c12_shade';
  const ery = C.npc(EK, shade('#9adad6'), done('c12_q2') ? PT.bench : PT.eryx, done('c12_q2') ? 3.6 : angOf(PT.eryx, PT.hall));
  let hadesN = null;
  const seat = () => { hadesN = C.npc('hades', merged(makeHades({ seated: true })), PT.throne, 0); st.gate('arena', false); }; // (his hall opens when the night's count is done)
  if (!done('c12_boss')) { if (done('c12_court')) seat(); }
  else if (!done('c12_way')) hadesN = C.npc('hades', merged(makeHades()), PT.boss, 0);
  if (done('c12_court')) HA.lampOrb.material.color.set(BLUE);
  if (done('c12_boss')) st.gate('arena', false);
  if (done('c12_way')) st.gate('way', false);
  if (done('c12_door')) { HA.doorOpen = true; HA.door.position.y = -5.2; }

  // ---- down the long stair
  await C.beat('c12_arrive', async () => {
    await C.scene(async () => {
      C.shot(PT.start, 6, 5, 9, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('מאולם הדין של האריניות יורד גרם מדרגות אחד, ארוך, אל ארמון שמעולם לא ננעל.', 'From the court of the Erinyes one long stair goes down, to a palace that has never been locked.')],
        ['V', L('בפעם הקודמת נכנסתי לכאן עם להב שלוף. הפעם אני באה עם תיק.', 'Last time I walked in here with a blade drawn. This time I come with a case.')],
        ['V', L('בית דין שלם לא הצליח לזמן מלך בלי שם. נראה מה יגיד מי שמחזיק את כל השמות.', "A whole court could not summon a king with no name. Let's hear the one who keeps every name.")],
      ]);
    });
    await C.reach(PT.hallIn, 4, L('רדי אל היכל השמות', 'Go down to the Hall of Names'));
  });

  // ---- the Hall of Names: Dione, and what comes back from the Asphodel court
  await C.beat('c12_names', async () => {
    C.checkpoint('hallIn');
    await C.use(PT.dione, L('לדבר עם דיונה', 'Speak to Dione'), L('דברי עם דיונה', 'Speak to Dione'));
    await C.scene(async () => {
      C.shot(PT.dione, 3.6, 2.8, 5.2); S.face(p, PT.dione);
      await S.talk([
        ['none', L('היכל השמות. צללים יושבים על ספסלי אבן ומחכים שמישהו יקרא להם. אף אחד לא מדבר בקול.', 'The Hall of Names. Shades sit on stone benches, waiting to be called. No one raises a voice.')],
        ['dione', L('הוא יודע שאת כאן. הוא ידע ברגע שהמדרגה הראשונה הרגישה משקל.', "He knows you're here. He knew the moment the first step felt weight.")],
        ['dione', L('אבל האולם שלו סגור עד שהספירה של הלילה תסתיים. והלילה חסרים לו שמות.', "But his hall stays shut until tonight's count is done. And tonight he is short of names.")],
        ['V', L('חסרים?', 'Short?')],
        ['dione', L('צללים חוזרים מחצר האספודל ריקים. בלי אור, בלי שם. הם תוקפים כל מי שעוד נושא אחד.', 'Shades come back from the Asphodel court hollow. No light, no name. They go for anyone who still carries one.')],
        ['dione', L('לי יש רק שם אחד, ואני צריכה אותו. לך יש להב.', 'I have only the one name, and I need it. You have a blade.')],
        ['V', L('איפה החצר?', 'Where is the court?')],
        ['dione', L('מערבה, מעבר למדפים. תסתכלי על המנורה שבאמצע. היא בוערת בצבע הלא נכון.', 'West, past the shelves. Look at the lamp in the middle of it. It burns the wrong colour.')],
      ]);
    });
  });

  // ---- optional: two names back in the book, and a seat for a shade
  C.side('c12_q1', { at: PT.ledger, label: L('דיונה: שמות המתים', 'Dione: The Names of the Dead'), cond: () => done('c12_names'), run: async () => {
    await C.scene(async () => { await S.talk([
      ['dione', L('שני שמות נפלו מהספר כשהריקים עברו כאן. לוחיות חרס קטנות, איפשהו על הרצפה.', 'Two names fell out of the book when the hollow ones came through. Small clay tags, somewhere on this floor.')],
      ['dione', L('אם תמצאי אותן, אכתוב אותן מחדש. בלי שם בספר, אף אחד לא מחכה לך כאן.', 'Find them and I will write them in again. With no name in the book, no one here is waiting for you.')],
    ]); });
    await C.use(PT.shard1, L('להרים את לוחית החרס', 'Pick up the clay tag'), L('מצאי את שתי לוחיות השמות בהיכל', 'Find the two name tags in the hall'));
    await S.say('none', L('לוחית חרס סדוקה: "קלייטו. אורגת."', 'A cracked clay tag: "KLEITO. WEAVER."'));
    await C.use(PT.shard2, L('להרים את לוחית החרס', 'Pick up the clay tag'), L('מצאי את לוחית השם השנייה', 'Find the second name tag'));
    await S.say('none', L('לוחית שנייה, כמעט חלקה משחיקה: "תרון. שומר גשר."', 'A second tag, worn almost smooth: "THERON. BRIDGE KEEPER."'));
    await C.use(PT.ledger, L('לתת לדיונה את השמות', 'Give Dione the names'), L('החזירי את השמות לדיונה', 'Bring the names back to Dione'));
    await C.scene(async () => {
      C.shot(PT.ledger, 3, 2.6, 4.6);
      await S.talk([
        ['dione', L('קלייטו. תרון.', 'Kleito. Theron.')],
        ['none', L('היא כותבת לאט. שני צללים על הספסל הרחוק מרימים את הראש, כאילו מישהו קרא להם מחדר אחר.', 'She writes slowly. Two shades on the far bench lift their heads, as if called from another room.')],
        ['dione', L('עכשיו שוב מחכים להם. זה כל מה שספר יכול לעשות.', 'Now someone is waiting for them again. That is all a book can do.')],
      ]);
    });
    C.flag('names_filed', 1);
  } });
  C.side('c12_q2', { at: PT.eryx, label: L('מקום לשבת', 'A Seat for Eryx'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.eryx, 3, 2.6, 4.6); S.face(p, PT.eryx);
      if (named) await S.talk([
        ['eryx', L('את. מהרציף. את החזרת לי את האסימון.', 'You. From the dock. You brought my token back.')],
        ['eryx', L('קוראים לי אריקס. אני עדיין מתאמן להגיד את זה.', "My name is Eryx. I'm still practising saying it.")],
        ['eryx', L('הספסלים כאן הם למי שיש לו שם. אני לא בטוח שכבר מותר לי.', "The benches here are for those with names. I'm not sure I'm allowed yet.")],
        ['V', L('יש לך שם, אריקס. בוא.', 'You have a name, Eryx. Come.')],
      ]);
      else await S.talk([
        ['c12_shade', L('אני עומד כאן מאז שאני זוכר. הספסלים הם למי שיש לו שם.', "I've stood here as long as I remember. The benches are for those with names.")],
        ['V', L('ומה אתה כן זוכר?', 'And what do you remember?')],
        ['c12_shade', L('ידיים. הייתי עושה משהו בידיים. בצק, אולי. היה חם.', 'Hands. I did something with my hands. Dough, maybe. It was warm.')],
        ['V', L('אופה. זה מספיק בשביל ספסל. בוא.', "A baker. That's enough for a bench. Come.")],
      ]);
    });
    S.objective(L('לווי אותו אל הספסל', 'Walk him to the bench'));
    S.walk(ery, PT.bench, 2.4);
    await S.reach(PT.bench, 3);
    await C.scene(async () => {
      C.shot(PT.bench, 3, 2.4, 4.4); S.face(ery, p.pos);
      await S.talk([
        ['none', L('הוא מתיישב בזהירות, כמו מי שמצפה שיגידו לו לקום.', 'He sits down carefully, like someone expecting to be told to get up.')],
        [EK, L('מכאן רואים את דלת האולם. טוב לדעת שמאחוריה מישהו מקשיב.', "You can see the hall door from here. It's good to know someone behind it listens.")],
      ]);
    });
    C.flag('eryx_seated', named ? 1 : 2);
  } });

  // ---- the Asphodel court: the hollow ones, the two layers (taught with a lamp that harms no one), the nailed order
  await C.beat('c12_court', async () => {
    C.checkpoint('hallIn');
    await C.reach(PT.courtIn, 3.5, L('לכי מערבה, אל חצר האספודל', 'Go west, to the Asphodel court'));
    const l = C.lv(0);
    await S.say('V', L('פרחים אפורים, ומנורה אדומה. ומשהו שזז בלי לזוז.', 'Grey flowers, and a red lamp. And something moving without moving.'));
    await C.fight(hollow(PT.court, 3, l));
    await C.use(PT.lamp, L('לגעת במנורת הגבול', 'Touch the boundary lamp'), L('בחני את המנורה שבלב החצר', 'Look at the lamp in the heart of the court'));
    setLayer(g, 1, 1e9, PT.court, 6.5);
    await C.scene(async () => {
      C.shot(PT.court, 6, 6, 8, 1.3);
      await S.talk([
        ['none', L('החצר נצבעת כחול. אותה רצפה, אותם פרחים, אבל עכשיו רואים את מי שעמד כאן כל הזמן.', 'The court turns blue. The same floor, the same flowers, but now she sees who was standing here all along.')],
        ['V', L('שתי חצרות באותו מקום. אחת של חיים, אחת של צללים.', 'Two courts in one place. One for the living, one for the shades.')],
      ]);
    });
    await C.fight(hollow(PT.court, 4, l, .3));
    await C.use(PT.lamp, L('לגעת שוב במנורה', 'Touch the lamp again'), L('החזירי את החצר: געי שוב במנורה', 'Bring the court back: touch the lamp again'));
    setLayer(g, 0);
    S.toast(L('<b>שכבת הצללים:</b> כשהרצפה כחולה, המכות שלך נחלשות. געי ב<b>עוגן המואר</b> כדי להחזיר את האולם.', '<b>The Shade Layer:</b> while the floor is blue your blows are muffled. Touch the <b>lit anchor</b> to bring the hall back.'), 9000);
    await C.use(PT.tablet, L('לקרוא את הלוח הממוסמר', 'Read the nailed tablet'), L('קראי את הלוח שלרגלי המנורה', "Read the tablet at the lamp's foot"));
    await C.scene(async () => {
      C.shot(PT.tablet, 2.6, 2.4, 4);
      await S.talk([
        ['none', L('לוח ארד: "בצו האולימפוס: אור המתים שלא נקראו בשמם יועבר לשמירה." מתחתיו חותם של שלושה ראשים.', 'A bronze tablet: "BY ORDER OF OLYMPUS: THE LIGHT OF THE UNNAMED DEAD IS TRANSFERRED FOR SAFEKEEPING." Beneath it, a seal of three heads.')],
        ['V', L('אותו חותם. על המרכבה. על השעווה של השליח.', "The same seal. On the chariot. On the courier's wax.")],
        ['V', L('ושוב המילה הזאת. "העברה".', 'And that word again. "Transfer."')],
        ['none', L('בחותם, לכלב יש קולר. לכלב של האדס מעולם לא היה קולר, עד שמישהו שם לו אחד.', 'On the seal, the hound wears a collar. Hades\' hound never wore one, until someone put one on him.')],
        ['V', L('מי שחרט את זה מעולם לא ראה את קרברוס חופשי. זה לא החותם של האדס. זה ציור שלו.', 'Whoever cut this never saw Cerberus free. This is not Hades\' seal. It is a drawing of it.')],
        ['none', L('Val עוקרת את הלוח מהמסמרים. המנורה מהבהבת, ונרגעת לכחול.', 'Val tears the tablet off its nails. The lamp flickers, and settles to blue.')],
      ]);
      HA.lampOrb.material.color.set(BLUE); S.sfx('crack');
    });
  });

  // ---- the audience
  await C.beat('c12_audience', async () => {
    C.checkpoint('hall');
    if (!hadesN) seat();
    await S.say('none', L('מהיכל השמות נשמע צליל אחד, נמוך. הספירה הסתיימה, וסורגי אולם הכס יורדים.', 'One low note sounds from the Hall of Names. The count is done, and the bars of the throne hall go down.'));
    await C.reach(PT.audience, 4, L('היכנסי אל אולם הכס', 'Enter the throne hall'));
    await C.scene(async () => {
      C.shot({ x: PT.throne.x, z: PT.throne.z, y: 2.6 }, 4.5, 2.2, 10, 1.2); S.face(p, PT.throne);
      await S.wait(3.2); // (the throne, held a moment before anyone speaks)
      await S.talk([
        ['none', L('אולם הכס. שיש שחור, אש כחולה, והשקט של מקום שאף אחד בו לא ממהר.', 'The throne hall. Black marble, blue fire, and the quiet of a place where no one is ever in a hurry.')],
        ['hades', L('את שוב. הפעם דפקת.', 'You again. This time you knocked.')],
        ['V', L('הפעם הבאתי ראיות.', 'This time I brought evidence.')],
        ['hades', L('האריניות שלחו לי את התיק. גנבת אש, הסתרה, אי ציות. ונאשם שהן לא מצליחות לזמן.', 'The Erinyes sent me the case. Theft of fire, concealment, disobedience. And a defendant they cannot summon.')],
        ['none', L('Val מניחה על המדרגה את לוח הארד מהחצר. האדס מביט בחותם זמן רב.', 'Val sets the bronze tablet from the court on the step. Hades looks at the seal for a long time.')],
        ['hades', L('שלושה ראשים וקולר. מישהו זייף את הכלב שלי, ואת היד של האולימפוס מעליו.', 'Three heads and a collar. Someone forged my hound, and the hand of Olympus above it.')],
        ['hades', L('שמעתי שהורדת ממנו את הקולר. הוא ישן בלילות. ואת המקל הוא לא נותן לאף אחד.', 'I hear you took the collar off him. He sleeps at night now. And the stick he gives up to no one.')],
        ['V', L('למעלה אומרים שבעלי מת. שאין לי את מי לחפש.', 'Up there they say my husband is dead. That there is no one left to look for.')],
        ['hades', L('אז הם משקרים, או טועים. כל מת עובר אצלי בספר. Roye, שאת טבעתו את נושאת, לא כתוב בו.', 'Then they lie, or they are wrong. Every one of the dead passes through my book. Roye, whose ring you carry, is not in it.')],
        ['hades', L('הוא חי. מוחזק בדרך שעוברת מתחת לממלכה שלי ואינה שלי. כלא של חיים, בתוך בית של מתים.', 'He lives. Held on a road that runs under my kingdom and is not mine. A prison for the living, inside a house of the dead.')],
        ['V', L('אז תן לי לעבור.', 'Then let me through.')],
        ['hades', L('יש דרך אחת החוצה שאינה עוברת בנהר. היא אסורה. גם לי.', 'There is one way out that does not cross the river. It is forbidden. Even to me.')],
        ['hades', L('אני חייב לך. אבל חוב אינו חוק. מי שיוצאת בדרך ההיא עלולה למשוך מתים אחריה.', 'I owe you. But a debt is not a law. Whoever walks out that way may draw the dead after her.')],
        ['hades', L('והצו המזויף יושב על עוגני הגבול שלי. מלך אינו מכה בחותם שנראה כמו שלו. יד חיה יכולה.', 'And the false order sits on my boundary anchors. A king does not strike a seal that looks like his own. A living hand can.')],
        ['hades', L('זה המשפט שלך: אני אכה, העוגנים יתעוררו, ואת תנתקי מהם את השקר. בלי לקרוע את הגבול.', 'This is your trial: I strike, the anchors wake, and you cut the lie out of them. Without tearing the boundary.')],
        ['V', L('ואם אצליח?', 'And if I do?')],
        ['hades', L('אתן לך את הדרך. ואת השם שבית הדין לא הצליח לקרוא.', 'I give you the way. And the name the court could not call.')],
        ['hades', L('כשתהיי מוכנה, גשי אל הכס.', 'When you are ready, come up to the throne.')],
      ]);
    });
  });

  // ---- Hades
  let b = null;
  if (!done('c12_boss')) {
    C.checkpoint('hall');
    resetHall(g); st.gate('arena', false);
    await C.use({ x: PT.throne.x, z: PT.throne.z + 4.6 }, L('לעמוד למשפט', 'Stand trial'), L('גשי אל הכס כשתהיי מוכנה', 'Come up to the throne when you are ready'), 3);
    await C.scene(async () => {
      C.shot({ x: PT.throne.x, z: PT.throne.z, y: 2.8 }, 5, 2.4, 10.5, 1.3); S.face(p, PT.throne);
      hadesN.rig.rise?.(); S.sfx('stone_grind'); await S.wait(2.9);
    });
    const uses = HA.at.map((A, i) => g.addInteract({ pos: A, r: 3, h: 1.8, kind: 'story', label: L('לנתק את השקר מהעוגן', 'Cut the lie from the anchor'),
      cond: () => st.here() && g.storyFight && !g.cutscene && !p.dead && (HA.decree === i || (HA.layer && HA.marked === i)), onUse: () => { HA.used = i; } }));
    S.flash(.7, '#6a8aff'); C.removeNpc('hades'); hadesN = null; await S.wait(.3); // (the lord on the throne gives way to the one who fights, under the blue flash)
    g.speakers.hades = null;
    b = await C.boss({
      type: 'c12_hades', at: PT.boss, center: { x: HA.c.x, z: HA.c.z, r: 10.5 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => resetHall(g),
      hint: L('כשקו אדום נמתח אל <b>עוגן</b>, רוצי אליו ונתקי אותו, או הכי בהאדס חזק לפני שהספירה נגמרת.', 'When a red line stretches to an <b>anchor</b>, run to it and cut it, or strike Hades hard before the count ends.'),
      intro: async (bb) => {
        C.shot({ x: bb.pos.x, z: bb.pos.z, y: 2.8 }, 5, 2.4, 10.5, 1.3);
        setLayer(g, 1); await S.wait(1.2); setLayer(g, 0); await S.wait(.6);
        await S.talk([
          ['none', L('האדס קם. אש כחולה עולה בשולי האולם, ולרגע נראים שני אולמות, אחד בתוך השני.', 'Hades rises. Blue fire climbs the rim of the hall, and for a moment there are two halls, one inside the other.')],
          ['hades', L('אני מושל בסופים. איני מייצר אותם. הראי לי שגם את לא.', 'I govern endings. I do not manufacture them. Show me that neither do you.')],
        ]);
        S.toast(L('<b>קו כחול:</b> זוזי הצידה. <b>טבעות:</b> עמדי ברווח שביניהן, או צמוד אליו.', '<b>Blue line:</b> step aside. <b>Rings:</b> stand in the gap between them, or right at his feet.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>שכבת הצללים:</b> כשהאולם כחול, געי ב<b>עוגן המואר</b> כדי להחזיר אותו.', '<b>The Shade Layer:</b> when the hall is blue, touch the <b>lit anchor</b> to bring it back.')
        : L('<b>צו מזויף:</b> קו אדום אל עוגן. נתקי אותו <b>בשני העוגנים</b> והמשפט נגמר.', '<b>False decree:</b> a red line to an anchor. Cut it at <b>both anchors</b> and the trial is over.'), 7000),
    });
    for (const u of uses) g.removeInteract(u);
    resetHall(g); HA.cut = 3; orbColor(0); orbColor(1);
    g.speakers.hades = b.rig;
    C.story.done.add('c12_boss'); g.autosave();
  } else { HA.cut = 3; orbColor(0); orbColor(1); }

  // ---- the name, and the rule
  await C.beat('c12_way', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      C.shot({ ...at, y: 2.8 }, 5, 2.6, 9, 1.3); S.face(p, at); S.music('fate');
      const lines = [
        ['none', L('האש הכחולה שוקעת. שני העוגנים בוערים בכסף נקי. האדס מוריד את הקלשון.', 'The blue fire sinks. Both anchors burn clean silver. Hades lowers the bident.')],
        ['hades', L('ניתקת את השקר, והגבול עומד. מעטים מהאלים היו מצליחים בזה.', 'You cut out the lie, and the boundary stands. Few of the gods would have managed it.')],
        ['hades', L('עכשיו השם. הוא עמד פעם על שפת הנהר שלי, אחרי המבול, וסירב לחצות.', 'Now the name. He stood on the bank of my river once, after the flood, and refused to cross.')],
        ['hades', L('מלך שהטביע את שמו, כדי ששום בית דין לא יוכל לקרוא לו. אבל שמות הם המלאכה שלי.', 'A king who drowned his own name, so that no court could call him. But names are my trade.')],
        ['hades', L('דאוקליון. מלך המבול.', 'Deucalion. King of the flood.')],
        ['V', L('דאוקליון.', 'Deucalion.')],
        ['hades', L('הרוכבים שלו לקחו את בעלך. שלושת הראשים הם חותם שהוא זייף, כדי שיאשימו אותי.', 'His riders took your husband. The three heads are a seal he forged, so that I would be blamed.')],
        ['hades', L('הוא מחזיק אותו חי, בבורות המים שמתחת למישור המוצף. הדרך האסורה יוצאת שם.', 'He holds him alive, in the cisterns under the drowned plain. The forbidden way comes out there.')],
        ['V', L('אמרתי למדוזה שהאדס זוכר.', 'I told Medusa that Hades remembers.')],
        ['hades', L('והיא נתנה לך אבן. אז גם היא זוכרת.', 'And she gave you a stone. So she remembers too.')],
      ];
      if (C.flag('names_filed')) lines.push(['hades', L('דיונה אמרה לי שהחזרת שני שמות לספר. שם שנשכח עדיין שייך למישהו.', 'Dione tells me you put two names back in the book. A forgotten name still belongs to someone.')]);
      lines.push(
        ['hades', L('ועוד דבר, והקשיבי היטב. אם מי שאת אוהבת ימות שם למעלה, אל תחזרי אליי עם מטבע וחוט.', 'One more thing, and listen well. If the one you love dies up there, do not come back to me with a coin and a thread.')],
        ['hades', L('מוות אינו מתבטל בסעיף. לא בשבילך, ולא בשבילי. את הגבול הזה לא אחצה.', 'Death is not undone by a clause. Not for you, and not for me. That boundary I will not cross.')],
        ['V', L('אז תן לחיים לסיים את הסיפור שלהם בעצמם.', 'Then let the living finish their own story.')],
        ['hades', L('המטבע, החוט, האבן. הדלת שמעבר לעמודים מכירה אותם. לכי.', 'The coin, the thread, the stone. The door past the columns knows them. Go.')],
        ['hades', L('ושאלי את הזקן שלך ליד המדורה מי לימד אותו להכיר את החותם ההוא.', 'And ask your old man by the fire who taught him to know that seal.')],
      );
      await S.talk(lines);
    });
    C.flag('deucalion_named', 1); C.flag('death_final_rule_known', 1);
    st.gate('way', false);
  });

  // ---- the forbidden door: the coin, the thread, the stone
  await C.beat('c12_door', async () => {
    C.checkpoint('bossIn');
    st.gate('way', false);
    await C.reach(PT.way, 3.5, L('לכי אל הדלת האסורה, מעבר לעמודים', 'Go to the forbidden door, past the columns'));
    const say3 = async (label, lines) => { await C.use(PT.sockets, label, L('הניחי את שלושת הדברים על סף הדלת', "Lay the three things on the door's sill")); await C.scene(async () => { C.shot(PT.sockets, 3.4, 2.8, 4.6); S.sfx('item'); await S.talk(lines); }); };
    await say3(L('להניח את המטבע של כארון', "Lay down Charon's coin"), [['none', L('המטבע של כארון. דמי מעבר שלא שולמו על שום חצייה: הדלת לוקחת אותם כתשלום על יציאה.', "Charon's coin. A fare never spent on any crossing: the door takes it as payment for a way out.")]]);
    await say3(L('להניח את החוט של אטרופוס', "Lay down Atropos's thread"), [['none', L('החוט הקרוע של אטרופוס. גורל שלא נחתך עד הסוף: הדלת אינה יכולה לפסוק שהסיפור שלה נגמר כאן.', "Atropos's torn thread. A fate not cut all the way through: the door cannot rule that her story ends here.")]]);
    await say3(L('להניח את האבן של מדוזה', "Lay down Medusa's stone"), [['none', L('האבן של מדוזה, זו שאינה עושה פסלים. את מי שנושאת אותה שום סף לא יקפיא במקומה.', "Medusa's stone, the one that makes no statues. No threshold can freeze its bearer where she stands.")],
      ['V', L('מטבע, חוט, אבן. הכוהנת ידעה כבר אז לאן כל זה מוביל.', 'Coin, thread, stone. The priestess knew even then where all this led.')]]);
    await C.scene(async () => {
      C.shot({ x: DOOR.x, z: DOOR.z, y: 2.6 }, 5, 3, 6.5, 1.3); HA.doorOpen = true; S.sfx('door_stone'); S.shake(.3);
      await S.wait(2.2);
      await S.talk([
        ['none', L('לדלת אין ידית ואין צירים. היא פשוט מפסיקה להיות סגורה.', 'The door has no handle and no hinges. It simply stops being closed.')],
        ['none', L('על כף ידה של Val נשאר סימן קר וכסוף: חותם היציאה של האדס.', "A cold silver mark is left on Val's palm: Hades' exit seal.")],
      ]);
    });
    C.flag('hades_exit_seal', 1);
  });

  await C.beat('c12_end', async () => {
    HA.doorOpen = true;
    await C.use(PT.door, L('לעבור בדלת', 'Go through the door'), L('עברי בדלת האסורה', 'Go through the forbidden door'), 3);
    await C.scene(async () => {
      C.shot({ x: DOOR.x, z: DOOR.z, y: 2.2 }, 4, 2.4, 5.5, 1.4);
      await S.talk([
        ['none', L('מעבר לדלת אין מדרגות. רק מים עד הקרסוליים, וזרם שמושך כלפי מעלה.', 'Past the door there are no stairs. Only water to the ankles, and a current that pulls upward.')],
        ['V', L('דאוקליון. עכשיו יש לך שם. אני באה.', "Deucalion. Now you have a name. I'm coming.")],
      ]);
      await g.fade(1, 1.4);
      await S.say('none', L('הרחק מעליה, מאחורי שער של ברזל ומים, מישהו מרים את הראש ומקשיב.', 'Far above her, behind a gate of iron and water, someone lifts his head and listens.'));
    });
  });
}

export default { n: 12, title: L('המלך שלא כרע ברך', 'The King Who Would Not Kneel'), setup, stage, run };
