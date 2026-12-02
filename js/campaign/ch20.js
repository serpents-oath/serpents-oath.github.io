// Chapter 20: The Last Fire (Roy 25.11, campaign package CH20). The last chapter. A night on the ledge under the rock,
// the stair to the summit, Zeus in his court under the white light of the sentence. Val beats the judge; the sentence
// stands, because it is older than the duel. Prometheus comes to take it back up; Roye, the one it truly names, takes it
// himself, freely, and it ends him. Prometheus walks free. Val lives, and goes home to Elaia, where Myrine has kept a lamp.
// Stage: the ledge camp, the stair (the ground rises 10 m above a sea of cloud), the Gate of Hours, the court of the summit (arena).
// Boss: ZEUS (yields: beaten and disarmed, never killed). Four phases, each resumed from its own start after a fall
// (phases 2 and 3): 1 thunder spear + crown of storms (three sectors, then the three between them); 2 the divine
// reflection (his spear, then a lightning echo's line 1.3 s later from the far side); 3 broken heaven (two rings, two
// refuges) + the judgment pillar (the sentence ties him to a pillar and nothing hurts him: walk to the lit pillar);
// 4 the last thunder (spear, crown, heaven in a row, then a long opening).
// Beats: c20_camp c20_stair c20_court c20_boss c20_fire c20_home c20_end (the last: after the epilogue and the credits).
// Optional: c20_q1 (The Last Walk), c20_q2 (A Hearth for Tomorrow, in the epilogue). Flags set: cf_zeus_defeated,
// cf_sentence_accepted_by_roye, cf_prometheus_freed, cf_roye_dead, cf_val_survives, cf_epilogue_complete,
// cf_campaign_complete, cf_last_walk. Read (all optional): c5_q1 / cf_myrine, cf_damas, cf_clasp, c14_q2, c18_q1,
// cf_letter_read, cf_father_name, cf_hermes_delivery, cf_smith_debt.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, cone, makeRain, animateRig } from '../models.js';
import { makeZeus, makePrometheus, makeCrafter, makeFarmer } from '../cast.js';
import { storySites } from '../story.js';
import { registerCBoss } from './cboss.js';
import { V3, smooth, off } from './stage.js';

Object.assign(NAMES, {
  c20_zeus: { n: { he: 'זאוס', en: 'Zeus' }, c: '#f4f1d0' },
  c20_prom: { n: { he: 'פרומתאוס', en: 'Prometheus' }, c: '#ff9a4a' },
  c20_myrine: { n: { he: 'מירינה', en: 'Myrine' }, c: '#e8a05a' },
  c20_damas: { n: { he: 'דמאס', en: 'Damas' }, c: '#c8b48a' },
});

const TOP = 10, hgt = (x, z) => TOP * smooth(52, 30, z); // the stair climbs from the ledge to the summit
// ---------------------------------------------------------------- the court: judgment pillars, the tether, the echo, the sentence's light
const AR = { c: { x: 0, z: -16 }, r: 19, pil: [[-11, -8], [11, -8], [-11, -25], [11, -25]], rings: [], live: -1, t: 0, bt: 0, b: null, cp: 0, tether: null, echo: null, et: 0, light: null };
const HP_AT = [1, .75, .5];
function tetherOff(g) { if (AR.live >= 0) AR.rings[AR.live].visible = false; AR.live = -1; AR.b = null; if (AR.tether) AR.tether.visible = false; if (g) g.markTarget = null; }
function resetCourt(g) { tetherOff(g); AR.et = 0; if (AR.echo) AR.echo.visible = false; }
function judgeBegin(b) {
  const p = b.g.player.pos; let best = 0, bd = -1; // the pillar farthest from her: a walk under his bolts
  for (let i = 0; i < AR.pil.length; i++) { const d = Math.hypot(AR.pil[i][0] - p.x, AR.pil[i][1] - p.z); if (d > bd) { bd = d; best = i; } }
  AR.pick = best; AR.rings[best].visible = true; b.say(L('הכס שופט', 'The throne judges'), 'miss');
}
function judgeStrike(b) {
  const g = b.g; AR.live = AR.pick; AR.b = b; AR.t = 16; AR.bt = 1.2; b.shield = true; AR.tether.visible = true; g.markTarget = { x: AR.pil[AR.live][0], z: AR.pil[AR.live][1] + 1.6 }; g.onZeusJudge?.(false);
}
function echoStrike(b) {
  const g = b.g, p = g.player.pos; let ex = 2 * AR.c.x - b.pos.x, ez = 2 * AR.c.z - b.pos.z;
  if (Math.hypot(ex - b.pos.x, ez - b.pos.z) < 9) { const a = Math.atan2(p.x - b.pos.x, p.z - b.pos.z) + Math.PI / 2; ex = AR.c.x + Math.sin(a) * 11; ez = AR.c.z + Math.cos(a) * 11; }
  const a = Math.atan2(p.x - ex, p.z - ez); AR.echo.position.set(ex, TOP, ez); AR.echo.rotation.y = a; AR.echo.visible = true; AR.et = 2.3;
  g.fx.spawn(V3(ex, TOP + 1.6, ez), 14, { colors: ['#ffffff', '#cfe0ff', '#fff3a0'], speed: 4, life: .5 });
  for (let i = 0; i < 7; i++) { const d = 2 + i * 3, x = ex + Math.sin(a) * d, z = ez + Math.cos(a) * d; if (Math.hypot(x - AR.c.x, z - AR.c.z) < AR.r - .6) b.zone({ x, z, r: 1.75, delay: 1.3 + i * .06, mul: 1, color: '#cfe0ff', sfx: 'thunder_bolt' }); }
}
const crownShapes = (a0) => [{ t: 'sector', r: 18, half: .56, a: a0 }, { t: 'sector', r: 18, half: .56, a: a0 + Math.PI * 2 / 3 }, { t: 'sector', r: 18, half: .56, a: a0 + Math.PI * 4 / 3 }];
const alive = (b) => !b.yielded && !b.dead;

