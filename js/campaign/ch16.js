// Chapter 16: The Forge of Unmaking (Roy 25.11, campaign package CH16). Hermes' road ends at a black door inside the
// mountain: the forge of Hephaestus, basalt floors over a lake of slag. He made the chain on Prometheus with officers
// standing over him, and he does not call that innocence. He will make a key for the shackles (not for the sentence) from
// iron that has never been hot, quenched in the coolant sluice. The forge knows the stolen fire in Roye, seals itself, and
// the warden on the great floor stands up.
// Stage: the black door, the workshop, the cold vault (west), the sluice hall (east), the great floor (arena).
// Boss: THE ANVIL COLOSSUS (a construct: cooled and stilled, not killed). Beats: c16_smith c16_ingot c16_coolant
// c16_quarantine c16_boss c16_end. Optional: c16_q1 (The Smith's Debt), c16_q2 (Cold Iron).
// Flags set: cf_chain_key_forged, cf_physical_vs_divine_rule_known, cf_smith_debt (q1), cf_cold_iron (q2), cf_tongs (q1 picked up).
// Read (optional): cf_hound_core (chapter 5), cf_hermes_pass (chapter 15).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, makeRain } from '../models.js';
import { addOutline } from '../render.js';
import { makeHephaestus, makeBlacksmith } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

NAMES.hephaestus ||= { n: { he: 'הפייסטוס', en: 'Hephaestus' }, c: '#ff9a50' };
Object.assign(NAMES, {
  kedalion: { n: { he: 'קדליון', en: 'Kedalion' }, c: '#c8a070' },
  c16_colossus: { n: { he: 'קולוסוס הסדן', en: 'The Anvil Colossus' }, c: '#ff8a2a' },
});

// ---------------------------------------------------------------- the warden: an anvil for a head, a furnace for a chest, a hammer for a hand
function makeColossus() {
  // (two materials and the glow: the rig is drawn merged per moving part and material, so every colour is a draw call; only the chest casts a shadow)
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const BR = '#8a6a44', IR = '#34302e', HOT = '#ff8a2a', NS = { noShadow: true }, GL = { basic: true, noShadow: true };
  const sm = (m) => { m.userData.noOL = true; return m; }; // small parts get no outline hull: fewer draws in the rig's first frames, before it is merged
  box(body, 1.15, .5, .85, IR, 0, 1.55, 0, NS);
  const legs = [];
  for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.set(s * .44, 1.45, 0); body.add(g); tcyl(g, .2, .24, .7, IR, 0, -.35, 0, 7, NS); sm(ball(g, .21, IR, 0, -.72, 0, 0, NS)); box(g, .38, .66, .42, IR, 0, -1.05, 0, NS); box(g, .52, .2, .78, IR, 0, -1.36, .1, NS); legs.push(g); }
  box(body, 1.7, 1.3, 1.15, BR, 0, 2.45, 0).castShadow = true; sm(box(body, 1.2, .9, .1, IR, 0, 2.4, .56, NS));
  for (let i = 0; i < 4; i++) sm(box(body, .07, .86, .08, IR, -.42 + i * .28, 2.4, .62, NS));
  const core = ball(body, .3, HOT, 0, 2.4, .5, 1, GL); core.material = core.material.clone();
  const vents = [];
  for (const s of [-1, 1]) { ball(body, .44, BR, s * 1.02, 3.05, 0, 1, NS); tcyl(body, .16, .2, .6, IR, s * 1.05, 3.6, -.2, 7, NS); const v = cone(body, .2, .6, HOT, s * 1.05, 4.15, -.2, 6, GL); v.visible = false; vents.push(v); }
  // the head: an anvil (face, waist, foot, horn) with two slits of light
  sm(box(body, .5, .2, .44, IR, 0, 3.24, .05, NS)); sm(box(body, .34, .22, .3, IR, 0, 3.44, .05, NS)); box(body, .95, .3, .56, IR, 0, 3.7, .05, NS);
  const horn = cone(body, .2, .6, IR, 0, 3.7, .62, 6, NS); horn.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) box(body, .12, .05, .03, HOT, s * .2, 3.68, .34, GL);
  const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-1.12, 3, 0); armR.position.set(1.12, 3, 0); body.add(armL, armR);
  for (const A of [armL, armR]) { tcyl(A, .2, .17, .8, BR, 0, -.42, 0, 7, NS); sm(ball(A, .2, BR, 0, -.86, 0, 0, NS)); box(A, .36, .8, .4, BR, 0, -1.3, 0, NS); }
  box(armL, .46, .4, .5, BR, 0, -1.86, 0, NS);
  sm(tcyl(armR, .08, .08, 1.1, BR, 0, -1.8, .3, 6, NS)).rotation.x = Math.PI / 2; box(armR, .62, .62, .5, IR, 0, -1.8, .9, NS); box(armR, .66, .2, .54, BR, 0, -1.8, .9, NS);
  addOutline(root, (m) => m.material.isMeshBasicMaterial || m.userData.noOL);
  return { root, body, legs, armL, armR, core, vents, t: 0, s: { scale: 1 } };
}
function animColossus(rig, dt, an, e) {
  const t = rig.t += dt, k = Math.min(1, dt * 8), down = an.stagger > 0 || !!(e && e.yielded), sw = an.moving ? Math.sin(t * 5) * .4 : 0;
  rig.body.position.y = Math.sin(t * 2.2) * .03 - (down ? .22 : 0);
  rig.body.rotation.x += ((down ? .26 : 0) - rig.body.rotation.x) * k;
  rig.legs[0].rotation.x += (sw - rig.legs[0].rotation.x) * k; rig.legs[1].rotation.x += (-sw - rig.legs[1].rotation.x) * k;
  const ar = an.windup > 0 ? -2.5 : an.attackT >= 0 ? .5 : down ? .5 : 0;
  rig.armR.rotation.x += (ar - rig.armR.rotation.x) * Math.min(1, k * (an.attackT >= 0 ? 2.5 : 1));
  rig.armL.rotation.x += ((down ? .5 : -sw * .5) - rig.armL.rotation.x) * k;
  const h = e ? (e.shield ? 1.25 : e.heat || 0) : 0;
  rig.core.scale.setScalar(1 + h * .8 + (h > .9 ? Math.sin(t * 14) * .08 : 0));
  rig.vents[0].visible = rig.vents[1].visible = !!(e && e.shield);
}

