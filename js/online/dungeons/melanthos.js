// BETA ONLINE: PARTY QUESTS, Melanthos the Horned Guardian (the grove's boss) in motion. Roy 15.11 (pq172): "if he runs to the
// other side of the map I want to see him run, not just move along static... in general all his animation should be more
// invested". His body is the satyr's rig (bestiary.js makeSatyr, x2.7); bestiary.js animateBiped still poses it (walk, idle,
// blink, the flinch), and on top of that this lays his own poses, from his animation state (boss.js e.anim, sent whole to
// every page by online/authority.js, so every copy plays the same):
//   spd   his real ground speed (m/s, boss.js finish: from where he was a frame ago, on every page)  -> walk / a horned gallop
//   pk    the kind of the move he is in (boss.js beginPart): gore, stomp, the antler charge, the leap, the roar, the nova...
//   act, k, hit, mode   its wind-up (k 0..1), its blow (hit), the state ('wind', 'act', 'stuck', 'trans', 'dying', 'agony')
//   air   how high a leap carries him; hr  a heavy blow just struck him (it decays on its runner); turn  how fast he turns
//   emerge, dying, p4   rising out of the roots, his death, his death throes (pq172 phase 4: agony.js)
// Every overlay has its own weight that eases in and out, so a blow winds up, strikes and recovers, and a run starts and stops.
// No allocation per frame: the pose and the targets are module objects, filled in place.
import { animateBiped } from '../../bestiary.js';

const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ss = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
const ease = (a, b, k) => a + (b - a) * k;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const KEYS = ['hipY', 'lL', 'lR', 'kL', 'kR', 'lLz', 'lRz', 'aLx', 'aLz', 'eL', 'aRx', 'aRz', 'eR', 'tX', 'tY', 'tZ', 'nX', 'nY', 'bX', 'bZ', 'bY'];
const P = {}, T = {}; for (const k of KEYS) { P[k] = 0; T[k] = 0; }
const ST = { moving: false, speed: 1, windup: -1, attackT: -1, flinch: 0, stagger: 0 }; // what bestiary.js animateBiped is told

function read(r) {
  P.hipY = r.hip.position.y; P.lL = r.legL.rotation.x; P.lR = r.legR.rotation.x; P.kL = r.kneeL.rotation.x; P.kR = r.kneeR.rotation.x;
  P.lLz = r.legL.rotation.z; P.lRz = r.legR.rotation.z; P.aLx = r.armL.rotation.x; P.aLz = r.armL.rotation.z; P.eL = r.elbowL.rotation.x;
  P.aRx = r.armR.rotation.x; P.aRz = r.armR.rotation.z; P.eR = r.elbowR.rotation.x; P.tX = r.torso.rotation.x; P.tY = r.torso.rotation.y;
  P.tZ = r.torso.rotation.z; P.nX = r.head.rotation.x; P.nY = r.head.rotation.y; P.bX = r.body.rotation.x; P.bZ = r.body.rotation.z; P.bY = 0;
}
function write(r) {
  r.hip.position.y = P.hipY; r.legL.rotation.set(P.lL, 0, P.lLz); r.legR.rotation.set(P.lR, 0, P.lRz); r.kneeL.rotation.x = P.kL; r.kneeR.rotation.x = P.kR;
  r.armL.rotation.set(P.aLx, 0, P.aLz); r.armR.rotation.set(P.aRx, 0, P.aRz); r.elbowL.rotation.x = P.eL; r.elbowR.rotation.x = P.eR;
  r.torso.rotation.set(P.tX, P.tY, P.tZ); r.head.rotation.set(P.nX, P.nY, 0); r.body.rotation.set(P.bX, 0, P.bZ); r.body.position.y = (r.bodyH || 0) + P.bY;
}
// T: the target pose; start it from the current pose, so a pose names only what it moves
function base() { for (const k of KEYS) T[k] = P[k]; T.bY = 0; return T; }
function blend(w) { if (w <= 0) return; if (w > 1) w = 1; for (const k of KEYS) P[k] += (T[k] - P[k]) * w; }

