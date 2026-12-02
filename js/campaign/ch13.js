// Chapter 13: The Brother Behind the Flood (Roy 25.11, campaign package CH13). The forbidden way out of the Underworld comes
// up in the drowned cisterns under the flood plain. Roye is alive behind a gate that water holds shut; the king with no
// name is DEUCALION, his brother, who took him to hide him from Olympus and called it protection. Val opens two sluices,
// fights him to the last point of his strength, and offers a hand instead of the blow. Roye walks out, and on a dry ledge
// tells her the thing he never told: he stole the fire, and Prometheus, his father, took the blame.
// Stage: the arrival pool, the gate hall with Roye's cell, the west and east sluice rooms, the heart of the cistern
// (arena: six dry cells, two valves), the dry ledge under the daylight shaft.
// Boss: DEUCALION (yields at 1 HP, the mercy window: no killing blow exists). Phase 1 Flood Spear (a fan of three lanes
// with gaps) + Rising Cells (the dry cells flood one after another); phase 2 Brother's Echo (a water double repeats the fan
// into the gaps 1.2 s later) + Pressure Gate (everything floods but the ground by the lit valve; turning that valve drains
// it and staggers him); phase 3 the same, faster, five cells of six.
// Beats: c13_arrive c13_gate c13_sluice1 c13_sluice2 c13_king c13_boss c13_free c13_truth c13_end.
// Optional: c13_q1 (The Flood Ledger), c13_q2 (A Hand Through Iron).
// Flags set: cf_roye_rescued, cf_deucalion_spared, cf_roye_fire_truth, cf_rescue_prometheus_goal, cf_flood_ledger,
// cf_clasp_returned, cf_deucalion_tone (1 accused, 2 asked). Read (optional): cf_forged_transfer_found (ch6), cf_clasp (ch5).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, makeRain } from '../models.js';
import { makeNamelessKing } from '../cast.js';
import { batchRig } from '../rigbatch.js';
import { registerCBoss } from './cboss.js';
import { V3, off, angOf } from './stage.js';

NAMES.deucalion ||= { n: { he: 'דאוקליון', en: 'Deucalion' }, c: '#8fb0c8' };
NAMES.c13_deucalion = NAMES.deucalion;

// ---------------------------------------------------------------- the heart of the cistern: six dry cells, two valves, the water double
const AR = { c: { x: 0, z: -20 }, r: 14 };
const CELLS = [0, 1, 2, 3, 4, 5].map((i) => ({ x: AR.c.x + Math.sin(i * Math.PI / 3 + .52) * 8, z: AR.c.z + Math.cos(i * Math.PI / 3 + .52) * 8 }));
const VALVES = [{ x: -10.6, z: -13.6, safe: { x: -8.6, z: -15 } }, { x: 10.6, z: -26.4, safe: { x: 8.6, z: -25 } }];
const merged = (r) => { batchRig(r); return r; }; // (merged from the first frame, not when the camera first finds them)
const HB = { marks: [], valve: -1, used: -1, a0: 0, dbl: null, told: false };
const TEAL = '#4ad0c8';
const aim = (b) => Math.atan2(b.g.player.pos.x - b.pos.x, b.g.player.pos.z - b.pos.z);
const fan = (a, offs) => offs.map((d) => ({ t: 'lane', a: a + d, len: 13, w: 1.7 }));
function clearValve() { if (HB.valve >= 0) HB.marks[HB.valve].visible = false; HB.valve = -1; }
function resetArena() { clearValve(); HB.used = -1; if (HB.dbl) HB.dbl.visible = false; }
function kneel(r) { r.body.position.y = -.34; r.torso.rotation.x = .42; r.head.rotation.x = .34; } // (the mercy window: on his knees, the tablet fallen)

