// Chapter 7: A Thousand Honest Lies (Roy 25.11, campaign package CH07; the brief's reconciliation: this is Medusa's sanctuary
// on the Last Island, and the Mirror Oracle is Medusa's mirror). Thaleia lands Val on a white beach under statues that all
// face the sea. The keeper, Ione, has the mirror's bell hung again; three panes show three true things in a misleading
// order; behind a sealed door the mirror itself takes Val for a witness without leave. When its glass falls, Medusa is
// sitting behind it: Val delivers "Hades remembers" and is given the stone that makes no statues.
// Stage: the beach and statue path, the bell court (and a guarded alcove), the hall of panes, two galleries (fire, chain),
// the sealed door, the mirror chamber (arena: three mirror frames). Boss: THE MIRROR ORACLE (false procession: find the
// true image; mirror beams; the witness seal; the folded chamber).
// Beats: c7_shore c7_bell c7_visions c7_choice c7_boss c7_medusa c7_end. Optional: c7_q1 (Ione: The Bell Without a Voice),
// c7_q2 (Three Fragments). Flags set: cf_oracle_record, cf_chain_warning_seen, cf_medusa_stone (the third of the three
// things), cf_c7_route (1 fire, 2 chain), cf_ione_bell, cf_fragments. Reads: cf_forged_transfer_found, cf_salt.
import * as THREE from '../three.module.min.js';
import { L } from '../text.js';
import { NAMES } from '../i18n.js';
import { box, tcyl, ball, cone } from '../models.js';
import { addOutline } from '../render.js';
import { makeVillager, villagerLook, makeMedusa } from '../cast.js';
import { angTo } from '../entities.js';
import { teleCircle } from '../boss.js';
import { registerCBoss } from './cboss.js';
import { V3, angOf } from './stage.js';

Object.assign(NAMES, {
  ione: { n: { he: 'יונה', en: 'Ione' }, c: '#c8b8e8' },
  c7_oracle: { n: { he: 'המראה', en: 'The Mirror' }, c: '#dfe8ff' },
});
NAMES.medusa ||= { n: { he: 'מדוזה', en: 'Medusa' }, c: '#9ac87a' };
NAMES.thaleia ||= { n: { he: 'תלאיה', en: 'Thaleia' }, c: '#5ac8c8' };
const seedOf = (from, woman) => { for (let s = from; s < from + 60; s++) { const k = villagerLook(s); if (k.female === woman && !k.elder && !k.child) return s; } return from; };

// ---------------------------------------------------------------- the mirror: a tall glass in a silver frame, an ivory mask over it, two hands of its own
function oracleParts(body) {
  const SI = '#b8bcc8', SI2 = '#8a8e9c', IV = '#efe8d8', VI = '#6a4a9a', GL = '#dfe8ff';
  ball(body, .56, VI, 0, 1.55, -.05, 1).scale.set(1.08, 1.5, .16); // the back plate
  ball(body, .5, GL, 0, 1.55, .02, 1, { basic: true, noShadow: true }).scale.set(1, 1.5, .1); // the glass
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, m = box(body, .2, .09, .12, i % 2 ? SI : SI2, Math.sin(a) * .56, 1.55 + Math.cos(a) * .84, 0); m.rotation.z = -a; }
  const hang = cone(body, .46, 1.15, VI, 0, .45, -.04, 7); hang.rotation.x = Math.PI; hang.scale.z = .5; // the drape under it, to a point
  box(body, .12, .5, .05, '#4a3470', 0, .62, .1); tcyl(body, .5, .56, .1, SI2, 0, .98, -.02, 8).scale.z = .45;
  ball(body, .2, IV, 0, 2.62, .04, 1).scale.set(.9, 1.15, .7); // the mask
  for (const s of [-1, 1]) { box(body, .08, .025, .03, VI, s * .075, 2.66, .18, { basic: true, noShadow: true }); cone(body, .05, .34, SI, s * .2, 2.84, -.02, 4).rotation.z = -s * .5; }
  cone(body, .05, .42, SI, 0, 2.95, -.02, 4);
}
function makeMirrorOracle() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  oracleParts(body);
  const lamp = ball(body, .075, '#c8a0ff', 0, 2.38, .16, 1, { basic: true, noShadow: true }); lamp.material = lamp.material.clone();
  const hands = [];
  for (const s of [-1, 1]) { const h = new THREE.Group(); h.position.set(s * .95, 1.45, .25); body.add(h); ball(h, .1, '#efe8d8', 0, 0, 0, 1).scale.set(.8, 1.1, .5); for (let i = 0; i < 3; i++) box(h, .03, .16, .03, '#efe8d8', (i - 1) * .055, .16, 0); tcyl(h, .07, .09, .12, '#b8bcc8', 0, -.14, 0, 6); hands.push(h); }
  addOutline(root, (m) => m.material.isMeshBasicMaterial);
  return { root, body, hands, lamp, t: 0, k: 0, s: { scale: 1 } };
}
function animateOracle(rig, dt, an) {
  rig.t += dt; const want = an.windup > 0 ? 1 : 0; rig.k += (want - rig.k) * Math.min(1, dt * 6);
  rig.body.position.y = .3 + Math.sin(rig.t * 1.7) * .07 + rig.k * .25;
  rig.body.rotation.x = an.stagger > 0 ? .3 : 0; rig.body.rotation.z = Math.sin(rig.t * .9) * .03;
  for (let i = 0; i < 2; i++) { const h = rig.hands[i]; h.position.y = 1.45 + Math.sin(rig.t * 2.1 + i * 2) * .06 + rig.k * .75; h.rotation.z = (i ? -1 : 1) * rig.k * .6; }
}