// ------------------------------------------------------------------ the poses (rig units; a leg's -x is forward, an arm's -x up/forward,
// the torso's +x a lean forward, the head's +x a nod, the left arm's -z out to the side, the right arm's +z out)
function runPose(r, M, horn) {
  const s = Math.sin(M.rp), c = Math.cos(M.rp), T = base();
  T.lL = -s * 1.05 - .12; T.lR = s * 1.05 - .12; T.kL = Math.max(0, c) * 1.5 + .25; T.kR = Math.max(0, -c) * 1.5 + .25; T.lLz = -.06; T.lRz = .06;
  T.hipY = .8 + Math.abs(c) * .1; T.tX = .5 + (horn ? .12 : 0); T.tY = s * .14; T.tZ = 0; T.nX = horn ? .55 : .2; T.nY = 0;
  T.aLx = s * 1.15 - .25; T.aRx = -s * 1.0 - .35; T.aLz = -.28; T.aRz = .34; T.eL = -1.25; T.eR = -1.7; T.bX = .06; T.bZ = s * .05; T.bY = Math.abs(c) * .05;
}
function gorePose(r, k, hit, strike) { // the gore and the sweeps: reared back, antlers high, then the lunge with the club and the horns
  const T = base();
  if (!strike) { T.tX = -.32 * k; T.nX = -.55 * k; T.lL = -.3; T.lR = .42; T.kL = .2; T.kR = .5; T.hipY = .86; T.aLx = -.7 * k; T.aLz = -.55; T.aRx = -1.9 * k; T.aRz = .6; T.eR = -1.6; T.bX = -.08 * k; T.tY = -.25 * k; }
  else { const h = ss(hit * 2.2); T.tX = ease(-.3, .72, h); T.nX = ease(-.5, .78, h); T.lL = -.88; T.lR = .62; T.kL = .55; T.kR = .2; T.hipY = .74; T.aLx = ease(-.7, .35, h); T.aLz = -.4; T.aRx = ease(-1.9, .7, h); T.aRz = .3; T.eR = -.45; T.bX = .14 * h; T.tY = ease(-.25, .3, h); }
}
function stompPose(r, k, hit, strike) { // the hoof: up on one leg, arms high, then the stamp that shakes the ground
  const T = base();
  if (!strike) { T.lR = -1.3 * k; T.kR = 1.45 * k; T.lL = .05; T.kL = .1; T.hipY = .9 + .06 * k; T.tX = -.18 * k; T.aLx = -1.9 * k; T.aRx = -2.3 * k; T.aLz = -.6; T.aRz = .6; T.nX = -.35 * k; T.bZ = -.08 * k; }
  else { const h = ss(hit * 3); T.lR = ease(-1.3, -.1, h); T.kR = ease(1.45, .15, h); T.kL = .7; T.hipY = ease(.95, .7, h); T.tX = .45; T.nX = .45; T.aLx = .25; T.aRx = .45; T.aLz = -.5; T.aRz = .55; T.bX = .1; }
}
function pawPose(r, M, k) { // before the antler charge: head down, scraping the ground with a hoof, the whole body coiled
  const T = base(), sc = Math.sin(M.t * 9);
  T.lR = .45 + sc * .45; T.kR = .35 + Math.max(0, -sc) * .5; T.lL = -.38; T.kL = .45; T.hipY = .8; T.tX = .5; T.nX = .65; T.aLx = .35; T.aRx = .45; T.aLz = -.42; T.aRz = .55; T.eR = -1.2; T.tZ = Math.sin(M.t * 21) * .035 * k;
}
function crouchPose(r, k) { // the leap's wind-up: a deep crouch, arms swung back
  const T = base(); T.hipY = ease(.88, .6, k); T.kL = 1.25 * k; T.kR = 1.25 * k; T.lL = -.65 * k; T.lR = -.5 * k; T.tX = .5 * k; T.nX = .2; T.aLx = .9 * k; T.aRx = .95 * k; T.aLz = -.3; T.aRz = .4;
}
function airPose(r) { // in the air: legs tucked, arms thrown up, antlers ready
  const T = base(); T.lL = -1.15; T.lR = -.85; T.kL = 1.6; T.kR = 1.5; T.tX = .2; T.nX = .3; T.aLx = -2.4; T.aRx = -2.6; T.aLz = -.4; T.aRz = .45; T.eR = -1; T.hipY = .9;
}
function landPose(r) { // the landing: the knees take it, fists to the ground
  const T = base(); T.hipY = .64; T.kL = 1.05; T.kR = .95; T.lL = -.55; T.lR = -.35; T.tX = .65; T.nX = .5; T.aLx = .35; T.aRx = .5; T.aLz = -.5; T.aRz = .55; T.eR = -.6; T.bX = .08;
}
function roarPose(r, M, k, hit, strike) { // the roar (roots, the call, the boughs, the adds): arms wide and up, head thrown back; its blow a slam
  const T = base();
  if (!strike) { const tr = Math.sin(M.t * 14) * .04 * k; T.aLx = -1.25 * k; T.aRx = -1.45 * k; T.aLz = -1.35 * k; T.aRz = 1.35 * k; T.eL = -.2; T.eR = -.9; T.tX = -.38 * k; T.nX = -.7 * k; T.hipY = .9; T.lLz = -.14 * k; T.lRz = .14 * k; T.tZ = tr; T.bZ = tr * .5; }
  else { const h = ss(hit * 3); T.aLx = ease(-1.25, .3, h); T.aRx = ease(-1.45, .45, h); T.aLz = ease(-1.35, -.4, h); T.aRz = ease(1.35, .5, h); T.tX = ease(-.38, .55, h); T.nX = ease(-.7, .4, h); T.hipY = ease(.9, .78, h); T.kL = .45; T.kR = .45; }
}
function stuckPose(r, M) { // antlers caught in the stone: braced, heaving to free them, his flank bare
  const T = base(), s7 = Math.sin(M.t * 7);
  T.tX = .78; T.nX = .82; T.hipY = .78 + Math.abs(s7) * .04; T.lL = .5; T.lR = .72; T.kL = .3; T.kR = .32; T.aLx = -1.1; T.aRx = -1.0; T.eL = -.4; T.eR = -.45; T.aLz = -.3; T.aRz = .35; T.tY = s7 * .25; T.bZ = Math.sin(M.t * 11) * .06;
}
function staggerPose(r, M) { // the break meter's stun: reeling
  const T = base(); T.tX = .3 + Math.sin(M.t * 5) * .1; T.nX = .45; T.bZ = Math.sin(M.t * 6) * .12; T.aLx = .2; T.aRx = .2; T.aLz = -.12; T.aRz = .22; T.eR = -.35; T.kL = .4; T.kR = .45; T.hipY = .8;
}
function transPose(r, M, k) { // a new phase: he curls in, bursts up with a roar, and stamps down
  const T = base();
  if (k < .35) { const u = ss(k / .35); T.hipY = ease(.88, .66, u); T.kL = 1.1 * u; T.kR = 1.1 * u; T.lL = -.5 * u; T.lR = -.4 * u; T.tX = .85 * u; T.nX = .7 * u; T.aLx = -.6 * u; T.aRx = -.7 * u; T.aLz = .45 * u; T.aRz = -.4 * u; T.eL = -1.4; T.eR = -1.8; }
  else if (k < .78) { const u = ss((k - .35) / .25), tr = Math.sin(M.t * 26) * .05; T.hipY = ease(.66, .97, u); T.tX = ease(.85, -.48, u); T.nX = ease(.7, -.8, u); T.aLz = ease(.45, -1.65, u); T.aRz = ease(-.4, 1.65, u); T.aLx = -1.5; T.aRx = -1.55; T.eL = -.15; T.eR = -.7; T.lLz = -.16; T.lRz = .16; T.tZ = tr; }
  else { const u = ss((k - .78) / .22); T.hipY = ease(.97, .74, u); T.kL = .7 * u; T.kR = .6 * u; T.tX = ease(-.48, .45, u); T.nX = ease(-.8, .4, u); T.aLx = ease(-1.5, .3, u); T.aRx = ease(-1.55, .45, u); T.aLz = -.5; T.aRz = .55; }
}
function dyingPose(r, M, k) { // his death: he reels back, the knees buckle, he falls forward and sinks into the roots
  const T = base();
  if (k < .28) { const u = ss(k / .28); T.tX = -.35 * u; T.nX = -.55 * u; T.aLz = -1.1 * u; T.aRz = 1.1 * u; T.aLx = -.9 * u; T.aRx = -1 * u; T.lL = .2 * u; T.lR = .35 * u; T.hipY = .9; T.bX = -.12 * u; }
  else if (k < .6) { const u = ss((k - .28) / .32); T.hipY = ease(.9, .48, u); T.kL = 1.65 * u; T.kR = 1.6 * u; T.lL = ease(.2, -.95, u); T.lR = ease(.35, -.85, u); T.tX = ease(-.35, .62, u); T.nX = ease(-.55, .85, u); T.aLx = ease(-.9, .25, u); T.aRx = ease(-1, .3, u); T.aLz = ease(-1.1, -.3, u); T.aRz = ease(1.1, .35, u); T.eR = -.4; }
  else { const u = ss((k - .6) / .4); T.hipY = .48; T.kL = 1.65; T.kR = 1.6; T.lL = -.95; T.lR = -.85; T.tX = .62 + .4 * u; T.nX = .85; T.aLx = .25 - .9 * u; T.aRx = .3 - .8 * u; T.aLz = -.3 - .6 * u; T.aRz = .35 + .5 * u; T.eR = -.4; T.bX = 1.15 * u; T.bZ = .45 * u; T.bY = -.35 * u; }
}
function novaPose(r, M, k, hit, strike) { // phase 4's death cry: he rears up to his full height, trembling, and slams both fists down
  const T = base();
  if (!strike) { const tr = Math.sin(M.t * 30) * .07 * k; T.hipY = .9 + .08 * k; T.aLz = -1.75 * k; T.aRz = 1.75 * k; T.aLx = -2.2 * k; T.aRx = -2.3 * k; T.eL = -.1; T.eR = -.5; T.tX = -.55 * k; T.nX = -.85 * k; T.lLz = -.18 * k; T.lRz = .18 * k; T.tZ = tr; T.bZ = tr * .6; }
  else { const h = ss(hit * 3); T.hipY = ease(.98, .64, h); T.kL = 1.1 * h; T.kR = 1.05 * h; T.tX = ease(-.55, .92, h); T.nX = ease(-.85, .62, h); T.aLx = ease(-2.2, .6, h); T.aRx = ease(-2.3, .7, h); T.aLz = -.3; T.aRz = .35; }
}
function agonyPose(r, M) { // his death throes: hunched, heaving, shaking
  const T = base(), br = Math.sin(M.t * 5);
  T.tX = P.tX + .28; T.nX = P.nX + .25; T.hipY = P.hipY - .03 + br * .025; T.tZ = P.tZ + Math.sin(M.t * 23) * .03; T.aLz = P.aLz - .15; T.aRz = P.aRz + .15; T.bZ = P.bZ + Math.sin(M.t * 3.1) * .05;
}
function spentPose(r, M) { // the throes over, his breath gone: down on his knees until the grove's word fells him
  const T = base(); T.hipY = .5; T.kL = 1.55; T.kR = 1.5; T.lL = -1; T.lR = -.8; T.tX = .55; T.nX = .75 + Math.sin(M.t * 2) * .05; T.aLx = .25; T.aRx = .3; T.aLz = -.15; T.aRz = .25; T.eR = -.5;
}
function emergePose(r, k) { // rising out of the roots: from a crouch below the floor to his height
  const T = base(), u = 1 - k; T.hipY = ease(.88, .55, u); T.kL = 1.4 * u; T.kR = 1.4 * u; T.lL = -.7 * u; T.lR = -.6 * u; T.tX = .9 * u; T.nX = .6 * u; T.aLx = -.5 * u; T.aRx = -.6 * u; T.bY = -1.4 * u;
}

