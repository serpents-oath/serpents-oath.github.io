// Chapter 11: The Court of Broken Oaths (Roy 25.11, campaign package CH11). Beyond Hades' gate sits the tribunal of the
// Erinyes. They are not trying the abduction: they are trying the theft of the divine fire, on three charges (theft,
// concealment, disobedience) and with no witness who saw the thief. Val gathers two statements (the Chamber of the Hearth,
// the Chamber of the Road), presents them in the order she chooses, is called once "the hand that returned empty" (nobody
// explains), and is tried herself by the three sisters. They yield; the court cannot summon "a king who has no name" and
// forwards the case to Hades with its contradiction open: the condemned titan and the heir on the order are two men.
// Stage: the hall of charges, two witness chambers, the long aisle, the court (arena): three seats, three witness plinths.
// Boss: THE ERINYES (one shared life, all three yield). One sister is down on the floor at a time, the others sit:
//   Alecto: Lash (lane) and Rake (cone) · Megaera: Seal (two binding circles) · Tisiphone: Verdict (two of three wedges).
//   Role Exchange (the next sister comes down), a seal from the seated sister (phase 2+), Evidence Break (phase 3: the
//   whole court is struck except by the lit witness plinth; laying a hand on it stops the verdict and opens them).
// Beats: c11_court c11_witness c11_trial c11_boss c11_end. Optional: c11_q1 (Witness of the Hearth), c11_q2 (The Unspoken Charge).
// Flags set: cf_court_case_open, cf_oath_clue_seen (1; 2 with q2), cf_hearth_witness (q1), cf_c11_first (which statement first).
// Flags read (optional): cf_false_order (chapter 10), cf_wedding_song_paid (chapter 9), cf_clasp (chapter 5).
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone } from '../models.js';
import { addOutline } from '../render.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';
import { makeRiverShade } from './ch09.js';

Object.assign(NAMES, {
  dione: { n: { he: 'דיונה', en: 'Dione' }, c: '#c8b8f0' },
  alecto: { n: { he: 'אלקטו', en: 'Alecto' }, c: '#e8506a' },
  megaera: { n: { he: 'מגרה', en: 'Megaera' }, c: '#b08ae0' },
  tisiphone: { n: { he: 'טיסיפונה', en: 'Tisiphone' }, c: '#e8e0e8' },
  c11_stoker: { n: { he: 'מבעיר האח', en: 'The hearth-stoker' }, c: '#e8a05a' },
  c11_driver: { n: { he: 'הרכב', en: 'The driver' }, c: '#a6ece6' },
  c11_woman: { n: { he: 'אישה זקנה', en: 'An old woman' }, c: '#e8c8a0' },
  c11_erinyes: { n: { he: 'האריניות', en: 'The Erinyes' }, c: '#e8506a' },
});

// ---------------------------------------------------------------- a sister: winged, robed, snakes in her hair, her own sign in her hand
const KIND = [{ robe: '#a8263a', trim: '#5a1420', wing: '#3a1018', sign: '#ff5a6a' }, { robe: '#4a2e62', trim: '#2a1838', wing: '#1e1228', sign: '#d8c8ff' }, { robe: '#d8d2dc', trim: '#8a828e', wing: '#5a5460', sign: '#ff5a6a' }];
function furyBody(parent, k) {
  const K = KIND[k], grp = new THREE.Group(); parent.add(grp);
  tcyl(grp, .2, .5, 1.25, K.robe, 0, .72, 0, 7); tcyl(grp, .5, .56, .1, K.trim, 0, .1, 0, 7); // the robe and its hem
  tcyl(grp, .24, .2, .5, K.robe, 0, 1.5, 0, 6); box(grp, .5, .09, .3, K.trim, 0, 1.3, 0); // the body, a girdle
  ball(grp, .19, '#c8b8b0', 0, 1.95, 0, 1);
  for (const s of [-1, 1]) box(grp, .05, .035, .02, '#ffffff', s * .07, 1.97, .17, { basic: true, noShadow: true });
  for (let i = 0; i < 4; i++) { const a = (i - 1.5) * .7; const sn = cone(grp, .045, .34, '#3e5a3a', Math.sin(a) * .16, 2.14, -.05 + Math.cos(a) * .04, 4); sn.rotation.z = -a * .9; sn.rotation.x = -.4; } // the snakes
  const wings = [];
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * .2, 1.6, -.16); grp.add(w); box(w, .95, .5, .05, K.wing, s * .5, .1, 0); box(w, .6, .34, .05, K.wing, s * .82, -.26, 0); box(w, .3, .22, .05, K.trim, s * 1.02, -.52, 0); wings.push(w); }
  const arm = new THREE.Group(); arm.position.set(.3, 1.62, .05); grp.add(arm); tcyl(arm, .055, .045, .62, K.robe, 0, -.3, 0, 5);
  tcyl(grp, .055, .045, .6, K.robe, -.3, 1.34, .05, 5);
  if (k === 0) { tcyl(arm, .02, .012, 1.3, '#2a1014', 0, -.6, .56, 4).rotation.x = 1.25; ball(arm, .05, K.sign, 0, -.42, 1.16, 0, { basic: true, noShadow: true }); } // Alecto: the lash
  else if (k === 1) { box(arm, .34, .34, .05, '#2a1838', 0, -.66, .1); box(arm, .2, .2, .03, K.sign, 0, -.66, .14, { basic: true, noShadow: true }); } // Megaera: the square seal
  else { tcyl(arm, .02, .02, .8, '#5a5460', 0, -.6, .12, 4); cone(arm, .16, .26, K.sign, 0, -.2, .12, 3, { basic: true, noShadow: true }); } // Tisiphone: the triangle of the verdict
  return { grp, wings, arm };
}
function makeErinyes() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const S = [0, 1, 2].map((k) => furyBody(body, k));
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  return { root, body, S, t: 0, act: -1 };
}
function animate(rig, dt, an) {
  const t = (rig.t += dt), a = AR.act;
  if (rig.act !== a) { rig.act = a; for (let i = 0; i < 3; i++) rig.S[i].grp.scale.setScalar(i === a ? 1 : .001); }
  const s = rig.S[a], wind = an.windup > 0 ? 1 : 0, hit = an.attackT >= 0 ? 1 : 0, stag = an.stagger > 0 ? 1 : 0;
  s.grp.position.y = stag ? .02 : .3 + Math.sin(t * 2.4) * .09; s.grp.rotation.x = stag ? .35 : wind * -.12 + hit * .2;
  const f = stag ? -.9 : Math.sin(t * (an.moving ? 9 : 4.5)) * .28 + wind * .5;
  s.wings[0].rotation.z = -f; s.wings[1].rotation.z = f; s.wings[0].rotation.y = s.wings[1].rotation.y = 0;
  s.arm.rotation.x = stag ? .3 : -(wind * 2.3) - hit * .4 + Math.sin(t * 1.7) * .06;
}

