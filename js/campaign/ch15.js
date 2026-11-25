// Chapter 15: The Road That Runs Away (Roy 25.11, campaign package CH15). Athena said Hermes knows the way to the forge. Val
// and Roye climb the messenger's mountain: three white terraces over a sea of cloud, a wind that belongs to him and does
// not listen to him, and at the top a round floor with three brass beacons. Hermes admits he ran the old arrest order up
// this mountain (not who sealed it), shows a letter he never delivered ("to the Hand"), and makes them catch him.
// Stage: the courtyard of the beacons, three terraces and two bridges, the high floor (arena). Boss: HERMES (he yields).
// Beats: c15_road c15_terrace1 c15_terrace2 c15_letter c15_boss c15_end. Optional: c15_q1 (A Delivery Worth Making),
// c15_q2 (Wind at Your Back). Flags set: cf_hermes_pass, cf_forge_access, cf_hermes_delivery (q1), cf_wind_trial (q2),
// cf_hand_letter, cf_pouch (q1 picked up). Read (optional): cf_harbor_pass (chapter 6: Thaleia is known).
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { tcyl, ball, makeRain } from '../models.js';
import { makeHermes, makeShepherd } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf, smooth } from './stage.js';

NAMES.hermes ||= { n: { he: 'הרמס', en: 'Hermes' }, c: '#e8c860' };
Object.assign(NAMES, {
  c15_hermes: { n: { he: 'הרמס', en: 'Hermes' }, c: '#e8c860' },
  kleon: { n: { he: 'קלאון', en: 'Kleon' }, c: '#b8a890' },
});

// ---------------------------------------------------------------- the high floor: three beacons, two wind walls
const AR = { c: { x: 0, z: -58 }, r: 15, beacons: [], order: [0, 1, 2], run: null, runS: { i: -1, t: 0 }, windT: 0, windWarn: 0, windDir: 1, fxT: 0,
  walls: [{ x: -6, z: -54.2, hl: 2 }, { x: 6, z: -61.8, hl: 2 }], gust: { t: 0, on: false, n: 0, fxT: 0 }, court: [] };
const T1W = [{ x: 3, z: 27, hl: 1.6 }, { x: -2.5, z: 20.5, hl: 1.6 }, { x: 4, z: 15.8, hl: 1.6 }]; // the first terrace's windbreaks
const WFX = { colors: ['#ffffff', '#dcecff', '#f4f8ff'], speed: 4, life: .45, gravity: 0, spread: 6, size: .12 }, tv = V3();
// out of the wind: just downwind of a wall
function lee(walls, x, z, dir) { for (let i = 0; i < walls.length; i++) { const w = walls[i], dx = (x - w.x) * dir; if (dx > 0 && dx < 3.2 && Math.abs(z - w.z) < w.hl + .3) return true; } return false; }
function windPush(g, dt, dir, sp, walls, blocked) {
  const p = g.player; if (!p || p.dead || g.cutscene || lee(walls, p.pos.x, p.pos.z, dir)) return;
  const nx = p.pos.x + dir * sp * dt; if (!blocked(nx, p.pos.z)) p.pos.x = nx;
}
function windFx(g, n) { const p = g.player; tv.set(p.pos.x, p.pos.y + 1.2, p.pos.z); g.fx.spawn(tv, n, WFX); }
function lightOnly(i) { for (let j = 0; j < AR.beacons.length; j++) AR.beacons[j].lit.visible = j === i; }
function clearArena(g) { AR.run = null; AR.windT = 0; AR.windWarn = 0; lightOnly(-1); if (g) g.markTarget = null; }
function endRun(b, ok) {
  AR.run = null; b.shield = false; lightOnly(-1); b.g.markTarget = null;
  if (ok) { b.dash = null; b.stun(4); b.hp = Math.max(2, b.hp - b.maxHp * .06); b.drawHp(); b.g.onHermesCaught?.(); }
  else b.say(L('ההודעה הגיעה ליעדה', 'The message got through'), 'miss');
}
function shelterAt(b, x, z) { for (let i = 0; i < AR.walls.length; i++) { const w = AR.walls[i]; if (Math.abs(x - w.x) < .5 + b.radius && Math.abs(z - w.z) < w.hl) return w; } return null; }

