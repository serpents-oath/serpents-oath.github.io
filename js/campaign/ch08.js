// Chapter 8: The Thread Beneath Stone (Roy 25.11, campaign package CH08). Two days inland from the mainland shore, under
// the shepherds' hills, a cave nobody grazes near: the labyrinth where the old stone road begins. A shepherd, Oren, gives
// Val a ball of red wool. Three rooms and their doors, a voice in the stone, and a register of LIVING names routed down a
// road made for the dead; the newest line has its name ground off and says only HEIR. Asterion is its jailer, bound to a
// contract nobody signed. He yields; he is not killed and not freed.
// Stage: the cave mouth, the thread room, the hall of doors (and the west cell), the register hall, the turning floor
// (arena: four walls on a wheel). Boss: ASTERION, THE LABYRINTH WARDEN (bait the horn rush into a wall; the walls turn;
// the hoofquake ring; the cut thread: of two ways out one is left).
// Beats: c8_mouth c8_thread c8_rooms c8_register c8_boss c8_end. Optional: c8_q1 (Oren: A Thread Home), c8_q2 (The Unpaid
// Jailer). Flags set: cf_underworld_pass, cf_asterion_spared, cf_oren (his brother walked out with her), cf_jailer (she
// read the contract and gave back the tally). Reads: cf_forged_transfer_found, cf_c7_route.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl } from '../models.js';
import { addOutline } from '../render.js';
import { makeShepherd, makeVillager, villagerLook, makeMinotaur } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss, teleRing } from './cboss.js';
import { V3, angOf } from './stage.js';

Object.assign(NAMES, {
  oren: { n: { he: 'אורן', en: 'Oren' }, c: '#c8b070' },
  doros: { n: { he: 'דורוס', en: 'Doros' }, c: '#d8c090' },
  c8_asterion: { n: { he: 'אסטריון', en: 'Asterion' }, c: '#d88a4a' },
  c8_stone: { n: { he: 'קול מהאבן', en: 'A voice in the stone' }, c: '#d88a4a' },
});
const seedOf = (from, woman) => { for (let s = from; s < from + 60; s++) { const k = villagerLook(s); if (k.female === woman && !k.elder && !k.child) return s; } return from; };

function makeAsterion() {
  const r = makeMinotaur(), bm = new THREE.Group(); // the broken gate beam he carries
  box(bm, .17, .17, 2.3, '#5a4634', 0, 0, .55); box(bm, .22, .22, .12, '#8e969f', 0, 0, -.3); box(bm, .22, .22, .12, '#8e969f', 0, 0, 1.1); box(bm, .1, .26, .2, '#4a3828', .02, .1, 1.72).rotation.x = .5;
  addOutline(bm); bm.position.set(0, -.06, .1); r.handR.add(bm);
  return r;
}

// ---------------------------------------------------------------- the turning floor: four walls on one wheel; two ways out
const AR = { c: { x: 0, z: -58 }, r: 15, ang: Math.PI / 4, next: Math.PI / 4, down: false, y: 0, wheel: null, marks: [], keep: 0, cut: false, g: null, thread: [], told: false };
const R0 = 5.4, R1 = 11.6, EXIT = [{ x: -12.3, z: -58 }, { x: 12.3, z: -58 }], QT = Math.PI / 2;
// which wall (0-3) stands at (x, z), or -1: the walls are spokes from R0 to R1 around the middle
function wallAt(x, z, pad) {
  const dx = x - AR.c.x, dz = z - AR.c.z, r = Math.hypot(dx, dz); if (r < R0 - pad || r > R1 + pad) return -1;
  let a = (Math.atan2(dx, dz) - AR.ang) % QT; if (a < 0) a += QT; if (a > QT / 2) a -= QT;
  return Math.abs(Math.sin(a)) * r < .5 + pad ? 1 : -1;
}
const wallBlock = (x, z) => !AR.down && wallAt(x, z, .3) >= 0;
const underWall = (v) => wallAt(v.pos.x, v.pos.z, .55) >= 0;
const offThread = (v) => Math.hypot(v.pos.x - EXIT[AR.keep].x, v.pos.z - EXIT[AR.keep].z) > 3.5;
function setWheel(a) { AR.ang = AR.next = a; AR.down = false; AR.y = 0; if (AR.wheel) { AR.wheel.rotation.y = a; AR.wheel.position.y = 0; } }
function resetArena() { setWheel(Math.PI / 4); AR.cut = false; for (const m of AR.marks) m.visible = false; }
// she must not be left standing inside a wall that has just come up
function pushOut(p) { if (wallAt(p.pos.x, p.pos.z, .3) < 0) return; const dx = p.pos.x - AR.c.x, dz = p.pos.z - AR.c.z, a = Math.atan2(dx, dz) + .16, r = Math.hypot(dx, dz); for (let i = 1; i < 8; i++) { const x = AR.c.x + Math.sin(a + i * .06) * r, z = AR.c.z + Math.cos(a + i * .06) * r; if (wallAt(x, z, .3) < 0) { p.pos.x = x; p.pos.z = z; return; } } }

