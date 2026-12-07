// Roy 07.12 (CAMPAIGN ONLY, DIVINE PATHS: "the skills don't look, in animation, like the ONLINE ones ... more realistic"): what her
// BODY does in each cast. The poses are the online skills' own (models.js skillPose: sweep, smash, slam, whirl, dash, summon, throw,
// ult, aegis, rise, thunder, chargeHold: the warrior's skills play these same ones), untouched. What the campaign lacked was the
// SEQUENCE: every shape played one pose once from start to end, whatever the skill did (three blows fell during one swing, a thrust
// was a chop, a rising cut was a chop, a buff had no pose at all). Here each shape is a short choreography over the cast's own time:
// rows of [from, to, pose, a, b, cut]: while the cast runs from `from` to `to` (shares of its length, entities.js skillT) the pose plays
// from its own time a to b. a > b plays it BACKWARDS (a backhand return cut is the sweep run back; a rising cut is the chop run back),
// a == b holds it. So a blow's pose lands on the blow's own tick (runtime.js: AoE ticks at .4 / .625 / .85 or .5, boss ticks at
// .42 / .62 / .82, a field at .45), every tick of a many-blow skill has its own stroke, and each shape reads as its text says:
// a thrust (the wind-up of chargeHold, then the lunge), an overhand lance (throw), an overhead chop (smash), a rising cut, a spin,
// the blade driven into the ground (slam), raised to the sky (summon / ult), a guard (aegis). cut = 1: the blade is striking (the
// ribbon of light rides its edge then, glowfx.js blade).
// LOOK ONLY: no cast is longer or shorter (the engine's skillT and dur are read, never written), no blow moves. entities.js sets
// p.anim.skill = { id, t } just before the cast's tick runs; pose() rewrites those two fields in place (no allocation).
// A BUFF is cast on the move with no pose (skills.js onMove): upper() lays the pose on her arms and torso only (anim.skill.walk: the
// legs keep walking), for UPPER_T seconds, never over a swing, a roll or another skill.
const SW = 'sweep', SM = 'smash', SL = 'slam', WH = 'whirl', DA = 'dash', SU = 'summon', TH = 'throw', CH = 'chargeHold';
const cutOnce = [[0, .27, SW, 0, .3, 0], [.27, .45, SW, .3, .56, 1], [.45, 1, SW, .56, 1, 0]];
const chopHold = [[0, .3, SM, 0, .42, 0], [.3, .44, SM, .42, .56, 1], [.44, .9, SM, .56, .8, 0], [.9, 1, SM, .8, 1, 0]];
const plant = (k) => [[0, k - .17, SL, 0, .3, 0], [k - .17, k, SL, .3, .47, 1], [k, .88, SL, .47, .77, 0], [.88, 1, SL, .78, 1, 0]];
const spin = [[0, .14, WH, 0, .13, 0], [.14, .86, WH, .13, .59, 1], [.86, 1, WH, .9, 1, 0]];
const raise = (k) => [[0, k, SU, 0, .5, 0], [k, .9, SU, .5, .88, 0], [.9, 1, SU, .9, 1, 0]];
const SEQ = {
  dash: [[0, .08, DA, 0, .1, 0], [.08, .8, DA, .1, .7, 1], [.8, 1, DA, .7, 1, 0]],
  arc: cutOnce,
  // three cuts: across, the backhand return, across again
  arc3: [[0, .26, SW, 0, .3, 0], [.26, .44, SW, .3, .56, 1], [.44, .52, SW, .56, .56, 0], [.52, .68, SW, .56, .3, 1], [.68, .76, SW, .3, .3, 0], [.76, .9, SW, .3, .56, 1], [.9, 1, SW, .78, 1, 0]],
  // two crests: across, and back
  wave: [[0, .26, SW, 0, .3, 0], [.26, .44, SW, .3, .56, 1], [.44, .72, SW, .56, .56, 0], [.72, .9, SW, .56, .3, 1], [.9, 1, SW, .3, 0, 0]],
  // three slashes: across, back, and an overhead chop to end
  triple: [[0, .26, SW, 0, .3, 0], [.26, .44, SW, .3, .56, 1], [.44, .52, SW, .56, .56, 0], [.52, .68, SW, .56, .3, 1], [.68, .78, SM, .3, .44, 0], [.78, .88, SM, .44, .56, 1], [.88, 1, SM, .56, 1, 0]],
  prism: chopHold, 'sun:BOSS': chopHold,
  bolt: raise(.4), cage: raise(.45), 'dome:ULTIMATE': raise(.5),
  spikes: plant(.4), hammer: plant(.42), maze: plant(.45), roots: plant(.45), anvil: plant(.5),
  // an overhead chop, raised again, and the heavier second
  fang: [[0, .3, SM, 0, .42, 0], [.3, .44, SM, .42, .56, 1], [.44, .56, SM, .56, .56, 0], [.56, .72, SM, .56, .4, 0], [.72, .84, SM, .42, .56, 1], [.84, 1, SM, .6, 1, 0]],
  // a rising blow (the chop run back from its low end), then two wing cuts
  chainbreak: [[0, .28, SM, 1, .6, 0], [.28, .44, SM, .56, .4, 1], [.44, .56, SW, .2, .3, 0], [.56, .66, SW, .3, .56, 1], [.66, .76, SW, .56, .56, 0], [.76, .86, SW, .56, .3, 1], [.86, 1, SW, .3, 0, 0]],
  chains: [[0, .3, SW, 0, .3, 0], [.3, .48, SW, .3, .56, 1], [.48, 1, SW, .56, 1, 0]], mirror: [[0, .3, SW, 0, .3, 0], [.3, .48, SW, .3, .56, 1], [.48, 1, SW, .56, 1, 0]],
  // a focused blow: the blade drawn back, then one cut held in its follow-through while the echoes strike
  'mirror:BOSS': [[0, .28, CH, 0, .5, 0], [.28, .45, SW, .3, .56, 1], [.45, .9, SW, .56, .78, 0], [.9, 1, SW, .78, 1, 0]],
  // a thrust: the blade drawn back to the shoulder, then the lunge
  mark: [[0, .33, CH, 0, .5, 0], [.33, .44, DA, .02, .14, 1], [.44, .75, DA, .14, .72, 0], [.75, 1, DA, .72, 1, 0]],
  // a thrust and two more from the lunge (the arm drawn half back and driven in again)
  beam: [[0, .31, CH, 0, .5, 0], [.31, .43, DA, .02, .14, 1], [.43, .5, DA, .14, .14, 0], [.5, .56, DA, .14, .06, 0], [.56, .63, DA, .06, .14, 1], [.63, .7, DA, .14, .14, 0], [.7, .76, DA, .14, .06, 0], [.76, .83, DA, .06, .14, 1], [.83, .9, DA, .5, .72, 0], [.9, 1, DA, .72, 1, 0]],
  // a lance sent from the blade: the overhand wind-up and the drive forward, three times
  spear: [[0, .3, TH, 0, .34, 0], [.3, .43, TH, .36, .5, 1], [.43, .52, TH, .5, .5, 0], [.52, .57, TH, .5, .42, 0], [.57, .63, TH, .42, .5, 1], [.63, .72, TH, .5, .5, 0], [.72, .77, TH, .5, .42, 0], [.77, .83, TH, .42, .5, 1], [.83, .9, TH, .5, .72, 0], [.9, 1, TH, .72, 1, 0]],
  vortex: spin, spiral: spin,
  fountain: [[0, .45, 'rise', 0, .45, 0], [.45, .85, 'rise', .45, .8, 0], [.85, 1, 'rise', .85, 1, 0]],
  // the blade raised, then pointed ahead: the rank advances
  phalanx: [[0, .38, SU, 0, .5, 0], [.38, .5, TH, .36, .5, 1], [.5, .88, TH, .5, .72, 0], [.88, 1, TH, .72, 1, 0]],
  // raised to the dawn, held, and brought down on the first pulse (.5)
  // (Roy 07.12, the showpiece: a crouch, the leap with the blade going up (vfxshapes.js LEAP lifts her), held at the top, the blade
  // brought down ON the blow's tick as she lands, held in the ground, then up)
  lastfire: [[0, .06, 'ult', 0, .12, 0], [.06, .32, 'ult', .12, .5, 0], [.32, .43, 'ult', .5, .7, 0], [.43, .52, 'ult', .7, .95, 1], [.52, .86, 'ult', .95, .985, 0], [.86, 1, 'ult', .985, 1, 0]],
};
// the buffs' upper-body poses (shares of UPPER_T)
const UP = {
  shield: [[0, .35, 'aegis', 0, .36, 0], [.35, .85, 'aegis', .36, .7, 0], [.85, 1, 'aegis', .7, 1, 0]],
  ring: [[0, 1, 'thunder', 0, 1, 0]], fountain: [[0, 1, 'thunder', 0, 1, 0]], wings: [[0, 1, 'rise', 0, 1, 0]],
  dome: [[0, .35, SU, .1, .5, 0], [.35, .85, SU, .5, .8, 0], [.85, 1, SU, .9, 1, 0]],
  knot: [[0, .3, SW, 0, .3, 0], [.3, .6, SW, .3, .56, 1], [.6, 1, SW, .56, 1, 0]],
  halo: [[0, .55, CH, 0, .9, 0], [.55, 1, CH, .9, 0, 0]],
};
export const UPPER_T = .7;
// the stroke runs a breath behind the rows' times, so the blade is in mid-stroke on the blow's tick and the crescent the tick
// starts (vfxshapes.js cut: its head sweeps in .15 s) sweeps with it, not after it
const LAG = .05;
SEQ.portal = SEQ.dash;
const seqOf = (s) => (s.id === 'CP-021' ? SEQ.lastfire : null) || SEQ[s.shape + ':' + s.role] || (s.shape === 'arc' && s.ticks > 1 ? SEQ.arc3 : SEQ[s.shape]) || null;
// the pose and its time at cast time t (0..1) of a row list, written into sk; returns the row's cut flag
function lay(rows, sk, t) {
  let r = rows[rows.length - 1];
  for (let i = 0; i < rows.length; i++) if (t < rows[i][1]) { r = rows[i]; break; }
  const k = r[1] > r[0] ? Math.min(1, Math.max(0, (t - r[0]) / (r[1] - r[0]))) : 1;
  sk.id = r[2]; sk.t = r[3] + (r[4] - r[3]) * k; return r[5];
}
// her pose this frame of the cast of s (called from the cast's tick, t = entities.js skillT): 1 while the blade strikes
export function pose(p, s, t) {
  const sk = p.anim?.skill, rows = seqOf(s); if (!sk || !rows) return 0;
  return lay(rows, sk, Math.min(1, Math.max(0, s.role === 'MOBILITY' ? t : t - LAG)));
}
// a buff's pose on her upper body at k (0..1 of UPPER_T): false when she is doing something else (nothing is touched then)
const USK = { id: 'aegis', t: 0, v: 0, walk: true };
export function upper(p, s, k) {
  const rows = UP[s.shape]; if (!rows || !p.anim) return false;
  if (p.dead || p.skillT >= 0 || p.atk >= 0 || p.roll >= 0 || p.drinkT >= 0 || p.mounted || p.swimming) { if (p.anim.skill === USK) p.anim.skill = null; return false; }
  if (k >= 1) { if (p.anim.skill === USK) p.anim.skill = null; return false; }
  USK.walk = true; lay(rows, USK, k); p.anim.skill = USK; return true;
}
export const _test = { SEQ, UP, seqOf };