// ---------------------------------------------------------------- the great floor: three molten channels, two coolant valves
const AR = { c: { x: 0, z: -16 }, r: 15, lanesX: [-7, 0, 7], slots: [{ j: 0, x: 0, T: null, done: true }, { j: 0, x: 0, T: null, done: true }, { j: 0, x: 0, T: null, done: true }],
  strips: [], stripT: [0, 0, 0], valves: [{ x: -11.5, z: -16, glow: null }, { x: 11.5, z: -16, glow: null }], cur: 0, need: 1, got: 0, shT: 0, cool: 0,
  plates: [], hot: [false, false], burnT: 0, plateT: 0 };
const SFX = { colors: ['#ffffff', '#c8f4f0', '#7ae8e0'], speed: 4, life: .8, gravity: -3, spread: 1.4, size: .16 };
const LFX = { colors: ['#ffd070', '#ff8a2a', '#ff4a1a'], speed: 5, life: .6, gravity: 6, spread: 2.2 };
const tv = V3(); let LX = 0;
const laneHit = (v) => Math.abs(v.pos.x - LX) < 1.7 + (v.radius || .4) && Math.abs(v.pos.z - AR.c.z) < 14.5;
function lightValve(i) { for (let j = 0; j < 2; j++) if (AR.valves[j].glow) AR.valves[j].glow.visible = j === i; }
function fireLane(b, s) {
  if (s.done) return; s.done = true; if (s.T) s.T.grp.visible = false;
  AR.strips[s.j].visible = true; AR.stripT[s.j] = .6; LX = s.x; b.hurtAll(laneHit, .95);
  for (let i = -1; i <= 1; i++) { tv.set(s.x, .5, AR.c.z + i * 8); b.g.fx.spawn(tv, 8, LFX); }
  b.g.S.sfx('stone_whoosh', { vol: .6 });
}
function clearFloor(g) { lightValve(-1); for (let i = 0; i < 3; i++) { AR.stripT[i] = 0; if (AR.strips[i]) AR.strips[i].visible = false; AR.slots[i].done = true; } AR.cool = 0; AR.shT = 0; if (g) g.markTarget = null; }
function steam(g, x, y, z, n) { tv.set(x, y, z); g.fx.spawn(tv, n, SFX); }
// the heart has run white: nothing cuts it until the lit valve is opened (two of them, one after the other, in the last phase)
function overheat(b) {
  b.shield = true; AR.shT = 0; AR.got = 0; AR.need = b.phase >= 2 ? 2 : 1; AR.cur = b.rnd() < .5 ? 0 : 1; lightValve(AR.cur); b.g.markTarget = AR.valves[AR.cur];
  b.say(L('הלב מלבין!', 'The heart runs white!'), 'miss'); b.g.S.sfx('boss_hiss'); b.g.onColossusHot?.(AR.need);
}
function cooled(b, ok) {
  const g = b.g; b.shield = false; b.heat = 0; lightValve(-1); g.markTarget = null; AR.cool = ok ? 7 : 3;
  if (ok) { b.dash = null; b.stun(3); b.vuln = 7; steam(g, b.pos.x, b.pos.y + 2.4, b.pos.z, 30); g.S.sfx('splash'); g.onColossusCool?.(); }
  else { b.say(L('פורק לחץ', 'Venting'), 'miss'); b.zone({ x: b.pos.x, z: b.pos.z, r: 6, delay: 1.4, mul: .8, color: '#ffffff', sfx: 'stone_whoosh' }); }
}