function setup() {
  registerCBoss('c8_asterion', {
    name: L('אסטריון', 'Asterion'), title: L('סוהר המבוך, כבול לחוזה שאיש לא חתם', 'Warden of the labyrinth, bound to a contract no one signed'),
    make: makeAsterion, hp: 1020, dmg: 23, speed: 4.2, radius: 1.1, height: 2.6, scale: 1.2, keep: 3, color: '#6e3c22', splash: ['#ffffff', '#e8c070', '#6e3c22'],
    leash: { x: AR.c.x, z: AR.c.z, r: 13 }, yield: true, gap: 1, firstWait: 2.2,
    phases: [
      { hp: 1, attacks: ['rush', 'quake'] },
      { hp: .7, attacks: ['rush', 'quake', 'turn'] },
      { hp: .35, attacks: ['rush', 'quake', 'turn', 'cut'], speed: 1.15 },
    ],
    attacks: {
      // Horn Rush: a long lane. Into one of the four walls his horn sticks (3 s open); into the rim he only stumbles.
      rush: { wind: 1.5, rec: 1.1, min: 4, max: 40, weight: 2, shapes: [{ t: 'lane', len: 18, w: 2.8, track: .55 }], mul: 1.25, dash: true, dashSpeed: 27, sfxWind: 'heavy_step', sfxHit: 'charge_slam' },
      // Hoofquake: a ring around him. Stand close in or well out.
      quake: { wind: 1.3, rec: 1.6, max: 9.5, mul: 1, noFace: true, shapes: [{ t: 'ring', r0: 2.7, r1: 8.6, at: 'self' }], sfxWind: 'heavy_step', sfxHit: 'quake_slam' },
      // Turning Wall: the walls sink, the wheel turns an eighth, lanes show where they will stand; they come up hard.
      turn: { wind: 2.2, rec: 1.2, cd: 9, noHit: true, noFace: true, sfxWind: 'stone_grind', sfxHit: 'door_bars', shapes: () => [],
        begin(b, A) { AR.next = AR.ang + Math.PI / 4; A.swap = false; AR.down = true; for (let i = 0; i < 4; i++) { const a = AR.next + i * QT; b.teles.push(teleLane(b.g, AR.c.x + Math.sin(a) * R0, AR.c.z + Math.cos(a) * R0, a, R1 - R0, 1.7)); } b.say(L('הקירות זזים!', 'The walls turn!'), 'miss'); },
        step(b, A, dt, k) { if (k >= 1) return; for (let i = 0; i < b.teles.length; i++) b.teles[i].set(k); if (!A.swap && k > .45) { A.swap = true; AR.ang = AR.next; AR.wheel.rotation.y = AR.ang; } },
        strike(b) { AR.ang = AR.next; AR.wheel.rotation.y = AR.ang; AR.down = false; b.hurtAll(underWall, .9 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); pushOut(b.g.player); } },
      // Thread Cut: two ways out glow; he cuts one. Everything but the one that is left is struck.
      cut: { wind: 2.7, rec: 3.4, cd: 16, noHit: true, noFace: true, sfxWind: 'thread', sfxHit: 'quake_slam', shapes: () => [],
        begin(b, A) { AR.keep = b.rnd() < .5 ? 0 : 1; AR.cut = false; A.T = null; AR.marks[0].visible = AR.marks[1].visible = true; b.say(L('הוא חותך את החוט! שתי יציאות', 'He cuts the thread! Two ways out'), 'miss'); },
        step(b, A, dt, k) {
          if (k >= 1) return;
          if (!AR.cut && k > .42) { AR.cut = true; AR.marks[1 - AR.keep].visible = false; b.g.S.sfx('clang'); A.T = teleRing(b.g, EXIT[AR.keep].x, EXIT[AR.keep].z, 3.5, 30); b.teles.push(A.T); }
          if (A.T) A.T.set((k - .42) / .58);
        },
        strike(b) { b.hurtAll(offThread, 1.2 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); AR.marks[0].visible = AR.marks[1].visible = false; b.vuln = 2.4; },
        end() { AR.marks[0].visible = AR.marks[1].visible = false; } },
    },
    dashStop: (b, x, z) => (!AR.down && wallAt(x, z, .35 + b.radius * .4) >= 0 ? AR : null),
    onDashEnd(b, A, hit) { if (hit && hit !== 'wall') { b.stun(3); b.g.shake?.(.6); b.g.onHornStuck?.(); } else b.vuln = 1; },
    onSpawn() { resetArena(); },
    onUpdate(b) { if (AR.down && b.act?.id !== 'turn') { AR.down = false; AR.wheel.rotation.y = AR.ang = AR.next; } if (AR.marks[0].visible && b.act?.id !== 'cut') AR.marks[0].visible = AR.marks[1].visible = false; },
    onYield() { AR.down = false; for (const m of AR.marks) m.visible = false; },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 50, face: Math.PI }, oren: { x: 3.4, z: 46 }, mouth: { x: 0, z: 44 },
  room1: { x: 0, z: 27 }, post1: { x: -3.6, z: 30 }, lever1: { x: 5.6, z: 25 }, d1: { x: 0, z: 13 },
  room2: { x: 0, z: 2 }, post2: { x: 3.4, z: 7.4 }, lever2: { x: 6.8, z: -.5 }, cellIn: { x: -11, z: 2 }, cell: { x: -22, z: 2 }, doros: { x: -24.6, z: 3.4 }, knot: { x: -8.4, z: 4 }, niche: { x: -6.6, z: -3.4 },
  room3: { x: 0, z: -23 }, post3: { x: 3.2, z: -17 }, register: { x: 0, z: -29.6 }, slabA: { x: -6.8, z: -21 }, slabB: { x: 6.8, z: -25.4 }, gate9: { x: 0, z: -33.6 },
  bossIn: { x: 0, z: -45.6 }, boss: { x: 0, z: -64 }, lower: { x: 0, z: -72 },
};
function stage(g) {
  AR.g = g;
  return {
    name: L('המבוך שמתחת לגבעות', 'The Labyrinth under the Hills'), points: PT, music: 'dread', surface: 'stone', seed: 8, edge: 'cliff', rim: 4.4, drone: .5,
    shapes: [{ c: [0, 49], r: 6.5 }, { a: [0, 44], b: [0, 35], w: 3 }, { c: [0, 27], r: 8.5 }, { a: [0, 19], b: [0, 10], w: 3 }, { c: [0, 2], r: 9.5 }, { a: [-8, 2], b: [-17, 2], w: 2.6 }, { c: [-22, 2], r: 6 },
      { a: [0, -6], b: [0, -15], w: 3 }, { c: [0, -23], r: 9.5 }, { a: [0, -31], b: [0, -44], w: 3 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { d1: { a: [-3.2, 16.4], b: [3.2, 16.4], closed: true, color: '#4a3c30' }, d2: { a: [-3.2, -9.4], b: [3.2, -9.4], closed: true, color: '#4a3c30' },
      d3: { a: [-3.2, -35.2], b: [3.2, -35.2], closed: true, color: '#7a5a2a' }, arena: { a: [-3.2, -42], b: [3.2, -42], color: '#4a3c30' } },
    sky: { sun: '#ffd9a0', sunI: .55, sky: '#8a7ea8', ground: '#4a3a34', hemiI: 1.75, fog: '#2e2a48', night: .45, lamps: true, fogNear: 15, fogFar: 64 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .4 ? '#6a543c' : h < .75 ? '#5e4a36' : '#74603f';
      if (z > 42) return h < .35 ? '#8a8a54' : h < .7 ? '#7e8250' : '#948c5c'; // the hill grass at the mouth
      if (z < -41.5) { const r = Math.hypot(x - AR.c.x, z - AR.c.z); if (r < R0 - .4) return (Math.floor(r / 1.3) & 1) ? '#d8b878' : '#caa868'; if (r < R1 + .5) return (Math.floor((Math.atan2(x - AR.c.x, z - AR.c.z) + Math.PI) / (Math.PI / 8)) & 1) ? '#b89a62' : '#ac8e58'; return '#8a7250'; } // the turning floor: a hub, a band of wedges the walls ride, a rim
      if (d > -.8) return '#7a6444';
      return (Math.floor(x / 1.5) + Math.floor(z / 1.5)) & 1 ? '#c4a66c' : '#b89a62'; // sandstone flags
    },
    build(K) {
      const { P } = K, SA = '#c8aa70', SA2 = '#a88c58', IN = '#3a3a6a', TH = '#e0483a';
      // the mouth: tall grass, a sheepfold wall, the entrance arch
      K.prop(P.makeCaveMarker(2), -4.6, 45.4, .4); K.tree(5.6, 52.5, 1, '#6a7a4a', '#4a3e2e'); K.rock(-5, 51.5, .9, '#8a7a5c'); K.rock(4.8, 43.2, .7, '#8a7a5c');
      K.wall([-3.6, 42.2], [-3.6, 37], 3, SA2); K.wall([3.6, 42.2], [3.6, 37], 3, SA2); K.box(K.stat, 7.8, .7, 1, SA, 0, 3.3, 41.6); K.brazier(-2.3, 36.4, '#ffb060'); K.brazier(2.3, 36.4, '#ffb060');
      // every room: a few pillars, braziers, the thread post, the lever
      const post = (pt) => { K.tcyl(K.stat, .09, .12, 1.3, '#5a4634', pt.x - .8, .65, pt.z, 6); K.box(K.stat, .34, .08, .08, '#5a4634', pt.x - .8, 1.2, pt.z); K.circ(pt.x - .8, pt.z, .25); };
      const lever = (pt) => { K.box(K.stat, .5, .5, .5, SA2, pt.x + .9, .25, pt.z); const m = K.tcyl(K.stat, .05, .05, 1, '#8e969f', pt.x + .9, .9, pt.z, 5); m.rotation.z = .5; K.circ(pt.x + .9, pt.z, .45); };
      for (const [x, z] of [[-5.6, 23], [5.4, 31], [-6.2, 30.6]]) K.column(x, z, 3.6, SA); K.brazier(-6.6, 25.6, '#ffb060'); K.brazier(6.4, 28.4, '#ffb060'); post(PT.post1); lever(PT.lever1);
      K.prop(P.makeStele(4), 4.6, 21.4, -.6);
      for (const [x, z] of [[-6, 7.4], [6.2, 7], [-5.6, -4.6], [5.4, -5.4]]) K.column(x, z, 3.8, SA, { broken: z < 0 && x > 0 }); K.brazier(-7.6, -.6, '#ffb060'); K.brazier(7.8, 3.6, '#ffb060'); post(PT.post2); lever(PT.lever2);
      K.box(K.stat, .9, 1.3, .5, SA2, PT.niche.x - .7, .65, PT.niche.z - .7).rotation.y = .8; K.circ(PT.niche.x - .7, PT.niche.z - .7, .6);
      K.rock(-25.6, -1, 1, '#7a6444'); K.rock(-19.4, 6.2, .7, '#7a6444'); K.brazier(-20, -2.4, '#9fb0ff', { stand: IN }); K.crate(-25.4, 5.2, .4, '#5a4634');
      // the register hall: the wall of names, two contract slabs, the bronze gate of nine studs
      for (const [x, z] of [[-6.6, -17.4], [6.6, -17.4], [-7, -28], [7, -28.6]]) K.column(x, z, 4, SA); K.brazier(-4.4, -30.6, '#ffc070'); K.brazier(4.4, -30.6, '#ffc070'); post(PT.post3);
      K.wall([-3.6, -31.6], [-1.6, -31.9], 3.2, '#d4b47a', .6); K.wall([1.6, -31.9], [3.6, -31.6], 3.2, '#d4b47a', .6);
      for (const [pt, r] of [[PT.slabA, .9], [PT.slabB, -.9]]) { const ox = pt.x + Math.sign(pt.x) * 1.1; K.slab(ox, pt.z, 1.4, .34, 2.1, '#d4b47a', r + Math.PI / 2); K.circ(ox, pt.z, .7); }
      K.lamp(0, 3.2, -24, '#ffd8a0', 14, 1.2);
      // the turning floor: a rim of indigo standing stones, braziers, the lower gate beyond
      for (let i = 0; i < 20; i++) { const a = (i + .5) / 20 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .22) continue; K.box(K.stat, 1.1, 2.6 + (i % 3) * .5, 1.1, i % 2 ? IN : '#44447a', AR.c.x + Math.sin(a) * (AR.r + .8), 1.3, AR.c.z + Math.cos(a) * (AR.r + .8)).rotation.y = a; }
      for (const [x, z] of [[-4.4, -44.6], [4.4, -44.6], [-13.4, -64], [13.4, -64]]) K.brazier(x, z, '#ffb060');
      K.prop(P.makeBrokenArch(5), PT.lower.x, PT.lower.z - 2.6, 0, 1.4); K.lamp(0, 2.6, -73, '#9fb0ff', 12, 1.5);
      const wh = K.dyn(AR.c.x, 0, AR.c.z); const mid = (R0 + R1) / 2;
      for (let i = 0; i < 4; i++) { const a = i * QT, m = box(wh, 1, 2.5, R1 - R0, SA, Math.sin(a) * mid, 1.25, Math.cos(a) * mid); m.rotation.y = a; m.castShadow = true; const cap = box(wh, 1.2, .22, R1 - R0 + .2, IN, Math.sin(a) * mid, 2.6, Math.cos(a) * mid); cap.rotation.y = a; }
      K.P.bake(wh); wh.rotation.y = AR.ang; AR.wheel = wh;
      for (const e of EXIT) { const mk = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.4, 30), new THREE.MeshBasicMaterial({ color: TH, transparent: true, opacity: .8, depthWrite: false })); mk.rotation.x = -Math.PI / 2; mk.position.set(e.x, .11, e.z); mk.visible = false; K.root.add(mk); AR.marks.push(mk); }
      // the red thread on the floor: three lengths, each shown once she has tied it
      const run = (pts) => { const gp = K.dyn(0, 0, 0); for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), m = box(gp, .09, .03, len, TH, (a[0] + b[0]) / 2, .05, (a[1] + b[1]) / 2, { basic: true, noShadow: true }); m.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); } K.P.bake(gp); gp.visible = false; AR.thread.push(gp); };
      run([[1, 47], [.4, 41], [-.6, 35.5], [-3.6, 31], [-4.3, 30]]); run([[-4.3, 30], [-1.4, 24], [.5, 17], [-.4, 11], [2.4, 8.2], [2.7, 7.4]]); run([[2.7, 7.4], [.8, 1], [-.5, -6], [.5, -12], [2.2, -16.4], [2.5, -17]]);
      K.tick((dt, tt) => {
        const want = AR.down ? -2.8 : 0; if (AR.y !== want) { AR.y += Math.sign(want - AR.y) * Math.min(Math.abs(want - AR.y), dt * (AR.down ? 5 : 14)); AR.wheel.position.y = AR.y; }
        if (AR.marks[0].visible || AR.marks[1].visible) { const s = 1 + Math.sin(tt * 8) * .07; AR.marks[0].scale.setScalar(s); AR.marks[1].scale.setScalar(s); }
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  st.block(wallBlock);
  C.npc('oren', makeShepherd(), PT.oren, angOf(PT.oren, PT.mouth));
  const tie = (i) => { AR.thread[i].visible = true; };
  if (done('c8_thread')) { tie(0); st.gate('d1', false); }
  if (done('c8_rooms')) { tie(1); st.gate('d2', false); }
  if (done('c8_register')) { tie(2); st.gate('d3', false); }

  // ---- the cave mouth
  await C.beat('c8_mouth', async () => {
    await C.scene(async () => {
      C.shot(PT.mouth, 7, 7, 12, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('יומיים אל פנים הארץ. על גבעות הרועים העשב אכול עד השורש בכל מקום, חוץ מטבעת אחת של עשב גבוה סביב פתח של מערה.', "Two days inland. On the shepherds' hills the grass is cropped to the root everywhere, but for one ring of tall grass round the mouth of a cave.")],
      ]);
      C.shot(PT.oren, 3.4, 2.6, 5); S.face(p, PT.oren);
      await S.talk([
        ['oren', L('לא לשם. זאת המערה שאף אחד לא רועה לידה. אח שלי נכנס אחרי כבשה לפני שלושה ימים. הכבשה יצאה.', "Not in there. That's the cave nobody grazes near. My brother went in after a ewe three days ago. The ewe came out.")],
        ['V', L('אני נכנסת. איך קוראים לו?', "I'm going in. What is his name?")],
        ['oren', L('דורוס. בן שש עשרה, ובטוח שהוא בן שלושים. אני אורן.', "Doros. He is sixteen and sure he's thirty. I'm Oren.")],
        ['oren', L('קחי את הצמר. אדום, שתראי אותו. תקשרי איפה שהדרכים מתפצלות. המערה מזיזה דלתות, אבל קשר היא לא יודעת להזיז.', 'Take the wool. Red, so you can see it. Tie it where the ways part. The cave moves its doors, but it cannot move a knot.')],
        ['V', L('חוט. ברור שזה יהיה חוט.', 'A thread. Of course it would be a thread.')],
      ]);
    });
  });

  // ---- the thread room: tie it, pull the lever
  await C.beat('c8_thread', async () => {
    C.checkpoint('start');
    await C.reach(PT.room1, 4, L('היכנסי אל המערה', 'Go into the cave'));
    await C.use(PT.post1, L('לקשור את החוט', 'Tie the thread'), L('קשרי את החוט האדום ליתד', 'Tie the red thread to the post'));
    tie(0); S.sfx('thread');
    S.toast(L('<b>החוט האדום</b> מסמן את הדרך חזרה. קשרי אותו בכל חדר, ליד היתד.', 'The <b>red thread</b> marks the way back. Tie it in every room, at the post.'), 8000);
    await C.use(PT.lever1, L('למשוך בידית', 'Pull the lever'), L('פתחי את הדלת שבקצה החדר', 'Open the door at the end of the room'));
    await C.scene(async () => {
      C.shot(PT.d1, 5, 4.5, 9, 1.4); S.sfx('stone_grind'); await S.wait(.7); st.gate('d1', false); S.shake(.3);
      await S.talk([
        ['none', L('הסורגים שוקעים. ואז האבן עצמה מדברת, בקול נמוך שבא מכל הקירות יחד.', 'The bars sink. And then the stone itself speaks, in a low voice that comes from every wall at once.')],
        ['c8_stone', L('חזרי, רגליים קטנות. מי שיורד לכאן לא יוצא עם ספר הרשומות.', 'Turn back, small feet. No one who comes down here leaves with the register.')],
        ['V', L('אז אצא רק עם מה שכתוב בו.', "Then I'll leave with only what is written in it.")],
      ]);
    });
  });

  // ---- the hall of doors
  await C.beat('c8_rooms', async () => {
    C.checkpoint('room1');
    await C.reach(PT.room2, 4.5, L('המשיכי אל האולם הבא', 'Go on to the next hall'));
    const l = C.lv(0);
    await C.fight([{ type: 'skeleton', at: PT.room2, dx: -3, dz: -2, level: l }, { type: 'skeleton', at: PT.room2, dx: 3, dz: -3, level: l }, { type: 'scorpion', at: PT.room2, dx: 0, dz: -5, level: l, delay: .8 }, { type: 'skeleton', at: PT.room2, dx: -4, dz: 3, level: l, delay: 1.4 }]);
    await C.use(PT.post2, L('לקשור את החוט', 'Tie the thread'), L('קשרי את החוט, ומצאי את הידית', 'Tie the thread, then find the lever'));
    tie(1); S.sfx('thread'); C.checkpoint('room2');
    await C.use(PT.lever2, L('למשוך בידית', 'Pull the lever'), L('פתחי את הדלת הדרומית', 'Open the south door'));
    await C.scene(async () => {
      C.shot({ x: 0, z: -8 }, 5, 4.5, 9, 1.4); S.sfx('stone_grind'); await S.wait(.7); st.gate('d2', false); S.shake(.3);
      await S.talk([
        ['c8_stone', L('את חושבת שמבוך עשוי מקירות? הוא עשוי מחוקים.', 'You think a maze is made of walls? It is made of rules.')],
        ['V', L('אז בוא נמצא את החוק שפותח אותו.', 'Then let us find the rule that opens it.')],
        ['c8_stone', L('...איש לא ענה לי ככה כבר הרבה זמן.', '...No one has answered me like that in a long time.')],
      ]);
    });
  });

  // ---- optional: Oren's brother in the west cell
  C.side('c8_q1', { at: PT.cellIn, label: L('אורן: חוט הביתה', 'Oren: A Thread Home'), cond: () => done('c8_rooms') && !done('c8_boss'), run: async () => {
    const dr = C.npc('doros', makeVillager(seedOf(71, false)), PT.doros, 1.6); dr.rig.root.scale.multiplyScalar(.9);
    await C.reach(PT.cell, 3.5, L('בדקי את התא המערבי', 'Search the west cell'));
    const l = C.lv(0);
    await C.fight([{ type: 'scorpion', at: PT.cell, dx: 1, dz: -2, level: l }, { type: 'scorpion', at: PT.cell, dx: 2, dz: 2, level: l }, { type: 'skeleton', at: PT.cell, dx: 3, dz: 0, level: l, delay: .8 }]);
    await C.scene(async () => { C.shot(PT.doros, 3, 2.4, 4.4); S.face(p, PT.doros); await S.talk([
      ['doros', L('לא הלכתי לאיבוד. הדלת פשוט... לא הייתה איפה שהשארתי אותה.', "I wasn't lost. The door just... wasn't where I left it.")],
      ['V', L('אורן מחכה למעלה. לך מאחוריי, ואל תיגע בשום ידית.', "Oren is waiting up top. Walk behind me, and don't touch a single lever.")],
    ]); });
    C.removeNpc('doros'); const f = C.follower('doros', dr.rig);
    await C.use(PT.knot, L('לקשור קשר בשבילו', 'Tie a knot for him'), L('קשרי בשבילו קשר בפתח התא', 'Tie him a knot at the mouth of the cell'));
    S.sfx('thread');
    await C.reach(PT.d1, 3.5, L('לווי את דורוס אל הדלת הצפונית', 'Walk Doros to the north door'));
    f.hold = true;
    await C.scene(async () => { C.shot(PT.d1, 4, 3, 6); await S.talk([
      ['V', L('מכאן החוט האדום מוביל עד האור. תחזיק בו ביד, ואל תעזוב עד שתראה עשב.', 'From here the red thread runs all the way to the light. Keep a hand on it, and do not let go until you see grass.')],
      ['doros', L('ואת?', 'And you?')],
      ['V', L('אני צריכה לרדת עוד.', 'I have further down to go.')],
    ]); });
    C.removeNpc('doros'); C.flag('oren', 1);
  } });

  // ---- the register
  await C.beat('c8_register', async () => {
    C.checkpoint('room2');
    await C.reach(PT.room3, 4.5, L('רדי אל היכל הרשומות', 'Go down to the register hall'));
    const l = C.lv(0);
    await C.fight([{ type: 'scorpion', at: PT.room3, dx: -3, dz: -1, level: l }, { type: 'skeleton', at: PT.room3, dx: 3, dz: -2, level: l }, { type: 'scorpion', at: PT.room3, dx: 0, dz: -4, level: l, delay: .8 }, { type: 'skeleton', at: PT.room3, dx: 4, dz: 3, level: l, delay: 1.4 }]);
    await C.use(PT.post3, L('לקשור את החוט', 'Tie the thread'), L('קשרי את החוט, וקראי את הקיר', 'Tie the thread, then read the wall'));
    tie(2); S.sfx('thread'); C.checkpoint('room3');
    await C.use(PT.register, L('לקרוא את ספר הרשומות', 'Read the register'), L('קראי את ספר הרשומות שבקיר', 'Read the register in the wall'));
    await C.scene(async () => {
      C.shot({ x: 0, z: -31, y: 1.8 }, 3, 2.6, 7, 1.5); S.music('omen');
      await S.talk([
        ['none', L('שמות. מאות, חקוקים בטורים. ליד כל שם אותה מילה: "חי". ולכל שם מסלול: מנמל, מעיר, מדרך, ולמטה, "בדרך האבן", אל "השער התחתון".', 'Names. Hundreds, cut in columns. Beside each the same word: LIVING. And for each a route: from a port, a city, a road, and down, "by the stone way", to "the lower gate".')],
        ['V', L('זאת רשת מעבר של מתים. ומישהו מעביר בה אנשים חיים.', 'This is a transit road for the dead. And someone is moving living people along it.')],
        ['none', L('בתחתית, השורה הכי חדשה. את השם שייפו מהאבן. נשאר רק: "יורש". מוצא: נמל העוגן. יעד: בית האחד שלמטה.', 'At the bottom, the newest line. The name has been ground off the stone. What is left: HEIR. From: Anchor Port. To: the house of the one below.')],
        ['none', L('ובמקום החתימה, חותם: שלושה ראשים של כלב, והאוזניים הפוכות.', 'And where the signature goes, a seal: three heads of a hound, the ears the wrong way round.')],
        ['V', C.flag('forged_transfer_found') ? L('אותו חותם מזויף שעל הלוח מהנמל. מישהו כותב בספר של האדס, בדרכים של האדס, ובלי האדס.', "The same forged seal as on the harbour slate. Someone is writing in Hades' book, on Hades' roads, without Hades.") : L('החותם של המרכבה, והוא מזויף. מישהו כותב בספר של האדס, בדרכים של האדס, ובלי האדס.', "The chariot's seal, and it is forged. Someone is writing in Hades' book, on Hades' roads, without Hades.")],
        ['V', L('Roye. העבירו אותך מכאן למטה, חי.', 'Roye. They took you down from here, alive.')],
      ]);
    });
    await C.use(PT.gate9, L('לבחון את שער הארד', 'Examine the bronze gate'), L('מצאי דרך לעבור בשער הארד', 'Find a way through the bronze gate'));
    await C.scene(async () => {
      C.shot({ x: 0, z: -35, y: 1.6 }, 2.6, 2.4, 5.4, 1.6); S.face(p, { x: 0, z: -36 });
      await S.say('none', L('שער ארד בלי ידית. תשעה מסמרים בולטים בשלוש שורות. שום כתובת, שום רמז.', 'A bronze gate with no handle. Nine studs in three rows. No inscription, no hint.'));
      S.sfx('clang'); await S.wait(.35); S.sfx('clang'); await S.wait(.35); S.sfx('clang'); await S.wait(.5);
      st.gate('d3', false); S.sfx('stone_grind'); S.shake(.25);
      await S.talk([
        ['none', L('היד של Val כבר לחצה: השלישי, השביעי, הראשון. לפני שהחליטה להרים אותה. השער נפתח.', "Val's hand has already pressed: the third, the seventh, the first. Before she decided to lift it. The gate opens.")],
        ['none', L('היא מסתכלת על היד שלה זמן מה.', 'She looks at her hand for a while.')],
        ['V', L('...ניחוש טוב.', '...A good guess.')],
        ['c8_stone', L('זה לא היה ניחוש. זאת הספירה. מי לימד אותך את הספירה?', 'That was no guess. That was the count. Who taught you the count?')],
      ]);
    });
  });

  // ---- optional: the contract
  let slabs = 0;
  C.side('c8_q2', { at: PT.slabA, label: L('הסוהר שלא קיבל שכר', 'The Unpaid Jailer'), cond: () => done('c8_register') && !done('c8_boss'), run: async () => {
    await C.scene(async () => { C.shot(PT.slabA, -3, 2.6, 4.2); await S.talk([
      ['none', L('לוח חוזה. "הסוהר ישמור על ספר הרשומות ועל השער התחתון. הסוהר לא יעזוב את המבוך. הסוהר יקבל אסימון חרס אחד לשנה."', 'A contract slab. "The warden shall keep the register and the lower gate. The warden shall not leave the labyrinth. The warden shall be paid one clay tally a year."')],
      ['V', L('אסימון לשנה. כמה שנים הוא כאן?', 'A tally a year. How many years has he been here?')],
    ]); }); slabs = 1;
    await C.use(PT.slabB, L('לקרוא את הלוח השני', 'Read the second slab'), L('קראי את לוח החוזה השני', 'Read the second contract slab'));
    await C.scene(async () => { C.shot(PT.slabB, 3, 2.6, 4.2); await S.talk([
      ['none', L('הלוח השני: מקום לשתי חתימות. באחת, טביעה של פרסה. השנייה, של המעסיק, ריקה. היא תמיד הייתה ריקה: האבן שם חלקה.', "The second slab: room for two signatures. In one, the print of a hoof. The other, the employer's, is empty. It was always empty: the stone there is smooth.")],
      ['none', L('למרגלות הלוח, בין האבק, אסימון חרס אחד עם חותם של שור. היחיד.', 'At the foot of the slab, in the dust, a single clay tally stamped with a bull. The only one.')],
      ['V', L('שילמו לו פעם אחת. והוא איבד אפילו את זה.', 'They paid him once. And he lost even that.')],
    ]); }); slabs = 2;
    await C.use(PT.niche, L('להחזיר את האסימון לגומחה', 'Return the tally to the niche'), L('החזירי את האסימון לגומחה שבאולם הדלתות', 'Return the tally to the niche in the hall of doors'));
    await C.scene(async () => { C.shot(PT.niche, -3, 2.6, 4.2); S.sfx('pickup'); await S.talk([
      ['none', L('גומחה בקיר, ובה מקום לשורה ארוכה של אסימונים. Val מניחה את האחד בראש השורה.', 'A niche in the wall, with room for a long row of tallies. Val sets the one at the head of the row.')],
      ['c8_stone', L('...חשבתי שהוא נשבר.', '...I thought it had broken.')],
    ]); });
    C.flag('jailer', 1); void slabs;
  } });

  // ---- Asterion
  let b = null;
  if (!done('c8_boss')) {
    C.checkpoint('room3');
    resetArena(); st.gate('arena', false);
    S.objective(L('עברי בשער אל הרצפה המסתובבת', 'Go through the gate onto the turning floor'));
    await S.goTo(PT.bossIn, () => p.pos.z < -44.4 && !p.dead); // (S.goTo: the mark comes back after an errand)
    S.objective(null);
    AR.told = false; g.onHornStuck = () => { if (AR.told) return; AR.told = true; S.toast(L('הקרן שלו <b>תקועה בקיר</b>. עכשיו!', 'His horn is <b>stuck in the wall</b>. Now!'), 5000); };
    try {
      b = await C.boss({
        type: 'c8_asterion', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 13 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
        hint: L('עמדי כך ש<b>קיר</b> יהיה בינך לבינו כשהוא מסתער: הקרן נתקעת, והוא חשוף.', 'Stand so that a <b>wall</b> is between you and him when he rushes: the horn sticks, and he is open.'),
        intro: async (bb) => {
          C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2.2 }, 4, 3, 8, 1.2);
          await S.talk([
            ['none', L('רצפה עגולה, וארבעה קירות עומדים עליה כמו חישורים של גלגל. מהשער הרחוק נכנס הקול שבאבן, והפעם יש לו גוף.', 'A round floor, and four walls standing on it like the spokes of a wheel. Through the far gate comes the voice in the stone, and this time it has a body.')],
            ['none', L('ראש של שור, כתפיים של סבל, וביד אחת קורה שבורה של שער, כאילו בדיוק תיקן משהו.', "A bull's head, a porter's shoulders, and in one hand the broken beam of a gate, as if he had just been mending something.")],
            ['c8_asterion', L('פתחת את השער התשיעי בלי שספרו לך. מי את, שאת יודעת את הספירה?', 'You opened the ninth gate without being given the count. Who are you, to know the count?')],
            ['V', L('אישה שמחפשת את בעלה. השם שלו שויף מהקיר שלך.', 'A woman looking for her husband. His name was ground off your wall.')],
            ['c8_asterion', L('אז את גנבת של רשומות, ואני כבול לעצור גנבים. לא משלמים לי על זה. אבל אני כבול.', 'Then you are a thief of records, and I am bound to stop thieves. I am not paid for it. But I am bound.')],
          ]);
          S.toast(L('<b>ארבעה קירות</b> על הרצפה. אסטריון מסתער בקו ישר: תני לו לפגוע בקיר.', '<b>Four walls</b> stand on the floor. Asterion rushes in a straight line: let him hit a wall.'), 8000);
        },
        onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>הקירות מסתובבים:</b> הם שוקעים, והקווים שעל הרצפה מראים איפה יעלו. אל תעמדי שם.', '<b>The walls turn:</b> they sink, and the lines on the floor show where they will rise. Do not stand there.') : L('<b>החוט נחתך:</b> שתי יציאות אדומות, אחת נכבית. רוצי אל זו שנשארה.', '<b>The thread is cut:</b> two red ways out, one goes dark. Run to the one that is left.'), 7000),
      });
    } finally { g.onHornStuck = null; }
    C.story.done.add('c8_boss'); g.autosave();
  }

  // ---- he yields the register
  await C.beat('c8_end', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      if (!b) { const r = makeAsterion(); C.npc('c8_asterion', r, PT.boss, 0); }
      C.shot({ ...at, y: 2 }, 4, 3, 6.5, 1.4); S.face(p, at); S.music('fate');
      await S.talk([
        ['none', L('אסטריון יורד על ברך אחת ומניח את הקורה על הרצפה, בזהירות, כמו שמניחים כלי עבודה.', 'Asterion goes down on one knee and lays the beam on the floor, carefully, the way one sets down a tool.')],
        ['c8_asterion', L('מספיק. החוק אומר: הסוהר נכנע למי שעומד כשהקירות נעצרים. לא אני כתבתי אותו. אני שמח שהוא קיים.', 'Enough. The rule says: the warden yields to the one left standing when the walls stop. I did not write it. I am glad it exists.')],
        ['V', L('אני לא הולכת להרוג אותך.', "I'm not going to kill you.")],
        ['c8_asterion', L('אף אחד לא הורג אותי. הורגים ראש של שור בסיפור, והולכים הביתה.', "No one ever does. They kill a bull's head in a story, and go home.")],
        ['c8_asterion', L('אדם חי ירד מכאן קשור, במרכבה שחורה. פתחתי את השער התחתון כי על הצו היה חותם. הוא המשיך אל בית האדס.', "A living man came down through here bound, on a black chariot. I opened the lower gate because the order bore a seal. He went on toward the house of Hades.")],
        ['c8_asterion', L('הוא לא נרשם כמת. הסתכלתי עליו, והוא הסתכל בחזרה. הוא שאל איך קוראים לי. אף אחד לא שואל.', 'He was not entered as dead. I looked at him, and he looked back. He asked what my name was. No one asks.')],
        ['V', L('זה הוא. אסטריון, מי מחזיק את החוזה שלך?', 'That is him. Asterion, who holds your contract?')],
      ]);
      if (C.flag('jailer')) await S.talk([
        ['c8_asterion', L('החזרת את האסימון לגומחה. זה היחיד ששולם אי פעם. איבדתי אותו לפני שמונים שנה.', 'You put the tally back in its niche. It is the only one that was ever paid. I lost it eighty years ago.')],
        ['c8_asterion', L('השורה של השם בחוזה ריקה. תמיד הייתה. מלך בלי שם אי אפשר לתבוע על שכר.', 'The line for the name on the contract is empty. It always was. A king with no name cannot be sued for wages.')],
        ['V', L('הוא שוב. בכל מקום שאני מגיעה אליו, הוא כבר מחק את עצמו.', 'Him again. Everywhere I reach, he has already rubbed himself out.')],
      ]); else await S.talk([
        ['c8_asterion', L('למי שמחזיק אותו אין שם לכתוב עליו. השורה ריקה. כך הוא שולט: אי אפשר לקרוא לו לדין.', 'The one who holds it has no name to write on it. The line is empty. That is how he rules: he cannot be called to account.')],
        ['V', L('המלך בלי השם.', 'The king with no name.')],
      ]);
      await S.talk([
        ['none', L('הוא מושיט לה טבעת ברזל כבדה, חתומה בראש של שור: אות המעבר של הסוהר.', "He holds out a heavy iron ring stamped with a bull's head: the warden's token of passage.")],
        ['c8_asterion', L('הראי אותה בשער התחתון. היא אומרת שהנושאת יורדת חיה, ברשות. מעבר לזה, המעבורת והכלב יחליטו בעצמם.', 'Show it at the lower gate. It says the bearer goes down living, by leave. Beyond that, the ferry and the hound will decide for themselves.')],
        ['V', L('אני לא יודעת לשבור את החוזה שלך. הלוואי שידעתי.', "I don't know how to break your contract. I wish I did.")],
        ['c8_asterion', L('לא ביקשתי.', 'I did not ask.')],
        ['V', L('אבל אני יכולה לספר. אצלנו מספרים על מפלצת במבוך. אני אספר על סוהר שאף אחד לא שילם לו.', 'But I can tell it. Where I come from they tell of a monster in a maze. I will tell them of a jailer nobody paid.')],
        ['c8_asterion', L('...תספרי את זה במדויק.', '...Tell it accurately.')],
      ]);
      C.flag('underworld_pass', 1); C.flag('asterion_spared', 1); S.sfx('quest_done');
      await g.fade(1, 1);
      C.shot(PT.oren, 3.4, 2.6, 5, 50); await g.fade(0, 1);
      if (C.flag('oren')) await S.talk([
        ['none', L('למעלה, בפתח המערה, נער יוצא אל האור כשיד אחת עדיין על החוט האדום. אורן לא אומר מילה. הוא רק תופס אותו.', "Up above, at the cave mouth, a boy comes out into the light with one hand still on the red thread. Oren says nothing at all. He just takes hold of him.")],
        ['oren', L('היא אמרה לך לא לעזוב את החוט, נכון? טוב. תמיד תקשיב לה.', "She told you not to let go of the thread, didn't she? Good. Always listen to her.")],
      ]); else await S.talk([
        ['none', L('למעלה, בפתח המערה, אורן עדיין יושב ליד קצה החוט האדום. לקראת ערב החוט נמתח, ומישהו צעיר ומאובק יוצא לאורכו אל האור.', 'Up above, at the cave mouth, Oren still sits by the end of the red thread. Toward evening the thread pulls taut, and someone young and dusty comes out along it into the light.')],
      ]);
      await g.fade(1, 1.2);
      await S.say('none', L('השער התחתון פתוח. המדרגות יורדות רחוק יותר מהאור של המנורות. Val כבר הייתה בין המתים. בדרך הזאת, אף פעם.', 'The lower gate stands open. The stairs go down further than the lamps reach. Val has been among the dead before. Never by this road.'));
    });
  });
}

export default { n: 8, title: L('החוט שמתחת לאבן', 'The Thread Beneath Stone'), setup, stage, run };