function setup() {
  registerCBoss('c13_deucalion', {
    name: L('דאוקליון', 'Deucalion'), title: L('מלך המבול, האח שמאחורי המים', 'King of the flood, the brother behind the water'),
    make: makeNamelessKing, hp: 1250, dmg: 25, speed: 3.5, radius: .7, height: 2.3, scale: 1.2, keep: 5, color: '#30303a', splash: ['#ffffff', TEAL, '#30303a'],
    leash: { x: AR.c.x, z: AR.c.z, r: 9 }, yield: true, gap: 1.05, firstWait: 2.2,
    phases: [
      { hp: 1, attacks: ['spear', 'cells'] },
      { hp: .7, attacks: ['spear', 'cells', 'echo', 'pressure'] },
      { hp: .35, attacks: ['spear', 'cells', 'echo', 'pressure'], speed: 1.2 },
    ],
    attacks: {
      // Flood Spear: three spears of water in a fan; stand in a gap between them
      spear: { wind: 1.3, rec: 2, max: 30, weight: 2, noFace: true, shapes: (b) => fan(aim(b), [-.62, 0, .62]), mul: 1, vuln: 1.2, sfxWind: 'splash', fx: ['#ffffff', TEAL, '#2a6a6a'] },
      // Rising Cells: the dry cells flood in order, one after another, and stay under for a while; two stay dry (one in the last phase)
      cells: { wind: .7, rec: 2.4, cd: 9, noHit: true, shake: 0, sfxWind: 'rumble', shapes: () => [],
        strike: (b) => { const s = Math.floor(b.rnd() * 6), n = b.phase > 1 ? 5 : 4; for (let i = 0; i < n; i++) { const c = CELLS[(s + i) % 6]; b.zone({ x: c.x, z: c.z, r: 3.3, delay: 1.3 + i * .55, mul: .8, linger: b.phase > 1 ? 4.5 : 3, color: TEAL, sfx: 'splash' }); } } },
      // Brother's Echo: the fan, then his water double throws it again into the gaps
      echo: { wind: 1.3, rec: .15, max: 30, noFace: true, shapes: (b) => fan(HB.a0 = aim(b), [-.62, 0, .62]), mul: 1, sfxWind: 'splash', fx: ['#ffffff', TEAL, '#2a6a6a'],
        end: (b) => { if (!b.yielded) b.begin('echo2'); } },
      echo2: { wind: 1.05, rec: 2.2, noFace: true, shapes: () => fan(HB.a0, [-.31, .31]), mul: 1, vuln: 2, sfxWind: 'magic', fx: ['#ffffff', TEAL, '#2a6a6a'],
        begin: (b) => { const D = HB.dbl; D.position.set(b.pos.x + Math.cos(HB.a0) * 1.7, 0, b.pos.z - Math.sin(HB.a0) * 1.7); D.rotation.y = HB.a0; D.visible = true; } },
      // Pressure Gate: the whole floor floods except the ground by the lit valve; turn that valve to drain it and break his footing
      pressure: { wind: 4.6, rec: 1.5, cd: 18, weight: 2, mul: 1.3, sfxWind: 'rumble', sfxHit: 'splash', fx: ['#ffffff', TEAL, '#2a6a6a'],
        shapes: (b) => { clearValve(); HB.valve = b.rnd() < .5 ? 0 : 1; HB.marks[HB.valve].visible = true; return [{ t: 'ring', at: VALVES[HB.valve].safe, r0: 4, r1: 30 }]; },
        begin: (b) => { b.say(L('שער הלחץ!', 'The pressure gate!')); }, strike: () => clearValve() },
    },
    onUpdate(b) {
      if (HB.dbl.visible && (!b.act || b.act.id !== 'echo2' || b.act.struck)) HB.dbl.visible = false;
      if (HB.valve >= 0 && (!b.act || b.act.id !== 'pressure')) clearValve();
      if (HB.used >= 0) {
        const i = HB.used; HB.used = -1;
        if (b.act && b.act.id === 'pressure' && !b.act.struck && HB.valve === i) { clearValve(); b.g.S.sfx('door_stone'); b.stun(3.2); }
      }
    },
    onYield: (b) => { resetArena(); if (b.rig.tablet) b.rig.tablet.visible = false; b.rig.tick = kneel; },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 46, face: Math.PI }, gallery: { x: 0, z: 32 }, hall: { x: 0, z: 19 }, bars: { x: 5.2, z: 12.4 }, cell: { x: 9.6, z: 7.6 },
  west: { x: -22.5, z: 26 }, westIn: { x: -16, z: 23.4 }, wheel1: { x: -26.2, z: 27.6 }, ledger: { x: -24.5, z: 21.6 }, order: { x: -19.4, z: 29.6 },
  east: { x: 22.5, z: 29 }, eastIn: { x: 16, z: 26 }, wheel2: { x: 26.2, z: 31 }, muster: { x: 24.6, z: 24.4 },
  inner: { x: 0, z: 4 }, bossIn: { x: 0, z: -9 }, boss: { x: 0, z: -22 }, kingTalk: { x: 0, z: -14 },
  out: { x: 0, z: -39 }, ledge: { x: 0, z: -49 }, fire: { x: -2, z: -50 }, sit: { x: .4, z: -49 }, stair: { x: 2.4, z: -53.2 },
};
function wheelPost(K, x, z, color) {
  K.tcyl(K.stat, .28, .36, 1.2, '#6a6e68', x, .6, z, 7); K.circ(x, z, .5);
  const w = K.dyn(x, 1.35, z); tcyl(w, .62, .62, .1, color, 0, 0, 0, 8); box(w, 1.5, .12, .12, '#3a2e24', 0, 0, 0); box(w, .12, .12, 1.5, '#3a2e24', 0, 0, 0); K.P.bake(w);
  return w;
}
function stage() {
  return {
    name: L('בורות המבול', 'The Flood Cisterns'), points: PT, music: 'dread', surface: 'stone', seed: 13, edge: 'drop', dropH: 3.2,
    shapes: [{ c: [0, 46], r: 5 }, { a: [0, 42], b: [0, 28], w: 2.8 }, { c: [0, 19], r: 9.5 }, { a: [4.5, 13], b: [9.5, 8], w: 2.1 }, { c: [10, 7.2], r: 3.6 },
      { a: [-8, 21], b: [-17, 24], w: 2.5 }, { c: [-22.5, 26], r: 6.5 }, { a: [8, 22.5], b: [17, 26.5], w: 2.5 }, { c: [22.5, 29], r: 6.5 },
      { a: [0, 10], b: [0, -7], w: 2.8 }, { c: [AR.c.x, AR.c.z], r: AR.r }, { a: [0, -33], b: [0, -44], w: 2.5 }, { c: [0, -49], r: 6 }],
    gates: { cell: { a: [5.3, 9.4], b: [8.3, 12.2], color: '#4a3a2e', closed: true }, arena: { a: [-3, 2], b: [3, 2], color: '#4a3a2e', closed: true }, out: { a: [-2.8, -37], b: [2.8, -37], color: '#4a3a2e', closed: true } },
    water: { y: -.75, color: '#1c6a66', opacity: .84 },
    sky: { sun: '#d8f0e0', sunI: 1, sky: '#8ab8b0', ground: '#3a5650', hemiI: 2.4, fog: '#123a3c', night: .28, fogNear: 20, fogFar: 82 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .5 ? '#25504e' : '#2e5c56';
      if (d > -.6) return h < .5 ? '#5e7e62' : '#6a8a6a'; // moss on every edge
      const ra = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (ra < AR.r) { for (const c of CELLS) if (Math.hypot(x - c.x, z - c.z) < 3.1) return h < .5 ? '#d0c298' : '#c6b88e'; return ra < 2.6 ? '#b8ac88' : h < .5 ? '#7e8a78' : '#74806e'; } // dry cells pale, the wet floor between them
      if (z < -43) return h < .5 ? '#c8bc94' : '#beb28a'; // the dry ledge
      return (Math.floor(x / 1.8) + Math.floor(z / 1.8)) & 1 ? '#aea27c' : '#a29672';
    },
    build(K) {
      const ST = '#9a9478', ST2 = '#7e7a64', W = '#ffb060';
      const pillar = (x, z, h = 9) => { K.tcyl(K.stat, .6, .7, h, ST2, x, h / 2 - 3, z, 8).castShadow = true; K.box(K.stat, 1.7, .4, 1.7, ST, x, h - 3.1, z); };
      // pillars rising out of the water all round, and the low arches of the gallery
      for (const [x, z] of [[-5, 38], [5, 38], [-5, 30], [5, 30], [-12, 12], [-13, 30], [13, 17], [14, 36], [-30, 20], [-27, 34], [30, 23], [28, 37], [-6, 0], [6, 0], [-17, -12], [17, -12], [-18, -28], [18, -28], [-9, -37], [9, -37], [-7, -52], [8, -46]]) pillar(x, z, 8 + K.R() * 3);
      K.brazier(-3, 43.5, W); K.brazier(3.2, 24.8, W); K.brazier(-6.5, 13.2, W);
      K.rock(-3.4, 47.6, .8, '#6a7a6a'); K.rock(3.6, 48.2, .6, '#6a7a6a');
      // Roye's cell: a mat, a jug, one lamp
      K.slab(10.6, 6.2, 2, 1.1, .12, '#8a7a54', .5); K.tcyl(K.stat, .16, .12, .4, '#b86a3a', 8.2, .2, 5.4, 7); K.lamp(10, 2.4, 7, '#ffc070', 9, 1.8); K.tcyl(K.stat, .05, .08, .2, '#c89a4a', 12, .1, 8.6, 6);
      // the sluice rooms: a wheel on a post, a channel mouth, crates the water left; the ledger alcove (west), the muster wall (east)
      HB.wheel1 = wheelPost(K, PT.wheel1.x + .9, PT.wheel1.z + .5, '#8a5a3a'); HB.wheel2 = wheelPost(K, PT.wheel2.x + .9, PT.wheel2.z + .5, '#8a5a3a');
      for (const s of [-1, 1]) { const x = s * 22.5, z = s < 0 ? 26 : 29; K.wall([x + s * 5.4, z - 3.4], [x + s * 5.4, z + 3.4], 2.8, ST, .7); K.box(K.stat, .5, 1.5, 2.2, '#1a3a3a', x + s * 5.1, 1, z); K.crate(x - s * 1.5, z + 4.4, .45, '#5a4a34'); K.crate(x - s * 2.6, z + 4, .32, '#5a4a34'); K.brazier(x + s * 1.2, z - 5, W); }
      K.box(K.stat, 1.3, .9, .12, '#b0a890', PT.ledger.x - .5, .6, PT.ledger.z - .9).rotation.set(-.2, .5, 0); K.box(K.stat, .7, .5, .1, '#b08a4a', PT.order.x + .6, .4, PT.order.z + .7).rotation.set(-.3, -2.4, 0);
      K.wall([22.6, 22.6], [27.2, 24.4], 2.6, '#8e8870', .5); for (let i = 0; i < 5; i++) K.box(K.stat, .12, .5, .04, '#4a4a40', 23.4 + i * .8, 1.3, 23.2 + i * .31).rotation.y = 1.2;
      // the heart: a low kerb round the floor, the two valves (red west, blue east), lamps at the mouth
      for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283; if (Math.abs(Math.sin(a)) < .2) continue; K.box(K.stat, .5, .45, 2.6, ST2, AR.c.x + Math.sin(a) * (AR.r - .3), .22, AR.c.z + Math.cos(a) * (AR.r - .3)).rotation.y = a + 1.571; }
      wheelPost(K, VALVES[0].x, VALVES[0].z, '#c84a3a'); wheelPost(K, VALVES[1].x, VALVES[1].z, '#3a7ac8');
      HB.marks = VALVES.map((v, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 28), new THREE.MeshBasicMaterial({ color: i ? '#6ab0ff' : '#ff7a5a', transparent: true, opacity: .85, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(v.x, .12, v.z); m.visible = false; K.root.add(m); return m; });
      K.brazier(-4.2, -7.6, W, { r: 15, i: 2.4 }); K.brazier(4.2, -7.6, W, { r: 15, i: 2.4 }); K.brazier(-9, -30, W, { r: 15, i: 2.2 }); K.brazier(9.6, -10.6, W, { r: 15, i: 2.2 });
      // his water double: a figure of water, shown only while it throws the echo
      HB.dbl = K.dyn(0, 0, 0); tcyl(HB.dbl, .34, .5, 1.5, '#7ae0d8', 0, .75, 0, 7, { basic: true, noShadow: true }); ball(HB.dbl, .3, '#a8f0e8', 0, 1.85, 0, 1, { basic: true, noShadow: true }); cone(HB.dbl, .5, .7, '#7ae0d8', 0, 2.2, -.05, 6, { basic: true, noShadow: true }); K.P.bake(HB.dbl); HB.dbl.visible = false;
      // the dry ledge: a fire, a stair cut up toward daylight, one shaft of light
      K.prop(K.P.makeCampfire(), PT.fire.x, PT.fire.z);
      for (let i = 0; i < 6; i++) K.box(K.stat, 2.6, .35 + i * .35, .7, '#b8ac88', 3.2 + i * .25, (.35 + i * .35) / 2, -53.2 - i * .7).rotation.y = -.3;
      K.rock(-4.2, -52.4, 1, '#8a8468'); K.rock(4.8, -47, .7, '#8a8468');
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 3.4, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#f4f0c8', transparent: true, opacity: .1, depthWrite: false, side: THREE.DoubleSide })); shaft.position.set(1.5, 8, -51); K.root.add(shaft);
      K.lamp(1.5, 5, -51, '#f4f0c8', 14, 1.6);
      K.tick((dt, tt) => {
        if (HB.valve >= 0) HB.marks[HB.valve].scale.setScalar(1 + Math.sin(tt * 9) * .1);
        if (HB.spin > 0) { HB.spin -= dt; (HB.spinW || HB.wheel1).rotation.y += dt * 5; }
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const turn = (w) => { HB.spinW = w; HB.spin = 1.6; S.sfx('stone_grind'); S.shake(.4); };
  const freed = done('c13_free');
  let roye = null;
  if (!freed) roye = C.npc('rain', merged(makeRain()), PT.cell, angOf(PT.cell, PT.bars));
  if (done('c13_sluice2')) st.gate('arena', false);
  if (freed) { st.gate('cell', false); st.gate('out', false); }

  // ---- up out of the forbidden way
  await C.beat('c13_arrive', async () => {
    await C.scene(async () => {
      C.shot(PT.start, 6, 5, 9, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('הזרם מעלה אותה אל בור אבן עצום. מים ירוקים, עמודים שנעלמים בחושך, ואור יום דק מסדק רחוק.', 'The current lifts her into a vast stone cistern. Green water, pillars lost in the dark, a thread of daylight from a far crack.')],
        ['V', L('אוויר. אוויר של חיים. האדס עמד במילה שלו.', 'Air. Living air. Hades kept his word.')],
        ['V', L('מתחת למישור שהמבול הטביע. בית כלא שבנה מלך שלא רוצה שימצאו אותו.', 'Under the plain the flood drowned. A prison built by a king who does not want to be found.')],
      ]);
    });
    await C.reach(PT.hall, 5, L('לכי אחרי אור המנורות אל אולם הבור', 'Follow the lamplight into the cistern hall'));
  });

  // ---- the gate that water holds: Roye
  await C.beat('c13_gate', async () => {
    C.checkpoint('gallery');
    await C.reach(PT.bars, 2.6, L('מישהו יושב מאחורי הסורגים', 'Someone is sitting behind the bars'));
    await C.scene(async () => {
      C.shot({ x: 7.6, z: 10, y: 1.3 }, 3.2, 2.6, 5.4, 1.2); S.face(p, PT.cell); S.face(roye, PT.bars); S.music('fate');
      await S.talk([
        ['none', L('מאחורי סורגי ברזל, לאור מנורה אחת, יושב אדם על רצפת האבן וקושר קשרים ברשת דייגים שאין לו.', 'Behind iron bars, by the light of one lamp, a man sits on the stone floor tying knots in a fishing net he does not have.')],
        ['V', L('Roye.', 'Roye.')],
        ['none', L('הוא מרים את הראש. רגע ארוך הוא לא זז, כמו מי שכבר חלם את זה יותר מדי פעמים.', 'He lifts his head. For a long moment he does not move, like a man who has dreamed this too many times.')],
        ['rain', L('את אמיתית. אלה שבחלומות אף פעם לא מגיעות רטובות.', "You're real. The ones in the dreams never arrive wet.")],
        ['V', L('עברתי את הנהר, את הכלב ואת מלך המתים. סורגים לא יעצרו אותי.', 'I crossed the river, the hound and the king of the dead. Bars will not stop me.')],
        ['none', L('היא מושיטה יד בין הסורגים. הוא אוחז בה בשתי ידיו. הטבעת שלו, על האצבע שלה, קרה.', 'She puts a hand through the bars. He takes it in both of his. His ring, on her finger, is cold.')],
        ['rain', L('אל תחפשי מנעול. אין מנעול. המים מחזיקים את השער, לחץ משני הצדדים. ככה הוא בונה.', "Don't look for a lock. There is none. Water holds this gate, pressure from both sides. That is how he builds.")],
        ['V', L('דאוקליון.', 'Deucalion.')],
        ['rain', L('אז מישהו אמר לך את השם. הוא אחי, Val.', 'So someone told you the name. He is my brother, Val.')],
        ['V', L('אח. אמרת לי שאין לך אף אחד.', 'A brother. You told me you had no one.')],
        ['rain', L('אמרתי לך הרבה דברים קטנים כדי לא להגיד דבר אחד גדול. אני אגיד אותו. לא דרך סורגים.', 'I told you many small things so I would not have to say one large one. I will say it. Not through bars.')],
        ['rain', L('שני סכרים, במערב ובמזרח. תפתחי את שניהם והלחץ ייפול. אני שומע את המים מכאן. אצעק לך.', "Two sluices, west and east. Open both and the pressure drops. I can hear the water from here. I'll call out.")],
        ['V', L('אל תזוז מכאן.', "Don't go anywhere.")],
        ['rain', L('זו הבדיחה הראשונה שלך מאז החתונה. התגעגעתי.', "That's your first joke since the wedding. I missed them.")],
      ]);
    });
  });

  // ---- optional: the clasp through the bars, and the flood ledger
  C.side('c13_q2', { at: PT.bars, label: L('יד דרך הברזל', 'A Hand Through Iron'), cond: () => done('c13_gate') && !done('c13_king'), run: async () => {
    await C.scene(async () => {
      C.shot({ x: 7.6, z: 10, y: 1.3 }, 3, 2.4, 5); S.face(p, PT.cell);
      await S.talk([
        ['none', L('Val מוציאה את אבזם הארד הקרוע, זה שמצאה באפר על סף הבית, ומעבירה אותו בין הסורגים.', 'Val takes out the torn bronze clasp, the one she found in the ash on their threshold, and passes it between the bars.')],
        ['rain', L('האבזם של המעיל. חשבתי שהוא נשרף עם כל השאר.', 'My cloak clasp. I thought it burned with everything else.')],
        ['V', L('אמרת פעם שזה הדבר היחיד שנשאר לך מהבית הקודם. אף פעם לא שאלתי איזה בית.', 'You said once it was the only thing left of the home before ours. I never asked which home.')],
        ['rain', L('של אבא שלי. הוא חישל אותו בעצמו, באש שלא הייתה אמורה להיות שלו.', "My father's. He forged it himself, in a fire that was never meant to be his.")],
        ['none', L('הוא מהדק את האבזם על הכתף, באותה תנועה של כל בוקר. לרגע המקום הזה הוא רק חדר.', 'He fastens the clasp at his shoulder, the same motion as every morning. For a moment this place is only a room.')],
      ]);
    });
    C.flag('clasp_returned', 1);
  } });
  C.side('c13_q1', { at: PT.ledger, label: L('ספר המבול', 'The Flood Ledger'), cond: () => done('c13_gate'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.ledger, 3, 2.6, 4.6);
      await S.talk([
        ['none', L('לוח אבן מכוסה שורות קטנות. שמות. מאות שמות, כל אחד עם סימן של סירה לידו.', 'A stone slab covered in small rows. Names. Hundreds of names, each with the mark of a boat beside it.')],
        ['none', L('"אלה שנמשו מהמים בידי המלך." השם הראשון חרוט עמוק מכל האחרים: פירה.', '"THOSE DRAWN FROM THE WATER BY THE KING\'S HAND." The first name is cut deeper than all the rest: PYRRHA.')],
        ['V', L('הוא הציל אותם. אחד אחד. ואז שכח איך מפסיקים.', 'He saved them. One by one. And then forgot how to stop.')],
      ]);
    });
    await C.use(PT.order, L('לבחון את לוח הארד', 'Examine the bronze leaf'), L('יש עוד לוח, ליד הארגזים', 'There is another leaf, by the crates'));
    await C.scene(async () => {
      C.shot(PT.order, 3, 2.6, 4.6);
      await S.talk([
        ['none', L('לוח ארד ישן, ירוק מרוב מים: צו הכבילה המקורי.', 'An old bronze leaf, green with water: the original order of chaining.')],
        ['none', L('"הטיטאן ייכבל לסלע עד שהחוב ישולם."', '"THE TITAN SHALL BE BOUND TO THE ROCK UNTIL THE DEBT IS PAID."')],
        ['none', L('מישהו העתיק אותו ביד, שוב ושוב, בשוליים. כמו מי שמחפש טעות בחשבון.', 'Someone has copied it out by hand, over and over, in the margins. Like a man looking for the mistake in a sum.')],
        ['V', L('"עד שהחוב ישולם." לא כתוב על ידי מי.', '"Until the debt is paid." It does not say by whom.')],
      ]);
    });
    C.flag('flood_ledger', 1);
  } });

  // ---- the west sluice
  const pack = (at, l, n) => { const T = ['skeleton', 'crab', 'serpent', 'skeleton', 'crab'], out = []; for (let i = 0; i < n; i++) out.push({ type: T[i % 5], at, dx: Math.sin(i * 2.1 + 1) * 3, dz: Math.cos(i * 2.1 + 1) * 3, level: l, delay: i * .5 }); return out; };
  await C.beat('c13_sluice1', async () => {
    C.checkpoint('hall');
    await C.reach(PT.westIn, 3.5, L('פתחי את הסכר המערבי', 'Open the west sluice'));
    await S.say('rain', L('משמאלך, Val! שומרי המים שלו. הם עולים כשמישהו מתקרב לגלגל!', 'On your left, Val! His water guards. They rise when anyone nears the wheel!'));
    await C.fight(pack(PT.west, C.lv(0), 4));
    await C.use(PT.wheel1, L('לסובב את גלגל הסכר', 'Turn the sluice wheel'), L('סובבי את הגלגל', 'Turn the wheel'));
    turn(HB.wheel1);
    await C.scene(async () => {
      C.shot(PT.west, 6, 5, 8, 1.3);
      await S.talk([
        ['none', L('הגלגל חורק ונכנע. אי שם מתחת לרצפה, מים כבדים מתחילים לזוז.', 'The wheel shrieks and gives. Somewhere under the floor, heavy water begins to move.')],
        ['rain', L('אחד! השער רועד. עכשיו המזרחי!', 'One! The gate is shaking. Now the east one!')],
      ]);
    });
  });

  // ---- the east sluice, and the wall of captains
  await C.beat('c13_sluice2', async () => {
    C.checkpoint('hall');
    await C.reach(PT.eastIn, 3.5, L('פתחי את הסכר המזרחי', 'Open the east sluice'));
    await S.say('rain', L('יותר מהם בצד הזה. תישארי על האבן היבשה!', 'More of them on this side. Stay on the dry stone!'));
    await C.fight(pack(PT.east, C.lv(0), 5));
    await C.use(PT.muster, L('לקרוא את הקיר', 'Read the wall'), L('על הקיר חרוטים שמות', 'There are names cut into the wall'));
    await C.scene(async () => {
      C.shot(PT.muster, 3, 2.6, 4.6);
      await S.talk([
        ['none', L('קיר מפקד: "הקברניטים של המלך." שבעה שמות. אחד מהם נמחק באזמל, אבל אפשר עוד לקרוא אותו.', 'A muster wall: "THE KING\'S CAPTAINS." Seven names. One has been struck out with a chisel, but it can still be read.')],
        ['none', L('"פילון מאלאיה. עזב את משמרתו."', '"PHILON OF ELAIA. LEFT HIS POST."')],
        ['V', L('פילון. הכרת את החותם כי פעם ענדת אותו.', 'Philon. You knew the seal because you once wore it.')],
        ['V', L('ונשארת ליד המדורה שלי כל הזמן הזה. אחר כך נדבר, זקן.', 'And you stayed by my fire all this time. We will talk later, old man.')],
      ]);
    });
    await C.use(PT.wheel2, L('לסובב את גלגל הסכר', 'Turn the sluice wheel'), L('סובבי את הגלגל', 'Turn the wheel'));
    turn(HB.wheel2);
    await C.scene(async () => {
      C.shot(PT.inner, 5, 5, 9, 1.3);
      await S.wait(.8); st.gate('arena', false);
      await S.talk([
        ['none', L('המים יורדים בשאגה. הסורגים שבדרך אל לב הבור שוקעים אל תוך הרצפה.', 'The water drops with a roar. The bars on the way to the heart of the cistern sink into the floor.')],
        ['rain', L('השער שלי עדיין סגור. הוא מחזיק אותו בעצמו עכשיו. Val, הוא שם למטה. הוא מחכה לך.', 'My gate is still shut. He is holding it himself now. Val, he is down there. He is waiting for you.')],
      ]);
    });
  });

  // ---- Deucalion
  await C.beat('c13_king', async () => {
    C.checkpoint('hall'); st.gate('arena', false);
    const k = C.npc('deucalion', merged(makeNamelessKing()), PT.boss, 0);
    await C.reach(PT.kingTalk, 4, L('רדי אל לב הבור', 'Go down to the heart of the cistern'));
    await C.scene(async () => {
      C.shot({ x: PT.boss.x, z: PT.boss.z, y: 1.6 }, 4, 2.6, 8, 1.2); S.face(p, PT.boss); S.face(k, p.pos);
      await S.wait(2.4);
      await S.talk([
        ['none', L('בלב הבור, על אי של אבן יבשה, עומד אדם בברדס כהה. בידיו לוח אבן סדוק. אין לו פנים שאפשר לזכור.', 'At the heart of the cistern, on an island of dry stone, a hooded man stands. In his hands, a cracked stone tablet. He has no face one could remember.')],
        ['deucalion', L('הגעת רחוק יותר מהכלב של האולימפוס. הוא חיפש ריח. את חיפשת אדם.', "You came farther than Olympus's hound. It hunted a scent. You hunted a man.")],
        ['V', L('דאוקליון.', 'Deucalion.')],
        ['deucalion', L('מאתיים שנה אף אחד לא אמר את זה בקול. זה נשמע קטן יותר ממה שזכרתי.', 'For two hundred years no one has said it aloud. It sounds smaller than I remembered.')],
      ]);
      const c = await S.choose('V', L('הוא עומד בינה לבין השער.', 'He stands between her and the gate.'), [L('"לקחת אותו בליל החתונה שלנו."', '"You took him on our wedding night."'), L('"ממה אתה כל כך מפחד?"', '"What are you so afraid of?"')]);
      C.flag('deucalion_tone', c + 1);
      if (c === 0) await S.talk([
        ['deucalion', L('לקחתי אותו לפני שהם הספיקו. האולימפוס שלח מכונה לאסוף כל זכר ממנו. אני שלחתי רוכבים.', 'I took him before they could. Olympus sent an engine to gather every trace of him. I sent riders.')],
        ['deucalion', L('לילה אחד מאוחר יותר, והיית מוצאת בבית רק אפר.', 'One night later, and you would have found only ash in that house.')],
      ]);
      else await S.talk([
        ['deucalion', L('מהיום שבו ימצאו אותו. אבא שלנו כבול לסלע מאתיים שנה, והם עדיין מחפשים יורש חי שישלם.', 'Of the day they find him. Our father has been chained to a rock for two hundred years, and still they hunt a living heir to pay.')],
        ['deucalion', L('ראיתי עולם שלם טובע. אני לא אראה את אחי טובע אחריו.', 'I watched a whole world drown. I will not watch my brother drown after it.')],
      ]);
      const more = [
        ['deucalion', L('זייפתי את החותם של האדס ואת היד של האולימפוס. הבערתי את האור של מתים נשכחים כדי להסתיר את המקום הזה.', "I forged Hades' seal and the hand of Olympus. I burned the light of forgotten dead to hide this place.")],
      ];
      if (C.flag('forged_transfer_found')) more.push(['V', L('בנמל כתבו שהנוסע ביקש את המסע בעצמו. הסימן שלידו היה מזויף.', 'At the port they wrote that the passenger asked for the journey himself. The mark beside it was forged.')],
        ['deucalion', L('הסימן היה שלי. הבקשה לא הייתה שלו.', 'The mark was mine. The asking was not his.')]);
      more.push(
        ['deucalion', L('הכול כדי שיישאר חי. כאן שום אל לא ימצא אותו.', 'All of it so that he would stay alive. Here no god will find him.')],
        ['rain', L('כאן גם אני לא מוצא את עצמי, דאוקליון! זה לא מקלט. זה בור!', "Here I can't find myself either, Deucalion! This is no shelter. It is a pit!")],
        ['V', L('אי אפשר להציל מישהו כשלוקחים ממנו את החיים שלו.', 'You cannot save someone by taking away his life.')],
        ['deucalion', L('אז תעברי דרכי. המים האלה כבר הטביעו עולם אחד.', 'Then come through me. This water has drowned one world already.')],
      );
      await S.talk(more);
    });
  });

  let b = null;
  if (!done('c13_boss')) {
    C.checkpoint('hall'); resetArena(); st.gate('arena', false);
    if (!g.npcs.deucalion) C.npc('deucalion', merged(makeNamelessKing()), PT.boss, 0);
    S.objective(L('עמדי מול דאוקליון', 'Face Deucalion'));
    g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -8 && !p.dead);
    g.markTarget = null; S.objective(null);
    const uses = VALVES.map((v, i) => g.addInteract({ pos: v, r: 3, h: 1.6, kind: 'story', label: L('לסובב את השסתום', 'Turn the valve'),
      cond: () => st.here() && g.storyFight && !g.cutscene && !p.dead && HB.valve === i, onUse: () => { HB.used = i; } }));
    S.flash(.6, '#4ad0c8'); C.removeNpc('deucalion'); await S.wait(.3);
    b = await C.boss({
      type: 'c13_deucalion', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 9 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
      hint: L('כשהוא קורא ל<b>שער הלחץ</b>, רוצי אל השסתום המואר וסובבי אותו: המים יורדים והוא מאבד שיווי משקל.', 'When he calls the <b>pressure gate</b>, run to the lit valve and turn it: the water drops and he loses his footing.'),
      intro: async (bb) => {
        g.speakers.deucalion = bb.rig;
        C.shot({ x: bb.pos.x, z: bb.pos.z, y: 1.6 }, 4, 2.6, 8, 1.3); S.sfx('rumble'); await S.wait(1.8);
        await S.say('rain', L('הוא זורק את המים בשלושה קווים, Val! תעמדי ברווח שביניהם!', 'He throws the water in three lines, Val! Stand in the gap between them!'));
        S.toast(L('<b>חניתות המבול:</b> עמדי ברווח שבין הקווים. <b>תאים עולים:</b> התאים הבהירים מוצפים בזה אחר זה.', '<b>Flood spears:</b> stand in the gap between the lines. <b>Rising cells:</b> the pale cells flood one after another.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>Roye:</b> "יש לו כפיל של מים! הוא זורק שוב, אל תוך הרווחים. והשסתום המואר מוריד את המים!"', '<b>Roye:</b> "He has a double made of water! It throws again, into the gaps. And the lit valve drops the water!"')
        : L('<b>Roye:</b> "הוא נחלש, Val. הוא לא רוצה להרוג אותך. הוא לא יודע איך להפסיק."', '<b>Roye:</b> "He is weakening, Val. He does not want to kill you. He does not know how to stop."'), 7000),
    });
    for (const u of uses) g.removeInteract(u);
    resetArena(); g.speakers.deucalion = b.rig;
    C.story.done.add('c13_boss'); g.autosave();
  }

  // ---- the mercy window, the gate, the two of them
  await C.beat('c13_free', async () => {
    let kn = b ? { pos: b.pos, rig: b.rig } : null;
    if (!kn) { C.removeNpc('deucalion'); const n = C.npc('deucalion', merged(makeNamelessKing()), PT.boss, 0); if (n.rig.tablet) n.rig.tablet.visible = false; const t0 = n.rig.tick; n.rig.tick = (r, dt, s2) => { t0?.(r, dt, s2); kneel(r); }; kn = n; }
    const at = { x: kn.pos.x, z: kn.pos.z };
    await C.scene(async () => {
      C.shot({ ...at, y: 1.1 }, 3.6, 2.4, 6, 1.3); S.music('fate');
      await S.talk([
        ['none', L('המים נסוגים. דאוקליון כורע על האבן, ולוח האבן נשמט מידיו ונשבר לשניים.', 'The water draws back. Deucalion kneels on the stone, and the tablet slips from his hands and breaks in two.')],
        ['deucalion', L('תסיימי. מי שהטביע את שמו לא אמור לקום.', 'Finish it. A man who drowned his own name is not meant to get up.')],
      ]);
    });
    await C.use(at, L('להושיט לו יד', 'Offer him your hand'), L('דאוקליון כורע לפנייך', 'Deucalion kneels before you'), 3.2);
    await C.scene(async () => {
      C.shot({ ...at, y: 1.2 }, 3.2, 2.2, 5.4, 1.3); S.face(p, at);
      await S.talk([
        ['none', L('Val מורידה את הנשק, ומושיטה לו יד.', 'Val lowers her weapon, and holds out a hand.')],
        ['V', L('האדס אמר לי שהוא מושל בסופים ואינו מייצר אותם. גם אני לא.', 'Hades told me he governs endings and does not manufacture them. Neither do I.')],
        ['deucalion', L('חשבתי שאם אשאיר אותו בחיים, אוכל לתקן את זה.', 'I thought if I kept him alive, I could make it right.')],
        ['none', L('הוא אוחז בידה וקם. מאחוריהם, רחוק, סורגי ברזל יורדים אל תוך האבן בפעם האחרונה.', 'He takes her hand and rises. Behind them, far off, iron bars go down into the stone for the last time.')],
      ]);
      if (b) { b.rig.tick = null; } else kn.rig.tick = null;
      st.gate('cell', false); S.sfx('door_bars'); await g.fade(1, .6);
      if (roye) { const q = off(p.pos, angOf(p.pos, PT.bossIn), 5); roye.pos.x = q.x; roye.pos.z = q.z; }
      await g.fade(0, .6);
      C.shot({ x: p.pos.x, z: p.pos.z, y: 1.3 }, 3.4, 2.4, 5.6, 1.3);
      if (roye) await S.walk(roye, off(p.pos, angOf(p.pos, PT.bossIn), 1.1), 5.5);
      if (roye) { S.face(roye, p.pos); S.face(p, roye.pos); }
      const lines = [
        ['none', L('הוא מגיע אליה בריצה ונעצר צעד אחד לפניה, כאילו הסורגים עוד שם. היא סוגרת את הצעד.', 'He comes to her at a run and stops one step short, as if the bars were still there. She closes the step.')],
        ['V', L('אמרתי לך לא לזוז.', 'I told you not to go anywhere.')],
        ['rain', L('אף פעם לא הייתי טוב בלהקשיב.', 'I was never good at listening.')],
        ['rain', L('מאתיים שנה שמרת עליי מכל דבר, דאוקליון. חוץ ממך.', 'For two hundred years you kept me safe from everything, Deucalion. Except you.')],
        ['deucalion', L('אני יודע. ידעתי כל יום, ונעלתי את השער בכל זאת.', 'I know. I knew every day, and locked the gate anyway.')],
      ];
      if (C.flag('flood_ledger')) lines.push(['V', L('ראיתי את ספר המבול. השם הראשון בו הוא פירה.', 'I saw the flood ledger. The first name in it is Pyrrha.')],
        ['deucalion', L('היא הייתה הראשונה שמשיתי מהמים. את השם שלה לא הטבעתי. רק את שלי.', 'She was the first I drew from the water. Her name I did not drown. Only mine.')]);
      lines.push(
        ['V', L('על הקיר שלך חרוט קברניט שעזב. פילון.', 'A captain who left is cut into your wall. Philon.')],
        ['deucalion', L('פילון עזב בלילה שבו הבין את מי אנחנו הולכים לקחת. הוא היה הטוב שבהם.', 'Philon left the night he understood whom we were going to take. He was the best of them.')],
        ['deucalion', L('אבא כבול על ההר שבקצה המזרח, מעל קו העננים. אני לא אבוא איתכם. לא הרווחתי את זה.', 'Father is chained on the mountain at the eastern edge, above the cloud line. I will not come with you. I have not earned it.')],
        ['deucalion', L('אבל אני יודע מי שומר על החוק שכבל אותו. אשלח לכם מילה כשאדע איפה הוא כתוב.', 'But I know who keeps the law that bound him. I will send you word when I know where it is written.')],
        ['rain', L('"אבא". הוא עוד לא סיפר לך. בואי. יש שם למעלה מדף יבש, ואור.', '"Father." He has not told you yet. Come. There is a dry ledge up there, and light.')],
      );
      await S.talk(lines);
    });
    C.flag('roye_rescued', 1); C.flag('deucalion_spared', 1);
    st.gate('out', false);
  });

  // ---- the dry ledge: the thing he never told
  const walkRoye = () => { const rig = roye?.rig || merged(makeRain()); C.removeNpc('rain'); return C.follower('rain', rig); }; // (the same Roye who sat in the cell)
  await C.beat('c13_truth', async () => {
    C.checkpoint('bossIn'); st.gate('out', false); st.gate('arena', false);
    const r = walkRoye();
    await C.reach(PT.sit, 3, L('עלו אל המדף היבש', 'Go up to the dry ledge'));
    r.hold = true; { const q = off(PT.fire, .9, 1.7); r.pos.x = q.x; r.pos.z = q.z; r.pos.y = st.realm.ground(q.x, q.z); } S.face(r, p.pos);
    await C.scene(async () => {
      C.shot({ x: -.6, z: -49.6, y: 1.2 }, 4, 2.6, 6.4, 1.2); S.face(p, r.pos); S.music('hope');
      await S.talk([
        ['none', L('מדורה קטנה, אבן יבשה, ועמוד אחד של אור יום שיורד מלמעלה. Roye מביט בלהבה זמן רב לפני שהוא מדבר.', 'A small fire, dry stone, and one column of daylight coming down from above. Roye looks into the flame a long time before he speaks.')],
        ['rain', L('הדבר הגדול. הבטחתי.', 'The large thing. I promised.')],
        ['rain', L('אבא שלי הוא פרומתאוס. את יודעת מה מספרים עליו: שגנב את האש מהאלים ונתן אותה לבני האדם.', 'My father is Prometheus. You know what they tell of him: that he stole fire from the gods and gave it to people.')],
        ['rain', L('הוא לא גנב אותה. אני גנבתי.', 'He did not steal it. I did.')],
        ['rain', L('הייתי ילד. ראיתי כפר שלם קופא בחורף אחד. היה לי קנה חלול, ונפחייה שאף אחד לא שמר עליה.', 'I was a boy. I watched a whole village freeze in one winter. I had a hollow reed, and a forge no one was guarding.')],
        ['rain', L('כשזאוס בא לשאול מי, אבא צעד קדימה לפני שהספקתי לפתוח את הפה.', 'When Zeus came asking who, my father stepped forward before I could open my mouth.')],
        ['rain', L('ילד, זאוס היה הורג. טיטאן אפשר רק לכבול.', 'A boy, Zeus would have killed. A titan can only be chained.')],
        ['V', L('מאתיים שנה.', 'Two hundred years.')],
        ['rain', L('מאתיים שנה אני דייג בכפרים שונים, בשמות שונים. לא מזדקן, לא מספר.', 'Two hundred years I have been a fisherman in different villages, under different names. Not ageing, not telling.')],
        ['rain', L('עד שפגשתי אותך, ורציתי לספר הכול, ופחדתי שתסתכלי עליי כמו שאת מסתכלת עכשיו.', 'Until I met you, and wanted to tell all of it, and was afraid you would look at me the way you are looking now.')],
        ['none', L('Val אוחזת בסרט הכחול שעל פרק ידה. יש דברים שגם היא עוד לא אמרה. היא אינה אומרת אותם עכשיו.', 'Val holds the blue ribbon at her wrist. There are things she has not said either. She does not say them now.')],
        ['V', L('הוא עדיין שם? על הסלע?', 'Is he still there? On the rock?')],
        ['rain', L('כל יום. בגללי.', 'Every day. Because of me.')],
        ['V', L('אז הולכים להוריד אותו משם. שנינו.', 'Then we go and take him down. Both of us.')],
        ['none', L('היא מתירה את הסרט מפרק ידה וכורכת אותו סביב שתי הידיים שלהם, כמו ביום החתונה.', 'She unties the ribbon from her wrist and winds it round both their hands, as on the wedding day.')],
        ['rain', L('לא לתת להם לכתוב את הסוף שלנו. זה מה שביקשתי ממך אז.', 'Not to let them write our ending. That is what I asked of you then.')],
        ['V', L('ואני עוד לא סיימתי לסרב להם.', "And I'm not done refusing them.")],
      ]);
    });
    r.hold = false;
    C.flag('roye_fire_truth', 1); C.flag('rescue_prometheus_goal', 1);
  });

  await C.beat('c13_end', async () => {
    if (!g.npcs.rain || !('gap' in g.npcs.rain)) walkRoye();
    await C.use(PT.stair, L('לעלות אל האור, יחד', 'Climb to the light, together'), L('עלו במדרגות אל אור היום', 'Climb the stair to daylight'), 3);
    await C.scene(async () => {
      C.shot({ x: 2.4, z: -52, y: 2 }, 5, 3.4, 7, 1.3);
      await S.say('rain', L('שכחתי איך שמיים נראים. תזכירי לי לאט.', 'I have forgotten what sky looks like. Remind me slowly.'));
      await g.fade(1, 1.4);
      await S.say('none', L('מעליהם המישור המוצף מתייבש לאט. לראשונה מזה מאתיים שנה, שני אנשים עולים ממנו יחד.', 'Above them the drowned plain is slowly drying. For the first time in two hundred years, two people climb out of it together.'));
    });
  });
}

export default { n: 13, title: L('האח שמאחורי המבול', 'The Brother Behind the Flood'), setup, stage, run };
