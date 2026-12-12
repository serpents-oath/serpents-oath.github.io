// Chapter 10: Three Mouths, One Heart (Roy 25.11, campaign package CH10). The road from Charon's far landing to the gate
// of Hades. Cerberus knows Val (she petted him in chapter 3 and promised him a stick: she carries it), but a new collar
// sits on his three necks, fed by three conduits and a forged order with Olympus's seal: "the living woman comes to harm
// the dead". Dione, the shade who keeps the gatehouse, teaches his three voices. The fight breaks the collar, not the dog.
// Stage: the landing, Dione's forecourt and the spring of memory, the gatehouse, the conduit court, the threshold (arena).
// Boss: CERBERUS (yields; the collar breaks a ring at each phase): Left Fang (cone, low growl), Right Breath (strip, rising
// whistle), Centre Pounce (landing circle, double bark, then open), Collar Relay (the pylons burst in order: touch one to
// break the chain), Triple Watch (two heads in sequence, then the middle one pauses).
// Beats: c10_dione c10_gatehouse c10_conduits c10_boss c10_end. Optional: c10_q1 (A Bowl for the Gate), c10_q2 (The False Order).
// Flags set: cf_cerberus_freed, cf_gate_open, cf_dione_bowl (q1), cf_false_order (q2). Read (optional): cf_stick, cf_styx_crossed.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone } from '../models.js';
import { addOutline } from '../render.js';
import { batchRig } from '../rigbatch.js';
import { makeCerberus } from '../cast.js';
import { teleSector } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';
import { fitBody, solidBody } from './bodyfit.js';
import { makeRiverShade } from './ch09.js';

Object.assign(NAMES, {
  dione: { n: { he: 'דיונה', en: 'Dione' }, c: '#c8b8f0' },
  c10_cerberus: { n: { he: 'קרברוס', en: 'Cerberus' }, c: '#ff6a4a' },
  c10_shade: { n: { he: 'צל מבוהל', en: 'A frightened shade' }, c: '#a6ece6' },
});

// Dione's little hound: the shade of a dog that still waits at the gatehouse door
function makeHoundShade() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const C = '#b8a8e0', D = '#8676b0';
  ball(body, .2, C, 0, .34, 0, 1).scale.set(.8, .75, 1.5); ball(body, .13, C, 0, .5, .3, 1); box(body, .09, .07, .14, D, 0, .46, .42);
  for (const s of [-1, 1]) { cone(body, .04, .12, D, s * .07, .64, .27, 3); tcyl(body, .035, .03, .26, D, s * .1, .13, .2, 4); tcyl(body, .035, .03, .26, D, s * .1, .13, -.2, 4); box(body, .03, .03, .02, '#1a1430', s * .05, .53, .41, { basic: true, noShadow: true }); }
  tcyl(body, .025, .015, .26, D, 0, .44, -.36, 4).rotation.x = -.9;
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  const r = { root, body, static: true }; batchRig(r); return r;
}
// the guardian with the false collar: an ember that burns on the middle collar while the order holds him
function makeCollared() {
  const r = makeCerberus(); r.tick = null; // (posed by the type's animate below, once a frame)
  r.ember = ball(r.necks[1].nk, .09, '#ff5a2a', 0, .27, .3, 1, { basic: true, noShadow: true });
  return r;
}
const CA = { mode: 'guard', moving: false, speed: 1, look: null };
function animate(rig, dt, an, e) {
  CA.mode = e && e.yielded ? 'calm' : an.windup > 0 || an.attackT >= 0 || (e && e.stunT > 0) ? 'growl' : 'guard'; CA.moving = !!an.moving; CA.speed = an.speed ?? 1;
  rig.pose(dt, CA);
}

// ---------------------------------------------------------------- the threshold: three pylons that feed the collar
const AR = { c: { x: 0, z: -44 }, r: 14, py: [], boss: null, g: null, rings: 3, dog: null, sec: null, secA: 0, secDone: true };
const PY_AT = [[-9.5, -40.5], [9.5, -40.5], [0, -54]];
const EMB = { colors: ['#ffffff', '#ff8a4a', '#8a2a1a'], speed: 5, life: .7, gravity: 6 }, HV = { heavy: true }, tmp = new THREE.Vector3();
const POSE_CALM = { mode: 'calm', moving: false, speed: 1, look: null }, POSE_REST = { mode: 'rest', moving: false, speed: 1, look: null };
function setRings(n) { AR.rings = n; for (let i = 0; i < AR.py.length; i++) AR.py[i].gem.visible = i < n; }
function resetArena() { setRings(3); for (const P of AR.py) { P.live = false; P.Z = null; } AR.secDone = true; }
function breakRing(b) {
  const i = AR.rings - 1; if (i < 0) return; const P = AR.py[i];
  setRings(i); b.g.fx.spawn(tmp.set(P.x, 2.6, P.z), 22, EMB); b.g.fx.spawn(tmp.set(b.pos.x, 3, b.pos.z), 16, EMB); b.g.S?.sfx?.('ward_break');
  if (i === 0 && b.rig.ember) b.rig.ember.visible = false;
}
// Val lays a hand on a pulsing pylon: the relay is cut, every blast still owed is gone, and the collar chokes him still
function interrupt(i) {
  const P = AR.py[i], b = AR.boss; if (!P.live || !b || b.dead || b.yielded) return;
  for (const Q of AR.py) { if (!Q.live) continue; const k = b.zones.indexOf(Q.Z); if (k >= 0 && !Q.Z.hit) { Q.Z.T.kill(); b.zones.splice(k, 1); } Q.live = false; Q.Z = null; }
  AR.g.fx.spawn(tmp.set(P.x, 2.2, P.z), 14, EMB); b.stun(3.4);
  AR.g.S?.toast?.(L('הממסר נקטע. הקולר חונק אותו לרגע: <b>עכשיו!</b>', 'The relay is cut. The collar chokes him for a moment: <b>now!</b>'), 4000);
}
const inSec = (v) => { const dx = v.pos.x - AR.secX, dz = v.pos.z - AR.secZ; let d = Math.abs(Math.atan2(dx, dz) - AR.secA) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return Math.hypot(dx, dz) < 8.5 + (v.radius || .4) && d < .88; };

