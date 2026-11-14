// logic167 (Roy 14.11: "Don't stop until you reach a state where one should get above 160 FPS with my hardware"): the frame's
// work outside rendering, cut without changing what is seen or how the game plays (Documentation/PERFORMANCE_RULES.md rules 3-5).
// ?opt167=0 turns every saving of this pass off (the frame as before it, to compare).
import { viewSees } from './viewcull.js';
import { batchRig } from './rigbatch.js';

export const OPT167 = { on: !(typeof location !== 'undefined' && /[?&]opt167=0\b/.test(location.search)) };

// A person who keeps to one spot (a hall's people, the banker, a master village's folk): animated only while some of it can
// reach a pixel, in the camera's view or in the sun's shadow box (viewcull.js, the same test the monsters and the rig batch
// use). Out of both, the pose is held and the time missed is given to the next step (at most .25 s, as animlod.js does).
// rig: the rig; dt: this frame's time; x, y, z: where it stands (its feet); r: how far round it it reaches (m); force: animate
// anyway (it talks). Returns the time to animate it with this frame, or 0.
export function seenDt(rig, dt, x, y, z, r = 3, force = false) {
  const acc = (rig._s167 || 0) + dt;
  if (!OPT167.on || force || viewSees(x, y + r * .5, z, r)) { rig._s167 = 0; return acc; }
  rig._s167 = Math.min(acc, .25);
  if (!rig.root.userData.rb) batchRig(rig); // (still drawn merged, as animateRig would have left it: rigbatch.js)
  return 0;
}
