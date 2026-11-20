// BETA ONLINE: THE GOLDEN GOOSE's figure and its moves (specialevents, Roy 19.11; the Golden Goose spec v2, section 5).
// Built from the game's own kit like every creature (bestiary.js rigBase and its finish: the outlines, the pixel look), and
// drawn merged through the rig batch (rigbatch.js: a handful of draws for the whole bird, left out of the frame when out of
// view). A GOOSE, not a duck: a long S of a neck, a plump golden body carried high on orange legs, a flat orange bill with
// its knob, a cream throat, cream wing tips and tail, smug brows, a laurel wreath, a bronze collar with a gold medallion.
// Built 1.1 m tall and shown at GOOSE.size (x1.35, about 1.5 m: a real goose is smaller, this one has to read from the game's
// high camera, from where a neck held straight up is hidden by the head: so even its proud strut leans the neck forward).
//   const G = makeGoose()                      G.root (a THREE.Group, faces +z)
//   animateGoose(G, dt, st)                    st: { mode, speed, look }   no allocation
//     mode  'strut'   idle before the chase: proud small steps in place, chest out, the head high, a slow smug tilt
//           'snatch'  the head darts down and forward (the coin), then up
//           'run'     the waddle-run: feet pumping, the body rolling, the neck stretched forward (speed: 1 = its base pace)
//           'panic'   run, wings beating, the neck up and jerking: the honk
//           'caught'  frozen, wings drooped, the head pulled back, a small shiver
//           'lay'     the squat: body low, tail up, a strain
//     look  -1..1: the head turned back over a shoulder (the look at who chases it)
import * as THREE from '../../../three.module.min.js';
import { box, ball, cone, tcyl, pivot } from '../../../models.js';
import { rigBase, vfinish } from '../../../bestiary.js';

export const GOOSE = { height: 1.1, size: 1.35, gold: '#e9b422', deep: '#c98a14', light: '#f8dc6a', cream: '#f6ecd2', bill: '#f08a1c', foot: '#ee7a1a', leaf: '#4f9a3a', bronze: '#a86a26', coin: '#ffd84a' };
const damp = (dt, r) => 1 - Math.pow(r, dt);

export function makeGoose() {
  const C = GOOSE, c = rigBase(.5); c.kind = 'goose';
  const { body } = c;
  // the body: plump, a little egg-shaped, the chest forward and up; a lighter belly, a darker back
  ball(body, .27, C.gold, 0, 0, 0, 1).scale.set(.9, .86, 1.36);
  ball(body, .22, C.light, 0, -.07, .06, 1).scale.set(.84, .7, 1.2);
  ball(body, .2, C.deep, 0, .09, -.08, 1).scale.set(.8, .5, 1.25);
  // the tail: a short cream wedge, cocked up
  const tail = pivot(body, 0, .06, -.34); c.tail = tail;
  const tw = box(tail, .2, .05, .2, C.cream, 0, .03, -.07); tw.rotation.x = .55;
  box(tail, .12, .04, .12, C.gold, 0, .0, -.02).rotation.x = .3;
  // the wings, folded along the flanks: gold, a darker row, cream tips at the back
  c.wings = [];
  for (const s of [-1, 1]) {
    const w = pivot(body, s * .21, .08, .08);
    box(w, .05, .2, .42, C.deep, s * .02, -.05, -.12);
    box(w, .045, .13, .3, C.gold, s * .035, -.01, -.08);
    box(w, .04, .1, .16, C.cream, s * .02, -.08, -.36);
    c.wings.push({ w, s });
  }
  // the legs: set back under the body, orange, wide webbed feet
  c.legsB = [];
  for (const s of [-1, 1]) {
    const L = pivot(body, s * .11, -.18, -.02);
    tcyl(L, .028, .022, .3, C.foot, 0, -.15, 0, 5, { noShadow: true });
    box(L, .13, .025, .17, C.foot, 0, -.305, .05, { noShadow: true });
    c.legsB.push(L);
  }
  // the neck: two joints, so it can stretch forward on the run and stand tall in a strut
  const neck = pivot(body, 0, .13, .27); c.neck = neck;
  tcyl(neck, .075, .095, .26, C.gold, 0, .12, 0, 6);
  // the collar at the neck's root: bronze, a gold medallion on the chest
  tcyl(neck, .112, .112, .05, C.bronze, 0, .02, 0, 8);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + .4; box(neck, .03, .03, .03, C.coin, Math.sin(a) * .112, .02, Math.cos(a) * .112, { noShadow: true }); }
  box(neck, .07, .08, .02, C.coin, 0, -.05, .115, { noShadow: true });
  const neck2 = pivot(neck, 0, .25, 0); c.neck2 = neck2;
  tcyl(neck2, .062, .075, .24, C.gold, 0, .11, 0, 6);
  box(neck2, .07, .2, .03, C.cream, 0, .12, .06, { noShadow: true }); // the cream throat (it parts the head from the body from above)
  // the head: round, the flat bill with its knob, bead eyes, the smug brows, the laurel
  const head = pivot(neck2, 0, .24, 0); c.head = head;
  ball(head, .105, C.gold, 0, .03, .01, 1).scale.set(.95, .95, 1.1);
  box(head, .1, .045, .21, C.bill, 0, .0, .17);
  box(head, .07, .03, .16, '#d86a10', 0, -.033, .15);
  box(head, .05, .04, .05, C.bill, 0, .035, .09);
  for (const s of [-1, 1]) {
    box(head, .022, .03, .03, '#17110c', s * .092, .055, .05, { noShadow: true });
    const br = box(head, .02, .016, .07, '#8a5a0c', s * .096, .092, .05, { noShadow: true }); br.rotation.x = -.5; // (low at the front: smug)
  }
  for (let i = 0; i < 7; i++) { // the wreath: leaves round the back of the head, open at the brow
    const a = Math.PI * (.32 + (i / 6) * 1.36), lf = box(head, .05, .03, .075, i % 2 ? C.leaf : '#6fb648', Math.sin(a) * .105, .1, Math.cos(a) * .105 + .01, { noShadow: true });
    lf.rotation.y = a; lf.rotation.x = -.35;
  }
  c.mode = 'strut'; c.wingW = 0; c.lookW = 0; c.runW = 0; c.sq = 0; c.droop = 0; c.snatch = 0; c.flap = 0;
  vfinish(c);
  return c;
}