// ---------------------------------------------------------------- the court: three seats, three witness plinths
const AR = { c: { x: 0, z: -44 }, r: 14, act: 0, fig: [], wit: [], lit: -1, ev: false, supT: 6, boss: null, g: null };
const SEAT = [[0, -56], [-11, -39.5], [11, -39.5]], WIT = [[-6.5, -51], [6.5, -51], [-6, -36]];
const FLASH = [{ colors: ['#ffffff', '#ff5a6a', '#5a1420'], speed: 5, life: .6, gravity: 2 }, { colors: ['#ffffff', '#d8c8ff', '#4a2e62'], speed: 5, life: .6, gravity: 2 }, { colors: ['#ffffff', '#e8e0e8', '#8a828e'], speed: 5, life: .6, gravity: 2 }];
const CALL = [L('אלקטו יורדת!', 'Alecto comes down!'), L('מגרה יורדת!', 'Megaera comes down!'), L('טיסיפונה יורדת!', 'Tisiphone comes down!')];
const tmp = new THREE.Vector3();
const floorOf = (i, o) => { const s = SEAT[i], d = Math.hypot(AR.c.x - s[0], AR.c.z - s[1]); o.x = s[0] + (AR.c.x - s[0]) / d * 3.6; o.z = s[1] + (AR.c.z - s[1]) / d * 3.6; return o; };
const spot = { x: 0, z: 0 };
function showSeats() { for (let i = 0; i < AR.fig.length; i++) AR.fig[i].visible = !AR.boss || i !== AR.act; }
function litOff() { AR.ev = false; if (AR.lit >= 0 && AR.wit[AR.lit]) AR.wit[AR.lit].mark.visible = false; AR.lit = -1; }
function resetCourt() { AR.act = 0; AR.supT = 6; litOff(); showSeats(); }
// the next sister comes down from her seat, the one on the floor goes back up
function comeDown(b, i) {
  const g = b.g; g.fx.spawn(tmp.set(b.pos.x, b.pos.y + 1.6, b.pos.z), 18, FLASH[AR.act]);
  AR.act = i; floorOf(i, spot); b.pos.x = spot.x; b.pos.z = spot.z; b.pos.y = b.groundY(); showSeats();
  g.fx.spawn(tmp.set(b.pos.x, b.pos.y + 1.6, b.pos.z), 18, FLASH[i]); g.S?.sfx?.('fate_spin'); b.say(CALL[i], 'miss');
}
// Val lays her hand on the lit witness plinth: the evidence is entered, the verdict cannot fall, the sisters are open
function enterEvidence() {
  const b = AR.boss; if (!AR.ev || !b || b.dead || b.yielded) return;
  const W = AR.wit[AR.lit]; AR.g.fx.spawn(tmp.set(W.x, 1.6, W.z), 16, FLASH[2]); litOff(); b.stun(3.8);
  AR.g.S?.toast?.(L('העדות נרשמה. פסק הדין נעצר: <b>עכשיו!</b>', 'The evidence is entered. The verdict is stayed: <b>now!</b>'), 4000);
}

