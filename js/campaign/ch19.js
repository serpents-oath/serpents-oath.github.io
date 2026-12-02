// Chapter 19: The Hand That Returned Empty (Roy 25.11, campaign package CH19). The mountain where the rivers begin. On
// the way up, under a cairn, the torn arrest order: Val was raised and trained to find the thief of the fire and hand him
// over living, and she stopped reporting. She tells Roye herself. He asks for time, and climbs on with her without
// forgiving her yet. On the highest rock: Prometheus, three anchors of iron, one seal of law, and the eagle that keeps the hours.
// Stage: a climbing trail (the ground rises 12 m), the shelf with the cairn, the camp under the overhang, the ledge and
// its spur, Prometheus' rock (arena).
// Boss: THE CHAIN EAGLE (driven off: yields). Each phase ends at an anchor: the chain's light shields the bird, the
// anchor flashes, she turns the forge key in it (walks to it), the chain falls and the bird is stunned.
// Phase 1 wing shear + iron talons; phase 2 the cliff fractures; phase 3 the recall (pulse, shear, talons in a row).
// Beats: c19_ascent c19_order c19_confess c19_climb c19_rock c19_boss c19_end. Optional: c19_q1 (The Letter Never Sent),
// c19_q2 (The Father's Name). Flags set: cf_val_past_revealed, cf_prometheus_found, cf_eagle_defeated,
// cf_physical_chains_open, cf_letter_read (c19_q1), cf_father_name (c19_q2).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, makeRain } from '../models.js';
import { angTo } from '../entities.js';
import { HORDE } from '../horde.js';
import { makePrometheus } from '../cast.js';
import { registerCBoss } from './cboss.js';
import { V3, smooth } from './stage.js';

Object.assign(NAMES, {
  c19_eagle: { n: { he: 'נשר השלשלת', en: 'The Chain Eagle' }, c: '#c8a070' },
  c19_prom: { n: { he: 'פרומתאוס', en: 'Prometheus' }, c: '#ff9a4a' },
  c19_zeus: { n: { he: 'קול מהפסגה', en: 'A voice from the summit' }, c: '#f4f1d0' },
});

const TOP = 12, hgt = (x, z) => TOP * smooth(48, -20, z); // the trail climbs from the cairn road to the rock
// ---------------------------------------------------------------- the eagle: Aethon's line, grown huge, a bronze collar and leg irons
function makeChainEagle() {
  const r = HORDE.aethon.make(), c = r.core, BR = '#8a7a4a', IR = '#5a5c64';
  const col = tcyl(c, .19, .21, .07, BR, 0, .1, .2, 8); col.rotation.x = 1.15;
  for (let i = 0; i < 3; i++) box(c, .035, .07, .035, IR, 0, -.02 - i * .07, .3 + (i % 2) * .02);
  for (const f of r.feet || []) { tcyl(f, .05, .05, .05, BR, 0, -.12, .02, 6); box(f, .025, .1, .025, IR, 0, -.2, -.04); }
  return r;
}
const eagleAnim = (r, dt, an) => { if (!(an.windup > 0)) an.windup = -1; HORDE.aethon.animate(r, dt, an); }; // (the horde's rigs read "no wind-up" as -1)

// ---------------------------------------------------------------- Prometheus' rock: three anchors, three chains
const AR = { c: { x: 0, z: -42 }, r: 17, at: [[-11, -40], [11, -40], [0, -50.5]], an: [], n: 0, live: -1, g: null };
const THR = [.7, .35, .08];
function resetAnchors(open) { AR.n = open ? 3 : 0; AR.live = -1; for (const A of AR.an) { A.chain.visible = !open; A.ring.visible = false; A.pin.position.y = open ? -.5 : 0; } }
function anchorLive(b, k) {
  const A = AR.an[k]; AR.live = k; b.shield = true; A.ring.visible = true; b.g.markTarget = A;
  b.g.fx.spawn(V3(A.x, TOP + 1.2, A.z), 18, { colors: ['#ffffff', '#ffe9a0', '#c8a070'], speed: 4, life: .7 }); b.g.S?.sfx('glyph'); b.g.onEagleAnchor?.(k, false);
}
function anchorOpen(b, k) {
  const A = AR.an[k], g = b.g; AR.live = -1; AR.n = k + 1; b.shield = false; A.ring.visible = false; A.chain.visible = false; A.pin.position.y = -.5; g.markTarget = null;
  g.fx.spawn(V3(A.x, TOP + 1, A.z), 30, { colors: ['#ffffff', '#ffe9a0', '#8a7a4a', '#5a5c64'], speed: 6, life: .9, gravity: 9, spread: 1.4 }); g.shake?.(.6); g.S?.sfx('door_lock'); g.S?.sfx('break');
  b.stun(k === 2 ? 2.2 : 3.4); g.onEagleAnchor?.(k, true);
}