// ---------------------------------------------------------------- the chamber: three mirror places; two images that are not it
const AR = { c: { x: 0, z: -70 }, r: 15, at: 0, shown: false, hx: 0, hz: 0, dec: [], g: null, glass: [], cueT: 0 };
const SPOT = [{ x: 0, z: -80 }, { x: -8.7, z: -65 }, { x: 8.7, z: -65 }];
const fv = new THREE.Vector3(), PUFF = { colors: ['#ffffff', '#dfe8ff', '#8a6ad0'], speed: 4, life: .6, gravity: -1, spread: 1 };
const puff = (g, x, z, n = 14) => g.fx.spawn(fv.set(x, 1.6, z), n, PUFF);
const nearHit = (v) => Math.hypot(v.pos.x - AR.hx, v.pos.z - AR.hz) < 6.2 + (v.radius || .4);
function blink(b, i) { puff(b.g, b.pos.x, b.pos.z); AR.at = i; b.pos.x = SPOT[i].x; b.pos.z = SPOT[i].z; b.pos.y = b.groundY(); b.facing = angTo(b.pos, AR.c); puff(b.g, b.pos.x, b.pos.z); b.g.S.sfx('stone_whoosh', { vol: .6 }); }
function hideDecoys() { for (const d of AR.dec) { d.live = false; d.grp.visible = false; d.T = null; } }
function dropDecoy(b, d, quiet) { d.live = false; d.grp.visible = false; puff(b.g, d.grp.position.x, d.grp.position.z, 18); if (d.T) { const i = b.teles.indexOf(d.T); if (i >= 0) b.teles.splice(i, 1); d.T.kill(); d.T = null; } if (!quiet) { b.g.S.sfx('pan_bell'); b.say(L('רק השתקפות', 'Only a reflection'), 'miss'); } }
function resetArena() { hideDecoys(); AR.shown = false; AR.at = 0; }
const BEAM = [{ t: 'lane', len: 30, w: 2.5, a: 0 }, { t: 'lane', len: 30, w: 2.5, a: 0 }, { t: 'lane', len: 30, w: 2.5, a: 0 }];

function setup() {
  registerCBoss('c7_oracle', {
    name: L('המראה של מדוזה', "Medusa's Mirror"), title: L('האורקל שלימדו אותו לשמור על מה שראה', 'The oracle that was taught to guard what it saw'),
    make: makeMirrorOracle, animate: animateOracle, hp: 940, dmg: 22, speed: 0, still: true, radius: 1.05, height: 2.9, hy: 1.6, scale: 1.25, keep: 3, color: '#b8bcc8', splash: ['#ffffff', '#dfe8ff', '#8a6ad0'],
    leash: { x: AR.c.x, z: AR.c.z, r: 14 }, yield: true, gap: 1.2, firstWait: 2.2,
    phases: [
      { hp: 1, attacks: ['procession', 'beam'] },
      { hp: .7, attacks: ['procession', 'beam', 'seal'] },
      { hp: .35, attacks: ['procession', 'beam', 'seal', 'invert'], onEnter: (b) => { hideDecoys(); blink(b, (AR.at + 1) % 3); } },
    ],
    attacks: {
      // False Procession: the bell; three images in the three frames. The true one stirs first (its hands rise at once, the
      // others half a beat late). The two false ones burst; by the true one she is safe and it stands open. Walking into a false one dissolves it.
      procession: { wind: 2.4, rec: 2.6, weight: 2, cd: 6, noHit: true, noFace: true, sfxWind: 'bell', sfxHit: 'pan_bell', shake: .2, shapes: () => [],
        begin(b, A) {
          let i = Math.floor(b.rnd() * 3) % 3; if (i === AR.at) i = (i + 1) % 3; blink(b, i); A.free = !AR.shown; AR.shown = true; AR.cueT = 0;
          let j = 0; for (let s = 0; s < 3; s++) { if (s === i) continue; const d = AR.dec[j++]; d.grp.position.set(SPOT[s].x, 0, SPOT[s].z); d.grp.rotation.y = angTo(SPOT[s], AR.c); d.grp.visible = true; d.live = true; d.T = teleCircle(b.g, SPOT[s].x, SPOT[s].z, 6.2); b.teles.push(d.T); }
          b.rig.lamp.scale.setScalar(2.6);
        },
        step(b, A, dt, k) {
          if (k >= 1) return; AR.cueT += dt;
          const p = b.g.player.pos;
          for (let j = 0; j < 2; j++) { const d = AR.dec[j]; if (!d.live) continue; d.T.set(k); if (Math.hypot(p.x - d.grp.position.x, p.z - d.grp.position.z) < 2.3) dropDecoy(b, d); }
        },
        strike(b, A) {
          for (let j = 0; j < 2; j++) { const d = AR.dec[j]; if (!d.live) continue; AR.hx = d.grp.position.x; AR.hz = d.grp.position.z; d.T = null; if (!A.free) b.hurtAll(nearHit, 1.1 * (b.g.flags.c_easy ? .65 : 1), { heavy: true }); dropDecoy(b, d, true); }
          b.rig.lamp.scale.setScalar(1); b.vuln = 2.6; b.say(A.free ? L('זאת האמיתית!', 'That one is real!') : L('חשופה!', 'Opening!'));
        },
        end() { hideDecoys(); } },
      // Mirror Beam: three lines on the floor from the glass, a third of a turn apart. Stand in a wedge between them.
      beam: { wind: 1.8, rec: 2, mul: 1.1, sfxWind: 'boss_hiss', sfxHit: 'lightning', fx: ['#ffffff', '#dfe8ff', '#8a6ad0'],
        shapes: (b) => { const a = angTo(b.pos, b.g.player.pos) + (b.phase > 1 ? (b.rnd() - .5) * .5 : 0); BEAM[0].a = a; BEAM[1].a = a + 2.094; BEAM[2].a = a - 2.094; return BEAM; } },
      // Witness Seal: a ring that follows her, then holds still and closes
      seal: { wind: 1.6, rec: 1.5, cd: 5, mul: 1, noFace: true, shapes: [{ t: 'circle', r: 3.4, at: 'player', track: .72 }], sfxWind: 'thread', fx: ['#ffffff', '#c8a0ff', '#6a4a9a'] },
      // Inverted Stage (simplified): the chamber folds inward: only the middle of the floor is left; then the mirror stands in another frame
      invert: { wind: 2.4, rec: 3, cd: 15, mul: 1.2, noFace: true, sfxWind: 'bell', sfxHit: 'quake_slam', shapes: [{ t: 'ring', r0: 4.6, r1: 16.5, at: AR.c }],
        begin(b) { b.say(L('החדר מתקפל! אל האמצע', 'The chamber folds! To the middle'), 'miss'); },
        strike(b) { blink(b, (AR.at + 1 + Math.floor(b.rnd() * 2)) % 3); b.vuln = 1.4; } },
    },
    onSpawn(b) { resetArena(); b.pos.x = SPOT[0].x; b.pos.z = SPOT[0].z; },
    onUpdate(b) { if (!b.act && AR.dec[0] && (AR.dec[0].live || AR.dec[1].live)) hideDecoys(); },
    onYield() { hideDecoys(); },
  });
}