const godAnim = (r, dt, an) => animateRig(r, dt, an); // (a boss with an animate of its own is drawn merged: cboss.js finish -> rigbatch)
function setup() {
  registerCBoss('c20_zeus', {
    name: L('זאוס', 'Zeus'), title: L('השופט האחרון', 'The last judge'),
    make: makeZeus, animate: godAnim, hp: 1500, dmg: 30, speed: 4.4, radius: .8, height: 2.3, scale: 1.5, keep: 3.4, color: '#e2b23c', splash: ['#ffffff', '#fff3a0', '#cfe0ff'],
    leash: { x: AR.c.x, z: AR.c.z, r: 14 }, yield: true, gap: .95, shieldColor: '#fff6d0', shieldText: L('גזר הדין מגן עליו', 'The sentence shields him'),
    onSpawn: (b) => { if (AR.cp > 0) b.hp = Math.max(2, b.maxHp * HP_AT[AR.cp]); }, // a fall in phase 2 or 3 starts again from that phase
    phases: [
      { hp: 1, attacks: ['spear', 'crown'] },
      { hp: .75, attacks: ['spear', 'crown', 'reflect'], onEnter: () => { AR.cp = Math.max(AR.cp, 1); } },
      { hp: .5, attacks: ['spear', 'crown', 'reflect', 'heaven', 'judgment'], onEnter: () => { AR.cp = 2; } },
      { hp: .25, attacks: ['spear', 'reflect', 'heaven', 'judgment', 'last'], speed: 1.1 },
    ],
    attacks: {
      // Thunder Spear: one long line that follows her for the first part of the wind-up
      spear: { wind: 1.5, rec: 1.9, min: 2.5, max: 40, weight: 1.4, shapes: [{ t: 'lane', len: 21, w: 2.4, track: .65 }], mul: 1.25, sfxWind: 'thunder_call', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'],
        end: (b) => { if (b.combo === 2 && alive(b)) { b.combo = 1; b.begin('crown'); } } },
      // Crown of Storms: three sectors, then the three between them. Stand in a gap, then step into what has just been struck
      crown: { wind: 1.9, rec: .15, cd: 8, mul: 1.05, sfxWind: 'zeus_rise', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'],
        shapes: (b) => { b.crownA = b.facing; return crownShapes(b.crownA); }, end: (b) => { if (alive(b)) b.begin('crown2'); } },
      crown2: { wind: 1.3, rec: 2.1, mul: 1.05, vuln: 1.6, sfxWind: 'thunder_call', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'],
        shapes: (b) => crownShapes((b.crownA || 0) + Math.PI / 3), end: (b) => { if (b.combo === 1 && alive(b)) { b.combo = 0; b.begin('heaven'); } } },
      // Divine Reflection: his own spear, and 1.3 s after it the same line again from a figure of lightning across the court
      reflect: { wind: 1.8, rec: 2.2, cd: 10, min: 2.5, max: 40, shapes: [{ t: 'lane', len: 21, w: 2.4, track: .6 }], mul: 1.2, sfxWind: 'gaze_charge', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#fff3a0', '#cfe0ff'], strike: echoStrike },
      // Broken Heaven: two rings fall. The refuges: close in to him, and the band between the rings
      heaven: { wind: 2.5, rec: 2.6, cd: 12, mul: 1.3, vuln: 2.2, sfxWind: 'zeus_rise', sfxHit: 'zeus_clap', fx: ['#ffffff', '#cfe0ff', '#8a9ad8'], shapes: [{ t: 'ring', r0: 4, r1: 9.5 }, { t: 'ring', r0: 12.5, r1: 19 }] },
      // Judgment: the sentence's light ties him to a pillar; nothing hurts him and his bolts fall on her until she reaches it
      judgment: { wind: 2.2, rec: .8, cd: 24, noHit: true, shake: 0, sfxWind: 'prophecy_call', sfxHit: 'glyph', shapes: () => [], can: () => AR.live < 0, begin: judgeBegin, strike: judgeStrike },
      // Last Thunder: spear, crown and broken heaven in a row, one after another, then a long opening
      last: { wind: .7, rec: .1, cd: 21, noHit: true, shake: 0, sfxWind: 'boss_roar', shapes: () => [], can: () => AR.live < 0, begin: (b) => b.say(L('הרעם האחרון', 'The last thunder'), 'miss'), end: (b) => { if (alive(b)) { b.combo = 2; b.begin('spear'); } } },
    },
    onUpdate(b, dt) {
      if (AR.live < 0 || AR.b !== b) return;
      const g = b.g, p = g.player.pos, P = AR.pil[AR.live]; AR.t -= dt; AR.bt -= dt;
      if (!b.act) b.recoverT = Math.max(b.recoverT, .6); // (while he is tied he only throws bolts: never more than two hazards at once)
      if (AR.bt <= 0) { AR.bt = 2.6; b.zone({ x: p.x, z: p.z, r: 2.3, delay: 1.3, mul: .9, color: '#fff3a0', sfx: 'thunder_bolt' }); }
      if (Math.hypot(p.x - P[0], p.z - P[1]) < 3) { tetherOff(g); b.shield = false; b.stun(3.2); g.fx.spawn(V3(P[0], TOP + 2, P[1]), 26, { colors: ['#ffffff', '#fff6d0', '#e2b23c'], speed: 6, life: .8, gravity: 6 }); g.S?.sfx('ward_break'); g.onZeusJudge?.(true); }
      else if (AR.t <= 0) { tetherOff(g); b.shield = false; }
    },
    onShieldHit: (b) => b.g.onZeusJudge?.(false),
    onYield: (b) => { b.shield = false; resetCourt(b.g); },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 1.6, z: 62.5, face: Math.PI }, camp: { x: 0, z: 60 }, fire: { x: -1.8, z: 59.6 }, prom: { x: -4.4, z: 58.2 }, royeSit: { x: .9, z: 57.6 },
  stair: { x: 0, z: 44 }, gateH: { x: 0, z: 26 }, way: { x: 0, z: 12 }, wait: { x: 1.8, z: 8 },
  bossIn: { x: 0, z: -.5 }, boss: { x: 0, z: -25 }, throne: { x: 0, z: -31.6 }, seal: { x: 0, z: -27.5 },
};
function stage() {
  return {
    name: L('פסגת האולימפוס', 'The Summit of Olympus'), points: PT, music: 'omen', surface: 'stone', seed: 20, edge: 'drop', dropH: 17, height: hgt, margin: 18,
    water: { y: -2.6, color: '#8e9cc8', opacity: .93 }, // the sea of cloud under the mountain
    shapes: [{ c: [0, 60], r: 7.5 }, { a: [0, 53], b: [0, 33], w: 3.3 }, { c: [0, 26], r: 7.5 }, { a: [0, 19], b: [0, 5], w: 3.8 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-4.8, 4.3], b: [4.8, 4.3], color: '#c8b070' } },
    sky: { sun: '#c8d2ff', sunI: .85, sky: '#56669c', ground: '#262c48', hemiI: 2.3, fog: '#2c3458', night: .5, lamps: true, fogNear: 22, fogFar: 88 },
    paint(x, z, inside, d, h) {
      if (!inside) return z > 50 ? (h < .5 ? '#5a5e6a' : '#505460') : (h < .5 ? '#9aa0b4' : '#8a90a6');
      if (z > 52) return h < .3 ? '#7c8088' : h < .7 ? '#868a92' : '#cfd5dc'; // the ledge: the mountain's own grey, a little snow
      if (z > 30) return (Math.floor(z / 1.1) & 1) ? '#c4c8d6' : '#aeb2c4'; // the stair: one tread light, one in shadow
      if (z > 4.5) return Math.abs(x) < 1.1 ? '#b89a50' : ((Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? '#d4d6e0' : '#c6c8d4'); // the way: marble, a gold runner
      const r = Math.hypot(x - AR.c.x, z - AR.c.z); // the court: rings of marble and gold, a star of scorch round the throne
      if (r > AR.r - 1) return '#b89a50';
      if (Math.abs(r - 9.5) < .35 || Math.abs(r - 4) < .25) return '#c8aa5c';
      if (Math.hypot(x - PT.seal.x, z - PT.seal.z) < 2.2) return '#f4f0dc';
      return (Math.floor(r / 2.2) + Math.floor((Math.atan2(x - AR.c.x, z - AR.c.z) + 4) * 3.2)) & 1 ? '#d8dae6' : '#cacddb';
    },
    build(K) {
      const { P } = K, M1 = '#e6e4ea', M2 = '#cfcfdc', GOLD = '#d8b04a', G1 = '#6a6e76';
      // the ledge camp: the last of the mountain's rock, a small fire, two bedrolls
      K.rock(-6.6, 62.4, 1.6, G1); K.rock(5.6, 63.6, 1.2, '#5e626a'); K.rock(6.4, 57.4, .9, G1); K.prop(P.makeCampfire(), PT.fire.x, PT.fire.z);
      K.slab(1.6, 61, 1.7, .7, .1, '#7a6a50', .4); K.slab(3, 59.4, 1.7, .7, .1, '#6a7280', -.3);
      // the stair: low gold-capped posts, cloud on either hand
      for (let z = 51; z > 33; z -= 4.5) for (const s of [-1, 1]) { K.tcyl(K.stat, .2, .24, 1.1, M2, s * 3.5, K.gy(0, z) + .55, z, 6); K.ball(K.stat, .2, GOLD, s * 3.5, K.gy(0, z) + 1.2, z, 0); }
      // the Gate of Hours: two great columns and a lintel, braziers of white fire
      for (const s of [-1, 1]) K.column(s * 4.6, 21.5, 8.5, M1, { r: .7 });
      K.box(K.stat, 11.6, .9, 1.7, M1, 0, TOP + 9.3, 21.5); K.box(K.stat, 12.4, .3, 2, GOLD, 0, TOP + 9.9, 21.5);
      for (const [x, z] of [[-5.6, 29], [5.6, 29]]) K.brazier(x, z, '#dfe8ff', { stand: M2 });
      K.rock(-5.4, 24.6, .8, M2); K.rock(5.8, 23.2, .7, M2);
      // the way: a colonnade (the columns stand in the drop, just off the paving)
      for (let z = 17; z > 7; z -= 4) for (const s of [-1, 1]) K.column(s * 3.4, z, 6, M1, { r: .45 });
      // the court: the throne on its steps, the colonnade behind it, the four judgment pillars, white braziers
      for (let i = 0; i < 3; i++) K.box(K.stat, 9 - i * 1.8, .4, 5 - i * 1, i % 2 ? M2 : M1, 0, TOP + .2 + i * .4, -32 - i * .3);
      K.box(K.stat, 3, 1, 2.2, M1, 0, TOP + 1.7, -33); K.box(K.stat, 3.4, 5.2, .7, M1, 0, TOP + 3.8, -34.2); K.box(K.stat, 3.8, .4, .9, GOLD, 0, TOP + 6.6, -34.2);
      for (const s of [-1, 1]) { K.box(K.stat, .7, 1.2, 2.2, M2, s * 1.6, TOP + 2.5, -33); K.ball(K.stat, .3, GOLD, s * 1.6, TOP + 3.3, -32); K.cone(K.stat, .28, 1.3, GOLD, s * 1.5, TOP + 7.3, -34.2, 4); }
      K.boxCol(0, -32.6, 4.5, 2.6);
      for (let i = -4; i <= 4; i++) { if (i === 0) continue; const a = Math.PI + i * .27; K.column(AR.c.x + Math.sin(a) * (AR.r - .9), AR.c.z + Math.cos(a) * (AR.r - .9), 9, M1, { r: .6 }); }
      for (const [x, z] of [[-13.5, -3], [13.5, -3], [-16, -18], [16, -18]]) K.brazier(x, z, '#dfe8ff', { stand: M2, r: 15, i: 2.4 });
      AR.rings = AR.pil.map(([x, z]) => {
        K.column(x, z, 5.4, M2, { r: .62 }); K.tcyl(K.stat, .5, .5, .1, GOLD, x, TOP + 3.6, z + .66, 10).rotation.x = Math.PI / 2;
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.9, 32), new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: .85, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, TOP + .12, z); ring.visible = false; K.root.add(ring); return ring;
      });
      // the tether (one stretched bar of light), the echo (a figure of lightning), the sentence (a white column over the throne)
      AR.tether = new THREE.Mesh(new THREE.BoxGeometry(.16, .16, 1), new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: .8, depthWrite: false })); AR.tether.visible = false; K.root.add(AR.tether);
      { const e = K.dyn(0, TOP, 0), Y = '#fff3a0', W = '#f4f8ff', o = { basic: true, noShadow: true };
        box(e, .5, 1.1, .3, W, 0, 1.75, 0, o); box(e, .34, .34, .3, Y, 0, 2.55, 0, o); box(e, .2, 1.2, .2, W, -.16, .6, 0, o); box(e, .2, 1.2, .2, W, .16, .6, 0, o);
        const sp = box(e, .1, .1, 2.4, Y, .42, 1.9, .7, o); sp.rotation.x = -.1; cone(e, .14, .4, W, .42, 2.03, 2, 4, o).rotation.x = Math.PI / 2;
        K.P.bake(e); e.visible = false; AR.echo = e; }
      { const m = new THREE.Mesh(new THREE.CylinderGeometry(.7, 1.1, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#fffbe8', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide })); m.position.set(PT.seal.x, TOP + 13, PT.seal.z); K.root.add(m); AR.light = m; }
      K.tick((dt, tt) => {
        if (AR.live >= 0) {
          const b = AR.b, P = AR.pil[AR.live]; AR.rings[AR.live].scale.setScalar(1 + Math.sin(tt * 8) * .06);
          if (b && !b.dead && !b.yielded) { const dx = P[0] - b.pos.x, dz = P[1] - b.pos.z; AR.tether.position.set(b.pos.x + dx / 2, TOP + 2.6, b.pos.z + dz / 2); AR.tether.rotation.y = Math.atan2(dx, dz); AR.tether.scale.z = Math.hypot(dx, dz); } else tetherOff(null);
        }
        if (AR.et > 0) { AR.et -= dt; AR.echo.scale.y = 1 + Math.sin(tt * 30) * .04; if (AR.et <= 0) AR.echo.visible = false; }
        if (AR.light.visible) { AR.light.rotation.y = tt * .3; AR.light.material.opacity = AR.lightK * (.5 + Math.sin(tt * 2.2) * .07); }
      });
      AR.lightK = 1;
    },
  };
}

// the sky of the last morning: the stage's night sky turns to dawn amber once the sentence is served
const NIGHT = { sun: new THREE.Color('#c8d2ff'), sky: new THREE.Color('#56669c'), ground: new THREE.Color('#262c48'), fog: new THREE.Color('#2c3458') };
const DAWN = { sun: new THREE.Color('#ffd6a0'), sky: new THREE.Color('#e8b890'), ground: new THREE.Color('#6a5450'), fog: new THREE.Color('#c89a80') };
const SKYK = { k: 0, want: 0 };
function skyTo(st, k) { const s = st.realm.sky; for (const n in NIGHT) s[n].copy(NIGHT[n]).lerp(DAWN[n], k); s.night = .5 * (1 - k); s.sunI = .85 + .25 * k; }

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done, S0 } = C, R = st.realm, ST = storySites();
  if (!AR.gateUp) { AR.gateUp = true; for (const c of st.gates.arena.grp.children) c.position.y += TOP; } // (the kit's gate is built at height 0: ours stands on the summit)
  const put = (n, x, z, look) => { n.pos.set(x, R.ground(x, z), z); if (look) S.face(n, look); };
  const reach = async (pt, r, o) => { for (;;) { await C.reach(pt, r, o); if (!C.busy) return; await S.until(() => !C.busy); } }; // (never completes while an optional errand runs)
  const lv = (o = 0) => C.lv(o);
  const over = done('c20_fire'); // the sentence is served: no Roye, no white light, the morning sky
  SKYK.k = SKYK.want = over ? 1 : 0; skyTo(st, SKYK.k); AR.light.visible = !over; AR.lightK = 1; resetCourt(g);
  const skyFn = { fn: (dt) => { if (skyFn.dead) return false; if (SKYK.k !== SKYK.want) { SKYK.k += Math.sign(SKYK.want - SKYK.k) * Math.min(Math.abs(SKYK.want - SKYK.k), dt * .07); skyTo(st, SKYK.k); } return true; } }; g.updaters.push(skyFn);
  let roye = over ? null : C.follower('rain', makeRain());
  let prom = null;
  if (!over) { prom = C.npc('c20_prom', makePrometheus(), PT.prom, 1.9); prom.rig.root.scale.setScalar(1.25); }

  // ---- the ledge: nobody slept
  await C.beat('c20_camp', async () => {
    await C.scene(async () => {
      put(roye, PT.royeSit.x, PT.royeSit.z, PT.fire); S.face(p, PT.fire);
      C.shot(PT.fire, 6, 4, 8, 1.1); C.card();
      await S.wait(3.4);
      await S.talk([
        ['none', L('לילה על המדף שמתחת לסלע. אף אחד לא ישן. על הפסגה האור הלבן בוער כמו ירח שני.', 'Night on the ledge under the rock. Nobody slept. On the summit the white light burns like a second moon.')],
        ['none', L('האור מרשה לפרומתאוס ללכת עד המדורה, ולא צעד אחד יותר.', 'The light lets Prometheus walk as far as the fire, and not one step further.')],
        ['c20_prom', L('שני כללים, ואז אשתוק. הברזל נפתח. גזר הדין לא. עד הבוקר הוא ימשוך אותי בחזרה, אלא אם מי שהשם שלו באמת עליו ייקח אותו מרצונו.', 'Two rules, and then I will be quiet. The iron is open. The sentence is not. By morning it will pull me back, unless the one it truly names takes it up of his own will.')],
        ['c20_prom', L('והוא נכתב בשביל טיטאן. אני מתאחה. הוא לא.', 'And it was written for a titan. I mend. He does not.')],
        ['rain', L('אנחנו יודעים, אבא.', 'We know, Father.')],
        ['V', L('קודם הכס. אחר כך מדברים על המחיר. בסדר הזה.', 'First the throne. Then we talk about the price. In that order.')],
        ['rain', L('בסדר הזה.', 'In that order.')],
        ['none', L('אף אחד מהם לא אומר את מה ששניהם יודעים: שהסדר לא משנה את המחיר.', 'Neither of them says what they both know: that the order does not change the price.')],
      ]);
    });
  });

  // ---- optional: a last talk with Prometheus by the fire
  C.side('c20_q1', { at: PT.prom, label: L('ההליכה האחרונה', 'The Last Walk'), cond: () => done('c20_camp') && !done('c20_court') && !!prom, run: async () => {
    await C.scene(async () => {
      C.shot(PT.prom, 3.6, 2.8, 5); S.face(p, PT.prom);
      const k = await S.choose('c20_prom', L('יש לך שאלה אחת לפני שאתם עולים. רואים עלייך.', 'You have one question before you climb. It shows on you.'), [L('איך הוא היה כשהיה ילד?', 'What was he like as a boy?'), L('מה תעשה בבוקר הראשון שלך?', 'What will you do with your first morning?')]);
      if (k === 0) await S.talk([
        ['c20_prom', L('הוא היה בן ארבע כשניסה לשאת גחלת בידיים, כדי להראות אותה לבת של רועה. הוא שרף את שתי כפות הידיים, ולא בכה עד שראה שראיתי.', "He was four when he tried to carry a coal in his hands, to show it to a shepherd's girl. He burned both palms, and did not cry until he saw that I had seen.")],
        ['c20_prom', L('הוא אף פעם לא לקח דבר בשביל עצמו. זאת התכונה הכי מרגיזה שיכולה להיות לגנב.', 'He has never once taken a thing for himself. It is the most infuriating trait a thief can have.')],
      ]);
      else await S.talk([
        ['c20_prom', L('בוקר חופשי. הייתי רוצה לראות מישהו אופה לחם. מההתחלה עד הסוף.', 'A free morning. I should like to watch someone bake bread. From the start to the end.')],
        ['c20_prom', L('ראיתי את האש רק מהצד של מי שנענש עליה. אף פעם לא מהצד של מי שאוכל.', 'I have only ever seen the fire from the side of the one punished for it. Never from the side of the one who eats.')],
      ]);
      C.flag('last_walk', k + 1);
      await S.say('c20_prom', L('לכי. ותשגיחי עליו. הוא עומד לעשות משהו אמיץ, וזה אף פעם לא נגמר טוב במשפחה הזאת.', 'Go. And watch him. He is about to do something brave, and that has never ended well in this family.'));
    });
  } });

  // ---- the stair and the Gate of Hours
  await C.beat('c20_stair', async () => {
    await reach(PT.stair, 3.4, L('עלי במדרגות אל הפסגה', 'Climb the stair to the summit'));
    await S.say('rain', L('עליתי בהן פעם אחת, יחף, עם גחלת בתוך קנה סוף. הן היו ארוכות יותר.', 'I climbed these once, barefoot, with a coal in a hollow reed. They were longer then.'));
    C.checkpoint('stair');
    await reach(PT.gateH, 5, L('המשיכי אל שער השעות', 'Go on to the Gate of Hours'));
    await S.say('V', L('הכלבים של הכס. גריפונים, ורוחות צפון.', "The throne's hounds. Gryphons, and north winds."));
    await C.fight([{ type: 'gryphon', at: PT.gateH, dx: -3, dz: -2, level: lv() }, { type: 'boread', at: PT.gateH, dx: 3, dz: -1, level: lv() }, { type: 'gryphon', at: PT.gateH, dx: 2, dz: -4, level: lv(), delay: 1 }, { type: 'boread', at: PT.gateH, dx: -2, dz: 2, level: lv(), delay: 1.6 }]);
    C.checkpoint('gateH');
    await reach(PT.way, 3.4, L('אל חצר הכס', 'On to the court of the throne'));
    await C.fight([{ type: 'boread', at: PT.way, dx: -1.5, dz: -3, level: lv() }, { type: 'boread', at: PT.way, dx: 1.5, dz: -4, level: lv() }, { type: 'gryphon', at: PT.way, dx: 0, dz: -6, level: lv(1), delay: 1 }]);
  });

  // ---- the court: the bargain
  await C.beat('c20_court', async () => {
    C.checkpoint('gateH');
    await reach(PT.wait, 3.4, L('היכנסי אל חצר הכס', 'Enter the court of the throne'));
    const z0 = C.npc('c20_zeus', makeZeus(), PT.boss, 0); z0.rig.root.scale.setScalar(1.5);
    await C.scene(async () => {
      S.music('omen');
      await g.teleport(PT.bossIn.x - .8, PT.bossIn.z); p.facing = Math.PI; put(roye, PT.bossIn.x + 1.2, PT.bossIn.z + .8, PT.boss);
      C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2.4 }, 5, 3.6, 13, 1.1);
      await S.talk([
        ['none', L('חצר הפסגה. האור הלבן של גזר הדין בוער מעל הכס, ומתחתיו עומד מלך, כאילו זה נר שהוא ביקש.', 'The court of the summit. The white light of the sentence burns over the throne, and under it stands a king, as if it were a lamp he had asked for.')],
        ['c20_zeus', L('הגנב. והיד ששלחתי להביא אותו. אתם מגיעים יחד. אני מודה שאת זה לא תכננתי.', 'The thief. And the hand I sent to fetch him. You arrive together. I admit I did not plan for that.')],
        ['c20_zeus', L('גנבת את מה שאף פעם לא היה שלך.', 'You stole what was never yours.')],
        ['rain', L('אז למה זה השאיר אותם בחיים?', 'Then why did it keep them alive?')],
        ['c20_zeus', L('זה השאיר אותם בחיים, ולימד אותם שמותר לקחת. מי שגונב אש יגנוב כל דבר.', 'It kept them alive, and it taught them that they may take. A thing that will steal fire will steal anything.')],
        ['V', L('הם מבשלים עליה. הם שורפים כדים. אישה באלאיה מכינה מנורות.', 'They cook on it. They fire pots. A woman in Elaia makes lamps.')],
        ['V', L('אף פעם לא ירדת להסתכל. שלחת אנשים כמוני שיסתכלו בשבילך, וסיפרנו לך מה שרצית לשמוע.', 'You never went down to look. You sent people like me to look for you, and we told you what you wanted to hear.')],
        ['c20_zeus', L('אז עסקה. אני לא חסר רחמים. רדו מההר, שניכם. חיו חיי תמותה בכפר הדייגים שלכם. לא אשלח אחריכם שוב.', 'A bargain, then. I am not without mercy. Go down the mountain, both of you. Live a mortal life in your fishing village. I will not send for you again.')],
        ['c20_zeus', L('הטיטאן נשאר. גזר הדין מסתפק בו.', 'The titan stays. The sentence is content with him.')],
        ['rain', L('לא.', 'No.')],
        ['c20_zeus', L('לא שאלת כמה יעלה לך לסרב.', 'You have not asked what it will cost you to refuse.')],
        ['rain', L('אני יודע מאתיים שנה כמה זה עולה. נתתי למישהו אחר לשלם.', 'I have known for two hundred years what it costs. I let someone else pay it.')],
        ['V', L('האש אף פעם לא הייתה שלך. היא רק הייתה אצלך. זה לא אותו דבר.', 'The fire was never yours to own. It was only yours to keep from them. That is not the same thing.')],
        ['c20_zeus', L('אז בואי וקחי ממני את החצר, ציידת קטנה. ונראה מה עוד עומד מעליה כשתסיימי.', 'Then come and take the court from me, little huntress. And we shall see what still stands above it when you have.')],
        ['V', L('Roye. מאחורי העמודים.', 'Roye. Behind the columns.')],
        ['rain', L('Val.', 'Val.')],
        ['V', L('אחר כך. אמרנו אחר כך.', 'After. We said after.')],
      ]);
      await g.fade(1, .5); C.removeNpc('c20_zeus'); put(roye, PT.wait.x, PT.wait.z, PT.boss);
    });
  });

  // ---- Zeus
  let b = null;
  if (!done('c20_boss')) {
    C.checkpoint('gateH'); C.removeNpc('c20_zeus');
    resetCourt(g); AR.cp = 0; st.gate('arena', false); roye.hold = true; put(roye, PT.wait.x, PT.wait.z, PT.boss);
    if (p.pos.z > 2.4) { S.objective(L('היכנסי אל חצר הכס', 'Enter the court of the throne')); g.markTarget = PT.bossIn; await S.until(() => p.pos.z < 2 && !p.dead && !C.busy); g.markTarget = null; S.objective(null); }
    g.fade(0, .6);
    let told = 0;
    g.onZeusJudge = (broke) => {
      if (broke) S.toast(L('האור נקרע מהעמוד. <b>זאוס חשוף</b>: עכשיו!', 'The light tears off the pillar. <b>Zeus is open</b>: now!'), 5000);
      else if (!(told & 1)) { told |= 1; S.toast(L('אור גזר הדין <b>קושר אותו לעמוד</b>, ושום דבר לא פוגע בו. <b>לכי אל העמוד המואר</b>, בין הברקים.', "The sentence's light <b>ties him to a pillar</b>, and nothing hurts him. <b>Walk to the lit pillar</b>, between his bolts."), 7000); }
    };
    b = await C.boss({
      type: 'c20_zeus', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 14 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 2, reset: () => resetCourt(g),
      hint: L('ב<b>כתר הסערות</b> עמדי ברווח, ואז היכנסי למקום שבו הברק כבר פגע. ב<b>שמיים השבורים</b> עמדי צמוד אליו, או ברצועה שבין הטבעות.', 'In the <b>crown of storms</b> stand in a gap, then step into where the lightning has just struck. In <b>broken heaven</b> stand close in to him, or in the band between the rings.'),
      intro: async () => {
        S.toast(L('<b>כתר הסערות:</b> שלוש גזרות, ומיד אחריהן שלוש הגזרות שביניהן.', '<b>Crown of storms:</b> three sectors, and straight after them the three between.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>ההשתקפות:</b> אחרי החנית שלו, דמות של ברק חוזרת עליה מהצד השני של החצר, רגע אחריו.', '<b>The reflection:</b> after his spear, a figure of lightning repeats it from the far side of the court, a moment later.')
        : ph === 2 ? L('<b>השמיים השבורים:</b> שתי טבעות נופלות. <b>עמוד הדין:</b> כשהוא חסין, לכי אל העמוד המואר.', '<b>Broken heaven:</b> two rings fall. <b>The judgment pillar:</b> when he is immune, walk to the lit pillar.')
          : L('<b>הרעם האחרון:</b> חנית, כתר ושמיים שבורים, זה אחרי זה. אחריהם הוא חשוף.', '<b>The last thunder:</b> spear, crown and broken heaven, one after another. After them he is open.'), 7000),
    });
    g.onZeusJudge = null; g.markTarget = null; resetCourt(g);
    C.flag('zeus_defeated', 1); C.story.done.add('c20_boss'); g.autosave();
  }
  if (roye) roye.hold = false;

  // ---- the last fire
  await C.beat('c20_fire', async () => {
    const zAt = b ? { x: b.pos.x, z: b.pos.z } : { x: 0, z: -22 };
    if (!b) { const z1 = C.npc('c20_zeus', makeZeus(), zAt, 0); z1.rig.root.scale.setScalar(1.5); }
    const rAt = { x: -1.6, z: -20.5 }, vAt = { x: 2.4, z: -14 }, pAt = { x: 1.2, z: -22.6 };
    await C.scene(async () => {
      await g.fade(1, .8);
      if (b) { b.pos.x = 5.2; b.pos.z = -24.5; b.facing = -1.2; }
      else put(g.npcs.c20_zeus, 5.2, -24.5, PT.seal);
      await g.teleport(vAt.x, vAt.z); S.face(p, PT.seal); put(roye, vAt.x - 1.8, vAt.z - .6, PT.seal); put(prom, 0, 1.5, PT.seal);
      C.shot({ x: 1.5, z: -22, y: 2 }, 6, 4, 13, 50); S.music(null); await g.fade(0, 1.4);
      await S.talk([
        ['none', L('הברק כבה ביד שלו כמו מנורה בלי שמן. הוא מביט בו כאילו זה לא קרה אף פעם.', 'The bolt goes out in his hand like a lamp with no oil. He looks at it as if it had never done that before.')],
        ['c20_zeus', L('מספיק.', 'Enough.')],
        ['c20_zeus', L('ניצחת את השופט. הרימי את הראש. גזר הדין עוד שם.', 'You have beaten the judge. Look up. The sentence is still there.')],
        ['none', L('מעל הכס, האור הלבן לא זז. הוא שייך לזאוס כמו שהגאות שייכת לחוף.', 'Over the throne, the white light has not moved. It belongs to Zeus the way the tide belongs to the shore.')],
        ['c20_zeus', L('אני כתבתי אותו. אני לא יכול למחוק אותו. זה מה שעושה אותו חוק ולא מצב רוח.', 'I wrote it. I cannot unwrite it. That is what makes it law and not temper.')],
        ['c20_zeus', L('עד הבוקר הוא ייקח את הטיטאן בחזרה. הוא רק רוצה שם.', 'By morning it will have the titan back. All it ever wanted was a name.')],
      ]);
      S.music('fate'); C.shot({ x: 0, z: -10, y: 1.8 }, 5, 3.4, -9, 1.2);
      const w = S.walk(prom, { x: pAt.x, z: pAt.z + 1.4 }, 2.6);
      await S.talk([
        ['none', L('צעדים על המדרגות מאחוריהם. פרומתאוס טיפס את ההר לבדו, והאור מושך אותו בפרקי הידיים כמו חבל שמגלגלים.', 'Footsteps on the stair behind them. Prometheus has climbed the mountain alone, the light drawing him by the wrists like a rope being wound in.')],
        ['none', L('הוא עובר על פניהם אל הכס, ומושיט את הידיים אל האור, כמו שמושיטים אותן למי שקושר.', 'He walks past them to the throne, and holds his hands out to the light, the way you hold them out to the one who ties.')],
      ]);
      await w; put(prom, pAt.x, pAt.z, PT.seal);
      C.shot({ x: 0, z: -22, y: 1.8 }, 4.6, 3, 7, 1.3);
      await S.say('c20_prom', L('אני מכיר את הדרך. כבר עשיתי את זה פעם.', "I know the way. I have done this before."));
      await S.walk(roye, { x: rAt.x + 1.6, z: rAt.z - 1.4 }, 3.4); S.face(roye, prom.pos); S.face(prom, roye.pos);
      await S.talk([
        ['rain', L('לא.', 'No.')],
        ['none', L('Roye אוחז בפרקי הידיים של אבא שלו, ומוריד אותם.', "Roye takes his father's wrists, and lowers them.")],
        ['rain', L('עמדת במקומי מאתיים שנה. שב, אבא.', 'You have stood in my place for two hundred years. Sit down, Father.')],
        ['c20_prom', L('Roye. אני יכול לשאת את זה. זה נבנה בשביל משהו כמוני. אותך זה פשוט יגמור.', 'Roye. I can bear it. It was built for something like me. You it will simply end.')],
        ['rain', L('אני יודע. אתנה נתנה לי לקרוא.', 'I know. Athena let me read it.')],
      ]);
      if (C.flag('last_walk') === 1) await S.talk([
        ['c20_prom', L('אתה עדיין מראה את הגחלת לבת של הרועה.', "You are still showing the coal to the shepherd's girl.")],
        ['rain', L('מישהו צריך.', 'Somebody has to.')],
      ]);
      await S.walk(roye, rAt, 2.6); S.face(roye, p.pos); S.face(p, roye.pos);
      C.shot({ x: (rAt.x + vAt.x) / 2, z: (rAt.z + vAt.z) / 2, y: 1.6 }, 5.5, 2.8, 5, 1.3);
      await S.talk([
        ['rain', L('ביקשת שלא אחליט לבד.', 'You asked me not to decide alone.')],
        ['V', L('ביקשתי.', 'I did.')],
        ['rain', L('אז אני לא מחליט לבד. אני אומר לך מה אני רוצה, ומבקש שתתני לי.', "So I'm not. I am telling you what I want, and asking you to let me.")],
        ['V', L('יש דרך אחרת. תמיד יש דרך אחרת. אימנו אותי למצוא אותן.', 'There is another way. There is always another way. I was trained to find them.')],
        ['rain', L('נכון. וחיפשת. ראיתי אותך מחפשת כל הדרך במעלה ההר.', 'You were. And you looked. I watched you look the whole way up the mountain.')],
        ['rain', L('אין, Val. יש הוא או אני. וזה הייתי אני. זה תמיד הייתי אני. רק נתתי לו להגיד אחרת.', "There isn't one, Val. There is him or me. And it was me. It was always me. I only let him say otherwise.")],
        ['V', L('רק עכשיו קיבלתי אותך בחזרה.', 'I only just got you back.')],
        ['rain', L('אני יודע. אבל קיבלת. החלק הזה קרה. אף אחד לא יכול לקחת את מה שכבר קרה.', 'I know. But you did. That part happened. Nobody can take the part that happened.')],
      ]);
      if (C.flag('letter_read')) await S.say('rain', L('כתבת שתראי לי את ההבדל כל החיים שלך. הראית לי. זה הספיק. זה היה יותר ממה שידעתי לבקש.', 'You wrote that you would show me the difference for the rest of your life. You showed me. It was enough. It was more than I knew to ask for.'));
      else if (done('c14_q2')) await S.say('rain', L('מה שאמרתי לך ליד המדורה, בדרך אל הארכיון. לא שיניתי את דעתי על שום מילה.', 'What I told you by the fire, on the way to the archive. I have not changed my mind about a word of it.'));
      await S.talk([
        ['V', L('אל תבקש ממני לשכוח אותך.', 'Do not ask me to forget you.')],
        ['rain', L('אני מבקש שתזכרי אותי, ותחיי.', 'I am asking you to remember me, and live.')],
        ['none', L('היא מוציאה את הטבעת שלו, זאת שנשאה מהלילה שבו לקחו אותו, ומנסה לשים אותה על היד שלו.', 'She takes out his ring, the one she has carried since the night they took him, and tries to put it on his hand.')],
        ['rain', L('תשמרי אותה. אני רוצה לדעת איפה היא.', 'Keep it. I would like to know where it is.')],
        ['rain', L('המפתח, Val.', 'The key, Val.')],
        ['none', L('היא מתירה את המפתח מהחגורה, ליד הסרט הכחול. שלחו אותה פעם למסור אותו. זה הדבר היחיד שהיא מוסרת.', 'She unties the key from her belt, beside the blue ribbon. She was sent, once, to hand him over. This is the only thing she ever hands over.')],
      ]);
      await S.walk(roye, { x: -.6, z: -24.6 }, 2.2); S.face(roye, PT.seal);
      C.shot({ x: -.3, z: -25.5, y: 2 }, 5, 3.2, 8, 1.2);
      await S.talk([
        ['c20_zeus', L('אז תגיד את זה. זה חייב להיאמר. מרצונך.', 'Say it, then. It must be said. Freely.')],
        ['rain', L('אני Roye, בן פרומתאוס. אני לקחתי את האש. בשתי הידיים שלי. והייתי לוקח אותה שוב.', 'I am Roye, son of Prometheus. I took the fire. With my own two hands. And I would take it again.')],
        ['rain', L('גזר הדין שלי. אני לוקח אותו מרצוני. אף אחד לא ביקש ממני, ומישהי אחת ביקשה שלא.', 'The sentence is mine. I take it freely. Nobody asked me to, and one person asked me not to.')],
        ['none', L('הוא מצמיד את המפתח של הפייסטוס אל האור, במקום שאין בו מנעול, ומסובב בכל זאת. משהו עתיק מאוד נפתח.', "He sets Hephaestus' key against the light, where there is no lock, and turns it anyway. Something very old opens.")],
      ]);
      S.sfx('door_stone'); g.shake?.(.3);
      await S.say('none', L('האור עוזב את הכס. הוא עוזב את פרקי הידיים של פרומתאוס. הוא בא אל Roye כמו גאות, בלי למהר, כי אמרו לו לאן ללכת.', "The light leaves the throne. It leaves Prometheus' wrists. It comes to Roye the way the tide comes in, without hurry, because it has been told where to go."));
    });
    // she goes to him: the last steps are hers
    AR.light.position.set(-.6, TOP + 13, -24.6); AR.lightK = .7; SKYK.want = .25; roye.hold = true;
    S.objective(L('לכי אל Roye', 'Go to Roye'));
    g.markTarget = { x: -.6, z: -23.2 }; await S.until(() => Math.hypot(p.pos.x + .6, p.pos.z + 23.4) < 2.3); g.markTarget = null; S.objective(null);
    await C.scene(async () => {
      S.face(p, roye.pos); S.face(roye, p.pos);
      C.shot({ x: -.2, z: -24, y: 1.6 }, 3.6, 2.4, 4.6, 1.4);
      await S.talk([
        ['rain', L('זה חם. חשבתי שזה יהיה... Val, זה פשוט חם.', "It's warm. I thought it would be... Val, it is only warm.")],
        ['V', L('אני כאן. אני לא הולכת לשום מקום.', "I'm here. I'm not going anywhere.")],
        ['rain', L('את כן. את הולכת הביתה. תדליקי מנורה. שהבית לא יהיה חשוך.', "Yes you are. You're going home. Light a lamp. Don't let the house be dark.")],
        ['V', L('אני מבטיחה.', 'I promise.')],
      ]);
      if (C.flag('last_walk') === 2) await S.talk([['rain', L('אבא. לך תראה מישהו אופה לחם.', 'Father. Go and watch someone bake bread.')], ['c20_prom', L('אלך.', 'I will.')]]);
      await S.talk([
        ['none', L('הוא מזמזם את שני הצלילים הראשונים של השיר מהחתונה. בזיוף, כמו ששר ליד הרשת. זה כל מה שיישאר לה ממנו.', 'He hums the first two notes of the song from the wedding. Out of tune, the way he sang at the net. It is all she will have of it.')],
      ]);
      S.sfx('pan_mid'); await S.wait(.9); S.sfx('pan_hi'); await S.wait(1.6);
      await S.say('none', L('הוא מסתכל עליה כשהאור נסגר.', 'He is looking at her when the light closes.'));
      g.flash?.(.9, '#fff6e0'); S.music(null);
      const at = V3(roye.pos.x, roye.pos.y + 1.2, roye.pos.z);
      C.removeNpc('rain'); roye = null; AR.light.visible = false; SKYK.want = 1;
      g.fx.spawn(at, 22, { colors: ['#ffd08a', '#ff9a4a', '#fff0c0'], speed: .9, life: 2.6, gravity: -1.1, spread: .5 });
      await S.wait(1.4);
      g.fx.spawn(at, 10, { colors: ['#ffd08a', '#fff0c0'], speed: .5, life: 3, gravity: -.9, spread: .4 });
      await S.wait(2.6);
      await S.talk([
        ['none', L('אין שום קול. במקום שבו עמד, כמה גיצים תלויים רגע באוויר, כמו גיצים של אש בישול, ועולים.', 'There is no sound. Where he stood, a few embers hang in the air a moment, like the sparks off a cooking fire, and go up.')],
        ['none', L('היד שלה עדיין מושטת. הטבעת בתוכה.', 'Her hand is still held out. The ring is in it.')],
      ]);
      await S.wait(2);
      C.shot({ x: pAt.x, z: pAt.z, y: 2 }, 5, 3.2, 8, 1);
      await S.talk([
        ['none', L('פרומתאוס עומד בלי שום דבר על פרקי הידיים, בפעם הראשונה מזה מאתיים שנה. הוא לא מסתכל עליהם. הוא מסתכל על המקום שבו עמד הבן שלו.', 'Prometheus stands with nothing on his wrists, for the first time in two hundred years. He does not look at them. He looks at the place where his son stood.')],
        ['c20_zeus', L('זה שולם. לא חשבתי שהוא יעשה את זה.', 'It is paid. I did not think he would.')],
        ['c20_prom', L('לא. אף פעם לא חשבת שהם יעשו. זאת תמיד הייתה כל הטעות שלך.', 'No. You never did think they would. That was always the whole of your mistake.')],
        ['c20_zeus', L('האש שלהם. לא אבקש אותה שוב. לא נשאר לי במה לבקש.', 'The fire is theirs. I will not ask for it again. I have nothing left to ask with.')],
        ['none', L('Val לא אומרת דבר. פרומתאוס כורע לידה, לאט, כמו מי ששכח איך.', 'Val says nothing. Prometheus kneels beside her, slowly, like someone who has forgotten how.')],
        ['c20_prom', L('אין לי מה לתת לך שיהיה בגודל של זה.', 'I have nothing to give you that is the size of this.')],
        ['c20_prom', L('אני יכול לרדת איתך מההר. אם תרצי שמישהו ילך לידך.', 'I can walk down the mountain with you. If you will have the company.')],
      ]);
      C.shot({ x: 0, z: -16, y: 3 }, 16, 12, 26, .6);
      await S.wait(2.5);
      await S.say('none', L('מעבר לשפת הענן עולה שחר. למטה, רחוק מאוד, אלף ארובות קטנות מתחילות לעשן.', 'Over the rim of the cloud, dawn comes up. Far below, very far, a thousand small chimneys begin to smoke.'));
      await g.fade(1, 2.4);
    });
    for (const k of ['sentence_accepted_by_roye', 'prometheus_freed', 'roye_dead', 'val_survives', 'zeus_defeated']) C.flag(k, 1);
    if (b) { try { b.dispose(); } catch (e) { /* */ } g.enemies = g.enemies.filter((e) => e !== b); } C.removeNpc('c20_zeus');
  });
  if (roye) { C.removeNpc('rain'); roye = null; } AR.light.visible = false; SKYK.k = SKYK.want = 1; skyTo(st, 1);

  // ---- the epilogue: Elaia. From here on she is in the world, not the stage (S0: the story API that does not wait for the stage)
  const W = g.world, V = (x, y, z) => V3(x, y, z), gy = (q) => W.ground(q.x, q.z);
  const gateAt = ST.yd(0, 5.4), doorAt = ST.yd(.4, 2.2), laneAt = off(ST.home, ST.sea, 20), damasAt = off(off(ST.home, ST.sea, 13), ST.sea + Math.PI / 2, 2.4);
  const cont = g.interactables.find((q) => q.kind === 'story' && q.label && q.label.en === 'Continue: The Last Fire'); if (cont) g.removeInteract(cont); // (chapter.js's way back into the stage: there is nothing to go back to)
  let lamp = null;
  await C.beat('c20_home', async () => {
    S0.setCutscene(true); S0.objective(null);
    if (st.here()) { for (const k of ['c20_prom', 'c20_zeus']) C.removeNpc(k); await st.leave(laneAt, { dark: true }); } else { await g.fade(1, .6); await g.teleport(laneAt.x, laneAt.z); }
    prom = null; W.sky.hour = 19.1; p.facing = ST.sea + Math.PI;
    const hy = gy(ST.home);
    S0.camTo(V(laneAt.x + Math.sin(ST.sea) * 9 + 3, gy(laneAt) + 5, laneAt.z + Math.cos(ST.sea) * 9), V(ST.home.x, hy + 2, ST.home.z), 50);
    S0.music('village');
    await S0.talk([
      ['none', L('הדרך הביתה נמשכה אחד עשר ימים. היא לא ספרה אותם. פרומתאוס ספר.', 'The road home took eleven days. She did not count them. Prometheus did.')],
    ]);
    const myr = S0.npc('c20_myrine', makeCrafter(4, '#c8703a'), ST.yd(1.3, 6), ST.sea);
    const pr = S0.npc('c20_prom', makePrometheus(), off(laneAt, ST.sea + Math.PI / 2, 1.8), ST.sea + Math.PI); pr.rig.root.scale.setScalar(1.25);
    const dm = S0.npc('c20_damas', makeFarmer(6), damasAt, ST.sea - Math.PI / 2);
    await g.fade(0, 1.8);
    await S0.talk([
      ['none', L('אלאיה, בין ערביים. מכל ארובה ברחוב עולה עשן. מישהו צולה דג. מישהו צועק על ילד שייכנס כבר.', 'Elaia, at dusk. Smoke rises from every chimney in the street. Someone is grilling a fish. Someone is shouting at a child to come in.')],
      ['c20_prom', L('אז ככה זה נראה מהצד הזה.', 'So this is what it looks like from this side.')],
    ]);
    S0.camFollow(3); S0.setCutscene(false);
    // optional: a neighbour on the lane (A Hearth for Tomorrow)
    let side = null;
    if (!done('c20_q2')) side = g.addInteract({ pos: damasAt, label: L('אח למחר', 'A Hearth for Tomorrow'), r: 2.6, h: 1.6, kind: 'quest', cond: () => !g.cutscene && !C.busy, onUse: async () => {
      g.removeInteract(side); side = null; C.busy = true; S0.setCutscene(true);
      try {
        S0.face(p, damasAt); S0.face(dm, p.pos);
        await S0.talk([
          [C.flag('damas') ? 'c20_damas' : 'none', C.flag('damas') ? L('את. הבאת לי מים כשהחיה עברה. לא שכחתי.', 'You. You brought me water when the beast came through. I have not forgotten.') : L('שכן יושב על גדר האבן, ליד סיר שעומד על שלוש אבנים. הוא מזהה אותה.', 'A neighbour sits on the stone wall, by a pot standing on three stones. He knows her.')],
          ['c20_damas', L('הדייג. הוא בא אחרייך?', 'The fisherman. Is he coming along behind you?')],
          ['V', L('לא. הוא לא חוזר.', "No. He isn't coming back.")],
          ['none', L('דמאס לא אומר שהוא מצטער. הוא מזיז את עצמו על הגדר, שיהיה מקום.', 'Damas does not say he is sorry. He moves along the wall, so there is room.')],
          ['c20_damas', L('מאז האפר אנחנו מחזיקים אש אחת דולקת ברחוב. כל לילה בבית אחר. הלילה אצלי. את לא חייבת לדבר.', 'Since the ash we keep one fire burning on this street. A different house each night. Tonight is mine. You do not have to talk.')],
          ['none', L('היא יושבת רגע. הסיר מבעבע. אף אחד לא שואל אותה כלום.', 'She sits a moment. The pot simmers. Nobody asks her anything.')],
        ]);
        C.story.done.add('c20_q2'); g.autosave();
      } finally { C.busy = false; S0.setCutscene(false); }
    } });
    S0.objective(L('לכי הביתה', 'Go home'));
    g.markTarget = gateAt; await S0.until(() => S0.near(gateAt, 3) && !C.busy && !g.cutscene); g.markTarget = null; S0.objective(null);
    if (side) { g.removeInteract(side); side = null; }
    S0.setCutscene(true);
    pr.pos.set(ST.yd(-1.4, 6.6).x, 0, ST.yd(-1.4, 6.6).z); pr.pos.y = gy(pr.pos); S0.face(pr, myr.pos); S0.face(p, myr.pos); S0.face(myr, p.pos);
    S0.camTo(V(gateAt.x + Math.sin(ST.sea) * 6 + 2.5, gy(gateAt) + 3, gateAt.z + Math.cos(ST.sea) * 6), V(gateAt.x, gy(gateAt) + 1.3, gateAt.z), 1.4);
    await S0.talk(done('c5_q1') || C.flag('myrine') ? [
      ['c20_myrine', L('אמרתי לך שכשתחזרי יהיה לך כאן מקום לעמוד בו.', 'I told you that when you came back there would be a place for you to stand here.')],
      ['c20_myrine', L('גרפתי את האפר מהסף. כל שבוע. שלא תחזרי אליו.', 'I swept the ash off the threshold. Every week. So you would not come home to it.')],
    ] : [
      ['c20_myrine', L('את אשתו של הדייג. אני מירינה, הקדרית. גרפתי את האפר מהסף שלך. מישהו היה צריך.', "You are the fisherman's wife. I am Myrine, the potter. I swept the ash off your threshold. Somebody had to.")],
    ]);
    await S0.talk([
      ['none', L('היא מסתכלת מעבר לכתף של Val, אל הדרך הריקה, ומבינה. היא לא שואלת.', "She looks past Val's shoulder, down the empty lane, and understands. She does not ask.")],
      ['c20_myrine', L('הכנתי לך מנורה. חרס פשוט. היא לא יפה, אבל היא לא נשברת.', 'I made you a lamp. Plain clay. It is not pretty, but it does not break.')],
      ['c20_myrine', L('לא הדלקתי אותה. חשבתי שזה לא שלי להדליק.', 'I did not light it. I thought that was not mine to do.')],
    ]);
    if (done('c18_q1')) await S0.say('none', L('על השער תלויה רצועת אריג שלא הייתה שם: שני שמות ארוגים בה, זה ליד זה. מישהי בשם קליאו שלחה אותה עם רועה.', 'On the gate hangs a strip of weaving that was not there before: two names woven into it, side by side. A woman called Kleio sent it with a shepherd.'));
    if (C.flag('smith_debt')) await S0.say('none', L('האח בפנים תוקנה. האבנים הוצמדו בסיכות ברזל, בעבודה טובה מדי בשביל כפר דייגים.', 'The hearth inside has been mended. The stones are pinned with iron, in work far too fine for a fishing village.'));
    if (C.flag('hermes_delivery')) await S0.say('none', L('על הסף מונחת נוצה אחת, ותחתיה חתיכת חרס: ״המרוץ לא נגמר. הוא רק רץ קדימה.״', 'On the threshold lies a single feather, and under it a potsherd: "The race is not over. He has only run on ahead."'));
    S0.camFollow(3); S0.setCutscene(false);
    S0.objective(L('הניחי את המנורה על אדן החלון', 'Set the lamp on the window sill'));
    g.markTarget = doorAt; await S0.interact(doorAt, L('להניח את המנורה', 'Set down the lamp'), 2.6, 1.5); g.markTarget = null; S0.objective(null);
    S0.setCutscene(true);
    // the lamp: plain clay, a small flame (no light of its own: the flame is its glow)
    lamp = new THREE.Group(); tcyl(lamp, .16, .11, .1, '#b86a3a', 0, .05, 0, 8); box(lamp, .1, .05, .14, '#b86a3a', 0, .07, .17); tcyl(lamp, .05, .05, .03, '#8a4a28', 0, .11, 0, 6);
    const flame = cone(lamp, .045, .16, '#ffc060', 0, .2, .2, 5, { basic: true, noShadow: true }); flame.visible = false;
    lamp.position.set(doorAt.x + Math.sin(ST.sea + Math.PI / 2) * 1.1, gy(doorAt) + .02, doorAt.z + Math.cos(ST.sea + Math.PI / 2) * 1.1); g.scene.add(lamp);
    pr.pos.set(lamp.position.x + Math.sin(ST.sea) * 1.5, 0, lamp.position.z + Math.cos(ST.sea) * 1.5); pr.pos.y = gy(pr.pos); S0.face(pr, lamp.position); S0.face(p, lamp.position);
    S0.camTo(V(lamp.position.x + Math.sin(ST.sea) * 4.5 + 1.6, lamp.position.y + 2.2, lamp.position.z + Math.cos(ST.sea) * 4.5), V(lamp.position.x, lamp.position.y + .7, lamp.position.z), 1.3);
    S0.music('fate');
    await S0.talk([
      ['none', L('היא מניחה את המנורה מתחת לחלון שפונה אל הים. אין לה במה להדליק.', 'She sets the lamp down under the window that faces the sea. She has nothing to light it with.')],
      ['none', L('פרומתאוס פותח את כף היד. הגחלת שבתוכה קטנה מאוד. הוא מקרב אותה אל הפתיל.', 'Prometheus opens his hand. The coal in it is very small. He holds it to the wick.')],
    ]);
    flame.visible = true; S0.sfx('fire_conjure', { vol: .4 });
    g.fx.spawn(V(lamp.position.x, lamp.position.y + .3, lamp.position.z), 6, { colors: ['#ffd08a', '#ff9a4a'], speed: .5, life: 1.2, gravity: -.8, spread: .2 });
    await S0.wait(1.2);
    await S0.talk([
      ['c20_prom', L('הבן שלי נתן להם את האש פעמיים.', 'My son gave them the fire twice.')],
      ['c20_prom', L('פעם אחת בידיים. ופעם אחת בכל השאר.', 'Once with his hands. And once with everything else.')],
      ['none', L('ליד המנורה Val מניחה שתי כוסות חרס. ליד השנייה היא שמה את האבזם הקרוע של המעיל שלו.', 'Beside the lamp Val sets out two clay cups. Beside the second she lays the torn clasp of his cloak.')],
      ['none', L('היא מנסה לזמזם את השיר מהחתונה. יש לה את שני הצלילים הראשונים, השניים שהוא נתן לה על ההר, ושום דבר אחריהם.', 'She tries to hum the song from the wedding. She has the first two notes, the two he gave her on the mountain, and nothing after them.')],
    ]);
    S0.music(null); await S0.wait(.6); S0.sfx('pan_mid'); await S0.wait(.9); S0.sfx('pan_hi'); await S0.wait(1.8);
    await S0.talk([
      ['none', L('היא מזמזמת את השניים. את השאר היא משאירה לים.', 'She hums the two. The rest she leaves to the sea.')],
    ]);
    await g.fade(1, 2.2);
    S0.removeNpc('c20_myrine'); S0.removeNpc('c20_damas'); S0.removeNpc('c20_prom');
    W.sky.hour = 6.3;
    await S0.talk([
      ['none', L('פרומתאוס הולך לפני האור. טיטאנים לא טובים בפרידות. על הגדר הוא משאיר כיכר לחם, עוד חמה.', 'Prometheus leaves before light. Titans are poor at goodbyes. On the wall he leaves a loaf of bread, still warm.')],
      ['none', L('המנורה דולקת כל הלילה. בבוקר היא עדיין דולקת.', 'The lamp burns all night. In the morning it is still burning.')],
      ['none', L('Val קמה.', 'Val gets up.')],
    ]);
    C.flag('epilogue_complete', 1);
  });

  // ---- credits; then the world is hers. c20_end is the very last step
  await C.beat('c20_end', async () => {
    S0.setCutscene(true); S0.objective(null); await g.fade(1, .3);
    if (st.here()) await st.leave(doorAt, { dark: true });
    if (Math.hypot(p.pos.x - doorAt.x, p.pos.z - doorAt.z) > 12) await g.teleport(doorAt.x, doorAt.z);
    if (!lamp) W.sky.hour = 6.3;
    p.facing = ST.sea;
    S0.music('theme');
    await S0.narrate([
      { big: true, text: L('שבועת הנחש', "The Serpent's Oath") },
      L('האש האחרונה', 'The Last Fire'),
      L('הדרך של Val נגמרת כאן. האש לא.', "Val's road ends here. The fire does not."),
      L('תודה שהלכתם אותה איתה.', 'Thank you for walking it with her.'),
      { big: true, text: L('לזכרו של Roye', 'In memory of Roye') },
    ]);
    S0.music(null); g.musicAuto = true;
    S0.camFollow(50);
    C.flag('campaign_complete', 1); C.flag('val_survives', 1);
  });
  skyFn.dead = true;
}

// where she stands when it is all over: her own door
function exit() { const ST = storySites(); return ST.yd(.4, 2.2); }

export default { n: 20, title: L('האש האחרונה', 'The Last Fire'), setup, stage, run, exit };
