// Chapter 17: The Queen of Vows (Roy 25.11, campaign package CH17). Above the forge the mountain opens into Hera's garden:
// gold threads hang between the trees, one for every promise. Hera offers a real door home if they leave Prometheus on
// his rock; Roye refuses, and Val insists the refusal is hers to make too. Hera binds the road to a trial at her loom:
// sever the false vows without cutting the true ones. A wine-dark thread with its tag scraped blank knows Val's step.
// Stage: the garden gate, the Garden of Threads, a quiet alcove (west), the shrine of vows (east), the inner court, the
// Loom Court (arena). Boss: HERA, THE OATHWEAVER (she yields). Beats: c17_garden c17_thread c17_offer c17_serpents c17_boss
// c17_end. Optional: c17_q1 (The Wedding Without Music), c17_q2 (A Thread for Melia).
// Flags set: cf_hera_pass, cf_val_oath_hint, cf_wedding_motif (q1: 1 the wreath, 2 the cup), cf_melia_thread (q2),
// cf_ribbon17 (q2 picked up). Read (optional): cf_wedding_song_paid (chapter 9).
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, makeRain } from '../models.js';
import { makeHera, makeTemplePriest } from '../cast.js';
import { teleLane } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

NAMES.hera ||= { n: { he: 'הרה', en: 'Hera' }, c: '#5ac8d0' };
Object.assign(NAMES, {
  c17_hera: { n: { he: 'הרה', en: 'Hera' }, c: '#5ac8d0' },
  c17_keeper: { n: { he: 'שומרת המקדש', en: 'The shrine keeper' }, c: '#d8c8a0' },
});

// ---------------------------------------------------------------- the Loom Court: four vow posts, a lattice woven across the floor
const GOLD = '#e8b840';
const AR = { c: { x: 0, z: -42 }, r: 15, posts: [[7.4, -34.6], [7.4, -49.4], [-7.4, -49.4], [-7.4, -34.6]].map(([x, z]) => ({ x, z, tk: null, fk: null })),
  T: { on: false, i: 0, t: 0, hurtT: 0 }, Q: { on: false, tI: 0, fI: 1, t: 0, lock: 0 }, line: null, line2: null, lat: [null, null, null, null], latA: 0, cand: [0, 1, 2, 3], roye: null };
const GFX = { colors: ['#ffffff', '#ffe9a0', GOLD], speed: 3, life: .6, gravity: 2, spread: 1.6 }, tv = V3();
const LAT_OFF = 5.6, LAT_W = 2.3, anyV = () => true;
const latHit = (v) => {
  const s = (v.pos.x - AR.c.x) * Math.cos(AR.latA) - (v.pos.z - AR.c.z) * Math.sin(AR.latA), r = (v.radius || .4) * .5;
  if (Math.hypot(v.pos.x - AR.c.x, v.pos.z - AR.c.z) > AR.r + 1) return false;
  for (let i = 0; i < 4; i++) if (Math.abs(s - (i - 1.5) * LAT_OFF) < LAT_W / 2 + r) return true;
  return false;
};
// four parallel threads across the floor at angle a; the stone between them is the corridor
function showLattice(b, a) {
  const dx = Math.sin(a), dz = Math.cos(a); AR.latA = a;
  for (let i = 0; i < 4; i++) { const o = (i - 1.5) * LAT_OFF, x = AR.c.x + dz * o - dx * 14.6, z = AR.c.z - dx * o - dz * 14.6, T = teleLane(b.g, x, z, a, 29.2, LAT_W); T.move(x, z, a); T.set(0); AR.lat[i] = T; b.teles.push(T); }
}
function setLattice(k) { for (let i = 0; i < 4; i++) AR.lat[i]?.set(k); }
function hitLattice(b, mul) {
  const g = b.g, dx = Math.sin(AR.latA), dz = Math.cos(AR.latA); b.hurtAll(latHit, mul * (g.flags.c_easy ? .65 : 1));
  for (let i = 0; i < 4; i++) { const o = (i - 1.5) * LAT_OFF; for (let j = -1; j <= 1; j++) { tv.set(AR.c.x + dz * o + dx * j * 7, .5, AR.c.z - dx * o + dz * j * 7); g.fx.spawn(tv, 5, GFX); } AR.lat[i].grp.visible = false; }
  g.S.sfx('thread');
}
function placeLine(m, a, c) { m.position.set((a.x + c.x) / 2, 1.3, (a.z + c.z) / 2); m.rotation.y = Math.atan2(c.x - a.x, c.z - a.z); m.scale.z = Math.max(.1, Math.hypot(c.x - a.x, c.z - a.z)); m.visible = true; }
function hideKnots() { for (const P of AR.posts) { if (P.tk) P.tk.visible = false; if (P.fk) P.fk.visible = false; } }
function clearCourt(g) { AR.T.on = AR.Q.on = false; hideKnots(); if (AR.line) AR.line.visible = false; if (AR.line2) AR.line2.visible = false; if (g) g.markTarget = null; }
// n posts, no two the same, none where she is standing: into AR.cand[0..n-1]
function pickPosts(b, n, far) {
  const p = b.g.player.pos, c = AR.cand; let m = 0;
  for (let i = 0; i < 4; i++) { const d = Math.hypot(p.x - AR.posts[i].x, p.z - AR.posts[i].z); if (d > (far ? 7 : 4)) c[m++] = i; }
  if (m < n) { m = 0; for (let i = 0; i < 4; i++) c[m++] = i; }
  for (let i = 0; i < n; i++) { const j = i + Math.floor(b.rnd() * (m - i)), q = c[i]; c[i] = c[j]; c[j] = q; }
}
function showPair(b, tI, fI) {
  const Q = AR.Q, g = b.g; hideKnots(); Q.tI = tI; Q.fI = fI; AR.posts[tI].tk.visible = true; AR.posts[fI].fk.visible = true;
  if (g.flags.c_easy) { g.floatAt?.(tv.set(AR.posts[tI].x, 0, AR.posts[tI].z), L('שלם', 'Whole'), 'miss', 5); g.floatAt?.(tv.set(AR.posts[fI].x, 0, AR.posts[fI].z), L('פרום', 'Frayed'), 'crit', 5); }
}
function startTether(b, i) { const T = AR.T; T.on = true; T.i = i; T.t = 13; T.hurtT = 1; b.g.markTarget = AR.posts[i]; }
function freeTether(b, ok) {
  const g = b.g, T = AR.T, P = AR.posts[T.i]; T.on = false; AR.line.visible = false; g.markTarget = null;
  if (ok) { tv.set(P.x, 2, P.z); g.fx.spawn(tv, 16, GFX); g.S.sfx('thread'); g.onHeraFree?.(); if (!AR.Q.on) { b.dash = null; b.stun(2.2); } }
  else { b.hurtAll(anyV, .9 * (g.flags.c_easy ? .65 : 1)); b.say(L('הנדר נמתח!', 'The vow snaps taut!'), 'miss'); }
}
function severPair(b, ok) {
  const g = b.g, Q = AR.Q, P = AR.posts[Q.fI]; Q.on = false; hideKnots(); AR.line2.visible = false; b.shield = false;
  if (ok) { tv.set(P.x, 3.6, P.z); g.fx.spawn(tv, 22, GFX); g.S.sfx('thread'); b.dash = null; b.stun(3.5); b.vuln = 5.5; b.hp = Math.max(2, b.hp - b.maxHp * .05); b.drawHp(); g.onHeraSever?.(); }
  else b.say(L('הנדר מחזיק', 'The vow holds'), 'miss');
}
function wrongKnot(b) {
  const g = b.g, Q = AR.Q; Q.lock = 1.6; pickPosts(b, 2, false); showPair(b, AR.cand[0], AR.cand[1]);
  if (AR.line2.visible && AR.roye) placeLine(AR.line2, AR.posts[Q.fI], AR.roye);
  b.say(L('הנדר הזה אמיתי', 'That vow is true'), 'miss'); g.S.sfx('clang'); g.player.damage(g.player.maxHp * .04, b.pos, { tick: true, cat: 'script' }); g.onHeraWrong?.();
}