// ---------------------------------------------------------------- the stage
const PT = {
  start: { x: 0, z: 48, face: Math.PI }, ione: { x: 3.2, z: 41 }, path: { x: 0, z: 34 },
  court: { x: 0, z: 19 }, bell: { x: -6.2, z: 21.5 }, dead: { x: 0, z: 10.8 }, alcoveIn: { x: -11, z: 16 }, alcove: { x: -18, z: 15 }, clapper: { x: -20.5, z: 14.4 }, ione2: { x: 4.6, z: 20.5 },
  hall: { x: 0, z: -12 }, pane1: { x: -7.2, z: -13 }, pane2: { x: 7.2, z: -13 }, pane3: { x: 0, z: -20.6 }, plinth: { x: 4.6, z: -6.4 }, ione3: { x: -3.4, z: -7.4 },
  fire: { x: -13, z: -33 }, fireW: { x: -15.6, z: -34.6 }, chain: { x: 13, z: -33 }, chainW: { x: 15.6, z: -34.6 },
  door: { x: 0, z: -46 }, bossIn: { x: 0, z: -57.5 }, boss: { x: SPOT[0].x, z: SPOT[0].z }, medusa: { x: 0, z: -83.6 }, shard: { x: 0, z: -77.5 },
};
function stage(g) {
  AR.g = g;
  return {
    name: L('האי האחרון: מקדש המראה', 'The Last Island: the Sanctuary of the Mirror'), points: PT, music: 'temple', surface: 'stone', seed: 7, edge: 'cliff', rim: 3.6,
    shapes: [{ c: [0, 47], r: 6.5 }, { a: [0, 42], b: [0, 30], w: 3.4 }, { c: [0, 19], r: 11 }, { a: [-9, 17], b: [-15, 15.5], w: 2.6 }, { c: [-18.5, 15], r: 5 },
      { a: [0, 9], b: [0, -3], w: 3.2 }, { c: [0, -13], r: 10.5 }, { a: [-6, -19], b: [-13, -33], w: 3 }, { a: [6, -19], b: [13, -33], w: 3 }, { c: [-13, -33], r: 5.5 }, { c: [13, -33], r: 5.5 },
      { a: [-13, -34], b: [0, -46], w: 3 }, { a: [13, -34], b: [0, -46], w: 3 }, { c: [0, -46], r: 5 }, { a: [0, -49], b: [0, -56], w: 3 }, { c: [AR.c.x, AR.c.z], r: AR.r }, { c: [0, -84], r: 3.6 }],
    gates: { arena: { a: [-3.2, -52.6], b: [3.2, -52.6], closed: true, color: '#8a8e9c' } },
    sky: { sun: '#fff0e0', sunI: .95, sky: '#c4c0d8', ground: '#6a6478', hemiI: 1.5, fog: '#a098bc', night: .04, fogNear: 20, fogFar: 86 },
    paint(x, z, inside, d, h) {
      if (!inside) return h < .4 ? '#9a92ac' : h < .75 ? '#8c84a0' : '#a69eb6';
      if (z > 41) return h < .5 ? '#ddd6c8' : '#d2cabb'; // the white beach
      if (z < -54) { const r = Math.hypot(x - AR.c.x, z - AR.c.z); if (r < 4.6) return (Math.floor(Math.atan2(x - AR.c.x, z - AR.c.z) * 3 / Math.PI + 6) & 1) ? '#d8d0ea' : '#beb2dc'; return r < AR.r - 1 ? ((Math.floor(r / 2.1) & 1) ? '#b0a6cc' : '#9c90be') : '#7e72a4'; } // the chamber: a pale rose at its heart, rings of lilac stone
      if (d > -.9) return '#8478a6';
      return (Math.floor(x / 1.7) + Math.floor(z / 1.7)) & 1 ? '#d2cbbe' : '#beb6a8'; // ivory paving
    },
    build(K) {
      const { P } = K, IV = '#ece6da', SI = '#b8bcc8', VI = '#6a4a9a';
      // the beach and the path: those who came before, all facing the sea
      K.prop(P.makeBoat(), -6.5, 51.5, 1.9, 1.2);
      for (const [x, z, s, r] of [[-3.6, 39.5, 1, 0], [3.7, 36, 3, .2], [-3.8, 33.4, 5, -.2], [3.6, 31, 8, .1], [-8.2, 25.5, 11, .3], [8.4, 24.4, 14, -.3], [-8.6, 12.6, 17, .5], [8.2, 11.6, 20, -.4]]) K.prop(P.makePetrified(s), x, z, r);
      K.rock(-5, 44.5, .8, '#c8c2b8'); K.rock(5.4, 49, .6, '#c8c2b8');
      // the bell court: columns, the empty bracket, the dead mirror at its far end
      for (const [x, z] of [[-7.4, 26], [7.4, 26], [-10, 19], [10, 19], [-5.6, 10.6], [5.6, 10.6]]) K.column(x, z, 4.2, IV);
      K.tcyl(K.stat, .1, .13, 3, SI, PT.bell.x - 1, 1.5, PT.bell.z, 6); K.box(K.stat, 1.2, .1, .1, SI, PT.bell.x - .5, 2.95, PT.bell.z); K.circ(PT.bell.x - 1, PT.bell.z, .3);
      const bl = K.dyn(PT.bell.x, 0, PT.bell.z); cone(bl, .34, .5, '#c8a85a', 0, .27, 0, 8); tcyl(bl, .05, .05, .12, '#8a6a30', 0, .56, 0, 5); K.P.bake(bl); AR.bell = bl;
      K.slab(PT.dead.x, PT.dead.z - 1.4, 2.6, .5, .3, SI); const dm = K.box(K.stat, 2, 3.2, .14, '#5a5870', PT.dead.x, 1.9, PT.dead.z - 1.4); dm.castShadow = true; K.box(K.stat, 2.3, .16, .2, SI, PT.dead.x, 3.56, PT.dead.z - 1.4); K.boxCol(PT.dead.x, PT.dead.z - 1.4, 1.2, .3);
      K.prop(P.makeAltar(2), 5.4, 16.2, -.5, .5); K.lamp(0, 3.4, 18, '#e8d8ff', 15, 1.3);
      // the alcove
      K.column(-21.4, 17.6, 2.6, IV, { broken: true }); K.rock(-16, 11.6, .8, '#b0a8bc'); K.slab(PT.clapper.x, PT.clapper.z, 1.1, .8, .5, SI, .3); K.brazier(-21, 12.4, '#c8a0ff', { stand: '#6a6878' });
      // the hall of panes: three tall glasses, each with its lamp
      for (const [pt, r] of [[PT.pane1, 1.2], [PT.pane2, -1.2], [PT.pane3, 0]]) {
        const ox = pt.x + Math.sin(r + Math.PI) * 1.6, oz = pt.z + Math.cos(r + Math.PI) * 1.6;
        const f = K.box(K.stat, 1.9, 3.4, .16, VI, ox, 1.85, oz); f.rotation.y = r; f.castShadow = true;
        const gl = K.box(K.stat, 1.6, 3, .2, '#dfe8ff', ox, 1.85, oz, { basic: true, noShadow: true }); gl.rotation.y = r;
        K.slab(ox, oz, 2.3, .7, .3, SI, r); K.circ(ox, oz, 1); K.lamp(pt.x, 2.6, pt.z, '#d8c8ff', 9, 1.2);
      }
      for (const [x, z] of [[-9.2, -6], [9.2, -6], [-5, -22.4], [5, -22.4]]) K.column(x, z, 4.4, IV);
      K.slab(PT.plinth.x + .9, PT.plinth.z + .9, 1.2, 1.2, .8, SI, .4); K.circ(PT.plinth.x + .9, PT.plinth.z + .9, .8);
      // the two galleries: a carved wall each, a brazier
      K.wall([-18.6, -31.5], [-16.6, -37.6], 2.8, '#cfc8d8'); K.brazier(-17, -29.6, '#ffb060'); K.column(-9.4, -36.6, 3.2, IV, { broken: true });
      K.wall([18.6, -31.5], [16.6, -37.6], 2.8, '#cfc8d8'); K.brazier(17, -29.6, '#9fb8ff'); K.column(9.4, -36.6, 3.2, IV, { broken: true });
      // the sealed door and the chamber: three silver frames, a rim of columns, Medusa's room behind the far one
      K.column(-4.2, -50.6, 4.6, IV); K.column(4.2, -50.6, 4.6, IV);
      for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * Math.PI * 2; if (Math.abs(Math.sin(a)) < .25) continue; K.column(AR.c.x + Math.sin(a) * (AR.r + .7), AR.c.z + Math.cos(a) * (AR.r + .7), 4.8, IV); }
      for (let s = 0; s < 3; s++) { const q = SPOT[s], a = Math.atan2(AR.c.x - q.x, AR.c.z - q.z), bx = q.x - Math.sin(a) * 2.2, bz = q.z - Math.cos(a) * 2.2;
        if (s) { const f = K.box(K.stat, 3.2, 4.6, .2, SI, bx, 2.5, bz); f.rotation.y = a; f.castShadow = true; }
        else { for (const sx of [-1, 1]) K.box(K.stat, .3, 4.6, .3, SI, bx + sx * 1.5, 2.3, bz).castShadow = true; K.box(K.stat, 3.4, .3, .3, SI, bx, 4.7, bz); K.circ(bx - 1.5, bz, .3); K.circ(bx + 1.5, bz, .3); } // (the middle frame is a doorway once its glass has fallen)
        const gl = K.box(K.root, 2.8, 4.2, .26, s ? '#cfd8f4' : '#e6ecff', bx, 2.5, bz, { basic: true, noShadow: true }); gl.rotation.y = a; gl.userData.dynamic = true; AR.glass[s] = gl;
        K.slab(bx, bz, 3.6, .8, .3, '#8a8e9c', a); if (s) K.boxCol(bx, bz, 1.7, .4, -a); }
      K.brazier(-10.6, -59, '#c8a0ff', { stand: '#6a6878' }); K.brazier(10.6, -59, '#c8a0ff', { stand: '#6a6878' }); K.brazier(-6.4, -82.4, '#c8a0ff', { stand: '#6a6878' }); K.brazier(6.4, -82.4, '#c8a0ff', { stand: '#6a6878' });
      K.slab(PT.medusa.x, PT.medusa.z - 1.2, 1.6, .9, .5, '#8a8e9c');
      // the two false images (drawn baked: a few draws each), hidden until the procession
      for (let j = 0; j < 2; j++) { const grp = K.dyn(0, 0, 0), body = new THREE.Group(); body.position.y = .3; grp.add(body); oracleParts(body); grp.scale.setScalar(1.25); K.P.bake(grp); grp.visible = false; AR.dec.push({ grp, live: false, T: null }); }
      K.tick((dt, tt) => { for (let j = 0; j < 2; j++) { const d = AR.dec[j]; if (d.live) d.grp.position.y = AR.cueT > .55 ? .32 + Math.sin(tt * 1.7 + j) * .08 : 0; } });
    },
  };
}