// the coin it steals (a picture: nothing of a player's is touched) and the golden egg
export function makeCoin() {
  const g = new THREE.Group();
  tcyl(g, .16, .16, .04, GOOSE.coin, 0, 0, 0, 10, { noShadow: true });
  tcyl(g, .1, .1, .05, GOOSE.gold, 0, 0, 0, 8, { noShadow: true });
  g.rotation.z = Math.PI / 2;
  return g;
}
export function makeEgg() {
  const g = new THREE.Group(), e = pivot(g, 0, .42, 0);
  ball(e, .36, GOOSE.coin, 0, 0, 0, 2).scale.set(.84, 1.16, .84);
  ball(e, .2, GOOSE.light, -.06, .2, .1, 1).scale.set(.8, .9, .8);   // the shine on its shoulder
  ball(e, .3, GOOSE.deep, 0, -.14, 0, 1).scale.set(1, .75, 1);         // the darker foot
  tcyl(e, .312, .312, .07, GOOSE.bronze, 0, 0, 0, 12, { noShadow: true });            // the Greek band
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; box(e, .05, .05, .03, GOOSE.light, Math.sin(a) * .315, 0, Math.cos(a) * .315, { noShadow: true }).rotation.y = a; }
  g.userData.egg = e;
  return g;
}

export function animateGoose(c, dt, st) {
  const m = st.mode, run = m === 'run' || m === 'panic', sp = Math.max(.5, st.speed || 1);
  c.t += dt;
  c.runW += ((run ? 1 : 0) - c.runW) * damp(dt, .002);
  c.wingW += ((m === 'panic' ? 1 : 0) - c.wingW) * damp(dt, .001);
  c.droop += ((m === 'caught' ? 1 : 0) - c.droop) * damp(dt, .004);
  c.sq += ((m === 'lay' ? 1 : 0) - c.sq) * damp(dt, .01);
  c.lookW += ((run ? st.look || 0 : 0) - c.lookW) * damp(dt, .004);
  c.snatch += ((m === 'snatch' ? 1 : 0) - c.snatch) * damp(dt, .0005);
  c.phase += dt * (run ? 15 * sp : m === 'strut' ? 5 : 0);
  const R = c.runW, s1 = Math.sin(c.phase), strut = m === 'strut' ? 1 : 0, shiver = (c.droop + c.sq) * Math.sin(c.t * 38) * .012;
  // the body: rolls side to side on the run (the waddle), bobs with each step, leans in; squats to lay
  c.body.position.y = c.bodyH + Math.abs(s1) * (.035 * R + .012 * strut) - c.sq * .2 + shiver;
  c.body.rotation.z = s1 * (.16 * R + .05 * strut);
  c.body.rotation.x = .16 * R + .1 * c.wingW - .16 * strut - .22 * c.droop + .18 * c.sq;
  c.body.rotation.y = s1 * .08 * R;
  // the feet pump
  c.legsB[0].rotation.x = s1 * (1.0 * R + .35 * strut) + c.sq * .5;
  c.legsB[1].rotation.x = -s1 * (1.0 * R + .35 * strut) + c.sq * .5;
  // the wings: folded; beating in a panic; hanging when caught
  const flap = Math.sin(c.t * 34);
  for (const { w, s } of c.wings) {
    w.rotation.z = s * (c.wingW * (.9 + flap * .7) + c.droop * .5 + c.sq * .15);
    w.rotation.x = c.droop * .5 + R * Math.sin(c.phase * 2) * .05;
  }
  // the neck: tall and proud in a strut, stretched forward on the run, thrown up in a panic, pulled back when caught,
  // darting down for the coin
  c.neck.rotation.x = .12 + .3 * strut + .62 * R - .5 * c.wingW - .3 * c.droop + 1.15 * c.snatch + .25 * c.sq + Math.sin(c.t * 2.1) * .04 * strut;
  c.neck2.rotation.x = -.1 + .12 * strut - .3 * R + .25 * c.wingW + .25 * c.droop + .45 * c.snatch + Math.sin(c.phase * 2) * .06 * R;
  c.neck2.rotation.z = Math.sin(c.t * 23) * .12 * c.wingW;
  // the head: level whatever the neck does, turned back over the shoulder for the look, a slow smug tilt in a strut
  c.head.rotation.x = -.4 * strut - .3 * R + .2 * c.wingW - .6 * c.snatch - .25 * c.droop;
  c.head.rotation.y = c.lookW * 2.2 + Math.sin(c.t * .9) * .35 * strut + Math.sin(c.t * 30) * .08 * c.droop;
  c.head.rotation.z = Math.sin(c.t * .7) * .12 * strut;
  c.neck.rotation.y = c.lookW * .5;
  c.tail.rotation.x = Math.sin(c.t * 9) * .08 * (R + strut) + c.sq * .7 - c.droop * .4;
  c.tail.rotation.y = Math.sin(c.phase) * .25 * R;
}