function setup() {
  registerCBoss('c19_eagle', {
    name: L('נשר השלשלת', 'The Chain Eagle'), title: L('שומר השעות של פרומתאוס', "Keeper of Prometheus' hours"),
    make: makeChainEagle, animate: eagleAnim, flying: true, hover: .7, hp: 1250, dmg: 27, speed: 5, radius: 1.5, height: 1.5, hy: .9, scale: 2.7, keep: 4.2, color: '#5a4030', splash: ['#ffffff', '#c8a070', '#5a4030'],
    leash: { x: AR.c.x, z: AR.c.z, r: 13 }, yield: true, gap: 1, shieldColor: '#ffe9a0', shieldText: L('השלשלת מגינה עליו', 'The chain shields it'),
    phases: [
      { hp: 1, attacks: ['shear', 'talon'], hold: () => AR.n >= 1 },
      { hp: .7, attacks: ['shear', 'talon', 'fracture'], hold: () => AR.n >= 2 },
      { hp: .35, attacks: ['shear', 'talon', 'fracture', 'recall'], speed: 1.12 },
    ],
    attacks: {
      // Wing Shear: two lanes of iron feathers, one off each wing. Straight in front of the beak is the lee
      shear: { wind: 1.7, rec: 2, max: 16, mul: 1, sfxWind: 'storm_howl', sfxHit: 'whirl_spin', fx: ['#ffffff', '#c8a070', '#8a7a4a'],
        shapes: (b) => { const a = angTo(b.pos, b.g.player.pos); return [{ t: 'lane', len: 15, w: 2.7, a: a - .46 }, { t: 'lane', len: 15, w: 2.7, a: a + .46 }]; },
        end: (b) => { if (b.combo && !b.yielded && !b.dead) { b.combo = 0; b.begin('talon'); } } },
      // Talons of Iron: it comes down in the circle, then rakes the ground in front of it (a second, separate cue)
      talon: { wind: 1.6, rec: .5, min: 3, max: 40, weight: 1.4, shapes: [{ t: 'circle', r: 3.3, at: 'player', track: .55 }], mul: 1.2, sfxWind: 'pounce', sfxHit: 'quake_slam',
        strike: (b, A) => { const Q = A.shapes[0]; if (Q && !b.g.world.realm?.blocked?.(Q.x, Q.z)) { b.pos.x = Q.x; b.pos.z = Q.z; } },
        end: (b) => { if (!b.yielded && !b.dead) b.begin('rake'); } },
      rake: { wind: 1.15, rec: 2.5, shapes: [{ t: 'sector', r: 6, half: 1.25, track: .5 }], mul: 1, sfxWind: 'boss_hiss', sfxHit: 'tail_strike', vuln: 2.2 },
      // Cliff Fracture: slabs of the rock are outlined, then fall, one after another; walk out between the outlines
      fracture: { wind: 1, rec: 2.2, cd: 13, noHit: true, sfxWind: 'stone_grind', sfxHit: 'rumble', shapes: () => [],
        strike: (b) => {
          const p = b.g.player.pos, a0 = b.rnd() * Math.PI * 2;
          b.zone({ x: p.x, z: p.z, r: 2.6, delay: 2.5, mul: .9, color: '#b8c0c8', sfx: 'rock_land' });
          for (let i = 0; i < 4; i++) { const a = a0 + i * Math.PI / 2, x = p.x + Math.sin(a) * 6, z = p.z + Math.cos(a) * 6; if (Math.hypot(x - AR.c.x, z - AR.c.z) < AR.r - 1) b.zone({ x, z, r: 2.6, delay: 2.9 + i * .35, mul: .9, color: '#b8c0c8', sfx: 'rock_land' }); }
        } },
      // Eagle's Recall: the chain pulses in a ring round it (stand close in, or far out), then the shear, then the talons
      recall: { wind: 2.8, rec: .4, cd: 20, mul: 1.1, sfxWind: 'thunder_call', sfxHit: 'quake_wave', shapes: [{ t: 'ring', r0: 4, r1: 10 }], fx: ['#ffffff', '#ffe9a0', '#c8a070'],
        end: (b) => { if (!b.yielded && !b.dead) { b.combo = 1; b.begin('shear'); } } },
    },
    onUpdate(b) {
      if (AR.live < 0) { if (AR.n < 3 && b.hp <= b.maxHp * THR[AR.n]) anchorLive(b, AR.n); return; }
      const A = AR.an[AR.live], p = b.g.player.pos;
      if (Math.hypot(p.x - A.x, p.z - A.z) < 2.4) anchorOpen(b, AR.live);
    },
    onShieldHit: (b) => b.g.onEagleAnchor?.(AR.live, false),
    onYield: (b) => { b.shield = false; b.g.markTarget = null; },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 56, face: Math.PI }, trail: { x: 1.6, z: 43 }, shelf: { x: 2, z: 36 }, cairn: { x: 5.4, z: 34.2 },
  campIn: { x: -4.4, z: 19.5 }, camp: { x: -6, z: 14 }, fire: { x: -7.6, z: 14.6 }, pack: { x: -9.6, z: 12.2 }, sitV: { x: -6.2, z: 16 }, sitR: { x: -9.2, z: 13.4 },
  ledge: { x: 4, z: -8 }, spur: { x: 19, z: -13 }, stele: { x: 20.4, z: -13.6 }, pass: { x: .6, z: -20.5 }, wait: { x: 1.4, z: -21.5 },
  bossIn: { x: 0, z: -28.5 }, boss: { x: 0, z: -45 }, prom: { x: 0, z: -55.4 }, seeProm: { x: 0, z: -33 },
};
function stage() {
  return {
    name: L('ההר שבו הנהרות מתחילים', 'The Mountain where the Rivers Begin'), points: PT, music: 'omen', surface: 'stone', seed: 19, edge: 'drop', dropH: 15, height: hgt, margin: 18,
    shapes: [{ c: [0, 56], r: 6 }, { a: [0, 52], b: [2, 43], w: 3.2 }, { c: [2, 36], r: 8.5 }, { a: [0, 29], b: [-5, 20], w: 3.2 }, { c: [-6, 14], r: 8 }, { a: [-4, 7], b: [3, -2], w: 3.2 },
      { c: [4, -8], r: 8.5 }, { a: [10, -9], b: [16.5, -12], w: 2.6 }, { c: [19, -13], r: 4.2 }, { a: [2, -15], b: [0, -25], w: 3.4 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-4.4, -24.6], b: [4.4, -24.6], color: '#6a6250' } },
    sky: { sun: '#e6ecf4', sunI: .95, sky: '#b4c0cc', ground: '#4c5058', hemiI: 2.1, fog: '#a4aeba', night: 0, fogNear: 20, fogFar: 78 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .35 ? '#5a5e66' : h < .7 ? '#666a72' : h < .92 ? '#52565e' : '#c8ced6';
      if (z < -24.5) { // the rock: dark slab, bronze stains running from each anchor toward him
        const r = Math.hypot(x - AR.c.x, z - AR.c.z); if (r > AR.r - 1.1) return '#70747c';
        for (const a of AR.at) { const dx = PT.prom.x - a[0], dz = PT.prom.z - a[1], l2 = dx * dx + dz * dz, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); if (Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k) < .55) return '#8a7a56'; }
        return (Math.floor(x / 2.4) + Math.floor(z / 2.4)) & 1 ? '#868a92' : '#7e828a';
      }
      const snow = smooth(30, -20, z) * .5; // more snow the higher she climbs
      return h < snow ? (h < snow * .5 ? '#dfe4ea' : '#cfd5dc') : h < .6 ? '#8a8e94' : '#7c8088';
    },
    build(K) {
      const { P } = K, G1 = '#6a6e76', G2 = '#565a62', BR = '#8a7a4a', IR = '#5a5c64';
      // peaks out of the cloud: needles of rock that stand in the drop on every side (never under the camera's line to her)
      for (const [x, z, r, h] of [[-13, 58, 3, 13], [-16, 40, 4, 20], [-18, 22, 3.6, 24], [-21, 2, 4.4, 30], [-14, -12, 3.4, 26], [-25, -30, 5, 40], [-23, -54, 5, 44], [-9, -66, 4.6, 46], [10, -67, 5, 50], [24, -58, 4.4, 38],
        [14, 47, 2.6, 9], [15, 22, 2.4, 10], [27, -26, 3.2, 22], [26, -2, 2.8, 14]]) { const y = K.gy(x, z) - 12; K.cone(K.stat, r, h, K.R() < .5 ? G1 : G2, x, y + h / 2, z, 5).rotation.y = K.R() * 3; K.cone(K.stat, r * .34, h * .22, '#d8dde4', x, y + h * .89, z, 5); }
      // the foot of the trail and the shelf: a dead pine, the cairn the courier died under
      K.tree(-3.6, 58.6, .9, '#4a5a4a', '#3a2e26'); K.rock(4, 59, .9, G1); K.rock(-5.6, 39.6, 1.2, G2); K.rock(8.4, 40.4, 1, G1);
      K.prop(P.makeCairn(2), PT.cairn.x + 1.5, PT.cairn.z - .8, -1.1, .8);
      { const c = K.tcyl(K.stat, .1, .1, .5, '#b8823a', PT.cairn.x, K.gy(PT.cairn.x, PT.cairn.z) + .12, PT.cairn.z, 8); c.rotation.z = Math.PI / 2; c.rotation.y = .6; } // the bronze cylinder
      // the camp: an overhang, a fire ring, two bedrolls a little apart
      K.box(K.stat, 7, .8, 3.4, G2, -9.6, K.gy(-9.6, 10.4) + 3.3, 10.4).rotation.z = -.12; K.rock(-12.6, 10.6, 1.9, G1); K.rock(-6.6, 8.4, 1.5, G2); K.rock(-13.2, 15.4, 1.2, G1);
      K.prop(P.makeCampfire(), PT.fire.x, PT.fire.z);
      K.slab(-5.6, 16.4, 1.7, .7, .1, '#7a6a50', .5); K.slab(-9.9, 12.9, 1.7, .7, .1, '#6a7280', -.4); K.crate(PT.pack.x - .8, PT.pack.z - .5, .26, '#6a5238');
      // the ledge and its spur: old iron in the rock, a stele half buried in scree
      for (const [x, z] of [[9, -3.4], [-2.4, -11.4], [8.6, -13.6]]) K.rock(x, z, 1 + K.R() * .5, K.R() < .5 ? G1 : G2);
      for (const [x, z] of [[-1, -3.4], [7.2, -1.6]]) { K.tcyl(K.stat, .06, .08, 1.5, IR, x, K.gy(x, z) + .7, z, 5).rotation.z = .2; K.tcyl(K.stat, .16, .16, .05, IR, x + .14, K.gy(x, z) + 1.4, z, 7).rotation.x = Math.PI / 2; }
      K.prop(P.makeStele(5), PT.stele.x + .9, PT.stele.z - .4, -1.2); K.rock(21.4, -10.6, .7, G1);
      K.brazier(-3.2, -17.6, '#cfe0ff', { stand: IR }); K.brazier(3.4, -22.4, '#cfe0ff', { stand: IR });
      // Prometheus' rock: the slab he hangs on, the old iron round it, the rim
      const py = TOP;
      K.box(K.stat, 7.5, 9.5, 2.6, G2, 0, py + 4.2, -58.6).rotation.x = -.14; K.box(K.stat, 4, 6, 2.4, G1, -4.6, py + 2.6, -58.2).rotation.z = .16; K.box(K.stat, 3.6, 5, 2.4, G1, 4.8, py + 2.2, -58.3).rotation.z = -.2;
      K.box(K.stat, 5.6, .5, 2.2, '#7a7e86', 0, py + .25, -56.2); K.boxCol(0, -58, 6.5, 1.6);
      for (const s of [-1, 1]) { K.tcyl(K.stat, .16, .16, .12, BR, s * 1.5, py + 3.4, -57.2, 8).rotation.x = Math.PI / 2; K.box(K.stat, .07, .07, 1.5, IR, s * 1.15, py + 2.9, -56.5).rotation.set(.5, s * .5, 0); }
      for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .28) continue; K.rock(AR.c.x + Math.sin(a) * (AR.r + .1), AR.c.z + Math.cos(a) * (AR.r + .1), .7 + K.R() * .5, K.R() < .5 ? G1 : G2); }
      for (const [x, z] of [[-12, -30.5], [12, -30.5], [-13, -52], [13, -52]]) K.brazier(x, z, '#d8e6ff', { stand: IR, r: 14 });
      // the anchors: a bronze stake with a lock plate, its chain up to the slab, a ring that lights when it is the one to open
      AR.an = AR.at.map(([x, z], i) => {
        K.tcyl(K.stat, .7, .9, .4, '#5e6068', x, py + .2, z, 8); K.tcyl(K.stat, .16, .2, 1.5, BR, x, py + 1.05, z, 6); K.box(K.stat, .5, .5, .14, '#a8925a', x, py + 1.2, z + .2); K.circ(x, z, .5);
        const pin = K.dyn(x, 0, z); tcyl(pin, .06, .06, .7, '#d8c070', 0, py + 1.9, 0, 5); box(pin, .3, .08, .08, '#d8c070', 0, py + 2.2, 0); K.P.bake(pin);
        const tx = i === 2 ? 0 : Math.sign(x) * 1.5, ty = py + (i === 2 ? .9 : 3.3), tz = i === 2 ? -55.6 : -57.1, dx = tx - x, dy = ty - (py + 1.7), dz = tz - z, len = Math.hypot(dx, dy, dz);
        const chain = K.dyn(x, py + 1.7, z); chain.rotation.order = 'YXZ'; chain.rotation.y = Math.atan2(dx, dz); chain.rotation.x = -Math.asin(dy / len);
        const n = Math.round(len / .55); for (let k = 0; k < n; k++) box(chain, k % 2 ? .13 : .06, k % 2 ? .06 : .13, .44, k % 3 ? IR : '#6e7078', 0, 0, (k + .5) * len / n);
        K.P.bake(chain);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 28), new THREE.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: .8, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, py + .12, z); ring.visible = false; K.root.add(ring);
        return { x, z, pin, chain, ring };
      });
      // the seal: the light that stays where the chains were (c19_end)
      { const m = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.5, 32), new THREE.MeshBasicMaterial({ color: '#fff6d0', transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide })); m.position.set(PT.prom.x, py + 1.7, PT.prom.z + .1); m.visible = false; K.root.add(m); AR.seal = m; }
      K.tick((dt, tt) => { if (AR.live >= 0) AR.an[AR.live].ring.scale.setScalar(1 + Math.sin(tt * 8) * .08); if (AR.seal.visible) AR.seal.rotation.z = tt * .5; });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C, R = st.realm;
  if (!AR.gateUp) { AR.gateUp = true; for (const c of st.gates.arena.grp.children) c.position.y += TOP; } // (the kit's gate is built at height 0: ours stands on the rock)
  resetAnchors(done('c19_boss')); AR.seal.visible = done('c19_end');
  const put = (n, x, z, look) => { n.pos.set(x, R.ground(x, z), z); if (look) S.face(n, look); };
  const roye = C.follower('rain', makeRain());
  const prom = C.npc('c19_prom', makePrometheus(), PT.prom, 0); prom.rig.root.scale.setScalar(1.25);
  const lv = (o = 0) => C.lv(o);
  // (a main step never completes while an optional errand is running: the errand's fight may carry her across the step's mark)
  const reach = async (pt, r, o) => { for (;;) { await C.reach(pt, r, o); if (!C.busy) return; await S.until(() => !C.busy); } };

  // ---- the foot of the trail
  await C.beat('c19_ascent', async () => {
    await C.scene(async () => {
      C.shot(PT.trail, 9, 7, 16, 1.1); C.card();
      await S.wait(3.4);
      await S.talk([
        ['none', L('מזרחה מהמישור האדום, במקום שבו הנהרות מתחילים, עומד הר ששום דבר לא צומח עליו. הרוח יורדת ממנו כמו משהו שנשפך.', 'East of the red plain, where the rivers begin, stands a mountain nothing grows on. The wind comes down it like something being poured.')],
        ['rain', L('חלמתי על השביל הזה מאתיים שנה. בחלום אני אף פעם לא עובר את האבן הראשונה.', "I have dreamed this path for two hundred years. In the dream I never get past the first stone.")],
        ['V', L('עברת אותה עכשיו.', "You're past it now.")],
        ['rain', L('הוא שם למעלה. אני מרגיש את האש נוטה אליו. כאילו היא זוכרת מאיזו יד היא יצאה.', "He's up there. I can feel the fire leaning toward him. As if it remembers whose hand it left.")],
      ]);
    });
    await reach(PT.trail, 3.5, L('עלי בשביל במעלה ההר', 'Climb the trail up the mountain'));
    await S.say('V', L('נשרים. מהגזע שלו. הם שומרים על השביל.', 'Eagles. Of its line. They keep the trail.'));
    await C.fight([{ type: 'aethon', at: PT.shelf, dx: -2, dz: 3, level: lv() }, { type: 'aethon', at: PT.shelf, dx: 3, dz: 1, level: lv() }, { type: 'stoneborn', at: PT.shelf, dx: 0, dz: -3, level: lv(), delay: 1 }]);
  });

  // ---- the shelf: the order under the cairn
  await C.beat('c19_order', async () => {
    C.checkpoint('shelf');
    await C.use(PT.cairn, L('לפתוח את גליל הארד', 'Open the bronze cylinder'), L('משהו מבריק מתחת לגל האבנים', 'Something shines under the cairn'));
    await C.scene(async () => {
      put(roye, PT.cairn.x - 1.6, PT.cairn.z + 1.8, PT.cairn); S.face(p, PT.cairn);
      C.shot(PT.cairn, 3.2, 2.6, 4.6, 1.4); S.music('fate');
      await S.talk([
        ['none', L('מתחת לאבנים, גליל של שליח. אותה יציקה כמו הגליל שהיה בחזה של כלב הארד. בפנים, חצי גיליון. החותם שלם.', "Under the stones, a courier's cylinder. The same casting as the one in the bronze hound's chest. Inside, half a sheet. The seal is whole.")],
        ['none', L('״בצו הכס. אל הסוכנת Val, מן האצטדיון שבאולימפיה, שאומנה על חשבון הכס לרדוף אחרי מה שבורח.״', '"BY ORDER OF THE THRONE. To the operative VAL, of the stadium at Olympia, trained at the throne\'s expense to run down what runs."')],
        ['none', L('״אתרי את גנב האש. הוא חי בין בני התמותה בשם של דייג. מסרי אותו חי.״', '"LOCATE THE THIEF OF THE FIRE. HE LIVES AMONG MORTALS UNDER A FISHERMAN\'S NAME. DELIVER HIM LIVING."')],
        ['none', L('ובשוליים, בכתב יד אחר, מאוחר יותר: ״היא מצאה אותו. היא הפסיקה לדווח. היד חזרה ריקה.״', 'And in the margin, in another hand, later: "She found him. She stopped reporting. The hand returned empty."')],
        ['none', L('Roye קורא מעבר לכתף שלה. הוא קורא את זה פעמיים.', 'Roye reads it over her shoulder. He reads it twice.')],
        ...(C.flag('hand_letter') ? [['rain', L('״היד.״ המכתב שהרמס הראה לנו. הוא היה ממוען אלייך.', '"The Hand." The letter Hermes showed us. It was addressed to you.')]] : []),
        ['rain', L('Val?', 'Val?')],
      ]);
      await g.fade(1, 1.4);
      await S.talk([
        ['none', L('אצטדיון עם שחר, לפני שנים. ילדה רצה לבדה את המסלול הארוך, ואיש עם לוח שעווה סופר. הוא אף פעם לא אומר ״יפה״. הוא אומר ״שוב״.', 'A stadium at dawn, years ago. A girl runs the long track alone, and a man with a wax tablet counts. He never says "good". He says "again".')],
        ['none', L('לימדו אותה לקרוא שביל, חדר, פנים. אמרו לה שיש גנב, ושהעולם קר יותר בגללו.', 'They taught her to read a trail, a room, a face. They told her there was a thief, and that the world was colder because of him.')],
        ['none', L('ואחר כך כפר דייגים. איש שמתקן רשת ושר בזיוף. היא עקבה אחריו חודש כדי להיות בטוחה. בסוף החודש היא הייתה בטוחה בדבר אחר.', 'And then a fishing village. A man mending a net and singing out of tune. She watched him for a month, to be sure. By the end of the month she was sure of something else.')],
      ]);
      await g.fade(0, 1.4);
      await S.talk([
        ['V', L('זה נכון.', "It's true.")],
        ['V', L('אמרתי לך: לפני הסלע. רציתי לבחור את השעה בעצמי. היא בחרה את עצמה.', 'I told you: before the rock. I meant to choose the hour myself. It chose itself.')],
        ['V', L('לא כאן. יש מחסה למעלה. אני אספר לך הכול, ואז תחליט אם אתה ממשיך לעלות איתי.', "Not here. There is shelter higher up. I'll tell you all of it, and then you decide whether you go on climbing with me.")],
        ['none', L('הוא לא עונה. הוא מקפל את חצי הגיליון ומחזיר לה אותו.', 'He does not answer. He folds the half sheet and hands it back to her.')],
      ]);
    });
  });

  // ---- the walk to the camp, and what she tells him there
  await C.beat('c19_confess', async () => {
    C.checkpoint('shelf'); roye.gap = 5.5;
    await reach(PT.campIn, 3.2, L('עלי אל המחסה. הוא הולך כמה צעדים מאחור', 'Climb to the shelter. He walks a few steps further back'));
    await C.scene(async () => {
      await g.fade(1, .8);
      await g.teleport(PT.sitV.x, PT.sitV.z); S.face(p, PT.sitR); put(roye, PT.sitR.x, PT.sitR.z, PT.sitV);
      C.shot(PT.fire, 5, 3, 6.5, 50); S.music('fate'); await g.fade(0, 1.2);
      await S.talk([
        ['none', L('מתחת לבליטת סלע, מדורה קטנה. Val מדליקה אותה. Roye עומד מהצד השני.', 'Under an overhang of rock, a small fire. Val lights it. Roye stands on the other side.')],
        ['V', L('שלחו אותי למצוא אותך. אימנו אותי לזה מאז שהייתי ילדה. הייתי טובה בזה. הכי טובה שהייתה להם.', 'I was sent to find you. They trained me for it from when I was a child. I was good at it. The best they had.')],
        ['V', L('מצאתי אותך בתוך חודש. הדיווח היה כתוב. נשאתי אותו בחגורה עונה שלמה.', 'I found you inside a month. The report was written. I carried it in my belt for a whole season.')],
        ['rain', L('והלילה שבו לקחו אותי?', 'And the night they took me?')],
        ['V', L('לא אני שלחתי אותם. אבל ידעתי מה אני כשהתחתנו, וידעתי שהם לא מאבדים דברים. נתתי לך לישון ליד סכנה שלא אמרתי לך את שמה.', "I did not send them. But I knew what I was when we married, and I knew they don't lose things. I let you sleep beside a danger I never named to you.")],
        ['V', L('אמרתי לעצמי שאם אהיה מהירה מספיק, זה לא ישנה. הייתי מהירה. זה שינה.', 'I told myself that if I was fast enough it would not matter. I was fast. It mattered.')],
        ['V', L('שלחו אותי למצוא אותך. נשארתי כי אהבתי אותך. שני הדברים נכונים.', 'I was sent to find you. I stayed because I loved you. Both are true.')],
        ['V', L('אני לא יכולה להגיד לך שהשתיקה שלי לא עלתה לך בכלום. אני לא יודעת כמה היא עלתה.', "I can't tell you my silence cost you nothing. I don't know what it cost.")],
        ['rain', L('שלוש שנים. כל בוקר ראית אותי מתקן את הרשת הזאת.', 'Three years. Every morning you watched me mend that net.')],
        ['rain', L('השיר. בחתונה. את בחרת אותו, או הם?', 'The song. At the wedding. Did you choose it, or did they?')],
        ['V', L('אני. הוא היה שלי. נתתי אותו לשייט כדי להגיע אליך, ועכשיו אני לא יכולה אפילו לזמזם אותו כדי להוכיח.', "I did. It was mine. I gave it to the ferryman to reach you, and now I can't even hum it to prove that.")],
        ['rain', L('אני צריך... תני לי עד שהאש תרד.', 'I need... give me until the fire burns down.')],
        ['none', L('הוא יושב מעבר לאש. Val לא מתקרבת. הרבה זמן רק הרוח מדברת.', 'He sits down across the fire. Val does not move closer. For a long time only the wind talks.')],
      ]);
      await g.fade(1, 1.6); await S.wait(1.2); await g.fade(0, 1.6);
      await S.talk([
        ['rain', L('גם אני שיקרתי לך. שלוש שנים, ולא אמרתי של מי אני בן. את הסתרת מי שלח אותך. אני הסתרתי את מי השארתי תלוי במקומי.', "I lied to you too. Three years, and I never said whose son I am. You hid who sent you. I hid who I had left hanging in my place.")],
        ['rain', L('אני לא אומר שזה אותו דבר. ואני לא אומר שסלחתי. אני עוד לא יודע מה זה.', "I'm not saying it is the same. And I'm not saying it is forgiven. I don't know yet what it is.")],
        ['rain', L('אבל אבא שלי שם למעלה. ואני מעדיף לטפס עם מי שסיפרה לי את הדבר הכי גרוע, מאשר עם כל אחד שלא.', "But my father is up there. And I would rather climb with someone who has told me the worst thing than with anyone who hasn't.")],
        ['V', L('זה יותר ממה שהייתי מבקשת.', "That's more than I would have asked for.")],
        ['rain', L('אני יודע. בגלל זה.', "I know. That's why.")],
      ]);
    });
    roye.gap = 3.6; C.flag('val_past_revealed', 1);
  });

  // ---- optional: the letter she wrote and never gave him
  C.side('c19_q1', { at: PT.pack, label: L('המכתב שלא נשלח', 'The Letter Never Sent'), cond: () => done('c19_confess'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.pack, 3, 2.4, 4.4); S.face(p, PT.pack);
      await S.talk([
        ['none', L('בתחתית התרמיל שלה, מקופל קטן: מכתב שכתבה בחורף שאחרי החתונה, ולא נתנה לו.', 'At the bottom of her pack, folded small: a letter she wrote the winter after the wedding, and never gave him.')],
        ['none', L('״Roye. יש בי דבר שהיה לפניך. אני מחכה ליום שבו יהיה לי זול יותר לספר. נראה לי שהיום הזה לא יבוא, ושזה מגיע לי.״', '"Roye. There is a thing in me that came before you. I keep waiting for a day when telling you will cost me less. I think that day is not coming, and that I have earned that."')],
        ['none', L('״מה שנשלחתי בשבילו ומה שנשארתי בשבילו הם לא אותו דבר. תן לי להראות לך את ההבדל כל החיים שלי.״', '"What I was sent for and what I stayed for are not the same thing. Let me show you the difference for the rest of my life."')],
        ['none', L('היא מושיטה לו אותו. הוא קורא לאט, מקפל אותו בחזרה לאותם קפלים, ושם אותו בתוך הבגד, על החזה.', 'She holds it out to him. He reads slowly, folds it back along the same folds, and puts it inside his tunic, against his chest.')],
        ['rain', L('״כל החיים שלי.״ כתבת את זה לפני שידעת כמה זה.', '"For the rest of my life." You wrote that before you knew how long that was.')],
      ]);
    });
    C.flag('letter_read', 1);
  } });

  // ---- the ledge: the last of the trail
  await C.beat('c19_climb', async () => {
    C.checkpoint('camp'); roye.gap = 3.6;
    await reach(PT.ledge, 5, L('המשיכי לעלות אל הסלע', 'Climb on toward the rock'));
    await C.fight([{ type: 'stoneborn', at: PT.ledge, dx: 2, dz: -2, level: lv() }, { type: 'aethon', at: PT.ledge, dx: -3, dz: -1, level: lv() }, { type: 'aethon', at: PT.ledge, dx: 3, dz: 3, level: lv(), delay: .8 }, { type: 'stoneborn', at: PT.ledge, dx: -2, dz: -4, level: lv(), delay: 1.4 }]);
    C.checkpoint('ledge');
    await reach(PT.pass, 3.2, L('הסלע של פרומתאוס מעבר למעבר', "Prometheus' rock lies beyond the pass"));
    await C.fight([{ type: 'aethon', at: PT.pass, dx: -1.5, dz: 2, level: lv() }, { type: 'aethon', at: PT.pass, dx: 1.5, dz: 3, level: lv() }, { type: 'stoneborn', at: PT.pass, dx: 0, dz: 5, level: lv(1), delay: 1 }]);
    S.toast(L('<b>מפתח הנפחייה</b> פותח עוגנים של ברזל. כשעוגן מהבהב, <b>לכי אליו</b>.', 'The <b>forge key</b> opens anchors of iron. When an anchor flashes, <b>walk to it</b>.'), 8000);
  });

  // ---- optional: the scrap of the old sentence on the spur
  C.side('c19_q2', { at: PT.stele, label: L('שמו של האב', "The Father's Name"), cond: () => done('c19_confess') && !done('c19_end'), run: async () => {
    await C.scene(async () => {
      put(roye, PT.spur.x - .6, PT.spur.z + 1.6, PT.stele);
      C.shot(PT.stele, -3.2, 2.6, 4.4); S.face(p, PT.stele);
      await S.talk([
        ['none', L('מצבה חצי קבורה בחצץ. שבר מגזר הדין הישן, כמו שנחקק ביום שבו נכבל. שם אחד נמחק באזמל, ומעליו נחקק ״פרומתאוס״.', 'A stele half buried in scree. A piece of the old sentence, as it was cut on the day he was bound. One name has been chiselled out, and PROMETHEUS cut above it.')],
        ['none', L('מתחת למחיקה עוד אפשר לקרוא שם קצר יותר.', 'Under the chiselling a shorter name can still be read.')],
        ['rain', L('הוא מחק את השם שלי ביד שלו, לפני שכבלו אותו. תראי. אפשר לראות איפה האזמל החליק.', "He cut my name out with his own hand, before they bound him. Look. You can see where the chisel slipped.")],
        ['rain', L('הוא אף פעם לא היה טוב עם כלים. בשביל זה היה הפייסטוס.', 'He was never any good with tools. That was what Hephaestus was for.')],
        ['none', L('Roye מרים שבר אבן בגודל של כף יד, עם חצי מהשם שלו עליו, ושם אותו בחגורה.', 'Roye picks up a shard of the stone the size of a palm, with half his name on it, and puts it in his belt.')],
      ]);
    });
    C.flag('father_name', 1);
  } });

  // ---- the rock
  await C.beat('c19_rock', async () => {
    C.checkpoint('ledge');
    await reach(PT.bossIn, 3.4, L('עלי אל הסלע', 'Go up onto the rock'));
    await C.scene(async () => {
      await g.teleport(PT.seeProm.x - .8, PT.seeProm.z); p.facing = Math.PI; put(roye, PT.seeProm.x + 1, PT.seeProm.z + .6, PT.prom);
      C.shot({ x: PT.prom.x, z: PT.prom.z, y: 2.2 }, 5, 3.4, 12, 1.1); S.music('temple');
      await S.talk([
        ['none', L('על הסלע הגבוה ביותר תלוי אדם בין שלוש שלשלאות. גדול מאדם, ורזה ממה שאל אמור להיות.', 'On the highest rock a man hangs between three chains. Larger than a man, and thinner than a god should be.')],
        ['c19_prom', L('גידלת זקן.', 'You grew a beard.')],
        ['rain', L('אבא.', 'Father.')],
        ['c19_prom', L('לא היית אמור לבוא לכאן, Roye. זה היה כל ההסדר.', 'You were not to come here, Roye. That was the whole of the arrangement.')],
        ['c19_prom', L('לקחתי את האשמה כי היית הבן שלי. הייתי לוקח אותה שוב הערב, אילו נתנו לי לבחור שוב.', 'I took the blame because you were my son. I would take it again this evening, if they let me choose again.')],
        ['rain', L('אף פעם לא שאלת אותי. ואף פעם לא אמרת מה זה עלה לך.', 'You never asked me. And you never once said what it cost you.')],
        ['c19_prom', L('כבד ליום. הוא צומח בחזרה. בנים לא.', 'A liver a day. It grows back. Sons do not.')],
        ['none', L('הוא מביט ב-Val. הוא מביט בה הרבה זמן.', 'He looks at Val. He looks at her for a long time.')],
        ['c19_prom', L('ואת זאת שהם שלחו. ראיתי את השם שלך על לוח.', 'And you are the one they sent. I have seen your name on a tablet.')],
        ['V', L('לא מסרתי אותו.', 'I did not deliver him.')],
        ['c19_prom', L('לא. הבאת אותו בעצמך, בדרך אחרת. אני עוד לא יודע אם להודות לך.', "No. You brought him yourself, another way. I don't know yet whether to thank you.")],
        ['V', L('המפתח של הפייסטוס פותח את שלושת העוגנים. לא את החותם.', "Hephaestus' key opens the three anchors. Not the seal.")],
        ['c19_prom', L('שלושה עוגנים של ברזל וחותם אחד של חוק. הברזל שלכם. החוק שלו.', 'Three anchors of iron and one seal of law. The iron is yours. The law is his.')],
        ['none', L('צל עובר על הסלע. פרומתאוס לא מרים את הראש. הוא מכיר את השעה.', 'A shadow crosses the rock. Prometheus does not look up. He knows the hour.')],
        ['c19_prom', L('הנה מי ששומר על השעות. היזהרו ממנו. הוא לא יודע שהוא אכזרי.', 'Here is the one who keeps the hours. Mind it. It does not know that it is cruel.')],
      ]);
    });
    C.flag('prometheus_found', 1);
  });

  // ---- the Chain Eagle
  let b = null;
  if (!done('c19_boss')) {
    C.checkpoint('ledge');
    resetAnchors(false); st.gate('arena', false); roye.hold = true; put(roye, PT.wait.x, PT.wait.z, PT.boss);
    if (p.pos.z > -26) { S.objective(L('עלי אל הסלע', 'Go up onto the rock')); g.markTarget = PT.bossIn; await S.until(() => p.pos.z < -26.5 && !p.dead && !C.busy); g.markTarget = null; S.objective(null); }
    let told = 0;
    g.onEagleAnchor = (k, opened) => {
      if (opened) S.toast(k < 2 ? L('העוגן נפתח והשלשלת נפלה. <b>הנשר המום</b>: עכשיו!', 'The anchor is open and the chain has fallen. <b>The eagle is stunned</b>: now!') : L('העוגן האחרון נפתח. <b>סיימי את זה</b>.', 'The last anchor is open. <b>Finish it</b>.'), 5000);
      else if (!(told & (1 << k))) { told |= 1 << k; S.toast(L('אור השלשלת <b>מגן על הנשר</b>. סובבי את מפתח הנפחייה ב<b>עוגן המהבהב</b>.', "The chain's light <b>shields the eagle</b>. Turn the forge key in the <b>flashing anchor</b>."), 7000); }
    };
    b = await C.boss({
      type: 'c19_eagle', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 13 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => resetAnchors(false),
      hint: L('ב<b>גזירת הכנפיים</b> עמדי ישר מול המקור, בין שני הפסים. כשהוא חסין, <b>לכי אל העוגן המהבהב</b>.', 'In the <b>wing shear</b> stand straight in front of the beak, between the two lanes. When it is immune, <b>walk to the flashing anchor</b>.'),
      intro: async (bb) => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2.4 }, 5, 3.6, 9, 1.2);
        await S.talk([
          ['none', L('הנשר יורד על הסלע. טבעת ארד על הצוואר שלו, וחוליות ברזל על הרגליים. גם הוא כבול למקום הזה.', 'The eagle comes down on the rock. A bronze collar on its neck, iron links on its legs. It too is chained to this place.')],
          ['V', L('Roye, תישאר ליד המעבר. אם אני נופלת, אתה לא בא.', "Roye, stay by the pass. If I fall, you don't come.")],
          ['rain', L('אני לא מבטיח את זה.', "I'm not promising that.")],
        ]);
        bb.say(L('שומר השעות', 'Keeper of the hours'), 'miss'); S.sfx('boss_roar'); await S.wait(.8);
        S.toast(L('<b>שלושה עוגנים</b> מחזיקים את פרומתאוס. בסוף כל שלב עוגן אחד מהבהב: לכי אליו.', '<b>Three anchors</b> hold Prometheus. At the end of each stage one anchor flashes: walk to it.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>הסלע נסדק:</b> לוחות מסומנים נופלים זה אחרי זה. צאי מביניהם.', '<b>The cliff fractures:</b> outlined slabs fall one after another. Walk out between them.')
        : L('<b>קריאת הנשר:</b> טבעת סביבו (עמדי קרוב או רחוק), אחריה הכנפיים, ואחריהן הטפרים.', "<b>The eagle's recall:</b> a ring round it (stand close in or far out), then the wings, then the talons."), 7000),
    });
    g.onEagleAnchor = null; g.markTarget = null;
    C.story.done.add('c19_boss'); g.autosave();
  }
  roye.hold = false; resetAnchors(true);

  // ---- the iron opens; the law does not
  await C.beat('c19_end', async () => {
    await C.scene(async () => {
      await g.teleport(-1.2, -51.6); S.face(p, PT.prom); put(roye, 1.3, -52.4, PT.prom);
      C.shot({ x: PT.prom.x, z: PT.prom.z, y: 2 }, 4.4, 3, 8.5, 1.3); S.music('fate');
      if (b) { // driven off: it climbs into the cloud and is gone
        let t = 0; const h0 = b.hover; g.updaters.push({ fn: (dt) => { t += dt; b.hover = h0 + t * t * 3; b.pos.z += dt * 5; b.pos.x += dt * 3; b.anim.moving = true; if (t > 3.2) { try { b.dispose(); } catch (e) { /* */ } g.enemies = g.enemies.filter((e) => e !== b); return false; } return true; } });
      }
      await S.talk([
        ['none', L('הנשר מתרומם, כבד, ונעלם בענן. הוא לא חוזר. אין לו יותר אל מה.', 'The eagle lifts, heavily, and is gone into the cloud. It does not come back. It has nothing left to come back to.')],
        ['none', L('השלשלאות נופלות מפרקי הידיים שלו. לנשימה אחת פרומתאוס עומד על הרגליים של עצמו.', 'The chains fall from his wrists. For one breath Prometheus stands on his own feet.')],
      ]);
      AR.seal.visible = true; S.sfx('glyph'); g.flash?.(.5, '#fff6d0');
      await S.talk([
        ['none', L('ואז האור שרץ בתוך השלשלאות נשאר במקום שבו הן היו. הוא מתהדק.', 'Then the light that ran inside the chains stays where the chains were. It tightens.')],
        ['c19_prom', L('הנה זה. הברזל היה רק כדי שיהיה לי על מה להסתכל.', 'Ah. There it is. The iron was only so that I would have something to look at.')],
      ]);
      S.sfx('thunder', { far: true }); S.music('omen');
      await S.talk([
        ['c19_zeus', L('מפתח למנעול. ילדים חכמים. אבל אני לא כבלתי אותו במנעול. כבלתי אותו בגזר דין.', 'A key for a lock. Clever children. But I did not bind him with a lock. I bound him with a sentence.')],
        ['c19_zeus', L('גזר דין מרצה מי שהשם שלו עליו, או מי שהרוויח אותו. הביאו לי את הגנב, או השאירו לי את הטיטאן.', 'A sentence is served by the one it names, or by the one who earned it. Bring me the thief, or leave me the titan.')],
        ['c19_zeus', L('אני על הפסגה. לא קשה למצוא אותי.', 'I am on the summit. I am not hard to find.')],
        ['none', L('האור רץ במעלה ההר כמו פתיל, עד הפסגה, ונשאר שם, בוער לבן.', 'The light runs up the mountain like a fuse, to the summit, and stays there, burning white.')],
      ]);
      if (done('c19_q2')) await S.talk([
        ['none', L('Roye מוציא מהחגורה את שבר האבן ומניח אותו בכף היד של אבא שלו.', "Roye takes the shard of stone from his belt and lays it in his father's palm.")],
        ['rain', L('מחקת את השם שלי.', 'You cut my name out.')],
        ['c19_prom', L('מחקתי אותו מהאבן. מכל מקום אחר לא הצלחתי.', 'I cut it out of the stone. I never managed to cut it out of anything else.')],
      ]);
      await S.talk([
        ['rain', L('״מי שהרוויח אותו.״ יש עליו שם, והשם אף פעם לא היה שלו.', '"The one who earned it." It has a name on it, and the name was never his.')],
        ['rain', L('הלוחות של אתנה אמרו את זה. רק מי שעשה יכול לקחת את זה על עצמו. מרצונו. אף אחד לא יכול לעשות את זה בשבילי.', "Athena's tablets said it. Only the one who did it can take it up. Freely. Nobody can do it for me.")],
        ['V', L('Roye.', 'Roye.')],
        ['rain', L('אני לא מחליט. אני רק אומר שאני יודע של מי זה.', "I'm not deciding. I'm only saying I know whose it is.")],
        ['V', L('אז אל תחליט לבד. לא הלילה. לא בלי שאני בחדר. את זה אתה חייב לי, ואני חייבת לך יותר.', "Then don't decide alone. Not tonight. Not without me in the room. You owe me that, and I owe you worse.")],
        ['rain', L('לא לבד.', 'Not alone.')],
        ['c19_prom', L('רדו אל המדף ותישנו. שניכם. חיכיתי מאתיים שנה. אני יכול להחזיק עוד לילה.', 'Go down to the ledge and sleep. Both of you. I have waited two hundred years. I can keep one more night.')],
        ['c19_prom', L('זה הלילה הראשון שלא יפתחו אותי בו. תנו לי ליהנות ממנו.', 'It is the first night I will not be cut open. Let me enjoy it.')],
      ]);
      C.flag('eagle_defeated', 1); C.flag('physical_chains_open', 1); C.flag('prometheus_found', 1); C.flag('val_past_revealed', 1);
      S.music(null); await g.fade(1, 2.2);
      await S.say('none', L('אף אחד לא אומר עוד מילה. על הפסגה האור הלבן לא כבה.', 'Nobody says another word. On the summit the white light does not go out.'));
      await S.wait(1.5);
    });
  });
}

export default { n: 19, title: L('היד שחזרה ריקה', 'The Hand That Returned Empty'), setup, stage, run };
