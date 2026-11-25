// Chapter 14: Wisdom Has a Price (Roy 25.11, campaign package CH14). The first morning under open sky: from here Roye walks
// with Val (C.follower; he never fights). A letter from Deucalion sends them to Athena's archive on the hill, where the
// original sentence is kept: the named living offender may take the unpaid debt on himself, only freely; the sentence is one
// and the dead cannot pay it; a titan can endure it, Roye cannot. Athena neither blesses nor bars their road: her bronze
// sentinel tests one thing, whether they can change a plan.
// Stage: the hill camp, the olive road, the archive forecourt, the reading hall and the sealed hall, the west stacks, the
// practice room, the sentinel's court (arena, two levers).
// Boss: ATHENA'S BRONZE SENTINEL (yields). Phase 1 Shield Thesis (shield up: blows from the front glance off; flank it or
// pull a lever) + Spear Answer (two thrusts with a pause); phase 2 Counter Lesson (three blows running from the same side
// and it announces a counter to that side; change sides or pull a lever, which also resets what it has learned); phase 3
// Owl Survey (two of three sectors struck, the third is safe) + Revised Thesis (shield up, then a late thrust).
// Beats: c14_camp c14_road c14_melia c14_sentence c14_athena c14_practice c14_boss c14_end.
// Optional: c14_q1 (Melia: The Missing Clause), c14_q2 (The Campfire Promise).
// Flags set: cf_sentence_rules_known, cf_forge_route_needed, cf_missing_clause, cf_campfire_memory (1 the nets, 2 the
// lanterns, 3 the storm: for the last goodbye in chapter 20). Read (optional): cf_clasp_returned (ch13), cf_flood_ledger (ch13).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone, makeRain } from '../models.js';
import { addOutline } from '../render.js';
import { makeAthena, makeScholar } from '../cast.js';
import { batchRig } from '../rigbatch.js';
import { registerCBoss } from './cboss.js';
import { V3, off, angOf } from './stage.js';

NAMES.athena ||= { n: { he: 'אתנה', en: 'Athena' }, c: '#c8d8f0' };
NAMES.melia ||= { n: { he: 'מליה', en: 'Melia' }, c: '#d8c890' };
NAMES.c14_sentinel = { n: { he: 'זקיף הארד', en: 'The Bronze Sentinel' }, c: '#e0b060' };

// ---------------------------------------------------------------- the sentinel: a bronze hoplite twice a man's height, owl eyes, a round shield, a long spear
function makeSentinel() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.position.y = .62;
  const B = '#b88a48', B2 = '#8a6430', D = '#3e3226', BL = '#3a5a8a', EYE = '#9fe8ff';
  box(body, .46, .5, .28, B, 0, .3, 0); box(body, .5, .16, .3, B2, 0, .6, 0); box(body, .36, .12, .25, D, 0, .0, 0); // cuirass, collar, waist
  for (let i = 0; i < 5; i++) box(body, .1, .2, .04, i % 2 ? B2 : B, (i - 2) * .1, -.14, .13); // the skirt of plates
  for (let i = 0; i < 5; i++) box(body, .1, .2, .04, i % 2 ? B : B2, (i - 2) * .1, -.14, -.13);
  ball(body, .07, EYE, 0, .36, .15, 0, { basic: true, noShadow: true }); // the lamp in its chest
  const head = new THREE.Group(); body.add(head); head.position.set(0, .78, 0);
  ball(head, .17, B, 0, .05, 0, 1); box(head, .2, .2, .06, B2, 0, .0, .14); box(head, .04, .2, .1, B, 0, .02, .17); // helm, face plate, nose guard
  for (const s of [-1, 1]) { ball(head, .04, EYE, s * .07, .07, .16, 0, { basic: true, noShadow: true }); box(head, .05, .16, .14, B2, s * .14, -.04, .06); }
  for (let i = 0; i < 5; i++) box(head, .05, .16 - Math.abs(i - 2) * .02, .09, BL, 0, .27, .12 - i * .08); // the crest
  const mk = (x) => { const g = new THREE.Group(); body.add(g); g.position.set(x, .56, 0); return g; };
  const shArm = mk(-.31), spArm = mk(.31);
  for (const [A, s] of [[shArm, -1], [spArm, 1]]) { ball(A, .12, B2, 0, 0, 0, 1); tcyl(A, .07, .06, .32, B, 0, -.2, 0, 6); tcyl(A, .065, .055, .26, B2, 0, -.47, .02, 6); ball(A, .065, D, 0, -.62, .03, 0); void s; }
  // the shield: a round bronze face with an owl on it
  const sh = new THREE.Group(); shArm.add(sh); sh.position.set(-.06, -.46, .14);
  const disc = tcyl(sh, .36, .36, .05, B, 0, 0, 0, 12); disc.rotation.x = Math.PI / 2; const rim = tcyl(sh, .4, .4, .03, B2, 0, 0, -.02, 12); rim.rotation.x = Math.PI / 2;
  ball(sh, .1, BL, 0, .02, .04, 0); for (const s of [-1, 1]) { ball(sh, .045, EYE, s * .06, .07, .1, 0, { basic: true, noShadow: true }); cone(sh, .04, .12, BL, s * .09, .17, .05, 4); }
  cone(sh, .03, .08, B2, 0, -.02, .12, 4).rotation.x = Math.PI / 2;
  // the spear, upright in the right hand
  const spear = new THREE.Group(); spArm.add(spear); spear.position.set(0, -.62, .04);
  tcyl(spear, .022, .022, 1.9, D, 0, .5, 0, 5); cone(spear, .06, .3, '#e8e0c8', 0, 1.6, 0, 4); cone(spear, .035, .12, B2, 0, -.5, 0, 4).rotation.x = Math.PI;
  const legs = [];
  for (const s of [-1, 1]) { const g = new THREE.Group(); body.add(g); g.position.set(s * .13, -.06, 0); tcyl(g, .085, .07, .3, B, 0, -.16, 0, 6); ball(g, .075, D, 0, -.31, 0, 0); tcyl(g, .07, .06, .26, B2, 0, -.44, 0, 6); box(g, .12, .06, .2, D, 0, -.59, .04); legs.push(g); }
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  return { root, body, head, shArm, spArm, legs, phase: 0, t: 0, s: { scale: 1 } };
}
// its own small animation (no allocations): the walk, the spear cocked and thrust, the shield up in its stance, the kneel when it yields
function animSentinel(r, dt, st, b) {
  const k = 1 - Math.exp(-dt * 12), up = HS.shield > 0, dn = b && b.yielded;
  r.t += dt; if (st.moving) r.phase += dt * 6 * (st.speed || 1);
  const sw = st.moving ? Math.sin(r.phase) * .5 : 0;
  r.legs[0].rotation.x += (sw - r.legs[0].rotation.x) * k; r.legs[1].rotation.x += (-sw - r.legs[1].rotation.x) * k;
  const sp = dn ? .3 : st.windup > 0 ? .7 : st.attackT >= 0 ? -1.45 * (1 - st.attackT * .8) : -.08;
  r.spArm.rotation.x += (sp - r.spArm.rotation.x) * k;
  r.shArm.rotation.x += ((dn ? .1 : up ? -1.25 : -.4) - r.shArm.rotation.x) * k;
  r.body.position.y += ((dn ? .4 : .62 + (st.moving ? Math.abs(Math.sin(r.phase)) * .03 : 0)) - r.body.position.y) * k;
  r.body.rotation.x += ((dn ? .3 : st.windup > 0 ? -.08 : 0) - r.body.rotation.x) * k;
  r.head.rotation.y = dn ? 0 : Math.sin(r.t * .9) * .25; r.head.rotation.x = dn ? .5 : 0;
}