function setup() {
  registerCBoss('c17_hera', {
    name: L('הרה', 'Hera'), title: L('אורגת השבועות', 'The Oathweaver'),
    make: makeHera, hp: 900, dmg: 20, speed: 3.2, radius: .6, height: 2.3, scale: 1.3, keep: 7, color: GOLD, splash: ['#ffffff', '#ffe9a0', '#2f8a96'],
    leash: { x: AR.c.x, z: AR.c.z, r: 9 }, yield: true, gap: 1, shieldColor: '#ffe9a0', shieldText: L('ארוגה בנדר', 'Woven into a vow'),
    phases: [
      { hp: 1, attacks: ['lattice', 'eye', 'sweep', 'tether'] },
      { hp: .7, attacks: ['lattice', 'eye', 'sweep', 'tether', 'fold', 'falsepair'], onEnter: (b) => { b.cd.falsepair = 0; } },
      { hp: .35, attacks: ['lattice', 'eye', 'sweep', 'fold', 'consent'], speed: 1.1, onEnter: (b) => { if (!AR.T.on && !AR.Q.on) b.begin('consent'); } },
    ],
    attacks: {
      // Golden Lattice: four threads stretch across the floor; stand in a corridor between them
      lattice: { wind: 1.8, rec: 2, weight: 2, cd: 4, noHit: true, shake: .2, sfxWind: 'thread', shapes: () => [],
        begin: (b) => showLattice(b, Math.floor(b.rnd() * 4) * Math.PI / 4),
        step: (b, A, dt, k) => { if (k < 1) setLattice(k); },
        strike: (b) => hitLattice(b, 1) },
      // Queen's Fold: the lattice strikes, a chime, and the same lattice turned a quarter strikes again: the squares where both leave a gap are safe twice
      fold: { wind: 3.4, rec: 2, cd: 12, noHit: true, shake: .2, sfxWind: 'thread', shapes: () => [],
        begin: (b, A) => { A.stage = 0; A.a0 = b.rnd() < .5 ? 0 : Math.PI / 4; showLattice(b, A.a0); },
        step: (b, A) => {
          const h = A.wind * .5; if (A.struck) return;
          if (A.stage === 0) { if (A.t >= h) { hitLattice(b, .9); A.stage = 1; showLattice(b, A.a0 + Math.PI / 2); b.g.S.sfx('glyph'); } else setLattice(A.t / h); }
          else setLattice((A.t - h) / h);
        },
        strike: (b, A) => { if (A.stage === 1) hitLattice(b, .9); } },
      // a peacock's eye opens under her
      eye: { wind: 1.1, rec: 1.2, min: 4, shapes: [{ t: 'circle', r: 2.8, at: 'player', track: .75 }], mul: .9, fx: ['#ffffff', '#2f8a96', GOLD] },
      // the sceptre, for whoever comes close
      sweep: { wind: .9, rec: 1.3, max: 4.6, shapes: [{ t: 'sector', r: 4.4, half: 1.3, track: .5 }], mul: .85 },
      // Vow Tether: a gold line ties her to a post. Past its length it bites; left alone it snaps taut. Reach the post to slip it.
      tether: { wind: 1.8, rec: 1, cd: 15, noHit: true, shake: 0, sfxWind: 'thread', shapes: () => [], can: () => !AR.T.on && !AR.Q.on,
        begin: (b, A) => { pickPosts(b, 1, true); A.i = AR.cand[0]; b.say(L('נדר נקשר!', 'A vow is tied!'), 'miss'); },
        step: (b, A, dt, k) => { if (k < 1) { placeLine(AR.line, AR.posts[A.i], b.g.player.pos); AR.line.visible = (A.t * 8 | 0) % 2 === 0; } },
        strike: (b, A) => { startTether(b, A.i); } },
      // False Pair: two knots on two posts, and nothing touches her while they hang. The frayed one is the lie: reach it.
      falsepair: { wind: 2.2, rec: 1, cd: 26, noHit: true, shake: 0, sfxWind: 'glyph', shapes: () => [], can: () => !AR.T.on && !AR.Q.on,
        begin: (b) => { pickPosts(b, 2, false); showPair(b, AR.cand[0], AR.cand[1]); b.say(L('שני נדרים. אחד שקר.', 'Two vows. One is a lie.'), 'miss'); },
        strike: (b) => { const Q = AR.Q; Q.on = true; Q.t = 18; Q.lock = 0; b.shield = true; } },
      // Consent Test: she is tied, and a second line runs to Roye at the gate. Her own tether first; then the frayed knot.
      consent: { wind: 2.8, rec: 1, cd: 38, noHit: true, shake: 0, sfxWind: 'glyph', shapes: () => [], can: () => !AR.T.on && !AR.Q.on,
        begin: (b, A) => { pickPosts(b, 3, false); A.i = AR.cand[0]; showPair(b, AR.cand[1], AR.cand[2]); if (AR.roye) placeLine(AR.line2, AR.posts[AR.Q.fI], AR.roye); b.say(L('מבחן ההסכמה', 'The consent test'), 'miss'); },
        step: (b, A, dt, k) => { if (k < 1) { placeLine(AR.line, AR.posts[A.i], b.g.player.pos); AR.line.visible = (A.t * 8 | 0) % 2 === 0; } },
        strike: (b, A) => { const Q = AR.Q; Q.on = true; Q.t = 20; Q.lock = 0; b.shield = true; startTether(b, A.i); b.g.onHeraConsent?.(); } },
    },
    onUpdate(b, dt) {
      const g = b.g, p = g.player, T = AR.T, Q = AR.Q;
      if (T.on) {
        const P = AR.posts[T.i], d = Math.hypot(p.pos.x - P.x, p.pos.z - P.z); T.t -= dt; placeLine(AR.line, P, p.pos);
        if (d < 2.4) freeTether(b, true);
        else if (T.t <= 0) freeTether(b, false);
        else if (d > 10 && (T.hurtT -= dt) <= 0) { T.hurtT = 1; p.damage(p.maxHp * .04, tv.set(P.x, 0, P.z), { tick: true, cat: 'script' }); b.say(L('הנדר מתהדק', 'The vow tightens'), 'miss'); }
      }
      if (Q.on) {
        Q.t -= dt; Q.lock -= dt;
        if (Q.t <= 0) severPair(b, false);
        else if (!T.on) {
          const F = AR.posts[Q.fI], R = AR.posts[Q.tI];
          if (Math.hypot(p.pos.x - F.x, p.pos.z - F.z) < 2.4) severPair(b, true);
          else if (Q.lock <= 0 && Math.hypot(p.pos.x - R.x, p.pos.z - R.z) < 2.4) wrongKnot(b);
        }
      }
    },
    onShieldHit: (b) => b.g.onHeraShield?.(),
    onYield: (b) => clearCourt(b.g),
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 45.5, face: Math.PI }, gardenIn: { x: 0, z: 29 }, sculpt: { x: 0, z: 21.8 }, oath: { x: -5.4, z: 14.6 }, garden: { x: 0, z: 17 }, ribbon: { x: 6.2, z: 25.4 },
  alcove: { x: -23, z: 16.4 }, shrine: { x: 23.2, z: 16.2 }, keeper: { x: 21, z: 18.6 },
  courtIn: { x: 0, z: -4.5 }, court: { x: 0, z: -11 }, hera: { x: 0, z: -15 },
  wait: { x: 1.8, z: -23 }, bossIn: { x: 0, z: -29.6 }, boss: { x: 0, z: -47 },
};
const TPOST = [[-7.6, 25], [7.6, 25.4], [9.2, 17], [5.6, 11.4], [-5.8, 11.6], [-9.2, 18]];
function stage() {
  return {
    name: L('הגן של הרה', "Hera's Garden"), points: PT, music: 'temple', surface: 'stone', seed: 17, edge: 'wall',
    shapes: [{ c: [0, 44], r: 6 }, { a: [0, 39], b: [0, 30], w: 2.6 }, { c: [0, 20], r: 11 }, { a: [-10, 20], b: [-17, 18], w: 2.4 }, { c: [-22, 17], r: 6 },
      { a: [10, 20], b: [17, 18], w: 2.4 }, { c: [22, 17], r: 6 }, { a: [0, 9], b: [0, -3], w: 2.8 }, { c: [0, -12], r: 9 }, { a: [0, -21], b: [0, -28], w: 2.8 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { arena: { a: [-3.4, -25], b: [3.4, -25], color: '#c89a3a' } },
    sky: { sun: '#fff2e0', sunI: .9, sky: '#f4ece0', ground: '#8a7070', hemiI: 1.4, fog: '#e6dccc', night: 0, fogNear: 34, fogFar: 125 },
    paint(x, z, inside, d, h) {
      if (!inside) return d < 1.2 ? '#3a2a2a' : h < .4 ? '#4a1c2c' : h < .75 ? '#56223a' : '#622a40'; // beds of wine-dark leaves
      if (d > -.6) return '#b8923c';
      const r = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (r < AR.r) return r < 2.2 ? '#b8923c' : (Math.floor(r / 2.4) + Math.floor((Math.atan2(x - AR.c.x, z - AR.c.z) + Math.PI) / (Math.PI / 6))) & 1 ? '#c9bfa8' : '#b6ab92'; // woven: rings and spokes
      if (Math.hypot(x, z - 20) < 11) return Math.abs(x) < 2 || Math.abs(z - 20) < 1.6 ? ((Math.floor(z / 1.4) + Math.floor(x / 1.4)) & 1 ? '#c9bfa8' : '#bcb29a') : h < .5 ? '#9aa060' : '#8e9456'; // lawn that no season touches, ivory paths
      if (Math.hypot(x, z + 12) < 9) return (Math.floor((x + z) / 1.6) + Math.floor((x - z) / 1.6)) & 1 ? '#c9bfa8' : '#b39a80';
      return (Math.floor(x / 1.5) + Math.floor(z / 1.5)) & 1 ? '#c9bfa8' : '#bcb29a';
    },
    build(K) {
      const { P } = K, IV = '#efe8d8', WINE = '#7a2a44', WINE2 = '#8a3450', TR = '#d8ccb8';
      // the gate, and wine-leaved trees along every edge (the land outside is level: they stand on it)
      K.column(-2.8, 49.2, 4.4, IV, { r: .42 }); K.column(2.8, 49.2, 4.4, IV, { r: .42 }); box(K.stat, 7.4, .5, 1.1, IV, 0, 5, 49.2); box(K.stat, 7.8, .16, 1.3, GOLD, 0, 5.33, 49.2); K.column(-3.6, 40.4, 3.6, IV); K.column(3.6, 40.4, 3.6, IV);
      for (const [x, z, s] of [[-8, 46, 1.2], [8, 45, 1.1], [-5, 35, 1], [5.4, 34.4, 1.1], [-13.5, 27, 1.3], [13.5, 27.4, 1.2], [-14, 10.4, 1.2], [14, 10, 1.3], [-17, 24.4, 1], [17, 24, 1.1], [-29.4, 19, 1.2], [29.6, 19, 1.2],
        [-24, 8.6, 1.1], [24, 8.8, 1.1], [-5.6, 3, 1], [5.6, 3.4, 1.1], [-11.4, -8, 1.3], [11.4, -8.4, 1.2], [-10.4, -19, 1.1], [10.6, -18.6, 1.2], [-6, -25.4, 1], [6, -25.6, 1],
        [-17.6, -36, 1.4], [17.6, -36.4, 1.3], [-18.4, -47, 1.3], [18.4, -47.4, 1.4], [-11, -58, 1.3], [11, -58.2, 1.2]]) K.tree(x, z, s, (x + z) & 1 ? WINE : WINE2, TR);
      // the Garden of Threads: six gold-capped posts, a web of promises overhead, the marble couple
      for (const [x, z] of TPOST) { K.column(x, z, 3, IV, { r: .22 }); ball(K.stat, .16, GOLD, x, 3.55, z, 0); }
      const thread = (a, c, y, col = GOLD, th = .045) => { const m = box(K.stat, th, th, Math.hypot(c[0] - a[0], c[1] - a[1]), col, (a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2); m.rotation.y = Math.atan2(c[0] - a[0], c[1] - a[1]); m.castShadow = false; return m; };
      for (const [i, j, y] of [[0, 1, 3.3], [1, 2, 3.2], [2, 3, 3.3], [3, 4, 3.2], [4, 5, 3.3], [5, 0, 3.2], [0, 3, 3.05], [1, 4, 2.95], [2, 5, 3.1], [0, 2, 2.8], [1, 5, 2.7]]) {
        thread(TPOST[i], TPOST[j], y); ball(K.stat, .07, '#ffe9a0', (TPOST[i][0] * 2 + TPOST[j][0]) / 3, y, (TPOST[i][1] * 2 + TPOST[j][1]) / 3, 0);
      }
      thread(TPOST[4], TPOST[5], 1.9, '#6a1830', .06); // the one thread that is not gold
      box(K.stat, .16, .2, .02, '#b8a890', PT.oath.x - 1.6, 1.74, PT.oath.z + .4); // its tag, scraped blank
      box(K.stat, 2.6, .5, 1.5, IV, 0, .25, 19.4); box(K.stat, 2.2, .14, 1.2, '#e2d8c4', 0, .57, 19.4); K.boxCol(0, 19.4, 1.3, .75);
      tcyl(K.stat, .2, .34, 1.5, IV, -.55, 1.39, 19.4, 8); ball(K.stat, .2, IV, -.55, 2.3, 19.4, 1); box(K.stat, .7, .11, .11, IV, -.1, 1.75, 19.5).rotation.z = -.15; // she: whole, her hand held out
      tcyl(K.stat, .24, .36, .8, '#ddd2bc', .6, 1.04, 19.4, 8); ball(K.stat, .16, '#ddd2bc', .95, .72, 19.9, 0); ball(K.stat, .12, '#ddd2bc', 1.1, .7, 19, 0); // he: broken off, the pieces at his feet
      K.prop(P.makeBench(2), -7, 21.6, 1.4); K.prop(P.makeBench(1), 7.2, 14.6, -1.2);
      // the alcove (west): a stone table with two things from a chest in Elaia; the shrine of vows (east)
      box(K.stat, 1.8, .8, 1, IV, PT.alcove.x - 1.4, .4, PT.alcove.z - .6); K.boxCol(PT.alcove.x - 1.4, PT.alcove.z - .6, .9, .5);
      tcyl(K.stat, .22, .22, .05, '#aab09a', PT.alcove.x - 1.8, .84, PT.alcove.z - .6, 9); tcyl(K.stat, .09, .06, .16, '#b86a3a', PT.alcove.x - .95, .88, PT.alcove.z - .6, 7);
      K.column(-26.4, 20.2, 3.2, IV); K.column(-26.6, 13.6, 3.2, IV, { broken: true }); K.prop(P.makeBench(3), -20.4, 12.6, .4);
      K.prop(P.makeShrine(3), PT.shrine.x + 1.6, PT.shrine.z - .6, -1.2); K.prop(P.makeAltar(1), 25.4, 20.2, -.6); K.column(26.4, 13.4, 3.2, IV);
      // the inner court: a fountain, her colours by the door to the loom
      K.prop(P.makeFountain(2), -5.2, -9.4, 0, .8); K.prop(P.makeBanner('#2f8a96', 2), -3.8, -19.8); K.prop(P.makeBanner('#2f8a96', 3), 3.8, -19.8); K.prop(P.makeBench(2), 6.2, -9, -1.5);
      K.column(-7.4, -5.6, 3.8, IV); K.column(7.4, -5.6, 3.8, IV); K.column(-7.6, -16.6, 3.8, IV); K.column(7.6, -16.6, 3.8, IV);
      // the Loom Court: four vow posts with their knots, the great loom at the far side, fire at the door
      for (const Q of AR.posts) {
        K.column(Q.x, Q.z, 3.2, IV, { r: .3 }); ball(K.stat, .2, GOLD, Q.x, 3.8, Q.z, 0);
        Q.tk = ball(K.root, .46, '#ffd860', Q.x, 4.5, Q.z, 1, { basic: true, noShadow: true }); Q.tk.userData.dynamic = true; Q.tk.visible = false;
        Q.fk = K.dyn(Q.x, 4.5, Q.z); ball(Q.fk, .3, '#b08a4a', -.42, .1, 0, 1, { basic: true, noShadow: true }); ball(Q.fk, .26, '#b08a4a', .4, -.12, 0, 1, { basic: true, noShadow: true }); ball(Q.fk, .09, '#6a1830', 0, 0, 0, 0, { basic: true, noShadow: true }); Q.fk.visible = false;
      }
      AR.line = box(K.root, .07, .07, 1, '#ffd860', 0, 1.3, 0, { basic: true, noShadow: true }); AR.line2 = box(K.root, .07, .07, 1, '#b08a4a', 0, 1.3, 0, { basic: true, noShadow: true });
      for (const m of [AR.line, AR.line2]) { m.userData.dynamic = true; m.visible = false; }
      K.column(-3.6, -55.4, 5, IV, { r: .34 }); K.column(3.6, -55.4, 5, IV, { r: .34 }); box(K.stat, 8, .3, .4, GOLD, 0, 5.4, -55.4);
      for (let i = 0; i < 9; i++) box(K.stat, .04, 4.6, .04, i % 3 ? GOLD : '#ffe9a0', -3 + i * .75, 2.9, -55.4).castShadow = false;
      K.brazier(-3.6, -28.8, '#ffe0a0', { stand: '#c89a3a' }); K.brazier(3.6, -28.8, '#ffe0a0', { stand: '#c89a3a' });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const roye = C.follower('rain', makeRain());
  const puff = (pt) => g.fx.spawn(V3(pt.x, 1.4, pt.z), 24, { colors: ['#ffffff', '#ffe9a0', '#2f8a96'], speed: 2.6, life: .8, gravity: -1, spread: 1 });
  C.npc('c17_keeper', makeTemplePriest(6, '#2f8a96'), PT.keeper, angOf(PT.keeper, PT.shrine));
  const pick = !done('c17_q2') && !C.flag('ribbon17') ? g.addInteract({ pos: PT.ribbon, r: 2.6, h: 1.4, kind: 'quest', label: L('סרט אפור קרוע', 'A torn grey ribbon'), cond: () => st.here() && !g.storyFight && !g.cutscene && !C.busy && !C.flag('ribbon17') && done('c17_garden'),
    onUse: async () => {
      g.removeInteract(pick); C.flag('ribbon17', 1); S.sfx('pickup');
      await C.scene(async () => { C.shot(PT.ribbon, 3, 2.8, 4.4); await S.talk([
        ['none', L('סרט משי קרוע בצבע של ינשוף, תפוס בין חוטי הזהב. בסרטים כאלה קושרים את הלוחות בארכיון של אתנה.', "A torn ribbon of owl-grey silk, caught in the gold threads. The archive of Athena ties its tablets with ribbons like this.")],
        ['rain', L('של מליה. היא סימנה בו סעיף שלא רצתה שנפספס. הרוח הביאה אותו עד לכאן לפנינו.', "Melia's. She marked a clause with it that she didn't want us to miss. The wind brought it up here ahead of us.")],
        ['V', L('ראיתי מקדש קטן במזרח הגן. שם מניחים דברים שצריכים לחזור למישהו.', 'I saw a small shrine on the east side of the garden. That is where you leave things that must go back to someone.')],
      ]); });
    } }) : null;

  // ---- the Garden of Threads, and the marble couple
  await C.beat('c17_garden', async () => {
    await C.scene(async () => {
      C.shot(PT.gardenIn, 7, 7, 13, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('מעל הנפחייה ההר נפתח לגן. אף עלה לא נשר כאן, אף פעם. בין העצים תלויים חוטי זהב, כמו חבלי כביסה.', 'Above the forge the mountain opens into a garden. No leaf has ever fallen here. Gold threads hang between the trees like washing lines.')],
        ['rain', L('מישהי כאן תולה כביסה גבוה יותר ממך.', 'Somebody here hangs her washing higher than you do.')],
        ['V', L('זו לא כביסה. תסתכל על הקשרים.', "That isn't washing. Look at the knots.")],
        ['none', L('כל חוט הוא הבטחה. יש עבים כמו חבל של ספינה. יש דקים כמו שערה, ועדיין מחזיקים.', "Every thread is a promise. Some are thick as a ship's rope. Some are thin as a hair, and still holding.")],
      ]);
    });
    await C.use(PT.sculpt, L('להתבונן בפסל', 'Look at the sculpture'), L('היכנסי אל גן החוטים', 'Walk into the Garden of Threads'), 3);
    await C.scene(async () => {
      C.shot({ x: 0, z: 19.4, y: 1.4 }, 3.4, 2.6, 5.2, 1.4);
      await S.talk([
        ['none', L('זוג משיש על בסיס אחד, יד ביד. הצד שלה שלם. הצד שלו שבור בפרק היד, והשבר ישן ונקי.', 'A marble couple on one plinth, hand in hand. Her side is whole. His is broken off at the wrist, and the break is old and clean.')],
        ['rain', L('מתנת חתונה של מישהו.', "Somebody's wedding present.")],
        ['V', L('אזהרה של מישהי.', "Somebody's warning.")],
        ['none', L('על הבסיס חקוקה חצי שורה: "מה שמחזיקים חזק מדי". ההמשך נשבר יחד איתו.', 'Half a line is cut into the base: "WHAT IS HELD TOO TIGHTLY". The rest broke off with him.')],
      ]);
    });
  });

  // ---- optional: the wedding without music, and Melia's ribbon
  C.side('c17_q1', { at: PT.alcove, label: L('חתונה בלי מנגינה', 'The Wedding Without Music'), cond: () => done('c17_garden'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.alcove, 3.2, 2.6, 4.6);
      await S.talk([
        ['none', L('גומחה שקטה. על שולחן אבן מונחים שני דברים שאמורים להיות בתיבה באלאיה: זר זית שהתייבש לכסף, וספל חרס עם שפה סדוקה.', 'A quiet alcove. On a stone table lie two things that should be in a chest in Elaia: an olive wreath dried to silver, and a clay cup with a chipped rim.')],
        ['rain', L('הזר שלנו. שאלתי אותו מבן דוד של פילון ולא החזרתי אף פעם.', "Our wreath. I borrowed it from Philon's cousin and never gave it back.")],
        ['rain', L('והספל השני. את אמרת שספל אחד זה מזל רע.', 'And the second cup. You said one cup was bad luck.')],
      ]);
      const k = await S.choose('V', L('היא שומרת כאן כל חתונה. במה לגעת?', 'She keeps every wedding here. Which one do I touch?'), [L('בזר', 'The wreath'), L('בספל', 'The cup')]);
      if (k === 0) await S.say('none', L('היא זוכרת את הריקוד: היד שלו, המנורות, כל הכפר מוחא כפיים בקצב. במקום שבו הייתה המנגינה אין כלום. רווח נקי ושקט.', 'She remembers the dance: his hand, the lamps, the whole village clapping time. Where the music should be there is nothing. A clean, quiet gap.'));
      else await S.say('none', L('היא זוכרת את הלחיים: שני ספלים, יין חמוץ, Roye שופך את שלו מרוב צחוק. מישהו שר. היא רואה את הפה זז. אין קול.', 'She remembers the toast: two cups, sour wine, Roye spilling his because he was laughing. Someone is singing. She can see the mouth move. There is no sound.'));
      await S.talk([
        ['rain', L('היית מזמזמת אותה כשניקית דגים.', 'You used to hum it when you gutted fish.')],
        C.flag('wedding_song_paid') ? ['V', L('נתתי אותה למשיט בנהר. השארתי לי את הסיבה ששרתי.', 'I gave it to the ferryman at the river. I kept the reason I sang it.')] : ['V', L('היא השתתקה אצלי. הסיבה ששרתי אותה לא.', "It has gone quiet in me. The reason I sang it hasn't.")],
        ['rain', L('אז אני אזכור אותה בשביל שנינו. אני מזייף, אבל בעקביות.', "Then I'll remember it for both of us. I sing flat, but I'm consistent.")],
      ]);
      C.flag('wedding_motif', k + 1);
    });
  } });
  C.side('c17_q2', { at: PT.shrine, label: L('חוט בשביל מליה', 'A Thread for Melia'), cond: () => !!C.flag('ribbon17'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.keeper, 3.2, 2.4, 4.6); S.face(p, PT.keeper);
      await S.talk([
        ['c17_keeper', L('סרט מהארכיון? הניחי אותו על המזבח. השליח של המלכה מוריד דברים כאלה מההר בכל ערב.', "A ribbon from the archive? Lay it on the shrine. The queen's messenger carries such things down the mountain every dusk.")],
        ['c17_keeper', L('התווית עוד עליו. הסעיף שהוא סימן: "נדר שניתן מרצון, מותר להניח מרצון. נדר שנסחט מחייב רק את מי שסחט אותו."', 'The tag is still on it. The clause it marked: "A vow given freely may be laid down freely. A vow extracted binds only the one who extracted it."')],
        ['rain', L('זה בשביל השלשלת של אבא שלי.', "That one is for my father's chain.")],
        ['V', L('זה בשביל יותר מזה.', "It's for more than that.")],
        ['c17_keeper', L('אמסור למליה שהסרט שלה הגיע עד הגן של המלכה, ושקראו אותו בקול.', "I will tell Melia her ribbon reached the queen's garden, and that it was read aloud.")],
      ]);
    });
    C.flag('melia_thread', 1);
  } });

  // ---- the thread that is not gold, and the vows nobody kept
  await C.beat('c17_thread', async () => {
    C.checkpoint('gardenIn');
    await C.use(PT.oath, L('לבחון את החוט הכהה', 'Examine the dark thread'), L('חוט אחד בגן אינו מזהב: מצאי אותו ובחני אותו', 'One thread in the garden is not gold: find it and look closer'), 3);
    await C.scene(async () => {
      C.shot({ x: PT.oath.x - 1.4, z: PT.oath.z + .4, y: 1.8 }, 3.2, 2.2, 4.6, 1.4); S.music('omen');
      await S.talk([
        ['none', L('בין חוטי הזהב תלוי חוט אחד בצבע של יין ישן. את התווית שלו גירדו עד שלא נשאר בה כלום.', 'Among the gold hangs one thread the colour of old wine. Its tag has been scraped until nothing is left on it.')],
        ['none', L('כש-Val מתקרבת, החוט פונה אליה, כמו צמח אל חלון.', 'When Val steps near, the thread turns toward her, like a plant toward a window.')],
        ['rain', L('הוא מחבב אותך.', 'It likes you.')],
        ['V', L('הוא ישן. ישן מאיתנו.', "It's old. Older than us.")],
        ['rain', L('הוא שלך?', 'Is it yours?')],
        ['V', L('הוא מכיר אותי. הלוואי שזה לא היה אותו דבר.', "It knows me. I wish that weren't the same thing.")],
      ]);
      S.sfx('thread'); S.shake(.3); await S.wait(.7);
      await S.say('none', L('חוט היין מזמזם. מסביב לגן, החוטים שאף אחד לא קיים מתחילים לזוז.', 'The wine thread hums. All round the garden, the threads that nobody kept begin to move.'));
      S.music(null);
    });
    const l = C.lv(0);
    await S.say('V', L('נדרים שבורים. הם עדיין רוצים שמישהו יקיים אותם.', 'Broken vows. They still want someone to keep them.'));
    await C.fight([{ type: 'shade', at: PT.garden, dx: 4, dz: 3, level: l }, { type: 'shade', at: PT.garden, dx: -4, dz: 2, level: l }, { type: 'shade', at: PT.garden, dx: 0, dz: -4, level: l, delay: .8 }, { type: 'shade', at: PT.garden, dx: 5, dz: -3, level: l, delay: 1.4 }]);
  });

  // ---- the inner court: a real door
  await C.beat('c17_offer', async () => {
    C.checkpoint('garden');
    const hera = C.npc('hera', makeHera(), PT.hera, 0);
    await C.reach(PT.courtIn, 3.5, L('המשיכי אל החצר הפנימית', 'Go on to the inner court'));
    await C.scene(async () => {
      C.shot(PT.hera, 3.8, 2.8, 6, 1.3); S.face(p, PT.hera); S.face(hera, p.pos);
      await S.talk([
        ['none', L('בחצר הפנימית יושבת אישה וטווה זהב משום דבר. היא לא מרימה את העיניים.', 'In the inner court a woman sits spinning gold out of nothing. She does not look up.')],
        ['hera', L('אשת הדייג והילד של הטיטאן. התחתנתם בכפר, עם עד אחד וזר שאול. הייתי שם. אני בכל החתונות.', "The fisherman's wife and the titan's boy. Married in a village, with one witness and a borrowed wreath. I was there. I am at all of them.")],
        ['hera', L('יש לי דלת בשבילכם. היא נפתחת באלאיה: הבית, הרשתות, האח דולקת. בלי כלב, בלי מרכבה, בלי משפט. עד הערב זה יהיה חוק.', 'I have a door for you. It opens on Elaia: the house, the nets, the hearth relit. No hound, no chariot, no court. By evening I can make it law.')],
        ['V', L('ומה המחיר?', 'And the price?')],
        ['hera', L('אתם עוברים בה היום, ופרומתאוס נשאר על הסלע שלו. זה הכול. אף אחד לא צד יורש שהפסיק לדרוש את הירושה.', 'You walk through it today, and Prometheus stays on his rock. That is all. Nobody hunts an heir who has stopped claiming his inheritance.')],
        ['none', L('זו דלת אמיתית. Val מריחה דרכה את הים.', 'It is a real door. Val can smell the sea through it.')],
        ['rain', L('לא.', 'No.')],
        ['hera', L('אתה עונה מהר, יחסית למי שיש לו כל כך הרבה מה להפסיד.', 'You answer quickly, for a man with so much to lose.')],
        ['rain', L('הוא תלוי שם מאתיים שנה על משהו שאני עשיתי. אני לא חוזר לתקן רשתות מתחת לזה.', "He has hung there two hundred years for something I did. I am not going home to mend nets under that.")],
        ['V', L('אל תענה בשבילי.', "Don't answer for me.")],
        ['V', L('הסירוב הזה שייך לשנינו. אז גם אני מסרבת.', 'This refusal belongs to both of us. So I refuse too.')],
        ['hera', L('מה היית נותנת כדי לקיים את ההבטחה שלך?', 'What would you give to keep your promise?')],
        ['V', L('לא את החופש שלו. לא את שלי.', 'Not his freedom. Not mine.')],
        ['hera', L('יפה. כל כלה אומרת משהו יפה. אז תראי לי שאת יודעת להבדיל בין נדר לרצועה, ילדה. חצי מהחוטים בגן שלי הם שקרים שלמדו להיראות כמו אהבה.', 'Pretty. Every bride says something pretty. Then show me you can tell a vow from a leash, girl. Half the threads in my garden are lies that learned to look like love.')],
        ['hera', L('חצר הנול. בואי לבד. הוא רשאי להסתכל: מה שנבחן שם נוגע גם לו.', 'The Loom Court. Come alone. He may watch: what is tested there concerns him too.')],
      ]);
      puff(PT.hera); S.sfx('glyph'); C.removeNpc('hera'); await S.wait(.6);
    });
  });

  // ---- her serpents
  await C.beat('c17_serpents', async () => {
    C.checkpoint('courtIn'); C.removeNpc('hera');
    await C.reach(PT.court, 4, L('חצי את החצר אל חצר הנול', 'Cross the court toward the Loom Court'));
    await C.scene(async () => { await S.talk([
      ['none', L('מבין העצים שסביב החצר, הנחשים של המלכה מתירים את עצמם.', "Out of the trees around the court, the queen's serpents uncoil.")],
      ['rain', L('פעם היא שלחה שניים כאלה לעריסה של תינוק. התינוק חנק אותם.', 'She once sent two of those to a baby in a cradle. The baby strangled them.')],
      ['V', L('אז אין לי תירוץ.', 'Then I have no excuse.')],
    ]); });
    const l = C.lv(0);
    await C.fight([{ type: 'serpent', at: PT.court, dx: 4, dz: -2, level: l }, { type: 'serpent', at: PT.court, dx: -4, dz: -1, level: l }, { type: 'shade', at: PT.court, dx: 0, dz: 4, level: l, delay: 1 }, { type: 'serpent', at: PT.court, dx: 2, dz: 4, level: l, delay: 1.6 }]);
  });

  // ---- Hera, the Oathweaver
  let b = null;
  AR.roye = PT.wait;
  if (!done('c17_boss')) {
    C.checkpoint('court'); C.removeNpc('hera');
    clearCourt(null); st.gate('arena', false);
    S.objective(L('היכנסי אל חצר הנול', 'Enter the Loom Court'));
    g.markTarget = PT.bossIn;
    await S.until(() => p.pos.z < -28.6 && !p.dead);
    g.markTarget = null; S.objective(null);
    roye.hold = true; roye.pos.x = PT.wait.x; roye.pos.z = PT.wait.z; roye.rig.root.rotation.y = Math.PI;
    let shTold = false, wrongTold = false, freeTold = false, cutTold = false;
    g.onHeraShield = () => { if (shTold) return; shTold = true; S.toast(L('היא ארוגה בתוך נדר. גשי אל הקשר ה<b>פרום</b> (שני חצאים כהים), לא אל השלם.', 'She is woven into a vow. Go to the <b>frayed</b> knot (two dull halves), not the whole one.'), 7000); };
    g.onHeraWrong = () => { if (wrongTold) return; wrongTold = true; S.toast(L('זה היה הנדר ה<b>אמיתי</b>. הקשרים התחלפו: חפשי את הפרום.', 'That was the <b>true</b> vow. The knots have moved: look for the frayed one.'), 6000); };
    g.onHeraFree = () => { if (freeTold) return; freeTold = true; S.toast(L('<b>השתחררת מהנדר.</b>', '<b>You slipped the vow.</b>'), 3500); };
    g.onHeraSever = () => { if (cutTold) return; cutTold = true; S.toast(L('<b>הנדר השקרי נחתך.</b> היא חשופה!', '<b>The false vow is cut.</b> She is open!'), 5000); };
    g.onHeraConsent = () => S.toast(L('<b>מבחן ההסכמה:</b> קודם שחררי את <b>עצמך</b> בעמוד שאליו את קשורה. רק אז חתכי את הקשר הפרום.', '<b>The consent test:</b> first free <b>yourself</b> at the post you are tied to. Only then cut the frayed knot.'), 8000);
    b = await C.boss({
      type: 'c17_hera', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 9 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => clearCourt(g),
      hint: L('עמדי <b>בין</b> חוטי הזהב שעל הרצפה. כשהיא ארוגה בנדר, גשי אל הקשר ה<b>פרום</b>.', 'Stand <b>between</b> the gold threads on the floor. When she is woven into a vow, go to the <b>frayed</b> knot.'),
      intro: async (bb) => {
        g.speakers.hera = bb.rig;
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 1.8 }, 4, 2.8, 7.4, 1.2);
        await S.talk([
          ['none', L('חצר הנול. ארבעה עמודי זהב, וביניהם מלכת האלים ליד הנול שלה, אורגת את הרצפה עצמה.', 'The Loom Court. Four gold posts, and between them the queen of the gods at her loom, weaving the floor itself.')],
          ['hera', L('נדר אמיתי הוא שלם. נדר שקרי פרום במקום שאף אחד לא מסתכל. חתכי את השקרי. געי באמיתי, ותלמדי למה הוא מחזיק.', 'A true vow is whole. A false one is frayed where nobody looks. Cut the false. Touch the true, and you will learn why it holds.')],
          ['V', L('ואם אחתוך את הלא נכון?', 'And if I cut the wrong one?')],
          ['hera', L('אז תהיי כמו רוב האנשים.', 'Then you will be like most people.')],
        ]);
        S.toast(L('<b>חוטי זהב</b> נמתחים על הרצפה לפני שהם מכים. עמדי במסדרון שביניהם.', '<b>Gold threads</b> stretch across the floor before they strike. Stand in a corridor between them.'), 8000);
      },
      onPhase: (bb, ph) => { if (ph === 1) S.toast(L('<b>קיפול המלכה:</b> הסריג מכה, מסתובב רבע סיבוב ומכה שוב. ו<b>זוג קשרים</b>: רק הפרום הוא שקר.', "<b>Queen's Fold:</b> the lattice strikes, turns a quarter and strikes again. And a <b>pair of knots</b>: only the frayed one is a lie."), 7500); },
    });
    g.onHeraShield = g.onHeraWrong = g.onHeraFree = g.onHeraSever = g.onHeraConsent = null;
    C.story.done.add('c17_boss'); g.autosave();
  }
  roye.hold = false;

  // ---- the road, and what she says about service
  await C.beat('c17_end', async () => {
    if (b) g.speakers.hera = b.rig; else C.npc('hera', makeHera(), PT.boss, 0);
    const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
    await C.scene(async () => {
      await g.fade(1, .6);
      roye.pos.x = at.x + 2.4; roye.pos.z = at.z + 5; roye.rig.root.rotation.y = angOf(roye.pos, at);
      await g.teleport(at.x - .6, at.z + 4.4); S.face(p, at); C.shot({ ...at, y: 1.7 }, 4.2, 2.8, 8, 50); S.music('fate');
      await g.fade(0, .8);
      await S.talk([
        ['none', L('הרה מורידה את הידיים. הסריג מתרפה ושוקע על הרצפה, כמו רשת שמשכו מהמים.', 'Hera lowers her hands. The lattice goes slack and settles on the floor, like a net hauled in.')],
        ['hera', L('חתכת רק את מה שהיה שקר. את יודעת כמה זה נדיר? גם אני לא תמיד הצלחתי.', 'You cut only what was false. Do you know how rare that is? Even I have not always managed it.')],
        ['hera', L('הדרך שלכם. המדרגות שמאחורי הנול עולות אל מחנה המלחמה של ארס, ומעבר לו, אל הסלע.', 'The road is yours. The stair behind my loom climbs to the war camp of Ares, and past him, to the rock.')],
        ['hera', L('ודבר אחד, אישה. נדר שניתן בזמן שירות יכול להאריך ימים אחרי השירות. יש בגן שלי חוט שמכיר את הצעד שלך. לא אני ארגתי אותו. אני רק שומרת עליו.', 'One thing, wife. An oath made in service may outlive the service. There is a thread in my garden that knows your step. I did not weave it. I only keep it.')],
        ['none', L('Roye מסתכל על Val. הוא לא שואל למה המלכה התכוונה.', 'Roye looks at Val. He does not ask what the queen meant.')],
        ['rain', L('את רוצה להמשיך? תגידי לא, וניקח את הדלת. אני אבין. אפילו אסחוב את הרשתות.', "Do you want to go on? Say no and we take the door. I'd understand. I'd even carry the nets.")],
        ['V', L('אני רוצה להמשיך. ויש דברים שלא סיפרתי לך. אני לא אגיד לך שהם כלום.', "I want to go on. And there are things I haven't told you. I won't tell you they are nothing.")],
        ['rain', L('אז תספרי בדרך. אני הולך לאט.', 'Then tell me on the way. I walk slowly.')],
        ['V', L('עוד לא. בקרוב. לפני הסלע.', 'Not yet. Soon. Before the rock.')],
        ...(done('c17_q1') ? [['rain', L('ותזמזמי משהו. כל דבר. השקט במקום שבו היה השיר שלנו הוא הדבר הכי רועש על ההר הזה.', 'And hum something. Anything. The quiet where our song used to be is the loudest thing on this mountain.')], ['V', L('אצטרך להמציא חדש.', "I'd have to make up a new one.")], ['rain', L('אז תמציאי.', 'Then make one up.')]] : []),
      ]);
      C.flag('hera_pass', 1); C.flag('val_oath_hint', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('מאחורי הנול המדרגות עולות אל שמיים אדומים, ואל קול של תופים.', 'Behind the loom the stair climbs toward a red sky, and the sound of drums.'));
    });
  });
  if (pick) g.removeInteract(pick);
}

export default { n: 17, title: L('מלכת הנדרים', 'The Queen of Vows'), setup, stage, run };