function setup() {
  registerCBoss('c15_hermes', {
    name: L('הרמס', 'Hermes'), title: L('שליח האלים', 'Messenger of the gods'),
    make: makeHermes, hp: 820, dmg: 19, speed: 6, radius: .6, height: 2.2, scale: 1.25, keep: 4.5, color: '#e0b040', splash: ['#ffffff', '#ffe9a0', '#e0b040'],
    leash: { x: AR.c.x, z: AR.c.z, r: 12.5 }, yield: true, gap: .8, shieldColor: '#ffe9a0', shieldText: L('רץ עם ההודעה', 'Running the message'),
    phases: [
      { hp: 1, attacks: ['dash', 'sweep'] },
      { hp: .7, attacks: ['dash', 'sweep', 'relay', 'wind'], speed: 1.1 },
      { hp: .35, attacks: ['dash', 'relay', 'wind', 'feint', 'run'], speed: 1.15, onEnter: (b) => b.begin('run') },
    ],
    attacks: {
      // Wing Dash: a feather chime, a straight lane; he is open where he lands (into a wind wall: stunned)
      dash: { wind: 1.1, rec: 1.7, weight: 2, shapes: [{ t: 'lane', len: 15, w: 2.4, track: .6 }], mul: 1.1, dash: true, dashSpeed: 34, vuln: 1.7, sfxWind: 'glyph', fx: ['#ffffff', '#ffe9a0', '#e0b040'] },
      // the herald's staff, for whoever stands on his toes
      sweep: { wind: .8, rec: 1.2, max: 4.4, shapes: [{ t: 'sector', r: 4, half: 1.25, track: .5 }], mul: .8 },
      // Afterimage Relay: two dashes, one on the heels of the other; the second ends in a long opening
      relay: { wind: 1, rec: .3, weight: 1.5, cd: 5, shapes: [{ t: 'lane', len: 12, w: 2.2, track: .7 }], mul: .9, dash: true, dashSpeed: 36, sfxWind: 'glyph',
        begin: (b) => { tv.set(b.pos.x, b.pos.y + 1.2, b.pos.z); b.g.fx.spawn(tv, 10, { colors: ['#ffe9a0', '#ffffff'], speed: 1.5, life: .9, gravity: 0, spread: .8 }); },
        end: (b) => b.begin('relay2') },
      relay2: { wind: .8, rec: 2, shapes: [{ t: 'lane', len: 13, w: 2.2, track: .6 }], mul: .9, dash: true, dashSpeed: 36, vuln: 2, sfxWind: 'glyph' },
      // Wind Lane: the air whitens, then blows across the floor for five seconds toward a gale band on the rim; a wall's lee holds
      wind: { wind: 1.6, rec: .5, cd: 15, noHit: true, shake: 0, shapes: () => [], can: () => AR.windT <= 0,
        begin: (b, A) => {
          const d = AR.windDir = b.rnd() < .5 ? -1 : 1; AR.windWarn = A.wind;
          for (let i = -1; i <= 1; i++) { const a = d * Math.PI / 2 + i * .62; b.zone({ x: AR.c.x + Math.sin(a) * 11.6, z: AR.c.z + Math.cos(a) * 11.6, r: 3.5, delay: A.wind, mul: .55, linger: 5, color: '#e8f4ff', sfx: 'stone_whoosh' }); }
          b.say(L('רוח!', 'Wind!'), 'miss');
        },
        strike: () => { AR.windT = 5; AR.windWarn = 0; } },
      // Sky Feint: a false lane shows and fades; the real one appears for the last half
      feint: { wind: 1.7, rec: 2.2, cd: 6, min: 3, weight: 1.5, shapes: [{ t: 'lane', len: 15, w: 2.4, track: .8 }], mul: 1.2, dash: true, dashSpeed: 36, vuln: 2.2, sfxWind: 'glyph',
        begin: (b, A) => {
          const Q = A.shapes[0], a = Q.a + (b.rnd() < .5 ? -1 : 1) * (.7 + b.rnd() * .4); Q.T.grp.visible = false;
          A.fake = teleLane(b.g, b.pos.x, b.pos.z, a, 15, 2.4); A.fake.move(b.pos.x, b.pos.z, a); A.fake.set(.3); b.teles.push(A.fake);
        },
        step: (b, A, dt, k) => { if (A.fake && k >= .5) { A.fake.grp.visible = false; A.fake = null; A.shapes[0].T.grp.visible = true; } } },
      // Message Run: he cannot be hurt while the message runs. Three beacons light in order: touch each (a generous clock).
      // All three: he is caught, stunned and open. Too slow: the message arrives, nothing is lost, he goes on.
      run: { wind: 2.5, rec: .6, cd: 26, noHit: true, shake: 0, sfxWind: 'glyph', shapes: () => [], can: () => !AR.run,
        begin: (b) => {
          const o = AR.order; for (let i = 2; i > 0; i--) { const j = Math.floor(b.rnd() * (i + 1)), q = o[i]; o[i] = o[j]; o[j] = q; }
          AR.run = AR.runS; AR.run.i = -1; AR.run.t = 0; b.shield = true; b.say(L('ההודעה יצאה לדרך!', 'The message is running!'), 'miss');
        },
        step: (b, A, dt, k) => { if (k < 1 && AR.run) lightOnly(AR.order[Math.min(2, Math.floor(k * 3))]); },
        strike: (b) => { const r = AR.run; if (!r) return; r.i = 0; r.t = 16; lightOnly(AR.order[0]); b.g.markTarget = AR.beacons[AR.order[0]]; } },
    },
    dashStop: (b, x, z) => shelterAt(b, x, z),
    onDashEnd(b, A, hit) { if (hit && hit !== 'wall') { b.stun(2); b.g.onHermesWall?.(); } },
    onUpdate(b, dt) {
      const g = b.g, p = g.player;
      if (AR.windWarn > 0 || AR.windT > 0) {
        AR.fxT -= dt; if (AR.fxT <= 0) { AR.fxT = .12; windFx(g, AR.windT > 0 ? 4 : 2); }
        if (AR.windT > 0) { AR.windT -= dt; windPush(g, dt, AR.windDir, 4.6, AR.walls, g.world.realm.blocked); }
      }
      const r = AR.run;
      if (r && r.i >= 0) {
        r.t -= dt; const B = AR.beacons[AR.order[r.i]];
        if (Math.hypot(p.pos.x - B.x, p.pos.z - B.z) < 2.4) {
          r.i++; g.S.sfx('glyph'); tv.set(B.x, p.pos.y + 2.4, B.z); g.fx.spawn(tv, 12, WFX);
          if (r.i >= 3) endRun(b, true); else { lightOnly(AR.order[r.i]); g.markTarget = AR.beacons[AR.order[r.i]]; }
        } else if (r.t <= 0) endRun(b, false);
      }
    },
    onShieldHit: (b) => b.g.onHermesShield?.(),
    onYield: (b) => clearArena(b.g),
  });
}