// ---------------------------------------------------------------- the chapter
async function run(C) {
  const { g, S, st, p, done } = C;
  const IS = seedOf(52, true), ionePt = done('c7_visions') ? PT.ione3 : done('c7_shore') ? PT.ione2 : PT.ione;
  let ione = C.npc('ione', makeVillager(IS), ionePt, angOf(ionePt, done('c7_shore') ? PT.court : PT.start));
  const moveIone = (pt, look) => { ione = C.npc('ione', ione.rig, pt, angOf(pt, look)); };
  if (!done('c7_bell')) { AR.bell.position.set(PT.bell.x, 0, PT.bell.z); } else AR.bell.position.set(PT.bell.x - .1, 2.36, PT.bell.z);
  AR.open = done('c7_medusa'); st.block((x, z) => z < -81.7 && !AR.open); // (her room behind the middle frame: shut until the glass falls)
  if (done('c7_boss')) AR.glass[0].visible = false;

  // ---- the beach
  await C.beat('c7_shore', async () => {
    await C.scene(async () => {
      C.shot(PT.path, 8, 8, 13, 1.2); C.card();
      await S.wait(3.2);
      await S.talk([
        ['none', L('שני לילות דרומה. לאי האחרון אין נמל: רק חוף לבן, ושביל בין פסלים שכולם פונים אל הים.', 'Two nights south. The Last Island has no harbour: only a white beach, and a path between statues that all face the sea.')],
        ['thaleia', L('שלוש גאויות אני מחכה. לא ארבע. ואל תסתכלי לשום דבר בעיניים.', "I wait three tides. Not four. And don't look anything in the eye.")],
      ]);
      C.shot(PT.ione, 3.4, 2.6, 5); S.face(p, PT.ione);
      await S.talk([
        ['ione', L('באת מהים. אלה שבאים מהים עוד רוצים משהו. עמדי כאן, איפה שהפסלים לא מסתכלים.', "You came by sea. The ones who come by sea still want something. Stand here, where the statues aren't looking.")],
        ['V', L('אני מחפשת את מדוזה.', "I'm looking for Medusa.")],
        ['ione', L('כולם חיפשו. כולם עדיין כאן.', 'They all were. They are all still here.')],
        ['V', L('יש לי מסר בשבילה. ואני צריכה לדעת מה המראה שלה ראתה: אדם חי שהועבר בנמל, תחת חותם מזויף.', 'I have a message for her. And I need what her mirror saw: a living man moved through a harbour under a forged seal.')],
        ['ione', L('יונה. אני שומרת על המקום. המראה לא עונה לאיש מאז שהפעמון שלה נפל. תלי אותו בחזרה, והיא תתעורר.', 'Ione. I keep this place. The mirror answers no one since its bell fell. Hang it again and it will wake.')],
        ['ione', L('אני כבר לא מטפסת לשם. הסתכלתי פעם אחת, רק בזווית העין. זה לקח ממני רק את הזווית.', 'I no longer climb up there. I looked once, only from the corner of my eye. It took only the corner of me.')],
        ['none', L('היא מרימה את שולי השמלה. כף הרגל השמאלית שלה, עד הקרסול, היא אבן אפורה.', 'She lifts the hem of her dress. Her left foot, to the ankle, is grey stone.')],
      ]);
    });
  });

  // ---- the bell, and the cue
  await C.beat('c7_bell', async () => {
    C.checkpoint('start');
    await C.reach(PT.court, 5, L('עלי אל חצר הפעמון', 'Go up to the bell court'));
    moveIone(PT.ione2, PT.court);
    await C.use(PT.bell, L('לתלות את הפעמון', 'Hang the bell'), L('תלי את הפעמון על הזרוע שלו', 'Hang the bell back on its bracket'));
    await C.scene(async () => {
      AR.bell.position.set(PT.bell.x - .1, 2.36, PT.bell.z); S.sfx('clang');
      C.shot(PT.dead, 5, 4, 8, 1.4); await S.wait(.6); S.sfx('bell'); await S.wait(1.1);
      await S.talk([
        ['none', L('בלי ענבל הפעמון נותן רק צליל עמום. אבל המראה המתה שבקצה החצר מתבהרת, ובתוכה עומדות שלוש Val.', 'Without a clapper the bell gives only a dull note. But the dead mirror at the end of the court clears, and three Vals stand in it.')],
        ['none', L('שתיים מהן מרימות את הראש יחד עם ההד. אחת מרימה אותו חצי פעימה קודם.', 'Two of them lift their heads with the echo. One lifts hers half a beat before it.')],
        ['ione', L('זאת את. האמת תמיד זזה ראשונה. ההשתקפויות רק עונות לה.', 'That one is you. The true thing always moves first. Reflections only answer it.')],
        ['ione', L('זכרי את זה למעלה. מי שרץ אל השתקפות, נשרף ממנה. מי שעומד ליד האמת, בטוח.', 'Remember it up there. Run to a reflection and it burns you. Stand by the true one and you are safe.')],
      ]);
    });
    S.toast(L('<b>הפעמון מצלצל:</b> הדמות האמיתית זזה <b>ראשונה</b>, השאר חצי פעימה אחריה.', '<b>When the bell rings:</b> the true image moves <b>first</b>, the others half a beat behind.'), 9000);
  });

  // ---- optional: the clapper in the alcove
  C.side('c7_q1', { at: PT.ione2, label: L('יונה: הפעמון בלי קול', 'Ione: The Bell Without a Voice'), cond: () => done('c7_bell') && !done('c7_visions'), run: async () => {
    await C.scene(async () => { await S.talk([
      ['ione', L('הענבל שלו נפל לגומחה שממערב, ביום שהמראה התחילה לשמור. מאז יושבים שם צללים שהיא השאירה.', 'Its clapper fell into the alcove to the west, the day the mirror began to guard. Shades it left behind have sat there since.')],
      ['ione', L('פעמון בלי קול הוא רק כובע של ארד. הביאי לי אותו.', 'A bell without a voice is only a bronze hat. Bring it to me.')],
    ]); });
    await C.reach(PT.alcove, 3.5, L('הגיעי אל הגומחה המערבית', 'Reach the west alcove'));
    const l = C.lv(0);
    await C.fight([{ type: 'shade', at: PT.alcove, dx: -1, dz: 1.5, level: l }, { type: 'shade', at: PT.alcove, dx: 1, dz: -1.5, level: l }, { type: 'lostsoul', at: PT.alcove, dx: -2, dz: -1, level: l, delay: .8 }]);
    await C.use(PT.clapper, L('לקחת את הענבל', 'Take the clapper'), L('קחי את הענבל', 'Take the clapper'));
    await C.use(PT.bell, L('לצלצל בפעמון', 'Ring the bell'), L('החזירי את הענבל לפעמון וצלצלי', 'Set the clapper in the bell and ring it'));
    await C.scene(async () => {
      C.shot(PT.dead, 5, 4, 8, 1.4); S.sfx('bell'); await S.wait(1.4);
      await S.talk([
        ['none', L('הפעם הצליל נקי. במראה המתה עומדת רק דמות אחת, והיא לא Val: אישה צעירה, יחפה, בשתי רגליים של בשר.', 'This time the note is clean. One figure stands in the dead mirror, and it is not Val: a young woman, barefoot, on two feet of flesh.')],
        ['ione', L('הנה היא. חשבתי שהמראה שכחה אותי.', 'There she is. I thought the mirror had forgotten me.')],
        ['V', L('היא לא שוכחת. זאת כל הבעיה שלה.', "It doesn't forget. That's its whole trouble.")],
        ['ione', L('השתקפות שלא עושה רע לאיש. גם זה קיים. קחי את זה איתך למעלה.', 'A reflection that harms no one. That exists too. Take that up with you.')],
      ]);
    });
    C.flag('ione_bell', 1);
  } });

  // ---- three panes
  await C.beat('c7_visions', async () => {
    C.checkpoint('court');
    await C.reach(PT.hall, 5, L('היכנסי אל היכל הלוחות', 'Enter the hall of panes'));
    moveIone(PT.ione3, PT.hall);
    await S.say('ione', L('שלושה לוחות. כל אחד ראה דבר אחד, וכל אחד אומר אמת. אל תסיקי מהם יותר ממה שהם מראים.', 'Three panes. Each saw one thing, and each tells the truth. Do not take more from them than they show.'));
    const pane = async (pt, lines) => { await C.use(pt, L('להביט בלוח', 'Look into the pane'), L('הביטי בשלושת הלוחות', 'Look into the three panes')); await C.scene(async () => { C.shot(pt, 3.2, 2.8, 4.6, 1.6); g.flash?.(.35, '#d8c8ff'); S.sfx('thread'); await S.wait(.5); await S.talk(lines); }); };
    await pane(PT.pane1, [
      ['none', L('יד של ילד, קטנה, עם כוויה לרוחב כף היד. היא נושאת גחלת בתוך קנה של שומר. הילד רץ. הוא צוחק.', "A boy's hand, small, burned across the palm. It carries a coal inside a fennel stalk. The boy is running. He is laughing.")],
      ['V', L('ילד. ילד נשא אותה.', 'A child. A child carried it.')],
    ]);
    await pane(PT.pane2, [
      ['none', L('יד מבוגרת, רחבה, מושטת קדימה, פרקי הידיים צמודים. מניחים עליה שלשלת, והיד נסגרת עליה כמו על דבר שמקבלים.', 'An older hand, broad, held out, wrists together. A chain is laid across it, and the hand closes on it the way one takes a thing offered.')],
      ['V', L('לא תפסו אותו. הוא לקח אותה.', "He wasn't caught. He took it.")],
    ]);
    await pane(PT.pane3, [
      ['none', L('אישה עומדת לבדה על החול של אצטדיון. מסביב שאגה של קהל. היא מחזיקה משהו באגרוף, והלוח לא מראה מה.', 'A woman stands alone on the sand of a stadium. A crowd roars around her. She holds something in her fist, and the pane does not show what.')],
      ['none', L('השיער שלה קשור לאחור בדיוק כמו ש-Val קושרת את שלה.', 'Her hair is tied back exactly the way Val ties hers.')],
      ['ione', L('את זאת את מכירה.', 'That one you know.')],
      ['V', L('זאת מראה. היא מראה את מי שעומד מולה.', "It's a mirror. It shows whoever stands in front of it.")],
      ['ione', L('זאת לא.', 'Not this one.')],
    ]);
    await C.scene(async () => {
      C.shot(PT.ione3, 3.4, 2.6, 5); S.face(p, PT.ione3);
      await S.talk([
        ['V', L('ילד עם אש, ואדם שמקבל שלשלת. אותו אדם?', 'A boy with fire, and a man accepting a chain. The same man?')],
        ['ione', L('הלוחות לא אמרו. את אמרת. מראה מראה מה קרה, לא מה זה אומר.', 'The panes did not say so. You did. A mirror shows what happened, not what it meant.')],
        ['ione', L('תמונה אמיתית יכולה לספר סיפור שקרי. אלף שקרים ישרים, כך קראה לזה הגבירה.', 'A true image can tell a false story. A thousand honest lies, my lady used to call it.')],
      ]);
    });
  });

  // ---- optional: two fragments in their order
  C.side('c7_q2', { at: PT.plinth, label: L('שלושה רסיסים', 'Three Fragments'), cond: () => done('c7_visions'), run: async () => {
    await C.scene(async () => {
      C.shot(PT.plinth, 3, 2.6, 4.2);
      await S.say('none', L('על הכן מונחים שני רסיסי זכוכית. באחד, הילד עם הגחלת. בשני, היד שמקבלת את השלשלת. הכן מבקש סדר.', 'Two shards of glass lie on the plinth. In one, the boy with the coal. In the other, the hand accepting the chain. The plinth asks for an order.'));
      let ok = false;
      for (let i = 0; i < 2 && !ok; i++) {
        const k = await S.choose('none', L('מה קרה קודם?', 'Which happened first?'), [L('היד שמקבלת את השלשלת', 'The hand accepting the chain'), L('הילד עם הגחלת', 'The boy with the coal')]);
        ok = k === 1;
        if (!ok && i === 0) await S.say('none', L('הרסיסים מתעמעמים. היד שבלוח רחבה ומצולקת, והכוויה שעליה ישנה. היא באה אחרי.', 'The shards dim. The hand in the pane is broad and scarred, and the burn on it is old. It came after.'));
      }
      S.sfx('pan_bell');
      await S.talk([
        ['none', L('הרסיסים נדלקים זה אחר זה: קודם האש, אחר כך השלשלת. ביניהם, שנים שהזכוכית לא ראתה.', 'The shards light one after the other: the fire first, then the chain. Between them, years the glass did not see.')],
        ['V', L('ראיתי ילד נושא אש. ראיתי יד מקבלת שלשלת. זה כל מה שראיתי.', 'I saw a boy carry fire. I saw a hand accept a chain. That is all I saw.')],
      ]);
    });
    C.flag('fragments', 1);
  } });

  // ---- which testimony to follow
  await C.beat('c7_choice', async () => {
    C.checkpoint('hall');
    let k = C.flag('c7_route');
    if (!k) {
      await C.scene(async () => {
        C.shot(PT.ione3, 3.4, 2.6, 5); S.face(p, PT.ione3);
        k = 1 + await S.choose('ione', L('שתי גלריות מובילות אל הדלת החתומה. אחרי איזו עדות תלכי?', 'Two galleries lead to the sealed door. Which testimony will you follow?'), [L('אחרי האש', 'The fire'), L('אחרי השלשלת', 'The chain')]);
      });
      C.flag('c7_route', k);
    }
    const at = k === 1 ? PT.fire : PT.chain, wall = k === 1 ? PT.fireW : PT.chainW, l = C.lv(0);
    await C.reach(at, 3.5, k === 1 ? L('לכי בגלריית האש', 'Take the gallery of the fire') : L('לכי בגלריית השלשלת', 'Take the gallery of the chain'));
    await S.say('V', L('הצללים שהמראה השאירה. הם לא רוצים שיקראו את הקיר.', "The shades the mirror left behind. They don't want the wall read."));
    await C.fight(k === 1 ? [{ type: 'shade', at, dx: -2, dz: -1, level: l }, { type: 'lostsoul', at, dx: 1.5, dz: 1, level: l }, { type: 'shade', at, dx: 1, dz: -3, level: l, delay: 1 }]
      : [{ type: 'lostsoul', at, dx: 2, dz: -1, level: l }, { type: 'shade', at, dx: -1.5, dz: 1, level: l }, { type: 'lostsoul', at, dx: -1, dz: -3, level: l, delay: 1 }]);
    await C.use(wall, L('לקרוא את התבליט', 'Read the relief'), L('קראי את התבליט שעל הקיר', 'Read the relief on the wall'));
    await C.scene(async () => {
      C.shot(wall, k === 1 ? 4 : -4, 3, 4.5);
      if (k === 1) await S.talk([
        ['none', L('תבליט ארוך: הגחלת עוברת מהיד הקטנה אל נר של חרס, מהנר אל אח, מהאח אל עיר שלמה של חלונות מוארים.', 'A long relief: the coal passes from the small hand to a clay lamp, from the lamp to a hearth, from the hearth to a whole city of lit windows.')],
        ['none', L('אף אחד בתבליט לא מרים את הראש אל ההר.', 'No one in the relief lifts their head toward the mountain.')],
        ['V', L('היא החזיקה אותם בחיים. מי שנשא אותה, הוא לא לקח אותה לעצמו.', "It kept them alive. Whoever carried it, he didn't take it for himself.")],
      ]); else await S.talk([
        ['none', L('תבליט ארוך: השלשלת עוברת מיד ליד. יד של נפח. יד של שליח. יד של מלך, שאת הפנים שלו מישהו סיתת מהאבן.', "A long relief: the chain passes from hand to hand. A smith's hand. A messenger's. The hand of a king whose face someone has chiselled out of the stone.")],
        ['none', L('היד האחרונה היא היד הרחבה, והיא פתוחה.', 'The last hand is the broad one, and it is open.')],
        ['V', L('מלך בלי פנים. מלך בלי שם. גם כאן.', 'A king with no face. A king with no name. Here too.')],
      ]);
    });
    await C.reach(PT.door, 3, L('לכי אל הדלת החתומה', 'Go to the sealed door'));
  });

  // ---- the Mirror Oracle
  let b = null;
  if (!done('c7_boss')) {
    C.checkpoint('door');
    resetArena(); AR.glass[0].visible = true; st.gate('arena', false);
    S.objective(L('היכנסי אל חדר המראה', 'Enter the mirror chamber'));
    await S.goTo(PT.bossIn, () => p.pos.z < -56.4 && !p.dead); // (S.goTo: the mark comes back after an errand)
    S.objective(null);
    b = await C.boss({
      type: 'c7_oracle', at: PT.boss, center: { x: AR.c.x, z: AR.c.z, r: 14 }, gate: 'arena', inside: PT.bossIn, facing: 0, lvl: 1, reset: resetArena,
      hint: L('כשהפעמון מצלצל, חפשי את הדמות ש<b>זזה ראשונה</b> ועמדי לידה. שתי האחרות מתפוצצות.', 'When the bell rings, find the image that <b>moves first</b> and stand by it. The other two burst.'),
      intro: async (bb) => {
        C.shot({ x: PT.boss.x, z: PT.boss.z, y: 2.6 }, 3.5, 3, 8, 1.2);
        await S.talk([
          ['none', L('שלוש מסגרות כסף בחדר עגול. מהאמצעית יוצאת המראה עצמה: זכוכית גבוהה, מסכת שנהב, שתי ידיים שאינן מחוברות לדבר.', 'Three silver frames in a round chamber. Out of the middle one comes the mirror itself: a tall glass, an ivory mask, two hands joined to nothing.')],
          ['c7_oracle', L('עדה בלי רשות. מה שנראה כאן, נשאר כאן.', 'Witness without leave. What is seen here stays here.')],
          ['V', L('ראית אדם חי עובר תחת חותם מזויף. אני לוקחת את זה החוצה, גם אם ברסיסים.', 'You saw a living man pass under a forged seal. I am taking that out of here, in pieces if I must.')],
        ]);
        bb.rig.lamp.scale.setScalar(2.4); S.sfx('bell'); await S.wait(.9); bb.rig.lamp.scale.setScalar(1);
        S.toast(L('<b>תהלוכת השווא:</b> שלוש דמויות. האמיתית מרימה ידיים <b>מיד</b>. הפעם הראשונה לא תכאיב.', '<b>False procession:</b> three images. The true one raises its hands <b>at once</b>. The first time will not hurt.'), 9000);
      },
      onPhase: (bb, ph) => S.toast(ph === 1 ? L('<b>חותם העדה:</b> טבעת שעוקבת אחרייך ואז נעצרת. צאי ממנה ברגע שהיא קופאת.', '<b>Witness seal:</b> a ring that follows you, then stops. Leave it the moment it freezes.') : L('<b>החדר מתקפל:</b> רק לב הרצפה נשאר. רוצי אל האמצע, והמראה תעבור למסגרת אחרת.', '<b>The chamber folds:</b> only the heart of the floor is left. Run to the middle; the mirror moves to another frame.'), 7000),
    });
    C.story.done.add('c7_boss'); g.autosave();
  }

  // ---- the glass falls; Medusa
  await C.beat('c7_medusa', async () => {
    await C.scene(async () => {
      const at = b ? { x: b.pos.x, z: b.pos.z } : PT.boss;
      C.shot({ ...at, y: 2.4 }, 4, 3.2, 7, 1.4); S.music('fate');
      await S.talk([
        ['none', L('סדק עולה במראה מלמטה למעלה. המסכה נופלת. הידיים נשארות רגע באוויר, ואז מניחות את עצמן על הרצפה.', 'A crack climbs the mirror from foot to crown. The mask falls. The hands hang a moment in the air, then lay themselves down on the floor.')],
        ['c7_oracle', L('העדות... נמסרת.', 'The testimony... is given over.')],
      ]);
      if (b) { b.holdDeath = false; b.yielded = false; b.D = { ...b.D, yield: false }; b.die(); }
      S.sfx('clang'); S.shake(.4); AR.glass[0].visible = false; AR.open = true; puff(g, SPOT[0].x, SPOT[0].z - 2, 30);
      const md = C.npc('medusa', makeMedusa(), PT.medusa, Math.PI); void md; // (her back to the door)
      await S.wait(1.2);
      C.shot({ x: PT.medusa.x, z: PT.medusa.z, y: 1.4 }, -3.5, 4.4, 8, 1.2); S.face(p, PT.medusa);
      await S.talk([
        ['none', L('הזכוכית של המסגרת האמצעית נופלת בבת אחת ונשברת. מאחוריה יש חדר, ומישהי יושבת בו עם הגב אל הפתח.', 'The glass of the middle frame drops in one sheet and breaks. Behind it there is a room, and someone sitting in it with her back to the door.')],
        ['medusa', L('אל תרימי את העיניים. הסתכלי ברסיסים שעל הרצפה. ככה אני מסתכלת על הכול.', "Don't raise your eyes. Look at the pieces on the floor. That is how I look at everything.")],
        ['V', L('מדוזה. האדס ביקש שאגיד לך: הוא זוכר.', 'Medusa. Hades asked me to tell you: he remembers.')],
        ['none', L('הנחשים שבשערה נעצרים כולם בבת אחת.', 'The snakes of her hair go still, all at once.')],
        ['medusa', L('שיזכור. זה היה השער שלו. ביום שהמתים ניסו לצאת אחרי החיים, החזקתי אותו סגור בדרך היחידה שאני יכולה.', 'He should. It was his gate. The day the dead tried to walk out after the living, I held it shut the only way I can.')],
        ['medusa', L('כל מה שעמד בצד השני שלו הוא אבן עד היום. העולם שמר את הסיפור על העיניים. קל יותר לסחוב אותו.', 'Everything that stood on its far side is stone to this day. The world kept the story about the eyes. It is easier to carry.')],
        ['V', L('היד שהחזיקה את השער. ראיתי את התבליט.', 'The hand that held the gate. I saw the relief.')],
        ['V', L('הכוהנת שלחה אותי לבקש ממך אבן שלא עושה פסלים.', 'The priestess sent me to ask you for a stone that makes no statues.')],
        ['medusa', L('אבן הראשה של השער ההוא. הסתכלתי עליה לילה שלם, והיא נשארה מה שהייתה. היחידה.', 'The keystone of that gate. I looked at it a whole night and it stayed what it was. The only one.')],
        ['medusa', L('היא לא סוגרת דלתות. היא אומרת לדלת שאני סגרתי שמותר לה להיפתח. פעם אחת, ולכיוון אחד: החוצה.', 'It closes no doors. It tells a door I closed that it may open. Once, and one way only: out.')],
        ['none', L('יד ירקרקה מושטת לאחור, בלי שהראש יסתובב. בכף היד מונחת אבן קטנה, חלקה, חמה כמו דבר חי.', 'A greenish hand reaches back without the head turning. In its palm lies a small stone, smooth, warm as a living thing.')],
        ['V', L('מטבע מכארון. חוט מאטרופוס. ואבן ממך. שלושתם אצלי.', 'A coin from Charon. A thread from Atropos. And a stone from you. I have all three.')],
      ]);
      C.flag('medusa_stone', 1); S.sfx('quest_done');
      C.shot(PT.shard, 2.6, 2.4, 4.4, 1.5);
      await S.talk([
        ['medusa', L('את המראה בניתי כדי שתסתכל על הדרכים במקומי. לשמור על מה שראתה, את זה לא אני לימדתי אותה.', 'I built the mirror to watch the roads for me. To guard what it saw: that I did not teach it.')],
        ['medusa', L('בא לכאן מלך עם ידיים רטובות ובלי שם, וביקש ממנה לשכוח אותו. זכוכית לא יודעת לשכוח. אז הוא ציווה עליה לשתוק.', 'A king came here with wet hands and no name, and asked it to forget him. Glass cannot forget. So he ordered it to keep silent.')],
        ['none', L('ברסיס הגדול שלרגלי Val עולה תמונה: מרכבה שחורה יורדת אל פתח של מערה, בין גבעות של רועים. בתוכה אדם קשור, חי.', "In the large shard at Val's feet a picture rises: a black chariot going down into the mouth of a cave, among shepherds' hills. In it a bound man, alive.")],
        ['V', L('Roye.', 'Roye.')],
        ['medusa', L('הדרך הישנה של האבן. היא מתחילה במבוך שבפנים הארץ ויורדת אל מתחת לכול. את החיים לא רושמים שם. מנתבים אותם.', 'The old stone road. It begins in the labyrinth inland and goes down under everything. The living are not entered there. They are routed.')],
        ['none', L('הרסיסים מצלצלים כולם יחד, פעם אחת, בקול שהוא כבר לא של המראה:', 'The shards all chime together, once, in a voice that is no longer the mirror\'s:')],
        ['c7_oracle', L('השלשלת לא תישאר ריקה.', 'The chain will not be empty.')],
        ['V', L('מה זה אומר?', 'What does that mean?')],
        ['medusa', L('בדיוק מה שנאמר, ולא מילה יותר. אל תסיימי בשבילה את המשפט.', 'Exactly what was said, and not a word more. Do not finish its sentence for it.')],
        ['medusa', L('לכי. וילדה: כשתמצאי אותו, תסתכלי עליו כמו שצריך. את יכולה.', 'Go. And girl: when you find him, look at him properly. You can.')],
      ]);
      C.flag('oracle_record', 1); C.flag('chain_warning_seen', 1);
      await g.fade(1, 1); C.removeNpc('medusa'); await g.fade(0, .2);
    });
  });

  // ---- back to the beach
  await C.beat('c7_end', async () => {
    await C.scene(async () => {
      moveIone(PT.ione, PT.start);
      await g.teleport(PT.start.x, PT.start.z - 3); p.facing = angOf(p.pos, PT.ione);
      C.shot(PT.ione, 3.4, 2.6, 5, 50); await g.fade(0, 1.2);
      await S.talk([
        ['ione', L('היא דיברה איתך. שמעתי את הנחשים שותקים עד לכאן.', 'She spoke to you. I heard the snakes go quiet from down here.')],
        ['V', L('המראה שלכם שבורה, יונה. אני מצטערת.', "Your mirror is broken, Ione. I'm sorry.")],
        ['ione', L('היא מסרה עדות אחת אמיתית עד הסוף. רוב המראות לא מגיעות לזה.', 'It gave one true testimony all the way through. Most mirrors never manage that.')],
        ['ione', L('"השלשלת לא תישאר ריקה." שמעתי גם את זה. זאת אזהרה, לא גזר דין. אל תקברי אף אחד בגללה.', '"The chain will not be empty." I heard that too. It is a warning, not a sentence. Do not bury anyone on account of it.')],
        ['V', L('המבוך. איך מוצאים אותו?', 'The labyrinth. How do I find it?')],
        ['ione', L('יומיים מהחוף אל פנים הארץ, מתחת לגבעות של הרועים. שאלי על המערה שאף אחד לא רועה לידה.', "Two days inland from the mainland shore, under the shepherds' hills. Ask for the cave nobody grazes near.")],
      ]);
      await g.fade(1, 1.4);
      await S.say('none', L('תלאיה מחכה בגאות השלישית. Val לא מסתכלת לאחור אל האי. האבן שבכיסה חמה כל הדרך.', "Thaleia is waiting on the third tide. Val does not look back at the island. The stone in her pocket is warm the whole way."));
    });
  });
}

export default { n: 7, title: L('אלף שקרים ישרים', 'A Thousand Honest Lies'), setup, stage, run };