// the pose of a move kind: its wind-up and its blow
function actPose(r, M, pk, act, k, hit, strike, mode) {
  if (pk === 'leap') { if (M.air > .05) airPose(r); else if (strike) landPose(r); else crouchPose(r, k); return; }
  if (pk === 'charge' || pk === 'rush' || pk === 'trample') { if (!strike) pawPose(r, M, k); else landPose(r); return; } // (the dash itself: the run's gallop)
  if (pk === 'nova') return novaPose(r, M, k, hit, strike);
  if (pk === 'ring') return stompPose(r, k, hit, strike);
  if (act === 'roar' || pk === 'roots' || pk === 'summon' || pk === 'rain' || pk === 'volley') return roarPose(r, M, k, hit, strike);
  return gorePose(r, k, hit, strike); // bite, fan, cleave2, sweep
}

export function animateMelanthos(r, dt, A) {
  const M = r._mel ||= { t: 0, rp: 0, run: 0, aw: 0, pk: '', act: '', k: 0, hit: 0, strike: false, air: 0, stuck: 0, stag: 0, trans: 0, die: 0, ag: 0, spent: 0, em: 1, ry: r.root.rotation.y, turn: 0, shuf: 0, hr: 0 };
  M.t += dt;
  const spd = A.spd || 0, act = A.act || 'idle', mode = A.mode || '', pk = A.pk || '', k = cl(A.k || 0), hit = cl(A.hit || 0);
  // the turn: how fast his facing swings (on every page, from the drawn rotation)
  const ry = r.root.rotation.y, dr = dt > 0 ? wrap(ry - M.ry) / dt : 0; M.ry = ry; M.turn += (Math.max(-6, Math.min(6, dr)) - M.turn) * Math.min(1, dt * 10);
  // the run: from his real ground speed (a walk below ~4.5 m/s, a gallop above; the dash, the stampede, a chase in the throes)
  const runT = mode === 'stuck' || mode === 'dying' ? 0 : cl((spd - 4) / 2.5);
  M.run += (runT - M.run) * Math.min(1, dt * (runT > M.run ? 10 : 5));
  if (spd > .3) M.rp += dt * Math.min(28, 4 + spd * 1.05); // (a stride of ~6 m at full gallop: the hooves keep up with the ground)
  ST.moving = !!A.moving || (spd > .6 && M.run < .95); ST.speed = Math.max(.6, Math.min(1.4, spd / 3.2)); ST.flinch = A.flinch || 0; ST.stagger = 0;
  animateBiped(r, dt, ST);
  read(r);
  // the move: its weight eases in while it winds up / strikes and out after it (the recovery keeps its last pose)
  const inMove = act !== 'idle' && mode !== 'stuck' && mode !== 'stag' && mode !== 'trans' && mode !== 'dying' && mode !== 'spawn';
  if (inMove) { M.pk = pk || act; M.act = act; M.k = k; M.hit = hit; M.strike = mode === 'act' || hit > 0; }
  M.aw += ((inMove ? 1 : 0) - M.aw) * Math.min(1, dt * (inMove ? 9 : 3.2));
  M.air = A.air > .05 ? Math.min(1, M.air + dt * 8) : Math.max(0, M.air - dt * 6);
  const ease8 = (cur, on) => cur + ((on ? 1 : 0) - cur) * Math.min(1, dt * (on ? 8 : 3));
  M.stuck = ease8(M.stuck, mode === 'stuck' || act === 'stuck'); M.stag = ease8(M.stag, mode === 'stag'); M.trans = ease8(M.trans, mode === 'trans' && !(A.dying > 0));
  M.ag = ease8(M.ag, A.p4 > 0 && !(A.dying > 0)); M.spent = ease8(M.spent, mode === 'spent'); M.die = A.dying > 0 ? 1 : ease8(M.die, false);
  M.hr = Math.max(M.hr - dt * 3, cl(A.hr || 0));
  // turning on the spot: a few shuffling steps, the torso and head lead the turn
  const tw = cl(Math.abs(M.turn) - .6) * (1 - M.run) * (1 - M.aw);
  if (tw > 0) { M.shuf += dt * 9; const s = Math.sin(M.shuf); P.lL += s * .32 * tw; P.lR -= s * .32 * tw; P.kL += Math.max(0, s) * .45 * tw; P.kR += Math.max(0, -s) * .45 * tw; }
  P.tY += Math.max(-.32, Math.min(.32, M.turn * .1)); P.nY += Math.max(-.45, Math.min(.45, M.turn * .16));
  // the layers, lowest first
  if (M.run > 0) { runPose(r, M, pk === 'charge' || pk === 'rush' || pk === 'trample' || act === 'charge'); blend(ss(M.run)); }
  if (M.aw > .001 && !(M.run > .6 && (M.pk === 'charge' || M.pk === 'rush' || M.pk === 'trample'))) { actPose(r, M, M.pk, M.act, M.k, M.hit, M.strike, mode); blend(ss(M.aw)); }
  if (M.ag > 0) { agonyPose(r, M); blend(M.ag * .7); }
  if (M.stuck > 0) { stuckPose(r, M); blend(ss(M.stuck)); }
  if (M.stag > 0) { staggerPose(r, M); blend(ss(M.stag)); }
  if (M.trans > 0 && mode === 'trans') { transPose(r, M, k); blend(ss(M.trans)); } else if (M.trans > 0) { transPose(r, M, 1); blend(ss(M.trans)); }
  if (M.spent > 0) { spentPose(r, M); blend(ss(M.spent)); }
  if (A.emerge != null && A.emerge < 1) { emergePose(r, cl(A.emerge)); blend(1); }
  if (M.die > 0) { dyingPose(r, M, cl(A.dying || 1)); blend(ss(M.die)); }
  // a heavy blow lands on him: a jolt back, arms flung (on top of the game's own flinch)
  if (M.hr > 0 && M.die <= 0) { const h = ss(M.hr); P.tX -= .28 * h; P.nX -= .34 * h; P.bX -= .1 * h; P.aLz -= .3 * h; P.aRz += .3 * h; P.hipY -= .03 * h; }
  write(r);
}
export const _test = { KEYS };
