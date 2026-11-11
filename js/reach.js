// perf86 (Roy 11.11: "Do as few operations as possible around the character (no need to load map parts more than ~10 seconds
// of travel away); load them on the fly, per character separately"). The local character's reach: how far she can get in
// REACH.secs (10 s) at the speed she is going, read from how far she really moves (on foot, sprinting, in the saddle, at
// sea, the speed cheat alike), never under her walk. Each client works it out for its own character only (online, every
// other player is handled by that same radius on their own machine). What uses it:
//   chunks.js    a streamed chunk is kept only while it is within the draw distance, what the camera can still see through
//                the haze (fog.far plus the camera's distance), or her reach, plus a short margin; it used to stay 58 m past
//                the draw distance whatever she did. Loading is unchanged (the draw distance, nearest first, a budget a frame)
// A jump of more than JUMP m in one frame (a teleport, a ferry, a scene) is not travel and is left out.
// ?noreach: the old fixed radii (to compare).
import { BASE_SPEED } from './runblend.js';

export const REACH = { on: !(typeof location !== 'undefined' && /[?&]noreach\b/.test(location.search)), secs: 10, decay: 4, jump: 30 };
let r = REACH.secs * BASE_SPEED, v = BASE_SPEED, lx = NaN, lz = NaN;
// once a frame, from the loop: her position and the frame's (real) time step
export function reachTick(pos, dt) {
  if (!pos || !(dt > 0)) return r;
  const d = Number.isNaN(lx) ? 0 : Math.hypot(pos.x - lx, pos.z - lz); lx = pos.x; lz = pos.z;
  const now = d > REACH.jump ? 0 : d / dt;
  v = now > v ? now : v + (Math.max(BASE_SPEED, now) - v) * Math.min(1, dt / REACH.decay); // up at once, down over a few seconds
  r = REACH.secs * Math.max(BASE_SPEED, v);
  return r;
}
// metres she can travel in REACH.secs at her current pace (Infinity with ?noreach: nothing is held to it)
export const reachR = () => (REACH.on ? r : Infinity);
export const reachSpeed = () => v;
