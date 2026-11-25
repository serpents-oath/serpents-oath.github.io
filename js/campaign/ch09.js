// Chapter 9: A Fare for the Living (Roy 25.11, campaign package CH09). Asterion's token opens the old stair under the
// labyrinth: it ends at the long water of the Styx, upstream of the landing Val knows. Charon ("You again") may not carry
// the living here for a coin: the law wants a memory, and she pays with her wedding song. Pontoons, the census bell (one
// LIVING passenger went upstream under a sealed order), then the river weighs her on Charon's raft.
// Stage: the shore, three pontoons and a side dock, the bell islet, the raft (arena), the landing before the gates.
// Boss: CHARON (yields): Oar Arc, Debt Wave (three lanes in a bell count), Styx Current (a pull across the raft: stand by a
// mooring post), Soul Cargo (two posts flash in order: lash one, he must steady the raft and is open).
// Beats: c9_shore c9_pontoons c9_bell c9_boss c9_end. Optional: c9_q1 (The Nameless Fare), c9_q2 (Two Notes).
// Flags set: cf_styx_crossed, cf_wedding_song_paid, cf_eryx (q1), cf_two_notes (q2), cf_stick (the branch for Cerberus).
// Flags read (optional): cf_underworld_pass, cf_asterion_spared (chapter 8).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone } from '../models.js';
import { addOutline } from '../render.js';
import { batchRig } from '../rigbatch.js';
import { makeCharon } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

Object.assign(NAMES, {
  c9_charon: { n: { he: 'כארון', en: 'Charon' }, c: '#9fd08a' },
  c9_shade: { n: { he: 'צל בלי שם', en: 'A nameless shade' }, c: '#a6ece6' },
  eryx: { n: { he: 'אריקס', en: 'Eryx' }, c: '#a6ece6' },
});

// a shade of the long water: a few pale parts, opaque (so the rig is drawn merged), no legs
export function makeRiverShade(tint = '#9adad6') {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const D = '#5f9aa0', E = '#0e2e36';
  tcyl(body, .2, .34, 1.05, tint, 0, .62, 0, 7); tcyl(body, .1, .2, .3, D, 0, .12, 0, 6);
  ball(body, .2, tint, 0, 1.36, 0, 1); ball(body, .25, D, 0, 1.42, -.07, 1).scale.set(1, .95, .9); // the head in its hood
  for (const s of [-1, 1]) { box(body, .05, .07, .03, E, s * .07, 1.38, .18, { basic: true, noShadow: true }); tcyl(body, .05, .07, .6, tint, s * .27, .86, .04, 5).rotation.z = s * .22; }
  box(body, .07, .05, .03, E, 0, 1.27, .18, { basic: true, noShadow: true });
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  const r = { root, body, static: true }; batchRig(r);
  return r;
}

// ---------------------------------------------------------------- the raft: its four mooring posts, the current, the debt lanes
const AR = { c: { x: 0, z: -30 }, r: 12, posts: [], lit: -1, pull: 0, pullDir: 1, boss: null, g: null };
const POST_AT = [[-5.5, -24.5], [5.5, -24.5], [-5.5, -35.5], [5.5, -35.5]];
const DW = { T: [null, null, null], x: [0, 0, 0], done: [true, true, true], cur: 0 };
const FOAM = { colors: ['#bfeaf0', '#6fc0d0', '#ffffff'], speed: 2.2, life: .7, gravity: 1 }, BURST = { colors: ['#ffffff', '#8fd8e8', '#2a5a78'], speed: 6, life: .6, gravity: 8 };
const HV = { heavy: true }, tmp = new THREE.Vector3();
const inDebt = (v) => Math.abs(v.pos.x - DW.cur) < 4 + (v.radius || .4) * .5 && Math.hypot(v.pos.x - AR.c.x, v.pos.z - AR.c.z) < AR.r + 1;
const holds = (i) => (AR.lit < 0 ? true : i === AR.lit); // which posts hold against the current (phase 3: only the lit one)
function byPost(x, z) { for (let i = 0; i < AR.posts.length; i++) if (holds(i) && Math.hypot(x - AR.posts[i].x, z - AR.posts[i].z) < 2.7) return true; return false; }
function showHolds(on) { for (let i = 0; i < AR.posts.length; i++) AR.posts[i].mark.visible = on && holds(i); }
function resetRaft() { AR.pull = 0; AR.lit = -1; showHolds(false); for (const P of AR.posts) { P.live = false; P.Z = null; } }
// Val lashes the cargo at a flashing post: that blast never comes, and Charon has to steady the raft himself
function secure(i) {
  const P = AR.posts[i], b = AR.boss; if (!P.live || !b || b.dead || b.yielded) return;
  const k = b.zones.indexOf(P.Z); if (k >= 0 && !P.Z.hit) { P.Z.T.kill(); b.zones.splice(k, 1); }
  P.live = false; P.Z = null; AR.g.fx.spawn(tmp.set(P.x, 1.2, P.z), 12, FOAM); b.stun(3.6);
  AR.g.S?.toast?.(L('המטען קשור. כארון מייצב את הרפסודה: <b>עכשיו!</b>', 'The cargo is lashed. Charon steadies the raft: <b>now!</b>'), 4000);
}