// ---------------------------------------------------------------- the stage: the mountain climbs as she goes (north = up)
const PT = {
  start: { x: 0, z: 50, face: Math.PI }, court: { x: 0, z: 45.5 }, herm0: { x: 0, z: 43.6 }, vane: { x: 5.2, z: 49.4 },
  cb0: { x: -4.2, z: 47 }, cb1: { x: 4.4, z: 45.4 }, cb2: { x: 2.6, z: 42 },
  t1in: { x: 0, z: 29.5 }, t1: { x: 0, z: 22 }, lee: { x: 2, z: 27 }, satchel: { x: -3.7, z: 20.4 },
  t2in: { x: -2.4, z: 2.5 }, t2: { x: -3, z: -5 }, kleon: { x: -21.5, z: -3.4 },
  t3in: { x: 2.2, z: -21 }, herm3: { x: 3.4, z: -29.5 }, t3: { x: 3, z: -26 },
  wait: { x: 2.4, z: -36.6 }, bossIn: { x: 0, z: -47 }, boss: { x: 0, z: -62 }, exitB: { x: 0, z: -69.2 },
};
const H = (x, z) => 1.6 * smooth(37, 32, z) + 1.8 * smooth(11, 5, z) + 1.8 * smooth(-13, -19, z);
function beacon(K, x, z, s = 1) {
  const y = K.gy(x, z);
  tcyl(K.stat, .24 * s, .32 * s, .26, '#b89858', x, y + .13, z, 8); tcyl(K.stat, .07 * s, .09 * s, 2.2 * s, '#c8a050', x, y + .26 + 1.1 * s, z, 6); ball(K.stat, .2 * s, '#e8d8a0', x, y + .3 + 2.3 * s, z, 1);
  const lit = ball(K.root, .36 * s, '#fff2b0', x, y + .3 + 2.3 * s, z, 1, { basic: true, noShadow: true }); lit.userData.dynamic = true; lit.visible = false;
  K.circ(x, z, .32 * s); return { x, z, lit };
}
function stage(g) {
  return {
    name: L('הר השליח: הדרך שבורחת', "The Messenger's Mountain"), points: PT, music: 'valley', surface: 'stone', seed: 15, height: H, edge: 'drop', dropH: 15, margin: 18,
    shapes: [{ c: [0, 46], r: 7 }, { a: [0, 40], b: [0, 31], w: 2.6 }, { c: [0, 22], r: 10 }, { a: [0, 13], b: [-2, 4], w: 2.4 }, { c: [-3, -4], r: 9 },
      { a: [-11, -4], b: [-17, -4], w: 2.2 }, { c: [-22, -4], r: 5.5 }, { a: [-1, -12], b: [2, -20], w: 2.4 }, { c: [3, -27], r: 8 }, { a: [3, -34], b: [0, -44], w: 2.6 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-2.1, -40.6], b: [3.6, -42.4], color: '#b89858' } },
    water: { y: -7.5, color: '#dfeaf5', opacity: .95 }, // the sea of cloud under the terraces
    sky: { sun: '#fff0d0', sunI: 1.05, sky: '#a8ccf0', ground: '#7e8ea4', hemiI: 1.7, fog: '#a8c8e8', night: 0, fogNear: 34, fogFar: 125 },
    paint(x, z, inside, d, h) {
      if (!inside) return d > 7 ? (h < .5 ? '#c4d0de' : '#d2dce8') : h < .35 ? '#8794a8' : h < .7 ? '#7c889c' : '#aab4c4';
      if (d > -.7) return '#b08c40'; // a brass lip on every edge
      const r = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (r < AR.r) return r > 10.2 && r < 10.8 ? '#b8923c' : (Math.floor(r / 1.7) & 1) ? '#bcb5a3' : '#aaa392';
      if (z < 40 && z > 31 || z < 12.5 && z > 4.5 || z < -12.5 && z > -19.5 || z < -35 && z > -43) return (Math.floor(z / 1.2) & 1) ? '#c4bdac' : '#b6af9e'; // stairs and bridges
      return (Math.floor(x / 1.6) + Math.floor(z / 1.6)) & 1 ? '#b4ad9c' : '#a69f8e';
    },
    build(K) {
      const { P } = K, W = '#e8e3d6', PINE = '#4e6a52';
      // the courtyard: three small beacons, a signpost that points both ways, a wind vane
      AR.court = [PT.cb0, PT.cb1, PT.cb2].map((q) => beacon(K, q.x, q.z, .8));
      K.prop(P.makeSignpost([.5, 3.6]), -2.6, 43.2); K.prop(P.makeShrine(2), -4.6, 50.6, 2.4); K.prop(P.makeBench(2), 5.4, 43.6, -1);
      tcyl(K.stat, .06, .08, 2.6, '#c8a050', PT.vane.x + .9, 1.3, PT.vane.z + .6, 6); K.box(K.stat, 1, .28, .05, '#e8d8a0', PT.vane.x + .9, 2.5, PT.vane.z + .6).rotation.y = .5; K.circ(PT.vane.x + .9, PT.vane.z + .6, .2);
      for (const [x, z, h] of [[-5.6, 43.4, 3.4], [5.9, 48.6, 3.4], [-6, 47.8, 2.2]]) K.column(x, z, h, W, { broken: h < 3 });
      // the first terrace: three windbreaks, pines bent by the wind, a courier's satchel caught on a wall
      for (const w of T1W) K.wall([w.x, w.z - w.hl], [w.x, w.z + w.hl], 1.5, '#d8d4c8', .6);
      for (const [x, z, s] of [[-7.4, 26.5, 1], [7.2, 18, 1.1], [-6.8, 15.6, .9], [6.4, 27.6, .8]]) K.tree(x, z, s, PINE, '#5a4a3a');
      K.rock(-8, 21, .8, '#9aa4b4'); K.rock(7.8, 23.4, .6, '#9aa4b4'); K.column(-4.6, 29.4, 3.2, W); K.column(4.6, 29.4, 3.2, W);
      AR.sat = K.box(K.root, .42, .26, .3, '#8a5a2a', PT.satchel.x + .7, H(0, 20) + .2, PT.satchel.z, {}); AR.sat.userData.dynamic = true;
      // the second terrace: an old way station, and west of it the goatherd's shelf
      K.prop(P.makeRuinedColumns(4), -7.4, -7.5, .6); K.prop(P.makeBrokenArch(3), 2.6, -7.6, -.5); K.prop(P.makeCairn(2), -8.6, .6);
      K.tree(3.6, 1.2, 1, PINE, '#5a4a3a'); K.rock(-.6, -11, .7, '#9aa4b4'); K.crate(1.4, -1.6, .4);
      K.prop(P.makeHut(3), -24.2, -6.2, .9); K.prop(P.makeCampfire(), -20.2, -1.4); K.tree(-25.4, -1.2, .9, PINE, '#5a4a3a'); K.prop(P.makeFence(4, 2), -19.6, -7.6, .3);
      // the third terrace: the herm where he waits
      K.prop(P.makeStele(2), 5.6, -30.2, -.4); K.prop(P.makeAltar(2), -1.6, -29.4, .5); K.prop(P.makeBench(1), 7.6, -24.6, -1.3);
      K.column(-2.4, -22.2, 3.6, W); K.column(8.4, -29.2, 3.6, W, { broken: true }); K.tree(-2.6, -31.2, .9, PINE, '#5a4a3a');
      // the high floor: three beacons, two wind walls, the arch of the road onward and its beacon
      AR.beacons = [0, 1, 2].map((i) => { const a = Math.PI / 2 + i * Math.PI * 2 / 3; return beacon(K, AR.c.x + Math.sin(a) * 10.5, AR.c.z + Math.cos(a) * 10.5, 1.15); });
      for (const w of AR.walls) K.wall([w.x, w.z - w.hl], [w.x, w.z + w.hl], 1.6, '#d8d4c8', .7);
      K.prop(P.makeBrokenArch(1), 0, -71.4, 0); AR.exit = beacon(K, PT.exitB.x + 1.6, PT.exitB.z - .4, 1.3);
      K.brazier(-3.4, -45.2, '#ffe0a0', { stand: '#b89858' }); K.brazier(3.6, -45.6, '#ffe0a0', { stand: '#b89858' });
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * .42; if (i === 3) continue; K.column(AR.c.x + Math.sin(a) * 14, AR.c.z + Math.cos(a) * 14, 3 + (i & 1) * .8, W, { broken: i === 1 }); }
      // the terrace wind: every seven seconds the air whitens, then a gust blows west across the first terrace
      const out = (x, z) => K.sd(x, z) > 0, G = AR.gust;
      K.tick((dt) => {
        G.t += dt; const ph = G.t % 7, on = ph > 4.6, p = g.player; if (G.on && !on) G.n++; G.on = on;
        if (ph < 3.2 || !p || p.pos.z < 12 || p.pos.z > 32) return;
        G.fxT -= dt; if (G.fxT <= 0) { G.fxT = .14; windFx(g, on ? 4 : 1); }
        if (on) windPush(g, dt, -1, 4, T1W, out);
      });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const roye = C.follower('rain', makeRain());
  let hermRig = null; // one rig for all his appearances: a new rig draws part by part until rigbatch has merged it
  const hermAt = (pt) => C.npc('hermes', hermRig ||= makeHermes(), pt, angOf(pt, p.pos));
  const puff = (pt) => g.fx.spawn(V3(pt.x, st.realm.ground(pt.x, pt.z) + 1.2, pt.z), 22, { colors: ['#ffffff', '#ffe9a0', '#dcecff'], speed: 3, life: .7, gravity: -1, spread: 1 });
  const vanish = async () => { puff(g.npcs.hermes?.pos || PT.herm0); S.sfx('glyph'); C.removeNpc('hermes'); await S.wait(.5); };
  C.npc('kleon', makeShepherd(), PT.kleon, angOf(PT.kleon, PT.t2));
  if (C.flag('pouch')) AR.sat.visible = false;
  const pick = !done('c15_q1') && !C.flag('pouch') ? g.addInteract({ pos: PT.satchel, r: 2.6, h: 1.2, kind: 'quest', label: L('תיק של שליח', "A courier's satchel"), cond: () => st.here() && !g.storyFight && !g.cutscene && !C.busy && !C.flag('pouch'),
    onUse: async () => {
      g.removeInteract(pick); C.flag('pouch', 1); AR.sat.visible = false; S.sfx('pickup');
      await C.scene(async () => {
        C.shot(PT.satchel, 3, 2.6, 4.2);
        await S.talk([
          ['none', L('תיק של שליח הרים, תקוע על קיר הרוח. בתוכו שקיק עשבי מרפא ותווית: "לקלאון, מעל הגשר השני. מאחותו תלאיה."', "A mountain courier's satchel, snagged on the windbreak. Inside, a pouch of healing herbs and a tag: \"For Kleon, above the second bridge. From his sister Thaleia.\"")],
          C.flag('harbor_pass') ? ['V', L('תלאיה. הקברניטה. היא לא אמרה שיש לה אח על הר.', "Thaleia. The captain. She never said she had a brother up a mountain.")] : ['V', L('מישהו מחכה לזה. כבר הרבה זמן, לפי האבק.', 'Someone is waiting for this. A long while, by the dust on it.')],
          ['rain', L('הרוח החזירה את השליח הביתה בלי התיק. ניקח אותו אנחנו.', 'The wind sent the courier home without his bag. We can take it.')],
        ]);
      });
    } }) : null;

  // ---- the courtyard: both directions are true, and the beacons
  await C.beat('c15_road', async () => {
    await C.scene(async () => {
      C.shot(PT.court, 8, 7, 12, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('יומיים מעל הארכיון של אתנה, הדרך מפסיקה להעמיד פנים שהיא דרך. נשארות רק מדרגות לבנות, רוח, וים של עננים למטה.', "Two days above Athena's archive, the road stops pretending to be a road. Only white steps are left, and wind, and a sea of cloud below.")],
        ['V', L('אתנה אמרה שהרמס יודע את הדרך אל הנפחייה.', 'Athena said Hermes knows the way to the forge.')],
        ['rain', L('הרמס יודע את הדרך לכל מקום. הקושי הוא לגרום לו להגיד אותה פעם אחת.', 'Hermes knows the way to everywhere. The hard part is getting him to say it once.')],
      ]);
      hermAt(PT.herm0); puff(PT.herm0); S.sfx('glyph'); C.shot(PT.herm0, 3.2, 2.4, 5, 1.6); S.face(p, PT.herm0); await S.wait(.9);
      await S.talk([
        ['hermes', L('הנפחייה? שלוש טרסות למעלה, ושמאלה.', 'The forge? Three terraces up, and to the left.')],
        ['hermes', L('היא גם מאחוריכם. עברתם אותה אתמול.', 'It is also behind you. You passed it yesterday.')],
        ['rain', L('שתי התשובות?', 'Both answers?')],
        ['hermes', L('שתיהן נכונות. לא באותה שעה. הדרך אל הפייסטוס בורחת ממי שהולך בה.', 'Both true. Not at the same hour. The road to Hephaestus runs away from whoever walks it.')],
        ['V', L('אז איך מגיעים לשם?', 'Then how does anyone get there?')],
        ['hermes', L('לא מגיעים. נמסרים. זה המקצוע שלי.', "Nobody gets there. They are delivered. That is my trade.")],
        ['hermes', L('הדליקי את המשואות שלי בסדר שבו אני מדליק אותן, והדרך תעמוד במקום. נסי כאן, איפה שטעות לא עולה כלום.', 'Light my beacons in the order I light them, and the road holds still. Try it here, where a mistake costs nothing.')],
      ]);
      C.shot(PT.court, 6, 7, 9, 1.4);
      for (let i = 0; i < 3; i++) { AR.court[i].lit.visible = true; S.sfx('glyph'); await S.wait(.7); AR.court[i].lit.visible = false; }
    });
    for (let i = 0; i < 3; i++) {
      await C.use(PT['cb' + i], L('להדליק את המשואה', 'Light the beacon'), L(`הדליקי את שלוש המשואות לפי הסדר (${i + 1}/3)`, `Light the three beacons in order (${i + 1}/3)`));
      AR.court[i].lit.visible = true; S.sfx('glyph');
    }
    await C.scene(async () => {
      C.shot(PT.herm0, 3.2, 2.4, 5); S.face(p, PT.herm0);
      await S.talk([
        ['hermes', L('יפה. דרך היא בסך הכול הבטחה שהצעד הבא קיים.', 'Good. A road is only a promise that the next step exists.')],
        ['hermes', L('שלוש טרסות. אחכה למעלה, או שלא. ותיזהרו מהרוח: היא שלי, אבל היא לא מקשיבה לי.', "Three terraces. I'll be at the top, or I won't. And mind the wind: it is mine, but it does not listen to me.")],
      ]);
      await vanish();
      await S.talk([
        ['rain', L('כשהייתי ילד הוא התחרה בי בריצה עד למרגלות ההר הזה. הוא נתן לי יום שלם של יתרון.', 'When I was a boy he raced me to the foot of this mountain. He gave me a full day of a head start.')],
        ['V', L('ומי ניצח?', 'And who won?')],
        ['rain', L('הוא טוען שהמרוץ עוד לא נגמר.', "He claims the race isn't over yet.")],
      ]);
    });
    for (const b of AR.court) b.lit.visible = false;
  });

  // ---- optional: the wind vane, and the pouch for Kleon
  C.side('c15_q2', { at: PT.vane, label: L('רוח בגב', 'Wind at Your Back'), cond: () => done('c15_road'), run: async () => {
    await C.scene(async () => { C.shot(PT.vane, 3, 2.8, 4.5); await S.talk([
      ['none', L('שבשבת ארד. היא מסתובבת מערבה, נעצרת, ומסתובבת שוב, כמו מישהו שסופר.', 'A brass wind vane. It swings west, stops, and swings again, like someone counting.')],
      ['rain', L('שבע נשימות בין משב למשב. ככה הוא לימד אותי: לא נלחמים ברוח, עומדים מאחורי משהו ונותנים לה לעבור.', "Seven breaths between gusts. That's how he taught me: you don't fight the wind, you stand behind something and let it pass.")],
    ]); });
    await C.reach(PT.lee, 1.7, L('עמדי מאחורי קיר הרוח בטרסה הראשונה', 'Stand behind a windbreak on the first terrace'));
    const n0 = AR.gust.n; S.objective(L('חכי שמשב אחד יעבור', 'Wait out one gust')); await S.until(() => AR.gust.n > n0); S.objective(null);
    await C.scene(async () => { await S.talk([
      ['V', L('היא עברה מעליי כאילו אני לא כאן.', "It went over me as if I wasn't here.")],
      ['rain', L('זה כל הסוד. גם עם אלים זה עובד, לפעמים.', "That's the whole secret. It works on gods too, sometimes.")],
    ]); });
    S.toast(L('<b>מאחורי קיר</b> הרוח לא דוחפת אותך. זה נכון גם בזירה של הרמס.', "<b>Behind a wall</b> the wind can't push you. The same holds on Hermes' floor."), 7000);
    C.flag('wind_trial', 1);
  } });
  C.side('c15_q1', { at: PT.kleon, label: L('משלוח ששווה למסור', 'A Delivery Worth Making'), cond: () => !!C.flag('pouch'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.kleon, 3.2, 2.4, 4.6); S.face(p, PT.kleon);
      await S.talk([
        ['kleon', L('השקיק של תלאיה. כל אביב היא שולחת אותו עם שליח ההרים, והאביב הזה הרוח שלחה את השליח הביתה.', "Thaleia's pouch. Every spring she sends it with the mountain courier, and this spring the wind sent the courier home.")],
        ['kleon', L('היא אף פעם לא עולה לכאן. אומרת שהר הוא גל שהתייאש. אבל את השקיק היא לא שוכחת.', 'She never climbs up here. Says a mountain is a wave that gave up. But she never forgets the pouch.')],
        ['V', L('הוא הגיע באיחור.', 'It came late.')],
        ['kleon', L('הוא הגיע. אין לי כסף כאן למעלה. קחו תודה, ותגידו למי ששואל שעוד גרים אנשים על הדרך הזאת.', "It came. I've no coin up here. Take my thanks, and tell whoever asks that people still live on this road.")],
        ['rain', L('משלוח ששווה למסור. הרמס היה מקנא.', 'A delivery worth making. Hermes would be jealous.')],
      ]);
    });
    C.flag('hermes_delivery', 1);
  } });

  // ---- the first terrace: the wind, and what rides it
  await C.beat('c15_terrace1', async () => {
    C.checkpoint('court');
    await C.reach(PT.t1in, 3.5, L('עלי אל הטרסה הראשונה', 'Climb to the first terrace'));
    S.toast(L('כשהאוויר <b>מלבין</b>, משב מגיע ודוחף מערבה. עמדי <b>מאחורי קיר</b>, או רוצי נגדו.', 'When the air <b>whitens</b>, a gust is coming and pushes west. Stand <b>behind a wall</b>, or run against it.'), 8000);
    await C.reach(PT.t1, 4, L('חצי את הטרסה', 'Cross the terrace'));
    await S.say('V', L('הרפיות. הן רוכבות על הרוח שלו בחינם.', 'Harpies. They ride his wind for free.'));
    const l = C.lv(0);
    await C.fight([{ type: 'harpy', at: PT.t1, dx: 4, dz: -4, level: l }, { type: 'harpy', at: PT.t1, dx: -4, dz: -3, level: l }, { type: 'harpy', at: PT.t1, dx: 0, dz: 5, level: l, delay: .8 }, { type: 'harpy', at: PT.t1, dx: 5, dz: 3, level: l, delay: 1.2 }]);
  });

  // ---- the second terrace: the way station
  await C.beat('c15_terrace2', async () => {
    C.checkpoint('t1');
    await C.reach(PT.t2in, 3.5, L('חצי את הגשר אל הטרסה השנייה', 'Cross the bridge to the second terrace'));
    const l = C.lv(0);
    await S.say('rain', L('תחנת דרכים ישנה. פעם חיכו כאן שליחים. עכשיו מחכה משהו אחר.', 'An old way station. Couriers used to wait here. Something else waits now.'));
    await C.fight([{ type: 'wolf', at: PT.t2, dx: 3, dz: -2, level: l }, { type: 'wolf', at: PT.t2, dx: -4, dz: -1, level: l }, { type: 'satyr', at: PT.t2, dx: 0, dz: -5, level: l, delay: .8 }, { type: 'harpy', at: PT.t2, dx: 2, dz: 4, level: l, delay: 1.4 }]);
    await C.scene(async () => {
      await S.talk([
        ['rain', L('את נלחמת כמו מישהי שלימדו אותה. תמיד רציתי לשאול מי.', 'You fight like someone who was taught. I always meant to ask by whom.')],
        ['V', L('תשאל אותי למעלה.', 'Ask me at the top.')],
        ['rain', L('זה מה שאת אומרת על כל הר.', "That's what you say on every mountain.")],
      ]);
    });
  });

  // ---- the third terrace: what else he has carried
  await C.beat('c15_letter', async () => {
    C.checkpoint('t2');
    hermAt(PT.herm3);
    await C.reach(PT.t3in, 3.5, L('עלי אל הטרסה השלישית', 'Climb to the third terrace'));
    await C.scene(async () => {
      S.music('fate'); C.shot(PT.herm3, 3.4, 2.4, 5.2, 1.3); S.face(p, PT.herm3); S.face(g.npcs.hermes, p.pos);
      await S.talk([
        ['none', L('הרמס מחכה ליד ההרמה, ומגלגל בין האצבעות לוח קטן וחתום.', 'Hermes is waiting by the herm, turning a small sealed tablet over in his fingers.')],
        ['hermes', L('לפני שתבקשו ממני דרך, כדאי שתדעו מה עוד נשאתי.', 'Before you ask me for a road, you should know what else I have carried.')],
        ['hermes', L('לפני מאתיים שנה העליתי צו במעלה ההר הזה. "לאסור את גונב האש." לא כתבתי אותו. רצתי איתו.', 'Two hundred years ago I ran an order up this mountain. "Arrest the thief of the fire." I did not write it. I ran it.')],
        ['rain', L('נשאת את השלשלאות של אבא שלי בתיק.', "You carried my father's chains in a bag.")],
        ['hermes', L('נשאתי גזר דין בלי שם. את השם מישהו מעליי הוסיף אחר כך.', 'I carried a sentence with no name on it. Someone above me wrote the name in afterwards.')],
        ['V', L('של מי החותם שעל הצו?', 'Whose seal is on the order?')],
        ['hermes', L('את זה לא אני אראה לך. לא עכשיו, ולא כאן.', 'That is not mine to show you. Not now, and not here.')],
        ['none', L('הוא מושיט את הלוח. השעווה ישנה. במקום שם יש רק תואר: "אל היד".', 'He holds out the tablet. The wax is old. In place of a name there is only a title: "TO THE HAND".')],
        ['hermes', L('ואת זה לא מסרתי אף פעם. הנמען הפסיק להיות במקום שבו מוסרים לו.', 'And this one I never delivered. The one it was for stopped being where such things are delivered.')],
        ['none', L('"היד חדלה לדווח. המשימה מבוטלת. יש לראות ביד כמי שחזרה ריקה."', '"The Hand has ceased to report. The task is withdrawn. Consider the Hand returned empty."')],
        ['none', L('Val קוראת פעמיים. הפנים שלה לא משתנות, וככה Roye יודע שמשהו השתנה.', 'Val reads it twice. Her face does not change, and that is how Roye knows something has.')],
        ['rain', L('Val?', 'Val?')],
        ['V', L('זו פקודה ישנה. למישהי שלא סיימה עבודה.', "It's an old order. For someone who didn't finish a job.")],
        ['rain', L('את יודעת מי?', 'Do you know who?')],
        ['V', L('אגיד לך כשאדע איך אומרים את זה.', "I'll tell you when I know how to say it.")],
        ['hermes', L('הודעה יכולה להגיע בדיוק בזמן, ועדיין לאחר במאתיים שנה.', 'A message can arrive exactly on time and still be two centuries late.')],
        ['V', L('אז תרוץ איתנו.', 'Then run with us.')],
        ['hermes', L('איתכם? אף אחד לא רץ איתי, ילדה. אבל תפסי אותי על הרחבה העליונה, ואשא אתכם עד הדלת של הנפח בעצמי.', "With you? Nobody runs with me, girl. But catch me on the high floor, and I'll carry you to the smith's door myself.")],
        ['hermes', L('שלוש משואות. הודעה אחת. תשמרי אותה שלמה.', 'Three beacons. One message. Keep it whole.')],
      ]);
      await vanish(); S.music(null);
    });
    C.flag('hand_letter', 1);
  });

  // ---- Hermes
  let b = null;
  if (!done('c15_boss')) {
    C.checkpoint('t3'); C.removeNpc('hermes');
    clearArena(null); st.gate('arena', false);
    S.objective(L('חצי את גשר השמיים אל הרחבה העליונה', 'Cross the sky bridge to the high floor'));
    g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -45.5 && !p.dead);
    g.markTarget = null; S.objective(null);
    roye.hold = true; roye.pos.x = PT.wait.x; roye.pos.z = PT.wait.z; roye.pos.y = st.realm.ground(PT.wait.x, PT.wait.z); roye.rig.root.rotation.y = Math.PI;
    let wallTold = false, shTold = false, caught = false;
    g.onHermesWall = () => { if (wallTold) return; wallTold = true; S.toast(L('הוא התנגש ב<b>קיר הרוח</b> והוא המום. עכשיו!', 'He ran into the <b>wind wall</b> and is stunned. Now!'), 5000); };
    g.onHermesShield = () => { if (shTold) return; shTold = true; S.toast(L('אי אפשר לפגוע בו כשההודעה רצה. <b>געי במשואות המוארות</b> לפי הסדר.', "He can't be hurt while the message runs. <b>Touch the lit beacons</b> in order."), 6000); };
    g.onHermesCaught = () => { if (caught) return; caught = true; S.toast(L('<b>ההודעה נתפסה.</b> הוא חשוף!', '<b>Message caught.</b> He is wide open!'), 5000); };
    b = await C.boss({
      type: 'c15_hermes', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 12.5 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => clearArena(g),
      hint: L('זוזי <b>הצידה</b> מהקו ותקפי אותו במקום שבו הוא נוחת. ברוח, עמדי <b>מאחורי קיר</b>.', 'Step <b>sideways</b> off his line and strike where he lands. In the wind, stand <b>behind a wall</b>.'),
      intro: async (bb) => {
        g.speakers.hermes = bb.rig;
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 1.8 }, 3.5, 2.6, 6.5, 1.2);
        await S.talk([
          ['rain', L('אני אשמור על הגשר. כלומר, אעמוד עליו.', "I'll hold the bridge. Which is to say, I'll stand on it.")],
          ['none', L('רחבה עגולה מעל העננים. שלוש משואות ארד, שני קירות רוח, והרמס באמצע, עומד על רגל אחת.', 'A round floor above the clouds. Three brass beacons, two wind walls, and Hermes in the middle, standing on one foot.')],
          ['hermes', L('המבחן פשוט. אני ההודעה. תעצרי אותי, והגעתי.', 'The trial is simple. I am the message. Stop me, and I have arrived.')],
          ['V', L('ואם לא אעצור אותך?', "And if I don't stop you?")],
          ['hermes', L('אז תאחרי. כמו כולם.', 'Then you will be late. Like everyone.')],
        ]);
        S.toast(L('<b>קו על הרצפה</b> מראה לאן הוא דוהר. זוזי הצידה, ותקפי כשהוא נוחת.', 'A <b>line on the floor</b> shows where he will dash. Step aside, and strike when he lands.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>שתי דהירות</b> ברצף, ו<b>רוח</b> שדוחפת אל שולי הרחבה: עמדי מאחורי קיר.', '<b>Two dashes</b> in a row, and a <b>wind</b> that pushes toward the rim: stand behind a wall.')
        : L('<b>מרוץ ההודעה:</b> געי בשלוש המשואות לפי הסדר שבו הן נדלקות. היזהרי מ<b>קו מזויף</b> שנעלם.', '<b>Message run:</b> touch the three beacons in the order they light. Beware the <b>false line</b> that fades.'), 7000),
    });
    g.onHermesWall = g.onHermesShield = g.onHermesCaught = null;
    C.story.done.add('c15_boss'); g.autosave();
  }
  roye.hold = false;

  // ---- caught: the last beacon, the sealed route
  await C.beat('c15_end', async () => {
    if (b) g.speakers.hermes = b.rig; else hermAt(PT.boss);
    const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
    await C.scene(async () => {
      C.shot({ ...at, y: 1.6 }, 3.6, 2.6, 5.6, 1.4); S.face(p, at); S.music('hope');
      await S.talk([
        ['none', L('הרמס נעצר. בפעם הראשונה מאז החצר, שתי כפות הרגליים שלו על הקרקע.', 'Hermes stops. For the first time since the courtyard, both of his feet are on the ground.')],
        ['hermes', L('נתפסתי. שכחתי איך זה מרגיש. איטי. דווקא נהניתי.', 'Caught. I had forgotten how it feels. Slow. I rather enjoyed it.')],
        ['hermes', L('הדליקי את המשואה האחרונה, והדרך תישאר איפה שתשימי אותה.', 'Light the last beacon, and the road will stay where you put it.')],
      ]);
    });
    await C.use(PT.exitB, L('להדליק את המשואה האחרונה', 'Light the last beacon'), L('הדליקי את המשואה שליד הקשת', 'Light the beacon by the arch'));
    AR.exit.lit.visible = true; S.sfx('glyph');
    await C.scene(async () => {
      C.shot({ x: PT.exitB.x, z: PT.exitB.z - 1, y: 2 }, 4, 3, 7, 1.3);
      await S.talk([
        ['none', L('המשואה נדלקת. מעבר לקשת ההר מסדר את עצמו מחדש: מדרגות, דלת שחורה, וזוהר אדום מתחתיה.', 'The beacon takes. Beyond the arch the mountain rearranges itself: a stair, a black door, and a red glow beneath it.')],
        ['hermes', L('הנה. הדלת של הנפח. הוא חישל את השלשלת של אביך, ומאז הוא לא ישן טוב.', "There. The smith's door. He forged your father's chain, and he has not slept well since.")],
        ['hermes', L('וזה המעבר שלי. האולימפוס יראה את החותם ויניח שאתם חבילה. על חבילות לא שואלים שאלות.', 'And this is my pass. Olympus will see the seal and take you for a parcel. Nobody questions a parcel.')],
        ['V', L('למה אתה עוזר לנו?', 'Why are you helping us?')],
        ['hermes', L('כי אנחנו לא בית אחד שם למעלה. אתנה קוראת את החוק. ארס רוצה מכם מלחמה. הרה רוצה לדעת כמה שווים הנדרים שלכם.', 'Because we are not one house up there. Athena reads the law. Ares wants a war out of you. Hera wants to know what your vows are worth.')],
        ['hermes', L('ואבא שלי רוצה שהעניין ייסגר.', 'And my father wants the matter closed.')],
        ['hermes', L('לכו מהר. כשזאוס ישים לב באיזו דרך אתם הולכים, הוא יסגור אותה. אני יכול לרוץ מהר ממנו. אתם לא.', 'Go quickly. When Zeus notices which road you are on, he will close it. I can outrun him. You cannot.')],
        ...(done('c15_q1') ? [['hermes', L('והשקיק שמסרתם לרועה: ראיתי. אני מחזיר על משלוחים. יום אחד רץ שלי ידפוק על דלת באלאיה.', 'And the pouch you carried to the goatherd: I saw. I repay deliveries. One day a runner of mine will knock on a door in Elaia.')]] : []),
        ['rain', L('תודה, רמאי זקן.', 'Thank you, old cheat.')],
        ['hermes', L('המרוץ עוד לא נגמר, ילד.', "The race isn't over yet, boy.")],
      ]);
      C.flag('hermes_pass', 1); C.flag('forge_access', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('מתחת לטרסה האחרונה המדרגות יורדות אל תוך ההר, ולאוויר יש טעם של ברזל.', 'Below the last terrace the stair goes down into the mountain, and the air begins to taste of iron.'));
    });
  });
  if (pick) g.removeInteract(pick);
}

export default { n: 15, title: L('הדרך שבורחת', 'The Road That Runs Away'), setup, stage, run };
