// logic167 (Roy 14.11: "Don't stop until you reach a state where one should get above 160 FPS with my hardware"): the frame's
// work outside rendering, cut without changing what is seen or how the game plays (Documentation/PERFORMANCE_RULES.md rules 3-5).
// ?opt167=0 turns every saving of this pass off (the frame as before it, to compare).
import { viewSees } from './viewcull.js';
import { ANIMVIS, visNeed, visHeld } from './animvis.js';
import { batchRig } from './rigbatch.js';

export const OPT167 = { on: !(typeof location !== 'undefined' && /[?&]opt167=0\b/.test(location.search)) };

// A rig that keeps to one spot (a hall's people, the banker, the field's animals): animated only while some of it can reach a
// pixel, the same test the monsters' animation and the rig batch's draw use (animvis.js visNeed: the view, or the shadow it
// throws falling into the view, with a margin for the camera's own motion; ?opt168=0: viewcull.js, the view or the sun's
// shadow box). Out of it, the pose is held and the time missed is given to the next step (at most .25 s, as animlod.js does);
// a rig the draw finds in view after all is posed there with that time (animvis.js visStale: fn(rig, dt, st)).
// rig: the rig; dt: this frame's time; x, y, z: where it stands (its feet); r: how far round it it reaches (m), a sphere
// centred r/2 above the feet as rigbatch.js culls it; force: animate anyway (it talks). Returns the time to animate it with
// this frame, or 0. (The held time is kept in rig._alAcc, where animvis.js looks for it; these rigs never go through animlod.)
export function seenDt(rig, dt, x, y, z, r = 3, force = false, fn = null, st = null) {
  const acc = (rig._alAcc || 0) + dt;
  if (!OPT167.on || force || (ANIMVIS.on ? visNeed(x, y + r * .5, z, r) : viewSees(x, y + r * .5, z, r))) { rig._alAcc = 0; return acc; }
  rig._alAcc = Math.min(acc, .25);
  if (!rig.root.userData.rb) batchRig(rig); // (still drawn merged, as animateRig would have left it: rigbatch.js)
  if (ANIMVIS.on) visHeld(rig, fn, st);
  return 0;
}