function setup(g) {
  AR.g = g;
  registerCBoss('c9_charon', {
    name: L('כארון', 'Charon'), title: L('המעבורן של הסטיקס', 'Ferryman of the Styx'),
    make: makeCharon, hp: 900, dmg: 21, speed: 3.3, radius: .7, height: 2.2, scale: 1.45, keep: 3.3, color: '#38363f', splash: ['#ffffff', '#8fd8e8', '#38363f'],
    leash: { x: AR.c.x, z: AR.c.z, r: 9.5 }, yield: true, gap: 1, firstWait: 2.2,
    onSpawn: (b) => { AR.boss = b; },
    phases: [
      { hp: 1, attacks: ['oar', 'debt'] },
      { hp: .7, attacks: ['oar', 'debt', 'current', 'cargo'] },
      { hp: .35, attacks: ['oar', 'debt', 'current', 'cargo'], speed: 1.2, onEnter: (b) => { AR.lit = Math.floor(b.rnd() * 4); } },
    ],
    attacks: {
      // Oar Arc: the oar goes up, a wide arc in front of him; get behind him or out of reach
      oar: { wind: 1.3, rec: 1.7, max: 7.5, weight: 2, shapes: [{ t: 'sector', r: 6.2, half: 1.25, track: .5 }], mul: 1, sfxWind: 'whistle', sfxHit: 'heavy_swing' },
      // Debt Wave: three lanes cover the raft and fall one after another on a bell count; step into a lane that has already fallen
      debt: { wind: 3.5, rec: 2.2, cd: 9, noHit: true, shake: 0, sfxWind: 'bell', sfxHit: 'wave_crash', shapes: () => [],
        begin(b) {
          const g = b.g, dir = b.rnd() < .5 ? 1 : -1;
          for (let i = 0; i < 3; i++) { DW.x[i] = AR.c.x + (i - 1) * 8 * dir; DW.done[i] = false; const T = DW.T[i] = teleLane(g, DW.x[i], AR.c.z + 12.5, Math.PI, 25, 7.8); T.move(DW.x[i], AR.c.z + 12.5, Math.PI); b.teles.push(T); }
        },
        step(b, A) {
          for (let i = 0; i < 3; i++) {
            if (DW.done[i]) continue;
            const ti = A.wind * (.42 + i * .28); DW.T[i].set(Math.min(1, A.t / ti));
            if (A.t >= ti) {
              DW.done[i] = true; DW.cur = DW.x[i]; DW.T[i].set(0); DW.T[i].grp.visible = false;
              b.hurtAll(inDebt, .95 * (b.g.flags.c_easy ? .65 : 1), HV); b.g.shake?.(.3);
              for (let k = -1; k <= 1; k++) b.g.fx.spawn(tmp.set(DW.x[i], .5, AR.c.z + k * 6), 10, BURST);
              if (i < 2) b.g.S?.sfx?.('bell');
            }
          }
        } },
      // Styx Current: the river pulls across the raft toward a rim that a wave then sweeps; by a mooring post it cannot move her
      current: { wind: 3.4, rec: 1.8, cd: 15, min: 0, max: 40, mul: 1.1, sfxWind: 'wave_rise', sfxHit: 'wave_crash',
        shapes: (b) => { AR.pullDir = b.rnd() < .5 ? 1 : -1; return [{ t: 'circle', r: 6.6, at: { x: AR.c.x + AR.pullDir * 8.5, z: AR.c.z } }]; },
        begin(b) { AR.pull = b.phase > 1 ? 4.3 : 3.4; showHolds(true); b.say(L('הזרם!', 'The current!'), 'miss'); },
        step(b, A, dt, k) {
          if (k >= 1) { if (AR.pull) { AR.pull = 0; showHolds(false); } return; }
          const p = b.g.player; if (p.dead || byPost(p.pos.x, p.pos.z)) return;
          p.moveBy(AR.pullDir * AR.pull * dt, 0);
          if ((AR.foamT = (AR.foamT || 0) - dt) <= 0) { AR.foamT = .22; b.g.fx.spawn(tmp.set(p.pos.x - AR.pullDir * 1.5, .25, p.pos.z + (b.rnd() - .5) * 3), 3, FOAM); }
        },
        end() { AR.pull = 0; showHolds(false); } },
      // Soul Cargo: two posts flash in order and burst; lash one (the story button) and he is open while he steadies the raft
      cargo: { wind: .7, rec: 1, cd: 17, noHit: true, shake: 0, sfxWind: 'fate_bind', shapes: () => [],
        strike(b) {
          const a = Math.floor(b.rnd() * 4), c = (a + 1 + Math.floor(b.rnd() * 3)) % 4, order = [a, c];
          for (let n = 0; n < 2; n++) {
            const i = order[n], P = AR.posts[i];
            b.zone({ x: P.x, z: P.z, r: 4.2, delay: 2.4 + n * 1.5, mul: .9, color: '#8fd8e8', sfx: 'wave_crash', onHit: (bb) => { P.live = false; P.Z = null; if (n === 1 && !(bb.stunT > 0) && !bb.yielded) bb.stun(2.6); } });
            P.Z = b.zones[b.zones.length - 1]; P.live = true;
          }
          b.say(L('המטען משתחרר!', 'The cargo breaks loose!'), 'miss');
        } },
    },
    onYield: () => resetRaft(),
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 47, face: Math.PI }, charon: { x: 2.6, z: 40.5 }, shade: { x: -4.6, z: 42 },
  p1: { x: 0, z: 31 }, p2: { x: 0, z: 22 }, moor: { x: 1.8, z: 22.6 }, sideDock: { x: -12.5, z: 24 }, token: { x: -14, z: 24.6 },
  islet: { x: 0, z: 9 }, bell: { x: -2.2, z: 6.5 }, reeds: { x: 6, z: 10.5 }, charon2: { x: 2.4, z: 2.2 },
  bossIn: { x: 0, z: -20.5 }, boss: { x: 0, z: -33 }, far: { x: 0, z: -40 }, gates: { x: 0, z: -56 }, charon3: { x: 2.4, z: -53.5 }, stick: { x: -3, z: -57.5 },
};
function stage() {
  return {
    name: L('הסטיקס: המים הארוכים', 'The Styx: the Long Water'), points: PT, music: 'dread', surface: 'wood', seed: 9, edge: 'drop', dropH: 5, margin: 18,
    shapes: [{ c: [0, 45], r: 8 }, { a: [0, 39], b: [0, 31], w: 1.7 }, { c: [0, 31], r: 3.4 }, { a: [0, 31], b: [0, 22], w: 1.7 }, { c: [0, 22], r: 3.8 }, { a: [0, 22], b: [-12.5, 24], w: 1.5 }, { c: [-12.5, 24], r: 3.6 },
      { a: [0, 22], b: [0, 14], w: 1.7 }, { c: [0, 8], r: 9 }, { a: [0, 0], b: [0, -19], w: 2.3 }, { c: [AR.c.x, AR.c.z], r: AR.r }, { a: [0, -41], b: [0, -51], w: 2.3 }, { c: [0, -56], r: 5.5 }],
    gates: { arena: { a: [-2.6, -17], b: [2.6, -17], color: '#2a3a4a' } },
    water: { y: -.6, color: '#0a1826', opacity: .92 },
    sky: { sun: '#cfe8f0', sunI: .95, sky: '#8aa8bc', ground: '#2c3644', hemiI: 2.1, fog: '#142430', night: .5, lamps: true, fogNear: 24, fogFar: 92 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .5 ? '#101c2a' : '#142232';
      if (z > 37 || (z < 17 && z > -1) || z < -50.5) return h < .35 ? '#5c6a7a' : h < .7 ? '#667486' : '#525f70'; // shore, islet, the far landing: wet slate
      const r = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (r < AR.r + .4) return r > AR.r - 1 ? '#4a3828' : (Math.floor((x + 40) / 1.3) & 1) ? '#9a7c58' : '#84684a'; // the raft: long planks, a dark rim
      return (Math.floor((z + 80) / .9) & 1) ? '#94765a' : '#7c6248'; // pontoons and docks: cross planks
    },
    build(K) {
      const { P } = K, LAN = '#ffd890', CY = '#7fe0f0';
      // the shore: Charon's stack of crates, a dead tree, standing stones, the first lanterns
      K.brazier(-5.5, 46.5, LAN); K.brazier(4.5, 38.6, CY); K.crate(5, 44.5, .45); K.crate(5.7, 43.6, .35, '#4a3a2a'); K.crate(5.2, 43.9, .3);
      K.rock(-6.2, 41, .9, '#2e3a4a'); K.rock(6.5, 48, 1.2, '#2a3644'); K.rock(-3, 51, 1, '#2e3a4a'); K.prop(P.makeStele(3), -2.6, 49.6, .3);
      K.tcyl(K.stat, .1, .2, 3.2, '#2a2a30', -6.5, 1.6, 44.5, 5); K.tcyl(K.stat, .04, .09, 1.5, '#2a2a30', -6, 2.9, 44.5, 4).rotation.z = -.9; K.tcyl(K.stat, .04, .08, 1.2, '#2a2a30', -7, 2.6, 44.3, 4).rotation.z = .8; K.circ(-6.5, 44.5, .3);
      // pontoons: a lantern post on each, the mooring post of the lesson, rope rails
      const post = (x, z, h = 1.5, lit) => { K.tcyl(K.stat, .1, .13, h, '#3a2c20', x, h / 2, z, 6); K.circ(x, z, .22); if (lit) { K.box(K.stat, .22, .26, .22, lit, x, h + .13, z, { basic: true, noShadow: true }); K.lamp(x, h + .4, z, lit, 11, 1.8); } };
      post(2.6, 31.8, 1.7, LAN); post(-2.8, 30, 1.1); post(PT.moor.x + 1.1, PT.moor.z + .6, 1.9, CY); post(-2.6, 20.4, 1.1); post(-12.5, 27, 1.7, CY); post(-15.2, 22.6, 1.1);
      K.crate(-14.6, 26, .4, '#4a3a2a'); K.crate(-10.6, 26.3, .3);
      for (const z of [36.5, 34.5, 27.5, 25.5, 18, 16]) for (const s of [-1, 1]) K.tcyl(K.stat, .06, .07, .7, '#3a2c20', s * 1.6, .35, z, 5);
      // the islet of the census bell: its frame (the bell hangs under it, hauled up in the story), reeds, old stones
      K.prop(P.makeStandingStones(4), 5.5, 4, .6, .8); K.rock(-6.5, 11, 1, '#2e3a4a'); K.rock(7, 12.5, .7, '#2a3644'); K.brazier(-5.2, 3.6, LAN); K.brazier(4.6, 13.8, CY);
      for (const s of [-1, 1]) K.tcyl(K.stat, .13, .16, 3.4, '#3a2c20', PT.bell.x + s * 1.3, 1.7, PT.bell.z - 1.2, 6); K.box(K.stat, 3.1, .2, .24, '#3a2c20', PT.bell.x, 3.4, PT.bell.z - 1.2); K.circ(PT.bell.x - 1.3, PT.bell.z - 1.2, .3); K.circ(PT.bell.x + 1.3, PT.bell.z - 1.2, .3);
      const bell = K.dyn(PT.bell.x, -1.6, PT.bell.z - 1.2); tcyl(bell, .28, .62, 1, '#6aa89a', 0, 2.1, 0, 9); tcyl(bell, .62, .68, .12, '#8ac8b4', 0, 1.58, 0, 9); tcyl(bell, .03, .03, 1.1, '#2a2a30', 0, 3.1, 0, 4); ball(bell, .1, '#c8a050', 0, 1.5, 0, 0);
      P.bake(bell); AR.bell = bell;
      for (const [x, z] of [[PT.reeds.x + 1.2, PT.reeds.z + .8], [PT.reeds.x + 1.8, PT.reeds.z - .3], [PT.reeds.x + .9, PT.reeds.z - 1.1], [-7.4, 6], [-7, 7.2]]) for (let i = 0; i < 3; i++) K.tcyl(K.stat, .015, .03, 1.2 + K.R() * .7, '#6a8a6a', x + K.R() * .5, .7, z + K.R() * .5, 3).rotation.z = (K.R() - .5) * .3;
      // the raft: four mooring posts with their lanterns (a ring lights round the ones that hold), coin crates, the stern lantern
      AR.posts = POST_AT.map(([x, z], i) => {
        K.tcyl(K.stat, .2, .26, 1.5, '#3a2c20', x, .75, z, 7); K.tcyl(K.stat, .27, .27, .12, '#8a7a5a', x, 1.1, z, 7); K.box(K.stat, .26, .3, .26, i % 2 ? CY : LAN, x, 1.68, z, { basic: true, noShadow: true }); K.circ(x, z, .34);
        K.lamp(x, 2.1, z, i % 2 ? CY : LAN, 12, 1.9);
        const mark = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.7, 28), new THREE.MeshBasicMaterial({ color: '#7fe0f0', transparent: true, opacity: .7, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.set(x, .1, z); mark.visible = false; K.root.add(mark);
        return { x, z, mark, live: false, Z: null };
      });
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + .22; if (Math.abs(Math.sin(a)) < .28) continue; K.tcyl(K.stat, .08, .1, .9, '#3a2c20', AR.c.x + Math.sin(a) * (AR.r - .3), .45, AR.c.z + Math.cos(a) * (AR.r - .3), 5); }
      K.crate(-9.6, -27.5, .45, '#4a3a2a'); K.crate(9.4, -33, .45, '#4a3a2a'); K.crate(9.9, -31.9, .3);
      // the far landing: the road to the gates between two tall stones, a green glow beyond
      K.brazier(-4.2, -54, '#6dff9e'); K.brazier(4.2, -58, '#6dff9e'); K.column(-3.4, -60.2, 5, '#2e2a36'); K.column(3.4, -60.2, 5, '#2e2a36'); K.box(K.stat, 8.4, .6, 1.1, '#2e2a36', 0, 5.7, -60.2);
      K.rock(-5.6, -58.5, 1.1, '#2a2630'); K.rock(5.8, -54.5, .9, '#2a2630');
      const stick = K.dyn(PT.stick.x, .16, PT.stick.z); const sb = tcyl(stick, .07, .1, 2.6, '#2a2420', 0, 0, 0, 5); sb.rotation.z = Math.PI / 2; tcyl(stick, .04, .06, .7, '#2a2420', .7, .12, .2, 4).rotation.set(1.2, 0, .9); stick.rotation.y = .5; P.bake(stick); AR.stick = stick;
      K.tick((dt, tt) => { for (let i = 0; i < AR.posts.length; i++) { const m = AR.posts[i].mark; if (m.visible) m.scale.setScalar(1 + Math.sin(tt * 8 + i) * .06); } });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const SH = (pt) => { const k = C.flag('eryx') ? 'eryx' : 'c9_shade'; const n = C.npc('c9_shade', makeRiverShade(), pt, angOf(pt, PT.start)); g.speakers.eryx = n.rig; return k; };
  let shadeKey = SH(PT.shade);
  const bellUp = () => { if (AR.bell) AR.bell.position.y = 0; };
  if (done('c9_bell')) bellUp();
  if (C.flag('stick') && AR.stick) AR.stick.visible = false;
  const charonAt = (pt, to) => C.npc('c9_charon', makeCharon(), pt, angOf(pt, to));
  if (!done('c9_shore')) charonAt(PT.charon, PT.start); else if (!done('c9_bell')) { /* he is out on the water */ } else if (!done('c9_boss')) charonAt(PT.charon2, PT.islet);

  // ---- the shore: "You again", and a fare no purse holds
  await C.beat('c9_shore', async () => {
    await C.scene(async () => {
      C.shot({ x: 1, z: 42 }, 8, 6, 11, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', C.flag('underworld_pass') ? L('האסימון של אסטריון פותח את המדרגות הישנות שמתחת למבוך. הן נגמרות במים שחורים.', "Asterion's token opens the old stair beneath the labyrinth. It ends at black water.")
          : L('המדרגות הישנות שמתחת למבוך יורדות שעה ארוכה. הן נגמרות במים שחורים.', 'The old stair beneath the labyrinth goes down for a long hour. It ends at black water.')],
        ['none', L('זה לא המזח ש-Val מכירה. כאן הסטיקס רחב, ואין לו גדה שנייה שאפשר לראות.', 'This is not the landing Val knows. Here the Styx is wide, and has no far bank to be seen.')],
      ]);
      C.shot(PT.charon, 3.2, 2.4, 4.6); S.face(p, PT.charon);
      await S.talk([
        ['c9_charon', L('שוב את. החיים תמיד חוזרים.', 'You again. The living always come back.')],
        ['V', L('כארון. העבירו כאן אדם חי, במעלה הנהר. אני צריכה להגיע אל השערים.', 'Charon. A living man was carried through here, upstream. I need to reach the gates.')],
        ['c9_charon', L('את המים הקצרים נתתי לך בחינם. אלה המים הארוכים. כאן החוק קובע את המחיר, לא אני.', 'The short water I gave you for nothing. This is the long water. Here the law sets the price, not I.')],
        ['none', L('Val מושיטה לו מטבע כסף. הוא אפילו לא מביט בו.', 'Val holds out a silver coin. He does not so much as look at it.')],
        ['c9_charon', L('מטבעות הם למתים. זהב הוא מה שהחיים חושבים שיש להם.', 'Coins are for the dead. Gold is what the living think they own.')],
        ['c9_charon', L('המים הארוכים לוקחים זיכרון. אחד, קטן. את בוחרת איזה.', 'The long water takes a memory. One, a small one. You choose which.')],
      ]);
      const k = await S.choose('c9_charon', L('מה תיתני?', 'What will you give?'), [L('את השיר ששרו בחתונה שלי', 'The song they sang at my wedding'), L('מה קורה לזיכרון שנלקח?', 'What becomes of a memory you take?')]);
      if (k === 1) await S.talk([
        ['c9_charon', L('הוא לא נעלם. אני שומר את מה שמשלמים לי. יש לי שלוש מאות שנה של שירי ערש.', 'It does not vanish. I keep what I am paid. I hold three hundred years of lullabies.')],
        ['V', L('אז השיר מהחתונה שלי. לא שמו. לא הפנים שלו.', 'Then the song from my wedding. Not his name. Not his face.')],
      ]);
      await S.talk([
        ['V', L('קח את השיר. תשאיר לי את הסיבה ששרתי אותו.', 'Take the song. Leave me the reason I sang it.')],
        ['none', L('הוא נוגע במצחה בשתי אצבעות קרות. מנגינה שזמזמה כל יום מאז החתונה נהיית שני צלילים, ואחריהם כלום.', 'He touches her brow with two cold fingers. A tune she has hummed every day since the wedding becomes two notes, and after them nothing.')],
      ]);
      S.sfx('thread');
      C.shot(PT.shade, 3, 2.2, 4.4);
      await S.talk([
        ['none', L('ליד המים עומד צל בלי שם ומזמזם שני צלילים. Val פותחת את הפה להמשיך אותם, ולא מצליחה.', 'By the water a nameless shade stands humming two notes. Val opens her mouth to finish them, and cannot.')],
        ['c9_charon', L('לכי על הגשרונים עד פעמון המפקד. הרפסודה שלי מחכה מעבר לו.', 'Walk the pontoons to the census bell. My raft waits beyond it.')],
      ]);
      await g.fade(1, .6); C.removeNpc('c9_charon'); await g.fade(0, .6);
    });
    C.flag('wedding_song_paid', 1);
  });

  // ---- optional: the shade's token, and the two notes
  C.side('c9_q1', { at: PT.shade, label: L('הצל בלי שם: דמי המעבר', 'The nameless shade: The Nameless Fare'), cond: () => done('c9_shore'), run: async () => {
    await C.scene(async () => { C.shot(PT.shade, 3, 2.2, 4.4); S.face(p, PT.shade); await S.talk([
      ['c9_shade', L('היה לי אסימון. בשביל המעבר. הוא נפל לי על המזח הישן, כשקראו בשם שחשבתי שהוא שלי.', 'I had a token. For the fare. I dropped it on the old dock, when they called a name I thought was mine.')],
      ['V', L('אני בדרך לשם בכל מקרה.', "I'm going that way anyway.")],
    ]); });
    await C.reach(PT.sideDock, 3, L('מצאי את האסימון על המזח הישן', 'Find the token on the old dock'));
    const l = C.lv(0);
    await C.fight([{ type: 'shade', at: PT.sideDock, dx: -1.5, dz: 1, level: l }, { type: 'lostsoul', at: PT.sideDock, dx: 1, dz: -1.2, level: l, delay: .7 }]);
    await C.use(PT.token, L('להרים את האסימון', 'Pick up the token'), L('מצאי את האסימון על המזח הישן', 'Find the token on the old dock'));
    S.sfx('pickup');
    await C.use(PT.shade, L('להחזיר את האסימון', 'Give the token back'), L('החזירי את האסימון לצל', 'Bring the token back to the shade'));
    await C.scene(async () => {
      C.shot(PT.shade, 3, 2.2, 4.4); S.face(p, PT.shade);
      await S.talk([['none', L('דיסקית חרס, ועליה שם חרוט בציפורן: אריקס.', 'A clay disc, with a name scratched into it by a fingernail: ERYX.')]]);
      C.flag('eryx', 1); shadeKey = 'eryx';
      await S.talk([
        ['eryx', L('אריקס. כן. שזרתי חבלים. הייתה לי בת שצחקה על הקשרים שלי.', 'Eryx. Yes. I twisted rope. I had a daughter who laughed at my knots.')],
        ['V', L('הרפסודה מחכה לך.', 'The raft is waiting for you.')],
        ['eryx', L('עוד לא. עכשיו כשיש לי שם, אני רוצה לעמוד איתו כאן קצת.', "Not yet. Now that I have a name, I'd like to stand here with it a while.")],
      ]);
    });
  } });
  C.side('c9_q2', { at: PT.reeds, label: L('שני צלילים', 'Two Notes'), cond: () => done('c9_pontoons'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.reeds, 3.4, 2.4, 4.8); S.face(p, { x: PT.reeds.x + 1.4, z: PT.reeds.z });
      S.sfx('pan_lo'); await S.wait(.9); S.sfx('pan_mid'); await S.wait(.9);
      await S.talk([
        ['none', L('הרוח עוברת בקני הסוף של האי ומוציאה מהם שני צלילים. אותם שניים.', 'The wind moves through the reeds of the islet and draws two notes out of them. The same two.')],
        ['V', L('הוא שר את זה לא נכון. תמיד. בצליל השלישי הוא היה מזייף, ואני הייתי צוחקת.', 'He sang it wrong. Always. He went flat on the third note, and I laughed.')],
        ['none', L('היא מחכה לצליל השלישי. הקנים שותקים. היא זוכרת את הצחוק, ולא את מה שהצחיק.', 'She waits for the third note. The reeds are silent. She remembers the laughing, and not what was funny.')],
      ]);
      S.sfx('pan_lo'); await S.wait(.8); S.sfx('pan_mid'); await S.wait(.6);
    });
    C.flag('two_notes', 1);
  } });

  // ---- the pontoons: shades adrift, and what a mooring post is for
  await C.beat('c9_pontoons', async () => {
    C.checkpoint('start');
    await C.reach(PT.p1, 2.6, L('לכי על הגשרונים אל פעמון המפקד', 'Walk the pontoons to the census bell'));
    const l = C.lv(0);
    await S.say('V', L('צללים על המים. הם לא שטים. הם נסחפים.', "Shades on the water. They aren't sailing. They're adrift."));
    await C.fight([{ type: 'shade', at: PT.p1, dx: 0, dz: -2.2, level: l }, { type: 'shade', at: PT.p1, dx: 1.5, dz: 1.5, level: l, delay: .8 }]);
    C.checkpoint('p1');
    await C.reach(PT.p2, 2.8, L('לכי על הגשרונים אל פעמון המפקד', 'Walk the pontoons to the census bell'));
    await C.fight([{ type: 'lostsoul', at: PT.p2, dx: -1.8, dz: -1, level: l }, { type: 'shade', at: PT.p2, dx: 1.6, dz: -1.6, level: l }, { type: 'shade', at: PT.p2, dx: 0, dz: 2, level: l, delay: 1 }]);
    S.toast(L('כשהנהר מושך, עמדי ליד <b>עמוד עגינה</b>: שם הזרם לא יכול להזיז אותך.', 'When the river pulls, stand by a <b>mooring post</b>: there the current cannot move you.'), 8000);
    C.checkpoint('p2');
    await C.reach(PT.islet, 5, L('המשיכי אל האי של הפעמון', 'Go on to the islet of the bell'));
  });

  // ---- the census bell
  await C.beat('c9_bell', async () => {
    C.checkpoint('islet');
    await C.use(PT.bell, L('למשוך את שרשרת הפעמון', "Haul on the bell's chain"), L('העלי את פעמון המפקד מהמים', 'Raise the census bell out of the water'));
    await C.scene(async () => {
      C.shot({ x: PT.bell.x, z: PT.bell.z - 1.2, y: 2 }, 3.6, 2.6, 5.6, 1.4); S.face(p, { x: PT.bell.x, z: PT.bell.z - 1.2 });
      S.sfx('splash'); const t0 = g.time; await S.until(() => { const k = Math.min(1, (g.time - t0) / 1.6); AR.bell.position.y = -1.6 + 1.6 * k; return k >= 1; });
      S.sfx('bell'); S.shake?.(.3);
      await S.talk([
        ['none', L('פעמון ארד ירוק עולה מהמים. כל נשמה שעברה במים הארוכים חקוקה בו: שורה לכל אחת.', 'A green bronze bell comes up out of the water. Every soul carried on the long water is cut into it: a line for each.')],
        ['none', L('שורה אחת עמוקה מהאחרות, ואין לידה סימן מוות: ״חי. הועבר במעלה הנהר. חתום בצו האולימפוס.״', 'One line is cut deeper than the rest, with no death-mark beside it: "LIVING. CARRIED UPSTREAM. SEALED BY ORDER OF OLYMPUS."')],
        ['V', L('חי. הוא עבר כאן חי.', 'Living. He came through here alive.')],
        ['V', L('החותם של האולימפוס. אבל היד שחרטה אותו היא לא היד שחרטה את כל השאר.', "Olympus's seal. But the hand that cut it is not the hand that cut all the others.")],
      ]);
      S.sfx('bell');
      await S.say('none', L('הפעמון מצלצל פעם שנייה, מעצמו. מהמים שסביב האי עולים אלה שהוא העיר.', 'The bell tolls a second time, by itself. Out of the water round the islet rise the ones it has woken.'));
    });
    bellUp();
    const l = C.lv(0);
    await C.fight([{ type: 'shade', at: PT.islet, dx: -4, dz: 2, level: l }, { type: 'shade', at: PT.islet, dx: 4, dz: 1, level: l }, { type: 'lostsoul', at: PT.islet, dx: 0, dz: -4, level: l, delay: .8 }, { type: 'skeleton', at: PT.islet, dx: -3, dz: -3, level: l, delay: 1.4 }]);
    charonAt(PT.charon2, PT.islet);
    await C.scene(async () => {
      C.shot(PT.charon2, 3.2, 2.4, 4.8); S.face(p, PT.charon2);
      await S.talk([
        ['c9_charon', L('נוסע חי אחד צלצל בפעמון הזה לפנייך. לא אני העברתי אותו. סירה אחרת, עם חותם שאסור לי לסרב לו.', 'One living passenger rang this bell before you. I did not carry him. Another boat did, under a seal I may not refuse.')],
        ['V', L('אז קח אותי אחריו.', 'Then take me after him.')],
        ['c9_charon', L('החוק אומר שהנהר צריך לשקול נוסע חי. הרפסודה שלי היא המאזניים, ואני המשקולת.', 'The law says the river must weigh a living fare. My raft is the scale, and I am the weight.')],
        ['c9_charon', L('תישארי עליה עד שאסיים, ואקח אותך אל השערים.', "Stay on it till I am done, and I'll take you to the gates.")],
        ['V', L('ואם אפול למים?', 'And if I fall in?')],
        ['c9_charon', L('אז תירטבי, ונתחיל מחדש. יש לי סבלנות. תשאלי את מי שאת רוצה.', "Then you get wet, and we begin again. I am patient. Ask anyone.")],
      ]);
    });
  });

  // ---- Charon, on the raft
  let b = null;
  if (!done('c9_boss')) {
    C.checkpoint('islet'); resetRaft(); st.gate('arena', false);
    S.objective(L('עלי על הרפסודה של כארון', "Board Charon's raft"));
    await S.goTo(PT.bossIn, () => p.pos.z < -19 && !p.dead); // (S.goTo: the chapter keeps the mark, so an errand done on the way gives it back)
    S.objective(null);
    C.removeNpc('c9_charon');
    const lash = AR.posts.map((P, i) => g.addInteract({ pos: P, label: L('לקשור את המטען', 'Lash the cargo'), r: 2.6, h: 1.5, kind: 'story', cond: () => st.here() && P.live && !g.cutscene, onUse: () => secure(i) }));
    b = await C.boss({
      type: 'c9_charon', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 9.5 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetRaft,
      hint: L('<b>גל החוב</b> נופל בשלושה פסים, אחד אחרי השני: עברי אל פס שכבר נפל. כשהזרם מושך, עמדי ליד עמוד עגינה מסומן.', 'The <b>debt wave</b> falls in three lanes, one after another: step into a lane that has already fallen. When the current pulls, stand by a marked mooring post.'),
      intro: async () => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 1.8 }, 3.6, 2.8, 6.4, 1.2);
        await S.talk([
          ['none', L('הרפסודה ניתקת מהמזח. כארון עומד במרכזה, המשוט מונח לרוחב גופו כמו מוט של מאזניים.', 'The raft slips its dock. Charon stands at its centre, the oar across his body like the beam of a scale.')],
          ['c9_charon', L('אל תיקחי את זה אישית. גם את החברים שלי אני שוקל.', "Don't take it to heart. I weigh my friends too.")],
          ['V', L('יש לך חברים?', 'You have friends?')],
          ['c9_charon', L('אחת. נראה אם היא תישאר על הרפסודה.', "One. We'll see if she stays on the raft.")],
        ]);
        S.toast(L('<b>שלושה צלצולי פעמון</b>: שלושה פסים נופלים בזה אחר זה. עמדי בפס שכבר נפל.', '<b>Three tolls of the bell</b>: three lanes fall one after another. Stand in a lane that has already fallen.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>הזרם</b> מושך אל שפת הרפסודה: עמדי ליד עמוד עגינה. כש<b>המטען</b> מהבהב, קשרי אותו.', 'The <b>current</b> pulls toward the rim: stand by a mooring post. When the <b>cargo</b> flashes, lash it.')
        : L('רק <b>עמוד אחד</b> עוד מחזיק נגד הזרם: זה שהטבעת סביבו.', 'Only <b>one post</b> still holds against the current: the one with the ring round it.'), 6500),
    });
    for (const it of lash) g.removeInteract(it);
    resetRaft(); AR.boss = null;
    // the fight is over: the ferryman himself takes the boss's place (a yielded boss is not left standing among the foes)
    const at = { x: b.pos.x, z: b.pos.z }, face = b.facing; try { b.dispose(); } catch (e) { b.rig?.root?.removeFromParent(); } g.enemies = g.enemies.filter((e) => e !== b);
    await S.wait(.4);
    C.npc('c9_charon', makeCharon(), at, face).rig.root.scale.setScalar(1.12);
    C.story.done.add('c9_boss'); g.autosave();
  }

  // ---- the ritual yield, and the far landing
  await C.beat('c9_end', async () => {
    C.checkpoint('bossIn');
    if (!g.npcs.c9_charon) C.npc('c9_charon', makeCharon(), PT.boss, 0).rig.root.scale.setScalar(1.12);
    const ch = g.npcs.c9_charon;
    await C.scene(async () => {
      C.shot({ x: ch.pos.x, z: ch.pos.z, y: 1.6 }, 3.4, 2.6, 5.4, 1.4); S.face(p, ch.pos); S.music('fate');
      await S.talk([
        ['none', L('כארון מוריד את המשוט ונועץ אותו בקרשים. הרפסודה מתיישרת. הנהר נרגע.', 'Charon lowers the oar and plants it in the planks. The raft levels. The river goes quiet.')],
        ['c9_charon', L('מספיק. הנהר שקל אותך. את כבדה יותר ממה שאת נראית.', 'Enough. The river has your weight. You are heavier than you look.')],
        ['V', L('זו מחמאה?', 'Is that a compliment?')],
        ['c9_charon', L('כאן למטה, כן. לקלים אין מה שיחזיק אותם.', 'Down here, yes. The light ones have nothing to hold them.')],
      ]);
      await g.fade(1, 1.2);
      ch.pos.set(PT.charon3.x, 0, PT.charon3.z); ch.rig.root.rotation.y = ch.facing = angOf(PT.charon3, PT.gates); // (the same rig: a new one would be drawn part by part for its first frames)
      await g.teleport(PT.gates.x, PT.gates.z); p.facing = angOf(PT.gates, PT.charon3);
      C.shot(PT.charon3, 3.4, 2.6, 5.2, 50); await S.wait(.4); await g.fade(0, 1.2);
      await S.talk([
        ['none', L('הרפסודה נוגעת במזח הרחוק. מעבר לשתי אבנים גבוהות דולק אור ירוק: השערים.', 'The raft touches the far landing. Beyond two tall stones a green light burns: the gates.')],
        ['V', L('השיר שלי.', 'My song.')],
        ['c9_charon', L('נשאר אצלי. תחזרי בנהר הזה מרצונך, לא בשבילו ולא בשביל אף אחד, ואשיר לך אותו בעצמי.', "Stays with me. Come back down this river by your own will, not for him, not for anyone, and I'll sing it to you myself.")],
        ['V', L('אתה שר?', 'You sing?')],
        ['c9_charon', L('רע מאוד. שלוש מאות שנה.', 'Very badly. For three hundred years.')],
        ['c9_charon', L('ועוד דבר. הנוסע שלך לא כתוב באף ספר שלי. מי שמחזיק בו לא רשם אותו כמת.', 'One thing more. Your passenger is in no book of mine. Whoever holds him has not entered him as dead.')],
        ['c9_charon', L('תזכרי את זה כשיגידו לך אחרת.', 'Remember that when they tell you otherwise.')],
        ['c9_charon', L('והכלב לא בסדר. מישהו שם עליו קולר חדש. תיזהרי מהראשים.', 'And the hound is not himself. Someone has put a new collar on him. Mind the heads.')],
        ['V', L('הבטחתי לו מקל.', 'I promised him a stick.')],
      ]);
      C.shot(PT.stick, 2.6, 2.2, 3.8, 1.6); S.face(p, PT.stick);
      await S.say('none', L('על המזח מונח ענף של צפצפה שחורה, ארוך כמו משוט, שהנהר סחף מהחורשה.', 'On the landing lies a branch of black poplar, long as an oar, washed down from the grove.'));
      await S.say('none', L('Val מרימה אותו על הכתף. הבטחה היא הבטחה.', 'Val shoulders it. A promise is a promise.'));
      if (AR.stick) AR.stick.visible = false; S.sfx('pickup');
      C.flag('stick', 1); C.flag('styx_crossed', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('מאחורי האבנים, שלושה גרונות נוהמים בשלושה קולות שונים. אף אחד מהם לא נשמע כמו הכלב שהיא ליטפה.', 'Behind the stones, three throats growl in three different voices. None of them sounds like the dog she petted.'));
    });
  });
  void shadeKey;
}

export default { n: 9, title: L('דמי מעבר לחיים', 'A Fare for the Living'), setup, stage, run };