function setup(g) {
  AR.g = g;
  registerCBoss('c11_erinyes', {
    name: L('האריניות', 'The Erinyes'), title: L('בית הדין של השבועות השבורות', 'The court of broken oaths'),
    make: makeErinyes, animate, hp: 1050, dmg: 23, speed: 4.1, radius: 1.5 /* (Roy 12.12: was .75; her wings are broad: 85% of her vertices lie within 1.6 of her middle) */, height: 2.4, scale: 1.5, keep: 3.4, color: '#a8263a', splash: ['#ffffff', '#ff5a6a', '#4a2e62'],
    leash: { x: AR.c.x, z: AR.c.z, r: 9.5 }, yield: true, gap: 1, firstWait: 2.2,
    onSpawn: (b) => { AR.boss = b; AR.act = 0; showSeats(); },
    phases: [
      { hp: 1, attacks: ['lash', 'rake'] },
      { hp: .7, attacks: ['lash', 'rake', 'seal', 'verdict', 'exchange'], onEnter: (b) => { b.cd.exchange = 0; AR.supT = 7; } },
      { hp: .35, attacks: ['lash', 'rake', 'seal', 'verdict', 'exchange', 'evidence'], speed: 1.1, onEnter: (b) => { b.cd.evidence = b.g.time + 5; } },
    ],
    attacks: {
      // Alecto's Lash: a long whip line; any sister on the floor may throw it
      lash: { wind: 1.3, rec: 1.7, min: 3, max: 18, weight: 2, shapes: [{ t: 'lane', len: 15, w: 2.6, track: .6 }], mul: 1, sfxWind: 'whistle', sfxHit: 'tail_strike', fx: ['#ffffff', '#ff5a6a', '#5a1420'] },
      // Rake: Alecto's wings and claws, a close cone
      rake: { wind: 1, rec: 1.4, max: 5.5, shapes: [{ t: 'sector', r: 5.4, half: 1.1, track: .5 }], mul: .9, sfxWind: 'boss_hiss', can: () => AR.act === 0 },
      // Megaera's Seal: two binding circles, one where she stands and one where she is going; they hold for a while
      seal: { wind: .8, rec: 1.6, cd: 6, weight: 3, noHit: true, shake: 0, sfxWind: 'fate_bind', shapes: () => [], can: () => AR.act === 1,
        strike(b) { const p = b.g.player, a = p.facing ?? 0; b.zone({ x: p.pos.x, z: p.pos.z, r: 3.1, delay: 1.6, mul: .85, linger: 3, color: '#d8c8ff', sfx: 'ward_hit' }); b.zone({ x: p.pos.x + Math.sin(a) * 5.2, z: p.pos.z + Math.cos(a) * 5.2, r: 3.1, delay: 2.2, mul: .85, linger: 3, color: '#d8c8ff', sfx: 'ward_hit' }); } },
      // Tisiphone's Verdict: two of the three wedges round her are struck; stand in the one she leaves bare
      verdict: { wind: 1.9, rec: 2.2, cd: 5, weight: 3, mul: 1.15, sfxWind: 'bell', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#e8e0e8', '#ff5a6a'], can: () => AR.act === 2,
        shapes: (b) => { const p = b.g.player.pos, a = Math.atan2(p.x - b.pos.x, p.z - b.pos.z) + (b.rnd() < .5 ? .75 : -.75); return [{ t: 'sector', r: 17, half: 1.02, a }, { t: 'sector', r: 17, half: 1.02, a: a + (b.rnd() < .5 ? 2.094 : -2.094) }]; },
        begin: (b) => b.say(L('פסק דין: עמדי בגזרה הריקה!', 'Verdict: stand in the bare wedge!'), 'miss') },
      // Role Exchange: nothing strikes while the sisters trade places
      exchange: { wind: 2, rec: 1.5, cd: 18, weight: 40, noHit: true, shake: 0, sfxWind: 'heal_call', sfxHit: 'fate_spin', shapes: () => [],
        begin: (b) => b.say(L('התפקידים מתחלפים', 'The roles turn'), 'miss'), strike: (b) => comeDown(b, (AR.act + 1) % 3) },
      // Evidence Break: the whole court is struck, except by the witness plinth that lights; a hand on it stops the verdict
      evidence: { wind: 3.3, rec: 2, cd: 22, weight: 40, mul: 1.3, sfxWind: 'bell', sfxHit: 'thunder_bolt', fx: ['#ffffff', '#e8e0e8', '#ff5a6a'],
        shapes: (b) => { AR.lit = Math.floor(b.rnd() * 3); const W = AR.wit[AR.lit]; W.mark.visible = true; AR.ev = true; return [{ t: 'ring', r0: 4.4, r1: 27, at: W }]; },
        begin: (b) => b.say(L('אל דוכן העדים המואר!', 'To the lit witness plinth!'), 'miss'), strike: () => litOff(), end: () => litOff() },
    },
    // the seated sister on her right seals the floor now and then (phase 2 on), never during an exchange or the evidence
    onUpdate(b, dt) {
      if (AR.ev && !b.act) litOff();
      if (b.phase < 1 || (AR.supT -= dt) > 0) return;
      const id = b.act?.id; if (id === 'exchange' || id === 'evidence' || id === 'seal' || b.stunT > 0) { AR.supT = 1.5; return; }
      AR.supT = b.phase > 1 ? 8 : 10; const p = b.g.player.pos, s = SEAT[(AR.act + 1) % 3];
      b.zone({ x: p.x, z: p.z, r: 2.9, delay: 2, mul: .6, color: '#d8c8ff', sfx: 'ward_hit' }); b.g.fx.spawn(tmp.set(s[0], 3.4, s[1]), 10, FLASH[(AR.act + 1) % 3]);
    },
    onYield: () => { litOff(); },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 47, face: Math.PI }, hall: { x: 0, z: 27 }, dione: { x: -2.8, z: 30 }, st1: { x: -6.6, z: 28.6 }, st2: { x: 6.6, z: 28.6 }, st3: { x: 5.6, z: 21 },
  hearthIn: { x: -15, z: 13.5 }, hearth: { x: -19, z: 9.5 }, stoker: { x: -21.6, z: 8 }, woman: { x: -16, z: 6 },
  roadIn: { x: 15, z: 13.5 }, road: { x: 19, z: 9.5 }, driver: { x: 21.6, z: 8 }, slab: { x: 16, z: 5.6 },
  stand: { x: 0, z: 14 }, aisle: { x: 0, z: -8 }, bossIn: { x: 0, z: -31 }, boss: { x: 0, z: -52.4 }, door: { x: 0, z: -57 },
};
function stage() {
  return {
    name: L('בית הדין של האריניות', 'The Court of the Erinyes'), points: PT, music: 'temple', surface: 'marble', seed: 11, edge: 'cliff', rim: 8.5,
    shapes: [{ c: [0, 45], r: 6 }, { a: [0, 40], b: [0, 35], w: 2.8 }, { c: [0, 27], r: 9.5 }, { a: [-6, 22], b: [-15, 13.5], w: 2.5 }, { c: [-19, 9.5], r: 7.5 }, { a: [6, 22], b: [15, 13.5], w: 2.5 }, { c: [19, 9.5], r: 7.5 },
      { a: [0, 19], b: [0, -29], w: 3.3 }, { c: [AR.c.x, AR.c.z], r: AR.r }],
    gates: { aisle: { a: [-3.7, 10.5], b: [3.7, 10.5], closed: true, color: '#e8e0e8' }, arena: { a: [-3.7, -27.6], b: [3.7, -27.6], color: '#5a1420' } },
    sky: { sun: '#f0e0f0', sunI: 1, sky: '#9a8aa6', ground: '#2e2030', hemiI: 2.2, fog: '#1e1220', night: .5, lamps: true, fogNear: 22, fogFar: 88 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .06 ? '#e8e0e8' : h < .5 ? '#17131c' : '#201a26'; // obsidian, a white rune caught in it now and then
      const ra = Math.hypot(x - AR.c.x, z - AR.c.z);
      if (ra < AR.r + .3) { // the court: obsidian flags in three wedges, white rune rings, a crimson heart
        if (ra < 2.4) return '#8a1e30'; if (Math.abs(ra - 6) < .28 || Math.abs(ra - 11.6) < .28) return '#e8e0e8';
        const w = Math.floor(((Math.atan2(x - AR.c.x, z - AR.c.z) + Math.PI) / (Math.PI * 2)) * 3 + .5) % 3; return w === 0 ? (h < .5 ? '#3a3040' : '#342a3a') : w === 1 ? (h < .5 ? '#2e2636' : '#2a2232') : (h < .5 ? '#40343e' : '#3a2e38');
      }
      if (Math.abs(x) < 1.3 && z < 36 && z > -30) return (Math.floor(z / 1.6) & 1) ? '#8a1e30' : '#7a1a2a'; // the crimson runner down the aisle
      if (Math.hypot(x + 19, z - 9.5) < 7.5) return h < .5 ? '#4a3a38' : '#423432'; // the Chamber of the Hearth: soot-warm stone
      if (Math.hypot(x - 19, z - 9.5) < 7.5) return h < .5 ? '#34384a' : '#2e3242'; // the Chamber of the Road: cold slate
      return (Math.floor(x / 1.8) + Math.floor(z / 1.8)) & 1 ? '#3a3040' : '#322a38';
    },
    build(K) {
      const { P } = K, OB = '#1e1a26', OB2 = '#2c2634', WH = '#f0e8ff', CR = '#ff5a6a';
      // behind her: the gate she came through; ahead: tall obsidian needles, white lamps
      K.column(-3.6, 49.5, 6, OB2); K.column(3.6, 49.5, 6, OB2); K.box(K.stat, 8.6, .6, 1.1, OB2, 0, 6.7, 49.5); K.brazier(-3.6, 41, WH); K.brazier(3.6, 36.4, WH);
      const needle = (x, z, h, c = OB) => { K.tcyl(K.stat, .12, .6, h, c, x, h / 2, z, 4).castShadow = true; K.circ(x, z, .55); };
      needle(-8.6, 33.5, 9); needle(8.6, 33.5, 8); needle(-10, 22, 7); needle(10.2, 24, 10); needle(-4.6, 17.6, 6); needle(4.6, 17.6, 6);
      // the hall of charges: three steles with a burning line each
      const stele = (pt, rot) => { K.box(K.stat, 1.5, 2.8, .4, OB2, pt.x, 1.4, pt.z - 1.3).rotation.y = rot; K.box(K.stat, 1, .12, .06, WH, pt.x + Math.sin(rot) * .22, 2.1, pt.z - 1.3 + Math.cos(rot) * .22, { basic: true, noShadow: true }).rotation.y = rot; K.box(K.stat, .7, .1, .06, CR, pt.x + Math.sin(rot) * .22, 1.6, pt.z - 1.3 + Math.cos(rot) * .22, { basic: true, noShadow: true }).rotation.y = rot; K.circ(pt.x, pt.z - 1.3, .85); };
      stele(PT.st1, .5); stele(PT.st2, -.5); stele(PT.st3, -.9); K.brazier(-7.4, 23, CR); K.brazier(7.6, 31.6, CR);
      K.tcyl(K.stat, 1.1, 1.25, .3, '#e8e0e8', 2.6, .15, 14.4, 8); K.tcyl(K.stat, .1, .1, 1.1, OB2, 2.6, .85, 14.4, 5); K.box(K.stat, .7, .08, .5, '#e8e0e8', 2.6, 1.42, 14.4); K.circ(2.6, 14.4, 1.1); // the witness stand
      // the Chamber of the Hearth: a cold altar hearth, ash, low benches
      K.prop(P.makeAltar(2), PT.hearth.x, PT.hearth.z, .4); K.brazier(-24.5, 12.5, '#ffa860'); K.brazier(-14.6, 4.4, '#ffa860'); K.prop(P.makeBench(2), -23.4, 5.4, .9); K.slab(-19, 12.6, 2.2, 1.6, .05, '#2a2424', .3);
      needle(-25.6, 8, 6, OB2); needle(-18, 2.2, 5, OB2);
      // the Chamber of the Road: the wreck of a black chariot, a wheel, the oath slab
      K.prop(P.makeCart(3), PT.road.x, PT.road.z, 2.2); K.brazier(24.5, 12.5, '#9ad8ff'); K.brazier(14.6, 4.4, '#9ad8ff'); K.tcyl(K.stat, .7, .7, .1, '#17131c', 22.4, .7, 12.6, 10).rotation.z = 1.3; K.circ(22.4, 12.6, .5);
      K.box(K.stat, 1.6, 2.2, .3, '#8a8690', PT.slab.x, 1.1, PT.slab.z - 1.4).rotation.y = .3; K.box(K.stat, 1.1, .16, .05, '#17131c', PT.slab.x + .07, 1.3, PT.slab.z - 1.22).rotation.y = .3; K.circ(PT.slab.x, PT.slab.z - 1.4, .9);
      needle(25.6, 8, 6, OB2); needle(18, 2.2, 5, OB2);
      // the aisle: needles in pairs, white lamps
      for (const z of [4, -6, -16]) for (const s of [-1, 1]) needle(s * 4.6, z, 7 + (z & 3), OB);
      K.brazier(-2.9, -1, WH); K.brazier(2.9, -11, WH); K.brazier(-2.9, -21, CR);
      // the court: three high seats (a sister sits on each; the one on the floor is hidden from hers), three witness plinths
      AR.fig = SEAT.map(([x, z], i) => {
        const a = Math.atan2(AR.c.x - x, AR.c.z - z);
        K.tcyl(K.stat, 1.3, 1.6, 2.1, OB2, x, 1.05, z, 6); K.tcyl(K.stat, 1.45, 1.45, .14, '#e8e0e8', x, 2.15, z, 6); K.box(K.stat, 2.2, 4.6, .4, OB, x - Math.sin(a) * 1.3, 2.3, z - Math.cos(a) * 1.3).rotation.y = a; K.circ(x, z, 1.7);
        const f = K.dyn(x, 2.2, z); f.rotation.y = a; furyBody(f, i).grp.scale.setScalar(1.5); P.bake(f); return f;
      });
      AR.wit = WIT.map(([x, z]) => {
        K.tcyl(K.stat, .5, .62, 1, '#e8e0e8', x, .5, z, 6); K.tcyl(K.stat, .62, .62, .1, OB2, x, 1.05, z, 6); K.circ(x, z, .7);
        const mark = new THREE.Mesh(new THREE.RingGeometry(3.9, 4.4, 36), new THREE.MeshBasicMaterial({ color: '#f0e8ff', transparent: true, opacity: .8, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.set(x, .12, z); mark.visible = false; K.root.add(mark);
        return { x, z, mark };
      });
      for (const [x, z] of [[-11.5, -51.5], [11.5, -51.5], [-9, -33], [9, -33]]) K.brazier(x, z, x < 0 ? CR : WH);
      K.box(K.stat, 3.2, 5.4, .5, '#0e0c12', 0, 2.7, -59.6); K.box(K.stat, 3.8, .5, .7, '#e8e0e8', 0, 5.6, -59.6); // the black door behind the bench
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + .2; if (Math.abs(Math.sin(a)) < .32) continue; needle(AR.c.x + Math.sin(a) * (AR.r + 1.6), AR.c.z + Math.cos(a) * (AR.r + 1.6), 6 + K.R() * 6, i % 3 ? OB : OB2); }
      K.tick((dt, tt) => { for (let i = 0; i < AR.fig.length; i++) if (AR.fig[i].visible) AR.fig[i].position.y = 2.2 + Math.sin(tt * 1.6 + i * 2.1) * .08; if (AR.lit >= 0) AR.wit[AR.lit].mark.scale.setScalar(1 + Math.sin(tt * 9) * .05); });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  AR.boss = null; resetCourt();
  C.npc('dione', makeRiverShade('#c8b8f0'), PT.dione, angOf(PT.dione, PT.start));
  C.npc('c11_stoker', makeRiverShade('#e8b890'), PT.stoker, angOf(PT.stoker, PT.hearth));
  C.npc('c11_driver', makeRiverShade('#9adad6'), PT.driver, angOf(PT.driver, PT.road));
  if (!done('c11_q1')) C.npc('c11_woman', makeRiverShade('#e8d0b0'), PT.woman, angOf(PT.woman, PT.hearth));
  const SIS = ['alecto', 'megaera', 'tisiphone'], seats = () => { for (let i = 0; i < 3; i++) g.speakers[SIS[i]] = { root: AR.fig[i] }; };
  seats();
  const seatShot = (i, k = 1.4) => C.shot({ x: SEAT[i][0], z: SEAT[i][1], y: 3.6 }, 4.5 - SEAT[i][0] * .2, 3.2, 8, k);
  if (done('c11_witness')) st.gate('aisle', false);

  // ---- the hall of charges
  await C.beat('c11_court', async () => {
    await C.scene(async () => {
      C.shot({ x: 0, z: 40 }, 7, 6, 10, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('מאחורי שער האדס אין ארמון. יש אולם של זכוכית שחורה, ושלוש אבנים שעליהן בוערות שלוש שורות.', "Behind Hades' gate there is no palace. There is a hall of black glass, and three stones with three lines burning on them.")],
        ['dione', L('שלושת האישומים. גנבה. הסתרה. אי־ציות. אל תיגעי באותיות, הן חמות.', 'The three charges. Theft. Concealment. Disobedience. Do not touch the letters. They are hot.')],
        ['V', L('גנבה של מה?', 'Theft of what?')],
        ['dione', L('של האש. האש של האלים, שירדה אל בני האדם לפני מאתיים שנה.', 'Of the fire. The fire of the gods, that went down to mortals two hundred years ago.')],
        ['V', L('באתי בגלל חטיפה. לקחו את בעלי בליל החתונה שלנו.', 'I came about an abduction. My husband was taken on our wedding night.')],
        ['dione', L('בית הדין יודע. הוא אומר שזה אותו תיק.', 'The court knows. It says it is the same case.')],
      ]);
      seatShot(0, 1.2);
      await S.talk([
        ['alecto', L('בית הדין של השבועות השבורות יושב. אישה חיה: את לא נאשמת. עדיין.', 'The court of broken oaths is sitting. Living woman: you are not accused. Yet.')],
        ['megaera', L('יש לנו שלושה אישומים, ואין לנו עד אחד שראה את פני הגנב.', 'We hold three charges, and not one witness who saw the face of the thief.')],
        ['tisiphone', L('שתי לשכות, שתי עדויות. הביאי אותן אל דוכן העדים. אחר כך נשמע את העניין שלך.', 'Two chambers, two statements. Bring them to the witness stand. After that we will hear your matter.')],
      ]);
    });
  });

  // ---- optional: the old woman of the hearth, and the slab with a line cut out
  C.side('c11_q1', { at: PT.woman, label: L('עדת האח', 'Witness of the Hearth'), cond: () => done('c11_court') && !done('c11_trial'), run: async () => {
    await C.scene(async () => { C.shot(PT.woman, 2.8, 2.2, 4.2); S.face(p, PT.woman); await S.talk([
      ['c11_woman', L('אף אחד לא קרא לי להעיד. אני לא ראיתי גנב. ראיתי רק מה האש עשתה.', 'Nobody called me to testify. I saw no thief. I only saw what the fire did.')],
      ['V', L('זו עדות. בואי. אני אלך איתך עד הדוכן. לאט, כמה שצריך.', "That is testimony. Come. I'll walk you to the stand. Slowly, as long as it takes.")],
    ]); });
    const w = C.follower('c11_woman', g.npcs.c11_woman.rig, { gap: 2.2 });
    await C.reach(PT.stand, 3.4, L('לווי את הזקנה אל דוכן העדים', 'Walk the old woman to the witness stand'));
    w.hold = true; C.removeNpc('c11_woman'); C.npc('c11_woman', makeRiverShade('#e8d0b0'), { x: 1.4, z: 15.6 }, angOf({ x: 1.4, z: 15.6 }, PT.aisle));
    await C.scene(async () => {
      C.shot({ x: 1.4, z: 15.6 }, 3, 2.4, 4.6); S.face(p, { x: 1.4, z: 15.6 });
      await S.talk([
        ['c11_woman', L('בחורף שבו נולדו הילדים שלי, הייתה אש בבית בפעם הראשונה. אף אחד לא מרד.', 'The winter my children were born, there was a fire in the house for the first time. Nobody rebelled.')],
        ['c11_woman', L('אכלנו אוכל חם. התינוקת לא מתה. זה מה שעשינו באש שלכם.', 'We ate hot food. The baby did not die. That is what we did with your fire.')],
        ['megaera', L('נרשם. בני האדם השתמשו באש כדי לחיות. זה לא מבטל את הגנבה.', 'Entered. Mortals used the fire to live. It does not undo the theft.')],
        ['V', L('לא. אבל זה צריך להיות כתוב לידה.', 'No. But it should be written beside it.')],
      ]);
    });
    C.flag('hearth_witness', 1);
  } });
  C.side('c11_q2', { at: PT.slab, label: L('האישום שלא נאמר', 'The Unspoken Charge'), cond: () => done('c11_court'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.slab, 3, 2.4, 4.4); S.face(p, { x: PT.slab.x, z: PT.slab.z - 1.4 });
      await S.talk([
        ['none', L('לוח שבועה. רוב השורות שלמות: מי נשבע, למי, ומתי. שורה אחת נמחקה באזמל, עמוק ונקי.', 'An oath slab. Most lines are whole: who swore, to whom, and when. One line has been chiselled out, deep and clean.')],
        ['none', L('מה שנשאר ממנה: ״...נשלחה למצוא ולמסור... וחזרה...״', 'What is left of it: "...WAS SENT TO FIND AND TO DELIVER... AND RETURNED..."')],
        ['V', L('דיונה. מי מוחק שורה מלוח של בית דין?', "Dione. Who cuts a line out of a court's slab?")],
        ['dione', L('לא מישהו כועס. תראי את הקצוות. זו יד זהירה, שרצתה שהשאר יישאר קריא.', 'Not someone angry. Look at the edges. That is a careful hand, one that wanted the rest left readable.')],
        ['dione', L('והמילה היא ״חזרה״. חוזרים משליחות. מישהי נשלחה.', 'And the word is "returned". One returns from an errand. Someone was sent.')],
        ['none', L('Val מעבירה אצבע על השקע באבן. היא לא שואלת את השאלה הבאה.', 'Val runs a finger along the groove in the stone. She does not ask the next question.')],
      ]);
    });
    C.flag('oath_clue_seen', 2);
  } });

  // ---- the two chambers: either order
  await C.beat('c11_witness', async () => {
    C.checkpoint('hall');
    const l = C.lv(0); let got = 0;
    const hearth = async () => {
      await C.fight([{ type: 'skeleton', at: PT.hearth, dx: 2.5, dz: 2.5, level: l }, { type: 'shade', at: PT.hearth, dx: -1, dz: 3.4, level: l }, { type: 'skeleton', at: PT.hearth, dx: 3, dz: -2.4, level: l, delay: .8 }]);
      await C.use(PT.stoker, L('לשמוע את מבעיר האח', 'Hear the hearth-stoker'), L('גבי עדות בלשכת האח', 'Take the statement in the Chamber of the Hearth'));
      await C.scene(async () => {
        C.shot(PT.stoker, 2.8, 2.2, 4.4); S.face(p, PT.stoker);
        await S.talk([
          ['c11_stoker', L('אני הבערתי את האח של האלים. מאתיים שנה אני מחכה שמישהו ישאל אותי מה ראיתי.', 'I stoked the hearth of the gods. Two hundred years I have waited for someone to ask what I saw.')],
          ['c11_stoker', L('האש יצאה בתוך קנה של שומר. ביד קטנה. יד של ילד.', 'The fire went out in a stalk of fennel. In a small hand. The hand of a boy.')],
          ['V', L('ילד? הטיטאן שכבול על ההר הוא לא ילד.', 'A boy? The titan chained on the mountain is no boy.')],
          ['c11_stoker', L('הטיטאן בא אחר כך. הוא אמר ״זה אני״ לפני שמישהו הספיק לשאול.', 'The titan came after. He said "it was me" before anyone had the time to ask.')],
        ]);
      });
    };
    const road = async () => {
      await C.fight([{ type: 'shade', at: PT.road, dx: -2.5, dz: 2.5, level: l }, { type: 'lostsoul', at: PT.road, dx: 1, dz: 3.4, level: l }, { type: 'skeleton', at: PT.road, dx: -3, dz: -2.4, level: l, delay: .8 }]);
      await C.use(PT.driver, L('לשמוע את הרכב', 'Hear the driver'), L('גבי עדות בלשכת הדרך', 'Take the statement in the Chamber of the Road'));
      await C.scene(async () => {
        C.shot(PT.driver, 2.8, 2.2, 4.4); S.face(p, PT.driver);
        await S.talk([
          ['c11_driver', L('אני נהגתי במרכבה השחורה. מתי על הדרך חזרה. את האישה מהחתונה.', 'I drove the black chariot. I died on the road back. You are the woman from the wedding.')],
          ['V', L('מי שלח אתכם?', 'Who sent you?')],
          ['c11_driver', L('הצו נשא חותם של האולימפוס וסימן של שלושה ראשים. ״יורש חי. לא לפגוע.״ לא היינו אנשיו של האדס.', 'The order bore the seal of Olympus and a mark of three heads. "Living heir. Not to be harmed." We were never Hades\' men.')],
          ['c11_driver', L('שירתנו מלך. אני לא יכול להגיד את שמו. אף אחד מאיתנו לא יכול. הוא לקח אותו מהפה שלנו כששכר אותנו.', 'We served a king. I cannot say his name. None of us can. He took it out of our mouths when he hired us.')],
        ]);
      });
    };
    while (got !== 3) {
      S.objective(L('גבי עדות בלשכת האח (מערב) ובלשכת הדרך (מזרח)', 'Take a statement in the Chamber of the Hearth (west) and the Chamber of the Road (east)'));
      await S.goTo((got & 1) ? PT.roadIn : PT.hearthIn, () => !p.dead && ((!(got & 1) && S.near(PT.hearthIn, 4.5)) || (!(got & 2) && S.near(PT.roadIn, 4.5))));
      const k = !(got & 1) && S.near(PT.hearthIn, 4.5) ? 1 : 2;
      S.objective(null);
      C.checkpoint(k === 1 ? 'hearthIn' : 'roadIn');
      if (k === 1) await hearth(); else await road();
      got |= k;
    }
    st.gate('aisle', false);
  });

  // ---- the witness stand: which statement first, and a line read by mistake
  await C.beat('c11_trial', async () => {
    C.checkpoint('hall'); st.gate('aisle', false);
    await C.use(PT.stand, L('לעלות אל דוכן העדים', 'Step up to the witness stand'), L('הציגי את העדויות בדוכן העדים', 'Present the statements at the witness stand'));
    await C.scene(async () => {
      C.shot({ x: 1.6, z: 14.4, y: 1.6 }, 4, 3, 6.4, 1.3); S.face(p, PT.aisle);
      const k = await S.choose('megaera', L('איזו עדות תישמע ראשונה?', 'Which statement is heard first?'), [L('האש: יד של ילד', "The fire: a boy's hand"), L('הדרך: מלך בלי שם', 'The road: a king with no name')]);
      C.flag('c11_first', k + 1);
      const fire = [
        ['V', L('האש יצאה ביד של ילד. הטיטאן הודה אחר כך, לפני שנשאל.', 'The fire went out in the hand of a boy. The titan confessed afterwards, before he was asked.')],
        ['megaera', L('הודאה היא הודאה. פסק הדין נחתם לפני מאתיים שנה.', 'A confession is a confession. The sentence was sealed two hundred years ago.')],
      ], roadL = [
        ['V', L('מי שלקח את בעלי שירת מלך שאין לו שם. הצו שלו נשא את החותם שלכם, והוא זויף.', 'The men who took my husband served a king with no name. His order bore your seal, and it was forged.')],
        ['alecto', C.flag('false_order') ? L('הלוח שבידך. כן. ראינו את היד הזאת. היא לא של האולימפוס.', 'The tablet in your hands. Yes. We have seen that hand. It is not Olympus\'s.') : L('זיוף של חותם אלוהי הוא אישום רביעי. בית הדין רושם אותו.', 'To forge a divine seal is a fourth charge. The court enters it.')],
      ];
      await S.talk(k === 0 ? [...fire, ...roadL] : [...roadL, ...fire]);
      seatShot(2);
      await S.talk([
        ['tisiphone', L('בית הדין מחזיק פסק דין אחד ושני אנשים. הנידון על ההר. ו״יורש חי״ בצו העברה.', 'The court holds one sentence and two men. The condemned on the mountain. And a "living heir" on a transfer order.')],
        ['tisiphone', L('ולעניין היד שחזרה ריקה...', 'And in the matter of the hand that returned empty...')],
        ['none', L('היא מביטה ישר אל Val. ואז היא מפסיקה לקרוא.', 'She looks straight at Val. Then she stops reading.')],
        ['megaera', L('השורה הזאת לא שייכת לישיבה הזאת.', 'That line does not belong to this session.')],
        ['V', L('איזו יד? של מי?', 'What hand? Whose?')],
        ['tisiphone', L('בית הדין לא מסביר אישום שעוד לא הגיש.', 'The court does not explain a charge it has not yet laid.')],
      ]);
      seatShot(0);
      await S.talk([
        ['alecto', L('אבל שבועה אחת כן שייכת לישיבה הזאת. בחתונה שלך נשבעת לשמור עליו. לא שמרת.', 'But one oath does belong to this session. At your wedding you swore to keep him. You did not keep him.')],
        ['V', C.flag('wedding_song_paid') ? L('אני לא זוכרת את השיר מהחתונה. את השבועה אני זוכרת.', 'I do not remember the song from my wedding. The oath I remember.') : L('אני זוכרת מה נשבעתי.', 'I remember what I swore.')],
        ['alecto', L('שבועה לא נהיית לא מזיקה רק כי את מתחרטת עליה.', 'An oath does not become harmless because you regret it.')],
        ['V', L('אז תשפטו את מה שאני עושה עכשיו.', 'Then judge what I do now.')],
        ['megaera', L('זה בדיוק מה שנעשה. גשי אל הדוכן שלנו.', 'That is exactly what we shall do. Approach the bench.')],
      ]);
    });
    C.flag('oath_clue_seen', Math.max(1, C.flag('oath_clue_seen') || 0));
  });

  // ---- the Erinyes
  let b = null;
  if (!done('c11_boss')) {
    C.checkpoint('stand'); resetCourt(); st.gate('arena', false); st.gate('aisle', false);
    S.objective(L('גשי אל דוכן האריניות', 'Approach the bench of the Erinyes'));
    await S.goTo(PT.bossIn, () => p.pos.z < -30 && !p.dead); // (S.goTo: the chapter keeps the mark, so an errand done on the way gives it back)
    S.objective(null);
    const hands = AR.wit.map((W, i) => g.addInteract({ pos: W, label: L('להגיש את העדות', 'Enter the evidence'), r: 3, h: 1.4, kind: 'story', cond: () => st.here() && AR.ev && AR.lit === i && !g.cutscene, onUse: enterEvidence }));
    b = await C.boss({
      type: 'c11_erinyes', at: floorOf(0, { x: 0, z: 0 }), center: { x: AR.c.x, z: AR.c.z, r: 9.5 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: () => { AR.boss = null; resetCourt(); },
      hint: L('רק <b>אחות אחת</b> על הרצפה בכל רגע. מול טיסיפונה עמדי ב<b>גזרה הריקה</b>; כשדוכן עדים נדלק, רוצי אליו.', 'Only <b>one sister</b> is on the floor at a time. Against Tisiphone stand in the <b>bare wedge</b>; when a witness plinth lights, run to it.'),
      intro: async () => {
        C.shot({ x: 0, z: -50, y: 2.6 }, 5, 4.4, 11, 1.2);
        await S.talk([
          ['none', L('שלוש אחיות על שלושה כיסאות גבוהים. האדומה פורשת כנפיים ויורדת אל הרצפה.', 'Three sisters on three high seats. The red one spreads her wings and comes down to the floor.')],
          ['alecto', L('אחת תוקפת. אחת חותמת. אחת רושמת. ואנחנו מתחלפות.', 'One strikes. One seals. One records. And we take turns.')],
        ]);
        S.toast(L('<b>אלקטו</b> על הרצפה: קו של שוט, וחרוט קרוב. האחרות רק צופות, בינתיים.', '<b>Alecto</b> is on the floor: a whip line, and a close cone. The others only watch, for now.'), 8000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>התפקידים מתחלפים.</b> מגרה: שני עיגולים כובלים. טיסיפונה: עמדי בגזרה הריקה. היושבת חותמת מרחוק.', '<b>The roles turn.</b> Megaera: two binding circles. Tisiphone: stand in the bare wedge. The seated one seals from afar.')
        : L('<b>שבירת הראיות:</b> כל האולם נפגע, חוץ מליד <b>דוכן העדים המואר</b>. געי בו כדי לעצור את פסק הדין.', '<b>Evidence break:</b> the whole court is struck, except by the <b>lit witness plinth</b>. Touch it to stay the verdict.'), 7000),
    });
    for (const it of hands) g.removeInteract(it);
    try { b.dispose(); } catch (e) { b.rig?.root?.removeFromParent(); } g.enemies = g.enemies.filter((e) => e !== b);
    AR.boss = null; litOff(); showSeats(); // all three back on their seats
    C.story.done.add('c11_boss'); g.autosave();
  }

  // ---- the summons that will not write
  await C.beat('c11_end', async () => {
    C.checkpoint('bossIn'); AR.boss = null; showSeats(); seats();
    await C.scene(async () => {
      C.shot({ x: 0, z: -50, y: 2.8 }, 5, 4.6, 12, 1.3); S.face(p, { x: 0, z: -56 }); S.music('fate');
      await S.talk([
        ['none', L('שלוש האחיות חוזרות אל הכיסאות. אף אחת מהן לא מרימה יד. הכנפיים נסגרות.', 'The three sisters return to their seats. None of them raises a hand. The wings fold.')],
        ['alecto', L('היא לא ברחה מהשוט.', 'She did not run from the lash.')],
        ['megaera', L('היא לא שברה את החותם. היא יצאה ממנו.', 'She did not break the seal. She walked out of it.')],
        ['tisiphone', L('נרשם. האישה החיה עומדת מאחורי השבועה שלה. בית הדין ישמע את העניין שלה.', 'Entered. The living woman stands behind her oath. The court will hear her matter.')],
      ]);
      seatShot(1);
      await S.talk([
        ['megaera', L('בית הדין מזמן לדין את קונה הצווים המזויפים. את המלך של המרכבה השחורה.', 'The court summons the buyer of the forged orders. The king of the black chariot.')],
        ['none', L('היא חורטת את ההזמנה בלוח. החרט עובר על האבן, ולא משאיר סימן.', 'She cuts the summons into a tablet. The stylus crosses the stone, and leaves no mark.')],
        ['megaera', L('...בית הדין לא יכול לזמן מלך שאין לו שם.', '...The court cannot summon a king who has no name.')],
        ['V', L('אז הוא מחוץ לחוק שלכם. בגלל זה הוא ויתר על השם.', 'Then he is outside your law. That is why he gave the name up.')],
      ]);
      seatShot(2);
      await S.talk([
        ['tisiphone', L('אדון הבית הזה שומר את השמות שהחיים משליכים. הוא יכול לקרוא לו בשמו. אנחנו לא.', 'The lord of this house keeps the names the living throw away. He can name him. We cannot.')],
        ['tisiphone', L('התיק עובר אל האדס, עם הסתירה שלו: הנידון על ההר והיורש שבצו אינם בהכרח אותו אדם.', 'The case goes up to Hades, with its contradiction: the condemned on the mountain and the heir on the order are not of necessity one man.')],
        ['V', L('ובעלי? הוא עד, או נאשם?', 'And my husband? Is he a witness, or the accused?')],
        ['alecto', L('את זה בית הדין עוד לא יודע. וזה מה שצריך להפחיד אותך.', 'That, the court does not yet know. And that is what ought to frighten you.')],
      ]);
      C.shot(PT.door, 4, 3.4, 8, 1.4);
      const dn = g.npcs.dione; if (dn) { dn.pos.set(PT.door.x - 2.2, 0, PT.door.z + 2.2); dn.rig.root.rotation.y = angOf(dn.pos, p.pos); }
      await S.talk([
        ['none', L('דיונה פותחת את הדלת השחורה שמאחורי הדוכן. מדרגות יורדות ממנה אל אור כחול.', 'Dione opens the black door behind the bench. A stair goes down from it into blue light.')],
        ['dione', L('מכאן אני לא ממשיכה. הוא כבר יודע שאת באה. הוא אמר שהוא חייב לך.', 'I go no further than this. He already knows you are coming. He said he owes you.')],
      ]);
      C.flag('court_case_open', 1);
      await g.fade(1, 1.4);
      await S.say('none', L('על הלוח של מגרה, במקום שבו היה צריך להיות שם, נשארה רק שריטה חלקה.', "On Megaera's tablet, where a name should have been, there is only a smooth scratch."));
    });
  });
}

export default { n: 11, title: L('בית הדין של השבועות השבורות', 'The Court of Broken Oaths'), setup, stage, run };