function setup(g) {
  AR.g = g;
  registerCBoss('c10_cerberus', {
    name: L('קרברוס', 'Cerberus'), title: L('שומר השער, בקולר שאינו שלו', 'Guardian of the gate, in a collar not his own'),
    make: makeCollared, animate, hp: 1000, dmg: 23, speed: 3.9, radius: 3, height: 3.6, /* (Roy 11.12: was 1.9, 12.12: 2.6 then 3.0 = the body's p85; the body is 8 m long, she could stand inside its front and back) */ scale: 2.5, keep: 5.2, color: '#29252f', splash: ['#ffffff', '#ff8a4a', '#29252f'],
    leash: { x: AR.c.x, z: AR.c.z, r: 10.5 }, yield: true, gap: 1, firstWait: 2.2,
    onSpawn: (b) => { AR.boss = b; },
    phases: [
      { hp: 1, attacks: ['fang', 'breath', 'pounce'] },
      { hp: .7, attacks: ['fang', 'breath', 'pounce', 'relay'], onEnter: (b) => breakRing(b) },
      { hp: .35, attacks: ['fang', 'breath', 'pounce', 'relay', 'watch'], speed: 1.15, onEnter: (b) => breakRing(b) },
    ],
    attacks: {
      // Left Fang: a low growl, the left head snaps across a cone on its side
      fang: { wind: 1.2, rec: 1.6, max: 11, weight: 2, shapes: (b) => [{ t: 'sector', r: 8.5, half: .8, a: b.facing + .85 }], mul: 1, sfxWind: 'rumble', sfxHit: 'tail_strike',
        begin: (b) => b.say(L('נהמה נמוכה: שמאל!', 'Low growl: the left head!'), 'miss') },
      // Right Breath: a rising whistle, the right head breathes embers down a strip on its side
      breath: { wind: 1.5, rec: 2, max: 17, weight: 2, noFace: true, shapes: (b) => [{ t: 'lane', len: 16, w: 4.2, a: b.facing - .6 }], mul: 1.05, sfxWind: 'whistle', sfxHit: 'fire_boom', fx: ['#ffffff', '#ff8a4a', '#8a2a1a'],
        begin: (b) => b.say(L('שריקה עולה: ימין!', 'Rising whistle: the right head!'), 'miss') },
      // Centre Pounce: a double bark, he lands where she stood; then the collar drags and he is open
      pounce: { wind: 1.6, rec: 2.5, min: 5, max: 40, shapes: [{ t: 'circle', r: 4.3, at: 'player', track: .6 }], mul: 1.2, vuln: 2.5, sfxWind: 'pounce', sfxHit: 'quake_slam',
        begin: (b, A) => { A.bark = false; b.say(L('שתי נביחות: קפיצה!', 'Two barks: the pounce!'), 'miss'); },
        step: (b, A) => { if (!A.bark && A.t > .3) { A.bark = true; b.g.S?.sfx?.('pounce'); } },
        strike: (b, A) => { const Q = A.shapes[0]; if (Q && !b.g.world.realm?.blocked?.(Q.x, Q.z)) { b.pos.x = Q.x; b.pos.z = Q.z; b.pos.y = b.groundY(); } } },
      // Collar Relay: the pylons that still burn pulse in order and burst; a hand on any of them cuts the chain
      relay: { wind: .7, rec: 1.2, cd: 17, noHit: true, shake: 0, sfxWind: 'fate_bind', shapes: () => [], can: () => AR.rings > 0,
        strike(b) {
          let n = 0;
          for (let i = 0; i < AR.rings; i++) {
            const P = AR.py[i];
            b.zone({ x: P.x, z: P.z, r: 5.6, delay: 2.3 + n * 1.1, mul: .9, color: '#ff8a4a', sfx: 'fire_boom', onHit: () => { P.live = false; P.Z = null; } });
            P.Z = b.zones[b.zones.length - 1]; P.live = true; n++;
          }
          b.say(L('הקולר מעביר פקודה!', 'The collar relays its order!'), 'miss');
        } },
      // Triple Watch: the left head, then the right, then the middle one only looks: a long opening
      watch: { wind: 2.6, rec: 2.8, cd: 13, max: 14, noFace: true, mul: 1, vuln: 3, sfxWind: 'boss_roar', sfxHit: 'fire_boom', fx: ['#ffffff', '#ff8a4a', '#8a2a1a'],
        shapes: (b) => [{ t: 'lane', len: 16, w: 4.2, a: b.facing - .6 }],
        begin(b) { AR.secX = b.pos.x; AR.secZ = b.pos.z; AR.secA = b.facing + .85; AR.secDone = false; AR.sec = teleSector(b.g, b.pos.x, b.pos.z, AR.secA, 8.5, .8); b.teles.push(AR.sec); b.say(L('שלושתם מביטים!', 'All three are watching!'), 'miss'); },
        step(b, A) {
          if (AR.secDone) return; const ti = A.wind * .52; AR.sec.set(Math.min(1, A.t / ti));
          if (A.t >= ti) { AR.secDone = true; AR.sec.grp.visible = false; b.hurtAll(inSec, b.g.flags.c_easy ? .65 : 1, HV); b.g.S?.sfx?.('tail_strike'); b.g.fx.spawn(tmp.set(AR.secX + Math.sin(AR.secA) * 5, .6, AR.secZ + Math.cos(AR.secA) * 5), 12, EMB); }
        } },
    },
    onYield: (b) => { breakRing(b); breakRing(b); breakRing(b); for (const P of AR.py) { P.live = false; P.Z = null; } },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 47, face: Math.PI }, dione: { x: -2.6, z: 25.5 }, court: { x: 0, z: 23 }, hound: { x: -5.2, z: 21 }, bowl: { x: -4.6, z: 20.2 }, spring: { x: 12.5, z: 21.5 },
  house: { x: 0, z: 13 }, mid: { x: 0, z: 6 }, scared: { x: 2.6, z: 1.2 }, yard: { x: 0, z: -9 }, tablet: { x: 0, z: -9.6 }, c1: { x: -7.4, z: -7 }, c2: { x: 7.4, z: -7 }, c3: { x: 0, z: -16.6 }, anchor: { x: 5.6, z: -14.6 },
  bossIn: { x: 0, z: -31.5 }, boss: { x: 0, z: -48 }, gate: { x: 0, z: -56 },
};
function stage() {
  return {
    name: L('סף האדס: בית השער', "Hades' Threshold: the Gatehouse"), points: PT, music: 'dread', surface: 'stone', seed: 10, edge: 'cliff', rim: 5.5,
    shapes: [{ c: [0, 45], r: 6 }, { a: [0, 40], b: [0, 31], w: 2.8 }, { c: [0, 23], r: 8.5 }, { a: [6, 22.5], b: [12, 21.5], w: 2.2 }, { c: [12.5, 21.5], r: 3.4 },
      { a: [0, 16], b: [0, 1], w: 3.6 }, { c: [0, -9], r: 11 }, { a: [0, -19], b: [0, -30], w: 3.2 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-3.6, -28], b: [3.6, -28], color: '#3a1c18' } },
    sky: { sun: '#ffc8a0', sunI: .95, sky: '#b07a68', ground: '#34201e', hemiI: 2.1, fog: '#2a1412', night: .5, lamps: true, fogNear: 20, fogFar: 84 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .08 ? '#7a2a1a' : h < .5 ? '#1e1a1e' : '#262026'; // black stone, a vein of ember here and there
      const ra = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (ra < AR.r + .3) { if (Math.abs(ra - 10.5) < .3) return '#8a3a26'; return ra < 3 ? '#cfc6b0' : ((Math.floor(ra / 2.2) + Math.floor((Math.atan2(x - AR.c.x, z - AR.c.z) + 4) * 3 / Math.PI * 2)) & 1) ? '#4a4248' : '#3e383e'; } // the threshold: dark flags, an ember ring, a bone-white heart
      if (Math.abs(x) < 1.5 && z > -19) return (Math.floor(z / 1.4) & 1) ? '#cfc6b0' : '#bdb49e'; // the road of bone-pale flagstones
      if (Math.hypot(x - 12.5, z - 21.5) < 1.5) return '#7fd0e0'; // the spring
      return h < .4 ? '#463e44' : h < .8 ? '#3e383e' : '#4e464a';
    },
    build(K) {
      const { P } = K, EM = '#ff7a3a', BONE = '#d8d0ba', BAS = '#2a2630', BAS2 = '#38323c';
      // the landing: the two tall stones she came through, green behind her now, embers ahead
      K.column(-3.6, 49.5, 5, BAS); K.column(3.6, 49.5, 5, BAS); K.box(K.stat, 8.6, .6, 1.1, BAS, 0, 5.7, 49.5); K.brazier(-3.8, 41.5, '#6dff9e'); K.brazier(3.4, 38, EM);
      for (const [x, z, s] of [[-5, 36, 1.1], [4.6, 33.5, .9], [-4.4, 31.5, .8]]) K.rock(x, z, s, '#2a242a');
      // Dione's forecourt: a low wall with a grated kennel door, bone piles, her lamp, the little hound's bowl
      K.wall([-8, 28.5], [-3.4, 31], 2.4, BAS2); K.wall([3.4, 31], [8, 28.5], 2.4, BAS2); K.brazier(-6.4, 26.6, EM); K.brazier(6.2, 18.4, EM);
      K.box(K.stat, 2.2, 1.6, .3, BAS, -6.6, .8, 17.6).rotation.y = .7; for (let i = 0; i < 5; i++) K.tcyl(K.stat, .04, .04, 1.4, '#5c5c66', -7.3 + i * .32, .8, 17.2 + i * .27, 4); K.circ(-6.6, 17.6, 1.1);
      for (const [x, z] of [[5, 26.5], [-2.4, 17.2], [7, 22.6]]) { K.ball(K.stat, .28, BONE, x, .16, z, 0).scale.set(1.4, .6, 1.2); K.tcyl(K.stat, .04, .04, .7, BONE, x + .3, .08, z + .2, 4).rotation.z = 1.5; K.ball(K.stat, .14, BONE, x - .25, .14, z + .3, 0); }
      K.tcyl(K.stat, .3, .22, .16, '#8a7a6a', PT.bowl.x, .08, PT.bowl.z, 8);
      K.rock(14.6, 23, 1, '#2a242a'); K.rock(13.4, 18.8, .7, '#2a242a'); K.tcyl(K.stat, 1.5, 1.6, .16, '#5a5258', 12.5, .08, 21.5, 10); K.lamp(12.5, 1.6, 21.5, '#7fe0f0', 9, 1.6);
      // the gatehouse: a roofless hall of basalt columns and a lintel at each end
      for (const z of [14.5, 9.5, 4.5]) for (const s of [-1, 1]) K.column(s * 3.3, z, 5.2, BAS2, { r: .45 });
      K.wall([-4.4, 16.2], [-4.4, 1], 3.2, BAS); K.wall([4.4, 16.2], [4.4, 1], 3.2, BAS); K.box(K.stat, 9, .7, 1.2, BAS, 0, 5.9, 15.8); K.box(K.stat, 9, .7, 1.2, BAS, 0, 5.9, 1.4);
      K.brazier(-2.9, 12, EM); K.brazier(2.9, 7, EM); K.crate(-3, 3.2, .4, '#3a2e2a');
      // the conduit court: three collar conduits round the order's tablet, chains running to the gate
      K.tcyl(K.stat, .9, 1.05, .4, BAS2, 0, .2, -11, 8); K.box(K.stat, 1.3, 1.9, .22, '#8a8690', 0, 1.35, -11).rotation.x = -.12; K.box(K.stat, .34, .34, .04, '#ffd070', 0, 1.9, -10.86, { basic: true, noShadow: true }); K.circ(0, -11, 1);
      for (const c of [PT.c1, PT.c2, PT.c3]) { const a = angOf(c, PT.yard), x = c.x - Math.sin(a) * 1.6, z = c.z - Math.cos(a) * 1.6; K.tcyl(K.stat, .45, .6, 2.6, BAS, x, 1.3, z, 6); K.tcyl(K.stat, .2, .45, .5, '#5c5c66', x, 2.85, z, 6); K.box(K.stat, .3, .4, .3, EM, x, 3.3, z, { basic: true, noShadow: true }); K.circ(x, z, .65); K.lamp(x, 3.6, z, EM, 10, 1.7); }
      K.tcyl(K.stat, .3, .4, .5, '#5c5c66', PT.anchor.x + 1, .25, PT.anchor.z - .8, 6); K.circ(PT.anchor.x + 1, PT.anchor.z - .8, .45);
      K.prop(P.makeRuinedColumns(5), -8, -14.5, .8, .9); K.rock(8.8, -13.6, 1, '#2a242a'); K.brazier(-4.2, -17.8, EM); K.brazier(4.2, -2.4, EM);
      // the threshold: the gate of Hades beyond the ring, the three pylons, bone and basalt round the rim
      K.prop(P.makeUnderworldGate(), 0, -60.5, 0, 1.1);
      for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2 + .14; if (Math.abs(Math.sin(a)) < .3) continue; K.rock(AR.c.x + Math.sin(a) * (AR.r + 1.2), AR.c.z + Math.cos(a) * (AR.r + 1.2), .9 + K.R() * .5, i % 5 ? '#2a242a' : '#3a2a28'); }
      for (const [x, z] of [[-11.5, -34], [11.5, -34], [-11, -53], [11, -53]]) K.brazier(x, z, EM);
      AR.py = PY_AT.map(([x, z]) => {
        K.tcyl(K.stat, .55, .75, 2.2, BAS, x, 1.1, z, 6); K.tcyl(K.stat, .7, .7, .14, '#5c5c66', x, 1.5, z, 6); K.circ(x, z, .8);
        const gem = K.dyn(x, 0, z); cone(gem, .3, .7, EM, 0, 2.75, 0, 4, { basic: true, noShadow: true }); cone(gem, .3, .4, '#ffb070', 0, 2.3, 0, 4, { basic: true, noShadow: true }).rotation.x = Math.PI; P.bake(gem);
        return { x, z, gem, live: false, Z: null };
      });
      K.tick((dt, tt) => { for (let i = 0; i < AR.py.length; i++) { const P0 = AR.py[i]; if (P0.gem.visible) P0.gem.position.y = Math.sin(tt * 2.2 + i * 2) * .12 + (P0.live ? Math.sin(tt * 18) * .1 : 0); } if (AR.dog) AR.dog.pose(dt, AR.dogPose || POSE_CALM); });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const dio = C.npc('dione', makeRiverShade('#c8b8f0'), PT.dione, angOf(PT.dione, PT.start));
  C.npc('c10_hound', makeHoundShade(), PT.hound, angOf(PT.hound, PT.court));
  const stick = C.flag('stick');
  // the guardian after the fight: the same dog, the collar gone, lying by his gate
  // (Roy 11.12: he is set down on ground that is free for his whole body, never in a pylon, a rock or the wall, and he is solid: she cannot walk into him)
  let dogSolid = null;
  const dogAt = (pt, face, pose) => {
    const r = makeCerberus(); r.tick = null; r.static = true; batchRig(r); const n = C.npc('c10_cerberus', r, pt, face); r.root.scale.setScalar(2.5); AR.dog = r; AR.dogPose = pose;
    dogSolid?.(); const f = fitBody(g, r.root, pt.x, pt.z, face); n.facing = f.face; r.root.position.y = st.realm.ground(f.x, f.z); dogSolid = solidBody(g, f.x, f.z, f.face, 7.6, 2, 3);
    return n;
  };
  AR.dog = null;

  // ---- Dione, and the three voices
  await C.beat('c10_dione', async () => {
    await C.scene(async () => {
      C.shot({ x: 0, z: 42 }, 7, 6, 10, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('מעבר לשתי האבנים האוויר חם ואדום. הדרך אל השער מרוצפת באבנים בצבע של עצם.', 'Beyond the two stones the air is warm and red. The road to the gate is paved in stones the colour of bone.')],
        ['none', stick ? L('ענף הצפצפה כבד על הכתף. מלפנים, שלושה גרונות נוהמים, כל אחד בקול אחר.', 'The poplar branch is heavy on her shoulder. Ahead, three throats growl, each in a voice of its own.')
          : L('מלפנים, שלושה גרונות נוהמים, כל אחד בקול אחר.', 'Ahead, three throats growl, each in a voice of its own.')],
      ]);
    });
    await C.reach(PT.court, 5, L('לכי אל בית השער', 'Go to the gatehouse'));
    await C.scene(async () => {
      C.shot(PT.dione, 3.2, 2.4, 4.8); S.face(p, PT.dione);
      await S.talk([
        ['dione', L('עצרי שם, חיה. אני דיונה. אני שומרת על בית השער, ועל מי ששומר על השער.', 'Stop there, living one. I am Dione. I keep the gatehouse, and the one who keeps the gate.')],
        ['V', L('אני מכירה אותו. הוא נתן לי ללטף אותו. הבטחתי לו מקל.', 'I know him. He let me pet him. I promised him a stick.')],
        ['dione', L('זה היה לפני הקולר. הגיע לשער צו, עם חותם שאסור לי לפקפק בו. מאז הוא לא ישן.', 'That was before the collar. An order came to the gate, under a seal I am not allowed to doubt. He has not slept since.')],
        ['dione', L('יש לו שלושה קולות, אבל רק פחד אחד.', 'He has three voices, but only one fear.')],
        ['dione', L('תקשיבי. נהמה נמוכה: הראש השמאלי נושך. שריקה שעולה: הימני נושף אש.', 'Listen. A low growl: the left head bites. A whistle that rises: the right one breathes fire.')],
        ['dione', L('שתי נביחות קצרות: האמצעי קופץ. אחרי הקפיצה הקולר מושך אותו לאחור. זה הרגע שלך.', 'Two short barks: the middle one pounces. After the pounce the collar drags him back. That is your moment.')],
        ['V', L('אני לא רוצה רגע. אני רוצה להוריד ממנו את הדבר הזה.', "I don't want a moment. I want that thing off him.")],
        ['dione', L('אז מצאי את שלושת המוליכים שמזינים אותו. הם בחצר, מאחורי האולם.', 'Then find the three conduits that feed it. They are in the court, behind the hall.')],
      ]);
    });
    S.toast(L('<b>נהמה נמוכה</b>: שמאל. <b>שריקה עולה</b>: ימין. <b>שתי נביחות</b>: קפיצה, ואחריה פתח.', '<b>Low growl</b>: left. <b>Rising whistle</b>: right. <b>Two barks</b>: a pounce, and an opening after it.'), 9000);
  });

  // ---- optional: the bowl, and the false order
  C.side('c10_q1', { at: PT.hound, label: L('דיונה: קערה לשער', 'Dione: A Bowl for the Gate'), cond: () => done('c10_dione'), run: async () => {
    await C.scene(async () => { C.shot(PT.hound, 2.6, 2, 3.8); S.face(p, PT.hound); await S.talk([
      ['none', L('ליד הדלת המסורגת יושב צל של כלב קטן, מול קערה ריקה. הוא מביט בקערה, ואחר כך ב-Val.', 'By the grated door sits the shade of a small dog, before an empty bowl. It looks at the bowl, then at Val.')],
      ['dione', L('הוא היה שלי, למעלה. הוא מחכה כאן לגדול. המעיין של הזיכרון נובע ממזרח לחצר, אם יש לך רגע.', 'He was mine, above. He waits here for the big one. The spring of memory rises east of the court, if you have a moment.')],
    ]); });
    await C.use(PT.spring, L('למלא את הקערה', 'Fill the bowl'), L('מלאי את הקערה במעיין', 'Fill the bowl at the spring'));
    S.sfx('splash');
    await S.say('none', L('המים קרים וצלולים. לרגע Val שומעת בהם שלושה צלילים של שיר. כשהיא מרימה את הקערה, נשארים שניים.', 'The water is cold and clear. For a moment Val hears three notes of a song in it. When she lifts the bowl, two are left.'));
    await C.use(PT.bowl, L('להניח את הקערה', 'Set the bowl down'), L('הביאי את המים לכלב הקטן', 'Bring the water to the little hound'));
    await C.scene(async () => {
      C.shot(PT.hound, 2.6, 2, 3.8); S.face(p, PT.hound);
      await S.talk([
        ['none', L('הכלב הקטן שותה. הזנב שלו, שקוף כמו עשן, מתחיל לזוז.', 'The little hound drinks. His tail, clear as smoke, begins to move.')],
        ['dione', L('תסתכלי על היד שלי. כף פתוחה, כלפי מטה, נמוך. לא מעל הראש: מתחת לסנטר.', 'Watch my hand. Palm open, turned down, held low. Never over the head: under the chin.')],
        ['dione', L('ככה אומרים לכלב שלא באת לקחת ממנו כלום. גם לכלב עם שלושה ראשים.', 'That is how you tell a dog you have come to take nothing from him. Even a dog with three heads.')],
        ['V', L('כף פתוחה. נמוך. אני אזכור.', 'Palm open. Low. I will remember.')],
      ]);
    });
    C.flag('dione_bowl', 1);
  } });
  C.side('c10_q2', { at: PT.anchor, label: L('הצו המזויף', 'The False Order'), cond: () => done('c10_conduits'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.anchor, 3, 2.4, 4.4); S.face(p, { x: PT.anchor.x + 1, z: PT.anchor.z - .8 });
      await S.talk([
        ['none', L('עוגן הקולר: טבעת ארד שקועה באבן. הארד חדש. בתפר היציקה נשאר בוץ יבש, אפור, עם קונכיות קטנות של נהר.', 'The collar anchor: a bronze ring sunk in the stone. The bronze is new. In the casting seam there is dried mud, grey, with the small shells of a river in it.')],
        ['V', L('זה לא נוצק כאן, וגם לא על האולימפוס. זה נוצק במקום שהיה פעם מתחת למים.', 'This was not cast here, nor on Olympus. It was cast somewhere that was once under water.')],
        ['none', L('היא הופכת את לוח הצו. בגב שלו, מי שחרט את החותם ניסה אותו שלוש פעמים לפני שהצליח.', 'She turns the order tablet over. On its back, whoever cut the seal tried it three times before getting it right.')],
        ['V', L('האלים לא מתאמנים על החתימה של עצמם.', 'Gods do not practise their own signature.')],
        ['none', L('Val עוטפת את הלוח בגלימה. מישהו בארמון צריך לראות את זה.', 'Val wraps the tablet in her cloak. Someone in the palace needs to see this.')],
      ]);
    });
    C.flag('false_order', 1);
  } });

  // ---- the gatehouse: lesser shades, and one who is only afraid
  await C.beat('c10_gatehouse', async () => {
    C.checkpoint('court');
    await C.reach(PT.house, 3.5, L('עברי באולם של בית השער', 'Cross the hall of the gatehouse'));
    const l = C.lv(0);
    await S.say('V', L('הם לא שומרים על האולם. הם מתחבאים בו. מהקולות שלו.', "They aren't guarding the hall. They are hiding in it. From his voices."));
    await C.fight([{ type: 'shade', at: PT.house, dx: -1.8, dz: -3, level: l }, { type: 'skeleton', at: PT.house, dx: 1.8, dz: -4, level: l }, { type: 'shade', at: PT.house, dx: 0, dz: -6, level: l, delay: .9 }]);
    C.checkpoint('house');
    await C.reach(PT.mid, 3.5, L('עברי באולם של בית השער', 'Cross the hall of the gatehouse'));
    await C.fight([{ type: 'skeleton', at: PT.mid, dx: -2, dz: -2, level: l }, { type: 'lostsoul', at: PT.mid, dx: 2, dz: -3, level: l }, { type: 'skeleton', at: PT.mid, dx: 0, dz: -4.4, level: l, delay: .8 }, { type: 'shade', at: PT.mid, dx: 1.5, dz: 1.5, level: l, delay: 1.4 }]);
    const sh = C.npc('c10_shade', makeRiverShade('#9adad6'), PT.scared, angOf(PT.scared, PT.mid));
    await C.reach(PT.scared, 3, L('מישהו מתכווץ ליד העמוד האחרון', 'Someone is cowering by the last column'));
    await C.scene(async () => {
      C.shot(PT.scared, 2.8, 2.2, 4.2); S.face(p, PT.scared);
      await S.say('c10_shade', L('אל תתקרבי! הוא אמר שאת באה. החיה שבאה לפגוע במתים!', "Don't come near! He said you were coming. The living one who comes to harm the dead!")); void sh;
      const k = await S.choose('V', L('(הצל רועד.)', '(The shade is shaking.)'), [L('להרגיע אותו', 'Reassure him'), L('לשאול מי אמר', 'Ask who said so')]);
      if (k === 0) await S.talk([
        ['V', L('לא באתי לפגוע במתים. באתי בשביל אדם חי אחד, והוא לא שלכם.', 'I am not here to hurt the dead. I came for one living man, and he is not one of yours.')],
        ['c10_shade', L('...הקול שלך לא נשמע כמו בצו. בצו את צועקת.', '...Your voice does not sound the way the order says. In the order, you shout.')],
      ]); else await S.talk([
        ['c10_shade', L('הצו! הוא מדבר דרך הקולר, בשלושה קולות. ״היא באה לפגוע במתים.״ שוב ושוב.', 'The order! It speaks through the collar, in three voices. "She comes to harm the dead." Over and over.')],
        ['V', L('לא באתי לפגוע במתים. מי שכתב את זה יודע את זה.', 'I am not here to hurt the dead. Whoever wrote that knows it.')],
      ]);
      await S.say('c10_shade', L('המוליכים בחצר. אם יכבו, אולי הוא יפסיק לצעוק עלינו.', 'The conduits are in the court. If they go dark, perhaps he will stop shouting at us.'));
    });
  });

  // ---- the conduit court: three conduits, one order
  await C.beat('c10_conduits', async () => {
    C.checkpoint('mid');
    if (!g.npcs.c10_shade) C.npc('c10_shade', makeRiverShade('#9adad6'), PT.scared, angOf(PT.scared, PT.mid));
    await C.reach(PT.yard, 6, L('מצאי את שלושת מוליכי הקולר', 'Find the three collar conduits'));
    const l = C.lv(0), obj = L('בחני את שלושת מוליכי הקולר', 'Examine the three collar conduits');
    await C.use(PT.c1, L('לבחון את המוליך', 'Examine the conduit'), obj);
    await S.say('none', L('עמוד בזלת, ובראשו גחלת כלואה בארד. שרשרת דקה יוצאת ממנו אל השער. היא רועדת בקצב של נהמה נמוכה.', 'A basalt post with an ember caged in bronze at its head. A thin chain runs from it toward the gate. It shivers in the rhythm of a low growl.'));
    await C.fight([{ type: 'skeleton', at: PT.c1, dx: 2, dz: 1, level: l }, { type: 'shade', at: PT.c1, dx: 1, dz: -2.4, level: l, delay: .7 }]);
    await C.use(PT.c2, L('לבחון את המוליך', 'Examine the conduit'), obj);
    await S.say('none', L('השרשרת של המוליך השני שורקת, גבוה יותר ויותר, ואז נרגעת.', "The second conduit's chain whistles, higher and higher, and then goes slack."));
    await C.fight([{ type: 'lostsoul', at: PT.c2, dx: -2, dz: 1, level: l }, { type: 'skeleton', at: PT.c2, dx: -1, dz: -2.4, level: l }, { type: 'skeleton', at: PT.c2, dx: -3, dz: -1, level: l, delay: .9 }]);
    await C.use(PT.c3, L('לבחון את המוליך', 'Examine the conduit'), obj);
    await S.say('none', L('השלישית קופצת פעמיים, קצר. שלוש שרשראות, שלושה גרונות, ופקודה אחת שעוברת ביניהן.', 'The third jumps twice, short. Three chains, three throats, and a single order passing between them.'));
    await C.use(PT.tablet, L('לקרוא את הצו', 'Read the order'), L('קראי את הצו שבמרכז החצר', 'Read the order at the heart of the court'));
    await C.scene(async () => {
      C.shot({ x: 0, z: -11, y: 1.4 }, 2.8, 2.4, 4.6, 1.4); S.face(p, { x: 0, z: -11 });
      await S.talk([
        ['none', L('לוח אבן, וחותם של האולימפוס בוער בראשו: ״אישה חיה תבוא אל השער. היא באה לפגוע במתים. לא לתת לה לעבור.״', 'A stone tablet, the seal of Olympus burning at its head: "A LIVING WOMAN WILL COME TO THE GATE. SHE COMES TO HARM THE DEAD. SHE IS NOT TO PASS."')],
        ['V', L('החותם של האולימפוס. והיד מהפעמון של כארון. אותה יד.', "Olympus's seal. And the hand from Charon's bell. The same hand.")],
        ['V', L('מישהו ידע שאבוא. הוא לא יכול לעצור אותי בעצמו, אז הוא שיקר לכלב.', 'Someone knew I would come. He cannot stop me himself, so he lied to a dog.')],
        ['none', L('מכיוון השער, שלושת הקולות עונים יחד. המוליכים לא כבים: הם ניזונים מהקולר עצמו.', 'From the gate, the three voices answer together. The conduits do not go dark: they are fed from the collar itself.')],
        ['V', L('אז אוריד אותו ממנו ביד.', "Then I'll take it off him by hand.")],
      ]);
    });
  });

  // ---- Cerberus, and the collar
  let b = null;
  if (!done('c10_boss')) {
    C.checkpoint('yard'); resetArena(); st.gate('arena', false);
    S.objective(L('גשי אל שער האדס', "Approach Hades' gate"));
    await S.goTo(PT.bossIn, () => p.pos.z < -30 && !p.dead); // (S.goTo: the chapter keeps the mark, so an errand done on the way gives it back)
    S.objective(null);
    const touch = AR.py.map((P, i) => g.addInteract({ pos: P, label: L('לקטוע את הממסר', 'Cut the relay'), r: 2.8, h: 1.6, kind: 'story', cond: () => st.here() && P.live && !g.cutscene, onUse: () => interrupt(i) }));
    b = await C.boss({
      type: 'c10_cerberus', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 10.5 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
      hint: L('אחרי <b>שתי נביחות</b> הוא קופץ אל המקום שבו עמדת: צאי מהעיגול, ותקפי כשהקולר מושך אותו.', 'After <b>two barks</b> he pounces where you stood: leave the circle, and strike while the collar drags at him.'),
      intro: async (bb) => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 3 }, 6, 4.4, 10, 1.2);
        await S.talk([
          ['none', L('הוא עומד מול השער. על שלושת הצווארים קולר אחד, אדום כמו גחלת. שש עיניים מוצאות את Val.', 'He stands before the gate. Across the three necks lies a single collar, red as a coal. Six eyes find Val.')],
          ['V', stick ? L('היי, מתוקים. הבאתי את המקל. זוכרים?', 'Hey, sweeties. I brought the stick. Remember?') : L('היי, מתוקים. זו אני. זוכרים?', "Hey, sweeties. It's me. Remember?")],
        ]);
        S.sfx('rumble'); S.shake?.(.5);
        await S.talk([
          ['none', L('הזנב זז, פעם אחת. ואז הקולר מתלקח, והזנב נעצר.', 'The tail moves, once. Then the collar flares, and the tail stops.')],
          ['c10_cerberus', L('גרררררר.', 'Grrrrrrr.')],
          ['V', L('בסדר. זה לא אתה. אני יודעת שזה לא אתה.', "All right. That's not you. I know that's not you.")],
        ]);
        void bb;
        S.toast(L('הקשיבי לשלושת הקולות. <b>שלושה עמודים</b> מזינים את הקולר: כל שלב שובר טבעת.', 'Listen for the three voices. <b>Three pylons</b> feed the collar: each stage breaks a ring.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>טבעת ראשונה נשברה.</b> כשהעמודים פועמים, געי באחד כדי לקטוע את הממסר.', '<b>The first ring is broken.</b> When the pylons pulse, touch one to cut the relay.')
        : L('<b>טבעת שנייה נשברה.</b> כששלושתם מביטים: שמאל, ימין, ואז האמצעי רק מסתכל.', '<b>The second ring is broken.</b> When all three watch: left, right, and then the middle one only looks.'), 6500),
    });
    for (const it of touch) g.removeInteract(it);
    AR.boss = null;
    // the collar is off: the dog himself takes the boss's place (a yielded boss is not left standing among the foes)
    const at = { x: b.pos.x, z: b.pos.z }, face = b.facing; try { b.dispose(); } catch (e) { b.rig?.root?.removeFromParent(); } g.enemies = g.enemies.filter((e) => e !== b);
    await S.wait(.4);
    dogAt(at, face, POSE_CALM);
    C.story.done.add('c10_boss'); g.autosave();
  }

  // ---- three heads lowered
  await C.beat('c10_end', async () => {
    C.checkpoint('bossIn'); setRings(0);
    if (!g.npcs.c10_cerberus) dogAt(PT.boss, 0, POSE_CALM);
    const dg = g.npcs.c10_cerberus;
    await C.scene(async () => {
      C.shot({ x: dg.pos.x, z: dg.pos.z, y: 2.2 }, 6, 4, 9.5, 1.3); S.face(p, dg.pos); S.music('fate');
      await S.talk([
        ['none', L('הטבעת השלישית נשברת. הקולר נופל מהצווארים ומתנפץ על האבן כמו כד.', 'The third ring breaks. The collar drops from the three necks and shatters on the stone like a jar.')],
        ['none', L('קרברוס מוריד את שלושת הראשים אל הרצפה. הוא לא נוהם. הוא מתנשף, כמו כלב שרץ יותר מדי.', 'Cerberus lowers all three heads to the floor. He is not growling. He is panting, like a dog that has run too far.')],
      ]);
      const to = { x: dg.pos.x + Math.sin(dg.rig.root.rotation.y) * 6.4, z: dg.pos.z + Math.cos(dg.rig.root.rotation.y) * 6.4 }, tr = Math.hypot(to.x - AR.c.x, to.z - AR.c.z);
      if (tr > 11.5) { to.x = AR.c.x + (to.x - AR.c.x) / tr * 11.5; to.z = AR.c.z + (to.z - AR.c.z) / tr * 11.5; }
      if (Math.hypot(to.x - p.pos.x, to.z - p.pos.z) < 12 && Math.hypot(to.x - dg.pos.x, to.z - dg.pos.z) > 4.5 && (p.pos.x - dg.pos.x) * (to.x - dg.pos.x) + (p.pos.z - dg.pos.z) * (to.z - dg.pos.z) > 0) await S.walk(p, to, 2.6); // she goes to him (never through him)
      S.face(p, dg.pos);
      if (C.flag('dione_bowl')) await S.say('none', L('Val מושיטה יד כמו שדיונה הראתה: כף פתוחה, נמוך, מתחת לסנטר. הראש האמצעי נשען עליה בכל משקלו.', 'Val holds out her hand the way Dione showed her: palm open, low, under the chin. The middle head leans its whole weight on it.'));
      else await S.say('none', L('Val מושיטה יד. הראש האמצעי מרחרח אותה, ואז נשען עליה בכל משקלו.', 'Val holds out her hand. The middle head sniffs it, then leans its whole weight on it.'));
      await S.talk([
        ['V', L('הנה. מי כלב טוב? אתה. ואתה. וגם אתה.', "There. Who's a good boy? You are. And you. And you too.")],
        ['V', stick ? L('והבטחה היא הבטחה. מקל ענק. ישר מהחורשה של הנהר.', 'And a promise is a promise. One huge stick. Straight from the grove by the river.') : L('והמקל בדרך. הבטחתי, ואני זוכרת.', 'And the stick is coming. I promised, and I remember.')],
        ['none', stick ? L('שלושה ראשים תופסים את הענף בשלושה מקומות. אף אחד מהם לא מוכן לוותר. הזנב מכה באבן כמו תוף.', 'Three heads take the branch in three places. Not one of them will let go. The tail beats the stone like a drum.')
          : L('הזנב מכה באבן כמו תוף.', 'The tail beats the stone like a drum.')],
        ['c10_cerberus', L('...הב.', '...woof.')],
      ]);
      AR.dogPose = POSE_REST;
      C.shot(PT.gate, 5, 3.6, 8, 1.4);
      dio.pos.set(PT.gate.x - 2.4, 0, PT.gate.z + 1.5); dio.rig.root.rotation.y = angOf(dio.pos, p.pos);
      await S.talk([
        ['dione', L('שלושה קולות, ועכשיו אין בהם פחד. לא ראיתי אותו ככה מאז שבאתי לכאן.', 'Three voices, and no fear in them now. I have not seen him so since I came here.')],
        ['V', L('אני לא לוקחת ממנו כלום. לא שן, לא חוליה מהקולר. שיישאר לו רק המקל.', 'I am taking nothing from him. Not a tooth, not a link of the collar. Let him keep only the stick.')],
        ['dione', L('השער פתוח. אבל הוא לא מוביל אל הארמון. קודם יש בית דין.', 'The gate is open. But it does not lead to the palace. First there is a court.')],
        ['dione', L('שלוש האחיות כבר פתחו תיק. לא על חטיפה. על גנבה של אש.', 'The three sisters have already opened a case. Not for an abduction. For the theft of a fire.')],
        ['V', L('אש? אני מחפשת דייג.', "A fire? I'm looking for a fisherman.")],
        ['dione', L('אז מישהו מכם שניכם טועה לגבי מי שהוא. בואי. אני אלך איתך עד הדוכן.', 'Then one of the two of you is wrong about who he is. Come. I will walk you as far as the bench.')],
      ]);
      C.flag('cerberus_freed', 1); C.flag('gate_open', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('מאחוריה, שלושה ראשים רבים בשקט על ענף אחד. מלפניה, שלוש נשים מחכות עם שלושה אישומים.', 'Behind her, three heads quarrel quietly over one branch. Ahead of her, three women wait with three charges.'));
    });
    AR.dog = null;
  });
}

export default { n: 10, title: L('שלושה פיות, לב אחד', 'Three Mouths, One Heart'), setup, stage, run };