function setup() {
  registerCBoss('c16_colossus', {
    name: L('קולוסוס הסדן', 'The Anvil Colossus'), title: L('שומר הנפחייה', 'Warden of the forge'),
    make: makeColossus, animate: animColossus, hp: 1000, dmg: 22, speed: 2.7, radius: 1.6, height: 4.2, hy: 2.3, keep: 4.2, color: '#8a6a44', splash: ['#ffffff', '#ff8a2a', '#8a6a44'],
    leash: { x: AR.c.x, z: AR.c.z, r: 11 }, yield: true, gap: 1, vulnMul: 1.5, shieldColor: '#ffd070', shieldText: L('לוהט מדי', 'Too hot to cut'),
    onSpawn: (b) => { b.heat = 0; },
    phases: [
      { hp: 1, attacks: ['stamp', 'channels', 'slag'] },
      { hp: .7, attacks: ['stamp', 'channels', 'slag', 'vent'], onEnter: (b) => { b.heat = .35; } },
      { hp: .35, attacks: ['stamp', 'channels', 'slag', 'vent'], speed: 1.15, onEnter: (b) => { b.heat = Math.max(b.heat, .5); b.cd.channels = 0; } },
    ],
    attacks: {
      // Hammer Stamp: the hammer goes up, a rectangle on the floor in front of it
      stamp: { wind: 1.5, rec: 2, max: 8, weight: 2, shapes: [{ t: 'lane', len: 6.6, w: 5, track: .65 }], mul: 1.3, shake: .6, sfxWind: 'stone_grind', sfxHit: 'quake_slam', fx: ['#ffffff', '#ffd070', '#5a5048'] },
      // Slag: three gobs thrown high, their shadows on the floor
      slag: { wind: .7, rec: 1.6, min: 5, cd: 6, noHit: true, shake: 0, shapes: () => [],
        strike: (b) => { const p = b.g.player.pos; for (let i = 0; i < 3; i++) { const a = b.rnd() * Math.PI * 2, r = i ? 2.2 + b.rnd() * 2.2 : 0; b.zone({ x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r, r: 2.3, delay: 1.3 + i * .35, mul: .75, color: '#ff8a2a' }); } } },
      // Molten Channels: the three grooves across the floor ignite one after another; the stone between them stays cool
      channels: { wind: 2.6, rec: 1.6, cd: 9, noHit: true, shake: .3, sfxWind: 'rumble', shapes: () => [],
        begin: (b) => {
          const dir = b.rnd() < .5 ? 1 : -1;
          for (let i = 0; i < 3; i++) { const s = AR.slots[i]; s.j = dir > 0 ? i : 2 - i; s.x = AR.c.x + AR.lanesX[s.j]; s.done = false; s.T = teleLane(b.g, s.x, AR.c.z + 14, Math.PI, 28, 3.4); s.T.move(s.x, AR.c.z + 14, Math.PI); b.teles.push(s.T); }
        },
        step: (b, A) => { for (let i = 0; i < 3; i++) { const s = AR.slots[i], ti = A.wind * (.5 + i * .25); if (s.done) continue; if (A.t >= ti) fireLane(b, s); else s.T.set(A.t / ti); } },
        strike: (b) => { for (let i = 0; i < 3; i++) fireLane(b, AR.slots[i]); } },
      // Pressure Vent: a cone of steam from the chest; every vent feeds the heart
      vent: { wind: 1.6, rec: 1.8, max: 9, cd: 5, shapes: [{ t: 'sector', r: 8, half: .75, track: .5 }], mul: 1, fx: ['#ffffff', '#e8e8e8', '#c8c8c8'], sfxWind: 'boss_hiss', sfxHit: 'stone_whoosh',
        strike: (b) => { if (!b.shield) b.heat = Math.min(1, b.heat + .12); } },
    },
    onUpdate(b, dt) {
      const g = b.g, p = g.player;
      for (let i = 0; i < 3; i++) if (AR.stripT[i] > 0 && (AR.stripT[i] -= dt) <= 0) AR.strips[i].visible = false;
      if (b.phase < 1) return;
      if (b.shield) {
        AR.shT += dt; const V = AR.valves[AR.cur];
        if (Math.hypot(p.pos.x - V.x, p.pos.z - V.z) < 2.6) {
          AR.got++; steam(g, V.x, 1.6, V.z, 16); g.S.sfx('door_stone');
          if (AR.got >= AR.need) cooled(b, true); else { AR.cur = 1 - AR.cur; lightValve(AR.cur); g.markTarget = AR.valves[AR.cur]; }
        } else if (AR.shT > 20) cooled(b, false); // (a missed cycle resets safely: it vents by itself, with no opening)
      } else if (AR.cool > 0) AR.cool -= dt;
      else { b.heat = Math.min(1, b.heat + dt / (b.phase >= 2 ? 11 : 14)); if (b.heat >= 1) overheat(b); }
    },
    onYield: (b) => { clearFloor(b.g); b.heat = 0; },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 45.5, face: Math.PI }, work: { x: 0, z: 24 }, heph: { x: -1.8, z: 20.4 }, anvil: { x: 0, z: 20.6 }, bellows: { x: 2.8, z: 18.4 }, ked: { x: 5.6, z: 26 }, pvalve: { x: -6.6, z: 26.4 },
  vaultIn: { x: -18.6, z: 13.6 }, vault: { x: -24, z: 10 }, ingot: { x: -27.4, z: 7.6 }, tongs: { x: -21.6, z: 5.6 },
  hallIn: { x: 18.6, z: 13.6 }, hall: { x: 24, z: 10 }, sluice: { x: 27.4, z: 7.6 },
  bossIn: { x: 2.8, z: -4.6 }, boss: { x: 0, z: -22 }, key: { x: 2.6, z: -19 },
};
const PLATES = [[-11.2, 17.4, 0], [-14.7, 15.6, 1], [-23, 11.4, 0], [11.2, 17.4, 1], [14.7, 15.6, 0], [23, 11.4, 1]], PR = 2.1;
function stage(g) {
  return {
    name: L('הנפחייה של הפייסטוס', 'The Forge of Hephaestus'), points: PT, music: 'rl_cave', surface: 'stone', seed: 16, edge: 'drop', dropH: 5, rim: 2, drone: .4,
    shapes: [{ c: [0, 44], r: 5.5 }, { a: [0, 40], b: [0, 31], w: 2.6 }, { c: [0, 22], r: 10 }, { a: [-8, 19], b: [-18, 14], w: 2.7 }, { c: [-24, 10], r: 7 },
      { a: [8, 19], b: [18, 14], w: 2.7 }, { c: [24, 10], r: 7 }, { a: [0, 13], b: [0, -2], w: 3 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-3.6, 3], b: [3.6, 3], color: '#2a2624' } },
    water: { y: -2.4, color: '#c8480f', opacity: 1 }, // the lake of slag under the floors
    sky: { sun: '#ffd8b0', sunI: .8, sky: '#9a908a', ground: '#4a3830', hemiI: 1.7, fog: '#2a1814', night: .45, lamps: true, fogNear: 22, fogFar: 80 },
    paint(x, z, inside, d, h) {
      if (!inside) return d > 3.4 ? (h < .5 ? '#d85a18' : '#b84a14') : d > 1.8 ? (h < .5 ? '#7a3014' : '#5a2410') : h < .5 ? '#2e2622' : '#262020';
      if (d > -.6) return '#2a2422';
      for (let i = 0; i < PLATES.length; i++) { const r = Math.hypot(x - PLATES[i][0], z - PLATES[i][1]); if (r < PR + .3) return (Math.floor(r / .55) & 1) ? '#2a2220' : '#6a3a22'; } // scored rings: the heat comes up here
      const r = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (r < AR.r) { for (let i = 0; i < 3; i++) { const dx = Math.abs(x - AR.lanesX[i]); if (dx < 1.7) return dx < .5 ? '#8a3c16' : '#241e1c'; } return (Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? '#4c4642' : '#443e3a'; }
      if (x < -17 && Math.hypot(x + 24, z - 10) < 7) return h < .5 ? '#4a5a60' : '#52646a'; // the cold vault: frost on the stone
      return (Math.floor(x / 1.5) + Math.floor(z / 1.5)) & 1 ? '#564e48' : '#4e4640';
    },
    build(K) {
      const { P } = K, PIPE = '#3a3430', TQ = '#4ad8d0', BRZ = '#8a6a44', COLD = '#5a6a70', BZ = { stand: PIPE }; // (few colours: every colour of still prop is one draw)
      // the black door
      K.wall([-2.6, 49.6], [2.6, 49.6], 4.4, PIPE, .8); K.column(-3.4, 47.6, 4, PIPE); K.column(3.4, 47.6, 4, PIPE); K.lamp(0, 2.6, 43, '#ffa040', 12, 1.8);
      // the workshop: the forge and the bellows, the anvil, the pattern of the link, the coolant trough, a practice valve
      K.prop(P.makeForge(), -5.4, 17.6, .9); K.prop(P.makeStele(4), -7.4, 23.4, 1.1); K.brazier(6.6, 28.6, '#ffa040', BZ); K.brazier(-4.4, 29.8, '#ffa040', BZ);
      K.box(K.stat, .9, .5, .5, PIPE, PT.anvil.x + .2, .25, PT.anvil.z - 1.4); K.box(K.stat, 1.3, .32, .6, PIPE, PT.anvil.x + .2, .66, PT.anvil.z - 1.4); K.circ(PT.anvil.x + .2, PT.anvil.z - 1.4, .7);
      K.box(K.stat, 1.3, 1.1, 1.6, BRZ, PT.bellows.x + 1.3, .55, PT.bellows.z - .6).rotation.y = .5; K.circ(PT.bellows.x + 1.3, PT.bellows.z - .6, .9);
      K.box(K.stat, 1.5, .4, 8, PIPE, 8.2, .2, 21.5); K.boxCol(8.2, 21.5, .75, 4);
      AR.water = K.box(K.root, 1.1, .06, 7.6, TQ, 8.2, .42, 21.5, { basic: true, noShadow: true }); AR.water.userData.dynamic = true; AR.water.visible = false;
      K.crate(4.2, 29.4, .45, BRZ); K.crate(5.1, 30, .35, BRZ); K.crate(-8.2, 19.4, .4, BRZ);
      const valve = (x, z, s = 1) => { tcyl(K.stat, .14 * s, .2 * s, 1.1 * s, PIPE, x, .55 * s, z, 7); tcyl(K.stat, .46 * s, .46 * s, .1, BRZ, x, 1.2 * s, z, 10).rotation.x = Math.PI / 2; K.circ(x, z, .4 * s); };
      valve(PT.pvalve.x - .9, PT.pvalve.z + .6); tcyl(K.stat, .3, .36, .5, PIPE, PT.pvalve.x - 2.1, .25, PT.pvalve.z - .3, 8);
      // the cold vault (west): frost, a pale lamp, the ingot on its block; the sluice hall (east): the great wheel
      K.box(K.stat, .9, .7, .9, COLD, PT.ingot.x - 1, .35, PT.ingot.z - .6); K.circ(PT.ingot.x - 1, PT.ingot.z - .6, .7);
      AR.ingot = K.box(K.root, .5, .16, .24, '#7ae8e0', PT.ingot.x - 1, .8, PT.ingot.z - .6, {}); AR.ingot.userData.dynamic = true;
      AR.tongs = K.box(K.root, .7, .05, .1, '#6a6460', PT.tongs.x + .6, .06, PT.tongs.z - .3, {}); AR.tongs.rotation.y = .7; AR.tongs.userData.dynamic = true;
      K.brazier(-28.6, 12.6, '#9aeef0', BZ); K.rock(-20.4, 4.4, .7, COLD); K.rock(-29.4, 9.6, .9, COLD); K.crate(-26.2, 14.4, .45, BRZ); K.column(-19.8, 15.4, 3.2, COLD, { broken: true });
      valve(PT.sluice.x + 1, PT.sluice.z - .6, 1.5); K.box(K.stat, 1.2, .5, 5, PIPE, 29, .25, 11); K.boxCol(29, 11, .6, 2.5); K.lamp(26, 2.4, 12, '#ffa040', 11, 1.6); K.crate(20.6, 5, .45, BRZ); K.column(19.8, 15.4, 3.2, PIPE);
      K.lamp(8.2, 1.6, 21.5, TQ, 9, 1.2);
      // the great floor: the valves by the walls, chimneys round the rim, fire at the door
      for (let j = 0; j < 2; j++) { const V = AR.valves[j]; valve(V.x + Math.sign(V.x) * 1.4, V.z, 1.6); V.glow = ball(K.root, .42, TQ, V.x + Math.sign(V.x) * 1.4, 2.7, V.z, 1, { basic: true, noShadow: true }); V.glow.userData.dynamic = true; V.glow.visible = false; }
      for (let i = 0; i < 3; i++) { const s = box(K.root, 3.2, .05, i === 1 ? 29 : 26, '#ff8a2a', AR.c.x + AR.lanesX[i], .07, AR.c.z, { basic: true, noShadow: true }); s.userData.dynamic = true; s.visible = false; AR.strips[i] = s; }
      for (const a of [.55, 1.1, 2.05, 2.6, -.55, -1.1, -2.05, -2.6]) K.column(AR.c.x + Math.sin(a) * 14, AR.c.z + Math.cos(a) * 14, 4.6 + (Math.abs(a) > 2 ? 1.4 : 0), PIPE, { r: .5 });
      K.brazier(-4.4, -3.6, '#ffa040', BZ); K.brazier(4.6, -3.2, '#ffa040', BZ); K.brazier(0, -29.6, '#ffa040', BZ); K.lamp(-9, 3, -22, '#ff8a40', 14, 1.6); K.lamp(9, 3, -22, '#ff8a40', 14, 1.6);
      // the hot plates: two sets that take turns (dull red: about to burn; bright: burning)
      const grp = [0, 1].map(() => [K.dyn(), K.dyn()]);
      for (const [x, z, s] of PLATES) { tcyl(grp[s][0], PR, PR, .04, '#8a3214', x, .05, z, 16, { basic: true, noShadow: true }); tcyl(grp[s][1], PR, PR, .05, '#ff8a2a', x, .06, z, 16, { basic: true, noShadow: true }); }
      for (const G of grp) for (const q of G) { K.P.bake(q); q.visible = false; }
      AR.plates = grp;
      K.tick((dt) => {
        const T = AR.plateT = (AR.plateT + dt) % 5.6, p = g.player;
        for (let s = 0; s < 2; s++) { const ph = (T + s * 2.8) % 5.6, hot = ph > 1.2 && ph < 3; AR.hot[s] = hot; grp[s][0].visible = ph <= 1.2; grp[s][1].visible = hot; }
        if (!p || p.dead || g.cutscene) return;
        AR.burnT -= dt; if (AR.burnT > 0) return;
        for (let i = 0; i < PLATES.length; i++) { const q = PLATES[i]; if (AR.hot[q[2]] && Math.hypot(p.pos.x - q[0], p.pos.z - q[1]) < PR) { AR.burnT = .5; tv.set(q[0], 0, q[1]); p.damage(p.maxHp * .05, tv, { tick: true, cat: 'script' }); return; } }
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const roye = C.follower('rain', makeRain());
  const heph = C.npc('hephaestus', makeHephaestus(), PT.heph, angOf(PT.heph, PT.work));
  C.npc('kedalion', makeBlacksmith(), PT.ked, angOf(PT.ked, PT.work)).rig.root.scale.setScalar(.9);
  if (done('c16_ingot')) AR.ingot.visible = false;
  if (done('c16_coolant')) AR.water.visible = true;
  if (C.flag('tongs')) AR.tongs.visible = false;
  const pick = !done('c16_q1') && !C.flag('tongs') ? g.addInteract({ pos: PT.tongs, r: 2.6, h: 1, kind: 'quest', label: L('צבת שבורה', 'A broken pair of tongs'), cond: () => st.here() && !g.storyFight && !g.cutscene && !C.busy && !C.flag('tongs'),
    onUse: async () => {
      g.removeInteract(pick); C.flag('tongs', 1); AR.tongs.visible = false; S.sfx('pickup');
      await C.scene(async () => { C.shot(PT.tongs, 3, 2.6, 4.2); await S.talk([
        ['none', L('צבת נפחים, שבורה בציר. על הידית חרוט בציפורן שם: קדליון.', "A smith's tongs, snapped at the rivet. A name is scratched into the grip with a nail: KEDALION.")],
        ['rain', L('השוליה, למעלה בסדנה. מי שחורט את השם שלו על כלי, רוצה אותו בחזרה.', 'The apprentice, up in the workshop. Anyone who scratches his name on a tool wants it back.')],
      ]); });
    } }) : null;

  // ---- the workshop: the hand, the pattern, the two things he cannot fetch
  await C.beat('c16_smith', async () => {
    await C.scene(async () => {
      C.shot(PT.start, 5, 5, 9, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('המדרגות נגמרות בדלת שחורה. היא נפתחת לפני ש-Val מספיקה לדפוק: אולי החותם של הרמס, ואולי הנפח פשוט שמע אותם.', "The stair ends at a black door. It opens before Val can knock: Hermes' seal, perhaps, or the smith simply heard them coming.")],
        ['rain', L('חם כאן כמו בזיכרון שלי. זה לא סימן טוב לזיכרון.', "It's as hot in here as I remember. Not a good sign for the memory.")],
      ]);
    });
    await C.reach(PT.work, 4.5, L('היכנסי אל הסדנה', 'Go into the workshop'));
    await C.scene(async () => {
      C.shot(PT.heph, 3.6, 2.6, 5.4, 1.3); S.face(p, PT.heph); S.face(heph, p.pos);
      await S.talk([
        ['none', L('הסדנה של הפייסטוס. מאה פטישים תלויים על הקיר. רק אחד מהם שחוק.', 'The workshop of Hephaestus. A hundred hammers hang on the wall. Only one of them is worn.')],
        ['hephaestus', L('חבילה מהרמס. הוא תמיד שולח צרות, ותמיד כותב עליהן "שביר".', 'A parcel from Hermes. He always sends trouble, and always marks it fragile.')],
        ['hephaestus', L('ואתה. אני מכיר את ההליכה הזאת. אתה הילד שלא הפסיק לגעת לי בגחלים.', 'And you. I know that walk. You are the boy who would not stop touching my coals.')],
        ['rain', L('נכוויתי כאן פעם. אמרת: "עכשיו אתה יודע מה זה."', 'I burned my hand here once. You said: "Now you know what it is."')],
        ['hephaestus', L('ואז הלכת ולקחת ממנה בכל זאת.', 'And then you went and took some anyway.')],
        ['V', L('אנחנו צריכים מפתח. לשלשלת של פרומתאוס.', 'We need a key. For the chain on Prometheus.')],
        ['none', L('הפייסטוס מרים את יד ימין. שתי אצבעות עקומות, שבר ישן שהתאחה רע.', 'Hephaestus holds up his right hand. Two fingers are set crooked, an old break that healed badly.')],
        ['hephaestus', L('הם עמדו מעליי כשעבדתי. כשהאטתי, הם התווכחו עם היד שלי. ובכל זאת חישלתי אותה. אני לא קורא לזה חפות.', 'They stood over me while I worked. When I slowed, they argued with my hand. I still forged it. I do not call that innocence.')],
        ['none', L('על הקיר תלויה תבנית מצוירת בפיח: חוליה אחת, פרושה כמו מפה.', 'On the wall hangs a pattern drawn in soot: a single link, opened flat like a map.')],
        ['hephaestus', L('אני יכול לבטל ברזל. אני לא יכול לבטל את הבחירה שעיצבה אותו.', 'I can unmake iron. I cannot unmake the choice that shaped it.')],
        ['rain', L('אז תעשה לי מפתח.', 'Then make me a key.')],
        ['hephaestus', L('מפתח לאזיקים, כן. לברזל יש לי תשובה. גזר הדין הוא לא ברזל. תזכרו שאמרתי.', 'A key for the shackles, yes. Iron I can answer. The sentence is not iron. Remember that I said so.')],
        ...(C.flag('hound_core') ? [['V', L('כלב הארד באלאיה. שלך?', 'The bronze hound in Elaia. Yours?')], ['hephaestus', L('שלי. בניתי אותו להחזיר כלים אבודים. מישהו אחר לימד אותו להחזיר אנשים.', 'Mine. I built it to fetch lost tools. Someone else taught it to fetch people.')]] : []),
        ['hephaestus', L('אני צריך שני דברים שהרגל הזאת לא תביא. ברזל קר מהכספת במערב: מטיל שלא היה חם אף פעם.', 'I need two things this leg will not fetch. Cold iron from the west vault: an ingot that has never once been hot.')],
        ['hephaestus', L('ושמישהו יפתח את סכר הצינון באולם המזרחי. בלי מים, המפתח ייסדק בחיסום.', 'And someone to open the coolant sluice in the east hall. Without water, the key will crack in the quench.')],
        ['hephaestus', L('ותיזהרו ברצפה שלי. איפה שהאבן חרוטה טבעות, החום עולה דרכה. טבעות כהות: לעבור. זוהרות: לחכות.', 'And mind my floor. Where the stone is scored in rings, the heat comes up through it. Dark rings: walk. Glowing: wait.')],
      ]);
    });
  });

  // ---- optional: the practice valve, and Kedalion's tongs
  C.side('c16_q2', { at: PT.pvalve, label: L('ברזל קר', 'Cold Iron'), cond: () => done('c16_smith'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.pvalve, 3, 2.6, 4.4);
      await S.say('kedalion', L('תסובבי, תסובבי. הפתח הזה מחמם רק את התה שלנו.', 'Go on, turn it. That vent only ever heats our tea.'));
      S.sfx('door_stone'); steam(g, PT.pvalve.x - 2.1, 1, PT.pvalve.z - .3, 26); await S.wait(.9);
      await S.talk([
        ['none', L('הגלגל מסתובב. הפתח שלידו נושף ענן לבן, נרגע, ומתקרר עד שאפשר לגעת בו.', 'The wheel turns. The vent beside it breathes out a white cloud, settles, and cools until it can be touched.')],
        ['kedalion', L('ככה כל דבר כאן עובד. קודם מצננים, אחר כך מכים. מי שמכה בברזל לבן מקבל את הפטיש בחזרה לפנים.', 'Everything here works that way. Cool first, strike after. Hit white iron and you get the hammer back in your face.')],
      ]);
    });
    S.toast(L('כשמשהו <b>מלבין מחום</b>, אי אפשר לפגוע בו. פתחי את ה<b>שסתום המואר</b>, ואז הכי.', 'When something <b>runs white with heat</b>, it cannot be cut. Open the <b>lit valve</b>, then strike.'), 7000);
    C.flag('cold_iron', 1);
  } });
  C.side('c16_q1', { at: PT.ked, label: L('החוב של הנפח', "The Smith's Debt"), cond: () => !!C.flag('tongs'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.ked, 3.2, 2.4, 4.6); S.face(p, PT.ked);
      await S.talk([
        ['kedalion', L('הצבת שלי! הפלתי אותה ביום שהכספת ננעלה. הוא לא אמר על זה מילה. הוא אף פעם לא אומר מילה על מה שכואב לו.', 'My tongs! I dropped them the day the vault sealed. He never said a word about it. He never says a word about what hurts him.')],
        ['kedalion', L('הייתי ילד על המפוח כשהזמינו את השלשלת. ארבעה קצינים. הם לא ביקשו. הם הקריאו רשימה של מה שיקרה לאי שלו אם יסרב.', 'I was a boy on the bellows when they ordered the chain. Four officers. They did not ask. They read out a list of what would happen to his island if he refused.')],
        ['kedalion', L('הוא עבד תשעה ימים. ביום העשירי הוא החביא פגם אחד בחוליה אחת, קטן כל כך שרק הוא יודע איפה. בגללו מפתח בכלל אפשרי.', 'He worked nine days. On the tenth he hid one flaw in one link, so small that only he knows where. That flaw is why a key is possible at all.')],
        ['V', L('הוא אמר לנו שהוא לא קורא לזה חפות.', "He told us he doesn't call it innocence.")],
        ['kedalion', L('הוא לא. בגלל זה נשארתי.', "He doesn't. That is why I stayed.")],
      ]);
    });
    C.flag('smith_debt', 1);
  } });

  // ---- the cold vault
  await C.beat('c16_ingot', async () => {
    C.checkpoint('work');
    await C.reach(PT.vaultIn, 3.5, L('לכי מערבה, אל כספת הברזל הקר', 'Go west, to the cold iron vault'));
    S.toast(L('<b>טבעות אדומות עמומות</b>: הלוח עומד לבעור. <b>כתום בוהק</b>: בוער. עברי כשהוא כהה.', '<b>Dull red rings</b>: the plate is about to burn. <b>Bright orange</b>: burning. Cross while it is dark.'), 8000);
    const l = C.lv(0);
    await S.say('V', L('עקרבי סיגים. הם גרים בחום, ושונאים את מי שמביא קור.', 'Slag scorpions. They live in the heat, and hate whoever brings the cold.'));
    await C.fight([{ type: 'scorpion', at: PT.vault, dx: 2, dz: 3, level: l }, { type: 'scorpion', at: PT.vault, dx: -3, dz: 1, level: l }, { type: 'scorpion', at: PT.vault, dx: 0, dz: -3, level: l, delay: .8 }, { type: 'scorpion', at: PT.vault, dx: 3, dz: -2, level: l, delay: 1.4 }]);
    await C.use(PT.ingot, L('לקחת את המטיל', 'Take the ingot'), L('קחי את מטיל הברזל הקר', 'Take the cold iron ingot'));
    AR.ingot.visible = false; S.sfx('item');
    await C.scene(async () => {
      C.shot(PT.ingot, 3, 2.6, 4.4);
      await S.talk([
        ['none', L('המטיל בצבע של מים עמוקים, וקר כל כך שהוא מעלה אדים בתוך הנפחייה.', 'The ingot is the colour of deep water, and so cold that it smokes in the heat of the forge.')],
        ['V', L('הוא לא היה חם אף פעם. אפילו לא פעם אחת.', 'It has never been warm. Not even once.')],
        ['rain', L('הכרתי כמה אלים כאלה.', "I've known a few gods like that.")],
      ]);
    });
  });

  // ---- the sluice hall
  await C.beat('c16_coolant', async () => {
    C.checkpoint('work');
    await C.reach(PT.hallIn, 3.5, L('לכי מזרחה, אל אולם הסכר', 'Go east, to the sluice hall'));
    const l = C.lv(0);
    await S.say('rain', L('כלבי ארד. קטנים, לא גמורים. הוא אף פעם לא זורק טיוטות.', 'Bronze hounds. Small ones, unfinished. He never throws a draft away.'));
    await C.fight([{ type: 'hound', at: PT.hall, dx: -2, dz: 3, level: l }, { type: 'hound', at: PT.hall, dx: 3, dz: 1, level: l }, { type: 'hound', at: PT.hall, dx: 0, dz: -3, level: l, delay: .8 }, { type: 'scorpion', at: PT.hall, dx: -3, dz: -2, level: l, delay: 1.4 }]);
    await C.use(PT.sluice, L('לסובב את גלגל הסכר', 'Turn the sluice wheel'), L('פתחי את סכר הצינון', 'Open the coolant sluice'));
    S.sfx('door_stone'); steam(g, PT.sluice.x + 1, 1.6, PT.sluice.z - .6, 24); AR.water.visible = true;
    await C.scene(async () => {
      C.shot(PT.sluice, 3.4, 2.8, 4.8); await S.wait(.6); S.sfx('splash');
      await S.talk([
        ['none', L('הגלגל נכנע בחריקה. מים בצבע טורקיז רצים בתעלה אל הסדנה, והאוויר מתקרר בפעם הראשונה מאז הדלת.', 'The wheel gives with a shriek. Turquoise water runs down the trough toward the workshop, and for the first time since the door the air cools.')],
        ['V', L('יש לו ברזל ויש לו מים. עכשיו נראה מה יש לו להגיד.', 'He has his iron and he has his water. Now we see what he has to say.')],
      ]);
    });
  });

  // ---- the forge knows the fire
  await C.beat('c16_quarantine', async () => {
    C.checkpoint('work');
    await C.use(PT.anvil, L('לתת להפייסטוס את המטיל', 'Give Hephaestus the ingot'), L('חזרי אל הפייסטוס בסדנה', 'Go back to Hephaestus in the workshop'), 3);
    await C.scene(async () => {
      C.shot(PT.anvil, 4, 3, 6, 1.3); S.face(p, PT.heph); S.music('omen');
      await S.talk([
        ['none', L('הפייסטוס מניח את המטיל בלב האש. Roye ניגש אל המפוח בלי שיבקשו ממנו.', 'Hephaestus lays the ingot in the heart of the fire. Roye goes to the bellows without being asked.')],
        ['none', L('הלהבה נוטה. היא לא נוטה אל הרוח מהמפוח. היא נוטה אל Roye.', 'The flame leans. It does not lean with the draught of the bellows. It leans toward Roye.')],
        ['hephaestus', L('היא מכירה אותך.', 'It knows you.')],
      ]);
      S.shake(.6); S.sfx('rumble'); await S.wait(1);
      await S.talk([
        ['none', L('עמוק בתוך ההר משהו סופר עד שלוש וננעל. הדלת השחורה נטרקת מעצמה.', 'Deep in the mountain something counts to three and locks. The black door slams of its own accord.')],
        ['hephaestus', L('המנוע. הם בנו אותו בתוך הרצפה שלי ולא סיפרו לי למה הוא מקשיב. אש גנובה חוזרת הביתה: הנפחייה ננעלת, והשומר מתעורר.', 'The engine. They built it into my own floor and never told me what it listens for. Stolen fire comes home: the forge seals, and the warden wakes.')],
        ['hephaestus', L('אם אעזוב את הכבשן עכשיו, הוא יעלה דרך הגג. השומר שעל הרצפה הגדולה הוא שלכם.', 'If I leave this furnace now, it goes up through the roof. The warden on the great floor is yours.')],
        ['V', L('Roye, תישאר איתו. הוא מחפש את האש שלך, לא את החרב שלי.', "Roye, stay with him. It is hunting your fire, not my sword.")],
        ['rain', L('סוף סוף מפלצת שרודפת אחריי, ודווקא אני נשאר מאחור. אני אנפח. את תחזרי.', "At last a monster that's after me, and I'm the one who stays behind. I'll pump. You come back.")],
        ['hephaestus', L('הוא מתחמם כשהוא עובד. כשהלב שלו מלבין, שום דבר לא יחתוך אותו. פתחי את השסתום המואר שליד הקיר והטביעי את החום. אחר כך תכי.', 'It heats as it works. When its heart runs white, nothing will cut it. Open the lit valve by the wall and drown the heat. Then strike.')],
      ]);
      S.music(null);
    });
  });

  // ---- the Anvil Colossus
  let b = null;
  if (!done('c16_boss')) {
    C.checkpoint('work');
    roye.hold = true; roye.pos.x = PT.bellows.x; roye.pos.z = PT.bellows.z; roye.pos.y = 0; roye.rig.root.rotation.y = angOf(PT.bellows, PT.heph);
    clearFloor(null); st.gate('arena', false);
    S.objective(L('רדי אל הרצפה הגדולה', 'Go down to the great floor'));
    g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -2.6 && !p.dead);
    g.markTarget = null; S.objective(null);
    let hotTold = 0, coolTold = false;
    g.onColossusHot = (need) => { if (hotTold >= need) return; hotTold = need; S.toast(need > 1 ? L('הלב מלבין: פתחי את <b>שני השסתומים</b>, זה אחר זה, לפי האור.', 'The heart runs white: open <b>both valves</b>, one after the other, following the light.') : L('הלב מלבין ושום דבר לא חותך אותו. רוצי אל ה<b>שסתום המואר</b>!', 'The heart runs white and nothing will cut it. Run to the <b>lit valve</b>!'), 6500); };
    g.onColossusCool = () => { if (coolTold) return; coolTold = true; S.toast(L('<b>הלב התקרר והוא חשוף.</b> עכשיו!', '<b>The heart is cooled and bare.</b> Now!'), 5000); };
    b = await C.boss({
      type: 'c16_colossus', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 11 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => clearFloor(g),
      hint: L('עמדי על האבן שבין התעלות כשהן נדלקות. כשהלב מלבין, אל תכי: רוצי אל ה<b>שסתום המואר</b>.', "Stand on the stone between the channels when they ignite. When the heart runs white, don't strike: run to the <b>lit valve</b>."),
      intro: async (bb) => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2.4 }, 5, 3.4, 9, 1.2);
        await S.talk([
          ['none', L('על הרצפה הגדולה, בין שלוש תעלות של סיגים, סדן בגודל של בית מזדקף על שתי רגליים.', 'On the great floor, between three channels of slag, an anvil the size of a house stands up on two legs.')],
          ['none', L('בחזה שלו בוער כבשן. ביד אחת, במקום אצבעות, פטיש.', 'A furnace burns in its chest. On one arm, in place of fingers, a hammer.')],
          ['V', L('אתה שומר על אש שאף אחד כבר לא יכול להחזיר. בוא נגמור עם זה.', "You're guarding a fire nobody can give back any more. Let's be done with it.")],
        ]);
        S.toast(L('<b>שלוש תעלות</b> חוצות את הרצפה ונדלקות בזו אחר זו. האבן שביניהן נשארת קרה.', '<b>Three channels</b> cross the floor and ignite one after another. The stone between them stays cool.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>הלב מתחמם.</b> כשיזהר בלבן, פתחי את השסתום המואר ורק אז הכי.', '<b>The heart is heating.</b> When it glows white, open the lit valve, and only then strike.')
        : L('<b>חום יתר:</b> מעכשיו צריך את <b>שני השסתומים</b>, אחד אחרי השני.', '<b>Overheat:</b> from now on it takes <b>both valves</b>, one after the other.'), 6500),
    });
    g.onColossusHot = g.onColossusCool = null;
    C.story.done.add('c16_boss'); g.autosave();
  }
  roye.hold = false;

  // ---- three blows, the quench, the warning
  await C.beat('c16_end', async () => {
    const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss, hp = { x: at.x + 2.6, z: at.z + 2.2 };
    await C.scene(async () => {
      C.shot({ ...at, y: 2 }, 5, 3.2, 8, 1.3); S.music('fate');
      await S.talk([
        ['none', L('הקולוסוס כורע. האדים עולים ממנו עוד רגע, והאור בחזה שלו יורד לאדום שקט של גחלים.', 'The Colossus kneels. Steam rises from it a moment longer, and the light in its chest sinks to the quiet red of banked coals.')],
        ['V', L('לא שברתי אותו. רק כיביתי אותו.', "I didn't break it. I only put it out.")],
      ]);
      await g.fade(1, .8);
      C.npc('hephaestus', heph.rig, hp, angOf(hp, at)); roye.pos.x = at.x - 2.6; roye.pos.z = at.z + 3; roye.rig.root.rotation.y = angOf(roye.pos, at);
      await g.teleport(at.x + .4, at.z + 4.2); S.face(p, at); C.shot({ ...at, y: 2 }, 4.4, 3, 7.4, 50);
      await g.fade(0, .8);
      await S.talk([
        ['none', L('הפייסטוס מגיע צולע, המטיל בצבת. הוא מניח אותו על הראש של הקולוסוס: הסדן הכי גדול שהיה לו אי פעם.', 'Hephaestus comes limping, the ingot in his tongs. He sets it on the head of the Colossus: the largest anvil he has ever had.')],
      ]);
      for (let i = 0; i < 3; i++) { S.sfx('clang'); S.shake(.35); g.fx.spawn(V3(at.x, 3.2, at.z + .6), 14, LFX); await S.wait(.7); }
      S.sfx('splash'); steam(g, at.x + 2.6, 1.4, at.z + 2.2, 30); await S.wait(.8);
      await S.talk([
        ['none', L('שלוש מכות. אחר כך המים: המפתח נכנס לבן ויוצא בצבע של ים.', 'Three blows. Then the water: the key goes in white and comes out the colour of the sea.')],
        ['hephaestus', L('הוא יפתח כל אזיק שסגרתי אי פעם.', 'It will open every shackle I ever closed.')],
        ['hephaestus', L('אבל לפתוח את השלשלת זה לא לסיים את גזר הדין. הברזל משחרר. החוב לא.', 'But opening the chain is not ending the sentence. Iron lets go. The debt does not.')],
        ['none', L('Roye הופך את המפתח בין האצבעות. הוא שואל בשקט, כמעט רק את הנפח:', 'Roye turns the key over in his fingers. He asks quietly, almost only the smith:')],
        ['rain', L('ומי שלוקח את החוב על עצמו. מה קורה לו?', 'And the one who takes the debt on himself. What happens to him?')],
        ['hephaestus', L('קראת את זה בארכיון של אתנה, ילד. אני לא אגיד את זה יפה יותר ממה שהאבן אמרה.', "You read it in Athena's archive, boy. I will not say it more kindly than the stone did.")],
        ['none', L('Val שומעת כל מילה. היא קושרת את המפתח לחגורה, ליד הסרט הכחול, ועדיין לא אומרת כלום.', 'Val hears every word. She ties the key to her belt, beside the blue ribbon, and says nothing yet.')],
        ...(done('c16_q1') ? [['hephaestus', L('קדליון סיפר לי מה החזרתם לו. כשזה ייגמר, אם יש בכפר שלכם אח שצריך תיקון, שלחו לי מילה. אני חייב לבני אדם אש שרק מחממת.', 'Kedalion told me what you carried back to him. When this is over, if a hearth in your village needs mending, send me word. I owe mortals a fire that only warms.')]] : []),
        ['hephaestus', L('הדלת הבאה מעליכם היא הגן של הרה. היא לא תילחם בכם על הטיטאן. היא תילחם בכם זה על זה.', "The next door above you is Hera's garden. She will not fight you for the titan. She will fight you for each other.")],
        ['V', L('שתנסה.', 'Let her try.')],
      ]);
      C.flag('chain_key_forged', 1); C.flag('physical_vs_divine_rule_known', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('מעל הנפחייה ההר נגמר. מעבר לו מתחיל גן שאף עונה לא נוגעת בו.', 'Above the forge the mountain ends. Beyond it begins a garden that no season touches.'));
    });
  });
  if (pick) g.removeInteract(pick);
}

export default { n: 16, title: L('הנפחייה שמבטלת', 'The Forge of Unmaking'), setup, stage, run };