// ---------------------------------------------------------------- the court: what the sentinel has learned, the levers
const AR = { c: { x: 20, z: -44 }, r: 14 };
const LEVERS = [{ x: 9.4, z: -44 }, { x: 30.6, z: -44 }];
const HS = { shield: 0, side: -1, n: 0, t0: 0, last: 0, pending: -1, lever: -1, leverCd: 0, marks: [], sayT: 0, told: 0 };
const TAU = Math.PI * 2;
const merged = (r) => { batchRig(r); return r; }; // (merged from the first frame, not when the camera first finds them)
function resetCourt() { HS.shield = 0; HS.side = -1; HS.n = 0; HS.pending = -1; HS.lever = -1; HS.leverCd = 0; for (const m of HS.marks) m.visible = true; }
function setup() {
  registerCBoss('c14_sentinel', {
    name: L('זקיף הארד של אתנה', "Athena's Bronze Sentinel"), title: L('לומד את מי שנלחם בו', 'It learns whoever fights it'),
    make: makeSentinel, animate: animSentinel, hp: 1400, dmg: 26, speed: 3.2, radius: 1.1, height: 1.35, scale: 2.2, keep: 3.8, color: '#b88a48', splash: ['#ffffff', '#9fe8ff', '#b88a48'],
    leash: { x: AR.c.x, z: AR.c.z, r: 10 }, yield: true, gap: 1.05, firstWait: 2.2, shieldColor: '#9fe8ff',
    phases: [
      { hp: 1, attacks: ['thesis', 'answer'] },
      { hp: .7, attacks: ['thesis', 'answer', 'counter'] },
      { hp: .35, attacks: ['thesis', 'answer', 'counter', 'owl', 'revised'], speed: 1.1 },
    ],
    attacks: {
      // Shield Thesis: the shield comes up for a while and a bash sweeps its front; her blows from the front glance off, the flanks are open
      thesis: { wind: 1.2, rec: 2.4, max: 7, cd: 7, shapes: [{ t: 'sector', r: 5.2, half: 1.15, track: .5 }], mul: .9, sfxWind: 'clang', sfxHit: 'hit_bash',
        begin: (b) => { HS.shield = 6; b.say(L('תזת המגן', 'Shield thesis'), 'miss'); } },
      // Spear Answer: two thrusts with a pause between them
      answer: { wind: 1.5, rec: .55, min: 2.5, max: 30, weight: 2, shapes: [{ t: 'lane', len: 13, w: 2, track: .6 }], mul: 1.1, end: (b) => { if (!b.yielded) b.begin('answer2'); } },
      answer2: { wind: 1, rec: 2, shapes: [{ t: 'lane', len: 13, w: 2, track: .75 }], mul: 1.1, vuln: 1.6 },
      // Counter Lesson: it has seen the same side three times and answers that side; change sides, or pull a lever
      counter: { wind: 1.9, rec: 2.5, weight: 60, can: () => HS.pending >= 0, shapes: () => [{ t: 'sector', r: 7, half: 1.4, back: HS.pending === 1 }], mul: 1.25, sfxWind: 'glyph',
        begin: (b) => { b.say(HS.pending ? L('לקח: מאחור!', 'Lesson: behind!') : L('לקח: מלפנים!', 'Lesson: in front!')); },
        strike: () => { HS.pending = -1; HS.n = 0; } },
      // Owl Survey: two of the three sectors round it are struck; stand in the third
      owl: { wind: 2.1, rec: 2, cd: 11, mul: 1.1, sfxWind: 'caw', shapes: (b) => { const a = b.rnd() * TAU; return [{ t: 'sector', a, r: 17, half: 1 }, { t: 'sector', a: a + TAU / 3, r: 17, half: 1 }]; },
        begin: (b) => { b.say(L('מבט הינשוף', 'Owl survey'), 'miss'); } },
      // Revised Thesis: the shield comes up, and the thrust comes late
      revised: { wind: 2, rec: 3, cd: 9, min: 2.5, max: 30, shapes: [{ t: 'lane', len: 14, w: 2.2, track: .8 }], mul: 1.2, vuln: 2, sfxWind: 'clang',
        begin: (b) => { HS.shield = 3.6; b.say(L('תזה מתוקנת', 'Revised thesis'), 'miss'); } },
    },
    onUpdate(b, dt) {
      if (HS.shield > 0) HS.shield -= dt;
      if (HS.leverCd > 0 && (HS.leverCd -= dt) <= 0) for (const m of HS.marks) m.visible = true;
      if (HS.lever >= 0) { // a lever pulled: the shield drops, what it learned is wiped, it stands open
        HS.lever = -1; HS.shield = 0; HS.pending = -1; HS.n = 0; HS.side = -1; HS.leverCd = 10; for (const m of HS.marks) m.visible = false;
        b.g.S.sfx('door_stone'); b.stun(2.4);
      }
    },
    onDamage(b, amount) {
      const p = b.g.player.pos, now = b.g.time; let d = Math.abs(Math.atan2(p.x - b.pos.x, p.z - b.pos.z) - b.facing) % TAU; if (d > Math.PI) d = TAU - d;
      const side = d < 1.25 ? 0 : 1, cn = b.act && b.act.id === 'counter';
      if (b.phase >= 1 && HS.pending < 0 && !cn && !(b.stunT > 0) && now - HS.last > .45) {
        HS.last = now;
        if (side === HS.side && now - HS.t0 < 8) HS.n++; else { HS.side = side; HS.n = 1; HS.t0 = now; }
        if (HS.n >= 3) { HS.pending = side; HS.n = 0; }
      }
      let k = 1;
      if (HS.shield > 0 && side === 0) { k = .12; if (now > HS.sayT) { HS.sayT = now + 2.5; b.say(L('המגן! מהצד!', 'The shield! Flank it!'), 'miss'); b.g.S.sfx('clang'); } }
      if (cn && !b.act.struck && side === HS.pending) k *= .5;
      return k;
    },
    onYield: () => { HS.shield = 0; HS.pending = -1; },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 1.5, z: 52, face: Math.PI }, fire: { x: -1.6, z: 50.4 }, royeSit: { x: -3.2, z: 51.4 }, letter: { x: 3.4, z: 48.2 },
  bend: { x: -6, z: 30 }, court: { x: 0, z: 12 }, melia: { x: -3, z: 9 }, door: { x: 0, z: 3.2 },
  stacks: { x: -21.5, z: 7 }, frag1: { x: -24.6, z: 9.4 }, frag2: { x: -20.2, z: 3.4 },
  hallIn: { x: 0, z: -3 }, sealed: { x: 0, z: -14 }, tab1: { x: -4.4, z: -17 }, tab2: { x: 0, z: -19.6 }, tab3: { x: 4.4, z: -17 }, athena: { x: 0, z: -12.4 },
  practice: { x: 20, z: -20 }, plever: { x: 22.8, z: -22.4 }, wait: { x: 18.4, z: -22.6 },
  bossIn: { x: 20, z: -33 }, boss: { x: 20, z: -47 }, seat: { x: 20, z: -56.6 }, way: { x: 20, z: -31.4 },
};
function leverPost(K, x, z) {
  K.box(K.stat, .7, .5, .7, '#b8b0a0', x, .25, z); K.box(K.stat, .1, 1, .1, '#8a6430', x, 1, z).rotation.z = .35; K.ball(K.stat, .13, '#3a5a8a', x - .34, 1.46, z, 0); K.circ(x, z, .55);
}
function stage() {
  return {
    name: L('הארכיון של אתנה', "Athena's Archive"), points: PT, music: 'temple', surface: 'stone', seed: 14, edge: 'cliff', rim: 2.2,
    shapes: [{ c: [0, 50], r: 6.5 }, { a: [0, 45], b: [-6, 30], w: 2.6 }, { a: [-6, 30], b: [0, 19], w: 2.6 }, { c: [0, 11], r: 9 },
      { a: [-8, 10], b: [-17, 8], w: 2.5 }, { c: [-21.5, 7], r: 5.6 }, { a: [0, 3], b: [0, -8], w: 3.6 }, { c: [0, -15], r: 7.6 },
      { a: [6.5, -15.5], b: [15.5, -19], w: 2.5 }, { c: [20, -20], r: 5.2 }, { a: [20, -24], b: [20, -31], w: 2.8 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { seal: { a: [-3.8, 2.4], b: [3.8, 2.4], color: '#8a6430', closed: true }, arena: { a: [17, -28], b: [23, -28], color: '#8a6430' } },
    sky: { sun: '#fff0d0', sunI: 1.05, sky: '#b0cce8', ground: '#7a7a5c', hemiI: 1.75, fog: '#cfe0ea', night: 0, fogNear: 34, fogFar: 120 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .35 ? '#7e8c4e' : h < .7 ? '#8a9656' : '#74824a'; // the hill: olive grass
      if (z > 17.5) { if (z > 43) return h < .5 ? '#9a9a62' : '#a4a068'; return h < .5 ? '#c2b08a' : '#b8a680'; } // the camp's turf, the dust road
      const ra = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (ra < AR.r + .3) return ra > AR.r - 1 ? '#b88a48' : ra < 2 ? '#3a5a8a' : (Math.floor(ra / 2.4) & 1) ? '#c4b99c' : '#a89e84'; // the court: white rings, a bronze rim, a blue heart
      if (d > -.5) return '#9a927c';
      if (Math.hypot(x, z + 15) < 7.6) return (Math.floor(Math.atan2(x, z + 15) * 3.82) & 1) ? '#bfb498' : '#a0967e'; // the sealed hall: a wheel of pale wedges
      return (Math.floor(x / 1.7) + Math.floor(z / 1.7)) & 1 ? '#c2b89e' : '#a69c84';
    },
    build(K) {
      const P = K.P, M = '#d6ceb8', M2 = '#b8b09a', SH = '#7a5a3a';
      // the hill camp: a tent, a fire, olives, the stone where the letter lies
      K.prop(P.makeTent(2), 4.2, 52.6, -.9); K.prop(P.makeCampfire(), PT.fire.x, PT.fire.z);
      K.tree(-4.8, 46.6, 1.1, '#6e8448', '#4a3e2e'); K.tree(5.4, 46.2, .9, '#768a4c', '#4a3e2e'); K.tree(-3.4, 54.8, 1, '#6e8448', '#4a3e2e');
      K.rock(PT.letter.x + .9, PT.letter.z - .4, .55, '#a8a290'); K.box(K.stat, .34, .04, .26, '#d8c890', PT.letter.x + .9, .46, PT.letter.z - .4).rotation.y = .5;
      K.tree(-8.2, 36, 1, '#768a4c', '#4a3e2e'); K.tree(-3.6, 27.4, .9, '#6e8448', '#4a3e2e'); K.tree(-7.6, 24.6, 1.1, '#768a4c', '#4a3e2e'); K.rock(-4.2, 38.6, .5, '#a8a290');
      // the forecourt: a colonnade, the owl, benches, the bronze door of the reading hall
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) K.column(s * (4 + i * 1.9), 4.6 + i * 1.5, 5, M, { r: .42 });
      K.prop(P.makeOwlIdol(), 6.2, 14.6, -2.4); K.prop(P.makeBench(2), -6.4, 15, 2); K.prop(P.makeStele(3), 5.4, 8.8, -.6);
      K.box(K.stat, 9.4, .6, 1, M2, 0, 5.3, 3.3); K.box(K.stat, 10.2, .25, 1.3, M, 0, 5.72, 3.3);
      // the reading hall: shelves of tablets down both walls
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = .4 - i * 2.4; K.box(K.stat, .5, 2.6, 1.9, SH, s * 3.2, 1.3, z).castShadow = true; for (let j = 0; j < 3; j++) K.box(K.stat, .56, .08, 1.7, j % 2 ? '#d8c890' : '#c8b47a', s * 3.2, .6 + j * .8, z); K.boxCol(s * 3.2, z, .3, 1); }
      // the west stacks: fallen shelves, loose tablets
      for (const [x, z, r] of [[-25.4, 5.2, .4], [-19.4, 10.6, 1.9], [-23.8, 11.2, 2.6]]) { const m = K.box(K.stat, .5, 2.4, 1.9, SH, x, 1.2, z); m.rotation.y = r; m.castShadow = true; K.circ(x, z, .9); }
      const fl = K.box(K.stat, .5, 2.4, 1.9, SH, -17.8, .3, 4.8); fl.rotation.set(0, .7, 1.45);
      for (const f of [PT.frag1, PT.frag2]) K.box(K.stat, .4, .05, .3, '#d8c890', f.x + .4, .03, f.z + .3).rotation.y = f.x;
      // the sealed hall: three tablets of the sentence on plinths, a ring of columns
      for (const t of [PT.tab1, PT.tab2, PT.tab3]) { const a = Math.atan2(t.x, t.z + 15), x = t.x + Math.sin(a) * 1.2, z = t.z + Math.cos(a) * 1.2; K.box(K.stat, 1.1, .9, .7, M2, x, .45, z).rotation.y = a; const m = K.box(K.stat, .9, 1.5, .14, '#9a8a6a', x, 1.65, z); m.rotation.y = a; m.castShadow = true; K.circ(x, z, .7); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26; if (Math.cos(a) > .8 || (Math.sin(a) > .75 && Math.abs(Math.cos(a)) < .5)) continue; K.column(Math.sin(a) * 7, -15 + Math.cos(a) * 7, 5.5, M, { r: .4 }); }
      // the practice room: a lever on its block, two worn target posts
      leverPost(K, PT.plever.x + .9, PT.plever.z - .5); for (const [x, z] of [[16.6, -17.4], [23.2, -17]]) { K.tcyl(K.stat, .16, .2, 1.7, SH, x, .85, z, 6); K.box(K.stat, .7, .7, .12, '#b88a48', x, 1.5, z); K.circ(x, z, .3); }
      // the sentinel's court: a low wall of white blocks on the far side, the two levers, Athena's dais, banners of her blue
      for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, sx = Math.sin(a), cz = Math.cos(a); if (sx + cz > .35 || (Math.abs(sx) < .24 && cz > 0)) continue; K.box(K.stat, .8, 1.1 + (i % 2) * .3, 3.2, i % 2 ? M : M2, AR.c.x + sx * (AR.r - .4), .6, AR.c.z + cz * (AR.r - .4)).rotation.y = a + 1.571; }
      for (const l of LEVERS) leverPost(K, l.x, l.z);
      HS.marks = LEVERS.map((l) => { const m = new THREE.Mesh(new THREE.RingGeometry(.9, 1.2, 24), new THREE.MeshBasicMaterial({ color: '#3a7ad8', transparent: true, opacity: .8, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(l.x, .1, l.z); K.root.add(m); return m; });
      K.slab(PT.seat.x, PT.seat.z - .3, 4.4, 2.6, .4, M); for (const s of [-1, 1]) { K.column(PT.seat.x + s * 2.6, PT.seat.z - .4, 6, M, { r: .45 }); K.box(K.stat, .08, 2.6, 1, '#3a5a8a', PT.seat.x + s * 2.6, 4.2, PT.seat.z + .5); }
      K.brazier(13.4, -34.6, '#ffd890'); K.brazier(26.6, -34.6, '#ffd890');
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const roye = C.follower('rain', merged(makeRain()));
  const park = (pt, look) => { roye.hold = true; roye.pos.x = pt.x; roye.pos.z = pt.z; roye.pos.y = st.realm.ground(pt.x, pt.z); S.face(roye, look || p.pos); };
  const melia = C.npc('melia', merged(makeScholar(7)), PT.melia, angOf(PT.melia, PT.court));
  if (done('c14_melia')) st.gate('seal', false);

  // ---- the first morning under open sky
  await C.beat('c14_camp', async () => {
    park(PT.royeSit, PT.fire);
    await C.scene(async () => {
      C.shot({ x: -1, z: 51, y: 1.2 }, 5, 3.4, 7.5, 1.2); C.card();
      await S.wait(3.2); S.face(p, roye.pos);
      await S.talk([
        ['none', L('בוקר ראשון תחת שמיים פתוחים. מדורה על גבעה, אוהל אחד, ושני אנשים שלומדים מחדש לשבת זה ליד זה.', 'A first morning under open sky. A fire on a hill, one tent, and two people learning again how to sit side by side.')],
        ['rain', L('ישנתי. באמת ישנתי. מאתיים שנה לא ישנתי בלי להקשיב למים.', 'I slept. Truly slept. In two hundred years I have not slept without listening for water.')],
        ['V', L('נחרת.', 'You snored.')],
        ['rain', L('אלים זקנים נוחרים. אמרתי לך את זה כבר מזמן.', 'Old gods snore. I told you that a long time ago.')],
        ['V', L('כדי להוריד את אבא שלך מהסלע צריך יותר מלהב. צריך לדעת מה בדיוק כובל אותו.', 'To take your father off that rock we need more than a blade. We need to know exactly what binds him.')],
        ['rain', L('שלשלת של הפייסטוס, וגזר דין של זאוס. את השלשלת ראיתי. את גזר הדין אף פעם לא נתנו לי לקרוא.', "A chain of Hephaestus's, and a sentence of Zeus's. The chain I have seen. The sentence they never let me read.")],
        ['none', L('על האבן שליד האוהל מונח לוח שעווה חתום. אתמול בלילה הוא לא היה שם.', 'On the stone by the tent lies a sealed wax tablet. Last night it was not there.')],
      ]);
    });
    roye.hold = false;
    await C.use(PT.letter, L('לקרוא את הלוח', 'Read the tablet'), L('קראי את הלוח שעל האבן', 'Read the tablet on the stone'));
    await C.scene(async () => {
      C.shot(PT.letter, 3.4, 2.6, 5);
      await S.talk([
        ['none', L('"החוק שכבל את אבא שמור בארכיון של אתנה, בעיר שעל הגבעה. בקשו את גזר הדין המקורי. לא העתק."', '"The law that bound Father is kept in Athena\'s archive, in the city on the hill. Ask for the original sentence. Not a copy."')],
        ['none', L('"העתקתי אותו אלף פעמים ואף פעם לא קראתי מה באמת כתוב בו. ד."', '"I copied it a thousand times and never read what it truly says. D."')],
        ['rain', L('הוא שלח מכתב, ולא בא בעצמו. זו הפעם הראשונה שאחי שואל רשות להיות חלק ממשהו.', 'He sent a letter, and did not come himself. It is the first time my brother has asked leave to be part of anything.')],
        ['V', L('אז הולכים לקרוא. במקור.', 'Then we go and read. The original.')],
      ]);
    });
  });

  // ---- optional: the campfire promise (a memory for the last goodbye)
  C.side('c14_q2', { at: PT.fire, label: L('הבטחת המדורה', 'The Campfire Promise'), cond: () => done('c14_camp'), run: async () => {
    await C.scene(async () => {
      C.shot({ x: -1, z: 51, y: 1.2 }, 4, 2.8, 6); S.face(p, roye.pos);
      await S.say('rain', L('לפני שנלך. תזכירי לי משהו אחד מהבית. משהו קטן. אני רוצה לקחת אותו איתי לדרך.', 'Before we go. Remind me of one thing from home. A small thing. I want to carry it on the road.'));
      const k = await S.choose('V', L('מה היא בוחרת לזכור?', 'What does she choose to remember?'), [L('הרשתות שתיקן על המפתן', 'The nets he mended on the doorstep'), L('הפנסים בחצר', 'The lanterns in the yard'), L('ליל הסערה', 'The night of the storm')]);
      await S.talk(k === 0 ? [
        ['V', L('ישבת על המפתן ותיקנת רשתות שלא היו קרועות. רק כדי שאראה אותך כשאני חוזרת מהשוק.', 'You sat on the doorstep mending nets that were not torn. Only so I would see you when I came back from market.')],
        ['rain', L('הן היו קרועות מאוד. במקומות שלא רואים.', 'They were badly torn. In places that do not show.')],
      ] : k === 1 ? [
        ['V', L('כל ערב ביקשת שאדליק את הפנסים. אמרת שרק אז זה נראה כמו בית.', 'Every evening you asked me to light the lanterns. You said only then did it look like a home.')],
        ['rain', L('זה היה תירוץ. רציתי לראות את הפנים שלך באור הזה.', 'That was an excuse. I wanted to see your face in that light.')],
      ] : [
        ['V', L('בליל הסערה החזקת את הגג בידיים עד הבוקר, ואמרת לי שזו רק רוח.', 'On the night of the storm you held the roof up with your hands till morning, and told me it was only wind.')],
        ['rain', L('זו הייתה רק רוח. הרבה מאוד רוח.', 'It was only wind. A very great deal of wind.')],
      ]);
      await S.say('rain', L('זהו. את זה אני לוקח. מבטיח לא לאבד.', "That one. That one I take with me. I promise not to lose it."));
      C.flag('campfire_memory', k + 1);
    });
  } });

  // ---- the olive road
  await C.beat('c14_road', async () => {
    await C.reach(PT.bend, 3.5, L('לכו בדרך הזיתים אל העיר שעל הגבעה', 'Take the olive road to the city on the hill'));
    await S.talk([
      ['rain', L('את הולכת מהר.', 'You walk fast.')],
      ['V', L('אתה הולך לאט.', 'You walk slowly.')],
      ['rain', L('יש לי מאתיים שנה של הליכה לאט. תני לי שבוע.', 'I have two hundred years of walking slowly. Give me a week.')],
    ]);
    await C.reach(PT.court, 4, L('היכנסו אל חצר הארכיון', "Enter the archive's forecourt"));
  });

  // ---- Melia, and the shelf nobody asks for
  await C.beat('c14_melia', async () => {
    C.checkpoint('court');
    await C.use(PT.melia, L('לדבר עם הארכיונאית', 'Speak to the archivist'), L('דברי עם הארכיונאית', 'Speak to the archivist'));
    await C.scene(async () => {
      C.shot(PT.melia, 3.6, 2.8, 5.4); S.face(p, PT.melia); S.face(melia, p.pos);
      await S.talk([
        ['melia', L('הארכיון של אתנה פתוח לכל מי שיודע מה הוא מחפש. רוב האנשים לא יודעים.', "Athena's archive is open to anyone who knows what they are looking for. Most people do not.")],
        ['V', L('גזר הדין המקורי של פרומתאוס. לא העתק.', 'The original sentence of Prometheus. Not a copy.')],
        ['melia', L('מליה. אני מסדרת את המדף הזה כל חיי, ואף אחד לא ביקש אותו. והיום באים שניים.', 'Melia. I have kept that shelf in order all my life, and no one has asked for it. And today come two.')],
        ['melia', L('ואחד מהם נראה כמו מי שכבר יודע מה כתוב שם.', 'And one of them looks like a man who already knows what it says.')],
        ['rain', L('אני יודע מה סיפרו לי שכתוב שם. זה לא אותו דבר.', 'I know what I was told it says. That is not the same.')],
        ['melia', L('זו התשובה הנכונה היחידה בבניין הזה. אפתח לכם את אולם הקריאה.', 'That is the only right answer in this building. I will open the reading hall for you.')],
        ['melia', L('אבל שומרי המדפים עשויים אבן, והם סופרים צעדים של זרים. את האולם החתום תצטרכו להרוויח.', 'But the shelf wardens are made of stone, and they count the steps of strangers. The sealed hall you will have to earn.')],
      ]);
      st.gate('seal', false);
    });
  });

  // ---- optional: the two broken tablets
  C.side('c14_q1', { at: PT.melia, label: L('מליה: הסעיף החסר', 'Melia: The Missing Clause'), cond: () => done('c14_melia'), run: async () => {
    await C.scene(async () => { await S.talk([
      ['melia', L('שני לוחות מהתיק הזה נשברו כשמדף נפל באגף המערבי. אני לא יכולה לעזוב את הדלת.', 'Two tablets from that file broke when a shelf came down in the west stacks. I cannot leave the door.')],
      ['melia', L('אם תביאי לי את השברים, אדביק אותם. חוק שחסר בו סעיף הוא שקר מנומס.', 'Bring me the pieces and I will mend them. A law with a clause missing is a polite lie.')],
    ]); });
    await C.use(PT.frag1, L('לאסוף את שבר הלוח', 'Pick up the tablet piece'), L('מצאי את שני השברים באגף המערבי', 'Find the two pieces in the west stacks'));
    await S.say('none', L('שבר חרס, ועליו חצי שורה: "...ואין הסכמה אלא זו שניתנה בלי איום ובלי שוחד."', 'A clay shard with half a line on it: "...and no consent stands but one given without threat and without bribe."'));
    await C.use(PT.frag2, L('לאסוף את שבר הלוח', 'Pick up the tablet piece'), L('מצאי את השבר השני', 'Find the second piece'));
    await S.say('none', L('שבר שני: "...ומה שנפרע, נפרע. אין השבה, ואין ערעור של חיים על מתים."', 'A second shard: "...and what is paid, is paid. There is no return, and no appeal of the living over the dead."'));
    await C.use(PT.melia, L('לתת למליה את השברים', 'Give Melia the pieces'), L('החזירי את השברים למליה', 'Bring the pieces back to Melia'));
    await C.scene(async () => {
      C.shot(PT.melia, 3.4, 2.6, 5); S.face(p, PT.melia);
      await S.talk([
        ['melia', L('הסכמה בלי איום. ואין השבה. שני הסעיפים שכולם מעדיפים לשכוח.', 'Consent without threat. And no return. The two clauses everyone prefers to forget.')],
        ['melia', L('האחד שומר על מי שבוחר. השני שומר על העולם ממי שמתחרט.', 'The one protects whoever chooses. The other protects the world from whoever regrets.')],
        ['V', L('תודה, מליה. הייתי מעדיפה שהשני יישאר שבור.', 'Thank you, Melia. I would rather the second had stayed broken.')],
      ]);
    });
    C.flag('missing_clause', 1);
  } });

  // ---- the reading hall and the sealed hall: the original sentence
  await C.beat('c14_sentence', async () => {
    C.checkpoint('court'); st.gate('seal', false);
    await C.reach(PT.hallIn, 3, L('עברו באולם הקריאה אל האולם החתום', 'Go through the reading hall to the sealed hall'));
    await S.say('rain', L('הפסלים. הם זזים. Val, אני מאחורייך.', 'The statues. They are moving. Val, I am behind you.'));
    const l = C.lv(0);
    await C.fight([{ type: 'stoneSoldier', at: PT.hallIn, dx: -1.6, dz: -2.4, level: l }, { type: 'stoneSoldier', at: PT.hallIn, dx: 1.6, dz: -2.4, level: l }, { type: 'stoneSoldier', at: PT.hallIn, dx: 0, dz: 2.6, level: l, delay: 1.2 }]); // (the shelf wardens step down between the shelves)
    C.checkpoint('hallIn');
    const read = async (pt, he, en) => { await C.use(pt, L('לקרוא את הלוח', 'Read the tablet'), L('קראו את שלושת לוחות גזר הדין', 'Read the three tablets of the sentence')); await C.scene(async () => { C.shot(pt, 3, 2.6, 4.6); await S.say('none', L(he, en)); }); };
    await read(PT.tab1, '"העבריין הנקוב בשמו, בעודו חי, רשאי לשאת בחוב שלא נפרע. רק מרצונו החופשי. כפייה מבטלת את ההעברה."', '"THE OFFENDER NAMED, WHILE HE LIVES, MAY BEAR THE UNPAID DEBT. ONLY OF HIS OWN FREE WILL. COERCION VOIDS THE TRANSFER."');
    await read(PT.tab2, '"גזר הדין אחד הוא. אין לשכפל אותו, אין לחלק אותו, ומת אינו יכול לפרוע אותו."', '"THE SENTENCE IS ONE. IT MAY NOT BE COPIED, NOR DIVIDED, NOR PAID BY THE DEAD."');
    await read(PT.tab3, '"הטיטאן יעמוד בעונש המשיב. בן תמותה, או מי שחי כאחד, לא יעמוד בו: קבלת יתרת החוב תסיים את חייו."', '"THE TITAN CAN ENDURE THE RESTORING PUNISHMENT. A MORTAL, OR ONE WHO HAS LIVED AS ONE, CANNOT: TO ACCEPT THE REMAINING DEBT WILL END HIS LIFE."');
    await C.scene(async () => {
      C.shot({ x: p.pos.x, z: p.pos.z, y: 1.3 }, 3.6, 2.6, 5.6, 1.2); S.face(roye, p.pos); S.face(p, roye.pos); S.music('fate');
      await S.talk([
        ['V', L('Roye. תקרא שוב את השלישי.', 'Roye. Read the third one again.')],
        ['rain', L('אני לא צריך. "העבריין הנקוב בשמו". זה לא אבא. זה אף פעם לא היה אבא.', 'I do not need to. "The offender named." That is not Father. It never was Father.')],
        ['V', L('זה אומר שאם תיקח את זה על עצמך, אתה מת.', 'It says that if you take this on yourself, you die.')],
        ['rain', L('זה אומר שיש דלת. וזה אומר כמה היא עולה.', 'It says there is a door. And it says what the door costs.')],
        ['V', L('לא הלכתי עד קצה העולם התחתון כדי למצוא דרך חדשה לאבד אותך.', 'I did not walk to the bottom of the Underworld to find a new way of losing you.')],
        ['rain', L('לא החלטתי שום דבר. אבל אני לא אעמיד פנים שלא קראתי.', 'I have decided nothing. But I will not pretend I did not read it.')],
      ]);
    });
    C.flag('sentence_rules_known', 1);
  });

  // ---- Athena
  let ath = null;
  const seatAthena = (pt) => { C.removeNpc('athena'); ath = C.npc('athena', merged(makeAthena()), pt, 0); return ath; };
  await C.beat('c14_athena', async () => {
    C.checkpoint('hallIn');
    await C.scene(async () => {
      S.flash(.7, '#dfeaff'); S.sfx('magic'); seatAthena(PT.athena); S.face(ath, p.pos);
      C.shot({ x: PT.athena.x, z: PT.athena.z, y: 1.6 }, 4, 2.8, 6.4, 1.3); S.face(p, PT.athena); S.face(roye, PT.athena);
      await S.wait(2.4);
      await S.talk([
        ['none', L('האור באולם משתנה, כמו כשמישהו פותח תריס. בין הלוחות עומדת אישה בשריון, וינשוף על כתפה.', 'The light in the hall changes, as when someone opens a shutter. Between the tablets stands a woman in armour, an owl on her shoulder.')],
        ['athena', L('ביקשתם דלת. קראו את המחיר שחרוט במשקוף שלה.', 'You ask for a door. Read the price carved into its frame.')],
        ['rain', L('אני קורא אותו מאתיים שנה.', 'I have been reading it for two hundred years.')],
        ['athena', L('אז אתה יודע עליו יותר מרוב האלים שחתמו עליו.', 'Then you know more of it than most of the gods who signed it.')],
        ['V', L('את יכולה לבטל אותו?', 'Can you undo it?')],
        ['athena', L('אני יכולה לומר לכם מה נכון. חותם של שליט אפשר לפתוח. אבל גזר הדין נשאר, גם אחרי שהשליט מנוצח.', "I can tell you what is true. A ruler's seal can be opened. But the sentence remains, even after the ruler is beaten.")],
        ['athena', L('אינני מברכת את הדרך שלכם, ואינני חוסמת אותה. אני בוחנת דבר אחד: אם אתם יודעים לשנות תוכנית.', 'I do not bless your road, and I do not bar it. I test one thing: whether you can change a plan.')],
        ['athena', L('הזקיף שלי לומד את מי שנלחם בו. מי שחוזר על אותה תשובה, מפסיד לה. בואו אל החצר.', 'My sentinel learns whoever fights it. Whoever repeats the same answer loses to it. Come to the court.')],
      ]);
      S.flash(.6, '#dfeaff'); C.removeNpc('athena'); ath = null;
    });
  });

  // ---- the practice room: the lever
  await C.beat('c14_practice', async () => {
    C.checkpoint('sealed');
    await C.reach(PT.practice, 3.5, L('לכו אל חצר הזקיף, דרך חדר האימונים', "Go to the sentinel's court, through the practice room"));
    await C.use(PT.plever, L('למשוך בידית', 'Pull the lever'), L('נסי את הידית שבחדר האימונים', 'Try the lever in the practice room'));
    S.sfx('door_stone');
    await C.scene(async () => {
      C.shot(PT.plever, 3.4, 2.8, 5);
      await S.talk([
        ['none', L('הידית יורדת, ועל הקיר נדלקים שני סמלים: מגן, וחנית. כשהיא עולה בחזרה, שניהם כבים.', 'The lever goes down, and two signs light on the wall: a shield, and a spear. When it comes back up, both go dark.')],
        ['rain', L('זה מאפס אותו. כל מה שהוא למד עלייך, נמחק. מי בונה חולשה כזאת לתוך שומר?', 'It resets him. Everything he has learned of you, wiped. Who builds a weakness like that into a guard?')],
        ['V', L('מישהי שרוצה לדעת אם תזכור להשתמש בה.', 'Someone who wants to know whether you will remember to use it.')],
      ]);
    });
    S.toast(L('<b>הזקיף לומד:</b> שלוש מכות מאותו צד, והוא עונה לצד הזה. <b>החליפי צד</b>, או משכי ב<b>ידית</b>: היא מורידה את המגן ומוחקת את מה שלמד.', '<b>The sentinel learns:</b> three blows from the same side, and it answers that side. <b>Change sides</b>, or pull a <b>lever</b>: it drops the shield and wipes what it has learned.'), 10000);
  });

  // ---- Athena's Bronze Sentinel
  let b = null;
  if (!done('c14_boss')) {
    C.checkpoint('practice'); resetCourt(); st.gate('arena', false);
    seatAthena(PT.seat);
    S.objective(L('היכנסי אל חצר הזקיף', "Enter the sentinel's court")); g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -32 && Math.abs(p.pos.x - 20) < 12 && !p.dead);
    g.markTarget = null; S.objective(null);
    park({ x: 20, z: -25.6 }, PT.boss); // (he waits outside the bars)
    const uses = LEVERS.map((v, i) => g.addInteract({ pos: v, r: 2.8, h: 1.6, kind: 'story', label: L('למשוך בידית', 'Pull the lever'),
      cond: () => st.here() && g.storyFight && !g.cutscene && !p.dead && HS.leverCd <= 0, onUse: () => { HS.lever = i; } }));
    b = await C.boss({
      type: 'c14_sentinel', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 10 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetCourt,
      hint: L('כשהוא מכריז <b>"לקח"</b>, אל תישארי באותו צד: עברי לצד השני שלו, או רוצי אל אחת משתי ה<b>ידיות</b>.', 'When it announces a <b>"lesson"</b>, do not stay on the same side: cross to its other side, or run to one of the two <b>levers</b>.'),
      intro: async (bb) => {
        C.shot({ x: bb.pos.x, z: bb.pos.z, y: 1.8 }, 4.5, 3, 8, 1.2); S.sfx('stone_grind'); await S.wait(2);
        await S.talk([
          ['none', L('בלב החצר עומד הופליט של ארד, גבוה פי שניים מאדם. עיני הינשוף שבקסדה נדלקות, אחת ואז השנייה.', 'At the heart of the court stands a hoplite of bronze, twice the height of a man. The owl eyes in its helm light, one and then the other.')],
          ['rain', L('אני נשאר כאן. אם אכנס, הוא ילמד גם אותי. תני לו ללמוד רק אותך, ואז תשתני.', 'I stay here. If I go in, it will learn me too. Let it learn only you, and then change.')],
          ['athena', L('התחילו.', 'Begin.')],
        ]);
        S.toast(L('<b>מגן מורם:</b> מכות מלפנים מחליקות ממנו. עקפי אותו, או משכי באחת ה<b>ידיות</b> שבצדי החצר.', '<b>Shield up:</b> blows from the front glance off. Get round it, or pull one of the <b>levers</b> at the sides of the court.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>Roye:</b> "הוא סופר אותך, Val! שלוש מאותו צד והוא עונה. תחליפי צד!"', '<b>Roye:</b> "It is counting you, Val! Three from one side and it answers. Change sides!"')
        : L('<b>מבט הינשוף:</b> שני גזרים מסומנים, השלישי בטוח. <b>תזה מתוקנת:</b> המגן עולה, והדקירה מאחרת.', '<b>Owl survey:</b> two sectors are marked, the third is safe. <b>Revised thesis:</b> the shield rises, and the thrust comes late.'), 7000),
    });
    for (const u of uses) g.removeInteract(u);
    resetCourt();
    C.story.done.add('c14_boss'); g.autosave();
  }

  // ---- the price, said plainly
  await C.beat('c14_end', async () => {
    if (!ath) seatAthena(PT.seat);
    roye.hold = false; { const q = off(p.pos, p.facing + Math.PI, 2); roye.pos.x = q.x; roye.pos.z = q.z; }
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      C.shot({ ...at, y: 1.6 }, 4.5, 3, 8, 1.3); S.music('temple');
      await S.talk([
        ['none', L('הזקיף מניח את המגן על הרצפה, פניו כלפי מטה, וכורע. עיני הינשוף דועכות לאור קטן ויציב.', 'The sentinel sets its shield on the floor, face down, and kneels. The owl eyes dim to a small steady light.')],
        ['athena', L('שינית את התשובה שלך בתוך קרב אחד, יותר מפעם אחת. רוב הגיבורים מעדיפים למות צודקים.', 'You changed your answer inside a single fight, more than once. Most heroes would rather die right.')],
      ]);
      C.shot({ x: PT.seat.x, z: PT.seat.z, y: 1.6 }, 4, 2.8, 7, 1.3); S.face(p, PT.seat); S.face(roye, PT.seat);
      const lines = [
        ['athena', L('אז הנה מה שנכון. את השלשלת פותח מפתח נפחייה. רק מי שחישל אותה יכול לעשות אחד.', 'So here is what is true. The chain is opened by a forge key. Only the one who forged the chain can make one.')],
        ['athena', L('את גזר הדין פותחת הסכמה חיה, בחותם האחרון. אלה שני דברים שונים. אל תבלבלו ביניהם כשיגיע הרגע.', 'The sentence is opened by a living consent, at the last seal. They are two different things. Do not confuse them when the moment comes.')],
      ];
      if (C.flag('missing_clause')) lines.push(['athena', L('מליה אומרת שהחזרתם לתיק את שני הסעיפים השבורים. אז אתם יודעים: הסכמה בלי איום, ואין השבה.', 'Melia says you put the two broken clauses back in the file. Then you know: consent without threat, and no return.')]);
      lines.push(
        ['V', L('איפה הנפחייה?', 'Where is the forge?')],
        ['athena', L('אחי הרמס מכיר את הדרך. הוא לא יגיד לכם אותה בפשטות. הוא אף פעם לא אומר שום דבר בפשטות.', 'My brother Hermes knows the road. He will not tell it to you simply. He has never told anything simply.')],
        ['athena', L('לכו אל שביל ההרים. הוא ימצא אתכם לפני שתמצאו אותו.', 'Go to the mountain path. He will find you before you find him.')],
      );
      await S.talk(lines);
      S.flash(.6, '#dfeaff'); C.removeNpc('athena'); ath = null;
      C.shot({ x: p.pos.x, z: p.pos.z, y: 1.3 }, 3.6, 2.6, 5.6, 1.3); S.face(roye, p.pos); S.face(p, roye.pos);
      await S.talk([
        ['rain', L('את כועסת.', 'You are angry.')],
        ['V', L('אני חושבת. זה נשמע אותו דבר.', 'I am thinking. It sounds the same.')],
        ['rain', L('לא החלטתי, Val.', 'I have not decided, Val.')],
        ['V', L('אני יודעת. וכשתחליט, לא תחליט לבד.', 'I know. And when you do, you will not decide alone.')],
      ]);
    });
    C.flag('forge_route_needed', 1);
    st.gate('arena', false);
    await C.use(PT.way, L('לצאת אל שביל ההרים', 'Set out for the mountain path'), L('צאו מהארכיון, אל שביל ההרים', 'Leave the archive for the mountain path'), 3);
    await C.scene(async () => {
      C.shot({ x: p.pos.x, z: p.pos.z, y: 1.4 }, 5, 3.4, 7, 1.3);
      await g.fade(1, 1.4);
      await S.say('none', L('על הדרך אל ההרים נוצה לבנה אחת נופלת משמיים ריקים, ונוחתת בדיוק בין שניהם.', 'On the road to the mountains a single white feather falls from an empty sky, and lands exactly between the two of them.'));
    });
  });
}

export default { n: 14, title: L('לחוכמה יש מחיר', 'Wisdom Has a Price'), setup, stage, run };
